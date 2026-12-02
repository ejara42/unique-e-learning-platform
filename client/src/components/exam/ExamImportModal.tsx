import React, { useState } from 'react';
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
} from 'lucide-react';
import { api } from '../../api';
import { ICourse } from '../../types';
import {
  ImportedExamData,
  ImportedQuestion,
  parseExamImportContent,
  buildSampleCsvTemplate,
  buildSampleJsonTemplate,
  buildSampleTextTemplate,
} from '../../lib/examImport';
import { Modal, Button, Badge } from '../ui';
import { GoogleClassroomImportTab } from './GoogleClassroomImportTab';
import { cn } from '../../lib/utils';

export interface ExamImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCourses?: ICourse[];
  onImport: (data: ImportedExamData, mode: 'append' | 'replace') => void;
}

type ImportSourceTab = 'file' | 'paste' | 'url' | 'course' | 'google';

export const ExamImportModal: React.FC<ExamImportModalProps> = ({
  isOpen,
  onClose,
  existingCourses = [],
  onImport,
}) => {
  const [sourceTab, setSourceTab] = useState<ImportSourceTab>('file');
  const [rawInput, setRawInput] = useState('');
  const [formatHint, setFormatHint] = useState<'auto' | 'json' | 'csv' | 'text'>('auto');
  const [importUrl, setImportUrl] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');

  const [parsedPreview, setParsedPreview] = useState<ImportedExamData | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isLoadingSource, setIsLoadingSource] = useState(false);

  const resetState = () => {
    setParsedPreview(null);
    setParseError(null);
  };

  const handleParseText = (text: string, hint: 'auto' | 'json' | 'csv' | 'text' = formatHint) => {
    setParseError(null);
    setParsedPreview(null);
    if (!text.trim()) return;
    try {
      const result = parseExamImportContent(text, hint);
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
    try {
      const text = await file.text();
      setRawInput(text);
      const ext = file.name.toLowerCase();
      const hint: 'auto' | 'json' | 'csv' | 'text' = ext.endsWith('.json')
        ? 'json'
        : ext.endsWith('.csv')
          ? 'csv'
          : 'auto';
      setFormatHint(hint);
      handleParseText(text, hint);
    } catch {
      setParseError('Failed to read selected file.');
    } finally {
      e.target.value = '';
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
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-1.5 rounded-2xl bg-slate-100 border border-slate-200/80">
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
                    ? 'bg-white text-blue-700 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-950'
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
            <label className="flex flex-col items-center justify-center p-7 rounded-2xl border-2 border-dashed border-slate-300 hover:border-blue-400 bg-slate-50/70 hover:bg-blue-50/30 transition-all cursor-pointer text-center">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center mb-3">
                <UploadCloud size={22} />
              </div>
              <div className="text-sm font-extrabold text-slate-900">
                Select Exam File (.csv, .json, or .txt)
              </div>
              <div className="text-xs text-slate-500 mt-1 max-w-md">
                Supports CSV spreadsheets, JSON quiz exports, and numbered plain-text/Aiken question files.
              </div>
              <input
                type="file"
                accept=".csv,.json,.txt,text/csv,application/json,text/plain"
                onChange={handleFileSelected}
                className="hidden"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200">
              <span className="font-semibold text-slate-600">Need a starting template?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadFile('edusphere-exam-template.csv', buildSampleCsvTemplate(), 'text/csv')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold cursor-pointer"
                >
                  <Download size={12} /> CSV Template
                </button>
                <button
                  type="button"
                  onClick={() => downloadFile('edusphere-exam-template.json', buildSampleJsonTemplate(), 'application/json')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold cursor-pointer"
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
                <span className="text-xs font-bold text-slate-700">Format:</span>
                <select
                  aria-label="Import format"
                  value={formatHint}
                  onChange={(e) => setFormatHint(e.target.value as any)}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-blue-600"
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
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1 rounded-lg border border-blue-200 cursor-pointer"
              >
                <Sparkles size={13} /> Load Example Quiz
              </button>
            </div>

            <textarea
              rows={7}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder={`Paste questions in numbered text, CSV, or JSON format...\n\nExample:\n1. What does HTTP stand for?\nA) HyperText Transfer Protocol\n*B) High Transmission Protocol (* marks correct)\nANSWER: A`}
              className="w-full p-3.5 rounded-xl border border-slate-200 bg-white font-mono text-xs text-slate-900 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 resize-y"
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
          <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <label className="block text-xs font-bold text-slate-800">
              Public Exam / Quiz Bank URL (.json, .csv, or .txt)
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                placeholder="https://example.edu/question-banks/cs101-midterm.json"
                className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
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
            <p className="text-[11px] text-slate-500 m-0 leading-relaxed">
              The remote endpoint must return CORS-accessible JSON, CSV, or plain-text quiz content.
            </p>
          </div>
        )}

        {/* TAB 4: CLONE FROM EXISTING COURSE */}
        {sourceTab === 'course' && (
          <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <label className="block text-xs font-bold text-slate-800">
              Select Existing Course to Import Quiz / Exam Questions From
            </label>
            <select
              value={selectedCourseId}
              onChange={(e) => handleLoadFromCourse(e.target.value)}
              disabled={isLoadingSource}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 outline-none focus:border-blue-600 cursor-pointer"
            >
              <option value="">-- Choose a course --</option>
              {existingCourses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title} ({course.category})
                </option>
              ))}
            </select>
            {isLoadingSource && (
              <div className="text-xs font-semibold text-blue-700">Loading course assessments…</div>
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
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 font-medium"
          >
            <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Live Parsed Preview */}
        {parsedPreview && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
                <CheckCircle2 size={17} className="text-emerald-600" />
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

            {parsedPreview.warnings.length > 0 && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {parsedPreview.warnings.join(' ')}
              </div>
            )}

            <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
              {parsedPreview.questions.map((q, idx) => (
                <div
                  key={q.id || idx}
                  className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">
                      {idx + 1}. {q.prompt}
                    </div>
                    {q.options.length > 0 && (
                      <div className="text-slate-500 mt-1 truncate">
                        Choices: {q.options.join(' • ')} (Key: {q.options[q.correctAnswerIndex] || 'A'})
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge variant="neutral" size="sm">{q.type}</Badge>
                    <span className="font-bold text-blue-700">{q.points}p</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Append vs Replace Selector */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-emerald-200/70">
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setImportMode('append')}
                  className={cn(
                    'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold border cursor-pointer',
                    importMode === 'append'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  )}
                >
                  <Plus size={13} /> Append to Existing
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className={cn(
                    'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold border cursor-pointer',
                    importMode === 'replace'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  )}
                >
                  <Replace size={13} /> Replace Questions
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
          <Button type="button" variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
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
