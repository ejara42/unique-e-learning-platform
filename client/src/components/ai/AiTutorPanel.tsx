import React, { useState } from 'react';
import { Sparkles, Send, Bot, User, Loader2, AlertTriangle } from 'lucide-react';
import { api } from '../../api';

interface AiTutorPanelProps {
  courseId: string;
  courseTitle: string;
  lessonId?: string;
  lessonTitle?: string;
  lessonContext?: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'Summarize the key concepts of this lesson',
  'Give me a practical university-level example',
  'Ask me 2 quick practice questions to check understanding',
];

export const AiTutorPanel: React.FC<AiTutorPanelProps> = ({
  courseId,
  courseTitle,
  lessonId,
  lessonTitle,
  lessonContext,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState<'en' | 'am' | 'om' | 'ar' | 'fr'>('en');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setErrorMsg(null);
    const nextHistory: ChatMessage[] = [...messages, { role: 'user', text: trimmed }];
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
        history: messages.slice(-8),
      });
      setMessages([...nextHistory, { role: 'assistant', text: res.reply }]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to reach Gemini AI Tutor right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 bg-slate-800/80 border-b border-slate-700/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shrink-0">
            <Sparkles size={14} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white truncate">AI Study Assistant</div>
            <div className="text-[10px] text-slate-400 truncate">{lessonTitle || courseTitle}</div>
          </div>
        </div>
        <select
          aria-label="Tutor response language"
          value={language}
          onChange={e => setLanguage(e.target.value as any)}
          className="bg-slate-900 border border-slate-700 text-slate-200 text-[11px] font-semibold rounded-lg px-2 py-1"
        >
          <option value="en">English</option>
          <option value="am">አማርኛ</option>
          <option value="om">Afaan Oromoo</option>
          <option value="ar">العربية</option>
          <option value="fr">Français</option>
        </select>
      </div>

      <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="space-y-2">
            <p className="text-xs text-slate-400 leading-relaxed">
              Ask questions about <span className="text-slate-200 font-semibold">{lessonTitle || courseTitle}</span>. Answers are guided step by step by Gemini.
            </p>
            <div className="flex flex-col gap-1.5 pt-1">
              {QUICK_PROMPTS.map(prompt => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendQuestion(prompt)}
                  className="text-left text-xs px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-blue-300 border border-slate-700/70 transition-colors"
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
                <div className="w-6 h-6 rounded-md bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot size={13} className="text-indigo-300" />
                </div>
              )}
              <div
                className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-slate-100 border border-slate-700'
                }`}
              >
                {msg.text}
              </div>
              {msg.role === 'user' && (
                <div className="w-6 h-6 rounded-md bg-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                  <User size={13} className="text-slate-200" />
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-blue-300">
            <Loader2 size={14} className="animate-spin" />
            <span>Thinking through the explanation...</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-amber-950/60 border border-amber-700/50 text-amber-200 text-xs flex items-start gap-2">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="p-3 bg-slate-950/60 border-t border-slate-800 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Ask AI tutor about this topic..."
          className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send question to AI tutor"
          className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1"
        >
          <Send size={13} />
        </button>
      </form>
    </div>
  );
};
