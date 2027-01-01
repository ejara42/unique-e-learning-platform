import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { App } from './App';
import { Header } from './components/Header';
import { LandingPage } from './pages/LandingPage';
import { LiveClassroomPage } from './pages/LiveClassroomPage';
import { TeacherCourseStudio } from './pages/TeacherCourseStudio';
import { AppProvider } from './context/AppContext';
import { api } from './api';

vi.mock('./api', () => ({
  api: {
    getMe: vi.fn(),
    getCourses: vi.fn(),
    joinLiveSession: vi.fn(),
    getLiveSessions: vi.fn(),
    toggleRecording: vi.fn(),
    getAssessmentReviewQueue: vi.fn(),
    getAdminUsers: vi.fn(),
    getAdminEnrollments: vi.fn(),
    verifyCertificate: vi.fn(),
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
    vi.mocked(api.getLiveSessions).mockResolvedValue({ sessions: [] });
    vi.mocked(api.getAssessmentReviewQueue).mockResolvedValue({ assessments: [] });
    vi.mocked(api.getAdminUsers).mockResolvedValue({ users: [] });
    vi.mocked(api.getAdminEnrollments).mockResolvedValue({ enrollments: [] });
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
    expect(screen.getByRole('heading', { name: /Master In-Demand Skills Across Every Discipline/i })).toBeInTheDocument();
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

  it('Removed multi-tenant and legacy lookup routes render Not Found page while /verify/:code renders read-only credential page', async () => {
    for (const removedRoute of ['/guardian', '/principal', '/institution-admin', '/institution/register', '/verify-certificate', '/get-certificate']) {
      const view = wrap(<App />, removedRoute);
      expect(await screen.findByText('Page not found')).toBeInTheDocument();
      view.unmount();
    }

    vi.mocked(api.verifyCertificate).mockRejectedValueOnce(
      Object.assign(new Error('Certificate not found.'), { status: 404 })
    );
    const verifyView = wrap(<App />, '/verify/EDU-2026-TEST');
    expect(await screen.findByText('Certificate Not Found')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    verifyView.unmount();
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
