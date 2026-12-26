import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppProvider } from './context/AppContext';
import { SocketProvider } from './context/SocketContext';
import { Header } from './components/Header';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { LearnerDashboard } from './pages/LearnerDashboard';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { api } from './api';

vi.mock('./api', () => ({
  getSocketBaseUrl: () => 'http://localhost:5000',
  getApiBaseUrl: () => '/api',
  getActiveTenantSlug: () => null,
  api: {
    getMe: vi.fn(),
    resolveTenantPortal: vi.fn(),
    getNotifications: vi.fn().mockResolvedValue({ unreadCount: 0, notifications: [] }),
    submitSupportTicket: vi.fn(),
    getMyCourses: vi.fn(),
    getLiveSessions: vi.fn(),
    getCertificates: vi.fn(),
    getCourses: vi.fn(),
    downloadCertificatePdf: vi.fn(),
    getCourse: vi.fn(),
    getCourseReviews: vi.fn(),
    getAssessmentsByCourse: vi.fn(),
    getChaptersQuizProgress: vi.fn(),
  },
}));

describe('About, Contact, Navbar Typography & Agreed Certificate Workflow', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    vi.mocked(api.resolveTenantPortal).mockResolvedValue({ tenant: null, resolvedBy: 'none' });
  });

  it('Header renders About and Contact with 600-weight navigation and excludes Get Certificate', async () => {
    vi.mocked(api.getMe).mockRejectedValue(new Error('Unauthenticated'));

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppProvider>
          <SocketProvider>
            <Header />
          </SocketProvider>
        </AppProvider>
      </MemoryRouter>
    );

    const aboutButtons = await screen.findAllByRole('button', { name: /^About$/i });
    const contactButtons = screen.getAllByRole('button', { name: /^Contact$/i });
    expect(aboutButtons.length).toBeGreaterThan(0);
    expect(contactButtons.length).toBeGreaterThan(0);
    expect(aboutButtons[0].className).toContain('font-semibold');
    expect(screen.queryByRole('button', { name: /Get Certificate/i })).not.toBeInTheDocument();
  });

  it('AboutPage presents EduSphere mission, vision, and institution-issued certification model', () => {
    vi.mocked(api.getMe).mockRejectedValue(new Error('Unauthenticated'));

    render(
      <MemoryRouter initialEntries={['/about']}>
        <AppProvider>
          <AboutPage />
        </AppProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /Trusted Digital Infrastructure for Accredited Education/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Our Mission/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Our Vision/i })).toBeInTheDocument();
    expect(screen.getByText(/Each educational institution is the official issuer of its certificates/i)).toBeInTheDocument();
  });

  it('ContactPage submits support ticket inquiry and shows returned reference code', async () => {
    vi.mocked(api.getMe).mockRejectedValue(new Error('Unauthenticated'));
    vi.mocked(api.submitSupportTicket).mockResolvedValue({
      message: 'Support request received. Academic help desk will follow up shortly.',
      ticket: { id: 'TIK-ABCD1234', category: 'ACADEMIC', subject: 'Transcript Check', status: 'OPEN', createdAt: new Date().toISOString() },
    });

    render(
      <MemoryRouter initialEntries={['/contact']}>
        <AppProvider>
          <ContactPage />
        </AppProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Dawit Lemma' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'dawit@aau.edu.et' } });
    fireEvent.change(screen.getByLabelText(/Subject/i), { target: { value: 'Transcript Check' } });
    fireEvent.change(screen.getByLabelText(/Message/i), { target: { value: 'Please confirm exam availability.' } });
    fireEvent.click(screen.getByRole('button', { name: /Send Inquiry/i }));

    await waitFor(() => {
      expect(api.submitSupportTicket).toHaveBeenCalledWith({
        fullName: 'Dawit Lemma',
        email: 'dawit@aau.edu.et',
        category: 'GENERAL',
        subject: 'Transcript Check',
        message: 'Please confirm exam availability.',
      });
    });

    expect(await screen.findByText(/Ticket Reference: TIK-ABCD1234/i)).toBeInTheDocument();
  });

  it('LearnerDashboard displays My Certificates with direct PDF download and no manual code-entry prompt', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'stu-cert-1',
        fullName: 'Selamawit Tadesse',
        activeRole: 'STUDENT',
        authorizedRoles: ['STUDENT'],
      } as any,
    });
    vi.mocked(api.getMyCourses).mockResolvedValue({ enrollments: [] });
    vi.mocked(api.getLiveSessions).mockResolvedValue({ sessions: [] });
    vi.mocked(api.getCourses).mockResolvedValue({ courses: [] });
    vi.mocked(api.getCertificates).mockResolvedValue({
      certificates: [
        {
          id: 'cert-99',
          certificateNumber: 'EDU-2026-AAU-9901',
          verificationHash: 'hash9901',
          learnerId: 'stu-cert-1',
          learnerName: 'Selamawit Tadesse',
          courseId: 'course-cloud',
          courseTitle: 'Cloud Infrastructure Engineering',
          institutionName: 'Addis Ababa University',
          issueDate: '2026-12-20T00:00:00.000Z',
          gradePercentage: 92,
          qrCodeData: 'https://aau.edusphere.io/verify/EDU-2026-AAU-9901',
          status: 'VALID',
        },
      ],
    });
    vi.mocked(api.downloadCertificatePdf).mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:cert');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <AppProvider>
            <LearnerDashboard />
          </AppProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByRole('heading', { name: /My Certificates/i })).toBeInTheDocument();
    expect(screen.getByText('Cloud Infrastructure Engineering')).toBeInTheDocument();
    expect(screen.getByText('Addis Ababa University')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Get & Verify Certificate/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Download PDF/i }));
    await waitFor(() => {
      expect(api.downloadCertificatePdf).toHaveBeenCalledWith('EDU-2026-AAU-9901');
    });

    createUrlSpy.mockRestore();
    revokeSpy.mockRestore();
  });

  it('CourseDetailPage locks final certificate examination until required coursework and quizzes are satisfied', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'stu-elig-1',
        fullName: 'Kebede Abebe',
        activeRole: 'STUDENT',
        authorizedRoles: ['STUDENT'],
      } as any,
    });
    vi.mocked(api.getCourse).mockResolvedValue({
      course: {
        id: 'course-elig-1',
        title: 'Applied Software Security',
        tagline: 'Secure coding and threat modeling',
        category: 'Computer Science',
        level: 'ADVANCED',
        price: 0,
        rating: 0,
        ratingCount: 0,
        enrolledCount: 15,
        durationHours: 10,
        thumbnailUrl: 'https://img.example/sec.png',
        instructorName: 'Prof. Solomon',
        institutionName: 'Tech University',
        modules: [
          {
            id: 'mod-1',
            title: 'Threat Modeling',
            order: 1,
            lessons: [{ id: 'les-1', title: 'STRIDE Overview', order: 1, contentType: 'VIDEO', durationMinutes: 20 }],
          },
        ],
      } as any,
    });
    vi.mocked(api.getMyCourses).mockResolvedValue({
      enrollments: [{ id: 'enr-1', courseId: 'course-elig-1', status: 'ACTIVE', completedLessonIds: [] }] as any,
    });
    vi.mocked(api.getCourseReviews).mockResolvedValue({ reviews: [] });
    vi.mocked(api.getAssessmentsByCourse).mockResolvedValue({
      assessments: [
        {
          id: 'final-exam-1',
          title: 'Final Certification Exam',
          type: 'FINAL_EXAM',
          durationMinutes: 60,
          passingScorePct: 75,
          issueCertificate: true,
        } as any,
      ],
    });
    vi.mocked(api.getChaptersQuizProgress).mockResolvedValue({ chapters: [] });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/courses/course-elig-1']}>
          <AppProvider>
            <Routes>
              <Route path="/courses/:courseId" element={<CourseDetailPage />} />
            </Routes>
          </AppProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const lockedBtn = await screen.findByRole('button', { name: /Complete Coursework to Unlock Final Exam/i });
    expect(lockedBtn).toBeDisabled();
    expect(screen.getByText(/Complete 1 remaining required lesson to unlock the final examination/i)).toBeInTheDocument();
  });
});
