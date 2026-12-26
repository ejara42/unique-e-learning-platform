import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { toast } from 'sonner';
import {
  Phone,
  Send,
  CheckCircle2,
  Building2,
  ShieldCheck,
  HelpCircle,
  ArrowRight,
  Mail,
} from 'lucide-react';
import {
  Button,
  DirectionalReveal,
  TextReveal,
} from '../components/ui';

type SupportCategory = 'GENERAL' | 'TECHNICAL' | 'ACADEMIC' | 'BILLING' | 'ACCREDITATION';

export const ContactPage: React.FC = () => {
  const { setCurrentPage, t, activeTenant } = useApp();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState<SupportCategory>('GENERAL');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedTicket, setSubmittedTicket] = useState<{ id: string; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      setErrorMsg('Please fill out all required fields before submitting your inquiry.');
      return;
    }

    setErrorMsg('');
    setSubmittedTicket(null);
    setIsSubmitting(true);

    try {
      const res = await api.submitSupportTicket({
        fullName: fullName.trim(),
        email: email.trim(),
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      const successText =
        res.message || 'Support request received. The Academic Help Desk will follow up shortly.';
      setSubmittedTicket({
        id: res.ticket?.id || '',
        message: successText,
      });
      toast.success('Inquiry submitted', { description: successText });
      setSubject('');
      setMessage('');
    } catch (err: any) {
      const msg = err?.message || 'Unable to submit your inquiry right now. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-background min-h-screen text-foreground transition-colors duration-200">
      {/* Dark Navy-Cyan Hero Header */}
      <section className="relative overflow-hidden hero-navy-aurora border-b border-white/10 py-14 sm:py-18 px-4 sm:px-6 lg:px-8">
        <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern opacity-20 pointer-events-none" />
        <div className="relative z-10 max-w-[1200px] mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-sky-300/30 text-sky-100 text-xs font-bold uppercase tracking-[0.12em] mb-4">
            <HelpCircle size={14} className="text-sky-300" />
            <span>Academic Help Desk</span>
          </div>

          <TextReveal
            as="h1"
            inView={false}
            delay={0.08}
            duration={1.05}
            className="text-3xl sm:text-5xl font-extrabold text-white tracking-[-0.025em] max-w-3xl leading-[1.12]"
          >
            Contact EduSphere &amp; Support Desk
          </TextReveal>

          <TextReveal
            as="p"
            inView={false}
            delay={0.22}
            duration={0.95}
            className="mt-4 text-sm sm:text-lg text-sky-50/90 max-w-2xl leading-relaxed"
          >
            Reach our regional academic operations team for technical assistance, institutional onboarding questions, course guidance, or assessment support.
          </TextReveal>
        </div>
      </section>

      {/* Main Content Split (#FFFFFF / #F5F9FF) */}
      <section className="bg-white dark:bg-background py-14 sm:py-18 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start overflow-x-clip">
          {/* Left Column: Existing Verified Support Channels Only */}
          <DirectionalReveal direction="left" duration={1.2} className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl bg-[#F5F9FF] dark:bg-card border border-[#DCE8F8] dark:border-border p-6 sm:p-7 shadow-xs space-y-5">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#167D9A] dark:text-sky-400">
                  Official Support Channels
                </span>
                <h2 className="text-xl font-extrabold text-[#102B50] dark:text-white mt-1">
                  Regional Support &amp; Governance
                </h2>
                <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 mt-1.5 leading-relaxed m-0">
                  {t.nationalPortal}
                </p>
              </div>

              <div className="space-y-3">
                <div className="rounded-2xl bg-white dark:bg-slate-900/70 border border-[#DCE8F8] dark:border-border p-4 flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#F0F7FF] dark:bg-blue-500/15 text-[#174A75] dark:text-sky-300 border border-[#DCE8F8] dark:border-blue-500/30 flex items-center justify-center shrink-0">
                    <Phone size={18} />
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                      Support Hotline
                    </div>
                    <div className="text-sm font-bold text-[#102B50] dark:text-white mt-0.5">
                      {t.hotline}
                    </div>
                  </div>
                </div>

                {activeTenant?.contactEmail && (
                  <div className="rounded-2xl bg-white dark:bg-slate-900/70 border border-[#DCE8F8] dark:border-border p-4 flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#F0F7FF] dark:bg-blue-500/15 text-[#167D9A] dark:text-sky-400 border border-[#DCE8F8] dark:border-blue-500/30 flex items-center justify-center shrink-0">
                      <Mail size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                        {activeTenant.name} Contact
                      </div>
                      <div className="text-sm font-bold text-[#102B50] dark:text-white mt-0.5 truncate">
                        {activeTenant.contactEmail}
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-2xl bg-white dark:bg-slate-900/70 border border-[#DCE8F8] dark:border-border p-4 flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#F0F7FF] dark:bg-blue-500/15 text-[#167D9A] dark:text-sky-400 border border-[#DCE8F8] dark:border-blue-500/30 flex items-center justify-center shrink-0">
                    <ShieldCheck size={18} />
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                      Endorsement
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-[#102B50] dark:text-slate-200 mt-0.5 leading-snug">
                      {t.ministryBadge}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[#DCE8F8] dark:border-border flex flex-wrap gap-2.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setCurrentPage('institution-register')}
                  leftIcon={<Building2 size={14} />}
                >
                  Institution Onboarding
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentPage('about')}
                  rightIcon={<ArrowRight size={14} />}
                >
                  About EduSphere
                </Button>
              </div>
            </div>
          </DirectionalReveal>

          {/* Right Column: Live Support Ticket Form */}
          <DirectionalReveal direction="right" duration={1.2} delay={0.1} className="lg:col-span-7">
            <div className="rounded-3xl bg-white dark:bg-card border border-[#DCE8F8] dark:border-border p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(16,43,80,0.12)]">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#102B50] dark:text-white tracking-tight mb-1.5">
                Submit a Support Inquiry
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 mb-6">
                Every submission creates an audited help desk ticket routed directly to platform operations.
              </p>

              {submittedTicket && (
                <div className="bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 p-4 rounded-2xl mb-5 flex items-start gap-3 text-xs sm:text-sm">
                  <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Inquiry Submitted</div>
                    <p className="m-0 mt-0.5">{submittedTicket.message}</p>
                    {submittedTicket.id && (
                      <div className="mt-1.5 font-mono text-xs font-bold">
                        Ticket Reference: {submittedTicket.id}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 p-3.5 rounded-xl mb-5 text-xs sm:text-sm font-medium">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-full-name" className="block text-xs font-bold text-foreground mb-1.5">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="contact-full-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full h-11 px-3.5 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-4 focus:ring-blue-500/10 placeholder:text-muted-foreground"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-bold text-foreground mb-1.5">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@institution.edu"
                      className="w-full h-11 px-3.5 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-4 focus:ring-blue-500/10 placeholder:text-muted-foreground"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-category" className="block text-xs font-bold text-foreground mb-1.5">
                      Inquiry Category
                    </label>
                    <select
                      id="contact-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as SupportCategory)}
                      className="w-full h-11 px-3.5 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-4 focus:ring-blue-500/10"
                    >
                      <option value="GENERAL">General Inquiries</option>
                      <option value="TECHNICAL">Technical / Live Classroom</option>
                      <option value="ACADEMIC">Curriculum, Exams &amp; Certificates</option>
                      <option value="BILLING">Tuition &amp; Payments</option>
                      <option value="ACCREDITATION">Institution Accreditation</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="contact-subject" className="block text-xs font-bold text-foreground mb-1.5">
                      Subject <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="contact-subject"
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Brief summary of your request"
                      className="w-full h-11 px-3.5 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-4 focus:ring-blue-500/10 placeholder:text-muted-foreground"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-message" className="block text-xs font-bold text-foreground mb-1.5">
                    Message <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe your question, institutional onboarding request, or technical issue..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-4 focus:ring-blue-500/10 resize-y placeholder:text-muted-foreground"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    isLoading={isSubmitting}
                    icon={<Send size={15} />}
                  >
                    {isSubmitting ? 'Submitting Inquiry...' : 'Send Inquiry'}
                  </Button>
                </div>
              </form>
            </div>
          </DirectionalReveal>
        </div>
      </section>
    </div>
  );
};
