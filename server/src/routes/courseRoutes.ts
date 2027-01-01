import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { repo } from '../data/dbRepository';
import { config } from '../config';
import { cacheService } from '../cache/cacheService';
import { requireAuth, requireRole, optionalAuth, isAdminRole, hasAuthorizedRole, AuthRequest } from '../middleware/auth';
import { CatalogSortOption, ICourse, IEnrollment, resolveCoursePricing } from '../types';
import { CourseReviewModel, CourseAnnouncementModel, CourseModel, EnrollmentModel, CertificateModel, SubmissionModel, AssessmentModel, AssessmentAttemptModel, LiveSessionModel } from '../models';
import { eventBus } from '../events/eventBus';
import { searchService } from '../search/searchService';
import { DISALLOWED_PRIMARY_COURSE_REGEX, isDisallowedPrimaryCourse } from '../services/primaryScopeCleanup';
import { issueCertificateIfEligible, resolveCourseCompletionCriteria } from '../services/certificateIssuanceService';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import {
  createCourseSchema,
  updateCourseSchema,
  courseReviewSchema,
  courseAnnouncementSchema,
  courseProgressSchema,
  courseCatalogQuerySchema,
  emptyBodySchema,
  emptyQuerySchema,
  identifierParamsSchema,
} from '../validation/schemas';

const router = Router();

// GET /api/courses - Marketplace catalog listing with MongoDB indexed pagination, facets & sorting
router.get('/', optionalAuth, validateQuery(courseCatalogQuerySchema), async (req: AuthRequest, res: Response, next) => {
  try {
    const { category, search, q, level, instructorId, minPrice, maxPrice, minRating, sort, page, limit } = req.query;
    const filters = {
      category: typeof category === 'string' ? category : undefined,
      search: typeof search === 'string' ? search : (typeof q === 'string' ? q : undefined),
      level: typeof level === 'string' ? level : undefined,
      instructorId: typeof instructorId === 'string' ? instructorId : undefined,
      minPrice: minPrice !== undefined ? Number(minPrice) : undefined,
      maxPrice: maxPrice !== undefined ? Number(maxPrice) : undefined,
      minRating: minRating !== undefined ? Number(minRating) : undefined,
      sort: (typeof sort === 'string' ? sort : 'popular') as CatalogSortOption,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 100,
    };
    const queryHash = cacheService.hashQuery(filters);
    const cacheKey = `courses:catalog:public:${queryHash}`;
    const cached = await cacheService.get<{ courses: ICourse[]; total: number; facets?: any; pagination?: any }>(cacheKey);

    if (cached) {
      res.setHeader('X-Cache-Status', 'HIT');
      res.json(cached);
      return;
    }

    const catalogResult = await repo.queryCatalogCourses(filters, null);

    const payload = {
      courses: catalogResult.courses,
      total: catalogResult.total,
      facets: catalogResult.facets,
      pagination: catalogResult.pagination,
    };
    await cacheService.set(cacheKey, payload, { ttlSeconds: 300, tags: ['courses:catalog'] });

    res.setHeader('X-Cache-Status', 'MISS');
    res.json(payload);
  } catch (err: any) {
    if (
      err.name === 'DatabaseUnavailableError' ||
      err.statusCode === 503 ||
      err.name === 'MongooseError' ||
      err.name === 'MongoServerSelectionError' ||
      (typeof err.message === 'string' && err.message.includes('buffering timed out'))
    ) {
      res.status(503).json({ error: 'SERVICE_UNAVAILABLE', message: err.message });
      return;
    }
    next(err);
  }
});

// GET /api/courses/my-courses - Learner enrolled courses (Mockup 5)
router.get('/my-courses', requireAuth, validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || '';
    const enrollments = await repo.getEnrollmentsByLearner(userId);
    if (enrollments.length === 0) {
      res.json({ enrollments: [] });
      return;
    }

    const courseIds = [...new Set(enrollments.map(enr => enr.courseId).filter(Boolean))];
    const missingCertCourseIds = [
      ...new Set(enrollments.filter(enr => !enr.certificateId && enr.courseId).map(enr => enr.courseId)),
    ];

    let coursesById = new Map<string, ICourse>();
    let certsByCourseId = new Map<string, string>();
    const canBatchCourses =
      repo.isMongoActive() &&
      (mongoose.connection.readyState === 1 || Object.prototype.hasOwnProperty.call(CourseModel, 'find'));

    if (canBatchCourses && courseIds.length > 0) {
      const courseDocs = await CourseModel.find({ id: { $in: courseIds } }).lean();
      coursesById = new Map(
        (courseDocs as any[]).map(doc => [doc.id, doc as ICourse])
      );
    }

    const canBatchCerts =
      repo.isMongoActive() &&
      (mongoose.connection.readyState === 1 || Object.prototype.hasOwnProperty.call(CertificateModel, 'find'));

    if (canBatchCerts && missingCertCourseIds.length > 0) {
      try {
        const certDocs = await CertificateModel.find({
          courseId: { $in: missingCertCourseIds },
          learnerId: userId,
          status: 'VALID',
        }).lean();
        for (const cert of certDocs as any[]) {
          if (cert?.courseId && !certsByCourseId.has(cert.courseId)) {
            certsByCourseId.set(cert.courseId, cert.certificateNumber || cert.id);
          }
        }
      } catch {
        // Ignore optional certificate enrichment errors when returning learner courses
      }
    }

    const enriched = await Promise.all(
      enrollments.map(async enr => {
        const course = canBatchCourses
          ? coursesById.get(enr.courseId) || (await repo.getCourseById(enr.courseId))
          : await repo.getCourseById(enr.courseId);
        const certificateId = enr.certificateId || certsByCourseId.get(enr.courseId);
        return {
          ...enr,
          certificateId,
          course,
        };
      })
    );

    res.json({
      enrollments: enriched.filter((enr) => enr.course && !isDisallowedPrimaryCourse(enr.course)),
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving your courses', error: err.message });
  }
});

// GET /api/courses/my-authored - All authored courses (Draft, Pending Review, Approved, Rejected, Published, Unpublished, Suspended, Archived)
router.get('/my-authored', requireAuth, requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'), validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const isPlatformAdmin =
      isAdminRole(req.user?.activeRole) && req.user?.globalRole === 'PLATFORM_SUPERADMIN';

    const docs = await repo.getCourses({
      includeUnpublished: true,
      ...(isPlatformAdmin ? {} : { instructorId: req.user?.id || '' }),
    });

    const courses = (Array.isArray(docs) ? docs : [])
      .filter((c) => {
        if (isDisallowedPrimaryCourse(c)) return false;
        if (isPlatformAdmin) return true;
        return Boolean(req.user?.id && c.instructorId === req.user.id);
      })
      .sort((a, b) =>
        (Date.parse(String(b.updatedAt || b.createdAt || '')) || 0) -
        (Date.parse(String(a.updatedAt || a.createdAt || '')) || 0)
      );
    res.json({ courses });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving authored courses', error: err.message });
  }
});

// GET /api/courses/:id - Course Detail view (Enrollment-gated lesson streams)
router.get('/:id', optionalAuth, validateParams(identifierParamsSchema), validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const course = await repo.getCourseById(req.params.id as string);
    if (!course || isDisallowedPrimaryCourse(course)) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isPlatformAdmin =
      isAdminRole(req.user?.activeRole) &&
      req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    const isCourseManager =
      isPlatformAdmin ||
      (hasAuthorizedRole(req.user, 'INSTRUCTOR') && Boolean(req.user?.id && course.instructorId === req.user.id));

    if ((!course.isPublished || course.quarantined) && !isCourseManager) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    if (course.visibility === 'INSTITUTION_RESTRICTED' && !isPlatformAdmin && !isCourseManager) {
      res.status(req.user ? 403 : 401).json({ message: 'This legacy course is currently unavailable on the public marketplace.' });
      return;
    }

    let isEnrolled = false;
    if (req.user?.id) {
      try {
        const myEnrollments = await repo.getEnrollmentsByLearner(req.user.id);
        isEnrolled = myEnrollments.some(
          e => e.courseId === course.id && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
        );
      } catch {
        isEnrolled = false;
      }
    }

    const hasFullLessonAccess = isCourseManager || isEnrolled;
    const cacheKey = `course:detail:${req.params.id}:${hasFullLessonAccess ? 'full' : 'preview'}`;
    const cached = await cacheService.get<any>(cacheKey);

    if (cached) {
      res.setHeader('X-Cache-Status', 'HIT');
      res.json(cached);
      return;
    }

    const sanitizedCourse = hasFullLessonAccess
      ? course
      : {
          ...course,
          modules: (course.modules || []).map((mod: any) => ({
            ...mod,
            lessons: (mod.lessons || []).map((lesson: any) =>
              lesson.isFreePreview
                ? lesson
                : {
                    id: lesson.id,
                    title: lesson.title,
                    order: lesson.order,
                    contentType: lesson.contentType,
                    durationMinutes: lesson.durationMinutes,
                    isFreePreview: false,
                    locked: true,
                  }
            ),
          })),
        };

    const assessment = await repo.getAssessmentByCourseId(course.id);

    const payload = {
      course: sanitizedCourse,
      isEnrolled,
      hasFullAccess: hasFullLessonAccess,
      assessmentPreview: assessment ? { id: assessment.id, title: assessment.title, durationMinutes: assessment.durationMinutes } : null,
    };

    await cacheService.set(cacheKey, payload, { ttlSeconds: 300, tags: ['courses:catalog', `course:${course.id}`] });

    res.setHeader('X-Cache-Status', 'MISS');
    res.json(payload);
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving course details', error: err.message });
  }
});

// GET /api/courses/:id/learn - Strictly Enrollment-Protected Course Chapters & Learning Materials
router.get('/:id/learn', requireAuth, validateParams(identifierParamsSchema), validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const course = await repo.getCourseById(req.params.id as string);
    if (!course || isDisallowedPrimaryCourse(course)) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isPlatformAdmin = isAdminRole(req.user?.activeRole) && req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    const isOwnerInstructor = hasAuthorizedRole(req.user, 'INSTRUCTOR') && Boolean(req.user?.id && course.instructorId === req.user.id);
    const isCourseManager = isPlatformAdmin || isOwnerInstructor;

    if ((!course.isPublished || course.quarantined) && !isCourseManager) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const enrollments = await repo.getEnrollmentsByLearner(req.user?.id || '');
    const activeEnrollment = enrollments.find(
      e => e.courseId === course.id && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
    );

    if (!isCourseManager && !activeEnrollment) {
      res.status(403).json({
        error: 'ENROLLMENT_REQUIRED',
        message: 'Access denied: You must be actively enrolled in this course to access its chapters, videos, and materials.',
      });
      return;
    }

    res.json({
      course,
      enrollment: activeEnrollment || null,
      studioPreview: isCourseManager && !activeEnrollment,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving protected course content', error: err.message });
  }
});

function computeCourseDurationHours(modules?: any[]): number {
  if (!Array.isArray(modules) || modules.length === 0) return 0;
  const totalMinutes = modules.reduce((acc, mod) => {
    const lessons = Array.isArray(mod?.lessons) ? mod.lessons : [];
    const modMins = lessons.reduce((lAcc: number, les: any) => lAcc + (Number(les?.durationMinutes) || 0), 0);
    return acc + modMins;
  }, 0);
  return Math.max(0, Math.round((totalMinutes / 60) * 10) / 10);
}

// POST /api/courses - Create Draft Course in Centralized Marketplace
router.post('/', requireAuth, requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'), validateBody(createCourseSchema), async (req: AuthRequest, res: Response) => {
  try {
    const {
      title,
      subtitle,
      description,
      category,
      categorySlug,
      level,
      language,
      requirements,
      targetAudience,
      price,
      priceMinor,
      currency,
      currencyMinorUnit,
      thumbnailUrl,
      visibility,
      modules,
      completionCriteria,
    } = req.body;

    if (!title || !category) {
      res.status(400).json({ message: 'Title and category are required' });
      return;
    }

    let resolvedPricing;
    try {
      resolvedPricing = resolveCoursePricing({
        priceMinor,
        price,
        currency,
        currencyMinorUnit,
      });
    } catch (pricingErr: any) {
      res.status(400).json({ message: pricingErr?.message || 'Invalid course pricing configuration' });
      return;
    }

    const baseSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'course';
    const uniqueSlug =
      typeof (repo as any).generateUniqueCourseSlug === 'function' && repo.isMongoActive()
        ? await repo.generateUniqueCourseSlug(baseSlug)
        : `${baseSlug}-${uuidv4().slice(0, 8)}`;

    const derivedCategorySlug =
      typeof categorySlug === 'string' && categorySlug.trim()
        ? categorySlug.trim().toLowerCase()
        : category
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '') || undefined;

    // Newly created courses ALWAYS start as unpublished DRAFT (cannot self-approve/publish on creation)
    const newCourse: ICourse = {
      id: `course-${uuidv4().slice(0, 8)}`,
      tenantId: null,
      institutionName: '',
      title,
      slug: uniqueSlug,
      legacySlugs: [],
      tagline: description ? description.slice(0, 100) : '',
      subtitle: typeof subtitle === 'string' ? subtitle : undefined,
      description: description || '',
      category,
      categorySlug: derivedCategorySlug,
      level: level || 'All Levels',
      language: typeof language === 'string' ? language : 'en',
      requirements: Array.isArray(requirements) ? requirements : [],
      targetAudience: Array.isArray(targetAudience) ? targetAudience : [],
      durationHours: computeCourseDurationHours(modules),
      instructorId: req.user?.id || '',
      instructorName: req.user?.fullName || '',
      thumbnailUrl: typeof thumbnailUrl === 'string' ? thumbnailUrl : '',
      visibility: visibility === 'UNLISTED' ? 'UNLISTED' : 'PUBLIC',
      price: resolvedPricing.price,
      priceMinor: resolvedPricing.priceMinor,
      currency: resolvedPricing.currency,
      currencyMinorUnit: resolvedPricing.currencyMinorUnit,
      rating: 0,
      ratingCount: 0,
      enrolledCount: 0,
      isPublished: false,
      approvalStatus: 'DRAFT',
      quarantined: false,
      quarantineReason: null,
      learningOutcomes: [],
      modules: modules || [],
      completionCriteria: completionCriteria || {
        minimumPassingGradePct: 75,
      },
      createdAt: new Date().toISOString(),
    };

    await repo.createCourse(newCourse);
    await cacheService.invalidateByTag('courses:catalog');
    await cacheService.invalidateByTag('categories:public');

    // Async event dispatch to decoupled event bus
    eventBus.publish('COURSE_CREATED', newCourse.id, newCourse);

    res.status(201).json({
      message: 'Course saved as draft!',
      course: newCourse,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to create course', error: err.message });
  }
});

// PUT /api/courses/:id - Update course metadata/modules (significant edits on APPROVED/PUBLISHED courses trigger re-review)
router.put('/:id', requireAuth, requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(updateCourseSchema), async (req: AuthRequest, res: Response) => {
  try {
    const course = await repo.getCourseById(req.params.id as string);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isPlatformAdmin = isAdminRole(req.user?.activeRole) && req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    const isOwnerInstructor = hasAuthorizedRole(req.user, 'INSTRUCTOR') && Boolean(req.user?.id && course.instructorId === req.user.id);

    if (!isPlatformAdmin && !isOwnerInstructor) {
      res.status(403).json({ message: 'Forbidden: You do not have permission to modify this course.' });
      return;
    }

    const updates: Record<string, any> = { ...req.body };
    // Never allow client updates to assign or overwrite moderation/publication/quarantine/ownership fields
    for (const forbiddenKey of [
      'approvalStatus',
      'isPublished',
      'quarantined',
      'quarantineReason',
      'approvedBy',
      'approvalRemarks',
      'reviewedAt',
      'tenantId',
      'instructorId',
      'instructorName',
      'legacySlugs',
      'rating',
      'ratingCount',
      'enrolledCount',
    ]) {
      delete updates[forbiddenKey];
    }

    const pricingTouched =
      updates.price !== undefined ||
      updates.priceMinor !== undefined ||
      updates.currency !== undefined ||
      updates.currencyMinorUnit !== undefined;
    if (pricingTouched) {
      try {
        const effectiveCurrency = updates.currency ?? course.currency ?? 'USD';
        const resolvedPricing = resolveCoursePricing({
          priceMinor:
            updates.priceMinor !== undefined
              ? updates.priceMinor
              : updates.price === undefined
                ? course.priceMinor
                : undefined,
          price:
            updates.price !== undefined
              ? updates.price
              : updates.priceMinor === undefined && course.priceMinor === undefined
                ? course.price
                : undefined,
          currency: effectiveCurrency,
          currencyMinorUnit: updates.currencyMinorUnit,
        });
        updates.price = resolvedPricing.price;
        updates.priceMinor = resolvedPricing.priceMinor;
        updates.currency = resolvedPricing.currency;
        updates.currencyMinorUnit = resolvedPricing.currencyMinorUnit;
      } catch (pricingErr: any) {
        res.status(400).json({ message: pricingErr?.message || 'Invalid course pricing update' });
        return;
      }
    }

    if (typeof updates.category === 'string' && updates.categorySlug === undefined) {
      const autoSlug = updates.category
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      if (autoSlug) updates.categorySlug = autoSlug;
    }
    if (typeof updates.description === 'string' && !updates.tagline) {
      updates.tagline = updates.description.slice(0, 100);
    }
    if (Array.isArray(updates.modules)) {
      updates.durationHours = computeCourseDurationHours(updates.modules);
    }

    // Mandatory re-review trigger: significant changes to APPROVED or PUBLISHED courses by non-admin authors revert to PENDING_REVIEW.
    const significantFields = [
      'title',
      'subtitle',
      'description',
      'category',
      'categorySlug',
      'level',
      'price',
      'priceMinor',
      'currency',
      'currencyMinorUnit',
      'modules',
      'completionCriteria',
    ];
    const hasSignificantChange = significantFields.some((key) => updates[key] !== undefined);
    const wasApprovedOrPublished =
      course.approvalStatus === 'APPROVED' ||
      course.approvalStatus === 'PUBLISHED' ||
      course.isPublished === true;
    const triggeredReReview = !isPlatformAdmin && wasApprovedOrPublished && hasSignificantChange;

    if (triggeredReReview) {
      updates.approvalStatus = 'PENDING_REVIEW';
      updates.isPublished = false;
      updates.approvedBy = undefined;
      updates.approvalRemarks = 'Significant content or pricing update triggered mandatory re-review.';
    }

    const updatedCourse = await repo.updateCourse(course.id, updates);

    if (triggeredReReview && req.user?.id && req.user?.fullName) {
      await repo.createAuditLog({
        id: `log-${uuidv4().slice(0, 8)}`,
        tenantId: null,
        actorId: req.user.id,
        actorName: req.user.fullName,
        actorRole: req.user.activeRole,
        action: 'COURSE_RE_REVIEW_TRIGGERED',
        resourceType: 'COURSE',
        resourceId: course.id,
        details: `Course "${course.title}" reverted to PENDING_REVIEW after significant content/pricing edit.`,
        ipAddress: req.ip || '127.0.0.1',
        timestamp: new Date().toISOString(),
      }).catch(() => undefined);
    }

    await cacheService.invalidateByTag('courses:catalog');
    await cacheService.invalidateByTag('categories:public');
    await cacheService.invalidateByTag(`course:${course.id}`);
    eventBus.publish('COURSE_UPDATED', course.id, {
      courseId: course.id,
      updates,
      course: updatedCourse,
    });

    res.json({
      message: triggeredReReview
        ? 'Course updated. Because significant content or pricing changed, it was moved back to PENDING_REVIEW for platform-admin approval.'
        : 'Course updated successfully',
      reReviewTriggered: triggeredReReview,
      course: updatedCourse,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update course', error: err.message });
  }
});

// POST /api/courses/:id/submit-review - Submit DRAFT, REJECTED, or UNPUBLISHED course for PLATFORM_ADMIN review
router.post(
  '/:id/submit-review',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'),
  validateParams(identifierParamsSchema),
  validateBody(emptyBodySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const course = await repo.getCourseById(req.params.id as string);
      if (!course || isDisallowedPrimaryCourse(course)) {
        res.status(404).json({ message: 'Course not found' });
        return;
      }

      const isPlatformAdmin = req.user?.globalRole === 'PLATFORM_SUPERADMIN' &&
        (req.user.activeRole === 'ADMIN' || req.user.activeRole === 'PLATFORM_ADMIN');
      const isOwnerInstructor =
        hasAuthorizedRole(req.user, 'INSTRUCTOR') &&
        Boolean(req.user?.id && course.instructorId === req.user.id);

      if (!isPlatformAdmin && !isOwnerInstructor) {
        res.status(403).json({ message: 'Forbidden: Only the course author or platform administrator can submit this course for review.' });
        return;
      }

      if (!req.user?.id || !req.user?.fullName) {
        res.status(401).json({ message: 'Unauthorized: Verified actor identity required.' });
        return;
      }

      if (course.quarantined) {
        res.status(409).json({ message: 'Quarantined courses cannot be submitted for marketplace review.' });
        return;
      }

      const currentStatus = course.approvalStatus || (course.isPublished ? 'PUBLISHED' : 'DRAFT');
      if (currentStatus === 'PENDING_REVIEW' || currentStatus === 'UNDER_PRINCIPAL_REVIEW') {
        res.status(409).json({ message: 'Course is already pending moderation review.' });
        return;
      }
      if (!['DRAFT', 'REJECTED', 'UNPUBLISHED'].includes(currentStatus)) {
        res.status(409).json({
          message: `Courses in status '${currentStatus}' cannot be submitted for review.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const targetUpdates: Partial<ICourse> = {
        approvalStatus: 'PENDING_REVIEW',
        isPublished: false,
      };

      const priorSnapshot: Partial<ICourse> = {
        approvalStatus: course.approvalStatus,
        isPublished: course.isPublished,
        reviewedAt: course.reviewedAt,
      };

      const updatedCourse = await repo.runWithOptionalTransaction(async (session) => {
        let updatedInStep = false;
        try {
          const saved = await repo.updateCourse(course.id, targetUpdates, session);
          if (!saved) {
            throw new Error('Course not found during submission update.');
          }
          updatedInStep = true;

          await repo.createAuditLog(
            {
              id: `log-${uuidv4().slice(0, 8)}`,
              tenantId: null,
              actorId: req.user!.id,
              actorName: req.user!.fullName,
              actorRole: req.user!.activeRole,
              action: 'COURSE_SUBMITTED_FOR_REVIEW',
              resourceType: 'COURSE',
              resourceId: course.id,
              details: `Course "${course.title}" submitted from ${currentStatus} to PENDING_REVIEW.`,
              ipAddress: req.ip || '127.0.0.1',
              timestamp: now,
            },
            session
          );

          return saved;
        } catch (stepErr) {
          if (!session && updatedInStep) {
            await repo.updateCourse(course.id, priorSnapshot).catch(() => undefined);
          }
          throw stepErr;
        }
      });

      try {
        await cacheService.invalidateByTag('courses:catalog');
        await cacheService.invalidateByTag('categories:public');
        await cacheService.invalidateByTag(`course:${course.id}`);
        eventBus.publish('COURSE_UPDATED', course.id, {
          courseId: course.id,
          updates: targetUpdates,
          course: updatedCourse,
        });
      } catch {
        // Non-fatal post-commit cache/search notification
      }

      res.json({
        message: 'Course submitted for platform-admin review.',
        course: updatedCourse,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to submit course for review', error: err.message });
    }
  }
);

// POST /api/courses/:id/publish - Separate publication operation allowed strictly for APPROVED (or UNPUBLISHED) courses
router.post(
  '/:id/publish',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'),
  validateParams(identifierParamsSchema),
  validateBody(emptyBodySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const course = await repo.getCourseById(req.params.id as string);
      if (!course || isDisallowedPrimaryCourse(course)) {
        res.status(404).json({ message: 'Course not found' });
        return;
      }

      const isPlatformAdmin = req.user?.globalRole === 'PLATFORM_SUPERADMIN' &&
        (req.user.activeRole === 'ADMIN' || req.user.activeRole === 'PLATFORM_ADMIN');
      const isOwnerInstructor =
        hasAuthorizedRole(req.user, 'INSTRUCTOR') &&
        Boolean(req.user?.id && course.instructorId === req.user.id);

      if (!isPlatformAdmin && !isOwnerInstructor) {
        res.status(403).json({ message: 'Forbidden: Only the course author or platform administrator can publish this course.' });
        return;
      }

      if (course.quarantined) {
        res.status(409).json({ message: 'Quarantined courses cannot be published.' });
        return;
      }

      const currentStatus = course.approvalStatus || (course.isPublished ? 'PUBLISHED' : 'DRAFT');
      if (currentStatus === 'PUBLISHED') {
        res.status(409).json({ message: 'Course is already published.', course });
        return;
      }
      if (!['APPROVED', 'UNPUBLISHED'].includes(currentStatus)) {
        res.status(409).json({
          message: `Only APPROVED courses may be published (current status: '${currentStatus}'). Submit for platform-admin approval first.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const targetUpdates: Partial<ICourse> = {
        approvalStatus: 'PUBLISHED',
        isPublished: true,
      };
      const updatedCourse = await repo.updateCourse(course.id, targetUpdates);

      if (req.user?.id && req.user?.fullName) {
        await repo.createAuditLog({
          id: `log-${uuidv4().slice(0, 8)}`,
          tenantId: null,
          actorId: req.user.id,
          actorName: req.user.fullName,
          actorRole: req.user.activeRole,
          action: 'COURSE_PUBLISHED',
          resourceType: 'COURSE',
          resourceId: course.id,
          details: `Course "${course.title}" published from ${currentStatus}.`,
          ipAddress: req.ip || '127.0.0.1',
          timestamp: now,
        }).catch(() => undefined);
      }

      await cacheService.invalidateByTag('courses:catalog');
      await cacheService.invalidateByTag('categories:public');
      await cacheService.invalidateByTag(`course:${course.id}`);
      eventBus.publish('COURSE_UPDATED', course.id, {
        courseId: course.id,
        updates: targetUpdates,
        course: updatedCourse,
      });

      res.json({
        message: `Course "${course.title}" is now published on the marketplace.`,
        course: updatedCourse,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to publish course', error: err.message });
    }
  }
);

// DELETE /api/courses/:id - Delete course (Instructor owner or Platform Admin only)
router.delete('/:id', requireAuth, requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const course = await repo.getCourseById(req.params.id as string);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isPlatformAdmin = isAdminRole(req.user?.activeRole) && req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    const isOwnerInstructor = hasAuthorizedRole(req.user, 'INSTRUCTOR') && Boolean(req.user?.id && course.instructorId === req.user.id);

    if (!isPlatformAdmin && !isOwnerInstructor) {
      res.status(403).json({ message: 'Forbidden: You do not have permission to delete this course.' });
      return;
    }

    await repo.deleteCourse(course.id);
    try {
      await Promise.all([
        EnrollmentModel.deleteMany({ courseId: course.id }),
        AssessmentModel.deleteMany({ courseId: course.id }),
        SubmissionModel.deleteMany({ courseId: course.id }),
        AssessmentAttemptModel.deleteMany({ courseId: course.id }),
        LiveSessionModel.deleteMany({ courseId: course.id }),
        CourseReviewModel.deleteMany({ courseId: course.id }),
        CourseAnnouncementModel.deleteMany({ courseId: course.id }),
      ]);
    } catch {
      // Non-fatal in offline/unit test mocks
    }
    await cacheService.invalidateByTag('courses:catalog');
    await cacheService.invalidateByTag('categories:public');
    await cacheService.invalidateByTag(`course:${course.id}`);
    await searchService.deleteCourse(course.id);
    eventBus.publish('COURSE_DELETED', course.id, { courseId: course.id });

    res.json({
      message: 'Course deleted successfully',
      courseId: course.id,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to delete course', error: err.message });
  }
});

// POST /api/courses/:id/enroll - Enroll active learner
router.post('/:id/enroll', requireAuth, validateParams(identifierParamsSchema), validateBody(emptyBodySchema), async (req: AuthRequest, res: Response) => {
  try {
    const allowedEnrollRoles = ['LEARNER', 'STUDENT', 'INDEPENDENT_LEARNER', 'INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'];
    if (!allowedEnrollRoles.includes(req.user?.activeRole || '')) {
      res.status(403).json({ message: 'Forbidden: Current role is not authorized to enroll in courses.' });
      return;
    }

    const course = await repo.getCourseById(req.params.id as string);
    if (!course || isDisallowedPrimaryCourse(course)) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    if (course.instructorId && course.instructorId === req.user?.id) {
      res.status(403).json({
        error: 'SELF_ENROLLMENT_FORBIDDEN',
        message: 'Forbidden: Course authors cannot enroll in their own courses. Use Studio preview instead.',
      });
      return;
    }

    if (!course.isPublished || course.quarantined) {
      res.status(404).json({ message: 'Course is not available for enrollment' });
      return;
    }

    const effectivePriceMinor = typeof course.priceMinor === 'number'
      ? course.priceMinor
      : Math.round((Number(course.price) || 0) * 100);
    if (effectivePriceMinor > 0 || (course.price || 0) > 0) {
      res.status(402).json({ message: 'Payment is required. Complete checkout before enrollment.' });
      return;
    }

    if (course.visibility === 'INSTITUTION_RESTRICTED') {
      const isPlatformAdmin = isAdminRole(req.user?.activeRole) && req.user?.globalRole === 'PLATFORM_SUPERADMIN';
      if (!isPlatformAdmin) {
        res.status(403).json({ message: 'Forbidden: This legacy course is currently unavailable for public marketplace enrollment.' });
        return;
      }
    }

    const learnerId = req.user?.id || '';
    const existing = await repo.getEnrollmentsByLearner(learnerId);
    const alreadyEnrolled = existing.find(e => e.courseId === course.id);

    if (alreadyEnrolled) {
      if (['CANCELLED', 'EXPIRED'].includes(alreadyEnrolled.status)) {
        const reactivatedAt = new Date().toISOString();
        let reactivated: any = null;
        if (repo.isMongoActive() && typeof EnrollmentModel.findOneAndUpdate === 'function') {
          reactivated = await EnrollmentModel.findOneAndUpdate(
            { id: alreadyEnrolled.id },
            { $set: { status: 'ENROLLED', enrolledAt: reactivatedAt } },
            { new: true }
          ).lean().catch(() => null);
        }
        if (!reactivated) {
          reactivated = { ...alreadyEnrolled, status: 'ENROLLED', enrolledAt: reactivatedAt };
        }
        eventBus.publish('COURSE_ENROLLED', reactivated.id, {
          enrollmentId: reactivated.id,
          courseId: course.id,
          learnerId,
          courseTitle: course.title,
          enrolledAt: reactivated.enrolledAt || reactivatedAt,
        });
        res.status(201).json({
          message: 'Enrollment reactivated!',
          enrollment: reactivated,
        });
        return;
      }

      if (alreadyEnrolled.status === 'REJECTED') {
        res.status(403).json({
          message: 'Your previous enrollment request for this curriculum was declined.',
          enrollment: alreadyEnrolled,
        });
        return;
      }

      res.json({ message: 'Already enrolled in this course', enrollment: alreadyEnrolled });
      return;
    }

    const newEnrollment: IEnrollment = {
      id: `enr-${uuidv4().slice(0, 8)}`,
      courseId: course.id,
      learnerId,
      tenantId: course.tenantId,
      status: 'ENROLLED',
      enrolledAt: new Date().toISOString(),
      progressPercentage: 0,
      completedLessonIds: [],
    };

    await repo.createEnrollment(newEnrollment);

    // Async event dispatch to decoupled event bus
    eventBus.publish('COURSE_ENROLLED', newEnrollment.id, {
      enrollmentId: newEnrollment.id,
      courseId: course.id,
      learnerId,
      courseTitle: course.title,
      enrolledAt: newEnrollment.enrolledAt,
    });

    res.status(201).json({
      message: 'Enrollment confirmed!',
      enrollment: newEnrollment,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Enrollment failed', error: err.message });
  }
});

// PATCH /api/courses/:id/progress - Mark lesson complete (verifies active enrollment & mandatory chapter quiz locks)
router.patch('/:id/progress', requireAuth, validateParams(identifierParamsSchema), validateBody(courseProgressSchema), async (req: AuthRequest, res: Response) => {
  try {
    const allowedProgressRoles = ['LEARNER', 'STUDENT', 'INDEPENDENT_LEARNER', 'INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'];
    if (!allowedProgressRoles.includes(req.user?.activeRole || '')) {
      res.status(403).json({ message: 'Forbidden: Current role cannot modify course progress.' });
      return;
    }
    const courseId = req.params.id as string;
    const { lessonId } = req.body;
    const learnerId = req.user?.id || '';

    const course = await repo.getCourseById(courseId);
    if (!course || isDisallowedPrimaryCourse(course)) {
      res.status(404).json({ error: 'COURSE_NOT_FOUND', message: 'Course not found.' });
      return;
    }

    if (course.isPublished === false || course.quarantined) {
      res.status(404).json({ error: 'COURSE_UNAVAILABLE', message: 'Course is not available for learning progress.' });
      return;
    }

    if (course.instructorId && course.instructorId === learnerId) {
      res.status(403).json({
        error: 'SELF_PROGRESS_FORBIDDEN',
        message: 'Forbidden: Course authors cannot record learner progress on their own courses.',
      });
      return;
    }

    const enrollments = await repo.getEnrollmentsByLearner(learnerId);
    const activeEnrollment = enrollments.find(
      e => e.courseId === course.id && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
    );
    if (!activeEnrollment) {
      res.status(403).json({
        error: 'ENROLLMENT_REQUIRED',
        message: 'Active enrollment is required to record course learning progress.',
      });
      return;
    }

    const sortedModules = [...(course.modules || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
    const targetModuleIdx = sortedModules.findIndex(module =>
      (module.lessons || []).some(lesson => lesson.id === lessonId)
    );
    if (targetModuleIdx < 0) {
      res.status(404).json({ error: 'LESSON_NOT_FOUND', message: 'Lesson does not belong to this course.' });
      return;
    }

    // Check mandatory chapter quiz gates before unlocking lessons in later chapters.
    if (targetModuleIdx > 0) {
      const assessments = await repo.getAssessmentsByCourseId(course.id, false);
      const priorMandatory = sortedModules
        .slice(0, targetModuleIdx)
        .map(module => assessments.find(assessment => assessment.moduleId === module.id && assessment.quizMode === 'MANDATORY'))
        .filter(Boolean);

      for (const reqQuiz of priorMandatory) {
        const passed = await SubmissionModel.exists({
          assessmentId: reqQuiz!.id,
          learnerId,
          passed: true,
        });
        if (!passed) {
          res.status(403).json({
            error: 'MANDATORY_QUIZ_REQUIRED',
            message: `Complete and pass "${reqQuiz!.title}" before advancing to the next chapter.`,
          });
          return;
        }
      }
    }

    const enrollment = await repo.updateProgress(course.id, learnerId, lessonId);

    if (!enrollment) {
      res.status(404).json({ message: 'Enrollment record not found' });
      return;
    }

    // For Udemy-style courses where requireFinalExam is false, auto-evaluate & issue certificate on lesson completion.
    const completionCriteria = resolveCourseCompletionCriteria(course);
    let issuedCertificate;
    if (!completionCriteria.requireFinalExam && completionCriteria.issueCertificate && req.user?.fullName) {
      try {
        issuedCertificate = await issueCertificateIfEligible({
          course,
          learnerId,
          learnerName: req.user.fullName,
        });
      } catch {
        // Non-fatal: learner can still retry or complete remaining requirements
      }
    }

    res.json({
      message: issuedCertificate
        ? 'Progress updated and course certificate issued!'
        : 'Progress updated',
      enrollment: issuedCertificate
        ? { ...enrollment, certificateId: issuedCertificate.certificateNumber, status: 'COMPLETED', progressPercentage: 100 }
        : enrollment,
      ...(issuedCertificate ? { certificate: issuedCertificate } : {}),
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update progress', error: err.message });
  }
});

// GET /api/courses/:id/reviews - Retrieve student ratings & reviews (WEB-10)
router.get('/:id/reviews', validateParams(identifierParamsSchema), validateQuery(emptyQuerySchema), async (req: Request, res: Response) => {
  try {
    const reviews = await CourseReviewModel.find({ courseId: req.params.id as string })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ reviews });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to fetch reviews', error: err.message });
  }
});

// POST /api/courses/:id/reviews - Submit student rating & review (WEB-10)
router.post('/:id/reviews', requireAuth, validateParams(identifierParamsSchema), validateBody(courseReviewSchema), async (req: AuthRequest, res: Response) => {
  try {
    const courseId = req.params.id as string;
    const userId = req.user?.id;
    const userName = req.user?.fullName || 'Verified Learner';
    const { rating, comment } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      res.status(400).json({ message: 'Valid rating between 1 and 5 is required' });
      return;
    }
    if (!comment || !comment.trim()) {
      res.status(400).json({ message: 'Review comment cannot be empty' });
      return;
    }

    // Block course authors from reviewing their own authored courses
    const reviewedCourse = await repo.getCourseById(courseId).catch(() => null);
    if (reviewedCourse && reviewedCourse.instructorId === userId) {
      res.status(403).json({
        error: 'SELF_REVIEW_FORBIDDEN',
        message: 'Forbidden: Course authors cannot submit reviews on their own courses.',
      });
      return;
    }

    // Verify student holds an active or completed enrollment in the course
    const eligibleReviewStatuses = ['ENROLLED', 'ACTIVE', 'COMPLETED'];
    let isEnrolled: any = null;
    if (repo.isMongoActive()) {
      isEnrolled = await EnrollmentModel.findOne({
        courseId,
        learnerId: userId,
        status: { $in: eligibleReviewStatuses },
      });
    } else {
      const enrollments = await repo.getEnrollmentsByLearner(userId || '');
      isEnrolled = enrollments.find(
        e => e.courseId === courseId && eligibleReviewStatuses.includes(e.status)
      );
    }
    if (!isEnrolled && !isAdminRole(req.user?.activeRole)) {
      res.status(403).json({ message: 'Only enrolled scholars can submit course reviews' });
      return;
    }

    // Prevent duplicate reviews from the same scholar
    const existing = repo.isMongoActive()
      ? await CourseReviewModel.findOne({ courseId, userId })
      : null;
    if (existing) {
      res.status(409).json({ message: 'You have already submitted a review for this curriculum' });
      return;
    }

    let review: any;
    try {
      review = await CourseReviewModel.create({
        id: `rev-${uuidv4().slice(0, 8)}`,
        courseId,
        userId,
        userName,
        rating: Number(rating),
        comment: comment.trim(),
        createdAt: new Date().toISOString(),
      });
    } catch (createErr: any) {
      if (createErr?.code === 11000) {
        res.status(409).json({ message: 'You have already submitted a review for this curriculum' });
        return;
      }
      throw createErr;
    }

    // Dispatch asynchronous event to decoupled event bus for rating recalculation & search indexing
    eventBus.publish('REVIEW_SUBMITTED', courseId, {
      courseId,
      reviewId: review.id,
      rating: review.rating,
      userId,
    });

    res.status(201).json({ message: 'Review published successfully', review });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to submit review', error: err.message });
  }
});

// GET /api/courses/:id/announcements - Retrieve course announcements (LRN-07)
router.get('/:id/announcements', optionalAuth, validateParams(identifierParamsSchema), validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const course = await repo.getCourseById(req.params.id as string).catch(() => null);
    if (course && (!course.isPublished || course.quarantined)) {
      const isPlatformAdmin =
        isAdminRole(req.user?.activeRole) && req.user?.globalRole === 'PLATFORM_SUPERADMIN';
      const isAuthor = Boolean(req.user?.id && course.instructorId === req.user.id);
      let isEnrolled = false;
      if (req.user?.id && !isPlatformAdmin && !isAuthor) {
        const enrollments = await repo.getEnrollmentsByLearner(req.user.id).catch(() => []);
        isEnrolled = enrollments.some(
          (e) => e.courseId === course.id && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
        );
      }
      if (!isPlatformAdmin && !isAuthor && !isEnrolled) {
        res.status(req.user ? 403 : 404).json({
          message: req.user ? 'Forbidden: Announcements are restricted to course participants.' : 'Course not found',
        });
        return;
      }
    }

    const announcements = await CourseAnnouncementModel.find({
      courseId: course?.id || (req.params.id as string),
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    res.json({ announcements });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to fetch announcements', error: err.message });
  }
});

// POST /api/courses/:id/announcements - Publish instructor course announcement (strictly course.instructorId === req.user.id)
router.post('/:id/announcements', requireAuth, requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(courseAnnouncementSchema), async (req: AuthRequest, res: Response) => {
  try {
    const courseIdParam = req.params.id as string;
    const authorId = req.user?.id || '';
    const authorName = req.user?.fullName || 'Faculty Instructor';
    const { title, content } = req.body;

    if (!title?.trim() || !content?.trim()) {
      res.status(400).json({ message: 'Announcement title and content are required' });
      return;
    }

    const course = await repo.getCourseById(courseIdParam);
    if (!course || isDisallowedPrimaryCourse(course)) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isPlatformAdmin =
      isAdminRole(req.user?.activeRole) && req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    if (!isPlatformAdmin && course.instructorId !== req.user?.id) {
      res.status(403).json({ message: 'Forbidden: You can only publish announcements for courses you instruct.' });
      return;
    }

    const announcement = await CourseAnnouncementModel.create({
      id: `ann-${uuidv4().slice(0, 8)}`,
      courseId: course.id,
      authorId,
      authorName,
      title: title.trim(),
      content: content.trim(),
      createdAt: new Date().toISOString(),
    });

    res.status(201).json({ message: 'Course announcement published', announcement });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to post announcement', error: err.message });
  }
});

export default router;
