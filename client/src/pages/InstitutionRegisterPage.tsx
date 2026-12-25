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
import { Button, ToastViewport, useToast } from '../components/ui';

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

  const inputCls =
    'w-full h-11 px-3.5 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground';

  const iconInputCls =
    'w-full h-11 pl-10 pr-3.5 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground';

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background text-foreground transition-colors duration-200">
      <Sidebar />
      <ToastViewport toast={toast} onDismiss={dismissToast} />

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8">
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="max-w-3xl mx-auto"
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

            <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight m-0 mb-1.5">
              Register Institutional Tenant
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed m-0">
              Onboard a university, college, high school, or TVET academy. Applications are submitted to the platform governance queue for official verification.
            </p>
          </div>

          {successMsg ? (
            <div className="bg-card border border-border rounded-2xl px-6 py-10 sm:px-8 text-center shadow-xs">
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
            <form onSubmit={handleSubmit} className="bg-card border border-border rounded-3xl p-6 sm:p-8 shadow-elevated">
              <h2 className="text-lg font-extrabold text-foreground mb-5 mt-0">
                Institution Profile & Accreditation Dossier
              </h2>

              <div className="flex flex-col gap-5">
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-foreground mb-1.5">
                    Institution Official Name *
                  </label>
                  <div className="relative">
                    <Building2 size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={institutionName}
                      onChange={(e) => setInstitutionName(e.target.value)}
                      placeholder="e.g. National Institute of Technology or Regional University"
                      className={iconInputCls}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-slate-950 mb-1.5">
                      Institution Type
                    </label>
                    <select
                      value={institutionType}
                      onChange={(e) => setInstitutionType(e.target.value)}
                      className={inputCls}
                    >
                      <option value="UNIVERSITY">University / Higher Education</option>
                      <option value="COLLEGE">College / Polytechnic</option>
                      <option value="HIGH_SCHOOL">Secondary & High School</option>
                      <option value="TRAINING_CENTER">TVET / Technical Vocational</option>
                      <option value="INDEPENDENT_PROVIDER">Independent Academy</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-slate-950 mb-1.5">
                      Official Contact Email *
                    </label>
                    <div className="relative">
                      <Mail size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="admissions@university.edu"
                        className={iconInputCls}
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-slate-950 mb-1.5">
                      Campus Physical Address
                    </label>
                    <div className="relative">
                      <MapPin size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="e.g. Central University Avenue, Campus A"
                        className={iconInputCls}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-slate-950 mb-1.5">
                      Telephone / Contact Line
                    </label>
                    <div className="relative">
                      <Phone size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="+251 11 123 4567"
                        className={iconInputCls}
                      />
                    </div>
                  </div>
                </div>

                {/* Document Attachments Section */}
                <div className="bg-slate-50 rounded-xl p-4 sm:p-5 border border-slate-200">
                  <div className="font-bold text-sm text-slate-950 mb-1">
                    Accreditation & Operating License Documents
                  </div>
                  <p className="text-slate-500 text-xs sm:text-sm mb-3.5 mt-0">
                    Attach official PDF copies of institutional operating permits and accreditation letters.
                  </p>

                  <div className="flex flex-col gap-2 mb-3.5">
                    {uploadedFiles.length === 0 ? (
                      <div className="p-3.5 text-center text-slate-500 text-xs sm:text-sm border border-dashed border-slate-300 rounded-lg">
                        No accreditation documents attached yet. Click below to select PDF files from your device.
                      </div>
                    ) : (
                      uploadedFiles.map((doc, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between px-3 py-2 bg-white rounded-lg border border-slate-200 text-sm"
                        >
                          <div className="flex items-center gap-2 text-slate-900 font-semibold">
                            <FileText size={15} className="text-blue-700 shrink-0" />
                            <span>{doc.title}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveDocument(idx)}
                            className="bg-transparent border-0 text-slate-400 hover:text-red-500 cursor-pointer p-1 transition-colors"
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
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold transition-colors ${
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

                <div className="flex justify-end gap-2.5 mt-1.5 pt-4 border-t border-slate-100">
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
          )}
        </motion.div>
      </main>
    </div>
  );
};
