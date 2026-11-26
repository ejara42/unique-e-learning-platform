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
        'relative overflow-hidden flex flex-col items-center justify-center text-center px-6 py-14 bg-white border border-dashed border-slate-300/90 rounded-2xl shadow-soft',
        className
      )}
    >
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 text-blue-600 border border-blue-200/70 flex items-center justify-center mb-4 shadow-xs ring-8 ring-blue-50/50">
        {icon || <Inbox size={30} />}
      </div>
      <h3 className="text-lg font-extrabold text-slate-950 mb-1.5 tracking-tight">
        {title}
      </h3>
      <p className="text-sm text-slate-500 max-w-md mb-6 leading-relaxed">
        {description}
      </p>
      {effectiveActionText && onAction && (
        <Button onClick={onAction} leftIcon={actionIcon}>
          {effectiveActionText}
        </Button>
      )}
    </div>
  );
};
