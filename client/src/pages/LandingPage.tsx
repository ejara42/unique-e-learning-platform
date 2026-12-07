import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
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
  FileCheck2,
  Building2,
  ExternalLink,
  ChevronRight,
  Layers,
  Award,
  Sparkles,
  Globe2,
} from 'lucide-react';
import { Button } from '../components/ui';
import { CourseCatalog } from '../components/catalog/CourseCatalog';
import { cn } from '../lib/utils';

export const LandingPage: React.FC = () => {
  const { openCourse, setCurrentPage, openVerification, t, activeTenant, refreshTenantPortal } = useApp();
  const [tenants, setTenants] = useState<ITenant[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [activeAudience, setActiveAudience] = useState<string>('All');
  const [heroImageError, setHeroImageError] = useState(false);

  useEffect(() => {
    api.getTenants()
      .then((res) => setTenants(res.tenants || []))
      .catch(() => setTenants([]));
  }, []);

  const scrollToCatalog = () => {
    document.getElementById('course-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      iconBg: 'bg-blue-50 text-blue-700 border-blue-200/70',
      icon: <School size={20} />,
    },
    {
      id: 'universities',
      label: 'Universities & Colleges',
      subtext: 'Accredited undergraduate and graduate degree coursework with strict multi-tenant isolation',
      accent: 'from-indigo-600 to-violet-600',
      iconBg: 'bg-indigo-50 text-indigo-700 border-indigo-200/70',
      icon: <GraduationCap size={20} />,
    },
    {
      id: 'training',
      label: 'TVET & Technical Institutes',
      subtext: 'Vocational certifications, hands-on lab modules, and industry career pathways',
      accent: 'from-emerald-600 to-teal-500',
      iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
      icon: <Briefcase size={20} />,
    },
    {
      id: 'independent',
      label: 'Independent Scholars',
      subtext: 'Self-paced professional courses, open syllabus access, and verified credentials',
      accent: 'from-amber-500 to-orange-500',
      iconBg: 'bg-amber-50 text-amber-700 border-amber-200/70',
      icon: <UserCheck size={20} />,
    },
  ];

  const architectureSteps = [
    {
      step: '01',
      title: 'Accreditation & Isolation',
      description:
        'Schools and universities upload official licenses for Platform Admin verification. Once approved, dedicated tenant barriers guarantee autonomous record management.',
      icon: <Building2 size={20} />,
      color: 'text-blue-600 bg-blue-50 border-blue-200/80',
    },
    {
      step: '02',
      title: 'Curriculum Authoring',
      description:
        'Instructors publish modular syllabi with video lectures, reading materials, SCORM documents, and graded anti-cheating assessments with custom pass benchmarks.',
      icon: <Layers size={20} />,
      color: 'text-indigo-600 bg-indigo-50 border-indigo-200/80',
    },
    {
      step: '03',
      title: 'Live Interactive Lectures',
      description:
        'Integrated low-latency WebRTC stages enable synchronized lectures, live screen sharing, chat discourse, and automatic participant attendance logs.',
      icon: <Video size={20} />,
      color: 'text-emerald-600 bg-emerald-50 border-emerald-200/80',
    },
    {
      step: '04',
      title: 'Cryptographic Certificates',
      description:
        'Upon syllabus completion, scholars receive verifiable certificates stamped with SHA-256 hashes, instantly verifiable by employers without login requirements.',
      icon: <Award size={20} />,
      color: 'text-amber-600 bg-amber-50 border-amber-200/80',
    },
  ];

  const quickTopics = ['Computer Science', 'Physics', 'Engineering', 'Leadership'];

  return (
    <div className="bg-[#FAF9F6] min-h-screen flex flex-col text-slate-900">
      {/* Hero Section: Modern Editorial Academic Showcase */}
      <section className="relative overflow-hidden bg-[#FAF9F6] border-b border-stone-200/90 py-14 sm:py-20 px-4 sm:px-6 lg:px-8">
        <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern opacity-35 pointer-events-none" />

        <div className="relative z-10 max-w-[1240px] mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* Left Column: Mission, Search & Primary Actions */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32 }}
              className="lg:col-span-7"
            >
              <div className="mb-5 flex items-center gap-2.5 flex-wrap">
                <span
                  className="h-[1.5px] w-7 rounded-full"
                  style={{ backgroundColor: activeTenant?.branding?.primaryColor || '#1D4ED8' }}
                  aria-hidden="true"
                />
                <span className="inline-flex items-center gap-2 text-slate-700 text-xs font-bold uppercase tracking-[0.12em]">
                  <ShieldCheck size={14} className="text-blue-700 shrink-0" />
                  <span>Accredited Multi-Tenant Academic Platform</span>
                </span>
              </div>

              {activeTenant && (
                <div
                  className="mb-4 inline-flex items-center gap-2.5 rounded-xl bg-white border border-stone-200 px-3.5 py-2 shadow-xs"
                  style={{ borderLeftWidth: 3, borderLeftColor: activeTenant.branding?.primaryColor || '#1D4ED8' }}
                >
                  <Building2 size={15} style={{ color: activeTenant.branding?.primaryColor || '#1D4ED8' }} />
                  <span className="text-xs font-extrabold text-slate-900">{activeTenant.name}</span>
                  {(activeTenant.branding?.welcomeMessage || activeTenant.branding?.portalTagline) && (
                    <span className="text-xs text-slate-500 border-l border-slate-200 pl-2.5">
                      {activeTenant.branding?.welcomeMessage || activeTenant.branding?.portalTagline}
                    </span>
                  )}
                </div>
              )}

              <h1 className="text-3xl sm:text-5xl lg:text-[3.45rem] font-extrabold text-slate-950 leading-[1.06] tracking-[-0.03em] mb-5">
                Unified Learning Infrastructure for{' '}
                <span className="font-serif italic font-bold text-blue-700">National Scale</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 mb-7 max-w-2xl leading-relaxed">
                EduSphere connects high schools, TVET institutes, colleges, and national universities into one cohesive, verifiable learning management ecosystem with live classrooms and tamper-evident credentials.
              </p>

              {/* Elevated Direct Course Discovery Capsule */}
              <form
                onSubmit={handleSearch}
                className="flex flex-col sm:flex-row gap-2.5 max-w-xl mb-3.5 p-1.5 rounded-2xl bg-white border border-stone-300/80 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.12)] focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-600/10 transition-all"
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
                    className="w-full h-11 pl-11 pr-3 bg-transparent text-slate-950 rounded-xl text-sm sm:text-base outline-none placeholder:text-slate-400"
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

              {/* Quick Trending Search Chips */}
              <div className="flex flex-wrap items-center gap-2 mb-8 text-xs">
                <span className="text-slate-500 font-semibold uppercase tracking-wider text-[11px]">Popular:</span>
                {quickTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => handleQuickTopic(topic)}
                    className="px-3 py-1 rounded-full bg-white hover:bg-slate-950 hover:text-white text-slate-700 border border-stone-200/90 hover:border-slate-950 font-semibold transition-all cursor-pointer shadow-xs"
                  >
                    {topic}
                  </button>
                ))}
              </div>

              {/* Primary Call to Actions */}
              <div className="flex items-center gap-3.5 flex-wrap mb-8">
                <Button
                  onClick={() => setCurrentPage('register')}
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowRight size={16} />}
                >
                  Explore as Learner
                </Button>
                <Button
                  onClick={() => setCurrentPage('institution-register')}
                  variant="secondary"
                  size="lg"
                  leftIcon={<Building2 size={16} />}
                >
                  Register Institution
                </Button>
              </div>

              {/* Trust Badges */}
              <div className="flex flex-wrap gap-x-6 gap-y-2.5 pt-5 border-t border-stone-200/90 text-xs sm:text-sm text-slate-700 font-semibold">
                <div className="inline-flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-blue-700 shrink-0" />
                  <span>Strict Data Isolation</span>
                </div>
                <div className="inline-flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-blue-700 shrink-0" />
                  <span>Live WebRTC Classrooms</span>
                </div>
                <div className="inline-flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-teal-700 shrink-0" />
                  <span>SHA-256 Verified Certificates</span>
                </div>
              </div>
            </motion.div>

            {/* Right Column: Layered Editorial Academic Showcase Stage */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.06 }}
              className="lg:col-span-5 relative"
            >
              <div
                aria-hidden="true"
                className="hidden sm:block absolute inset-0 translate-x-3 translate-y-3 rounded-2xl bg-stone-200/75 border border-stone-300/70 pointer-events-none"
              />
              <div className="relative rounded-2xl overflow-hidden border border-stone-200/95 ring-1 ring-slate-900/[0.04] shadow-[0_24px_48px_-16px_rgba(15,23,42,0.16)] bg-white p-2.5">
                <div className="relative w-full aspect-[16/10] overflow-hidden rounded-xl bg-slate-100">
                  {!heroImageError ? (
                    <>
                      <img
                        src="/assets/campus-editorial.svg"
                        alt="University students collaborating in academic session"
                        onError={() => setHeroImageError(true)}
                        className="w-full h-full object-cover block"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/65 via-slate-950/20 to-transparent pointer-events-none"
                      />
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-white">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold bg-slate-950/75 backdrop-blur-sm border border-white/15 px-2.5 py-1 rounded-lg">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          <span>Multi-Tenant Campus Network</span>
                        </span>
                        <span className="text-[11px] font-mono text-white/90 bg-slate-950/65 backdrop-blur-sm px-2 py-0.5 rounded-md border border-white/15">
                          SHA-256 Verified
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full bg-mesh-dark flex flex-col items-center justify-center p-8 text-center text-white">
                      <GraduationCap size={44} className="text-blue-400 mb-3" />
                      <div className="text-base font-extrabold">National Digital Campus</div>
                      <div className="text-xs text-slate-300 mt-1">
                        Interactive classrooms, proctored assessments & SHA-256 certificates
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Platform Indicators Strip */}
                <div className="pt-2.5 pb-1 px-1 grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
                  <div className="flex items-center gap-2.5 px-3 py-2">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-100 flex items-center justify-center shrink-0">
                      <Video size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">Live Interactive Rooms</div>
                      <div className="text-[11px] text-slate-500">Low-latency WebRTC</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 px-3 py-2">
                    <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center shrink-0">
                      <FileCheck2 size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">Integrity Telemetry</div>
                      <div className="text-[11px] text-slate-500">Anti-cheating verified</div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Institutional Architecture: Audience Segments */}
      <section className="bg-white py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-b border-stone-200/90">
        <div className="max-w-[1240px] mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-700 uppercase tracking-[0.1em] mb-2">
                <Globe2 size={14} />
                <span>Multi-Tier Learning Sectors</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-[-0.02em]">
                Tailored Environments for Every Educational Tier
              </h2>
              <p className="text-slate-500 text-xs sm:text-sm mt-1.5 max-w-2xl">
                Select an academic sector to filter accredited programs, curricula, and institutional portals.
              </p>
            </div>
            {activeAudience !== 'All' && (
              <button
                type="button"
                onClick={() => setActiveAudience('All')}
                className="self-start sm:self-auto text-xs font-bold text-blue-700 hover:text-blue-800 underline underline-offset-4 cursor-pointer"
              >
                Show all sectors
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {audienceCategories.map((cat) => {
              const isActive = activeAudience === cat.id;
              return (
                <motion.div
                  key={cat.id}
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18 }}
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
                    'relative overflow-hidden bg-white rounded-2xl p-5 border ring-1 flex flex-col justify-between cursor-pointer transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                    isActive
                      ? 'border-blue-600 ring-blue-600/20 shadow-elevated bg-blue-50/15'
                      : 'border-slate-200/95 ring-slate-900/[0.03] shadow-xs hover:border-slate-300 hover:shadow-soft'
                  )}
                >
                  <div>
                    <div
                      className={cn(
                        'w-10 h-10 rounded-xl border flex items-center justify-center mb-4 transition-colors',
                        isActive ? 'bg-blue-600 text-white border-blue-600 shadow-xs' : cat.iconBg
                      )}
                    >
                      {cat.icon}
                    </div>
                    <div className="font-bold text-sm sm:text-base text-slate-950 tracking-tight mb-1.5">
                      {cat.label}
                    </div>
                    <div className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {cat.subtext}
                    </div>
                  </div>

                  <div
                    className={cn(
                      'mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs font-semibold',
                      isActive ? 'text-blue-700 font-bold' : 'text-slate-500'
                    )}
                  >
                    <span>{isActive ? 'Filtered View Active' : 'Filter by this tier'}</span>
                    <ChevronRight size={15} className={cn('transition-transform', isActive && 'translate-x-0.5')} />
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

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
      <section className="relative bg-[#F2F0EB] border-y border-stone-200/90 py-14 sm:py-20 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="max-w-[1240px] mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200/90 text-slate-700 text-xs font-bold uppercase tracking-[0.1em] mb-3 shadow-xs">
              <Sparkles size={13} className="text-blue-700" />
              Platform Architecture
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-950 tracking-[-0.025em]">
              From Campus Onboarding to Verified Graduation
            </h2>
            <p className="text-slate-600 text-sm sm:text-base mt-2.5 leading-relaxed">
              Every institution maintains autonomous admissions, faculty review queues, live classrooms, and tamper-evident academic credentials.
            </p>
          </div>

          <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
            <div aria-hidden="true" className="hidden lg:block absolute top-11 left-16 right-16 h-px bg-stone-300/80 pointer-events-none" />
            {architectureSteps.map((item) => (
              <div
                key={item.step}
                className="relative bg-white rounded-2xl border border-stone-200/95 ring-1 ring-slate-900/[0.03] hover:border-stone-300 p-6 shadow-xs hover:shadow-soft transition-all duration-200 group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className={cn('w-10 h-10 rounded-xl border flex items-center justify-center', item.color)}>
                    {item.icon}
                  </div>
                  <span className="font-serif italic text-2xl font-bold text-stone-300 group-hover:text-blue-600/60 transition-colors select-none tabular-nums">
                    {item.step}
                  </span>
                </div>
                <div className="text-[11px] font-bold text-blue-700 uppercase tracking-[0.08em] mb-1">
                  Step {item.step}
                </div>
                <h3 className="text-base font-bold text-slate-950 tracking-tight mb-2">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Partner Institutions Showcase (Data-driven from api.getTenants) */}
      <section className="bg-[#FAF9F6] py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-b border-stone-200/90">
        <div className="max-w-[1240px] mx-auto">
          <div className="flex justify-between items-end mb-8 flex-wrap gap-4">
            <div>
              <div className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-1.5">
                Accredited Institutional Partners
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {tenants.slice(0, 4).map((tenant) => (
                <div
                  key={tenant.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col justify-between shadow-soft hover:shadow-elevated hover:border-blue-200 transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3.5">
                      {tenant.branding?.logoUrl ? (
                        <img
                          src={tenant.branding.logoUrl}
                          alt={`${tenant.name} logo`}
                          className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-200 p-0.5 shadow-xs"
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
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        )}
                      >
                        {tenant.status === 'VERIFIED' ? 'Ministry Accredited' : tenant.status}
                      </span>
                    </div>

                    <h3 className="text-sm sm:text-base font-extrabold text-slate-950 mb-1 line-clamp-1">
                      {tenant.name}
                    </h3>
                    <div className="text-xs text-slate-500 font-medium mb-3.5">
                      {tenant.type || 'Higher Education Institution'}
                    </div>

                    <div className="text-xs text-slate-600 flex flex-col gap-1.5 bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <div className="truncate">
                        <strong className="text-slate-800">Domain:</strong>{' '}
                        {tenant.domains?.[0] || `${tenant.slug}.edusphere.io`}
                      </div>
                      <div className="truncate">
                        <strong className="text-slate-800">Contact:</strong> {tenant.contactEmail}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span className="font-medium">Dedicated Tenant</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof refreshTenantPortal === 'function') {
                          void refreshTenantPortal(tenant.slug || tenant.id);
                        }
                        scrollToCatalog();
                      }}
                      className="text-blue-700 hover:text-blue-800 font-bold bg-transparent border-0 p-0 cursor-pointer"
                    >
                      Open Portal →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-soft">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 border border-blue-200/70 flex items-center justify-center shrink-0">
                  <Building2 size={22} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-950">
                    Institutional Onboarding Open for Accredited Campuses
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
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

      {/* Bottom Atmospheric Call-to-Action Banner */}
      <section className="relative overflow-hidden bg-mesh-dark text-white py-14 sm:py-16 px-4 sm:px-6 lg:px-8">
        <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern-dark opacity-45 pointer-events-none" />
        <div className="relative z-10 max-w-[1240px] mx-auto flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-blue-300 text-xs font-bold uppercase tracking-wider mb-3">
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
      </section>
    </div>
  );
};
