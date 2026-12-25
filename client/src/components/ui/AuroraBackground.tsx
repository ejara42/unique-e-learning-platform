import React from 'react';
import { cn } from '../../lib/utils';

export interface AuroraBackgroundProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'hero' | 'auth' | 'banner' | 'subtle';
  showGrid?: boolean;
  children?: React.ReactNode;
}

/**
 * Lightweight CSS-driven animated mesh gradient with soft organic aurora lighting.
 * Uses GPU-friendly CSS animations and honors prefers-reduced-motion automatically.
 */
export const AuroraBackground: React.FC<AuroraBackgroundProps> = ({
  variant = 'hero',
  showGrid = false,
  className,
  children,
  ...props
}) => {
  const variantClasses = {
    hero: 'bg-mesh-hero aurora-mesh-surface',
    auth: 'bg-slate-950 bg-mesh-dark text-white',
    banner: 'animated-gradient-surface text-white',
    subtle: 'bg-background aurora-mesh-surface',
  }[variant];

  return (
    <div className={cn('relative overflow-hidden', variantClasses, className)} {...props}>
      {/* Soft organic aurora orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-blue-500/15 dark:bg-blue-500/20 blur-3xl animate-aurora-drift motion-reduce:animate-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/4 -right-24 w-80 h-80 rounded-full bg-cyan-400/15 dark:bg-cyan-400/20 blur-3xl animate-aurora-drift motion-reduce:animate-none"
        style={{ animationDelay: '-6s' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/3 w-72 h-72 rounded-full bg-indigo-500/10 dark:bg-violet-500/15 blur-3xl animate-aurora-drift motion-reduce:animate-none"
        style={{ animationDelay: '-11s' }}
      />

      {showGrid && (
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0',
            variant === 'auth' || variant === 'banner'
              ? 'bg-grid-pattern-dark opacity-35'
              : 'bg-grid-pattern opacity-45 dark:opacity-20'
          )}
        />
      )}

      <div className="relative z-10">{children}</div>
    </div>
  );
};
