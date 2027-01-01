# EduSphere — QA Strategy & Test Matrix

## 1. Test Pyramid

1. **Unit & Schema Tests**: Pricing minor-unit validation, Zod strict schemas, ledger balance invariants (`SUM(DEBITS) === SUM(CREDITS)`), AES-256-GCM AAD bank encryption, migration quarantine logic.
2. **HTTP / Integration Tests (Mocked DB & Live Staging)**: Auth & `requireAdmin` 5-factor guard, `LEARNER`-only registration, instructor application review, separate course `APPROVE` vs `PUBLISH` lifecycle, significant-edit re-review trigger, self-enrollment/self-review/self-checkout barriers, Stripe raw-body webhook signature + idempotency, 6-class storage ACLs, HLS DRM key broker.
3. **Frontend Component & Workflow Tests (Vitest + RTL)**: Landing, catalog discovery, course detail, learner dashboard, my courses, instructor studio, marketplace admin console, role guard, i18n, auth forms.
4. **End-to-End Browser Tests (Playwright — Live Staging Required)**:
   - **Instructor Journey**: Register → apply → admin approve → create course → upload content → submit → admin reject with remarks → correct → resubmit → admin approve → publish.
   - **Learner Journey**: Register → discover → purchase/enroll → complete lessons → pass assessment → receive certificate PDF.
   - **Admin Journey**: Login → approve instructor → approve/reject/suspend course → inspect orders/refunds/payouts → audit logs.
   - **Security Journey**: IDOR across instructors, self-approval blocked, unapproved/pending/rejected courses not purchasable, failed payment grants no enrollment, duplicate webhook idempotent, suspended user token rejected.

## 2. Release Gate Criteria

- Zero failing assertions across `build:server`, `build:client`, Vitest, and all backend suites.
- Zero skipped assertions in mandatory suites.
- Live staging MongoDB replica-set tests (`test:integration`, `test:queue`), `verify:dr`, `migrate:marketplace -- --verify`, and Playwright `test:e2e` pass before production cutover.
