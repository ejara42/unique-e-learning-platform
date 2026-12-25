export type UserRole = 
  | 'PLATFORM_ADMIN'
  | 'INSTITUTION_ADMIN'
  | 'INSTRUCTOR'
  | 'STUDENT'
  | 'INDEPENDENT_LEARNER';

export interface IUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  activeRole: UserRole;
  authorizedRoles?: UserRole[];
  institutionId?: string | null;
  institutionalRole?: 'PRINCIPAL' | 'DEAN' | 'DEPARTMENT_HEAD' | 'REGISTRAR' | 'EXAMINER';
  institutionalTitle?: string;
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

export interface ICourse {
  id: string;
  tenantId?: string | null;
  institutionName?: string;
  title: string;
  slug: string;
  tagline: string;
  description: string;
  category: string;
  level: string;
  durationHours: number;
  instructorId: string;
  instructorName: string;
  thumbnailUrl: string;
  visibility: 'PUBLIC' | 'INSTITUTION_RESTRICTED';
  price: number;
  rating: number;
  ratingCount: number;
  enrolledCount: number;
  isPublished: boolean;
  approvalStatus?: 'DRAFT' | 'UNDER_PRINCIPAL_REVIEW' | 'APPROVED' | 'REJECTED';
  approvedBy?: string;
  approvalRemarks?: string;
  reviewedAt?: string;
  learningOutcomes: string[];
  modules: IModule[];
  completionCriteria?: {
    minimumPassingGradePct: number;
    requiredQuizId?: string;
  };
  createdAt: string;
}

export interface IEnrollment {
  id: string;
  courseId: string;
  learnerId: string;
  tenantId?: string | null;
  status: 'PENDING_APPROVAL' | 'ENROLLED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'REJECTED';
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
  assessmentId?: string;
  assessmentTitle?: string;
  institutionName?: string;
  brandingSnapshot?: ICertificateBrandingSnapshot;
  issueDate: string;
  gradePercentage: number;
  qrCodeData: string;
  status: 'VALID' | 'REVOKED';
  revocationReason?: string;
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
