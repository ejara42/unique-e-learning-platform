import React, { useState, useEffect } from 'react';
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
  Loader2
} from 'lucide-react';
import { Button, Badge, ToastViewport, useToast } from '../components/ui';

export const AssessmentExamPlayer: React.FC = () => {
  const { selectedAssessmentId, setCurrentPage, openVerification, currentUser } = useApp();
  const { toast, showToast, dismissToast } = useToast();
  const [assessment, setAssessment] = useState<IAssessment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [timeLeft, setTimeLeft] = useState(1800); // 30 minutes in seconds
  const [proctoringWarnings, setProctoringWarnings] = useState<string[]>([]);
  const [showWarningToast, setShowWarningToast] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [startedAt] = useState<string>(new Date().toISOString());

  // Submission & Results State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<{
    score: number;
    passed: boolean;
    certificate?: ICertificate;
  } | null>(null);

  useEffect(() => {
    if (!currentUser) {
      setCurrentPage('login');
      return;
    }
    if (selectedAssessmentId) {
      setLoadError(null);
      api.getAssessment(selectedAssessmentId)
        .then((res) => {
          setAssessment(res.assessment);
          setTimeLeft((res.assessment?.durationMinutes || 30) * 60);
        })
        .catch((err) => {
          console.error('[Assessment Load Error]', err.message);
          if (err.message && err.message.includes('Unauthorized')) {
            setCurrentPage('login');
            return;
          }
          setLoadError(err.message || 'Assessment not found or not published.');
        });
    }
  }, [selectedAssessmentId, currentUser]);

  // Anti-Cheating Telemetry & Window Blur Detection
  useEffect(() => {
    if (!currentUser) return;

    const handleBlur = () => {
      const msg = `Proctoring Alert: Tab switch detected at ${new Date().toLocaleTimeString()}`;
      setProctoringWarnings((prev) => [...prev, msg]);
      setWarningMessage(msg);
      setShowWarningToast(true);
      setTimeout(() => setShowWarningToast(false), 4000);

      if (selectedAssessmentId && currentUser) {
        api.recordTelemetry(selectedAssessmentId, 'TAB_BLUR', 'User switched out of exam window').catch(() => {});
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
  }, [selectedAssessmentId, currentUser]);

  // Exam Countdown Timer
  useEffect(() => {
    if (result) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [result]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    setSelectedAnswers({
      ...selectedAnswers,
      [questionId]: optionIndex,
    });
  };

  const handleSubmit = async () => {
    if (!assessment) return;
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const answersPayload = Object.entries(selectedAnswers).map(([qId, optIdx]) => ({
        questionId: qId,
        selectedOption: optIdx,
      }));

      const res = await api.submitAssessment(assessment.id, {
        answers: answersPayload,
        proctoringFlags: proctoringWarnings.map((flag) => ({
          type: 'TAB_BLUR',
          timestamp: new Date().toISOString(),
          details: flag,
        })),
        startedAt,
      });

      setResult({
        score: res.percentageScore ?? res.submission?.scorePct ?? 0,
        passed: res.passed,
        certificate: res.certificate,
      });
    } catch (e: any) {
      showToast({ title: 'Submission failed', description: e.message || 'Unable to submit assessment.', tone: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <>
        <ToastViewport toast={toast} onDismiss={dismissToast} />
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-10 text-center bg-slate-50">
          <AlertTriangle size={36} className="text-red-500" />
          <h3 className="m-0 font-bold text-slate-900 text-lg">Examination Not Available</h3>
          <p className="text-slate-500 text-sm max-w-md m-0">
            {loadError}
          </p>
          <Button variant="primary" onClick={() => setCurrentPage('my-courses')}>
            Return to My Courses
          </Button>
        </div>
      </>
    );
  }

  if (!assessment) {
    if (!selectedAssessmentId) {
      return (
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-10 bg-slate-50">
          <p className="text-slate-500 text-sm">No assessment selected.</p>
          <Button variant="primary" onClick={() => setCurrentPage('learner-dashboard')}>
            Return to Dashboard
          </Button>
        </div>
      );
    }
    return (
      <>
        <ToastViewport toast={toast} onDismiss={dismissToast} />
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-10 bg-slate-50">
          <Loader2 className="w-9 h-9 animate-spin text-blue-600" />
          <p className="text-slate-500 text-sm">Loading proctored examination environment...</p>
        </div>
      </>
    );
  }

  // ===================== RESULTS VIEW =====================
  if (result) {
    return (
      <>
        <ToastViewport toast={toast} onDismiss={dismissToast} />
        <div className="bg-slate-50 min-h-screen px-4 sm:px-6 py-12">
          <div className="max-w-2xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="bg-white border border-slate-200 rounded-2xl px-6 sm:px-8 py-10 text-center shadow-sm"
            >
              <div
                className={cn(
                  'w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5 border',
                  result.passed
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-red-50 text-red-800 border-red-200'
                )}
              >
                {result.passed ? <Award size={36} /> : <AlertTriangle size={36} />}
              </div>

              <div className="mb-2.5">
                <Badge variant={result.passed ? 'verified' : 'danger'} size="md" className="uppercase tracking-wider">
                  {result.passed ? 'Examination Passed' : 'Passing Threshold Not Reached'}
                </Badge>
              </div>

              <h1 className="text-4xl font-extrabold text-slate-950 m-0 mb-2.5 tracking-tight">
                Score: {result.score}%
              </h1>

              <p className="text-slate-600 text-sm max-w-md mx-auto mb-7 leading-relaxed">
                {result.passed
                  ? 'Congratulations! You have demonstrated core mastery of this syllabus. Your verifiable digital certificate has been generated.'
                  : `A passing benchmark of ${assessment.passingScorePct}% is required for certification. You may review module lectures and retake this exam.`}
              </p>

              {/* Verifiable Certificate Preview if passed */}
              {result.passed && result.certificate && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 mb-7 text-left flex items-center justify-between flex-wrap gap-4">
                  <div>
                    <div className="text-xs text-slate-500 font-bold uppercase tracking-wider">
                      Cryptographic Certificate Issued
                    </div>
                    <div className="text-base font-bold text-slate-950 mt-0.5 font-mono">
                      {result.certificate.certificateNumber}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Accredited by {result.certificate.institutionName || 'Institutional Partner'}
                    </div>
                  </div>

                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => openVerification(result.certificate!.certificateNumber)}
                    icon={<QrCode size={15} />}
                  >
                    Verify Credential
                  </Button>
                </div>
              )}

              <div className="flex justify-center gap-3">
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

  // ===================== EXAM PLAYER VIEW =====================
  const currentQ = assessment.questions[currentQIndex];
  const isTimeCritical = timeLeft < 300; // less than 5 mins

  return (
    <>
      <ToastViewport toast={toast} onDismiss={dismissToast} />
      <div className="bg-slate-50 min-h-screen flex flex-col text-slate-900">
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

        {/* Top Proctoring & Timer Header */}
        <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/85 px-4 sm:px-6 py-3 flex flex-wrap justify-between items-center gap-3 sticky top-0 z-10 shadow-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-800 px-3 py-1 rounded-full text-xs font-bold border border-blue-200/80">
              <ShieldCheck size={14} className="text-blue-600" />
              <span>Proctored Assessment</span>
            </span>
            <span className="font-extrabold text-slate-950 text-sm sm:text-base tracking-tight">
              {assessment.title}
            </span>
          </div>

          <div className="flex items-center gap-3.5">
            {/* Time Remaining Pill */}
            <div
              className={cn(
                'flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold border tabular-nums shadow-xs',
                isTimeCritical
                  ? 'bg-red-50 text-red-600 border-red-200 animate-pulse'
                  : 'bg-slate-100/90 text-slate-950 border-slate-200'
              )}
            >
              <Clock size={14} />
              <span>Time Left: {formatTimer(timeLeft)}</span>
            </div>

            <Button
              size="sm"
              variant="primary"
              onClick={handleSubmit}
              isLoading={isSubmitting}
            >
              Submit Exam
            </Button>
          </div>
        </header>

        {/* Exam Body */}
        <main className="flex-1 max-w-3xl w-full mx-auto my-8 px-4 sm:px-6">
          {/* Question Palette Navigator */}
          <div className="bg-white border border-slate-200/85 rounded-2xl p-3.5 sm:p-4 mb-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {assessment.questions.map((q, idx) => {
                const isAnswered = selectedAnswers[q.id] !== undefined;
                const isCurrent = idx === currentQIndex;
                return (
                  <button
                    key={q.id || idx}
                    type="button"
                    onClick={() => setCurrentQIndex(idx)}
                    aria-label={`Jump to question ${idx + 1}`}
                    className={cn(
                      'w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer border',
                      isCurrent
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-transparent shadow-sm scale-105'
                        : isAnswered
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    )}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="text-xs font-semibold text-slate-500 tabular-nums">
              {Object.keys(selectedAnswers).length} / {assessment.questions.length} answered
            </div>
          </div>

          {/* Question Counter Card */}
          <div className="flex justify-between items-center mb-3.5">
            <span className="text-xs sm:text-sm text-slate-600 font-bold">
              Question {currentQIndex + 1} of {assessment.questions.length}
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-xs text-blue-700 font-extrabold">
              {currentQ.points} Points
            </span>
          </div>

          {/* Question Card */}
          <motion.div
            key={currentQ.id || currentQIndex}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-elevated mb-6"
          >
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 mb-5 leading-snug">
              {currentQ.prompt}
            </h2>

            {/* Options Radio List */}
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
                        ? 'border-blue-600 bg-blue-50/50 shadow-xs ring-2 ring-blue-600/15'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80'
                    )}
                  >
                    <div
                      className={cn(
                        'w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 transition-colors border',
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      )}
                    >
                      {letter}
                    </div>
                    <span
                      className={cn(
                        'text-sm sm:text-base flex-1',
                        isSelected ? 'text-slate-950 font-semibold' : 'text-slate-700 font-normal'
                      )}
                    >
                      {opt}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.div>

          {/* Navigation Controls */}
          <div className="flex justify-between items-center">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setCurrentQIndex(Math.max(0, currentQIndex - 1))}
              disabled={currentQIndex === 0}
              icon={<ArrowLeft size={14} />}
            >
              Previous
            </Button>

            {currentQIndex < assessment.questions.length - 1 ? (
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
                onClick={handleSubmit}
                isLoading={isSubmitting}
              >
                Finish & Submit Exam
              </Button>
            )}
          </div>
        </main>
      </div>
    </>
  );
};
