import { Router, Response } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { repo } from '../data/dbRepository';
import { cacheService } from '../cache/cacheService';
import { isDisallowedPrimaryCourse } from '../services/primaryScopeCleanup';
import { validateBody, validateParams } from '../middleware/validate';
import {
  courseIdParamsSchema,
  curriculumApprovalSchema,
  identifierParamsSchema,
  principalAnnouncementSchema,
  studentInterventionSchema,
} from '../validation/schemas';
import {
  UserModel,
  CourseModel,
  EnrollmentModel,
  StudentInterventionModel,
  InstitutionalAnnouncementModel,
  AuditLogModel,
} from '../models';

const router = Router();

function requirePrincipalLeadership(req: AuthRequest, res: Response, next: Function) {
  const isSuperAdmin = req.user?.globalRole === 'PLATFORM_SUPERADMIN';
  const isInstitutionAdmin =
    req.user?.activeRole === 'INSTITUTION_ADMIN' &&
    Boolean(req.user?.institutionId) &&
    (!Array.isArray(req.user?.authorizedRoles) || req.user.authorizedRoles.includes('INSTITUTION_ADMIN'));

  if (!isSuperAdmin && !isInstitutionAdmin) {
    res.status(403).json({ message: 'Forbidden: Requires Institutional Principal or Administrative Authority' });
    return;
  }
  next();
}

function hasTenantAccess(req: AuthRequest, resourceTenantId?: string | null): boolean {
  if (req.user?.globalRole === 'PLATFORM_SUPERADMIN') return true;
  if (!req.user?.institutionId || !resourceTenantId) return false;
  return req.user.institutionId === resourceTenantId;
}

// ============================================================================
// 1. GET /api/principal/overview - Executive summary of institutional health
// ============================================================================
router.get('/overview', requireAuth, requirePrincipalLeadership, async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = req.user?.institutionId || null;
    const query = institutionId ? { institutionId } : {};
    const courseQuery = institutionId ? { tenantId: institutionId } : {};

    const [
      totalTeachers,
      totalStudents,
      totalCourses,
      pendingApprovals,
      activeInterventions,
      tenantRecord,
    ] = await Promise.all([
      UserModel.countDocuments({ ...query, activeRole: 'INSTRUCTOR' }),
      UserModel.countDocuments({ ...query, activeRole: 'STUDENT' }),
      CourseModel.countDocuments(courseQuery),
      CourseModel.countDocuments({ ...courseQuery, approvalStatus: { $in: ['UNDER_PRINCIPAL_REVIEW', 'DRAFT'] } }),
      StudentInterventionModel.countDocuments({ ...(institutionId ? { tenantId: institutionId } : {}), status: { $ne: 'RESOLVED' } }),
      institutionId ? repo.getTenantById(institutionId).catch(() => null) : Promise.resolve(null),
    ]);

    res.json({
      overview: {
        tenantId: institutionId,
        totalTeachers,
        totalStudents,
        totalCourses,
        pendingApprovals,
        activeInterventions,
        academicTerm: 'Academic Year 2026/2027 — Semester 1',
        institutionName:
          tenantRecord?.name ||
          (req.user?.institutionId ? `Institution #${req.user.institutionId}` : 'EduSphere Unified Academic System'),
      },
    });
  } catch (error: any) {
    console.error('[Principal] Error loading overview:', error);
    res.status(500).json({ message: 'Failed to load executive overview' });
  }
});

// ============================================================================
// 2. Curriculum Oversight: Review Queue & Approval/Rejection Gate
// ============================================================================
router.get('/curriculum/review-queue', requireAuth, requirePrincipalLeadership, async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = req.user?.institutionId || null;
    const query: any = institutionId ? { tenantId: institutionId } : {};

    const courses = await CourseModel.find(query)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ courses: courses.filter((c: any) => !isDisallowedPrimaryCourse(c)) });
  } catch (error: any) {
    console.error('[Principal] Error fetching curriculum queue:', error);
    res.status(500).json({ message: 'Failed to retrieve curriculum review queue' });
  }
});

router.patch(
  '/curriculum/:courseId/approval',
  requireAuth,
  requirePrincipalLeadership,
  validateParams(courseIdParamsSchema),
  validateBody(curriculumApprovalSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const { courseId } = req.params;
      const { action, remarks } = req.body;

      const course = await CourseModel.findOne({ id: courseId });
      if (!course) {
        res.status(404).json({ message: 'Course not found' });
        return;
      }

      if (!hasTenantAccess(req, course.tenantId)) {
        res.status(403).json({
          message: 'Forbidden: You cannot review or modify curriculum belonging to another institution.',
        });
        return;
      }

      if (action === 'APPROVE') {
        course.approvalStatus = 'APPROVED';
        course.isPublished = true;
        course.approvedBy = req.user?.id;
        course.approvalRemarks = remarks || 'Curriculum approved by Principal for academic distribution.';
        course.reviewedAt = new Date().toISOString();
      } else {
        course.approvalStatus = 'REJECTED';
        course.isPublished = false;
        course.approvalRemarks = remarks || 'Curriculum changes requested by Principal.';
        course.reviewedAt = new Date().toISOString();
      }

      await course.save();
      await cacheService.invalidateByTag('courses:catalog');

      await AuditLogModel.create({
        id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        tenantId: course.tenantId || req.user?.institutionId || null,
        actorId: req.user?.id || 'admin',
        actorName: req.user?.fullName || 'Principal',
        actorRole: 'PRINCIPAL',
        action: action === 'APPROVE' ? 'APPROVE_COURSE_CURRICULUM' : 'REJECT_COURSE_CURRICULUM',
        resourceType: 'COURSE',
        resourceId: course.id,
        details: `Principal ${action} curriculum for course "${course.title}": ${remarks || 'No remarks'}`,
        ipAddress: req.ip || '127.0.0.1',
        timestamp: new Date().toISOString(),
      });

      res.json({
        message: `Course curriculum successfully ${action === 'APPROVE' ? 'approved and published' : 'returned for revisions'}`,
        course,
      });
    } catch (error: any) {
      console.error('[Principal] Error modifying course approval:', error);
      res.status(500).json({ message: 'Failed to update course approval status' });
    }
  }
);

// ============================================================================
// 3. Teacher Supervision & Workload Audit
// ============================================================================
router.get('/teachers/supervision', requireAuth, requirePrincipalLeadership, async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = req.user?.institutionId || null;
    const query: any = { activeRole: 'INSTRUCTOR' };
    if (institutionId) query.institutionId = institutionId;

    const instructors = await UserModel.find(query)
      .select('id fullName email institutionId avatarUrl createdAt')
      .lean();

    const facultyAudit = await Promise.all(
      instructors.map(async (ins: any) => {
        const courseFilter: Record<string, any> = { instructorId: ins.id };
        if (institutionId) {
          courseFilter.tenantId = institutionId;
        }
        const courses = await CourseModel.find(courseFilter).lean();
        const courseIds = courses.map(c => c.id);

        const enrollmentsCount = courseIds.length > 0
          ? await EnrollmentModel.countDocuments({ courseId: { $in: courseIds } })
          : 0;
        const avgRating = courses.length > 0
          ? Number((courses.reduce((sum, c) => sum + (c.rating || 5.0), 0) / courses.length).toFixed(1))
          : 5.0;

        return {
          id: ins.id,
          fullName: ins.fullName,
          email: ins.email,
          avatarUrl: ins.avatarUrl,
          coursesCount: courses.length,
          totalEnrolledStudents: enrollmentsCount,
          averageRating: avgRating,
          status: 'ACTIVE_FACULTY',
          courses: courses.map(c => ({ id: c.id, title: c.title, approvalStatus: c.approvalStatus, enrolled: c.enrolledCount })),
        };
      })
    );

    res.json({ teachers: facultyAudit });
  } catch (error: any) {
    console.error('[Principal] Error auditing teachers:', error);
    res.status(500).json({ message: 'Failed to load faculty supervision audit' });
  }
});

// ============================================================================
// 4. Student Academic Interventions & At-Risk Analytics
// ============================================================================
router.get('/students/at-risk', requireAuth, requirePrincipalLeadership, async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = req.user?.institutionId || null;
    const courseQuery = institutionId ? { tenantId: institutionId } : {};
    const institutionCourses = await CourseModel.find(courseQuery).select('id title').lean();
    const courseIds = institutionCourses.map(c => c.id);

    const enrollments = courseIds.length > 0
      ? await EnrollmentModel.find({
          courseId: { $in: courseIds },
          status: { $ne: 'COMPLETED' },
        }).lean()
      : [];

    const learnerIds = Array.from(new Set(enrollments.map(e => e.learnerId)));
    const learners = learnerIds.length > 0
      ? await UserModel.find({ id: { $in: learnerIds } })
          .select('id fullName email avatarUrl')
          .lean()
      : [];
    const learnerMap = new Map(learners.map(l => [l.id, l]));

    const atRiskStudents: any[] = [];

    for (const enr of enrollments) {
      const student = learnerMap.get(enr.learnerId);
      if (!student) continue;

      const progress = enr.progressPercentage || 0;
      const grade = enr.finalGrade;

      let riskLevel: 'HIGH' | 'MEDIUM' | null = null;
      let primaryReason = '';

      if (typeof grade === 'number' && grade < 60) {
        riskLevel = 'HIGH';
        primaryReason = `Failing current coursework with score of ${grade}%`;
      } else if (progress < 25) {
        riskLevel = 'MEDIUM';
        primaryReason = `Low course engagement (${progress}% completion)`;
      }

      if (riskLevel) {
        atRiskStudents.push({
          studentId: student.id,
          studentName: student.fullName,
          studentEmail: student.email,
          courseId: enr.courseId,
          progressPercentage: progress,
          currentGrade: grade,
          riskLevel,
          primaryReason,
        });
      }
    }

    res.json({ atRiskStudents: atRiskStudents.slice(0, 30) });
  } catch (error: any) {
    console.error('[Principal] Error finding at risk students:', error);
    res.status(500).json({ message: 'Failed to generate academic at-risk report' });
  }
});

router.get('/students/interventions', requireAuth, requirePrincipalLeadership, async (req: AuthRequest, res: Response) => {
  try {
    const interventions = await StudentInterventionModel.find({
      ...(req.user?.institutionId ? { tenantId: req.user.institutionId } : {}),
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ interventions });
  } catch (error: any) {
    console.error('[Principal] Error fetching interventions:', error);
    res.status(500).json({ message: 'Failed to load intervention records' });
  }
});

router.post(
  '/students/interventions',
  requireAuth,
  requirePrincipalLeadership,
  validateBody(studentInterventionSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const { studentId, reason, interventionType, notes } = req.body;

      const student: any = await UserModel.findOne({ id: studentId }).lean();
      if (!student) {
        res.status(404).json({ message: 'Student not found' });
        return;
      }

      if (
        req.user?.globalRole !== 'PLATFORM_SUPERADMIN' &&
        req.user?.institutionId &&
        student.institutionId !== req.user.institutionId
      ) {
        res.status(403).json({
          message: 'Forbidden: Cannot create academic interventions for learners outside your institution.',
        });
        return;
      }

      const intervention = await StudentInterventionModel.create({
        id: `int-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        studentId: student.id,
        studentName: student.fullName,
        tenantId: req.user?.institutionId || student.institutionId || 'general',
        reportedBy: req.user?.id || 'principal',
        reason,
        interventionType: interventionType || 'ACADEMIC_COUNSELING',
        status: 'OPEN',
        notes,
        createdAt: new Date().toISOString(),
      });

      res.status(201).json({
        message: 'Student academic intervention case opened',
        intervention,
      });
    } catch (error: any) {
      console.error('[Principal] Error creating intervention:', error);
      res.status(500).json({ message: 'Failed to create intervention record' });
    }
  }
);

router.patch(
  '/students/interventions/:id/resolve',
  requireAuth,
  requirePrincipalLeadership,
  validateParams(identifierParamsSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const intervention = await StudentInterventionModel.findOne({ id });
      if (!intervention) {
        res.status(404).json({ message: 'Intervention record not found' });
        return;
      }

      if (!hasTenantAccess(req, intervention.tenantId)) {
        res.status(403).json({
          message: 'Forbidden: Cannot resolve an intervention case belonging to another institution.',
        });
        return;
      }

      intervention.status = 'RESOLVED';
      intervention.resolvedAt = new Date().toISOString();
      await intervention.save();

      res.json({ message: 'Intervention case marked as resolved', intervention });
    } catch (error: any) {
      console.error('[Principal] Error resolving intervention:', error);
      res.status(500).json({ message: 'Failed to resolve intervention' });
    }
  }
);

// ============================================================================
// 5. Institutional Announcements (Campus Students & Faculty Only)
// ============================================================================
router.post(
  '/announcements',
  requireAuth,
  requirePrincipalLeadership,
  validateBody(principalAnnouncementSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const { title, content, priority, targetAudience } = req.body;

      const announcement = await InstitutionalAnnouncementModel.create({
        id: `ann-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        tenantId: req.user?.institutionId || 'general',
        authorId: req.user?.id || 'principal',
        authorName: req.user?.fullName || 'Principal',
        authorTitle: 'Principal',
        title: title.trim(),
        content: content.trim(),
        priority: priority || 'NORMAL',
        targetAudience: targetAudience || 'ALL',
        createdAt: new Date().toISOString(),
      });

      try {
        const { eventBus } = await import('../events/eventBus');
        eventBus.publish('PRINCIPAL_ANNOUNCEMENT', announcement.id, announcement);
      } catch {
        // non-fatal event bus publish error
      }

      res.status(201).json({
        message: 'Institutional announcement published',
        announcement,
      });
    } catch (error: any) {
      console.error('[Principal] Error creating announcement:', error);
      res.status(500).json({ message: 'Failed to post announcement' });
    }
  }
);

export default router;
