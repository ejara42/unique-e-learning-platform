import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { ICertificate, ICertificateBrandingSnapshot } from '../types';
import { cn } from '../lib/utils';
import {
  ShieldCheck,
  CheckCircle2,
  Search,
  Download,
  Printer,
  Share2,
  AlertCircle,
  ArrowLeft,
  RefreshCw,
  Lock,
  ExternalLink,
  Award,
} from 'lucide-react';
import { Button, Badge, ToastViewport, useToast, TextReveal } from '../components/ui';

/* ─── Shimmer Skeleton ──────────────────────────────────────────────────── */
const SkeletonLine: React.FC<{ widthClass?: string; heightClass?: string }> = ({
  widthClass = 'w-full',
  heightClass = 'h-3.5',
}) => <div className={cn('rounded-md bg-muted animate-pulse', widthClass, heightClass)} />;

const CertificateSkeleton: React.FC = () => (
  <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-md">
    <div className="h-12 bg-emerald-50 dark:bg-emerald-500/15 border-b border-emerald-200 dark:border-emerald-500/30" />
    <div className="px-8 py-9">
      <div className="flex justify-between mb-7">
        <SkeletonLine widthClass="w-36" heightClass="h-4" />
        <SkeletonLine widthClass="w-24" heightClass="h-4" />
      </div>
      <div className="flex flex-col items-center gap-3">
        <SkeletonLine widthClass="w-56" heightClass="h-3" />
        <SkeletonLine widthClass="w-72" heightClass="h-9" />
        <SkeletonLine widthClass="w-80 max-w-full" heightClass="h-3" />
        <SkeletonLine widthClass="w-60" heightClass="h-5" />
        <div className="grid grid-cols-3 gap-3 w-full mt-4">
          <SkeletonLine heightClass="h-12" />
          <SkeletonLine heightClass="h-12" />
          <SkeletonLine heightClass="h-12" />
        </div>
      </div>
    </div>
    <div className="h-14 bg-surface-subtle border-t border-border" />
  </div>
);

/* ─── Offline QR code generator via qrcode library ──────────────────────── */
const QrImage: React.FC<{ data: string; size?: number }> = ({ data, size = 100 }) => {
  const [src, setSrc] = useState<string>('');

  useEffect(() => {
    let active = true;
    const defaultVerifyUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/verify` : 'https://edusphere.io/verify';
    QRCode.toDataURL(data || defaultVerifyUrl, {
      width: size * 2,
      margin: 1,
      color: { dark: '#1E293B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setSrc('');
      });
    return () => {
      active = false;
    };
  }, [data, size]);

  if (!src) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-mono text-slate-400"
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="Scan to verify"
      width={size}
      height={size}
      className="block rounded"
    />
  );
};

/* ─── Main Component ────────────────────────────────────────────────────── */
export const CertificateVerifyPage: React.FC = () => {
  const { code: routeCode } = useParams<{ code?: string }>();
  const { verificationCode, setVerificationCode, setCurrentPage, currentUser, activeTenant } = useApp();
  const { toast, showToast, dismissToast } = useToast();
  const initialCode = routeCode || verificationCode || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('code') || '' : '');
  const [searchInput, setSearchInput] = useState(initialCode);
  const [hasSearched, setHasSearched] = useState(Boolean(initialCode));
  const [certData, setCertData] = useState<ICertificate | null>(null);
  const [certBranding, setCertBranding] = useState<ICertificateBrandingSnapshot | null>(null);
  const [isValid, setIsValid] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [myCertificates, setMyCertificates] = useState<ICertificate[]>([]);
  const certificateRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (currentUser?.id) {
      api.getCertificates()
        .then((res) => {
          if (res?.certificates) setMyCertificates(res.certificates);
        })
        .catch(() => {});
    }
  }, [currentUser]);

  const fetchVerification = async (code: string) => {
    if (!code.trim()) return;
    setIsLoading(true);
    setHasSearched(true);
    setCertData(null);
    setCertBranding(null);
    try {
      const res: any = await api.verifyCertificate(code.trim());
      setIsValid(res.valid);
      setCertData(res.certificate || null);
      setCertBranding(res.branding || null);
      setStatusMessage(res.message);
    } catch {
      setIsValid(false);
      setCertData(null);
      setCertBranding(null);
      setStatusMessage('Invalid or unrecognized credential identifier.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const activeCode = routeCode || verificationCode || new URLSearchParams(window.location.search).get('code') || '';
    if (activeCode) {
      setSearchInput(activeCode);
      void fetchVerification(activeCode);
    }
  }, [routeCode, verificationCode]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchVerification(searchInput);
  };

  const handlePrint = () => {
    showToast({ title: 'Opening print dialog…', description: 'Your certificate will print in high resolution.', tone: 'info' });
    window.print();
  };

  const handleShare = async () => {
    const link = `${window.location.origin}/verify/${certData?.certificateNumber || searchInput}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'EduSphere Academic Credential', url: link });
      } else {
        await navigator.clipboard.writeText(link);
        showToast({ title: 'Link copied!', description: 'The credential verification link is in your clipboard.', tone: 'success' });
      }
    } catch {
      /* cancelled or denied */
    }
  };

  const handleReset = () => {
    setCertData(null);
    setCertBranding(null);
    setHasSearched(false);
    setIsValid(true);
    setStatusMessage('');
    setSearchInput('');
    setVerificationCode?.('');
  };

  /* ── Issue date formatter ── */
  const fmtDate = (d: string) =>
    new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

  const cornerClasses: Record<'topleft' | 'topright' | 'bottomleft' | 'bottomright', string> = {
    topleft: 'top-5 left-5 border-t-[2.5px] border-l-[2.5px] rounded-tl',
    topright: 'top-5 right-5 border-t-[2.5px] border-r-[2.5px] rounded-tr',
    bottomleft: 'bottom-5 left-5 border-b-[2.5px] border-l-[2.5px] rounded-bl',
    bottomright: 'bottom-5 right-5 border-b-[2.5px] border-r-[2.5px] rounded-br',
  };

  /* ─── Render ─────────────────────────────────────────────────────────── */
  return (
    <>
      <ToastViewport toast={toast} onDismiss={dismissToast} />

      {/* ── Print-isolated wrapper ── */}
      <div id="certificate-print-root" className="contents">
        <div className="relative bg-mesh-hero aurora-mesh-surface min-h-screen px-4 sm:px-6 pt-8 sm:pt-12 pb-24 print:bg-white print:p-0 text-foreground">
          <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern opacity-40 dark:opacity-20 pointer-events-none print:hidden" />
          <div className="relative z-10 max-w-[880px] mx-auto">
            {/* ── Back button ── */}
            <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
              <button
                type="button"
                onClick={() => setCurrentPage('landing')}
                className="inline-flex items-center gap-1.5 bg-card/95 hover:bg-card text-foreground border border-border rounded-xl px-4 py-2 font-semibold text-xs sm:text-sm cursor-pointer shadow-xs hover:shadow-soft transition-all"
              >
                <ArrowLeft size={14} /> Back to Catalog
              </button>

              {certData && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-bold">
                  <Lock size={12} /> SHA-256 Tamper-Evident
                </div>
              )}
            </div>

            {/* ── Page header ── */}
            <div className="text-center mb-9 print:hidden">
              <div className="inline-flex items-center gap-2 bg-card/90 border border-blue-200/80 dark:border-blue-500/30 text-blue-800 dark:text-sky-300 px-4 py-1.5 rounded-full font-bold text-xs tracking-wide mb-4 shadow-xs">
                <ShieldCheck size={14} className="text-blue-600 dark:text-sky-400" />
                <span>Public Cryptographic Credential Ledger</span>
              </div>

              <TextReveal
                as="h1"
                inView={false}
                delay={0.08}
                duration={1.15}
                className="text-2xl sm:text-4xl font-extrabold text-foreground tracking-tight m-0 mb-3 leading-tight"
              >
                Get Certificate &amp; Credential Verification
              </TextReveal>
              <TextReveal
                as="p"
                inView={false}
                delay={0.22}
                duration={1.05}
                className="text-muted-foreground text-sm sm:text-base max-w-xl mx-auto leading-relaxed"
              >
                Learners, employers, ministries, and universities can retrieve, download, and verify authentic completion and achievement certificates issued by accredited EduSphere institutions.
              </TextReveal>
            </div>

            {/* ── Search form ── */}
            <form
              onSubmit={handleSearch}
              className="flex flex-col sm:flex-row gap-2.5 max-w-[660px] mx-auto mb-10 p-1.5 rounded-2xl bg-card/95 border border-border shadow-soft focus-within:border-blue-500/60 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all print:hidden"
            >
              <div className="relative flex-1 flex items-center">
                <Search
                  size={17}
                  className="text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter unique Certificate Code (e.g. EDU-XXXX-XXXX-XXXX)"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-transparent text-sm sm:text-base text-foreground outline-none placeholder:text-muted-foreground"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isLoading}
                className="h-11 px-7 rounded-xl font-bold shrink-0"
              >
                {isLoading ? 'Verifying…' : 'Verify Credential'}
              </Button>
            </form>

            {/* ── Direct Access to User's Earned Certificates ── */}
            {!hasSearched && myCertificates.length > 0 && (
              <div className="bg-card rounded-2xl border border-border px-6 py-5 mb-9 shadow-sm print:hidden">
                <div className="flex items-center gap-2 mb-2">
                  <Award size={18} className="text-blue-600 dark:text-sky-400" />
                  <h3 className="text-base font-extrabold text-foreground m-0">
                    Your Earned Certificates ({myCertificates.length})
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0 mb-4">
                  Click "Get Certificate" below to open the official verifiable certificate with cryptographic SHA-256 seal and print or download in high resolution.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {myCertificates.map((c) => (
                    <div
                      key={c.id}
                      className="bg-surface-subtle border border-border rounded-xl p-3.5 flex flex-col justify-between gap-2.5 card-hover-lift hover:border-blue-300/80 dark:hover:border-sky-500/40"
                    >
                      <div>
                        <div className="font-bold text-sm text-foreground">
                          {c.courseTitle}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          Code: <code className="font-mono text-foreground">{c.certificateNumber}</code>
                        </div>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2 py-0.5 rounded">
                          Grade: {c.gradePercentage}%
                        </span>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setSearchInput(c.certificateNumber);
                            fetchVerification(c.certificateNumber);
                          }}
                        >
                          <Award size={13} />
                          <span>Get Certificate</span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── Loading skeleton ── */}
            {isLoading && <CertificateSkeleton />}

            {/* ── Certificate preview (VALID or REVOKED) ── */}
            {!isLoading && certData && (() => {
              const isRevoked = !isValid || certData.status === 'REVOKED';
              const snap = certData.brandingSnapshot;
              const tenantMatch =
                activeTenant && certData.tenantId && activeTenant.id === certData.tenantId
                  ? activeTenant.branding
                  : null;
              const effectiveBranding: ICertificateBrandingSnapshot = {
                institutionName:
                  snap?.institutionName ||
                  certBranding?.institutionName ||
                  certData.institutionName ||
                  (activeTenant && certData.tenantId === activeTenant.id ? activeTenant.name : undefined) ||
                  'Accredited Institution',
                logoUrl: snap?.logoUrl ?? certBranding?.logoUrl ?? tenantMatch?.logoUrl,
                sealImageUrl: snap?.sealImageUrl ?? certBranding?.sealImageUrl ?? tenantMatch?.sealImageUrl,
                primaryColor: snap?.primaryColor ?? certBranding?.primaryColor ?? tenantMatch?.primaryColor,
                secondaryColor: snap?.secondaryColor ?? certBranding?.secondaryColor ?? tenantMatch?.secondaryColor,
                portalTagline: snap?.portalTagline ?? certBranding?.portalTagline ?? tenantMatch?.portalTagline,
                signatoryName: snap?.signatoryName ?? certBranding?.signatoryName ?? tenantMatch?.signatoryName,
                signatoryTitle: snap?.signatoryTitle ?? certBranding?.signatoryTitle ?? tenantMatch?.signatoryTitle,
              };

              const brandPrimary =
                effectiveBranding.primaryColor && /^#[0-9A-Fa-f]{6}$/.test(effectiveBranding.primaryColor)
                  ? effectiveBranding.primaryColor
                  : '#1D4ED8';
              const brandSecondary =
                effectiveBranding.secondaryColor && /^#[0-9A-Fa-f]{6}$/.test(effectiveBranding.secondaryColor)
                  ? effectiveBranding.secondaryColor
                  : '#0F172A';
              const institutionName = effectiveBranding.institutionName || 'Accredited Institution';
              const instMonogram = (() => {
                const words = institutionName
                  .trim()
                  .split(/\s+/)
                  .filter((w) => w.length > 1 && !['of', 'and', 'the', 'for'].includes(w.toLowerCase()));
                if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
                return institutionName.trim().slice(0, 2).toUpperCase() || 'AC';
              })();

              const brandSignatoryName = effectiveBranding.signatoryName || 'Authorized Signatory';
              const brandSignatoryTitle =
                effectiveBranding.signatoryTitle || `Academic Registrar, ${institutionName}`;
              const brandLogoUrl = effectiveBranding.logoUrl;
              const brandSealUrl = effectiveBranding.sealImageUrl;
              const brandTagline = effectiveBranding.portalTagline;

              const isAchievement =
                certData.type === 'ACHIEVEMENT' || Boolean(certData.achievementTitle);
              const certificateHeading = certData.achievementTitle?.trim()
                ? certData.achievementTitle
                : Number(certData.gradePercentage || 0) >= 90
                  ? 'Certificate of Excellence'
                  : isAchievement
                    ? 'Certificate of Achievement'
                    : 'Certificate of Completion';

              const learnerDisplayName = certData.learnerName || (certData as any).studentName || 'Academic Scholar';

              return (
              <motion.div
                id="certificate-print-frame"
                ref={certificateRef}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className={cn(
                  'bg-white border rounded-2xl overflow-hidden shadow-xl print:shadow-none print:rounded-none',
                  isRevoked ? 'border-red-300' : 'border-slate-200 print:border-0'
                )}
              >
                {/* Status Banner (Screen only) */}
                {isRevoked ? (
                  <div className="bg-red-50 border-b border-red-200 px-6 py-3 flex items-center justify-between flex-wrap gap-2.5 print:hidden">
                    <div className="flex items-center gap-2 text-red-800 font-bold text-xs sm:text-sm">
                      <AlertCircle size={17} className="text-red-600 shrink-0" />
                      Credential Revoked • This certificate is no longer valid
                    </div>
                    <span className="text-[11px] text-red-800 font-extrabold font-mono tracking-wider">
                      STATUS: REVOKED
                    </span>
                  </div>
                ) : (
                  <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-3 flex items-center justify-between flex-wrap gap-2.5 print:hidden">
                    <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs sm:text-sm">
                      <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
                      Verified Official Credential • Cryptographically Authenticated
                    </div>
                    <span className="text-[11px] text-emerald-800 font-extrabold font-mono tracking-wider">
                      STATUS: VALID
                    </span>
                  </div>
                )}

                {/* ── Embossed A4-Proportioned Diploma Canvas ── */}
                <div className="p-3 sm:p-5 print:p-0 bg-gradient-to-br from-slate-50 via-white to-slate-100/80 print:bg-white">
                  <div
                    className="px-5 sm:px-10 pt-8 sm:pt-10 pb-8 relative overflow-hidden bg-[#FCFDFE] rounded-xl print:rounded-none border-[3px] shadow-inner print:shadow-none"
                    style={{ borderColor: isRevoked ? '#B91C1C' : brandPrimary }}
                  >
                    {/* Inner double hairline rules */}
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-2 rounded-lg print:rounded-none border"
                      style={{ borderColor: brandSecondary }}
                    />
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-3 rounded-lg print:rounded-none border border-slate-300/70"
                    />

                    {/* Subtle center seal watermark */}
                    <div
                      aria-hidden
                      className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 opacity-[0.04]"
                    >
                      <div
                        className="w-64 h-64 rounded-full border-4 flex items-center justify-center"
                        style={{ borderColor: brandPrimary }}
                      >
                        <div
                          className="w-52 h-52 rounded-full border-2 flex items-center justify-center font-serif text-5xl font-bold tracking-widest"
                          style={{ borderColor: brandSecondary, color: brandSecondary }}
                        >
                          {instMonogram}
                        </div>
                      </div>
                    </div>

                    {/* Prominent REVOKED diagonal watermark */}
                    {isRevoked && (
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                      >
                        <span className="text-5xl sm:text-7xl font-black tracking-[0.22em] text-red-600/25 border-4 border-red-600/25 px-8 py-3 rounded-xl -rotate-12 select-none uppercase">
                          REVOKED
                        </span>
                      </div>
                    )}

                    {/* Decorative corner brackets */}
                    {(['topleft', 'topright', 'bottomleft', 'bottomright'] as const).map((pos) => (
                      <div
                        key={pos}
                        aria-hidden
                        className={cn('absolute w-9 h-9 pointer-events-none', cornerClasses[pos])}
                        style={{ borderColor: isRevoked ? '#DC2626' : '#B45309' }}
                      />
                    ))}

                    <div className="relative z-10">
                      {/* Header: Institution Logo + Name + Verification Badge */}
                      <div
                        className="flex justify-between items-center pb-5 mb-7 gap-4 flex-wrap border-b-2"
                        style={{ borderColor: brandPrimary }}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          {brandLogoUrl ? (
                            <div className="w-14 h-14 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 shadow-xs">
                              <img
                                src={brandLogoUrl}
                                alt={`${institutionName} logo`}
                                className="max-w-full max-h-full object-contain"
                              />
                            </div>
                          ) : (
                            <div
                              className="w-14 h-14 rounded-xl flex items-center justify-center font-serif font-bold text-xl text-white shrink-0 shadow-xs"
                              style={{ backgroundColor: brandPrimary }}
                            >
                              {instMonogram}
                            </div>
                          )}

                          <div className="min-w-0">
                            <div
                              className="font-serif text-base sm:text-lg font-extrabold tracking-wide uppercase leading-snug"
                              style={{ color: brandSecondary }}
                            >
                              {institutionName}
                            </div>
                            {brandTagline && (
                              <div className="font-serif italic text-xs text-slate-600 mt-0.5">
                                {brandTagline}
                              </div>
                            )}
                          </div>
                        </div>

                        <div
                          className={cn(
                            'px-3.5 py-1.5 rounded-full text-[11px] font-extrabold tracking-wider uppercase border shrink-0',
                            isRevoked
                              ? 'bg-red-50 border-red-200 text-red-700'
                              : 'bg-slate-50 text-slate-800'
                          )}
                          style={!isRevoked ? { borderColor: brandPrimary, color: brandPrimary } : undefined}
                        >
                          {isRevoked ? 'Revoked Credential' : 'Verified Academic Record'}
                        </div>
                      </div>

                      {/* Title & Scholar Showcase */}
                      <div className="text-center mb-7">
                        <div
                          className="text-xs sm:text-sm tracking-[0.2em] uppercase font-extrabold mb-2"
                          style={{
                            color: isRevoked ? '#991B1B' : isAchievement ? '#B45309' : brandPrimary,
                          }}
                        >
                          {certificateHeading}
                        </div>
                        <div className="font-serif text-xs sm:text-sm text-slate-600 mb-3 italic">
                          This is to officially certify that
                        </div>

                        <h2
                          className={cn(
                            'font-serif font-extrabold text-slate-950 tracking-tight leading-tight mt-0 mb-2 mx-auto break-words max-w-2xl',
                            learnerDisplayName.length > 34 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                          )}
                        >
                          {learnerDisplayName}
                        </h2>

                        <div
                          className="w-48 h-0.5 mx-auto mb-3.5"
                          style={{ backgroundColor: isRevoked ? '#FCA5A5' : '#B45309' }}
                        />

                        <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto mb-3.5 leading-relaxed">
                          has satisfied all required coursework, assessments, and institutional academic standards for
                        </p>

                        <div
                          className={cn(
                            'font-serif font-extrabold mb-1 max-w-2xl mx-auto break-words',
                            (certData.courseTitle || '').length > 48 ? 'text-base sm:text-lg' : 'text-lg sm:text-2xl'
                          )}
                          style={{ color: brandSecondary }}
                        >
                          {certData.courseTitle}
                        </div>
                      </div>

                      {/* Metadata grid */}
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-4 py-3.5 bg-slate-50/90 rounded-xl border border-slate-200 text-xs sm:text-sm mb-6">
                        {[
                          {
                            label: 'CERTIFICATE NO.',
                            value: certData.certificateNumber,
                            mono: true,
                            primary: true,
                          },
                          { label: 'ISSUE DATE', value: fmtDate(certData.issueDate) },
                          { label: 'GRADE ACHIEVED', value: `${certData.gradePercentage}%` },
                          {
                            label: 'STATUS',
                            value: isRevoked ? 'REVOKED' : 'VALID',
                            danger: isRevoked,
                          },
                        ].map((item) => (
                          <div key={item.label}>
                            <div className="text-slate-500 text-[10px] font-bold tracking-wider mb-0.5">
                              {item.label}
                            </div>
                            <div
                              className={cn(
                                'font-bold break-all',
                                item.danger
                                  ? 'text-red-700'
                                  : item.primary
                                    ? 'text-blue-700'
                                    : 'text-slate-950',
                                item.mono ? 'font-mono text-xs' : 'text-xs sm:text-sm'
                              )}
                              style={!item.danger && item.primary ? { color: brandPrimary } : undefined}
                            >
                              {item.value}
                            </div>
                          </div>
                        ))}
                      </div>

                      {isRevoked && certData.revocationReason && (
                        <div className="mb-6 px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-center text-xs font-semibold text-red-800">
                          Revocation Reason: {certData.revocationReason}
                        </div>
                      )}

                      {/* Signatory + Official Seal + QR row */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 items-end gap-6 pt-5 border-t border-slate-200">
                        {/* Authorized Signatory */}
                        <div className="text-left">
                          <div className="font-serif text-base sm:text-lg text-slate-900 font-bold italic mb-1.5">
                            {brandSignatoryName}
                          </div>
                          <div className="text-[11px] text-slate-600 border-t border-slate-300 pt-1.5">
                            {brandSignatoryTitle}
                          </div>
                        </div>

                        {/* Official Institution Seal */}
                        <div className="flex flex-col items-center justify-center text-center">
                          {brandSealUrl ? (
                            <div className="w-16 h-16 rounded-full bg-white border border-slate-200 p-1 flex items-center justify-center shadow-xs mb-1.5">
                              <img
                                src={brandSealUrl}
                                alt="Official institutional seal"
                                className="max-w-full max-h-full rounded-full object-contain"
                              />
                            </div>
                          ) : (
                            <div
                              className="w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center mb-1.5 bg-white"
                              style={{ borderColor: brandPrimary }}
                            >
                              <span
                                className="text-[8px] font-extrabold tracking-widest uppercase"
                                style={{ color: brandPrimary }}
                              >
                                SEAL
                              </span>
                              <span
                                className="font-serif text-sm font-bold"
                                style={{ color: brandSecondary }}
                              >
                                {instMonogram}
                              </span>
                            </div>
                          )}
                          <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                            Official Institutional Seal
                          </div>
                        </div>

                        {/* QR Code */}
                        <div className="flex flex-col sm:items-end items-center">
                          <div className="border border-slate-200 rounded-lg p-1.5 inline-block bg-white shadow-xs">
                            {certData.qrCodeData ? (
                              <QrImage data={certData.qrCodeData} size={84} />
                            ) : (
                              <div className="w-[84px] h-[84px] flex items-center justify-center bg-slate-100 rounded">
                                <ShieldCheck size={32} className="text-slate-300" />
                              </div>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono mt-1.5 tracking-wider">
                            SCAN TO VERIFY
                          </div>
                        </div>
                      </div>

                      {/* SHA-256 hash strip */}
                      {((certData as any).verificationHash || (certData as any).hashStamp) && (
                        <div className="mt-5 px-3.5 py-2 bg-slate-100/90 rounded-lg border border-slate-200 flex items-center justify-center gap-2">
                          <Lock size={12} className="text-slate-500 shrink-0" />
                          <span className="text-[11px] text-slate-600 font-mono break-all">
                            SHA-256: {(certData as any).verificationHash || (certData as any).hashStamp}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* ── Actions bar ── */}
                <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-between items-center flex-wrap gap-2.5 print:hidden">
                  {isRevoked ? (
                    <>
                      <span className="text-xs font-bold text-red-700 flex items-center gap-1.5">
                        <AlertCircle size={14} />
                        Active certificate download &amp; printing are disabled for revoked credentials.
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleReset}
                        icon={<RefreshCw size={14} />}
                      >
                        Verify Another Certificate
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handlePrint}
                        icon={<Printer size={14} />}
                      >
                        Print / Download Certificate
                      </Button>

                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleShare}
                          icon={<Share2 size={14} />}
                        >
                          Share Link
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={async () => {
                            showToast({ title: 'Download started', description: 'Generating verified PDF certificate...', tone: 'info' });
                            try {
                              if (typeof api.downloadCertificatePdf === 'function') {
                                const blob = await api.downloadCertificatePdf(certData.certificateNumber);
                                const blobUrl = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = blobUrl;
                                a.download = `${certData.certificateNumber}.pdf`;
                                document.body.appendChild(a);
                                a.click();
                                a.remove();
                                URL.revokeObjectURL(blobUrl);
                                return;
                              }
                            } catch (err: any) {
                              if (err?.status === 403) {
                                showToast({
                                  title: 'PDF Export Restricted',
                                  description: err?.message || 'PDF credential export is disabled by institution settings.',
                                  tone: 'warning',
                                });
                                return;
                              }
                              // fallback to print dialog for network/dev issues
                            }
                            window.print();
                          }}
                          icon={<Download size={14} />}
                        >
                          Download PDF
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
              );
            })()}

            {/* ── Not found state ── */}
            {!isLoading && hasSearched && !certData && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="bg-card border border-red-200 dark:border-red-900/60 rounded-2xl px-6 sm:px-8 py-12 text-center shadow-sm"
              >
                <div className="w-16 h-16 rounded-full bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 flex items-center justify-center mx-auto mb-5">
                  <AlertCircle size={30} className="text-red-500 dark:text-red-400" />
                </div>

                <h3 className="text-xl font-extrabold text-foreground mb-2">
                  Credential Verification Failed
                </h3>

                <p className="text-muted-foreground text-sm max-w-md mx-auto mb-7 leading-relaxed">
                  {statusMessage ||
                    'The entered credential identifier could not be verified in the national cryptographic ledger. Ensure the code is entered exactly as printed on the certificate.'}
                </p>

                <div className="flex gap-2.5 justify-center flex-wrap">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleReset}
                    icon={<RefreshCw size={14} />}
                  >
                    Try Another Code
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setCurrentPage('landing')}
                    icon={<ExternalLink size={14} />}
                  >
                    Back to Platform
                  </Button>
                </div>
              </motion.div>
            )}

            {/* ── Trust footer ── */}
            <div className="mt-12 flex justify-center flex-wrap gap-5 print:hidden">
              {[
                { icon: <ShieldCheck size={13} />, text: 'Cryptographically signed with SHA-256' },
                { icon: <Lock size={13} />, text: 'Zero private data exposed' },
                { icon: <CheckCircle2 size={13} />, text: 'WCAG 2.1 AA Compliant' },
              ].map((item) => (
                <div
                  key={item.text}
                  className="flex items-center gap-1.5 text-xs text-muted-foreground font-semibold"
                >
                  <span className="text-blue-600 dark:text-sky-400">{item.icon}</span>
                  {item.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
