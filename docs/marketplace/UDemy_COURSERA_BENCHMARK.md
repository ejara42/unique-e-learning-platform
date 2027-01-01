# EduSphere — Udemy & Coursera Product Quality Benchmark

| Capability | Benchmark Standard | Current EduSphere State | Priority Gap |
|---|---|---|---|
| **Marketplace Discovery** | Category browsing, faceted search, ratings, pricing, language/duration filters | Category taxonomy, search `$facet`, rating/price/level filters, quick syllabus preview | Add language & duration filter UI chips |
| **Course Quality Gate** | Mandatory review, separate approval & publication, re-review on major changes | Enforced via remediation (`DRAFT → PENDING_REVIEW → APPROVED → PUBLISHED`, `UNPUBLISHED`/`SUSPENDED`/`ARCHIVED`, auto re-review on significant edits) | Re-verify via integration & E2E tests |
| **Instructor Studio** | 5-step wizard, curriculum builder, preview, analytics, earnings, payout requests | 5-step studio, analytics, live/announcements, earnings/payout panel | Add inline re-review warning banner on edit |
| **Commerce & Financial Integrity** | Server-side pricing, idempotent webhooks, refunds, double-entry ledger, payouts | Stripe Checkout + raw-body webhook + balanced `JournalTransaction` + two-step manual payout | Local PSPs (Chapa/Telebirr/CBE Birr) & Stripe Connect pending merchant onboarding |
| **Structured Learning** | Progress tracking, prerequisites, mandatory quizzes, downloadable resources | Lesson progress, mandatory chapter quiz locks, HLS video + docs + AI tutor | Add learning paths (multi-course ordering) |
| **Assessments** | MCQ/T-F/Short/Essay, timers, anti-cheat, auto/manual grading, import | All four core types + `.xlsx`/`.csv` import + timers + telemetry + manual grading | Add coding, matching, fill-in-blank, file submission, rubrics |
| **Certificates** | Unique ID, PDF export, revocation, public verification page | SHA-256 hash, A4 PDFKit export, admin revocation, backend `/verify/:code` JSON API | Confirm with owner whether to restore frontend `/verify/:code` page |
| **Localization & Accessibility** | Responsive `320px–1920px`, keyboard tabs, 5 languages, light/dark themes | React + Tailwind + 5 languages (`en`, `am`, `om`, `ar`, `fr`) + theme toggle | Complete screen-reader/axe browser pass |
