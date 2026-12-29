import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppProvider } from './context/AppContext';
import { SocketProvider } from './context/SocketContext';
import { Header } from './components/Header';
import { ExamQuestionBuilder } from './components/exam/ExamQuestionBuilder';
import { AiTutorPanel } from './components/ai/AiTutorPanel';
import { api } from './api';

vi.mock('./api', () => ({
  getSocketBaseUrl: () => 'http://localhost:5000',
  getApiBaseUrl: () => '/api',
  api: {
    getMe: vi.fn(),
    getCertificates: vi.fn(),
    downloadCertificatePdf: vi.fn(),
    getNotifications: vi.fn(),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
    askAiTutor: vi.fn(),
    generateAiQuiz: vi.fn(),
  },
}));

describe('Marketplace Notification Badge, AI Tutor & AI Quiz Generator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'user-learner-1',
        email: 'learner@edusphere.io',
        fullName: 'Dr. Dawit Tesfaye',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        institutionId: null,
        security: { isEmailVerified: true, twoFactorEnabled: false },
        createdAt: new Date().toISOString(),
      } as any,
    });
    vi.mocked(api.getNotifications).mockResolvedValue({
      unreadCount: 1,
      notifications: [
        {
          id: 'notif-1',
          userId: 'user-learner-1',
          type: 'CERTIFICATE_ISSUED',
          title: 'Certificate Issued',
          message: 'EDU-2026-EDU-1001 PDF ready for download.',
          read: false,
          createdAt: new Date().toISOString(),
        },
      ],
    });
  });

  it('renders unified EduSphere branding and notification badge in Header', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppProvider>
          <SocketProvider>
            <Header />
          </SocketProvider>
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Learn. Teach. Grow.')).toBeInTheDocument();
    expect(await screen.findByTestId('notification-badge')).toHaveTextContent('1');
  });

  it('submits learner question to Gemini AI Tutor and inserts AI-generated quiz questions into builder', async () => {
    vi.mocked(api.askAiTutor).mockResolvedValue({
      reply: 'Consensus ensures all non-faulty nodes agree on the same state.',
      model: 'gemini-2.5-flash',
    });

    render(
      <AiTutorPanel
        courseId="course-dist"
        courseTitle="Distributed Systems"
        lessonTitle="Raft Consensus"
      />
    );

    const tutorInput = screen.getByPlaceholderText(/Ask AI tutor about this topic/i);
    fireEvent.change(tutorInput, { target: { value: 'Why do we need leader election?' } });
    fireEvent.submit(tutorInput.closest('form')!);

    expect(await screen.findByText(/Consensus ensures all non-faulty nodes agree/)).toBeInTheDocument();

    vi.mocked(api.generateAiQuiz).mockResolvedValue({
      model: 'gemini-2.5-flash',
      questions: [
        {
          type: 'MCQ',
          prompt: 'Which protocol guarantees leader safety in Raft?',
          options: ['Log Matching', 'DNS', 'SMTP', 'ARP'],
          correctAnswerIndex: 0,
          points: 5,
        },
      ],
    });

    const onSetQuestions = vi.fn();
    render(
      <ExamQuestionBuilder
        examTitle="Midterm"
        setExamTitle={vi.fn()}
        examType="MIDTERM"
        setExamType={vi.fn()}
        examInstructions=""
        setExamInstructions={vi.fn()}
        examDuration={60}
        setExamDuration={vi.fn()}
        passingGrade={75}
        setPassingGrade={vi.fn()}
        issueCertificate={true}
        setIssueCertificate={vi.fn()}
        certificateTitle=""
        setCertificateTitle={vi.fn()}
        antiCheatingEnabled={true}
        setAntiCheatingEnabled={vi.fn()}
        questions={[]}
        setQuestions={onSetQuestions}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /AI Quiz Generator/i }));
    const topicInput = screen.getByPlaceholderText(/Distributed Consensus/i);
    fireEvent.change(topicInput, { target: { value: 'Raft Consensus Protocol' } });
    fireEvent.click(screen.getByRole('button', { name: /Generate Questions/i }));

    expect(await screen.findByText(/Which protocol guarantees leader safety in Raft\?/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Insert into Exam Builder/i }));
    expect(onSetQuestions).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          prompt: 'Which protocol guarantees leader safety in Raft?',
          points: 5,
        }),
      ])
    );
  });
});
