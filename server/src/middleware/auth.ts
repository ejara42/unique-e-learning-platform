import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { UserRole, GlobalRole } from '../types';
import { repo } from '../data/dbRepository';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  activeRole: UserRole;
  globalRole?: GlobalRole;
  authorizedRoles?: UserRole[];
  institutionId?: string | null;
  tokenVersion?: number;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

export type AuthHeaders = Pick<Request['headers'], 'authorization' | 'cookie'>;

export function getCookieAuthToken(headers: AuthHeaders): string | null {
  const cookieHeader = headers.cookie;
  if (!cookieHeader) return null;

  const cookie = cookieHeader
    .split(';')
    .map(part => part.trim())
    .find(part => part.startsWith('edusphere_session='));

  if (!cookie) return null;
  try {
    return decodeURIComponent(cookie.slice('edusphere_session='.length)) || null;
  } catch {
    return null;
  }
}

export function getAuthTokenFromHeaders(headers: AuthHeaders): string | null {
  const authHeader = headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice('Bearer '.length).trim();
    if (bearerToken) return bearerToken;
  }

  return getCookieAuthToken(headers);
}

export function getRequestAuthToken(req: Request): string | null {
  return getAuthTokenFromHeaders(req.headers);
}

export function createCsrfToken(sessionToken: string): string {
  return crypto.createHmac('sha256', config.jwtSecret).update(`edusphere-csrf:${sessionToken}`).digest('hex');
}

export function isTrustedCsrfOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  try {
    return config.csrfTrustedOrigins.includes(new URL(origin).origin) && new URL(origin).origin === origin;
  } catch {
    return false;
  }
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
    next();
    return;
  }

  const authorization = req.headers.authorization;
  const bearerToken = authorization?.startsWith('Bearer ') ? authorization.slice('Bearer '.length).trim() : '';
  if (bearerToken) {
    next();
    return;
  }

  const sessionToken = getCookieAuthToken(req.headers);
  if (!sessionToken) {
    next();
    return;
  }

  try {
    jwt.verify(sessionToken, config.jwtSecret);
  } catch {
    next();
    return;
  }

  if (!isTrustedCsrfOrigin(req.get('origin'))) {
    res.status(403).json({ message: 'A trusted request origin is required for cookie-authenticated changes.' });
    return;
  }

  const suppliedToken = req.get('x-csrf-token') || '';
  const expectedToken = createCsrfToken(sessionToken);
  const suppliedBuffer = Buffer.from(suppliedToken);
  const expectedBuffer = Buffer.from(expectedToken);
  if (
    suppliedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(suppliedBuffer, expectedBuffer)
  ) {
    res.status(403).json({ message: 'A valid CSRF token is required for cookie-authenticated changes.' });
    return;
  }

  next();
}

export function setAuthCookie(res: Response, token: string): void {
  const secure = config.isProduction;
  res.cookie('edusphere_session', token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res: Response): void {
  const secure = config.isProduction;
  res.clearCookie('edusphere_session', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
  });
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const token = getRequestAuthToken(req);
  if (!token) {
    res.status(401).json({ message: 'Unauthorized: Bearer token required or session cookie required.' });
    return;
  }

  let decoded: AuthenticatedUser;
  try {
    decoded = jwt.verify(token, config.jwtSecret) as AuthenticatedUser;
  } catch {
    res.status(401).json({ message: 'Unauthorized: Token expired or invalid' });
    return;
  }

  try {
    const tokenVersion = await repo.getUserTokenVersion(decoded.id);
    if (tokenVersion === null || (decoded.tokenVersion ?? 0) !== tokenVersion) {
      res.status(401).json({ message: 'Unauthorized: Session is no longer valid' });
      return;
    }
    req.user = decoded;
    next();
  } catch (err) {
    console.error('[Auth] failed to verify persisted session version:', err);
    res.status(503).json({ message: 'Authentication service is temporarily unavailable' });
  }
}

export async function optionalAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const token = getRequestAuthToken(req);
  if (!token) {
    next();
    return;
  }
  let decoded: AuthenticatedUser;
  try {
    decoded = jwt.verify(token, config.jwtSecret) as AuthenticatedUser;
  } catch {
    // Graceful degradation: in optional auth, an invalid or expired token is ignored
    next();
    return;
  }

  try {
    const tokenVersion = await repo.getUserTokenVersion(decoded.id);
    if (tokenVersion === null || (decoded.tokenVersion ?? 0) !== tokenVersion) {
      // Session has been invalidated; continue as unauthenticated guest
      next();
      return;
    }
    req.user = decoded;
    next();
  } catch (err) {
    console.error('[Auth] failed to verify persisted optional session version:', err);
    // Gracefully degrade to guest rather than failing public endpoints
    next();
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized: Authentication required' });
      return;
    }

    // Role Barrier 1: Assuming PLATFORM_ADMIN privileges requires globalRole === 'PLATFORM_SUPERADMIN'
    if (req.user.activeRole === 'PLATFORM_ADMIN') {
      if (req.user.globalRole !== 'PLATFORM_SUPERADMIN') {
        res.status(403).json({
          message: 'Forbidden: PLATFORM_ADMIN role assertion requires verified PLATFORM_SUPERADMIN global authority.',
        });
        return;
      }
      next();
      return;
    }

    // Role Barrier 2: Assuming INSTITUTION_ADMIN privileges requires institutional affiliation
    if (req.user.activeRole === 'INSTITUTION_ADMIN') {
      const isSuperAdmin = req.user.globalRole === 'PLATFORM_SUPERADMIN';
      const isAuthorized = req.user.authorizedRoles?.includes('INSTITUTION_ADMIN');
      if (!isSuperAdmin && (!isAuthorized || !req.user.institutionId)) {
        res.status(403).json({
          message: 'Forbidden: Active role INSTITUTION_ADMIN requires verified institutional affiliation.',
        });
        return;
      }
    }

    if (!allowedRoles.includes(req.user.activeRole)) {
      res.status(403).json({
        message: `Forbidden: Active role '${req.user.activeRole}' is not authorized for this resource`,
      });
      return;
    }

    next();
  };
}
