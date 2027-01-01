import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../api';
import { IInstructorApplication, InstructorDegreeLevel } from '../../types';
import { toast } from 'sonner';
import {
  GraduationCap,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ExternalLink,
  Loader2,
  Lock,
  Sparkles,
  UserCheck,
  Video,
  Globe,
} from 'lucide-react';
import { Badge, Button, Input, Modal } from '../ui';

const EXPERTISE_OPTIONS = [
  'Software Engineering',
  'Data Science & AI',
  'Cloud & DevOps',
  'Cybersecurity',
  'Business & Finance',
  'Mathematics & Physics',
  'Design & Creative',
  'Health Sciences',
  'Languages & Communication',
  'Vocational & Trades',
];

const LANGUAGE_OPTIONS = [
  'English',
  'Amharic',
  'Afaan Oromo',
  'Tigrinya',
  'French',
  'Arabic',
  'Spanish',
  'Swahili',
];

const DEGREE_OPTIONS: Array<{ value: InstructorDegreeLevel; label: string }> = [
  { value: 'BACHELORS', label: "Bachelor's Degree (BSc / BA / BEng)" },
  { value: 'MASTERS', label: "Master's Degree (MSc / MA / MBA)" },
  { value: 'DOCTORATE', label: 'Doctorate / PhD' },
  { value: 'DIPLOMA_TVET', label: 'Diploma / TVET Certification' },
  { value: 'PROFESSIONAL_CERT', label: 'Professional Certification / License' },
  { value: 'INDUSTRY_EXPERT', label: 'Industry Practitioner (Portfolio-based)' },
  { value: 'HIGH_SCHOOL', label: 'Secondary / High School Credential' },
];

export interface InstructorApplicationCardProps {
  variant?: 'card' | 'inline';
}

export const InstructorApplicationCard: React.FC<InstructorApplicationCardProps> = ({
  variant = 'card',
}) => {
  const { currentUser, setCurrentPage } = useApp();
  const [application, setApplication] = useState<IInstructorApplication | null>(null);
  const [isInstructor, setIsInstructor] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [showRevisionForm, setShowRevisionForm] = useState<boolean>(false);

  // 1. Personal & Contact
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');

  // 2. Academic & Experience
  const [degreeLevel, setDegreeLevel] = useState<InstructorDegreeLevel | ''>('');
  const [fieldOfStudy, setFieldOfStudy] = useState('');
  const [institutionOrCompany, setInstitutionOrCompany] = useState('');
  const [yearsOfExperience, setYearsOfExperience] = useState('');

  // 3. Teaching Profile & Links
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(['English']);
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [linkedinOrAcademicUrl, setLinkedinOrAcademicUrl] = useState('');
  const [sampleLessonUrl, setSampleLessonUrl] = useState('');
  const [motivation, setMotivation] = useState('');

  // 4. Agreement
  const [agreesToGuidelines, setAgreesToGuidelines] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const authorizedHasInstructor = Boolean(
    currentUser?.authorizedRoles?.includes('INSTRUCTOR') ||
      currentUser?.activeRole === 'INSTRUCTOR'
  );

  useEffect(() => {
    if (currentUser?.fullName && !fullName) {
      setFullName(currentUser.fullName);
    }
  }, [currentUser?.fullName, fullName]);

  useEffect(() => {
    if (!currentUser) {
      setIsInstructor(false);
      setIsLoading(true);
      return;
    }
    if (typeof api.getMyInstructorApplication !== 'function') {
      setIsInstructor(authorizedHasInstructor);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadError('');

    api
      .getMyInstructorApplication()
      .then((res) => {
        if (cancelled) return;
        const app = res.application || null;
        setApplication(app);
        setIsInstructor(Boolean(res.isInstructor || authorizedHasInstructor));
        if (app) {
          setFullName(app.applicantName || currentUser.fullName || '');
          setPhoneNumber(app.phoneNumber || '');
          setDegreeLevel(app.degreeLevel || '');
          setFieldOfStudy(app.fieldOfStudy || '');
          setInstitutionOrCompany(app.institutionOrCompany || '');
          setYearsOfExperience(
            app.yearsOfExperience !== undefined ? String(app.yearsOfExperience) : ''
          );
          setHeadline(app.headline || '');
          setBio(app.bio || '');
          setSelectedCategories(app.expertiseCategories || []);
          setSelectedLanguages(
            app.teachingLanguages && app.teachingLanguages.length > 0
              ? app.teachingLanguages
              : ['English']
          );
          setPortfolioUrl(app.portfolioUrl || '');
          setLinkedinOrAcademicUrl(app.linkedinOrAcademicUrl || '');
          setSampleLessonUrl(app.sampleLessonUrl || '');
          setMotivation(app.motivation || '');
          setAgreesToGuidelines(Boolean(app.agreesToGuidelines));
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setIsInstructor(authorizedHasInstructor);
        setLoadError(err?.message || 'Unable to check instructor application status.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser, authorizedHasInstructor]);

  const toggleCategory = (category: string) => {
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category].slice(0, 10)
    );
  };

  const toggleLanguage = (lang: string) => {
    setSelectedLanguages((prev) =>
      prev.includes(lang)
        ? prev.length > 1
          ? prev.filter((l) => l !== lang)
          : prev
        : [...prev, lang].slice(0, 8)
    );
  };

  const openApplicationForm = () => {
    setFormError('');
    if (variant === 'inline') {
      setShowRevisionForm(true);
    } else {
      setModalOpen(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanPhone = phoneNumber.trim();
    const cleanField = fieldOfStudy.trim();
    const cleanInstitution = institutionOrCompany.trim();
    const cleanHeadline = headline.trim();
    const cleanBio = bio.trim();
    const cleanPortfolio = portfolioUrl.trim();
    const cleanLinkedin = linkedinOrAcademicUrl.trim();
    const cleanSample = sampleLessonUrl.trim();
    const cleanMotivation = motivation.trim();
    const parsedYears = Number(yearsOfExperience);

    if (cleanName.length < 2) {
      setFormError('Please enter your full legal or professional name.');
      return;
    }
    if (!degreeLevel) {
      setFormError('Please select your highest degree or professional qualification.');
      return;
    }
    if (cleanField.length < 2) {
      setFormError('Please enter your field of study or primary discipline.');
      return;
    }
    if (
      yearsOfExperience === '' ||
      Number.isNaN(parsedYears) ||
      !Number.isInteger(parsedYears) ||
      parsedYears < 0 ||
      parsedYears > 60
    ) {
      setFormError('Enter your years of teaching or industry experience (whole number 0–60).');
      return;
    }
    if (cleanHeadline.length < 5) {
      setFormError('Instructor headline must be at least 5 characters.');
      return;
    }
    if (cleanBio.length < 20) {
      setFormError('Teaching bio must be at least 20 characters so reviewers understand your background.');
      return;
    }
    if (selectedCategories.length === 0) {
      setFormError('Select at least one subject area you plan to teach.');
      return;
    }
    if (selectedLanguages.length === 0) {
      setFormError('Select at least one teaching language.');
      return;
    }
    if (cleanPortfolio && !/^https?:\/\//i.test(cleanPortfolio)) {
      setFormError('Personal portfolio URL must start with http:// or https://.');
      return;
    }
    if (cleanLinkedin && !/^https?:\/\//i.test(cleanLinkedin)) {
      setFormError('LinkedIn or academic profile URL must start with http:// or https://.');
      return;
    }
    if (cleanSample && !/^https?:\/\//i.test(cleanSample)) {
      setFormError('Sample lesson video URL must start with http:// or https://.');
      return;
    }
    if (!agreesToGuidelines) {
      setFormError('Please confirm that your credentials are accurate and agree to the teaching standards.');
      return;
    }

    setFormError('');
    setIsSubmitting(true);
    try {
      const res = await api.applyAsInstructor({
        fullName: cleanName,
        phoneNumber: cleanPhone || undefined,
        degreeLevel,
        fieldOfStudy: cleanField,
        institutionOrCompany: cleanInstitution || undefined,
        yearsOfExperience: parsedYears,
        teachingLanguages: selectedLanguages,
        headline: cleanHeadline,
        bio: cleanBio,
        expertiseCategories: selectedCategories,
        portfolioUrl: cleanPortfolio || undefined,
        linkedinOrAcademicUrl: cleanLinkedin || undefined,
        sampleLessonUrl: cleanSample || undefined,
        motivation: cleanMotivation || undefined,
        agreesToGuidelines: true,
      });
      setApplication(res.application);
      setModalOpen(false);
      setShowRevisionForm(false);
      if (variant === 'inline' && typeof document !== 'undefined') {
        document
          .getElementById('instructor-application-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      toast.success('Application submitted. Stay on this page to track your review status.');
    } catch (err: any) {
      const message = err?.message || 'Failed to submit instructor application.';
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!currentUser) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-card border border-slate-200 dark:border-border rounded-2xl p-6 flex items-center gap-3 text-sm text-muted-foreground">
        <Loader2 size={16} className="animate-spin text-[#2563EB] shrink-0" />
        <span>Loading your instructor status…</span>
      </div>
    );
  }

  const applicationFormFields = (
    <form onSubmit={handleSubmit} className="space-y-7">
      {formError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-xs sm:text-sm font-medium text-red-700 dark:text-red-300"
        >
          {formError}
        </div>
      )}

      {/* Section 1: Personal & Contact */}
      <fieldset className="space-y-4 border-0 p-0 m-0">
        <legend className="w-full pb-2.5 mb-3 border-b border-slate-200 dark:border-border flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#172554] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
            1
          </span>
          <span className="text-sm font-bold text-[#172554] dark:text-white">
            Personal &amp; Contact Details
          </span>
        </legend>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Dr. Hanna Tesfaye"
            minLength={2}
            maxLength={100}
            required
          />
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              Verified Account Email
            </label>
            <div className="h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-sm text-slate-600 dark:text-slate-300">
              <span className="truncate">{currentUser.email}</span>
              <Lock size={14} className="text-slate-400 shrink-0" aria-label="Locked verified email" />
            </div>
          </div>
        </div>

        <div className="max-w-sm">
          <Input
            label="Phone Number (Optional)"
            type="tel"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="+251 9XX XXX XXX"
            maxLength={40}
          />
        </div>
      </fieldset>

      {/* Section 2: Education & Teaching Experience */}
      <fieldset className="space-y-4 border-0 p-0 m-0">
        <legend className="w-full pb-2.5 mb-3 border-b border-slate-200 dark:border-border flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#172554] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
            2
          </span>
          <span className="text-sm font-bold text-[#172554] dark:text-white">
            Education &amp; Experience
          </span>
        </legend>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="instructor-degree-level"
              className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1.5"
            >
              Highest Degree / Qualification
              <span className="text-red-500 font-bold" aria-hidden="true">*</span>
            </label>
            <select
              id="instructor-degree-level"
              value={degreeLevel}
              onChange={(e) => setDegreeLevel(e.target.value as InstructorDegreeLevel | '')}
              required
              className="w-full h-11 px-3.5 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">Select qualification level…</option>
              {DEGREE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Years of Teaching / Industry Experience"
            type="number"
            min={0}
            max={60}
            step={1}
            value={yearsOfExperience}
            onChange={(e) => setYearsOfExperience(e.target.value)}
            placeholder="e.g. 5"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Field of Study / Discipline"
            value={fieldOfStudy}
            onChange={(e) => setFieldOfStudy(e.target.value)}
            placeholder="e.g. Computer Science, Civil Engineering"
            maxLength={120}
            required
          />
          <Input
            label="Current University or Organization (Optional)"
            value={institutionOrCompany}
            onChange={(e) => setInstitutionOrCompany(e.target.value)}
            placeholder="e.g. Addis Ababa University or Independent"
            maxLength={160}
          />
        </div>
      </fieldset>

      {/* Section 3: Teaching Profile, Portfolio & Course Proposal */}
      <fieldset className="space-y-4 border-0 p-0 m-0">
        <legend className="w-full pb-2.5 mb-3 border-b border-slate-200 dark:border-border flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#172554] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
            3
          </span>
          <span className="text-sm font-bold text-[#172554] dark:text-white">
            Teaching Profile &amp; Portfolio
          </span>
        </legend>

        <Input
          label="Instructor Headline"
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          placeholder="e.g. Senior Distributed Systems Engineer & Curriculum Author"
          minLength={5}
          maxLength={160}
          required
        />

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="instructor-bio"
              className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1"
            >
              Teaching Bio &amp; Background
              <span className="text-red-500 font-bold" aria-hidden="true">*</span>
            </label>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {bio.length}/2000
            </span>
          </div>
          <textarea
            id="instructor-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={4}
            minLength={20}
            maxLength={2000}
            required
            placeholder="Tell reviewers and future learners about your subject expertise, teaching history, and the practical outcomes students can expect..."
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/20 leading-relaxed"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-foreground mb-2">
            Subject Areas * (Select at least 1, up to 10)
          </label>
          <div className="flex flex-wrap gap-2">
            {EXPERTISE_OPTIONS.map((cat) => {
              const active = selectedCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#172554] text-white border-[#172554] dark:bg-[#2563EB] dark:border-[#2563EB]'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#2563EB]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="flex items-center gap-1.5 text-xs font-bold text-foreground mb-2">
            <Globe size={13} className="text-slate-500" />
            <span>Teaching Languages *</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {LANGUAGE_OPTIONS.map((lang) => {
              const active = selectedLanguages.includes(lang);
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => toggleLanguage(lang)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-50 dark:bg-teal-500/20 text-teal-800 dark:text-teal-200 border-[#14B8A6]'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#14B8A6]'
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <Input
            label="Personal Portfolio / Website URL"
            type="url"
            value={portfolioUrl}
            onChange={(e) => setPortfolioUrl(e.target.value)}
            placeholder="https://your-portfolio.com"
            leftIcon={<ExternalLink size={15} />}
          />
          <Input
            label="LinkedIn / Google Scholar URL (Optional)"
            type="url"
            value={linkedinOrAcademicUrl}
            onChange={(e) => setLinkedinOrAcademicUrl(e.target.value)}
            placeholder="https://linkedin.com/in/..."
            leftIcon={<ExternalLink size={15} />}
          />
        </div>

        <Input
          label="Sample Lesson / Intro Video URL (Optional)"
          type="url"
          value={sampleLessonUrl}
          onChange={(e) => setSampleLessonUrl(e.target.value)}
          placeholder="https://youtube.com/... or Loom / Drive link"
          leftIcon={<Video size={15} />}
        />

        <div>
          <label htmlFor="instructor-motivation" className="block text-xs font-bold text-foreground mb-1.5">
            First Course Idea &amp; Goals (Optional)
          </label>
          <textarea
            id="instructor-motivation"
            value={motivation}
            onChange={(e) => setMotivation(e.target.value)}
            rows={2}
            maxLength={1500}
            placeholder="Briefly outline the first course you plan to teach, who it helps, and how you will assess learners..."
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/20 leading-relaxed"
          />
        </div>
      </fieldset>

      {/* Section 4: Quality Standards Agreement */}
      <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 cursor-pointer">
        <input
          type="checkbox"
          checked={agreesToGuidelines}
          onChange={(e) => setAgreesToGuidelines(e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB] shrink-0"
        />
        <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
          I confirm that the credentials provided above are accurate, that all courses I submit will be original or properly licensed, and that I understand every course requires platform-admin review before publishing.
        </span>
      </label>

      <div className="flex flex-wrap justify-end gap-2.5 pt-1">
        {variant === 'card' && (
          <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
            Cancel
          </Button>
        )}
        {variant === 'inline' && application?.status === 'REJECTED' && (
          <Button type="button" variant="secondary" onClick={() => setShowRevisionForm(false)}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" size={variant === 'inline' ? 'lg' : 'md'} isLoading={isSubmitting}>
          {isSubmitting ? 'Submitting Application…' : 'Submit Application'}
        </Button>
      </div>
    </form>
  );

  // Status banner bodies shared across inline & card variants
  const approvedView = (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3 py-1 rounded-full">
        <UserCheck size={14} />
        <span>Approved EduSphere Instructor</span>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed m-0">
        Your instructor profile is verified. Open <strong>Instructor Studio</strong> to build courses, configure quizzes and certificates, and submit courses for publication review.
      </p>
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="primary"
          size={variant === 'inline' ? 'md' : 'sm'}
          onClick={() => setCurrentPage('teacher-studio')}
          rightIcon={<ArrowRight size={14} />}
          className={variant === 'card' ? 'w-full' : ''}
        >
          Open Instructor Studio
        </Button>
      </div>
    </div>
  );

  const pendingView = application && (
    <div className="space-y-5">
      <div className="rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-4 space-y-1.5">
        <div className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
          <Clock size={14} />
          <span>Application Under Admin Review</span>
        </div>
        <div className="text-sm font-bold text-[#172554] dark:text-white">{application.headline}</div>
        <div className="text-xs text-slate-600 dark:text-slate-300">
          Submitted {new Date(application.createdAt).toLocaleDateString()} •{' '}
          {application.expertiseCategories.join(', ')}
        </div>
      </div>

      {variant === 'inline' && (
        <div className="rounded-xl bg-[#FAFBFD] dark:bg-slate-900/50 border border-slate-200 dark:border-border p-4 sm:p-5 space-y-3 text-xs sm:text-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Submitted Application Summary
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 m-0">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Full Name</dt>
              <dd className="font-semibold text-[#172554] dark:text-white m-0 mt-0.5">{application.applicantName}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Verified Email</dt>
              <dd className="font-semibold text-[#172554] dark:text-white m-0 mt-0.5 truncate">{application.applicantEmail}</dd>
            </div>
            {application.degreeLevel && (
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Qualification</dt>
                <dd className="font-semibold text-[#172554] dark:text-white m-0 mt-0.5">
                  {DEGREE_OPTIONS.find((d) => d.value === application.degreeLevel)?.label || application.degreeLevel}
                </dd>
              </div>
            )}
            {application.yearsOfExperience !== undefined && (
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Experience</dt>
                <dd className="font-semibold text-[#172554] dark:text-white m-0 mt-0.5">
                  {application.yearsOfExperience} {application.yearsOfExperience === 1 ? 'year' : 'years'}
                </dd>
              </div>
            )}
            {application.fieldOfStudy && (
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Field of Study</dt>
                <dd className="font-semibold text-[#172554] dark:text-white m-0 mt-0.5">{application.fieldOfStudy}</dd>
              </div>
            )}
            {application.institutionOrCompany && (
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Organization</dt>
                <dd className="font-semibold text-[#172554] dark:text-white m-0 mt-0.5">{application.institutionOrCompany}</dd>
              </div>
            )}
            {application.teachingLanguages && application.teachingLanguages.length > 0 && (
              <div className="sm:col-span-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Teaching Languages</dt>
                <dd className="font-semibold text-[#172554] dark:text-white m-0 mt-0.5">
                  {application.teachingLanguages.join(', ')}
                </dd>
              </div>
            )}
          </dl>

          {(application.portfolioUrl || application.linkedinOrAcademicUrl || application.sampleLessonUrl) && (
            <div className="pt-2 border-t border-slate-200 dark:border-border flex flex-wrap gap-3 text-xs">
              {application.portfolioUrl && (
                <a href={application.portfolioUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#2563EB] dark:text-sky-400 hover:underline">
                  <span>Portfolio</span>
                  <ExternalLink size={12} />
                </a>
              )}
              {application.linkedinOrAcademicUrl && (
                <a href={application.linkedinOrAcademicUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#2563EB] dark:text-sky-400 hover:underline">
                  <span>LinkedIn / Scholar</span>
                  <ExternalLink size={12} />
                </a>
              )}
              {application.sampleLessonUrl && (
                <a href={application.sampleLessonUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#2563EB] dark:text-sky-400 hover:underline">
                  <span>Sample Lesson</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>
          )}
        </div>
      )}

      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed m-0">
        Your information has been saved for review. You do not need to go to the Learner Dashboard—return to this page anytime (or sign back in) to check your approval status. Once approved, <strong>Instructor Studio</strong> unlocks automatically.
      </p>

      {variant === 'inline' && (
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Button
            variant="secondary"
            size="md"
            onClick={() => setCurrentPage('landing')}
          >
            Back to Home
          </Button>
          <Button
            variant="ghost"
            size="md"
            onClick={() => setCurrentPage('catalog')}
            rightIcon={<ArrowRight size={14} />}
          >
            Browse Courses
          </Button>
        </div>
      )}
    </div>
  );

  const rejectedView = application && (
    <div className="space-y-4">
      <div className="rounded-xl bg-red-50/70 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 p-4 space-y-1.5">
        <div className="text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-1.5">
          <XCircle size={14} />
          <span>Updates Requested by Reviewer</span>
        </div>
        <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 m-0 leading-relaxed">
          {application.remarks || 'Please expand your teaching bio, qualification details, or portfolio link and resubmit.'}
        </p>
      </div>
      <Button
        variant="primary"
        size={variant === 'inline' ? 'md' : 'sm'}
        onClick={openApplicationForm}
        leftIcon={<Sparkles size={14} />}
        className={variant === 'card' ? 'w-full' : ''}
      >
        Update &amp; Reapply as Instructor
      </Button>
    </div>
  );

  // Inline editorial sheet for /teach
  if (variant === 'inline') {
    return (
      <div className="bg-white dark:bg-card border border-slate-200 dark:border-border rounded-2xl p-6 sm:p-8 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(23,37,84,0.1)]">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
          <div>
            <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#172554] dark:text-white tracking-tight m-0">
              {isInstructor || application?.status === 'APPROVED'
                ? 'Instructor Access Active'
                : application?.status === 'PENDING'
                  ? 'Application Received'
                  : 'Instructor Application'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 m-0">
              {isInstructor || application?.status === 'APPROVED'
                ? 'Manage your published courses, quizzes, and learners from Instructor Studio.'
                : application?.status === 'PENDING'
                  ? 'We will notify you by email and in-app notification once review is complete.'
                  : 'Share your academic credentials, experience, and teaching profile below.'}
            </p>
          </div>
          {isInstructor ? (
            <Badge variant="verified" size="sm">Active</Badge>
          ) : application?.status === 'PENDING' ? (
            <Badge variant="pending" size="sm">Under Review</Badge>
          ) : application?.status === 'REJECTED' ? (
            <Badge variant="danger" size="sm">Revision Requested</Badge>
          ) : null}
        </div>

        {loadError && (
          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3 mb-5">
            {loadError}
          </p>
        )}

        {isInstructor || application?.status === 'APPROVED'
          ? approvedView
          : application?.status === 'PENDING'
            ? pendingView
            : application?.status === 'REJECTED' && !showRevisionForm
              ? rejectedView
              : applicationFormFields}
      </div>
    );
  }

  // Compact card variant for LearnerDashboard sidebar
  return (
    <>
      <div className="bg-white dark:bg-card border border-slate-200 dark:border-border rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <GraduationCap size={18} className="text-[#172554] dark:text-sky-400" />
            <h3 className="text-sm sm:text-base font-extrabold text-[#172554] dark:text-white m-0">
              Teach on EduSphere
            </h3>
          </div>
          {isInstructor ? (
            <Badge variant="verified" size="sm">Active</Badge>
          ) : application?.status === 'PENDING' ? (
            <Badge variant="pending" size="sm">Pending Review</Badge>
          ) : application?.status === 'REJECTED' ? (
            <Badge variant="danger" size="sm">Needs Revision</Badge>
          ) : null}
        </div>

        {loadError && (
          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3 mb-3">
            {loadError}
          </p>
        )}

        {isInstructor || application?.status === 'APPROVED' ? (
          approvedView
        ) : application?.status === 'PENDING' ? (
          pendingView
        ) : application?.status === 'REJECTED' ? (
          rejectedView
        ) : (
          <div className="space-y-3">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed m-0">
              Share your expertise with learners worldwide. Your enrollments and certificates remain right alongside Instructor Studio.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={openApplicationForm}
              leftIcon={<GraduationCap size={14} />}
              className="w-full"
            >
              Apply to Become an Instructor
            </Button>
          </div>
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Instructor Application"
        subtitle="Provide your academic background, teaching experience, and portfolio for review."
        maxWidth={720}
      >
        {applicationFormFields}
      </Modal>
    </>
  );
};
