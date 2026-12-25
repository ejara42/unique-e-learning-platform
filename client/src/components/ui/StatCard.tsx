import React from 'react';
import { cn } from '../../lib/utils';

export interface StatCardProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  color?: 'primary' | 'teal' | 'indigo' | 'warning' | 'purple';
  iconBgColor?: string;
  iconColor?: string;
  subtext?: string;
  trendText?: string;
  trendType?: 'positive' | 'warning' | 'neutral';
  borderAccentColor?: string;
  className?: string;
}

const colorPresetMap: Record<
  NonNullable<StatCardProps['color']>,
  { iconBox: string; accentBorder: string }
> = {
  primary: {
    iconBox: 'bg-blue-50/90 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 border border-blue-200/70 dark:border-blue-500/30',
    accentBorder: 'bg-blue-600 dark:bg-sky-400',
  },
  teal: {
    iconBox: 'bg-teal-50/90 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-500/30',
    accentBorder: 'bg-teal-600 dark:bg-teal-400',
  },
  indigo: {
    iconBox: 'bg-indigo-50/90 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30',
    accentBorder: 'bg-indigo-600 dark:bg-indigo-400',
  },
  warning: {
    iconBox: 'bg-amber-50/90 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/30',
    accentBorder: 'bg-amber-500 dark:bg-amber-400',
  },
  purple: {
    iconBox: 'bg-violet-50/90 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/70 dark:border-violet-500/30',
    accentBorder: 'bg-violet-600 dark:bg-violet-400',
  },
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  icon,
  color = 'primary',
  iconBgColor,
  iconColor,
  subtext,
  trendText,
  trendType = 'positive',
  borderAccentColor,
  className,
}) => {
  const preset = colorPresetMap[color];
  const trendClass =
    trendType === 'warning'
      ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/30'
      : trendType === 'neutral'
        ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
        : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/30';

  return (
    <div
      className={cn(
        'relative overflow-hidden bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] rounded-2xl p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 card-hover-lift flex items-center gap-4 group',
        className
      )}
      style={borderAccentColor ? { borderTopWidth: 3, borderTopColor: borderAccentColor } : undefined}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-8 w-24 h-24 rounded-full bg-gradient-to-br from-slate-100/80 dark:from-slate-800/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
      />
      {!borderAccentColor && (
        <div className={cn('absolute top-0 inset-x-0 h-[2px] opacity-80', preset.accentBorder)} />
      )}

      <div
        className={cn(
          'w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-[1.04]',
          !iconBgColor && !iconColor && preset.iconBox
        )}
        style={{
          ...(iconBgColor ? { backgroundColor: iconBgColor } : {}),
          ...(iconColor ? { color: iconColor } : {}),
        }}
      >
        {icon}
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500 dark:text-slate-400">
          {label}
        </div>
        <div className="text-2xl sm:text-[1.65rem] font-extrabold text-slate-950 dark:text-white leading-tight mt-0.5 tracking-tight tabular-nums">
          {value}
        </div>
        {(subtext || trendText) && (
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex items-center gap-1.5 flex-wrap">
            {trendText && (
              <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-bold', trendClass)}>
                {trendText}
              </span>
            )}
            {subtext && <span className="truncate">{subtext}</span>}
          </div>
        )}
      </div>
    </div>
  );
};
