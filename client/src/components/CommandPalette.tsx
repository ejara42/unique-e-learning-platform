import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  BookOpen,
  LayoutDashboard,
  ArrowRight,
  Compass,
  Video,
  X,
  CornerDownLeft,
} from 'lucide-react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { ICourse } from '../types';
import { cn, formatCoursePrice } from '../lib/utils';
import { isDisallowedPrimaryCourse } from '../lib/courseScope';

interface CommandItem {
  id: string;
  group: 'Actions' | 'Courses';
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
  const { currentUser, setCurrentPage, openCourse } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [courses, setCourses] = useState<ICourse[]>([]);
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

    if (!hasLoadedData && typeof api.getCourses === 'function') {
      api
        .getCourses()
        .then((courseRes) => {
          setCourses((courseRes?.courses || []).filter(c => !isDisallowedPrimaryCourse(c)));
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
        title: 'Browse Marketplace Course Catalog',
        subtitle: 'Explore university-level, professional, and self-paced marketplace courses',
        badge: 'Catalog',
        icon: <Compass size={16} className="text-blue-600" />,
        onSelect: closeAnd(() => setCurrentPage('catalog')),
      },
    ];

    if (currentUser) {
      const workspacePage =
        currentUser.activeRole === 'ADMIN' || currentUser.activeRole === 'PLATFORM_ADMIN'
          ? 'admin-dashboard'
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
        subtitle: 'Access your learner, instructor, or administrator account',
        badge: 'Auth',
        icon: <ArrowRight size={16} className="text-slate-600" />,
        onSelect: closeAnd(() => setCurrentPage('login')),
      });
    }

    const courseItems: CommandItem[] = courses.map(c => ({
      id: `course-${c.id}`,
      group: 'Courses',
      title: c.title,
      subtitle: `${c.category || 'Course'} • ${c.instructorName || 'EduSphere Instructor'}`,
      badge: formatCoursePrice(c),
      icon: <BookOpen size={16} className="text-blue-600" />,
      onSelect: closeAnd(() => openCourse(c.id)),
    }));

    const combined = [...actionItems, ...courseItems];
    if (!trimmed) {
      return [...actionItems, ...courseItems.slice(0, 6)];
    }

    return combined
      .filter(
        item =>
          item.title.toLowerCase().includes(trimmed) ||
          item.subtitle.toLowerCase().includes(trimmed) ||
          item.group.toLowerCase().includes(trimmed)
      )
      .slice(0, 14);
  }, [query, currentUser, courses, setCurrentPage, openCourse]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(prev => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(prev => (prev - 1 + items.length) % items.length);
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
    }
  };

  if (!isOpen) return null;

  const grouped = items.reduce<Record<string, CommandItem[]>>((acc, item) => {
    acc[item.group] = acc[item.group] || [];
    acc[item.group].push(item);
    return acc;
  }, {});

  let runningIndex = -1;

  return (
    <div
      className="fixed inset-0 z-[500] bg-slate-950/60 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
      onClick={() => setIsOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Global marketplace search and command palette"
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-card rounded-2xl border border-slate-200 dark:border-border shadow-2xl overflow-hidden animate-slide-up"
        onClick={e => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-border">
          <Search size={18} className="text-blue-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search courses or jump to workspace..."
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-slate-400 outline-none border-0"
          />
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">
            ESC
          </kbd>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close quick jump"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No matching courses or actions for “{query}”.
            </div>
          ) : (
            Object.entries(grouped).map(([groupName, groupItems]) => (
              <div key={groupName} className="mb-2 last:mb-0">
                <div className="px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  {groupName}
                </div>
                {groupItems.map(item => {
                  runningIndex += 1;
                  const idx = runningIndex;
                  const isSelected = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.onSelect}
                      className={cn(
                        'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer',
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-950 dark:text-sky-200'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-foreground'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-2xs">
                          {item.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">{item.title}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.subtitle}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.badge && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {item.badge}
                          </span>
                        )}
                        {isSelected && <CornerDownLeft size={14} className="text-blue-600 dark:text-sky-400" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-border flex items-center justify-between text-[11px] text-slate-500">
          <span>Use ↑ ↓ arrows to navigate, Enter to select</span>
          <span className="font-mono font-semibold text-blue-700 dark:text-sky-400">Ctrl/Cmd + K</span>
        </div>
      </div>
    </div>
  );
};
