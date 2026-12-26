import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { useApp } from '../context/AppContext';
import { useSafeReducedMotion } from '../lib/motion';
import { api } from '../api';
import { ITenant } from '../types';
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
  Building2,
  ExternalLink,
  ChevronRight,
  Layers,
  Award,
  Sparkles,
  Globe2,
  BookOpen,
  Users,
  BarChart3,
  FileSpreadsheet,
  PlayCircle,
  QrCode,
  Compass,
} from 'lucide-react';
import { Button, ScrollReveal, TextReveal, StaggerReveal, StaggerItem, FloatSlot } from '../components/ui';
import { CourseCatalog } from '../components/catalog/CourseCatalog';
import {
  AnimatedCounter,
  PlatformDashboardShowcase,
  LearningJourneySection,
  HomepageFaqAndCta,
} from '../components/home/HomepageShowcaseAndFaq';
import { cn } from '../lib/utils';

export const LandingPage: React.FC = () => {
  const { openCourse, setCurrentPage, openVerification, t, activeTenant, refreshTenantPortal, currentUser } = useApp();
  const shouldReduceMotion = useSafeReducedMotion();
  const [tenants, setTenants] = useState<ITenant[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [activeAudience, setActiveAudience] = useState<string>('All');
  const [activeArchIndex, setActiveArchIndex] = useState<number>(0);
  const [heroImageError, setHeroImageError] = useState(false);

  const heroEase = [0.22, 1, 0.36, 1] as const;

  useEffect(() => {
    api.getTenants()
      .then((res) => setTenants(res.tenants || []))
      .catch(() => setTenants([]));
  }, []);

  // Share cached catalog query with CourseCatalog for authentic homepage statistics
  const { data: catalogCourses = [], isLoading: statsLoading } = useQuery({
    queryKey: ['courses-catalog', { category: 'All' }],
    queryFn: async () => {
      const response = await api.getCourses({});
      return (response.courses || []).filter((course) => !isDisallowedPrimaryCourse(course));
    },
    staleTime: 60_000,
  });

  const liveMetrics = useMemo(() => {
    const courseCount = catalogCourses.length;
    const totalEnrolled = catalogCourses.reduce((sum, c) => sum + (Number(c.enrolledCount) || 0), 0);
    const instructorCount = new Set(
      catalogCourses.map((c) => c.instructorName?.trim()).filter(Boolean)
    ).size;
    const tenantCount = tenants.length;

    return { courseCount, totalEnrolled, instructorCount, tenantCount };
  }, [catalogCourses, tenants]);

  const scrollToCatalog = () => {
    document.getElementById('course-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleGetStarted = () => {
    if (!currentUser) {
      setCurrentPage('register');
      return;
    }
    switch (currentUser.activeRole) {
      case 'PLATFORM_ADMIN':
        setCurrentPage('admin-dashboard');
        break;
      case 'INSTITUTION_ADMIN':
        setCurrentPage('institution-admin');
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
      subtext: 'Grades 9-12 standardized curriculum, live virtual classrooms, and accredited assessments',
      accent: 'from-blue-600 to-sky-500',
      iconBg: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 border-blue-200/70 dark:border-blue-500/30',
      icon: <School size={20} />,
    },
    {
      id: 'universities',
      label: 'Universities & Colleges',
      subtext: 'Accredited undergraduate and graduate degree coursework with strict multi-tenant isolation',
      accent: 'from-indigo-600 to-violet-600',
      iconBg: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-500/30',
      icon: <GraduationCap size={20} />,
    },
    {
      id: 'training',
      label: 'TVET & Technical Institutes',
      subtext: 'Vocational certifications, hands-on lab modules, and industry career pathways',
      accent: 'from-emerald-600 to-teal-500',
      iconBg: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/30',
      icon: <Briefcase size={20} />,
    },
    {
      id: 'independent',
      label: 'Independent Scholars',
      subtext: 'Self-paced professional courses, open syllabus access, and verified credentials',
      accent: 'from-amber-500 to-orange-500',
      iconBg: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/30',
      icon: <UserCheck size={20} />,
    },
  ];

  const architectureSteps = [
    {
      step: '01',
      title: 'Accreditation & Isolation',
      description:
        'Schools and universities upload official licenses for Platform Admin verification. Once approved, dedicated tenant barriers guarantee autonomous record management.',
      highlights: ['Document Dossier Review', 'Custom Branded Portals', 'Role & Tenant Scoping'],
      ctaLabel: 'Onboard Your Institution',
      onAction: () => setCurrentPage('institution-register'),
      icon: <Building2 size={20} />,
      color: 'text-blue-600 dark:text-sky-300 bg-blue-50 dark:bg-blue-500/15 border-blue-200/80 dark:border-blue-500/30',
    },
    {
      step: '02',
      title: 'Curriculum Authoring',
      description:
        'Instructors publish modular syllabi with video lectures, reading materials, SCORM documents, and graded anti-cheating assessments with custom pass benchmarks.',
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
        'Integrated low-latency virtual stages enable synchronized lectures, live screen sharing, chat discourse, and automatic participant attendance logs.',
      highlights: ['Real-Time Q&A & Discourse', 'Host Moderation Controls', 'Attendance Recording'],
      ctaLabel: 'Browse Live-Ready Courses',
      onAction: scrollToCatalog,
      icon: <Video size={20} />,
      color: 'text-emerald-600 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/80 dark:border-emerald-500/30',
    },
    {
      step: '04',
      title: 'Cryptographic Certificates',
      description:
        'Upon syllabus completion, scholars receive verifiable certificates stamped with SHA-256 hashes, instantly verifiable by employers without login requirements.',
      highlights: ['Instant PDF Diploma Export', 'Embedded Verification QR', 'Public Audit Ledger'],
      ctaLabel: 'Verify a Certificate',
      onAction: () => openVerification(''),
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
              {activeTenant && (
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.9, ease: heroEase }}
                  className="mb-4 inline-flex items-center gap-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 px-3.5 py-1.5 shadow-sm"
                  style={{ borderLeftWidth: 3, borderLeftColor: activeTenant.branding?.primaryColor || '#38BDF8' }}
                >
                  <Building2 size={14} className="text-sky-300 shrink-0" />
                  <span className="text-xs font-extrabold text-white">{activeTenant.name}</span>
                  {(activeTenant.branding?.welcomeMessage || activeTenant.branding?.portalTagline) && (
                    <span className="text-xs text-sky-100/85 border-l border-white/20 pl-2.5 truncate max-w-[260px]">
                      {activeTenant.branding?.welcomeMessage || activeTenant.branding?.portalTagline}
                    </span>
                  )}
                </motion.div>
              )}

              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.95, delay: shouldReduceMotion ? 0 : 0.06, ease: heroEase }}
                className="mb-4"
              >
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-sky-300/30 text-sky-100 text-[11px] sm:text-xs font-bold uppercase tracking-[0.12em]">
                  <ShieldCheck size={14} className="text-sky-300 shrink-0" />
                  <span>Accredited Multi-Tenant Academic Platform</span>
                </span>
              </motion.div>

              <motion.h1
                initial={shouldReduceMotion ? false : { opacity: 0, y: 22 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 1.15, delay: shouldReduceMotion ? 0 : 0.16, ease: heroEase }}
                className="text-3xl sm:text-4xl md:text-5xl lg:text-[3.35rem] font-extrabold text-white leading-[1.09] tracking-[-0.025em] drop-shadow-sm"
              >
                Unified Learning Infrastructure for{' '}
                <motion.span
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 1.05, delay: shouldReduceMotion ? 0 : 0.38, ease: heroEase }}
                  className="relative inline-block"
                >
                  <span className="font-serif italic font-bold bg-gradient-to-r from-sky-200 via-cyan-200 to-amber-200 bg-clip-text text-transparent pr-1">
                    National Scale
                  </span>
                  <motion.span
                    aria-hidden="true"
                    initial={shouldReduceMotion ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.95, delay: shouldReduceMotion ? 0 : 0.58, ease: heroEase }}
                    className="block h-[3px] w-full origin-left rounded-full bg-gradient-to-r from-sky-300 via-cyan-300 to-amber-300/80 mt-1"
                  />
                </motion.span>
              </motion.h1>

              <motion.p
                initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 1.05, delay: shouldReduceMotion ? 0 : 0.42, ease: heroEase }}
                className="mt-4 mb-6 sm:mb-8 text-sm sm:text-base md:text-[17px] text-sky-50/90 max-w-xl leading-relaxed"
              >
                EduSphere connects high schools, TVET institutes, colleges, and national universities in one verified academic workspace with live classrooms, proctored assessments, and tamper-evident credentials.
              </motion.p>

              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 1.0, delay: shouldReduceMotion ? 0 : 0.58, ease: heroEase }}
                className="flex flex-wrap items-center gap-3.5"
              >
                <button
                  type="button"
                  onClick={scrollToCatalog}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#167D9A] to-sky-500 hover:from-sky-500 hover:to-cyan-400 text-white font-bold text-sm sm:text-base px-6 py-3.5 shadow-xl shadow-[#07152E]/50 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 cursor-pointer border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#07152E]"
                >
                  <span>Explore Courses</span>
                  <ArrowRight size={16} />
                </button>

                <button
                  type="button"
                  onClick={handleGetStarted}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-white font-semibold text-sm sm:text-base px-6 py-3.5 border border-white/30 hover:border-white/55 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#07152E]"
                >
                  <span>Get Started</span>
                </button>
              </motion.div>

              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 1.0, delay: shouldReduceMotion ? 0 : 0.72, ease: heroEase }}
                className="mt-7 pt-5 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs sm:text-sm text-sky-100/90 font-medium"
              >
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-cyan-300 shrink-0" />
                  Isolated Campus Portals
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-cyan-300 shrink-0" />
                  Proctored Exams & Grading
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-cyan-300 shrink-0" />
                  QR-Verified Diplomas
                </span>
              </motion.div>
            </div>

            {/* Right Column: Executive Academic Infrastructure Visual Showcase */}
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 1.2, delay: shouldReduceMotion ? 0 : 0.28, ease: heroEase }}
              className="lg:col-span-5"
            >
              <FloatSlot duration="6.0s" delay="0.2s">
                <div className="rounded-3xl bg-[#07152E]/65 backdrop-blur-xl border border-white/15 p-4 sm:p-5 shadow-2xl shadow-[#07152E]/60">
                <div className="flex items-center justify-between gap-3 pb-3.5 mb-3.5 border-b border-white/10">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shrink-0 animate-pulse" />
                    <span className="text-xs font-bold text-white truncate">
                      {activeTenant?.domains?.[0] || 'national.edusphere.edu'}
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#167D9A]/35 border border-cyan-300/30 text-[10px] font-bold uppercase tracking-wider text-cyan-100 shrink-0">
                    Live Campus
                  </span>
                </div>

                {/* Visual Academic Frame */}
                <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#102B50]/80 aspect-[16/10] flex items-end">
                  {!heroImageError ? (
                    <img
                      src="/assets/hero-banner.jpg"
                      alt="Educator holding illuminated graduation cap over digital learning workspace"
                      onError={() => setHeroImageError(true)}
                      className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#102B50] to-[#167D9A]/60">
                      <GraduationCap size={56} className="text-cyan-200/80" />
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#07152E]/95 via-[#07152E]/35 to-transparent"
                  />
                  <div className="relative z-10 w-full p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                        Institutional Academic Suite
                      </div>
                      <div className="text-sm sm:text-base font-bold text-white mt-0.5">
                        Courses, Live Classrooms & Credentials
                      </div>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center text-cyan-200 shrink-0">
                      <GraduationCap size={20} />
                    </div>
                  </div>
                </div>

                {/* Real Architectural Capability Tiles */}
                <div className="grid grid-cols-3 gap-2.5 mt-3.5">
                  <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3">
                    <Building2 size={15} className="text-sky-300 mb-1.5" />
                    <div className="text-[11px] font-bold text-white">Multi-Tenant</div>
                    <div className="text-[10px] text-sky-100/75 mt-0.5 leading-snug">
                      {tenants.length > 0 ? `${tenants.filter(t => t.status === 'VERIFIED').length || tenants.length} Accredited Campuses` : 'Scoped Campuses'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3">
                    <Video size={15} className="text-cyan-300 mb-1.5" />
                    <div className="text-[11px] font-bold text-white">HD Live Rooms</div>
                    <div className="text-[10px] text-sky-100/75 mt-0.5 leading-snug">
                      Interactive Cohorts
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3">
                    <Award size={15} className="text-amber-300 mb-1.5" />
                    <div className="text-[11px] font-bold text-white">Verified QR</div>
                    <div className="text-[10px] text-sky-100/75 mt-0.5 leading-snug">
                      Branded Diplomas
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
        <div className="max-w-[1240px] mx-auto relative z-10 space-y-10">
          {/* Statistics Header + Live 4-Metric Row */}
          <ScrollReveal duration={0.95}>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#174A75] dark:text-sky-400 uppercase tracking-[0.1em] mb-1.5">
                  <BarChart3 size={14} className="text-[#167D9A] dark:text-sky-400" />
                  <span>Live Platform Footprint</span>
                </div>
                <TextReveal
                  as="h2"
                  delay={0.08}
                  duration={1.0}
                  className="text-xl sm:text-2xl font-extrabold text-[#102B50] dark:text-white tracking-tight"
                >
                  Verified Academic Activity Across EduSphere
                </TextReveal>
              </div>
              <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-400 m-0 max-w-md">
                Metrics reflect real published curricula, enrollments, faculty authors, and active institutional portals.
              </p>
            </div>

            <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5" staggerDelay={0.14}>
              {[
                {
                  label: 'Active Student Seats',
                  numericValue: liveMetrics.totalEnrolled,
                  fallbackText: statsLoading ? 'Loading…' : 'Open Enrollment',
                  subtext: 'Course cohort seats recorded',
                  icon: <Users size={20} className="text-[#167D9A] dark:text-sky-400" />,
                },
                {
                  label: 'Published Courses',
                  numericValue: liveMetrics.courseCount,
                  fallbackText: statsLoading ? 'Loading…' : 'Multi-Tier Catalog',
                  subtext: 'Accredited & open syllabi',
                  icon: <BookOpen size={20} className="text-[#174A75] dark:text-sky-300" />,
                },
                {
                  label: 'Course Instructors',
                  numericValue: liveMetrics.instructorCount,
                  fallbackText: statsLoading ? 'Loading…' : 'Academic Faculty',
                  subtext: 'Authors publishing modules',
                  icon: <GraduationCap size={20} className="text-[#167D9A] dark:text-cyan-300" />,
                },
                {
                  label: 'Partner Institutions',
                  numericValue: liveMetrics.tenantCount,
                  fallbackText: 'Multi-Tenant Ready',
                  subtext: 'Scoped campus portals',
                  icon: <Building2 size={20} className="text-[#174A75] dark:text-sky-300" />,
                },
              ].map((stat, idx) => (
                <StaggerItem key={stat.label} index={idx}>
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
                </StaggerItem>
              ))}
            </StaggerReveal>
          </ScrollReveal>

          {/* Integrated Discovery Search & Campus Registration Strip */}
          <div className="pt-8 border-t border-[#DCE8F8] dark:border-border flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex-1 max-w-2xl">
              <form
                onSubmit={handleSearch}
                className="flex flex-col sm:flex-row gap-2.5 p-1.5 rounded-2xl bg-[#F5F9FF] dark:bg-card border border-[#DCE8F8] dark:border-border shadow-[0_8px_24px_-12px_rgba(16,43,80,0.1)] focus-within:border-[#167D9A] focus-within:ring-4 focus-within:ring-cyan-500/10 transition-all"
              >
                <div className="relative flex-1 flex items-center">
                  <Search size={18} className="absolute left-3.5 text-[#475569] pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search by topic, faculty, course code, or syllabus..."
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
                  Popular:
                </span>
                {quickTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => handleQuickTopic(topic)}
                    className="px-3 py-1 rounded-full bg-white dark:bg-card hover:bg-[#174A75] hover:text-white text-[#102B50] dark:text-foreground border border-[#DCE8F8] dark:border-border hover:border-[#174A75] font-semibold transition-all cursor-pointer shadow-xs"
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-end xl:items-center gap-4 shrink-0">
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs sm:text-sm text-[#102B50] dark:text-foreground font-semibold">
                <div className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-[#167D9A] dark:text-sky-400 shrink-0" />
                  <span>Strict Data Isolation</span>
                </div>
                <div className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-[#167D9A] dark:text-sky-400 shrink-0" />
                  <span>Live Classrooms</span>
                </div>
                <div className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>SHA-256 Verified</span>
                </div>
              </div>
              <Button
                onClick={() => setCurrentPage('institution-register')}
                variant="secondary"
                size="md"
                leftIcon={<Building2 size={15} />}
                className="shrink-0"
              >
                Register Institution
              </Button>
            </div>
          </div>
        </div>
      </section>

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
        <ScrollReveal duration={0.95}>
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 mb-6 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#174A75] dark:text-sky-400 uppercase tracking-[0.1em] mb-2">
                  <Compass size={14} className="text-[#167D9A]" />
                  <span>Multi-Tier Learning Sectors</span>
                </div>
                <TextReveal
                  as="h2"
                  delay={0.08}
                  duration={1.0}
                  className="text-2xl sm:text-3xl font-extrabold text-[#102B50] dark:text-white tracking-[-0.02em]"
                >
                  Tailored Environments for Every Educational Tier
                </TextReveal>
                <TextReveal
                  as="p"
                  delay={0.22}
                  duration={0.95}
                  className="text-[#475569] dark:text-slate-300 text-xs sm:text-sm mt-1.5 max-w-2xl"
                >
                  Select an academic sector to filter featured programs, curricula, and institutional portals below.
                </TextReveal>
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
                        'relative overflow-hidden h-full bg-white dark:bg-card rounded-2xl p-5 border flex flex-col justify-between cursor-pointer card-hover-lift outline-none focus-visible:ring-2 focus-visible:ring-orange-500',
                        isActive
                          ? 'border-orange-500 ring-2 ring-orange-500/20 shadow-[0_12px_28px_-12px_rgba(234,88,12,0.28)]'
                          : 'border-[#DCE8F8] dark:border-border shadow-[0_6px_22px_-12px_rgba(16,43,80,0.08)] hover:border-orange-500/70 dark:hover:border-orange-400/70'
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
                          isActive ? 'text-orange-600 dark:text-orange-300 font-bold' : 'text-[#475569] dark:text-slate-400'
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
        </ScrollReveal>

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
      <ScrollReveal duration={0.95}>
        <section className="relative bg-white dark:bg-background border-b border-[#DCE8F8] dark:border-border py-16 sm:py-20 px-4 sm:px-6 lg:px-8 overflow-hidden">
          <div className="max-w-[1240px] mx-auto relative z-10">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0F7FF] dark:bg-slate-800 border border-[#DCE8F8] dark:border-border text-[#174A75] dark:text-sky-300 text-xs font-bold uppercase tracking-[0.1em] mb-3 shadow-xs">
                <Sparkles size={13} className="text-[#167D9A] dark:text-sky-400" />
                How EduSphere Works
              </div>
              <TextReveal
                as="h2"
                delay={0.08}
                duration={1.0}
                className="text-2xl sm:text-4xl font-extrabold text-[#102B50] dark:text-white tracking-[-0.025em]"
              >
                From Campus Onboarding to Verified Graduation
              </TextReveal>
              <TextReveal
                as="p"
                delay={0.22}
                duration={0.95}
                className="text-[#475569] dark:text-slate-300 text-sm sm:text-base mt-2.5 leading-relaxed"
              >
                Four connected stages unify institutional portals, modular learning, proctored assessments, and verifiable graduation credentials.
              </TextReveal>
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
      </ScrollReveal>

      {/* SECTION 4: Platform Features (#F5F9FF soft blue-gray canvas with pure white cards) */}
      <ScrollReveal duration={0.95}>
        <section className="relative bg-[#F5F9FF] dark:bg-slate-900/50 py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 left-10 w-80 h-80 rounded-full bg-sky-200/35 dark:bg-sky-500/10 blur-3xl"
          />
          <div className="max-w-[1240px] mx-auto relative z-10">
            <div className="text-center max-w-3xl mx-auto mb-12">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-blue-500/15 border border-[#DCE8F8] dark:border-blue-500/30 text-[#174A75] dark:text-sky-300 text-xs font-bold uppercase tracking-[0.1em] mb-3 shadow-xs">
                <Layers size={14} className="text-[#167D9A] dark:text-sky-400" />
                <span>Core Capabilities</span>
              </div>
              <TextReveal
                as="h2"
                delay={0.08}
                duration={1.0}
                className="text-2xl sm:text-4xl font-extrabold text-[#102B50] dark:text-white tracking-[-0.025em]"
              >
                Comprehensive Infrastructure for Modern Institutions
              </TextReveal>
              <TextReveal
                as="p"
                delay={0.22}
                duration={0.95}
                className="text-[#475569] dark:text-slate-300 text-sm sm:text-base mt-2.5 leading-relaxed"
              >
                Every module on EduSphere is engineered around verified workflows—without placeholder tools or fragmented external portals.
              </TextReveal>
            </div>

            <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5" staggerDelay={0.12}>
              {[
                {
                  title: 'Online Learning & HD Video',
                  description:
                    'Adaptive HLS video streaming, study briefs, downloadable course resources, and integrated AI Tutor Q&A inside the Lesson Player.',
                  icon: <PlayCircle size={20} className="text-[#167D9A] dark:text-sky-400" />,
                },
                {
                  title: 'Course & Module Studio',
                  description:
                    'Guided 4-step Teacher Course Studio for organizing modular syllabi, learning outcomes, pricing, and prerequisite sequences.',
                  icon: <BookOpen size={20} className="text-[#174A75] dark:text-sky-300" />,
                },
                {
                  title: 'Assessments & Examinations',
                  description:
                    'Timed final exams and mandatory chapter quizzes with MCQ, True/False, and Essay formats plus proctoring telemetry.',
                  icon: <ShieldCheck size={20} className="text-[#167D9A] dark:text-emerald-400" />,
                },
                {
                  title: 'Student Progress Tracking',
                  description:
                    'Automatic lesson completion checkpoints, module unlock indicators, and portfolio progress bars across enrolled courses.',
                  icon: <BarChart3 size={20} className="text-[#174A75] dark:text-sky-300" />,
                },
                {
                  title: 'Certificates & Verification',
                  description:
                    'Institution-branded A4 landscape PDF diplomas, embedded stamp seals, QR verification, and public SHA-256 lookup.',
                  icon: <QrCode size={20} className="text-[#167D9A] dark:text-cyan-300" />,
                },
                {
                  title: 'Instructor Tools & Import',
                  description:
                    'Excel (.xlsx), CSV, and JSON exam question bank import, AI quiz drafting, and manual submission grading drawers.',
                  icon: <FileSpreadsheet size={20} className="text-[#174A75] dark:text-sky-300" />,
                },
                {
                  title: 'Institution Administration',
                  description:
                    'Dedicated tenant branding customization, custom domain mapping, admissions queues, and Principal Console oversight.',
                  icon: <Building2 size={20} className="text-[#167D9A] dark:text-sky-400" />,
                },
                {
                  title: 'Live Virtual Classrooms',
                  description:
                    'Real-time LiveKit interactive video classrooms with participant roles, screen sharing, and session recording support.',
                  icon: <Video size={20} className="text-[#174A75] dark:text-sky-300" />,
                },
              ].map((feature, idx) => (
                <StaggerItem key={feature.title} index={idx} className="h-full">
                  <FloatSlot duration={`${5.1 + (idx % 4) * 0.45}s`} delay={`${(idx % 4) * 0.3}s`} className="h-full">
                  <div className="h-full rounded-2xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border hover:border-orange-500/70 p-5 sm:p-6 shadow-[0_6px_22px_-12px_rgba(16,43,80,0.08)] card-hover-lift flex flex-col justify-between group">
                    <div>
                      <div className="w-11 h-11 rounded-xl bg-[#F0F7FF] dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-700 flex items-center justify-center mb-4">
                        {feature.icon}
                      </div>
                      <h3 className="text-base font-bold text-[#102B50] dark:text-white group-hover:text-orange-600 dark:group-hover:text-orange-300 transition-colors tracking-tight mb-2">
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
      </ScrollReveal>

      {/* SECTION 5: Interactive Platform Dashboard Showcase (#FFFFFF pure white) */}
      <PlatformDashboardShowcase
        onOpenCourses={scrollToCatalog}
        onNavigate={setCurrentPage}
        onOpenVerification={openVerification}
        courseCount={liveMetrics.courseCount}
        tenantCount={liveMetrics.tenantCount}
      />

      {/* SECTION 6: Learning Journey & Benefits (#F0F7FF very light blue) */}
      <LearningJourneySection
        onOpenCourses={scrollToCatalog}
        onRegisterInstitution={() => setCurrentPage('institution-register')}
      />

      {/* SECTION 7: Partner Institutions Showcase (Data-driven from api.getTenants — #FFFFFF pure white) */}
      <ScrollReveal duration={0.95}>
        <section className="bg-white dark:bg-background py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border">
          <div className="max-w-[1240px] mx-auto">
            <div className="flex justify-between items-end mb-8 flex-wrap gap-4">
              <div>
                <div className="text-xs font-bold text-[#174A75] dark:text-sky-400 uppercase tracking-wider mb-1.5 flex items-center gap-2 flex-wrap">
                  <span>Accredited Institutional Partners</span>
                  {tenants.length > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold normal-case tracking-normal">
                      {tenants.filter((tenant) => tenant.status === 'VERIFIED').length || tenants.length} Active Portals
                    </span>
                  )}
                </div>
                <TextReveal
                  as="h2"
                  delay={0.08}
                  duration={1.0}
                  className="text-2xl sm:text-3xl font-extrabold text-[#102B50] dark:text-white tracking-tight"
                >
                  Higher Education &amp; Certified Academies
                </TextReveal>
              </div>
              <Button
                variant="secondary"
                size="md"
                onClick={() => setCurrentPage('institution-register')}
                rightIcon={<ExternalLink size={14} />}
              >
                Onboard Your Institution
              </Button>
            </div>

            {tenants.length > 0 ? (
              <StaggerReveal
                key={`partners-loaded-${tenants.length}`}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
                staggerDelay={0.14}
              >
                {tenants.slice(0, 8).map((tenant, idx) => (
                  <StaggerItem key={tenant.id} index={idx} className="h-full">
                    <FloatSlot duration={`${5.3 + (idx % 4) * 0.5}s`} delay={`${(idx % 4) * 0.3}s`} className="h-full">
                    <div className="h-full bg-white dark:bg-card rounded-2xl border border-[#DCE8F8] dark:border-border p-5 flex flex-col justify-between shadow-[0_6px_22px_-12px_rgba(16,43,80,0.08)] card-hover-lift hover:border-orange-500/70 dark:hover:border-orange-400/70 group">
                      <div>
                        <div className="flex items-center justify-between mb-3.5">
                          {tenant.branding?.logoUrl ? (
                            <img
                              src={tenant.branding.logoUrl}
                              alt={`${tenant.name} logo`}
                              className="w-11 h-11 rounded-xl object-contain bg-white border border-[#DCE8F8] p-1 shadow-xs"
                            />
                          ) : (
                            <div
                              className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-extrabold text-sm shadow-xs"
                              style={{
                                background: tenant.branding?.primaryColor
                                  ? `linear-gradient(135deg, ${tenant.branding.primaryColor}, ${tenant.branding.secondaryColor || '#102B50'})`
                                  : 'linear-gradient(135deg, #102B50, #167D9A)',
                              }}
                            >
                              {tenant.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <span
                            className={cn(
                              'px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
                              tenant.status === 'VERIFIED'
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                                : 'bg-[#F5F9FF] dark:bg-muted text-[#475569] dark:text-muted-foreground border-[#DCE8F8] dark:border-border'
                            )}
                          >
                            {tenant.status === 'VERIFIED' ? 'Accredited' : tenant.status}
                          </span>
                        </div>

                        <h3 className="text-sm sm:text-base font-extrabold text-[#102B50] dark:text-white mb-1 line-clamp-1">
                          {tenant.name}
                        </h3>
                        <div className="text-xs text-[#475569] dark:text-muted-foreground font-medium mb-3.5">
                          {tenant.type || 'Higher Education Institution'}
                        </div>

                        <div className="text-xs text-[#475569] dark:text-muted-foreground flex flex-col gap-1.5 bg-[#F5F9FF] dark:bg-surface-subtle rounded-xl p-3 border border-[#DCE8F8] dark:border-border">
                          <div className="truncate">
                            <strong className="text-[#102B50] dark:text-foreground">Domain:</strong>{' '}
                            {tenant.domains?.[0] || `${tenant.slug}.edusphere.io`}
                          </div>
                          <div className="truncate">
                            <strong className="text-[#102B50] dark:text-foreground">Contact:</strong> {tenant.contactEmail}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-[#DCE8F8]/80 dark:border-border flex items-center justify-between text-xs text-[#475569] dark:text-muted-foreground">
                        <span className="font-medium">Dedicated Tenant</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof refreshTenantPortal === 'function') {
                              void refreshTenantPortal(tenant.slug || tenant.id);
                            }
                            scrollToCatalog();
                          }}
                          className="text-[#174A75] dark:text-sky-400 hover:text-orange-600 dark:hover:text-orange-300 font-bold bg-transparent border-0 p-0 cursor-pointer transition-colors"
                        >
                          Open Portal →
                        </button>
                      </div>
                    </div>
                    </FloatSlot>
                  </StaggerItem>
                ))}
              </StaggerReveal>
            ) : (
              <div className="bg-[#F5F9FF] dark:bg-card rounded-2xl border border-[#DCE8F8] dark:border-border p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-white dark:bg-blue-500/15 text-[#174A75] dark:text-sky-400 border border-[#DCE8F8] dark:border-blue-500/30 flex items-center justify-center shrink-0">
                    <Building2 size={22} />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-[#102B50] dark:text-white">
                      Institutional Onboarding Open for Accredited Campuses
                    </h3>
                    <p className="text-xs sm:text-sm text-[#475569] dark:text-muted-foreground mt-0.5">
                      Universities, polytechnics, and secondary schools can submit accreditation dossiers for isolated tenant provisioning.
                    </p>
                  </div>
                </div>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setCurrentPage('institution-register')}
                  rightIcon={<ArrowRight size={15} />}
                  className="shrink-0"
                >
                  Submit Institution Dossier
                </Button>
              </div>
            )}
          </div>
        </section>
      </ScrollReveal>

      {/* SECTIONS 8, 9 & 10: Public Verification Trust, FAQ Accordion & Light Final CTA */}
      <HomepageFaqAndCta
        onOpenCourses={scrollToCatalog}
        onNavigate={setCurrentPage}
        onOpenVerification={openVerification}
      />
    </div>
  );
};
