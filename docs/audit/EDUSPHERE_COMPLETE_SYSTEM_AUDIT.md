# EduSphere — Complete System Audit

**Audit Date:** 2027-01-01
**Product Definition:** Centralized Online Learning Marketplace (`PLATFORM_ADMIN`, `INSTRUCTOR`, `STUDENT`) — **not** multi-tenant
**Method:** Direct inspection of backend, frontend, schemas, routes, services, validation, and config files

> **Environment Note:** Shell command execution (`run_command`) returned `Access is denied..` during this audit session after server restart, so live test execution and `git` CLI inspection could not be re-run in this session. All code findings below come directly from reading actual source files.

---

## 1. Existing System Architecture

- **Pattern:** Modular monolith.
- **Backend:** Node.js, Express, TypeScript, Mongoose 8, Socket.IO, Stripe SDK, PDFKit, QRCode, Zod, Multer, `@google/genai`.
  - Mounted API routers in `server/src/server.ts`: `/api/auth`, `/api/notifications`, `/api/ai`, `/api/integrations/google`, `/api/courses`, `/api/categories`, `/api/assessments`, `/api/live-sessions`, `/api/certificates`, `/api/admin`, `/api/payments`, `/api/orders`, `/api/refunds`, `/api/interoperability`, `/api/storage`, `/api/support`, `/api/media`, `/api/search`, `/api/instructors`.
  - Decommissioned (unmounted → HTTP `404`): `/api/tenants`, `/api/principal`.
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, TanStack Query, React Router, Lucide React, HLS.js, Sonner, i18n (5 languages: `en`, `am`, `om`, `ar`, `fr`).
- **Database:** MongoDB with Mongoose ODM (plus MongoDB-backed persistent FIFO queue and change-stream cache invalidation).
- **Storage & Media:** Cloudflare R2 / managed object storage (`storageRoutes.ts`, `storageService.ts`), AES-128 HLS DRM key broker (`mediaRoutes.ts`), FFmpeg transcode worker (`transcodeWorker.ts`).
- **Real-time & AI:** Socket.IO (`socketService.ts`), LiveKit (`livekitService.ts`), Gemini AI (`aiService.ts`, `aiRoutes.ts`).

---

## 2. Feature Completeness Classification

| Domain | Status | Evidence |
|---|---|---|
| Public Registration & Login (`authRoutes.ts`) | **PARTIAL** | Enforces `LEARNER`-only public signup & blocks privileged roles, bcrypt(12), JWT + `tokenVersion`, CSRF. **Gap:** sets `security.isEmailVerified: true` on signup (`authRoutes.ts:169`). |
| Instructor Application & Approval (`instructorRoutes.ts`, `adminRoutes.ts`) | **COMPLETE** | Learner applies via `POST /api/instructors/apply`; `PLATFORM_ADMIN` approves/rejects with audit log and mandatory rejection remarks (≥ 5 chars); preserves `LEARNER` role. |
| Course Moderation Lifecycle (`adminRoutes.ts`, `courseRoutes.ts`, `schemas.ts`) | **BROKEN / PARTIAL** | `DRAFT → PENDING_REVIEW` exists (`submit-review`), but `PATCH /api/admin/courses/:id/moderate` **combines approval and publication** into `PUBLISHED`, lacks `UNPUBLISHED` and `ARCHIVED`, and `PUT /api/courses/:id` does **not** trigger re-review on significant edits to approved/published courses. |
| Marketplace Discovery & Search (`courseRoutes.ts`, `searchRoutes.ts`) | **PARTIAL** | Indexed pagination, `$facet` filters, category counts exist. **Gap:** `GET /api/courses` still partitions cache key by `effectiveTenant` (`courseRoutes.ts:32-46`). |
| Commerce, Orders, Webhooks & Ledger (`paymentRoutes.ts`, `orderRoutes.ts`, `refundRoutes.ts`, `paymentService.ts`, `ledgerService.ts`) | **COMPLETE (Stripe only)** | Server-side minor-unit pricing, self-checkout blocked (`403`), Stripe raw-body webhook signature check, idempotency gate, double-entry `JournalTransaction`/`LedgerEntry` balance check, refund window/progress checks, two-step payout approve/settle. **Gap:** Ethiopian PSPs (Chapa/Telebirr/CBE Birr) and Stripe Connect explicitly unimplemented (`501`). |
| Assessments & Exams (`assessmentRoutes.ts`) | **PARTIAL** | Timed attempts, anti-cheating telemetry, Excel/CSV import, manual grading, self-certification blocked. **Gap:** Coding questions, rubric UI, and file submission assessments not fully implemented. |
| Certificates (`certificateRoutes.ts`, `certificatePdfService.ts`) | **PARTIAL (Conflict)** | Backend keeps `GET /api/certificates/verify/:code`, `GET /api/certificates/:code/pdf`, and `PATCH /api/certificates/:id/revoke` (`requireAdmin`). **Gap:** Public verification UI page (`CertificateVerifyPage.tsx`, `/verify/:code`) was deleted per an earlier user request — conflicts with Section 7 requirement for public verification pages. Needs explicit user confirmation. |
| Storage & HLS DRM (`storageRoutes.ts`, `mediaRoutes.ts`) | **PARTIAL** | 6-class ACLs, private verification/KYC docs, Bearer JWT or short-lived HMAC playback token enforced. **Gap:** `mediaRoutes.ts:27` still grants `INSTITUTION_ADMIN` access by `tenantId`; draft/unpublished preview blocked for author/admin (`mediaRoutes.ts:19`). |
| Live Classrooms (`liveRoutes.ts`) | **PARTIAL** | Drops `INSTITUTION_ADMIN`, blocks refunded learners, scopes to author/enrollees. **Gap:** Multi-user LiveKit cloud media flow unverified in offline environment. |
| AI Tutor & Quiz Generator (`aiRoutes.ts`) | **COMPLETE (config-gated)** | Server-side `GEMINI_API_KEY`, `userId + monthKey` quota, enrollment/ownership check, fails closed (`503`) without key. |
| Legacy Multi-Tenant Removal | **PARTIAL** | Frontend pages deleted (`InstitutionRegisterPage`, `InstitutionAdminDashboard`, `PrincipalConsolePage`, `MinistryLogo`, `TenantCustomizationPanel`) and `/api/tenants` + `/api/principal` unmounted (`404`). **Gap:** `server.ts`, `courseRoutes.ts`, `mediaRoutes.ts`, and `schemas.ts` retain live tenant middleware, `INSTITUTION_ADMIN` checks, and `INSTITUTION_RESTRICTED` branches. |
| Learning Paths | **MISSING** | Not yet implemented (intentionally deferred until course/approval lifecycle is fully hardened). |

---

## 3. Prioritized Findings Register

### CRITICAL

#### F-01 — Approval and Publication Are Combined (Violates Mandatory Course Approval Policy)
- **Paths:** `server/src/routes/adminRoutes.ts:841-925`, `server/src/validation/schemas.ts:615-624`, `server/src/types/index.ts:22-34`, `client/src/pages/AdminDashboard.tsx:180-192, 475-530`
- **Evidence:** `courseModerationSchema` only allows `PUBLISHED | REJECTED | SUSPENDED`. `PATCH /api/admin/courses/:id/moderate` transitions `PENDING_REVIEW → PUBLISHED` directly in one step without a separate `APPROVED` state or separate publish operation. Lifecycle states `UNPUBLISHED` and `ARCHIVED` are missing from `MARKETPLACE_COURSE_APPROVAL_STATUSES`.
- **Impact:** Violates mandatory business policy requiring approval (`APPROVED`) and publication (`PUBLISHED`) to be separate operations.
- **Remediation:** Add `APPROVED`, `UNPUBLISHED`, and `ARCHIVED` to `MARKETPLACE_COURSE_APPROVAL_STATUSES`, separate `APPROVED` (admin-only review) from `PUBLISHED` (publish endpoint allowed only on `APPROVED` courses), and update `AdminDashboard.tsx` and `TeacherCourseStudio.tsx`.
- **Verification:** State-machine unit/route tests confirming `PENDING_REVIEW → PUBLISHED` is rejected (`409`), `PENDING_REVIEW → APPROVED` keeps `isPublished: false`, and `APPROVED → PUBLISHED` succeeds only after approval.

#### F-02 — Significant Edits to Approved/Published Courses Do Not Trigger Re-Review
- **Path:** `server/src/routes/courseRoutes.ts:487-575` (`PUT /api/courses/:id`)
- **Evidence:** While `PUT /:id` strips forbidden moderation fields (`approvalStatus`, `isPublished`, etc.), modifying `title`, `description`, `modules`, `price`/`priceMinor`/`currency`, `category`, `level`, or `completionCriteria` on an `APPROVED` or `PUBLISHED` course leaves `approvalStatus: 'PUBLISHED'` and `isPublished: true`.
- **Impact:** An instructor could swap out approved content or pricing after platform-admin approval without undergoing moderation again.
- **Remediation:** Detect significant content/pricing changes on `APPROVED` or `PUBLISHED` courses for non-admin authors, automatically transition back to `PENDING_REVIEW` with `isPublished: false`, clear `approvedBy`, log `COURSE_RE_REVIEW_TRIGGERED`, and invalidate catalog/detail caches.
- **Verification:** Integration test confirming instructor editing modules/title/price of a `PUBLISHED` course transitions it to `PENDING_REVIEW` and hides it from public catalog.

### HIGH

#### F-03 — Live Multi-Tenant Middleware & `INSTITUTION_ADMIN` Runtime Privileges Remain Active
- **Paths:** `server/src/server.ts:6, 44-53, 184, 213, 319-322, 363, 390`; `server/src/routes/courseRoutes.ts:32-60, 152-176, 196-216, 290-305, 382-395, 495-505, 595-610, 700-715, 765-775`; `server/src/routes/mediaRoutes.ts:27`
- **Evidence:** `app.use(tenantMiddleware)` still executes on every request; `canManageCourse` and transcode/course/media routes still grant permissions based on `INSTITUTION_ADMIN` + `tenantId`; CORS allows `X-Tenant-Slug`/`x-tenant-slug`/`x-tenant-id`; `/api/health` outputs `multiTenancy`; `GET /api/courses` partitions cache by `effectiveTenant`; `POST /api/courses` queries `repo.getTenantById` to stamp `tenantId` & `institutionName`.
- **Impact:** Violates centralized marketplace architecture; risks cross-instructor authorization leaks if legacy `INSTITUTION_ADMIN` tokens exist; fragments catalog cache.
- **Remediation:** Remove `app.use(tenantMiddleware)`, strip `INSTITUTION_ADMIN` from runtime authorization across `server.ts`, `courseRoutes.ts`, and `mediaRoutes.ts`, remove `X-Tenant-*` CORS headers and `multiTenancy` health block, stop calling `repo.getTenantById` on course creation, and enforce centralized marketplace cache keys.
- **Verification:** Route tests verifying `INSTITUTION_ADMIN` receives `403` on transcode, course mutation, and DRM key endpoints; `GET /api/courses` uses global cache key.

#### F-04 — Public Registration Auto-Marks Email Verified
- **Path:** `server/src/routes/authRoutes.ts:169`
- **Evidence:** `POST /api/auth/register` sets `security: { isEmailVerified: true, twoFactorEnabled: false }` immediately without verifying email ownership.
- **Impact:** Weakens identity assurance for learners and downstream instructor applications; enables unverified spam accounts.
- **Remediation:** Set `isEmailVerified: false` on new signups once transactional email (`RESEND_API_KEY`) is configured in staging/production, dispatch verification token via `emailService`, and enforce email verification before instructor application approval.
- **Verification:** Auth registration test checking `isEmailVerified === false` until token confirmation.

#### F-05 — Live MongoDB Atlas, Queue, Backup/Restore, and Playwright E2E Unverified in This Environment
- **Paths:** `server/tests/integration/mongodb_replica.test.ts`, `server/tests/queue/queue_concurrency.test.ts`, `client` Playwright E2E, `server/src/scripts/migrateToMarketplace.ts`
- **Evidence:** Previous session verified offline/mocked suites (`22/22` backend, `21/21` client Vitest), while live Atlas SRV/replica tests, queue concurrency, Playwright E2E, and `verify:dr` remain unexecuted against live staging.
- **Impact:** Cannot certify production readiness until live staging tests pass.
- **Remediation:** Run `verify:dr`, `migrate:marketplace -- --dry-run / --apply --archive-legacy / --verify`, `test:integration`, `test:queue`, and `test:e2e` against staging Atlas before production cutover.

### MEDIUM

#### F-06 — Certificate Public Verification UI Page Removed vs New Spec Requirement
- **Paths:** `server/src/routes/certificateRoutes.ts:269-325` (live JSON endpoint); deleted `client/src/pages/CertificateVerifyPage.tsx` (removed in commit `c508886` per earlier user request)
- **Evidence:** Backend `GET /api/certificates/verify/:code` remains active, while frontend `/verify/:code` page was deleted earlier.
- **Impact:** Direct conflict between earlier instruction ("remove certificate code page") and Master Prompt Section 7 ("Have public verification pages").
- **Remediation:** Confirm explicitly with project owner whether to restore a dedicated read-only public `/verify/:code` page (no homepage input widget) or keep direct PDF-only download.

#### F-07 — `server/src/services/certificatePdfService.ts` Institutional Fallback Copy
- **Path:** `server/src/services/certificatePdfService.ts:75-100`
- **Evidence:** Defaults issuer label to `'Accredited Institution'` and `'Academic Registrar, ...'`.
- **Impact:** Minor terminology mismatch with centralized marketplace certificates.
- **Remediation:** Default new marketplace certificates to `'EduSphere Marketplace'` / `'Lead Course Instructor'` while retaining historical `brandingSnapshot` values on migrated certificates.

#### F-08 — Process-Local Rate Limiter & Cache Maps Limit Horizontal Scaling
- **Paths:** `server/src/server.ts:60-130`, `server/src/cache/cacheService.ts`, `server/src/search/searchService.ts`
- **Evidence:** Rate-limiting buckets use an in-memory `Map`.
- **Impact:** Multi-replica deployments (`WEB_CONCURRENCY > 1`) would drift on rate limits and cache invalidation.
- **Remediation:** Back rate limiter, cache pub/sub, and Socket.IO adapter with Redis before scaling beyond 1 instance.

#### F-09 — Unauthenticated `GET /api/transcode/hls/:courseId/:lessonId/master.m3u8` Manifest
- **Path:** `server/src/server.ts:451`
- **Evidence:** Master HLS playlist endpoint does not check `requireAuth` (note: decryption key endpoint `/api/media/hls-key/...` **is** strictly authenticated and HMAC-verified).
- **Impact:** Exposes rendition metadata paths for unpublished/paid lessons even though video bytes remain encrypted.
- **Remediation:** Require auth + enrollment/ownership or signed playback token on the manifest endpoint.

### LOW / INFORMATIONAL

#### F-10 — Obsolete Schema/Validation Symbols Retained for Backward Compatibility
- **Paths:** `server/src/validation/schemas.ts:465-500, 650-715` (`admissionStatusSchema`, `tenantRegistrationSchema`, `tenantStatusSchema`, `curriculumApprovalSchema`, `studentInterventionSchema`, `principalAnnouncementSchema`, `tenantCustomizationSchema`, `tenantResolveQuerySchema`)
- **Impact:** Dead validation schemas increase maintenance noise (routes are already unmounted).
- **Remediation:** Remove after Phase 11 contraction migration completes and legacy tests are retired.

#### F-11 — Incomplete Authoring Preview for Unpublished HLS Video
- **Path:** `server/src/routes/mediaRoutes.ts:19`
- **Evidence:** `hasMediaAccess` returns `false` when `!course.isPublished`, blocking instructors/admins from previewing encrypted video before publishing.
- **Remediation:** Allow `course.instructorId === user.id` and `PLATFORM_ADMIN` to preview unpublished courses cleanly.
