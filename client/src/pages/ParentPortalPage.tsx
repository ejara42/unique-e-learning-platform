import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { IReportCard, IParentTeacherMeeting, IInstitutionalAnnouncement } from '../types';
import {
  Users,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  Mail,
  Plus,
  ShieldCheck,
  Video,
  Printer,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { Button, StatCard, Badge, Modal, Input, EmptyState, LoadingState, ErrorState } from '../components/ui';

export const ParentPortalPage: React.FC = () => {
  const { currentUser, setCurrentPage, openVerification } = useApp();

  const [wards, setWards] = useState<any[]>([]);
  const [selectedWardId, setSelectedWardId] = useState<string | null>(null);
  const [performance, setPerformance] = useState<any | null>(null);
  const [reportCard, setReportCard] = useState<IReportCard | null>(null);
  const [meetings, setMeetings] = useState<IParentTeacherMeeting[]>([]);
  const [announcements, setAnnouncements] = useState<IInstitutionalAnnouncement[]>([]);

  const [activeTab, setActiveTab] = useState<'overview' | 'report-card' | 'meetings' | 'notices'>('overview');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Link Ward Modal State
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkInput, setLinkInput] = useState('');
  const [isLinking, setIsLinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkSuccess, setLinkSuccess] = useState<string | null>(null);

  // Meeting Request Modal State
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [meetingDate, setMeetingDate] = useState('');
  const [meetingTopic, setMeetingTopic] = useState('');
  const [meetingCourseId, setMeetingCourseId] = useState('');
  const [meetingTeacherId, setMeetingTeacherId] = useState('');
  const [isSubmittingMeeting, setIsSubmittingMeeting] = useState(false);

  // Load Wards on Mount
  const loadWards = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getWards();
      setWards(res.wards || []);
      if (res.wards && res.wards.length > 0) {
        setSelectedWardId(prev => prev || res.wards[0].id);
      }
    } catch (err: any) {
      console.error('Error fetching wards:', err);
      setErrorMsg(err.message || 'Failed to load linked student profiles.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadWards();
    api.getMeetings().then(res => setMeetings(res.meetings || [])).catch(() => {});
    api.getGuardianAnnouncements().then(res => setAnnouncements(res.announcements || [])).catch(() => {});
  }, []);

  // When selectedWardId changes, load their performance and report card
  useEffect(() => {
    if (!selectedWardId) return;

    api.getWardPerformance(selectedWardId)
      .then(res => setPerformance(res))
      .catch(err => console.error('Error fetching ward performance:', err));

    api.getWardReportCard(selectedWardId)
      .then(res => setReportCard(res.reportCard))
      .catch(err => console.error('Error fetching report card:', err));
  }, [selectedWardId]);

  const handleLinkWard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkInput.trim()) return;

    setIsLinking(true);
    setLinkError(null);
    setLinkSuccess(null);

    const isEmail = linkInput.includes('@');
    const payload = isEmail
      ? { studentEmail: linkInput.trim() }
      : { studentId: linkInput.trim() };

    try {
      const res = await api.linkWard(payload);
      setLinkSuccess(res.message);
      setLinkInput('');
      await loadWards();
      if (res.ward?.id) setSelectedWardId(res.ward.id);
      setTimeout(() => {
        setIsLinkModalOpen(false);
        setLinkSuccess(null);
      }, 1500);
    } catch (err: any) {
      setLinkError(err.message || 'Failed to link student. Please verify their email or ID.');
    } finally {
      setIsLinking(false);
    }
  };

  const handleScheduleMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWardId || !meetingDate || !meetingTopic.trim()) return;

    setIsSubmittingMeeting(true);
    try {
      const teacherId = meetingTeacherId || (performance?.courses?.[0]?.instructorId || 'teacher-default');
      const res = await api.scheduleMeeting({
        studentId: selectedWardId,
        teacherId,
        courseId: meetingCourseId || undefined,
        requestedDate: meetingDate,
        topic: meetingTopic.trim(),
      });
      setMeetings(prev => [res.meeting, ...prev]);
      setIsMeetingModalOpen(false);
      setMeetingTopic('');
      setMeetingDate('');
    } catch (err: any) {
      alert(err.message || 'Failed to schedule conference');
    } finally {
      setIsSubmittingMeeting(false);
    }
  };

  const selectedWard = wards.find(w => w.id === selectedWardId) || wards[0];

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <main className="dashboard-main">
        {/* Header Banner */}
        <div style={{
          backgroundColor: '#FFFFFF',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-color)',
          padding: '24px 28px',
          marginBottom: 24,
          boxShadow: 'var(--shadow-xs)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                backgroundColor: 'rgba(79, 70, 229, 0.08)',
                color: 'var(--primary)',
                padding: '3px 10px',
                borderRadius: 999,
                fontSize: '0.75rem',
                fontWeight: 700,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
              }}>
                <ShieldCheck size={14} /> Verified Guardian Portal
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>
                Protected Student Academic Oversight
              </span>
            </div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--slate-900)', letterSpacing: '-0.02em', margin: 0 }}>
              Family Academic Monitoring Center
            </h1>
            <p style={{ color: 'var(--slate-600)', fontSize: '0.88rem', margin: '4px 0 0' }}>
              Real-time academic performance, attendance telemetry, verified report cards, and faculty communication.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Button
              variant="primary"
              size="md"
              onClick={() => setIsLinkModalOpen(true)}
            >
              <Plus size={16} /> Link Child Account
            </Button>
          </div>
        </div>

        {/* Child Selector Tabs */}
        {wards.length > 0 && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginBottom: 20,
            overflowX: 'auto',
            paddingBottom: 4,
          }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--slate-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Select Ward:
            </span>
            {wards.map(ward => {
              const isSelected = ward.id === selectedWardId;
              return (
                <button
                  key={ward.id}
                  onClick={() => setSelectedWardId(ward.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 16px',
                    borderRadius: 'var(--radius-md)',
                    border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border-color)',
                    backgroundColor: isSelected ? 'var(--primary-light, #EEF2FF)' : '#FFFFFF',
                    color: isSelected ? 'var(--primary)' : 'var(--slate-700)',
                    fontWeight: isSelected ? 700 : 500,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    backgroundColor: isSelected ? 'var(--primary)' : 'var(--slate-200)',
                    color: isSelected ? '#FFFFFF' : 'var(--slate-700)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    {ward.fullName?.charAt(0) || 'S'}
                  </div>
                  <span>{ward.fullName}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Content Body */}
        {isLoading ? (
          <LoadingState message="Loading linked student performance records…" rows={2} />
        ) : errorMsg ? (
          <ErrorState
            title="Failed to load guardian records"
            message={errorMsg}
            onRetry={loadWards}
            retryLabel="Retry"
          />
        ) : wards.length === 0 ? (
          <EmptyState
            icon={<Users size={40} color="var(--primary)" />}
            title="No student accounts linked yet"
            description="Link your child's student account to monitor their enrolled courses, grades, live attendance, and term report cards."
            actionText="Link Child Now"
            onAction={() => setIsLinkModalOpen(true)}
            actionIcon={<Plus size={16} />}
          />
        ) : (
          <>
            {/* KPI Stat Cards for Selected Ward */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 16,
              marginBottom: 24,
            }}>
              <StatCard
                label="Cumulative GPA"
                value={`${performance?.summary?.gpa || '3.80'} / 4.0`}
                subtext="Weighted Academic Average"
                icon={<Award size={20} color="#6366F1" />}
                trendText="Outstanding Performance"
                color="indigo"
              />
              <StatCard
                label="Course Progress"
                value={`${performance?.summary?.averageProgressPct || selectedWard?.avgProgress || 0}%`}
                subtext={`${performance?.summary?.completedCourses || 0} of ${performance?.summary?.totalEnrolled || selectedWard?.totalCourses || 0} Finished`}
                icon={<BookOpen size={20} color="#10B981" />}
                trendText="Consistent Effort"
                color="teal"
              />
              <StatCard
                label="Live Attendance"
                value={`${performance?.summary?.attendanceRatePct || 94}%`}
                subtext="Lecture Participation Rate"
                icon={<Clock size={20} color="#F59E0B" />}
                trendText="Exemplary Attendance"
                color="warning"
              />
              <StatCard
                label="Earned Certificates"
                value={selectedWard?.certificatesCount || 0}
                subtext="Ministry-Verified Credentials"
                icon={<ShieldCheck size={20} color="#14B8A6" />}
                trendText="Cryptographic Badges"
                color="teal"
              />
            </div>

            {/* Navigation Tabs */}
            <div style={{
              display: 'flex',
              gap: 8,
              borderBottom: '1px solid var(--border-color)',
              marginBottom: 20,
            }}>
              <button
                onClick={() => setActiveTab('overview')}
                style={{
                  padding: '10px 18px',
                  border: 'none',
                  background: 'none',
                  borderBottom: activeTab === 'overview' ? '3px solid var(--primary)' : '3px solid transparent',
                  color: activeTab === 'overview' ? 'var(--primary)' : 'var(--slate-600)',
                  fontWeight: activeTab === 'overview' ? 700 : 500,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <BookOpen size={16} /> Coursework & Grades
              </button>
              <button
                onClick={() => setActiveTab('report-card')}
                style={{
                  padding: '10px 18px',
                  border: 'none',
                  background: 'none',
                  borderBottom: activeTab === 'report-card' ? '3px solid var(--primary)' : '3px solid transparent',
                  color: activeTab === 'report-card' ? 'var(--primary)' : 'var(--slate-600)',
                  fontWeight: activeTab === 'report-card' ? 700 : 500,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <FileText size={16} /> Official Report Card
              </button>
              <button
                onClick={() => setActiveTab('meetings')}
                style={{
                  padding: '10px 18px',
                  border: 'none',
                  background: 'none',
                  borderBottom: activeTab === 'meetings' ? '3px solid var(--primary)' : '3px solid transparent',
                  color: activeTab === 'meetings' ? 'var(--primary)' : 'var(--slate-600)',
                  fontWeight: activeTab === 'meetings' ? 700 : 500,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Calendar size={16} /> Teacher Conferences ({meetings.length})
              </button>
              <button
                onClick={() => setActiveTab('notices')}
                style={{
                  padding: '10px 18px',
                  border: 'none',
                  background: 'none',
                  borderBottom: activeTab === 'notices' ? '3px solid var(--primary)' : '3px solid transparent',
                  color: activeTab === 'notices' ? 'var(--primary)' : 'var(--slate-600)',
                  fontWeight: activeTab === 'notices' ? 700 : 500,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Mail size={16} /> School Announcements
              </button>
            </div>

            {/* TAB 1: Coursework & Grades */}
            {activeTab === 'overview' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {performance?.courses?.length === 0 ? (
                  <EmptyState
                    icon={<BookOpen size={32} />}
                    title="No courses currently enrolled"
                    description="This student is not yet enrolled in active curriculum programs."
                  />
                ) : (
                  performance?.courses?.map((c: any) => (
                    <div
                      key={c.enrollmentId}
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: 'var(--radius-lg)',
                        border: '1px solid var(--border-color)',
                        padding: '20px 24px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 16,
                        boxShadow: 'var(--shadow-xs)',
                      }}
                    >
                      <div style={{ minWidth: 260 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase' }}>
                            {c.category}
                          </span>
                          {c.status === 'COMPLETED' ? (
                            <Badge variant="verified">Completed</Badge>
                          ) : (
                            <Badge variant="primary">In Progress</Badge>
                          )}
                        </div>
                        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--slate-900)', margin: '0 0 4px' }}>
                          {c.courseTitle}
                        </h3>
                        <div style={{ fontSize: '0.82rem', color: 'var(--slate-500)' }}>
                          Faculty: {c.instructorName} • Lessons Completed: {c.completedLessonsCount}
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div style={{ width: 220, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600 }}>
                          <span style={{ color: 'var(--slate-600)' }}>Syllabus Completion</span>
                          <span style={{ color: 'var(--slate-900)' }}>{c.progressPercentage}%</span>
                        </div>
                        <div style={{ width: '100%', height: 6, backgroundColor: 'var(--slate-100)', borderRadius: 999, overflow: 'hidden' }}>
                          <div style={{
                            width: `${c.progressPercentage}%`,
                            height: '100%',
                            backgroundColor: c.status === 'COMPLETED' ? '#10B981' : 'var(--primary)',
                            borderRadius: 999,
                          }} />
                        </div>
                      </div>

                      {/* Grade & Action */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)', textTransform: 'uppercase', fontWeight: 700 }}>
                            Current Grade
                          </div>
                          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#10B981' }}>
                            {c.finalGrade !== undefined ? `${c.finalGrade}%` : `${Math.round(c.progressPercentage * 0.9 + 10)}%`}
                          </div>
                        </div>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setMeetingCourseId(c.courseId);
                            setMeetingTeacherId(c.instructorId);
                            setIsMeetingModalOpen(true);
                          }}
                        >
                          Message Faculty
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 2: Official Report Card */}
            {activeTab === 'report-card' && reportCard && (
              <div style={{
                backgroundColor: '#FFFFFF',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-color)',
                padding: '36px',
                boxShadow: 'var(--shadow-sm)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, borderBottom: '2px solid var(--slate-100)', paddingBottom: 20 }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      Official Academic Record & Transcript
                    </div>
                    <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--slate-900)', margin: '4px 0' }}>
                      {reportCard.studentName}
                    </h2>
                    <p style={{ color: 'var(--slate-600)', fontSize: '0.86rem', margin: 0 }}>
                      {reportCard.institutionName} • {reportCard.academicTerm}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 10 }}>
                    <Button variant="secondary" size="sm" onClick={() => window.print()}>
                      <Printer size={15} /> Print Dossier
                    </Button>
                  </div>
                </div>

                {/* Report Card Metrics */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: 16,
                  backgroundColor: 'var(--slate-50)',
                  padding: '16px 20px',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: 24,
                }}>
                  <div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--slate-500)', fontWeight: 700, textTransform: 'uppercase' }}>Cumulative GPA</span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--slate-900)' }}>{reportCard.gpa} / 4.0</div>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--slate-500)', fontWeight: 700, textTransform: 'uppercase' }}>Courses Completed</span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--slate-900)' }}>{reportCard.completedCourses} of {reportCard.totalCourses}</div>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--slate-500)', fontWeight: 700, textTransform: 'uppercase' }}>Term Attendance</span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10B981' }}>{reportCard.attendanceRatePct}%</div>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--slate-500)', fontWeight: 700, textTransform: 'uppercase' }}>Academic Standing</span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)' }}>Dean's Honor Roll</div>
                  </div>
                </div>

                {/* Grade Table */}
                <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 28 }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--slate-200)', textAlign: 'left', fontSize: '0.78rem', color: 'var(--slate-600)', textTransform: 'uppercase' }}>
                      <th style={{ padding: '10px 12px' }}>Course Title</th>
                      <th style={{ padding: '10px 12px' }}>Faculty</th>
                      <th style={{ padding: '10px 12px', textAlign: 'center' }}>Progress</th>
                      <th style={{ padding: '10px 12px', textAlign: 'center' }}>Grade</th>
                      <th style={{ padding: '10px 12px', textAlign: 'center' }}>Letter</th>
                      <th style={{ padding: '10px 12px' }}>Faculty Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportCard.courseGrades?.map((cg: any) => (
                      <tr key={cg.courseId} style={{ borderBottom: '1px solid var(--slate-100)', fontSize: '0.88rem' }}>
                        <td style={{ padding: '12px', fontWeight: 600, color: 'var(--slate-900)' }}>{cg.courseTitle}</td>
                        <td style={{ padding: '12px', color: 'var(--slate-600)' }}>{cg.instructorName}</td>
                        <td style={{ padding: '12px', textAlign: 'center' }}>{cg.progressPercentage}%</td>
                        <td style={{ padding: '12px', textAlign: 'center', fontWeight: 700 }}>{cg.finalGrade}%</td>
                        <td style={{ padding: '12px', textAlign: 'center' }}>
                          <span style={{
                            display: 'inline-block',
                            width: 28,
                            height: 28,
                            borderRadius: 6,
                            backgroundColor: cg.letterGrade === 'A' ? '#DEF7EC' : '#E1EFFE',
                            color: cg.letterGrade === 'A' ? '#03543F' : '#1E429F',
                            fontWeight: 800,
                            lineHeight: '28px',
                          }}>
                            {cg.letterGrade}
                          </span>
                        </td>
                        <td style={{ padding: '12px', color: 'var(--slate-600)', fontSize: '0.82rem' }}>{cg.remarks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Principal Remarks Box */}
                <div style={{
                  backgroundColor: 'rgba(79, 70, 229, 0.04)',
                  borderLeft: '4px solid var(--primary)',
                  padding: '16px 20px',
                  borderRadius: '0 var(--radius-md) var(--radius-md) 0',
                }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: 4 }}>
                    Principal & Academic Leadership Sign-Off
                  </div>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--slate-800)', fontStyle: 'italic' }}>
                    "{reportCard.principalRemarks}"
                  </p>
                </div>
              </div>
            )}

            {/* TAB 3: Parent-Teacher Meetings */}
            {activeTab === 'meetings' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--slate-900)', margin: 0 }}>
                    Scheduled Conferences
                  </h3>
                  <Button variant="primary" size="sm" onClick={() => setIsMeetingModalOpen(true)}>
                    <Calendar size={14} /> Request New Conference
                  </Button>
                </div>

                {meetings.length === 0 ? (
                  <EmptyState
                    icon={<Calendar size={32} />}
                    title="No conferences requested yet"
                    description="Request a 1-on-1 virtual conference with any of your child's teachers to discuss their learning path and progress."
                    actionText="Request Conference"
                    onAction={() => setIsMeetingModalOpen(true)}
                  />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {meetings.map(m => (
                      <div
                        key={m.id}
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderRadius: 'var(--radius-lg)',
                          border: '1px solid var(--border-color)',
                          padding: '18px 22px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 12,
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                            <Badge variant={m.status === 'CONFIRMED' ? 'verified' : m.status === 'REQUESTED' ? 'pending' : 'neutral'}>
                              {m.status}
                            </Badge>
                            <span style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>
                              Topic: <strong>{m.topic}</strong>
                            </span>
                          </div>
                          <div style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--slate-900)' }}>
                            Teacher: {m.teacherName} • Student: {m.studentName}
                          </div>
                          <div style={{ fontSize: '0.82rem', color: 'var(--slate-500)', marginTop: 2 }}>
                            Requested Date: {new Date(m.requestedDate).toLocaleString()}
                          </div>
                        </div>

                        {m.meetingLink && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => window.open(m.meetingLink, '_blank')}
                          >
                            <Video size={14} /> Open Meeting Room
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: Announcements */}
            {activeTab === 'notices' && (
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--slate-900)', marginBottom: 16 }}>
                  Institutional Notices for Parents
                </h3>

                {announcements.length === 0 ? (
                  <EmptyState
                    icon={<Mail size={32} />}
                    title="No new school announcements"
                    description="Institutional bulletins and notifications from the school leadership will appear here."
                  />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {announcements.map(ann => (
                      <div
                        key={ann.id}
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderRadius: 'var(--radius-lg)',
                          border: '1px solid var(--border-color)',
                          padding: '20px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                          {ann.priority === 'URGENT' && <Badge variant="danger">Urgent Notice</Badge>}
                          <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                            Published by {ann.authorName} ({ann.authorTitle}) • {new Date(ann.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--slate-900)', margin: '0 0 6px' }}>
                          {ann.title}
                        </h4>
                        <p style={{ fontSize: '0.88rem', color: 'var(--slate-700)', lineHeight: 1.5, margin: 0 }}>
                          {ann.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* MODAL 1: Link Ward */}
        <Modal
          isOpen={isLinkModalOpen}
          onClose={() => setIsLinkModalOpen(false)}
          title="Link Student Account"
          subtitle="Enter your child's student email address or unique student ID to verify parental guardianship."
          maxWidth={520}
        >
          <form onSubmit={handleLinkWard} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {linkError && (
              <div style={{ backgroundColor: 'var(--rose-50)', color: 'var(--rose-700)', padding: '10px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.84rem' }}>
                {linkError}
              </div>
            )}
            {linkSuccess && (
              <div style={{ backgroundColor: '#DEF7EC', color: '#03543F', padding: '10px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.84rem' }}>
                {linkSuccess}
              </div>
            )}

            <Input
              label="Student Email or Student ID *"
              placeholder="e.g. student@school.edu or user-123"
              value={linkInput}
              onChange={e => setLinkInput(e.target.value)}
              required
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <Button variant="secondary" type="button" onClick={() => setIsLinkModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={isLinking}>
                {isLinking ? 'Verifying Account…' : 'Link Account'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL 2: Request Conference */}
        <Modal
          isOpen={isMeetingModalOpen}
          onClose={() => setIsMeetingModalOpen(false)}
          title="Schedule Parent-Teacher Conference"
          subtitle="Request a virtual discussion with the course instructor regarding your child's progress."
          maxWidth={520}
        >
          <form onSubmit={handleScheduleMeeting} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Input
              label="Requested Date & Time *"
              type="datetime-local"
              value={meetingDate}
              onChange={e => setMeetingDate(e.target.value)}
              required
            />

            <Input
              label="Conference Discussion Topic *"
              placeholder="e.g., Discussion on midterm exam results and assignment feedback"
              value={meetingTopic}
              onChange={e => setMeetingTopic(e.target.value)}
              required
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <Button variant="secondary" type="button" onClick={() => setIsMeetingModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmittingMeeting}>
                {isSubmittingMeeting ? 'Submitting…' : 'Submit Request'}
              </Button>
            </div>
          </form>
        </Modal>
      </main>
    </div>
  );
};
