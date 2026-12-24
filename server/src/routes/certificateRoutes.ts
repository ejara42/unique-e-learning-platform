import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { repo } from '../data/dbRepository';
import { config } from '../config';
import { CertificateModel } from '../models';
import { cacheService } from '../cache/cacheService';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { generateCertificatePdfBuffer } from '../services/certificatePdfService';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import { certificateCodeParamsSchema, certificateRevokeSchema, emptyQuerySchema, identifierParamsSchema } from '../validation/schemas';

const router = Router();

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
    const tenantOrigin = tenant?.domains?.[0] ? `https://${tenant.domains[0]}` : config.frontendUrl;
    const verifyUrl = certificate.qrCodeData || `${tenantOrigin}/verify/${certificate.certificateNumber}`;

    const pdfBuffer = await generateCertificatePdfBuffer({
      certificate,
      tenant,
      verifyUrl,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${certificate.certificateNumber}.pdf"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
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
    const branding = tenant?.branding || null;

    if (certificate.status === 'REVOKED') {
      const responsePayload = {
        valid: false,
        status: 'REVOKED',
        certificate,
        branding,
        message: `This certificate was REVOKED on safety/academic grounds. Reason: ${certificate.revocationReason || 'Administrative revocation'}`,
      };
      await cacheService.set(cacheKey, { statusHttp: 200, body: responsePayload }, { ttlSeconds: 1800, tags: [`cert:${code}`] });
      res.setHeader('X-Cache-Status', 'MISS');
      res.status(200).json(responsePayload);
      return;
    }

    const responsePayload = {
      valid: true,
      status: 'ACTIVE',
      certificate,
      branding,
      message: 'Official Authenticated Credential issued by EduSphere platform.',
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
