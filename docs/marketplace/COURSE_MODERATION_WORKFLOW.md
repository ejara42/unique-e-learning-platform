# EduSphere — Course Moderation Workflow

**Applies To:** All instructor-submitted courses on the centralized EduSphere marketplace

---

## 1. Required Lifecycle States

| Status | `isPublished` | Public Discovery | Purchasable | Allowed Transitions |
|---|---|---|---|---|
| `DRAFT` | `false` | No | No | `submit-review` → `PENDING_REVIEW` |
| `PENDING_REVIEW` | `false` | No | No | Admin `APPROVE` → `APPROVED`; Admin `REJECT` (remarks ≥ 5 chars) → `REJECTED` |
| `REJECTED` | `false` | No | No | Instructor edits + `submit-review` → `PENDING_REVIEW` |
| `APPROVED` | `false` | No | No | Publish → `PUBLISHED`; significant edit → `PENDING_REVIEW`; Admin suspend → `SUSPENDED` |
| `PUBLISHED` | `true` | Yes (`PUBLIC`) | Yes | Unpublish → `UNPUBLISHED`; Admin suspend (remarks ≥ 5 chars) → `SUSPENDED`; Archive → `ARCHIVED`; significant instructor edit → `PENDING_REVIEW` |
| `UNPUBLISHED` | `false` | No | No | Publish (if still approved) or `submit-review` → `PENDING_REVIEW`; Archive → `ARCHIVED` |
| `SUSPENDED` | `false` | No | No | Admin re-approve → `APPROVED` or Archive → `ARCHIVED` |
| `ARCHIVED` | `false` | No | No | Terminal archival state (existing enrolled learners retained read-only where applicable) |

## 2. Non-Negotiable Enforcement Rules

1. **Separate Operations**: Approving a course (`APPROVED`) does **not** publish it. Publishing (`PUBLISHED`) is an explicit subsequent action restricted to `APPROVED` (or previously approved `UNPUBLISHED`) courses.
2. **No Self-Approval**: Instructors cannot call admin moderation routes (`requireAdmin` enforces `403`).
3. **Mandatory Feedback**: Rejecting or suspending a course requires clear moderation remarks (≥ 5 characters).
4. **Significant-Change Re-Review**: When an instructor modifies `title`, `description`, `modules`, `price`/`priceMinor`/`currency`, `category`, `level`, or `completionCriteria` on an `APPROVED` or `PUBLISHED` course, the backend automatically reverts `approvalStatus` → `PENDING_REVIEW`, `isPublished` → `false`, clears `approvedBy`, logs `COURSE_RE_REVIEW_TRIGGERED`, and invalidates caches.
5. **Audit Trail**: Every submission, approval, rejection, publication, unpublication, suspension, archival, and automatic re-review writes an `AuditLog` entry.
