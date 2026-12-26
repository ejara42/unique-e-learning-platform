import React, { useState, useEffect } from 'react';
import { RefreshCw, Link2, CheckCircle2, AlertCircle, BookOpen, Unlink } from 'lucide-react';
import { api } from '../../api';
import { Button } from '../ui';

interface GoogleClassroomImportTabProps {
  onCourseImported?: (course: any) => void;
}

export const GoogleClassroomImportTab: React.FC<GoogleClassroomImportTabProps> = ({
  onCourseImported,
}) => {
  const [status, setStatus] = useState<{
    configured: boolean;
    connected: boolean;
    email?: string;
  } | null>(null);
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadStatusAndCourses = async () => {
    if (typeof api.getGoogleClassroomStatus !== 'function') return;
    setLoading(true);
    setMessage(null);
    try {
      const st = await api.getGoogleClassroomStatus();
      setStatus(st);
      if (st.configured && st.connected && typeof api.getGoogleClassroomCourses === 'function') {
        const res = await api.getGoogleClassroomCourses();
        setCourses(res.courses || []);
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Unable to inspect Google Classroom status.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatusAndCourses();
  }, []);

  const handleConnect = async () => {
    setMessage(null);
    try {
      const { authUrl } = await api.getGoogleClassroomAuthUrl();
      if (authUrl) {
        window.location.href = authUrl;
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Failed to initiate Google Classroom OAuth.' });
    }
  };

  const handleImportCourse = async (classroomId: string) => {
    setImportingId(classroomId);
    setMessage(null);
    try {
      const res = await api.importGoogleClassroomCourse({ classroomId });
      setMessage({ type: 'success', text: res.message || 'Coursework imported into EduSphere.' });
      onCourseImported?.(res.course);
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Failed to import Google Classroom course.' });
    } finally {
      setImportingId(null);
    }
  };

  const handleDisconnect = async () => {
    await api.disconnectGoogleClassroom();
    setCourses([]);
    await loadStatusAndCourses();
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-surface-subtle border border-border flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-extrabold text-foreground">Google Classroom Coursework Sync</h4>
          <p className="text-xs text-muted-foreground mt-0.5">
            Import active Google Classroom courses and assignments into EduSphere modules via OAuth 2.0.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {status?.connected && (
            <Button type="button" size="sm" variant="secondary" onClick={handleDisconnect} icon={<Unlink size={13} />}>
              Disconnect
            </Button>
          )}
          <Button type="button" size="sm" variant="secondary" onClick={loadStatusAndCourses} icon={<RefreshCw size={13} />}>
            Refresh
          </Button>
        </div>
      </div>

      {message && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            message.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300'
          }`}
        >
          {message.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{message.text}</span>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-xs text-muted-foreground">Checking Google Classroom connection...</div>
      ) : !status?.configured ? (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 space-y-1">
          <div className="font-bold">Google OAuth credentials required on server</div>
          <p>
            Configure <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in the backend environment to enable live Google Classroom import.
          </p>
        </div>
      ) : !status.connected ? (
        <div className="p-6 rounded-xl border border-border bg-surface-subtle/50 text-center space-y-3">
          <p className="text-xs text-muted-foreground">
            Sign in with your Google Workspace for Education account to list your active Classroom courses.
          </p>
          <Button type="button" onClick={handleConnect} icon={<Link2 size={14} />}>
            Connect Google Classroom Account
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
            Connected as {status.email || 'Google Educator'} ({courses.length} active courses)
          </div>
          {courses.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">No active Google Classroom courses found for this account.</p>
          ) : (
            <div className="divide-y divide-border border border-border rounded-xl overflow-hidden">
              {courses.map(course => (
                <div key={course.id} className="p-3 bg-card flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-foreground flex items-center gap-1.5 truncate">
                      <BookOpen size={13} className="text-blue-600 dark:text-sky-400 shrink-0" />
                      {course.name}
                    </div>
                    {course.section && <div className="text-[11px] text-muted-foreground">{course.section}</div>}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={importingId === course.id}
                    onClick={() => handleImportCourse(course.id)}
                  >
                    {importingId === course.id ? 'Importing...' : 'Import Syllabus'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
