import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border font-bold tracking-wide whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        primary: 'bg-blue-50 text-blue-700 border-blue-200',
        indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        teal: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        verified: 'bg-green-50 text-green-800 border-green-200',
        pending: 'bg-amber-50 text-amber-800 border-amber-200',
        danger: 'bg-red-50 text-red-800 border-red-200',
        neutral: 'bg-slate-100 text-slate-600 border-slate-200',
      },
      size: {
        sm: 'px-2 py-0.5 text-[11px]',
        md: 'px-2.5 py-0.5 text-xs',
        lg: 'px-3 py-1 text-sm',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface BadgeProps extends VariantProps<typeof badgeVariants> {
  children: React.ReactNode;
  icon?: React.ReactNode;
  dot?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = 'primary',
  size = 'md',
  children,
  icon,
  dot = false,
  className,
  style,
}) => {
  return (
    <span className={cn(badgeVariants({ variant, size }), className)} style={style}>
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" aria-hidden="true" />}
      {icon && <span className="inline-flex items-center shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
