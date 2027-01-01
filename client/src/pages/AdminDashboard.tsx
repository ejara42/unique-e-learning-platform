import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { OnboardingGuide } from '../components/common/OnboardingGuide';
import { AccountSettingsModal } from '../components/common/AccountSettingsModal';
import { OrgUsersEnrollmentsPanel } from '../components/admin/OrgUsersEnrollmentsPanel';
import { InstructorApplicationsPanel } from '../components/admin/InstructorApplicationsPanel';
import { FinancialTreasuryPanel } from '../components/admin/FinancialTreasuryPanel';
import {
  IAdminMarketplaceMetrics,
  IAuditLog,
  ICertificate,
  ICourse,
  IInstructorApplication,
  ISupportTicket,
} from '../types';
import { formatCoursePrice } from '../lib/utils';
import {
  BookOpen,
  Users,
  ShieldCheck,
  RefreshCw,
  FileText,
  UserCheck,
  Search,
  Check,
  X,
  PauseCircle,
  Settings,
  DollarSign,
  LifeBuoy,
  Clock,
  Award,
  Download,
  ExternalLink,
} from 'lucide-react';
import {
  Button,
  Badge,
  Modal,
  EmptyState,
  StatCard,
  ToastViewport,
  useToast,
  Breadcrumbs,
  Tabs,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  Pagination,
  TableSkeleton,
  ScrollReveal,
  TextReveal,
  StaggerReveal,
  StaggerItem,
} from '../components/ui';

type AdminTabId =
  | 'moderation'
  | 'instructor-apps'
  | 'users'
  | 'treasury'
  | 'certificates'
  | 'support'
  | 'audit';

export const AdminDashboard: React.FC = () => {
  const { toast, showToast, dismissToast } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTabId>('moderation');
  const [metrics, setMetrics] = useState<IAdminMarketplaceMetrics>({
    totalUsers: 0,
    totalLearners: 0,
    totalInstructors: 0,
    totalCourses: 0,
    publishedCourses: 0,
    pendingCourseReviews: 0,
    pendingInstructorApps: 0,
    openSupportTickets: 0,
    openRefunds: 0,
    pendingPayouts: 0,
    totalEnrollments: 0,
    activeLearners: 0,
  });
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [instructorApps, setInstructorApps] = useState<IInstructorApplication[]>([]);
  const [supportTickets, setSupportTickets] = useState<ISupportTicket[]>([]);
  const [certificates, setCertificates] = useState<ICertificate[]>([]);
  const [activities, setActivities] = useState<IAuditLog[]>([]);

  const [courseStatusFilter, setCourseStatusFilter] = useState<string>('ALL');
  const [courseSearch, setCourseSearch] = useState('');
  const [coursesPage, setCoursesPage] = useState(1);

  const [certStatusFilter, setCertStatusFilter] = useState<string>('ALL');
  const [certSearch, setCertSearch] = useState('');
  const [revokeModalCert, setRevokeModalCert] = useState<ICertificate | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [isRevokingCert, setIsRevokingCert] = useState(false);

  const [ticketStatusFilter, setTicketStatusFilter] = useState<string>('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Course Moderation Remarks Modal
  const [moderationModal, setModerationModal] = useState<{
    course: ICourse;
    action: 'REJECTED' | 'SUSPENDED';
  } | null>(null);
  const [moderationRemarks, setModerationRemarks] = useState('');
  const [isModerating, setIsModerating] = useState(false);
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const PAGE_SIZE = 10;

  const loadData = useCallback(() => {
    setIsLoadingData(true);
    const promises: Promise<any>[] = [];

    if (typeof api.getAdminMetrics === 'function') {
      promises.push(
        api
          .getAdminMetrics()
          .then((res) => {
            if (res.metrics) setMetrics(res.metrics);
            if (res.recentActivities) setActivities(res.recentActivities);
          })
          .catch(() => {})
      );
    }

    if (typeof api.getAdminCourses === 'function') {
      promises.push(
        api
          .getAdminCourses({
            approvalStatus: courseStatusFilter !== 'ALL' ? courseStatusFilter : undefined,
            limit: 100,
          })
          .then((res) => setCourses(res.courses || []))
          .catch(() => {})
      );
    }

    if (typeof api.getAdminInstructorApplications === 'function') {
      promises.push(
        api
          .getAdminInstructorApplications()
          .then((res) => setInstructorApps(res.applications || []))
          .catch(() => {})
      );
    }

    if (typeof api.getAdminSupportTickets === 'function') {
      promises.push(
        api
          .getAdminSupportTickets({
            status: ticketStatusFilter !== 'ALL' ? ticketStatusFilter : undefined,
          })
          .then((res) => setSupportTickets(res.tickets || []))
          .catch(() => {})
      );
    }

    if (typeof api.getAdminAuditLogs === 'function') {
      promises.push(
        api
          .getAdminAuditLogs()
          .then((res) => {
            if (res.auditLogs) setActivities(res.auditLogs);
          })
          .catch(() => {})
      );
    }

    if (typeof api.getAdminCertificates === 'function') {
      promises.push(
        api
          .getAdminCertificates({
            status: certStatusFilter !== 'ALL' ? certStatusFilter : undefined,
            limit: 100,
          })
          .then((res) => setCertificates(res.certificates || []))
          .catch(() => {})
      );
    }

    Promise.allSettled(promises).finally(() => {
      setIsLoadingData(false);
    });
  }, [courseStatusFilter, ticketStatusFilter, certStatusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleModerateDirect = async (
    course: ICourse,
    status: 'APPROVED' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED',
    remarks?: string
  ) => {
    if (typeof api.moderateAdminCourse !== 'function') return;
    setIsModerating(true);
    try {
      await api.moderateAdminCourse(course.id, status, remarks);
      const titles: Record<typeof status, string> = {
        APPROVED: 'Course approved',
        PUBLISHED: 'Course published',
        UNPUBLISHED: 'Course unpublished',
        ARCHIVED: 'Course archived',
      };
      showToast({
        title: titles[status],
        description:
          status === 'APPROVED'
            ? `"${course.title}" approved and ready to publish.`
            : status === 'PUBLISHED'
              ? `"${course.title}" is now live in the marketplace catalog.`
              : `"${course.title}" marked ${status}.`,
        tone: status === 'APPROVED' || status === 'PUBLISHED' ? 'success' : 'warning',
      });
      loadData();
    } catch (err: any) {
      showToast({
        title: 'Moderation failed',
        description: err?.message || 'Unable to update course lifecycle state.',
        tone: 'error',
      });
    } finally {
      setIsModerating(false);
    }
  };

  const handleSubmitModerationRemarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moderationModal || typeof api.moderateAdminCourse !== 'function') return;
    setIsModerating(true);
    try {
      await api.moderateAdminCourse(
        moderationModal.course.id,
        moderationModal.action,
        moderationRemarks.trim() || undefined
      );
      showToast({
        title: moderationModal.action === 'REJECTED' ? 'Course returned for edits' : 'Course suspended',
        description: `"${moderationModal.course.title}" marked ${moderationModal.action}.`,
        tone: 'warning',
      });
      setModerationModal(null);
      setModerationRemarks('');
      loadData();
    } catch (err: any) {
      showToast({
        title: 'Moderation failed',
        description: err?.message || 'Unable to update course status.',
        tone: 'error',
      });
    } finally {
      setIsModerating(false);
    }
  };

  const handleTicketStatusUpdate = async (ticket: ISupportTicket, nextStatus: 'OPEN' | 'IN_REVIEW' | 'RESOLVED') => {
    if (typeof api.updateAdminSupportTicket !== 'function') return;
    setBusyTicketId(ticket.id);
    try {
      await api.updateAdminSupportTicket(ticket.id, nextStatus);
      showToast({
        title: 'Support ticket updated',
        description: `Ticket "${ticket.subject}" set to ${nextStatus}.`,
        tone: nextStatus === 'RESOLVED' ? 'success' : 'info',
      });
      loadData();
    } catch (err: any) {
      showToast({
        title: 'Update failed',
        description: err?.message || 'Unable to update support ticket.',
        tone: 'error',
      });
    } finally {
      setBusyTicketId(null);
    }
  };

  const handleRevokeCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeModalCert || typeof api.revokeCertificate !== 'function') return;
    const trimmedReason = revokeReason.trim();
    if (trimmedReason.length < 5) {
      showToast({
        title: 'Reason required',
        description: 'Please enter a revocation reason (at least 5 characters).',
        tone: 'error',
      });
      return;
    }
    setIsRevokingCert(true);
    try {
      await api.revokeCertificate(revokeModalCert.certificateNumber, trimmedReason);
      showToast({
        title: 'Certificate revoked',
        description: `${revokeModalCert.certificateNumber} is now marked REVOKED across verification & PDF endpoints.`,
        tone: 'warning',
      });
      setRevokeModalCert(null);
      setRevokeReason('');
      loadData();
    } catch (err: any) {
      showToast({
        title: 'Revocation failed',
        description: err?.message || 'Unable to revoke certificate.',
        tone: 'error',
      });
    } finally {
      setIsRevokingCert(false);
    }
  };

  const pendingAppsCount = instructorApps.filter((a) => a.status === 'PENDING').length || metrics.pendingInstructorApps;
  const openTicketsCount = supportTickets.filter((t) => t.status === 'OPEN').length || metrics.openSupportTickets;
  const pendingCoursesCount =
    courses.filter((c) => ['PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW'].includes(c.approvalStatus || '')).length ||
    metrics.pendingCourseReviews;

  const q = courseSearch.trim().toLowerCase();
  const filteredCourses = courses.filter((c) => {
    const statusMatch =
      courseStatusFilter === 'ALL' ||
      (c.approvalStatus || (c.isPublished ? 'PUBLISHED' : 'DRAFT')) === courseStatusFilter;
    const textMatch =
      !q ||
      c.title.toLowerCase().includes(q) ||
      (c.instructorName || '').toLowerCase().includes(q) ||
      (c.category || c.categorySlug || '').toLowerCase().includes(q);
    return statusMatch && textMatch;
  });

  const pagedCourses = filteredCourses.slice((coursesPage - 1) * PAGE_SIZE, coursesPage * PAGE_SIZE);

  const filteredTickets = supportTickets.filter((t) =>
    ticketStatusFilter === 'ALL' ? true : t.status === ticketStatusFilter
  );

  const aq = auditSearch.trim().toLowerCase();
  const filteredAuditLogs = aq
    ? activities.filter(
        (log) =>
          log.action.toLowerCase().includes(aq) ||
          log.actorName.toLowerCase().includes(aq) ||
          log.details.toLowerCase().includes(aq)
      )
    : activities;

  const inputCls =
    'w-full px-3.5 py-2 rounded-lg border border-input bg-surface text-foreground text-sm outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20';

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <ToastViewport toast={toast} onDismiss={dismissToast} />

      <main className="flex-1 min-w-0 px-4 sm:px-8 lg:px-10 py-6 sm:py-8 overflow-y-auto">
        <div className="max-w-7xl mx-auto flex flex-col gap-6">
          <Breadcrumbs items={[{ label: 'Marketplace' }, { label: 'Admin Console' }]} />

          {/* Header */}
          <div className="bg-card border border-border rounded-3xl p-5 sm:p-7 shadow-xs relative overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-sky-300 bg-blue-50 dark:bg-sky-500/15 px-3 py-1 rounded-full mb-2">
                  <ShieldCheck size={13} />
                  <span>Unified Marketplace Governance</span>
                </div>
                <TextReveal>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight m-0">
                    Marketplace Admin Console
                  </h1>
                </TextReveal>
                <p className="text-sm text-muted-foreground mt-1 mb-0 max-w-2xl">
                  Moderate marketplace courses, review instructor applications, audit migrated roles &amp; users, oversee treasury &amp; payouts, and resolve learner support tickets.
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={isLoadingData}
                  onClick={loadData}
                  icon={<RefreshCw size={14} />}
                >
                  Refresh
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setSettingsOpen(true)}
                  icon={<Settings size={14} />}
                >
                  Account Security
                </Button>
              </div>
            </div>
          </div>

          <OnboardingGuide onOpenProfileSettings={() => setSettingsOpen(true)} />

          {/* KPI Stat Cards */}
          <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <StaggerItem>
              <StatCard
                label="Pending Courses"
                value={pendingCoursesCount}
                subtext={`${metrics.publishedCourses} live / ${metrics.totalCourses} total`}
                icon={<Clock size={18} />}
                color={pendingCoursesCount > 0 ? 'warning' : 'primary'}
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Instructor Apps"
                value={pendingAppsCount}
                subtext={`${metrics.totalInstructors} verified instructors`}
                icon={<UserCheck size={18} />}
                color={pendingAppsCount > 0 ? 'warning' : 'primary'}
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Marketplace Users"
                value={metrics.totalUsers}
                subtext={`${metrics.totalLearners} learners`}
                icon={<Users size={18} />}
                color="teal"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Enrollments"
                value={metrics.totalEnrollments}
                subtext="Course registrations"
                icon={<BookOpen size={18} />}
                color="indigo"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Treasury Queue"
                value={metrics.openRefunds + metrics.pendingPayouts}
                subtext={`${metrics.openRefunds} refunds • ${metrics.pendingPayouts} payouts`}
                icon={<DollarSign size={18} />}
                color={metrics.openRefunds + metrics.pendingPayouts > 0 ? 'warning' : 'teal'}
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Support Queue"
                value={openTicketsCount}
                subtext="Open tickets"
                icon={<LifeBuoy size={18} />}
                color={openTicketsCount > 0 ? 'warning' : 'primary'}
              />
            </StaggerItem>
          </StaggerReveal>

          {/* Navigation Tabs */}
          <Tabs
            activeTab={activeTab}
            onChange={(id) => setActiveTab(id as AdminTabId)}
            tabs={[
              { id: 'moderation', label: 'Course Moderation', icon: <BookOpen size={15} />, badge: pendingCoursesCount },
              { id: 'instructor-apps', label: 'Instructor Applications', icon: <UserCheck size={15} />, badge: pendingAppsCount },
              { id: 'users', label: 'Users & Roles Review', icon: <Users size={15} />, badge: metrics.totalUsers },
              { id: 'treasury', label: 'Financial Treasury & Payouts', icon: <DollarSign size={15} />, badge: metrics.openRefunds + metrics.pendingPayouts },
              { id: 'certificates', label: 'Certificates', icon: <Award size={15} />, badge: certificates.length },
              { id: 'support', label: 'Support Tickets', icon: <LifeBuoy size={15} />, badge: openTicketsCount },
              { id: 'audit', label: 'Audit Logs', icon: <FileText size={15} /> },
            ]}
          />

          {/* TAB 1: Course Moderation Queue */}
          {activeTab === 'moderation' && (
            <ScrollReveal className="bg-card border border-border rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {['ALL', 'PENDING_REVIEW', 'APPROVED', 'PUBLISHED', 'UNPUBLISHED', 'REJECTED', 'SUSPENDED', 'ARCHIVED', 'DRAFT'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setCourseStatusFilter(st);
                        setCoursesPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        courseStatusFilter === st
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'bg-surface-subtle text-muted-foreground hover:text-foreground border border-border'
                      }`}
                    >
                      {st.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search size={14} className="text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={courseSearch}
                    onChange={(e) => {
                      setCourseSearch(e.target.value);
                      setCoursesPage(1);
                    }}
                    placeholder="Filter courses by title, instructor..."
                    className={inputCls.replace('px-3.5', 'pl-9 pr-3.5')}
                  />
                </div>
              </div>

              {isLoadingData && courses.length === 0 ? (
                <TableSkeleton rows={5} />
              ) : filteredCourses.length === 0 ? (
                <EmptyState
                  icon={<BookOpen size={30} />}
                  title="No Courses Match This Filter"
                  description="Try switching moderation status tabs or clearing the search filter."
                />
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <tr>
                        <TableHead>Course</TableHead>
                        <TableHead>Instructor</TableHead>
                        <TableHead>Pricing</TableHead>
                        <TableHead>Moderation Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </tr>
                    </TableHeader>
                    <TableBody>
                      {pagedCourses.map((c) => {
                        const effStatus = c.approvalStatus || (c.isPublished ? 'PUBLISHED' : 'DRAFT');
                        const canApprove = ['PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW', 'SUSPENDED'].includes(effStatus);
                        const canPublish = ['APPROVED', 'UNPUBLISHED'].includes(effStatus);
                        const canUnpublish = effStatus === 'PUBLISHED';
                        const canReject = ['PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW'].includes(effStatus);
                        const canSuspend = ['PUBLISHED', 'APPROVED', 'PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW', 'UNPUBLISHED'].includes(effStatus);
                        const canArchive = effStatus !== 'ARCHIVED';

                        return (
                          <TableRow key={c.id}>
                            <TableCell>
                              <div className="font-bold text-foreground">{c.title}</div>
                              <div className="text-xs text-muted-foreground">
                                {c.category || c.categorySlug || 'General'} • {c.level || 'ALL_LEVELS'}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="font-semibold text-foreground text-xs sm:text-sm">
                                {c.instructorName || 'Instructor'}
                              </div>
                              <div className="text-[11px] font-mono text-muted-foreground">{c.instructorId}</div>
                            </TableCell>
                            <TableCell className="text-xs font-bold text-foreground">
                              {formatCoursePrice(c)}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  effStatus === 'PUBLISHED' || effStatus === 'APPROVED'
                                    ? 'verified'
                                    : effStatus === 'PENDING_REVIEW' || effStatus === 'UNDER_PRINCIPAL_REVIEW'
                                      ? 'pending'
                                      : effStatus === 'REJECTED' || effStatus === 'SUSPENDED'
                                        ? 'danger'
                                        : 'neutral'
                                }
                                size="sm"
                              >
                                {effStatus.replace(/_/g, ' ')}
                              </Badge>
                              {c.approvalRemarks && (
                                <div className="text-[11px] text-muted-foreground mt-1 max-w-xs truncate" title={c.approvalRemarks}>
                                  {c.approvalRemarks}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="inline-flex gap-1.5 items-center justify-end flex-wrap">
                                {canApprove && (
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    isLoading={isModerating}
                                    onClick={() =>
                                      void handleModerateDirect(
                                        c,
                                        'APPROVED',
                                        'Approved by Platform Administrator. Ready for publication.'
                                      )
                                    }
                                    icon={<Check size={13} />}
                                  >
                                    Approve
                                  </Button>
                                )}
                                {canPublish && (
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    isLoading={isModerating}
                                    onClick={() =>
                                      void handleModerateDirect(
                                        c,
                                        'PUBLISHED',
                                        'Published by Platform Administrator.'
                                      )
                                    }
                                    icon={<Check size={13} />}
                                  >
                                    Publish
                                  </Button>
                                )}
                                {canUnpublish && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    isLoading={isModerating}
                                    onClick={() => void handleModerateDirect(c, 'UNPUBLISHED')}
                                  >
                                    Unpublish
                                  </Button>
                                )}
                                {canReject && (
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    onClick={() => {
                                      setModerationModal({ course: c, action: 'REJECTED' });
                                      setModerationRemarks('');
                                    }}
                                    icon={<X size={13} />}
                                  >
                                    Reject
                                  </Button>
                                )}
                                {canSuspend && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => {
                                      setModerationModal({ course: c, action: 'SUSPENDED' });
                                      setModerationRemarks('');
                                    }}
                                    icon={<PauseCircle size={13} />}
                                  >
                                    Suspend
                                  </Button>
                                )}
                                {canArchive && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    isLoading={isModerating}
                                    onClick={() => void handleModerateDirect(c, 'ARCHIVED')}
                                  >
                                    Archive
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                  <Pagination
                    currentPage={coursesPage}
                    totalItems={filteredCourses.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setCoursesPage}
                  />
                </>
              )}
            </ScrollReveal>
          )}

          {/* TAB 2: Instructor Applications */}
          {activeTab === 'instructor-apps' && (
            <ScrollReveal className="bg-card border border-border rounded-3xl p-5 sm:p-6 shadow-xs">
              <InstructorApplicationsPanel
                applications={instructorApps}
                isLoading={isLoadingData}
                onRefresh={loadData}
                onNotify={(title, description, tone) => showToast({ title, description, tone })}
              />
            </ScrollReveal>
          )}

          {/* TAB 3: Users, Migration Audit & Enrollments */}
          {activeTab === 'users' && (
            <ScrollReveal>
              <OrgUsersEnrollmentsPanel
                onNotify={(title, description, tone) => showToast({ title, description, tone })}
                onRefreshMetrics={loadData}
              />
            </ScrollReveal>
          )}

          {/* TAB 4: Financial Treasury & Payouts */}
          {activeTab === 'treasury' && (
            <ScrollReveal>
              <FinancialTreasuryPanel />
            </ScrollReveal>
          )}

          {/* TAB 5: Support Tickets */}
          {activeTab === 'support' && (
            <ScrollReveal className="bg-card border border-border rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-foreground m-0 flex items-center gap-2">
                    <LifeBuoy size={18} className="text-blue-700 dark:text-sky-400" />
                    <span>Help Desk &amp; Support Tickets</span>
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5 mb-0">
                    Review learner and instructor inquiries submitted from Contact Us and route resolutions.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {['ALL', 'OPEN', 'IN_REVIEW', 'RESOLVED'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setTicketStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        ticketStatusFilter === st
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'bg-surface-subtle text-muted-foreground hover:text-foreground border border-border'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTickets.length === 0 ? (
                <EmptyState
                  icon={<LifeBuoy size={28} />}
                  title="No Support Tickets"
                  description="There are no tickets matching this workflow state."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <tr>
                      <TableHead>Requester</TableHead>
                      <TableHead>Subject &amp; Message</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Workflow</TableHead>
                    </tr>
                  </TableHeader>
                  <TableBody>
                    {filteredTickets.map((ticket) => (
                      <TableRow key={ticket.id}>
                        <TableCell>
                          <div className="font-bold text-foreground">{ticket.fullName}</div>
                          <div className="text-xs text-muted-foreground">{ticket.email}</div>
                        </TableCell>
                        <TableCell>
                          <div className="font-bold text-foreground text-sm">{ticket.subject}</div>
                          <p className="text-xs text-muted-foreground mt-0.5 mb-0 max-w-md line-clamp-2">
                            {ticket.message}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="neutral" size="sm">
                            {ticket.category}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              ticket.status === 'RESOLVED'
                                ? 'verified'
                                : ticket.status === 'IN_REVIEW'
                                  ? 'pending'
                                  : 'danger'
                            }
                            size="sm"
                          >
                            {ticket.status.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <select
                            aria-label={`Support ticket status for ${ticket.subject}`}
                            value={ticket.status}
                            disabled={busyTicketId === ticket.id}
                            onChange={(e) =>
                              void handleTicketStatusUpdate(
                                ticket,
                                e.target.value as 'OPEN' | 'IN_REVIEW' | 'RESOLVED'
                              )
                            }
                            className="h-8 px-2.5 rounded-lg border border-input bg-surface text-xs font-semibold text-foreground"
                          >
                            <option value="OPEN">OPEN</option>
                            <option value="IN_REVIEW">IN REVIEW</option>
                            <option value="RESOLVED">RESOLVED</option>
                          </select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </ScrollReveal>
          )}

          {/* TAB: Certificate Registry & Revocation */}
          {activeTab === 'certificates' && (
            <ScrollReveal className="bg-card border border-border rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {['ALL', 'VALID', 'REVOKED'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCertStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        certStatusFilter === st
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'bg-surface-subtle text-muted-foreground hover:text-foreground border border-border'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search size={14} className="text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={certSearch}
                    onChange={(e) => setCertSearch(e.target.value)}
                    placeholder="Filter by code, learner, course..."
                    className={inputCls.replace('px-3.5', 'pl-9 pr-3.5')}
                  />
                </div>
              </div>

              {certificates.filter((cert) => {
                const term = certSearch.trim().toLowerCase();
                if (!term) return true;
                return `${cert.certificateNumber} ${cert.learnerName} ${cert.courseTitle}`.toLowerCase().includes(term);
              }).length === 0 ? (
                <EmptyState
                  icon={<Award size={28} />}
                  title="No Certificates Found"
                  description="Issued course completion credentials will appear here for oversight and revocation."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <tr>
                      <TableHead>Certificate ID</TableHead>
                      <TableHead>Learner &amp; Course</TableHead>
                      <TableHead>Issued</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </tr>
                  </TableHeader>
                  <TableBody>
                    {certificates
                      .filter((cert) => {
                        const term = certSearch.trim().toLowerCase();
                        if (!term) return true;
                        return `${cert.certificateNumber} ${cert.learnerName} ${cert.courseTitle}`.toLowerCase().includes(term);
                      })
                      .map((cert) => (
                        <TableRow key={cert.id}>
                          <TableCell className="font-mono text-xs font-bold text-foreground">
                            {cert.certificateNumber}
                          </TableCell>
                          <TableCell>
                            <div className="font-bold text-sm text-foreground">{cert.learnerName}</div>
                            <div className="text-xs text-muted-foreground">{cert.courseTitle}</div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {new Date(cert.issueDate).toLocaleDateString()} • {cert.gradePercentage}%
                          </TableCell>
                          <TableCell>
                            <Badge variant={cert.status === 'VALID' ? 'verified' : 'danger'} size="sm">
                              {cert.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5 justify-end flex-wrap">
                              <a
                                href={`/verify/${encodeURIComponent(cert.certificateNumber)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-xs font-bold text-foreground no-underline"
                              >
                                <ExternalLink size={12} />
                                <span>Verify</span>
                              </a>
                              <a
                                href={api.getCertificatePdfUrl(cert.certificateNumber)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-xs font-bold text-foreground no-underline"
                              >
                                <Download size={12} />
                                <span>PDF</span>
                              </a>
                              {cert.status === 'VALID' && (
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => {
                                    setRevokeModalCert(cert);
                                    setRevokeReason('');
                                  }}
                                >
                                  Revoke
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              )}
            </ScrollReveal>
          )}

          {/* TAB 6: Audit Logs */}
          {activeTab === 'audit' && (
            <ScrollReveal className="bg-card border border-border rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base sm:text-lg font-extrabold text-foreground m-0 flex items-center gap-2">
                  <FileText size={18} className="text-blue-700 dark:text-sky-400" />
                  <span>Marketplace Security &amp; Moderation Audit Feed</span>
                </h3>
                <div className="relative w-full sm:w-72">
                  <Search size={14} className="text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter audit actions or actors..."
                    className={inputCls.replace('px-3.5', 'pl-9 pr-3.5')}
                  />
                </div>
              </div>

              {filteredAuditLogs.length === 0 ? (
                <EmptyState
                  icon={<FileText size={28} />}
                  title="No Audit Events"
                  description="Administrative moderation, payout, and status actions are recorded automatically."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <tr>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Actor</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Details</TableHead>
                    </tr>
                  </TableHeader>
                  <TableBody>
                    {filteredAuditLogs.slice(0, 50).map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {new Date(log.timestamp).toLocaleString()}
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-bold text-foreground">{log.actorName}</div>
                          <div className="text-[10px] text-muted-foreground font-mono">{log.actorRole}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="primary" size="sm">
                            {log.action}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-lg">
                          {log.details}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </ScrollReveal>
          )}
        </div>

        {/* Certificate Revocation Modal */}
        <Modal
          isOpen={Boolean(revokeModalCert)}
          onClose={() => {
            if (!isRevokingCert) {
              setRevokeModalCert(null);
              setRevokeReason('');
            }
          }}
          title="Revoke Course Certificate"
          subtitle={revokeModalCert ? `${revokeModalCert.certificateNumber} — ${revokeModalCert.learnerName}` : undefined}
        >
          <form onSubmit={handleRevokeCertificate} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1.5">
                Mandatory Revocation Reason (minimum 5 characters)
              </label>
              <textarea
                rows={4}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Document the verified academic integrity or administrative reason for revoking this credential..."
                className={inputCls}
                required
                minLength={5}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setRevokeModalCert(null);
                  setRevokeReason('');
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="danger" size="sm" isLoading={isRevokingCert}>
                Confirm Revocation
              </Button>
            </div>
          </form>
        </Modal>

        {/* Moderation Remarks Modal */}
        <Modal
          isOpen={Boolean(moderationModal)}
          onClose={() => {
            if (!isModerating) {
              setModerationModal(null);
              setModerationRemarks('');
            }
          }}
          title={
            moderationModal?.action === 'REJECTED'
              ? 'Reject Course Submission'
              : 'Suspend Course from Marketplace'
          }
          subtitle={moderationModal?.course.title}
        >
          <form onSubmit={handleSubmitModerationRemarks} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1.5">
                Reviewer Remarks (sent to instructor)
              </label>
              <textarea
                rows={4}
                value={moderationRemarks}
                onChange={(e) => setModerationRemarks(e.target.value)}
                placeholder="Explain the quality, syllabus, or policy reason for this moderation action..."
                className={inputCls}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setModerationModal(null);
                  setModerationRemarks('');
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="danger" size="sm" isLoading={isModerating}>
                {moderationModal?.action === 'REJECTED' ? 'Confirm Rejection' : 'Confirm Suspension'}
              </Button>
            </div>
          </form>
        </Modal>
      </main>
      <AccountSettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
};
