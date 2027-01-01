import React from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  FileCheck2,
  GraduationCap,
  Layers,
  Mic,
  ShieldCheck,
  Video,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { InstructorApplicationCard } from '../components/instructor/InstructorApplicationCard';
import { Button } from '../components/ui';

export const TeachPage: React.FC = () => {
  const { currentUser, setCurrentPage, navigate } = useApp();

  const hasInstructorAccess = Boolean(
    currentUser?.activeRole === 'INSTRUCTOR' ||
      currentUser?.authorizedRoles?.includes('INSTRUCTOR')
  );

  const requirements = [
    {
      title: 'Subject Mastery & Credentials',
      detail: 'A relevant degree, TVET diploma, professional license, or demonstrable industry portfolio in the subject you plan to teach.',
      icon: <FileCheck2 size={17} className="text-[#172554] dark:text-sky-300" />,
    },
    {
      title: 'Clear Audio & Structured Lessons',
      detail: 'Lessons organized into logical chapters with readable visuals and clear narration so learners can follow at their own pace.',
      icon: <Mic size={17} className="text-[#172554] dark:text-sky-300" />,
    },
    {
      title: 'Original & Properly Licensed Content',
      detail: 'Course materials, slides, exams, and readings must be your own work or appropriately licensed for educational delivery.',
      icon: <ShieldCheck size={17} className="text-[#172554] dark:text-sky-300" />,
    },
    {
      title: 'Meaningful Assessments & Support',
      detail: 'Quizzes, assignments, or exams that verify real understanding, paired with timely responses to learner questions.',
      icon: <BookOpen size={17} className="text-[#172554] dark:text-sky-300" />,
    },
  ];

  const steps = [
    {
      num: '01',
      title: 'Submit your teaching profile',
      body: 'Share your full name, verified email, degree level, experience, subject areas, and portfolio link using your regular EduSphere account.',
    },
    {
      num: '02',
      title: 'Platform review & approval',
      body: 'Our academic review team checks qualifications and teaching readiness. If approved, Instructor Studio unlocks automatically—no account switch needed.',
    },
    {
      num: '03',
      title: 'Author, review & publish',
      body: 'Build modules, quizzes, and certificate criteria in Studio. Each new course is reviewed before appearing on the public catalog.',
    },
  ];

  const studioTools = [
    {
      icon: <Layers size={18} />,
      title: 'Structured Course Builder',
      text: 'Organize video lectures, readings, downloadable files, and prerequisites in clear chapters.',
    },
    {
      icon: <Video size={18} />,
      title: 'Recorded & Live Teaching',
      text: 'Combine self-paced HLS lessons with interactive LiveKit classroom sessions.',
    },
    {
      icon: <Award size={18} />,
      title: 'Configurable Certificates',
      text: 'Set exact completion rules for lessons, quizzes, assignments, or a final exam.',
    },
    {
      icon: <Wallet size={18} />,
      title: 'Transparent Earnings Ledger',
      text: 'Track enrollments, clearance schedules, and verified payouts with clear records.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAFBFD] dark:bg-background text-foreground">
      {/* Editorial Header Band — Calm, warm, human-crafted */}
      <section className="bg-white dark:bg-card border-b border-slate-200/80 dark:border-border">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#14B8A6] dark:text-teal-300">
              <GraduationCap size={15} />
              <span>Teach on EduSphere</span>
            </div>

            <h1 className="font-serif text-3xl sm:text-5xl font-bold text-[#172554] dark:text-white tracking-[-0.02em] leading-[1.12] m-0">
              Bring real-world mastery to learners who value depth.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl m-0">
              EduSphere keeps teaching and learning under one account. Apply once with your qualifications and portfolio—when approved, Instructor Studio opens right beside your enrolled courses.
            </p>

            {hasInstructorAccess ? (
              <div className="pt-2 flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => setCurrentPage('teacher-studio')}
                  rightIcon={<ArrowRight size={16} />}
                >
                  Open Instructor Studio
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => setCurrentPage('learner-dashboard')}
                >
                  My Learning Dashboard
                </Button>
              </div>
            ) : !currentUser ? (
              <div className="pt-2 flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => navigate('/register?next=/teach')}
                  rightIcon={<ArrowRight size={16} />}
                >
                  Create Account to Apply
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => navigate('/login?next=/teach')}
                >
                  Sign In
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Main Split: Requirements & Review Guide + Inline Application Form */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column: What We Look For & Journey */}
          <div className="lg:col-span-5 space-y-10 lg:sticky lg:top-24">
            <div className="space-y-4">
              <h2 className="font-serif text-2xl font-bold text-[#172554] dark:text-white tracking-tight m-0">
                What we ask of every instructor
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed m-0">
                We review every application manually to keep catalog quality high for learners and employers relying on EduSphere certificates.
              </p>

              <div className="divide-y divide-slate-200/90 dark:divide-border border-y border-slate-200/90 dark:border-border">
                {requirements.map((req) => (
                  <div key={req.title} className="py-4 flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      {req.icon}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#172554] dark:text-white m-0">
                        {req.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-1 m-0">
                        {req.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 m-0">
                How approval works
              </h2>
              <ol className="space-y-4 list-none p-0 m-0">
                {steps.map((step) => (
                  <li key={step.num} className="flex items-start gap-3.5">
                    <span className="font-serif text-lg font-bold text-[#2563EB] dark:text-sky-400 tabular-nums shrink-0 leading-6">
                      {step.num}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-[#172554] dark:text-white">
                        {step.title}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5 m-0">
                        {step.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Right Column: Inline Application Form (Signed-in) or Preparation Checklist (Guest) */}
          <div className="lg:col-span-7" id="instructor-application-section">
            {currentUser ? (
              <InstructorApplicationCard variant="inline" />
            ) : (
              <div className="bg-white dark:bg-card border border-slate-200 dark:border-border rounded-2xl p-7 sm:p-9 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(23,37,84,0.1)] space-y-6">
                <div className="space-y-2">
                  <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#172554] dark:text-white tracking-tight m-0">
                    Before you apply
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed m-0">
                    Sign in or create a free EduSphere account first. Keeping one account ensures your teaching profile, enrollments, and credentials stay unified.
                  </p>
                </div>

                <div className="rounded-xl bg-[#FAFBFD] dark:bg-slate-900/60 border border-slate-200 dark:border-border p-5 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Information requested on the form
                  </div>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 list-none p-0 m-0 text-sm text-slate-700 dark:text-slate-200">
                    {[
                      'Full name & verified email',
                      'Highest degree or credential',
                      'Field of study & organization',
                      'Years of experience',
                      'Teaching bio & headline',
                      'Personal portfolio link',
                      'LinkedIn / Scholar link (optional)',
                      'Sample video link (optional)',
                    ].map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <Check size={15} className="text-[#14B8A6] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => navigate('/register?next=/teach')}
                    rightIcon={<ArrowRight size={16} />}
                  >
                    Create Free Account
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => navigate('/login?next=/teach')}
                  >
                    I Already Have an Account
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Studio Capabilities — Clean Hairline Band */}
      <section className="bg-white dark:bg-card border-t border-slate-200/80 dark:border-border py-14 sm:py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-xl mb-10">
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#172554] dark:text-white tracking-tight m-0">
              Tools built for thoughtful educators
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 m-0 leading-relaxed">
              Focus on clear teaching. EduSphere handles video streaming, grading workflows, certificate issuance, and earnings records.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {studioTools.map((tool) => (
              <div
                key={tool.title}
                className="rounded-2xl bg-[#FAFBFD] dark:bg-slate-900/50 border border-slate-200/90 dark:border-border p-5 space-y-2.5"
              >
                <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#172554] dark:text-sky-300 flex items-center justify-center">
                  {tool.icon}
                </div>
                <h3 className="text-sm font-bold text-[#172554] dark:text-white m-0">
                  {tool.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed m-0">
                  {tool.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
