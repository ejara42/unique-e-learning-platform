import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { UserRole, GlobalRole, AccountStatus } from '../types';
import { repo } from '../data/dbRepository';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  activeRole: UserRole;
  globalRole?: GlobalRole;
  authorizedRoles?: UserRole[];
  accountStatus?: AccountStatus;
  institutionId?: string | null;
  tokenVersion?: number;
}

export function isAdminRole(role?: string | null): boolean {
  return role === 'ADMIN' || role === 'PLATFORM_ADMIN';
}

export function isLearnerRole(role?: string | null): boolean {
  return role === 'LEARNER' || role === 'STUDENT' || role === 'INDEPENDENT_LEARNER';
}

export function hasAuthorizedRole(user: AuthenticatedUser | undefined | null, role: UserRole): boolean {
  if (!user) return false;
  if (rolesMatchOrEquivalent([role], user.activeRole)) return true;
  if (Array.isArray(user.authorizedRoles) && user.authorizedRoles.some(r => rolesMatchOrEquivalent([role], r))) {
    return true;
  }
  return false;
}

export function rolesMatchOrEquivalent(allowedRoles: UserRole[], actualRole?: UserRole | null): boolean {
  if (!actualRole) return false;
  if (allowedRoles.includes(actualRole)) return true;
  if (isAdminRole(actualRole) && allowedRoles.some(r => isAdminRole(r))) return true;
  if (isLearnerRole(actualRole) && allowedRoles.some(r => isLearnerRole(r))) return true;
  return false;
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
    const parsed = new URL(origin);
    if (parsed.origin !== origin) return false;
    if (config.csrfTrustedOrigins.includes(parsed.origin)) {
      return true;
    }

    if (!config.isProduction && parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      const siblingHost = parsed.hostname === '127.0.0.1' ? 'localhost' : '127.0.0.1';
      const siblingOrigin = `${parsed.protocol}//${siblingHost}${parsed.port ? `:${parsed.port}` : ''}`;
      return config.csrfTrustedOrigins.includes(siblingOrigin);
    }

    return false;
  } catch {
    return false;
  }
}

export function isTrustedCsrfRequest(req: Request): boolean {
  const origin = req.get('origin');
  if (origin) {
    return isTrustedCsrfOrigin(origin);
  }

  const secFetchSite = req.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const referer = req.get('referer');
  if (referer) {
    try {
      return isTrustedCsrfOrigin(new URL(referer).origin);
    } catch {
      return false;
    }
  }

  if (secFetchSite === 'same-origin' || secFetchSite === 'same-site') {
    return true;
  }

  return !config.isProduction;
}

const SHARED_HOSTING_SUFFIXES = [
  'pages.dev',
  'onrender.com',
  'vercel.app',
  'netlify.app',
  'herokuapp.com',
  'github.io',
  'workers.dev',
];

function getRegistrableSite(hostname: string): string {
  const lower = hostname.toLowerCase();
  const labels = lower.split('.').filter(Boolean);
  if (labels.length <= 2) return lower;

  if (SHARED_HOSTING_SUFFIXES.some(suffix => lower === suffix || lower.endsWith(`.${suffix}`))) {
    return labels.slice(-3).join('.');
  }

  const tld = labels[labels.length - 1];
  const sld = labels[labels.length - 2];
  if (tld.length === 2 && sld.length <= 3) {
    return labels.slice(-3).join('.');
  }

  return labels.slice(-2).join('.');
}

function resolveAuthCookieOptions() {
  if (!config.isProduction) {
    return {
      httpOnly: true,
      secure: false,
      sameSite: 'lax' as const,
      path: '/',
    };
  }

  let sameSite: 'lax' | 'none' = 'lax';
  try {
    const apiSite = getRegistrableSite(new URL(config.apiBaseUrl).hostname);
    const hasCrossSiteFrontend = config.csrfTrustedOrigins.some(origin => {
      try {
        return getRegistrableSite(new URL(origin).hostname) !== apiSite;
      } catch {
        return false;
      }
    });
    if (hasCrossSiteFrontend) {
      sameSite = 'none';
    }
  } catch {
    sameSite = 'lax';
  }

  return {
    httpOnly: true,
    secure: true,
    sameSite,
    path: '/',
  };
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
  res.cookie('edusphere_session', token, {
    ...resolveAuthCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie('edusphere_session', resolveAuthCookieOptions());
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

    if (repo.isMongoActive() || Object.prototype.hasOwnProperty.call(repo, 'getUserAuthState')) {
      const authState = await repo.getUserAuthState(decoded.id);
      if (authState) {
        const effectiveStatus =
          authState.accountStatus ||
          (authState.isSuspended || authState.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE');
        if (effectiveStatus !== 'ACTIVE') {
          res.status(403).json({ message: 'Forbidden: Your account has been suspended or disabled.' });
          return;
        }
        req.user = {
          ...decoded,
          globalRole: authState.globalRole || decoded.globalRole,
          activeRole: authState.activeRole || decoded.activeRole,
          authorizedRoles: authState.authorizedRoles || decoded.authorizedRoles,
          accountStatus: effectiveStatus,
        };
      } else {
        req.user = decoded;
      }
    } else {
      req.user = decoded;
    }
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
    const authState = await repo.getUserAuthState(decoded.id).catch(() => null);
    if (authState) {
      const effectiveStatus =
        authState.accountStatus ||
        (authState.isSuspended || authState.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE');
      if (effectiveStatus !== 'ACTIVE') {
        next();
        return;
      }
      req.user = {
        ...decoded,
        globalRole: authState.globalRole || decoded.globalRole,
        activeRole: authState.activeRole || decoded.activeRole,
        authorizedRoles: authState.authorizedRoles || decoded.authorizedRoles,
        accountStatus: effectiveStatus,
      };
    } else {
      req.user = decoded;
    }
    next();
  } catch (err) {
    console.error('[Auth] failed to verify persisted optional session version:', err);
    // Gracefully degrade to guest rather than failing public endpoints
    next();
  }
}

/**
 * Authoritative Platform ADMIN guard (Phase 2).
 * Verifies against persisted database state:
 * 1. accountStatus === 'ACTIVE'
 * 2. tokenVersion matches
 * 3. globalRole === 'PLATFORM_SUPERADMIN'
 * 4. authorizedRoles includes 'ADMIN' or legacy 'PLATFORM_ADMIN'
 * 5. activeRole is 'ADMIN' or legacy 'PLATFORM_ADMIN'
 */
export async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  if (!req.user?.id) {
    res.status(401).json({ message: 'Unauthorized: Authentication required' });
    return;
  }

  try {
    const persisted = await repo.getUserAuthState(req.user.id);
    if (!persisted) {
      res.status(401).json({ message: 'Unauthorized: Administrator account not found' });
      return;
    }

    const effectiveStatus =
      persisted.accountStatus ||
      (persisted.isSuspended || persisted.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE');
    if (effectiveStatus !== 'ACTIVE') {
      res.status(403).json({ message: 'Forbidden: Administrator account is suspended or disabled.' });
      return;
    }

    if ((persisted.tokenVersion ?? 0) !== (req.user.tokenVersion ?? 0)) {
      res.status(401).json({ message: 'Unauthorized: Session is no longer valid' });
      return;
    }

    const hasPersistedAdminRole = Array.isArray(persisted.authorizedRoles)
      ? persisted.authorizedRoles.some(r => isAdminRole(r))
      : isAdminRole(persisted.activeRole);

    if (
      persisted.globalRole !== 'PLATFORM_SUPERADMIN' ||
      !isAdminRole(persisted.activeRole) ||
      !isAdminRole(req.user.activeRole) ||
      !hasPersistedAdminRole
    ) {
      res.status(403).json({
        message: 'Forbidden: Verified PLATFORM_SUPERADMIN and active ADMIN authorization required.',
      });
      return;
    }

    req.user = {
      ...req.user,
      globalRole: persisted.globalRole,
      activeRole: persisted.activeRole || req.user.activeRole,
      authorizedRoles: persisted.authorizedRoles,
      accountStatus: effectiveStatus,
    };

    next();
  } catch (err) {
    console.error('[Auth] failed to verify persisted administrator state:', err);
    res.status(503).json({ message: 'Administrator authorization service is temporarily unavailable' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized: Authentication required' });
      return;
    }

    if (req.user.accountStatus && req.user.accountStatus !== 'ACTIVE') {
      res.status(403).json({ message: 'Forbidden: Account is suspended or disabled' });
      return;
    }

    // Role Barrier 1: Assuming ADMIN / PLATFORM_ADMIN privileges requires globalRole === 'PLATFORM_SUPERADMIN'
    if (isAdminRole(req.user.activeRole)) {
      if (req.user.globalRole !== 'PLATFORM_SUPERADMIN') {
        res.status(403).json({
          message: 'Forbidden: ADMIN role assertion requires verified PLATFORM_SUPERADMIN global authority.',
        });
        return;
      }
      if (!rolesMatchOrEquivalent(allowedRoles, req.user.activeRole)) {
        res.status(403).json({
          message: `Forbidden: Active role '${req.user.activeRole}' is not authorized for this resource`,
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

    // Role Barrier 3: Allow unified dual-role access (Learner + Instructor) from server-persisted authorizedRoles
    // without forcing a mode switch, while keeping ADMIN / PLATFORM_ADMIN strictly separated above.
    const allowedNonAdminRoles = allowedRoles.filter(r => !isAdminRole(r));
    const matchesActiveRole = rolesMatchOrEquivalent(allowedRoles, req.user.activeRole);
    const matchesAuthorizedNonAdminRole =
      Array.isArray(req.user.authorizedRoles) &&
      allowedNonAdminRoles.length > 0 &&
      req.user.authorizedRoles.some(r => !isAdminRole(r) && rolesMatchOrEquivalent(allowedNonAdminRoles, r));

    if (!matchesActiveRole && !matchesAuthorizedNonAdminRole) {
      res.status(403).json({
        message: `Forbidden: Active role '${req.user.activeRole}' is not authorized for this resource`,
      });
      return;
    }

    next();
  };
}
