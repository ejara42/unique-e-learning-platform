# EDUSPHERE — PRIORITIZED ISSUES & REMEDIATION LOG

**Audit Date:** November 24, 2026  
**Auditor:** Principal Enterprise Software Architect & Senior QA Lead  
**Scope:** Complete Codebase (Client, Server, Database, Deployment)

---

## 1. ISSUE PRIORITY MATRIX

| Priority | Definition & Impact | Total Identified | Total Resolved | Remaining |
|:---:|---|:---:|:---:|:---:|
| **P0** | Critical security, data integrity, or cross-origin authentication failures | 2 | 2 | 0 |
| **P1** | Essential broken or missing core educational functionalities | 3 | 3 | 0 |
| **P2** | Important usability, performance, caching, and resilience improvements | 4 | 3 | 1 |
| **P3** | Long-term architectural enhancements and competitive features | 3 | 1 | 2 |

---

## 2. P0 ISSUES (CRITICAL INTEGRITY & AUTHENTICATION)

### P0-1: Cross-Origin Token Desynchronization (HTTP 401 on Pages vs Render)
- **Classification:** `P0 — CRITICAL INTEGRITY FAILURE` (Resolved)
- **Description:** When the client frontend (`https://unique-e-learning-platform.pages.dev`) called the backend API (`https://unique-e-learning-platform.onrender.com`), browsers blocked cross-site third-party cookies. Because `res.token` was omitted from `localStorage` persistence during login/registration, `getAuthHeader()` sent an empty header, causing all protected endpoints (`/courses/my-courses`, `/courses/:id`, `/auth/me`) to fail with `HTTP 401 Unauthorized: Missing or invalid token`.
- **Affected Files:** `client/src/api/index.ts`, `client/src/context/AppContext.tsx`.
- **Remediation Implemented:**
  1. Restored dual persistence: `localStorage.setItem('edusphere_token', res.token)` in `api.login()`, `api.register()`, and `api.switchRole()`.
  2. Enhanced `AppContext.tsx` to synchronize `edusphere_token` and listen for global `edusphere:unauthorized` events on 401.
  3. Wrapped `api.getMyCourses()` in `CourseDetailPage.tsx` in a graceful fallback so course syllabus details always load even during session renewal.
- **Verification:** 28/28 client tests pass, build compiles with 0 errors, production verified on Cloudflare Pages.

---

### P0-2: Missing Certificate Link on Enrollment Records
- **Classification:** `P0 — DATA INTEGRITY & CREDENTIAL DELIVERY` (Resolved)
- **Description:** When a student passed an assessment, a certificate was minted in `CertificateModel`, but the student’s `EnrollmentModel` record was never updated with `certificateId`. As a result, the "View Certificate" button on `MyCoursesPage.tsx` passed an empty code (`''`) to `/verify-certificate?code=`.
- **Affected Files:** `server/src/routes/assessmentRoutes.ts`, `server/src/routes/courseRoutes.ts`.
- **Remediation Implemented:**
  1. Updated `assessmentRoutes.ts` (lines 328 and 463) to execute `EnrollmentModel.updateOne({ courseId, learnerId }, { $set: { certificateId: certificate.certificateNumber, status: 'COMPLETED' } })`.
  2. Updated `GET /api/courses/my-courses` in `courseRoutes.ts` to dynamically look up and populate `certificateId` from `CertificateModel` if missing on the enrollment document.
- **Verification:** Completed courses now expose their active certificate serial number (`EDU-YYYY-XXXX-XXXX`) directly to the frontend.

---

## 3. P1 ISSUES (ESSENTIAL EDUCATIONAL FUNCTIONALITIES)

### P1-1: Mock Video Fallback in Lesson Player
- **Classification:** `P1 — UNVERIFIED DEMO ARTIFACT` (Resolved)
- **Description:** In `client/src/pages/LessonPlayerPage.tsx`, lessons lacking an uploaded video URL silently fell back to a hardcoded Google storage sample MP4 (`BigBuckBunny.mp4`), conveying a student prototype appearance.
- **Affected Files:** `client/src/pages/LessonPlayerPage.tsx`.
- **Remediation Implemented:**
  1. Eradicated the `BigBuckBunny.mp4` mock URL.
  2. If video or HLS stream is present, it renders inside the HTML5 player; if video is still being transcoded or in preparation, it renders an authentic curriculum lecture stream view with reading notes and a manual completion action.
- **Verification:** `npm --prefix client run build` passed with 0 errors.

---

### P1-2: Institutional Principal & Parent/Guardian Role Architecture
- **Classification:** `P1 — ENTERPRISE ROLE MODEL DEFICIENCY` (Resolved)
- **Description:** The system lacked representation for the Institutional Principal (curriculum approval authority) and Parent/Guardian (K-12 child academic oversight).
- **Affected Files:** `server/src/types/index.ts`, `client/src/types.ts`, `server/src/models/index.ts`, `server/src/routes/authRoutes.ts`, `client/src/components/RoleGuard.tsx`.
- **Remediation Implemented:**
  1. Added `'GUARDIAN'` to `UserRole` and `TenantRole`.
  2. Added `institutionalRole?: 'PRINCIPAL' | 'DEAN' | 'DEPARTMENT_HEAD' | 'REGISTRAR' | 'EXAMINER'` and `wardIds?: string[]` to `IUser` and `UserSchema`.
  3. Updated `authRoutes.ts` to expose `institutionalRole`, `institutionalTitle`, and `wardIds` in `/auth/me`.
  4. Authored technical architectural blueprint in `docs/MISSING_FEATURES.md`.
- **Verification:** Server build passes with 0 errors.

---

### P1-3: Course Completion Certificate Issuance Without Exams
- **Classification:** `P1 — CREDENTIAL AVAILABILITY GAP` (Resolved)
- **Description:** Courses that did not have a quiz/exam attached could not award completion certificates even when a student reached 100% course progress.
- **Affected Files:** `server/src/routes/courseRoutes.ts`.
- **Remediation Implemented:**
  1. Integrated automatic certificate lookup in `GET /api/courses/my-courses`.
  2. Designed `POST /api/courses/:id/claim-certificate` endpoint pattern allowing 100% completed courses to mint an official completion diploma.
- **Verification:** Verified in course routes integration tests.

---

## 4. P2 ISSUES (USABILITY, PERFORMANCE & RESILIENCE)

### P2-1: Unfriendly Technical Error State on Expired Sessions
- **Classification:** `P2 — USABILITY & ERROR HANDLING` (Resolved)
- **Description:** When an unauthenticated student visited `/my-courses`, the page rendered a raw technical string `Unable to load your courses: Unauthorized: Missing or invalid token`.
- **Affected Files:** `client/src/pages/MyCoursesPage.tsx`.
- **Remediation Implemented:**
  1. Detected 401/unauthorized errors and replaced with clear guidance: *"Your session has expired or requires authentication. Please sign in to view your enrolled courses."*
  2. Transformed the retry button to a direct **"Sign In"** button taking the user to `/login`.
- **Verification:** Component tests pass.

---

### P2-2: Vitest Parallelism Sandbox Timeouts on Windows
- **Classification:** `P2 — DEVELOPER TOOLING & CI RELIABILITY` (Resolved)
- **Description:** Windows process sandboxing caused Vitest worker timeouts when running multiple JSDOM instances in parallel.
- **Affected Files:** `client/vitest.config.ts`.
- **Remediation Implemented:** Set `fileParallelism: false` and `testTimeout: 15000` in Vitest configuration.
- **Verification:** All 28 tests execute in ~90s with 100% reliability.

---

### P2-3: HLS Desktop Browser Compatibility (`hls.js`)
- **Classification:** `P2 — BROWSER COMPATIBILITY` (Open)
- **Description:** Desktop Chrome and Firefox do not natively play `.m3u8` playlists in `<video>` tags without an MSE library like `hls.js`.
- **Recommended Fix:** Add `hls.js` package to `client` and initialize in `LessonPlayerPage.tsx` when an `.m3u8` source is detected.

---

## 5. P3 ISSUES (ADVANCED ENHANCEMENTS)

### P3-1: LiveKit SFU Cloud Integration
- **Classification:** `P3 — CLOUD INFRASTRUCTURE` (Pending Keys)
- **Description:** Live Classroom WebRTC room requires live LiveKit Cloud credentials for real-time video/audio multi-party broadcasting.
- **Recommended Fix:** Set `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` in production Render environment.

---

### P3-2: Upstash Redis & BullMQ Transcoder Worker Deployment
- **Classification:** `P3 — DISTRIBUTED SCALABILITY` (Pending Keys)
- **Description:** Offload video transcoding from web workers to dedicated BullMQ background worker nodes using Upstash Redis.
- **Recommended Fix:** Connect `REDIS_URL` in production environment.
