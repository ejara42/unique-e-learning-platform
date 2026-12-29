# EduSphere — Marketplace Transformation Plan, Risk Register & Roadmap

**Phase:** Phase 1 — Target Architecture & Migration Design (Revised — Awaiting Phase 2 Approval)  
**Baseline State:** Controlled Phase 0 Repairs Verified (`server` & `client` builds passing; 90/90 Vitest passing; 101/101 non-DB server suites passing; live MongoDB integration tests blocked/failing offline).

---

## 1. Technical Risk Assessment & Observed Baseline Blockers

1. **Verified Passing Post-Repair Baseline**:
   - `server` `tsc` (`exit 0`), `client` `tsc && vite build` (`exit 0`, 2,581 modules), `client` Vitest (`18/18` files, `90/90` tests).
   - `test:security` (`34/34`), `test:phase-b` (`22/22`), `test:enterprise` (`12/12`), `test:all` (`13/13`), `phase_a_mongodb` (`8/8`), `principal_governance` (`7/7`), `seeder_safety` (`5/5`).
2. **MongoDB Atlas Network Blockers (`querySrv ECONNREFUSED _mongodb._tcp.cluster0.gf7opul.mongodb.net`)**:
   - Sandbox/offline runner cannot reach Atlas SRV DNS, causing `test:integration` (`4/4 [BLOCKED]`), `test:queue` (fatal exit `1`), and Playwright `test:e2e` (not run).
3. **`test:api` Test 60 Failure (`PATCH /api/certificates/:id/revoke` -> HTTP 500)**:
   - Observed at `server/tests/api/multi_tenant_http.test.ts:3474`. `certificateRoutes.ts:371-383` invokes `repo.createAuditLog(...)`, which calls `assertActiveStorage()` and throws `DatabaseUnavailableError` (`503` caught as `500`) because Test 60 mocked certificate/tenant methods without mocking `repo.createAuditLog`.
4. **`test:drm` Test 3 Crash (`DatabaseUnavailableError` at `mediaRoutes.ts:77`)**:
   - Observed in `server/tests/media/drm_playback_lifecycle.test.ts:168-170`. When MongoDB is offline, `drm_playback_lifecycle.test.ts` sets `connectionState.isConnected = true`, but the background `connectToMongoDB()` SRV lookup rejects asynchronously after Test 1 and resets `connectionState.isConnected = false`, causing `repo.getUserById` to fail closed in Test 3.
5. **Infrastructure & External Dependency Gaps (Not Production-Ready Today)**:
   - **Commerce Ledger & Payout Rails**: `paymentService.ts` has Checkout + `ProcessedWebhookEvent` only; balanced `JournalTransaction` / `LedgerEntry` / `Order` / `Refund` / `Payout` collections are not yet implemented.
   - **Ethiopia & Stripe Merchant/Payout Limitations**: Stripe does **not** support Ethiopia (`ET`) as a merchant country or Stripe Connect payout country; domestic Ethiopian PSPs (Chapa, Telebirr, CBE Birr) are **not implemented**; manual `BANK_TRANSFER` treasury settlement recording is **not** an automated payment rail and carries external banking, KYC, tax, and National Bank of Ethiopia (NBE) FX compliance dependencies.
   - **Process-Local State**: `server.ts` rate limiter (`Map`), `cacheService.ts` (`Map`), and `searchService.ts` (`Map`) require Redis/MongoDB indexing before horizontal multi-replica scaling (`WEB_CONCURRENCY > 1`).

---

## 2. Risk Register

| ID | Risk Description | Severity | Likelihood | Mitigation Strategy |
|---|---|---|---|---|
| **R-01** | **Privilege Escalation via Migration**: Former `INSTITUTION_ADMIN` or `PRINCIPAL` gains `ADMIN` access | **Critical** | Medium | Enforce `requireAdmin` (5-factor DB check) and demote all `INSTITUTION_ADMIN` to `LEARNER` (+ `INSTRUCTOR` only if course owner); increment `tokenVersion`; block `INSTRUCTOR` self-signup. |
| **R-02** | **Conflating Manual Payout Logs with Payment Rails / Ethiopia Blocked**: Assuming automated Stripe Connect or domestic ETB bank payouts work out-of-the-box | **Critical** | High | Maintain 6-layer payment separation; mark Stripe Connect and Ethiopian PSPs explicitly **UNIMPLEMENTED**; implement generic minor-unit (`amountMinor` + `currency`) balanced journal + two-step manual treasury `/approve` -> `/settle` workflow only after legal/banking/NBE FX sign-off. |
| **R-03** | **Unbalanced Ledger / Rounding Drift Across Currencies**: Using float math or hardcoded USD cents | **Critical** | Medium | Enforce integer minor units (`amountMinor`, `currency`, `currencyMinorUnit`), `SUM(DEBITS) === SUM(CREDITS)` invariant on every `JournalTransaction`, unique `idempotencyKey`, and automated `LedgerEntry <-> InstructorBalance` reconciliation. |
| **R-04** | **Migration Data Loss or Corrupt Fallback**: Discarding missing tenants, orphaned courses, missing cert assets, or inventing synthetic payments | **High** | Medium | Quarantine all 7 anomaly classes in `MigrationException` without deleting records; backfill `Certificate.brandingSnapshot` before Stage D; never mint unverified historical balances. |
| **R-05** | **Private Verification / KYC Document Exposure**: Retaining `storageRoutes.ts:82` rule marking `VERIFICATION_DOC` public without auth | **High** | High | Enforce `requireAuth` + `isPublic: false` + strict `ownerId` / `ADMIN` ACLs (plus audit logging for `BANK_VERIFICATION_DOC`) across all 6 storage classes; preserve legacy R2 keys verbatim. |
| **R-06** | **Encryption Key Compromise / Unrotatable Bank Secrets**: Falling back to `JWT_SECRET` as seen in `googleClassroomService.ts:36` | **High** | Medium | Require dedicated `PAYOUT_DATA_ENCRYPTION_KEY` (fail fast in prod), store `encKeyVersion` + AAD per AES-256-GCM ciphertext, support keyring rotation. |
| **R-07** | **Course Slug Collisions & Live DB Test Blindness**: Unique `Course.slug` `E11000` on migration; offline test runners skipping replica tests | **Medium** | High | Deduplicate slugs (`${slug}-${id.slice(-4)}`, store `legacySlugs`) before index creation; verify full test gate + `verifyBackupRestore` against staging MongoDB Atlas during Stage B. |
| **R-08** | **Multi-Pod Rate-Limit & Search Drift**: Process-local Maps diverging under `WEB_CONCURRENCY > 1` | **Medium** | Medium | Move primary search/facets to MongoDB `$facet` + indexes; back rate limiting, cache invalidation, and Socket.IO with Redis when scaling pods > 1. |

---

## 3. Phase-by-Phase Implementation Roadmap (Phases 2–12)

*(Phase 0 Discovery & Baseline Repair: **Complete** · Phase 1 Target Architecture & Migration Design: **Revised — Awaiting Approval**)*

| Phase | Scope & Deliverables | Key Dependencies & Exit Gate |
|---|---|---|
| **Phase 2: Identity, Dual-Role Auth & Instructor Onboarding** | Enforce `LEARNER`-only public signup (`POST /api/auth/register`); implement `InstructorApplicationModel` + `/api/instructors/apply` + `ADMIN` approval granting `['LEARNER','INSTRUCTOR']`; remove `INSTRUCTOR <-> STUDENT` lockout; add dedicated `requireAdmin` guard (`accountStatus`, `tokenVersion`, `PLATFORM_SUPERADMIN`). | Auth, `requireAdmin`, `InstructorApplication`, and dual-role HTTP/security tests pass. |
| **Phase 3: Marketplace Course Lifecycle & Moderation** | Add `CategoryModel` and `priceMinor`/`currency`/`currencyMinorUnit` course fields; default mandatory `ADMIN` moderation (`MARKETPLACE_REQUIRE_COURSE_REVIEW=true`, `PENDING_REVIEW -> PUBLISHED \| REJECTED`); block instructor self-enrollment/paid checkout; remove `INSTITUTION_RESTRICTED`. | Course moderation state machine, category taxonomy, and backward-compatible catalog tests pass. |
| **Phase 4: Public Discovery, Search & Unified Learner Experience** | Upgrade `GET /api/courses` & `GET /api/search/courses` to MongoDB indexed pagination & `$facet`; refactor `LandingPage`, `Header`, `CourseCatalog`, `CourseDetailPage`, `LearnerDashboard`, `MyCoursesPage` into pure marketplace UX without tenant resolution. | Client Vitest + Playwright catalog/discovery flows pass across `320px`–`1920px`. |
| **Phase 5: Instructor Studio & Course Operations** | Upgrade `TeacherCourseStudio` into 5-step studio; scope learner roster, live class scheduling (`POST /api/live-sessions`), and announcements strictly to `course.instructorId === req.user.id`; add studio preview without certificate/order generation. | Instructor studio Vitest + IDOR isolation tests pass. |
| **Phase 6: Assessments, Storage Security & Marketplace Certificates** | Remove `INSTITUTION_ADMIN`/`tenantId` from `assessmentRoutes` & `certificateRoutes`; implement 6-class storage ACLs (`storageRoutes`/`storageService`, closing guest `VERIFICATION_DOC` gap); prevent instructor self-certification; fix Test 60 audit mock cleanly. | Assessment, certificate snapshot/PDF, and 6-class storage ACL tests pass. |
| **Phase 7: Commerce, Balanced Journal & Payout Operations** | Implement `Order`, `OrderItem`, `Transaction`, `JournalTransaction`, `LedgerEntry`, `Refund`, `InstructorBalance`, `Payout`, `InstructorPayoutProfile` (`encKeyVersion` AES-256-GCM keyring); build `approve` vs `settle` payout endpoints & UI; add Stripe webhook idempotency & balance reconciliation job. *(Mark unintegrated PSPs/Connect as unimplemented adapters.)* | Double-entry balance (`SUM(DEBITS)===SUM(CREDITS)`), refund, dispute, reconciliation, and payout tests pass. |
| **Phase 8: Live Classrooms & AI Tutor Decoupling** | Remove tenant feature flags from `liveRoutes`, `interoperabilityRoutes`, `aiRoutes`; migrate `AiTokenUsage` to `userId + monthKey`; align `socketService` rooms (`user:*`, `role:ADMIN`, `classroom:*`). | LiveKit, Socket.IO, and user-scoped AI quota tests pass. |
| **Phase 9: Unified Marketplace Admin Console** | Upgrade `AdminDashboard` & `/api/admin/*` (`requireAdmin`): Course Moderation, Instructor Applications, User/Role review (`migratedFromRole`), Balanced Journal/Orders/Refunds/Payout Approve-Settle UI, Support Tickets, Audit Logs. | Strict `requireAdmin` RBAC & AdminDashboard test suite pass. |
| **Phase 10: Global UI/UX Unification & Messaging Cleanup** | Remove all Ministry/institutional branding, `InstitutionRegisterPage`, `InstitutionAdminDashboard`, `PrincipalConsolePage` links, `CommandPalette`/`Sidebar`/`Footer` tenant artifacts, and `i18n` references across all 5 languages. | Full client build & responsive visual check pass with zero tenant UX leakage. |
| **Phase 11: Expand-and-Contract Data Migration & Legacy Decommissioning** | Stage B write-freeze -> Atlas backup + `verifyBackupRestore` -> `migrateToMarketplace.ts` (`--dry-run`, `--apply`, `--verify`) with `MigrationException` quarantine -> post-migration reconciliation -> Stage C switchover -> Stage D contraction (retire `Tenant`, `Admission`, `StudentIntervention`, `InstitutionalAnnouncement`). | Zero unresolved critical `MigrationException` blockers; `100%` cert snapshot & ledger reconciliation pass. |
| **Phase 12: End-to-End QA, Security Audit & Release Readiness** | Execute complete suite (`build:all`, `test:security`, `test:api`, `test:drm`, `test:integration`, `test:queue`, `test:client`, `test:e2e`) against live staging MongoDB; author `RELEASE_READINESS.md`. | Zero failing/skipped assertions; zero open Critical/High findings. |

---

## 4. QA & Release Acceptance Criteria

1. **Onboarding & Role Guarantees**: All new signups start strictly as `LEARNER`; `INSTRUCTOR` requires `InstructorApplication` + `ADMIN` approval preserving `LEARNER`; zero `INSTITUTION_ADMIN` accounts hold `ADMIN`; `requireAdmin` enforces all 5 security checks against persisted user state.
2. **Balanced Ledger & Minor-Unit Accuracy**: Every financial mutation creates a balanced `JournalTransaction` (`SUM(DEBITS) === SUM(CREDITS)`) in generic integer minor units + ISO 4217 `currency`, reconciles cleanly to `InstructorBalance`, separates `/approve` from `/settle`, and accurately reflects unimplemented external payout rails without false production claims.
3. **Storage & Media Security**: All 6 asset classes enforce least-privilege access (`VERIFICATION_DOC` & `BANK_VERIFICATION_DOC` strictly private & authenticated; `COURSE_MATERIAL` & `TRANSCODED_HLS` enrollment-gated; historical R2 keys preserved).
4. **Non-Destructive Migration & Rollback Readiness**: Staging dry-run, write-freeze snapshot/restore (`RPO = 0` at cutover / `<= 5 min` continuous, `RTO <= 30 min`), `MigrationException` quarantine review, and post-migration financial reconciliation pass before Stage D contraction.
5. **Full Build & Test Gate Green**: `build:all`, `test:security`, `test:api`, `test:drm`, `test:integration` (live DB), `test:queue` (live DB), `test:client` (Vitest), and `test:e2e` (Playwright) pass cleanly with zero skipped assertions.
