import React, { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { ITenant } from '../types';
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
} from 'lucide-react';
import { Button, AuroraBackground, ScrollReveal, StaggerReveal, StaggerItem } from '../components/ui';
import { CourseCatalog } from '../components/catalog/CourseCatalog';
import { cn } from '../lib/utils';

export const LandingPage: React.FC = () => {
  const { openCourse, setCurrentPage, openVerification, t, activeTenant, refreshTenantPortal, currentUser } = useApp();
  const shouldReduceMotion = useReducedMotion();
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
      {/* Full-Width Animated Hero Banner */}
      <section
        aria-label="Unified Learning Infrastructure Hero Banner"
        className={cn(
          'relative w-full overflow-hidden min-h-[320px] sm:min-h-[400px] lg:h-[490px] flex items-center border-b border-slate-800/40',
          heroImageError ? 'bg-mesh-dark' : 'bg-[#061826]'
        )}
        style={
          !heroImageError
            ? {
                backgroundImage: "url('/assets/hero-banner.jpg')",
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : undefined
        }
      >
        <img
          src="/assets/hero-banner.jpg"
          alt="Educator holding illuminated graduation cap over digital learning workspace"
          onError={() => setHeroImageError(true)}
          className="sr-only"
        />

        {/* Protective mobile veil + directional desktop contrast scrim keeping center-right glow crisp */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-slate-950/60 sm:bg-slate-950/45 lg:bg-transparent pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/75 via-45% to-slate-950/20 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-slate-950/30 pointer-events-none"
        />

        <div className="relative z-10 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-11 lg:py-12">
          <div className="max-w-xl">
            {activeTenant && (
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.35, ease: heroEase }}
                className="mb-3 inline-flex items-center gap-2.5 rounded-xl bg-slate-900/75 backdrop-blur-md border border-white/20 px-3.5 py-1.5 shadow-sm"
                style={{ borderLeftWidth: 3, borderLeftColor: activeTenant.branding?.primaryColor || '#38BDF8' }}
              >
                <Building2 size={14} className="text-sky-300 shrink-0" />
                <span className="text-xs font-extrabold text-white">{activeTenant.name}</span>
                {(activeTenant.branding?.welcomeMessage || activeTenant.branding?.portalTagline) && (
                  <span className="text-xs text-slate-300 border-l border-white/20 pl-2.5 truncate max-w-[260px]">
                    {activeTenant.branding?.welcomeMessage || activeTenant.branding?.portalTagline}
                  </span>
                )}
              </motion.div>
            )}

            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.45, ease: heroEase }}
              className="mb-3.5"
            >
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/70 backdrop-blur-md border border-sky-300/30 text-sky-100 text-[10px] sm:text-xs font-bold uppercase tracking-[0.11em]">
                <ShieldCheck size={13} className="text-sky-300 shrink-0" />
                <span>Accredited Multi-Tenant Academic Platform</span>
              </span>
            </motion.div>

            <motion.h1
              initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.55, delay: shouldReduceMotion ? 0 : 0.08, ease: heroEase }}
              className="text-[1.75rem] sm:text-4xl md:text-[2.75rem] lg:text-[3.1rem] font-extrabold text-white leading-[1.1] tracking-[-0.025em] drop-shadow-sm"
            >
              Unified Learning Infrastructure for{' '}
              <motion.span
                initial={shouldReduceMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.52, delay: shouldReduceMotion ? 0 : 0.28, ease: heroEase }}
                className="relative inline-block"
              >
                <span className="font-serif italic font-bold bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-200 bg-clip-text text-transparent pr-1">
                  National Scale
                </span>
                <motion.span
                  aria-hidden="true"
                  initial={shouldReduceMotion ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.45, delay: shouldReduceMotion ? 0 : 0.42, ease: heroEase }}
                  className="block h-[2.5px] w-full origin-left rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300/80 mt-0.5"
                />
              </motion.span>
            </motion.h1>

            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.5, delay: shouldReduceMotion ? 0 : 0.36, ease: heroEase }}
              className="mt-3.5 mb-5 sm:mb-6 text-xs sm:text-base text-slate-100/95 max-w-lg leading-relaxed drop-shadow-sm"
            >
              EduSphere connects high schools, TVET institutes, colleges, and national universities in one verified academic workspace with live classrooms and tamper-evident credentials.
            </motion.p>

            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.48, delay: shouldReduceMotion ? 0 : 0.48, ease: heroEase }}
              className="flex flex-wrap items-center gap-3 sm:gap-3.5"
            >
              <button
                type="button"
                onClick={scrollToCatalog}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold text-sm sm:text-base px-6 py-3 shadow-lg shadow-slate-950/40 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                <span>Explore Courses</span>
                <ArrowRight size={16} />
              </button>

              <button
                type="button"
                onClick={handleGetStarted}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-white font-semibold text-sm sm:text-base px-6 py-3 border border-white/30 hover:border-white/55 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                <span>Get Started</span>
              </button>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Course Discovery Search & Trust Pillars Strip */}
      <section className="bg-surface-subtle/60 dark:bg-slate-900/60 border-b border-border py-7 sm:py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1240px] mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex-1 max-w-2xl">
            <form
              onSubmit={handleSearch}
              className="flex flex-col sm:flex-row gap-2.5 p-1.5 rounded-2xl bg-card border border-border shadow-[0_10px_28px_-12px_rgba(15,23,42,0.1)] focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-600/10 transition-all"
            >
              <div className="relative flex-1 flex items-center">
                <Search size={18} className="absolute left-3.5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search by topic, faculty, course code, or syllabus..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setAppliedSearch(e.target.value);
                  }}
                  className="w-full h-11 pl-11 pr-3 bg-transparent text-foreground rounded-xl text-sm sm:text-base outline-none placeholder:text-slate-400"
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
              <span className="text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">Popular:</span>
              {quickTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => handleQuickTopic(topic)}
                  className="px-3 py-1 rounded-full bg-card hover:bg-blue-600 hover:text-white text-foreground border border-border hover:border-blue-600 font-semibold transition-all cursor-pointer shadow-xs"
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-end xl:items-center gap-4 shrink-0">
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs sm:text-sm text-foreground font-semibold">
              <div className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-blue-600 dark:text-sky-400 shrink-0" />
                <span>Strict Data Isolation</span>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-blue-600 dark:text-sky-400 shrink-0" />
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
      </section>

      {/* Institutional Architecture: Audience Segments */}
      <ScrollReveal>
        <section className="bg-surface py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-b border-border">
          <div className="max-w-[1240px] mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-700 dark:text-sky-400 uppercase tracking-[0.1em] mb-2">
                  <Globe2 size={14} />
                  <span>Multi-Tier Learning Sectors</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-[-0.02em]">
                  Tailored Environments for Every Educational Tier
                </h2>
                <p className="text-muted-foreground text-xs sm:text-sm mt-1.5 max-w-2xl">
                  Select an academic sector to filter accredited programs, curricula, and institutional portals.
                </p>
              </div>
              {activeAudience !== 'All' && (
                <div className="self-start sm:self-auto flex items-center gap-3">
                  <button
                    type="button"
                    onClick={scrollToCatalog}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 border border-blue-200 dark:border-blue-500/30 text-xs font-bold text-blue-700 dark:text-sky-300 cursor-pointer transition-colors"
                  >
                    <span>Jump to filtered courses</span>
                    <ArrowRight size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAudience('All')}
                    className="text-xs font-bold text-muted-foreground hover:text-foreground underline underline-offset-4 cursor-pointer"
                  >
                    Show all sectors
                  </button>
                </div>
              )}
            </div>

            <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {audienceCategories.map((cat) => {
                const isActive = activeAudience === cat.id;
                return (
                  <StaggerItem key={cat.id} className="h-full">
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
                        'relative overflow-hidden h-full bg-card rounded-2xl p-5 border ring-1 flex flex-col justify-between cursor-pointer card-hover-lift outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                        isActive
                          ? 'border-blue-600 ring-blue-600/20 shadow-elevated bg-blue-50/20 dark:bg-blue-500/10'
                          : 'border-border ring-slate-900/[0.03] dark:ring-white/[0.04] shadow-xs hover:border-blue-300/80 dark:hover:border-sky-500/40'
                      )}
                    >
                      <div className={cn('absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r opacity-85', cat.accent)} />
                      <div>
                        <div
                          className={cn(
                            'w-10 h-10 rounded-xl border flex items-center justify-center mb-4 transition-colors',
                            isActive ? 'bg-blue-600 text-white border-blue-600 shadow-xs' : cat.iconBg
                          )}
                        >
                          {cat.icon}
                        </div>
                        <div className="font-bold text-sm sm:text-base text-foreground tracking-tight mb-1.5">
                          {cat.label}
                        </div>
                        <div className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                          {cat.subtext}
                        </div>
                      </div>

                      <div
                        className={cn(
                          'mt-5 pt-3.5 border-t border-border flex items-center justify-between text-xs font-semibold',
                          isActive ? 'text-blue-700 dark:text-sky-400 font-bold' : 'text-muted-foreground'
                        )}
                      >
                        <span>{isActive ? 'Filtered View Active' : 'Filter by this tier'}</span>
                        <ChevronRight size={15} className={cn('transition-transform', isActive && 'translate-x-0.5')} />
                      </div>
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerReveal>

            {/* Why Choose Us / Platform Assurance Strip */}
            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  title: 'Multi-Tenant Campus Isolation',
                  detail: 'Dedicated institution branding, custom subdomains, signatory seals, and scoped role governance.',
                  icon: <Building2 size={18} className="text-blue-600 dark:text-sky-400" />,
                },
                {
                  title: 'Proctored Assessment Integrity',
                  detail: 'Anti-cheating telemetry, timed exams, manual essay rubrics, and mandatory chapter progression gates.',
                  icon: <ShieldCheck size={18} className="text-indigo-600 dark:text-indigo-400" />,
                },
                {
                  title: 'Public SHA-256 Credential Ledger',
                  detail: 'Instant PDF diploma downloads and QR-verified certificates trusted by universities and employers.',
                  icon: <Award size={18} className="text-teal-600 dark:text-teal-400" />,
                },
              ].map((pillar) => (
                <div
                  key={pillar.title}
                  className="rounded-2xl bg-surface-subtle/80 dark:bg-slate-900/70 border border-border px-5 py-4 flex items-start gap-3.5"
                >
                  <div className="w-9 h-9 rounded-xl bg-card border border-border flex items-center justify-center shrink-0 shadow-xs">
                    {pillar.icon}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground">{pillar.title}</div>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed m-0">{pillar.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* Popular & Accredited Courses Catalog */}
      <CourseCatalog
        externalSearch={appliedSearch}
        audienceFilter={activeAudience}
        onClearAudienceFilter={() => {
          setActiveAudience('All');
          setSearchTerm('');
          setAppliedSearch('');
        }}
        onSelectCourse={openCourse}
      />

      {/* How Institutional Learning Works: 4-Step Architectural Pipeline */}
      <ScrollReveal>
        <section className="relative bg-surface-subtle/80 dark:bg-slate-900/50 border-y border-border py-14 sm:py-20 px-4 sm:px-6 lg:px-8 overflow-hidden aurora-mesh-surface">
          <div className="max-w-[1240px] mx-auto relative z-10">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-card border border-border text-foreground text-xs font-bold uppercase tracking-[0.1em] mb-3 shadow-xs">
                <Sparkles size={13} className="text-blue-700 dark:text-sky-400" />
                Platform Architecture
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-foreground tracking-[-0.025em]">
                From Campus Onboarding to Verified Graduation
              </h2>
              <p className="text-muted-foreground text-sm sm:text-base mt-2.5 leading-relaxed">
                Every institution maintains autonomous admissions, faculty review queues, live classrooms, and tamper-evident academic credentials.
              </p>
            </div>

            <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
              <div aria-hidden="true" className="hidden lg:block absolute top-11 left-16 right-16 h-px bg-border pointer-events-none" />
              {architectureSteps.map((item, idx) => {
                const isSelected = activeArchIndex === idx;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setActiveArchIndex(idx)}
                    onMouseEnter={() => setActiveArchIndex(idx)}
                    aria-pressed={isSelected}
                    className={cn(
                      'relative text-left bg-card rounded-2xl border p-6 card-hover-lift group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                      isSelected
                        ? 'border-blue-500/80 ring-2 ring-blue-600/15 shadow-soft'
                        : 'border-border ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] hover:border-slate-300 dark:hover:border-slate-700 shadow-xs'
                    )}
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className={cn('w-10 h-10 rounded-xl border flex items-center justify-center', item.color)}>
                        {item.icon}
                      </div>
                      <span className={cn(
                        'font-serif italic text-2xl font-bold transition-colors select-none tabular-nums',
                        isSelected ? 'text-blue-600 dark:text-sky-400' : 'text-slate-300 dark:text-slate-600 group-hover:text-blue-600/60'
                      )}>
                        {item.step}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-blue-700 dark:text-sky-400 uppercase tracking-[0.08em] mb-1">
                      Step {item.step}
                    </div>
                    <h3 className="text-base font-bold text-foreground tracking-tight mb-2">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {architectureSteps[activeArchIndex] && (
              <div className="mt-6 rounded-2xl bg-card/95 backdrop-blur-md border border-border p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-blue-700 dark:text-sky-400">
                    Stage {architectureSteps[activeArchIndex].step} • {architectureSteps[activeArchIndex].title}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {architectureSteps[activeArchIndex].highlights.map((highlight) => (
                      <span
                        key={highlight}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-subtle border border-border text-xs font-semibold text-foreground"
                      >
                        <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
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

      {/* Partner Institutions Showcase (Data-driven from api.getTenants) */}
      <ScrollReveal>
        <section className="bg-background py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-b border-border">
          <div className="max-w-[1240px] mx-auto">
            <div className="flex justify-between items-end mb-8 flex-wrap gap-4">
              <div>
                <div className="text-xs font-bold text-blue-700 dark:text-sky-400 uppercase tracking-wider mb-1.5 flex items-center gap-2 flex-wrap">
                  <span>Accredited Institutional Partners</span>
                  {tenants.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold normal-case tracking-normal">
                      {tenants.filter(t => t.status === 'VERIFIED').length || tenants.length} Active Portals
                    </span>
                  )}
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
                  Higher Education & Certified Academies
                </h2>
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
              <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {tenants.slice(0, 4).map((tenant) => (
                  <StaggerItem key={tenant.id} className="h-full">
                    <div
                      className="h-full bg-card rounded-2xl border border-border p-5 flex flex-col justify-between shadow-soft card-hover-lift hover:border-blue-300/80 dark:hover:border-sky-500/40"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-3.5">
                          {tenant.branding?.logoUrl ? (
                            <img
                              src={tenant.branding.logoUrl}
                              alt={`${tenant.name} logo`}
                              className="w-10 h-10 rounded-xl object-contain bg-white border border-border p-0.5 shadow-xs"
                            />
                          ) : (
                            <div
                              className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-extrabold text-sm shadow-xs"
                              style={{
                                background: tenant.branding?.primaryColor
                                  ? `linear-gradient(135deg, ${tenant.branding.primaryColor}, ${tenant.branding.secondaryColor || '#0F172A'})`
                                  : 'linear-gradient(135deg, #0F172A, #1E3A8A)',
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
                                : 'bg-muted text-muted-foreground border-border'
                            )}
                          >
                            {tenant.status === 'VERIFIED' ? 'Ministry Accredited' : tenant.status}
                          </span>
                        </div>

                        <h3 className="text-sm sm:text-base font-extrabold text-foreground mb-1 line-clamp-1">
                          {tenant.name}
                        </h3>
                        <div className="text-xs text-muted-foreground font-medium mb-3.5">
                          {tenant.type || 'Higher Education Institution'}
                        </div>

                        <div className="text-xs text-muted-foreground flex flex-col gap-1.5 bg-surface-subtle rounded-xl p-3 border border-border">
                          <div className="truncate">
                            <strong className="text-foreground">Domain:</strong>{' '}
                            {tenant.domains?.[0] || `${tenant.slug}.edusphere.io`}
                          </div>
                          <div className="truncate">
                            <strong className="text-foreground">Contact:</strong> {tenant.contactEmail}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-medium">Dedicated Tenant</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof refreshTenantPortal === 'function') {
                              void refreshTenantPortal(tenant.slug || tenant.id);
                            }
                            scrollToCatalog();
                          }}
                          className="text-blue-700 dark:text-sky-400 hover:text-blue-800 dark:hover:text-sky-300 font-bold bg-transparent border-0 p-0 cursor-pointer"
                        >
                          Open Portal →
                        </button>
                      </div>
                    </div>
                  </StaggerItem>
                ))}
              </StaggerReveal>
            ) : (
              <div className="bg-card rounded-2xl border border-border p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-soft">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-400 border border-blue-200/70 dark:border-blue-500/30 flex items-center justify-center shrink-0">
                    <Building2 size={22} />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-foreground">
                      Institutional Onboarding Open for Accredited Campuses
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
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

      {/* Bottom Atmospheric Call-to-Action Banner */}
      <AuroraBackground variant="auth" showGrid className="py-14 sm:py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1240px] mx-auto flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-sky-300 text-xs font-bold uppercase tracking-wider mb-3">
              <Award size={14} />
              <span>Verifiable Academic Credentials</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Launch Accredited Learning or Verify Earned Credentials Instantly
            </h2>
            <p className="text-slate-300 text-sm sm:text-base mt-2 leading-relaxed">
              Employers, registrars, and admissions boards can authenticate SHA-256 certificates publicly without requiring an account.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              variant="primary"
              size="lg"
              onClick={() => openVerification('')}
              leftIcon={<ShieldCheck size={16} />}
            >
              Verify a Certificate
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => setCurrentPage('register')}
              rightIcon={<ArrowRight size={16} />}
              className="bg-white/10 hover:bg-white/20 active:bg-white/25 text-white border-white/25 hover:border-white/40"
            >
              Create Free Account
            </Button>
          </div>
        </div>
      </AuroraBackground>
    </div>
  );
};
