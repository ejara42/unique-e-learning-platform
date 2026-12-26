import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import multer from 'multer';
import { config } from '../config';
import { repo } from '../data/dbRepository';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import {
  ISubmission,
  ICertificate,
  ICertificateBrandingSnapshot,
  IAssessment,
  ICourse,
  ITenant,
  IAssessmentStatusHistoryEntry,
  AssessmentWorkflowStatus,
} from '../types';
import { AssessmentModel, SubmissionModel, EnrollmentModel, AssessmentAttemptModel } from '../models';
import { eventBus } from '../events/eventBus';
import { validateBody, validateParams } from '../middleware/validate';
import {
  assessmentSubmissionSchema,
  assessmentTelemetrySchema,
  manualGradingSchema,
  identifierParamsSchema,
  createAssessmentSchema,
  updateAssessmentSchema,
  assessmentReviewDecisionSchema,
  assessmentAttemptSaveSchema,
  courseIdParamsSchema,
  emptyBodySchema,
} from '../validation/schemas';
import {
  ExamImportValidationError,
  MAX_EXAM_UPLOAD_BYTES,
  generateSampleExamXlsxBuffer,
  validateAndParseExamUpload,
} from '../services/examImportService';

const router = Router();

function canUserManageCourse(req: AuthRequest, course: { tenantId?: string | null; instructorId?: string }): boolean {
  const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN' && req.user.globalRole === 'PLATFORM_SUPERADMIN';
  const isInstitutionAdmin = req.user?.activeRole === 'INSTITUTION_ADMIN' && Boolean(req.user.institutionId && req.user.institutionId === course.tenantId);
  const isCourseInstructor = req.user?.activeRole === 'INSTRUCTOR' && Boolean(req.user.id && course.instructorId && course.instructorId === req.user.id);
  return isPlatformAdmin || isInstitutionAdmin || isCourseInstructor;
}

function hasActiveEnrollment(enrollments: Array<{ courseId: string; status: string }>, courseId: string): boolean {
  return enrollments.some(
    e => e.courseId === courseId && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
  );
}

function computeTotalMarks(questions: Array<{ points?: number }>): number {
  return questions.reduce((sum, q) => sum + (Number.isFinite(Number(q.points)) && Number(q.points) > 0 ? Number(q.points) : 0), 0);
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

async function markAttemptSubmitted(attemptId: string, submittedAt: string): Promise<void> {
  const result = await AssessmentAttemptModel.updateOne(
    { id: attemptId, status: 'IN_PROGRESS' },
    { $set: { status: 'SUBMITTED', submittedAt } }
  );
  if (result.matchedCount === 0) {
    const attempt = await AssessmentAttemptModel.findOne({ id: attemptId }).lean<{ status: string } | null>();
    if (attempt?.status !== 'SUBMITTED') {
      throw new Error('Assessment attempt could not be marked as submitted.');
    }
  }
}

function buildBrandingSnapshot(
  course: ICourse | null,
  tenant: ITenant | null
): { institutionName: string; brandingSnapshot: ICertificateBrandingSnapshot } {
  const institutionName =
    tenant?.name?.trim() || course?.institutionName?.trim() || 'Accredited Institution';
  const brandingSnapshot: ICertificateBrandingSnapshot = {
    institutionName,
    logoUrl: tenant?.branding?.logoUrl || undefined,
    sealImageUrl: tenant?.branding?.sealImageUrl || undefined,
    primaryColor: tenant?.branding?.primaryColor || '#1D4ED8',
    secondaryColor: tenant?.branding?.secondaryColor || '#0F172A',
    portalTagline: tenant?.branding?.portalTagline || undefined,
    signatoryName: tenant?.branding?.signatoryName || undefined,
    signatoryTitle: tenant?.branding?.signatoryTitle || undefined,
  };
  return { institutionName, brandingSnapshot };
}

function isLessonOptional(lesson: any): boolean {
  return Boolean(lesson?.isOptional === true || lesson?.optional === true || lesson?.required === false);
}

async function hasLearnerPassedAssessment(assessmentId: string, learnerId: string): Promise<boolean> {
  try {
    const found = await SubmissionModel.exists({
      assessmentId,
      learnerId,
      passed: true,
      status: { $ne: 'NEEDS_MANUAL_REVIEW' },
    });
    if (found) return true;
  } catch {
    // Fallback for unit-test stubs where Mongoose SubmissionModel.exists is not connected
  }

  if (typeof repo.getSubmissionsByStudent === 'function') {
    const subs = await repo.getSubmissionsByStudent(learnerId).catch(() => []);
    return subs.some(
      (s) => s.assessmentId === assessmentId && s.passed === true && s.status !== 'NEEDS_MANUAL_REVIEW'
    );
  }
  return false;
}

async function evaluateCertificateEligibility(
  submission: ISubmission,
  assessment: IAssessment,
  course: ICourse | null
): Promise<{ eligible: boolean; reason?: string }> {
  if (assessment.type !== 'FINAL_EXAM') {
    return { eligible: false, reason: 'Only FINAL_EXAM assessments can issue course completion certificates.' };
  }
  if (assessment.quizMode === 'PRACTICE' || assessment.issueCertificate === false) {
    return { eligible: false, reason: 'Assessment is not eligible for certificate issuance.' };
  }
  if (assessment.status && assessment.status !== 'PUBLISHED') {
    return { eligible: false, reason: 'Assessment must be published before certificates can be issued.' };
  }
  if (submission.status === 'NEEDS_MANUAL_REVIEW' || !submission.passed) {
    return { eligible: false, reason: 'Final examination must be completely graded and passed.' };
  }
  if (!course) {
    return { eligible: false, reason: 'Associated course could not be resolved.' };
  }

  const requiredPassingPct = Math.max(
    Number(assessment.passingScorePct || 0),
    Number(course.completionCriteria?.minimumPassingGradePct || 0)
  );
  if (Number(submission.percentageScore || 0) < requiredPassingPct) {
    return { eligible: false, reason: `Final score below required threshold (${requiredPassingPct}%).` };
  }

  // Verify valid enrollment belonging to the right course and institution
  const directEnrollment = await repo.getEnrollment(course.id, submission.learnerId).catch(() => null);
  const enrollment =
    directEnrollment ||
    (await repo.getEnrollmentsByLearner(submission.learnerId).catch(() => [])).find(
      (e) => e.courseId === course.id
    ) ||
    null;

  if (!enrollment || !['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(enrollment.status)) {
    return { eligible: false, reason: 'Learner does not hold an active enrollment in this course.' };
  }

  if (course.tenantId) {
    if (enrollment.tenantId && enrollment.tenantId !== course.tenantId) {
      return { eligible: false, reason: 'Enrollment institution does not match course institution.' };
    }
    if (assessment.tenantId && assessment.tenantId !== course.tenantId) {
      return { eligible: false, reason: 'Assessment institution does not match course institution.' };
    }
    if (submission.tenantId && submission.tenantId !== course.tenantId) {
      return { eligible: false, reason: 'Submission institution does not match course institution.' };
    }
  }

async function evaluateFinalExamPrerequisites(
  course: ICourse,
  enrollment: { completedLessonIds?: string[] },
  learnerId: string,
  targetAssessmentId: string
): Promise<{ eligible: boolean; reason?: string }> {
  // Verify all mandatory chapter quizzes and required course quiz have been passed
  const courseAssessments = await repo.getAssessmentsByCourseId(course.id, false).catch(() => [] as IAssessment[]);
  const passedModuleIds = new Set<string>();
  const mandatoryPrereqs = courseAssessments.filter(
    (a) =>
      a.id !== targetAssessmentId &&
      a.status !== 'ARCHIVED' &&
      a.status !== 'REJECTED' &&
      (a.quizMode === 'MANDATORY' || course.completionCriteria?.requiredQuizId === a.id)
  );

  for (const prereq of mandatoryPrereqs) {
    const passed = await hasLearnerPassedAssessment(prereq.id, learnerId);
    if (!passed) {
      return {
        eligible: false,
        reason: `Complete and pass prerequisite assessment "${prereq.title}" before taking the final examination.`,
      };
    }
    if (prereq.moduleId) {
      passedModuleIds.add(prereq.moduleId);
    }
  }

  // Verify all required lessons/activities in course modules are completed
  const completedLessonIds = new Set(enrollment.completedLessonIds || []);
  const modules = Array.isArray(course.modules) ? course.modules : [];
  for (const mod of modules) {
    const lessons = Array.isArray(mod.lessons) ? mod.lessons : [];
    for (const lesson of lessons) {
      if (!lesson?.id || isLessonOptional(lesson)) continue;
      const isQuizSatisfied = lesson.contentType === 'QUIZ' && mod.id && passedModuleIds.has(mod.id);
      if (!completedLessonIds.has(lesson.id) && !isQuizSatisfied) {
        return {
          eligible: false,
          reason: 'All required course lessons and activities must be completed before taking the final examination.',
        };
      }
    }
  }

  return { eligible: true };
}

async function evaluateCertificateEligibility(
  submission: ISubmission,
  assessment: IAssessment,
  course: ICourse | null
): Promise<{ eligible: boolean; reason?: string }> {
  if (assessment.type !== 'FINAL_EXAM') {
    return { eligible: false, reason: 'Only FINAL_EXAM assessments can issue course completion certificates.' };
  }
  if (assessment.quizMode === 'PRACTICE' || assessment.issueCertificate === false) {
    return { eligible: false, reason: 'Assessment is not eligible for certificate issuance.' };
  }
  if (assessment.status && assessment.status !== 'PUBLISHED') {
    return { eligible: false, reason: 'Assessment must be published before certificates can be issued.' };
  }
  if (submission.status === 'NEEDS_MANUAL_REVIEW' || !submission.passed) {
    return { eligible: false, reason: 'Final examination must be completely graded and passed.' };
  }
  if (!course) {
    return { eligible: false, reason: 'Associated course could not be resolved.' };
  }

  const requiredPassingPct = Math.max(
    Number(assessment.passingScorePct || 0),
    Number(course.completionCriteria?.minimumPassingGradePct || 0)
  );
  if (Number(submission.percentageScore || 0) < requiredPassingPct) {
    return { eligible: false, reason: `Final score below required threshold (${requiredPassingPct}%).` };
  }

  // Verify valid enrollment belonging to the right course and institution
  const directEnrollment = await repo.getEnrollment(course.id, submission.learnerId).catch(() => null);
  const enrollment =
    directEnrollment ||
    (await repo.getEnrollmentsByLearner(submission.learnerId).catch(() => [])).find(
      (e) => e.courseId === course.id
    ) ||
    null;

  if (!enrollment || !['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(enrollment.status)) {
    return { eligible: false, reason: 'Learner does not hold an active enrollment in this course.' };
  }

  if (course.tenantId) {
    if (enrollment.tenantId && enrollment.tenantId !== course.tenantId) {
      return { eligible: false, reason: 'Enrollment institution does not match course institution.' };
    }
    if (assessment.tenantId && assessment.tenantId !== course.tenantId) {
      return { eligible: false, reason: 'Assessment institution does not match course institution.' };
    }
    if (submission.tenantId && submission.tenantId !== course.tenantId) {
      return { eligible: false, reason: 'Submission institution does not match course institution.' };
    }
  }

  return evaluateFinalExamPrerequisites(course, enrollment, submission.learnerId, assessment.id);
}

async function ensureCertificateForSubmission(
  submission: ISubmission,
  assessment: IAssessment,
  course: ICourse | null,
  learnerName: string
): Promise<ICertificate | undefined> {
  const eligibility = await evaluateCertificateEligibility(submission, assessment, course);
  if (!eligibility.eligible || !course) return undefined;

  const tenant = course.tenantId
    ? await repo.getTenantById(course.tenantId).catch(() => null)
    : null;
  const { institutionName, brandingSnapshot } = buildBrandingSnapshot(course, tenant);
  const tenantVerifyOrigin = tenant?.domains?.[0]
    ? `https://${tenant.domains[0]}`
    : config.frontendUrl;

  const isDistinction = submission.percentageScore >= 90;
  const customCertTitle = assessment.certificateTitle?.trim();
  const certNumber = `EDU-${new Date().getFullYear()}-${uuidv4().slice(0, 4).toUpperCase()}-${uuidv4().slice(0, 4).toUpperCase()}`;
  const verificationHash = crypto
    .createHmac('sha256', config.certificateSigningSecret)
    .update(`${submission.learnerId}-${submission.courseId}-${certNumber}`)
    .digest('hex');
  const candidate: ICertificate = {
    id: `cert-${uuidv4().slice(0, 8)}`,
    certificateNumber: certNumber,
    verificationHash,
    tenantId: course.tenantId || null,
    learnerId: submission.learnerId,
    learnerName,
    courseId: submission.courseId,
    courseTitle: course.title || 'Certified Course',
    assessmentId: assessment.id,
    assessmentTitle: assessment.title,
    institutionName,
    brandingSnapshot,
    issueDate: new Date().toISOString(),
    gradePercentage: submission.percentageScore,
    qrCodeData: `${tenantVerifyOrigin}/verify/${certNumber}`,
    status: 'VALID',
    type: isDistinction || customCertTitle ? 'ACHIEVEMENT' : 'COMPLETION',
    achievementTitle:
      customCertTitle || (isDistinction ? 'Certificate of Academic Excellence with Distinction' : undefined),
  };
  const { certificate, created } = await repo.createCertificateIfAbsent(candidate);
  if (created) eventBus.publish('CERTIFICATE_ISSUED', certificate.certificateNumber, certificate);
  const enrollmentUpdate = await EnrollmentModel.updateOne(
    { courseId: submission.courseId, learnerId: submission.learnerId },
    {
      $set: {
        certificateId: certificate.certificateNumber,
        status: 'COMPLETED',
        progressPercentage: 100,
        finalGrade: submission.percentageScore,
        completedAt: new Date().toISOString(),
      },
    }
  );
  if (enrollmentUpdate.matchedCount === 0) {
    throw new Error('Certificate was issued but the learner enrollment could not be updated.');
  }
  return certificate;
}

function buildSubmissionResponse(
  assessment: IAssessment,
  submission: ISubmission,
  certificate?: ICertificate
) {
  const releaseNow = assessment.releaseResultsImmediately !== false;
  const shouldIssueCertificate = assessment.type === 'FINAL_EXAM' && assessment.issueCertificate !== false;
  const needsManualReview = submission.status === 'NEEDS_MANUAL_REVIEW';
  return {
    message: submission.passed
      ? !shouldIssueCertificate
        ? 'Assessment graded: PASSED! Your score has been recorded.'
        : certificate?.type === 'ACHIEVEMENT'
          ? 'Assessment graded: PASSED WITH DISTINCTION! Achievement certificate awarded.'
          : certificate
            ? 'Assessment graded: PASSED! Course completion certificate issued.'
            : 'Assessment graded: PASSED! Score recorded. Complete all required course lessons and mandatory quizzes to unlock your certificate.'
      : 'Assessment submitted cleanly.',
    submission: releaseNow
      ? submission
      : {
          id: submission.id,
          submittedAt: submission.submittedAt,
          status: submission.status,
          resultsWithheld: true,
        },
    totalScoreEarned: releaseNow ? submission.totalScoreEarned : undefined,
    totalScoreMax: releaseNow ? submission.totalScoreMax : undefined,
    percentageScore: releaseNow ? submission.percentageScore : undefined,
    passed: releaseNow ? submission.passed : undefined,
    pendingManualGrading: needsManualReview,
    resultsReleased: releaseNow,
    certificate: releaseNow ? certificate : undefined,
    questionFeedback:
      releaseNow && !needsManualReview
        ? assessment.questions.map((question) => {
            const graded = submission.answers.find((answer) => answer.questionId === question.id);
            return {
              questionId: question.id,
              prompt: question.prompt,
              scoreAwarded: graded?.scoreAwarded || 0,
              maxMarks: graded?.maxMarks || question.points,
              correctAnswer:
                question.type === 'MCQ' || question.type === 'TRUE_FALSE'
                  ? question.options?.[question.correctAnswerIndex ?? 0]
                  : question.acceptableAnswers?.[0],
              explanation: question.explanation,
            };
          })
        : undefined,
  };
}

function appendStatusHistory(
  existingHistory: IAssessmentStatusHistoryEntry[] | undefined,
  status: AssessmentWorkflowStatus,
  req: AuthRequest,
  reason?: string
): IAssessmentStatusHistoryEntry[] {
  return [
    ...(Array.isArray(existingHistory) ? existingHistory : []),
    {
      status,
      changedBy: req.user?.id || 'system',
      changedByName: req.user?.fullName || 'Authorized User',
      changedByRole: req.user?.activeRole || 'INSTRUCTOR',
      ...(reason ? { reason } : {}),
      timestamp: new Date().toISOString(),
    },
  ];
}

function serializeAssessmentForCaller(assessment: IAssessment, isInstructorOrReviewer: boolean) {
  const computedTotalMarks = assessment.totalMarks ?? computeTotalMarks(assessment.questions || []);
  const questions = isInstructorOrReviewer
    ? assessment.questions
    : (assessment.questions || []).map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        points: q.points,
      }));

  return {
    id: assessment.id,
    courseId: assessment.courseId,
    tenantId: assessment.tenantId || null,
    moduleId: assessment.moduleId,
    chapterTitle: assessment.chapterTitle,
    status: assessment.status || 'PUBLISHED',
    quizMode: assessment.quizMode || 'GRADED',
    maxAttempts: assessment.maxAttempts ?? 3,
    releaseResultsImmediately: assessment.releaseResultsImmediately !== false,
    totalMarks: computedTotalMarks,
    title: assessment.title,
    type: assessment.type,
    instructions: assessment.instructions,
    durationMinutes: assessment.durationMinutes,
    passingScorePct: assessment.passingScorePct,
    issueCertificate: assessment.issueCertificate !== false,
    certificateTitle: assessment.certificateTitle,
    ...(isInstructorOrReviewer
      ? {
          createdBy: assessment.createdBy,
          createdByName: assessment.createdByName,
          submittedForReviewAt: assessment.submittedForReviewAt,
          reviewedBy: assessment.reviewedBy,
          reviewedByName: assessment.reviewedByName,
          reviewedAt: assessment.reviewedAt,
          rejectionReason: assessment.rejectionReason,
          statusHistory: assessment.statusHistory || [],
        }
      : {}),
    questions,
  };
}

const examFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_EXAM_UPLOAD_BYTES,
    files: 1,
  },
}).single('file');

function handleExamUploadMultipart(req: Request, res: Response, next: NextFunction): void {
  examFileUpload(req, res, (err: any) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        error: 'FILE_TOO_LARGE',
        message: `Uploaded examination file exceeds the ${Math.round(MAX_EXAM_UPLOAD_BYTES / (1024 * 1024))} MB security limit.`,
      });
      return;
    }
    res.status(400).json({
      error: 'UPLOAD_ERROR',
      message: err?.message || 'Unable to process uploaded examination file.',
    });
  });
}

// GET /api/assessments/import/template.xlsx - Download standardized sample Excel import template
router.get('/import/template.xlsx', async (_req: Request, res: Response) => {
  try {
    const buffer = await generateSampleExamXlsxBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="edusphere-exam-import-template.xlsx"');
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to generate Excel exam template', error: err.message });
  }
});

// POST /api/assessments/import/parse - Securely upload, verify, and parse .xlsx / .csv exam questions
router.post(
  '/import/parse',
  requireAuth,
  requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'),
  handleExamUploadMultipart,
  async (req: AuthRequest, res: Response) => {
    try {
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file) {
        res.status(400).json({
          error: 'MISSING_FILE',
          message: 'Please attach an Excel (.xlsx) or CSV (.csv) file under field "file".',
        });
        return;
      }

      const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
      if (courseId) {
        const course = await repo.getCourseById(courseId);
        if (!course) {
          res.status(404).json({ message: 'Target course not found' });
          return;
        }
        if (!canUserManageCourse(req, course)) {
          res.status(403).json({
            message: 'Forbidden: You do not have permission to import examination questions for this course.',
          });
          return;
        }
      }

      const parsed = await validateAndParseExamUpload({
        fileName: file.originalname,
        buffer: file.buffer,
      });

      res.json(parsed);
    } catch (err: any) {
      if (err instanceof ExamImportValidationError) {
        res.status(err.statusCode).json({
          error: err.code,
          message: err.message,
        });
        return;
      }
      res.status(500).json({ message: 'Failed to parse uploaded examination file', error: err.message });
    }
  }
);

// GET /api/assessments/review-queue - Academic Reviewer / Admin queue of exams pending approval
router.get(
  '/review-queue',
  requireAuth,
  requireRole('INSTITUTION_ADMIN', 'PLATFORM_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const isPlatformAdmin = req.user?.globalRole === 'PLATFORM_SUPERADMIN';
      const filter: Record<string, unknown> = { status: 'PENDING_REVIEW' };
      if (!isPlatformAdmin && req.user?.institutionId) {
        filter.tenantId = req.user.institutionId;
      }
      const pending = await AssessmentModel.find(filter).sort({ submittedForReviewAt: -1, updatedAt: -1 }).lean();
      res.json({ assessments: pending });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to load examination review queue', error: err.message });
    }
  }
);

// POST /api/assessments - Instructor or Admin creates an assessment/exam (always initialized in DRAFT status)
router.post('/', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateBody(createAssessmentSchema), async (req: AuthRequest, res: Response) => {
  try {
    const {
      courseId,
      moduleId,
      chapterTitle,
      quizMode,
      maxAttempts,
      releaseResultsImmediately,
      title,
      type,
      instructions,
      durationMinutes,
      passingScorePct,
      issueCertificate,
      certificateTitle,
      questions,
    } = req.body;

    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Target course not found' });
      return;
    }

    if (!canUserManageCourse(req, course)) {
      res.status(403).json({ message: 'Forbidden: You do not have permission to author assessments for this course' });
      return;
    }

    const matchedModule = moduleId
      ? course.modules?.find(m => m.id === moduleId)
      : undefined;

    const formattedQuestions = questions.map((q: any, idx: number) => ({
      id: q.id || `q-${idx + 1}-${uuidv4().slice(0, 6)}`,
      type: q.type || 'MCQ',
      prompt: q.prompt,
      options: q.options || [],
      correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0,
      acceptableAnswers: Array.isArray(q.acceptableAnswers) ? q.acceptableAnswers : undefined,
      points: Number(q.points) > 0 ? Number(q.points) : 1,
      explanation: q.explanation?.trim() || undefined,
    }));

    const totalMarks = computeTotalMarks(formattedQuestions);
    const resolvedType = type || 'FINAL_EXAM';
    const resolvedIssueCertificate =
      resolvedType === 'FINAL_EXAM'
        ? typeof issueCertificate === 'boolean'
          ? issueCertificate
          : true
        : false;

    // Feature 3: Every newly created or imported examination starts in DRAFT status
    const initialStatus: AssessmentWorkflowStatus = 'DRAFT';

    const newAssessment: IAssessment = {
      id: `assessment-${uuidv4().slice(0, 8)}`,
      courseId,
      tenantId: course.tenantId || req.user?.institutionId || null,
      moduleId: moduleId?.trim() || undefined,
      chapterTitle: matchedModule?.title || chapterTitle?.trim() || undefined,
      status: initialStatus,
      quizMode: quizMode || 'GRADED',
      maxAttempts: typeof maxAttempts === 'number' ? maxAttempts : quizMode === 'PRACTICE' ? 0 : 3,
      releaseResultsImmediately: typeof releaseResultsImmediately === 'boolean' ? releaseResultsImmediately : true,
      totalMarks,
      title: title || `${course.title} Examination`,
      type: resolvedType,
      instructions: instructions || 'Please complete all questions before the countdown timer expires. Tab switching is logged.',
      durationMinutes: durationMinutes || 30,
      passingScorePct: passingScorePct || 75,
      issueCertificate: resolvedIssueCertificate,
      certificateTitle: certificateTitle?.trim() || undefined,
      createdBy: req.user?.id,
      createdByName: req.user?.fullName,
      statusHistory: appendStatusHistory([], initialStatus, req, 'Examination created as Draft'),
      questions: formattedQuestions,
    };

    await repo.createAssessment(newAssessment);

    res.status(201).json({
      message: 'Examination saved as Draft. Preview and submit for academic review before publishing.',
      assessment: newAssessment,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to create assessment', error: err.message });
  }
});

// PATCH /api/assessments/:id - Update DRAFT or REJECTED assessment (locked when APPROVED/PUBLISHED with active exams)
router.patch('/:id', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(updateAssessmentSchema), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await repo.getAssessmentById(req.params.id as string);
    if (!existing) {
      res.status(404).json({ message: 'Assessment not found' });
      return;
    }

    const course = await repo.getCourseById(existing.courseId);
    if (!course) {
      res.status(404).json({ message: 'Associated course not found' });
      return;
    }

    if (!canUserManageCourse(req, course)) {
      res.status(403).json({ message: 'Forbidden: You do not have permission to update this assessment' });
      return;
    }

    const currentStatus = existing.status || 'PUBLISHED';
    const isMutatingContent = Boolean(
      req.body.questions ||
      req.body.title ||
      req.body.passingScorePct !== undefined ||
      req.body.durationMinutes !== undefined ||
      req.body.instructions !== undefined
    );

    if (isMutatingContent && ['APPROVED', 'PUBLISHED', 'ARCHIVED'].includes(currentStatus)) {
      res.status(409).json({
        error: 'EXAM_LOCKED',
        message: `Cannot edit questions or marks while examination is ${currentStatus}. Revisions are permitted only for DRAFT or REJECTED examinations.`,
      });
      return;
    }

    if (req.body.status === 'PUBLISHED' && currentStatus !== 'APPROVED' && req.user?.globalRole !== 'PLATFORM_SUPERADMIN') {
      res.status(409).json({
        error: 'APPROVAL_REQUIRED',
        message: 'Examinations must be Approved by an administrator or reviewer before publishing to students.',
      });
      return;
    }

    const updates: Partial<IAssessment> = { ...req.body };
    if (req.body.moduleId !== undefined) {
      const cleanModuleId = String(req.body.moduleId).trim();
      if (!cleanModuleId) {
        updates.moduleId = undefined;
        updates.chapterTitle = undefined;
      } else {
        const mod = course.modules?.find(m => m.id === cleanModuleId);
        updates.moduleId = cleanModuleId;
        updates.chapterTitle = mod?.title || req.body.chapterTitle;
      }
    }

    if (Array.isArray(req.body.questions)) {
      const formatted = req.body.questions.map((q: any, idx: number) => ({
        id: q.id || `q-${idx + 1}-${uuidv4().slice(0, 6)}`,
        type: q.type || 'MCQ',
        prompt: q.prompt,
        options: q.options || [],
        correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0,
        acceptableAnswers: Array.isArray(q.acceptableAnswers) ? q.acceptableAnswers : undefined,
        points: Number(q.points) > 0 ? Number(q.points) : 1,
        explanation: q.explanation?.trim() || undefined,
      }));
      updates.questions = formatted;
      updates.totalMarks = computeTotalMarks(formatted);
    }

    if (req.body.status && req.body.status !== currentStatus) {
      updates.statusHistory = appendStatusHistory(existing.statusHistory, req.body.status, req);
    }

    const updated = await repo.updateAssessment(existing.id, updates);
    res.json({
      message: updates.status === 'PUBLISHED' ? 'Approved examination published!' : 'Assessment updated successfully.',
      assessment: updated,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update assessment', error: err.message });
  }
});

// POST /api/assessments/:id/submit-review - Instructor submits Draft or Rejected exam for review
router.post('/:id/submit-review', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(emptyBodySchema), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await repo.getAssessmentById(req.params.id as string);
    if (!existing) {
      res.status(404).json({ message: 'Assessment not found' });
      return;
    }
    const course = await repo.getCourseById(existing.courseId);
    if (course && !canUserManageCourse(req, course)) {
      res.status(403).json({ message: 'Forbidden: Only course authors or administrators can submit this examination.' });
      return;
    }
    const currentStatus = existing.status || 'DRAFT';
    if (!['DRAFT', 'REJECTED'].includes(currentStatus)) {
      res.status(409).json({
        message: `Only DRAFT or REJECTED examinations can be submitted for review (current status: ${currentStatus}).`,
      });
      return;
    }

    const updated = await repo.updateAssessment(existing.id, {
      status: 'PENDING_REVIEW',
      submittedForReviewAt: new Date().toISOString(),
      rejectionReason: undefined,
      statusHistory: appendStatusHistory(existing.statusHistory, 'PENDING_REVIEW', req, 'Submitted for academic review'),
    });

    res.json({
      message: 'Examination submitted for academic approval review.',
      assessment: updated,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to submit examination for review', error: err.message });
  }
});

// POST /api/assessments/:id/review - Admin / Academic Reviewer approves or rejects submitted exam
router.post('/:id/review', requireAuth, requireRole('INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(assessmentReviewDecisionSchema), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await repo.getAssessmentById(req.params.id as string);
    if (!existing) {
      res.status(404).json({ message: 'Assessment not found' });
      return;
    }
    const course = await repo.getCourseById(existing.courseId);
    if (
      req.user?.globalRole !== 'PLATFORM_SUPERADMIN' &&
      course?.tenantId &&
      req.user?.institutionId !== course.tenantId
    ) {
      res.status(403).json({ message: 'Forbidden: Cannot review examinations belonging to another organization.' });
      return;
    }

    const { decision, reason } = req.body as { decision: 'APPROVE' | 'REJECT'; reason?: string };
    const nextStatus: AssessmentWorkflowStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    const reviewedAt = new Date().toISOString();

    const updated = await repo.updateAssessment(existing.id, {
      status: nextStatus,
      reviewedBy: req.user?.id,
      reviewedByName: req.user?.fullName,
      reviewedAt,
      rejectionReason: decision === 'REJECT' ? reason : undefined,
      statusHistory: appendStatusHistory(existing.statusHistory, nextStatus, req, reason),
    });

    if (existing.createdBy) {
      try {
        const { dispatchPersistentNotification } = await import('./notificationRoutes');
        await dispatchPersistentNotification({
          userId: existing.createdBy,
          tenantId: course?.tenantId || null,
          type: decision === 'APPROVE' ? 'COURSE_APPROVED' : 'COURSE_REJECTED',
          title: decision === 'APPROVE' ? 'Examination Approved' : 'Examination Revision Requested',
          message:
            decision === 'APPROVE'
              ? `"${existing.title}" has been approved and is ready to publish.`
              : `"${existing.title}" was rejected: ${reason}`,
          actionUrl: '/teacher-studio',
        });
      } catch {
        // non-fatal notification dispatch
      }
    }

    res.json({
      message: decision === 'APPROVE' ? 'Examination approved.' : 'Examination rejected with feedback.',
      assessment: updated,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to review examination', error: err.message });
  }
});

// POST /api/assessments/:id/publish - Publish an APPROVED examination to enrolled students
router.post('/:id/publish', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(emptyBodySchema), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await repo.getAssessmentById(req.params.id as string);
    if (!existing) {
      res.status(404).json({ message: 'Assessment not found' });
      return;
    }
    const course = await repo.getCourseById(existing.courseId);
    if (course && !canUserManageCourse(req, course)) {
      res.status(403).json({ message: 'Forbidden: Not authorized to publish this examination.' });
      return;
    }
    if ((existing.status || 'DRAFT') !== 'APPROVED') {
      res.status(409).json({
        error: 'APPROVAL_REQUIRED',
        message: 'Only APPROVED examinations can be published to students. Submit for review first.',
      });
      return;
    }

    const updated = await repo.updateAssessment(existing.id, {
      status: 'PUBLISHED',
      statusHistory: appendStatusHistory(existing.statusHistory, 'PUBLISHED', req, 'Published to enrolled learners'),
    });

    res.json({
      message: 'Examination published and unlocked for eligible enrolled learners.',
      assessment: updated,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to publish examination', error: err.message });
  }
});

// POST /api/assessments/:id/archive - Archive an examination
router.post('/:id/archive', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(emptyBodySchema), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await repo.getAssessmentById(req.params.id as string);
    if (!existing) {
      res.status(404).json({ message: 'Assessment not found' });
      return;
    }
    const course = await repo.getCourseById(existing.courseId);
    if (course && !canUserManageCourse(req, course)) {
      res.status(403).json({ message: 'Forbidden' });
      return;
    }

    const updated = await repo.updateAssessment(existing.id, {
      status: 'ARCHIVED',
      statusHistory: appendStatusHistory(existing.statusHistory, 'ARCHIVED', req, 'Archived'),
    });
    res.json({ message: 'Examination archived.', assessment: updated });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to archive examination', error: err.message });
  }
});

// DELETE /api/assessments/:id - Remove an authored draft or assessment (Instructor/Admin only)
router.delete('/:id', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await repo.getAssessmentById(req.params.id as string);
    if (!existing) {
      res.status(404).json({ message: 'Assessment not found' });
      return;
    }
    const course = await repo.getCourseById(existing.courseId);
    if (course && !canUserManageCourse(req, course)) {
      res.status(403).json({ message: 'Forbidden: You do not have permission to delete this assessment' });
      return;
    }
    await repo.deleteAssessment(existing.id);
    res.json({ message: 'Assessment deleted successfully', assessmentId: existing.id });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to delete assessment', error: err.message });
  }
});

// GET /api/assessments/course/:courseId/chapters-progress - Chapter quiz results & mandatory gate locks
router.get('/course/:courseId/chapters-progress', requireAuth, validateParams(courseIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const courseId = req.params.courseId as string;
    const learnerId = req.user?.id || '';
    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const publishedAssessments = await repo.getAssessmentsByCourseId(courseId, false);
    let submissions: any[] = [];
    try {
      submissions = await SubmissionModel.find({ courseId, learnerId }).lean();
    } catch {
      submissions = [];
    }

    const modules = [...(course.modules || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
    let blockedByPreviousMandatory = false;
    let blockingQuizTitle: string | null = null;

    const chapters = modules.map((mod) => {
      const modQuiz = publishedAssessments.find(a => a.moduleId === mod.id);
      const quizSubs = modQuiz ? submissions.filter(s => s.assessmentId === modQuiz.id) : [];
      const bestSub = quizSubs.reduce<any>(
        (best, cur) => (!best || (cur.percentageScore || 0) > (best.percentageScore || 0) ? cur : best),
        null
      );
      const passedQuiz = Boolean(bestSub?.passed);
      const isLocked = blockedByPreviousMandatory;
      const lockReason = isLocked
        ? blockingQuizTitle
          ? `Complete and pass "${blockingQuizTitle}" in a prior chapter to unlock this chapter.`
          : 'Complete the previous mandatory chapter quiz to unlock this chapter.'
        : undefined;
      if (modQuiz?.quizMode === 'MANDATORY' && !passedQuiz) {
        blockedByPreviousMandatory = true;
        blockingQuizTitle = blockingQuizTitle || modQuiz.title;
      }

      const quizSummary = modQuiz
        ? {
            id: modQuiz.id,
            title: modQuiz.title,
            quizMode: modQuiz.quizMode || 'GRADED',
            passingScorePct: modQuiz.passingScorePct,
            maxAttempts: modQuiz.maxAttempts ?? 3,
            attemptsUsed: quizSubs.length,
            passed: passedQuiz,
            bestScorePct: bestSub?.percentageScore ?? null,
            totalMarks: modQuiz.totalMarks ?? computeTotalMarks(modQuiz.questions || []),
          }
        : null;

      return {
        moduleId: mod.id,
        title: mod.title,
        locked: isLocked,
        lockReason,
        quizId: quizSummary?.id ?? null,
        quizTitle: quizSummary?.title ?? null,
        quizMode: quizSummary?.quizMode ?? null,
        passed: quizSummary?.passed ?? false,
        attemptsUsed: quizSummary?.attemptsUsed ?? 0,
        maxAttempts: quizSummary?.maxAttempts ?? 3,
        bestScorePct: quizSummary?.bestScorePct ?? null,
        quiz: quizSummary,
      };
    });

    res.json({ chapters });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to retrieve chapter quiz progression', error: err.message });
  }
});

// GET /api/assessments/course/:courseId/list - List all quizzes & exams (drafts/review visible only to instructors/admins)
router.get('/course/:courseId/list', requireAuth, validateParams(courseIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const courseId = req.params.courseId as string;
    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isInstructorOrAdmin = canUserManageCourse(req, course);
    const assessments = await repo.getAssessmentsByCourseId(courseId, isInstructorOrAdmin);
    res.json({ assessments: assessments.map(a => serializeAssessmentForCaller(a, isInstructorOrAdmin)) });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving assessments for course', error: err.message });
  }
});

// GET /api/assessments/course/:courseId - Fetch published exam for a specific course
router.get('/course/:courseId', requireAuth, validateParams(courseIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const courseId = req.params.courseId as string;
    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isInstructorOrAdmin = canUserManageCourse(req, course);
    const assessment = await repo.getAssessmentByCourseId(courseId, isInstructorOrAdmin);
    if (!assessment) {
      res.json({ assessment: null });
      return;
    }

    res.json({ assessment: serializeAssessmentForCaller(assessment, isInstructorOrAdmin) });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving assessment for course', error: err.message });
  }
});

// GET /api/assessments/:id - Fetch exam questions (strips answer keys & blocks unpublished exams for learners)
router.get('/:id', requireAuth, validateParams(identifierParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    let assessment = await repo.getAssessmentById(req.params.id as string);
    if (!assessment) {
      assessment = await repo.getAssessmentByCourseId(req.params.id as string, false);
    }
    if (!assessment) {
      res.status(404).json({ message: 'Assessment not found. The instructor has not yet authored an assessment for this course.' });
      return;
    }

    const course = await repo.getCourseById(assessment.courseId);
    if (!course || !course.isPublished) {
      res.status(404).json({ message: 'Assessment course is unavailable' });
      return;
    }

    const userId = req.user?.id || '';
    const isManager = canUserManageCourse(req, course);
    const currentStatus = assessment.status || 'PUBLISHED';
    if (currentStatus !== 'PUBLISHED' && !isManager) {
      res.status(404).json({ message: 'Examination is not yet approved and published for student access.' });
      return;
    }

    const enrollments = await repo.getEnrollmentsByLearner(userId);
    if (!isManager && !hasActiveEnrollment(enrollments, course.id)) {
      res.status(403).json({ message: 'Active course enrollment is required to access this assessment.' });
      return;
    }

    if (course.visibility === 'INSTITUTION_RESTRICTED' && course.tenantId) {
      const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN';
      const isAuthorizedTenant = req.user?.institutionId === course.tenantId;
      if (!isPlatformAdmin && !isAuthorizedTenant) {
        res.status(403).json({ message: 'Forbidden: This assessment is restricted to members of the offering institution.' });
        return;
      }
    }

    res.json({ assessment: serializeAssessmentForCaller(assessment, isManager) });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving assessment', error: err.message });
  }
});

// GET /api/assessments/:id/my-submission - Retrieve authenticated learner's submission & feedback
router.get('/:id/my-submission', requireAuth, validateParams(identifierParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const submission = await SubmissionModel.findOne({
      $or: [{ assessmentId: req.params.id as string }, { id: req.params.id as string }],
      learnerId: req.user?.id,
    }).sort({ submittedAt: -1 }).lean();

    if (!submission) {
      res.status(404).json({ message: 'No submission found for this assessment' });
      return;
    }

    res.json({ submission });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to retrieve your submission', error: err.message });
  }
});

// POST /api/assessments/:id/start - Begin or resume an authoritative timed exam session
router.post('/:id/start', requireAuth, validateParams(identifierParamsSchema), validateBody(emptyBodySchema), async (req: AuthRequest, res: Response) => {
  try {
    const learnerId = req.user?.id || '';
    let assessment = await repo.getAssessmentById(req.params.id as string);
    if (!assessment) {
      assessment = await repo.getAssessmentByCourseId(req.params.id as string);
    }
    if (!assessment || (assessment.status && assessment.status !== 'PUBLISHED')) {
      res.status(404).json({ message: 'Assessment is unavailable or not yet published' });
      return;
    }

    const course = await repo.getCourseById(assessment.courseId);
    if (!course || !course.isPublished) {
      res.status(404).json({ message: 'Assessment course is unavailable' });
      return;
    }

    const enrollments = await repo.getEnrollmentsByLearner(learnerId);
    const activeEnrollment = enrollments.find(
      (e) => e.courseId === course.id && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
    );
    const isManager = canUserManageCourse(req, course);
    if (!isManager && !activeEnrollment) {
      res.status(403).json({ message: 'Active course enrollment is required before starting this assessment.' });
      return;
    }

    if (
      !isManager &&
      activeEnrollment &&
      assessment.type === 'FINAL_EXAM' &&
      assessment.issueCertificate !== false
    ) {
      const prereqCheck = await evaluateFinalExamPrerequisites(course, activeEnrollment, learnerId, assessment.id);
      if (!prereqCheck.eligible) {
        res.status(403).json({
          error: 'FINAL_EXAM_LOCKED',
          message: prereqCheck.reason || 'Complete all required course lessons and prerequisites before taking the final examination.',
        });
        return;
      }
    }

    let maxAttempts = assessment.maxAttempts ?? 5;
    if (assessment.quizMode === 'PRACTICE' && assessment.maxAttempts === 0) {
      maxAttempts = 9999;
    } else if (course.tenantId && !assessment.maxAttempts) {
      const tenant = await repo.getTenantById(course.tenantId);
      if (tenant?.settings?.maxExamAttempts) {
        maxAttempts = tenant.settings.maxExamAttempts;
      }
    }

    const existingActive = await AssessmentAttemptModel.findOne({
      assessmentId: assessment.id,
      learnerId,
      status: 'IN_PROGRESS',
    }).lean() as any;

    if (existingActive) {
      if (Date.now() <= Date.parse(existingActive.expiresAt)) {
        res.json({ attempt: existingActive, resumed: true });
        return;
      }
      await AssessmentAttemptModel.updateOne({ id: existingActive.id }, { $set: { status: 'EXPIRED' } });
    }

    const priorSubmissions = await SubmissionModel.countDocuments({ assessmentId: assessment.id, learnerId });
    if (maxAttempts > 0 && priorSubmissions >= maxAttempts) {
      res.status(403).json({
        error: 'MAX_ATTEMPTS_REACHED',
        message: `Maximum allowed attempts (${maxAttempts}) reached for this assessment.`,
      });
      return;
    }

    const nowMs = Date.now();
    const durationMs = Math.max(1, assessment.durationMinutes || 30) * 60_000;
    const attempt = await AssessmentAttemptModel.create({
      id: `att-${uuidv4().slice(0, 10)}`,
      assessmentId: assessment.id,
      courseId: assessment.courseId,
      learnerId,
      attemptNumber: priorSubmissions + 1,
      startedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + durationMs).toISOString(),
      status: 'IN_PROGRESS',
      currentQuestionIndex: 0,
      flaggedQuestionIds: [],
      answers: [],
    });

    res.status(201).json({ attempt, resumed: false });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to start assessment session', error: err.message });
  }
});

// PUT /api/assessments/:id/attempt/save - Incremental autosave during one-question-at-a-time navigation
router.put('/:id/attempt/save', requireAuth, validateParams(identifierParamsSchema), validateBody(assessmentAttemptSaveSchema), async (req: AuthRequest, res: Response) => {
  try {
    const learnerId = req.user?.id || '';
    const assessmentIdParam = req.params.id as string;
    const attempt = await AssessmentAttemptModel.findOne({
      assessmentId: assessmentIdParam,
      learnerId,
      status: 'IN_PROGRESS',
    });

    if (!attempt) {
      res.status(404).json({ message: 'No active in-progress examination attempt found' });
      return;
    }

    if (Date.now() > Date.parse(attempt.expiresAt) + 60_000) {
      attempt.status = 'EXPIRED';
      await attempt.save();
      res.status(409).json({
        error: 'ATTEMPT_EXPIRED',
        message: 'Cannot save answers: examination time limit has expired.',
      });
      return;
    }

    const { answers, flaggedQuestionIds, currentQuestionIndex } = req.body;
    const nowIso = new Date().toISOString();
    attempt.answers = (answers || []).map((a: any) => ({
      questionId: a.questionId,
      selectedOption: a.selectedOption,
      textAnswer: a.textAnswer,
      updatedAt: nowIso,
    }));
    if (Array.isArray(flaggedQuestionIds)) attempt.flaggedQuestionIds = flaggedQuestionIds;
    if (typeof currentQuestionIndex === 'number') attempt.currentQuestionIndex = currentQuestionIndex;
    await attempt.save();

    res.json({
      savedAt: nowIso,
      answeredCount: attempt.answers.length,
      attempt: attempt.toObject(),
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to autosave examination progress', error: err.message });
  }
});

// POST /api/assessments/:id/submit - Submit answers and auto-grade
router.post('/:id/submit', requireAuth, validateParams(identifierParamsSchema), validateBody(assessmentSubmissionSchema), async (req: AuthRequest, res: Response) => {
  try {
    const allowedSubmitRoles = ['STUDENT', 'INDEPENDENT_LEARNER', 'INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'];
    if (!allowedSubmitRoles.includes(req.user?.activeRole || '')) {
      res.status(403).json({ message: 'Forbidden: Current role is not authorized to submit assessments or examinations.' });
      return;
    }

    let assessment = await repo.getAssessmentById(req.params.id as string);
    if (!assessment) {
      assessment = await repo.getAssessmentByCourseId(req.params.id as string, false);
    }
    if (!assessment || (assessment.status && assessment.status !== 'PUBLISHED')) {
      res.status(404).json({ message: 'Assessment is unavailable or not yet published' });
      return;
    }

    const course = await repo.getCourseById(assessment.courseId);
    if (!course || !course.isPublished) {
      res.status(404).json({ message: 'Assessment course is unavailable' });
      return;
    }

    const enrollments = await repo.getEnrollmentsByLearner(req.user?.id || '');
    if (!hasActiveEnrollment(enrollments, course.id)) {
      res.status(403).json({ message: 'Active course enrollment is required to submit this assessment.' });
      return;
    }

    if (course.visibility === 'INSTITUTION_RESTRICTED' && course.tenantId) {
      const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN';
      const isAuthorizedTenant = req.user?.institutionId === course.tenantId;
      if (!isPlatformAdmin && !isAuthorizedTenant) {
        res.status(403).json({ message: 'Forbidden: Cannot submit assessment for an institution you do not belong to.' });
        return;
      }
    }

    if (!req.user?.id) {
      res.status(401).json({ message: 'Unauthorized: Authenticated learner identity required' });
      return;
    }

    const { answers, proctoringFlags, startedAt, attemptId } = req.body;
    const learnerId = req.user.id;

    let activeAttempt: any;
    if (attemptId) {
      activeAttempt = await AssessmentAttemptModel.findOne({
        id: attemptId,
        assessmentId: assessment.id,
        learnerId,
      }).lean();
      if (!activeAttempt) {
        res.status(404).json({ message: 'Assessment attempt not found.' });
        return;
      }
    } else {
      activeAttempt = await AssessmentAttemptModel.findOne({
        assessmentId: assessment.id,
        learnerId,
        status: 'IN_PROGRESS',
      }).lean();
    }

    if (startedAt) {
      const parsedStartMs = Date.parse(startedAt);
      if (Number.isNaN(parsedStartMs) || parsedStartMs > Date.now() + 60_000) {
        res.status(400).json({ message: 'Invalid assessment start timestamp provided.' });
        return;
      }
    }

    if (!activeAttempt) {
      const previousSubmission = await SubmissionModel.findOne({
        assessmentId: assessment.id,
        learnerId,
      }).sort({ submittedAt: -1 }).lean<ISubmission | null>();
      if (!previousSubmission) {
        res.status(409).json({
          error: 'ATTEMPT_REQUIRED',
          message: 'Start an assessment attempt before submitting answers.',
        });
        return;
      }

      const previous = previousSubmission;
      const certificate = await ensureCertificateForSubmission(previous, assessment, course, req.user.fullName);
      res.json(buildSubmissionResponse(assessment, previous, certificate));
      return;
    }

    const existingSubmission = await SubmissionModel.findOne({
      attemptId: activeAttempt.id,
      assessmentId: assessment.id,
      learnerId,
    }).lean<ISubmission | null>();
    if (existingSubmission) {
      if (activeAttempt.status === 'IN_PROGRESS') {
        await markAttemptSubmitted(activeAttempt.id, existingSubmission.submittedAt);
      }
      const previous = existingSubmission;
      const certificate = await ensureCertificateForSubmission(previous, assessment, course, req.user.fullName);
      res.json(buildSubmissionResponse(assessment, previous, certificate));
      return;
    }

    if (activeAttempt.status !== 'IN_PROGRESS') {
      if (activeAttempt.status === 'EXPIRED') {
        res.status(409).json({
          error: 'ATTEMPT_EXPIRED',
          message: 'Assessment submission rejected: timed exam session has expired.',
        });
        return;
      }
      res.status(409).json({
        error: 'ATTEMPT_ALREADY_SUBMITTED',
        message: 'The completed assessment attempt has no matching submission.',
      });
      return;
    }

    if (Date.now() > Date.parse(activeAttempt.expiresAt) + 60_000) {
      await AssessmentAttemptModel.updateOne(
        { id: activeAttempt.id, status: 'IN_PROGRESS' },
        { $set: { status: 'EXPIRED' } }
      );
      res.status(409).json({
        error: 'ATTEMPT_EXPIRED',
        message: 'Assessment submission rejected: timed exam session has expired.',
      });
      return;
    }

    // Merge server-saved attempt answers as fallback if caller omitted any previously saved response
    const savedAnswers: any[] = Array.isArray(activeAttempt?.answers) ? activeAttempt.answers : [];
    const providedAnswers: any[] = Array.isArray(answers) ? answers : [];

    let totalScoreEarned = 0;
    let totalScoreMax = 0;
    const needsManualReview = assessment.questions.some(
      question => question.type === 'ESSAY' || (question.type === 'SHORT_ANSWER' && !(question.acceptableAnswers?.length))
    );

    const gradedAnswers = assessment.questions.map(q => {
      const qMaxMarks = Number(q.points) > 0 ? Number(q.points) : 1;
      totalScoreMax += qMaxMarks;
      const submitted =
        providedAnswers.find((a: any) => a.questionId === q.id) ||
        savedAnswers.find((a: any) => a.questionId === q.id);

      let pointsAwarded = 0;

      if (q.type === 'MCQ' || q.type === 'TRUE_FALSE') {
        if (submitted && submitted.selectedOption === q.correctAnswerIndex) {
          pointsAwarded = qMaxMarks;
          totalScoreEarned += qMaxMarks;
        }
      } else if (q.type === 'SHORT_ANSWER' && q.acceptableAnswers && q.acceptableAnswers.length > 0) {
        const cleanedText = String(submitted?.textAnswer || '').trim().toLowerCase();
        const isExactMatch = cleanedText.length > 0 && q.acceptableAnswers.some(ans => ans.trim().toLowerCase() === cleanedText);
        if (isExactMatch) {
          pointsAwarded = qMaxMarks;
          totalScoreEarned += qMaxMarks;
        }
      } else {
        pointsAwarded = 0;
      }

      return {
        questionId: q.id,
        selectedOption: submitted?.selectedOption,
        textAnswer: submitted?.textAnswer,
        scoreAwarded: pointsAwarded,
        maxMarks: qMaxMarks,
      };
    });

    const percentageScore = totalScoreMax > 0 ? Math.round((totalScoreEarned / totalScoreMax) * 100) : 0;
    const passed = !needsManualReview && percentageScore >= assessment.passingScorePct;

    const submission: ISubmission = {
      id: `sub-${uuidv4().slice(0, 8)}`,
      assessmentId: assessment.id,
      courseId: assessment.courseId,
      learnerId,
      attemptId: activeAttempt.id,
      tenantId: course.tenantId || null,
      startedAt: activeAttempt?.startedAt || startedAt || new Date(Date.now() - 1800000).toISOString(),
      submittedAt: new Date().toISOString(),
      answers: gradedAnswers,
      totalScoreEarned,
      totalScoreMax,
      percentageScore,
      passed,
      proctoringFlags: proctoringFlags || [],
      status: needsManualReview ? 'NEEDS_MANUAL_REVIEW' : 'GRADED',
    };

    let persistedSubmission = submission;
    let submissionCreated = true;
    try {
      await repo.createSubmission(submission);
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      const concurrentSubmission = await SubmissionModel.findOne({
        attemptId: activeAttempt.id,
        assessmentId: assessment.id,
        learnerId,
      }).lean<ISubmission | null>();
      if (!concurrentSubmission) throw error;
      persistedSubmission = concurrentSubmission;
      submissionCreated = false;
    }

    await markAttemptSubmitted(activeAttempt.id, persistedSubmission.submittedAt);

    if (submissionCreated && persistedSubmission.status === 'GRADED') {
      eventBus.publish('ASSESSMENT_GRADED', submission.id, {
        learnerId,
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        courseId: assessment.courseId,
        percentageScore,
        passed,
      });
    }

    if (!submissionCreated) {
      const certificate = await ensureCertificateForSubmission(
        persistedSubmission,
        assessment,
        course,
        req.user.fullName
      );
      res.json(buildSubmissionResponse(assessment, persistedSubmission, certificate));
      return;
    }

    const certificate = await ensureCertificateForSubmission(submission, assessment, course, req.user.fullName);
    res.json(buildSubmissionResponse(assessment, submission, certificate));
  } catch (err: any) {
    res.status(500).json({ message: 'Submission failed', error: err.message });
  }
});

// GET /api/assessments/:id/submissions - Retrieve submissions for grading (Instructor/Admin only)
router.get('/:id/submissions', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const assessment = await repo.getAssessmentById(req.params.id as string);
    if (!assessment) {
      res.status(404).json({ message: 'Assessment not found' });
      return;
    }
    const course = await repo.getCourseById(assessment.courseId);
    if (!course) {
      res.status(404).json({ message: 'Assessment course not found' });
      return;
    }
    const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN' && req.user.globalRole === 'PLATFORM_SUPERADMIN';
    const isInstitutionAdmin = req.user?.activeRole === 'INSTITUTION_ADMIN' && Boolean(req.user.institutionId && req.user.institutionId === course.tenantId);
    const isInstructor = req.user?.activeRole === 'INSTRUCTOR' && Boolean(req.user.id && course.instructorId === req.user.id);

    if (!isPlatformAdmin && !isInstitutionAdmin && !isInstructor) {
      res.status(403).json({ message: 'Forbidden: You do not have permission to review submissions for this course.' });
      return;
    }

    const submissions = await SubmissionModel.find({ assessmentId: assessment.id }).sort({ submittedAt: -1 }).lean();
    res.json({ submissions, count: submissions.length });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to retrieve assessment submissions', error: err.message });
  }
});

// PATCH /api/assessments/submissions/:id/grade - Instructor manual evaluation & grading
router.patch('/submissions/:id/grade', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(manualGradingSchema), async (req: AuthRequest, res: Response) => {
  try {
    const submission = await SubmissionModel.findOne({ id: req.params.id as string });
    if (!submission) {
      res.status(404).json({ message: 'Submission record not found' });
      return;
    }
    const assessment = await repo.getAssessmentById(submission.assessmentId);
    if (!assessment) {
      res.status(404).json({ message: 'Assessment definition not found' });
      return;
    }
    const course = await repo.getCourseById(submission.courseId);
    const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN' && req.user.globalRole === 'PLATFORM_SUPERADMIN';
    const isInstitutionAdmin = req.user?.activeRole === 'INSTITUTION_ADMIN' && Boolean(req.user.institutionId && req.user.institutionId === course?.tenantId);
    const isInstructor = req.user?.activeRole === 'INSTRUCTOR' && Boolean(req.user.id && course?.instructorId === req.user?.id);

    if (!isPlatformAdmin && !isInstitutionAdmin && !isInstructor) {
      res.status(403).json({ message: 'Forbidden: You do not have permission to grade this submission.' });
      return;
    }

    const { questionGrades, overallFeedback } = req.body;
    let totalScoreEarned = 0;

    submission.answers = submission.answers.map((ans: any) => {
      const questionDef = assessment.questions.find((q) => q.id === ans.questionId);
      const maxAllowed = Number(questionDef?.points ?? ans.maxMarks ?? 100);
      const gradeItem = questionGrades.find((g: any) => g.questionId === ans.questionId);
      if (gradeItem) {
        const clampedScore = Math.max(0, Math.min(maxAllowed, Number(gradeItem.scoreAwarded) || 0));
        ans.scoreAwarded = clampedScore;
        ans.maxMarks = maxAllowed;
        ans.feedback = gradeItem.feedback;
      }
      totalScoreEarned += Number(ans.scoreAwarded || 0);
      return ans;
    });

    submission.totalScoreEarned = totalScoreEarned;
    submission.totalScoreMax = computeTotalMarks(assessment.questions) || submission.totalScoreMax;
    submission.percentageScore = submission.totalScoreMax > 0
      ? Math.round((totalScoreEarned / submission.totalScoreMax) * 100)
      : 0;
    submission.passed = submission.percentageScore >= assessment.passingScorePct;
    submission.status = 'GRADED';
    submission.feedback = overallFeedback || submission.feedback;
    submission.gradedBy = req.user?.fullName;
    submission.gradedAt = new Date().toISOString();

    await submission.save();

    let certificate: ICertificate | undefined;
    if (submission.passed && assessment.issueCertificate !== false) {
      const learner = await repo.getUserById(submission.learnerId);
      certificate = await ensureCertificateForSubmission(
        submission.toObject() as ISubmission,
        assessment,
        course,
        learner?.fullName || 'Academic Scholar'
      );
    }

    eventBus.publish('ASSESSMENT_GRADED', submission.id, {
      learnerId: submission.learnerId,
      assessmentId: submission.assessmentId,
      assessmentTitle: assessment.title,
      courseId: submission.courseId,
      percentageScore: submission.percentageScore,
      passed: submission.passed,
    });

    res.json({
      message: 'Submission successfully evaluated and graded.',
      submission: submission.toObject(),
      passed: submission.passed,
      percentageScore: submission.percentageScore,
      certificate,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to record grade evaluation', error: err.message });
  }
});

// POST /api/assessments/:id/telemetry - Telemetry ping for anti-cheating window blur
router.post('/:id/telemetry', requireAuth, validateParams(identifierParamsSchema), validateBody(assessmentTelemetrySchema), async (req: AuthRequest, res: Response) => {
  try {
    const { eventType, details } = req.body;
    await repo.createAuditLog({
      id: `log-${uuidv4().slice(0, 8)}`,
      tenantId: null,
      actorId: req.user?.id || 'unknown',
      actorName: req.user?.fullName || 'Exam Candidate',
      actorRole: req.user?.activeRole || 'STUDENT',
      action: `EXAM_PROCTOR_${eventType}`,
      resourceType: 'ASSESSMENT',
      resourceId: req.params.id as string,
      details: details || `Proctoring alert: ${eventType}`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: new Date().toISOString(),
    });
    res.json({ status: 'ACKNOWLEDGED', eventType, recordedAt: new Date().toISOString() });
  } catch (err: any) {
    res.status(500).json({ message: 'Error recording telemetry', error: err.message });
  }
});

export default router;
