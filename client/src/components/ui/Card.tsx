import React from 'react';
import { cn } from '../../lib/utils';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'flat' | 'elevated' | 'interactive' | 'bordered' | 'glass';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  as?: React.ElementType;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'default',
  padding = 'md',
  as: Component = 'div',
  className = '',
  onClick,
  onKeyDown,
  tabIndex,
  ...props
}) => {
  const isInteractive = variant === 'interactive' || !!onClick;

  const variantStyles = {
    default: 'bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] shadow-xs',
    flat: 'bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80',
    elevated: 'bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 ring-1 ring-slate-900/[0.04] dark:ring-white/[0.05] shadow-soft',
    interactive: 'bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] shadow-xs hover:border-orange-500/70 dark:hover:border-orange-400/70 card-hover-lift cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50',
    bordered: 'bg-transparent border border-slate-300 dark:border-slate-700',
    glass: 'bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-white/80 dark:border-slate-800 ring-1 ring-slate-900/[0.04] dark:ring-white/[0.06] shadow-glass',
  }[variant];

  const paddingStyles = {
    none: 'p-0',
    sm: 'p-3 sm:p-4',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-8',
  }[padding];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (onKeyDown) {
      onKeyDown(e);
    } else if (isInteractive && onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      (onClick as any)(e);
    }
  };

  return (
    <Component
      className={cn('rounded-2xl transition-all duration-200', variantStyles, paddingStyles, className)}
      onClick={onClick}
      onKeyDown={isInteractive ? handleKeyDown : onKeyDown}
      tabIndex={isInteractive && tabIndex === undefined ? 0 : tabIndex}
      role={isInteractive && !props.role ? 'button' : props.role}
      {...props}
    >
      {children}
    </Component>
  );
};

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <div className={cn('flex flex-col gap-1.5 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800', className)} {...props}>
    {children}
  </div>
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <h3 className={cn('text-base font-semibold text-slate-900 dark:text-slate-50 tracking-tight', className)} {...props}>
    {children}
  </h3>
);

export const CardDescription: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <p className={cn('text-xs text-slate-500 dark:text-slate-400 leading-relaxed', className)} {...props}>
    {children}
  </p>
);

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <div className={cn('text-sm text-slate-700 dark:text-slate-300', className)} {...props}>
    {children}
  </div>
);

export const CardFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <div className={cn('flex items-center justify-between pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 gap-3', className)} {...props}>
    {children}
  </div>
);
