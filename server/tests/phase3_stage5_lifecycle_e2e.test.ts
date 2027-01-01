process.env.NODE_ENV = 'test';
import assert from 'assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { cacheService } from '../src/cache/cacheService';
import { searchService } from '../src/search/searchService';
import { registerAllSubscribers } from '../src/events/subscribers';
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

async function runStage5Suite() {
  console.log('\n================================================================');
  console.log('🏁 EDUSPHERE PHASE 3 STAGE 5: LIFECYCLE, SEARCH & E2E SUITE');
  console.log('================================================================\n');

  const users = new Map<string, any>([
    [
      'inst-author',
      {
        id: 'inst-author',
        email: 'author5@marketplace.edu',
        fullName: 'Dr. Stage Five',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'canonical-admin',
      {
        id: 'canonical-admin',
        email: 'admin5@marketplace.edu',
        fullName: 'Canonical Admin',
        globalRole: 'PLATFORM_SUPERADMIN',
        activeRole: 'ADMIN',
        authorizedRoles: ['ADMIN'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
  ]);

  const courses = new Map<string, any>([
    [
      'c-legacy-self',
      {
        id: 'c-legacy-self',
        title: 'Author Owned Course With Legacy Enrollment',
        slug: 'author-owned-legacy',
        category: 'Computer Science',
        categorySlug: 'computer-science',
        level: 'University Undergraduate',
        instructorId: 'inst-author',
        instructorName: 'Dr. Stage Five',
        visibility: 'PUBLIC',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: false,
        price: 0,
        priceMinor: 0,
        currency: 'USD',
        currencyMinorUnit: 2,
        modules: [],
      },
    ],
  ]);

  const enrollments = [
    {
      id: 'enr-legacy-author',
      courseId: 'c-legacy-self',
      learnerId: 'inst-author',
      status: 'ENROLLED',
      progressPercentage: 100,
      completedLessonIds: [],
    },
  ];

  const assessments = new Map<string, any>([
    [
      'assess-self-final',
      {
        id: 'assess-self-final',
        courseId: 'c-legacy-self',
        title: 'Final Exam',
        type: 'FINAL_EXAM',
        status: 'PUBLISHED',
        issueCertificate: true,
        passingScorePct: 70,
        questions: [
          { id: 'q1', type: 'MCQ', prompt: '2+2?', options: ['3', '4'], correctAnswerIndex: 1, points: 10 },
        ],
      },
    ],
  ]);

  const origConnected = connectionState.isConnected;
  const origIsMongoActive = repo.isMongoActive.bind(repo);
  const origGetTv = repo.getUserTokenVersion.bind(repo);
  const origGetAuth = repo.getUserAuthState.bind(repo);
  const origCreateCourse = repo.createCourse.bind(repo);
  const origGetCourses = repo.getCourses.bind(repo);
  const origGetCourseById = repo.getCourseById.bind(repo);
  const origUpdateCourse = repo.updateCourse.bind(repo);
  const origDeleteCourse = repo.deleteCourse.bind(repo);
  const origGetAssessmentById = repo.getAssessmentById.bind(repo);
  const origGetAssessmentByCourseId = repo.getAssessmentByCourseId.bind(repo);
  const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner.bind(repo);
  const origRunTx = repo.runWithOptionalTransaction.bind(repo);
  const origCreateAuditLog = repo.createAuditLog.bind(repo);

  connectionState.isConnected = false;
  repo.isMongoActive = () => false;
  repo.getUserTokenVersion = async (uid: string) => users.get(uid)?.tokenVersion ?? 0;
  repo.getUserAuthState = async (uid: string) => users.get(uid) || null;
  repo.createCourse = async (course: any) => {
    courses.set(course.id, course);
    return course;
  };
  repo.getCourses = async (filters?: any) => {
    const all = Array.from(courses.values());
    if (filters?.includeUnpublished) {
      return all.filter((c) => (!filters.instructorId || c.instructorId === filters.instructorId));
    }
    return all.filter((c) => c.isPublished && !c.quarantined && c.visibility !== 'UNLISTED');
  };
  repo.getCourseById = async (id: string) => {
    return (
      courses.get(id) ||
      Array.from(courses.values()).find((c) => c.slug === id || (c.legacySlugs || []).includes(id)) ||
      null
    );
  };
  repo.updateCourse = async (id: string, updates: any) => {
    const existing = courses.get(id);
    if (!existing) return null;
    const next = { ...existing, ...updates, updatedAt: new Date().toISOString() };
    courses.set(id, next);
    return next;
  };
  repo.deleteCourse = async (id: string) => courses.delete(id);
  repo.getAssessmentById = async (id: string) => assessments.get(id) || null;
  repo.getAssessmentByCourseId = async (courseId: string) =>
    Array.from(assessments.values()).find((a) => a.courseId === courseId) || null;
  repo.getEnrollmentsByLearner = async (uid: string) => enrollments.filter((e) => e.learnerId === uid);
  repo.runWithOptionalTransaction = async (fn: any) => fn(null);
  repo.createAuditLog = async () => undefined;

  const instToken = signToken(users.get('inst-author'));
  const adminToken = signToken(users.get('canonical-admin'));

  try {
    registerAllSubscribers();
    await searchService.initialize();

    await test('Full lifecycle & search sync: Draft -> Submit Review -> Publish (searchable by slug) -> Suspend evicts search', async () => {
      // 1. Create DRAFT course with categorySlug
      const createRes = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${instToken}`)
        .send({
          title: 'Stage Five Cloud Mesh',
          category: 'Cloud Computing',
          categorySlug: 'cloud-computing',
          priceMinor: 2500,
          currency: 'USD',
          currencyMinorUnit: 2,
          modules: [{ id: 'm1', title: 'Intro', order: 1, lessons: [{ id: 'l1', title: 'Welcome', order: 1, contentType: 'VIDEO', durationMinutes: 10 }] }],
        });
      assert.strictEqual(createRes.status, 201);
      const courseId = createRes.body.course.id;
      assert.strictEqual(createRes.body.course.approvalStatus, 'DRAFT');

      // Ensure DRAFT is NOT searchable
      const draftSearch = await request(app).get('/api/search/courses?q=Stage%20Five');
      assert.strictEqual(draftSearch.status, 200);
      assert(!draftSearch.body.hits.some((h: any) => h.id === courseId), 'DRAFT must not be indexed in search');

      // 2. Submit for review -> PENDING_REVIEW
      const submitRes = await request(app)
        .post(`/api/courses/${courseId}/submit-review`)
        .set('Authorization', `Bearer ${instToken}`)
        .send({});
      assert.strictEqual(submitRes.status, 200);
      assert.strictEqual(submitRes.body.course.approvalStatus, 'PENDING_REVIEW');

      // 3a. Direct PENDING_REVIEW -> PUBLISHED must be rejected (409)
      const directPubRes = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PUBLISHED', remarks: 'Attempting to skip approval.' });
      assert.strictEqual(directPubRes.status, 409);

      // 3b. Canonical ADMIN approves PENDING_REVIEW -> APPROVED (still unpublished)
      const approveRes = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'APPROVED', remarks: 'Verified quality standards.' });
      assert.strictEqual(approveRes.status, 200);
      assert.strictEqual(approveRes.body.course.approvalStatus, 'APPROVED');
      assert.strictEqual(approveRes.body.course.isPublished, false);

      // 3c. Canonical ADMIN publishes APPROVED -> PUBLISHED -> searchable by categorySlug
      const pubRes = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PUBLISHED', remarks: 'Published to marketplace.' });
      assert.strictEqual(pubRes.status, 200);
      assert.strictEqual(pubRes.body.course.isPublished, true);

      // Give async event subscriber tick to update search index
      await new Promise((r) => setTimeout(r, 50));
      const pubSearchBySlug = await request(app).get('/api/search/courses?category=cloud-computing&q=Stage%20Five');
      assert.strictEqual(pubSearchBySlug.status, 200);
      assert(pubSearchBySlug.body.hits.some((h: any) => h.id === courseId), 'Published course must be searchable by categorySlug');

      // 4. Canonical ADMIN suspends course -> evicted immediately from search & catalog
      const suspendRes = await request(app)
        .patch(`/api/admin/courses/${courseId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'SUSPENDED', remarks: 'Policy compliance suspension.' });
      assert.strictEqual(suspendRes.status, 200);
      assert.strictEqual(suspendRes.body.course.isPublished, false);

      await new Promise((r) => setTimeout(r, 50));
      const suspendedSearch = await request(app).get('/api/search/courses?q=Stage%20Five');
      assert.strictEqual(suspendedSearch.status, 200);
      assert(!suspendedSearch.body.hits.some((h: any) => h.id === courseId), 'Suspended course must be evicted from search');

      // Clean up test course using canonical ADMIN DELETE
      const delRes = await request(app)
        .delete(`/api/courses/${courseId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(delRes.status, 200);
    });

    await test('Canonical ADMIN holds full access to authored course listing, draft detail, /learn, and PUT updates', async () => {
      const draftCreate = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${instToken}`)
        .send({
          title: 'Admin Oversight Draft',
          category: 'Engineering',
          priceMinor: 0,
          currency: 'USD',
        });
      assert.strictEqual(draftCreate.status, 201);
      const cid = draftCreate.body.course.id;

      const authoredRes = await request(app)
        .get('/api/courses/my-authored')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(authoredRes.status, 200);
      assert(authoredRes.body.courses.some((c: any) => c.id === cid));

      const detailRes = await request(app)
        .get(`/api/courses/${cid}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(detailRes.status, 200);

      const learnRes = await request(app)
        .get(`/api/courses/${cid}/learn`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(learnRes.status, 200);

      const putRes = await request(app)
        .put(`/api/courses/${cid}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Admin Edited Title' });
      assert.strictEqual(putRes.status, 200);
      assert.strictEqual(putRes.body.course.title, 'Admin Edited Title');
    });

    await test('Self-assessment & self-certification block: Author with legacy enrollment gets 403 on exam submit & search excludes quarantined docs', async () => {
      const submitRes = await request(app)
        .post('/api/assessments/assess-self-final/submit')
        .set('Authorization', `Bearer ${instToken}`)
        .send({
          answers: [{ questionId: 'q1', selectedOption: 1 }],
        });
      assert.strictEqual(submitRes.status, 403);
      assert.strictEqual(submitRes.body.code, 'SELF_ASSESSMENT_FORBIDDEN');

      // Direct searchService quarantine safety check
      await searchService.indexCourse({
        id: 'c-quarantined-direct',
        title: 'Quarantined Search Leak Test',
        slug: 'quarantined-search-leak',
        category: 'Computer Science',
        categorySlug: 'computer-science',
        level: 'All Levels',
        instructorName: 'Unknown',
        institutionName: 'EduSphere Academy',
        price: 10,
        rating: 5,
        ratingCount: 10,
        durationHours: 1,
        tags: [],
        isPublished: true,
        approvalStatus: 'PUBLISHED',
        quarantined: true,
        visibility: 'PUBLIC',
        tenantId: null,
      });
      const leakSearch = await searchService.searchCourses({ query: 'Quarantined Search Leak' });
      assert.strictEqual(leakSearch.hits.some((h) => h.id === 'c-quarantined-direct'), false);
    });
  } finally {
    await cacheService.invalidateByTag('courses:catalog');
    await cacheService.invalidateByTag('categories:public');
    connectionState.isConnected = origConnected;
    repo.isMongoActive = origIsMongoActive;
    repo.getUserTokenVersion = origGetTv;
    repo.getUserAuthState = origGetAuth;
    repo.createCourse = origCreateCourse;
    repo.getCourses = origGetCourses;
    repo.getCourseById = origGetCourseById;
    repo.updateCourse = origUpdateCourse;
    repo.deleteCourse = origDeleteCourse;
    repo.getAssessmentById = origGetAssessmentById;
    repo.getAssessmentByCourseId = origGetAssessmentByCourseId;
    repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
    repo.runWithOptionalTransaction = origRunTx;
    repo.createAuditLog = origCreateAuditLog;
  }

  console.log('\n----------------------------------------------------------------');
  console.log(`📊 PHASE 3 STAGE 5 TEST RESULTS: ${passed} OF ${total} TESTS PASSED`);
  console.log('----------------------------------------------------------------\n');
  process.exit(passed === total ? 0 : 1);
}

runStage5Suite().catch((err) => {
  console.error(err);
  process.exit(1);
});
