import React, { useState } from 'react';
import { IInstructorApplication, InstructorDegreeLevel } from '../../types';
import { api } from '../../api';
import {
  Check,
  X,
  Eye,
  ExternalLink,
  Search,
  GraduationCap,
  CheckCircle2,
  Globe,
  Briefcase,
  Phone,
  Video,
} from 'lucide-react';

const DEGREE_LABELS: Record<InstructorDegreeLevel, string> = {
  HIGH_SCHOOL: 'High School / Secondary',
  DIPLOMA_TVET: 'Diploma / TVET',
  BACHELORS: "Bachelor's Degree",
  MASTERS: "Master's Degree",
  DOCTORATE: 'Doctorate (PhD)',
  PROFESSIONAL_CERT: 'Professional Certification',
  INDUSTRY_EXPERT: 'Industry Practitioner',
};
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
                    {app.phoneNumber && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">{app.phoneNumber}</div>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[260px]">
                    <div className="text-sm font-semibold text-foreground truncate">{app.headline}</div>
                    {(app.degreeLevel || app.yearsOfExperience !== undefined) && (
                      <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                        {[
                          app.degreeLevel ? DEGREE_LABELS[app.degreeLevel] : null,
                          app.yearsOfExperience !== undefined ? `${app.yearsOfExperience} yrs exp.` : null,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    )}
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
        maxWidth={700}
      >
        {inspecting && (
          <div className="space-y-5">
            {/* Academic & Experience Summary Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-surface-subtle border border-border p-4 text-xs">
              <div>
                <div className="font-semibold uppercase tracking-wider text-[10px] text-muted-foreground">
                  Degree / Qualification
                </div>
                <div className="font-bold text-foreground mt-0.5">
                  {inspecting.degreeLevel ? DEGREE_LABELS[inspecting.degreeLevel] : 'Not specified'}
                </div>
              </div>
              <div>
                <div className="font-semibold uppercase tracking-wider text-[10px] text-muted-foreground">
                  Field of Study
                </div>
                <div className="font-bold text-foreground mt-0.5">
                  {inspecting.fieldOfStudy || 'Not specified'}
                </div>
              </div>
              <div>
                <div className="font-semibold uppercase tracking-wider text-[10px] text-muted-foreground flex items-center gap-1">
                  <Briefcase size={11} /> Organization / Institution
                </div>
                <div className="font-bold text-foreground mt-0.5">
                  {inspecting.institutionOrCompany || 'Independent'}
                </div>
              </div>
              <div>
                <div className="font-semibold uppercase tracking-wider text-[10px] text-muted-foreground">
                  Teaching / Industry Experience
                </div>
                <div className="font-bold text-foreground mt-0.5 tabular-nums">
                  {inspecting.yearsOfExperience !== undefined
                    ? `${inspecting.yearsOfExperience} ${inspecting.yearsOfExperience === 1 ? 'year' : 'years'}`
                    : 'Not specified'}
                </div>
              </div>
              {inspecting.phoneNumber && (
                <div>
                  <div className="font-semibold uppercase tracking-wider text-[10px] text-muted-foreground flex items-center gap-1">
                    <Phone size={11} /> Phone Number
                  </div>
                  <div className="font-bold text-foreground mt-0.5">{inspecting.phoneNumber}</div>
                </div>
              )}
              {inspecting.teachingLanguages && inspecting.teachingLanguages.length > 0 && (
                <div>
                  <div className="font-semibold uppercase tracking-wider text-[10px] text-muted-foreground flex items-center gap-1">
                    <Globe size={11} /> Teaching Languages
                  </div>
                  <div className="font-bold text-foreground mt-0.5">
                    {inspecting.teachingLanguages.join(', ')}
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Instructor Headline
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

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                Expertise Areas
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(inspecting.expertiseCategories || []).map((cat) => (
                  <Badge key={cat} variant="primary" size="sm">
                    {cat}
                  </Badge>
                ))}
              </div>
            </div>

            {/* External Verification Links */}
            {(inspecting.portfolioUrl || inspecting.linkedinOrAcademicUrl || inspecting.sampleLessonUrl) && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Portfolio &amp; Verification Links
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {inspecting.portfolioUrl && (
                    <a
                      href={inspecting.portfolioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:underline"
                    >
                      <span>Personal Portfolio</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                  {inspecting.linkedinOrAcademicUrl && (
                    <a
                      href={inspecting.linkedinOrAcademicUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-subtle border border-border text-xs font-semibold text-foreground hover:border-blue-500 hover:underline"
                    >
                      <span>LinkedIn / Academic Profile</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                  {inspecting.sampleLessonUrl && (
                    <a
                      href={inspecting.sampleLessonUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-500/10 border border-teal-200 dark:border-teal-500/30 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:underline"
                    >
                      <Video size={12} />
                      <span>Sample Lesson Video</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
            )}

            {inspecting.motivation && (
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                  First Course Proposal &amp; Teaching Goals
                </div>
                <p className="text-xs text-foreground bg-surface-subtle border border-border rounded-xl p-3 leading-relaxed m-0 whitespace-pre-wrap">
                  {inspecting.motivation}
                </p>
              </div>
            )}

            {inspecting.agreesToGuidelines && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 size={14} />
                <span>Applicant confirmed EduSphere Instructor Quality &amp; Integrity Standards</span>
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
