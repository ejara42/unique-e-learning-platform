# EduSphere — Remediation Roadmap

| Priority | Item | Finding ID | Status |
|---|---|---|---|
| **P0** | Separate course `APPROVED` and `PUBLISHED` lifecycle + add `UNPUBLISHED` / `ARCHIVED` | F-01 | Implemented (awaiting test re-run) |
| **P0** | Auto-trigger `PENDING_REVIEW` on significant edits to `APPROVED`/`PUBLISHED` courses | F-02 | Implemented (awaiting test re-run) |
| **P1** | Remove live `tenantMiddleware`, `INSTITUTION_ADMIN` runtime ACLs, `effectiveTenant` cache partitioning, and `X-Tenant-*` CORS headers | F-03 | Implemented (awaiting test re-run) |
| **P1** | Clean institutional fallback labels in `certificatePdfService.ts` | F-07 | Implemented (awaiting test re-run) |
| **P1** | Re-run full builds, Vitest, and all backend suites (update any legacy test assertions expecting combined `PENDING_REVIEW → PUBLISHED` or `INSTITUTION_ADMIN` access) | F-05 | Blocked by shell `Access is denied..` |
| **P1** | Enable `isEmailVerified: false` + email token dispatch on signup once `RESEND_API_KEY` is live | F-04 | Pending env config |
| **P1** | Read-only Udemy/Coursera public `/verify/:code` shareable credential page + LinkedIn/copy-link actions (no homepage widget) | F-06 | Implemented (awaiting test re-run) |
| **P2** | Gate `/api/transcode/hls/:courseId/:lessonId/master.m3u8` behind auth/playback token | F-09 | Backlog |
| **P2** | Allow course owner/admin to preview encrypted HLS on unpublished courses | F-11 | Implemented (awaiting test re-run) |
| **P2** | Enforce `accountStatus` (`SUSPENDED`/`DISABLED`) in HMAC playback-token branch of `mediaRoutes.ts` | F-12 | Implemented (awaiting test re-run) |
| **P2** | Move rate limiter, cache invalidation, and Socket.IO adapter to Redis for `WEB_CONCURRENCY > 1` | F-08 | Backlog |
| **P2** | Run live staging Atlas `verify:dr`, `migrate:marketplace`, `test:integration`, `test:queue`, and Playwright `test:e2e` | F-05 | Pending staging env |
| **P3** | Remove dead tenant/principal Zod validation schemas after Stage D contraction | F-10 | Backlog |
| **P3** | Add Learning Paths, coding/matching/rubric assessments, and language/duration catalog filter chips | Benchmark | Backlog |
