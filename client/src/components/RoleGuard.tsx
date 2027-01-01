import React from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { UserRole } from '../types';
import { ShieldAlert, Lock, ArrowLeft, LogIn, UserPlus } from 'lucide-react';
import { Button } from './ui';

interface RoleGuardProps {
  allowedRoles: UserRole[];
  workspaceName: string;
  description: string;
  children: React.ReactNode;
}

export const RoleGuard: React.FC<RoleGuardProps> = ({
  allowedRoles,
  workspaceName,
  description,
  children,
}) => {
  const { currentUser, setCurrentPage, switchUserRole } = useApp();

  const isRoleAuthorized = (allowed: UserRole[], actual?: UserRole | null) => {
    if (!actual) return false;
    if (allowed.includes(actual)) return true;
    if ((actual === 'ADMIN' || actual === 'PLATFORM_ADMIN') && (allowed.includes('ADMIN') || allowed.includes('PLATFORM_ADMIN'))) {
      return true;
    }
    if (
      (actual === 'LEARNER' || actual === 'STUDENT' || actual === 'INDEPENDENT_LEARNER') &&
      (allowed.includes('LEARNER') || allowed.includes('STUDENT') || allowed.includes('INDEPENDENT_LEARNER'))
    ) {
      return true;
    }
    return false;
  };

  // If user holds activeRole or a non-admin authorizedRole matching allowedRoles, grant access seamlessly (no mode switching!)
  const checkRoleAccess = (allowed: UserRole[], user?: typeof currentUser) => {
    if (!user) return false;
    if (isRoleAuthorized(allowed, user.activeRole)) return true;
    const allowedNonAdmin = allowed.filter((r) => r !== 'ADMIN' && r !== 'PLATFORM_ADMIN');
    if (allowedNonAdmin.length > 0 && Array.isArray(user.authorizedRoles)) {
      return user.authorizedRoles.some(
        (r) => r !== 'ADMIN' && r !== 'PLATFORM_ADMIN' && isRoleAuthorized(allowedNonAdmin, r)
      );
    }
    return false;
  };

  if (currentUser && checkRoleAccess(allowedRoles, currentUser)) {
    return <>{children}</>;
  }

  const roleLabels: Record<string, string> = {
    LEARNER: 'Learner',
    STUDENT: 'Learner',
    INDEPENDENT_LEARNER: 'Independent Learner',
    INSTRUCTOR: 'Instructor',
    ADMIN: 'Marketplace Administrator',
    PLATFORM_ADMIN: 'Marketplace Administrator',
  };

  // Case 1: Unauthenticated (No user session) -> Strict Authentication Wall
  if (!currentUser) {
    return (
      <div className="min-h-[82vh] flex items-center justify-center px-5 py-12 bg-mesh-hero relative overflow-hidden">
        <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern opacity-40 pointer-events-none" />
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 max-w-[540px] w-full bg-card/95 backdrop-blur-md rounded-3xl border border-border shadow-elevated px-6 py-10 sm:px-9 sm:py-11 text-center"
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-500/20 dark:to-indigo-500/20 text-blue-700 dark:text-sky-300 border border-blue-200/70 dark:border-blue-500/30 ring-8 ring-blue-50/50 dark:ring-blue-500/10 flex items-center justify-center mx-auto mb-5 shadow-xs">
            <Lock size={26} />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-surface-subtle border border-border rounded-full text-[11px] font-bold text-foreground uppercase tracking-wider mb-3">
            Protected Workspace
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground mb-2.5 tracking-tight">
            {workspaceName}
          </h2>

          <p className="text-sm text-muted-foreground leading-relaxed mb-7 max-w-[440px] mx-auto">
            {description} Access is restricted to registered and verified{' '}
            <strong className="text-foreground">
              {allowedRoles.map((r) => roleLabels[r] || r).join(', ')}
            </strong>{' '}
            accounts. Please authenticate to continue.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="primary"
              size="md"
              onClick={() => setCurrentPage('login')}
              className="px-6 py-2.5 text-sm font-semibold"
              leftIcon={<LogIn size={16} />}
            >
              Sign In to Account
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setCurrentPage('register')}
              className="px-6 py-2.5 text-sm font-semibold"
              leftIcon={<UserPlus size={16} />}
            >
              Register Account
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  // Case 2: Authenticated with Insufficient Role -> Access Denied Wall
  const availableRole = currentUser.authorizedRoles?.find((r) => isRoleAuthorized(allowedRoles, r));
  const hasAlternativeAuthorizedRole = Boolean(availableRole);

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-5 py-12 bg-mesh-hero relative overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern opacity-40 pointer-events-none" />
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 max-w-[560px] w-full bg-card/95 backdrop-blur-md rounded-3xl border border-border shadow-elevated px-6 py-9 sm:px-9 sm:py-10 text-center"
      >
        <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 border border-red-200/80 dark:border-red-500/30 ring-8 ring-red-50/50 dark:ring-red-500/10 flex items-center justify-center mx-auto mb-5">
          <ShieldAlert size={26} />
        </div>

        <h2 className="text-2xl font-extrabold text-foreground mb-2 tracking-tight">
          Access Denied: Insufficient Privileges
        </h2>

        <p className="text-sm text-muted-foreground leading-relaxed mb-6">
          You are signed in as <strong className="text-foreground">{currentUser.fullName}</strong> with role{' '}
          <strong className="text-foreground">{currentUser.activeRole.replace('_', ' ')}</strong>. This workspace requires{' '}
          <strong className="text-foreground">{allowedRoles.map((r) => roleLabels[r] || r).join(' or ')}</strong> credentials.
        </p>

        {hasAlternativeAuthorizedRole && availableRole ? (
          <div className="bg-gradient-to-br from-blue-50 to-indigo-50/70 dark:from-blue-500/15 dark:to-indigo-500/15 border border-blue-200/80 dark:border-blue-500/30 rounded-2xl p-4 sm:p-5 mb-6 text-left">
            <div className="text-sm font-bold text-blue-800 dark:text-sky-300 mb-1">
              Authorized Role Detected
            </div>
            <p className="text-xs text-blue-900/90 dark:text-sky-200/90 mb-3.5 leading-relaxed">
              Your account has registered permission to assume the{' '}
              <strong>{roleLabels[availableRole] || availableRole}</strong> role.
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => switchUserRole(availableRole)}
              className="px-4 py-2 text-xs sm:text-sm"
            >
              Switch Active Role to {roleLabels[availableRole] || availableRole}
            </Button>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              if (currentUser.activeRole === 'ADMIN' || currentUser.activeRole === 'PLATFORM_ADMIN') {
                setCurrentPage('admin-dashboard');
              } else if (currentUser.activeRole === 'INSTRUCTOR') {
                setCurrentPage('teacher-studio');
              } else {
                setCurrentPage('learner-dashboard');
              }
            }}
            className="px-5 py-2.5 text-sm font-semibold"
            leftIcon={<ArrowLeft size={15} />}
          >
            Return to My Workspace
          </Button>
        </div>
      </motion.div>
    </div>
  );
};
