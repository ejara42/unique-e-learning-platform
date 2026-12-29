process.env.NODE_ENV = 'test';
import assert from 'assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/server';
import { config, resolveMarketplaceRequireCourseReview } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { CategoryModel, CategorySchema, CourseModel, CourseSchema } from '../src/models';
import { createCourseSchema, updateCourseSchema } from '../src/validation/schemas';
import {
  getCurrencyMinorUnit,
  isValidIso4217Currency,
  normalizeLegacyCoursePricing,
  resolveCoursePricing,
} from '../src/types';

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

async function runStage1Suite() {
  console.log('\n================================================================');
  console.log('🏗️  EDUSPHERE PHASE 3 STAGE 1: SCHEMA, TYPES & CONFIG TESTS');
  console.log('================================================================\n');

  await test('CategorySchema & CategoryModel validate required fields, unique slug, and integer displayOrder', async () => {
    const slugIndex = CategorySchema.path('slug');
    assert.strictEqual((slugIndex as any).options.unique, true, 'Category slug must be unique');

    const validCat = new CategoryModel({
      id: 'cat-cs',
      name: 'Computer Science',
      slug: 'computer-science',
      description: 'Systems, AI, and algorithms',
      icon: 'Cpu',
      displayOrder: 1,
      isActive: true,
    });
    await validCat.validate();
    assert.strictEqual(validCat.slug, 'computer-science');
    assert.strictEqual(validCat.isActive, true);

    const badSlugCat = new CategoryModel({
      id: 'cat-bad',
      name: 'Invalid Slug',
      slug: 'Invalid Slug!',
      displayOrder: 0,
    });
    let slugErr: any = null;
    try {
      await badSlugCat.validate();
    } catch (e) {
      slugErr = e;
    }
    assert(slugErr, 'Invalid category slug must fail validation');

    const fractionalOrderCat = new CategoryModel({
      id: 'cat-frac',
      name: 'Fractional Order',
      slug: 'fractional-order',
      displayOrder: 1.5,
    });
    let orderErr: any = null;
    try {
      await fractionalOrderCat.validate();
    } catch (e) {
      orderErr = e;
    }
    assert(orderErr, 'Non-integer displayOrder must fail validation');
  });

  await test('New CourseModel documents default to DRAFT, unpublished, PUBLIC, not quarantined, and 0 USD', async () => {
    const course = new CourseModel({
      id: 'course-new-defaults',
      title: 'Distributed Systems Architecture',
      slug: 'distributed-systems-architecture',
      category: 'Computer Science',
      instructorId: 'inst-1',
      instructorName: 'Dr. Dawit',
    });
    await course.validate();

    assert.strictEqual(course.approvalStatus, 'DRAFT');
    assert.strictEqual(course.isPublished, false);
    assert.strictEqual(course.visibility, 'PUBLIC');
    assert.strictEqual(course.quarantined, false);
    assert.strictEqual(course.priceMinor, 0);
    assert.strictEqual(course.currency, 'USD');
    assert.strictEqual(course.currencyMinorUnit, 2);
    assert.strictEqual(course.price, 0);
  });

  await test('ISO 4217 currency precision and integer minor-unit validation handle 0, 2, and 3 decimals without silent rounding', async () => {
    assert.strictEqual(isValidIso4217Currency('USD'), true);
    assert.strictEqual(isValidIso4217Currency('ETB'), true);
    assert.strictEqual(isValidIso4217Currency('JPY'), true);
    assert.strictEqual(isValidIso4217Currency('KWD'), true);
    assert.strictEqual(isValidIso4217Currency('usd'), false);
    assert.strictEqual(isValidIso4217Currency('XXX'), false);
    assert.strictEqual(isValidIso4217Currency('ZZZ'), false);

    assert.strictEqual(getCurrencyMinorUnit('USD'), 2);
    assert.strictEqual(getCurrencyMinorUnit('ETB'), 2);
    assert.strictEqual(getCurrencyMinorUnit('JPY'), 0);
    assert.strictEqual(getCurrencyMinorUnit('KWD'), 3);

    const jpyCourse = new CourseModel({
      id: 'course-jpy',
      title: 'Japanese Language Mastery',
      slug: 'japanese-language-mastery',
      category: 'Languages',
      instructorId: 'inst-1',
      instructorName: 'Sensei Ken',
      priceMinor: 4500,
      currency: 'JPY',
    });
    await jpyCourse.validate();
    assert.strictEqual(jpyCourse.currencyMinorUnit, 0);
    assert.strictEqual(jpyCourse.priceMinor, 4500);
    assert.strictEqual(jpyCourse.price, 4500);

    const kwdCourse = new CourseModel({
      id: 'course-kwd',
      title: 'Petroleum Engineering Economics',
      slug: 'petroleum-engineering-economics',
      category: 'Engineering',
      instructorId: 'inst-1',
      instructorName: 'Dr. Omar',
      priceMinor: 1250,
      currency: 'KWD',
    });
    await kwdCourse.validate();
    assert.strictEqual(kwdCourse.currencyMinorUnit, 3);
    assert.strictEqual(kwdCourse.price, 1.25);

    const fractionalMinor = new CourseModel({
      id: 'course-frac-minor',
      title: 'Bad Minor Units',
      slug: 'bad-minor-units',
      category: 'Engineering',
      instructorId: 'inst-1',
      instructorName: 'Dr. Test',
      priceMinor: 19.99,
      currency: 'USD',
    });
    let fracErr: any = null;
    try {
      await fractionalMinor.validate();
    } catch (e) {
      fracErr = e;
    }
    assert(fracErr, 'Fractional priceMinor must fail validation instead of rounding');

    const mismatchPrecision = new CourseModel({
      id: 'course-bad-prec',
      title: 'Mismatch Precision',
      slug: 'mismatch-precision',
      category: 'Engineering',
      instructorId: 'inst-1',
      instructorName: 'Dr. Test',
      priceMinor: 1000,
      currency: 'JPY',
      currencyMinorUnit: 2,
    });
    let precErr: any = null;
    try {
      await mismatchPrecision.validate();
    } catch (e) {
      precErr = e;
    }
    assert(precErr, 'Mismatched currencyMinorUnit must fail validation');
  });

  await test('Transitional price compatibility syncs cleanly and surfaces precision ambiguity on legacy data', () => {
    const legacyIntConvert = resolveCoursePricing({ price: 49.99 });
    assert.deepStrictEqual(legacyIntConvert, {
      priceMinor: 4999,
      currency: 'USD',
      currencyMinorUnit: 2,
      price: 49.99,
    });

    const jpyLegacyRead = normalizeLegacyCoursePricing({ price: 2500, currency: 'JPY' });
    assert.strictEqual(jpyLegacyRead.priceMinor, 2500);
    assert.strictEqual(jpyLegacyRead.currencyMinorUnit, 0);
    assert.strictEqual(jpyLegacyRead.precisionAmbiguity, false);

    const ambiguousLegacy = normalizeLegacyCoursePricing({ price: 19.994, currency: 'USD' });
    assert.strictEqual(ambiguousLegacy.precisionAmbiguity, true);
    assert.strictEqual(ambiguousLegacy.priceMinor, null, 'Ambiguous legacy float must NOT be silently rounded');
    assert(ambiguousLegacy.ambiguityReason?.includes('exceeds 2 decimal places'));
  });

  await test('Stored CourseModel compatibility retains legacy visibility/approval values while supporting new canonical enums', async () => {
    assert(CourseSchema.path('legacySlugs'), 'CourseSchema must include legacySlugs');

    const legacyStored = new CourseModel({
      id: 'course-legacy-doc',
      title: 'Legacy Institutional Course',
      slug: 'legacy-inst-course',
      category: 'Computer Science',
      instructorId: 'inst-1',
      instructorName: 'Prof. A',
      visibility: 'INSTITUTION_RESTRICTED',
      approvalStatus: 'UNDER_PRINCIPAL_REVIEW',
      isPublished: false,
      price: 25,
    });
    await legacyStored.validate();
    assert.strictEqual(legacyStored.priceMinor, 2500);

    for (const status of ['DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'SUSPENDED'] as const) {
      const canonical = new CourseModel({
        id: `course-${status}`,
        title: `Canonical ${status}`,
        slug: `canonical-${status.toLowerCase()}`,
        category: 'Business',
        instructorId: 'inst-1',
        instructorName: 'Prof. B',
        visibility: status === 'PUBLISHED' ? 'PUBLIC' : 'UNLISTED',
        approvalStatus: status,
      });
      await canonical.validate();
    }
  });

  await test('createCourseSchema & updateCourseSchema reject client-supplied moderation, privileged, legacy, and invalid pricing fields', () => {
    const validCreate = createCourseSchema.safeParse({
      title: 'Modern Database Internals',
      subtitle: 'Storage engines, B-Trees, and WAL recovery',
      category: 'Computer Science',
      categorySlug: 'computer-science',
      language: 'en',
      visibility: 'UNLISTED',
      priceMinor: 2999,
      currency: 'ETB',
      currencyMinorUnit: 2,
      requirements: ['Basic SQL'],
      targetAudience: ['Backend engineers'],
    });
    assert.strictEqual(validCreate.success, true, JSON.stringify(validCreate));

    const blockedFields = [
      { approvalStatus: 'PUBLISHED' },
      { approvalStatus: 'APPROVED' },
      { isPublished: true },
      { quarantined: true },
      { quarantineReason: 'override' },
      { approvedBy: 'admin-1' },
      { visibility: 'INSTITUTION_RESTRICTED' },
      { legacySlugs: ['hijack'] },
    ];
    for (const extra of blockedFields) {
      const createAttempt = createCourseSchema.safeParse({
        title: 'Valid Course Title',
        category: 'Engineering',
        ...extra,
      });
      assert.strictEqual(createAttempt.success, false, `createCourseSchema must reject ${JSON.stringify(extra)}`);

      const updateAttempt = updateCourseSchema.safeParse({
        title: 'Updated Course Title',
        ...extra,
      });
      assert.strictEqual(updateAttempt.success, false, `updateCourseSchema must reject ${JSON.stringify(extra)}`);
    }

    // Invalid pricing / currencies / conflicting amounts
    assert.strictEqual(
      createCourseSchema.safeParse({ title: 'Course One', category: 'Tech', priceMinor: 19.99 }).success,
      false
    );
    assert.strictEqual(
      createCourseSchema.safeParse({ title: 'Course Two', category: 'Tech', priceMinor: -100 }).success,
      false
    );
    assert.strictEqual(
      createCourseSchema.safeParse({ title: 'Course Three', category: 'Tech', currency: 'usd' }).success,
      false
    );
    assert.strictEqual(
      createCourseSchema.safeParse({ title: 'Course Four', category: 'Tech', currency: 'XXX' }).success,
      false
    );
    assert.strictEqual(
      createCourseSchema.safeParse({
        title: 'Course Five',
        category: 'Tech',
        currency: 'JPY',
        price: 10.5,
      }).success,
      false
    );
    assert.strictEqual(
      createCourseSchema.safeParse({
        title: 'Course Six',
        category: 'Tech',
        currency: 'USD',
        price: 10,
        priceMinor: 2000,
      }).success,
      false
    );
  });

  await test('MARKETPLACE_REQUIRE_COURSE_REVIEW defaults strictly to true unless explicitly false', () => {
    assert.strictEqual(config.marketplaceRequireCourseReview, true);
    assert.strictEqual(resolveMarketplaceRequireCourseReview(undefined), true);
    assert.strictEqual(resolveMarketplaceRequireCourseReview(''), true);
    assert.strictEqual(resolveMarketplaceRequireCourseReview('true'), true);
    assert.strictEqual(resolveMarketplaceRequireCourseReview('TRUE'), true);
    assert.strictEqual(resolveMarketplaceRequireCourseReview('invalid'), true);
    assert.strictEqual(resolveMarketplaceRequireCourseReview('false'), false);
    assert.strictEqual(resolveMarketplaceRequireCourseReview(' FALSE '), false);
  });

  await test('Real POST/PUT/GET /api/courses route handlers enforce DRAFT defaults, block moderation bypass, sync pricing, and read legacy courses', async () => {
    const storedCourses = new Map<string, any>();
    const instructorUser = {
      id: 'inst-stage1-route',
      email: 'inst-stage1@edusphere.test',
      fullName: 'Stage One Instructor',
      globalRole: 'STANDARD_USER' as const,
      activeRole: 'INSTRUCTOR' as const,
      authorizedRoles: ['INSTRUCTOR', 'LEARNER'] as any,
      accountStatus: 'ACTIVE' as const,
      tokenVersion: 0,
    };

    const instructorToken = jwt.sign(instructorUser, config.jwtSecret, { expiresIn: '1h' });

    const origGetTv = repo.getUserTokenVersion.bind(repo);
    const origGetAuth = repo.getUserAuthState.bind(repo);
    const origCreateCourse = repo.createCourse.bind(repo);
    const origGetCourseById = repo.getCourseById.bind(repo);
    const origUpdateCourse = repo.updateCourse.bind(repo);
    const origGetEnrollments = repo.getEnrollmentsByLearner.bind(repo);
    const origGetAssessment = repo.getAssessmentByCourseId.bind(repo);

    repo.getUserTokenVersion = async (id: string) => (id === instructorUser.id ? 0 : null);
    repo.getUserAuthState = async (id: string) =>
      id === instructorUser.id ? { ...instructorUser, institutionId: null } : null;
    repo.createCourse = async (courseData: any) => {
      storedCourses.set(courseData.id, courseData);
      return courseData;
    };
    repo.getCourseById = async (id: string) => storedCourses.get(id) || null;
    repo.updateCourse = async (id: string, updates: any) => {
      const existing = storedCourses.get(id);
      if (!existing) return null;
      const merged = { ...existing, ...updates };
      storedCourses.set(id, merged);
      return merged;
    };
    repo.getEnrollmentsByLearner = async () => [];
    repo.getAssessmentByCourseId = async () => null;

    try {
      // 1. Default POST /api/courses MUST start as DRAFT & unpublished, synced with pricing
      const createRes = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({
          title: 'Distributed Consensus Protocols',
          description: 'Raft, Paxos, and replication invariants.',
          category: 'Computer Science',
          categorySlug: 'computer-science',
          level: 'University Undergraduate',
          priceMinor: 2500,
          currency: 'ETB',
          currencyMinorUnit: 2,
        });
      assert.strictEqual(createRes.status, 201, JSON.stringify(createRes.body));
      const createdId = createRes.body.course.id;
      const persisted = storedCourses.get(createdId);
      assert(persisted, 'Created course must be persisted to repository');
      assert.strictEqual(persisted.approvalStatus, 'DRAFT');
      assert.strictEqual(persisted.isPublished, false);
      assert.strictEqual(persisted.visibility, 'PUBLIC');
      assert.strictEqual(persisted.quarantined, false);
      assert.strictEqual(persisted.priceMinor, 2500);
      assert.strictEqual(persisted.price, 25);
      assert.strictEqual(persisted.currency, 'ETB');
      assert.strictEqual(persisted.currencyMinorUnit, 2);

      // 2. Reject attempts to create APPROVED, PUBLISHED, or privileged moderation fields
      for (const badPayload of [
        { approvalStatus: 'APPROVED' },
        { approvalStatus: 'PUBLISHED' },
        { isPublished: true },
        { quarantined: true },
        { quarantineReason: 'bypass' },
        { visibility: 'INSTITUTION_RESTRICTED' },
      ]) {
        const res = await request(app)
          .post('/api/courses')
          .set('Authorization', `Bearer ${instructorToken}`)
          .send({
            title: 'Bypass Attempt Course',
            category: 'Engineering',
            ...badPayload,
          });
        assert.strictEqual(
          res.status,
          400,
          `POST /api/courses must reject ${JSON.stringify(badPayload)} with 400, got ${res.status}`
        );
      }

      // 3. Reject fractional minor units and mismatched currency precision via POST & PUT
      const fracPost = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({ title: 'Bad Price Minor', category: 'Finance', priceMinor: 19.99, currency: 'USD' });
      assert.strictEqual(fracPost.status, 400);

      const mismatchPost = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({ title: 'Bad JPY Precision', category: 'Finance', priceMinor: 1000, currency: 'JPY', currencyMinorUnit: 2 });
      assert.strictEqual(mismatchPost.status, 400);

      // 4. Reject privileged fields on PUT /api/courses/:id
      for (const badUpdate of [
        { approvalStatus: 'PUBLISHED' },
        { approvalStatus: 'APPROVED' },
        { isPublished: true },
        { quarantined: true },
        { approvedBy: instructorUser.id },
        { visibility: 'INSTITUTION_RESTRICTED' },
      ]) {
        const res = await request(app)
          .put(`/api/courses/${createdId}`)
          .set('Authorization', `Bearer ${instructorToken}`)
          .send(badUpdate);
        assert.strictEqual(res.status, 400, `PUT /api/courses/:id must reject ${JSON.stringify(badUpdate)}`);
      }

      // 5. Partial pricing updates sync deterministically; invalid 0-decimal partial price rejected
      const priceUpdate = await request(app)
        .put(`/api/courses/${createdId}`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({ price: 39.5 });
      assert.strictEqual(priceUpdate.status, 200, JSON.stringify(priceUpdate.body));
      assert.strictEqual(storedCourses.get(createdId).priceMinor, 3950);
      assert.strictEqual(storedCourses.get(createdId).price, 39.5);
      assert.strictEqual(storedCourses.get(createdId).currency, 'ETB');

      const jpyCreate = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({ title: 'Tokyo Embedded Systems', category: 'Engineering', priceMinor: 4000, currency: 'JPY' });
      assert.strictEqual(jpyCreate.status, 201);
      const jpyId = jpyCreate.body.course.id;
      assert.strictEqual(storedCourses.get(jpyId).currencyMinorUnit, 0);
      assert.strictEqual(storedCourses.get(jpyId).price, 4000);

      const jpyBadPartialPrice = await request(app)
        .put(`/api/courses/${jpyId}`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({ price: 10.5 });
      assert.strictEqual(jpyBadPartialPrice.status, 400, 'Decimal update on 0-decimal JPY course must return 400');

      // 6. Legacy stored course documents remain readable via GET /api/courses/:id
      storedCourses.set('course-legacy-read', {
        id: 'course-legacy-read',
        title: 'Legacy Accredited Architecture',
        slug: 'legacy-accredited-architecture',
        category: 'Engineering',
        level: 'University Undergraduate',
        instructorId: instructorUser.id,
        instructorName: instructorUser.fullName,
        tenantId: 'tenant-legacy-1',
        visibility: 'PUBLIC',
        approvalStatus: 'APPROVED',
        isPublished: true,
        price: 49.99,
        modules: [],
        createdAt: new Date().toISOString(),
      });
      const legacyGet = await request(app).get('/api/courses/course-legacy-read');
      assert.strictEqual(legacyGet.status, 200, JSON.stringify(legacyGet.body));
      assert.strictEqual(legacyGet.body.course.approvalStatus, 'APPROVED');
      assert.strictEqual(legacyGet.body.course.price, 49.99);
    } finally {
      repo.getUserTokenVersion = origGetTv;
      repo.getUserAuthState = origGetAuth;
      repo.createCourse = origCreateCourse;
      repo.getCourseById = origGetCourseById;
      repo.updateCourse = origUpdateCourse;
      repo.getEnrollmentsByLearner = origGetEnrollments;
      repo.getAssessmentByCourseId = origGetAssessment;
    }
  });

  console.log(`\n📊 PHASE 3 STAGE 1 TEST RESULTS: ${passed} OF ${total} TESTS PASSED (100%)\n`);
  process.exit(passed === total ? 0 : 1);
}

runStage1Suite().catch((err) => {
  console.error('Fatal Phase 3 Stage 1 failure:', err);
  process.exit(1);
});
