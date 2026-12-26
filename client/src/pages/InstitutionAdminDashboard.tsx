import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { Sidebar } from '../components/Sidebar';
import { OnboardingGuide } from '../components/common/OnboardingGuide';
import { AccountSettingsModal } from '../components/common/AccountSettingsModal';
import { TenantCustomizationPanel } from '../components/admin/TenantCustomizationPanel';
import { OrgUsersEnrollmentsPanel } from '../components/admin/OrgUsersEnrollmentsPanel';
import { ExamReviewPreviewModal } from '../components/exam/ExamReviewPreviewModal';
import { ICourse, IAssessment } from '../types';
import { cn } from '../lib/utils';
import {
  Building2,
  Users,
  BookOpen,
  ClipboardCheck,
  Palette,
  Megaphone,
  UserCheck,
  CheckCircle,
  XCircle,
  Eye,
  RefreshCw,
  Check,
  X,
  GraduationCap,
  Settings,
} from 'lucide-react';
import {
  Button,
  StatCard,
  Badge,
  Modal,
  Input,
  EmptyState,
  DashboardSkeleton,
  ToastViewport,
  useToast,
  Breadcrumbs,
  Tabs,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  Pagination,
  TextReveal,
  StaggerReveal,
  StaggerItem,
} from '../components/ui';

type InstTab = 'users' | 'branding' | 'courses' | 'exams' | 'admissions' | 'announcements';

export const InstitutionAdminDashboard: React.FC = () => {
  const { currentUser, activeTenant, openCourse, setCurrentPage } = useApp();
  const { toast, showToast, dismissToast } = useToast();

  const [activeTab, setActiveTab] = useState<InstTab>('users');
  const [admissionsPage, setAdmissionsPage] = useState(1);
  const ADMISSIONS_PAGE_SIZE = 10;
  const [overview, setOverview] = useState<any | null>(null);
  const [coursesQueue, setCoursesQueue] = useState<ICourse[]>([]);
  const [examQueue, setExamQueue] = useState<IAssessment[]>([]);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Course approval modal
  const [selectedCourse, setSelectedCourse] = useState<ICourse | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Exam inspection modal
  const [previewExam, setPreviewExam] = useState<IAssessment | null>(null);
  const [isExamBusy, setIsExamBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Announcement form state
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annPriority, setAnnPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [annAudience, setAnnAudience] = useState<'ALL' | 'STUDENTS' | 'FACULTY'>('ALL');
  const [isSubmittingAnn, setIsSubmittingAnn] = useState(false);

  const effectiveTenantId = currentUser?.institutionId || overview?.tenantId || activeTenant?.id || '';
  const orgName = activeTenant?.name || overview?.institutionName || 'My Organization';
  const brandPrimary = activeTenant?.branding?.primaryColor || '#0f766e';

  const loadOrganizationData = async () => {
    setIsLoading(true);
    try {
      const targetOrgId = currentUser?.institutionId || activeTenant?.id || undefined;
      const [ovRes, curRes, exRes, admRes] = await Promise.all([
        typeof api.getPrincipalOverview === 'function'
          ? api.getPrincipalOverview().catch(() => ({ overview: null }))
          : Promise.resolve({ overview: null }),
        typeof api.getCurriculumReviewQueue === 'function'
          ? api.getCurriculumReviewQueue().catch(() => ({ courses: [] }))
          : Promise.resolve({ courses: [] }),
        typeof api.getAssessmentReviewQueue === 'function'
          ? api.getAssessmentReviewQueue().catch(() => ({ assessments: [] }))
          : Promise.resolve({ assessments: [] }),
        typeof api.getAdmissions === 'function'
          ? api.getAdmissions(targetOrgId ? { institutionId: targetOrgId } : undefined).catch(() => ({ admissions: [] }))
          : Promise.resolve({ admissions: [] }),
      ]);

      setOverview(ovRes.overview);
      setCoursesQueue(curRes.courses || []);
      setExamQueue(exRes.assessments || []);
      setAdmissions(admRes.admissions || []);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadOrganizationData();
  }, [currentUser?.institutionId]);

  const handleCourseReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || typeof api.reviewCurriculum !== 'function') return;
    setIsSubmittingReview(true);
    try {
      await api.reviewCurriculum(selectedCourse.id, reviewAction, reviewRemarks);
      showToast({
        title: reviewAction === 'APPROVE' ? 'Course Approved & Published' : 'Revisions Requested',
        description: `"${selectedCourse.title}" status updated cleanly.`,
        tone: reviewAction === 'APPROVE' ? 'success' : 'warning',
      });
      setIsReviewModalOpen(false);
      setSelectedCourse(null);
      setReviewRemarks('');
      await loadOrganizationData();
    } catch (err: any) {
      showToast({ title: 'Review failed', description: err?.message || 'Unable to update course status.', tone: 'error' });
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleAdmissionDecision = async (admissionId: string, status: 'ACCEPTED' | 'REJECTED', studentName: string) => {
    if (typeof api.updateAdmissionStatus !== 'function') return;
    try {
      await api.updateAdmissionStatus(admissionId, status);
      showToast({
        title: status === 'ACCEPTED' ? 'Admission Accepted' : 'Admission Declined',
        description: `Updated application for ${studentName}.`,
        tone: status === 'ACCEPTED' ? 'success' : 'warning',
      });
      await loadOrganizationData();
    } catch (err: any) {
      showToast({ title: 'Update failed', description: err?.message || 'Could not update admission.', tone: 'error' });
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim() || typeof api.postPrincipalAnnouncement !== 'function') return;
    setIsSubmittingAnn(true);
    try {
      await api.postPrincipalAnnouncement({
        title: annTitle.trim(),
        content: annContent.trim(),
        priority: annPriority,
        targetAudience: annAudience,
      });
      setAnnTitle('');
      setAnnContent('');
      showToast({
        title: 'Bulletin Published',
        description: `Broadcast sent to ${orgName} (${annAudience}).`,
        tone: 'success',
      });
    } catch (err: any) {
      showToast({ title: 'Broadcast failed', description: err?.message || 'Could not send announcement.', tone: 'error' });
    } finally {
      setIsSubmittingAnn(false);
    }
  };

  const pendingCoursesCount = coursesQueue.filter((c) => c.approvalStatus !== 'APPROVED').length;
  const pendingExamsCount = examQueue.filter((e) => e.status === 'PENDING_REVIEW').length;

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background text-foreground transition-colors duration-200">
      <Sidebar />

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px]">
        <Breadcrumbs
          items={[
            { label: 'Platform', onClick: () => setCurrentPage('landing') },
            { label: 'Organization Console' },
          ]}
        />
        <ToastViewport toast={toast} onDismiss={dismissToast} />

        {/* Dedicated Organization Admin Banner */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-border ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] bg-card px-6 py-6 sm:px-7 sm:py-7 mb-7 shadow-xs flex flex-wrap justify-between items-center gap-4"
          style={{ borderTopWidth: '3px', borderTopColor: brandPrimary }}
        >
          <div className="flex items-start gap-4">
            {activeTenant?.branding?.logoUrl ? (
              <img
                src={activeTenant.branding.logoUrl}
                alt={`${orgName} logo`}
                className="w-12 h-12 rounded-2xl object-contain bg-white border border-slate-200 p-1 shadow-xs shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <Building2 size={22} />
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 bg-teal-50 dark:bg-teal-500/15 border border-teal-200 dark:border-teal-500/30 text-teal-800 dark:text-teal-300 px-3 py-0.5 rounded-full text-xs font-extrabold uppercase tracking-wider">
                  <Building2 size={13} />
                  Institution Admin Dashboard
                </span>
                <span className="text-xs font-semibold text-muted-foreground">
                  {orgName}
                </span>
              </div>
              <TextReveal
                as="h1"
                inView={false}
                delay={0.08}
                duration={1.15}
                className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight m-0"
              >
                Organization Management Console
              </TextReveal>
              <TextReveal
                as="p"
                inView={false}
                delay={0.22}
                duration={1.05}
                className="text-muted-foreground text-xs sm:text-sm mt-1 mb-0"
              >
                {activeTenant?.branding?.portalTagline ||
                  'Manage your organization’s instructors, learners, enrollments, course & exam approvals, and portal branding.'}
              </TextReveal>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setCurrentPage('teacher-studio')}
              icon={<BookOpen size={15} />}
            >
              Course Studio
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setCurrentPage('principal-console')}
              icon={<GraduationCap size={15} />}
            >
              Principal Oversight
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setSettingsOpen(true)}
              icon={<Settings size={15} />}
            >
              Account Settings
            </Button>
            <Button
              variant="primary"
              size="md"
              isLoading={isLoading}
              onClick={loadOrganizationData}
              icon={<RefreshCw size={14} />}
            >
              Refresh
            </Button>
          </div>
        </motion.div>

        <OnboardingGuide
          brandConfigured={Boolean(activeTenant?.branding?.logoUrl || activeTenant?.branding?.primaryColor)}
          onOpenProfileSettings={() => setSettingsOpen(true)}
          onJumpToBranding={() => setActiveTab('branding')}
        />

        {/* Organization KPI Cards (Alternating Left/Right Reveal) */}
        <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6" staggerDelay={0.14}>
          <StaggerItem index={0}>
            <StatCard
              label="Organization Instructors"
              value={overview?.totalTeachers ?? 0}
              subtext="Scoped to this institution"
              icon={<Users size={20} />}
              color="teal"
            />
          </StaggerItem>
          <StaggerItem index={1}>
            <StatCard
              label="Enrolled Students"
              value={overview?.totalStudents ?? 0}
              subtext="Active learners in org"
              icon={<UserCheck size={20} />}
              color="primary"
            />
          </StaggerItem>
          <StaggerItem index={2}>
            <StatCard
              label="Courses Pending Review"
              value={pendingCoursesCount}
              subtext={`${coursesQueue.length} total org courses`}
              icon={<BookOpen size={20} />}
              color="indigo"
            />
          </StaggerItem>
          <StaggerItem index={3}>
            <StatCard
              label="Exams Pending Approval"
              value={pendingExamsCount}
              subtext={`${examQueue.length} total org exams`}
              icon={<ClipboardCheck size={20} />}
              color="warning"
            />
          </StaggerItem>
        </StaggerReveal>

        {/* Navigation Tabs */}
        <div className="mb-6 flex items-center border-b border-border overflow-x-auto max-w-full">
          {[
            { id: 'users' as const, label: 'Instructors, Students & Enrollments', icon: <Users size={16} /> },
            { id: 'branding' as const, label: 'Organization Customization', icon: <Palette size={16} /> },
            { id: 'courses' as const, label: 'Course Approvals', icon: <BookOpen size={16} />, count: coursesQueue.length },
            { id: 'exams' as const, label: 'Exam Approval Queue', icon: <ClipboardCheck size={16} />, count: examQueue.length },
            { id: 'admissions' as const, label: 'Student Admissions', icon: <UserCheck size={16} />, count: admissions.length },
            { id: 'announcements' as const, label: 'Announcements', icon: <Megaphone size={16} /> },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold border-b-2 -mb-px transition-colors duration-200 whitespace-nowrap cursor-pointer',
                  isActive
                    ? 'border-[#2563EB] dark:border-sky-400 text-[#2563EB] dark:text-sky-300'
                    : 'border-transparent text-muted-foreground hover:text-[#2563EB] dark:hover:text-sky-300 hover:border-[#06B6D4]/60'
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={cn(
                      'text-[11px] px-1.5 py-0.5 rounded-full font-bold',
                      isActive
                        ? 'bg-blue-100 dark:bg-sky-500/20 text-[#2563EB] dark:text-sky-300'
                        : 'bg-surface-subtle text-muted-foreground'
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {isLoading ? (
          <DashboardSkeleton />
        ) : (
          <>
            {activeTab === 'users' && (
              <OrgUsersEnrollmentsPanel
                defaultTenantId={effectiveTenantId}
                allowTenantSwitch={false}
                allowAdminProvisioning={false}
                onNotify={(title, description, tone) => showToast({ title, description, tone })}
              />
            )}

            {activeTab === 'branding' && (
              effectiveTenantId ? (
                <TenantCustomizationPanel tenantId={effectiveTenantId} />
              ) : (
                <EmptyState
                  icon={<Building2 size={30} />}
                  title="No Organization Assigned"
                  description="Your administrator account is not yet linked to a specific organization ID. Ask a Platform Super Admin to assign your organization."
                />
              )
            )}

            {activeTab === 'courses' && (
              <StaggerReveal key={`inst-courses-${coursesQueue.length}`} className="flex flex-col gap-3.5" staggerDelay={0.14}>
                {coursesQueue.length === 0 ? (
                  <EmptyState
                    icon={<BookOpen size={32} />}
                    title="No Organization Courses in Review"
                    description="Instructor-created courses in your organization will appear here for approval and publishing."
                  />
                ) : (
                  coursesQueue.map((course, idx) => (
                    <StaggerItem key={course.id} index={idx}>
                    <div
                      className="bg-card rounded-2xl border border-border p-5 flex flex-wrap justify-between items-center gap-4 shadow-xs card-hover-lift"
                    >
                      <div className="flex-1 min-w-[240px]">
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          <Badge
                            variant={
                              course.approvalStatus === 'APPROVED'
                                ? 'verified'
                                : course.approvalStatus === 'REJECTED'
                                  ? 'danger'
                                  : 'pending'
                            }
                            size="sm"
                          >
                            {course.approvalStatus || (course.isPublished ? 'APPROVED' : 'DRAFT')}
                          </Badge>
                          <span className="text-xs font-semibold text-muted-foreground">
                            {course.category} • {course.level}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold text-foreground m-0">{course.title}</h3>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-1 mb-0 line-clamp-2">
                          {course.description}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openCourse(course.id)} icon={<Eye size={13} />}>
                          Preview
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            setSelectedCourse(course);
                            setReviewAction('APPROVE');
                            setReviewRemarks('');
                            setIsReviewModalOpen(true);
                          }}
                          icon={<CheckCircle size={13} />}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setSelectedCourse(course);
                            setReviewAction('REJECT');
                            setReviewRemarks('');
                            setIsReviewModalOpen(true);
                          }}
                          icon={<XCircle size={13} />}
                        >
                          Request Revision
                        </Button>
                      </div>
                    </div>
                    </StaggerItem>
                  ))
                )}
              </StaggerReveal>
            )}

            {activeTab === 'exams' && (
              <div className="flex flex-col gap-3.5">
                {examQueue.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardCheck size={32} />}
                    title="No Examinations Awaiting Review"
                    description="Instructors submit Draft exams from Course Studio to enter your organization’s approval workflow."
                  />
                ) : (
                  examQueue.map((exam) => {
                    const totalMarks =
                      exam.totalMarks ??
                      (exam.questions || []).reduce((sum, q) => sum + (Number(q.points) || 0), 0);
                    return (
                      <div
                        key={exam.id}
                        className="bg-card rounded-2xl border border-border p-5 flex flex-wrap justify-between items-center gap-4 shadow-xs card-hover-lift"
                      >
                        <div className="flex-1 min-w-[240px]">
                          <div className="flex items-center gap-2 mb-1.5">
                            <Badge variant={exam.status === 'APPROVED' ? 'verified' : 'primary'} size="sm">
                              {exam.status}
                            </Badge>
                            <span className="text-xs font-bold text-foreground">Total Marks: {totalMarks}</span>
                          </div>
                          <h3 className="text-base font-extrabold text-foreground m-0">{exam.title}</h3>
                          <p className="text-xs text-muted-foreground mt-1 mb-0">
                            {exam.questions?.length || 0} questions • {exam.durationMinutes} min • Pass {exam.passingScorePct}%
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="primary" onClick={() => setPreviewExam(exam)} icon={<Eye size={13} />}>
                            Inspect &amp; Review
                          </Button>
                          {exam.status === 'APPROVED' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              isLoading={isExamBusy}
                              onClick={async () => {
                                if (typeof api.publishApprovedAssessment !== 'function') return;
                                setIsExamBusy(true);
                                try {
                                  await api.publishApprovedAssessment(exam.id);
                                  showToast({ title: 'Examination Published', description: 'Live for enrolled students.', tone: 'success' });
                                  await loadOrganizationData();
                                } finally {
                                  setIsExamBusy(false);
                                }
                              }}
                            >
                              Publish Exam
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === 'admissions' && (
              <div className="bg-card rounded-2xl border border-border p-5 sm:p-6 shadow-xs">
                {admissions.length === 0 ? (
                  <EmptyState
                    icon={<UserCheck size={30} />}
                    title="No Student Admissions Pending"
                    description={`No student admission applications are currently queued for ${orgName}.`}
                  />
                ) : (
                  <>
                    <Table>
                      <TableHeader>
                        <tr>
                          <TableHead>Applicant</TableHead>
                          <TableHead>Program / Course</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </tr>
                      </TableHeader>
                      <TableBody>
                        {admissions
                          .slice((admissionsPage - 1) * ADMISSIONS_PAGE_SIZE, admissionsPage * ADMISSIONS_PAGE_SIZE)
                          .map((adm) => (
                            <TableRow key={adm.id}>
                              <TableCell>
                                <div className="font-bold text-foreground">{adm.studentName}</div>
                                <div className="text-xs text-muted-foreground">{adm.studentEmail}</div>
                              </TableCell>
                              <TableCell className="font-semibold">{adm.programOrCourse}</TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    adm.status === 'ACCEPTED' ? 'verified' : adm.status === 'REJECTED' ? 'danger' : 'pending'
                                  }
                                  size="sm"
                                >
                                  {adm.status}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                {adm.status === 'PENDING' ? (
                                  <div className="inline-flex gap-1.5">
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      onClick={() => handleAdmissionDecision(adm.id, 'ACCEPTED', adm.studentName)}
                                      icon={<Check size={13} />}
                                    >
                                      Accept
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="danger"
                                      onClick={() => handleAdmissionDecision(adm.id, 'REJECTED', adm.studentName)}
                                      icon={<X size={13} />}
                                    >
                                      Decline
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-xs font-semibold text-muted-foreground">{adm.status}</span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                      </TableBody>
                    </Table>
                    <Pagination
                      currentPage={admissionsPage}
                      totalItems={admissions.length}
                      pageSize={ADMISSIONS_PAGE_SIZE}
                      onPageChange={setAdmissionsPage}
                    />
                  </>
                )}
              </div>
            )}

            {activeTab === 'announcements' && (
              <div className="bg-card rounded-2xl border border-border p-6 max-w-2xl shadow-xs">
                <h3 className="text-lg font-extrabold text-foreground mb-1">Organization Bulletin</h3>
                <p className="text-xs sm:text-sm text-muted-foreground mb-5">
                  Send official announcements strictly to learners and instructors inside {orgName}.
                </p>
                <form onSubmit={handleBroadcast} className="flex flex-col gap-4">
                  <Input
                    label="Announcement Title"
                    placeholder="e.g., Semester Registration & Examination Dates"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    required
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-muted-foreground mb-1.5">Target Audience</label>
                      <select
                        value={annAudience}
                        onChange={(e) => setAnnAudience(e.target.value as any)}
                        className="w-full h-11 px-3 rounded-xl border border-input bg-surface text-sm text-foreground"
                      >
                        <option value="ALL">All Campus Community</option>
                        <option value="STUDENTS">Students Only</option>
                        <option value="FACULTY">Instructors Only</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-muted-foreground mb-1.5">Priority</label>
                      <select
                        value={annPriority}
                        onChange={(e) => setAnnPriority(e.target.value as any)}
                        className="w-full h-11 px-3 rounded-xl border border-input bg-surface text-sm text-foreground"
                      >
                        <option value="NORMAL">Normal</option>
                        <option value="URGENT">Urgent</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-muted-foreground mb-1.5">Message Content *</label>
                    <textarea
                      rows={4}
                      value={annContent}
                      onChange={(e) => setAnnContent(e.target.value)}
                      placeholder="Write institutional message..."
                      className="w-full p-3 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                      required
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" isLoading={isSubmittingAnn}>
                      {isSubmittingAnn ? 'Publishing...' : 'Publish to Organization'}
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </>
        )}

        {/* Course Review Modal */}
        <Modal
          isOpen={isReviewModalOpen}
          onClose={() => setIsReviewModalOpen(false)}
          title={reviewAction === 'APPROVE' ? 'Approve & Publish Course' : 'Request Course Revisions'}
          subtitle={selectedCourse?.title}
          maxWidth={520}
        >
          <form onSubmit={handleCourseReviewSubmit} className="flex flex-col gap-4">
            <Input
              label="Evaluation Notes"
              placeholder="Provide remarks for the course instructor..."
              value={reviewRemarks}
              onChange={(e) => setReviewRemarks(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setIsReviewModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant={reviewAction === 'APPROVE' ? 'primary' : 'danger'} isLoading={isSubmittingReview}>
                Confirm {reviewAction === 'APPROVE' ? 'Approval' : 'Rejection'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Exam Review Preview Modal */}
        <ExamReviewPreviewModal
          isOpen={!!previewExam}
          assessment={previewExam}
          onClose={() => setPreviewExam(null)}
          canApproveOrReject={previewExam?.status === 'PENDING_REVIEW'}
          canPublishApproved={previewExam?.status === 'APPROVED'}
          onApprove={async (examId) => {
            if (typeof api.reviewAssessment !== 'function') return;
            await api.reviewAssessment(examId, { decision: 'APPROVE' });
            showToast({ title: 'Examination Approved', description: 'Ready to publish.', tone: 'success' });
            setPreviewExam(null);
            await loadOrganizationData();
          }}
          onReject={async (examId, reason) => {
            if (typeof api.reviewAssessment !== 'function') return;
            await api.reviewAssessment(examId, { decision: 'REJECT', reason });
            showToast({ title: 'Examination Returned', description: 'Rejection reason recorded.', tone: 'warning' });
            setPreviewExam(null);
            await loadOrganizationData();
          }}
          onPublishApproved={async (examId) => {
            if (typeof api.publishApprovedAssessment !== 'function') return;
            await api.publishApprovedAssessment(examId);
            showToast({ title: 'Examination Published', description: 'Students can now access this exam.', tone: 'success' });
            setPreviewExam(null);
            await loadOrganizationData();
          }}
        />
      </main>
      <AccountSettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
};
