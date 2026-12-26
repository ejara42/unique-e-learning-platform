import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  BookOpen,
  Building2,
  Award,
  LayoutDashboard,
  ArrowRight,
  Compass,
  Video,
  X,
  CornerDownLeft,
} from 'lucide-react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { ICourse, ITenant } from '../types';
import { cn } from '../lib/utils';
import { isDisallowedPrimaryCourse } from '../lib/courseScope';

interface CommandItem {
  id: string;
  group: 'Actions' | 'Courses' | 'Institutions';
  title: string;
  subtitle: string;
  badge?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export const OPEN_COMMAND_PALETTE_EVENT = 'edusphere:open-command-palette';

export function openCommandPalette(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
  }
}

export const CommandPalette: React.FC = () => {
  const { currentUser, setCurrentPage, openCourse, openVerification, refreshTenantPortal } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [tenants, setTenants] = useState<ITenant[]>([]);
  const [hasLoadedData, setHasLoadedData] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsOpen(prev => !prev);
      } else if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    const handleCustomOpen = () => setIsOpen(true);

    window.addEventListener('keydown', handleShortcut);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, handleCustomOpen);
    return () => {
      window.removeEventListener('keydown', handleShortcut);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, handleCustomOpen);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setActiveIndex(0);
      return;
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);

    if (!hasLoadedData) {
      const fetchCourses =
        typeof api.getCourses === 'function' ? api.getCourses().catch(() => ({ courses: [] })) : Promise.resolve({ courses: [] });
      const fetchTenants =
        typeof api.getTenants === 'function' ? api.getTenants().catch(() => ({ tenants: [] })) : Promise.resolve({ tenants: [] });

      Promise.all([fetchCourses, fetchTenants])
        .then(([courseRes, tenantRes]) => {
          setCourses((courseRes.courses || []).filter(c => !isDisallowedPrimaryCourse(c)));
          setTenants(tenantRes.tenants || []);
          setHasLoadedData(true);
        })
        .catch(() => {
          setHasLoadedData(true);
        });
    }

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, hasLoadedData]);

  const items = useMemo<CommandItem[]>(() => {
    const trimmed = query.trim().toLowerCase();

    const closeAnd = (fn: () => void) => () => {
      setIsOpen(false);
      fn();
    };

    const actionItems: CommandItem[] = [
      {
        id: 'act-catalog',
        group: 'Actions',
        title: 'Browse Academic Course Catalog',
        subtitle: 'Explore university, college, secondary, and TVET courses',
        badge: 'Home',
        icon: <Compass size={16} className="text-blue-600" />,
        onSelect: closeAnd(() => {
          setCurrentPage('landing');
          window.setTimeout(() => {
            document.getElementById('course-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 80);
        }),
      },
      {
        id: 'act-verify',
        group: 'Actions',
        title: 'Verify a Certificate',
        subtitle: 'Public SHA-256 diploma and credential lookup ledger',
        badge: 'Public',
        icon: <Award size={16} className="text-teal-600" />,
        onSelect: closeAnd(() => openVerification('')),
      },
      {
        id: 'act-register-inst',
        group: 'Actions',
        title: 'Register an Institution',
        subtitle: 'Onboard a university, college, secondary school, or academy',
        badge: 'Partner',
        icon: <Building2 size={16} className="text-indigo-600" />,
        onSelect: closeAnd(() => setCurrentPage('institution-register')),
      },
    ];

    if (currentUser) {
      const workspacePage =
        currentUser.activeRole === 'PLATFORM_ADMIN'
          ? 'admin-dashboard'
          : currentUser.activeRole === 'INSTITUTION_ADMIN'
            ? 'institution-admin'
            : currentUser.activeRole === 'INSTRUCTOR'
              ? 'teacher-studio'
              : 'learner-dashboard';

      actionItems.unshift({
        id: 'act-workspace',
        group: 'Actions',
        title: 'Go to Active Workspace',
        subtitle: `Open dashboard as ${currentUser.fullName} (${currentUser.activeRole.replace('_', ' ')})`,
        badge: 'Dashboard',
        icon: <LayoutDashboard size={16} className="text-blue-700" />,
        onSelect: closeAnd(() => setCurrentPage(workspacePage)),
      });

      actionItems.push({
        id: 'act-live',
        group: 'Actions',
        title: 'Open Live Virtual Classroom',
        subtitle: 'Join interactive live sessions, audio/video room, and Q&A',
        badge: 'Live',
        icon: <Video size={16} className="text-sky-600" />,
        onSelect: closeAnd(() => setCurrentPage('live-classroom')),
      });
    } else {
      actionItems.push({
        id: 'act-signin',
        group: 'Actions',
        title: 'Sign In to EduSphere',
        subtitle: 'Access your student, faculty, or administrative account',
        badge: 'Auth',
        icon: <ArrowRight size={16} className="text-slate-600" />,
        onSelect: closeAnd(() => setCurrentPage('login')),
      });
    }

    const courseItems: CommandItem[] = courses
      .filter(course => {
        if (!trimmed) return true;
        return (
          course.title?.toLowerCase().includes(trimmed) ||
          course.category?.toLowerCase().includes(trimmed) ||
          course.institutionName?.toLowerCase().includes(trimmed) ||
          course.instructorName?.toLowerCase().includes(trimmed)
        );
      })
      .slice(0, 6)
      .map(course => ({
        id: `course-${course.id}`,
        group: 'Courses',
        title: course.title,
        subtitle: `${course.category} • ${course.institutionName || course.instructorName}`,
        badge: course.price === 0 ? 'Free' : `$${course.price}`,
        icon: <BookOpen size={16} className="text-blue-600" />,
        onSelect: closeAnd(() => openCourse(course.id)),
      }));

    const tenantItems: CommandItem[] = tenants
      .filter(tenant => {
        if (!trimmed) return true;
        return (
          tenant.name?.toLowerCase().includes(trimmed) ||
          tenant.type?.toLowerCase().includes(trimmed) ||
          tenant.slug?.toLowerCase().includes(trimmed)
        );
      })
      .slice(0, 4)
      .map(tenant => ({
        id: `tenant-${tenant.id}`,
        group: 'Institutions',
        title: tenant.name,
        subtitle: tenant.domains?.[0] || `${tenant.slug}.edusphere.io`,
        badge: tenant.status === 'VERIFIED' ? 'Accredited' : tenant.status,
        icon: <Building2 size={16} className="text-emerald-600" />,
        onSelect: closeAnd(() => {
          if (typeof refreshTenantPortal === 'function') {
            void refreshTenantPortal(tenant.slug || tenant.id);
          }
          setCurrentPage('landing');
          window.setTimeout(() => {
            document.getElementById('course-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 80);
        }),
      }));

    const filteredActions = trimmed
      ? actionItems.filter(
          item => item.title.toLowerCase().includes(trimmed) || item.subtitle.toLowerCase().includes(trimmed)
        )
      : actionItems;

    return [...filteredActions, ...courseItems, ...tenantItems];
  }, [query, courses, tenants, currentUser, setCurrentPage, openCourse, openVerification, refreshTenantPortal]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(prev => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(prev => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[250] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setIsOpen(false);
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Quick search and navigation palette"
    >
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-[0_24px_72px_-16px_rgba(15,23,42,0.35)] overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200/90 dark:border-slate-800">
          <Search size={18} className="text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search courses, institutions, certificates, or workspaces..."
            className="flex-1 bg-transparent text-sm sm:text-base text-slate-950 dark:text-slate-100 placeholder:text-slate-400 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear quick search"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close command palette"
            className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching courses, institutions, or actions for "{query}".
            </div>
          ) : (
            <div className="space-y-1">
              {items.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className={cn(
                      'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors duration-200 cursor-pointer border-0',
                      isSelected
                        ? 'bg-orange-50/90 dark:bg-orange-500/20 text-slate-950 dark:text-white'
                        : 'bg-transparent text-slate-700 dark:text-slate-300 hover:bg-orange-50/60 dark:hover:bg-orange-500/10'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={cn(
                        'w-8 h-8 rounded-lg border flex items-center justify-center shrink-0',
                        isSelected
                          ? 'bg-white dark:bg-slate-900 border-orange-300 dark:border-orange-500/40 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      )}>
                        {item.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-950 dark:text-white truncate">{item.title}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.subtitle}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.badge && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {item.badge}
                        </span>
                      )}
                      {isSelected && <CornerDownLeft size={14} className="text-orange-600 dark:text-orange-400" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Use ↑ ↓ arrows to navigate, Enter to select</span>
          <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">Ctrl / ⌘ + K</span>
        </div>
      </div>
    </div>
  );
};
