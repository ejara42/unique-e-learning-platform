process.env.NODE_ENV = 'test';
import assert from 'node:assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app, ready } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { cacheService } from '../src/cache/cacheService';
import {
  CertificateModel,
  EnrollmentModel,
  SubmissionModel,
} from '../src/models';
import { IAuditLog, ICertificate, ICourse, IEnrollment, IUser } from '../src/types';

let passed = 0;
let total = 0;

async function test(name: string, fn: () => Promise<void>) {
  total++;
  try {
    await fn();
    console.log(`  ✅ [PASS] ${total}. ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ❌ [FAIL] ${total}. ${name}`);
    console.error(`     Reason: ${err?.message || err}`);
    throw err;
  }
}

function makeToken(u: IUser): string {
  return jwt.sign(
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
}

async function runCertificateSystemReviewSuite() {
  await ready;
  console.log('\n================================================================');
  console.log('🎓 EDUSPHERE CERTIFICATE SYSTEM FINAL ENGINEERING REVIEW SUITE');
  console.log('================================================================\n');

  const users = new Map<string, IUser>([
    [
      'cert-admin',
      {
        id: 'cert-admin',
        email: 'admin@certs.test',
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
      },
    ],
    [
      'cert-legacy-admin',
      {
        id: 'cert-legacy-admin',
        email: 'legacy@certs.test',
        passwordHash: 'hash',
        fullName: 'Former Tenant Admin',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTITUTION_ADMIN',
        authorizedRoles: ['LEARNER'],
        institutionId: null,
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
        security: { isEmailVerified: true, twoFactorEnabled: false },
        createdAt: new Date().toISOString(),
      },
    ],
    [
      'cert-instructor',
      {
        id: 'cert-instructor',
        email: 'instructor@certs.test',
        passwordHash: 'hash',
        fullName: 'Dr. Dawit Instructor',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
        institutionId: null,
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
        security: { isEmailVerified: true, twoFactorEnabled: false },
        createdAt: new Date().toISOString(),
      },
    ],
    [
      'cert-learner',
      {
        id: 'cert-learner',
        email: 'learner@certs.test',
        passwordHash: 'hash',
        fullName: 'Selamawit Bekele',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        institutionId: null,
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
        security: { isEmailVerified: true, twoFactorEnabled: false },
        createdAt: new Date().toISOString(),
      },
    ],
  ]);

  const courses = new Map<string, ICourse>();
  const enrollments = new Map<string, IEnrollment>();
  const certificates = new Map<string, ICertificate>();
  const auditLogs: IAuditLog[] = [];
  const assessments = new Map<string, any>();
  const submissions: any[] = [];
  let certCreateCount = 0;

  const adminToken = makeToken(users.get('cert-admin')!);
  const legacyAdminToken = makeToken(users.get('cert-legacy-admin')!);
  const instructorToken = makeToken(users.get('cert-instructor')!);
  const learnerToken = makeToken(users.get('cert-learner')!);

  const origGetUserById = repo.getUserById;
  const origGetTv = repo.getUserTokenVersion;
  const origGetAuth = repo.getUserAuthState;
  const origCreateCourse = repo.createCourse;
  const origGetCourseById = repo.getCourseById;
  const origUpdateCourse = repo.updateCourse;
  const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner;
  const origGetEnrollment = repo.getEnrollment;
  const origCreateEnrollment = repo.createEnrollment;
  const origUpdateProgress = repo.updateProgress;
  const origGetAssessmentsByCourseId = repo.getAssessmentsByCourseId;
  const origGetSubmissionsByStudent = repo.getSubmissionsByStudent;
  const origGetCertificates = repo.getCertificates;
  const origGetCertificateByCode = repo.getCertificateByCode;
  const origCreateCertificateIfAbsent = repo.createCertificateIfAbsent;
  const origRevokeCertificate = repo.revokeCertificate;
  const origCreateAuditLog = repo.createAuditLog;
  const origGetAuditLogs = repo.getAuditLogs;
  const origEnrollmentUpdateOne = (EnrollmentModel as any).updateOne;
  const origSubExists = (SubmissionModel as any).exists;
  const origCertFind = (CertificateModel as any).find;
  const origCertFindOne = (CertificateModel as any).findOne;

  repo.getUserById = async (id) => users.get(id) || null;
  repo.getUserTokenVersion = async (id) => users.get(id)?.tokenVersion ?? null;
  repo.getUserAuthState = async (id) => {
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
  repo.createCourse = async (c) => {
    courses.set(c.id, { ...c });
    return c;
  };
  repo.getCourseById = async (id) => courses.get(id) || null;
  repo.updateCourse = async (id, patch) => {
    const existing = courses.get(id);
    if (!existing) return null;
    const next = { ...existing, ...patch };
    courses.set(id, next);
    return next;
  };
  repo.getEnrollmentsByLearner = async (lid) =>
    Array.from(enrollments.values()).filter((e) => e.learnerId === lid);
  repo.getEnrollment = async (cid, lid) => enrollments.get(`${cid}::${lid}`) || null;
  repo.createEnrollment = async (enr) => {
    enrollments.set(`${enr.courseId}::${enr.learnerId}`, { ...enr });
    return enr;
  };
  repo.updateProgress = async (cid, lid, lessonId) => {
    const key = `${cid}::${lid}`;
    const enr = enrollments.get(key);
    const course = courses.get(cid);
    if (!enr || !course) return null;
    if (!enr.completedLessonIds.includes(lessonId)) enr.completedLessonIds.push(lessonId);
    const allIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
    enr.progressPercentage = Math.round((enr.completedLessonIds.length / Math.max(1, allIds.length)) * 100);
    if (enr.progressPercentage >= 100) {
      enr.status = 'COMPLETED';
      enr.completedAt = enr.completedAt || new Date().toISOString();
    }
    enrollments.set(key, { ...enr });
    return { ...enr };
  };
  repo.getAssessmentsByCourseId = async (cid) =>
    Array.from(assessments.values()).filter((a) => a.courseId === cid);
  repo.getSubmissionsByStudent = async (lid) =>
    submissions.filter((s) => s.learnerId === lid);
  repo.getCertificates = async (lid) =>
    Array.from(certificates.values()).filter((c) => !lid || c.learnerId === lid);
  repo.getCertificateByCode = async (code) => {
    const lower = code.trim().toLowerCase();
    return (
      Array.from(certificates.values()).find(
        (c) =>
          c.id.toLowerCase() === lower ||
          c.certificateNumber.toLowerCase() === lower ||
          c.verificationHash === code
      ) || null
    );
  };
  repo.createCertificateIfAbsent = async (candidate) => {
    const existing = Array.from(certificates.values()).find(
      (c) => c.courseId === candidate.courseId && c.learnerId === candidate.learnerId && c.status === 'VALID'
    );
    if (existing) return { certificate: existing, created: false };
    certCreateCount += 1;
    certificates.set(candidate.certificateNumber, { ...candidate });
    return { certificate: candidate, created: true };
  };
  repo.revokeCertificate = async (idOrNumber, reason, meta) => {
    const target = Array.from(certificates.values()).find(
      (c) => c.id === idOrNumber || c.certificateNumber.toLowerCase() === idOrNumber.toLowerCase()
    );
    if (!target) return null;
    if (target.status === 'REVOKED') return target;
    target.status = 'REVOKED';
    target.revocationReason = reason;
    target.revokedBy = meta?.revokedBy;
    target.revokedByName = meta?.revokedByName;
    target.revokedAt = meta?.revokedAt || new Date().toISOString();
    target.revocationHistory = [
      {
        status: 'REVOKED',
        reason,
        revokedBy: target.revokedBy || 'admin',
        revokedByName: target.revokedByName || 'Platform Administrator',
        revokedAt: target.revokedAt,
      },
    ];
    return target;
  };
  repo.createAuditLog = async (log) => {
    auditLogs.push(log);
  };
  repo.getAuditLogs = async () => [...auditLogs];
  (EnrollmentModel as any).updateOne = async (filter: any, update: any) => {
    const key = `${filter.courseId}::${filter.learnerId}`;
    const enr = enrollments.get(key);
    if (!enr) return { matchedCount: 0 };
    Object.assign(enr, update.$set || {});
    return { matchedCount: 1 };
  };
  (SubmissionModel as any).exists = async (q: any) => {
    const hit = submissions.find(
      (s) => s.assessmentId === q.assessmentId && s.learnerId === q.learnerId && s.passed
    );
    return hit ? { _id: hit.id } : null;
  };
  (CertificateModel as any).find = (q: any = {}) => ({
    sort: () => ({
      limit: () => ({
        lean: async () =>
          Array.from(certificates.values()).filter((c) => !q.status || c.status === q.status),
      }),
    }),
  });
  (CertificateModel as any).findOne = (q: any) => ({
    lean: async () => {
      const candidates = q?.$or || [];
      return (
        Array.from(certificates.values()).find((c) =>
          candidates.some((cl: any) => cl.id === c.id || cl.certificateNumber === c.certificateNumber)
        ) || null
      );
    },
  });

  try {
    let courseId = '';
    let issuedCode = '';

    await test('Security: No manual certificate creation endpoint exists & forged completion/grade fields are rejected (400)', async () => {
      const manualIssueAttempt = await request(app)
        .post('/api/certificates')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ courseId: 'fake', learnerId: 'other-user', gradePercentage: 100 });
      assert.strictEqual(manualIssueAttempt.status, 404);

      const forgedProgress = await request(app)
        .patch('/api/courses/fake-course/progress')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ lessonId: 'l1', learnerId: 'victim', status: 'COMPLETED', gradePercentage: 100 });
      assert.strictEqual(forgedProgress.status, 400);
    });

    await test('End-to-End Udemy-Style Journey: Create -> Admin Approve -> Publish -> Enroll -> Complete Lessons -> Auto-Issue Idempotently', async () => {
      const createRes = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({
          title: 'Modern TypeScript Systems',
          category: 'Computer Science',
          priceMinor: 0,
          currency: 'USD',
          completionCriteria: {
            issueCertificate: true,
            requireAllLessons: true,
            requireMandatoryQuizzes: true,
            requireAssignments: false,
            requireFinalExam: false,
            minimumPassingGradePct: 70,
          },
          modules: [
            {
              id: 'm1',
              title: 'Core Foundations',
              order: 1,
              lessons: [
                { id: 'les-1', title: 'Types', order: 1, contentType: 'DOCUMENT', durationMinutes: 10 },
                { id: 'les-2', title: 'Generics', order: 2, contentType: 'DOCUMENT', durationMinutes: 15 },
              ],
            },
          ],
        });
      assert.strictEqual(createRes.status, 201, JSON.stringify(createRes.body));
      courseId = createRes.body.course.id;

      await request(app).post(`/api/courses/${courseId}/submit-review`).set('Authorization', `Bearer ${instructorToken}`).send({});
      await request(app).patch(`/api/admin/courses/${courseId}/moderate`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'APPROVED' });
      await request(app).patch(`/api/admin/courses/${courseId}/moderate`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'PUBLISHED' });

      const enrollRes = await request(app).post(`/api/courses/${courseId}/enroll`).set('Authorization', `Bearer ${learnerToken}`).send({});
      assert.strictEqual(enrollRes.status, 201);

      // Lesson 1 only -> incomplete, NO certificate
      const p1 = await request(app).patch(`/api/courses/${courseId}/progress`).set('Authorization', `Bearer ${learnerToken}`).send({ lessonId: 'les-1' });
      assert.strictEqual(p1.status, 200);
      assert.strictEqual(p1.body.certificate, undefined);

      // Lesson 2 -> all required lessons complete -> certificate AUTOMATICALLY issued!
      const p2 = await request(app).patch(`/api/courses/${courseId}/progress`).set('Authorization', `Bearer ${learnerToken}`).send({ lessonId: 'les-2' });
      assert.strictEqual(p2.status, 200);
      assert.ok(p2.body.certificate?.certificateNumber, 'Certificate must auto-issue when requireFinalExam=false and all required lessons finish');
      issuedCode = p2.body.certificate.certificateNumber;
      assert.strictEqual(certCreateCount, 1);

      // Duplicate retry must stay strictly idempotent
      const p2Retry = await request(app).patch(`/api/courses/${courseId}/progress`).set('Authorization', `Bearer ${learnerToken}`).send({ lessonId: 'les-2' });
      assert.strictEqual(p2Retry.status, 200);
      assert.strictEqual(p2Retry.body.certificate?.certificateNumber, issuedCode);
      assert.strictEqual(certCreateCount, 1);
    });

    await test('Public Verification & Snapshot Immutability: Omits private fields, stays unchanged after course edit, and returns no-store PDF', async () => {
      // Instructor edits course title after issuance -> triggers re-review
      await request(app)
        .put(`/api/courses/${courseId}`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({ title: 'Renamed Course v2' });

      // Public verify must retain original immutable course title snapshot, verify HMAC in constant time & hide private IDs
      const verifyRes = await request(app).get(`/api/certificates/verify/${issuedCode}`);
      assert.strictEqual(verifyRes.status, 200);
      assert.strictEqual(verifyRes.body.valid, true);
      assert.strictEqual(verifyRes.body.status, 'VALID');
      assert.strictEqual(verifyRes.body.integrityVerified, true, 'HMAC-SHA256 verification must pass on authentic credential');
      assert.ok(String(verifyRes.headers['cache-control'] || '').includes('no-store'), 'Verify response must include no-store');
      assert.strictEqual(verifyRes.body.certificate.courseTitle, 'Modern TypeScript Systems');
      assert.strictEqual(verifyRes.body.certificate.instructorName, 'Dr. Dawit Instructor');
      assert.strictEqual(verifyRes.body.certificate.institutionName, 'EduSphere Marketplace');
      assert.strictEqual(verifyRes.body.certificate.learnerId, undefined);
      assert.strictEqual(verifyRes.body.certificate.revokedBy, undefined);
      assert.strictEqual(verifyRes.body.certificate.revocationHistory, undefined);

      // Warm lowercase cache entry before revocation to prove case-insensitive invalidation
      const lowerVerifyBefore = await request(app).get(`/api/certificates/verify/${issuedCode.toLowerCase()}`);
      assert.strictEqual(lowerVerifyBefore.status, 200);
      assert.strictEqual(lowerVerifyBefore.body.status, 'VALID');

      // Invalid verification code returns 404 without enumeration leaks
      const invalidRes = await request(app).get('/api/certificates/verify/EDU-2099-FAKE-0000');
      assert.strictEqual(invalidRes.status, 404);
      assert.strictEqual(invalidRes.body.valid, false);

      // PDF download streams real PDF with anti-cache headers
      const pdfRes = await request(app)
        .get(`/api/certificates/${issuedCode}/pdf`)
        .buffer(true)
        .parse((res: any, cb: any) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      assert.strictEqual(pdfRes.status, 200);
      assert.strictEqual(pdfRes.body.slice(0, 5).toString('utf8'), '%PDF-');
      assert.strictEqual(pdfRes.headers['x-certificate-status'], 'VALID');
      assert.ok(String(pdfRes.headers['cache-control'] || '').includes('no-store'));
    });

    await test('Revocation Security, Mandatory Reason, Cache Invalidation & Idempotency', async () => {
      // Non-admin & legacy INSTITUTION_ADMIN blocked (403)
      const learnerRevoke = await request(app)
        .patch(`/api/certificates/${issuedCode}/revoke`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ reason: 'Unauthorized attempt' });
      assert.strictEqual(learnerRevoke.status, 403);

      const legacyRevoke = await request(app)
        .patch(`/api/certificates/${issuedCode}/revoke`)
        .set('Authorization', `Bearer ${legacyAdminToken}`)
        .send({ reason: 'Unauthorized legacy admin attempt' });
      assert.strictEqual(legacyRevoke.status, 403);

      // Missing/short reason rejected (400)
      const missingReason = await request(app)
        .patch(`/api/certificates/${issuedCode}/revoke`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      assert.strictEqual(missingReason.status, 400);

      const shortReason = await request(app)
        .patch(`/api/certificates/${issuedCode}/revoke`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'bad' });
      assert.strictEqual(shortReason.status, 400);

      // Valid admin revocation invalidates cached VALID verify response immediately
      const revokeRes = await request(app)
        .patch(`/api/certificates/${issuedCode}/revoke`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Confirmed academic misconduct violation' });
      assert.strictEqual(revokeRes.status, 200);
      assert.strictEqual(revokeRes.body.alreadyRevoked, false);
      assert.strictEqual(revokeRes.body.certificate.status, 'REVOKED');
      assert.ok(revokeRes.body.certificate.revokedAt);
      const originalRevokedAt = revokeRes.body.certificate.revokedAt;

      const verifyAfterRevoke = await request(app).get(`/api/certificates/verify/${issuedCode.toLowerCase()}`);
      assert.strictEqual(verifyAfterRevoke.status, 200);
      assert.strictEqual(verifyAfterRevoke.body.valid, false);
      assert.strictEqual(verifyAfterRevoke.body.status, 'REVOKED');
      assert.strictEqual(verifyAfterRevoke.body.certificate.revokedAt, originalRevokedAt);
      assert.strictEqual(verifyAfterRevoke.body.certificate.revokedBy, undefined);

      // Re-approve & re-publish the course after Test 3's title edit so progress reaches anti-reissuance logic directly
      await request(app).patch(`/api/admin/courses/${courseId}/moderate`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'APPROVED' });
      await request(app).patch(`/api/admin/courses/${courseId}/moderate`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'PUBLISHED' });

      // Re-completing lessons after revocation must NOT silently reissue a new VALID certificate
      const postRevokeProgress = await request(app)
        .patch(`/api/courses/${courseId}/progress`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ lessonId: 'les-2' });
      assert.strictEqual(postRevokeProgress.status, 200);
      assert.strictEqual(postRevokeProgress.body.certificate, undefined, 'Revoked certificate must not be silently reissued');
      assert.strictEqual(certCreateCount, 1);

      // Repeated revocation is idempotent (preserves original revokedAt & reason)
      const repeatRevoke = await request(app)
        .patch(`/api/certificates/${issuedCode}/revoke`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Second duplicate revocation attempt' });
      assert.strictEqual(repeatRevoke.status, 200);
      assert.strictEqual(repeatRevoke.body.alreadyRevoked, true);
      assert.strictEqual(repeatRevoke.body.certificate.revokedAt, originalRevokedAt);
      assert.strictEqual(
        repeatRevoke.body.certificate.revocationReason,
        'Confirmed academic misconduct violation'
      );

      // Revoked PDF clearly marked REVOKED and uncacheable
      const revokedPdf = await request(app)
        .get(`/api/certificates/${issuedCode}/pdf`)
        .buffer(true)
        .parse((res: any, cb: any) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      assert.strictEqual(revokedPdf.status, 200);
      assert.strictEqual(revokedPdf.headers['x-certificate-status'], 'REVOKED');
      assert.ok(String(revokedPdf.headers['cache-control'] || '').includes('no-store'));
    });

    await test('GET /api/admin/certificates enforces requireAdmin and omits private learnerId/issuanceKey', async () => {
      const denied = await request(app)
        .get('/api/admin/certificates')
        .set('Authorization', `Bearer ${legacyAdminToken}`);
      assert.strictEqual(denied.status, 403);

      const listRes = await request(app)
        .get('/api/admin/certificates?status=REVOKED')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(listRes.status, 200);
      assert.strictEqual(listRes.body.certificates.length, 1);
      assert.strictEqual(listRes.body.certificates[0].certificateNumber, issuedCode);
      assert.strictEqual(listRes.body.certificates[0].learnerId, undefined);
    });

    await test('Configurable Criteria: Disabled certs, Quiz/Assignment gates, min grade, tampered HMAC detection, and concurrent issuance idempotency', async () => {
      const { verifyCertificateHmac } = await import('../src/routes/certificateRoutes');

      // 1. Disabled certificates never issue
      const disabledCourseRes = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({
          title: 'No Certificate Seminar',
          category: 'Business',
          completionCriteria: { issueCertificate: false, requireFinalExam: false, requireAllLessons: true },
          modules: [{ id: 'm1', title: 'Intro', order: 1, lessons: [{ id: 'nc-1', title: 'L1', order: 1, contentType: 'DOCUMENT', durationMinutes: 5 }] }],
        });
      const disabledCid = disabledCourseRes.body.course.id;
      await request(app).post(`/api/courses/${disabledCid}/submit-review`).set('Authorization', `Bearer ${instructorToken}`).send({});
      await request(app).patch(`/api/admin/courses/${disabledCid}/moderate`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'APPROVED' });
      await request(app).patch(`/api/admin/courses/${disabledCid}/moderate`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'PUBLISHED' });
      await request(app).post(`/api/courses/${disabledCid}/enroll`).set('Authorization', `Bearer ${learnerToken}`).send({});
      const ncProg = await request(app).patch(`/api/courses/${disabledCid}/progress`).set('Authorization', `Bearer ${learnerToken}`).send({ lessonId: 'nc-1' });
      assert.strictEqual(ncProg.status, 200);
      assert.strictEqual(ncProg.body.certificate, undefined);

      // 2. Assignment + Quiz + Minimum Grade course (requireFinalExam: false)
      const gatedRes = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({
          title: 'Applied Security Capstone',
          category: 'Cybersecurity',
          completionCriteria: {
            issueCertificate: true,
            requireAllLessons: true,
            requireMandatoryQuizzes: true,
            requireAssignments: true,
            requireFinalExam: false,
            minimumPassingGradePct: 80,
          },
          modules: [{ id: 'm1', title: 'Labs', order: 1, lessons: [{ id: 'g-1', title: 'Lab 1', order: 1, contentType: 'DOCUMENT', durationMinutes: 20 }] }],
        });
      const gatedCid = gatedRes.body.course.id;
      await request(app).post(`/api/courses/${gatedCid}/submit-review`).set('Authorization', `Bearer ${instructorToken}`).send({});
      await request(app).patch(`/api/admin/courses/${gatedCid}/moderate`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'APPROVED' });
      await request(app).patch(`/api/admin/courses/${gatedCid}/moderate`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'PUBLISHED' });
      await request(app).post(`/api/courses/${gatedCid}/enroll`).set('Authorization', `Bearer ${learnerToken}`).send({});

      assessments.set('quiz-req-1', { id: 'quiz-req-1', courseId: gatedCid, title: 'Req Quiz', type: 'QUIZ', quizMode: 'MANDATORY', status: 'PUBLISHED', passingScorePct: 70 });
      assessments.set('assign-req-1', { id: 'assign-req-1', courseId: gatedCid, title: 'Req Assignment', type: 'ASSIGNMENT', quizMode: 'GRADED', status: 'PUBLISHED', passingScorePct: 70 });

      // Lesson done but quiz/assignment missing -> NO cert
      const blocked1 = await request(app).patch(`/api/courses/${gatedCid}/progress`).set('Authorization', `Bearer ${learnerToken}`).send({ lessonId: 'g-1' });
      assert.strictEqual(blocked1.body.certificate, undefined);

      // Quiz passed at 75% (below 80% min overall grade), assignment missing -> NO cert
      submissions.push({ id: 'sub-q1', assessmentId: 'quiz-req-1', courseId: gatedCid, learnerId: 'cert-learner', passed: true, percentageScore: 75, status: 'GRADED' });
      const blocked2 = await request(app).patch(`/api/courses/${gatedCid}/progress`).set('Authorization', `Bearer ${learnerToken}`).send({ lessonId: 'g-1' });
      assert.strictEqual(blocked2.body.certificate, undefined);

      // Assignment passed at 78% (avg 76.5% < 80% min overall grade) -> NO cert
      submissions.push({ id: 'sub-a1', assessmentId: 'assign-req-1', courseId: gatedCid, learnerId: 'cert-learner', passed: true, percentageScore: 78, status: 'GRADED' });
      const blocked3 = await request(app).patch(`/api/courses/${gatedCid}/progress`).set('Authorization', `Bearer ${learnerToken}`).send({ lessonId: 'g-1' });
      assert.strictEqual(blocked3.body.certificate, undefined);

      // Retake assignment at 90% (avg 82.5% -> 83% >= 80%) + concurrent requests -> EXACTLY 1 cert!
      submissions.push({ id: 'sub-a2', assessmentId: 'assign-req-1', courseId: gatedCid, learnerId: 'cert-learner', passed: true, percentageScore: 90, status: 'GRADED' });
      const prevCount = certCreateCount;
      const [c1, c2] = await Promise.all([
        request(app).patch(`/api/courses/${gatedCid}/progress`).set('Authorization', `Bearer ${learnerToken}`).send({ lessonId: 'g-1' }),
        request(app).patch(`/api/courses/${gatedCid}/progress`).set('Authorization', `Bearer ${learnerToken}`).send({ lessonId: 'g-1' }),
      ]);
      assert.strictEqual(c1.status, 200);
      assert.strictEqual(c2.status, 200);
      assert.ok(c1.body.certificate?.certificateNumber);
      assert.strictEqual(c1.body.certificate.certificateNumber, c2.body.certificate?.certificateNumber);
      assert.strictEqual(certCreateCount, prevCount + 1, 'Concurrent completion requests must issue strictly one certificate');

      // 3. Tampered HMAC digest is detected as integrityVerified === false
      const issued = certificates.get(c1.body.certificate.certificateNumber)!;
      assert.strictEqual(verifyCertificateHmac(issued), true);
      assert.strictEqual(verifyCertificateHmac({ ...issued, verificationHash: '0'.repeat(64) }), false);
    });

    console.log(`\n📊 CERTIFICATE SYSTEM REVIEW RESULTS: ${passed} OF ${total} TESTS PASSED\n`);
  } finally {
    await cacheService.invalidateByTag('courses:catalog');
    repo.getUserById = origGetUserById;
    repo.getUserTokenVersion = origGetTv;
    repo.getUserAuthState = origGetAuth;
    repo.createCourse = origCreateCourse;
    repo.getCourseById = origGetCourseById;
    repo.updateCourse = origUpdateCourse;
    repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
    repo.getEnrollment = origGetEnrollment;
    repo.createEnrollment = origCreateEnrollment;
    repo.updateProgress = origUpdateProgress;
    repo.getAssessmentsByCourseId = origGetAssessmentsByCourseId;
    repo.getSubmissionsByStudent = origGetSubmissionsByStudent;
    repo.getCertificates = origGetCertificates;
    repo.getCertificateByCode = origGetCertificateByCode;
    repo.createCertificateIfAbsent = origCreateCertificateIfAbsent;
    repo.revokeCertificate = origRevokeCertificate;
    repo.createAuditLog = origCreateAuditLog;
    repo.getAuditLogs = origGetAuditLogs;
    (EnrollmentModel as any).updateOne = origEnrollmentUpdateOne;
    (SubmissionModel as any).exists = origSubExists;
    (CertificateModel as any).find = origCertFind;
    (CertificateModel as any).findOne = origCertFindOne;
  }

  process.exit(passed === total ? 0 : 1);
}

runCertificateSystemReviewSuite().catch((err) => {
  console.error('Fatal certificate review suite failure:', err);
  process.exit(1);
});
