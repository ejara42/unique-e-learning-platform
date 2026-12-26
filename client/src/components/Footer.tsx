import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Logo } from './Logo';
import { toast } from 'sonner';
import { 
  ShieldCheck, 
  ArrowUp, 
  HelpCircle, 
  Info, 
  Send, 
  CheckCircle2, 
  Lock, 
  Check,
  FileText
} from 'lucide-react';
import { Modal, Button } from './ui';

export const Footer: React.FC = () => {
  const { openVerification, t, setCurrentPage } = useApp();
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Support Ticket Form State (WEB-02, ADM-04)
  const [ticketName, setTicketName] = useState('');
  const [ticketEmail, setTicketEmail] = useState('');
  const [ticketCategory, setTicketCategory] = useState<'GENERAL' | 'TECHNICAL' | 'ACADEMIC' | 'BILLING' | 'ACCREDITATION'>('GENERAL');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);
  const [ticketSuccess, setTicketSuccess] = useState<string | null>(null);
  const [showFloatingTop, setShowFloatingTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowFloatingTop(window.scrollY > 560);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketName.trim() || !ticketEmail.trim() || !ticketSubject.trim() || !ticketMessage.trim()) return;

    setIsSubmittingTicket(true);
    setTicketSuccess(null);
    try {
      const res = await api.submitSupportTicket({
        fullName: ticketName.trim(),
        email: ticketEmail.trim(),
        category: ticketCategory,
        subject: ticketSubject.trim(),
        message: ticketMessage.trim(),
      });
      setTicketSuccess(res.message || 'Ticket submitted successfully. Our operations desk will respond shortly.');
      toast.success('Support ticket submitted successfully.', {
        description: 'Our operations desk will respond shortly.',
      });
      setTicketSubject('');
      setTicketMessage('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit support ticket');
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  const currentYear = new Date().getFullYear();

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <footer
        className="relative footer-navy-animated text-white border-t border-[#174A75]/60 mt-auto overflow-hidden"
        style={{ overflowAnchor: 'none' }}
        role="contentinfo"
      >
        <div aria-hidden="true" className="h-[1px] w-full bg-gradient-to-r from-transparent via-[#167D9A]/70 to-transparent" />
        <div className="bg-[#07152E]/45 backdrop-blur-sm border-b border-white/10 px-4 sm:px-6 lg:px-8 py-2.5 text-xs">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-slate-200/90">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)] shrink-0" />
              <span className="font-semibold text-white">All Platform Systems Operational</span>
              <span className="text-sky-200/50">•</span>
              <span className="text-sky-100/80">Cloudflare Edge + LiveKit WebRTC Active</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sky-100/80">
              <span className="inline-flex items-center gap-1.5 text-white font-medium">
                <Lock size={12} className="text-cyan-300" />
                <span>SHA-256 Tamper-Evident Ledger</span>
              </span>
              <span className="text-sky-200/50">•</span>
              <span>WCAG 2.1 AA Compliant</span>
            </div>
          </div>
        </div>

        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <Logo size={26} />
                <span className="text-xl font-extrabold tracking-tight text-white">
                  Edu<span className="text-cyan-300">Sphere</span>
                </span>
              </div>

              <p className="text-xs sm:text-sm text-sky-100/80 leading-relaxed m-0">
                The unified national learning infrastructure bridging high schools, universities, vocational training colleges, and independent scholars with verified digital credentials and low-latency virtual classrooms.
              </p>

              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-sky-200 backdrop-blur-sm">
                <ShieldCheck size={14} className="text-cyan-300 shrink-0" />
                <span>National Accreditation Standard v2.4</span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3.5">
                Academic Ecosystem
              </h4>
              <ul className="space-y-2.5 text-sm list-none p-0 m-0">
                <li>
                  <button
                    type="button"
                    className="text-sky-100/80 hover:text-orange-300 transition-colors duration-200 bg-transparent border-0 p-0 cursor-pointer text-left font-medium"
                    onClick={() => setCurrentPage('landing')}
                  >
                    Secondary & High School
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="text-sky-100/80 hover:text-orange-300 transition-colors duration-200 bg-transparent border-0 p-0 cursor-pointer text-left font-medium"
                    onClick={() => setCurrentPage('landing')}
                  >
                    TVET & Skills
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="text-sky-100/80 hover:text-orange-300 transition-colors duration-200 bg-transparent border-0 p-0 cursor-pointer text-left font-medium"
                    onClick={() => setCurrentPage('landing')}
                  >
                    University Programs
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="text-sky-100/80 hover:text-orange-300 transition-colors duration-200 bg-transparent border-0 p-0 cursor-pointer text-left font-medium"
                    onClick={() => setCurrentPage('institution-register')}
                  >
                    Institutional Accreditation
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3.5">
                Platform Standards
              </h4>
              <ul className="space-y-2.5 text-sm text-sky-100/85 list-none p-0 m-0">
                <li className="flex items-center gap-2">
                  <Check size={14} className="text-cyan-300 shrink-0" />
                  <span>Tenant Isolation Architecture</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={14} className="text-cyan-300 shrink-0" />
                  <span>Cryptographic SHA-256 Ledger</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={14} className="text-cyan-300 shrink-0" />
                  <span>Proctored Integrity Telemetry</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={14} className="text-cyan-300 shrink-0" />
                  <span>Real-time LiveKit WebRTC</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={14} className="text-cyan-300 shrink-0" />
                  <span>Role-Based Access Control</span>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3.5">
                Trust & Assistance
              </h4>
              <ul className="space-y-2.5 text-sm list-none p-0 m-0">
                <li>
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 text-cyan-200 hover:text-orange-300 font-semibold transition-colors duration-200 bg-transparent border-0 p-0 cursor-pointer text-left"
                    onClick={() => openVerification('')}
                  >
                    <ShieldCheck size={14} />
                    <span>{t.verifyCertificate}</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 text-sky-100/80 hover:text-orange-300 transition-colors duration-200 bg-transparent border-0 p-0 cursor-pointer text-left font-medium"
                    onClick={() => setIsAboutOpen(true)}
                  >
                    <Info size={14} />
                    <span>About EduSphere</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 text-sky-100/80 hover:text-orange-300 transition-colors duration-200 bg-transparent border-0 p-0 cursor-pointer text-left font-medium"
                    onClick={() => setIsHelpOpen(true)}
                  >
                    <HelpCircle size={14} />
                    <span>Help Desk & FAQ</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 text-sky-100/80 hover:text-orange-300 transition-colors duration-200 bg-transparent border-0 p-0 cursor-pointer text-left font-medium"
                    onClick={() => setIsPrivacyOpen(true)}
                  >
                    <FileText size={14} />
                    <span>{t.footerPrivacy}</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 text-sky-100/80 hover:text-orange-300 transition-colors duration-200 bg-transparent border-0 p-0 cursor-pointer text-left font-medium"
                    onClick={() => setIsTermsOpen(true)}
                  >
                    <FileText size={14} />
                    <span>{t.footerTerms}</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-sky-100/80">
            <div>
              © {currentYear} EduSphere Unified E-Learning Platform. Built for sovereign multi-tenant education.
            </div>

            <button
              type="button"
              onClick={scrollToTop}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold transition-colors cursor-pointer backdrop-blur-sm"
              title="Return to the top of the page"
              aria-label="Scroll back to top"
            >
              <span>Back to Top</span>
              <ArrowUp size={12} />
            </button>
          </div>
        </div>
      </footer>

      {/* Verified Privacy Policy Dialog */}
      <Modal
        isOpen={isPrivacyOpen}
        onClose={() => setIsPrivacyOpen(false)}
        title="Data Privacy & Confidentiality Policy"
        maxWidth={580}
      >
        <div className="flex flex-col gap-4 text-sm text-muted-foreground leading-relaxed">
          <p className="m-0 text-foreground">
            EduSphere is dedicated to upholding the highest standards of data security, student record confidentiality, and multi-tenant organizational privacy.
          </p>
          <div className="bg-surface-subtle p-4 rounded-xl border border-border">
            <h4 className="font-extrabold text-foreground mb-1.5 text-sm">
              1. Institutional Tenant Isolation
            </h4>
            <p className="text-xs sm:text-sm text-muted-foreground m-0">
              All courseware, scholar submissions, and academic grades are strictly isolated at the database level using scoped multi-tenant barriers. Institutions maintain full administrative ownership of their records.
            </p>
          </div>
          <div className="bg-surface-subtle p-4 rounded-xl border border-border">
            <h4 className="font-extrabold text-foreground mb-1.5 text-sm">
              2. Assessment Telemetry & Anti-Cheating
            </h4>
            <p className="text-xs sm:text-sm text-muted-foreground m-0">
              Proctoring flags and window-focus events recorded during examinations are securely encrypted and accessible solely by verified institution faculty directors for academic integrity evaluations.
            </p>
          </div>
          <div className="bg-surface-subtle p-4 rounded-xl border border-border">
            <h4 className="font-extrabold text-foreground mb-1.5 text-sm">
              3. Verifiable Digital Credentials
            </h4>
            <p className="text-xs sm:text-sm text-muted-foreground m-0">
              Issued digital certificates incorporate cryptographic SHA-256 hashes for authenticity verification. Public verification lookups confirm credential validity without exposing private scholar profile records.
            </p>
          </div>
          <div className="flex justify-end mt-2">
            <Button variant="primary" size="md" onClick={() => setIsPrivacyOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* Verified Terms of Academic Service Dialog */}
      <Modal
        isOpen={isTermsOpen}
        onClose={() => setIsTermsOpen(false)}
        title="Terms of Academic Service"
        maxWidth={580}
      >
        <div className="flex flex-col gap-4 text-sm text-muted-foreground leading-relaxed">
          <p className="m-0 text-foreground">
            By accessing the EduSphere e-learning platform, participating learners, instructors, and partner institutions agree to the following operational terms:
          </p>
          <div className="bg-surface-subtle p-4 rounded-xl border border-border">
            <h4 className="font-extrabold text-foreground mb-1.5 text-sm">
              1. Academic Honesty & Code of Conduct
            </h4>
            <p className="text-xs sm:text-sm text-muted-foreground m-0">
              Scholars agree to complete proctored exams independently. Unauthorized collaboration, window switching during anti-cheating sessions, or plagiarism may result in grade revocation.
            </p>
          </div>
          <div className="bg-surface-subtle p-4 rounded-xl border border-border">
            <h4 className="font-extrabold text-foreground mb-1.5 text-sm">
              2. Course Access & Certification
            </h4>
            <p className="text-xs sm:text-sm text-muted-foreground m-0">
              Official verifiable certificates are granted exclusively upon meeting or exceeding the minimum passing percentage specified in the accredited syllabus.
            </p>
          </div>
          <div className="bg-surface-subtle p-4 rounded-xl border border-border">
            <h4 className="font-extrabold text-foreground mb-1.5 text-sm">
              3. Platform Governance
            </h4>
            <p className="text-xs sm:text-sm text-muted-foreground m-0">
              Platform Superadministrators and accredited institution directors reserve the right to review accreditation dossiers and audit activity trails to protect platform integrity.
            </p>
          </div>
          <div className="flex justify-end mt-2">
            <Button variant="primary" size="md" onClick={() => setIsTermsOpen(false)}>
              Understood
            </Button>
          </div>
        </div>
      </Modal>

      {/* About EduSphere Information Modal (WEB-02) */}
      <Modal
        isOpen={isAboutOpen}
        onClose={() => setIsAboutOpen(false)}
        title="About EduSphere Unified E-Learning Platform"
        maxWidth={640}
      >
        <div className="flex flex-col gap-4 text-sm text-muted-foreground leading-relaxed">
          <p className="m-0 text-foreground">
            <strong>EduSphere</strong> is a unified, national-grade web-based learning management ecosystem engineered to bridge secondary schools, private academies, universities, vocational training centers, and independent learners across Ethiopia and beyond.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="bg-surface-subtle p-3.5 rounded-xl border border-border">
              <h5 className="font-extrabold text-foreground mb-1 text-sm">Multi-Tenant Architecture</h5>
              <p className="text-xs text-muted-foreground m-0">
                Strict database-level isolation guarantees institutional autonomy, brand customization, and localized student management.
              </p>
            </div>
            <div className="bg-surface-subtle p-3.5 rounded-xl border border-border">
              <h5 className="font-extrabold text-foreground mb-1 text-sm">Cryptographic Credentials</h5>
              <p className="text-xs text-muted-foreground m-0">
                Course completion and achievement certificates are stamped with unique SHA-256 verification codes accessible publicly without authentication.
              </p>
            </div>
            <div className="bg-surface-subtle p-3.5 rounded-xl border border-border">
              <h5 className="font-extrabold text-foreground mb-1 text-sm">WebRTC Live Classrooms</h5>
              <p className="text-xs text-muted-foreground m-0">
                High-definition, low-latency live interactive lecture stages powered by modern WebRTC cloud infrastructure.
              </p>
            </div>
            <div className="bg-surface-subtle p-3.5 rounded-xl border border-border">
              <h5 className="font-extrabold text-foreground mb-1 text-sm">Tri-Lingual Accessibility</h5>
              <p className="text-xs text-muted-foreground m-0">
                Fully localized in English, Amharic, and Afaan Oromoo with responsive typography and WCAG AA compliance.
              </p>
            </div>
          </div>
          <div className="flex justify-end mt-2">
            <Button variant="primary" size="md" onClick={() => setIsAboutOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* Help, Support & FAQ Dialog (WEB-02, ADM-04) */}
      <Modal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        title="Help Center, FAQs & Academic Support"
        maxWidth={680}
      >
        <div className="flex flex-col gap-5 max-h-[72vh] overflow-y-auto pr-1">
          {/* FAQ Accordion */}
          <div>
            <h4 className="font-extrabold text-foreground mb-3 text-base">
              Frequently Asked Questions (FAQ)
            </h4>
            <div className="flex flex-col gap-2.5">
              <div className="bg-surface-subtle border border-border rounded-xl p-3.5">
                <div className="font-bold text-foreground text-sm">
                  How do I enroll in public or institutional courses?
                </div>
                <div className="text-xs sm:text-sm text-muted-foreground mt-1">
                  Browse our course catalog. Free courses enroll instantly. Paid courses require credit or debit processing via Stripe. Institutional restricted courses verify your student affiliation.
                </div>
              </div>
              <div className="bg-surface-subtle border border-border rounded-xl p-3.5">
                <div className="font-bold text-foreground text-sm">
                  How do employers verify my certificate?
                </div>
                <div className="text-xs sm:text-sm text-muted-foreground mt-1">
                  Each certificate issued displays a unique credential code (e.g., EDU-XXXX-XXXX-XXXX). Anyone can enter this code at the public Verification Portal to verify issuer, date, and passing grade without needing an account.
                </div>
              </div>
              <div className="bg-surface-subtle border border-border rounded-xl p-3.5">
                <div className="font-bold text-foreground text-sm">
                  How does anti-cheating proctoring work during exams?
                </div>
                <div className="text-xs sm:text-sm text-muted-foreground mt-1">
                  During timed assessments, the platform monitors window focus and tab switching. Any unauthorized tab changes or window blurs generate proctoring telemetry logged directly in the instructor grading dossier.
                </div>
              </div>
              <div className="bg-surface-subtle border border-border rounded-xl p-3.5">
                <div className="font-bold text-foreground text-sm">
                  How can my educational institution apply for onboarding?
                </div>
                <div className="text-xs sm:text-sm text-muted-foreground mt-1">
                  Authorized school and university deans can visit the "Institutions" portal, upload official Ministry accreditation permits, and submit their dossier for Platform Administrator approval.
                </div>
              </div>
            </div>
          </div>

          {/* Contact Support Form (ADM-04) */}
          <div className="border-t border-border pt-4">
            <h4 className="font-extrabold text-foreground mb-1.5 text-base">
              Submit an Inquiry to the Academic Help Desk
            </h4>
            <p className="text-muted-foreground text-xs sm:text-sm mb-3.5">
              Need technical assistance, billing help, or course support? Our regional operations team responds within 24 business hours.
            </p>

            {ticketSuccess && (
              <div className="bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 p-3 rounded-xl mb-3.5 flex items-center gap-2 text-xs sm:text-sm font-medium">
                <CheckCircle2 size={16} className="shrink-0" />
                <span>{ticketSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSupportSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={ticketName}
                    onChange={(e) => setTicketName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full h-9 px-3 rounded-lg border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={ticketEmail}
                    onChange={(e) => setTicketEmail(e.target.value)}
                    placeholder="you@institution.edu"
                    className="w-full h-9 px-3 rounded-lg border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Category</label>
                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value as any)}
                    className="w-full h-9 px-3 rounded-lg border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="GENERAL">General Inquiries</option>
                    <option value="TECHNICAL">Technical / Live Classroom</option>
                    <option value="ACADEMIC">Curriculum & Exams</option>
                    <option value="BILLING">Tuition & Payments</option>
                    <option value="ACCREDITATION">Institution Accreditation</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Subject</label>
                  <input
                    type="text"
                    required
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="e.g. Issue connecting webcam in live session"
                    className="w-full h-9 px-3 rounded-lg border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Message Details</label>
                <textarea
                  required
                  rows={3}
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  placeholder="Describe your question or issue in detail..."
                  className="w-full px-3 py-2 rounded-lg border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 resize-y placeholder:text-muted-foreground"
                />
              </div>

              <div className="flex justify-end gap-2.5 mt-1">
                <Button variant="secondary" size="md" type="button" onClick={() => setIsHelpOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="md" type="submit" disabled={isSubmittingTicket} icon={<Send size={14} />}>
                  {isSubmittingTicket ? 'Submitting...' : 'Send Inquiry'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </Modal>
      {showFloatingTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Back to top"
          title="Return to top"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-slate-950/90 hover:bg-blue-700 text-white border border-white/15 backdrop-blur-md shadow-elevated text-xs font-bold transition-all cursor-pointer hover:-translate-y-0.5 print:hidden"
        >
          <ArrowUp size={14} />
          <span className="hidden sm:inline">Top</span>
        </button>
      )}
    </>
  );
};
