import React, { useState } from 'react';
import {
  Award,
  Clock,
  ShieldCheck,
  Sparkles,
  Plus,
  Trash2,
  FileText,
  HelpCircle,
  UploadCloud,
  Download,
  Eye,
  Copy,
  ChevronUp,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Bookmark,
} from 'lucide-react';
import { ICourse } from '../../types';
import { ImportedExamData } from '../../lib/examImport';
import { Button, Badge, Modal } from '../ui';
import { ExamImportModal } from './ExamImportModal';
import { AiQuizGeneratorModal } from './AiQuizGeneratorModal';
import { cn } from '../../lib/utils';

export interface EditableQuestion {
  id: string;
  type: 'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'ESSAY';
  prompt: string;
  options: string[];
  correctAnswerIndex: number;
  acceptableAnswers?: string[];
  points: number;
  explanation?: string;
}

export interface ExamQuestionBuilderProps {
  courseTitle?: string;
  targetCourseId?: string;
  targetModuleId?: string;
  onDraftSaved?: (assessment: any) => void;
  quizMode?: 'PRACTICE' | 'GRADED' | 'MANDATORY';
  setQuizMode?: (val: 'PRACTICE' | 'GRADED' | 'MANDATORY') => void;
  maxAttempts?: number;
  setMaxAttempts?: (val: number) => void;
  releaseResultsImmediately?: boolean;
  setReleaseResultsImmediately?: (val: boolean) => void;
  examTitle: string;
  setExamTitle: (val: string) => void;
  examType: 'FINAL_EXAM' | 'MIDTERM' | 'QUIZ' | 'ASSIGNMENT';
  setExamType: (val: 'FINAL_EXAM' | 'MIDTERM' | 'QUIZ' | 'ASSIGNMENT') => void;
  examInstructions: string;
  setExamInstructions: (val: string) => void;
  examDuration: number;
  setExamDuration: (val: number) => void;
  passingGrade: number;
  setPassingGrade: (val: number) => void;
  issueCertificate: boolean;
  setIssueCertificate: (val: boolean) => void;
  certificateTitle: string;
  setCertificateTitle: (val: string) => void;
  antiCheatingEnabled: boolean;
  setAntiCheatingEnabled: (val: boolean) => void;
  hlsTranscoding?: boolean;
  setHlsTranscoding?: (val: boolean) => void;
  showBandwidthOption?: boolean;
  questions: EditableQuestion[];
  setQuestions: (qs: EditableQuestion[]) => void;
  existingCourses?: ICourse[];
  onNotify?: (title: string, description: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const ExamQuestionBuilder: React.FC<ExamQuestionBuilderProps> = ({
  courseTitle,
  targetCourseId,
  targetModuleId,
  onDraftSaved,
  quizMode = 'GRADED',
  setQuizMode,
  maxAttempts = 3,
  setMaxAttempts,
  releaseResultsImmediately = true,
  setReleaseResultsImmediately,
  examTitle,
  setExamTitle,
  examType,
  setExamType,
  examInstructions,
  setExamInstructions,
  examDuration,
  setExamDuration,
  passingGrade,
  setPassingGrade,
  issueCertificate,
  setIssueCertificate,
  certificateTitle,
  setCertificateTitle,
  antiCheatingEnabled,
  setAntiCheatingEnabled,
  hlsTranscoding = true,
  setHlsTranscoding,
  showBandwidthOption = false,
  questions,
  setQuestions,
  existingCourses = [],
  onNotify,
}) => {
  const [showImportModal, setShowImportModal] = useState(false);
  const [showAiGeneratorModal, setShowAiGeneratorModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [previewMode, setPreviewMode] = useState<'taking' | 'review'>('taking');
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, number | string>>({});
  const [previewFlags, setPreviewFlags] = useState<Record<string, boolean>>({});

  const inputCls =
    'w-full h-10 px-3 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground';

  const handleAddQuestion = (type: 'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'ESSAY' = 'MCQ') => {
    const newQ: EditableQuestion = {
      id: `q-${Date.now().toString().slice(-4)}-${Math.random().toString(36).slice(2, 5)}`,
      type,
      prompt: '',
      options: type === 'TRUE_FALSE' ? ['True', 'False'] : type === 'MCQ' ? ['', '', '', ''] : [],
      correctAnswerIndex: 0,
      acceptableAnswers: type === 'SHORT_ANSWER' ? [] : undefined,
      points: type === 'ESSAY' ? 20 : 10,
    };
    setQuestions([...questions, newQ]);
  };

  const handleRemoveQuestion = (qIndex: number) => {
    setQuestions(questions.filter((_, idx) => idx !== qIndex));
  };

  const handleMoveQuestion = (qIndex: number, dir: -1 | 1) => {
    const target = qIndex + dir;
    if (target < 0 || target >= questions.length) return;
    const copy = [...questions];
    const [item] = copy.splice(qIndex, 1);
    copy.splice(target, 0, item);
    setQuestions(copy);
  };

  const handleDuplicateQuestion = (qIndex: number) => {
    const orig = questions[qIndex];
    const clone: EditableQuestion = {
      ...orig,
      id: `q-copy-${Date.now().toString().slice(-4)}-${Math.random().toString(36).slice(2, 5)}`,
      options: [...orig.options],
    };
    const copy = [...questions];
    copy.splice(qIndex + 1, 0, clone);
    setQuestions(copy);
  };

  const handleUpdateQuestion = (qIndex: number, field: keyof EditableQuestion, val: any) => {
    const updated = [...questions];
    updated[qIndex] = { ...updated[qIndex], [field]: val };
    setQuestions(updated);
  };

  const handleAddOption = (qIndex: number) => {
    const updated = [...questions];
    if (updated[qIndex].options.length >= 6) return;
    updated[qIndex] = {
      ...updated[qIndex],
      options: [...updated[qIndex].options, `Option ${String.fromCharCode(65 + updated[qIndex].options.length)}`],
    };
    setQuestions(updated);
  };

  const handleRemoveOption = (qIndex: number, optIndex: number) => {
    const updated = [...questions];
    if (updated[qIndex].options.length <= 2) return;
    const nextOptions = updated[qIndex].options.filter((_, idx) => idx !== optIndex);
    const nextCorrect =
      updated[qIndex].correctAnswerIndex >= nextOptions.length
        ? 0
        : updated[qIndex].correctAnswerIndex;
    updated[qIndex] = { ...updated[qIndex], options: nextOptions, correctAnswerIndex: nextCorrect };
    setQuestions(updated);
  };

  const handleUpdateOption = (qIndex: number, optIndex: number, text: string) => {
    const updated = [...questions];
    const nextOptions = [...updated[qIndex].options];
    nextOptions[optIndex] = text;
    updated[qIndex] = { ...updated[qIndex], options: nextOptions };
    setQuestions(updated);
  };

  const handleImportComplete = (data: ImportedExamData, mode: 'append' | 'replace') => {
    if (data.title && !examTitle.trim()) setExamTitle(data.title);
    if (data.type && mode === 'replace') setExamType(data.type);
    if (data.instructions && mode === 'replace') setExamInstructions(data.instructions);
    if (data.durationMinutes && mode === 'replace') setExamDuration(data.durationMinutes);
    if (data.passingScorePct && mode === 'replace') setPassingGrade(data.passingScorePct);
    if (typeof data.issueCertificate === 'boolean' && mode === 'replace') {
      setIssueCertificate(data.issueCertificate);
    }
    if (data.certificateTitle && !certificateTitle.trim()) {
      setCertificateTitle(data.certificateTitle);
    }

    const nextQuestions = mode === 'replace' ? data.questions : [...questions, ...data.questions];
    setQuestions(nextQuestions);
    onNotify?.(
      'Exam Questions Imported',
      `Imported ${data.questions.length} questions (${mode === 'replace' ? 'replaced existing list' : 'appended to builder'}).`,
      'success'
    );
  };

  const handleExportJson = () => {
    const payload = {
      title: examTitle || `${courseTitle || 'Course'} Assessment`,
      type: examType,
      instructions: examInstructions,
      durationMinutes: examDuration,
      passingScorePct: passingGrade,
      issueCertificate,
      certificateTitle: certificateTitle || undefined,
      questions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(examTitle || 'exam').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const validPreviewQuestions = questions.filter((q) => q.prompt.trim().length > 0);
  const currentPreviewQ = validPreviewQuestions[previewIdx] || validPreviewQuestions[0];

  return (
    <div className="space-y-6">
      {/* Exam Parameters & Certificate Settings Card */}
      <div className="bg-surface-subtle border border-border rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm sm:text-base text-foreground flex items-center gap-2">
            <Award size={18} className="text-blue-700 dark:text-sky-400" />
            <span>Examination, Quiz &amp; Certificate Settings</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowAiGeneratorModal(true)}
              icon={<Sparkles size={14} className="text-indigo-600 dark:text-indigo-400" />}
            >
              AI Quiz Generator
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowImportModal(true)}
              icon={<UploadCloud size={14} />}
            >
              Import Exam / Quiz
            </Button>
            {questions.length > 0 && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleExportJson}
                  icon={<Download size={14} />}
                >
                  Export JSON
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    if (validPreviewQuestions.length === 0) {
                      onNotify?.('No Questions Ready', 'Add or import at least one question with a prompt to preview.', 'warning');
                      return;
                    }
                    setPreviewIdx(0);
                    setPreviewMode('taking');
                    setPreviewAnswers({});
                    setPreviewFlags({});
                    setShowPreviewModal(true);
                  }}
                  icon={<Eye size={14} />}
                >
                  Student Preview
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-foreground mb-1.5">
              Examination / Quiz Title
            </label>
            <input
              type="text"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              placeholder={courseTitle ? `${courseTitle} Official Examination` : 'Official Certificate Examination'}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1.5">
              Assessment Classification
            </label>
            <select
              value={examType}
              onChange={(e) => {
                const nextType = e.target.value as any;
                setExamType(nextType);
                if (nextType === 'QUIZ') setIssueCertificate(false);
                if (nextType === 'FINAL_EXAM' || nextType === 'MIDTERM') setIssueCertificate(true);
              }}
              className={inputCls}
            >
              <option value="FINAL_EXAM">Final Certification Examination</option>
              <option value="MIDTERM">Proctored Midterm Exam</option>
              <option value="QUIZ">Curriculum Knowledge Quiz</option>
              <option value="ASSIGNMENT">Graded Practical Assignment</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-foreground mb-1.5">
              Time Limit (Minutes)
            </label>
            <div className="flex items-center gap-2">
              <Clock size={16} className="text-muted-foreground" />
              <input
                type="number"
                value={examDuration}
                onChange={(e) => setExamDuration(Math.max(1, Math.min(360, parseInt(e.target.value, 10) || 30)))}
                min={1}
                max={360}
                className="h-10 w-24 px-3 rounded-xl border border-input bg-surface text-sm font-bold text-foreground outline-none focus:border-blue-600"
              />
              <span className="text-xs text-muted-foreground">minutes</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1.5">
              Minimum Passing Grade (%)
            </label>
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-muted-foreground" />
              <input
                type="number"
                value={passingGrade}
                onChange={(e) => setPassingGrade(Math.max(40, Math.min(100, parseInt(e.target.value, 10) || 75)))}
                min={40}
                max={100}
                className="h-10 w-24 px-3 rounded-xl border border-input bg-surface text-sm font-bold text-foreground outline-none focus:border-blue-600"
              />
              <span className="text-xs text-muted-foreground">% required to pass</span>
            </div>
          </div>
        </div>

        {/* Exam Certificate Award Configuration */}
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-bold text-sm text-foreground flex items-center gap-1.5">
                <Award size={16} className="text-emerald-600 dark:text-emerald-400" />
                <span>Issue Verifiable Exam Certificate Upon Passing</span>
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Automatically generates a SHA-256 certificate when a learner scores {passingGrade}% or above.
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="Issue Verifiable Exam Certificate Upon Passing"
              checked={issueCertificate}
              onChange={(e) => setIssueCertificate(e.target.checked)}
              className="w-4 h-4 accent-emerald-600 cursor-pointer"
            />
          </div>

          {issueCertificate && (
            <div>
              <label className="block text-xs font-bold text-muted-foreground mb-1">
                Custom Certificate Title (Optional)
              </label>
              <input
                type="text"
                value={certificateTitle}
                onChange={(e) => setCertificateTitle(e.target.value)}
                placeholder="e.g. Certificate of Mastery in Distributed Systems"
                className={inputCls}
              />
            </div>
          )}
        </div>

        {/* Optional Chapter Quiz Mode, Attempts & Release Governance */}
        {(setQuizMode || setMaxAttempts || setReleaseResultsImmediately) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 bg-card border border-border rounded-xl p-4">
            {setQuizMode && (
              <div>
                <label className="block text-xs font-bold text-foreground mb-1.5">
                  Assessment Mode
                </label>
                <select
                  aria-label="Assessment Mode"
                  value={quizMode}
                  onChange={(e) => setQuizMode(e.target.value as any)}
                  className={inputCls}
                >
                  <option value="GRADED">Graded Assessment</option>
                  <option value="PRACTICE">Practice Quiz (Formative)</option>
                  <option value="MANDATORY">Mandatory Gate (Unlocks Next Chapter)</option>
                </select>
              </div>
            )}
            {setMaxAttempts && (
              <div>
                <label className="block text-xs font-bold text-foreground mb-1.5">
                  Max Allowed Attempts (0 = Unlimited)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(Math.max(0, Math.min(50, parseInt(e.target.value, 10) || 0)))}
                  className={inputCls}
                />
              </div>
            )}
            {setReleaseResultsImmediately && (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface-subtle border border-border">
                <div>
                  <div className="text-xs font-bold text-foreground">Immediate Result Release</div>
                  <div className="text-[11px] text-muted-foreground">Show score &amp; answer key after submit</div>
                </div>
                <input
                  type="checkbox"
                  aria-label="Immediate Result Release"
                  checked={releaseResultsImmediately}
                  onChange={(e) => setReleaseResultsImmediately(e.target.checked)}
                  className="w-4 h-4 accent-blue-600 cursor-pointer"
                />
              </div>
            )}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-foreground mb-1.5">
            Candidate Instructions
          </label>
          <textarea
            value={examInstructions}
            onChange={(e) => setExamInstructions(e.target.value)}
            rows={2}
            className="w-full px-3 py-2 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 resize-y"
          />
        </div>

        {/* Anti-Cheating & Optional Media Toggles */}
        <div className={cn('grid gap-3 mt-1', showBandwidthOption ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1')}>
          <div className="flex items-center justify-between px-3.5 py-3 bg-card rounded-xl border border-border">
            <div>
              <div className="font-bold text-sm text-foreground flex items-center gap-1.5">
                <ShieldCheck size={15} className="text-blue-700 dark:text-sky-400" />
                <span>Anti-Cheating Telemetry</span>
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Enforces tab focus &amp; detects window blur
              </div>
            </div>
            <input
              type="checkbox"
              checked={antiCheatingEnabled}
              onChange={(e) => setAntiCheatingEnabled(e.target.checked)}
              className="w-4 h-4 accent-blue-700 cursor-pointer"
            />
          </div>

          {showBandwidthOption && setHlsTranscoding && (
            <div className="flex items-center justify-between px-3.5 py-3 bg-card rounded-xl border border-border">
              <div>
                <div className="font-bold text-sm text-foreground flex items-center gap-1.5">
                  <Sparkles size={15} className="text-blue-700 dark:text-sky-400" />
                  <span>Adaptive Multi-Bitrate</span>
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  Optimizes video streaming quality dynamically
                </div>
              </div>
              <input
                type="checkbox"
                checked={hlsTranscoding}
                onChange={(e) => setHlsTranscoding(e.target.checked)}
                className="w-4 h-4 accent-blue-700 cursor-pointer"
              />
            </div>
          )}
        </div>
      </div>

      {/* Questions Section Header */}
      <div className="flex items-center justify-between flex-wrap gap-2.5">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base sm:text-lg font-extrabold text-foreground m-0">
              Curated Questions ({questions.length})
            </h3>
            <Badge variant="primary" size="sm">
              Total Exam Marks: {questions.reduce((sum, item) => sum + (Number(item.points) || 0), 0)}
            </Badge>
          </div>
          <p className="text-muted-foreground text-xs mt-0.5 mb-0">
            Assign individual marks per question, choose types, or import external question banks.
          </p>
        </div>

        <div className="flex gap-2 flex-wrap">
          <Button type="button" variant="secondary" size="sm" onClick={() => handleAddQuestion('MCQ')} icon={<Plus size={14} />}>
            Add MCQ
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => handleAddQuestion('TRUE_FALSE')} icon={<Plus size={14} />}>
            Add True/False
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => handleAddQuestion('SHORT_ANSWER')} icon={<Plus size={14} />}>
            Add Short Answer
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => handleAddQuestion('ESSAY')} icon={<Plus size={14} />}>
            Add Essay
          </Button>
        </div>
      </div>

      {/* Question Cards List */}
      <div className="flex flex-col gap-4">
        {questions.length === 0 ? (
          <div className="bg-card border-2 border-dashed border-border rounded-2xl py-9 px-5 text-center">
            <FileText size={38} className="text-muted-foreground mx-auto mb-3" />
            <h4 className="m-0 mb-1.5 text-base font-bold text-foreground">
              No Questions Added Yet
            </h4>
            <p className="mt-0 mx-auto mb-5 text-sm text-muted-foreground max-w-md">
              Build questions manually or click <strong className="text-foreground">Import Exam / Quiz</strong> to import from CSV, JSON, plain text, URL, or another course.
            </p>
            <div className="flex gap-2.5 justify-center flex-wrap">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setShowImportModal(true)}
                icon={<UploadCloud size={14} />}
              >
                Import Exam / Quiz
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => handleAddQuestion('MCQ')} icon={<Plus size={14} />}>
                + Add Multiple Choice
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => handleAddQuestion('TRUE_FALSE')} icon={<Plus size={14} />}>
                + Add True / False
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => handleAddQuestion('ESSAY')} icon={<Plus size={14} />}>
                + Add Essay
              </Button>
            </div>
          </div>
        ) : (
          questions.map((q, qIdx) => (
            <div key={q.id || qIdx} className="bg-card border border-border rounded-2xl p-5 shadow-xs transition-colors">
              {/* Question Header Bar */}
              <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-border flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="bg-slate-900 dark:bg-blue-600 text-white font-extrabold text-xs px-2.5 py-0.5 rounded-md">
                    Question {qIdx + 1}
                  </span>
                  <Badge
                    variant={q.type === 'MCQ' ? 'primary' : q.type === 'TRUE_FALSE' ? 'verified' : 'pending'}
                    size="sm"
                  >
                    {q.type === 'MCQ' ? 'Multiple Choice' : q.type === 'TRUE_FALSE' ? 'True / False' : q.type === 'SHORT_ANSWER' ? 'Short Answer' : 'Essay Prompt'}
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 mr-1">
                    <span className="text-xs font-semibold text-muted-foreground">Mark:</span>
                    <input
                      type="number"
                      aria-label={`Question ${qIdx + 1} mark`}
                      value={q.points}
                      onChange={(e) => handleUpdateQuestion(qIdx, 'points', Math.max(1, parseInt(e.target.value, 10) || 1))}
                      min={1}
                      max={1000}
                      className="w-16 h-8 rounded-lg border border-input bg-surface text-foreground text-xs font-bold text-center px-1 outline-none focus:border-blue-600"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={qIdx === 0}
                    onClick={() => handleMoveQuestion(qIdx, -1)}
                    title="Move question up"
                    className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronUp size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={qIdx === questions.length - 1}
                    onClick={() => handleMoveQuestion(qIdx, 1)}
                    title="Move question down"
                    className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronDown size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateQuestion(qIdx)}
                    title="Duplicate question"
                    className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-blue-700 dark:hover:text-sky-400 cursor-pointer"
                  >
                    <Copy size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveQuestion(qIdx)}
                    title="Remove question"
                    className="p-1.5 rounded-lg text-muted-foreground hover:bg-red-50 dark:hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer transition-colors"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {/* Question Prompt Field */}
              <div className="mb-3.5">
                <label className="block text-xs font-bold text-foreground mb-1">
                  Question Text &amp; Prompt *
                </label>
                <textarea
                  value={q.prompt}
                  onChange={(e) => handleUpdateQuestion(qIdx, 'prompt', e.target.value)}
                  placeholder="Type the exact question prompt here..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 resize-y placeholder:text-muted-foreground"
                  required
                />
              </div>

              {/* MCQ Options Configuration */}
              {q.type === 'MCQ' && (
                <div>
                  <div className="text-xs font-bold text-foreground mb-2 flex items-center justify-between">
                    <span>Answer Choices (Select radio button for the correct answer):</span>
                    {q.options.length < 6 && (
                      <button
                        type="button"
                        onClick={() => handleAddOption(qIdx)}
                        className="bg-transparent border-0 text-blue-700 dark:text-sky-400 hover:text-blue-800 font-bold text-xs cursor-pointer inline-flex items-center gap-1"
                      >
                        <Plus size={13} /> Add Choice
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col gap-2">
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = q.correctAnswerIndex === optIdx;
                      return (
                        <div
                          key={optIdx}
                          className={cn(
                            'flex items-center gap-2.5 border rounded-xl px-3 py-2 transition-all',
                            isCorrect
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40'
                              : 'bg-surface-subtle border-border'
                          )}
                        >
                          <label className="flex items-center gap-1.5 cursor-pointer m-0">
                            <input
                              type="radio"
                              name={`correct-ans-${q.id}-${qIdx}`}
                              checked={isCorrect}
                              onChange={() => handleUpdateQuestion(qIdx, 'correctAnswerIndex', optIdx)}
                              className="w-4 h-4 accent-emerald-600 cursor-pointer"
                            />
                            <span className={cn('text-xs font-extrabold w-5', isCorrect ? 'text-emerald-800 dark:text-emerald-300' : 'text-muted-foreground')}>
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                          </label>

                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => handleUpdateOption(qIdx, optIdx, e.target.value)}
                            placeholder={`Option ${String.fromCharCode(65 + optIdx)} description...`}
                            className="flex-1 h-8 px-2.5 rounded-lg border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 placeholder:text-muted-foreground"
                            required
                          />

                          {isCorrect && (
                            <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                              Correct Key ✓
                            </span>
                          )}

                          {q.options.length > 2 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveOption(qIdx, optIdx)}
                              title="Remove option"
                              className="bg-transparent border-0 text-muted-foreground hover:text-red-500 cursor-pointer p-0.5"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* True / False Configuration */}
              {q.type === 'TRUE_FALSE' && (
                <div>
                  <div className="text-xs font-bold text-foreground mb-2">Correct Answer Key:</div>
                  <div className="flex flex-col sm:flex-row gap-3.5">
                    {['True', 'False'].map((label, optIdx) => {
                      const isCorrect = q.correctAnswerIndex === optIdx;
                      return (
                        <label
                          key={label}
                          className={cn(
                            'flex-1 flex items-center gap-2.5 px-4 py-2.5 rounded-xl border cursor-pointer transition-colors',
                            isCorrect
                              ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15'
                              : 'border-border bg-surface-subtle'
                          )}
                        >
                          <input
                            type="radio"
                            name={`tf-ans-${q.id}-${qIdx}`}
                            checked={isCorrect}
                            onChange={() => handleUpdateQuestion(qIdx, 'correctAnswerIndex', optIdx)}
                            className="w-4 h-4 accent-emerald-600 cursor-pointer"
                          />
                          <span className={cn('text-sm font-bold', isCorrect ? 'text-emerald-800 dark:text-emerald-300' : 'text-foreground')}>
                            {label} {isCorrect ? '(Correct Key ✓)' : ''}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Short Answer Auto-Match Configuration */}
              {q.type === 'SHORT_ANSWER' && (
                <div className="bg-blue-50/70 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 px-3.5 py-3 rounded-xl space-y-2">
                  <div className="text-xs font-bold text-foreground">
                    Accepted Short Answers (Optional — separate synonyms with "|", or leave empty for manual grading)
                  </div>
                  <input
                    type="text"
                    value={(q.acceptableAnswers || []).join(' | ')}
                    onChange={(e) =>
                      handleUpdateQuestion(
                        qIdx,
                        'acceptableAnswers',
                        e.target.value
                          .split('|')
                          .map((item) => item.trim())
                          .filter(Boolean)
                      )
                    }
                    placeholder="e.g., Paxos | Raft consensus"
                    className="w-full h-9 px-3 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-card text-xs text-foreground placeholder:text-muted-foreground"
                  />
                </div>
              )}

              {/* Essay Configuration Note */}
              {q.type === 'ESSAY' && (
                <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-3.5 py-2.5 rounded-xl text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <HelpCircle size={16} className="shrink-0" />
                  <span>
                    Essay and open-ended written responses are graded manually before certificate issuance.
                  </span>
                </div>
              )}

              {/* Optional Explanation / Study Rationale */}
              <div className="mt-3 pt-3 border-t border-border">
                <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                  Optional Explanation / Grading Rationale
                </label>
                <input
                  type="text"
                  value={q.explanation || ''}
                  onChange={(e) => handleUpdateQuestion(qIdx, 'explanation', e.target.value)}
                  placeholder="Optional answer explanation or grading rubric note..."
                  className="w-full h-8 px-3 rounded-lg border border-input bg-surface-subtle text-xs text-foreground outline-none focus:border-blue-600 focus:bg-card placeholder:text-muted-foreground"
                />
              </div>
            </div>
          ))
        )}
      </div>

      {/* Exam Import Modal */}
      <ExamImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        existingCourses={existingCourses}
        targetCourseId={targetCourseId}
        targetModuleId={targetModuleId}
        onDraftSaved={onDraftSaved}
        onImport={handleImportComplete}
      />

      {/* Smart Learner Preview Modal (Next / Previous + Before-Submit Review) */}
      <Modal
        isOpen={showPreviewModal}
        onClose={() => setShowPreviewModal(false)}
        title={`Learner Preview: ${examTitle || `${courseTitle || 'Course'} Assessment`}`}
        subtitle={`${validPreviewQuestions.length} Questions • ${examDuration} min • Pass ${passingGrade}% ${issueCertificate ? '• Certificate Enabled' : ''}`}
        icon={<Eye size={20} />}
        maxWidth={760}
      >
        {currentPreviewQ && (
          <div className="space-y-5">
            {previewMode === 'taking' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {validPreviewQuestions.map((pq, i) => (
                      <button
                        key={pq.id || i}
                        type="button"
                        onClick={() => setPreviewIdx(i)}
                        className={cn(
                          'w-7 h-7 rounded-lg text-xs font-bold border cursor-pointer',
                          i === previewIdx
                            ? 'bg-blue-600 text-white border-blue-600'
                            : previewFlags[pq.id]
                              ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                              : previewAnswers[pq.id] !== undefined
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                                : 'bg-surface-subtle text-muted-foreground border-border'
                        )}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('review')}
                    className="text-xs font-bold text-blue-700 dark:text-sky-400 hover:text-blue-800 cursor-pointer"
                  >
                    Preview Review Screen →
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-muted-foreground">
                      Question {previewIdx + 1} of {validPreviewQuestions.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewFlags((f) => ({ ...f, [currentPreviewQ.id]: !f[currentPreviewQ.id] }))
                      }
                      className={cn(
                        'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer',
                        previewFlags[currentPreviewQ.id]
                          ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-300'
                          : 'bg-card border-border text-muted-foreground'
                      )}
                    >
                      <Bookmark size={12} />
                      <span>{previewFlags[currentPreviewQ.id] ? 'Flagged' : 'Flag'}</span>
                    </button>
                  </div>
                  <h4 className="text-base font-extrabold text-foreground mb-4">
                    {currentPreviewQ.prompt}
                  </h4>

                  {currentPreviewQ.type === 'ESSAY' ? (
                    <textarea
                      rows={4}
                      value={String(previewAnswers[currentPreviewQ.id] || '')}
                      onChange={(e) =>
                        setPreviewAnswers((a) => ({ ...a, [currentPreviewQ.id]: e.target.value }))
                      }
                      placeholder="Student essay response input..."
                      className="w-full p-3 rounded-xl border border-input bg-surface text-foreground text-sm outline-none focus:border-blue-600 placeholder:text-muted-foreground"
                    />
                  ) : (
                    <div className="space-y-2">
                      {currentPreviewQ.options.map((opt, idx) => {
                        const selected = previewAnswers[currentPreviewQ.id] === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setPreviewAnswers((a) => ({ ...a, [currentPreviewQ.id]: idx }))}
                            className={cn(
                              'w-full text-left flex items-center gap-3 px-4 py-2.5 rounded-xl border text-sm cursor-pointer transition-colors',
                              selected
                                ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-blue-500/15 font-semibold text-foreground'
                                : 'border-border bg-card text-foreground/90 hover:bg-surface-subtle'
                            )}
                          >
                            <span className="font-extrabold text-xs">{String.fromCharCode(65 + idx)}.</span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center pt-3 border-t border-border">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={previewIdx === 0}
                    onClick={() => setPreviewIdx(Math.max(0, previewIdx - 1))}
                    icon={<ArrowLeft size={14} />}
                  >
                    Previous
                  </Button>
                  {previewIdx < validPreviewQuestions.length - 1 ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setPreviewIdx(previewIdx + 1)}
                      rightIcon={<ArrowRight size={14} />}
                    >
                      Next
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setPreviewMode('review')}
                      icon={<CheckCircle2 size={14} />}
                    >
                      Review Answers
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="text-sm font-extrabold text-foreground">
                  Student Pre-Submission Review Screen
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {validPreviewQuestions.map((pq, idx) => {
                    const ans = previewAnswers[pq.id];
                    const answered =
                      pq.type === 'ESSAY' ? Boolean(String(ans || '').trim()) : typeof ans === 'number';
                    return (
                      <div
                        key={pq.id || idx}
                        className="p-3 rounded-xl border border-border bg-surface-subtle flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-foreground truncate">
                            Q{idx + 1}. {pq.prompt}
                          </div>
                          <div className="text-muted-foreground mt-0.5 truncate">
                            {answered
                              ? pq.type === 'ESSAY'
                                ? `Written: ${String(ans)}`
                                : `Selected: ${String.fromCharCode(65 + Number(ans))}. ${pq.options[Number(ans)]}`
                              : 'Not answered yet'}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setPreviewIdx(idx);
                            setPreviewMode('taking');
                          }}
                        >
                          Edit
                        </Button>
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between pt-2 border-t border-border">
                  <Button type="button" variant="secondary" size="sm" onClick={() => setPreviewMode('taking')}>
                    Back to Questions
                  </Button>
                  <Button type="button" variant="primary" size="sm" onClick={() => setShowPreviewModal(false)}>
                    Close Preview
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <AiQuizGeneratorModal
        isOpen={showAiGeneratorModal}
        onClose={() => setShowAiGeneratorModal(false)}
        onImportQuestions={(generatedQuestions) => {
          setQuestions([...questions, ...generatedQuestions]);
          onNotify?.(
            'AI Questions Inserted',
            `Added ${generatedQuestions.length} Gemini-generated question(s) into the exam builder.`,
            'success'
          );
        }}
      />
    </div>
  );
};
