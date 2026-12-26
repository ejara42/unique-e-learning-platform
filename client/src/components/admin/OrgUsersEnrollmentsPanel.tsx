import React, { useState, useEffect } from 'react';
import { api } from '../../api';
import { ICourse, IEnrollment, ITenant, IUser } from '../../types';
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
import { UserPlus, BookOpen, RefreshCw, Users, ShieldCheck, Search } from 'lucide-react';

interface OrgUsersEnrollmentsPanelProps {
  tenants?: ITenant[];
  defaultTenantId?: string;
  allowTenantSwitch?: boolean;
  allowAdminProvisioning?: boolean;
  onNotify?: (title: string, description: string, tone: 'success' | 'error' | 'warning' | 'info') => void;
}

export const OrgUsersEnrollmentsPanel: React.FC<OrgUsersEnrollmentsPanelProps> = ({
  tenants = [],
  defaultTenantId = '',
  allowTenantSwitch = false,
  allowAdminProvisioning = false,
  onNotify,
}) => {
  const [selectedTenantId, setSelectedTenantId] = useState(defaultTenantId);
  const [users, setUsers] = useState<IUser[]>([]);
  const [enrollments, setEnrollments] = useState<
    Array<
      IEnrollment & {
        student?: { id: string; name: string; email: string } | null;
        course?: { id: string; title: string } | null;
      }
    >
  >([]);
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [directorySearch, setDirectorySearch] = useState('');
  const [enrollmentsPage, setEnrollmentsPage] = useState(1);
  const [usersPage, setUsersPage] = useState(1);
  const PAGE_SIZE = 8;

  // Create user state
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'INSTRUCTOR' | 'STUDENT' | 'INSTITUTION_ADMIN'>('STUDENT');
  const [newPassword, setNewPassword] = useState('');
  const [isCreatingUser, setIsCreatingUser] = useState(false);

  // Manual enrollment state
  const [enrollStudentEmail, setEnrollStudentEmail] = useState('');
  const [enrollCourseId, setEnrollCourseId] = useState('');
  const [enrollStatus, setEnrollStatus] = useState<IEnrollment['status']>('ACTIVE');
  const [isCreatingEnrollment, setIsCreatingEnrollment] = useState(false);

  useEffect(() => {
    if (defaultTenantId && !selectedTenantId) {
      setSelectedTenantId(defaultTenantId);
    }
  }, [defaultTenantId, selectedTenantId]);

  const loadOrgData = async () => {
    setIsLoading(true);
    try {
      const [uRes, eRes, cRes] = await Promise.all([
        typeof api.getAdminUsers === 'function'
          ? api.getAdminUsers(selectedTenantId ? { tenantId: selectedTenantId } : undefined).catch(() => ({ users: [] }))
          : Promise.resolve({ users: [] }),
        typeof api.getAdminEnrollments === 'function'
          ? api
              .getAdminEnrollments(selectedTenantId ? { tenantId: selectedTenantId } : undefined)
              .catch(() => ({ enrollments: [] }))
          : Promise.resolve({ enrollments: [] }),
        typeof api.getCourses === 'function'
          ? api.getCourses().catch(() => ({ courses: [] }))
          : Promise.resolve({ courses: [] }),
      ]);

      setUsers(uRes.users || []);
      setEnrollments(eRes.enrollments || []);
      const filteredCourses = selectedTenantId
        ? (cRes.courses || []).filter((c) => !c.tenantId || c.tenantId === selectedTenantId)
        : cRes.courses || [];
      setCourses(filteredCourses);
      if (filteredCourses.length > 0 && !enrollCourseId) {
        setEnrollCourseId(filteredCourses[0].id);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadOrgData();
  }, [selectedTenantId]);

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
        tenantId: selectedTenantId || undefined,
      });
      onNotify?.('User Created', `Created ${newRole.replace('_', ' ')} account for ${newEmail}.`, 'success');
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      await loadOrgData();
    } catch (err: any) {
      onNotify?.('Create failed', err?.message || 'Unable to create organization user.', 'error');
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleManualEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollStudentEmail.trim() || !enrollCourseId) {
      onNotify?.('Missing fields', 'Enter student email or ID and choose a course.', 'error');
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
      await loadOrgData();
    } catch (err: any) {
      onNotify?.('Enrollment failed', err?.message || 'Unable to enroll student manually.', 'error');
    } finally {
      setIsCreatingEnrollment(false);
    }
  };

  const handleStatusChange = async (enrollmentId: string, status: IEnrollment['status']) => {
    if (typeof api.updateEnrollmentStatus !== 'function') return;
    try {
      await api.updateEnrollmentStatus(enrollmentId, status);
      onNotify?.('Enrollment Updated', `Status changed to ${status}.`, 'success');
      await loadOrgData();
    } catch (err: any) {
      onNotify?.('Update failed', err?.message || 'Unable to update enrollment status.', 'error');
    }
  };

  const inputCls =
    'w-full h-9 px-3 rounded-lg border border-input bg-surface text-xs sm:text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-xs">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-foreground m-0 flex items-center gap-2">
            <ShieldCheck size={18} className="text-blue-700 dark:text-sky-400" />
            <span>Organization Users &amp; Course Enrollments</span>
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5 mb-0">
            Manage tenant-scoped instructors, students, and strict enrollment access controls.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {allowTenantSwitch && tenants.length > 0 && (
            <select
              aria-label="Filter by Organization"
              value={selectedTenantId}
              onChange={(e) => setSelectedTenantId(e.target.value)}
              className="h-9 px-3 rounded-lg border border-input bg-surface text-xs sm:text-sm font-semibold text-foreground"
            >
              <option value="">All Organizations</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            isLoading={isLoading}
            onClick={loadOrgData}
            icon={<RefreshCw size={13} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Forms Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Create Org User */}
        <form
          onSubmit={handleCreateUser}
          className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col gap-3"
        >
          <div className="flex items-center gap-2 font-extrabold text-sm text-foreground">
            <UserPlus size={16} className="text-blue-700 dark:text-sky-400" />
            <span>Provision Organization User</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground mb-1">Full Name *</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Faculty Full Name"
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
                placeholder="user@organization.edu"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground mb-1">Role *</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as any)}
                className={inputCls}
              >
                <option value="STUDENT">Student</option>
                <option value="INSTRUCTOR">Instructor</option>
                {allowAdminProvisioning && (
                  <option value="INSTITUTION_ADMIN">Organization Admin</option>
                )}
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
              Add User
            </Button>
          </div>
        </form>

        {/* Manual Enrollment */}
        <form
          onSubmit={handleManualEnroll}
          className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col gap-3"
        >
          <div className="flex items-center gap-2 font-extrabold text-sm text-foreground">
            <BookOpen size={16} className="text-emerald-700 dark:text-emerald-400" />
            <span>Manual Course Enrollment</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-muted-foreground mb-1">Student Email or ID *</label>
              <input
                type="text"
                value={enrollStudentEmail}
                onChange={(e) => setEnrollStudentEmail(e.target.value)}
                placeholder="student@organization.edu"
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
                <option value="ACTIVE">Active (Enrolled)</option>
                <option value="PENDING_APPROVAL">Pending Approval</option>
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

      {/* Directory Search & Tables */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="relative w-full sm:w-80">
          <Search size={14} className="text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={directorySearch}
            onChange={(e) => {
              setDirectorySearch(e.target.value);
              setEnrollmentsPage(1);
              setUsersPage(1);
            }}
            placeholder="Filter users or enrollments by name, email, course..."
            className={inputCls.replace('px-3', 'pl-9 pr-3')}
          />
        </div>
      </div>

      {/* Enrollments Table */}
      {(() => {
        const q = directorySearch.trim().toLowerCase();
        const filteredEnrollments = q
          ? enrollments.filter(
              (enr) =>
                enr.student?.name?.toLowerCase().includes(q) ||
                enr.student?.email?.toLowerCase().includes(q) ||
                enr.course?.title?.toLowerCase().includes(q) ||
                enr.status?.toLowerCase().includes(q)
            )
          : enrollments;
        const pagedEnrollments = filteredEnrollments.slice(
          (enrollmentsPage - 1) * PAGE_SIZE,
          enrollmentsPage * PAGE_SIZE
        );

        return (
          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h4 className="text-sm font-extrabold text-foreground m-0">
                Course Enrollments ({filteredEnrollments.length})
              </h4>
            </div>
            {filteredEnrollments.length === 0 ? (
              <EmptyState
                icon={<BookOpen size={28} />}
                title="No Enrollments Found"
                description="Enroll students manually above or adjust your search filter."
              />
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <tr>
                      <TableHead>Student</TableHead>
                      <TableHead>Course</TableHead>
                      <TableHead>Progress</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Update Status</TableHead>
                    </tr>
                  </TableHeader>
                  <TableBody>
                    {pagedEnrollments.map((enr) => {
                      const sId = enr.student?.id || (enr as any).studentId || '';
                      const progressVal = (enr as any).progressPct ?? enr.progressPercentage ?? 0;
                      return (
                        <TableRow key={enr.id}>
                          <TableCell>
                            <div className="font-bold text-foreground">{enr.student?.name || sId}</div>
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
                                  : enr.status === 'CANCELLED' || enr.status === 'EXPIRED' || enr.status === 'REJECTED'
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
        );
      })()}

      {/* Users Table */}
      {(() => {
        const q = directorySearch.trim().toLowerCase();
        const filteredUsers = q
          ? users.filter((u) => {
              const displayName = (u.fullName || (u as any).name || '').toLowerCase();
              const roleVal = (u.activeRole || (u as any).role || '').toLowerCase();
              return (
                displayName.includes(q) ||
                u.email.toLowerCase().includes(q) ||
                roleVal.includes(q)
              );
            })
          : users;
        const pagedUsers = filteredUsers.slice((usersPage - 1) * PAGE_SIZE, usersPage * PAGE_SIZE);

        return (
          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Users size={16} className="text-muted-foreground" />
              <h4 className="text-sm font-extrabold text-foreground m-0">
                Directory Users ({filteredUsers.length})
              </h4>
            </div>
            {filteredUsers.length === 0 ? (
              <p className="text-xs text-muted-foreground">No organization users match this scope or filter.</p>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <tr>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Organization ID</TableHead>
                    </tr>
                  </TableHeader>
                  <TableBody>
                    {pagedUsers.map((u) => {
                      const displayName = u.fullName || (u as any).name || u.email;
                      const roleVal = u.activeRole || (u as any).role || 'STUDENT';
                      return (
                        <TableRow key={u.id}>
                          <TableCell className="font-bold">{displayName}</TableCell>
                          <TableCell className="text-muted-foreground">{u.email}</TableCell>
                          <TableCell>
                            <Badge variant="primary" size="sm">
                              {roleVal.replace('_', ' ')}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-muted-foreground">
                            {u.institutionId || 'global'}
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
        );
      })()}
    </div>
  );
};
