# EduSphere — Target Marketplace API Reference & Endpoint Migration Matrix

**Phase:** Phase 1 — Target API Design (Revised — Awaiting Phase 2 Approval)  
**Auth Transport:** `Authorization: Bearer <JWT>` or HttpOnly Cookie `edusphere_session` + `X-CSRF-Token` (for cookie-authenticated mutations from `csrfTrustedOrigins`)  
**Validation Contract:** All routes enforce `.strict()` Zod body, query, and parameter validation via `validateBody`, `validateQuery`, and `validateParams`, returning structured JSON (`400`, `401`, `403`, `404`, `409`, `429`, `500`, `503`).

---

## 1. Role & Authoritative Guard Summary

| Middleware Guard | Verified Persisted Claims | Intended Scope |
|---|---|---|
| `requireAuth` | Valid JWT/Cookie + `user.accountStatus === 'ACTIVE'` + `user.tokenVersion === decoded.tokenVersion` | Any authenticated active user (`LEARNER`, `INSTRUCTOR`, or `ADMIN`). |
| `requireRole('INSTRUCTOR')` | `requireAuth` + `user.authorizedRoles.includes('INSTRUCTOR')` + `activeRole === 'INSTRUCTOR'` (or `ADMIN` via `requireAdmin`) | Instructor Studio authoring, course-scoped roster, live session hosting, own balance & payout requests. |
| `requireAdmin` *(Dedicated Platform Admin Guard)* | `requireAuth` + `accountStatus === 'ACTIVE'` + `tokenVersion` match + `user.globalRole === 'PLATFORM_SUPERADMIN'` + `user.authorizedRoles.includes('ADMIN')` + `activeRole === 'ADMIN'` | Marketplace moderation, instructor application approvals, user status/role admin, refund execution, separate payout approval/settlement, migration exception resolution, audit logs. |

---

## 2. API Endpoint Migration Matrix (Existing -> Target)

### A. Health, Identity, Onboarding & Role Switching (`/api/auth`, `/api/instructors`, `/healthz`)

| Endpoint | Target Status | Auth / Guard | Migration Notes & Target Behavior |
|---|---|---|---|
| `GET /healthz`, `GET /api/health/live`, `GET /api/health/ready` | **RETAIN** | Public | Liveness (`200`) and fail-closed readiness (`200` / `503` on MongoDB drop). |
| `GET /api/health`, `/database`, `/queue`, `/storage`, `/integrations` | **UPDATE** | `requireAdmin` | Remove `multiTenancy` context; add Stripe reconciliation & journal health telemetry. |
| `POST /api/auth/register` | **UPGRADE (Phase 2)** | Public (`30 req / 15m`) | **Strictly creates `LEARNER` accounts only** (`activeRole: 'LEARNER'`, `authorizedRoles: ['LEARNER']`). Rejects `INSTRUCTOR`, `ADMIN`, `INSTITUTION_ADMIN`, `GUARDIAN`, and removes `institutionName`. |
| `POST /api/auth/login`, `/logout`, `/csrf`, `/forgot-password`, `/reset-password`, `/verify-email` | **RETAIN / UPDATE** | Public (`30 req / 15m`) | Rejects `accountStatus !== 'ACTIVE'`; preserves CSRF, password complexity, and single-use reset tokens. |
| `GET /api/auth/session`, `/me`, `PATCH /profile`, `POST /change-password` | **RETAIN** | `optionalAuth` / `requireAuth` | Returns `activeRole`, `authorizedRoles`, `accountStatus`, `instructorProfile`. |
| `POST /api/auth/switch-role` | **UPGRADE (Phase 2)** | `requireAuth` | Allows seamless `LEARNER <-> INSTRUCTOR` switching when `'INSTRUCTOR' \in user.authorizedRoles`; strictly blocks assuming `ADMIN` without persisted `PLATFORM_SUPERADMIN` + `'ADMIN'`. |
| `POST /api/instructors/apply` | **NEW (Phase 2)** | `requireAuth` (`LEARNER`) | Submits `InstructorApplication` (headline, bio, expertise, portfolio, private `INSTRUCTOR_VERIFICATION_DOC` asset IDs). |
| `GET /api/instructors/me/application` | **NEW (Phase 2)** | `requireAuth` | Returns user's current application status (`PENDING \| APPROVED \| REJECTED`) and reviewer remarks. |

### B. Retired Institutional Endpoints (`/api/tenants`, `/api/principal`, `/api/admin/admissions`)

| Existing Endpoint | Target Status | Migration / Deprecation Plan |
|---|---|---|
| `GET /api/tenants/resolve`, `GET /api/tenants`, `GET /api/tenants/:id` | **RETIRE (Phase 11)** | Return `410 Gone` after Phase 11 frontend cleanup (`AppContext` drops `/resolve`). |
| `POST /api/tenants/register`, `PATCH /api/tenants/:id/status`, `PATCH /api/tenants/:id/customization` | **RETIRE (Phase 11)** | Replaced by `POST /api/instructors/apply` + `requireAdmin` application review. |
| `GET /api/principal/*`, `PATCH /api/principal/curriculum/:courseId/approval`, `POST /api/principal/*` | **RETIRE (Phase 11)** | Curriculum moderation moves to `/api/admin/courses/:id/moderate`. |
| `GET /api/admin/admissions`, `PATCH /api/admin/admissions/:id/status` | **RETIRE (Phase 11)** | Replaced by direct free/paid course enrollment. |

### C. Catalog, Courses, Categories & Discovery (`/api/courses`, `/api/categories`, `/api/search`)

| Endpoint | Target Status | Auth / Guard | Behavior |
|---|---|---|---|
| `GET /api/categories` | **NEW (Phase 3/4)** | Public | Returns active marketplace categories, slugs, and published course counts. |
| `GET /api/courses` | **UPGRADE** | Public | Open `PUBLIC` catalog discovery (`isPublished: true`, `quarantined: false`); pagination, sort, category, level, price range (`priceMinor`) filters. |
| `GET /api/search/courses` | **UPGRADE** | Public | MongoDB indexed text + `$facet` query (categories, levels, price tiers, rating) replacing process-local `Map` dependency at scale. |
| `GET /api/courses/my-courses` | **RETAIN** | `requireAuth` | Returns learner's enrollments hydrated with `Course`, `Order` summary, and `Certificate`. |
| `GET /api/courses/my-authored` | **UPDATE** | `requireRole('INSTRUCTOR')` / `requireAdmin` | Lists courses where `course.instructorId === req.user.id` (or all for `ADMIN`). |
| `GET /api/courses/:id` | **UPDATE** | `optionalAuth` | Supports `id`, `slug`, or `legacySlugs`; excludes `INSTITUTION_RESTRICTED` logic; locks non-preview lessons unless enrolled (`ENROLLED \| ACTIVE \| COMPLETED`), owning instructor, or `ADMIN`. |
| `GET /api/courses/:id/learn` | **UPDATE** | `requireAuth` | Requires active non-refunded `Enrollment`, course `instructorId === user.id` (Studio preview), or `ADMIN`. |
| `POST /api/courses`, `PUT /api/courses/:id`, `DELETE /api/courses/:id` | **UPDATE** | `requireRole('INSTRUCTOR')` / `requireAdmin` | Stores `priceMinor`, `currency`, `currencyMinorUnit`, `categorySlug`, `language`, `subtitle`; defaults newly created/edited published flow to `POST /:id/submit-review` -> `PENDING_REVIEW` (mandatory `ADMIN` moderation by default). |
| `POST /api/courses/:id/submit-review` | **NEW (Phase 3)** | `requireRole('INSTRUCTOR')` | Submits `DRAFT` or `REJECTED` course into `PENDING_REVIEW` queue for `ADMIN` approval. |
| `POST /api/courses/:id/enroll` | **UPDATE** | `requireAuth` | Free courses (`priceMinor === 0`) only (`402` if paid); blocks instructor self-enrollment on own authored course cleanly (use Studio preview); handles idempotent reactivation for `CANCELLED`. |
| `PATCH /api/courses/:id/progress` | **RETAIN** | `requireAuth` | Atomic MongoDB aggregation pipeline updating `completedLessonIds` & `progressPercentage` with mandatory chapter quiz lock checks (blocked if `instructorId === req.user.id`). |
| `GET/POST /api/courses/:id/reviews`, `GET/POST /api/courses/:id/announcements` | **RETAIN** | Public read / `requireAuth` | Enrolled non-refunded learners review (author excluded); course `instructorId` or `ADMIN` posts announcements. |

### D. Instructor Studio Analytics, Earnings & Payout Requests (`/api/instructors/*`)

| Endpoint | Target Status | Auth / Guard | Behavior |
|---|---|---|---|
| `GET /api/instructors/me/analytics` | **NEW (Phase 5)** | `requireRole('INSTRUCTOR')` | Course enrollment counts, completion rates, ratings, and strictly course-owned learner roster (never global emails/records). |
| `GET /api/instructors/me/earnings` | **NEW (Phase 7)** | `requireRole('INSTRUCTOR')` | Returns per-currency `InstructorBalance` (`pendingClearanceMinor`, `availableMinor`, `reservedDisputeMinor`, `payoutInFlightMinor`, `deficitMinor`) + paginated `LedgerEntry` rows. |
| `GET/PUT /api/instructors/me/payout-profile` | **NEW (Phase 7)** | `requireRole('INSTRUCTOR')` | Updates `countryCode`, `payoutMethod`, and `encKeyVersion`-protected AES-256-GCM encrypted destination; returns masked preview only (`****1234`), never plaintext bank details. |
| `POST /api/instructors/me/payouts` | **NEW (Phase 7)** | `requireRole('INSTRUCTOR')` | Validates `kycStatus === 'VERIFIED'`, `availableMinor >= amountMinor >= minThresholdMinor`, `deficitMinor === 0`; creates `Payout` (`status: 'REQUESTED'`). |
| `GET /api/instructors/me/payouts` | **NEW (Phase 7)** | `requireRole('INSTRUCTOR')` | Lists instructor's payout requests, statuses, and settlement references. |

### E. Commerce, Orders, Refunds & Webhooks (`/api/payments/*`, `/api/orders/*`, `/api/refunds/*`)

| Endpoint | Target Status | Auth / Guard | Behavior |
|---|---|---|---|
| `POST /api/payments/create-checkout-session` | **UPGRADE (Phase 7)** | `requireAuth` | Rejects `course.instructorId === req.user.id` (`403` self-dealing block); validates `isPublished && priceMinor > 0`; creates `Order` + `OrderItem` (`PENDING`) using server `priceMinor`/`currency` & `platformFeePctBps`; initiates gateway session. |
| `POST /api/payments/webhook` | **UPGRADE (Phase 7)** | Gateway Raw HMAC | Verifies `stripe-signature` on `req.rawBody`; gates with `ProcessedWebhookEvent`; posts balanced `JournalTransaction` + `LedgerEntry` rows + updates `Order`/`Transaction`/`InstructorBalance`/`Enrollment` inside MongoDB transaction. |
| `GET /api/orders/my-orders`, `GET /api/orders/:id` | **NEW (Phase 7)** | `requireAuth` (`owner \| ADMIN`) | Lists learner orders, item price snapshots, transactions, and refund eligibility. |
| `POST /api/refunds`, `GET /api/refunds/my-requests` | **NEW (Phase 7)** | `requireAuth` (`owner`) | Requests refund on eligible paid `OrderItem` (`REQUESTED`), notifying `ADMIN` & instructor. |

### F. Assessments, Certificates, Live Classrooms, AI, Storage & Support

| Domain | Endpoints | Target Changes |
|---|---|---|
| **Assessments** | `/api/assessments/*` (all existing 18 endpoints: `.xlsx`/`.csv` import, CRUD, timed attempt start/save/submit, manual essay grading, proctoring) | Remove `INSTITUTION_ADMIN` & `tenantId` checks; scope authoring/grading strictly to `course.instructorId === req.user.id` or `requireAdmin`; exclude course author from earning assessment certificates on own course. |
| **Certificates** | `GET /api/certificates`, `GET /api/certificates/:code/pdf`, `GET /api/certificates/verify/:code`, `PATCH /api/certificates/:id/revoke` | Remove `Tenant.settings.enabledFeatures` gate; render historical `brandingSnapshot` (falling back safely on quarantined missing assets); restrict `/revoke` to `requireAdmin`. |
| **Live Sessions** | `GET /api/live-sessions`, `/:id`, `POST /api/live-sessions`, `POST /:id/token`, `POST /:id/join`, `POST /:id/recording` | Remove `INSTITUTION_ADMIN` & `tenant.settings.enabledFeatures`; gate creation/hosting to `course.instructorId === req.user.id` or `requireAdmin`. |
| **AI Tutor & Quiz** | `GET /api/ai/status`, `POST /api/ai/tutor`, `POST /api/ai/generate-quiz` | Replace `tenantId` quota lookup with per-user `AiTokenUsage(userId, monthKey)` and role-based monthly platform limits. |
| **Storage & Media** | `/api/storage/*`, `/api/media/*`, `/api/transcode/*` | Enforce `requireAuth` on ALL uploads (close `VERIFICATION_DOC` guest gap); separate 6 asset classes (`COURSE_THUMBNAIL`, `VIDEO_SOURCE`, `TRANSCODED_HLS`, `COURSE_MATERIAL`, `INSTRUCTOR_VERIFICATION_DOC`, `BANK_VERIFICATION_DOC`); keep legacy R2 keys working. |
| **Interop & Google** | `/api/interoperability/*` (LTI 1.3 + SCORM), `/api/integrations/google/*` | Remove `tenantId` SCORM flag check; keep OAuth2 token vault isolated per `userId`. |
| **Support & Notifications** | `POST /api/support/ticket`, `GET /api/support/tickets`, `PATCH /api/support/tickets/:id`, `/api/notifications/*` | Update ticket categories for billing/refund/onboarding support; restrict ticket admin & global notifications to `requireAdmin`. |

### G. Marketplace Admin Operations (`/api/admin/*` — Strictly `requireAdmin`)

| Endpoint | Target Status | Behavior |
|---|---|---|
| `GET /api/admin/metrics` | **UPGRADE** | Marketplace GMV by currency, commission revenue, pending moderation, pending payouts, active learners, instructors. |
| `GET /api/admin/users`, `PATCH /api/admin/users/:id/status`, `PATCH /api/admin/users/:id/roles` | **UPGRADE** | Search/filter users, view `migratedFromRole`/`needsAdminReview`, suspend/activate `accountStatus` (increments `tokenVersion`), grant/revoke `INSTRUCTOR`. *(Cannot promote arbitrary users to `ADMIN` over public web API without superadmin CLI/break-glass policy.)* |
| `GET /api/admin/instructor-applications`, `PATCH /api/admin/instructor-applications/:id` | **NEW (Phase 2/9)** | Review, approve (`authorizedRoles.push('INSTRUCTOR')`), or reject learner applications. |
| `GET /api/admin/courses`, `PATCH /api/admin/courses/:id/moderate` | **NEW (Phase 3/9)** | Moderate `PENDING_REVIEW` queue (`PUBLISHED \| REJECTED \| SUSPENDED`), record remarks & `AuditLog`. |
| `GET /api/admin/enrollments`, `POST /api/admin/enrollments`, `PATCH /api/admin/enrollments/:id/status` | **UPDATE** | Global enrollment oversight and support overrides. |
| `GET /api/admin/orders`, `GET /api/admin/transactions`, `GET /api/admin/journal`, `GET /api/admin/reconciliation` | **NEW (Phase 7/9)** | Full financial ledger inspection & `LedgerEntry <-> InstructorBalance` reconciliation check. |
| `GET /api/admin/refunds`, `PATCH /api/admin/refunds/:id/approve`, `POST /api/admin/refunds/:id/execute`, `PATCH /api/admin/refunds/:id/reject` | **NEW (Phase 7/9)** | Separate refund decision from Stripe execution + balanced `REFUND` journal posting + enrollment revocation. |
| `GET /api/admin/payouts`, `PATCH /api/admin/payouts/:id/approve`, `PATCH /api/admin/payouts/:id/reject`, `POST /api/admin/payouts/:id/settle`, `POST /api/admin/payouts/:id/fail` | **NEW (Phase 7/9)** | **Strict two-step maker-checker workflow**: `/approve` moves `REQUESTED -> APPROVED` and posts `PAYOUT_APPROVAL` (`AVAILABLE -> IN_FLIGHT`); `/settle` records `providerTransferId` or external `settlementReference` (`APPROVED -> PAID`, posts `PAYOUT_SETTLED`); `/fail` executes compensating `PAYOUT_REVERSAL`. |
| `GET /api/admin/migration-exceptions`, `PATCH /api/admin/migration-exceptions/:id/resolve` | **NEW (Phase 11)** | View and resolve quarantined migration exceptions (orphaned courses, missing certs/assets, unverified payments). |
| `GET /api/admin/audit-logs`, `POST /api/admin/reconcile-stripe` | **UPGRADE** | Immutable security/financial audit explorer & manual PSP webhook sync. |
