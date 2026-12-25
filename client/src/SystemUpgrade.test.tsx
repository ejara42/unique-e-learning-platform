import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppProvider } from './context/AppContext';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { LessonPlayerPage } from './pages/LessonPlayerPage';
import { TenantCustomizationPanel } from './components/admin/TenantCustomizationPanel';
import { AiTutorPanel } from './components/ai/AiTutorPanel';
import { LiveClassroomPage } from './pages/LiveClassroomPage';
import { CertificateVerifyPage } from './pages/CertificateVerifyPage';
import { Footer } from './components/Footer';
import { ThemeToggle, AuroraBackground, ScrollReveal } from './components/ui';
import { useNotifications } from './hooks/useData';
import { api, setSessionToken, clearSessionToken } from './api';

describe('System-Wide Reliability & UX Upgrade Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearSessionToken();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('CourseDetailPage hides Enroll check for CANCELLED enrollments, removes fake static review, and shows dynamic assessment title', async () => {
    vi.spyOn(api, 'getMe').mockResolvedValue({
      user: {
        id: 'stu-1',
        fullName: 'Marta Bekele',
        email: 'marta@uni.edu',
        activeRole: 'STUDENT',
        authorizedRoles: ['STUDENT'],
      } as any,
    });
    vi.spyOn(api, 'resolveTenantPortal').mockResolvedValue({ tenant: null, resolvedBy: 'none' });
    vi.spyOn(api, 'getCourse').mockResolvedValue({
      course: {
        id: 'course-sys-1',
        title: 'Systems Architecture 401',
        tagline: 'Distributed kernels and storage',
        category: 'Computer Science',
        level: 'ADVANCED',
        price: 0,
        rating: 4.9,
        ratingCount: 0,
        enrolledCount: 42,
        thumbnailUrl: 'https://cdn.edusphere.io/sys.png',
        instructorName: 'Prof. Solomon',
        institutionName: 'Tech University',
        modules: [],
      } as any,
    });
    vi.spyOn(api, 'getMyCourses').mockResolvedValue({
      enrollments: [{ id: 'e-1', courseId: 'course-sys-1', status: 'CANCELLED' }] as any,
    });
    vi.spyOn(api, 'getCourseReviews').mockResolvedValue({ reviews: [] });
    vi.spyOn(api, 'getAssessmentsByCourse').mockResolvedValue({
      assessments: [
        {
          id: 'assess-arch-1',
          title: 'Architecture Synthesis Final',
          type: 'FINAL_EXAM',
          durationMinutes: 90,
          passingScorePct: 75,
        } as any,
      ],
    });

    render(
      <MemoryRouter initialEntries={['/courses/course-sys-1']}>
        <AppProvider>
          <Routes>
            <Route path="/courses/:courseId" element={<CourseDetailPage />} />
          </Routes>
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Systems Architecture 401')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enroll Now/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Architecture Synthesis Final/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reviews/i }));
    expect(await screen.findByText('No learner reviews published yet')).toBeInTheDocument();
    expect(screen.queryByText('Verified Scholar Evaluation')).not.toBeInTheDocument();
  });

  it('LessonPlayerPage hydrates enrollment completedLessonIds and renders authentic document body + resources tab', async () => {
    vi.spyOn(api, 'getMe').mockResolvedValue({
      user: {
        id: 'stu-2',
        fullName: 'Kidist Alemu',
        email: 'kidist@uni.edu',
        activeRole: 'STUDENT',
        authorizedRoles: ['STUDENT'],
      } as any,
    });
    vi.spyOn(api, 'resolveTenantPortal').mockResolvedValue({ tenant: null, resolvedBy: 'none' });
    vi.spyOn(api, 'getCourseProtectedLearn').mockResolvedValue({
      course: {
        id: 'course-doc-1',
        title: 'Constitutional Law & Ethics',
        tagline: 'Statutory interpretation',
        instructorName: 'Dr. Helena',
        institutionName: 'Law Faculty',
        thumbnailUrl: 'https://cdn.edusphere.io/law.png',
        modules: [
          {
            id: 'mod-doc-1',
            title: 'Foundations',
            description: 'Historical charter principles.',
            order: 1,
            lessons: [
              {
                id: 'les-doc-1',
                title: 'Separation of Powers Brief',
                order: 1,
                contentType: 'DOCUMENT',
                durationMinutes: 25,
                body: 'Article 1 establishes legislative authority with bicameral oversight.',
                contentUrl: 'https://cdn.edusphere.io/charter-brief.pdf',
              },
            ],
          },
        ],
      } as any,
      enrollment: {
        id: 'enr-doc-1',
        courseId: 'course-doc-1',
        learnerId: 'stu-2',
        status: 'ACTIVE',
        completedLessonIds: ['les-doc-1'],
        progressPercentage: 100,
      } as any,
    });
    vi.spyOn(api, 'getChaptersQuizProgress').mockResolvedValue({ chapters: [] });
    const updateProgressSpy = vi.spyOn(api, 'updateProgress').mockResolvedValue({ enrollment: {} as any });

    sessionStorage.setItem('edusphere_active_course_id', 'course-doc-1');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <MemoryRouter initialEntries={['/lessons/les-doc-1']}>
        <AppProvider>
          <QueryClientProvider client={qc}>
            <LessonPlayerPage />
          </QueryClientProvider>
        </AppProvider>
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/Article 1 establishes legislative authority with bicameral oversight\./i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Attached Reading Material/i })).toHaveAttribute(
      'href',
      'https://cdn.edusphere.io/charter-brief.pdf'
    );
    expect(updateProgressSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Resources/i }));
    expect(await screen.findByText('Primary Lesson Attachment')).toBeInTheDocument();
  });

  it('TenantCustomizationPanel uploads official logo via managed storage and updates live brand preview', async () => {
    vi.spyOn(api, 'getMe').mockRejectedValue(new Error('No session'));
    vi.spyOn(api, 'resolveTenantPortal').mockResolvedValue({
      resolvedBy: 'slug',
      tenant: {
        id: 'tenant-hawassa',
        name: 'Hawassa University',
        slug: 'hawassa',
        domains: ['hawassa.edusphere.io'],
        type: 'UNIVERSITY',
        status: 'VERIFIED',
        contactEmail: 'admin@hu.edu.et',
        verificationDocuments: [],
        branding: {
          primaryColor: '#0F766E',
          secondaryColor: '#134E4A',
          portalTagline: 'Ever to Excel',
        },
        settings: {
          allowIndependentEnrollment: true,
          requireEnrollmentApproval: false,
          maxStorageQuotaGb: 250,
          enabledFeatures: ['AI_TUTOR'],
        },
        createdAt: new Date().toISOString(),
      },
    });
    const uploadSpy = vi.spyOn(api, 'uploadFile').mockResolvedValue({
      assetId: 'asset-logo-1',
      fileUrl: 'https://cdn.edusphere.io/assets/hawassa-logo.png',
    });

    render(
      <MemoryRouter>
        <AppProvider>
          <TenantCustomizationPanel tenantId="tenant-hawassa" />
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Live Portal Preview')).toBeInTheDocument();

    const fileInput = screen.getByLabelText(/Upload Logo Image/i);
    const mockFile = new File(['png-bytes'], 'hawassa-logo.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(mockFile, 'IMAGE', true);
    });
    expect(await screen.findByAltText('Portal logo preview')).toHaveAttribute(
      'src',
      'https://cdn.edusphere.io/assets/hawassa-logo.png'
    );
  });

  it('AiTutorPanel offers retry on error, resets conversation, and sends Bearer token on parseExamImportFile', async () => {
    const askSpy = vi
      .spyOn(api, 'askAiTutor')
      .mockRejectedValueOnce(new Error('Rate limit reached'))
      .mockResolvedValueOnce({ reply: 'Byzantine fault tolerance tolerates f faulty nodes in 3f+1.', model: 'gemini-2.5-flash' });

    render(
      <AiTutorPanel
        courseId="course-dist"
        courseTitle="Distributed Consensus"
        lessonTitle="PBFT"
        variant="light"
      />
    );

    const input = screen.getByPlaceholderText(/Ask AI tutor about this topic/i);
    fireEvent.change(input, { target: { value: 'Explain 3f+1 bound' } });
    fireEvent.submit(input.closest('form')!);

    expect(await screen.findByText('Rate limit reached')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    expect(await screen.findByText(/Byzantine fault tolerance tolerates f faulty nodes/)).toBeInTheDocument();
    expect(askSpy).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: /Reset tutor conversation/i }));
    expect(screen.queryByText(/Byzantine fault tolerance tolerates f faulty nodes/)).not.toBeInTheDocument();

    // Verify parseExamImportFile attaches Authorization Bearer token when session token exists
    setSessionToken('jwt-test-bearer-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        format: 'csv',
        fileName: 'exam.csv',
        fileSize: 64,
        totalRowsScanned: 1,
        questions: [],
        issues: [],
        duplicateCount: 0,
      }),
    } as any);

    const csvFile = new File(['prompt,type\nQ1,MCQ'], 'exam.csv', { type: 'text/csv' });
    await api.parseExamImportFile(csvFile, 'course-dist');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/assessments/import/parse',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-test-bearer-token',
        }),
      })
    );
  });

  it('LessonPlayerPage normalizes nested chapter quiz objects and waits for explicit Mark Complete on VIDEO lessons', async () => {
    vi.spyOn(api, 'getMe').mockResolvedValue({
      user: {
        id: 'stu-vid-1',
        fullName: 'Samuel Tadesse',
        email: 'samuel@uni.edu',
        activeRole: 'STUDENT',
        authorizedRoles: ['STUDENT'],
      } as any,
    });
    vi.spyOn(api, 'resolveTenantPortal').mockResolvedValue({ tenant: null, resolvedBy: 'none' });
    vi.spyOn(api, 'getCourseProtectedLearn').mockResolvedValue({
      course: {
        id: 'course-vid-1',
        title: 'Operating Systems Kernel Lab',
        tagline: 'Scheduling and virtual memory',
        instructorName: 'Dr. Bereket',
        institutionName: 'Tech Institute',
        modules: [
          {
            id: 'mod-v1',
            title: 'Process Scheduling',
            order: 1,
            lessons: [
              {
                id: 'les-vid-1',
                title: 'Preemptive Multitasking Lecture',
                order: 1,
                contentType: 'VIDEO',
                durationMinutes: 18,
              },
            ],
          },
        ],
      } as any,
      enrollment: {
        id: 'enr-vid-1',
        courseId: 'course-vid-1',
        learnerId: 'stu-vid-1',
        status: 'ACTIVE',
        completedLessonIds: [],
        progressPercentage: 0,
      } as any,
    });
    vi.spyOn(api, 'getChaptersQuizProgress').mockResolvedValue({
      chapters: [
        {
          moduleId: 'mod-v1',
          locked: false,
          quiz: {
            id: 'quiz-nested-v1',
            title: 'Scheduling Mastery Quiz',
            quizMode: 'MANDATORY',
            passed: false,
          },
        },
      ],
    } as any);
    const updateProgressSpy = vi.spyOn(api, 'updateProgress').mockResolvedValue({ enrollment: {} as any });

    sessionStorage.setItem('edusphere_active_course_id', 'course-vid-1');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <MemoryRouter initialEntries={['/lessons/les-vid-1']}>
        <AppProvider>
          <QueryClientProvider client={qc}>
            <LessonPlayerPage />
          </QueryClientProvider>
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Scheduling Mastery Quiz/i)).toBeInTheDocument();
    expect(updateProgressSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Mark Complete$/i }));
    await waitFor(() => {
      expect(updateProgressSpy).toHaveBeenCalledWith('course-vid-1', 'les-vid-1');
    });
  });

  it('useNotifications queries api.getNotifications and LiveClassroomPage renders room controls cleanly', async () => {
    vi.spyOn(api, 'getMe').mockRejectedValue(new Error('No session'));
    vi.spyOn(api, 'resolveTenantPortal').mockResolvedValue({ tenant: null, resolvedBy: 'none' });
    const notifSpy = vi.spyOn(api, 'getNotifications').mockResolvedValue({
      notifications: [
        {
          id: 'notif-1',
          userId: 'stu-1',
          type: 'ASSESSMENT_GRADED',
          title: 'Midterm Graded',
          message: 'Your grade has been published.',
          read: false,
          createdAt: new Date().toISOString(),
        },
      ],
    } as any);
    const myCoursesSpy = vi.spyOn(api, 'getMyCourses').mockResolvedValue({ enrollments: [] });
    vi.spyOn(api, 'getLiveSessions').mockResolvedValue({ sessions: [] });

    const NotificationProbe: React.FC = () => {
      const { data = [] } = useNotifications();
      return (
        <div>
          {(data as any[]).map((n) => (
            <span key={n.id}>{n.title}</span>
          ))}
        </div>
      );
    };

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <AppProvider>
          <QueryClientProvider client={qc}>
            <NotificationProbe />
            <LiveClassroomPage />
          </QueryClientProvider>
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Midterm Graded')).toBeInTheDocument();
    expect(notifSpy).toHaveBeenCalledTimes(1);
    expect(myCoursesSpy).not.toHaveBeenCalled();
  });

  it('AppProvider restores guest session via non-failing api.getSession without calling 401 getMe', async () => {
    const getSessionSpy = vi.spyOn(api, 'getSession').mockResolvedValue({ authenticated: false, user: null });
    const getMeCalls: number[] = [];
    const origGetMe = api.getMe.bind(api);
    (api as any).getMe = async () => {
      getMeCalls.push(1);
      return origGetMe();
    };
    const origResolve = api.resolveTenantPortal.bind(api);
    const resolveCalls: number[] = [];
    (api as any).resolveTenantPortal = async (params: any) => {
      resolveCalls.push(1);
      return origResolve(params);
    };

    try {
      render(
        <MemoryRouter>
          <AppProvider>
            <div>Guest Shell</div>
          </AppProvider>
        </MemoryRouter>
      );

      expect(await screen.findByText('Guest Shell')).toBeInTheDocument();
      await waitFor(() => {
        expect(getSessionSpy).toHaveBeenCalledTimes(1);
      });
      expect(getMeCalls.length).toBe(0);
      expect(resolveCalls.length).toBe(0);
    } finally {
      (api as any).getMe = origGetMe;
      (api as any).resolveTenantPortal = origResolve;
    }
  });

  it('CertificateVerifyPage applies institutional signatory, seal image, and portal tagline from verify response', async () => {
    vi.spyOn(api, 'getSession').mockResolvedValue({ authenticated: false, user: null });
    vi.spyOn(api, 'resolveTenantPortal').mockResolvedValue({ tenant: null, resolvedBy: 'none' });
    vi.spyOn(api, 'verifyCertificate').mockResolvedValue({
      valid: true,
      certificate: {
        id: 'cert-brand-1',
        certificateNumber: 'EDU-2026-AAU-9999',
        verificationHash: 'abc123def456',
        tenantId: 'tenant-aau',
        learnerId: 'stu-aau-1',
        learnerName: 'Selamawit Bekele',
        courseId: 'c-aau-1',
        courseTitle: 'Structural Engineering II',
        institutionName: 'Addis Ababa University',
        issueDate: '2026-12-01T00:00:00.000Z',
        gradePercentage: 96,
        qrCodeData: 'https://aau.edusphere.io/verify/EDU-2026-AAU-9999',
        status: 'VALID',
        type: 'ACHIEVEMENT',
      },
      branding: {
        primaryColor: '#0F766E',
        secondaryColor: '#134E4A',
        portalTagline: 'Seek Wisdom, Elevate Your Intellect',
        signatoryName: 'Prof. Solomon Tadesse',
        signatoryTitle: 'University Registrar & Dean',
        logoUrl: 'https://cdn.edusphere.io/aau-logo.png',
        sealImageUrl: 'https://cdn.edusphere.io/aau-seal.png',
      },
      message: 'Verified credential',
    } as any);

    render(
      <MemoryRouter initialEntries={['/verify/EDU-2026-AAU-9999']}>
        <AppProvider>
          <Routes>
            <Route path="/verify/:code" element={<CertificateVerifyPage />} />
          </Routes>
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Prof. Solomon Tadesse')).toBeInTheDocument();
    expect(screen.getByText('University Registrar & Dean')).toBeInTheDocument();
    expect(screen.getByText('Seek Wisdom, Elevate Your Intellect')).toBeInTheDocument();
    expect(screen.getByAltText('Official institutional seal')).toHaveAttribute(
      'src',
      'https://cdn.edusphere.io/aau-seal.png'
    );
  });

  it('ThemeToggle switches between light and dark mode and persists preference across renders', async () => {
    vi.spyOn(api, 'getSession').mockResolvedValue({ authenticated: false, user: null });
    document.documentElement.classList.remove('dark');

    render(
      <MemoryRouter>
        <AppProvider>
          <ThemeToggle variant="segmented" />
        </AppProvider>
      </MemoryRouter>
    );

    const darkBtn = await screen.findByRole('button', { name: /Dark/i });
    fireEvent.click(darkBtn);

    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
    expect(localStorage.getItem('edusphere_theme')).toBe('dark');

    const lightBtn = screen.getByRole('button', { name: /Light/i });
    fireEvent.click(lightBtn);
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
    expect(localStorage.getItem('edusphere_theme')).toBe('light');
  });

  it('Footer renders navy animated gradient class and AuroraBackground + ScrollReveal render cleanly', async () => {
    vi.spyOn(api, 'getSession').mockResolvedValue({ authenticated: false, user: null });

    render(
      <MemoryRouter>
        <AppProvider>
          <AuroraBackground variant="hero" showGrid>
            <ScrollReveal>
              <div>Modern Academic Shell</div>
            </ScrollReveal>
          </AuroraBackground>
          <Footer />
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Modern Academic Shell')).toBeInTheDocument();
    const footerEl = screen.getByRole('contentinfo');
    expect(footerEl.className).toContain('footer-navy-animated');
  });
});
