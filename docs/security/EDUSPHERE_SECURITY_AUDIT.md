# EduSphere — Security Audit & Controls Summary

**Reference:** OWASP Top 10 / ASVS practical review of current source code

---

## 1. Controls Confirmed in Code

- **Authentication & Sessions (`authRoutes.ts`, `middleware/auth.ts`)**: `bcrypt` cost factor 12, JWT signed with mandatory production `JWT_SECRET` (≥ 32 chars), HttpOnly session cookie + Bearer header support, `tokenVersion` revocation checked against DB on `requireAuth` and `requireAdmin`, origin-bound HMAC CSRF protection for cookie-authenticated mutations.
- **Authoritative Admin Guard (`middleware/auth.ts:355-395`)**: 5-factor DB-backed `requireAdmin` verifies `accountStatus === 'ACTIVE'`, `tokenVersion`, `globalRole === 'PLATFORM_SUPERADMIN'`, `authorizedRoles`, and `activeRole`. Enforced across every handler in `adminRoutes.ts`.
- **Privilege Escalation Prevention (`authRoutes.ts:154-160`)**: Public signup rejects `ADMIN`, `PLATFORM_ADMIN`, `INSTITUTION_ADMIN`, and `INSTRUCTOR` role claims server-side.
- **Input Validation & Injection Defense (`server.ts`, `validation/schemas.ts`)**: Strict Zod schemas (`.strict()`) with HTML sanitization, global `mongoSanitize` middleware, `1mb` JSON body limit, security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`).
- **Rate Limiting (`server.ts:60-130`)**: Per-IP + email rate limiting on sensitive auth POST routes and per-IP mutation limits across `/api`.
- **Payment & Webhook Integrity (`paymentRoutes.ts`, `paymentService.ts`, `ledgerService.ts`)**: Raw-body Stripe signature verification, atomic webhook idempotency gate, self-checkout blocked (`403`), server-derived pricing in integer minor units, balanced double-entry journal validation.
- **Storage & DRM Security (`storageRoutes.ts`, `mediaRoutes.ts`)**: 6-class ACLs requiring auth and `isPublic: false` for verification/KYC docs; AES-128 keys accept only Bearer JWT or short-lived resource-bound HMAC playback token (rejects standard JWTs in query strings).
- **SSRF Defense (`certificateRoutes.ts:26-160`)**: Blocks private/loopback/metadata hosts and enforces allowlisted CDN origins + 2 MB cap + PNG/JPEG magic bytes for embedded certificate images.

## 2. Open Security Findings & Remediation Tracking

| ID | Severity | Finding | Status |
|---|---|---|---|
| **F-01** | CRITICAL | Combined course approval + publication | Fixed in this remediation phase |
| **F-02** | CRITICAL | Approved/published course edits skipped re-review | Fixed in this remediation phase |
| **F-03** | HIGH | Live `tenantMiddleware` + `INSTITUTION_ADMIN` ACLs in `server.ts`, `courseRoutes.ts`, `mediaRoutes.ts` | Fixed in this remediation phase |
| **F-04** | HIGH | `authRoutes.ts:169` auto-sets `isEmailVerified: true` on signup | Open — enable once `RESEND_API_KEY` active in staging/prod |
| **F-08** | MEDIUM | Process-local rate-limiter `Map` across replicas | Open — migrate to Redis before `WEB_CONCURRENCY > 1` |
| **F-09** | MEDIUM | Unauthenticated `/api/transcode/hls/:courseId/:lessonId/master.m3u8` | Open — gate behind auth/playback token |
