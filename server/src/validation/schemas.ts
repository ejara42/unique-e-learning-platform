import { z } from 'zod';
import {
  MARKETPLACE_COURSE_VISIBILITIES,
  isValidIso4217Currency,
  getCurrencyMinorUnit,
} from '../types';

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
  category: z.string().trim().min(1).max(80).optional(),
  search: z.string().trim().max(120).optional(),
  q: z.string().trim().max(120).optional(),
  level: z.string().trim().max(60).optional(),
  instructorId: z.string().trim().min(1).max(128).optional(),
  minPrice: z.coerce.number().finite().min(0).max(100000).optional(),
  maxPrice: z.coerce.number().finite().min(0).max(100000).optional(),
  minRating: z.coerce.number().finite().min(0).max(5).optional(),
  sort: z.enum(['popular', 'rating', 'price_asc', 'price_desc', 'newest']).optional(),
  page: z.coerce.number().int().positive().max(100000).optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
}).strict().refine(value =>
  value.minPrice === undefined ||
  value.maxPrice === undefined ||
  value.minPrice <= value.maxPrice,
  { message: 'minPrice must not exceed maxPrice' });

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
  category: z.string().trim().max(80).optional(),
  level: z.string().trim().max(60).optional(),
  instructorId: z.string().trim().min(1).max(128).optional(),
  minPrice: z.coerce.number().finite().min(0).max(100000).optional(),
  maxPrice: z.coerce.number().finite().min(0).max(100000).optional(),
  minRating: z.coerce.number().finite().min(0).max(5).optional(),
  sort: z.enum(['relevance', 'popular', 'rating', 'price_asc', 'price_desc', 'newest']).optional(),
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
  reason: z.string().trim().min(5, 'A revocation reason (at least 5 characters) is required.').max(1000).transform(sanitizeHtmlString),
}).strict();

export const adminCertificatesQuerySchema = z.object({
  status: z.enum(['VALID', 'REVOKED']).optional(),
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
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
  category: z.enum([
    'COURSE_THUMBNAIL',
    'IMAGE',
    'VIDEO_SOURCE',
    'TRANSCODED_HLS',
    'COURSE_MATERIAL',
    'INSTRUCTOR_VERIFICATION_DOC',
    'VERIFICATION_DOC',
    'BANK_VERIFICATION_DOC',
    'LEGACY_CERTIFICATE_ASSET',
  ]),
  courseId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),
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
  role: z.enum(['LEARNER', 'STUDENT', 'INDEPENDENT_LEARNER'], {
    message: 'New public registrations must register as LEARNER. Instructors apply separately after signup.',
  }).optional(),
}).strict();

export const switchRoleSchema = z.object({
  newRole: z.enum(['ADMIN', 'INSTRUCTOR', 'LEARNER', 'PLATFORM_ADMIN', 'INSTITUTION_ADMIN', 'STUDENT', 'INDEPENDENT_LEARNER'], {
    message: 'Invalid role specified',
  }),
}).strict();

const optionalHttpUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => !v || /^https?:\/\//i.test(v), 'URL must start with http:// or https://')
  .optional()
  .or(z.literal(''));

export const instructorApplySchema = z.object({
  fullName: sanitizedString(2, 100).optional(),
  phoneNumber: z.string().trim().max(40).regex(/^[+()\d\s-]*$/, 'Enter a valid phone number').optional().or(z.literal('')),
  degreeLevel: z.enum([
    'HIGH_SCHOOL',
    'DIPLOMA_TVET',
    'BACHELORS',
    'MASTERS',
    'DOCTORATE',
    'PROFESSIONAL_CERT',
    'INDUSTRY_EXPERT',
  ]).optional(),
  fieldOfStudy: z.string().trim().max(120).transform(sanitizeHtmlString).optional().or(z.literal('')),
  institutionOrCompany: z.string().trim().max(160).transform(sanitizeHtmlString).optional().or(z.literal('')),
  yearsOfExperience: z.coerce.number().int().min(0, 'Years of experience cannot be negative').max(60, 'Years of experience must be 60 or less').optional(),
  teachingLanguages: z.array(sanitizedString(2, 40)).min(1, 'Select at least one teaching language').max(8).optional(),
  headline: sanitizedString(5, 160),
  bio: sanitizedString(20, 2000),
  expertiseCategories: z.array(sanitizedString(2, 60)).min(1, 'Select at least one expertise area').max(10),
  portfolioUrl: optionalHttpUrl,
  linkedinOrAcademicUrl: optionalHttpUrl,
  sampleLessonUrl: optionalHttpUrl,
  motivation: z.string().trim().max(1500).transform(sanitizeHtmlString).optional(),
  agreesToGuidelines: z.boolean().optional(),
  verificationAssetIds: z.array(z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/)).max(10).optional(),
}).strict();

export const instructorApplicationsQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
}).strict();

export const instructorApplicationReviewSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  remarks: z.string().trim().max(1000).transform(sanitizeHtmlString).optional(),
}).strict().refine(
  (val) => val.decision !== 'REJECT' || (Boolean(val.remarks) && val.remarks!.trim().length >= 5),
  { message: 'Please provide rejection remarks (at least 5 characters) explaining why the application was declined.' }
);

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

const coursePricingFields = {
  price: z.number().finite().min(0, 'Price must be non-negative').max(100000).optional(),
  priceMinor: z
    .number()
    .int('priceMinor must be an integer')
    .min(0, 'priceMinor must be non-negative')
    .max(100000000, 'priceMinor exceeds allowed maximum')
    .optional(),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/, 'currency must be a valid uppercase 3-letter ISO 4217 code')
    .refine(isValidIso4217Currency, 'currency must be a supported ISO 4217 currency code')
    .optional(),
  currencyMinorUnit: z
    .number()
    .int('currencyMinorUnit must be an integer')
    .min(0, 'currencyMinorUnit must be at least 0')
    .max(4, 'currencyMinorUnit must not exceed 4')
    .optional(),
};

const courseBaseFields = {
  title: sanitizedString(3, 120).refine(
    (val) => !DISALLOWED_PRIMARY_LEVEL_PATTERN.test(val),
    'Course title must target secondary school (Grades 9-12), vocational, college, university, or independent study'
  ),
  subtitle: z.string().trim().max(240).transform(sanitizeHtmlString).optional(),
  description: z.string().trim().max(5000).transform(sanitizeHtmlString).optional(),
  category: sanitizedString(2, 60).refine(
    (val) => !DISALLOWED_PRIMARY_LEVEL_PATTERN.test(val),
    'Course category must target secondary school, vocational, college, university, or independent study'
  ),
  categorySlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'categorySlug must be lowercase alphanumeric hyphenated slug')
    .max(80)
    .optional(),
  level: z.string().trim().max(60).refine(
    (val) => !DISALLOWED_PRIMARY_LEVEL_PATTERN.test(val),
    'Course level must be Secondary High School (Grades 9-12) or higher'
  ).optional(),
  language: z.string().trim().min(2).max(20).optional(),
  requirements: z.array(sanitizedString(2, 300)).max(30).optional(),
  targetAudience: z.array(sanitizedString(2, 300)).max(30).optional(),
  ...coursePricingFields,
  thumbnailUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => !v || v.startsWith('/') || /^https?:\/\//i.test(v), 'Thumbnail must be a valid URL or path')
    .optional()
    .or(z.literal('')),
  visibility: z.enum(MARKETPLACE_COURSE_VISIBILITIES).optional(),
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
    issueCertificate: z.boolean().optional(),
    requireAllLessons: z.boolean().optional(),
    requireMandatoryQuizzes: z.boolean().optional(),
    requireAssignments: z.boolean().optional(),
    requireFinalExam: z.boolean().optional(),
  }).strict().optional(),
};

function validateCoursePricingRefinement(
  data: {
    price?: number;
    priceMinor?: number;
    currency?: string;
    currencyMinorUnit?: number;
  },
  ctx: z.RefinementCtx,
  requireCurrencyWhenMinorUnitSet: boolean
): void {
  const effectiveCurrency = data.currency ?? 'USD';
  let expectedMinorUnit: number;
  try {
    expectedMinorUnit = getCurrencyMinorUnit(effectiveCurrency);
  } catch {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['currency'],
      message: `Unsupported currency: ${String(effectiveCurrency)}`,
    });
    return;
  }

  if (data.currencyMinorUnit !== undefined) {
    if (requireCurrencyWhenMinorUnitSet && !data.currency) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['currency'],
        message: 'currency must be supplied alongside currencyMinorUnit on partial updates',
      });
      return;
    }
    if (data.currencyMinorUnit !== expectedMinorUnit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['currencyMinorUnit'],
        message: `currencyMinorUnit must equal ${expectedMinorUnit} for ${effectiveCurrency}`,
      });
    }
  }

  if (data.price !== undefined) {
    const factor = 10 ** expectedMinorUnit;
    const scaled = data.price * factor;
    if (Math.abs(scaled - Math.round(scaled)) > 1e-6) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['price'],
        message: `Price must not exceed ${expectedMinorUnit} decimal places for ${effectiveCurrency}`,
      });
      return;
    }
    if (data.priceMinor !== undefined && Math.round(scaled) !== data.priceMinor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['priceMinor'],
        message: `priceMinor (${data.priceMinor}) conflicts with transitional price (${data.price}) for ${effectiveCurrency}`,
      });
    }
  }
}

export const createCourseSchema = z
  .object(courseBaseFields)
  .strict()
  .superRefine((data, ctx) => validateCoursePricingRefinement(data, ctx, false));

export const updateCourseSchema = z
  .object(courseBaseFields)
  .partial()
  .strict()
  .superRefine((data, ctx) => validateCoursePricingRefinement(data, ctx, true));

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
  role: z.enum(['LEARNER', 'INSTRUCTOR', 'STUDENT']),
}).strict();

export const adminUserStatusUpdateSchema = z.object({
  accountStatus: z.enum(['ACTIVE', 'SUSPENDED', 'DISABLED']),
  remarks: z.string().trim().max(500).transform(sanitizeHtmlString).optional(),
}).strict();

export const adminSupportTicketUpdateSchema = z.object({
  status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED']),
  remarks: z.string().trim().max(1000).transform(sanitizeHtmlString).optional(),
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

export const adminCoursesQuerySchema = z.object({
  approvalStatus: z.enum([
    'DRAFT',
    'PENDING_REVIEW',
    'APPROVED',
    'REJECTED',
    'PUBLISHED',
    'UNPUBLISHED',
    'SUSPENDED',
    'ARCHIVED',
    'UNDER_PRINCIPAL_REVIEW',
  ]).optional(),
  visibility: z.enum(['PUBLIC', 'UNLISTED', 'INSTITUTION_RESTRICTED']).optional(),
  category: z.string().trim().max(80).optional(),
  search: z.string().trim().max(120).optional(),
  quarantined: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}).strict();

export const courseModerationSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'PUBLISHED', 'UNPUBLISHED', 'SUSPENDED', 'ARCHIVED']),
  remarks: z.string().trim().max(1500).transform(sanitizeHtmlString).optional(),
}).strict().superRefine((data, ctx) => {
  if ((data.status === 'REJECTED' || data.status === 'SUSPENDED') && (!data.remarks || data.remarks.trim().length < 5)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['remarks'],
      message: 'Moderation remarks (at least 5 characters) are required when rejecting or suspending a course.',
    });
  }
});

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

export const instructorAnalyticsQuerySchema = z.object({
  courseId: z.string().trim().min(1).max(128).optional(),
}).strict();

export const createLiveSessionSchema = z.object({
  courseId: z.string().trim().min(1, 'courseId is required').max(128),
  title: sanitizedString(3, 150),
  scheduledStartTime: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Valid scheduledStartTime ISO timestamp is required'),
  durationMinutes: z.number().int().min(5).max(480).default(60),
  status: z.enum(['SCHEDULED', 'LIVE']).default('SCHEDULED'),
}).strict();

export const updateLiveSessionSchema = z.object({
  title: sanitizedString(3, 150).optional(),
  scheduledStartTime: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Valid scheduledStartTime ISO timestamp is required')
    .optional(),
  durationMinutes: z.number().int().min(5).max(480).optional(),
  status: z.enum(['SCHEDULED', 'LIVE', 'CONCLUDED']).optional(),
}).strict().refine(
  (val) => Object.keys(val).length > 0,
  { message: 'At least one live session field must be updated' }
);

export const refundRequestSchema = z.object({
  orderId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),
  orderItemId: z.string().trim().min(1, 'orderItemId is required').max(128).regex(/^[A-Za-z0-9_-]+$/),
  reason: sanitizedString(5, 1000),
}).strict();

export const adminRemarksSchema = z.object({
  remarks: z.string().trim().max(1000).transform(sanitizeHtmlString).optional(),
}).strict();

export const adminRejectReasonSchema = z.object({
  remarks: sanitizedString(3, 1000),
}).strict();

export const payoutProfileUpdateSchema = z.object({
  countryCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'countryCode must be a valid ISO 3166-1 alpha-2 country code'),
  payoutMethod: z.enum(['BANK_TRANSFER_MANUAL', 'STRIPE_CONNECT']).default('BANK_TRANSFER_MANUAL'),
  accountHolderName: sanitizedString(2, 120),
  bankName: sanitizedString(2, 120),
  accountNumberOrIban: z.string().trim().min(4, 'Account number or IBAN must be at least 4 characters').max(64),
  routingOrSwift: z.string().trim().max(32).optional(),
  kycDocumentAssetIds: z.array(z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/)).max(5).optional(),
}).strict();

export const instructorPayoutRequestSchema = z.object({
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Valid 3-letter ISO 4217 currency code required').default('USD'),
  amountMinor: z.number().int('amountMinor must be an integer').positive('amountMinor must be greater than zero').max(100_000_000),
  method: z.enum(['BANK_TRANSFER_MANUAL', 'STRIPE_CONNECT']).default('BANK_TRANSFER_MANUAL'),
}).strict();

export const adminPayoutSettleSchema = z.object({
  settlementReference: sanitizedString(3, 160),
  providerTransferId: z.string().trim().max(160).optional(),
  remarks: z.string().trim().max(1000).transform(sanitizeHtmlString).optional(),
}).strict();

export const adminPayoutFailSchema = z.object({
  reason: sanitizedString(3, 1000),
}).strict();

export const adminInstructorKycSchema = z.object({
  kycStatus: z.enum(['VERIFIED', 'REJECTED']),
  remarks: z.string().trim().max(1000).transform(sanitizeHtmlString).optional(),
}).strict();

export const adminFinancialListQuerySchema = z.object({
  status: z.string().trim().max(40).optional(),
  currency: z.string().trim().toUpperCase().max(3).optional(),
  instructorId: z.string().trim().max(128).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}).strict();

export const adminUsersQuerySchema = z.object({
  role: z.string().trim().toUpperCase().max(40).optional(),
  accountStatus: z.enum(['ALL', 'ACTIVE', 'SUSPENDED', 'DISABLED']).optional(),
  search: z.string().trim().max(120).optional(),
  migratedOnly: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
}).strict();

export const adminSupportTicketsQuerySchema = z.object({
  status: z.enum(['ALL', 'OPEN', 'IN_REVIEW', 'RESOLVED']).optional(),
  category: z.string().trim().toUpperCase().max(40).optional(),
}).strict();

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type CourseReviewInput = z.infer<typeof courseReviewSchema>;
export type SupportTicketInput = z.infer<typeof supportTicketSchema>;
