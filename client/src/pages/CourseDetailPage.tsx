import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { ICourse, IAssessment } from '../types';
import { cn, formatCoursePrice, getNextIncompleteLessonId } from '../lib/utils';
import { isDisallowedPrimaryCourse } from '../lib/courseScope';
import { useWishlist } from '../lib/wishlist';
import {
  Star,
  Clock,
  Users,
  CheckCircle,
  PlayCircle,
  ShieldCheck,
  Award,
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  Laptop,
  Lock,
  Loader2,
  Heart,
  GraduationCap,
} from 'lucide-react';
import { Button, Badge, ToastViewport, useToast, ErrorState, AuroraBackground, TextReveal } from '../components/ui';

export const CourseDetailPage: React.FC = () => {
  const { courseId: routeCourseId } = useParams<{ courseId?: string }>();
  const {
    selectedCourseId: contextCourseId,
    setSelectedCourseId,
    setCurrentPage,
    startExam,
    openLesson,
    currentUser,
    setCurrentUser,
  } = useApp();
  const effectiveCourseId = routeCourseId || contextCourseId;
  const { toast, showToast, dismissToast } = useToast();
  const [course, setCourse] = useState<ICourse | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'curriculum' | 'instructor' | 'reviews'>('overview');
  const [expandedModule, setExpandedModule] = useState<string | null>(null);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>([]);
  const [chapterProgress, setChapterProgress] = useState<Array<{ moduleId: string; quizMode?: string | null; passed?: boolean; quizTitle?: string | null }>>([]);
  const [enrollMsg, setEnrollMsg] = useState('');
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Reviews, Announcements & Assessments State
  const [reviews, setReviews] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [courseAssessments, setCourseAssessments] = useState<IAssessment[]>([]);
  const [newRating, setNewRating] = useState(5);
  const [newComment, setNewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const { isWishlisted, toggleWishlist } = useWishlist();

  useEffect(() => {
    if (effectiveCourseId && typeof setSelectedCourseId === 'function' && effectiveCourseId !== contextCourseId) {
      setSelectedCourseId(effectiveCourseId);
    }
  }, [effectiveCourseId, contextCourseId, setSelectedCourseId]);

  useEffect(() => {
    if (!effectiveCourseId) {
      setCourse(null);
      setCourseAssessments([]);
      setLoadError('No course selected.');
      setIsEnrolled(false);
      setExpandedModule(null);
      return;
    }

    let isMounted = true;

    const loadCourse = async () => {
      if (!course || course.id !== effectiveCourseId) {
        setCourse(null);
      }
      setLoadError(null);
      setEnrollMsg('');

      try {
        const [courseRes, myCoursesRes, reviewsRes, announcementsRes, assessmentsRes, chaptersRes] = await Promise.all([
          api.getCourse(effectiveCourseId),
          currentUser
            ? Promise.resolve(api.getMyCourses()).catch(() => ({ enrollments: [] as any[] }))
            : Promise.resolve({ enrollments: [] as any[] }),
          Promise.resolve(api.getCourseReviews(effectiveCourseId)).catch(() => ({ reviews: [] })),
          typeof api.getCourseAnnouncements === 'function'
            ? Promise.resolve(api.getCourseAnnouncements(effectiveCourseId)).catch(() => ({ announcements: [] }))
            : Promise.resolve({ announcements: [] }),
          api.getAssessmentsByCourse
            ? Promise.resolve(api.getAssessmentsByCourse(effectiveCourseId)).catch(() => ({ assessments: [] as IAssessment[] }))
            : Promise.resolve({ assessments: [] as IAssessment[] }),
          currentUser && typeof api.getChaptersQuizProgress === 'function'
            ? Promise.resolve(api.getChaptersQuizProgress(effectiveCourseId)).catch(() => ({ chapters: [] }))
            : Promise.resolve({ chapters: [] }),
        ]);

        if (!isMounted) return;

        if (!courseRes.course || isDisallowedPrimaryCourse(courseRes.course)) {
          setCourse(null);
          setCourseAssessments([]);
          setLoadError('Course not found or no longer offered on EduSphere.');
          return;
        }

        setCourse(courseRes.course);
        setExpandedModule(courseRes.course?.modules?.[0]?.id ?? null);
        setReviews(reviewsRes.reviews || []);
        setAnnouncements(announcementsRes?.announcements || []);
        setCourseAssessments(assessmentsRes.assessments || []);
        setChapterProgress(chaptersRes?.chapters || []);

        if (currentUser) {
          const activeEnr = myCoursesRes.enrollments?.find(
            (e: any) =>
              e.courseId === effectiveCourseId &&
              (!e.status || ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status))
          );
          setIsEnrolled(Boolean(activeEnr));
          setCompletedLessonIds(Array.isArray(activeEnr?.completedLessonIds) ? activeEnr.completedLessonIds : []);
        } else {
          setIsEnrolled(false);
          setCompletedLessonIds([]);
        }
      } catch (error: any) {
        if (!isMounted) return;
        setCourse(null);
        setLoadError(error?.message || 'Unable to load this course right now.');
      }
    };

    loadCourse();

    return () => {
      isMounted = false;
    };
  }, [effectiveCourseId, currentUser]);

  useEffect(() => {
    setThumbFailed(false);
    if (!course?.modules?.length) {
      setExpandedModule(null);
      return;
    }

    setExpandedModule((current) => {
      if (current === 'all') return 'all';
      if (current && course.modules.some((module) => module.id === current)) return current;
      return course.modules[0].id;
    });
  }, [course]);

  if (!course) {
    return (
      <>
        <ToastViewport toast={toast} onDismiss={dismissToast} />
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-10 bg-background">
          {loadError ? (
            <div className="max-w-[520px] w-full">
              <ErrorState
                title="Unable to load course"
                message={loadError}
                onRetry={() => {
                  setLoadError(null);
                  if (effectiveCourseId) {
                    api.getCourse(effectiveCourseId)
                      .then((res) => setCourse(res.course))
                      .catch((err) => setLoadError(err?.message || 'Failed to reload course'));
                  }
                }}
                retryLabel="Retry loading course"
              />
              <div className="flex justify-center mt-4">
                <Button variant="secondary" onClick={() => setCurrentPage('landing')}>
                  ← Return to Course Catalog
                </Button>
              </div>
            </div>
          ) : (
            <>
              <Loader2 className="w-9 h-9 animate-spin text-blue-600" />
              <p className="text-slate-500 text-sm font-medium">
                Loading course curriculum and syllabus...
              </p>
            </>
          )}
        </div>
      </>
    );
  }

  const handleEnroll = async () => {
    let activeUser = currentUser;
    if (!activeUser) {
      try {
        const meRes = await api.getMe();
        if (meRes?.user) {
          activeUser = meRes.user;
          setCurrentUser(activeUser);
        }
      } catch {
        // No active cookie session; send the user to sign in.
      }
    }
    if (!activeUser) {
      setCurrentPage('login');
      return;
    }
    setIsEnrolling(true);
    try {
      if (course.price && course.price > 0) {
        showToast({ title: 'Redirecting to checkout', description: 'Initializing secure Stripe checkout session...', tone: 'info' });
        const res = await api.createCheckoutSession(
          course.id,
          `${window.location.origin}/?payment=success&courseId=${course.id}`,
          `${window.location.origin}/?payment=cancelled&courseId=${course.id}`
        );
        if (res.session?.paymentUrl) {
          window.location.href = res.session.paymentUrl;
          return;
        }
      }

      await api.enroll(course.id);
      setIsEnrolled(true);
      setEnrollMsg('Successfully enrolled in course!');
      showToast({ title: 'Enrolled successfully', description: `You have successfully enrolled in ${course.title}.`, tone: 'success' });
    } catch (e: any) {
      setEnrollMsg(e.message || 'Already enrolled');
      showToast({ title: 'Enrollment notice', description: e.message || 'Enrollment request not processed.', tone: 'warning' });
    } finally {
      setIsEnrolling(false);
    }
  };

  const ensureAuthenticatedUser = async () => {
    let activeUser = currentUser;
    if (!activeUser) {
      try {
        const meRes = await api.getMe();
        if (meRes?.user) {
          activeUser = meRes.user;
          setCurrentUser(activeUser);
        }
      } catch {
        // No active cookie session; send the user to sign in.
      }
    }
    if (!activeUser) {
      setCurrentPage('login');
      return null;
    }
    return activeUser;
  };

  const completedSet = new Set(completedLessonIds);
  const passedMandatoryModuleIds = new Set(
    chapterProgress.filter((ch) => ch.passed).map((ch) => ch.moduleId)
  );
  const unmetMandatoryQuizzes = chapterProgress.filter(
    (ch) => ch.quizMode === 'MANDATORY' && !ch.passed
  );
  const remainingRequiredLessons = (course.modules || []).reduce((count, mod) => {
    const modLessons = mod.lessons || [];
    const incomplete = modLessons.filter((les: any) => {
      if (!les?.id || les.isOptional || les.required === false) return false;
      if (les.contentType === 'QUIZ' && passedMandatoryModuleIds.has(mod.id)) return false;
      return !completedSet.has(les.id);
    }).length;
    return count + incomplete;
  }, 0);
  const isFinalExamLocked =
    isEnrolled && (remainingRequiredLessons > 0 || unmetMandatoryQuizzes.length > 0);
  const finalExamLockMessage = unmetMandatoryQuizzes.length > 0
    ? `Complete and pass mandatory quiz "${unmetMandatoryQuizzes[0].quizTitle || 'Chapter Quiz'}" before taking the final examination.`
    : `Complete ${remainingRequiredLessons} remaining required lesson${remainingRequiredLessons === 1 ? '' : 's'} to unlock the final examination.`;

  const launchSpecificAssessment = async (assessmentId: string, assessmentObj?: IAssessment) => {
    const activeUser = await ensureAuthenticatedUser();
    if (!activeUser) return;
    if (
      assessmentObj?.type === 'FINAL_EXAM' &&
      assessmentObj.issueCertificate !== false &&
      isFinalExamLocked
    ) {
      showToast({
        title: 'Final Examination Locked',
        description: finalExamLockMessage,
        tone: 'warning',
      });
      return;
    }
    startExam(assessmentId);
  };

  const handleLaunchCourseExam = async () => {
    const activeUser = await ensureAuthenticatedUser();
    if (!activeUser) return;
    if (!course) return;
    if (courseAssessments.length > 0) {
      const target = courseAssessments[0];
      if (target.type === 'FINAL_EXAM' && target.issueCertificate !== false && isFinalExamLocked) {
        showToast({
          title: 'Final Examination Locked',
          description: finalExamLockMessage,
          tone: 'warning',
        });
        return;
      }
      startExam(target.id);
      return;
    }
    try {
      const res = await api.getAssessmentByCourse(course.id);
      if (res?.assessment?.id) {
        startExam(res.assessment.id);
        return;
      }
    } catch {
      // ignore
    }
    showToast({
      title: 'No Examination Available',
      description: 'The faculty instructor has not yet authored an assessment for this curriculum.',
      tone: 'info',
    });
  };

  const totalLessons = course.modules?.reduce((acc, m) => acc + (m.lessons?.length || 0), 0) || 0;
  const isOwnCourse = Boolean(currentUser?.id && course.instructorId && course.instructorId === currentUser.id);
  const nextIncompleteLessonId = getNextIncompleteLessonId(course, completedLessonIds);

  return (
    <>
      <ToastViewport toast={toast} onDismiss={dismissToast} />
      <div className="bg-background min-h-screen pb-20 text-foreground transition-colors duration-200">
        {/* Elevated Obsidian-Navy Academic Course Hero with Aurora Atmosphere */}
        <AuroraBackground variant="auth" showGrid className="border-b border-slate-800/90 py-10 sm:py-14 px-4 sm:px-6">
          <div className="relative z-10 max-w-[1240px] mx-auto">
            {/* Back Navigation Breadcrumb */}
            <button
              type="button"
              onClick={() => setCurrentPage('landing')}
              className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl px-3.5 py-2 text-slate-100 cursor-pointer mb-6 text-xs font-semibold transition-colors backdrop-blur-sm"
            >
              <ArrowLeft size={14} /> Back to Catalog
            </button>

            <div className="lg:max-w-[calc(100%-392px)]">
              {/* Category & Level Badges */}
              <div className="flex items-center gap-2 flex-wrap mb-4">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-[11px] font-bold uppercase tracking-wider">
                  {course.category}
                </span>

                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-slate-200 text-xs font-semibold">
                  {course.level}
                </span>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-bold">
                  <ShieldCheck size={13} className="text-emerald-300" />
                  Quality-Reviewed Course
                </span>
              </div>

              {/* Title & Tagline */}
              <TextReveal
                as="h1"
                inView={false}
                delay={0.08}
                duration={1.15}
                className="text-2xl sm:text-4xl lg:text-[2.6rem] font-extrabold text-white leading-[1.12] tracking-tight mb-3.5"
              >
                {course.title}
              </TextReveal>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6 max-w-3xl">
                {course.subtitle || course.tagline}
              </p>

              {/* Metrics Bar */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs sm:text-sm text-slate-300 pt-5 border-t border-white/10">
                {(course.ratingCount > 0 || reviews.length > 0) && Number(course.rating) > 0 && (
                  <div className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                    <Star size={15} className="fill-amber-400 text-amber-400" />
                    <span>{Number(course.rating).toFixed(1)}</span>
                    <span className="text-slate-400 font-medium">
                      ({course.ratingCount || reviews.length} evaluations)
                    </span>
                  </div>
                )}

                {Number(course.enrolledCount) > 0 && (
                  <div className="inline-flex items-center gap-1.5">
                    <Users size={15} className="text-[#14B8A6]" />
                    <span>{course.enrolledCount.toLocaleString()} Enrolled</span>
                  </div>
                )}

                {Number(course.durationHours) > 0 && (
                  <div className="inline-flex items-center gap-1.5">
                    <Clock size={15} className="text-blue-400" />
                    <span>{course.durationHours} Hours Self-Paced</span>
                  </div>
                )}

                {course.completionCriteria?.issueCertificate !== false && (
                  <div className="inline-flex items-center gap-1.5">
                    <Award size={15} className="text-[#14B8A6]" />
                    <span>Verifiable Digital Certificate</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </AuroraBackground>

        {/* Main Body Layout with Responsive Columns */}
        <div className="max-w-[1240px] mx-auto mt-8 px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-8 items-start">
            {/* Left Column: Segmented Tabs & Content */}
            <div className="min-w-0">
              {/* Tabs Navigation with Animated Underline */}
              <div className="flex gap-1 border-b border-border mb-7 overflow-x-auto">
                {(['overview', 'curriculum', 'instructor', 'reviews'] as const).map((tab) => {
                  const isActive = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={cn(
                        'relative px-4 py-3 bg-transparent text-sm capitalize cursor-pointer whitespace-nowrap transition-colors',
                        isActive
                          ? 'text-blue-700 dark:text-sky-400 font-bold'
                          : 'text-muted-foreground hover:text-foreground font-semibold'
                      )}
                    >
                      {tab}
                      {isActive && (
                        <motion.span
                          layoutId="course-detail-tab-underline"
                          transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                          className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 dark:bg-sky-400 rounded-full"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-col gap-6"
                >
                  {/* Description Card */}
                  <div className="bg-card border border-border rounded-2xl p-6 shadow-xs">
                    <h3 className="text-lg font-extrabold text-foreground mb-2.5">
                      Course Syllabus Overview
                    </h3>
                    <p className="text-muted-foreground leading-relaxed text-sm sm:text-base m-0">
                      {course.description}
                    </p>
                  </div>

                  {/* Key Features Chips */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="flex items-center gap-3 p-4 bg-card rounded-xl border border-border shadow-xs card-hover-lift">
                      <div className="p-2 rounded-lg bg-surface-subtle text-blue-700 dark:text-sky-400 shrink-0">
                        <Clock size={18} />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-foreground">Self-Paced Learning</div>
                        <div className="text-xs text-muted-foreground">Learn on your schedule</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-4 bg-card rounded-xl border border-border shadow-xs card-hover-lift">
                      <div className="p-2 rounded-lg bg-surface-subtle text-emerald-600 dark:text-emerald-400 shrink-0">
                        <Award size={18} />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-foreground">Verifiable Credential</div>
                        <div className="text-xs text-muted-foreground">Cryptographic SHA-256 seal</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-4 bg-card rounded-xl border border-border shadow-xs card-hover-lift">
                      <div className="p-2 rounded-lg bg-surface-subtle text-foreground shrink-0">
                        <Laptop size={18} />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-foreground">Multi-Device Access</div>
                        <div className="text-xs text-muted-foreground">Mobile, desktop & tablet</div>
                      </div>
                    </div>
                  </div>

                  {/* What You'll Learn Grid */}
                  <div className="bg-card border border-border rounded-2xl p-6 shadow-xs">
                    <h3 className="text-lg font-extrabold text-foreground mb-4">
                      Target Competencies & Learning Outcomes
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {course.learningOutcomes?.map((outcome, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-2.5 p-3 bg-surface-subtle rounded-xl border border-border"
                        >
                          <CheckCircle size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                          <span className="text-foreground text-sm leading-relaxed font-medium">
                            {outcome}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Requirements & Target Audience (when provided on marketplace courses) */}
                  {((course.requirements && course.requirements.length > 0) ||
                    (course.targetAudience && course.targetAudience.length > 0)) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {course.requirements && course.requirements.length > 0 && (
                        <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
                          <h4 className="text-sm font-extrabold text-foreground mb-2.5">Prerequisites &amp; Requirements</h4>
                          <ul className="pl-4 m-0 space-y-1.5 text-xs sm:text-sm text-muted-foreground list-disc">
                            {course.requirements.map((reqItem, rIdx) => (
                              <li key={rIdx}>{reqItem}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {course.targetAudience && course.targetAudience.length > 0 && (
                        <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
                          <h4 className="text-sm font-extrabold text-foreground mb-2.5">Who This Course Is For</h4>
                          <ul className="pl-4 m-0 space-y-1.5 text-xs sm:text-sm text-muted-foreground list-disc">
                            {course.targetAudience.map((audItem, aIdx) => (
                              <li key={aIdx}>{audItem}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Course Announcements Preview */}
                  {announcements.length > 0 && (
                    <div className="bg-card border border-border rounded-2xl p-6 shadow-xs">
                      <h3 className="text-base font-extrabold text-foreground mb-3">
                        Instructor Announcements
                      </h3>
                      <div className="space-y-3">
                        {announcements.slice(0, 3).map((ann: any) => (
                          <div key={ann.id} className="rounded-xl bg-surface-subtle border border-border p-3.5">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-bold text-sm text-foreground">{ann.title}</span>
                              {ann.createdAt && (
                                <span className="text-[11px] text-muted-foreground">
                                  {new Date(ann.createdAt).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm text-muted-foreground m-0">{ann.content}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {/* TAB 2: CURRICULUM */}
              {activeTab === 'curriculum' && (
                <div>
                  <div className="flex justify-between items-center mb-4 flex-wrap gap-3">
                    <div>
                      <h3 className="text-lg font-extrabold text-foreground m-0">
                        Structured Curriculum
                      </h3>
                      <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 m-0">
                        {course.modules?.length || 0} Modules • {totalLessons} Lessons total
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setExpandedModule((current) => (current === 'all' ? null : 'all'));
                      }}
                      className="bg-transparent border-0 text-blue-700 hover:text-blue-800 font-bold text-xs sm:text-sm cursor-pointer"
                    >
                      {expandedModule === 'all' ? 'Collapse All' : 'Expand All'}
                    </button>
                  </div>

                  <div className="flex flex-col gap-3.5">
                    {course.modules?.map((module, mIdx) => {
                      const isExpanded = expandedModule === 'all' || expandedModule === module.id;
                      const chapterAssessments = courseAssessments.filter(
                        (a) => a.moduleId && a.moduleId === module.id
                      );
                      return (
                        <div
                          key={module.id}
                          className="bg-card rounded-xl border border-border overflow-hidden shadow-xs"
                        >
                          {/* Module Header Bar */}
                          <div
                            onClick={() =>
                              setExpandedModule((current) => {
                                if (current === 'all') return module.id;
                                return isExpanded ? null : module.id;
                              })
                            }
                            className={cn(
                              'px-4 py-3.5 flex justify-between items-center cursor-pointer font-bold select-none transition-colors',
                              isExpanded ? 'bg-surface-subtle' : 'bg-card hover:bg-surface-subtle/70'
                            )}
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="w-6 h-6 rounded-md bg-muted text-foreground flex items-center justify-center shrink-0">
                                {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                              </div>
                              <span className="text-sm sm:text-base text-foreground">
                                Module {mIdx + 1}: {module.title}
                              </span>
                            </div>

                            <div className="flex items-center gap-2.5 text-xs text-muted-foreground font-semibold">
                              {module.estimatedMinutes && (
                                <span className="bg-muted text-foreground px-2 py-0.5 rounded-full">
                                  ~{module.estimatedMinutes} min
                                </span>
                              )}
                              <span>
                                {module.lessons.length} {module.lessons.length === 1 ? 'lesson' : 'lessons'}
                              </span>
                            </div>
                          </div>

                          {/* Chapter Overview, Learning Objectives & Lessons Accordion Body */}
                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.2 }}
                                className="px-4 pb-3.5 pt-2 bg-card border-t border-border divide-y divide-border overflow-hidden"
                              >
                                {(module.description || (module.learningObjectives && module.learningObjectives.length > 0)) && (
                                  <div className="py-3 bg-indigo-50/40 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/25 rounded-xl px-3.5 mb-2">
                                    {module.description && (
                                      <p className="text-xs sm:text-sm text-foreground/90 leading-relaxed m-0 mb-2">
                                        {module.description}
                                      </p>
                                    )}
                                    {module.learningObjectives && module.learningObjectives.length > 0 && (
                                      <div>
                                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-300 mb-1">
                                          Chapter Learning Objectives
                                        </div>
                                        <ul className="m-0 pl-4 list-disc text-xs text-muted-foreground space-y-1">
                                          {module.learningObjectives.map((obj, oIdx) => (
                                            <li key={oIdx}>{obj}</li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {module.lessons.map((lesson) => {
                                  const canOpenLesson = isEnrolled || Boolean(lesson.isFreePreview);
                                  return (
                                    <div
                                      key={lesson.id}
                                      className="flex justify-between items-center py-3 text-sm flex-wrap gap-3"
                                    >
                                      <div className="flex items-center gap-2.5">
                                        {!canOpenLesson ? (
                                          <Lock size={15} className="text-muted-foreground shrink-0" />
                                        ) : lesson.contentType === 'QUIZ' ? (
                                          <ShieldCheck size={16} className="text-blue-700 dark:text-sky-400 shrink-0" />
                                        ) : (
                                          <PlayCircle size={16} className="text-blue-700 dark:text-sky-400 shrink-0" />
                                        )}
                                        <span className={cn('font-semibold', canOpenLesson ? 'text-foreground' : 'text-muted-foreground')}>
                                          {lesson.title}
                                        </span>
                                        {lesson.isFreePreview && (
                                          <Badge variant="verified" size="sm">
                                            Preview
                                          </Badge>
                                        )}
                                        {!canOpenLesson && (
                                          <Badge variant="neutral" size="sm">
                                            Enrolled Only
                                          </Badge>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-3">
                                        <span className="text-muted-foreground text-xs font-medium tabular-nums">
                                          {lesson.durationMinutes} min
                                        </span>

                                        {lesson.contentType === 'QUIZ' ? (
                                          <Button
                                            size="sm"
                                            variant="primary"
                                            onClick={() => {
                                              if (!isEnrolled) {
                                                showToast({
                                                  title: 'Enrollment Required',
                                                  description: 'Enroll in this course to unlock chapter quizzes and exams.',
                                                  tone: 'warning',
                                                });
                                                return;
                                              }
                                              handleLaunchCourseExam();
                                            }}
                                          >
                                            Take Exam
                                          </Button>
                                        ) : canOpenLesson ? (
                                          <Button
                                            size="sm"
                                            variant="secondary"
                                            onClick={() => (openLesson as (lessonId: string, courseId?: string) => void)(lesson.id, course.id)}
                                          >
                                            Watch
                                          </Button>
                                        ) : (
                                          <Button
                                            size="sm"
                                            variant="secondary"
                                            onClick={() =>
                                              showToast({
                                                title: 'Access Denied — Enrollment Required',
                                                description: 'Enroll in this course to access protected videos and lessons.',
                                                tone: 'warning',
                                              })
                                            }
                                            icon={<Lock size={12} />}
                                          >
                                            Locked
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}

                                {chapterAssessments.map((assess) => (
                                  <div
                                    key={assess.id}
                                    className="flex justify-between items-center py-3 px-2 bg-blue-50/40 dark:bg-blue-500/10 rounded-lg text-sm flex-wrap gap-3"
                                  >
                                    <div className="flex items-center gap-2">
                                      <ShieldCheck size={16} className="text-indigo-700 dark:text-sky-400 shrink-0" />
                                      <div>
                                        <div className="font-bold text-foreground text-xs sm:text-sm">
                                          Chapter Quiz: {assess.title}
                                        </div>
                                        <div className="text-[11px] text-muted-foreground">
                                          {assess.quizMode || 'GRADED'} • {assess.durationMinutes} min • Pass: {assess.passingScorePct}%
                                        </div>
                                      </div>
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      onClick={() => {
                                        if (!isEnrolled) {
                                          showToast({
                                            title: 'Enrollment Required',
                                            description: 'Please enroll in this course before taking chapter quizzes.',
                                            tone: 'warning',
                                          });
                                          return;
                                        }
                                        launchSpecificAssessment(assess.id);
                                      }}
                                    >
                                      {isEnrolled ? 'Take Chapter Quiz' : 'Enroll to Unlock'}
                                    </Button>
                                  </div>
                                ))}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: INSTRUCTOR */}
              {activeTab === 'instructor' && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="bg-card border border-border rounded-2xl p-7 shadow-soft"
                >
                  <div className="flex gap-5 items-center flex-wrap">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-slate-900 to-blue-900 text-white text-xl font-extrabold flex items-center justify-center shadow-sm shrink-0">
                      {(course.instructorName || 'F').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-sky-400 mb-1">
                        Lead Faculty Instructor
                      </div>
                      <h3 className="text-xl font-extrabold text-foreground m-0">
                        {course.instructorName}
                      </h3>
                      {course.institutionName && (
                        <p className="text-muted-foreground text-sm mt-1 mb-0">
                          {course.institutionName}
                        </p>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 4: REVIEWS (WEB-10) */}
              {activeTab === 'reviews' && (
                <div className="bg-card border border-border rounded-2xl p-6 sm:p-7 shadow-xs">
                  <div className="flex items-center gap-5 mb-6 flex-wrap">
                    <div className="text-4xl font-extrabold text-foreground leading-none tabular-nums">
                      {(course.ratingCount > 0 || reviews.length > 0) && Number(course.rating) > 0
                        ? Number(course.rating).toFixed(1)
                        : '—'}
                    </div>
                    <div>
                      <div className="flex gap-1 text-amber-500 mb-1">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            size={18}
                            className={
                              (course.ratingCount > 0 || reviews.length > 0) && i < Math.round(course.rating || 0)
                                ? 'fill-amber-500 text-amber-500'
                                : 'text-amber-500/40'
                            }
                          />
                        ))}
                      </div>
                      <div className="text-xs sm:text-sm text-muted-foreground">
                        {(course.ratingCount > 0 || reviews.length > 0)
                          ? `Overall Course Rating • Based on ${course.ratingCount || reviews.length} verified evaluations`
                          : 'Overall Course Rating • No verified evaluations yet'}
                      </div>
                    </div>
                  </div>

                  {/* Submit Review Form (Enrolled Students Only) */}
                  {isEnrolled && (
                    <div className="bg-surface-subtle p-4 sm:p-5 rounded-xl border border-border mb-6">
                      <h4 className="font-bold text-foreground text-sm mb-1">
                        Submit Your Course Evaluation
                      </h4>
                      <p className="text-xs sm:text-sm text-muted-foreground mb-3">
                        Share your feedback to assist fellow scholars in evaluating syllabus quality.
                      </p>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!newComment.trim()) return;
                          setIsSubmittingReview(true);
                          try {
                            const res = await api.submitCourseReview(course.id, newRating, newComment.trim());
                            setReviews([res.review, ...reviews]);
                            setNewComment('');
                            showToast({ title: 'Review published', description: 'Thank you for evaluating this curriculum!', tone: 'success' });
                          } catch (err: any) {
                            showToast({ title: 'Submission failed', description: err.message, tone: 'error' });
                          } finally {
                            setIsSubmittingReview(false);
                          }
                        }}
                      >
                        <div className="flex items-center gap-2.5 mb-2.5">
                          <span className="text-xs font-semibold text-foreground">Your Rating:</span>
                          <div className="flex gap-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setNewRating(star)}
                                className="bg-transparent border-0 cursor-pointer p-0.5"
                              >
                                <Star
                                  size={18}
                                  className={star <= newRating ? 'fill-amber-500 text-amber-500' : 'text-amber-500'}
                                />
                              </button>
                            ))}
                          </div>
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{newRating} / 5 Stars</span>
                        </div>

                        <textarea
                          rows={3}
                          required
                          value={newComment}
                          onChange={(e) => setNewComment(e.target.value)}
                          placeholder="Write feedback regarding lesson quality, interactive labs, and instruction clarity..."
                          className="w-full px-3 py-2 rounded-lg border border-input bg-surface text-sm text-foreground mb-2.5 resize-y outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                        />

                        <Button variant="primary" size="sm" type="submit" disabled={isSubmittingReview}>
                          {isSubmittingReview ? 'Publishing...' : 'Publish Review'}
                        </Button>
                      </form>
                    </div>
                  )}

                  {/* Reviews List */}
                  <div className="flex flex-col gap-4 border-t border-border pt-4">
                    {reviews.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border bg-surface-subtle/70 px-4 py-6 text-center">
                        <div className="font-bold text-sm text-foreground mb-1">
                          No learner reviews published yet
                        </div>
                        <p className="text-xs sm:text-sm text-muted-foreground m-0 max-w-md mx-auto">
                          Verified evaluations appear here once enrolled scholars submit feedback on course depth and clarity.
                        </p>
                      </div>
                    ) : (
                      reviews.map((rev: any) => (
                        <div key={rev.id || rev._id} className="border-b border-border pb-3.5 last:border-b-0 last:pb-0">
                          <div className="flex justify-between items-center mb-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-foreground">
                                {rev.userName}
                              </span>
                              <div className="flex gap-0.5">
                                {[...Array(rev.rating || 5)].map((_, i) => (
                                  <Star key={i} size={13} className="fill-amber-500 text-amber-500" />
                                ))}
                              </div>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {new Date(rev.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-sm text-foreground/90 leading-relaxed m-0">
                            "{rev.comment}"
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Sticky Hero-Overlap Enrollment Card */}
            <div className="lg:sticky lg:top-24 lg:-mt-44 relative z-20 bg-card border border-border rounded-3xl p-5 sm:p-6 shadow-elevated">
              <div className="relative rounded-2xl overflow-hidden mb-4 border border-border bg-gradient-to-br from-[#172554] via-[#1E3A8A] to-[#14B8A6]">
                {course.thumbnailUrl && !thumbFailed ? (
                  <img
                    src={course.thumbnailUrl}
                    alt={course.title}
                    onError={() => setThumbFailed(true)}
                    className="w-full h-44 object-cover block"
                  />
                ) : (
                  <div className="w-full h-44 flex flex-col items-center justify-center text-white gap-2">
                    <GraduationCap size={40} className="text-teal-200" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sky-100">
                      {course.category}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  aria-pressed={isWishlisted(course.id)}
                  aria-label={isWishlisted(course.id) ? `Remove ${course.title} from wishlist` : `Save ${course.title} to wishlist`}
                  onClick={() => {
                    const added = toggleWishlist(course.id);
                    showToast({
                      title: added ? 'Saved to wishlist' : 'Removed from wishlist',
                      description: added ? `"${course.title}" is bookmarked in your catalog.` : `"${course.title}" removed from saved courses.`,
                      tone: 'info',
                    });
                  }}
                  className={cn(
                    'absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md border transition-all cursor-pointer',
                    isWishlisted(course.id)
                      ? 'bg-rose-500 text-white border-rose-400 shadow-sm'
                      : 'bg-slate-950/65 hover:bg-slate-950/85 text-white border-white/25'
                  )}
                >
                  <Heart size={16} className={isWishlisted(course.id) ? 'fill-white' : ''} />
                </button>
              </div>

              <div className="mb-3.5">
                <div className="text-xs text-muted-foreground font-bold uppercase tracking-wider">
                  {course.institutionName ? 'Offered by' : 'Instructor'}
                </div>
                <div className="text-base font-bold text-foreground mt-0.5">
                  {course.institutionName || course.instructorName || 'EduSphere Instructor'}
                </div>
              </div>

              <div className="flex justify-between items-baseline py-3 border-y border-border mb-3.5">
                <span className="text-muted-foreground text-sm font-semibold">Tuition</span>
                <span className="font-extrabold text-foreground text-2xl tracking-tight">
                  {formatCoursePrice(course)}
                </span>
              </div>

              <div className="grid gap-2 pb-3.5">
                {(() => {
                  const criteria = course.completionCriteria;
                  const certEnabled = criteria?.issueCertificate !== false;
                  const highlights: string[] = [
                    totalLessons > 0
                      ? `${totalLessons} structured ${totalLessons === 1 ? 'lesson' : 'lessons'} across ${course.modules.length} ${course.modules.length === 1 ? 'module' : 'modules'}`
                      : 'Structured curriculum with verifiable milestones',
                    certEnabled
                      ? criteria?.requireFinalExam === false
                        ? 'Certificate on completing required coursework & quizzes'
                        : 'Certificate on passing required final examination'
                      : 'Self-paced access (no certificate issued)',
                    'Responsive learning on mobile, tablet, and desktop',
                  ];
                  return highlights.map((item) => (
                    <div
                      key={item}
                      className="flex items-center gap-2 text-xs text-muted-foreground leading-snug"
                    >
                      <CheckCircle size={14} className="text-[#14B8A6] shrink-0" />
                      <span>{item}</span>
                    </div>
                  ));
                })()}
              </div>

              {enrollMsg && (
                <div className="bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 px-3 py-2 rounded-lg text-xs font-semibold mb-3 flex items-center gap-1.5">
                  <CheckCircle size={15} className="text-emerald-800 dark:text-emerald-300 shrink-0" />
                  <span>{enrollMsg}</span>
                </div>
              )}

              {isOwnCourse ? (
                <div className="space-y-2">
                  <div className="rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 px-3 py-2 text-xs text-blue-800 dark:text-sky-200 font-medium">
                    You are the instructor of this course. Preview lessons in Studio rather than enrolling.
                  </div>
                  <Button
                    onClick={() => setCurrentPage('teacher-studio')}
                    variant="primary"
                    size="md"
                    className="w-full justify-center"
                  >
                    Open in Instructor Studio
                  </Button>
                </div>
              ) : isEnrolled ? (
                <div className="space-y-2">
                  {nextIncompleteLessonId ? (
                    <>
                      <Button
                        onClick={() => (openLesson as (lessonId: string, courseId?: string) => void)(nextIncompleteLessonId, course.id)}
                        variant="primary"
                        size="md"
                        className="w-full justify-center"
                        icon={<PlayCircle size={15} />}
                      >
                        Continue Learning
                      </Button>
                      <Button
                        onClick={() => setCurrentPage('my-courses')}
                        variant="secondary"
                        size="sm"
                        className="w-full justify-center"
                      >
                        Go to My Courses
                      </Button>
                    </>
                  ) : (
                    <Button
                      onClick={() => setCurrentPage('my-courses')}
                      variant="primary"
                      size="md"
                      className="w-full justify-center"
                    >
                      Go to My Courses
                    </Button>
                  )}
                </div>
              ) : (
                <Button
                  onClick={handleEnroll}
                  variant="primary"
                  size="md"
                  isLoading={isEnrolling}
                  className="w-full justify-center"
                >
                  Enroll Now
                </Button>
              )}

              <Button
                onClick={handleLaunchCourseExam}
                variant="secondary"
                size="md"
                className="w-full mt-2 justify-center"
                disabled={courseAssessments[0]?.type === 'FINAL_EXAM' && courseAssessments[0]?.issueCertificate !== false && isFinalExamLocked}
                icon={
                  courseAssessments[0]?.type === 'FINAL_EXAM' && courseAssessments[0]?.issueCertificate !== false && isFinalExamLocked
                    ? <Lock size={15} />
                    : <ShieldCheck size={15} />
                }
              >
                {courseAssessments[0]?.type === 'FINAL_EXAM' && courseAssessments[0]?.issueCertificate !== false && isFinalExamLocked
                  ? 'Complete Coursework to Unlock Final Exam'
                  : courseAssessments[0]?.title
                    ? `Start ${courseAssessments[0].title}`
                    : 'Take Course Assessment'}
              </Button>

              {isFinalExamLocked && courseAssessments.some((a) => a.type === 'FINAL_EXAM' && a.issueCertificate !== false) && (
                <div className="mt-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300 leading-snug">
                  {finalExamLockMessage}
                </div>
              )}

              {courseAssessments.length > 0 && (
                <div className="mt-4 pt-3.5 border-t border-border flex flex-col gap-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
                    Course Exams &amp; Quizzes ({courseAssessments.length})
                  </div>
                  {courseAssessments.map((assess) => {
                    const lockedForUser =
                      assess.type === 'FINAL_EXAM' && assess.issueCertificate !== false && isFinalExamLocked;
                    return (
                    <div
                      key={assess.id}
                      className="rounded-xl border border-border bg-surface-subtle p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-foreground truncate">
                          {assess.title}
                        </div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                          <span>{assess.type.replace('_', ' ')}</span>
                          <span>•</span>
                          <span>{assess.durationMinutes}m</span>
                          {assess.issueCertificate !== false && (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">• Certificate</span>
                          )}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={lockedForUser ? 'secondary' : 'primary'}
                        disabled={lockedForUser}
                        onClick={() => launchSpecificAssessment(assess.id, assess)}
                        className="shrink-0 text-xs"
                        icon={lockedForUser ? <Lock size={12} /> : undefined}
                      >
                        {lockedForUser ? 'Locked' : 'Start'}
                      </Button>
                    </div>
                  );
                  })}
                </div>
              )}

              <div className="flex items-center justify-center gap-1.5 mt-3.5 text-xs text-muted-foreground">
                <Lock size={12} className="text-muted-foreground" />
                <span>EduSphere Marketplace verified checkout</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
