import { v4 as uuidv4 } from 'uuid';
import {
  connectMongoDB,
  disconnectMongoDB,
  connectionState,
} from '../data/mongoConnection';
import {
  AdmissionModel,
  AiTokenUsageModel,
  CertificateModel,
  CourseModel,
  FileAssetModel,
  InstitutionalAnnouncementModel,
  InstructorBalanceModel,
  JournalTransactionModel,
  LedgerEntryModel,
  MigrationExceptionModel,
  MigrationRunModel,
  OrderModel,
  ProcessedWebhookEventModel,
  StudentInterventionModel,
  TenantModel,
  UserModel,
} from '../models';
import { computePhase2UserTargetState } from './migrateUsersPhase2';
import {
  IMigrationException,
  IMigrationRun,
  MigrationExceptionCode,
  MigrationExceptionSeverity,
} from '../types';

export type MigrationMode = 'dry-run' | 'apply' | 'verify';

export interface MarketplaceMigrationSummary {
  runId: string;
  mode: MigrationMode;
  status: 'COMPLETED' | 'FAILED';
  scannedUsers: number;
  updatedUsers: number;
  demotedInstitutionAdmins: number;
  incompleteInstructors: number;
  scannedCourses: number;
  updatedCourses: number;
  deduplicatedSlugs: number;
  quarantinedOrphanCourses: number;
  scannedCertificates: number;
  backfilledCertificates: number;
  missingCertTenants: number;
  missingCertAssets: number;
  unverifiedHistoricalPayments: number;
  archivedTenantAiQuotaRows: number;
  archivedLegacyCollections: string[];
  ledgerBalancedCheckPassed: boolean;
  exceptionCount: number;
  criticalExceptionCount: number;
  verifyIssues: string[];
}

export interface MarketplaceMigrationAdapter {
  getUsers(): Promise<any[]>;
  updateUser(id: string, patch: Record<string, unknown>, incTokenVersion?: number): Promise<void>;
  getCourses(): Promise<any[]>;
  updateCourse(id: string, patch: Record<string, unknown>): Promise<void>;
  getTenants(): Promise<any[]>;
  getCertificates(): Promise<any[]>;
  updateCertificate(id: string, patch: Record<string, unknown>): Promise<void>;
  getFileAssets(): Promise<any[]>;
  getProcessedWebhookEvents(): Promise<any[]>;
  getOrders(): Promise<any[]>;
  getTenantAiTokenUsage(): Promise<any[]>;
  archiveTenantAiTokenUsage(rows: any[]): Promise<number>;
  getJournalTransactions(): Promise<any[]>;
  getLedgerEntries(): Promise<any[]>;
  getInstructorBalances(): Promise<any[]>;
  recordRun(run: IMigrationRun): Promise<void>;
  upsertException(exc: IMigrationException): Promise<void>;
  archiveLegacyCollections(names: string[]): Promise<string[]>;
}

const LEGACY_ARCHIVE_TARGETS = [
  'tenants',
  'admissions',
  'studentinterventions',
  'institutionalannouncements',
];

function extractAssetKeyFromUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  const trimmed = url.trim();
  const match = trimmed.match(/\/api\/storage\/files\/([^/?#]+)/i);
  if (match && match[1]) return decodeURIComponent(match[1]);
  return null;
}

function isBrokenOrMissingAsset(
  url: unknown,
  assetsById: Map<string, any>,
  assetsByKey: Map<string, any>,
  assetsByUrl: Map<string, any>
): boolean {
  if (typeof url !== 'string' || !url.trim()) return false;
  const trimmed = url.trim();
  const fileId = extractAssetKeyFromUrl(trimmed);
  if (fileId) {
    const asset = assetsById.get(fileId) || assetsByKey.get(fileId);
    if (!asset || asset.status === 'DELETED') return true;
    return false;
  }
  const matched = assetsByUrl.get(trimmed);
  if (matched && matched.status === 'DELETED') return true;
  if (/^file:\/\//i.test(trimmed) || /^broken:/i.test(trimmed)) return true;
  return false;
}

function makeException(
  runId: string,
  exceptionCode: MigrationExceptionCode,
  collectionName: string,
  recordId: string,
  severity: MigrationExceptionSeverity,
  details: string,
  quarantined: boolean
): IMigrationException {
  return {
    id: `mexc-${uuidv4().slice(0, 12)}`,
    runId,
    exceptionCode,
    collectionName,
    recordId,
    severity,
    details,
    quarantined,
    resolutionStatus: 'OPEN',
    createdAt: new Date().toISOString(),
  };
}

export async function runMarketplaceMigration(
  mode: MigrationMode,
  adapter: MarketplaceMigrationAdapter,
  options: { archiveLegacy?: boolean } = {}
): Promise<MarketplaceMigrationSummary> {
  const runId = `mrun-${Date.now()}-${uuidv4().slice(0, 8)}`;
  const startedAt = new Date().toISOString();
  const exceptions: IMigrationException[] = [];
  const verifyIssues: string[] = [];

  const summary: MarketplaceMigrationSummary = {
    runId,
    mode,
    status: 'COMPLETED',
    scannedUsers: 0,
    updatedUsers: 0,
    demotedInstitutionAdmins: 0,
    incompleteInstructors: 0,
    scannedCourses: 0,
    updatedCourses: 0,
    deduplicatedSlugs: 0,
    quarantinedOrphanCourses: 0,
    scannedCertificates: 0,
    backfilledCertificates: 0,
    missingCertTenants: 0,
    missingCertAssets: 0,
    unverifiedHistoricalPayments: 0,
    archivedTenantAiQuotaRows: 0,
    archivedLegacyCollections: [],
    ledgerBalancedCheckPassed: true,
    exceptionCount: 0,
    criticalExceptionCount: 0,
    verifyIssues,
  };

  const pushException = async (exc: IMigrationException) => {
    exceptions.push(exc);
    if (mode === 'apply') {
      await adapter.upsertException(exc);
    }
  };

  if (mode === 'apply') {
    await adapter.recordRun({
      id: runId,
      mode,
      status: 'RUNNING',
      startedAt,
      summary: {},
      exceptionCount: 0,
      criticalExceptionCount: 0,
      archiveCollections: [],
    });
  }

  try {
    const [
      users,
      courses,
      tenants,
      certificates,
      fileAssets,
      webhookEvents,
      orders,
      tenantAiRows,
      journalTxns,
      ledgerEntries,
      balances,
    ] = await Promise.all([
      adapter.getUsers(),
      adapter.getCourses(),
      adapter.getTenants(),
      adapter.getCertificates(),
      adapter.getFileAssets(),
      adapter.getProcessedWebhookEvents(),
      adapter.getOrders(),
      adapter.getTenantAiTokenUsage(),
      adapter.getJournalTransactions(),
      adapter.getLedgerEntries(),
      adapter.getInstructorBalances(),
    ]);

    const usersById = new Map(users.map((u) => [u.id, u]));
    const tenantsById = new Map(tenants.map((t) => [t.id, t]));
    const assetsById = new Map(fileAssets.map((a) => [a.id, a]));
    const assetsByKey = new Map(fileAssets.filter((a) => a.key).map((a) => [a.key, a]));
    const assetsByUrl = new Map(fileAssets.filter((a) => a.fileUrl).map((a) => [a.fileUrl, a]));

    const authoredCourseCounts = new Map<string, number>();
    for (const c of courses) {
      if (c.instructorId) {
        authoredCourseCounts.set(c.instructorId, (authoredCourseCounts.get(c.instructorId) || 0) + 1);
      }
    }

    // ------------------------------------------------------------------------
    // 1. USERS & ROLE MIGRATION (Rule 1-3 + Exception #5: INCOMPLETE_INSTRUCTOR_PROFILE)
    // ------------------------------------------------------------------------
    summary.scannedUsers = users.length;
    for (const user of users) {
      const target = computePhase2UserTargetState(user, authoredCourseCounts.get(user.id) || 0);
      const existingAuth = Array.isArray(user.authorizedRoles) ? user.authorizedRoles : [];
      const authDiff =
        target.authorizedRoles.length !== existingAuth.length ||
        target.authorizedRoles.some((r) => !existingAuth.includes(r));
      const changed =
        user.globalRole !== target.globalRole ||
        user.activeRole !== target.activeRole ||
        authDiff ||
        (user.accountStatus || 'ACTIVE') !== target.accountStatus ||
        (target.needsAdminReview && !user.needsAdminReview) ||
        (target.migratedFromRole && user.migratedFromRole !== target.migratedFromRole);

      const wasInstitutionAdmin =
        String(user.activeRole || '').toUpperCase() === 'INSTITUTION_ADMIN' ||
        existingAuth.some((r: string) => String(r).toUpperCase() === 'INSTITUTION_ADMIN');

      if (wasInstitutionAdmin) {
        summary.demotedInstitutionAdmins++;
      }

      if (mode === 'verify') {
        if (user.globalRole !== 'PLATFORM_SUPERADMIN' && (user.activeRole === 'ADMIN' || existingAuth.includes('ADMIN'))) {
          verifyIssues.push(`Privilege escalation detected on user ${user.id}: non-superadmin holds ADMIN`);
        }
        if (wasInstitutionAdmin) {
          verifyIssues.push(`Unmigrated INSTITUTION_ADMIN role remains on user ${user.id}`);
        }
      } else if (changed) {
        const patch: Record<string, unknown> = {
          globalRole: target.globalRole,
          activeRole: target.activeRole,
          authorizedRoles: target.authorizedRoles,
          accountStatus: target.accountStatus,
          needsAdminReview: target.needsAdminReview,
          migratedFromRole: target.migratedFromRole,
          migratedAt: user.migratedAt || new Date().toISOString(),
        };
        if (mode === 'apply') {
          await adapter.updateUser(user.id, patch, target.bumpTokenVersion ? 1 : 0);
        }
        summary.updatedUsers++;
      }

      // Anomaly #5: Incomplete legacy instructor profiles
      const effectiveRoles = mode === 'verify' ? existingAuth : target.authorizedRoles;
      if (effectiveRoles.includes('INSTRUCTOR')) {
        const hasHeadline = Boolean(user.instructorProfile?.headline?.trim());
        const hasBio = Boolean((user.instructorProfile?.bio || user.bio || '').trim());
        const hasKyc = user.instructorProfile?.kycVerified === true;
        if (!hasHeadline || !hasBio || !hasKyc) {
          summary.incompleteInstructors++;
          if (mode === 'apply' && user.instructorProfile?.kycVerified !== false && !hasKyc) {
            await adapter.updateUser(
              user.id,
              {
                instructorProfile: {
                  ...(user.instructorProfile || {}),
                  kycVerified: false,
                },
              },
              0
            );
          }
          await pushException(
            makeException(
              runId,
              'INCOMPLETE_INSTRUCTOR_PROFILE',
              'users',
              user.id,
              'WARNING',
              `Instructor ${user.email || user.id} is missing ${[!hasHeadline && 'headline', !hasBio && 'bio', !hasKyc && 'kycVerified'].filter(Boolean).join(', ')}. Course authoring preserved; payout settlement remains gated on KYC.`,
              false
            )
          );
        }
      }
    }

    // ------------------------------------------------------------------------
    // 2. COURSES: ORPHANS (#3), MISSING TENANT (#1), SLUG DEDUP (#4), VISIBILITY/APPROVAL
    // ------------------------------------------------------------------------
    summary.scannedCourses = courses.length;
    const sortedCourses = [...courses].sort((a, b) => {
      const aPub = a.isPublished ? 0 : 1;
      const bPub = b.isPublished ? 0 : 1;
      if (aPub !== bPub) return aPub - bPub;
      return (Date.parse(String(a.createdAt || '')) || 0) - (Date.parse(String(b.createdAt || '')) || 0);
    });
    const usedSlugs = new Set<string>();

    for (const course of sortedCourses) {
      const patch: Record<string, unknown> = {};
      let courseChanged = false;

      // Anomaly #1: Missing historical tenant reference on course
      if (course.tenantId && !tenantsById.has(course.tenantId)) {
        await pushException(
          makeException(
            runId,
            'MISSING_HISTORICAL_TENANT',
            'courses',
            course.id,
            'WARNING',
            `Course ${course.id} references missing historical tenantId '${course.tenantId}'. Course retained non-destructively.`,
            false
          )
        );
      }

      // Anomaly #3: Orphaned course (missing instructorId or nonexistent user)
      const isOrphan = !course.instructorId || !usersById.has(course.instructorId);
      if (isOrphan) {
        summary.quarantinedOrphanCourses++;
        if (mode === 'verify') {
          if (!course.quarantined || course.isPublished) {
            verifyIssues.push(`Orphaned course ${course.id} is not quarantined and unpublished`);
          }
        } else {
          if (!course.quarantined || course.quarantineReason !== 'ORPHANED_INSTRUCTOR' || course.approvalStatus !== 'SUSPENDED' || course.isPublished) {
            patch.quarantined = true;
            patch.quarantineReason = 'ORPHANED_INSTRUCTOR';
            patch.approvalStatus = 'SUSPENDED';
            patch.isPublished = false;
            courseChanged = true;
          }
          await pushException(
            makeException(
              runId,
              'ORPHANED_COURSE',
              'courses',
              course.id,
              'CRITICAL',
              `Course '${course.title || course.id}' has missing/deleted instructorId '${course.instructorId || 'none'}'. Quarantined and suspended from new purchases; active enrollments retained.`,
              true
            )
          );
        }
      }

      // Visibility & legacy principal review conversion
      if (course.visibility === 'INSTITUTION_RESTRICTED') {
        if (mode === 'verify') {
          verifyIssues.push(`Course ${course.id} still has legacy visibility INSTITUTION_RESTRICTED`);
        } else {
          patch.visibility = course.isPublished ? 'UNLISTED' : 'UNLISTED';
          if (!course.isPublished && !patch.approvalStatus) {
            patch.approvalStatus = 'DRAFT';
          }
          courseChanged = true;
        }
      }

      if (course.approvalStatus === 'UNDER_PRINCIPAL_REVIEW') {
        if (mode === 'verify') {
          verifyIssues.push(`Course ${course.id} still has legacy status UNDER_PRINCIPAL_REVIEW`);
        } else if (!patch.approvalStatus) {
          patch.approvalStatus = 'PENDING_REVIEW';
          courseChanged = true;
        }
      } else if (course.approvalStatus === 'APPROVED' && !patch.approvalStatus) {
        if (mode !== 'verify') {
          patch.approvalStatus = course.isPublished ? 'PUBLISHED' : 'DRAFT';
          courseChanged = true;
        }
      }

      // Anomaly #4: Global Slug Deduplication
      const rawSlug = String(course.slug || course.id).trim().toLowerCase();
      if (usedSlugs.has(rawSlug)) {
        summary.deduplicatedSlugs++;
        if (mode === 'verify') {
          verifyIssues.push(`Duplicate course slug '${rawSlug}' on course ${course.id}`);
        } else {
          const suffix = String(course.id).slice(-4).toLowerCase();
          let candidate = `${rawSlug}-${suffix}`;
          let attempt = 1;
          while (usedSlugs.has(candidate)) {
            candidate = `${rawSlug}-${suffix}-${attempt++}`;
          }
          const existingLegacy = Array.isArray(course.legacySlugs) ? course.legacySlugs : [];
          patch.slug = candidate;
          patch.legacySlugs = Array.from(new Set([...existingLegacy, rawSlug]));
          usedSlugs.add(candidate);
          courseChanged = true;

          await pushException(
            makeException(
              runId,
              'SLUG_DEDUPLICATED',
              'courses',
              course.id,
              'INFO',
              `Deduplicated slug '${rawSlug}' -> '${candidate}' and archived old slug in legacySlugs.`,
              false
            )
          );
        }
      } else {
        usedSlugs.add(rawSlug);
      }

      if (courseChanged && mode !== 'verify') {
        if (mode === 'apply') {
          await adapter.updateCourse(course.id, patch);
        }
        summary.updatedCourses++;
      }
    }

    // ------------------------------------------------------------------------
    // 3. CERTIFICATES: BRANDING SNAPSHOT BACKFILL, MISSING TENANT (#1), MISSING ASSET (#2)
    // ------------------------------------------------------------------------
    summary.scannedCertificates = certificates.length;
    for (const cert of certificates) {
      const patch: Record<string, unknown> = {};
      let certChanged = false;
      const tenant = cert.tenantId ? tenantsById.get(cert.tenantId) : null;
      const existingSnap = cert.brandingSnapshot ? { ...cert.brandingSnapshot } : undefined;

      // Backfill brandingSnapshot if missing
      let nextSnap = existingSnap;
      if (!nextSnap) {
        if (tenant) {
          nextSnap = {
            institutionName: tenant.name || cert.institutionName || 'EduSphere Marketplace',
            logoUrl: tenant.branding?.logoUrl,
            sealImageUrl: tenant.branding?.sealImageUrl,
            primaryColor: tenant.branding?.primaryColor,
            secondaryColor: tenant.branding?.secondaryColor,
            portalTagline: tenant.branding?.portalTagline,
            signatoryName: tenant.branding?.signatoryName,
            signatoryTitle: tenant.branding?.signatoryTitle,
          };
        } else if (cert.tenantId) {
          summary.missingCertTenants++;
          nextSnap = {
            institutionName: cert.institutionName || 'Archived Institution',
          };
          patch.brandingNeedsVerification = true;
          await pushException(
            makeException(
              runId,
              'MISSING_HISTORICAL_TENANT',
              'certificates',
              cert.id,
              'WARNING',
              `Certificate ${cert.certificateNumber || cert.id} references missing historical tenant '${cert.tenantId}'. Fallback brandingSnapshot applied and certificate kept VALID.`,
              false
            )
          );
        } else {
          nextSnap = {
            institutionName: cert.institutionName || 'EduSphere Marketplace',
          };
        }
        patch.brandingSnapshot = nextSnap;
        certChanged = true;
      }

      // Anomaly #2: Check branding logoUrl / sealImageUrl asset availability
      if (nextSnap?.logoUrl && isBrokenOrMissingAsset(nextSnap.logoUrl, assetsById, assetsByKey, assetsByUrl)) {
        summary.missingCertAssets++;
        patch.legacyUnresolvedLogoUrl = nextSnap.logoUrl;
        nextSnap = { ...nextSnap };
        delete nextSnap.logoUrl;
        patch.brandingSnapshot = nextSnap;
        patch.brandingNeedsVerification = true;
        certChanged = true;
        await pushException(
          makeException(
            runId,
            'MISSING_CERT_ASSET',
            'certificates',
            cert.id,
            'WARNING',
            `Certificate ${cert.certificateNumber || cert.id} logoUrl asset is missing/deleted. Preserved in legacyUnresolvedLogoUrl; certificate remains VALID.`,
            false
          )
        );
      }

      if (nextSnap?.sealImageUrl && isBrokenOrMissingAsset(nextSnap.sealImageUrl, assetsById, assetsByKey, assetsByUrl)) {
        summary.missingCertAssets++;
        patch.legacyUnresolvedSealUrl = nextSnap.sealImageUrl;
        nextSnap = { ...nextSnap };
        delete nextSnap.sealImageUrl;
        patch.brandingSnapshot = nextSnap;
        patch.brandingNeedsVerification = true;
        certChanged = true;
        await pushException(
          makeException(
            runId,
            'MISSING_CERT_ASSET',
            'certificates',
            cert.id,
            'WARNING',
            `Certificate ${cert.certificateNumber || cert.id} sealImageUrl asset is missing/deleted. Preserved in legacyUnresolvedSealUrl; certificate remains VALID.`,
            false
          )
        );
      }

      if (mode === 'verify') {
        if (!cert.brandingSnapshot) {
          verifyIssues.push(`Certificate ${cert.certificateNumber || cert.id} missing brandingSnapshot`);
        }
      } else if (certChanged) {
        if (mode === 'apply') {
          await adapter.updateCertificate(cert.id, patch);
        }
        summary.backfilledCertificates++;
      }
    }

    // ------------------------------------------------------------------------
    // 4. UNVERIFIED HISTORICAL PAYMENTS (#6) — NEVER MINT SYNTHETIC CREDITS!
    // ------------------------------------------------------------------------
    const ordersBySession = new Set(orders.map((o) => o.checkoutSessionId).filter(Boolean));
    const ordersById = new Set(orders.map((o) => o.id));
    for (const evt of webhookEvents) {
      const hasLinkedOrder =
        (evt.orderId && ordersById.has(evt.orderId)) ||
        (evt.sessionId && ordersBySession.has(evt.sessionId)) ||
        (evt.checkoutSessionId && ordersBySession.has(evt.checkoutSessionId));
      if (!hasLinkedOrder) {
        summary.unverifiedHistoricalPayments++;
        await pushException(
          makeException(
            runId,
            'UNVERIFIED_HISTORICAL_PAYMENT',
            'processedwebhookevents',
            evt.eventId || evt.id || 'unknown',
            'WARNING',
            `Webhook event ${evt.eventId || evt.id} has no matching Order record. Quarantined for manual audit; zero synthetic ledger/balance credits minted.`,
            false
          )
        );
      }
    }

    // ------------------------------------------------------------------------
    // 5. UNMAPPABLE TENANT AI QUOTAS (#7) — ARCHIVE & NEVER CORRUPT UNIQUE INDEX
    // ------------------------------------------------------------------------
    if (tenantAiRows.length > 0) {
      summary.archivedTenantAiQuotaRows = tenantAiRows.length;
      if (mode === 'apply') {
        await adapter.archiveTenantAiTokenUsage(tenantAiRows);
      } else if (mode === 'verify') {
        verifyIssues.push(`${tenantAiRows.length} legacy tenant-keyed AiTokenUsage row(s) still remain active`);
      }
      for (const row of tenantAiRows) {
        await pushException(
          makeException(
            runId,
            'UNMAPPABLE_TENANT_AI_QUOTA',
            'aitokenusages',
            row.id || `${row.tenantId}:${row.monthKey}`,
            'INFO',
            `Archived unmappable tenant-scoped AI token usage (${row.tenantId} / ${row.monthKey}) into aitokenusages_archive.`,
            false
          )
        );
      }
    }

    // ------------------------------------------------------------------------
    // 6. BALANCED LEDGER CHECK (JournalTransaction DEBITS === CREDITS)
    // ------------------------------------------------------------------------
    for (const jtx of journalTxns) {
      const entries = ledgerEntries.filter((e) => e.journalTransactionId === jtx.id);
      const debits = entries.filter((e) => e.direction === 'DEBIT').reduce((s, e) => s + Number(e.amountMinor || 0), 0);
      const credits = entries.filter((e) => e.direction === 'CREDIT').reduce((s, e) => s + Number(e.amountMinor || 0), 0);
      if (debits !== credits) {
        summary.ledgerBalancedCheckPassed = false;
        verifyIssues.push(`Unbalanced JournalTransaction ${jtx.id}: debits=${debits} credits=${credits}`);
      }
    }

    // Reconcile negative or corrupt InstructorBalance rows
    for (const bal of balances) {
      if (
        Number(bal.pendingClearanceMinor || 0) < 0 ||
        Number(bal.availableMinor || 0) < 0 ||
        Number(bal.payoutInFlightMinor || 0) < 0
      ) {
        summary.ledgerBalancedCheckPassed = false;
        verifyIssues.push(`Negative InstructorBalance bucket detected on ${bal.id}`);
      }
    }

    // ------------------------------------------------------------------------
    // 7. OPTIONAL LEGACY COLLECTION ARCHIVAL (Non-destructive snapshot copy)
    // ------------------------------------------------------------------------
    if (options.archiveLegacy && mode === 'apply') {
      summary.archivedLegacyCollections = await adapter.archiveLegacyCollections(LEGACY_ARCHIVE_TARGETS);
    }

    summary.exceptionCount = exceptions.length;
    summary.criticalExceptionCount = exceptions.filter((e) => e.severity === 'CRITICAL').length;
    if (mode === 'verify' && (verifyIssues.length > 0 || !summary.ledgerBalancedCheckPassed)) {
      summary.status = 'FAILED';
    }

    if (mode === 'apply') {
      await adapter.recordRun({
        id: runId,
        mode,
        status: summary.status,
        startedAt,
        completedAt: new Date().toISOString(),
        summary: { ...summary },
        exceptionCount: summary.exceptionCount,
        criticalExceptionCount: summary.criticalExceptionCount,
        archiveCollections: summary.archivedLegacyCollections,
      });
    }

    return summary;
  } catch (err: any) {
    summary.status = 'FAILED';
    if (mode === 'apply') {
      await adapter
        .recordRun({
          id: runId,
          mode,
          status: 'FAILED',
          startedAt,
          completedAt: new Date().toISOString(),
          summary: { ...summary },
          exceptionCount: exceptions.length,
          criticalExceptionCount: exceptions.filter((e) => e.severity === 'CRITICAL').length,
          errorMessage: err?.message || String(err),
        })
        .catch(() => undefined);
    }
    throw err;
  }
}

export function createMongoMigrationAdapter(): MarketplaceMigrationAdapter {
  return {
    getUsers: () => UserModel.find({}).lean(),
    async updateUser(id, patch, incTokenVersion = 0) {
      await UserModel.updateOne(
        { id },
        {
          $set: patch,
          ...(incTokenVersion > 0 ? { $inc: { tokenVersion: incTokenVersion } } : {}),
        }
      );
    },
    getCourses: () => CourseModel.find({}).lean(),
    async updateCourse(id, patch) {
      await CourseModel.updateOne({ id }, { $set: patch });
    },
    getTenants: () => TenantModel.find({}).lean(),
    getCertificates: () => CertificateModel.find({}).lean(),
    async updateCertificate(id, patch) {
      await CertificateModel.updateOne({ id }, { $set: patch });
    },
    getFileAssets: () => FileAssetModel.find({}).lean(),
    getProcessedWebhookEvents: () => ProcessedWebhookEventModel.find({}).lean(),
    getOrders: () => OrderModel.find({}).lean(),
    getTenantAiTokenUsage: () =>
      AiTokenUsageModel.find({
        tenantId: { $type: 'string', $ne: '' },
        $or: [{ userId: { $exists: false } }, { userId: null }, { userId: '' }],
      }).lean(),
    async archiveTenantAiTokenUsage(rows) {
      if (rows.length === 0) return 0;
      const db = AiTokenUsageModel.db;
      const archiveCol = db.collection('aitokenusages_archive');
      for (const row of rows) {
        await archiveCol.updateOne(
          { _id: row._id },
          { $set: { ...row, archivedAt: new Date().toISOString() } },
          { upsert: true }
        );
      }
      await AiTokenUsageModel.deleteMany({ _id: { $in: rows.map((r) => r._id) } });
      return rows.length;
    },
    getJournalTransactions: () => JournalTransactionModel.find({}).lean(),
    getLedgerEntries: () => LedgerEntryModel.find({}).lean(),
    getInstructorBalances: () => InstructorBalanceModel.find({}).lean(),
    async recordRun(run) {
      await MigrationRunModel.updateOne({ id: run.id }, { $set: run }, { upsert: true });
    },
    async upsertException(exc) {
      await MigrationExceptionModel.updateOne(
        {
          collectionName: exc.collectionName,
          recordId: exc.recordId,
          exceptionCode: exc.exceptionCode,
        },
        { $set: exc },
        { upsert: true }
      );
    },
    async archiveLegacyCollections(names) {
      const db = TenantModel.db;
      const archived: string[] = [];
      for (const name of names) {
        const modelMap: Record<string, any> = {
          tenants: TenantModel,
          admissions: AdmissionModel,
          studentinterventions: StudentInterventionModel,
          institutionalannouncements: InstitutionalAnnouncementModel,
        };
        const model = modelMap[name];
        if (!model) continue;
        const docs = await model.find({}).lean();
        const targetName = `_archive_${name}`;
        const targetCol = db.collection(targetName);
        for (const doc of docs) {
          await targetCol.updateOne(
            { _id: doc._id },
            { $set: { ...doc, archivedAt: new Date().toISOString() } },
            { upsert: true }
          );
        }
        archived.push(targetName);
      }
      return archived;
    },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const mode: MigrationMode = args.includes('--verify')
    ? 'verify'
    : args.includes('--apply')
      ? 'apply'
      : 'dry-run';
  const archiveLegacy = args.includes('--archive-legacy');

  await connectMongoDB();
  if (!connectionState.isConnected) {
    console.error('[Migration] MongoDB connection unavailable. Aborting safely.');
    process.exit(1);
  }

  try {
    const adapter = createMongoMigrationAdapter();
    const result = await runMarketplaceMigration(mode, adapter, { archiveLegacy });
    console.log(JSON.stringify(result, null, 2));
    if (result.status !== 'COMPLETED') {
      process.exitCode = 1;
    }
  } finally {
    await disconnectMongoDB();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[Migration Fatal]', err);
    process.exit(1);
  });
}
