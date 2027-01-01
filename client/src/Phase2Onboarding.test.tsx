import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppProvider } from './context/AppContext';
import { InstructorApplicationCard } from './components/instructor/InstructorApplicationCard';
import { AdminDashboard } from './pages/AdminDashboard';
import { RoleGuard } from './components/RoleGuard';
import { api } from './api';

vi.mock('./api', () => ({
  api: {
    getMe: vi.fn(),
    switchRole: vi.fn(),
    getMyInstructorApplication: vi.fn(),
    applyAsInstructor: vi.fn(),
    getAdminMetrics: vi.fn(),
    getAdminCourses: vi.fn(),
    getAdminSupportTickets: vi.fn(),
    getAdminAuditLogs: vi.fn(),
    getAdminInstructorApplications: vi.fn(),
    reviewInstructorApplication: vi.fn(),
  },
}));

describe('Phase 2: Instructor Onboarding & Admin Review UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('submits a new InstructorApplication from Learner workspace and updates card to Pending Review', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'learner-1',
        fullName: 'Abebe Learner',
        email: 'abebe@edusphere.test',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
      } as any,
    });
    vi.mocked(api.getMyInstructorApplication).mockResolvedValue({
      application: null,
      isInstructor: false,
    });
    vi.mocked(api.applyAsInstructor).mockResolvedValue({
      message: 'Submitted',
      application: {
        id: 'inst-app-1',
        userId: 'learner-1',
        applicantEmail: 'abebe@edusphere.test',
        applicantName: 'Abebe Learner',
        headline: 'Full-Stack Cloud & Node Architect',
        bio: 'Ten years teaching distributed systems and engineering curricula.',
        expertiseCategories: ['Software Engineering'],
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      },
    });

    render(
      <MemoryRouter>
        <AppProvider>
          <InstructorApplicationCard />
        </AppProvider>
      </MemoryRouter>
    );

    const applyBtn = await screen.findByRole('button', { name: /Apply to Become an Instructor/i });
    fireEvent.click(applyBtn);

    fireEvent.change(screen.getByLabelText(/Highest Degree/i), {
      target: { value: 'MASTERS' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 5/i), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Computer Science, Civil Engineering/i), {
      target: { value: 'Distributed Systems' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Senior Distributed Systems Engineer/i), {
      target: { value: 'Full-Stack Cloud & Node Architect' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tell reviewers and future learners/i), {
      target: { value: 'Ten years teaching distributed systems and engineering curricula.' },
    });
    fireEvent.change(screen.getByPlaceholderText(/https:\/\/your-portfolio\.com/i), {
      target: { value: 'https://abebe.dev' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Software Engineering' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Submit Application/i }));

    await waitFor(() => {
      expect(api.applyAsInstructor).toHaveBeenCalledWith(
        expect.objectContaining({
          fullName: 'Abebe Learner',
          degreeLevel: 'MASTERS',
          fieldOfStudy: 'Distributed Systems',
          yearsOfExperience: 10,
          portfolioUrl: 'https://abebe.dev',
          headline: 'Full-Stack Cloud & Node Architect',
          expertiseCategories: ['Software Engineering'],
          agreesToGuidelines: true,
        })
      );
    });

    expect(await screen.findByText(/Application Under Admin Review/i)).toBeInTheDocument();
  });

  it('opens Instructor Studio directly for approved dual-role users without forcing a role mode switch', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'dual-1',
        fullName: 'Dual Educator',
        email: 'dual@edusphere.test',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
      } as any,
    });
    vi.mocked(api.getMyInstructorApplication).mockResolvedValue({
      application: null,
      isInstructor: true,
    });

    render(
      <MemoryRouter>
        <AppProvider>
          <InstructorApplicationCard />
        </AppProvider>
      </MemoryRouter>
    );

    const openBtn = await screen.findByRole('button', { name: /Open Instructor Studio/i });
    fireEvent.click(openBtn);

    expect(api.switchRole).not.toHaveBeenCalled();
  });

  it('allows ADMIN to inspect and approve an InstructorApplication while non-admin cannot enter /admin', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'admin-1',
        fullName: 'Marketplace Admin',
        email: 'admin@edusphere.io',
        activeRole: 'ADMIN',
        authorizedRoles: ['ADMIN'],
      } as any,
    });
    vi.mocked(api.getAdminMetrics).mockResolvedValue({
      metrics: {
        totalUsers: 25,
        totalLearners: 20,
        totalInstructors: 5,
        totalCourses: 8,
        publishedCourses: 6,
        pendingCourseReviews: 1,
        pendingInstructorApps: 1,
        openSupportTickets: 0,
        openRefunds: 0,
        pendingPayouts: 0,
        totalEnrollments: 12,
        activeLearners: 20,
      },
      recentActivities: [],
    });
    vi.mocked(api.getAdminCourses).mockResolvedValue({ courses: [], pagination: { total: 0, page: 1, limit: 100, totalPages: 1 } });
    vi.mocked(api.getAdminSupportTickets).mockResolvedValue({ tickets: [] });
    vi.mocked(api.getAdminAuditLogs).mockResolvedValue({ auditLogs: [] });
    vi.mocked(api.getAdminInstructorApplications).mockResolvedValue({
      applications: [
        {
          id: 'inst-app-99',
          userId: 'learner-99',
          applicantEmail: 'selam@edusphere.test',
          applicantName: 'Selamawit Bekele',
          headline: 'Applied AI & Machine Learning Lead',
          bio: 'Machine learning educator with published research and practical Python labs.',
          expertiseCategories: ['Data Science & AI'],
          status: 'PENDING',
          createdAt: new Date().toISOString(),
        },
      ],
    });
    vi.mocked(api.reviewInstructorApplication).mockResolvedValue({
      message: 'Approved',
      application: {
        id: 'inst-app-99',
        status: 'APPROVED',
      } as any,
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AppProvider>
          <RoleGuard allowedRoles={['ADMIN', 'PLATFORM_ADMIN']} workspaceName="Admin" description="Admin only">
            <AdminDashboard />
          </RoleGuard>
        </AppProvider>
      </MemoryRouter>
    );

    const tabBtn = await screen.findByRole('tab', { name: /Instructor Applications/i });
    fireEvent.click(tabBtn);

    expect(await screen.findByText('Selamawit Bekele')).toBeInTheDocument();
    const approveBtn = screen.getByRole('button', { name: /^Approve$/i });
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(api.reviewInstructorApplication).toHaveBeenCalledWith(
        'inst-app-99',
        'APPROVE',
        'Approved by Administrator'
      );
    });
  });

  it('blocks LEARNER from seeing AdminDashboard behind RoleGuard', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'learner-2',
        fullName: 'Regular Learner',
        email: 'reg@edusphere.test',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
      } as any,
    });

    render(
      <MemoryRouter>
        <AppProvider>
          <RoleGuard allowedRoles={['ADMIN', 'PLATFORM_ADMIN']} workspaceName="Admin Console" description="Admin only">
            <div data-testid="admin-secret">Secret Admin Panel</div>
          </RoleGuard>
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Access Denied: Insufficient Privileges')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-secret')).not.toBeInTheDocument();
  });
});
