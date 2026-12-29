import { config } from '../config';
import { connectMongoDB, disconnectMongoDB, connectionState } from '../data/mongoConnection';
import { CourseModel, UserModel } from '../models';

export type MigrationMode = 'dry-run' | 'apply' | 'verify';

export interface Phase2MigrationSummary {
  mode: MigrationMode;
  scannedUsers: number;
  updatedUsers: number;
  preservedAdmins: number;
  demotedInstitutionAdmins: number;
  preservedInstructors: number;
  migratedLearners: number;
  anomalies: string[];
}

export function computePhase2UserTargetState(
  user: any,
  authoredCourseCount: number
): {
  globalRole: 'PLATFORM_SUPERADMIN' | 'STANDARD_USER';
  activeRole: string;
  authorizedRoles: string[];
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DISABLED';
  needsAdminReview: boolean;
  migratedFromRole: string | null;
  bumpTokenVersion: boolean;
} {
  const existingAuthRoles: string[] = Array.isArray(user.authorizedRoles)
    ? Array.from(new Set(user.authorizedRoles.map((r: unknown) => String(r).toUpperCase())))
    : [];
  const rawLegacyStatus = String(user.status || '').toUpperCase();
  const accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DISABLED' =
    user.accountStatus === 'SUSPENDED' || user.accountStatus === 'DISABLED'
      ? user.accountStatus
      : user.isSuspended || rawLegacyStatus === 'SUSPENDED'
        ? 'SUSPENDED'
        : rawLegacyStatus === 'DISABLED'
          ? 'DISABLED'
          : 'ACTIVE';
  const isInactiveAccount = accountStatus !== 'ACTIVE';
  const shouldBumpInactiveToken =
    isInactiveAccount &&
    (!user.migratedAt || user.accountStatus !== accountStatus || Number(user.tokenVersion ?? 0) === 0);
  const isEmailUnverified = user.security?.isEmailVerified === false;
  const rawActiveRole = String(user.activeRole || 'LEARNER').toUpperCase();
  const hadUnauthorizedAdminClaim =
    user.globalRole !== 'PLATFORM_SUPERADMIN' &&
    (rawActiveRole === 'ADMIN' ||
      rawActiveRole === 'PLATFORM_ADMIN' ||
      existingAuthRoles.includes('ADMIN') ||
      existingAuthRoles.includes('PLATFORM_ADMIN'));

  // Rule 1: Only verified PLATFORM_SUPERADMIN holders remain ADMIN
  if (user.globalRole === 'PLATFORM_SUPERADMIN') {
    const nextAuth = Array.from(
      new Set(
        existingAuthRoles
          .filter(r => !['INSTITUTION_ADMIN', 'PLATFORM_ADMIN', 'STUDENT', 'INDEPENDENT_LEARNER'].includes(r))
          .concat('ADMIN')
      )
    );
    const rolesChanged =
      rawActiveRole !== 'ADMIN' ||
      nextAuth.length !== existingAuthRoles.length ||
      nextAuth.some(r => !existingAuthRoles.includes(r)) ||
      existingAuthRoles.some(r => !nextAuth.includes(r));
    return {
      globalRole: 'PLATFORM_SUPERADMIN',
      activeRole: 'ADMIN',
      authorizedRoles: nextAuth,
      accountStatus,
      needsAdminReview: false,
      migratedFromRole: user.migratedFromRole || (rawActiveRole !== 'ADMIN' ? rawActiveRole : null),
      bumpTokenVersion: rolesChanged || shouldBumpInactiveToken,
    };
  }

  // Rule 2: Former INSTITUTION_ADMIN must NEVER become ADMIN
  const wasInstitutionAdmin =
    rawActiveRole === 'INSTITUTION_ADMIN' || existingAuthRoles.includes('INSTITUTION_ADMIN');
  if (wasInstitutionAdmin) {
    const canRetainInstructor =
      !isEmailUnverified && (authoredCourseCount > 0 || existingAuthRoles.includes('INSTRUCTOR'));
    const nextAuth = canRetainInstructor ? ['LEARNER', 'INSTRUCTOR'] : ['LEARNER'];
    return {
      globalRole: 'STANDARD_USER',
      activeRole: 'LEARNER',
      authorizedRoles: nextAuth,
      accountStatus,
      needsAdminReview: true,
      migratedFromRole: user.migratedFromRole || 'INSTITUTION_ADMIN',
      bumpTokenVersion: true,
    };
  }

  // Rule 3: Unverified instructors must not retain active INSTRUCTOR privilege until verified/reviewed
  const hasInstructorRole = rawActiveRole === 'INSTRUCTOR' || existingAuthRoles.includes('INSTRUCTOR');
  if (hasInstructorRole && isEmailUnverified) {
    return {
      globalRole: 'STANDARD_USER',
      activeRole: 'LEARNER',
      authorizedRoles: ['LEARNER'],
      accountStatus,
      needsAdminReview: true,
      migratedFromRole: user.migratedFromRole || (hadUnauthorizedAdminClaim ? 'UNVERIFIED_ADMIN_CLAIM' : 'UNVERIFIED_INSTRUCTOR'),
      bumpTokenVersion: true,
    };
  }

  // Rule 4: Existing verified Instructors retain INSTRUCTOR without losing LEARNER
  if (hasInstructorRole) {
    const nextAuth = ['INSTRUCTOR', 'LEARNER'];
    const targetActiveRole = rawActiveRole === 'LEARNER' || ['STUDENT', 'INDEPENDENT_LEARNER'].includes(rawActiveRole)
      ? 'LEARNER'
      : 'INSTRUCTOR';
    const rolesChanged =
      rawActiveRole !== targetActiveRole ||
      !existingAuthRoles.includes('LEARNER') ||
      !existingAuthRoles.includes('INSTRUCTOR') ||
      existingAuthRoles.some(r => !nextAuth.includes(r));
    return {
      globalRole: 'STANDARD_USER',
      activeRole: targetActiveRole,
      authorizedRoles: nextAuth,
      accountStatus,
      needsAdminReview: Boolean(user.needsAdminReview || hadUnauthorizedAdminClaim),
      migratedFromRole:
        user.migratedFromRole ||
        (hadUnauthorizedAdminClaim ? rawActiveRole : ['STUDENT', 'INDEPENDENT_LEARNER'].includes(rawActiveRole) ? rawActiveRole : null),
      bumpTokenVersion: rolesChanged || hadUnauthorizedAdminClaim || shouldBumpInactiveToken,
    };
  }

  // Rule 5: Standard learner migration (STUDENT / INDEPENDENT_LEARNER / LEARNER) & non-instructor conflicting admin claims
  const rolesChanged =
    rawActiveRole !== 'LEARNER' ||
    !existingAuthRoles.includes('LEARNER') ||
    existingAuthRoles.some(r => r !== 'LEARNER');
  return {
    globalRole: 'STANDARD_USER',
    activeRole: 'LEARNER',
    authorizedRoles: ['LEARNER'],
    accountStatus,
    needsAdminReview: Boolean(user.needsAdminReview || hadUnauthorizedAdminClaim),
    migratedFromRole:
      user.migratedFromRole ||
      (hadUnauthorizedAdminClaim
        ? rawActiveRole === 'LEARNER'
          ? 'CONFLICTING_ADMIN_CLAIM'
          : rawActiveRole
        : ['STUDENT', 'INDEPENDENT_LEARNER'].includes(rawActiveRole)
          ? rawActiveRole
          : null),
    bumpTokenVersion: rolesChanged || hadUnauthorizedAdminClaim || shouldBumpInactiveToken,
  };
}

export async function runPhase2UserMigration(mode: MigrationMode = 'dry-run'): Promise<Phase2MigrationSummary> {
  if (!connectionState.isConnected) {
    throw new Error('MongoDB connection is required to run Phase 2 user migration.');
  }

  const users = (await UserModel.find({}).lean()) as any[];
  const courseCountsRaw = (await CourseModel.aggregate([
    { $group: { _id: '$instructorId', count: { $sum: 1 } } },
  ])) as Array<{ _id: string; count: number }>;
  const authoredCounts = new Map<string, number>(
    courseCountsRaw.filter(c => Boolean(c._id)).map(c => [String(c._id), c.count])
  );

  const summary: Phase2MigrationSummary = {
    mode,
    scannedUsers: users.length,
    updatedUsers: 0,
    preservedAdmins: 0,
    demotedInstitutionAdmins: 0,
    preservedInstructors: 0,
    migratedLearners: 0,
    anomalies: [],
  };

  if (mode === 'verify') {
    for (const user of users) {
      const authRoles: string[] = Array.isArray(user.authorizedRoles) ? user.authorizedRoles : [];
      if (user.globalRole !== 'PLATFORM_SUPERADMIN' && (authRoles.includes('ADMIN') || authRoles.includes('PLATFORM_ADMIN') || user.activeRole === 'ADMIN' || user.activeRole === 'PLATFORM_ADMIN')) {
        summary.anomalies.push(`Unauthorized admin privilege detected on user ${user.id} (${user.email})`);
      }
      if (user.migratedFromRole === 'INSTITUTION_ADMIN' && (user.globalRole === 'PLATFORM_SUPERADMIN' || authRoles.includes('ADMIN') || authRoles.includes('PLATFORM_ADMIN'))) {
        summary.anomalies.push(`Former INSTITUTION_ADMIN escalated on user ${user.id} (${user.email})`);
      }
      if (!['ACTIVE', 'SUSPENDED', 'DISABLED'].includes(user.accountStatus)) {
        summary.anomalies.push(`Missing/invalid accountStatus on user ${user.id}`);
      }
    }
    return summary;
  }

  const migratedAt = new Date().toISOString();

  for (const user of users) {
    const target = computePhase2UserTargetState(user, authoredCounts.get(user.id) || 0);

    if (target.globalRole === 'PLATFORM_SUPERADMIN') summary.preservedAdmins++;
    else if (target.migratedFromRole === 'INSTITUTION_ADMIN') summary.demotedInstitutionAdmins++;
    else if (target.authorizedRoles.includes('INSTRUCTOR')) summary.preservedInstructors++;
    else summary.migratedLearners++;

    const currentRolesSorted = [...(user.authorizedRoles || [])].sort().join(',');
    const targetRolesSorted = [...target.authorizedRoles].sort().join(',');
    const needsWrite =
      user.globalRole !== target.globalRole ||
      user.activeRole !== target.activeRole ||
      currentRolesSorted !== targetRolesSorted ||
      user.accountStatus !== target.accountStatus ||
      Boolean(user.needsAdminReview) !== target.needsAdminReview ||
      (target.migratedFromRole && user.migratedFromRole !== target.migratedFromRole);

    if (!needsWrite) continue;
    summary.updatedUsers++;

    if (mode === 'apply') {
      const updateOp: Record<string, any> = {
        $set: {
          globalRole: target.globalRole,
          activeRole: target.activeRole,
          authorizedRoles: target.authorizedRoles,
          accountStatus: target.accountStatus,
          needsAdminReview: target.needsAdminReview,
          migratedFromRole: target.migratedFromRole,
          migratedAt,
        },
      };
      if (target.bumpTokenVersion) {
        updateOp.$inc = { tokenVersion: 1 };
      }
      await UserModel.updateOne({ id: user.id }, updateOp);
    }
  }

  return summary;
}

if (require.main === module) {
  const arg = process.argv[2] || '--dry-run';
  const mode: MigrationMode =
    arg === '--apply' ? 'apply' : arg === '--verify' ? 'verify' : 'dry-run';

  if (mode === 'apply' && config.isProduction && process.env.ALLOW_PHASE2_MIGRATION !== 'true') {
    console.error('[ABORT] Production migration requires explicit ALLOW_PHASE2_MIGRATION=true.');
    process.exit(1);
  }

  (async () => {
    try {
      await connectMongoDB();
      const report = await runPhase2UserMigration(mode);
      console.log('[Phase 2 User Migration Report]', JSON.stringify(report, null, 2));
      if (mode === 'verify' && report.anomalies.length > 0) {
        process.exitCode = 1;
      }
    } catch (err: any) {
      console.error('[Phase 2 Migration Error]', err?.message || err);
      process.exitCode = 1;
    } finally {
      await disconnectMongoDB().catch(() => undefined);
    }
  })();
}
