import React, { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { parseExamImportContent } from './lib/examImport';
import { ExamQuestionBuilder, EditableQuestion } from './components/exam/ExamQuestionBuilder';
import { TeacherCourseStudio } from './pages/TeacherCourseStudio';
import { AssessmentExamPlayer } from './pages/AssessmentExamPlayer';
import { AppProvider } from './context/AppContext';
import { api } from './api';

vi.mock('./api', () => ({
  api: {
    getMe: vi.fn(),
    getCourses: vi.fn(),
    getAssessment: vi.fn(),
    getAssessmentByCourse: vi.fn(),
    getAssessmentsByCourse: vi.fn(),
    createAssessment: vi.fn(),
    submitAssessment: vi.fn(),
    recordTelemetry: vi.fn(),
    getAssessmentSubmissions: vi.fn(),
    gradeAssessmentSubmission: vi.fn(),
    uploadMedia: vi.fn(),
  },
}));

describe('Smart Exam, Quiz, Import & Certificate Workflow', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.mocked(api.getCourses).mockResolvedValue({
      courses: [
        {
          id: 'course-101',
          title: 'Distributed Systems Engineering',
          description: 'Master consensus algorithms',
          category: 'Computer Science',
          level: 'University Undergraduate',
          price: 0,
          instructorId: 'inst-1',
          instructorName: 'Prof. Elias',
          modules: [],
        } as any,
      ],
    });
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'user-1',
        fullName: 'Sara Tesfaye',
        email: 'sara@uni.edu',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['INSTRUCTOR', 'STUDENT'],
      } as any,
    });
    vi.mocked(api.recordTelemetry).mockResolvedValue({ success: true });
  });

  const wrap = (ui: React.ReactElement, initialRoute = '/') =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppProvider>{ui}</AppProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

  it('parses JSON, CSV, and smart plain-text quiz formats accurately', () => {
    const jsonResult = parseExamImportContent(
      JSON.stringify({
        title: 'Cloud Readiness Quiz',
        type: 'QUIZ',
        passingScorePct: 80,
        issueCertificate: true,
        certificateTitle: 'Cloud Specialist Badge',
        questions: [
          {
            type: 'MCQ',
            prompt: 'Which consensus protocol powers etcd?',
            options: ['Raft', 'BGP', 'SMTP'],
            correctAnswerIndex: 0,
            points: 20,
          },
          {
            type: 'ESSAY',
            prompt: 'Explain split-brain mitigation.',
            points: 30,
          },
        ],
      })
    );

    expect(jsonResult.title).toBe('Cloud Readiness Quiz');
    expect(jsonResult.issueCertificate).toBe(true);
    expect(jsonResult.certificateTitle).toBe('Cloud Specialist Badge');
    expect(jsonResult.questions).toHaveLength(2);
    expect(jsonResult.questions[0].correctAnswerIndex).toBe(0);
    expect(jsonResult.questions[1].type).toBe('ESSAY');

    const csvInput = [
      'type,prompt,optionA,optionB,optionC,optionD,correctAnswer,points',
      'MCQ,"What does TLS provide?",Transport security,Image compression,Audio mixing,,A,15',
      'TRUE_FALSE,"TCP is connection-oriented.",True,False,,,True,10',
    ].join('\n');

    const csvResult = parseExamImportContent(csvInput);
    expect(csvResult.questions).toHaveLength(2);
    expect(csvResult.questions[0].correctAnswerIndex).toBe(0);
    expect(csvResult.questions[1].type).toBe('TRUE_FALSE');
    expect(csvResult.questions[1].correctAnswerIndex).toBe(0);

    const textInput = [
      '1. Which HTTP status code indicates Created?',
      'A) 200 OK',
      '*B) 201 Created',
      'C) 404 Not Found',
      '',
      '2. [TF] QUIC runs over UDP.',
      'Answer: True',
    ].join('\n');

    const textResult = parseExamImportContent(textInput);
    expect(textResult.questions).toHaveLength(2);
    expect(textResult.questions[0].correctAnswerIndex).toBe(1);
    expect(textResult.questions[1].type).toBe('TRUE_FALSE');
  });

  it('imports questions via Paste Text in ExamQuestionBuilder and previews as learner', async () => {
    const Harness: React.FC = () => {
      const [examTitle, setExamTitle] = useState('Imported Security Quiz');
      const [examType, setExamType] = useState<'FINAL_EXAM' | 'MIDTERM' | 'QUIZ' | 'ASSIGNMENT'>('QUIZ');
      const [examInstructions, setExamInstructions] = useState('Read carefully');
      const [examDuration, setExamDuration] = useState(20);
      const [passingGrade, setPassingGrade] = useState(75);
      const [issueCertificate, setIssueCertificate] = useState(true);
      const [certificateTitle, setCertificateTitle] = useState('');
      const [antiCheatingEnabled, setAntiCheatingEnabled] = useState(true);
      const [questions, setQuestions] = useState<EditableQuestion[]>([]);

      return (
        <ExamQuestionBuilder
          courseTitle="Cyber Defense"
          examTitle={examTitle}
          setExamTitle={setExamTitle}
          examType={examType}
          setExamType={setExamType}
          examInstructions={examInstructions}
          setExamInstructions={setExamInstructions}
          examDuration={examDuration}
          setExamDuration={setExamDuration}
          passingGrade={passingGrade}
          setPassingGrade={setPassingGrade}
          issueCertificate={issueCertificate}
          setIssueCertificate={setIssueCertificate}
          certificateTitle={certificateTitle}
          setCertificateTitle={setCertificateTitle}
          antiCheatingEnabled={antiCheatingEnabled}
          setAntiCheatingEnabled={setAntiCheatingEnabled}
          questions={questions}
          setQuestions={setQuestions}
        />
      );
    };

    wrap(<Harness />);

    fireEvent.click(screen.getAllByRole('button', { name: /Import Exam \/ Quiz/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /^Paste Text$/i }));

    const pasteArea = screen.getByPlaceholderText(/Paste questions in numbered text/i);
    fireEvent.change(pasteArea, {
      target: {
        value: [
          '1. What is Zero Trust?',
          'A) Implicit trust on LAN',
          '*B) Never trust, always verify',
          '',
          '2. [ESSAY] Describe defense in depth.',
        ].join('\n'),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /Parse & Preview Questions/i }));
    expect(await screen.findByText(/Parsed 2 Questions/i)).toBeInTheDocument();
    expect(screen.getAllByText(/What is Zero Trust\?/i).length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: /Import 2 Questions/i }));
    expect(await screen.findByDisplayValue('What is Zero Trust?')).toBeInTheDocument();

    // Open interactive Learner Preview
    fireEvent.click(screen.getByRole('button', { name: /Student Preview/i }));
    expect(await screen.findByText(/Question 1 of 2/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(await screen.findByText(/Question 2 of 2/i)).toBeInTheDocument();
  });

  it('allows instructors to create & publish a standalone quiz with custom exam certificate in TeacherCourseStudio', async () => {
    vi.mocked(api.getAssessmentsByCourse).mockResolvedValue({ assessments: [] });
    vi.mocked(api.getAssessmentByCourse).mockResolvedValue({ assessment: null });
    vi.mocked(api.createAssessment).mockResolvedValue({
      assessment: { id: 'assess-new-1' } as any,
      message: 'Assessment created successfully.',
    });

    wrap(<TeacherCourseStudio />, '/teacher-studio');

    const examsTab = await screen.findByRole('button', { name: /Exams, Quizzes & Certificates/i });
    fireEvent.click(examsTab);

    expect(await screen.findByText(/Manage Exams, Quizzes & Exam Certificates/i)).toBeInTheDocument();

    const titleInput = screen.getByPlaceholderText(/Official Examination/i);
    fireEvent.change(titleInput, { target: { value: 'Mid-Course Consensus Quiz' } });

    const certInput = screen.getByPlaceholderText(/Certificate of Mastery/i);
    fireEvent.change(certInput, { target: { value: 'Consensus Protocols Exam Certificate' } });

    const addMcqButtons = screen.getAllByRole('button', { name: /Add MCQ/i });
    fireEvent.click(addMcqButtons[0]);

    const promptInput = screen.getByPlaceholderText(/Type the exact question prompt here/i);
    fireEvent.change(promptInput, { target: { value: 'What is Raft quorum size for 5 nodes?' } });

    const optInputs = screen.getAllByPlaceholderText(/Option [A-D] description/i);
    fireEvent.change(optInputs[0], { target: { value: '3 nodes' } });
    fireEvent.change(optInputs[1], { target: { value: '2 nodes' } });

    fireEvent.click(screen.getByRole('button', { name: /Publish Exam \/ Quiz to Course/i }));

    await waitFor(() => {
      expect(api.createAssessment).toHaveBeenCalledWith(
        expect.objectContaining({
          courseId: 'course-101',
          title: 'Mid-Course Consensus Quiz',
          issueCertificate: true,
          certificateTitle: 'Consensus Protocols Exam Certificate',
        })
      );
    });
  });

  it('guides learners through Next/Previous, Flag for Review, Essay input, Pre-Submit Review & Edit, and Certificate issue', async () => {
    vi.mocked(api.getAssessment).mockResolvedValue({
      assessment: {
        id: 'assess-smart-1',
        courseId: 'course-101',
        title: 'Smart Architecture Final Exam',
        type: 'FINAL_EXAM',
        instructions: 'Answer all questions cleanly.',
        durationMinutes: 45,
        passingScorePct: 70,
        issueCertificate: true,
        certificateTitle: 'Cloud Architect Distinction',
        questions: [
          {
            id: 'q1',
            type: 'MCQ',
            prompt: 'Which layer routes packets?',
            options: ['Network Layer', 'Presentation Layer'],
            correctAnswerIndex: 0,
            points: 40,
          },
          {
            id: 'q2',
            type: 'TRUE_FALSE',
            prompt: 'DNS typically uses port 53.',
            options: ['True', 'False'],
            correctAnswerIndex: 0,
            points: 30,
          },
          {
            id: 'q3',
            type: 'ESSAY',
            prompt: 'Summarize idempotency in REST APIs.',
            options: [],
            correctAnswerIndex: 0,
            points: 30,
          },
        ],
      } as any,
    });

    vi.mocked(api.submitAssessment).mockResolvedValue({
      passed: true,
      percentageScore: 100,
      submission: { scorePct: 100 } as any,
      certificate: {
        id: 'cert-1',
        certificateNumber: 'CERT-SMART-999',
        learnerName: 'Sara Tesfaye',
        courseTitle: 'Distributed Systems Engineering',
        achievementTitle: 'Cloud Architect Distinction',
        institutionName: 'EduSphere Academy',
      } as any,
    });

    wrap(
      <Routes>
        <Route path="/exams/:assessmentId" element={<AssessmentExamPlayer />} />
      </Routes>,
      '/exams/assess-smart-1'
    );

    // Q1 loads
    expect(await screen.findByText(/Which layer routes packets\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Network Layer'));

    // Move Next -> Q2
    fireEvent.click(screen.getByRole('button', { name: /Next Question/i }));
    expect(await screen.findByText(/DNS typically uses port 53\./i)).toBeInTheDocument();

    // Test Previous back to Q1 and verify selected answer preserved
    fireEvent.click(screen.getByRole('button', { name: /Previous/i }));
    expect(await screen.findByText(/Which layer routes packets\?/i)).toBeInTheDocument();

    // Forward to Q2 and Flag for Review without answering yet
    fireEvent.click(screen.getByRole('button', { name: /Next Question/i }));
    fireEvent.click(screen.getByRole('button', { name: /Flag for Review/i }));
    expect(screen.getByRole('button', { name: /Flagged for Review/i })).toBeInTheDocument();

    // Next -> Q3 Essay
    fireEvent.click(screen.getByRole('button', { name: /Next Question/i }));
    const essayBox = await screen.findByPlaceholderText(/Write your detailed response here/i);
    fireEvent.change(essayBox, { target: { value: 'Repeated PUT requests yield the same state.' } });

    // Enter Pre-Submission Review Screen
    fireEvent.click(screen.getByRole('button', { name: /Review Before Submit/i }));
    expect(await screen.findByText(/Review Your Answers Before Submitting/i)).toBeInTheDocument();
    expect(screen.getByText(/You currently have/i)).toBeInTheDocument();

    // Edit Answer on Q2 from the review table
    const editButtons = screen.getAllByRole('button', { name: /Edit Answer/i });
    fireEvent.click(editButtons[1]);
    expect(await screen.findByText(/DNS typically uses port 53\./i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('True'));

    // Return to Review and finalize via confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: /Review Answers/i }));
    expect(await screen.findByRole('button', { name: /Confirm & Submit Final Exam/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Submit Final Exam/i }));
    expect(await screen.findByText(/Submit Final Examination\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Submit Exam Now/i }));

    await waitFor(() => {
      expect(api.submitAssessment).toHaveBeenCalledWith(
        'assess-smart-1',
        expect.objectContaining({
          answers: [
            { questionId: 'q1', selectedOption: 0 },
            { questionId: 'q2', selectedOption: 0 },
            { questionId: 'q3', textAnswer: 'Repeated PUT requests yield the same state.' },
          ],
        })
      );
    });

    expect(await screen.findByText(/Score: 100%/i)).toBeInTheDocument();
    expect(screen.getByText(/Cloud Architect Distinction/i)).toBeInTheDocument();
    expect(screen.getByText(/CERT-SMART-999/i)).toBeInTheDocument();
  });
});
