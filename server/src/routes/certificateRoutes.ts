import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import net from 'net';
import { repo } from '../data/dbRepository';
import { config } from '../config';
import { CertificateModel } from '../models';
import { cacheService } from '../cache/cacheService';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { generateCertificatePdfBuffer } from '../services/certificatePdfService';
import { storageService } from '../services/storageService';
import { ICertificate, ICertificateBrandingSnapshot, ITenant } from '../types';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import { certificateCodeParamsSchema, certificateRevokeSchema, emptyQuerySchema, identifierParamsSchema } from '../validation/schemas';

const router = Router();

const MAX_BRAND_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB cap for embedded certificate logo/seal images

function isSupportedPdfImageBuffer(buf: Buffer): boolean {
  if (!buf || buf.length < 4 || buf.length > MAX_BRAND_IMAGE_BYTES) return false;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  return isPng || isJpeg;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === 'metadata.google.internal' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  if (ipVersion === 6) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

function getAllowedAssetHostnames(): Set<string> {
  const allowed = new Set<string>();
  const candidates = [config.storagePublicUrl, process.env.R2_PUBLIC_DOMAIN, process.env.R2_ENDPOINT];
  for (const raw of candidates) {
    if (!raw?.trim()) continue;
    try {
      const parsed = new URL(raw.startsWith('http') ? raw.trim() : `https://${raw.trim()}`);
      if (parsed.hostname && !isPrivateOrLoopbackHost(parsed.hostname)) {
        allowed.add(parsed.hostname.toLowerCase());
      }
    } catch {
      // Ignore malformed env origins
    }
  }
  return allowed;
}

function extractManagedAssetId(url: string): string | null {
  const trimmed = url.trim();
  const relMatch = /^\/api\/storage\/files\/([A-Za-z0-9_-]+)$/.exec(trimmed);
  if (relMatch) return relMatch[1];

  try {
    const parsed = new URL(trimmed);
    const absMatch = /^\/api\/storage\/files\/([A-Za-z0-9_-]+)$/.exec(parsed.pathname);
    if (!absMatch) return null;
    const trustedApiHosts = new Set<string>(['localhost', '127.0.0.1']);
    for (const base of [config.apiBaseUrl, process.env.RENDER_EXTERNAL_URL, process.env.API_BASE_URL]) {
      if (!base?.trim()) continue;
      try {
        trustedApiHosts.add(new URL(base.trim()).hostname.toLowerCase());
      } catch {
        // Ignore invalid origin strings
      }
    }
    for (const host of getAllowedAssetHostnames()) {
      trustedApiHosts.add(host);
    }
    if (trustedApiHosts.has(parsed.hostname.toLowerCase())) {
      return absMatch[1];
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Loads institutional logo/seal image bytes strictly from trusted sources:
 * 1. Managed storage assets scoped to the certificate's own tenant or public flags.
 * 2. Safe bounded data:image/(png|jpeg) URIs.
 * 3. Explicitly configured R2/CDN HTTPS origins (never arbitrary user URLs or private IPs).
 */
async function loadTrustedBrandImageBuffer(
  imageUrl: string | undefined,
  certificateTenantId?: string | null
): Promise<Buffer | undefined> {
  if (!imageUrl || typeof imageUrl !== 'string') return undefined;
  const trimmed = imageUrl.trim();
  if (!trimmed) return undefined;

  // 1. Safe bounded inline base64 PNG/JPEG
  const dataUriMatch = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (dataUriMatch) {
    const decoded = Buffer.from(dataUriMatch[2], 'base64');
    return isSupportedPdfImageBuffer(decoded) ? decoded : undefined;
  }

  // 2. Managed storage asset lookup (no network SSRF)
  const assetId = extractManagedAssetId(trimmed);
  if (assetId) {
    try {
      const content = await storageService.getManagedAssetContent({
        assetId,
        requestingTenantId: certificateTenantId || null,
      });
      if (content.buffer) {
        return isSupportedPdfImageBuffer(content.buffer) ? content.buffer : undefined;
      }
      if (content.redirectUrl) {
        const res = await fetch(content.redirectUrl, {
          redirect: 'error',
          signal: AbortSignal.timeout(3000),
        });
        if (!res.ok) return undefined;
        const buf = Buffer.from(await res.arrayBuffer());
        return isSupportedPdfImageBuffer(buf) ? buf : undefined;
      }
    } catch {
      return undefined;
    }
    return undefined;
  }

  // 3. Strictly allowlisted CDN / R2 public HTTPS origin only
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return undefined;
    const allowedHosts = getAllowedAssetHostnames();
    if (!allowedHosts.has(parsed.hostname.toLowerCase())) return undefined;

    const res = await fetch(parsed.toString(), {
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return undefined;
    const declaredSize = Number(res.headers.get('content-length') || 0);
    if (declaredSize > MAX_BRAND_IMAGE_BYTES) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    return isSupportedPdfImageBuffer(buf) ? buf : undefined;
  } catch {
    return undefined;
  }
}

function resolveEffectiveBranding(
  certificate: ICertificate,
  tenant: ITenant | null
): ICertificateBrandingSnapshot | null {
  const safeTenant =
    tenant && (!certificate.tenantId || tenant.id === certificate.tenantId) ? tenant : null;
  const snap = certificate.brandingSnapshot;
  const live = safeTenant?.branding;
  const institutionName =
    snap?.institutionName || certificate.institutionName || safeTenant?.name || undefined;

  if (!snap && !live && !institutionName) return null;

  return {
    institutionName,
    logoUrl: snap?.logoUrl ?? live?.logoUrl,
    sealImageUrl: snap?.sealImageUrl ?? live?.sealImageUrl,
    primaryColor: snap?.primaryColor ?? live?.primaryColor,
    secondaryColor: snap?.secondaryColor ?? live?.secondaryColor,
    portalTagline: snap?.portalTagline ?? live?.portalTagline,
    signatoryName: snap?.signatoryName ?? live?.signatoryName,
    signatoryTitle: snap?.signatoryTitle ?? live?.signatoryTitle,
  };
}

function sanitizeCertificateForPublic(
  certificate: ICertificate,
  effectiveBranding: ICertificateBrandingSnapshot | null
): Omit<ICertificate, 'learnerId'> {
  return {
    id: certificate.id,
    certificateNumber: certificate.certificateNumber,
    verificationHash: certificate.verificationHash,
    tenantId: certificate.tenantId ?? null,
    learnerName: certificate.learnerName,
    courseId: certificate.courseId,
    courseTitle: certificate.courseTitle,
    assessmentId: certificate.assessmentId,
    assessmentTitle: certificate.assessmentTitle,
    institutionName: effectiveBranding?.institutionName || certificate.institutionName,
    brandingSnapshot: effectiveBranding || certificate.brandingSnapshot,
    issueDate: certificate.issueDate,
    gradePercentage: certificate.gradePercentage,
    qrCodeData: certificate.qrCodeData,
    status: certificate.status,
    revocationReason: certificate.revocationReason,
    type: certificate.type,
    achievementTitle: certificate.achievementTitle,
  };
}

// GET /api/certificates - User certificates
router.get('/', requireAuth, validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    const userCerts = await repo.getCertificates(userId);
    res.json({ certificates: userCerts });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving certificates', error: err.message });
  }
});

// GET /api/certificates/:code/pdf - Generate & download verifiable institutional PDF diploma
router.get('/:code/pdf', validateParams(certificateCodeParamsSchema), validateQuery(emptyQuerySchema), async (req: Request, res: Response) => {
  try {
    const code = String(req.params.code);
    const certificate = await repo.getCertificateByCode(code);
    if (!certificate) {
      res.status(404).json({ message: 'Certificate not found for PDF generation.' });
      return;
    }

    const tenant = certificate.tenantId ? await repo.getTenantById(certificate.tenantId).catch(() => null) : null;
    const tenantFeatures = tenant?.settings?.enabledFeatures;
    if (Array.isArray(tenantFeatures) && tenantFeatures.length > 0 && !tenantFeatures.includes('PDF_CERTIFICATES')) {
      res.status(403).json({ message: 'PDF credential export is disabled by institution policy.' });
      return;
    }

    const effectiveBranding = resolveEffectiveBranding(certificate, tenant);
    const [logoImageBuffer, sealImageBuffer] = await Promise.all([
      loadTrustedBrandImageBuffer(effectiveBranding?.logoUrl, certificate.tenantId),
      loadTrustedBrandImageBuffer(effectiveBranding?.sealImageUrl, certificate.tenantId),
    ]);

    const tenantOrigin = tenant?.domains?.[0] ? `https://${tenant.domains[0]}` : config.frontendUrl;
    const verifyUrl = certificate.qrCodeData || `${tenantOrigin}/verify/${certificate.certificateNumber}`;

    const pdfBuffer = await generateCertificatePdfBuffer({
      certificate,
      tenant,
      branding: effectiveBranding,
      verifyUrl,
      logoImageBuffer,
      sealImageBuffer,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${certificate.certificateNumber}.pdf"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.setHeader('X-Certificate-Status', certificate.status);
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to generate PDF certificate', error: err.message });
  }
});

// GET /api/certificates/verify/:code - Public Verification Portal
router.get('/verify/:code', validateParams(certificateCodeParamsSchema), validateQuery(emptyQuerySchema), async (req: Request, res: Response) => {
  try {
    const code = String(req.params.code);
    const cacheKey = `cert:verify:${code}`;
    const cached = await cacheService.get<any>(cacheKey);

    if (cached) {
      res.setHeader('X-Cache-Status', 'HIT');
      res.status(cached.statusHttp || 200).json(cached.body);
      return;
    }

    const certificate = await repo.getCertificateByCode(code);

    if (!certificate) {
      res.status(404).json({
        valid: false,
        message: 'Certificate not found. This credential code is invalid or has not been issued.',
      });
      return;
    }

    const tenant = certificate.tenantId ? await repo.getTenantById(certificate.tenantId).catch(() => null) : null;
    const branding = resolveEffectiveBranding(certificate, tenant);
    const publicCertificate = sanitizeCertificateForPublic(certificate, branding);

    if (certificate.status === 'REVOKED') {
      const responsePayload = {
        valid: false,
        status: 'REVOKED' as const,
        certificate: publicCertificate,
        branding,
        message: `This certificate was REVOKED on safety/academic grounds. Reason: ${certificate.revocationReason || 'Administrative revocation'}`,
      };
      await cacheService.set(cacheKey, { statusHttp: 200, body: responsePayload }, { ttlSeconds: 1800, tags: [`cert:${code}`] });
      res.setHeader('X-Cache-Status', 'MISS');
      res.status(200).json(responsePayload);
      return;
    }

    const issuingName = branding?.institutionName || publicCertificate.institutionName;
    const responsePayload = {
      valid: true,
      status: 'VALID' as const,
      certificate: publicCertificate,
      branding,
      message: issuingName
        ? `Official Authenticated Credential issued by ${issuingName}.`
        : 'Official Authenticated Credential verified on the credential registry.',
    };
    await cacheService.set(cacheKey, { statusHttp: 200, body: responsePayload }, { ttlSeconds: 3600, tags: [`cert:${code}`] });

    res.setHeader('X-Cache-Status', 'MISS');
    res.json(responsePayload);
  } catch (err: any) {
    res.status(500).json({ message: 'Error verifying credential', error: err.message });
  }
});

// PATCH /api/certificates/:id/revoke - Revoke invalid credential (Protected with Tenant Ownership Check)
router.patch('/:id/revoke', requireAuth, requireRole('INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(certificateRevokeSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { reason } = req.body;
    const targetId = req.params.id as string;

    // Retrieve existing certificate to verify tenant ownership (direct lookup first; avoid unbounded scans)
    let cert = await repo.getCertificateByCode(targetId);
    if (!cert && repo.isMongoActive() && (mongoose.connection.readyState === 1 || Object.prototype.hasOwnProperty.call(CertificateModel, 'findOne'))) {
      cert = (await CertificateModel.findOne({
        $or: [{ id: targetId }, { certificateNumber: targetId }],
      }).lean()) as any;
    } else if (!cert && !repo.isMongoActive()) {
      cert = (await repo.getCertificates()).find(c => c.id === targetId || c.certificateNumber === targetId) || null;
    }

    if (!cert) {
      res.status(404).json({ message: 'Certificate not found' });
      return;
    }

    // Cross-tenant barrier: Institution Admin can only revoke certificates for their own institution
    if (req.user?.activeRole === 'INSTITUTION_ADMIN') {
      if (!cert.tenantId || cert.tenantId !== req.user.institutionId) {
        res.status(403).json({ message: 'Forbidden: You cannot revoke credentials issued by another institution.' });
        return;
      }
    }

    const updatedCert = await repo.revokeCertificate(targetId, reason || 'Revoked by institution authority');

    if (!updatedCert) {
      res.status(404).json({ message: 'Certificate not found during revocation update' });
      return;
    }

    await cacheService.invalidateKey(`cert:verify:${updatedCert.certificateNumber}`);
    await cacheService.invalidateByTag(`cert:${updatedCert.certificateNumber}`);

    await repo.createAuditLog({
      id: `log-${Date.now()}`,
      tenantId: updatedCert.tenantId || null,
      actorId: req.user?.id || 'admin',
      actorName: req.user?.fullName || 'Academic Officer',
      actorRole: req.user?.activeRole || 'INSTITUTION_ADMIN',
      action: 'CERTIFICATE_REVOKED',
      resourceType: 'CERTIFICATE',
      resourceId: updatedCert.certificateNumber,
      details: `Revocation reason: ${reason}`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: new Date().toISOString(),
    });

    res.json({
      message: `Certificate ${updatedCert.certificateNumber} has been revoked successfully.`,
      certificate: updatedCert,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Error revoking certificate', error: err.message });
  }
});

export default router;
