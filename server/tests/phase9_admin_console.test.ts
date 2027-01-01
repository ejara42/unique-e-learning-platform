process.env.NODE_ENV = 'test';
import assert from 'node:assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app, ready } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import {
  EnrollmentModel,
  PayoutModel,
  RefundModel,
  SupportTicketModel,
  UserModel,
} from '../src/models';
import { IAuditLog, ICourse, IUser } from '../src/types';

function runTest(name: string, fn: () => Promise<void>): Promise<void> {
  return fn().then(
    () => {
      console.log(`  PASS: ${name}`);
    },
    (err) => {
      console.error(`  FAIL: ${name}`);
      console.error(err);
      throw err;
    }
  );
}

async function runPhase9Tests() {
  await ready;
  console.log('\n[Phase 9 Unified Marketplace Admin Console Test Suite]');

  const users = new Map<string, IUser>();
  const courses = new Map<string, ICourse>();
  const tickets = new Map<string, any>();
  const auditLogs: IAuditLog[] = [];

  const adminUser: IUser = {
    id: 'p9-admin-1',
    email: 'admin@edusphere.test',
    passwordHash: 'hash',
    fullName: 'Marketplace Admin',
    globalRole: 'PLATFORM_SUPERADMIN',
    activeRole: 'ADMIN',
    authorizedRoles: ['ADMIN'],
    institutionId: null,
    accountStatus: 'ACTIVE',
    tokenVersion: 0,
    security: { isEmailVerified: true, twoFactorEnabled: false },
    createdAt: new Date().toISOString(),
  };

  const legacyInstAdmin: IUser = {
    id: 'p9-former-dean',
    email: 'former.dean@edusphere.test',
    passwordHash: 'hash',
    fullName: 'Former Dean User',
    globalRole: 'STANDARD_USER',
    activeRole: 'INSTITUTION_ADMIN' as any,
    authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
    migratedFromRole: 'INSTITUTION_ADMIN',
    institutionId: null,
    accountStatus: 'ACTIVE',
    tokenVersion: 0,
    security: { isEmailVerified: true, twoFactorEnabled: false },
    createdAt: new Date().toISOString(),
  };

  const learnerUser: IUser = {
    id: 'p9-learner-1',
    email: 'learner@edusphere.test',
    passwordHash: 'hash',
    fullName: 'Sara Learner',
    globalRole: 'STANDARD_USER',
    activeRole: 'LEARNER',
    authorizedRoles: ['LEARNER'],
    institutionId: null,
    accountStatus: 'ACTIVE',
    tokenVersion: 0,
    security: { isEmailVerified: true, twoFactorEnabled: false },
    createdAt: new Date().toISOString(),
  };

  users.set(adminUser.id, adminUser);
  users.set(legacyInstAdmin.id, legacyInstAdmin);
  users.set(learnerUser.id, learnerUser);

  courses.set('p9-course-pending', {
    id: 'p9-course-pending',
    tenantId: null,
    slug: 'p9-course-pending',
    title: 'Phase 9 Distributed Systems',
    tagline: 'Marketplace moderation candidate',
    description: 'Comprehensive curriculum for distributed backends.',
    category: 'Computer Science',
    categorySlug: 'computer-science',
    level: 'ADVANCED',
    instructorId: legacyInstAdmin.id,
    instructorName: legacyInstAdmin.fullName,
    price: 49,
    priceMinor: 4900,
    currency: 'USD',
    currencyMinorUnit: 2,
    approvalStatus: 'PENDING_REVIEW',
    isPublished: false,
    enrolledCount: 0,
    rating: 0,
    ratingCount: 0,
    learningOutcomes: ['Design resilient consensus'],
    requirements: [],
    targetAudience: [],
    legacySlugs: [],
    modules: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  tickets.set('tkt-p9-1', {
    id: 'tkt-p9-1',
    fullName: 'Sara Learner',
    email: 'learner@edusphere.test',
    category: 'GENERAL',
    subject: 'Course player audio question',
    message: 'Checking transcript captions toggle.',
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  });

  const makeToken = (u: IUser) =>
    jwt.sign(
      {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        globalRole: u.globalRole,
        activeRole: u.activeRole,
        authorizedRoles: u.authorizedRoles,
        institutionId: u.institutionId ?? null,
        tokenVersion: u.tokenVersion ?? 0,
      },
      config.jwtSecret,
      { expiresIn: '1h' }
    );

  const adminToken = makeToken(adminUser);
  const formerDeanToken = makeToken(legacyInstAdmin);
  const learnerToken = makeToken(learnerUser);

  const origGetUserById = repo.getUserById;
  const origGetUserTokenVersion = repo.getUserTokenVersion;
  const origGetUserAuthState = repo.getUserAuthState;
  const origGetUserByEmail = repo.getUserByEmail;
  const origGetUsers = repo.getUsers;
  const origCreateUser = repo.createUser;
  const origGetCourses = repo.getCourses;
  const origGetCourseById = repo.getCourseById;
  const origUpdateCourse = repo.updateCourse;
  const origGetAuditLogs = repo.getAuditLogs;
  const origCreateAuditLog = repo.createAuditLog;
  const origGetInstructorApps = repo.getInstructorApplications;

  const origTicketCount = SupportTicketModel.countDocuments;
  const origTicketFind = SupportTicketModel.find;
  const origTicketFindOneAndUpdate = SupportTicketModel.findOneAndUpdate;
  const origRefundCount = RefundModel.countDocuments;
  const origPayoutCount = PayoutModel.countDocuments;
  const origEnrollmentCount = EnrollmentModel.countDocuments;
  const origUserFindOneAndUpdate = UserModel.findOneAndUpdate;

  repo.getUserById = async (id: string) => users.get(id) || null;
  repo.getUserTokenVersion = async (id: string) => users.get(id)?.tokenVersion ?? null;
  repo.getUserAuthState = async (id: string) => {
    const u = users.get(id);
    if (!u) return null;
    return {
      accountStatus: u.accountStatus || 'ACTIVE',
      tokenVersion: u.tokenVersion ?? 0,
      globalRole: u.globalRole,
      activeRole: u.activeRole,
      authorizedRoles: u.authorizedRoles,
    };
  };
  repo.getUserByEmail = async (email: string) =>
    Array.from(users.values()).find((u) => u.email === email) || null;
  repo.getUsers = async () => Array.from(users.values());
  repo.createUser = async (user: IUser) => {
    users.set(user.id, user);
    return user;
  };
  repo.getCourses = async () => Array.from(courses.values());
  repo.getCourseById = async (id: string) => courses.get(id) || null;
  repo.updateCourse = async (id: string, patch: Partial<ICourse>) => {
    const existing = courses.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    courses.set(id, updated);
    return updated;
  };
  repo.getAuditLogs = async () => [...auditLogs];
  repo.createAuditLog = async (log: IAuditLog) => {
    auditLogs.unshift(log);
    return log;
  };
  repo.getInstructorApplications = async () => [];

  (SupportTicketModel as any).countDocuments = async () =>
    Array.from(tickets.values()).filter((t) => t.status === 'OPEN').length;
  (SupportTicketModel as any).find = (q: any = {}) => ({
    sort: () => ({
      limit: () => ({
        lean: async () =>
          Array.from(tickets.values()).filter(
            (t) => (!q.status || t.status === q.status) && (!q.category || t.category === q.category)
          ),
      }),
    }),
  });
  (SupportTicketModel as any).findOneAndUpdate = (q: any, update: any) => ({
    lean: async () => {
      const target = tickets.get(q.id);
      if (!target) return null;
      Object.assign(target, update.$set || {});
      return target;
    },
  });

  (RefundModel as any).countDocuments = async () => 0;
  (PayoutModel as any).countDocuments = async () => 0;
  (EnrollmentModel as any).countDocuments = async () => 3;
  (UserModel as any).findOneAndUpdate = (q: any, update: any) => ({
    lean: async () => {
      const existing = users.get(q.id);
      if (!existing) return null;
      const next = {
        ...existing,
        ...(update.$set || {}),
        tokenVersion: (existing.tokenVersion || 0) + (update.$inc?.tokenVersion || 0),
      };
      users.set(q.id, next);
      return next;
    },
  });

  try {
    await runTest('1. Unmounted /api/tenants and /api/principal return 404 after multi-tenant removal', async () => {
      const r1 = await request(app).get('/api/tenants');
      assert.strictEqual(r1.status, 404);
      const r2 = await request(app).get('/api/principal/overview').set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(r2.status, 404);
    });

    await runTest('2. requireAdmin blocks non-admins and former INSTITUTION_ADMIN on /api/admin/metrics & /support-tickets', async () => {
      const unauth = await request(app).get('/api/admin/metrics');
      assert.strictEqual(unauth.status, 401);

      const learnerDeny = await request(app)
        .get('/api/admin/metrics')
        .set('Authorization', `Bearer ${learnerToken}`);
      assert.strictEqual(learnerDeny.status, 403);

      const formerDeanDeny = await request(app)
        .get('/api/admin/support-tickets')
        .set('Authorization', `Bearer ${formerDeanToken}`);
      assert.strictEqual(formerDeanDeny.status, 403);
    });

    await runTest('3. GET /api/admin/metrics & /api/admin/courses return marketplace KPIs and pending moderation queue', async () => {
      const mRes = await request(app)
        .get('/api/admin/metrics')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(mRes.status, 200);
      assert.strictEqual(mRes.body.metrics.totalUsers, 3);
      assert.strictEqual(mRes.body.metrics.pendingCourseReviews, 1);
      assert.strictEqual(mRes.body.metrics.openSupportTickets, 1);

      const cRes = await request(app)
        .get('/api/admin/courses?approvalStatus=PENDING_REVIEW')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(cRes.status, 200);
      assert.strictEqual(cRes.body.courses.length, 1);
      assert.strictEqual(cRes.body.courses[0].id, 'p9-course-pending');
    });

    await runTest('4. PATCH /api/admin/courses/:id/moderate separates APPROVED from PUBLISHED and enforces full lifecycle', async () => {
      // Direct PENDING_REVIEW -> PUBLISHED must be rejected (409)
      const skipRes = await request(app)
        .patch('/api/admin/courses/p9-course-pending/moderate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PUBLISHED', remarks: 'Attempt to skip approval step.' });
      assert.strictEqual(skipRes.status, 409);

      // Step 1: Approve (remains unpublished)
      const approveRes = await request(app)
        .patch('/api/admin/courses/p9-course-pending/moderate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'APPROVED', remarks: 'Content reviewed and approved.' });
      assert.strictEqual(approveRes.status, 200);
      assert.strictEqual(approveRes.body.course.approvalStatus, 'APPROVED');
      assert.strictEqual(approveRes.body.course.isPublished, false);

      // Step 2: Publish (separate operation)
      const pubRes = await request(app)
        .patch('/api/admin/courses/p9-course-pending/moderate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PUBLISHED', remarks: 'Published to marketplace catalog.' });
      assert.strictEqual(pubRes.status, 200);
      assert.strictEqual(pubRes.body.course.approvalStatus, 'PUBLISHED');
      assert.strictEqual(pubRes.body.course.isPublished, true);

      // Step 3: Unpublish & verify unpublished
      const unpubRes = await request(app)
        .patch('/api/admin/courses/p9-course-pending/moderate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'UNPUBLISHED' });
      assert.strictEqual(unpubRes.status, 200);
      assert.strictEqual(unpubRes.body.course.approvalStatus, 'UNPUBLISHED');
      assert.strictEqual(unpubRes.body.course.isPublished, false);

      // Step 4: Re-publish from UNPUBLISHED
      const rePubRes = await request(app)
        .patch('/api/admin/courses/p9-course-pending/moderate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PUBLISHED' });
      assert.strictEqual(rePubRes.status, 200);
      assert.strictEqual(rePubRes.body.course.isPublished, true);
    });

    await runTest('5. GET /api/admin/users filters migratedFromRole and PATCH /status bumps tokenVersion on SUSPEND', async () => {
      const migRes = await request(app)
        .get('/api/admin/users?migratedOnly=true')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(migRes.status, 200);
      assert.strictEqual(migRes.body.users.length, 1);
      assert.strictEqual(migRes.body.users[0].migratedFromRole, 'INSTITUTION_ADMIN');

      const suspRes = await request(app)
        .patch(`/api/admin/users/${learnerUser.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ accountStatus: 'SUSPENDED', remarks: 'Policy audit hold' });
      assert.strictEqual(suspRes.status, 200);
      assert.strictEqual(suspRes.body.user.accountStatus, 'SUSPENDED');
      assert.strictEqual(suspRes.body.user.tokenVersion, 1);

      // Suspended token must be blocked immediately
      const blockedSuspended = await request(app)
        .get('/api/courses/my-courses')
        .set('Authorization', `Bearer ${learnerToken}`);
      assert.strictEqual(blockedSuspended.status, 401);
    });

    await runTest('6. GET/PATCH /api/admin/support-tickets & GET /api/admin/audit-logs manage support workflow cleanly', async () => {
      const listRes = await request(app)
        .get('/api/admin/support-tickets?status=OPEN')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(listRes.status, 200);
      assert.strictEqual(listRes.body.tickets.length, 1);

      const updRes = await request(app)
        .patch('/api/admin/support-tickets/tkt-p9-1')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'RESOLVED', remarks: 'Captions enabled on player.' });
      assert.strictEqual(updRes.status, 200);
      assert.strictEqual(updRes.body.ticket.status, 'RESOLVED');

      const logsRes = await request(app)
        .get('/api/admin/audit-logs')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(logsRes.status, 200);
      assert.ok(logsRes.body.auditLogs.some((l: any) => l.action === 'SUPPORT_TICKET_UPDATED'));
      assert.ok(logsRes.body.auditLogs.some((l: any) => l.action === 'USER_ACCOUNT_STATUS_UPDATED'));
    });

    console.log('✅ All Phase 9 Unified Marketplace Admin Console tests passed.');
  } finally {
    repo.getUserById = origGetUserById;
    repo.getUserTokenVersion = origGetUserTokenVersion;
    repo.getUserAuthState = origGetUserAuthState;
    repo.getUserByEmail = origGetUserByEmail;
    repo.getUsers = origGetUsers;
    repo.createUser = origCreateUser;
    repo.getCourses = origGetCourses;
    repo.getCourseById = origGetCourseById;
    repo.updateCourse = origUpdateCourse;
    repo.getAuditLogs = origGetAuditLogs;
    repo.createAuditLog = origCreateAuditLog;
    repo.getInstructorApplications = origGetInstructorApps;
    (SupportTicketModel as any).countDocuments = origTicketCount;
    (SupportTicketModel as any).find = origTicketFind;
    (SupportTicketModel as any).findOneAndUpdate = origTicketFindOneAndUpdate;
    (RefundModel as any).countDocuments = origRefundCount;
    (PayoutModel as any).countDocuments = origPayoutCount;
    (EnrollmentModel as any).countDocuments = origEnrollmentCount;
    (UserModel as any).findOneAndUpdate = origUserFindOneAndUpdate;
  }
}

runPhase9Tests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Phase 9 suite error:', err);
    process.exit(1);
  });
