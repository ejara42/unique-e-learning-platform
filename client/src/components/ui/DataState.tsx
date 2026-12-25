import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { Skeleton } from './Skeleton';

export const LoadingState: React.FC<{ rows?: number; message?: string }> = ({
  rows = 3,
  message = 'Loading content…',
}) => (
  <div className="grid gap-4">
    {Array.from({ length: rows }).map((_, index) => (
      <div
        key={index}
        className="grid gap-3 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs"
      >
        <Skeleton className="w-full h-36 rounded-xl" />
        <Skeleton className="w-2/5 h-3.5 rounded-full" />
        <Skeleton className="w-3/4 h-4 rounded-full" />
        <Skeleton className="w-full h-3 rounded-full" />
      </div>
    ))}
    {message && (
      <div className="text-center text-slate-500 dark:text-slate-400 text-xs font-medium mt-1.5">
        {message}
      </div>
    )}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}> = ({ title = 'Something went wrong', message, onRetry, retryLabel = 'Try again' }) => (
  <div className="flex items-center justify-center px-6 py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-soft">
    <div className="max-w-md text-center">
      <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border border-red-200/80 dark:border-red-900/60 ring-8 ring-red-50/60 dark:ring-red-950/30 flex items-center justify-center mx-auto mb-4">
        <AlertTriangle size={24} />
      </div>
      <h3 className="text-lg font-extrabold text-slate-950 dark:text-white mb-2 tracking-tight">
        {title}
      </h3>
      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-5">
        {message}
      </p>
      {onRetry && (
        <Button variant="primary" size="md" onClick={onRetry} leftIcon={<RefreshCw size={15} />}>
          {retryLabel}
        </Button>
      )}
    </div>
  </div>
);
