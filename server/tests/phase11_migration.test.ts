process.env.NODE_ENV = 'test';
import assert from 'node:assert';
import {
  MarketplaceMigrationAdapter,
  runMarketplaceMigration,
} from '../src/scripts/migrateToMarketplace';
import { IMigrationException, IMigrationRun } from '../src/types';

function createInMemoryAdapter(seed: {
  users: any[];
  courses: any[];
  tenants: any[];
  certificates: any[];
  fileAssets: any[];
  webhookEvents: any[];
  orders: any[];
  tenantAiRows: any[];
  journalTxns: any[];
  ledgerEntries: any[];
  balances: any[];
}) {
  const state = {
    users: structuredClone(seed.users),
    courses: structuredClone(seed.courses),
    tenants: structuredClone(seed.tenants),
    certificates: structuredClone(seed.certificates),
    fileAssets: structuredClone(seed.fileAssets),
    webhookEvents: structuredClone(seed.webhookEvents),
    orders: structuredClone(seed.orders),
    tenantAiRows: structuredClone(seed.tenantAiRows),
    archivedAiRows: [] as any[],
    journalTxns: structuredClone(seed.journalTxns),
    ledgerEntries: structuredClone(seed.ledgerEntries),
    balances: structuredClone(seed.balances),
    runs: [] as IMigrationRun[],
    exceptions: new Map<string, IMigrationException>(),
    archivedLegacy: [] as string[],
  };

  const adapter: MarketplaceMigrationAdapter = {
    getUsers: async () => structuredClone(state.users),
    async updateUser(id, patch, incTokenVersion = 0) {
      const u = state.users.find((x) => x.id === id);
      if (u) {
        Object.assign(u, patch);
        if (incTokenVersion > 0) u.tokenVersion = (u.tokenVersion || 0) + incTokenVersion;
      }
    },
    getCourses: async () => structuredClone(state.courses),
    async updateCourse(id, patch) {
      const c = state.courses.find((x) => x.id === id);
      if (c) Object.assign(c, patch);
    },
    getTenants: async () => structuredClone(state.tenants),
    getCertificates: async () => structuredClone(state.certificates),
    async updateCertificate(id, patch) {
      const cert = state.certificates.find((x) => x.id === id);
      if (cert) Object.assign(cert, patch);
    },
    getFileAssets: async () => structuredClone(state.fileAssets),
    getProcessedWebhookEvents: async () => structuredClone(state.webhookEvents),
    getOrders: async () => structuredClone(state.orders),
    getTenantAiTokenUsage: async () => structuredClone(state.tenantAiRows),
    async archiveTenantAiTokenUsage(rows) {
      state.archivedAiRows.push(...rows);
      const ids = new Set(rows.map((r) => r.id));
      state.tenantAiRows = state.tenantAiRows.filter((r) => !ids.has(r.id));
      return rows.length;
    },
    getJournalTransactions: async () => structuredClone(state.journalTxns),
    getLedgerEntries: async () => structuredClone(state.ledgerEntries),
    getInstructorBalances: async () => structuredClone(state.balances),
    async recordRun(run) {
      const idx = state.runs.findIndex((r) => r.id === run.id);
      if (idx >= 0) state.runs[idx] = run;
      else state.runs.push(run);
    },
    async upsertException(exc) {
      const key = `${exc.collectionName}:${exc.recordId}:${exc.exceptionCode}`;
      state.exceptions.set(key, exc);
    },
    async archiveLegacyCollections(names) {
      state.archivedLegacy = names.map((n) => `_archive_${n}`);
      return state.archivedLegacy;
    },
  };

  return { state, adapter };
}

async function runPhase11Tests() {
  console.log('\n================================================================');
  console.log('EDUSPHERE PHASE 11: MIGRATION & QUARANTINE VERIFICATION SUITE');
  console.log('================================================================\n');

  const baseSeed = {
    tenants: [
      {
        id: 'tenant-aau',
        name: 'Addis Ababa University',
        branding: {
          logoUrl: '/api/storage/files/asset-missing-1',
          sealImageUrl: '/api/storage/files/asset-ok-1',
          primaryColor: '#1E3A8A',
          signatoryName: 'Prof. Bekele',
          signatoryTitle: 'Registrar',
        },
      },
    ],
    users: [
      {
        id: 'u-super',
        email: 'root@edusphere.io',
        globalRole: 'PLATFORM_SUPERADMIN',
        activeRole: 'PLATFORM_ADMIN',
        authorizedRoles: ['PLATFORM_ADMIN'],
        tokenVersion: 0,
        security: { isEmailVerified: true },
      },
      {
        id: 'u-dean',
        email: 'dean@aau.edu',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTITUTION_ADMIN',
        authorizedRoles: ['INSTITUTION_ADMIN'],
        tokenVersion: 0,
        security: { isEmailVerified: true },
      },
      {
        id: 'u-inst',
        email: 'inst@aau.edu',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['INSTRUCTOR'],
        tokenVersion: 0,
        bio: '',
        security: { isEmailVerified: true },
      },
      {
        id: 'u-student',
        email: 'stu@aau.edu',
        globalRole: 'STANDARD_USER',
        activeRole: 'STUDENT',
        authorizedRoles: ['STUDENT'],
        tokenVersion: 0,
        security: { isEmailVerified: true },
      },
    ],
    courses: [
      {
        id: 'course-1001',
        title: 'Algorithms I',
        slug: 'algorithms-101',
        instructorId: 'u-inst',
        tenantId: 'tenant-aau',
        visibility: 'INSTITUTION_RESTRICTED',
        approvalStatus: 'UNDER_PRINCIPAL_REVIEW',
        isPublished: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'course-2002',
        title: 'Algorithms Copy',
        slug: 'algorithms-101',
        instructorId: 'u-dean',
        tenantId: 'tenant-aau',
        visibility: 'PUBLIC',
        approvalStatus: 'APPROVED',
        isPublished: true,
        createdAt: '2026-02-01T00:00:00.000Z',
      },
      {
        id: 'course-orphan-99',
        title: 'Orphan Legacy Course',
        slug: 'orphan-course',
        instructorId: 'deleted-user-404',
        tenantId: 'missing-tenant-999',
        visibility: 'PUBLIC',
        approvalStatus: 'PUBLISHED',
        isPublished: true,
        createdAt: '2026-03-01T00:00:00.000Z',
      },
    ],
    certificates: [
      {
        id: 'cert-1',
        certificateNumber: 'EDU-2026-AAU-1',
        verificationHash: 'hash-1',
        tenantId: 'tenant-aau',
        institutionName: 'Addis Ababa University',
        status: 'VALID',
      },
      {
        id: 'cert-missing-tenant',
        certificateNumber: 'EDU-2026-LOST-2',
        verificationHash: 'hash-2',
        tenantId: 'ghost-tenant',
        status: 'VALID',
      },
    ],
    fileAssets: [
      { id: 'asset-ok-1', key: 'tenants/aau/seal.png', status: 'ACTIVE' },
      { id: 'asset-missing-1', key: 'tenants/aau/logo.png', status: 'DELETED' },
    ],
    webhookEvents: [
      { id: 'wh-1', eventId: 'evt_orphan_1', sessionId: 'cs_unknown_1' },
      { id: 'wh-2', eventId: 'evt_matched_1', sessionId: 'cs_valid_1' },
    ],
    orders: [
      { id: 'ord-1', checkoutSessionId: 'cs_valid_1', currency: 'USD', totalAmountMinor: 4900 },
    ],
    tenantAiRows: [
      { id: 'ai-t1', tenantId: 'tenant-aau', monthKey: '2026-12', tokensUsed: 12500 },
    ],
    journalTxns: [
      { id: 'jtx-1', currency: 'USD' },
    ],
    ledgerEntries: [
      { journalTransactionId: 'jtx-1', direction: 'DEBIT', amountMinor: 4900 },
      { journalTransactionId: 'jtx-1', direction: 'CREDIT', amountMinor: 4900 },
    ],
    balances: [
      { id: 'bal-1', pendingClearanceMinor: 4165, availableMinor: 0, payoutInFlightMinor: 0 },
    ],
  };

  // Test 1: --dry-run must NOT mutate records or store MigrationRun / exceptions
  const { state: dryState, adapter: dryAdapter } = createInMemoryAdapter(baseSeed);
  const drySummary = await runMarketplaceMigration('dry-run', dryAdapter, { archiveLegacy: true });
  assert.strictEqual(drySummary.status, 'COMPLETED');
  assert.strictEqual(dryState.runs.length, 0);
  assert.strictEqual(dryState.exceptions.size, 0);
  assert.strictEqual(dryState.tenantAiRows.length, 1);
  assert.strictEqual(dryState.users.find((u) => u.id === 'u-dean')?.activeRole, 'INSTITUTION_ADMIN');
  assert.strictEqual(drySummary.demotedInstitutionAdmins, 1);
  assert.strictEqual(drySummary.deduplicatedSlugs, 1);
  assert.strictEqual(drySummary.quarantinedOrphanCourses, 1);
  assert.strictEqual(drySummary.missingCertTenants, 1);
  assert.strictEqual(drySummary.missingCertAssets, 1);
  assert.strictEqual(drySummary.unverifiedHistoricalPayments, 1);
  assert.strictEqual(drySummary.archivedTenantAiQuotaRows, 1);
  console.log('  ✅ [PASS] 1. --dry-run reports all 7 anomaly classes without mutating state');

  // Test 2: --apply migrates safely, archives legacy collections, and preserves records non-destructively
  const { state: applyState, adapter: applyAdapter } = createInMemoryAdapter(baseSeed);
  const applySummary = await runMarketplaceMigration('apply', applyAdapter, { archiveLegacy: true });
  assert.strictEqual(applySummary.status, 'COMPLETED');
  assert.strictEqual(applySummary.ledgerBalancedCheckPassed, true);

  // Superadmin stays ADMIN; former dean NEVER becomes ADMIN, gains INSTRUCTOR only because owning course-2002
  const superAfter = applyState.users.find((u) => u.id === 'u-super');
  assert.strictEqual(superAfter.activeRole, 'ADMIN');
  const deanAfter = applyState.users.find((u) => u.id === 'u-dean');
  assert.strictEqual(deanAfter.activeRole, 'LEARNER');
  assert.ok(!deanAfter.authorizedRoles.includes('ADMIN'));
  assert.ok(deanAfter.authorizedRoles.includes('INSTRUCTOR'));
  assert.strictEqual(deanAfter.migratedFromRole, 'INSTITUTION_ADMIN');
  assert.strictEqual(deanAfter.tokenVersion, 1);

  // Courses: slug deduplication + legacySlugs, visibility & approval mapping, orphan quarantine
  const c1 = applyState.courses.find((c) => c.id === 'course-1001');
  assert.strictEqual(c1.slug, 'algorithms-101');
  assert.strictEqual(c1.visibility, 'UNLISTED');
  assert.strictEqual(c1.approvalStatus, 'PENDING_REVIEW');
  const c2 = applyState.courses.find((c) => c.id === 'course-2002');
  assert.strictEqual(c2.slug, 'algorithms-101-2002');
  assert.deepStrictEqual(c2.legacySlugs, ['algorithms-101']);
  assert.strictEqual(c2.approvalStatus, 'PUBLISHED');
  const orphan = applyState.courses.find((c) => c.id === 'course-orphan-99');
  assert.strictEqual(orphan.quarantined, true);
  assert.strictEqual(orphan.quarantineReason, 'ORPHANED_INSTRUCTOR');
  assert.strictEqual(orphan.approvalStatus, 'SUSPENDED');
  assert.strictEqual(orphan.isPublished, false);

  // Certificates: snapshot backfilled, missing asset preserved in legacyUnresolvedLogoUrl, missing tenant flagged
  const cert1 = applyState.certificates.find((c) => c.id === 'cert-1');
  assert.strictEqual(cert1.status, 'VALID');
  assert.strictEqual(cert1.brandingSnapshot.institutionName, 'Addis Ababa University');
  assert.strictEqual(cert1.brandingSnapshot.sealImageUrl, '/api/storage/files/asset-ok-1');
  assert.strictEqual(cert1.brandingSnapshot.logoUrl, undefined);
  assert.strictEqual(cert1.legacyUnresolvedLogoUrl, '/api/storage/files/asset-missing-1');
  assert.strictEqual(cert1.brandingNeedsVerification, true);

  const cert2 = applyState.certificates.find((c) => c.id === 'cert-missing-tenant');
  assert.strictEqual(cert2.status, 'VALID');
  assert.strictEqual(cert2.brandingSnapshot.institutionName, 'Archived Institution');
  assert.strictEqual(cert2.brandingNeedsVerification, true);

  // Zero synthetic financial credits minted
  assert.strictEqual(applyState.journalTxns.length, 1);
  assert.strictEqual(applyState.ledgerEntries.length, 2);
  assert.strictEqual(applyState.balances.length, 1);

  // AI quota archived and legacy collections snapshotted
  assert.strictEqual(applyState.tenantAiRows.length, 0);
  assert.strictEqual(applyState.archivedAiRows.length, 1);
  assert.deepStrictEqual(applyState.archivedLegacy, [
    '_archive_tenants',
    '_archive_admissions',
    '_archive_studentinterventions',
    '_archive_institutionalannouncements',
  ]);

  // All 7 MigrationException codes logged
  const loggedCodes = new Set(Array.from(applyState.exceptions.values()).map((e) => e.exceptionCode));
  for (const code of [
    'MISSING_HISTORICAL_TENANT',
    'MISSING_CERT_ASSET',
    'ORPHANED_COURSE',
    'SLUG_DEDUPLICATED',
    'INCOMPLETE_INSTRUCTOR_PROFILE',
    'UNVERIFIED_HISTORICAL_PAYMENT',
    'UNMAPPABLE_TENANT_AI_QUOTA',
  ]) {
    assert.ok(loggedCodes.has(code as any), `Expected MigrationException code ${code}`);
  }
  console.log('  ✅ [PASS] 2. --apply executes non-destructive migration, logs all 7 exception codes, archives legacy data');

  // Test 3: --apply idempotency (second run yields 0 duplicate exceptions / no extra updates)
  const excCountBefore = applyState.exceptions.size;
  const secondRun = await runMarketplaceMigration('apply', applyAdapter);
  assert.strictEqual(secondRun.updatedCourses, 0);
  assert.strictEqual(secondRun.backfilledCertificates, 0);
  assert.strictEqual(secondRun.archivedTenantAiQuotaRows, 0);
  assert.strictEqual(applyState.exceptions.size, excCountBefore);
  console.log('  ✅ [PASS] 3. Second --apply run is cleanly idempotent');

  // Test 4: --verify passes cleanly on migrated state
  const verifyPass = await runMarketplaceMigration('verify', applyAdapter);
  assert.strictEqual(verifyPass.status, 'COMPLETED', `Expected verify pass, got issues: ${verifyPass.verifyIssues.join('; ')}`);
  assert.strictEqual(verifyPass.verifyIssues.length, 0);
  console.log('  ✅ [PASS] 4. --verify passes with zero issues on migrated state');

  // Test 5: --verify fails closed on unbalanced ledger or unmigrated state
  const { state: badState, adapter: badAdapter } = createInMemoryAdapter({
    ...baseSeed,
    ledgerEntries: [
      { journalTransactionId: 'jtx-1', direction: 'DEBIT', amountMinor: 4900 },
      { journalTransactionId: 'jtx-1', direction: 'CREDIT', amountMinor: 4800 },
    ],
  });
  const verifyFail = await runMarketplaceMigration('verify', badAdapter);
  assert.strictEqual(verifyFail.status, 'FAILED');
  assert.strictEqual(verifyFail.ledgerBalancedCheckPassed, false);
  assert.ok(verifyFail.verifyIssues.some((i) => i.includes('Unbalanced JournalTransaction')));
  assert.ok(badState.runs.length === 0);
  console.log('  ✅ [PASS] 5. --verify fails closed on unmigrated records & unbalanced ledger');

  console.log('\n----------------------------------------------------------------');
  console.log('📊 PHASE 11 MIGRATION RESULTS: 5 OF 5 TESTS PASSED (100%)');
  console.log('----------------------------------------------------------------\n');
}

runPhase11Tests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Phase 11 test failure:', err);
    process.exit(1);
  });
