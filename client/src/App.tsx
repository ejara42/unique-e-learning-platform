import React from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { Loader2, Compass, AlertTriangle } from 'lucide-react';
import { useApp } from './context/AppContext';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { RoleGuard } from './components/RoleGuard';

const LandingPage = React.lazy(() => import('./pages/LandingPage').then(module => ({ default: module.LandingPage })));
const AuthPage = React.lazy(() => import('./pages/AuthPage').then(module => ({ default: module.AuthPage })));
const LearnerDashboard = React.lazy(() => import('./pages/LearnerDashboard').then(module => ({ default: module.LearnerDashboard })));
const CourseDetailPage = React.lazy(() => import('./pages/CourseDetailPage').then(module => ({ default: module.CourseDetailPage })));
const MyCoursesPage = React.lazy(() => import('./pages/MyCoursesPage').then(module => ({ default: module.MyCoursesPage })));
const TeacherCourseStudio = React.lazy(() => import('./pages/TeacherCourseStudio').then(module => ({ default: module.TeacherCourseStudio })));
const InstitutionRegisterPage = React.lazy(() => import('./pages/InstitutionRegisterPage').then(module => ({ default: module.InstitutionRegisterPage })));
const AdminDashboard = React.lazy(() => import('./pages/AdminDashboard').then(module => ({ default: module.AdminDashboard })));
const LiveClassroomPage = React.lazy(() => import('./pages/LiveClassroomPage').then(module => ({ default: module.LiveClassroomPage })));
const LessonPlayerPage = React.lazy(() => import('./pages/LessonPlayerPage').then(module => ({ default: module.LessonPlayerPage })));
const AssessmentExamPlayer = React.lazy(() => import('./pages/AssessmentExamPlayer').then(module => ({ default: module.AssessmentExamPlayer })));
const CertificateVerifyPage = React.lazy(() => import('./pages/CertificateVerifyPage').then(module => ({ default: module.CertificateVerifyPage })));
const PrincipalConsolePage = React.lazy(() => import('./pages/PrincipalConsolePage').then(module => ({ default: module.PrincipalConsolePage })));

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center px-6 py-16 text-center bg-mesh-hero">
          <div className="max-w-md rounded-3xl border border-red-200/80 bg-white/95 backdrop-blur-md p-8 shadow-elevated">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 border border-red-100 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={22} />
            </div>
            <h2 className="text-lg font-extrabold text-slate-950 mb-2">Something went wrong.</h2>
            <p className="text-sm text-slate-600">Please refresh the page or return to the homepage.</p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const NotFoundPage: React.FC = () => {
  const { setCurrentPage } = useApp();

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center px-5 py-16 text-center bg-mesh-hero">
      <div className="max-w-md w-full rounded-3xl border border-slate-200/85 bg-white/95 backdrop-blur-md p-8 sm:p-10 shadow-elevated">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200/80 mb-5">
          404 • Route Unavailable
        </span>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mb-3 tracking-tight">Page not found</h2>
        <p className="text-sm text-slate-500 mb-7 leading-relaxed">
          The route you requested does not exist.
        </p>
        <button
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-sm font-bold shadow-sm shadow-blue-600/20 transition-all cursor-pointer"
          type="button"
          onClick={() => setCurrentPage('landing')}
        >
          <Compass size={16} />
          <span>Return home</span>
        </button>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  const location = useLocation();

  const isDistractionFree =
    location.pathname === '/live-classroom' ||
    location.pathname.startsWith('/exams/') ||
    location.pathname.startsWith('/lessons/');

  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased">
      <Toaster richColors position="top-right" closeButton toastOptions={{ className: 'font-sans' }} />
      {!isDistractionFree && !isAuthPage && <Header />}

      <div id="main-content" tabIndex={-1} className="flex-1 flex flex-col outline-none">
        <AppErrorBoundary>
          <React.Suspense
            fallback={
              <div className="flex flex-col items-center justify-center gap-3 py-24 px-5 text-sm font-semibold text-slate-500">
                <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
                <span>Loading EduSphere…</span>
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<AuthPage initialMode="signin" />} />
              <Route path="/register" element={<AuthPage initialMode="signup" />} />

              <Route
                path="/dashboard"
                element={
                  <RoleGuard
                    allowedRoles={['STUDENT', 'INDEPENDENT_LEARNER']}
                    workspaceName="Student Learning Workspace"
                    description="Access your enrolled courses, active learning progress, upcoming live sessions, and earned credentials."
                  >
                    <LearnerDashboard />
                  </RoleGuard>
                }
              />

              <Route path="/courses" element={<CourseDetailPage />} />
              <Route path="/courses/:courseId" element={<CourseDetailPage />} />

              <Route
                path="/my-courses"
                element={
                  <RoleGuard
                    allowedRoles={['STUDENT', 'INDEPENDENT_LEARNER']}
                    workspaceName="My Course Portfolio"
                    description="View and continue your enrolled programs and completed certifications."
                  >
                    <MyCoursesPage />
                  </RoleGuard>
                }
              />

              <Route
                path="/teacher-studio"
                element={
                  <RoleGuard
                    allowedRoles={['INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN']}
                    workspaceName="Course Authoring & Curriculum Studio"
                    description="Design curricula, upload video/document lessons, configure proctored assessments, and manage course enrollments."
                  >
                    <TeacherCourseStudio />
                  </RoleGuard>
                }
              />

              <Route path="/institution/register" element={<InstitutionRegisterPage />} />

              <Route
                path="/admin"
                element={
                  <RoleGuard
                    allowedRoles={['INSTITUTION_ADMIN', 'PLATFORM_ADMIN']}
                    workspaceName="Platform & Institutional Administration Console"
                    description="Manage multi-tenant institutions, review student admissions, approve course offerings, and audit security telemetry."
                  >
                    <AdminDashboard />
                  </RoleGuard>
                }
              />

              <Route
                path="/principal"
                element={
                  <RoleGuard
                    allowedRoles={['INSTITUTION_ADMIN', 'PLATFORM_ADMIN']}
                    workspaceName="Principal Leadership & Governance Console"
                    description="Curriculum quality gate, teacher supervision, student intervention telemetry, and institutional announcements."
                  >
                    <PrincipalConsolePage />
                  </RoleGuard>
                }
              />

              <Route
                path="/live-classroom"
                element={
                  <RoleGuard
                    allowedRoles={['STUDENT', 'INDEPENDENT_LEARNER', 'INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN']}
                    workspaceName="Interactive Live Virtual Classroom"
                    description="Live WebRTC video conferencing, interactive whiteboard, and attendance telemetry require candidate authentication."
                  >
                    <LiveClassroomPage />
                  </RoleGuard>
                }
              />

              <Route path="/lessons/:lessonId" element={<LessonPlayerPage />} />

              <Route
                path="/exams/:assessmentId"
                element={
                  <RoleGuard
                    allowedRoles={['STUDENT', 'INDEPENDENT_LEARNER', 'INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN']}
                    workspaceName="Proctored Assessment & Exam Stage"
                    description="Official proctored examinations and credential-issuing assessments require verified candidate authentication."
                  >
                    <AssessmentExamPlayer />
                  </RoleGuard>
                }
              />

              <Route path="/verify-certificate" element={<CertificateVerifyPage />} />
              <Route path="/get-certificate" element={<CertificateVerifyPage />} />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </React.Suspense>
        </AppErrorBoundary>
      </div>

      {!isDistractionFree && !isAuthPage && <Footer />}
    </div>
  );
};
