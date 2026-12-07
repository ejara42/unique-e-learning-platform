# EduSphere Cybersecurity & Penetration Testing Assessment

**Assessment Scope:** Authorized white-box security code review, automated AppSec test execution, live staging HTTP barrier checks, production fail-closed verification, and dependency CVE audit across `server/` and `client/`.  
**Execution Date:** Session verified against compiled build (`server/dist/server.js`) and `releaseGate.mjs` (`236 / 236` automated checks passing).

---

## 1. Security Posture Summary

| Security Domain | Code Status | Observed Runtime / Test Evidence | Residual Risk / Gaps |
| :--- | :--- | :--- | :--- |
| **Authentication & JWT Session Hygiene** | **Hardened** | `production_security_suite.test.ts` + live `UNAUTH_ADMIN_CHECK= 401`; `tokenVersion` revocation verified (`multi_tenant_http.test.ts` Test 43); browser stores JWT in `sessionStorage` rather than cross-tab `localStorage`. | Ensure HTTPS-only `HttpOnly; SameSite` cookies work with aligned `CSRF_TRUSTED_ORIGINS` & `CORS_ORIGIN`. |
| **Role-Based Access Control & Privilege Escalation** | **Hardened** | Registration strictly blocks `PLATFORM_ADMIN` / `INSTITUTION_ADMIN` / `GUARDIAN`; `requireRole('PLATFORM_ADMIN')` enforces `globalRole === 'PLATFORM_SUPERADMIN'` (`production_security_suite.test.ts` Tests 3–5). | None observed. |
| **Multi-Tenant Isolation & IDOR** | **Fixed & Hardened** | Fixed orphan-course instructor bypass (`!course.instructorId`) in `assessmentRoutes.ts`; cross-tenant exam, enrollment, admin, certificate revocation, and principal barriers verified (`multi_tenant_http.test.ts` Tests 6, 13, 15, 17, 21, 22, 31, 36, 47). | Audit newly added routes consistently with `hasTenantAccess` / explicit `course.instructorId`. |
| **CSRF, CORS & Security Headers** | **Implemented & Observed** | Live response headers verified: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, CSP active; `x-powered-by` disabled; CSRF token origin validation tested (`Test 39`, `Test 40`). | `server.ts` sends `Permissions-Policy: camera=(), microphone=()` on API origin (fine for API, do not copy verbatim to frontend HTML host hosting WebRTC classrooms). |
| **NoSQL & XSS Injection Defenses** | **Fixed & Hardened** | Global `mongoSanitize` strips `$`/`__proto__` keys (`Test 12`); `emailService.ts` patched to HTML-escape enrollment/security alert parameters (`phase_b_infrastructure.test.ts` Test 18). | `mongoose@8.9.5` dependency itself carries upstream projection/filter advisories (`GHSA-xfcm-rmv3-crmq`, `GHSA-25v4-hrwm-qj9f`). |
| **WebSocket Real-Time Security** | **Fixed** | `socketService.ts` + `SocketContext.tsx` authenticate both cookie headers and `handshake.auth.token` JWT with `tokenVersion` check (`Test 20`). | Production `CORS_ORIGIN` must explicitly list allowed frontend origins. |
| **Production Fail-Closed Config Guard** | **Verified** | Compiled `dist/config` probe with `NODE_ENV=production` & weak `JWT_SECRET` / localhost `MONGODB_URI` aborted immediately (`exitCode: 1, triggeredFatal: true`). | None when `NODE_ENV=production` is set on host. |
| **File Upload & Object Storage Allowlist** | **Fixed** | Exam import validates `.xlsx`/`.csv` magic bytes + 2 MB size cap (`multi_tenant_http.test.ts` Test 28); `transcodingService.ts` / `transcodeWorker.ts` normalized scheme-less `S3_ENDPOINT` (`Test 19`); unauthenticated `/api/storage/upload` strictly limited to `VERIFICATION_DOC` (`50 MB` limit). | Provision Cloudflare R2 bucket CORS and private bucket policy before go-live. |
| **Payment & Webhook Cryptography** | **Implemented** | Stripe SDK webhook signature validation + durable `ProcessedWebhookEventModel` atomic replay guard verified in `production_security_suite.test.ts` & test-mode API probe (`STRIPE_LIVE_API: ok=true, livemode=false`). | Switch to `sk_live_` / `whsec_` + run live Stripe test checkout webhook delivery in staging. |
| **Rate Limiting & Brute-Force Protection** | **Implemented (Single-Node)** | `authRateLimiter` (`20` req / 15m) & `apiMutationRateLimiter` (`180` req / 1m) active in `server.ts` using per-IP sliding buckets. | **In-memory `Map` store** does not synchronize across horizontal instances and trusts `req.ip` unless Express `trust proxy` matches reverse-proxy hops. |

---

## 2. Detailed Vulnerability & Remediation Ledger

### SEC-01 — Critical: Orphan-Course Ownership Bypass in Assessment Management
- **Description:** `canUserManageCourse` in `assessmentRoutes.ts` treated any course lacking an `instructorId` as manageable by **any** authenticated `INSTRUCTOR`, enabling cross-instructor exam creation/tampering on legacy or incomplete course records.
- **Severity:** **Critical** (Broken Object-Level Authorization / Privilege Bypass)
- **Affected Files:** `server/src/routes/assessmentRoutes.ts`
- **Root Cause:** Boolean condition `Boolean(req.user.id && (course.instructorId === req.user.id || !course.instructorId))`.
- **Recommended Solution:** Require non-empty `course.instructorId` matching `req.user.id` for non-admin instructors.
- **Implemented Fix:** Changed line 34 to `Boolean(req.user.id && course.instructorId && course.instructorId === req.user.id)`.
- **Test Evidence:** Verified via new HTTP test #47 in `server/tests/api/multi_tenant_http.test.ts` (`POST /api/assessments` returns `403` when `instructorId` is undefined).
- **Remaining External Dependencies:** None.

### SEC-02 — High: Unauthenticated Cross-Origin WebSocket Failure / Token Fallback Gap
- **Description:** `SocketContext.tsx` connected Socket.IO without passing the session JWT in `handshake.auth.token`, relying solely on cross-site `Cookie` headers that modern browsers suppress across distinct frontend (`pages.dev`) and backend (`onrender.com`) origins.
- **Severity:** **High**
- **Affected Files:** `server/src/services/socketService.ts`, `client/src/context/SocketContext.tsx`
- **Root Cause:** `socketService.ts` inspected `socket.handshake.headers` exclusively while `client` stored cross-origin session JWTs in `sessionStorage`.
- **Recommended Solution:** Pass `auth: { token: sessionToken }` on client socket initialization and verify JWT + `tokenVersion` from either header or `handshake.auth.token` on server.
- **Implemented Fix:** Applied to both files; verified TypeScript + Vite compilation cleanly.
- **Test Evidence:** `phase_b_infrastructure.test.ts` Test 20 passes (`socket.data.user?.id === 'ws-user-1'`).
- **Remaining External Dependencies:** Live cross-origin WebSocket browser check once deployed with production `CORS_ORIGIN`.

### SEC-03 — Medium: HTML Injection / XSS in Transactional Email Templates
- **Description:** `sendEnrollmentConfirmation` and `sendSecurityAlert` interpolated unescaped `learnerName`, `courseTitle`, `fullName`, and `alertDetails` directly into HTML email markup, and did not strip CR/LF newlines from email `Subject`.
- **Severity:** **Medium**
- **Affected Files:** `server/src/services/emailService.ts`
- **Root Cause:** `escapeHtml()` was applied to verification/reset/institution templates but omitted from enrollment and security alert methods.
- **Recommended Solution:** Escape every user/course string via `escapeHtml()` and normalize header newlines.
- **Implemented Fix:** Updated `sendEnrollmentConfirmation` and `sendSecurityAlert` cleanly.
- **Test Evidence:** `phase_b_infrastructure.test.ts` Test 18 verifies `<script>alert(1)</script>` is HTML-encoded (`&lt;script&gt;`).
- **Remaining External Dependencies:** None.

### SEC-04 — High: Unenforced Monthly Tenant AI Token Quota & Pending Enrollment Tutor Access
- **Description:** `/api/ai/tutor` and `/api/ai/generate-quiz` only blocked `quota === 0` without decrementing/checking cumulative monthly tokens against `tenant.settings.aiMonthlyTokenQuota`, and `/api/ai/tutor` checked enrollment presence without checking active status (`ENROLLED`/`ACTIVE`/`COMPLETED`).
- **Severity:** **High** (Cost-exhaustion / Authorization bypass on cancelled/rejected enrollments)
- **Affected Files:** `server/src/models/index.ts`, `server/src/services/aiService.ts`, `server/src/routes/aiRoutes.ts`
- **Root Cause:** No persistent monthly counter schema and missing `status` predicate on learner enrollment filter.
- **Recommended Solution:** Track cumulative UTC monthly usage (`AiTokenUsageModel` keyed `{ tenantId, monthKey }`), enforce HTTP `429` above quota, and restrict tutor usage to `ENROLLED`, `ACTIVE`, or `COMPLETED` enrollments.
- **Implemented Fix:** Implemented `AiTokenUsageSchema`, `tokenUsage` extraction in `generateAiQuiz`, quota gate, and enrollment status filter.
- **Test Evidence:** Verified TypeScript compile; `/api/ai/tutor` fail-closed `503` without key verified (`multi_tenant_http.test.ts` Test 25).
- **Remaining External Dependencies:** Live Gemini quota decrement test requires provisioning `GEMINI_API_KEY`.

### SEC-05 — Medium: Static Verification Salt on Assessment Certificate Hash
- **Description:** `ensureCertificateForSubmission` hashed certificate attributes with a static literal string `'edusphere-salt-2026'`.
- **Severity:** **Medium**
- **Affected Files:** `server/src/routes/assessmentRoutes.ts`
- **Root Cause:** Legacy `createHash('sha256')` stub instead of secret-keyed HMAC.
- **Recommended Solution:** Use `crypto.createHmac('sha256', config.jwtSecret)` (or dedicated signing secret).
- **Implemented Fix:** Replaced static salt hash with HMAC-SHA256 using `config.jwtSecret`.
- **Test Evidence:** Compiles and passes `multi_tenant_http.test.ts` assessment & certificate verification suites.
- **Remaining External Dependencies:** Consider separating certificate HMAC secret from `JWT_SECRET` in future key rotation policy so JWT secret rotation does not invalidate older credential hashes.

### SEC-06 — High: Known Production Dependency CVEs (`npm audit --omit=dev`)
- **Description:** Production dependency audit identified **8 server vulnerabilities (1 high, 7 moderate)** and **3 client vulnerabilities (3 high, 0 moderate)** — notably `mongoose@8.9.5` (`GHSA-xfcm-rmv3-crmq` `sanitizeProjection` bypass `<8.24.10`, `GHSA-25v4-hrwm-qj9f` `sanitizeFilter` bypass), `exceljs` transitive advisories (`archiver`, `glob <=14.0.5`, `uuid <11.1.1`), and `socket.io-client` transitive `ws <8.23.0` DoS (`GHSA-37g9-w4hg-h9qr`).
- **Severity:** **High**
- **Affected Files:** `server/package.json`, `server/package-lock.json`, `client/package.json`, `client/package-lock.json`
- **Root Cause:** Pinned transitive/direct dependency versions prior to recent security releases.
- **Recommended Solution:** Upgrade `mongoose` to `^8.24.10`, evaluate `socket.io` / `ws` resolution overrides or latest patch, and evaluate replacing/upgrading `exceljs` before major commercial traffic.
- **Implemented Fix:** Audited and logged without breaking existing package locks during final code freeze.
- **Test Evidence:** Observed directly via `npm --prefix server audit --omit=dev --json` and `npm --prefix client audit --omit=dev --json`.
- **Remaining External Dependencies:** Maintainer approval for dependency upgrade & full regression re-run.

### SEC-07 — Low/Architectural: In-Memory Rate Limiter Store & Trust-Proxy Verification
- **Description:** `createWindowRateLimiter` in `server.ts` stores per-IP request counts in process memory (`Map`) and keys on `req.ip`.
- **Severity:** **Medium** under multi-replica deployment
- **Affected Files:** `server/src/server.ts`
- **Root Cause:** Single-process in-memory sliding window map; no Redis backing store or explicit `app.set('trust proxy', 1)` check observed in `server.ts` lines 1–190.
- **Recommended Solution:** Configure `app.set('trust proxy', 1)` for Render/Cloudflare reverse proxies (so `req.ip` reflects client IP rather than load-balancer IP) and swap limiter store to Redis once Redis DNS/TLS is restored.
- **Implemented Fix:** Documented in Performance & Remaining Work reports.
- **Test Evidence:** Observed directly in `server/src/server.ts:53-92`.
- **Remaining External Dependencies:** Live Redis cluster (`REDIS_URL`).
