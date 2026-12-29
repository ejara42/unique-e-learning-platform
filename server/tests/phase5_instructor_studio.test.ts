process.env.NODE_ENV = 'test';
import assert from 'assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { CourseAnnouncementModel } from '../src/models';
import { ICourse, IEnrollment, ILiveSession } from '../src/types';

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

async function runPhase5Suite() {
  console.log('\n================================================================');
  console.log('🎬 EDUSPHERE PHASE 5: INSTRUCTOR STUDIO & COURSE OPERATIONS');
  console.log('================================================================\n');

  const users = new Map<string, any>([
    [
      'inst-owner',
      {
        id: 'inst-owner',
        email: 'owner@edusphere.edu',
        fullName: 'Prof. Owner',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'inst-other',
      {
        id: 'inst-other',
        email: 'other@edusphere.edu',
        fullName: 'Prof. Other',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'learner-5',
      {
        id: 'learner-5',
        email: 'secret.learner@edusphere.edu',
        fullName: 'Amina Bekele',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'legacy-inst-admin',
      {
        id: 'legacy-inst-admin',
        email: 'instadmin@edusphere.edu',
        fullName: 'Legacy Tenant Admin',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTITUTION_ADMIN',
        authorizedRoles: ['INSTITUTION_ADMIN'],
        institutionId: 'tenant-legacy',
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
  ]);

  const courses: ICourse[] = [
    {
      id: 'course-p5-owned',
      tenantId: null,
      title: 'Distributed Consensus Systems',
      slug: 'distributed-consensus-systems',
      tagline: 'Raft and Paxos deep dive',
      description: 'Learn replicated state machines.',
      category: 'Computer Science',
      categorySlug: 'computer-science',
      level: 'University Undergraduate',
      language: 'en',
      durationHours: 6,
      instructorId: 'inst-owner',
      instructorName: 'Prof. Owner',
      thumbnailUrl: '',
      visibility: 'PUBLIC',
      price: 49,
      priceMinor: 4900,
      currency: 'USD',
      currencyMinorUnit: 2,
      rating: 4.9,
      ratingCount: 22,
      enrolledCount: 2,
      isPublished: true,
      approvalStatus: 'PUBLISHED',
      quarantined: false,
      learningOutcomes: ['Design Raft'],
      modules: [
        {
          id: 'mod-p5-1',
          title: 'Leader Election',
          order: 1,
          lessons: [
            { id: 'les-p5-1', title: 'Terms & Heartbeats', order: 1, contentType: 'VIDEO', durationMinutes: 20 },
            { id: 'les-p5-2', title: 'Log Matching Proof', order: 2, contentType: 'DOCUMENT', durationMinutes: 15 },
          ],
        },
      ],
      createdAt: '2026-08-01T10:00:00.000Z',
    },
    {
      id: 'course-p5-draft',
      tenantId: 'tenant-legacy',
      title: 'Compiler Optimization Lab',
      slug: 'compiler-optimization-lab',
      tagline: 'SSA and dataflow passes',
      description: 'Draft studio preview course.',
      category: 'Computer Science',
      categorySlug: 'computer-science',
      level: 'Postgraduate / Advanced',
      language: 'en',
      durationHours: 4,
      instructorId: 'inst-owner',
      instructorName: 'Prof. Owner',
      thumbnailUrl: '',
      visibility: 'UNLISTED',
      price: 0,
      priceMinor: 0,
      currency: 'USD',
      currencyMinorUnit: 2,
      rating: 0,
      ratingCount: 0,
      enrolledCount: 0,
      isPublished: false,
      approvalStatus: 'DRAFT',
      quarantined: false,
      learningOutcomes: [],
      modules: [
        {
          id: 'mod-p5-draft-1',
          title: 'CFG Basics',
          order: 1,
          lessons: [
            { id: 'les-p5-draft-1', title: 'Dominators', order: 1, contentType: 'DOCUMENT', durationMinutes: 15 },
          ],
        },
      ],
      createdAt: '2026-08-05T10:00:00.000Z',
    },
    {
      id: 'course-p5-other',
      tenantId: null,
      title: 'Other Instructor Private Course',
      slug: 'other-instructor-private-course',
      tagline: 'Owned by Prof. Other',
      description: 'Must remain isolated.',
      category: 'Data Science',
      categorySlug: 'data-science',
      level: 'All Levels',
      language: 'en',
      durationHours: 3,
      instructorId: 'inst-other',
      instructorName: 'Prof. Other',
      thumbnailUrl: '',
      visibility: 'PUBLIC',
      price: 25,
      priceMinor: 2500,
      currency: 'USD',
      currencyMinorUnit: 2,
      rating: 4.2,
      ratingCount: 5,
      enrolledCount: 1,
      isPublished: true,
      approvalStatus: 'PUBLISHED',
      quarantined: false,
      learningOutcomes: [],
      modules: [],
      createdAt: '2026-08-03T10:00:00.000Z',
    },
  ];

  const enrollments: IEnrollment[] = [
    {
      id: 'enr-p5-1',
      courseId: 'course-p5-owned',
      learnerId: 'learner-5',
      status: 'COMPLETED',
      enrolledAt: '2026-08-10T09:00:00.000Z',
      completedAt: '2026-08-12T09:00:00.000Z',
      progressPercentage: 100,
      completedLessonIds: ['les-p5-1', 'les-p5-2'],
      certificateId: 'EDU-2026-P5-1001',
    },
    {
      id: 'enr-p5-other',
      courseId: 'course-p5-other',
      learnerId: 'learner-5',
      status: 'ACTIVE',
      enrolledAt: '2026-08-11T09:00:00.000Z',
      progressPercentage: 40,
      completedLessonIds: [],
    },
  ];

  const liveSessions: ILiveSession[] = [];
  const announcements: any[] = [];

  const origGetUserTokenVersion = repo.getUserTokenVersion.bind(repo);
  const origGetUserAuthState = repo.getUserAuthState.bind(repo);
  const origGetUserById = repo.getUserById.bind(repo);
  const origGetCourses = repo.getCourses.bind(repo);
  const origGetCourseById = repo.getCourseById.bind(repo);
  const origGetEnrollmentsByCourseIds = repo.getEnrollmentsByCourseIds.bind(repo);
  const origGetUsersByIds = repo.getUsersByIds.bind(repo);
  const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner.bind(repo);
  const origGetLiveSessions = repo.getLiveSessions.bind(repo);
  const origGetLiveSessionById = repo.getLiveSessionById.bind(repo);
  const origCreateLiveSession = repo.createLiveSession.bind(repo);
  const origUpdateLiveSession = repo.updateLiveSession.bind(repo);
  const origCreateAuditLog = repo.createAuditLog.bind(repo);
  const origAnnCreate = CourseAnnouncementModel.create;
  const origAnnFind = CourseAnnouncementModel.find;

  repo.getUserTokenVersion = async (id) => users.get(id)?.tokenVersion ?? null;
  repo.getUserAuthState = async (id) => users.get(id) ?? null;
  repo.getUserById = async (id) => users.get(id) ?? null;
  repo.getCourses = async (filter) => {
    let list = [...courses];
    if (filter?.instructorId) {
      list = list.filter((c) => c.instructorId === filter.instructorId);
    }
    if (!filter?.includeUnpublished) {
      list = list.filter((c) => c.isPublished);
    }
    return list;
  };
  repo.getCourseById = async (id) =>
    courses.find((c) => c.id === id || c.slug === id) || null;
  repo.getEnrollmentsByCourseIds = async (courseIds) =>
    enrollments.filter((e) => courseIds.includes(e.courseId));
  repo.getUsersByIds = async (userIds) =>
    userIds
      .map((id) => users.get(id))
      .filter(Boolean)
      .map((u) => ({ id: u.id, fullName: u.fullName }));
  repo.getEnrollmentsByLearner = async (learnerId) =>
    enrollments.filter((e) => e.learnerId === learnerId);
  repo.getLiveSessions = async () => [...liveSessions];
  repo.getLiveSessionById = async (id) => liveSessions.find((s) => s.id === id) || null;
  repo.createLiveSession = async (session) => {
    liveSessions.push(session);
    return session;
  };
  repo.updateLiveSession = async (id, updates) => {
    const idx = liveSessions.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    liveSessions[idx] = { ...liveSessions[idx], ...updates };
    return liveSessions[idx];
  };
  repo.createAuditLog = async () => undefined;
  (CourseAnnouncementModel as any).create = async (doc: any) => {
    announcements.push(doc);
    return doc;
  };
  (CourseAnnouncementModel as any).find = (filter: any) => {
    const filtered = announcements.filter((a) => !filter?.courseId || a.courseId === filter.courseId);
    const chain: any = {
      sort: () => chain,
      limit: () => chain,
      lean: async () => filtered,
    };
    return chain;
  };

  const tokenOwner = signToken(users.get('inst-owner'));
  const tokenOther = signToken(users.get('inst-other'));
  const tokenLearner = signToken(users.get('learner-5'));
  const tokenLegacyTenantAdmin = signToken(users.get('legacy-inst-admin'));

  try {
    await test('GET /api/instructors/me/analytics scopes telemetry & roster to course owner without leaking email PII or other courses', async () => {
      const res = await request(app)
        .get('/api/instructors/me/analytics')
        .set('Authorization', `Bearer ${tokenOwner}`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.summary.totalCourses, 2);
      assert.strictEqual(res.body.summary.publishedCourses, 1);
      assert.strictEqual(res.body.summary.draftCourses, 1);
      assert.strictEqual(res.body.roster.length, 1);
      assert.strictEqual(res.body.roster[0].courseId, 'course-p5-owned');
      assert.strictEqual(res.body.roster[0].learnerName, 'Amina Bekele');
      assert.strictEqual((res.body.roster[0] as any).email, undefined);

      // IDOR check: Prof. Owner requesting Prof. Other's courseId must fail with 403
      const idorRes = await request(app)
        .get('/api/instructors/me/analytics?courseId=course-p5-other')
        .set('Authorization', `Bearer ${tokenOwner}`);
      assert.strictEqual(idorRes.status, 403);
    });

    await test('GET /api/instructors/me/analytics blocks LEARNER accounts cleanly', async () => {
      const res = await request(app)
        .get('/api/instructors/me/analytics')
        .set('Authorization', `Bearer ${tokenLearner}`);
      assert.strictEqual(res.status, 403);
    });

    await test('POST & PATCH /api/live-sessions enforce strict course.instructorId === req.user.id ownership', async () => {
      // Cross-instructor attempt must fail 403
      const idorCreate = await request(app)
        .post('/api/live-sessions')
        .set('Authorization', `Bearer ${tokenOther}`)
        .send({
          courseId: 'course-p5-owned',
          title: 'Unauthorized Hijack Session',
          scheduledStartTime: '2026-09-01T15:00:00.000Z',
          durationMinutes: 45,
        });
      assert.strictEqual(idorCreate.status, 403);

      // Course owner succeeds
      const createRes = await request(app)
        .post('/api/live-sessions')
        .set('Authorization', `Bearer ${tokenOwner}`)
        .send({
          courseId: 'course-p5-owned',
          title: 'Raft Leader Election Live Walkthrough',
          scheduledStartTime: '2026-09-01T15:00:00.000Z',
          durationMinutes: 60,
          status: 'SCHEDULED',
        });
      assert.strictEqual(createRes.status, 201);
      assert.strictEqual(createRes.body.session.courseId, 'course-p5-owned');
      assert.strictEqual(createRes.body.session.instructorId, 'inst-owner');

      // Non-owner cannot transition session state
      const idorPatch = await request(app)
        .patch(`/api/live-sessions/${createRes.body.session.id}`)
        .set('Authorization', `Bearer ${tokenOther}`)
        .send({ status: 'LIVE' });
      assert.strictEqual(idorPatch.status, 403);

      // Owner can start live session
      const patchRes = await request(app)
        .patch(`/api/live-sessions/${createRes.body.session.id}`)
        .set('Authorization', `Bearer ${tokenOwner}`)
        .send({ status: 'LIVE' });
      assert.strictEqual(patchRes.status, 200);
      assert.strictEqual(patchRes.body.session.status, 'LIVE');
    });

    await test('POST & GET /api/courses/:id/announcements enforce instructor ownership, canonical courseId slug resolution, and draft visibility', async () => {
      // Other instructor and legacy INSTITUTION_ADMIN blocked 403
      const otherPost = await request(app)
        .post('/api/courses/distributed-consensus-systems/announcements')
        .set('Authorization', `Bearer ${tokenOther}`)
        .send({ title: 'Spoofed Note', content: 'Should not succeed' });
      assert.strictEqual(otherPost.status, 403);

      const tenantAdminPost = await request(app)
        .post('/api/courses/compiler-optimization-lab/announcements')
        .set('Authorization', `Bearer ${tokenLegacyTenantAdmin}`)
        .send({ title: 'Legacy Override', content: 'Blocked in Phase 5' });
      assert.strictEqual(tenantAdminPost.status, 403);

      // Owner posts using slug -> stored under canonical course.id
      const okPost = await request(app)
        .post('/api/courses/distributed-consensus-systems/announcements')
        .set('Authorization', `Bearer ${tokenOwner}`)
        .send({ title: 'Welcome to Distributed Consensus', content: 'Review Module 1 slides before Friday Q&A.' });
      assert.strictEqual(okPost.status, 201);
      assert.strictEqual(okPost.body.announcement.courseId, 'course-p5-owned');

      // Retrieve via canonical ID or slug returns the stored announcement
      const getBySlug = await request(app).get('/api/courses/distributed-consensus-systems/announcements');
      assert.strictEqual(getBySlug.status, 200);
      assert.strictEqual(getBySlug.body.announcements.length, 1);

      // Draft course announcements hidden from guest visitors
      const guestDraftGet = await request(app).get('/api/courses/course-p5-draft/announcements');
      assert.strictEqual(guestDraftGet.status, 404);
    });

    await test('Instructor Studio Preview returns DRAFT curriculum via /learn without creating enrollment, progress, or certificates', async () => {
      const previewLearn = await request(app)
        .get('/api/courses/course-p5-draft/learn')
        .set('Authorization', `Bearer ${tokenOwner}`);
      assert.strictEqual(previewLearn.status, 200);
      assert.strictEqual(previewLearn.body.studioPreview, true);
      assert.strictEqual(previewLearn.body.enrollment, null);
      assert.strictEqual(previewLearn.body.course.id, 'course-p5-draft');

      // Author cannot self-enroll or record progress on own course
      const selfEnroll = await request(app)
        .post('/api/courses/course-p5-owned/enroll')
        .set('Authorization', `Bearer ${tokenOwner}`)
        .send({});
      assert.strictEqual(selfEnroll.status, 403);

      const selfProgress = await request(app)
        .patch('/api/courses/course-p5-owned/progress')
        .set('Authorization', `Bearer ${tokenOwner}`)
        .send({ lessonId: 'les-p5-1' });
      assert.strictEqual(selfProgress.status, 403);
    });
  } finally {
    repo.getUserTokenVersion = origGetUserTokenVersion;
    repo.getUserAuthState = origGetUserAuthState;
    repo.getUserById = origGetUserById;
    repo.getCourses = origGetCourses;
    repo.getCourseById = origGetCourseById;
    repo.getEnrollmentsByCourseIds = origGetEnrollmentsByCourseIds;
    repo.getUsersByIds = origGetUsersByIds;
    repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
    repo.getLiveSessions = origGetLiveSessions;
    repo.getLiveSessionById = origGetLiveSessionById;
    repo.createLiveSession = origCreateLiveSession;
    repo.updateLiveSession = origUpdateLiveSession;
    repo.createAuditLog = origCreateAuditLog;
    (CourseAnnouncementModel as any).create = origAnnCreate;
    (CourseAnnouncementModel as any).find = origAnnFind;
  }

  console.log('\n----------------------------------------------------------------');
  console.log(`📊 PHASE 5 VERIFICATION RESULT: ${passed} OF ${total} TESTS PASSED`);
  console.log('----------------------------------------------------------------\n');
}

runPhase5Suite()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('[Phase 5 Test Fatal]', err);
    process.exit(1);
  });
