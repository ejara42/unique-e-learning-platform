export type GlobalRole = 'PLATFORM_SUPERADMIN' | 'STANDARD_USER';

export type TenantRole = 'INSTITUTION_ADMIN' | 'INSTRUCTOR' | 'STUDENT' | 'TEACHING_ASSISTANT';

export type UserRole = 
  | 'PLATFORM_ADMIN'
  | 'INSTITUTION_ADMIN'
  | 'INSTRUCTOR'
  | 'STUDENT'
  | 'INDEPENDENT_LEARNER';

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
  institutionId?: string | null;
  institutionalRole?: 'PRINCIPAL' | 'DEAN' | 'DEPARTMENT_HEAD' | 'REGISTRAR' | 'EXAMINER';
  institutionalTitle?: string;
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
  };
  createdAt: string;
  updatedAt?: string | Date;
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

export interface ICertificate {
  id: string;
  certificateNumber: string;
  verificationHash: string;
  tenantId?: string | null;
  learnerId: string;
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
