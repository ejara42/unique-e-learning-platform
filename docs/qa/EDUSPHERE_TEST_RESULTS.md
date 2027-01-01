# EduSphere — Test Results Ledger

**Last Verified Full Run:** Commit `c508886` (prior session, 2026-12-29)
**Current Session (`2027-01-01`) Shell Status:** `run_command` returned `Access is denied..` for both sandboxed and unsandboxed PowerShell commands after server restart. No tests were re-executed after the `2027-01-01` remediation edits; they **must** be re-run before committing or deploying!

---

## 1. Last Verified Automated Run (Baseline `c508886`)

- `npm --prefix server run build` (`tsc`): **PASS** (`exit 0`)
- `npm --prefix client run build` (`tsc && vite build`): **PASS** (`exit 0`, 2,533 modules)
- Client Vitest (`npm test` inside `client/`): **21/21 files, 94/94 tests PASS**
- Backend Sequential Suites: **22/22 suites, 250/250 tests PASS (0 failed)**:
  - `phase11_migration` (5/5), `phase9_admin_console` (6/6), `phase8_live_ai_sockets` (3/3), `phase7_commerce_ledger_payouts` (7/7), `phase6_assessments_storage_certs` (5/5), `phase5_instructor_studio` (5/5), `phase4_discovery_learning` (5/5), `phase3_stage5_lifecycle_e2e` (3/3), `phase3_stage4_learner_selfdealing` (3/3), `phase3_stage3_moderation` (4/4), `phase3_stage2_categories_repo` (7/7), `phase3_stage1_foundation` (8/8), `phase2_identity_onboarding` (11/11), `seeder_safety` (5/5), `multi_tenant_http` (61/61), `production_security_suite` (34/34), `full_enterprise_suite` (13/13), `phase_b_infrastructure` (22/22), `enterprise_phase1_upgrades` (12/12), `drm_playback_lifecycle` (16/16), `phase_a_mongodb` (8/8), `principal_governance` (7/7).

## 2. Not Executed / Blocked

| Check | Status | Reason |
|---|---|---|
| Post-`2027-01-01` remediation re-run (`build:all`, Vitest, backend suites) | **PENDING** | `run_command` blocked with `Access is denied..` in current workspace session. Test assertions updated in `AdminDashboard.test.tsx`, `phase9_admin_console.test.ts`, `phase3_stage3_moderation.test.ts`, `phase3_stage5_lifecycle_e2e.test.ts`, and `multi_tenant_http.test.ts` (Tests 26 & 29), plus `mediaRoutes.ts` Branch 2 `accountStatus` security fix applied. |
| `npm run test:integration` | **BLOCKED (Offline)** | Requires reachable MongoDB replica set |
| `npm run test:queue` | **BLOCKED (Offline)** | Requires reachable MongoDB replica set |
| `npm run test:e2e` (Playwright) | **NOT RUN** | Requires live backend + MongoDB + frontend server |
| `npm --prefix server run verify:dr` | **NOT RUN** | Requires staging MongoDB Atlas |
| `npm --prefix server run migrate:marketplace -- --dry-run / --apply / --verify` | **NOT RUN** | Requires staging MongoDB Atlas |
