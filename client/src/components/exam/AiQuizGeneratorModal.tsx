import React, { useState } from 'react';
import { Sparkles, X, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../../api';
import { Button } from '../ui';

interface AiQuizGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportQuestions: (questions: any[]) => void;
  defaultLevel?: string;
}

export const AiQuizGeneratorModal: React.FC<AiQuizGeneratorModalProps> = ({
  isOpen,
  onClose,
  onImportQuestions,
  defaultLevel = 'University Undergraduate',
}) => {
  const [topic, setTopic] = useState('');
  const [sourceMaterial, setSourceMaterial] = useState('');
  const [level, setLevel] = useState(defaultLevel);
  const [count, setCount] = useState(5);
  const [language, setLanguage] = useState<'en' | 'am' | 'om' | 'ar' | 'fr'>('en');
  const [includeTypes, setIncludeTypes] = useState<Array<'MCQ' | 'TRUE_FALSE' | 'ESSAY'>>([
    'MCQ',
    'TRUE_FALSE',
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<any[]>([]);

  if (!isOpen) return null;

  const toggleType = (qType: 'MCQ' | 'TRUE_FALSE' | 'ESSAY') => {
    setIncludeTypes(prev => {
      if (prev.includes(qType)) {
        return prev.length > 1 ? prev.filter(t => t !== qType) : prev;
      }
      return [...prev, qType];
    });
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setError(null);
    setGenerated([]);

    try {
      const res = await api.generateAiQuiz({
        topic: topic.trim(),
        sourceMaterial: sourceMaterial.trim() || undefined,
        level,
        count,
        includeTypes,
        language,
      });
      setGenerated(res.questions || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to generate quiz questions with Gemini.');
    } finally {
      setLoading(false);
    }
  };

  const handleInsert = () => {
    const formatted = generated.map((q, idx) => ({
      id: `ai-q-${Date.now()}-${idx}`,
      type: q.type || 'MCQ',
      prompt: q.prompt,
      options: q.options || (q.type === 'TRUE_FALSE' ? ['True', 'False'] : q.type === 'MCQ' ? ['Option A', 'Option B'] : undefined),
      correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0,
      points: Number(q.points) || 2,
    }));
    onImportQuestions(formatted);
    setGenerated([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center">
              <Sparkles size={16} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">AI Exam & Quiz Generator</h3>
              <p className="text-xs text-slate-500">Draft structured questions from any syllabus topic using Gemini</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close AI Quiz Generator" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleGenerate} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Topic or Learning Objective</label>
            <input
              type="text"
              required
              value={topic}
              onChange={e => setTopic(e.target.value)}
              placeholder="e.g., Distributed Consensus & Raft Algorithm"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Academic Level</label>
              <select
                value={level}
                onChange={e => setLevel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
              >
                <option value="High School / Secondary">High School / Secondary</option>
                <option value="University Undergraduate">University Undergraduate</option>
                <option value="Graduate / Postgraduate">Graduate / Postgraduate</option>
                <option value="Professional / Vocational">Professional / Vocational</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Question Count</label>
              <input
                type="number"
                min={1}
                max={20}
                value={count}
                onChange={e => setCount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Language</label>
              <select
                value={language}
                onChange={e => setLanguage(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
              >
                <option value="en">English</option>
                <option value="am">Amharic</option>
                <option value="om">Afaan Oromoo</option>
                <option value="ar">Arabic</option>
                <option value="fr">French</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Question Formats</label>
            <div className="flex flex-wrap gap-2">
              {(['MCQ', 'TRUE_FALSE', 'ESSAY'] as const).map(fmt => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => toggleType(fmt)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                    includeTypes.includes(fmt)
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  {includeTypes.includes(fmt) ? '✓ ' : ''}
                  {fmt.replace('_', ' / ')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Lecture Notes / Reference Context (optional)</label>
            <textarea
              rows={3}
              value={sourceMaterial}
              onChange={e => setSourceMaterial(e.target.value)}
              placeholder="Paste syllabus notes, textbook excerpts, or key theorems..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !topic.trim()} icon={loading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}>
              {loading ? 'Generating Draft Questions...' : 'Generate Questions'}
            </Button>
          </div>
        </form>

        {generated.length > 0 && (
          <div className="px-6 pb-6 pt-2 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 size={15} /> {generated.length} Questions Ready to Review
              </span>
              <Button type="button" size="sm" onClick={handleInsert}>
                Insert into Exam Builder
              </Button>
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {generated.map((q, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="font-bold text-slate-900">
                    {idx + 1}. [{q.type}] {q.prompt} ({q.points} pts)
                  </div>
                  {Array.isArray(q.options) && q.options.length > 0 && (
                    <div className="mt-1 text-slate-600">
                      {q.options.map((opt: string, i: number) => (
                        <span key={i} className={`mr-3 ${i === q.correctAnswerIndex ? 'font-bold text-emerald-700' : ''}`}>
                          {String.fromCharCode(65 + i)}. {opt}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
