import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { repo } from '../data/dbRepository';
import {
  CertificateModel,
  CourseModel,
  EnrollmentModel,
  InstructorBalanceModel,
  InstructorPayoutProfileModel,
  JournalTransactionModel,
  LedgerEntryModel,
  MigrationExceptionModel,
  MigrationRunModel,
  OrderItemModel,
  OrderModel,
  PayoutModel,
  RefundModel,
  SupportTicketModel,
  TransactionModel,
  UserModel,
} from '../models';
import { cacheService } from '../cache/cacheService';
import { eventBus } from '../events/eventBus';
import { isDisallowedPrimaryCourse } from '../services/primaryScopeCleanup';
import {
  ICourse,
  IInstructorPayoutProfile,
  IJournalTransaction,
  ILedgerEntry,
  IOrder,
  IOrderItem,
  IPayout,
  IRefund,
  ITransaction,
  UserRole,
} from '../types';
import { ledgerService } from '../services/ledgerService';
import { paymentService } from '../services/paymentService';
import { getPaymentRailCapabilities } from '../services/paymentGatewayAdapter';
import { requireAuth, requireAdmin, AuthRequest, isAdminRole, isLearnerRole } from '../middleware/auth';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import { dispatchPersistentNotification } from './notificationRoutes';
import {
  adminCertificatesQuerySchema,
  adminCoursesQuerySchema,
  adminCreateUserSchema,
  adminEnrollmentStatusSchema,
  adminFinancialListQuerySchema,
  adminInstructorKycSchema,
  adminManualEnrollmentSchema,
  adminPayoutFailSchema,
  adminPayoutSettleSchema,
  adminRejectReasonSchema,
  adminRemarksSchema,
  adminSupportTicketUpdateSchema,
  adminSupportTicketsQuerySchema,
  adminUserStatusUpdateSchema,
  adminUsersQuerySchema,
  courseModerationSchema,
  emptyQuerySchema,
  identifierParamsSchema,
  instructorApplicationReviewSchema,
  instructorApplicationsQuerySchema,
} from '../validation/schemas';

const router = Router();

// GET /api/admin/metrics - Unified Marketplace Admin Overview & KPI Metrics (requireAdmin Protected)
router.get('/metrics', requireAuth, requireAdmin, validateQuery(emptyQuerySchema), async (_req: AuthRequest, res: Response) => {
  try {
    const [users, courses, auditLogs, instructorApps] = await Promise.all([
      repo.getUsers(),
      repo.getCourses({ includeUnpublished: true }),
      repo.getAuditLogs(),
      repo.getInstructorApplications({ status: 'PENDING' }).catch(() => []),
    ]);

    const visibleCourses = courses.filter((c) => !isDisallowedPrimaryCourse(c));
    const totalLearners = users.filter((u) => isLearnerRole(u.activeRole)).length;
    const totalInstructors = users.filter(
      (u) => u.activeRole === 'INSTRUCTOR' || (Array.isArray(u.authorizedRoles) && u.authorizedRoles.includes('INSTRUCTOR'))
    ).length;
    const pendingCourseReviews = visibleCourses.filter((c) =>
      ['PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW'].includes(c.approvalStatus || '')
    ).length;
    const publishedCourses = visibleCourses.filter((c) => c.isPublished).length;

    const [openSupportTickets, openRefunds, pendingPayouts, totalEnrollments] = await Promise.all([
      SupportTicketModel.countDocuments({ status: 'OPEN' }).catch(() => 0),
      RefundModel.countDocuments({ status: 'REQUESTED' }).catch(() => 0),
      PayoutModel.countDocuments({ status: { $in: ['REQUESTED', 'APPROVED'] } }).catch(() => 0),
      EnrollmentModel.countDocuments({}).catch(() => 0),
    ]);

    res.json({
      metrics: {
        totalUsers: users.length,
        totalLearners,
        totalInstructors,
        totalCourses: visibleCourses.length,
        publishedCourses,
        pendingCourseReviews,
        pendingInstructorApps: instructorApps.length,
        openSupportTickets,
        openRefunds,
        pendingPayouts,
        totalEnrollments,
        activeLearners: totalLearners,
      },
      recentActivities: auditLogs.slice(0, 25),
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving marketplace admin metrics', error: err.message });
  }
});

// GET /api/admin/users - Platform User & Role Review Directory (requireAdmin Protected)
router.get('/users', requireAuth, requireAdmin, validateQuery(adminUsersQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const roleFilter = typeof req.query.role === 'string' && req.query.role.trim() && req.query.role.trim().toUpperCase() !== 'ALL'
      ? req.query.role.trim().toUpperCase()
      : undefined;
    const accountStatusFilter = typeof req.query.accountStatus === 'string' && req.query.accountStatus !== 'ALL'
      ? req.query.accountStatus
      : undefined;
    const migratedOnly = req.query.migratedOnly === 'true';
    const searchQuery = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));

    const allUsers = await repo.getUsers();
    const filtered = allUsers
      .filter((u: any) => {
        if (!roleFilter) return true;
        const authRoles = Array.isArray(u.authorizedRoles) ? u.authorizedRoles : [];
        return u.activeRole === roleFilter || authRoles.includes(roleFilter);
      })
      .filter((u: any) => !accountStatusFilter || (u.accountStatus || 'ACTIVE') === accountStatusFilter)
      .filter((u: any) => !migratedOnly || Boolean(u.migratedFromRole))
      .filter((u: any) =>
        !searchQuery ||
        u.fullName.toLowerCase().includes(searchQuery) ||
        u.email.toLowerCase().includes(searchQuery)
      )
      .map(({ passwordHash, ...safeUser }: any) => safeUser);

    const total = filtered.length;
    const start = (page - 1) * limit;
    res.json({
      users: filtered.slice(start, start + limit),
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to load marketplace users', error: err.message });
  }
});

// POST /api/admin/users - Provision Learner or Instructor account cleanly
router.post('/users', requireAuth, requireAdmin, validateBody(adminCreateUserSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { fullName, email, password, role } = req.body;
    const normalizedRole: UserRole = role === 'INSTRUCTOR' ? 'INSTRUCTOR' : 'LEARNER';
    const authorizedRoles: UserRole[] = normalizedRole === 'INSTRUCTOR' ? ['LEARNER', 'INSTRUCTOR'] : ['LEARNER'];

    const existing = await repo.getUserByEmail(email);
    if (existing) {
      res.status(409).json({ message: 'A user with this email address already exists.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password || `Edu@${uuidv4().slice(0, 8)}!`, 12);

    const createdUser = await repo.createUser({
      id: `user-${uuidv4().slice(0, 8)}`,
      email,
      passwordHash,
      fullName,
      globalRole: 'STANDARD_USER',
      activeRole: normalizedRole,
      authorizedRoles,
      accountStatus: 'ACTIVE',
      institutionId: null,
      tokenVersion: 0,
      security: {
        isEmailVerified: true,
        twoFactorEnabled: false,
      },
      createdAt: new Date().toISOString(),
    });

    const { passwordHash: _omit, ...safeUser } = createdUser;
    res.status(201).json({ message: `Provisioned ${normalizedRole.toLowerCase()} cleanly.`, user: safeUser });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to create marketplace user', error: err.message });
  }
});

// PATCH /api/admin/users/:id/status - Suspend, disable, or reactivate user account (auto-revokes JWT sessions on suspend/disable)
router.patch(
  '/users/:id/status',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  validateBody(adminUserStatusUpdateSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = String(req.params.id);
      const { accountStatus, remarks } = req.body;

      if (userId === req.user?.id && accountStatus !== 'ACTIVE') {
        res.status(409).json({ message: 'You cannot suspend or disable your own administrator session.' });
        return;
      }

      const target = await repo.getUserById(userId);
      if (!target) {
        res.status(404).json({ message: 'User account not found.' });
        return;
      }

      const bumpToken = accountStatus !== 'ACTIVE';
      const updated = await UserModel.findOneAndUpdate(
        { id: userId },
        {
          $set: { accountStatus },
          ...(bumpToken ? { $inc: { tokenVersion: 1 } } : {}),
        },
        { new: true }
      ).lean<any>();

      await repo.createAuditLog({
        id: `log-${uuidv4().slice(0, 8)}`,
        tenantId: null,
        actorId: req.user?.id || 'ADMIN',
        actorName: req.user?.fullName || 'Platform Administrator',
        actorRole: req.user?.activeRole || 'ADMIN',
        action: 'USER_ACCOUNT_STATUS_UPDATED',
        resourceType: 'USER',
        resourceId: userId,
        details: `Updated user ${target.email} status to ${accountStatus}.${remarks ? ` Remarks: ${remarks}` : ''}`,
        ipAddress: req.ip || '127.0.0.1',
        timestamp: new Date().toISOString(),
      });

      const { passwordHash: _omit, ...safeUser } = updated || target;
      res.json({ message: `User status updated to ${accountStatus}.`, user: safeUser });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to update user account status', error: err.message });
    }
  }
);

// GET /api/admin/enrollments - Global marketplace enrollment directory
router.get('/enrollments', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const filter: Record<string, any> = {};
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

// POST /api/admin/enrollments - Manually assign/enroll a learner into a marketplace course
router.post('/enrollments', requireAuth, requireAdmin, validateBody(adminManualEnrollmentSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { courseId, learnerId, learnerEmail, status } = req.body;

    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Target course not found' });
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
      tenantId: null,
      source: 'ADMIN_GRANT',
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

// PATCH /api/admin/enrollments/:id/status - Manage enrollment lifecycle
router.patch('/enrollments/:id/status', requireAuth, requireAdmin, validateParams(identifierParamsSchema), validateBody(adminEnrollmentStatusSchema), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await EnrollmentModel.findOne({ id: req.params.id as string }).lean() as any;
    if (!existing) {
      res.status(404).json({ message: 'Enrollment record not found' });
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

// GET /api/admin/support-tickets - Marketplace support queue
router.get('/support-tickets', requireAuth, requireAdmin, validateQuery(adminSupportTicketsQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const statusFilter = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status : undefined;
    const categoryFilter = typeof req.query.category === 'string' && req.query.category !== 'ALL' ? req.query.category : undefined;
    const query: Record<string, unknown> = {};
    if (statusFilter) query.status = statusFilter;
    if (categoryFilter) query.category = categoryFilter;

    const tickets = await SupportTicketModel.find(query).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ tickets });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to fetch support tickets', error: err.message });
  }
});

// PATCH /api/admin/support-tickets/:id - Update support ticket workflow state
router.patch('/support-tickets/:id', requireAuth, requireAdmin, validateParams(identifierParamsSchema), validateBody(adminSupportTicketUpdateSchema), async (req: AuthRequest, res: Response) => {
  try {
    const ticketId = String(req.params.id);
    const { status, remarks } = req.body;
    const updated = await SupportTicketModel.findOneAndUpdate(
      { id: ticketId },
      { $set: { status } },
      { new: true }
    ).lean();

    if (!updated) {
      res.status(404).json({ message: 'Support ticket not found.' });
      return;
    }

    await repo.createAuditLog({
      id: `log-${uuidv4().slice(0, 8)}`,
      tenantId: null,
      actorId: req.user?.id || 'ADMIN',
      actorName: req.user?.fullName || 'Platform Administrator',
      actorRole: req.user?.activeRole || 'ADMIN',
      action: 'SUPPORT_TICKET_UPDATED',
      resourceType: 'SUPPORT_TICKET',
      resourceId: ticketId,
      details: `Support ticket ${ticketId} marked ${status}.${remarks ? ` Notes: ${remarks}` : ''}`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: new Date().toISOString(),
    }).catch(() => undefined);

    res.json({ message: `Support ticket updated to ${status}.`, ticket: updated });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update support ticket', error: err.message });
  }
});

// GET /api/admin/certificates - Marketplace certificate registry for oversight and revocation
router.get(
  '/certificates',
  requireAuth,
  requireAdmin,
  validateQuery(adminCertificatesQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));

      let certs = await CertificateModel.find(status ? { status } : {})
        .sort({ issueDate: -1 })
        .limit(limit)
        .lean<any[]>();

      if (search) {
        certs = certs.filter((c) => {
          const hay = `${c.certificateNumber || ''} ${c.learnerName || ''} ${c.courseTitle || ''} ${c.instructorName || ''}`.toLowerCase();
          return hay.includes(search);
        });
      }

      res.json({
        certificates: certs.map(({ learnerId: _l, issuanceKey: _k, ...safe }) => safe),
        total: certs.length,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to load certificates', error: err.message });
    }
  }
);

// GET /api/admin/audit-logs - Unified marketplace compliance & audit log feed
router.get('/audit-logs', requireAuth, requireAdmin, validateQuery(emptyQuerySchema), async (_req: AuthRequest, res: Response) => {
  try {
    const auditLogs = await repo.getAuditLogs();
    res.json({ auditLogs: auditLogs.slice(0, 200) });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to fetch audit logs', error: err.message });
  }
});

// ============================================================================
// PHASE 11: MIGRATION RUNS & QUARANTINE EXCEPTIONS (requireAdmin Protected)
// ============================================================================

// GET /api/admin/migration-runs - List recorded migration executions
router.get('/migration-runs', requireAuth, requireAdmin, validateQuery(emptyQuerySchema), async (_req: AuthRequest, res: Response) => {
  try {
    const runs = await MigrationRunModel.find({}).sort({ startedAt: -1 }).limit(50).lean();
    res.json({ runs });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to load migration runs', error: err.message });
  }
});

// GET /api/admin/migration-exceptions - Review quarantined data migration anomalies
router.get('/migration-exceptions', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.resolutionStatus === 'string' && ['OPEN', 'RESOLVED'].includes(req.query.resolutionStatus.toUpperCase())) {
      filter.resolutionStatus = req.query.resolutionStatus.toUpperCase();
    }
    if (typeof req.query.exceptionCode === 'string' && req.query.exceptionCode.trim()) {
      filter.exceptionCode = req.query.exceptionCode.trim().toUpperCase();
    }
    if (typeof req.query.severity === 'string' && ['INFO', 'WARNING', 'CRITICAL'].includes(req.query.severity.toUpperCase())) {
      filter.severity = req.query.severity.toUpperCase();
    }
    const exceptions = await MigrationExceptionModel.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    res.json({ exceptions });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to load migration exceptions', error: err.message });
  }
});

// PATCH /api/admin/migration-exceptions/:id/resolve - Mark exception reviewed & resolved
router.patch(
  '/migration-exceptions/:id/resolve',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id);
      const updated = await MigrationExceptionModel.findOneAndUpdate(
        { id },
        {
          $set: {
            resolutionStatus: 'RESOLVED',
            resolvedBy: req.user?.id || 'ADMIN',
            resolvedAt: new Date().toISOString(),
          },
        },
        { new: true }
      ).lean();

      if (!updated) {
        res.status(404).json({ message: 'Migration exception not found.' });
        return;
      }

      await repo.createAuditLog({
        id: `log-${uuidv4().slice(0, 8)}`,
        tenantId: null,
        actorId: req.user?.id || 'ADMIN',
        actorName: req.user?.fullName || 'Platform Administrator',
        actorRole: req.user?.activeRole || 'ADMIN',
        action: 'MIGRATION_EXCEPTION_RESOLVED',
        resourceType: 'MIGRATION_EXCEPTION',
        resourceId: id,
        details: `Resolved migration exception ${id}`,
        ipAddress: req.ip || '127.0.0.1',
        timestamp: new Date().toISOString(),
      }).catch(() => undefined);

      res.json({ message: 'Migration exception marked resolved.', exception: updated });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to resolve migration exception', error: err.message });
    }
  }
);

// ============================================================================
// PHASE 2: INSTRUCTOR APPLICATION ADMINISTRATION (requireAdmin Protected)
// ============================================================================

// GET /api/admin/instructor-applications - List applications for review
router.get(
  '/instructor-applications',
  requireAuth,
  requireAdmin,
  validateQuery(instructorApplicationsQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const applications = await repo.getInstructorApplications({ status });
      res.json({ applications });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to retrieve instructor applications', error: err.message });
    }
  }
);

// PATCH /api/admin/instructor-applications/:id - Approve or reject application
router.patch(
  '/instructor-applications/:id',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  validateBody(instructorApplicationReviewSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const applicationId = String(req.params.id);
      const { decision, remarks } = req.body;
      const application = await repo.getInstructorApplicationById(applicationId);

      if (!application) {
        res.status(404).json({ message: 'Instructor application not found.' });
        return;
      }

      if (application.status !== 'PENDING') {
        res.status(409).json({
          message: `Application has already been ${application.status.toLowerCase()}.`,
          application,
        });
        return;
      }

      if (!req.user?.id || !req.user?.fullName) {
        res.status(401).json({ message: 'Unauthorized: Verified administrator identity is required.' });
        return;
      }

      const reviewedAt = new Date().toISOString();
      const reviewerId = req.user.id;
      const reviewerName = req.user.fullName;
      const reviewerRole = req.user.activeRole;

      const priorApplicationSnapshot = {
        status: application.status,
        reviewedBy: application.reviewedBy,
        reviewedByName: application.reviewedByName,
        remarks: application.remarks,
        reviewedAt: application.reviewedAt,
      };

      if (decision === 'APPROVE') {
        const priorApplicant = await repo.getUserById(application.userId);
        if (!priorApplicant) {
          res.status(404).json({ message: 'Applicant user account no longer exists.' });
          return;
        }
        const priorRoles = Array.isArray(priorApplicant.authorizedRoles)
          ? [...priorApplicant.authorizedRoles]
          : [priorApplicant.activeRole];
        const priorInstructorProfile = priorApplicant.instructorProfile
          ? { ...priorApplicant.instructorProfile }
          : undefined;

        const updatedApp = await repo.runWithOptionalTransaction(async (session) => {
          let roleGranted = false;
          let appUpdated = false;
          try {
            const updatedApplicant = await repo.grantInstructorRole(
              application.userId,
              {
                headline: application.headline,
                bio: application.bio,
                expertiseCategories: application.expertiseCategories,
                portfolioUrl: application.portfolioUrl,
                linkedinOrAcademicUrl: application.linkedinOrAcademicUrl,
                sampleLessonUrl: application.sampleLessonUrl,
                degreeLevel: application.degreeLevel,
                fieldOfStudy: application.fieldOfStudy,
                institutionOrCompany: application.institutionOrCompany,
                yearsOfExperience: application.yearsOfExperience,
                teachingLanguages: application.teachingLanguages,
                kycVerified: true,
                approvedAt: reviewedAt,
              },
              session
            );

            if (!updatedApplicant) {
              throw new Error('Applicant user account no longer exists.');
            }
            roleGranted = true;

            const savedApp = await repo.updateInstructorApplication(
              application.id,
              {
                status: 'APPROVED',
                reviewedBy: reviewerId,
                reviewedByName: reviewerName,
                remarks: remarks || 'Approved for Marketplace Instructor authoring.',
                reviewedAt,
              },
              session
            );
            appUpdated = true;

            await repo.createAuditLog(
              {
                id: `log-${uuidv4().slice(0, 8)}`,
                tenantId: null,
                actorId: reviewerId,
                actorName: reviewerName,
                actorRole: reviewerRole,
                action: 'INSTRUCTOR_APPLICATION_APPROVED',
                resourceType: 'INSTRUCTOR_APPLICATION',
                resourceId: application.id,
                details: `Approved instructor application for user ${application.userId} (${application.applicantEmail}). Added INSTRUCTOR while retaining LEARNER.`,
                ipAddress: req.ip || '127.0.0.1',
                timestamp: reviewedAt,
              },
              session
            );

            return savedApp;
          } catch (txErr) {
            if (!session) {
              if (appUpdated) {
                await repo.updateInstructorApplication(application.id, priorApplicationSnapshot).catch(() => undefined);
              }
              if (roleGranted) {
                await repo
                  .restoreUserInstructorAuthorization(application.userId, priorRoles, priorInstructorProfile)
                  .catch(() => undefined);
              }
            }
            throw txErr;
          }
        });

        try {
          await dispatchPersistentNotification({
            userId: application.userId,
            tenantId: null,
            type: 'INSTRUCTOR_APPROVED',
            title: 'Instructor Application Approved',
            message: 'Congratulations! Instructor permissions have been added to your account alongside Learner mode.',
            actionUrl: '/teacher-studio',
          });
        } catch {
          // non-fatal notification dispatch after committed approval & audit log
        }

        res.json({
          message: 'Instructor application approved. User now holds dual LEARNER + INSTRUCTOR roles.',
          application: updatedApp,
        });
        return;
      }

      const rejectedApp = await repo.runWithOptionalTransaction(async (session) => {
        let appUpdated = false;
        try {
          const savedApp = await repo.updateInstructorApplication(
            application.id,
            {
              status: 'REJECTED',
              reviewedBy: reviewerId,
              reviewedByName: reviewerName,
              remarks,
              reviewedAt,
            },
            session
          );
          appUpdated = true;

          await repo.createAuditLog(
            {
              id: `log-${uuidv4().slice(0, 8)}`,
              tenantId: null,
              actorId: reviewerId,
              actorName: reviewerName,
              actorRole: reviewerRole,
              action: 'INSTRUCTOR_APPLICATION_REJECTED',
              resourceType: 'INSTRUCTOR_APPLICATION',
              resourceId: application.id,
              details: `Rejected instructor application for user ${application.userId}: ${remarks}`,
              ipAddress: req.ip || '127.0.0.1',
              timestamp: reviewedAt,
            },
            session
          );

          return savedApp;
        } catch (txErr) {
          if (!session && appUpdated) {
            await repo.updateInstructorApplication(application.id, priorApplicationSnapshot).catch(() => undefined);
          }
          throw txErr;
        }
      });

      try {
        await dispatchPersistentNotification({
          userId: application.userId,
          tenantId: null,
          type: 'INSTRUCTOR_REJECTED',
          title: 'Instructor Application Update',
          message: `Your instructor application requires revision: ${remarks}`,
          actionUrl: '/dashboard',
        });
      } catch {
        // non-fatal notification dispatch after committed rejection & audit log
      }

      res.json({
        message: 'Instructor application rejected with feedback.',
        application: rejectedApp,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to review instructor application', error: err.message });
    }
  }
);

// ============================================================================
// PHASE 3: MARKETPLACE COURSE MODERATION ADMINISTRATION (requireAdmin Protected)
// ============================================================================

// GET /api/admin/courses - List marketplace courses for ADMIN moderation & oversight
router.get(
  '/courses',
  requireAuth,
  requireAdmin,
  validateQuery(adminCoursesQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const approvalStatus = typeof req.query.approvalStatus === 'string' ? req.query.approvalStatus : undefined;
      const visibility = typeof req.query.visibility === 'string' ? req.query.visibility : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const quarantinedParam = typeof req.query.quarantined === 'string' ? req.query.quarantined : undefined;
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));

      let courses = await repo.getCourses({
        includeUnpublished: true,
        category,
        search,
      });

      courses = courses.filter((c) => !isDisallowedPrimaryCourse(c));

      if (approvalStatus) {
        courses = courses.filter((c) => {
          const effectiveStatus = c.approvalStatus || (c.isPublished ? 'PUBLISHED' : 'DRAFT');
          return effectiveStatus === approvalStatus;
        });
      }
      if (visibility) {
        courses = courses.filter((c) => c.visibility === visibility);
      }
      if (quarantinedParam === 'true') {
        courses = courses.filter((c) => Boolean(c.quarantined));
      } else if (quarantinedParam === 'false') {
        courses = courses.filter((c) => !c.quarantined);
      }

      // Prioritize PENDING_REVIEW / UNDER_PRINCIPAL_REVIEW at the top, then newest
      const priorityRank = (c: ICourse) => {
        const s = c.approvalStatus || '';
        if (s === 'PENDING_REVIEW' || s === 'UNDER_PRINCIPAL_REVIEW') return 0;
        if (s === 'REJECTED') return 1;
        if (s === 'DRAFT') return 2;
        return 3;
      };

      courses.sort((a, b) => {
        const rankDiff = priorityRank(a) - priorityRank(b);
        if (rankDiff !== 0) return rankDiff;
        return (
          (Date.parse(String(b.updatedAt || b.createdAt || '')) || 0) -
          (Date.parse(String(a.updatedAt || a.createdAt || '')) || 0)
        );
      });

      const total = courses.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const start = (page - 1) * limit;
      const paginated = courses.slice(start, start + limit);

      res.json({
        courses: paginated,
        pagination: { total, page, limit, totalPages },
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to retrieve marketplace courses', error: err.message });
    }
  }
);

// PATCH /api/admin/courses/:id/moderate - Separate Approval, Publication, Unpublication, Suspension & Archival lifecycle
router.patch(
  '/courses/:id/moderate',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  validateBody(courseModerationSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.user?.id || !req.user?.fullName) {
        res.status(401).json({ message: 'Unauthorized: Verified administrator identity is required.' });
        return;
      }

      const existing = await repo.getCourseById(String(req.params.id));
      if (!existing || isDisallowedPrimaryCourse(existing)) {
        res.status(404).json({ message: 'Course not found.' });
        return;
      }

      const { status, remarks } = req.body as {
        status: 'APPROVED' | 'REJECTED' | 'PUBLISHED' | 'UNPUBLISHED' | 'SUSPENDED' | 'ARCHIVED';
        remarks?: string;
      };

      const currentStatus = existing.approvalStatus || (existing.isPublished ? 'PUBLISHED' : 'DRAFT');

      // Enforce strict separation: approval (APPROVED) and publication (PUBLISHED) are distinct operations.
      if (status === 'APPROVED') {
        if (currentStatus === 'APPROVED') {
          res.status(409).json({ message: 'Course is already approved.', course: existing });
          return;
        }
        if (!['PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW', 'SUSPENDED'].includes(currentStatus)) {
          res.status(409).json({
            message: `Only courses pending review or suspended can be approved (current state: '${currentStatus}').`,
          });
          return;
        }
      } else if (status === 'PUBLISHED') {
        if (currentStatus === 'PUBLISHED') {
          res.status(409).json({ message: 'Course is already published.', course: existing });
          return;
        }
        if (!['APPROVED', 'UNPUBLISHED'].includes(currentStatus)) {
          res.status(409).json({
            message: `Approval and publication are separate steps. Course in '${currentStatus}' must be APPROVED before publishing.`,
          });
          return;
        }
      } else if (status === 'REJECTED') {
        if (!['PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW'].includes(currentStatus)) {
          res.status(409).json({
            message: `Only courses awaiting moderation review can be rejected (current state: '${currentStatus}').`,
          });
          return;
        }
      } else if (status === 'UNPUBLISHED') {
        if (currentStatus !== 'PUBLISHED') {
          res.status(409).json({
            message: `Only published courses can be unpublished (current state: '${currentStatus}').`,
          });
          return;
        }
      } else if (status === 'SUSPENDED') {
        if (!['PUBLISHED', 'APPROVED', 'PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW', 'UNPUBLISHED'].includes(currentStatus)) {
          res.status(409).json({
            message: `Cannot suspend course from current status '${currentStatus}'.`,
          });
          return;
        }
      } else if (status === 'ARCHIVED') {
        if (currentStatus === 'ARCHIVED') {
          res.status(409).json({ message: 'Course is already archived.', course: existing });
          return;
        }
      }

      const reviewedAt = new Date().toISOString();
      const moderatorId = req.user.id;
      const moderatorName = req.user.fullName;
      const moderatorRole = req.user.activeRole;

      const priorSnapshot: Partial<ICourse> = {
        approvalStatus: existing.approvalStatus,
        isPublished: existing.isPublished,
        quarantined: existing.quarantined,
        quarantineReason: existing.quarantineReason,
        approvedBy: existing.approvedBy,
        approvalRemarks: existing.approvalRemarks,
        reviewedAt: existing.reviewedAt,
      };

      const nextUpdates: Partial<ICourse> =
        status === 'APPROVED'
          ? {
              approvalStatus: 'APPROVED',
              isPublished: false,
              quarantined: false,
              quarantineReason: null,
              approvedBy: moderatorId,
              approvalRemarks: remarks || 'Approved by Platform Administrator. Ready for publication.',
              reviewedAt,
            }
          : status === 'PUBLISHED'
            ? {
                approvalStatus: 'PUBLISHED',
                isPublished: true,
                quarantined: false,
                quarantineReason: null,
                approvedBy: existing.approvedBy || moderatorId,
                approvalRemarks: remarks || existing.approvalRemarks || 'Published by Platform Administrator.',
                reviewedAt,
              }
            : {
                approvalStatus: status,
                isPublished: false,
                ...(status === 'REJECTED' || status === 'SUSPENDED' ? { approvedBy: moderatorId } : {}),
                approvalRemarks: remarks || existing.approvalRemarks,
                reviewedAt,
              };

      const auditActionMap: Record<typeof status, string> = {
        APPROVED: 'COURSE_MODERATED_APPROVE',
        REJECTED: 'COURSE_MODERATED_REJECT',
        PUBLISHED: 'COURSE_MODERATED_PUBLISH',
        UNPUBLISHED: 'COURSE_MODERATED_UNPUBLISH',
        SUSPENDED: 'COURSE_MODERATED_SUSPEND',
        ARCHIVED: 'COURSE_MODERATED_ARCHIVE',
      };
      const auditAction = auditActionMap[status];

      const updatedCourse = await repo.runWithOptionalTransaction(async (session) => {
        let updatedInStep = false;
        try {
          const saved = await repo.updateCourse(existing.id, nextUpdates, session);
          if (!saved) {
            throw new Error('Course not found during moderation update.');
          }
          updatedInStep = true;

          await repo.createAuditLog(
            {
              id: `log-${uuidv4().slice(0, 8)}`,
              tenantId: null,
              actorId: moderatorId,
              actorName: moderatorName,
              actorRole: moderatorRole,
              action: auditAction,
              resourceType: 'COURSE',
              resourceId: existing.id,
              details: `Course "${existing.title}" moderated from ${currentStatus} to ${status}${remarks ? `: ${remarks}` : '.'}`,
              ipAddress: req.ip || '127.0.0.1',
              timestamp: reviewedAt,
            },
            session
          );

          return saved;
        } catch (stepErr) {
          if (!session && updatedInStep) {
            await repo.updateCourse(existing.id, priorSnapshot).catch(() => undefined);
          }
          throw stepErr;
        }
      });

      try {
        await cacheService.invalidateByTag('courses:catalog');
        await cacheService.invalidateByTag('categories:public');
        await cacheService.invalidateByTag(`course:${existing.id}`);
        eventBus.publish('COURSE_UPDATED', existing.id, {
          courseId: existing.id,
          updates: nextUpdates,
          course: updatedCourse,
        });
      } catch {
        // Non-fatal post-commit cache/search propagation
      }

      if (existing.instructorId) {
        try {
          const isPositive = status === 'APPROVED' || status === 'PUBLISHED';
          await dispatchPersistentNotification({
            userId: existing.instructorId,
            tenantId: null,
            type: isPositive ? 'COURSE_APPROVED' : 'COURSE_REJECTED',
            title:
              status === 'APPROVED'
                ? 'Course Approved — Ready to Publish'
                : status === 'PUBLISHED'
                  ? 'Course Published on Marketplace'
                  : status === 'REJECTED'
                    ? 'Course Moderation Revision Required'
                    : status === 'UNPUBLISHED'
                      ? 'Course Unpublished'
                      : status === 'ARCHIVED'
                        ? 'Course Archived'
                        : 'Course Suspended by Administration',
            message:
              status === 'APPROVED'
                ? `Your course "${existing.title}" was approved! You may now publish it from Instructor Studio.`
                : status === 'PUBLISHED'
                  ? `Your course "${existing.title}" is now live in the marketplace catalog.`
                  : `Your course "${existing.title}" was marked ${status}${remarks ? `: ${remarks}` : '.'}`,
            actionUrl: '/teacher-studio',
          });
        } catch {
          // Non-fatal notification dispatch after committed moderation & audit log
        }
      }

      const messageMap: Record<typeof status, string> = {
        APPROVED: `Course "${existing.title}" approved and ready for publication.`,
        PUBLISHED: `Course "${existing.title}" published successfully.`,
        REJECTED: `Course "${existing.title}" rejected with moderation feedback.`,
        UNPUBLISHED: `Course "${existing.title}" unpublished from the public catalog.`,
        SUSPENDED: `Course "${existing.title}" suspended and removed from public catalog.`,
        ARCHIVED: `Course "${existing.title}" archived.`,
      };

      res.json({
        message: messageMap[status],
        course: updatedCourse,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to moderate course', error: err.message });
    }
  }
);

// ============================================================================
// PHASE 7: FINANCIAL OPERATIONS, JOURNAL, REFUNDS & PAYOUT TREASURY (requireAdmin)
// ============================================================================

// GET /api/admin/orders - Platform orders & items oversight
router.get(
  '/orders',
  requireAuth,
  requireAdmin,
  validateQuery(adminFinancialListQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const { status, page = 1, limit = 50 } = req.query as {
        status?: string;
        page?: number;
        limit?: number;
      };
      const query: Record<string, unknown> = {};
      if (status) query.status = status;

      const skip = (Number(page) - 1) * Number(limit);
      const [orders, total] = await Promise.all([
        OrderModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).lean<IOrder[]>(),
        OrderModel.countDocuments(query),
      ]);
      const orderIds = orders.map((o) => o.id);
      const items = orderIds.length > 0
        ? await OrderItemModel.find({ orderId: { $in: orderIds } }).lean<IOrderItem[]>()
        : [];

      res.json({
        orders: orders.map((o) => ({
          ...o,
          items: items.filter((item) => item.orderId === o.id),
        })),
        total,
        page: Number(page),
        limit: Number(limit),
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to load orders', error: err.message });
    }
  }
);

// GET /api/admin/transactions - PSP payment/refund/payout transaction feed
router.get(
  '/transactions',
  requireAuth,
  requireAdmin,
  validateQuery(adminFinancialListQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const { status, page = 1, limit = 50 } = req.query as {
        status?: string;
        page?: number;
        limit?: number;
      };
      const query: Record<string, unknown> = {};
      if (status) query.status = status;

      const skip = (Number(page) - 1) * Number(limit);
      const [transactions, total] = await Promise.all([
        TransactionModel.find(query).sort({ occurredAt: -1 }).skip(skip).limit(Number(limit)).lean<ITransaction[]>(),
        TransactionModel.countDocuments(query),
      ]);

      res.json({ transactions, total, page: Number(page), limit: Number(limit) });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to load transactions', error: err.message });
    }
  }
);

// GET /api/admin/journal - Immutable balanced double-entry journal & entries
router.get(
  '/journal',
  requireAuth,
  requireAdmin,
  validateQuery(adminFinancialListQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const { currency, instructorId, page = 1, limit = 50 } = req.query as {
        currency?: string;
        instructorId?: string;
        page?: number;
        limit?: number;
      };
      const txQuery: Record<string, unknown> = {};
      if (currency) txQuery.currency = String(currency).toUpperCase();

      const skip = (Number(page) - 1) * Number(limit);
      const [journalTransactions, total] = await Promise.all([
        JournalTransactionModel.find(txQuery).sort({ postedAt: -1 }).skip(skip).limit(Number(limit)).lean<IJournalTransaction[]>(),
        JournalTransactionModel.countDocuments(txQuery),
      ]);

      const txIds = journalTransactions.map((t) => t.id);
      const entryQuery: Record<string, unknown> = { journalTransactionId: { $in: txIds } };
      if (instructorId) entryQuery.instructorId = instructorId;

      const entries = txIds.length > 0
        ? await LedgerEntryModel.find(entryQuery).lean<ILedgerEntry[]>()
        : [];

      res.json({
        journalTransactions: journalTransactions.map((tx) => ({
          ...tx,
          entries: entries.filter((e) => e.journalTransactionId === tx.id),
        })),
        total,
        page: Number(page),
        limit: Number(limit),
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to load financial journal', error: err.message });
    }
  }
);

// GET /api/admin/reconciliation - Ledger <-> InstructorBalance reconciliation report
router.get(
  '/reconciliation',
  requireAuth,
  requireAdmin,
  validateQuery(emptyQuerySchema),
  async (_req: AuthRequest, res: Response) => {
    try {
      await ledgerService.releaseEligibleClearances();
      const report = await ledgerService.reconcileInstructorBalances();
      res.json({
        ...report,
        mismatchCount: report.discrepancies.length,
        mismatches: report.discrepancies.map((d) => ({
          instructorId: d.instructorId,
          currency: d.currency,
          field: d.field,
          expectedMinor: d.expectedFromLedger,
          actualMinor: d.materializedValue,
        })),
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to run ledger reconciliation', error: err.message });
    }
  }
);

// POST /api/admin/reconcile-stripe - Manually reconcile Stripe Checkout session
router.post(
  '/reconcile-stripe',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const sessionId = String(req.body?.sessionId || '').trim();
      if (!sessionId) {
        res.status(400).json({ message: 'sessionId is required' });
        return;
      }
      const result = await paymentService.reconcileStripeSession(sessionId);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: 'Stripe session reconciliation failed', error: err.message });
    }
  }
);

// GET /api/admin/refunds - List refund requests
router.get(
  '/refunds',
  requireAuth,
  requireAdmin,
  validateQuery(adminFinancialListQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const { status, page = 1, limit = 50 } = req.query as {
        status?: string;
        page?: number;
        limit?: number;
      };
      const query: Record<string, unknown> = {};
      if (status) query.status = status;

      const skip = (Number(page) - 1) * Number(limit);
      const [refunds, total] = await Promise.all([
        RefundModel.find(query).sort({ requestedAt: -1 }).skip(skip).limit(Number(limit)).lean<IRefund[]>(),
        RefundModel.countDocuments(query),
      ]);
      res.json({ refunds, total, page: Number(page), limit: Number(limit) });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to load refunds', error: err.message });
    }
  }
);

// POST /api/admin/refunds/:id/approve - Approve & execute balanced refund reversal + revoke enrollment
router.post(
  '/refunds/:id/approve',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  validateBody(adminRemarksSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const refund = await RefundModel.findOne({ id: String(req.params.id) }).lean<IRefund | null>();
      if (!refund) {
        res.status(404).json({ message: 'Refund request not found.' });
        return;
      }
      if (refund.status === 'SUCCEEDED') {
        res.json({ message: 'Refund already processed.', refund, idempotentReplay: true });
        return;
      }
      if (!['REQUESTED', 'APPROVED'].includes(refund.status)) {
        res.status(409).json({ message: `Refund in status ${refund.status} cannot be approved.` });
        return;
      }

      const result = await paymentService.executeRefundTransaction({
        refundRecordId: refund.id,
        orderId: refund.orderId,
        orderItemId: refund.orderItemId,
        amountMinor: refund.amountMinor,
        reason: req.body?.remarks || refund.reason,
        actorId: req.user?.id || 'ADMIN',
        actorRole: req.user?.activeRole || 'PLATFORM_ADMIN',
        idempotencyKey: `admin:refund:${refund.id}`,
      });

      res.json({
        message: 'Refund processed, ledger reversed, and course enrollment revoked.',
        ...result,
      });
    } catch (err: any) {
      if (typeof err?.statusCode === 'number') {
        res.status(err.statusCode).json({ message: err.message });
        return;
      }
      res.status(500).json({ message: 'Failed to approve refund', error: err.message });
    }
  }
);

// POST /api/admin/refunds/:id/reject - Reject refund request
router.post(
  '/refunds/:id/reject',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  validateBody(adminRejectReasonSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const refund = await RefundModel.findOne({ id: String(req.params.id) }).lean<IRefund | null>();
      if (!refund) {
        res.status(404).json({ message: 'Refund request not found.' });
        return;
      }
      if (refund.status !== 'REQUESTED') {
        res.status(409).json({ message: `Only REQUESTED refunds may be rejected (current: ${refund.status}).` });
        return;
      }

      const now = new Date().toISOString();
      const updated = await RefundModel.findOneAndUpdate(
        { id: refund.id },
        {
          $set: {
            status: 'REJECTED',
            reviewedBy: req.user?.id || 'ADMIN',
            remarks: String(req.body.remarks).trim(),
            processedAt: now,
          },
        },
        { new: true }
      ).lean<IRefund | null>();

      res.json({ message: 'Refund request rejected.', refund: updated });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to reject refund', error: err.message });
    }
  }
);

// GET /api/admin/payouts - List payouts across marketplace (with masked destinations)
router.get(
  '/payouts',
  requireAuth,
  requireAdmin,
  validateQuery(adminFinancialListQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const { status, currency, instructorId, page = 1, limit = 50 } = req.query as {
        status?: string;
        currency?: string;
        instructorId?: string;
        page?: number;
        limit?: number;
      };
      const query: Record<string, unknown> = {};
      if (status) query.status = status;
      if (currency) query.currency = String(currency).toUpperCase();
      if (instructorId) query.instructorId = instructorId;

      const skip = (Number(page) - 1) * Number(limit);
      const [payouts, total, profiles] = await Promise.all([
        PayoutModel.find(query).sort({ requestedAt: -1 }).skip(skip).limit(Number(limit)).lean<IPayout[]>(),
        PayoutModel.countDocuments(query),
        InstructorPayoutProfileModel.find({}).lean<IInstructorPayoutProfile[]>(),
      ]);

      const safeProfiles = profiles.map((p) => ({
        id: p.id,
        instructorId: p.instructorId,
        payoutMethod: p.payoutMethod,
        countryCode: p.countryCode,
        destinationMasked: p.destinationMasked,
        kycStatus: p.kycStatus,
        encKeyVersion: p.encKeyVersion,
        updatedAt: p.updatedAt,
      }));

      res.json({
        payouts,
        profiles: safeProfiles,
        capabilities: getPaymentRailCapabilities(),
        total,
        page: Number(page),
        limit: Number(limit),
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to load payouts queue', error: err.message });
    }
  }
);

// PATCH /api/admin/payouts/:id/approve - Step 1 of two-step treasury flow: REQUESTED -> APPROVED
router.patch(
  '/payouts/:id/approve',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  validateBody(adminRemarksSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const payout = await PayoutModel.findOne({ id: String(req.params.id) }).lean<IPayout | null>();
      if (!payout) {
        res.status(404).json({ message: 'Payout request not found.' });
        return;
      }
      if (payout.status !== 'REQUESTED') {
        res.status(409).json({ message: `Payout in status ${payout.status} cannot be approved.` });
        return;
      }

      const profile = await InstructorPayoutProfileModel.findOne({ instructorId: payout.instructorId }).lean<IInstructorPayoutProfile | null>();
      if (!profile || profile.kycStatus !== 'VERIFIED') {
        res.status(403).json({ message: 'Instructor payout KYC must be VERIFIED before approving payout.' });
        return;
      }

      const balance = await InstructorBalanceModel.findOne({
        instructorId: payout.instructorId,
        currency: payout.currency,
      }).lean<any>();
      if (!balance || (balance.availableMinor || 0) < payout.amountMinor) {
        res.status(409).json({ message: 'Insufficient instructor available balance for payout approval.' });
        return;
      }

      const now = new Date().toISOString();
      await ledgerService.postPayoutApprovalJournal({
        payoutId: payout.id,
        instructorId: payout.instructorId,
        currency: payout.currency,
        amountMinor: payout.amountMinor,
        idempotencyKey: `payout:approve:${payout.id}`,
        createdBy: req.user?.id || 'ADMIN',
      });

      const updated = await PayoutModel.findOneAndUpdate(
        { id: payout.id },
        {
          $set: {
            status: 'APPROVED',
            approvedBy: req.user?.id || 'ADMIN',
            approvedAt: now,
            ...(req.body?.remarks ? { remarks: String(req.body.remarks).trim() } : {}),
          },
        },
        { new: true }
      ).lean<IPayout | null>();

      res.json({
        message: 'Payout approved and moved to Payout In Flight pending off-platform bank settlement.',
        payout: updated,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to approve payout', error: err.message });
    }
  }
);

// PATCH /api/admin/payouts/:id/reject - Reject REQUESTED payout
router.patch(
  '/payouts/:id/reject',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  validateBody(adminRejectReasonSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const payout = await PayoutModel.findOne({ id: String(req.params.id) }).lean<IPayout | null>();
      if (!payout) {
        res.status(404).json({ message: 'Payout request not found.' });
        return;
      }
      if (payout.status !== 'REQUESTED') {
        res.status(409).json({ message: `Only REQUESTED payouts can be rejected (current: ${payout.status}).` });
        return;
      }

      const updated = await PayoutModel.findOneAndUpdate(
        { id: payout.id },
        {
          $set: {
            status: 'REJECTED',
            rejectedBy: req.user?.id || 'ADMIN',
            remarks: String(req.body.remarks).trim(),
          },
        },
        { new: true }
      ).lean<IPayout | null>();

      res.json({ message: 'Payout request rejected.', payout: updated });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to reject payout', error: err.message });
    }
  }
);

// POST /api/admin/payouts/:id/settle - Step 2: Settle APPROVED payout with bank reference -> PAID
router.post(
  '/payouts/:id/settle',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  validateBody(adminPayoutSettleSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const payout = await PayoutModel.findOne({ id: String(req.params.id) }).lean<IPayout | null>();
      if (!payout) {
        res.status(404).json({ message: 'Payout request not found.' });
        return;
      }
      if (payout.status !== 'APPROVED') {
        res.status(409).json({
          error: 'PAYOUT_NOT_APPROVED',
          message: `Payout must be APPROVED before settlement (current status: ${payout.status}). Complete step 1 (/approve) first.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const settlementReference = String(req.body.settlementReference).trim();

      await ledgerService.postPayoutSettledJournal({
        payoutId: payout.id,
        instructorId: payout.instructorId,
        currency: payout.currency,
        amountMinor: payout.amountMinor,
        idempotencyKey: `payout:settle:${payout.id}`,
        createdBy: req.user?.id || 'ADMIN',
      });

      const updated = await PayoutModel.findOneAndUpdate(
        { id: payout.id },
        {
          $set: {
            status: 'PAID',
            settlementReference,
            ...(req.body?.providerTransferId ? { providerTransferId: String(req.body.providerTransferId).trim() } : {}),
            ...(req.body?.remarks ? { remarks: String(req.body.remarks).trim() } : {}),
            settledBy: req.user?.id || 'ADMIN',
            settledAt: now,
          },
        },
        { new: true }
      ).lean<IPayout | null>();

      await repo.createAuditLog({
        id: `log-${uuidv4().slice(0, 8)}`,
        tenantId: null,
        actorId: req.user?.id || 'ADMIN',
        actorName: req.user?.email || 'ADMIN',
        actorRole: req.user?.activeRole || 'PLATFORM_ADMIN',
        action: 'INSTRUCTOR_PAYOUT_SETTLED',
        resourceType: 'PAYMENT',
        resourceId: payout.id,
        details: `Settled manual bank payout ${payout.id} (${payout.currency} ${payout.amountMinor}) with bank reference ${settlementReference}.`,
        ipAddress: req.ip || '127.0.0.1',
        timestamp: now,
      });

      res.json({
        message: 'Payout settled via off-platform bank transfer and posted to treasury ledger.',
        payout: updated,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to settle payout', error: err.message });
    }
  }
);

// PATCH /api/admin/payouts/:id/fail - Mark APPROVED payout FAILED and reverse in-flight balance back to available
router.patch(
  '/payouts/:id/fail',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  validateBody(adminPayoutFailSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const payout = await PayoutModel.findOne({ id: String(req.params.id) }).lean<IPayout | null>();
      if (!payout) {
        res.status(404).json({ message: 'Payout request not found.' });
        return;
      }
      if (payout.status !== 'APPROVED') {
        res.status(409).json({ message: `Only APPROVED in-flight payouts can fail/reverse (current: ${payout.status}).` });
        return;
      }

      await ledgerService.postPayoutReversalJournal({
        payoutId: payout.id,
        instructorId: payout.instructorId,
        currency: payout.currency,
        amountMinor: payout.amountMinor,
        idempotencyKey: `payout:fail:${payout.id}`,
        createdBy: req.user?.id || 'ADMIN',
      });

      const updated = await PayoutModel.findOneAndUpdate(
        { id: payout.id },
        {
          $set: {
            status: 'FAILED',
            remarks: String(req.body.reason).trim(),
          },
        },
        { new: true }
      ).lean<IPayout | null>();

      res.json({
        message: 'Payout marked FAILED and funds reversed back to instructor available balance.',
        payout: updated,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to reverse payout', error: err.message });
    }
  }
);

// PATCH /api/admin/instructors/:id/kyc - Verify or reject instructor payout KYC profile
router.patch(
  '/instructors/:id/kyc',
  requireAuth,
  requireAdmin,
  validateParams(identifierParamsSchema),
  validateBody(adminInstructorKycSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const instructorId = String(req.params.id);
      const { kycStatus } = req.body;
      const existing = await InstructorPayoutProfileModel.findOne({ instructorId }).lean<IInstructorPayoutProfile | null>();
      if (!existing) {
        res.status(404).json({ message: 'Instructor payout profile not found.' });
        return;
      }

      const now = new Date().toISOString();
      const updated = await InstructorPayoutProfileModel.findOneAndUpdate(
        { instructorId },
        {
          $set: {
            kycStatus,
            updatedAt: now,
          },
        },
        { new: true }
      ).lean<IInstructorPayoutProfile | null>();

      await repo.createAuditLog({
        id: `log-${uuidv4().slice(0, 8)}`,
        tenantId: null,
        actorId: req.user?.id || 'ADMIN',
        actorName: req.user?.email || 'ADMIN',
        actorRole: req.user?.activeRole || 'PLATFORM_ADMIN',
        action: 'INSTRUCTOR_KYC_UPDATED',
        resourceType: 'PAYMENT',
        resourceId: instructorId,
        details: `Set instructor KYC status to ${kycStatus}.${req.body?.remarks ? ` Remarks: ${req.body.remarks}` : ''}`,
        ipAddress: req.ip || '127.0.0.1',
        timestamp: now,
      });

      res.json({
        message: `Instructor KYC updated to ${kycStatus}.`,
        profile: updated
          ? {
              id: updated.id,
              instructorId: updated.instructorId,
              payoutMethod: updated.payoutMethod,
              countryCode: updated.countryCode,
              destinationMasked: updated.destinationMasked,
              kycStatus: updated.kycStatus,
              kycDocumentAssetIds: updated.kycDocumentAssetIds || [],
              updatedAt: updated.updatedAt,
            }
          : null,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to update instructor KYC status', error: err.message });
    }
  }
);

export default router;
