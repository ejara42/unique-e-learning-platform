import React, { forwardRef } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap select-none rounded-xl border transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-orange-500 dark:focus-visible:ring-orange-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 active:scale-[0.985] active:translate-y-[0.5px] disabled:opacity-55 disabled:cursor-not-allowed disabled:pointer-events-none cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-blue-600 hover:bg-orange-600 active:bg-orange-700 dark:bg-blue-600 dark:hover:bg-orange-500 dark:active:bg-orange-600 text-white border-blue-700/90 hover:border-orange-700 dark:border-blue-500/80 dark:hover:border-orange-400 shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] hover:shadow-[0_6px_16px_-4px_rgba(234,88,12,0.36),inset_0_1px_0_rgba(255,255,255,0.18)]',
        secondary:
          'bg-white hover:bg-orange-50/80 active:bg-orange-100/70 dark:bg-slate-800/95 dark:hover:bg-orange-500/15 dark:active:bg-orange-500/25 text-slate-800 dark:text-slate-100 hover:text-orange-700 dark:hover:text-orange-300 border-slate-200 dark:border-slate-700 hover:border-orange-500 dark:hover:border-orange-400 shadow-[0_1px_2px_rgba(15,23,42,0.04)]',
        teal:
          'bg-teal-600 hover:bg-orange-600 active:bg-orange-700 dark:hover:bg-orange-500 text-white border-teal-700/90 hover:border-orange-700 shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] hover:shadow-[0_4px_12px_-2px_rgba(234,88,12,0.34)]',
        ghost:
          'bg-transparent hover:bg-orange-50/80 dark:hover:bg-orange-500/15 text-slate-700 dark:text-slate-200 hover:text-orange-700 dark:hover:text-orange-300 border-transparent',
        danger:
          'bg-red-600 hover:bg-red-700 active:bg-red-800 text-white border-red-700/90 shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.14)]',
        outline:
          'bg-transparent hover:bg-orange-50/70 dark:hover:bg-orange-500/15 text-slate-800 dark:text-slate-100 hover:text-orange-700 dark:hover:text-orange-300 border-slate-300 dark:border-slate-700 hover:border-orange-500 dark:hover:border-orange-400',
      },
      size: {
        sm: 'min-h-[34px] px-3 py-1.5 text-xs rounded-lg',
        md: 'min-h-[42px] sm:min-h-[40px] px-4 py-2 text-sm rounded-xl',
        lg: 'min-h-[48px] sm:min-h-[46px] px-6 py-2.5 text-[0.95rem] rounded-xl',
        icon: 'h-9 w-9 p-0 rounded-xl',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
  VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  icon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      icon,
      className,
      disabled,
      ...props
    },
    ref
  ) => {
    const effectiveLeftIcon = leftIcon || icon;

    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
        ) : effectiveLeftIcon ? (
          <span className="inline-flex items-center shrink-0" aria-hidden="true">
            {effectiveLeftIcon}
          </span>
        ) : null}

        {children && <span>{children}</span>}

        {!isLoading && rightIcon && (
          <span className="inline-flex items-center shrink-0" aria-hidden="true">
            {rightIcon}
          </span>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
