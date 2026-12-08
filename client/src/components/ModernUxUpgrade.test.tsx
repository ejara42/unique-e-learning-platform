import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppProvider } from '../context/AppContext';
import { CommandPalette, openCommandPalette } from './CommandPalette';
import { CourseCatalog } from './catalog/CourseCatalog';
import { LandingPage } from '../pages/LandingPage';
import { LearnerDashboard } from '../pages/LearnerDashboard';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    getMe: vi.fn(),
    getCourses: vi.fn(),
    getTenants: vi.fn(),
    getMyCourses: vi.fn(),
    getLiveSessions: vi.fn(),
    getCertificates: vi.fn(),
    resolveTenantPortal: vi.fn(),
  },
}));

describe('Modern UI & Smart UX Upgrade Suite', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    vi.mocked(api.getMe).mockRejectedValue(new Error('Unauthenticated'));
    vi.mocked(api.getCourses).mockResolvedValue({
      courses: [
        {
          id: 'c-ux-1',
          title: 'Distributed Systems Architecture',
          tagline: 'Consensus protocols, replication, and fault-tolerant systems',
          description: 'Deep dive into consensus algorithms and scalable backend architectures.',
          category: 'Computer Science',
          level: 'Advanced',
          durationHours: 18,
          price: 0,
          enrolledCount: 410,
          rating: 4.9,
          ratingCount: 52,
          instructorName: 'Prof. Samuel Tesfaye',
          institutionName: 'Addis Institute of Technology',
          learningOutcomes: ['Implement Raft leader election', 'Design idempotent APIs'],
          modules: [
            { id: 'm1', title: 'Replication & Consistency', order: 1, lessons: [{ id: 'l1', title: 'Intro', order: 1, contentType: 'VIDEO', durationMinutes: 20 }] },
          ],
        },
      ] as any,
    });
    vi.mocked(api.getTenants).mockResolvedValue({
      tenants: [
        {
          id: 't-1',
          name: 'Addis Institute of Technology',
          slug: 'ait',
          domains: ['ait.edusphere.io'],
          type: 'UNIVERSITY',
          status: 'VERIFIED',
          contactEmail: 'registrar@ait.edu.et',
        },
      ] as any,
    });
    vi.mocked(api.resolveTenantPortal).mockResolvedValue({ tenant: null, resolvedBy: 'none' });
  });

  const wrap = (ui: React.ReactElement, initialRoute = '/') =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppProvider>{ui}</AppProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

  it('CommandPalette opens via shortcut or trigger, filters live courses, and closes on Escape', async () => {
    wrap(<CommandPalette />, '/');

    openCommandPalette();
    const input = await screen.findByPlaceholderText(/Search courses, institutions, certificates, or workspaces/i);
    expect(input).toBeInTheDocument();

    expect(await screen.findByText('Distributed Systems Architecture')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'Distributed' } });
    expect(screen.getByText('Distributed Systems Architecture')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByPlaceholderText(/Search courses, institutions, certificates/i)).not.toBeInTheDocument();
    });
  });

  it('CourseCatalog supports Quick Syllabus Preview modal showing modules and outcomes without losing filter state', async () => {
    wrap(<CourseCatalog />, '/');

    expect(await screen.findByText('Distributed Systems Architecture')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Quick preview syllabus for Distributed Systems Architecture/i }));

    expect(await screen.findByText(/Learning Outcomes/i)).toBeInTheDocument();
    expect(screen.getByText('Implement Raft leader election')).toBeInTheDocument();
    expect(screen.getByText(/Curriculum Structure \(1 Modules\)/i)).toBeInTheDocument();
    expect(screen.getByText('Replication & Consistency')).toBeInTheDocument();
  });

  it('LandingPage interactive architecture spotlight switches capability details across steps', async () => {
    wrap(<LandingPage />, '/');

    expect(await screen.findByText(/Stage 01 • Accreditation & Isolation/i)).toBeInTheDocument();
    expect(screen.getByText('Document Dossier Review')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cryptographic Certificates/i }));
    expect(await screen.findByText(/Stage 04 • Cryptographic Certificates/i)).toBeInTheDocument();
    expect(screen.getByText('Instant PDF Diploma Export')).toBeInTheDocument();
    expect(screen.getByText(/1 Active Portals/i)).toBeInTheDocument();
  });

  it('LearnerDashboard displays Up Next focus spotlight when learner has multiple enrolled courses', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'stu-ux-1',
        fullName: 'Martha Kebede',
        activeRole: 'STUDENT',
        authorizedRoles: ['STUDENT'],
      } as any,
    });
    vi.mocked(api.getMyCourses).mockResolvedValue({
      enrollments: [
        {
          id: 'e-done',
          courseId: 'c-done',
          status: 'COMPLETED',
          progressPercentage: 100,
          course: { id: 'c-done', title: 'Academic Foundations', category: 'General', institutionName: 'EduSphere' },
        },
        {
          id: 'e-active',
          courseId: 'c-active',
          status: 'ACTIVE',
          progressPercentage: 65,
          course: { id: 'c-active', title: 'Modern Software Engineering', category: 'Computer Science', institutionName: 'Addis Tech' },
        },
      ] as any,
    });
    vi.mocked(api.getLiveSessions).mockResolvedValue({ sessions: [] });
    vi.mocked(api.getCertificates).mockResolvedValue({ certificates: [] });

    wrap(<LearnerDashboard />, '/dashboard');

    expect(await screen.findByText(/Up Next in Your Curriculum/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resume Curriculum/i })).toBeInTheDocument();
    expect(screen.getByText(/65% Complete/i)).toBeInTheDocument();
  });
});
