import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { repo } from '../data/dbRepository';
import { config } from '../config';
import {
  clearAuthCookie,
  createCsrfToken,
  getCookieAuthToken,
  isAdminRole,
  isLearnerRole,
  isTrustedCsrfRequest,
  optionalAuth,
  requireAuth,
  setAuthCookie,
  AuthRequest,
} from '../middleware/auth';
import { UserRole } from '../types';
import { SecurityTokenModel, UserModel } from '../models';
import { emailService } from '../services/emailService';
import { validateBody, validateQuery } from '../middleware/validate';
import {
  loginSchema,
  registerSchema,
  switchRoleSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  emptyQuerySchema,
  changePasswordSchema,
  updateProfileSchema,
} from '../validation/schemas';

const router = Router();

// POST /api/auth/logout - Clear browser session cookie
router.post('/logout', (_req: Request, res: Response) => {
  clearAuthCookie(res);
  res.json({ message: 'Logout successful', csrfToken: null });
});

router.get('/csrf', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const sessionToken = getCookieAuthToken(req.headers);
  if (!sessionToken) {
    res.json({ csrfToken: null });
    return;
  }

  try {
    jwt.verify(sessionToken, config.jwtSecret);
  } catch {
    res.json({ csrfToken: null });
    return;
  }

  if (!isTrustedCsrfRequest(req)) {
    res.status(403).json({ message: 'A trusted frontend origin is required to issue a CSRF token.' });
    return;
  }

  res.json({ csrfToken: createCsrfToken(sessionToken) });
});

function sanitizeAuthorizedRolesForUser(user: any): UserRole[] {
  const baseRoles: UserRole[] =
    Array.isArray(user.authorizedRoles) && user.authorizedRoles.length > 0
      ? [...user.authorizedRoles]
      : [user.activeRole];

  const isSuperAdmin = user.globalRole === 'PLATFORM_SUPERADMIN';
  const filtered = baseRoles.filter(r => !isAdminRole(r) || isSuperAdmin);
  if (filtered.length === 0) {
    return [isSuperAdmin ? 'ADMIN' : 'LEARNER'];
  }
  return Array.from(new Set(filtered));
}

function getEffectiveAccountStatus(user: any): 'ACTIVE' | 'SUSPENDED' | 'DISABLED' {
  if (user?.accountStatus === 'SUSPENDED' || user?.accountStatus === 'DISABLED') {
    return user.accountStatus;
  }
  if (user?.isSuspended || user?.status === 'SUSPENDED') {
    return 'SUSPENDED';
  }
  return 'ACTIVE';
}

// POST /api/auth/login - Production User Authentication
router.post('/login', validateBody(loginSchema), async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ message: 'Email and password are required' });
      return;
    }

    const user = await repo.getUserByEmail(email);
    if (!user) {
      res.status(401).json({ message: 'Invalid credentials. User not found.' });
      return;
    }

    const isMatch = bcrypt.compareSync(password, user.passwordHash);
    if (!isMatch) {
      res.status(401).json({ message: 'Invalid credentials. Incorrect password.' });
      return;
    }

    const accountStatus = getEffectiveAccountStatus(user);
    if (accountStatus !== 'ACTIVE') {
      res.status(403).json({ message: 'Forbidden: Your account has been suspended or disabled.' });
      return;
    }

    const sanitizedAuthorizedRoles = sanitizeAuthorizedRolesForUser(user);

    const tokenPayload = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      globalRole: user.globalRole,
      activeRole: user.activeRole,
      authorizedRoles: sanitizedAuthorizedRoles,
      accountStatus,
      institutionId: user.institutionId,
      tokenVersion: user.tokenVersion ?? 0,
    };

    const token = jwt.sign(tokenPayload, config.jwtSecret, { expiresIn: '7d' });
    setAuthCookie(res, token);

    res.json({
      message: 'Login successful',
      token,
      csrfToken: createCsrfToken(token),
      user: formatSafeUserProfile(user),
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Login failed', error: err.message });
  }
});

// POST /api/auth/register - Self-service User Registration (Strictly LEARNER)
router.post('/register', validateBody(registerSchema), async (req: Request, res: Response) => {
  try {
    const { fullName, email, password, role } = req.body;

    if (!fullName || !email || !password) {
      res.status(400).json({ message: 'Name, email, and password are required' });
      return;
    }

    // Never trust client-submitted roles: public signup cannot self-assign ADMIN, INSTRUCTOR, or INSTITUTION_ADMIN.
    if (role === 'ADMIN' || role === 'PLATFORM_ADMIN' || role === 'INSTITUTION_ADMIN' || role === 'INSTRUCTOR') {
      res.status(403).json({
        message: 'Public registration creates Learner accounts only. Apply to become an Instructor after signing in.',
      });
      return;
    }

    const existing = await repo.getUserByEmail(email);
    if (existing) {
      res.status(409).json({ message: 'An account with this email already exists' });
      return;
    }

    const salt = bcrypt.genSaltSync(12);
    const passwordHash = bcrypt.hashSync(password, salt);
    const newUserRole: UserRole = 'LEARNER';
    const authorizedRoles: UserRole[] = ['LEARNER'];

    const newUser = {
      id: `user-${uuidv4().slice(0, 8)}`,
      email: email.toLowerCase().trim(),
      passwordHash,
      fullName: fullName.trim(),
      globalRole: 'STANDARD_USER' as const,
      activeRole: newUserRole,
      authorizedRoles,
      accountStatus: 'ACTIVE' as const,
      institutionId: null,
      security: { isEmailVerified: true, twoFactorEnabled: false },
      tokenVersion: 0,
      createdAt: new Date().toISOString(),
    };

    await repo.createUser(newUser);

    const tokenPayload = {
      id: newUser.id,
      email: newUser.email,
      fullName: newUser.fullName,
      globalRole: newUser.globalRole,
      activeRole: newUser.activeRole,
      authorizedRoles: newUser.authorizedRoles,
      accountStatus: newUser.accountStatus,
      institutionId: newUser.institutionId,
      tokenVersion: newUser.tokenVersion,
    };

    const token = jwt.sign(tokenPayload, config.jwtSecret, { expiresIn: '7d' });
    setAuthCookie(res, token);

    res.status(201).json({
      message: 'Registration successful',
      token,
      csrfToken: createCsrfToken(token),
      user: {
        id: newUser.id,
        email: newUser.email,
        fullName: newUser.fullName,
        activeRole: newUser.activeRole,
        authorizedRoles: newUser.authorizedRoles,
        accountStatus: newUser.accountStatus,
        institutionId: newUser.institutionId,
      },
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Registration failed', error: err.message });
  }
});

function formatSafeUserProfile(user: any) {
  const sanitizedAuthorizedRoles = sanitizeAuthorizedRolesForUser(user);
  const accountStatus = getEffectiveAccountStatus(user);

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    activeRole: user.activeRole,
    authorizedRoles: sanitizedAuthorizedRoles,
    accountStatus,
    instructorProfile: user.instructorProfile || undefined,
    institutionId: user.institutionId,
    institutionalRole: user.institutionalRole || null,
    institutionalTitle: user.institutionalTitle || null,
    tokenVersion: user.tokenVersion ?? 0,
    bio: user.bio,
  };
}

// GET /api/auth/session - Non-failing session probe for browser startup hydration (returns HTTP 200)
router.get('/session', optionalAuth, validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!req.user?.id) {
    res.json({ authenticated: false, user: null });
    return;
  }

  try {
    const user = await repo.getUserById(req.user.id);
    if (!user) {
      res.json({ authenticated: false, user: null });
      return;
    }

    res.json({
      authenticated: true,
      user: formatSafeUserProfile(user),
    });
  } catch {
    res.json({ authenticated: false, user: null });
  }
});

// GET /api/auth/me - Authenticated User Profile
router.get('/me', requireAuth, validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const user = await repo.getUserById(req.user?.id || '');
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    res.json({
      user: formatSafeUserProfile(user),
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving profile', error: err.message });
  }
});

// PATCH /api/auth/profile - Update Authenticated User Profile (ACC-07)
router.patch('/profile', requireAuth, validateBody(updateProfileSchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || '';
    const { fullName, bio, avatarUrl } = req.body;

    const user = await repo.getUserById(userId);
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    const updates: Partial<typeof user> = {};
    if (fullName !== undefined) updates.fullName = fullName;
    if (bio !== undefined) updates.bio = bio;
    if (avatarUrl !== undefined) updates.avatarUrl = avatarUrl;

    if (repo.isMongoActive()) {
      await UserModel.findOneAndUpdate({ id: userId }, { $set: updates });
    }

    Object.assign(user, updates);

    res.json({
      message: 'Profile updated successfully',
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        activeRole: user.activeRole,
        authorizedRoles: user.authorizedRoles || [user.activeRole],
        institutionId: user.institutionId,
        bio: user.bio,
      },
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update profile', error: err.message });
  }
});

// POST /api/auth/change-password - Change Password While Authenticated (ACC-06)
router.post('/change-password', requireAuth, validateBody(changePasswordSchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || '';
    const { currentPassword, newPassword } = req.body;

    const user = await repo.getUserById(userId);
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    const isMatch = bcrypt.compareSync(currentPassword, user.passwordHash);
    if (!isMatch) {
      res.status(400).json({ message: 'Current password is incorrect' });
      return;
    }

    const salt = bcrypt.genSaltSync(12);
    const passwordHash = bcrypt.hashSync(newPassword, salt);

    if (repo.isMongoActive()) {
      await UserModel.findOneAndUpdate(
        { id: userId },
        { $set: { passwordHash }, $inc: { tokenVersion: 1 } }
      );
    }
    user.passwordHash = passwordHash;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;

    const tokenPayload = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      globalRole: user.globalRole,
      activeRole: user.activeRole,
      authorizedRoles: user.authorizedRoles || [user.activeRole],
      institutionId: user.institutionId,
      tokenVersion: user.tokenVersion,
    };
    const token = jwt.sign(tokenPayload, config.jwtSecret, { expiresIn: '7d' });
    setAuthCookie(res, token);

    await repo.createAuditLog({
      id: `log-${uuidv4().slice(0, 8)}`,
      tenantId: user.institutionId || null,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.activeRole,
      action: 'USER_PASSWORD_CHANGE',
      resourceType: 'USER',
      resourceId: user.id,
      details: 'User successfully changed account password while authenticated.',
      ipAddress: req.ip || '127.0.0.1',
      timestamp: new Date().toISOString(),
    });

    try {
      await emailService.sendSecurityAlert(
        user.email,
        user.fullName,
        'Your EduSphere password was changed successfully from your account settings.'
      );
    } catch (alertErr: any) {
      console.error('[Auth] change-password security alert failed:', alertErr?.message || alertErr);
    }

    res.json({
      message: 'Password updated successfully',
      token,
      csrfToken: createCsrfToken(token),
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to change password', error: err.message });
  }
});

// POST /api/auth/switch-role - Secure Dual-Role Switching with Persisted Authorization Verification
router.post('/switch-role', requireAuth, validateBody(switchRoleSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { newRole } = req.body;
    const user = await repo.getUserById(req.user?.id || '');

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    if (getEffectiveAccountStatus(user) !== 'ACTIVE') {
      res.status(403).json({ message: 'Forbidden: Suspended or disabled accounts cannot switch roles.' });
      return;
    }

    const validRoles: UserRole[] = [
      'ADMIN',
      'INSTRUCTOR',
      'LEARNER',
      'PLATFORM_ADMIN',
      'INSTITUTION_ADMIN',
      'STUDENT',
      'INDEPENDENT_LEARNER',
    ];
    if (!validRoles.includes(newRole)) {
      res.status(400).json({ message: `Invalid role specified: ${newRole}` });
      return;
    }

    // Role Escalation Barrier 1: Assuming ADMIN / PLATFORM_ADMIN requires persisted PLATFORM_SUPERADMIN and authorized role
    if (isAdminRole(newRole)) {
      const hasPersistedAdmin = Array.isArray(user.authorizedRoles)
        ? user.authorizedRoles.some(r => isAdminRole(r))
        : isAdminRole(user.activeRole);
      if (user.globalRole !== 'PLATFORM_SUPERADMIN' || !hasPersistedAdmin) {
        res.status(403).json({ message: 'Forbidden: Insufficient privileges to assume Platform Administrator role.' });
        return;
      }
    }

    // Role Escalation Barrier 2: Legacy INSTITUTION_ADMIN requires verified authorizedRole and institutionId
    if (newRole === 'INSTITUTION_ADMIN') {
      const isSuperAdmin = user.globalRole === 'PLATFORM_SUPERADMIN';
      const hasAuthorizedRole = user.authorizedRoles?.includes('INSTITUTION_ADMIN');
      if (!isSuperAdmin && (!hasAuthorizedRole || !user.institutionId)) {
        res.status(403).json({ message: 'Forbidden: You do not have verified institutional administrator authorization.' });
        return;
      }
    }

    // Role Escalation Barrier 3: Standard role assumption must be backed by persisted authorizedRoles
    const allowedRoles = sanitizeAuthorizedRolesForUser(user);
    const hasExactOrLearnerMatch =
      allowedRoles.includes(newRole) ||
      (isLearnerRole(newRole) && allowedRoles.some(r => isLearnerRole(r)));

    if (user.globalRole !== 'PLATFORM_SUPERADMIN' && !hasExactOrLearnerMatch) {
      res.status(403).json({ message: `Forbidden: Role '${newRole}' is not authorized for this account.` });
      return;
    }

    const updatedUser = await repo.updateUserRole(user.id, newRole);
    if (!updatedUser) {
      res.status(500).json({ message: 'Failed to update user role' });
      return;
    }

    const sanitizedAuthorizedRoles = sanitizeAuthorizedRolesForUser(updatedUser);
    const accountStatus = getEffectiveAccountStatus(updatedUser);
    const tokenPayload = {
      id: updatedUser.id,
      email: updatedUser.email,
      fullName: updatedUser.fullName,
      globalRole: updatedUser.globalRole,
      activeRole: updatedUser.activeRole,
      authorizedRoles: sanitizedAuthorizedRoles,
      accountStatus,
      institutionId: updatedUser.institutionId,
      tokenVersion: updatedUser.tokenVersion ?? 0,
    };

    const token = jwt.sign(tokenPayload, config.jwtSecret, { expiresIn: '7d' });
    setAuthCookie(res, token);

    res.json({
      message: `Active role switched to ${newRole}`,
      token,
      csrfToken: createCsrfToken(token),
      user: formatSafeUserProfile(updatedUser),
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to switch role', error: err.message });
  }
});

// POST /api/auth/forgot-password - Secure Password Reset Dispatch
router.post('/forgot-password', validateBody(forgotPasswordSchema), async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email || !email.includes('@')) {
      res.status(400).json({ message: 'A valid email address is required.' });
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await repo.getUserByEmail(normalizedEmail);

    if (user) {
      try {
        // Generate cryptographically secure single-use token (32 bytes)
        const { rawToken } = emailService.generateToken();
        await emailService.createSecurityToken(user.id, rawToken, 'PASSWORD_RESET', 60 * 60 * 1000); // 1 hour TTL

        // Dispatch transactional email (logs in dev, calls Resend API in prod)
        await emailService.sendPasswordResetEmail(user.email, user.fullName, rawToken);
      } catch (sendErr: any) {
        console.error('[Auth] forgot-password email dispatch failed:', sendErr?.message || sendErr);
      }
    }

    // Always respond with 200 OK to prevent user enumeration
    res.status(200).json({
      message: 'If an account exists for this email, password reset instructions have been dispatched.',
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to process password reset request', error: err.message });
  }
});

// POST /api/auth/reset-password - Execute Password Reset with Single-Use Verification
router.post('/reset-password', validateBody(resetPasswordSchema), async (req: Request, res: Response) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      res.status(400).json({ message: 'Token and new password are required.' });
      return;
    }

    if (newPassword.length < 8) {
      res.status(400).json({ message: 'Password must be at least 8 characters in length.' });
      return;
    }

    // Verify and consume token in a single atomic-safe operation
    const consumeResult = await emailService.consumeSecurityToken(token, 'PASSWORD_RESET');
    if (!consumeResult.consumed || !consumeResult.userId) {
      res.status(400).json({
        message: 'Invalid, expired, or already used password reset token. Please request a new link.',
      });
      return;
    }

    // Hash the new password with bcrypt cost 12
    const salt = bcrypt.genSaltSync(12);
    const passwordHash = bcrypt.hashSync(newPassword, salt);

    // Update user password in database
    const user = await repo.getUserById(consumeResult.userId);
    if (!user) {
      res.status(404).json({ message: 'Associated user account no longer exists.' });
      return;
    }

    if (!repo.isMongoActive()) {
      throw new Error('MongoDB persistence is unavailable; password reset was not applied.');
    }
    const updateResult = await UserModel.updateOne(
      { id: user.id },
      { $set: { passwordHash }, $inc: { tokenVersion: 1 } }
    );
    if (updateResult.matchedCount !== 1) {
      res.status(404).json({ message: 'Associated user account no longer exists.' });
      return;
    }
    user.passwordHash = passwordHash;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;

    // Dispatch security alert without blocking the password reset flow.
    try {
      await emailService.sendSecurityAlert(
        user.email,
        user.fullName,
        'Your EduSphere password was successfully reset.'
      );
    } catch (alertErr: any) {
      console.error('[Auth] password reset security alert failed:', alertErr?.message || alertErr);
    }

    res.status(200).json({
      message: 'Password successfully reset. You may now log in with your new credentials.',
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to reset password', error: err.message });
  }
});

// POST /api/auth/verify-email - Single-Use Email Verification
router.post('/verify-email', validateBody(verifyEmailSchema), async (req: Request, res: Response) => {
  try {
    const { token } = req.body;
    if (!token) {
      res.status(400).json({ message: 'Verification token is required.' });
      return;
    }

    const consumeResult = await emailService.consumeSecurityToken(token, 'EMAIL_VERIFICATION');
    if (!consumeResult.consumed || !consumeResult.userId) {
      res.status(400).json({ message: 'Invalid, expired, or already used verification token.' });
      return;
    }

    // Mark email verified on user
    if (repo.isMongoActive()) {
      await UserModel.findOneAndUpdate(
        { id: consumeResult.userId },
        { $set: { 'security.isEmailVerified': true } }
      );
    }

    res.status(200).json({ message: 'Email address verified successfully.' });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to verify email', error: err.message });
  }
});

export default router;
