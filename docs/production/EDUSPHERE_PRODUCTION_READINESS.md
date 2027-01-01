# EduSphere — Production Readiness Assessment

**Current Verdict:** **NOT YET PRODUCTION READY** (Code remediation applied; requires post-edit test re-run + live staging MongoDB Atlas/integration/E2E verification before production traffic switchover.)

## 1. Ready / Implemented
- Centralized marketplace architecture (`PLATFORM_ADMIN`, `INSTRUCTOR`, `STUDENT` — aliases `ADMIN`/`LEARNER` accepted during transition).
- Mandatory separate course approval & publication lifecycle with feedback and re-review trigger.
- Strict 5-factor DB-backed `requireAdmin` guard across all `/api/admin/*` endpoints.
- Balanced double-entry financial ledger in integer minor units + ISO 4217 currency.
- 6-class private/public storage ACLs and HMAC-protected AES-128 HLS DRM key broker.
- Non-destructive `migrateToMarketplace.ts` script with `MigrationRun` & 7 `MigrationException` quarantine classes.
- Unmounted `/api/tenants` and `/api/principal` routes (`404`).

## 2. Mandatory Pre-Launch Blockers
1. **Re-run Full Automated Verification** after the `2027-01-01` remediation edits (`build:server`, `build:client`, Vitest, backend suites — blocked in this session by shell `Access is denied..`).
2. **Execute Live Staging MongoDB Atlas Gates**: `verify:dr`, `migrate:marketplace -- --dry-run` → `--apply --archive-legacy` → `--verify`, `npm run test:integration`, and `npm run test:queue`.
3. **Execute Playwright E2E** (`npm run test:e2e`) against running staging backend + MongoDB + frontend.
4. **Configure Required Production Secrets** (never reuse `JWT_SECRET`): `MONGODB_URI`, `JWT_SECRET` (≥ 32 chars), `PAYOUT_DATA_ENCRYPTION_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `R2_*`, `LIVEKIT_*`, `RESEND_API_KEY`, `GEMINI_API_KEY`, `FRONTEND_URL`, `CORS_ORIGIN`, `CSRF_TRUSTED_ORIGINS`.
5. **Resolve Product Decision (Certificates)**: Confirm whether to restore a dedicated public `/verify/:code` verification UI page (matching Section 7) or keep direct PDF-only download.
6. **Enable Real Email Verification (F-04)**: Switch `isEmailVerified` from `true` to `false` on public signup once `RESEND_API_KEY` is verified in staging/production.
7. **Horizontal Scaling Prerequisites (F-08)**: Move rate limiter, cache pub/sub, and Socket.IO adapter to Redis before running `WEB_CONCURRENCY > 1`.
8. **External Payment Rails**: Keep Stripe Connect and Ethiopian domestic PSPs (Chapa, Telebirr, CBE Birr) explicitly disabled (`501`) until legal, merchant, KYC, and NBE FX approvals are completed.

## 3. Rollback Plan
- Take verified MongoDB Atlas snapshot before Stage B migration (`verify:dr`).
- Abort/rollback on any `--verify` failure, unbalanced `JournalTransaction`, missing certificate snapshot, privilege escalation, or failed auth/enrollment smoke test by restoring the snapshot and reverting Render / Cloudflare Worker release tags.
