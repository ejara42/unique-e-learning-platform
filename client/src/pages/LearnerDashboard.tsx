import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { IEnrollment, ICourse, ILiveSession, ICertificate } from '../types';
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
  Compass
} from 'lucide-react';
import { Button, StatCard, Badge, Breadcrumbs, ProgressBar, TextReveal, StaggerReveal, StaggerItem } from '../components/ui';

export const LearnerDashboard: React.FC = () => {
  const { currentUser, openCourse, setCurrentPage, openVerification, openLiveClass, activeTenant } = useApp();
  const [enrollments, setEnrollments] = useState<IEnrollment[]>([]);
  const [liveSessions, setLiveSessions] = useState<ILiveSession[]>([]);
  const [certificates, setCertificates] = useState<ICertificate[]>([]);
  const [recommended, setRecommended] = useState<ICourse[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (currentUser?.activeRole === 'INSTRUCTOR') {
      setCurrentPage('teacher-studio');
      return;
    }
    if (currentUser?.activeRole === 'PLATFORM_ADMIN') {
      setCurrentPage('admin-dashboard');
      return;
    }
    if (currentUser?.activeRole === 'INSTITUTION_ADMIN') {
      setCurrentPage(currentUser.institutionalRole === 'PRINCIPAL' ? 'principal-console' : 'institution-admin');
      return;
    }

    Promise.all([
      api.getMyCourses().then((res) => setEnrollments(res.enrollments || [])).catch(() => setEnrollments([])),
      api.getLiveSessions().then((res) => setLiveSessions(res.sessions || [])).catch(() => setLiveSessions([])),
      api.getCertificates().then((res) => setCertificates(res.certificates || [])).catch(() => setCertificates([])),
      api.getCourses().then((res) => setRecommended((res.courses || []).slice(0, 3))).catch(() => setRecommended([])),
    ]).finally(() => setIsLoading(false));
  }, [currentUser, setCurrentPage]);

  const enrolledCount = enrollments.length;
  const completedCount = enrollments.filter((e) => e.status === 'COMPLETED' || (e.progressPercentage || 0) >= 100).length;
  const inProgressCount = enrolledCount - completedCount;
  const avgProgressPct =
    enrolledCount > 0
      ? Math.round(
          enrollments.reduce((sum, e) => sum + Math.min(100, Math.max(0, e.progressPercentage || 0)), 0) /
            enrolledCount
        )
      : 0;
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
          style={activeTenant?.branding?.primaryColor ? { borderLeftColor: activeTenant.branding.primaryColor } : undefined}
        >
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 text-blue-700 dark:text-sky-300 bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/30 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-2.5">
              <ShieldCheck size={14} />
              <span>{activeTenant ? `${activeTenant.name} • Learner Workspace` : 'Learner Workspace'}</span>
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
              {activeTenant?.branding?.welcomeMessage ||
                'Track courseware progress, join scheduled live lectures, and review your cryptographically verified certificates.'}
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
              variant="primary"
              size="md"
              onClick={() => openVerification('')}
              icon={<Award size={15} />}
            >
              Verify Certificate
            </Button>
          </div>
        </motion.div>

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
              subtext="Ongoing lessons"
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
                  <button
                    type="button"
                    onClick={() => setCurrentPage('my-courses')}
                    className="inline-flex items-center gap-1 text-blue-700 dark:text-sky-400 hover:text-blue-800 font-bold text-xs sm:text-sm bg-transparent border-0 cursor-pointer"
                  >
                    <span>View all enrollments</span>
                    <ArrowRight size={13} />
                  </button>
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
              ) : enrollments.length === 0 ? (
                <div className="py-10 px-5 text-center bg-surface-subtle rounded-xl border border-dashed border-border">
                  <BookOpen size={36} className="text-muted-foreground mx-auto mb-3" />
                  <h3 className="text-base font-bold text-foreground mb-1">
                    No active enrollments found
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto mb-4">
                    Browse our multi-tier course catalog to register for secondary high school, college, university, or vocational coursework.
                  </p>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => setCurrentPage('landing')}
                    icon={<Compass size={15} />}
                  >
                    Browse Catalog
                  </Button>
                </div>
              ) : (
                <StaggerReveal className="flex flex-col gap-4" staggerDelay={0.14}>
                  {enrollments.map((enr, idx) => {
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
                          <div className="flex items-center gap-4 min-w-[220px] justify-end ml-auto">
                            <div className="w-32">
                              <ProgressBar
                                value={pct}
                                label="Progress"
                                showValue
                                size="sm"
                                tone={isCompleted ? 'emerald' : 'gradient'}
                              />
                            </div>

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

            {/* Recommended Programs */}
            {recommended.length > 0 && (
              <section className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs">
                <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-foreground m-0">
                      Recommended Curricula
                    </h2>
                    <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 m-0">
                      Accredited coursework relevant to your learning path.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentPage('landing')}
                    className="inline-flex items-center gap-1 text-blue-700 dark:text-sky-400 hover:text-orange-600 dark:hover:text-orange-300 font-bold text-xs sm:text-sm bg-transparent border-0 cursor-pointer transition-colors"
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
                      className="border border-border hover:border-orange-500/70 dark:hover:border-orange-400/70 card-hover-lift rounded-xl overflow-hidden cursor-pointer bg-surface group"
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
                          <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                            <Star size={12} className="fill-amber-500 text-amber-500" />
                            <span>{course.rating.toFixed(1)}</span>
                          </span>
                          <span className="font-extrabold text-foreground">
                            {course.price === 0 ? 'Free' : `$${course.price}`}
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

          {/* Right Rail: Credentials & Compliance Dossier */}
          <div className="flex flex-col gap-6 min-w-0">
            {/* Verifiable Credentials Dossier */}
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <Award size={18} className="text-blue-700 dark:text-sky-400" />
                <h3 className="text-base font-extrabold text-foreground m-0">
                  Earned Credentials
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mb-4">
                Official certificates granted upon passing proctored assessments, cryptographically verifiable via SHA-256 hash.
              </p>

              {certificates.length === 0 ? (
                <div className="py-6 px-4 text-center bg-surface-subtle rounded-xl text-xs sm:text-sm text-muted-foreground border border-dashed border-border">
                  Complete all modules and achieve a passing score in the final assessment to earn your official certificate.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {certificates.map((cert) => (
                    <div
                      key={cert.id}
                      className="bg-surface-subtle border border-border rounded-xl px-3.5 py-3"
                    >
                      <div className="flex justify-between items-start gap-2 mb-1">
                        <div className="font-bold text-sm text-foreground">
                          {cert.courseTitle}
                        </div>
                        <Badge variant="verified" size="sm">
                          Score: {cert.gradePercentage}%
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mb-2.5">
                        Code: <code className="font-mono text-foreground">{cert.certificateNumber}</code>
                      </div>
                      <div className="flex gap-2 items-center">
                        <button
                          type="button"
                          onClick={() => openVerification(cert.certificateNumber)}
                          className="bg-blue-700 hover:bg-blue-800 border-0 rounded-lg text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 transition-colors"
                        >
                          <Award size={13} />
                          <span>Get Certificate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openVerification(cert.certificateNumber)}
                          className="bg-card hover:bg-muted border border-border rounded-lg text-foreground text-xs font-semibold cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 transition-colors"
                        >
                          <ShieldCheck size={12} />
                          <span>Verify</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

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
                <li>Minimum syllabus passing benchmark is strictly enforced before credential generation.</li>
                <li>All certificate records are permanently recorded in the institution's immutable ledger.</li>
              </ul>
            </div>

            {/* Quick Verification Lookup */}
            <div className="relative overflow-hidden bg-mesh-dark text-white rounded-2xl p-6 shadow-elevated border border-slate-800/80">
              <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern-dark opacity-40 pointer-events-none" />
              <div className="relative z-10">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold uppercase tracking-wider text-blue-300 mb-2.5">
                  <ShieldCheck size={12} />
                  <span>SHA-256 Registry</span>
                </div>
                <h4 className="text-base font-extrabold text-white mb-1.5">
                  Certificate Verification Portal
                </h4>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-4">
                  Retrieve, download, or verify credentials issued to colleagues or students by entering the code.
                </p>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => openVerification('')}
                  className="w-full"
                >
                  Get &amp; Verify Certificate
                </Button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
