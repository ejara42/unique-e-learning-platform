import React, { useState, useEffect } from 'react';
import { Palette, Globe, Award, Sliders, Save, CheckCircle2, AlertCircle, ExternalLink } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../context/AppContext';
import { ITenant } from '../../types';
import { Button } from '../ui';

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
  const [aiMonthlyTokenQuota, setAiMonthlyTokenQuota] = useState(250000);
  const [enabledFeatures, setEnabledFeatures] = useState<string[]>([
    'LIVE_CLASSES',
    'PROCTORING',
    'AI_TUTOR',
    'AI_QUIZ_GENERATOR',
    'PDF_CERTIFICATES',
  ]);
  const [slug, setSlug] = useState('');
  const [isSaving, setIsSaving] = useState(false);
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
    setAiMonthlyTokenQuota(t.settings?.aiMonthlyTokenQuota ?? 250000);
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
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Palette size={19} className="text-blue-600" />
              Institution Portal Branding & Subdomain Studio
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Customize your university or school logo, portal colors, signatory seal, grading thresholds, and dedicated subdomain URL.
            </p>
          </div>
          <a
            href={previewSubdomainUrl}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200"
          >
            <Globe size={14} /> Preview Tenant Portal <ExternalLink size={12} />
          </a>
        </div>

        {feedback && (
          <div
            className={`mt-4 px-4 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Institution Display Name</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g., Addis Ababa University"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Verified Subdomains / Custom Domains
            </label>
            <input
              type="text"
              value={domainsInput}
              onChange={e => setDomainsInput(e.target.value)}
              placeholder="aau.edusphere.io, lms.aau.edu.et"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Official Logo URL</label>
            <input
              type="url"
              value={logoUrl}
              onChange={e => setLogoUrl(e.target.value)}
              placeholder="https://example.edu/assets/logo.png"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Portal Tagline</label>
            <input
              type="text"
              value={portalTagline}
              onChange={e => setPortalTagline(e.target.value)}
              placeholder="Seek Wisdom, Elevate Your Intellect"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-4">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Primary Theme Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Primary color picker"
                  value={primaryColor}
                  onChange={e => setPrimaryColor(e.target.value)}
                  className="w-10 h-10 rounded-lg border border-slate-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={primaryColor}
                  onChange={e => setPrimaryColor(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Secondary Accent Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Secondary color picker"
                  value={secondaryColor}
                  onChange={e => setSecondaryColor(e.target.value)}
                  className="w-10 h-10 rounded-lg border border-slate-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={secondaryColor}
                  onChange={e => setSecondaryColor(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Portal Welcome Message</label>
            <input
              type="text"
              value={welcomeMessage}
              onChange={e => setWelcomeMessage(e.target.value)}
              placeholder="Welcome to the Official Digital Campus Portal"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Award size={16} className="text-amber-600" /> Certificate Signatory & Official Seal
          </h4>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Signatory Full Name</label>
            <input
              type="text"
              value={signatoryName}
              onChange={e => setSignatoryName(e.target.value)}
              placeholder="e.g., Prof. Tadesse Bekele"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Signatory Title</label>
            <input
              type="text"
              value={signatoryTitle}
              onChange={e => setSignatoryTitle(e.target.value)}
              placeholder="University Registrar & Vice President"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Official Stamp / Seal URL</label>
            <input
              type="url"
              value={sealImageUrl}
              onChange={e => setSealImageUrl(e.target.value)}
              placeholder="https://example.edu/assets/seal.png"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Sliders size={16} className="text-indigo-600" /> Academic Policy & Enabled SaaS Modules
          </h4>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Passing Grade (%)</label>
              <input
                type="number"
                min={40}
                max={100}
                value={defaultPassingPct}
                onChange={e => setDefaultPassingPct(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Max Exam Attempts</label>
              <input
                type="number"
                min={1}
                max={20}
                value={maxExamAttempts}
                onChange={e => setMaxExamAttempts(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">AI Monthly Quota</label>
              <input
                type="number"
                min={0}
                value={aiMonthlyTokenQuota}
                onChange={e => setAiMonthlyTokenQuota(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {AVAILABLE_FEATURES.map(f => {
              const active = enabledFeatures.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => toggleFeature(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-blue-50 border-blue-300 text-blue-800'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  {active ? '✓ ' : ''}
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={isSaving} icon={<Save size={15} />}>
          {isSaving ? 'Saving Portal Customization...' : 'Save Portal Branding & Settings'}
        </Button>
      </div>
    </form>
  );
};
