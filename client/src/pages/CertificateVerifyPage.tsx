import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { ICertificate } from '../types';
import { Logo } from '../components/Logo';
import { MinistryLogo } from '../components/MinistryLogo';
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
import { Button, Badge, ToastViewport, useToast } from '../components/ui';

/* ─── Shimmer Skeleton ──────────────────────────────────────────────────── */
const SkeletonLine: React.FC<{ widthClass?: string; heightClass?: string }> = ({
  widthClass = 'w-full',
  heightClass = 'h-3.5',
}) => <div className={cn('rounded-md bg-slate-200 animate-pulse', widthClass, heightClass)} />;

const CertificateSkeleton: React.FC = () => (
  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-md">
    <div className="h-12 bg-emerald-50 border-b border-emerald-200" />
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
    <div className="h-14 bg-slate-50 border-t border-slate-200" />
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
  const [certBranding, setCertBranding] = useState<any | null>(null);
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
        <div className="relative bg-mesh-hero min-h-screen px-4 sm:px-6 pt-8 sm:pt-12 pb-24 print:bg-white print:p-0 text-slate-900">
          <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern opacity-40 pointer-events-none print:hidden" />
          <div className="relative z-10 max-w-[880px] mx-auto">
            {/* ── Back button ── */}
            <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
              <button
                type="button"
                onClick={() => setCurrentPage('landing')}
                className="inline-flex items-center gap-1.5 bg-white/95 hover:bg-white text-slate-900 border border-slate-200/90 rounded-xl px-4 py-2 font-semibold text-xs sm:text-sm cursor-pointer shadow-xs hover:shadow-soft transition-all"
              >
                <ArrowLeft size={14} /> Back to Catalog
              </button>

              {certData && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-bold">
                  <Lock size={12} /> SHA-256 Tamper-Evident
                </div>
              )}
            </div>

            {/* ── Page header ── */}
            <div className="text-center mb-9 print:hidden">
              <div className="inline-flex items-center gap-2 bg-white/90 border border-blue-200/80 text-blue-800 px-4 py-1.5 rounded-full font-bold text-xs tracking-wide mb-4 shadow-xs">
                <ShieldCheck size={14} className="text-blue-600" />
                <span>Public Cryptographic Credential Ledger</span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-950 tracking-tight m-0 mb-3 leading-tight">
                Get Certificate &amp; Credential Verification
              </h1>
              <p className="text-slate-600 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
                Learners, employers, ministries, and universities can retrieve, download, and verify authentic completion and achievement certificates issued by accredited EduSphere institutions.
              </p>
            </div>

            {/* ── Search form ── */}
            <form
              onSubmit={handleSearch}
              className="flex flex-col sm:flex-row gap-2.5 max-w-[660px] mx-auto mb-10 p-1.5 rounded-2xl bg-white/95 border border-slate-200/90 shadow-soft focus-within:border-blue-500/60 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all print:hidden"
            >
              <div className="relative flex-1 flex items-center">
                <Search
                  size={17}
                  className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter unique Certificate Code (e.g. EDU-XXXX-XXXX-XXXX)"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-transparent text-sm sm:text-base text-slate-950 outline-none placeholder:text-slate-400"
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
              <div className="bg-white rounded-2xl border border-slate-200 px-6 py-5 mb-9 shadow-sm print:hidden">
                <div className="flex items-center gap-2 mb-2">
                  <Award size={18} className="text-blue-700" />
                  <h3 className="text-base font-extrabold text-slate-950 m-0">
                    Your Earned Certificates ({myCertificates.length})
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-0 mb-4">
                  Click "Get Certificate" below to open the official verifiable certificate with cryptographic SHA-256 seal and print or download in high resolution.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {myCertificates.map((c) => (
                    <div
                      key={c.id}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="font-bold text-sm text-slate-950">
                          {c.courseTitle}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          Code: <code className="font-mono text-slate-700">{c.certificateNumber}</code>
                        </div>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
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

            {/* ── Valid certificate ── */}
            {!isLoading && certData && isValid && (
              <motion.div
                id="certificate-print-frame"
                ref={certificateRef}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl print:shadow-none print:border-slate-300"
              >
                {/* Authenticated banner */}
                <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-3 flex items-center justify-between flex-wrap gap-2.5">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs sm:text-sm">
                    <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
                    Verified Official Credential • Cryptographically Authenticated
                  </div>
                  <span className="text-[11px] text-emerald-800 font-extrabold font-mono tracking-wider">
                    STATUS: RECORD VALID &amp; ACTIVE
                  </span>
                </div>

                {/* ── Embossed Diploma canvas ── */}
                {(() => {
                  const effectiveBranding =
                    certBranding ||
                    (activeTenant && certData.tenantId && activeTenant.id === certData.tenantId
                      ? activeTenant.branding
                      : null);
                  const brandPrimary =
                    effectiveBranding?.primaryColor && /^#[0-9A-Fa-f]{6}$/.test(effectiveBranding.primaryColor)
                      ? effectiveBranding.primaryColor
                      : undefined;
                  const brandSignatoryName = effectiveBranding?.signatoryName || 'Authorized Signatory';
                  const brandSignatoryTitle =
                    effectiveBranding?.signatoryTitle ||
                    (certData.institutionName ? `Academic Director, ${certData.institutionName}` : 'Academic Director, EduSphere');
                  const brandLogoUrl = effectiveBranding?.logoUrl;
                  const brandSealUrl = effectiveBranding?.sealImageUrl;
                  const brandTagline = effectiveBranding?.portalTagline;

                  return (
                <div className="p-3 sm:p-5 bg-gradient-to-br from-slate-50 via-amber-50/20 to-blue-50/20">
                  <div
                    className="px-5 sm:px-10 pt-10 pb-9 relative overflow-hidden bg-white rounded-xl border-2 border-amber-200/75 shadow-inner"
                    style={brandPrimary ? { borderColor: brandPrimary } : undefined}
                  >
                    {/* Inner hairline rule */}
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-2.5 rounded-lg border border-blue-200/50"
                      style={brandPrimary ? { borderColor: `${brandPrimary}55` } : undefined}
                    />

                    {/* Watermark */}
                    <div
                      aria-hidden
                      className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 opacity-[0.035]"
                    >
                      <ShieldCheck size={340} className="text-slate-800" strokeWidth={0.6} />
                    </div>

                    {/* Decorative corner borders */}
                    {(['topleft', 'topright', 'bottomleft', 'bottomright'] as const).map((pos) => (
                      <div
                        key={pos}
                        aria-hidden
                        className={cn('absolute w-10 h-10 border-amber-500/75 pointer-events-none', cornerClasses[pos])}
                        style={brandPrimary ? { borderColor: brandPrimary } : undefined}
                      />
                    ))}

                  <div className="relative z-10">
                    {/* Header: seals row */}
                    <div className="flex justify-between items-center mb-8 gap-3 flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <MinistryLogo size={34} />
                        <div>
                          <div className="text-[11px] font-extrabold text-slate-950 tracking-wider">
                            MINISTRY OF EDUCATION
                          </div>
                          <div className="text-[11px] text-slate-500">
                            National Higher Education Board
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {brandLogoUrl ? (
                          <img
                            src={brandLogoUrl}
                            alt={`${certData.institutionName || 'Institution'} seal`}
                            className="w-8 h-8 rounded-lg object-contain bg-white border border-slate-200 p-0.5"
                          />
                        ) : (
                          <Logo size={26} />
                        )}
                        <div className="text-right">
                          <span className="font-extrabold text-base text-slate-950 block leading-tight">
                            {certData.institutionName || 'EduSphere'}
                          </span>
                          {brandTagline && (
                            <span className="text-[10px] text-slate-500 block">{brandTagline}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Title row */}
                    <div className="text-center mb-7">
                      <div
                        className={cn(
                          'text-xs tracking-[0.18em] uppercase font-extrabold mb-1.5',
                          certData.type === 'ACHIEVEMENT' ? 'text-amber-600' : 'text-blue-600'
                        )}
                        style={certData.type !== 'ACHIEVEMENT' && brandPrimary ? { color: brandPrimary } : undefined}
                      >
                        {certData.type === 'ACHIEVEMENT'
                          ? certData.achievementTitle || 'Certificate of Academic Excellence with Distinction'
                          : 'Certificate of Course Completion'}
                      </div>
                      <div className="text-xs sm:text-sm text-slate-500 mb-3.5 italic">
                        This is to officially certify that
                      </div>

                      {/* Scholar name */}
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight leading-tight mt-0 mb-2.5 font-serif">
                        {certData.learnerName || (certData as any).studentName}
                      </h2>

                      <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto mb-4 leading-relaxed">
                        has successfully fulfilled all prescribed coursework, laboratory requirements,
                        and proctored examinations for
                      </p>

                      {/* Course title */}
                      <div className="text-lg sm:text-xl font-extrabold text-slate-800 mb-1">
                        {certData.courseTitle}
                      </div>
                    </div>

                    {/* Metadata grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 px-4 py-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs sm:text-sm mb-8">
                      {[
                        { label: 'ISSUING INSTITUTION', value: certData.institutionName || 'Institutional Partner' },
                        { label: 'CREDENTIAL TYPE', value: certData.type === 'ACHIEVEMENT' ? 'Academic Distinction' : 'Course Completion' },
                        { label: 'ISSUE DATE', value: fmtDate(certData.issueDate) },
                        {
                          label: 'CREDENTIAL ID',
                          value: certData.certificateNumber,
                          mono: true,
                          primary: true,
                        },
                      ].map((item) => (
                        <div key={item.label}>
                          <div className="text-slate-400 text-[10px] font-bold tracking-wider mb-0.5">
                            {item.label}
                          </div>
                          <div
                            className={cn(
                              'font-bold break-all',
                              item.primary ? 'text-blue-600' : 'text-slate-950',
                              item.mono ? 'font-mono text-xs' : 'text-xs sm:text-sm'
                            )}
                            style={item.primary && brandPrimary ? { color: brandPrimary } : undefined}
                          >
                            {item.value}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Signatures + QR row */}
                    <div className="flex justify-between items-end pt-5 border-t border-slate-200 flex-wrap gap-5">
                      {/* Signatory 1 */}
                      <div className="text-left">
                        <div className="font-serif text-base sm:text-lg text-slate-800 font-bold italic mb-1.5">
                          {brandSignatoryName}
                        </div>
                        <div className="text-[11px] text-slate-400 border-t border-slate-300 pt-1 min-w-[150px]">
                          {brandSignatoryTitle}
                        </div>
                      </div>

                      {/* QR code */}
                      <div className="text-center">
                        <div className="border border-slate-200 rounded-lg p-1.5 inline-block bg-white">
                          {certData.qrCodeData ? (
                            <QrImage data={certData.qrCodeData} size={96} />
                          ) : (
                            <div className="w-24 h-24 flex items-center justify-center bg-slate-100 rounded">
                              <ShieldCheck size={36} className="text-slate-300" />
                            </div>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-1.5 tracking-wider">
                          SCAN TO VERIFY
                        </div>
                      </div>

                      {/* Signatory 2 */}
                      <div className="text-right flex flex-col items-end">
                        {brandSealUrl && (
                          <img
                            src={brandSealUrl}
                            alt="Official institutional seal"
                            className="w-12 h-12 rounded-full object-contain bg-white border border-slate-200 p-0.5 mb-1.5"
                          />
                        )}
                        <div className="font-serif text-base sm:text-lg text-slate-800 font-bold italic mb-1.5">
                          National Board
                        </div>
                        <div className="text-[11px] text-slate-400 border-t border-slate-300 pt-1 min-w-[150px]">
                          Accreditation Authority
                        </div>
                      </div>
                    </div>

                    {/* SHA-256 hash strip */}
                    {((certData as any).verificationHash || (certData as any).hashStamp) && (
                      <div className="mt-5 px-3.5 py-2 bg-slate-100 rounded-lg border border-slate-200 flex items-center gap-2">
                        <Lock size={12} className="text-slate-500 shrink-0" />
                        <span className="text-[11px] text-slate-500 font-mono break-all">
                          SHA-256: {(certData as any).verificationHash || (certData as any).hashStamp}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                </div>
                  );
                })()}

                {/* ── Actions bar ── */}
                <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-between items-center flex-wrap gap-2.5 print:hidden">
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
                </div>
              </motion.div>
            )}

            {/* ── Not found state ── */}
            {!isLoading && hasSearched && !certData && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="bg-white border border-red-200 rounded-2xl px-6 sm:px-8 py-12 text-center shadow-sm"
              >
                <div className="w-16 h-16 rounded-full bg-red-50 border border-red-200 flex items-center justify-center mx-auto mb-5">
                  <AlertCircle size={30} className="text-red-500" />
                </div>

                <h3 className="text-xl font-extrabold text-slate-950 mb-2">
                  Credential Verification Failed
                </h3>

                <p className="text-slate-500 text-sm max-w-md mx-auto mb-7 leading-relaxed">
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
                  className="flex items-center gap-1.5 text-xs text-slate-400 font-semibold"
                >
                  <span className="text-slate-300">{item.icon}</span>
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
