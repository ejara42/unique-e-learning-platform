import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ICourse } from '../types';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatCoursePrice(
  course?: Pick<ICourse, 'price' | 'priceMinor' | 'currency' | 'currencyMinorUnit'> | null
): string {
  if (!course) return 'Free';
  const minorUnit = typeof course.currencyMinorUnit === 'number' ? course.currencyMinorUnit : 2;
  const priceMajor =
    typeof course.priceMinor === 'number'
      ? course.priceMinor / 10 ** minorUnit
      : Number(course.price || 0);

  if (!Number.isFinite(priceMajor) || priceMajor <= 0) {
    return 'Free';
  }

  const currency = typeof course.currency === 'string' && /^[A-Z]{3}$/.test(course.currency)
    ? course.currency
    : 'USD';

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: priceMajor % 1 === 0 && minorUnit === 2 ? 0 : minorUnit,
      maximumFractionDigits: minorUnit,
    }).format(priceMajor);
  } catch {
    return `$${priceMajor}`;
  }
}

export function getNextIncompleteLessonId(
  course?: Pick<ICourse, 'modules'> | null,
  completedLessonIds?: string[]
): string | null {
  const modules = Array.isArray(course?.modules) ? course.modules : [];
  const lessons = [...modules]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .flatMap((m) => (Array.isArray(m.lessons) ? m.lessons : []));
  if (lessons.length === 0) return null;
  const done = new Set(completedLessonIds || []);
  const pending = lessons.find((l) => l?.id && !done.has(l.id));
  return (pending || lessons[0])?.id || null;
}
