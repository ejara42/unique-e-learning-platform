import React from 'react';
import { Inbox } from 'lucide-react';
import { Button } from './Button';
import { cn } from '../../lib/utils';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionText?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionText,
  actionLabel,
  onAction,
  actionIcon,
  className,
}) => {
  const effectiveActionText = actionText || actionLabel;

  return (
    <div
      className={cn(
        'relative overflow-hidden flex flex-col items-center justify-center text-center px-6 py-14 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] rounded-2xl shadow-xs',
        className
      )}
    >
      <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern opacity-35 dark:opacity-15 pointer-events-none" />
      <div className="relative z-10 w-14 h-14 rounded-2xl bg-slate-50 dark:bg-slate-800 text-blue-600 dark:text-sky-400 border border-slate-200 dark:border-slate-700 flex items-center justify-center mb-4 shadow-xs">
        {icon || <Inbox size={26} />}
      </div>
      <h3 className="relative z-10 text-base sm:text-lg font-bold text-slate-950 dark:text-white mb-1.5 tracking-tight">
        {title}
      </h3>
      <p className="relative z-10 text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6 leading-relaxed">
        {description}
      </p>
      {effectiveActionText && onAction && (
        <div className="relative z-10">
          <Button onClick={onAction} leftIcon={actionIcon}>
            {effectiveActionText}
          </Button>
        </div>
      )}
    </div>
  );
};
