import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { IAssessment, ICertificate } from '../types';
import { cn } from '../lib/utils';
import {
  ShieldAlert,
  Clock,
  AlertTriangle,
  Award,
  ArrowRight,
  ArrowLeft,
  QrCode,
  ShieldCheck,
  Loader2,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Eraser,
  Filter,
  HelpCircle,
  Download,
  ExternalLink,
  Copy,
} from 'lucide-react';
import { buildLinkedInCertificationUrl, copyCertificateVerifyLink } from '../lib/certificates';
import { Button, Badge, ToastViewport, useToast, ThemeToggle, ProgressBar } from '../components/ui';

type PaletteFilter = 'all' | 'unanswered' | 'flagged';
type ViewMode = 'taking' | 'review';

interface ExamDraftStorage {
  selectedAnswers: Record<string, number>;
  textAnswers: Record<string, string>;
  flaggedQuestions: Record<string, boolean>;
}

export const AssessmentExamPlayer: React.FC = () => {
  const { assessmentId: routeAssessmentId } = useParams<{ assessmentId?: string }>();
  const navigate = useNavigate();
  const { selectedAssessmentId, setCurrentPage, currentUser, setCurrentUser } = useApp();
  const effectiveAssessmentId = routeAssessmentId || selectedAssessmentId;
  const { toast, showToast, dismissToast } = useToast();
  const [assessment, setAssessment] = useState<IAssessment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [downloadingCertificate, setDownloadingCertificate] = useState(false);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<string, boolean>>({});
  const [viewMode, setViewMode] = useState<ViewMode>('taking');
  const [paletteFilter, setPaletteFilter] = useState<PaletteFilter>('all');
  const [timeLeft, setTimeLeft] = useState(1800);
  const [proctoringWarnings, setProctoringWarnings] = useState<string[]>([]);
  const [showWarningToast, setShowWarningToast] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [startedAt] = useState<string>(new Date().toISOString());

  // Submission & Results State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string | null>(null);
  const [result, setResult] = useState<{
    score: number;
    totalScoreEarned?: number;
    totalScoreMax?: number;
    passed: boolean;
    pendingManualGrading?: boolean;
    resultsReleased?: boolean;
    questionFeedback?: Array<{
      questionId: string;
      correct?: boolean;
      scoreAwarded?: number;
      maxMarks?: number;
      explanation?: string;
    }>;
    certificate?: ICertificate;
  } | null>(null);

  const draftKey = effectiveAssessmentId ? `edusphere_exam_draft_${effectiveAssessmentId}` : null;

  useEffect(() => {
    let cancelled = false;

    const loadAssessmentForActiveUser = () => {
      if (!effectiveAssessmentId) return;
      setLoadError(null);
      setViewMode('taking');
      setCurrentQIndex(0);
      setResult(null);
      setShowSubmitConfirm(false);
      setAttemptId(null);

      Promise.resolve(api.getAssessment(effectiveAssessmentId))
        .then((res) => {
          if (cancelled) return;
          setAssessment(res.assessment);
          setTimeLeft((res.assessment?.durationMinutes || 30) * 60);

          // Restore local draft first (then allow active server attempt to hydrate if present)
          try {
            const rawDraft = localStorage.getItem(`edusphere_exam_draft_${effectiveAssessmentId}`);
            if (rawDraft) {
              const parsed: ExamDraftStorage = JSON.parse(rawDraft);
              if (parsed.selectedAnswers) setSelectedAnswers(parsed.selectedAnswers);
              if (parsed.textAnswers) setTextAnswers(parsed.textAnswers);
              if (parsed.flaggedQuestions) setFlaggedQuestions(parsed.flaggedQuestions);
            } else {
              setSelectedAnswers({});
              setTextAnswers({});
              setFlaggedQuestions({});
            }
          } catch {
            setSelectedAnswers({});
            setTextAnswers({});
            setFlaggedQuestions({});
          }

          if (res.assessment?.id && typeof api.startAssessmentAttempt === 'function') {
            api
              .startAssessmentAttempt(res.assessment.id)
              .then((attemptRes: any) => {
                if (cancelled || !attemptRes?.attempt) return;
                const attempt = attemptRes.attempt;
                if (typeof attempt.id === 'string') setAttemptId(attempt.id);
                if (attempt.expiresAt) {
                  const remainingSec = Math.max(
                    0,
                    Math.floor((Date.parse(attempt.expiresAt) - Date.now()) / 1000)
                  );
                  if (!Number.isNaN(remainingSec) && remainingSec > 0) {
                    setTimeLeft(remainingSec);
                  }
                }
                if (typeof attempt.currentQuestionIndex === 'number' && attempt.currentQuestionIndex >= 0) {
                  setCurrentQIndex(attempt.currentQuestionIndex);
                }
                if (Array.isArray(attempt.flaggedQuestionIds) && attempt.flaggedQuestionIds.length > 0) {
                  const flags: Record<string, boolean> = {};
                  attempt.flaggedQuestionIds.forEach((qid: string) => {
                    flags[qid] = true;
                  });
                  setFlaggedQuestions((prev) => ({ ...flags, ...prev }));
                }
                if (Array.isArray(attempt.answers) && attempt.answers.length > 0) {
                  const restoredSel: Record<string, number> = {};
                  const restoredTxt: Record<string, string> = {};
                  attempt.answers.forEach((ans: any) => {
                    if (typeof ans.selectedOption === 'number') {
                      restoredSel[ans.questionId] = ans.selectedOption;
                    }
                    if (typeof ans.textAnswer === 'string' && ans.textAnswer.length > 0) {
                      restoredTxt[ans.questionId] = ans.textAnswer;
                    }
                  });
                  setSelectedAnswers((prev) => ({ ...restoredSel, ...prev }));
                  setTextAnswers((prev) => ({ ...restoredTxt, ...prev }));
                }
              })
              .catch((attemptErr: any) => {
                if (cancelled) return;
                if (attemptErr?.status === 403 || attemptErr?.message) {
                  setLoadError(
                    attemptErr.message ||
                      'Complete all required course lessons and prerequisites before starting this final examination.'
                  );
                }
              });
          }
        })
        .catch((err) => {
          if (cancelled) return;
          console.error('[Assessment Load Error]', err.message);
          if (err.message && err.message.includes('Unauthorized')) {
            setCurrentPage('login');
            return;
          }
          setLoadError(err.message || 'Assessment not found or not published.');
        });
    };

    if (!currentUser) {
      Promise.resolve(api.getMe())
        .then((res) => {
          if (cancelled) return;
          if (res?.user?.id) {
            setCurrentUser(res.user);
          } else {
            setCurrentPage('login');
          }
        })
        .catch(() => {
          if (!cancelled) setCurrentPage('login');
        });
      return () => {
        cancelled = true;
      };
    }

    loadAssessmentForActiveUser();

    return () => {
      cancelled = true;
    };
  }, [effectiveAssessmentId, currentUser]);

  // Persist exam draft answers/flags locally and autosave incrementally to backend
  useEffect(() => {
    if (!draftKey || !assessment || result) return;
    try {
      const payload: ExamDraftStorage = {
        selectedAnswers,
        textAnswers,
        flaggedQuestions,
      };
      localStorage.setItem(draftKey, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }

    if (typeof api.saveAssessmentAttemptProgress !== 'function') return;
    const timer = window.setTimeout(() => {
      const answers = assessment.questions.reduce<
        Array<{ questionId: string; selectedOption?: number; textAnswer?: string }>
      >((acc, q) => {
        if (q.type === 'ESSAY' || q.type === 'SHORT_ANSWER') {
          const txt = (textAnswers[q.id] || '').trim();
          if (txt) acc.push({ questionId: q.id, textAnswer: txt });
        } else if (selectedAnswers[q.id] !== undefined) {
          acc.push({ questionId: q.id, selectedOption: selectedAnswers[q.id] });
        }
        return acc;
      }, []);

      const flaggedQuestionIds = Object.keys(flaggedQuestions).filter((qid) => flaggedQuestions[qid]);
      api
        .saveAssessmentAttemptProgress(assessment.id, {
          currentQuestionIndex: currentQIndex,
          flaggedQuestionIds,
          answers,
        })
        .then(() => setLastAutosavedAt(new Date().toLocaleTimeString()))
        .catch(() => undefined);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [draftKey, assessment, result, selectedAnswers, textAnswers, flaggedQuestions, currentQIndex]);

  // Anti-Cheating Telemetry & Window Blur Detection
  useEffect(() => {
    if (!currentUser || result) return;

    const handleBlur = () => {
      const msg = `Proctoring Alert: Tab switch detected at ${new Date().toLocaleTimeString()}`;
      setProctoringWarnings((prev) => [...prev, msg]);
      setWarningMessage(msg);
      setShowWarningToast(true);
      setTimeout(() => setShowWarningToast(false), 4000);

      if (effectiveAssessmentId && currentUser) {
        api.recordTelemetry(effectiveAssessmentId, 'TAB_BLUR', 'User switched out of exam window').catch(() => {});
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) handleBlur();
    };

    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [effectiveAssessmentId, currentUser, result]);

  const handleSubmit = async () => {
    if (!assessment) return;
    if (isSubmitting) return;
    setShowSubmitConfirm(false);
    setIsSubmitting(true);
    try {
      const answersPayload = assessment.questions.reduce<
        Array<{ questionId: string; selectedOption?: number; textAnswer?: string }>
      >((acc, q) => {
        if (q.type === 'ESSAY' || q.type === 'SHORT_ANSWER') {
          const text = (textAnswers[q.id] || '').trim();
          if (text) acc.push({ questionId: q.id, textAnswer: text });
        } else if (selectedAnswers[q.id] !== undefined) {
          acc.push({ questionId: q.id, selectedOption: selectedAnswers[q.id] });
        }
        return acc;
      }, []);

      const res = await api.submitAssessment(assessment.id, {
        answers: answersPayload,
        proctoringFlags: proctoringWarnings.map((flag) => ({
          type: 'TAB_BLUR',
          timestamp: new Date().toISOString(),
          details: flag,
        })),
        startedAt,
        ...(attemptId ? { attemptId } : {}),
      });

      if (draftKey) {
        try {
          localStorage.removeItem(draftKey);
        } catch {
          // ignore
        }
      }

      setResult({
        score: res.percentageScore ?? res.submission?.scorePct ?? 0,
        totalScoreEarned: res.totalScoreEarned,
        totalScoreMax: res.totalScoreMax,
        passed: Boolean(res.passed),
        pendingManualGrading: Boolean(res.pendingManualGrading),
        resultsReleased: res.resultsReleased,
        questionFeedback: res.questionFeedback,
        certificate: res.certificate,
      });
    } catch (e: any) {
      showToast({
        title: 'Submission failed',
        description: e.message || 'Unable to submit assessment.',
        tone: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Keep latest submit callback in a ref so timer expiration submits current answers
  const handleSubmitRef = useRef(handleSubmit);
  handleSubmitRef.current = handleSubmit;

  // Exam Countdown Timer
  useEffect(() => {
    if (!assessment || result) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleSubmitRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [assessment?.id, result]);

  // Keyboard Next/Previous navigation when taking objective questions
  useEffect(() => {
    if (!assessment || result || viewMode !== 'taking') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'textarea' || tag === 'input' || tag === 'select') return;
      if (e.key === 'ArrowRight') {
        setCurrentQIndex((idx) => Math.min(assessment.questions.length - 1, idx + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentQIndex((idx) => Math.max(0, idx - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [assessment, result, viewMode]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: optionIndex,
    }));
  };

  const handleChangeTextAnswer = (questionId: string, val: string) => {
    setTextAnswers((prev) => ({
      ...prev,
      [questionId]: val,
    }));
  };

  const handleClearResponse = (questionId: string, type: string) => {
    if (type === 'ESSAY' || type === 'SHORT_ANSWER') {
      setTextAnswers((prev) => {
        const next = { ...prev };
        delete next[questionId];
        return next;
      });
    } else {
      setSelectedAnswers((prev) => {
        const next = { ...prev };
        delete next[questionId];
        return next;
      });
    }
  };

  const toggleFlagQuestion = (questionId: string) => {
    setFlaggedQuestions((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  };

  const isQuestionAnswered = (q: IAssessment['questions'][number]) => {
    if (q.type === 'ESSAY' || q.type === 'SHORT_ANSWER') {
      return (textAnswers[q.id] || '').trim().length > 0;
    }
    return selectedAnswers[q.id] !== undefined;
  };

  const getAnswerPreview = (q: IAssessment['questions'][number]) => {
    if (q.type === 'ESSAY' || q.type === 'SHORT_ANSWER') {
      const txt = (textAnswers[q.id] || '').trim();
      if (!txt) return null;
      return txt.length > 140 ? `${txt.slice(0, 140)}...` : txt;
    }
    const sel = selectedAnswers[q.id];
    if (sel === undefined) return null;
    const label = String.fromCharCode(65 + sel);
    const optText = q.options?.[sel] || `Option ${label}`;
    return `${label}. ${optText}`;
  };

  if (loadError) {
    return (
      <>
        <ToastViewport toast={toast} onDismiss={dismissToast} />
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-10 text-center bg-background text-foreground">
          <AlertTriangle size={36} className="text-red-500" />
          <h3 className="m-0 font-bold text-foreground text-lg">Examination Not Available</h3>
          <p className="text-muted-foreground text-sm max-w-md m-0">{loadError}</p>
          <Button variant="primary" onClick={() => setCurrentPage('my-courses')}>
            Return to My Courses
          </Button>
        </div>
      </>
    );
  }

  if (!assessment) {
    if (!effectiveAssessmentId) {
      return (
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-10 bg-background text-foreground">
          <p className="text-muted-foreground text-sm">No assessment selected.</p>
          <Button variant="primary" onClick={() => setCurrentPage('learner-dashboard')}>
            Return to Dashboard
          </Button>
        </div>
      );
    }
    return (
      <>
        <ToastViewport toast={toast} onDismiss={dismissToast} />
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-10 bg-background text-foreground">
          <Loader2 className="w-9 h-9 animate-spin text-blue-600 dark:text-sky-400" />
          <p className="text-muted-foreground text-sm">Loading proctored examination environment...</p>
        </div>
      </>
    );
  }

  if (!assessment.questions || assessment.questions.length === 0) {
    return (
      <>
        <ToastViewport toast={toast} onDismiss={dismissToast} />
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-10 text-center bg-background text-foreground">
          <HelpCircle size={36} className="text-amber-500" />
          <h3 className="m-0 font-bold text-foreground text-lg">No Questions Found</h3>
          <p className="text-muted-foreground text-sm max-w-md m-0">
            This assessment currently has no published questions. Please check back later.
          </p>
          <Button variant="primary" onClick={() => setCurrentPage('my-courses')}>
            Return to My Courses
          </Button>
        </div>
      </>
    );
  }

  // ===================== RESULTS VIEW =====================
  if (result) {
    const certEnabled = assessment.issueCertificate !== false;
    return (
      <>
        <ToastViewport toast={toast} onDismiss={dismissToast} />
        <div className="bg-background min-h-screen px-4 sm:px-6 py-12 text-foreground transition-colors duration-200">
          <div className="max-w-2xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="bg-card border border-border rounded-3xl px-6 sm:px-8 py-10 text-center shadow-elevated"
            >
              <div
                className={cn(
                  'w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5 border',
                  result.passed
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    : result.pendingManualGrading
                      ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                      : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30'
                )}
              >
                {result.passed ? (
                  <Award size={36} />
                ) : result.pendingManualGrading ? (
                  <Clock size={34} />
                ) : (
                  <AlertTriangle size={36} />
                )}
              </div>

              <div className="mb-2.5">
                <Badge
                  variant={
                    result.resultsReleased === false
                      ? 'pending'
                      : result.passed
                        ? 'verified'
                        : result.pendingManualGrading
                          ? 'pending'
                          : 'danger'
                  }
                  size="md"
                  className="uppercase tracking-wider"
                >
                  {result.resultsReleased === false
                    ? 'Submission Recorded'
                    : result.passed
                      ? 'Examination Passed'
                      : result.pendingManualGrading
                        ? 'Pending Instructor Essay Review'
                        : 'Passing Threshold Not Reached'}
                </Badge>
              </div>

              {result.resultsReleased === false ? (
                <>
                  <h1 className="text-3xl font-extrabold text-foreground m-0 mb-2.5 tracking-tight">
                    Answers Locked &amp; Submitted
                  </h1>
                  <p className="text-muted-foreground text-sm max-w-md mx-auto mb-7 leading-relaxed">
                    Your responses have been securely saved. Scores and answer feedback will be released once instructor review is complete.
                  </p>
                </>
              ) : (
                <>
                  <h1 className="text-4xl font-extrabold text-foreground m-0 mb-1.5 tracking-tight tabular-nums">
                    Score: {result.score}%
                  </h1>
                  {typeof result.totalScoreEarned === 'number' && typeof result.totalScoreMax === 'number' && (
                    <div className="text-sm font-bold text-blue-700 dark:text-sky-400 mb-2.5">
                      Total Marks Awarded: {result.totalScoreEarned} / {result.totalScoreMax} Marks
                    </div>
                  )}

                  <p className="text-muted-foreground text-sm max-w-md mx-auto mb-7 leading-relaxed">
                    {result.passed
                      ? certEnabled
                        ? 'Congratulations! You have demonstrated core mastery of this syllabus. Your verifiable digital certificate has been generated.'
                        : 'Congratulations! You have successfully passed this quiz/assessment.'
                      : result.pendingManualGrading
                        ? `Your objective questions were scored automatically. Written essay responses are queued for faculty grading (passing requirement: ${assessment.passingScorePct}%).`
                        : `A passing benchmark of ${assessment.passingScorePct}% is required. You may review module lectures and retake this exam.`}
                  </p>

                  {Array.isArray(result.questionFeedback) && result.questionFeedback.length > 0 && (
                    <div className="text-left border-t border-border pt-5 mb-6 space-y-2.5">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                        Question Breakdown &amp; Feedback
                      </div>
                      {assessment.questions.map((q, qIdx) => {
                        const fb = result.questionFeedback?.find((f) => f.questionId === q.id);
                        return (
                          <div
                            key={q.id || qIdx}
                            className="rounded-xl border border-border bg-surface-subtle px-4 py-3 text-xs sm:text-sm"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-bold text-foreground">
                                Q{qIdx + 1}: {q.prompt}
                              </span>
                              <span className="font-bold text-foreground shrink-0 tabular-nums">
                                {fb?.scoreAwarded ?? 0} / {fb?.maxMarks ?? q.points} Marks
                              </span>
                            </div>
                            {fb?.explanation && (
                              <div className="text-xs text-muted-foreground mt-1">
                                <strong className="text-foreground">Explanation:</strong> {fb.explanation}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* Verifiable Certificate Preview if passed */}
              {result.passed && result.certificate && (
                <div className="bg-gradient-to-br from-emerald-50/80 via-card to-blue-50/70 dark:from-emerald-500/15 dark:via-card dark:to-blue-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-5 mb-7 text-left flex items-center justify-between flex-wrap gap-4 shadow-xs">
                  <div>
                    <div className="text-xs text-emerald-700 dark:text-emerald-300 font-bold uppercase tracking-wider">
                      Official Course Certificate Issued
                    </div>
                    <div className="text-base font-extrabold text-foreground mt-0.5">
                      {result.certificate.achievementTitle || assessment.certificateTitle || assessment.title}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Issued by <strong className="text-foreground">{result.certificate.institutionName || 'EduSphere Marketplace'}</strong>
                    </div>
                    <div className="text-[11px] font-semibold text-muted-foreground mt-1 font-mono">
                      Ref: {result.certificate.certificateNumber}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="md"
                      isLoading={downloadingCertificate}
                      icon={<Download size={15} />}
                      onClick={async () => {
                        const code = result.certificate!.certificateNumber;
                        setDownloadingCertificate(true);
                        try {
                          const blob = await api.downloadCertificatePdf(code);
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${code}.pdf`;
                          a.click();
                          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                          showToast({ title: 'Certificate downloaded', description: `${code}.pdf saved to your device.`, tone: 'success' });
                        } catch (err: any) {
                          showToast({ title: 'Download failed', description: err?.message || 'Unable to generate PDF certificate.', tone: 'error' });
                        } finally {
                          setDownloadingCertificate(false);
                        }
                      }}
                    >
                      Download Certificate PDF
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      icon={<Award size={15} />}
                      onClick={() => navigate(`/verify/${encodeURIComponent(result.certificate!.certificateNumber)}`)}
                    >
                      View Certificate
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      icon={<Copy size={15} />}
                      onClick={async () => {
                        try {
                          await copyCertificateVerifyLink(result.certificate!.certificateNumber);
                          showToast({ title: 'Link copied', description: 'Shareable certificate verification link copied.', tone: 'success' });
                        } catch {
                          showToast({ title: 'Copy failed', description: 'Unable to copy link from this browser.', tone: 'error' });
                        }
                      }}
                    >
                      Copy Link
                    </Button>
                    <a
                      href={buildLinkedInCertificationUrl(result.certificate)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl text-sm font-bold border border-border bg-surface hover:bg-surface-subtle text-foreground transition-colors no-underline"
                    >
                      <ExternalLink size={15} />
                      <span>Add to LinkedIn</span>
                    </a>
                  </div>
                </div>
              )}

              <div className="flex justify-center gap-3 flex-wrap">
                {result.passed && result.certificate && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setCurrentPage('learner-dashboard')}
                  >
                    Go to My Certificates
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setCurrentPage('my-courses')}
                >
                  Return to My Courses
                </Button>
              </div>
            </motion.div>
          </div>
        </div>
      </>
    );
  }

  // Shared Metrics for Taking & Review Modes
  const totalQuestions = assessment.questions.length;
  const answeredCount = assessment.questions.filter(isQuestionAnswered).length;
  const unansweredCount = totalQuestions - answeredCount;
  const flaggedCount = assessment.questions.filter((q) => flaggedQuestions[q.id]).length;
  const progressPct = Math.round((answeredCount / Math.max(1, totalQuestions)) * 100);
  const currentQ = assessment.questions[currentQIndex] || assessment.questions[0];
  const isTimeCritical = timeLeft < 300;
  const currentIsFlagged = Boolean(flaggedQuestions[currentQ.id]);
  const currentIsAnswered = isQuestionAnswered(currentQ);

  const visibleQuestionIndices = assessment.questions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q }) => {
      if (paletteFilter === 'unanswered') return !isQuestionAnswered(q);
      if (paletteFilter === 'flagged') return Boolean(flaggedQuestions[q.id]);
      return true;
    });

  return (
    <>
      <ToastViewport toast={toast} onDismiss={dismissToast} />
      <div className="bg-background min-h-screen flex flex-col text-foreground transition-colors duration-200">
        {/* Proctoring Warning Toast */}
        <AnimatePresence>
          {showWarningToast && (
            <motion.div
              initial={{ opacity: 0, x: 20, y: -10 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.2 }}
              className="fixed top-5 right-5 z-[1000] bg-red-800 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-xs sm:text-sm font-semibold border border-red-700"
            >
              <ShieldAlert size={18} className="text-red-300 shrink-0" />
              <span>{warningMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top Proctoring, Progress & Timer Header */}
        <header className="bg-card/95 backdrop-blur-md border-b border-border sticky top-0 z-10 shadow-xs">
          <div className="px-4 sm:px-6 py-3 flex flex-wrap justify-between items-center gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 bg-blue-50 dark:bg-blue-500/15 text-blue-800 dark:text-sky-300 px-3 py-1 rounded-full text-xs font-bold border border-blue-200/80 dark:border-blue-500/30">
                <ShieldCheck size={14} className="text-blue-600 dark:text-sky-400" />
                <span>{assessment.type === 'QUIZ' ? 'Smart Quiz' : 'Proctored Assessment'}</span>
              </span>
              <span className="font-extrabold text-foreground text-sm sm:text-base tracking-tight">
                {assessment.title}
              </span>
              {assessment.issueCertificate !== false && (
                <Badge variant="verified" size="sm">
                  <Award size={12} className="mr-1" />
                  Certificate Eligible ({assessment.passingScorePct}%+)
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {lastAutosavedAt && (
                <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-1 rounded-full">
                  Autosaved {lastAutosavedAt}
                </span>
              )}
              <ThemeToggle variant="compact" />
              {/* Time Remaining Pill */}
              <div
                className={cn(
                  'flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold border tabular-nums shadow-xs',
                  isTimeCritical
                    ? 'bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-300 border-red-200 dark:border-red-500/30 animate-pulse'
                    : 'bg-surface-subtle text-foreground border-border'
                )}
              >
                <Clock size={14} />
                <span>Time Left: {formatTimer(timeLeft)}</span>
              </div>

              {viewMode === 'taking' ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setViewMode('review')}
                  icon={<ClipboardCheck size={14} />}
                >
                  Review &amp; Submit
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setViewMode('taking')}
                  icon={<ArrowLeft size={14} />}
                >
                  Back to Questions
                </Button>
              )}
            </div>
          </div>

          {/* Slim Smart Progress Bar */}
          <ProgressBar value={progressPct} size="sm" tone="gradient" className="rounded-none" />
        </header>

        {/* Main Workspace */}
        <main className="flex-1 max-w-4xl w-full mx-auto my-7 px-4 sm:px-6">
          {viewMode === 'review' ? (
            /* ===================== PRE-SUBMISSION REVIEW SCREEN ===================== */
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col gap-5"
            >
              <div className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-elevated">
                <div className="flex items-start justify-between flex-wrap gap-3 mb-5">
                  <div>
                    <Badge variant="primary" size="sm" className="mb-2">
                      Pre-Submission Inspection
                    </Badge>
                    <h1 className="text-2xl font-extrabold text-foreground m-0 tracking-tight">
                      Review Your Answers Before Submitting
                    </h1>
                    <p className="text-sm text-muted-foreground mt-1 mb-0">
                      Check every response, revisit flagged items, or click Edit Answer on any question before finalizing your score.
                    </p>
                  </div>
                </div>

                {/* Summary Stat Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                  <div className="bg-surface-subtle border border-border rounded-2xl p-3.5">
                    <div className="text-[11px] font-bold uppercase text-muted-foreground">Total Items</div>
                    <div className="text-xl font-extrabold text-foreground mt-0.5 tabular-nums">{totalQuestions}</div>
                  </div>
                  <div className="bg-emerald-50/70 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-3.5">
                    <div className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Answered</div>
                    <div className="text-xl font-extrabold text-emerald-800 dark:text-emerald-200 mt-0.5 tabular-nums">{answeredCount}</div>
                  </div>
                  <div
                    className={cn(
                      'border rounded-2xl p-3.5',
                      unansweredCount > 0
                        ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30'
                        : 'bg-surface-subtle border-border'
                    )}
                  >
                    <div className={cn('text-[11px] font-bold uppercase', unansweredCount > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground')}>
                      Unanswered
                    </div>
                    <div className={cn('text-xl font-extrabold mt-0.5 tabular-nums', unansweredCount > 0 ? 'text-amber-800 dark:text-amber-200' : 'text-foreground')}>
                      {unansweredCount}
                    </div>
                  </div>
                  <div className="bg-indigo-50/70 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 rounded-2xl p-3.5">
                    <div className="text-[11px] font-bold uppercase text-indigo-700 dark:text-indigo-300">Flagged</div>
                    <div className="text-xl font-extrabold text-indigo-900 dark:text-indigo-200 mt-0.5 tabular-nums">{flaggedCount}</div>
                  </div>
                </div>

                {/* Alert for Unanswered / Flagged Questions */}
                {(unansweredCount > 0 || flaggedCount > 0) && (
                  <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-2xl px-4 py-3 mb-5 flex items-center justify-between flex-wrap gap-2 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                    <div className="flex items-center gap-2 font-medium">
                      <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>
                        You currently have <strong>{unansweredCount}</strong> unanswered and{' '}
                        <strong>{flaggedCount}</strong> flagged question{flaggedCount === 1 ? '' : 's'}.
                      </span>
                    </div>
                    {unansweredCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const firstUnanswered = assessment.questions.findIndex((q) => !isQuestionAnswered(q));
                          if (firstUnanswered >= 0) {
                            setCurrentQIndex(firstUnanswered);
                            setViewMode('taking');
                          }
                        }}
                        className="text-xs font-extrabold text-amber-800 dark:text-amber-300 underline bg-transparent border-0 cursor-pointer"
                      >
                        Jump to First Unanswered
                      </button>
                    )}
                  </div>
                )}

                {/* Question-by-Question Review Table */}
                <div className="flex flex-col gap-3">
                  {assessment.questions.map((q, idx) => {
                    const ansPreview = getAnswerPreview(q);
                    const isFlagged = Boolean(flaggedQuestions[q.id]);
                    return (
                      <div
                        key={q.id || idx}
                        className={cn(
                          'rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors',
                          !ansPreview
                            ? 'border-amber-200 dark:border-amber-500/30 bg-amber-50/30 dark:bg-amber-500/10'
                            : isFlagged
                              ? 'border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/25 dark:bg-indigo-500/10'
                              : 'border-border bg-card'
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap mb-1.5">
                            <span className="bg-slate-900 dark:bg-blue-600 text-white text-xs font-extrabold px-2 py-0.5 rounded-md">
                              Q{idx + 1}
                            </span>
                            <Badge variant="neutral" size="sm">
                              {q.type === 'TRUE_FALSE' ? 'True/False' : q.type}
                            </Badge>
                            <span className="text-xs font-bold text-muted-foreground">{q.points} pts</span>
                            {isFlagged && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 rounded-full">
                                <Bookmark size={11} /> Flagged
                              </span>
                            )}
                            {ansPreview ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2 py-0.5 rounded-full">
                                <CheckCircle2 size={11} /> Answered
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 px-2 py-0.5 rounded-full">
                                Not Answered
                              </span>
                            )}
                          </div>

                          <div className="font-bold text-sm text-foreground mb-1 line-clamp-2">
                            {q.prompt}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            {ansPreview ? (
                              <>
                                <span className="font-semibold text-muted-foreground mr-1">Your response:</span>
                                <span className="font-semibold text-foreground">{ansPreview}</span>
                              </>
                            ) : (
                              <span className="italic text-amber-700 dark:text-amber-300">
                                No answer recorded yet.
                              </span>
                            )}
                          </div>
                        </div>

                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setCurrentQIndex(idx);
                            setViewMode('taking');
                          }}
                          icon={<Edit3 size={13} />}
                        >
                          Edit Answer
                        </Button>
                      </div>
                    );
                  })}
                </div>

                {/* Final Confirm Bar */}
                <div className="mt-6 pt-5 border-t border-border flex flex-wrap items-center justify-between gap-3">
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setViewMode('taking')}
                    icon={<ArrowLeft size={15} />}
                  >
                    Return to Exam Player
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => setShowSubmitConfirm(true)}
                    isLoading={isSubmitting}
                    icon={<CheckCircle2 size={16} />}
                  >
                    Confirm &amp; Submit Final Exam
                  </Button>
                </div>
              </div>
            </motion.div>
          ) : (
            /* ===================== ACTIVE SMART TAKING VIEW ===================== */
            <>
              {/* Instructions Banner on First Question */}
              {assessment.instructions && currentQIndex === 0 && (
                <div className="bg-blue-50/70 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 rounded-2xl px-4 py-3 mb-4 text-xs sm:text-sm text-blue-900 dark:text-sky-200 flex items-start gap-2.5">
                  <ShieldCheck size={16} className="text-blue-700 dark:text-sky-400 shrink-0 mt-0.5" />
                  <span>{assessment.instructions}</span>
                </div>
              )}

              {/* Question Palette Navigator & Filter */}
              <div className="bg-card border border-border rounded-2xl p-3.5 sm:p-4 mb-5 shadow-xs flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-muted-foreground flex items-center gap-1 mr-1">
                      <Filter size={12} /> View:
                    </span>
                    {(
                      [
                        { id: 'all', label: `All (${totalQuestions})` },
                        { id: 'unanswered', label: `Unanswered (${unansweredCount})` },
                        { id: 'flagged', label: `Flagged (${flaggedCount})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPaletteFilter(f.id)}
                        className={cn(
                          'px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer border',
                          paletteFilter === f.id
                            ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                            : 'bg-surface-subtle text-muted-foreground border-border hover:bg-muted hover:text-foreground'
                        )}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="text-xs font-semibold text-muted-foreground tabular-nums">
                    {answeredCount} / {totalQuestions} answered • {flaggedCount} flagged
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {visibleQuestionIndices.length === 0 ? (
                    <span className="text-xs text-muted-foreground italic py-1">
                      No questions match this filter.
                    </span>
                  ) : (
                    visibleQuestionIndices.map(({ q, idx }) => {
                      const isAnswered = isQuestionAnswered(q);
                      const isCurrent = idx === currentQIndex;
                      const isFlagged = Boolean(flaggedQuestions[q.id]);
                      return (
                        <button
                          key={q.id || idx}
                          type="button"
                          onClick={() => setCurrentQIndex(idx)}
                          aria-label={`Jump to question ${idx + 1}`}
                          className={cn(
                            'relative w-9 h-9 rounded-xl text-xs font-bold transition-all cursor-pointer border',
                            isCurrent
                              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-transparent shadow-sm scale-105'
                              : isAnswered
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/25'
                                : 'bg-surface-subtle text-muted-foreground border-border hover:bg-muted hover:text-foreground',
                            isFlagged && !isCurrent && 'ring-2 ring-amber-400/70'
                          )}
                        >
                          {idx + 1}
                          {isFlagged && (
                            <span
                              title="Flagged for review"
                              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border border-card"
                            />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Question Counter & Quick Action Bar */}
              <div className="flex justify-between items-center mb-3.5 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs sm:text-sm text-foreground font-extrabold">
                    Question {currentQIndex + 1} of {totalQuestions}
                  </span>
                  <Badge variant="neutral" size="sm">
                    {currentQ.type === 'MCQ'
                      ? 'Multiple Choice'
                      : currentQ.type === 'TRUE_FALSE'
                        ? 'True / False'
                        : currentQ.type === 'SHORT_ANSWER'
                          ? 'Short Answer'
                          : 'Written Essay'}
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleFlagQuestion(currentQ.id)}
                    aria-pressed={currentIsFlagged}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer',
                      currentIsFlagged
                        ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                        : 'bg-card text-muted-foreground border-border hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <Bookmark size={13} className={currentIsFlagged ? 'fill-amber-500 text-amber-600 dark:text-amber-400' : ''} />
                    <span>{currentIsFlagged ? 'Flagged for Review' : 'Flag for Review'}</span>
                  </button>

                  {currentIsAnswered && (
                    <button
                      type="button"
                      onClick={() => handleClearResponse(currentQ.id, currentQ.type)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border border-border bg-card text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 cursor-pointer transition-colors"
                    >
                      <Eraser size={12} />
                      <span>Clear</span>
                    </button>
                  )}

                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-xs text-blue-700 dark:text-sky-300 font-extrabold">
                    {currentQ.points} Marks
                  </span>
                </div>
              </div>

              {/* Question Card */}
              <motion.div
                key={currentQ.id || currentQIndex}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className="bg-card border border-border rounded-3xl p-6 sm:p-8 shadow-elevated mb-6"
              >
                <h2 className="text-lg sm:text-xl font-extrabold text-foreground mb-5 leading-snug">
                  {currentQ.prompt}
                </h2>

                {/* ESSAY / SHORT_ANSWER Input vs MCQ / TRUE_FALSE Radio Cards */}
                {currentQ.type === 'SHORT_ANSWER' ? (
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold text-muted-foreground">
                      Your Short Answer Response
                    </label>
                    <input
                      type="text"
                      value={textAnswers[currentQ.id] || ''}
                      onChange={(e) => handleChangeTextAnswer(currentQ.id, e.target.value)}
                      placeholder="Type your concise answer..."
                      className="w-full h-11 px-4 rounded-xl border border-input bg-surface text-sm sm:text-base text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground"
                    />
                    <span className="text-xs text-muted-foreground">
                      Responses are normalized cleanly during automated grading.
                    </span>
                  </div>
                ) : currentQ.type === 'ESSAY' ? (
                  <div className="flex flex-col gap-2">
                    <textarea
                      value={textAnswers[currentQ.id] || ''}
                      onChange={(e) => handleChangeTextAnswer(currentQ.id, e.target.value)}
                      rows={6}
                      placeholder="Write your detailed response here..."
                      className="w-full px-4 py-3 rounded-2xl border border-input bg-surface text-sm sm:text-base text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20 resize-y leading-relaxed placeholder:text-muted-foreground"
                    />
                    <div className="flex justify-between items-center text-xs text-muted-foreground px-1">
                      <span>Draft auto-saved locally. Essay answers are graded by faculty.</span>
                      <span className="font-semibold tabular-nums">
                        {(textAnswers[currentQ.id] || '').trim()
                          ? `${(textAnswers[currentQ.id] || '').trim().split(/\s+/).length} words`
                          : '0 words'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {(currentQ.options || []).map((opt, optIdx) => {
                      const isSelected = selectedAnswers[currentQ.id] === optIdx;
                      const letter = String.fromCharCode(65 + optIdx);
                      return (
                        <div
                          key={optIdx}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleSelectOption(currentQ.id, optIdx)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSelectOption(currentQ.id, optIdx);
                            }
                          }}
                          className={cn(
                            'flex items-center gap-3.5 px-4 py-3.5 rounded-2xl border cursor-pointer transition-all outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30',
                            isSelected
                              ? 'border-blue-600 dark:border-sky-400 bg-blue-50/50 dark:bg-blue-500/15 shadow-xs ring-2 ring-blue-600/15'
                              : 'border-border bg-card hover:border-slate-300 dark:hover:border-slate-600 hover:bg-surface-subtle'
                          )}
                        >
                          <div
                            className={cn(
                              'w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 transition-colors border',
                              isSelected
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-surface-subtle text-muted-foreground border-border'
                            )}
                          >
                            {letter}
                          </div>
                          <span
                            className={cn(
                              'text-sm sm:text-base flex-1',
                              isSelected ? 'text-foreground font-semibold' : 'text-foreground/90 font-normal'
                            )}
                          >
                            {opt}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>

              {/* Smart Bottom Navigation Controls */}
              <div className="flex justify-between items-center flex-wrap gap-3">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setCurrentQIndex(Math.max(0, currentQIndex - 1))}
                  disabled={currentQIndex === 0}
                  icon={<ArrowLeft size={14} />}
                >
                  Previous
                </Button>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setViewMode('review')}
                    icon={<ClipboardCheck size={14} />}
                  >
                    Review Answers
                  </Button>

                  {currentQIndex < totalQuestions - 1 ? (
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => setCurrentQIndex(currentQIndex + 1)}
                      icon={<ArrowRight size={14} />}
                    >
                      Next Question
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => setViewMode('review')}
                      icon={<ClipboardCheck size={14} />}
                    >
                      Review Before Submit
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </main>

        {/* Pre-Submission Final Confirmation Dialog (Feature 8) */}
        {showSubmitConfirm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Final Exam Submission"
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-card rounded-3xl border border-border max-w-md w-full p-6 shadow-2xl space-y-4">
              <div className="flex items-center gap-2.5">
                <AlertTriangle size={22} className="text-amber-600 dark:text-amber-400 shrink-0" />
                <h3 className="text-lg font-extrabold text-foreground m-0">
                  Submit Final Examination?
                </h3>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed m-0">
                You have answered <strong className="text-foreground">{answeredCount}</strong> of{' '}
                <strong className="text-foreground">{totalQuestions}</strong> questions ({unansweredCount} unanswered). Answers
                are locked immediately after submission.
              </p>
              <div className="flex justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowSubmitConfirm(false)}
                >
                  Review Answers
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  isLoading={isSubmitting}
                  onClick={handleSubmit}
                >
                  Submit Exam Now
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
