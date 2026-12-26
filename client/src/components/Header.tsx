import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { NotificationBell } from './NotificationBell';
import { Logo } from './Logo';
import { MinistryLogo } from './MinistryLogo';
import { cn } from '../lib/utils';
import {
  Globe,
  Phone,
  LogIn,
  LogOut,
  LayoutDashboard,
  Building2,
  ChevronDown,
  Menu,
  X,
  Home,
  BookOpen,
  Sparkles,
  ArrowRight,
  Award,
  Search
} from 'lucide-react';
import { openCommandPalette } from './CommandPalette';
import { ThemeToggle } from './ui';
import { LanguageCode } from '../i18n';

export const Header: React.FC = () => {
  const {
    currentPage,
    setCurrentPage,
    currentUser,
    logoutUser,
    openVerification,
    sidebarOpen,
    toggleSidebar,
    language,
    setLanguage,
    t,
    isRTL,
    activeTenant,
  } = useApp();

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [tenantLogoError, setTenantLogoError] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTenantLogoError(false);
  }, [activeTenant?.branding?.logoUrl]);

  useEffect(() => {
    if (!langMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLangMenuOpen(false);
      }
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
      if (event.key === 'Escape') {
        setMoreMenuOpen(false);
      }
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
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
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
    'institution-admin',
    'principal-console',
    'institution-register',
  ].includes(currentPage);

  const navItems = [
    { key: 'home', label: t.home, icon: Home, isActive: currentPage === 'landing', action: () => setCurrentPage('landing') },
    {
      key: 'courses',
      label: t.courses,
      icon: BookOpen,
      isActive: currentPage === 'course-detail',
      action: () => {
        setCurrentPage('landing');
        window.setTimeout(() => {
          document.getElementById('course-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      },
    },
    { key: 'institutions', label: t.institutions, icon: Building2, isActive: currentPage === 'institution-register', action: () => setCurrentPage('institution-register') },
    { key: 'verify', label: t.getCertificate || 'Get Certificate', icon: Award, isActive: currentPage === 'certificate-verify', action: () => openVerification('') },
  ];

  const navItemClass = (isActive: boolean) =>
    cn(
      'relative inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-2 text-xs xl:text-sm transition-all duration-200 cursor-pointer whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 rounded-xl',
      isActive
        ? 'font-bold text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-500/15 after:absolute after:bottom-0 after:inset-x-2.5 after:h-[2px] after:bg-orange-600 dark:after:bg-orange-400 after:rounded-full'
        : 'font-semibold text-slate-700 dark:text-slate-200 bg-transparent hover:bg-orange-50/80 dark:hover:bg-orange-500/15 hover:text-orange-600 dark:hover:text-orange-300'
    );

  const primaryDesktopItems = navItems.slice(0, 2);
  const secondaryDesktopItems = navItems.slice(2);
  const isSecondaryActive = secondaryDesktopItems.some((item) => item.isActive);

  return (
    <header className="sticky top-0 z-[100] bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors duration-200">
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

      {/* Top Tier: Official Ministry Endorsement & Accessibility Bar */}
      <div className="bg-[#090E1A] text-slate-300 text-[11px] px-4 sm:px-6 py-1.5 border-b border-slate-800/80">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          {/* Official Ministry Endorsement & Dynamic Seal */}
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 text-blue-400 font-bold">
              <MinistryLogo size={22} />
              <span className="truncate max-w-[240px] sm:max-w-none">{t.ministryBadge}</span>
            </div>
            <span className="hidden sm:inline text-slate-600">|</span>
            <span className="hidden sm:inline text-slate-400">{t.nationalPortal}</span>
          </div>

          {/* Right: Accessibility Controls & Language Selector */}
          <div className="flex items-center flex-wrap gap-2 sm:gap-3.5">
            {/* Academic Support Hotline */}
            <div className="hidden lg:flex items-center gap-1.5 text-slate-400">
              <Phone size={13} className="text-blue-400" />
              <span>{t.hotline}</span>
            </div>

            <span className="hidden lg:inline text-slate-600">|</span>

            {/* Multi-Lingual Language Dropdown */}
            <div ref={langMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={langMenuOpen}
                aria-label={`Select language. Current language is ${currentLangObj.label}`}
                onClick={() => setLangMenuOpen(!langMenuOpen)}
                className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-orange-500/20 border border-slate-700 hover:border-orange-400/60 text-white hover:text-orange-200 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors duration-200"
              >
                <Globe size={13} className="text-blue-400" />
                <span>{currentLangObj.native}</span>
                <ChevronDown size={12} className={cn('transition-transform duration-150', langMenuOpen && 'rotate-180')} />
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
                      'absolute top-full mt-1.5 bg-slate-800 border border-slate-700 rounded-xl p-1 min-w-[165px] shadow-xl z-[200]',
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
                          'w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors duration-200 cursor-pointer',
                          language === l.code
                            ? 'bg-orange-600 text-white font-bold'
                            : 'text-slate-100 hover:bg-orange-500/20 hover:text-orange-200 font-medium',
                          isRTL ? 'text-right' : 'text-left'
                        )}
                      >
                        <span>{l.native}</span>
                        <span className="text-[11px] text-slate-300">{l.label}</span>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* Main Navigation Tier */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 py-2.5 flex items-center justify-between gap-2 lg:gap-4 min-w-0">
        {/* Brand Logo & Title */}
        <button
          type="button"
          aria-label="Go to the home page"
          onClick={() => setCurrentPage('landing')}
          className="group flex items-center gap-2.5 bg-transparent border-0 p-0 cursor-pointer text-left shrink min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 rounded-xl"
        >
          {activeTenant?.branding?.logoUrl && !tenantLogoError ? (
            <img
              src={activeTenant.branding.logoUrl}
              alt={`${activeTenant.name} logo`}
              onError={() => setTenantLogoError(true)}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-contain border border-slate-200 dark:border-slate-700 bg-white p-0.5 shadow-xs shrink-0"
            />
          ) : (
            <Logo size={38} className="transition-transform duration-200 group-hover:scale-105 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-slate-950 dark:text-white font-extrabold text-lg sm:text-xl xl:text-2xl tracking-tight leading-none flex items-center gap-1.5 truncate">
              {activeTenant ? (
                <span className="truncate max-w-[140px] sm:max-w-[175px] xl:max-w-[190px] 2xl:max-w-[230px]" style={{ color: activeTenant.branding?.primaryColor || undefined }}>
                  {activeTenant.name}
                </span>
              ) : (
                <>
                  <span>Edu</span>
                  <span className="gradient-text-brand font-extrabold">Sphere</span>
                </>
              )}
            </div>
            <div className="hidden 2xl:block text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider mt-0.5 truncate max-w-[250px]">
              {activeTenant?.branding?.portalTagline || 'Unified Multi-Tenant Platform'}
            </div>
          </div>
        </button>

        {/* Desktop Navigation Links & Action Buttons */}
        <div className="hidden md:flex items-center justify-end gap-2 lg:gap-3 min-w-0 flex-1">
          <nav aria-label="Main navigation" className="flex items-center gap-0.5 lg:gap-1 min-w-0">
            {/* Primary Links (Always Visible on Desktop md+) */}
            {primaryDesktopItems.map(({ key, label, icon: Icon, isActive, action }) => (
              <button
                key={key}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={action}
                className={navItemClass(isActive)}
              >
                <Icon size={15} className="shrink-0" />
                <span>{label}</span>
              </button>
            ))}

            {/* Secondary Links (Inline at xl >=1280px, grouped into More dropdown on md–lg) */}
            {secondaryDesktopItems.map(({ key, label, icon: Icon, isActive, action }) => (
              <button
                key={key}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={action}
                className={cn(
                  'hidden xl:inline-flex',
                  key === 'verify'
                    ? cn(
                        'items-center gap-1.5 px-3 py-1.5 rounded-full text-xs xl:text-sm transition-all duration-200 cursor-pointer border whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40',
                        isActive
                          ? 'font-bold text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-500/20 border-orange-300 dark:border-orange-500/40 shadow-xs'
                          : 'font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-orange-500 dark:hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-300 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 shadow-xs'
                      )
                    : navItemClass(isActive)
                )}
              >
                <Icon size={15} className="shrink-0" />
                <span>{label}</span>
              </button>
            ))}

            {/* Compact Desktop "More" Dropdown for md–lg (768px–1279px) */}
            <div ref={moreMenuRef} className="relative xl:hidden">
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
                      'absolute top-full mt-2 w-56 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1.5 shadow-xl z-[200]',
                      isRTL ? 'left-0' : 'right-0'
                    )}
                  >
                    {secondaryDesktopItems.map(({ key, label, icon: Icon, isActive, action }) => (
                      <button
                        key={`more-${key}`}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          action();
                          setMoreMenuOpen(false);
                        }}
                        className={cn(
                          'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors duration-200 cursor-pointer text-left',
                          isActive
                            ? 'bg-orange-50 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300 font-bold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-orange-50/80 dark:hover:bg-orange-500/15 hover:text-orange-600 dark:hover:text-orange-300'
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

          {/* Authentication, Theme & Quick Jump Action Zone */}
          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
            <ThemeToggle variant="icon" />
            <button
              type="button"
              onClick={openCommandPalette}
              aria-label="Open quick search palette"
              title="Quick Jump (Ctrl/Cmd + K)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 border border-slate-200/90 dark:border-slate-700 hover:border-orange-500 dark:hover:border-orange-400 text-slate-700 dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-300 text-xs font-medium shadow-xs transition-all duration-200 cursor-pointer shrink-0"
            >
              <Search size={14} className="shrink-0" />
              <span className="hidden 2xl:inline">Quick Jump</span>
              <kbd className="hidden lg:inline px-1.5 py-0.5 text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded">
                ⌘K
              </kbd>
            </button>
            {currentUser ? (
              <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
                <NotificationBell />
                {/* User Info Chip */}
                <div className="hidden 2xl:flex items-center gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 pl-1.5 pr-3 py-1 rounded-full">
                  <div className="w-7 h-7 rounded-full bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center text-xs font-bold">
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
                  onClick={() => {
                    if (currentUser.activeRole === 'PLATFORM_ADMIN') {
                      setCurrentPage('admin-dashboard');
                    } else if (currentUser.activeRole === 'INSTITUTION_ADMIN') {
                      setCurrentPage('institution-admin');
                    } else if (currentUser.activeRole === 'INSTRUCTOR') {
                      setCurrentPage('teacher-studio');
                    } else {
                      setCurrentPage('learner-dashboard');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-orange-600 dark:hover:bg-orange-500 text-white text-xs xl:text-sm font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LayoutDashboard size={15} className="shrink-0" />
                  <span>
                    {currentUser.activeRole === 'INSTRUCTOR'
                      ? 'Studio'
                      : currentUser.activeRole === 'PLATFORM_ADMIN'
                        ? 'Super Admin'
                        : currentUser.activeRole === 'INSTITUTION_ADMIN'
                          ? 'Institution'
                          : t.myDashboard}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={logoutUser}
                  title={t.logout}
                  className="inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 hover:border-orange-500 dark:hover:border-orange-400 text-slate-700 dark:text-slate-100 hover:text-orange-600 dark:hover:text-orange-300 text-xs xl:text-sm font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shadow-xs shrink-0"
                >
                  <LogOut size={15} className="shrink-0" />
                  <span className="hidden xl:inline">{t.logout}</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCurrentPage('login')}
                  className="inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-orange-50/80 dark:hover:bg-orange-500/15 hover:border-orange-500 dark:hover:border-orange-400 text-slate-800 dark:text-slate-100 hover:text-orange-600 dark:hover:text-orange-300 text-xs xl:text-sm font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shadow-xs shrink-0"
                >
                  <LogIn size={15} className="shrink-0" />
                  <span>{t.signIn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentPage('register')}
                  className="inline-flex items-center gap-1.5 px-3 lg:px-4 py-2 rounded-xl bg-blue-600 hover:bg-orange-600 dark:hover:bg-orange-500 text-white text-xs xl:text-sm font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Sign Up</span>
                  <ArrowRight size={15} className="shrink-0" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Action Controls */}
        <div className="flex md:hidden items-center gap-1 sm:gap-1.5 shrink-0">
          <ThemeToggle variant="compact" />
          <button
            type="button"
            onClick={openCommandPalette}
            aria-label="Open quick search"
            className="p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 hover:text-orange-600 dark:hover:text-orange-300 transition-colors cursor-pointer inline-flex items-center justify-center"
          >
            <Search size={19} />
          </button>
          {isDashboardPage && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Toggle workspace sidebar"
              className="inline-flex items-center gap-1.5 bg-blue-700 hover:bg-orange-600 text-white text-xs font-bold rounded-lg px-2.5 sm:px-3 py-2 shadow-xs transition-colors cursor-pointer"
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
            className="p-2 rounded-xl text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer inline-flex items-center justify-center"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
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
            transition={{ duration: 0.18 }}
            className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 shadow-xl flex flex-col gap-2.5 overflow-hidden"
          >
            {isDashboardPage && (
              <button
                type="button"
                onClick={() => {
                  toggleSidebar();
                  setMobileMenuOpen(false);
                }}
                className="w-full px-4 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <LayoutDashboard size={18} />
                <span>Open Workspace Sidebar</span>
              </button>
            )}

            {navItems.map(({ key, label, icon: Icon, action }) => (
              <button
                key={`mobile-${key}`}
                type="button"
                onClick={() => {
                  action();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-start gap-2.5 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold text-base transition-colors cursor-pointer"
              >
                <Icon size={18} className={key === 'verify' ? 'text-blue-700 dark:text-sky-400' : 'text-slate-600 dark:text-slate-400'} />
                <span>{label}</span>
              </button>
            ))}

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
                    if (currentUser.activeRole === 'PLATFORM_ADMIN') {
                      setCurrentPage('admin-dashboard');
                    } else if (currentUser.activeRole === 'INSTITUTION_ADMIN') {
                      setCurrentPage('institution-admin');
                    } else if (currentUser.activeRole === 'INSTRUCTOR') {
                      setCurrentPage('teacher-studio');
                    } else {
                      setCurrentPage('learner-dashboard');
                    }
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-sm shadow-sm cursor-pointer"
                >
                  <LayoutDashboard size={18} />
                  <span>
                    {currentUser.activeRole === 'INSTRUCTOR'
                      ? 'Teacher Studio'
                      : currentUser.activeRole === 'PLATFORM_ADMIN'
                        ? 'Super Admin'
                        : currentUser.activeRole === 'INSTITUTION_ADMIN'
                          ? 'Institution Admin'
                          : t.myDashboard}
                  </span>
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
