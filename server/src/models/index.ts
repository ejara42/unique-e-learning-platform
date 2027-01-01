import mongoose, { Schema, Document, Model } from 'mongoose';
import {
  ITenant,
  IUser,
  ICategory,
  ICourse,
  IEnrollment,
  IAssessment,
  ISubmission,
  ICertificate,
  IAuditLog,
  ILiveSession,
  ALL_COURSE_VISIBILITIES,
  ALL_COURSE_APPROVAL_STATUSES,
  isValidIso4217Currency,
  resolveCoursePricing,
} from '../types';

// ============================================================================
// 1. TENANT SCHEMA
// ============================================================================
export interface ITenantDocument extends Document {
  id: string;
  name: string;
  slug: string;
  domains: string[];
  type: 'UNIVERSITY' | 'COLLEGE' | 'HIGH_SCHOOL' | 'VOCATIONAL' | 'TRAINING_CENTER' | 'INDEPENDENT_PROVIDER';
  status: 'PENDING_VERIFICATION' | 'VERIFIED' | 'SUSPENDED' | 'REJECTED';
  contactEmail: string;
  contactPhone?: string;
  address?: string;
  verificationDocuments: Array<{
    title: string;
    fileUrl: string;
    uploadedAt: string;
    verifiedAt?: string;
  }>;
  branding: {
    logoUrl?: string;
    primaryColor: string;
    secondaryColor: string;
    portalTagline?: string;
    welcomeMessage?: string;
    signatoryName?: string;
    signatoryTitle?: string;
    sealImageUrl?: string;
  };
  settings: {
    allowIndependentEnrollment: boolean;
    requireEnrollmentApproval: boolean;
    maxStorageQuotaGb: number;
    enabledFeatures: string[];
    defaultPassingPct?: number;
    maxExamAttempts?: number;
    aiMonthlyTokenQuota?: number;
  };
  stats?: {
    totalStudents: number;
    totalCourses: number;
    totalInstructors: number;
  };
  createdAt: string;
}

export const TenantSchema = new Schema<ITenantDocument>({
  id: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  domains: [{ type: String, lowercase: true, trim: true }],
  type: {
    type: String,
    required: true,
    enum: ['UNIVERSITY', 'COLLEGE', 'HIGH_SCHOOL', 'VOCATIONAL', 'TRAINING_CENTER', 'INDEPENDENT_PROVIDER'],
    default: 'UNIVERSITY'
  },
  status: {
    type: String,
    required: true,
    enum: ['PENDING_VERIFICATION', 'VERIFIED', 'SUSPENDED', 'REJECTED'],
    default: 'PENDING_VERIFICATION',
    index: true
  },
  contactEmail: { type: String, required: true, lowercase: true, trim: true },
  contactPhone: { type: String, trim: true },
  address: { type: String, trim: true },
  verificationDocuments: [{
    title: String,
    fileUrl: String,
    uploadedAt: { type: String, default: () => new Date().toISOString() },
    verifiedAt: String
  }],
  branding: {
    logoUrl: String,
    primaryColor: { type: String, default: '#2563EB' },
    secondaryColor: { type: String, default: '#1E40AF' },
    portalTagline: String,
    welcomeMessage: String,
    signatoryName: String,
    signatoryTitle: String,
    sealImageUrl: String
  },
  settings: {
    allowIndependentEnrollment: { type: Boolean, default: true },
    requireEnrollmentApproval: { type: Boolean, default: true },
    maxStorageQuotaGb: { type: Number, default: 100 },
    enabledFeatures: [{ type: String }],
    defaultPassingPct: { type: Number, default: 75 },
    maxExamAttempts: { type: Number, default: 3 },
    aiMonthlyTokenQuota: { type: Number, default: 500000 }
  },
  stats: {
    totalStudents: { type: Number, default: 0 },
    totalCourses: { type: Number, default: 0 },
    totalInstructors: { type: Number, default: 0 }
  },
  createdAt: { type: String, default: () => new Date().toISOString() }
}, { timestamps: true });

TenantSchema.index({ domains: 1 });
TenantSchema.index({ status: 1, type: 1 });

// ============================================================================
// 2. USER SCHEMA
// ============================================================================
export interface IUserDocument extends Document {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  globalRole: 'PLATFORM_SUPERADMIN' | 'STANDARD_USER';
  activeRole: 'ADMIN' | 'PLATFORM_ADMIN' | 'INSTITUTION_ADMIN' | 'INSTRUCTOR' | 'LEARNER' | 'STUDENT' | 'INDEPENDENT_LEARNER';
  authorizedRoles: Array<'ADMIN' | 'PLATFORM_ADMIN' | 'INSTITUTION_ADMIN' | 'INSTRUCTOR' | 'LEARNER' | 'STUDENT' | 'INDEPENDENT_LEARNER'>;
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DISABLED';
  instructorProfile?: {
    headline?: string;
    bio?: string;
    expertiseCategories?: string[];
    portfolioUrl?: string;
    linkedinOrAcademicUrl?: string;
    sampleLessonUrl?: string;
    degreeLevel?: 'HIGH_SCHOOL' | 'DIPLOMA_TVET' | 'BACHELORS' | 'MASTERS' | 'DOCTORATE' | 'PROFESSIONAL_CERT' | 'INDUSTRY_EXPERT';
    fieldOfStudy?: string;
    institutionOrCompany?: string;
    yearsOfExperience?: number;
    teachingLanguages?: string[];
    kycVerified?: boolean;
    approvedAt?: string;
  };
  institutionId?: string | null;
  institutionalRole?: 'PRINCIPAL' | 'DEAN' | 'DEPARTMENT_HEAD' | 'REGISTRAR' | 'EXAMINER' | null;
  institutionalTitle?: string | null;
  migratedFromRole?: string | null;
  migratedAt?: string | null;
  needsAdminReview?: boolean;
  tokenVersion: number;
  security: {
    isEmailVerified: boolean;
    twoFactorEnabled: boolean;
  };
  createdAt: string;
}

export const UserSchema = new Schema<IUserDocument>({
  id: { type: String, required: true, unique: true, index: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true },
  fullName: { type: String, required: true, trim: true },
  avatarUrl: String,
  bio: String,
  globalRole: {
    type: String,
    enum: ['PLATFORM_SUPERADMIN', 'STANDARD_USER'],
    default: 'STANDARD_USER'
  },
  activeRole: {
    type: String,
    required: true,
    enum: ['ADMIN', 'PLATFORM_ADMIN', 'INSTITUTION_ADMIN', 'INSTRUCTOR', 'LEARNER', 'STUDENT', 'INDEPENDENT_LEARNER'],
    default: 'LEARNER',
    index: true
  },
  authorizedRoles: {
    type: [String],
    enum: ['ADMIN', 'PLATFORM_ADMIN', 'INSTITUTION_ADMIN', 'INSTRUCTOR', 'LEARNER', 'STUDENT', 'INDEPENDENT_LEARNER'],
    default: ['LEARNER']
  },
  accountStatus: {
    type: String,
    enum: ['ACTIVE', 'SUSPENDED', 'DISABLED'],
    default: 'ACTIVE',
    index: true
  },
  instructorProfile: {
    type: {
      headline: String,
      bio: String,
      expertiseCategories: [{ type: String }],
      portfolioUrl: String,
      linkedinOrAcademicUrl: String,
      sampleLessonUrl: String,
      degreeLevel: {
        type: String,
        enum: ['HIGH_SCHOOL', 'DIPLOMA_TVET', 'BACHELORS', 'MASTERS', 'DOCTORATE', 'PROFESSIONAL_CERT', 'INDUSTRY_EXPERT'],
      },
      fieldOfStudy: String,
      institutionOrCompany: String,
      yearsOfExperience: { type: Number, min: 0, max: 60 },
      teachingLanguages: [{ type: String }],
      kycVerified: { type: Boolean, default: false },
      approvedAt: String,
    },
    _id: false,
    default: undefined,
  },
  institutionId: { type: String, default: null, index: true },
  institutionalRole: {
    type: String,
    enum: ['PRINCIPAL', 'DEAN', 'DEPARTMENT_HEAD', 'REGISTRAR', 'EXAMINER'],
    default: null
  },
  institutionalTitle: { type: String, default: null },
  migratedFromRole: { type: String, default: null },
  migratedAt: { type: String, default: null },
  needsAdminReview: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0, min: 0 },
  security: {
    isEmailVerified: { type: Boolean, default: true },
    twoFactorEnabled: { type: Boolean, default: false }
  },
  createdAt: { type: String, default: () => new Date().toISOString() }
}, { timestamps: true });

UserSchema.index({ institutionId: 1, activeRole: 1 });

// ============================================================================
// 3. COURSE SCHEMA
// ============================================================================
export interface ICourseDocument extends Document {
  id: string;
  tenantId?: string | null;
  institutionName?: string;
  title: string;
  slug: string;
  tagline: string;
  description: string;
  category: string;
  categorySlug?: string;
  level: string;
  durationHours: number;
  instructorId: string;
  instructorName: string;
  thumbnailUrl: string;
  visibility: ICourse['visibility'];
  price: number;
  priceMinor?: number;
  currency?: string;
  currencyMinorUnit?: number;
  subtitle?: string;
  language?: string;
  requirements?: string[];
  targetAudience?: string[];
  legacySlugs?: string[];
  quarantined?: boolean;
  quarantineReason?: string | null;
  rating: number;
  ratingCount: number;
  enrolledCount: number;
  isPublished: boolean;
  approvalStatus?: ICourse['approvalStatus'];
  approvedBy?: string;
  approvalRemarks?: string;
  reviewedAt?: string;
  learningOutcomes: string[];
  modules: any[];
  completionCriteria: {
    minimumPassingGradePct: number;
    requiredQuizId?: string;
    issueCertificate?: boolean;
    requireAllLessons?: boolean;
    requireMandatoryQuizzes?: boolean;
    requireAssignments?: boolean;
    requireFinalExam?: boolean;
  };
  createdAt: string;
  updatedAt?: Date;
}

export const CourseSchema = new Schema<ICourseDocument>({
  id: { type: String, required: true, unique: true, index: true },
  tenantId: { type: String, default: null, index: true },
  institutionName: { type: String, default: 'EduSphere Open Academy' },
  title: { type: String, required: true, trim: true },
  slug: { type: String, required: true, index: true },
  tagline: String,
  subtitle: { type: String, trim: true, maxlength: 240 },
  description: String,
  category: { type: String, required: true, index: true },
  categorySlug: { type: String, lowercase: true, trim: true, index: true },
  level: {
    type: String,
    default: 'All Levels',
    index: true
  },
  language: { type: String, trim: true, default: 'en', maxlength: 20 },
  durationHours: { type: Number, default: 0 },
  instructorId: { type: String, required: true, index: true },
  instructorName: { type: String, required: true },
  thumbnailUrl: String,
  visibility: {
    type: String,
    enum: [...ALL_COURSE_VISIBILITIES],
    default: 'PUBLIC',
    index: true
  },
  price: { type: Number, min: 0 },
  priceMinor: {
    type: Number,
    min: 0,
    validate: {
      validator: (value: number) => value === undefined || value === null || (Number.isInteger(value) && value >= 0),
      message: 'priceMinor must be a non-negative integer.',
    },
  },
  currency: {
    type: String,
    trim: true,
    validate: {
      validator: (value: string) => value === undefined || value === null || isValidIso4217Currency(value),
      message: 'currency must be a valid uppercase ISO 4217 currency code.',
    },
  },
  currencyMinorUnit: {
    type: Number,
    min: 0,
    max: 4,
    validate: {
      validator: (value: number) =>
        value === undefined || value === null || (Number.isInteger(value) && value >= 0 && value <= 4),
      message: 'currencyMinorUnit must be an integer between 0 and 4.',
    },
  },
  rating: { type: Number, default: 5.0 },
  ratingCount: { type: Number, default: 0 },
  enrolledCount: { type: Number, default: 0 },
  isPublished: { type: Boolean, default: false, index: true },
  approvalStatus: {
    type: String,
    enum: [...ALL_COURSE_APPROVAL_STATUSES],
    default: 'DRAFT',
    index: true,
  },
  quarantined: { type: Boolean, default: false, index: true },
  quarantineReason: { type: String, default: null },
  legacySlugs: { type: [String], lowercase: true, trim: true, default: [] },
  requirements: { type: [String], default: [] },
  targetAudience: { type: [String], default: [] },
  approvedBy: String,
  approvalRemarks: String,
  reviewedAt: String,
  learningOutcomes: [{ type: String }],
  modules: [{
    id: String,
    title: String,
    description: String,
    learningObjectives: [{ type: String }],
    estimatedMinutes: Number,
    order: Number,
    lessons: [{
      id: String,
      title: String,
      order: Number,
      contentType: { type: String, enum: ['VIDEO', 'DOCUMENT', 'QUIZ'] },
      durationMinutes: Number,
      contentUrl: String,
      body: String,
      isFreePreview: Boolean
    }]
  }],
  completionCriteria: {
    minimumPassingGradePct: { type: Number, default: 70 },
    requiredQuizId: String,
    issueCertificate: { type: Boolean, default: true },
    requireAllLessons: { type: Boolean, default: true },
    requireMandatoryQuizzes: { type: Boolean, default: true },
    requireAssignments: { type: Boolean, default: false },
    requireFinalExam: { type: Boolean, default: true },
  },
  createdAt: { type: String, default: () => new Date().toISOString() }
}, { timestamps: true });

CourseSchema.pre('validate', function (next) {
  try {
    const pricingTouched =
      this.isNew ||
      this.isModified('priceMinor') ||
      this.isModified('price') ||
      this.isModified('currency') ||
      this.isModified('currencyMinorUnit');

    if (pricingTouched) {
      const resolved = resolveCoursePricing({
        priceMinor: this.priceMinor !== undefined && this.priceMinor !== null ? this.priceMinor : undefined,
        price: this.price !== undefined && this.price !== null ? this.price : undefined,
        currency: this.currency !== undefined && this.currency !== null ? this.currency : undefined,
        currencyMinorUnit:
          this.currencyMinorUnit !== undefined && this.currencyMinorUnit !== null ? this.currencyMinorUnit : undefined,
      });
      this.priceMinor = resolved.priceMinor;
      this.currency = resolved.currency;
      this.currencyMinorUnit = resolved.currencyMinorUnit;
      this.price = resolved.price;
    }
    next();
  } catch (err: any) {
    next(err);
  }
});

CourseSchema.index({ tenantId: 1, isPublished: 1 });
CourseSchema.index({ visibility: 1, category: 1 });
CourseSchema.index({ isPublished: 1, visibility: 1, categorySlug: 1 });
CourseSchema.index({ isPublished: 1, visibility: 1, category: 1, rating: -1 });
CourseSchema.index({ isPublished: 1, visibility: 1, priceMinor: 1 });
CourseSchema.index({ instructorId: 1, approvalStatus: 1 });
CourseSchema.index({ title: 'text', tagline: 'text', description: 'text', category: 'text', instructorName: 'text' });
CourseSchema.index({ slug: 1, tenantId: 1 });
CourseSchema.index({ legacySlugs: 1 });

// ============================================================================
// 4. ENROLLMENT SCHEMA
// ============================================================================
export interface IEnrollmentDocument extends Document {
  id: string;
  courseId: string;
  learnerId: string;
  tenantId?: string | null;
  status: 'PENDING_APPROVAL' | 'ENROLLED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'REJECTED' | 'REFUNDED';
  enrolledAt: string;
  completedAt?: string;
  progressPercentage: number;
  completedLessonIds: string[];
  finalGrade?: number;
  certificateId?: string;
  orderId?: string;
  orderItemId?: string;
  source?: 'FREE' | 'PAID' | 'ADMIN_GRANT' | 'LEGACY_MIGRATION';
  refundedAt?: string;
}

export const EnrollmentSchema = new Schema<IEnrollmentDocument>({
  id: { type: String, required: true, unique: true, index: true },
  courseId: { type: String, required: true, index: true },
  learnerId: { type: String, required: true, index: true },
  tenantId: { type: String, default: null, index: true },
  status: {
    type: String,
    enum: ['PENDING_APPROVAL', 'ENROLLED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'REJECTED', 'REFUNDED'],
    default: 'ENROLLED',
    index: true
  },
  enrolledAt: { type: String, default: () => new Date().toISOString() },
  completedAt: String,
  progressPercentage: { type: Number, default: 0 },
  completedLessonIds: [{ type: String }],
  finalGrade: Number,
  certificateId: String,
  orderId: { type: String, index: true },
  orderItemId: { type: String, index: true },
  source: {
    type: String,
    enum: ['FREE', 'PAID', 'ADMIN_GRANT', 'LEGACY_MIGRATION'],
    default: 'FREE',
  },
  refundedAt: String,
}, { timestamps: true });

EnrollmentSchema.index({ courseId: 1, learnerId: 1 }, { unique: true });
EnrollmentSchema.index({ learnerId: 1, status: 1 });

// ============================================================================
// 5. ASSESSMENT SCHEMA
// ============================================================================
export interface IAssessmentDocument extends Document {
  id: string;
  courseId: string;
  tenantId?: string | null;
  moduleId?: string;
  chapterTitle?: string;
  status?: 'DRAFT' | 'PENDING_REVIEW' | 'REJECTED' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED';
  quizMode?: 'PRACTICE' | 'GRADED' | 'MANDATORY';
  maxAttempts?: number;
  releaseResultsImmediately?: boolean;
  totalMarks?: number;
  title: string;
  type: 'QUIZ' | 'ASSIGNMENT' | 'MIDTERM' | 'FINAL_EXAM';
  instructions: string;
  durationMinutes: number;
  passingScorePct: number;
  issueCertificate?: boolean;
  certificateTitle?: string;
  createdBy?: string;
  createdByName?: string;
  submittedForReviewAt?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  statusHistory?: Array<{
    status: string;
    changedBy: string;
    changedByName: string;
    changedByRole: string;
    reason?: string;
    timestamp: string;
  }>;
  questions: Array<{
    id: string;
    type: 'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'ESSAY';
    prompt: string;
    options?: string[];
    correctAnswerIndex?: number;
    acceptableAnswers?: string[];
    points: number;
    explanation?: string;
  }>;
}

export const AssessmentSchema = new Schema<IAssessmentDocument>({
  id: { type: String, required: true, unique: true, index: true },
  courseId: { type: String, required: true, index: true },
  tenantId: { type: String, default: null, index: true },
  moduleId: { type: String, index: true },
  chapterTitle: { type: String },
  status: {
    type: String,
    enum: ['DRAFT', 'PENDING_REVIEW', 'REJECTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED'],
    default: 'DRAFT',
    index: true,
  },
  quizMode: { type: String, enum: ['PRACTICE', 'GRADED', 'MANDATORY'], default: 'GRADED' },
  maxAttempts: { type: Number, default: 3 },
  releaseResultsImmediately: { type: Boolean, default: true },
  totalMarks: { type: Number, default: 0 },
  title: { type: String, required: true },
  type: {
    type: String,
    enum: ['QUIZ', 'ASSIGNMENT', 'MIDTERM', 'FINAL_EXAM'],
    default: 'MIDTERM'
  },
  instructions: String,
  durationMinutes: { type: Number, default: 30 },
  passingScorePct: { type: Number, default: 70 },
  issueCertificate: { type: Boolean, default: true },
  certificateTitle: { type: String },
  createdBy: String,
  createdByName: String,
  submittedForReviewAt: String,
  reviewedBy: String,
  reviewedByName: String,
  reviewedAt: String,
  rejectionReason: String,
  statusHistory: [{
    status: String,
    changedBy: String,
    changedByName: String,
    changedByRole: String,
    reason: String,
    timestamp: String,
  }],
  questions: [{
    id: String,
    type: { type: String, enum: ['MCQ', 'TRUE_FALSE', 'SHORT_ANSWER', 'ESSAY'], default: 'MCQ' },
    prompt: String,
    options: [String],
    correctAnswerIndex: Number,
    acceptableAnswers: [String],
    points: { type: Number, default: 1 },
    explanation: String
  }]
}, { timestamps: true });

AssessmentSchema.index({ courseId: 1, status: 1 });
AssessmentSchema.index({ tenantId: 1, status: 1 });

// ============================================================================
// 6. SUBMISSION SCHEMA
// ============================================================================
export interface ISubmissionDocument extends Document {
  id: string;
  assessmentId: string;
  courseId: string;
  learnerId: string;
  attemptId?: string;
  tenantId?: string | null;
  startedAt: string;
  submittedAt: string;
  answers: Array<{
    questionId: string;
    selectedOption?: number;
    textAnswer?: string;
    scoreAwarded?: number;
    maxMarks?: number;
    feedback?: string;
  }>;
  totalScoreEarned: number;
  totalScoreMax: number;
  percentageScore: number;
  passed: boolean;
  proctoringFlags: Array<{
    type: 'TAB_BLUR' | 'FULLSCREEN_EXIT' | 'COPY_PASTE_ATTEMPT';
    timestamp: string;
    details?: string;
  }>;
  status: 'GRADED' | 'NEEDS_MANUAL_REVIEW';
  feedback?: string;
  gradedBy?: string;
  gradedAt?: string;
}

export const SubmissionSchema = new Schema<ISubmissionDocument>({
  id: { type: String, required: true, unique: true, index: true },
  assessmentId: { type: String, required: true, index: true },
  courseId: { type: String, required: true, index: true },
  learnerId: { type: String, required: true, index: true },
  attemptId: { type: String },
  tenantId: { type: String, default: null, index: true },
  startedAt: String,
  submittedAt: String,
  answers: [{
    questionId: String,
    selectedOption: Number,
    textAnswer: String,
    scoreAwarded: Number,
    maxMarks: Number,
    feedback: String
  }],
  totalScoreEarned: Number,
  totalScoreMax: Number,
  percentageScore: Number,
  passed: Boolean,
  proctoringFlags: [{
    type: { type: String, enum: ['TAB_BLUR', 'FULLSCREEN_EXIT', 'COPY_PASTE_ATTEMPT'] },
    timestamp: String,
    details: String
  }],
  status: { type: String, enum: ['GRADED', 'NEEDS_MANUAL_REVIEW'], default: 'GRADED' },
  feedback: String,
  gradedBy: String,
  gradedAt: String
}, { timestamps: true });

SubmissionSchema.index({ assessmentId: 1, learnerId: 1 });
SubmissionSchema.index(
  { attemptId: 1 },
  { unique: true, partialFilterExpression: { attemptId: { $type: 'string' } } }
);

// ============================================================================
// 7. CERTIFICATE SCHEMA (Cryptographic Seal)
// ============================================================================
export interface ICertificateBrandingSnapshotDocument {
  institutionName?: string;
  logoUrl?: string;
  sealImageUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  portalTagline?: string;
  signatoryName?: string;
  signatoryTitle?: string;
}

export interface ICertificateDocument extends Document {
  id: string;
  issuanceKey?: string;
  certificateNumber: string;
  verificationHash: string;
  tenantId?: string | null;
  learnerId: string;
  learnerName: string;
  courseId: string;
  courseTitle: string;
  instructorId?: string;
  instructorName?: string;
  assessmentId?: string;
  assessmentTitle?: string;
  institutionName?: string;
  brandingSnapshot?: ICertificateBrandingSnapshotDocument;
  brandingNeedsVerification?: boolean;
  legacyUnresolvedLogoUrl?: string;
  legacyUnresolvedSealUrl?: string;
  issueDate: string;
  completedAt?: string;
  gradePercentage: number;
  qrCodeData: string;
  verificationUrl?: string;
  status: 'VALID' | 'REVOKED';
  revocationReason?: string;
  revokedBy?: string;
  revokedByName?: string;
  revokedAt?: string;
  revocationHistory?: Array<{
    status: 'REVOKED';
    reason: string;
    revokedBy: string;
    revokedByName: string;
    revokedAt: string;
  }>;
  type?: 'COMPLETION' | 'ACHIEVEMENT';
  achievementTitle?: string | null;
}

export const CertificateSchema = new Schema<ICertificateDocument>({
  id: { type: String, required: true, unique: true, index: true },
  issuanceKey: { type: String, select: false },
  certificateNumber: { type: String, required: true, unique: true, index: true },
  verificationHash: { type: String, required: true, unique: true, index: true },
  tenantId: { type: String, default: null, index: true },
  learnerId: { type: String, required: true, index: true },
  learnerName: { type: String, required: true },
  courseId: { type: String, required: true, index: true },
  courseTitle: { type: String, required: true },
  instructorId: { type: String, default: undefined },
  instructorName: { type: String, default: undefined },
  assessmentId: { type: String, default: undefined },
  assessmentTitle: { type: String, default: undefined },
  institutionName: String,
  brandingSnapshot: {
    type: {
      institutionName: String,
      logoUrl: String,
      sealImageUrl: String,
      primaryColor: String,
      secondaryColor: String,
      portalTagline: String,
      signatoryName: String,
      signatoryTitle: String,
    },
    _id: false,
    default: undefined,
  },
  brandingNeedsVerification: { type: Boolean, default: undefined },
  legacyUnresolvedLogoUrl: { type: String, default: undefined },
  legacyUnresolvedSealUrl: { type: String, default: undefined },
  issueDate: { type: String, default: () => new Date().toISOString() },
  completedAt: { type: String, default: undefined },
  gradePercentage: { type: Number, required: true },
  qrCodeData: { type: String, required: true },
  verificationUrl: { type: String, default: undefined },
  status: { type: String, enum: ['VALID', 'REVOKED'], default: 'VALID', index: true },
  revocationReason: String,
  revokedBy: { type: String, select: false, default: undefined },
  revokedByName: { type: String, select: false, default: undefined },
  revokedAt: { type: String, default: undefined },
  revocationHistory: {
    type: [
      {
        status: { type: String, enum: ['REVOKED'], required: true },
        reason: { type: String, required: true },
        revokedBy: { type: String, required: true },
        revokedByName: { type: String, required: true },
        revokedAt: { type: String, required: true },
      },
    ],
    _id: false,
    select: false,
    default: undefined,
  },
  type: { type: String, enum: ['COMPLETION', 'ACHIEVEMENT'], default: 'COMPLETION', index: true },
  achievementTitle: { type: String, default: null }
}, { timestamps: true });

CertificateSchema.index(
  { issuanceKey: 1 },
  { unique: true, partialFilterExpression: { status: 'VALID', issuanceKey: { $type: 'string' } } }
);

// ============================================================================
// 8. ADMISSION SCHEMA (Student Application for Institutions)
// ============================================================================
export interface IAdmissionDocument extends Document {
  id: string;
  studentName: string;
  studentEmail: string;
  institutionId: string;
  institutionName: string;
  programOrCourse: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  appliedDate: string;
  qualifications: string;
  remarks?: string;
}

export const AdmissionSchema = new Schema<IAdmissionDocument>({
  id: { type: String, required: true, unique: true, index: true },
  studentName: { type: String, required: true, trim: true },
  studentEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
  institutionId: { type: String, required: true, index: true },
  institutionName: { type: String, required: true },
  programOrCourse: { type: String, required: true },
  status: { type: String, enum: ['PENDING', 'ACCEPTED', 'REJECTED'], default: 'PENDING', index: true },
  appliedDate: { type: String, default: () => new Date().toISOString() },
  qualifications: String,
  remarks: String
}, { timestamps: true });

AdmissionSchema.index({ institutionId: 1, status: 1 });

// ============================================================================
// 9. AUDIT LOG SCHEMA
// ============================================================================
export interface IAuditLogDocument extends Document {
  id: string;
  tenantId?: string | null;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: string;
  ipAddress: string;
  timestamp: string;
}

export const AuditLogSchema = new Schema<IAuditLogDocument>({
  id: { type: String, required: true, unique: true, index: true },
  tenantId: { type: String, default: null, index: true },
  actorId: { type: String, required: true, index: true },
  actorName: { type: String, required: true },
  actorRole: { type: String, required: true },
  action: { type: String, required: true },
  resourceType: { type: String, required: true },
  resourceId: { type: String, required: true },
  details: { type: String, required: true },
  ipAddress: { type: String, default: '127.0.0.1' },
  timestamp: { type: String, default: () => new Date().toISOString(), index: true }
}, { timestamps: true });

AuditLogSchema.index({ tenantId: 1, timestamp: -1 });

// ============================================================================
// 10. PROCESSED WEBHOOK EVENT SCHEMA (Idempotency Ledger)
// ============================================================================
export interface IProcessedWebhookEventDocument extends Document {
  eventId: string;
  eventType: string;
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
  receivedAt: string;
  processedAt?: string;
  errorMessage?: string;
  payloadSummary?: any;
}

export const ProcessedWebhookEventSchema = new Schema<IProcessedWebhookEventDocument>({
  eventId: { type: String, required: true, unique: true, index: true },
  eventType: { type: String, required: true },
  status: { type: String, enum: ['PROCESSING', 'COMPLETED', 'FAILED'], default: 'PROCESSING', index: true },
  receivedAt: { type: String, default: () => new Date().toISOString() },
  processedAt: { type: String },
  errorMessage: { type: String },
  payloadSummary: { type: Schema.Types.Mixed },
}, { timestamps: true });

// ============================================================================
// 11. SCORM RUNTIME CMI SESSION SCHEMA
// ============================================================================
export interface IScormSessionDocument extends Document {
  sessionId: string;
  learnerId: string;
  courseId: string;
  cmiData: Record<string, string>;
  isCompleted: boolean;
  isTerminated: boolean;
}

export const ScormSessionSchema = new Schema<IScormSessionDocument>({
  sessionId: { type: String, required: true, unique: true, index: true },
  learnerId: { type: String, required: true, index: true },
  courseId: { type: String, required: true, index: true },
  cmiData: { type: Map, of: String, default: {} },
  isCompleted: { type: Boolean, default: false },
  isTerminated: { type: Boolean, default: false },
}, { timestamps: true });

// ============================================================================
// 12. LTI 1.3 STATE & NONCE SCHEMAS (Distributed Replay Protection)
// ============================================================================
export interface ILtiStateDocument extends Document {
  state: string;
  nonce: string;
  iss: string;
  createdAt: Date;
}

export const LtiStateSchema = new Schema<ILtiStateDocument>({
  state: { type: String, required: true, unique: true, index: true },
  nonce: { type: String, required: true },
  iss: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: 900 } // TTL 15 minutes
});

export interface ILtiConsumedNonceDocument extends Document {
  nonce: string;
  consumedAt: Date;
}

export const LtiConsumedNonceSchema = new Schema<ILtiConsumedNonceDocument>({
  nonce: { type: String, required: true, unique: true, index: true },
  consumedAt: { type: Date, default: Date.now, expires: 900 } // TTL 15 minutes
});

// Export Model Factory / Getters
export const TenantModel = mongoose.models.Tenant || mongoose.model<ITenantDocument>('Tenant', TenantSchema);
export const UserModel = mongoose.models.User || mongoose.model<IUserDocument>('User', UserSchema);
export const CourseModel = mongoose.models.Course || mongoose.model<ICourseDocument>('Course', CourseSchema);
export const EnrollmentModel = mongoose.models.Enrollment || mongoose.model<IEnrollmentDocument>('Enrollment', EnrollmentSchema);
export const AssessmentModel = mongoose.models.Assessment || mongoose.model<IAssessmentDocument>('Assessment', AssessmentSchema);
export const SubmissionModel = mongoose.models.Submission || mongoose.model<ISubmissionDocument>('Submission', SubmissionSchema);
export const CertificateModel = mongoose.models.Certificate || mongoose.model<ICertificateDocument>('Certificate', CertificateSchema);
export const AdmissionModel = mongoose.models.Admission || mongoose.model<IAdmissionDocument>('Admission', AdmissionSchema);
export const AuditLogModel = mongoose.models.AuditLog || mongoose.model<IAuditLogDocument>('AuditLog', AuditLogSchema);
export const ProcessedWebhookEventModel = mongoose.models.ProcessedWebhookEvent || mongoose.model<IProcessedWebhookEventDocument>('ProcessedWebhookEvent', ProcessedWebhookEventSchema);
export const ScormSessionModel = mongoose.models.ScormSession || mongoose.model<IScormSessionDocument>('ScormSession', ScormSessionSchema);
export const LtiStateModel = mongoose.models.LtiState || mongoose.model<ILtiStateDocument>('LtiState', LtiStateSchema);
export const LtiConsumedNonceModel = mongoose.models.LtiConsumedNonce || mongoose.model<ILtiConsumedNonceDocument>('LtiConsumedNonce', LtiConsumedNonceSchema);

// ============================================================================
// 13. FILE ASSET SCHEMA (Cloudflare R2 Persistent Object Storage)
// ============================================================================
export type FileAssetCategory =
  | 'COURSE_THUMBNAIL'
  | 'IMAGE'
  | 'VIDEO_SOURCE'
  | 'TRANSCODED_HLS'
  | 'COURSE_MATERIAL'
  | 'INSTRUCTOR_VERIFICATION_DOC'
  | 'VERIFICATION_DOC'
  | 'BANK_VERIFICATION_DOC'
  | 'LEGACY_CERTIFICATE_ASSET';

export interface IFileAssetDocument extends Document {
  id: string;
  key: string;
  bucket: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  tenantId?: string | null;
  courseId?: string | null;
  ownerId: string;
  category: FileAssetCategory;
  isPublic: boolean;
  status: 'PENDING' | 'READY' | 'DELETED';
  storageProvider?: 'R2' | 'MANAGED_DB' | 'LOCAL_DISK';
  inlineData?: Buffer;
  localPath?: string;
  createdAt: string;
}

export const FileAssetSchema = new Schema<IFileAssetDocument>({
  id: { type: String, required: true, unique: true, index: true },
  key: { type: String, required: true, unique: true, index: true },
  bucket: { type: String, required: true },
  fileName: { type: String, required: true },
  fileType: { type: String, required: true },
  fileSize: { type: Number, required: true },
  tenantId: { type: String, default: null, index: true },
  courseId: { type: String, default: null, index: true },
  ownerId: { type: String, required: true, index: true },
  category: {
    type: String,
    enum: [
      'COURSE_THUMBNAIL',
      'IMAGE',
      'VIDEO_SOURCE',
      'TRANSCODED_HLS',
      'COURSE_MATERIAL',
      'INSTRUCTOR_VERIFICATION_DOC',
      'VERIFICATION_DOC',
      'BANK_VERIFICATION_DOC',
      'LEGACY_CERTIFICATE_ASSET',
    ],
    default: 'COURSE_MATERIAL',
  },
  isPublic: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ['PENDING', 'READY', 'DELETED'],
    default: 'PENDING',
    index: true,
  },
  storageProvider: {
    type: String,
    enum: ['R2', 'MANAGED_DB', 'LOCAL_DISK'],
    default: 'R2',
  },
  inlineData: { type: Buffer, select: false },
  localPath: { type: String, select: false },
  createdAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

FileAssetSchema.index({ tenantId: 1, category: 1 });
FileAssetSchema.index({ courseId: 1, category: 1 });
FileAssetSchema.index({ ownerId: 1, status: 1 });

// ============================================================================
// 14. SECURITY TOKEN SCHEMA (Password Reset & Verification Single-Use Tokens)
// ============================================================================
export interface ISecurityTokenDocument extends Document {
  id: string;
  userId: string;
  tokenHash: string;
  type: 'PASSWORD_RESET' | 'EMAIL_VERIFICATION';
  expiresAt: Date;
  isUsed: boolean;
  usedAt?: Date;
  createdAt: Date;
}

export const SecurityTokenSchema = new Schema<ISecurityTokenDocument>({
  id: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  tokenHash: { type: String, required: true, unique: true, index: true },
  type: {
    type: String,
    enum: ['PASSWORD_RESET', 'EMAIL_VERIFICATION'],
    required: true,
  },
  expiresAt: { type: Date, required: true, index: true },
  isUsed: { type: Boolean, default: false, index: true },
  usedAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
}, { timestamps: true });

// ============================================================================
// 15. PERSISTENT TRANSCODE JOB SCHEMA (MongoDB Concurrency-Safe Queue)
// ============================================================================
export interface ITranscodeJobDocument extends Document {
  id: string;
  courseId: string;
  lessonId: string;
  tenantId?: string | null;
  sourceUrl: string;
  status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  progressPercentage: number;
  outputMasterPlaylist?: string;
  renditions: Array<{
    resolution: string;
    bitrateKbps: number;
    playlistUrl: string;
  }>;
  errorMessage?: string;
  attempts: number;
  maxAttempts: number;
  idempotencyKey?: string | null;
  activeLockKey?: string | null;
  nextEligibleAt?: Date | null;
  lockedBy?: string | null;
  lockedAt?: Date | null;
  leaseExpiresAt?: Date | null;
  createdAt: string;
  completedAt?: string;
}

export const TranscodeJobSchema = new Schema<ITranscodeJobDocument>({
  id: { type: String, required: true, unique: true, index: true },
  courseId: { type: String, required: true, index: true },
  lessonId: { type: String, required: true, index: true },
  tenantId: { type: String, default: null, index: true },
  sourceUrl: { type: String, required: true },
  status: {
    type: String,
    enum: ['QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED'],
    default: 'QUEUED',
    index: true,
  },
  progressPercentage: { type: Number, default: 0 },
  outputMasterPlaylist: String,
  renditions: [{
    resolution: String,
    bitrateKbps: Number,
    playlistUrl: String,
  }],
  errorMessage: String,
  attempts: { type: Number, default: 0 },
  maxAttempts: { type: Number, default: 3 },
  idempotencyKey: { type: String, default: null, index: true },
  activeLockKey: { type: String, default: null },
  nextEligibleAt: { type: Date, default: null, index: true },
  lockedBy: { type: String, default: null, index: true },
  lockedAt: { type: Date, default: null },
  leaseExpiresAt: { type: Date, default: null, index: true },
  createdAt: { type: String, default: () => new Date().toISOString() },
  completedAt: String,
}, { timestamps: true });

// Index for deduplication: only one active (QUEUED or PROCESSING) job per course+lesson
// Uses partialFilterExpression so that null or non-string activeLockKey values (completed/failed jobs) are completely excluded from the unique index
TranscodeJobSchema.index(
  { activeLockKey: 1 },
  {
    unique: true,
    partialFilterExpression: { activeLockKey: { $type: 'string' } },
  }
);
TranscodeJobSchema.index({ courseId: 1, lessonId: 1 });
TranscodeJobSchema.index({ status: 1, nextEligibleAt: 1, createdAt: 1 });

export const FileAssetModel = mongoose.models.FileAsset || mongoose.model<IFileAssetDocument>('FileAsset', FileAssetSchema);
export const SecurityTokenModel = mongoose.models.SecurityToken || mongoose.model<ISecurityTokenDocument>('SecurityToken', SecurityTokenSchema);
export const TranscodeJobModel = mongoose.models.TranscodeJob || mongoose.model<ITranscodeJobDocument>('TranscodeJob', TranscodeJobSchema);

// ============================================================================
// 16. LIVE SESSION SCHEMA (Interactive WebRTC Live Classrooms)
// ============================================================================
export interface ILiveSessionDocument extends Document {
  id: string;
  courseId: string;
  tenantId?: string | null;
  courseTitle: string;
  instructorId: string;
  instructorName: string;
  title: string;
  scheduledStartTime: string;
  durationMinutes: number;
  status: 'SCHEDULED' | 'LIVE' | 'CONCLUDED';
  roomToken?: string;
  recordingUrl?: string;
  attendanceCount: number;
}

export const LiveSessionSchema = new Schema<ILiveSessionDocument>({
  id: { type: String, required: true, unique: true, index: true },
  courseId: { type: String, required: true, index: true },
  tenantId: { type: String, default: null, index: true },
  courseTitle: { type: String, required: true },
  instructorId: { type: String, required: true, index: true },
  instructorName: { type: String, required: true },
  title: { type: String, required: true },
  scheduledStartTime: { type: String, required: true },
  durationMinutes: { type: Number, required: true },
  status: {
    type: String,
    enum: ['SCHEDULED', 'LIVE', 'CONCLUDED'],
    default: 'SCHEDULED',
    index: true,
  },
  roomToken: String,
  recordingUrl: String,
  attendanceCount: { type: Number, default: 0 },
}, { timestamps: true });

LiveSessionSchema.index({ courseId: 1, status: 1 });
LiveSessionSchema.index({ tenantId: 1, status: 1 });

export const LiveSessionModel = mongoose.models.LiveSession || mongoose.model<ILiveSessionDocument>('LiveSession', LiveSessionSchema);

// ============================================================================
// 17. COURSE REVIEWS & RATINGS SCHEMA (WEB-10)
// ============================================================================
export interface ICourseReviewDocument extends Document {
  id: string;
  courseId: string;
  userId: string;
  userName: string;
  rating: number; // 1 to 5
  comment: string;
  createdAt: string;
}

export const CourseReviewSchema = new Schema<ICourseReviewDocument>({
  id: { type: String, required: true, unique: true, index: true },
  courseId: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  userName: { type: String, required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, required: true, trim: true },
  createdAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

CourseReviewSchema.index({ courseId: 1, userId: 1 }, { unique: true });
CourseReviewSchema.index({ courseId: 1, createdAt: -1 });

export const CourseReviewModel = mongoose.models.CourseReview || mongoose.model<ICourseReviewDocument>('CourseReview', CourseReviewSchema);

// ============================================================================
// 18. COURSE ANNOUNCEMENTS SCHEMA (LRN-07)
// ============================================================================
export interface ICourseAnnouncementDocument extends Document {
  id: string;
  courseId: string;
  authorId: string;
  authorName: string;
  title: string;
  content: string;
  createdAt: string;
}

export const CourseAnnouncementSchema = new Schema<ICourseAnnouncementDocument>({
  id: { type: String, required: true, unique: true, index: true },
  courseId: { type: String, required: true, index: true },
  authorId: { type: String, required: true },
  authorName: { type: String, required: true },
  title: { type: String, required: true, trim: true },
  content: { type: String, required: true, trim: true },
  createdAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

CourseAnnouncementSchema.index({ courseId: 1, createdAt: -1 });

export const CourseAnnouncementModel = mongoose.models.CourseAnnouncement || mongoose.model<ICourseAnnouncementDocument>('CourseAnnouncement', CourseAnnouncementSchema);

// ============================================================================
// 19. SUPPORT TICKETS SCHEMA (WEB-02, ADM-04)
// ============================================================================
export interface ISupportTicketDocument extends Document {
  id: string;
  fullName: string;
  email: string;
  category: 'GENERAL' | 'TECHNICAL' | 'ACADEMIC' | 'BILLING' | 'ACCREDITATION';
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  createdAt: string;
}

export const SupportTicketSchema = new Schema<ISupportTicketDocument>({
  id: { type: String, required: true, unique: true, index: true },
  fullName: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  category: {
    type: String,
    enum: ['GENERAL', 'TECHNICAL', 'ACADEMIC', 'BILLING', 'ACCREDITATION'],
    default: 'GENERAL',
  },
  subject: { type: String, required: true, trim: true },
  message: { type: String, required: true, trim: true },
  status: {
    type: String,
    enum: ['OPEN', 'IN_REVIEW', 'RESOLVED'],
    default: 'OPEN',
    index: true,
  },
  createdAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

export const SupportTicketModel = mongoose.models.SupportTicket || mongoose.model<ISupportTicketDocument>('SupportTicket', SupportTicketSchema);

// ============================================================================
// 15. VIDEO DRM & AES-128 ENCRYPTION KEYS
// ============================================================================
export interface IDrmKeyDocument extends Document {
  courseId: string;
  lessonId: string;
  keyHex: string;
  ivHex: string;
  keyUri: string;
  createdAt: string;
}

export const DrmKeySchema = new Schema<IDrmKeyDocument>({
  courseId: { type: String, required: true, index: true },
  lessonId: { type: String, required: true, index: true },
  keyHex: { type: String, required: true },
  ivHex: { type: String, required: true },
  keyUri: { type: String, required: true },
  createdAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

DrmKeySchema.index({ courseId: 1, lessonId: 1 }, { unique: true });

export const DrmKeyModel = mongoose.models.DrmKey || mongoose.model<IDrmKeyDocument>('DrmKey', DrmKeySchema);

// ============================================================================
// 16. TRANSACTIONAL OUTBOX & DOMAIN EVENTS
// ============================================================================
export interface IOutboxEventDocument extends Document {
  id: string;
  eventType: string;
  aggregateId: string;
  payload: Record<string, any>;
  status: 'PENDING' | 'DISPATCHED' | 'FAILED';
  retries: number;
  createdAt: Date;
  dispatchedAt?: Date;
}

export const OutboxEventSchema = new Schema<IOutboxEventDocument>({
  id: { type: String, required: true, unique: true, index: true },
  eventType: { type: String, required: true, index: true },
  aggregateId: { type: String, required: true, index: true },
  payload: { type: Schema.Types.Mixed, required: true },
  status: { type: String, enum: ['PENDING', 'DISPATCHED', 'FAILED'], default: 'PENDING', index: true },
  retries: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now, index: true },
  dispatchedAt: Date,
}, { timestamps: true });

OutboxEventSchema.index({ status: 1, createdAt: 1 });

export const OutboxEventModel = mongoose.models.OutboxEvent || mongoose.model<IOutboxEventDocument>('OutboxEvent', OutboxEventSchema);

// ============================================================================
// 17. STUDENT INTERVENTION SCHEMA (Principal Academic Early-Warning)
// ============================================================================
export interface IStudentInterventionDocument extends Document {
  id: string;
  studentId: string;
  studentName: string;
  tenantId: string;
  reportedBy: string;
  reason: string;
  interventionType: 'ACADEMIC_COUNSELING' | 'PEER_TUTORING' | 'REMEDIAL_CLASS';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  notes?: string;
  createdAt: string;
  resolvedAt?: string;
}

export const StudentInterventionSchema = new Schema<IStudentInterventionDocument>({
  id: { type: String, required: true, unique: true, index: true },
  studentId: { type: String, required: true, index: true },
  studentName: { type: String, required: true },
  tenantId: { type: String, required: true, index: true },
  reportedBy: { type: String, required: true },
  reason: { type: String, required: true, trim: true },
  interventionType: {
    type: String,
    enum: ['ACADEMIC_COUNSELING', 'PEER_TUTORING', 'REMEDIAL_CLASS'],
    default: 'ACADEMIC_COUNSELING',
  },
  status: {
    type: String,
    enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED'],
    default: 'OPEN',
    index: true,
  },
  notes: String,
  createdAt: { type: String, default: () => new Date().toISOString() },
  resolvedAt: String,
}, { timestamps: true });

StudentInterventionSchema.index({ tenantId: 1, status: 1 });

export const StudentInterventionModel = mongoose.models.StudentIntervention ||
  mongoose.model<IStudentInterventionDocument>('StudentIntervention', StudentInterventionSchema);

// ============================================================================
// 18. INSTITUTIONAL ANNOUNCEMENT SCHEMA
// ============================================================================
export interface IInstitutionalAnnouncementDocument extends Document {
  id: string;
  tenantId: string;
  authorId: string;
  authorName: string;
  authorTitle: string;
  title: string;
  content: string;
  priority: 'LOW' | 'NORMAL' | 'URGENT';
  targetAudience: 'ALL' | 'STUDENTS' | 'FACULTY';
  createdAt: string;
}

export const InstitutionalAnnouncementSchema = new Schema<IInstitutionalAnnouncementDocument>({
  id: { type: String, required: true, unique: true, index: true },
  tenantId: { type: String, required: true, index: true },
  authorId: { type: String, required: true },
  authorName: { type: String, required: true },
  authorTitle: { type: String, default: 'Principal' },
  title: { type: String, required: true, trim: true },
  content: { type: String, required: true, trim: true },
  priority: {
    type: String,
    enum: ['LOW', 'NORMAL', 'URGENT'],
    default: 'NORMAL',
    index: true,
  },
  targetAudience: {
    type: String,
    enum: ['ALL', 'STUDENTS', 'FACULTY'],
    default: 'ALL',
    index: true,
  },
  createdAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

InstitutionalAnnouncementSchema.index({ tenantId: 1, createdAt: -1 });

export const InstitutionalAnnouncementModel = mongoose.models.InstitutionalAnnouncement ||
  mongoose.model<IInstitutionalAnnouncementDocument>('InstitutionalAnnouncement', InstitutionalAnnouncementSchema);

// ============================================================================
// 19. REAL-TIME NOTIFICATION LEDGER (Socket.IO + Persistence)
// ============================================================================
export interface INotificationDocument extends Document {
  id: string;
  userId: string;
  tenantId?: string | null;
  type: 'COURSE_APPROVED' | 'COURSE_REJECTED' | 'ASSESSMENT_GRADED' | 'CERTIFICATE_ISSUED' | 'ANNOUNCEMENT' | 'INTERVENTION' | 'ENROLLMENT' | 'INSTRUCTOR_APPLICATION' | 'INSTRUCTOR_APPROVED' | 'INSTRUCTOR_REJECTED' | 'SYSTEM';
  title: string;
  message: string;
  actionUrl?: string;
  read: boolean;
  readAt?: string;
  createdAt: string;
}

export const NotificationSchema = new Schema<INotificationDocument>({
  id: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  tenantId: { type: String, default: null, index: true },
  type: {
    type: String,
    enum: ['COURSE_APPROVED', 'COURSE_REJECTED', 'ASSESSMENT_GRADED', 'CERTIFICATE_ISSUED', 'ANNOUNCEMENT', 'INTERVENTION', 'ENROLLMENT', 'INSTRUCTOR_APPLICATION', 'INSTRUCTOR_APPROVED', 'INSTRUCTOR_REJECTED', 'SYSTEM'],
    default: 'SYSTEM',
    index: true,
  },
  title: { type: String, required: true, trim: true },
  message: { type: String, required: true, trim: true },
  actionUrl: String,
  read: { type: Boolean, default: false, index: true },
  readAt: String,
  createdAt: { type: String, default: () => new Date().toISOString(), index: true },
}, { timestamps: true });

NotificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

export const NotificationModel = mongoose.models.Notification ||
  mongoose.model<INotificationDocument>('Notification', NotificationSchema);

// ============================================================================
// 20. ENCRYPTED EXTERNAL INTEGRATIONS (Google Classroom OAuth2 Vault)
// ============================================================================
export interface IExternalIntegrationDocument extends Document {
  id: string;
  provider: 'GOOGLE_CLASSROOM';
  userId: string;
  tenantId?: string | null;
  email?: string;
  encryptedAccessToken: string;
  encryptedRefreshToken?: string;
  tokenIv: string;
  tokenAuthTag: string;
  refreshTokenIv?: string;
  refreshTokenAuthTag?: string;
  expiresAt?: number;
  scope?: string;
  connectedAt: string;
}

export const ExternalIntegrationSchema = new Schema<IExternalIntegrationDocument>({
  id: { type: String, required: true, unique: true, index: true },
  provider: { type: String, enum: ['GOOGLE_CLASSROOM'], required: true, index: true },
  userId: { type: String, required: true, index: true },
  tenantId: { type: String, default: null, index: true },
  email: String,
  encryptedAccessToken: { type: String, required: true },
  encryptedRefreshToken: String,
  tokenIv: { type: String, required: true },
  tokenAuthTag: { type: String, required: true },
  refreshTokenIv: String,
  refreshTokenAuthTag: String,
  expiresAt: Number,
  scope: String,
  connectedAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

ExternalIntegrationSchema.index({ provider: 1, userId: 1 }, { unique: true });

export const ExternalIntegrationModel = mongoose.models.ExternalIntegration ||
  mongoose.model<IExternalIntegrationDocument>('ExternalIntegration', ExternalIntegrationSchema);

// ============================================================================
// 21. AUTHORITATIVE TIMED EXAM ATTEMPT SESSIONS
// ============================================================================
export interface IAssessmentAttemptDocument extends Document {
  id: string;
  assessmentId: string;
  courseId: string;
  learnerId: string;
  attemptNumber: number;
  startedAt: string;
  expiresAt: string;
  submittedAt?: string;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';
  currentQuestionIndex?: number;
  flaggedQuestionIds?: string[];
  answers?: Array<{
    questionId: string;
    selectedOption?: number;
    textAnswer?: string;
    updatedAt?: string;
  }>;
}

export const AssessmentAttemptSchema = new Schema<IAssessmentAttemptDocument>({
  id: { type: String, required: true, unique: true, index: true },
  assessmentId: { type: String, required: true, index: true },
  courseId: { type: String, required: true, index: true },
  learnerId: { type: String, required: true, index: true },
  attemptNumber: { type: Number, required: true, default: 1 },
  startedAt: { type: String, required: true },
  expiresAt: { type: String, required: true },
  submittedAt: String,
  status: { type: String, enum: ['IN_PROGRESS', 'SUBMITTED', 'EXPIRED'], default: 'IN_PROGRESS', index: true },
  currentQuestionIndex: { type: Number, default: 0 },
  flaggedQuestionIds: [{ type: String }],
  answers: [{
    questionId: String,
    selectedOption: Number,
    textAnswer: String,
    updatedAt: String,
  }],
}, { timestamps: true });

AssessmentAttemptSchema.index({ assessmentId: 1, learnerId: 1, status: 1 });

export const AssessmentAttemptModel = mongoose.models.AssessmentAttempt ||
  mongoose.model<IAssessmentAttemptDocument>('AssessmentAttempt', AssessmentAttemptSchema);

// ============================================================================
// 22. USER MONTHLY AI TOKEN QUOTA USAGE (Phase 8 — Decoupled per userId + monthKey)
// ============================================================================
export interface IAiTokenUsageDocument extends Document {
  userId?: string;
  tenantId?: string | null;
  monthKey: string;
  tokensUsed: number;
  requestCount: number;
  lastUpdatedAt: string;
}

export const AiTokenUsageSchema = new Schema<IAiTokenUsageDocument>({
  userId: { type: String, required: false, index: true },
  tenantId: { type: String, required: false, default: null, index: true },
  monthKey: { type: String, required: true, index: true },
  tokensUsed: { type: Number, required: true, default: 0, min: 0 },
  requestCount: { type: Number, required: true, default: 0, min: 0 },
  lastUpdatedAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

AiTokenUsageSchema.index(
  { userId: 1, monthKey: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: 'string' } } }
);

export const AiTokenUsageModel = mongoose.models.AiTokenUsage ||
  mongoose.model<IAiTokenUsageDocument>('AiTokenUsage', AiTokenUsageSchema);

// ============================================================================
// 23. INSTRUCTOR APPLICATION SCHEMA (Phase 2 — Marketplace Instructor Onboarding)
// ============================================================================
export interface IInstructorApplicationDocument extends Document {
  id: string;
  userId: string;
  applicantEmail: string;
  applicantName: string;
  phoneNumber?: string;
  degreeLevel?: 'HIGH_SCHOOL' | 'DIPLOMA_TVET' | 'BACHELORS' | 'MASTERS' | 'DOCTORATE' | 'PROFESSIONAL_CERT' | 'INDUSTRY_EXPERT';
  fieldOfStudy?: string;
  institutionOrCompany?: string;
  yearsOfExperience?: number;
  teachingLanguages?: string[];
  headline: string;
  bio: string;
  expertiseCategories: string[];
  portfolioUrl?: string;
  linkedinOrAcademicUrl?: string;
  sampleLessonUrl?: string;
  motivation?: string;
  agreesToGuidelines?: boolean;
  verificationAssetIds: string[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedBy?: string;
  reviewedByName?: string;
  remarks?: string;
  createdAt: string;
  reviewedAt?: string;
}

export const InstructorApplicationSchema = new Schema<IInstructorApplicationDocument>({
  id: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true },
  applicantEmail: { type: String, required: true, lowercase: true, trim: true },
  applicantName: { type: String, required: true, trim: true },
  phoneNumber: { type: String, trim: true },
  degreeLevel: {
    type: String,
    enum: ['HIGH_SCHOOL', 'DIPLOMA_TVET', 'BACHELORS', 'MASTERS', 'DOCTORATE', 'PROFESSIONAL_CERT', 'INDUSTRY_EXPERT'],
  },
  fieldOfStudy: { type: String, trim: true },
  institutionOrCompany: { type: String, trim: true },
  yearsOfExperience: { type: Number, min: 0, max: 60 },
  teachingLanguages: { type: [String], default: [] },
  headline: { type: String, required: true, trim: true },
  bio: { type: String, required: true, trim: true },
  expertiseCategories: { type: [String], default: [] },
  portfolioUrl: { type: String, trim: true },
  linkedinOrAcademicUrl: { type: String, trim: true },
  sampleLessonUrl: { type: String, trim: true },
  motivation: { type: String, trim: true },
  agreesToGuidelines: { type: Boolean, default: false },
  verificationAssetIds: { type: [String], default: [] },
  status: {
    type: String,
    required: true,
    enum: ['PENDING', 'APPROVED', 'REJECTED'],
    default: 'PENDING',
    index: true,
  },
  reviewedBy: String,
  reviewedByName: String,
  remarks: String,
  createdAt: { type: String, default: () => new Date().toISOString(), index: true },
  reviewedAt: String,
}, { timestamps: true });

InstructorApplicationSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: 'PENDING' } }
);
InstructorApplicationSchema.index({ status: 1, createdAt: -1 });

export const InstructorApplicationModel = mongoose.models.InstructorApplication ||
  mongoose.model<IInstructorApplicationDocument>('InstructorApplication', InstructorApplicationSchema);

// ============================================================================
// 24. MARKETPLACE CATEGORY SCHEMA (Phase 3 — Course Taxonomy Foundation)
// ============================================================================
export interface ICategoryDocument extends Document {
  id: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt?: Date;
}

export const CategorySchema = new Schema<ICategoryDocument>({
  id: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    index: true,
  },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  icon: { type: String, trim: true, maxlength: 64, default: 'BookOpen' },
  displayOrder: {
    type: Number,
    required: true,
    default: 0,
    min: 0,
    validate: {
      validator: (value: number) => Number.isInteger(value) && value >= 0,
      message: 'displayOrder must be a non-negative integer.',
    },
  },
  isActive: { type: Boolean, required: true, default: true, index: true },
  createdAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

CategorySchema.index({ isActive: 1, displayOrder: 1, name: 1 });

export const CategoryModel = mongoose.models.Category ||
  mongoose.model<ICategoryDocument>('Category', CategorySchema);

// ============================================================================
// 25. COMMERCE, BALANCED DOUBLE-ENTRY JOURNAL & PAYOUT SCHEMAS (Phase 7)
// ============================================================================

export interface IOrderDocument extends Document {
  id: string;
  orderNumber: string;
  learnerId: string;
  currency: string;
  currencyMinorUnit: number;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalAmountMinor: number;
  status: 'PENDING' | 'PAID' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'DISPUTED' | 'EXPIRED' | 'FAILED';
  paymentProvider: 'STRIPE' | 'LOCAL_PSP_UNIMPLEMENTED';
  checkoutSessionId?: string;
  paymentIntentId?: string;
  paidAt?: string;
  createdAt: string;
}

export const OrderSchema = new Schema<IOrderDocument>({
  id: { type: String, required: true, unique: true, index: true },
  orderNumber: { type: String, required: true, unique: true, index: true },
  learnerId: { type: String, required: true, index: true },
  currency: { type: String, required: true, uppercase: true, trim: true, default: 'USD' },
  currencyMinorUnit: { type: Number, required: true, min: 0, max: 4, default: 2 },
  subtotalMinor: { type: Number, required: true, min: 0 },
  discountMinor: { type: Number, required: true, min: 0, default: 0 },
  taxMinor: { type: Number, required: true, min: 0, default: 0 },
  totalAmountMinor: { type: Number, required: true, min: 0 },
  status: {
    type: String,
    enum: ['PENDING', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED', 'DISPUTED', 'EXPIRED', 'FAILED'],
    default: 'PENDING',
    index: true,
  },
  paymentProvider: {
    type: String,
    enum: ['STRIPE', 'LOCAL_PSP_UNIMPLEMENTED'],
    default: 'STRIPE',
  },
  checkoutSessionId: { type: String, unique: true, sparse: true },
  paymentIntentId: { type: String, index: true },
  paidAt: String,
  createdAt: { type: String, default: () => new Date().toISOString(), index: true },
}, { timestamps: true });

OrderSchema.index({ learnerId: 1, createdAt: -1 });

export interface IOrderItemDocument extends Document {
  id: string;
  orderId: string;
  courseId: string;
  instructorId: string;
  courseTitleSnapshot: string;
  currency: string;
  unitAmountMinor: number;
  platformFeePctBps: number;
  platformFeeMinor: number;
  instructorNetMinor: number;
  clearanceReleaseAt?: string;
  clearedAt?: string;
  status: 'ACTIVE' | 'REFUNDED' | 'DISPUTED';
}

export const OrderItemSchema = new Schema<IOrderItemDocument>({
  id: { type: String, required: true, unique: true, index: true },
  orderId: { type: String, required: true, index: true },
  courseId: { type: String, required: true, index: true },
  instructorId: { type: String, required: true, index: true },
  courseTitleSnapshot: { type: String, required: true },
  currency: { type: String, required: true, uppercase: true, trim: true, default: 'USD' },
  unitAmountMinor: { type: Number, required: true, min: 0 },
  platformFeePctBps: { type: Number, required: true, min: 0, max: 10000 },
  platformFeeMinor: { type: Number, required: true, min: 0 },
  instructorNetMinor: { type: Number, required: true, min: 0 },
  clearanceReleaseAt: { type: String, index: true },
  clearedAt: { type: String, index: true },
  status: {
    type: String,
    enum: ['ACTIVE', 'REFUNDED', 'DISPUTED'],
    default: 'ACTIVE',
    index: true,
  },
}, { timestamps: true });

OrderItemSchema.index({ orderId: 1, courseId: 1 }, { unique: true });

export interface ITransactionDocument extends Document {
  id: string;
  orderId?: string;
  refundId?: string;
  payoutId?: string;
  provider: 'STRIPE' | 'MANUAL_TREASURY';
  providerEventId?: string;
  providerObjectId?: string;
  type: 'CHARGE' | 'REFUND' | 'CHARGEBACK' | 'PAYOUT';
  amountMinor: number;
  currency: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
  occurredAt: string;
}

export const TransactionSchema = new Schema<ITransactionDocument>({
  id: { type: String, required: true, unique: true, index: true },
  orderId: { type: String, index: true },
  refundId: { type: String, index: true },
  payoutId: { type: String, index: true },
  provider: { type: String, enum: ['STRIPE', 'MANUAL_TREASURY'], required: true },
  providerEventId: { type: String, unique: true, sparse: true },
  providerObjectId: { type: String, index: true },
  type: { type: String, enum: ['CHARGE', 'REFUND', 'CHARGEBACK', 'PAYOUT'], required: true, index: true },
  amountMinor: { type: Number, required: true, min: 1 },
  currency: { type: String, required: true, uppercase: true, trim: true },
  status: { type: String, enum: ['PENDING', 'SUCCEEDED', 'FAILED'], default: 'PENDING', index: true },
  occurredAt: { type: String, default: () => new Date().toISOString(), index: true },
}, { timestamps: true });

export interface IJournalTransactionDocument extends Document {
  id: string;
  journalNumber: string;
  transactionType:
    | 'SALE'
    | 'CLEARANCE_RELEASE'
    | 'REFUND'
    | 'CHARGEBACK_HOLD'
    | 'CHARGEBACK_RELEASE'
    | 'CHARGEBACK_LOSS'
    | 'PAYOUT_APPROVAL'
    | 'PAYOUT_SETTLED'
    | 'PAYOUT_REVERSAL';
  referenceType: 'ORDER' | 'ORDER_ITEM' | 'REFUND' | 'DISPUTE' | 'PAYOUT' | 'SYSTEM';
  referenceId: string;
  currency: string;
  idempotencyKey: string;
  postedAt: string;
  createdBy: string;
}

export const JournalTransactionSchema = new Schema<IJournalTransactionDocument>({
  id: { type: String, required: true, unique: true, index: true },
  journalNumber: { type: String, required: true, unique: true, index: true },
  transactionType: {
    type: String,
    enum: [
      'SALE',
      'CLEARANCE_RELEASE',
      'REFUND',
      'CHARGEBACK_HOLD',
      'CHARGEBACK_RELEASE',
      'CHARGEBACK_LOSS',
      'PAYOUT_APPROVAL',
      'PAYOUT_SETTLED',
      'PAYOUT_REVERSAL',
    ],
    required: true,
    index: true,
  },
  referenceType: {
    type: String,
    enum: ['ORDER', 'ORDER_ITEM', 'REFUND', 'DISPUTE', 'PAYOUT', 'SYSTEM'],
    required: true,
  },
  referenceId: { type: String, required: true, index: true },
  currency: { type: String, required: true, uppercase: true, trim: true },
  idempotencyKey: { type: String, required: true, unique: true, index: true },
  postedAt: { type: String, default: () => new Date().toISOString(), index: true },
  createdBy: { type: String, required: true },
}, { timestamps: true });

export interface ILedgerEntryDocument extends Document {
  id: string;
  journalTransactionId: string;
  accountCode:
    | 'ASSET:GATEWAY_CLEARING'
    | 'ASSET:PLATFORM_TREASURY'
    | 'LIABILITY:INSTRUCTOR_PENDING'
    | 'LIABILITY:INSTRUCTOR_AVAILABLE'
    | 'LIABILITY:INSTRUCTOR_DISPUTE_RESERVE'
    | 'LIABILITY:PAYOUT_IN_FLIGHT'
    | 'REVENUE:PLATFORM_COMMISSION'
    | 'CONTRA_REVENUE:REFUNDS'
    | 'EXPENSE:CHARGEBACK_LOSS';
  instructorId?: string | null;
  direction: 'DEBIT' | 'CREDIT';
  amountMinor: number;
  currency: string;
  createdAt: string;
}

export const LedgerEntrySchema = new Schema<ILedgerEntryDocument>({
  id: { type: String, required: true, unique: true, index: true },
  journalTransactionId: { type: String, required: true, index: true },
  accountCode: {
    type: String,
    enum: [
      'ASSET:GATEWAY_CLEARING',
      'ASSET:PLATFORM_TREASURY',
      'LIABILITY:INSTRUCTOR_PENDING',
      'LIABILITY:INSTRUCTOR_AVAILABLE',
      'LIABILITY:INSTRUCTOR_DISPUTE_RESERVE',
      'LIABILITY:PAYOUT_IN_FLIGHT',
      'REVENUE:PLATFORM_COMMISSION',
      'CONTRA_REVENUE:REFUNDS',
      'EXPENSE:CHARGEBACK_LOSS',
    ],
    required: true,
    index: true,
  },
  instructorId: { type: String, default: null, index: true },
  direction: { type: String, enum: ['DEBIT', 'CREDIT'], required: true },
  amountMinor: {
    type: Number,
    required: true,
    validate: {
      validator: (val: number) => Number.isSafeInteger(val) && val > 0,
      message: 'LedgerEntry amountMinor must be a strictly positive integer.',
    },
  },
  currency: { type: String, required: true, uppercase: true, trim: true },
  createdAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

LedgerEntrySchema.index({ instructorId: 1, currency: 1, createdAt: -1 });

export interface IRefundDocument extends Document {
  id: string;
  orderId: string;
  orderItemId: string;
  learnerId: string;
  courseId: string;
  instructorId: string;
  currency: string;
  amountMinor: number;
  platformFeeReversedMinor: number;
  instructorNetReversedMinor: number;
  reason: string;
  status: 'REQUESTED' | 'APPROVED' | 'PROCESSING' | 'SUCCEEDED' | 'REJECTED' | 'FAILED';
  providerRefundId?: string;
  requestedBy: string;
  reviewedBy?: string;
  remarks?: string;
  requestedAt: string;
  processedAt?: string;
}

export const RefundSchema = new Schema<IRefundDocument>({
  id: { type: String, required: true, unique: true, index: true },
  orderId: { type: String, required: true, index: true },
  orderItemId: { type: String, required: true, index: true },
  learnerId: { type: String, required: true, index: true },
  courseId: { type: String, required: true, index: true },
  instructorId: { type: String, required: true, index: true },
  currency: { type: String, required: true, uppercase: true, trim: true },
  amountMinor: { type: Number, required: true, min: 1 },
  platformFeeReversedMinor: { type: Number, required: true, min: 0 },
  instructorNetReversedMinor: { type: Number, required: true, min: 0 },
  reason: { type: String, required: true, trim: true },
  status: {
    type: String,
    enum: ['REQUESTED', 'APPROVED', 'PROCESSING', 'SUCCEEDED', 'REJECTED', 'FAILED'],
    default: 'REQUESTED',
    index: true,
  },
  providerRefundId: String,
  requestedBy: { type: String, required: true },
  reviewedBy: String,
  remarks: String,
  requestedAt: { type: String, default: () => new Date().toISOString() },
  processedAt: String,
}, { timestamps: true });

export interface IInstructorBalanceDocument extends Document {
  id: string;
  instructorId: string;
  currency: string;
  currencyMinorUnit: number;
  pendingClearanceMinor: number;
  availableMinor: number;
  reservedDisputeMinor: number;
  payoutInFlightMinor: number;
  deficitMinor: number;
  lifetimeGrossMinor: number;
  lifetimeFeesMinor: number;
  lifetimeNetMinor: number;
  lifetimePaidOutMinor: number;
  lastJournalTransactionId?: string;
}

export const InstructorBalanceSchema = new Schema<IInstructorBalanceDocument>({
  id: { type: String, required: true, unique: true, index: true },
  instructorId: { type: String, required: true, index: true },
  currency: { type: String, required: true, uppercase: true, trim: true },
  currencyMinorUnit: { type: Number, required: true, min: 0, max: 4, default: 2 },
  pendingClearanceMinor: { type: Number, required: true, default: 0 },
  availableMinor: { type: Number, required: true, default: 0 },
  reservedDisputeMinor: { type: Number, required: true, default: 0 },
  payoutInFlightMinor: { type: Number, required: true, default: 0 },
  deficitMinor: { type: Number, required: true, default: 0 },
  lifetimeGrossMinor: { type: Number, required: true, default: 0 },
  lifetimeFeesMinor: { type: Number, required: true, default: 0 },
  lifetimeNetMinor: { type: Number, required: true, default: 0 },
  lifetimePaidOutMinor: { type: Number, required: true, default: 0 },
  lastJournalTransactionId: String,
}, { timestamps: true });

InstructorBalanceSchema.index({ instructorId: 1, currency: 1 }, { unique: true });

export interface IPayoutDocument extends Document {
  id: string;
  instructorId: string;
  currency: string;
  amountMinor: number;
  method: 'BANK_TRANSFER_MANUAL' | 'STRIPE_CONNECT';
  status: 'REQUESTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'PROCESSING' | 'PAID' | 'FAILED' | 'CANCELLED';
  destinationMasked: string;
  countryCode?: string;
  requestedBy: string;
  approvedBy?: string;
  rejectedBy?: string;
  settledBy?: string;
  providerTransferId?: string;
  settlementReference?: string;
  remarks?: string;
  requestedAt: string;
  approvedAt?: string;
  settledAt?: string;
}

export const PayoutSchema = new Schema<IPayoutDocument>({
  id: { type: String, required: true, unique: true, index: true },
  instructorId: { type: String, required: true, index: true },
  currency: { type: String, required: true, uppercase: true, trim: true },
  amountMinor: { type: Number, required: true, min: 1 },
  method: { type: String, enum: ['BANK_TRANSFER_MANUAL', 'STRIPE_CONNECT'], required: true },
  status: {
    type: String,
    enum: ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED'],
    default: 'REQUESTED',
    index: true,
  },
  destinationMasked: { type: String, required: true },
  countryCode: String,
  requestedBy: { type: String, required: true },
  approvedBy: String,
  rejectedBy: String,
  settledBy: String,
  providerTransferId: String,
  settlementReference: String,
  remarks: String,
  requestedAt: { type: String, default: () => new Date().toISOString(), index: true },
  approvedAt: String,
  settledAt: String,
}, { timestamps: true });

export interface IInstructorPayoutProfileDocument extends Document {
  id: string;
  instructorId: string;
  countryCode: string;
  payoutMethod: 'BANK_TRANSFER_MANUAL' | 'STRIPE_CONNECT';
  kycStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
  kycDocumentAssetIds: string[];
  destinationMasked: string;
  encryptedDestination: string;
  encKeyVersion: number;
  updatedAt: string;
}

export const InstructorPayoutProfileSchema = new Schema<IInstructorPayoutProfileDocument>({
  id: { type: String, required: true, unique: true, index: true },
  instructorId: { type: String, required: true, unique: true, index: true },
  countryCode: { type: String, required: true, uppercase: true, trim: true },
  payoutMethod: { type: String, enum: ['BANK_TRANSFER_MANUAL', 'STRIPE_CONNECT'], default: 'BANK_TRANSFER_MANUAL' },
  kycStatus: {
    type: String,
    enum: ['UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED'],
    default: 'UNVERIFIED',
    index: true,
  },
  kycDocumentAssetIds: { type: [String], default: [] },
  destinationMasked: { type: String, required: true },
  encryptedDestination: { type: String, required: true },
  encKeyVersion: { type: Number, required: true, min: 1 },
  updatedAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

export const OrderModel = mongoose.models.Order || mongoose.model<IOrderDocument>('Order', OrderSchema);
export const OrderItemModel = mongoose.models.OrderItem || mongoose.model<IOrderItemDocument>('OrderItem', OrderItemSchema);
export const TransactionModel = mongoose.models.Transaction || mongoose.model<ITransactionDocument>('Transaction', TransactionSchema);
export const JournalTransactionModel = mongoose.models.JournalTransaction || mongoose.model<IJournalTransactionDocument>('JournalTransaction', JournalTransactionSchema);
export const LedgerEntryModel = mongoose.models.LedgerEntry || mongoose.model<ILedgerEntryDocument>('LedgerEntry', LedgerEntrySchema);
export const RefundModel = mongoose.models.Refund || mongoose.model<IRefundDocument>('Refund', RefundSchema);
export const InstructorBalanceModel = mongoose.models.InstructorBalance || mongoose.model<IInstructorBalanceDocument>('InstructorBalance', InstructorBalanceSchema);
export const PayoutModel = mongoose.models.Payout || mongoose.model<IPayoutDocument>('Payout', PayoutSchema);
export const InstructorPayoutProfileModel = mongoose.models.InstructorPayoutProfile || mongoose.model<IInstructorPayoutProfileDocument>('InstructorPayoutProfile', InstructorPayoutProfileSchema);

// ============================================================================
// PHASE 11: MIGRATION RUN & QUARANTINE EXCEPTION MODELS
// ============================================================================

export interface IMigrationRunDocument extends Document {
  id: string;
  mode: 'dry-run' | 'apply' | 'verify';
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  startedAt: string;
  completedAt?: string;
  summary: Record<string, unknown>;
  exceptionCount: number;
  criticalExceptionCount: number;
  archiveCollections?: string[];
  errorMessage?: string;
}

export const MigrationRunSchema = new Schema<IMigrationRunDocument>({
  id: { type: String, required: true, unique: true, index: true },
  mode: { type: String, enum: ['dry-run', 'apply', 'verify'], required: true, index: true },
  status: { type: String, enum: ['RUNNING', 'COMPLETED', 'FAILED'], default: 'RUNNING', index: true },
  startedAt: { type: String, default: () => new Date().toISOString(), index: true },
  completedAt: String,
  summary: { type: Schema.Types.Mixed, default: {} },
  exceptionCount: { type: Number, default: 0 },
  criticalExceptionCount: { type: Number, default: 0 },
  archiveCollections: { type: [String], default: [] },
  errorMessage: String,
}, { timestamps: true });

export interface IMigrationExceptionDocument extends Document {
  id: string;
  runId: string;
  exceptionCode:
    | 'MISSING_HISTORICAL_TENANT'
    | 'MISSING_CERT_ASSET'
    | 'ORPHANED_COURSE'
    | 'SLUG_DEDUPLICATED'
    | 'INCOMPLETE_INSTRUCTOR_PROFILE'
    | 'UNVERIFIED_HISTORICAL_PAYMENT'
    | 'UNMAPPABLE_TENANT_AI_QUOTA';
  collectionName: string;
  recordId: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  details: string;
  quarantined: boolean;
  resolutionStatus: 'OPEN' | 'RESOLVED';
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export const MigrationExceptionSchema = new Schema<IMigrationExceptionDocument>({
  id: { type: String, required: true, unique: true, index: true },
  runId: { type: String, required: true, index: true },
  exceptionCode: {
    type: String,
    enum: [
      'MISSING_HISTORICAL_TENANT',
      'MISSING_CERT_ASSET',
      'ORPHANED_COURSE',
      'SLUG_DEDUPLICATED',
      'INCOMPLETE_INSTRUCTOR_PROFILE',
      'UNVERIFIED_HISTORICAL_PAYMENT',
      'UNMAPPABLE_TENANT_AI_QUOTA',
    ],
    required: true,
    index: true,
  },
  collectionName: { type: String, required: true, index: true },
  recordId: { type: String, required: true, index: true },
  severity: { type: String, enum: ['INFO', 'WARNING', 'CRITICAL'], default: 'WARNING', index: true },
  details: { type: String, required: true },
  quarantined: { type: Boolean, default: false, index: true },
  resolutionStatus: { type: String, enum: ['OPEN', 'RESOLVED'], default: 'OPEN', index: true },
  resolvedBy: String,
  resolvedAt: String,
  createdAt: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true });

MigrationExceptionSchema.index({ runId: 1, exceptionCode: 1 });
MigrationExceptionSchema.index({ collectionName: 1, recordId: 1, exceptionCode: 1 }, { unique: true });

export const MigrationRunModel =
  mongoose.models.MigrationRun || mongoose.model<IMigrationRunDocument>('MigrationRun', MigrationRunSchema);
export const MigrationExceptionModel =
  mongoose.models.MigrationException || mongoose.model<IMigrationExceptionDocument>('MigrationException', MigrationExceptionSchema);





