import React, { useState } from 'react';
import { Sparkles, Send, Bot, User, Loader2, AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';
import { api } from '../../api';
import { cn } from '../../lib/utils';

interface AiTutorPanelProps {
  courseId: string;
  courseTitle: string;
  lessonId?: string;
  lessonTitle?: string;
  lessonContext?: string;
  variant?: 'dark' | 'light';
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'Summarize the core thesis and definitions from this lesson',
  'Walk through a concrete problem or worked example',
  'Quiz me with two analytical check questions',
];

export const AiTutorPanel: React.FC<AiTutorPanelProps> = ({
  courseId,
  courseTitle,
  lessonId,
  lessonTitle,
  lessonContext,
  variant = 'dark',
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState<'en' | 'am' | 'om' | 'ar' | 'fr'>('en');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastQuestion, setLastQuestion] = useState<string | null>(null);
  const isLight = variant === 'light';

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setErrorMsg(null);
    setLastQuestion(trimmed);
    const alreadyEndedWithSamePrompt =
      messages.length > 0 &&
      messages[messages.length - 1].role === 'user' &&
      messages[messages.length - 1].text === trimmed;
    const baseMessages = alreadyEndedWithSamePrompt ? messages.slice(0, -1) : messages;
    const nextHistory: ChatMessage[] = [...baseMessages, { role: 'user', text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await api.askAiTutor({
        courseId,
        lessonId,
        lessonTitle,
        lessonContext,
        question: trimmed,
        language,
        history: baseMessages.slice(-8),
      });
      setMessages([...nextHistory, { role: 'assistant', text: res.reply }]);
      setLastQuestion(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to reach Gemini AI Tutor right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={cn(
        'border rounded-2xl overflow-hidden flex flex-col',
        isLight ? 'bg-card border-border shadow-xs' : 'bg-slate-900 border-slate-800'
      )}
    >
      <div
        className={cn(
          'px-4 py-3 border-b flex items-center justify-between gap-2',
          isLight ? 'bg-surface-subtle border-border' : 'bg-slate-800/80 border-slate-700/80'
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shrink-0">
            <Sparkles size={14} />
          </div>
          <div className="min-w-0">
            <div className={cn('text-xs font-extrabold truncate', isLight ? 'text-foreground' : 'text-white')}>
              Course Study Assistant
            </div>
            <div className={cn('text-[10px] truncate', isLight ? 'text-muted-foreground' : 'text-slate-400')}>
              {lessonTitle || courseTitle}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setErrorMsg(null);
                setLastQuestion(null);
              }}
              aria-label="Reset tutor conversation"
              title="Reset conversation"
              className={cn(
                'p-1.5 rounded-lg border text-xs cursor-pointer transition-colors',
                isLight
                  ? 'bg-card border-border text-muted-foreground hover:bg-muted'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-700'
              )}
            >
              <RotateCcw size={12} />
            </button>
          )}
          <select
            aria-label="Tutor response language"
            value={language}
            onChange={e => setLanguage(e.target.value as any)}
            className={cn(
              'border text-[11px] font-semibold rounded-lg px-2 py-1',
              isLight ? 'bg-card border-input text-foreground' : 'bg-slate-900 border-slate-700 text-slate-200'
            )}
          >
            <option value="en">English</option>
            <option value="am">አማርኛ</option>
            <option value="om">Afaan Oromoo</option>
            <option value="ar">العربية</option>
            <option value="fr">Français</option>
          </select>
        </div>
      </div>

      <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="space-y-2">
            <p className={cn('text-xs leading-relaxed', isLight ? 'text-muted-foreground' : 'text-slate-400')}>
              Ask focused questions on{' '}
              <span className={cn('font-semibold', isLight ? 'text-foreground' : 'text-slate-200')}>
                {lessonTitle || courseTitle}
              </span>{' '}
              to work through derivations, terminology, or review problems.
            </p>
            <div className="flex flex-col gap-1.5 pt-1">
              {QUICK_PROMPTS.map(prompt => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendQuestion(prompt)}
                  className={cn(
                    'text-left text-xs px-3 py-2 rounded-xl border transition-colors cursor-pointer',
                    isLight
                      ? 'bg-surface-subtle hover:bg-blue-50 dark:hover:bg-blue-500/15 text-blue-700 dark:text-sky-300 border-border'
                      : 'bg-slate-800/80 hover:bg-slate-800 text-blue-300 border-slate-700/70'
                  )}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex items-start gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div
                  className={cn(
                    'w-6 h-6 rounded-md border flex items-center justify-center shrink-0 mt-0.5',
                    isLight ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30' : 'bg-indigo-600/30 border-indigo-500/40'
                  )}
                >
                  <Bot size={13} className={isLight ? 'text-indigo-700 dark:text-indigo-300' : 'text-indigo-300'} />
                </div>
              )}
              <div
                className={cn(
                  'max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap',
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : isLight
                      ? 'bg-surface-subtle text-foreground border border-border'
                      : 'bg-slate-800 text-slate-100 border border-slate-700'
                )}
              >
                {msg.text}
              </div>
              {msg.role === 'user' && (
                <div
                  className={cn(
                    'w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5',
                    isLight ? 'bg-slate-200' : 'bg-slate-700'
                  )}
                >
                  <User size={13} className={isLight ? 'text-slate-700' : 'text-slate-200'} />
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className={cn('flex items-center gap-2 text-xs', isLight ? 'text-blue-700' : 'text-blue-300')}>
            <Loader2 size={14} className="animate-spin" />
            <span>Drafting guided explanation...</span>
          </div>
        )}

        {errorMsg && (
          <div
            className={cn(
              'p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2',
              isLight
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-amber-950/60 border-amber-700/50 text-amber-200'
            )}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {lastQuestion && (
              <button
                type="button"
                onClick={() => void sendQuestion(lastQuestion)}
                className="inline-flex items-center gap-1 font-bold underline bg-transparent border-0 p-0 cursor-pointer shrink-0 text-current"
              >
                <RefreshCw size={11} /> Retry
              </button>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className={cn(
          'p-3 border-t flex items-center gap-2',
          isLight ? 'bg-surface-subtle border-border' : 'bg-slate-950/60 border-slate-800'
        )}
      >
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Ask AI tutor about this topic..."
          className={cn(
            'flex-1 border rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500',
            isLight
              ? 'bg-card border-input text-foreground placeholder-muted-foreground'
              : 'bg-slate-900 border-slate-700 text-white placeholder-slate-500'
          )}
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send question to AI tutor"
          className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          <Send size={13} />
        </button>
      </form>
    </div>
  );
};
