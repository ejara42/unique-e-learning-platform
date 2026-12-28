# EduSphere — Database Schema, Relationships & Critical Migration Design

**Phase:** Phase 1 — Database & Critical Migration Plan  
**Status:** Design Specification Only (No schemas modified or migrations executed in Phase 1)

---

## 1. Target Database Relationship Diagram

```mermaid
erDiagram
  User ||--o{ Course : "authors (instructorId)"
  User ||--o{ Enrollment : "enrolls (learnerId)"
  User ||--o{ Order : "places (learnerId)"
  User ||--o{ Certificate : "earns (learnerId)"
  User ||--o{ Submission : "submits (learnerId)"
  User ||--o{ AssessmentAttempt : "takes (learnerId)"
  User ||--o{ Notification : "receives (userId)"
  User ||--o{ FileAsset : "owns (ownerId)"
  User ||--o| InstructorBalance : "holds (instructorId)"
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
  Order ||--o{ LedgerEntry : "generates (orderId)"
  Refund ||--o{ LedgerEntry : "reverses (refundId)"
  Payout ||--o{ LedgerEntry : "debits (payoutId)"

  LegacyTenantArchive["Tenant (Read-Only Archive Post-Phase 11)"] ||..o{ Certificate : "historical brandingSnapshot"
```

---

## 2. Target Collections Inventory (Preserved, Upgraded, New, Retired)

### A. Preserved & Upgraded Collections
1. **`users` (`UserModel`)**:
   - **Target Role Fields**: `globalRole` (`PLATFORM_SUPERADMIN | STANDARD_USER`), `activeRole` (`ADMIN | INSTRUCTOR | LEARNER`), `authorizedRoles` (`['ADMIN'|'INSTRUCTOR'|'LEARNER']`), `instructorProfile` (`headline`, `expertise`, `payoutVerified`, `approvedAt`).
   - **Migration Metadata (Retained Safely)**: `institutionId` (optional archival null/string during transition), `migratedFromRole`, `migratedAt`, `needsAdminReview` (boolean for demoted `INSTITUTION_ADMIN` accounts).
   - **Retire**: `institutionalRole`, `institutionalTitle`.
2. **`courses` (`CourseModel`)**:
   - **Upgraded Fields**: `category` + `categorySlug`, `priceCents` (canonical integer cents synced with `price` during transition), `currency` (`'usd'`), `visibility` (`'PUBLIC' | 'UNLISTED'`), `approvalStatus` (`'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'REJECTED' | 'SUSPENDED'`), `language`, `requirements`, `targetAudience`, `subtitle`.
   - **Indexes**: Text index on `{ title: 'text', tagline: 'text', description: 'text', category: 'text', instructorName: 'text' }`; compound indexes `{ isPublished: 1, visibility: 1, category: 1, rating: -1 }`, `{ instructorId: 1, approvalStatus: 1 }`, `{ slug: 1 }` unique.
   - **Retire**: `tenantId`, `institutionName`, `INSTITUTION_RESTRICTED`, `UNDER_PRINCIPAL_REVIEW` (converted during migration).
3. **`enrollments` (`EnrollmentModel`)**:
   - Preserves `{ courseId: 1, learnerId: 1 }` unique compound index, `completedLessonIds`, `progressPercentage`, `finalGrade`, `certificateId`.
   - Adds `orderId?`, `orderItemId?`, `source` (`'FREE' | 'PAID' | 'ADMIN_GRANT' | 'LEGACY_MIGRATION'`), `refundedAt?`; expands `status` with `'REFUNDED'`.
   - Retires `tenantId` scoping (retained only as nullable archival field during Phase 2–10 transition).
4. **`assessments`, `assessmentattempts`, `submissions`**:
   - Preserves all grading, question marks, timed attempts, proctoring flags, and review histories; removes tenant filtering and `INSTITUTION_ADMIN` dependencies (`reviewedBy` becomes Marketplace `ADMIN` when moderation applies).
5. **`certificates` (`CertificateModel`)**:
   - Preserves `certificateNumber`, `verificationHash`, `issuanceKey` unique partial index, `qrCodeData`, `status` (`VALID | REVOKED`), `type`, `achievementTitle`.
   - **Preservation Rule**: Retains `tenantId`, `institutionName`, and `brandingSnapshot` on **already issued institutional records** so historical verification never loses logo/seal/signatory authenticity; new marketplace certificates set `tenantId: null` and populate `brandingSnapshot` from course instructor + EduSphere marketplace metadata.
6. **`livesessions`, `coursereviews`, `courseannouncements`, `fileassets`, `drmkeys`, `transcodejobs`, `processedwebhookevents`, `outboxevents`, `securitytokens`, `scormsessions`, `ltistates`, `lticonsumednonces`, `externalintegrations`, `supporttickets`, `auditlogs`, `notifications`**:
   - Preserved with tenant scoping removed from queries/indexes (`AuditLog`, `Notification`, `LiveSession`, `FileAsset`, `ExternalIntegration` stop filtering by `tenantId`).
   - `SupportTicket.category` evolves `'ACCREDITATION'` -> `'INSTRUCTOR_ONBOARDING' | 'REFUND' | 'PAYOUT'` (keeping `'ACCREDITATION'` readable for legacy tickets).
7. **`aitokenusages` (`AiTokenUsageModel`)**:
   - Replaces unique index `{ tenantId: 1, monthKey: 1 }` with `{ userId: 1, monthKey: 1 }`.

### B. Net-New Marketplace Collections (Phase 4 & Phase 7)
1. **`categories` (`CategoryModel`)**: Marketplace taxonomy (`id`, `name`, `slug` unique, `description`, `icon`, `displayOrder`, `isActive`).
2. **`instructorapplications` (`InstructorApplicationModel`)**: Tracks learner-to-instructor onboarding requests (`id`, `userId`, `headline`, `bio`, `expertiseCategories`, `portfolioUrl`, `status: 'PENDING' | 'APPROVED' | 'REJECTED'`, `reviewedBy`, `remarks`, `createdAt`).
3. **`orders` (`OrderModel`)** & **`orderitems` (`OrderItemModel`)**: Multi-currency-ready integer minor-unit order headers and line items.
4. **`transactions` (`TransactionModel`)**: Immutable payment gateway & settlement transactions.
5. **`refunds` (`RefundModel`)**: Learner refund lifecycle & reversal splits.
6. **`instructorbalances` (`InstructorBalanceModel`)**: Per-instructor pending/available/reserved/lifetime totals.
7. **`ledgerentries` (`LedgerEntryModel`)**: Append-only financial ledger with unique `idempotencyKey`.
8. **`payouts` (`PayoutModel`)** & **`instructorpayoutprofiles` (`InstructorPayoutProfileModel`)**: Payout requests, bank/Connect destination profiles, and admin settlement audit.

### C. Retired Institutional Collections (Phases 2–11 Lifecycle)
1. **`tenants` (`TenantModel`)**: Deprecated after Phase 10; archived to read-only collection or JSON snapshot after verifying all legacy certificate `brandingSnapshot` fields are hydrated.
2. **`admissions` (`AdmissionModel`)**: Archived and retired in Phase 11 (marketplace uses instant/paid enrollment).
3. **`studentinterventions` (`StudentInterventionModel`)**: Archived and retired in Phase 11 (institutional K-12/college pastoral workflow removed).
4. **`institutionalannouncements` (`InstitutionalAnnouncementModel`)**: Archived and retired in Phase 11 (replaced by `CourseAnnouncement` and platform-wide `Notification`).

---

## 3. Critical Migration Analysis (11 Mandatory Legacy Dependencies)

Based on code inspection across `server/src/` (`tenant.ts`, `auth.ts`, `models/index.ts`, `dbRepository.ts`, `routes/*.ts`, `services/*.ts`, `cache/mongoChangeStreamWatcher.ts`, `events/subscribers/notificationSubscribers.ts`, `client/src/`):

| # | Legacy Component / Field | Exact Current Footprint | Target Disposition & Why It Cannot Just Be Deleted | Preservation & Migration Procedure |
|---|---|---|---|---|
| 1 | **`TenantModel` & `tenantMiddleware`** | `server/src/middleware/tenant.ts` runs globally in `server.ts`, reads `x-tenant-slug`, `x-tenant-id`, subdomain host, and JWT `institutionId`, storing in `tenantStorage` (`AsyncLocalStorage`). `tenantRoutes.ts` serves `/api/tenants/*`. `AppContext.tsx` calls `resolveTenantPortal`. | Deleting `TenantModel` blindly breaks `courseRoutes.ts` (`getTenantById`), `certificateRoutes.ts` (`resolveEffectiveBranding`, PDF logos/seals), `aiRoutes.ts`, `liveRoutes.ts`, `interoperabilityRoutes.ts`, and `multi_tenant_http.test.ts`. | **Step 1 (Phases 2–9):** Remove `tenantMiddleware` from request scoping while keeping `TenantModel` readable for certificate fallback. **Step 2 (Phase 11):** Run backfill script ensuring every historical `Certificate` has a complete self-contained `brandingSnapshot` copied from `Tenant`, retire `/api/tenants/*` & `tenant.ts`, archive `tenants` collection rather than hard-dropping immediately. |
| 2 | **`tenantId` & `institutionId`** | Referenced in 22+ backend files (`User.institutionId`, `Course.tenantId`, `Enrollment.tenantId`, `Assessment.tenantId`, `Submission.tenantId`, `Certificate.tenantId`, `AuditLog.tenantId`, `FileAsset.tenantId`, `TranscodeJob.tenantId`, `LiveSession.tenantId`, `Notification.tenantId`, `ExternalIntegration.tenantId`). | Queries in `dbRepository.ts`, `adminRoutes.ts`, `assessmentRoutes.ts`, and `storageService.ts` filter or fail authorization when `tenantId !== user.institutionId`. Deleting fields prematurely breaks old records and historical audit attribution. | Stop requiring or writing `tenantId`/`institutionId` for new records (`null` / omitted). Remove `tenantId` equality checks from catalog, learning, assessment, storage, and live-room ACLs (replace with `course.instructorId === user.id`, active `Enrollment`, or `ADMIN`). Keep `legacyTenantId` / `institutionId` only as non-authoritative historical metadata during rollback window. |
| 3 | **Institutional User Roles** (`INSTITUTION_ADMIN`, `STUDENT`, `INDEPENDENT_LEARNER`, `institutionalRole`) | `UserSchema` (`models/index.ts:104-142`), `auth.ts` role barriers, `authRoutes.ts` signup/role-switch, `principalRoutes.ts`, `adminRoutes.ts`, `App.tsx`, `RoleGuard.tsx`. | Deleting old role enum values before updating `users` documents causes Mongoose validation failures on `user.save()` and locks out existing users mid-session. | **Migration Script:** (a) `PLATFORM_ADMIN` (only where `globalRole === 'PLATFORM_SUPERADMIN'`) -> `activeRole: 'ADMIN', authorizedRoles: ['ADMIN']`; (b) `STUDENT` / `INDEPENDENT_LEARNER` -> `activeRole: 'LEARNER', authorizedRoles: ['LEARNER']`; (c) `INSTRUCTOR` -> `activeRole: 'INSTRUCTOR', authorizedRoles: ['INSTRUCTOR', 'LEARNER']`; (d) **`INSTITUTION_ADMIN` -> NEVER promoted to `ADMIN`!** Set `activeRole: 'LEARNER'`, `authorizedRoles: authoredCourseCount > 0 ? ['INSTRUCTOR', 'LEARNER'] : ['LEARNER']`, `migratedFromRole: 'INSTITUTION_ADMIN'`, `needsAdminReview: true`, and **increment `tokenVersion += 1`** so stale JWTs force re-issue cleanly. |
| 4 | **`INSTITUTION_RESTRICTED` Courses** | `Course.visibility` (`PUBLIC | INSTITUTION_RESTRICTED`), checked in `dbRepository.ts:148-190`, `courseRoutes.ts:198-300, 520`, `searchService.ts:108-115`. | Simply deleting the visibility filter could accidentally expose private draft institutional exams/courses if `isPublished` wasn't checked, or conversely leave `INSTITUTION_RESTRICTED` courses invisible forever once `user.institutionId` is unused! | **Migration Decision (Explicit Review Rule):** During migration script: convert published `INSTITUTION_RESTRICTED` courses to `visibility: 'UNLISTED'` (accessible via direct link / existing enrolled learners) OR `PUBLIC` only upon instructor/admin review; keep `isPublished: false` courses in `DRAFT`. Existing enrolled learners retain uninterrupted access via `Enrollment`. |
| 5 | **Principal Approval Workflows** | `principalRoutes.ts` (`/api/principal/*`), `Course.approvalStatus: 'UNDER_PRINCIPAL_REVIEW'`, `Assessment.status: 'PENDING_REVIEW'`, `PrincipalConsolePage.tsx`. | Courses currently stuck in `UNDER_PRINCIPAL_REVIEW` or exams in `PENDING_REVIEW` would become orphaned without a reviewer once `INSTITUTION_ADMIN` and `principalRoutes.ts` are removed. | Migrate `Course.approvalStatus === 'UNDER_PRINCIPAL_REVIEW'` -> `'PENDING_REVIEW'` (routed to Marketplace `ADMIN` Moderation Queue); convert `'APPROVED'` -> `'PUBLISHED'` (when `isPublished: true`) or `'DRAFT'`. For `Assessment`, preserve `'PUBLISHED'` and `'DRAFT'`/`'ARCHIVED'`; allow instructor direct publish or `ADMIN` review. Retire `principalRoutes.ts` & `PrincipalConsolePage.tsx` in Phase 11. |
| 6 | **Institutional Admission & Announcement Models** | `AdmissionModel` (`adminRoutes.ts:73-160`), `StudentInterventionModel` (`principalRoutes.ts:288-385`), `InstitutionalAnnouncementModel` (`principalRoutes.ts:390-425`, `notificationSubscribers.ts:54-78`). | Deleting models outright without backup removes historical admissions and warning logs. | Stop exposing APIs/UI in Phases 9–11; archive collections with timestamped export (`edusphere_archive_*` or cold JSON backup); route instructor-to-learner course updates exclusively through `CourseAnnouncementModel` + `NotificationModel`. |
| 7 | **Tenant-Specific Storage Prefixes (`tenants/${tenantId}/`)** | `storageService.ts:238, 309` writes S3 keys `${tenantPrefix}/${category}/${ownerId}/${assetId}-${fileName}` and enforces `isSameTenant` ACL on `getManagedAssetContent`, `getPresignedDownloadUrl`, `deleteAsset`. | Changing prefix logic naively or renaming S3/R2 keys breaks every existing course thumbnail, PDF material, HLS playlist, and verification document URL stored in `Course.modules` and `Certificate.brandingSnapshot`. | **Keep existing R2 objects in place!** `FileAsset.key` already stores the full object key. New uploads use `marketplace/courses/...` or `marketplace/users/...`. Remove `isSameTenant` bypass & `INSTITUTION_ADMIN` delete privilege in `storageService.ts`; authorize private `COURSE_MATERIAL` downloads by `ownerId === userId`, `ADMIN`, or active `Enrollment` in the associated course. |
| 8 | **Tenant-Specific Socket.IO Rooms** | `socketService.ts:154-159, 444-451` joins `tenant:${user.institutionId}` and `role:${institutionId}:${activeRole}`; `notificationSubscribers.ts:21, 56` emits to `INSTITUTION_ADMIN` / tenant rooms. | Removing `tenant:*` joins silently drops notifications if emitters still target `tenant:*` or `INSTITUTION_ADMIN`. | Migrate all emitters (`notificationSubscribers.ts`, `courseRoutes.ts`, `adminRoutes.ts`) to `user:${userId}` and `role:ADMIN` / `classroom:${sessionId}`, then remove `tenant:*` room joins in `socketService.ts`. |
| 9 | **AI Token Quotas & Feature Flags** | `aiRoutes.ts:22-75` (`checkTenantAiPolicy`), `AiTokenUsageModel(tenantId, monthKey)`, `liveRoutes.ts:103-112` (`LIVE_CLASSES`), `interoperabilityRoutes.ts:101-111` (`SCORM`), `certificateRoutes.ts:241-246` (`PDF_CERTIFICATES`). | Deleting `Tenant` breaks `aiRoutes.ts`, `liveRoutes.ts`, `interoperabilityRoutes.ts`, and `certificateRoutes.ts` if those policy checks still call `repo.getTenantById(tenantId)`. | Remove `enabledFeatures` tenant checks from `liveRoutes`, `interoperabilityRoutes`, `certificateRoutes`, and `aiRoutes` (all marketplace learners/instructors receive uniform platform capabilities). Migrate `AiTokenUsage` from `tenantId` key to `userId + monthKey` with global per-role platform quotas. |
| 10 | **Certificate Historical Branding Snapshots** | `Certificate.brandingSnapshot` + `certificateRoutes.ts:169-218` (`resolveEffectiveBranding` falls back to `repo.getTenantById(cert.tenantId)` when snapshot fields are missing). | Deleting `TenantModel` before backfilling `brandingSnapshot` would wipe logos, seals, colors, and signatory titles off older issued institutional certificates! | **Mandatory Backfill Before Tenant Retirement:** Run idempotent migration script over `certificates` where `tenantId != null`: resolve `Tenant`, materialize missing `institutionName`, `logoUrl`, `sealImageUrl`, `primaryColor`, `secondaryColor`, `portalTagline`, `signatoryName`, `signatoryTitle` directly onto `Certificate.brandingSnapshot`, verify image `FileAsset` records stay readable (`isPublic: true` or via certificate endpoint), and update `certificateRoutes.ts` to read strictly from `certificate.brandingSnapshot` without calling `TenantModel`. |
| 11 | **Tenant-Based Indexes & Aggregations** | Compound indexes in `models/index.ts` (`User{institutionId, activeRole}`, `Course{tenantId, isPublished}`, `Course{slug, tenantId}`, `Assessment{tenantId, status}`, `AuditLog{tenantId, timestamp}`, `LiveSession{tenantId, status}`, `FileAsset{tenantId, category}`, `AiTokenUsage{tenantId, monthKey}`). | Creating global `slug` unique index on `courses` can fail (`E11000`) if two legacy tenants created the same `slug` (since old index was `{slug: 1, tenantId: 1}`). Similarly `{tenantId: 1, monthKey: 1}` on `AiTokenUsage` fails when `tenantId` becomes `null`. | Pre-index deduplication check in migration script: append short course `id` suffix if duplicate `Course.slug` exists across tenants; migrate `AiTokenUsage` documents to `userId`; create new marketplace indexes cleanly (`{ isPublished: 1, visibility: 1, category: 1 }`, `{ instructorId: 1, approvalStatus: 1 }`, `{ userId: 1, monthKey: 1 }`, plus commerce indexes) before dropping legacy tenant indexes. |

---

## 4. Existing-to-Target Data Migration Matrix

| Source Entity / Scope | Migration Rule / Transformation | Data Preserved | Conflict / Edge-Case Resolution |
|---|---|---|---|
| `User` (`PLATFORM_ADMIN` + `PLATFORM_SUPERADMIN`) | `activeRole = 'ADMIN'`, `authorizedRoles = ['ADMIN']`, `globalRole = 'PLATFORM_SUPERADMIN'` | `id`, `email`, `passwordHash`, `fullName`, `avatarUrl`, `bio`, `security`, `createdAt` | If a corrupted user had `activeRole = 'PLATFORM_ADMIN'` without `PLATFORM_SUPERADMIN`, demote to `LEARNER` and audit-log. |
| `User` (`INSTITUTION_ADMIN`) | `activeRole = 'LEARNER'`, `authorizedRoles = (hasAuthoredCourses ? ['INSTRUCTOR', 'LEARNER'] : ['LEARNER'])`, `migratedFromRole = 'INSTITUTION_ADMIN'`, `needsAdminReview = true`, `tokenVersion += 1` | Account profile, existing authored courses/enrollments/certificates | **Zero auto-promotion to `ADMIN`**. Must apply/be reviewed by `ADMIN` if requesting staff/admin duties. |
| `User` (`INSTRUCTOR`) | `activeRole = 'INSTRUCTOR'`, `authorizedRoles = ['INSTRUCTOR', 'LEARNER']`, `tokenVersion += 1` | Authored courses, live sessions, assessments, Google Classroom OAuth link | Can switch freely between Instructor Studio and Learner view. |
| `User` (`STUDENT`, `INDEPENDENT_LEARNER`) | `activeRole = 'LEARNER'`, `authorizedRoles = ['LEARNER']`, `tokenVersion += 1` | Enrollments, lesson progress, submissions, certificates, notifications | Unified learner experience; may apply via `InstructorApplication` to add `'INSTRUCTOR'`. |
| `Course` (`visibility`, `approvalStatus`) | `UNDER_PRINCIPAL_REVIEW` -> `PENDING_REVIEW`; `APPROVED` & `isPublished` -> `PUBLISHED`; `DRAFT` -> `DRAFT`; `INSTITUTION_RESTRICTED` & `isPublished` -> `UNLISTED` (or `PUBLIC` per release signoff) | `id`, `title`, unique `slug`, `modules`, `lessons`, `completionCriteria`, `instructorId`, ratings, counts | Deduplicate any colliding `slug` across tenants by appending `-${course.id.slice(-4)}` before adding unique `slug` index. |
| `Enrollment`, `Submission`, `Assessment`, `AssessmentAttempt` | Preserve 100% of records; leave `tenantId` ignored / optional archival field | All active/completed enrollments, lesson completions, grades, attempts, proctoring logs | Active `INSTITUTION_RESTRICTED` enrollments remain valid for enrolled learners even when course becomes `UNLISTED`/`PUBLIC`. |
| `Certificate` | Hydrate missing `brandingSnapshot` from `Tenant`; preserve `certificateNumber`, `verificationHash`, `qrCodeData`, `status` | Historical seals, logos, signatories, grades, PDF/verify validity | Run snapshot completeness check (100% of tenant certs populated) prior to retiring `TenantModel`. |
| `FileAsset`, `DrmKey`, `TranscodeJob` | Keep existing `key`, `storageProvider`, `inlineData`, `localPath`, AES-128 `DrmKey` untouched | All existing uploaded thumbnails, PDFs, videos, HLS playlists | ACL updated to course-enrollment / owner / `ADMIN` rather than `tenantId` match. |
| `ProcessedWebhookEvent` | Preserve all completed webhook records; create zero synthetic `Order` rows without verified amount, or backfill verified historical Stripe payments if needed | Idempotency history | Prevents replay of past Stripe events post-migration. |
| `Tenant`, `Admission`, `StudentIntervention`, `InstitutionalAnnouncement` | Mark read-only archive; export immutable JSON/MongoDB archive backup in Phase 11 | Full compliance/audit archive | Rollbackable by restoring archived collections if migration aborts pre-cutover. |

---

## 5. Rollback & Idempotency Rules for Migration Scripts

1. **Idempotent Script Execution**: Every migration script (`server/src/scripts/migrateToMarketplace.ts`) must support `--dry-run`, `--apply`, and `--verify` modes, writing a `MigrationRunLog` and using idempotent `$set` checks (`migratedAt` markers) so re-running never corrupts already-migrated records.
2. **Pre-Cutover Backup**: Mandatory MongoDB Atlas snapshot (`mongodump` / Atlas Cloud Backup checkpoint) before Phase 11 write execution.
3. **Dual-Read Transition Window (Phases 2–10)**: New backend code reads both legacy role aliases (`PLATFORM_ADMIN -> ADMIN`, `STUDENT|INDEPENDENT_LEARNER -> LEARNER`) and dual-writes compatible fields until Phase 11 cutover cleans up legacy UI/routes.
4. **Rollback Trigger**: If `--verify` detects any missing certificate snapshot, duplicate `Course.slug`, orphaned active enrollment, or >0% failed smoke tests on staging, abort cutover and restore from the pre-migration snapshot.
