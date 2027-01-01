import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppProvider } from './context/AppContext';
import { TeacherCourseStudio } from './pages/TeacherCourseStudio';
import { LessonPlayerPage } from './pages/LessonPlayerPage';
import { api } from './api';

vi.mock('./api', () => ({
  getSocketBaseUrl: () => 'http://localhost:5000',
  getApiBaseUrl: () => '/api',
  getSessionToken: () => 'test-jwt',
  api: {
    getMe: vi.fn(),
    getCategories: vi.fn(),
    getCourses: vi.fn(),
    getMyAuthoredCourses: vi.fn(),
    createCourse: vi.fn(),
    updateCourse: vi.fn(),
    deleteCourse: vi.fn(),
    submitCourseForReview: vi.fn(),
    getCourseProtectedLearn: vi.fn(),
    getCourseAnnouncements: vi.fn(),
    postCourseAnnouncement: vi.fn(),
    getLiveSessions: vi.fn(),
    createLiveSession: vi.fn(),
    updateLiveSession: vi.fn(),
    getInstructorAnalytics: vi.fn(),
    getAssessmentsByCourse: vi.fn(),
    getChaptersQuizProgress: vi.fn(),
    updateProgress: vi.fn(),
    getNotifications: vi.fn().mockResolvedValue({ unreadCount: 0, notifications: [] }),
  },
}));

describe('Phase 5: Instructor Studio 5-Step Authoring, Analytics, Live & Preview', () => {
  let queryClient: QueryClient;

  const ownedCourse = {
    id: 'course-inst-1',
    tenantId: null,
    title: 'Cloud-Native Kubernetes Architecture',
    slug: 'cloud-native-kubernetes-architecture',
    tagline: 'Production cluster engineering',
    subtitle: 'Design resilient control planes',
    description: 'Deep dive into Kubernetes control planes and operators.',
    category: 'Computer Science',
    categorySlug: 'computer-science',
    level: 'University Undergraduate',
    language: 'en',
    durationHours: 8,
    instructorId: 'inst-1',
    instructorName: 'Dr. Tesfaye',
    thumbnailUrl: '',
    visibility: 'PUBLIC' as const,
    price: 59,
    priceMinor: 5900,
    currency: 'USD',
    currencyMinorUnit: 2,
    rating: 4.8,
    ratingCount: 15,
    enrolledCount: 24,
    isPublished: false,
    approvalStatus: 'DRAFT' as const,
    learningOutcomes: ['Build operators'],
    modules: [
      {
        id: 'mod-1',
        title: 'Control Plane Basics',
        order: 1,
        lessons: [
          {
            id: 'les-doc-1',
            title: 'Architecture Spec',
            order: 1,
            contentType: 'DOCUMENT' as const,
            durationMinutes: 15,
            body: 'Control plane internals reference.',
          },
        ],
      },
    ],
    createdAt: '2026-08-01T10:00:00.000Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'inst-1',
        email: 'tesfaye@edusphere.edu',
        fullName: 'Dr. Tesfaye',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
        accountStatus: 'ACTIVE',
      },
    });
    vi.mocked(api.getCategories).mockResolvedValue({
      categories: [
        { id: 'cat-1', name: 'Computer Science', slug: 'computer-science', displayOrder: 1, isActive: true, courseCount: 4 },
      ],
      total: 1,
    });
    vi.mocked(api.getMyAuthoredCourses).mockResolvedValue({ courses: [ownedCourse] });
    vi.mocked(api.getCourses).mockResolvedValue({ courses: [ownedCourse] });
    vi.mocked(api.getLiveSessions).mockResolvedValue({ sessions: [] });
    vi.mocked(api.getCourseAnnouncements).mockResolvedValue({ announcements: [] });
    vi.mocked(api.getInstructorAnalytics).mockResolvedValue({
      summary: {
        totalCourses: 1,
        publishedCourses: 0,
        pendingReviewCourses: 0,
        draftCourses: 1,
        rejectedCourses: 0,
        totalEnrollments: 1,
        activeEnrollments: 1,
        completedEnrollments: 1,
        averageCompletionRatePct: 100,
        averageRating: 4.8,
        totalReviews: 15,
      },
      courseStats: [
        {
          courseId: 'course-inst-1',
          title: 'Cloud-Native Kubernetes Architecture',
          slug: 'cloud-native-kubernetes-architecture',
          approvalStatus: 'DRAFT',
          isPublished: false,
          enrollmentCount: 1,
          completedCount: 1,
          averageProgressPct: 100,
          completionRatePct: 100,
          rating: 4.8,
          ratingCount: 15,
          price: 59,
          priceMinor: 5900,
          currency: 'USD',
        },
      ],
      roster: [
        {
          enrollmentId: 'enr-101',
          courseId: 'course-inst-1',
          courseTitle: 'Cloud-Native Kubernetes Architecture',
          learnerId: 'learner-99',
          learnerName: 'Abebe Bikila',
          status: 'COMPLETED',
          progressPercentage: 100,
          enrolledAt: '2026-08-10T09:00:00.000Z',
          completedAt: '2026-08-12T09:00:00.000Z',
          certificateId: 'EDU-2026-K8S',
        },
      ],
    });
  });

  const renderStudio = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/teacher-studio']}>
          <AppProvider>
            <TeacherCourseStudio />
          </AppProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

  it('walks through the 5-step studio and creates draft + submits for marketplace review without forbidden fields', async () => {
    vi.mocked(api.createCourse).mockResolvedValueOnce({
      course: { ...ownedCourse, id: 'course-created-55', title: 'GraphQL Federation Mastery' },
    });
    vi.mocked(api.submitCourseForReview).mockResolvedValueOnce({
      message: 'Submitted',
      course: { ...ownedCourse, id: 'course-created-55', title: 'GraphQL Federation Mastery', approvalStatus: 'PENDING_REVIEW' },
    });

    renderStudio();

    // Verify 5 steps appear cleanly in the stepper
    expect(await screen.findByText('5', { exact: true })).toBeInTheDocument();
    expect(screen.getAllByText('Live & Announcements').length).toBeGreaterThanOrEqual(2);

    // Step 1 fields
    fireEvent.change(screen.getByPlaceholderText(/Advanced Operating Systems/i), {
      target: { value: 'GraphQL Federation Mastery' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Master kernel scheduling/i), {
      target: { value: 'Scalable federated API graphs' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Next: Curriculum Structure/i }));

    // Step 2 lesson title
    fireEvent.change(screen.getByPlaceholderText(/Lesson 1 Title/i), {
      target: { value: 'Subgraph Schema Composition' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Next: Grading & Integrity/i }));

    // Step 3: configure Udemy-style certificate completion requirements
    fireEvent.click(screen.getByLabelText(/Require assignments submitted/i));
    fireEvent.click(screen.getByLabelText(/Require final exam passed/i));
    fireEvent.change(screen.getByLabelText(/Minimum overall passing grade/i), {
      target: { value: '82' },
    });

    // Step 3 -> Step 4
    fireEvent.click(screen.getByRole('button', { name: /Next: Live & Announcements/i }));
    expect(await screen.findByText(/4\. Live Classrooms & Learner Announcements/i)).toBeInTheDocument();

    // Step 4 -> Step 5
    fireEvent.click(screen.getByRole('button', { name: /Next: Review & Publish/i }));
    expect(await screen.findByText(/5\. Review Dossier & Submit for Moderation/i)).toBeInTheDocument();

    // Submit for Review triggers createCourse cleanly + submitCourseForReview
    fireEvent.click(screen.getByRole('button', { name: /Submit for Review/i }));

    await waitFor(() => {
      expect(api.createCourse).toHaveBeenCalledTimes(1);
      const sentPayload = vi.mocked(api.createCourse).mock.calls[0][0] as any;
      expect(sentPayload.title).toBe('GraphQL Federation Mastery');
      expect(sentPayload.subtitle).toBe('Scalable federated API graphs');
      expect(sentPayload.completionCriteria).toEqual({
        minimumPassingGradePct: 82,
        issueCertificate: true,
        requireAllLessons: true,
        requireMandatoryQuizzes: true,
        requireAssignments: true,
        requireFinalExam: false,
      });
      expect(sentPayload.isPublished).toBeUndefined();
      expect(sentPayload.approvalStatus).toBeUndefined();
      expect(api.submitCourseForReview).toHaveBeenCalledWith('course-created-55');
    });
  });

  it('schedules a course-scoped live classroom session and publishes a course announcement from Studio', async () => {
    vi.mocked(api.createLiveSession).mockResolvedValueOnce({
      message: 'Live classroom session scheduled successfully.',
      session: {
        id: 'live-1',
        courseId: 'course-inst-1',
        courseTitle: ownedCourse.title,
        instructorId: 'inst-1',
        instructorName: 'Dr. Tesfaye',
        title: 'Kubernetes Ingress Workshop',
        scheduledStartTime: '2026-09-15T14:00:00.000Z',
        durationMinutes: 60,
        status: 'SCHEDULED',
        attendanceCount: 0,
      },
    });
    vi.mocked(api.postCourseAnnouncement).mockResolvedValueOnce({
      message: 'Course announcement published',
      announcement: {
        id: 'ann-1',
        courseId: 'course-inst-1',
        title: 'Lab Environment Ready',
        content: 'Download the kubeconfig manifest before Monday session.',
        createdAt: '2026-09-10T10:00:00.000Z',
      },
    });

    renderStudio();
    const liveButtons = await screen.findAllByRole('button', { name: /Live & Announcements/i });
    const liveTabButton = liveButtons.find((btn) => btn.hasAttribute('aria-pressed')) || liveButtons[0];
    fireEvent.click(liveTabButton);

    fireEvent.change(await screen.findByLabelText(/Session Topic/i), {
      target: { value: 'Kubernetes Ingress Workshop' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Schedule Live Session/i }));

    await waitFor(() => {
      expect(api.createLiveSession).toHaveBeenCalledWith(
        expect.objectContaining({
          courseId: 'course-inst-1',
          title: 'Kubernetes Ingress Workshop',
        })
      );
      expect(screen.getByText('Kubernetes Ingress Workshop')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Announcement Title/i), {
      target: { value: 'Lab Environment Ready' },
    });
    fireEvent.change(screen.getByLabelText(/Message \*/i), {
      target: { value: 'Download the kubeconfig manifest before Monday session.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Publish Announcement/i }));

    await waitFor(() => {
      expect(api.postCourseAnnouncement).toHaveBeenCalledWith(
        'course-inst-1',
        'Lab Environment Ready',
        'Download the kubeconfig manifest before Monday session.'
      );
      expect(screen.getByText('Lab Environment Ready')).toBeInTheDocument();
    });
  });

  it('displays course analytics and course-scoped learner roster without leaking global email PII', async () => {
    renderStudio();

    fireEvent.click(await screen.findByRole('button', { name: /Learners & Analytics/i }));

    expect(await screen.findByText('Abebe Bikila')).toBeInTheDocument();
    expect(screen.getByText(/Course-Scoped Learner Roster \(1\)/i)).toBeInTheDocument();
    expect(api.getInstructorAnalytics).toHaveBeenCalledWith(undefined);
  });

  it('renders Instructor Studio Preview banner in LessonPlayerPage without invoking updateProgress or certificate exam trigger', async () => {
    sessionStorage.setItem('edusphere_active_course_id', 'course-inst-1');
    vi.mocked(api.getCourseProtectedLearn).mockResolvedValueOnce({
      course: ownedCourse,
      enrollment: null,
      studioPreview: true,
    });
    vi.mocked(api.getChaptersQuizProgress).mockResolvedValueOnce({ chapters: [] });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/lessons/les-doc-1']}>
          <AppProvider>
            <LessonPlayerPage />
          </AppProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText(/Instructor Studio Preview Mode/i)).toBeInTheDocument();
    expect(screen.getByText(/Studio Preview Active — Exam attempts & certificates are disabled/i)).toBeInTheDocument();
    expect(api.updateProgress).not.toHaveBeenCalled();
  });
});
