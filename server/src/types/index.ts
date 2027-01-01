export type GlobalRole = 'PLATFORM_SUPERADMIN' | 'STANDARD_USER';

export type TenantRole = 'INSTITUTION_ADMIN' | 'INSTRUCTOR' | 'STUDENT' | 'TEACHING_ASSISTANT';

export type UserRole =
  | 'ADMIN'
  | 'INSTRUCTOR'
  | 'LEARNER'
  | 'PLATFORM_ADMIN'
  | 'INSTITUTION_ADMIN'
  | 'STUDENT'
  | 'INDEPENDENT_LEARNER';

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DISABLED';

export type InstructorApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export const MARKETPLACE_COURSE_VISIBILITIES = ['PUBLIC', 'UNLISTED'] as const;
export const ALL_COURSE_VISIBILITIES = ['PUBLIC', 'UNLISTED', 'INSTITUTION_RESTRICTED'] as const;
export type MarketplaceCourseVisibility = (typeof MARKETPLACE_COURSE_VISIBILITIES)[number];
export type CourseVisibility = (typeof ALL_COURSE_VISIBILITIES)[number];

export const MARKETPLACE_COURSE_APPROVAL_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'PUBLISHED',
  'UNPUBLISHED',
  'SUSPENDED',
  'ARCHIVED',
] as const;
export const ALL_COURSE_APPROVAL_STATUSES = [
  ...MARKETPLACE_COURSE_APPROVAL_STATUSES,
  'UNDER_PRINCIPAL_REVIEW',
] as const;
export type MarketplaceCourseApprovalStatus = (typeof MARKETPLACE_COURSE_APPROVAL_STATUSES)[number];
export type CourseApprovalStatus = (typeof ALL_COURSE_APPROVAL_STATUSES)[number];

const SUPPORTED_ISO4217_CURRENCIES: Set<string> = (() => {
  try {
    return new Set(Intl.supportedValuesOf('currency'));
  } catch {
    return new Set(['USD', 'EUR', 'GBP', 'ETB', 'JPY', 'KES', 'CAD', 'AUD', 'CHF', 'INR', 'KWD', 'BHD']);
  }
})();

export function isValidIso4217Currency(code: string): boolean {
  if (typeof code !== 'string') return false;
  if (!/^[A-Z]{3}$/.test(code)) return false;
  return SUPPORTED_ISO4217_CURRENCIES.has(code);
}

export function getCurrencyMinorUnit(currency: string): number {
  if (!isValidIso4217Currency(currency)) {
    throw new Error(`Invalid or unsupported uppercase ISO 4217 currency code: ${String(currency)}`);
  }
  const resolved = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).resolvedOptions();
  return resolved.maximumFractionDigits ?? 2;
}

export function minorUnitsToMajorPrice(priceMinor: number, currencyMinorUnit: number): number {
  if (!Number.isInteger(priceMinor) || priceMinor < 0) {
    throw new Error('priceMinor must be a non-negative integer.');
  }
  if (!Number.isInteger(currencyMinorUnit) || currencyMinorUnit < 0 || currencyMinorUnit > 4) {
    throw new Error('currencyMinorUnit must be an integer between 0 and 4.');
  }
  const factor = 10 ** currencyMinorUnit;
  return Number((priceMinor / factor).toFixed(currencyMinorUnit));
}

export function resolveCoursePricing(input: {
  priceMinor?: number;
  price?: number;
  currency?: string;
  currencyMinorUnit?: number;
}): {
  priceMinor: number;
  currency: string;
  currencyMinorUnit: number;
  price: number;
} {
  const currency = input.currency === undefined ? 'USD' : input.currency;
  if (!isValidIso4217Currency(currency)) {
    throw new Error(`Invalid or unsupported uppercase ISO 4217 currency code: ${String(currency)}`);
  }

  const expectedMinorUnit = getCurrencyMinorUnit(currency);
  if (input.currencyMinorUnit !== undefined) {
    if (!Number.isInteger(input.currencyMinorUnit) || input.currencyMinorUnit !== expectedMinorUnit) {
      throw new Error(
        `currencyMinorUnit (${input.currencyMinorUnit}) does not match ISO 4217 precision (${expectedMinorUnit}) for ${currency}.`
      );
    }
  }

  const factor = 10 ** expectedMinorUnit;

  if (input.priceMinor !== undefined) {
    if (!Number.isInteger(input.priceMinor) || input.priceMinor < 0) {
      throw new Error('priceMinor must be a non-negative integer.');
    }
    const derivedPrice = minorUnitsToMajorPrice(input.priceMinor, expectedMinorUnit);
    if (input.price !== undefined) {
      if (!Number.isFinite(input.price) || input.price < 0) {
        throw new Error('price must be a finite non-negative number.');
      }
      const scaledPrice = input.price * factor;
      if (Math.abs(scaledPrice - Math.round(scaledPrice)) > 1e-6) {
        throw new Error(`price exceeds ${expectedMinorUnit} decimal precision for currency ${currency}.`);
      }
      if (Math.round(scaledPrice) !== input.priceMinor) {
        throw new Error(`Conflicting price (${input.price}) and priceMinor (${input.priceMinor}) for currency ${currency}.`);
      }
    }
    return {
      priceMinor: input.priceMinor,
      currency,
      currencyMinorUnit: expectedMinorUnit,
      price: derivedPrice,
    };
  }

  if (input.price !== undefined) {
    if (!Number.isFinite(input.price) || input.price < 0) {
      throw new Error('price must be a finite non-negative number.');
    }
    const scaled = input.price * factor;
    if (Math.abs(scaled - Math.round(scaled)) > 1e-6) {
      throw new Error(`Transitional price (${input.price}) cannot be represented cleanly without rounding at ${expectedMinorUnit} decimal places for ${currency}.`);
    }
    const priceMinor = Math.round(scaled);
    return {
      priceMinor,
      currency,
      currencyMinorUnit: expectedMinorUnit,
      price: minorUnitsToMajorPrice(priceMinor, expectedMinorUnit),
    };
  }

  return {
    priceMinor: 0,
    currency,
    currencyMinorUnit: expectedMinorUnit,
    price: 0,
  };
}

export function normalizeLegacyCoursePricing(course: {
  priceMinor?: number | null;
  price?: number | null;
  currency?: string | null;
  currencyMinorUnit?: number | null;
}): {
  priceMinor: number | null;
  currency: string;
  currencyMinorUnit: number;
  transitionalPrice: number;
  isLegacyFallback: boolean;
  precisionAmbiguity: boolean;
  ambiguityReason?: string;
} {
  const hasExplicitCurrency = typeof course.currency === 'string' && isValidIso4217Currency(course.currency);
  const currency = hasExplicitCurrency ? (course.currency as string) : 'USD';
  const expectedMinorUnit = getCurrencyMinorUnit(currency);

  if (
    course.currencyMinorUnit !== undefined &&
    course.currencyMinorUnit !== null &&
    course.currencyMinorUnit !== expectedMinorUnit
  ) {
    return {
      priceMinor: null,
      currency,
      currencyMinorUnit: expectedMinorUnit,
      transitionalPrice: typeof course.price === 'number' && Number.isFinite(course.price) ? course.price : 0,
      isLegacyFallback: !hasExplicitCurrency,
      precisionAmbiguity: true,
      ambiguityReason: `Stored currencyMinorUnit (${course.currencyMinorUnit}) conflicts with ISO 4217 precision (${expectedMinorUnit}) for ${currency}.`,
    };
  }

  if (typeof course.priceMinor === 'number' && Number.isInteger(course.priceMinor) && course.priceMinor >= 0) {
    return {
      priceMinor: course.priceMinor,
      currency,
      currencyMinorUnit: expectedMinorUnit,
      transitionalPrice: minorUnitsToMajorPrice(course.priceMinor, expectedMinorUnit),
      isLegacyFallback: !hasExplicitCurrency,
      precisionAmbiguity: false,
    };
  }

  const rawPrice = typeof course.price === 'number' && Number.isFinite(course.price) && course.price >= 0 ? course.price : 0;
  const factor = 10 ** expectedMinorUnit;
  const scaled = rawPrice * factor;
  if (Math.abs(scaled - Math.round(scaled)) > 1e-6) {
    return {
      priceMinor: null,
      currency,
      currencyMinorUnit: expectedMinorUnit,
      transitionalPrice: rawPrice,
      isLegacyFallback: true,
      precisionAmbiguity: true,
      ambiguityReason: `Legacy price (${rawPrice}) exceeds ${expectedMinorUnit} decimal places for ${currency} and was not silently rounded.`,
    };
  }

  return {
    priceMinor: Math.round(scaled),
    currency,
    currencyMinorUnit: expectedMinorUnit,
    transitionalPrice: minorUnitsToMajorPrice(Math.round(scaled), expectedMinorUnit),
    isLegacyFallback: true,
    precisionAmbiguity: false,
  };
}

export interface ICategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  displayOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string | Date;
}

export type InstructorDegreeLevel =
  | 'HIGH_SCHOOL'
  | 'DIPLOMA_TVET'
  | 'BACHELORS'
  | 'MASTERS'
  | 'DOCTORATE'
  | 'PROFESSIONAL_CERT'
  | 'INDUSTRY_EXPERT';

export interface IInstructorProfile {
  headline?: string;
  bio?: string;
  expertiseCategories?: string[];
  portfolioUrl?: string;
  linkedinOrAcademicUrl?: string;
  sampleLessonUrl?: string;
  degreeLevel?: InstructorDegreeLevel;
  fieldOfStudy?: string;
  institutionOrCompany?: string;
  yearsOfExperience?: number;
  teachingLanguages?: string[];
  kycVerified?: boolean;
  approvedAt?: string;
}

export interface IInstructorApplication {
  id: string;
  userId: string;
  applicantEmail: string;
  applicantName: string;
  phoneNumber?: string;
  degreeLevel?: InstructorDegreeLevel;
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
  verificationAssetIds?: string[];
  status: InstructorApplicationStatus;
  reviewedBy?: string;
  reviewedByName?: string;
  remarks?: string;
  createdAt: string;
  reviewedAt?: string;
}

export type TenantType = 'UNIVERSITY' | 'COLLEGE' | 'HIGH_SCHOOL' | 'VOCATIONAL' | 'TRAINING_CENTER' | 'INDEPENDENT_PROVIDER';

export type TenantStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'SUSPENDED' | 'REJECTED';

export interface ITenant {
  id: string;
  name: string;
  slug: string;
  domains: string[];
  type: TenantType;
  status: TenantStatus;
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

export interface IUser {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  globalRole: GlobalRole;
  activeRole: UserRole;
  authorizedRoles?: UserRole[];
  accountStatus?: AccountStatus;
  instructorProfile?: IInstructorProfile;
  institutionId?: string | null;
  institutionalRole?: 'PRINCIPAL' | 'DEAN' | 'DEPARTMENT_HEAD' | 'REGISTRAR' | 'EXAMINER';
  institutionalTitle?: string;
  migratedFromRole?: string | null;
  migratedAt?: string | null;
  needsAdminReview?: boolean;
  tokenVersion?: number;
  security: {
    isEmailVerified: boolean;
    twoFactorEnabled: boolean;
  };
  createdAt: string;
}

export interface ICourse {
  id: string;
  tenantId?: string | null; // null for Independent Public Course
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
  visibility: CourseVisibility;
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
  approvalStatus?: CourseApprovalStatus;
  approvedBy?: string;
  approvalRemarks?: string;
  reviewedAt?: string;
  learningOutcomes: string[];
  modules: Array<{
    id: string;
    title: string;
    description?: string;
    learningObjectives?: string[];
    estimatedMinutes?: number;
    order: number;
    lessons: Array<{
      id: string;
      title: string;
      order: number;
      contentType: 'VIDEO' | 'DOCUMENT' | 'QUIZ';
      durationMinutes: number;
      contentUrl?: string;
      body?: string;
      isFreePreview?: boolean;
    }>;
  }>;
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
  updatedAt?: string | Date;
}

export type CatalogSortOption = 'popular' | 'rating' | 'price_asc' | 'price_desc' | 'newest';

export interface IEnrollment {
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

export type AssessmentWorkflowStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'REJECTED'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'ARCHIVED';

export interface IAssessmentStatusHistoryEntry {
  status: AssessmentWorkflowStatus;
  changedBy: string;
  changedByName: string;
  changedByRole: string;
  reason?: string;
  timestamp: string;
}

export interface IAssessment {
  id: string;
  courseId: string;
  tenantId?: string | null;
  moduleId?: string;
  chapterTitle?: string;
  status?: AssessmentWorkflowStatus;
  quizMode?: 'PRACTICE' | 'GRADED' | 'MANDATORY';
  maxAttempts?: number;
  releaseResultsImmediately?: boolean;
  totalMarks?: number;
  title: string;
  type: 'QUIZ' | 'ASSIGNMENT' | 'MIDTERM' | 'FINAL_EXAM';
  instructions: string;
  durationMinutes: number; // 0 = untimed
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
  statusHistory?: IAssessmentStatusHistoryEntry[];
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

export interface ISubmission {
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

export interface ILiveSession {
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

export interface ICertificateBrandingSnapshot {
  institutionName?: string;
  logoUrl?: string;
  sealImageUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  portalTagline?: string;
  signatoryName?: string;
  signatoryTitle?: string;
}

export interface ICertificateRevocationEntry {
  status: 'REVOKED';
  reason: string;
  revokedBy: string;
  revokedByName: string;
  revokedAt: string;
}

export interface ICertificate {
  id: string;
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
  brandingSnapshot?: ICertificateBrandingSnapshot;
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
  revocationHistory?: ICertificateRevocationEntry[];
  type?: 'COMPLETION' | 'ACHIEVEMENT';
  achievementTitle?: string | null;
}

export interface IAuditLog {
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

export interface IStudentIntervention {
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

export interface IInstitutionalAnnouncement {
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

// ============================================================================
// PHASE 7: COMMERCE, BALANCED JOURNAL LEDGER & PAYOUT INTERFACES
// ============================================================================

export type OrderStatus =
  | 'PENDING'
  | 'PAID'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'
  | 'DISPUTED'
  | 'EXPIRED'
  | 'FAILED';

export interface IOrder {
  id: string;
  orderNumber: string;
  learnerId: string;
  currency: string;
  currencyMinorUnit: number;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalAmountMinor: number;
  status: OrderStatus;
  paymentProvider: 'STRIPE' | 'LOCAL_PSP_UNIMPLEMENTED';
  checkoutSessionId?: string;
  paymentIntentId?: string;
  paidAt?: string;
  createdAt: string;
}

export interface IOrderItem {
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

export interface ITransaction {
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

export type LedgerAccountCode =
  | 'ASSET:GATEWAY_CLEARING'
  | 'ASSET:PLATFORM_TREASURY'
  | 'LIABILITY:INSTRUCTOR_PENDING'
  | 'LIABILITY:INSTRUCTOR_AVAILABLE'
  | 'LIABILITY:INSTRUCTOR_DISPUTE_RESERVE'
  | 'LIABILITY:PAYOUT_IN_FLIGHT'
  | 'REVENUE:PLATFORM_COMMISSION'
  | 'CONTRA_REVENUE:REFUNDS'
  | 'EXPENSE:CHARGEBACK_LOSS';

export type JournalTransactionType =
  | 'SALE'
  | 'CLEARANCE_RELEASE'
  | 'REFUND'
  | 'CHARGEBACK_HOLD'
  | 'CHARGEBACK_RELEASE'
  | 'CHARGEBACK_LOSS'
  | 'PAYOUT_APPROVAL'
  | 'PAYOUT_SETTLED'
  | 'PAYOUT_REVERSAL';

export interface IJournalTransaction {
  id: string;
  journalNumber: string;
  transactionType: JournalTransactionType;
  referenceType: 'ORDER' | 'ORDER_ITEM' | 'REFUND' | 'DISPUTE' | 'PAYOUT' | 'SYSTEM';
  referenceId: string;
  currency: string;
  idempotencyKey: string;
  postedAt: string;
  createdBy: string;
}

export interface ILedgerEntry {
  id: string;
  journalTransactionId: string;
  accountCode: LedgerAccountCode;
  instructorId?: string | null;
  direction: 'DEBIT' | 'CREDIT';
  amountMinor: number;
  currency: string;
  createdAt: string;
}

export type RefundStatus =
  | 'REQUESTED'
  | 'APPROVED'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'REJECTED'
  | 'FAILED';

export interface IRefund {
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
  status: RefundStatus;
  providerRefundId?: string;
  requestedBy: string;
  reviewedBy?: string;
  remarks?: string;
  requestedAt: string;
  processedAt?: string;
}

export interface IInstructorBalance {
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

export type PayoutStatus =
  | 'REQUESTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED';

export interface IPayout {
  id: string;
  instructorId: string;
  currency: string;
  amountMinor: number;
  method: 'BANK_TRANSFER_MANUAL' | 'STRIPE_CONNECT';
  status: PayoutStatus;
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

export interface IInstructorPayoutProfile {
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

// ============================================================================
// PHASE 11: MIGRATION RUN & QUARANTINE EXCEPTION INTERFACES
// ============================================================================

export type MigrationExceptionCode =
  | 'MISSING_HISTORICAL_TENANT'
  | 'MISSING_CERT_ASSET'
  | 'ORPHANED_COURSE'
  | 'SLUG_DEDUPLICATED'
  | 'INCOMPLETE_INSTRUCTOR_PROFILE'
  | 'UNVERIFIED_HISTORICAL_PAYMENT'
  | 'UNMAPPABLE_TENANT_AI_QUOTA';

export type MigrationExceptionSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface IMigrationException {
  id: string;
  runId: string;
  exceptionCode: MigrationExceptionCode;
  collectionName: string;
  recordId: string;
  severity: MigrationExceptionSeverity;
  details: string;
  quarantined: boolean;
  resolutionStatus: 'OPEN' | 'RESOLVED';
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface IMigrationRun {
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
