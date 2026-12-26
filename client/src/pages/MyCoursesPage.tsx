import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { IEnrollment } from '../types';
import { cn } from '../lib/utils';
import { EmptyState, Button, Badge, LoadingState, ErrorState, Breadcrumbs, ProgressBar, Tabs, TextReveal, StaggerReveal, StaggerItem } from '../components/ui';
import { BookOpen, Play, Award, Compass, Search, LayoutGrid, List } from 'lucide-react';
import { isDisallowedPrimaryCourse } from '../lib/courseScope';

export const MyCoursesPage: React.FC = () => {
  const { currentUser, openCourse, openVerification, setCurrentPage } = useApp();
  const [enrollments, setEnrollments] = useState<IEnrollment[]>([]);
  const [activeTab, setActiveTab] = useState<'all' | 'completed' | 'in-progress'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  const loadEnrollments = async () => {
    setIsLoading(true);
    setLoadError(null);
    setIsAuthError(false);

    try {
      const response = await api.getMyCourses();
      setEnrollments(
        (response.enrollments || []).filter(
          (enr) => !enr.course || !isDisallowedPrimaryCourse(enr.course)
        )
      );
    } catch (error: any) {
      setEnrollments([]);
      const authFailed =
        error?.status === 401 ||
        error?.code === 'UNAUTHORIZED' ||
        error?.message?.toLowerCase().includes('token') ||
        error?.message?.toLowerCase().includes('unauthorized');
      setIsAuthError(authFailed);
      setLoadError(
        authFailed
          ? 'Your session has expired or requires authentication. Please sign in to view your enrolled courses.'
          : (error?.message || 'Unable to load your course enrollments right now.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.activeRole === 'INSTRUCTOR') {
      setCurrentPage('teacher-studio');
      return;
    }
    loadEnrollments();
  }, [currentUser, setCurrentPage]);

  const completedList = enrollments.filter((e) => e.status === 'COMPLETED' || e.progressPercentage === 100);
  const inProgressList = enrollments.filter((e) => e.status !== 'COMPLETED' && (e.progressPercentage || 0) < 100);

  const baseList =
    activeTab === 'completed' ? completedList : activeTab === 'in-progress' ? inProgressList : enrollments;

  const filteredList = searchQuery.trim()
    ? baseList.filter((e) => e.course?.title?.toLowerCase().includes(searchQuery.toLowerCase()))
    : baseList;

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background text-foreground transition-colors duration-200">
      <Sidebar />

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px]">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: () => setCurrentPage('learner-dashboard') },
            { label: 'My Enrollments' },
          ]}
        />
        {/* Page Header */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap justify-between items-center gap-4 mb-6 p-6 sm:p-7 rounded-2xl border border-border border-l-4 border-l-blue-600 ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] bg-card shadow-xs"
        >
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/30 text-blue-700 dark:text-sky-300 text-xs font-bold uppercase tracking-wider mb-2">
              <BookOpen size={13} />
              <span>Learning Portfolio</span>
            </div>
            <TextReveal
              as="h1"
              inView={false}
              delay={0.08}
              duration={1.15}
              className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight m-0"
            >
              My Enrollments &amp; Learning Path
            </TextReveal>
            <TextReveal
              as="p"
              inView={false}
              delay={0.22}
              duration={1.05}
              className="text-muted-foreground text-sm mt-1 m-0"
            >
              Track courseware progress, resume active lessons, and view earned verifiable certificates.
            </TextReveal>
          </div>

          <Button
            variant="secondary"
            size="md"
            onClick={() => setCurrentPage('landing')}
            icon={<Compass size={15} />}
          >
            Explore Catalog
          </Button>
        </motion.div>

        {/* Tab, View Toggle & Search Filter Bar */}
        <div className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-wrap justify-between items-center gap-3.5 mb-6 shadow-xs">
          <Tabs
            variant="segmented"
            size="sm"
            activeTab={activeTab}
            onChange={(id) => setActiveTab(id as 'all' | 'in-progress' | 'completed')}
            ariaLabel="Filter enrolled courses"
            tabs={[
              { id: 'all', label: 'All Enrolled', count: enrollments.length },
              { id: 'in-progress', label: 'In Progress', count: inProgressList.length },
              { id: 'completed', label: 'Completed', count: completedList.length },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {/* Search Box */}
            <div className="relative flex-1 sm:w-64">
              <Search size={15} className="text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by course title..."
                className="w-full h-10 pl-10 pr-3 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-4 focus:ring-blue-500/10 placeholder:text-muted-foreground"
              />
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-muted border border-border">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                className={cn(
                  'p-1.5 rounded-lg transition-colors cursor-pointer',
                  viewMode === 'grid' ? 'bg-card text-blue-700 dark:text-sky-300 shadow-xs' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                className={cn(
                  'p-1.5 rounded-lg transition-colors cursor-pointer',
                  viewMode === 'list' ? 'bg-card text-blue-700 dark:text-sky-300 shadow-xs' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <List size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Course Cards Grid / List */}
        <div>
          {isLoading ? (
            <LoadingState message="Loading your learning path…" rows={2} />
          ) : loadError ? (
            <ErrorState
              title={isAuthError ? 'Session Expired' : 'Unable to load your courses'}
              message={loadError}
              onRetry={!currentUser || isAuthError ? () => setCurrentPage('login') : loadEnrollments}
              retryLabel={!currentUser || isAuthError ? 'Sign In Again' : 'Refresh courses'}
            />
          ) : filteredList.length === 0 ? (
            <EmptyState
              icon={<BookOpen size={32} className="text-blue-700 dark:text-sky-400" />}
              title={searchQuery ? 'No matching courses found' : 'No courses in this view'}
              description={
                searchQuery
                  ? `No enrolled courses match "${searchQuery}". Try a different keyword.`
                  : 'Browse our catalog to enroll in foundational or accredited courses.'
              }
              actionText="Browse Course Catalog"
              onAction={() => setCurrentPage('landing')}
              actionIcon={<Compass size={15} />}
            />
          ) : viewMode === 'grid' ? (
            <StaggerReveal className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5" staggerDelay={0.14}>
              {filteredList.map((enr, idx) => {
                const course = enr.course;
                if (!course) return null;
                const isCompleted = enr.status === 'COMPLETED' || enr.progressPercentage === 100;
                const pct = Math.min(100, Math.max(0, enr.progressPercentage || 0));

                return (
                  <StaggerItem key={enr.id} index={idx} className="h-full">
                    <div className="h-full bg-card border border-border hover:border-blue-300/80 dark:hover:border-sky-500/40 card-hover-lift rounded-2xl overflow-hidden shadow-xs flex flex-col justify-between">
                      <div>
                        <div className="relative h-40 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 border-b border-border overflow-hidden">
                          {course.thumbnailUrl ? (
                            <img src={course.thumbnailUrl} alt={course.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-sky-300/80">
                              <BookOpen size={36} />
                            </div>
                          )}
                          <div className="absolute top-3 left-3 flex items-center gap-1.5">
                            <Badge variant={isCompleted ? 'verified' : 'primary'} size="sm">
                              {isCompleted ? 'Completed' : `${pct}% Complete`}
                            </Badge>
                          </div>
                        </div>

                        <div className="p-5 space-y-3">
                          <div className="text-[11px] font-extrabold text-blue-700 dark:text-sky-400 uppercase tracking-wider">
                            {course.category}
                          </div>
                          <h3 className="text-base font-bold text-foreground m-0 leading-snug line-clamp-2">
                            {course.title}
                          </h3>
                          {course.institutionName && (
                            <div className="text-xs text-muted-foreground truncate">
                              {course.institutionName}
                            </div>
                          )}
                          <ProgressBar
                            value={pct}
                            label="Curriculum Progress"
                            showValue
                            size="sm"
                            tone={isCompleted ? 'emerald' : 'gradient'}
                          />
                        </div>
                      </div>

                      <div className="px-5 py-3.5 bg-surface-subtle/60 border-t border-border flex items-center justify-end gap-2">
                        {isCompleted ? (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openVerification(enr.certificateId || '')}
                              icon={<Award size={14} />}
                            >
                              Certificate
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => openCourse(course.id)}
                            >
                              Review Syllabus
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => openCourse(course.id)}
                            icon={<Play size={14} />}
                            className="w-full"
                          >
                            Continue Course
                          </Button>
                        )}
                      </div>
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerReveal>
          ) : (
            <StaggerReveal className="flex flex-col gap-3.5" staggerDelay={0.14}>
              {filteredList.map((enr, idx) => {
                const course = enr.course;
                if (!course) return null;
                const isCompleted = enr.status === 'COMPLETED' || enr.progressPercentage === 100;
                const pct = Math.min(100, Math.max(0, enr.progressPercentage || 0));

                return (
                  <StaggerItem key={enr.id} index={idx}>
                    <div
                      className="bg-card border border-border hover:border-blue-300/80 dark:hover:border-sky-500/40 card-hover-lift rounded-2xl px-5 py-4 flex flex-wrap items-center gap-4 shadow-soft"
                    >
                    {course.thumbnailUrl && (
                      <img
                        src={course.thumbnailUrl}
                        alt=""
                        className="w-28 h-[72px] rounded-xl object-cover shrink-0 border border-border"
                      />
                    )}

                    <div className="flex-1 min-w-[240px]">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-bold text-blue-700 dark:text-sky-400 uppercase tracking-wider">
                          {course.category}
                        </span>
                        {isCompleted && (
                          <Badge variant="verified" size="sm">
                            Completed
                          </Badge>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-foreground m-0 mb-2 leading-snug">
                        {course.title}
                      </h3>

                      <div className="max-w-sm">
                        <ProgressBar
                          value={pct}
                          label="Progress"
                          showValue
                          size="sm"
                          tone={isCompleted ? 'emerald' : 'primary'}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                      {isCompleted ? (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openVerification(enr.certificateId || '')}
                            icon={<Award size={14} />}
                          >
                            Certificate
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openCourse(course.id)}
                          >
                            Review Syllabus
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="primary"
                          size="md"
                          onClick={() => openCourse(course.id)}
                          icon={<Play size={14} />}
                        >
                          Continue Course
                        </Button>
                      )}
                    </div>
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerReveal>
          )}
        </div>
      </main>
    </div>
  );
};
