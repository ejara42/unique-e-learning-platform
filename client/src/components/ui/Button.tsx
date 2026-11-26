import React, { forwardRef } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap select-none rounded-lg border transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed disabled:pointer-events-none',
  {
    variants: {
      variant: {
        primary:
          'bg-gradient-to-b from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white border-blue-700 shadow-xs hover:shadow-sm',
        secondary:
          'bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-900 border-slate-300 hover:border-slate-400 shadow-xs',
        teal:
          'bg-gradient-to-b from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white border-emerald-700 shadow-xs hover:shadow-sm',
        ghost:
          'bg-transparent hover:bg-slate-100 text-slate-600 hover:text-slate-900 border-transparent',
        danger:
          'bg-red-600 hover:bg-red-700 text-white border-red-700 shadow-xs',
        outline:
          'bg-transparent hover:bg-slate-50 text-slate-800 border-slate-300 hover:border-slate-400',
      },
      size: {
        sm: 'min-h-[34px] px-3 py-1.5 text-xs rounded-md',
        md: 'min-h-[44px] sm:min-h-[40px] px-4 py-2 text-sm rounded-lg',
        lg: 'min-h-[48px] sm:min-h-[44px] px-5 py-2.5 text-[0.95rem] rounded-xl',
        icon: 'h-9 w-9 p-0 rounded-lg',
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
