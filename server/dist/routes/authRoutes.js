"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const uuid_1 = require("uuid");
const dbRepository_1 = require("../data/dbRepository");
const config_1 = require("../config");
const auth_1 = require("../middleware/auth");
const models_1 = require("../models");
const emailService_1 = require("../services/emailService");
const validate_1 = require("../middleware/validate");
const schemas_1 = require("../validation/schemas");
const router = (0, express_1.Router)();
// POST /api/auth/logout - Clear browser session cookie
router.post('/logout', (req, res) => {
    (0, auth_1.clearAuthCookie)(res);
    res.json({ message: 'Logout successful' });
});
// POST /api/auth/login - Production User Authentication
router.post('/login', (0, validate_1.validateBody)(schemas_1.loginSchema), async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            res.status(400).json({ message: 'Email and password are required' });
            return;
        }
        const user = await dbRepository_1.repo.getUserByEmail(email);
        if (!user) {
            res.status(401).json({ message: 'Invalid credentials. User not found.' });
            return;
        }
        const isMatch = bcryptjs_1.default.compareSync(password, user.passwordHash);
        if (!isMatch) {
            res.status(401).json({ message: 'Invalid credentials. Incorrect password.' });
            return;
        }
        const sanitizedAuthorizedRoles = user.activeRole === 'INSTRUCTOR'
            ? ['INSTRUCTOR']
            : user.activeRole === 'STUDENT'
                ? ['STUDENT']
                : user.authorizedRoles || [user.activeRole];
        const tokenPayload = {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            globalRole: user.globalRole,
            activeRole: user.activeRole,
            authorizedRoles: sanitizedAuthorizedRoles,
            institutionId: user.institutionId,
            tokenVersion: user.tokenVersion ?? 0,
        };
        const token = jsonwebtoken_1.default.sign(tokenPayload, config_1.config.jwtSecret, { expiresIn: '7d' });
        (0, auth_1.setAuthCookie)(res, token);
        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                email: user.email,
                fullName: user.fullName,
                avatarUrl: user.avatarUrl,
                activeRole: user.activeRole,
                authorizedRoles: sanitizedAuthorizedRoles,
                institutionId: user.institutionId,
                bio: user.bio,
            },
        });
    }
    catch (err) {
        res.status(500).json({ message: 'Login failed', error: err.message });
    }
});
// POST /api/auth/register - Self-service User Registration (Learners, Instructors)
router.post('/register', (0, validate_1.validateBody)(schemas_1.registerSchema), async (req, res) => {
    try {
        const { fullName, email, password, role } = req.body;
        if (!fullName || !email || !password) {
            res.status(400).json({ message: 'Name, email, and password are required' });
            return;
        }
        // Disallow registering directly as privileged roles via public registration endpoint!
        if (role === 'PLATFORM_ADMIN' || role === 'INSTITUTION_ADMIN') {
            res.status(403).json({ message: 'Privileged administrator accounts cannot be self-registered.' });
            return;
        }
        const existing = await dbRepository_1.repo.getUserByEmail(email);
        if (existing) {
            res.status(409).json({ message: 'An account with this email already exists' });
            return;
        }
        const salt = bcryptjs_1.default.genSaltSync(12);
        const passwordHash = bcryptjs_1.default.hashSync(password, salt);
        const newUserRole = role === 'INSTRUCTOR' ? 'INSTRUCTOR' : 'STUDENT';
        const authorizedRoles = [newUserRole];
        const newUser = {
            id: `user-${(0, uuid_1.v4)().slice(0, 8)}`,
            email: email.toLowerCase().trim(),
            passwordHash,
            fullName: fullName.trim(),
            globalRole: 'STANDARD_USER',
            activeRole: newUserRole,
            authorizedRoles,
            institutionId: null,
            security: { isEmailVerified: true, twoFactorEnabled: false },
            tokenVersion: 0,
            createdAt: new Date().toISOString(),
        };
        await dbRepository_1.repo.createUser(newUser);
        const tokenPayload = {
            id: newUser.id,
            email: newUser.email,
            fullName: newUser.fullName,
            globalRole: newUser.globalRole,
            activeRole: newUser.activeRole,
            authorizedRoles: newUser.authorizedRoles,
            institutionId: newUser.institutionId,
            tokenVersion: newUser.tokenVersion,
        };
        const token = jsonwebtoken_1.default.sign(tokenPayload, config_1.config.jwtSecret, { expiresIn: '7d' });
        (0, auth_1.setAuthCookie)(res, token);
        res.status(201).json({
            message: 'Registration successful',
            token,
            user: {
                id: newUser.id,
                email: newUser.email,
                fullName: newUser.fullName,
                activeRole: newUser.activeRole,
                authorizedRoles: newUser.authorizedRoles,
                institutionId: newUser.institutionId,
            },
        });
    }
    catch (err) {
        res.status(500).json({ message: 'Registration failed', error: err.message });
    }
});
// GET /api/auth/me - Authenticated User Profile
router.get('/me', auth_1.requireAuth, (0, validate_1.validateQuery)(schemas_1.emptyQuerySchema), async (req, res) => {
    try {
        const user = await dbRepository_1.repo.getUserById(req.user?.id || '');
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }
        const sanitizedAuthorizedRoles = user.activeRole === 'INSTRUCTOR'
            ? ['INSTRUCTOR']
            : user.activeRole === 'STUDENT'
                ? ['STUDENT']
                : user.authorizedRoles || [user.activeRole];
        res.json({
            user: {
                id: user.id,
                email: user.email,
                fullName: user.fullName,
                avatarUrl: user.avatarUrl,
                activeRole: user.activeRole,
                authorizedRoles: sanitizedAuthorizedRoles,
                institutionId: user.institutionId,
                institutionalRole: user.institutionalRole || null,
                institutionalTitle: user.institutionalTitle || null,
                wardIds: user.wardIds || [],
                tokenVersion: user.tokenVersion ?? 0,
                bio: user.bio,
            },
        });
    }
    catch (err) {
        res.status(500).json({ message: 'Error retrieving profile', error: err.message });
    }
});
// PATCH /api/auth/profile - Update Authenticated User Profile (ACC-07)
router.patch('/profile', auth_1.requireAuth, (0, validate_1.validateBody)(schemas_1.updateProfileSchema), async (req, res) => {
    try {
        const userId = req.user?.id || '';
        const { fullName, bio, avatarUrl } = req.body;
        const user = await dbRepository_1.repo.getUserById(userId);
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }
        const updates = {};
        if (fullName !== undefined)
            updates.fullName = fullName;
        if (bio !== undefined)
            updates.bio = bio;
        if (avatarUrl !== undefined)
            updates.avatarUrl = avatarUrl;
        if (dbRepository_1.repo.isMongoActive()) {
            await models_1.UserModel.findOneAndUpdate({ id: userId }, { $set: updates });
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
    }
    catch (err) {
        res.status(500).json({ message: 'Failed to update profile', error: err.message });
    }
});
// POST /api/auth/change-password - Change Password While Authenticated (ACC-06)
router.post('/change-password', auth_1.requireAuth, (0, validate_1.validateBody)(schemas_1.changePasswordSchema), async (req, res) => {
    try {
        const userId = req.user?.id || '';
        const { currentPassword, newPassword } = req.body;
        const user = await dbRepository_1.repo.getUserById(userId);
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }
        const isMatch = bcryptjs_1.default.compareSync(currentPassword, user.passwordHash);
        if (!isMatch) {
            res.status(400).json({ message: 'Current password is incorrect' });
            return;
        }
        const salt = bcryptjs_1.default.genSaltSync(12);
        const passwordHash = bcryptjs_1.default.hashSync(newPassword, salt);
        if (dbRepository_1.repo.isMongoActive()) {
            await models_1.UserModel.findOneAndUpdate({ id: userId }, { $set: { passwordHash }, $inc: { tokenVersion: 1 } });
        }
        user.passwordHash = passwordHash;
        user.tokenVersion = (user.tokenVersion ?? 0) + 1;
        await dbRepository_1.repo.createAuditLog({
            id: `log-${(0, uuid_1.v4)().slice(0, 8)}`,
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
            await emailService_1.emailService.sendSecurityAlert(user.email, user.fullName, 'Your EduSphere password was changed successfully from your account settings.');
        }
        catch (alertErr) {
            console.error('[Auth] change-password security alert failed:', alertErr?.message || alertErr);
        }
        res.json({ message: 'Password updated successfully' });
    }
    catch (err) {
        res.status(500).json({ message: 'Failed to change password', error: err.message });
    }
});
// POST /api/auth/switch-role - Secure Role Switching with Authorization Verification
router.post('/switch-role', auth_1.requireAuth, (0, validate_1.validateBody)(schemas_1.switchRoleSchema), async (req, res) => {
    try {
        const { newRole } = req.body;
        const user = await dbRepository_1.repo.getUserById(req.user?.id || '');
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }
        const validRoles = ['PLATFORM_ADMIN', 'INSTITUTION_ADMIN', 'INSTRUCTOR', 'STUDENT', 'INDEPENDENT_LEARNER'];
        if (!validRoles.includes(newRole)) {
            res.status(400).json({ message: `Invalid role specified: ${newRole}` });
            return;
        }
        // Role Escalation Barrier 1: Assuming Platform Admin requires global superadmin role
        if (newRole === 'PLATFORM_ADMIN' && user.globalRole !== 'PLATFORM_SUPERADMIN') {
            res.status(403).json({ message: 'Forbidden: Insufficient privileges to assume Platform Administrator role.' });
            return;
        }
        // Role Escalation Barrier 2: Assuming Institution Admin requires explicitly verified authorizedRole and valid institution
        if (newRole === 'INSTITUTION_ADMIN') {
            const isSuperAdmin = user.globalRole === 'PLATFORM_SUPERADMIN';
            const hasAuthorizedRole = user.authorizedRoles?.includes('INSTITUTION_ADMIN');
            if (!isSuperAdmin && (!hasAuthorizedRole || !user.institutionId)) {
                res.status(403).json({ message: 'Forbidden: You do not have verified institutional administrator authorization.' });
                return;
            }
        }
        // Role Escalation Barrier 3: Standard role assumption must be within user's persisted authorized roles
        if (user.globalRole !== 'PLATFORM_SUPERADMIN') {
            const allowedRoles = user.authorizedRoles || [user.activeRole];
            if (!allowedRoles.includes(newRole)) {
                res.status(403).json({ message: `Forbidden: Role '${newRole}' is not authorized for this account.` });
                return;
            }
        }
        // Role Escalation Barrier 4: Instructors and Students cannot switch between Instructor and Student dashboards
        if (user.activeRole === 'INSTRUCTOR' && newRole === 'STUDENT') {
            res.status(403).json({ message: 'Forbidden: Faculty Instructor accounts cannot switch to a student dashboard.' });
            return;
        }
        if (user.activeRole === 'STUDENT' && newRole === 'INSTRUCTOR') {
            res.status(403).json({ message: 'Forbidden: Student accounts cannot switch to an instructor dashboard.' });
            return;
        }
        const updatedUser = await dbRepository_1.repo.updateUserRole(user.id, newRole);
        if (!updatedUser) {
            res.status(500).json({ message: 'Failed to update user role' });
            return;
        }
        const tokenPayload = {
            id: updatedUser.id,
            email: updatedUser.email,
            fullName: updatedUser.fullName,
            globalRole: updatedUser.globalRole,
            activeRole: updatedUser.activeRole,
            authorizedRoles: updatedUser.authorizedRoles || [updatedUser.activeRole],
            institutionId: updatedUser.institutionId,
            tokenVersion: updatedUser.tokenVersion ?? 0,
        };
        const token = jsonwebtoken_1.default.sign(tokenPayload, config_1.config.jwtSecret, { expiresIn: '7d' });
        (0, auth_1.setAuthCookie)(res, token);
        res.json({
            message: `Active role switched to ${newRole}`,
            token,
            user: {
                id: updatedUser.id,
                email: updatedUser.email,
                fullName: updatedUser.fullName,
                avatarUrl: updatedUser.avatarUrl,
                activeRole: updatedUser.activeRole,
                authorizedRoles: updatedUser.authorizedRoles || [updatedUser.activeRole],
                institutionId: updatedUser.institutionId,
            },
        });
    }
    catch (err) {
        res.status(500).json({ message: 'Failed to switch role', error: err.message });
    }
});
// POST /api/auth/forgot-password - Secure Password Reset Dispatch
router.post('/forgot-password', (0, validate_1.validateBody)(schemas_1.forgotPasswordSchema), async (req, res) => {
    try {
        const { email } = req.body;
        if (!email || !email.includes('@')) {
            res.status(400).json({ message: 'A valid email address is required.' });
            return;
        }
        const normalizedEmail = email.toLowerCase().trim();
        const user = await dbRepository_1.repo.getUserByEmail(normalizedEmail);
        if (user) {
            try {
                // Generate cryptographically secure single-use token (32 bytes)
                const { rawToken } = emailService_1.emailService.generateToken();
                await emailService_1.emailService.createSecurityToken(user.id, rawToken, 'PASSWORD_RESET', 60 * 60 * 1000); // 1 hour TTL
                // Dispatch transactional email (logs in dev, calls Resend API in prod)
                await emailService_1.emailService.sendPasswordResetEmail(user.email, user.fullName, rawToken);
            }
            catch (sendErr) {
                console.error('[Auth] forgot-password email dispatch failed:', sendErr?.message || sendErr);
            }
        }
        // Always respond with 200 OK to prevent user enumeration
        res.status(200).json({
            message: 'If an account exists for this email, password reset instructions have been dispatched.',
        });
    }
    catch (err) {
        res.status(500).json({ message: 'Failed to process password reset request', error: err.message });
    }
});
// POST /api/auth/reset-password - Execute Password Reset with Single-Use Verification
router.post('/reset-password', (0, validate_1.validateBody)(schemas_1.resetPasswordSchema), async (req, res) => {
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
        const consumeResult = await emailService_1.emailService.consumeSecurityToken(token, 'PASSWORD_RESET');
        if (!consumeResult.consumed || !consumeResult.userId) {
            res.status(400).json({
                message: 'Invalid, expired, or already used password reset token. Please request a new link.',
            });
            return;
        }
        // Hash the new password with bcrypt cost 12
        const salt = bcryptjs_1.default.genSaltSync(12);
        const passwordHash = bcryptjs_1.default.hashSync(newPassword, salt);
        // Update user password in database
        const user = await dbRepository_1.repo.getUserById(consumeResult.userId);
        if (!user) {
            res.status(404).json({ message: 'Associated user account no longer exists.' });
            return;
        }
        if (!dbRepository_1.repo.isMongoActive()) {
            throw new Error('MongoDB persistence is unavailable; password reset was not applied.');
        }
        const updateResult = await models_1.UserModel.updateOne({ id: user.id }, { $set: { passwordHash }, $inc: { tokenVersion: 1 } });
        if (updateResult.matchedCount !== 1) {
            res.status(404).json({ message: 'Associated user account no longer exists.' });
            return;
        }
        user.passwordHash = passwordHash;
        user.tokenVersion = (user.tokenVersion ?? 0) + 1;
        // Dispatch security alert without blocking the password reset flow.
        try {
            await emailService_1.emailService.sendSecurityAlert(user.email, user.fullName, 'Your EduSphere password was successfully reset.');
        }
        catch (alertErr) {
            console.error('[Auth] password reset security alert failed:', alertErr?.message || alertErr);
        }
        res.status(200).json({
            message: 'Password successfully reset. You may now log in with your new credentials.',
        });
    }
    catch (err) {
        res.status(500).json({ message: 'Failed to reset password', error: err.message });
    }
});
// POST /api/auth/verify-email - Single-Use Email Verification
router.post('/verify-email', (0, validate_1.validateBody)(schemas_1.verifyEmailSchema), async (req, res) => {
    try {
        const { token } = req.body;
        if (!token) {
            res.status(400).json({ message: 'Verification token is required.' });
            return;
        }
        const consumeResult = await emailService_1.emailService.consumeSecurityToken(token, 'EMAIL_VERIFICATION');
        if (!consumeResult.consumed || !consumeResult.userId) {
            res.status(400).json({ message: 'Invalid, expired, or already used verification token.' });
            return;
        }
        // Mark email verified on user
        if (dbRepository_1.repo.isMongoActive()) {
            await models_1.UserModel.findOneAndUpdate({ id: consumeResult.userId }, { $set: { 'security.isEmailVerified': true } });
        }
        res.status(200).json({ message: 'Email address verified successfully.' });
    }
    catch (err) {
        res.status(500).json({ message: 'Failed to verify email', error: err.message });
    }
});
exports.default = router;
