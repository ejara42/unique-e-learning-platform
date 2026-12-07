# EduSphere Remaining Work & External Action Items

This document tracks every remaining task required to move EduSphere from **`CONDITIONAL GO`** (verified codebase & `236/236` automated suite pass) to **unconditional commercial production launch**.

---

## Priority 1 — External Credentials & Infrastructure Blockers (Operations / Owner)

1. **Provision Working Managed Redis (`REDIS_URL` / TLS)**
   - **Current Gap:** Local `server/.env` points to `literate-mudfish-83263.upstash.io`, which fails DNS resolution (`ENOTFOUND`).
   - **Impact:** BullMQ distributed queuing falls back to MongoDB polling only; cross-instance Socket.IO/cache synchronization is inactive.
   - **Action:** Create active Upstash or Redis Cloud instance, update `REDIS_URL`, `REDIS_HOST`, `REDIS_PASSWORD`, `REDIS_PORT`, `REDIS_TLS=true`, and verify `redisClient.verifyConnection()` returns `connected: true`.

2. **Provision Cloudflare R2 Storage Credentials (`R2_*`) & Private CORS Policy**
   - **Current Gap:** `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, and `R2_PUBLIC_DOMAIN` are unset locally.
   - **Impact:** Media uploads fall back to MongoDB/local disk; presigned direct PUT/GET uploads and CDN delivery are untested against live R2.
   - **Action:** Configure private R2 bucket, apply strict CORS rules for production frontend origins, populate `R2_*` and `CDN_SIGNING_SECRET`, and test upload + signed stream playback end-to-end.

3. **Provision Resend Transactional Email (`RESEND_API_KEY` + Verified Domain)**
   - **Current Gap:** `RESEND_API_KEY` is missing (`EMAIL status: DEGRADED`).
   - **Impact:** Email verification links, password reset emails, enrollment confirmations, and security alerts fail closed (`EmailServiceUnavailableError`).
   - **Action:** Verify DNS (`SPF`/`DKIM`) on Resend, set `RESEND_API_KEY` and `EMAIL_FROM`, and test registration + password reset in staging.

4. **Provision Dedicated LiveKit SFU & Complete Client WebRTC Media Track Binding**
   - **Current Gap:** `LIVEKIT_URL` (`wss://livekit.edusphere.io`) is unreachable with placeholder keys, **and** `client/package.json` does not yet include `livekit-client` (`LiveClassroomPage.tsx` currently handles local `getUserMedia` camera/mic preview + Socket.IO classroom state rather than remote WebRTC peer streaming).
   - **Impact:** Live audio/video streaming between distributed instructors and learners cannot work over WebRTC until both infrastructure and client SDK integration are finished.
   - **Action:** Provision LiveKit Cloud (or self-hosted LiveKit SFU), install `livekit-client` in `client/`, connect `Room` track subscriptions inside `LiveClassroomPage.tsx` using backend JWT tokens already returned by `POST /api/live-sessions/:id/join`, and verify multi-participant WebRTC audio/video/screen share across browsers.

5. **Provision Google Gemini Key (`GEMINI_API_KEY`) & Update `render.yaml`**
   - **Current Gap:** `GEMINI_API_KEY` is unset locally and missing from `render.yaml`.
   - **Impact:** AI Tutor & AI Quiz Generator fail closed (`503 AI_NOT_CONFIGURED`).
   - **Action:** Add `GEMINI_API_KEY` to staging/prod Render service and run live test verifying `AiTokenUsageModel` increments and triggers `429` when quota is exhausted.

6. **Provision Staging E2E Passwords & Execute Playwright Suite**
   - **Current Gap:** `E2E_LEARNER_PASSWORD`, `E2E_INSTRUCTOR_PASSWORD`, and `E2E_ADMIN_PASSWORD` are missing from CI/local runner, keeping `client/e2e/` blocked (`0/3`).
   - **Action:** Configure isolated staging E2E credentials in GitHub Actions / CI runner secrets and run `npm run test:e2e` across Chromium, Firefox, and WebKit against deployed staging URL.

---

## Priority 2 — Engineering Hardening & Security Debt

1. **Upgrade Third-Party Dependencies With Known CVEs (`npm audit`)**
   - **Server:** Upgrade `mongoose` from `8.9.5` to `>=8.24.10` to remediate `GHSA-xfcm-rmv3-crmq` (high severity `sanitizeProjection` bypass) and `GHSA-25v4-hrwm-qj9f` (moderate `sanitizeFilter` bypass); evaluate migrating/upgrading `exceljs` (moderate `archiver`/`glob`/`uuid` advisories) or auditing spreadsheet import dependencies.
   - **Client:** Upgrade `socket.io-client` / override `ws >=8.23.0` to remediate `GHSA-37g9-w4hg-h9qr` (`ws` DoS).
   - Re-run `node scripts/releaseGate.mjs` in full after upgrades.

2. **Add Express `trust proxy` & Redis-Backed Rate Limiter Store**
   - `server/src/server.ts` uses an in-memory `Map` limiter (`createWindowRateLimiter`) and `req.ip`. Behind Render / Cloudflare reverse proxies, set appropriate `app.set('trust proxy', 1)` and migrate rate-limit counters to Redis once `REDIS_URL` is live so multi-replica API scaling preserves consistent IP/tenant rate limits.

3. **Add Automated API Integration Test for Live Gemini Quota Exhaustion (`429`)**
   - Once `GEMINI_API_KEY` or injectable Gemini client seam is wired in integration tests, execute an end-to-end HTTP test verifying `AiTokenUsageModel` persistence across repeated `/api/ai/tutor` and `/api/ai/generate-quiz` calls leading cleanly to HTTP `429`.

4. **Decouple Long-Lived Certificate Verification HMAC Secret From `JWT_SECRET`**
   - Add an optional `CERTIFICATE_SIGNING_SECRET` (defaulting to `config.jwtSecret` for backward compatibility) so rotating `JWT_SECRET` during security incidents never invalidates HMAC digests on historical university diplomas.

5. **Admin Enrollment Cursor Pagination & Search Engine Scaling**
   - `GET /api/admin/enrollments` enforces `.limit(200)`. Add cursor/page pagination parameters when institutions exceed 200 enrollments per filter view.

---

## Priority 3 — Post-Launch Operational Governance

1. **Automated Cross-Browser Video Matrix Test:** Run staging Playwright/manual playback test using an FFmpeg Docker-transcoded AES-128 `.m3u8` lecture across Chrome, Edge, Firefox (`hls.js` path) and Safari (native HLS path).
2. **Database Backup & DR Drill Schedule:** Configure Atlas automated PITR snapshots + quarterly automated runbook verification of `npm --prefix server run verify:dr` against isolated `TEST_MONGODB_URI`.
3. **Update `render.yaml` Template:** Add `GEMINI_API_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `LTI_CLIENT_ID`, `LTI_ISSUER`, `LTI_PUBLIC_KEY_PEM` entries with `sync: false` and align `API_BASE_URL` with actual live hostname.
