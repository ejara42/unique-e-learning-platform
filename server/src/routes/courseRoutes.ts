import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { repo } from '../data/dbRepository';
import { cacheService } from '../cache/cacheService';
import { requireAuth, requireRole, optionalAuth, AuthRequest } from '../middleware/auth';
import { ICourse, IEnrollment } from '../types';
import { CourseReviewModel, CourseAnnouncementModel, CourseModel, EnrollmentModel, CertificateModel, SubmissionModel, AssessmentModel, AssessmentAttemptModel, LiveSessionModel } from '../models';
import { eventBus } from '../events/eventBus';
import { searchService } from '../search/searchService';
import { DISALLOWED_PRIMARY_COURSE_REGEX, isDisallowedPrimaryCourse } from '../services/primaryScopeCleanup';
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

// GET /api/courses - Catalog listing with search & tenant filtering
router.get('/', optionalAuth, validateQuery(courseCatalogQuerySchema), async (req: AuthRequest, res: Response, next) => {
  try {
    const { category, search, level } = req.query;
    const effectiveTenant = req.user?.institutionId || null;
    const filters = {
      category: typeof category === 'string' ? category : undefined,
      search: typeof search === 'string' ? search : undefined,
      level: typeof level === 'string' ? level : undefined,
    };
    const queryHash = cacheService.hashQuery({ ...filters, tenantId: effectiveTenant });
    const cacheKey = `courses:catalog:${effectiveTenant || 'public'}:${queryHash}`;
    const cached = await cacheService.get<{ courses: ICourse[]; total: number }>(cacheKey);

    if (cached) {
      res.setHeader('X-Cache-Status', 'HIT');
      res.json(cached);
      return;
    }

    const courses = await repo.getCourses(filters, effectiveTenant);

    const payload = { courses, total: courses.length };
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

// GET /api/courses/my-authored - All authored courses (Draft, Under Review, Approved, Rejected, Published)
router.get('/my-authored', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const isPlatformAdmin =
      req.user?.activeRole === 'PLATFORM_ADMIN' && req.user.globalRole === 'PLATFORM_SUPERADMIN';
    const isInstitutionAdmin = req.user?.activeRole === 'INSTITUTION_ADMIN';

    const docs = await repo.getCourses({
      includeUnpublished: true,
      ...(isPlatformAdmin
        ? {}
        : isInstitutionAdmin
          ? { tenantId: req.user?.institutionId || null }
          : { instructorId: req.user?.id || '' }),
    });

    const courses = (Array.isArray(docs) ? docs : [])
      .filter((c) => {
        if (isDisallowedPrimaryCourse(c)) return false;
        if (isPlatformAdmin) return true;
        if (isInstitutionAdmin) return Boolean(req.user?.institutionId && c.tenantId === req.user.institutionId);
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

    const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN' &&
      req.user.globalRole === 'PLATFORM_SUPERADMIN';
    const isCourseManager =
      isPlatformAdmin ||
      (req.user?.activeRole === 'INSTITUTION_ADMIN' && Boolean(req.user.institutionId && req.user.institutionId === course.tenantId)) ||
      (req.user?.activeRole === 'INSTRUCTOR' && Boolean(req.user.id && course.instructorId === req.user.id));

    if (!course.isPublished && !isCourseManager) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isOfferingTenantMember = Boolean(
      req.user?.institutionId &&
      course.tenantId &&
      req.user.institutionId === course.tenantId
    );
    if (course.visibility !== 'PUBLIC' && !isOfferingTenantMember && !isPlatformAdmin && !isCourseManager) {
      res.status(req.user ? 403 : 401).json({ message: 'This course is restricted to its offering institution.' });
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
    const cacheKey = `course:detail:${req.params.id}:${req.user?.institutionId || 'public'}:${hasFullLessonAccess ? 'full' : 'preview'}`;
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

    const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN' && req.user.globalRole === 'PLATFORM_SUPERADMIN';
    const isInstitutionAdmin = req.user?.activeRole === 'INSTITUTION_ADMIN' && Boolean(req.user.institutionId && req.user.institutionId === course.tenantId);
    const isOwnerInstructor = req.user?.activeRole === 'INSTRUCTOR' && Boolean(req.user.id && course.instructorId === req.user.id);
    const isCourseManager = isPlatformAdmin || isInstitutionAdmin || isOwnerInstructor;

    if (!course.isPublished && !isCourseManager) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    if (course.visibility === 'INSTITUTION_RESTRICTED' && course.tenantId && !isPlatformAdmin && req.user?.institutionId !== course.tenantId) {
      res.status(403).json({
        error: 'TENANT_ACCESS_DENIED',
        message: 'Access denied: This course belongs to a different organization.',
      });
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

// POST /api/courses - Course Builder 4-Step Wizard (Mockup 6)
router.post('/', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateBody(createCourseSchema), async (req: AuthRequest, res: Response) => {
  try {
    const {
      title,
      description,
      category,
      level,
      price,
      thumbnailUrl,
      visibility,
      approvalStatus,
      modules,
      completionCriteria,
      isPublished,
    } = req.body;

    if (!title || !category) {
      res.status(400).json({ message: 'Title and category are required' });
      return;
    }

    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const institutionId = req.user?.institutionId || null;
    let institutionName = '';
    if (institutionId) {
      const tenant = await repo.getTenantById(institutionId);
      if (tenant) institutionName = tenant.name;
    }

    const newCourse: ICourse = {
      id: `course-${uuidv4().slice(0, 8)}`,
      tenantId: institutionId,
      institutionName,
      title,
      slug: `${slug}-${Date.now().toString().slice(-4)}`,
      tagline: description ? description.slice(0, 100) : '',
      description: description || '',
      category,
      level: level || 'All Levels',
      durationHours: computeCourseDurationHours(modules),
      instructorId: req.user?.id || '',
      instructorName: req.user?.fullName || '',
      thumbnailUrl: typeof thumbnailUrl === 'string' ? thumbnailUrl : '',
      visibility: visibility || 'PUBLIC',
      price: price || 0,
      rating: 0,
      ratingCount: 0,
      enrolledCount: 0,
      isPublished: isPublished === true,
      approvalStatus: approvalStatus || (isPublished === true ? 'APPROVED' : 'DRAFT'),
      learningOutcomes: [],
      modules: modules || [],
      completionCriteria: completionCriteria || {
        minimumPassingGradePct: 75,
      },
      createdAt: new Date().toISOString(),
    };

    await repo.createCourse(newCourse);
    await cacheService.invalidateByTag('courses:catalog');

    // Async event dispatch to decoupled event bus
    eventBus.publish('COURSE_CREATED', newCourse.id, newCourse);

    res.status(201).json({
      message:
        isPublished === true
          ? 'Course created and published to academy curriculum!'
          : approvalStatus === 'UNDER_PRINCIPAL_REVIEW'
            ? 'Course created and submitted for administrative review!'
            : 'Course saved as draft!',
      course: newCourse,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to create course', error: err.message });
  }
});

// PUT /api/courses/:id - Update course metadata and modules before or after publish/review (Instructor/Admin only)
router.put('/:id', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(updateCourseSchema), async (req: AuthRequest, res: Response) => {
  try {
    const course = await repo.getCourseById(req.params.id as string);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN' && req.user.globalRole === 'PLATFORM_SUPERADMIN';
    const isInstitutionAdmin = req.user?.activeRole === 'INSTITUTION_ADMIN' && Boolean(req.user.institutionId && req.user.institutionId === course.tenantId);
    const isOwnerInstructor = req.user?.activeRole === 'INSTRUCTOR' && Boolean(req.user.id && course.instructorId === req.user.id);

    if (!isPlatformAdmin && !isInstitutionAdmin && !isOwnerInstructor) {
      res.status(403).json({ message: 'Forbidden: You do not have permission to modify this course.' });
      return;
    }

    const updates: Record<string, any> = { ...req.body };
    if (typeof updates.description === 'string' && !updates.tagline) {
      updates.tagline = updates.description.slice(0, 100);
    }
    if (Array.isArray(updates.modules)) {
      updates.durationHours = computeCourseDurationHours(updates.modules);
    }

    const updatedCourse = await repo.updateCourse(course.id, updates);
    await cacheService.invalidateByTag('courses:catalog');
    await cacheService.invalidateByTag(`course:${course.id}`);
    eventBus.publish('COURSE_UPDATED', course.id, {
      courseId: course.id,
      updates,
      course: updatedCourse,
    });

    res.json({
      message: 'Course updated successfully',
      course: updatedCourse,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update course', error: err.message });
  }
});

// DELETE /api/courses/:id - Delete course before or after publish/review (Instructor/Admin only)
router.delete('/:id', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const course = await repo.getCourseById(req.params.id as string);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN' && req.user.globalRole === 'PLATFORM_SUPERADMIN';
    const isInstitutionAdmin = req.user?.activeRole === 'INSTITUTION_ADMIN' && Boolean(req.user.institutionId && req.user.institutionId === course.tenantId);
    const isOwnerInstructor = req.user?.activeRole === 'INSTRUCTOR' && Boolean(req.user.id && course.instructorId === req.user.id);

    if (!isPlatformAdmin && !isInstitutionAdmin && !isOwnerInstructor) {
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
    const allowedEnrollRoles = ['STUDENT', 'INDEPENDENT_LEARNER', 'INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'];
    if (!allowedEnrollRoles.includes(req.user?.activeRole || '')) {
      res.status(403).json({ message: 'Forbidden: Current role is not authorized to enroll in courses.' });
      return;
    }

    const course = await repo.getCourseById(req.params.id as string);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    if (!course.isPublished) {
      res.status(404).json({ message: 'Course is not available for enrollment' });
      return;
    }

    if (course.price > 0) {
      res.status(402).json({ message: 'Payment is required. Complete checkout before enrollment.' });
      return;
    }

    // Cross-Tenant Barrier: If course is INSTITUTION_RESTRICTED, only members of the tenant or platform admin may enroll
    if (course.visibility === 'INSTITUTION_RESTRICTED' && course.tenantId) {
      const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN';
      const isAuthorizedTenant = req.user?.institutionId === course.tenantId;
      if (!isPlatformAdmin && !isAuthorizedTenant) {
        res.status(403).json({ message: 'Forbidden: This course is restricted to members of the offering institution.' });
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
    const allowedProgressRoles = ['STUDENT', 'INDEPENDENT_LEARNER', 'INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'];
    if (!allowedProgressRoles.includes(req.user?.activeRole || '')) {
      res.status(403).json({ message: 'Forbidden: Current role cannot modify course progress.' });
      return;
    }
    const courseId = req.params.id as string;
    const { lessonId } = req.body;
    const learnerId = req.user?.id || '';

    const enrollments = await repo.getEnrollmentsByLearner(learnerId);
    const activeEnrollment = enrollments.find(
      e => e.courseId === courseId && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
    );
    if (!activeEnrollment) {
      res.status(403).json({
        error: 'ENROLLMENT_REQUIRED',
        message: 'Active enrollment is required to record course learning progress.',
      });
      return;
    }

    // Verify the lesson belongs to this course before recording its completion.
    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ error: 'COURSE_NOT_FOUND', message: 'Course not found.' });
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
      const assessments = await repo.getAssessmentsByCourseId(courseId, false);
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

    const enrollment = await repo.updateProgress(courseId, learnerId, lessonId);

    if (!enrollment) {
      res.status(404).json({ message: 'Enrollment record not found' });
      return;
    }

    res.json({ message: 'Progress updated', enrollment });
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
    if (!isEnrolled && req.user?.activeRole !== 'PLATFORM_ADMIN') {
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
router.get('/:id/announcements', validateParams(identifierParamsSchema), validateQuery(emptyQuerySchema), async (req: Request, res: Response) => {
  try {
    const announcements = await CourseAnnouncementModel.find({ courseId: req.params.id as string })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    res.json({ announcements });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to fetch announcements', error: err.message });
  }
});

// POST /api/courses/:id/announcements - Publish faculty course announcement (LRN-07)
router.post('/:id/announcements', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(courseAnnouncementSchema), async (req: AuthRequest, res: Response) => {
  try {
    const courseId = req.params.id as string;
    const authorId = req.user?.id || '';
    const authorName = req.user?.fullName || 'Faculty Instructor';
    const { title, content } = req.body;

    if (!title?.trim() || !content?.trim()) {
      res.status(400).json({ message: 'Announcement title and content are required' });
      return;
    }

    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    // Authorization: Instructors can only post to their own courses, Institution Admin to their institution's courses
    if (req.user?.activeRole === 'INSTRUCTOR' && course.instructorId !== req.user.id && req.user.globalRole !== 'PLATFORM_SUPERADMIN') {
      res.status(403).json({ message: 'Forbidden: You can only publish announcements for courses you instruct.' });
      return;
    }
    if (req.user?.activeRole === 'INSTITUTION_ADMIN' && course.tenantId !== req.user.institutionId && req.user.globalRole !== 'PLATFORM_SUPERADMIN') {
      res.status(403).json({ message: 'Forbidden: You cannot post announcements for another institution.' });
      return;
    }

    const announcement = await CourseAnnouncementModel.create({
      id: `ann-${uuidv4().slice(0, 8)}`,
      courseId,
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
