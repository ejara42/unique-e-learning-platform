import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { OnboardingGuide } from '../components/common/OnboardingGuide';
import { AccountSettingsModal } from '../components/common/AccountSettingsModal';
import { InstructorApplicationCard } from '../components/instructor/InstructorApplicationCard';
import { IEnrollment, ICourse, ILiveSession, ICertificate, IAssessment } from '../types';
import { formatCoursePrice, getNextIncompleteLessonId } from '../lib/utils';
import { buildLinkedInCertificationUrl, copyCertificateVerifyLink } from '../lib/certificates';
import { toast } from 'sonner';
import {
  BookOpen,
  CheckCircle2,
  Award,
  Play,
  Star,
  ArrowRight,
  Clock,
  Video,
  ShieldCheck,
  Calendar,
  Lock,
  Compass,
  Download,
  Settings,
  Activity,
  UserCheck,
  ExternalLink,
  Copy,
} from 'lucide-react';
import { Button, StatCard, Badge, Breadcrumbs, ProgressBar, TextReveal, StaggerReveal, StaggerItem } from '../components/ui';

export const LearnerDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, openCourse, openLesson, setCurrentPage, openLiveClass, startExam } = useApp();
  const [enrollments, setEnrollments] = useState<IEnrollment[]>([]);
  const [liveSessions, setLiveSessions] = useState<ILiveSession[]>([]);
  const [certificates, setCertificates] = useState<ICertificate[]>([]);
  const [recommended, setRecommended] = useState<ICourse[]>([]);
  const [pendingAssessments, setPendingAssessments] = useState<Array<IAssessment & { courseTitle?: string }>>([]);
  const [courseFilter, setCourseFilter] = useState<'all' | 'in-progress' | 'completed'>('all');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [downloadingCertCode, setDownloadingCertCode] = useState<string | null>(null);

  const handleDownloadCertificate = async (certCode: string) => {
    setDownloadingCertCode(certCode);
    try {
      const blob = await api.downloadCertificatePdf(certCode);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${certCode}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success('Certificate PDF downloaded');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to download certificate PDF right now.');
    } finally {
      setDownloadingCertCode(null);
    }
  };

  useEffect(() => {
    if (currentUser?.activeRole === 'INSTRUCTOR') {
      setCurrentPage('teacher-studio');
      return;
    }
    if (currentUser?.activeRole === 'ADMIN' || currentUser?.activeRole === 'PLATFORM_ADMIN') {
      setCurrentPage('admin-dashboard');
      return;
    }

    Promise.all([
      api.getMyCourses().then(async (res) => {
        const rows = res.enrollments || [];
        setEnrollments(rows);
        if (typeof api.getAssessmentsByCourse === 'function') {
          const activeRows = rows.filter(
            (e) => e.courseId && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
          );
          const assessmentResults = await Promise.all(
            activeRows.slice(0, 6).map(async (enr) => {
              const aRes = await api.getAssessmentsByCourse(enr.courseId).catch(() => ({ assessments: [] as IAssessment[] }));
              return (aRes.assessments || [])
                .filter((a) => !a.status || a.status === 'PUBLISHED')
                .map((a) => ({ ...a, courseTitle: enr.course?.title }));
            })
          );
          setPendingAssessments(assessmentResults.flat().slice(0, 6));
        }
      }).catch(() => setEnrollments([])),
      api.getLiveSessions().then((res) => setLiveSessions(res.sessions || [])).catch(() => setLiveSessions([])),
      api.getCertificates().then((res) => setCertificates(res.certificates || [])).catch(() => setCertificates([])),
      api.getCourses().then((res) => setRecommended((res.courses || []).slice(0, 3))).catch(() => setRecommended([])),
    ]).finally(() => setIsLoading(false));
  }, [currentUser, setCurrentPage]);

  const enrolledCount = enrollments.length;
  const completedCount = enrollments.filter((e) => e.status === 'COMPLETED' || (e.progressPercentage || 0) >= 100).length;
  const inProgressCount = enrolledCount - completedCount;
  const totalLessonsCompleted = enrollments.reduce(
    (sum, e) => sum + (Array.isArray(e.completedLessonIds) ? e.completedLessonIds.length : 0),
    0
  );
  const avgProgressPct =
    enrolledCount > 0
      ? Math.round(
          enrollments.reduce((sum, e) => sum + Math.min(100, Math.max(0, e.progressPercentage || 0)), 0) /
            enrolledCount
        )
      : 0;
  const filteredEnrollments = enrollments.filter((e) => {
    const isCompleted = e.status === 'COMPLETED' || (e.progressPercentage || 0) >= 100;
    if (courseFilter === 'completed') return isCompleted;
    if (courseFilter === 'in-progress') return !isCompleted;
    return true;
  });
  const recentActivity = React.useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      timestamp: string;
      type: 'certificate' | 'completion' | 'enrollment';
      courseId?: string;
      certCode?: string;
    }> = [];

    certificates.forEach((cert) => {
      items.push({
        id: `act-cert-${cert.id}`,
        title: `Credential Earned: ${cert.courseTitle}`,
        detail: `${cert.gradePercentage}% score • ${cert.certificateNumber}`,
        timestamp: cert.issueDate,
        type: 'certificate',
        certCode: cert.certificateNumber,
      });
    });

    enrollments.forEach((enr) => {
      const courseTitle = enr.course?.title || 'Enrolled Course';
      if (enr.completedAt) {
        items.push({
          id: `act-done-${enr.id}`,
          title: `Completed ${courseTitle}`,
          detail: typeof enr.finalGrade === 'number' ? `Final grade: ${enr.finalGrade}%` : '100% curriculum completed',
          timestamp: enr.completedAt,
          type: 'completion',
          courseId: enr.course?.id,
        });
      } else if (enr.enrolledAt) {
        const lessonsDone = Array.isArray(enr.completedLessonIds) ? enr.completedLessonIds.length : 0;
        items.push({
          id: `act-enr-${enr.id}`,
          title: `Enrolled in ${courseTitle}`,
          detail: `${Math.min(100, Math.max(0, enr.progressPercentage || 0))}% progress • ${lessonsDone} lesson${lessonsDone === 1 ? '' : 's'} completed`,
          timestamp: enr.enrolledAt,
          type: 'enrollment',
          courseId: enr.course?.id,
        });
      }
    });

    return items
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 5);
  }, [enrollments, certificates]);
  const resumeEnrollment =
    enrollments.find((e) => e.course && e.status !== 'COMPLETED' && (e.progressPercentage || 0) < 100) ||
    enrollments.find((e) => Boolean(e.course));

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background text-foreground transition-colors duration-200">
      {/* Sidebar Navigation */}
      <Sidebar />

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px]">
        <Breadcrumbs
          items={[
            { label: 'Platform', onClick: () => setCurrentPage('landing') },
            { label: 'Student Dashboard' },
          ]}
        />

        {/* Architectural Workspace Header */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden flex flex-wrap justify-between items-start gap-4 mb-7 p-6 sm:p-7 rounded-2xl border border-border border-l-4 border-l-blue-600 ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] bg-card shadow-xs"
        >
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 text-blue-700 dark:text-sky-300 bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/30 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-2.5">
              <ShieldCheck size={14} />
              <span>Learner Workspace</span>
            </div>
            <TextReveal
              as="h1"
              inView={false}
              delay={0.08}
              duration={1.15}
              className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight m-0"
            >
              Welcome back, {currentUser?.fullName || 'Scholar'}
            </TextReveal>
            <TextReveal
              as="p"
              inView={false}
              delay={0.22}
              duration={1.05}
              className="text-muted-foreground text-sm mt-1.5 max-w-2xl leading-relaxed"
            >
              Track courseware progress, join scheduled live lectures, and download your earned PDF certificates.
            </TextReveal>
          </div>

          <div className="relative z-10 flex flex-wrap gap-2.5">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setCurrentPage('my-courses')}
              icon={<BookOpen size={15} />}
            >
              My Enrollments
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
              onClick={() => {
                document.getElementById('my-certificates')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              icon={<Award size={15} />}
            >
              My Certificates
            </Button>
          </div>
        </motion.div>

        <OnboardingGuide
          enrolledCount={enrolledCount}
          completedCount={completedCount}
          onOpenProfileSettings={() => setSettingsOpen(true)}
          onJumpToCatalog={() => {
            setCurrentPage('landing');
            window.setTimeout(() => {
              document.getElementById('course-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 60);
          }}
        />

        {/* 4 Metric Summary Cards (Alternating Left/Right Smooth Reveal) */}
        <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8" staggerDelay={0.14}>
          <StaggerItem index={0}>
            <StatCard
              label="Enrolled Courses"
              value={enrolledCount}
              subtext="Active in portfolio"
              icon={<BookOpen size={20} />}
              color="indigo"
            />
          </StaggerItem>
          <StaggerItem index={1}>
            <StatCard
              label="In Progress"
              value={inProgressCount}
              subtext={`${totalLessonsCompleted} lessons completed`}
              icon={<Clock size={20} />}
              color="primary"
            />
          </StaggerItem>
          <StaggerItem index={2}>
            <StatCard
              label="Completed Curricula"
              value={completedCount}
              subtext="Graduated programs"
              icon={<CheckCircle2 size={20} />}
              color="teal"
            />
          </StaggerItem>
          <StaggerItem index={3}>
            <StatCard
              label="Verified Credentials"
              value={certificates.length || completedCount}
              subtext="SHA-256 stamped certificates"
              icon={<Award size={20} />}
              color="purple"
            />
          </StaggerItem>
        </StaggerReveal>

        {/* Personalized Up-Next Focus Banner when Learner Has Multiple Courses */}
        {!isLoading && enrollments.length > 1 && resumeEnrollment?.course && (
          <div className="mb-8 rounded-2xl bg-gradient-to-r from-[#07152E] via-[#102B50] to-[#174A75] text-white p-5 sm:p-6 border border-slate-700/60 shadow-elevated flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-200 text-[10px] font-extrabold uppercase tracking-wider">
                <Play size={11} />
                <span>Up Next in Your Curriculum</span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight truncate m-0">
                {resumeEnrollment.course.title}
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-200">
                <span className="font-semibold text-cyan-300">{resumeEnrollment.course.category}</span>
                {resumeEnrollment.course.institutionName && (
                  <span>• {resumeEnrollment.course.institutionName}</span>
                )}
                <span className="tabular-nums font-bold text-white">
                  {Math.min(100, Math.max(0, resumeEnrollment.progressPercentage || 0))}% Complete
                </span>
                <span className="text-sky-200/80">• Portfolio Avg: {avgProgressPct}%</span>
              </div>
            </div>
            <Button
              variant="teal"
              size="lg"
              onClick={() => openCourse(resumeEnrollment.course!.id)}
              rightIcon={<ArrowRight size={16} />}
              className="shrink-0"
            >
              Resume Curriculum
            </Button>
          </div>
        )}

        {/* 2-Column Responsive Workspace Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.6fr)] gap-6 items-start">
          {/* Main Learning Track Column */}
          <div className="flex flex-col gap-7 min-w-0">
            {/* Continue Learning Section */}
            <section className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-soft">
              <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
                <div>
                  <h2 className="text-lg font-extrabold text-foreground m-0">
                    Continue Learning
                  </h2>
                  <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 m-0">
                    Resume your current active courses and completed assignments.
                  </p>
                </div>
                {enrollments.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center p-1 rounded-xl bg-muted border border-border">
                      {(
                        [
                          { id: 'all', label: `All (${enrolledCount})` },
                          { id: 'in-progress', label: `Active (${inProgressCount})` },
                          { id: 'completed', label: `Completed (${completedCount})` },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setCourseFilter(pill.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                            courseFilter === pill.id
                              ? 'bg-card text-[#2563EB] dark:text-sky-300 shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentPage('my-courses')}
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-sky-400 hover:text-blue-800 font-bold text-xs sm:text-sm bg-transparent border-0 cursor-pointer"
                    >
                      <span>View all enrollments</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                )}
              </div>

              {isLoading ? (
                <div className="flex flex-col gap-4">
                  {[1, 2].map((i) => (
                    <div
                      key={i}
                      data-testid="enrollment-skeleton"
                      className="border border-border rounded-xl p-4 flex items-center gap-4 bg-card animate-pulse"
                    >
                      <div className="w-16 h-16 rounded-xl bg-muted shrink-0" />
                      <div className="flex-1 flex flex-col gap-2">
                        <div className="w-[30%] h-3.5 bg-muted rounded" />
                        <div className="w-[60%] h-4 bg-muted rounded" />
                        <div className="w-[40%] h-3 bg-muted rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredEnrollments.length === 0 ? (
                <div className="py-10 px-5 text-center bg-surface-subtle rounded-xl border border-dashed border-border">
                  <BookOpen size={36} className="text-muted-foreground mx-auto mb-3" />
                  <h3 className="text-base font-bold text-foreground mb-1">
                    {enrollments.length === 0 ? 'No active enrollments found' : 'No courses match this filter'}
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto mb-4">
                    {enrollments.length === 0
                      ? 'Browse our multi-tier course catalog to register for secondary high school, college, university, or vocational coursework.'
                      : 'Try selecting All enrollments or browse the marketplace catalog for more courses.'}
                  </p>
                  {enrollments.length === 0 ? (
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => setCurrentPage('landing')}
                      icon={<Compass size={15} />}
                    >
                      Browse Catalog
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setCourseFilter('all')}
                    >
                      Show All Enrollments
                    </Button>
                  )}
                </div>
              ) : (
                <StaggerReveal className="flex flex-col gap-4" staggerDelay={0.14}>
                  {filteredEnrollments.map((enr, idx) => {
                    const course = enr.course;
                    if (!course) return null;
                    const isCompleted = enr.status === 'COMPLETED' || (enr.progressPercentage || 0) >= 100;
                    const pct = Math.min(100, Math.max(0, enr.progressPercentage || 0));

                    return (
                      <StaggerItem key={enr.id} index={idx}>
                        <div className="border border-border hover:border-blue-300/80 dark:hover:border-sky-500/40 card-hover-lift rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 flex-wrap bg-card shadow-xs">
                          <div className="flex items-center gap-3.5 min-w-[220px] flex-1">
                            {course.thumbnailUrl ? (
                              <img
                                src={course.thumbnailUrl}
                                alt=""
                                className="w-16 h-16 rounded-xl object-cover shrink-0 border border-border shadow-xs"
                              />
                            ) : (
                              <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-blue-600/15 to-cyan-500/15 border border-border flex items-center justify-center text-blue-700 dark:text-sky-300 shrink-0">
                                <BookOpen size={22} />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[11px] font-extrabold text-blue-700 dark:text-sky-400 uppercase tracking-wider">
                                  {course.category}
                                </span>
                                {isCompleted && (
                                  <Badge variant="verified" size="sm">Completed</Badge>
                                )}
                              </div>
                              <h3 className="text-sm sm:text-base font-bold text-foreground mt-0.5 mb-1.5 truncate">
                                {course.title}
                              </h3>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                <Clock size={12} />
                                <span>{isCompleted ? 'Curriculum Completed' : `${pct}% completed`}</span>
                                {course.instructorName && (
                                  <>
                                    <span>•</span>
                                    <span className="inline-flex items-center gap-1">
                                      <UserCheck size={12} />
                                      <span>{course.instructorName}</span>
                                    </span>
                                  </>
                                )}
                                {course.institutionName && (
                                  <>
                                    <span>•</span>
                                    <span>{course.institutionName}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Progress Meter & Action */}
                          <div className="flex items-center gap-3 min-w-[220px] justify-end ml-auto flex-wrap">
                            <div className="w-32">
                              <ProgressBar
                                value={pct}
                                label="Progress"
                                showValue
                                size="sm"
                                tone={isCompleted ? 'emerald' : 'gradient'}
                              />
                            </div>

                            {!isCompleted && getNextIncompleteLessonId(course, enr.completedLessonIds) && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  (openLesson as (lessonId: string, courseId?: string) => void)(
                                    getNextIncompleteLessonId(course, enr.completedLessonIds)!,
                                    course.id
                                  )
                                }
                              >
                                Resume Lesson
                              </Button>
                            )}

                            <Button
                              variant={isCompleted ? 'secondary' : 'primary'}
                              size="md"
                              onClick={() => openCourse(course.id)}
                              icon={<Play size={14} />}
                            >
                              {isCompleted ? 'Review' : 'Continue'}
                            </Button>
                          </div>
                        </div>
                      </StaggerItem>
                    );
                  })}
                </StaggerReveal>
              )}
            </section>

            {/* Upcoming Live Sessions & Lectures */}
            <section className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs">
              <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-foreground m-0">
                    Live Synchronous Classrooms
                  </h2>
                  <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 m-0">
                    Interactive WebRTC cloud lectures scheduled with your faculty.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setCurrentPage('live-classroom')}
                  icon={<Video size={14} />}
                >
                  Join Stage
                </Button>
              </div>

              {liveSessions.length === 0 ? (
                <div className="py-7 px-5 text-center bg-surface-subtle rounded-xl border border-dashed border-border text-xs sm:text-sm text-muted-foreground">
                  No live sessions currently scheduled. You will be notified when your instructor begins a broadcast.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {liveSessions.map((sess) => (
                    <div
                      key={sess.id}
                      className="border border-border rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:border-blue-300/60 dark:hover:border-sky-500/40 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            sess.status === 'LIVE'
                              ? 'bg-red-500/10 text-red-500'
                              : 'bg-muted text-foreground'
                          }`}
                        >
                          <Video size={18} />
                        </div>
                        <div>
                          <div className="font-bold text-sm text-foreground">
                            {sess.title}
                          </div>
                          <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2 mt-0.5">
                            <Calendar size={12} />
                            <span>{new Date(sess.scheduledStartTime).toLocaleString()}</span>
                            <span>•</span>
                            <span>Instructor: {sess.instructorName}</span>
                          </div>
                        </div>
                      </div>

                      <Button
                        variant={sess.status === 'LIVE' ? 'primary' : 'secondary'}
                        size="md"
                        onClick={() => openLiveClass(sess.id)}
                      >
                        {sess.status === 'LIVE' ? 'Join Live Now' : 'Room Details'}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Pending Assessments & Examinations */}
            {pendingAssessments.length > 0 && (
              <section className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs">
                <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-foreground m-0">
                      Course Assessments &amp; Quizzes
                    </h2>
                    <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 m-0">
                      Quizzes, midterms, and certificate examinations linked to your enrolled courses.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2.5">
                  {pendingAssessments.map((assess) => (
                    <div
                      key={assess.id}
                      className="border border-border rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-surface-subtle"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-foreground truncate">{assess.title}</div>
                        <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2 mt-0.5">
                          {assess.courseTitle && <span>{assess.courseTitle}</span>}
                          <span>• {assess.type.replace('_', ' ')}</span>
                          <span>• {assess.durationMinutes} min</span>
                          <span>• Pass: {assess.passingScorePct}%</span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => startExam(assess.id)}
                      >
                        Open Exam
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Recommended Programs */}
            {recommended.length > 0 && (
              <section className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs">
                <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-foreground m-0">
                      Recommended Curricula
                    </h2>
                    <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 m-0">
                      Quality-reviewed courses relevant to your learning path.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentPage('landing')}
                    className="inline-flex items-center gap-1 text-blue-700 dark:text-sky-400 hover:text-[#2563EB] dark:hover:text-sky-300 font-bold text-xs sm:text-sm bg-transparent border-0 cursor-pointer transition-colors"
                  >
                    <span>Browse catalog</span>
                    <ArrowRight size={13} />
                  </button>
                </div>

                <StaggerReveal key={`rec-${recommended.length}`} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" staggerDelay={0.14}>
                  {recommended.map((course, idx) => (
                    <StaggerItem key={course.id} index={idx}>
                    <div
                      onClick={() => openCourse(course.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openCourse(course.id);
                        }
                      }}
                      className="border border-border hover:border-[#2563EB]/70 dark:hover:border-sky-400/70 card-hover-lift rounded-xl overflow-hidden cursor-pointer bg-surface group"
                    >
                      <img
                        src={course.thumbnailUrl}
                        alt={course.title}
                        className="w-full h-28 object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                      <div className="p-3">
                        <div className="text-[11px] font-bold text-blue-700 dark:text-sky-400 uppercase tracking-wider">
                          {course.category}
                        </div>
                        <h4 className="text-sm font-bold text-foreground mt-1 mb-2 truncate">
                          {course.title}
                        </h4>
                        <div className="flex items-center justify-between text-xs">
                          {Number(course.ratingCount) > 0 && Number(course.rating) > 0 ? (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                              <Star size={12} className="fill-amber-500 text-amber-500" />
                              <span>{Number(course.rating).toFixed(1)}</span>
                            </span>
                          ) : (
                            <span className="text-muted-foreground font-semibold">
                              {course.level || 'All Levels'}
                            </span>
                          )}
                          <span className="font-extrabold text-foreground">
                            {formatCoursePrice(course)}
                          </span>
                        </div>
                      </div>
                    </div>
                    </StaggerItem>
                  ))}
                </StaggerReveal>
              </section>
            )}
          </div>

          {/* Right Rail: My Certificates & Academic Standards */}
          <div className="flex flex-col gap-6 min-w-0">
            {/* My Certificates Dossier */}
            <div id="my-certificates" className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs scroll-mt-24">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Award size={18} className="text-blue-700 dark:text-sky-400" />
                  <h3 className="text-base font-extrabold text-foreground m-0">
                    My Certificates
                  </h3>
                </div>
                {certificates.length > 0 && (
                  <Badge variant="verified" size="sm">
                    {certificates.length} Issued
                  </Badge>
                )}
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mb-4">
                Downloadable PDF certificates are automatically issued when you complete course requirements and pass the final examination.
              </p>

              {certificates.length === 0 ? (
                <div className="py-6 px-4 text-center bg-surface-subtle rounded-xl text-xs sm:text-sm text-muted-foreground border border-dashed border-border">
                  Complete all required lessons and achieve a passing score in your final examination to unlock and download your official EduSphere certificate here.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {certificates.map((cert) => (
                    <div
                      key={cert.id}
                      className="bg-surface-subtle border border-border rounded-xl px-3.5 py-3.5"
                    >
                      <div className="flex justify-between items-start gap-2 mb-1">
                        <div className="font-bold text-sm text-foreground">
                          {cert.courseTitle}
                        </div>
                        <Badge variant="verified" size="sm">
                          {cert.gradePercentage}%
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mb-1">
                        Issued by <span className="font-semibold text-foreground">{cert.institutionName || 'EduSphere Marketplace'}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground mb-3 flex flex-wrap items-center gap-2">
                        <span>Issued {new Date(cert.issueDate).toLocaleDateString()}</span>
                        <span>•</span>
                        <code className="font-mono text-foreground">{cert.certificateNumber}</code>
                      </div>
                      <div className="flex flex-wrap gap-2 items-center">
                        <Button
                          size="sm"
                          variant="primary"
                          isLoading={downloadingCertCode === cert.certificateNumber}
                          onClick={() => void handleDownloadCertificate(cert.certificateNumber)}
                          icon={<Download size={13} />}
                        >
                          Download PDF
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => navigate(`/verify/${encodeURIComponent(cert.certificateNumber)}`)}
                          icon={<Award size={13} />}
                        >
                          View &amp; Share
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={async () => {
                            try {
                              await copyCertificateVerifyLink(cert.certificateNumber);
                              toast.success('Verification link copied.');
                            } catch {
                              toast.error('Unable to copy link from this browser.');
                            }
                          }}
                          icon={<Copy size={13} />}
                        >
                          Copy Link
                        </Button>
                        {cert.status !== 'REVOKED' && (
                          <a
                            href={buildLinkedInCertificationUrl(cert)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg text-xs font-bold border border-border bg-card hover:bg-muted text-foreground transition-colors no-underline"
                          >
                            <ExternalLink size={12} />
                            <span>LinkedIn</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Learning Activity */}
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Activity size={17} className="text-[#2563EB] dark:text-sky-400" />
                  <h3 className="text-base font-extrabold text-foreground m-0">
                    Recent Activity
                  </h3>
                </div>
                {recentActivity.length > 0 && (
                  <Badge variant="primary" size="sm">
                    {recentActivity.length}
                  </Badge>
                )}
              </div>

              {recentActivity.length === 0 ? (
                <div className="py-5 px-4 text-center bg-surface-subtle rounded-xl text-xs text-muted-foreground border border-dashed border-border">
                  Enrollments, lesson completions, and issued certificates will appear here automatically.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {recentActivity.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.certCode) void handleDownloadCertificate(item.certCode);
                        else if (item.courseId) openCourse(item.courseId);
                      }}
                      className="w-full text-left rounded-xl border border-border bg-surface-subtle hover:border-[#2563EB]/50 dark:hover:border-sky-400/50 px-3.5 py-2.5 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-bold text-foreground truncate">{item.title}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center justify-between gap-2">
                        <span className="truncate">{item.detail}</span>
                        <span className="shrink-0 tabular-nums">
                          {new Date(item.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Teach on EduSphere (Phase 2 Instructor Application) */}
            <InstructorApplicationCard />

            {/* Academic Integrity & Proctoring Telemetry Card */}
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <Lock size={16} className="text-blue-700 dark:text-sky-400" />
                <h3 className="text-sm sm:text-base font-extrabold text-foreground m-0">
                  Academic Integrity Standards
                </h3>
              </div>
              <ul className="pl-4 m-0 text-xs sm:text-sm text-muted-foreground leading-relaxed flex flex-col gap-2 list-disc">
                <li>Assessments monitor window focus and tab switches to ensure independent examination integrity.</li>
                <li>Required course materials and minimum passing benchmarks must be met before taking the final exam and receiving your diploma.</li>
                <li>Issued PDF certificates carry tamper-evident SHA-256 verification hashes and download directly from your dashboard.</li>
              </ul>
            </div>
          </div>
        </div>
      </main>
      <AccountSettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
};
