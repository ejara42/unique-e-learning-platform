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
  { iconBox: string; topBar: string; orbBg: string }
> = {
  primary: {
    iconBox: 'bg-gradient-to-br from-blue-50 to-indigo-50 text-blue-700 ring-1 ring-blue-200/70 shadow-xs',
    topBar: 'from-blue-600 to-indigo-600',
    orbBg: 'bg-blue-500/5',
  },
  teal: {
    iconBox: 'bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-700 ring-1 ring-emerald-200/70 shadow-xs',
    topBar: 'from-emerald-500 to-teal-600',
    orbBg: 'bg-emerald-500/5',
  },
  indigo: {
    iconBox: 'bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-600 ring-1 ring-indigo-200/70 shadow-xs',
    topBar: 'from-indigo-600 to-violet-600',
    orbBg: 'bg-indigo-500/5',
  },
  warning: {
    iconBox: 'bg-gradient-to-br from-amber-50 to-orange-50 text-amber-600 ring-1 ring-amber-200/70 shadow-xs',
    topBar: 'from-amber-500 to-orange-500',
    orbBg: 'bg-amber-500/5',
  },
  purple: {
    iconBox: 'bg-gradient-to-br from-violet-50 to-fuchsia-50 text-violet-600 ring-1 ring-violet-200/70 shadow-xs',
    topBar: 'from-violet-600 to-fuchsia-500',
    orbBg: 'bg-violet-500/5',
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
        'relative overflow-hidden bg-white border border-slate-200/85 rounded-2xl p-5 shadow-soft hover:shadow-elevated hover:border-slate-300/90 hover:-translate-y-0.5 transition-all duration-200 flex items-center gap-4 group',
        className
      )}
      style={borderAccentColor ? { borderTopWidth: 3, borderTopColor: borderAccentColor } : undefined}
    >
      {!borderAccentColor && (
        <div className={cn('absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r opacity-90', preset.topBar)} />
      )}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -right-5 -bottom-5 w-24 h-24 rounded-full blur-xl transition-transform duration-300 group-hover:scale-125',
          preset.orbBg
        )}
      />

      <div
        className={cn(
          'w-12 h-12 rounded-xl flex items-center justify-center shrink-0 relative z-10',
          !iconBgColor && !iconColor && preset.iconBox
        )}
        style={{
          ...(iconBgColor ? { backgroundColor: iconBgColor } : {}),
          ...(iconColor ? { color: iconColor } : {}),
        }}
      >
        {icon}
      </div>

      <div className="flex-1 min-w-0 relative z-10">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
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
