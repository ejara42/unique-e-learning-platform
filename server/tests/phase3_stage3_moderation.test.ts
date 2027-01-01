process.env.NODE_ENV = 'test';
import assert from 'assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { connectionState } from '../src/data/mongoConnection';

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

async function runStage3Suite() {
  console.log('\n================================================================');
  console.log('🛡️  EDUSPHERE PHASE 3 STAGE 3: COURSE MODERATION & ADMIN SUITE');
  console.log('================================================================\n');

  const users = new Map<string, any>([
    [
      'inst-owner',
      {
        id: 'inst-owner',
        email: 'owner@marketplace.edu',
        fullName: 'Dr. Owner Instructor',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['INSTRUCTOR', 'LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'inst-other',
      {
        id: 'inst-other',
        email: 'other@marketplace.edu',
        fullName: 'Other Instructor',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['INSTRUCTOR', 'LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'learner-user',
      {
        id: 'learner-user',
        email: 'learner@marketplace.edu',
        fullName: 'Marketplace Learner',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'forged-admin',
      {
        id: 'forged-admin',
        email: 'forged@marketplace.edu',
        fullName: 'Former InstAdmin',
        globalRole: 'STANDARD_USER',
        activeRole: 'ADMIN',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'platform-admin',
      {
        id: 'platform-admin',
        email: 'admin@marketplace.edu',
        fullName: 'Marketplace Admin',
        globalRole: 'PLATFORM_SUPERADMIN',
        activeRole: 'ADMIN',
        authorizedRoles: ['ADMIN'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
  ]);

  const courses = new Map<string, any>();
  const auditLogs: any[] = [];

  const origConnected = connectionState.isConnected;
  const origIsMongoActive = repo.isMongoActive.bind(repo);
  const origGetTv = repo.getUserTokenVersion.bind(repo);
  const origGetAuth = repo.getUserAuthState.bind(repo);
  const origCreateCourse = repo.createCourse.bind(repo);
  const origGetCourseById = repo.getCourseById.bind(repo);
  const origGetCourses = repo.getCourses.bind(repo);
  const origUpdateCourse = repo.updateCourse.bind(repo);
  const origCreateAuditLog = repo.createAuditLog.bind(repo);
  const origGetEnrollments = repo.getEnrollmentsByLearner.bind(repo);
  const origGetAssessment = repo.getAssessmentByCourseId.bind(repo);

  repo.isMongoActive = () => false; // Exercise deterministic compensating rollback in offline mode
  repo.getUserTokenVersion = async (id: string) => (users.has(id) ? users.get(id).tokenVersion : null);
  repo.getUserAuthState = async (id: string) => users.get(id) || null;
  repo.createCourse = async (c: any) => {
    courses.set(c.id, c);
    return c;
  };
  repo.getCourseById = async (id: string) => courses.get(id) || null;
  repo.getCourses = async () => Array.from(courses.values());
  repo.updateCourse = async (id: string, updates: any) => {
    const existing = courses.get(id);
    if (!existing) return null;
    const next = { ...existing, ...updates };
    courses.set(id, next);
    return next;
  };
  repo.createAuditLog = async (log: any) => {
    auditLogs.push(log);
  };
  repo.getEnrollmentsByLearner = async () => [];
  repo.getAssessmentByCourseId = async () => null;

  const ownerToken = signToken(users.get('inst-owner'));
  const otherToken = signToken(users.get('inst-other'));
  const learnerToken = signToken(users.get('learner-user'));
  const forgedAdminToken = signToken({ ...users.get('forged-admin'), globalRole: 'PLATFORM_SUPERADMIN' });
  const adminToken = signToken(users.get('platform-admin'));

  try {
    let courseId = '';

    await test('Course creation defaults to DRAFT and submit-review enforces ownership, state machine, and PENDING_REVIEW', async () => {
      const createRes = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Cloud Security Architecture',
          description: 'Zero trust, IAM boundaries, and cryptographic key management.',
          category: 'Cybersecurity',
          priceMinor: 7500,
          currency: 'USD',
        });
      assert.strictEqual(createRes.status, 201);
      courseId = createRes.body.course.id;
      assert.strictEqual(courses.get(courseId).approvalStatus, 'DRAFT');
      assert.strictEqual(courses.get(courseId).isPublished, false);

      // Non-owner and learner blocked (403)
      const otherSubmit = await request(app)
        .post(`/api/courses/${courseId}/submit-review`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({});
      assert.strictEqual(otherSubmit.status, 403);

      const learnerSubmit = await request(app)
        .post(`/api/courses/${courseId}/submit-review`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({});
      assert.strictEqual(learnerSubmit.status, 403);

      // Direct publish of unsubmitted DRAFT or PENDING_REVIEW via ADMIN blocked with 409
      const directDraftPublish = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PUBLISHED' });
      assert.strictEqual(directDraftPublish.status, 409);

      // Author submits DRAFT -> PENDING_REVIEW
      const submitRes = await request(app)
        .post(`/api/courses/${courseId}/submit-review`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({});
      assert.strictEqual(submitRes.status, 200, JSON.stringify(submitRes.body));
      assert.strictEqual(courses.get(courseId).approvalStatus, 'PENDING_REVIEW');
      assert.strictEqual(courses.get(courseId).isPublished, false);
      assert.strictEqual(auditLogs[auditLogs.length - 1].action, 'COURSE_SUBMITTED_FOR_REVIEW');

      // Direct PENDING_REVIEW -> PUBLISHED is blocked (Approval ≠ Publication)
      const directPendingPublish = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PUBLISHED' });
      assert.strictEqual(directPendingPublish.status, 409);
      assert.strictEqual(courses.get(courseId).approvalStatus, 'PENDING_REVIEW');
      assert.strictEqual(courses.get(courseId).isPublished, false);

      // Duplicate submission rejected (409)
      const dupSubmit = await request(app)
        .post(`/api/courses/${courseId}/submit-review`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({});
      assert.strictEqual(dupSubmit.status, 409);
    });

    await test('GET /api/admin/courses and PATCH /api/admin/courses/:id/moderate enforce requireAdmin', async () => {
      for (const badToken of [learnerToken, ownerToken, forgedAdminToken]) {
        const listRes = await request(app)
          .get('/api/admin/courses')
          .set('Authorization', `Bearer ${badToken}`);
        assert.strictEqual(listRes.status, 403);

        const modRes = await request(app)
          .patch(`/api/admin/courses/${courseId}/moderate`)
          .set('Authorization', `Bearer ${badToken}`)
          .send({ status: 'PUBLISHED' });
        assert.strictEqual(modRes.status, 403);
      }

      const adminList = await request(app)
        .get('/api/admin/courses?approvalStatus=PENDING_REVIEW')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(adminList.status, 200);
      assert.strictEqual(adminList.body.courses.length, 1);
      assert.strictEqual(adminList.body.courses[0].id, courseId);
    });

    await test('ADMIN rejection requires remarks, allows resubmission, and ADMIN publish/suspend update visibility and audit logs', async () => {
      // Reject without remarks fails Zod validation (400)
      const badReject = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'REJECTED' });
      assert.strictEqual(badReject.status, 400);

      // Valid reject
      const rejectRes = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'REJECTED', remarks: 'Please expand Module 2 lab syllabus.' });
      assert.strictEqual(rejectRes.status, 200);
      assert.strictEqual(courses.get(courseId).approvalStatus, 'REJECTED');
      assert.strictEqual(courses.get(courseId).isPublished, false);
      assert.strictEqual(auditLogs[auditLogs.length - 1].action, 'COURSE_MODERATED_REJECT');

      // Resubmit REJECTED -> PENDING_REVIEW
      const resubmitRes = await request(app)
        .post(`/api/courses/${courseId}/submit-review`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({});
      assert.strictEqual(resubmitRes.status, 200);
      assert.strictEqual(courses.get(courseId).approvalStatus, 'PENDING_REVIEW');

      // Approve PENDING_REVIEW -> APPROVED (still unpublished: Approval ≠ Publication)
      const approveRes = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'APPROVED', remarks: 'Curriculum verified.' });
      assert.strictEqual(approveRes.status, 200, JSON.stringify(approveRes.body));
      assert.strictEqual(courses.get(courseId).approvalStatus, 'APPROVED');
      assert.strictEqual(courses.get(courseId).isPublished, false);
      assert.strictEqual(auditLogs[auditLogs.length - 1].action, 'COURSE_MODERATED_APPROVE');

      // Approved but unpublished course is still hidden from public
      const approvedHiddenGet = await request(app).get(`/api/courses/${courseId}`);
      assert.strictEqual(approvedHiddenGet.status, 404);

      // Publish APPROVED -> PUBLISHED
      const publishRes = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PUBLISHED', remarks: 'Released to marketplace.' });
      assert.strictEqual(publishRes.status, 200, JSON.stringify(publishRes.body));
      assert.strictEqual(courses.get(courseId).approvalStatus, 'PUBLISHED');
      assert.strictEqual(courses.get(courseId).isPublished, true);
      assert.strictEqual(auditLogs[auditLogs.length - 1].action, 'COURSE_MODERATED_PUBLISH');

      // Now publicly accessible
      const publicGet = await request(app).get(`/api/courses/${courseId}`);
      assert.strictEqual(publicGet.status, 200);

      // Significant instructor edit on PUBLISHED course reverts to PENDING_REVIEW and unpublishes (F-02)
      const editRes = await request(app)
        .put(`/api/courses/${courseId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Cloud Security Architecture v2' });
      assert.strictEqual(editRes.status, 200, JSON.stringify(editRes.body));
      assert.strictEqual(editRes.body.reReviewTriggered, true);
      assert.strictEqual(courses.get(courseId).approvalStatus, 'PENDING_REVIEW');
      assert.strictEqual(courses.get(courseId).isPublished, false);

      // Re-approve & re-publish before testing suspension
      const reApprove = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'APPROVED', remarks: 'v2 verified.' });
      assert.strictEqual(reApprove.status, 200);
      const rePublish = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PUBLISHED', remarks: 'v2 released.' });
      assert.strictEqual(rePublish.status, 200);

      // Suspend PUBLISHED -> SUSPENDED with remarks removes public access
      const badSuspend = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'SUSPENDED' });
      assert.strictEqual(badSuspend.status, 400);

      const suspendRes = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'SUSPENDED', remarks: 'Temporary compliance hold.' });
      assert.strictEqual(suspendRes.status, 200);
      assert.strictEqual(courses.get(courseId).approvalStatus, 'SUSPENDED');
      assert.strictEqual(courses.get(courseId).isPublished, false);
      assert.strictEqual(auditLogs[auditLogs.length - 1].action, 'COURSE_MODERATED_SUSPEND');

      const postSuspendGet = await request(app).get(`/api/courses/${courseId}`);
      assert.strictEqual(postSuspendGet.status, 404);
    });

    await test('Audit-log write failure rolls back both submit-review and admin moderate cleanly; quarantined courses blocked', async () => {
      const c2Res = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Transactional Audit Verification', category: 'Software Engineering' });
      const c2Id = c2Res.body.course.id;

      const savedAudit = repo.createAuditLog;
      repo.createAuditLog = async () => {
        throw new Error('Simulated audit store failure');
      };

      const failSubmit = await request(app)
        .post(`/api/courses/${c2Id}/submit-review`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({});
      assert.strictEqual(failSubmit.status, 500);
      assert.strictEqual(courses.get(c2Id).approvalStatus, 'DRAFT', 'submit-review must roll back to DRAFT on audit failure');

      // Submit cleanly, then fail audit during moderation
      repo.createAuditLog = savedAudit;
      await request(app)
        .post(`/api/courses/${c2Id}/submit-review`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({});
      assert.strictEqual(courses.get(c2Id).approvalStatus, 'PENDING_REVIEW');

      repo.createAuditLog = async () => {
        throw new Error('Simulated moderation audit failure');
      };
      const failMod = await request(app)
        .patch(`/api/admin/courses/${c2Id}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'APPROVED' });
      assert.strictEqual(failMod.status, 500);
      assert.strictEqual(courses.get(c2Id).approvalStatus, 'PENDING_REVIEW', 'moderate must roll back on audit failure');
      assert.strictEqual(courses.get(c2Id).isPublished, false);
      repo.createAuditLog = savedAudit;

      // Quarantined course blocked from submit-review
      courses.get(c2Id).approvalStatus = 'DRAFT';
      courses.get(c2Id).quarantined = true;
      const quarantinedSubmit = await request(app)
        .post(`/api/courses/${c2Id}/submit-review`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({});
      assert.strictEqual(quarantinedSubmit.status, 409);
    });

    console.log(`\n📊 PHASE 3 STAGE 3 TEST RESULTS: ${passed} OF ${total} TESTS PASSED (100%)\n`);
  } finally {
    connectionState.isConnected = origConnected;
    repo.isMongoActive = origIsMongoActive;
    repo.getUserTokenVersion = origGetTv;
    repo.getUserAuthState = origGetAuth;
    repo.createCourse = origCreateCourse;
    repo.getCourseById = origGetCourseById;
    repo.getCourses = origGetCourses;
    repo.updateCourse = origUpdateCourse;
    repo.createAuditLog = origCreateAuditLog;
    repo.getEnrollmentsByLearner = origGetEnrollments;
    repo.getAssessmentByCourseId = origGetAssessment;
  }

  process.exit(passed === total ? 0 : 1);
}

runStage3Suite().catch((err) => {
  console.error('Fatal Phase 3 Stage 3 failure:', err);
  process.exit(1);
});
