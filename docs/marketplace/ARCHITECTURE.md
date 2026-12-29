# EduSphere — Unified Online Learning Marketplace Target Architecture

**Phase:** Phase 1 — Target Architecture & Migration Design (Revised — Awaiting Phase 2 Approval)  
**System Style:** Modular Monolith (React 18 + Express + TypeScript + MongoDB/Mongoose + Socket.IO + Cloudflare R2 + Stripe + Gemini + LiveKit + FFmpeg Worker)  
**Design Goal:** Transform EduSphere from a multi-tenant institutional LMS into a unified Udemy/Coursera-style online learning marketplace (*Learn. Teach. Grow.*) while preserving existing verified media, assessment, certificate, live classroom, and AI capabilities.

---

## 1. Architectural Strategy: Modular Monolith

EduSphere retains a **Modular Monolith** deployed as two coordinated runtime processes from the existing repository:

1. **API & Real-Time Gateway (`edusphere-api` in `render.yaml`)**: Express 4 + Socket.IO HTTP/WebSocket server handling authentication, catalog discovery, enrollment, commerce/webhooks, assessments, certificates, AI tutor, LiveKit tokens, storage signing, and admin operations.
2. **Media Transcoding Worker (`edusphere-transcode-worker` in `Dockerfile.worker`)**: Node.js worker with `ffmpeg` and `ffprobe` polling the durable MongoDB FIFO `TranscodeJob` queue with lease locks, producing AES-128 encrypted multi-bitrate HLS streams (`1080p`, `720p`, `480p`, `360p`) to Cloudflare R2.
3. **Frontend SPA (`client/`, Cloudflare Workers Assets)**: React 18 + Vite + TypeScript + Tailwind CSS + TanStack Query + Framer Motion application consuming the REST API and Socket.IO WebSocket channel.

**Why Not Microservices?**  
Current codebase invariants (shared `User`/`Course`/`Enrollment`/`Assessment`/`Certificate` integrity, transactional webhook idempotency, balanced financial journal updates, unified `AuditLog` & `OutboxEvent` persistence, single MongoDB Atlas cluster, and 2-container Render/Docker topology) are cleanly served by strict **domain module boundaries** inside a modular monolith without distributed transaction overhead or network RPC latency.

---

## 2. Target Architecture Diagram

```mermaid
flowchart TD
  subgraph Client["Frontend SPA (React 18 + Vite + Tailwind)"]
    Pub["Public Discovery (Landing, Catalog, Course Detail, About, Contact, Verify)"]
    Learn["Learner Experience (Dashboard, My Courses, Lesson Player, Exam Player, Live Classroom, Certificates, Orders)"]
    Inst["Instructor Studio (Course Builder, Curriculum, Exam Builder, Live Host, Earnings & Payouts)"]
    AdminUI["Marketplace Admin Console (Users, Instructor Apps, Course Moderation, Orders/Refunds, Payouts, Exceptions, Audits)"]
  end

  subgraph Edge["HTTP / WebSocket Edge Middleware (Express 4 + Socket.IO)"]
    SecHeaders["Security Headers + Request ID + CORS + mongoSanitize"]
    RateLimit["Window Rate Limiter (Memory default / Redis store for multi-replica)"]
    AuthMW["JWT + Cookie Session + CSRF + accountStatus + tokenVersion Check"]
    AdminGuard["Dedicated requireAdmin Guard (globalRole + activeRole + authorizedRoles)"]
    ZodMW["Strict Zod Validation (.strict schemas)"]
  end

  subgraph Modules["Backend Domain Modules (server/src/modules & services)"]
    IAM["Auth, Onboarding & Identity Module (LEARNER signup -> InstructorApplication -> ADMIN approval)"]
    Catalog["Catalog & Discovery Module (Courses, Categories, Reviews, MongoDB Indexed Search)"]
    LearnMod["Learning & Interop Module (Enrollments, Progress, SCORM, LTI 1.3)"]
    Assess["Assessment & Proctoring Module (Quizzes, Timed Attempts, Grading, Import)"]
    Cert["Credentials Module (PDFKit A4, QR, SHA-256 Verify, Snapshot Retention)"]
    Commerce["Commerce & Balanced Ledger Module (Orders, OrderItems, Transactions, JournalTransaction, LedgerEntry, Refunds, Payouts)"]
    Media["Media & Storage Module (Class-Scoped R2 ACLs, HLS Playback HMAC, AES-128 Keys)"]
    LiveAI["Live & AI Module (LiveKit Tokens, Socket.IO Classrooms, Gemini Tutor & Quiz Gen)"]
    AdminMod["Marketplace Admin & Support Module (Moderation, Reconciliation, Payout Approve/Settle, Support, Audits)"]
    EventBus["Domain EventBus + Transactional Outbox + Notifications"]
  end

  subgraph Infra["Persistence & External Providers"]
    Mongo[("MongoDB Atlas (Mongoose 8.x + Change Streams + Transcode FIFO Queue)")]
    Redis[("Redis (Optional single-node / Required for multi-replica rate-limit & Socket.IO adapter)")]
    R2["Cloudflare R2 (S3 SigV4 Object Storage)"]
    Stripe["Stripe Checkout + Signed Webhooks (Platform-eligible entity only)"]
    LocalPSP["Local/Regional PSP & Connect Rails (UNIMPLEMENTED External Dependency)"]
    Gemini["Google Gemini API (@google/genai)"]
    LiveKit["LiveKit WebRTC SFU"]
    Resend["Resend Transactional Email"]
    Worker["FFmpeg Transcode Worker (Dockerfile.worker)"]
  end

  Pub & Learn & Inst & AdminUI -->|"HTTPS REST + WSS Socket.IO"| SecHeaders
  SecHeaders --> RateLimit --> AuthMW --> AdminGuard --> ZodMW --> Modules

  IAM & Catalog & LearnMod & Assess & Cert & Commerce & AdminMod & EventBus --> Mongo
  Media --> Mongo
  Media --> R2
  RateLimit -.->|"Multi-instance state"| Redis
  LiveAI --> LiveKit
  LiveAI --> Gemini
  Commerce --> Stripe
  Commerce -.->|"Future adapter"| LocalPSP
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
│   └── index.ts                  # Validated env config (JWT, CORS, CSRF, Stripe, R2, Gemini, Redis, Fee bps, Encryption Keyring)
├── core/
│   ├── errors/index.ts           # DatabaseUnavailableError, UnbalancedJournalError, Domain errors
│   ├── middleware/
│   │   ├── auth.ts               # Cookie/Bearer JWT, CSRF HMAC, accountStatus, tokenVersion, requireRole, dedicated requireAdmin
│   │   ├── mongoSanitize.ts      # OWASP A03 NoSQL operator stripping
│   │   ├── rateLimit.ts          # Window limiter (in-memory + optional Redis adapter)
│   │   └── validate.ts           # Strict Zod body/params/query validation
│   ├── db/
│   │   ├── mongoConnection.ts    # Fail-closed connection manager
│   │   └── index.ts              # Shared query & transaction helpers
│   ├── cache/
│   │   ├── cacheService.ts       # Tag-based cache-aside (local + optional Redis pub/sub)
│   │   └── mongoChangeStreamWatcher.ts # Watches Course & Certificate collections (Tenant watcher removed in Phase 11)
│   └── events/
│       ├── eventBus.ts           # Outbox-backed event dispatch
│       └── subscribers/          # Course, Enrollment, Order/Refund, Notification subscribers
├── modules/
│   ├── auth/                     # Users, Sessions, Password Reset, Email Verify, Dual-Role Switch, InstructorApplication
│   ├── catalog/                  # Courses, Categories, Reviews, Announcements, MongoDB Faceted Search
│   ├── enrollment/               # Free/Paid Enrollments, Atomic Progress, Interoperability (SCORM/LTI)
│   ├── assessments/              # Exam Builder, Importer (.xlsx/.csv), Timed Attempts, Grading, Telemetry
│   ├── certificates/             # Issuance Eligibility, Snapshot-safe PDFKit Renderer, SHA-256 Verify
│   ├── commerce/                 # Orders, OrderItems, Transactions, JournalTransaction, LedgerEntry, Refunds, Balance, Payouts, Gateway Adapter
│   ├── media/                    # StorageService (class-scoped ACLs), Transcode API, CDN HMAC Playback, AES-128 Key Broker
│   ├── live/                     # LiveSessions, LiveKit Token Minting, Socket.IO Classroom Sync
│   ├── ai/                       # Gemini Socratic Tutor & Quiz Generator, User/Plan Quota Tracking
│   └── admin/                    # Marketplace Moderation, User/Instructor Management, Financial Ops, Support, Audit Logs, Migration Exceptions
├── worker/
│   └── transcodeWorker.ts        # Standalone FFmpeg HLS + AES-128 worker
└── server.ts                     # Express + Socket.IO composition root

client/src/
├── api/                          # Typed domain API clients (auth, catalog, commerce, instructor, admin, media)
├── context/
│   ├── AppContext.tsx            # User session, dual-role switch, theme, i18n, navigation (activeTenant removed)
│   └── SocketContext.tsx         # Authenticated Socket.IO notification & classroom listener
├── components/
│   ├── layout/                   # Marketplace Header, Footer, Sidebar, RoleGuard, CommandPalette
│   ├── catalog/                  # CourseCatalog, CourseCard, SyllabusPreview, CategoryBar
│   ├── commerce/                 # CheckoutSummaryModal, OrderReceiptCard, RefundRequestModal
│   ├── instructor/               # CourseBuilderWizard, ExamQuestionBuilder, ExamImportModal, EarningsPayoutPanel, InstructorApplyModal
│   ├── learning/                 # LessonPlayer, HlsVideoPlayer, AiTutorPanel, CertificateShowcase
│   ├── admin/                    # MarketplaceAdminTabs (Moderation, InstructorApps, Users, Orders, Refunds, PayoutApproveSettle, Exceptions, Support, Audits)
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

### 4.1 Authentication, Instructor Onboarding & Multi-Role Authorization

#### Unified Instructor Onboarding Policy (Single Authoritative Rule)
1. **All new public registrations (`POST /api/auth/register`) start strictly as `LEARNER`** (`activeRole: 'LEARNER'`, `authorizedRoles: ['LEARNER']`, `accountStatus: 'ACTIVE'`). Public registration **never** grants `INSTRUCTOR`, `ADMIN`, or `INSTITUTION_ADMIN`, and does not collect `institutionName`.
2. **Application & Admin Approval (`InstructorApplication` — Phase 2)**: Any active `LEARNER` submits an instructor application (`POST /api/instructors/apply`) with headline, bio, expertise categories, and portfolio/verification evidence. `ADMIN` reviews (`PATCH /api/admin/instructor-applications/:id`) and either approves or rejects with remarks.
3. **Dual-Role Preservation**: Upon approval, `'INSTRUCTOR'` is appended to `user.authorizedRoles` (`['LEARNER', 'INSTRUCTOR']`) **without removing `'LEARNER'`**. The user can switch `activeRole` seamlessly between `LEARNER` and `INSTRUCTOR` via `POST /api/auth/switch-role` (eliminating the legacy `INSTRUCTOR <-> STUDENT` lockout in `authRoutes.ts:387-394`).
4. **Existing Verified Instructors**: Legacy verified `INSTRUCTOR` accounts retain `authorizedRoles: ['LEARNER', 'INSTRUCTOR']` (default `activeRole: 'INSTRUCTOR'`), preserving access to all authored courses, assessments, and live classrooms.
5. **Former Institutional Administrators**: `INSTITUTION_ADMIN` / `PRINCIPAL` / `DEAN` accounts **never** automatically receive `ADMIN`. They are demoted to `LEARNER` (plus `'INSTRUCTOR'` only if they already own authored courses, flagged `migratedFromRole: 'INSTITUTION_ADMIN'`, `needsAdminReview: true`).

#### Authoritative Server-Side `ADMIN` Authorization (`requireAdmin`)
All administrative endpoints use a dedicated **`requireAdmin`** guard (`server/src/middleware/auth.ts`) enforcing **all five conditions** on the persisted database user record (not just stateless JWT claims):
1. `accountStatus === 'ACTIVE'` (rejects `SUSPENDED` / `DISABLED` with `403`).
2. `user.tokenVersion === decoded.tokenVersion` (rejects revoked/migrated sessions with `401`).
3. `user.globalRole === 'PLATFORM_SUPERADMIN'` (server-managed only; unreachable via signup, profile edit, or role switch).
4. `user.authorizedRoles.includes('ADMIN')` (persisted in MongoDB).
5. `decoded.activeRole === 'ADMIN' && user.activeRole === 'ADMIN'` (explicit active admin mode).

#### Instructor Self-Enrollment & Self-Certification Policy
- Instructors **may preview** their own authored courses, lessons, and exam previews directly inside Instructor Studio without enrolling or paying.
- Instructors are **blocked (`403`)** from checking out or creating a revenue-generating `Order` on their own course (`course.instructorId === req.user.id`), preventing self-dealing and commission/payout abuse.
- Instructors are **ineligible (`403`)** for automated `Certificate` issuance on courses where `course.instructorId === learnerId`, preventing self-certification fraud.

### 4.2 Marketplace Course Lifecycle & Default Moderation
- **Visibility**: Marketplace courses use `PUBLIC` (searchable in catalog) or `UNLISTED` (accessible by direct URL/enrolled learners only). `INSTITUTION_RESTRICTED` is retired.
- **Default Mandatory Course Moderation**: By default (`MARKETPLACE_REQUIRE_COURSE_REVIEW=true`), newly submitted courses enter `PENDING_REVIEW` and **require `ADMIN` moderation (`PUBLISHED` or `REJECTED`)** before appearing publicly in the marketplace catalog. Any optional trusted-instructor auto-publish bypass is **disabled by default (`false`)** and restricted to explicitly verified platform policy.
- **Lifecycle States (`approvalStatus`)**:
  - `DRAFT`: Editable by owning `INSTRUCTOR` or `ADMIN`; hidden from catalog.
  - `PENDING_REVIEW`: Submitted for `ADMIN` quality & compliance review (replaces `UNDER_PRINCIPAL_REVIEW`).
  - `PUBLISHED`: Approved (`isPublished: true`) and indexed for discovery/enrollment.
  - `REJECTED`: Returned with mandatory `approvalRemarks`; remains `isPublished: false`.
  - `SUSPENDED` / `ARCHIVED`: Removed from new discovery/purchases while preserving existing non-refunded learner access unless suspended for legal/DMCA violation.

### 4.3 Public Course Discovery & Enrollment
- Visitors browse `/courses` and `/courses/:slugOrId` without authentication or tenant host resolution.
- **Search Scaling Upgrade**: Existing `EnterpriseSearchService` (`server/src/search/searchService.ts`) keeps courses in a single Node process `Map`. Target design moves primary catalog queries and facets (`category`, `level`, `price`, `rating`, `sort`, pagination) to **MongoDB compound indexes + text index + `$facet` aggregation** (`CourseModel`).
- **Enrollment Flow**:
  - Free courses (`priceMinor === 0`): `POST /api/courses/:id/enroll` provisions `Enrollment` (`status: 'ENROLLED'`, unique `{courseId, learnerId}`) and emits `COURSE_ENROLLED`.
  - Paid courses (`priceMinor > 0`): Checkout creates a `PENDING` `Order` + payment session; verified payment webhook completion atomically writes the balanced journal and activates `Enrollment`.

### 4.4 Learner Experience & Instructor Studio
- **Learner Experience (`/dashboard`, `/my-courses`, `/orders`, `/lessons/:lessonId`)**: Unified learner dashboard, purchase receipts & refund request flow, enrollment-gated lesson player, HLS AES-128 playback, atomic `PATCH /progress`, mandatory chapter quiz locking, course reviews/announcements, AI Socratic Tutor, and self-service **My Certificates** tab.
- **Instructor Studio (`/teacher-studio`)**: Scoped strictly to `course.instructorId === req.user.id` (or `ADMIN`):
  1. Curriculum Builder (metadata, pricing in minor units + currency, modules, lessons, previews, video upload + transcode polling, materials),
  2. Assessment Studio (`.xlsx`/`.csv` import, Paste Text, AI Quiz Gen, manual essay grading for owned courses),
  3. Live Classroom Hosting & Course Announcements,
  4. Course-Scoped Learner Roster & Analytics (never global user emails),
  5. Earnings, Balanced Ledger Statement, Payout Profile & Withdrawal Requests.

### 4.5 Assessments, Certificates, Live Learning & AI Tutor
- **Assessments (`assessmentRoutes.ts`)**: Authoritative server-timed `AssessmentAttempt` autosave, objective auto-grading + manual essay grading, proctoring telemetry, and single-attempt idempotency; drops `INSTITUTION_ADMIN` checks in favor of `course.instructorId === req.user.id` or `ADMIN`.
- **Certificates (`certificateRoutes.ts`, `certificatePdfService.ts`)**: Auto-issued on eligible `FINAL_EXAM` completion (`createCertificateIfAbsent` partial unique index). New marketplace certificates record `tenantId: null` and instructor/platform `brandingSnapshot`. Existing institutional certificates retain immutable historical `brandingSnapshot` (logos, seals, signatory, colors) so `/verify/:code` and `/pdf` continue rendering forever without runtime `TenantModel` dependencies. Revocation (`PATCH /api/certificates/:id/revoke`) is strictly `ADMIN`.
- **Live Learning (`liveRoutes.ts`, `socketService.ts`)**: LiveKit token minting + Socket.IO classroom rooms (`classroom:${sessionId}`), gated by course ownership, `ADMIN`, or active non-refunded `Enrollment`. Removes `tenant.settings.enabledFeatures.LIVE_CLASSES` and `tenant:*` notification rooms.
- **AI Tutor (`aiRoutes.ts`, `aiService.ts`)**: Gemini Socratic Tutor & Quiz Generator, gated by active enrollment / ownership / `ADMIN` and user-scoped monthly quotas `AiTokenUsage(userId, monthKey)` (replacing `tenantId` quotas & `enabledFeatures`).

### 4.6 Storage, Media, Background Jobs & Caching
- **Storage Keys & Access (`storageService.ts`, `storageRoutes.ts`)**: Legacy R2 keys (`tenants/${tenantId}/...`) stay intact via `FileAsset.key`. New uploads use `marketplace/...` prefixes scoped by asset class (full 6-class security policy in [SECURITY.md](file:///c:/Users/ejara/Desktop/E-learning%20platform/docs/marketplace/SECURITY.md)).
- **Background Transcoding (`jobQueue.ts`, `transcodeWorker.ts`)**: Uses durable MongoDB `TranscodeJobModel` leases + FFmpeg/ffprobe in `Dockerfile.worker`.
- **Redis Role (`redisClient.ts`)**: Explicitly documented as **optional for single-instance deployment** and **required for horizontal multi-pod scaling (`WEB_CONCURRENCY > 1`)** for shared rate limiting, distributed cache invalidation, and Socket.IO Redis adapter.

---

## 5. Commerce, Financial Journal & Ethiopia Settlement Architecture

### 5.1 Genuine Balanced Double-Entry Journal Model
All monetary records use **generic integer minor units (`amountMinor`)** plus explicit ISO 4217 **`currency`** (e.g., `'USD'`, `'ETB'`, `'EUR'`) and **`currencyMinorUnit`** (`2` for USD/ETB, `0` for JPY) — never hardcoded "cents" assumptions or floating-point arithmetic.

| Collection | Responsibility & Core Fields |
|---|---|
| **`Order`** | `id`, `orderNumber`, `learnerId`, `currency`, `currencyMinorUnit`, `subtotalMinor`, `discountMinor`, `taxMinor`, `totalAmountMinor`, `status` (`PENDING \| PAID \| PARTIALLY_REFUNDED \| REFUNDED \| DISPUTED \| EXPIRED \| FAILED`), `paymentProvider`, `checkoutSessionId` (unique sparse), `paymentIntentId`, `paidAt` |
| **`OrderItem`** | `id`, `orderId`, `courseId`, `instructorId`, `courseTitleSnapshot`, `currency`, `unitAmountMinor`, `platformFeePctBps`, `platformFeeMinor`, `instructorNetMinor` (exact `unitAmountMinor - platformFeeMinor`), `status` (`ACTIVE \| REFUNDED \| DISPUTED`), unique `{orderId, courseId}` |
| **`Transaction`** | External rail record (`id`, `orderId?`, `refundId?`, `payoutId?`, `provider`: `'STRIPE' \| 'MANUAL_TREASURY'`, `providerEventId` unique sparse, `providerObjectId`, `type`: `'CHARGE' \| 'REFUND' \| 'CHARGEBACK' \| 'PAYOUT'`, `amountMinor`, `currency`, `status`: `'PENDING' \| 'SUCCEEDED' \| 'FAILED'`, `occurredAt`) |
| **`JournalTransaction`** | Balanced accounting header (`id`, `journalNumber`, `transactionType`: `'SALE' \| 'CLEARANCE_RELEASE' \| 'REFUND' \| 'CHARGEBACK_HOLD' \| 'CHARGEBACK_RELEASE' \| 'CHARGEBACK_LOSS' \| 'PAYOUT_APPROVAL' \| 'PAYOUT_SETTLED' \| 'PAYOUT_REVERSAL'`, `referenceType`, `referenceId`, `currency`, `idempotencyKey` **unique**, `postedAt`, `createdBy`) |
| **`LedgerEntry`** | Individual immutable debit/credit posting (`id`, `journalTransactionId`, `accountCode`: e.g., `ASSET:GATEWAY_CLEARING`, `ASSET:PLATFORM_TREASURY`, `LIABILITY:INSTRUCTOR_PENDING`, `LIABILITY:INSTRUCTOR_AVAILABLE`, `LIABILITY:INSTRUCTOR_DISPUTE_RESERVE`, `LIABILITY:PAYOUT_IN_FLIGHT`, `REVENUE:PLATFORM_COMMISSION`, `CONTRA_REVENUE:REFUNDS`, `EXPENSE:CHARGEBACK_LOSS`, `instructorId?`, `direction`: `'DEBIT' \| 'CREDIT'`, `amountMinor > 0`, `currency`, `createdAt`) |
| **`Refund`** | `id`, `orderId`, `orderItemId`, `learnerId`, `courseId`, `instructorId`, `currency`, `amountMinor`, `platformFeeReversedMinor`, `instructorNetReversedMinor`, `reason`, `status`: `'REQUESTED' \| 'APPROVED' \| 'PROCESSING' \| 'SUCCEEDED' \| 'REJECTED' \| 'FAILED'`, `providerRefundId?`, `requestedBy`, `reviewedBy`, `processedAt` |
| **`InstructorBalance`** | Materialized balance cache per `(instructorId, currency)` (`pendingClearanceMinor`, `availableMinor`, `reservedDisputeMinor`, `payoutInFlightMinor`, `deficitMinor`, `lifetimeGrossMinor`, `lifetimeFeesMinor`, `lifetimeNetMinor`, `lifetimePaidOutMinor`, `lastJournalTransactionId`) |
| **`Payout` & `InstructorPayoutProfile`** | `Payout`: `id`, `instructorId`, `currency`, `amountMinor`, `method` (`'BANK_TRANSFER_MANUAL' \| 'STRIPE_CONNECT'`), `status` (`'REQUESTED' \| 'UNDER_REVIEW' \| 'APPROVED' \| 'REJECTED' \| 'PROCESSING' \| 'PAID' \| 'FAILED' \| 'CANCELLED'`), `destinationMasked`, `approvedBy?`, `settledBy?`, `providerTransferId?`, `settlementReference?`, `requestedAt`, `approvedAt?`, `settledAt?`. `InstructorPayoutProfile`: `instructorId`, `countryCode`, `payoutMethod`, `kycStatus` (`UNVERIFIED \| PENDING \| VERIFIED \| REJECTED`), `encryptedDestination` (key-versioned AES-256-GCM envelope), `encKeyVersion` |

#### Journal Invariants & Balanced Postings
Every `JournalTransaction` runs inside a MongoDB replica-set transaction and enforces before commit:
1. `entries.length >= 2`, all sharing one `currency`, every `amountMinor` strictly positive integer (`> 0`).
2. **Double-Entry Balance Check**: `SUM(amountMinor WHERE direction === 'DEBIT') === SUM(amountMinor WHERE direction === 'CREDIT')`. Failure throws `UnbalancedJournalError` and aborts commit.
3. **Standard Posting Pairs** (e.g., `$100.00` = `10000` USD minor units, 15% fee = `1500`, 85% instructor net = `8500`):
   - **Sale (`SALE`)**:
     - `DEBIT ASSET:GATEWAY_CLEARING 10000`
     - `CREDIT REVENUE:PLATFORM_COMMISSION 1500`
     - `CREDIT LIABILITY:INSTRUCTOR_PENDING 8500`
   - **Clearance Release after 14-day Refund Window (`CLEARANCE_RELEASE`)**:
     - `DEBIT LIABILITY:INSTRUCTOR_PENDING 8500`
     - `CREDIT LIABILITY:INSTRUCTOR_AVAILABLE 8500`
   - **Refund (`REFUND`, full reversal from pending)**:
     - `DEBIT CONTRA_REVENUE:REFUNDS 1500`
     - `DEBIT LIABILITY:INSTRUCTOR_PENDING 8500` *(or `availableMinor` / `deficitMinor` if already cleared or paid out)*
     - `CREDIT ASSET:GATEWAY_CLEARING 10000`
   - **Chargeback Hold (`CHARGEBACK_HOLD`)**:
     - `DEBIT LIABILITY:INSTRUCTOR_AVAILABLE (or PENDING / DEFICIT) 8500`
     - `DEBIT REVENUE:PLATFORM_COMMISSION 1500`
     - `CREDIT LIABILITY:INSTRUCTOR_DISPUTE_RESERVE 10000`
   - **Payout Approval (`PAYOUT_APPROVAL`)**:
     - `DEBIT LIABILITY:INSTRUCTOR_AVAILABLE X` (enforced `availableMinor >= X`)
     - `CREDIT LIABILITY:PAYOUT_IN_FLIGHT X`
   - **Payout Settlement (`PAYOUT_SETTLED`)**:
     - `DEBIT LIABILITY:PAYOUT_IN_FLIGHT X`
     - `CREDIT ASSET:PLATFORM_TREASURY X`
   - **Failed Payout Reversal (`PAYOUT_REVERSAL`)**:
     - `DEBIT LIABILITY:PAYOUT_IN_FLIGHT X`
     - `CREDIT LIABILITY:INSTRUCTOR_AVAILABLE X`
4. **Reconciliation**: Scheduled/admin reconciliation aggregates `LedgerEntry` rows by `(accountCode, instructorId, currency)` and asserts equality with materialized `InstructorBalance` fields, raising a critical alert on any drift.

### 5.2 Payment & Ethiopia Payout Architecture (6-Layer Separation & Dependency Reality)

To avoid conflating buyer checkout with instructor disbursements or assuming unavailable payment rails exist in Ethiopia, EduSphere strictly separates **six independent architectural layers**:

| Layer | Concern | Current / Target Design | Real-World Constraints & Verification Status |
|---|---|---|---|
| **1. Platform Payment-Account Eligibility** | Legal entity & merchant account holding funds | Platform merchant account in a Stripe-supported country (for Stripe Checkout) **or** licensed regional PSP account | **External Dependency**: Stripe does **NOT** support Ethiopia (`ET`) as a merchant account country. Operating Stripe requires incorporating/registering the merchant account in a Stripe-supported jurisdiction. |
| **2. Buyer Payment Collection** | How learners pay for courses | **Implemented (`paymentService.ts`)**: Stripe Checkout Sessions (`USD`). **Future Adapter (`IPaymentGateway`)**: Ethiopian local gateways (e.g., Chapa, Telebirr, CBE Birr) | **Status**: Stripe Checkout works only in Stripe-supported merchant setups (`STRIPE_SECRET_KEY`). Ethiopian domestic payment gateways are **NOT IMPLEMENTED** in this codebase and must not be marked live until built and tested. |
| **3. Currency Support** | Transaction & ledger pricing currency | `currency` + `amountMinor` stored per `Order`, `JournalTransaction`, and `InstructorBalance` (no multi-currency auto-FX inside ledger) | **Constraint**: Current `paymentService.ts` hardcodes `'usd'`. Multi-currency conversion or ETB settlement introduces FX spread and requires separate per-currency balances or an explicit FX rate journal. |
| **4. Platform Withdrawal** | Moving funds from PSP to platform treasury bank | PSP settlement into the platform entity's linked corporate bank account | **Constraint**: Cross-border movement of USD/EUR proceeds from a foreign Stripe-settled bank account into Ethiopia is subject to intermediary bank settlement, **National Bank of Ethiopia (NBE)** foreign-exchange rules, and corporate banking agreements. |
| **5. Instructor Payout Eligibility** | When an instructor may withdraw earned balance | Requires: `accountStatus === 'ACTIVE'`, `kycStatus === 'VERIFIED'`, non-empty `InstructorPayoutProfile`, 14-day clearance passed, `availableMinor >= minThresholdMinor`, no unpaid `deficitMinor` | Enforceable entirely within EduSphere backend before queuing any payout (`POST /api/instructors/me/payouts`). |
| **6. Ethiopia Domestic & International Settlement** | Disbursing net earnings to instructors | **Two distinct paths**: (A) **Future Automated Rail (`STRIPE_CONNECT`)** — **UNIMPLEMENTED / NOT SUPPORTED IN ETHIOPIA**; (B) **Manual Off-Platform Treasury Settlement Workflow** (`REQUESTED -> APPROVED -> PAID` with external bank reference) | **Critical Clarification**: An Admin-recorded manual payout (`BANK_TRANSFER_MANUAL`) is **NOT an integrated automated payment rail** — it is an **accounting & operational treasury workflow** where actual wire/SWIFT/local bank execution happens outside EduSphere and depends on corporate bank treasury access, NBE FX directives (for cross-border USD vs local ETB), TIN/tax withholding, and sanctions/KYC verification. **Neither Stripe Connect nor automated Ethiopian bank disbursement is production-ready today.** |
