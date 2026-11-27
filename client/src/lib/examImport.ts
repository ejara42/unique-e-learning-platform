export type ParsedQuestionType = 'MCQ' | 'TRUE_FALSE' | 'ESSAY';

export interface ImportedQuestion {
  id: string;
  type: ParsedQuestionType;
  prompt: string;
  options: string[];
  correctAnswerIndex: number;
  points: number;
}

export interface ImportedExamData {
  title?: string;
  type?: 'QUIZ' | 'ASSIGNMENT' | 'MIDTERM' | 'FINAL_EXAM';
  instructions?: string;
  durationMinutes?: number;
  passingScorePct?: number;
  issueCertificate?: boolean;
  certificateTitle?: string;
  questions: ImportedQuestion[];
  warnings: string[];
  detectedFormat: 'json' | 'csv' | 'text';
}

const generateQuestionId = (idx: number) =>
  `q-imp-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`;

function normalizeQuestionType(rawType?: string, options?: string[]): ParsedQuestionType {
  const normalized = (rawType || '').trim().toUpperCase().replace(/[\s/-]+/g, '_');
  if (normalized === 'ESSAY' || normalized === 'OPEN' || normalized === 'OPEN_ENDED' || normalized === 'WRITTEN') {
    return 'ESSAY';
  }
  if (normalized === 'TRUE_FALSE' || normalized === 'TF' || normalized === 'BOOLEAN') {
    return 'TRUE_FALSE';
  }
  if (
    options &&
    options.length === 2 &&
    options[0].trim().toLowerCase() === 'true' &&
    options[1].trim().toLowerCase() === 'false'
  ) {
    return 'TRUE_FALSE';
  }
  return 'MCQ';
}

function resolveCorrectAnswerIndex(
  rawAnswer: unknown,
  options: string[],
  type: ParsedQuestionType
): number {
  if (type === 'ESSAY') return 0;

  if (typeof rawAnswer === 'number' && Number.isFinite(rawAnswer)) {
    const idx = Math.trunc(rawAnswer);
    if (idx >= 0 && idx < Math.max(options.length, 2)) return idx;
  }

  const str = String(rawAnswer ?? '').trim();
  if (!str) return 0;

  if (type === 'TRUE_FALSE') {
    const lower = str.toLowerCase();
    if (lower === 'false' || lower === 'f' || lower === 'b' || lower === '1' || lower === 'no') {
      return 1;
    }
    return 0;
  }

  // Letter index: A..F (with optional dot/paren)
  const letterMatch = str.match(/^([A-Fa-f])(?:[.)])?$/);
  if (letterMatch) {
    const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
    if (idx >= 0 && idx < options.length) return idx;
  }

  // Numeric string index: support 0-based ("0") or 1-based ("1".."6") when clearly matching choice number
  if (/^\d+$/.test(str)) {
    const num = parseInt(str, 10);
    if (num >= 1 && num <= options.length) return num - 1;
    if (num >= 0 && num < options.length) return num;
  }

  // Exact or case-insensitive option text match
  const matchedIdx = options.findIndex(
    (opt) => opt.trim().toLowerCase() === str.toLowerCase()
  );
  return matchedIdx >= 0 ? matchedIdx : 0;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const cleanText = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < cleanText.length; i++) {
    const char = cleanText[i];
    const nextChar = cleanText[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentCell += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentCell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (char === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += char;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export function parseExamJson(rawText: string): ImportedExamData {
  const parsed = JSON.parse(rawText);
  const warnings: string[] = [];

  const questionItems: any[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.questions)
      ? parsed.questions
      : [];

  if (!Array.isArray(questionItems) || questionItems.length === 0) {
    throw new Error('JSON file does not contain a non-empty "questions" array.');
  }

  const questions: ImportedQuestion[] = [];

  questionItems.forEach((item, idx) => {
    const prompt = String(item?.prompt || item?.question || item?.text || '').trim();
    if (prompt.length < 2) {
      warnings.push(`Skipped item #${idx + 1}: missing question prompt.`);
      return;
    }

    const rawOptions: string[] = Array.isArray(item?.options)
      ? item.options.map((o: unknown) => String(o ?? '').trim()).filter(Boolean)
      : [item?.optionA, item?.optionB, item?.optionC, item?.optionD, item?.optionE, item?.optionF]
          .map((o) => String(o ?? '').trim())
          .filter(Boolean);

    const type = normalizeQuestionType(item?.type, rawOptions);
    const options =
      type === 'ESSAY'
        ? []
        : type === 'TRUE_FALSE'
          ? ['True', 'False']
          : rawOptions.length >= 2
            ? rawOptions.slice(0, 6)
            : ['Option A', 'Option B'];

    if (type === 'MCQ' && rawOptions.length < 2) {
      warnings.push(`Question #${idx + 1} had fewer than 2 options; default placeholders were added.`);
    }

    const correctAnswerIndex = resolveCorrectAnswerIndex(
      item?.correctAnswerIndex ?? item?.correctAnswer ?? item?.answer,
      options,
      type
    );

    const pointsRaw = Number(item?.points);
    const points = Number.isFinite(pointsRaw) && pointsRaw >= 1 ? Math.min(100, Math.round(pointsRaw)) : 10;

    questions.push({
      id: typeof item?.id === 'string' && item.id.trim() ? item.id.trim() : generateQuestionId(idx),
      type,
      prompt,
      options,
      correctAnswerIndex,
      points,
    });
  });

  if (questions.length === 0) {
    throw new Error('No valid questions could be parsed from JSON.');
  }

  const meta = Array.isArray(parsed) ? {} : parsed || {};
  const validExamTypes = ['QUIZ', 'ASSIGNMENT', 'MIDTERM', 'FINAL_EXAM'] as const;

  return {
    title: typeof meta.title === 'string' ? meta.title.trim() : undefined,
    type: validExamTypes.includes(meta.type) ? meta.type : undefined,
    instructions: typeof meta.instructions === 'string' ? meta.instructions.trim() : undefined,
    durationMinutes:
      typeof meta.durationMinutes === 'number' && meta.durationMinutes >= 1 ? meta.durationMinutes : undefined,
    passingScorePct:
      typeof meta.passingScorePct === 'number' && meta.passingScorePct >= 40 && meta.passingScorePct <= 100
        ? meta.passingScorePct
        : undefined,
    issueCertificate: typeof meta.issueCertificate === 'boolean' ? meta.issueCertificate : undefined,
    certificateTitle: typeof meta.certificateTitle === 'string' ? meta.certificateTitle.trim() : undefined,
    questions,
    warnings,
    detectedFormat: 'json',
  };
}

export function parseExamCsv(rawText: string): ImportedExamData {
  const rows = parseCsvRows(rawText);
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one question row.');
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const col = (...names: string[]) => {
    for (const name of names) {
      const idx = headers.indexOf(name);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxType = col('type', 'questiontype');
  const idxPrompt = col('prompt', 'question', 'questiontext', 'text');
  const idxOptA = col('optiona', 'a', 'choicea', 'opt1', 'option1');
  const idxOptB = col('optionb', 'b', 'choiceb', 'opt2', 'option2');
  const idxOptC = col('optionc', 'c', 'choicec', 'opt3', 'option3');
  const idxOptD = col('optiond', 'd', 'choiced', 'opt4', 'option4');
  const idxOptE = col('optione', 'e', 'choicee', 'opt5', 'option5');
  const idxAnswer = col('correctanswer', 'answer', 'correct', 'correctoption', 'key');
  const idxPoints = col('points', 'score', 'marks');

  if (idxPrompt === -1) {
    throw new Error('CSV header must include a "prompt" or "question" column.');
  }

  const warnings: string[] = [];
  const questions: ImportedQuestion[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const prompt = (row[idxPrompt] || '').trim();
    if (prompt.length < 2) {
      warnings.push(`Skipped CSV row ${r + 1}: missing prompt.`);
      continue;
    }

    const rawOptions = [idxOptA, idxOptB, idxOptC, idxOptD, idxOptE]
      .filter((i) => i !== -1)
      .map((i) => (row[i] || '').trim())
      .filter(Boolean);

    const type = normalizeQuestionType(idxType !== -1 ? row[idxType] : undefined, rawOptions);
    const options =
      type === 'ESSAY'
        ? []
        : type === 'TRUE_FALSE'
          ? ['True', 'False']
          : rawOptions.length >= 2
            ? rawOptions
            : ['Option A', 'Option B'];

    const rawAns = idxAnswer !== -1 ? row[idxAnswer] : '';
    const correctAnswerIndex = resolveCorrectAnswerIndex(rawAns, options, type);
    const parsedPts = idxPoints !== -1 ? Number(row[idxPoints]) : 10;
    const points = Number.isFinite(parsedPts) && parsedPts >= 1 ? Math.min(100, Math.round(parsedPts)) : 10;

    questions.push({
      id: generateQuestionId(questions.length),
      type,
      prompt,
      options,
      correctAnswerIndex,
      points,
    });
  }

  if (questions.length === 0) {
    throw new Error('No valid question rows found in CSV.');
  }

  return {
    questions,
    warnings,
    detectedFormat: 'csv',
  };
}

/**
 * Parses Aiken / Moodle / numbered plain text quizzes:
 * 1. Question text?
 * A) First choice
 * *B) Correct starred choice
 * C) Third choice
 * ANSWER: B
 */
export function parseSmartQuizText(rawText: string): ImportedExamData {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    throw new Error('Paste or upload exam content before importing.');
  }

  const lines = normalized.split('\n');
  const blocks: string[][] = [];
  let current: string[] = [];

  for (const line of lines) {
    if (!line.trim()) {
      if (current.length > 0) {
        blocks.push(current);
        current = [];
      }
      continue;
    }
    // Start new block if line starts with numbered question ("1. " or "Q1:") and current block already has answer/options
    const looksLikeNewQuestion = /^(?:Q\s*\d+[.:)]|\d+[.)]\s+)/i.test(line.trim());
    if (
      looksLikeNewQuestion &&
      current.length > 0 &&
      current.some((l) => /^(?:\*?[A-Fa-f][.)]\s+|ANSWER\s*:)/i.test(l.trim()))
    ) {
      blocks.push(current);
      current = [line.trim()];
    } else {
      current.push(line.trim());
    }
  }
  if (current.length > 0) blocks.push(current);

  const questions: ImportedQuestion[] = [];
  const warnings: string[] = [];

  blocks.forEach((block, blockIdx) => {
    let promptParts: string[] = [];
    const options: string[] = [];
    let starredIdx: number | null = null;
    let explicitAnswer: string | undefined;
    let explicitType: string | undefined;
    let points = 10;

    for (const line of block) {
      const answerMatch = line.match(/^(?:ANSWER|ANS|KEY)\s*[:=-]\s*(.+)$/i);
      if (answerMatch) {
        explicitAnswer = answerMatch[1].trim();
        continue;
      }

      const typeMatch = line.match(/^TYPE\s*[:=-]\s*(.+)$/i);
      if (typeMatch) {
        explicitType = typeMatch[1].trim();
        continue;
      }

      const pointsMatch = line.match(/^(?:POINTS|PTS|MARKS)\s*[:=-]\s*(\d+)/i);
      if (pointsMatch) {
        points = Math.max(1, Math.min(100, parseInt(pointsMatch[1], 10) || 10));
        continue;
      }

      const optionMatch = line.match(/^(\*?)\s*([A-Fa-f])\s*[.)\]]\s+(.+)$/);
      if (optionMatch) {
        if (optionMatch[1] === '*') {
          starredIdx = options.length;
        }
        options.push(optionMatch[3].trim());
        continue;
      }

      // First question line strip numeric prefix "1. " or "Q1: "
      const stripped =
        promptParts.length === 0
          ? line.replace(/^(?:Q\s*\d+\s*[:.)-]|\d+\s*[.)])\s*/i, '').trim()
          : line;
      if (stripped) {
        promptParts.push(stripped);
      }
    }

    const prompt = promptParts.join(' ').trim();
    if (prompt.length < 2) {
      warnings.push(`Skipped block #${blockIdx + 1}: missing question prompt.`);
      return;
    }

    const isInlineEssay = /\[ESSAY\]/i.test(prompt);
    const cleanedPrompt = prompt.replace(/\[ESSAY\]/gi, '').trim();

    let type = normalizeQuestionType(
      isInlineEssay ? 'ESSAY' : explicitType,
      options
    );
    if (!explicitType && !isInlineEssay && options.length === 0) {
      if (explicitAnswer && /^(true|false|t|f)$/i.test(explicitAnswer)) {
        type = 'TRUE_FALSE';
      } else {
        type = 'ESSAY';
      }
    }

    const finalOptions =
      type === 'ESSAY'
        ? []
        : type === 'TRUE_FALSE'
          ? ['True', 'False']
          : options.length >= 2
            ? options.slice(0, 6)
            : ['Option A', 'Option B'];

    const correctAnswerIndex =
      starredIdx !== null && type === 'MCQ'
        ? starredIdx
        : resolveCorrectAnswerIndex(explicitAnswer, finalOptions, type);

    questions.push({
      id: generateQuestionId(questions.length),
      type,
      prompt: cleanedPrompt,
      options: finalOptions,
      correctAnswerIndex,
      points,
    });
  });

  if (questions.length === 0) {
    throw new Error('Could not recognize any formatted questions. Use numbered questions with A), B), ANSWER: or CSV/JSON.');
  }

  return {
    questions,
    warnings,
    detectedFormat: 'text',
  };
}

export function parseExamImportContent(
  rawText: string,
  formatHint: 'auto' | 'json' | 'csv' | 'text' = 'auto'
): ImportedExamData {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Import source is empty.');
  }

  if (formatHint === 'json') return parseExamJson(trimmed);
  if (formatHint === 'csv') return parseExamCsv(trimmed);
  if (formatHint === 'text') return parseSmartQuizText(trimmed);

  // Auto-detect format
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return parseExamJson(trimmed);
    } catch {
      // fall through
    }
  }

  const firstLine = trimmed.split(/\r?\n/)[0] || '';
  if (
    firstLine.includes(',') &&
    /(prompt|question)/i.test(firstLine) &&
    /(option|answer|type)/i.test(firstLine)
  ) {
    return parseExamCsv(trimmed);
  }

  return parseSmartQuizText(trimmed);
}

export function buildSampleCsvTemplate(): string {
  return [
    'type,prompt,optionA,optionB,optionC,optionD,correctAnswer,points',
    'MCQ,"Which HTTP status code indicates a newly created resource?",200,201,204,404,B,10',
    'TRUE_FALSE,"HTTPS encrypts traffic in transit using TLS.",True,False,,,True,10',
    'ESSAY,"Explain how multi-tenant tenantId isolation protects institutional records.",,,,,,20',
  ].join('\n');
}

export function buildSampleJsonTemplate(): string {
  return JSON.stringify(
    {
      title: 'Cloud Systems Midterm Examination',
      type: 'FINAL_EXAM',
      durationMinutes: 45,
      passingScorePct: 75,
      issueCertificate: true,
      certificateTitle: 'Certificate of Mastery in Cloud Systems',
      questions: [
        {
          type: 'MCQ',
          prompt: 'Which protocol secures web data in transit between client and API gateway?',
          options: ['TLS / HTTPS', 'FTP', 'Telnet', 'ICMP'],
          correctAnswerIndex: 0,
          points: 20,
        },
        {
          type: 'TRUE_FALSE',
          prompt: 'SHA-256 verification hashes enable tamper-evident credential validation.',
          options: ['True', 'False'],
          correctAnswerIndex: 0,
          points: 20,
        },
        {
          type: 'ESSAY',
          prompt: 'Describe how stateless JWT authentication pairs with role-based access control.',
          options: [],
          correctAnswerIndex: 0,
          points: 60,
        },
      ],
    },
    null,
    2
  );
}

export function buildSampleTextTemplate(): string {
  return [
    '1. Which cryptographic digest secures EduSphere digital certificates?',
    'A) MD5',
    '*B) SHA-256',
    'C) CRC32',
    'D) Base64',
    'POINTS: 15',
    '',
    '2. Stateless REST APIs store client session context inside every signed request token.',
    'ANSWER: True',
    'POINTS: 10',
    '',
    '3. [ESSAY] Outline two architectural benefits of course modularization for remote learners.',
    'POINTS: 25',
  ].join('\n');
}
