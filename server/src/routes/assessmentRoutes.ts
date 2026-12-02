import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { repo } from '../data/dbRepository';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { ISubmission, ICertificate, IAssessment } from '../types';
import { SubmissionModel, CertificateModel, EnrollmentModel, AssessmentAttemptModel } from '../models';
import { eventBus } from '../events/eventBus';
import { validateBody, validateParams } from '../middleware/validate';
import {
  assessmentSubmissionSchema,
  assessmentTelemetrySchema,
  manualGradingSchema,
  identifierParamsSchema,
  createAssessmentSchema,
  courseIdParamsSchema,
  emptyBodySchema,
} from '../validation/schemas';

const router = Router();

// POST /api/assessments - Instructor or Admin creates an assessment/exam for a course
router.post('/', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateBody(createAssessmentSchema), async (req: AuthRequest, res: Response) => {
  try {
    const {
      courseId,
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

    const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN';
    const isInstitutionAdmin = req.user?.activeRole === 'INSTITUTION_ADMIN' && req.user.institutionId === course.tenantId;
    const isCourseInstructor = req.user?.activeRole === 'INSTRUCTOR' && (course.instructorId === req.user.id || !course.instructorId);

    if (!isPlatformAdmin && !isInstitutionAdmin && !isCourseInstructor) {
      res.status(403).json({ message: 'Forbidden: You do not have permission to author assessments for this course' });
      return;
    }

    const formattedQuestions = questions.map((q: any, idx: number) => ({
      id: q.id || `q-${idx + 1}-${uuidv4().slice(0, 6)}`,
      type: q.type || 'MCQ',
      prompt: q.prompt,
      options: q.options || [],
      correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0,
      points: q.points || 1,
    }));

    const resolvedType = type || 'FINAL_EXAM';
    const resolvedIssueCertificate =
      typeof issueCertificate === 'boolean'
        ? issueCertificate
        : resolvedType === 'FINAL_EXAM' || resolvedType === 'MIDTERM';

    const newAssessment: IAssessment = {
      id: `assessment-${uuidv4().slice(0, 8)}`,
      courseId,
      title: title || `${course.title} Examination`,
      type: resolvedType,
      instructions: instructions || 'Please complete all questions before the countdown timer expires. Tab switching is logged.',
      durationMinutes: durationMinutes || 30,
      passingScorePct: passingScorePct || 75,
      issueCertificate: resolvedIssueCertificate,
      certificateTitle: certificateTitle?.trim() || undefined,
      questions: formattedQuestions,
    };

    await repo.createAssessment(newAssessment);

    res.status(201).json({
      message: 'Examination successfully created and published!',
      assessment: newAssessment,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to create assessment', error: err.message });
  }
});

// GET /api/assessments/course/:courseId/list - List all quizzes & exams authored for a course
router.get('/course/:courseId/list', requireAuth, validateParams(courseIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const courseId = req.params.courseId as string;
    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const assessments = await repo.getAssessmentsByCourseId(courseId);
    const isInstructorOrAdmin =
      (req.user?.activeRole === 'PLATFORM_ADMIN' && req.user.globalRole === 'PLATFORM_SUPERADMIN') ||
      (req.user?.activeRole === 'INSTRUCTOR' && (course.instructorId === req.user?.id || !course.instructorId)) ||
      (req.user?.activeRole === 'INSTITUTION_ADMIN' && req.user?.institutionId === course.tenantId);

    const sanitized = assessments.map((assessment) => ({
      id: assessment.id,
      courseId: assessment.courseId,
      title: assessment.title,
      type: assessment.type,
      instructions: assessment.instructions,
      durationMinutes: assessment.durationMinutes,
      passingScorePct: assessment.passingScorePct,
      issueCertificate: assessment.issueCertificate !== false,
      certificateTitle: assessment.certificateTitle,
      questions: isInstructorOrAdmin
        ? assessment.questions
        : assessment.questions.map((q) => ({
            id: q.id,
            type: q.type,
            prompt: q.prompt,
            options: q.options,
            points: q.points,
          })),
    }));

    res.json({ assessments: sanitized });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving assessments for course', error: err.message });
  }
});

// GET /api/assessments/course/:courseId - Fetch the exam for a specific course
router.get('/course/:courseId', requireAuth, validateParams(courseIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const courseId = req.params.courseId as string;
    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const assessment = await repo.getAssessmentByCourseId(courseId);
    if (!assessment) {
      res.json({ assessment: null });
      return;
    }

    const isInstructorOrAdmin = (req.user?.activeRole === 'PLATFORM_ADMIN' && req.user.globalRole === 'PLATFORM_SUPERADMIN') ||
      (req.user?.activeRole === 'INSTRUCTOR' && course.instructorId === req.user?.id) ||
      (req.user?.activeRole === 'INSTITUTION_ADMIN' && req.user?.institutionId === course.tenantId);

    const questions = isInstructorOrAdmin
      ? assessment.questions
      : assessment.questions.map(q => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        points: q.points,
      }));

    res.json({
      assessment: {
        id: assessment.id,
        courseId: assessment.courseId,
        title: assessment.title,
        type: assessment.type,
        instructions: assessment.instructions,
        durationMinutes: assessment.durationMinutes,
        passingScorePct: assessment.passingScorePct,
        issueCertificate: assessment.issueCertificate !== false,
        certificateTitle: assessment.certificateTitle,
        questions,
      },
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving assessment for course', error: err.message });
  }
});

// GET /api/assessments/:id - Fetch exam questions (strips correct answer keys for integrity)
router.get('/:id', requireAuth, validateParams(identifierParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    let assessment = await repo.getAssessmentById(req.params.id as string);
    if (!assessment) {
      assessment = await repo.getAssessmentByCourseId(req.params.id as string);
    }
    if (!assessment) {
      res.status(404).json({ message: 'Assessment not found. The instructor has not yet authored an assessment for this course.' });
      return;
    }

    // Tenant isolation verification: Verify course tenant restriction
    const course = await repo.getCourseById(assessment.courseId);
    if (!course || !course.isPublished) {
      res.status(404).json({ message: 'Assessment course is unavailable' });
      return;
    }

    const userId = req.user?.id || '';
    const enrollments = await repo.getEnrollmentsByLearner(userId);
    const canManageCourse = (req.user?.activeRole === 'PLATFORM_ADMIN' && req.user.globalRole === 'PLATFORM_SUPERADMIN') ||
      (req.user?.activeRole === 'INSTRUCTOR' && course.instructorId === userId);
    if (!canManageCourse && !enrollments.some(enrollment =>
      enrollment.courseId === course.id && enrollment.status === 'ENROLLED'
    )) {
      res.status(403).json({ message: 'Active course enrollment is required to access this assessment.' });
      return;
    }

    if (course && course.visibility === 'INSTITUTION_RESTRICTED' && course.tenantId) {
      const isPlatformAdmin = req.user?.activeRole === 'PLATFORM_ADMIN';
      const isAuthorizedTenant = req.user?.institutionId === course.tenantId;
      if (!isPlatformAdmin && !isAuthorizedTenant) {
        res.status(403).json({ message: 'Forbidden: This assessment is restricted to members of the offering institution.' });
        return;
      }
    }

    // Strip correctAnswerIndex
    const safeQuestions = assessment.questions.map(q => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      points: q.points,
    }));

    res.json({
      assessment: {
        id: assessment.id,
        courseId: assessment.courseId,
        title: assessment.title,
        type: assessment.type,
        instructions: assessment.instructions,
        durationMinutes: assessment.durationMinutes,
        passingScorePct: assessment.passingScorePct,
        issueCertificate: assessment.issueCertificate !== false,
        certificateTitle: assessment.certificateTitle,
        questions: safeQuestions,
      },
    });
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
    if (!assessment) {
      res.status(404).json({ message: 'Assessment not found' });
      return;
    }

    const course = await repo.getCourseById(assessment.courseId);
    if (!course || !course.isPublished) {
      res.status(404).json({ message: 'Assessment course is unavailable' });
      return;
    }

    const enrollments = await repo.getEnrollmentsByLearner(learnerId);
    if (!enrollments.some(e => e.courseId === course.id && e.status === 'ENROLLED')) {
      res.status(403).json({ message: 'Active course enrollment is required before starting this assessment.' });
      return;
    }

    let maxAttempts = 5;
    if (course.tenantId) {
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
    if (priorSubmissions >= maxAttempts) {
      res.status(403).json({
        error: 'MAX_ATTEMPTS_REACHED',
        message: `Maximum allowed exam attempts (${maxAttempts}) reached for this course.`,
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
    });

    res.status(201).json({ attempt, resumed: false });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to start assessment session', error: err.message });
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
      assessment = await repo.getAssessmentByCourseId(req.params.id as string);
    }
    if (!assessment) {
      res.status(404).json({ message: 'Assessment not found' });
      return;
    }

    // Tenant isolation verification: Verify course tenant restriction
    const course = await repo.getCourseById(assessment.courseId);
    if (!course || !course.isPublished) {
      res.status(404).json({ message: 'Assessment course is unavailable' });
      return;
    }

    const enrollments = await repo.getEnrollmentsByLearner(req.user?.id || '');
    if (!enrollments.some(enrollment => enrollment.courseId === course.id && enrollment.status === 'ENROLLED')) {
      res.status(403).json({ message: 'Active course enrollment is required to submit this assessment.' });
      return;
    }

    if (course && course.visibility === 'INSTITUTION_RESTRICTED' && course.tenantId) {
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

    const { answers, proctoringFlags, startedAt } = req.body;
    const learnerId = req.user.id;

    let activeAttempt: any = null;
    try {
      activeAttempt = await AssessmentAttemptModel.findOne({
        assessmentId: assessment.id,
        learnerId,
        status: 'IN_PROGRESS',
      }).lean();
      if (activeAttempt && Date.now() > Date.parse(activeAttempt.expiresAt) + 60_000) {
        await AssessmentAttemptModel.updateOne({ id: activeAttempt.id }, { $set: { status: 'EXPIRED' } });
        res.status(409).json({
          error: 'ATTEMPT_EXPIRED',
          message: 'Assessment submission rejected: timed exam session has expired.',
        });
        return;
      }
    } catch {
      // non-fatal if attempt model unavailable in unit contexts
    }

    if (startedAt) {
      const parsedStartMs = Date.parse(startedAt);
      if (Number.isNaN(parsedStartMs) || parsedStartMs > Date.now() + 60_000) {
        res.status(400).json({ message: 'Invalid assessment start timestamp provided.' });
        return;
      }
    }

    let totalScoreEarned = 0;
    let totalScoreMax = 0;
    const needsManualReview = assessment.questions.some(question => question.type === 'ESSAY');

    const gradedAnswers = assessment.questions.map(q => {
      totalScoreMax += q.points;
      const submitted = answers?.find((a: any) => a.questionId === q.id);
      let pointsAwarded = 0;

      if (q.type === 'MCQ' || q.type === 'TRUE_FALSE') {
        if (submitted && submitted.selectedOption === q.correctAnswerIndex) {
          pointsAwarded = q.points;
          totalScoreEarned += q.points;
        }
      } else {
        pointsAwarded = 0;
      }

      return {
        questionId: q.id,
        selectedOption: submitted?.selectedOption,
        textAnswer: submitted?.textAnswer,
        scoreAwarded: pointsAwarded,
      };
    });

    const percentageScore = totalScoreMax > 0 ? Math.round((totalScoreEarned / totalScoreMax) * 100) : 0;
    const passed = !needsManualReview && percentageScore >= assessment.passingScorePct;

    const submission: ISubmission = {
      id: `sub-${uuidv4().slice(0, 8)}`,
      assessmentId: assessment.id,
      courseId: assessment.courseId,
      learnerId,
      startedAt: startedAt || new Date(Date.now() - 1800000).toISOString(),
      submittedAt: new Date().toISOString(),
      answers: gradedAnswers,
      totalScoreEarned,
      totalScoreMax,
      percentageScore,
      passed,
      proctoringFlags: proctoringFlags || [],
      status: needsManualReview ? 'NEEDS_MANUAL_REVIEW' : 'GRADED',
    };

    await repo.createSubmission(submission);

    if (activeAttempt) {
      try {
        await AssessmentAttemptModel.updateOne(
          { id: activeAttempt.id },
          { $set: { status: 'SUBMITTED', submittedAt: submission.submittedAt } }
        );
      } catch {
        // non-fatal
      }
    }

    if (submission.status === 'GRADED') {
      eventBus.publish('ASSESSMENT_GRADED', submission.id, {
        learnerId,
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        courseId: assessment.courseId,
        percentageScore,
        passed,
      });
    }

    // If passed and certificate issuance is enabled, auto-issue digital certificate with SHA-256 seal
    let certificate: ICertificate | undefined;
    const shouldIssueCertificate = assessment.issueCertificate !== false;
    if (passed && shouldIssueCertificate) {
      const existingCert = await CertificateModel.findOne({
        courseId: assessment.courseId,
        learnerId,
        status: 'VALID',
      }).lean() as any;

      if (existingCert) {
        certificate = existingCert;
      } else {
        const isDistinction = percentageScore >= 90;
        const customCertTitle = assessment.certificateTitle?.trim();
        const certNumber = `EDU-${new Date().getFullYear()}-${uuidv4().slice(0, 4).toUpperCase()}-${uuidv4().slice(0, 4).toUpperCase()}`;
        const verificationHash = require('crypto')
          .createHash('sha256')
          .update(`${learnerId}-${assessment.courseId}-${certNumber}-edusphere-salt-2026`)
          .digest('hex');

        certificate = {
          id: `cert-${uuidv4().slice(0, 8)}`,
          certificateNumber: certNumber,
          verificationHash,
          tenantId: course?.tenantId || null,
          learnerId,
          learnerName: req.user.fullName,
          courseId: assessment.courseId,
          courseTitle: course.title,
          institutionName: course.institutionName,
          issueDate: new Date().toISOString(),
          gradePercentage: percentageScore,
          qrCodeData: `https://edusphere.io/verify/${certNumber}`,
          status: 'VALID',
          type: isDistinction || customCertTitle ? 'ACHIEVEMENT' : 'COMPLETION',
          achievementTitle:
            customCertTitle || (isDistinction ? 'Certificate of Academic Excellence with Distinction' : undefined),
        };

        if (certificate) {
          await repo.createCertificate(certificate);
          eventBus.publish('CERTIFICATE_ISSUED', certificate.certificateNumber, certificate);
          try {
            await EnrollmentModel.updateOne(
              { courseId: assessment.courseId, learnerId },
              { $set: { certificateId: certificate.certificateNumber, status: 'COMPLETED' } }
            );
          } catch {
            // non-fatal if storage unready
          }
        }
      }
    }

    res.json({
      message: passed
        ? !shouldIssueCertificate
          ? 'Assessment graded: PASSED! Your score has been recorded.'
          : certificate?.type === 'ACHIEVEMENT'
            ? 'Assessment graded: PASSED WITH DISTINCTION! Achievement certificate awarded.'
            : 'Assessment graded: PASSED! Course completion certificate issued.'
        : 'Assessment graded: Result below passing threshold.',
      submission,
      percentageScore,
      passed,
      certificate,
    });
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
      const gradeItem = questionGrades.find((g: any) => g.questionId === ans.questionId);
      if (gradeItem) {
        ans.scoreAwarded = gradeItem.scoreAwarded;
        ans.feedback = gradeItem.feedback;
      }
      totalScoreEarned += (ans.scoreAwarded || 0);
      return ans;
    });

    submission.totalScoreEarned = totalScoreEarned;
    submission.percentageScore = submission.totalScoreMax > 0
      ? Math.round((totalScoreEarned / submission.totalScoreMax) * 100)
      : 0;
    submission.passed = submission.percentageScore >= assessment.passingScorePct;
    submission.status = 'GRADED';
    submission.feedback = overallFeedback || submission.feedback;
    submission.gradedBy = req.user?.fullName;
    submission.gradedAt = new Date().toISOString();

    await submission.save();

    // Auto-issue digital certificate if passing criteria and certificate settings are satisfied
    let certificate: ICertificate | undefined;
    if (submission.passed && assessment.issueCertificate !== false) {
      const existingCert = await CertificateModel.findOne({
        courseId: submission.courseId,
        learnerId: submission.learnerId,
        status: 'VALID',
      }).lean() as any;

      if (existingCert) {
        certificate = existingCert;
      } else {
        const learner = await repo.getUserById(submission.learnerId);
        const isDistinction = submission.percentageScore >= 90;
        const customCertTitle = assessment.certificateTitle?.trim();
        const certNumber = `EDU-${new Date().getFullYear()}-${uuidv4().slice(0, 4).toUpperCase()}-${uuidv4().slice(0, 4).toUpperCase()}`;
        const verificationHash = require('crypto')
          .createHash('sha256')
          .update(`${submission.learnerId}-${submission.courseId}-${certNumber}-edusphere-salt-2026`)
          .digest('hex');

        certificate = {
          id: `cert-${uuidv4().slice(0, 8)}`,
          certificateNumber: certNumber,
          verificationHash,
          tenantId: course?.tenantId || null,
          learnerId: submission.learnerId,
          learnerName: learner?.fullName || 'Academic Scholar',
          courseId: submission.courseId,
          courseTitle: course?.title || 'Certified Course',
          institutionName: course?.institutionName,
          issueDate: new Date().toISOString(),
          gradePercentage: submission.percentageScore,
          qrCodeData: `https://edusphere.io/verify/${certNumber}`,
          status: 'VALID',
          type: isDistinction || customCertTitle ? 'ACHIEVEMENT' : 'COMPLETION',
          achievementTitle:
            customCertTitle || (isDistinction ? 'Certificate of Academic Excellence with Distinction' : undefined),
        };

        await repo.createCertificate(certificate);
        eventBus.publish('CERTIFICATE_ISSUED', certificate.certificateNumber, certificate);
        try {
          await EnrollmentModel.updateOne(
            { courseId: submission.courseId, learnerId: submission.learnerId },
            { $set: { certificateId: certificate.certificateNumber, status: 'COMPLETED' } }
          );
        } catch {
          // non-fatal
        }
      }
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
