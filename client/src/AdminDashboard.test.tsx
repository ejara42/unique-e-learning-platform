import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppProvider } from './context/AppContext';
import { AdminDashboard } from './pages/AdminDashboard';
import { api } from './api';

vi.mock('./api', () => ({
  getSocketBaseUrl: () => 'http://localhost:5000',
  getApiBaseUrl: () => '/api',
  api: {
    getMe: vi.fn(),
    getAdminMetrics: vi.fn(),
    getAdminCourses: vi.fn(),
    moderateAdminCourse: vi.fn(),
    getAdminInstructorApplications: vi.fn(),
    reviewInstructorApplication: vi.fn(),
    getAdminUsers: vi.fn(),
    createAdminUser: vi.fn(),
    updateAdminUserStatus: vi.fn(),
    getAdminEnrollments: vi.fn(),
    getAdminSupportTickets: vi.fn(),
    updateAdminSupportTicket: vi.fn(),
    getAdminAuditLogs: vi.fn(),
    getAdminOrders: vi.fn(),
    getAdminRefunds: vi.fn(),
    getAdminPayouts: vi.fn(),
    getAdminReconciliation: vi.fn(),
    getNotifications: vi.fn().mockResolvedValue({ unreadCount: 0, notifications: [] }),
  },
}));

describe('AdminDashboard Page (Phase 9 Marketplace Admin Console)', () => {
  const adminUser = {
    id: 'adm-1',
    fullName: 'Marketplace Admin',
    email: 'admin@edusphere.io',
    globalRole: 'PLATFORM_ADMIN',
    activeRole: 'ADMIN',
    authorizedRoles: ['ADMIN'],
    institutionId: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getMe).mockResolvedValue({ user: adminUser as any });

    vi.mocked(api.getAdminMetrics).mockResolvedValue({
      metrics: {
        totalUsers: 42,
        totalLearners: 35,
        totalInstructors: 7,
        totalCourses: 12,
        publishedCourses: 9,
        pendingCourseReviews: 1,
        pendingInstructorApps: 1,
        openSupportTickets: 1,
        openRefunds: 0,
        pendingPayouts: 0,
        totalEnrollments: 18,
        activeLearners: 35,
      },
      recentActivities: [
        {
          id: 'log-1',
          tenantId: null,
          actorId: 'adm-1',
          actorName: 'Marketplace Admin',
          actorRole: 'ADMIN',
          action: 'COURSE_MODERATED',
          resourceType: 'COURSE',
          resourceId: 'c-1',
          details: 'Published Quantum ML Architecture',
          ipAddress: '127.0.0.1',
          timestamp: new Date().toISOString(),
        },
      ],
    });

    vi.mocked(api.getAdminCourses).mockResolvedValue({
      courses: [
        {
          id: 'course-pending-1',
          title: 'Distributed AI Systems',
          category: 'Computer Science',
          level: 'ADVANCED',
          price: 49,
          priceMinor: 4900,
          currency: 'USD',
          currencyMinorUnit: 2,
          instructorId: 'inst-1',
          instructorName: 'Dr. Tesfaye',
          approvalStatus: 'PENDING_REVIEW',
          isPublished: false,
        } as any,
      ],
      pagination: { total: 1, page: 1, limit: 100, totalPages: 1 },
    });

    vi.mocked(api.getAdminInstructorApplications).mockResolvedValue({
      applications: [
        {
          id: 'app-1',
          userId: 'usr-1',
          applicantEmail: 'selam@edusphere.test',
          applicantName: 'Selamawit Bekele',
          headline: 'Cloud Security Architect',
          bio: '10 years securing distributed backends.',
          expertiseCategories: ['Security'],
          status: 'PENDING',
          createdAt: new Date().toISOString(),
        },
      ],
    });

    vi.mocked(api.getAdminUsers).mockResolvedValue({
      users: [
        {
          id: 'usr-migrated-1',
          fullName: 'Abebe Former Dean',
          email: 'abebe.dean@edusphere.test',
          globalRole: 'STANDARD_USER',
          activeRole: 'INSTRUCTOR',
          authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
          migratedFromRole: 'INSTITUTION_ADMIN',
          accountStatus: 'ACTIVE',
          institutionId: null,
          security: { isEmailVerified: true, twoFactorEnabled: false },
          createdAt: new Date().toISOString(),
        } as any,
      ],
    });

    vi.mocked(api.getAdminEnrollments).mockResolvedValue({ enrollments: [] });
    vi.mocked(api.getAdminSupportTickets).mockResolvedValue({
      tickets: [
        {
          id: 'tkt-1',
          fullName: 'Marta Kebede',
          email: 'marta@edusphere.test',
          category: 'BILLING',
          subject: 'Invoice receipt needed',
          message: 'Please send PDF invoice for order ORD-101.',
          status: 'OPEN',
          createdAt: new Date().toISOString(),
        },
      ],
    });
    vi.mocked(api.getAdminAuditLogs).mockResolvedValue({
      auditLogs: [
        {
          id: 'log-1',
          tenantId: null,
          actorId: 'adm-1',
          actorName: 'Marketplace Admin',
          actorRole: 'ADMIN',
          action: 'COURSE_MODERATED',
          resourceType: 'COURSE',
          resourceId: 'c-1',
          details: 'Published Quantum ML Architecture',
          ipAddress: '127.0.0.1',
          timestamp: new Date().toISOString(),
        },
      ],
    });
  });

  const renderAdmin = () =>
    render(
      <MemoryRouter>
        <AppProvider>
          <AdminDashboard />
        </AppProvider>
      </MemoryRouter>
    );

  it('renders Marketplace Admin Console metrics and pending course moderation queue', async () => {
    renderAdmin();

    expect(await screen.findByText('Marketplace Admin Console')).toBeInTheDocument();
    expect(await screen.findByText('Distributed AI Systems')).toBeInTheDocument();
    expect(screen.getAllByText('42').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /^Approve$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Publish$/i })).not.toBeInTheDocument();
  });

  it('approves pending course as a separate step from publishing via api.moderateAdminCourse', async () => {
    vi.mocked(api.moderateAdminCourse).mockResolvedValueOnce({
      message: 'Course approved',
      course: { id: 'course-pending-1', title: 'Distributed AI Systems', approvalStatus: 'APPROVED', isPublished: false } as any,
    });

    renderAdmin();

    const approveBtn = await screen.findByRole('button', { name: /^Approve$/i });
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(api.moderateAdminCourse).toHaveBeenCalledWith(
        'course-pending-1',
        'APPROVED',
        expect.any(String)
      );
    });
  });

  it('displays migratedFromRole badges in Users & Roles Review tab and toggles suspension', async () => {
    vi.mocked(api.updateAdminUserStatus).mockResolvedValueOnce({
      message: 'Updated',
      user: { id: 'usr-migrated-1', accountStatus: 'SUSPENDED' } as any,
    });

    renderAdmin();

    fireEvent.click(await screen.findByRole('tab', { name: /Users & Roles Review/i }));

    expect(await screen.findByText('Abebe Former Dean')).toBeInTheDocument();
    expect(screen.getByText(/Migrated: INSTITUTION_ADMIN/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Suspend$/i }));

    await waitFor(() => {
      expect(api.updateAdminUserStatus).toHaveBeenCalledWith(
        'usr-migrated-1',
        'SUSPENDED',
        expect.any(String)
      );
    });
  });

  it('updates support ticket status in Support Tickets tab', async () => {
    vi.mocked(api.updateAdminSupportTicket).mockResolvedValueOnce({
      message: 'Resolved',
      ticket: { id: 'tkt-1', status: 'RESOLVED' } as any,
    });

    renderAdmin();

    fireEvent.click(await screen.findByRole('tab', { name: /Support Tickets/i }));

    expect(await screen.findByText('Invoice receipt needed')).toBeInTheDocument();
    const select = screen.getByLabelText(/Support ticket status for Invoice receipt needed/i);
    fireEvent.change(select, { target: { value: 'RESOLVED' } });

    await waitFor(() => {
      expect(api.updateAdminSupportTicket).toHaveBeenCalledWith('tkt-1', 'RESOLVED');
    });
  });
});
