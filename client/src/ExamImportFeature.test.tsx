import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { parseExamCsv, buildSampleCsvTemplate } from './lib/examImport';
import { TeacherCourseStudio } from './pages/TeacherCourseStudio';
import { AppProvider } from './context/AppContext';
import { api } from './api';

vi.mock('./api', () => ({
  api: {
    getMe: vi.fn(),
    getCourses: vi.fn(),
    getAssessmentsByCourse: vi.fn(),
    getAssessmentByCourse: vi.fn(),
    createAssessment: vi.fn(),
    updateAssessment: vi.fn(),
    parseExamImportFile: vi.fn(),
    downloadSampleExamTemplateXlsx: vi.fn(),
    getAssessmentSubmissions: vi.fn(),
    gradeAssessmentSubmission: vi.fn(),
  },
}));

describe('Feature 1: Examination Import (.xlsx / .csv), Validation, Editing & Draft Workflow', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'inst-1',
        fullName: 'Dr. Abebe Kebede',
        email: 'abebe@aau.edu.et',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['INSTRUCTOR'],
      } as any,
    });
    vi.mocked(api.getCourses).mockResolvedValue({
      courses: [
        {
          id: 'course-202',
          title: 'Operating Systems & Kernel Design',
          description: 'OS principles',
          category: 'Computer Science',
          level: 'University Undergraduate',
          price: 0,
          instructorId: 'inst-1',
          instructorName: 'Dr. Abebe Kebede',
          modules: [
            { id: 'mod-ch1', title: 'Process Scheduling', order: 1, lessons: [] },
            { id: 'mod-ch2', title: 'Virtual Memory & Paging', order: 2, lessons: [] },
          ],
        } as any,
      ],
    });
  });

  const renderStudio = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/teacher-studio']}>
          <AppProvider>
            <TeacherCourseStudio />
          </AppProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

  it('parses the 6-column standard CSV template and flags missing questions, invalid options, marks, and duplicates', () => {
    const csvSample = buildSampleCsvTemplate();
    const parsed = parseExamCsv(csvSample);
    expect(parsed.questions).toHaveLength(3);
    expect(parsed.questions[0].prompt).toContain('HTTP status code');
    expect(parsed.questions[0].correctAnswerIndex).toBe(1);
    expect(parsed.questions[0].explanation).toContain('201 Created');
    expect(parsed.questions[2].type).toBe('ESSAY');

    const dirtyCsv = [
      'Question text,Question type,Answer options,Correct answer,Question mark,Optional explanation',
      '"What is a semaphore?",MCQ,"OnlyOneOption",,15,"Needs 2+ choices"',
      '"",MCQ,"A | B",A,10,"Missing question"',
      '"What is paging?",MCQ,"Page table | Cache",Page table,10,"Valid"',
      '"What is paging?",MCQ,"Page table | Cache",Page table,200,"Duplicate & bad mark"',
    ].join('\n');

    const validationResult = parseExamCsv(dirtyCsv);
    expect(validationResult.duplicateCount).toBe(1);
    const codes = (validationResult.issues || []).map((i) => i.code);
    expect(codes).toContain('INVALID_OPTIONS');
    expect(codes).toContain('MISSING_QUESTION');
    expect(codes).toContain('INVALID_ANSWER');
    expect(codes).toContain('DUPLICATE_QUESTION');

    const semicolonCsv = [
      'Question text;Question type;Answer options;Correct answer;Question mark',
      '"Does TLS encrypt HTTP traffic?";TRUE_FALSE;"True | False";True;10',
    ].join('\n');
    const semiParsed = parseExamCsv(semicolonCsv);
    expect(semiParsed.questions).toHaveLength(1);
    expect(semiParsed.questions[0].type).toBe('TRUE_FALSE');
    expect(semiParsed.questions[0].points).toBe(10);
  });

  it('supports downloading Excel template, uploading .xlsx, editing/deleting in preview, associating course+chapter, and saving as DRAFT', async () => {
    vi.mocked(api.getAssessmentsByCourse).mockResolvedValue({
      assessments: [
        {
          id: 'assess-draft-existing',
          courseId: 'course-202',
          moduleId: 'mod-ch1',
          chapterTitle: 'Process Scheduling',
          status: 'DRAFT',
          title: 'Scheduling Pop Quiz Draft',
          type: 'QUIZ',
          instructions: 'Draft instructions',
          durationMinutes: 20,
          passingScorePct: 70,
          issueCertificate: false,
          questions: [
            {
              id: 'q1',
              type: 'TRUE_FALSE',
              prompt: 'Round-robin uses a time quantum.',
              options: ['True', 'False'],
              correctAnswerIndex: 0,
              points: 10,
            },
          ],
        } as any,
      ],
    });
    vi.mocked(api.downloadSampleExamTemplateXlsx).mockResolvedValue(new Blob(['PK-xlsx-mock']));
    vi.mocked(api.parseExamImportFile).mockResolvedValue({
      format: 'xlsx',
      fileName: 'ch2-paging-exam.xlsx',
      fileSize: 4096,
      totalRowsScanned: 2,
      duplicateCount: 1,
      issues: [
        {
          rowNumber: 3,
          severity: 'warning',
          code: 'DUPLICATE_QUESTION',
          message: 'Row 3 duplicates Row 2.',
        },
      ],
      questions: [
        {
          id: 'imp-1',
          type: 'MCQ',
          prompt: 'Which structure maps virtual pages to frames?',
          options: ['Page Table', 'ALU', 'TLB Cache'],
          correctAnswerIndex: 0,
          points: 15,
          explanation: 'Page tables hold PTE mappings.',
        },
        {
          id: 'imp-dup',
          type: 'MCQ',
          prompt: 'Which structure maps virtual pages to frames?',
          options: ['Page Table', 'ALU'],
          correctAnswerIndex: 0,
          points: 15,
        },
      ],
    });
    vi.mocked(api.createAssessment).mockResolvedValue({
      message: 'Examination saved as a draft.',
      assessment: { id: 'assess-new-draft', status: 'DRAFT' } as any,
    });
    vi.mocked(api.updateAssessment).mockResolvedValue({
      message: 'Draft examination published!',
      assessment: { id: 'assess-draft-existing', status: 'PUBLISHED' } as any,
    });

    const objUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:xlsx-mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    renderStudio();

    fireEvent.click(await screen.findByRole('button', { name: /Exams, Quizzes & Certificates/i }));
    expect(await screen.findByText('Scheduling Pop Quiz Draft')).toBeInTheDocument();
    expect(screen.getByText(/Chapter: Process Scheduling/i)).toBeInTheDocument();

    // Open Import Exam from the Exam Management dashboard
    fireEvent.click(screen.getByRole('button', { name: /^Import Exam$/i }));

    // Download Sample Excel (.xlsx) template
    fireEvent.click(screen.getByRole('button', { name: /Download Sample Excel/i }));
    await waitFor(() => {
      expect(api.downloadSampleExamTemplateXlsx).toHaveBeenCalledTimes(1);
    });

    // Upload an .xlsx file
    const fileInput = document.querySelector('input[type="file"][accept*=".xlsx"]') as HTMLInputElement;
    const mockXlsxFile = new File(['PK\x03\x04mock'], 'ch2-paging-exam.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(fileInput, { target: { files: [mockXlsxFile] } });

    expect(await screen.findByText(/Parsed 2 Questions/i)).toBeInTheDocument();
    expect(screen.getByText(/Validation Findings/i)).toBeInTheDocument();

    // Edit question #1 in preview
    fireEvent.click(screen.getByRole('button', { name: /Edit imported question 1/i }));
    const editPromptInput = screen.getByLabelText(/Edit question 1 text/i);
    fireEvent.change(editPromptInput, {
      target: { value: 'Which OS table translates virtual page numbers to physical frames?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Done Editing/i }));

    // Delete duplicate question #2 in preview
    fireEvent.click(screen.getByRole('button', { name: /Delete imported question 2/i }));
    expect(await screen.findByText(/Parsed 1 Question/i)).toBeInTheDocument();

    // Associate with Chapter 2: Virtual Memory & Paging
    const chapterSelect = screen.getByLabelText('Course Chapter');
    fireEvent.change(chapterSelect, { target: { value: 'mod-ch2' } });

    // Save imported examination directly as a DRAFT
    fireEvent.click(screen.getByRole('button', { name: /Save Imported Exam as Draft/i }));

    await waitFor(() => {
      expect(api.createAssessment).toHaveBeenCalledWith(
        expect.objectContaining({
          courseId: 'course-202',
          moduleId: 'mod-ch2',
          chapterTitle: 'Virtual Memory & Paging',
          status: 'DRAFT',
          questions: [
            expect.objectContaining({
              prompt: 'Which OS table translates virtual page numbers to physical frames?',
              explanation: 'Page tables hold PTE mappings.',
            }),
          ],
        })
      );
    });

    // Submit an existing draft for academic review from dashboard
    fireEvent.click(screen.getByRole('button', { name: /Submit for Review/i }));
    await waitFor(() => {
      expect(api.updateAssessment).toHaveBeenCalledWith('assess-draft-existing', { status: 'PENDING_REVIEW' });
    });

    objUrlSpy.mockRestore();
    revokeSpy.mockRestore();
  });
});
