# EduSphere — Marketplace Security, Privacy & Threat Model

**Phase:** Phase 1 — Security & Governance Architecture  
**Status:** Design Specification Only (Preserves existing verified AppSec controls)

---

## 1. Final Role & Permission Matrix

| Capability / Resource | Unauthenticated Visitor | `LEARNER` | `INSTRUCTOR` | `ADMIN` |
|---|---|---|---|---|
| Browse public catalog, course details, free preview lessons, verify certificates | Allow | Allow | Allow | Allow |
| Register (`LEARNER` or `INSTRUCTOR`), login, reset password, verify email | Allow | Allow | Allow | Allow |
| Enroll in free courses / Checkout paid courses (non-owned) | Deny (`401`) | Allow | Allow (except own course) | Allow |
| Watch paid/enrolled lessons, HLS DRM key, AI Tutor, take exams, download own certificates | Deny (`401`) | Enrolled only | Enrolled / Own course | Allow |
| Request refund on own paid `OrderItem` | Deny (`401`) | Own order | Own order | Override / Process |
| Toggle active UI mode (`LEARNER` <-> `INSTRUCTOR`) | Deny (`401`) | If `INSTRUCTOR` granted | Allow | Optional (`ADMIN`) |
| Author/edit/delete courses, assessments, grade essays, host live sessions, upload media | Deny (`401`) | Deny (`403`) | Own courses only | Any course |
| View enrolled student roster & grades | Deny (`401`) | Deny (`403`) | Own courses only | Global |
| View own earnings ledger, configure payout profile, request payout | Deny (`401`) | Deny (`403`) | Own balance only | Global |
| Moderate courses, approve instructors, suspend users, process refunds/payouts, revoke certs, view audit logs | Deny (`401`) | Deny (`403`) | Deny (`403`) | Allow (`PLATFORM_SUPERADMIN`) |

---

## 2. Preserved & Hardened AppSec Controls

Every existing security control verified by `server/tests/production_security_suite.test.ts` (34/34) and `multi_tenant_http.test.ts` remains mandatory:

1. **Privilege Escalation Prevention (`auth.ts`, `authRoutes.ts`)**:
   - `ADMIN` requires **both** `activeRole === 'ADMIN'` (or legacy `PLATFORM_ADMIN` during transition) **and** `globalRole === 'PLATFORM_SUPERADMIN'`.
   - Public `/register`, `/switch-role`, and user creation disallow assigning `ADMIN` or `PLATFORM_SUPERADMIN`.
   - **Migration Safeguard**: Existing `INSTITUTION_ADMIN` accounts are explicitly blocked from inheriting `ADMIN` and receive a deterministic demotion (`LEARNER`, plus `INSTRUCTOR` only if owning courses) with `tokenVersion` incremented to revoke old JWTs.
2. **Cookie + CSRF + Origin Binding (`auth.ts`, `config/index.ts`)**:
   - Cookie-authenticated mutations require **both** a trusted `Origin` in `csrfTrustedOrigins` (exact HTTPS origins in production) **and** an HMAC-SHA256 `X-CSRF-Token` tied to the session JWT (`crypto.timingSafeEqual`).
3. **NoSQL Injection & Mass Assignment Defense (`mongoSanitize.ts`, `validation/schemas.ts`)**:
   - Recursive stripping of `$`-prefixed operators and dotted keys on `req.body`, `req.query`, `req.params`.
   - Strict Zod schemas (`.strict()`) on every endpoint reject unknown properties (preventing mass assignment of `globalRole`, `priceCents`, `approvalStatus`, `availableCents`, `status`).
   - Regex metacharacter escaping on dynamic search patterns.
4. **Rate Limiting (`server.ts`)**:
   - Sensitive credential endpoints (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/change-password`): `30 requests / 15 min` keyed by CF/client IP + path + email.
   - General API mutations & auth reads: `180 requests / min`.
   - Multi-instance requirement: backed by Redis when scaling API replicas `> 1`.
5. **HLS AES-128 DRM & Media Access Control (`mediaRoutes.ts`, `cdnSecurityService.ts`)**:
   - Standard user JWTs in URL query strings (`?token=<jwt>`) are **strictly rejected**.
   - Video players must fetch short-lived (`<= 300s`) HMAC-SHA256 playback tokens bound to `{ courseId, lessonId, userId, tokenVersion, exp }`.
   - Key broker validates non-suspended DB user, current `tokenVersion`, and active non-refunded `Enrollment` (or course ownership / `ADMIN`), setting `Cache-Control: no-store` and `Referrer-Policy: no-referrer`.
6. **File Storage Security (`storageService.ts`, `storageRoutes.ts`)**:
   - Blocks dangerous extensions (`.exe`, `.bat`, `.sh`, `.php`, `.js`, `.svg`, `.html`, `.htm`, etc.), resolves MIME types safely, enforces category byte limits (`IMAGE <= 10MB`, `VERIFICATION_DOC <= 25MB`, `COURSE_MATERIAL <= 50MB`, `VIDEO_SOURCE <= 1GB`).
   - Removing tenant ACLs eliminates the old `isSameTenant` lateral access surface; private `COURSE_MATERIAL` assets require ownership (`ownerId`), active course enrollment, or `ADMIN`.
   - Sensitive `InstructorPayoutProfile` bank/tax numbers must be encrypted at rest with **AES-256-GCM** using a dedicated server secret (never serialized in plaintext API responses or logs; display masked last-4 digits only).

---

## 3. Financial Integrity, Anti-Fraud & PII Minimization

### Financial Controls
1. **Server-Side Pricing Authority**: `POST /api/payments/create-checkout-session` derives price exclusively from `CourseModel` in minor units (`priceCents`). Clients never submit amounts, commission rates, or payout splits.
2. **Self-Dealing Prevention**: Instructors cannot check out or purchase their own courses (`course.instructorId === req.user.id` -> `403`).
3. **Webhook Cryptographic Verification & Idempotency**: Raw-body HMAC via `stripe.webhooks.constructEvent` + `ProcessedWebhookEvent` unique `eventId` prevents forged events and double-crediting.
4. **Clearance Hold Window**: Credited instructor earnings sit in `pendingClearanceCents` for the refund clearance window (default 14 days) before moving to `availableCents`, protecting platform cashflow against rapid refund/chargeback fraud.
5. **Immutable Audit Trail & Ledger**: Every balance transition requires a unique `LedgerEntry.idempotencyKey` and an `AuditLog` entry capturing `actorId`, `actorRole`, `action`, `resourceId`, and `ipAddress`.
6. **Maker-Checker Payout Safety**: Payouts validate `amountCents <= availableCents`, deduct atomically via conditional update (`availableCents >= amountCents`), and require verified KYC/payout profile + `ADMIN` approval for `BANK_TRANSFER` settlements.

### Privacy & PII Minimization
- **Public Certificate Verification (`/api/certificates/verify/:code`)**: Must continue omitting internal `learnerId`, learner email, and payment data (`sanitizeCertificateForPublic`), returning only verified credential display fields and `brandingSnapshot`.
- **Instructor Roster Views**: Instructors see enrolled learner names, course progress, and assessment submissions **only** for courses they own (`course.instructorId === req.user.id`), never global user emails or other instructors' learners unless explicitly enrolled in their course.
- **Support & Financial Logs**: Mask bank account/IBAN details, never log raw Stripe signatures, JWTs, password reset tokens, or Google OAuth tokens.

---

## 4. Security Risk Mitigations During Migration

| Risk | Mitigation |
|---|---|
| Stale JWT carrying `INSTITUTION_ADMIN` after demotion | Increment `tokenVersion` on all migrated user accounts so `requireAuth` immediately rejects stale cookies/Bearer tokens (`401`). |
| Legacy `tenants/${tenantId}/` files exposed publicly | Keep `FileAsset.isPublic` strict; replace `isSameTenant` rule with `ownerId` / enrolled-learner / `ADMIN` check so private institutional files never become world-readable. |
| Orphaned `Certificate` branding after `Tenant` retirement | Backfill `brandingSnapshot` onto all issued certificates and strip `TenantModel` runtime lookups rather than dropping data. |
| Automated Stripe Connect transfer crash for Ethiopian accounts | Enforce country-code gating on `STRIPE_CONNECT` (`countryCode in SUPPORTED_CONNECT_COUNTRIES`); route Ethiopia (`ET`) and unsupported regions strictly through Admin-verified `BANK_TRANSFER` settlements. |
| In-memory rate limiter bypass under multi-replica Render scaling | Abstract `createWindowRateLimiter` behind a store interface backed by Redis (`REDIS_URL`) before scaling `WEB_CONCURRENCY > 1`. |
