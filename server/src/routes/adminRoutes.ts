import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { repo } from '../data/dbRepository';
import { AdmissionModel, CourseModel, EnrollmentModel, UserModel } from '../models';
import { getTenantContext } from '../middleware/tenant';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import {
  adminAdmissionsQuerySchema,
  adminCreateUserSchema,
  adminEnrollmentStatusSchema,
  adminManualEnrollmentSchema,
  admissionStatusSchema,
  emptyQuerySchema,
  identifierParamsSchema,
} from '../validation/schemas';

const router = Router();

// GET /api/admin/metrics - System Overview & KPI Metrics (Platform Super Admin Protected)
router.get('/metrics', requireAuth, requireRole('PLATFORM_ADMIN'), validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN';
    const context = getTenantContext();
    const headerTenantId =
      typeof req.headers['x-tenant-id'] === 'string' ? req.headers['x-tenant-id'].trim() : '';
    if (!isPlatformAdmin && ((headerTenantId && headerTenantId !== req.user?.institutionId) || (context.tenantId && context.tenantId !== req.user?.institutionId))) {
      res.status(403).json({
        message: 'Forbidden: You cannot access administrative metrics for another organization.',
      });
      return;
    }
    const effectiveTenantId = isPlatformAdmin ? context.tenantId : req.user?.institutionId || null;

    const allTenants = await repo.getTenants();
    const visibleTenants = isPlatformAdmin
      ? allTenants
      : allTenants.filter(t => t.id === effectiveTenantId);

    const users = await repo.getUsers();
    const courses = await repo.getCourses({}, effectiveTenantId);
    const auditLogs = await repo.getAuditLogs(effectiveTenantId);

    const pendingInstitutions = visibleTenants.filter(t => t.status === 'PENDING_VERIFICATION').length;
    const verifiedInstitutions = visibleTenants.filter(t => t.status === 'VERIFIED').length;
    const scopedUsers = isPlatformAdmin ? users : users.filter(u => u.institutionId === effectiveTenantId);
    const activeLearners = scopedUsers.filter(u => u.activeRole === 'STUDENT').length;

    res.json({
      metrics: {
        totalInstitutions: visibleTenants.length,
        pendingInstitutions,
        verifiedInstitutions,
        totalUsers: scopedUsers.length,
        usersGrowthPct: 0,
        totalCourses: courses.length,
        coursesGrowthPct: 0,
        activeLearners,
        learnersGrowthPct: 0,
      },
      allInstitutions: visibleTenants,
      recentInstitutions: visibleTenants,
      recentActivities: auditLogs.slice(0, 10),
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving admin metrics', error: err.message });
  }
});

// GET /api/admin/admissions - Student Admission Requests with strict tenant isolation (Protected)
router.get('/admissions', requireAuth, requireRole('PLATFORM_ADMIN', 'INSTITUTION_ADMIN'), validateQuery(adminAdmissionsQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const { institutionId, status } = req.query;
    const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN';
    const userInstitutionId = req.user?.institutionId;
    const context = getTenantContext();

    let targetTenantId: string | undefined = undefined;

    if (isPlatformAdmin) {
      targetTenantId = (institutionId as string) || context.tenantId || undefined;
    } else {
      // Non-platform admin is strictly confined to their own institution
      if (institutionId && institutionId !== userInstitutionId) {
        res.status(403).json({ message: 'Forbidden: You cannot inspect admission requests of another institution.' });
        return;
      }
      targetTenantId = userInstitutionId || undefined;
    }

    const admissions = await repo.getAdmissions({
      institutionId: targetTenantId,
      status: status as string,
    }, targetTenantId);

    res.json({ admissions });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving admissions', error: err.message });
  }
});

// PATCH /api/admin/admissions/:id/status - Approve or reject student application
router.patch('/admissions/:id/status', requireAuth, requireRole('INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(admissionStatusSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { status, remarks } = req.body;
    const validStatuses = ['ACCEPTED', 'REJECTED', 'PENDING'];

    if (!validStatuses.includes(status)) {
      res.status(400).json({ message: `Status must be one of: ${validStatuses.join(', ')}` });
      return;
    }

    const admissions = await repo.getAdmissions();
    const admission = admissions.find(a => a.id === req.params.id);

    if (!admission) {
      res.status(404).json({ message: 'Admission application not found' });
      return;
    }

    // Cross-tenant protection: Institution Admin can only decide on their own institution's applications
    if (req.user?.activeRole === 'INSTITUTION_ADMIN' && req.user.institutionId !== admission.institutionId) {
      res.status(403).json({ message: 'Forbidden: You cannot modify admissions for another institution.' });
      return;
    }

    admission.status = status;
    admission.remarks = remarks;

    if (repo.isMongoActive()) {
      await AdmissionModel.findOneAndUpdate(
        { id: admission.id },
        { $set: { status, remarks } }
      );
    }

    await repo.createAuditLog({
      id: `log-${Date.now()}`,
      tenantId: admission.institutionId,
      actorId: req.user?.id || 'admin',
      actorName: req.user?.fullName || 'Academic Officer',
      actorRole: req.user?.activeRole || 'INSTITUTION_ADMIN',
      action: `ADMISSION_${status}`,
      resourceType: 'ADMISSION',
      resourceId: admission.id,
      details: `Student admission ${status}. Candidate: ${admission.studentName}`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: new Date().toISOString(),
    });

    res.json({
      message: `Student admission application has been ${status.toLowerCase()}!`,
      admission,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update admission status', error: err.message });
  }
});

// GET /api/admin/users - Organization-scoped user roster (SuperAdmin sees all/filtered; Company Admin sees own tenant)
router.get('/users', requireAuth, requireRole('PLATFORM_ADMIN', 'INSTITUTION_ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const isSuperAdmin = req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    const requestedTenant = typeof req.query.institutionId === 'string' ? req.query.institutionId : undefined;
    if (!isSuperAdmin && requestedTenant && requestedTenant !== req.user?.institutionId) {
      res.status(403).json({ message: 'Forbidden: Cannot list users belonging to another organization.' });
      return;
    }

    const effectiveTenantId = isSuperAdmin ? requestedTenant : req.user?.institutionId || undefined;
    const roleFilter = typeof req.query.role === 'string' && req.query.role.trim() && req.query.role.trim().toUpperCase() !== 'ALL'
      ? req.query.role.trim().toUpperCase()
      : undefined;
    const searchQuery = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const allUsers = await repo.getUsers();
    const scoped = (effectiveTenantId ? allUsers.filter(u => u.institutionId === effectiveTenantId) : allUsers)
      .filter(u => (!roleFilter || u.activeRole === roleFilter))
      .filter(u =>
        !searchQuery ||
        u.fullName.toLowerCase().includes(searchQuery) ||
        u.email.toLowerCase().includes(searchQuery)
      )
      .map(({ passwordHash, ...safeUser }) => safeUser);

    res.json({ users: scoped });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to fetch organization users', error: err.message });
  }
});

// POST /api/admin/users - Provision Instructor, Student, or Company Admin within an organization
router.post('/users', requireAuth, requireRole('PLATFORM_ADMIN', 'INSTITUTION_ADMIN'), validateBody(adminCreateUserSchema), async (req: AuthRequest, res: Response) => {
  try {
    const isSuperAdmin = req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    const { fullName, email, password, role, institutionId } = req.body;

    if (!isSuperAdmin && institutionId && institutionId !== req.user?.institutionId) {
      res.status(403).json({ message: 'Forbidden: Cannot assign users into another organization.' });
      return;
    }

    if (!isSuperAdmin && role === 'INSTITUTION_ADMIN') {
      res.status(403).json({ message: 'Only Super Administrators may provision additional Organization Administrators.' });
      return;
    }

    const existing = await repo.getUserByEmail(email);
    if (existing) {
      res.status(409).json({ message: 'A user with this email address already exists.' });
      return;
    }

    const targetTenantId = isSuperAdmin ? (institutionId || null) : (req.user?.institutionId || null);
    const passwordHash = await bcrypt.hash(password || `Edu@${uuidv4().slice(0, 8)}!`, 12);

    const createdUser = await repo.createUser({
      id: `user-${uuidv4().slice(0, 8)}`,
      email,
      passwordHash,
      fullName,
      globalRole: 'STANDARD_USER',
      activeRole: role,
      authorizedRoles: [role],
      institutionId: targetTenantId,
      tokenVersion: 0,
      security: {
        isEmailVerified: true,
        twoFactorEnabled: false,
      },
      createdAt: new Date().toISOString(),
    });

    const { passwordHash: _omit, ...safeUser } = createdUser;
    res.status(201).json({ message: `Provisioned ${role.toLowerCase()} cleanly.`, user: safeUser });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to create organization user', error: err.message });
  }
});

// GET /api/admin/enrollments - Organization-scoped enrollment roster
router.get('/enrollments', requireAuth, requireRole('PLATFORM_ADMIN', 'INSTITUTION_ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const isSuperAdmin = req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    const requestedTenant = typeof req.query.institutionId === 'string' ? req.query.institutionId.trim() : undefined;
    if (!isSuperAdmin && requestedTenant && requestedTenant !== req.user?.institutionId) {
      res.status(403).json({ message: 'Forbidden: Cannot list enrollments belonging to another organization.' });
      return;
    }
    const filter: Record<string, any> = isSuperAdmin
      ? requestedTenant
        ? { tenantId: requestedTenant }
        : {}
      : { tenantId: req.user?.institutionId || null };

    const courseIdFilter = typeof req.query.courseId === 'string' ? req.query.courseId.trim() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    if (courseIdFilter) filter.courseId = courseIdFilter;
    if (statusFilter && statusFilter !== 'ALL') filter.status = statusFilter;

    const rawPage = typeof req.query.page === 'string' ? parseInt(req.query.page, 10) : 1;
    const rawLimit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 200;
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 200;
    const skip = (page - 1) * limit;

    const queryChain: any = EnrollmentModel.find(filter).sort({ enrolledAt: -1 });
    const skippedChain: any = typeof queryChain.skip === 'function' ? queryChain.skip(skip) : queryChain;
    const limitedChain: any = typeof skippedChain.limit === 'function' ? skippedChain.limit(limit) : skippedChain;
    const enrollments = await limitedChain.lean();
    const total =
      typeof (EnrollmentModel as any).countDocuments === 'function'
        ? await EnrollmentModel.countDocuments(filter).catch(() => enrollments.length)
        : enrollments.length;

    if (enrollments.length === 0) {
      res.json({
        enrollments,
        pagination: { page, limit, total, hasMore: false },
      });
      return;
    }

    let usersById = new Map<string, { id: string; fullName: string; email: string }>();
    let coursesById = new Map<string, { id: string; title: string }>();

    const learnerIds = [...new Set(enrollments.map((e: any) => e.learnerId).filter(Boolean))];
    const courseIds = [...new Set(enrollments.map((e: any) => e.courseId).filter(Boolean))];

    if (learnerIds.length > 0 && (mongoose.connection.readyState === 1 || Object.prototype.hasOwnProperty.call(UserModel, 'find'))) {
      const userDocs = await UserModel.find({ id: { $in: learnerIds } }).select('id fullName email').lean();
      usersById = new Map((userDocs as any[]).map(u => [u.id, { id: u.id, fullName: u.fullName, email: u.email }]));
    }
    if (courseIds.length > 0 && (mongoose.connection.readyState === 1 || Object.prototype.hasOwnProperty.call(CourseModel, 'find'))) {
      const courseDocs = await CourseModel.find({ id: { $in: courseIds } }).select('id title').lean();
      coursesById = new Map((courseDocs as any[]).map(c => [c.id, { id: c.id, title: c.title }]));
    }

    const hydrated = enrollments.map((e: any) => ({
      ...e,
      student: e.student || usersById.get(e.learnerId) || null,
      course: e.course || coursesById.get(e.courseId) || null,
    }));

    res.json({
      enrollments: hydrated,
      pagination: {
        page,
        limit,
        total,
        hasMore: skip + hydrated.length < total,
      },
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to list enrollments', error: err.message });
  }
});

// POST /api/admin/enrollments - Manually assign/enroll a student into an organization course
router.post('/enrollments', requireAuth, requireRole('PLATFORM_ADMIN', 'INSTITUTION_ADMIN'), validateBody(adminManualEnrollmentSchema), async (req: AuthRequest, res: Response) => {
  try {
    const isSuperAdmin = req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    const { courseId, learnerId, learnerEmail, status } = req.body;

    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Target course not found' });
      return;
    }

    if (!isSuperAdmin && course.tenantId && req.user?.institutionId !== course.tenantId) {
      res.status(403).json({ message: 'Forbidden: Cannot enroll learners into another organization course.' });
      return;
    }

    const user = learnerId
      ? await repo.getUserById(learnerId)
      : await repo.getUserByEmail(learnerEmail || '');

    if (!user) {
      res.status(404).json({ message: 'Target learner account not found' });
      return;
    }

    const existing = await EnrollmentModel.findOne({ courseId: course.id, learnerId: user.id }).lean() as any;
    if (existing) {
      const updated = await EnrollmentModel.findOneAndUpdate(
        { id: existing.id },
        { $set: { status } },
        { new: true }
      ).lean();
      res.json({ message: 'Enrollment status updated.', enrollment: updated });
      return;
    }

    const created = await repo.createEnrollment({
      id: `enr-${uuidv4().slice(0, 8)}`,
      courseId: course.id,
      learnerId: user.id,
      tenantId: course.tenantId || user.institutionId || null,
      status: status || 'ENROLLED',
      enrolledAt: new Date().toISOString(),
      progressPercentage: 0,
      completedLessonIds: [],
    });

    res.status(201).json({ message: `Enrolled ${user.fullName} into ${course.title}.`, enrollment: created });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to assign manual enrollment', error: err.message });
  }
});

// PATCH /api/admin/enrollments/:id/status - Manage enrollment lifecycle (Active/Completed/Cancelled/Expired)
router.patch('/enrollments/:id/status', requireAuth, requireRole('PLATFORM_ADMIN', 'INSTITUTION_ADMIN'), validateParams(identifierParamsSchema), validateBody(adminEnrollmentStatusSchema), async (req: AuthRequest, res: Response) => {
  try {
    const isSuperAdmin = req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    const existing = await EnrollmentModel.findOne({ id: req.params.id as string }).lean() as any;
    if (!existing) {
      res.status(404).json({ message: 'Enrollment record not found' });
      return;
    }

    if (!isSuperAdmin && existing.tenantId && req.user?.institutionId !== existing.tenantId) {
      res.status(403).json({ message: 'Forbidden: Cannot modify enrollments belonging to another organization.' });
      return;
    }

    const updated = await EnrollmentModel.findOneAndUpdate(
      { id: existing.id },
      { $set: { status: req.body.status } },
      { new: true }
    ).lean();

    res.json({ message: `Enrollment updated to ${req.body.status}.`, enrollment: updated });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update enrollment status', error: err.message });
  }
});

export default router;
