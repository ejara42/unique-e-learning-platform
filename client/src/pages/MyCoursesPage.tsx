import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { IEnrollment } from '../types';
import { cn } from '../lib/utils';
import { EmptyState, Button, Badge, LoadingState, ErrorState } from '../components/ui';
import { BookOpen, Play, Award, Compass, Search } from 'lucide-react';
import { isDisallowedPrimaryCourse } from '../lib/courseScope';

export const MyCoursesPage: React.FC = () => {
  const { currentUser, openCourse, openVerification, setCurrentPage } = useApp();
  const [enrollments, setEnrollments] = useState<IEnrollment[]>([]);
  const [activeTab, setActiveTab] = useState<'all' | 'completed' | 'in-progress'>('all');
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
    <div className="flex flex-col md:flex-row min-h-screen bg-slate-50 text-slate-900">
      <Sidebar />

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px]">
        {/* Page Header */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="flex flex-wrap justify-between items-center gap-4 mb-6 p-6 sm:p-7 rounded-3xl border border-slate-200/85 bg-gradient-to-br from-white via-blue-50/35 to-indigo-50/45 shadow-soft"
        >
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200/70 text-blue-700 text-xs font-bold uppercase tracking-wider mb-2">
              <BookOpen size={13} />
              <span>Learning Portfolio</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight m-0">
              My Enrollments &amp; Learning Path
            </h1>
            <p className="text-slate-600 text-sm mt-1 m-0">
              Track courseware progress, resume active lessons, and view earned verifiable certificates.
            </p>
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

        {/* Tab & Search Filter Bar */}
        <div className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-wrap justify-between items-center gap-3.5 mb-6 shadow-xs">
          {/* Segmented Filter Tabs */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={cn(
                'px-3.5 py-2 rounded-xl border text-xs sm:text-sm transition-all cursor-pointer',
                activeTab === 'all'
                  ? 'border-transparent bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-semibold'
              )}
            >
              All Enrolled ({enrollments.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('in-progress')}
              className={cn(
                'px-3.5 py-2 rounded-xl border text-xs sm:text-sm transition-all cursor-pointer',
                activeTab === 'in-progress'
                  ? 'border-transparent bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-semibold'
              )}
            >
              In Progress ({inProgressList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('completed')}
              className={cn(
                'px-3.5 py-2 rounded-xl border text-xs sm:text-sm transition-all cursor-pointer',
                activeTab === 'completed'
                  ? 'border-transparent bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-semibold'
              )}
            >
              Completed ({completedList.length})
            </button>
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-72">
            <Search size={15} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by course title..."
              className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 placeholder:text-slate-400"
            />
          </div>
        </div>

        {/* Course Cards List */}
        <div className="flex flex-col gap-3.5">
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
              icon={<BookOpen size={32} className="text-blue-700" />}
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
          ) : (
            filteredList.map((enr) => {
              const course = enr.course;
              if (!course) return null;
              const isCompleted = enr.status === 'COMPLETED' || enr.progressPercentage === 100;
              const pct = Math.min(100, Math.max(0, enr.progressPercentage || 0));

              return (
                <div
                  key={enr.id}
                  className="bg-white border border-slate-200/90 hover:border-blue-300/80 hover:shadow-elevated rounded-2xl px-5 py-4 flex flex-wrap items-center gap-4 shadow-soft transition-all"
                >
                  {/* Course Thumbnail */}
                  {course.thumbnailUrl && (
                    <img
                      src={course.thumbnailUrl}
                      alt=""
                      className="w-28 h-[72px] rounded-xl object-cover shrink-0 border border-slate-200"
                    />
                  )}

                  {/* Course Details & Progress */}
                  <div className="flex-1 min-w-[240px]">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">
                        {course.category}
                      </span>
                      {isCompleted && (
                        <Badge variant="verified" size="sm">
                          Completed
                        </Badge>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-950 m-0 mb-2 leading-snug">
                      {course.title}
                    </h3>

                    <div className="max-w-sm">
                      <div className="flex justify-between text-xs font-semibold text-slate-500 mb-1">
                        <span>Progress</span>
                        <span>{pct}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={cn(
                            'h-full rounded-full transition-all duration-300',
                            isCompleted ? 'bg-emerald-500' : 'bg-blue-600'
                          )}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Actions Area */}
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
              );
            })
          )}
        </div>
      </main>
    </div>
  );
};
