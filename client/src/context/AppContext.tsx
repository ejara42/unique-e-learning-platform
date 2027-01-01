import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { IUser, UserRole } from '../types';
import { api } from '../api';
import { LanguageCode, translations, TranslationDict } from '../i18n';

export type AppPage =
  | 'landing'
  | 'catalog'
  | 'teach'
  | 'about'
  | 'contact'
  | 'login'
  | 'register'
  | 'learner-dashboard'
  | 'course-detail'
  | 'my-courses'
  | 'teacher-studio'
  | 'admin-dashboard'
  | 'live-classroom'
  | 'lesson-player'
  | 'exam-player';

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
  activeLiveSessionId: string | null;
  setActiveLiveSessionId: (id: string | null) => void;

  // Unified Marketplace Authentication
  loginUser: (email: string, pass: string, nextPath?: string) => Promise<void>;
  registerUser: (fullName: string, email: string, pass: string, nextPath?: string) => Promise<void>;
  switchUserRole: (role: UserRole) => Promise<void>;
  logoutUser: () => void;

  // Navigation shortcuts
  openCourse: (courseId: string) => void;
  openLesson: (lessonId: string, courseId?: string) => void;
  startExam: (assessmentId: string) => void;
  openLiveClass: (sessionId: string) => void;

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

  navigate: (path: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const pageToPath = (
  page: AppPage,
  context: { selectedCourseId: string | null; selectedLessonId: string | null; selectedAssessmentId: string | null }
): string => {
  switch (page) {
    case 'landing':
      return '/';
    case 'catalog':
      return '/courses';
    case 'teach':
      return '/teach';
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
    case 'admin-dashboard':
      return '/admin';
    case 'live-classroom':
      return '/live-classroom';
    case 'lesson-player':
      return context.selectedLessonId ? `/lessons/${context.selectedLessonId}` : '/lessons';
    case 'exam-player':
      return context.selectedAssessmentId ? `/exams/${context.selectedAssessmentId}` : '/exams';
    default:
      return '/';
  }
};

const pathToPage = (pathname: string): AppPage => {
  if (pathname === '/about') return 'about';
  if (pathname === '/teach') return 'teach';
  if (pathname === '/contact') return 'contact';
  if (pathname === '/login') return 'login';
  if (pathname === '/register') return 'register';
  if (pathname === '/dashboard') return 'learner-dashboard';
  if (pathname === '/courses') return 'catalog';
  if (pathname.startsWith('/courses/')) return 'course-detail';
  if (pathname === '/my-courses') return 'my-courses';
  if (pathname === '/teacher-studio') return 'teacher-studio';
  if (pathname === '/admin') return 'admin-dashboard';
  if (pathname === '/live-classroom') return 'live-classroom';
  if (pathname.startsWith('/lessons/')) return 'lesson-player';
  if (pathname.startsWith('/exams/')) return 'exam-player';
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
  const [activeLiveSessionId, setActiveLiveSessionId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const sessionEpochRef = useRef<number>(0);
  const toggleSidebar = () => setSidebarOpen(prev => !prev);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.style.removeProperty('--tenant-primary');
      document.documentElement.style.removeProperty('--tenant-secondary');
      document.title = 'EduSphere — Online Learning Marketplace';
    }
  }, []);

  useEffect(() => {
    const nextPage = pathToPage(location.pathname);
    setCurrentPageState(prev => (prev !== nextPage ? nextPage : prev));
    setSidebarOpen(false);
  }, [location.pathname]);

  const [language, setLanguageState] = useState<LanguageCode>('en');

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

    const savedLang = localStorage.getItem('edusphere_lang') as LanguageCode;
    if (savedLang && translations[savedLang]) {
      setLanguageState(savedLang);
      document.documentElement.dir = savedLang === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.lang = savedLang;
    }

    const handleUnauthorized = () => {
      setCurrentUser(null);
    };
    window.addEventListener('edusphere:unauthorized', handleUnauthorized);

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

    return () => {
      window.removeEventListener('edusphere:unauthorized', handleUnauthorized);
    };
  }, []);

  const setLanguage = (lang: LanguageCode) => {
    setLanguageState(lang);
    localStorage.setItem('edusphere_lang', lang);
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  };

  const isRTL = language === 'ar';

  const routeByUserRole = (role: UserRole) => {
    if (role === 'ADMIN' || role === 'PLATFORM_ADMIN') {
      setCurrentPage('admin-dashboard');
    } else if (role === 'INSTRUCTOR') {
      setCurrentPage('teacher-studio');
    } else {
      setCurrentPage('learner-dashboard');
    }
  };

  const isSafeInternalPath = (value?: string): value is string => {
    if (!value) return false;
    const trimmed = value.trim();
    return trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('://');
  };

  const loginUser = async (email: string, pass: string, nextPath?: string) => {
    const res = await api.login(email, pass);
    sessionEpochRef.current += 1;
    setCurrentUser(res.user);
    if (isSafeInternalPath(nextPath)) {
      const targetPage = pathToPage(nextPath.split('?')[0]);
      setCurrentPageState(targetPage);
      navigate(nextPath);
      return;
    }

    const activeRole = res.user.activeRole;
    const isAdmin = activeRole === 'ADMIN' || activeRole === 'PLATFORM_ADMIN';
    const isInstructor =
      activeRole === 'INSTRUCTOR' ||
      Boolean(res.user.authorizedRoles?.includes('INSTRUCTOR'));

    if (!isAdmin && !isInstructor && typeof api.getMyInstructorApplication === 'function') {
      try {
        const appRes = await api.getMyInstructorApplication();
        if (
          appRes?.application?.status === 'PENDING' ||
          appRes?.application?.status === 'REJECTED'
        ) {
          setCurrentPage('teach');
          return;
        }
      } catch {
        // Fallback to standard role routing if status lookup fails
      }
    }

    routeByUserRole(res.user.activeRole);
  };

  const registerUser = async (fullName: string, email: string, pass: string, nextPath?: string) => {
    const res = await api.register(fullName, email, pass);
    sessionEpochRef.current += 1;
    setCurrentUser(res.user);
    if (isSafeInternalPath(nextPath)) {
      const targetPage = pathToPage(nextPath.split('?')[0]);
      setCurrentPageState(targetPage);
      navigate(nextPath);
      return;
    }
    setCurrentPage('learner-dashboard');
  };

  const switchUserRole = async (role: UserRole) => {
    if (!currentUser) return;
    try {
      const res = await api.switchRole(role);
      sessionEpochRef.current += 1;
      setCurrentUser(res.user);
      routeByUserRole(res.user.activeRole);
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
    });

    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const logoutUser = () => {
    sessionEpochRef.current += 1;
    void api.logout().catch(error => console.error('Failed to invalidate the server session during logout:', error));
    setCurrentUser(null);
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
