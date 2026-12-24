import ExcelJS from 'exceljs';
import { sanitizeHtmlString } from '../validation/schemas';

export const MAX_EXAM_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB strict upload cap
export const MAX_IMPORTED_QUESTIONS = 100;

export type ImportedQuestionType = 'MCQ' | 'TRUE_FALSE' | 'ESSAY';

export interface ParsedExamQuestionItem {
  id: string;
  rowNumber: number;
  type: ImportedQuestionType;
  prompt: string;
  options: string[];
  correctAnswerIndex: number;
  points: number;
  explanation?: string;
}

export interface ExamImportRowIssue {
  rowNumber: number;
  severity: 'error' | 'warning';
  code:
    | 'MISSING_QUESTION'
    | 'INVALID_TYPE'
    | 'INVALID_OPTIONS'
    | 'INVALID_ANSWER'
    | 'INVALID_MARK'
    | 'DUPLICATE_QUESTION'
    | 'FORMAT_ERROR';
  message: string;
}

export interface ParsedExamUploadResult {
  format: 'xlsx' | 'csv';
  fileName: string;
  fileSize: number;
  totalRowsScanned: number;
  questions: ParsedExamQuestionItem[];
  issues: ExamImportRowIssue[];
  duplicateCount: number;
}

export class ExamImportValidationError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 400, code = 'EXAM_IMPORT_INVALID') {
    super(message);
    this.name = 'ExamImportValidationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function extractCellText(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) {
    return raw.toISOString();
  }
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
    return sanitizeHtmlString(String(raw)).trim();
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, any>;
    // Read precomputed static value only; never execute Excel formulas
    if ('result' in obj && obj.result !== undefined) {
      if (obj.result instanceof Date) return obj.result.toISOString();
      if (typeof obj.result === 'object') return '';
      return sanitizeHtmlString(String(obj.result)).trim();
    }
    if (Array.isArray(obj.richText)) {
      return sanitizeHtmlString(obj.richText.map((part: any) => String(part?.text || '')).join('')).trim();
    }
    if (typeof obj.text === 'string') {
      return sanitizeHtmlString(obj.text).trim();
    }
    if (obj.hyperlink && obj.text) {
      return sanitizeHtmlString(String(obj.text)).trim();
    }
  }
  return '';
}

function normalizeHeaderKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function detectCsvDelimiter(cleanText: string): string {
  const firstLine = (cleanText.split('\n').find(l => l.trim().length > 0) || '');
  let inQuotes = false;
  let commaCount = 0;
  let semiCount = 0;
  let tabCount = 0;
  for (let i = 0; i < firstLine.length; i++) {
    const c = firstLine[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (c === ',') commaCount++;
      else if (c === ';') semiCount++;
      else if (c === '\t') tabCount++;
    }
  }
  if (semiCount > commaCount && semiCount >= tabCount) return ';';
  if (tabCount > commaCount && tabCount > semiCount) return '\t';
  return ',';
}

function parseCsvRows(rawText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const cleanText = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const delimiter = detectCsvDelimiter(cleanText);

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
    } else if (char === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (char === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some(cell => cell.length > 0)) {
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
    if (currentRow.some(cell => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function validateUploadedFileMagicAndExtension(params: {
  fileName: string;
  buffer: Buffer;
}): 'xlsx' | 'csv' {
  const cleanName = String(params.fileName || '').trim();
  const lower = cleanName.toLowerCase();

  if (!params.buffer || params.buffer.length === 0) {
    throw new ExamImportValidationError('Uploaded file is empty.', 400, 'EMPTY_FILE');
  }

  if (params.buffer.length > MAX_EXAM_UPLOAD_BYTES) {
    throw new ExamImportValidationError(
      `File exceeds the ${Math.round(MAX_EXAM_UPLOAD_BYTES / (1024 * 1024))} MB upload size limit.`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  if (lower.endsWith('.xlsx')) {
    // Reject macro-enabled or disguised zip executables and require PKZIP magic bytes (50 4B 03 04)
    if (
      params.buffer.length < 4 ||
      params.buffer[0] !== 0x50 ||
      params.buffer[1] !== 0x4b ||
      params.buffer[2] !== 0x03 ||
      params.buffer[3] !== 0x04
    ) {
      throw new ExamImportValidationError(
        'Invalid Excel (.xlsx) file content: file signature does not match an Office Open XML workbook.',
        400,
        'INVALID_XLSX_SIGNATURE'
      );
    }
    // Reject macro payloads if embedded inside an .xlsx zip container
    if (params.buffer.includes(Buffer.from('vbaProject.bin', 'utf8'))) {
      throw new ExamImportValidationError(
        'Macro-enabled workbooks are blocked for security reasons. Save as standard .xlsx without macros.',
        400,
        'MACROS_FORBIDDEN'
      );
    }
    return 'xlsx';
  }

  if (lower.endsWith('.csv')) {
    // Reject binary executables/archives/PDFs renamed to .csv
    const isPkZip = params.buffer[0] === 0x50 && params.buffer[1] === 0x4b;
    const isPdf = params.buffer.slice(0, 4).toString('utf8') === '%PDF';
    const isPeExe = params.buffer[0] === 0x4d && params.buffer[1] === 0x5a;
    const isElf = params.buffer[0] === 0x7f && params.buffer.slice(1, 4).toString('utf8') === 'ELF';
    const hasNullBytes = params.buffer.includes(0x00);

    if (isPkZip || isPdf || isPeExe || isElf || hasNullBytes) {
      throw new ExamImportValidationError(
        'Invalid CSV file content: binary or non-UTF8 content detected in uploaded .csv file.',
        400,
        'INVALID_CSV_CONTENT'
      );
    }

    const sampleHead = params.buffer.slice(0, 512).toString('utf8').toLowerCase();
    if (sampleHead.includes('<script') || sampleHead.includes('<!doctype html') || sampleHead.includes('<html')) {
      throw new ExamImportValidationError(
        'Invalid CSV file content: HTML or script markup is not permitted.',
        400,
        'UNSAFE_CSV_CONTENT'
      );
    }
    return 'csv';
  }

  if (lower.endsWith('.xls')) {
    throw new ExamImportValidationError(
      'Legacy Excel (.xls) binary files are not supported. Open the workbook in Excel and click Save As -> Excel Workbook (.xlsx) or CSV (.csv).',
      400,
      'LEGACY_XLS_UNSUPPORTED'
    );
  }

  if (lower.endsWith('.xlsm')) {
    throw new ExamImportValidationError(
      'Macro-enabled Excel (.xlsm) workbooks are blocked for security reasons. Save as a standard .xlsx workbook without macros.',
      400,
      'MACROS_FORBIDDEN'
    );
  }

  throw new ExamImportValidationError(
    'Unsupported file extension. Only Excel (.xlsx) and CSV (.csv) examination files are accepted.',
    400,
    'UNSUPPORTED_FILE_TYPE'
  );
}

function parseAnswerOptionsCell(rawCell: string): string[] {
  if (!rawCell) return [];
  const delimiter = rawCell.includes('|')
    ? '|'
    : rawCell.includes('\n')
      ? '\n'
      : ';';
  return rawCell
    .split(delimiter)
    .map(item => item.trim())
    .filter(Boolean);
}

function parseQuestionTypeStrict(raw: string): ImportedQuestionType | null {
  const norm = raw.trim().toUpperCase().replace(/[\s/-]+/g, '_');
  if (!norm || norm === 'MCQ' || norm === 'MULTIPLE_CHOICE' || norm === 'MULTIPLECHOICE') return 'MCQ';
  if (norm === 'TRUE_FALSE' || norm === 'TF' || norm === 'TRUEORFALSE' || norm === 'BOOLEAN') return 'TRUE_FALSE';
  if (norm === 'ESSAY' || norm === 'OPEN' || norm === 'OPEN_ENDED' || norm === 'WRITTEN') return 'ESSAY';
  return null;
}

function matchCorrectAnswerStrict(
  rawAnswer: string,
  options: string[],
  type: ImportedQuestionType
): { index: number; valid: boolean } {
  if (type === 'ESSAY') {
    return { index: 0, valid: true };
  }

  const trimmed = rawAnswer.trim();
  if (!trimmed) {
    return { index: 0, valid: false };
  }

  if (type === 'TRUE_FALSE') {
    const lower = trimmed.toLowerCase();
    if (['true', 't', 'a', '1', 'yes'].includes(lower)) return { index: 0, valid: true };
    if (['false', 'f', 'b', '2', '0', 'no'].includes(lower)) return { index: 1, valid: true };
    return { index: 0, valid: false };
  }

  // Letter key A..F
  const letterMatch = trimmed.match(/^([A-Fa-f])(?:[.)])?$/);
  if (letterMatch) {
    const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
    if (idx >= 0 && idx < options.length) {
      return { index: idx, valid: true };
    }
    return { index: 0, valid: false };
  }

  // 1-based numeric index ("1".."6")
  if (/^\d+$/.test(trimmed)) {
    const num = parseInt(trimmed, 10);
    if (num >= 1 && num <= options.length) {
      return { index: num - 1, valid: true };
    }
    if (num === 0 && options.length > 0) {
      return { index: 0, valid: true };
    }
    return { index: 0, valid: false };
  }

  const exactIdx = options.findIndex(opt => opt.toLowerCase() === trimmed.toLowerCase());
  if (exactIdx !== -1) {
    return { index: exactIdx, valid: true };
  }

  return { index: 0, valid: false };
}

function parseRowsIntoStructuredQuestions(params: {
  rows: string[][];
  format: 'xlsx' | 'csv';
  fileName: string;
  fileSize: number;
}): ParsedExamUploadResult {
  if (params.rows.length < 2) {
    throw new ExamImportValidationError(
      'Uploaded template must contain a header row and at least one question row.',
      400,
      'NO_DATA_ROWS'
    );
  }

  const findColFrom = (headerKeys: string[], ...candidates: string[]): number => {
    for (const candidate of candidates) {
      const idx = headerKeys.indexOf(candidate);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  // Scan the first 5 non-empty rows so sheets with a leading title/course banner above the column headers still import cleanly.
  let headerRowIdx = 0;
  let idxQuestionText = -1;
  const maxHeaderScan = Math.min(params.rows.length - 1, 5);
  for (let scanIdx = 0; scanIdx < maxHeaderScan; scanIdx++) {
    const candidateKeys = (params.rows[scanIdx] || []).map(normalizeHeaderKey);
    const foundIdx = findColFrom(candidateKeys, 'questiontext', 'prompt', 'question', 'text', 'questionprompt', 'qtext', 'item');
    if (foundIdx !== -1) {
      headerRowIdx = scanIdx;
      idxQuestionText = foundIdx;
      break;
    }
  }

  const headerKeys = (params.rows[headerRowIdx] || []).map(normalizeHeaderKey);
  const findCol = (...candidates: string[]): number => findColFrom(headerKeys, ...candidates);

  const idxQuestionType = findCol('questiontype', 'type');
  const idxAnswerOptions = findCol('answeroptions', 'options', 'choices', 'answerchoices');
  const idxOptA = findCol('optiona', 'a', 'choicea', 'opt1', 'option1', 'opta', 'answera', 'choice1');
  const idxOptB = findCol('optionb', 'b', 'choiceb', 'opt2', 'option2', 'optb', 'answerb', 'choice2');
  const idxOptC = findCol('optionc', 'c', 'choicec', 'opt3', 'option3', 'optc', 'answerc', 'choice3');
  const idxOptD = findCol('optiond', 'd', 'choiced', 'opt4', 'option4', 'optd', 'answerd', 'choice4');
  const idxOptE = findCol('optione', 'e', 'choicee', 'opt5', 'option5', 'opte', 'answere', 'choice5');
  const idxCorrectAnswer = findCol(
    'correctanswer',
    'answer',
    'correctoption',
    'correct',
    'key',
    'correctchoice',
    'correctanswerletter',
    'rightanswer',
    'answerkey'
  );
  const idxMark = findCol('questionmark', 'points', 'mark', 'marks', 'score', 'weight', 'maxmarks', 'pts', 'weightage');
  const idxExplanation = findCol('optionalexplanation', 'explanation', 'rationale', 'feedback', 'notes');

  if (idxQuestionText === -1) {
    throw new ExamImportValidationError(
      'Incorrect template format: Missing required "Question text" column (expected columns: Question text, Question type, Answer options, Correct answer, Question mark, Optional explanation).',
      400,
      'MISSING_REQUIRED_COLUMNS'
    );
  }

  const questions: ParsedExamQuestionItem[] = [];
  const issues: ExamImportRowIssue[] = [];
  const seenPrompts = new Map<string, number>();
  let duplicateCount = 0;

  const dataStartRow = headerRowIdx + 1;
  const dataRowCount = params.rows.length - dataStartRow;
  if (dataRowCount <= 0) {
    throw new ExamImportValidationError(
      'Uploaded template must contain a header row and at least one question row.',
      400,
      'NO_DATA_ROWS'
    );
  }
  if (dataRowCount > MAX_IMPORTED_QUESTIONS) {
    issues.push({
      rowNumber: dataStartRow + MAX_IMPORTED_QUESTIONS + 1,
      severity: 'warning',
      code: 'FORMAT_ERROR',
      message: `File contains ${dataRowCount} rows; only the first ${MAX_IMPORTED_QUESTIONS} questions can be imported per exam.`,
    });
  }

  const limit = Math.min(params.rows.length, dataStartRow + MAX_IMPORTED_QUESTIONS);
  for (let r = dataStartRow; r < limit; r++) {
    const row = params.rows[r];
    const rowNumber = r + 1;

    // Skip completely empty rows
    if (!row || row.every(cell => !cell || !cell.trim())) {
      continue;
    }

    const prompt = sanitizeHtmlString(row[idxQuestionText] || '').trim();
    const rawType = idxQuestionType !== -1 ? (row[idxQuestionType] || '').trim() : 'MCQ';
    const rawAnswer = idxCorrectAnswer !== -1 ? (row[idxCorrectAnswer] || '').trim() : '';
    const rawMark = idxMark !== -1 ? (row[idxMark] || '').trim() : '';
    const explanation = idxExplanation !== -1 ? sanitizeHtmlString(row[idxExplanation] || '').trim() : '';

    if (prompt.length < 2) {
      issues.push({
        rowNumber,
        severity: 'error',
        code: 'MISSING_QUESTION',
        message: `Row ${rowNumber}: Missing or too short Question text.`,
      });
      continue;
    }

    const normalizedPromptKey = prompt.toLowerCase().replace(/\s+/g, ' ');
    const firstSeenRow = seenPrompts.get(normalizedPromptKey);
    if (firstSeenRow !== undefined) {
      duplicateCount++;
      issues.push({
        rowNumber,
        severity: 'warning',
        code: 'DUPLICATE_QUESTION',
        message: `Row ${rowNumber} appears to duplicate Row ${firstSeenRow} ("${prompt.slice(0, 60)}${prompt.length > 60 ? '...' : ''}"). Edit or delete in preview before saving.`,
      });
    } else {
      seenPrompts.set(normalizedPromptKey, rowNumber);
    }

    const parsedType = parseQuestionTypeStrict(rawType);
    const type: ImportedQuestionType = parsedType || 'MCQ';
    if (!parsedType) {
      issues.push({
        rowNumber,
        severity: 'error',
        code: 'INVALID_TYPE',
        message: `Row ${rowNumber}: Invalid Question type "${rawType}". Use MCQ, TRUE_FALSE, or ESSAY.`,
      });
    }

    // Gather answer options either from single "Answer options" column or optionA..optionE columns
    let rawOptions: string[] = [];
    if (idxAnswerOptions !== -1 && (row[idxAnswerOptions] || '').trim()) {
      rawOptions = parseAnswerOptionsCell(row[idxAnswerOptions]).map(o => sanitizeHtmlString(o).trim()).filter(Boolean);
    } else {
      rawOptions = [idxOptA, idxOptB, idxOptC, idxOptD, idxOptE]
        .filter(i => i !== -1)
        .map(i => sanitizeHtmlString(row[i] || '').trim())
        .filter(Boolean);
    }

    let options: string[] = [];
    if (type === 'ESSAY') {
      options = [];
    } else if (type === 'TRUE_FALSE') {
      options = rawOptions.length === 2 ? rawOptions : ['True', 'False'];
    } else {
      if (rawOptions.length < 2) {
        issues.push({
          rowNumber,
          severity: 'error',
          code: 'INVALID_OPTIONS',
          message: `Row ${rowNumber}: MCQ questions require at least 2 answer options separated by "|".`,
        });
        options = rawOptions.length === 1 ? [rawOptions[0], 'Option B'] : ['Option A', 'Option B'];
      } else {
        const uniqueLower = new Set(rawOptions.map(o => o.toLowerCase()));
        if (uniqueLower.size !== rawOptions.length) {
          issues.push({
            rowNumber,
            severity: 'warning',
            code: 'INVALID_OPTIONS',
            message: `Row ${rowNumber}: Duplicate answer options detected.`,
          });
        }
        options = rawOptions.slice(0, 6);
      }
    }

    const ansCheck = matchCorrectAnswerStrict(rawAnswer, options, type);
    if (!ansCheck.valid) {
      issues.push({
        rowNumber,
        severity: 'error',
        code: 'INVALID_ANSWER',
        message: `Row ${rowNumber}: Correct answer "${rawAnswer || '(blank)'}" is invalid or missing for this ${type} question.`,
      });
    }

    let points = 10;
    if (rawMark !== '') {
      const parsedMark = Number(rawMark);
      if (!Number.isFinite(parsedMark) || parsedMark < 1 || parsedMark > 100) {
        issues.push({
          rowNumber,
          severity: 'error',
          code: 'INVALID_MARK',
          message: `Row ${rowNumber}: Question mark "${rawMark}" must be a number between 1 and 100.`,
        });
      } else {
        points = Math.round(parsedMark);
      }
    }

    questions.push({
      id: `q-imp-${questions.length + 1}-${Math.random().toString(36).slice(2, 6)}`,
      rowNumber,
      type,
      prompt,
      options,
      correctAnswerIndex: ansCheck.index,
      points,
      explanation: explanation || undefined,
    });
  }

  if (questions.length === 0) {
    throw new ExamImportValidationError(
      issues[0]?.message || 'No valid questions could be parsed from the uploaded file.',
      400,
      'NO_VALID_QUESTIONS'
    );
  }

  return {
    format: params.format,
    fileName: params.fileName,
    fileSize: params.fileSize,
    totalRowsScanned: dataRowCount,
    questions,
    issues,
    duplicateCount,
  };
}

function extractWorksheetRows(worksheet: ExcelJS.Worksheet): string[][] {
  const rows: string[][] = [];
  worksheet.eachRow({ includeEmpty: false }, row => {
    const values = row.values;
    if (!Array.isArray(values)) return;
    // ExcelJS row.values is 1-indexed and sparse (values[0] is empty); build a dense array so column offsets never stay undefined
    const cells = Array.from({ length: Math.max(0, values.length - 1) }, (_, idx) =>
      extractCellText(values[idx + 1])
    );
    if (cells.some(c => c.length > 0)) {
      rows.push(cells);
    }
  });
  return rows;
}

const QUESTION_HEADER_CANDIDATES = new Set([
  'questiontext',
  'prompt',
  'question',
  'text',
  'questionprompt',
  'qtext',
  'item',
]);

export async function validateAndParseExamUpload(params: {
  fileName: string;
  buffer: Buffer;
}): Promise<ParsedExamUploadResult> {
  const format = validateUploadedFileMagicAndExtension(params);

  if (format === 'csv') {
    const text = params.buffer.toString('utf8');
    const rows = parseCsvRows(text);
    return parseRowsIntoStructuredQuestions({
      rows,
      format: 'csv',
      fileName: params.fileName,
      fileSize: params.buffer.length,
    });
  }

  // Parse .xlsx securely via ExcelJS without executing any formulas or scripts
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(params.buffer as any);
  } catch {
    throw new ExamImportValidationError(
      'Unable to open Excel (.xlsx) workbook. Ensure the file is a non-corrupted standard .xlsx document.',
      400,
      'CORRUPT_XLSX'
    );
  }

  if (!workbook.worksheets.length) {
    throw new ExamImportValidationError(
      'Excel workbook contains no worksheets.',
      400,
      'EMPTY_WORKBOOK'
    );
  }

  // Prefer the worksheet containing a recognizable question column header (even if placed on Sheet2 or after an Instructions tab)
  let selectedRows: string[][] | null = null;
  for (const sheet of workbook.worksheets) {
    const sheetRows = extractWorksheetRows(sheet);
    const hasHeader = sheetRows.slice(0, 6).some(row =>
      row.some(cell => QUESTION_HEADER_CANDIDATES.has(normalizeHeaderKey(cell)))
    );
    if (hasHeader && sheetRows.length >= 2) {
      selectedRows = sheetRows;
      break;
    }
    if (!selectedRows && sheetRows.length > 0) {
      selectedRows = sheetRows;
    }
  }

  return parseRowsIntoStructuredQuestions({
    rows: selectedRows || [],
    format: 'xlsx',
    fileName: params.fileName,
    fileSize: params.buffer.length,
  });
}

export async function generateSampleExamXlsxBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'EduSphere LMS';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Questions Template', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { header: 'Question text', key: 'questionText', width: 46 },
    { header: 'Question type', key: 'questionType', width: 18 },
    { header: 'Answer options', key: 'answerOptions', width: 42 },
    { header: 'Correct answer', key: 'correctAnswer', width: 20 },
    { header: 'Question mark', key: 'questionMark', width: 16 },
    { header: 'Optional explanation', key: 'optionalExplanation', width: 42 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E3A8A' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  sheet.addRow({
    questionText: 'Which HTTP status code indicates that a new resource was created?',
    questionType: 'MCQ',
    answerOptions: '200 OK | 201 Created | 204 No Content | 404 Not Found',
    correctAnswer: '201 Created',
    questionMark: 10,
    optionalExplanation: 'HTTP 201 Created confirms successful resource creation on POST.',
  });

  sheet.addRow({
    questionText: 'HTTPS encrypts communication between browser and server using TLS.',
    questionType: 'TRUE_FALSE',
    answerOptions: 'True | False',
    correctAnswer: 'True',
    questionMark: 10,
    optionalExplanation: 'TLS provides confidentiality and integrity for HTTP traffic.',
  });

  sheet.addRow({
    questionText: 'Explain how database indexing improves query response latency in large tables.',
    questionType: 'ESSAY',
    answerOptions: '',
    correctAnswer: '',
    questionMark: 20,
    optionalExplanation: 'Award points for B-Tree lookup reduction and write-overhead awareness.',
  });

  const guideSheet = workbook.addWorksheet('Instructions');
  guideSheet.columns = [
    { header: 'Column', key: 'col', width: 26 },
    { header: 'Rule & Accepted Values', key: 'rule', width: 72 },
  ];
  guideSheet.getRow(1).font = { bold: true };
  guideSheet.addRows([
    { col: 'Question text', rule: 'Required. Full examination question statement (minimum 2 characters).' },
    { col: 'Question type', rule: 'Required. Accepted values: MCQ, TRUE_FALSE, ESSAY.' },
    { col: 'Answer options', rule: 'Separate multiple-choice options with pipe "|" (e.g., Option A | Option B | Option C | Option D). Leave blank for ESSAY.' },
    { col: 'Correct answer', rule: 'Option text ("201 Created"), choice letter ("B"), 1-based number ("2"), or "True"/"False" for TRUE_FALSE.' },
    { col: 'Question mark', rule: 'Numeric mark awarded for this question (1 to 100).' },
    { col: 'Optional explanation', rule: 'Optional grading rationale or student study explanation.' },
  ]);

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(rawBuffer as ArrayBuffer);
}
