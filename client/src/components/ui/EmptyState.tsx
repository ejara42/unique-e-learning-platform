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
        'flex flex-col items-center justify-center text-center px-6 py-14 bg-white border border-dashed border-slate-300 rounded-2xl',
        className
      )}
    >
      <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mb-4 shadow-xs">
        {icon || <Inbox size={30} />}
      </div>
      <h3 className="text-lg font-bold text-slate-900 mb-1.5 tracking-tight">
        {title}
      </h3>
      <p className="text-sm text-slate-500 max-w-md mb-5 leading-relaxed">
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
