import React, { useState, useRef, useEffect } from 'react';
import { Sun, Moon, Monitor, Check } from 'lucide-react';
import { useApp, ThemePreference } from '../../context/AppContext';
import { cn } from '../../lib/utils';

export interface ThemeToggleProps {
  variant?: 'icon' | 'segmented' | 'compact';
  className?: string;
}

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; icon: React.ReactNode }> = [
  { value: 'light', label: 'Light', icon: <Sun size={14} /> },
  { value: 'dark', label: 'Dark', icon: <Moon size={14} /> },
  { value: 'system', label: 'System', icon: <Monitor size={14} /> },
];

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ variant = 'icon', className }) => {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  if (variant === 'segmented') {
    return (
      <div
        role="group"
        aria-label="Theme selection"
        className={cn(
          'inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700',
          className
        )}
      >
        {THEME_OPTIONS.map((opt) => {
          const isActive = theme === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setTheme(opt.value)}
              aria-pressed={isActive}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer',
                isActive
                  ? 'bg-white dark:bg-slate-900 text-orange-700 dark:text-orange-300 shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-orange-600 dark:hover:text-orange-300'
              )}
            >
              {opt.icon}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
        title={`Theme: ${resolvedTheme === 'dark' ? 'Dark' : 'Light'} (click to toggle)`}
        className={cn(
          'inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:bg-orange-50/80 dark:hover:bg-orange-500/15 hover:border-orange-500 dark:hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-300 transition-colors duration-200 cursor-pointer shadow-xs',
          className
        )}
      >
        {resolvedTheme === 'dark' ? <Sun size={16} className="text-amber-400" /> : <Moon size={16} className="text-slate-700" />}
      </button>
    );
  }

  return (
    <div ref={containerRef} className={cn('relative inline-flex', className)}>
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`Theme menu (current: ${theme})`}
        title={`Theme: ${theme}`}
        className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/90 hover:bg-orange-50/80 dark:hover:bg-orange-500/15 hover:border-orange-500 dark:hover:border-orange-400 text-slate-700 dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-300 text-xs font-semibold shadow-xs transition-colors duration-200 cursor-pointer"
      >
        {resolvedTheme === 'dark' ? (
          <Moon size={15} className="text-sky-400" />
        ) : (
          <Sun size={15} className="text-amber-500" />
        )}
        <span className="hidden xl:inline capitalize">{theme}</span>
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="Choose color theme"
          className="absolute right-0 top-full mt-2 w-40 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1 shadow-xl z-[200]"
        >
          {THEME_OPTIONS.map((opt) => {
            const isActive = theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                onClick={() => {
                  setTheme(opt.value);
                  setMenuOpen(false);
                }}
                className={cn(
                  'w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-colors duration-200 cursor-pointer',
                  isActive
                    ? 'bg-orange-50 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 hover:text-orange-600 dark:hover:text-orange-300'
                )}
              >
                <span className="inline-flex items-center gap-2">
                  {opt.icon}
                  <span>{opt.label}</span>
                </span>
                {isActive && <Check size={13} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
