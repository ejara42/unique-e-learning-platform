import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Toaster } from 'sonner';
import { Loader2, Compass } from 'lucide-react';
import { useApp } from './context/AppContext';
import { useSafeReducedMotion } from './lib/motion';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { RoleGuard } from './components/RoleGuard';
import { ScrollToTop } from './components/ScrollToTop';
import { CommandPalette } from './components/CommandPalette';
import { Button, AuroraBackground, ErrorBoundary } from './components/ui';

const LandingPage = React.lazy(() => import('./pages/LandingPage').then(module => ({ default: module.LandingPage })));
const AboutPage = React.lazy(() => import('./pages/AboutPage').then(module => ({ default: module.AboutPage })));
const ContactPage = React.lazy(() => import('./pages/ContactPage').then(module => ({ default: module.ContactPage })));
const AuthPage = React.lazy(() => import('./pages/AuthPage').then(module => ({ default: module.AuthPage })));
const LearnerDashboard = React.lazy(() => import('./pages/LearnerDashboard').then(module => ({ default: module.LearnerDashboard })));
const CourseDetailPage = React.lazy(() => import('./pages/CourseDetailPage').then(module => ({ default: module.CourseDetailPage })));
const MyCoursesPage = React.lazy(() => import('./pages/MyCoursesPage').then(module => ({ default: module.MyCoursesPage })));
const TeacherCourseStudio = React.lazy(() => import('./pages/TeacherCourseStudio').then(module => ({ default: module.TeacherCourseStudio })));
const InstitutionRegisterPage = React.lazy(() => import('./pages/InstitutionRegisterPage').then(module => ({ default: module.InstitutionRegisterPage })));
const AdminDashboard = React.lazy(() => import('./pages/AdminDashboard').then(module => ({ default: module.AdminDashboard })));
const InstitutionAdminDashboard = React.lazy(() =>
  import('./pages/InstitutionAdminDashboard').then(module => ({ default: module.InstitutionAdminDashboard }))
);
const LiveClassroomPage = React.lazy(() => import('./pages/LiveClassroomPage').then(module => ({ default: module.LiveClassroomPage })));
const LessonPlayerPage = React.lazy(() => import('./pages/LessonPlayerPage').then(module => ({ default: module.LessonPlayerPage })));
const AssessmentExamPlayer = React.lazy(() => import('./pages/AssessmentExamPlayer').then(module => ({ default: module.AssessmentExamPlayer })));
const CertificateVerifyPage = React.lazy(() => import('./pages/CertificateVerifyPage').then(module => ({ default: module.CertificateVerifyPage })));
const PrincipalConsolePage = React.lazy(() => import('./pages/PrincipalConsolePage').then(module => ({ default: module.PrincipalConsolePage })));

const NotFoundPage: React.FC = () => {
  const { setCurrentPage } = useApp();

  return (
    <AuroraBackground variant="hero" showGrid className="min-h-[70vh] flex flex-col items-center justify-center px-5 py-16 text-center">
      <div className="max-w-md w-full rounded-3xl border border-slate-200/85 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-8 sm:p-10 shadow-elevated">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 border border-blue-200/80 dark:border-blue-500/30 mb-5">
          404 • Route Unavailable
        </span>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white mb-3 tracking-tight">Page not found</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-7 leading-relaxed">
          The route you requested does not exist.
        </p>
        <Button
          variant="primary"
          size="lg"
          onClick={() => setCurrentPage('landing')}
          leftIcon={<Compass size={16} />}
        >
          Return home
        </Button>
      </div>
    </AuroraBackground>
  );
};

export const App: React.FC = () => {
  const location = useLocation();
  const shouldReduceMotion = useSafeReducedMotion();

  const isDistractionFree =
    location.pathname === '/live-classroom' ||
    location.pathname.startsWith('/exams/') ||
    location.pathname.startsWith('/lessons/');

  const isAuthPage =
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/forgot-password' ||
    location.pathname === '/reset-password' ||
    location.pathname === '/verify-email';

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground antialiased transition-colors duration-200">
      <ScrollToTop />
      <CommandPalette />
      <Toaster richColors position="top-right" closeButton toastOptions={{ className: 'font-sans' }} />
      {!isDistractionFree && !isAuthPage && <Header />}

      <div id="main-content" tabIndex={-1} className="flex-1 flex flex-col outline-none">
        <ErrorBoundary>
          <React.Suspense
            fallback={
              <div className="min-h-[80vh] flex flex-col items-center justify-center gap-3 py-24 px-5 text-sm font-semibold text-slate-500">
                <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
                <span>Loading EduSphere…</span>
              </div>
            }
          >
            <motion.div
              key={location.pathname}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 flex flex-col"
            >
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/login" element={<AuthPage key="auth-signin" initialMode="signin" />} />
              <Route path="/register" element={<AuthPage key="auth-signup" initialMode="signup" />} />
              <Route path="/forgot-password" element={<AuthPage key="auth-forgot" initialMode="forgot" />} />
              <Route path="/reset-password" element={<AuthPage key="auth-reset" initialMode="reset" />} />
              <Route path="/verify-email" element={<AuthPage key="auth-verify" initialMode="verify" />} />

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

              <Route path="/teacher/courses" element={<Navigate to="/teacher-studio" replace />} />

              <Route path="/institution/register" element={<InstitutionRegisterPage />} />

              <Route
                path="/admin"
                element={
                  <RoleGuard
                    allowedRoles={['PLATFORM_ADMIN']}
                    workspaceName="Platform Super Admin Console"
                    description="Create, approve, and suspend tenant organizations, manage platform administrators, and audit global compliance telemetry."
                  >
                    <AdminDashboard />
                  </RoleGuard>
                }
              />

              <Route
                path="/institution-admin"
                element={
                  <RoleGuard
                    allowedRoles={['INSTITUTION_ADMIN']}
                    workspaceName="Institution Admin Dashboard"
                    description="Dedicated workspace to manage your organization's instructors, students, enrollments, approvals, and custom branding."
                  >
                    <InstitutionAdminDashboard />
                  </RoleGuard>
                }
              />

              <Route
                path="/principal"
                element={
                  <RoleGuard
                    allowedRoles={['INSTITUTION_ADMIN']}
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

              <Route path="/verify/:code" element={<CertificateVerifyPage />} />
              <Route path="/verify-certificate" element={<CertificateVerifyPage />} />
              <Route path="/certificates/verify" element={<CertificateVerifyPage />} />
              <Route path="/certificates/verify/:code" element={<CertificateVerifyPage />} />
              <Route path="/get-certificate" element={<CertificateVerifyPage />} />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            </motion.div>
          </React.Suspense>
        </ErrorBoundary>
      </div>

      {!isDistractionFree && !isAuthPage && <Footer />}
    </div>
  );
};
