import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { MinistryLogo } from '../components/MinistryLogo';
import {
  Building2,
  UploadCloud,
  CheckCircle2,
  FileText,
  ArrowRight,
  Trash2,
  Mail,
  MapPin,
  Phone
} from 'lucide-react';
import { Button, Input, Select, ToastViewport, useToast, Breadcrumbs, AuroraBackground, TextReveal, DirectionalReveal } from '../components/ui';

export const InstitutionRegisterPage: React.FC = () => {
  const { currentUser, setCurrentPage } = useApp();
  const { toast, showToast, dismissToast } = useToast();

  const [institutionName, setInstitutionName] = useState('');
  const [institutionType, setInstitutionType] = useState('UNIVERSITY');
  const [address, setAddress] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  const [uploadedFiles, setUploadedFiles] = useState<Array<{ title: string; fileUrl: string; uploadedAt: string }>>([]);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const validateForm = () => {
    if (!institutionName.trim()) {
      return 'Please provide the official institution name.';
    }
    if (!contactEmail.trim()) {
      return 'Please provide the official contact email.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      return 'Please enter a valid institutional email address.';
    }
    return '';
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingDoc(true);
    try {
      const uploadRes = await api.uploadFile(file, 'VERIFICATION_DOC', true);
      setUploadedFiles((prev) => [
        ...prev,
        {
          title: file.name,
          fileUrl: uploadRes.fileUrl,
          uploadedAt: new Date().toISOString(),
        }
      ]);
      showToast({ title: 'Document uploaded', description: `Uploaded "${file.name}" to verified cloud repository.`, tone: 'success' });
    } catch (err: any) {
      showToast({ title: 'Upload failed', description: err.message || 'File upload failed', tone: 'error' });
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleRemoveDocument = (index: number) => {
    setUploadedFiles(uploadedFiles.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      showToast({ title: 'Validation error', description: validationError, tone: 'error' });
      return;
    }

    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      await api.registerTenant({
        institutionName: institutionName.trim(),
        institutionType,
        address: address.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim(),
        documents: uploadedFiles,
      });

      setSuccessMsg(
        `Registration dossier for "${institutionName}" has been submitted to the National Accreditation Review Board. Platform administrators can now review and approve your institution.`
      );
      showToast({ title: 'Application submitted', description: 'Your accreditation dossier is in the approval queue.', tone: 'success' });
    } catch (err: any) {
      showToast({ title: 'Submission failed', description: err.message || 'Registration failed', tone: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background text-foreground transition-colors duration-200">
      <Sidebar />
      <ToastViewport toast={toast} onDismiss={dismissToast} />

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px]">
        <Breadcrumbs
          items={[
            { label: 'Platform', onClick: () => setCurrentPage('landing') },
            { label: 'Institution Onboarding' },
          ]}
        />

        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="max-w-6xl mx-auto"
        >
          {/* Header */}
          <div className="mb-7 p-6 sm:p-7 rounded-2xl border border-border border-l-4 border-l-blue-600 ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] bg-card shadow-xs">
            <div className="flex flex-wrap items-center gap-2.5 mb-2.5">
              <span className="inline-flex items-center gap-1.5 bg-surface-subtle border border-blue-200/80 dark:border-blue-500/30 text-foreground px-3 py-1 rounded-full text-xs font-bold shadow-xs">
                <MinistryLogo size={14} />
                <span>Ministry Accreditation Onboarding</span>
              </span>
              <span className="text-xs text-muted-foreground font-semibold">Multi-Tenant Architecture</span>
            </div>

            <TextReveal
              as="h1"
              inView={false}
              delay={0.08}
              duration={1.15}
              className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight m-0 mb-1.5"
            >
              Register Institutional Tenant
            </TextReveal>
            <TextReveal
              as="p"
              inView={false}
              delay={0.22}
              duration={1.05}
              className="text-muted-foreground text-sm leading-relaxed m-0 max-w-3xl"
            >
              Onboard a university, college, high school, or TVET academy. Applications are submitted to the platform governance queue for official verification.
            </TextReveal>
          </div>

          {successMsg ? (
            <div className="bg-card border border-border rounded-2xl px-6 py-10 sm:px-8 text-center shadow-xs max-w-2xl mx-auto">
              <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 flex items-center justify-center mx-auto mb-4 border border-emerald-200 dark:border-emerald-500/30">
                <CheckCircle2 size={32} />
              </div>
              <h2 className="text-xl font-extrabold text-foreground mb-2">
                Dossier Successfully Submitted
              </h2>
              <p className="text-muted-foreground text-sm max-w-lg mx-auto mb-6 leading-relaxed">
                {successMsg}
              </p>
              <div className="flex justify-center gap-3 flex-wrap">
                {currentUser?.activeRole === 'PLATFORM_ADMIN' ? (
                  <Button
                    onClick={() => setCurrentPage('admin-dashboard')}
                    variant="primary"
                    size="md"
                    icon={<ArrowRight size={15} />}
                  >
                    Go to Institution Approval Queue
                  </Button>
                ) : (
                  <Button
                    onClick={() => setCurrentPage(currentUser?.activeRole === 'INSTITUTION_ADMIN' ? 'institution-admin' : 'login')}
                    variant="primary"
                    size="md"
                    icon={<ArrowRight size={15} />}
                  >
                    {currentUser?.activeRole === 'INSTITUTION_ADMIN' ? 'Go to Institution Admin Dashboard' : 'Proceed to Sign In'}
                  </Button>
                )}
                <Button
                  onClick={() => {
                    setSuccessMsg('');
                    setInstitutionName('');
                    setContactEmail('');
                    setAddress('');
                    setContactPhone('');
                  }}
                  variant="secondary"
                  size="md"
                >
                  Register Another Institution
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start overflow-x-clip">
              {/* Left Rail: Onboarding Steps & Checklist */}
              <DirectionalReveal direction="left" duration={1.3} className="lg:col-span-4 space-y-4">
                <aside className="space-y-4">
                <AuroraBackground variant="subtle" showGrid className="rounded-3xl border border-border p-6 shadow-xs">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-blue-700 dark:text-sky-400 mb-2">
                    Accreditation Workflow
                  </div>
                  <h2 className="text-lg font-extrabold text-foreground mb-4">
                    3 Steps to Dedicated Campus Portal
                  </h2>
                  <div className="space-y-4">
                    {[
                      {
                        step: '01',
                        title: 'Submit Official Profile',
                        desc: 'Provide institutional contact channels and operating license PDFs.',
                      },
                      {
                        step: '02',
                        title: 'Platform Governance Review',
                        desc: 'Superadministrators audit documents and verify educational standing.',
                      },
                      {
                        step: '03',
                        title: 'Custom Branded Tenant',
                        desc: 'Unlock isolated faculty, student admissions, seals, and subdomain routing.',
                      },
                    ].map((s) => (
                      <div key={s.step} className="flex items-start gap-3">
                        <span className="w-7 h-7 rounded-lg bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                          {s.step}
                        </span>
                        <div>
                          <div className="text-sm font-bold text-foreground">{s.title}</div>
                          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed m-0">{s.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </AuroraBackground>

                <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground mb-2.5">
                    Accepted Verification Files
                  </div>
                  <ul className="space-y-2 text-xs text-muted-foreground list-none p-0 m-0">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Ministry Charter or Academic License (PDF/Image)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Registrar Authorization Letter</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Official Institutional Email Domain</span>
                    </li>
                  </ul>
                </div>
                </aside>
              </DirectionalReveal>

              {/* Right Column: Accreditation Form */}
              <DirectionalReveal direction="right" duration={1.35} delay={0.12} className="lg:col-span-8">
                <form onSubmit={handleSubmit} className="bg-card border border-border rounded-3xl p-6 sm:p-8 shadow-elevated">
                <h2 className="text-lg font-extrabold text-foreground mb-5 mt-0">
                  Institution Profile &amp; Accreditation Dossier
                </h2>

                <div className="flex flex-col gap-5">
                  <Input
                    label="Institution Official Name"
                    type="text"
                    value={institutionName}
                    onChange={(e) => setInstitutionName(e.target.value)}
                    placeholder="e.g. National Institute of Technology or Regional University"
                    leftIcon={<Building2 size={16} />}
                    required
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Select
                      label="Institution Type"
                      value={institutionType}
                      onChange={(e) => setInstitutionType(e.target.value)}
                      options={[
                        { value: 'UNIVERSITY', label: 'University / Higher Education' },
                        { value: 'COLLEGE', label: 'College / Polytechnic' },
                        { value: 'HIGH_SCHOOL', label: 'Secondary & High School' },
                        { value: 'TRAINING_CENTER', label: 'TVET / Technical Vocational' },
                        { value: 'INDEPENDENT_PROVIDER', label: 'Independent Academy' },
                      ]}
                    />

                    <Input
                      label="Official Contact Email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="admissions@university.edu"
                      leftIcon={<Mail size={16} />}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Campus Physical Address"
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="e.g. Central University Avenue, Campus A"
                      leftIcon={<MapPin size={16} />}
                    />

                    <Input
                      label="Telephone / Contact Line"
                      type="text"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+251 11 123 4567"
                      leftIcon={<Phone size={16} />}
                    />
                  </div>

                  {/* Document Attachments Section */}
                  <div className="bg-surface-subtle rounded-2xl p-4 sm:p-5 border border-border">
                    <div className="font-bold text-sm text-foreground mb-1">
                      Accreditation &amp; Operating License Documents
                    </div>
                    <p className="text-muted-foreground text-xs sm:text-sm mb-3.5 mt-0">
                      Attach official PDF or image copies of institutional operating permits and accreditation letters.
                    </p>

                    <div className="flex flex-col gap-2 mb-3.5">
                      {uploadedFiles.length === 0 ? (
                        <div className="p-4 text-center text-muted-foreground text-xs sm:text-sm border border-dashed border-border rounded-xl bg-card/50">
                          No accreditation documents attached yet. Click below to select files from your device.
                        </div>
                      ) : (
                        uploadedFiles.map((doc, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between px-3.5 py-2.5 bg-card rounded-xl border border-border text-sm"
                          >
                            <div className="flex items-center gap-2 text-foreground font-semibold min-w-0">
                              <FileText size={15} className="text-blue-700 dark:text-sky-400 shrink-0" />
                              <span className="truncate">{doc.title}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveDocument(idx)}
                              className="bg-transparent border-0 text-muted-foreground hover:text-red-500 cursor-pointer p-1 transition-colors shrink-0"
                              title="Remove document"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    <div>
                      <label
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs ${
                          uploadingDoc ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      >
                        <UploadCloud size={15} />
                        <span>{uploadingDoc ? 'Uploading...' : 'Upload Accreditation PDF / Doc'}</span>
                        <input
                          type="file"
                          accept="application/pdf,image/*,.doc,.docx"
                          className="hidden"
                          disabled={uploadingDoc}
                          onChange={handleFileUpload}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2.5 mt-1.5 pt-4 border-t border-border">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={() => setCurrentPage('admin-dashboard')}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      isLoading={isSubmitting}
                    >
                      {isSubmitting ? 'Submitting Dossier...' : 'Submit Application Dossier'}
                    </Button>
                  </div>
                </div>
                </form>
              </DirectionalReveal>
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
};
