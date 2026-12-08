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
    iconBox: 'bg-blue-50/90 text-blue-700 border border-blue-200/70',
    accentBorder: 'bg-blue-600',
  },
  teal: {
    iconBox: 'bg-teal-50/90 text-teal-700 border border-teal-200/70',
    accentBorder: 'bg-teal-600',
  },
  indigo: {
    iconBox: 'bg-indigo-50/90 text-indigo-700 border border-indigo-200/70',
    accentBorder: 'bg-indigo-600',
  },
  warning: {
    iconBox: 'bg-amber-50/90 text-amber-700 border border-amber-200/70',
    accentBorder: 'bg-amber-500',
  },
  purple: {
    iconBox: 'bg-violet-50/90 text-violet-700 border border-violet-200/70',
    accentBorder: 'bg-violet-600',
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
      ? 'bg-amber-50 text-amber-700 border-amber-200/70'
      : trendType === 'neutral'
        ? 'bg-slate-100 text-slate-600 border-slate-200'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200/70';

  return (
    <div
      className={cn(
        'relative overflow-hidden bg-white border border-slate-200/90 ring-1 ring-slate-900/[0.03] rounded-2xl p-5 shadow-xs hover:border-slate-300 hover:shadow-soft hover:-translate-y-0.5 transition-all duration-200 flex items-center gap-4 group',
        className
      )}
      style={borderAccentColor ? { borderTopWidth: 3, borderTopColor: borderAccentColor } : undefined}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-8 w-24 h-24 rounded-full bg-gradient-to-br from-slate-100/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
      />
      {!borderAccentColor && (
        <div className={cn('absolute top-0 inset-x-0 h-[2px] opacity-80', preset.accentBorder)} />
      )}

      <div
        className={cn(
          'w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-[1.03]',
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
        <div className="text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500">
          {label}
        </div>
        <div className="text-2xl sm:text-[1.65rem] font-extrabold text-slate-950 leading-tight mt-0.5 tracking-tight tabular-nums">
          {value}
        </div>
        {(subtext || trendText) && (
          <div className="text-xs text-slate-500 mt-1.5 flex items-center gap-1.5 flex-wrap">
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
