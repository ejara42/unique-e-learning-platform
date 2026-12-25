import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { Sidebar } from '../components/Sidebar';
import { TenantCustomizationPanel } from '../components/admin/TenantCustomizationPanel';
import { OrgUsersEnrollmentsPanel } from '../components/admin/OrgUsersEnrollmentsPanel';
import { ExamReviewPreviewModal } from '../components/exam/ExamReviewPreviewModal';
import { ICourse, IStudentIntervention, IAssessment } from '../types';
import { cn } from '../lib/utils';
import {
  GraduationCap,
  Users,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Megaphone,
  ShieldCheck,
  Star,
  Plus,
  CheckCircle2,
  FileCheck,
  UserCheck,
  Palette,
  ClipboardCheck,
  Eye,
} from 'lucide-react';
import { Button, StatCard, Badge, Modal, Input, EmptyState, DashboardSkeleton, ErrorState, ToastViewport, useToast, Breadcrumbs } from '../components/ui';

export const PrincipalConsolePage: React.FC = () => {
  const { currentUser } = useApp();
  const { toast, showToast, dismissToast } = useToast();
  const [overview, setOverview] = useState<any | null>(null);
  const [coursesQueue, setCoursesQueue] = useState<ICourse[]>([]);
  const [examQueue, setExamQueue] = useState<IAssessment[]>([]);
  const [previewExam, setPreviewExam] = useState<IAssessment | null>(null);
  const [isExamReviewBusy, setIsExamReviewBusy] = useState(false);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [atRiskStudents, setAtRiskStudents] = useState<any[]>([]);
  const [interventions, setInterventions] = useState<IStudentIntervention[]>([]);

  const [activeTab, setActiveTab] = useState<'curriculum' | 'exams' | 'users' | 'faculty' | 'interventions' | 'broadcast' | 'branding'>('curriculum');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Review Modal State
  const [selectedCourse, setSelectedCourse] = useState<ICourse | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Intervention Modal State
  const [isInterventionModalOpen, setIsInterventionModalOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [interventionReason, setInterventionReason] = useState('');
  const [interventionType, setInterventionType] = useState('ACADEMIC_COUNSELING');
  const [interventionNotes, setInterventionNotes] = useState('');
  const [isSubmittingIntervention, setIsSubmittingIntervention] = useState(false);

  // Announcement Form State
  const [, setIsAnnounceModalOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annPriority, setAnnPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [annAudience, setAnnAudience] = useState<'ALL' | 'STUDENTS' | 'FACULTY'>('ALL');
  const [isSubmittingAnn, setIsSubmittingAnn] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [ovRes, curRes, exRes, tchRes, rskRes, intRes] = await Promise.all([
        api.getPrincipalOverview().catch(() => ({ overview: null })),
        api.getCurriculumReviewQueue().catch(() => ({ courses: [] })),
        typeof api.getAssessmentReviewQueue === 'function'
          ? api.getAssessmentReviewQueue().catch(() => ({ assessments: [] }))
          : Promise.resolve({ assessments: [] }),
        api.getTeacherSupervision().catch(() => ({ teachers: [] })),
        api.getAtRiskStudents().catch(() => ({ atRiskStudents: [] })),
        api.getInterventions().catch(() => ({ interventions: [] })),
      ]);

      setOverview(ovRes.overview);
      setCoursesQueue(curRes.courses || []);
      setExamQueue(exRes.assessments || []);
      setTeachers(tchRes.teachers || []);
      setAtRiskStudents(rskRes.atRiskStudents || []);
      setInterventions(intRes.interventions || []);
    } catch (err: any) {
      console.error('Error loading principal console data:', err);
      setErrorMsg(err.message || 'Failed to initialize Principal console');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;

    setIsSubmittingReview(true);
    try {
      const res = await api.reviewCurriculum(selectedCourse.id, reviewAction, reviewRemarks);
      setCoursesQueue((prev) => prev.map((c) => (c.id === selectedCourse.id ? res.course : c)));
      setIsReviewModalOpen(false);
      setSelectedCourse(null);
      setReviewRemarks('');
      await loadData();
      showToast({
        title: reviewAction === 'APPROVE' ? 'Curriculum Approved' : 'Revision Requested',
        description: `Decision recorded for "${selectedCourse.title}".`,
        tone: reviewAction === 'APPROVE' ? 'success' : 'info',
      });
    } catch (err: any) {
      showToast({
        title: 'Curriculum Review Error',
        description: err.message || 'Failed to submit review',
        tone: 'error',
      });
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleCreateIntervention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !interventionReason.trim()) return;

    setIsSubmittingIntervention(true);
    try {
      const res = await api.createIntervention({
        studentId: selectedStudentId,
        reason: interventionReason.trim(),
        interventionType,
        notes: interventionNotes.trim(),
      });
      setInterventions((prev) => [res.intervention, ...prev]);
      setIsInterventionModalOpen(false);
      setSelectedStudentId('');
      setInterventionReason('');
      setInterventionNotes('');
      showToast({
        title: 'Intervention Logged',
        description: 'Academic support case has been assigned.',
        tone: 'success',
      });
    } catch (err: any) {
      showToast({
        title: 'Intervention Error',
        description: err.message || 'Failed to create intervention record',
        tone: 'error',
      });
    } finally {
      setIsSubmittingIntervention(false);
    }
  };

  const handleResolveIntervention = async (id: string) => {
    try {
      const res = await api.resolveIntervention(id);
      setInterventions((prev) => prev.map((item) => (item.id === id ? res.intervention : item)));
      showToast({
        title: 'Intervention Resolved',
        description: 'Student case marked resolved.',
        tone: 'success',
      });
    } catch (err: any) {
      showToast({
        title: 'Resolution Failed',
        description: err.message || 'Failed to resolve intervention',
        tone: 'error',
      });
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;

    setIsSubmittingAnn(true);
    try {
      await api.postPrincipalAnnouncement({
        title: annTitle.trim(),
        content: annContent.trim(),
        priority: annPriority,
        targetAudience: annAudience,
      });
      setIsAnnounceModalOpen(false);
      setAnnTitle('');
      setAnnContent('');
      showToast({
        title: 'Announcement Broadcasted',
        description: 'Notice published across the selected institutional audience.',
        tone: 'success',
      });
    } catch (err: any) {
      showToast({
        title: 'Broadcast Failed',
        description: err.message || 'Failed to broadcast announcement',
        tone: 'error',
      });
    } finally {
      setIsSubmittingAnn(false);
    }
  };

  const selectCls =
    'w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20';

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background text-foreground transition-colors duration-200">
      <ToastViewport toast={toast} onDismiss={dismissToast} />
      <Sidebar />

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px]">
        <Breadcrumbs
          items={[
            { label: 'Institution Admin', onClick: () => {} },
            { label: 'Principal Governance' },
          ]}
        />
        {/* Principal Header */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-border border-l-4 border-l-indigo-600 ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] bg-card px-6 py-6 sm:px-7 sm:py-7 mb-7 shadow-xs flex flex-wrap justify-between items-center gap-4"
        >
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-2">
              <span className="inline-flex items-center gap-1.5 bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 text-blue-700 dark:text-sky-300 px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase">
                <GraduationCap size={14} /> Institution Admin &amp; Governance
              </span>
              <span className="text-xs text-muted-foreground font-semibold">
                {overview?.academicTerm || 'Academic Year 2026/2027'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight m-0">
              Academic Governance &amp; Leadership Console
            </h1>
            <p className="text-muted-foreground text-xs sm:text-sm mt-1.5 mb-0">
              Dedicated Institution Admin dashboard for organization branding, user enrollments, course &amp; exam approvals, and academic interventions.
            </p>
          </div>

          <div className="flex gap-2.5">
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setActiveTab('broadcast');
                setIsAnnounceModalOpen(true);
              }}
              leftIcon={<Megaphone size={16} />}
            >
              Broadcast School Announcement
            </Button>
          </div>
        </motion.div>

        {/* Executive Stat Cards */}
        {isLoading ? (
          <DashboardSkeleton />
        ) : errorMsg ? (
          <ErrorState title="Console Error" message={errorMsg} onRetry={loadData} />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
              <StatCard
                label="Curriculum Approvals"
                value={overview?.pendingApprovals ?? coursesQueue.filter((c) => c.approvalStatus !== 'APPROVED').length}
                subtext="Pending Principal Review"
                icon={<FileCheck size={20} />}
                trendText="Quality Gate Active"
                color="indigo"
              />
              <StatCard
                label="Faculty Instructors"
                value={overview?.totalTeachers ?? teachers.length}
                subtext="Supervised Faculty Members"
                icon={<UserCheck size={20} />}
                trendText="100% Accredited"
                color="teal"
              />
              <StatCard
                label="At-Risk Alerts"
                value={atRiskStudents.length}
                subtext="Students Needing Guidance"
                icon={<AlertTriangle size={20} />}
                trendText="Early Warning Telemetry"
                color="warning"
              />
              <StatCard
                label="Active Interventions"
                value={interventions.filter((i) => i.status !== 'RESOLVED').length}
                subtext="Counseling Cases Open"
                icon={<ShieldCheck size={20} />}
                trendText="Academic Safety Net"
                color="teal"
              />
            </div>

            {/* Navigation Tabs */}
            <div className="flex gap-1 border-b border-border mb-6 overflow-x-auto whitespace-nowrap">
              <button
                type="button"
                onClick={() => setActiveTab('curriculum')}
                className={cn(
                  'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
                  activeTab === 'curriculum'
                    ? 'text-blue-700 dark:text-sky-400 font-bold'
                    : 'text-muted-foreground hover:text-foreground font-semibold'
                )}
              >
                <FileCheck size={16} /> Curriculum Approval ({coursesQueue.length})
                {activeTab === 'curriculum' && (
                  <motion.span
                    layoutId="principal-console-tab"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 rounded-full"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('exams')}
                className={cn(
                  'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
                  activeTab === 'exams'
                    ? 'text-blue-700 dark:text-sky-400 font-bold'
                    : 'text-muted-foreground hover:text-foreground font-semibold'
                )}
              >
                <ClipboardCheck size={16} /> Exam Approval Queue ({examQueue.length})
                {activeTab === 'exams' && (
                  <motion.span
                    layoutId="principal-console-tab"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 dark:bg-sky-400 rounded-full"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={cn(
                  'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
                  activeTab === 'users'
                    ? 'text-blue-700 dark:text-sky-400 font-bold'
                    : 'text-muted-foreground hover:text-foreground font-semibold'
                )}
              >
                <Users size={16} /> Users &amp; Enrollments
                {activeTab === 'users' && (
                  <motion.span
                    layoutId="principal-console-tab"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 dark:bg-sky-400 rounded-full"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('faculty')}
                className={cn(
                  'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
                  activeTab === 'faculty'
                    ? 'text-blue-700 dark:text-sky-400 font-bold'
                    : 'text-muted-foreground hover:text-foreground font-semibold'
                )}
              >
                <Users size={16} /> Faculty Supervision ({teachers.length})
                {activeTab === 'faculty' && (
                  <motion.span
                    layoutId="principal-console-tab"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 dark:bg-sky-400 rounded-full"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('interventions')}
                className={cn(
                  'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
                  activeTab === 'interventions'
                    ? 'text-blue-700 dark:text-sky-400 font-bold'
                    : 'text-muted-foreground hover:text-foreground font-semibold'
                )}
              >
                <AlertTriangle size={16} /> At-Risk Early Warning ({atRiskStudents.length})
                {activeTab === 'interventions' && (
                  <motion.span
                    layoutId="principal-console-tab"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 dark:bg-sky-400 rounded-full"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('broadcast')}
                className={cn(
                  'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
                  activeTab === 'broadcast'
                    ? 'text-blue-700 dark:text-sky-400 font-bold'
                    : 'text-muted-foreground hover:text-foreground font-semibold'
                )}
              >
                <Megaphone size={16} /> School Announcements
                {activeTab === 'broadcast' && (
                  <motion.span
                    layoutId="principal-console-tab"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 dark:bg-sky-400 rounded-full"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('branding')}
                className={cn(
                  'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
                  activeTab === 'branding'
                    ? 'text-blue-700 dark:text-sky-400 font-bold'
                    : 'text-muted-foreground hover:text-foreground font-semibold'
                )}
              >
                <Palette size={16} /> Branding & Portal
                {activeTab === 'branding' && (
                  <motion.span
                    layoutId="principal-console-tab"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 dark:bg-sky-400 rounded-full"
                  />
                )}
              </button>
            </div>

            {/* TAB 1: Curriculum Approval Gate */}
            {activeTab === 'curriculum' && (
              <div className="flex flex-col gap-3.5">
                {coursesQueue.length === 0 ? (
                  <EmptyState
                    icon={<FileCheck size={32} />}
                    title="No courses submitted for review"
                    description="All curriculum offerings have been inspected or no new drafts are awaiting principal sign-off."
                  />
                ) : (
                  coursesQueue.map((course) => (
                    <div
                      key={course.id}
                      className="bg-card rounded-2xl border border-border px-5 py-5 sm:px-6 flex items-center justify-between flex-wrap gap-4 shadow-xs card-hover-lift"
                    >
                      <div className="min-w-[260px]">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-bold text-blue-700 dark:text-sky-400 uppercase">
                            {course.category}
                          </span>
                          <Badge
                            variant={
                              course.approvalStatus === 'APPROVED'
                                ? 'verified'
                                : course.approvalStatus === 'REJECTED'
                                  ? 'danger'
                                  : 'pending'
                            }
                          >
                            {course.approvalStatus || 'APPROVED'}
                          </Badge>
                          {course.isPublished && <Badge variant="primary">Live in Catalog</Badge>}
                        </div>
                        <h3 className="text-base font-bold text-foreground mt-0 mb-1">
                          {course.title}
                        </h3>
                        <div className="text-xs sm:text-sm text-muted-foreground">
                          Author: {course.instructorName} • Modules: {course.modules?.length || 0} • Duration: {course.durationHours || 0} hrs
                        </div>
                        {course.approvalRemarks && (
                          <div className="text-xs text-muted-foreground italic mt-1">
                            Principal Note: "{course.approvalRemarks}"
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSelectedCourse(course);
                            setReviewAction('APPROVE');
                            setIsReviewModalOpen(true);
                          }}
                          leftIcon={<CheckCircle size={14} className="text-emerald-600" />}
                        >
                          Approve & Publish
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSelectedCourse(course);
                            setReviewAction('REJECT');
                            setIsReviewModalOpen(true);
                          }}
                          leftIcon={<XCircle size={14} className="text-red-500" />}
                        >
                          Request Revisions
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 2: Faculty Supervision */}
            {activeTab === 'faculty' && (
              <div className="flex flex-col gap-3.5">
                {teachers.length === 0 ? (
                  <EmptyState
                    icon={<Users size={32} />}
                    title="No faculty members found"
                    description="No instructors are currently assigned to this institution."
                  />
                ) : (
                  teachers.map((t) => (
                    <div
                      key={t.id}
                      className="bg-card rounded-2xl border border-border px-5 py-5 sm:px-6 flex items-center justify-between flex-wrap gap-4 shadow-xs card-hover-lift"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-base font-bold flex items-center justify-center shrink-0 shadow-xs">
                          {t.fullName?.charAt(0) || 'T'}
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-foreground mt-0 mb-0.5">
                            {t.fullName}
                          </h4>
                          <span className="text-xs sm:text-sm text-muted-foreground">
                            {t.email} • Assigned Courses: {t.coursesCount}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <span className="text-[11px] text-muted-foreground uppercase font-bold block">
                            Active Learners
                          </span>
                          <div className="text-lg font-extrabold text-foreground">
                            {t.totalEnrolledStudents}
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="text-[11px] text-muted-foreground uppercase font-bold block">
                            Student Rating
                          </span>
                          <div className="text-lg font-extrabold text-amber-500 flex items-center justify-end gap-1">
                            <Star size={16} className="fill-amber-500 text-amber-500" /> {t.averageRating}
                          </div>
                        </div>

                        <Badge variant="verified">Active Faculty</Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 3: Academic Interventions & Early Warning */}
            {activeTab === 'interventions' && (
              <div>
                <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                  <div>
                    <h3 className="text-lg font-bold text-foreground m-0">
                      At-Risk Student Early-Warning System
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 mb-0">
                      Automated telemetry flags students with low attendance or failing test marks for proactive intervention.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsInterventionModalOpen(true)}
                    leftIcon={<Plus size={14} />}
                  >
                    Log Custom Intervention
                  </Button>
                </div>

                {/* At-Risk Table */}
                <div className="bg-card rounded-2xl border border-border overflow-x-auto mb-6 shadow-xs">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-surface-subtle text-left text-xs text-muted-foreground uppercase border-b border-border">
                        <th className="py-3 px-4">Student Name</th>
                        <th className="py-3 px-4">Course</th>
                        <th className="py-3 px-4 text-center">Progress</th>
                        <th className="py-3 px-4 text-center">Risk Level</th>
                        <th className="py-3 px-4">Primary Concern</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {atRiskStudents.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-6 text-center text-muted-foreground text-sm">
                            No at-risk indicators detected. Academic performance across all cohorts is within passing tolerances.
                          </td>
                        </tr>
                      ) : (
                        atRiskStudents.map((ars, idx) => (
                          <tr key={idx} className="text-sm hover:bg-surface-subtle/60 transition-colors">
                            <td className="py-3.5 px-4 font-semibold text-foreground">
                              {ars.studentName}
                              <div className="text-xs text-muted-foreground font-normal">{ars.studentEmail}</div>
                            </td>
                            <td className="py-3.5 px-4 text-muted-foreground">{ars.courseId}</td>
                            <td className="py-3.5 px-4 text-center">{ars.progressPercentage}%</td>
                            <td className="py-3.5 px-4 text-center">
                              <Badge variant={ars.riskLevel === 'HIGH' ? 'danger' : 'pending'}>
                                {ars.riskLevel}
                              </Badge>
                            </td>
                            <td className="py-3.5 px-4 text-foreground text-xs sm:text-sm">
                              {ars.primaryReason}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setSelectedStudentId(ars.studentId);
                                  setInterventionReason(ars.primaryReason);
                                  setIsInterventionModalOpen(true);
                                }}
                              >
                                Initiate Intervention
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Existing Interventions Case List */}
                <h4 className="text-base font-bold text-foreground mb-3">
                  Active Academic Intervention Cases ({interventions.length})
                </h4>

                <div className="flex flex-col gap-2.5">
                  {interventions.map((item) => (
                    <div
                      key={item.id}
                      className="bg-card rounded-2xl border border-border px-5 py-4 flex items-center justify-between flex-wrap gap-3 shadow-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <Badge variant={item.status === 'RESOLVED' ? 'verified' : 'pending'}>
                            {item.status}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            Type: <strong>{item.interventionType.replace('_', ' ')}</strong> • Logged {new Date(item.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-foreground">
                          Student: {item.studentName} — Reason: {item.reason}
                        </div>
                        {item.notes && (
                          <div className="text-xs text-muted-foreground mt-0.5">
                            Counselor Notes: {item.notes}
                          </div>
                        )}
                      </div>

                      {item.status !== 'RESOLVED' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleResolveIntervention(item.id)}
                          leftIcon={<CheckCircle2 size={14} className="text-emerald-600" />}
                        >
                          Mark Resolved
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: Broadcast Announcement */}
            {activeTab === 'broadcast' && (
              <div className="bg-card rounded-2xl border border-border p-6 sm:p-7 max-w-2xl shadow-xs">
                <h3 className="text-xl font-extrabold text-foreground mb-2">
                  Publish Official Institutional Bulletin
                </h3>
                <p className="text-muted-foreground text-sm mb-6">
                  Broadcasting as Principal. This bulletin will be pushed directly to the dashboards and notifications of the selected audience.
                </p>

                <form onSubmit={handlePostAnnouncement} className="flex flex-col gap-4">
                  <Input
                    label="Bulletin Title *"
                    placeholder="e.g., End-of-Term Examination Schedule & Academic Policy Updates"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    required
                  />

                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                      Target Audience *
                    </label>
                    <select
                      className={selectCls}
                      value={annAudience}
                      onChange={(e) => setAnnAudience(e.target.value as any)}
                    >
                      <option value="ALL">All Campus Community (Students & Faculty)</option>
                      <option value="STUDENTS">Students & Learners Only</option>
                      <option value="FACULTY">Faculty Instructors Only</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                      Priority Level *
                    </label>
                    <select
                      className={selectCls}
                      value={annPriority}
                      onChange={(e) => setAnnPriority(e.target.value as any)}
                    >
                      <option value="NORMAL">Normal Priority</option>
                      <option value="URGENT">Urgent Action Required</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                      Bulletin Content *
                    </label>
                    <textarea
                      className="w-full px-3 py-2 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 resize-y"
                      rows={5}
                      placeholder="Write the institutional communication details here…"
                      value={annContent}
                      onChange={(e) => setAnnContent(e.target.value)}
                      required
                    />
                  </div>

                  <div className="flex justify-end mt-2">
                    <Button variant="primary" type="submit" disabled={isSubmittingAnn}>
                      {isSubmittingAnn ? 'Publishing…' : 'Publish Institutional Announcement'}
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 5: Institution Portal Branding & Subdomain Studio */}
            {activeTab === 'branding' && (
              <TenantCustomizationPanel tenantId={currentUser?.institutionId || overview?.tenantId || 'tenant-aau'} />
            )}

            {/* TAB 1B: Examination Review & Approval Queue */}
            {activeTab === 'exams' && (
              <div className="flex flex-col gap-3.5">
                {examQueue.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardCheck size={32} />}
                    title="No examinations pending approval"
                    description="All instructor-submitted exams in your organization have been reviewed."
                  />
                ) : (
                  examQueue.map((exam) => {
                    const totalMarks =
                      exam.totalMarks ??
                      (exam.questions || []).reduce((sum, q) => sum + (Number(q.points) || 0), 0);
                    return (
                      <div
                        key={exam.id}
                        className="bg-card rounded-2xl border border-border px-5 py-5 sm:px-6 flex items-center justify-between flex-wrap gap-4 shadow-xs card-hover-lift"
                      >
                        <div className="min-w-[260px]">
                          <div className="flex items-center gap-2 mb-1">
                            <Badge variant="primary" size="sm">{exam.type.replace('_', ' ')}</Badge>
                            <Badge variant={exam.status === 'APPROVED' ? 'verified' : 'pending'} size="sm">
                              {exam.status}
                            </Badge>
                            <Badge variant="neutral" size="sm">Total Marks: {totalMarks}</Badge>
                          </div>
                          <h3 className="text-base font-bold text-foreground mt-0 mb-1">{exam.title}</h3>
                          <div className="text-xs sm:text-sm text-muted-foreground">
                            {exam.questions?.length || 0} Questions • {exam.durationMinutes} min • Pass: {exam.passingScorePct}%
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2.5">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => setPreviewExam(exam)}
                            leftIcon={<Eye size={14} />}
                          >
                            Preview &amp; Review
                          </Button>
                          {exam.status === 'APPROVED' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={async () => {
                                if (typeof api.publishApprovedAssessment !== 'function') return;
                                await api.publishApprovedAssessment(exam.id);
                                await loadData();
                              }}
                              leftIcon={<CheckCircle size={14} className="text-emerald-600" />}
                            >
                              Publish
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB 1C: Organization Users & Manual Enrollments */}
            {activeTab === 'users' && (
              <OrgUsersEnrollmentsPanel defaultTenantId={currentUser?.institutionId || overview?.tenantId || ''} />
            )}

            <ExamReviewPreviewModal
              isOpen={!!previewExam}
              assessment={previewExam}
              onClose={() => setPreviewExam(null)}
              canApproveOrReject={previewExam?.status === 'PENDING_REVIEW'}
              canPublishApproved={previewExam?.status === 'APPROVED'}
              onApprove={async (examId) => {
                if (typeof api.reviewAssessment !== 'function') return;
                await api.reviewAssessment(examId, { decision: 'APPROVE' });
                setPreviewExam(null);
                await loadData();
              }}
              onReject={async (examId, reason) => {
                if (typeof api.reviewAssessment !== 'function') return;
                await api.reviewAssessment(examId, { decision: 'REJECT', reason });
                setPreviewExam(null);
                await loadData();
              }}
              onPublishApproved={async (examId) => {
                if (typeof api.publishApprovedAssessment !== 'function') return;
                await api.publishApprovedAssessment(examId);
                setPreviewExam(null);
                await loadData();
              }}
            />
          </>
        )}

        {/* MODAL 1: Curriculum Review Gate */}
        <Modal
          isOpen={isReviewModalOpen}
          onClose={() => setIsReviewModalOpen(false)}
          title={`Curriculum Gate: ${reviewAction === 'APPROVE' ? 'Approve & Publish' : 'Request Course Revisions'}`}
          subtitle={`Inspect and govern curriculum quality for "${selectedCourse?.title}".`}
          maxWidth={560}
        >
          <form onSubmit={handleReviewSubmit} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Principal Decision
              </label>
              <select
                className={selectCls}
                value={reviewAction}
                onChange={(e) => setReviewAction(e.target.value as any)}
              >
                <option value="APPROVE">Approve & Publish (Authorized for institutional catalog)</option>
                <option value="REJECT">Reject / Request Changes (Return to instructor)</option>
              </select>
            </div>

            <Input
              label="Evaluation Notes & Remarks"
              placeholder={
                reviewAction === 'APPROVE'
                  ? 'e.g., Curriculum meets all rigorous accreditation standards.'
                  : 'e.g., Module 3 requires additional assessment rubrics.'
              }
              value={reviewRemarks}
              onChange={(e) => setReviewRemarks(e.target.value)}
            />

            <div className="flex justify-end gap-2.5 mt-2">
              <Button variant="secondary" type="button" onClick={() => setIsReviewModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmittingReview}>
                {isSubmittingReview ? 'Submitting…' : 'Confirm Decision'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL 2: Academic Intervention */}
        <Modal
          isOpen={isInterventionModalOpen}
          onClose={() => setIsInterventionModalOpen(false)}
          title="Open Academic Intervention Case"
          subtitle="Log proactive educational intervention to support an at-risk learner."
          maxWidth={560}
        >
          <form onSubmit={handleCreateIntervention} className="flex flex-col gap-4">
            <Input
              label="Student ID *"
              placeholder="Enter Student ID"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              required
            />

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Intervention Strategy *
              </label>
              <select
                className={selectCls}
                value={interventionType}
                onChange={(e) => setInterventionType(e.target.value)}
              >
                <option value="ACADEMIC_COUNSELING">1-on-1 Academic Counseling</option>
                <option value="PEER_TUTORING">Peer Tutoring & Study Group Assignment</option>
                <option value="REMEDIAL_CLASS">Remedial Lesson & Exam Retake</option>
              </select>
            </div>

            <Input
              label="Reason for Intervention *"
              placeholder="e.g., Course progress below 20% and missed 3 consecutive lectures"
              value={interventionReason}
              onChange={(e) => setInterventionReason(e.target.value)}
              required
            />

            <Input
              label="Action Plan & Notes"
              placeholder="e.g., Weekly academic advising and progress review."
              value={interventionNotes}
              onChange={(e) => setInterventionNotes(e.target.value)}
            />

            <div className="flex justify-end gap-2.5 mt-2">
              <Button variant="secondary" type="button" onClick={() => setIsInterventionModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmittingIntervention}>
                {isSubmittingIntervention ? 'Saving…' : 'Open Case'}
              </Button>
            </div>
          </form>
        </Modal>
      </main>
    </div>
  );
};
