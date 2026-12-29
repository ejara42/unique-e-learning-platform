import React, { useState, useMemo, useEffect, useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useSafeReducedMotion } from '../../lib/motion';
import {
  Search,
  Star,
  Clock,
  BookOpen,
  ArrowRight,
  Sparkles,
  Building2,
  X,
  LayoutGrid,
  ListFilter,
  TrendingUp,
  GraduationCap,
  Eye,
  Layers,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../../api';
import { ICourse } from '../../types';
import { useApp } from '../../context/AppContext';
import { CourseCardSkeleton } from '../ui/Skeleton';
import { Button, Modal, TextReveal, FloatSlot } from '../ui';
import { cn, formatCoursePrice } from '../../lib/utils';
import { isDisallowedPrimaryCourse } from '../../lib/courseScope';

export interface CourseCatalogProps {
  initialCategory?: string;
  externalSearch?: string;
  audienceFilter?: string;
  onClearAudienceFilter?: () => void;
  onSelectCourse?: (courseId: string) => void;
  className?: string;
  title?: string;
  subtitle?: string;
}

type SortOption = 'POPULAR' | 'RATING' | 'PRICE_ASC' | 'PRICE_DESC' | 'NEWEST';

const AUDIENCE_KEYWORDS: Record<string, string[]> = {
  schools: ['high school', 'secondary', 'grade', 'STEM', 'Mathematics', 'Physics', 'Chemistry', 'Biology'],
  universities: ['university', 'undergraduate', 'graduate', 'degree', 'computer science', 'engineering', 'advanced'],
  training: ['tvet', 'vocational', 'technical', 'lab', 'polytechnic', 'applied', 'certificate', 'skills'],
  independent: ['independent', 'self-paced', 'beginner', 'professional', 'all levels'],
};

const CourseThumbnail: React.FC<{ src?: string; title: string; category: string }> = ({ src, title, category }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#102B50] via-[#174A75] to-[#167D9A] flex flex-col items-center justify-center p-6 text-center text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern-dark opacity-30" />
        <div className="relative z-10 w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center mb-2.5 shadow-sm">
          <GraduationCap className="w-6 h-6 text-cyan-200" />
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
      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
    />
  );
};

export const CourseCatalog: React.FC<CourseCatalogProps> = ({
  initialCategory = 'All',
  externalSearch,
  audienceFilter = 'All',
  onClearAudienceFilter,
  onSelectCourse,
  className,
  title = 'Explore Marketplace Courses & Programs',
  subtitle = 'Discover expert-led courses, technical certifications, and interactive masterclasses reviewed for quality.',
}) => {
  const { openCourse } = useApp();
  const shouldReduceMotion = useSafeReducedMotion();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [selectedLevel, setSelectedLevel] = useState<string>('All');
  const [selectedTier, setSelectedTier] = useState<string>('All');
  const [minRating, setMinRating] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortOption>('POPULAR');
  const [page, setPage] = useState<number>(1);
  const [isDenseGrid, setIsDenseGrid] = useState(false);
  const [previewCourse, setPreviewCourse] = useState<ICourse | null>(null);
  const categoryLayoutGroupId = useId();

  useEffect(() => {
    if (typeof externalSearch === 'string') {
      setSearchTerm(externalSearch);
      setPage(1);
    }
  }, [externalSearch]);

  const { data: categoriesData } = useQuery({
    queryKey: ['categories-public'],
    queryFn: async () => {
      if (typeof api.getCategories !== 'function') return [];
      const res = await api.getCategories();
      return res?.categories || [];
    },
    staleTime: 300_000,
    retry: false,
  });

  // TanStack Query for high-performance cached data fetching with server pagination
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['courses-catalog', { category: selectedCategory, page }],
    queryFn: async () => {
      const response = await api.getCourses({
        category: selectedCategory !== 'All' ? selectedCategory : undefined,
        ...(page > 1 ? { page, limit: 24 } : {}),
      });
      return {
        courses: (response.courses || []).filter((course) => !isDisallowedPrimaryCourse(course)),
        pagination: response.pagination,
      };
    },
    staleTime: 60_000,
  });

  const allCourses: ICourse[] = useMemo(
    () => (data?.courses || []).filter((course) => !isDisallowedPrimaryCourse(course)),
    [data]
  );

  // Dynamic Categories merged from GET /api/categories + loaded courses
  const { categories, categoryCounts } = useMemo(() => {
    const counts = new Map<string, number>();
    const set = new Set<string>(['All']);
    for (const c of categoriesData || []) {
      if (c?.name && c.isActive !== false) {
        set.add(c.name);
        if (typeof c.courseCount === 'number' && c.courseCount > 0) {
          counts.set(c.name, c.courseCount);
        }
      }
    }
    for (const c of allCourses) {
      if (c.category) set.add(c.category);
    }
    return { categories: Array.from(set), categoryCounts: counts };
  }, [allCourses, categoriesData]);

  // Client-side filtering & sorting
  const filteredCourses = useMemo(() => {
    let result = [...allCourses];

    // Audience Tier filter from LandingPage cards (when active)
    if (audienceFilter && audienceFilter !== 'All') {
      const keywords = AUDIENCE_KEYWORDS[audienceFilter] || [];
      if (keywords.length > 0) {
        const tierMatches = result.filter((c) => {
          const haystack = `${c.title} ${c.tagline} ${c.category} ${c.level || ''} ${c.institutionName || ''}`.toLowerCase();
          return keywords.some((kw) => haystack.includes(kw.toLowerCase()));
        });
        if (tierMatches.length > 0) {
          result = tierMatches;
        }
      }
    }

    // Search query matching title, instructor, tags
    if (searchTerm.trim()) {
      const query = searchTerm.toLowerCase().trim();
      result = result.filter(
        c =>
          c.title.toLowerCase().includes(query) ||
          c.tagline.toLowerCase().includes(query) ||
          c.instructorName.toLowerCase().includes(query) ||
          (c.institutionName && c.institutionName.toLowerCase().includes(query)) ||
          c.category.toLowerCase().includes(query)
      );
    }

    // Level Filter
    if (selectedLevel !== 'All') {
      result = result.filter(c => c.level === selectedLevel);
    }

    // Education / Audience Tier Filter
    if (selectedTier !== 'All') {
      result = result.filter(c => {
        if (selectedTier === 'FREE') return (c.price || 0) === 0 && (c.priceMinor || 0) === 0;
        if (selectedTier === 'PAID') return (c.price || 0) > 0 || (c.priceMinor || 0) > 0;
        return true;
      });
    }

    // Minimum Rating Filter
    if (minRating > 0) {
      result = result.filter(c => (Number(c.rating) || 0) >= minRating);
    }

    // Sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case 'RATING':
          return (b.rating || 0) - (a.rating || 0);
        case 'PRICE_ASC':
          return (a.price || 0) - (b.price || 0);
        case 'PRICE_DESC':
          return (b.price || 0) - (a.price || 0);
        case 'NEWEST':
          return new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime();
        case 'POPULAR':
        default:
          return (b.enrolledCount || 0) - (a.enrolledCount || 0);
      }
    });

    return result;
  }, [allCourses, searchTerm, selectedLevel, selectedTier, minRating, sortBy, audienceFilter]);

  const handleCardClick = (courseId: string) => {
    if (onSelectCourse) {
      onSelectCourse(courseId);
    } else {
      openCourse(courseId);
    }
  };

  const handleClearFilters = () => {
    setSearchTerm('');
    setSelectedCategory('All');
    setSelectedLevel('All');
    setSelectedTier('All');
    setMinRating(0);
    setPage(1);
    setSortBy('POPULAR');
    onClearAudienceFilter?.();
  };

  const hasActiveFilters =
    searchTerm !== '' ||
    selectedCategory !== 'All' ||
    selectedLevel !== 'All' ||
    selectedTier !== 'All' ||
    minRating > 0 ||
    audienceFilter !== 'All';

  return (
    <section id="course-catalog" className={cn('w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16', className)}>
      {/* Header with Editorial Brand Accent */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-blue-500/15 border border-[#DCE8F8] dark:border-blue-500/30 text-[#174A75] dark:text-sky-300 text-xs font-bold uppercase tracking-wider mb-3 shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-[#167D9A] dark:text-sky-400" />
            Verified Academic Directory
          </div>
          <TextReveal
            as="h2"
            delay={0.08}
            duration={1.0}
            className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#102B50] dark:text-white"
          >
            {title}
          </TextReveal>
          <TextReveal
            as="p"
            delay={0.22}
            duration={0.95}
            className="mt-2.5 text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed"
          >
            {subtitle}
          </TextReveal>
        </div>

        {/* Dense / Relaxed View Toggle */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          <div className="bg-white dark:bg-slate-800/90 p-1 rounded-xl flex items-center border border-[#DCE8F8] dark:border-slate-700 shadow-xs">
            <button
              type="button"
              onClick={() => setIsDenseGrid(false)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer',
                !isDenseGrid
                  ? 'bg-[#F0F7FF] dark:bg-slate-900 text-blue-700 dark:text-sky-300 shadow-xs font-bold'
                  : 'text-[#475569] dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-300'
              )}
              title="Standard Grid"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Featured</span>
            </button>
            <button
              type="button"
              onClick={() => setIsDenseGrid(true)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer',
                isDenseGrid
                  ? 'bg-[#F0F7FF] dark:bg-slate-900 text-blue-700 dark:text-sky-300 shadow-xs font-bold'
                  : 'text-[#475569] dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-300'
              )}
              title="Dense Grid"
            >
              <ListFilter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Compact</span>
            </button>
          </div>
        </div>
      </div>

      {/* Control Bar: Search Input + Sorting + Filter Tray */}
      <div className="bg-white dark:bg-card border border-[#DCE8F8] dark:border-border rounded-2xl p-4 sm:p-5 mb-7 shadow-[0_6px_24px_-8px_rgba(16,43,80,0.08)]">
        <div className="flex flex-col lg:flex-row gap-3.5 items-stretch lg:items-center justify-between">
          {/* Search Box */}
          <div className="relative flex-1 group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-blue-600 dark:group-focus-within:text-sky-400 transition-colors" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search by topic, instructor, keywords, or university..."
              className="w-full h-11 pl-10 pr-9 rounded-xl border border-input bg-surface text-sm text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 dark:focus:border-sky-400 transition-all shadow-xs"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search query"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-foreground p-1 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Quick Filters Group */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by skill level"
              value={selectedLevel}
              onChange={e => setSelectedLevel(e.target.value)}
              className="h-11 px-3.5 rounded-xl border border-input bg-surface text-xs font-semibold text-foreground focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 dark:focus:border-sky-400 cursor-pointer shadow-xs"
            >
              <option value="All">All Skill Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
              <option value="All Levels">All Levels</option>
            </select>

            <select
              aria-label="Filter by pricing tier"
              value={selectedTier}
              onChange={e => setSelectedTier(e.target.value)}
              className="h-11 px-3.5 rounded-xl border border-input bg-surface text-xs font-semibold text-foreground focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 dark:focus:border-sky-400 cursor-pointer shadow-xs"
            >
              <option value="All">All Pricing Tiers</option>
              <option value="FREE">Free &amp; Open Courses</option>
              <option value="PAID">Paid Courses</option>
            </select>

            <select
              aria-label="Filter by minimum rating"
              value={minRating}
              onChange={e => setMinRating(Number(e.target.value))}
              className="h-11 px-3.5 rounded-xl border border-input bg-surface text-xs font-semibold text-foreground focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 dark:focus:border-sky-400 cursor-pointer shadow-xs"
            >
              <option value={0}>All Ratings</option>
              <option value={4.5}>4.5★ &amp; up</option>
              <option value={4}>4.0★ &amp; up</option>
            </select>

            <select
              aria-label="Sort courses"
              value={sortBy}
              onChange={e => setSortBy(e.target.value as SortOption)}
              className="h-11 px-3.5 rounded-xl border border-input bg-surface text-xs font-semibold text-foreground focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 dark:focus:border-sky-400 cursor-pointer shadow-xs"
            >
              <option value="POPULAR">Most Popular</option>
              <option value="RATING">Highest Rated</option>
              <option value="NEWEST">Newly Added</option>
              <option value="PRICE_ASC">Price: Low to High</option>
              <option value="PRICE_DESC">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Category Filter Pills with Fluid Active Indicator */}
        <div className="mt-4 pt-4 border-t border-border flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1 hidden sm:inline shrink-0">
            Category:
          </span>
          {categories.map(cat => {
            const isSelected = selectedCategory === cat;
            const catCount = categoryCounts.get(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setPage(1);
                }}
                className={cn(
                  'relative px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer border',
                  isSelected
                    ? 'text-white dark:text-slate-950 border-transparent'
                    : 'bg-surface text-muted-foreground hover:bg-blue-50/75 dark:hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-sky-300 hover:border-blue-400/60 border-border'
                )}
              >
                {isSelected && (
                  <motion.span
                    layoutId={`catalog-category-${categoryLayoutGroupId}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#102B50] dark:bg-sky-400 shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <span>{cat}</span>
                  {cat !== 'All' && typeof catCount === 'number' && catCount > 0 && (
                    <span className={cn('text-[10px] tabular-nums', isSelected ? 'opacity-80' : 'text-slate-400')}>
                      ({catCount})
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Header Counter & Reset Shortcut */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-6 text-sm text-muted-foreground">
        <div className="flex items-center gap-2 flex-wrap">
          <span>
            Showing <span className="font-extrabold text-foreground tabular-nums">{filteredCourses.length}</span>{' '}
            {filteredCourses.length === 1 ? 'curriculum' : 'curricula'}
          </span>
          {audienceFilter !== 'All' && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 border border-blue-200 dark:border-blue-500/30 text-xs font-bold">
              Sector filter active
            </span>
          )}
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClearFilters}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-sky-400 hover:text-blue-800 underline underline-offset-4 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Clear all filters
          </button>
        )}
      </div>

      {/* Grid: Loading Skeletons vs Data vs Empty State */}
      {isLoading ? (
        <div
          className={cn(
            'grid gap-6',
            isDenseGrid
              ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          )}
        >
          {Array.from({ length: 6 }).map((_, i) => (
            <CourseCardSkeleton key={i} />
          ))}
        </div>
      ) : isError ? (
        <div className="glass-panel rounded-3xl p-10 text-center max-w-lg mx-auto shadow-elevated">
          <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 border border-red-200/80 dark:border-red-500/30 ring-8 ring-red-50/50 dark:ring-red-500/10 flex items-center justify-center mx-auto mb-4">
            <X className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-extrabold text-foreground mb-2">
            Failed to Load Catalog
          </h3>
          <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
            {(error as any)?.message || 'An error occurred while connecting to the course catalog.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-all cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      ) : filteredCourses.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center max-w-xl mx-auto border border-border shadow-soft">
          <div className="w-14 h-14 rounded-2xl bg-surface-subtle text-blue-600 dark:text-sky-400 border border-border flex items-center justify-center mx-auto mb-4 shadow-xs">
            <BookOpen className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-bold text-foreground mb-2 tracking-tight">
            No matching courses found
          </h3>
          <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
            We couldn't find any courses matching your specific search and filter criteria. Try adjusting your query or resetting your active filters.
          </p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-xs transition-all cursor-pointer"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div
          className={cn(
            'grid gap-6 overflow-x-clip',
            isDenseGrid
              ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          )}
        >
          {filteredCourses.map((course, idx) => (
            <motion.article
              key={course.id}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.08 }}
              transition={{
                  duration: shouldReduceMotion ? 0 : 0.45,
                  delay: shouldReduceMotion ? 0 : Math.min(idx % 3, 2) * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                onClick={() => handleCardClick(course.id)}
                className="h-full"
              >
                <FloatSlot
                  duration={`${5.2 + (idx % 4) * 0.5}s`}
                  delay={`${(idx % 4) * 0.35}s`}
                  className="group cursor-pointer bg-white dark:bg-card border border-[#DCE8F8] dark:border-border hover:border-blue-500/70 dark:hover:border-sky-400/70 shadow-[0_6px_22px_-10px_rgba(16,43,80,0.09)] card-hover-lift rounded-2xl overflow-hidden flex flex-col justify-between h-full"
                >
                <div>
                  {/* Clean Image Stage */}
                  <div className="relative aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-800 border-b border-border">
                    <CourseThumbnail
                      src={course.thumbnailUrl}
                      title={course.title}
                      category={course.category}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/45 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewCourse(course);
                      }}
                      aria-label={`Quick preview syllabus for ${course.title}`}
                      className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-950 text-white border border-white/20 backdrop-blur-md text-[11px] font-semibold shadow-sm opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-sky-300" />
                      <span>Preview Syllabus</span>
                    </button>
                  </div>

                  {/* Body Content */}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      {/* Category, Level & Rating Bar */}
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-bold tracking-[0.04em] uppercase text-blue-700 dark:text-sky-300 bg-blue-50/90 dark:bg-blue-500/15 px-2.5 py-0.5 rounded-md border border-blue-100 dark:border-blue-500/30">
                            {course.category}
                          </span>
                          {course.level && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
                              {course.level}
                            </span>
                          )}
                        </div>
                        {Number(course.ratingCount) > 0 && Number(course.rating) > 0 && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50/90 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/30 text-xs font-bold text-slate-800 dark:text-amber-300 shrink-0 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            <span>{Number(course.rating).toFixed(1)}</span>
                            <span className="text-slate-500 dark:text-amber-200/70 font-medium">
                              ({course.ratingCount})
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Course Title */}
                      <h3 className="font-semibold text-base sm:text-[1.06rem] text-[#102B50] dark:text-foreground tracking-tight leading-snug group-hover:text-blue-700 dark:group-hover:text-sky-300 transition-colors line-clamp-2 mb-2">
                        {course.title}
                      </h3>

                      {/* Tagline / Abstract */}
                      <p className="text-xs sm:text-sm text-[#475569] dark:text-muted-foreground line-clamp-2 leading-relaxed mb-4">
                        {course.tagline}
                      </p>
                    </div>

                    {/* Instructor & Institution Row */}
                    <div className="pt-3.5 border-t border-[#DCE8F8]/70 dark:border-border flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-[#102B50] dark:bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {(course.instructorName || 'F').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#102B50] dark:text-foreground truncate">{course.instructorName}</div>
                          {course.institutionName ? (
                            <div className="flex items-center gap-1 text-[11px] text-[#475569] dark:text-muted-foreground truncate">
                              <Building2 className="w-3 h-3 text-[#167D9A] dark:text-sky-400 shrink-0" />
                              <span className="truncate">{course.institutionName}</span>
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#475569] dark:text-muted-foreground truncate">Marketplace Instructor</div>
                          )}
                        </div>
                      </div>

                      {formatCoursePrice(course) === 'Free' ? (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold text-xs shrink-0">
                          Free
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-[#102B50] dark:bg-slate-800 text-white font-bold text-xs shrink-0 tabular-nums border border-transparent dark:border-slate-700">
                          {formatCoursePrice(course)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer Bar */}
                <div className="px-5 py-3 bg-[#F5F9FF] dark:bg-surface-subtle/60 border-t border-[#DCE8F8]/70 dark:border-border flex items-center justify-between text-xs text-[#475569] dark:text-muted-foreground">
                  <div className="flex items-center gap-3.5 tabular-nums">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {course.durationHours || 12}h
                    </span>
                    {Array.isArray(course.modules) && course.modules.length > 0 ? (
                      <span className="flex items-center gap-1.5 font-medium">
                        <Layers className="w-3.5 h-3.5 text-slate-400" />
                        {course.modules.length} {course.modules.length === 1 ? 'module' : 'modules'}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 font-medium">
                        <TrendingUp className="w-3.5 h-3.5 text-slate-400" />
                        {(course.enrolledCount || 0).toLocaleString()} enrolled
                      </span>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-blue-700 dark:text-sky-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-300 font-semibold group-hover:translate-x-1 transition-all duration-200">
                    Explore
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
                </FloatSlot>
            </motion.article>
          ))}
        </div>
      )}

      {/* Server Pagination Controls (rendered when backend returns multi-page results) */}
      {data?.pagination && data.pagination.totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">
            Page {page} of {data.pagination.totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= data.pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* Quick Syllabus Preview Dialog */}
      <Modal
        isOpen={Boolean(previewCourse)}
        onClose={() => setPreviewCourse(null)}
        title={previewCourse?.title || 'Course Syllabus'}
        subtitle={
          previewCourse
            ? [previewCourse.category, previewCourse.level, previewCourse.institutionName].filter(Boolean).join(' • ')
            : undefined
        }
        icon={<BookOpen className="w-5 h-5" />}
        maxWidth={640}
      >
        {previewCourse && (
          <div className="space-y-5 text-sm text-foreground">
            <p className="text-muted-foreground leading-relaxed m-0">
              {previewCourse.description || previewCourse.tagline}
            </p>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-subtle text-foreground font-semibold border border-border">
                <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                {previewCourse.durationHours || 12} hours
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 font-semibold border border-blue-200 dark:border-blue-500/30">
                <ShieldCheck className="w-3.5 h-3.5" />
                {previewCourse.instructorName}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-500/30">
                {formatCoursePrice(previewCourse) === 'Free' ? 'Free Access' : formatCoursePrice(previewCourse)}
              </span>
            </div>

            {Array.isArray(previewCourse.learningOutcomes) && previewCourse.learningOutcomes.length > 0 && (
              <div className="rounded-xl bg-surface-subtle border border-border p-4">
                <div className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground mb-2.5">
                  Learning Outcomes
                </div>
                <ul className="space-y-1.5 list-none p-0 m-0 text-xs sm:text-sm text-foreground">
                  {previewCourse.learningOutcomes.slice(0, 4).map((outcome, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{outcome}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(previewCourse.modules) && previewCourse.modules.length > 0 && (
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground mb-2.5">
                  Curriculum Structure ({previewCourse.modules.length} Modules)
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {previewCourse.modules.map((mod, idx) => (
                    <div
                      key={mod.id || idx}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-card border border-border text-xs sm:text-sm"
                    >
                      <div className="min-w-0 font-semibold text-foreground truncate">
                        <span className="text-blue-700 dark:text-sky-400 font-bold mr-2">{String(idx + 1).padStart(2, '0')}</span>
                        {mod.title}
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
                        {(mod.lessons || []).length} lessons
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-border flex items-center justify-end gap-2.5">
              <Button variant="secondary" size="md" onClick={() => setPreviewCourse(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="md"
                rightIcon={<ArrowRight className="w-4 h-4" />}
                onClick={() => {
                  const targetId = previewCourse.id;
                  setPreviewCourse(null);
                  handleCardClick(targetId);
                }}
              >
                View Full Course
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
};
