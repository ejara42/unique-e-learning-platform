import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  Eye,
  Globe,
  GraduationCap,
  Heart,
  Layers,
  Star,
  TrendingUp,
} from 'lucide-react';
import { ICourse } from '../../types';
import { FloatSlot } from '../ui';
import { cn, formatCoursePrice } from '../../lib/utils';

const CourseThumbnail: React.FC<{ src?: string; title: string; category: string }> = ({
  src,
  title,
  category,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#172554] via-[#1E3A8A] to-[#14B8A6] flex flex-col items-center justify-center p-6 text-center text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern-dark opacity-30" />
        <div className="relative z-10 w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center mb-2.5 shadow-sm">
          <GraduationCap className="w-6 h-6 text-teal-200" />
        </div>
        <span className="relative z-10 text-[11px] font-bold uppercase tracking-wider text-sky-100">
          {category}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      loading="lazy"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
    />
  );
};

export interface CourseCardProps {
  course: ICourse;
  index: number;
  shouldReduceMotion: boolean;
  isWishlisted: boolean;
  onToggleWishlist: (courseId: string) => void;
  onOpen: (courseId: string) => void;
  onPreview: (course: ICourse) => void;
}

export const CourseCard: React.FC<CourseCardProps> = ({
  course,
  index,
  shouldReduceMotion,
  isWishlisted,
  onToggleWishlist,
  onOpen,
  onPreview,
}) => {
  const priceLabel = formatCoursePrice(course);
  const hasRealRating = Number(course.ratingCount) > 0 && Number(course.rating) > 0;
  const hasRealDuration = Number(course.durationHours) > 0;
  const hasModules = Array.isArray(course.modules) && course.modules.length > 0;
  const hasEnrollments = Number(course.enrolledCount) > 0;
  const languageLabel = course.language ? course.language.toUpperCase() : null;

  return (
    <motion.article
      initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{
        duration: shouldReduceMotion ? 0 : 0.35,
        delay: shouldReduceMotion ? 0 : Math.min(index % 3, 2) * 0.06,
        ease: [0.22, 1, 0.36, 1],
      }}
      onClick={() => onOpen(course.id)}
      className="h-full"
    >
      <FloatSlot
        duration={`${5.2 + (index % 4) * 0.5}s`}
        delay={`${(index % 4) * 0.35}s`}
        className="group cursor-pointer bg-white dark:bg-card border border-[#DCE8F8] dark:border-border hover:border-[#2563EB]/60 dark:hover:border-sky-400/70 shadow-[0_6px_22px_-12px_rgba(23,37,84,0.1)] hover:shadow-[0_18px_36px_-16px_rgba(37,99,235,0.2)] transition-all duration-200 hover:-translate-y-1 rounded-2xl overflow-hidden flex flex-col justify-between h-full"
      >
        <div>
          {/* Clean 16:10 Image Stage */}
          <div className="relative aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-800 border-b border-border">
            <CourseThumbnail
              src={course.thumbnailUrl}
              title={course.title}
              category={course.category}
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#172554]/55 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none"
            />

            {/* Wishlist Toggle */}
            <button
              type="button"
              aria-pressed={isWishlisted}
              aria-label={
                isWishlisted
                  ? `Remove ${course.title} from wishlist`
                  : `Add ${course.title} to wishlist`
              }
              onClick={(e) => {
                e.stopPropagation();
                onToggleWishlist(course.id);
              }}
              className={cn(
                'absolute top-2.5 right-2.5 w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md border transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
                isWishlisted
                  ? 'bg-rose-500 text-white border-rose-400 shadow-sm'
                  : 'bg-slate-950/65 hover:bg-slate-950/85 text-white border-white/25'
              )}
            >
              <Heart className={cn('w-4 h-4', isWishlisted && 'fill-white')} />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPreview(course);
              }}
              aria-label={`Quick preview syllabus for ${course.title}`}
              className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-950 text-white border border-white/20 backdrop-blur-md text-[11px] font-semibold shadow-sm opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-all duration-200 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>Preview Syllabus</span>
            </button>
          </div>

          {/* Card Body */}
          <div className="p-5 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold tracking-[0.04em] uppercase text-[#2563EB] dark:text-sky-300 bg-blue-50/90 dark:bg-blue-500/15 px-2.5 py-0.5 rounded-md border border-blue-100 dark:border-blue-500/30">
                    {course.category}
                  </span>
                  {course.level && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
                      {course.level}
                    </span>
                  )}
                </div>
                {hasRealRating && (
                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50/90 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/30 text-xs font-bold text-slate-800 dark:text-amber-300 shrink-0 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{Number(course.rating).toFixed(1)}</span>
                    <span className="text-slate-500 dark:text-amber-200/70 font-medium">
                      ({course.ratingCount})
                    </span>
                  </div>
                )}
              </div>

              <h3 className="font-semibold text-base sm:text-[1.06rem] text-[#172554] dark:text-foreground tracking-tight leading-snug group-hover:text-[#2563EB] dark:group-hover:text-sky-300 transition-colors line-clamp-2 mb-2">
                {course.title}
              </h3>

              {course.tagline && (
                <p className="text-xs sm:text-sm text-[#475569] dark:text-muted-foreground line-clamp-2 leading-relaxed mb-4">
                  {course.tagline}
                </p>
              )}
            </div>

            {/* Instructor & Price Row */}
            <div className="pt-3.5 border-t border-[#DCE8F8]/70 dark:border-border flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0 flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#172554] dark:bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  {(course.instructorName || 'I').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-[#172554] dark:text-foreground truncate">
                    {course.instructorName}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#475569] dark:text-muted-foreground truncate">
                    <span className="truncate">{course.institutionName || 'Marketplace Instructor'}</span>
                    {languageLabel && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#14B8A6] dark:text-teal-300 shrink-0">
                        <Globe className="w-3 h-3" />
                        {languageLabel}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {priceLabel === 'Free' ? (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold text-xs shrink-0">
                  Free
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-lg bg-[#172554] dark:bg-slate-800 text-white font-bold text-xs shrink-0 tabular-nums border border-transparent dark:border-slate-700">
                  {priceLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Footer Metadata Bar (only genuine values shown) */}
        <div className="px-5 py-3 bg-[#F8FAFC] dark:bg-surface-subtle/60 border-t border-[#DCE8F8]/70 dark:border-border flex items-center justify-between text-xs text-[#475569] dark:text-muted-foreground">
          <div className="flex items-center gap-3.5 tabular-nums min-w-0">
            {hasRealDuration && (
              <span className="flex items-center gap-1 font-medium">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                {course.durationHours}h
              </span>
            )}
            {hasModules ? (
              <span className="flex items-center gap-1 font-medium">
                <Layers className="w-3.5 h-3.5 text-slate-400" />
                {course.modules.length} {course.modules.length === 1 ? 'module' : 'modules'}
              </span>
            ) : hasEnrollments ? (
              <span className="flex items-center gap-1 font-medium">
                <TrendingUp className="w-3.5 h-3.5 text-slate-400" />
                {course.enrolledCount.toLocaleString()} enrolled
              </span>
            ) : null}
          </div>

          <span className="inline-flex items-center gap-1 text-[#2563EB] dark:text-sky-400 group-hover:text-[#14B8A6] dark:group-hover:text-teal-300 font-semibold group-hover:translate-x-1 transition-all duration-200 shrink-0">
            Explore
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </FloatSlot>
    </motion.article>
  );
};
