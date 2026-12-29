import React, { useEffect, useState } from 'react';
import {
  Users,
  Award,
  TrendingUp,
  Star,
  BarChart3,
  BookOpen,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../api';
import { ICourse, IInstructorAnalyticsResponse } from '../../types';
import { formatCoursePrice } from '../../lib/utils';
import { Badge, Button, Card, EmptyState, ProgressBar, StatCard } from '../ui';

interface InstructorAnalyticsPanelProps {
  courses: ICourse[];
  onNotify?: (opts: { title: string; description?: string; tone?: 'success' | 'error' | 'info' | 'warning' }) => void;
}

export const InstructorAnalyticsPanel: React.FC<InstructorAnalyticsPanelProps> = ({
  courses,
  onNotify,
}) => {
  const [filterCourseId, setFilterCourseId] = useState<string>('');
  const [analytics, setAnalytics] = useState<IInstructorAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const loadAnalytics = async (targetCourseId?: string) => {
    if (typeof api.getInstructorAnalytics !== 'function') return;
    setLoading(true);
    try {
      const res = await api.getInstructorAnalytics(targetCourseId || undefined);
      setAnalytics(res);
    } catch (err: any) {
      onNotify?.({
        title: 'Analytics unavailable',
        description: err?.message || 'Unable to load course analytics.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics(filterCourseId);
  }, [filterCourseId]);

  const summary = analytics?.summary;
  const courseStats = analytics?.courseStats || [];
  const roster = analytics?.roster || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 bg-card border border-border rounded-2xl p-5 shadow-xs">
        <div>
          <Badge variant="primary" size="sm" className="mb-1.5">
            Course-Scoped Telemetry
          </Badge>
          <h2 className="text-xl font-extrabold text-foreground m-0">
            Learners &amp; Course Analytics
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 mb-0">
            Track enrollments, completion rates, and course-owned learner rosters without exposing unrelated platform PII.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-full sm:w-64">
            <label htmlFor="analytics-course-filter" className="block text-xs font-bold text-foreground mb-1">
              Filter by Authored Course
            </label>
            <select
              id="analytics-course-filter"
              value={filterCourseId}
              onChange={(e) => setFilterCourseId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">All My Authored Courses ({courses.length})</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="md"
            isLoading={loading}
            onClick={() => void loadAnalytics(filterCourseId)}
            icon={<RefreshCw size={14} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active Enrollments"
          value={summary?.activeEnrollments ?? 0}
          subtext={`Total records: ${summary?.totalEnrollments ?? 0}`}
          icon={<Users size={20} />}
          color="primary"
        />
        <StatCard
          label="Completion Rate"
          value={`${summary?.averageCompletionRatePct ?? 0}%`}
          subtext={`${summary?.completedEnrollments ?? 0} learners completed`}
          icon={<TrendingUp size={20} />}
          color="teal"
        />
        <StatCard
          label="Average Course Rating"
          value={summary?.averageRating ? `${summary.averageRating} ★` : 'No Ratings'}
          subtext={`${summary?.totalReviews ?? 0} verified reviews`}
          icon={<Star size={20} />}
          color="indigo"
        />
        <StatCard
          label="Published Courses"
          value={`${summary?.publishedCourses ?? 0} / ${summary?.totalCourses ?? courses.length}`}
          subtext={`${summary?.pendingReviewCourses ?? 0} pending review`}
          icon={<BookOpen size={20} />}
          color="primary"
        />
      </div>

      {/* Course Breakdown Table */}
      <Card className="p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <BarChart3 size={18} className="text-blue-700 dark:text-sky-400" />
          <h3 className="text-base font-extrabold text-foreground m-0">Per-Course Performance</h3>
        </div>

        {courseStats.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="w-7 h-7 text-muted-foreground" />}
            title="No Course Analytics Yet"
            description="Create or publish a course to inspect enrollment counts and completion progress here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-2.5 pr-4 font-bold">Course</th>
                  <th className="py-2.5 px-3 font-bold">Status</th>
                  <th className="py-2.5 px-3 font-bold">Pricing</th>
                  <th className="py-2.5 px-3 font-bold">Enrolled</th>
                  <th className="py-2.5 px-3 font-bold">Completed</th>
                  <th className="py-2.5 px-3 font-bold">Avg Progress</th>
                  <th className="py-2.5 pl-3 font-bold">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {courseStats.map((stat) => (
                  <tr key={stat.courseId} className="hover:bg-surface-subtle/60">
                    <td className="py-3 pr-4 font-bold text-foreground max-w-[260px] truncate">{stat.title}</td>
                    <td className="py-3 px-3">
                      <Badge
                        variant={
                          stat.isPublished
                            ? 'verified'
                            : stat.approvalStatus === 'REJECTED'
                              ? 'danger'
                              : stat.approvalStatus === 'PENDING_REVIEW'
                                ? 'primary'
                                : 'pending'
                        }
                        size="sm"
                      >
                        {stat.approvalStatus.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 font-semibold text-foreground">
                      {formatCoursePrice(stat)}
                    </td>
                    <td className="py-3 px-3 font-semibold text-foreground">{stat.enrollmentCount}</td>
                    <td className="py-3 px-3 text-muted-foreground">{stat.completedCount}</td>
                    <td className="py-3 px-3 min-w-[140px]">
                      <div className="flex items-center gap-2">
                        <ProgressBar value={stat.averageProgressPct} className="flex-1" />
                        <span className="text-xs font-bold text-foreground w-9 text-right">
                          {stat.averageProgressPct}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pl-3 text-muted-foreground">
                      {stat.ratingCount > 0 ? `${stat.rating.toFixed(1)} (${stat.ratingCount})` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Course-Scoped Learner Roster */}
      <Card className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Users size={18} className="text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-base font-extrabold text-foreground m-0">
              Course-Scoped Learner Roster ({roster.length})
            </h3>
          </div>
          <span className="text-xs text-muted-foreground">
            Privacy notice: scoped strictly to enrolled learners in your courses (personal emails redacted).
          </span>
        </div>

        {roster.length === 0 ? (
          <EmptyState
            icon={<Users className="w-7 h-7 text-muted-foreground" />}
            title="No Enrolled Learners Yet"
            description="When learners enroll in your authored courses, their progress and completion statuses will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-2.5 pr-4 font-bold">Learner</th>
                  <th className="py-2.5 px-3 font-bold">Course</th>
                  <th className="py-2.5 px-3 font-bold">Status</th>
                  <th className="py-2.5 px-3 font-bold">Progress</th>
                  <th className="py-2.5 px-3 font-bold">Enrolled</th>
                  <th className="py-2.5 pl-3 font-bold">Credential</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {roster.map((row) => (
                  <tr key={row.enrollmentId} className="hover:bg-surface-subtle/60">
                    <td className="py-3 pr-4 font-bold text-foreground">{row.learnerName}</td>
                    <td className="py-3 px-3 text-muted-foreground max-w-[240px] truncate">{row.courseTitle}</td>
                    <td className="py-3 px-3">
                      <Badge
                        variant={
                          row.status === 'COMPLETED'
                            ? 'verified'
                            : row.status === 'REFUNDED' || row.status === 'CANCELLED'
                              ? 'danger'
                              : 'primary'
                        }
                        size="sm"
                      >
                        {row.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 min-w-[140px]">
                      <div className="flex items-center gap-2">
                        <ProgressBar value={row.progressPercentage} className="flex-1" />
                        <span className="text-xs font-bold text-foreground w-9 text-right">
                          {row.progressPercentage}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-muted-foreground">
                      {row.enrolledAt ? new Date(row.enrolledAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3 pl-3">
                      {row.certificateId ? (
                        <Badge variant="verified" size="sm">
                          <Award size={11} className="mr-1" /> Issued
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">In Progress</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
