# EduSphere Staging & Production Deployment Checklist

Use this checklist before promoting the EduSphere API (`render.yaml` Web Service), Transcode Worker (`Dockerfile.worker`), and Cloudflare Pages SPA to live customer traffic.

---

## 1. Secret Generation & Isolation Pre-Flight
- [ ] **Never reuse staging secrets or staging database (`edusphere_staging`) in production.**
- [ ] Generate distinct 256-bit cryptographically random secrets (`openssl rand -hex 32`) for:
  - `JWT_SECRET` (minimum 32 chars; mandatory in production)
  - `CDN_SIGNING_SECRET`
  - `INTEGRATION_ENCRYPTION_KEY` (if Google Classroom OAuth is enabled)
- [ ] Verify `.env` is excluded by `.gitignore` and zero secrets exist in git history (`git status` clean of `.env`).
- [ ] Confirm `ALLOW_E2E_SEED`, `ALLOW_E2E_SUPERADMIN`, `ALLOW_DISASTER_RECOVERY_TEST`, and `ALLOW_SIMULATED_TRANSCODE` are **`false`** or unset across all production services.

---

## 2. Managed Cloud Infrastructure Provisioning
- [ ] **MongoDB Atlas (Production Cluster):**
  - Provision M10+ dedicated/replica-set cluster with Continuous Backup / Point-in-Time Recovery (PITR) enabled (`backup-mongodb.ps1` documented for manual snapshots; Atlas PITR mandatory for automated RPO).
  - Restrict IP access list to Render outbound IPs or VPC peering, with least-privilege DB user scoped strictly to production database.
  - Perform isolated DR restore rehearsal (`TEST_MONGODB_URI` on disposable loopback instance only — **never** against prod URI).
- [ ] **Managed Redis (Upstash / Redis Cloud):**
  - Provision active TLS Redis cluster replacing expired `literate-mudfish-83263.upstash.io` hostname.
  - Configure `REDIS_URL` (`rediss://...`), `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `REDIS_TLS=true`.
- [ ] **Cloudflare R2 Object Storage & CDN:**
  - Create private production bucket (`R2_BUCKET_NAME`) for raw sources, AES-128 keys, and private materials.
  - Configure R2 CORS policy permitting `GET`, `PUT`, `HEAD` from production `FRONTEND_URL` (`https://...`), exposing `ETag`.
  - Populate `R2_ENDPOINT` (`https://...`), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_DOMAIN`, `STORAGE_PUBLIC_URL`.
- [ ] **Transactional Email (Resend):**
  - Verify production sending domain DNS (`SPF`, `DKIM`, `DMARC`) and set `RESEND_API_KEY` + `EMAIL_FROM`.
- [ ] **Stripe Connect / Live Payments:**
  - Replace test keys (`sk_test_...`) with live Stripe keys (`sk_live_...`) and configure a production Webhook endpoint pointing to `https://<api-domain>/api/payments/webhook` -> set `STRIPE_WEBHOOK_SECRET`.
- [ ] **Optional Integrations (Enable Explicitly When Needed):**
  - Gemini AI: Set `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-2.5-flash` in Render `edusphere-api` env vars (currently missing from `render.yaml`).
  - Google Classroom: Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, and `INTEGRATION_ENCRYPTION_KEY`.
  - LTI 1.3 LMS: Configure `LTI_CLIENT_ID`, `LTI_ISSUER`, `LTI_KEY_ID`, and `LTI_PUBLIC_KEY_PEM`.

---

## 3. Render Backend, Docker Worker & Cloudflare Pages Alignment
- [ ] **Update `render.yaml` / Render Env Panel Before First Live Cutover:**
  - Verify `API_BASE_URL` matches your actual live API domain (e.g., Render URL or custom `https://api.<domain>` — do not leave stale `https://api.edusphere.io` if domain differs).
  - Set `FRONTEND_URL` to exact SPA HTTPS URL.
  - Set `CORS_ORIGIN` and `CSRF_TRUSTED_ORIGINS` identically to comma-separated exact HTTPS origins of Cloudflare Pages frontend + custom tenant domains (no trailing slashes, no wildcards).
  - Ensure `edusphere-transcode-worker` (`Dockerfile.worker`) connects cleanly to production `MONGODB_URI`, `REDIS_URL`, and `R2_*` and logs FFmpeg presence on boot.
  - Note: Deploy `edusphere-api` and `edusphere-transcode-worker` with `GEMINI_API_KEY` and `INTEGRATION_ENCRYPTION_KEY` added to Render env vars if enabled.
- [ ] **Cloudflare Pages Frontend Build:**
  - Set `VITE_API_URL=https://<your-api-domain>/api` and `VITE_WS_URL=https://<your-api-domain>`.
  - Run `npm --prefix client run build` and verify clean static asset deployment (`dist/`).

---

## 4. Go-Live Verification & Smoke Checklist
- [ ] **Readiness Probe:** Confirm `GET https://<api-domain>/api/health/ready` returns HTTP `200 READY` (Mongo connected, R2/Redis/Email healthy). Note `/healthz` returns `200` immediately during boot; allow ~5s startup grace for Atlas TLS before routing production traffic.
- [ ] **Platform Admin Bootstrap:** Run `npm --prefix server run bootstrap:admin` once (or temporarily configure `INITIAL_ADMIN_*`, then rotate/remove env password after verification).
- [ ] **Production Smoke Test:** Run `API_URL=https://<api-domain> npm --prefix server run smoke:test` verifying non-destructive public routes and auth protections.
- [ ] **Staging Pre-Cutover Browser E2E:** Run `PLAYWRIGHT_TEST_BASE_URL=https://<staging-url> npm run test:e2e` with dedicated staging `E2E_*_PASSWORD` credentials and verify Chromium + Firefox + WebKit video playback, course checkout, grading, and certificate verification.
- [ ] **Dependency CVE Check:** Confirm mitigation/upgrade schedule is tracked for `mongoose` (`>=8.24.10`) and `ws` (`socket.io-client`).

---

## 5. Rollback Triggers & Procedure
Initiate immediate rollback if any of the following occur within 30 minutes of deployment:
1. `/api/health/ready` remains `503` > 60 seconds after container start.
2. Elevated HTTP `5xx` rate (> 1%) on `/api/auth/login`, `/api/payments/webhook`, or `/api/courses`.
3. Cross-tenant authorization or CSRF failures blocking legitimate authenticated mutations.
4. **Rollback Steps:** Revert Cloudflare Pages deployment to previous snapshot + redeploy previous container/commit on Render (`edusphere-api` & `edusphere-transcode-worker`); no destructive DB migration drops are present in current release (`AiTokenUsage` collection is purely additive).
