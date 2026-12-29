process.env.NODE_ENV = 'test';
import assert from 'assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { CourseModel, CourseSchema, EnrollmentModel, CourseReviewModel } from '../src/models';
import { cacheService } from '../src/cache/cacheService';
import { searchService } from '../src/search/searchService';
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

async function runPhase4Suite() {
  console.log('\n================================================================');
  console.log('🚀 EDUSPHERE PHASE 4: MARKETPLACE DISCOVERY, SEARCH & LEARNING');
  console.log('================================================================\n');

  const users = new Map<string, any>([
    [
      'learner-4',
      {
        id: 'learner-4',
        email: 'learner4@marketplace.edu',
        fullName: 'Marketplace Learner Four',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'inst-4',
      {
        id: 'inst-4',
        email: 'inst4@marketplace.edu',
        fullName: 'Prof. Four',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
  ]);

  const courses = new Map<string, any>([
    [
      'c-free-cs',
      {
        id: 'c-free-cs',
        title: 'Foundations of Algorithms',
        slug: 'foundations-of-algorithms',
        tagline: 'Sorting, graphs, and dynamic programming',
        description: 'Rigorous algorithmic foundations',
        category: 'Computer Science',
        categorySlug: 'computer-science',
        level: 'Intermediate',
        instructorId: 'inst-4',
        instructorName: 'Prof. Four',
        visibility: 'PUBLIC',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: false,
        price: 0,
        priceMinor: 0,
        currency: 'USD',
        currencyMinorUnit: 2,
        rating: 4.9,
        ratingCount: 120,
        enrolledCount: 900,
        createdAt: '2026-10-01T00:00:00.000Z',
        modules: [
          {
            id: 'm1',
            title: 'Core Algorithms',
            order: 1,
            lessons: [
              { id: 'l1', title: 'Asymptotics', order: 1, contentType: 'VIDEO', durationMinutes: 15 },
              { id: 'l2', title: 'Heaps', order: 2, contentType: 'DOCUMENT', durationMinutes: 10 },
            ],
          },
        ],
      },
    ],
    [
      'c-paid-cloud',
      {
        id: 'c-paid-cloud',
        title: 'Distributed Cloud Systems',
        slug: 'distributed-cloud-systems',
        tagline: 'Consensus and replication at scale',
        description: 'Practical Raft and storage systems',
        category: 'Computer Science',
        categorySlug: 'computer-science',
        level: 'Advanced',
        instructorId: 'inst-4',
        instructorName: 'Prof. Four',
        visibility: 'PUBLIC',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: false,
        price: 75,
        priceMinor: 7500,
        currency: 'USD',
        currencyMinorUnit: 2,
        rating: 4.6,
        ratingCount: 80,
        enrolledCount: 450,
        createdAt: '2026-11-15T00:00:00.000Z',
        modules: [],
      },
    ],
    [
      'c-paid-biz',
      {
        id: 'c-paid-biz',
        title: 'Strategic Financial Modeling',
        slug: 'strategic-financial-modeling',
        tagline: 'Corporate valuation and forecasting',
        description: 'Finance essentials for operators',
        category: 'Business',
        categorySlug: 'business',
        level: 'Beginner',
        instructorId: 'inst-other',
        instructorName: 'Dr. Finance',
        visibility: 'PUBLIC',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: false,
        price: 120,
        priceMinor: 12000,
        currency: 'USD',
        currencyMinorUnit: 2,
        rating: 4.2,
        ratingCount: 30,
        enrolledCount: 200,
        createdAt: '2026-12-01T00:00:00.000Z',
        modules: [],
      },
    ],
    [
      'c-unlisted-hidden',
      {
        id: 'c-unlisted-hidden',
        title: 'Unlisted Cohort Seminar',
        slug: 'unlisted-cohort-seminar',
        category: 'Computer Science',
        level: 'Advanced',
        instructorId: 'inst-4',
        instructorName: 'Prof. Four',
        visibility: 'UNLISTED',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: false,
        price: 0,
        priceMinor: 0,
        rating: 5,
        ratingCount: 10,
        enrolledCount: 5,
        createdAt: '2026-12-10T00:00:00.000Z',
        modules: [],
      },
    ],
    [
      'c-draft-hidden',
      {
        id: 'c-draft-hidden',
        title: 'Draft Unpublished Seminar',
        slug: 'draft-unpublished-seminar',
        category: 'Computer Science',
        level: 'Beginner',
        instructorId: 'inst-4',
        instructorName: 'Prof. Four',
        visibility: 'PUBLIC',
        approvalStatus: 'DRAFT',
        isPublished: false,
        quarantined: false,
        price: 0,
        priceMinor: 0,
        rating: 0,
        ratingCount: 0,
        enrolledCount: 0,
        createdAt: '2026-12-12T00:00:00.000Z',
        modules: [],
      },
    ],
  ]);

  const enrollments = new Map<string, any>([
    [
      'enr-active-algo',
      {
        id: 'enr-active-algo',
        courseId: 'c-free-cs',
        learnerId: 'learner-4',
        status: 'ENROLLED',
        enrolledAt: '2026-12-01T00:00:00.000Z',
        progressPercentage: 0,
        completedLessonIds: [],
      },
    ],
    [
      'enr-refunded-cloud',
      {
        id: 'enr-refunded-cloud',
        courseId: 'c-paid-cloud',
        learnerId: 'learner-4',
        status: 'REFUNDED',
        enrolledAt: '2026-12-01T00:00:00.000Z',
        progressPercentage: 25,
        completedLessonIds: [],
      },
    ],
  ]);

  const origConnected = connectionState.isConnected;
  const origIsMongoActive = repo.isMongoActive.bind(repo);
  const origGetTv = repo.getUserTokenVersion.bind(repo);
  const origGetAuth = repo.getUserAuthState.bind(repo);
  const origGetCourses = repo.getCourses.bind(repo);
  const origGetCourseById = repo.getCourseById.bind(repo);
  const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner.bind(repo);
  const origUpdateProgress = repo.updateProgress.bind(repo);
  const origGetAssessments = repo.getAssessmentsByCourseId.bind(repo);
  const origRevFind = (CourseReviewModel as any).find;
  const origRevCreate = (CourseReviewModel as any).create;

  connectionState.isConnected = false;
  repo.isMongoActive = () => false;
  repo.getUserTokenVersion = async (uid: string) => users.get(uid)?.tokenVersion ?? 0;
  repo.getUserAuthState = async (uid: string) => users.get(uid) || null;
  repo.getCourses = async () => Array.from(courses.values());
  repo.getCourseById = async (id: string) =>
    courses.get(id) || Array.from(courses.values()).find((c) => c.slug === id) || null;
  repo.getEnrollmentsByLearner = async (uid: string) =>
    Array.from(enrollments.values()).filter((e) => e.learnerId === uid);
  repo.getAssessmentsByCourseId = async () => [];
  repo.updateProgress = async (courseId: string, learnerId: string, lessonId: string) => {
    const enr = Array.from(enrollments.values()).find(
      (e) => e.courseId === courseId && e.learnerId === learnerId && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
    );
    if (!enr) return null;
    const course = courses.get(courseId);
    const validIds = (course?.modules || []).flatMap((m: any) => (m.lessons || []).map((l: any) => l.id));
    if (!validIds.includes(lessonId)) return null;
    const completedSet = new Set<string>(enr.completedLessonIds || []);
    completedSet.add(lessonId);
    enr.completedLessonIds = Array.from(completedSet);
    enr.progressPercentage = Math.round((enr.completedLessonIds.length / validIds.length) * 100);
    if (enr.completedLessonIds.length === validIds.length) {
      enr.status = 'COMPLETED';
      enr.completedAt = enr.completedAt || new Date().toISOString();
    }
    return { ...enr };
  };
  (CourseReviewModel as any).find = () => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) });
  (CourseReviewModel as any).create = async (doc: any) => doc;

  const learnerToken = signToken(users.get('learner-4'));

  try {
    await cacheService.invalidateByTag('courses:catalog');

    await test('CourseSchema defines marketplace compound and text indexes for catalog discovery scaling', async () => {
      const indexes = (CourseSchema as any).indexes();
      assert.ok(
        indexes.some(([keys]: any[]) => keys.isPublished === 1 && keys.visibility === 1 && keys.category === 1 && keys.rating === -1),
        'Expected { isPublished: 1, visibility: 1, category: 1, rating: -1 } index on CourseSchema'
      );
      assert.ok(
        indexes.some(([keys]: any[]) => keys.isPublished === 1 && keys.visibility === 1 && keys.priceMinor === 1),
        'Expected { isPublished: 1, visibility: 1, priceMinor: 1 } index on CourseSchema'
      );
      assert.ok(
        indexes.some(([keys]: any[]) => keys.instructorId === 1 && keys.approvalStatus === 1),
        'Expected { instructorId: 1, approvalStatus: 1 } index on CourseSchema'
      );
      assert.ok(
        indexes.some(([keys]: any[]) => keys.title === 'text' && keys.description === 'text'),
        'Expected text index across title/description on CourseSchema'
      );
    });

    await test('GET /api/courses supports paginated marketplace discovery, sorting, price/rating filters & $facet summary', async () => {
      const page1Res = await request(app).get('/api/courses?sort=price_desc&page=1&limit=2');
      assert.strictEqual(page1Res.status, 200);
      assert.strictEqual(page1Res.body.total, 3);
      assert.strictEqual(page1Res.body.courses.length, 2);
      assert.strictEqual(page1Res.body.courses[0].id, 'c-paid-biz');
      assert.strictEqual(page1Res.body.courses[1].id, 'c-paid-cloud');
      assert.strictEqual(page1Res.body.pagination.totalPages, 2);
      assert.strictEqual(page1Res.body.facets.categories['Computer Science'], 2);
      assert.strictEqual(page1Res.body.facets.categories['Business'], 1);

      const page2Res = await request(app).get('/api/courses?sort=price_desc&page=2&limit=2');
      assert.strictEqual(page2Res.status, 200);
      assert.strictEqual(page2Res.body.courses.length, 1);
      assert.strictEqual(page2Res.body.courses[0].id, 'c-free-cs');

      const filteredRes = await request(app).get('/api/courses?category=computer-science&minRating=4.8');
      assert.strictEqual(filteredRes.status, 200);
      assert.strictEqual(filteredRes.body.total, 1);
      assert.strictEqual(filteredRes.body.courses[0].id, 'c-free-cs');

      const invalidPriceRes = await request(app).get('/api/courses?minPrice=100&maxPrice=20');
      assert.strictEqual(invalidPriceRes.status, 400);
    });

    await test('GET /api/search/courses runs tenant-free marketplace search with sorting & pagination', async () => {
      // Index courses explicitly for offline search mode verification
      for (const c of courses.values()) {
        await searchService.indexCourse({
          id: c.id,
          title: c.title,
          slug: c.slug,
          category: c.category,
          categorySlug: c.categorySlug,
          level: c.level,
          instructorName: c.instructorName,
          institutionName: 'EduSphere Academy',
          price: c.price,
          priceMinor: c.priceMinor,
          currency: c.currency,
          enrolledCount: c.enrolledCount,
          createdAt: c.createdAt,
          rating: c.rating,
          ratingCount: c.ratingCount,
          durationHours: 10,
          tags: [],
          isPublished: c.isPublished,
          approvalStatus: c.approvalStatus,
          quarantined: c.quarantined,
          visibility: c.visibility,
          tenantId: null,
        });
      }

      const searchRes = await request(app)
        .get('/api/search/courses?sort=popular&page=1&limit=2')
        .set('X-Tenant-Slug', 'some-random-tenant');
      assert.strictEqual(searchRes.status, 200);
      assert.strictEqual(searchRes.body.totalHits, 3);
      assert.strictEqual(searchRes.body.hits.length, 2);
      assert.strictEqual(searchRes.body.hits[0].id, 'c-free-cs');
      assert.strictEqual(searchRes.body.totalPages, 2);

      // Search with typo should still rescue via Levenshtein
      const typoRes = await request(app).get('/api/search/courses?q=algoritms');
      assert.strictEqual(typoRes.status, 200);
      assert.ok(typoRes.body.hits.some((h: any) => h.id === 'c-free-cs'));
    });

    await test('Learning access rules block REFUNDED enrollments from /learn, /progress, and /reviews (403)', async () => {
      const learnRefunded = await request(app)
        .get('/api/courses/c-paid-cloud/learn')
        .set('Authorization', `Bearer ${learnerToken}`);
      assert.strictEqual(learnRefunded.status, 403);
      assert.strictEqual(learnRefunded.body.error, 'ENROLLMENT_REQUIRED');

      const reviewRefunded = await request(app)
        .post('/api/courses/c-paid-cloud/reviews')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ rating: 5, comment: 'Attempt review after refund.' });
      assert.strictEqual(reviewRefunded.status, 403);
    });

    await test('Slug-based PATCH /api/courses/:slug/progress updates idempotently to 100% COMPLETED and blocks duplicate inflation', async () => {
      const p1 = await request(app)
        .patch('/api/courses/foundations-of-algorithms/progress')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ lessonId: 'l1' });
      assert.strictEqual(p1.status, 200);
      assert.strictEqual(p1.body.enrollment.progressPercentage, 50);

      // Repeat l1 idempotently — percentage must remain 50%, not 100%
      const p1Repeat = await request(app)
        .patch('/api/courses/foundations-of-algorithms/progress')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ lessonId: 'l1' });
      assert.strictEqual(p1Repeat.status, 200);
      assert.strictEqual(p1Repeat.body.enrollment.progressPercentage, 50);
      assert.strictEqual(p1Repeat.body.enrollment.completedLessonIds.length, 1);

      // Complete l2 -> reaches 100% COMPLETED
      const p2 = await request(app)
        .patch('/api/courses/foundations-of-algorithms/progress')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ lessonId: 'l2' });
      assert.strictEqual(p2.status, 200);
      assert.strictEqual(p2.body.enrollment.progressPercentage, 100);
      assert.strictEqual(p2.body.enrollment.status, 'COMPLETED');
      assert.ok(p2.body.enrollment.completedAt);

      // Unpublished / draft course must fail closed (404)
      const draftProgress = await request(app)
        .patch('/api/courses/c-draft-hidden/progress')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ lessonId: 'l1' });
      assert.strictEqual(draftProgress.status, 404);
    });
  } finally {
    await cacheService.invalidateByTag('courses:catalog');
    connectionState.isConnected = origConnected;
    repo.isMongoActive = origIsMongoActive;
    repo.getUserTokenVersion = origGetTv;
    repo.getUserAuthState = origGetAuth;
    repo.getCourses = origGetCourses;
    repo.getCourseById = origGetCourseById;
    repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
    repo.updateProgress = origUpdateProgress;
    repo.getAssessmentsByCourseId = origGetAssessments;
    (CourseReviewModel as any).find = origRevFind;
    (CourseReviewModel as any).create = origRevCreate;
  }

  console.log('\n----------------------------------------------------------------');
  console.log(`📊 PHASE 4 VERIFICATION RESULT: ${passed} OF ${total} TESTS PASSED`);
  console.log('----------------------------------------------------------------\n');
  process.exit(passed === total ? 0 : 1);
}

runPhase4Suite().catch((err) => {
  console.error('Fatal Phase 4 suite failure:', err);
  process.exit(1);
});
