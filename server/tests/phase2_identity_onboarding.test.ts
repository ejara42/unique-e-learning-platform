process.env.NODE_ENV = 'test';
import assert from 'assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { requireAdmin } from '../src/middleware/auth';
import { computePhase2UserTargetState } from '../src/scripts/migrateUsersPhase2';
import { IInstructorApplication, IUser } from '../src/types';

let passed = 0;
let total = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  total++;
  try {
    await fn();
    console.log(`  ✅ [PASS] ${total}. ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ❌ [FAIL] ${total}. ${name}`);
    console.error(`     Reason: ${err.message}`);
    throw err;
  }
}

function signToken(payload: any): string {
  return jwt.sign({ tokenVersion: 0, ...payload }, config.jwtSecret, { expiresIn: '1h' });
}

async function runPhase2Suite() {
  console.log('\n================================================================');
  console.log('🛡️  EDUSPHERE PHASE 2: IDENTITY & INSTRUCTOR ONBOARDING SUITE');
  console.log('================================================================\n');

  const users = new Map<string, IUser>();
  const applications = new Map<string, IInstructorApplication>();
  const auditLogs: any[] = [];

  const learnerUser: IUser = {
    id: 'user-learner-p2',
    email: 'learner@marketplace.edu',
    passwordHash: 'hash',
    fullName: 'Sara Learner',
    globalRole: 'STANDARD_USER',
    activeRole: 'LEARNER',
    authorizedRoles: ['LEARNER'],
    accountStatus: 'ACTIVE',
    tokenVersion: 0,
    security: { isEmailVerified: true, twoFactorEnabled: false },
    createdAt: new Date().toISOString(),
  };

  const suspendedUser: IUser = {
    ...learnerUser,
    id: 'user-suspended-p2',
    email: 'suspended@marketplace.edu',
    fullName: 'Suspended User',
    accountStatus: 'SUSPENDED',
  };

  const adminUser: IUser = {
    id: 'user-admin-p2',
    email: 'admin@marketplace.edu',
    passwordHash: 'hash',
    fullName: 'Marketplace Admin',
    globalRole: 'PLATFORM_SUPERADMIN',
    activeRole: 'ADMIN',
    authorizedRoles: ['ADMIN'],
    accountStatus: 'ACTIVE',
    tokenVersion: 0,
    security: { isEmailVerified: true, twoFactorEnabled: false },
    createdAt: new Date().toISOString(),
  };

  const escalatedFakeAdmin: IUser = {
    id: 'user-fake-admin-p2',
    email: 'fakeadmin@marketplace.edu',
    passwordHash: 'hash',
    fullName: 'Former Institutional Admin',
    globalRole: 'STANDARD_USER',
    activeRole: 'ADMIN', // Tampered / stale activeRole without PLATFORM_SUPERADMIN
    authorizedRoles: ['LEARNER'],
    accountStatus: 'ACTIVE',
    tokenVersion: 0,
    security: { isEmailVerified: true, twoFactorEnabled: false },
    createdAt: new Date().toISOString(),
  };

  users.set(learnerUser.id, learnerUser);
  users.set(suspendedUser.id, suspendedUser);
  users.set(adminUser.id, adminUser);
  users.set(escalatedFakeAdmin.id, escalatedFakeAdmin);

  const origGetByEmail = repo.getUserByEmail.bind(repo);
  const origGetById = repo.getUserById.bind(repo);
  const origGetTokenVersion = repo.getUserTokenVersion.bind(repo);
  const origGetAuthState = repo.getUserAuthState.bind(repo);
  const origCreateUser = repo.createUser.bind(repo);
  const origUpdateUserRole = repo.updateUserRole.bind(repo);
  const origGrantInstructorRole = repo.grantInstructorRole.bind(repo);
  const origRestoreUserAuth = repo.restoreUserInstructorAuthorization.bind(repo);
  const origCreateApp = repo.createInstructorApplication.bind(repo);
  const origDeleteApp = repo.deleteInstructorApplication.bind(repo);
  const origGetApps = repo.getInstructorApplications.bind(repo);
  const origGetAppById = repo.getInstructorApplicationById.bind(repo);
  const origGetLatestApp = repo.getLatestInstructorApplicationByUser.bind(repo);
  const origUpdateApp = repo.updateInstructorApplication.bind(repo);
  const origCreateAuditLog = repo.createAuditLog.bind(repo);

  repo.getUserByEmail = async (email: string) =>
    Array.from(users.values()).find(u => u.email === email.toLowerCase().trim()) || null;
  repo.getUserById = async (id: string) => users.get(id) || null;
  repo.getUserTokenVersion = async (id: string) => (users.has(id) ? (users.get(id)!.tokenVersion ?? 0) : null);
  repo.getUserAuthState = async (id: string) => {
    const u = users.get(id);
    if (!u) return null;
    return {
      id: u.id,
      tokenVersion: u.tokenVersion ?? 0,
      accountStatus: u.accountStatus || 'ACTIVE',
      globalRole: u.globalRole,
      activeRole: u.activeRole,
      authorizedRoles: u.authorizedRoles,
      institutionId: u.institutionId,
    };
  };
  repo.createUser = async (userData: IUser) => {
    users.set(userData.id, userData);
    return userData;
  };
  repo.updateUserRole = async (userId: string, newRole: any) => {
    const u = users.get(userId);
    if (!u) return null;
    u.activeRole = newRole;
    return u;
  };
  repo.grantInstructorRole = async (userId: string, profile: any) => {
    const u = users.get(userId);
    if (!u) return null;
    const set = new Set(u.authorizedRoles || [u.activeRole]);
    set.add('LEARNER');
    set.add('INSTRUCTOR');
    u.authorizedRoles = Array.from(set) as any;
    u.instructorProfile = profile;
    return u;
  };
  repo.restoreUserInstructorAuthorization = async (userId: string, authorizedRoles: any[], instructorProfile?: any) => {
    const u = users.get(userId);
    if (!u) return null;
    u.authorizedRoles = [...authorizedRoles];
    if (instructorProfile) {
      u.instructorProfile = instructorProfile;
    } else {
      delete u.instructorProfile;
    }
    return u;
  };
  repo.createInstructorApplication = async (appData: IInstructorApplication) => {
    applications.set(appData.id, appData);
    return appData;
  };
  repo.deleteInstructorApplication = async (id: string) => applications.delete(id);
  repo.getInstructorApplications = async (filters?: { status?: string; userId?: string }) => {
    return Array.from(applications.values()).filter(a => {
      if (filters?.status && a.status !== filters.status.toUpperCase()) return false;
      if (filters?.userId && a.userId !== filters.userId) return false;
      return true;
    });
  };
  repo.getInstructorApplicationById = async (id: string) => applications.get(id) || null;
  repo.getLatestInstructorApplicationByUser = async (userId: string) => {
    const list = Array.from(applications.values())
      .filter(a => a.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return list[0] || null;
  };
  repo.updateInstructorApplication = async (id: string, updates: Partial<IInstructorApplication>) => {
    const existing = applications.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...updates };
    applications.set(id, updated);
    return updated;
  };
  repo.createAuditLog = async (log: any) => {
    auditLogs.push(log);
  };

  try {
    const learnerToken = signToken({
      id: learnerUser.id,
      email: learnerUser.email,
      fullName: learnerUser.fullName,
      globalRole: learnerUser.globalRole,
      activeRole: learnerUser.activeRole,
      authorizedRoles: learnerUser.authorizedRoles,
    });

    const adminToken = signToken({
      id: adminUser.id,
      email: adminUser.email,
      fullName: adminUser.fullName,
      globalRole: adminUser.globalRole,
      activeRole: adminUser.activeRole,
      authorizedRoles: adminUser.authorizedRoles,
    });

    const fakeAdminToken = signToken({
      id: escalatedFakeAdmin.id,
      email: escalatedFakeAdmin.email,
      fullName: escalatedFakeAdmin.fullName,
      globalRole: 'PLATFORM_SUPERADMIN', // Even forged JWT claim cannot bypass persisted DB check!
      activeRole: 'ADMIN',
      authorizedRoles: ['ADMIN'],
    });

    const suspendedToken = signToken({
      id: suspendedUser.id,
      email: suspendedUser.email,
      fullName: suspendedUser.fullName,
      globalRole: 'STANDARD_USER',
      activeRole: 'LEARNER',
    });

    await test('Public registration starts strictly as LEARNER and rejects INSTRUCTOR/ADMIN', async () => {
      const okRes = await request(app).post('/api/auth/register').send({
        fullName: 'New Marketplace Learner',
        email: 'newlearner@edusphere.test',
        password: 'StrongPassword#2026!',
      });
      assert.strictEqual(okRes.status, 201);
      assert.strictEqual(okRes.body.user.activeRole, 'LEARNER');
      assert.deepStrictEqual(okRes.body.user.authorizedRoles, ['LEARNER']);

      const legacyIgnoredRes = await request(app).post('/api/auth/register').send({
        fullName: 'Legacy Student Payload',
        email: 'legacystudent@edusphere.test',
        password: 'StrongPassword#2026!',
        role: 'STUDENT',
      });
      assert.strictEqual(legacyIgnoredRes.status, 201);
      assert.strictEqual(legacyIgnoredRes.body.user.activeRole, 'LEARNER');
      assert.deepStrictEqual(legacyIgnoredRes.body.user.authorizedRoles, ['LEARNER']);

      for (const blockedRole of ['INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN', 'INSTITUTION_ADMIN']) {
        const res = await request(app).post('/api/auth/register').send({
          fullName: 'Privilege Test',
          email: `blocked-${blockedRole}@edusphere.test`,
          password: 'StrongPassword#2026!',
          role: blockedRole,
        });
        assert([400, 403].includes(res.status), `Expected 400/403 for ${blockedRole}, got ${res.status}`);
      }
    });

    await test('Suspended accounts and tampered/forged ADMIN JWTs are rejected by requireAuth & requireAdmin', async () => {
      const suspRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${suspendedToken}`);
      assert.strictEqual(suspRes.status, 403);

      const forgedRes = await request(app)
        .get('/api/admin/instructor-applications')
        .set('Authorization', `Bearer ${fakeAdminToken}`);
      assert.strictEqual(forgedRes.status, 403);

      const learnerAdminAttempt = await request(app)
        .get('/api/admin/instructor-applications')
        .set('Authorization', `Bearer ${learnerToken}`);
      assert.strictEqual(learnerAdminAttempt.status, 403);
    });

    await test('requireAdmin enforces accountStatus and tokenVersion directly against persisted state', async () => {
      let status = 200;
      const req: any = {
        user: {
          id: adminUser.id,
          email: adminUser.email,
          fullName: adminUser.fullName,
          globalRole: 'PLATFORM_SUPERADMIN',
          activeRole: 'ADMIN',
          tokenVersion: 99, // Stale tokenVersion
        },
      };
      const res: any = {
        status: (code: number) => {
          status = code;
          return { json: () => undefined };
        },
      };
      await requireAdmin(req, res, () => {
        status = 200;
      });
      assert.strictEqual(status, 401, 'Mismatched tokenVersion must fail requireAdmin with 401');
    });

    await test('Learner cannot switch to INSTRUCTOR before application approval', async () => {
      const res = await request(app)
        .post('/api/auth/switch-role')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ newRole: 'INSTRUCTOR' });
      assert.strictEqual(res.status, 403);
    });

    let firstAppId = '';
    await test('Learner submits InstructorApplication, duplicate pending is blocked (409), and /me returns status', async () => {
      const applyRes = await request(app)
        .post('/api/instructors/apply')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({
          headline: 'Distributed Systems & Cloud Architect',
          bio: '10 years building production Node.js, MongoDB, and cloud distributed systems courses.',
          expertiseCategories: ['Software Engineering', 'Cloud & DevOps'],
          portfolioUrl: 'https://portfolio.example.edu/sara',
        });
      assert.strictEqual(applyRes.status, 201);
      assert.strictEqual(applyRes.body.application.status, 'PENDING');
      firstAppId = applyRes.body.application.id;

      const dupRes = await request(app)
        .post('/api/instructors/apply')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({
          headline: 'Duplicate Application Attempt',
          bio: 'Attempting to submit a second simultaneous pending application.',
          expertiseCategories: ['Software Engineering'],
        });
      assert.strictEqual(dupRes.status, 409);

      const meRes = await request(app)
        .get('/api/instructors/me/application')
        .set('Authorization', `Bearer ${learnerToken}`);
      assert.strictEqual(meRes.status, 200);
      assert.strictEqual(meRes.body.application.id, firstAppId);
      assert.strictEqual(meRes.body.isInstructor, false);
    });

    let approvedAppId = '';
    await test('ADMIN rejection requires remarks and preserves ability to reapply; ADMIN approval adds INSTRUCTOR without removing LEARNER', async () => {
      const badReject = await request(app)
        .patch(`/api/admin/instructor-applications/${firstAppId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'REJECT' });
      assert.strictEqual(badReject.status, 400);

      const rejectRes = await request(app)
        .patch(`/api/admin/instructor-applications/${firstAppId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'REJECT', remarks: 'Please add sample syllabus details to your bio.' });
      assert.strictEqual(rejectRes.status, 200);
      assert.strictEqual(rejectRes.body.application.status, 'REJECTED');

      const reapplyRes = await request(app)
        .post('/api/instructors/apply')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({
          headline: 'Principal Cloud & Distributed Systems Educator',
          bio: '10 years building production systems; attached sample syllabus covering Consensus, Raft, and Storage Engines.',
          expertiseCategories: ['Software Engineering', 'Cloud & DevOps'],
        });
      assert.strictEqual(reapplyRes.status, 201);
      approvedAppId = reapplyRes.body.application.id;

      const approveRes = await request(app)
        .patch(`/api/admin/instructor-applications/${approvedAppId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'APPROVE', remarks: 'Verified curriculum background' });
      assert.strictEqual(approveRes.status, 200);
      assert.strictEqual(approveRes.body.application.status, 'APPROVED');

      const reReview = await request(app)
        .patch(`/api/admin/instructor-applications/${approvedAppId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'REJECT', remarks: 'Too late' });
      assert.strictEqual(reReview.status, 409);

      const updatedUser = users.get(learnerUser.id)!;
      assert(updatedUser.authorizedRoles?.includes('INSTRUCTOR'), 'Approved applicant must gain INSTRUCTOR');
      assert(updatedUser.authorizedRoles?.includes('LEARNER'), 'Approved applicant must keep LEARNER');
      assert.strictEqual(updatedUser.globalRole, 'STANDARD_USER');
    });

    await test('Dual-role user seamlessly switches LEARNER <-> INSTRUCTOR without lockout and still cannot escalate to ADMIN', async () => {
      const toInst = await request(app)
        .post('/api/auth/switch-role')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ newRole: 'INSTRUCTOR' });
      assert.strictEqual(toInst.status, 200);
      assert.strictEqual(toInst.body.user.activeRole, 'INSTRUCTOR');
      assert(toInst.body.user.authorizedRoles.includes('LEARNER'));
      assert(toInst.body.user.authorizedRoles.includes('INSTRUCTOR'));

      const toLearner = await request(app)
        .post('/api/auth/switch-role')
        .set('Authorization', `Bearer ${toInst.body.token}`)
        .send({ newRole: 'LEARNER' });
      assert.strictEqual(toLearner.status, 200);
      assert.strictEqual(toLearner.body.user.activeRole, 'LEARNER');

      const toAdmin = await request(app)
        .post('/api/auth/switch-role')
        .set('Authorization', `Bearer ${toLearner.body.token}`)
        .send({ newRole: 'ADMIN' });
      assert.strictEqual(toAdmin.status, 403);
    });

    await test('Migration helper demotes INSTITUTION_ADMIN cleanly (never ADMIN), retains INSTRUCTOR, and bumps tokenVersion', () => {
      const instAdminTarget = computePhase2UserTargetState(
        {
          id: 'u-inst-admin',
          globalRole: 'STANDARD_USER',
          activeRole: 'INSTITUTION_ADMIN',
          authorizedRoles: ['INSTITUTION_ADMIN'],
        },
        0
      );
      assert.strictEqual(instAdminTarget.globalRole, 'STANDARD_USER');
      assert.strictEqual(instAdminTarget.activeRole, 'LEARNER');
      assert.deepStrictEqual(instAdminTarget.authorizedRoles, ['LEARNER']);
      assert.strictEqual(instAdminTarget.needsAdminReview, true);
      assert.strictEqual(instAdminTarget.bumpTokenVersion, true);

      const instAdminWithCourse = computePhase2UserTargetState(
        {
          id: 'u-inst-admin-author',
          globalRole: 'STANDARD_USER',
          activeRole: 'INSTITUTION_ADMIN',
          authorizedRoles: ['INSTITUTION_ADMIN'],
        },
        2
      );
      assert.strictEqual(instAdminWithCourse.activeRole, 'LEARNER');
      assert.deepStrictEqual(instAdminWithCourse.authorizedRoles, ['LEARNER', 'INSTRUCTOR']);
      assert.strictEqual(instAdminWithCourse.globalRole, 'STANDARD_USER');

      const existingInstructor = computePhase2UserTargetState(
        {
          id: 'u-inst',
          globalRole: 'STANDARD_USER',
          activeRole: 'INSTRUCTOR',
          authorizedRoles: ['INSTRUCTOR'],
        },
        3
      );
      assert.strictEqual(existingInstructor.activeRole, 'INSTRUCTOR');
      assert.deepStrictEqual(existingInstructor.authorizedRoles, ['INSTRUCTOR', 'LEARNER']);

      const superAdmin = computePhase2UserTargetState(
        {
          id: 'u-root',
          globalRole: 'PLATFORM_SUPERADMIN',
          activeRole: 'PLATFORM_ADMIN',
          authorizedRoles: ['PLATFORM_ADMIN'],
        },
        0
      );
      assert.strictEqual(superAdmin.globalRole, 'PLATFORM_SUPERADMIN');
      assert.strictEqual(superAdmin.activeRole, 'ADMIN');
      assert(superAdmin.authorizedRoles.includes('ADMIN'));
    });

    await test('Migration covers unverified, suspended, disabled instructors & conflicting role claims cleanly', () => {
      // 2. Unverified instructor
      const unverified = computePhase2UserTargetState(
        {
          id: 'u-unverified-inst',
          globalRole: 'STANDARD_USER',
          activeRole: 'INSTRUCTOR',
          authorizedRoles: ['INSTRUCTOR'],
          security: { isEmailVerified: false, twoFactorEnabled: false },
        },
        2
      );
      assert.strictEqual(unverified.activeRole, 'LEARNER');
      assert.deepStrictEqual(unverified.authorizedRoles, ['LEARNER']);
      assert.strictEqual(unverified.needsAdminReview, true);
      assert.strictEqual(unverified.bumpTokenVersion, true);

      // 6. Suspended instructor
      const suspendedInst = computePhase2UserTargetState(
        {
          id: 'u-suspended-inst',
          globalRole: 'STANDARD_USER',
          activeRole: 'INSTRUCTOR',
          authorizedRoles: ['INSTRUCTOR', 'LEARNER'],
          isSuspended: true,
          tokenVersion: 0,
        },
        1
      );
      assert.strictEqual(suspendedInst.accountStatus, 'SUSPENDED');
      assert.strictEqual(suspendedInst.bumpTokenVersion, true);

      // 7. Disabled instructor via legacy status field
      const disabledInst = computePhase2UserTargetState(
        {
          id: 'u-disabled-inst',
          globalRole: 'STANDARD_USER',
          activeRole: 'INSTRUCTOR',
          authorizedRoles: ['INSTRUCTOR', 'LEARNER'],
          status: 'DISABLED',
          tokenVersion: 0,
        },
        1
      );
      assert.strictEqual(disabledInst.accountStatus, 'DISABLED');
      assert.strictEqual(disabledInst.bumpTokenVersion, true);

      // Idempotency after first migration
      const disabledSecondPass = computePhase2UserTargetState(
        {
          id: 'u-disabled-inst',
          globalRole: 'STANDARD_USER',
          activeRole: 'INSTRUCTOR',
          authorizedRoles: ['INSTRUCTOR', 'LEARNER'],
          accountStatus: 'DISABLED',
          migratedAt: '2026-12-28T00:00:00.000Z',
          tokenVersion: 1,
        },
        1
      );
      assert.strictEqual(disabledSecondPass.accountStatus, 'DISABLED');
      assert.strictEqual(disabledSecondPass.bumpTokenVersion, false);

      // 9. Ordinary learner
      const ordinaryLearner = computePhase2UserTargetState(
        {
          id: 'u-student',
          globalRole: 'STANDARD_USER',
          activeRole: 'STUDENT',
          authorizedRoles: ['STUDENT'],
        },
        0
      );
      assert.strictEqual(ordinaryLearner.activeRole, 'LEARNER');
      assert.deepStrictEqual(ordinaryLearner.authorizedRoles, ['LEARNER']);
      assert.strictEqual(ordinaryLearner.bumpTokenVersion, true);

      // 10a. Conflicting admin claim while activeRole is LEARNER on STANDARD_USER
      const conflictingAdminClaim = computePhase2UserTargetState(
        {
          id: 'u-conflict-admin',
          globalRole: 'STANDARD_USER',
          activeRole: 'LEARNER',
          authorizedRoles: ['LEARNER', 'ADMIN', 'PLATFORM_ADMIN'],
        },
        0
      );
      assert.strictEqual(conflictingAdminClaim.globalRole, 'STANDARD_USER');
      assert.deepStrictEqual(conflictingAdminClaim.authorizedRoles, ['LEARNER']);
      assert.strictEqual(conflictingAdminClaim.needsAdminReview, true);
      assert.strictEqual(conflictingAdminClaim.bumpTokenVersion, true);

      // 10b. Dual instructor currently acting as LEARNER with legacy STUDENT role
      const dualActiveLearner = computePhase2UserTargetState(
        {
          id: 'u-dual-learner',
          globalRole: 'STANDARD_USER',
          activeRole: 'LEARNER',
          authorizedRoles: ['INSTRUCTOR', 'STUDENT'],
        },
        2
      );
      assert.strictEqual(dualActiveLearner.activeRole, 'LEARNER');
      assert.deepStrictEqual(dualActiveLearner.authorizedRoles, ['INSTRUCTOR', 'LEARNER']);
      assert.strictEqual(dualActiveLearner.bumpTokenVersion, true);
    });

    await test('Legacy privileged & principal endpoints enforce authoritative requireAdmin & institutionId scope', async () => {
      const legacyHealthFail = await request(app)
        .get('/api/health')
        .set('Authorization', `Bearer ${fakeAdminToken}`);
      assert.strictEqual(legacyHealthFail.status, 403);

      const supportFail = await request(app)
        .get('/api/support/tickets')
        .set('Authorization', `Bearer ${fakeAdminToken}`);
      assert.strictEqual(supportFail.status, 403);

      const tenantStatusFail = await request(app)
        .patch('/api/tenants/tenant-x/status')
        .set('Authorization', `Bearer ${fakeAdminToken}`)
        .send({ status: 'VERIFIED' });
      assert.strictEqual(tenantStatusFail.status, 404);

      const fakeInstAdmin: IUser = {
        id: 'user-null-inst-admin',
        email: 'nullinst@marketplace.edu',
        passwordHash: 'hash',
        fullName: 'Null Institution Admin',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTITUTION_ADMIN',
        authorizedRoles: ['LEARNER'], // Not authorized as INSTITUTION_ADMIN + no institutionId
        institutionId: null,
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
        security: { isEmailVerified: true, twoFactorEnabled: false },
        createdAt: new Date().toISOString(),
      };
      users.set(fakeInstAdmin.id, fakeInstAdmin);
      const nullInstToken = signToken({
        id: fakeInstAdmin.id,
        email: fakeInstAdmin.email,
        fullName: fakeInstAdmin.fullName,
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTITUTION_ADMIN',
        institutionId: null,
      });
      const principalFail = await request(app)
        .get('/api/principal/overview')
        .set('Authorization', `Bearer ${nullInstToken}`);
      assert.strictEqual(principalFail.status, 404);
    });

    await test('Audit-log write failure atomically rolls back application creation and role grants', async () => {
      const applicant2: IUser = {
        ...learnerUser,
        id: 'user-rollback-p2',
        email: 'rollback@marketplace.edu',
        authorizedRoles: ['LEARNER'],
      };
      users.set(applicant2.id, applicant2);
      const applicant2Token = signToken({
        id: applicant2.id,
        email: applicant2.email,
        fullName: applicant2.fullName,
        globalRole: applicant2.globalRole,
        activeRole: applicant2.activeRole,
        authorizedRoles: applicant2.authorizedRoles,
      });

      const savedAuditMock = repo.createAuditLog;
      repo.createAuditLog = async () => {
        throw new Error('Simulated audit log write failure');
      };

      const failApply = await request(app)
        .post('/api/instructors/apply')
        .set('Authorization', `Bearer ${applicant2Token}`)
        .send({
          headline: 'Rollback Test Instructor',
          bio: 'Testing rollback when mandatory audit logging fails during application submission.',
          expertiseCategories: ['Computer Science'],
        });
      assert.strictEqual(failApply.status, 500);
      const leftover = Array.from(applications.values()).filter(a => a.userId === applicant2.id);
      assert.strictEqual(leftover.length, 0, 'Created application must roll back if audit log write fails');

      // Now create valid application with working audit log, then fail audit on approval
      repo.createAuditLog = savedAuditMock;
      const okApply = await request(app)
        .post('/api/instructors/apply')
        .set('Authorization', `Bearer ${applicant2Token}`)
        .send({
          headline: 'Rollback Approval Test Instructor',
          bio: 'Testing rollback when mandatory audit logging fails during administrative approval.',
          expertiseCategories: ['Computer Science'],
        });
      assert.strictEqual(okApply.status, 201);
      const appId = okApply.body.application.id;

      repo.createAuditLog = async () => {
        throw new Error('Simulated approval audit failure');
      };
      const failApprove = await request(app)
        .patch(`/api/admin/instructor-applications/${appId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'APPROVE', remarks: 'Testing rollback' });
      assert.strictEqual(failApprove.status, 500);

      const postFailUser = users.get(applicant2.id)!;
      const postFailApp = applications.get(appId)!;
      assert(!postFailUser.authorizedRoles?.includes('INSTRUCTOR'), 'INSTRUCTOR grant must roll back on audit failure');
      assert.strictEqual(postFailApp.status, 'PENDING', 'Application status must revert to PENDING on audit failure');

      repo.createAuditLog = savedAuditMock;
    });

    console.log(`\n📊 PHASE 2 TEST RESULTS: ${passed} OF ${total} TESTS PASSED (100%)\n`);
  } finally {
    repo.getUserByEmail = origGetByEmail;
    repo.getUserById = origGetById;
    repo.getUserTokenVersion = origGetTokenVersion;
    repo.getUserAuthState = origGetAuthState;
    repo.createUser = origCreateUser;
    repo.updateUserRole = origUpdateUserRole;
    repo.grantInstructorRole = origGrantInstructorRole;
    repo.restoreUserInstructorAuthorization = origRestoreUserAuth;
    repo.createInstructorApplication = origCreateApp;
    repo.deleteInstructorApplication = origDeleteApp;
    repo.getInstructorApplications = origGetApps;
    repo.getInstructorApplicationById = origGetAppById;
    repo.getLatestInstructorApplicationByUser = origGetLatestApp;
    repo.updateInstructorApplication = origUpdateApp;
    repo.createAuditLog = origCreateAuditLog;
  }
  process.exit(passed === total ? 0 : 1);
}

runPhase2Suite().catch((err) => {
  console.error('Fatal Phase 2 suite failure:', err);
  process.exit(1);
});
