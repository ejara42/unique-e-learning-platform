import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { ICourse, IStudentIntervention, IInstitutionalAnnouncement } from '../types';
import {
  GraduationCap,
  Users,
  BookOpen,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Megaphone,
  ShieldCheck,
  Star,
  Plus,
  Eye,
  CheckCircle2,
  FileCheck,
  UserCheck,
} from 'lucide-react';
import { Button, StatCard, Badge, Modal, Input, EmptyState, LoadingState, ErrorState } from '../components/ui';

export const PrincipalConsolePage: React.FC = () => {
  const { currentUser, setCurrentPage } = useApp();

  const [overview, setOverview] = useState<any | null>(null);
  const [coursesQueue, setCoursesQueue] = useState<ICourse[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [atRiskStudents, setAtRiskStudents] = useState<any[]>([]);
  const [interventions, setInterventions] = useState<IStudentIntervention[]>([]);

  const [activeTab, setActiveTab] = useState<'curriculum' | 'faculty' | 'interventions' | 'broadcast'>('curriculum');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Review Modal State
  const [selectedCourse, setSelectedCourse] = useState<ICourse | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Intervention Modal State
  const [isInterventionModalOpen, setIsInterventionModalOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [interventionReason, setInterventionReason] = useState('');
  const [interventionType, setInterventionType] = useState('ACADEMIC_COUNSELING');
  const [interventionNotes, setInterventionNotes] = useState('');
  const [isSubmittingIntervention, setIsSubmittingIntervention] = useState(false);

  // Announcement Modal State
  const [isAnnounceModalOpen, setIsAnnounceModalOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annPriority, setAnnPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [annAudience, setAnnAudience] = useState<'ALL' | 'PARENTS' | 'STUDENTS' | 'FACULTY'>('ALL');
  const [isSubmittingAnn, setIsSubmittingAnn] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [ovRes, curRes, tchRes, rskRes, intRes] = await Promise.all([
        api.getPrincipalOverview().catch(() => ({ overview: null })),
        api.getCurriculumReviewQueue().catch(() => ({ courses: [] })),
        api.getTeacherSupervision().catch(() => ({ teachers: [] })),
        api.getAtRiskStudents().catch(() => ({ atRiskStudents: [] })),
        api.getInterventions().catch(() => ({ interventions: [] })),
      ]);

      setOverview(ovRes.overview);
      setCoursesQueue(curRes.courses || []);
      setTeachers(tchRes.teachers || []);
      setAtRiskStudents(rskRes.atRiskStudents || []);
      setInterventions(intRes.interventions || []);
    } catch (err: any) {
      console.error('Error loading principal console data:', err);
      setErrorMsg(err.message || 'Failed to initialize Principal console');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;

    setIsSubmittingReview(true);
    try {
      const res = await api.reviewCurriculum(selectedCourse.id, reviewAction, reviewRemarks);
      setCoursesQueue(prev => prev.map(c => c.id === selectedCourse.id ? res.course : c));
      setIsReviewModalOpen(false);
      setSelectedCourse(null);
      setReviewRemarks('');
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to submit review');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleCreateIntervention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !interventionReason.trim()) return;

    setIsSubmittingIntervention(true);
    try {
      const res = await api.createIntervention({
        studentId: selectedStudentId,
        reason: interventionReason.trim(),
        interventionType,
        notes: interventionNotes.trim(),
      });
      setInterventions(prev => [res.intervention, ...prev]);
      setIsInterventionModalOpen(false);
      setSelectedStudentId('');
      setInterventionReason('');
      setInterventionNotes('');
    } catch (err: any) {
      alert(err.message || 'Failed to create intervention record');
    } finally {
      setIsSubmittingIntervention(false);
    }
  };

  const handleResolveIntervention = async (id: string) => {
    try {
      const res = await api.resolveIntervention(id);
      setInterventions(prev => prev.map(item => item.id === id ? res.intervention : item));
    } catch (err: any) {
      alert(err.message || 'Failed to resolve intervention');
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;

    setIsSubmittingAnn(true);
    try {
      await api.postPrincipalAnnouncement({
        title: annTitle.trim(),
        content: annContent.trim(),
        priority: annPriority,
        targetAudience: annAudience,
      });
      setIsAnnounceModalOpen(false);
      setAnnTitle('');
      setAnnContent('');
      alert('Announcement successfully published to institution.');
    } catch (err: any) {
      alert(err.message || 'Failed to broadcast announcement');
    } finally {
      setIsSubmittingAnn(false);
    }
  };

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <main className="dashboard-main">
        {/* Principal Header */}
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
                <GraduationCap size={14} /> Institutional Principal
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>
                {overview?.academicTerm || 'Academic Year 2026/2027'}
              </span>
            </div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--slate-900)', letterSpacing: '-0.02em', margin: 0 }}>
              Academic Governance & Leadership Console
            </h1>
            <p style={{ color: 'var(--slate-600)', fontSize: '0.88rem', margin: '4px 0 0' }}>
              Supervise instructional quality, approve course curricula, audit faculty workload, and lead early academic interventions.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <Button variant="primary" size="md" onClick={() => setIsAnnounceModalOpen(true)}>
              <Megaphone size={16} /> Broadcast School Announcement
            </Button>
          </div>
        </div>

        {/* Executive Stat Cards */}
        {isLoading ? (
          <LoadingState message="Loading institutional telemetry…" rows={2} />
        ) : errorMsg ? (
          <ErrorState title="Console Error" message={errorMsg} onRetry={loadData} />
        ) : (
          <>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 16,
              marginBottom: 24,
            }}>
              <StatCard
                label="Curriculum Approvals"
                value={overview?.pendingApprovals ?? coursesQueue.filter(c => c.approvalStatus !== 'APPROVED').length}
                subtext="Pending Principal Review"
                icon={<FileCheck size={20} color="#6366F1" />}
                trendText="Quality Gate Active"
                color="indigo"
              />
              <StatCard
                label="Faculty Instructors"
                value={overview?.totalTeachers ?? teachers.length}
                subtext="Supervised Faculty Members"
                icon={<UserCheck size={20} color="#10B981" />}
                trendText="100% Accredited"
                color="teal"
              />
              <StatCard
                label="At-Risk Alerts"
                value={atRiskStudents.length}
                subtext="Students Needing Guidance"
                icon={<AlertTriangle size={20} color="#EF4444" />}
                trendText="Early Warning Telemetry"
                color="warning"
              />
              <StatCard
                label="Active Interventions"
                value={interventions.filter(i => i.status !== 'RESOLVED').length}
                subtext="Counseling Cases Open"
                icon={<ShieldCheck size={20} color="#F59E0B" />}
                trendText="Academic Safety Net"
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
                onClick={() => setActiveTab('curriculum')}
                style={{
                  padding: '10px 18px',
                  border: 'none',
                  background: 'none',
                  borderBottom: activeTab === 'curriculum' ? '3px solid var(--primary)' : '3px solid transparent',
                  color: activeTab === 'curriculum' ? 'var(--primary)' : 'var(--slate-600)',
                  fontWeight: activeTab === 'curriculum' ? 700 : 500,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <FileCheck size={16} /> Curriculum Approval ({coursesQueue.length})
              </button>
              <button
                onClick={() => setActiveTab('faculty')}
                style={{
                  padding: '10px 18px',
                  border: 'none',
                  background: 'none',
                  borderBottom: activeTab === 'faculty' ? '3px solid var(--primary)' : '3px solid transparent',
                  color: activeTab === 'faculty' ? 'var(--primary)' : 'var(--slate-600)',
                  fontWeight: activeTab === 'faculty' ? 700 : 500,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Users size={16} /> Faculty Supervision ({teachers.length})
              </button>
              <button
                onClick={() => setActiveTab('interventions')}
                style={{
                  padding: '10px 18px',
                  border: 'none',
                  background: 'none',
                  borderBottom: activeTab === 'interventions' ? '3px solid var(--primary)' : '3px solid transparent',
                  color: activeTab === 'interventions' ? 'var(--primary)' : 'var(--slate-600)',
                  fontWeight: activeTab === 'interventions' ? 700 : 500,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <AlertTriangle size={16} /> At-Risk Early Warning ({atRiskStudents.length})
              </button>
              <button
                onClick={() => setActiveTab('broadcast')}
                style={{
                  padding: '10px 18px',
                  border: 'none',
                  background: 'none',
                  borderBottom: activeTab === 'broadcast' ? '3px solid var(--primary)' : '3px solid transparent',
                  color: activeTab === 'broadcast' ? 'var(--primary)' : 'var(--slate-600)',
                  fontWeight: activeTab === 'broadcast' ? 700 : 500,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Megaphone size={16} /> School Announcements
              </button>
            </div>

            {/* TAB 1: Curriculum Approval Gate */}
            {activeTab === 'curriculum' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {coursesQueue.length === 0 ? (
                  <EmptyState
                    icon={<FileCheck size={32} />}
                    title="No courses submitted for review"
                    description="All curriculum offerings have been inspected or no new drafts are awaiting principal sign-off."
                  />
                ) : (
                  coursesQueue.map(course => (
                    <div
                      key={course.id}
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
                      }}
                    >
                      <div style={{ minWidth: 280 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase' }}>
                            {course.category}
                          </span>
                          <Badge variant={course.approvalStatus === 'APPROVED' ? 'verified' : course.approvalStatus === 'REJECTED' ? 'danger' : 'pending'}>
                            {course.approvalStatus || 'APPROVED'}
                          </Badge>
                          {course.isPublished && <Badge variant="primary">Live in Catalog</Badge>}
                        </div>
                        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--slate-900)', margin: '0 0 4px' }}>
                          {course.title}
                        </h3>
                        <div style={{ fontSize: '0.82rem', color: 'var(--slate-500)' }}>
                          Author: {course.instructorName} • Modules: {course.modules?.length || 0} • Duration: {course.durationHours || 0} hrs
                        </div>
                        {course.approvalRemarks && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--slate-600)', fontStyle: 'italic', marginTop: 4 }}>
                            Principal Note: "{course.approvalRemarks}"
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: 10 }}>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSelectedCourse(course);
                            setReviewAction('APPROVE');
                            setIsReviewModalOpen(true);
                          }}
                        >
                          <CheckCircle size={14} color="#10B981" /> Approve & Publish
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSelectedCourse(course);
                            setReviewAction('REJECT');
                            setIsReviewModalOpen(true);
                          }}
                        >
                          <XCircle size={14} color="#EF4444" /> Request Revisions
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 2: Faculty Supervision */}
            {activeTab === 'faculty' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {teachers.length === 0 ? (
                  <EmptyState
                    icon={<Users size={32} />}
                    title="No faculty members found"
                    description="No instructors are currently assigned to this institution."
                  />
                ) : (
                  teachers.map(t => (
                    <div
                      key={t.id}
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
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{
                          width: 44,
                          height: 44,
                          borderRadius: '50%',
                          backgroundColor: 'var(--primary)',
                          color: '#FFFFFF',
                          fontSize: '1rem',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                          {t.fullName?.charAt(0) || 'T'}
                        </div>
                        <div>
                          <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--slate-900)', margin: '0 0 2px' }}>
                            {t.fullName}
                          </h4>
                          <span style={{ fontSize: '0.82rem', color: 'var(--slate-500)' }}>
                            {t.email} • Assigned Courses: {t.coursesCount}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--slate-500)', textTransform: 'uppercase', fontWeight: 700 }}>
                            Active Learners
                          </span>
                          <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                            {t.totalEnrolledStudents}
                          </div>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--slate-500)', textTransform: 'uppercase', fontWeight: 700 }}>
                            Student Rating
                          </span>
                          <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#F59E0B', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Star size={16} fill="#F59E0B" color="#F59E0B" /> {t.averageRating}
                          </div>
                        </div>

                        <Badge variant="verified">Active Faculty</Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 3: Academic Interventions & Early Warning */}
            {activeTab === 'interventions' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <div>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--slate-900)', margin: 0 }}>
                      At-Risk Student Early-Warning System
                    </h3>
                    <p style={{ fontSize: '0.84rem', color: 'var(--slate-600)', margin: '2px 0 0' }}>
                      Automated telemetry flags students with low attendance or failing test marks for proactive intervention.
                    </p>
                  </div>
                  <Button variant="primary" size="sm" onClick={() => setIsInterventionModalOpen(true)}>
                    <Plus size={14} /> Log Custom Intervention
                  </Button>
                </div>

                {/* At-Risk Table */}
                <div style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: 'var(--radius-lg)',
                  border: '1px solid var(--border-color)',
                  overflow: 'hidden',
                  marginBottom: 24,
                }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ backgroundColor: 'var(--slate-50)', textAlign: 'left', fontSize: '0.75rem', color: 'var(--slate-600)', textTransform: 'uppercase' }}>
                        <th style={{ padding: '12px 16px' }}>Student Name</th>
                        <th style={{ padding: '12px 16px' }}>Course</th>
                        <th style={{ padding: '12px 16px', textAlign: 'center' }}>Progress</th>
                        <th style={{ padding: '12px 16px', textAlign: 'center' }}>Risk Level</th>
                        <th style={{ padding: '12px 16px' }}>Primary Concern</th>
                        <th style={{ padding: '12px 16px', textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {atRiskStudents.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: 'var(--slate-500)', fontSize: '0.88rem' }}>
                            No at-risk indicators detected. Academic performance across all cohorts is within passing tolerances.
                          </td>
                        </tr>
                      ) : (
                        atRiskStudents.map((ars, idx) => (
                          <tr key={idx} style={{ borderTop: '1px solid var(--slate-100)', fontSize: '0.88rem' }}>
                            <td style={{ padding: '14px 16px', fontWeight: 600, color: 'var(--slate-900)' }}>
                              {ars.studentName}
                              <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', fontWeight: 400 }}>{ars.studentEmail}</div>
                            </td>
                            <td style={{ padding: '14px 16px', color: 'var(--slate-600)' }}>{ars.courseId}</td>
                            <td style={{ padding: '14px 16px', textAlign: 'center' }}>{ars.progressPercentage}%</td>
                            <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                              <Badge variant={ars.riskLevel === 'HIGH' ? 'danger' : 'pending'}>
                                {ars.riskLevel}
                              </Badge>
                            </td>
                            <td style={{ padding: '14px 16px', color: 'var(--slate-700)', fontSize: '0.82rem' }}>
                              {ars.primaryReason}
                            </td>
                            <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setSelectedStudentId(ars.studentId);
                                  setInterventionReason(ars.primaryReason);
                                  setIsInterventionModalOpen(true);
                                }}
                              >
                                Initiate Intervention
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Existing Interventions Case List */}
                <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--slate-900)', marginBottom: 12 }}>
                  Active Academic Intervention Cases ({interventions.length})
                </h4>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {interventions.map(int => (
                    <div
                      key={int.id}
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: 'var(--radius-lg)',
                        border: '1px solid var(--border-color)',
                        padding: '16px 20px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <Badge variant={int.status === 'RESOLVED' ? 'verified' : 'pending'}>
                            {int.status}
                          </Badge>
                          <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                            Type: <strong>{int.interventionType.replace('_', ' ')}</strong> • Logged {new Date(int.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--slate-900)' }}>
                          Student: {int.studentName} — Reason: {int.reason}
                        </div>
                        {int.notes && (
                          <div style={{ fontSize: '0.82rem', color: 'var(--slate-600)', marginTop: 2 }}>
                            Counselor Notes: {int.notes}
                          </div>
                        )}
                      </div>

                      {int.status !== 'RESOLVED' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleResolveIntervention(int.id)}
                        >
                          <CheckCircle2 size={14} color="#10B981" /> Mark Resolved
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: Broadcast Announcement */}
            {activeTab === 'broadcast' && (
              <div style={{
                backgroundColor: '#FFFFFF',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-color)',
                padding: '28px',
                maxWidth: 720,
              }}>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--slate-900)', marginBottom: 8 }}>
                  Publish Official Institutional Bulletin
                </h3>
                <p style={{ color: 'var(--slate-600)', fontSize: '0.88rem', marginBottom: 24 }}>
                  Broadcasting as Principal. This bulletin will be pushed directly to the dashboards and notifications of the selected audience.
                </p>

                <form onSubmit={handlePostAnnouncement} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <Input
                    label="Bulletin Title *"
                    placeholder="e.g., End-of-Term Examination Schedule & Academic Policy Updates"
                    value={annTitle}
                    onChange={e => setAnnTitle(e.target.value)}
                    required
                  />

                  <div>
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--slate-700)', marginBottom: 6 }}>
                      Target Audience *
                    </label>
                    <select
                      className="input-field"
                      value={annAudience}
                      onChange={e => setAnnAudience(e.target.value as any)}
                      style={{ width: '100%' }}
                    >
                      <option value="ALL">All Campus Community (Students, Guardians & Faculty)</option>
                      <option value="PARENTS">Guardians & Parents Only</option>
                      <option value="STUDENTS">Students & Learners Only</option>
                      <option value="FACULTY">Faculty Instructors Only</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--slate-700)', marginBottom: 6 }}>
                      Priority Level *
                    </label>
                    <select
                      className="input-field"
                      value={annPriority}
                      onChange={e => setAnnPriority(e.target.value as any)}
                      style={{ width: '100%' }}
                    >
                      <option value="NORMAL">Normal Priority</option>
                      <option value="URGENT">Urgent Action Required</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--slate-700)', marginBottom: 6 }}>
                      Bulletin Content *
                    </label>
                    <textarea
                      className="input-field"
                      rows={5}
                      placeholder="Write the institutional communication details here…"
                      value={annContent}
                      onChange={e => setAnnContent(e.target.value)}
                      required
                      style={{ width: '100%', resize: 'vertical' }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                    <Button variant="primary" type="submit" disabled={isSubmittingAnn}>
                      {isSubmittingAnn ? 'Publishing…' : 'Publish Institutional Announcement'}
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </>
        )}

        {/* MODAL 1: Curriculum Review Gate */}
        <Modal
          isOpen={isReviewModalOpen}
          onClose={() => setIsReviewModalOpen(false)}
          title={`Curriculum Gate: ${reviewAction === 'APPROVE' ? 'Approve & Publish' : 'Request Course Revisions'}`}
          subtitle={`Inspect and govern curriculum quality for "${selectedCourse?.title}".`}
          maxWidth={560}
        >
          <form onSubmit={handleReviewSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--slate-700)', marginBottom: 6 }}>
                Principal Decision
              </label>
              <select
                className="input-field"
                value={reviewAction}
                onChange={e => setReviewAction(e.target.value as any)}
                style={{ width: '100%' }}
              >
                <option value="APPROVE">Approve & Publish (Authorized for institutional catalog)</option>
                <option value="REJECT">Reject / Request Changes (Return to instructor)</option>
              </select>
            </div>

            <Input
              label="Evaluation Notes & Remarks"
              placeholder={reviewAction === 'APPROVE' ? 'e.g., Curriculum meets all rigorous accreditation standards.' : 'e.g., Module 3 requires additional assessment rubrics.'}
              value={reviewRemarks}
              onChange={e => setReviewRemarks(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <Button variant="secondary" type="button" onClick={() => setIsReviewModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmittingReview}>
                {isSubmittingReview ? 'Submitting…' : 'Confirm Decision'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL 2: Academic Intervention */}
        <Modal
          isOpen={isInterventionModalOpen}
          onClose={() => setIsInterventionModalOpen(false)}
          title="Open Academic Intervention Case"
          subtitle="Log proactive educational intervention to support an at-risk learner."
          maxWidth={560}
        >
          <form onSubmit={handleCreateIntervention} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Input
              label="Student ID *"
              placeholder="e.g. user-123"
              value={selectedStudentId}
              onChange={e => setSelectedStudentId(e.target.value)}
              required
            />

            <div>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--slate-700)', marginBottom: 6 }}>
                Intervention Strategy *
              </label>
              <select
                className="input-field"
                value={interventionType}
                onChange={e => setInterventionType(e.target.value)}
                style={{ width: '100%' }}
              >
                <option value="ACADEMIC_COUNSELING">1-on-1 Academic Counseling</option>
                <option value="GUARDIAN_CONFERENCE">Parent / Guardian Conference</option>
                <option value="PEER_TUTORING">Peer Tutoring & Study Group Assignment</option>
                <option value="REMEDIAL_CLASS">Remedial Lesson & Exam Retake</option>
              </select>
            </div>

            <Input
              label="Reason for Intervention *"
              placeholder="e.g., Course progress below 20% and missed 3 consecutive lectures"
              value={interventionReason}
              onChange={e => setInterventionReason(e.target.value)}
              required
            />

            <Input
              label="Action Plan & Notes"
              placeholder="e.g., Assigned tutor Dr. Worku; weekly progress review on Fridays."
              value={interventionNotes}
              onChange={e => setInterventionNotes(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <Button variant="secondary" type="button" onClick={() => setIsInterventionModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmittingIntervention}>
                {isSubmittingIntervention ? 'Saving…' : 'Open Case'}
              </Button>
            </div>
          </form>
        </Modal>
      </main>
    </div>
  );
};
