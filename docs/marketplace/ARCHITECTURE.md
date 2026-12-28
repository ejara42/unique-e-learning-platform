# EduSphere — Unified Online Learning Marketplace Target Architecture

**Phase:** Phase 1 — Target Architecture & Migration Design  
**System Style:** Modular Monolith (React 18 + Express + TypeScript + MongoDB/Mongoose + Socket.IO + Cloudflare R2 + Stripe + Gemini + LiveKit + FFmpeg Worker)  
**Design Goal:** Transform EduSphere from a multi-tenant institutional LMS into a unified Udemy/Coursera-style online learning marketplace (*Learn. Teach. Grow.*) while preserving existing verified media, assessment, certificate, live classroom, and AI capabilities.

---

## 1. Architectural Strategy: Modular Monolith

EduSphere retains a **Modular Monolith** deployed as two coordinated runtime processes from the existing repository:

1. **API & Real-Time Gateway (`edusphere-api` in `render.yaml`)**: Express 4 + Socket.IO HTTP/WebSocket server handling authentication, catalog discovery, enrollment, commerce/webhooks, assessments, certificates, AI tutor, LiveKit tokens, storage signing, and admin operations.
2. **Media Transcoding Worker (`edusphere-transcode-worker` in `Dockerfile.worker`)**: Node.js worker with `ffmpeg` and `ffprobe` polling the durable MongoDB FIFO `TranscodeJob` queue with lease locks, producing AES-128 encrypted multi-bitrate HLS streams (`1080p`, `720p`, `480p`, `360p`) to Cloudflare R2.
3. **Frontend SPA (`client/`, Cloudflare Workers Assets)**: React 18 + Vite + TypeScript + Tailwind CSS + TanStack Query + Framer Motion application consuming the REST API and Socket.IO WebSocket channel.

**Why Not Microservices?**  
Current codebase invariants (shared `User`/`Course`/`Enrollment`/`Assessment`/`Certificate` integrity, transactional webhook idempotency, unified `AuditLog` & `OutboxEvent` persistence, single MongoDB Atlas cluster, and 2-container Render/Docker topology) are cleanly served by strict **domain module boundaries** inside a modular monolith without distributed transaction overhead or network RPC latency.

---

## 2. Target Architecture Diagram

```mermaid
flowchart TD
  subgraph Client["Frontend SPA (React 18 + Vite + Tailwind)"]
    Pub["Public Discovery (Landing, Catalog, Course Detail, About, Contact, Verify)"]
    Learn["Learner Experience (Dashboard, My Courses, Lesson Player, Exam Player, Live Classroom, Certificates, Orders)"]
    Inst["Instructor Studio (Course Builder, Curriculum, Exam Builder, Live Host, Earnings & Payouts)"]
    AdminUI["Marketplace Admin Console (Users, Instructors, Course Moderation, Orders/Refunds, Payouts, Support, Audits)"]
  end

  subgraph Edge["HTTP / WebSocket Edge Middleware (Express 4 + Socket.IO)"]
    SecHeaders["Security Headers + Request ID + CORS + mongoSanitize"]
    RateLimit["Window Rate Limiter (Memory default / Redis store for multi-replica)"]
    AuthMW["JWT + Cookie Session + CSRF + tokenVersion Check"]
    ZodMW["Strict Zod Validation (.strict schemas)"]
  end

  subgraph Modules["Backend Domain Modules (server/src/modules & services)"]
    IAM["Auth & Identity Module (ADMIN, INSTRUCTOR, LEARNER + Dual-Role Switch)"]
    Catalog["Catalog & Discovery Module (Courses, Categories, Reviews, Search)"]
    LearnMod["Learning & Interop Module (Enrollments, Progress, SCORM, LTI 1.3)"]
    Assess["Assessment & Proctoring Module (Quizzes, Timed Attempts, Grading, Import)"]
    Cert["Credentials Module (PDFKit A4, QR, SHA-256 Verify, Snapshot Retention)"]
    Commerce["Commerce & Ledger Module (Orders, OrderItems, Transactions, Refunds, InstructorBalance, LedgerEntry, Payouts)"]
    Media["Media & Storage Module (R2 SigV4 / Fallback, HLS Playback HMAC, AES-128 Keys)"]
    LiveAI["Live & AI Module (LiveKit Tokens, Socket.IO Classrooms, Gemini Tutor & Quiz Gen)"]
    AdminMod["Marketplace Admin & Support Module (Moderation, Reconciliation, Payouts, Support, Audits)"]
    EventBus["Domain EventBus + Transactional Outbox + Notifications"]
  end

  subgraph Infra["Persistence & External Providers"]
    Mongo[("MongoDB Atlas (Mongoose 8.x + Change Streams + Transcode FIFO Queue)")]
    Redis[("Redis (Optional single-node / Required for multi-replica rate-limit & Socket.IO adapter)")]
    R2["Cloudflare R2 (S3 SigV4 Object Storage + Public/Signed Media)"]
    Stripe["Stripe Checkout + Signed Webhooks"]
    Gemini["Google Gemini API (@google/genai)"]
    LiveKit["LiveKit WebRTC SFU"]
    Resend["Resend Transactional Email"]
    Worker["FFmpeg Transcode Worker (Dockerfile.worker)"]
  end

  Pub & Learn & Inst & AdminUI -->|"HTTPS REST + WSS Socket.IO"| SecHeaders
  SecHeaders --> RateLimit --> AuthMW --> ZodMW --> Modules

  IAM & Catalog & LearnMod & Assess & Cert & Commerce & AdminMod & EventBus --> Mongo
  Media --> Mongo
  Media --> R2
  RateLimit -.->|"Multi-instance state"| Redis
  LiveAI --> LiveKit
  LiveAI --> Gemini
  Commerce --> Stripe
  IAM --> Resend
  Worker -->|"Poll lease jobs & write DRM keys"| Mongo
  Worker -->|"Upload HLS segments & manifests"| R2
```

---

## 3. Target Module Directory Structure

This logical target layout refactors existing `server/src/` and `client/src/` files into clean domain boundaries during Phases 2–11 without breaking deployment entrypoints (`dist/server.js`, `dist/worker/transcodeWorker.js`):

```text
server/src/
├── config/
│   └── index.ts                  # Validated env config (JWT, CORS, CSRF, Stripe, R2, Gemini, Redis, Fee bps)
├── core/
│   ├── errors/index.ts           # DatabaseUnavailableError, Domain errors
│   ├── middleware/
│   │   ├── auth.ts               # Cookie/Bearer JWT, CSRF HMAC, tokenVersion, requireRole('ADMIN'|'INSTRUCTOR'|'LEARNER')
│   │   ├── mongoSanitize.ts      # OWASP A03 NoSQL operator stripping
│   │   ├── rateLimit.ts          # Window limiter (in-memory + optional Redis adapter)
│   │   └── validate.ts           # Strict Zod body/params/query validation
│   ├── db/
│   │   ├── mongoConnection.ts    # Fail-closed connection manager
│   │   └── index.ts              # Shared query helpers & repository boundaries
│   ├── cache/
│   │   ├── cacheService.ts       # Tag-based cache-aside (local + optional Redis pub/sub)
│   │   └── mongoChangeStreamWatcher.ts # Watches Course & Certificate collections (Tenant watcher removed)
│   └── events/
│       ├── eventBus.ts           # Outbox-backed event dispatch
│       └── subscribers/          # Course, Enrollment, Order/Refund, Notification subscribers
├── modules/
│   ├── auth/                     # Users, Sessions, Password Reset, Email Verify, Dual-Role Switch
│   ├── catalog/                  # Courses, Categories, Reviews, Announcements, MongoDB Faceted Search
│   ├── enrollment/               # Free/Paid Enrollments, Atomic Progress, Interoperability (SCORM/LTI)
│   ├── assessments/              # Exam Builder, Importer (.xlsx/.csv), Timed Attempts, Grading, Telemetry
│   ├── certificates/             # Issuance Eligibility, Snapshot-safe PDFKit Renderer, SHA-256 Verify
│   ├── commerce/                 # Orders, OrderItems, Transactions, Stripe Webhooks, Refunds, Balance, Ledger, Payouts
│   ├── media/                    # StorageService (R2/Managed DB/Disk), Transcode API, CDN HMAC Playback, AES-128 Key Broker
│   ├── live/                     # LiveSessions, LiveKit Token Minting, Socket.IO Classroom Sync
│   ├── ai/                       # Gemini Socratic Tutor & Quiz Generator, User/Plan Quota Tracking
│   └── admin/                    # Marketplace Moderation, User/Instructor Management, Financial Ops, Support, Audit Logs
├── worker/
│   └── transcodeWorker.ts        # Standalone FFmpeg HLS + AES-128 worker
└── server.ts                     # Express + Socket.IO composition root

client/src/
├── api/                          # Typed domain API clients (auth, catalog, commerce, instructor, admin, media)
├── context/
│   ├── AppContext.tsx            # User session, role switch, theme, i18n, navigation (activeTenant removed)
│   └── SocketContext.tsx         # Authenticated Socket.IO notification & classroom listener
├── components/
│   ├── layout/                   # Marketplace Header, Footer, Sidebar, RoleGuard, CommandPalette
│   ├── catalog/                  # CourseCatalog, CourseCard, SyllabusPreview, CategoryBar
│   ├── commerce/                 # CheckoutSummaryModal, OrderReceiptCard, RefundRequestModal
│   ├── instructor/               # CourseBuilderWizard, ExamQuestionBuilder, ExamImportModal, EarningsPayoutPanel
│   ├── learning/                 # LessonPlayer, HlsVideoPlayer, AiTutorPanel, CertificateShowcase
│   ├── admin/                    # MarketplaceAdminTabs (Moderation, Users, Orders, Refunds, Payouts, Support, Audits)
│   └── ui/                       # Shared design system primitives (Button, Card, Table, Tabs, Modal, Skeleton, etc.)
└── pages/
    ├── public/                   # LandingPage, CourseCatalogPage, CourseDetailPage, AboutPage, ContactPage, CertificateVerifyPage, AuthPage
    ├── learner/                  # LearnerDashboard, MyCoursesPage, LessonPlayerPage, AssessmentExamPlayer, OrdersReceiptsPage
    ├── instructor/               # TeacherCourseStudio (Curriculum, Assessments, Live, Revenue/Payouts)
    ├── live/                     # LiveClassroomPage
    └── admin/                    # AdminDashboard (Marketplace Operations & Financial Reconciliation)
```

---

## 4. Core Domain Workflows & Subsystems

### 4.1 Authentication & Multi-Role Authorization
- **Target Roles (`UserRole`)**: `ADMIN`, `INSTRUCTOR`, `LEARNER`.
- **Same-Account Dual Role (`LEARNER` + `INSTRUCTOR`)**:
  - Any authenticated user starts with `authorizedRoles: ['LEARNER']`.
  - Users can enroll in any marketplace course as a `LEARNER` (including instructors taking another instructor's course—self-enrollment in a user's own authored course is still allowed for previewing or blocked from generating paid revenue/certificates on self-purchases to prevent self-dealing).
  - Becoming an `INSTRUCTOR` uses an explicit onboarding/application path (`POST /api/instructors/apply` or self-signup into `INSTRUCTOR` carrying `authorizedRoles: ['LEARNER', 'INSTRUCTOR']`), removing the existing `authRoutes.ts` barrier (`INSTRUCTOR <-> STUDENT` lockout).
  - **Self-Dealing Financial Rule**: Instructors cannot purchase their own paid course to inflate sales or launder payouts; `POST /api/payments/create-checkout-session` rejects `course.instructorId === req.user.id`.
- **Admin Barrier**: `ADMIN` requires `globalRole === 'PLATFORM_SUPERADMIN'` and explicit persistence in `authorizedRoles`. Public registration, role-switch, and former `INSTITUTION_ADMIN` migration **never** grant `ADMIN`.

### 4.2 Marketplace Course Lifecycle
- **Visibility**: Marketplace courses default to `PUBLIC` (optionally `UNLISTED` for private share links). `INSTITUTION_RESTRICTED` is retired after migration.
- **Course Status (`approvalStatus` + `isPublished`)**:
  - `DRAFT`: Editable by owning `INSTRUCTOR` or `ADMIN`; hidden from catalog.
  - `PENDING_REVIEW`: Submitted by `INSTRUCTOR` for marketplace quality review; queued in Admin Moderation (`approvalStatus` replaces `UNDER_PRINCIPAL_REVIEW`).
  - `PUBLISHED`: Approved (`APPROVED` / `isPublished: true`), indexed in catalog & searchable by all visitors. (Optional auto-publish toggle configurable via `MARKETPLACE_REQUIRE_COURSE_REVIEW` env flag for verified instructors.)
  - `REJECTED`: Returned to instructor with structured `approvalRemarks`; remains `isPublished: false` until revised and re-submitted.
  - `SUSPENDED` / `ARCHIVED`: Removed from new discovery/purchases while preserving access for already-enrolled learners (unless suspended for legal/DMCA violation).
- **Course Metadata Enhancements**: Category slug (`Category` collection + normalized string), subtitle/tagline, language, level (`Beginner | Intermediate | Advanced | All Levels`), pricing (`priceCents` minor units + `currency`, `0` = Free), instructor profile card, learning outcomes, requirements, and target audience.

### 4.3 Public Course Discovery & Enrollment
- Visitors browse `/courses` and `/courses/:slugOrId` without authentication or tenant resolution.
- **Search Scaling Upgrade**: Existing `EnterpriseSearchService` (`server/src/search/searchService.ts`) holds all courses in a single Node process `Map`. Target design moves primary catalog queries and facets (`category`, `level`, `price`, `rating`, `sort`, pagination) to **MongoDB compound indexes + text index + `$facet` aggregation** (`CourseModel`), keeping typo-tolerant Levenshtein expansion only for bounded suggestion/query expansion or Atlas Search if deployed.
- **Enrollment Flow**:
  - Free courses (`price === 0`): `POST /api/courses/:id/enroll` immediately provisions `Enrollment` (`status: 'ENROLLED'`, idempotent unique `{courseId, learnerId}`) and emits `COURSE_ENROLLED`.
  - Paid courses (`price > 0`): `POST /api/payments/create-checkout-session` creates a pending `Order` + Stripe Checkout Session; Stripe webhook completion atomically activates `Order`, `Transaction`, `LedgerEntry` (pending clearance), `InstructorBalance`, and `Enrollment`.

### 4.4 Learner Experience
- **Unified Workspace**: `/dashboard` (`LearnerDashboard`) + `/my-courses` (`MyCoursesPage`) + `/orders` (purchase receipts & refund requests) + My Certificates tab.
- **Learning Player (`/lessons/:lessonId`)**: Enrollment-gated via `GET /api/courses/:id/learn`, HLS AES-128 streaming via short-lived HMAC `playback-token` (`<= 300s`), `PATCH /api/courses/:id/progress` atomic idempotent pipeline, mandatory chapter quiz progression gating, course Q&A / reviews (`CourseReview`), and instructor course announcements (`CourseAnnouncement`).

### 4.5 Instructor Studio
- Unified workspace at `/teacher-studio` accessible to `INSTRUCTOR` (for own courses) and `ADMIN`:
  1. **Curriculum Studio**: Create/edit/reorder modules & lessons, free preview toggles, video upload -> FFmpeg transcode status polling, document attachments.
  2. **Assessment Studio**: Create standalone quizzes (`PRACTICE` / `GRADED`) or mandatory chapter gates or final certificate exams (`FINAL_EXAM`), import via `.xlsx`/`.csv` or AI Quiz Generator, grade `ESSAY`/`SHORT_ANSWER` submissions for owned courses.
  3. **Live Classroom Host**: Schedule and host WebRTC sessions (`LiveSession`) for owned courses.
  4. **Learner Roster & Engagement**: Scoped strictly to enrollments in courses owned by `course.instructorId === req.user.id` (never global user directory access).
  5. **Revenue, Ledger & Payouts**: Real-time earnings breakdown (`pendingClearanceCents`, `availableCents`, `lifetimeNetCents`), immutable `LedgerEntry` statements, payout profile configuration, and payout withdrawal requests.

### 4.6 Assessments & Examinations
- Preserves existing robust assessment engine (`server/src/routes/assessmentRoutes.ts`) while replacing `INSTITUTION_ADMIN` review gates:
  - Instructor authors and publishes owned course assessments directly (or via `PENDING_REVIEW` -> `ADMIN` approval if marketplace exam review policy is enabled).
  - Authoritative server-timed `AssessmentAttempt` autosave (`PUT /:id/attempt/save`), server-side deadline enforcement (`expiresAt`), proctoring flag logging (`TAB_BLUR`, `FULLSCREEN_EXIT`, `COPY_PASTE_ATTEMPT`), single-attempt idempotency on `POST /:id/submit`, automatic objective grading, and instructor manual essay grading (`PATCH /submissions/:id/grade`).

### 4.7 Certificates & Verification
- **Official Marketplace Issuance**: Issued automatically upon passing an eligible `FINAL_EXAM` when all lessons, mandatory quizzes, minimum grade threshold, and active non-refunded `Enrollment` checks pass (`createCertificateIfAbsent` unique partial index).
- **Issuing Identity**:
  - New marketplace certificates set `tenantId: null`, `issuerName: course.instructorName`, `platformName: 'EduSphere'`, and an instructor/platform `brandingSnapshot` (course instructor name/title, EduSphere official seal, SHA-256 `verificationHash`, QR code).
  - **Historical Institution Certificates**: Legacy certificates with `tenantId` and `brandingSnapshot` retain their immutable snapshot fields (`institutionName`, `logoUrl`, `sealImageUrl`, `signatoryName`, `signatoryTitle`, `primaryColor`, `secondaryColor`) so `GET /api/certificates/verify/:code` and `GET /api/certificates/:code/pdf` render historical diplomas accurately forever even after institutional runtime workflows are retired.
  - Revocation (`PATCH /api/certificates/:id/revoke`) is restricted to `ADMIN` (replacing `INSTITUTION_ADMIN`), invalidating the verification cache immediately.

### 4.8 Live Learning & AI Tutor
- **Live Learning**: `LiveSession` (`courseId`, `instructorId`, `title`, `scheduledStartTime`, `durationMinutes`, `status`) mints LiveKit HS256 JWT tokens and manages Socket.IO classroom rosters (`classroom:${sessionId}`), chat, raised hands, reactions, and moderation (`MUTE_ALL`, `LOCK_ROOM`, `REMOVE_PARTICIPANT`). Feature-flag blocking (`tenant.settings.enabledFeatures`) is removed; authorization checks `course.instructorId === user.id`, `ADMIN`, or active `Enrollment`.
- **AI Tutor & Quiz Generator**: `@google/genai` (`askAiTutor`, `generateAiQuiz`) grounded in course/lesson context (`POST /api/ai/tutor` for enrolled learners / course instructor / `ADMIN`; `POST /api/ai/generate-quiz` for `INSTRUCTOR` / `ADMIN`).
  - **User-Scoped Quotas**: Replace `AiTokenUsage(tenantId, monthKey)` with `AiTokenUsage(userId, monthKey)` enforced against configurable platform per-user monthly budgets (`AI_LEARNER_MONTHLY_TOKEN_QUOTA`, `AI_INSTRUCTOR_MONTHLY_TOKEN_QUOTA`) plus rate limits, eliminating dependency on `Tenant.settings`.

### 4.9 Commerce, Financial Ledger & Payouts
*(Full schema & accounting specification in Section 5 below and `DATABASE_MIGRATION.md`)*

### 4.10 Admin Marketplace Management
`ADMIN` console (`/admin`) organizes marketplace operations around clear workflows:
1. Platform KPIs (GMV, net platform revenue, active learners, instructors, published courses, pending moderation items, pending payouts).
2. Course Moderation Queue (`PENDING_REVIEW` -> Approve/Publish or Reject with feedback, Suspend/Unsuspend).
3. Instructor Applications & Verification (approve/reject instructor upgrades, review former institutional admins requesting instructor access).
4. User Directory & Role Administration (view, filter, suspend/unsuspend, grant `INSTRUCTOR`, never grant `ADMIN` without explicit superadmin operation + audit log).
5. Commerce & Financial Operations (Orders, Transactions, Refund approval/execution, Chargeback dispute handling, Instructor Balance inspection, Payout review/approval/settlement recording, Ledger reconciliation export).
6. Support Tickets (`SupportTicket`), Audit Logs (`AuditLog`), and Operational Health Telemetry.

### 4.11 Notifications, Search & Reporting
- **Notifications**: Persistent `Notification` documents delivered via Socket.IO `user:${userId}` and `role:ADMIN` rooms (removing `tenant:${tenantId}` and `PRINCIPAL_ANNOUNCEMENT`). Event types expand to include `ORDER_PAID`, `REFUND_PROCESSED`, `PAYOUT_UPDATED`, `INSTRUCTOR_APPROVED`, alongside `COURSE_APPROVED`, `COURSE_REJECTED`, `ASSESSMENT_GRADED`, `CERTIFICATE_ISSUED`, `ANNOUNCEMENT`, `ENROLLMENT`.
- **Reporting**: CSV/JSON financial and enrollment export endpoints for Instructors (own courses/ledger) and Admins (platform GMV, fees, refunds, payouts).

### 4.12 File Storage, Media Access, Background Processing & Caching
- **Storage Keys (`storageService.ts`)**: New uploads use `marketplace/courses/${courseId}/${category}/${ownerId}/...` or `marketplace/users/${ownerId}/${category}/...` instead of `tenants/${tenantId}/...`. Existing `FileAsset.key` records are stored verbatim in MongoDB, so pre-migration files in R2 (`tenants/...`) continue resolving transparently without moving buckets/objects.
- **Media & DRM (`mediaRoutes.ts`)**: Remains secured by 300s HMAC playback tokens, `tokenVersion` verification, user suspension checks, active enrollment/ownership checks, AES-128 `DrmKeyModel`, and `Referrer-Policy: no-referrer` + `Cache-Control: no-store`.
- **Background Queue & Worker (`jobQueue.ts` + `transcodeWorker.ts`)**: Continues using MongoDB `TranscodeJobModel` atomic lease-locking (`activeLockKey`, `leaseExpiresAt`, `nextEligibleAt` exponential backoff) so no external Redis queue dependency is required for transcoding reliability on single-cluster Render deploys.
- **Redis Role (`redisClient.ts`)**: Clarify accurately: Redis is **not** used by `transcodeWorker.ts` (`bullmq` is not installed). Redis becomes genuinely required **only when scaling API instances > 1 (`WEB_CONCURRENCY > 1` or multi-pod)** for:
  1. Shared rate-limiting counters (replacing process-local `Map` in `server.ts`),
  2. `@socket.io/redis-adapter` for cross-instance classroom chat/notification rooms, and
  3. Distributed `cacheService` tag invalidation across pods.

---

## 5. Marketplace Commerce Architecture

### 5.1 Required Financial Models
The current `paymentService.ts` creates a Stripe Checkout Session and provisions an `Enrollment` inside `handleCheckoutCompleted`, logging fees only as text inside `AuditLog`. To run an auditable marketplace, Phase 7 introduces **7 persistent collections** using integer **minor currency units (`cents`, e.g., `$19.99` = `1999`)**:

| Collection | Responsibility | Key Fields & Guarantees |
|---|---|---|
| `Order` | Canonical purchase record initiated at checkout | `id`, `orderNumber` (`ORD-YYYY-...`), `learnerId`, `currency` (`usd`), `totalAmountCents`, `status` (`PENDING \| PAID \| PARTIALLY_REFUNDED \| REFUNDED \| DISPUTED \| EXPIRED \| FAILED`), `paymentProvider` (`STRIPE`), `checkoutSessionId` (unique sparse), `paymentIntentId`, `paidAt`, `createdAt` |
| `OrderItem` | Line-item snapshot per course inside an order | `id`, `orderId`, `courseId`, `instructorId`, `courseTitleSnapshot`, `unitAmountCents`, `platformFeePctBps` (e.g. `1500` = 15.00%), `platformFeeCents`, `instructorNetCents`, `status` (`ACTIVE \| REFUNDED \| DISPUTED`), unique `{orderId, courseId}` |
| `Transaction` | Immutable record of every money-movement event from/to payment rails | `id`, `orderId`, `orderItemId?`, `provider` (`STRIPE \| MANUAL`), `providerEventId` (unique), `providerObjectId` (`ch_...`/`re_...`/`dp_...`/`tr_...`), `type` (`CHARGE \| REFUND \| CHARGEBACK \| PAYOUT`), `amountCents`, `currency`, `status` (`PENDING \| SUCCEEDED \| FAILED`), `occurredAt` |
| `Refund` | Learner refund request & execution record | `id`, `orderId`, `orderItemId`, `learnerId`, `courseId`, `instructorId`, `amountCents`, `platformFeeReversedCents`, `instructorNetReversedCents`, `reason`, `status` (`REQUESTED \| APPROVED \| PROCESSING \| SUCCEEDED \| REJECTED \| FAILED`), `providerRefundId`, `requestedBy`, `reviewedBy`, `processedAt` |
| `InstructorBalance` | Materialized per-instructor balance state | `instructorId` (unique), `currency`, `pendingClearanceCents` (inside refund window), `availableCents` (withdrawable), `reservedDisputeCents` (held on chargeback), `lifetimeGrossCents`, `lifetimeFeesCents`, `lifetimeNetCents`, `lifetimePaidOutCents`, `updatedAt` |
| `LedgerEntry` | Append-only double-entry style financial journal | `id`, `instructorId?`, `accountScope` (`INSTRUCTOR_PENDING \| INSTRUCTOR_AVAILABLE \| INSTRUCTOR_RESERVE \| PLATFORM_REVENUE`), `entryType` (`SALE_CREDIT \| CLEARANCE_RELEASE \| REFUND_DEBIT \| CHARGEBACK_HOLD \| CHARGEBACK_REVERSAL \| PAYOUT_DEBIT \| PAYOUT_REVERSAL`), `amountCents` (signed integer), `currency`, `orderId?`, `refundId?`, `payoutId?`, `idempotencyKey` (unique), `createdAt` |
| `Payout` & `InstructorPayoutProfile` | Instructor withdrawal requests, method verification & settlement tracking | `Payout`: `id`, `instructorId`, `amountCents`, `currency`, `method` (`STRIPE_CONNECT \| BANK_TRANSFER`), `status` (`REQUESTED \| UNDER_REVIEW \| APPROVED \| PROCESSING \| PAID \| FAILED \| CANCELLED`), `destinationMasked`, `providerTransferId?`, `bankReference?`, `reviewedBy?`, `requestedAt`, `settledAt`. `InstructorPayoutProfile`: `instructorId`, `countryCode`, `payoutMethod`, `stripeAccountId?`, `encryptedBankDetails?`, `verificationStatus` |

### 5.2 Money Math, Clearance Window & Idempotency
- **Authoritative Server Pricing**: Checkout ignores client-submitted prices and reads `course.price` from `CourseModel`, computing integer cents:
  `platformFeeCents = Math.round((unitAmountCents * platformFeePctBps) / 10000)`
  `instructorNetCents = unitAmountCents - platformFeeCents` (ensuring `platformFeeCents + instructorNetCents === unitAmountCents` with zero rounding leak).
- **Webhook Idempotency & Reconciliation**:
  1. `POST /api/payments/webhook` preserves raw-body HMAC signature verification (`stripe.webhooks.constructEvent`) and atomic `ProcessedWebhookEvent` gating (`PROCESSING` -> `COMPLETED` / `FAILED`).
  2. Handled events expand from `checkout.session.completed` to also cover `checkout.session.expired` (marks `PENDING` order `EXPIRED`), `charge.refunded` (reconciles external/dashboard Stripe refunds with `Refund` + `LedgerEntry` + `InstructorBalance` + `Enrollment`), `charge.dispute.created` (moves funds to `reservedDisputeCents` and suspends course access pending dispute resolution), and `charge.dispute.closed` (releases or permanently debits reserve based on win/loss).
  3. All multi-collection balance + ledger updates execute inside a MongoDB ClientSession transaction when running on a replica set (Atlas), with deterministic `idempotencyKey` unique indexes on `LedgerEntry` (`sale:${orderItemId}`, `refund:${refundId}`, `payout:${payoutId}`) as a secondary safety guarantee.
  4. Scheduled reconciliation job / Admin action compares Stripe `checkout.session` & `charge` states against local `Order`/`Transaction` records to detect missed webhooks.
- **Refund & Chargeback Policy**:
  - Eligibility defaults (configurable): refund requests permitted within 14 days when progress `< 30%` and no `VALID` certificate issued (Admin override allowed for exceptional cases).
  - On refund approval/completion: execute `stripe.refunds.create`, debit instructor earnings proportionally (`pendingClearanceCents` first, then `availableCents`—allowing temporary negative balance offset against future sales if already paid out), transition `Enrollment.status` to `CANCELLED` (or `REFUNDED` in expanded enum), and revoke any mistakenly issued unverified credential if policy dictates.

### 5.3 Payment-Provider & Payout-Country Limitations (Ethiopia & Emerging Markets)

> **Critical Architectural Constraint — Ethiopia & Regional Payout Reality**  
> Stripe does **not** support Ethiopia (`ET`) as a Stripe account country or Stripe Connect Express/Custom connected-account payout country, and Stripe Connect does **not** support direct domestic bank or ETB settlement in Ethiopia.

Designing payouts around `stripe.transfers.create` alone would leave Ethiopian and many African/emerging-market instructors unable to withdraw earnings. Therefore:

1. **Buyer Collection vs. Instructor Settlement Separation**:
   - **Collection**: Learners pay via Stripe Checkout in supported card/settlement currency (e.g., `USD`), with an isolated `IPaymentGateway` interface so future local Ethiopian payment providers (e.g., Chapa / Telebirr / CBE Birr for ETB domestic checkout) can plug into the same `Order`/`Transaction` model without altering course or ledger logic.
2. **Country-Aware Payout Routing**:
   - **`STRIPE_CONNECT` (Automated)**: Offered only when `instructorPayoutProfile.countryCode` is in an explicit allowlist of Stripe Connect-supported countries and Express onboarding is verified.
   - **`BANK_TRANSFER` (Admin-Reconciled Settlement Batch — Required Default for Ethiopia & Non-Connect Countries)**:
     - Instructor submits payout profile (bank SWIFT/IBAN or local bank account encrypted via AES-256-GCM matching existing `googleClassroomService` vault pattern + KYC verification docs).
     - Payout requests require:
       1. Earnings past a **14-day clearance hold** (`availableCents >= minPayoutThresholdCents`, e.g., `$25.00`),
       2. Verified instructor KYC status,
       3. Explicit `ADMIN` maker-checker review (`REQUESTED` -> `APPROVED` -> bank/wire batch transfer executed outside Stripe -> `PAID` with bank reference number recorded in `Transaction` & `LedgerEntry`).
     - If a manual bank settlement fails, Admin marks `FAILED` and creates a compensating `PAYOUT_REVERSAL` `LedgerEntry`, returning `amountCents` safely to `availableCents`.
