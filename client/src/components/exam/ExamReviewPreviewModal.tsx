import React, { useState } from 'react';
import {
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  Award,
  Send,
  History,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { IAssessment } from '../../types';
import { Modal, Button, Badge } from '../ui';
import { cn } from '../../lib/utils';

interface ExamReviewPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  assessment: IAssessment | null;
  canSubmitForReview?: boolean;
  canApproveOrReject?: boolean;
  canPublishApproved?: boolean;
  onSubmitForReview?: (assessmentId: string) => Promise<void>;
  onApprove?: (assessmentId: string) => Promise<void>;
  onReject?: (assessmentId: string, reason: string) => Promise<void>;
  onPublishApproved?: (assessmentId: string) => Promise<void>;
}

export const ExamReviewPreviewModal: React.FC<ExamReviewPreviewModalProps> = ({
  isOpen,
  onClose,
  assessment,
  canSubmitForReview = false,
  canApproveOrReject = false,
  canPublishApproved = false,
  onSubmitForReview,
  onApprove,
  onReject,
  onPublishApproved,
}) => {
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!assessment) return null;

  const status = assessment.status || 'DRAFT';
  const totalMarks =
    assessment.totalMarks ??
    (assessment.questions || []).reduce((sum, q) => sum + (Number(q.points) || 0), 0);

  const runAction = async (fn: () => Promise<void>) => {
    setActionError(null);
    setSubmittingAction(true);
    try {
      await fn();
      setRejectionReason('');
      setShowRejectInput(false);
    } catch (err: any) {
      setActionError(err?.message || 'Action failed. Please try again.');
    } finally {
      setSubmittingAction(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Examination Review Preview: ${assessment.title}`}
      subtitle={`${assessment.questions?.length || 0} Questions • Total Marks: ${totalMarks} • Duration: ${assessment.durationMinutes} min • Pass: ${assessment.passingScorePct}%`}
      icon={<Eye size={20} />}
      maxWidth={820}
    >
      <div className="space-y-5">
        {/* Status & Governance Metadata Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-surface-subtle border border-border">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                status === 'PUBLISHED' || status === 'APPROVED'
                  ? 'verified'
                  : status === 'REJECTED'
                    ? 'danger'
                    : 'pending'
              }
              size="sm"
            >
              Status: {status.replace('_', ' ')}
            </Badge>
            <Badge variant="primary" size="sm">
              Total Exam Marks: {totalMarks}
            </Badge>
            <Badge variant="neutral" size="sm">
              Mode: {assessment.quizMode || 'GRADED'}
            </Badge>
            {assessment.chapterTitle && (
              <Badge variant="neutral" size="sm">
                Chapter: {assessment.chapterTitle}
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Clock size={13} />
            <span>{assessment.durationMinutes} mins</span>
            <span>•</span>
            <span>Pass {assessment.passingScorePct}%</span>
          </div>
        </div>

        {/* Rejection Notice */}
        {status === 'REJECTED' && assessment.rejectionReason && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Academic Reviewer Rejection Feedback</div>
              <div className="mt-0.5">{assessment.rejectionReason}</div>
            </div>
          </div>
        )}

        {/* Instructions Banner */}
        <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 text-xs text-foreground">
          <span className="font-bold">Examination Instructions: </span>
          {assessment.instructions || 'No special instructions provided.'}
        </div>

        {/* Complete Question & Answer Key List (Authorized Reviewers Only) */}
        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {(assessment.questions || []).map((q, idx) => (
            <div key={q.id || idx} className="p-4 rounded-2xl bg-card border border-border space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="text-sm font-bold text-foreground">
                  {idx + 1}. {q.prompt}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Badge variant="neutral" size="sm">{q.type}</Badge>
                  <Badge variant="primary" size="sm">{q.points} Mark{q.points === 1 ? '' : 's'}</Badge>
                </div>
              </div>

              {Array.isArray(q.options) && q.options.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const isCorrect = optIdx === q.correctAnswerIndex;
                    return (
                      <div
                        key={optIdx}
                        className={cn(
                          'px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2',
                          isCorrect
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200 font-bold'
                            : 'bg-surface-subtle border-border text-foreground'
                        )}
                      >
                        <span>
                          {String.fromCharCode(65 + optIdx)}. {opt}
                        </span>
                        {isCorrect && <span className="text-[11px] text-emerald-700 dark:text-emerald-300">✓ Correct</span>}
                      </div>
                    );
                  })}
                </div>
              )}

              {q.type === 'SHORT_ANSWER' && q.acceptableAnswers && q.acceptableAnswers.length > 0 && (
                <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-900 dark:text-emerald-200">
                  <strong>Accepted Answers:</strong> {q.acceptableAnswers.join(' | ')}
                </div>
              )}

              {q.explanation && (
                <div className="px-3 py-2 rounded-xl bg-surface-subtle border border-border text-xs text-muted-foreground">
                  <strong className="text-foreground">Explanation / Rubric:</strong> {q.explanation}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Examination Workflow Audit Trail */}
        {Array.isArray(assessment.statusHistory) && assessment.statusHistory.length > 0 && (
          <div className="p-4 rounded-xl bg-surface-subtle border border-border space-y-2">
            <div className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
              <History size={14} className="text-blue-600 dark:text-sky-400" /> Status &amp; Approval Audit History
            </div>
            <div className="space-y-1.5 max-h-32 overflow-y-auto text-xs text-muted-foreground">
              {assessment.statusHistory.map((entry, idx) => (
                <div key={idx} className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-foreground">{entry.status}</span> — {entry.changedByName} ({entry.changedByRole})
                    {entry.reason ? ` • "${entry.reason}"` : ''}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Inline Rejection Input */}
        {showRejectInput && canApproveOrReject && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 space-y-2.5">
            <label className="block text-xs font-bold text-rose-900 dark:text-rose-200">
              Rejection Reason (required for instructor revision)
            </label>
            <textarea
              rows={2}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Explain what questions, marks, or wording need revision before approval..."
              className="w-full px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-card text-xs text-foreground placeholder:text-muted-foreground"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => setShowRejectInput(false)}>
                Cancel Reject
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={submittingAction || rejectionReason.trim().length < 3}
                onClick={() => onReject && runAction(() => onReject(assessment.id, rejectionReason.trim()))}
              >
                Confirm Rejection
              </Button>
            </div>
          </div>
        )}

        {actionError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-800 dark:text-rose-200 font-semibold">
            {actionError}
          </div>
        )}

        {/* Action Buttons Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-border">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Close Preview
          </Button>

          {canSubmitForReview && (status === 'DRAFT' || status === 'REJECTED') && onSubmitForReview && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={submittingAction}
              onClick={() => runAction(() => onSubmitForReview(assessment.id))}
              icon={<Send size={14} />}
            >
              Submit for Review
            </Button>
          )}

          {canApproveOrReject && status === 'PENDING_REVIEW' && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={submittingAction}
                onClick={() => setShowRejectInput(true)}
                icon={<XCircle size={14} className="text-rose-600" />}
              >
                Reject
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={submittingAction}
                onClick={() => onApprove && runAction(() => onApprove(assessment.id))}
                icon={<CheckCircle2 size={14} />}
              >
                Approve Examination
              </Button>
            </>
          )}

          {canPublishApproved && status === 'APPROVED' && onPublishApproved && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={submittingAction}
              onClick={() => runAction(() => onPublishApproved(assessment.id))}
              icon={<Award size={14} />}
            >
              Publish to Students
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};
