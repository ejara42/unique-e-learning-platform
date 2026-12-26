import React from 'react';
import { useApp } from '../context/AppContext';
import {
  ShieldCheck,
  Target,
  Compass,
  Building2,
  BookOpen,
  Award,
  Video,
  CheckCircle2,
  ArrowRight,
  Globe2,
  Lock,
} from 'lucide-react';
import {
  Button,
  DirectionalReveal,
  FloatSlot,
  StaggerItem,
  StaggerReveal,
  TextReveal,
} from '../components/ui';

export const AboutPage: React.FC = () => {
  const { setCurrentPage, activeTenant } = useApp();

  const pillars = [
    {
      title: 'Purpose & Institutional Autonomy',
      description:
        'Educational institutions retain full authority over their curricula, branding, faculty rosters, and academic credentials inside isolated tenant portals.',
      icon: <Building2 size={20} className="text-[#167D9A] dark:text-sky-400" />,
    },
    {
      title: 'Competency-Gated Assessments',
      description:
        'Structured modules guide learners through required coursework and prerequisite quizzes before unlocking proctored final examinations.',
      icon: <ShieldCheck size={20} className="text-[#174A75] dark:text-sky-300" />,
    },
    {
      title: 'Institution-Issued Credentials',
      description:
        'When a student satisfies course requirements and passes the final exam, the platform generates an institution-branded PDF certificate with SHA-256 verification.',
      icon: <Award size={20} className="text-[#167D9A] dark:text-cyan-300" />,
    },
    {
      title: 'Accessible Multilingual Delivery',
      description:
        'Supports responsive study across devices with English, Amharic, Afaan Oromoo, Arabic (RTL), and French interfaces plus live virtual classrooms.',
      icon: <Globe2 size={20} className="text-[#174A75] dark:text-sky-300" />,
    },
  ];

  const objectives = [
    'Connect secondary schools, universities, TVET institutes, and independent learners in one coherent academic workspace.',
    'Enforce strict multi-tenant data boundaries so institutional governance, approvals, and student records stay separated.',
    'Preserve historical authenticity by capturing each issuing institution’s logo, official seal, and signatory at certificate issuance.',
    'Provide frictionless public credential verification through direct verification links and embedded QR codes.',
  ];

  return (
    <div className="bg-background min-h-screen text-foreground transition-colors duration-200">
      {/* Dark Navy-Cyan Hero Header */}
      <section className="relative overflow-hidden hero-navy-aurora border-b border-white/10 py-14 sm:py-20 px-4 sm:px-6 lg:px-8">
        <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern opacity-20 pointer-events-none" />
        <div className="relative z-10 max-w-[1200px] mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-sky-300/30 text-sky-100 text-xs font-bold uppercase tracking-[0.12em] mb-4">
            <ShieldCheck size={14} className="text-sky-300" />
            <span>About EduSphere</span>
          </div>

          <TextReveal
            as="h1"
            inView={false}
            delay={0.08}
            duration={1.05}
            className="text-3xl sm:text-5xl font-extrabold text-white tracking-[-0.025em] max-w-3xl leading-[1.12]"
          >
            Trusted Digital Infrastructure for Accredited Education
          </TextReveal>

          <TextReveal
            as="p"
            inView={false}
            delay={0.22}
            duration={0.95}
            className="mt-4 text-sm sm:text-lg text-sky-50/90 max-w-2xl leading-relaxed"
          >
            {activeTenant
              ? `Powering ${activeTenant.name} and partner campuses with unified curriculum authoring, live virtual classrooms, assessment oversight, and institution-branded certification.`
              : 'EduSphere equips secondary schools, universities, technical institutes, and independent scholars with one reliable platform for structured learning and verified credentials.'}
          </TextReveal>

          <div className="mt-7 flex flex-wrap gap-3">
            <Button
              variant="primary"
              size="lg"
              onClick={() => setCurrentPage('landing')}
              rightIcon={<ArrowRight size={16} />}
            >
              Explore Course Catalog
            </Button>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setCurrentPage('contact')}
              className="bg-white/10 hover:bg-orange-500/20 text-white hover:text-orange-200 border-white/30 hover:border-orange-400/70"
            >
              Contact Support
            </Button>
          </div>
        </div>
      </section>

      {/* Mission & Vision Split (#FFFFFF) */}
      <section className="bg-white dark:bg-background py-14 sm:py-18 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 overflow-x-clip">
          <DirectionalReveal direction="left" duration={1.25}>
            <div className="h-full rounded-3xl bg-[#F5F9FF] dark:bg-card border border-[#DCE8F8] dark:border-border p-7 sm:p-8 shadow-xs card-hover-lift">
              <div className="w-11 h-11 rounded-2xl bg-white dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-700 flex items-center justify-center mb-4">
                <Target size={20} className="text-[#167D9A] dark:text-sky-400" />
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#102B50] dark:text-white tracking-tight mb-2.5">
                Our Mission
              </h2>
              <p className="text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed m-0">
                To provide schools, colleges, and training institutes with an integrated, secure learning environment where educators publish rigorous curricula and students earn authentic, institution-issued credentials upon completing every requirement.
              </p>
            </div>
          </DirectionalReveal>

          <DirectionalReveal direction="right" duration={1.25} delay={0.12}>
            <div className="h-full rounded-3xl bg-[#F5F9FF] dark:bg-card border border-[#DCE8F8] dark:border-border p-7 sm:p-8 shadow-xs card-hover-lift">
              <div className="w-11 h-11 rounded-2xl bg-white dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-700 flex items-center justify-center mb-4">
                <Compass size={20} className="text-[#174A75] dark:text-sky-300" />
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#102B50] dark:text-white tracking-tight mb-2.5">
                Our Vision
              </h2>
              <p className="text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed m-0">
                To establish an interoperable national academic backbone where institutional identity is respected, academic standards remain transparent, and verified achievement travels reliably with every graduate.
              </p>
            </div>
          </DirectionalReveal>
        </div>
      </section>

      {/* Core Educational Objectives & Platform Architecture (#F0F7FF) */}
      <section className="bg-[#F0F7FF] dark:bg-slate-900/45 py-14 sm:py-18 px-4 sm:px-6 lg:px-8 border-b border-[#DCE8F8] dark:border-border">
        <div className="max-w-[1200px] mx-auto space-y-12">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#167D9A] dark:text-sky-400">
              Platform Foundations
            </span>
            <TextReveal
              as="h2"
              delay={0.08}
              duration={1.0}
              className="text-2xl sm:text-3xl font-extrabold text-[#102B50] dark:text-white tracking-tight mt-1"
            >
              Built Around Real Academic Workflows
            </TextReveal>
          </div>

          <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {pillars.map((pillar, idx) => (
              <StaggerItem key={pillar.title} index={idx} className="h-full">
                <FloatSlot duration={`${5.2 + (idx % 4) * 0.45}s`} delay={`${idx * 0.3}s`} className="h-full">
                  <div className="h-full rounded-2xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border p-5 sm:p-6 shadow-xs card-hover-lift">
                    <div className="w-11 h-11 rounded-xl bg-[#F0F7FF] dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-700 flex items-center justify-center mb-4">
                      {pillar.icon}
                    </div>
                    <h3 className="text-base font-bold text-[#102B50] dark:text-white mb-2">
                      {pillar.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed m-0">
                      {pillar.description}
                    </p>
                  </div>
                </FloatSlot>
              </StaggerItem>
            ))}
          </StaggerReveal>

          {/* Educational Objectives & Issuance Governance */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border p-7 sm:p-8 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#174A75] dark:text-sky-400 mb-3">
                <BookOpen size={15} />
                <span>Educational Objectives</span>
              </div>
              <h3 className="text-xl font-extrabold text-[#102B50] dark:text-white mb-4">
                How EduSphere Supports Institutions &amp; Learners
              </h3>
              <ul className="space-y-3 list-none p-0 m-0">
                {objectives.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                    <CheckCircle2 size={17} className="text-[#167D9A] dark:text-sky-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border p-7 sm:p-8 shadow-xs flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#167D9A] dark:text-sky-400 mb-3">
                  <Lock size={15} />
                  <span>Credential Governance</span>
                </div>
                <h3 className="text-xl font-extrabold text-[#102B50] dark:text-white mb-2.5">
                  Institution-Issued Certification
                </h3>
                <p className="text-sm text-[#475569] dark:text-slate-300 leading-relaxed m-0">
                  Each educational institution is the official issuer of its certificates. EduSphere provides automated PDF generation, tamper-evident storage, institutional brand snapshots, and public QR verification once course requirements and final exams are passed.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setCurrentPage('institution-register')}
                  leftIcon={<Building2 size={15} />}
                >
                  Register Institution
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setCurrentPage('contact')}
                  leftIcon={<Video size={15} />}
                >
                  Contact Our Team
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
