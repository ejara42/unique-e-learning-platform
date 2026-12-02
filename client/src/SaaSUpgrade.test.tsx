import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppProvider } from './context/AppContext';
import { SocketProvider } from './context/SocketContext';
import { Header } from './components/Header';
import { CertificateVerifyPage } from './pages/CertificateVerifyPage';
import { TenantCustomizationPanel } from './components/admin/TenantCustomizationPanel';
import { ExamQuestionBuilder } from './components/exam/ExamQuestionBuilder';
import { AiTutorPanel } from './components/ai/AiTutorPanel';
import { api } from './api';

vi.mock('./api', () => ({
  getSocketBaseUrl: () => 'http://localhost:5000',
  getApiBaseUrl: () => '/api',
  getActiveTenantSlug: () => null,
  api: {
    getMe: vi.fn(),
    resolveTenantPortal: vi.fn(),
    updateTenantCustomization: vi.fn(),
    verifyCertificate: vi.fn(),
    getCertificates: vi.fn(),
    downloadCertificatePdf: vi.fn(),
    getNotifications: vi.fn(),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
    askAiTutor: vi.fn(),
    generateAiQuiz: vi.fn(),
  },
}));

describe('Enterprise SaaS Customization, QR/PDF Certificates, AI & Notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'user-admin-aau',
        email: 'admin@aau.edu.et',
        fullName: 'Dr. Dawit AAU',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTITUTION_ADMIN',
        institutionId: 'tenant-aau',
        security: { isEmailVerified: true, twoFactorEnabled: false },
        createdAt: new Date().toISOString(),
      } as any,
    });
    vi.mocked(api.resolveTenantPortal).mockResolvedValue({
      resolvedBy: 'slug',
      tenant: {
        id: 'tenant-aau',
        name: 'Addis Ababa University',
        slug: 'aau',
        domains: ['aau.edusphere.io'],
        type: 'UNIVERSITY',
        status: 'VERIFIED',
        contactEmail: 'admin@aau.edu.et',
        verificationDocuments: [],
        branding: {
          logoUrl: 'https://cdn.edusphere.io/aau.png',
          primaryColor: '#1E3A8A',
          secondaryColor: '#0F172A',
          portalTagline: 'Seek Wisdom, Elevate Your Intellect',
          signatoryName: 'Prof. Bekele Tadesse',
          signatoryTitle: 'University Registrar',
        },
        settings: {
          allowIndependentEnrollment: true,
          requireEnrollmentApproval: false,
          maxStorageQuotaGb: 500,
          enabledFeatures: ['AI_TUTOR', 'AI_QUIZ_GENERATOR', 'PDF_CERTIFICATES'],
          defaultPassingPct: 75,
          maxExamAttempts: 3,
          aiMonthlyTokenQuota: 250000,
        },
        createdAt: new Date().toISOString(),
      },
    });
    vi.mocked(api.getNotifications).mockResolvedValue({
      unreadCount: 1,
      notifications: [
        {
          id: 'notif-1',
          userId: 'user-admin-aau',
          type: 'CERTIFICATE_ISSUED',
          title: 'Verifiable Certificate Awarded',
          message: 'EDU-2026-AAU-1001 issued.',
          read: false,
          createdAt: new Date().toISOString(),
        },
      ],
    });
  });

  it('applies custom institution branding and renders notification badge in Header', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppProvider>
          <SocketProvider>
            <Header />
          </SocketProvider>
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Addis Ababa University')).toBeInTheDocument();
    expect(screen.getByText('Seek Wisdom, Elevate Your Intellect')).toBeInTheDocument();
    expect(document.documentElement.style.getPropertyValue('--tenant-primary')).toBe('#1E3A8A');
    expect(await screen.findByTestId('notification-badge')).toHaveTextContent('1');
  });

  it('resolves /verify/:code, displays SHA-256 verificationHash, offline QR DataURL, and triggers PDF download', async () => {
    vi.mocked(api.getCertificates).mockResolvedValue({ certificates: [] });
    vi.mocked(api.verifyCertificate).mockResolvedValue({
      valid: true,
      message: 'Verified credential',
      certificate: {
        id: 'cert-1',
        certificateNumber: 'EDU-2026-AAU-8842',
        verificationHash: 'abc123verifiedsha256hash7890',
        learnerId: 'stu-1',
        learnerName: 'Hanna Tesfaye',
        courseId: 'course-1',
        courseTitle: 'Distributed Cloud Engineering',
        institutionName: 'Addis Ababa University',
        issueDate: '2026-12-01T00:00:00.000Z',
        gradePercentage: 94,
        qrCodeData: 'https://aau.edusphere.io/verify/EDU-2026-AAU-8842',
        status: 'VALID',
      },
    });
    vi.mocked(api.downloadCertificatePdf).mockResolvedValue(new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }));
    const createObjUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    render(
      <MemoryRouter initialEntries={['/verify/EDU-2026-AAU-8842']}>
        <AppProvider>
          <Routes>
            <Route path="/verify/:code" element={<CertificateVerifyPage />} />
          </Routes>
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Hanna Tesfaye')).toBeInTheDocument();
    expect(screen.getByText(/abc123verifiedsha256hash7890/)).toBeInTheDocument();

    const qrImg = await screen.findByAltText('Scan to verify');
    expect(qrImg.getAttribute('src')).toMatch(/^data:image\/png;base64,/);

    fireEvent.click(screen.getByRole('button', { name: /Download PDF/i }));
    await waitFor(() => {
      expect(api.downloadCertificatePdf).toHaveBeenCalledWith('EDU-2026-AAU-8842');
    });

    createObjUrlSpy.mockRestore();
    revokeSpy.mockRestore();
  });

  it('saves updated institution customization settings from TenantCustomizationPanel', async () => {
    vi.mocked(api.updateTenantCustomization).mockResolvedValue({
      message: 'Saved',
      tenant: {
        id: 'tenant-aau',
        name: 'AAU Flagship Portal',
        slug: 'aau',
        domains: ['aau.edusphere.io'],
        type: 'UNIVERSITY',
        status: 'VERIFIED',
        contactEmail: 'admin@aau.edu.et',
        verificationDocuments: [],
        branding: {
          primaryColor: '#047857',
          secondaryColor: '#0F172A',
          portalTagline: 'Excellence in Research',
        },
        settings: {
          allowIndependentEnrollment: true,
          requireEnrollmentApproval: false,
          maxStorageQuotaGb: 500,
          enabledFeatures: ['AI_TUTOR', 'PDF_CERTIFICATES'],
        },
        createdAt: new Date().toISOString(),
      },
    });

    render(
      <MemoryRouter>
        <AppProvider>
          <TenantCustomizationPanel tenantId="tenant-aau" />
        </AppProvider>
      </MemoryRouter>
    );

    const taglineInput = await screen.findByPlaceholderText(/Seek Wisdom/i);
    fireEvent.change(taglineInput, { target: { value: 'Excellence in Research' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Portal Branding/i }));

    await waitFor(() => {
      expect(api.updateTenantCustomization).toHaveBeenCalledWith(
        'tenant-aau',
        expect.objectContaining({
          branding: expect.objectContaining({
            portalTagline: 'Excellence in Research',
          }),
        })
      );
    });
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
