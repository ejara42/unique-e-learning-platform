import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { MinistryLogo } from '../components/MinistryLogo';
import { ITenant, IAuditLog } from '../types';
import { OrgUsersEnrollmentsPanel } from '../components/admin/OrgUsersEnrollmentsPanel';
import { TenantCustomizationPanel } from '../components/admin/TenantCustomizationPanel';
import { cn } from '../lib/utils';
import {
  Building2,
  Users,
  BookOpen,
  ShieldCheck,
  RefreshCw,
  PlusCircle,
  FileText,
  UserCheck,
  Eye,
  Search,
  Check,
  X,
  Clock,
  Palette,
  PauseCircle,
  PlayCircle,
} from 'lucide-react';
import { Button, Badge, Modal, EmptyState, StatCard, ToastViewport, useToast, Breadcrumbs } from '../components/ui';

export const AdminDashboard: React.FC = () => {
  const { toast, showToast, dismissToast } = useToast();
  const [tenants, setTenants] = useState<ITenant[]>([]);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [activities, setActivities] = useState<IAuditLog[]>([]);
  const [metrics, setMetrics] = useState({
    totalInstitutions: 0,
    pendingInstitutions: 0,
    verifiedInstitutions: 0,
    totalUsers: 0,
    totalCourses: 0,
    activeLearners: 0,
  });

  // Active Tab: 'institutions' | 'admissions' | 'org-users' | 'audit'
  const [activeTab, setActiveTab] = useState<'institutions' | 'admissions' | 'org-users' | 'audit'>('institutions');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [selectedTenantDossier, setSelectedTenantDossier] = useState<ITenant | null>(null);
  const [customizingTenant, setCustomizingTenant] = useState<ITenant | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // New Institution Form State
  const [newInstName, setNewInstName] = useState('');
  const [newInstType, setNewInstType] = useState('UNIVERSITY');
  const [newInstEmail, setNewInstEmail] = useState('');
  const [newInstAddress, setNewInstAddress] = useState('');
  const [newInstAutoAccept, setNewInstAutoAccept] = useState(true);
  const [newInstDoc, setNewInstDoc] = useState<{ title: string; fileUrl: string; uploadedAt: string } | null>(null);
  const [isUploadingInstDoc, setIsUploadingInstDoc] = useState(false);
  const [isSubmittingNew, setIsSubmittingNew] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(false);

  const loadData = () => {
    setIsLoadingData(true);
    api.getAdminMetrics()
      .then((res) => {
        setMetrics(res.metrics as any);
        setTenants(res.allInstitutions || res.recentInstitutions || []);
        setActivities(res.recentActivities || []);
      })
      .catch(() => {
        api.getTenants().then((res) => setTenants(res.tenants));
      })
      .finally(() => {
        setIsLoadingData(false);
      });

    if (typeof api.getAdmissions === 'function') {
      api.getAdmissions()
        .then((res) => setAdmissions(res.admissions || []))
        .catch(() => {});
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Platform Admin Accepts / Suspends / Rejects an Institution
  const handleUpdateTenantStatus = async (
    tenantId: string,
    status: 'VERIFIED' | 'REJECTED' | 'SUSPENDED',
    tenantName: string
  ) => {
    try {
      await api.updateTenantStatus(
        tenantId,
        status,
        status === 'VERIFIED'
          ? 'Accreditation dossier approved by Platform Superadmin'
          : status === 'SUSPENDED'
            ? 'Organization suspended by Platform Superadmin'
            : 'Accreditation declined'
      );
      showToast({
        title:
          status === 'VERIFIED'
            ? 'Institution activated'
            : status === 'SUSPENDED'
              ? 'Institution suspended'
              : 'Institution rejected',
        description:
          status === 'VERIFIED'
            ? `Institution "${tenantName}" officially accepted and license activated.`
            : status === 'SUSPENDED'
              ? `Institution "${tenantName}" has been suspended.`
              : `Institution "${tenantName}" has been rejected.`,
        tone: status === 'VERIFIED' ? 'success' : 'warning',
      });
      if (selectedTenantDossier?.id === tenantId) {
        setSelectedTenantDossier(null);
      }
      loadData();
    } catch (e: any) {
      showToast({ title: 'Status update failed', description: e.message || 'Unable to update institution status.', tone: 'error' });
    }
  };

  // Institution Accepts / Takes or Rejects a Student Admission
  const handleUpdateAdmission = async (admissionId: string, status: 'ACCEPTED' | 'REJECTED', studentName: string) => {
    try {
      await api.updateAdmissionStatus(admissionId, status);
      showToast({
        title: status === 'ACCEPTED' ? 'Student accepted' : 'Application declined',
        description: status === 'ACCEPTED'
          ? `Student "${studentName}" accepted and enrolled into institutional curriculum.`
          : `Student application for "${studentName}" declined.`,
        tone: status === 'ACCEPTED' ? 'success' : 'warning',
      });
      loadData();
    } catch (e: any) {
      showToast({ title: 'Admission update failed', description: e.message || 'Unable to update student admission.', tone: 'error' });
    }
  };

  // Register New Additional Institution
  const handleCreateAdditionalInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInstName.trim() || !newInstEmail.trim()) {
      showToast({ title: 'Validation error', description: 'Please enter the institution name and official contact email.', tone: 'error' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newInstEmail.trim())) {
      showToast({ title: 'Invalid email', description: 'Provide a valid institutional email address.', tone: 'error' });
      return;
    }
    if (isSubmittingNew) return;

    setIsSubmittingNew(true);
    try {
      const res = await api.registerTenant({
        institutionName: newInstName.trim(),
        institutionType: newInstType,
        address: newInstAddress.trim(),
        contactEmail: newInstEmail.trim(),
        documents: newInstDoc ? [newInstDoc] : [],
      });

      if (newInstAutoAccept && res.tenant?.id) {
        await api.updateTenantStatus(res.tenant.id, 'VERIFIED', 'Immediate administrative onboarding approval');
      }

      showToast({
        title: 'Institution onboarded',
        description: `Additional Institution "${newInstName}" created and ${newInstAutoAccept ? 'accepted immediately' : 'placed in pending queue'}.`,
        tone: 'success',
      });
      setShowAddModal(false);
      setNewInstName('');
      setNewInstEmail('');
      setNewInstAddress('');
      setNewInstDoc(null);
      loadData();
    } catch (err: any) {
      showToast({ title: 'Institution creation failed', description: err.message || 'Failed to create institution', tone: 'error' });
    } finally {
      setIsSubmittingNew(false);
    }
  };

  const filteredTenants = tenants.filter((t) => {
    const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;
    const matchesSearch =
      !searchQuery ||
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.contactEmail.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const inputCls =
    'w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground';

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background text-foreground transition-colors duration-200">
      <Sidebar />

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px]">
        <Breadcrumbs
          items={[
            { label: 'Platform' },
            { label: 'Super Admin Console' },
          ]}
        />
        <ToastViewport toast={toast} onDismiss={dismissToast} />

        {/* Super Admin Console Header Bar (Distinct Dark Sovereign Control Plane) */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap justify-between items-center gap-4 mb-7 p-6 sm:p-7 rounded-3xl border border-indigo-900/60 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white shadow-elevated"
        >
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-2">
              <span className="inline-flex items-center gap-1.5 bg-white text-slate-950 px-3 py-1 rounded-full text-xs font-bold shadow-xs">
                <MinistryLogo size={14} />
                <span>Ministry Accredited Control Plane</span>
              </span>
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-200 bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 rounded-full">
                Super Admin Dashboard
              </span>
              <span className="text-xs text-indigo-200 font-semibold">Global Multi-Tenant Root</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight m-0">
              Institution &amp; Governance Console
            </h1>
            <p className="text-slate-300 text-sm mt-1 m-0">
              Platform-wide Super Admin workspace to onboard, approve, suspend, customize organizations, and provision Organization Admins.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="primary"
              size="md"
              onClick={() => setShowAddModal(true)}
              icon={<PlusCircle size={15} />}
            >
              Add Institution
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={loadData}
              isLoading={isLoadingData}
              icon={<RefreshCw size={14} />}
              title="Reload live database records"
            >
              Refresh
            </Button>
          </div>
        </motion.div>

        {/* 4 Standardized Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-7">
          <StatCard
            label="Accredited Institutions"
            value={tenants.length || metrics.totalInstitutions}
            subtext={`${tenants.filter((t) => t.status === 'PENDING_VERIFICATION').length} awaiting acceptance`}
            icon={<Building2 size={20} />}
            color="indigo"
          />
          <StatCard
            label="Admissions Queue"
            value={admissions.length}
            subtext={`${admissions.filter((a) => a.status === 'PENDING').length} pending intake`}
            icon={<UserCheck size={20} />}
            color="primary"
          />
          <StatCard
            label="Platform Users"
            value={metrics.totalUsers.toLocaleString()}
            subtext="Multi-tenant isolated"
            icon={<Users size={20} />}
            color="purple"
          />
          <StatCard
            label="Accredited Courses"
            value={metrics.totalCourses}
            subtext="Active syllabi"
            icon={<BookOpen size={20} />}
            color="teal"
          />
        </div>

        {/* Segmented Tab Navigation Bar */}
        <div className="flex items-center gap-1 border-b border-border mb-6 overflow-x-auto whitespace-nowrap">
          <button
            type="button"
            onClick={() => setActiveTab('institutions')}
            className={cn(
              'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
              activeTab === 'institutions'
                ? 'text-blue-700 dark:text-sky-400 font-bold'
                : 'text-muted-foreground hover:text-foreground font-semibold'
            )}
          >
            <Building2 size={16} />
            <span>Institution Accreditation &amp; Onboarding</span>
            <span className="bg-muted text-foreground px-1.5 py-0.5 rounded-full text-xs font-bold">
              {tenants.length}
            </span>
            {activeTab === 'institutions' && (
              <motion.span
                layoutId="admin-console-tab"
                transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 rounded-full"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('admissions')}
            className={cn(
              'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
              activeTab === 'admissions'
                ? 'text-blue-700 dark:text-sky-400 font-bold'
                : 'text-muted-foreground hover:text-foreground font-semibold'
            )}
          >
            <UserCheck size={16} />
            <span>Student Admissions Queue</span>
            <span
              className={cn(
                'px-1.5 py-0.5 rounded-full text-xs font-bold',
                admissions.filter((a) => a.status === 'PENDING').length > 0
                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  : 'bg-muted text-muted-foreground'
              )}
            >
              {admissions.length}
            </span>
            {activeTab === 'admissions' && (
              <motion.span
                layoutId="admin-console-tab"
                transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 dark:bg-sky-400 rounded-full"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('org-users')}
            className={cn(
              'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
              activeTab === 'org-users'
                ? 'text-blue-700 dark:text-sky-400 font-bold'
                : 'text-muted-foreground hover:text-foreground font-semibold'
            )}
          >
            <Users size={16} />
            <span>Org Admins &amp; Tenant Users</span>
            {activeTab === 'org-users' && (
              <motion.span
                layoutId="admin-console-tab"
                transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 dark:bg-sky-400 rounded-full"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={cn(
              'relative px-4 py-3 bg-transparent text-sm cursor-pointer inline-flex items-center gap-2 transition-colors',
              activeTab === 'audit'
                ? 'text-blue-700 dark:text-sky-400 font-bold'
                : 'text-muted-foreground hover:text-foreground font-semibold'
            )}
          >
            <Clock size={16} />
            <span>System Audit &amp; Compliance Log</span>
            {activeTab === 'audit' && (
              <motion.span
                layoutId="admin-console-tab"
                transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                className="absolute bottom-0 inset-x-0 h-[2.5px] bg-blue-700 dark:bg-sky-400 rounded-full"
              />
            )}
          </button>
        </div>

        {/* TAB 1: INSTITUTION ACCREDITATION */}
        {activeTab === 'institutions' && (
          <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-soft">
            {/* Search and Filters */}
            <div className="flex flex-wrap justify-between items-center gap-4 mb-5">
              <div className="relative min-w-[240px] flex-1 max-w-sm">
                <Search size={15} className="text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search institutions by name or email..."
                  className={cn(inputCls, 'pl-9')}
                />
              </div>

              {/* Status Filter Chips */}
              <div className="flex gap-1.5 flex-wrap">
                {(['ALL', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'] as const).map((st) => {
                  const isSelected = statusFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={cn(
                        'px-3 py-1.5 text-xs rounded-lg border transition-all cursor-pointer',
                        isSelected
                          ? 'border-blue-700 bg-blue-700 text-white font-bold shadow-xs'
                          : 'border-border bg-surface text-foreground hover:bg-muted font-medium'
                      )}
                    >
                      {st === 'ALL' && 'All Statuses'}
                      {st === 'PENDING_VERIFICATION' && 'Pending Verification'}
                      {st === 'VERIFIED' && 'Accepted / Verified'}
                      {st === 'REJECTED' && 'Rejected'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Institutions Table */}
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground text-xs font-bold uppercase tracking-wider bg-surface-subtle">
                    <th className="py-3 px-3.5">Institution</th>
                    <th className="py-3 px-3.5">Type</th>
                    <th className="py-3 px-3.5">Domain Slug</th>
                    <th className="py-3 px-3.5">Accreditation</th>
                    <th className="py-3 px-3.5">Status</th>
                    <th className="py-3 px-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredTenants.length > 0 ? (
                    filteredTenants.map((t) => {
                      const isPending = t.status === 'PENDING_VERIFICATION';
                      const isVerified = t.status === 'VERIFIED';

                      return (
                        <tr key={t.id} className="hover:bg-surface-subtle/60 transition-colors">
                          {/* Name & Contact */}
                          <td className="py-3 px-3.5">
                            <div className="font-bold text-foreground">{t.name}</div>
                            <div className="text-xs text-muted-foreground">{t.contactEmail}</div>
                          </td>

                          {/* Type */}
                          <td className="py-3 px-3.5">
                            <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded font-medium">
                              {t.type.replace('_', ' ')}
                            </span>
                          </td>

                          {/* Domain */}
                          <td className="py-3 px-3.5 text-xs font-mono text-blue-700 dark:text-sky-400">
                            {t.domains[0] || `${t.slug}.edusphere.io`}
                          </td>

                          {/* Dossier Documents */}
                          <td className="py-3 px-3.5">
                            <button
                              type="button"
                              onClick={() => setSelectedTenantDossier(t)}
                              className="bg-surface hover:bg-muted border border-border rounded-lg px-2.5 py-1 text-xs text-foreground cursor-pointer inline-flex items-center gap-1.5 font-medium transition-colors"
                            >
                              <FileText size={13} className="text-blue-700 dark:text-sky-400" />
                              <span>{t.verificationDocuments?.length || 1} doc(s)</span>
                            </button>
                          </td>

                          {/* Status */}
                          <td className="py-3 px-3.5">
                            {isVerified && <Badge variant="verified" size="sm">Verified</Badge>}
                            {isPending && <Badge variant="pending" size="sm">Pending</Badge>}
                            {t.status === 'SUSPENDED' && <Badge variant="danger" size="sm">Suspended</Badge>}
                            {t.status === 'REJECTED' && <Badge variant="danger" size="sm">Rejected</Badge>}
                          </td>

                          {/* Actions */}
                          <td className="py-3 px-3.5 text-right">
                            <div className="inline-flex gap-1.5 items-center">
                              {isPending ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    onClick={() => handleUpdateTenantStatus(t.id, 'VERIFIED', t.name)}
                                    icon={<Check size={13} />}
                                    title="Accept institution and grant license"
                                  >
                                    Accept
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    onClick={() => handleUpdateTenantStatus(t.id, 'REJECTED', t.name)}
                                    icon={<X size={13} />}
                                    title="Decline application"
                                  >
                                    Decline
                                  </Button>
                                </>
                              ) : isVerified ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => setCustomizingTenant(t)}
                                    icon={<Palette size={12} />}
                                  >
                                    Customize
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => setSelectedTenantDossier(t)}
                                    icon={<Eye size={12} />}
                                  >
                                    Dossier
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    onClick={() => handleUpdateTenantStatus(t.id, 'SUSPENDED', t.name)}
                                    icon={<PauseCircle size={12} />}
                                  >
                                    Suspend
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => handleUpdateTenantStatus(t.id, 'VERIFIED', t.name)}
                                  icon={<PlayCircle size={12} />}
                                >
                                  {t.status === 'SUSPENDED' ? 'Activate' : 'Re-evaluate'}
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="p-9 text-center">
                        <EmptyState
                          title="No Institutions Found"
                          description="No institutions match your search query or filter selection."
                          actionLabel="Clear Filters"
                          onAction={() => {
                            setSearchQuery('');
                            setStatusFilter('ALL');
                          }}
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: STUDENT ADMISSIONS QUEUE */}
        {activeTab === 'admissions' && (
          <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-soft">
            <div className="mb-4">
              <h3 className="text-lg font-extrabold text-foreground m-0">
                Student Admissions & Cohort Enrollment
              </h3>
              <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 m-0">
                Review incoming student enrollment applications to institutional programs and accept them into active cohorts.
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground text-xs font-bold uppercase tracking-wider bg-surface-subtle">
                    <th className="py-3 px-3.5">Applicant</th>
                    <th className="py-3 px-3.5">Target Institution</th>
                    <th className="py-3 px-3.5">Applied Program</th>
                    <th className="py-3 px-3.5">Qualifications</th>
                    <th className="py-3 px-3.5">Status</th>
                    <th className="py-3 px-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {admissions.length > 0 ? (
                    admissions.map((adm) => (
                      <tr key={adm.id} className="hover:bg-surface-subtle/60 transition-colors">
                        <td className="py-3 px-3.5">
                          <div className="font-bold text-foreground">{adm.studentName}</div>
                          <div className="text-xs text-muted-foreground">{adm.studentEmail}</div>
                        </td>
                        <td className="py-3 px-3.5 font-semibold text-blue-700 dark:text-sky-400">
                          {adm.institutionName}
                        </td>
                        <td className="py-3 px-3.5 font-semibold text-foreground">
                          {adm.programOrCourse}
                        </td>
                        <td className="py-3 px-3.5 text-xs text-muted-foreground">
                          {adm.qualifications}
                        </td>
                        <td className="py-3 px-3.5">
                          {adm.status === 'ACCEPTED' && <Badge variant="verified" size="sm">Enrolled</Badge>}
                          {adm.status === 'PENDING' && <Badge variant="pending" size="sm">Pending</Badge>}
                          {adm.status === 'REJECTED' && <Badge variant="danger" size="sm">Declined</Badge>}
                        </td>
                        <td className="py-3 px-3.5 text-right">
                          {adm.status === 'PENDING' ? (
                            <div className="inline-flex gap-1.5">
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => handleUpdateAdmission(adm.id, 'ACCEPTED', adm.studentName)}
                                icon={<Check size={13} />}
                              >
                                Accept
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => handleUpdateAdmission(adm.id, 'REJECTED', adm.studentName)}
                                icon={<X size={13} />}
                              >
                                Decline
                              </Button>
                            </div>
                          ) : adm.status === 'ACCEPTED' ? (
                            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bold">
                              ✓ Active Roster
                            </span>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => handleUpdateAdmission(adm.id, 'ACCEPTED', adm.studentName)}
                            >
                              Re-admit
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="p-9 text-center">
                        <EmptyState
                          title="No Admissions in Queue"
                          description="There are currently no pending student applications across institutional programs."
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2B: ORGANIZATION ADMINS & TENANT USERS */}
        {activeTab === 'org-users' && (
          <OrgUsersEnrollmentsPanel
            tenants={tenants}
            allowTenantSwitch
            allowAdminProvisioning
            onNotify={(title, description, tone) => showToast({ title, description, tone })}
          />
        )}

        {/* MODAL: CUSTOMIZE ORGANIZATION BRANDING */}
        <Modal
          isOpen={Boolean(customizingTenant)}
          onClose={() => setCustomizingTenant(null)}
          title={customizingTenant ? `Customize ${customizingTenant.name}` : ''}
          subtitle="Configure branding, certificate seal, grading policies, and modules for this organization."
          maxWidth={820}
        >
          {customizingTenant && (
            <TenantCustomizationPanel
              tenantId={customizingTenant.id}
              applyThemeOnSave={false}
              onSaved={() => {
                showToast({
                  title: 'Organization Customization Saved',
                  description: `Updated branding & portal policy for ${customizingTenant.name}.`,
                  tone: 'success',
                });
                setCustomizingTenant(null);
                loadData();
              }}
            />
          )}
        </Modal>

        {/* TAB 3: AUDIT FEED */}
        {activeTab === 'audit' && (
          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
            <h3 className="text-lg font-extrabold text-foreground mb-4">
              Security & Compliance Audit Trail
            </h3>
            <div className="flex flex-col gap-2.5">
              {activities.length > 0 ? (
                activities.map((act) => (
                  <div
                    key={act.id}
                    className="flex gap-3.5 items-start px-3.5 py-3 bg-surface-subtle rounded-xl border border-border text-sm"
                  >
                    <div className="p-2 rounded-lg bg-muted text-foreground flex items-center justify-center shrink-0">
                      <ShieldCheck size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <span className="font-bold text-foreground">
                          {act.actorName} ({act.actorRole})
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(act.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-foreground/90 mt-0.5">{act.details}</div>
                      <div className="text-xs text-muted-foreground mt-0.5 font-mono">
                        IP Address: {act.ipAddress}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <EmptyState
                  title="Audit Trail Clean"
                  description="All compliance checks are in order. No security anomalies recorded."
                />
              )}
            </div>
          </div>
        )}

        {/* MODAL 1: INSPECT INSTITUTION DOSSIER */}
        <Modal
          isOpen={Boolean(selectedTenantDossier)}
          onClose={() => setSelectedTenantDossier(null)}
          title={selectedTenantDossier ? `${selectedTenantDossier.name} — Accreditation Dossier` : ''}
          maxWidth={620}
        >
          {selectedTenantDossier && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <Badge variant="neutral" size="sm">
                  {selectedTenantDossier.type}
                </Badge>
                {selectedTenantDossier.status === 'VERIFIED' ? (
                  <Badge variant="verified" size="sm">Verified Institution</Badge>
                ) : (
                  <Badge variant="pending" size="sm">Awaiting Approval</Badge>
                )}
              </div>

              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div className="text-xs text-slate-500 font-bold uppercase">
                  Subdomain & Routing
                </div>
                <div className="font-mono text-blue-700 font-bold text-sm mt-0.5">
                  {selectedTenantDossier.domains[0] || `${selectedTenantDossier.slug}.edusphere.io`}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-500 uppercase">Contact Email</div>
                  <div className="font-semibold text-slate-950 mt-0.5 text-sm">{selectedTenantDossier.contactEmail}</div>
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-500 uppercase">Campus Location</div>
                  <div className="font-semibold text-slate-950 mt-0.5 text-sm">{selectedTenantDossier.address || 'National Academic Territory'}</div>
                </div>
              </div>

              {/* Submitted Legal Documents */}
              <div>
                <div className="font-bold text-sm text-slate-950 mb-1.5">
                  Submitted Accreditation Documents:
                </div>
                <div className="flex flex-col gap-1.5">
                  {(!selectedTenantDossier.verificationDocuments || selectedTenantDossier.verificationDocuments.length === 0) ? (
                    <div className="px-3 py-2.5 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                      No accreditation dossier documents uploaded for this record.
                    </div>
                  ) : (
                    selectedTenantDossier.verificationDocuments.map((doc: any, idx: number) => {
                      const docTitle = typeof doc === 'string' ? doc : doc.title;
                      const docUrl = typeof doc === 'string' ? undefined : doc.fileUrl;
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs sm:text-sm"
                        >
                          <div className="flex items-center gap-2 font-semibold text-slate-900 min-w-0">
                            <FileText size={15} className="text-blue-700 shrink-0" />
                            <span className="truncate">{docTitle}</span>
                          </div>
                          {docUrl && /^https?:\/\//i.test(docUrl) ? (
                            <a
                              href={docUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-blue-700 hover:underline font-semibold shrink-0"
                            >
                              Inspect File
                            </a>
                          ) : (
                            <span className="text-xs text-slate-500 font-semibold shrink-0">
                              On Record
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex justify-end gap-2.5 mt-2 pt-3.5 border-t border-slate-100">
                <Button variant="secondary" size="md" onClick={() => setSelectedTenantDossier(null)}>
                  Close
                </Button>
                {selectedTenantDossier.status !== 'VERIFIED' && (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => handleUpdateTenantStatus(selectedTenantDossier.id, 'VERIFIED', selectedTenantDossier.name)}
                    icon={<Check size={14} />}
                  >
                    Accept & Grant License
                  </Button>
                )}
                {selectedTenantDossier.status === 'VERIFIED' && (
                  <Button
                    variant="danger"
                    size="md"
                    onClick={() => handleUpdateTenantStatus(selectedTenantDossier.id, 'REJECTED', selectedTenantDossier.name)}
                  >
                    Revoke License
                  </Button>
                )}
              </div>
            </div>
          )}
        </Modal>

        {/* MODAL 2: REGISTER ADDITIONAL INSTITUTION */}
        <Modal
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          title="Onboard Additional Institution"
          maxWidth={560}
        >
          <form onSubmit={handleCreateAdditionalInstitution} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-950 mb-1">
                Institution Name *
              </label>
              <input
                type="text"
                value={newInstName}
                onChange={(e) => setNewInstName(e.target.value)}
                placeholder="e.g. Addis Ababa Institute of Technology"
                className={inputCls}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-950 mb-1">
                  Institution Type
                </label>
                <select
                  value={newInstType}
                  onChange={(e) => setNewInstType(e.target.value)}
                  className={inputCls}
                >
                  <option value="UNIVERSITY">University & Higher Ed</option>
                  <option value="COLLEGE">College / Polytechnic</option>
                  <option value="HIGH_SCHOOL">High School / Secondary</option>
                  <option value="TRAINING_CENTER">TVET / Training Academy</option>
                  <option value="INDEPENDENT_PROVIDER">Independent Academy</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-950 mb-1">
                  Contact Email *
                </label>
                <input
                  type="email"
                  value={newInstEmail}
                  onChange={(e) => setNewInstEmail(e.target.value)}
                  placeholder="dean@institution.edu"
                  className={inputCls}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-950 mb-1">
                Campus Location
              </label>
              <input
                type="text"
                value={newInstAddress}
                onChange={(e) => setNewInstAddress(e.target.value)}
                placeholder="Campus address / city"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-950 mb-1">
                Accreditation Charter / License Document (Optional)
              </label>
              <div className="flex items-center gap-2.5 flex-wrap">
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer">
                  <span>{isUploadingInstDoc ? 'Uploading...' : newInstDoc ? 'Replace Document' : 'Upload Charter PDF/Image'}</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    className="sr-only"
                    disabled={isUploadingInstDoc}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setIsUploadingInstDoc(true);
                      try {
                        const uploaded = await api.uploadFile(file, 'VERIFICATION_DOC');
                        setNewInstDoc({
                          title: file.name,
                          fileUrl: uploaded.fileUrl,
                          uploadedAt: new Date().toISOString(),
                        });
                        showToast({ title: 'Document attached', description: file.name, tone: 'success' });
                      } catch (err: any) {
                        showToast({
                          title: 'Upload failed',
                          description: err?.message || 'Unable to upload accreditation file.',
                          tone: 'error',
                        });
                      } finally {
                        setIsUploadingInstDoc(false);
                      }
                    }}
                  />
                </label>
                {newInstDoc && (
                  <span className="text-xs text-emerald-700 font-semibold">{newInstDoc.title}</span>
                )}
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex items-center gap-2.5">
              <input
                type="checkbox"
                id="autoAcceptCheck"
                checked={newInstAutoAccept}
                onChange={(e) => setNewInstAutoAccept(e.target.checked)}
                className="w-4 h-4 accent-blue-700 cursor-pointer"
              />
              <label htmlFor="autoAcceptCheck" className="text-xs sm:text-sm font-semibold text-slate-950 cursor-pointer">
                Accept & Activate Immediately (Bypasses pending review queue)
              </label>
            </div>

            <div className="flex justify-end gap-2.5 mt-1.5 pt-3.5 border-t border-slate-100">
              <Button type="button" variant="secondary" size="md" onClick={() => setShowAddModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" isLoading={isSubmittingNew}>
                {isSubmittingNew ? 'Registering...' : 'Register & Onboard'}
              </Button>
            </div>
          </form>
        </Modal>
      </main>
    </div>
  );
};
