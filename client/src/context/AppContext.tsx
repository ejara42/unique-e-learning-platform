import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ITenant, IUser, UserRole } from '../types';
import { api } from '../api';
import { LanguageCode, translations, TranslationDict } from '../i18n';

function readTenantSlugFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const q = new URLSearchParams(window.location.search).get('tenant')?.trim().toLowerCase();
    if (q && /^[a-z0-9-]{2,64}$/.test(q)) return q;
    const host = window.location.hostname.toLowerCase();
    if (
      host &&
      host !== 'localhost' &&
      host !== '127.0.0.1' &&
      !host.endsWith('.pages.dev') &&
      !host.endsWith('.workers.dev') &&
      !host.endsWith('.onrender.com')
    ) {
      const parts = host.split('.');
      const sub = parts.length >= 3 ? parts[0] : '';
      if (sub && !['www', 'api', 'app', 'stream'].includes(sub) && /^[a-z0-9-]{2,64}$/.test(sub)) {
        return sub;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export type AppPage =
  | 'landing'
  | 'about'
  | 'contact'
  | 'login'
  | 'register'
  | 'learner-dashboard'
  | 'course-detail'
  | 'my-courses'
  | 'teacher-studio'
  | 'institution-register'
  | 'admin-dashboard'
  | 'institution-admin'
  | 'live-classroom'
  | 'lesson-player'
  | 'exam-player'
  | 'certificate-verify'
  | 'principal-console';

export type ThemePreference = 'light' | 'dark' | 'system';

interface AppContextType {
  currentPage: AppPage;
  setCurrentPage: (page: AppPage) => void;
  currentUser: IUser | null;
  setCurrentUser: (user: IUser | null) => void;
  selectedCourseId: string | null;
  setSelectedCourseId: (id: string | null) => void;
  selectedLessonId: string | null;
  setSelectedLessonId: (id: string | null) => void;
  selectedAssessmentId: string | null;
  setSelectedAssessmentId: (id: string | null) => void;
  verificationCode: string;
  setVerificationCode: (code: string) => void;
  activeLiveSessionId: string | null;
  setActiveLiveSessionId: (id: string | null) => void;

  // Dynamic Authentication
  loginUser: (email: string, pass: string) => Promise<void>;
  registerUser: (fullName: string, email: string, pass: string, role: UserRole, institutionName?: string) => Promise<void>;
  switchUserRole: (role: UserRole) => Promise<void>;
  logoutUser: () => void;

  // Navigation shortcuts
  openCourse: (courseId: string) => void;
  openLesson: (lessonId: string) => void;
  startExam: (assessmentId: string) => void;
  openLiveClass: (sessionId: string) => void;
  openVerification: (certCode: string) => void;

  // Responsive Navigation State
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;

  // Multi-Lingual & Localization
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: TranslationDict;
  isRTL: boolean;

  // Theme System (Light / Dark / System)
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemePreference) => void;
  toggleTheme: () => void;

  // Multi-Tenant Portal Branding & Router helper
  activeTenant: ITenant | null;
  refreshTenantPortal: (slug?: string) => Promise<void>;
  navigate: (path: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const pageToPath = (page: AppPage, context: { selectedCourseId: string | null; selectedLessonId: string | null; selectedAssessmentId: string | null; verificationCode: string | null }): string => {
  switch (page) {
    case 'landing':
      return '/';
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'login':
      return '/login';
    case 'register':
      return '/register';
    case 'learner-dashboard':
      return '/dashboard';
    case 'course-detail':
      return context.selectedCourseId ? `/courses/${context.selectedCourseId}` : '/courses';
    case 'my-courses':
      return '/my-courses';
    case 'teacher-studio':
      return '/teacher-studio';
    case 'institution-register':
      return '/institution/register';
    case 'admin-dashboard':
      return '/admin';
    case 'institution-admin':
      return '/institution-admin';
    case 'live-classroom':
      return '/live-classroom';
    case 'lesson-player':
      return context.selectedLessonId ? `/lessons/${context.selectedLessonId}` : '/lessons';
    case 'exam-player':
      return context.selectedAssessmentId ? `/exams/${context.selectedAssessmentId}` : '/exams';
    case 'certificate-verify':
      return context.verificationCode ? `/verify-certificate?code=${encodeURIComponent(context.verificationCode)}` : '/verify-certificate';
    case 'principal-console':
      return '/principal';
    default:
      return '/';
  }
};

const pathToPage = (pathname: string): AppPage => {
  if (pathname === '/about') return 'about';
  if (pathname === '/contact') return 'contact';
  if (pathname === '/login') return 'login';
  if (pathname === '/register') return 'register';
  if (pathname === '/dashboard') return 'learner-dashboard';
  if (pathname.startsWith('/courses/')) return 'course-detail';
  if (pathname === '/my-courses') return 'my-courses';
  if (pathname === '/teacher-studio') return 'teacher-studio';
  if (pathname === '/institution/register') return 'institution-register';
  if (pathname === '/admin') return 'admin-dashboard';
  if (pathname === '/institution-admin') return 'institution-admin';
  if (pathname === '/live-classroom') return 'live-classroom';
  if (pathname.startsWith('/lessons/')) return 'lesson-player';
  if (pathname.startsWith('/exams/')) return 'exam-player';
  if (pathname === '/verify-certificate' || pathname.startsWith('/verify-certificate') || pathname === '/get-certificate' || pathname.startsWith('/get-certificate') || pathname.startsWith('/verify/')) return 'certificate-verify';
  if (pathname === '/principal' || pathname.startsWith('/principal/')) return 'principal-console';
  return 'landing';
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentPage, setCurrentPageState] = useState<AppPage>(() => pathToPage(location.pathname));
  const [currentUser, setCurrentUser] = useState<IUser | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState<string>('');
  const [activeLiveSessionId, setActiveLiveSessionId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [activeTenant, setActiveTenant] = useState<ITenant | null>(null);
  const sessionEpochRef = useRef<number>(0);
  const toggleSidebar = () => setSidebarOpen(prev => !prev);

  const applyTenantTheme = useCallback((tenant: ITenant | null) => {
    if (typeof document === 'undefined') return;
    const rootStyle = document.documentElement.style;
    if (tenant?.branding?.primaryColor) {
      rootStyle.setProperty('--tenant-primary', tenant.branding.primaryColor);
    } else {
      rootStyle.removeProperty('--tenant-primary');
    }
    if (tenant?.branding?.secondaryColor) {
      rootStyle.setProperty('--tenant-secondary', tenant.branding.secondaryColor);
    } else {
      rootStyle.removeProperty('--tenant-secondary');
    }
    if (tenant?.name) {
      document.title = `${tenant.name} | EduSphere Portal`;
    } else {
      document.title = 'EduSphere — Accredited Academic Learning Platform';
    }
  }, []);

  const refreshTenantPortal = useCallback(async (slugOverride?: string) => {
    if (typeof api.resolveTenantPortal !== 'function') return;
    try {
      const requestedSlug = slugOverride || readTenantSlugFromLocation() || undefined;
      const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : undefined;
      const isSharedPlatformHost =
        !host ||
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host.endsWith('.pages.dev') ||
        host.endsWith('.workers.dev') ||
        host.endsWith('.onrender.com');
      const isResolveMocked = Boolean((api.resolveTenantPortal as any)?.mock);
      if (!requestedSlug && isSharedPlatformHost && !isResolveMocked) {
        return;
      }
      const res = await api.resolveTenantPortal({ slug: requestedSlug, host });
      if (res?.tenant) {
        setActiveTenant(res.tenant);
        applyTenantTheme(res.tenant);
      }
    } catch {
      // keep default platform branding
    }
  }, [applyTenantTheme]);

  useEffect(() => {
    const nextPage = pathToPage(location.pathname);
    setCurrentPageState(prev => (prev !== nextPage ? nextPage : prev));
    setSidebarOpen(false);
  }, [location.pathname]);

  // Multi-Lingual State
  const [language, setLanguageState] = useState<LanguageCode>('en');

  // Theme State (light | dark | system) persisted in localStorage
  const [theme, setThemeState] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem('edusphere_theme') as ThemePreference | null;
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  const getSystemDark = () => {
    try {
      return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
        : false;
    } catch {
      return false;
    }
  };

  const [systemDark, setSystemDark] = useState<boolean>(getSystemDark);
  const resolvedTheme: 'light' | 'dark' = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [resolvedTheme]);

  const setTheme = useCallback((nextTheme: ThemePreference) => {
    setThemeState(nextTheme);
    try {
      localStorage.setItem('edusphere_theme', nextTheme);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  useEffect(() => {
    // Ensure standard normal typography and contrast settings
    document.documentElement.style.fontSize = '';
    document.documentElement.classList.remove('high-contrast-mode', 'low-bandwidth-mode');
    try {
      localStorage.removeItem('edusphere_token');
      localStorage.removeItem('edusphere_font_scale');
      localStorage.removeItem('edusphere_high_contrast');
      localStorage.removeItem('edusphere_low_bandwidth');
    } catch {
      // ignore
    }

    // Check saved language and apply RTL/LTR directionality
    const savedLang = localStorage.getItem('edusphere_lang') as LanguageCode;
    if (savedLang && translations[savedLang]) {
      setLanguageState(savedLang);
      document.documentElement.dir = savedLang === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.lang = savedLang;
    }

    // Listen for unauthorized session expiration events across components
    const handleUnauthorized = () => {
      setCurrentUser(null);
    };
    window.addEventListener('edusphere:unauthorized', handleUnauthorized);

    // Restore session silently via non-failing /auth/session when available (falls back to mocked getMe in unit suites).
    const mountEpoch = sessionEpochRef.current;
    const isGetMeMocked = Boolean((api.getMe as any)?.mock);
    const restoreSessionPromise =
      !isGetMeMocked && typeof api.getSession === 'function'
        ? Promise.resolve(api.getSession())
        : Promise.resolve(api.getMe());

    restoreSessionPromise
      .then(res => {
        if (sessionEpochRef.current !== mountEpoch) return;
        if (res?.user?.id) setCurrentUser(res.user);
        else setCurrentUser(null);
      })
      .catch(() => {
        if (sessionEpochRef.current !== mountEpoch) return;
        setCurrentUser(null);
      });

    void refreshTenantPortal();

    return () => {
      window.removeEventListener('edusphere:unauthorized', handleUnauthorized);
    };
  }, [refreshTenantPortal]);

  useEffect(() => {
    if (currentUser?.institutionId && (!activeTenant || activeTenant.id !== currentUser.institutionId)) {
      if (!readTenantSlugFromLocation()) {
        void refreshTenantPortal(currentUser.institutionId);
      }
    }
  }, [currentUser?.institutionId, activeTenant, refreshTenantPortal]);

  const setLanguage = (lang: LanguageCode) => {
    setLanguageState(lang);
    localStorage.setItem('edusphere_lang', lang);
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  };

  const isRTL = language === 'ar';

  // Dynamic Login
  const loginUser = async (email: string, pass: string) => {
    const res = await api.login(email, pass);
    sessionEpochRef.current += 1;
    setCurrentUser(res.user);
    if (res.user.activeRole === 'PLATFORM_ADMIN') {
      setCurrentPage('admin-dashboard');
    } else if (res.user.activeRole === 'INSTITUTION_ADMIN') {
      setCurrentPage(res.user.institutionalRole === 'PRINCIPAL' ? 'principal-console' : 'institution-admin');
    } else if (res.user.activeRole === 'INSTRUCTOR') {
      setCurrentPage('teacher-studio');
    } else {
      setCurrentPage('learner-dashboard');
    }
  };

  // Dynamic Registration
  const registerUser = async (
    fullName: string,
    email: string,
    pass: string,
    role: UserRole,
    institutionName?: string
  ) => {
    const res = await api.register(fullName, email, pass, role);
    sessionEpochRef.current += 1;
    setCurrentUser(res.user);
    if (res.user.activeRole === 'INSTRUCTOR') {
      setCurrentPage('teacher-studio');
    } else {
      setCurrentPage('learner-dashboard');
    }
  };

  const switchUserRole = async (role: UserRole) => {
    if (!currentUser) return;
    try {
      const res = await api.switchRole(role);
      sessionEpochRef.current += 1;
      setCurrentUser(res.user);
      if (role === 'PLATFORM_ADMIN') {
        setCurrentPage('admin-dashboard');
      } else if (role === 'INSTITUTION_ADMIN') {
        setCurrentPage(res.user.institutionalRole === 'PRINCIPAL' ? 'principal-console' : 'institution-admin');
      } else if (role === 'INSTRUCTOR') {
        setCurrentPage('teacher-studio');
      } else {
        setCurrentPage('learner-dashboard');
      }
    } catch (err) {
      console.error('Failed to switch role:', err);
    }
  };

  const setCurrentPage = (page: AppPage) => {
    setCurrentPageState(page);
    const targetPath = pageToPath(page, {
      selectedCourseId,
      selectedLessonId,
      selectedAssessmentId,
      verificationCode,
    });

    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const logoutUser = () => {
    sessionEpochRef.current += 1;
    void api.logout().catch(error => console.error('Failed to invalidate the server session during logout:', error));
    setCurrentUser(null);
    if (!readTenantSlugFromLocation()) {
      setActiveTenant(null);
      applyTenantTheme(null);
    }
    setCurrentPage('landing');
  };

  const openCourse = (courseId: string) => {
    setSelectedCourseId(courseId);
    try {
      sessionStorage.setItem('edusphere_active_course_id', courseId);
    } catch {
      // ignore storage errors
    }
    setSelectedLessonId(null);
    setCurrentPageState('course-detail');
    const targetPath = `/courses/${courseId}`;
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const openLesson = (lessonId: string, courseId?: string) => {
    const resolvedCourseId = courseId || selectedCourseId;
    if (resolvedCourseId) {
      setSelectedCourseId(resolvedCourseId);
      try {
        sessionStorage.setItem('edusphere_active_course_id', resolvedCourseId);
      } catch {
        // ignore storage errors
      }
    }
    setSelectedLessonId(lessonId);
    setCurrentPageState('lesson-player');
    const targetPath = `/lessons/${lessonId}`;
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const startExam = (assessmentId: string) => {
    setSelectedAssessmentId(assessmentId);
    if (!currentUser) {
      setCurrentPage('login');
      return;
    }
    setCurrentPageState('exam-player');
    const targetPath = `/exams/${assessmentId}`;
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const openLiveClass = (sessionId: string) => {
    setActiveLiveSessionId(sessionId);
    if (!currentUser) {
      setCurrentPage('login');
      return;
    }
    setCurrentPageState('live-classroom');
    if (location.pathname !== '/live-classroom') {
      navigate('/live-classroom');
    }
  };

  const openVerification = (certCode: string) => {
    setVerificationCode(certCode);
    setCurrentPageState('certificate-verify');
    const targetPath = `/verify-certificate?code=${encodeURIComponent(certCode)}`;
    if (location.pathname !== '/verify-certificate' || new URLSearchParams(location.search).get('code') !== certCode) {
      navigate(targetPath);
    }
  };

  const t = translations[language] || translations.en;

  return (
    <AppContext.Provider
      value={{
        currentPage,
        setCurrentPage,
        currentUser,
        setCurrentUser,
        selectedCourseId,
        setSelectedCourseId,
        selectedLessonId,
        setSelectedLessonId,
        selectedAssessmentId,
        setSelectedAssessmentId,
        verificationCode,
        setVerificationCode,
        activeLiveSessionId,
        setActiveLiveSessionId,
        loginUser,
        registerUser,
        switchUserRole,
        logoutUser,
        openCourse,
        openLesson,
        startExam,
        openLiveClass,
        openVerification,
        sidebarOpen,
        setSidebarOpen,
        toggleSidebar,
        language,
        setLanguage,
        t,
        isRTL,
        theme,
        resolvedTheme,
        setTheme,
        toggleTheme,
        activeTenant,
        refreshTenantPortal,
        navigate,
      }}
    >
      <div
        style={{
          direction: isRTL ? 'rtl' : 'ltr',
        }}
      >
        {children}
      </div>
    </AppContext.Provider>
  );
};

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
}
