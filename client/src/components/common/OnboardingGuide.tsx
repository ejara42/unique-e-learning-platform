import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  Circle,
  Compass,
  UserCheck,
  BookOpen,
  Palette,
  ShieldCheck,
  Sparkles,
  X,
  ArrowRight,
  GraduationCap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button, ProgressBar } from '../ui';
import { cn } from '../../lib/utils';

interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  actionLabel: string;
  onAction: () => void;
  icon: React.ReactNode;
}

interface OnboardingGuideProps {
  enrolledCount?: number;
  completedCount?: number;
  authoredCourseCount?: number;
  brandConfigured?: boolean;
  institutionCount?: number;
  onOpenProfileSettings?: () => void;
  onJumpToCatalog?: () => void;
  onJumpToCreateCourse?: () => void;
  onJumpToBranding?: () => void;
}

export const OnboardingGuide: React.FC<OnboardingGuideProps> = ({
  enrolledCount = 0,
  authoredCourseCount = 0,
  brandConfigured = false,
  institutionCount = 0,
  onOpenProfileSettings,
  onJumpToCatalog,
  onJumpToCreateCourse,
  onJumpToBranding,
}) => {
  const { currentUser, setCurrentPage, activeTenant } = useApp();
  const storageKey = currentUser?.id ? `edusphere_onboarding_dismissed_${currentUser.id}` : 'edusphere_onboarding_dismissed';

  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === 'true';
    } catch {
      return false;
    }
  });

  const role = currentUser?.activeRole;
  const hasBio = Boolean(currentUser?.bio?.trim());
  const hasName = Boolean(currentUser?.fullName?.trim());

  const steps: OnboardingStep[] = useMemo(() => {
    if (!currentUser || !role) return [];

    if (role === 'STUDENT' || role === 'INDEPENDENT_LEARNER') {
      return [
        {
          id: 'learner-profile',
          title: 'Complete Academic Profile',
          description: hasBio
            ? 'Your academic bio is saved for instructor & cohort visibility.'
            : 'Add your learning discipline or academic bio so instructors understand your goals.',
          completed: hasName && hasBio,
          actionLabel: hasBio ? 'Edit Profile' : 'Add Bio',
          onAction: () => onOpenProfileSettings?.(),
          icon: <UserCheck size={15} />,
        },
        {
          id: 'learner-catalog',
          title: 'Enroll in an Accredited Course',
          description:
            enrolledCount > 0
              ? `You are enrolled in ${enrolledCount} curriculum program${enrolledCount === 1 ? '' : 's'}.`
              : 'Explore courses available to your portal and enroll to begin structured lessons.',
          completed: enrolledCount > 0,
          actionLabel: enrolledCount > 0 ? 'My Courses' : 'Explore Courses',
          onAction: () => (enrolledCount > 0 ? setCurrentPage('my-courses') : (onJumpToCatalog ? onJumpToCatalog() : setCurrentPage('landing'))),
          icon: <Compass size={15} />,
        },
        {
          id: 'learner-live',
          title: 'Explore Your Learning Workspace',
          description: 'Review your active modules, scheduled live lectures, and certificate eligibility tracker.',
          completed: enrolledCount > 0 && hasBio,
          actionLabel: 'Live Classrooms',
          onAction: () => setCurrentPage('live-classroom'),
          icon: <GraduationCap size={15} />,
        },
      ];
    }

    if (role === 'INSTRUCTOR') {
      return [
        {
          id: 'instructor-profile',
          title: 'Complete Faculty Profile',
          description: hasBio
            ? 'Faculty biography is configured on your instructor dossier.'
            : 'Add your academic credentials and teaching bio for course detail pages.',
          completed: hasName && hasBio,
          actionLabel: hasBio ? 'Update Bio' : 'Complete Profile',
          onAction: () => onOpenProfileSettings?.(),
          icon: <UserCheck size={15} />,
        },
        {
          id: 'instructor-course',
          title: 'Author Your First Curriculum',
          description:
            authoredCourseCount > 0
              ? `You maintain ${authoredCourseCount} authored course${authoredCourseCount === 1 ? '' : 's'} in the studio.`
              : 'Create structured chapters, upload lessons, and configure proctored assessments.',
          completed: authoredCourseCount > 0,
          actionLabel: authoredCourseCount > 0 ? 'Open Studio' : 'Create Course',
          onAction: () => (onJumpToCreateCourse ? onJumpToCreateCourse() : setCurrentPage('teacher-studio')),
          icon: <BookOpen size={15} />,
        },
      ];
    }

    if (role === 'INSTITUTION_ADMIN') {
      return [
        {
          id: 'inst-profile',
          title: 'Verify Administrator Profile',
          description: 'Keep your institutional leadership contact and security credentials current.',
          completed: hasName && hasBio,
          actionLabel: hasBio ? 'Account Settings' : 'Update Profile',
          onAction: () => onOpenProfileSettings?.(),
          icon: <UserCheck size={15} />,
        },
        {
          id: 'inst-branding',
          title: 'Configure Portal Branding & Seal',
          description:
            brandConfigured || Boolean(activeTenant?.branding?.logoUrl)
              ? 'Official institutional colors, logo, and signatory metadata are configured.'
              : 'Upload your institution logo, colors, and official certificate seal.',
          completed: brandConfigured || Boolean(activeTenant?.branding?.logoUrl),
          actionLabel: 'Customize Portal',
          onAction: () => onJumpToBranding?.(),
          icon: <Palette size={15} />,
        },
      ];
    }

    if (role === 'PLATFORM_ADMIN') {
      return [
        {
          id: 'platform-security',
          title: 'Maintain Superadmin Security',
          description: 'Confirm your administrator profile and rotate credentials regularly.',
          completed: hasName && hasBio,
          actionLabel: 'Security Settings',
          onAction: () => onOpenProfileSettings?.(),
          icon: <ShieldCheck size={15} />,
        },
        {
          id: 'platform-tenants',
          title: 'Govern Accredited Institutions',
          description: `${institutionCount} registered tenant institution${institutionCount === 1 ? '' : 's'} managed across the platform.`,
          completed: institutionCount > 0,
          actionLabel: 'Onboard Tenant',
          onAction: () => setCurrentPage('institution-register'),
          icon: <Compass size={15} />,
        },
      ];
    }

    return [];
  }, [
    currentUser,
    role,
    hasBio,
    hasName,
    enrolledCount,
    authoredCourseCount,
    brandConfigured,
    institutionCount,
    activeTenant,
    onOpenProfileSettings,
    onJumpToCatalog,
    onJumpToCreateCourse,
    onJumpToBranding,
    setCurrentPage,
  ]);

  if (!currentUser || !role || steps.length === 0 || dismissed) {
    return null;
  }

  const completedSteps = steps.filter((s) => s.completed).length;
  const allCompleted = completedSteps === steps.length;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(storageKey, 'true');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <section
      aria-label="Role onboarding checklist"
      className="mb-7 rounded-2xl border border-blue-200/80 dark:border-sky-500/30 bg-gradient-to-br from-[#F0F7FF] via-white to-[#F8FAFC] dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 p-5 sm:p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#2563EB] dark:text-sky-300 bg-blue-100/80 dark:bg-sky-500/15 px-2.5 py-0.5 rounded-full mb-2">
            <Sparkles size={12} />
            <span>Guided Setup • {role.replace(/_/g, ' ')}</span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#102B50] dark:text-white m-0">
            {allCompleted ? 'Workspace Orientation Complete' : 'Complete Your Workspace Setup'}
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 m-0">
            {completedSteps} of {steps.length} recommended steps completed for your role.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="w-28 hidden sm:block">
            <ProgressBar
              value={completedSteps}
              max={steps.length}
              size="sm"
              tone={allCompleted ? 'emerald' : 'gradient'}
            />
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss onboarding checklist"
            title="Dismiss checklist"
            className="w-8 h-8 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div className={cn('grid grid-cols-1 gap-3', steps.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2')}>
        {steps.map((step) => (
          <div
            key={step.id}
            className={cn(
              'rounded-xl border p-4 bg-card/90 flex flex-col justify-between gap-3 transition-colors',
              step.completed
                ? 'border-emerald-200 dark:border-emerald-500/30'
                : 'border-border hover:border-[#2563EB]/60 dark:hover:border-sky-400/50'
            )}
          >
            <div className="flex items-start gap-2.5">
              <div
                className={cn(
                  'mt-0.5 shrink-0',
                  step.completed ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#2563EB] dark:text-sky-400'
                )}
              >
                {step.completed ? <CheckCircle2 size={17} /> : <Circle size={17} />}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-foreground flex items-center gap-1.5">
                  {step.title}
                </div>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed m-0">
                  {step.description}
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                variant={step.completed ? 'secondary' : 'primary'}
                size="sm"
                onClick={step.onAction}
                rightIcon={<ArrowRight size={13} />}
              >
                {step.actionLabel}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
