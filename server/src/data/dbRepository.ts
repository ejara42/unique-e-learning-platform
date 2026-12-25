import {
  TenantModel,
  UserModel,
  CourseModel,
  EnrollmentModel,
  AssessmentModel,
  SubmissionModel,
  CertificateModel,
  AdmissionModel,
  AuditLogModel,
  LiveSessionModel
} from '../models';
import { connectionState } from './mongoConnection';
import { DatabaseUnavailableError } from '../errors';
import { DISALLOWED_PRIMARY_COURSE_REGEX, isDisallowedPrimaryCourse } from '../services/primaryScopeCleanup';
import {
  ITenant,
  IUser,
  ICourse,
  IEnrollment,
  IAssessment,
  ISubmission,
  ICertificate,
  ILiveSession,
  IAuditLog,
  UserRole,
  TenantStatus
} from '../types';

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

export class DatabaseRepository {
  public isMongoActive(): boolean {
    return connectionState.isConnected;
  }

  /** Fail closed in every environment when durable MongoDB storage is unavailable. */
  private assertActiveStorage(): void {
    if (!this.isMongoActive()) {
      throw new DatabaseUnavailableError(
        'MongoDB persistence is unavailable. Operation halted to prevent in-memory data divergence.'
      );
    }
  }

  // ==========================================================================
  // TENANTS
  // ==========================================================================
  async getTenants(filters?: { status?: string; type?: string }): Promise<ITenant[]> {
    this.assertActiveStorage();

    const query: any = {};
    if (filters?.status) query.status = filters.status.toUpperCase();
    if (filters?.type) query.type = filters.type.toUpperCase();
    return await TenantModel.find(query).lean() as any;
  }

  async getTenantById(idOrSlug: string): Promise<ITenant | null> {
    this.assertActiveStorage();

    const doc = await TenantModel.findOne({
      $or: [{ id: idOrSlug }, { slug: idOrSlug.toLowerCase() }]
    }).lean();
    return (doc as any) || null;
  }

  async createTenant(tenantData: ITenant): Promise<ITenant> {
    this.assertActiveStorage();

    await TenantModel.create(tenantData);
    return tenantData;
  }

  async updateTenantStatus(id: string, status: TenantStatus, remarks?: string): Promise<ITenant | null> {
    this.assertActiveStorage();

    const doc = await TenantModel.findOneAndUpdate(
      { $or: [{ id }, { slug: id }] },
      { $set: { status } },
      { new: true }
    ).lean();
    return (doc as any) || null;
  }

  // ==========================================================================
  // USERS & IAM
  // ==========================================================================
  async getUsers(): Promise<IUser[]> {
    this.assertActiveStorage();

    return await UserModel.find().lean() as any;
  }

  async getUserByEmail(email: string): Promise<IUser | null> {
    this.assertActiveStorage();

    const normalized = email.toLowerCase().trim();
    const doc = await UserModel.findOne({ email: normalized }).lean();
    return (doc as any) || null;
  }

  async getUserById(id: string): Promise<IUser | null> {
    this.assertActiveStorage();

    const doc = await UserModel.findOne({ id }).lean();
    return (doc as any) || null;
  }

  async getUserTokenVersion(id: string): Promise<number | null> {
    this.assertActiveStorage();

    const doc = await UserModel.findOne({ id }).select('tokenVersion').lean();
    const user = Array.isArray(doc) ? doc[0] : doc;
    return user ? user.tokenVersion ?? 0 : null;
  }

  async createUser(userData: IUser): Promise<IUser> {
    this.assertActiveStorage();

    await UserModel.create(userData);
    return userData;
  }

  async updateUserRole(userId: string, newRole: UserRole): Promise<IUser | null> {
    this.assertActiveStorage();

    const doc = await UserModel.findOneAndUpdate(
      { id: userId },
      { $set: { activeRole: newRole } },
      { new: true }
    ).lean();
    return (doc as any) || null;
  }

  // ==========================================================================
  // COURSES & CURRICULUM (With strict Tenant Isolation)
  // ==========================================================================
  async getCourses(filters?: {
    category?: string;
    search?: string;
    level?: string;
    tenantId?: string | null;
    includeUnpublished?: boolean;
    instructorId?: string;
  }, tenantContextId?: string | null): Promise<ICourse[]> {
    this.assertActiveStorage();

    const query: Record<string, any> = {};
    if (!filters?.includeUnpublished) {
      query.isPublished = true;
    }
    if (filters?.instructorId) {
      query.instructorId = filters.instructorId;
    }
    if (filters?.category && filters.category !== 'All') {
      const category = filters.category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.category = new RegExp(category, 'i');
    }
    if (filters?.level) query.level = filters.level;

    if (filters?.includeUnpublished) {
      if (filters.tenantId !== undefined) {
        query.tenantId = filters.tenantId;
      }
    } else if (tenantContextId) {
      query.$or = [
        { tenantId: tenantContextId, visibility: 'INSTITUTION_RESTRICTED' },
        { visibility: 'PUBLIC' },
      ];
    } else {
      query.visibility = 'PUBLIC';
    }

    const andClauses: any[] = [
      {
        $nor: [
          { title: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
          { category: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
          { level: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
          { slug: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
        ],
      },
    ];

    if (filters?.search) {
      const term = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      andClauses.push({
        $or: [
          { title: new RegExp(term, 'i') },
          { description: new RegExp(term, 'i') },
          { category: new RegExp(term, 'i') },
        ],
      });
    }

    query.$and = andClauses;

    const results = await CourseModel.find(query).lean<ICourse[]>();
    return results.filter((course) => !isDisallowedPrimaryCourse(course));
  }

  async getCourseById(id: string, tenantContextId?: string | null): Promise<ICourse | null> {
    this.assertActiveStorage();

    const doc = await CourseModel.findOne({ $or: [{ id }, { slug: id }] }).lean();
    if (!doc) return null;
    const course = doc as any;
    if (isDisallowedPrimaryCourse(course)) {
      return null;
    }
    if (tenantContextId && course.visibility === 'INSTITUTION_RESTRICTED' && course.tenantId !== tenantContextId) {
      return null;
    }
    return course;
  }

  async createCourse(courseData: ICourse): Promise<ICourse> {
    this.assertActiveStorage();

    await CourseModel.create(courseData);
    return courseData;
  }

  async updateCourse(id: string, updates: Partial<ICourse>): Promise<ICourse | null> {
    this.assertActiveStorage();

    const doc = await CourseModel.findOneAndUpdate(
      { $or: [{ id }, { slug: id }] },
      { $set: updates },
      { new: true }
    ).lean();
    return doc as any;
  }

  async deleteCourse(id: string): Promise<boolean> {
    this.assertActiveStorage();

    const res = await CourseModel.deleteOne({ $or: [{ id }, { slug: id }] });
    return (res.deletedCount || 0) > 0;
  }

  // ==========================================================================
  // ENROLLMENTS & PROGRESS
  // ==========================================================================
  async getEnrollmentsByLearner(learnerId: string): Promise<IEnrollment[]> {
    this.assertActiveStorage();

    return await EnrollmentModel.find({ learnerId }).lean() as any;
  }

  async getEnrollment(courseId: string, learnerId: string): Promise<IEnrollment | null> {
    this.assertActiveStorage();

    const doc = await EnrollmentModel.findOne({ courseId, learnerId }).lean();
    return (doc as any) || null;
  }

  async createEnrollment(enrollmentData: IEnrollment): Promise<IEnrollment> {
    this.assertActiveStorage();

    await EnrollmentModel.create(enrollmentData);
    return enrollmentData;
  }

  async updateProgress(courseId: string, learnerId: string, lessonId: string): Promise<IEnrollment | null> {
    this.assertActiveStorage();

    const course = await CourseModel.findOne({ id: courseId })
      .select('modules')
      .lean<Pick<ICourse, 'modules'> | null>();
    const lessonIds = (course?.modules || []).flatMap(module =>
      Array.isArray(module.lessons)
        ? module.lessons
          .map(lesson => lesson?.id)
          .filter((id): id is string => typeof id === 'string' && id.length > 0)
        : []
    );
    const validLessonIds = [...new Set(lessonIds)];
    if (!validLessonIds.includes(lessonId)) return null;

    const totalLessons = validLessonIds.length;
    const completedAt = new Date().toISOString();
    const allLessonsCompleted = {
      $eq: [{ $size: '$completedLessonIds' }, { $literal: totalLessons }],
    };
    const doc = await EnrollmentModel.findOneAndUpdate(
      { courseId, learnerId, status: { $in: ['ENROLLED', 'ACTIVE', 'COMPLETED'] } },
      [
        {
          $set: {
            completedLessonIds: {
              $setIntersection: [
                {
                  $setUnion: [
                    { $ifNull: ['$completedLessonIds', []] },
                    { $literal: [lessonId] },
                  ],
                },
                { $literal: validLessonIds },
              ],
            },
          },
        },
        {
          $set: {
            progressPercentage: {
              $cond: [
                { $eq: ['$status', 'COMPLETED'] },
                100,
                {
                  $round: [
                    {
                      $multiply: [
                        { $divide: [{ $size: '$completedLessonIds' }, { $literal: totalLessons }] },
                        100,
                      ],
                    },
                    0,
                  ],
                },
              ],
            },
            status: { $cond: [allLessonsCompleted, 'COMPLETED', '$status'] },
            completedAt: {
              $cond: [
                allLessonsCompleted,
                { $ifNull: ['$completedAt', { $literal: completedAt }] },
                '$completedAt',
              ],
            },
          },
        },
      ],
      { new: true },
    ).lean<IEnrollment | null>();

    return doc || null;
  }

  // ==========================================================================
  // ASSESSMENTS & SUBMISSIONS
  // ==========================================================================
  async getAssessmentById(id: string): Promise<IAssessment | null> {
    this.assertActiveStorage();

    const doc = await AssessmentModel.findOne({ id }).lean();
    return (doc as any) || null;
  }

  async getAssessmentByCourseId(courseId: string, includeDrafts = false): Promise<IAssessment | null> {
    this.assertActiveStorage();

    const filter: Record<string, unknown> = { courseId };
    if (!includeDrafts) {
      filter.status = { $nin: ['DRAFT', 'PENDING_REVIEW', 'REJECTED', 'APPROVED', 'ARCHIVED'] };
    }
    const doc = await AssessmentModel.findOne(filter).sort({ createdAt: -1 }).lean();
    return (doc as any) || null;
  }

  async getAssessmentsByCourseId(courseId: string, includeDrafts = false): Promise<IAssessment[]> {
    this.assertActiveStorage();

    const filter: Record<string, unknown> = { courseId };
    if (!includeDrafts) {
      filter.status = { $nin: ['DRAFT', 'PENDING_REVIEW', 'REJECTED', 'APPROVED', 'ARCHIVED'] };
    }
    const docs = await AssessmentModel.find(filter).sort({ createdAt: -1 }).lean();
    return (docs as any) || [];
  }

  async createAssessment(assessmentData: IAssessment): Promise<IAssessment> {
    this.assertActiveStorage();

    await AssessmentModel.create(assessmentData);
    return assessmentData;
  }

  async updateAssessment(id: string, updates: Partial<IAssessment>): Promise<IAssessment | null> {
    this.assertActiveStorage();

    const doc = await AssessmentModel.findOneAndUpdate(
      { id },
      { $set: updates },
      { new: true }
    ).lean();
    return (doc as any) || null;
  }

  async deleteAssessment(id: string): Promise<boolean> {
    this.assertActiveStorage();

    const res = await AssessmentModel.deleteOne({ id });
    return (res.deletedCount || 0) > 0;
  }

  async createSubmission(submissionData: ISubmission): Promise<ISubmission> {
    this.assertActiveStorage();

    await SubmissionModel.create(submissionData);
    return submissionData;
  }

  async getSubmissionById(id: string): Promise<ISubmission | null> {
    this.assertActiveStorage();

    const doc = await SubmissionModel.findOne({ id }).lean();
    return (doc as any) || null;
  }

  async updateSubmission(id: string, updates: Partial<ISubmission>): Promise<ISubmission | null> {
    this.assertActiveStorage();

    const doc = await SubmissionModel.findOneAndUpdate(
      { id },
      { $set: updates },
      { new: true }
    ).lean();
    return (doc as any) || null;
  }

  async getSubmissionsByStudent(learnerId: string): Promise<ISubmission[]> {
    this.assertActiveStorage();

    return await SubmissionModel.find({ learnerId }).sort({ submittedAt: -1 }).lean() as any;
  }

  // ==========================================================================
  // CERTIFICATES & DIPLOMAS
  // ==========================================================================
  async getCertificates(learnerId?: string): Promise<ICertificate[]> {
    this.assertActiveStorage();

    const query = learnerId ? { learnerId } : {};
    return await CertificateModel.find(query).lean() as any;
  }

  async getCertificateByCode(code: string): Promise<ICertificate | null> {
    this.assertActiveStorage();

    const trimmed = code.trim();
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const doc = await CertificateModel.findOne({
      $or: [
        { certificateNumber: { $regex: new RegExp(`^${escaped}$`, 'i') } },
        { verificationHash: trimmed }
      ]
    }).lean();
    return (doc as any) || null;
  }

  async createCertificate(certData: ICertificate): Promise<ICertificate> {
    const result = await this.createCertificateIfAbsent(certData);
    return result.certificate;
  }

  async createCertificateIfAbsent(
    certData: ICertificate
  ): Promise<{ certificate: ICertificate; created: boolean }> {
    this.assertActiveStorage();

    const filter = { courseId: certData.courseId, learnerId: certData.learnerId, status: 'VALID' };
    const existing = await CertificateModel.findOne(filter).lean<ICertificate | null>();
    if (existing) return { certificate: existing, created: false };

    try {
      const created = await CertificateModel.create({
        ...certData,
        issuanceKey: JSON.stringify([certData.courseId, certData.learnerId]),
      });
      const certificate: ICertificate & { issuanceKey?: string } =
        typeof (created as any)?.toObject === 'function'
          ? (created as any).toObject()
          : { ...(created as any) };
      delete certificate.issuanceKey;
      return { certificate, created: true };
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;

      const concurrent = await CertificateModel.findOne(filter).lean<ICertificate | null>();
      if (concurrent) return { certificate: concurrent, created: false };
      throw error;
    }
  }

  async revokeCertificate(idOrNumber: string, reason: string): Promise<ICertificate | null> {
    this.assertActiveStorage();

    const doc = await CertificateModel.findOneAndUpdate(
      { $or: [{ id: idOrNumber }, { certificateNumber: idOrNumber }] },
      { $set: { status: 'REVOKED', revocationReason: reason } },
      { new: true }
    ).lean();
    return (doc as any) || null;
  }

  // ==========================================================================
  // LIVE SESSIONS (Multi-Tenant WebRTC Classrooms)
  // ==========================================================================
  async getLiveSessions(): Promise<ILiveSession[]> {
    this.assertActiveStorage();

    return await LiveSessionModel.find().lean() as any;
  }

  async getLiveSessionById(id: string): Promise<ILiveSession | null> {
    this.assertActiveStorage();

    const doc = await LiveSessionModel.findOne({ id }).lean();
    return doc as any;
  }

  async createLiveSession(session: ILiveSession): Promise<ILiveSession> {
    this.assertActiveStorage();

    const doc = await LiveSessionModel.create(session);
    return (typeof (doc as any)?.toObject === 'function' ? (doc as any).toObject() : { ...session }) as any;
  }

  async updateLiveSession(id: string, updates: Partial<ILiveSession>): Promise<ILiveSession | null> {
    this.assertActiveStorage();

    const doc = await LiveSessionModel.findOneAndUpdate({ id }, { $set: updates }, { new: true }).lean();
    return doc as any;
  }

  // ==========================================================================
  // ADMISSIONS & AUDIT LOGS
  // ==========================================================================
  async getAdmissions(filters?: { institutionId?: string; status?: string }, tenantContextId?: string | null): Promise<any[]> {
    this.assertActiveStorage();

    const query: any = {};
    if (tenantContextId) query.institutionId = tenantContextId;
    else if (filters?.institutionId) query.institutionId = filters.institutionId;
    if (filters?.status) query.status = filters.status.toUpperCase();
    return await AdmissionModel.find(query).lean() as any;
  }

  async createAuditLog(log: IAuditLog): Promise<void> {
    this.assertActiveStorage();

    await AuditLogModel.create(log);
  }

  async getAuditLogs(tenantContextId?: string | null): Promise<IAuditLog[]> {
    this.assertActiveStorage();

    const query = tenantContextId ? { tenantId: tenantContextId } : {};
    return await AuditLogModel.find(query).sort({ timestamp: -1 }).limit(20).lean() as any;
  }
}

export const repo = new DatabaseRepository();
