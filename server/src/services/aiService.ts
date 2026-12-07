import { GoogleGenAI, Type } from '@google/genai';

export class AiNotConfiguredError extends Error {
  public readonly statusCode = 503;
  public readonly code = 'AI_NOT_CONFIGURED';

  constructor(message = 'AI service is not configured. Set GEMINI_API_KEY on the server to enable Gemini AI Tutor and Quiz Generation.') {
    super(message);
    this.name = 'AiNotConfiguredError';
  }
}

export function getGeminiApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  return key.length > 0 ? key : null;
}

export function isAiConfigured(): boolean {
  return getGeminiApiKey() !== null;
}

export function getGeminiModelName(): string {
  return (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new AiNotConfiguredError();
  }
  return new GoogleGenAI({ vertexai: false, apiKey });
}

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  am: 'Amharic',
  om: 'Afaan Oromo',
  ar: 'Arabic',
  fr: 'French',
};

export interface TutorTurn {
  role: 'user' | 'assistant';
  text: string;
}

export async function askAiTutor(params: {
  courseTitle: string;
  lessonTitle?: string;
  lessonContext?: string;
  question: string;
  language?: string;
  history?: TutorTurn[];
}): Promise<{
  reply: string;
  model: string;
  tokenUsage?: { promptTokens?: number; candidateTokens?: number; totalTokens?: number };
}> {
  const ai = createGeminiClient();
  const model = getGeminiModelName();
  const targetLanguage = LANGUAGE_LABELS[params.language || 'en'] || 'English';

  const systemInstruction = [
    'You are the EduSphere Academic AI Tutor.',
    `Course: ${params.courseTitle}`,
    params.lessonTitle ? `Lesson: ${params.lessonTitle}` : null,
    `Respond in ${targetLanguage}.`,
    'Explain concepts clearly step by step using Socratic scaffolding, concrete examples, and concise study takeaways.',
    'Do not reveal or guess answer keys to proctored exams, and stay anchored to the provided academic topic.',
  ]
    .filter(Boolean)
    .join('\n');

  const priorTurns = (params.history || [])
    .slice(-8)
    .map(turn => `${turn.role === 'user' ? 'Student' : 'Tutor'}: ${turn.text}`)
    .join('\n');

  const promptParts = [
    params.lessonContext ? `Lesson Study Material:\n${params.lessonContext.slice(0, 5000)}` : null,
    priorTurns ? `Conversation History:\n${priorTurns}` : null,
    `Student Question:\n${params.question}`,
  ].filter(Boolean);

  const response = await ai.models.generateContent({
    model,
    contents: promptParts.join('\n\n'),
    config: {
      systemInstruction,
      temperature: 0.4,
    },
  });

  const reply = (response.text || '').trim();
  if (!reply) {
    throw new Error('Gemini returned an empty tutor response.');
  }

  const usage = response.usageMetadata;
  return {
    reply,
    model,
    tokenUsage: usage
      ? {
          promptTokens: usage.promptTokenCount,
          candidateTokens: usage.candidatesTokenCount,
          totalTokens: usage.totalTokenCount,
        }
      : undefined,
  };
}

export interface GeneratedQuizQuestion {
  type: 'MCQ' | 'TRUE_FALSE' | 'ESSAY';
  prompt: string;
  options?: string[];
  correctAnswerIndex?: number;
  points: number;
  explanation?: string;
}

export async function generateAiQuiz(params: {
  topic: string;
  sourceMaterial?: string;
  level?: string;
  count?: number;
  includeTypes?: Array<'MCQ' | 'TRUE_FALSE' | 'ESSAY'>;
  language?: string;
}): Promise<{
  questions: GeneratedQuizQuestion[];
  model: string;
  tokenUsage?: {
    promptTokens?: number;
    candidateTokens?: number;
    totalTokens?: number;
  };
}> {
  const ai = createGeminiClient();
  const model = getGeminiModelName();
  const count = Math.min(Math.max(params.count ?? 5, 1), 20);
  const allowedTypes: Array<'MCQ' | 'TRUE_FALSE' | 'ESSAY'> =
    params.includeTypes && params.includeTypes.length > 0
      ? params.includeTypes
      : ['MCQ', 'TRUE_FALSE'];
  const targetLanguage = LANGUAGE_LABELS[params.language || 'en'] || 'English';

  const systemInstruction = [
    'You are an academic assessment author for universities and secondary schools on EduSphere.',
    `Generate exactly ${count} rigorous, unambiguous assessment questions in ${targetLanguage}.`,
    `Only use these question types: ${allowedTypes.join(', ')}.`,
    'For MCQ provide 4 plausible distinct options and zero-based correctAnswerIndex (0..3).',
    'For TRUE_FALSE provide options ["True", "False"] (or localized equivalent) and correctAnswerIndex 0 or 1.',
    'For ESSAY set options to [] and points between 5 and 20.',
  ].join(' ');

  const prompt = [
    `Topic: ${params.topic}`,
    `Academic Level: ${params.level || 'University Undergraduate'}`,
    params.sourceMaterial ? `Source Material:\n${params.sourceMaterial.slice(0, 7000)}` : null,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
      temperature: 0.3,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: { type: Type.STRING, description: 'MCQ, TRUE_FALSE, or ESSAY' },
            prompt: { type: Type.STRING, description: 'Question statement' },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Answer choices for MCQ or TRUE_FALSE, empty array for ESSAY',
            },
            correctAnswerIndex: { type: Type.INTEGER, description: 'Zero-based index of the correct option' },
            points: { type: Type.INTEGER, description: 'Suggested points for this question' },
            explanation: { type: Type.STRING, description: 'Brief grading rationale' },
          },
          required: ['type', 'prompt', 'points'],
        },
      },
    },
  });

  const rawText = (response.text || '').trim();
  const parsed = JSON.parse(rawText);
  if (!Array.isArray(parsed)) {
    throw new Error('Gemini returned malformed quiz payload.');
  }

  const normalized: GeneratedQuizQuestion[] = parsed.slice(0, count).map((item: any) => {
    const rawType = String(item?.type || 'MCQ').toUpperCase();
    const type: 'MCQ' | 'TRUE_FALSE' | 'ESSAY' =
      rawType === 'TRUE_FALSE' && allowedTypes.includes('TRUE_FALSE')
        ? 'TRUE_FALSE'
        : rawType === 'ESSAY' && allowedTypes.includes('ESSAY')
          ? 'ESSAY'
          : allowedTypes.includes('MCQ')
            ? 'MCQ'
            : allowedTypes[0];

    if (type === 'ESSAY') {
      return {
        type,
        prompt: String(item?.prompt || '').trim(),
        points: Math.max(1, Math.min(100, Number(item?.points) || 10)),
        explanation: item?.explanation ? String(item.explanation).trim() : undefined,
      };
    }

    const options = type === 'TRUE_FALSE'
      ? (Array.isArray(item?.options) && item.options.length === 2 ? item.options.map(String) : ['True', 'False'])
      : (Array.isArray(item?.options) && item.options.length >= 2
          ? item.options.slice(0, 6).map(String)
          : ['Option A', 'Option B', 'Option C', 'Option D']);

    const idxRaw = Number(item?.correctAnswerIndex ?? 0);
    const correctAnswerIndex = Number.isInteger(idxRaw) && idxRaw >= 0 && idxRaw < options.length ? idxRaw : 0;

    return {
      type,
      prompt: String(item?.prompt || '').trim(),
      options,
      correctAnswerIndex,
      points: Math.max(1, Math.min(100, Number(item?.points) || (type === 'MCQ' ? 2 : 1))),
      explanation: item?.explanation ? String(item.explanation).trim() : undefined,
    };
  }).filter(q => q.prompt.length > 0);

  const usage = response.usageMetadata;
  return {
    questions: normalized,
    model,
    tokenUsage: usage
      ? {
          promptTokens: usage.promptTokenCount,
          candidateTokens: usage.candidatesTokenCount,
          totalTokens: usage.totalTokenCount,
        }
      : undefined,
  };
}
