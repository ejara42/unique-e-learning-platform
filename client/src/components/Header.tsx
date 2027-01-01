import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { NotificationBell } from './NotificationBell';
import { Logo } from './Logo';
import { cn } from '../lib/utils';
import {
  Globe,
  LogIn,
  LogOut,
  LayoutDashboard,
  ChevronDown,
  Menu,
  X,
  Home,
  BookOpen,
  Sparkles,
  ArrowRight,
  Info,
  Mail,
  GraduationCap,
} from 'lucide-react';
import { ThemeToggle } from './ui';
import { LanguageCode } from '../i18n';

export const Header: React.FC = () => {
  const {
    currentPage,
    setCurrentPage,
    currentUser,
    logoutUser,
    toggleSidebar,
    language,
    setLanguage,
    t,
    isRTL,
  } = useApp();

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [announcementVisible, setAnnouncementVisible] = useState(() => {
    try {
      return sessionStorage.getItem('edusphere_announcement_dismissed') !== '1';
    } catch {
      return true;
    }
  });
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!langMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLangMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [langMenuOpen]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [moreMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [mobileMenuOpen]);

  const languages: Array<{ code: LanguageCode; label: string; native: string }> = [
    { code: 'en', label: 'English', native: 'English' },
    { code: 'am', label: 'Amharic', native: 'አማርኛ' },
    { code: 'om', label: 'Afaan Oromoo', native: 'Afaan Oromoo' },
    { code: 'ar', label: 'Arabic', native: 'العربية' },
    { code: 'fr', label: 'French', native: 'Français' },
  ];

  const currentLangObj = languages.find(l => l.code === language) || languages[0];

  const isDashboardPage = [
    'learner-dashboard',
    'my-courses',
    'teacher-studio',
    'admin-dashboard',
  ].includes(currentPage);

  const isInstructorUser = Boolean(
    currentUser &&
      (currentUser.activeRole === 'INSTRUCTOR' ||
        currentUser.authorizedRoles?.includes('INSTRUCTOR'))
  );
  const isAdminUser = Boolean(
    currentUser &&
      (currentUser.activeRole === 'ADMIN' || currentUser.activeRole === 'PLATFORM_ADMIN')
  );

  const navItems = [
    { key: 'home', label: t.home, icon: Home, isActive: currentPage === 'landing', action: () => setCurrentPage('landing') },
    {
      key: 'courses',
      label: t.courses,
      icon: BookOpen,
      isActive: currentPage === 'catalog' || currentPage === 'course-detail',
      action: () => {
        if (currentPage === 'landing') {
          document.getElementById('course-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          setCurrentPage('catalog');
        }
      },
    },
    ...(isAdminUser
      ? []
      : [
          isInstructorUser
            ? {
                key: 'instructor',
                label: 'Instructor',
                icon: GraduationCap,
                isActive: currentPage === 'teacher-studio',
                action: () => setCurrentPage('teacher-studio'),
              }
            : {
                key: 'teach',
                label: 'Teach',
                icon: GraduationCap,
                isActive: currentPage === 'teach',
                action: () => setCurrentPage('teach'),
              },
        ]),
    { key: 'about', label: 'About', icon: Info, isActive: currentPage === 'about', action: () => setCurrentPage('about') },
    { key: 'contact', label: 'Contact', icon: Mail, isActive: currentPage === 'contact', action: () => setCurrentPage('contact') },
  ];

  const navItemClass = (isActive: boolean) =>
    cn(
      'group relative inline-flex items-center gap-1.5 px-3 xl:px-3.5 py-2 text-[14px] xl:text-[14.5px] font-display font-semibold tracking-[-0.01em] transition-colors duration-200 cursor-pointer whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-xl',
      isActive
        ? 'text-blue-700 dark:text-sky-300 bg-blue-50/90 dark:bg-blue-500/15'
        : 'text-slate-700 dark:text-slate-200 bg-transparent hover:bg-blue-50/75 dark:hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-sky-300'
    );

  const inlineMdItems = navItems.slice(0, 2);
  const lgExtraItems = navItems.slice(2);
  const isSecondaryActive = lgExtraItems.some((item) => item.isActive);

  const getDashboardPageForUser = () => {
    if (!currentUser) return 'login' as const;
    if (currentUser.activeRole === 'ADMIN' || currentUser.activeRole === 'PLATFORM_ADMIN') {
      return 'admin-dashboard' as const;
    }
    if (currentUser.activeRole === 'INSTRUCTOR') {
      return 'teacher-studio' as const;
    }
    return 'learner-dashboard' as const;
  };

  const getDashboardLabel = () => {
    if (!currentUser) return t.myDashboard;
    if (currentUser.activeRole === 'ADMIN' || currentUser.activeRole === 'PLATFORM_ADMIN') return 'Admin Console';
    if (currentUser.activeRole === 'INSTRUCTOR') return 'Studio';
    return t.myDashboard;
  };

  return (
    <header className="sticky top-0 z-[100] font-sans bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors duration-200">
      <a
        href="#main-content"
        className="skip-link"
        onClick={() => {
          const mainElement = document.getElementById('main-content');
          if (mainElement) {
            mainElement.tabIndex = -1;
            mainElement.focus();
          }
        }}
      >
        Skip to content
      </a>

      {/* Slim Dismissible Marketplace Announcement Bar */}
      {announcementVisible && !isDashboardPage && (
        <div className="w-full bg-[#172554] text-white border-b border-white/10">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-8 py-2 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#14B8A6]/20 border border-[#14B8A6]/40 text-[#5EEAD4] text-[10px] font-bold uppercase tracking-wider shrink-0">
                New
              </span>
              <span className="text-slate-100 truncate">
                Earn verifiable certificates with QR verification &amp; one-click LinkedIn sharing.
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage('catalog')}
                className="hidden md:inline-flex items-center gap-1 text-[#5EEAD4] hover:text-white font-semibold underline underline-offset-2 bg-transparent border-0 p-0 cursor-pointer shrink-0"
              >
                Explore courses
                <ArrowRight size={12} />
              </button>
            </div>
            <button
              type="button"
              aria-label="Dismiss announcement"
              onClick={() => {
                setAnnouncementVisible(false);
                try {
                  sessionStorage.setItem('edusphere_announcement_dismissed', '1');
                } catch {
                  // Ignore storage errors
                }
              }}
              className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 bg-transparent border-0 cursor-pointer shrink-0"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Main 3-Zone Responsive Marketplace Navigation */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-8 h-16 flex items-center justify-between gap-2 md:gap-4 min-w-0">
        {/* Left: Brand Logo & Title */}
        <button
          type="button"
          aria-label="Go to the home page"
          onClick={() => setCurrentPage('landing')}
          className="group flex items-center gap-2.5 bg-transparent border-0 p-0 cursor-pointer text-left shrink-0 min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-xl"
        >
          <Logo size={34} className="transition-transform duration-200 group-hover:scale-105 shrink-0" />
          <div className="min-w-0">
            <div className="text-slate-950 dark:text-white font-display font-extrabold text-base sm:text-lg xl:text-xl tracking-tight leading-none flex items-center gap-1 truncate">
              <span>Edu</span>
              <span className="gradient-text-brand font-extrabold">Sphere</span>
            </div>
            <div className="hidden 2xl:block text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider mt-0.5 truncate max-w-[240px]">
              Learn. Teach. Grow.
            </div>
          </div>
        </button>

        {/* Center-Left Desktop Navigation Links */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1 lg:gap-1.5 md:ml-3 lg:ml-6 flex-1 min-w-0">
          {inlineMdItems.map(({ key, label, icon: Icon, isActive, action }) => (
            <button
              key={key}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={action}
              className={navItemClass(isActive)}
            >
              <Icon size={15} className="shrink-0 transition-transform duration-200 group-hover:scale-105" />
              <span>{label}</span>
              {isActive && (
                <motion.span
                  layoutId="header-active-nav"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute bottom-0 inset-x-3 h-[2px] bg-blue-600 dark:bg-sky-400 rounded-full"
                  aria-hidden="true"
                />
              )}
            </button>
          ))}

          {lgExtraItems.map(({ key, label, icon: Icon, isActive, action }) => (
            <button
              key={key}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={action}
              className={cn('hidden lg:inline-flex', navItemClass(isActive))}
            >
              <Icon size={15} className="shrink-0 transition-transform duration-200 group-hover:scale-105" />
              <span>{label}</span>
              {isActive && (
                <motion.span
                  layoutId="header-active-nav"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute bottom-0 inset-x-3 h-[2px] bg-blue-600 dark:bg-sky-400 rounded-full"
                  aria-hidden="true"
                />
              )}
            </button>
          ))}

          {/* Responsive "More" Dropdown for md (768px–1023px) */}
          <div ref={moreMenuRef} className="relative lg:hidden">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={moreMenuOpen}
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              className={navItemClass(isSecondaryActive || moreMenuOpen)}
            >
              <span>More</span>
              <ChevronDown size={14} className={cn('transition-transform duration-200', moreMenuOpen && 'rotate-180')} />
            </button>

            <AnimatePresence>
              {moreMenuOpen && (
                <motion.div
                  role="menu"
                  aria-label="Additional navigation links"
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.97 }}
                  transition={{ duration: 0.16 }}
                  className={cn(
                    'absolute top-full mt-2 w-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1.5 shadow-xl z-[200]',
                    isRTL ? 'left-0' : 'right-0'
                  )}
                >
                  {lgExtraItems.map(({ key, label, icon: Icon, isActive, action }) => (
                    <button
                      key={`more-${key}`}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        action();
                        setMoreMenuOpen(false);
                      }}
                      className={cn(
                        'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors duration-150 cursor-pointer text-left',
                        isActive
                          ? 'bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-sky-300 font-bold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-blue-50/80 dark:hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-sky-300'
                      )}
                    >
                      <Icon size={15} className="shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </nav>

        {/* Right Desktop Language, Theme & Authentication Zone */}
        <div className="hidden md:flex items-center gap-2 shrink-0">
          <div ref={langMenuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={langMenuOpen}
              aria-label={`Select language. Current language is ${currentLangObj.label}`}
              onClick={() => setLangMenuOpen(!langMenuOpen)}
              className="inline-flex items-center gap-1.5 bg-slate-50 dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-500/15 border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-700 dark:text-slate-200 px-2.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors duration-200 whitespace-nowrap"
            >
              <Globe size={13} className="text-blue-600 dark:text-sky-400 shrink-0" />
              <span className="hidden xl:inline">{currentLangObj.native}</span>
              <ChevronDown size={12} className={cn('transition-transform duration-150 shrink-0', langMenuOpen && 'rotate-180')} />
            </button>

            <AnimatePresence>
              {langMenuOpen && (
                <motion.div
                  role="menu"
                  aria-label="Language selection"
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className={cn(
                    'absolute top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1 min-w-[165px] shadow-xl z-[200]',
                    isRTL ? 'left-0' : 'right-0'
                  )}
                >
                  {languages.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={language === l.code}
                      aria-label={`Switch language to ${l.label}`}
                      onClick={() => {
                        setLanguage(l.code);
                        setLangMenuOpen(false);
                      }}
                      className={cn(
                        'w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors duration-150 cursor-pointer',
                        language === l.code
                          ? 'bg-blue-600 text-white font-bold'
                          : 'text-slate-700 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-blue-500/20 font-medium',
                        isRTL ? 'text-right' : 'text-left'
                      )}
                    >
                      <span>{l.native}</span>
                      <span className="text-[11px] opacity-75">{l.label}</span>
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <ThemeToggle variant="icon" />

          {currentUser ? (
            <div className="flex items-center gap-2 shrink-0">
              <NotificationBell />
              <div className="hidden 2xl:flex items-center gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 pl-1.5 pr-3 py-1 rounded-full">
                <div className="w-7 h-7 rounded-full bg-[#102B50] dark:bg-blue-600 text-white flex items-center justify-center text-xs font-bold">
                  {(currentUser.fullName || 'U').charAt(0)}
                </div>
                <div className={isRTL ? 'text-right' : 'text-left'}>
                  <div className="font-bold text-xs text-slate-900 dark:text-slate-100 leading-tight max-w-[130px] truncate">
                    {currentUser.fullName}
                  </div>
                  <div className="text-[10px] text-blue-700 dark:text-sky-400 font-semibold tracking-wide">
                    {currentUser.activeRole.replace('_', ' ')}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage(getDashboardPageForUser())}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.985] text-white text-sm font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LayoutDashboard size={15} className="shrink-0" />
                <span>{getDashboardLabel()}</span>
              </button>

              <button
                type="button"
                onClick={logoutUser}
                title={t.logout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-blue-50/75 dark:hover:bg-blue-500/15 hover:border-blue-500 dark:hover:border-sky-400 text-slate-700 dark:text-slate-100 hover:text-blue-700 dark:hover:text-sky-300 text-sm font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shadow-xs shrink-0"
              >
                <LogOut size={15} className="shrink-0" />
                <span className="hidden xl:inline">{t.logout}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCurrentPage('login')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-blue-50/80 dark:hover:bg-blue-500/15 hover:border-blue-500 dark:hover:border-sky-400 text-slate-800 dark:text-slate-100 hover:text-blue-700 dark:hover:text-sky-300 text-sm font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shadow-xs shrink-0"
              >
                <LogIn size={15} className="shrink-0" />
                <span>{t.signIn}</span>
              </button>

              <button
                type="button"
                onClick={() => setCurrentPage('register')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.985] text-white text-sm font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Sign Up</span>
                <ArrowRight size={15} className="shrink-0" />
              </button>
            </div>
          )}
        </div>

        {/* Mobile Action Controls */}
        <div className="flex md:hidden items-center gap-1.5 shrink-0">
          <ThemeToggle variant="compact" />
          {isDashboardPage && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Toggle workspace sidebar"
              className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl px-2.5 sm:px-3 py-2 shadow-xs transition-colors cursor-pointer"
            >
              <Menu size={16} />
              <span className="hidden min-[380px]:inline">Workspace</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation-menu"
            className="p-2 rounded-xl text-slate-900 dark:text-white hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer inline-flex items-center justify-center"
          >
            <motion.span
              key={mobileMenuOpen ? 'close' : 'open'}
              initial={{ opacity: 0, rotate: -45 }}
              animate={{ opacity: 1, rotate: 0 }}
              transition={{ duration: 0.16 }}
              className="inline-flex"
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </motion.span>
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation Menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            ref={mobileMenuRef}
            id="mobile-navigation-menu"
            role="navigation"
            aria-label="Mobile navigation menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 shadow-xl flex flex-col gap-2 overflow-hidden"
          >
            {isDashboardPage && (
              <button
                type="button"
                onClick={() => {
                  toggleSidebar();
                  setMobileMenuOpen(false);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <LayoutDashboard size={18} />
                <span>Open Workspace Sidebar</span>
              </button>
            )}

            {navItems.map(({ key, label, icon: Icon, isActive, action }) => (
              <button
                key={`mobile-${key}`}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  action();
                  setMobileMenuOpen(false);
                }}
                className={cn(
                  'w-full min-h-[44px] flex items-center justify-between gap-2.5 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer',
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/40 text-blue-700 dark:text-sky-300 font-bold'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-blue-50/70 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                )}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon size={18} className={isActive ? 'text-blue-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'} />
                  <span>{label}</span>
                </span>
                {isActive && <span className="w-2 h-2 rounded-full bg-blue-600 dark:bg-sky-400" />}
              </button>
            ))}

            {/* Quick Language Switcher Pills on Mobile */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 pb-1">
              {languages.map((l) => (
                <button
                  key={`m-lang-${l.code}`}
                  type="button"
                  onClick={() => setLanguage(l.code)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                    language === l.code
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                  )}
                >
                  {l.native}
                </button>
              ))}
            </div>

            <div className="h-px bg-slate-200 dark:bg-slate-800 my-1" />

            {currentUser ? (
              <div className="flex flex-col gap-2.5">
                <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                  <div className="font-extrabold text-sm text-slate-900 dark:text-white">{currentUser.fullName}</div>
                  <div className="text-xs text-blue-700 dark:text-sky-400 font-bold">{currentUser.activeRole}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPage(getDashboardPageForUser());
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-sm shadow-sm cursor-pointer"
                >
                  <LayoutDashboard size={18} />
                  <span>{getDashboardLabel()}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logoutUser();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold text-sm cursor-pointer"
                >
                  <LogOut size={18} />
                  <span>{t.logout}</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPage('login');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-semibold text-base cursor-pointer shadow-xs"
                >
                  <LogIn size={18} />
                  <span>{t.signIn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPage('register');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-base shadow-sm cursor-pointer"
                >
                  <Sparkles size={18} />
                  <span>Sign Up</span>
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
