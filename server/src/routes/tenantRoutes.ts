import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { repo } from '../data/dbRepository';
import { TenantModel } from '../models';
import { cacheService } from '../cache/cacheService';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { extractRequestedTenantSlug, getTenantContext } from '../middleware/tenant';
import { ITenant, TenantStatus } from '../types';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import {
  emptyQuerySchema,
  identifierParamsSchema,
  tenantCustomizationSchema,
  tenantDirectoryQuerySchema,
  tenantRegistrationSchema,
  tenantResolveQuerySchema,
  tenantStatusSchema,
} from '../validation/schemas';

const router = Router();

// GET /api/tenants/resolve - Resolve institution branding & config by subdomain, custom domain, or slug
router.get('/resolve', validateQuery(tenantResolveQuerySchema), async (req: Request, res: Response) => {
  try {
    const querySlug = typeof req.query.slug === 'string' ? req.query.slug.trim().toLowerCase() : '';
    const queryHost = typeof req.query.host === 'string' ? req.query.host.trim().toLowerCase() : '';
    const ctxSlug = getTenantContext().tenantSlug || extractRequestedTenantSlug(req) || '';
    const effectiveSlug = querySlug || ctxSlug;
    const rawHost = queryHost || String(req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0].toLowerCase();

    const isSharedPlatformHost =
      !rawHost ||
      rawHost === 'localhost' ||
      rawHost === '127.0.0.1' ||
      rawHost.endsWith('.pages.dev') ||
      rawHost.endsWith('.workers.dev') ||
      rawHost.endsWith('.onrender.com');

    if (!effectiveSlug && isSharedPlatformHost) {
      res.json({ tenant: null, resolvedBy: 'none' });
      return;
    }

    const cacheKey = `tenants:resolve:${effectiveSlug || rawHost}`;
    const cached = await cacheService.get<{ tenant: ITenant | null; resolvedBy: string }>(cacheKey);
    if (cached) {
      res.setHeader('X-Cache-Status', 'HIT');
      res.json(cached);
      return;
    }

    let matched: ITenant | null = null;
    if (effectiveSlug) {
      matched = await repo.getTenantById(effectiveSlug);
    }
    if (!matched && rawHost) {
      const doc = await TenantModel.findOne({ domains: rawHost }).lean();
      matched = (doc as any) || null;
    }

    const safeTenant = matched
      ? {
          id: matched.id,
          name: matched.name,
          slug: matched.slug,
          domains: matched.domains,
          type: matched.type,
          status: matched.status,
          branding: matched.branding,
          settings: {
            allowIndependentEnrollment: matched.settings?.allowIndependentEnrollment ?? true,
            requireEnrollmentApproval: matched.settings?.requireEnrollmentApproval ?? true,
            enabledFeatures: matched.settings?.enabledFeatures || ['LIVE_CLASSES', 'PROCTORING', 'SCORM'],
            defaultPassingPct: matched.settings?.defaultPassingPct ?? 75,
            maxExamAttempts: matched.settings?.maxExamAttempts ?? 3,
          },
        }
      : null;

    const payload = { tenant: safeTenant, resolvedBy: effectiveSlug ? 'slug' : 'host' };
    await cacheService.set(cacheKey, payload, { ttlSeconds: 600, tags: ['tenants:directory'] });

    res.setHeader('X-Cache-Status', 'MISS');
    res.json(payload);
  } catch (err: any) {
    res.status(500).json({ message: 'Error resolving institution portal', error: err.message });
  }
});

// GET /api/tenants - List all or filtered by status
router.get('/', validateQuery(tenantDirectoryQuerySchema), async (req: Request, res: Response) => {
  try {
    const { status, type } = req.query;
    const cacheKey = `tenants:directory:${(status as string) || 'all'}:${(type as string) || 'all'}`;
    const cached = await cacheService.get<{ tenants: ITenant[] }>(cacheKey);

    if (cached) {
      res.setHeader('X-Cache-Status', 'HIT');
      res.json(cached);
      return;
    }

    const tenants = await repo.getTenants({
      status: status as string,
      type: type as string,
    });

    const payload = { tenants };
    await cacheService.set(cacheKey, payload, { ttlSeconds: 900, tags: ['tenants:directory'] });

    res.setHeader('X-Cache-Status', 'MISS');
    res.json(payload);
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving institutions', error: err.message });
  }
});

// GET /api/tenants/:id - Get specific institution
router.get('/:id', validateParams(identifierParamsSchema), async (req: Request, res: Response) => {
  try {
    const tenant = await repo.getTenantById(req.params.id as string);
    if (!tenant) {
      res.status(404).json({ message: 'Institution not found' });
      return;
    }
    res.json({ tenant });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving institution', error: err.message });
  }
});

// POST /api/tenants/register - Onboarding application (Mockup 7)
router.post('/register', validateBody(tenantRegistrationSchema), async (req: Request, res: Response) => {
  try {
    const {
      institutionName,
      institutionType,
      address,
      contactEmail,
      contactPhone,
      documents,
    } = req.body;

    if (!institutionName || !institutionType || !contactEmail) {
      res.status(400).json({ message: 'Institution name, type, and email are required' });
      return;
    }

    const baseSlug = institutionName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    let slug = baseSlug || `tenant-${uuidv4().slice(0, 6)}`;
    if (mongoose.connection.readyState === 1 || Object.prototype.hasOwnProperty.call(TenantModel, 'findOne')) {
      const existingSlug = await TenantModel.findOne({ slug }).lean();
      if (existingSlug) {
        slug = `${slug}-${uuidv4().slice(0, 4)}`;
      }
    }

    const newTenant: ITenant = {
      id: `tenant-${uuidv4().slice(0, 8)}`,
      name: institutionName.trim(),
      slug,
      domains: [`${slug}.edusphere.io`],
      type: institutionType || 'UNIVERSITY',
      status: 'PENDING_VERIFICATION',
      contactEmail: contactEmail.trim().toLowerCase(),
      contactPhone: contactPhone || '',
      address: address || '',
      verificationDocuments: Array.isArray(documents) ? documents : [],
      branding: {
        primaryColor: '#2563EB',
        secondaryColor: '#1E40AF',
      },
      settings: {
        allowIndependentEnrollment: true,
        requireEnrollmentApproval: true,
        maxStorageQuotaGb: 100,
        enabledFeatures: ['LIVE_CLASSES', 'PROCTORING', 'SCORM'],
      },
      stats: {
        totalStudents: 0,
        totalCourses: 0,
        totalInstructors: 0,
      },
      createdAt: new Date().toISOString(),
    };

    await repo.createTenant(newTenant);

    // Audit log
    await repo.createAuditLog({
      id: `log-${uuidv4().slice(0, 8)}`,
      tenantId: newTenant.id,
      actorId: 'guest-applicant',
      actorName: contactEmail,
      actorRole: 'APPLICANT',
      action: 'INSTITUTION_REGISTERED',
      resourceType: 'TENANT',
      resourceId: newTenant.id,
      details: `Application submitted for ${institutionName}`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: new Date().toISOString(),
    });

    res.status(201).json({
      message: 'Institution registration application received. Pending Ministry/Platform accreditation review.',
      tenant: newTenant,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Registration failed', error: err.message });
  }
});

// PATCH /api/tenants/:id/status - Approve, suspend or reject institution
router.patch('/:id/status', requireAuth, requireRole('PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(tenantStatusSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { status, remarks } = req.body;
    const validStatuses: TenantStatus[] = ['PENDING_VERIFICATION', 'VERIFIED', 'SUSPENDED', 'REJECTED'];

    if (!validStatuses.includes(status)) {
      res.status(400).json({ message: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
      return;
    }

    const tenant = await repo.updateTenantStatus(req.params.id as string, status, remarks);
    if (!tenant) {
      res.status(404).json({ message: 'Institution not found' });
      return;
    }

    await cacheService.invalidateByTag('tenants:directory');

    await repo.createAuditLog({
      id: `log-${uuidv4().slice(0, 8)}`,
      tenantId: tenant.id,
      actorId: req.user?.id || 'admin',
      actorName: req.user?.fullName || 'Super Administrator',
      actorRole: req.user?.activeRole || 'PLATFORM_ADMIN',
      action: `INSTITUTION_STATUS_${status}`,
      resourceType: 'TENANT',
      resourceId: tenant.id,
      details: `Status updated to ${status}. Remarks: ${remarks || 'None'}`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: new Date().toISOString(),
    });

    res.json({
      message: `Institution status updated to ${status}`,
      tenant,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update institution status', error: err.message });
  }
});

// PATCH /api/tenants/:id/customization - Update institution logo, palette, subdomain & portal settings
router.patch(
  '/:id/customization',
  requireAuth,
  requireRole('INSTITUTION_ADMIN', 'PLATFORM_ADMIN'),
  validateParams(identifierParamsSchema),
  validateBody(tenantCustomizationSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const targetId = String(req.params.id);
      const isSuperAdmin = req.user?.globalRole === 'PLATFORM_SUPERADMIN';
      const existing = await repo.getTenantById(targetId);

      if (
        !isSuperAdmin &&
        (!req.user?.institutionId || req.user.institutionId !== (existing?.id ?? targetId))
      ) {
        res.status(403).json({
          message: 'Forbidden: Institution Administrators can customize only their own institution.',
        });
        return;
      }

      if (!existing) {
        res.status(404).json({ message: 'Institution not found' });
        return;
      }

      const { name, domains, branding, settings } = req.body;
      const mergedBranding = {
        ...existing.branding,
        ...(branding || {}),
      };
      const mergedSettings = {
        ...existing.settings,
        ...(settings || {}),
      };

      const updates: Record<string, any> = {
        branding: mergedBranding,
        settings: mergedSettings,
      };
      if (name) updates.name = name;
      if (Array.isArray(domains)) {
        const normalizedDomains = [...new Set(domains.map((d: string) => d.trim().toLowerCase()).filter(Boolean))];
        if (
          normalizedDomains.length > 0 &&
          (mongoose.connection.readyState === 1 || Object.prototype.hasOwnProperty.call(TenantModel, 'findOne'))
        ) {
          const conflictingTenant = await TenantModel.findOne({
            id: { $ne: existing.id },
            domains: { $in: normalizedDomains },
          }).lean() as ITenant | null;
          if (conflictingTenant) {
            res.status(409).json({
              message: `Domain conflict: domain already bound to ${conflictingTenant.name}.`,
            });
            return;
          }
        }
        updates.domains = normalizedDomains;
      }

      const updatedDoc = await TenantModel.findOneAndUpdate(
        { id: existing.id },
        { $set: updates },
        { new: true }
      ).lean();

      await cacheService.invalidateByTag('tenants:directory');

      await repo.createAuditLog({
        id: `log-${uuidv4().slice(0, 8)}`,
        tenantId: existing.id,
        actorId: req.user?.id || 'admin',
        actorName: req.user?.fullName || 'Institution Admin',
        actorRole: req.user?.activeRole || 'INSTITUTION_ADMIN',
        action: 'INSTITUTION_CUSTOMIZATION_UPDATED',
        resourceType: 'TENANT',
        resourceId: existing.id,
        details: `Updated institution branding/settings for ${existing.name}`,
        ipAddress: req.ip || '127.0.0.1',
        timestamp: new Date().toISOString(),
      });

      res.json({
        message: 'Institution customization updated successfully',
        tenant: updatedDoc || { ...existing, ...updates },
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to update institution customization', error: err.message });
    }
  }
);

export default router;
