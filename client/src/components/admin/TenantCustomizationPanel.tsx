import React, { useState, useEffect } from 'react';
import {
  Palette,
  Globe,
  Award,
  Sliders,
  Save,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Check,
  Upload,
  Loader2,
  Eye,
} from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../context/AppContext';
import { ITenant } from '../../types';
import { Badge, Button, Card, Input } from '../ui';

const AVAILABLE_FEATURES = [
  { id: 'LIVE_CLASSES', label: 'Live Classes' },
  { id: 'PROCTORING', label: 'Exam Proctoring' },
  { id: 'SCORM', label: 'SCORM Export' },
  { id: 'AI_TUTOR', label: 'AI Socratic Tutor' },
  { id: 'AI_QUIZ_GENERATOR', label: 'AI Quiz Generator' },
  { id: 'GOOGLE_CLASSROOM', label: 'Google Classroom Sync' },
  { id: 'PDF_CERTIFICATES', label: 'PDF + QR Credentials' },
];

export const TenantCustomizationPanel: React.FC<{
  tenantId: string;
  applyThemeOnSave?: boolean;
  onSaved?: (tenant: ITenant) => void;
}> = ({ tenantId, applyThemeOnSave = true, onSaved }) => {
  const { activeTenant, refreshTenantPortal } = useApp();
  const [name, setName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [sealImageUrl, setSealImageUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#2563EB');
  const [secondaryColor, setSecondaryColor] = useState('#1E293B');
  const [portalTagline, setPortalTagline] = useState('');
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [signatoryName, setSignatoryName] = useState('');
  const [signatoryTitle, setSignatoryTitle] = useState('');
  const [domainsInput, setDomainsInput] = useState('');
  const [defaultPassingPct, setDefaultPassingPct] = useState(75);
  const [maxExamAttempts, setMaxExamAttempts] = useState(3);
  const [aiMonthlyTokenQuota, setAiMonthlyTokenQuota] = useState(500000);
  const [enabledFeatures, setEnabledFeatures] = useState<string[]>([
    'LIVE_CLASSES',
    'PROCTORING',
    'AI_TUTOR',
    'AI_QUIZ_GENERATOR',
    'PDF_CERTIFICATES',
  ]);
  const [slug, setSlug] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState<'logo' | 'seal' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const hydrateFromTenant = (t: ITenant) => {
    setName(t.name || '');
    setSlug(t.slug || '');
    setDomainsInput((t.domains || []).join(', '));
    setLogoUrl(t.branding?.logoUrl || '');
    setSealImageUrl(t.branding?.sealImageUrl || '');
    setPrimaryColor(t.branding?.primaryColor || '#2563EB');
    setSecondaryColor(t.branding?.secondaryColor || '#1E293B');
    setPortalTagline(t.branding?.portalTagline || '');
    setWelcomeMessage(t.branding?.welcomeMessage || '');
    setSignatoryName(t.branding?.signatoryName || '');
    setSignatoryTitle(t.branding?.signatoryTitle || '');
    setDefaultPassingPct(t.settings?.defaultPassingPct ?? 75);
    setMaxExamAttempts(t.settings?.maxExamAttempts ?? 3);
    setAiMonthlyTokenQuota(t.settings?.aiMonthlyTokenQuota ?? 500000);
    if (Array.isArray(t.settings?.enabledFeatures) && t.settings.enabledFeatures.length > 0) {
      setEnabledFeatures(t.settings.enabledFeatures);
    }
  };

  useEffect(() => {
    if (activeTenant && (activeTenant.id === tenantId || activeTenant.slug === tenantId)) {
      hydrateFromTenant(activeTenant);
      return;
    }
    if (typeof api.resolveTenantPortal === 'function') {
      api
        .resolveTenantPortal({ slug: tenantId })
        .then(res => {
          if (res?.tenant) hydrateFromTenant(res.tenant);
        })
        .catch(() => undefined);
    }
  }, [tenantId, activeTenant]);

  const toggleFeature = (feat: string) => {
    setEnabledFeatures(prev => (prev.includes(feat) ? prev.filter(f => f !== feat) : [...prev, feat]));
  };

  const handleImageUpload = async (file: File | undefined, target: 'logo' | 'seal') => {
    if (!file) return;
    setUploadingAsset(target);
    setFeedback(null);
    try {
      const uploaded = await api.uploadFile(file, 'IMAGE', true);
      if (target === 'logo') {
        setLogoUrl(uploaded.fileUrl);
      } else {
        setSealImageUrl(uploaded.fileUrl);
      }
      setFeedback({
        type: 'success',
        message: `${target === 'logo' ? 'Official institution logo' : 'Registrar seal image'} uploaded and staged. Click Save Portal Branding & Settings to publish.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Unable to upload branding image right now.',
      });
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const domains = domainsInput
        .split(',')
        .map(d => d.trim().toLowerCase())
        .filter(Boolean);

      const res = await api.updateTenantCustomization(tenantId, {
        name: name.trim() || undefined,
        domains,
        branding: {
          logoUrl: logoUrl.trim(),
          sealImageUrl: sealImageUrl.trim(),
          primaryColor,
          secondaryColor,
          portalTagline: portalTagline.trim(),
          welcomeMessage: welcomeMessage.trim(),
          signatoryName: signatoryName.trim(),
          signatoryTitle: signatoryTitle.trim(),
        },
        settings: {
          defaultPassingPct: Number(defaultPassingPct),
          maxExamAttempts: Number(maxExamAttempts),
          aiMonthlyTokenQuota: Number(aiMonthlyTokenQuota),
          enabledFeatures,
        },
      });

      if (res?.tenant) {
        hydrateFromTenant(res.tenant);
        if (applyThemeOnSave) {
          await refreshTenantPortal(res.tenant.slug || tenantId);
        }
        onSaved?.(res.tenant);
      }
      setFeedback({ type: 'success', message: 'Institution branding, subdomain & academic policy saved.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to save institution customization.' });
    } finally {
      setIsSaving(false);
    }
  };

  const previewSubdomainUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?tenant=${encodeURIComponent(slug || tenantId)}`
      : `/?tenant=${encodeURIComponent(slug || tenantId)}`;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <Card padding="md">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-border">
          <div>
            <h3 className="text-lg font-extrabold text-foreground flex items-center gap-2 m-0">
              <Palette size={19} className="text-blue-600 dark:text-sky-400" />
              Institution Portal Branding &amp; Subdomain Studio
            </h3>
            <p className="text-xs text-muted-foreground mt-1 mb-0">
              Customize your university or school logo, portal colors, signatory seal, grading thresholds, and dedicated subdomain URL.
            </p>
          </div>
          <a
            href={previewSubdomainUrl}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-sky-300 hover:text-blue-900 bg-blue-50 dark:bg-blue-500/15 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-500/30 no-underline"
          >
            <Globe size={14} /> Preview Tenant Portal <ExternalLink size={12} />
          </a>
        </div>

        {/* Live Brand & Seal Preview Bar */}
        <div
          className="mt-5 rounded-xl border border-border p-4 flex flex-wrap items-center justify-between gap-4"
          style={{
            background: `linear-gradient(120deg, ${primaryColor}14 0%, ${secondaryColor}0A 100%)`,
            borderLeftWidth: 4,
            borderLeftColor: primaryColor,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Portal logo preview"
                className="w-11 h-11 rounded-xl object-contain bg-white border border-border p-1 shrink-0"
              />
            ) : (
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-extrabold text-sm shrink-0"
                style={{ backgroundColor: primaryColor }}
              >
                {(name || 'ED').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-extrabold text-foreground truncate">
                  {name || 'Institution Display Name'}
                </span>
                <Badge variant="neutral" size="sm">
                  <Eye size={11} className="mr-1" /> Live Portal Preview
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground truncate mt-0.5">
                {portalTagline || 'Seek Wisdom, Elevate Your Intellect'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {sealImageUrl && (
              <img
                src={sealImageUrl}
                alt="Official seal preview"
                className="w-10 h-10 rounded-full object-contain bg-white border border-amber-200 p-0.5"
              />
            )}
            <div className="text-right">
              <div className="text-xs font-bold text-foreground">{signatoryName || 'Registrar / Dean'}</div>
              <div className="text-[11px] text-muted-foreground">{signatoryTitle || 'Academic Signatory'}</div>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-4 px-4 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300'
              }`}
          >
            {feedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
          <Input
            label="Institution Display Name"
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g., Addis Ababa University"
          />

          <Input
            label="Verified Subdomains / Custom Domains"
            type="text"
            value={domainsInput}
            onChange={e => setDomainsInput(e.target.value)}
            placeholder="aau.edusphere.io, lms.aau.edu.et"
          />

          <div className="space-y-1.5">
            <Input
              label="Official Logo URL"
              type="url"
              value={logoUrl}
              onChange={e => setLogoUrl(e.target.value)}
              placeholder="https://example.edu/assets/logo.png"
            />
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-sky-400 hover:text-blue-800 cursor-pointer">
              {uploadingAsset === 'logo' ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
              <span>{uploadingAsset === 'logo' ? 'Uploading logo...' : 'Upload Logo Image'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                disabled={uploadingAsset !== null}
                onChange={e => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  void handleImageUpload(f, 'logo');
                }}
              />
            </label>
          </div>

          <Input
            label="Portal Tagline"
            type="text"
            value={portalTagline}
            onChange={e => setPortalTagline(e.target.value)}
            placeholder="Seek Wisdom, Elevate Your Intellect"
          />

          <div className="flex items-center gap-4">
            <div className="flex-1">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                Primary Theme Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Primary color picker"
                  value={primaryColor}
                  onChange={e => setPrimaryColor(e.target.value)}
                  className="w-10 h-10 rounded-lg border border-input cursor-pointer shrink-0 bg-transparent"
                />
                <input
                  type="text"
                  value={primaryColor}
                  onChange={e => setPrimaryColor(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-input bg-surface text-foreground text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex-1">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                Secondary Accent Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Secondary color picker"
                  value={secondaryColor}
                  onChange={e => setSecondaryColor(e.target.value)}
                  className="w-10 h-10 rounded-lg border border-input cursor-pointer shrink-0 bg-transparent"
                />
                <input
                  type="text"
                  value={secondaryColor}
                  onChange={e => setSecondaryColor(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-input bg-surface text-foreground text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <Input
            label="Portal Welcome Message"
            type="text"
            value={welcomeMessage}
            onChange={e => setWelcomeMessage(e.target.value)}
            placeholder="Welcome to the Official Digital Campus Portal"
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card padding="md" className="space-y-4">
          <h4 className="text-sm font-extrabold text-foreground flex items-center gap-2 m-0">
            <Award size={16} className="text-amber-600 dark:text-amber-400" /> Certificate Signatory &amp; Official Seal
          </h4>
          <Input
            label="Signatory Full Name"
            type="text"
            value={signatoryName}
            onChange={e => setSignatoryName(e.target.value)}
            placeholder="e.g., Institutional Signatory Name"
          />
          <Input
            label="Signatory Title"
            type="text"
            value={signatoryTitle}
            onChange={e => setSignatoryTitle(e.target.value)}
            placeholder="University Registrar & Vice President"
          />
          <div className="space-y-1.5">
            <Input
              label="Official Stamp / Seal URL"
              type="url"
              value={sealImageUrl}
              onChange={e => setSealImageUrl(e.target.value)}
              placeholder="https://example.edu/assets/seal.png"
            />
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-sky-400 hover:text-blue-800 cursor-pointer">
              {uploadingAsset === 'seal' ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
              <span>{uploadingAsset === 'seal' ? 'Uploading seal...' : 'Upload Official Seal'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                disabled={uploadingAsset !== null}
                onChange={e => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  void handleImageUpload(f, 'seal');
                }}
              />
            </label>
          </div>
        </Card>

        <Card padding="md" className="space-y-4">
          <h4 className="text-sm font-extrabold text-foreground flex items-center gap-2 m-0">
            <Sliders size={16} className="text-indigo-600 dark:text-indigo-400" /> Academic Policy &amp; Enabled SaaS Modules
          </h4>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Passing Grade (%)"
              inputSize="sm"
              type="number"
              min={40}
              max={100}
              value={defaultPassingPct}
              onChange={e => setDefaultPassingPct(Number(e.target.value))}
            />
            <Input
              label="Max Exam Attempts"
              inputSize="sm"
              type="number"
              min={1}
              max={20}
              value={maxExamAttempts}
              onChange={e => setMaxExamAttempts(Number(e.target.value))}
            />
            <Input
              label="AI Monthly Quota"
              inputSize="sm"
              type="number"
              min={0}
              value={aiMonthlyTokenQuota}
              onChange={e => setAiMonthlyTokenQuota(Number(e.target.value))}
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {AVAILABLE_FEATURES.map(f => {
              const active = enabledFeatures.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => toggleFeature(f.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${active
                    ? 'bg-blue-50 dark:bg-blue-500/20 border-blue-300 dark:border-blue-500/40 text-blue-800 dark:text-sky-200'
                    : 'bg-surface-subtle border-border text-muted-foreground'
                    }`}
                >
                  {active && <Check size={12} />}
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={isSaving} isLoading={isSaving} icon={<Save size={15} />}>
          {isSaving ? 'Saving Portal Customization...' : 'Save Portal Branding & Settings'}
        </Button>
      </div>
    </form>
  );
};
