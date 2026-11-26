import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { Logo } from './Logo';
import { MinistryLogo } from './MinistryLogo';
import { cn } from '../lib/utils';
import {
  Globe,
  Eye,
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
  WifiOff,
  Award
} from 'lucide-react';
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
    fontScale,
    zoomFont,
    decreaseFont,
    resetFont,
    highContrast,
    toggleHighContrast,
    lowBandwidthMode,
    toggleLowBandwidthMode,
    isRTL,
  } = useApp();

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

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
      'inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-2 rounded-xl text-xs lg:text-sm transition-all duration-150 cursor-pointer border whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30',
      isActive
        ? 'font-bold text-blue-700 bg-blue-50/90 border-blue-200/80 shadow-xs'
        : 'font-semibold text-slate-600 bg-transparent border-transparent hover:bg-slate-100/80 hover:text-slate-950'
    );

  return (
    <header className="sticky top-0 z-[100] bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-xs">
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
      <div className="bg-slate-950 text-slate-200 text-xs px-4 sm:px-6 py-1.5 border-b border-slate-800/80">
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

            {/* Accessibility Font Zoom Controls: A- | A | A+ */}
            <div className="hidden sm:flex items-center gap-1.5">
              <span className="text-slate-400 text-[11px] select-none">{t.fontSize}:</span>

              <div className="inline-flex items-center bg-slate-800 border border-slate-700 rounded-md p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={decreaseFont}
                  disabled={fontScale <= 0.8}
                  aria-label="Decrease text size"
                  title="Smaller text size (A-)"
                  className={cn(
                    'px-1.5 py-0.5 rounded text-[11px] font-bold transition-colors',
                    fontScale < 1.0 ? 'bg-blue-600 text-white' : 'text-white hover:bg-slate-700',
                    fontScale <= 0.8 ? 'text-slate-600 cursor-not-allowed hover:bg-transparent' : 'cursor-pointer'
                  )}
                >
                  A-
                </button>

                <button
                  type="button"
                  onClick={resetFont}
                  aria-label="Reset text size to default"
                  title="Default text size 100% (A)"
                  className={cn(
                    'px-2 py-0.5 rounded text-[11px] font-extrabold transition-colors cursor-pointer',
                    fontScale === 1.0 ? 'bg-blue-600 text-white' : 'text-white hover:bg-slate-700'
                  )}
                >
                  A
                </button>

                <button
                  type="button"
                  onClick={zoomFont}
                  disabled={fontScale >= 1.4}
                  aria-label="Increase text size"
                  title="Larger text size (A+)"
                  className={cn(
                    'px-1.5 py-0.5 rounded text-xs font-extrabold transition-colors',
                    fontScale > 1.0 ? 'bg-blue-600 text-white' : 'text-white hover:bg-slate-700',
                    fontScale >= 1.4 ? 'text-slate-600 cursor-not-allowed hover:bg-transparent' : 'cursor-pointer'
                  )}
                >
                  A+
                </button>
              </div>

              <span
                className={cn(
                  'text-[11px] font-bold min-w-[32px] text-center select-none',
                  fontScale === 1.0 ? 'text-slate-400' : 'text-blue-400'
                )}
              >
                {Math.round(fontScale * 100)}%
              </span>
            </div>

            {/* High Contrast Toggle */}
            <button
              type="button"
              onClick={toggleHighContrast}
              aria-label={highContrast ? 'Disable high contrast mode' : 'Enable high contrast mode'}
              aria-pressed={highContrast}
              title="Toggle High Contrast Display"
              className={cn(
                'inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-slate-700 text-white text-[11px] font-semibold transition-colors cursor-pointer',
                highContrast ? 'bg-blue-600 border-blue-500' : 'bg-transparent hover:bg-slate-800'
              )}
            >
              <Eye size={12} />
              <span className="hidden sm:inline">{t.highContrast}</span>
            </button>

            {/* Low Bandwidth / Data Saver Toggle */}
            <button
              type="button"
              onClick={toggleLowBandwidthMode}
              aria-label={lowBandwidthMode ? 'Disable data saver mode' : 'Enable data saver mode'}
              aria-pressed={lowBandwidthMode}
              title="Toggle Low Bandwidth / Data Saver Mode"
              className={cn(
                'inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-slate-700 text-white text-[11px] font-semibold transition-colors cursor-pointer',
                lowBandwidthMode ? 'bg-emerald-600 border-emerald-500' : 'bg-transparent hover:bg-slate-800'
              )}
            >
              <WifiOff size={12} />
              <span className="hidden sm:inline">{t.dataSaver}</span>
            </button>

            <span className="text-slate-600">|</span>

            {/* Multi-Lingual Language Dropdown */}
            <div ref={langMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={langMenuOpen}
                aria-label={`Select language. Current language is ${currentLangObj.label}`}
                onClick={() => setLangMenuOpen(!langMenuOpen)}
                className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/15 border border-slate-700 text-white px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors"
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
                          'w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer',
                          language === l.code
                            ? 'bg-blue-600 text-white font-bold'
                            : 'text-slate-100 hover:bg-slate-700/70 font-medium',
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
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        {/* Brand Logo & Title */}
        <button
          type="button"
          aria-label="Go to the home page"
          onClick={() => setCurrentPage('landing')}
          className="group flex items-center gap-3 bg-transparent border-0 p-0 cursor-pointer text-left shrink-0 outline-none"
        >
          <Logo size={42} className="transition-transform duration-200 group-hover:scale-105" />
          <div>
            <div className="text-slate-950 font-extrabold text-xl sm:text-2xl tracking-tight leading-none flex items-center">
              <span>Edu</span>
              <span className="gradient-text-brand font-extrabold">Sphere</span>
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-500 font-semibold uppercase tracking-wider mt-0.5">
              Unified Multi-Tenant Platform
            </div>
          </div>
        </button>

        {/* Desktop Navigation Links & Action Buttons */}
        <div className="hidden md:flex items-center gap-3 lg:gap-6">
          <nav aria-label="Main navigation" className="flex items-center gap-1 lg:gap-1.5">
            {navItems.map(({ key, label, icon: Icon, isActive, action }) => (
              <button
                key={key}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={action}
                className={
                  key === 'verify'
                    ? cn(
                        'inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-2 rounded-xl text-xs lg:text-sm transition-all duration-150 cursor-pointer border whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30',
                        isActive
                          ? 'font-bold text-blue-700 bg-blue-50 border-blue-200 shadow-xs'
                          : 'font-semibold text-slate-600 bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50 shadow-xs'
                      )
                    : navItemClass(isActive)
                }
              >
                <Icon size={15} className={key === 'verify' ? 'text-blue-700' : undefined} />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          {/* Authentication Action Zone */}
          <div className="flex items-center gap-2.5">
            {currentUser ? (
              <div className="flex items-center gap-2.5">
                {/* User Info Chip */}
                <div className="hidden xl:flex items-center gap-2.5 bg-slate-50/90 border border-slate-200/80 pl-1.5 pr-3.5 py-1 rounded-full shadow-xs">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center text-xs font-extrabold shadow-xs">
                    {(currentUser.fullName || 'U').charAt(0)}
                  </div>
                  <div className={isRTL ? 'text-right' : 'text-left'}>
                    <div className="font-extrabold text-xs text-slate-900 leading-tight max-w-[140px] truncate">
                      {currentUser.fullName}
                    </div>
                    <div className="text-[10px] text-blue-700 font-bold tracking-wide">
                      {currentUser.activeRole.replace('_', ' ')}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (currentUser.activeRole === 'PLATFORM_ADMIN' || currentUser.activeRole === 'INSTITUTION_ADMIN') {
                      setCurrentPage('admin-dashboard');
                    } else if (currentUser.activeRole === 'INSTRUCTOR') {
                      setCurrentPage('teacher-studio');
                    } else {
                      setCurrentPage('learner-dashboard');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs lg:text-sm font-bold shadow-sm shadow-blue-600/20 transition-all cursor-pointer whitespace-nowrap"
                >
                  <LayoutDashboard size={15} />
                  <span>
                    {currentUser.activeRole === 'INSTRUCTOR'
                      ? 'Teacher Studio'
                      : currentUser.activeRole === 'PLATFORM_ADMIN' || currentUser.activeRole === 'INSTITUTION_ADMIN'
                        ? 'Admin Console'
                        : t.myDashboard}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={logoutUser}
                  title={t.logout}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs lg:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <LogOut size={15} />
                  <span className="hidden lg:inline">{t.logout}</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage('login')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-800 text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <LogIn size={15} />
                  <span>{t.signIn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentPage('register')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-sm font-bold shadow-sm shadow-blue-600/20 transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>Sign Up</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Action Controls */}
        <div className="flex md:hidden items-center gap-2">
          {isDashboardPage && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Toggle workspace sidebar"
              className="inline-flex items-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg px-3 py-2 shadow-xs transition-colors cursor-pointer"
            >
              <Menu size={16} />
              <span>Workspace</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation-menu"
            className="p-2 rounded-lg text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer inline-flex items-center justify-center"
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
            className="md:hidden border-t border-slate-200 bg-white px-4 py-4 shadow-xl flex flex-col gap-2.5 overflow-hidden"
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
                className="w-full flex items-center justify-start gap-2.5 px-4 py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-base transition-colors cursor-pointer"
              >
                <Icon size={18} className={key === 'verify' ? 'text-blue-700' : 'text-slate-600'} />
                <span>{label}</span>
              </button>
            ))}

            <div className="h-px bg-slate-200 my-1" />

            {currentUser ? (
              <div className="flex flex-col gap-2.5">
                <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="font-extrabold text-sm text-slate-900">{currentUser.fullName}</div>
                  <div className="text-xs text-blue-700 font-bold">{currentUser.activeRole}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (currentUser.activeRole === 'PLATFORM_ADMIN' || currentUser.activeRole === 'INSTITUTION_ADMIN') {
                      setCurrentPage('admin-dashboard');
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
                      : currentUser.activeRole === 'PLATFORM_ADMIN' || currentUser.activeRole === 'INSTITUTION_ADMIN'
                        ? 'Admin Console'
                        : t.myDashboard}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logoutUser();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-sm cursor-pointer"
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
                  className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border border-slate-200 bg-white text-slate-800 font-semibold text-base cursor-pointer shadow-xs"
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

            <div className="h-px bg-slate-200 my-1.5" />

            {/* Mobile Accessibility Controls */}
            <div className="flex items-center justify-between px-1 py-1">
              <span className="text-sm font-semibold text-slate-500">{t.fontSize}:</span>
              <div className="flex items-center gap-2">
                <div className="inline-flex bg-slate-100 border border-slate-300 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={decreaseFont}
                    disabled={fontScale <= 0.8}
                    aria-label="Decrease text size"
                    className={cn(
                      'px-3 py-1.5 rounded-md text-xs font-bold transition-colors',
                      fontScale < 1.0 ? 'bg-blue-700 text-white' : 'text-slate-900'
                    )}
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={resetFont}
                    aria-label="Reset text size to default"
                    className={cn(
                      'px-3 py-1.5 rounded-md text-xs font-bold transition-colors',
                      fontScale === 1.0 ? 'bg-blue-700 text-white' : 'text-slate-900'
                    )}
                  >
                    A
                  </button>
                  <button
                    type="button"
                    onClick={zoomFont}
                    disabled={fontScale >= 1.4}
                    aria-label="Increase text size"
                    className={cn(
                      'px-3 py-1.5 rounded-md text-xs font-bold transition-colors',
                      fontScale > 1.0 ? 'bg-blue-700 text-white' : 'text-slate-900'
                    )}
                  >
                    A+
                  </button>
                </div>
                <span className="text-xs font-bold text-blue-700">{Math.round(fontScale * 100)}%</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
