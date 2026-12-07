# EduSphere Performance, Database & Scalability Report

**Measurement Scope:** Live staging MongoDB Atlas cluster (`edusphere_staging`), compiled backend (`server/dist/server.js`) booted against `edusphere_staging` on port `5099` (`task-778`), and Vite 6 production build analysis (`task-755`).

---

## 1. Observed HTTP API Latency Benchmarks (`15` Samples per Endpoint)

| Endpoint | HTTP Status | Cache State | Min (ms) | p50 (ms) | p95 (ms) | Max (ms) | Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `GET /healthz` | `200` | N/A | 1.43 | **1.89** | **2.84** | 2.84 | Non-blocking event loop probe. |
| `GET /api/courses` (`10` courses) | `200` | Warm (`MISS` on first read) | 1.88 | **2.16** | **3.21** | 3.21 | Indexed query + in-memory cache service. |
| `GET /api/search/courses?q=cloud` | `200` | N/A | 2.32 | **3.24** | **1063.79** | 1063.79 | Cold search warm-up tail on initial query; subsequent steady calls <= 3.3ms. |
| `GET /api/interoperability/jwks` | `200` | Cached JWK | 1.24 | **1.45** | **45.58** | 45.58 | Cold RSA key export once; cached in `cachedLtiPublicJwk` afterward. |

### Startup & Readiness Timing Behavior
- On cold boot (`node dist/server.js`), Express binds `/healthz` immediately while `connectMongoDB()` connects asynchronously to Atlas.
- **Measured Observation:** Calling `/api/health/ready` within the first `~300ms` returned `503 NOT_READY` until Atlas TLS handshake completed (`~1.5s`), after which `/api/health/ready` returned `200 READY`. Load balancers/orchestrators using `/api/health/ready` should configure an initial readiness delay (`initialDelaySeconds >= 5`).

---

## 2. Database Query Efficiency & Index Audit (`MongoDB Atlas`)

Verified across **27 collections** on `edusphere_staging` (`explain('executionStats')` read-only checks):

| Collection & Query Pattern | Winning Plan / Index Used | Time (ms) | Keys Examined | Docs Examined | Docs Returned |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `courses`: `{ tenantId: null, isPublished: true }` | `FETCH` <- `IXSCAN` (`tenantId_1_isPublished_1`) | **0** | 3 | 3 | 3 |
| `enrollments`: `{ learnerId, status: 'ACTIVE' }` | `FETCH` <- `IXSCAN` (`learnerId_1_status_1`) | **0** | 0 | 0 | 0 |
| `certificates`: `{ $or: [{ id }, { certificateNumber }] }` | `SUBPLAN` (uses `id_1` & `certificateNumber_1` unique indexes) | **0** | 0 | 0 | 0 |

### Database Performance Fixes Applied During Audit
1. **Eliminated N+1 Queries on `GET /api/courses/my-courses` (`server/src/routes/courseRoutes.ts`):**
   - Previously invoked `repo.getCourseById(enr.courseId)` and `CertificateModel.findOne(...)` inside `enrollments.map(...)` (up to `2N` sequential DB round-trips).
   - Replaced with two batched `$in` queries (`CourseModel.find({ id: { $in: courseIds } })` and `CertificateModel.find({ courseId: { $in: missingCertCourseIds }, learnerId, status: 'VALID' })`), verified at **`0` `getCourseById` lookups** in `multi_tenant_http.test.ts` Test 49.
2. **Eliminated Unbounded Collection Scan in `PATCH /api/certificates/:id/revoke` (`server/src/routes/certificateRoutes.ts`):**
   - Previously fell back to `repo.getCertificates()` (fetching all certificates across every tenant into Node heap) when looking up by internal UUID `id`.
   - Replaced with bounded indexed `$or` query `CertificateModel.findOne({ $or: [{ id: targetId }, { certificateNumber: targetId }] })`.
3. **Added Tenant AI Token Quota Ledger (`server/src/models/index.ts`):**
   - Added `AiTokenUsageSchema` with unique compound index `{ tenantId: 1, monthKey: 1 }` and atomic `$inc` updates (`tokensUsed`, `requestCount`) so monthly AI quotas do not require aggregating `AuditLog`.

---

## 3. Frontend Production Bundle & Code-Splitting Performance

Observed from `npm --prefix client run build` (`vite v6.4.5`):
- **Total Build Time:** `30.00s` transform/bundle (`52.26s` incl. `tsc` in release gate).
- **Bundle Size Optimization Implemented:** Moving `hls.js` from static top-level import to dynamic on-demand `import('hls.js')` inside `LessonPlayerPage.tsx` reduced `LessonPlayerPage` chunk size by **90%**:
  - Before optimization (`task-698`): `LessonPlayerPage-BZliGu4X.js` = **`629.13 kB`** (`194.86 kB` gzip) — exceeded Vite's 500 kB warning on every lesson open.
  - After lazy dynamic split (`task-755`): `LessonPlayerPage-D60ZQhy9.js` = **`62.22 kB`** (`10.14 kB` gzip), while `hls-BtDohxgG.js` (`599.06 kB`, `187.06 kB` gzip) loads **only** when a learner plays an `.m3u8` adaptive stream.
- **Main Entry & Core Vendor Chunks:**
  - `index.css`: `93.35 kB` (`15.56 kB` gzip)
  - `index.js`: `316.86 kB` (`73.38 kB` gzip)
  - `vendor-react`: `379.48 kB` (`118.14 kB` gzip)
  - `vendor-motion`: `150.68 kB` (`51.75 kB` gzip)
  - `TeacherCourseStudio`: `242.76 kB` (`38.84 kB` gzip)

---

## 4. Scalability Bottlenecks & Operational Limits

1. **In-Memory Rate Limiter & Cache Fallback Without Redis:** Because `REDIS_URL` currently fails DNS (`ENOTFOUND`), `cacheService` operates process-locally and `createWindowRateLimiter` in `server.ts` stores IP buckets in a per-process `Map`. Scaling API web instances beyond `1` replica without live Redis reduces cache coherence and multiplies effective rate-limit thresholds (`20` -> `20 * N`).
2. **Direct Disk/Mongo Upload Fallback Without Cloudflare R2:** While Multer caps direct uploads at `50 MB` in memory (`storageRoutes.ts`), omitting `R2_*` stores files in fallback storage rather than zero-egress R2 presigned uploads (`PUT`), increasing API heap pressure under concurrent uploads.
3. **FFmpeg Worker Scaling:** Heavy video transcoding is cleanly decoupled to `edusphere-transcode-worker` (`Dockerfile.worker`) using Mongo lease locks (`activeLockKey`). Horizontal scaling simply requires running additional worker replicas backed by Redis + R2.
4. **Pagination on Admin Enrollments (`adminRoutes.ts`):** `GET /api/admin/enrollments` enforces `.limit(200)`. Larger university deployments (>200 filtered enrollments) will need cursor/page query parameters added to `adminRoutes.ts` and `OrgUsersEnrollmentsPanel.tsx`.
