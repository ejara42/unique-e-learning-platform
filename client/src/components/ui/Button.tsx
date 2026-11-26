import React, { forwardRef } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap select-none rounded-xl border transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed disabled:pointer-events-none',
  {
    variants: {
      variant: {
        primary:
          'bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 hover:from-blue-700 hover:via-blue-700 hover:to-indigo-700 text-white border-blue-700/80 shadow-sm shadow-blue-600/20 hover:shadow-md hover:shadow-blue-600/25',
        secondary:
          'bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-800 border-slate-200/90 hover:border-slate-300 shadow-xs hover:shadow-soft',
        teal:
          'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white border-emerald-700/80 shadow-sm shadow-emerald-600/20 hover:shadow-md',
        ghost:
          'bg-transparent hover:bg-slate-100/90 text-slate-600 hover:text-slate-900 border-transparent',
        danger:
          'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white border-red-700/80 shadow-sm shadow-red-600/20',
        outline:
          'bg-transparent hover:bg-slate-50 text-slate-800 border-slate-300 hover:border-slate-400',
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
