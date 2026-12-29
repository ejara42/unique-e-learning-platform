import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppProvider } from './context/AppContext';
import { Header } from './components/Header';
import { CourseCatalog } from './components/catalog/CourseCatalog';
import { CourseCatalogPage } from './pages/CourseCatalogPage';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { LearnerDashboard } from './pages/LearnerDashboard';
import { MyCoursesPage } from './pages/MyCoursesPage';
import { LessonPlayerPage } from './pages/LessonPlayerPage';
import { api } from './api';

vi.mock('./api', () => ({
  getSocketBaseUrl: () => 'http://localhost:5000',
  getApiBaseUrl: () => '/api',
  api: {
    getMe: vi.fn(),
    getCategories: vi.fn(),
    getCourses: vi.fn(),
    getCourse: vi.fn(),
    getMyCourses: vi.fn(),
    getCourseReviews: vi.fn(),
    getCourseAnnouncements: vi.fn(),
    getAssessmentsByCourse: vi.fn(),
    getChaptersQuizProgress: vi.fn(),
    getCourseProtectedLearn: vi.fn(),
    getLiveSessions: vi.fn(),
    getCertificates: vi.fn(),
    downloadCertificatePdf: vi.fn(),
    updateProgress: vi.fn(),
    getNotifications: vi.fn().mockResolvedValue({ unreadCount: 0, notifications: [] }),
    askAiTutor: vi.fn(),
  },
}));

describe('Phase 4: Public Discovery, Marketplace Catalog & Unified Learner Experience', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    vi.mocked(api.getMe).mockRejectedValue(new Error('Guest'));
    vi.mocked(api.getCategories).mockResolvedValue({
      categories: [
        { id: 'cat-1', name: 'Computer Science', slug: 'computer-science', displayOrder: 1, isActive: true, courseCount: 3 },
      ],
      total: 1,
    });
    vi.mocked(api.getCourses).mockResolvedValue({ courses: [] });
    vi.mocked(api.getLiveSessions).mockResolvedValue({ sessions: [] });
    vi.mocked(api.getCertificates).mockResolvedValue({ certificates: [] });
    vi.mocked(api.getChaptersQuizProgress).mockResolvedValue({ chapters: [] });
    vi.mocked(api.getCourseAnnouncements).mockResolvedValue({ announcements: [] });
    vi.mocked(api.getAssessmentsByCourse).mockResolvedValue({ assessments: [] });
  });

  const wrap = (ui: React.ReactElement, initialRoute = '/') =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppProvider>{ui}</AppProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

  it('CourseCatalogPage renders marketplace discovery header, category counts, rating filter, multi-currency price, and pagination', async () => {
    vi.mocked(api.getCourses).mockResolvedValue({
      courses: [
        {
          id: 'c-1',
          title: 'Systems Design Mastery',
          tagline: 'Build resilient distributed applications',
          category: 'Computer Science',
          level: 'Advanced',
          price: 49.99,
          priceMinor: 4999,
          currency: 'USD',
          currencyMinorUnit: 2,
          rating: 4.9,
          ratingCount: 44,
          enrolledCount: 520,
          durationHours: 14,
          instructorName: 'Dr. Dawit',
          thumbnailUrl: '',
          modules: [],
        } as any,
      ],
      total: 30,
      pagination: { page: 1, limit: 24, total: 30, totalPages: 2 },
    });

    wrap(<CourseCatalogPage />, '/courses');

    expect(await screen.findByText('Systems Design Mastery')).toBeInTheDocument();
    expect(screen.getByText('$49.99')).toBeInTheDocument();
    expect(screen.getByText('(3)')).toBeInTheDocument();
    expect(screen.getByLabelText('Filter by minimum rating')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  });

  it('Header defaults to EduSphere marketplace branding when no tenant slug is active', async () => {
    wrap(<Header />, '/');
    expect(await screen.findByText('Learn. Teach. Grow.')).toBeInTheDocument();
  });

  it('CourseDetailPage prevents instructor self-enrollment UI and launches Studio instead', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'inst-author-4',
        fullName: 'Prof. Author',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
      } as any,
    });
    vi.mocked(api.getCourse).mockResolvedValue({
      course: {
        id: 'c-own-4',
        title: 'Compilers & Type Systems',
        tagline: 'Lexing, parsing, IR, and optimization',
        subtitle: 'Hands-on compiler engineering',
        description: 'Detailed compiler architecture',
        category: 'Computer Science',
        level: 'Advanced',
        durationHours: 20,
        price: 50,
        priceMinor: 5000,
        currency: 'USD',
        currencyMinorUnit: 2,
        instructorId: 'inst-author-4',
        instructorName: 'Prof. Author',
        requirements: ['Familiarity with C or Rust'],
        targetAudience: ['Systems engineers'],
        rating: 0,
        ratingCount: 0,
        enrolledCount: 0,
        thumbnailUrl: 'https://cdn.example/compiler.png',
        modules: [],
      } as any,
    });
    vi.mocked(api.getMyCourses).mockResolvedValue({ enrollments: [] });
    vi.mocked(api.getCourseReviews).mockResolvedValue({ reviews: [] });
    vi.mocked(api.getCourseAnnouncements).mockResolvedValue({
      announcements: [{ id: 'a1', title: 'Syllabus Updated', content: 'Added LLVM pass lab.', createdAt: new Date().toISOString() }],
    });
    vi.mocked(api.getAssessmentsByCourse).mockResolvedValue({ assessments: [] });

    wrap(
      <Routes>
        <Route path="/courses/:courseId" element={<CourseDetailPage />} />
      </Routes>,
      '/courses/c-own-4'
    );

    expect(await screen.findByText('Hands-on compiler engineering')).toBeInTheDocument();
    expect(screen.getByText('Familiarity with C or Rust')).toBeInTheDocument();
    expect(screen.getByText('Syllabus Updated')).toBeInTheDocument();
    expect(screen.getByText(/You are the instructor of this course/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open in Instructor Studio/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enroll Now/i })).not.toBeInTheDocument();
  });

  it('LearnerDashboard supports canonical LEARNER role, onboarding guide, pending assessments & Resume Lesson', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'learner-canon-4',
        fullName: 'Selamawit Canon',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
      } as any,
    });
    vi.mocked(api.getMyCourses).mockResolvedValue({
      enrollments: [
        {
          id: 'enr-1',
          courseId: 'c-algo-4',
          status: 'ENROLLED',
          progressPercentage: 0,
          completedLessonIds: [],
          course: {
            id: 'c-algo-4',
            title: 'Graph Algorithms',
            category: 'Computer Science',
            instructorName: 'Prof. Four',
            modules: [
              { id: 'm1', title: 'BFS & DFS', order: 1, lessons: [{ id: 'l-bfs', title: 'BFS Intro', order: 1, contentType: 'VIDEO', durationMinutes: 12 }] },
            ],
          },
        } as any,
      ],
    });
    vi.mocked(api.getAssessmentsByCourse).mockResolvedValue({
      assessments: [
        { id: 'assess-4', title: 'Graph Quiz 1', type: 'QUIZ', durationMinutes: 20, passingScorePct: 70, status: 'PUBLISHED', questions: [] } as any,
      ],
    });

    wrap(<LearnerDashboard />, '/dashboard');

    expect(await screen.findByText('Complete Academic Profile')).toBeInTheDocument();
    expect(await screen.findByText('Graph Quiz 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resume Lesson/i })).toBeInTheDocument();
  });

  it('MyCoursesPage marks REFUNDED courses safely and offers PDF download for certified completions', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'learner-my-4',
        fullName: 'Abebe Learner',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
      } as any,
    });
    vi.mocked(api.getMyCourses).mockResolvedValue({
      enrollments: [
        {
          id: 'enr-ref-1',
          courseId: 'c-ref',
          status: 'REFUNDED',
          progressPercentage: 20,
          completedLessonIds: [],
          course: { id: 'c-ref', title: 'Refunded Course', category: 'Business', modules: [] },
        } as any,
        {
          id: 'enr-done-1',
          courseId: 'c-done',
          status: 'COMPLETED',
          progressPercentage: 100,
          completedLessonIds: ['l1'],
          certificateId: 'EDU-2026-MY-001',
          course: { id: 'c-done', title: 'Completed AI Course', category: 'Computer Science', modules: [] },
        } as any,
      ],
    });

    wrap(<MyCoursesPage />, '/my-courses');

    expect(await screen.findByText('Refunded — course access ended')).toBeInTheDocument();
    expect(screen.getByText('Completed AI Course')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^PDF$/i })).toBeInTheDocument();
  });

  it('LessonPlayerPage displays Announcements tab and unlocks AI Study Tutor without tenant feature flags', async () => {
    vi.mocked(api.getMe).mockResolvedValue({
      user: { id: 'learner-play-4', fullName: 'Play Learner', activeRole: 'LEARNER', authorizedRoles: ['LEARNER'] } as any,
    });
    vi.mocked(api.getCourseProtectedLearn).mockResolvedValue({
      course: {
        id: 'c-play-4',
        title: 'Operating Systems',
        instructorName: 'Prof. Kernel',
        modules: [
          { id: 'm1', title: 'Threads', order: 1, lessons: [{ id: 'l-os-1', title: 'Context Switching', order: 1, contentType: 'VIDEO', durationMinutes: 15 }] },
        ],
      } as any,
      enrollment: { id: 'e-play', courseId: 'c-play-4', learnerId: 'learner-play-4', status: 'ENROLLED', progressPercentage: 0, completedLessonIds: [] } as any,
    });
    vi.mocked(api.getChaptersQuizProgress).mockResolvedValue({ chapters: [] });
    vi.mocked(api.getCourseAnnouncements).mockResolvedValue({
      announcements: [
        { id: 'ann-os-1', title: 'Lab Extension', content: 'Deadline moved to Friday.', authorName: 'Prof. Kernel', createdAt: new Date().toISOString() },
      ],
    });

    sessionStorage.setItem('edusphere_active_course_id', 'c-play-4');
    wrap(
      <Routes>
        <Route path="/lessons/:lessonId" element={<LessonPlayerPage />} />
      </Routes>,
      '/lessons/l-os-1'
    );

    const annTab = await screen.findByRole('button', { name: /Announcements \(1\)/i });
    expect(screen.getByPlaceholderText(/Ask AI tutor about this topic/i)).toBeInTheDocument();
    fireEvent.click(annTab);
    expect(await screen.findByText('Deadline moved to Friday.')).toBeInTheDocument();
  });
});
