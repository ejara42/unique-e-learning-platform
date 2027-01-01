import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { repo } from '../data/dbRepository';
import { EnrollmentModel, SubmissionModel } from '../models';
import { eventBus } from '../events/eventBus';
import {
  IAssessment,
  ICertificate,
  ICertificateBrandingSnapshot,
  ICourse,
  IEnrollment,
  ISubmission,
} from '../types';

export interface ResolvedCompletionCriteria {
  issueCertificate: boolean;
  requireAllLessons: boolean;
  requireMandatoryQuizzes: boolean;
  requireAssignments: boolean;
  requireFinalExam: boolean;
  minimumPassingGradePct: number;
  requiredQuizId?: string;
}

export function resolveCourseCompletionCriteria(course: ICourse): ResolvedCompletionCriteria {
  const raw = course.completionCriteria || ({} as ICourse['completionCriteria']);
  return {
    issueCertificate: raw?.issueCertificate !== false,
    requireAllLessons: raw?.requireAllLessons !== false,
    requireMandatoryQuizzes: raw?.requireMandatoryQuizzes !== false,
    requireAssignments: Boolean(raw?.requireAssignments),
    // Default true preserves backwards compatibility with legacy courses expecting FINAL_EXAM gating.
    requireFinalExam: raw?.requireFinalExam !== false,
    minimumPassingGradePct: Math.max(0, Math.min(100, Number(raw?.minimumPassingGradePct ?? 70))),
    requiredQuizId: raw?.requiredQuizId || undefined,
  };
}

export function isLessonOptional(lesson: any): boolean {
  return Boolean(lesson?.isOptional === true || lesson?.optional === true || lesson?.required === false);
}

export async function hasLearnerPassedAssessment(
  assessmentId: string,
  learnerId: string
): Promise<boolean> {
  try {
    const found = await SubmissionModel.exists({
      assessmentId,
      learnerId,
      passed: true,
      status: { $ne: 'NEEDS_MANUAL_REVIEW' },
    });
    if (found) return true;
  } catch {
    // Fallback for offline unit-test mocks where SubmissionModel.exists is not connected
  }

  if (typeof repo.getSubmissionsByStudent === 'function') {
    const subs = await repo.getSubmissionsByStudent(learnerId).catch(() => [] as ISubmission[]);
    return subs.some(
      (s) => s.assessmentId === assessmentId && s.passed === true && s.status !== 'NEEDS_MANUAL_REVIEW'
    );
  }
  return false;
}

export async function evaluateFinalExamPrerequisites(
  course: ICourse,
  enrollment: { completedLessonIds?: string[] },
  learnerId: string,
  targetAssessmentId: string
): Promise<{ eligible: boolean; reason?: string }> {
  const criteria = resolveCourseCompletionCriteria(course);
  const courseAssessments = await repo
    .getAssessmentsByCourseId(course.id, false)
    .catch(() => [] as IAssessment[]);
  const passedModuleIds = new Set<string>();

  if (criteria.requireMandatoryQuizzes) {
    const mandatoryPrereqs = courseAssessments.filter(
      (a) =>
        a.id !== targetAssessmentId &&
        a.status !== 'ARCHIVED' &&
        a.status !== 'REJECTED' &&
        (a.quizMode === 'MANDATORY' || criteria.requiredQuizId === a.id)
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
  }

  if (criteria.requireAssignments) {
    const requiredAssignments = courseAssessments.filter(
      (a) =>
        a.id !== targetAssessmentId &&
        a.type === 'ASSIGNMENT' &&
        a.status !== 'ARCHIVED' &&
        a.status !== 'REJECTED' &&
        a.quizMode !== 'PRACTICE'
    );

    for (const assignment of requiredAssignments) {
      const passed = await hasLearnerPassedAssessment(assignment.id, learnerId);
      if (!passed) {
        return {
          eligible: false,
          reason: `Submit and pass required assignment "${assignment.title}" before earning your certificate.`,
        };
      }
    }
  }

  if (criteria.requireAllLessons) {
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
  }

  return { eligible: true };
}

export function buildMarketplaceBrandingSnapshot(
  course: ICourse
): { institutionName: string; brandingSnapshot: ICertificateBrandingSnapshot } {
  const institutionName = course.institutionName?.trim() || 'EduSphere Marketplace';
  const brandingSnapshot: ICertificateBrandingSnapshot = {
    institutionName,
    primaryColor: '#2563EB',
    secondaryColor: '#0F172A',
    portalTagline: 'Verified Online Course Completion Credential',
    signatoryName: course.instructorName?.trim() || 'Lead Course Instructor',
    signatoryTitle: 'Marketplace Course Instructor',
  };
  return { institutionName, brandingSnapshot };
}

export interface CertificateEligibilityResult {
  eligible: boolean;
  reason?: string;
  gradePercentage?: number;
  enrollment?: IEnrollment;
}

/**
 * Authoritative server-side eligibility check supporting BOTH:
 * - Coursera-style courses requiring a FINAL_EXAM (default `requireFinalExam: true`)
 * - Udemy-style courses based on completed lessons, mandatory quizzes, and/or assignments (`requireFinalExam: false`)
 */
export async function evaluateCourseCertificateEligibility(params: {
  course: ICourse | null;
  learnerId: string;
  submission?: ISubmission;
  assessment?: IAssessment;
}): Promise<CertificateEligibilityResult> {
  const { course, learnerId, submission, assessment } = params;
  if (!course) {
    return { eligible: false, reason: 'Associated course could not be resolved.' };
  }
  if (!course.isPublished || course.quarantined) {
    return { eligible: false, reason: 'Course is not published or is currently quarantined.' };
  }
  if (course.instructorId && course.instructorId === learnerId) {
    return { eligible: false, reason: 'Course instructors cannot earn certificates on courses they authored.' };
  }

  const criteria = resolveCourseCompletionCriteria(course);
  if (!criteria.issueCertificate) {
    return { eligible: false, reason: 'Certificates are disabled for this course.' };
  }

  const existingCerts =
    typeof repo.getCertificates === 'function'
      ? await repo.getCertificates(learnerId).catch(() => [] as ICertificate[])
      : [];
  const hasRevokedForCourse = existingCerts.some(
    (c) => c.courseId === course.id && c.status === 'REVOKED'
  );
  if (hasRevokedForCourse) {
    return {
      eligible: false,
      reason: 'A previously issued certificate for this course was revoked and cannot be automatically reissued.',
    };
  }

  const directEnrollment = await repo.getEnrollment(course.id, learnerId).catch(() => null);
  const enrollment =
    directEnrollment ||
    (await repo.getEnrollmentsByLearner(learnerId).catch(() => [] as IEnrollment[])).find(
      (e) => e.courseId === course.id
    ) ||
    null;

  if (!enrollment || !['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(enrollment.status)) {
    return { eligible: false, reason: 'Learner does not hold an active enrollment in this course.' };
  }

  // If triggered by an assessment submission, enforce assessment-level guards
  if (assessment && submission) {
    if (assessment.quizMode === 'PRACTICE' || assessment.issueCertificate === false) {
      return { eligible: false, reason: 'Assessment is not eligible for certificate issuance.' };
    }
    if (assessment.status && assessment.status !== 'PUBLISHED') {
      return { eligible: false, reason: 'Assessment must be published before certificates can be issued.' };
    }
    if (submission.status === 'NEEDS_MANUAL_REVIEW' || !submission.passed) {
      return { eligible: false, reason: 'Assessment must be completely graded and passed.' };
    }
    if (criteria.requireFinalExam && assessment.type !== 'FINAL_EXAM') {
      return { eligible: false, reason: 'Only FINAL_EXAM assessments can issue course completion certificates.' };
    }
  }

  // Check prerequisites (lessons, mandatory quizzes, required assignments)
  const prereqCheck = await evaluateFinalExamPrerequisites(
    course,
    enrollment,
    learnerId,
    criteria.requireFinalExam && assessment?.type === 'FINAL_EXAM' ? assessment.id : ''
  );
  if (!prereqCheck.eligible) {
    return prereqCheck;
  }

  let computedGrade = 100;
  if (criteria.requireFinalExam) {
    if (assessment?.type === 'FINAL_EXAM' && submission) {
      const requiredPassingPct = Math.max(
        Number(assessment.passingScorePct || 0),
        criteria.minimumPassingGradePct
      );
      if (Number(submission.percentageScore || 0) < requiredPassingPct) {
        return { eligible: false, reason: `Final score below required threshold (${requiredPassingPct}%).` };
      }
      computedGrade = Number(submission.percentageScore);
    } else {
      return { eligible: false, reason: 'Passing the final examination is required for this course.' };
    }
  } else if (submission && typeof submission.percentageScore === 'number') {
    if (submission.percentageScore < criteria.minimumPassingGradePct) {
      return {
        eligible: false,
        reason: `Score below course minimum passing requirement (${criteria.minimumPassingGradePct}%).`,
      };
    }
    computedGrade = Number(submission.percentageScore);
  } else {
    // Lesson-completion / progress trigger for non-final-exam courses: derive grade from graded submissions if any
    const subs = typeof repo.getSubmissionsByStudent === 'function'
      ? await repo.getSubmissionsByStudent(learnerId).catch(() => [] as ISubmission[])
      : [];
    const courseGraded = subs.filter(
      (s) => s.courseId === course.id && s.status !== 'NEEDS_MANUAL_REVIEW' && typeof s.percentageScore === 'number'
    );
    if (courseGraded.length > 0) {
      const bestByAssessment = new Map<string, number>();
      for (const s of courseGraded) {
        const prev = bestByAssessment.get(s.assessmentId);
        if (prev === undefined || s.percentageScore > prev) {
          bestByAssessment.set(s.assessmentId, s.percentageScore);
        }
      }
      const scores = Array.from(bestByAssessment.values());
      computedGrade = Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length);
      if (computedGrade < criteria.minimumPassingGradePct) {
        return {
          eligible: false,
          reason: `Overall grade (${computedGrade}%) is below required threshold (${criteria.minimumPassingGradePct}%).`,
        };
      }
    }
  }

  return { eligible: true, gradePercentage: computedGrade, enrollment };
}

/**
 * Idempotently issues a cryptographically signed certificate with immutable snapshots
 * after server-side eligibility verification. PDF and QR are generated on demand so
 * rendering failures never leave corrupt credential records.
 */
export async function issueCertificateIfEligible(params: {
  course: ICourse | null;
  learnerId: string;
  learnerName: string;
  submission?: ISubmission;
  assessment?: IAssessment;
}): Promise<ICertificate | undefined> {
  const { course, learnerId, learnerName, submission, assessment } = params;
  const eligibility = await evaluateCourseCertificateEligibility({
    course,
    learnerId,
    submission,
    assessment,
  });

  if (!eligibility.eligible || !course) return undefined;

  const { institutionName, brandingSnapshot } = buildMarketplaceBrandingSnapshot(course);
  const gradePercentage = eligibility.gradePercentage ?? 100;
  const isDistinction = gradePercentage >= 90;
  const customCertTitle = assessment?.certificateTitle?.trim();
  const certNumber = `EDU-${new Date().getFullYear()}-${uuidv4().slice(0, 4).toUpperCase()}-${uuidv4().slice(0, 4).toUpperCase()}`;
  const nowIso = new Date().toISOString();
  const completedAt = eligibility.enrollment?.completedAt || nowIso;
  const verificationUrl = `${config.frontendUrl}/verify/${certNumber}`;
  const verificationHash = crypto
    .createHmac('sha256', config.certificateSigningSecret)
    .update(`${learnerId}|${course.id}|${certNumber}|${nowIso}`)
    .digest('hex');

  const candidate: ICertificate = {
    id: `cert-${uuidv4().slice(0, 8)}`,
    certificateNumber: certNumber,
    verificationHash,
    tenantId: null,
    learnerId,
    learnerName,
    courseId: course.id,
    courseTitle: course.title || 'Certified Course',
    instructorId: course.instructorId,
    instructorName: course.instructorName || 'Lead Course Instructor',
    assessmentId: assessment?.id,
    assessmentTitle: assessment?.title,
    institutionName,
    brandingSnapshot,
    issueDate: nowIso,
    completedAt,
    gradePercentage,
    qrCodeData: verificationUrl,
    verificationUrl,
    status: 'VALID',
    type: isDistinction || customCertTitle ? 'ACHIEVEMENT' : 'COMPLETION',
    achievementTitle:
      customCertTitle || (isDistinction ? 'Certificate of Academic Excellence with Distinction' : undefined),
  };

  const { certificate, created } = await repo.createCertificateIfAbsent(candidate);
  if (created) {
    eventBus.publish('CERTIFICATE_ISSUED', certificate.certificateNumber, certificate);
  }

  const enrollmentUpdate = await EnrollmentModel.updateOne(
    { courseId: course.id, learnerId },
    {
      $set: {
        certificateId: certificate.certificateNumber,
        status: 'COMPLETED',
        progressPercentage: 100,
        finalGrade: gradePercentage,
        completedAt,
      },
    }
  );
  if (enrollmentUpdate.matchedCount === 0) {
    throw new Error('Certificate was issued but the learner enrollment could not be updated.');
  }

  return certificate;
}
