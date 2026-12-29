import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../api';
import { ICourse, IEnrollment, IUser } from '../../types';
import {
  Badge,
  Button,
  EmptyState,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  Pagination,
  ProgressBar,
} from '../ui';
import {
  UserPlus,
  BookOpen,
  RefreshCw,
  Users,
  ShieldCheck,
  Search,
  PauseCircle,
  PlayCircle,
  ShieldAlert,
} from 'lucide-react';

interface OrgUsersEnrollmentsPanelProps {
  onNotify?: (title: string, description: string, tone: 'success' | 'error' | 'warning' | 'info') => void;
  onRefreshMetrics?: () => void;
}

export const OrgUsersEnrollmentsPanel: React.FC<OrgUsersEnrollmentsPanelProps> = ({
  onNotify,
  onRefreshMetrics,
}) => {
  const [users, setUsers] = useState<IUser[]>([]);
  const [enrollments, setEnrollments] = useState<
    Array<
      IEnrollment & {
        student?: { id: string; fullName?: string; name?: string; email: string } | null;
        course?: { id: string; title: string } | null;
      }
    >
  >([]);
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Filters
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [accountStatusFilter, setAccountStatusFilter] = useState<string>('ALL');
  const [migratedOnly, setMigratedOnly] = useState(false);
  const [directorySearch, setDirectorySearch] = useState('');
  const [enrollmentsPage, setEnrollmentsPage] = useState(1);
  const [usersPage, setUsersPage] = useState(1);
  const [statusBusyUserId, setStatusBusyUserId] = useState<string | null>(null);
  const PAGE_SIZE = 8;

  // Provision Marketplace User state
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'INSTRUCTOR' | 'LEARNER'>('LEARNER');
  const [newPassword, setNewPassword] = useState('');
  const [isCreatingUser, setIsCreatingUser] = useState(false);

  // Manual enrollment state
  const [enrollStudentEmail, setEnrollStudentEmail] = useState('');
  const [enrollCourseId, setEnrollCourseId] = useState('');
  const [enrollStatus, setEnrollStatus] = useState<IEnrollment['status']>('ENROLLED');
  const [isCreatingEnrollment, setIsCreatingEnrollment] = useState(false);

  const loadMarketplaceDirectory = useCallback(async () => {
    setIsLoading(true);
    try {
      const [uRes, eRes, cRes] = await Promise.all([
        typeof api.getAdminUsers === 'function'
          ? api
              .getAdminUsers({
                role: roleFilter !== 'ALL' ? roleFilter : undefined,
                accountStatus: accountStatusFilter !== 'ALL' ? accountStatusFilter : undefined,
                migratedOnly: migratedOnly || undefined,
                limit: 200,
              })
              .catch(() => ({ users: [] }))
          : Promise.resolve({ users: [] }),
        typeof api.getAdminEnrollments === 'function'
          ? api.getAdminEnrollments().catch(() => ({ enrollments: [] }))
          : Promise.resolve({ enrollments: [] }),
        typeof api.getAdminCourses === 'function'
          ? api.getAdminCourses({ limit: 100 }).catch(() => ({ courses: [] }))
          : typeof api.getCourses === 'function'
            ? api.getCourses().catch(() => ({ courses: [] }))
            : Promise.resolve({ courses: [] }),
      ]);

      setUsers(uRes.users || []);
      setEnrollments(eRes.enrollments || []);
      const catalogCourses = cRes.courses || [];
      setCourses(catalogCourses);
      setEnrollCourseId((prev) => prev || (catalogCourses[0]?.id ?? ''));
    } finally {
      setIsLoading(false);
    }
  }, [roleFilter, accountStatusFilter, migratedOnly]);

  useEffect(() => {
    void loadMarketplaceDirectory();
  }, [loadMarketplaceDirectory]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) {
      onNotify?.('Missing details', 'Provide both full name and email.', 'error');
      return;
    }
    if (typeof api.createAdminUser !== 'function') return;
    setIsCreatingUser(true);
    try {
      await api.createAdminUser({
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword.trim() || undefined,
        role: newRole,
      });
      onNotify?.('User Created', `Provisioned ${newRole} account for ${newEmail}.`, 'success');
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      await loadMarketplaceDirectory();
      onRefreshMetrics?.();
    } catch (err: any) {
      onNotify?.('Create failed', err?.message || 'Unable to provision marketplace user.', 'error');
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleToggleAccountStatus = async (user: IUser, nextStatus: 'ACTIVE' | 'SUSPENDED' | 'DISABLED') => {
    if (typeof api.updateAdminUserStatus !== 'function') return;
    setStatusBusyUserId(user.id);
    try {
      await api.updateAdminUserStatus(user.id, nextStatus, `Status updated via Admin Console to ${nextStatus}`);
      onNotify?.(
        'Account Updated',
        `${user.fullName || user.email} marked ${nextStatus}.`,
        nextStatus === 'ACTIVE' ? 'success' : 'warning'
      );
      await loadMarketplaceDirectory();
      onRefreshMetrics?.();
    } catch (err: any) {
      onNotify?.('Status update failed', err?.message || 'Unable to update user status.', 'error');
    } finally {
      setStatusBusyUserId(null);
    }
  };

  const handleManualEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollStudentEmail.trim() || !enrollCourseId) {
      onNotify?.('Missing fields', 'Enter learner email or ID and choose a course.', 'error');
      return;
    }
    if (typeof api.createManualEnrollment !== 'function') return;
    setIsCreatingEnrollment(true);
    try {
      await api.createManualEnrollment({
        studentEmail: enrollStudentEmail.includes('@') ? enrollStudentEmail.trim() : undefined,
        studentId: !enrollStudentEmail.includes('@') ? enrollStudentEmail.trim() : undefined,
        courseId: enrollCourseId,
        status: enrollStatus,
      });
      onNotify?.('Enrollment Saved', `Assigned ${enrollStudentEmail} (${enrollStatus}).`, 'success');
      setEnrollStudentEmail('');
      await loadMarketplaceDirectory();
      onRefreshMetrics?.();
    } catch (err: any) {
      onNotify?.('Enrollment failed', err?.message || 'Unable to enroll learner manually.', 'error');
    } finally {
      setIsCreatingEnrollment(false);
    }
  };

  const handleStatusChange = async (enrollmentId: string, status: IEnrollment['status']) => {
    if (typeof api.updateEnrollmentStatus !== 'function') return;
    try {
      await api.updateEnrollmentStatus(enrollmentId, status);
      onNotify?.('Enrollment Updated', `Status changed to ${status}.`, 'success');
      await loadMarketplaceDirectory();
      onRefreshMetrics?.();
    } catch (err: any) {
      onNotify?.('Update failed', err?.message || 'Unable to update enrollment status.', 'error');
    }
  };

  const inputCls =
    'w-full h-9 px-3 rounded-lg border border-input bg-surface text-xs sm:text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20';

  const q = directorySearch.trim().toLowerCase();

  const filteredUsers = q
    ? users.filter((u) => {
        const displayName = (u.fullName || (u as any).name || '').toLowerCase();
        const roleVal = (u.activeRole || (u as any).role || '').toLowerCase();
        const migrated = (u.migratedFromRole || '').toLowerCase();
        return (
          displayName.includes(q) ||
          u.email.toLowerCase().includes(q) ||
          roleVal.includes(q) ||
          migrated.includes(q)
        );
      })
    : users;

  const filteredEnrollments = q
    ? enrollments.filter((enr) => {
        const studentName = (enr.student?.fullName || enr.student?.name || '').toLowerCase();
        return (
          studentName.includes(q) ||
          enr.student?.email?.toLowerCase().includes(q) ||
          enr.course?.title?.toLowerCase().includes(q) ||
          enr.status?.toLowerCase().includes(q)
        );
      })
    : enrollments;

  const pagedUsers = filteredUsers.slice((usersPage - 1) * PAGE_SIZE, usersPage * PAGE_SIZE);
  const pagedEnrollments = filteredEnrollments.slice((enrollmentsPage - 1) * PAGE_SIZE, enrollmentsPage * PAGE_SIZE);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-xs">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-foreground m-0 flex items-center gap-2">
            <ShieldCheck size={18} className="text-blue-700 dark:text-sky-400" />
            <span>Marketplace Users, Roles Review &amp; Enrollments</span>
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5 mb-0">
            Audit migrated accounts, suspend or restore sessions, and manage marketplace enrollments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by Marketplace Role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setUsersPage(1);
            }}
            className="h-9 px-3 rounded-lg border border-input bg-surface text-xs sm:text-sm font-semibold text-foreground"
          >
            <option value="ALL">All Roles</option>
            <option value="LEARNER">Learners</option>
            <option value="INSTRUCTOR">Instructors</option>
            <option value="ADMIN">Platform Admins</option>
          </select>

          <select
            aria-label="Filter by Account Status"
            value={accountStatusFilter}
            onChange={(e) => {
              setAccountStatusFilter(e.target.value);
              setUsersPage(1);
            }}
            className="h-9 px-3 rounded-lg border border-input bg-surface text-xs sm:text-sm font-semibold text-foreground"
          >
            <option value="ALL">All Account States</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="DISABLED">Disabled</option>
          </select>

          <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-input bg-surface text-xs font-semibold text-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={migratedOnly}
              onChange={(e) => {
                setMigratedOnly(e.target.checked);
                setUsersPage(1);
              }}
              className="accent-blue-600 cursor-pointer"
            />
            <span>Migrated Roles Only</span>
          </label>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            isLoading={isLoading}
            onClick={() => void loadMarketplaceDirectory()}
            icon={<RefreshCw size={13} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Forms Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleCreateUser}
          className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col gap-3"
        >
          <div className="flex items-center gap-2 font-extrabold text-sm text-foreground">
            <UserPlus size={16} className="text-blue-700 dark:text-sky-400" />
            <span>Provision Marketplace Account</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground mb-1">Full Name *</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Jordan Rivera"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground mb-1">Email *</label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="user@domain.com"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground mb-1">Initial Role *</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as 'LEARNER' | 'INSTRUCTOR')}
                className={inputCls}
              >
                <option value="LEARNER">Learner</option>
                <option value="INSTRUCTOR">Instructor</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground mb-1">Temporary Password (Optional)</label>
              <input
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars (or auto-generated)"
                className={inputCls}
              />
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <Button type="submit" size="sm" variant="primary" isLoading={isCreatingUser}>
              Add Marketplace User
            </Button>
          </div>
        </form>

        <form
          onSubmit={handleManualEnroll}
          className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col gap-3"
        >
          <div className="flex items-center gap-2 font-extrabold text-sm text-foreground">
            <BookOpen size={16} className="text-emerald-700 dark:text-emerald-400" />
            <span>Manual Course Enrollment Grant</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground mb-1">Learner Email or ID *</label>
              <input
                type="text"
                value={enrollStudentEmail}
                onChange={(e) => setEnrollStudentEmail(e.target.value)}
                placeholder="learner@domain.com"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground mb-1">Target Course *</label>
              <select
                value={enrollCourseId}
                onChange={(e) => setEnrollCourseId(e.target.value)}
                className={inputCls}
                required
              >
                {courses.length === 0 ? (
                  <option value="">No courses available</option>
                ) : (
                  courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground mb-1">Initial Status</label>
              <select
                value={enrollStatus}
                onChange={(e) => setEnrollStatus(e.target.value as IEnrollment['status'])}
                className={inputCls}
              >
                <option value="ENROLLED">Enrolled</option>
                <option value="ACTIVE">Active</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="EXPIRED">Expired</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <Button type="submit" size="sm" variant="primary" isLoading={isCreatingEnrollment}>
              Assign Enrollment
            </Button>
          </div>
        </form>
      </div>

      {/* Directory Search */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="relative w-full sm:w-96">
          <Search size={14} className="text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={directorySearch}
            onChange={(e) => {
              setDirectorySearch(e.target.value);
              setEnrollmentsPage(1);
              setUsersPage(1);
            }}
            placeholder="Search users, migrated roles, emails, or courses..."
            className={inputCls.replace('px-3', 'pl-9 pr-3')}
          />
        </div>
      </div>

      {/* Users & Roles Review Table */}
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h4 className="text-sm font-extrabold text-foreground m-0 flex items-center gap-2">
            <Users size={16} className="text-blue-700 dark:text-sky-400" />
            <span>Marketplace Accounts &amp; Migrated Roles ({filteredUsers.length})</span>
          </h4>
        </div>
        {filteredUsers.length === 0 ? (
          <EmptyState
            icon={<Users size={28} />}
            title="No Matching Accounts"
            description="Adjust your role, account state, or migration filter."
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <tr>
                  <TableHead>User</TableHead>
                  <TableHead>Roles</TableHead>
                  <TableHead>Migration Audit</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Controls</TableHead>
                </tr>
              </TableHeader>
              <TableBody>
                {pagedUsers.map((u) => {
                  const displayName = u.fullName || (u as any).name || u.email;
                  const roleVal = u.activeRole || (u as any).role || 'LEARNER';
                  const authRoles = Array.isArray(u.authorizedRoles) ? u.authorizedRoles : [roleVal];
                  const acctStatus = u.accountStatus || 'ACTIVE';
                  const isSuspendedOrDisabled = acctStatus !== 'ACTIVE';

                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="font-bold text-foreground">{displayName}</div>
                        <div className="text-[11px] text-muted-foreground">{u.email}</div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1 items-center">
                          <Badge variant={roleVal === 'ADMIN' || roleVal === 'PLATFORM_ADMIN' ? 'danger' : 'primary'} size="sm">
                            {roleVal}
                          </Badge>
                          {authRoles
                            .filter((r) => r !== roleVal)
                            .map((r) => (
                              <Badge key={r} variant="neutral" size="sm">
                                +{r}
                              </Badge>
                            ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        {u.migratedFromRole ? (
                          <Badge variant="pending" size="sm">
                            Migrated: {u.migratedFromRole}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">Native</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={acctStatus === 'ACTIVE' ? 'verified' : acctStatus === 'SUSPENDED' ? 'pending' : 'danger'}
                          size="sm"
                        >
                          {acctStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex gap-1.5 items-center justify-end">
                          {isSuspendedOrDisabled ? (
                            <Button
                              size="sm"
                              variant="primary"
                              isLoading={statusBusyUserId === u.id}
                              onClick={() => void handleToggleAccountStatus(u, 'ACTIVE')}
                              icon={<PlayCircle size={12} />}
                            >
                              Activate
                            </Button>
                          ) : (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                isLoading={statusBusyUserId === u.id}
                                onClick={() => void handleToggleAccountStatus(u, 'SUSPENDED')}
                                icon={<PauseCircle size={12} />}
                              >
                                Suspend
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                isLoading={statusBusyUserId === u.id}
                                onClick={() => void handleToggleAccountStatus(u, 'DISABLED')}
                                icon={<ShieldAlert size={12} />}
                              >
                                Disable
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination
              currentPage={usersPage}
              totalItems={filteredUsers.length}
              pageSize={PAGE_SIZE}
              onPageChange={setUsersPage}
            />
          </>
        )}
      </div>

      {/* Enrollments Table */}
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h4 className="text-sm font-extrabold text-foreground m-0">
            Marketplace Enrollments ({filteredEnrollments.length})
          </h4>
        </div>
        {filteredEnrollments.length === 0 ? (
          <EmptyState
            icon={<BookOpen size={28} />}
            title="No Enrollments Found"
            description="Assign learners manually above or adjust your search filter."
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <tr>
                  <TableHead>Learner</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Update Status</TableHead>
                </tr>
              </TableHeader>
              <TableBody>
                {pagedEnrollments.map((enr) => {
                  const sId = enr.student?.id || (enr as any).learnerId || (enr as any).studentId || '';
                  const studentName = enr.student?.fullName || enr.student?.name || sId;
                  const progressVal = (enr as any).progressPct ?? enr.progressPercentage ?? 0;
                  return (
                    <TableRow key={enr.id}>
                      <TableCell>
                        <div className="font-bold text-foreground">{studentName}</div>
                        <div className="text-[11px] text-muted-foreground">{enr.student?.email || ''}</div>
                      </TableCell>
                      <TableCell className="font-semibold">
                        {enr.course?.title || enr.courseId}
                      </TableCell>
                      <TableCell className="w-36">
                        <ProgressBar
                          value={progressVal}
                          showValue
                          size="sm"
                          tone={progressVal >= 100 ? 'emerald' : 'primary'}
                        />
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            enr.status === 'ACTIVE' || enr.status === 'ENROLLED' || enr.status === 'COMPLETED'
                              ? 'verified'
                              : enr.status === 'CANCELLED' || enr.status === 'EXPIRED' || enr.status === 'REJECTED' || enr.status === 'REFUNDED'
                                ? 'danger'
                                : 'pending'
                          }
                          size="sm"
                        >
                          {enr.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <select
                          aria-label={`Enrollment status for ${enr.student?.email || sId}`}
                          value={enr.status}
                          onChange={(e) => handleStatusChange(enr.id, e.target.value as IEnrollment['status'])}
                          className="h-8 px-2 rounded-lg border border-input bg-surface text-xs font-semibold text-foreground"
                        >
                          <option value="ACTIVE">ACTIVE</option>
                          <option value="ENROLLED">ENROLLED</option>
                          <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="CANCELLED">CANCELLED</option>
                          <option value="EXPIRED">EXPIRED</option>
                        </select>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination
              currentPage={enrollmentsPage}
              totalItems={filteredEnrollments.length}
              pageSize={PAGE_SIZE}
              onPageChange={setEnrollmentsPage}
            />
          </>
        )}
      </div>
    </div>
  );
};
