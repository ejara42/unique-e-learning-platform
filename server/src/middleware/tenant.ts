import { Request, Response, NextFunction } from 'express';
import { AsyncLocalStorage } from 'async_hooks';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { getRequestBearerToken } from './auth';

export interface TenantContext {
  tenantId?: string | null;
  tenantSlug?: string | null;
}

export const tenantStorage = new AsyncLocalStorage<TenantContext>();

export function getTenantContext(): TenantContext {
  return tenantStorage.getStore() || { tenantId: null, tenantSlug: null };
}

export function extractRequestedTenantSlug(req: Request): string | null {
  const headerSlug = Array.isArray(req.headers['x-tenant-slug'])
    ? req.headers['x-tenant-slug'][0]
    : req.headers['x-tenant-slug'];
  if (typeof headerSlug === 'string' && /^[a-z0-9-]{2,64}$/i.test(headerSlug.trim())) {
    return headerSlug.trim().toLowerCase();
  }

  const queryTenant = typeof req.query?.tenant === 'string' ? req.query.tenant.trim() : '';
  if (queryTenant && /^[a-z0-9-]{2,64}$/i.test(queryTenant)) {
    return queryTenant.toLowerCase();
  }

  const rawHost = (Array.isArray(req.headers['x-forwarded-host'])
    ? req.headers['x-forwarded-host'][0]
    : req.headers['x-forwarded-host']) || req.headers.host || '';
  const hostname = String(rawHost).split(':')[0].toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.onrender.com') || hostname.endsWith('.pages.dev')) {
    return null;
  }

  const parts = hostname.split('.');
  const candidate = parts.length >= 3 ? parts[0] : '';
  if (candidate && !['www', 'api', 'app', 'stream'].includes(candidate) && /^[a-z0-9-]{2,64}$/.test(candidate)) {
    return candidate;
  }
  return null;
}

export function tenantMiddleware(req: Request, res: Response, next: NextFunction): void {
  const headerTenantId = Array.isArray(req.headers['x-tenant-id'])
    ? req.headers['x-tenant-id'][0]
    : req.headers['x-tenant-id'];
  const tenantSlug = extractRequestedTenantSlug(req);

  const context: TenantContext = {
    tenantId: null,
    tenantSlug,
  };

  const token = getRequestBearerToken(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, config.jwtSecret) as { institutionId?: string | null };
      if (decoded.institutionId) {
        context.tenantId = decoded.institutionId;
      }
    } catch {
      // Ignore invalid tokens here; the route middleware will enforce auth separately.
    }
  }

  if (!context.tenantId && !config.isProduction) {
    context.tenantId = headerTenantId || null;
  }

  tenantStorage.run(context, () => {
    (req as any).tenant = context;
    next();
  });
}
