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

export interface IUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  activeRole: UserRole;
  authorizedRoles?: UserRole[];
  accountStatus?: AccountStatus;
  migratedFromRole?: string;
  instructorProfile?: IInstructorProfile;
  createdAt?: string;
  institutionId?: string | null;
  institutionalRole?: 'PRINCIPAL' | 'DEAN' | 'DEPARTMENT_HEAD' | 'REGISTRAR' | 'EXAMINER';
  institutionalTitle?: string;
}

export interface ISupportTicket {
  id: string;
  fullName: string;
  email: string;
  category: 'GENERAL' | 'TECHNICAL' | 'ACADEMIC' | 'BILLING' | 'ACCREDITATION';
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  createdAt: string;
}

export interface IAdminMarketplaceMetrics {
  totalUsers: number;
  totalLearners: number;
  totalInstructors: number;
  totalCourses: number;
  publishedCourses: number;
  pendingCourseReviews: number;
  pendingInstructorApps: number;
  openSupportTickets: number;
  openRefunds: number;
  pendingPayouts: number;
  totalEnrollments: number;
  activeLearners: number;
}

export interface ITenant {
  id: string;
  name: string;
  slug: string;
  domains: string[];
  type: string;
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
  settings?: {
    allowIndependentEnrollment?: boolean;
    requireEnrollmentApproval?: boolean;
    maxStorageQuotaGb?: number;
    enabledFeatures?: string[];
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

export interface ILesson {
  id: string;
  title: string;
  order: number;
  contentType: 'VIDEO' | 'DOCUMENT' | 'QUIZ';
  durationMinutes: number;
  contentUrl?: string;
  body?: string;
  isFreePreview?: boolean;
}

export interface IModule {
  id: string;
  title: string;
  description?: string;
  learningObjectives?: string[];
  estimatedMinutes?: number;
  order: number;
  lessons: ILesson[];
}

export type MarketplaceCourseVisibility = 'PUBLIC' | 'UNLISTED';
export type CourseVisibility = MarketplaceCourseVisibility | 'INSTITUTION_RESTRICTED';

export type MarketplaceCourseApprovalStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'PUBLISHED'
  | 'UNPUBLISHED'
  | 'SUSPENDED'
  | 'ARCHIVED';
export type CourseApprovalStatus =
  | MarketplaceCourseApprovalStatus
  | 'UNDER_PRINCIPAL_REVIEW';

export interface ICategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  displayOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ICourse {
  id: string;
  tenantId?: string | null;
  institutionName?: string;
  title: string;
  slug: string;
  tagline: string;
  subtitle?: string;
  description: string;
  category: string;
  categorySlug?: string;
  level: string;
  language?: string;
  durationHours: number;
  instructorId: string;
  instructorName: string;
  thumbnailUrl: string;
  visibility: CourseVisibility;
  price: number;
  priceMinor?: number;
  currency?: string;
  currencyMinorUnit?: number;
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
  modules: IModule[];
  completionCriteria?: {
    minimumPassingGradePct: number;
    requiredQuizId?: string;
    issueCertificate?: boolean;
    requireAllLessons?: boolean;
    requireMandatoryQuizzes?: boolean;
    requireAssignments?: boolean;
    requireFinalExam?: boolean;
  };
  createdAt: string;
}

export type CatalogSortOption = 'popular' | 'rating' | 'price_asc' | 'price_desc' | 'newest';

export interface ICatalogFacets {
  categories: Record<string, number>;
  levels: Record<string, number>;
  priceRanges: Record<string, number>;
}

export interface ICatalogPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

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
  course?: ICourse;
}

export interface IQuestion {
  id: string;
  type: 'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'ESSAY';
  prompt: string;
  options?: string[];
  correctAnswerIndex?: number;
  acceptableAnswers?: string[];
  points: number;
  explanation?: string;
}

export interface ISubmissionAnswer {
  questionId: string;
  selectedOptionIndex?: number;
  selectedOption?: number;
  essayAnswer?: string;
  textAnswer?: string;
  isCorrect?: boolean;
  awardedPoints?: number;
  scoreAwarded?: number;
  maxPoints?: number;
  maxMarks?: number;
  instructorFeedback?: string;
}

export interface IAssessmentSubmission {
  id: string;
  assessmentId: string;
  learnerId: string;
  tenantId?: string;
  answers: ISubmissionAnswer[];
  totalScore: number;
  maxPossibleScore: number;
  percentageScore: number;
  passed: boolean;
  proctoringFlags?: Array<{
    type: string;
    timestamp: string;
    details?: string;
  }>;
  feedback?: string;
  gradedBy?: string;
  gradedAt?: string;
  submittedAt: string;
}

export type AssessmentWorkflowStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'REJECTED'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'ARCHIVED';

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
  type: string;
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
    status: AssessmentWorkflowStatus;
    changedBy: string;
    changedByName: string;
    changedByRole: string;
    reason?: string;
    timestamp: string;
  }>;
  questions: IQuestion[];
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

export interface ICertificate {
  id: string;
  certificateNumber: string;
  verificationHash: string;
  tenantId?: string | null;
  learnerId?: string;
  learnerName: string;
  courseId: string;
  courseTitle: string;
  instructorId?: string;
  instructorName?: string;
  assessmentId?: string;
  assessmentTitle?: string;
  institutionName?: string;
  brandingSnapshot?: ICertificateBrandingSnapshot;
  issueDate: string;
  completedAt?: string;
  gradePercentage: number;
  qrCodeData: string;
  verificationUrl?: string;
  status: 'VALID' | 'REVOKED';
  revocationReason?: string;
  revokedAt?: string;
  type?: 'COMPLETION' | 'ACHIEVEMENT';
  achievementTitle?: string | null;
}

export interface ILiveSession {
  id: string;
  courseId: string;
  courseTitle: string;
  instructorId: string;
  instructorName: string;
  title: string;
  scheduledStartTime: string;
  durationMinutes: number;
  status: 'SCHEDULED' | 'LIVE' | 'CONCLUDED';
  roomToken?: string;
  attendanceCount: number;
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

export interface INotification {
  id: string;
  userId: string;
  tenantId?: string | null;
  type:
    | 'COURSE_APPROVED'
    | 'COURSE_REJECTED'
    | 'ASSESSMENT_GRADED'
    | 'CERTIFICATE_ISSUED'
    | 'ANNOUNCEMENT'
    | 'INTERVENTION'
    | 'ENROLLMENT'
    | 'SYSTEM'
    | string;
  title: string;
  message: string;
  actionUrl?: string;
  read: boolean;
  readAt?: string;
  createdAt: string;
}

export interface IInstructorCourseStat {
  courseId: string;
  title: string;
  slug: string;
  approvalStatus: CourseApprovalStatus | string;
  isPublished: boolean;
  enrollmentCount: number;
  completedCount: number;
  averageProgressPct: number;
  completionRatePct: number;
  rating: number;
  ratingCount: number;
  price: number;
  priceMinor: number;
  currency: string;
}

export interface IInstructorRosterEntry {
  enrollmentId: string;
  courseId: string;
  courseTitle: string;
  learnerId: string;
  learnerName: string;
  status: IEnrollment['status'];
  progressPercentage: number;
  enrolledAt: string;
  completedAt: string | null;
  certificateId: string | null;
}

export interface IInstructorAnalyticsResponse {
  summary: {
    totalCourses: number;
    publishedCourses: number;
    pendingReviewCourses: number;
    draftCourses: number;
    rejectedCourses: number;
    totalEnrollments: number;
    activeEnrollments: number;
    completedEnrollments: number;
    averageCompletionRatePct: number;
    averageRating: number;
    totalReviews: number;
  };
  courseStats: IInstructorCourseStat[];
  roster: IInstructorRosterEntry[];
}

export interface IPaymentRailCapabilities {
  buyerCheckout: {
    stripe: { implemented: boolean; configured: boolean; note: string };
    ethiopianLocalPsps: {
      implemented: boolean;
      providers: string[];
      status: string;
      note: string;
    };
  };
  instructorPayouts: {
    stripeConnect: { implemented: boolean; status: string; note: string };
    bankTransferManual: { implemented: boolean; type: string; note: string };
  };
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
  status: 'REQUESTED' | 'APPROVED' | 'PROCESSING' | 'SUCCEEDED' | 'REJECTED' | 'FAILED';
  providerRefundId?: string;
  requestedBy: string;
  reviewedBy?: string;
  remarks?: string;
  requestedAt: string;
  processedAt?: string;
}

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
  status: 'PENDING' | 'PAID' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'DISPUTED' | 'EXPIRED' | 'FAILED';
  paymentProvider: 'STRIPE' | 'LOCAL_PSP_UNIMPLEMENTED';
  checkoutSessionId?: string;
  paymentIntentId?: string;
  paidAt?: string;
  createdAt: string;
  items?: IOrderItem[];
  refunds?: IRefund[];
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

export interface ILedgerEntry {
  id: string;
  journalTransactionId: string;
  accountCode: string;
  instructorId?: string | null;
  direction: 'DEBIT' | 'CREDIT';
  amountMinor: number;
  currency: string;
  createdAt: string;
}

export interface IPayout {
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

export interface IInstructorPayoutProfile {
  id: string;
  instructorId: string;
  countryCode: string;
  payoutMethod: 'BANK_TRANSFER_MANUAL' | 'STRIPE_CONNECT';
  kycStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
  kycDocumentAssetIds: string[];
  destinationMasked: string;
  encKeyVersion: number;
  updatedAt: string;
}

export interface IInstructorEarningsResponse {
  releasedCount: number;
  balances: IInstructorBalance[];
  recentLedger: ILedgerEntry[];
  heldItems: IOrderItem[];
  recentPayouts: IPayout[];
  payoutProfile: IInstructorPayoutProfile | null;
  policy: {
    platformFeePctBps: number;
    clearanceHoldDays: number;
    minPayoutThresholdMinor: number;
  };
  capabilities: IPaymentRailCapabilities;
}

export interface IReconciliationReport {
  checkedCount: number;
  mismatchCount: number;
  mismatches: Array<{
    instructorId: string;
    currency: string;
    field: string;
    expectedMinor: number;
    actualMinor: number;
  }>;
  checkedAt: string;
}
