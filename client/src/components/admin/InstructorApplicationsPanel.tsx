import React, { useState } from 'react';
import { IInstructorApplication } from '../../types';
import { api } from '../../api';
import {
  Check,
  X,
  Eye,
  ExternalLink,
  Search,
  GraduationCap,
} from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeleton,
} from '../ui';

interface InstructorApplicationsPanelProps {
  applications: IInstructorApplication[];
  isLoading: boolean;
  onRefresh: () => void;
  onNotify: (title: string, description: string, tone: 'success' | 'warning' | 'error') => void;
}

export const InstructorApplicationsPanel: React.FC<InstructorApplicationsPanelProps> = ({
  applications,
  isLoading,
  onRefresh,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [search, setSearch] = useState('');
  const [inspecting, setInspecting] = useState<IInstructorApplication | null>(null);
  const [remarks, setRemarks] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const filtered = applications.filter((app) => {
    const matchesStatus = statusFilter === 'ALL' || app.status === statusFilter;
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      app.applicantName.toLowerCase().includes(term) ||
      app.applicantEmail.toLowerCase().includes(term) ||
      app.headline.toLowerCase().includes(term);
    return matchesStatus && matchesSearch;
  });

  const handleDecision = async (
    app: IInstructorApplication,
    decision: 'APPROVE' | 'REJECT',
    customRemarks?: string
  ) => {
    const trimmedRemarks = (customRemarks ?? remarks).trim();
    if (decision === 'REJECT' && trimmedRemarks.length < 5) {
      onNotify(
        'Rejection remarks required',
        'Provide at least 5 characters explaining why this instructor application was declined.',
        'error'
      );
      return;
    }

    setSubmittingId(app.id);
    try {
      await api.reviewInstructorApplication(app.id, decision, trimmedRemarks || undefined);
      onNotify(
        decision === 'APPROVE' ? 'Instructor approved' : 'Application rejected',
        decision === 'APPROVE'
          ? `${app.applicantName} now holds dual Learner + Instructor permissions.`
          : `Application for ${app.applicantName} was declined with feedback.`,
        decision === 'APPROVE' ? 'success' : 'warning'
      );
      setInspecting(null);
      setRemarks('');
      onRefresh();
    } catch (err: any) {
      onNotify('Review failed', err?.message || 'Unable to process instructor application.', 'error');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-soft">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-5">
        <div className="relative min-w-[240px] flex-1 max-w-sm">
          <Search size={15} className="text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search applicants by name, email, or headline..."
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex gap-1.5 flex-wrap">
          {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'border-[#2563EB] bg-[#2563EB] text-white font-bold'
                  : 'border-border bg-surface text-foreground hover:border-[#2563EB] font-medium'
              }`}
            >
              {st === 'ALL' ? 'All Applications' : st}
            </button>
          ))}
        </div>
      </div>

      {isLoading && applications.length === 0 ? (
        <TableSkeleton rows={4} />
      ) : (
        <Table>
          <TableHeader>
            <tr>
              <TableHead>Applicant</TableHead>
              <TableHead>Headline</TableHead>
              <TableHead>Expertise</TableHead>
              <TableHead>Submitted</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </tr>
          </TableHeader>
          <TableBody>
            {filtered.length > 0 ? (
              filtered.map((app) => (
                <TableRow key={app.id}>
                  <TableCell>
                    <div className="font-bold text-foreground">{app.applicantName}</div>
                    <div className="text-xs text-muted-foreground">{app.applicantEmail}</div>
                  </TableCell>
                  <TableCell className="max-w-[240px]">
                    <div className="text-sm font-semibold text-foreground truncate">{app.headline}</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {(app.expertiseCategories || []).slice(0, 2).map((cat) => (
                        <Badge key={cat} variant="primary" size="sm">
                          {cat}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums">
                    {new Date(app.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    {app.status === 'PENDING' && <Badge variant="pending" size="sm">Pending</Badge>}
                    {app.status === 'APPROVED' && <Badge variant="verified" size="sm">Approved</Badge>}
                    {app.status === 'REJECTED' && <Badge variant="danger" size="sm">Rejected</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setInspecting(app);
                          setRemarks(app.remarks || '');
                        }}
                        icon={<Eye size={13} />}
                      >
                        Review
                      </Button>
                      {app.status === 'PENDING' && (
                        <Button
                          size="sm"
                          variant="primary"
                          isLoading={submittingId === app.id}
                          onClick={() => void handleDecision(app, 'APPROVE', 'Approved by Administrator')}
                          icon={<Check size={13} />}
                        >
                          Approve
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="p-9 text-center">
                  <EmptyState
                    icon={<GraduationCap size={28} />}
                    title="No Instructor Applications Found"
                    description="No learner applications match your current status filter."
                  />
                </td>
              </tr>
            )}
          </TableBody>
        </Table>
      )}

      <Modal
        isOpen={Boolean(inspecting)}
        onClose={() => setInspecting(null)}
        title={inspecting ? `Instructor Application: ${inspecting.applicantName}` : ''}
        subtitle={inspecting ? inspecting.applicantEmail : ''}
        maxWidth={640}
      >
        {inspecting && (
          <div className="space-y-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Headline
              </div>
              <div className="text-sm font-bold text-foreground">{inspecting.headline}</div>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Bio &amp; Teaching Background
              </div>
              <p className="text-sm text-foreground bg-surface-subtle border border-border rounded-xl p-3.5 leading-relaxed m-0 whitespace-pre-wrap">
                {inspecting.bio}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(inspecting.expertiseCategories || []).map((cat) => (
                <Badge key={cat} variant="primary" size="sm">
                  {cat}
                </Badge>
              ))}
            </div>

            {inspecting.portfolioUrl && (
              <a
                href={inspecting.portfolioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-sky-400 hover:underline"
              >
                <span>Open Applicant Portfolio</span>
                <ExternalLink size={13} />
              </a>
            )}

            {inspecting.motivation && (
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                  Planned Course Pitch
                </div>
                <p className="text-xs text-muted-foreground m-0">{inspecting.motivation}</p>
              </div>
            )}

            {inspecting.status === 'PENDING' ? (
              <div className="space-y-3 pt-2 border-t border-border">
                <label className="block text-xs font-bold text-foreground">
                  Review Remarks (Required if rejecting)
                </label>
                <textarea
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  rows={2}
                  placeholder="Provide approval notes or specific revision requirements..."
                  className="w-full rounded-xl border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-blue-600"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    variant="danger"
                    isLoading={submittingId === inspecting.id}
                    onClick={() => void handleDecision(inspecting, 'REJECT')}
                    icon={<X size={14} />}
                  >
                    Reject
                  </Button>
                  <Button
                    variant="primary"
                    isLoading={submittingId === inspecting.id}
                    onClick={() => void handleDecision(inspecting, 'APPROVE', remarks || 'Approved by Administrator')}
                    icon={<Check size={14} />}
                  >
                    Approve Instructor Role
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-surface-subtle border border-border p-3 text-xs text-muted-foreground">
                Status: <strong>{inspecting.status}</strong>
                {inspecting.remarks ? ` — ${inspecting.remarks}` : ''}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
