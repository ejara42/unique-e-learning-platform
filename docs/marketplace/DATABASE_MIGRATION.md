# EduSphere — Database Schema, Relationships & Critical Migration Design

**Phase:** Phase 1 — Database & Critical Migration Design (Revised — Awaiting Phase 2 Approval)  
**Status:** Design Specification Only (No schemas modified or migrations executed in Phase 1)

---

## 1. Target Database Relationship Diagram

```mermaid
erDiagram
  User ||--o{ Course : "authors (instructorId)"
  User ||--o{ Enrollment : "enrolls (learnerId)"
  User ||--o| InstructorApplication : "applies (userId)"
  User ||--o{ Order : "places (learnerId)"
  User ||--o{ Certificate : "earns (learnerId)"
  User ||--o{ Submission : "submits (learnerId)"
  User ||--o{ AssessmentAttempt : "takes (learnerId)"
  User ||--o{ Notification : "receives (userId)"
  User ||--o{ FileAsset : "owns (ownerId)"
  User ||--o{ InstructorBalance : "holds per currency (instructorId)"
  User ||--o| InstructorPayoutProfile : "configures (instructorId)"
  User ||--o{ Payout : "requests (instructorId)"
  User ||--o{ LedgerEntry : "tracks (instructorId)"

  Category ||--o{ Course : "categorizes (categorySlug)"
  Course ||--o{ Enrollment : "has (courseId)"
  Course ||--o{ OrderItem : "purchased via (courseId)"
  Course ||--o{ Assessment : "contains (courseId)"
  Course ||--o{ LiveSession : "hosts (courseId)"
  Course ||--o{ CourseReview : "receives (courseId)"
  Course ||--o{ CourseAnnouncement : "publishes (courseId)"
  Course ||--o{ TranscodeJob : "processes (courseId)"
  Course ||--o{ DrmKey : "protects (courseId)"

  Assessment ||--o{ AssessmentAttempt : "tracks (assessmentId)"
  Assessment ||--o{ Submission : "receives (assessmentId)"
  Submission ||--o| Certificate : "triggers (assessmentId)"

  Order ||--|{ OrderItem : "contains (orderId)"
  Order ||--o{ Transaction : "settled by (orderId)"
  OrderItem ||--o{ Refund : "refunded via (orderItemId)"
  JournalTransaction ||--|{ LedgerEntry : "balances postings (journalTransactionId)"
  Order ||--o{ JournalTransaction : "posts via (referenceId)"
  Refund ||--o{ JournalTransaction : "reverses via (referenceId)"
  Payout ||--o{ JournalTransaction : "debits via (referenceId)"

  LegacyTenantArchive["Tenant (Read-Only Archive Post-Phase 11)"] ||..o{ Certificate : "historical brandingSnapshot"
  MigrationRun ||--o{ MigrationException : "quarantines anomalies (runId)"
```

---

## 2. Target Collections Inventory (Preserved, Upgraded, New, Retired)

### A. Preserved & Upgraded Collections
1. **`users` (`UserModel`)**:
   - **Target Auth & Role Fields**: `globalRole` (`PLATFORM_SUPERADMIN | STANDARD_USER`), `activeRole` (`ADMIN | INSTRUCTOR | LEARNER`), `authorizedRoles` (`['ADMIN' | 'INSTRUCTOR' | 'LEARNER']`), `accountStatus` (`ACTIVE | SUSPENDED | DISABLED`, replacing untyped/mixed suspension flags), `tokenVersion`, `instructorProfile` (`headline`, `expertise`, `kycVerified`, `approvedAt`).
   - **Migration Metadata (Retained Safely)**: `institutionId` (non-authoritative archival during transition), `migratedFromRole`, `migratedAt`, `needsAdminReview`.
   - **Retire in Phase 11**: `institutionalRole`, `institutionalTitle`.
2. **`courses` (`CourseModel`)**:
   - **Upgraded Fields**: `category` + `categorySlug`, `priceMinor` (integer minor units) + `currency` (ISO 4217 e.g. `'USD'`) + `currencyMinorUnit` (plus transitional `price` synced during Expand-and-Contract), `visibility` (`'PUBLIC' | 'UNLISTED'`), `approvalStatus` (`'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'REJECTED' | 'SUSPENDED'`), `language`, `requirements`, `targetAudience`, `subtitle`, `legacySlugs` (`string[]`), `quarantined` (`boolean`), `quarantineReason` (`string?`).
   - **Indexes**: Text index on `{ title: 'text', tagline: 'text', description: 'text', category: 'text', instructorName: 'text' }`; compound indexes `{ isPublished: 1, visibility: 1, category: 1, rating: -1 }`, `{ instructorId: 1, approvalStatus: 1 }`, `{ slug: 1 }` unique.
   - **Retire in Phase 11**: `tenantId`, `institutionName`, `INSTITUTION_RESTRICTED`, `UNDER_PRINCIPAL_REVIEW`.
3. **`enrollments` (`EnrollmentModel`)**:
   - Preserves `{ courseId: 1, learnerId: 1 }` unique compound index, `completedLessonIds`, `progressPercentage`, `finalGrade`, `certificateId`.
   - Adds `orderId?`, `orderItemId?`, `source` (`'FREE' | 'PAID' | 'ADMIN_GRANT' | 'LEGACY_MIGRATION'`), `refundedAt?`; expands `status` with `'REFUNDED'`.
4. **`assessments`, `assessmentattempts`, `submissions`**:
   - Preserves all grading, question marks, timed attempts, proctoring flags, and review histories; removes tenant filtering and `INSTITUTION_ADMIN` dependencies (`reviewedBy` becomes Marketplace `ADMIN`).
5. **`certificates` (`CertificateModel`)**:
   - Preserves `certificateNumber`, `verificationHash`, `issuanceKey` unique partial index, `qrCodeData`, `status` (`VALID | REVOKED`), `type`, `achievementTitle`, `brandingSnapshot`.
   - **Historical Preservation**: Retains backfilled `brandingSnapshot` (and nullable archival `tenantId`/`institutionName`) on previously issued institutional certificates; adds `brandingNeedsVerification?: boolean` when historical tenant/asset was missing.
6. **`fileassets` (`FileAssetModel`)**:
   - Adds `courseId?: string` (required for `COURSE_MATERIAL`, `VIDEO_SOURCE`, `TRANSCODED_HLS`), expands `category` enum explicitly (`COURSE_THUMBNAIL | IMAGE | COURSE_MATERIAL | VIDEO_SOURCE | TRANSCODED_HLS | INSTRUCTOR_VERIFICATION_DOC | BANK_VERIFICATION_DOC | VERIFICATION_DOC | LEGACY_CERTIFICATE_ASSET`), preserves existing R2 `key` verbatim.
7. **`livesessions`, `coursereviews`, `courseannouncements`, `drmkeys`, `transcodejobs`, `processedwebhookevents`, `outboxevents`, `securitytokens`, `scormsessions`, `ltistates`, `lticonsumednonces`, `externalintegrations`, `supporttickets`, `auditlogs`, `notifications`**:
   - Preserved with tenant scoping removed from runtime queries and new writes.
8. **`aitokenusages` (`AiTokenUsageModel`)**:
   - Replaces `{ tenantId: 1, monthKey: 1 }` with `{ userId: 1, monthKey: 1 }` for marketplace quotas; historical tenant-keyed documents move to `aitokenusages_archive`.

### B. Net-New Marketplace Collections (Mapped to Target Phases)
1. **`instructorapplications` (`InstructorApplicationModel`) — Phase 2**: Learner-to-instructor requests (`id`, `userId`, `headline`, `bio`, `expertiseCategories`, `portfolioUrl`, `verificationAssetIds`, `status`: `'PENDING' | 'APPROVED' | 'REJECTED'`, `reviewedBy`, `remarks`, `createdAt`, `reviewedAt`).
2. **`categories` (`CategoryModel`) — Phase 3/4**: Marketplace taxonomy (`id`, `name`, `slug` unique, `description`, `icon`, `displayOrder`, `isActive`).
3. **`orders`, `orderitems`, `transactions`, `journaltransactions`, `ledgerentries`, `refunds`, `instructorbalances`, `payouts`, `instructorpayoutprofiles` — Phase 7**: Balanced financial ledger and payout lifecycle models (minor-unit integer precision + ISO 4217 `currency`).
4. **`migrationruns`, `migrationexceptions` — Phase 11**: Auditable migration execution logs and quarantined exception records.

### C. Retired Institutional Collections (Phase 11 Archive & Contract)
- **`tenants`**, **`admissions`**, **`studentinterventions`**, **`institutionalannouncements`**: Frozen, exported to immutable backup/archive collections (`_archive_*`), and decommissioned only after Phase 11 `--verify` passes.

---

## 3. Critical Migration Analysis (11 Legacy Dependencies)

1. **`TenantModel` & `tenantMiddleware`**: Keep readable during Phases 2–10 while stripping `tenantMiddleware` from authorization decisions. Backfill all `Certificate.brandingSnapshot` rows before archiving `tenants` and removing `/api/tenants/*` in Phase 11.
2. **`tenantId` & `institutionId`**: Stop requiring or populating on new marketplace records. Replace `tenantId` equality ACLs in `dbRepository`, `courseRoutes`, `assessmentRoutes`, `storageService`, `liveRoutes`, and `aiRoutes` with ownership (`course.instructorId === user.id`), active `Enrollment`, or `ADMIN` (`requireAdmin`).
3. **Institutional User Roles (`INSTITUTION_ADMIN`, `STUDENT`, `INDEPENDENT_LEARNER`, `institutionalRole`)**: Map `PLATFORM_ADMIN` (only where `globalRole === 'PLATFORM_SUPERADMIN'`) -> `ADMIN`; `STUDENT | INDEPENDENT_LEARNER` -> `LEARNER`; `INSTRUCTOR` -> `INSTRUCTOR` + `LEARNER`; **`INSTITUTION_ADMIN` -> `LEARNER` (plus `'INSTRUCTOR'` only if owning courses, NEVER `ADMIN`)**, increment `tokenVersion += 1` across migrated accounts.
4. **`INSTITUTION_RESTRICTED` Courses**: Convert published `INSTITUTION_RESTRICTED` courses to `UNLISTED` (accessible via link + existing enrollees, reviewed before promoting to `PUBLIC`); keep unpublished courses as `DRAFT`. Preserve all existing active `Enrollment` records.
5. **Principal Approval Workflows (`principalRoutes.ts`, `UNDER_PRINCIPAL_REVIEW`)**: Convert `UNDER_PRINCIPAL_REVIEW` -> `PENDING_REVIEW` (routed to `ADMIN` Moderation Queue); convert `APPROVED` -> `PUBLISHED` (if `isPublished: true`) or `DRAFT`. Retire `/api/principal/*` in Phase 11.
6. **Institutional Admission & Announcement Models**: Archive `Admission`, `StudentIntervention`, and `InstitutionalAnnouncement` in Phase 11; retain `CourseAnnouncement` and user/admin `Notification`.
7. **Tenant-Specific Storage Prefixes (`tenants/${tenantId}/`)**: Keep pre-migration R2 object keys untouched via `FileAsset.key`; route new uploads to `marketplace/...` prefixes; eliminate `isSameTenant` and `INSTITUTION_ADMIN` ACL bypasses.
8. **Tenant-Specific Socket.IO Rooms**: Migrate emitters (`notificationSubscribers.ts`) from `tenant:${id}` and `role:${id}:INSTITUTION_ADMIN` to `user:${userId}`, `role:ADMIN`, and `classroom:${sessionId}`, then drop `tenant:*` joins.
9. **AI Token Quotas & Feature Flags**: Remove `tenant.settings.enabledFeatures` gates from AI, Live, SCORM, and PDF certificates; switch `AiTokenUsage` from `tenantId` to `userId + monthKey` and archive old tenant counters.
10. **Certificate Historical Branding Snapshots**: Materialize missing `brandingSnapshot` fields from `Tenant` onto every institutional `Certificate` prior to Phase 11 cutover; handle missing tenants/assets via quarantine rather than failing `/verify/:code` or `/pdf`.
11. **Tenant-Based Indexes & Aggregations**: Deduplicate `Course.slug` across tenants before enforcing global unique `{ slug: 1 }`; archive tenant `AiTokenUsage` before creating unique `{ userId: 1, monthKey: 1 }`; drop tenant compound indexes only in Stage D (Contract).

---

## 4. Migration Exception Handling & Quarantine Strategy

Migration scripts **never silently drop or discard unresolved records**. Every anomaly writes a structured `MigrationException` document (`runId`, `exceptionCode`, `collection`, `recordId`, `severity`, `details`, `quarantined`, `resolutionStatus`: `'OPEN' | 'RESOLVED'`, `resolvedBy?`, `resolvedAt?`) for `ADMIN` review:

| # | Anomaly Class | Exception Code | Quarantine & Non-Destructive Handling |
|---|---|---|---|
| 1 | **Missing historical tenant** (e.g., `Certificate.tenantId` or `Course.tenantId` points to missing `Tenant` doc) | `MISSING_HISTORICAL_TENANT` | Do **not** delete certificate or course. On `Certificate`, preserve `certificate.institutionName` if present (else set `'Archived Institution'`), populate fallback `brandingSnapshot`, set `brandingNeedsVerification: true`, log `MigrationException`. |
| 2 | **Missing certificate branding assets** (`logoUrl`/`sealImageUrl` `FileAsset` missing, `DELETED`, or broken external URL) | `MISSING_CERT_ASSET` | Clear the broken image reference from runtime rendering into `legacyUnresolvedLogoUrl` / `legacyUnresolvedSealUrl`, keep `status: 'VALID'` / `verificationHash` intact, render clean institutional monogram in `certificatePdfService`, and log `MigrationException`. |
| 3 | **Orphaned courses** (`Course.instructorId` missing or references deleted/nonexistent `User`) | `ORPHANED_COURSE` | Set `quarantined: true`, `quarantineReason: 'ORPHANED_INSTRUCTOR'`, `approvalStatus: 'SUSPENDED'`, `isPublished: false` (blocks **new** purchases/enrollments), while keeping read access for already-enrolled active learners until `ADMIN` reassigns `instructorId` or archives. |
| 4 | **Duplicate slugs** (two legacy tenants share identical `Course.slug`) | `SLUG_DEDUPLICATED` | Keep earliest published course's canonical `slug`; rename subsequent duplicates to `${slug}-${course.id.slice(-4)}`, push old slug to `course.legacySlugs`, and log `MigrationException` (`severity: 'INFO'`). |
| 5 | **Incomplete instructor profiles** (legacy `INSTRUCTOR` missing bio, headline, or payout KYC) | `INCOMPLETE_INSTRUCTOR_PROFILE` | Preserve `INSTRUCTOR` role & existing authored courses cleanly; set `instructorProfile.kycVerified = false`, allow draft/edit, **block paid payout approval** until `InstructorPayoutProfile` + KYC are completed, and log `MigrationException`. |
| 6 | **Unverified historical payments** (`ProcessedWebhookEvent` lacking an `Order`, or ambiguous legacy checkout/audit log lacking verified currency/minor amount) | `UNVERIFIED_HISTORICAL_PAYMENT` | **Never mint synthetic `JournalTransaction`, `LedgerEntry`, or withdrawable `InstructorBalance` credits** without verified Stripe payment records! Preserve existing `Enrollment` cleanly (`source: 'LEGACY_MIGRATION'`) and quarantine payment metadata to `MigrationException` for manual financial audit. |
| 7 | **Unmappable tenant AI quotas** (`AiTokenUsage` rows keyed strictly by `tenantId`, impossible to attribute retroactively to individual learners/instructors) | `UNMAPPABLE_TENANT_AI_QUOTA` | Copy tenant usage docs unchanged to `aitokenusages_archive`, log `MigrationException`, and initialize per-`userId` monthly quotas from `0` at cutover cleanly without corrupting `{ userId, monthKey }` unique index. |

---

## 5. Expand-and-Contract Deployment, Backup Verification & Rollback Plan

### 5.1 Four-Stage Expand-and-Contract Rollout
1. **Stage A — Expand (Code + Additive Schema, Zero Breaking Changes)**:
   - Deploy dual-compatible models (`ADMIN/LEARNER/INSTRUCTOR` + legacy aliases, `priceMinor`/`currency` synced with `price`, commerce collections, `MigrationException`).
   - Old and new application instances can coexist cleanly against the expanded schema.
2. **Stage B — Write-Freeze, Snapshot & Data Migration**:
   - Place API in controlled **mutation write-freeze** (`503` on state-changing routes & pause Stripe webhook processing cleanly via Stripe retry window) while keeping read/verification/playback safe or brief maintenance window.
   - Take full **MongoDB Atlas Backup Snapshot** (`mongodump` secondary verification) and **verify restore integrity** on an isolated staging database (`verifyBackupRestore` + schema count assertions).
   - Run `migrateToMarketplace.ts --dry-run` -> inspect report -> `--apply` -> `--verify` -> inspect `MigrationException` report.
   - Execute **Post-Migration Financial & Data Reconciliation** (assert 100% certificate snapshot coverage, zero duplicate slugs, balanced ledger check `SUM(DEBITS) === SUM(CREDITS)`).
3. **Stage C — Switchover**:
   - Lift write-freeze, deploy Marketplace runtime (`ADMIN`, `INSTRUCTOR`, `LEARNER`, commerce checkout/webhooks), invalidate pre-migration sessions via incremented `tokenVersion`, and monitor error rates & webhook reconciliation.
4. **Stage D — Contract (Delayed Cleanup After Soak)**:
   - After 7–14 days stable operation with zero rollback triggers: retire legacy `/api/tenants`, `/api/principal`, `/api/admin/admissions`, institutional frontend routes, and drop legacy tenant indexes/collections (retaining immutable backup archives).

### 5.2 Recovery Objectives & Rollback Triggers
- **RPO (Recovery Point Objective)**: `0` during planned Stage B write-freeze cutover snapshot; `<= 5 minutes` post-cutover via MongoDB Atlas continuous oplog backup.
- **RTO (Recovery Time Objective)**: `<= 30 minutes` to restore pre-cutover snapshot + revert Render/Cloudflare Worker deployment tags to Stage A release.
- **Mandatory Rollback Triggers**:
  - Any `Certificate` missing `brandingSnapshot` or failing `/verify/:code` / PDF rendering after `--verify`.
  - Any `UnbalancedJournalError` or mismatch between `LedgerEntry` totals and `InstructorBalance`.
  - Unexplained loss of active `Enrollment` access or failed login/auth regression in post-cutover smoke suite.
  - Any critical privilege escalation check failing (`INSTITUTION_ADMIN` holding `ADMIN` privileges).
