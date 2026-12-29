process.env.NODE_ENV = 'test';
import assert from 'assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { CourseReviewModel } from '../src/models';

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

async function runStage4Suite() {
  console.log('\n================================================================');
  console.log('🛡️  EDUSPHERE PHASE 3 STAGE 4: LEARNER PARITY & SELF-DEALING');
  console.log('================================================================\n');

  const users = new Map<string, any>([
    [
      'learner-1',
      {
        id: 'learner-1',
        email: 'learner1@marketplace.edu',
        fullName: 'Canonical Learner',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'inst-author',
      {
        id: 'inst-author',
        email: 'author@marketplace.edu',
        fullName: 'Dual-Role Author',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER', // Even when switched to LEARNER mode, instructorId match must block self-dealing!
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'inst-other',
      {
        id: 'inst-other',
        email: 'other@marketplace.edu',
        fullName: 'Other Author',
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
      'c-free-owned',
      {
        id: 'c-free-owned',
        title: 'Free Systems Course',
        slug: 'free-systems-course',
        category: 'Computer Science',
        level: 'University Undergraduate',
        instructorId: 'inst-author',
        instructorName: 'Dual-Role Author',
        visibility: 'PUBLIC',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: false,
        price: 0,
        priceMinor: 0,
        currency: 'USD',
        currencyMinorUnit: 2,
        modules: [
          {
            id: 'm1',
            title: 'Intro',
            order: 1,
            lessons: [{ id: 'les-1', title: 'Lesson 1', order: 1, contentType: 'DOCUMENT', durationMinutes: 10 }],
          },
        ],
      },
    ],
    [
      'c-paid-owned',
      {
        id: 'c-paid-owned',
        title: 'Paid Distributed Ledger Course',
        slug: 'paid-distributed-ledger-course',
        category: 'Computer Science',
        level: 'University Undergraduate',
        instructorId: 'inst-author',
        instructorName: 'Dual-Role Author',
        visibility: 'PUBLIC',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: false,
        price: 45,
        priceMinor: 4500,
        currency: 'USD',
        currencyMinorUnit: 2,
        modules: [],
      },
    ],
    [
      'c-quarantined',
      {
        id: 'c-quarantined',
        title: 'Quarantined Course',
        slug: 'quarantined-course',
        category: 'Business',
        level: 'All Levels',
        instructorId: 'inst-other',
        instructorName: 'Other Author',
        visibility: 'PUBLIC',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: true,
        price: 0,
        priceMinor: 0,
        currency: 'USD',
        currencyMinorUnit: 2,
        modules: [],
      },
    ],
  ]);

  const enrollments: any[] = [];

  const origIsMongoActive = repo.isMongoActive.bind(repo);
  const origGetTv = repo.getUserTokenVersion.bind(repo);
  const origGetAuth = repo.getUserAuthState.bind(repo);
  const origGetCourseById = repo.getCourseById.bind(repo);
  const origGetEnrollments = repo.getEnrollmentsByLearner.bind(repo);
  const origCreateEnrollment = repo.createEnrollment.bind(repo);
  const origUpdateProgress = repo.updateProgress.bind(repo);
  const origGetAssessments = repo.getAssessmentsByCourseId.bind(repo);
  const origGetAssessmentById = repo.getAssessmentById.bind(repo);
  const origRevCreate = (CourseReviewModel as any).create;

  repo.isMongoActive = () => false;
  repo.getUserTokenVersion = async (id: string) => (users.has(id) ? users.get(id).tokenVersion : null);
  repo.getUserAuthState = async (id: string) => users.get(id) || null;
  repo.getCourseById = async (id: string) => courses.get(id) || null;
  repo.getEnrollmentsByLearner = async (learnerId: string) => enrollments.filter((e) => e.learnerId === learnerId);
  repo.createEnrollment = async (enr: any) => {
    enrollments.push(enr);
    return enr;
  };
  repo.updateProgress = async (courseId: string, learnerId: string, lessonId: string) => {
    const enr = enrollments.find((e) => e.courseId === courseId && e.learnerId === learnerId);
    if (!enr) return null;
    if (!enr.completedLessonIds.includes(lessonId)) enr.completedLessonIds.push(lessonId);
    enr.progressPercentage = 100;
    return enr;
  };
  repo.getAssessmentsByCourseId = async () => [];
  repo.getAssessmentById = async (id: string) =>
    id === 'asm-quiz-1'
      ? {
          id: 'asm-quiz-1',
          courseId: 'c-free-owned',
          title: 'Intro Quiz',
          status: 'PUBLISHED',
          passingScorePct: 70,
          questions: [],
        } as any
      : null;
  (CourseReviewModel as any).create = async (doc: any) => doc;

  const learnerToken = signToken(users.get('learner-1'));
  const authorAsLearnerToken = signToken(users.get('inst-author'));
  const otherAuthorToken = signToken(users.get('inst-other'));

  try {
    await test('Canonical LEARNER role can enroll, track progress, review, and pass submit role check', async () => {
      const enrollRes = await request(app)
        .post('/api/courses/c-free-owned/enroll')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({});
      assert.strictEqual(enrollRes.status, 201, JSON.stringify(enrollRes.body));
      assert.strictEqual(enrollRes.body.enrollment.learnerId, 'learner-1');

      const progRes = await request(app)
        .patch('/api/courses/c-free-owned/progress')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ lessonId: 'les-1' });
      assert.strictEqual(progRes.status, 200, JSON.stringify(progRes.body));
      assert.strictEqual(progRes.body.enrollment.progressPercentage, 100);

      const reviewRes = await request(app)
        .post('/api/courses/c-free-owned/reviews')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ rating: 5, comment: 'Clear architecture explanation.' });
      assert.strictEqual(reviewRes.status, 201, JSON.stringify(reviewRes.body));

      // Assessment submit reaches assessment lookup cleanly (no 403 role block for LEARNER!)
      const submitRes = await request(app)
        .post('/api/assessments/asm-quiz-1/submit')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ answers: [] });
      assert.notStrictEqual(submitRes.status, 403, `LEARNER must not fail role check on assessment submit, got ${submitRes.body?.message}`);
    });

    await test('Course author cannot enroll, checkout, mutate progress, or review own course (403)', async () => {
      // Self-enroll free own course -> 403
      const selfEnroll = await request(app)
        .post('/api/courses/c-free-owned/enroll')
        .set('Authorization', `Bearer ${authorAsLearnerToken}`)
        .send({});
      assert.strictEqual(selfEnroll.status, 403);
      assert.strictEqual(selfEnroll.body.error, 'SELF_ENROLLMENT_FORBIDDEN');

      // Self-checkout paid own course -> 403
      const selfCheckout = await request(app)
        .post('/api/payments/create-checkout-session')
        .set('Authorization', `Bearer ${authorAsLearnerToken}`)
        .send({ courseId: 'c-paid-owned' });
      assert.strictEqual(selfCheckout.status, 403, JSON.stringify(selfCheckout.body));
      assert.strictEqual(selfCheckout.body.error, 'SELF_CHECKOUT_FORBIDDEN');

      // Self-progress own course -> 403 (even if a legacy enrollment record existed)
      enrollments.push({
        id: 'enr-legacy-self',
        courseId: 'c-free-owned',
        learnerId: 'inst-author',
        status: 'ENROLLED',
        progressPercentage: 0,
        completedLessonIds: [],
      });
      const selfProg = await request(app)
        .patch('/api/courses/c-free-owned/progress')
        .set('Authorization', `Bearer ${authorAsLearnerToken}`)
        .send({ lessonId: 'les-1' });
      assert.strictEqual(selfProg.status, 403);
      assert.strictEqual(selfProg.body.error, 'SELF_PROGRESS_FORBIDDEN');

      // Self-review own course -> 403
      const selfReview = await request(app)
        .post('/api/courses/c-free-owned/reviews')
        .set('Authorization', `Bearer ${authorAsLearnerToken}`)
        .send({ rating: 5, comment: 'Five stars on my own course!' });
      assert.strictEqual(selfReview.status, 403);
      assert.strictEqual(selfReview.body.error, 'SELF_REVIEW_FORBIDDEN');
    });

    await test('Non-author instructor can enroll in another author free course, while paid & quarantined barriers hold', async () => {
      const otherEnroll = await request(app)
        .post('/api/courses/c-free-owned/enroll')
        .set('Authorization', `Bearer ${otherAuthorToken}`)
        .send({});
      assert.strictEqual(otherEnroll.status, 201);

      const paidFreeEnrollAttempt = await request(app)
        .post('/api/courses/c-paid-owned/enroll')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({});
      assert.strictEqual(paidFreeEnrollAttempt.status, 402);

      const quarantinedEnrollAttempt = await request(app)
        .post('/api/courses/c-quarantined/enroll')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({});
      assert.strictEqual(quarantinedEnrollAttempt.status, 404);
    });

    console.log(`\n📊 PHASE 3 STAGE 4 TEST RESULTS: ${passed} OF ${total} TESTS PASSED (100%)\n`);
  } finally {
    repo.isMongoActive = origIsMongoActive;
    repo.getUserTokenVersion = origGetTv;
    repo.getUserAuthState = origGetAuth;
    repo.getCourseById = origGetCourseById;
    repo.getEnrollmentsByLearner = origGetEnrollments;
    repo.createEnrollment = origCreateEnrollment;
    repo.updateProgress = origUpdateProgress;
    repo.getAssessmentsByCourseId = origGetAssessments;
    repo.getAssessmentById = origGetAssessmentById;
    (CourseReviewModel as any).create = origRevCreate;
  }

  process.exit(passed === total ? 0 : 1);
}

runStage4Suite().catch((err) => {
  console.error('Fatal Phase 3 Stage 4 failure:', err);
  process.exit(1);
});
