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

  // If user is authenticated and has an allowed activeRole, grant access
  if (currentUser && allowedRoles.includes(currentUser.activeRole)) {
    return <>{children}</>;
  }

  const roleLabels: Record<string, string> = {
    STUDENT: 'Student / Learner',
    INDEPENDENT_LEARNER: 'Self-Paced Learner',
    INSTRUCTOR: 'Faculty Instructor',
    INSTITUTION_ADMIN: 'Institution Administrator / Principal',
    PLATFORM_ADMIN: 'Platform Superadmin',
  };

  // Case 1: Unauthenticated (No user session) -> Strict Authentication Wall
  if (!currentUser) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-5 py-10 bg-slate-50">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="max-w-[540px] w-full bg-white rounded-2xl border border-slate-200 shadow-lg px-6 py-9 sm:px-8 sm:py-10 text-center"
        >
          <div className="w-14 h-14 rounded-full bg-blue-50 text-blue-700 border border-blue-100 flex items-center justify-center mx-auto mb-4">
            <Lock size={26} />
          </div>

          <div className="inline-block px-3 py-1 bg-slate-100 rounded-full text-xs font-bold text-slate-600 uppercase tracking-wider mb-3">
            Protected Workspace
          </div>

          <h2 className="text-2xl font-extrabold text-slate-900 mb-2 tracking-tight">
            {workspaceName}
          </h2>

          <p className="text-sm text-slate-500 leading-relaxed mb-7 max-w-[440px] mx-auto">
            {description} Access is restricted to registered and verified{' '}
            <strong className="text-slate-700">
              {allowedRoles.map((r) => roleLabels[r] || r).join(', ')}
            </strong>{' '}
            accounts. Please authenticate to continue.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="primary"
              size="md"
              onClick={() => setCurrentPage('login')}
              className="px-5 py-2.5 text-sm font-semibold"
              leftIcon={<LogIn size={16} />}
            >
              Sign In to Account
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setCurrentPage('register')}
              className="px-5 py-2.5 text-sm font-semibold"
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
  const hasAlternativeAuthorizedRole = currentUser.authorizedRoles?.some((r) => allowedRoles.includes(r));
  const availableRole = currentUser.authorizedRoles?.find((r) => allowedRoles.includes(r));

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-5 py-10 bg-slate-50">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="max-w-[560px] w-full bg-white rounded-2xl border border-slate-200 shadow-lg px-6 py-8 sm:px-8 sm:py-9 text-center"
      >
        <div className="w-14 h-14 rounded-full bg-red-50 text-red-600 border border-red-100 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={26} />
        </div>

        <h2 className="text-2xl font-extrabold text-slate-900 mb-2 tracking-tight">
          Access Denied: Insufficient Privileges
        </h2>

        <p className="text-sm text-slate-500 leading-relaxed mb-5">
          You are signed in as <strong className="text-slate-800">{currentUser.fullName}</strong> with role{' '}
          <strong className="text-slate-800">{currentUser.activeRole.replace('_', ' ')}</strong>. This workspace requires{' '}
          <strong className="text-slate-800">{allowedRoles.map((r) => roleLabels[r] || r).join(' or ')}</strong> credentials.
        </p>

        {hasAlternativeAuthorizedRole && availableRole ? (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-5 text-left">
            <div className="text-sm font-bold text-blue-800 mb-1">
              Authorized Role Detected
            </div>
            <p className="text-xs text-blue-900 mb-3 leading-relaxed">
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
              if (currentUser.activeRole === 'PLATFORM_ADMIN' || currentUser.activeRole === 'INSTITUTION_ADMIN') {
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
