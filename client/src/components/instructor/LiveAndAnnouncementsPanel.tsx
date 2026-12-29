import React, { useEffect, useState } from 'react';
import {
  Video,
  Megaphone,
  Calendar,
  Clock,
  Play,
  Square,
  ExternalLink,
  Send,
  Radio,
} from 'lucide-react';
import { api } from '../../api';
import { ICourse, ILiveSession } from '../../types';
import { Badge, Button, Card, EmptyState } from '../ui';
import { useApp } from '../../context/AppContext';

interface LiveAndAnnouncementsPanelProps {
  courses: ICourse[];
  selectedCourseId?: string;
  onSelectCourse?: (courseId: string) => void;
  onNotify?: (opts: { title: string; description?: string; tone?: 'success' | 'error' | 'info' | 'warning' }) => void;
}

export const LiveAndAnnouncementsPanel: React.FC<LiveAndAnnouncementsPanelProps> = ({
  courses,
  selectedCourseId,
  onSelectCourse,
  onNotify,
}) => {
  const { setCurrentPage } = useApp();
  const [courseId, setCourseId] = useState<string>(selectedCourseId || courses[0]?.id || '');

  useEffect(() => {
    if (selectedCourseId) {
      setCourseId(selectedCourseId);
    } else if (!courseId && courses.length > 0) {
      setCourseId(courses[0].id);
    }
  }, [selectedCourseId, courses]);

  // Live Classroom scheduling state
  const [sessions, setSessions] = useState<ILiveSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');
  const [scheduledStartTime, setScheduledStartTime] = useState(() => {
    const dt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    dt.setMinutes(0, 0, 0);
    return dt.toISOString().slice(0, 16);
  });
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [initialStatus, setInitialStatus] = useState<'SCHEDULED' | 'LIVE'>('SCHEDULED');
  const [creatingSession, setCreatingSession] = useState(false);
  const [updatingSessionId, setUpdatingSessionId] = useState<string | null>(null);

  // Course Announcements state
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementContent, setAnnouncementContent] = useState('');
  const [postingAnnouncement, setPostingAnnouncement] = useState(false);

  const loadCourseData = async (targetId: string) => {
    if (!targetId) {
      setSessions([]);
      setAnnouncements([]);
      return;
    }
    setLoadingSessions(true);
    setLoadingAnnouncements(true);
    try {
      const [sessRes, annRes] = await Promise.all([
        typeof api.getLiveSessions === 'function'
          ? api.getLiveSessions({ courseId: targetId }).catch(() => ({ sessions: [] as ILiveSession[] }))
          : Promise.resolve({ sessions: [] as ILiveSession[] }),
        typeof api.getCourseAnnouncements === 'function'
          ? api.getCourseAnnouncements(targetId).catch(() => ({ announcements: [] as any[] }))
          : Promise.resolve({ announcements: [] as any[] }),
      ]);
      setSessions((sessRes?.sessions || []).filter((s) => s.courseId === targetId));
      setAnnouncements(annRes?.announcements || []);
    } finally {
      setLoadingSessions(false);
      setLoadingAnnouncements(false);
    }
  };

  useEffect(() => {
    void loadCourseData(courseId);
  }, [courseId]);

  const handleCourseChange = (nextId: string) => {
    setCourseId(nextId);
    onSelectCourse?.(nextId);
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseId) {
      onNotify?.({ title: 'Course required', description: 'Select or save a course first.', tone: 'error' });
      return;
    }
    if (sessionTitle.trim().length < 3) {
      onNotify?.({ title: 'Session title too short', description: 'Enter at least 3 characters.', tone: 'error' });
      return;
    }
    setCreatingSession(true);
    try {
      const isoStart = new Date(scheduledStartTime).toISOString();
      const res = await api.createLiveSession({
        courseId,
        title: sessionTitle.trim(),
        scheduledStartTime: isoStart,
        durationMinutes,
        status: initialStatus,
      });
      setSessions((prev) => [res.session, ...prev]);
      setSessionTitle('');
      onNotify?.({
        title: 'Live Classroom Scheduled',
        description: `"${res.session.title}" is now ${res.session.status.toLowerCase()}.`,
        tone: 'success',
      });
    } catch (err: any) {
      onNotify?.({
        title: 'Failed to schedule session',
        description: err?.message || 'Unable to create live session.',
        tone: 'error',
      });
    } finally {
      setCreatingSession(false);
    }
  };

  const handleUpdateSessionStatus = async (session: ILiveSession, nextStatus: 'LIVE' | 'CONCLUDED') => {
    setUpdatingSessionId(session.id);
    try {
      const res = await api.updateLiveSession(session.id, { status: nextStatus });
      setSessions((prev) => prev.map((s) => (s.id === session.id ? res.session : s)));
      onNotify?.({
        title: nextStatus === 'LIVE' ? 'Live Class Started' : 'Live Class Ended',
        description: session.title,
        tone: 'success',
      });
    } catch (err: any) {
      onNotify?.({
        title: 'Status update failed',
        description: err?.message || 'Unable to update session state.',
        tone: 'error',
      });
    } finally {
      setUpdatingSessionId(null);
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseId) {
      onNotify?.({ title: 'Course required', description: 'Select or save a course first.', tone: 'error' });
      return;
    }
    if (announcementTitle.trim().length < 2 || announcementContent.trim().length < 3) {
      onNotify?.({
        title: 'Announcement incomplete',
        description: 'Provide both a concise title and announcement message.',
        tone: 'error',
      });
      return;
    }
    setPostingAnnouncement(true);
    try {
      const res = await api.postCourseAnnouncement(
        courseId,
        announcementTitle.trim(),
        announcementContent.trim()
      );
      if (res?.announcement) {
        setAnnouncements((prev) => [res.announcement, ...prev]);
      }
      setAnnouncementTitle('');
      setAnnouncementContent('');
      onNotify?.({
        title: 'Announcement Published',
        description: 'Enrolled learners can view this update in Course Detail and Lesson Player.',
        tone: 'success',
      });
    } catch (err: any) {
      onNotify?.({
        title: 'Announcement failed',
        description: err?.message || 'Unable to publish course announcement.',
        tone: 'error',
      });
    } finally {
      setPostingAnnouncement(false);
    }
  };

  if (courses.length === 0) {
    return (
      <EmptyState
        icon={<Video className="w-8 h-8 text-muted-foreground" />}
        title="Save a Course Draft First"
        description="Save at least one authored course draft so you can schedule course-scoped live classrooms and publish learner announcements."
      />
    );
  }

  const inputCls =
    'w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 bg-card border border-border rounded-2xl p-5 shadow-xs">
        <div>
          <Badge variant="primary" size="sm" className="mb-1.5">
            Course-Scoped Communication &amp; Live Teaching
          </Badge>
          <h3 className="text-lg font-extrabold text-foreground m-0">
            Live Classrooms &amp; Course Announcements
          </h3>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 mb-0">
            Schedule WebRTC sessions and post announcements strictly to learners enrolled in your selected authored course.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label htmlFor="studio-live-course-select" className="block text-xs font-bold text-foreground mb-1.5">
            Target Authored Course
          </label>
          <select
            id="studio-live-course-select"
            value={courseId}
            onChange={(e) => handleCourseChange(e.target.value)}
            className={inputCls}
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Live Session Scheduler */}
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 flex items-center justify-center">
                <Video size={18} />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-foreground m-0">Schedule Live Classroom</h4>
                <p className="text-xs text-muted-foreground m-0">LiveKit WebRTC &amp; attendance audit</p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setCurrentPage('live-classroom')}
              icon={<ExternalLink size={13} />}
            >
              Open Lobby
            </Button>
          </div>

          <form onSubmit={handleCreateSession} className="space-y-3.5">
            <div>
              <label htmlFor="live-session-title" className="block text-xs font-bold text-foreground mb-1">
                Session Topic *
              </label>
              <input
                id="live-session-title"
                type="text"
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                placeholder="e.g. Week 3 Live Architecture Office Hours"
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label htmlFor="live-session-start" className="block text-xs font-bold text-foreground mb-1">
                  Start Time *
                </label>
                <input
                  id="live-session-start"
                  type="datetime-local"
                  value={scheduledStartTime}
                  onChange={(e) => setScheduledStartTime(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="live-session-duration" className="block text-xs font-bold text-foreground mb-1">
                  Duration (min)
                </label>
                <input
                  id="live-session-duration"
                  type="number"
                  min={5}
                  max={480}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Math.max(5, parseInt(e.target.value, 10) || 60))}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="live-session-status" className="block text-xs font-bold text-foreground mb-1">
                  Initial State
                </label>
                <select
                  id="live-session-status"
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value as 'SCHEDULED' | 'LIVE')}
                  className={inputCls}
                >
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="LIVE">Start Live Now</option>
                </select>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={creatingSession}
              icon={<Calendar size={14} />}
            >
              Schedule Live Session
            </Button>
          </form>

          <div className="border-t border-border pt-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Sessions for Selected Course ({sessions.length})
            </div>
            {loadingSessions ? (
              <p className="text-xs text-muted-foreground m-0">Loading live sessions...</p>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-muted-foreground m-0">
                No live sessions scheduled for this course yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {sessions.map((session) => (
                  <div
                    key={session.id}
                    className="rounded-xl border border-border bg-surface-subtle p-3.5 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge
                          variant={
                            session.status === 'LIVE'
                              ? 'verified'
                              : session.status === 'CONCLUDED'
                                ? 'neutral'
                                : 'primary'
                          }
                          size="sm"
                        >
                          {session.status === 'LIVE' && <Radio size={10} className="mr-1 animate-pulse" />}
                          {session.status}
                        </Badge>
                        <span className="text-xs font-bold text-foreground truncate">{session.title}</span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={11} />
                          {new Date(session.scheduledStartTime).toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} />
                          {session.durationMinutes} min
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {session.status === 'SCHEDULED' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          isLoading={updatingSessionId === session.id}
                          onClick={() => handleUpdateSessionStatus(session, 'LIVE')}
                          icon={<Play size={12} />}
                        >
                          Go Live
                        </Button>
                      )}
                      {session.status === 'LIVE' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          isLoading={updatingSessionId === session.id}
                          onClick={() => handleUpdateSessionStatus(session, 'CONCLUDED')}
                          icon={<Square size={12} />}
                        >
                          End Class
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Course Announcements Composer */}
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <Megaphone size={18} />
            </div>
            <div>
              <h4 className="text-base font-extrabold text-foreground m-0">Course Announcements</h4>
              <p className="text-xs text-muted-foreground m-0">Broadcast updates only to this course&apos;s learners</p>
            </div>
          </div>

          <form onSubmit={handlePostAnnouncement} className="space-y-3.5">
            <div>
              <label htmlFor="announcement-title" className="block text-xs font-bold text-foreground mb-1">
                Announcement Title *
              </label>
              <input
                id="announcement-title"
                type="text"
                value={announcementTitle}
                onChange={(e) => setAnnouncementTitle(e.target.value)}
                placeholder="e.g. Updated Lab Rubric & Live Q&A Schedule"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="announcement-content" className="block text-xs font-bold text-foreground mb-1">
                Message *
              </label>
              <textarea
                id="announcement-content"
                rows={3}
                value={announcementContent}
                onChange={(e) => setAnnouncementContent(e.target.value)}
                placeholder="Share important milestones, grading reminders, or study links with enrolled learners..."
                className="w-full px-3 py-2.5 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 resize-y min-h-[88px] placeholder:text-muted-foreground"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={postingAnnouncement}
              icon={<Send size={14} />}
            >
              Publish Announcement
            </Button>
          </form>

          <div className="border-t border-border pt-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Recent Announcements ({announcements.length})
            </div>
            {loadingAnnouncements ? (
              <p className="text-xs text-muted-foreground m-0">Loading announcements...</p>
            ) : announcements.length === 0 ? (
              <p className="text-xs text-muted-foreground m-0">
                No announcements posted for this course yet.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {announcements.map((ann: any) => (
                  <div
                    key={ann.id}
                    className="rounded-xl border border-border bg-surface-subtle p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-foreground">{ann.title}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {ann.createdAt ? new Date(ann.createdAt).toLocaleDateString() : ''}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed m-0">{ann.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
