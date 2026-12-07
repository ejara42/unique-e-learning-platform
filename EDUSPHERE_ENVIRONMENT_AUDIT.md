# EduSphere Environment & Infrastructure Configuration Audit

**Strict Privacy Guarantee:** This audit was performed without printing, modifying, deleting, or exposing any secret value from `.env` files. Presence/absence status reflects structural validation only.

---

## 1. Local Workspace Environment Findings (`server/.env` & `client/.env`)

### `server/.env` Status Summary
- **Populated & Structurally Valid:**
  - `PORT`, `NODE_ENV` (`development`), `JWT_SECRET` (46 chars, satisfies >=32 char minimum), `JWT_EXPIRES_IN`, `MONGODB_URI` (`mongodb+srv://...` pointing to `edusphere_staging`), `CORS_ORIGIN`, `STRIPE_SECRET_KEY` (`sk_test_...` verified live), `STRIPE_WEBHOOK_SECRET` (`whsec_...`), `STRIPE_COMMISSION_PCT`.
- **Populated but Non-Functional / Placeholder / Unreachable:**
  - `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` / `REDIS_TLS` / `REDIS_URL`: Set (`rediss://...`), **fails live DNS** (`getaddrinfo ENOTFOUND literate-mudfish-83263.upstash.io`).
  - `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET`: Set to local development placeholder values.
  - `LIVEKIT_URL`: Set (`wss://livekit.edusphere.io`), **unreachable** on probe.
- **Missing Locally (Causes Degraded Mode or Fail-Closed 503):**
  - `RESEND_API_KEY`, `EMAIL_FROM`, `FRONTEND_URL`
  - `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_PUBLIC_DOMAIN` (and `S3_*` equivalents)
  - `GEMINI_API_KEY`
  - `CDN_SIGNING_SECRET`, `INTEGRATION_ENCRYPTION_KEY`
  - `CSRF_TRUSTED_ORIGINS`, `API_BASE_URL`
  - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`
  - `LTI_CLIENT_ID`, `LTI_ISSUER`, `LTI_KEY_ID`, `LTI_PUBLIC_KEY_PEM` / `LTI_PUBLIC_KEY`
  - `E2E_LEARNER_PASSWORD`, `E2E_INSTRUCTOR_PASSWORD`, `E2E_ADMIN_PASSWORD`, `E2E_INSTADMIN_PASSWORD`

### `client/.env` Status Summary
- **Populated:** `VITE_API_URL` (`/api`), `VITE_APP_NAME`, `VITE_APP_ENV` (`development`), `VITE_WS_URL` (local socket target).
- **Important Production Note:** Production Cloudflare Pages build must set `VITE_API_URL` (and `VITE_WS_URL` if used) to the deployed HTTPS backend (`https://api.edusphere.io` or Render domain), not `/api` unless Cloudflare Pages Functions proxy `/api/*`.

---

## 2. Template & Config Drift Fixed During Audit

| Issue | Severity | Affected Files | Root Cause | Implemented Fix |
| :--- | :--- | :--- | :--- | :--- |
| Scheme-less `S3_ENDPOINT` breaks `new URL()` | **High** | `server/.env.example`, `transcodingService.ts`, `transcodeWorker.ts`, `storageService.ts` | Example had `S3_ENDPOINT=s3.us-east-1.amazonaws.com` without `https://`; workers/storage threw/dropped it. | Added automatic `https://` normalization in code and updated `server/.env.example` to `https://s3.us-east-1.amazonaws.com`. |
| Missing env vars in `server/.env.example` | **Medium** | `server/.env.example` | Code referenced `R2_*`, `GEMINI_API_KEY`, `CDN_SIGNING_SECRET`, `INTEGRATION_ENCRYPTION_KEY`, `GOOGLE_*`, `LTI_PUBLIC_KEY_PEM`, `TEST_MONGODB_URI`, and `E2E_*`, omitted from template. | Updated `server/.env.example` documenting every referenced variable safely without real credentials. |
| `LTI_PUBLIC_KEY` vs `LTI_PUBLIC_KEY_PEM` split | **Medium** | `server/src/routes/interoperabilityRoutes.ts`, `interoperabilityService.ts` | `/jwks` read only `LTI_PUBLIC_KEY_PEM` while service referenced `LTI_PUBLIC_KEY`. | `interoperabilityRoutes.ts` `/jwks` now accepts `LTI_PUBLIC_KEY_PEM \|\| LTI_PUBLIC_KEY`. |

---

## 3. Complete Environment Variable Reference

| Variable | Side | Purpose | Required in Prod | Local `.env` State | `render.yaml` State | Source / Owner |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | Server | Enables strict `[FATAL]` production guards | **Yes** (`production`) | `development` | `production` | Infrastructure / Render |
| `PORT` | Server | HTTP listening port | Yes (`10000` Render) | Configured | `10000` | Render Runtime |
| `API_BASE_URL` / `RENDER_EXTERNAL_URL` | Server | Canonical backend origin for links & LTI URLs | **Yes** | Missing locally | `https://api.edusphere.io` | Render Web Service URL |
| `FRONTEND_URL` | Server | Base URL for email verification, password reset & LTI embed redirects | **Yes** | Missing locally | `sync: false` | Cloudflare Pages URL |
| `CORS_ORIGIN` | Server | Comma-separated allowed browser origins | **Yes** | Placeholder/local | `sync: false` | DevOps / Deployment |
| `CSRF_TRUSTED_ORIGINS` | Server | Strict HTTPS origins permitted by CSRF barrier (`[FATAL]` if unset in prod) | **Yes** | Missing locally | `sync: false` | DevOps / Deployment |
| `MONGODB_URI` | Server/Worker | MongoDB Atlas SRV replica-set connection URI (`[FATAL]` if localhost in prod) | **Yes** | Configured (`edusphere_staging`) | `sync: false` | MongoDB Atlas |
| `JWT_SECRET` | Server | HMAC secret (>=32 chars, `[FATAL]` if missing/short in prod) + cert hash | **Yes** | Configured (46 chars) | `generateValue: true` | CSPRNG / Render |
| `JWT_EXPIRES_IN` | Server | Token TTL (`7d` default) | Optional | Configured | `7d` | Platform Config |
| `CDN_SIGNING_SECRET` | Server | HMAC secret for 300s max-TTL media/HLS playback URLs | **Yes** | Missing locally | `generateValue: true` | CSPRNG / Render |
| `INTEGRATION_ENCRYPTION_KEY` | Server | AES-256-GCM encryption key for Google Classroom OAuth tokens | If Google OAuth enabled | Missing locally | Not yet in `render.yaml` | CSPRNG (32-byte hex/base64) |
| `REDIS_URL` / `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` / `REDIS_TLS` | Server/Worker | BullMQ queues & distributed cache | Recommended (Req for multi-node) | Configured (`ENOTFOUND` stale Upstash host) | `sync: false` | Upstash / Managed Redis |
| `RESEND_API_KEY` | Server | Resend API key for transactional email | **Yes** | Missing locally | `sync: false` | Resend Dashboard |
| `EMAIL_FROM` | Server | Verified sender header (`EduSphere <...>`) | **Yes** | Missing locally | Default set | Resend Verified Domain |
| `R2_ENDPOINT`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_DOMAIN` | Server/Worker | Cloudflare R2 object storage & public media origin (preferred over S3) | **Yes** | Missing locally | `sync: false` | Cloudflare R2 |
| `S3_ENDPOINT`, `S3_BUCKET_NAME`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION`, `S3_PUBLIC_DOMAIN` | Server/Worker | AWS S3 compatibility fallback if `R2_*` unset | Optional fallback | Missing locally | Optional | AWS IAM / S3 |
| `STORAGE_PUBLIC_URL` / `CDN_HOSTNAME` | Server | Override public stream base domain | Optional | Missing locally | Optional | Cloudflare CDN |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_URL` | Server | LiveKit room token signing & SFU health probe | If Live Classroom active | Placeholder keys / offline URL | `sync: false` | LiveKit Cloud / Self-hosted SFU |
| `STRIPE_SECRET_KEY` | Server | Stripe API key (`sk_test_...` staging, `sk_live_...` prod) | If paid courses enabled | Configured (`sk_test_...`) | `sync: false` | Stripe Dashboard |
| `STRIPE_WEBHOOK_SECRET` | Server | Stripe webhook signature verification (`whsec_...`) | If paid courses enabled | Configured | `sync: false` | Stripe Webhooks |
| `STRIPE_COMMISSION_PCT` | Server | Platform commission percentage (default `15`) | Optional | Configured | `15` | Business Config |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Server | Google Gemini AI tutor & quiz generator (`gemini-2.5-flash` default) | If AI features enabled | Missing locally | **Missing from `render.yaml`** | Google AI Studio / Vertex |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Server | Google Classroom OAuth2 sync | Optional | Missing locally | Not in `render.yaml` | Google Cloud Console |
| `LTI_CLIENT_ID`, `LTI_ISSUER`, `LTI_KEY_ID`, `LTI_PUBLIC_KEY_PEM` / `LTI_PUBLIC_KEY` | Server | IMS LTI 1.3 Advantage launch & JWKS export | If LMS LTI enabled | Missing locally | Not in `render.yaml` | LMS Administrator / Keygen |
| `ALLOW_SIMULATED_TRANSCODE` | Server/Worker | Must remain `"false"` in production | **Yes (`"false"`)** | Unset (`false` in prod) | `"false"` | Security Policy |
| `ALLOW_E2E_SEED`, `ALLOW_E2E_SUPERADMIN`, `ALLOW_DISASTER_RECOVERY_TEST` | Test Only | Staging/local test gates — **NEVER enable in production** | **Forbidden in Prod** | Unset | Must remain unset | QA Runner Only |
| `TEST_MONGODB_URI` | DR Test | Loopback disposable DB for backup/restore DR test | Dev/CI Only | Unset | Never set in prod | Local MongoDB |
| `E2E_ADMIN_*`, `E2E_INSTRUCTOR_*`, `E2E_LEARNER_*`, `E2E_INSTADMIN_*` | QA Runner | Credentials for Playwright E2E runner | CI Staging Only | Missing locally | Never set in prod | Staging CI Secrets |
| `STRICT_RELEASE_GATE` | CI/Gate | Fails `releaseGate.mjs` (exit 1) if E2E credentials missing | Optional | Unset | N/A | CI Runner |
| `VITE_API_URL`, `VITE_APP_NAME`, `VITE_APP_ENV`, `VITE_WS_URL` | Client | Frontend API base URL & Socket endpoint | **Yes** (`VITE_API_URL`) | Configured (`/api`) | Cloudflare Pages env | Cloudflare Pages |
