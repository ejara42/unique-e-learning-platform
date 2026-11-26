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

const colorPresetMap: Record<NonNullable<StatCardProps['color']>, { iconBox: string; borderLeft: string }> = {
  primary: {
    iconBox: 'bg-blue-50 text-blue-700 ring-1 ring-blue-100',
    borderLeft: 'border-l-4 border-l-blue-600',
  },
  teal: {
    iconBox: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100',
    borderLeft: 'border-l-4 border-l-emerald-600',
  },
  indigo: {
    iconBox: 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100',
    borderLeft: 'border-l-4 border-l-indigo-600',
  },
  warning: {
    iconBox: 'bg-amber-50 text-amber-600 ring-1 ring-amber-100',
    borderLeft: 'border-l-4 border-l-amber-500',
  },
  purple: {
    iconBox: 'bg-violet-50 text-violet-600 ring-1 ring-violet-100',
    borderLeft: 'border-l-4 border-l-violet-500',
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
      ? 'text-amber-600 font-bold'
      : trendType === 'neutral'
        ? 'text-slate-500 font-semibold'
        : 'text-emerald-600 font-bold';

  return (
    <div
      className={cn(
        'bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs hover:shadow-soft hover:border-slate-300 hover:-translate-y-0.5 transition-all duration-200 flex items-center gap-4',
        !borderAccentColor && preset.borderLeft,
        className
      )}
      style={borderAccentColor ? { borderLeftWidth: 4, borderLeftColor: borderAccentColor } : undefined}
    >
      <div
        className={cn(
          'w-11 h-11 rounded-xl flex items-center justify-center shrink-0',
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
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {label}
        </div>
        <div className="text-2xl font-extrabold text-slate-900 leading-tight mt-0.5 tracking-tight">
          {value}
        </div>
        {(subtext || trendText) && (
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
            {trendText && <span className={trendClass}>{trendText}</span>}
            {subtext && <span>{subtext}</span>}
          </div>
        )}
      </div>
    </div>
  );
};
