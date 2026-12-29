# EduSphere — Marketplace Security, Privacy & Threat Model

**Phase:** Phase 1 — Security & Governance Architecture (Revised — Awaiting Phase 2 Approval)  
**Status:** Design Specification Only (Preserves existing verified AppSec controls)

---

## 1. Final Role & Permission Matrix

| Capability / Resource | Unauthenticated Visitor | `LEARNER` | `INSTRUCTOR` | `ADMIN` (`requireAdmin`) |
|---|---|---|---|---|
| Browse public catalog, course details, free preview lessons, verify certificates | Allow | Allow | Allow | Allow |
| Register (`LEARNER` only), login, reset password, verify email | Allow | Allow | Allow | Allow |
| Apply to become `INSTRUCTOR` (`POST /api/instructors/apply`) | Deny (`401`) | Allow | N/A | N/A |
| Free enrollment / Paid checkout (excluding own authored courses) | Deny (`401`) | Allow | Allow (not own course) | Allow |
| Watch paid/enrolled lessons, HLS DRM key, AI Tutor, take exams, earn certificates | Deny (`401`) | Enrolled only | Enrolled (not own course) | Allow |
| Preview own authored course in Studio (`course.instructorId === user.id`) | Deny (`401`) | Deny (`403`) | Own courses only (no cert/order) | Allow |
| Request refund on own paid `OrderItem` | Deny (`401`) | Own order | Own order | Override / Execute |
| Toggle active mode (`LEARNER` <-> `INSTRUCTOR`) | Deny (`401`) | Only if `INSTRUCTOR` approved | Allow | Optional |
| Author/edit/delete courses, submit for review, assessments, grade essays, host live classes | Deny (`401`) | Deny (`403`) | Own courses only | Any course |
| View enrolled learner roster & assessment submissions | Deny (`401`) | Deny (`403`) | Own courses only | Global |
| View own ledger/earnings, upload private bank KYC doc, request payout | Deny (`401`) | Deny (`403`) | Own balance only | Global |
| Approve instructor apps, moderate courses, suspend users, approve/settle payouts, resolve migration exceptions, revoke certs, view audits | Deny (`401`) | Deny (`403`) | Deny (`403`) | Allow (`requireAdmin`) |

---

## 2. Authoritative `ADMIN` Authorization & Session Invariants

EduSphere defines a single authoritative server-side guard **`requireAdmin`** in `server/src/middleware/auth.ts` for every administrative and financial-ops endpoint. Every call evaluates **five interacting security conditions**:

1. **`accountStatus === 'ACTIVE'`**: Verified against the persisted `User` record (`SUSPENDED` / `DISABLED` users are rejected with `403`, even with a valid unexpired JWT).
2. **`tokenVersion` Match**: `decoded.tokenVersion === user.tokenVersion` (password resets, suspensions, role revocations, and migration demotions increment `tokenVersion` to immediately invalidate old tokens with `401`).
3. **`globalRole === 'PLATFORM_SUPERADMIN'`**: Server-side immutable superadmin claim; never writable via `/api/auth/register`, `/api/auth/profile`, or `/api/auth/switch-role`.
4. **`authorizedRoles.includes('ADMIN')`**: Verified against persisted database state (`UserModel`).
5. **`activeRole === 'ADMIN'`**: Prevents privilege leakage unless the authenticated session is explicitly operating in `ADMIN` mode.

### Anti-Escalation Rules
- Public `POST /api/auth/register` **exclusively** assigns `globalRole: 'STANDARD_USER'`, `activeRole: 'LEARNER'`, `authorizedRoles: ['LEARNER']`.
- `INSTITUTION_ADMIN` accounts from legacy multi-tenant mode are **never** promoted to `ADMIN` during migration; they transition to `LEARNER` (plus `INSTRUCTOR` only when owning courses) and increment `tokenVersion`.
- Client UI state (`AppContext`) never confers authority; all guards live on Express routes with `.strict()` Zod validation stripping unknown properties (`globalRole`, `authorizedRoles`, `accountStatus`, `approvalStatus`, `availableMinor`).

---

## 3. Storage & Media Authorization Matrix (6 Distinct Asset Classes)

All existing Cloudflare R2 keys (`tenants/${tenantId}/...`) are preserved verbatim in `FileAsset.key` without breaking historical links, while **closing the legacy `storageRoutes.ts:82` gap** that allowed unauthenticated uploads and `isPublic = true` on `VERIFICATION_DOC`:

| Asset Class (`FileAsset.category`) | Auth Required to Upload | `isPublic` | Read / Download Authorization | Delete Authorization |
|---|---|---|---|---|
| **1. Public Thumbnails** (`COURSE_THUMBNAIL` / `IMAGE`) | `requireAuth` (`INSTRUCTOR` / `ADMIN`) | `true` | Public GET (for catalog/landing display); immutable CDN-safe headers (`X-Content-Type-Options: nosniff`). | Owning `ownerId` or `ADMIN`. |
| **2. Course Videos** (`VIDEO_SOURCE` & `TRANSCODED_HLS`) | `requireAuth` (`INSTRUCTOR` / `ADMIN`) | `false` | `VIDEO_SOURCE`: strictly `ownerId` or `ADMIN`. `TRANSCODED_HLS` & AES-128 keys: **ONLY** via `mediaRoutes` short-lived HMAC playback token (`<= 300s`) verifying active DB user, `tokenVersion`, and active non-refunded `Enrollment` (or `ownerId`/`ADMIN`). | Owning `ownerId` or `ADMIN`. |
| **3. Course Materials** (`COURSE_MATERIAL`) | `requireAuth` (`INSTRUCTOR` / `ADMIN`) | `false` | Requires `courseId` binding: readable **only** by course `ownerId`, active non-refunded `Enrollment` learner in `courseId`, or `ADMIN` (never `isSameTenant`). | Owning `ownerId` or `ADMIN`. |
| **4. Instructor Verification Docs** (`INSTRUCTOR_VERIFICATION_DOC`) | `requireAuth` (`LEARNER` applicant — **no guest upload**) | `false` | Readable **only** by uploading `ownerId` and `ADMIN` (`requireAdmin`); never public CDN URL. | `ownerId` (while `PENDING`) or `ADMIN`. |
| **5. Bank / Tax KYC Verification Docs** (`BANK_VERIFICATION_DOC`) | `requireAuth` (`INSTRUCTOR`) | `false` | Readable **only** by uploading `ownerId` and Financial `ADMIN` (`requireAdmin`); every download writes an `AuditLog` entry (`BANK_KYC_DOC_VIEWED`). | `ADMIN` retention policy (never deleted silently during open payouts/disputes). |
| **6. Historical Certificate Assets** (`LEGACY_CERTIFICATE_ASSET` / legacy logos & seals) | Read-only frozen post-Phase 11 | Scoped read-only | Allowlisted only when referenced in an existing `Certificate.brandingSnapshot` for `/verify/:code` and `/pdf` rendering; never writable/deletable by former tenant admins. | `ADMIN` only (audited). |

*(No dangerous extensions `.exe`, `.bat`, `.sh`, `.php`, `.js`, `.svg`, `.html`, `.htm` permitted; category max sizes strictly enforced: `IMAGE <= 10MB`, `VERIFICATION_DOC <= 25MB`, `COURSE_MATERIAL <= 50MB`, `VIDEO_SOURCE <= 1GB`.)*

---

## 4. Encryption Key Management & Bank Secret Rotation

Inspected `server/src/services/googleClassroomService.ts:36`: currently `process.env.INTEGRATION_ENCRYPTION_KEY || config.jwtSecret` silently falls back to `JWT_SECRET`, and ciphertext lacks a key-version identifier. For `InstructorPayoutProfile` bank/tax details and OAuth vaults, Phase 7 introduces strict cryptographic separation:

1. **Dedicated Secret Isolation**:
   - Bank/payout destinations use **`PAYOUT_DATA_ENCRYPTION_KEY`** (or KMS envelope key), **strictly separate from `JWT_SECRET`** (`NODE_ENV === 'production'` fails fast at boot if missing or `< 32` bytes).
   - Authenticated encryption: **AES-256-GCM** with unique 12-byte random CSPRNG `iv`, 16-byte `authTag`, and Additional Authenticated Data (AAD) binding `{ instructorId, profileId, encKeyVersion }` so ciphertext cannot be transplanted across records.
2. **Zero-Downtime Key Rotation Design**:
   - Persist `encKeyVersion: number` alongside each encrypted payload (e.g., `PAYOUT_DATA_ENCRYPTION_KEY_CURRENT_VERSION=2` and keyring map `PAYOUT_DATA_ENCRYPTION_KEYS="1:<key1>,2:<key2>"`).
   - Reads decrypt using the stored `encKeyVersion`; writes always use `CURRENT_VERSION`.
   - Offline/background rotation script (`rotatePayoutKeys.ts`) re-encrypts legacy `encKeyVersion < CURRENT_VERSION` records atomically before retiring old key versions from environment config.
3. **API Redaction**: Plaintext bank account/IBAN/routing fields are never returned after save or written to logs; API returns masked summaries only (`****5678`).

---

## 5. Preserved AppSec, Financial Integrity & Privacy Controls

1. **CSRF & CORS (`auth.ts`, `config/index.ts`)**: Strict HTTPS `csrfTrustedOrigins` + HMAC `X-CSRF-Token` tied to session JWT (`timingSafeEqual`).
2. **NoSQLi, XSS & Rate Limiting (`mongoSanitize.ts`, `schemas.ts`, `server.ts`)**: Operator stripping, `.strict()` Zod validation, `30 req / 15m` auth rate limit (`180 req / min` mutations); Redis rate-limit adapter required when scaling `WEB_CONCURRENCY > 1`.
3. **Financial & Journal Integrity**:
   - Server authoritative pricing (`CourseModel.priceMinor` + `currency`), self-purchase blocked (`403`), self-certification blocked (`403`).
   - Raw-body Stripe HMAC verification + `ProcessedWebhookEvent` idempotency.
   - Balanced `JournalTransaction` (`SUM(DEBITS) === SUM(CREDITS)` per currency) + unique `LedgerEntry.idempotencyKey` + 14-day clearance hold + separate `/approve` and `/settle` payout endpoints.
4. **PII Minimization**: Public `/api/certificates/verify/:code` strips `learnerId` and emails; instructor rosters expose enrollments **only** for `course.instructorId === req.user.id`.
