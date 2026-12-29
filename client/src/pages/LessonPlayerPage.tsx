import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  MonitorPlay,
  PlayCircle,
  ShieldCheck,
  ChevronRight,
  ChevronLeft,
  Maximize2,
  Minimize2,
  Sparkles,
  Download,
  Share2,
  Volume2,
  Award,
  Video,
  Lock,
  Target,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, getApiBaseUrl, getSessionToken } from '../api';
import { AiTutorPanel } from '../components/ai/AiTutorPanel';
import { ICourse, ILesson } from '../types';
import { Skeleton } from '../components/ui/Skeleton';
import { ProgressBar } from '../components/ui';
import { cn } from '../lib/utils';
import { isDisallowedPrimaryCourse } from '../lib/courseScope';

export const LessonPlayerPage: React.FC = () => {
  const {
    selectedCourseId,
    selectedLessonId,
    setSelectedLessonId,
    setCurrentPage,
    startExam,
    currentUser,
  } = useApp();

  const resolvedCourseId = useMemo(() => {
    if (selectedCourseId) return selectedCourseId;
    if (typeof window !== 'undefined') {
      const fromQuery = new URLSearchParams(window.location.search).get('courseId')?.trim();
      if (fromQuery) return fromQuery;
      try {
        return sessionStorage.getItem('edusphere_active_course_id');
      } catch {
        return null;
      }
    }
    return null;
  }, [selectedCourseId]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const autoCompletedRef = useRef<Set<string>>(new Set());
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [completedLessons, setCompletedLessons] = useState<Record<string, boolean>>({});
  const [isTheaterMode, setIsTheaterMode] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'notes' | 'resources' | 'announcements'>('overview');
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [isStudioPreview, setIsStudioPreview] = useState<boolean>(false);
  const [personalNote, setPersonalNote] = useState<string>('');
  const [noteSavedAt, setNoteSavedAt] = useState<string | null>(null);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);
  const [chapterQuizStatuses, setChapterQuizStatuses] = useState<
    Record<
      string,
      {
        locked?: boolean;
        lockReason?: string;
        quizId?: string | null;
        quizTitle?: string | null;
        quizMode?: string | null;
        passed?: boolean;
        attemptsUsed?: number;
        maxAttempts?: number;
        bestScorePct?: number | null;
      }
    >
  >({});

  // TanStack Query for caching and instant updates (enrollment-protected learn endpoint first)
  const { data: courseData, isLoading } = useQuery({
    queryKey: ['course-detail', resolvedCourseId],
    queryFn: async () => {
      if (!resolvedCourseId) return null;
      setAccessDeniedMessage(null);
      try {
        if (typeof api.getCourseProtectedLearn === 'function') {
          const learnRes = await api.getCourseProtectedLearn(resolvedCourseId);
          if (learnRes.course && isDisallowedPrimaryCourse(learnRes.course)) {
            setAccessDeniedMessage('This course is no longer offered on EduSphere.');
            return null;
          }
          const previewMode = Boolean(
            learnRes.studioPreview ||
            (currentUser?.id && learnRes.course?.instructorId === currentUser.id && !learnRes.enrollment)
          );
          setIsStudioPreview(previewMode);
          if (Array.isArray(learnRes.enrollment?.completedLessonIds)) {
            const hydratedMap: Record<string, boolean> = {};
            learnRes.enrollment.completedLessonIds.forEach((lid) => {
              if (lid) hydratedMap[lid] = true;
            });
            setCompletedLessons((prev) => ({ ...hydratedMap, ...prev }));
          }
          return learnRes.course;
        }
        const res = await api.getCourse(resolvedCourseId);
        if (res.course && isDisallowedPrimaryCourse(res.course)) {
          setAccessDeniedMessage('This course is no longer offered on EduSphere.');
          return null;
        }
        setIsStudioPreview(Boolean(currentUser?.id && res.course?.instructorId === currentUser.id));
        return res.course;
      } catch (err: any) {
        const msg = err?.message || 'Active course enrollment required.';
        if (/enroll|access denied|forbidden|403/i.test(msg)) {
          setAccessDeniedMessage(msg);
          return null;
        }
        const fallbackRes = await api.getCourse(resolvedCourseId);
        return fallbackRes.course;
      }
    },
    enabled: Boolean(resolvedCourseId),
    staleTime: 60_000,
    retry: false,
  });

  const course = courseData ?? null;

  useEffect(() => {
    if (!resolvedCourseId || !course) return;
    if (typeof api.getCourseAnnouncements === 'function') {
      api.getCourseAnnouncements(resolvedCourseId)
        .then((res) => setAnnouncements(res?.announcements || []))
        .catch(() => setAnnouncements([]));
    }
    if (typeof api.getChaptersQuizProgress !== 'function') return;
    api
      .getChaptersQuizProgress(resolvedCourseId)
      .then((res) => {
        const map: Record<string, any> = {};
        (res?.chapters || []).forEach((ch: any) => {
          const nested = ch?.quiz;
          map[ch.moduleId] = {
            ...ch,
            quizId: ch.quizId ?? nested?.id ?? null,
            quizTitle: ch.quizTitle ?? nested?.title ?? null,
            quizMode: ch.quizMode ?? nested?.quizMode ?? null,
            passed: ch.passed ?? nested?.passed ?? false,
            attemptsUsed: ch.attemptsUsed ?? nested?.attemptsUsed ?? 0,
            maxAttempts: ch.maxAttempts ?? nested?.maxAttempts ?? 3,
            bestScorePct: ch.bestScorePct ?? nested?.bestScorePct ?? null,
            lockReason:
              ch.lockReason ??
              (ch.locked
                ? 'Complete and pass the mandatory quiz in the previous chapter to unlock this chapter.'
                : undefined),
          };
        });
        setChapterQuizStatuses(map);
      })
      .catch(() => undefined);
  }, [resolvedCourseId, course?.id]);

  const lessons: ILesson[] = useMemo(() => {
    if (!course) return [];
    return (course.modules || []).flatMap(module => module.lessons || []);
  }, [course]);

  const lesson = useMemo<ILesson | null>(() => {
    if (!course || !selectedLessonId) {
      return lessons[0] ?? null;
    }

    for (const module of course.modules || []) {
      const found = module.lessons?.find(item => item.id === selectedLessonId);
      if (found) return found;
    }

    return lessons[0] ?? null;
  }, [course, selectedLessonId, lessons]);

  const activeModule = useMemo(() => {
    if (!course || !lesson) return course?.modules?.[0] ?? null;
    return (
      (course.modules || []).find((m) => (m.lessons || []).some((l) => l.id === lesson.id)) ??
      course.modules?.[0] ??
      null
    );
  }, [course, lesson]);

  const moduleByLessonId = useMemo(() => {
    const map: Record<string, string> = {};
    (course?.modules || []).forEach((m) => {
      (m.lessons || []).forEach((l) => {
        if (m.id) map[l.id] = m.id;
      });
    });
    return map;
  }, [course]);

  useEffect(() => {
    if (!resolvedCourseId || !lesson?.id) {
      setPersonalNote('');
      setNoteSavedAt(null);
      return;
    }
    try {
      const saved = localStorage.getItem(`edusphere_lesson_notes_${resolvedCourseId}_${lesson.id}`) || '';
      setPersonalNote(saved);
      setNoteSavedAt(null);
    } catch {
      setPersonalNote('');
    }
  }, [resolvedCourseId, lesson?.id]);

  const handlePersonalNoteChange = (nextText: string) => {
    setPersonalNote(nextText);
    if (!resolvedCourseId || !lesson?.id) return;
    try {
      localStorage.setItem(`edusphere_lesson_notes_${resolvedCourseId}_${lesson.id}`, nextText);
      setNoteSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } catch {
      // ignore storage quota restrictions
    }
  };

  // Auto-mark reading (DOCUMENT) lessons once viewed; VIDEO completes onEnded or explicit button, QUIZ on assessment completion
  useEffect(() => {
    if (!resolvedCourseId || !lesson || accessDeniedMessage || isStudioPreview) return;
    if (lesson.contentType !== 'DOCUMENT') return;
    if (completedLessons[lesson.id]) return;

    const attemptKey = `${resolvedCourseId}:${lesson.id}`;
    if (autoCompletedRef.current.has(attemptKey)) return;
    autoCompletedRef.current.add(attemptKey);

    api.updateProgress(resolvedCourseId, lesson.id)
      .then(() => {
        setCompletedLessons(prev => ({ ...prev, [lesson.id]: true }));
      })
      .catch(() => {
        // Keep locked or denied lessons unmarked on backend failure
      });
  }, [resolvedCourseId, lesson?.id, lesson?.contentType, accessDeniedMessage, isStudioPreview]);

  const lessonIndex = Math.max(0, lessons.findIndex(item => item.id === lesson?.id));
  const completedCount = lessons.filter(item => completedLessons[item.id]).length;
  const progressPercent = lessons.length ? (completedCount / lessons.length) * 100 : 0;
  const previousLesson = lessonIndex > 0 ? lessons[lessonIndex - 1] : null;
  const nextLesson = lessonIndex < lessons.length - 1 ? lessons[lessonIndex + 1] : null;

  const isTargetLessonLocked = (target: ILesson | null): string | null => {
    if (!target) return null;
    const modId = moduleByLessonId[target.id];
    const status = modId ? chapterQuizStatuses[modId] : undefined;
    if (status?.locked) {
      return status.lockReason || 'Complete the mandatory quiz in the previous chapter to unlock this chapter.';
    }
    return null;
  };

  const handleNavigateLesson = (target: ILesson | null) => {
    if (!target) return;
    const lockMsg = isTargetLessonLocked(target);
    if (lockMsg) {
      toast.error(lockMsg);
      return;
    }
    setSelectedLessonId(target.id);
  };

  const handleVideoEnded = () => {
    if (isStudioPreview) {
      toast.info('Instructor Studio Preview: progress and certificates are not recorded.');
      return;
    }
    if (resolvedCourseId && lesson && !completedLessons[lesson.id]) {
      api.updateProgress(resolvedCourseId, lesson.id)
        .then((res) => {
          setCompletedLessons(prev => ({ ...prev, [lesson.id]: true }));
          const pct = Number(res?.enrollment?.progressPercentage || 0);
          if (pct >= 100 || res?.enrollment?.status === 'COMPLETED') {
            toast.success('Course lessons completed! Final examination is unlocked.', {
              description: `${course?.title || 'Course'} reached 100% lesson progress.`,
            });
          } else {
            toast.success('Lesson marked complete! Ready for next topic.', {
              description: lesson.title,
            });
          }
        })
        .catch((err: any) => {
          toast.error(err?.message || 'Unable to mark lesson complete.');
        });
    }
  };

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, lesson?.id]);

  const isVideo = lesson?.contentType === 'VIDEO';
  const rawVideoUrl =
    (lesson as any)?.videoUrl ||
    (lesson as any)?.hlsUrl ||
    (isVideo ? lesson?.contentUrl : undefined);
  const isHlsStream = typeof rawVideoUrl === 'string' && /\.m3u8(\?|$)/i.test(rawVideoUrl);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !rawVideoUrl || !isHlsStream) return;

    let cancelled = false;
    let hls: import('hls.js').default | null = null;

    if (typeof videoEl.canPlayType === 'function' && videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.src = rawVideoUrl;
      return;
    }

    void import('hls.js').then(({ default: Hls }) => {
      if (cancelled || !videoRef.current || !Hls.isSupported()) return;
      hls = new Hls({
        enableWorker: true,
        xhrSetup: (xhr, url) => {
          const apiBase = getApiBaseUrl();
          const isApiEndpoint =
            url.startsWith('/') ||
            url.includes('/api/media/') ||
            (apiBase.startsWith('http') && url.startsWith(apiBase));
          if (isApiEndpoint) {
            xhr.withCredentials = true;
            const token = getSessionToken();
            if (token) {
              xhr.setRequestHeader('Authorization', `Bearer ${token}`);
            }
          }
        },
      });
      hls.loadSource(rawVideoUrl);
      hls.attachMedia(videoRef.current);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls?.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls?.recoverMediaError();
          } else {
            toast.error('Adaptive video stream encountered a playback error.');
          }
        }
      });
    });

    return () => {
      cancelled = true;
      if (hls) {
        hls.destroy();
      }
    };
  }, [rawVideoUrl, isHlsStream, lesson?.id]);

  const handleStartExam = async () => {
    if (!course?.id) return;
    try {
      const res = await api.getAssessmentByCourse(course.id);
      if (res?.assessment?.id) {
        startExam(res.assessment.id);
        return;
      }
    } catch {
      // ignore
    }
    toast.error('No examination has been authored for this course yet.');
  };

  if (accessDeniedMessage) {
    return (
      <div className="min-h-screen bg-slate-950 text-white p-6 flex items-center justify-center">
        <div className="max-w-lg w-full rounded-3xl bg-slate-900 border border-red-500/40 p-8 text-center shadow-2xl space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold text-white m-0">Course Access Restricted</h1>
          <p className="text-sm text-slate-300 leading-relaxed m-0">
            {accessDeniedMessage}
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => setCurrentPage('course-detail')}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer border-0"
            >
              Return to Course &amp; Enroll
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage('landing')}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer border border-slate-700"
            >
              Browse Catalog
            </button>
          </div>
        </div>
      </div>
    );
  }

  // High-Fidelity Skeleton Loader
  if (isLoading || !course || !lesson) {
    return (
      <div className="min-h-screen bg-slate-950 text-white p-4 sm:p-8">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <Skeleton className="h-9 w-40 rounded-xl bg-slate-800" />
            <Skeleton className="h-9 w-28 rounded-xl bg-slate-800" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              <Skeleton className="w-full aspect-video rounded-3xl bg-slate-900 border border-slate-800" />
              <div className="space-y-3 p-2">
                <Skeleton className="h-7 w-2/3 bg-slate-800 rounded-lg" />
                <Skeleton className="h-4 w-1/3 bg-slate-800 rounded-lg" />
              </div>
            </div>

            <div className="space-y-4">
              <Skeleton className="h-48 w-full rounded-2xl bg-slate-900 border border-slate-800" />
              <Skeleton className="h-80 w-full rounded-2xl bg-slate-900 border border-slate-800" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isQuizLesson = lesson.contentType === 'QUIZ';
  const videoMimeType =
    typeof rawVideoUrl === 'string' && rawVideoUrl.toLowerCase().includes('.webm')
      ? 'video/webm'
      : isHlsStream
        ? 'application/vnd.apple.mpegurl'
        : 'video/mp4';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
      {/* Cinematic Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-slate-950/80 backdrop-blur-xl border-b border-slate-800/80 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setCurrentPage('course-detail')}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white transition-all active:scale-95 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back to Syllabus</span>
          </button>
          <div className="h-4 w-[1px] bg-slate-800 hidden sm:block" />
          <div className="truncate">
            <span className="text-xs text-indigo-400 font-semibold uppercase tracking-wider block sm:inline mr-2">
              {course.title}
            </span>
            <span className="text-xs text-slate-400 truncate hidden md:inline">
              / {lesson.title}
            </span>
          </div>
        </div>

        {/* Action Controls & Progress Pill */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/90 border border-slate-800 text-xs">
            <span className="text-slate-400">Progress:</span>
            <span className="font-bold text-indigo-400">{Math.round(progressPercent)}%</span>
          </div>

          <button
            type="button"
            onClick={() => {
              document.getElementById('lesson-syllabus-drawer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="lg:hidden px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-all text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            title="Jump to curriculum syllabus"
          >
            <BookOpen className="w-3.5 h-3.5 text-sky-400" />
            <span>Syllabus</span>
          </button>

          <button
            onClick={() => setIsTheaterMode(!isTheaterMode)}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white transition-all text-xs flex items-center gap-1.5"
            title={isTheaterMode ? 'Exit Theater Mode' : 'Enter Theater Mode'}
          >
            {isTheaterMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span className="hidden lg:inline text-xs font-medium">
              {isTheaterMode ? 'Standard' : 'Theater'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Workspace Stage */}
      <main className="flex-1 w-full max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8 flex flex-col gap-8">
        {isStudioPreview && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-amber-200 font-semibold">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Instructor Studio Preview Mode — Viewing as course author without order, enrollment, progress, or certificate generation.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setCurrentPage('teacher-studio')}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-bold border border-amber-400/40 cursor-pointer"
            >
              Return to Studio
            </button>
          </div>
        )}
        <div
          className={cn(
            'grid gap-8 items-start transition-all duration-300',
            isTheaterMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-3'
          )}
        >
          {/* Main Media Player & Tab Panel */}
          <div className={cn(isTheaterMode ? 'w-full' : 'lg:col-span-2', 'space-y-6')}>
            {/* Chapter Overview, Description & Learning Objectives (Feature 7) */}
            {activeModule && (
              <div className="rounded-2xl bg-slate-900/70 border border-indigo-500/30 p-4 sm:p-5 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-400">
                      Chapter: {activeModule.title}
                    </span>
                    {activeModule.estimatedMinutes && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-slate-800 text-slate-300 px-2.5 py-0.5 rounded-full">
                        <Clock className="w-3 h-3" /> ~{activeModule.estimatedMinutes} min
                      </span>
                    )}
                  </div>
                  {activeModule.id && chapterQuizStatuses[activeModule.id]?.quizId && (
                    <button
                      type="button"
                      onClick={() => startExam(chapterQuizStatuses[activeModule.id].quizId!)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white border-0 cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" />
                      {chapterQuizStatuses[activeModule.id].passed ? 'Quiz Passed ✓' : 'Chapter Quiz'}
                    </button>
                  )}
                </div>
                {activeModule.description && (
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
                    {activeModule.description}
                  </p>
                )}
                {activeModule.learningObjectives && activeModule.learningObjectives.length > 0 && (
                  <div className="pt-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400 mb-1">
                      <Target className="w-3.5 h-3.5" /> Learning Objectives
                    </div>
                    <ul className="m-0 pl-4 list-disc text-xs text-slate-300 space-y-1">
                      {activeModule.learningObjectives.map((obj, idx) => (
                        <li key={idx}>{obj}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Ambient Player Canvas */}
            <div className="relative rounded-3xl overflow-hidden bg-black border border-slate-800/90 shadow-[0_24px_80px_-15px_rgba(37,99,235,0.22)] group">
              <div className="relative aspect-video w-full flex items-center justify-center bg-black">
                {isVideo ? (
                  rawVideoUrl ? (
                    <div className="relative w-full h-full flex items-center justify-center bg-black">
                      <video
                        ref={videoRef}
                        key={lesson.id}
                        controls
                        playsInline
                        poster={course.thumbnailUrl}
                        className="w-full h-full max-h-[640px] object-contain focus:outline-none"
                        onLoadedMetadata={() => {
                          if (videoRef.current) videoRef.current.playbackRate = playbackRate;
                        }}
                        onEnded={handleVideoEnded}
                      >
                        {!isHlsStream && <source src={rawVideoUrl} type={videoMimeType} />}
                        Your browser does not support HTML5 video playback.
                      </video>
                      <div className="absolute top-3 right-3 flex items-center gap-1 rounded-lg bg-slate-950/80 border border-slate-700/80 px-2 py-1 text-[11px] text-slate-200 backdrop-blur-sm">
                        <span className="text-slate-400 font-semibold mr-1">Speed</span>
                        {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => setPlaybackRate(rate)}
                            className={cn(
                              'px-1.5 py-0.5 rounded font-semibold cursor-pointer border-0 transition-colors',
                              playbackRate === rate
                                ? 'bg-indigo-600 text-white'
                                : 'bg-transparent text-slate-300 hover:bg-slate-800'
                            )}
                          >
                            {rate}x
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="w-full h-full min-h-[380px] p-8 md:p-12 bg-slate-900/95 text-slate-200 flex flex-col items-center justify-center text-center max-w-xl mx-auto">
                      <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center mb-5 ring-8 ring-indigo-500/10">
                        <Video className="w-7 h-7" />
                      </div>
                      <h3 className="text-xl font-bold text-white mb-2">Lecture Video Not Uploaded Yet</h3>
                      <p className="text-slate-400 text-sm leading-relaxed mb-6">
                        No video stream URL is attached to <span className="text-white font-medium">{lesson.title}</span> yet. Review the accompanying faculty notes below or mark this unit finished once read.
                      </p>
                      <button
                        type="button"
                        onClick={handleVideoEnded}
                        className="text-xs font-semibold px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-colors cursor-pointer"
                      >
                        Mark Lecture Completed &amp; Continue
                      </button>
                    </div>
                  )
                ) : isQuizLesson ? (
                  <div className="w-full h-full min-h-[380px] p-8 md:p-12 bg-slate-900/95 text-slate-200 flex flex-col items-center justify-center text-center max-w-xl mx-auto">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-5 ring-8 ring-emerald-500/10">
                      <ShieldCheck className="w-7 h-7" />
                    </div>
                    <h2 className="text-2xl font-extrabold text-white mb-2 tracking-tight">
                      {lesson.title}
                    </h2>
                    <p className="text-slate-400 text-sm leading-relaxed mb-6">
                      This lesson corresponds to a graded chapter quiz or exam for{' '}
                      <span className="text-white font-medium">{activeModule?.title || course.title}</span>.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const chapterQuizId = activeModule?.id && chapterQuizStatuses[activeModule.id]?.quizId;
                        if (chapterQuizId) {
                          startExam(chapterQuizId);
                        } else {
                          void handleStartExam();
                        }
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold border-0 cursor-pointer transition-colors"
                    >
                      <Award className="w-4 h-4" />
                      Launch Assessment
                    </button>
                  </div>
                ) : (
                  <div className="w-full h-full p-8 md:p-10 bg-slate-900/95 text-slate-200 flex flex-col justify-center max-w-2xl mx-auto overflow-y-auto">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center mb-5 ring-8 ring-indigo-500/10 shrink-0">
                      <FileText className="w-6 h-6" />
                    </div>
                    <h2 className="text-2xl font-extrabold text-white mb-3 tracking-tight">
                      {lesson.title}
                    </h2>
                    {lesson.body ? (
                      <div className="text-slate-300 text-sm leading-relaxed mb-5 whitespace-pre-line">
                        {lesson.body}
                      </div>
                    ) : (
                      <p className="text-slate-400 text-sm leading-relaxed mb-5">
                        Review the structured module reading guide and competency outcomes for{' '}
                        <span className="text-white font-medium">{course.title}</span> before proceeding.
                      </p>
                    )}
                    {lesson.contentUrl && (
                      <div className="mb-5">
                        <a
                          href={lesson.contentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold no-underline transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Open Attached Reading Material
                        </a>
                      </div>
                    )}
                    {course.learningOutcomes && course.learningOutcomes.length > 0 && (
                      <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                        <div className="text-xs font-bold text-indigo-400 uppercase tracking-wider">
                          Course Outcomes Covered
                        </div>
                        <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside m-0">
                          {course.learningOutcomes.slice(0, 3).map((outcome, idx) => (
                            <li key={idx}>{outcome}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Controls Bar: Previous / Next & Metadata */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {lesson.contentType}
                </span>
                <span className="text-xs text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {lesson.durationMinutes} mins
                </span>
                {lesson.isFreePreview && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Free Preview
                  </span>
                )}
              </div>

              {/* Navigation Pagination Buttons */}
              <div className="flex items-center gap-2.5 self-end sm:self-auto flex-wrap">
                {isStudioPreview ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 border border-amber-500/35 text-amber-300">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Studio Preview (No Progress)
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleVideoEnded}
                    disabled={Boolean(completedLessons[lesson.id])}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border',
                      completedLessons[lesson.id]
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 cursor-default'
                        : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white cursor-pointer active:scale-95'
                    )}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {completedLessons[lesson.id] ? 'Completed ✓' : 'Mark Complete'}
                  </button>
                )}
                <button
                  disabled={!previousLesson}
                  onClick={() => handleNavigateLesson(previousLesson)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all',
                    previousLesson
                      ? 'bg-slate-800 hover:bg-slate-700 text-white active:scale-95'
                      : 'bg-slate-900/40 text-slate-600 cursor-not-allowed'
                  )}
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>
                <button
                  disabled={!nextLesson}
                  onClick={() => handleNavigateLesson(nextLesson)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all',
                    nextLesson
                      ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-soft active:scale-95'
                      : 'bg-slate-900/40 text-slate-600 cursor-not-allowed'
                  )}
                >
                  Next Lesson
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Lesson Details Tabs */}
            <div className="rounded-3xl bg-slate-900/40 border border-slate-800/80 p-6 backdrop-blur-md">
              <div className="flex items-center gap-4 border-b border-slate-800 pb-3 mb-5">
                <button
                  onClick={() => setActiveTab('overview')}
                  className={cn(
                    'text-sm font-bold pb-2 transition-all relative',
                    activeTab === 'overview'
                      ? 'text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  Lesson Overview
                  {activeTab === 'overview' && (
                    <motion.div
                      layoutId="tab-underline"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-500"
                    />
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('notes')}
                  className={cn(
                    'text-sm font-bold pb-2 transition-all relative',
                    activeTab === 'notes'
                      ? 'text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  Faculty Notes
                  {activeTab === 'notes' && (
                    <motion.div
                      layoutId="tab-underline"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-500"
                    />
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('resources')}
                  className={cn(
                    'text-sm font-bold pb-2 transition-all relative',
                    activeTab === 'resources'
                      ? 'text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  Resources
                  {activeTab === 'resources' && (
                    <motion.div
                      layoutId="tab-underline"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-500"
                    />
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('announcements')}
                  className={cn(
                    'text-sm font-bold pb-2 transition-all relative',
                    activeTab === 'announcements'
                      ? 'text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  Announcements{announcements.length > 0 ? ` (${announcements.length})` : ''}
                  {activeTab === 'announcements' && (
                    <motion.div
                      layoutId="tab-underline"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-500"
                    />
                  )}
                </button>
              </div>

              {activeTab === 'overview' ? (
                <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
                  <h1 className="text-xl font-extrabold text-white tracking-tight">
                    {lesson.title}
                  </h1>
                  <p className="text-slate-400">
                    {course.tagline || 'Master essential concepts with this module.'}
                  </p>
                  <div className="pt-4 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-500">
                    <span>Instructor: <strong className="text-slate-300">{course.instructorName}</strong></span>
                    <span>Platform: <strong className="text-slate-300">{course.institutionName || 'EduSphere Marketplace'}</strong></span>
                  </div>
                </div>
              ) : activeTab === 'notes' ? (
                <div className="text-sm text-slate-300 space-y-4 leading-relaxed">
                  {lesson.body ? (
                    <div className="whitespace-pre-line">{lesson.body}</div>
                  ) : activeModule?.description ? (
                    <p className="text-slate-300 m-0">{activeModule.description}</p>
                  ) : (
                    <p className="text-slate-400 m-0">
                      No separate written faculty notes have been posted for this lesson yet.
                    </p>
                  )}

                  <div className="p-4 rounded-2xl bg-slate-950/75 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="lesson-personal-notes" className="text-xs font-bold uppercase tracking-wider text-sky-400">
                        My Study Notes (Saved Locally on This Device)
                      </label>
                      {noteSavedAt && (
                        <span className="text-[11px] font-semibold text-emerald-400">
                          Saved at {noteSavedAt}
                        </span>
                      )}
                    </div>
                    <textarea
                      id="lesson-personal-notes"
                      value={personalNote}
                      onChange={(e) => handlePersonalNoteChange(e.target.value)}
                      rows={4}
                      placeholder="Jot key definitions, formulas, or timestamps for review..."
                      className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 font-mono text-xs text-slate-400">
                    Unit ID: {lesson.id} • Format: {lesson.contentType} • Est. Duration: {lesson.durationMinutes} mins
                  </div>
                </div>
              ) : (
                <div className="text-sm text-slate-300 space-y-3">
                  {lesson.contentUrl ? (
                    <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="min-w-0">
                        <div className="text-xs font-bold uppercase tracking-wider text-indigo-400 mb-0.5">
                          Primary Lesson Attachment
                        </div>
                        <div className="text-xs text-slate-400 truncate">{lesson.contentUrl}</div>
                      </div>
                      <a
                        href={lesson.contentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold no-underline shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Open
                      </a>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 m-0">
                      No downloadable files are attached to this lesson.
                    </p>
                  )}
                </div>
              )}

              {activeTab === 'announcements' && (
                <div className="space-y-3 text-sm text-slate-300">
                  {announcements.length === 0 ? (
                    <p className="text-xs text-slate-400 m-0">
                      No instructor announcements posted for this course yet.
                    </p>
                  ) : (
                    announcements.map((ann: any) => (
                      <div key={ann.id} className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white text-sm">{ann.title}</span>
                          {ann.createdAt && (
                            <span className="text-[11px] text-slate-500">
                              {new Date(ann.createdAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">{ann.content}</p>
                        {ann.authorName && (
                          <div className="text-[11px] text-slate-500">Posted by {ann.authorName}</div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Sticky Syllabus Sidebar */}
          <aside className="space-y-6">
            {/* Progress Card */}
            <div className="rounded-3xl bg-slate-900/60 border border-slate-800/80 p-6 backdrop-blur-md space-y-2.5">
              <ProgressBar
                value={progressPercent}
                label="Course Progress"
                showValue
                size="md"
                tone="gradient"
                className="[&_span]:text-slate-300"
              />
              <div className="text-xs text-slate-400">
                {completedCount} of {lessons.length} lessons completed
              </div>
            </div>

            {/* Curriculum Drawer */}
            <div id="lesson-syllabus-drawer" className="rounded-3xl bg-slate-900/60 border border-slate-800/80 p-5 backdrop-blur-md space-y-4 scroll-mt-24">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="text-sm font-extrabold text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-indigo-400" />
                  Curriculum Modules
                </span>
                <span className="text-xs text-slate-500">{course.modules?.length || 0} Modules</span>
              </div>

              <div className="space-y-4 max-h-[600px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-800">
                {course.modules?.map((mod, modIdx) => {
                  const modProgress = mod.id ? chapterQuizStatuses[mod.id] : undefined;
                  const isModLocked = Boolean(modProgress?.locked);
                  return (
                    <div key={mod.id || modIdx} className="space-y-2">
                      <div className="flex items-center justify-between gap-2 px-2">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                          {mod.title}
                        </span>
                        {isModLocked && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400">
                            <Lock className="w-3 h-3" /> Locked
                          </span>
                        )}
                      </div>

                      <div className="space-y-1">
                        {mod.lessons?.map((les, lesIdx) => {
                          const isCurrent = les.id === lesson.id;
                          const isDone = completedLessons[les.id];

                          return (
                            <button
                              key={les.id || lesIdx}
                              onClick={() => handleNavigateLesson(les)}
                              className={cn(
                                'w-full text-left p-3 rounded-2xl text-xs font-medium transition-all flex items-center justify-between gap-3',
                                isModLocked
                                  ? 'bg-slate-900/40 text-slate-500 border border-slate-800/80 cursor-not-allowed'
                                  : isCurrent
                                    ? 'bg-indigo-600/20 text-white border border-indigo-500/40 shadow-soft'
                                    : 'hover:bg-slate-800/60 text-slate-400 hover:text-slate-200'
                              )}
                            >
                              <div className="flex items-center gap-2.5 truncate">
                                {isModLocked ? (
                                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                                ) : isDone ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                ) : isCurrent ? (
                                  <PlayCircle className="w-4 h-4 text-indigo-400 shrink-0" />
                                ) : (
                                  <span className="w-4 h-4 rounded-full border border-slate-700 flex items-center justify-center text-[10px] text-slate-500 shrink-0">
                                    {lesIdx + 1}
                                  </span>
                                )}
                                <span className={cn('truncate', isCurrent && 'font-bold text-white')}>
                                  {les.title}
                                </span>
                              </div>

                              <span className="text-[11px] text-slate-500 shrink-0">
                                {les.durationMinutes}m
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {modProgress?.quizId && (
                        <button
                          type="button"
                          disabled={isModLocked}
                          onClick={() => modProgress.quizId && startExam(modProgress.quizId)}
                          className={cn(
                            'w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 border transition-all',
                            modProgress.passed
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                              : isModLocked
                                ? 'bg-slate-900/40 border-slate-800 text-slate-500 cursor-not-allowed'
                                : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/25 cursor-pointer'
                          )}
                        >
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              Quiz: {modProgress.quizTitle || 'Chapter Assessment'}
                            </span>
                          </span>
                          <span className="text-[10px] shrink-0">
                            {modProgress.passed
                              ? `Passed (${modProgress.bestScorePct ?? 100}%)`
                              : modProgress.quizMode || 'GRADED'}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Assessment Gate Banner */}
              <div className="pt-4 border-t border-slate-800">
                {isStudioPreview ? (
                  <div className="w-full py-2.5 px-3.5 rounded-2xl bg-slate-900 border border-slate-700 text-slate-300 font-semibold text-xs text-center">
                    Studio Preview Active — Exam attempts &amp; certificates are disabled for authors.
                  </div>
                ) : (
                  <button
                    onClick={handleStartExam}
                    className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-bold text-xs shadow-soft flex items-center justify-center gap-2 transition-all active:scale-95"
                  >
                    <Award className="w-4 h-4" />
                    Take Proctored Exam &amp; Certify
                  </button>
                )}
              </div>
            </div>

            {/* Context-Aware Socratic Gemini AI Study Tutor */}
            <AiTutorPanel
              courseId={course.id}
              courseTitle={course.title}
              lessonId={lesson.id}
              lessonTitle={lesson.title}
              lessonContext={lesson.body || course.description}
            />
          </aside>
        </div>
      </main>
    </div>
  );
};
