process.env.NODE_ENV = 'test';
import assert from 'assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { storageService } from '../src/services/storageService';
import {
  FileAssetModel,
  EnrollmentModel,
  CertificateModel,
  InstructorApplicationModel,
  AssessmentModel,
  SubmissionModel,
} from '../src/models';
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

async function runPhase6Suite() {
  console.log('\n================================================================');
  console.log('🔐 EDUSPHERE PHASE 6: ASSESSMENTS, 6-CLASS STORAGE & CERTIFICATES');
  console.log('================================================================\n');

  const users = new Map<string, any>([
    [
      'learner-6',
      {
        id: 'learner-6',
        email: 'learner6@edusphere.edu',
        fullName: 'Learner Six',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'learner-6b',
      {
        id: 'learner-6b',
        email: 'learner6b@edusphere.edu',
        fullName: 'Unenrolled Learner',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'inst-6',
      {
        id: 'inst-6',
        email: 'inst6@edusphere.edu',
        fullName: 'Prof. Six',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'legacy-ten-admin',
      {
        id: 'legacy-ten-admin',
        email: 'legacyadmin@edusphere.edu',
        fullName: 'Former Tenant Officer',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTITUTION_ADMIN',
        authorizedRoles: ['INSTITUTION_ADMIN'],
        institutionId: 'tenant-shared-1',
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'admin-6',
      {
        id: 'admin-6',
        email: 'admin6@edusphere.io',
        fullName: 'Platform Admin Six',
        globalRole: 'PLATFORM_SUPERADMIN',
        activeRole: 'ADMIN',
        authorizedRoles: ['ADMIN'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
  ]);

  const storedAssets = new Map<string, any>();
  const auditLogs: any[] = [];
  const enrollments: any[] = [
    {
      id: 'enr-6-1',
      courseId: 'course-6',
      learnerId: 'learner-6',
      status: 'ACTIVE',
      enrolledAt: '2026-08-01T00:00:00.000Z',
      progressPercentage: 100,
      completedLessonIds: ['les-6-1'],
    },
  ];
  const certificates = new Map<string, any>([
    [
      'EDU-2026-SNAP-1001',
      {
        id: 'cert-snap-1',
        certificateNumber: 'EDU-2026-SNAP-1001',
        verificationHash: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        tenantId: null,
        learnerId: 'learner-6',
        learnerName: 'Learner Six',
        courseId: 'course-6',
        courseTitle: 'Secure Systems Architecture',
        institutionName: 'EduSphere Academy',
        brandingSnapshot: {
          institutionName: 'Historical University Archive',
          logoUrl: '/api/storage/files/asset-legacy-missing-999',
          primaryColor: '#1D4ED8',
          secondaryColor: '#0F172A',
          signatoryName: 'Prof. Six',
          signatoryTitle: 'Lead Instructor',
        },
        issueDate: '2026-08-10T00:00:00.000Z',
        gradePercentage: 95,
        qrCodeData: 'https://edusphere.test/verify/EDU-2026-SNAP-1001',
        status: 'VALID',
        type: 'ACHIEVEMENT',
      },
    ],
  ]);
  const approvedApps = new Set<string>();
  const assessments = new Map<string, any>([
    [
      'assess-6-final',
      {
        id: 'assess-6-final',
        courseId: 'course-6',
        tenantId: 'tenant-shared-1',
        title: 'Final Security Architecture Exam',
        type: 'FINAL_EXAM',
        status: 'PENDING_REVIEW',
        quizMode: 'GRADED',
        durationMinutes: 60,
        passingScorePct: 70,
        issueCertificate: true,
        questions: [{ id: 'q1', type: 'ESSAY', prompt: 'Explain zero-trust storage.', points: 50 }],
      },
    ],
  ]);
  const submissions = new Map<string, any>([
    [
      'sub-self-cert',
      {
        id: 'sub-self-cert',
        assessmentId: 'assess-6-final',
        courseId: 'course-6',
        learnerId: 'inst-6', // Course author self-submission attempt!
        answers: [{ questionId: 'q1', textAnswer: 'Author text' }],
        totalScoreEarned: 50,
        totalScoreMax: 50,
        percentageScore: 100,
        passed: false,
        status: 'NEEDS_MANUAL_REVIEW',
        submittedAt: '2026-08-05T00:00:00.000Z',
      },
    ],
  ]);

  const origWasConnected = connectionState.isConnected;
  const origAccessKey = (storageService as any).config.accessKeyId;
  const origSecretKey = (storageService as any).config.secretAccessKey;
  const origGetTv = repo.getUserTokenVersion.bind(repo);
  const origGetAuth = repo.getUserAuthState.bind(repo);
  const origGetUserById = repo.getUserById.bind(repo);
  const origGetCourseById = repo.getCourseById.bind(repo);
  const origGetAssessmentById = repo.getAssessmentById.bind(repo);
  const origUpdateAssessment = repo.updateAssessment.bind(repo);
  const origGetEnrollment = repo.getEnrollment.bind(repo);
  const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner.bind(repo);
  const origGetCertByCode = repo.getCertificateByCode.bind(repo);
  const origRevokeCert = repo.revokeCertificate.bind(repo);
  const origCreateCertIfAbsent = repo.createCertificateIfAbsent.bind(repo);
  const origCreateAuditLog = repo.createAuditLog.bind(repo);
  const origFileCreate = (FileAssetModel as any).create;
  const origFileFindOne = (FileAssetModel as any).findOne;
  const origEnrFindOne = (EnrollmentModel as any).findOne;
  const origCertFindOne = (CertificateModel as any).findOne;
  const origAppFindOne = (InstructorApplicationModel as any).findOne;
  const origAssessFind = (AssessmentModel as any).find;
  const origSubFindOne = (SubmissionModel as any).findOne;

  connectionState.isConnected = true;
  (storageService as any).config.accessKeyId = '';
  (storageService as any).config.secretAccessKey = '';

  repo.getUserTokenVersion = async (id) => users.get(id)?.tokenVersion ?? null;
  repo.getUserAuthState = async (id) => users.get(id) ?? null;
  repo.getUserById = async (id) => users.get(id) ?? null;
  repo.getCourseById = async (id) =>
    id === 'course-6'
      ? ({
          id: 'course-6',
          tenantId: 'tenant-shared-1',
          title: 'Secure Systems Architecture',
          slug: 'secure-systems-architecture',
          instructorId: 'inst-6',
          instructorName: 'Prof. Six',
          visibility: 'PUBLIC',
          isPublished: true,
          modules: [{ id: 'mod-1', title: 'M1', order: 1, lessons: [{ id: 'les-6-1', title: 'L1', order: 1, contentType: 'VIDEO', durationMinutes: 10 }] }],
        } as any)
      : null;
  repo.getAssessmentById = async (id) => assessments.get(id) || null;
  repo.updateAssessment = async (id, updates) => {
    const existing = assessments.get(id);
    if (!existing) return null;
    const next = { ...existing, ...updates };
    assessments.set(id, next);
    return next;
  };
  repo.getEnrollment = async (courseId, learnerId) =>
    enrollments.find((e) => e.courseId === courseId && e.learnerId === learnerId) || null;
  repo.getEnrollmentsByLearner = async (learnerId) =>
    enrollments.filter((e) => e.learnerId === learnerId);
  repo.getCertificateByCode = async (code) => certificates.get(code) || null;
  repo.revokeCertificate = async (idOrCode, reason) => {
    const cert = certificates.get(idOrCode);
    if (!cert) return null;
    cert.status = 'REVOKED';
    cert.revocationReason = reason;
    return cert;
  };
  repo.createCertificateIfAbsent = async () => {
    throw new Error('SELF_CERTIFICATION_MUST_NOT_REACH_CREATE_CERT');
  };
  repo.createAuditLog = async (log) => {
    auditLogs.push(log);
  };

  (FileAssetModel as any).create = async (doc: any) => {
    const saved = {
      ...doc,
      save: async function () {
        storedAssets.set(this.id, this);
        return this;
      },
    };
    storedAssets.set(doc.id, saved);
    return saved;
  };
  (FileAssetModel as any).findOne = (query: any) => {
    const found = storedAssets.get(query?.id) || null;
    return {
      select: () => ({
        lean: async () => found,
        then: (resolve: any) => Promise.resolve(found).then(resolve),
      }),
      lean: async () => found,
      then: (resolve: any) => Promise.resolve(found).then(resolve),
    };
  };
  (EnrollmentModel as any).findOne = (query: any) => {
    const match = enrollments.find(
      (e) =>
        e.courseId === query?.courseId &&
        e.learnerId === query?.learnerId &&
        (!query?.status?.$in || query.status.$in.includes(e.status))
    ) || null;
    return {
      lean: async () => match,
      then: (resolve: any) => Promise.resolve(match).then(resolve),
    };
  };
  (CertificateModel as any).findOne = (query: any) => {
    let hit: any = null;
    for (const c of certificates.values()) {
      const ors = query?.$or || [];
      if (ors.some((cond: any) => (cond['brandingSnapshot.logoUrl'] instanceof RegExp && cond['brandingSnapshot.logoUrl'].test(c.brandingSnapshot?.logoUrl || '')) || (cond['brandingSnapshot.sealImageUrl'] instanceof RegExp && cond['brandingSnapshot.sealImageUrl'].test(c.brandingSnapshot?.sealImageUrl || '')))) {
        hit = c;
        break;
      }
    }
    return {
      lean: async () => hit,
      then: (resolve: any) => Promise.resolve(hit).then(resolve),
    };
  };
  (InstructorApplicationModel as any).findOne = (query: any) => {
    const hit = approvedApps.has(query?.verificationAssetIds) ? { id: 'app-approved', status: 'APPROVED' } : null;
    return {
      lean: async () => hit,
      then: (resolve: any) => Promise.resolve(hit).then(resolve),
    };
  };
  (AssessmentModel as any).find = () => ({
    sort: () => ({ lean: async () => Array.from(assessments.values()) }),
  });
  (SubmissionModel as any).findOne = (query: any) => {
    const sub = submissions.get(query?.id) || null;
    if (!sub) return Promise.resolve(null);
    return Promise.resolve({
      ...sub,
      save: async function () {
        submissions.set(this.id, this);
        return this;
      },
      toObject() {
        const { save: _s, toObject: _t, ...rest } = this;
        return rest;
      },
    });
  };

  const tokenLearner = signToken(users.get('learner-6'));
  const tokenUnenrolled = signToken(users.get('learner-6b'));
  const tokenInstructor = signToken(users.get('inst-6'));
  const tokenLegacyAdmin = signToken(users.get('legacy-ten-admin'));
  const tokenPlatformAdmin = signToken(users.get('admin-6'));

  try {
    await test('Storage security: closes unauthenticated VERIFICATION_DOC upload gap (401) and forces isPublic=false', async () => {
      const unauth = await request(app)
        .post('/api/storage/upload?category=VERIFICATION_DOC')
        .field('isPublic', 'true')
        .attach('file', Buffer.from('%PDF-1.4\n%test', 'utf8'), { filename: 'id.pdf', contentType: 'application/pdf' });
      assert.strictEqual(unauth.status, 401);

      const authUpload = await request(app)
        .post('/api/storage/upload')
        .set('Authorization', `Bearer ${tokenLearner}`)
        .field('category', 'INSTRUCTOR_VERIFICATION_DOC')
        .field('isPublic', 'true')
        .attach('file', Buffer.from('%PDF-1.4\n%creds', 'utf8'), { filename: 'cv.pdf', contentType: 'application/pdf' });
      assert.strictEqual(authUpload.status, 201);
      assert.strictEqual(authUpload.body.asset?.isPublic, false);

      // Other user cannot read private verification doc; owner and admin can
      const peerRead = await request(app)
        .get(authUpload.body.fileUrl)
        .set('Authorization', `Bearer ${tokenUnenrolled}`);
      assert.strictEqual(peerRead.status, 403);

      const adminRead = await request(app)
        .get(authUpload.body.fileUrl)
        .set('Authorization', `Bearer ${tokenPlatformAdmin}`);
      assert.strictEqual(adminRead.status, 200);

      // Delete lock once approved on InstructorApplication
      approvedApps.add(authUpload.body.assetId);
      const lockedDelete = await request(app)
        .delete(`/api/storage/${authUpload.body.assetId}`)
        .set('Authorization', `Bearer ${tokenLearner}`);
      assert.strictEqual(lockedDelete.status, 403);
    });

    await test('6-Class ACLs: COURSE_MATERIAL enforces enrollment-only access (no isSameTenant), VIDEO_SOURCE hides from learners, thumbnails public', async () => {
      const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
      const thumbRes = await request(app)
        .post('/api/storage/upload')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .field('category', 'COURSE_THUMBNAIL')
        .attach('file', pngBytes, { filename: 'thumb.png', contentType: 'image/png' });
      assert.strictEqual(thumbRes.status, 201);
      assert.strictEqual(thumbRes.body.asset?.isPublic, true);

      const publicThumbGet = await request(app).get(thumbRes.body.fileUrl);
      assert.strictEqual(publicThumbGet.status, 200);

      const matRes = await request(app)
        .post('/api/storage/upload')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .field('category', 'COURSE_MATERIAL')
        .field('courseId', 'course-6')
        .field('isPublic', 'true')
        .attach('file', Buffer.from('%PDF-1.4\n%notes', 'utf8'), { filename: 'notes.pdf', contentType: 'application/pdf' });
      assert.strictEqual(matRes.status, 201);
      assert.strictEqual(matRes.body.asset?.isPublic, false);

      // Enrolled learner allowed; unenrolled learner & legacy same-tenant admin denied (403)
      const enrolledGet = await request(app)
        .get(matRes.body.fileUrl)
        .set('Authorization', `Bearer ${tokenLearner}`);
      assert.strictEqual(enrolledGet.status, 200);

      const unenrolledGet = await request(app)
        .get(matRes.body.fileUrl)
        .set('Authorization', `Bearer ${tokenUnenrolled}`);
      assert.strictEqual(unenrolledGet.status, 403);

      const legacyTenantGet = await request(app)
        .get(matRes.body.fileUrl)
        .set('Authorization', `Bearer ${tokenLegacyAdmin}`);
      assert.strictEqual(legacyTenantGet.status, 403);

      // VIDEO_SOURCE stays private to course author / admin
      const vidRes = await request(app)
        .post('/api/storage/upload')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .field('category', 'VIDEO_SOURCE')
        .field('isPublic', 'true')
        .attach('file', Buffer.from([0, 0, 0, 24, 102, 116, 121, 112]), { filename: 'lecture.mp4', contentType: 'video/mp4' });
      assert.strictEqual(vidRes.status, 201);
      assert.strictEqual(vidRes.body.asset?.isPublic, false);

      const enrolledVidGet = await request(app)
        .get(vidRes.body.fileUrl)
        .set('Authorization', `Bearer ${tokenLearner}`);
      assert.strictEqual(enrolledVidGet.status, 403);
    });

    await test('6-Class ACLs: BANK_VERIFICATION_DOC writes BANK_KYC_DOC_VIEWED audit log & blocks instructor delete; LEGACY_CERTIFICATE_ASSET requires ADMIN write', async () => {
      const bankRes = await request(app)
        .post('/api/storage/upload')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .field('category', 'BANK_VERIFICATION_DOC')
        .attach('file', Buffer.from('%PDF-1.4\n%bank', 'utf8'), { filename: 'bank-stmt.pdf', contentType: 'application/pdf' });
      assert.strictEqual(bankRes.status, 201);
      assert.strictEqual(bankRes.body.asset?.isPublic, false);

      // Admin download writes BANK_KYC_DOC_VIEWED audit entry
      const dlRes = await request(app)
        .get(`/api/storage/download/${bankRes.body.assetId}`)
        .set('Authorization', `Bearer ${tokenPlatformAdmin}`);
      assert.strictEqual(dlRes.status, 200);
      assert.ok(auditLogs.some((l) => l.action === 'BANK_KYC_DOC_VIEWED' && l.resourceId === bankRes.body.assetId));

      // Instructor cannot unilaterally delete retained bank KYC doc
      const instDel = await request(app)
        .delete(`/api/storage/${bankRes.body.assetId}`)
        .set('Authorization', `Bearer ${tokenInstructor}`);
      assert.strictEqual(instDel.status, 403);

      // Only ADMIN can upload/delete LEGACY_CERTIFICATE_ASSET
      const instLegacyUpload = await request(app)
        .post('/api/storage/upload')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .field('category', 'LEGACY_CERTIFICATE_ASSET')
        .attach('file', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), { filename: 'seal.png', contentType: 'image/png' });
      assert.strictEqual(instLegacyUpload.status, 403);
    });

    await test('AssessmentRoutes removes INSTITUTION_ADMIN & blocks instructor self-certification even during manual grading', async () => {
      const legacyReviewQueue = await request(app)
        .get('/api/assessments/review-queue')
        .set('Authorization', `Bearer ${tokenLegacyAdmin}`);
      assert.strictEqual(legacyReviewQueue.status, 403);

      const legacyApprove = await request(app)
        .post('/api/assessments/assess-6-final/review')
        .set('Authorization', `Bearer ${tokenLegacyAdmin}`)
        .send({ decision: 'APPROVE' });
      assert.strictEqual(legacyApprove.status, 403);

      const legacySubs = await request(app)
        .get('/api/assessments/assess-6-final/submissions')
        .set('Authorization', `Bearer ${tokenLegacyAdmin}`);
      assert.strictEqual(legacySubs.status, 403);

      // Admin manual grading of an author's legacy submission does NOT generate a self-certificate
      const gradeRes = await request(app)
        .patch('/api/assessments/submissions/sub-self-cert/grade')
        .set('Authorization', `Bearer ${tokenPlatformAdmin}`)
        .send({
          questionGrades: [{ questionId: 'q1', scoreAwarded: 50 }],
          overallFeedback: 'Graded without issuing self-certificate',
        });
      assert.strictEqual(gradeRes.status, 200);
      assert.strictEqual(gradeRes.body.certificate, undefined);
    });

    await test('CertificateRoutes falls back safely when snapshot asset missing and restricts /revoke strictly to requireAdmin', async () => {
      // Snapshot asset 'asset-legacy-missing-999' does not exist; PDF renders cleanly without crashing
      const pdfRes = await request(app)
        .get('/api/certificates/EDU-2026-SNAP-1001/pdf')
        .buffer(true)
        .parse((res: any, cb: any) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      assert.strictEqual(pdfRes.status, 200);
      assert.strictEqual(pdfRes.body.slice(0, 5).toString('utf8'), '%PDF-');

      // Former INSTITUTION_ADMIN cannot revoke certificates (403)
      const legacyRevoke = await request(app)
        .patch('/api/certificates/EDU-2026-SNAP-1001/revoke')
        .set('Authorization', `Bearer ${tokenLegacyAdmin}`)
        .send({ reason: 'Unauthorized revocation attempt' });
      assert.strictEqual(legacyRevoke.status, 403);

      // Authoritative ADMIN revokes cleanly with audit log
      const adminRevoke = await request(app)
        .patch('/api/certificates/EDU-2026-SNAP-1001/revoke')
        .set('Authorization', `Bearer ${tokenPlatformAdmin}`)
        .send({ reason: 'Academic dishonesty confirmed' });
      assert.strictEqual(adminRevoke.status, 200);
      assert.strictEqual(adminRevoke.body.certificate.status, 'REVOKED');
    });
  } finally {
    connectionState.isConnected = origWasConnected;
    (storageService as any).config.accessKeyId = origAccessKey;
    (storageService as any).config.secretAccessKey = origSecretKey;
    repo.getUserTokenVersion = origGetTv;
    repo.getUserAuthState = origGetAuth;
    repo.getUserById = origGetUserById;
    repo.getCourseById = origGetCourseById;
    repo.getAssessmentById = origGetAssessmentById;
    repo.updateAssessment = origUpdateAssessment;
    repo.getEnrollment = origGetEnrollment;
    repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
    repo.getCertificateByCode = origGetCertByCode;
    repo.revokeCertificate = origRevokeCert;
    repo.createCertificateIfAbsent = origCreateCertIfAbsent;
    repo.createAuditLog = origCreateAuditLog;
    (FileAssetModel as any).create = origFileCreate;
    (FileAssetModel as any).findOne = origFileFindOne;
    (EnrollmentModel as any).findOne = origEnrFindOne;
    (CertificateModel as any).findOne = origCertFindOne;
    (InstructorApplicationModel as any).findOne = origAppFindOne;
    (AssessmentModel as any).find = origAssessFind;
    (SubmissionModel as any).findOne = origSubFindOne;
  }

  console.log('\n----------------------------------------------------------------');
  console.log(`📊 PHASE 6 VERIFICATION RESULT: ${passed} OF ${total} TESTS PASSED`);
  console.log('----------------------------------------------------------------\n');
}

runPhase6Suite()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('[Phase 6 Test Fatal]', err);
    process.exit(1);
  });
