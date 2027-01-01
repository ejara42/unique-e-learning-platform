import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  Calendar,
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Share2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../api';
import { ICertificate, ICertificateBrandingSnapshot } from '../types';
import {
  buildLinkedInCertificationUrl,
  copyCertificateVerifyLink,
} from '../lib/certificates';
import { Badge, Button } from '../components/ui';

type VerificationState =
  | { kind: 'loading' }
  | {
      kind: 'found';
      valid: boolean;
      status: 'VALID' | 'REVOKED';
      certificate: ICertificate;
      branding: ICertificateBrandingSnapshot | null;
      message: string;
    }
  | { kind: 'not_found'; message: string }
  | { kind: 'error'; message: string };

function sanitizeHexColor(value: string | undefined, fallback: string): string {
  return value && /^#[0-9A-Fa-f]{6}$/.test(value.trim()) ? value.trim() : fallback;
}

/**
 * Dedicated, read-only public shareable credential verification page (/verify/:code).
 * Opened via PDF QR codes, learner "Share Certificate" links, or LinkedIn credentials —
 * mirrors the Coursera / Udemy credential page without placing any lookup widget on the homepage.
 */
export const CertificateVerifyPage: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const [state, setState] = useState<VerificationState>({ kind: 'loading' });
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const certCode = code?.trim();
    if (!certCode) {
      setState({
        kind: 'not_found',
        message: 'No credential identifier was provided in this verification link.',
      });
      return;
    }

    setState({ kind: 'loading' });
    api
      .verifyCertificate(certCode)
      .then((res) => {
        if (cancelled) return;
        setState({
          kind: 'found',
          valid: Boolean(res.valid && res.status === 'VALID'),
          status: res.status === 'REVOKED' ? 'REVOKED' : 'VALID',
          certificate: res.certificate,
          branding: res.branding || res.certificate?.brandingSnapshot || null,
          message: res.message,
        });
      })
      .catch((err: any) => {
        if (cancelled) return;
        if (err?.status === 404) {
          setState({
            kind: 'not_found',
            message:
              err?.message ||
              'This credential could not be found in the EduSphere certificate registry.',
          });
          return;
        }
        setState({
          kind: 'error',
          message:
            err?.message ||
            'Unable to contact the credential verification registry right now.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [code]);

  const handleDownloadPdf = async (certCode: string) => {
    setDownloading(true);
    try {
      const blob = await api.downloadCertificatePdf(certCode);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${certCode}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success('Official certificate PDF downloaded.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to generate PDF certificate.');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyShareLink = async (certCode: string) => {
    try {
      await copyCertificateVerifyLink(certCode);
      setCopied(true);
      toast.success('Shareable verification link copied.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to copy link from this browser.');
    }
  };

  if (state.kind === 'loading') {
    return (
      <main className="flex-1 min-h-[70vh] flex flex-col items-center justify-center gap-3 px-4 py-20 bg-background text-muted-foreground">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-sky-400" />
        <p className="text-sm font-semibold">Verifying credential authenticity…</p>
      </main>
    );
  }

  if (state.kind === 'not_found' || state.kind === 'error') {
    return (
      <main className="flex-1 min-h-[70vh] flex items-center justify-center px-4 py-16 bg-background">
        <div className="max-w-lg w-full rounded-3xl border border-border bg-card p-8 sm:p-10 text-center shadow-elevated space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-300 flex items-center justify-center mx-auto">
            <ShieldAlert size={32} />
          </div>
          <Badge variant="pending" size="md">
            {state.kind === 'not_found' ? 'Invalid or Unknown Credential' : 'Verification Unavailable'}
          </Badge>
          <h1 className="text-2xl font-extrabold text-foreground tracking-tight m-0">
            {state.kind === 'not_found' ? 'Certificate Not Found' : 'Verification Service Error'}
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed m-0">
            {state.message}
          </p>
          {code && (
            <div className="text-xs text-muted-foreground">
              Reference checked: <code className="font-mono text-foreground">{code}</code>
            </div>
          )}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="primary"
              size="md"
              onClick={() => navigate('/courses')}
              icon={<Compass size={15} />}
            >
              Browse Marketplace
            </Button>
            <Button variant="secondary" size="md" onClick={() => navigate('/')}>
              Return Home
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const { certificate, branding, valid, status, message } = state;
  const primaryColor = sanitizeHexColor(
    branding?.primaryColor || certificate.brandingSnapshot?.primaryColor,
    '#1D4ED8'
  );
  const secondaryColor = sanitizeHexColor(
    branding?.secondaryColor || certificate.brandingSnapshot?.secondaryColor,
    '#0F172A'
  );
  const issuerName =
    branding?.institutionName ||
    certificate.brandingSnapshot?.institutionName ||
    certificate.institutionName ||
    'EduSphere Marketplace';
  const signatoryName =
    branding?.signatoryName || certificate.brandingSnapshot?.signatoryName || 'Authorized Signatory';
  const signatoryTitle =
    branding?.signatoryTitle || certificate.brandingSnapshot?.signatoryTitle || 'Lead Course Instructor';
  const formattedIssueDate = certificate.issueDate
    ? new Date(certificate.issueDate).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';
  const formattedCompletedDate = certificate.completedAt
    ? new Date(certificate.completedAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';
  const formattedRevokedDate = certificate.revokedAt
    ? new Date(certificate.revokedAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';
  const instructorDisplay =
    certificate.instructorName || branding?.signatoryName || signatoryName;
  const linkedInUrl = buildLinkedInCertificationUrl(certificate, branding);

  return (
    <main className="flex-1 bg-background py-10 sm:py-14 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Verification Status Banner */}
        <div
          className={
            valid
              ? 'rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/90 dark:bg-emerald-500/15 px-5 py-4 flex flex-wrap items-center justify-between gap-4'
              : 'rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50/90 dark:bg-red-500/15 px-5 py-4 flex flex-wrap items-center justify-between gap-4'
          }
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className={
                valid
                  ? 'w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0'
                  : 'w-11 h-11 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0'
              }
            >
              {valid ? <ShieldCheck size={22} /> : <ShieldAlert size={22} />}
            </div>
            <div className="min-w-0">
              <div
                className={
                  valid
                    ? 'text-sm font-extrabold text-emerald-900 dark:text-emerald-200'
                    : 'text-sm font-extrabold text-red-900 dark:text-red-200'
                }
              >
                {valid ? 'Verified Course Certificate' : 'Revoked Credential'}
              </div>
              <p
                className={
                  valid
                    ? 'text-xs sm:text-sm text-emerald-800/90 dark:text-emerald-200/90 m-0'
                    : 'text-xs sm:text-sm text-red-800/90 dark:text-red-200/90 m-0'
                }
              >
                {message}
              </p>
            </div>
          </div>

          <Badge variant={valid ? 'verified' : 'danger'} size="md">
            {status}
          </Badge>
        </div>

        {/* Digital Certificate Showcase Card (Coursera / Udemy white parchment paper in both light & dark modes) */}
        <article
          className="relative overflow-hidden rounded-3xl bg-white text-slate-900 border-2 shadow-elevated p-6 sm:p-10 lg:p-12"
          style={{ borderColor: valid ? primaryColor : '#B91C1C' }}
        >
          <div
            className="pointer-events-none absolute inset-3 rounded-2xl border opacity-50"
            style={{ borderColor: valid ? secondaryColor : '#DC2626' }}
          />
          {!valid && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden z-20"
            >
              <span className="-rotate-[22deg] text-6xl sm:text-8xl font-black tracking-[0.2em] text-red-600/15 select-none">
                REVOKED
              </span>
            </div>
          )}

          <div className="relative z-10 flex flex-col items-center text-center space-y-6">
            {/* Issuer Header */}
            <div className="flex flex-col items-center gap-2">
              <div
                className="w-14 h-14 rounded-2xl text-white flex items-center justify-center shadow-sm"
                style={{ backgroundColor: valid ? primaryColor : '#B91C1C' }}
              >
                <Award size={28} />
              </div>
              <div className="text-xs font-extrabold uppercase tracking-[0.2em] text-slate-500">
                {issuerName}
              </div>
              {branding?.portalTagline && (
                <div className="text-xs text-slate-500 italic">{branding.portalTagline}</div>
              )}
            </div>

            <div className="space-y-2 max-w-2xl">
              <p className="text-xs sm:text-sm uppercase tracking-[0.16em] text-slate-500 font-semibold m-0">
                {certificate.achievementTitle ||
                  (certificate.type === 'ACHIEVEMENT'
                    ? 'Certificate of Achievement'
                    : 'Certificate of Course Completion')}
              </p>
              <p className="text-sm text-slate-500 m-0">This certifies that</p>
              <h1
                className="text-3xl sm:text-4xl lg:text-5xl font-serif font-bold tracking-tight m-0 break-words"
                style={{ color: valid ? secondaryColor : '#991B1B' }}
              >
                {certificate.learnerName}
              </h1>
              <p className="text-sm text-slate-600 pt-2 m-0">
                has successfully completed all required coursework and assessments for
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 m-0 leading-snug">
                {certificate.courseTitle}
              </h2>
            </div>

            {/* Metadata Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-3xl pt-4 border-t border-slate-200 text-left sm:text-center">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                  Instructor / Signatory
                </div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{instructorDisplay}</div>
                <div className="text-xs text-slate-600">{signatoryTitle}</div>
              </div>

              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500 inline-flex items-center gap-1">
                  <Calendar size={12} />
                  <span>Date Issued</span>
                </div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{formattedIssueDate}</div>
                <div className="text-xs text-slate-600">
                  {formattedCompletedDate ? `Completed ${formattedCompletedDate} • ` : ''}
                  Grade: <strong className="text-slate-900">{certificate.gradePercentage}%</strong>
                </div>
              </div>

              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                  Certificate ID
                </div>
                <code className="block text-xs sm:text-sm font-mono font-bold text-slate-900 mt-0.5 break-all">
                  {certificate.certificateNumber}
                </code>
                {certificate.verificationHash && (
                  <div
                    className="text-[10px] font-mono text-slate-500 mt-0.5 truncate"
                    title={certificate.verificationHash}
                  >
                    SHA-256: {certificate.verificationHash.slice(0, 16)}…
                  </div>
                )}
              </div>
            </div>

            {!valid && (certificate.revocationReason || formattedRevokedDate) && (
              <div className="w-full max-w-3xl rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-900 font-semibold">
                {formattedRevokedDate ? `Revoked on ${formattedRevokedDate}. ` : ''}
                {certificate.revocationReason ? `Reason: ${certificate.revocationReason}` : ''}
              </div>
            )}
          </div>
        </article>

        {/* Action & Sharing Bar */}
        <section className="rounded-2xl border border-border bg-card p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-foreground flex items-center gap-2">
              <Share2 size={16} className="text-blue-700 dark:text-sky-400" />
              <span>Download &amp; Share Credential</span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 m-0">
              {valid
                ? 'Share this permanent verification link on resumes, portfolios, or LinkedIn.'
                : 'Revoked credentials remain auditable in PDF form and cannot be added as active LinkedIn licenses.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="primary"
              size="md"
              isLoading={downloading}
              onClick={() => void handleDownloadPdf(certificate.certificateNumber)}
              icon={<Download size={15} />}
            >
              Download Official PDF
            </Button>

            <Button
              variant="secondary"
              size="md"
              onClick={() => void handleCopyShareLink(certificate.certificateNumber)}
              icon={copied ? <Check size={15} /> : <Copy size={15} />}
            >
              {copied ? 'Link Copied' : 'Copy Share Link'}
            </Button>

            {valid && (
              <a
                href={linkedInUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl text-sm font-bold border border-border bg-surface hover:bg-surface-subtle text-foreground transition-colors no-underline"
              >
                <ExternalLink size={15} />
                <span>Add to LinkedIn</span>
              </a>
            )}
          </div>
        </section>

        {/* Footer Return Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Button variant="secondary" size="sm" onClick={() => navigate('/courses')} icon={<Compass size={14} />}>
            Explore Courses
          </Button>
          <span className="text-xs text-muted-foreground">
            Issued via EduSphere Credential Registry • Permanent tamper-evident verification record
          </span>
        </div>
      </div>
    </main>
  );
};
