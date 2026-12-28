# EduSphere — Marketplace Transformation Plan, Risk Register & Roadmap

**Phase:** Phase 1 Complete (Target Architecture & Migration Design)  
**Baseline State:** Controlled Phase 0 Repairs Verified (`server` & `client` builds passing; 90/90 Vitest passing; 101/101 non-DB server tests passing; live MongoDB tests blocked/failing without Atlas route).

---

## 1. Technical Risk Assessment & Baseline Blockers

### Observed Phase 0 / Baseline Findings
1. **Verified Passing Post-Repair Baseline**:
   - `server` `tsc` (`exit 0`), `client` `tsc && vite build` (`exit 0`), `client` Vitest (`18/18` files, `90/90` tests).
   - `test:security` (`34/34`), `test:phase-b` (`22/22`), `test:enterprise` (`12/12`), `test:all` (`13/13`), `phase_a_mongodb` (`8/8`), `principal_governance` (`7/7`), `seeder_safety` (`5/5`).
2. **MongoDB Atlas Network Blockers (`querySrv ECONNREFUSED _mongodb._tcp.cluster0.gf7opul.mongodb.net`)**:
   - Sandbox/offline runner cannot reach Atlas SRV DNS, causing `test:integration` (4/4 `[BLOCKED]`), `test:queue` (fatal exit 1), and Playwright `test:e2e` (not run).
3. **`test:api` Test 60 Failure (`PATCH /api/certificates/:id/revoke` -> HTTP 500)**:
   - Observed at `server/tests/api/multi_tenant_http.test.ts:3474`. `certificateRoutes.ts:371-383` invokes `repo.createAuditLog(...)` after revoking, which calls `assertActiveStorage()` and throws `DatabaseUnavailableError` (caught as HTTP `500`) because Test 60 mocked certificate/tenant methods but did not mock `repo.createAuditLog` in offline mode.
4. **`test:drm` Test 3 Crash (`DatabaseUnavailableError` at `mediaRoutes.ts:77`)**:
   - Observed in `server/tests/media/drm_playback_lifecycle.test.ts:168-170`. When MongoDB is offline, `drm_playback_lifecycle.test.ts` sets `connectionState.isConnected = true`, but the background `connectToMongoDB()` SRV failure rejects asynchronously after Test 1 and resets `connectionState.isConnected = false`, crashing `repo.getUserById` in Test 3.
5. **Infrastructure & Architectural Gaps**:
   - **No Commerce Ledger**: `paymentService.ts` has Stripe Checkout + `ProcessedWebhookEvent` only (`Order`, `OrderItem`, `Transaction`, `Refund`, `InstructorBalance`, `LedgerEntry`, `Payout` do not exist yet).
   - **Ethiopia Payout Constraint**: Stripe Connect cannot onboard or settle directly to Ethiopian domestic banks (`ET`) or ETB rails.
   - **Process-Local State**: `server.ts` rate limiter (`Map`), `cacheService.ts` (`Map`), and `searchService.ts` (`Map`) do not share state across multiple API pods (`WEB_CONCURRENCY > 1`).

---

## 2. Risk Register

| ID | Risk Description | Severity | Likelihood | Mitigation Strategy |
|---|---|---|---|---|
| **R-01** | **Privilege Escalation via Migration**: Former `INSTITUTION_ADMIN` or `PRINCIPAL` gains `ADMIN` access on marketplace cutover | **Critical** | Medium | Explicit migration rule: demote all `INSTITUTION_ADMIN` to `LEARNER` (+ `INSTRUCTOR` only if course owner), increment `tokenVersion`, never set `globalRole = 'PLATFORM_SUPERADMIN'`, verify in unit & migration tests. |
| **R-02** | **Stripe Connect Payout Failure in Ethiopia (`ET`)**: Attempting automated `stripe.transfers.create` for unsupported countries | **Critical** | High | Decouple buyer collection (`Stripe Checkout`) from instructor payout routing; gate `STRIPE_CONNECT` by supported country allowlist; build Admin-verified `BANK_TRANSFER` settlement + encrypted bank vault (`InstructorPayoutProfile`) as first-class path. |
| **R-03** | **Historical Certificate Verification Breakage**: Retiring `TenantModel` strips logos, seals, or signatories from past alumni certificates | **High** | High | Mandatory pre-cutover backfill of all `Certificate.brandingSnapshot` fields from `Tenant` + `--verify` gate; `certificateRoutes.ts` reads strictly from `brandingSnapshot` post-Phase 11. |
| **R-04** | **Duplicate / Negative Financial Balances on Webhooks & Refunds**: Concurrent Stripe webhooks, partial refunds, or race conditions on payouts | **High** | Medium | Integer minor-unit (`cents`) math only, `ProcessedWebhookEvent` atomic gate, MongoDB transactions on replica set, unique `LedgerEntry.idempotencyKey`, 14-day clearance hold, atomic conditional balance debit (`availableCents >= amountCents`). |
| **R-05** | **Course Slug Collision Across Legacy Tenants**: Creating unique `{ slug: 1 }` index fails (`E11000`) when two legacy institutions used identical slugs | **Medium** | Medium | Pre-index deduplication step in `migrateToMarketplace.ts` appends short `id` suffix (`-${course.id.slice(-4)}`) before creating global unique index. |
| **R-06** | **Live MongoDB Tests Untested in Offline CI/Sandbox**: `test:integration`, `test:queue`, `test:api` T60, and `test:drm` rely on Atlas connectivity or deterministic offline harness | **Medium** | High | Run full suite against staging MongoDB Atlas / local replica-set Docker container in QA/CI; keep offline test harnesses clean (`repo.createAuditLog` & awaited DB disconnect before mock setup) without weakening fail-closed runtime code. |
| **R-07** | **In-Memory Search & Rate Limiter Divergence at Scale**: Multi-pod deploy misses cache invalidations, search updates, or rate limits | **Medium** | Medium | Migrate primary catalog search/facets to indexed MongoDB queries + `$facet`; wire optional Redis (`REDIS_URL`) adapters for rate limiting, cache invalidation, and Socket.IO when running `> 1` API instance. |
| **R-08** | **Private Institutional Files Exposed on ACL Refactor**: Dropping `tenantId` checks leaks `COURSE_MATERIAL` or `VERIFICATION_DOC` | **High** | Low | Replace `isSameTenant` with explicit `ownerId`, active course `Enrollment`, or `ADMIN` checks; preserve existing R2 object keys verbatim in `FileAsset.key`. |

---

## 3. Phase-by-Phase Implementation Roadmap (Phases 2–12)

*(Phase 0 Discovery & Baseline Repair: **Completed** · Phase 1 Target Architecture & Migration Design: **Completed upon Review**)*

| Phase | Scope & Deliverables | Key Dependencies & Exit Gate |
|---|---|---|
| **Phase 2: Identity, Dual-Role Auth & Instructor Onboarding** | Refactor `UserRole` (`ADMIN \| INSTRUCTOR \| LEARNER`) with compatibility aliases; remove `INSTRUCTOR <-> STUDENT` lockout in `authRoutes.ts`; add `InstructorApplicationModel` & `/api/instructors/apply` + Admin review; remove `institutionName` signup input. | Auth & dual-role Vitest + HTTP security tests pass; `INSTITUTION_ADMIN` auto-demotion rule tested. |
| **Phase 3: Marketplace Course Lifecycle & Moderation** | Add `CategoryModel` & marketplace course fields (`priceCents`, `currency`, `subtitle`, `language`, `requirements`, `targetAudience`); replace `UNDER_PRINCIPAL_REVIEW` with `PENDING_REVIEW` -> `PUBLISHED`/`REJECTED` moderation; decouple `INSTITUTION_RESTRICTED` visibility. | Course CRUD, moderation transitions, and backward-compatible catalog tests pass. |
| **Phase 4: Public Discovery, Search & Unified Learner Experience** | Upgrade `GET /api/courses` & `GET /api/search/courses` to MongoDB indexed pagination & `$facet`; refactor `LandingPage`, `Header`, `CourseCatalog`, `CourseDetailPage`, `LearnerDashboard`, `MyCoursesPage` into pure Udemy/Coursera marketplace UX; retire `activeTenant` resolution calls on public pages. | Client Vitest + Playwright catalog/discovery flows pass across viewports. |
| **Phase 5: Instructor Studio & Course Operations** | Upgrade `TeacherCourseStudio` into 5-step marketplace studio; scope student roster, live session scheduling (`POST /api/live-sessions`), and announcements strictly to `course.instructorId === req.user.id`; add instructor analytics endpoint. | Instructor studio Vitest + API IDOR isolation tests pass. |
| **Phase 6: Assessments & Marketplace Certificates** | Remove `INSTITUTION_ADMIN`/`tenantId` dependencies from `assessmentRoutes.ts` & `certificateRoutes.ts`; support marketplace instructor/EduSphere PDF branding while keeping historical `brandingSnapshot` intact; fix Test 60 audit-log mock issue cleanly. | Exam workflow, importer, PDF rendering & verify tests pass. |
| **Phase 7: Marketplace Commerce, Ledger & Payouts** | Implement `Order`, `OrderItem`, `Transaction`, `Refund`, `InstructorBalance`, `LedgerEntry`, `Payout`, `InstructorPayoutProfile`; upgrade `paymentService.ts` & `paymentRoutes.ts` webhooks (`refunded`, `dispute.*`, `expired`); build Learner Orders/Refunds UI, Instructor Earnings/Payouts UI (including Ethiopia `BANK_TRANSFER` + encrypted vault), and Admin Financial Reconciliation UI. | Full money-math, webhook idempotency, refund, dispute, and payout unit/HTTP tests pass. |
| **Phase 8: Live Classrooms & AI Tutor Decoupling** | Remove tenant feature-flag gating from `liveRoutes.ts`, `interoperabilityRoutes.ts`, `aiRoutes.ts`; migrate `AiTokenUsage` from `tenantId` to `userId + monthKey`; align `socketService.ts` rooms (`user:*`, `role:ADMIN`, `classroom:*`). | Live classroom Socket.IO, LiveKit token, and AI quota tests pass. |
| **Phase 9: Unified Marketplace Admin Console** | Upgrade `AdminDashboard` & `/api/admin/*` for complete marketplace governance: Moderation Queue, Instructor Applications, Users/Roles (plus `migratedFromRole` review), Orders/Refunds/Payouts, Support Tickets, Audit Logs, Telemetry. | Admin API RBAC (`PLATFORM_SUPERADMIN` enforcement) & AdminDashboard tests pass. |
| **Phase 10: Global UI/UX Unification & Messaging Cleanup** | Remove all Ministry/K-12/institutional branding, `InstitutionRegisterPage`, `InstitutionAdminDashboard`, `PrincipalConsolePage` links from navigation, `CommandPalette`, `Sidebar`, `Footer`, and `i18n` dictionaries across EN/AM/OM/AR/FR. | Complete client build, responsive check (`320px`–`1920px`), and zero legacy tenant UI regressions. |
| **Phase 11: Data Migration Execution & Legacy Decommissioning** | Run idempotent `migrateToMarketplace.ts` (`--dry-run` -> backup -> `--apply` -> `--verify`); verify 100% certificate snapshots & slug uniqueness; remove deprecated institutional files (`tenant.ts`, `tenantRoutes.ts`, `principalRoutes.ts`, institutional pages/models/tests). | Verified migration audit report + clean staging/MongoDB integration run. |
| **Phase 12: End-to-End QA, Security Audit & Release Readiness** | Execute full release gate (`build:all`, `test:security`, `test:api`, `test:drm`, `test:integration`, `test:queue`, `test:client`, `test:e2e`) against live staging MongoDB; author `RELEASE_READINESS.md`. | Zero failing tests, zero open Critical/High security findings. |

---

## 4. QA & Release Acceptance Criteria

1. **Zero Institutional Leaks in Marketplace Runtime**:
   - No `tenantMiddleware`, `resolveTenantPortal`, `INSTITUTION_RESTRICTED`, or `UNDER_PRINCIPAL_REVIEW` blocks public browsing, enrollment, AI tutor, live classrooms, or PDF certificates.
   - Public chrome (`Header`, `Footer`, `LandingPage`, `AuthPage`, `i18n`) reflects unified EduSphere marketplace positioning.
2. **Role & Privilege Guarantees**:
   - Single user can seamlessly operate as both `LEARNER` and `INSTRUCTOR`.
   - Zero `INSTITUTION_ADMIN` accounts hold `ADMIN` or `PLATFORM_SUPERADMIN` post-migration without explicit manual admin intervention.
   - All RBAC, IDOR, CSRF, NoSQLi, XSS, and DRM checks pass (`100%`).
3. **Commerce & Ethiopia Payout Readiness**:
   - Integer minor-unit math verified (`platformFeeCents + instructorNetCents === unitAmountCents` with zero rounding discrepancy).
   - Duplicate webhooks, concurrent checkout completions, refunds, disputes, and payout double-spend attempts fail closed or deduplicate idempotently.
   - Both `STRIPE_CONNECT` (supported countries) and Admin-verified `BANK_TRANSFER` (Ethiopia & non-Connect countries) function end-to-end with encrypted payout profiles and immutable `LedgerEntry` records.
4. **Historical Data Integrity**:
   - 100% of previously issued certificates verify (`/verify/:code`) and generate PDFs (`/:code/pdf`) with preserved `brandingSnapshot`.
   - 100% of existing active enrollments, lesson progress, submissions, and media `FileAsset` / `DrmKey` records remain accessible.
5. **Full Build & Test Gate Green**:
   - `build:all`, `test:security`, `test:api`, `test:drm`, `test:integration` (live DB), `test:queue` (live DB), `test:client` (Vitest), and `test:e2e` (Playwright) pass cleanly with zero skipped assertions.
