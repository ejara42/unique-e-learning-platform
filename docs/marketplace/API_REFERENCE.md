# EduSphere — Target Marketplace API Reference & Endpoint Migration Matrix

**Phase:** Phase 1 — Target API Design  
**Auth Transport:** `Authorization: Bearer <JWT>` or HttpOnly Cookie `edusphere_session` + `X-CSRF-Token` (for cookie-authenticated mutations from `csrfTrustedOrigins`)  
**Validation Contract:** All routes enforce `.strict()` Zod body, query, and parameter validation via `validateBody`, `validateQuery`, and `validateParams`, returning structured JSON (`400`, `401`, `403`, `404`, `409`, `429`, `500`, `503`).

---

## 1. Role & Permission Guard Summary

| Role Claim | `globalRole` Requirement | Intended Capabilities |
|---|---|---|
| `LEARNER` | `STANDARD_USER` | Browse catalog, purchase/enroll, watch HLS/lessons, submit exams, AI tutor, download earned certificates, request refunds, view orders, apply to become `INSTRUCTOR`. |
| `INSTRUCTOR` | `STANDARD_USER` | All `LEARNER` permissions (for other courses) **plus** author/publish/update/delete owned courses, author/grade assessments for owned courses, host live classes, manage payout profile, view own ledger/earnings, request payouts. |
| `ADMIN` | `PLATFORM_SUPERADMIN` | Full marketplace operations: approve/reject/suspend courses & instructor applications, manage users (no self-escalation), handle refunds/disputes, review/approve/settle payouts, revoke certificates, view support tickets & audit logs, telemetry/health. |

*(Legacy aliases `PLATFORM_ADMIN -> ADMIN` and `STUDENT / INDEPENDENT_LEARNER -> LEARNER` remain mapped strictly during the Phases 2–10 compatibility window before Phase 11 cleanup; `INSTITUTION_ADMIN` loses administrative scope immediately upon Phase 2 cutover.)*

---

## 2. API Endpoint Migration Matrix (Existing -> Target)

### A. Health, Identity & Authentication (`/api/auth`, `/healthz`, `/api/health/*`)

| Existing Endpoint | Target Status | Auth / Roles | Migration Notes & Target Behavior |
|---|---|---|---|
| `GET /healthz`, `GET /api/health/live` | **RETAIN** | Public | Process liveness probe (`200`). |
| `GET /api/health/ready` | **RETAIN** | Public | Fail-closed readiness (`200` / `503` on MongoDB drop). |
| `GET /api/health`, `/database`, `/queue`, `/storage`, `/integrations` | **UPDATE** | `ADMIN` | Remove `multiTenancy` active context; add Commerce/Stripe reconciliation health telemetry. |
| `POST /api/auth/login`, `/register`, `/logout`, `/csrf`, `/forgot-password`, `/reset-password`, `/verify-email` | **UPDATE** | Public (`30 req / 15m`) | Remove `institutionName` from `registerSchema`; allow `role: 'LEARNER' \| 'INSTRUCTOR'`; reject `ADMIN`, `INSTITUTION_ADMIN`, `GUARDIAN`. |
| `GET /api/auth/session`, `/me`, `PATCH /profile`, `POST /change-password` | **RETAIN** | Auth (`session` optional) | Return `activeRole`, `authorizedRoles` (`['LEARNER']` or `['LEARNER','INSTRUCTOR']` or `['ADMIN']`), `instructorProfile`. |
| `POST /api/auth/switch-role` | **UPGRADE** | Auth | Remove `INSTRUCTOR <-> STUDENT` lockout; allow any user with `['LEARNER','INSTRUCTOR']` to toggle `activeRole` seamlessly; enforce `PLATFORM_SUPERADMIN` check for `ADMIN`. |

### B. Retired Institutional Endpoints (`/api/tenants`, `/api/principal`, `/api/admin/admissions`)

| Existing Endpoint | Target Status | Migration / Deprecation Plan |
|---|---|---|
| `GET /api/tenants/resolve`, `GET /api/tenants`, `GET /api/tenants/:id` | **RETIRE (Phase 11)** | Return `410 Gone` after Phase 11 frontend cleanup (`AppContext` stops calling `/resolve`). |
| `POST /api/tenants/register`, `PATCH /api/tenants/:id/status`, `PATCH /api/tenants/:id/customization` | **RETIRE (Phase 11)** | Replaced by `POST /api/instructors/apply` and `ADMIN` instructor moderation. |
| `GET /api/principal/*`, `PATCH /api/principal/curriculum/:courseId/approval`, `POST /api/principal/*` | **RETIRE (Phase 11)** | Curriculum moderation moves to `/api/admin/courses/:id/moderate`; instructor supervision & course updates stay in `/api/courses/*`. |
| `GET /api/admin/admissions`, `PATCH /api/admin/admissions/:id/status` | **RETIRE (Phase 11)** | Admissions removed; marketplace uses open free/paid enrollment. |

### C. Catalog, Courses, Categories & Discovery (`/api/courses`, `/api/categories`, `/api/search`)

| Endpoint | Target Status | Auth / Roles | Behavior |
|---|---|---|---|
| `GET /api/categories` | **NEW (Phase 4)** | Public | Returns active marketplace categories with course counts and icon metadata. |
| `GET /api/courses` | **UPGRADE** | Public | Open catalog discovery (remove `tenantId`/`INSTITUTION_RESTRICTED` scoping); add pagination, sort (`popular`, `rating`, `newest`, `price_asc`, `price_desc`), price range, level, category filter. |
| `GET /api/search/courses` | **UPGRADE** | Public | MongoDB-backed indexed search + `$facet` counts (categories, levels, price tiers, rating) replacing process-local `Map` dependency at scale. |
| `GET /api/courses/my-courses` | **RETAIN** | Auth | Returns learner's active/completed/refunded enrollments hydrated with `Course`, `Order` summary, and `Certificate`. |
| `GET /api/courses/my-authored` | **UPDATE** | `INSTRUCTOR`, `ADMIN` | Returns courses authored by `req.user.id` (or all for `ADMIN`), removing `tenantId` filter. |
| `GET /api/courses/:id` | **UPDATE** | Public (`optionalAuth`) | Removes `INSTITUTION_RESTRICTED` block; sanitizes locked lessons unless enrolled / course owner / `ADMIN`. |
| `GET /api/courses/:id/learn` | **UPDATE** | Auth | Strictly requires active non-refunded `Enrollment`, course `instructorId === user.id`, or `ADMIN`. |
| `POST /api/courses`, `PUT /api/courses/:id`, `DELETE /api/courses/:id` | **UPDATE** | `INSTRUCTOR`, `ADMIN` | Adds `priceCents`, `categorySlug`, `language`, `subtitle`, `requirements`; removes `tenantId`/`INSTITUTION_RESTRICTED`; supports `POST /api/courses/:id/submit-review`. |
| `POST /api/courses/:id/enroll` | **UPDATE** | Auth | Free courses (`priceCents === 0`) only (`402` if paid); blocks `course.instructorId === user.id` paid abuse; idempotent reactivation for cancelled enrollments. |
| `PATCH /api/courses/:id/progress` | **RETAIN** | Auth | Atomic MongoDB aggregation pipeline updating `completedLessonIds` & `progressPercentage` with mandatory chapter quiz lock checks. |
| `GET/POST /api/courses/:id/reviews`, `GET/POST /api/courses/:id/announcements` | **RETAIN** | Public read / Auth write | Verified enrolled learners review; course `instructorId` or `ADMIN` posts course announcements. |

### D. Instructor Onboarding, Studio & Revenue (`/api/instructors/*`)

| Endpoint | Target Status | Auth / Roles | Behavior |
|---|---|---|---|
| `POST /api/instructors/apply` | **NEW (Phase 2)** | `LEARNER` | Submits `InstructorApplication` (headline, bio, expertise, sample syllabus/links). |
| `GET /api/instructors/me/application` | **NEW (Phase 2)** | Auth | Checks application status (`PENDING \| APPROVED \| REJECTED`). |
| `GET /api/instructors/me/analytics` | **NEW (Phase 5)** | `INSTRUCTOR` | Course enrollment funnel, completion rates, ratings, student roster (strictly for own courses). |
| `GET /api/instructors/me/earnings` | **NEW (Phase 7)** | `INSTRUCTOR` | Returns `InstructorBalance` (`pendingClearanceCents`, `availableCents`, `reservedDisputeCents`, lifetime totals) + paginated `LedgerEntry` history. |
| `GET/PUT /api/instructors/me/payout-profile` | **NEW (Phase 7)** | `INSTRUCTOR` | Manages `countryCode`, payout method (`STRIPE_CONNECT` vs `BANK_TRANSFER` for unsupported countries like Ethiopia), masked/encrypted bank details, and Stripe Connect onboarding status. |
| `POST /api/instructors/me/payouts` | **NEW (Phase 7)** | `INSTRUCTOR` | Requests withdrawal from `availableCents` (`>= minThresholdCents`), creating `Payout` + atomic `PAYOUT_DEBIT` `LedgerEntry` (`idempotencyKey`). |
| `GET /api/instructors/me/payouts` | **NEW (Phase 7)** | `INSTRUCTOR` | Lists instructor's payout requests and settlement references. |

### E. Commerce, Orders, Refunds & Webhooks (`/api/payments/*`, `/api/orders/*`, `/api/refunds/*`)

| Endpoint | Target Status | Auth / Roles | Behavior |
|---|---|---|---|
| `POST /api/payments/create-checkout-session` | **UPGRADE (Phase 7)** | Auth | Validates `course.isPublished && priceCents > 0 && course.instructorId !== req.user.id`; creates `Order` + `OrderItem` (`PENDING`), computes integer cents `platformFeeCents` / `instructorNetCents`, creates Stripe Checkout Session with `orderId` metadata. |
| `POST /api/payments/webhook` | **UPGRADE (Phase 7)** | Stripe Raw HMAC | Verifies `stripe-signature` on `req.rawBody`; gates with `ProcessedWebhookEvent`; handles `checkout.session.completed`, `checkout.session.expired`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed` inside transactional/idempotent ledger updates. |
| `GET /api/orders/my-orders` | **NEW (Phase 7)** | Auth | Returns learner's paginated `Order` history with `OrderItem` snapshots, receipts, and refund eligibility state. |
| `GET /api/orders/:id` | **NEW (Phase 7)** | Auth (`owner \| ADMIN`) | Detailed receipt with `OrderItems` and `Transactions`. |
| `POST /api/refunds` | **NEW (Phase 7)** | `LEARNER` | Requests refund for an eligible paid `OrderItem` (`REQUESTED`), notifying `ADMIN` & instructor. |
| `GET /api/refunds/my-requests` | **NEW (Phase 7)** | `LEARNER` | Tracks learner refund request lifecycle. |

### F. Assessments, Certificates, Live Classrooms, AI, Media, Storage & Support

| Domain | Endpoints | Target Changes |
|---|---|---|
| **Assessments** | `/api/assessments/*` (all existing 18 endpoints: import `.xlsx`/`.csv`, CRUD, start/save/submit attempt, manual essay grading, proctoring telemetry) | Remove `INSTITUTION_ADMIN` & `tenantId` checks; scope management/grading strictly to owning `course.instructorId === req.user.id` or `ADMIN`. |
| **Certificates** | `GET /api/certificates`, `GET /api/certificates/:code/pdf`, `GET /api/certificates/verify/:code`, `PATCH /api/certificates/:id/revoke` | Remove `Tenant.settings.enabledFeatures` gate; read historical/marketplace `brandingSnapshot` directly; restrict `/revoke` to `ADMIN`. |
| **Live Sessions** | `GET /api/live-sessions`, `/:id`, `POST /:id/token`, `/:id/join`, `/:id/recording`, plus `POST /api/live-sessions` (create/schedule) | Remove `INSTITUTION_ADMIN` & `tenant.settings.enabledFeatures`; add `POST /api/live-sessions` for `INSTRUCTOR` (for own courses). |
| **AI Tutor & Quiz** | `GET /api/ai/status`, `POST /api/ai/tutor`, `POST /api/ai/generate-quiz` | Replace `tenantId` quota checks with per-user `AiTokenUsage(userId, monthKey)` quotas. |
| **Storage & Media** | `/api/storage/*` (`upload`, `files/:assetId`, `presigned-upload`, `confirm-upload`, `download/:assetId`, `DELETE /:assetId`), `/api/media/*` (`playback-token`, `hls-key`, `playback-url`), `/api/transcode/*` | Use `marketplace/...` prefixes for new uploads; enforce owner / enrolled / `ADMIN` ACLs (remove `isSameTenant` & `INSTITUTION_ADMIN` bypass); keep AES-128 DRM + HMAC intact. |
| **Interop & Google** | `/api/interoperability/*` (LTI 1.3 + SCORM), `/api/integrations/google/*` | Preserve functionality; remove `tenantId` SCORM feature-flag check; keep encrypted OAuth2 vault per `userId`. |
| **Support & Notifications** | `POST /api/support/ticket`, `GET /api/support/tickets`, `PATCH /api/support/tickets/:id`, `/api/notifications/*` | Update `SupportTicket.category` for marketplace billing/refund/onboarding support; add `ADMIN` ticket resolution endpoint. |

### G. Marketplace Admin Operations (`/api/admin/*`)

| Endpoint | Target Status | Auth | Behavior |
|---|---|---|---|
| `GET /api/admin/metrics` | **UPGRADE** | `ADMIN` | Marketplace GMV, platform fee revenue, pending payouts, active courses, pending moderation, learners, instructors. |
| `GET /api/admin/users`, `PATCH /api/admin/users/:id/roles`, `PATCH /api/admin/users/:id/status` | **UPGRADE** | `ADMIN` | Filter/search users, inspect `migratedFromRole`/`needsAdminReview`, grant/revoke `INSTRUCTOR`, suspend/unsuspend accounts (audit-logged). |
| `GET /api/admin/instructor-applications`, `PATCH /api/admin/instructor-applications/:id` | **NEW (Phase 2/9)** | `ADMIN` | Approve (`grants INSTRUCTOR role`) or reject instructor applications. |
| `GET /api/admin/courses`, `PATCH /api/admin/courses/:id/moderate` | **NEW (Phase 3/9)** | `ADMIN` | Review `PENDING_REVIEW` queue (`PUBLISHED \| REJECTED \| SUSPENDED`), inspect curriculum, emit notifications. |
| `GET /api/admin/enrollments`, `POST /api/admin/enrollments`, `PATCH /api/admin/enrollments/:id/status` | **UPDATE** | `ADMIN` | Remove organization/tenant scoping; full marketplace enrollment oversight. |
| `GET /api/admin/orders`, `GET /api/admin/transactions`, `GET /api/admin/ledger` | **NEW (Phase 7/9)** | `ADMIN` | Financial audit, filter by order/instructor/status, CSV export. |
| `GET /api/admin/refunds`, `PATCH /api/admin/refunds/:id/process` | **NEW (Phase 7/9)** | `ADMIN` | Approve/reject refund requests, execute Stripe refund, write `LedgerEntry`, cancel enrollment. |
| `GET /api/admin/payouts`, `PATCH /api/admin/payouts/:id/process` | **NEW (Phase 7/9)** | `ADMIN` | Review payout requests (Stripe Connect transfer OR manual Ethiopian/international bank settlement reference recording), fail/reverse safely. |
| `GET /api/admin/audit-logs`, `POST /api/admin/reconcile-stripe` | **UPGRADE** | `ADMIN` | Global immutable audit viewer + manual Stripe reconciliation trigger. |
