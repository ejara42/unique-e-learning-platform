import React from 'react';
import { BookOpen, Sparkles } from 'lucide-react';
import { CourseCatalog } from '../components/catalog/CourseCatalog';
import { AuroraBackground, Breadcrumbs, TextReveal } from '../components/ui';
import { useApp } from '../context/AppContext';

export const CourseCatalogPage: React.FC = () => {
  const { setCurrentPage, openCourse } = useApp();

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <AuroraBackground variant="hero" showGrid className="border-b border-white/10 py-10 sm:py-14 px-4 sm:px-6 lg:px-8">
        <div className="relative z-10 max-w-[1240px] mx-auto">
          <div className="[&_a]:text-sky-200 [&_button]:text-sky-200 [&_span]:text-slate-300">
            <Breadcrumbs
              items={[
                { label: 'Home', onClick: () => setCurrentPage('landing') },
                { label: 'Course Marketplace' },
              ]}
            />
          </div>
          <div className="mt-4 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-sky-300/30 text-sky-100 text-xs font-bold uppercase tracking-wider mb-3">
              <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
              EduSphere Marketplace
            </span>
            <TextReveal
              as="h1"
              inView={false}
              delay={0.05}
              duration={0.9}
              className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight m-0"
            >
              Explore Courses &amp; Learning Programs
            </TextReveal>
            <p className="mt-2.5 text-sm sm:text-base text-sky-100/85 leading-relaxed">
              Browse instructor-led courses across technology, sciences, business, and applied skills — learn at your own pace and earn verifiable certificates.
            </p>
          </div>
        </div>
      </AuroraBackground>

      <div className="bg-[#F0F7FF] dark:bg-slate-900/40 flex-1">
        <CourseCatalog
          onSelectCourse={openCourse}
          title="All Published Courses"
          subtitle="Filter by category, difficulty, price tier, or minimum rating."
          className="py-10 sm:py-12"
        />
      </div>
    </div>
  );
};
