import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { useApp } from '../context/AppContext';
import { useSafeReducedMotion } from '../lib/motion';
import { api } from '../api';
import { isDisallowedPrimaryCourse } from '../lib/courseScope';
import {
  Search,
  School,
  GraduationCap,
  Briefcase,
  UserCheck,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Video,
  ChevronRight,
  Layers,
  Award,
  BookOpen,
  Users,
  FileSpreadsheet,
  PlayCircle,
  QrCode,
} from 'lucide-react';
import { Button, TextReveal, StaggerReveal, StaggerItem, FloatSlot } from '../components/ui';
import { CourseCatalog } from '../components/catalog/CourseCatalog';
import {
  AnimatedCounter,
  PlatformDashboardShowcase,
  HomepageFaqAndCta,
} from '../components/home/HomepageShowcaseAndFaq';
import { cn } from '../lib/utils';

export const LandingPage: React.FC = () => {
  const { openCourse, setCurrentPage, t, currentUser } = useApp();
  const shouldReduceMotion = useSafeReducedMotion();
  const [searchTerm, setSearchTerm] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [activeAudience, setActiveAudience] = useState<string>('All');
  const [activeArchIndex, setActiveArchIndex] = useState<number>(0);
  const [heroImageError, setHeroImageError] = useState(false);

  const heroEase = [0.22, 1, 0.36, 1] as const;

  // Share cached catalog query with CourseCatalog for authentic homepage statistics
  const { data: catalogCourses = [], isLoading: statsLoading } = useQuery({
    queryKey: ['courses-catalog', { category: 'All' }],
    queryFn: async () => {
      const response = await api.getCourses({});
      return (response.courses || []).filter((course) => !isDisallowedPrimaryCourse(course));
    },
    staleTime: 60_000,
  });

  const { data: popularCategories = [] } = useQuery({
    queryKey: ['categories-public'],
    queryFn: async () => {
      if (typeof api.getCategories !== 'function') return [];
      const res = await api.getCategories();
      return (res?.categories || []).filter((c: any) => c?.name && c.isActive !== false);
    },
    staleTime: 300_000,
    retry: false,
  });

  const featuredInstructors = useMemo(() => {
    const map = new Map<
      string,
      { name: string; courseCount: number; enrolledTotal: number; ratingSum: number; ratingCount: number; topCategory: string }
    >();
    for (const c of catalogCourses) {
      const name = c.instructorName?.trim();
      if (!name) continue;
      const existing = map.get(name) || {
        name,
        courseCount: 0,
        enrolledTotal: 0,
        ratingSum: 0,
        ratingCount: 0,
        topCategory: c.category || 'General',
      };
      existing.courseCount += 1;
      existing.enrolledTotal += Number(c.enrolledCount) || 0;
      if (Number(c.ratingCount) > 0 && Number(c.rating) > 0) {
        existing.ratingSum += Number(c.rating) * Number(c.ratingCount);
        existing.ratingCount += Number(c.ratingCount);
      }
      map.set(name, existing);
    }
    return Array.from(map.values())
      .sort((a, b) => b.courseCount - a.courseCount || b.enrolledTotal - a.enrolledTotal)
      .slice(0, 4);
  }, [catalogCourses]);

  const liveMetrics = useMemo(() => {
    const courseCount = catalogCourses.length;
    const totalEnrolled = catalogCourses.reduce((sum, c) => sum + (Number(c.enrolledCount) || 0), 0);
    const instructorCount = new Set(
      catalogCourses.map((c) => c.instructorName?.trim()).filter(Boolean)
    ).size;

    return { courseCount, totalEnrolled, instructorCount };
  }, [catalogCourses]);

  const scrollToCatalog = () => {
    document.getElementById('course-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleGetStarted = () => {
    if (!currentUser) {
      setCurrentPage('register');
      return;
    }
    switch (currentUser.activeRole) {
      case 'ADMIN':
      case 'PLATFORM_ADMIN':
        setCurrentPage('admin-dashboard');
        break;
      case 'INSTRUCTOR':
        setCurrentPage('teacher-studio');
        break;
      default:
        setCurrentPage('learner-dashboard');
        break;
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchTerm);
    scrollToCatalog();
  };

  const handleQuickTopic = (topic: string) => {
    setSearchTerm(topic);
    setAppliedSearch(topic);
    scrollToCatalog();
  };

  const audienceCategories = [
    {
      id: 'schools',
      label: 'High Schools & Secondary',
      subtext: 'Grades 9–12 curricula, live classrooms, and graded coursework',
      accent: 'from-blue-600 to-sky-500',
      iconBg: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 border-blue-200/70 dark:border-blue-500/30',
      icon: <School size={20} />,
    },
    {
      id: 'universities',
      label: 'Universities & Colleges',
      subtext: 'Structured undergraduate and graduate courses led by verified subject experts',
      accent: 'from-indigo-600 to-violet-600',
      iconBg: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-500/30',
      icon: <GraduationCap size={20} />,
    },
    {
      id: 'training',
      label: 'TVET & Technical Institutes',
      subtext: 'Applied technical labs, practical assessments, and trade credentials',
      accent: 'from-emerald-600 to-teal-500',
      iconBg: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/30',
      icon: <Briefcase size={20} />,
    },
    {
      id: 'independent',
      label: 'Independent Scholars',
      subtext: 'Open self-paced study with verified completion certificates',
      accent: 'from-amber-500 to-orange-500',
      iconBg: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/30',
      icon: <UserCheck size={20} />,
    },
  ];

  const architectureSteps = [
    {
      step: '01',
      title: 'Marketplace Quality Review',
      description:
        'Instructors submit course curricula and expertise dossiers for structured marketplace review before publishing.',
      highlights: ['Instructor Verification', 'Curated Public Catalog', 'Role-Based Security'],
      ctaLabel: 'Explore Catalog',
      onAction: scrollToCatalog,
      icon: <ShieldCheck size={20} />,
      color: 'text-blue-600 dark:text-sky-300 bg-blue-50 dark:bg-blue-500/15 border-blue-200/80 dark:border-blue-500/30',
    },
    {
      step: '02',
      title: 'Curriculum Authoring',
      description:
        'Instructors structure video lectures, readings, chapter quizzes, and timed assessments in four steps.',
      highlights: ['HLS Adaptive Streaming', 'Chapter Mandatory Quizzes', 'Excel / CSV Exam Import'],
      ctaLabel: 'Explore Curricula',
      onAction: scrollToCatalog,
      icon: <Layers size={20} />,
      color: 'text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/80 dark:border-indigo-500/30',
    },
    {
      step: '03',
      title: 'Live Interactive Lectures',
      description:
        'Real-time LiveKit rooms host live instruction, screen sharing, class discussion, and attendance tracking.',
      highlights: ['Real-Time Q&A & Discourse', 'Host Moderation Controls', 'Attendance Recording'],
      ctaLabel: 'Browse Live-Ready Courses',
      onAction: scrollToCatalog,
      icon: <Video size={20} />,
      color: 'text-emerald-600 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/80 dark:border-emerald-500/30',
    },
    {
      step: '04',
      title: 'Verifiable PDF Certificates',
      description:
        'Learners who complete coursework and pass assessments download signed PDF certificates directly from their dashboard.',
      highlights: ['Instant PDF Diploma Export', 'SHA-256 Tamper Protection', 'Public QR Verification & LinkedIn Sharing'],
      ctaLabel: 'Browse Courses',
      onAction: scrollToCatalog,
      icon: <Award size={20} />,
      color: 'text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border-amber-200/80 dark:border-amber-500/30',
    },
  ];

  const quickTopics = ['Computer Science', 'Physics', 'Engineering', 'Leadership'];

  return (
    <div className="bg-background min-h-screen flex flex-col text-foreground transition-colors duration-200">
      {/* Full-Width Animated Mesh Hero Section (#07152E -> #102B50 -> #174A75 -> #167D9A) */}
      <section
        aria-label="Unified Learning Infrastructure Hero Banner"
        className="relative w-full overflow-hidden hero-navy-aurora border-b border-white/10"
      >
        {/* Subtle grid + soft continuous cyan/blue aurora ambient glows */}
        <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern opacity-20 pointer-events-none" />
        {!shouldReduceMotion && (
          <>
            <motion.div
              aria-hidden="true"
              animate={{ x: [0, 36, -18, 0], y: [0, -24, 18, 0], scale: [1, 1.08, 0.96, 1] }}
              transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -top-24 -left-16 h-[380px] w-[380px] rounded-full bg-[#167D9A]/35 blur-[96px]"
            />
            <motion.div
              aria-hidden="true"
              animate={{ x: [0, -32, 20, 0], y: [0, 26, -16, 0], scale: [1, 0.95, 1.07, 1] }}
              transition={{ duration: 24, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -bottom-28 right-8 h-[420px] w-[420px] rounded-full bg-[#174A75]/45 blur-[104px]"
            />
          </>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07152E]/35 via-transparent to-[#07152E]/65"
        />

        <div className="relative z-10 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: Gradual Hero Typography & Primary Actions */}
            <div className="lg:col-span-7">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.95, delay: shouldReduceMotion ? 0 : 0.06, ease: heroEase }}
                className="mb-4"
              >
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-sky-300/30 text-sky-100 text-[11px] sm:text-xs font-bold uppercase tracking-[0.12em]">
                  <ShieldCheck size={14} className="text-sky-300 shrink-0" />
                  <span>Unified Online Learning Marketplace</span>
                </span>
              </motion.div>

              <motion.h1
                initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.5, delay: shouldReduceMotion ? 0 : 0.08, ease: heroEase }}
                className="text-3xl sm:text-4xl md:text-5xl lg:text-[3.35rem] font-extrabold text-white leading-[1.09] tracking-[-0.025em] drop-shadow-sm"
              >
                Master In-Demand Skills Across{' '}
                <motion.span
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.48, delay: shouldReduceMotion ? 0 : 0.2, ease: heroEase }}
                  className="relative inline-block"
                >
                  <span className="font-serif italic font-bold bg-gradient-to-r from-sky-200 via-cyan-200 to-blue-200 bg-clip-text text-transparent pr-1">
                    Every Discipline
                  </span>
                  <motion.span
                    aria-hidden="true"
                    initial={shouldReduceMotion ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.45, delay: shouldReduceMotion ? 0 : 0.32, ease: heroEase }}
                    className="block h-[3px] w-full origin-left rounded-full bg-gradient-to-r from-sky-300 via-cyan-300 to-blue-400/80 mt-1"
                  />
                </motion.span>
              </motion.h1>

              <motion.p
                initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.48, delay: shouldReduceMotion ? 0 : 0.24, ease: heroEase }}
                className="mt-4 mb-7 text-sm sm:text-base md:text-[17px] text-sky-50/90 max-w-xl leading-relaxed"
              >
                Discover expert-led courses across university subjects, technical trades, software engineering, and secondary studies—with live classrooms, proctored exams, and downloadable PDF certificates.
              </motion.p>

              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.46, delay: shouldReduceMotion ? 0 : 0.32, ease: heroEase }}
                className="flex flex-wrap items-center gap-3.5"
              >
                <button
                  type="button"
                  onClick={scrollToCatalog}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#2563EB] to-[#06B6D4] hover:from-blue-700 hover:to-cyan-600 text-white font-bold text-sm sm:text-base px-6 py-3.5 shadow-xl shadow-[#07152E]/50 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] transition-all duration-200 cursor-pointer border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#07152E]"
                >
                  <span>Explore Courses</span>
                  <ArrowRight size={16} />
                </button>

                <button
                  type="button"
                  onClick={handleGetStarted}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-white font-semibold text-sm sm:text-base px-6 py-3.5 border border-white/30 hover:border-cyan-300/70 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#07152E]"
                >
                  <span>Get Started</span>
                </button>
              </motion.div>
            </div>

            {/* Right Column: Editorial Photographic Stage + Live Campus Telemetry */}
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.54, delay: shouldReduceMotion ? 0 : 0.16, ease: heroEase }}
              className="lg:col-span-5"
            >
              <FloatSlot duration="6.0s" delay="0.2s">
                <div className="rounded-3xl bg-[#07152E]/70 backdrop-blur-xl border border-white/15 p-3 sm:p-4 shadow-2xl shadow-[#07152E]/60">
                  <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#102B50]/80 aspect-[16/11] flex flex-col justify-between">
                    {!heroImageError ? (
                      <img
                        src="/assets/hero-banner.jpg"
                        alt="Educator holding illuminated graduation cap over digital learning workspace"
                        onError={() => setHeroImageError(true)}
                        className="absolute inset-0 w-full h-full object-cover object-center opacity-90"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#102B50] to-[#167D9A]/60">
                        <GraduationCap size={56} className="text-cyan-200/80" />
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07152E]/95 via-[#07152E]/25 to-[#07152E]/40"
                    />

                    {/* Top Floating Status Bar */}
                    <div className="relative z-10 p-3.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#07152E]/75 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white truncate">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
                        <span className="truncate">marketplace.edusphere.io</span>
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-[#167D9A]/65 backdrop-blur-md border border-cyan-300/30 text-[10px] font-bold uppercase tracking-wider text-cyan-50 shrink-0">
                        Live Marketplace
                      </span>
                    </div>

                    {/* Bottom Dynamic Summary Overlay */}
                    <div className="relative z-10 p-4 sm:p-5 flex items-end justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                          {liveMetrics.courseCount > 0 ? `${liveMetrics.courseCount} Published Courses` : 'Global Learning Catalog'}
                        </div>
                        <div className="text-sm sm:text-base font-bold text-white mt-0.5 leading-snug">
                          {liveMetrics.instructorCount > 0
                            ? `${liveMetrics.instructorCount} Expert Instructors`
                            : 'Learn from Verified Experts'}
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center text-cyan-200 shrink-0">
                        <GraduationCap size={20} />
                      </div>
                    </div>
                  </div>
                </div>
              </FloatSlot>
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 1: Platform Statistics & Academic Discovery Strip (#FFFFFF pure white) */}
      <section className="relative bg-white dark:bg-background border-b border-[#DCE8F8] dark:border-border py-12 sm:py-16 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/3 w-96 h-48 rounded-full bg-[#F0F7FF] dark:bg-sky-500/5 blur-3xl"
        />
        <div className="max-w-[1240px] mx-auto relative z-10 space-y-8">
          {/* Live 4-Metric Telemetry Strip */}
          <div>
            <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5" staggerDelay={0.14}>
              {[
                {
                  label: 'Active Learners',
                  numericValue: liveMetrics.totalEnrolled,
                  fallbackText: statsLoading ? 'Loading…' : 'Open Enrollment',
                  subtext: 'Live course enrollments',
                  icon: <Users size={20} className="text-[#167D9A] dark:text-sky-400" />,
                },
                {
                  label: 'Published Courses',
                  numericValue: liveMetrics.courseCount,
                  fallbackText: statsLoading ? 'Loading…' : 'Multi-Tier Catalog',
                  subtext: 'Reviewed marketplace curricula',
                  icon: <BookOpen size={20} className="text-[#174A75] dark:text-sky-300" />,
                },
                {
                  label: 'Expert Instructors',
                  numericValue: liveMetrics.instructorCount,
                  fallbackText: statsLoading ? 'Loading…' : 'Approved Faculty',
                  subtext: 'Active course creators',
                  icon: <GraduationCap size={20} className="text-[#167D9A] dark:text-cyan-300" />,
                },
                {
                  label: 'Live Virtual Rooms',
                  numericValue: 0,
                  fallbackText: 'LiveKit WebRTC',
                  subtext: 'Interactive Q&A & broadcasts',
                  icon: <Video size={20} className="text-[#174A75] dark:text-sky-300" />,
                },
              ].map((stat, idx) => (
                <StaggerItem key={stat.label} index={idx}>
                  <FloatSlot duration={`${5.3 + (idx % 4) * 0.45}s`} delay={`${idx * 0.35}s`} className="h-full">
                  <div className="h-full rounded-2xl bg-[#F5F9FF] dark:bg-card border border-[#DCE8F8] dark:border-border p-5 sm:p-6 shadow-[0_6px_22px_-12px_rgba(16,43,80,0.08)] card-hover-lift flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                        {stat.label}
                      </div>
                      <div className="text-3xl sm:text-[2.1rem] font-extrabold text-[#102B50] dark:text-white tracking-tight mt-1.5 leading-none">
                        {stat.numericValue > 0 ? (
                          <AnimatedCounter value={stat.numericValue} />
                        ) : (
                          <span className="text-lg sm:text-xl font-bold text-[#174A75] dark:text-sky-300">
                            {stat.fallbackText}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#475569] dark:text-slate-400 mt-2">
                        {stat.subtext}
                      </div>
                    </div>
                    <div className="w-11 h-11 rounded-2xl bg-white dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-700 shadow-xs flex items-center justify-center shrink-0">
                      {stat.icon}
                    </div>
                  </div>
                  </FloatSlot>
                </StaggerItem>
              ))}
            </StaggerReveal>
          </div>

          {/* Integrated Discovery Search & Campus Onboarding */}
          <div className="pt-7 border-t border-[#DCE8F8] dark:border-border flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex-1 max-w-2xl">
              <form
                onSubmit={handleSearch}
                className="flex flex-col sm:flex-row gap-2.5 p-1.5 rounded-2xl bg-[#F5F9FF] dark:bg-card border border-[#DCE8F8] dark:border-border shadow-[0_8px_24px_-12px_rgba(16,43,80,0.1)] focus-within:border-[#167D9A] focus-within:ring-4 focus-within:ring-cyan-500/10 transition-all"
              >
                <div className="relative flex-1 flex items-center">
                  <Search size={18} className="absolute left-3.5 text-[#475569] pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search courses, faculties, or subjects..."
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setAppliedSearch(e.target.value);
                    }}
                    className="w-full h-11 pl-11 pr-3 bg-transparent text-[#102B50] dark:text-foreground rounded-xl text-sm sm:text-base outline-none placeholder:text-slate-400"
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="h-11 px-6 rounded-xl shrink-0"
                >
                  {t.searchBtn}
                </Button>
              </form>

              <div className="flex flex-wrap items-center gap-2 mt-3 text-xs">
                <span className="text-[#475569] dark:text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">
                  Topics:
                </span>
                {quickTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => handleQuickTopic(topic)}
                    className="px-3 py-1 rounded-full bg-white dark:bg-card hover:bg-blue-50/80 dark:hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-sky-300 text-[#102B50] dark:text-foreground border border-[#DCE8F8] dark:border-border hover:border-blue-400 font-semibold transition-all cursor-pointer shadow-xs"
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>

            <Button
              onClick={() => setCurrentPage(currentUser ? 'learner-dashboard' : 'register')}
              variant="secondary"
              size="md"
              leftIcon={<GraduationCap size={15} />}
              className="shrink-0 self-start lg:self-center"
            >
              {currentUser ? 'My Learning' : 'Start Learning Free'}
            </Button>
          </div>
        </div>
      </section>

      {/* Popular Learning Categories (Real API Data Only) */}
      {popularCategories.length > 0 && (
        <section className="bg-white dark:bg-background border-b border-[#DCE8F8] dark:border-border py-12 sm:py-14 px-4 sm:px-6 lg:px-8">
          <div className="max-w-[1240px] mx-auto">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#14B8A6] dark:text-teal-300">
                  Discover by Discipline
                </span>
                <TextReveal
                  as="h2"
                  delay={0.06}
                  duration={0.9}
                  className="text-2xl sm:text-3xl font-extrabold text-[#172554] dark:text-white tracking-[-0.02em] mt-1"
                >
                  Popular Learning Categories
                </TextReveal>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCurrentPage('catalog')}
                rightIcon={<ArrowRight size={14} />}
              >
                Explore All Categories
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {popularCategories.slice(0, 8).map((cat: any) => (
                <button
                  key={cat.id || cat.slug || cat.name}
                  type="button"
                  onClick={() => handleQuickTopic(cat.name)}
                  className="group text-left rounded-2xl bg-[#F8FAFC] dark:bg-card border border-[#DCE8F8] dark:border-border hover:border-[#2563EB]/60 hover:bg-white dark:hover:bg-slate-800/80 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#172554] dark:text-white group-hover:text-[#2563EB] dark:group-hover:text-sky-300 truncate transition-colors">
                      {cat.name}
                    </div>
                    {typeof cat.courseCount === 'number' && cat.courseCount > 0 && (
                      <div className="text-[11px] text-[#475569] dark:text-slate-400 mt-0.5 tabular-nums">
                        {cat.courseCount} {cat.courseCount === 1 ? 'course' : 'courses'}
                      </div>
                    )}
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-700 text-[#2563EB] dark:text-sky-400 flex items-center justify-center shrink-0 group-hover:bg-[#2563EB] group-hover:text-white group-hover:border-[#2563EB] transition-colors">
                    <BookOpen size={16} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* SECTION 2: Educational Sectors & Featured Courses (#F0F7FF very light blue canvas) */}
      <section className="relative bg-[#F0F7FF] dark:bg-slate-900/45 border-b border-[#DCE8F8] dark:border-border pt-14 sm:pt-16 pb-6 sm:pb-10 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-20 w-80 h-80 rounded-full bg-sky-200/40 dark:bg-sky-500/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-12 right-0 w-96 h-96 rounded-full bg-cyan-200/30 dark:bg-cyan-500/10 blur-3xl"
        />

        {/* Learning Sectors Filter Strip */}
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 mb-6 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <TextReveal
                  as="h2"
                  delay={0.08}
                  duration={1.0}
                  className="text-2xl sm:text-3xl font-extrabold text-[#102B50] dark:text-white tracking-[-0.02em]"
                >
                  Choose Your Academic Tier
                </TextReveal>
                <p className="text-[#475569] dark:text-slate-300 text-xs sm:text-sm mt-1">
                  Select a tier below to filter featured programs in the catalog.
                </p>
              </div>
              {activeAudience !== 'All' && (
                <div className="self-start sm:self-auto flex items-center gap-3">
                  <button
                    type="button"
                    onClick={scrollToCatalog}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-blue-500/15 hover:bg-blue-50 border border-[#DCE8F8] dark:border-blue-500/30 text-xs font-bold text-[#174A75] dark:text-sky-300 cursor-pointer transition-colors shadow-xs"
                  >
                    <span>Jump to filtered courses</span>
                    <ArrowRight size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAudience('All')}
                    className="text-xs font-bold text-[#475569] dark:text-slate-300 hover:text-[#102B50] underline underline-offset-4 cursor-pointer"
                  >
                    Show all sectors
                  </button>
                </div>
              )}
            </div>

            <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5" staggerDelay={0.14}>
              {audienceCategories.map((cat, idx) => {
                const isActive = activeAudience === cat.id;
                return (
                  <StaggerItem key={cat.id} index={idx} className="h-full">
                    <FloatSlot duration={`${5.0 + (idx % 4) * 0.55}s`} delay={`${idx * 0.35}s`} className="h-full">
                    <div
                      onClick={() => {
                        const next = isActive ? 'All' : cat.id;
                        setActiveAudience(next);
                      }}
                      tabIndex={0}
                      role="button"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveAudience(isActive ? 'All' : cat.id);
                        }
                      }}
                      className={cn(
                        'relative overflow-hidden h-full bg-white dark:bg-card rounded-2xl p-5 border flex flex-col justify-between cursor-pointer card-hover-lift outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                        isActive
                          ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-[0_12px_28px_-12px_rgba(37,99,235,0.26)]'
                          : 'border-[#DCE8F8] dark:border-border shadow-[0_6px_22px_-12px_rgba(16,43,80,0.08)] hover:border-blue-500/70 dark:hover:border-sky-400/70'
                      )}
                    >
                      <div className={cn('absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r opacity-90', cat.accent)} />
                      <div>
                        <div
                          className={cn(
                            'w-10 h-10 rounded-xl border flex items-center justify-center mb-4 transition-colors',
                            isActive ? 'bg-[#102B50] text-white border-[#102B50] shadow-xs' : cat.iconBg
                          )}
                        >
                          {cat.icon}
                        </div>
                        <div className="font-bold text-sm sm:text-base text-[#102B50] dark:text-white tracking-tight mb-1.5">
                          {cat.label}
                        </div>
                        <div className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                          {cat.subtext}
                        </div>
                      </div>

                      <div
                        className={cn(
                          'mt-5 pt-3.5 border-t border-[#DCE8F8]/70 dark:border-border flex items-center justify-between text-xs font-semibold',
                          isActive ? 'text-blue-700 dark:text-sky-300 font-bold' : 'text-[#475569] dark:text-slate-400'
                        )}
                      >
                        <span>{isActive ? 'Filtered View Active' : 'Filter by this tier'}</span>
                        <ChevronRight size={15} className={cn('transition-transform', isActive && 'translate-x-0.5')} />
                      </div>
                    </div>
                    </FloatSlot>
                  </StaggerItem>
                );
              })}
            </StaggerReveal>
          </div>

        {/* Featured Courses Directory */}
        <div className="relative z-10">
          <CourseCatalog
            externalSearch={appliedSearch}
            audienceFilter={activeAudience}
            onClearAudienceFilter={() => {
              setActiveAudience('All');
              setSearchTerm('');
              setAppliedSearch('');
            }}
            onSelectCourse={openCourse}
            className="py-6 sm:py-10"
          />
        </div>
      </section>

      {/* SECTION 3: How EduSphere Works (#FFFFFF pure white) */}
      <section className="relative bg-white dark:bg-background border-b border-[#DCE8F8] dark:border-border py-14 sm:py-18 px-4 sm:px-6 lg:px-8 overflow-hidden">
          <div className="max-w-[1240px] mx-auto relative z-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <span className="text-xs font-bold text-[#167D9A] dark:text-sky-400 uppercase tracking-[0.12em]">
                  Platform Workflow
                </span>
                <TextReveal
                  as="h2"
                  delay={0.08}
                  duration={1.0}
                  className="text-2xl sm:text-3xl font-extrabold text-[#102B50] dark:text-white tracking-[-0.025em] mt-1"
                >
                  From Course Discovery to Verified Certification
                </TextReveal>
              </div>
              <p className="text-[#475569] dark:text-slate-300 text-xs sm:text-sm m-0 max-w-md">
                Inspect any stage below to see how learners and instructors move from enrollment to certification.
              </p>
            </div>

            <StaggerReveal className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6" staggerDelay={0.15}>
              <div
                aria-hidden="true"
                className="hidden lg:block absolute top-11 left-16 right-16 h-[2px] bg-gradient-to-r from-[#DCE8F8] via-[#167D9A]/40 to-[#DCE8F8] pointer-events-none"
              />
              {architectureSteps.map((item, idx) => {
                const isSelected = activeArchIndex === idx;
                return (
                  <StaggerItem key={item.step} index={idx} className="h-full">
                    <button
                      type="button"
                      onClick={() => setActiveArchIndex(idx)}
                      onMouseEnter={() => setActiveArchIndex(idx)}
                      aria-pressed={isSelected}
                      className={cn(
                        'relative h-full w-full text-left bg-white dark:bg-card rounded-2xl border p-6 card-hover-lift group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D9A]',
                        isSelected
                          ? 'border-[#167D9A] ring-2 ring-[#167D9A]/15 shadow-[0_12px_30px_-14px_rgba(22,125,154,0.28)] bg-[#F5F9FF]/60 dark:bg-card'
                          : 'border-[#DCE8F8] dark:border-border hover:border-[#167D9A]/50 shadow-[0_6px_22px_-12px_rgba(16,43,80,0.08)]'
                      )}
                    >
                      <div className="flex items-center justify-between mb-4">
                        <div className={cn('w-10 h-10 rounded-xl border flex items-center justify-center relative z-10', item.color)}>
                          {item.icon}
                        </div>
                        <span
                          className={cn(
                            'font-serif italic text-2xl font-bold transition-colors select-none tabular-nums',
                            isSelected ? 'text-[#167D9A] dark:text-sky-400' : 'text-[#DCE8F8] dark:text-slate-600 group-hover:text-[#174A75]/60'
                          )}
                        >
                          {item.step}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-[#167D9A] dark:text-sky-400 uppercase tracking-[0.08em] mb-1">
                        Step {item.step}
                      </div>
                      <h3 className="text-base font-bold text-[#102B50] dark:text-white tracking-tight mb-2">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                        {item.description}
                      </p>
                    </button>
                  </StaggerItem>
                );
              })}
            </StaggerReveal>

            {architectureSteps[activeArchIndex] && (
              <div className="mt-6 rounded-2xl bg-[#F5F9FF] dark:bg-card border border-[#DCE8F8] dark:border-border p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#174A75] dark:text-sky-400">
                    Stage {architectureSteps[activeArchIndex].step} • {architectureSteps[activeArchIndex].title}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {architectureSteps[activeArchIndex].highlights.map((highlight) => (
                      <span
                        key={highlight}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-[#DCE8F8] dark:border-border text-xs font-semibold text-[#102B50] dark:text-foreground"
                      >
                        <CheckCircle2 size={13} className="text-[#167D9A] dark:text-emerald-400 shrink-0" />
                        <span>{highlight}</span>
                      </span>
                    ))}
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={architectureSteps[activeArchIndex].onAction}
                  rightIcon={<ArrowRight size={14} />}
                  className="shrink-0 self-start md:self-auto"
                >
                  {architectureSteps[activeArchIndex].ctaLabel}
                </Button>
              </div>
            )}
          </div>
        </section>

      {/* SECTION 4: Curated Platform Capabilities (#F5F9FF soft blue-gray canvas) */}
      <section className="relative bg-[#F5F9FF] dark:bg-slate-900/50 py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border overflow-hidden">
          <div className="max-w-[1240px] mx-auto relative z-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-9">
              <div>
                <span className="text-xs font-bold text-[#167D9A] dark:text-sky-400 uppercase tracking-[0.12em]">
                  Core Infrastructure
                </span>
                <TextReveal
                  as="h2"
                  delay={0.08}
                  duration={1.0}
                  className="text-2xl sm:text-3xl font-extrabold text-[#102B50] dark:text-white tracking-[-0.025em] mt-1"
                >
                  Built for Learning, Assessment &amp; Certification
                </TextReveal>
              </div>
            </div>

            <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5" staggerDelay={0.14}>
              {[
                {
                  title: 'HLS Video & AI Study Tutor',
                  description:
                    'Adaptive lecture streaming paired with course-context Q&A and chapter progress checkpoints.',
                  icon: <PlayCircle size={20} className="text-[#167D9A] dark:text-sky-400" />,
                },
                {
                  title: 'Bulk Exam Bank Importer',
                  description:
                    'Import quizzes and proctored finals directly from Excel (.xlsx), CSV, or Aiken text.',
                  icon: <FileSpreadsheet size={20} className="text-[#174A75] dark:text-sky-300" />,
                },
                {
                  title: 'Signed PDF Certificates',
                  description:
                    'Landscape A4 PDF certificates generated automatically upon passing assessments and downloadable from My Certificates.',
                  icon: <QrCode size={20} className="text-[#167D9A] dark:text-cyan-300" />,
                },
                {
                  title: 'Live Virtual Classrooms',
                  description:
                    'Interactive LiveKit video stages with screen sharing, live chat, and attendance records.',
                  icon: <Video size={20} className="text-[#174A75] dark:text-sky-300" />,
                },
              ].map((feature, idx) => (
                <StaggerItem key={feature.title} index={idx} className="h-full">
                  <FloatSlot duration={`${5.1 + (idx % 4) * 0.45}s`} delay={`${(idx % 4) * 0.3}s`} className="h-full">
                  <div className="h-full rounded-2xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border hover:border-blue-500/70 p-5 sm:p-6 shadow-[0_6px_22px_-12px_rgba(16,43,80,0.08)] card-hover-lift flex flex-col justify-between group">
                    <div>
                      <div className="w-11 h-11 rounded-xl bg-[#F0F7FF] dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-700 flex items-center justify-center mb-4 transition-transform duration-200 group-hover:scale-105">
                        {feature.icon}
                      </div>
                      <h3 className="text-base font-bold text-[#102B50] dark:text-white group-hover:text-blue-700 dark:group-hover:text-sky-300 transition-colors tracking-tight mb-2">
                        {feature.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed m-0">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                  </FloatSlot>
                </StaggerItem>
              ))}
            </StaggerReveal>
          </div>
        </section>

      {/* SECTION 5: Interactive Role Workspace Explorer (#FFFFFF pure white) */}
      <PlatformDashboardShowcase
        onOpenCourses={scrollToCatalog}
        onNavigate={setCurrentPage}
        courseCount={liveMetrics.courseCount}
      />

      {/* Featured Instructors (Real Published Course Authors Only) */}
      {featuredInstructors.length > 0 && (
        <section className="bg-[#F8FAFC] dark:bg-slate-900/40 py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border">
          <div className="max-w-[1240px] mx-auto">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#14B8A6] dark:text-teal-300">
                  Learn from Practitioners
                </span>
                <TextReveal
                  as="h2"
                  delay={0.06}
                  duration={0.9}
                  className="text-2xl sm:text-3xl font-extrabold text-[#172554] dark:text-white tracking-[-0.025em] mt-1"
                >
                  Featured Instructors
                </TextReveal>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featuredInstructors.map((inst) => {
                const avgRating =
                  inst.ratingCount > 0 ? (inst.ratingSum / inst.ratingCount).toFixed(1) : null;
                return (
                  <div
                    key={inst.name}
                    className="rounded-2xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#172554] to-[#2563EB] text-white font-extrabold text-lg flex items-center justify-center shrink-0">
                        {inst.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#172554] dark:text-white truncate">
                          {inst.name}
                        </div>
                        <div className="text-xs text-[#475569] dark:text-slate-400 truncate">
                          {inst.topCategory}
                        </div>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-[#DCE8F8]/70 dark:border-border flex items-center justify-between text-xs text-[#475569] dark:text-slate-300 tabular-nums">
                      <span>
                        <strong className="text-[#172554] dark:text-white">{inst.courseCount}</strong>{' '}
                        {inst.courseCount === 1 ? 'course' : 'courses'}
                      </span>
                      {avgRating ? (
                        <span className="font-bold text-amber-600 dark:text-amber-300">
                          ★ {avgRating}
                        </span>
                      ) : inst.enrolledTotal > 0 ? (
                        <span>{inst.enrolledTotal.toLocaleString()} learners</span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Certificate & Achievement Showcase (No Manual Lookup Input on Homepage) */}
      <section className="bg-white dark:bg-background py-14 sm:py-18 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border">
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#14B8A6] dark:text-teal-300">
              <Award size={14} />
              <span>Shareable Credentials</span>
            </span>
            <TextReveal
              as="h2"
              delay={0.06}
              duration={0.95}
              className="text-2xl sm:text-3xl font-extrabold text-[#172554] dark:text-white tracking-[-0.025em] m-0"
            >
              Earn Trusted, Tamper-Evident Digital Certificates
            </TextReveal>
            <p className="text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed m-0">
              Every eligible completion automatically generates a signed A4 PDF credential with an embedded QR code, HMAC-SHA256 verification digest, permanent shareable URL, and one-click LinkedIn sharing.
            </p>
            <ul className="space-y-2 list-none p-0 m-0 text-xs sm:text-sm text-[#172554] dark:text-slate-200 font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#14B8A6] shrink-0" />
                <span>Automatic issuance once backend verifies all course requirements</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#14B8A6] shrink-0" />
                <span>Read-only public QR verification page for employers</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#14B8A6] shrink-0" />
                <span>One-click PDF download and Add to LinkedIn from your dashboard</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-3xl bg-white text-slate-900 border-2 border-[#2563EB] p-6 sm:p-8 shadow-[0_20px_50px_-24px_rgba(23,37,84,0.22)]">
              <div className="pointer-events-none absolute inset-2.5 rounded-2xl border border-[#172554]/25" />
              <div className="relative z-10 text-center space-y-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Sample Credential Preview
                </span>
                <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center mx-auto shadow-sm">
                  <Award size={24} />
                </div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-slate-500">
                  EduSphere Marketplace
                </div>
                <div className="text-lg sm:text-xl font-serif font-bold text-[#172554]">
                  Certificate of Course Completion
                </div>
                <p className="text-xs text-slate-500 m-0">
                  Includes recipient name, course title, instructor signature, issue date, QR code, and SHA-256 integrity hash.
                </p>
                <div className="pt-3 border-t border-slate-200 flex items-center justify-center gap-4 text-[11px] text-slate-600 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <QrCode size={13} className="text-[#2563EB]" />
                    QR Verified
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck size={13} className="text-[#14B8A6]" />
                    HMAC-SHA256 Signed
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: Teach on EduSphere Marketplace Banner */}
      <section className="bg-[#F0F7FF] dark:bg-slate-900/45 py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border">
        <div className="max-w-[1240px] mx-auto">
          <div className="bg-white dark:bg-card rounded-2xl border border-[#DCE8F8] dark:border-border p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#F0F7FF] dark:bg-blue-500/15 text-[#174A75] dark:text-sky-400 border border-[#DCE8F8] dark:border-blue-500/30 flex items-center justify-center shrink-0">
                <GraduationCap size={22} />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#102B50] dark:text-white">
                  Teach on EduSphere — Share Your Expertise Globally
                </h3>
                <p className="text-xs sm:text-sm text-[#475569] dark:text-muted-foreground mt-0.5 m-0">
                  Instructors create video courses, graded examinations, live classes, and earn transparently through our double-entry marketplace ledger.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              size="md"
              onClick={() => setCurrentPage(currentUser ? 'learner-dashboard' : 'register')}
              rightIcon={<ArrowRight size={15} />}
              className="shrink-0"
            >
              {currentUser ? 'Open Instructor Application' : 'Start Learning or Teaching'}
            </Button>
          </div>
        </div>
      </section>

      {/* Final Call to Action */}
      <HomepageFaqAndCta
        onOpenCourses={scrollToCatalog}
        onNavigate={setCurrentPage}
      />
    </div>
  );
};
