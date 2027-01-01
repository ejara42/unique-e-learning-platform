import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  DollarSign,
  GraduationCap,
  Layers,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { InstructorApplicationCard } from '../components/instructor/InstructorApplicationCard';
import { Button, TextReveal } from '../components/ui';

export const TeachPage: React.FC = () => {
  const { currentUser, setCurrentPage } = useApp();

  const hasInstructorAccess = Boolean(
    currentUser?.activeRole === 'INSTRUCTOR' ||
      currentUser?.authorizedRoles?.includes('INSTRUCTOR')
  );

  const steps = [
    {
      num: '01',
      title: 'Apply in Minutes',
      desc: 'Create one EduSphere account and share your headline, bio, and teaching expertise. No separate instructor account needed.',
      icon: <ShieldCheck size={20} className="text-[#2563EB] dark:text-sky-400" />,
    },
    {
      num: '02',
      title: 'Build Your Course',
      desc: 'Upload recorded lessons, readings, quizzes, assignments, and configure certificate requirements in Instructor Studio.',
      icon: <Layers size={20} className="text-[#14B8A6] dark:text-teal-300" />,
    },
    {
      num: '03',
      title: 'Publish & Teach Worldwide',
      desc: 'Once approved by platform administrators, your course goes live on the marketplace—keep learning and teaching from one account.',
      icon: <DollarSign size={20} className="text-[#2563EB] dark:text-sky-400" />,
    },
  ];

  const benefits = [
    { icon: <Video size={18} />, title: 'HLS Video & Live Classrooms', text: 'Deliver recorded courses and real-time LiveKit lectures seamlessly.' },
    { icon: <BookOpen size={18} />, title: 'Excel / CSV Exam Import', text: 'Upload full question banks and configure graded quizzes or final exams.' },
    { icon: <Award size={18} />, title: 'Verifiable Certificates', text: 'Automatically issue QR-verified PDF diplomas with LinkedIn sharing.' },
    { icon: <DollarSign size={18} />, title: 'Transparent Earnings Ledger', text: 'Track enrollments, clearances, and payouts in one Instructor Studio.' },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Hero Banner */}
      <section className="relative overflow-hidden hero-navy-aurora border-b border-white/10 py-14 sm:py-20 px-4 sm:px-6 lg:px-8">
        <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern opacity-20 pointer-events-none" />
        <div className="relative z-10 max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-sky-100 text-xs font-bold uppercase tracking-wider">
              <GraduationCap size={14} className="text-[#14B8A6]" />
              <span>Teach on EduSphere</span>
            </span>

            <TextReveal
              as="h1"
              inView={false}
              delay={0.05}
              duration={0.6}
              className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-[1.1] m-0"
            >
              Turn Your Expertise Into an Online Course
            </TextReveal>

            <p className="text-sm sm:text-base text-sky-100/90 max-w-xl leading-relaxed m-0">
              Join EduSphere with a single unified account—just like Udemy and Coursera. Learn from courses and teach your own from the exact same account, with zero mode switching.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {hasInstructorAccess ? (
                <Button
                  variant="teal"
                  size="lg"
                  onClick={() => setCurrentPage('teacher-studio')}
                  rightIcon={<ArrowRight size={16} />}
                >
                  Open Instructor Studio
                </Button>
              ) : !currentUser ? (
                <>
                  <Button
                    variant="teal"
                    size="lg"
                    onClick={() => setCurrentPage('register')}
                    rightIcon={<ArrowRight size={16} />}
                  >
                    Create Account &amp; Apply
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => setCurrentPage('login')}
                  >
                    Sign In to Apply
                  </Button>
                </>
              ) : (
                <Button
                  variant="teal"
                  size="lg"
                  onClick={() => {
                    document.getElementById('instructor-application-section')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  rightIcon={<ArrowRight size={16} />}
                >
                  Start Instructor Application
                </Button>
              )}
            </div>
          </div>

          <motion.div
            id="instructor-application-section"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-5"
          >
            {currentUser ? (
              <InstructorApplicationCard />
            ) : (
              <div className="rounded-3xl bg-white dark:bg-card text-foreground border border-[#DCE8F8] dark:border-border p-6 sm:p-7 shadow-2xl space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#172554] text-white flex items-center justify-center">
                  <GraduationCap size={24} />
                </div>
                <h2 className="text-xl font-extrabold text-[#172554] dark:text-white m-0">
                  Ready to Apply as an Instructor?
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed m-0">
                  Every account starts as a standard EduSphere account. Sign up or sign in first, then submit your short teaching application right here on this page.
                </p>
                <ul className="space-y-2 list-none p-0 m-0 text-xs font-medium text-foreground">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-[#14B8A6] shrink-0" />
                    <span>One account for both learning &amp; teaching</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-[#14B8A6] shrink-0" />
                    <span>Fast administrator review &amp; feedback</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-[#14B8A6] shrink-0" />
                    <span>Keep all your courses &amp; certificates together</span>
                  </li>
                </ul>
                <Button
                  variant="primary"
                  size="md"
                  className="w-full"
                  onClick={() => setCurrentPage('register')}
                  rightIcon={<ArrowRight size={15} />}
                >
                  Get Started Free
                </Button>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-b border-border bg-white dark:bg-background">
        <div className="max-w-[1200px] mx-auto">
          <div className="mb-9">
            <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#14B8A6]">
              Simple Process
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#172554] dark:text-white mt-1 m-0">
              How to Start Teaching on EduSphere
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {steps.map((step) => (
              <div
                key={step.num}
                className="rounded-2xl bg-[#F8FAFC] dark:bg-card border border-[#DCE8F8] dark:border-border p-6 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-[#DCE8F8] dark:border-slate-700 flex items-center justify-center">
                    {step.icon}
                  </div>
                  <span className="font-serif italic text-2xl font-bold text-[#CBD5E1] dark:text-slate-600">
                    {step.num}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#172554] dark:text-white m-0">
                  {step.title}
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed m-0">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tools Built for Instructors */}
      <section className="py-14 sm:py-16 px-4 sm:px-6 lg:px-8 bg-[#F8FAFC] dark:bg-slate-900/40">
        <div className="max-w-[1200px] mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#172554] dark:text-white mb-8 m-0">
            Everything You Need in One Studio
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {benefits.map((b) => (
              <div
                key={b.title}
                className="rounded-2xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border p-5 space-y-2.5 shadow-xs"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-[#2563EB] dark:text-sky-400 flex items-center justify-center">
                  {b.icon}
                </div>
                <h3 className="text-sm font-bold text-[#172554] dark:text-white m-0">{b.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed m-0">{b.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
