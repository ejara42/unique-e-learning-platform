# EduSphere — Marketplace Database Design

**Database:** MongoDB 8.x / Mongoose ODM
**Monetary Convention:** Integer minor units (`priceMinor`, `amountMinor`) paired with uppercase ISO 4217 `currency` and `currencyMinorUnit`. Never store floating-point money for authoritative calculations.

---

## 1. Active Collections Inventory

| Collection | Model | Key Constraints & Responsibility |
|---|---|---|
| `users` | `UserModel` | Unique lowercase `email`, `globalRole`, `activeRole`, `authorizedRoles`, `accountStatus` (`ACTIVE\|SUSPENDED\|DISABLED`), `tokenVersion`, `instructorProfile` |
| `instructorapplications` | `InstructorApplicationModel` | Learner→Instructor onboarding dossier (`PENDING\|APPROVED\|REJECTED`), reviewer audit metadata |
| `categories` | `CategoryModel` | Unique `slug`, `displayOrder`, `isActive` |
| `courses` | `CourseModel` | Unique `slug`, `legacySlugs`, `instructorId`, `categorySlug`, `visibility` (`PUBLIC\|UNLISTED`), `approvalStatus` (`DRAFT\|PENDING_REVIEW\|APPROVED\|REJECTED\|PUBLISHED\|UNPUBLISHED\|SUSPENDED\|ARCHIVED`), `isPublished`, `priceMinor`/`currency`/`currencyMinorUnit`, `quarantined` |
| `enrollments` | `EnrollmentModel` | Unique `{ courseId: 1, learnerId: 1 }`, `completedLessonIds`, `progressPercentage`, `status`, `orderId`, `orderItemId`, `source`, `refundedAt` |
| `coursereviews` | `CourseReviewModel` | Unique `{ courseId: 1, userId: 1 }`, verified enrolled buyers only, authors blocked from self-review |
| `courseannouncements` | `CourseAnnouncementModel` | Author-scoped course announcements |
| `assessments` / `assessmentattempts` / `submissions` | `AssessmentModel` etc. | Question marks validation, timed attempts, proctoring flags, manual grading |
| `certificates` | `CertificateModel` | Unique `certificateNumber`, `verificationHash`, partial unique `issuanceKey` for `VALID` certs, `brandingSnapshot`, `status` (`VALID\|REVOKED`) |
| `orders` / `orderitems` / `transactions` | `OrderModel` etc. | Immutable checkout & payment records |
| `journaltransactions` / `ledgerentries` | `JournalTransactionModel`, `LedgerEntryModel` | Balanced double-entry postings (`SUM(DEBITS) === SUM(CREDITS)`), unique `idempotencyKey` |
| `instructorbalances` | `InstructorBalanceModel` | Unique `{ instructorId: 1, currency: 1 }`, buckets: `pendingClearanceMinor`, `availableMinor`, `reservedDisputeMinor`, `payoutInFlightMinor`, `deficitMinor` |
| `refunds` / `payouts` / `instructorpayoutprofiles` | `RefundModel` etc. | Refund reversals, two-step payout lifecycle (`APPROVE` → `SETTLE`), AES-256-GCM AAD encrypted payout destinations with `encKeyVersion` |
| `fileassets` / `drmkeys` / `transcodejobs` | `FileAssetModel` etc. | 6-class ACL metadata, AES-128 keys, persistent transcode job queue |
| `livesessions` / `notifications` / `supporttickets` | `LiveSessionModel` etc. | Live classroom schedules, persistent notifications, help desk tickets |
| `aitokenusages` | `AiTokenUsageModel` | Unique `{ userId: 1, monthKey: 1 }` per-user monthly AI quota |
| `auditlogs` | `AuditLogModel` | Immutable security, moderation, revocation, payout, and admin audit feed |
| `migrationruns` / `migrationexceptions` | `MigrationRunModel`, `MigrationExceptionModel` | Non-destructive migration logs & unique `{ collectionName, recordId, exceptionCode }` quarantine records |

## 2. Archival / Legacy Collections (Non-Runtime)

Retained strictly for historical preservation and Stage D archival (`_archive_*` via `migrateToMarketplace.ts --apply --archive-legacy`):
- `tenants`
- `admissions`
- `studentinterventions`
- `institutionalannouncements`
- `aitokenusages_archive`
