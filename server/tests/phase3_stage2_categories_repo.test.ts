process.env.NODE_ENV = 'test';
import assert from 'assert';
import request from 'supertest';
import { app } from '../src/server';
import { repo } from '../src/data/dbRepository';
import { cacheService } from '../src/cache/cacheService';
import { CategoryModel, CourseModel, CourseSchema } from '../src/models';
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

async function runStage2Suite() {
  console.log('\n================================================================');
  console.log('📚 EDUSPHERE PHASE 3 STAGE 2: CATEGORIES & REPOSITORY SUITE');
  console.log('================================================================\n');

  const origConnected = connectionState.isConnected;
  const origIsMongoActive = repo.isMongoActive.bind(repo);
  const origCatFind = (CategoryModel as any).find;
  const origCatFindOne = (CategoryModel as any).findOne;
  const origCatCreate = (CategoryModel as any).create;
  const origCatUpdate = (CategoryModel as any).findOneAndUpdate;
  const origCourseAgg = (CourseModel as any).aggregate;
  const origCourseFind = (CourseModel as any).find;
  const origCourseFindOne = (CourseModel as any).findOne;
  const origCourseCreate = (CourseModel as any).create;
  const origCourseUpdate = (CourseModel as any).findOneAndUpdate;
  const origGetTv = repo.getUserTokenVersion.bind(repo);
  const origGetAuth = repo.getUserAuthState.bind(repo);
  const origGetEnrollments = repo.getEnrollmentsByLearner.bind(repo);
  const origGetAssessment = repo.getAssessmentByCourseId.bind(repo);
  const origGetCourses = repo.getCourses.bind(repo);

  const categoriesStore = new Map<string, any>([
    [
      'cat-cs',
      {
        id: 'cat-cs',
        name: 'Computer Science',
        slug: 'computer-science',
        description: 'Systems and software engineering',
        icon: 'Cpu',
        displayOrder: 1,
        isActive: true,
      },
    ],
    [
      'cat-bus',
      {
        id: 'cat-bus',
        name: 'Business & Management',
        slug: 'business-management',
        description: 'Finance and leadership',
        icon: 'Briefcase',
        displayOrder: 2,
        isActive: true,
      },
    ],
    [
      'cat-inactive',
      {
        id: 'cat-inactive',
        name: 'Archived Track',
        slug: 'archived-track',
        description: 'Hidden inactive category',
        icon: 'Archive',
        displayOrder: 99,
        isActive: false,
      },
    ],
  ]);

  const coursesStore = new Map<string, any>([
    [
      'c-pub-cs',
      {
        id: 'c-pub-cs',
        title: 'Operating Systems Engineering',
        slug: 'operating-systems-engineering',
        legacySlugs: ['os-legacy-101'],
        category: 'Computer Science',
        categorySlug: 'computer-science',
        level: 'University Undergraduate',
        instructorId: 'inst-1',
        instructorName: 'Prof. Ada',
        tenantId: null,
        visibility: 'PUBLIC',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: false,
        price: 49.99,
        priceMinor: 4999,
        currency: 'USD',
        currencyMinorUnit: 2,
        modules: [],
      },
    ],
    [
      'c-legacy-slug-fallback',
      {
        id: 'c-legacy-slug-fallback',
        title: 'Algorithms Without CategorySlug',
        slug: 'algorithms-without-categoryslug',
        legacySlugs: ['algo-v1'],
        category: 'Computer Science',
        level: 'University Undergraduate',
        instructorId: 'inst-1',
        instructorName: 'Prof. Ada',
        tenantId: null,
        visibility: 'PUBLIC',
        approvalStatus: 'APPROVED',
        isPublished: true,
        quarantined: false,
        price: 19.99,
        modules: [],
      },
    ],
    [
      'c-draft-excluded',
      {
        id: 'c-draft-excluded',
        title: 'Unpublished Draft CS',
        slug: 'unpublished-draft-cs',
        category: 'Computer Science',
        categorySlug: 'computer-science',
        visibility: 'PUBLIC',
        approvalStatus: 'DRAFT',
        isPublished: false,
        quarantined: false,
        price: 0,
        modules: [],
      },
    ],
    [
      'c-quarantined-excluded',
      {
        id: 'c-quarantined-excluded',
        title: 'Quarantined CS Course',
        slug: 'quarantined-cs-course',
        category: 'Computer Science',
        categorySlug: 'computer-science',
        visibility: 'PUBLIC',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: true,
        price: 0,
        modules: [],
      },
    ],
    [
      'c-rejected-excluded',
      {
        id: 'c-rejected-excluded',
        title: 'Rejected CS Course',
        slug: 'rejected-cs-course',
        category: 'Computer Science',
        categorySlug: 'computer-science',
        visibility: 'PUBLIC',
        approvalStatus: 'REJECTED',
        isPublished: true,
        quarantined: false,
        price: 0,
        modules: [],
      },
    ],
    [
      'c-suspended-excluded',
      {
        id: 'c-suspended-excluded',
        title: 'Suspended Business Course',
        slug: 'suspended-business-course',
        category: 'Business & Management',
        categorySlug: 'business-management',
        visibility: 'PUBLIC',
        approvalStatus: 'SUSPENDED',
        isPublished: true,
        quarantined: false,
        price: 0,
        modules: [],
      },
    ],
    [
      'c-unlisted-excluded',
      {
        id: 'c-unlisted-excluded',
        title: 'Unlisted Direct-Link Course',
        slug: 'unlisted-direct-link-course',
        legacySlugs: ['unlisted-old'],
        category: 'Business & Management',
        categorySlug: 'business-management',
        instructorId: 'inst-2',
        instructorName: 'Prof. Ben',
        visibility: 'UNLISTED',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        quarantined: false,
        price: 29,
        priceMinor: 2900,
        currency: 'USD',
        currencyMinorUnit: 2,
        modules: [],
      },
    ],
    [
      'c-tenant-a-restricted',
      {
        id: 'c-tenant-a-restricted',
        title: 'Tenant A Internal Course',
        slug: 'shared-internal-slug',
        category: 'Business & Management',
        categorySlug: 'business-management',
        instructorId: 'inst-a',
        instructorName: 'Prof. Alpha',
        tenantId: 'tenant-a',
        visibility: 'INSTITUTION_RESTRICTED',
        approvalStatus: 'APPROVED',
        isPublished: true,
        quarantined: false,
        price: 0,
        modules: [],
      },
    ],
    [
      'c-tenant-b-restricted',
      {
        id: 'c-tenant-b-restricted',
        title: 'Tenant B Internal Course',
        slug: 'shared-internal-slug',
        category: 'Business & Management',
        categorySlug: 'business-management',
        instructorId: 'inst-b',
        instructorName: 'Prof. Beta',
        tenantId: 'tenant-b',
        visibility: 'INSTITUTION_RESTRICTED',
        approvalStatus: 'APPROVED',
        isPublished: true,
        quarantined: false,
        price: 0,
        modules: [],
      },
    ],
  ]);

  try {
    connectionState.isConnected = true;
    repo.isMongoActive = () => true;

    (CategoryModel as any).find = (query: any) => ({
      sort: () => ({
        lean: async () =>
          Array.from(categoriesStore.values())
            .filter((c) => (query?.isActive !== undefined ? c.isActive === query.isActive : true))
            .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name)),
      }),
    });

    (CategoryModel as any).findOne = (query: any) => ({
      lean: async () => {
        const terms = (query?.$or || []).flatMap((clause: any) => Object.values(clause));
        return Array.from(categoriesStore.values()).find((c) => terms.includes(c.id) || terms.includes(c.slug)) || null;
      },
    });

    (CategoryModel as any).create = async (doc: any) => {
      if (Array.from(categoriesStore.values()).some((c) => c.slug === doc.slug)) {
        const err: any = new Error('E11000 duplicate category slug');
        err.code = 11000;
        throw err;
      }
      categoriesStore.set(doc.id, doc);
      return doc;
    };

    (CategoryModel as any).findOneAndUpdate = (query: any, updateOp: any) => ({
      lean: async () => {
        const terms = (query?.$or || []).flatMap((clause: any) => Object.values(clause));
        const existing = Array.from(categoriesStore.values()).find((c) => terms.includes(c.id) || terms.includes(c.slug));
        if (!existing) return null;
        const next = { ...existing, ...(updateOp?.$set || {}) };
        categoriesStore.set(existing.id, next);
        return next;
      },
    });

    (CourseModel as any).aggregate = async (pipeline: any[]) => {
      const match = pipeline[0]?.$match || {};
      const blockedStatuses = new Set(match.approvalStatus?.$nin || []);
      const grouped = new Map<string, { _id: { slug: string; category: string }; count: number }>();

      for (const c of coursesStore.values()) {
        if (match.isPublished !== undefined && c.isPublished !== match.isPublished) continue;
        if (match.visibility && c.visibility !== match.visibility) continue;
        if (match.quarantined?.$ne === true && c.quarantined === true) continue;
        if (c.approvalStatus && blockedStatuses.has(c.approvalStatus)) continue;
        const slug = String(c.categorySlug || '').toLowerCase();
        const cat = String(c.category || '').toLowerCase();
        const key = `${slug}::${cat}`;
        const prev = grouped.get(key) || { _id: { slug, category: cat }, count: 0 };
        prev.count += 1;
        grouped.set(key, prev);
      }
      return Array.from(grouped.values());
    };

    (CourseModel as any).find = (query: any) => {
      const rows = Array.from(coursesStore.values()).filter((c) => {
        const orList = query?.$or || [];
        if (orList.length > 0 && (orList[0].id || orList[0].slug || orList[0].legacySlugs)) {
          return orList.some((clause: any) => {
            if (clause.id && c.id === clause.id) return true;
            if (clause.slug && c.slug === clause.slug) return true;
            if (clause.legacySlugs && Array.isArray(c.legacySlugs) && c.legacySlugs.includes(clause.legacySlugs)) {
              return true;
            }
            return false;
          });
        }
        return true;
      });
      return {
        select: () => ({ lean: async () => [] }),
        limit: () => ({ lean: async () => rows }),
        lean: async () => rows,
      };
    };

    (CourseModel as any).findOne = (query: any) => ({
      select: () => ({
        lean: async () => {
          const orList = query?.$or || [];
          const excludeId = query?.id?.$ne;
          const match = Array.from(coursesStore.values()).find((c) => {
            if (excludeId && c.id === excludeId) return false;
            return orList.some((clause: any) => {
              if (clause.slug && c.slug === clause.slug) return true;
              if (clause.legacySlugs && Array.isArray(c.legacySlugs) && c.legacySlugs.includes(clause.legacySlugs)) {
                return true;
              }
              return false;
            });
          });
          return match ? { id: match.id } : null;
        },
      }),
    });

    (CourseModel as any).create = async (doc: any) => {
      coursesStore.set(doc.id, doc);
      return doc;
    };

    (CourseModel as any).findOneAndUpdate = (query: any, updateOp: any) => ({
      lean: async () => {
        const existing = Array.from(coursesStore.values()).find((c) => c.id === query.id);
        if (!existing) return null;
        const next = { ...existing, ...(updateOp?.$set || {}) };
        if (updateOp?.$addToSet?.legacySlugs) {
          const ls = Array.isArray(existing.legacySlugs) ? [...existing.legacySlugs] : [];
          if (!ls.includes(updateOp.$addToSet.legacySlugs)) ls.push(updateOp.$addToSet.legacySlugs);
          next.legacySlugs = ls;
        }
        coursesStore.set(existing.id, next);
        return next;
      },
    });

    repo.getEnrollmentsByLearner = async () => [];
    repo.getAssessmentByCourseId = async () => null;

    await test('No global unique slug index is forced on CourseSchema before Phase 11 deduplication', () => {
      const slugPath: any = CourseSchema.path('slug');
      assert.notStrictEqual(slugPath?.options?.unique, true, 'CourseSchema.slug must NOT be globally unique in Stage 2');
    });

    await test('Category repository enforces trusted admin creation, lookup by ID/slug, and metadata update', async () => {
      let denied = false;
      try {
        await repo.createCategory({ name: 'Unauthorized Cat' }, { globalRole: 'STANDARD_USER', activeRole: 'LEARNER' });
      } catch {
        denied = true;
      }
      assert.strictEqual(denied, true, 'Non-superadmin actorContext must be rejected');

      const created = await repo.createCategory(
        { id: 'cat-data', name: 'Data Science', description: 'ML and analytics', displayOrder: 3 },
        { globalRole: 'PLATFORM_SUPERADMIN', activeRole: 'ADMIN' }
      );
      assert.strictEqual(created.slug, 'data-science');

      const byId = await repo.getCategoryByIdOrSlug('cat-data');
      const bySlug = await repo.getCategoryByIdOrSlug('data-science');
      assert.strictEqual(byId?.name, 'Data Science');
      assert.strictEqual(bySlug?.id, 'cat-data');

      const updated = await repo.updateCategory(
        'data-science',
        { description: 'Updated ML curriculum', isActive: false },
        { globalRole: 'PLATFORM_SUPERADMIN', activeRole: 'ADMIN' }
      );
      assert.strictEqual(updated?.isActive, false);

      const activeOnly = await repo.getCategories();
      assert(!activeOnly.some((c) => c.id === 'cat-data' || c.id === 'cat-inactive'));
    });

    await test('GET /api/categories returns active categories and excludes unpublished, quarantined, rejected, suspended, institutional, and unlisted courses', async () => {
      await cacheService.invalidateByTag('categories:public');
      const res = await request(app).get('/api/categories');
      assert.strictEqual(res.status, 200, JSON.stringify(res.body));
      assert.strictEqual(res.body.total, 2);

      const cs = res.body.categories.find((c: any) => c.slug === 'computer-science');
      const bus = res.body.categories.find((c: any) => c.slug === 'business-management');
      assert(cs && bus);
      assert.strictEqual(cs.courseCount, 2, 'Only c-pub-cs + c-legacy-slug-fallback should be counted');
      assert.strictEqual(bus.courseCount, 0, 'Suspended, Unlisted, and Restricted courses must be excluded');
      assert(!res.body.categories.some((c: any) => c.slug === 'archived-track'));

      // Extra unexpected query param rejected by strict emptyQuerySchema
      const badQuery = await request(app).get('/api/categories?tenantId=tenant-a');
      assert.strictEqual(badQuery.status, 400);
    });

    await test('Course lookup supports ID, current slug, and legacySlugs, and avoids cross-tenant ambiguity', async () => {
      const byId = await repo.getCourseById('c-pub-cs');
      const bySlug = await repo.getCourseById('operating-systems-engineering');
      const byLegacy = await repo.getCourseById('os-legacy-101');
      assert.strictEqual(byId?.id, 'c-pub-cs');
      assert.strictEqual(bySlug?.id, 'c-pub-cs');
      assert.strictEqual(byLegacy?.id, 'c-pub-cs');

      // Direct HTTP access via legacy slug works for published PUBLIC & UNLISTED, while quarantined stays 404
      const legacyHttp = await request(app).get('/api/courses/os-legacy-101');
      assert.strictEqual(legacyHttp.status, 200);
      assert.strictEqual(legacyHttp.body.course.id, 'c-pub-cs');

      const unlistedHttp = await request(app).get('/api/courses/unlisted-old');
      assert.strictEqual(unlistedHttp.status, 200);
      assert.strictEqual(unlistedHttp.body.course.id, 'c-unlisted-excluded');

      const quarantinedHttp = await request(app).get('/api/courses/quarantined-cs-course');
      assert.strictEqual(quarantinedHttp.status, 404);

      // Cross-tenant shared slug resolves deterministically to caller's own tenant without leaking sibling tenant
      const tenantAResolved = await repo.getCourseById('shared-internal-slug', 'tenant-a');
      const tenantBResolved = await repo.getCourseById('shared-internal-slug', 'tenant-b');
      assert.strictEqual(tenantAResolved?.id, 'c-tenant-a-restricted');
      assert.strictEqual(tenantBResolved?.id, 'c-tenant-b-restricted');
    });

    await test('Collision-safe slug generation avoids collisions across slug & legacySlugs, and updates rotate legacySlugs', async () => {
      const slug1 = await repo.generateUniqueCourseSlug('Operating Systems Engineering');
      assert.strictEqual(slug1, 'operating-systems-engineering-2');

      const slugFromLegacy = await repo.generateUniqueCourseSlug('os-legacy-101');
      assert.strictEqual(slugFromLegacy, 'os-legacy-101-2');

      const rotated = await repo.updateCourse('c-pub-cs', { slug: 'operating-systems-v2' });
      assert.strictEqual(rotated?.slug, 'operating-systems-v2');
      assert(rotated?.legacySlugs?.includes('operating-systems-engineering'));

      // Legacy slug and prior current slug BOTH still resolve cleanly
      const viaOldCurrent = await repo.getCourseById('operating-systems-engineering');
      assert.strictEqual(viaOldCurrent?.id, 'c-pub-cs');
    });

    await test('Repository create/update preserve legacy pricing without rounding and keep pricing updates consistent', async () => {
      const untouchedUpdate = await repo.updateCourse('c-legacy-slug-fallback', {
        title: 'Algorithms Preserved',
      });
      assert.strictEqual(untouchedUpdate?.price, 19.99);
      assert.strictEqual(untouchedUpdate?.priceMinor, undefined, 'Non-pricing updates must not rewrite legacy doc pricing');

      let badUpdateErr: any = null;
      try {
        await repo.updateCourse('c-pub-cs', { currency: 'JPY', currencyMinorUnit: 2 });
      } catch (e) {
        badUpdateErr = e;
      }
      assert(badUpdateErr, 'Inconsistent repository pricing update must fail fast');
    });

    await test('Public GET /api/courses regression behavior preserves exclusion of UNLISTED, DRAFT, quarantined, and restricted courses', async () => {
      repo.getCourses = origGetCourses;
      // Restore CourseModel.find cleanly for catalog filtering check
      const capturedQueries: any[] = [];
      (CourseModel as any).find = (q: any) => {
        capturedQueries.push(q);
        return {
          lean: async () =>
            Array.from(coursesStore.values()).filter(
              (c) =>
                c.isPublished === true &&
                c.visibility === 'PUBLIC' &&
                !c.quarantined &&
                !['DRAFT', 'PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW', 'REJECTED', 'SUSPENDED'].includes(c.approvalStatus)
            ),
        };
      };

      const res = await request(app).get('/api/courses');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(capturedQueries[0].visibility, 'PUBLIC');
      assert.strictEqual(capturedQueries[0].isPublished, true);
      assert.deepStrictEqual(capturedQueries[0].quarantined, { $ne: true });
      assert(res.body.courses.every((c: any) => c.visibility === 'PUBLIC' && c.isPublished && !c.quarantined));
    });

    console.log(`\n📊 PHASE 3 STAGE 2 TEST RESULTS: ${passed} OF ${total} TESTS PASSED (100%)\n`);
  } finally {
    connectionState.isConnected = origConnected;
    repo.isMongoActive = origIsMongoActive;
    (CategoryModel as any).find = origCatFind;
    (CategoryModel as any).findOne = origCatFindOne;
    (CategoryModel as any).create = origCatCreate;
    (CategoryModel as any).findOneAndUpdate = origCatUpdate;
    (CourseModel as any).aggregate = origCourseAgg;
    (CourseModel as any).find = origCourseFind;
    (CourseModel as any).findOne = origCourseFindOne;
    (CourseModel as any).create = origCourseCreate;
    (CourseModel as any).findOneAndUpdate = origCourseUpdate;
    repo.getUserTokenVersion = origGetTv;
    repo.getUserAuthState = origGetAuth;
    repo.getEnrollmentsByLearner = origGetEnrollments;
    repo.getAssessmentByCourseId = origGetAssessment;
    repo.getCourses = origGetCourses;
  }

  process.exit(passed === total ? 0 : 1);
}

runStage2Suite().catch((err) => {
  console.error('Fatal Phase 3 Stage 2 suite failure:', err);
  process.exit(1);
});
