import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';
import { useSafeReducedMotion } from '../../lib/motion';

export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  showValue?: boolean;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'primary' | 'emerald' | 'teal' | 'amber' | 'gradient';
  className?: string;
}

const toneClasses: Record<NonNullable<ProgressBarProps['tone']>, string> = {
  primary: 'bg-blue-600 dark:bg-sky-500',
  emerald: 'bg-emerald-600 dark:bg-emerald-500',
  teal: 'bg-teal-600 dark:bg-teal-400',
  amber: 'bg-amber-500 dark:bg-amber-400',
  gradient: 'bg-gradient-to-r from-blue-600 via-sky-500 to-teal-500',
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  label,
  showValue = false,
  size = 'md',
  tone = 'primary',
  className,
}) => {
  const shouldReduceMotion = useSafeReducedMotion();
  const safeMax = max > 0 ? max : 100;
  const pct = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));

  const heightCls = {
    sm: 'h-1.5',
    md: 'h-2',
    lg: 'h-3',
  }[size];

  return (
    <div className={cn('w-full', className)}>
      {(label || showValue) && (
        <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground mb-1.5 gap-2">
          {label ? <span className="truncate">{label}</span> : <span />}
          {showValue && (
            <span className="tabular-nums font-bold text-foreground shrink-0">{pct}%</span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || 'Completion progress'}
        className={cn('w-full rounded-full bg-muted overflow-hidden', heightCls)}
      >
        <motion.div
          initial={shouldReduceMotion ? false : { width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className={cn('h-full rounded-full', toneClasses[tone])}
        />
      </div>
    </div>
  );
};
