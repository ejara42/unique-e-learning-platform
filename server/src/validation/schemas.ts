import { z } from 'zod';

/**
 * Enterprise Schema Definitions for EduSphere (Zod)
 * Strictly enforces payload shapes, input length boundaries, email normalization,
 * password complexity, and `.strict()` stripping to prevent Mass Assignment / Prototype Pollution.
 */

// =============================================================================
// Helper Sanitizers & Transformers
// =============================================================================

export function sanitizeHtmlString(val: string): string {
  if (!val) return val;
  return val
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/onerror\s*=/gi, '')
    .replace(/onload\s*=/gi, '');
}

const sanitizedString = (min = 1, max = 2000) =>
  z.string()
    .trim()
    .min(min, `Must be at least ${min} characters`)
    .max(max, `Must not exceed ${max} characters`)
    .transform(sanitizeHtmlString);

const strongPassword = z.string()
  .min(8, 'Password must be at least 8 characters in length')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[a-z]/, 'Password must include a lowercase letter')
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/[0-9]/, 'Password must include a number')
  .regex(/[^A-Za-z0-9]/, 'Password must include a special character');

export const identifierParamsSchema = z.object({
  id: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/, 'Invalid identifier format'),
}).strict();
export const assetIdParamsSchema = z.object({
  assetId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/, 'Invalid asset identifier'),
}).strict();
export const transcodeJobParamsSchema = z.object({
  jobId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
}).strict();
export const transcodeLessonParamsSchema = z.object({
  courseId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
  lessonId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
}).strict();

export const courseIdParamsSchema = z.object({
  courseId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
}).strict();

export const courseCatalogQuerySchema = z.object({
  category: z.string().trim().min(1).max(60).optional(),
  search: z.string().trim().max(120).optional(),
  level: z.string().trim().max(60).optional(),
}).strict();

export const liveSessionQuerySchema = z.object({
  courseId: z.string().trim().min(1).max(128).optional(),
  status: z.enum(['SCHEDULED', 'LIVE', 'CONCLUDED']).optional(),
}).strict();
export const tenantDirectoryQuerySchema = z.object({
  status: z.enum(['PENDING_VERIFICATION', 'VERIFIED', 'SUSPENDED', 'REJECTED']).optional(),
  type: z.enum(['HIGH_SCHOOL', 'COLLEGE', 'UNIVERSITY', 'VOCATIONAL', 'TRAINING_CENTER', 'INDEPENDENT_PROVIDER']).optional(),
}).strict();
export const adminAdmissionsQuerySchema = z.object({
  institutionId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),
  status: z.enum(['ACCEPTED', 'REJECTED', 'PENDING']).optional(),
}).strict();
export const searchCoursesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(60).optional(),
  level: z.string().trim().max(60).optional(),
  minPrice: z.coerce.number().finite().min(0).max(100000).optional(),
  maxPrice: z.coerce.number().finite().min(0).max(100000).optional(),
  minRating: z.coerce.number().finite().min(0).max(5).optional(),
  page: z.coerce.number().int().positive().max(100000).optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
}).strict().refine(value =>
  value.minPrice === undefined ||
  value.maxPrice === undefined ||
  value.minPrice <= value.maxPrice,
  { message: 'minPrice must not exceed maxPrice' });
export const certificateCodeParamsSchema = z.object({
  code: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
}).strict();
export const certificateRevokeSchema = z.object({
  reason: z.string().trim().max(1000).transform(sanitizeHtmlString).optional(),
}).strict();
export const ltiLoginSchema = z.object({
  iss: z.string().url().max(2048),
  login_hint: z.string().trim().max(500).optional(),
  target_link_uri: z.string().url().max(2048).optional(),
}).strict();
export const ltiLaunchSchema = z.object({
  id_token: z.string().min(1).max(20000),
  state: z.string().trim().min(8).max(512),
}).strict();
export const scormInitializeSchema = z.object({
  courseId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
  sessionId: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),
}).strict();
export const scormSessionParamsSchema = z.object({
  sessionId: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9_-]+$/),
}).strict();
export const scormSetSchema = z.object({
  element: z.string().trim().min(1).max(100),
  value: z.union([z.string().max(5000), z.number().finite(), z.boolean()]),
}).strict();
export const scormGetQuerySchema = z.object({
  element: z.string().trim().min(1).max(100),
}).strict();

export const emptyBodySchema = z.object({}).strict().optional();
export const emptyQuerySchema = z.object({}).strict();

export const storageUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255).refine(name => !/[\\/]/.test(name), 'File name must not contain path separators'),
  fileType: z.string().trim().min(3).max(100),
  fileSize: z.number().int().positive().max(1024 * 1024 * 1024),
  category: z.enum(['COURSE_MATERIAL', 'IMAGE', 'VIDEO_SOURCE', 'TRANSCODED_HLS', 'VERIFICATION_DOC']),
  isPublic: z.boolean().optional(),
}).strict();

export const storageConfirmSchema = z.object({
  assetId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
}).strict();

export const paymentCheckoutSchema = z.object({
  courseId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
  successUrl: z.string().url().max(2048).optional(),
  cancelUrl: z.string().url().max(2048).optional(),
}).strict();

export const assessmentTelemetrySchema = z.object({
  eventType: z.enum(['TAB_BLUR', 'FULLSCREEN_EXIT', 'COPY_PASTE_ATTEMPT']),
  details: z.string().trim().max(500).optional(),
}).strict();

export const transcodeRequestSchema = z.object({
  courseId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
  lessonId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
  sourceUrl: z.string().url().max(2048).refine(value => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password;
    } catch {
      return false;
    }
  }, 'Source URL must be a credential-free HTTPS URL'),
}).strict();

// =============================================================================
// Authentication Schemas
// =============================================================================

export const loginSchema = z.object({
  email: z.string().trim().email('A valid email address is required').max(255).toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
}).strict();

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Name must be at least 2 characters in length').max(100).regex(/^[\p{L}\s'-]+$/u, 'Full name must contain only letters and cannot include numbers or symbols'),
  email: z.string().trim().email('A valid email address is required').max(255).toLowerCase(),
  password: strongPassword,
  role: z.enum(['STUDENT', 'INDEPENDENT_LEARNER', 'INSTRUCTOR'], {
    message: 'Valid registration roles are STUDENT, INDEPENDENT_LEARNER, or INSTRUCTOR',
  }),
  institutionName: z.string().trim().max(150).optional(),
}).strict();

export const switchRoleSchema = z.object({
  newRole: z.enum(['PLATFORM_ADMIN', 'INSTITUTION_ADMIN', 'INSTRUCTOR', 'STUDENT', 'INDEPENDENT_LEARNER'], {
    message: 'Invalid role specified',
  }),
}).strict();

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('A valid email address is required').max(255).toLowerCase(),
}).strict();

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(8, 'Token is required').max(256),
  newPassword: strongPassword,
}).strict();

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(8, 'Verification token is required').max(256),
}).strict();

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: strongPassword,
}).strict();

export const updateProfileSchema = z.object({
  fullName: sanitizedString(2, 100).optional(),
  bio: z.string().trim().max(1000).transform(sanitizeHtmlString).optional(),
  avatarUrl: z.string().url().max(2048).optional(),
}).strict();

// =============================================================================
// Course Schemas
// =============================================================================

const DISALLOWED_PRIMARY_LEVEL_PATTERN =
  /\b(primary|elementary|k-?12|kindergarten|pre-?school)\b|grades?\s*[1-8](?:\s*[-–]\s*[1-8])?(?![0-9])/i;

export const createCourseSchema = z.object({
  title: sanitizedString(3, 120).refine(
    (val) => !DISALLOWED_PRIMARY_LEVEL_PATTERN.test(val),
    'Course title must target secondary school (Grades 9-12), vocational, college, university, or independent study'
  ),
  description: z.string().trim().max(5000).transform(sanitizeHtmlString).optional(),
  category: sanitizedString(2, 60).refine(
    (val) => !DISALLOWED_PRIMARY_LEVEL_PATTERN.test(val),
    'Course category must target secondary school, vocational, college, university, or independent study'
  ),
  level: z.string().trim().max(60).refine(
    (val) => !DISALLOWED_PRIMARY_LEVEL_PATTERN.test(val),
    'Course level must be Secondary High School (Grades 9-12) or higher'
  ).optional(),
  price: z.number().finite().min(0, 'Price must be non-negative').max(100000).optional(),
  thumbnailUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => !v || v.startsWith('/') || /^https?:\/\//i.test(v), 'Thumbnail must be a valid URL or path')
    .optional()
    .or(z.literal('')),
  visibility: z.enum(['PUBLIC', 'INSTITUTION_RESTRICTED']).optional(),
  approvalStatus: z.enum(['DRAFT', 'UNDER_PRINCIPAL_REVIEW', 'APPROVED', 'REJECTED']).optional(),
  modules: z.array(z.object({
    id: z.string().trim().min(1).max(128),
    title: sanitizedString(2, 150),
    description: z.string().trim().max(2000).transform(sanitizeHtmlString).optional(),
    learningObjectives: z.array(sanitizedString(2, 300)).max(20).optional(),
    estimatedMinutes: z.number().int().min(1).max(10000).optional(),
    order: z.number().int().positive(),
    lessons: z.array(z.object({
      id: z.string().trim().min(1).max(128),
      title: sanitizedString(2, 150),
      order: z.number().int().positive(),
      contentType: z.enum(['VIDEO', 'DOCUMENT', 'QUIZ']),
      durationMinutes: z.number().int().min(0).max(1440),
      contentUrl: z
        .string()
        .trim()
        .max(2048)
        .refine((v) => !v || v.startsWith('/') || /^https?:\/\//i.test(v), 'Content URL must be a valid URL or path')
        .optional(),
      videoUrl: z
        .string()
        .trim()
        .max(2048)
        .refine((v) => !v || v.startsWith('/') || /^https?:\/\//i.test(v), 'Video URL must be a valid URL or path')
        .optional(),
      body: z.string().max(20000).transform(sanitizeHtmlString).optional(),
      isFreePreview: z.boolean().optional(),
    }).strict()).max(100),
  }).strict()).max(100).optional(),
  completionCriteria: z.object({
    minimumPassingGradePct: z.number().finite().min(0).max(100).optional(),
    requiredQuizId: z.string().trim().min(1).max(128).optional(),
  }).strict().optional(),
  isPublished: z.boolean().optional(),
}).strict();

export const updateCourseSchema = createCourseSchema.partial().strict();

export const courseReviewSchema = z.object({
  rating: z.number()
    .min(1, 'Valid rating between 1 and 5 is required')
    .max(5, 'Valid rating between 1 and 5 is required'),
  comment: sanitizedString(1, 2000),
}).strict();

export const courseAnnouncementSchema = z.object({
  title: sanitizedString(2, 150),
  content: sanitizedString(3, 5000),
}).strict();

export const courseProgressSchema = z.object({
  lessonId: z.string().trim().min(1, 'lessonId is required').max(100),
}).strict();

// =============================================================================
// Support & Live Schemas
// =============================================================================

export const supportTicketSchema = z.object({
  fullName: sanitizedString(2, 100),
  email: z.string().trim().email('Valid institutional or personal email address required').max(255).toLowerCase(),
  category: z.string().trim().max(50).optional(),
  subject: sanitizedString(3, 150),
  message: sanitizedString(5, 3000),
}).strict();

export const liveRecordingSchema = z.object({
  action: z.enum(['START', 'STOP'], {
    message: "Action must be either 'START' or 'STOP'",
  }),
}).strict();

// =============================================================================
// Admin Schemas
// =============================================================================

export const admissionStatusSchema = z.object({
  status: z.enum(['ACCEPTED', 'REJECTED', 'PENDING'], {
    message: 'Status must be one of: ACCEPTED, REJECTED, PENDING',
  }),
  remarks: z.string().trim().max(1000).transform(sanitizeHtmlString).optional(),
}).strict();

// =============================================================================
// Tenant Schemas
// =============================================================================

export const tenantRegistrationSchema = z.object({
  institutionName: sanitizedString(2, 150),
  institutionType: z.enum(['HIGH_SCHOOL', 'COLLEGE', 'UNIVERSITY', 'VOCATIONAL', 'TRAINING_CENTER', 'INDEPENDENT_PROVIDER'], {
    message: 'Invalid institution type specified',
  }),
  contactEmail: z.string().trim().email('Valid institutional contact email required').max(255).toLowerCase(),
  contactPhone: z.string().trim().max(40).optional(),
  address: sanitizedString(2, 250).optional(),
  documents: z.array(z.object({
    title: sanitizedString(1, 150),
    fileUrl: z.string().trim().max(2048).refine(
      (v) => v.startsWith('/') || /^https?:\/\//i.test(v),
      'Document URL must be a valid URL or path'
    ),
    uploadedAt: z.string().datetime(),
  }).strict()).max(50).optional(),
}).strict();

export const tenantStatusSchema = z.object({
  status: z.enum(['PENDING_VERIFICATION', 'VERIFIED', 'SUSPENDED', 'REJECTED'], {
    message: 'Invalid status. Must be one of: PENDING_VERIFICATION, VERIFIED, SUSPENDED, REJECTED',
  }),
  remarks: z.string().trim().max(1000).transform(sanitizeHtmlString).optional(),
}).strict();

const assessmentQuestionInputSchema = z.object({
  id: z.string().trim().min(1).max(128).optional(),
  type: z.enum(['MCQ', 'TRUE_FALSE', 'SHORT_ANSWER', 'ESSAY']).default('MCQ'),
  prompt: sanitizedString(2, 1000),
  options: z.array(z.string().trim().min(1).max(500)).max(10).optional(),
  correctAnswerIndex: z.number().int().min(0).max(10).optional(),
  acceptableAnswers: z.array(z.string().trim().min(1).max(300)).max(20).optional(),
  points: z.number().finite().positive('Question mark must be greater than zero').max(1000).default(1),
  explanation: z.string().trim().max(1500).transform(sanitizeHtmlString).optional(),
}).strict();

export const createAssessmentSchema = z.object({
  courseId: z.string().trim().min(1, 'Course ID is required').max(128),
  moduleId: z.string().trim().min(1).max(128).optional(),
  chapterTitle: z.string().trim().max(160).transform(sanitizeHtmlString).optional(),
  status: z.enum(['DRAFT', 'PENDING_REVIEW', 'REJECTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED']).default('DRAFT'),
  quizMode: z.enum(['PRACTICE', 'GRADED', 'MANDATORY']).default('GRADED'),
  maxAttempts: z.number().int().min(0).max(50).default(3),
  releaseResultsImmediately: z.boolean().default(true),
  title: sanitizedString(2, 150),
  type: z.enum(['QUIZ', 'ASSIGNMENT', 'MIDTERM', 'FINAL_EXAM']).default('MIDTERM'),
  instructions: z.string().max(2000).transform(sanitizeHtmlString).optional(),
  durationMinutes: z.number().int().min(1).max(360).default(30),
  passingScorePct: z.number().int().min(40).max(100).default(75),
  issueCertificate: z.boolean().optional(),
  certificateTitle: z.string().trim().max(160).transform(sanitizeHtmlString).optional(),
  questions: z.array(assessmentQuestionInputSchema).min(1, 'At least one examination question is required').max(100),
}).strict();

export const updateAssessmentSchema = z.object({
  moduleId: z.string().trim().max(128).optional().or(z.literal('')),
  chapterTitle: z.string().trim().max(160).transform(sanitizeHtmlString).optional(),
  status: z.enum(['DRAFT', 'PENDING_REVIEW', 'REJECTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED']).optional(),
  quizMode: z.enum(['PRACTICE', 'GRADED', 'MANDATORY']).optional(),
  maxAttempts: z.number().int().min(0).max(50).optional(),
  releaseResultsImmediately: z.boolean().optional(),
  title: sanitizedString(2, 150).optional(),
  type: z.enum(['QUIZ', 'ASSIGNMENT', 'MIDTERM', 'FINAL_EXAM']).optional(),
  instructions: z.string().max(2000).transform(sanitizeHtmlString).optional(),
  durationMinutes: z.number().int().min(1).max(360).optional(),
  passingScorePct: z.number().int().min(40).max(100).optional(),
  issueCertificate: z.boolean().optional(),
  certificateTitle: z.string().trim().max(160).transform(sanitizeHtmlString).optional(),
  questions: z.array(assessmentQuestionInputSchema).min(1).max(100).optional(),
}).strict();

export const assessmentReviewDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().max(1500).transform(sanitizeHtmlString).optional(),
}).strict().refine(
  val => val.decision !== 'REJECT' || (val.reason && val.reason.trim().length >= 3),
  { message: 'A clear rejection reason (at least 3 characters) is required when rejecting an examination.' }
);

export const assessmentAttemptSaveSchema = z.object({
  currentQuestionIndex: z.number().int().min(0).max(200).optional(),
  flaggedQuestionIds: z.array(z.string().trim().min(1).max(128)).max(200).optional(),
  answers: z.array(z.object({
    questionId: z.string().trim().min(1).max(128),
    selectedOption: z.number().int().nonnegative().optional(),
    textAnswer: z.string().max(5000).optional(),
  }).strict()).max(200),
}).strict();

export const adminCreateUserSchema = z.object({
  fullName: sanitizedString(2, 100),
  email: z.string().trim().email().max(255).toLowerCase(),
  password: strongPassword.optional(),
  role: z.enum(['INSTITUTION_ADMIN', 'INSTRUCTOR', 'STUDENT']),
  institutionId: z.string().trim().min(1).max(128).optional(),
}).strict();

export const adminManualEnrollmentSchema = z.object({
  courseId: z.string().trim().min(1).max(128),
  learnerId: z.string().trim().min(1).max(128).optional(),
  learnerEmail: z.string().trim().email().max(255).toLowerCase().optional(),
  status: z.enum(['PENDING_APPROVAL', 'ENROLLED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'EXPIRED']).default('ENROLLED'),
}).strict().refine(val => Boolean(val.learnerId || val.learnerEmail), {
  message: 'Either learnerId or learnerEmail is required',
});

export const adminEnrollmentStatusSchema = z.object({
  status: z.enum(['PENDING_APPROVAL', 'ENROLLED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'REJECTED']),
}).strict();

export const assessmentSubmissionSchema = z.object({
  answers: z.array(z.object({
    questionId: z.string().trim().min(1).max(128),
    selectedOption: z.number().int().nonnegative().optional(),
    textAnswer: z.string().max(5000).optional(),
  }).strict()).max(200).optional(),
  proctoringFlags: z.array(z.object({
    type: z.enum(['TAB_BLUR', 'FULLSCREEN_EXIT', 'COPY_PASTE_ATTEMPT']),
    timestamp: z.string().datetime(),
    details: z.string().max(200).optional(),
  }).strict()).max(100).optional(),
  startedAt: z.string().datetime().optional(),
  attemptId: z.string().trim().min(1).max(128).optional(),
}).strict();

export const manualGradingSchema = z.object({
  questionGrades: z.array(z.object({
    questionId: z.string().trim().min(1).max(128),
    scoreAwarded: z.number().finite().nonnegative().max(1000),
    feedback: z.string().trim().max(1000).optional(),
  }).strict()).min(1).max(200),
  overallFeedback: z.string().trim().max(2000).optional(),
}).strict();

export const curriculumApprovalSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT'], {
    message: "Action must be either 'APPROVE' or 'REJECT'",
  }),
  remarks: z.string().trim().max(1000).transform(sanitizeHtmlString).optional(),
}).strict();

export const studentInterventionSchema = z.object({
  studentId: z.string().trim().min(1, 'studentId is required').max(128).regex(/^[A-Za-z0-9_-]+$/),
  reason: sanitizedString(3, 500),
  interventionType: z.enum(['ACADEMIC_COUNSELING', 'PEER_TUTORING', 'REMEDIAL_CLASS'], {
    message: 'Valid intervention types are ACADEMIC_COUNSELING, PEER_TUTORING, or REMEDIAL_CLASS',
  }).default('ACADEMIC_COUNSELING'),
  notes: z.string().trim().max(2000).transform(sanitizeHtmlString).optional(),
}).strict();

export const principalAnnouncementSchema = z.object({
  title: sanitizedString(2, 150),
  content: sanitizedString(3, 5000),
  priority: z.enum(['NORMAL', 'URGENT']).default('NORMAL'),
  targetAudience: z.enum(['ALL', 'STUDENTS', 'FACULTY'], {
    message: 'Valid target audiences are ALL, STUDENTS, or FACULTY',
  }).default('ALL'),
}).strict();

const hexColorSchema = z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code such as #2563EB');

const brandingAssetUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (v) => !v || v.startsWith('/') || /^https?:\/\//i.test(v),
    'Asset URL must be a valid HTTP(S) URL or storage path'
  );

export const tenantCustomizationSchema = z.object({
  name: sanitizedString(2, 150).optional(),
  domains: z.array(z.string().trim().toLowerCase().min(3).max(160)).max(10).optional(),
  branding: z.object({
    logoUrl: brandingAssetUrlSchema.optional().or(z.literal('')),
    primaryColor: hexColorSchema.optional(),
    secondaryColor: hexColorSchema.optional(),
    portalTagline: z.string().trim().max(200).transform(sanitizeHtmlString).optional(),
    welcomeMessage: z.string().trim().max(500).transform(sanitizeHtmlString).optional(),
    signatoryName: z.string().trim().max(120).transform(sanitizeHtmlString).optional(),
    signatoryTitle: z.string().trim().max(120).transform(sanitizeHtmlString).optional(),
    sealImageUrl: brandingAssetUrlSchema.optional().or(z.literal('')),
  }).strict().optional(),
  settings: z.object({
    allowIndependentEnrollment: z.boolean().optional(),
    requireEnrollmentApproval: z.boolean().optional(),
    maxStorageQuotaGb: z.number().int().min(10).max(50000).optional(),
    enabledFeatures: z.array(z.enum([
      'LIVE_CLASSES',
      'PROCTORING',
      'SCORM',
      'AI_TUTOR',
      'AI_QUIZ_GENERATOR',
      'GOOGLE_CLASSROOM',
      'PDF_CERTIFICATES',
    ])).max(12).optional(),
    defaultPassingPct: z.number().int().min(40).max(100).optional(),
    maxExamAttempts: z.number().int().min(1).max(20).optional(),
    aiMonthlyTokenQuota: z.number().int().min(0).max(50_000_000).optional(),
  }).strict().optional(),
}).strict();

export const tenantResolveQuerySchema = z.object({
  slug: z.string().trim().toLowerCase().min(1).max(64).regex(/^[a-z0-9-]+$/).optional(),
  tenant: z.string().trim().toLowerCase().min(1).max(64).regex(/^[a-z0-9-]+$/).optional(),
  host: z.string().trim().toLowerCase().min(3).max(200).optional(),
}).strict();

export const aiTutorSchema = z.object({
  courseId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
  lessonId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),
  lessonTitle: sanitizedString(1, 200).optional(),
  lessonContext: z.string().trim().max(6000).transform(sanitizeHtmlString).optional(),
  question: sanitizedString(2, 1500),
  language: z.enum(['en', 'am', 'om', 'ar', 'fr']).default('en'),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    text: z.string().trim().max(2000),
  }).strict()).max(12).optional(),
}).strict();

export const aiQuizGenerateSchema = z.object({
  topic: sanitizedString(3, 250),
  sourceMaterial: z.string().trim().max(8000).transform(sanitizeHtmlString).optional(),
  level: z.string().trim().max(80).default('University Undergraduate'),
  count: z.number().int().min(1).max(20).default(5),
  includeTypes: z.array(z.enum(['MCQ', 'TRUE_FALSE', 'ESSAY'])).min(1).max(3).default(['MCQ', 'TRUE_FALSE']),
  language: z.enum(['en', 'am', 'om', 'ar', 'fr']).default('en'),
}).strict();

export const googleImportCourseSchema = z.object({
  classroomId: z.string().trim().min(1).max(128),
  category: sanitizedString(2, 60).default('Computer Science'),
  level: z.string().trim().max(60).default('University Undergraduate'),
  issueCertificate: z.boolean().default(true),
  passingScorePct: z.number().int().min(40).max(100).default(75),
}).strict();

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type CourseReviewInput = z.infer<typeof courseReviewSchema>;
export type SupportTicketInput = z.infer<typeof supportTicketSchema>;
