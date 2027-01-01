import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../api';
import { IInstructorApplication } from '../../types';
import { toast } from 'sonner';
import {
  GraduationCap,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ExternalLink,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { Badge, Button, Input, Modal } from '../ui';

const EXPERTISE_OPTIONS = [
  'Software Engineering',
  'Data Science & AI',
  'Cloud & DevOps',
  'Business & Finance',
  'Mathematics & Physics',
  'Design & Creative',
  'Health Sciences',
  'Vocational & Trades',
];

export const InstructorApplicationCard: React.FC = () => {
  const { currentUser, setCurrentPage } = useApp();
  const [application, setApplication] = useState<IInstructorApplication | null>(null);
  const [isInstructor, setIsInstructor] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [modalOpen, setModalOpen] = useState<boolean>(false);

  // Application Form State
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [motivation, setMotivation] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const authorizedHasInstructor = Boolean(
    currentUser?.authorizedRoles?.includes('INSTRUCTOR') ||
      currentUser?.activeRole === 'INSTRUCTOR'
  );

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
        setApplication(res.application || null);
        setIsInstructor(Boolean(res.isInstructor || authorizedHasInstructor));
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

  const openApplicationForm = () => {
    if (application) {
      setHeadline(application.headline || '');
      setBio(application.bio || '');
      setSelectedCategories(application.expertiseCategories || []);
      setPortfolioUrl(application.portfolioUrl || '');
      setMotivation(application.motivation || '');
    }
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanHeadline = headline.trim();
    const cleanBio = bio.trim();
    const cleanPortfolio = portfolioUrl.trim();

    if (cleanHeadline.length < 5) {
      setFormError('Headline must be at least 5 characters.');
      return;
    }
    if (cleanBio.length < 20) {
      setFormError('Teaching bio must be at least 20 characters.');
      return;
    }
    if (selectedCategories.length === 0) {
      setFormError('Select at least one expertise category.');
      return;
    }
    if (cleanPortfolio && !/^https?:\/\//i.test(cleanPortfolio)) {
      setFormError('Portfolio URL must begin with http:// or https://.');
      return;
    }

    setFormError('');
    setIsSubmitting(true);
    try {
      const res = await api.applyAsInstructor({
        headline: cleanHeadline,
        bio: cleanBio,
        expertiseCategories: selectedCategories,
        portfolioUrl: cleanPortfolio || undefined,
        motivation: motivation.trim() || undefined,
      });
      setApplication(res.application);
      setModalOpen(false);
      toast.success('Instructor application submitted for administrative review.');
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
      <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex items-center gap-3 text-xs text-muted-foreground">
        <Loader2 size={16} className="animate-spin text-blue-600 shrink-0" />
        <span>Checking instructor eligibility…</span>
      </div>
    );
  }

  return (
    <>
      <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <GraduationCap size={18} className="text-blue-700 dark:text-sky-400" />
            <h3 className="text-sm sm:text-base font-extrabold text-foreground m-0">
              Teach on EduSphere
            </h3>
          </div>
          {isInstructor ? (
            <Badge variant="verified" size="sm">Instructor Active</Badge>
          ) : application?.status === 'PENDING' ? (
            <Badge variant="pending" size="sm">Pending Review</Badge>
          ) : application?.status === 'REJECTED' ? (
            <Badge variant="danger" size="sm">Needs Revision</Badge>
          ) : null}
        </div>

        {loadError ? (
          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3 mb-3">
            {loadError}
          </p>
        ) : null}

        {isInstructor ? (
          <div className="space-y-3">
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed m-0">
              You are an approved <strong>EduSphere Instructor</strong>. Open Instructor Studio anytime while keeping full access to your own courses and certificates—no mode switching needed.
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCurrentPage('teacher-studio')}
              rightIcon={<ArrowRight size={14} />}
              className="w-full"
            >
              Open Instructor Studio
            </Button>
          </div>
        ) : application?.status === 'PENDING' ? (
          <div className="space-y-2.5">
            <div className="rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3.5 text-xs space-y-1">
              <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <Clock size={14} />
                <span>Application Under Admin Review</span>
              </div>
              <div className="text-foreground font-semibold">{application.headline}</div>
              <div className="text-muted-foreground">
                Submitted {new Date(application.createdAt).toLocaleDateString()} • {application.expertiseCategories.join(', ')}
              </div>
            </div>
            <p className="text-xs text-muted-foreground m-0">
              You will be notified immediately once a marketplace administrator completes your review.
            </p>
          </div>
        ) : application?.status === 'APPROVED' ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3.5 text-xs">
              <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 mb-1">
                <CheckCircle2 size={14} />
                <span>Application Approved</span>
              </div>
              <span className="text-muted-foreground">
                Sign out and back in or switch active role to open Instructor Studio.
              </span>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCurrentPage('teacher-studio')}
              rightIcon={<ArrowRight size={14} />}
              className="w-full"
            >
              Open Instructor Studio
            </Button>
          </div>
        ) : application?.status === 'REJECTED' ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-red-50/80 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 p-3.5 text-xs space-y-1">
              <div className="font-bold text-red-700 dark:text-red-300 flex items-center gap-1.5">
                <XCircle size={14} />
                <span>Revision Requested</span>
              </div>
              <p className="text-foreground m-0 leading-relaxed">
                {application.remarks || 'Please refine your teaching bio and expertise details and reapply.'}
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={openApplicationForm}
              icon={<Sparkles size={14} />}
              className="w-full"
            >
              Update &amp; Reapply as Instructor
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed m-0">
              Share your expertise with learners worldwide. Applying keeps all your Learner enrollments and progress intact.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={openApplicationForm}
              icon={<GraduationCap size={14} />}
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
        subtitle="Apply for marketplace instructor permissions. Your Learner access remains unaffected."
        maxWidth={620}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-xs font-semibold text-red-700 dark:text-red-300"
            >
              {formError}
            </div>
          )}

          <Input
            label="Instructor Headline *"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="e.g. Senior Distributed Systems Engineer & Curriculum Author"
            minLength={5}
            maxLength={160}
            required
          />

          <div>
            <label className="block text-xs font-bold text-foreground mb-1.5">
              Teaching Bio &amp; Experience *
            </label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={4}
              minLength={20}
              maxLength={2000}
              required
              placeholder="Describe your subject matter expertise, teaching background, and courses you intend to publish (minimum 20 characters)..."
              className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-2">
              Expertise Categories * (Select up to 10)
            </label>
            <div className="flex flex-wrap gap-2">
              {EXPERTISE_OPTIONS.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-surface-subtle text-foreground border-border hover:border-blue-500'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <Input
            label="Portfolio / Sample Syllabus URL (Optional)"
            type="url"
            value={portfolioUrl}
            onChange={(e) => setPortfolioUrl(e.target.value)}
            placeholder="https://portfolio.example.com"
            leftIcon={<ExternalLink size={15} />}
          />

          <div>
            <label className="block text-xs font-bold text-foreground mb-1.5">
              Course Goals (Optional)
            </label>
            <textarea
              value={motivation}
              onChange={(e) => setMotivation(e.target.value)}
              rows={2}
              maxLength={1500}
              placeholder="What first course do you plan to launch on EduSphere?"
              className="w-full rounded-xl border border-input bg-card px-3.5 py-2 text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              {isSubmitting ? 'Submitting...' : 'Submit Application'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
};
