# EduSphere Marketplace Transformation — Baseline Test Report (Phase 0)

**Executed:** 2026-12-28  
**Scope:** Pre-transformation baseline verification across backend (`server/`), frontend (`client/`), builds, integration, and E2E suites.

---

## 1. Build & TypeScript Verification

| Target | Command | Status | Exact Output / Failure |
|---|---|---|---|
| Server (`tsc`) | `npm --prefix server run build` | **FAIL (Exit 2)** | `src/routes/assessmentRoutes.ts(1650,1): error TS1005: '}' expected.` (missing closing `}` at line 169 of `evaluateCertificateEligibility`) |
| Client (`tsc && vite build`) | `npm --prefix client run build` | **FAIL (Exit 2)** | `src/components/common/OnboardingGuide.tsx(226,35): error TS18048: 'role' is possibly 'undefined'.` |

---

## 2. Backend Verification Suites

| Suite | Command | Status | Passed / Total | Notes |
|---|---|---|---|---|
| AppSec Adversarial Security | `npm --prefix server run test:security` | **PASS** | `34 / 34` | Does not import `assessmentRoutes.ts` |
| Enterprise Phase 1 Upgrades | `npm --prefix server run test:enterprise` | **PASS** | `12 / 12` | Cache, HLS DRM keys, CDN tokens, search, event bus |
| Full Enterprise Subsystems | `npm --prefix server run test:all` | **PASS** | `13 / 13` | Offline/unit subsystems + bootstrap & role switch checks |
| Phase A MongoDB Schemas & Isolation | `npm --prefix server test` | **PASS** | `8 / 8` | Uses Mongoose model validation & ALS tests |
| Phase B Infrastructure & Storage/Email | `npm --prefix server run test:phase-b` | **PASS** | `22 / 22` | Storage ACLs, email tokens, queue logic, Socket.IO (`FFmpeg on host: NO`) |
| Principal & Role Governance | `node ./server/node_modules/tsx/dist/cli.mjs server/tests/principal_governance.test.ts` | **PASS** | `7 / 7` | Role guard, course approval states, schema boundaries |
| E2E Seeder Safety | `node ./server/node_modules/tsx/dist/cli.mjs server/tests/scripts/seeder_safety.test.ts` | **PASS** | `5 / 5` | Refuses production DB & missing env credentials |
| Multi-Tenant HTTP Integration | `npm --prefix server run test:api` | **FAIL (Exit 1)** | `0 / 61` | Blocked at import by `esbuild TransformError` in `server/src/routes/assessmentRoutes.ts:1649:0` |
| DRM Playback Lifecycle HTTP | `npm --prefix server run test:drm` | **FAIL (Exit 1)** | `0 / 16` | Blocked at import by `esbuild TransformError` in `server/src/routes/assessmentRoutes.ts:1649:0` |
| Live MongoDB Replica Integration | `npm --prefix server run test:integration` | **BLOCKED (Exit 0, 4 Blocked)** | `0 / 4` | `querySrv ECONNREFUSED _mongodb._tcp.cluster0.gf7opul.mongodb.net` |
| Transcode Queue Concurrency | `npm --prefix server run test:queue` | **BLOCKED (Exit 1)** | `0 / 6` | Requires live MongoDB connection |

---

## 3. Frontend Verification Suites

| Suite | Command | Status | Passed / Total | Notes |
|---|---|---|---|---|
| Client Vitest Suites | `npm --prefix client test` | **PASS** | `18 / 18 files`, `90 / 90 tests` | Ran cleanly (`318.86s`); minor non-fatal React test warnings in `Features2To8.test.tsx` (`initial`/`whileInView`/`layoutId`) & `ModernUxUpgrade.test.tsx` (`act(...)`) |
| Playwright Browser E2E (`client/e2e/*.spec.ts`) | `npm --prefix client run test:e2e` | **NOT RUN / BLOCKED** | `0 / 3` | Requires live running app + `E2E_*_PASSWORD` environment variables |
