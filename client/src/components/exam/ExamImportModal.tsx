import React, { useState, useEffect } from 'react';
import {
  UploadCloud,
  FileText,
  Globe,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Download,
  Sparkles,
  Plus,
  Replace,
  Trash2,
  Edit3,
  FileSpreadsheet,
  Save,
} from 'lucide-react';
import { api } from '../../api';
import { ICourse, IAssessment } from '../../types';
import {
  ImportedExamData,
  ImportedQuestion,
  ImportValidationIssue,
  parseExamImportContent,
  buildSampleCsvTemplate,
  buildSampleJsonTemplate,
  buildSampleTextTemplate,
} from '../../lib/examImport';
import { Modal, Button, Badge } from '../ui';
import { GoogleClassroomImportTab } from './GoogleClassroomImportTab';
import { cn } from '../../lib/utils';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export interface ExamImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCourses?: ICourse[];
  targetCourseId?: string;
  targetModuleId?: string;
  onDraftSaved?: (assessment: IAssessment) => void;
  onImport: (data: ImportedExamData, mode: 'append' | 'replace') => void;
}

type ImportSourceTab = 'file' | 'paste' | 'url' | 'course' | 'google';

export const ExamImportModal: React.FC<ExamImportModalProps> = ({
  isOpen,
  onClose,
  existingCourses = [],
  targetCourseId,
  targetModuleId,
  onDraftSaved,
  onImport,
}) => {
  const [sourceTab, setSourceTab] = useState<ImportSourceTab>('file');
  const [rawInput, setRawInput] = useState('');
  const [formatHint, setFormatHint] = useState<'auto' | 'json' | 'csv' | 'text'>('auto');
  const [importUrl, setImportUrl] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');

  const [assocCourseId, setAssocCourseId] = useState(targetCourseId || existingCourses[0]?.id || '');
  const [assocModuleId, setAssocModuleId] = useState(targetModuleId || '');
  const [draftTitle, setDraftTitle] = useState('');
  const [editingPreviewIdx, setEditingPreviewIdx] = useState<number | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  const [parsedPreview, setParsedPreview] = useState<ImportedExamData | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isLoadingSource, setIsLoadingSource] = useState(false);

  useEffect(() => {
    if (targetCourseId) {
      setAssocCourseId(targetCourseId);
    } else if (!assocCourseId && existingCourses.length > 0) {
      setAssocCourseId(existingCourses[0].id);
    }
  }, [targetCourseId, existingCourses]);

  useEffect(() => {
    if (targetModuleId !== undefined) {
      setAssocModuleId(targetModuleId);
    }
  }, [targetModuleId]);

  const activeAssocCourse = existingCourses.find((c) => c.id === assocCourseId);
  const activeAssocModules = activeAssocCourse?.modules || [];

  const resetState = () => {
    setParsedPreview(null);
    setParseError(null);
    setEditingPreviewIdx(null);
  };

  const recomputeDuplicatesAndSet = (nextData: ImportedExamData) => {
    const seen = new Map<string, number>();
    const nonDupIssues = (nextData.issues || []).filter((iss) => iss.code !== 'DUPLICATE_QUESTION');
    const dupIssues: ImportValidationIssue[] = [];
    let dupCount = 0;

    nextData.questions.forEach((q, idx) => {
      const key = q.prompt.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!key) return;
      const prev = seen.get(key);
      if (prev !== undefined) {
        dupCount++;
        dupIssues.push({
          rowNumber: q.rowNumber || idx + 2,
          severity: 'warning',
          code: 'DUPLICATE_QUESTION',
          message: `Question #${idx + 1} duplicates Question #${prev}. Edit or delete before saving.`,
        });
      } else {
        seen.set(key, idx + 1);
      }
    });

    setParsedPreview({
      ...nextData,
      issues: [...nonDupIssues, ...dupIssues],
      duplicateCount: dupCount,
    });
  };

  const handleParseText = (text: string, hint: 'auto' | 'json' | 'csv' | 'text' = formatHint) => {
    setParseError(null);
    setParsedPreview(null);
    setEditingPreviewIdx(null);
    if (!text.trim()) return;
    try {
      const result = parseExamImportContent(text, hint);
      if (result.title) setDraftTitle(result.title);
      setParsedPreview(result);
    } catch (err: any) {
      setParseError(err?.message || 'Unable to parse questions from the provided content.');
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setParsedPreview(null);
    setEditingPreviewIdx(null);

    const ext = file.name.toLowerCase();
    const isXlsx = ext.endsWith('.xlsx');
    const isCsv = ext.endsWith('.csv');
    const isJson = ext.endsWith('.json');
    const isTxt = ext.endsWith('.txt');

    if (ext.endsWith('.xls')) {
      setParseError('Legacy Excel (.xls) binary files are not supported. Open in Excel and Save As -> Excel Workbook (.xlsx) or CSV (.csv).');
      e.target.value = '';
      return;
    }

    if (ext.endsWith('.xlsm')) {
      setParseError('Macro-enabled Excel (.xlsm) files are blocked for security. Save as standard .xlsx without macros.');
      e.target.value = '';
      return;
    }

    if (!isXlsx && !isCsv && !isJson && !isTxt) {
      setParseError('Unsupported file extension. Upload Excel (.xlsx) or CSV (.csv) examination templates (or JSON/TXT).');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setParseError('Uploaded file exceeds the 2 MB security limit.');
      e.target.value = '';
      return;
    }

    try {
      if (isXlsx || (isCsv && typeof api.parseExamImportFile === 'function')) {
        setIsLoadingSource(true);
        const serverResult = await api.parseExamImportFile(file, assocCourseId || undefined);
        const defaultTitle = file.name.replace(/\.(xlsx|csv)$/i, '').replace(/[_-]+/g, ' ').trim();
        if (defaultTitle) setDraftTitle(defaultTitle);
        setParsedPreview({
          title: defaultTitle || undefined,
          questions: serverResult.questions || [],
          warnings: (serverResult.issues || [])
            .filter((i) => i.severity === 'warning')
            .map((i) => i.message),
          issues: serverResult.issues || [],
          duplicateCount: serverResult.duplicateCount || 0,
          detectedFormat: serverResult.format,
        });
      } else {
        const text = await file.text();
        setRawInput(text);
        const hint: 'auto' | 'json' | 'csv' | 'text' = isJson ? 'json' : isCsv ? 'csv' : 'auto';
        setFormatHint(hint);
        handleParseText(text, hint);
      }
    } catch (err: any) {
      if (isCsv) {
        try {
          const text = await file.text();
          setRawInput(text);
          setFormatHint('csv');
          handleParseText(text, 'csv');
          return;
        } catch {
          // fall through to display original server error
        }
      }
      setParseError(err?.message || 'Failed to validate and parse uploaded file.');
    } finally {
      setIsLoadingSource(false);
      e.target.value = '';
    }
  };

  const handleDownloadSampleXlsx = async () => {
    setParseError(null);
    try {
      const blob = await api.downloadSampleExamTemplateXlsx();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'edusphere-exam-import-template.xlsx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setParseError(err?.message || 'Unable to download sample Excel template.');
    }
  };

  const handleDeletePreviewQuestion = (index: number) => {
    if (!parsedPreview) return;
    const nextQuestions = parsedPreview.questions.filter((_, i) => i !== index);
    if (editingPreviewIdx === index) setEditingPreviewIdx(null);
    recomputeDuplicatesAndSet({ ...parsedPreview, questions: nextQuestions });
  };

  const handleUpdatePreviewQuestion = (index: number, patch: Partial<ImportedQuestion>) => {
    if (!parsedPreview) return;
    const nextQuestions = parsedPreview.questions.map((q, i) => (i === index ? { ...q, ...patch } : q));
    recomputeDuplicatesAndSet({ ...parsedPreview, questions: nextQuestions });
  };

  const handleSaveAsDraft = async () => {
    if (!parsedPreview || parsedPreview.questions.length === 0) return;
    const courseId = assocCourseId || targetCourseId;
    if (!courseId) {
      setParseError('Select a target course before saving the imported exam as a draft.');
      return;
    }

    setIsSavingDraft(true);
    setParseError(null);
    try {
      const selectedChapter = activeAssocModules.find((m) => m.id === assocModuleId);
      const payload = {
        courseId,
        moduleId: assocModuleId || undefined,
        chapterTitle: selectedChapter?.title || undefined,
        status: 'DRAFT' as const,
        title: draftTitle.trim() || parsedPreview.title || 'Imported Examination Draft',
        type: parsedPreview.type || 'FINAL_EXAM',
        instructions:
          parsedPreview.instructions ||
          'Imported examination draft. Review all questions before publishing to learners.',
        durationMinutes: parsedPreview.durationMinutes || 45,
        passingScorePct: parsedPreview.passingScorePct || 75,
        issueCertificate: parsedPreview.issueCertificate ?? true,
        certificateTitle: parsedPreview.certificateTitle,
        questions: parsedPreview.questions.map((q) => ({
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          options: q.type === 'ESSAY' ? [] : q.options,
          correctAnswerIndex: q.type === 'ESSAY' ? 0 : q.correctAnswerIndex,
          points: q.points,
          explanation: q.explanation,
        })),
      };

      const res = await api.createAssessment(payload);
      onDraftSaved?.(res.assessment);
      resetState();
      setRawInput('');
      onClose();
    } catch (err: any) {
      setParseError(err?.message || 'Unable to save imported exam draft.');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleFetchUrl = async () => {
    const trimmed = importUrl.trim();
    if (!trimmed) {
      setParseError('Enter a valid public .json, .csv, or .txt exam URL.');
      return;
    }
    try {
      const parsedUrl = new URL(trimmed);
      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
        setParseError('Only HTTP or HTTPS URLs are supported.');
        return;
      }
    } catch {
      setParseError('Please enter a valid URL starting with https:// or http://.');
      return;
    }

    setIsLoadingSource(true);
    setParseError(null);
    setParsedPreview(null);
    try {
      const res = await fetch(trimmed);
      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }
      const text = await res.text();
      setRawInput(text);
      handleParseText(text, 'auto');
    } catch (err: any) {
      setParseError(
        err?.message?.includes('Failed to fetch')
          ? 'Could not fetch URL directly (remote server may restrict cross-origin requests). Download the file and upload it in the File tab or paste the text directly.'
          : err?.message || 'Failed to import from URL.'
      );
    } finally {
      setIsLoadingSource(false);
    }
  };

  const handleLoadFromCourse = async (courseId: string) => {
    setSelectedCourseId(courseId);
    setParseError(null);
    setParsedPreview(null);
    if (!courseId) return;

    setIsLoadingSource(true);
    try {
      const res = await api.getAssessmentsByCourse(courseId);
      const list = res.assessments || [];
      let target = list[0];
      if (!target) {
        const single = await api.getAssessmentByCourse(courseId);
        if (single?.assessment) target = single.assessment;
      }
      if (!target || !target.questions?.length) {
        setParseError('Selected course does not have any authored exams or quizzes yet.');
        return;
      }
      const clonedQuestions: ImportedQuestion[] = target.questions.map((q, idx) => ({
        id: `q-clone-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
        type: (q.type as any) || 'MCQ',
        prompt: q.prompt,
        options: q.options || [],
        correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0,
        points: q.points || 10,
      }));
      setParsedPreview({
        title: `${target.title} (Imported Copy)`,
        type: target.type as any,
        instructions: target.instructions,
        durationMinutes: target.durationMinutes,
        passingScorePct: target.passingScorePct,
        issueCertificate: target.issueCertificate,
        certificateTitle: target.certificateTitle,
        questions: clonedQuestions,
        warnings: [],
        detectedFormat: 'json',
      });
    } catch (err: any) {
      setParseError(err?.message || 'Unable to load assessments from selected course.');
    } finally {
      setIsLoadingSource(false);
    }
  };

  const downloadFile = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleConfirmImport = () => {
    if (!parsedPreview || parsedPreview.questions.length === 0) return;
    onImport(parsedPreview, importMode);
    resetState();
    setRawInput('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Import Exam & Quiz Question Bank"
      subtitle="Upload CSV/JSON files, paste Word or Aiken quiz text, import from a public question URL, or clone from an existing course."
      icon={<UploadCloud size={20} />}
      maxWidth={740}
    >
      <div className="flex flex-col gap-5">
        {/* Source Mode Switcher */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-1.5 rounded-2xl bg-surface-subtle border border-border">
          {[
            { id: 'file' as const, label: 'Upload File', icon: <UploadCloud size={15} /> },
            { id: 'paste' as const, label: 'Paste Text', icon: <FileText size={15} /> },
            { id: 'url' as const, label: 'Import URL', icon: <Globe size={15} /> },
            { id: 'course' as const, label: 'From Course', icon: <BookOpen size={15} /> },
            { id: 'google' as const, label: 'Google Classroom', icon: <Sparkles size={15} /> },
          ].map((tab) => {
            const active = sourceTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSourceTab(tab.id);
                  resetState();
                }}
                className={cn(
                  'flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer',
                  active
                    ? 'bg-card text-blue-700 dark:text-sky-400 shadow-xs border border-border'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: FILE UPLOAD */}
        {sourceTab === 'file' && (
          <div className="space-y-3">
            <label className="flex flex-col items-center justify-center p-7 rounded-2xl border-2 border-dashed border-border hover:border-blue-500/60 bg-surface-subtle/60 hover:bg-blue-50/30 dark:hover:bg-blue-500/10 transition-all cursor-pointer text-center">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-sky-400 border border-blue-200/80 dark:border-blue-500/30 flex items-center justify-center mb-3">
                <UploadCloud size={22} />
              </div>
              <div className="text-sm font-extrabold text-foreground">
                Select Exam File (.xlsx Excel or .csv CSV)
              </div>
              <div className="text-xs text-muted-foreground mt-1 max-w-lg">
                Standard columns: <strong>Question text</strong>, <strong>Question type</strong> (MCQ / TRUE_FALSE / ESSAY), <strong>Answer options</strong> (pipe-separated), <strong>Correct answer</strong>, <strong>Question mark</strong>, and <strong>Optional explanation</strong>. Max file size: 2 MB.
              </div>
              <input
                type="file"
                accept=".xlsx,.csv,.json,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/json,text/plain"
                onChange={handleFileSelected}
                className="hidden"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-surface-subtle px-4 py-2.5 rounded-xl border border-border">
              <span className="font-semibold text-muted-foreground">Download standardized template:</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSampleXlsx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 border border-blue-600 text-white font-bold cursor-pointer"
                >
                  <FileSpreadsheet size={12} /> Download Sample Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => downloadFile('edusphere-exam-template.csv', buildSampleCsvTemplate(), 'text/csv')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-card hover:bg-surface-subtle border border-border text-foreground font-bold cursor-pointer"
                >
                  <Download size={12} /> CSV Template
                </button>
                <button
                  type="button"
                  onClick={() => downloadFile('edusphere-exam-template.json', buildSampleJsonTemplate(), 'application/json')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-card hover:bg-surface-subtle border border-border text-foreground font-bold cursor-pointer"
                >
                  <Download size={12} /> JSON Template
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PASTE SMART QUIZ TEXT / CSV / JSON */}
        {sourceTab === 'paste' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-foreground">Format:</span>
                <select
                  aria-label="Import format"
                  value={formatHint}
                  onChange={(e) => setFormatHint(e.target.value as any)}
                  className="h-8 px-2.5 rounded-lg border border-border bg-surface text-xs font-semibold text-foreground outline-none focus:border-blue-600"
                >
                  <option value="auto">Auto-Detect (Smart)</option>
                  <option value="text">Numbered / Aiken Quiz Text</option>
                  <option value="csv">CSV Rows</option>
                  <option value="json">JSON Array / Exam</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  const sample = buildSampleTextTemplate();
                  setRawInput(sample);
                  setFormatHint('text');
                  handleParseText(sample, 'text');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-sky-300 hover:text-blue-800 dark:hover:text-sky-200 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 px-3 py-1 rounded-lg border border-blue-200 dark:border-blue-500/30 cursor-pointer"
              >
                <Sparkles size={13} /> Load Example Quiz
              </button>
            </div>

            <textarea
              rows={7}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder={`Paste questions in numbered text, CSV, or JSON format...\n\nExample:\n1. What does HTTP stand for?\nA) HyperText Transfer Protocol\n*B) High Transmission Protocol (* marks correct)\nANSWER: A`}
              className="w-full p-3.5 rounded-xl border border-border bg-surface font-mono text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 resize-y"
            />

            <div className="flex justify-end">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleParseText(rawInput, formatHint)}
              >
                Parse &amp; Preview Questions
              </Button>
            </div>
          </div>
        )}

        {/* TAB 3: PUBLIC QUESTION BANK URL */}
        {sourceTab === 'url' && (
          <div className="space-y-3 bg-surface-subtle p-4 rounded-2xl border border-border">
            <label className="block text-xs font-bold text-foreground">
              Public Exam / Quiz Bank URL (.json, .csv, or .txt)
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                placeholder="https://example.edu/question-banks/cs101-midterm.json"
                className="flex-1 h-10 px-3.5 rounded-xl border border-border bg-surface text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
              />
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={handleFetchUrl}
                isLoading={isLoadingSource}
              >
                Fetch &amp; Parse
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground m-0 leading-relaxed">
              The remote endpoint must return CORS-accessible JSON, CSV, or plain-text quiz content.
            </p>
          </div>
        )}

        {/* TAB 4: CLONE FROM EXISTING COURSE */}
        {sourceTab === 'course' && (
          <div className="space-y-3 bg-surface-subtle p-4 rounded-2xl border border-border">
            <label className="block text-xs font-bold text-foreground">
              Select Existing Course to Import Quiz / Exam Questions From
            </label>
            <select
              value={selectedCourseId}
              onChange={(e) => handleLoadFromCourse(e.target.value)}
              disabled={isLoadingSource}
              className="w-full h-11 px-3.5 rounded-xl border border-border bg-surface text-sm text-foreground outline-none focus:border-blue-600 cursor-pointer"
            >
              <option value="">-- Choose a course --</option>
              {existingCourses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title} ({course.category})
                </option>
              ))}
            </select>
            {isLoadingSource && (
              <div className="text-xs font-semibold text-blue-700 dark:text-sky-400">Loading course assessments…</div>
            )}
          </div>
        )}

        {/* TAB 5: GOOGLE CLASSROOM SYNC */}
        {sourceTab === 'google' && (
          <GoogleClassroomImportTab onCourseImported={() => resetState()} />
        )}

        {/* Parse Error */}
        {parseError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-xs sm:text-sm text-red-800 dark:text-red-300 font-medium"
          >
            <AlertTriangle size={16} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Live Parsed Preview */}
        {parsedPreview && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-500/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-extrabold text-sm">
                <CheckCircle2 size={17} className="text-emerald-600 dark:text-emerald-400" />
                <span>
                  Parsed {parsedPreview.questions.length}{' '}
                  {parsedPreview.questions.length === 1 ? 'Question' : 'Questions'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="verified" size="sm">
                  {parsedPreview.detectedFormat.toUpperCase()}
                </Badge>
                <Badge variant="primary" size="sm">
                  {parsedPreview.questions.reduce((s, q) => s + q.points, 0)} pts
                </Badge>
              </div>
            </div>

            {(parsedPreview.issues?.length || parsedPreview.warnings.length > 0) && (
              <div className="text-xs bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-xl px-3.5 py-2.5 space-y-1">
                <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <AlertTriangle size={14} className="text-amber-600 dark:text-amber-400" />
                  <span>
                    Validation Findings ({parsedPreview.issues?.length || parsedPreview.warnings.length})
                    {parsedPreview.duplicateCount ? ` • ${parsedPreview.duplicateCount} Duplicate(s)` : ''}
                  </span>
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-amber-800 dark:text-amber-200/90 max-h-24 overflow-y-auto m-0">
                  {(parsedPreview.issues && parsedPreview.issues.length > 0
                    ? parsedPreview.issues.map((iss) => iss.message)
                    : parsedPreview.warnings
                  ).map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Editable & Deletable Question Preview List */}
            <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {parsedPreview.questions.map((q, idx) => {
                const isEditing = editingPreviewIdx === idx;
                return (
                  <div
                    key={q.id || idx}
                    className="bg-card border border-border rounded-xl px-3.5 py-2.5 text-xs space-y-2"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-blue-700 dark:text-sky-400">Editing Question #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => setEditingPreviewIdx(null)}
                            className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 cursor-pointer"
                          >
                            Done Editing ✓
                          </button>
                        </div>
                        <input
                          type="text"
                          aria-label={`Edit question ${idx + 1} text`}
                          value={q.prompt}
                          onChange={(e) => handleUpdatePreviewQuestion(idx, { prompt: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-xs font-semibold text-foreground"
                        />
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          <select
                            aria-label={`Edit question ${idx + 1} type`}
                            value={q.type}
                            onChange={(e) => {
                              const nextType = e.target.value as ImportedQuestion['type'];
                              handleUpdatePreviewQuestion(idx, {
                                type: nextType,
                                options:
                                  nextType === 'ESSAY'
                                    ? []
                                    : nextType === 'TRUE_FALSE'
                                      ? ['True', 'False']
                                      : q.options.length >= 2
                                        ? q.options
                                        : ['Option A', 'Option B'],
                                correctAnswerIndex: 0,
                              });
                            }}
                            className="px-2 py-1.5 rounded-lg border border-border bg-surface text-foreground text-xs"
                          >
                            <option value="MCQ">MCQ</option>
                            <option value="TRUE_FALSE">TRUE_FALSE</option>
                            <option value="ESSAY">ESSAY</option>
                          </select>
                          <input
                            type="number"
                            aria-label={`Edit question ${idx + 1} marks`}
                            min={1}
                            max={100}
                            value={q.points}
                            onChange={(e) =>
                              handleUpdatePreviewQuestion(idx, {
                                points: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                              })
                            }
                            className="px-2 py-1.5 rounded-lg border border-border bg-surface text-foreground text-xs"
                          />
                          {q.type !== 'ESSAY' && (
                            <select
                              aria-label={`Edit question ${idx + 1} correct answer`}
                              value={q.correctAnswerIndex}
                              onChange={(e) =>
                                handleUpdatePreviewQuestion(idx, { correctAnswerIndex: Number(e.target.value) })
                              }
                              className="px-2 py-1.5 rounded-lg border border-border bg-surface text-foreground text-xs"
                            >
                              {q.options.map((opt, oi) => (
                                <option key={oi} value={oi}>
                                  Key: {String.fromCharCode(65 + oi)} ({opt})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        {q.type === 'MCQ' && (
                          <input
                            type="text"
                            aria-label={`Edit question ${idx + 1} options`}
                            value={q.options.join(' | ')}
                            onChange={(e) =>
                              handleUpdatePreviewQuestion(idx, {
                                options: e.target.value
                                  .split('|')
                                  .map((o) => o.trim())
                                  .filter(Boolean),
                              })
                            }
                            placeholder="Option A | Option B | Option C"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-foreground text-xs"
                          />
                        )}
                        <input
                          type="text"
                          aria-label={`Edit question ${idx + 1} explanation`}
                          value={q.explanation || ''}
                          onChange={(e) =>
                            handleUpdatePreviewQuestion(idx, { explanation: e.target.value || undefined })
                          }
                          placeholder="Optional explanation..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-foreground text-xs"
                        />
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-foreground">
                            {idx + 1}. {q.prompt}
                          </div>
                          {q.options.length > 0 && (
                            <div className="text-muted-foreground mt-1 truncate">
                              Choices: {q.options.join(' • ')} (Key: {q.options[q.correctAnswerIndex] || 'A'})
                            </div>
                          )}
                          {q.explanation && (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                              Explanation: {q.explanation}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge variant="neutral" size="sm">{q.type}</Badge>
                          <span className="font-bold text-blue-700 dark:text-sky-400">{q.points}p</span>
                          <button
                            type="button"
                            title="Edit imported question"
                            aria-label={`Edit imported question ${idx + 1}`}
                            onClick={() => setEditingPreviewIdx(idx)}
                            className="p-1 rounded hover:bg-surface-subtle text-muted-foreground hover:text-blue-700 dark:hover:text-sky-400 cursor-pointer"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            type="button"
                            title="Delete imported question"
                            aria-label={`Delete imported question ${idx + 1}`}
                            onClick={() => handleDeletePreviewQuestion(idx)}
                            className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-500/15 text-muted-foreground hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Course & Chapter Association + Draft Title */}
            {existingCourses.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-emerald-200/70 dark:border-emerald-500/30">
                <div>
                  <label className="block text-[11px] font-bold text-foreground mb-1">
                    Draft Exam Title
                  </label>
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Imported Examination Draft"
                    className="w-full h-8 px-2.5 rounded-lg border border-border bg-surface text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-foreground mb-1">
                    Associate Course
                  </label>
                  <select
                    aria-label="Associate Course"
                    value={assocCourseId}
                    onChange={(e) => {
                      setAssocCourseId(e.target.value);
                      setAssocModuleId('');
                    }}
                    className="w-full h-8 px-2 rounded-lg border border-border bg-surface text-xs text-foreground"
                  >
                    {existingCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-foreground mb-1">
                    Course Chapter / Module
                  </label>
                  <select
                    aria-label="Course Chapter"
                    value={assocModuleId}
                    onChange={(e) => setAssocModuleId(e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-border bg-surface text-xs text-foreground"
                  >
                    <option value="">Entire Course (General)</option>
                    {activeAssocModules.map((mod, mIdx) => (
                      <option key={mod.id || mIdx} value={mod.id}>
                        Chapter {mIdx + 1}: {mod.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Append vs Replace Selector */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-emerald-200/70 dark:border-emerald-500/30">
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setImportMode('append')}
                  className={cn(
                    'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold border cursor-pointer transition-colors',
                    importMode === 'append'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-card text-foreground border-border hover:bg-surface-subtle'
                  )}
                >
                  <Plus size={13} /> Append to Existing
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className={cn(
                    'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold border cursor-pointer transition-colors',
                    importMode === 'replace'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-card text-foreground border-border hover:bg-surface-subtle'
                  )}
                >
                  <Replace size={13} /> Replace Questions
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-border">
          <Button type="button" variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          {existingCourses.length > 0 && parsedPreview && parsedPreview.questions.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              isLoading={isSavingDraft}
              onClick={handleSaveAsDraft}
              icon={<Save size={15} />}
            >
              Save Imported Exam as Draft
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={!parsedPreview || parsedPreview.questions.length === 0}
            onClick={handleConfirmImport}
            icon={<CheckCircle2 size={15} />}
          >
            {parsedPreview
              ? `Import ${parsedPreview.questions.length} Question${parsedPreview.questions.length === 1 ? '' : 's'}`
              : 'Import Questions'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
