# EduSphere — Target Centralized Marketplace Architecture

**Product Model:** Centralized Online Learning Marketplace (single platform catalog, zero multi-tenancy)
**Core Roles:** `PLATFORM_ADMIN` (legacy alias `ADMIN`), `INSTRUCTOR`, `STUDENT` (legacy alias `LEARNER`)

---

## 1. Modular-Monolith Domain Boundaries

```text
EduSphere API (Express + TypeScript Modular Monolith)
├── Identity & Access          (authRoutes, middleware/auth.ts — JWT, CSRF, tokenVersion, requireAdmin)
├── User & Instructor Ops      (instructorRoutes, adminRoutes — InstructorApplication approval)
├── Course & Moderation        (courseRoutes, categoryRoutes, adminRoutes — DRAFT → PENDING_REVIEW → APPROVED → PUBLISHED)
├── Discovery & Search         (courseRoutes, searchRoutes, searchService — MongoDB $facet + indexes)
├── Enrollment & Learning      (courseRoutes, lesson progress, sequential quiz gates)
├── Commerce & Ledger          (paymentRoutes, orderRoutes, refundRoutes, paymentService, ledgerService)
├── Assessments & Grading      (assessmentRoutes, examImportService — timed attempts, anti-cheat, import)
├── Certificates               (certificateRoutes, certificatePdfService — SHA-256 hash, PDFKit, revocation)
├── Media & Storage            (storageRoutes, storageService, mediaRoutes, transcodeWorker — 6-class ACLs, AES-128 HLS)
├── Live Classrooms & Comms    (liveRoutes, livekitService, socketService, notificationRoutes)
├── AI Assistance              (aiRoutes, aiService — server-side Gemini, userId+monthKey quota)
└── Support & Compliance       (supportRoutes, adminRoutes — tickets, audit logs, migration exceptions)
```

---

## 2. Authorization Model

1. **Public signup (`POST /api/auth/register`)** strictly creates standard learner accounts; privileged roles (`PLATFORM_ADMIN`, `ADMIN`, `INSTRUCTOR`, `INSTITUTION_ADMIN`) are rejected server-side.
2. **Instructor onboarding**: learners apply via `POST /api/instructors/apply`; `PLATFORM_ADMIN` approves/rejects with audit logging; approval adds `INSTRUCTOR` without removing `LEARNER`/`STUDENT`.
3. **Authoritative Admin Guard (`requireAdmin`)**: verifies 5 factors directly from persisted DB state (`accountStatus === 'ACTIVE'`, `tokenVersion` match, `globalRole === 'PLATFORM_SUPERADMIN'`, `authorizedRoles` includes admin, `activeRole` is admin).
4. **Course Ownership**: strictly `course.instructorId === req.user.id` or verified `PLATFORM_ADMIN` (never tenant/institution membership).
5. **No Runtime Multi-Tenancy**: `tenantMiddleware`, `INSTITUTION_ADMIN` ACLs, `INSTITUTION_RESTRICTED` visibility gates, and `X-Tenant-*` headers are excluded from active runtime paths.

---

## 3. Course Approval & Publication Separation

```text
DRAFT ──submit-review──► PENDING_REVIEW ──admin approve──► APPROVED ──publish──► PUBLISHED
  ▲                            │                                                    │
  │                            ├──admin reject (feedback ≥ 5 chars)──► REJECTED     │
  │                            └── (resubmit after edits) ──────────────────────────┤
  │                                                                                 ▼
  └──────────── significant edit on APPROVED/PUBLISHED triggers re-review ──────────┘
                                                                          │
                                           UNPUBLISHED ◄──unpublish───────┤
                                           SUSPENDED   ◄──admin suspend───┤ (feedback ≥ 5 chars)
                                           ARCHIVED    ◄──archive─────────┘
```

- **Approval (`APPROVED`)** and **Publication (`PUBLISHED`)** are strictly separate operations.
- Only `PLATFORM_ADMIN` can approve, reject, or suspend courses.
- Significant instructor edits to `APPROVED` or `PUBLISHED` courses automatically revert the course to `PENDING_REVIEW` (`isPublished: false`) and log `COURSE_RE_REVIEW_TRIGGERED`.
