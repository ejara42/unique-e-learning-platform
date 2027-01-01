import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ExamQuestionBuilder, EditableQuestion } from './components/exam/ExamQuestionBuilder';
import { ExamReviewPreviewModal } from './components/exam/ExamReviewPreviewModal';
import { AssessmentExamPlayer } from './pages/AssessmentExamPlayer';
import { LessonPlayerPage } from './pages/LessonPlayerPage';
import { TeacherCourseStudio } from './pages/TeacherCourseStudio';

vi.mock('framer-motion', () => ({
  motion: new Proxy(
    {},
    {
      get: (_, prop) => {
        return ({ children, ...props }: any) => {
          const Tag = String(prop) as any;
          return <Tag {...props}>{children}</Tag>;
        };
      },
    }
  ),
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

const mockState = vi.hoisted(() => ({
  currentUser: {
    id: 'user-student-1',
    fullName: 'Abebe Bikila',
    email: 'abebe@aau.edu.et',
    activeRole: 'STUDENT',
    institutionId: 'tenant-aau',
  },
  selectedAssessmentId: 'assess-seq-1',
  selectedCourseId: 'course-1',
  selectedLessonId: 'les-1',
  setCurrentPage: vi.fn(),
  setSelectedLessonId: vi.fn(),
  startExam: vi.fn(),
  openCourse: vi.fn(),
  setCurrentUser: vi.fn(),
}));

vi.mock('./context/AppContext', () => ({
  useApp: () => ({
    ...mockState,
    unreadCount: 0,
    notifications: [],
    logout: vi.fn(),
  }),
}));

const mockApi = vi.hoisted(() => ({
  getCourses: vi.fn(),
  getMyAuthoredCourses: vi.fn(),
  updateCourse: vi.fn(),
  deleteCourse: vi.fn(),
  getCourse: vi.fn(),
  getCourseProtectedLearn: vi.fn(),
  getChaptersQuizProgress: vi.fn(),
  updateProgress: vi.fn(),
  getAssessment: vi.fn(),
  startAssessmentAttempt: vi.fn(),
  saveAssessmentAttemptProgress: vi.fn(),
  submitAssessment: vi.fn(),
  recordTelemetry: vi.fn().mockResolvedValue({ ok: true }),
  getMe: vi.fn(),
  getAssessmentSubmissions: vi.fn().mockResolvedValue({ submissions: [] }),
  getAssessmentsByCourse: vi.fn().mockResolvedValue({ assessments: [] }),
}));

vi.mock('./api', () => ({ api: mockApi }));

vi.mock('./components/Sidebar', () => ({
  Sidebar: () => <aside data-testid="sidebar" />,
}));

vi.mock('./components/ai/AiTutorPanel', () => ({
  AiTutorPanel: () => <div data-testid="ai-tutor" />,
}));

describe('Features 2-8 UI & Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockState.currentUser.activeRole = 'STUDENT';
    mockApi.getMyAuthoredCourses.mockRejectedValue(new Error('fallback to getCourses'));
  });

  it('Feature 2 & 6: ExamQuestionBuilder sums total marks and supports Short Answer + Quiz Mode', () => {
    const questions: EditableQuestion[] = [
      { id: 'q1', type: 'MCQ', prompt: 'Q1', options: ['A', 'B'], correctAnswerIndex: 0, points: 5 },
      {
        id: 'q2',
        type: 'SHORT_ANSWER',
        prompt: 'Define ACID',
        options: [],
        correctAnswerIndex: 0,
        acceptableAnswers: ['atomicity'],
        points: 15,
      },
      { id: 'q3', type: 'ESSAY', prompt: 'Essay', options: [], correctAnswerIndex: 0, points: 30 },
    ];
    const setQuizMode = vi.fn();

    render(
      <ExamQuestionBuilder
        examTitle="Midterm"
        setExamTitle={vi.fn()}
        examType="QUIZ"
        setExamType={vi.fn()}
        quizMode="MANDATORY"
        setQuizMode={setQuizMode}
        maxAttempts={2}
        setMaxAttempts={vi.fn()}
        releaseResultsImmediately
        setReleaseResultsImmediately={vi.fn()}
        examInstructions="Follow rules"
        setExamInstructions={vi.fn()}
        examDuration={30}
        setExamDuration={vi.fn()}
        passingGrade={70}
        setPassingGrade={vi.fn()}
        issueCertificate={false}
        setIssueCertificate={vi.fn()}
        certificateTitle=""
        setCertificateTitle={vi.fn()}
        antiCheatingEnabled
        setAntiCheatingEnabled={vi.fn()}
        questions={questions}
        setQuestions={vi.fn()}
      />
    );

    expect(screen.getByText(/Total Exam Marks: 50/i)).toBeTruthy();
    expect(screen.getByDisplayValue('atomicity')).toBeTruthy();
    expect(screen.getByDisplayValue('Mandatory Gate (Unlocks Next Chapter)')).toBeTruthy();
  });

  it('Feature 3: ExamReviewPreviewModal displays marks, answer keys, history, and supports Reject with reason', async () => {
    const onReject = vi.fn().mockResolvedValue(undefined);
    const onApprove = vi.fn().mockResolvedValue(undefined);

    render(
      <ExamReviewPreviewModal
        isOpen
        onClose={vi.fn()}
        canApproveOrReject
        onApprove={onApprove}
        onReject={onReject}
        assessment={{
          id: 'exam-rev-1',
          courseId: 'course-1',
          title: 'Distributed Systems Final',
          type: 'FINAL_EXAM',
          status: 'PENDING_REVIEW',
          instructions: 'No external references.',
          durationMinutes: 60,
          passingScorePct: 75,
          totalMarks: 25,
          statusHistory: [
            { status: 'DRAFT', changedBy: 'inst-1', changedByName: 'Dr. Dawit', changedByRole: 'INSTRUCTOR', timestamp: new Date().toISOString() },
            { status: 'PENDING_REVIEW', changedBy: 'inst-1', changedByName: 'Dr. Dawit', changedByRole: 'INSTRUCTOR', timestamp: new Date().toISOString() },
          ],
          questions: [
            {
              id: 'q1',
              type: 'MCQ',
              prompt: 'Which protocol elects a leader?',
              options: ['Raft', 'HTTP'],
              correctAnswerIndex: 0,
              points: 25,
              explanation: 'Raft elects a single leader per term.',
            },
          ],
        }}
      />
    );

    expect(screen.getByText(/Total Exam Marks: 25/i)).toBeTruthy();
    expect(screen.getByText(/✓ Correct/i)).toBeTruthy();
    expect(screen.getByText(/Raft elects a single leader/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Reject$/i }));
    const reasonInput = screen.getByPlaceholderText(/Explain what questions, marks, or wording need revision/i);
    fireEvent.change(reasonInput, { target: { value: 'Add one more question.' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Rejection/i }));

    await waitFor(() => {
      expect(onReject).toHaveBeenCalledWith('exam-rev-1', 'Add one more question.');
    });
  });

  it('Feature 7: TeacherCourseStudio Step 2 allows adding Chapter Description & Learning Objectives with Preview', async () => {
    mockState.currentUser.activeRole = 'INSTRUCTOR';
    mockApi.getCourses.mockResolvedValueOnce({ courses: [] });

    render(<TeacherCourseStudio />);

    const titleInput = await screen.findByPlaceholderText(/e\.g\. Advanced Operating Systems and Kernel Internals/i);
    fireEvent.change(titleInput, { target: { value: 'Cloud Native Security' } });
    fireEvent.click(screen.getByRole('button', { name: /Next: Curriculum Structure/i }));

    const chDescInput = await screen.findByPlaceholderText(/Summarize what students will learn/i);
    fireEvent.change(chDescInput, { target: { value: 'Learn Zero-Trust IAM principles.' } });

    const objInput = screen.getByPlaceholderText(/Learning objective 1/i);
    fireEvent.change(objInput, { target: { value: 'Configure mTLS across microservices' } });

    fireEvent.click(screen.getByRole('button', { name: /Preview Chapter/i }));
    expect(screen.getAllByText(/Learn Zero-Trust IAM principles\./i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Student Chapter Preview:/i)).toBeTruthy();
    expect(screen.getByText(/Configure mTLS across microservices/i)).toBeTruthy();
  });

  it('Feature 5 & 7: LessonPlayerPage enforces 403 enrollment barrier and renders chapter objectives when enrolled', async () => {
    const qc1 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockApi.getCourseProtectedLearn.mockRejectedValueOnce(new Error('403: Active enrollment is required.'));

    const { unmount } = render(
      <QueryClientProvider client={qc1}>
        <LessonPlayerPage />
      </QueryClientProvider>
    );

    expect(await screen.findByText(/Course Access Restricted/i)).toBeTruthy();
    expect(screen.getByText(/Active enrollment is required/i)).toBeTruthy();
    unmount();

    const qc2 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockApi.getCourseProtectedLearn.mockResolvedValueOnce({
      course: {
        id: 'course-1',
        title: 'Security Course',
        instructorName: 'Prof. Alpha',
        thumbnailUrl: 'https://img.example/c.png',
        modules: [
          {
            id: 'mod-1',
            title: 'Zero Trust Basics',
            description: 'Understand continuous verification.',
            learningObjectives: ['Verify every token cryptographically'],
            estimatedMinutes: 40,
            order: 1,
            lessons: [{ id: 'les-1', title: 'Token Auth', order: 1, contentType: 'DOCUMENT', durationMinutes: 20 }],
          },
        ],
      },
    });
    mockApi.getChaptersQuizProgress.mockResolvedValueOnce({
      chapters: [{ moduleId: 'mod-1', locked: false, quizId: 'q-ch1', quizTitle: 'Ch1 Quiz', passed: false }],
    });
    mockApi.updateProgress.mockResolvedValueOnce({ ok: true });

    render(
      <QueryClientProvider client={qc2}>
        <LessonPlayerPage />
      </QueryClientProvider>
    );

    expect(await screen.findByText(/Understand continuous verification\./i)).toBeTruthy();
    expect(screen.getByText(/Verify every token cryptographically/i)).toBeTruthy();
    expect(screen.getByText(/~40 min/i)).toBeTruthy();
  });

  it('Feature 8: AssessmentExamPlayer renders sequential Q X of Y, supports SHORT_ANSWER, confirmation modal, and withheld results', async () => {
    mockApi.getAssessment.mockResolvedValueOnce({
      assessment: {
        id: 'assess-seq-1',
        courseId: 'course-1',
        title: 'Sequential Mastery Exam',
        type: 'FINAL_EXAM',
        durationMinutes: 45,
        passingScorePct: 70,
        releaseResultsImmediately: false,
        questions: [
          { id: 'q1', type: 'MCQ', prompt: 'Q1 prompt', options: ['Opt A', 'Opt B'], points: 10 },
          { id: 'q2', type: 'SHORT_ANSWER', prompt: 'Q2 short prompt', points: 15 },
        ],
      },
    });
    mockApi.startAssessmentAttempt.mockResolvedValueOnce({
      attempt: { id: 'att-seq-1', expiresAt: new Date(Date.now() + 2000_000).toISOString(), currentQuestionIndex: 0, answers: [], flaggedQuestionIds: [] },
    });
    mockApi.saveAssessmentAttemptProgress.mockResolvedValue({ attempt: {} });
    mockApi.submitAssessment.mockResolvedValueOnce({
      submission: { id: 'sub-1', scorePct: 100 },
      passed: true,
      resultsReleased: false,
    });

    render(
      <MemoryRouter>
        <AssessmentExamPlayer />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Question 1 of 2/i)).toBeTruthy();
    fireEvent.click(screen.getByText('Opt A'));
    fireEvent.click(screen.getByRole('button', { name: /Next Question/i }));

    expect(await screen.findByText(/Question 2 of 2/i)).toBeTruthy();
    const shortInput = screen.getByPlaceholderText(/Type your concise answer/i);
    fireEvent.change(shortInput, { target: { value: 'consensus' } });

    fireEvent.click(screen.getByRole('button', { name: /Review Before Submit/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Submit Final Exam/i }));

    expect(await screen.findByText(/Submit Final Examination\?/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Submit Exam Now/i }));

    expect(await screen.findByText(/Answers Locked & Submitted/i)).toBeTruthy();
    expect(mockApi.submitAssessment).toHaveBeenCalledWith(
      'assess-seq-1',
      expect.objectContaining({
        attemptId: 'att-seq-1',
        answers: expect.arrayContaining([
          { questionId: 'q1', selectedOption: 0 },
          { questionId: 'q2', textAnswer: 'consensus' },
        ]),
      })
    );
  });

  it('TeacherCourseStudio enables instructors to edit and delete courses before and after publish/review', async () => {
    mockState.currentUser.activeRole = 'INSTRUCTOR';
    const authoredCourses = [
      {
        id: 'course-pub-1',
        title: 'Published Distributed Systems',
        description: 'Original live syllabus',
        category: 'Computer Science',
        level: 'University Undergraduate',
        price: 0,
        isPublished: true,
        approvalStatus: 'APPROVED',
        modules: [
          {
            id: 'mod-1',
            title: 'Consensus',
            order: 1,
            lessons: [{ id: 'les-1', title: 'Raft Protocol', order: 1, contentType: 'VIDEO', durationMinutes: 20 }],
          },
        ],
      },
      {
        id: 'course-rev-2',
        title: 'Under Review Cybersecurity',
        description: 'Pending review syllabus',
        category: 'Cybersecurity',
        level: 'University Undergraduate',
        price: 0,
        isPublished: false,
        approvalStatus: 'UNDER_PRINCIPAL_REVIEW',
        modules: [
          {
            id: 'mod-2',
            title: 'Threat Modeling',
            order: 1,
            lessons: [{ id: 'les-2', title: 'STRIDE Intro', order: 1, contentType: 'DOCUMENT', durationMinutes: 15 }],
          },
        ],
      },
    ];

    mockApi.getMyAuthoredCourses.mockResolvedValue({ courses: authoredCourses });
    mockApi.updateCourse.mockResolvedValueOnce({
      course: { ...authoredCourses[0], title: 'Published Distributed Systems v2' },
    });
    mockApi.deleteCourse.mockResolvedValueOnce({ message: 'Deleted' });

    render(<TeacherCourseStudio />);

    const myCoursesTab = await screen.findByRole('button', { name: /My Authored Courses \(2\)/i });
    fireEvent.click(myCoursesTab);

    expect(await screen.findByText('Published Distributed Systems')).toBeInTheDocument();
    expect(screen.getByText('Under Review Cybersecurity')).toBeInTheDocument();

    // Edit published course
    const editButtons = screen.getAllByRole('button', { name: /Edit Course/i });
    fireEvent.click(editButtons[0]);

    const titleInput = await screen.findByDisplayValue('Published Distributed Systems');
    fireEvent.change(titleInput, { target: { value: 'Published Distributed Systems v2' } });
    fireEvent.click(screen.getByRole('button', { name: /Review & Publish/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Save Course Updates/i }));

    await waitFor(() => {
      expect(mockApi.updateCourse).toHaveBeenCalledWith(
        'course-pub-1',
        expect.objectContaining({
          title: 'Published Distributed Systems v2',
        })
      );
    });

    // Delete under-review course via confirmation modal
    fireEvent.click(await screen.findByRole('button', { name: /Delete Under Review Cybersecurity/i }));
    expect(await screen.findByRole('dialog', { name: /Confirm Course Deletion/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete Course/i }));

    await waitFor(() => {
      expect(mockApi.deleteCourse).toHaveBeenCalledWith('course-rev-2');
    });
  });
});
