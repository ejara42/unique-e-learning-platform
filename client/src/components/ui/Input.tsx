import React, { forwardRef, useId } from 'react';
import { cn } from '../../lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
  inputSize?: 'sm' | 'md' | 'lg';
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({
  label,
  error,
  helperText,
  leftIcon,
  rightIcon,
  fullWidth = true,
  inputSize = 'md',
  id,
  className = '',
  disabled,
  required,
  ...props
}, ref) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  const sizeConfig = {
    sm: {
      base: 'h-9 text-xs rounded-lg',
      padX: 'px-3',
      pl: 'pl-3',
      pr: 'pr-3',
      plIcon: 'pl-10',
      prIcon: 'pr-10',
    },
    md: {
      base: 'h-11 text-sm rounded-xl',
      padX: 'px-3.5',
      pl: 'pl-3.5',
      pr: 'pr-3.5',
      plIcon: 'pl-11',
      prIcon: 'pr-11',
    },
    lg: {
      base: 'h-12 text-base rounded-xl',
      padX: 'px-4',
      pl: 'pl-4',
      pr: 'pr-4',
      plIcon: 'pl-11',
      prIcon: 'pr-11',
    },
  }[inputSize];

  const paddingStyles =
    leftIcon || rightIcon
      ? `${leftIcon ? sizeConfig.plIcon : sizeConfig.pl} ${rightIcon ? sizeConfig.prIcon : sizeConfig.pr}`
      : sizeConfig.padX;

  return (
    <div className={`flex flex-col gap-1.5 ${fullWidth ? 'w-full' : 'inline-flex'}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1 select-none"
        >
          {label}
          {required && <span className="text-red-500 font-bold" aria-hidden="true">*</span>}
        </label>
      )}

      <div className="relative flex items-center w-full group">
        {leftIcon && (
          <span
            className="absolute left-3.5 text-slate-400 dark:text-slate-500 group-focus-within:text-blue-600 dark:group-focus-within:text-sky-400 flex items-center justify-center pointer-events-none transition-colors z-10"
            aria-hidden="true"
          >
            {leftIcon}
          </span>
        )}

        <input
          ref={ref}
          id={inputId}
          disabled={disabled}
          required={required}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={cn(
            'w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border transition-all duration-200 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-xs',
            sizeConfig.base,
            paddingStyles,
            error
              ? 'border-red-400 dark:border-red-500 focus:border-red-500 focus:ring-4 focus:ring-red-500/15'
              : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 focus:border-blue-600 dark:focus:border-sky-400 focus:ring-4 focus:ring-blue-500/10 dark:focus:ring-sky-500/15',
            disabled && 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 cursor-not-allowed opacity-75',
            className
          )}
          {...props}
        />

        {rightIcon && (
          <div
            className="absolute right-3 text-slate-400 flex items-center justify-center transition-colors"
          >
            {rightIcon}
          </div>
        )}
      </div>

      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-red-600 flex items-center gap-1 mt-0.5">
          <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
          {error}
        </p>
      )}

      {!error && helperText && (
        <p id={helperId} className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {helperText}
        </p>
      )}
    </div>
  );
});

Input.displayName = 'Input';
