import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSafeReducedMotion } from '../../lib/motion';
import {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  Globe2,
  GraduationCap,
  Layers,
  Laptop,
  Lock,
  PlayCircle,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
  ArrowRight,
  Search,
} from 'lucide-react';
import { Button, ScrollReveal, DirectionalReveal, TextReveal, StaggerReveal, StaggerItem, FloatSlot } from '../ui';
import { cn } from '../../lib/utils';

const EASE = [0.22, 1, 0.36, 1] as const;

export interface AnimatedCounterProps {
  value: number;
  suffix?: string;
  durationMs?: number;
}

/**
 * Counts smoothly from 0 to `value` when entering the viewport,
 * respecting prefers-reduced-motion and IntersectionObserver support.
 */
export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  suffix = '',
  durationMs = 1100,
}) => {
  const shouldReduceMotion = useSafeReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(value);
  const hasAnimatedRef = useRef(false);
  const hostRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (shouldReduceMotion || value <= 0 || typeof window === 'undefined' || typeof window.IntersectionObserver === 'undefined') {
      setDisplayValue(value);
      return;
    }

    const el = hostRef.current;
    if (!el) {
      setDisplayValue(value);
      return;
    }

    const runCount = () => {
      if (hasAnimatedRef.current) return;
      hasAnimatedRef.current = true;
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        setDisplayValue(Math.round(value * eased));
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          setDisplayValue(value);
        }
      };

      setDisplayValue(0);
      requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          runCount();
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [value, durationMs, shouldReduceMotion]);

  return (
    <span ref={hostRef} className="tabular-nums">
      {displayValue.toLocaleString()}
      {suffix}
    </span>
  );
};

interface ShowcaseProps {
  onOpenCourses: () => void;
  onNavigate: (page: any) => void;
  onOpenVerification: (code: string) => void;
  courseCount: number;
  tenantCount: number;
}

type RoleView = 'student' | 'instructor' | 'admin';

export const PlatformDashboardShowcase: React.FC<ShowcaseProps> = ({
  onOpenCourses,
  onNavigate,
  onOpenVerification,
  courseCount,
  tenantCount,
}) => {
  const shouldReduceMotion = useSafeReducedMotion();
  const [activeRole, setActiveRole] = useState<RoleView>('student');

  const roles: Array<{
    id: RoleView;
    label: string;
    route: string;
    title: string;
    summary: string;
    ctaLabel: string;
    onCta: () => void;
    highlights: string[];
  }> = [
    {
      id: 'student',
      label: 'Student Experience',
      route: '/dashboard',
      title: 'Structured Learning Workspace & Exam Progression',
      summary:
        'Learners track module completion progress, watch HLS lectures, launch scheduled LiveKit classrooms, take timed exams, and download verified PDF diplomas.',
      ctaLabel: 'Browse Student Courses',
      onCta: onOpenCourses,
      highlights: [
        'Resumable lesson progress tracking per enrollment',
        'Chapter quizzes, practice attempts, and timed final exams',
        'Instant certificate generation with public verification QR',
      ],
    },
    {
      id: 'instructor',
      label: 'Instructor Studio',
      route: '/teacher/studio',
      title: 'Guided Course Authoring, Question Banks & Rubric Grading',
      summary:
        'Faculty build multi-chapter curricula in four structured steps, bulk-import questions from Excel/CSV templates, run AI-assisted quiz drafting, and grade essay submissions.',
      ctaLabel: 'Explore Instructor Workflow',
      onCta: () => onNavigate('register'),
      highlights: [
        '4-step course studio for videos, readings, and prerequisites',
        'Excel (.xlsx), CSV, and JSON exam question bank importer',
        'Submission review drawer with per-question grading & feedback',
      ],
    },
    {
      id: 'admin',
      label: 'Institution & Principal Console',
      route: '/institution-admin',
      title: 'Tenant Governance, Branding & Accreditation Analytics',
      summary:
        'Institution Administrators and Principals customize portal logos, colors, and signatory seals, review faculty exams, manage admissions, and inspect cohort outcomes.',
      ctaLabel: 'Register an Institution',
      onCta: () => onNavigate('institution-register'),
      highlights: [
        'Scoped multi-tenant isolation per university, school, or TVET campus',
        'Official seal, signatory title, and portal tagline customization',
        'Enrollment rosters, exam approval queue, and audit records',
      ],
    },
  ];

  const activeConfig = roles.find((r) => r.id === activeRole) || roles[0];

  return (
    <section className="bg-white dark:bg-background py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border">
      <div className="max-w-[1240px] mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F0F7FF] dark:bg-blue-500/15 border border-[#DCE8F8] dark:border-blue-500/30 text-[#174A75] dark:text-sky-300 text-xs font-bold uppercase tracking-[0.1em] mb-3">
            <Laptop size={14} className="text-[#167D9A] dark:text-sky-400" />
            <span>Platform Workspace Previews</span>
          </div>
          <TextReveal
            as="h2"
            delay={0.08}
            duration={1.0}
            className="text-2xl sm:text-4xl font-extrabold text-[#102B50] dark:text-white tracking-[-0.025em]"
          >
            Purpose-Built Workspaces for Every Academic Role
          </TextReveal>
          <TextReveal
            as="p"
            delay={0.22}
            duration={0.95}
            className="text-[#475569] dark:text-slate-300 text-sm sm:text-base mt-3 leading-relaxed"
          >
            Switch between EduSphere’s Student, Instructor, and Institution Administration portals to inspect how workflows connect seamlessly on one unified architecture.
          </TextReveal>
        </div>

        {/* Role Switcher Pills */}
        <div
          role="tablist"
          aria-label="Platform dashboard views"
          className="flex flex-wrap items-center justify-center gap-2.5 mb-8"
        >
          {roles.map((role) => {
            const isSelected = role.id === activeRole;
            return (
              <button
                key={role.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveRole(role.id)}
                className={cn(
                  'px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all duration-200 cursor-pointer border',
                  isSelected
                    ? 'bg-[#102B50] dark:bg-orange-500 text-white dark:text-white border-[#102B50] dark:border-orange-400 shadow-sm'
                    : 'bg-[#F5F9FF] dark:bg-slate-900 text-[#475569] dark:text-slate-200 border-[#DCE8F8] dark:border-slate-700 hover:bg-orange-50/80 dark:hover:bg-orange-500/15 hover:border-orange-500 dark:hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-300'
                )}
              >
                {role.label}
              </button>
            );
          })}
        </div>

        {/* Browser Frame Preview + Explanation Split */}
        <div className="rounded-3xl bg-[#F5F9FF] dark:bg-slate-900/60 border border-[#DCE8F8] dark:border-border p-4 sm:p-7 lg:p-8 shadow-[0_14px_40px_-18px_rgba(16,43,80,0.12)] overflow-x-clip">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left: Explanatory Workflow Copy */}
            <DirectionalReveal direction="left" duration={1.3} className="lg:col-span-5 space-y-5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-700 text-[11px] font-mono font-semibold text-[#174A75] dark:text-sky-300">
                <span>{activeConfig.route}</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-[#102B50] dark:text-white tracking-tight">
                {activeConfig.title}
              </h3>
              <p className="text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                {activeConfig.summary}
              </p>

              <ul className="space-y-2.5 list-none p-0 m-0">
                {activeConfig.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-xs sm:text-sm font-medium text-[#102B50] dark:text-slate-200">
                    <CheckCircle2 size={16} className="text-[#167D9A] dark:text-sky-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2 flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  size="md"
                  onClick={activeConfig.onCta}
                  rightIcon={<ArrowRight size={15} />}
                >
                  {activeConfig.ctaLabel}
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => onOpenVerification('')}
                  leftIcon={<QrCode size={15} />}
                >
                  Verify Credential
                </Button>
              </div>
            </DirectionalReveal>

            {/* Right: Bright Browser Window Frame reflecting actual EduSphere Workspace Layout */}
            <DirectionalReveal direction="right" duration={1.35} delay={0.12} className="lg:col-span-7">
              <AnimatePresence mode="wait">
                  <motion.div
                    key={activeRole}
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.4, ease: EASE }}
                    className="rounded-2xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border shadow-[0_12px_36px_-14px_rgba(16,43,80,0.14)] overflow-hidden"
                  >
                    {/* Browser Chrome */}
                    <div className="px-4 py-2.5 bg-[#F0F7FF] dark:bg-slate-800/80 border-b border-[#DCE8F8] dark:border-border flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#174A75]/30" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#167D9A]/40" />
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/70" />
                      </div>
                      <div className="px-3 py-1 rounded-md bg-white dark:bg-slate-900 border border-[#DCE8F8] dark:border-slate-700 text-[11px] font-mono text-[#475569] dark:text-slate-300 truncate max-w-[260px]">
                        campus.edusphere.edu{activeConfig.route}
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#167D9A] dark:text-sky-400">
                        RBAC Scoped
                      </span>
                    </div>

                    {/* Interior Workspace Preview (mirrors real screen components cleanly) */}
                    <div className="p-4 sm:p-5 space-y-4">
                      {activeRole === 'student' && (
                        <>
                          <div className="rounded-xl bg-gradient-to-r from-[#F0F7FF] to-[#E6F4FA] dark:from-slate-800 dark:to-slate-800/70 border border-[#DCE8F8] dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-[#167D9A] dark:text-sky-400">
                                Learner Workspace • Active Enrollment
                              </div>
                              <div className="text-sm font-extrabold text-[#102B50] dark:text-white mt-0.5">
                                Continue Your Enrolled Curriculum
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102B50] text-white text-[11px] font-bold self-start sm:self-auto">
                              <PlayCircle size={13} /> Resume Lesson
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="rounded-xl border border-[#DCE8F8] dark:border-border bg-white dark:bg-slate-900/50 p-3">
                              <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">Catalog Access</div>
                              <div className="text-base font-extrabold text-[#102B50] dark:text-white mt-1">
                                {courseCount > 0 ? `${courseCount} Courses` : 'Open Syllabus'}
                              </div>
                            </div>
                            <div className="rounded-xl border border-[#DCE8F8] dark:border-border bg-white dark:bg-slate-900/50 p-3">
                              <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">Assessment Mode</div>
                              <div className="text-base font-extrabold text-[#174A75] dark:text-sky-300 mt-1">Quizzes &amp; Finals</div>
                            </div>
                            <div className="rounded-xl border border-[#DCE8F8] dark:border-border bg-white dark:bg-slate-900/50 p-3">
                              <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">Credential Output</div>
                              <div className="text-base font-extrabold text-[#167D9A] dark:text-cyan-300 mt-1">SHA-256 PDF</div>
                            </div>
                          </div>
                          <div className="rounded-xl border border-[#DCE8F8] dark:border-border bg-[#F5F9FF] dark:bg-slate-900/40 p-3.5 space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold text-[#102B50] dark:text-white">
                              <span>Module Progression &amp; Chapter Unlocking</span>
                              <span className="text-[#167D9A] dark:text-sky-400">Mandatory Checkpoints</span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-[#DCE8F8] dark:bg-slate-800 overflow-hidden">
                              <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-[#174A75] to-[#167D9A]" />
                            </div>
                          </div>
                        </>
                      )}

                      {activeRole === 'instructor' && (
                        <>
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DCE8F8] dark:border-border">
                            <div className="flex items-center gap-2 text-xs font-extrabold text-[#102B50] dark:text-white">
                              <Layers size={15} className="text-[#167D9A]" />
                              <span>4-Step Course Creator Studio</span>
                            </div>
                            <div className="flex gap-1.5">
                              {['1. Metadata', '2. Modules', '3. Exams', '4. Publish'].map((step, i) => (
                                <span
                                  key={step}
                                  className={cn(
                                    'px-2 py-0.5 rounded-md text-[10px] font-bold border',
                                    i === 2
                                      ? 'bg-[#F0F7FF] dark:bg-orange-500/20 text-[#174A75] dark:text-orange-300 border-[#167D9A]/40 dark:border-orange-400/40'
                                      : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#DCE8F8] dark:border-slate-700'
                                  )}
                                >
                                  {step}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="rounded-xl bg-[#F5F9FF] dark:bg-slate-900/50 border border-[#DCE8F8] dark:border-border p-3.5">
                              <div className="flex items-center gap-2 text-xs font-bold text-[#102B50] dark:text-white mb-1">
                                <FileSpreadsheet size={14} className="text-[#167D9A]" />
                                Bulk Exam Bank Importer
                              </div>
                              <p className="text-[11px] text-[#475569] dark:text-slate-400 m-0">
                                Supports `.xlsx` Excel, CSV, Aiken text, and cloning from existing courses.
                              </p>
                            </div>
                            <div className="rounded-xl bg-[#F5F9FF] dark:bg-slate-900/50 border border-[#DCE8F8] dark:border-border p-3.5">
                              <div className="flex items-center gap-2 text-xs font-bold text-[#102B50] dark:text-white mb-1">
                                <Award size={14} className="text-[#174A75] dark:text-sky-300" />
                                Submission Grading Drawer
                              </div>
                              <p className="text-[11px] text-[#475569] dark:text-slate-400 m-0">
                                Manual essay scoring, per-question feedback, and certificate eligibility checks.
                              </p>
                            </div>
                          </div>
                        </>
                      )}

                      {activeRole === 'admin' && (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="rounded-xl bg-[#F0F7FF] dark:bg-slate-800/70 border border-[#DCE8F8] dark:border-slate-700 p-3">
                              <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">Tenant Isolation</div>
                              <div className="text-sm font-extrabold text-[#102B50] dark:text-white mt-1">
                                {tenantCount > 0 ? `${tenantCount} Portals` : 'AsyncLocalStorage'}
                              </div>
                            </div>
                            <div className="rounded-xl bg-[#F0F7FF] dark:bg-slate-800/70 border border-[#DCE8F8] dark:border-slate-700 p-3">
                              <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">Portal Branding</div>
                              <div className="text-sm font-extrabold text-[#174A75] dark:text-sky-300 mt-1">Logo, Seal &amp; Palette</div>
                            </div>
                            <div className="rounded-xl bg-[#F0F7FF] dark:bg-slate-800/70 border border-[#DCE8F8] dark:border-slate-700 p-3">
                              <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">Admissions &amp; Exams</div>
                              <div className="text-sm font-extrabold text-[#167D9A] dark:text-cyan-300 mt-1">Approval Workflows</div>
                            </div>
                          </div>
                          <div className="rounded-xl border border-[#DCE8F8] dark:border-border bg-[#F5F9FF] dark:bg-slate-900/40 p-3.5 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-bold text-[#102B50] dark:text-white">
                                Principal Oversight &amp; Audit Trails
                              </div>
                              <div className="text-[11px] text-[#475569] dark:text-slate-400 mt-0.5">
                                Review user rosters, course publishing status, and certificate issuance logs within strict institutional boundaries.
                              </div>
                            </div>
                            <ShieldCheck size={20} className="text-[#167D9A] shrink-0" />
                          </div>
                        </>
                      )}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </DirectionalReveal>
            </div>
          </div>
      </div>
    </section>
  );
};

export const LearningJourneySection: React.FC<{
  onOpenCourses: () => void;
  onRegisterInstitution: () => void;
}> = ({ onOpenCourses, onRegisterInstitution }) => {
  const highlights = [
    {
      badge: 'Flexible & Multilingual Access',
      title: 'Accessible Across Languages, Devices, and Schedules',
      description:
        'Learners switch seamlessly between self-paced reading modules, adaptive HLS video streams, and live virtual classrooms in English, Amharic, Afaan Oromoo, Arabic (RTL), and French.',
      points: [
        'Mobile, tablet, and desktop responsive learning interface',
        'Integrated AI Tutor assistant for course context Q&A',
        'LiveKit interactive classroom stages with recording support',
      ],
      visualTitle: 'Adaptive Study & Live Stage',
      visualTags: ['5 Supported Languages + RTL', 'HLS Video + Notes', 'Live Classroom Rooms'],
      icon: <Globe2 size={22} className="text-[#167D9A] dark:text-sky-400" />,
      reverse: false,
    },
    {
      badge: 'Structured Progression & Assessments',
      title: 'Enforce Real Mastery Before Issuing Credentials',
      description:
        'Courses pair ordered chapters with prerequisite completion checks, mandatory chapter quizzes, proctoring event telemetry, and faculty rubric grading before final exam certificates unlock.',
      points: [
        'Completed lesson tracking and mandatory quiz gates',
        'Multiple-choice, True/False, and manually graded Essay questions',
        'Configurable passing percentages and attempt limits',
      ],
      visualTitle: 'Progression & Exam Integrity',
      visualTags: ['Mandatory Chapter Quizzes', 'Proctoring Telemetry', 'Manual Faculty Rubrics'],
      icon: <ShieldCheck size={22} className="text-[#174A75] dark:text-sky-300" />,
      reverse: true,
    },
    {
      badge: 'Institutional Governance & Branding',
      title: 'Authentic University Identity on Every Issued Diploma',
      description:
        'Each accredited institution manages its own logo, official stamp seal, signatory title, and portal colors—automatically snapshotted onto PDF certificates so credentials stay immutable over time.',
      points: [
        'Institution-branded A4 landscape PDF diplomas',
        'Embedded QR code linked to public SHA-256 verification',
        'Zero cross-tenant data leakage across institutional portals',
      ],
      visualTitle: 'Institution-Branded Credentials',
      visualTags: ['Official Seal Snapshot', 'QR Verification Code', 'Public Audit Ledger'],
      icon: <Award size={22} className="text-[#167D9A] dark:text-cyan-300" />,
      reverse: false,
    },
  ];

  return (
    <section className="relative bg-[#F0F7FF] dark:bg-slate-900/45 py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 w-96 h-96 rounded-full bg-cyan-200/35 dark:bg-cyan-500/10 blur-3xl"
      />
      <div className="max-w-[1240px] mx-auto relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-blue-500/15 border border-[#DCE8F8] dark:border-blue-500/30 text-[#174A75] dark:text-sky-300 text-xs font-bold uppercase tracking-[0.1em] mb-3 shadow-xs">
            <Sparkles size={13} className="text-[#167D9A] dark:text-sky-400" />
            <span>Learning Journey &amp; Benefits</span>
          </div>
          <TextReveal
            as="h2"
            delay={0.08}
            duration={1.0}
            className="text-2xl sm:text-4xl font-extrabold text-[#102B50] dark:text-white tracking-[-0.025em]"
          >
            Built for Academic Rigor and Real-World Outcomes
          </TextReveal>
          <TextReveal
            as="p"
            delay={0.22}
            duration={0.95}
            className="text-[#475569] dark:text-slate-300 text-sm sm:text-base mt-3 leading-relaxed"
          >
            From flexible daily coursework to institutional credential governance, every step is engineered for clarity and trust.
          </TextReveal>
        </div>

        <div className="space-y-8 sm:space-y-10 overflow-x-clip">
          {highlights.map((item, idx) => (
            <DirectionalReveal key={item.title} direction="alternate" index={idx} duration={1.35}>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center bg-white dark:bg-card rounded-3xl border border-[#DCE8F8] dark:border-border p-6 sm:p-8 shadow-[0_8px_28px_-12px_rgba(16,43,80,0.08)]">
                {/* Text Content */}
                <div className={cn('lg:col-span-7 space-y-4', item.reverse && 'lg:order-2')}>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0F7FF] dark:bg-blue-500/15 border border-[#DCE8F8] dark:border-blue-500/30 text-[11px] font-bold text-[#174A75] dark:text-sky-300 uppercase tracking-wider">
                    {item.badge}
                  </span>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-[#102B50] dark:text-white tracking-tight">
                    {item.title}
                  </h3>
                  <p className="text-sm sm:text-[15px] text-[#475569] dark:text-slate-300 leading-relaxed m-0">
                    {item.description}
                  </p>
                  <ul className="space-y-2 pt-1 list-none p-0 m-0">
                    {item.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-[#102B50] dark:text-slate-200">
                        <CheckCircle2 size={16} className="text-[#167D9A] dark:text-sky-400 shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Bright Visual Element Card with Subtle Floating Drift */}
                <div className={cn('lg:col-span-5', item.reverse && 'lg:order-1')}>
                  <FloatSlot duration={`${5.2 + (idx % 3) * 0.6}s`} delay={`${idx * 0.3}s`}>
                    <div className="rounded-2xl bg-gradient-to-br from-[#F5F9FF] via-[#F0F7FF] to-[#E6F4FA] dark:from-slate-800 dark:to-slate-900 border border-[#DCE8F8] dark:border-slate-700 p-5 sm:p-6 card-hover-lift">
                      <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-600 shadow-xs flex items-center justify-center mb-4">
                        {item.icon}
                      </div>
                      <div className="text-base font-extrabold text-[#102B50] dark:text-white mb-3">
                        {item.visualTitle}
                      </div>
                      <div className="space-y-2">
                        {item.visualTags.map((tag) => (
                          <div
                            key={tag}
                            className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900/70 border border-[#DCE8F8] dark:border-slate-700 text-xs font-semibold text-[#102B50] dark:text-slate-200"
                          >
                            <span>{tag}</span>
                            <span className="w-2 h-2 rounded-full bg-[#167D9A]" />
                          </div>
                        ))}
                      </div>
                    </div>
                  </FloatSlot>
                </div>
              </div>
            </DirectionalReveal>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
          <Button variant="primary" size="md" onClick={onOpenCourses} rightIcon={<ArrowRight size={15} />}>
            Explore Available Courses
          </Button>
          <Button variant="secondary" size="md" onClick={onRegisterInstitution} leftIcon={<Building2 size={15} />}>
            Register an Institution
          </Button>
        </div>
      </div>
    </section>
  );
};

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const HOMEPAGE_FAQS: FaqItem[] = [
  {
    id: 'faq-platform',
    question: 'What is EduSphere and how does its multi-tenant architecture work?',
    answer:
      'EduSphere is an enterprise academic platform supporting high schools, TVET institutes, colleges, universities, and independent learners. Each verified institution operates inside an isolated tenant portal with its own subdomain or slug, custom branding, signatory seal, user roles, and course catalog.',
  },
  {
    id: 'faq-enrollment',
    question: 'How do students enroll in free or paid courses?',
    answer:
      'Students can browse the verified course directory, inspect course syllabi and module counts, and enroll directly on free syllabi or complete checkout on paid institutional programs. Enrolled courses immediately appear in My Courses and the Learner Dashboard.',
  },
  {
    id: 'faq-progression',
    question: 'How are learning activities and chapter quizzes tracked?',
    answer:
      'As learners watch lectures or read study briefs in the Lesson Player, progress updates track completedLessonIds and overall completion percentages. Instructors can mark chapter quizzes as Practice, Graded, or Mandatory to ensure readiness before advancing.',
  },
  {
    id: 'faq-exams',
    question: 'How do examinations, proctoring checks, and manual grading work?',
    answer:
      'Examinations support Multiple Choice, True/False, and written Essay questions with configurable time limits, attempt caps, and passing thresholds. Objective questions auto-grade while essay answers route to the Instructor Grading Drawer before final results are released.',
  },
  {
    id: 'faq-certificates',
    question: 'How are completion certificates issued and publicly verified?',
    answer:
      'When a learner satisfies course completion rules and passes a certificate-eligible Final Examination, EduSphere issues a unique certificate bearing a SHA-256 verification hash, QR code, and an immutable snapshot of the issuing institution’s logo, stamp seal, and signatory.',
  },
  {
    id: 'faq-instructors',
    question: 'What authoring tools are included for instructors?',
    answer:
      'Instructors can build structured courses in the 4-step Teacher Course Studio, attach videos or reading resources, draft questions with Gemini AI assistance, or bulk-import exam banks using standardized Excel (.xlsx), CSV, Aiken text, or JSON files.',
  },
  {
    id: 'faq-institutions',
    question: 'How can a school, college, or university register an official portal?',
    answer:
      'Administrators submit an institutional dossier with domain preferences, contact details, and accreditation documents through the Institution Registration page. Once approved by a Platform Administrator, full tenant customization and role management unlock immediately.',
  },
];

export const HomepageFaqAndCta: React.FC<{
  onOpenCourses: () => void;
  onNavigate: (page: any) => void;
  onOpenVerification: (code: string) => void;
}> = ({ onOpenCourses, onNavigate, onOpenVerification }) => {
  const shouldReduceMotion = useSafeReducedMotion();
  const [verifyCode, setVerifyCode] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string | null>(HOMEPAGE_FAQS[0].id);
  const accordionIdPrefix = useId();

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenVerification(verifyCode.trim());
  };

  return (
    <>
      {/* Section 8: Public Credential Trust & Instant Verification (#F5F9FF soft blue-gray) */}
      <ScrollReveal duration={0.95}>
        <section className="bg-[#F5F9FF] dark:bg-slate-900/50 py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border">
          <div className="max-w-[1240px] mx-auto">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-blue-500/15 border border-[#DCE8F8] dark:border-blue-500/30 text-[#174A75] dark:text-sky-300 text-xs font-bold uppercase tracking-wider shadow-xs">
                  <QrCode size={14} className="text-[#167D9A] dark:text-sky-400" />
                  <span>Public Verification &amp; Academic Trust</span>
                </div>
                <TextReveal
                  as="h2"
                  delay={0.08}
                  duration={1.0}
                  className="text-2xl sm:text-3xl font-extrabold text-[#102B50] dark:text-white tracking-tight"
                >
                  Authenticate Earned Certificates Anytime Without Sign-In
                </TextReveal>
                <TextReveal
                  as="p"
                  delay={0.2}
                  duration={0.95}
                  className="text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed"
                >
                  Employers, university registrars, and licensing boards can verify any EduSphere credential code or scan the embedded QR code to confirm issuer seal, student name, and validity status.
                </TextReveal>

                <form
                  onSubmit={handleVerifySubmit}
                  className="flex flex-col sm:flex-row gap-2.5 pt-2 max-w-xl"
                >
                  <div className="relative flex-1 flex items-center bg-white dark:bg-card rounded-xl border border-[#DCE8F8] dark:border-border focus-within:border-[#167D9A] focus-within:ring-4 focus-within:ring-cyan-500/10 shadow-xs">
                    <Search size={16} className="ml-3.5 text-[#475569] dark:text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="Enter certificate number (e.g., EDU-2026-...)"
                      aria-label="Certificate verification code"
                      className="w-full h-11 px-3 bg-transparent text-sm text-[#102B50] dark:text-foreground placeholder:text-slate-400 outline-none"
                    />
                  </div>
                  <Button type="submit" variant="primary" size="lg" className="h-11 px-5 rounded-xl shrink-0">
                    Verify Certificate
                  </Button>
                </form>
              </div>

              <div className="lg:col-span-6">
                <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 gap-4" staggerDelay={0.14}>
                  {[
                    {
                      title: 'Immutable Brand Snapshot',
                      detail: 'Logo, stamp seal, and signatory captured at issuance protect historical diploma accuracy.',
                      icon: <Award size={18} className="text-[#167D9A] dark:text-sky-400" />,
                    },
                    {
                      title: 'Strict Role Access Control',
                      detail: 'Enforced boundaries for Platform Admin, Institution Admin, Instructor, and Student roles.',
                      icon: <Lock size={18} className="text-[#174A75] dark:text-sky-300" />,
                    },
                    {
                      title: 'Session & CSRF Safeguards',
                      detail: 'HttpOnly cookie or bearer auth paired with CSRF validation across mutating endpoints.',
                      icon: <ShieldCheck size={18} className="text-emerald-600 dark:text-emerald-400" />,
                    },
                    {
                      title: 'Audit Trail Visibility',
                      detail: 'Institutional status changes, admissions decisions, and grade releases logged reliably.',
                      icon: <BarChart3 size={18} className="text-[#174A75] dark:text-sky-300" />,
                    },
                  ].map((card, idx) => (
                    <StaggerItem key={card.title} index={idx}>
                      <div className="h-full rounded-2xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border p-5 shadow-xs card-hover-lift">
                        <div className="w-9 h-9 rounded-xl bg-[#F0F7FF] dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-700 flex items-center justify-center mb-3">
                          {card.icon}
                        </div>
                        <div className="text-sm font-extrabold text-[#102B50] dark:text-white mb-1">
                          {card.title}
                        </div>
                        <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed m-0">
                          {card.detail}
                        </p>
                      </div>
                    </StaggerItem>
                  ))}
                </StaggerReveal>
              </div>
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* Section 9: Frequently Asked Questions (#FFFFFF pure white) */}
      <ScrollReveal duration={0.95}>
        <section className="bg-white dark:bg-background py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border">
          <div className="max-w-[920px] mx-auto">
            <div className="text-center mb-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F0F7FF] dark:bg-blue-500/15 border border-[#DCE8F8] dark:border-blue-500/30 text-[#174A75] dark:text-sky-300 text-xs font-bold uppercase tracking-[0.1em] mb-3">
                <BookOpen size={14} className="text-[#167D9A] dark:text-sky-400" />
                <span>Platform Questions</span>
              </div>
              <TextReveal
                as="h2"
                delay={0.08}
                duration={1.0}
                className="text-2xl sm:text-4xl font-extrabold text-[#102B50] dark:text-white tracking-tight"
              >
                Frequently Asked Questions
              </TextReveal>
              <TextReveal
                as="p"
                delay={0.2}
                duration={0.95}
                className="text-sm sm:text-base text-[#475569] dark:text-slate-300 mt-2.5"
              >
                Answers grounded in EduSphere’s live enrollment, examination, certificate, and institutional onboarding workflows.
              </TextReveal>
            </div>

            <div className="rounded-2xl border border-[#DCE8F8] dark:border-border bg-white dark:bg-card divide-y divide-[#DCE8F8] dark:divide-border shadow-[0_6px_24px_-12px_rgba(16,43,80,0.08)] overflow-hidden">
              {HOMEPAGE_FAQS.map((faq) => {
                const isOpen = openFaqId === faq.id;
                const panelId = `${accordionIdPrefix}-${faq.id}`;
                const btnId = `${accordionIdPrefix}-btn-${faq.id}`;

                return (
                  <div key={faq.id}>
                    <button
                      id={btnId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 text-left hover:bg-orange-50/50 dark:hover:bg-slate-800/70 transition-colors duration-200 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500"
                    >
                      <span className="text-sm sm:text-base font-bold text-[#102B50] dark:text-white group-hover:text-orange-600 dark:group-hover:text-orange-300 transition-colors">
                        {faq.question}
                      </span>
                      <ChevronDown
                        size={18}
                        className={cn(
                          'text-[#174A75] dark:text-sky-400 shrink-0 transition-transform duration-300',
                          isOpen && 'rotate-180'
                        )}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          id={panelId}
                          role="region"
                          aria-labelledby={btnId}
                          initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={shouldReduceMotion ? undefined : { height: 0, opacity: 0 }}
                          transition={{ duration: shouldReduceMotion ? 0 : 0.28, ease: EASE }}
                          className="overflow-hidden"
                        >
                          <div className="px-5 sm:px-6 pb-5 pt-0 text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                            {faq.answer}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* Section 10: Final Call to Action (Bright Light-Blue Canvas transitioning cleanly into Dark Footer) */}
      <ScrollReveal duration={0.95}>
        <section className="relative overflow-hidden bg-gradient-to-b from-[#F0F7FF] via-[#F5F9FF] to-[#E6F4FA] dark:from-slate-900/70 dark:to-slate-900 py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 top-1/2 -translate-y-1/2 w-80 h-80 rounded-full bg-sky-300/25 dark:bg-sky-500/10 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 bottom-0 w-96 h-96 rounded-full bg-cyan-300/25 dark:bg-cyan-500/10 blur-3xl"
          />

          <div className="max-w-[1240px] mx-auto relative z-10">
            <div className="rounded-3xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border p-8 sm:p-12 shadow-[0_18px_50px_-24px_rgba(16,43,80,0.16)] flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F0F7FF] dark:bg-blue-500/15 border border-[#DCE8F8] dark:border-blue-500/30 text-[#174A75] dark:text-sky-300 text-xs font-bold uppercase tracking-wider mb-3">
                  <GraduationCap size={14} className="text-[#167D9A] dark:text-sky-400" />
                  <span>Ready to Begin</span>
                </div>
                <TextReveal
                  as="h2"
                  delay={0.08}
                  duration={1.0}
                  className="text-2xl sm:text-4xl font-extrabold text-[#102B50] dark:text-white tracking-tight"
                >
                  Start Learning, Teaching, or Leading an Accredited Portal Today
                </TextReveal>
                <TextReveal
                  as="p"
                  delay={0.22}
                  duration={0.95}
                  className="text-[#475569] dark:text-slate-300 text-sm sm:text-base mt-3 leading-relaxed"
                >
                  Explore verified courses immediately, create an account as a student or instructor, or submit an institutional registration dossier to launch a dedicated campus portal.
                </TextReveal>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={onOpenCourses}
                  rightIcon={<ArrowRight size={16} />}
                >
                  Browse Course Catalog
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => onNavigate('register')}
                  leftIcon={<Users size={16} />}
                >
                  Create Account
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => onNavigate('institution-register')}
                  leftIcon={<Building2 size={16} />}
                  className="border-[#174A75]/25 text-[#102B50] dark:text-white hover:bg-[#F0F7FF]"
                >
                  Register Institution
                </Button>
              </div>
            </div>
          </div>
        </section>
      </ScrollReveal>
    </>
  );
};
