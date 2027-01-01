import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { OnboardingGuide } from '../components/common/OnboardingGuide';
import { AccountSettingsModal } from '../components/common/AccountSettingsModal';
import { IAssessment, IAssessmentSubmission, ICategory, ICourse } from '../types';
import { cn, formatCoursePrice } from '../lib/utils';
import { isDisallowedPrimaryCourse } from '../lib/courseScope';
import { ExamQuestionBuilder, EditableQuestion } from '../components/exam/ExamQuestionBuilder';
import { ExamImportModal } from '../components/exam/ExamImportModal';
import { ExamReviewPreviewModal } from '../components/exam/ExamReviewPreviewModal';
import { LiveAndAnnouncementsPanel } from '../components/instructor/LiveAndAnnouncementsPanel';
import { InstructorAnalyticsPanel } from '../components/instructor/InstructorAnalyticsPanel';
import { EarningsPayoutPanel } from '../components/instructor/EarningsPayoutPanel';
import {
  Check,
  ArrowRight,
  ArrowLeft,
  Plus,
  Trash2,
  Video,
  FileText,
  ShieldCheck,
  UploadCloud,
  CheckCircle2,
  DollarSign,
  Layers,
  Sparkles,
  Clock,
  Award,
  BookOpen,
  ExternalLink,
  ClipboardCheck,
  CheckCircle,
  MessageSquare,
  Save,
  Edit3,
  Eye,
  Send,
  Target,
  ChevronUp,
  ChevronDown,
  X,
  Settings,
  Megaphone,
  BarChart3,
  PlayCircle,
  Globe,
} from 'lucide-react';
import { Button, Badge, StatCard, ToastViewport, useToast, Breadcrumbs, TextReveal, StaggerReveal, StaggerItem } from '../components/ui';

export const TeacherCourseStudio: React.FC = () => {
  const { setCurrentPage, openCourse, openLesson } = useApp();
  const { toast, showToast, dismissToast } = useToast();
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [activeTab, setActiveTab] = useState<'creator' | 'my-courses' | 'exams' | 'live' | 'analytics' | 'earnings'>('creator');
  const [existingCourses, setExistingCourses] = useState<ICourse[]>([]);
  const [marketplaceCategories, setMarketplaceCategories] = useState<ICategory[]>([]);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editingCourseStatus, setEditingCourseStatus] = useState<ICourse['approvalStatus'] | undefined>(undefined);
  const [editingApprovalRemarks, setEditingApprovalRemarks] = useState<string | undefined>(undefined);
  const [courseToDelete, setCourseToDelete] = useState<ICourse | null>(null);
  const [isDeletingCourse, setIsDeletingCourse] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [submittingReviewCourseId, setSubmittingReviewCourseId] = useState<string | null>(null);

  // Step 1: Basic Info & Marketplace Metadata
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Computer Science');
  const [level, setLevel] = useState<string>('University Undergraduate');
  const [language, setLanguage] = useState<string>('en');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'UNLISTED'>('PUBLIC');
  const [currency, setCurrency] = useState<'USD' | 'ETB' | 'EUR' | 'GBP'>('USD');
  const [price, setPrice] = useState(0);
  const [requirements, setRequirements] = useState<string[]>(['']);
  const [targetAudience, setTargetAudience] = useState<string[]>(['']);
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);

  // Step 2: Content Modules
  const [modules, setModules] = useState<Array<{
    id?: string;
    title: string;
    description?: string;
    learningObjectives?: string[];
    estimatedMinutes?: number;
    lessons: Array<{
      id?: string;
      title: string;
      type: 'VIDEO' | 'DOCUMENT' | 'QUIZ';
      duration: number;
      videoUrl?: string;
      isFreePreview?: boolean;
      uploading?: boolean;
    }>;
  }>>([
    {
      title: '',
      description: '',
      learningObjectives: [''],
      estimatedMinutes: 30,
      lessons: [{ title: '', type: 'VIDEO', duration: 15, isFreePreview: true }],
    },
  ]);
  const [previewingModuleIdx, setPreviewingModuleIdx] = useState<number | null>(null);

  // Step 3: Examination & Certification Standards
  const [examTitle, setExamTitle] = useState('');
  const [examInstructions, setExamInstructions] = useState(
    'Answer all questions. Browser focus loss, tab switching, and copy-paste events are actively recorded by anti-cheating telemetry.'
  );
  const [examDuration, setExamDuration] = useState(30);
  const [examType, setExamType] = useState<'FINAL_EXAM' | 'MIDTERM' | 'QUIZ' | 'ASSIGNMENT'>('FINAL_EXAM');
  const [passingGrade, setPassingGrade] = useState(75);
  const [issueCertificate, setIssueCertificate] = useState(true);
  const [certificateTitle, setCertificateTitle] = useState('');
  const [antiCheatingEnabled, setAntiCheatingEnabled] = useState(true);
  const [hlsTranscoding, setHlsTranscoding] = useState(true);

  // Course-Level Certificate Completion Eligibility Criteria
  const [courseIssueCertificate, setCourseIssueCertificate] = useState(true);
  const [requireAllLessons, setRequireAllLessons] = useState(true);
  const [requireMandatoryQuizzes, setRequireMandatoryQuizzes] = useState(true);
  const [requireAssignments, setRequireAssignments] = useState(false);
  const [requireFinalExam, setRequireFinalExam] = useState(true);
  const [minimumPassingGradePct, setMinimumPassingGradePct] = useState(75);

  // Examination Questions
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);

  // Standalone Exam, Quiz & Grading Studio State
  const [studioCourseId, setStudioCourseId] = useState('');
  const [standaloneModuleId, setStandaloneModuleId] = useState('');
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [showDashboardImportModal, setShowDashboardImportModal] = useState(false);
  const [courseAssessments, setCourseAssessments] = useState<IAssessment[]>([]);
  const [loadingAssessments, setLoadingAssessments] = useState(false);
  const [standaloneTitle, setStandaloneTitle] = useState('');
  const [standaloneType, setStandaloneType] = useState<'FINAL_EXAM' | 'MIDTERM' | 'QUIZ' | 'ASSIGNMENT'>('QUIZ');
  const [standaloneInstructions, setStandaloneInstructions] = useState(
    'Complete each item carefully. Use Next/Previous and Review your responses before submitting.'
  );
  const [standaloneDuration, setStandaloneDuration] = useState(25);
  const [standalonePassing, setStandalonePassing] = useState(70);
  const [standaloneIssueCert, setStandaloneIssueCert] = useState(true);
  const [standaloneCertTitle, setStandaloneCertTitle] = useState('');
  const [standaloneAntiCheat, setStandaloneAntiCheat] = useState(true);
  const [standaloneQuizMode, setStandaloneQuizMode] = useState<'PRACTICE' | 'GRADED' | 'MANDATORY'>('GRADED');
  const [standaloneMaxAttempts, setStandaloneMaxAttempts] = useState<number>(3);
  const [standaloneReleaseImmediately, setStandaloneReleaseImmediately] = useState<boolean>(true);
  const [standaloneQuestions, setStandaloneQuestions] = useState<EditableQuestion[]>([]);
  const [isSavingStandaloneExam, setIsSavingStandaloneExam] = useState(false);
  const [previewReviewExam, setPreviewReviewExam] = useState<IAssessment | null>(null);
  const [isReviewWorkflowBusy, setIsReviewWorkflowBusy] = useState(false);

  // Submissions & Grading State
  const [selectedExamForSubmissions, setSelectedExamForSubmissions] = useState<IAssessment | null>(null);
  const [submissions, setSubmissions] = useState<IAssessmentSubmission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [gradeScores, setGradeScores] = useState<Record<string, Record<string, number>>>({});
  const [gradeFeedback, setGradeFeedback] = useState<Record<string, string>>({});
  const [gradingSubmissionId, setGradingSubmissionId] = useState<string | null>(null);

  // Success Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const loadStudioCourses = async () => {
    try {
      const res =
        typeof api.getMyAuthoredCourses === 'function'
          ? await api.getMyAuthoredCourses().catch(() => api.getCourses())
          : await api.getCourses();
      const list = (res.courses || []).filter((c) => !isDisallowedPrimaryCourse(c));
      setExistingCourses(list);
      if (list.length > 0 && !studioCourseId) {
        setStudioCourseId(list[0].id);
      }
    } catch {
      setExistingCourses([]);
    }
  };

  useEffect(() => {
    void loadStudioCourses();
    if (typeof api.getCategories === 'function') {
      api.getCategories()
        .then((res) => setMarketplaceCategories(res?.categories || []))
        .catch(() => undefined);
    }
  }, []);

  const handleAddModule = () => {
    setModules([
      ...modules,
      {
        title: '',
        description: '',
        learningObjectives: [''],
        estimatedMinutes: 30,
        lessons: [{ title: '', type: 'VIDEO', duration: 15 }],
      },
    ]);
  };

  const handleRemoveModule = (moduleIndex: number) => {
    if (modules.length <= 1) return;
    setModules(modules.filter((_, idx) => idx !== moduleIndex));
  };

  const handleAddLesson = (moduleIndex: number) => {
    const updated = [...modules];
    updated[moduleIndex].lessons.push({
      title: '',
      type: 'VIDEO',
      duration: 15,
    });
    setModules(updated);
  };

  const handleRemoveLesson = (moduleIndex: number, lessonIndex: number) => {
    const updated = [...modules];
    if (updated[moduleIndex].lessons.length <= 1) return;
    updated[moduleIndex].lessons = updated[moduleIndex].lessons.filter((_, idx) => idx !== lessonIndex);
    setModules(updated);
  };

  const loadAssessmentsForCourse = async (targetCourseId: string) => {
    if (!targetCourseId) {
      setCourseAssessments([]);
      return;
    }
    setLoadingAssessments(true);
    try {
      const listRes = api.getAssessmentsByCourse
        ? await Promise.resolve(api.getAssessmentsByCourse(targetCourseId)).catch(() => ({ assessments: [] as IAssessment[] }))
        : { assessments: [] as IAssessment[] };
      if (listRes?.assessments && listRes.assessments.length > 0) {
        setCourseAssessments(listRes.assessments);
      } else if (api.getAssessmentByCourse) {
        const singleRes = await Promise.resolve(api.getAssessmentByCourse(targetCourseId)).catch(() => ({ assessment: null }));
        setCourseAssessments(singleRes?.assessment ? [singleRes.assessment] : []);
      } else {
        setCourseAssessments([]);
      }
    } finally {
      setLoadingAssessments(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'exams' && studioCourseId) {
      loadAssessmentsForCourse(studioCourseId);
    }
  }, [activeTab, studioCourseId]);

  const handleSaveStandaloneExam = async (saveStatus: 'DRAFT' | 'PUBLISHED' = 'PUBLISHED') => {
    if (!studioCourseId) {
      showToast({ title: 'Select a course', description: 'Choose a course before saving an exam or quiz.', tone: 'error' });
      return;
    }
    const validQuestions = standaloneQuestions.filter((q) => q.prompt.trim().length > 0);
    if (validQuestions.length === 0) {
      showToast({
        title: 'Add or import questions',
        description: 'Add at least one valid question (or import an exam) before saving.',
        tone: 'error',
      });
      return;
    }

    setIsSavingStandaloneExam(true);
    try {
      const selectedCourse = existingCourses.find((c) => c.id === studioCourseId);
      const selectedModule = selectedCourse?.modules?.find((m) => m.id === standaloneModuleId);
      const fallbackTitle = `${selectedCourse?.title || 'Course'} - ${
        standaloneType === 'QUIZ'
          ? 'Knowledge Quiz'
          : standaloneType === 'MIDTERM'
            ? 'Midterm Exam'
            : standaloneType === 'ASSIGNMENT'
              ? 'Graded Assignment'
              : 'Final Certification Exam'
      }`;

      const payload = {
        courseId: studioCourseId,
        moduleId: standaloneModuleId || undefined,
        chapterTitle: selectedModule?.title || undefined,
        status: saveStatus,
        title: standaloneTitle.trim() || fallbackTitle,
        type: standaloneType,
        quizMode: standaloneType === 'QUIZ' ? standaloneQuizMode : undefined,
        maxAttempts: standaloneMaxAttempts,
        releaseResultsImmediately: standaloneReleaseImmediately,
        instructions: standaloneInstructions,
        durationMinutes: standaloneDuration,
        passingScorePct: standalonePassing,
        issueCertificate: standaloneIssueCert,
        certificateTitle: standaloneIssueCert ? standaloneCertTitle.trim() || undefined : undefined,
        questions: validQuestions,
      };

      if (editingDraftId && typeof api.updateAssessment === 'function') {
        await api.updateAssessment(editingDraftId, {
          moduleId: payload.moduleId || '',
          chapterTitle: payload.chapterTitle,
          status: saveStatus,
          title: payload.title,
          type: payload.type,
          quizMode: payload.quizMode,
          maxAttempts: payload.maxAttempts,
          releaseResultsImmediately: payload.releaseResultsImmediately,
          instructions: payload.instructions,
          durationMinutes: payload.durationMinutes,
          passingScorePct: payload.passingScorePct,
          issueCertificate: payload.issueCertificate,
          certificateTitle: payload.certificateTitle,
          questions: payload.questions,
        });
      } else {
        await api.createAssessment(payload);
      }

      showToast({
        title: saveStatus === 'DRAFT' ? 'Exam Saved as Draft' : 'Exam / Quiz Saved',
        description:
          saveStatus === 'DRAFT'
            ? 'Saved as a Draft. Preview or submit for administrative review when ready.'
            : standaloneIssueCert
              ? 'Assessment saved with certification settings. Drafts require approval before student publish.'
              : 'Assessment saved to course syllabus.',
        tone: 'success',
      });

      setEditingDraftId(null);
      setStandaloneTitle('');
      setStandaloneCertTitle('');
      setStandaloneQuestions([]);
      await loadAssessmentsForCourse(studioCourseId);
    } catch (err: any) {
      showToast({
        title: saveStatus === 'DRAFT' ? 'Failed to save draft' : 'Failed to save exam',
        description: err?.message || 'Unable to save assessment.',
        tone: 'error',
      });
    } finally {
      setIsSavingStandaloneExam(false);
    }
  };

  const handleLoadDraftIntoBuilder = (exam: IAssessment) => {
    setEditingDraftId(exam.id);
    setStandaloneTitle(exam.title || '');
    setStandaloneType((exam.type as any) || 'FINAL_EXAM');
    setStandaloneQuizMode((exam.quizMode as any) || 'GRADED');
    setStandaloneMaxAttempts(typeof exam.maxAttempts === 'number' ? exam.maxAttempts : 3);
    setStandaloneReleaseImmediately(exam.releaseResultsImmediately !== false);
    setStandaloneInstructions(exam.instructions || '');
    setStandaloneDuration(exam.durationMinutes || 30);
    setStandalonePassing(exam.passingScorePct || 75);
    setStandaloneIssueCert(exam.issueCertificate !== false);
    setStandaloneCertTitle(exam.certificateTitle || '');
    setStandaloneModuleId(exam.moduleId || '');
    setStandaloneQuestions(
      (exam.questions || []).map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        options: q.options || [],
        correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0,
        acceptableAnswers: q.acceptableAnswers || [],
        points: q.points || 10,
        explanation: q.explanation,
      }))
    );
    showToast({ title: 'Draft loaded into builder', description: `Editing "${exam.title}"`, tone: 'info' });
  };

  const handleSubmitExamForReview = async (examId: string) => {
    setIsReviewWorkflowBusy(true);
    try {
      if (typeof api.submitAssessmentForReview === 'function') {
        await api.submitAssessmentForReview(examId);
      } else if (typeof api.updateAssessment === 'function') {
        await api.updateAssessment(examId, { status: 'PENDING_REVIEW' });
      }
      showToast({
        title: 'Submitted for Review',
        description: 'Examination moved to Pending Review for academic/admin approval.',
        tone: 'success',
      });
      setPreviewReviewExam(null);
      await loadAssessmentsForCourse(studioCourseId);
    } catch (err: any) {
      showToast({
        title: 'Submission failed',
        description: err?.message || 'Could not submit examination for review.',
        tone: 'error',
      });
    } finally {
      setIsReviewWorkflowBusy(false);
    }
  };

  const handlePublishDraftAssessment = async (examId: string) => {
    setIsReviewWorkflowBusy(true);
    try {
      if (typeof api.publishApprovedAssessment === 'function') {
        await api.publishApprovedAssessment(examId);
      } else if (typeof api.updateAssessment === 'function') {
        await api.updateAssessment(examId, { status: 'PUBLISHED' });
      }
      showToast({ title: 'Examination Published', description: 'Examination is now visible to enrolled learners.', tone: 'success' });
      setPreviewReviewExam(null);
      await loadAssessmentsForCourse(studioCourseId);
    } catch (err: any) {
      showToast({ title: 'Publish failed', description: err?.message || 'Could not publish exam. Approval may be required.', tone: 'error' });
    } finally {
      setIsReviewWorkflowBusy(false);
    }
  };

  const handleInspectSubmissions = async (exam: IAssessment) => {
    setSelectedExamForSubmissions(exam);
    setLoadingSubmissions(true);
    try {
      const res = await api.getAssessmentSubmissions(exam.id);
      const list = res.submissions || [];
      setSubmissions(list);

      const initialScores: Record<string, Record<string, number>> = {};
      const initialFeedback: Record<string, string> = {};
      list.forEach((sub: any) => {
        const scoreMap: Record<string, number> = {};
        (exam.questions || []).forEach((q) => {
          const ans = (sub.answers || []).find((a: any) => a.questionId === q.id);
          scoreMap[q.id] = ans?.scoreAwarded ?? ans?.awardedPoints ?? 0;
        });
        initialScores[sub.id] = scoreMap;
        initialFeedback[sub.id] = sub.instructorFeedback || '';
      });
      setGradeScores(initialScores);
      setGradeFeedback(initialFeedback);
    } catch (err: any) {
      showToast({
        title: 'Failed to load submissions',
        description: err?.message || 'Unable to load student submissions.',
        tone: 'error',
      });
      setSubmissions([]);
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const handleFinalizeSubmissionGrade = async (sub: IAssessmentSubmission) => {
    if (!selectedExamForSubmissions) return;
    setGradingSubmissionId(sub.id);
    try {
      const qScores = gradeScores[sub.id] || {};
      const questionGrades = (selectedExamForSubmissions.questions || []).map((q) => ({
        questionId: q.id,
        scoreAwarded: Number(qScores[q.id] ?? 0),
      }));

      await api.gradeAssessmentSubmission(sub.id, {
        questionGrades,
        overallFeedback: gradeFeedback[sub.id] || undefined,
      });

      showToast({
        title: 'Grades & Certificate Updated',
        description: 'Student grade finalized. Qualifying learners receive an exam certificate automatically.',
        tone: 'success',
      });

      await handleInspectSubmissions(selectedExamForSubmissions);
    } catch (err: any) {
      showToast({
        title: 'Grading failed',
        description: err?.message || 'Could not finalize submission grade.',
        tone: 'error',
      });
    } finally {
      setGradingSubmissionId(null);
    }
  };

  const resetCourseBuilder = () => {
    setEditingCourseId(null);
    setEditingCourseStatus(undefined);
    setEditingApprovalRemarks(undefined);
    setTitle('');
    setSubtitle('');
    setDescription('');
    setCategory('Computer Science');
    setLevel('University Undergraduate');
    setLanguage('en');
    setVisibility('PUBLIC');
    setCurrency('USD');
    setPrice(0);
    setRequirements(['']);
    setTargetAudience(['']);
    setThumbnailUrl('');
    setModules([
      {
        title: '',
        description: '',
        learningObjectives: [''],
        estimatedMinutes: 30,
        lessons: [{ title: '', type: 'VIDEO', duration: 15, isFreePreview: true }],
      },
    ]);
    setPassingGrade(75);
    setCourseIssueCertificate(true);
    setRequireAllLessons(true);
    setRequireMandatoryQuizzes(true);
    setRequireAssignments(false);
    setRequireFinalExam(true);
    setMinimumPassingGradePct(75);
    setQuestions([]);
    setCurrentStep(1);
    setSuccessMsg('');
  };

  const handleStartEditCourse = (course: ICourse) => {
    setEditingCourseId(course.id);
    setEditingCourseStatus(course.approvalStatus || (course.isPublished ? 'PUBLISHED' : 'DRAFT'));
    setEditingApprovalRemarks(course.approvalRemarks);
    setTitle(course.title || '');
    setSubtitle(course.subtitle || '');
    setDescription(course.description || course.tagline || '');
    setCategory(course.category || 'Computer Science');
    setLevel(course.level || 'University Undergraduate');
    setLanguage(course.language || 'en');
    setVisibility(course.visibility === 'UNLISTED' ? 'UNLISTED' : 'PUBLIC');
    setCurrency(((course.currency || 'USD').toUpperCase() as any));
    setPrice(course.price || 0);
    setRequirements(
      Array.isArray(course.requirements) && course.requirements.length > 0
        ? course.requirements
        : ['']
    );
    setTargetAudience(
      Array.isArray(course.targetAudience) && course.targetAudience.length > 0
        ? course.targetAudience
        : ['']
    );
    setThumbnailUrl(course.thumbnailUrl || '');
    const criteria = course.completionCriteria;
    const loadedMinGrade =
      typeof criteria?.minimumPassingGradePct === 'number'
        ? Math.max(0, Math.min(100, criteria.minimumPassingGradePct))
        : 75;
    setPassingGrade(loadedMinGrade);
    setMinimumPassingGradePct(loadedMinGrade);
    setCourseIssueCertificate(criteria?.issueCertificate !== false);
    setRequireAllLessons(criteria?.requireAllLessons !== false);
    setRequireMandatoryQuizzes(criteria?.requireMandatoryQuizzes !== false);
    setRequireAssignments(Boolean(criteria?.requireAssignments));
    setRequireFinalExam(criteria?.requireFinalExam !== false);
    const loadedModules = (course.modules || []).map((m) => ({
      id: m.id,
      title: m.title || '',
      description: m.description || '',
      learningObjectives:
        Array.isArray(m.learningObjectives) && m.learningObjectives.length > 0
          ? m.learningObjectives
          : [''],
      estimatedMinutes: m.estimatedMinutes ?? 30,
      lessons:
        Array.isArray(m.lessons) && m.lessons.length > 0
          ? m.lessons.map((l: any) => ({
              id: l.id,
              title: l.title || '',
              type: (l.contentType as any) || 'VIDEO',
              duration: l.durationMinutes || 15,
              videoUrl: l.videoUrl || l.contentUrl || undefined,
              isFreePreview: Boolean(l.isFreePreview),
            }))
          : [{ title: '', type: 'VIDEO' as const, duration: 15, isFreePreview: true }],
    }));
    setModules(
      loadedModules.length > 0
        ? loadedModules
        : [
            {
              title: '',
              description: '',
              learningObjectives: [''],
              estimatedMinutes: 30,
              lessons: [{ title: '', type: 'VIDEO', duration: 15, isFreePreview: true }],
            },
          ]
    );
    setSuccessMsg('');
    setActiveTab('creator');
    setCurrentStep(1);
    showToast({
      title: 'Editing Course',
      description: `Loaded "${course.title}" into Studio. Update any field and save.`,
      tone: 'info',
    });
  };

  const handleLaunchStudioPreview = (course?: ICourse) => {
    const targetCourse = course || existingCourses.find((c) => c.id === editingCourseId);
    if (!targetCourse) {
      showToast({
        title: 'Save course draft first',
        description: 'Save your course as a draft first to preview the interactive Lesson Player.',
        tone: 'info',
      });
      return;
    }
    const firstLessonId = targetCourse.modules?.[0]?.lessons?.[0]?.id;
    if (firstLessonId && typeof openLesson === 'function') {
      openLesson(firstLessonId, targetCourse.id);
      return;
    }
    openCourse(targetCourse.id);
  };

  const handleSubmitExistingCourseForReview = async (course: ICourse) => {
    if (typeof api.submitCourseForReview !== 'function') return;
    setSubmittingReviewCourseId(course.id);
    try {
      const res = await api.submitCourseForReview(course.id);
      setExistingCourses((prev) =>
        prev.map((c) => (c.id === course.id ? (res.course || { ...c, approvalStatus: 'PENDING_REVIEW', isPublished: false }) : c))
      );
      showToast({
        title: 'Submitted for Marketplace Review',
        description: res.message || `"${course.title}" queued for administrator approval.`,
        tone: 'success',
      });
    } catch (err: any) {
      showToast({
        title: 'Submission failed',
        description: err?.message || 'Unable to submit course for moderation review.',
        tone: 'error',
      });
    } finally {
      setSubmittingReviewCourseId(null);
    }
  };

  const handlePublishApprovedCourse = async (course: ICourse) => {
    if (typeof api.publishCourse !== 'function') return;
    setSubmittingReviewCourseId(course.id);
    try {
      const res = await api.publishCourse(course.id);
      setExistingCourses((prev) =>
        prev.map((c) => (c.id === course.id ? (res.course || { ...c, approvalStatus: 'PUBLISHED', isPublished: true }) : c))
      );
      showToast({
        title: 'Course Published',
        description: res.message || `"${course.title}" is now live in the marketplace catalog.`,
        tone: 'success',
      });
    } catch (err: any) {
      showToast({
        title: 'Publish failed',
        description: err?.message || 'Only approved courses can be published.',
        tone: 'error',
      });
    } finally {
      setSubmittingReviewCourseId(null);
    }
  };

  const handleConfirmDeleteCourse = async () => {
    if (!courseToDelete || typeof api.deleteCourse !== 'function') return;
    setIsDeletingCourse(true);
    try {
      await api.deleteCourse(courseToDelete.id);
      setExistingCourses((prev) => prev.filter((c) => c.id !== courseToDelete.id));
      showToast({
        title: 'Course Deleted',
        description: `"${courseToDelete.title}" has been permanently removed.`,
        tone: 'success',
      });
      setCourseToDelete(null);
    } catch (err: any) {
      showToast({
        title: 'Delete failed',
        description: err?.message || 'Could not delete course.',
        tone: 'error',
      });
    } finally {
      setIsDeletingCourse(false);
    }
  };

  const handleSaveOrPublishCourse = async (
    submitForReview = false,
    options?: { stayOnStep4?: boolean }
  ) => {
    if (!title.trim()) {
      showToast({ title: 'Course title missing', description: 'Add a course title in Step 1 before saving.', tone: 'error' });
      setCurrentStep(1);
      return;
    }

    const validModules = modules
      .map((m, mIdx) => ({
        id: m.id || `mod-${mIdx + 1}`,
        title: m.title.trim() || `Module ${mIdx + 1}`,
        description: m.description?.trim() || undefined,
        learningObjectives: (m.learningObjectives || []).map((o) => o.trim()).filter(Boolean),
        estimatedMinutes: m.estimatedMinutes && m.estimatedMinutes > 0 ? m.estimatedMinutes : undefined,
        order: mIdx + 1,
        lessons: m.lessons
          .filter((l) => l.title.trim().length > 0)
          .map((l, lIdx) => ({
            id: l.id || `les-${mIdx + 1}-${lIdx + 1}`,
            title: l.title.trim(),
            order: lIdx + 1,
            contentType: l.type,
            durationMinutes: l.duration || 15,
            contentUrl: l.videoUrl || undefined,
            videoUrl: l.videoUrl || undefined,
            isFreePreview: typeof l.isFreePreview === 'boolean' ? l.isFreePreview : lIdx === 0,
          })),
      }))
      .filter((m) => m.lessons.length > 0);

    if (validModules.length === 0) {
      showToast({
        title: 'Curriculum empty',
        description: 'Please add at least one module and lesson with a title before saving.',
        tone: 'error',
      });
      setCurrentStep(2);
      return;
    }

    if (!Number.isFinite(minimumPassingGradePct) || minimumPassingGradePct < 0 || minimumPassingGradePct > 100) {
      showToast({
        title: 'Invalid passing grade',
        description: 'Minimum passing grade must be a number between 0 and 100%.',
        tone: 'error',
      });
      setCurrentStep(3);
      return;
    }

    if (isSubmitting) return;

    setIsSubmitting(true);
    const cleanedRequirements = requirements.map((r) => r.trim()).filter((r) => r.length >= 2);
    const cleanedAudience = targetAudience.map((t) => t.trim()).filter((t) => t.length >= 2);
    const resolvedPriceMinor = Math.max(0, Math.round(Number(price || 0) * 100));
    const derivedCategorySlug = category
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const coursePayload: Record<string, any> = {
      title: title.trim(),
      ...(subtitle.trim() ? { subtitle: subtitle.trim() } : {}),
      description: description.trim(),
      category,
      ...(derivedCategorySlug ? { categorySlug: derivedCategorySlug } : {}),
      level,
      language,
      visibility,
      price: Number(price) || 0,
      priceMinor: resolvedPriceMinor,
      currency,
      currencyMinorUnit: 2,
      ...(cleanedRequirements.length > 0 ? { requirements: cleanedRequirements } : {}),
      ...(cleanedAudience.length > 0 ? { targetAudience: cleanedAudience } : {}),
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      modules: validModules as any,
      completionCriteria: {
        minimumPassingGradePct: Math.round(minimumPassingGradePct),
        issueCertificate: courseIssueCertificate,
        requireAllLessons,
        requireMandatoryQuizzes,
        requireAssignments,
        requireFinalExam,
      },
    };

    try {
      if (editingCourseId && typeof api.updateCourse === 'function') {
        const updatedRes = await api.updateCourse(editingCourseId, coursePayload as any);
        let finalCourse = updatedRes.course;
        if (submitForReview && typeof api.submitCourseForReview === 'function') {
          const reviewRes = await api.submitCourseForReview(editingCourseId);
          finalCourse = reviewRes.course || finalCourse;
        }
        await loadStudioCourses();
        if (options?.stayOnStep4) {
          setStudioCourseId(editingCourseId);
          showToast({
            title: 'Draft Updated',
            description: 'You can now configure Live Classrooms and Announcements for this course.',
            tone: 'success',
          });
          return;
        }
        setSuccessMsg(
          `Course "${finalCourse?.title || title}" ${
            submitForReview ? 'saved and submitted for Marketplace review' : 'updated cleanly'
          }!`
        );
        showToast({
          title: submitForReview ? 'Submitted for Review' : 'Course Updated',
          description: submitForReview
            ? 'Your course updates are saved and queued for marketplace administrator review.'
            : 'Your course changes have been saved.',
          tone: 'success',
        });
        resetCourseBuilder();
        setActiveTab('my-courses');
        return;
      }

      const res = await api.createCourse(coursePayload as any);
      const createdId = res.course.id;

      const validQuestions = questions.filter((q) => q.prompt.trim().length > 0);
      if (validQuestions.length > 0) {
        await api.createAssessment({
          courseId: createdId,
          title: examTitle.trim() || `${title} - Official Certification Examination`,
          type: examType,
          instructions: examInstructions,
          durationMinutes: examDuration,
          passingScorePct: passingGrade,
          issueCertificate,
          certificateTitle: issueCertificate ? certificateTitle.trim() || undefined : undefined,
          questions: validQuestions,
        }).catch((err) => {
          console.warn('[Assessment Link Warning]', err.message);
        });
      }

      if (submitForReview && typeof api.submitCourseForReview === 'function') {
        await api.submitCourseForReview(createdId);
      }

      await loadStudioCourses();
      if (options?.stayOnStep4) {
        setEditingCourseId(createdId);
        setEditingCourseStatus('DRAFT');
        setStudioCourseId(createdId);
        showToast({
          title: 'Course Draft Saved',
          description: 'Schedule your Live Classroom sessions and Course Announcements below.',
          tone: 'success',
        });
        return;
      }

      setSuccessMsg(
        submitForReview
          ? `Course "${title}" saved and submitted for marketplace review!`
          : `Course "${title}" saved as Draft.`
      );
      showToast({
        title: submitForReview ? 'Submitted for Review' : 'Course Saved as Draft',
        description: submitForReview
          ? 'Your curriculum has been queued for platform review (PENDING REVIEW).'
          : 'Saved to My Authored Courses so you can continue editing, preview, or delete anytime.',
        tone: 'success',
      });
      resetCourseBuilder();
      setActiveTab('my-courses');
    } catch (err: any) {
      showToast({ title: 'Save failed', description: err.message || 'Failed to save course', tone: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitForReview = () => handleSaveOrPublishCourse(true);

  const steps = [
    { number: 1, label: 'Course Metadata' },
    { number: 2, label: 'Curriculum & Modules' },
    { number: 3, label: 'Grading & Integrity' },
    { number: 4, label: 'Live & Announcements' },
    { number: 5, label: 'Review & Publish' },
  ];

  const inputCls =
    'w-full h-10 px-3 rounded-xl border border-input bg-card text-sm text-foreground outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground';

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background text-foreground transition-colors duration-200">
      <Sidebar />
      <ToastViewport toast={toast} onDismiss={dismissToast} />

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px]">
        <Breadcrumbs
          items={[
            { label: 'Platform', onClick: () => setCurrentPage('landing') },
            { label: 'Instructor Studio' },
          ]}
        />
        {/* Header Section */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          className="mb-7 p-6 sm:p-7 rounded-2xl border border-border border-l-4 border-l-blue-600 ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] bg-card shadow-xs flex flex-wrap items-start justify-between gap-4"
        >
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 border border-blue-200/80 dark:border-blue-500/30 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                Curriculum Authoring Studio
              </span>
            </div>
            <TextReveal
              as="h1"
              inView={false}
              delay={0.08}
              duration={1.15}
              className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight m-0"
            >
              Course Creator
            </TextReveal>
            <TextReveal
              as="p"
              inView={false}
              delay={0.22}
              duration={1.05}
              className="text-muted-foreground text-sm mt-1.5 mb-0"
            >
              Design quality-reviewed courses, upload media lessons, and configure proctored examinations.
            </TextReveal>
          </div>
          <Button
            variant="secondary"
            size="md"
            onClick={() => setSettingsOpen(true)}
            icon={<Settings size={15} />}
          >
            Account Settings
          </Button>
        </motion.div>

        <OnboardingGuide
          authoredCourseCount={existingCourses.length}
          onOpenProfileSettings={() => setSettingsOpen(true)}
          onJumpToCreateCourse={() => setActiveTab('creator')}
        />

        {/* Metric Summary Strip */}
        <StaggerReveal className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6" staggerDelay={0.14}>
          <StaggerItem index={0}>
            <StatCard
              label="Total Courses"
              value={existingCourses.length}
              subtext="Authored in platform catalog"
              icon={<BookOpen size={20} />}
              color="indigo"
            />
          </StaggerItem>
          <StaggerItem index={1}>
            <StatCard
              label="Total Curriculum Modules"
              value={existingCourses.reduce((sum, c) => sum + (c.modules?.length || 0), 0)}
              subtext="Structured learning units"
              icon={<Layers size={20} />}
              color="primary"
            />
          </StaggerItem>
          <StaggerItem index={2}>
            <StatCard
              label="Instructor Status"
              value="Verified Instructor"
              subtext="Approved for course publishing"
              icon={<ShieldCheck size={20} />}
              color="teal"
            />
          </StaggerItem>
        </StaggerReveal>

        {/* Workspace Mode Switcher */}
        <div className="mb-6 flex items-center border-b border-border overflow-x-auto max-w-full">
          {[
            { id: 'creator' as const, label: 'Course Creator Studio', icon: <Plus size={16} /> },
            { id: 'my-courses' as const, label: 'My Authored Courses', icon: <Layers size={16} />, count: existingCourses.length },
            { id: 'exams' as const, label: 'Exams, Quizzes & Certificates', icon: <ClipboardCheck size={16} /> },
            { id: 'live' as const, label: 'Live & Announcements', icon: <Megaphone size={16} /> },
            { id: 'analytics' as const, label: 'Learners & Analytics', icon: <BarChart3 size={16} /> },
            { id: 'earnings' as const, label: 'Earnings & Payouts', icon: <DollarSign size={16} /> },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold border-b-2 -mb-px transition-colors duration-200 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-[#2563EB] dark:border-sky-400 text-[#2563EB] dark:text-sky-300'
                    : 'border-transparent text-muted-foreground hover:text-[#2563EB] dark:hover:text-sky-300 hover:border-[#06B6D4]/60'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <>
                    {' '}
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${
                        isActive
                          ? 'bg-blue-100 dark:bg-sky-500/20 text-[#2563EB] dark:text-sky-300'
                          : 'bg-surface-subtle text-muted-foreground'
                      }`}
                    >
                      ({tab.count})
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>

        {activeTab === 'my-courses' ? (
          <div className="flex flex-col gap-5">
            <div className="flex justify-between items-center flex-wrap gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-foreground m-0">
                  Curriculum Portfolio
                </h2>
                <p className="text-muted-foreground text-sm mt-1 mb-0">
                  Manage and preview courses authored by faculty instructors.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  resetCourseBuilder();
                  setActiveTab('creator');
                }}
                icon={<Plus size={15} />}
              >
                Create New Course
              </Button>
            </div>

            {existingCourses.length === 0 ? (
              <div className="bg-card rounded-2xl border border-border py-12 px-6 text-center shadow-xs">
                <BookOpen size={40} className="text-muted-foreground mx-auto mb-3" />
                <h3 className="text-lg font-bold text-foreground mb-1.5">
                  No Courses Authored Yet
                </h3>
                <p className="text-muted-foreground text-sm max-w-md mx-auto mb-5">
                  You have not created any courses yet. Launch the Course Creator Studio to publish your first marketplace course.
                </p>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setActiveTab('creator');
                    setCurrentStep(1);
                  }}
                  icon={<Plus size={16} />}
                >
                  Create First Course
                </Button>
              </div>
            ) : (
              <StaggerReveal key={`studio-courses-${existingCourses.length}`} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5" staggerDelay={0.14}>
                {existingCourses.map((course, idx) => (
                  <StaggerItem key={course.id} index={idx} className="h-full">
                  <div
                    className="h-full bg-card rounded-2xl border border-border hover:border-[#2563EB]/70 dark:hover:border-sky-400/70 shadow-xs card-hover-lift p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-2.5 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant="primary" size="sm" className="uppercase">
                            {course.category || 'General'}
                          </Badge>
                          <Badge variant={course.isPublished ? 'verified' : 'pending'} size="sm">
                            {course.isPublished ? 'Published' : 'Draft'}
                          </Badge>
                          {course.approvalStatus && (
                            <Badge
                              variant={
                                course.approvalStatus === 'PUBLISHED' || course.approvalStatus === 'APPROVED'
                                  ? 'verified'
                                  : course.approvalStatus === 'REJECTED' || course.approvalStatus === 'SUSPENDED'
                                    ? 'danger'
                                    : course.approvalStatus === 'PENDING_REVIEW'
                                      ? 'primary'
                                      : 'neutral'
                              }
                              size="sm"
                            >
                              {course.approvalStatus.replace(/_/g, ' ')}
                            </Badge>
                          )}
                        </div>
                        <span
                          className={cn(
                            'text-xs font-bold',
                            (course.priceMinor ?? course.price ?? 0) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'
                          )}
                        >
                          {formatCoursePrice(course)}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-foreground mb-2 leading-snug">
                        {course.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mb-3 line-clamp-2">
                        {course.subtitle || course.description || 'No description provided.'}
                      </p>
                      {course.approvalStatus === 'REJECTED' && course.approvalRemarks && (
                        <div className="mb-3 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 px-2.5 py-1.5 text-xs text-red-800 dark:text-red-300">
                          <strong>Moderation feedback:</strong> {course.approvalRemarks}
                        </div>
                      )}
                      <div className="flex gap-3.5 text-xs text-muted-foreground mb-4">
                        <span className="flex items-center gap-1">
                          <Layers size={14} />
                          {course.modules?.length || 0} Modules
                        </span>
                        <span className="flex items-center gap-1">
                          <Award size={14} />
                          {course.level || 'Undergraduate'}
                        </span>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-3.5 border-t border-border flex-wrap">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleStartEditCourse(course)}
                        icon={<Edit3 size={14} />}
                        className="text-xs"
                      >
                        Edit Course
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleLaunchStudioPreview(course)}
                        icon={<PlayCircle size={14} />}
                        className="text-xs"
                      >
                        Studio Preview
                      </Button>
                      {(course.approvalStatus === 'DRAFT' || course.approvalStatus === 'REJECTED' || course.approvalStatus === 'UNPUBLISHED' || !course.approvalStatus) && !course.isPublished && (
                        <Button
                          variant="primary"
                          size="sm"
                          isLoading={submittingReviewCourseId === course.id}
                          onClick={() => void handleSubmitExistingCourseForReview(course)}
                          icon={<Send size={14} />}
                          className="text-xs"
                        >
                          Submit for Review
                        </Button>
                      )}
                      {(course.approvalStatus === 'APPROVED' || course.approvalStatus === 'UNPUBLISHED') && !course.isPublished && (
                        <Button
                          variant="primary"
                          size="sm"
                          isLoading={submittingReviewCourseId === course.id}
                          onClick={() => void handlePublishApprovedCourse(course)}
                          icon={<CheckCircle2 size={14} />}
                          className="text-xs"
                        >
                          Publish Course
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setStudioCourseId(course.id);
                          setActiveTab('live');
                        }}
                        icon={<Megaphone size={14} />}
                        className="text-xs"
                      >
                        Live &amp; News
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setStudioCourseId(course.id);
                          setSelectedExamForSubmissions(null);
                          setActiveTab('exams');
                        }}
                        icon={<ClipboardCheck size={14} />}
                        className="flex-1 text-xs"
                      >
                        Exams &amp; Grading
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setCourseToDelete(course)}
                        icon={<Trash2 size={14} />}
                        className="text-xs"
                        aria-label={`Delete ${course.title}`}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                  </StaggerItem>
                ))}
              </StaggerReveal>
            )}
          </div>
        ) : activeTab === 'exams' ? (
          <div className="flex flex-col gap-6 max-w-5xl">
            {/* Course Selector & Existing Exams */}
            <div className="bg-card border border-border rounded-2xl p-6 shadow-xs">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5">
                <div>
                  <Badge variant="primary" size="sm" className="mb-1.5">
                    Assessment &amp; Certificate Authoring
                  </Badge>
                  <h2 className="text-xl font-extrabold text-foreground m-0">
                    Manage Exams, Quizzes &amp; Exam Certificates
                  </h2>
                  <p className="text-muted-foreground text-sm mt-1 mb-0">
                    Prepare new quizzes or proctored exams, import Excel/CSV question banks as drafts, associate chapters, and grade essay submissions.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
                  <div className="w-full sm:w-56">
                    <label className="block text-xs font-bold text-foreground mb-1.5">
                      Target Course
                    </label>
                    <select
                      value={studioCourseId}
                      onChange={(e) => {
                        setStudioCourseId(e.target.value);
                        setStandaloneModuleId('');
                        setSelectedExamForSubmissions(null);
                      }}
                      className={inputCls}
                    >
                      {existingCourses.length === 0 ? (
                        <option value="">No courses available yet</option>
                      ) : (
                        existingCourses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="w-full sm:w-52">
                    <label className="block text-xs font-bold text-foreground mb-1.5">
                      Chapter / Module (Optional)
                    </label>
                    <select
                      aria-label="Target Chapter or Module"
                      value={standaloneModuleId}
                      onChange={(e) => setStandaloneModuleId(e.target.value)}
                      className={inputCls}
                    >
                      <option value="">Entire Course (General)</option>
                      {(existingCourses.find((c) => c.id === studioCourseId)?.modules || []).map((mod, idx) => (
                        <option key={mod.id || idx} value={mod.id}>
                          Ch {idx + 1}: {mod.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    onClick={() => setShowDashboardImportModal(true)}
                    icon={<UploadCloud size={15} />}
                    className="whitespace-nowrap"
                  >
                    Import Exam
                  </Button>
                </div>
              </div>

              {/* Existing Assessments List */}
              <div className="border-t border-border pt-4">
                <div className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground mb-3">
                  Exams &amp; Drafts for Selected Course ({courseAssessments.length})
                </div>

                {loadingAssessments ? (
                  <p className="text-xs text-muted-foreground py-3">Loading course assessments...</p>
                ) : courseAssessments.length === 0 ? (
                  <div className="bg-surface-subtle border border-dashed border-border rounded-xl p-4 text-xs text-muted-foreground">
                    No exams or quizzes created for this course yet. Click <strong>Import Exam</strong> above or use the builder below.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {courseAssessments.map((exam) => {
                      const totalExamMarks =
                        exam.totalMarks ??
                        (exam.questions || []).reduce((sum, q) => sum + (Number(q.points) || 0), 0);
                      const statusBadgeVariant =
                        exam.status === 'PUBLISHED' || exam.status === 'APPROVED'
                          ? 'verified'
                          : exam.status === 'REJECTED'
                            ? 'danger'
                            : exam.status === 'PENDING_REVIEW'
                              ? 'primary'
                              : exam.status === 'ARCHIVED'
                                ? 'neutral'
                                : 'pending';
                      const statusLabel =
                        exam.status === 'PENDING_REVIEW'
                          ? 'Pending Review'
                          : exam.status === 'DRAFT'
                            ? 'Draft'
                            : exam.status === 'REJECTED'
                              ? 'Rejected'
                              : exam.status === 'APPROVED'
                                ? 'Approved'
                                : exam.status === 'ARCHIVED'
                                  ? 'Archived'
                                  : 'Published';
                      const canEdit = !exam.status || exam.status === 'DRAFT' || exam.status === 'REJECTED';

                      return (
                        <div
                          key={exam.id}
                          className={cn(
                            'rounded-xl border p-4 flex flex-col justify-between gap-3 transition-all',
                            selectedExamForSubmissions?.id === exam.id
                              ? 'border-blue-500 bg-blue-50/30 dark:bg-blue-500/15 ring-2 ring-blue-500/15'
                              : 'border-border bg-surface-subtle/70'
                          )}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <Badge variant="primary" size="sm">
                                  {exam.type.replace('_', ' ')}
                                </Badge>
                                <Badge variant={statusBadgeVariant} size="sm">
                                  {statusLabel}
                                </Badge>
                                {exam.type === 'QUIZ' && exam.quizMode && (
                                  <Badge variant="neutral" size="sm">
                                    {exam.quizMode}
                                  </Badge>
                                )}
                              </div>
                              {exam.issueCertificate !== false ? (
                                <Badge variant="verified" size="sm">
                                  <Award size={11} className="mr-1" /> Certificate ({exam.passingScorePct}%+)
                                </Badge>
                              ) : (
                                <Badge variant="neutral" size="sm">
                                  Total Marks: {totalExamMarks}
                                </Badge>
                              )}
                            </div>
                            <div className="font-extrabold text-sm text-foreground">{exam.title}</div>
                            {exam.chapterTitle && (
                              <div className="text-xs text-indigo-700 dark:text-indigo-300 font-semibold mt-0.5">
                                Chapter: {exam.chapterTitle}
                              </div>
                            )}
                            {exam.certificateTitle && exam.issueCertificate !== false && (
                              <div className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold mt-0.5">
                                Certificate: {exam.certificateTitle}
                              </div>
                            )}
                            {exam.status === 'REJECTED' && exam.rejectionReason && (
                              <div className="mt-2 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 px-2.5 py-1.5 text-xs text-red-800 dark:text-red-300">
                                <strong>Revision requested:</strong> {exam.rejectionReason}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground mt-1.5">
                              <span>{exam.questions?.length || 0} Questions</span>
                              <span>•</span>
                              <span className="font-bold text-foreground">Total Marks: {totalExamMarks}</span>
                              <span>•</span>
                              <span>{exam.durationMinutes} min</span>
                              <span>•</span>
                              <span>Pass: {exam.passingScorePct}%</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setPreviewReviewExam(exam)}
                              icon={<Eye size={14} />}
                              className="text-xs"
                            >
                              Preview
                            </Button>

                            {canEdit && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleLoadDraftIntoBuilder(exam)}
                                  icon={<Edit3 size={14} />}
                                  className="text-xs"
                                >
                                  Edit Draft
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="primary"
                                  onClick={() => handleSubmitExamForReview(exam.id)}
                                  icon={<Send size={14} />}
                                  className="text-xs"
                                >
                                  Submit for Review
                                </Button>
                              </>
                            )}

                            {exam.status === 'APPROVED' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                onClick={() => handlePublishDraftAssessment(exam.id)}
                                icon={<CheckCircle size={14} />}
                                className="text-xs"
                              >
                                Publish Exam
                              </Button>
                            )}

                            {(exam.status === 'PUBLISHED' || exam.status === 'ARCHIVED') && (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => handleInspectSubmissions(exam)}
                                icon={<CheckCircle size={14} />}
                                className="flex-1 text-xs"
                              >
                                Submissions &amp; Essay Grading
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Submission Inspection & Essay Grading Drawer */}
            {selectedExamForSubmissions && (
              <div className="bg-card border border-blue-200 dark:border-blue-500/40 rounded-2xl p-6 shadow-sm">
                <div className="flex items-center justify-between flex-wrap gap-3 mb-4 pb-3 border-b border-border">
                  <div>
                    <h3 className="text-lg font-extrabold text-foreground m-0">
                      Submissions for: {selectedExamForSubmissions.title}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5 mb-0">
                      Award manual essay scores and finalize submissions to trigger automatic exam certificates.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedExamForSubmissions(null)}
                  >
                    Close Panel
                  </Button>
                </div>

                {loadingSubmissions ? (
                  <p className="text-sm text-muted-foreground py-4">Loading learner submissions...</p>
                ) : submissions.length === 0 ? (
                  <div className="bg-surface-subtle rounded-xl p-6 text-center text-sm text-muted-foreground border border-dashed border-border">
                    No learners have submitted this exam or quiz yet.
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {submissions.map((sub: any) => {
                      const pct = sub.scorePct ?? sub.totalScore ?? 0;
                      return (
                        <div
                          key={sub.id}
                          className="border border-border rounded-xl p-4 bg-surface-subtle/70 flex flex-col gap-3"
                        >
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-foreground">
                                Learner ID: {sub.learnerId}
                              </span>
                              <Badge variant={sub.passed ? 'verified' : 'pending'} size="sm">
                                {sub.status} ({pct}%)
                              </Badge>
                              {sub.proctoringFlags?.length > 0 && (
                                <Badge variant="danger" size="sm">
                                  {sub.proctoringFlags.length} Proctoring Alert(s)
                                </Badge>
                              )}
                            </div>
                          </div>

                          {/* Question Breakdown & Essay Scoring */}
                          <div className="flex flex-col gap-2.5">
                            {(selectedExamForSubmissions.questions || []).map((q, qIdx) => {
                              const ans = (sub.answers || []).find((a: any) => a.questionId === q.id);
                              const chosenIdx = ans?.selectedOption ?? ans?.selectedOptionIndex;
                              const written = ans?.textAnswer ?? ans?.essayAnswer;
                              const currentAward = gradeScores[sub.id]?.[q.id] ?? ans?.scoreAwarded ?? 0;
                              return (
                                <div
                                  key={q.id}
                                  className="bg-card border border-border rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-bold text-foreground mb-0.5">
                                      Q{qIdx + 1} ({q.type}): {q.prompt}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      <span className="font-semibold">Response: </span>
                                      {q.type === 'ESSAY' ? (
                                        <span className="text-foreground">{written || 'No written answer submitted'}</span>
                                      ) : chosenIdx !== undefined ? (
                                        <span className="text-foreground">
                                          {String.fromCharCode(65 + chosenIdx)}. {q.options?.[chosenIdx] || ''}
                                        </span>
                                      ) : (
                                        <span className="italic text-muted-foreground">Skipped</span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <label className="text-[11px] font-bold text-muted-foreground">
                                      Points (max {q.points}):
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      max={q.points}
                                      value={currentAward}
                                      onChange={(e) => {
                                        const val = Math.max(0, Math.min(q.points, Number(e.target.value) || 0));
                                        setGradeScores((prev) => ({
                                          ...prev,
                                          [sub.id]: {
                                            ...(prev[sub.id] || {}),
                                            [q.id]: val,
                                          },
                                        }));
                                      }}
                                      className="w-16 h-8 px-2 rounded-lg border border-input text-xs font-bold text-center bg-surface text-foreground"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
                            <div className="flex-1 flex items-center gap-2">
                              <MessageSquare size={15} className="text-muted-foreground shrink-0" />
                              <input
                                type="text"
                                value={gradeFeedback[sub.id] || ''}
                                onChange={(e) =>
                                  setGradeFeedback((prev) => ({ ...prev, [sub.id]: e.target.value }))
                                }
                                placeholder="Overall instructor feedback (optional)..."
                                className="flex-1 h-9 px-3 rounded-xl border border-input bg-surface text-xs text-foreground placeholder:text-muted-foreground"
                              />
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              isLoading={gradingSubmissionId === sub.id}
                              onClick={() => handleFinalizeSubmissionGrade(sub)}
                              icon={<Award size={14} />}
                            >
                              Finalize Grade &amp; Issue Certificate
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Prepare / Import Standalone Exam or Quiz */}
            <div className="bg-card border border-border rounded-2xl p-6 sm:p-7 shadow-xs">
              <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
                <div>
                  <h3 className="text-lg font-extrabold text-foreground m-0">
                    Prepare New Exam, Quiz or Certificate Assessment
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 mb-0">
                    Author from scratch or import an exam from JSON, CSV, plain text, public URL, or another course.
                  </p>
                </div>
                <Badge variant="primary" size="sm">
                  {standaloneQuestions.length} Questions
                </Badge>
              </div>

              <ExamQuestionBuilder
                courseTitle={existingCourses.find((c) => c.id === studioCourseId)?.title}
                targetCourseId={studioCourseId}
                targetModuleId={standaloneModuleId}
                onDraftSaved={() => {
                  showToast({
                    title: 'Imported Exam Saved as Draft',
                    description: 'Draft stored cleanly and associated with your course.',
                    tone: 'success',
                  });
                  void loadAssessmentsForCourse(studioCourseId);
                }}
                examTitle={standaloneTitle}
                setExamTitle={setStandaloneTitle}
                examType={standaloneType}
                setExamType={setStandaloneType}
                examInstructions={standaloneInstructions}
                setExamInstructions={setStandaloneInstructions}
                examDuration={standaloneDuration}
                setExamDuration={setStandaloneDuration}
                passingGrade={standalonePassing}
                setPassingGrade={setStandalonePassing}
                issueCertificate={standaloneIssueCert}
                setIssueCertificate={setStandaloneIssueCert}
                certificateTitle={standaloneCertTitle}
                setCertificateTitle={setStandaloneCertTitle}
                antiCheatingEnabled={standaloneAntiCheat}
                setAntiCheatingEnabled={setStandaloneAntiCheat}
                quizMode={standaloneQuizMode}
                setQuizMode={setStandaloneQuizMode}
                maxAttempts={standaloneMaxAttempts}
                setMaxAttempts={setStandaloneMaxAttempts}
                releaseResultsImmediately={standaloneReleaseImmediately}
                setReleaseResultsImmediately={setStandaloneReleaseImmediately}
                questions={standaloneQuestions}
                setQuestions={setStandaloneQuestions}
                existingCourses={existingCourses}
                onNotify={(t, d, tone) => showToast({ title: t, description: d, tone })}
              />

              <div className="flex flex-wrap justify-end gap-2.5 pt-5 mt-5 border-t border-border">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  isLoading={isSavingStandaloneExam}
                  onClick={() => handleSaveStandaloneExam('DRAFT')}
                  icon={<Save size={16} />}
                >
                  Save Exam as Draft
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  isLoading={isSavingStandaloneExam}
                  onClick={() => handleSaveStandaloneExam('PUBLISHED')}
                  icon={<Award size={16} />}
                >
                  Publish Exam / Quiz to Course
                </Button>
              </div>
            </div>

            <ExamReviewPreviewModal
              isOpen={!!previewReviewExam}
              assessment={previewReviewExam}
              onClose={() => setPreviewReviewExam(null)}
              canSubmitForReview={
                previewReviewExam?.status === 'DRAFT' || previewReviewExam?.status === 'REJECTED'
              }
              canPublishApproved={previewReviewExam?.status === 'APPROVED'}
              onSubmitForReview={(examId) => handleSubmitExamForReview(examId)}
              onPublishApproved={(examId) => handlePublishDraftAssessment(examId)}
            />

            <ExamImportModal
              isOpen={showDashboardImportModal}
              onClose={() => setShowDashboardImportModal(false)}
              existingCourses={existingCourses}
              targetCourseId={studioCourseId}
              targetModuleId={standaloneModuleId}
              onDraftSaved={() => {
                showToast({
                  title: 'Imported Exam Saved as Draft',
                  description: 'You can edit or publish this draft from your course dashboard.',
                  tone: 'success',
                });
                void loadAssessmentsForCourse(studioCourseId);
              }}
              onImport={(data, mode) => {
                if (data.title && !standaloneTitle.trim()) setStandaloneTitle(data.title);
                setStandaloneQuestions((prev) =>
                  mode === 'replace' ? data.questions : [...prev, ...data.questions]
                );
                showToast({
                  title: 'Questions Loaded into Builder',
                  description: `Loaded ${data.questions.length} imported questions for final review or draft saving.`,
                  tone: 'success',
                });
              }}
            />
          </div>
        ) : activeTab === 'live' ? (
          <div className="max-w-5xl">
            <LiveAndAnnouncementsPanel
              courses={existingCourses}
              selectedCourseId={studioCourseId || existingCourses[0]?.id}
              onSelectCourse={setStudioCourseId}
              onNotify={(opts) => showToast(opts)}
            />
          </div>
        ) : activeTab === 'analytics' ? (
          <div className="max-w-6xl">
            <InstructorAnalyticsPanel
              courses={existingCourses}
              onNotify={(opts) => showToast(opts)}
            />
          </div>
        ) : activeTab === 'earnings' ? (
          <div className="max-w-6xl">
            <EarningsPayoutPanel />
          </div>
        ) : (
          <>
            {/* 5-Stage Stepper Header */}
            <div className="bg-card px-5 py-4 rounded-2xl border border-border flex justify-between items-center mb-7 shadow-soft overflow-x-auto gap-4">
              {steps.map((s, idx) => {
                const isCompleted = currentStep > s.number;
                const isCurrent = currentStep === s.number;
                return (
                  <React.Fragment key={s.number}>
                    <div
                      onClick={() => setCurrentStep(s.number as any)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setCurrentStep(s.number as any);
                        }
                      }}
                      className={cn(
                        'flex items-center gap-2.5 cursor-pointer select-none transition-opacity',
                        isCurrent || isCompleted ? 'opacity-100' : 'opacity-60 hover:opacity-85'
                      )}
                    >
                      <div
                        className={cn(
                          'w-8 h-8 rounded-xl border flex items-center justify-center font-bold text-xs shrink-0 transition-all',
                          isCompleted
                            ? 'bg-emerald-500 border-emerald-500 text-white shadow-xs'
                            : isCurrent
                              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 border-transparent text-white shadow-sm'
                              : 'bg-muted border-border text-muted-foreground'
                        )}
                      >
                        {isCompleted ? <Check size={14} /> : s.number}
                      </div>
                      <span
                        className={cn(
                          'text-xs sm:text-sm whitespace-nowrap',
                          isCurrent ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'
                        )}
                      >
                        {s.label}
                      </span>
                    </div>
                    {idx < steps.length - 1 && (
                      <div
                        className={cn(
                          'flex-1 h-px min-w-[24px]',
                          currentStep > s.number ? 'bg-emerald-500' : 'bg-border'
                        )}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Success Alert Banner */}
            {successMsg && (
              <div className="bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 px-5 py-4 rounded-xl mb-6 font-semibold flex items-center gap-3 text-sm">
                <CheckCircle2 size={20} className="text-emerald-800 dark:text-emerald-300 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Step 1: Basic Info Form */}
            {currentStep === 1 && (
              <div className="bg-card border border-border rounded-3xl p-6 sm:p-8 shadow-elevated max-w-3xl">
                <h2 className="text-xl font-extrabold text-foreground mb-1.5 mt-0">
                  1. Course Information & Scope
                </h2>
                <p className="text-sm text-muted-foreground mb-6 mt-0">
                  Provide clear course identifiers, skill levels, and enrollment pricing.
                </p>

                <div className="flex flex-col gap-5">
                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-foreground mb-1.5">
                      Course Title *
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Advanced Operating Systems and Kernel Internals"
                      className={cn(inputCls, 'h-11 text-sm sm:text-base')}
                    />
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-foreground mb-1.5">
                      Marketplace Subtitle
                    </label>
                    <input
                      type="text"
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder="e.g. Master kernel scheduling, virtual memory, and production systems debugging"
                      className={cn(inputCls, 'h-10')}
                    />
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-foreground mb-1.5">
                      Course Syllabus &amp; Learning Objectives *
                    </label>
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Outline syllabus prerequisites, core topics covered, and target learning outcomes..."
                      className="w-full px-3 py-2.5 rounded-xl border border-input bg-surface text-sm text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 resize-y min-h-[100px] placeholder:text-muted-foreground"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-foreground mb-1.5">
                        Marketplace Category
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className={cn(inputCls, 'h-11')}
                      >
                        {Array.from(new Set([
                          'Computer Science',
                          'Data Science',
                          'Software Engineering',
                          'Business & Management',
                          'Mathematics & Natural Sciences',
                          'Information Technology',
                          'Languages',
                          'TVET & Vocational Trades',
                          'Engineering',
                          'Health & Medical Sciences',
                          'Secondary High School (Grades 9-12)',
                          ...marketplaceCategories.map((cat) => cat.name),
                        ])).map((catName) => (
                          <option key={catName} value={catName}>
                            {catName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-foreground mb-1.5">
                        Education Level / Tier
                      </label>
                      <select
                        value={level}
                        onChange={(e) => setLevel(e.target.value as any)}
                        className={cn(inputCls, 'h-11')}
                      >
                        <option value="High School / Secondary">High School / Secondary (Grades 9-12)</option>
                        <option value="College / TVET">College / TVET Certificate</option>
                        <option value="University Undergraduate">University Undergraduate Degree</option>
                        <option value="Postgraduate / Advanced">Postgraduate / Advanced</option>
                        <option value="Professional Certification">Professional Certification</option>
                        <option value="All Levels">All Levels / Foundational</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-foreground mb-1.5">
                        Instruction Language &amp; Visibility
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          aria-label="Course Language"
                          value={language}
                          onChange={(e) => setLanguage(e.target.value)}
                          className={cn(inputCls, 'h-11')}
                        >
                          <option value="en">English</option>
                          <option value="am">Amharic</option>
                          <option value="om">Afaan Oromo</option>
                          <option value="fr">French</option>
                          <option value="ar">Arabic</option>
                        </select>
                        <select
                          aria-label="Course Visibility"
                          value={visibility}
                          onChange={(e) => setVisibility(e.target.value as 'PUBLIC' | 'UNLISTED')}
                          className={cn(inputCls, 'h-11')}
                        >
                          <option value="PUBLIC">Public</option>
                          <option value="UNLISTED">Unlisted</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-foreground mb-1.5">
                        Currency
                      </label>
                      <select
                        aria-label="Course Currency"
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value as any)}
                        className={cn(inputCls, 'h-11')}
                      >
                        <option value="USD">USD ($) — US Dollar</option>
                        <option value="ETB">ETB — Ethiopian Birr</option>
                        <option value="EUR">EUR (€) — Euro</option>
                        <option value="GBP">GBP (£) — British Pound</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-foreground mb-1.5">
                        Tuition Price ({currency})
                      </label>
                      <div className="relative">
                        <DollarSign size={15} className="text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={price}
                          onChange={(e) => setPrice(Math.max(0, parseFloat(e.target.value) || 0))}
                          placeholder="0 for Free"
                          className={cn(inputCls, 'h-11 pl-8')}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs sm:text-sm font-bold text-foreground">
                          Prerequisites / Requirements
                        </label>
                        <button
                          type="button"
                          onClick={() => setRequirements((prev) => [...prev, ''])}
                          className="text-xs font-bold text-blue-700 dark:text-sky-300 bg-transparent border-0 cursor-pointer"
                        >
                          + Add
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {requirements.map((reqText, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={reqText}
                              placeholder="e.g. Basic C or Python programming"
                              onChange={(e) => {
                                const next = [...requirements];
                                next[idx] = e.target.value;
                                setRequirements(next);
                              }}
                              className="flex-1 h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground outline-none focus:border-blue-600"
                            />
                            {requirements.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setRequirements(requirements.filter((_, i) => i !== idx))}
                                className="p-1 text-red-500 bg-transparent border-0 cursor-pointer"
                                title="Remove requirement"
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs sm:text-sm font-bold text-foreground">
                          Target Audience
                        </label>
                        <button
                          type="button"
                          onClick={() => setTargetAudience((prev) => [...prev, ''])}
                          className="text-xs font-bold text-blue-700 dark:text-sky-300 bg-transparent border-0 cursor-pointer"
                        >
                          + Add
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {targetAudience.map((audText, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={audText}
                              placeholder="e.g. Systems engineers & CS graduates"
                              onChange={(e) => {
                                const next = [...targetAudience];
                                next[idx] = e.target.value;
                                setTargetAudience(next);
                              }}
                              className="flex-1 h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground outline-none focus:border-blue-600"
                            />
                            {targetAudience.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setTargetAudience(targetAudience.filter((_, i) => i !== idx))}
                                className="p-1 text-red-500 bg-transparent border-0 cursor-pointer"
                                title="Remove target audience item"
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-foreground mb-1.5">
                      Course Cover Image
                    </label>
                    <div className="flex flex-wrap items-center gap-3.5">
                      <label
                        className={cn(
                          'inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-semibold transition-colors',
                          uploadingThumbnail ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                          thumbnailUrl
                            ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                            : 'border-border bg-surface-subtle hover:bg-muted text-foreground'
                        )}
                      >
                        <UploadCloud size={16} />
                        <span>{uploadingThumbnail ? 'Uploading image...' : thumbnailUrl ? 'Cover Image Ready ✓' : 'Upload Cover Image'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif,image/avif,.jpg,.jpeg,.jfif,.png,.webp,.gif,.avif"
                          className="hidden"
                          disabled={uploadingThumbnail}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingThumbnail(true);
                            try {
                              const res = await api.uploadFile(file, 'IMAGE', true);
                              setThumbnailUrl(res.fileUrl);
                              showToast({ title: 'Thumbnail uploaded', description: file.name, tone: 'success' });
                            } catch (err: any) {
                              showToast({ title: 'Thumbnail upload failed', description: err.message, tone: 'error' });
                            } finally {
                              setUploadingThumbnail(false);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                      {thumbnailUrl && (
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={thumbnailUrl}
                            alt="Course cover preview"
                            className="w-12 h-9 rounded-lg object-cover border border-border shrink-0"
                          />
                          <span className="text-xs text-muted-foreground truncate max-w-[260px]">
                            {thumbnailUrl}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 mt-3 pt-4 border-t border-border">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={() => setCurrentPage('learner-dashboard')}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      onClick={() => {
                        if (!title.trim()) {
                          showToast({ title: 'Course title missing', description: 'Please provide a course title to continue.', tone: 'warning' });
                          return;
                        }
                        setCurrentStep(2);
                      }}
                      icon={<ArrowRight size={15} />}
                    >
                      Next: Curriculum Structure
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Content Modules */}
            {currentStep === 2 && (
              <div className="bg-card border border-border rounded-3xl p-6 sm:p-8 shadow-elevated max-w-3xl">
                <div className="flex justify-between items-center mb-5 flex-wrap gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-foreground m-0">
                      2. Curriculum Modules & Lessons
                    </h2>
                    <p className="text-muted-foreground text-sm mt-0.5 mb-0">
                      Organize your syllabus into sequential modules, video lectures, and learning units.
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleAddModule}
                    icon={<Plus size={14} />}
                  >
                    Add Module
                  </Button>
                </div>

                <div className="flex flex-col gap-4 mb-6">
                  {modules.map((mod, mIdx) => (
                    <div key={mIdx} className="border border-border rounded-xl p-4 sm:p-5 bg-surface-subtle">
                      {/* Module Title Bar */}
                      <div className="flex justify-between items-center mb-3.5 flex-wrap gap-3">
                        <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                          <span className="font-bold text-xs text-foreground bg-card border border-border px-2 py-1 rounded-md shrink-0">
                            M{mIdx + 1}
                          </span>
                          <input
                            type="text"
                            value={mod.title}
                            placeholder={`Module ${mIdx + 1} Title (e.g. Introduction & Core Foundations)`}
                            onChange={(e) => {
                              const updated = [...modules];
                              updated[mIdx].title = e.target.value;
                              setModules(updated);
                            }}
                            className="w-full h-9 px-3 rounded-lg border border-input bg-card text-sm font-semibold text-foreground outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 placeholder:text-muted-foreground"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setPreviewingModuleIdx(previewingModuleIdx === mIdx ? null : mIdx)}
                            icon={<Eye size={13} />}
                          >
                            {previewingModuleIdx === mIdx ? 'Hide Preview' : 'Preview Chapter'}
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleAddLesson(mIdx)}
                            icon={<Plus size={13} />}
                          >
                            Add Lesson
                          </Button>
                          {modules.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveModule(mIdx)}
                              className="bg-transparent border-0 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 rounded-lg p-1.5 cursor-pointer transition-colors"
                              title="Delete module"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Chapter Description, Objectives & Estimated Time (Feature 7) */}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-3.5 bg-card border border-border rounded-xl p-3">
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                            Chapter Description
                          </label>
                          <textarea
                            rows={2}
                            value={mod.description || ''}
                            placeholder="Summarize what students will learn in this chapter and how it connects to course goals..."
                            onChange={(e) => {
                              const updated = [...modules];
                              updated[mIdx].description = e.target.value;
                              setModules(updated);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-input bg-surface text-xs sm:text-sm text-foreground outline-none focus:border-blue-600 resize-y placeholder:text-muted-foreground"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                            Estimated Time (min)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <Clock size={14} className="text-muted-foreground shrink-0" />
                            <input
                              type="number"
                              min={5}
                              max={600}
                              value={mod.estimatedMinutes ?? 30}
                              onChange={(e) => {
                                const updated = [...modules];
                                updated[mIdx].estimatedMinutes = Math.max(1, parseInt(e.target.value, 10) || 15);
                                setModules(updated);
                              }}
                              className="w-full h-9 px-2.5 rounded-lg border border-input bg-surface text-xs font-semibold text-foreground outline-none focus:border-blue-600"
                            />
                          </div>
                        </div>

                        <div className="sm:col-span-4 border-t border-border pt-2.5">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                              <Target size={12} className="text-indigo-600 dark:text-indigo-400" />
                              Learning Objectives (Measurable Outcomes)
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const updated = [...modules];
                                updated[mIdx].learningObjectives = [...(updated[mIdx].learningObjectives || []), ''];
                                setModules(updated);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 dark:text-sky-300 hover:text-blue-800 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 border border-blue-200 dark:border-blue-500/30 px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
                            >
                              <Plus size={12} /> Add Objective
                            </button>
                          </div>
                          <div className="flex flex-col gap-1.5">
                            {(mod.learningObjectives || []).map((obj, oIdx) => (
                              <div key={oIdx} className="flex items-center gap-1.5">
                                <span className="text-[11px] font-bold text-muted-foreground w-5 text-center">{oIdx + 1}.</span>
                                <input
                                  type="text"
                                  value={obj}
                                  placeholder={`Learning objective ${oIdx + 1} (e.g. Implement relational indexing cleanly)`}
                                  onChange={(e) => {
                                    const updated = [...modules];
                                    const list = [...(updated[mIdx].learningObjectives || [])];
                                    list[oIdx] = e.target.value;
                                    updated[mIdx].learningObjectives = list;
                                    setModules(updated);
                                  }}
                                  className="flex-1 h-8 px-2.5 rounded-lg border border-input bg-surface text-xs text-foreground outline-none focus:border-blue-600 placeholder:text-muted-foreground"
                                />
                                <button
                                  type="button"
                                  disabled={oIdx === 0}
                                  onClick={() => {
                                    const updated = [...modules];
                                    const list = [...(updated[mIdx].learningObjectives || [])];
                                    [list[oIdx - 1], list[oIdx]] = [list[oIdx], list[oIdx - 1]];
                                    updated[mIdx].learningObjectives = list;
                                    setModules(updated);
                                  }}
                                  className="p-1 rounded border border-border text-muted-foreground hover:bg-muted disabled:opacity-35 cursor-pointer bg-surface"
                                  title="Move up"
                                >
                                  <ChevronUp size={13} />
                                </button>
                                <button
                                  type="button"
                                  disabled={oIdx === (mod.learningObjectives?.length || 1) - 1}
                                  onClick={() => {
                                    const updated = [...modules];
                                    const list = [...(updated[mIdx].learningObjectives || [])];
                                    [list[oIdx], list[oIdx + 1]] = [list[oIdx + 1], list[oIdx]];
                                    updated[mIdx].learningObjectives = list;
                                    setModules(updated);
                                  }}
                                  className="p-1 rounded border border-border text-muted-foreground hover:bg-muted disabled:opacity-35 cursor-pointer bg-surface"
                                  title="Move down"
                                >
                                  <ChevronDown size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = [...modules];
                                    updated[mIdx].learningObjectives = (updated[mIdx].learningObjectives || []).filter((_, i) => i !== oIdx);
                                    setModules(updated);
                                  }}
                                  className="p-1 rounded border border-border text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer bg-surface"
                                  title="Delete objective"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {previewingModuleIdx === mIdx && (
                        <div className="mb-3.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/15 p-3.5 text-xs">
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="font-extrabold text-indigo-950 dark:text-indigo-200">
                              Student Chapter Preview: {mod.title || `Module ${mIdx + 1}`}
                            </span>
                            <Badge variant="primary" size="sm">
                              ~{mod.estimatedMinutes ?? 30} min
                            </Badge>
                          </div>
                          <p className="text-foreground/85 mb-2 leading-relaxed">
                            {mod.description?.trim() || 'No chapter description provided yet.'}
                          </p>
                          {(mod.learningObjectives || []).filter((o) => o.trim()).length > 0 && (
                            <ul className="m-0 pl-4 list-disc text-foreground/90 space-y-1">
                              {(mod.learningObjectives || [])
                                .filter((o) => o.trim())
                                .map((o, i) => (
                                  <li key={i}>{o}</li>
                                ))}
                            </ul>
                          )}
                        </div>
                      )}

                      {/* Lessons list */}
                      <div className="flex flex-col gap-2">
                        {mod.lessons.map((lesson, lIdx) => (
                          <div
                            key={lIdx}
                            className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 bg-card px-3 py-2 rounded-lg border border-border"
                          >
                            <Video size={15} className="text-blue-700 dark:text-sky-400 shrink-0" />
                            <input
                              type="text"
                              value={lesson.title}
                              placeholder={`Lesson ${lIdx + 1} Title (e.g. Architecture Overview)`}
                              onChange={(e) => {
                                const updated = [...modules];
                                updated[mIdx].lessons[lIdx].title = e.target.value;
                                setModules(updated);
                              }}
                              className="flex-1 min-w-[160px] h-8 px-2.5 rounded-lg border border-input bg-surface text-xs sm:text-sm text-foreground outline-none focus:border-blue-600 placeholder:text-muted-foreground"
                            />
                            <select
                              aria-label={`Lesson ${lIdx + 1} Format`}
                              value={lesson.type}
                              onChange={(e) => {
                                const updated = [...modules];
                                updated[mIdx].lessons[lIdx].type = e.target.value as any;
                                setModules(updated);
                              }}
                              className="h-8 px-2 rounded-lg border border-input bg-surface text-xs font-semibold text-foreground outline-none focus:border-blue-600"
                            >
                              <option value="VIDEO">Video</option>
                              <option value="DOCUMENT">Reading / Doc</option>
                              <option value="QUIZ">Quiz</option>
                            </select>
                            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground cursor-pointer whitespace-nowrap">
                              <input
                                type="checkbox"
                                checked={Boolean(lesson.isFreePreview)}
                                onChange={(e) => {
                                  const updated = [...modules];
                                  updated[mIdx].lessons[lIdx].isFreePreview = e.target.checked;
                                  setModules(updated);
                                }}
                                className="rounded border-input accent-blue-600"
                              />
                              Preview
                            </label>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                value={lesson.duration}
                                onChange={(e) => {
                                  const updated = [...modules];
                                  updated[mIdx].lessons[lIdx].duration = parseInt(e.target.value, 10) || 15;
                                  setModules(updated);
                                }}
                                className="w-14 h-8 px-1.5 rounded-lg border border-input bg-surface text-xs text-center font-semibold text-foreground outline-none focus:border-blue-600"
                              />
                              <span className="text-xs text-muted-foreground">min</span>
                            </div>

                            {/* Video / Document / Image Upload Button */}
                            <label
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors',
                                lesson.uploading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                                lesson.videoUrl
                                  ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                  : 'border-border bg-surface-subtle hover:bg-muted text-foreground'
                              )}
                            >
                              <UploadCloud size={13} />
                              <span>
                                {lesson.uploading
                                  ? 'Uploading...'
                                  : lesson.videoUrl
                                    ? (lesson.type === 'DOCUMENT' ? 'Document Ready ✓' : 'Media Ready ✓')
                                    : (lesson.type === 'DOCUMENT' ? 'Upload Document' : 'Upload Video / Doc')}
                              </span>
                              <input
                                type="file"
                                accept={
                                  lesson.type === 'DOCUMENT'
                                    ? '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.md,.zip,image/*,.jfif'
                                    : 'video/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.md,.zip,image/*,.jfif'
                                }
                                className="hidden"
                                disabled={lesson.uploading}
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  const updated = [...modules];
                                  updated[mIdx].lessons[lIdx].uploading = true;
                                  setModules([...updated]);
                                  try {
                                    const lowerType = file.type.toLowerCase();
                                    const ext = file.name.split('.').pop()?.toLowerCase() || '';
                                    const uploadCategory: 'VIDEO_SOURCE' | 'IMAGE' | 'COURSE_MATERIAL' =
                                      lowerType.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv'].includes(ext)
                                        ? 'VIDEO_SOURCE'
                                        : lowerType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'].includes(ext)
                                          ? 'IMAGE'
                                          : 'COURSE_MATERIAL';
                                    const uploadRes = await api.uploadFile(file, uploadCategory, true);
                                    const next = [...modules];
                                    next[mIdx].lessons[lIdx].videoUrl = uploadRes.fileUrl;
                                    next[mIdx].lessons[lIdx].uploading = false;
                                    setModules(next);
                                    showToast({
                                      title: uploadCategory === 'VIDEO_SOURCE' ? 'Media uploaded' : 'Document uploaded',
                                      description: `Uploaded "${file.name}" successfully.`,
                                      tone: 'success',
                                    });
                                  } catch (err: any) {
                                    const next = [...modules];
                                    next[mIdx].lessons[lIdx].uploading = false;
                                    setModules(next);
                                    showToast({ title: 'Upload failed', description: err.message || 'Upload failed', tone: 'error' });
                                  } finally {
                                    e.target.value = '';
                                  }
                                }}
                              />
                            </label>
                            {mod.lessons.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveLesson(mIdx, lIdx)}
                                className="bg-transparent border-0 text-slate-400 hover:text-red-500 cursor-pointer p-1 transition-colors"
                                title="Remove lesson"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between pt-4 border-t border-border">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => setCurrentStep(1)}
                    icon={<ArrowLeft size={15} />}
                  >
                    Back: Metadata
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    onClick={() => setCurrentStep(3)}
                    icon={<ArrowRight size={15} />}
                  >
                    Next: Grading & Integrity
                  </Button>
                </div>
              </div>
            )}

            {/* Step 3: Settings & Assessment Builder */}
            {currentStep === 3 && (
              <div className="bg-card border border-border rounded-2xl p-6 sm:p-7 shadow-xs max-w-4xl">
                <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2.5">
                  <h2 className="text-xl font-extrabold text-foreground m-0">
                    3. Examination & Certification Standards
                  </h2>
                  <Badge variant="primary" size="sm">
                    {questions.length} Questions • {questions.reduce((sum, q) => sum + (q.points || 0), 0)} Total Points
                  </Badge>
                </div>
                <p className="text-muted-foreground text-sm mb-6 mt-0">
                  Author or import an exam/quiz, configure automated or manual essay grading, preview the learner experience, and configure course-level certificate eligibility rules.
                </p>

                {/* Course Certificate Completion Eligibility Card */}
                <section
                  aria-labelledby="certificate-eligibility-heading"
                  className="mb-6 rounded-2xl border border-blue-200/80 dark:border-sky-500/30 bg-blue-50/40 dark:bg-sky-500/10 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3
                        id="certificate-eligibility-heading"
                        className="text-base font-extrabold text-foreground m-0 flex items-center gap-2"
                      >
                        <Award size={18} className="text-blue-700 dark:text-sky-400" />
                        <span>Certificate Completion Requirements</span>
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1 mb-0 max-w-2xl leading-relaxed">
                        Configure what learners must complete before EduSphere automatically issues a verifiable certificate. Changes to certificate rules on an approved or published course trigger platform-admin re-review.
                      </p>
                    </div>
                    <Badge variant={courseIssueCertificate ? 'verified' : 'neutral'} size="sm">
                      {courseIssueCertificate
                        ? requireFinalExam
                          ? 'Coursera Mode (Final Exam)'
                          : 'Udemy Mode (No Final Exam)'
                        : 'Certificates Disabled'}
                    </Badge>
                  </div>

                  <label className="flex items-start gap-3 p-3.5 rounded-xl bg-card border border-border cursor-pointer">
                    <input
                      type="checkbox"
                      checked={courseIssueCertificate}
                      onChange={(e) => setCourseIssueCertificate(e.target.checked)}
                      className="mt-0.5 rounded border-input accent-blue-600"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-foreground">
                        Issue verifiable completion certificates
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Automatically generate a tamper-evident PDF certificate and public <code>/verify/:code</code> link once the backend verifies all selected requirements.
                      </div>
                    </div>
                  </label>

                  <div className={cn('grid grid-cols-1 sm:grid-cols-2 gap-3', !courseIssueCertificate && 'opacity-55 pointer-events-none')}>
                    <label className="flex items-start gap-2.5 p-3 rounded-xl bg-card border border-border cursor-pointer">
                      <input
                        type="checkbox"
                        checked={requireAllLessons}
                        disabled={!courseIssueCertificate}
                        onChange={(e) => setRequireAllLessons(e.target.checked)}
                        className="mt-0.5 rounded border-input accent-blue-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-foreground">Require all lessons completed</div>
                        <div className="text-[11px] text-muted-foreground">Every non-optional lesson must be marked complete on the server.</div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-3 rounded-xl bg-card border border-border cursor-pointer">
                      <input
                        type="checkbox"
                        checked={requireMandatoryQuizzes}
                        disabled={!courseIssueCertificate}
                        onChange={(e) => setRequireMandatoryQuizzes(e.target.checked)}
                        className="mt-0.5 rounded border-input accent-blue-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-foreground">Require mandatory quizzes passed</div>
                        <div className="text-[11px] text-muted-foreground">All published mandatory chapter quizzes must have a graded passing score.</div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-3 rounded-xl bg-card border border-border cursor-pointer">
                      <input
                        type="checkbox"
                        checked={requireAssignments}
                        disabled={!courseIssueCertificate}
                        onChange={(e) => setRequireAssignments(e.target.checked)}
                        className="mt-0.5 rounded border-input accent-blue-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-foreground">Require assignments submitted &amp; passed</div>
                        <div className="text-[11px] text-muted-foreground">Every graded course assignment must be passed before issuance.</div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-3 rounded-xl bg-card border border-border cursor-pointer">
                      <input
                        type="checkbox"
                        checked={requireFinalExam}
                        disabled={!courseIssueCertificate}
                        onChange={(e) => setRequireFinalExam(e.target.checked)}
                        className="mt-0.5 rounded border-input accent-blue-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-foreground">Require final exam passed</div>
                        <div className="text-[11px] text-muted-foreground">Uncheck for Udemy-style lesson/quiz completion certificates.</div>
                      </div>
                    </label>
                  </div>

                  <div className={cn('flex flex-wrap items-center gap-3 pt-1', !courseIssueCertificate && 'opacity-55 pointer-events-none')}>
                    <label htmlFor="course-min-passing-grade" className="text-xs font-bold text-foreground">
                      Minimum overall passing grade (%):
                    </label>
                    <input
                      id="course-min-passing-grade"
                      type="number"
                      min={0}
                      max={100}
                      disabled={!courseIssueCertificate}
                      value={minimumPassingGradePct}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        setMinimumPassingGradePct(Number.isFinite(raw) ? raw : 0);
                      }}
                      className="w-24 h-9 px-3 rounded-xl border border-input bg-surface text-sm font-bold text-foreground text-center outline-none focus:border-blue-600"
                    />
                    <span className="text-[11px] text-muted-foreground">
                      Must be between 0% and 100%. Server enforces this threshold independently of client inputs.
                    </span>
                  </div>
                </section>

                <ExamQuestionBuilder
                  courseTitle={title}
                  examTitle={examTitle}
                  setExamTitle={setExamTitle}
                  examType={examType}
                  setExamType={setExamType}
                  examInstructions={examInstructions}
                  setExamInstructions={setExamInstructions}
                  examDuration={examDuration}
                  setExamDuration={setExamDuration}
                  passingGrade={passingGrade}
                  setPassingGrade={setPassingGrade}
                  issueCertificate={issueCertificate}
                  setIssueCertificate={setIssueCertificate}
                  certificateTitle={certificateTitle}
                  setCertificateTitle={setCertificateTitle}
                  antiCheatingEnabled={antiCheatingEnabled}
                  setAntiCheatingEnabled={setAntiCheatingEnabled}
                  hlsTranscoding={hlsTranscoding}
                  setHlsTranscoding={setHlsTranscoding}
                  showBandwidthOption
                  questions={questions}
                  setQuestions={setQuestions}
                  existingCourses={existingCourses}
                  onNotify={(t, d, tone) => showToast({ title: t, description: d, tone })}
                />

                <div className="flex justify-between pt-6 mt-6 border-t border-border">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => setCurrentStep(2)}
                    icon={<ArrowLeft size={15} />}
                  >
                    Back: Curriculum
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    onClick={() => setCurrentStep(4)}
                    icon={<ArrowRight size={15} />}
                  >
                    Next: Live &amp; Announcements
                  </Button>
                </div>
              </div>
            )}

            {/* Step 4: Live Classrooms & Announcements */}
            {currentStep === 4 && (
              <div className="bg-card border border-border rounded-2xl p-6 sm:p-7 shadow-xs max-w-5xl space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-foreground mb-1.5 mt-0">
                      4. Live Classrooms &amp; Learner Announcements
                    </h2>
                    <p className="text-muted-foreground text-sm m-0">
                      Optionally schedule interactive WebRTC office hours or post an orientation announcement for enrolled students.
                    </p>
                  </div>
                  {!editingCourseId && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={isSubmitting}
                      onClick={() => void handleSaveOrPublishCourse(false, { stayOnStep4: true })}
                      icon={<Save size={14} />}
                    >
                      Save Draft Now to Schedule
                    </Button>
                  )}
                </div>

                <LiveAndAnnouncementsPanel
                  courses={
                    editingCourseId
                      ? existingCourses.filter((c) => c.id === editingCourseId)
                      : existingCourses
                  }
                  selectedCourseId={editingCourseId || existingCourses[0]?.id}
                  onNotify={(opts) => showToast(opts)}
                />

                <div className="flex justify-between items-center flex-wrap gap-3 pt-4 border-t border-border">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => setCurrentStep(3)}
                    icon={<ArrowLeft size={15} />}
                  >
                    Back: Grading
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    onClick={() => setCurrentStep(5)}
                    icon={<ArrowRight size={15} />}
                  >
                    Next: Review &amp; Publish
                  </Button>
                </div>
              </div>
            )}

            {/* Step 5: Review & Submit */}
            {currentStep === 5 && (
              <div className="bg-card border border-border rounded-2xl p-6 sm:p-7 shadow-xs max-w-4xl">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <h2 className="text-xl font-extrabold text-foreground m-0">
                    5. Review Dossier &amp; Submit for Moderation
                  </h2>
                  <Badge
                    variant={
                      editingCourseStatus === 'PUBLISHED' || editingCourseStatus === 'APPROVED'
                        ? 'verified'
                        : editingCourseStatus === 'REJECTED'
                          ? 'danger'
                          : editingCourseStatus === 'PENDING_REVIEW'
                            ? 'primary'
                            : 'pending'
                    }
                    size="sm"
                  >
                    {(editingCourseStatus || 'DRAFT').replace(/_/g, ' ')}
                  </Badge>
                </div>
                <p className="text-muted-foreground mb-5 text-sm mt-0">
                  Verify curriculum structure, marketplace pricing, preview mode, and assessment criteria before saving or submitting for marketplace review.
                </p>

                {editingCourseStatus === 'REJECTED' && editingApprovalRemarks && (
                  <div className="mb-5 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 px-4 py-3 text-xs sm:text-sm text-red-800 dark:text-red-300">
                    <strong>Moderation Revision Requested:</strong> {editingApprovalRemarks}
                  </div>
                )}

                <div className="bg-surface-subtle p-5 sm:p-6 rounded-xl border border-border mb-6">
                  <div className="flex items-center gap-2 mb-2.5 flex-wrap">
                    <Badge variant="neutral" size="sm">{category}</Badge>
                    <Badge variant="neutral" size="sm">{level}</Badge>
                    <Badge variant="neutral" size="sm">
                      <Globe size={11} className="mr-1" /> {language.toUpperCase()} • {visibility}
                    </Badge>
                    <Badge variant="verified" size="sm">
                      {formatCoursePrice({ price, priceMinor: Math.round((price || 0) * 100), currency })}
                    </Badge>
                    <Badge variant="primary" size="sm">{examType.replace('_', ' ')}</Badge>
                  </div>

                  <div className="font-extrabold text-xl text-foreground mb-1">
                    {title || 'Untitled Course'}
                  </div>
                  {subtitle.trim() && (
                    <div className="text-xs sm:text-sm font-semibold text-blue-700 dark:text-sky-300 mb-2">
                      {subtitle}
                    </div>
                  )}

                  <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
                    {description || 'No description provided.'}
                  </p>

                  {/* Curriculum Breakdown */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-border pt-4 mb-4">
                    <div>
                      <div className="text-[11px] text-muted-foreground uppercase font-bold">Curriculum Modules</div>
                      <div className="text-lg font-extrabold text-foreground">{modules.length} Modules</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground uppercase font-bold">Total Lessons</div>
                      <div className="text-lg font-extrabold text-foreground">
                        {modules.reduce((acc, m) => acc + m.lessons.length, 0)} Lessons
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground uppercase font-bold">Exam Questions</div>
                      <div className="text-lg font-extrabold text-foreground">{questions.length} Questions</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground uppercase font-bold">Total Point Value</div>
                      <div className="text-lg font-extrabold text-foreground">
                        {questions.reduce((sum, q) => sum + (q.points || 0), 0)} Points
                      </div>
                    </div>
                  </div>

                  {/* Examination & Certification Credentials Banner */}
                  <div className="bg-card border border-border rounded-xl px-4 py-3.5 flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-2.5">
                      <Award size={22} className="text-blue-700 dark:text-sky-400 shrink-0" />
                      <div>
                        <div className="font-extrabold text-sm text-foreground">
                          {examTitle || `${title || 'Course'} Official Certification Exam`}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Passing Benchmark: <strong>{passingGrade}%</strong> • Time Limit: <strong>{examDuration} min</strong> • Telemetry: <strong>{antiCheatingEnabled ? 'Active' : 'Disabled'}</strong>
                        </div>
                      </div>
                    </div>
                    <Badge variant={issueCertificate ? 'verified' : 'neutral'}>
                      {issueCertificate
                        ? certificateTitle.trim() || 'SHA-256 Verified Certificate'
                        : 'Practice Assessment (No Certificate)'}
                    </Badge>
                  </div>
                </div>

                <div className="flex justify-between items-center flex-wrap gap-2.5 pt-4 border-t border-border">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => setCurrentStep(4)}
                    icon={<ArrowLeft size={15} />}
                  >
                    Back: Live &amp; Announcements
                  </Button>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {editingCourseId && (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          onClick={() => handleLaunchStudioPreview()}
                          icon={<PlayCircle size={15} />}
                        >
                          Studio Preview (No Certificate)
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          onClick={resetCourseBuilder}
                        >
                          Cancel Edit
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={() => handleSaveOrPublishCourse(false)}
                      isLoading={isSubmitting}
                      icon={<Save size={15} />}
                    >
                      {editingCourseId ? 'Save Course Updates' : 'Save as Draft'}
                    </Button>
                    {(!editingCourseId ||
                      editingCourseStatus === 'DRAFT' ||
                      editingCourseStatus === 'REJECTED') && (
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        onClick={handleSubmitForReview}
                        isLoading={isSubmitting}
                        icon={<Send size={15} />}
                        className="px-6"
                      >
                        {isSubmitting ? 'Submitting...' : 'Submit for Review'}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

            {/* Confirm Course Deletion Dialog */}
        {courseToDelete && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Course Deletion"
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-card rounded-3xl border border-border max-w-md w-full p-6 shadow-2xl space-y-4">
              <h3 className="text-lg font-extrabold text-foreground m-0">
                Delete Course?
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed m-0">
                Are you sure you want to permanently delete{' '}
                <strong className="text-foreground">{courseToDelete.title}</strong>? This works for Draft, Under Review, Approved, and Published courses and removes associated enrollments and assessments.
              </p>
              <div className="flex justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setCourseToDelete(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  isLoading={isDeletingCourse}
                  onClick={handleConfirmDeleteCourse}
                >
                  Confirm Delete Course
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>
      <AccountSettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
};
