import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth, requireRole, isAdminRole, AuthRequest } from '../middleware/auth';
import { repo } from '../data/dbRepository';
import { FileAssetModel, InstructorBalanceModel, InstructorPayoutProfileModel, LedgerEntryModel, OrderItemModel, PayoutModel } from '../models';
import { connectionState } from '../data/mongoConnection';
import { validateBody, validateQuery } from '../middleware/validate';
import {
  emptyQuerySchema,
  instructorAnalyticsQuerySchema,
  instructorApplySchema,
  instructorPayoutRequestSchema,
  payoutProfileUpdateSchema,
} from '../validation/schemas';
import { ICourse, IEnrollment, IInstructorApplication, IInstructorBalance, IInstructorPayoutProfile, ILedgerEntry, IOrderItem, IPayout } from '../types';
import { socketService } from '../services/socketService';
import { isDisallowedPrimaryCourse } from '../services/primaryScopeCleanup';
import { config } from '../config';
import { ledgerService } from '../services/ledgerService';
import { encryptPayoutDestination } from '../services/payoutCryptoService';
import { getPaymentRailCapabilities, stripeConnectAdapter } from '../services/paymentGatewayAdapter';

const router = Router();

// POST /api/instructors/apply - Learner applies to become an Instructor
router.post('/apply', requireAuth, validateBody(instructorApplySchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || '';
    const user = await repo.getUserById(userId);

    if (!user) {
      res.status(404).json({ message: 'User account not found.' });
      return;
    }

    if (user.accountStatus && user.accountStatus !== 'ACTIVE') {
      res.status(403).json({ message: 'Forbidden: Only active accounts may apply to become instructors.' });
      return;
    }

    const authorizedRoles = Array.isArray(user.authorizedRoles) ? user.authorizedRoles : [user.activeRole];
    if (authorizedRoles.includes('INSTRUCTOR') || user.activeRole === 'INSTRUCTOR') {
      res.status(409).json({
        message: 'Your account already holds Instructor permissions. Open Instructor Studio directly.',
      });
      return;
    }

    const existingApp = await repo.getLatestInstructorApplicationByUser(userId);
    if (existingApp && existingApp.status === 'PENDING') {
      res.status(409).json({
        message: 'You already have a pending instructor application awaiting administrator review.',
        application: existingApp,
      });
      return;
    }

    const verificationAssetIds: string[] = Array.isArray(req.body.verificationAssetIds)
      ? Array.from(new Set(req.body.verificationAssetIds))
      : [];

    if (verificationAssetIds.length > 0 && connectionState.isConnected) {
      const assets = await FileAssetModel.find({ id: { $in: verificationAssetIds } }).select('id ownerId status').lean() as any[];
      const validIds = new Set(assets.filter(a => a.ownerId === userId && a.status !== 'DELETED').map(a => a.id));
      const unauthorizedAsset = verificationAssetIds.find(id => !validIds.has(id));
      if (unauthorizedAsset) {
        res.status(403).json({
          message: `Forbidden: Verification document '${unauthorizedAsset}' does not exist or does not belong to your account.`,
        });
        return;
      }
    }

    const application: IInstructorApplication = {
      id: `inst-app-${uuidv4().slice(0, 10)}`,
      userId: user.id,
      applicantEmail: user.email,
      applicantName: req.body.fullName || user.fullName,
      phoneNumber: req.body.phoneNumber || undefined,
      degreeLevel: req.body.degreeLevel || undefined,
      fieldOfStudy: req.body.fieldOfStudy || undefined,
      institutionOrCompany: req.body.institutionOrCompany || undefined,
      yearsOfExperience: typeof req.body.yearsOfExperience === 'number' ? req.body.yearsOfExperience : undefined,
      teachingLanguages: Array.isArray(req.body.teachingLanguages) && req.body.teachingLanguages.length > 0
        ? Array.from(new Set(req.body.teachingLanguages))
        : undefined,
      headline: req.body.headline,
      bio: req.body.bio,
      expertiseCategories: req.body.expertiseCategories,
      portfolioUrl: req.body.portfolioUrl || undefined,
      linkedinOrAcademicUrl: req.body.linkedinOrAcademicUrl || undefined,
      sampleLessonUrl: req.body.sampleLessonUrl || undefined,
      motivation: req.body.motivation || undefined,
      agreesToGuidelines: req.body.agreesToGuidelines === true,
      verificationAssetIds,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };

    try {
      await repo.runWithOptionalTransaction(async (session) => {
        let createdInStep = false;
        try {
          await repo.createInstructorApplication(application, session);
          createdInStep = true;
          await repo.createAuditLog(
            {
              id: `log-${uuidv4().slice(0, 8)}`,
              tenantId: null,
              actorId: user.id,
              actorName: user.fullName,
              actorRole: user.activeRole,
              action: 'INSTRUCTOR_APPLICATION_SUBMITTED',
              resourceType: 'INSTRUCTOR_APPLICATION',
              resourceId: application.id,
              details: `Instructor application submitted for expertise: ${application.expertiseCategories.join(', ')}`,
              ipAddress: req.ip || '127.0.0.1',
              timestamp: new Date().toISOString(),
            },
            session
          );
        } catch (stepErr) {
          if (!session && createdInStep) {
            await repo.deleteInstructorApplication(application.id).catch(() => undefined);
          }
          throw stepErr;
        }
      });
    } catch (createErr: any) {
      if (createErr?.code === 11000) {
        res.status(409).json({
          message: 'You already have a pending instructor application awaiting administrator review.',
        });
        return;
      }
      throw createErr;
    }

    try {
      const notifPayload = {
        id: `notif-${uuidv4().slice(0, 10)}`,
        userId: 'platform-admin',
        tenantId: null,
        type: 'INSTRUCTOR_APPLICATION',
        title: 'New Instructor Application',
        message: `${user.fullName} applied to become a Marketplace Instructor.`,
        actionUrl: '/admin',
        read: false,
        createdAt: new Date().toISOString(),
      };
      socketService.emitToAdmin('notification:new', notifPayload);
    } catch {
      // non-fatal notification dispatch after committed application & audit log
    }

    res.status(201).json({
      message: 'Instructor application submitted successfully and queued for administrative review.',
      application,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to submit instructor application', error: err.message });
  }
});

// GET /api/instructors/me/application - Retrieve applicant's own latest status
router.get('/me/application', requireAuth, validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || '';
    const [application, user] = await Promise.all([
      repo.getLatestInstructorApplicationByUser(userId),
      repo.getUserById(userId),
    ]);

    const authorizedRoles = Array.isArray(user?.authorizedRoles)
      ? user!.authorizedRoles
      : req.user?.authorizedRoles || [];
    const isInstructor = Boolean(
      authorizedRoles.includes('INSTRUCTOR') ||
      user?.activeRole === 'INSTRUCTOR' ||
      req.user?.activeRole === 'INSTRUCTOR'
    );

    res.json({
      application: application || null,
      isInstructor,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to retrieve instructor application status', error: err.message });
  }
});

// GET /api/instructors/me/analytics - Course-scoped analytics & learner roster for instructors
router.get(
  '/me/analytics',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'),
  validateQuery(instructorAnalyticsQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id || '';
      const isPlatformAdmin =
        isAdminRole(req.user?.activeRole) && req.user?.globalRole === 'PLATFORM_SUPERADMIN';
      const requestedCourseId = typeof req.query.courseId === 'string' ? req.query.courseId.trim() : '';

      let targetCourses: ICourse[] = [];

      if (requestedCourseId) {
        const course = await repo.getCourseById(requestedCourseId);
        if (!course || isDisallowedPrimaryCourse(course)) {
          res.status(404).json({ message: 'Course not found.' });
          return;
        }
        if (!isPlatformAdmin && course.instructorId !== userId) {
          res.status(403).json({
            message: 'Forbidden: You may only view analytics and learner rosters for your own authored courses.',
          });
          return;
        }
        targetCourses = [course];
      } else {
        const allAuthored = await repo.getCourses({
          includeUnpublished: true,
          ...(isPlatformAdmin ? {} : { instructorId: userId }),
        });
        targetCourses = (Array.isArray(allAuthored) ? allAuthored : []).filter((c) => {
          if (isDisallowedPrimaryCourse(c)) return false;
          if (isPlatformAdmin) return true;
          return Boolean(userId && c.instructorId === userId);
        });
      }

      const courseMap = new Map<string, ICourse>(targetCourses.map((c) => [c.id, c]));
      const ownedCourseIds = targetCourses.map((c) => c.id);
      const rawEnrollments = ownedCourseIds.length > 0
        ? await repo.getEnrollmentsByCourseIds(ownedCourseIds)
        : [];
      const enrollments = (Array.isArray(rawEnrollments) ? rawEnrollments : []).filter(
        (e) => courseMap.has(e.courseId)
      );

      const learnerIds = [...new Set(enrollments.map((e) => e.learnerId).filter(Boolean))];
      const learnerUsers = learnerIds.length > 0
        ? await repo.getUsersByIds(learnerIds).catch(() => [])
        : [];
      const learnerNameMap = new Map<string, string>();
      for (const u of learnerUsers) {
        if (u?.id && u?.fullName) {
          learnerNameMap.set(u.id, u.fullName);
        }
      }

      const eligibleStatuses = new Set(['ENROLLED', 'ACTIVE', 'COMPLETED']);
      const perCourseMap = new Map<
        string,
        { enrollmentCount: number; activeCount: number; completedCount: number; totalProgress: number }
      >();

      for (const course of targetCourses) {
        perCourseMap.set(course.id, {
          enrollmentCount: 0,
          activeCount: 0,
          completedCount: 0,
          totalProgress: 0,
        });
      }

      const roster = enrollments.map((enr: IEnrollment) => {
        const bucket = perCourseMap.get(enr.courseId);
        const progressPct = Math.max(0, Math.min(100, Number(enr.progressPercentage) || 0));
        if (bucket) {
          bucket.enrollmentCount += 1;
          if (eligibleStatuses.has(enr.status)) {
            bucket.activeCount += 1;
            bucket.totalProgress += enr.status === 'COMPLETED' ? 100 : progressPct;
          }
          if (enr.status === 'COMPLETED' || progressPct >= 100) {
            bucket.completedCount += 1;
          }
        }
        return {
          enrollmentId: enr.id,
          courseId: enr.courseId,
          courseTitle: courseMap.get(enr.courseId)?.title || 'Course',
          learnerId: enr.learnerId,
          learnerName: learnerNameMap.get(enr.learnerId) || 'Enrolled Learner',
          status: enr.status,
          progressPercentage: enr.status === 'COMPLETED' ? 100 : progressPct,
          enrolledAt: enr.enrolledAt,
          completedAt: enr.completedAt || null,
          certificateId: enr.certificateId || null,
        };
      });

      const courseStats = targetCourses.map((course) => {
        const bucket = perCourseMap.get(course.id) || {
          enrollmentCount: 0,
          activeCount: 0,
          completedCount: 0,
          totalProgress: 0,
        };
        const avgProgressPct = bucket.activeCount > 0
          ? Math.round(bucket.totalProgress / bucket.activeCount)
          : 0;
        const completionRatePct = bucket.activeCount > 0
          ? Math.round((bucket.completedCount / bucket.activeCount) * 100)
          : 0;
        const effectiveStatus = course.approvalStatus || (course.isPublished ? 'PUBLISHED' : 'DRAFT');
        return {
          courseId: course.id,
          title: course.title,
          slug: course.slug,
          approvalStatus: effectiveStatus,
          isPublished: Boolean(course.isPublished),
          enrollmentCount: bucket.activeCount,
          completedCount: bucket.completedCount,
          averageProgressPct: avgProgressPct,
          completionRatePct,
          rating: Number(course.rating) || 0,
          ratingCount: Number(course.ratingCount) || 0,
          price: Number(course.price) || 0,
          priceMinor: typeof course.priceMinor === 'number' ? course.priceMinor : Math.round((Number(course.price) || 0) * 100),
          currency: course.currency || 'USD',
        };
      });

      const activeEnrollments = courseStats.reduce((sum, s) => sum + s.enrollmentCount, 0);
      const completedEnrollments = courseStats.reduce((sum, s) => sum + s.completedCount, 0);
      const ratedCourses = courseStats.filter((s) => s.ratingCount > 0);
      const averageRating = ratedCourses.length > 0
        ? Math.round((ratedCourses.reduce((sum, s) => sum + s.rating, 0) / ratedCourses.length) * 10) / 10
        : 0;
      const totalReviews = courseStats.reduce((sum, s) => sum + s.ratingCount, 0);

      res.json({
        summary: {
          totalCourses: targetCourses.length,
          publishedCourses: targetCourses.filter((c) => c.isPublished).length,
          pendingReviewCourses: targetCourses.filter((c) =>
            ['PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW'].includes(c.approvalStatus || '')
          ).length,
          draftCourses: targetCourses.filter((c) =>
            (c.approvalStatus || (c.isPublished ? 'PUBLISHED' : 'DRAFT')) === 'DRAFT'
          ).length,
          rejectedCourses: targetCourses.filter((c) => c.approvalStatus === 'REJECTED').length,
          totalEnrollments: roster.length,
          activeEnrollments,
          completedEnrollments,
          averageCompletionRatePct: activeEnrollments > 0
            ? Math.round((completedEnrollments / activeEnrollments) * 100)
            : 0,
          averageRating,
          totalReviews,
        },
        courseStats,
        roster,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to load instructor analytics', error: err.message });
    }
  }
);

function sanitizePayoutProfile(profile: IInstructorPayoutProfile | null) {
  if (!profile) return null;
  return {
    id: profile.id,
    instructorId: profile.instructorId,
    payoutMethod: profile.payoutMethod,
    countryCode: profile.countryCode,
    destinationMasked: profile.destinationMasked,
    encKeyVersion: profile.encKeyVersion,
    kycStatus: profile.kycStatus,
    kycDocumentAssetIds: profile.kycDocumentAssetIds || [],
    updatedAt: profile.updatedAt,
  };
}

// GET /api/instructors/me/earnings - Instructor balances, held items clearance schedule & recent ledger
router.get(
  '/me/earnings',
  requireAuth,
  requireRole('INSTRUCTOR', 'PLATFORM_ADMIN'),
  validateQuery(emptyQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const instructorId = req.user?.id || '';
      const releasedCount = await ledgerService.releaseEligibleClearances(instructorId);

      const [balances, recentLedger, heldItems, recentPayouts, payoutProfile] = await Promise.all([
        InstructorBalanceModel.find({ instructorId }).lean<IInstructorBalance[]>(),
        LedgerEntryModel.find({ instructorId }).sort({ createdAt: -1 }).limit(30).lean<ILedgerEntry[]>(),
        OrderItemModel.find({ instructorId, status: 'ACTIVE', clearedAt: { $in: [null, undefined] } }).limit(30).lean<IOrderItem[]>(),
        PayoutModel.find({ instructorId }).sort({ requestedAt: -1 }).limit(20).lean<IPayout[]>(),
        InstructorPayoutProfileModel.findOne({ instructorId }).lean<IInstructorPayoutProfile | null>(),
      ]);

      res.json({
        releasedCount,
        balances,
        recentLedger,
        heldItems,
        recentPayouts,
        payoutProfile: sanitizePayoutProfile(payoutProfile),
        policy: {
          platformFeePctBps: config.platformFeePctBps,
          clearanceHoldDays: config.clearanceHoldDays,
          minPayoutThresholdMinor: config.minPayoutThresholdMinor,
        },
        capabilities: getPaymentRailCapabilities(),
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to load instructor earnings', error: err.message });
    }
  }
);

// GET /api/instructors/me/payout-profile - Retrieve masked payout destination & KYC status
router.get(
  '/me/payout-profile',
  requireAuth,
  requireRole('INSTRUCTOR', 'PLATFORM_ADMIN'),
  validateQuery(emptyQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const instructorId = req.user?.id || '';
      const profile = await InstructorPayoutProfileModel.findOne({ instructorId }).lean<IInstructorPayoutProfile | null>();
      res.json({
        profile: sanitizePayoutProfile(profile),
        capabilities: getPaymentRailCapabilities(),
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to retrieve payout profile', error: err.message });
    }
  }
);

// PUT /api/instructors/me/payout-profile - Encrypt & store bank transfer destination with AES-256-GCM + AAD
router.put(
  '/me/payout-profile',
  requireAuth,
  requireRole('INSTRUCTOR', 'PLATFORM_ADMIN'),
  validateBody(payoutProfileUpdateSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const instructorId = req.user?.id || '';
      const {
        payoutMethod,
        countryCode,
        accountHolderName,
        bankName,
        accountNumberOrIban,
        routingOrSwift,
        kycDocumentAssetIds,
      } = req.body;

      if (payoutMethod === 'STRIPE_CONNECT') {
        await stripeConnectAdapter.initiateAutomatedDisbursement();
      }

      const existing = await InstructorPayoutProfileModel.findOne({ instructorId }).lean<IInstructorPayoutProfile | null>();
      const profileId = existing?.id || `pp-${uuidv4().slice(0, 12)}`;
      const encrypted = encryptPayoutDestination(
        {
          accountHolderName,
          bankName,
          accountNumberOrIban,
          routingOrSwift,
        },
        { instructorId, profileId }
      );

      const now = new Date().toISOString();
      const updated = await InstructorPayoutProfileModel.findOneAndUpdate(
        { instructorId },
        {
          $set: {
            id: profileId,
            instructorId,
            payoutMethod: 'BANK_TRANSFER_MANUAL',
            countryCode: String(countryCode).toUpperCase(),
            kycDocumentAssetIds: Array.isArray(kycDocumentAssetIds)
              ? kycDocumentAssetIds
              : (existing?.kycDocumentAssetIds || []),
            destinationMasked: encrypted.destinationMasked,
            encryptedDestination: encrypted.encryptedDestination,
            encKeyVersion: encrypted.encKeyVersion,
            kycStatus: 'PENDING',
            updatedAt: now,
          },
        },
        { upsert: true, new: true }
      ).lean<IInstructorPayoutProfile | null>();

      await repo.createAuditLog({
        id: `log-${uuidv4().slice(0, 8)}`,
        tenantId: null,
        actorId: instructorId,
        actorName: req.user?.email || instructorId,
        actorRole: req.user?.activeRole || 'INSTRUCTOR',
        action: 'INSTRUCTOR_PAYOUT_PROFILE_UPDATED',
        resourceType: 'PAYMENT',
        resourceId: profileId,
        details: `Updated masked payout destination ${encrypted.destinationMasked} (${String(countryCode).toUpperCase()}) with key v${encrypted.encKeyVersion}.`,
        ipAddress: req.ip || '127.0.0.1',
        timestamp: now,
      });

      res.json({
        message: 'Payout destination encrypted and queued for KYC verification.',
        profile: sanitizePayoutProfile(updated),
      });
    } catch (err: any) {
      if (typeof err?.statusCode === 'number') {
        res.status(err.statusCode).json({
          error: err.code || 'PAYMENT_RAIL_UNIMPLEMENTED',
          message: err.message,
        });
        return;
      }
      res.status(500).json({ message: 'Failed to save payout profile', error: err.message });
    }
  }
);

// GET /api/instructors/me/payouts - List instructor payout requests
router.get(
  '/me/payouts',
  requireAuth,
  requireRole('INSTRUCTOR', 'PLATFORM_ADMIN'),
  validateQuery(emptyQuerySchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const instructorId = req.user?.id || '';
      const payouts = await PayoutModel.find({ instructorId }).sort({ requestedAt: -1 }).lean<IPayout[]>();
      res.json({ payouts });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to load payouts', error: err.message });
    }
  }
);

// POST /api/instructors/me/payouts - Request manual bank payout
router.post(
  '/me/payouts',
  requireAuth,
  requireRole('INSTRUCTOR', 'PLATFORM_ADMIN'),
  validateBody(instructorPayoutRequestSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const instructorId = req.user?.id || '';
      const currency = String(req.body.currency).toUpperCase();
      const amountMinor = Number(req.body.amountMinor);
      const method = String(req.body.method || 'BANK_TRANSFER_MANUAL').toUpperCase();

      if (method === 'STRIPE_CONNECT') {
        await stripeConnectAdapter.initiateAutomatedDisbursement();
      }

      await ledgerService.releaseEligibleClearances(instructorId);

      const profile = await InstructorPayoutProfileModel.findOne({ instructorId }).lean<IInstructorPayoutProfile | null>();
      if (!profile || profile.kycStatus !== 'VERIFIED') {
        res.status(403).json({
          error: 'PAYOUT_KYC_REQUIRED',
          message: 'Your payout profile must be VERIFIED by an administrator before requesting a payout.',
        });
        return;
      }

      if (amountMinor < config.minPayoutThresholdMinor) {
        res.status(400).json({
          error: 'BELOW_MIN_PAYOUT_THRESHOLD',
          message: `Minimum payout threshold is ${config.minPayoutThresholdMinor} minor units.`,
        });
        return;
      }

      const [balance, openRequested] = await Promise.all([
        InstructorBalanceModel.findOne({ instructorId, currency }).lean<IInstructorBalance | null>(),
        PayoutModel.find({ instructorId, currency, status: 'REQUESTED' }).lean<IPayout[]>(),
      ]);

      const pendingRequestedMinor = openRequested.reduce((sum, p) => sum + (p.amountMinor || 0), 0);
      const availableForRequest = (balance?.availableMinor || 0) - pendingRequestedMinor;
      if (!balance || balance.availableMinor <= 0 || availableForRequest < amountMinor) {
        res.status(409).json({
          error: 'INSUFFICIENT_AVAILABLE_BALANCE',
          message: `Insufficient available balance (${Math.max(0, availableForRequest)} minor units free after open requests) in ${currency}.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const payout = await PayoutModel.create({
        id: `pay-${uuidv4().slice(0, 12)}`,
        instructorId,
        currency,
        amountMinor,
        method: 'BANK_TRANSFER_MANUAL',
        status: 'REQUESTED',
        destinationMasked: profile.destinationMasked,
        countryCode: profile.countryCode,
        requestedBy: instructorId,
        requestedAt: now,
      }).then((doc) => doc.toObject() as IPayout);

      await repo.createAuditLog({
        id: `log-${uuidv4().slice(0, 8)}`,
        tenantId: null,
        actorId: instructorId,
        actorName: req.user?.email || instructorId,
        actorRole: req.user?.activeRole || 'INSTRUCTOR',
        action: 'INSTRUCTOR_PAYOUT_REQUESTED',
        resourceType: 'PAYMENT',
        resourceId: payout.id,
        details: `Requested manual payout of ${currency} ${amountMinor} minor units to ${profile.destinationMasked}.`,
        ipAddress: req.ip || '127.0.0.1',
        timestamp: now,
      });

      res.status(201).json({
        message: 'Manual payout request submitted for administrator review.',
        payout,
      });
    } catch (err: any) {
      if (typeof err?.statusCode === 'number') {
        res.status(err.statusCode).json({
          error: err.code || 'PAYMENT_RAIL_UNIMPLEMENTED',
          message: err.message,
        });
        return;
      }
      res.status(500).json({ message: 'Failed to request payout', error: err.message });
    }
  }
);

export default router;
