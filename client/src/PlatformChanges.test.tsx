import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { App } from './App';
import { Header } from './components/Header';
import { LandingPage } from './pages/LandingPage';
import { LiveClassroomPage } from './pages/LiveClassroomPage';
import { InstitutionRegisterPage } from './pages/InstitutionRegisterPage';
import { TeacherCourseStudio } from './pages/TeacherCourseStudio';
import { PrincipalConsolePage } from './pages/PrincipalConsolePage';
import { AppProvider } from './context/AppContext';
import { api } from './api';

vi.mock('./api', () => ({
  api: {
    getMe: vi.fn(),
    getCourses: vi.fn(),
    getTenants: vi.fn(),
    registerTenant: vi.fn(),
    joinLiveSession: vi.fn(),
    getLiveSessions: vi.fn(),
    toggleRecording: vi.fn(),
    getPrincipalOverview: vi.fn(),
    getCurriculumReviewQueue: vi.fn(),
    getTeacherSupervision: vi.fn(),
    getAtRiskStudents: vi.fn(),
    getInterventions: vi.fn(),
    postPrincipalAnnouncement: vi.fn(),
    getAssessmentReviewQueue: vi.fn(),
    getAdmissions: vi.fn(),
    getAdminUsers: vi.fn(),
    getAdminEnrollments: vi.fn(),
    resolveTenantPortal: vi.fn(),
    updateTenantCustomization: vi.fn(),
  },
}));

describe('Platform Functional & Scope Verification Suite', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.mocked(api.getCourses).mockResolvedValue({ courses: [] });
    vi.mocked(api.getTenants).mockResolvedValue({ tenants: [] });
    vi.mocked(api.getLiveSessions).mockResolvedValue({ sessions: [] });
    vi.mocked(api.getAssessmentReviewQueue).mockResolvedValue({ assessments: [] });
    vi.mocked(api.getAdmissions).mockResolvedValue({ admissions: [] });
    vi.mocked(api.getAdminUsers).mockResolvedValue({ users: [] });
    vi.mocked(api.getAdminEnrollments).mockResolvedValue({ enrollments: [] });
    vi.mocked(api.resolveTenantPortal).mockResolvedValue({ tenant: null, resolvedBy: 'none' });
    vi.mocked(api.getMe).mockRejectedValue(new Error('Unauthenticated'));
  });

  const wrap = (ui: React.ReactElement, initialRoute = '/') =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppProvider>{ui}</AppProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

  it('LandingPage excludes primary school/parent references and keeps Secondary, University, TVET & Independent tiers functional', async () => {
    wrap(<LandingPage />, '/');

    expect(await screen.findByText('High Schools & Secondary')).toBeInTheDocument();
    expect(screen.getByText('Universities & Colleges')).toBeInTheDocument();
    expect(screen.getByText('TVET & Technical Institutes')).toBeInTheDocument();
    expect(screen.getByText('Independent Scholars')).toBeInTheDocument();

    expect(screen.queryByText(/Primary & High Schools/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/primary schools/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/parent progress tracking/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Grades 1-12/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('High Schools & Secondary'));
    expect(screen.getByText('Filtered View Active')).toBeInTheDocument();
    expect(screen.queryByText(/Multi-Tenant Sovereign Cloud/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Unified Learning Infrastructure for National Scale/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Explore Courses/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Get Started/i })).toBeInTheDocument();
    expect(screen.getByAltText(/Educator holding illuminated graduation cap over digital learning workspace/i)).toBeInTheDocument();
  });

  it('Header excludes font size, high contrast, and data saver toggles and resets normal root typography', () => {
    document.documentElement.style.fontSize = '22px';
    wrap(<Header />, '/');

    expect(screen.queryByLabelText(/Increase text size/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Decrease text size/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/High Contrast/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Data Saver/i)).not.toBeInTheDocument();
    expect(document.documentElement.style.fontSize).toBe('');
  });

  it('Removed /guardian route renders Not Found page', async () => {
    wrap(<App />, '/guardian');
    expect(await screen.findByText('Page not found')).toBeInTheDocument();
  }, 15000);

  it('Preserved /principal route remains protected and loads Academic Governance Console for admin', async () => {
    await import('./pages/PrincipalConsolePage');
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'admin-1',
        fullName: 'Dean Dawit',
        email: 'dean@uni.edu',
        activeRole: 'INSTITUTION_ADMIN',
        authorizedRoles: ['INSTITUTION_ADMIN'],
        institutionId: 'tenant-1',
      } as any,
    });
    vi.mocked(api.getPrincipalOverview).mockResolvedValue({
      overview: {
        totalTeachers: 4,
        totalStudents: 120,
        totalCourses: 8,
        pendingApprovals: 1,
        activeInterventions: 0,
        academicTerm: 'Academic Year 2026/2027',
        institutionName: 'Addis Engineering University',
      },
    });
    vi.mocked(api.getCurriculumReviewQueue).mockResolvedValue({ courses: [] });
    vi.mocked(api.getTeacherSupervision).mockResolvedValue({ teachers: [] });
    vi.mocked(api.getAtRiskStudents).mockResolvedValue({ atRiskStudents: [] });
    vi.mocked(api.getInterventions).mockResolvedValue({ interventions: [] });

    wrap(<App />, '/principal');
    expect(await screen.findByText(/Academic Governance & Leadership Console/i, {}, { timeout: 10000 })).toBeInTheDocument();
  }, 15000);

  it('LiveClassroomPage renders dynamic host without demo personas and sends live chat messages', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'stu-99',
        fullName: 'Samuel Bekele',
        email: 'samuel@uni.edu',
        activeRole: 'STUDENT',
        authorizedRoles: ['STUDENT'],
      } as any,
    });
    vi.mocked(api.joinLiveSession).mockResolvedValue({
      token: 'livekit-mock-token',
      participant: { id: 'stu-99', name: 'Samuel Bekele', role: 'STUDENT' },
      session: {
        id: 'live-101',
        courseId: 'c-1',
        courseTitle: 'Distributed Cloud Engineering',
        instructorId: 'inst-42',
        instructorName: 'Prof. Hana Mekonnen',
        title: 'Consensus & Raft Lecture',
        scheduledStartTime: new Date().toISOString(),
        durationMinutes: 60,
        status: 'LIVE',
        attendanceCount: 1,
      } as any,
    });

    wrap(<LiveClassroomPage />, '/live-classroom');

    expect(await screen.findByText(/Distributed Cloud Engineering/i)).toBeInTheDocument();
    const hostMatches = await screen.findAllByText(/Prof\. Hana Mekonnen/i);
    expect(hostMatches.length).toBeGreaterThan(0);

    expect(screen.queryByText(/Abebe Bekele/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Fatima Al-Mansoor/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Kaleb Tadesse/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dr\. Biruk Haile/i)).not.toBeInTheDocument();

    // Open live chat panel and verify dynamic host DM option and live chat submission
    fireEvent.click(screen.getByRole('button', { name: /Chat \(C\)/i }));
    expect(screen.getByRole('option', { name: /Prof\. Hana Mekonnen \(Host\)/i })).toBeInTheDocument();

    const chatInput = screen.getByPlaceholderText(/Send a message to everyone/i);
    fireEvent.change(chatInput, { target: { value: 'Question about Raft leader election' } });
    fireEvent.submit(chatInput.closest('form')!);
    expect(screen.getByText('Question about Raft leader election')).toBeInTheDocument();
  });

  it('InstitutionRegisterPage excludes K-12 option and submits valid university/secondary registration', async () => {
    vi.mocked(api.registerTenant).mockResolvedValue({
      tenant: { id: 'tenant-new' } as any,
    });

    wrap(<InstitutionRegisterPage />, '/institution/register');

    expect(screen.queryByRole('option', { name: /K-12/i })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /University \/ Higher Education/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Secondary & High School/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /College \/ Polytechnic/i })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. National Institute of Technology/i), {
      target: { value: 'Bahir Dar Science High School' },
    });
    fireEvent.change(screen.getByPlaceholderText(/admissions@university\.edu/i), {
      target: { value: 'dean@bdshs.edu.et' },
    });

    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'HIGH_SCHOOL' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Application Dossier/i }));

    await waitFor(() => {
      expect(api.registerTenant).toHaveBeenCalledWith(
        expect.objectContaining({
          institutionName: 'Bahir Dar Science High School',
          institutionType: 'HIGH_SCHOOL',
          contactEmail: 'dean@bdshs.edu.et',
        })
      );
    });
  });

  it('TeacherCourseStudio excludes primary school categories and levels while retaining higher-ed & secondary levels', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'inst-1',
        fullName: 'Prof. Elias',
        email: 'elias@uni.edu',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['INSTRUCTOR'],
      } as any,
    });

    wrap(<TeacherCourseStudio />, '/teacher-studio');

    expect(await screen.findByText(/1\. Course Information & Scope/i)).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Primary Education/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Primary \/ Elementary/i })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Secondary High School \(Grades 9-12\)/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /University Undergraduate Degree/i })).toBeInTheDocument();
  });

  it('PrincipalConsolePage excludes Parent audience & conference options while preserving broadcast and intervention tools', async () => {
    vi.mocked(api.getPrincipalOverview).mockResolvedValue({
      overview: {
        totalTeachers: 10,
        totalStudents: 240,
        totalCourses: 18,
        pendingApprovals: 2,
        activeInterventions: 1,
        academicTerm: 'Academic Year 2026/2027',
        institutionName: 'Tech University',
      },
    });
    vi.mocked(api.getCurriculumReviewQueue).mockResolvedValue({ courses: [] });
    vi.mocked(api.getTeacherSupervision).mockResolvedValue({ teachers: [] });
    vi.mocked(api.getAtRiskStudents).mockResolvedValue({
      atRiskStudents: [
        {
          studentId: 'stu-risk-1',
          studentName: 'Bona Tadesse',
          studentEmail: 'bona@uni.edu',
          courseId: 'c-1',
          progressPercentage: 15,
          currentGrade: 52,
          riskLevel: 'HIGH',
          primaryReason: 'Failing current coursework with score of 52%',
        },
      ],
    });
    vi.mocked(api.getInterventions).mockResolvedValue({ interventions: [] });

    wrap(<PrincipalConsolePage />, '/principal');

    expect(await screen.findByText(/Academic Governance & Leadership Console/i)).toBeInTheDocument();

    // Switch to School Announcements tab and verify Parent option is removed
    fireEvent.click(screen.getByRole('button', { name: /School Announcements/i }));
    expect(screen.queryByRole('option', { name: /Parents/i })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Students & Faculty/i })).toBeInTheDocument();

    // Switch to At-Risk Early Warning tab and open intervention modal
    fireEvent.click(screen.getByRole('button', { name: /At-Risk Early Warning/i }));
    fireEvent.click(screen.getByRole('button', { name: /Initiate Intervention/i }));
    expect(screen.queryByRole('option', { name: /Parent \/ Guardian Conference/i })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /1-on-1 Academic Counseling/i })).toBeInTheDocument();
  });

  it('keeps Super Admin (/admin) and Institution Admin (/institution-admin) dashboards strictly separated by role and workspace', async () => {
    await import('./pages/InstitutionAdminDashboard');
    await import('./pages/PrincipalConsolePage');
    await import('./pages/AdminDashboard');

    // 1) INSTITUTION_ADMIN accesses independent /institution-admin dashboard cleanly, and is blocked from /admin
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'inst-admin-1',
        fullName: 'Dean Dawit',
        email: 'dean@uni.edu',
        activeRole: 'INSTITUTION_ADMIN',
        authorizedRoles: ['INSTITUTION_ADMIN'],
        institutionId: 'tenant-1',
      } as any,
    });
    vi.mocked(api.getPrincipalOverview).mockResolvedValue({
      overview: {
        tenantId: 'tenant-1',
        totalTeachers: 6,
        totalStudents: 150,
        totalCourses: 12,
        pendingApprovals: 1,
        activeInterventions: 0,
        academicTerm: 'Academic Year 2026/2027',
        institutionName: 'Addis Engineering University',
      },
    });
    vi.mocked(api.getCurriculumReviewQueue).mockResolvedValue({ courses: [] });

    const instView = wrap(<App />, '/institution-admin');
    expect(await screen.findByText(/Organization Management Console/i, {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.getByText(/Institution Admin Dashboard/i)).toBeInTheDocument();
    // Should not mix Super Admin header or cross-tenant switcher into Institution Admin
    expect(screen.queryByText(/Ministry Accredited Control Plane/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Filter by Organization/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Organization Admin/i })).not.toBeInTheDocument();

    // Switch to Organization Customization tab inside independent Institution Admin dashboard
    fireEvent.click(screen.getByRole('button', { name: /Organization Customization/i }));
    expect(await screen.findByText(/Institution Portal Branding & Subdomain Studio/i)).toBeInTheDocument();
    instView.unmount();

    // INSTITUTION_ADMIN blocked from /admin Super Admin dashboard
    const blockedSuperView = wrap(<App />, '/admin');
    await waitFor(() => {
      expect(screen.queryByText(/Ministry Accredited Control Plane/i)).not.toBeInTheDocument();
    });
    expect(screen.queryByText(/Institution & Governance Console/i)).not.toBeInTheDocument();
    blockedSuperView.unmount();

    // 2) PLATFORM_ADMIN is blocked from /institution-admin and /principal
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'platform-root-1',
        fullName: 'Platform Root',
        email: 'root@edusphere.io',
        activeRole: 'PLATFORM_ADMIN',
        authorizedRoles: ['PLATFORM_ADMIN'],
        institutionId: null,
      } as any,
    });

    const blockedInstView = wrap(<App />, '/institution-admin');
    await waitFor(() => {
      expect(screen.queryByText(/Organization Management Console/i)).not.toBeInTheDocument();
    });
    blockedInstView.unmount();

    const blockedPrincipalView = wrap(<App />, '/principal');
    await waitFor(() => {
      expect(screen.queryByText(/Academic Governance & Leadership Console/i)).not.toBeInTheDocument();
    });
    blockedPrincipalView.unmount();
  }, 15000);

  it('LiveClassroomPage waiting state avoids fabricated WebRTC ratings and native browser alerts', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    vi.mocked(api.getLiveSessions).mockResolvedValue({ sessions: [] });

    wrap(<LiveClassroomPage />, '/live-classroom');

    expect(await screen.findByText(/Live Classroom Session/i)).toBeInTheDocument();
    expect(screen.queryByText(/excellent/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hosted by Course Instructor/i)).not.toBeInTheDocument();
    expect(screen.getByText(/^Connecting$/i)).toBeInTheDocument();
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });
});
