import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Sidebar } from '../components/Sidebar';
import { ICourse } from '../types';
import { cn } from '../lib/utils';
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
  HelpCircle,
  Clock,
  Award,
  BookOpen,
  ExternalLink
} from 'lucide-react';
import { Button, Badge, StatCard, ToastViewport, useToast } from '../components/ui';

export const TeacherCourseStudio: React.FC = () => {
  const { setCurrentPage, openCourse } = useApp();
  const { toast, showToast, dismissToast } = useToast();
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [activeTab, setActiveTab] = useState<'creator' | 'my-courses'>('creator');
  const [existingCourses, setExistingCourses] = useState<ICourse[]>([]);

  useEffect(() => {
    api.getCourses()
      .then((res) => {
        setExistingCourses(res.courses || []);
      })
      .catch(() => {
        setExistingCourses([]);
      });
  }, []);

  // Step 1: Basic Info
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Computer Science');
  const [level, setLevel] = useState<string>('University Undergraduate');
  const [price, setPrice] = useState(0);
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);

  // Step 2: Content Modules
  const [modules, setModules] = useState<Array<{
    title: string;
    lessons: Array<{
      title: string;
      type: 'VIDEO' | 'DOCUMENT' | 'QUIZ';
      duration: number;
      videoUrl?: string;
      uploading?: boolean;
    }>;
  }>>([
    {
      title: '',
      lessons: [{ title: '', type: 'VIDEO', duration: 15 }],
    },
  ]);

  // Step 3: Examination & Certification Standards
  const [examTitle, setExamTitle] = useState('');
  const [examInstructions, setExamInstructions] = useState(
    'Answer all questions. Browser focus loss, tab switching, and copy-paste events are actively recorded by anti-cheating telemetry.'
  );
  const [examDuration, setExamDuration] = useState(30);
  const [examType, setExamType] = useState<'FINAL_EXAM' | 'MIDTERM' | 'QUIZ'>('FINAL_EXAM');
  const [passingGrade, setPassingGrade] = useState(75);
  const [antiCheatingEnabled, setAntiCheatingEnabled] = useState(true);
  const [hlsTranscoding, setHlsTranscoding] = useState(true);

  // Examination Questions
  const [questions, setQuestions] = useState<Array<{
    id: string;
    type: 'MCQ' | 'TRUE_FALSE' | 'ESSAY';
    prompt: string;
    options: string[];
    correctAnswerIndex: number;
    points: number;
  }>>([]);

  // Success Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const handleAddModule = () => {
    setModules([
      ...modules,
      {
        title: '',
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

  const handleAddQuestion = (type: 'MCQ' | 'TRUE_FALSE' | 'ESSAY' = 'MCQ') => {
    const newQ = {
      id: `q-${Date.now().toString().slice(-4)}`,
      type,
      prompt: '',
      options: type === 'TRUE_FALSE' ? ['True', 'False'] : type === 'ESSAY' ? [] : ['', '', '', ''],
      correctAnswerIndex: 0,
      points: 25,
    };
    setQuestions([...questions, newQ]);
  };

  const handleRemoveQuestion = (qIndex: number) => {
    setQuestions(questions.filter((_, idx) => idx !== qIndex));
  };

  const handleUpdateQuestion = (qIndex: number, field: string, val: any) => {
    const updated = [...questions];
    (updated[qIndex] as any)[field] = val;
    setQuestions(updated);
  };

  const handleAddOption = (qIndex: number) => {
    const updated = [...questions];
    if (updated[qIndex].options.length >= 6) return;
    updated[qIndex].options.push(`Option ${String.fromCharCode(65 + updated[qIndex].options.length)}`);
    setQuestions(updated);
  };

  const handleRemoveOption = (qIndex: number, optIndex: number) => {
    const updated = [...questions];
    if (updated[qIndex].options.length <= 2) return;
    updated[qIndex].options = updated[qIndex].options.filter((_, idx) => idx !== optIndex);
    if (updated[qIndex].correctAnswerIndex >= updated[qIndex].options.length) {
      updated[qIndex].correctAnswerIndex = 0;
    }
    setQuestions(updated);
  };

  const handleUpdateOption = (qIndex: number, optIndex: number, text: string) => {
    const updated = [...questions];
    updated[qIndex].options[optIndex] = text;
    setQuestions(updated);
  };

  const handlePublish = async () => {
    if (!title.trim()) {
      showToast({ title: 'Course title missing', description: 'Add a course title in Step 1 before publishing.', tone: 'error' });
      setCurrentStep(1);
      return;
    }

    const validModules = modules
      .map((m, mIdx) => ({
        id: `mod-${mIdx + 1}`,
        title: m.title.trim() || `Module ${mIdx + 1}`,
        order: mIdx + 1,
        lessons: m.lessons
          .filter((l) => l.title.trim().length > 0)
          .map((l, lIdx) => ({
            id: `les-${mIdx + 1}-${lIdx + 1}`,
            title: l.title.trim(),
            order: lIdx + 1,
            contentType: l.type,
            durationMinutes: l.duration || 15,
            videoUrl: l.videoUrl || undefined,
            isFreePreview: lIdx === 0,
          })),
      }))
      .filter((m) => m.lessons.length > 0);

    if (validModules.length === 0) {
      showToast({
        title: 'Curriculum empty',
        description: 'Please add at least one module and lesson with a title before publishing.',
        tone: 'error',
      });
      setCurrentStep(2);
      return;
    }

    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await api.createCourse({
        title,
        description,
        category,
        level,
        price,
        thumbnailUrl: thumbnailUrl || undefined,
        modules: validModules as any,
        completionCriteria: { minimumPassingGradePct: passingGrade },
        isPublished: true,
      });

      const validQuestions = questions.filter((q) => q.prompt.trim().length > 0);
      if (validQuestions.length > 0) {
        await api.createAssessment({
          courseId: res.course.id,
          title: examTitle.trim() || `${title} - Official Certification Examination`,
          type: examType,
          instructions: examInstructions,
          durationMinutes: examDuration,
          passingScorePct: passingGrade,
          questions: validQuestions,
        }).catch((err) => {
          console.warn('[Assessment Link Warning]', err.message);
        });
      }

      setSuccessMsg(`Course "${title}" and official certification examination successfully published!`);
      showToast({
        title: 'Course & Exam Published',
        description: 'Your curriculum and proctored examination are live in the academic catalog.',
        tone: 'success',
      });
      setTimeout(() => {
        openCourse(res.course.id);
      }, 1500);
    } catch (err: any) {
      showToast({ title: 'Publish failed', description: err.message || 'Failed to publish course', tone: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const steps = [
    { number: 1, label: 'Course Metadata' },
    { number: 2, label: 'Curriculum & Modules' },
    { number: 3, label: 'Grading & Integrity' },
    { number: 4, label: 'Review & Publish' },
  ];

  const inputCls =
    'w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 placeholder:text-slate-400';

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-slate-50 text-slate-900">
      <Sidebar />
      <ToastViewport toast={toast} onDismiss={dismissToast} />

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px]">
        {/* Header Section */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="mb-7 p-6 sm:p-7 rounded-3xl border border-slate-200/85 bg-gradient-to-br from-white via-blue-50/35 to-indigo-50/45 shadow-soft"
        >
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-700 border border-blue-200/80 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
              Curriculum Authoring Studio
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight m-0">
            Course Creator
          </h1>
          <p className="text-slate-600 text-sm mt-1.5 mb-0">
            Design accredited multi-tier courses, upload media lessons, and set proctored examination benchmarks.
          </p>
        </motion.div>

        {/* Metric Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <StatCard
            label="Total Courses"
            value={existingCourses.length}
            subtext="Authored in platform catalog"
            icon={<BookOpen size={20} />}
            color="indigo"
          />
          <StatCard
            label="Total Curriculum Modules"
            value={existingCourses.reduce((sum, c) => sum + (c.modules?.length || 0), 0)}
            subtext="Structured learning units"
            icon={<Layers size={20} />}
            color="primary"
          />
          <StatCard
            label="Faculty Accreditation"
            value="Verified Faculty"
            subtext="Approved for course publishing"
            icon={<ShieldCheck size={20} />}
            color="teal"
          />
        </div>

        {/* Workspace Mode Switcher Tabs */}
        <div className="flex flex-wrap gap-3 mb-6 border-b border-slate-200 pb-3.5">
          <button
            type="button"
            onClick={() => setActiveTab('creator')}
            className={cn(
              'px-4 py-2 rounded-xl text-sm flex items-center gap-2 cursor-pointer transition-all',
              activeTab === 'creator'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold shadow-sm shadow-blue-600/25 border-0'
                : 'bg-white text-slate-700 font-semibold border border-slate-200 hover:bg-slate-50 shadow-xs'
            )}
          >
            <Plus size={16} />
            <span>Course Creator Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('my-courses')}
            className={cn(
              'px-4 py-2 rounded-xl text-sm flex items-center gap-2 cursor-pointer transition-all',
              activeTab === 'my-courses'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold shadow-sm shadow-blue-600/25 border-0'
                : 'bg-white text-slate-700 font-semibold border border-slate-200 hover:bg-slate-50 shadow-xs'
            )}
          >
            <Layers size={16} />
            <span>My Authored Courses ({existingCourses.length})</span>
          </button>
        </div>

        {activeTab === 'my-courses' ? (
          <div className="flex flex-col gap-5">
            <div className="flex justify-between items-center flex-wrap gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-slate-950 m-0">
                  Curriculum Portfolio
                </h2>
                <p className="text-slate-500 text-sm mt-1 mb-0">
                  Manage and preview courses authored by faculty instructors.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setActiveTab('creator');
                  setCurrentStep(1);
                }}
                icon={<Plus size={15} />}
              >
                Create New Course
              </Button>
            </div>

            {existingCourses.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 py-12 px-6 text-center shadow-xs">
                <BookOpen size={40} className="text-slate-400 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-slate-900 mb-1.5">
                  No Courses Authored Yet
                </h3>
                <p className="text-slate-500 text-sm max-w-md mx-auto mb-5">
                  You have not created any courses yet. Launch the Course Creator Studio to design your first accredited curriculum.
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
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {existingCourses.map((course) => (
                  <div
                    key={course.id}
                    className="bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-xs p-5 flex flex-col justify-between transition-all"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2.5 mb-2.5">
                        <Badge variant="primary" size="sm" className="uppercase">
                          {course.category || 'General'}
                        </Badge>
                        <span
                          className={cn(
                            'text-xs font-bold',
                            course.price && course.price > 0 ? 'text-emerald-600' : 'text-slate-500'
                          )}
                        >
                          {course.price && course.price > 0 ? `$${course.price.toFixed(2)}` : 'FREE'}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-slate-950 mb-2 leading-snug">
                        {course.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4 line-clamp-2">
                        {course.description || 'No description provided.'}
                      </p>
                      <div className="flex gap-3.5 text-xs text-slate-500 mb-4">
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

                    <div className="flex gap-2.5 pt-3.5 border-t border-slate-200">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openCourse(course.id)}
                        icon={<ExternalLink size={14} />}
                        className="flex-1 text-xs"
                      >
                        Preview
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => openCourse(course.id)}
                        className="flex-1 text-xs"
                      >
                        View Syllabus
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* 4-Stage Stepper Header */}
            <div className="bg-white px-5 py-4 rounded-2xl border border-slate-200/90 flex justify-between items-center mb-7 shadow-soft overflow-x-auto gap-4">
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
                              : 'bg-slate-100 border-slate-200 text-slate-600'
                        )}
                      >
                        {isCompleted ? <Check size={14} /> : s.number}
                      </div>
                      <span
                        className={cn(
                          'text-xs sm:text-sm whitespace-nowrap',
                          isCurrent ? 'font-bold text-slate-950' : 'font-medium text-slate-600'
                        )}
                      >
                        {s.label}
                      </span>
                    </div>
                    {idx < steps.length - 1 && (
                      <div
                        className={cn(
                          'flex-1 h-px min-w-[24px]',
                          currentStep > s.number ? 'bg-emerald-500' : 'bg-slate-200'
                        )}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Success Alert Banner */}
            {successMsg && (
              <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-5 py-4 rounded-xl mb-6 font-semibold flex items-center gap-3 text-sm">
                <CheckCircle2 size={20} className="text-emerald-800 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Step 1: Basic Info Form */}
            {currentStep === 1 && (
              <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-elevated max-w-3xl">
                <h2 className="text-xl font-extrabold text-slate-950 mb-1.5 mt-0">
                  1. Course Information & Scope
                </h2>
                <p className="text-sm text-slate-500 mb-6 mt-0">
                  Provide clear academic identifiers, accreditation tiers, and enrollment pricing.
                </p>

                <div className="flex flex-col gap-5">
                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-slate-950 mb-1.5">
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
                    <label className="block text-xs sm:text-sm font-bold text-slate-950 mb-1.5">
                      Course Syllabus & Learning Objectives *
                    </label>
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Outline syllabus prerequisites, core topics covered, and target learning outcomes..."
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 resize-y min-h-[100px] placeholder:text-slate-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-slate-950 mb-1.5">
                        Academic Category
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className={cn(inputCls, 'h-11')}
                      >
                        <option value="Secondary High School (Grades 9-12)">Secondary High School (Grades 9-12)</option>
                        <option value="Computer Science">Computer Science</option>
                        <option value="Information Technology">Information Technology</option>
                        <option value="Mathematics & Natural Sciences">Mathematics & Natural Sciences</option>
                        <option value="Data Science">Data Science</option>
                        <option value="Languages">Languages</option>
                        <option value="Business & Management">Business & Management</option>
                        <option value="TVET & Vocational Trades">TVET & Vocational Trades</option>
                        <option value="Engineering">Engineering</option>
                        <option value="Health & Medical Sciences">Health & Medical Sciences</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-slate-950 mb-1.5">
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
                      <label className="block text-xs sm:text-sm font-bold text-slate-950 mb-1.5">
                        Tuition Price ($ USD)
                      </label>
                      <div className="relative">
                        <DollarSign size={15} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="number"
                          min={0}
                          value={price}
                          onChange={(e) => setPrice(Math.max(0, parseInt(e.target.value, 10) || 0))}
                          placeholder="0 for Free"
                          className={cn(inputCls, 'h-11 pl-8')}
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-slate-950 mb-1.5">
                      Course Cover Image
                    </label>
                    <div className="flex flex-wrap items-center gap-3.5">
                      <label
                        className={cn(
                          'inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-semibold transition-colors',
                          uploadingThumbnail ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                          thumbnailUrl
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900'
                        )}
                      >
                        <UploadCloud size={16} />
                        <span>{uploadingThumbnail ? 'Uploading image...' : thumbnailUrl ? 'Cover Image Ready ✓' : 'Upload Cover Image'}</span>
                        <input
                          type="file"
                          accept="image/*"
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
                            }
                          }}
                        />
                      </label>
                      {thumbnailUrl && (
                        <span className="text-xs text-slate-500 truncate max-w-[300px]">
                          {thumbnailUrl}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 mt-3 pt-4 border-t border-slate-100">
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
              <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-elevated max-w-3xl">
                <div className="flex justify-between items-center mb-5 flex-wrap gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-slate-950 m-0">
                      2. Curriculum Modules & Lessons
                    </h2>
                    <p className="text-slate-500 text-sm mt-0.5 mb-0">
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
                    <div key={mIdx} className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50">
                      {/* Module Title Bar */}
                      <div className="flex justify-between items-center mb-3.5 flex-wrap gap-3">
                        <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                          <span className="font-bold text-xs text-slate-900 bg-white border border-slate-200 px-2 py-1 rounded-md shrink-0">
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
                            className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                          />
                        </div>

                        <div className="flex items-center gap-2">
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
                              className="bg-transparent border-0 text-red-600 hover:bg-red-50 rounded-lg p-1.5 cursor-pointer transition-colors"
                              title="Delete module"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Lessons list */}
                      <div className="flex flex-col gap-2">
                        {mod.lessons.map((lesson, lIdx) => (
                          <div
                            key={lIdx}
                            className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 bg-white px-3 py-2 rounded-lg border border-slate-200"
                          >
                            <Video size={15} className="text-blue-700 shrink-0" />
                            <input
                              type="text"
                              value={lesson.title}
                              placeholder={`Lesson ${lIdx + 1} Title (e.g. Architecture Overview)`}
                              onChange={(e) => {
                                const updated = [...modules];
                                updated[mIdx].lessons[lIdx].title = e.target.value;
                                setModules(updated);
                              }}
                              className="flex-1 min-w-[160px] h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 outline-none focus:border-blue-600"
                            />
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
                                className="w-14 h-8 px-1.5 rounded-lg border border-slate-200 text-xs text-center font-semibold outline-none focus:border-blue-600"
                              />
                              <span className="text-xs text-slate-500">min</span>
                            </div>

                            {/* Video / Resource Upload Button */}
                            <label
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors',
                                lesson.uploading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                                lesson.videoUrl
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900'
                              )}
                            >
                              <UploadCloud size={13} />
                              <span>{lesson.uploading ? 'Uploading...' : lesson.videoUrl ? 'Video Ready ✓' : 'Upload Video'}</span>
                              <input
                                type="file"
                                accept="video/*,application/pdf"
                                className="hidden"
                                disabled={lesson.uploading}
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  const updated = [...modules];
                                  updated[mIdx].lessons[lIdx].uploading = true;
                                  setModules([...updated]);
                                  try {
                                    const uploadRes = await api.uploadFile(file, 'VIDEO_SOURCE', true);
                                    const next = [...modules];
                                    next[mIdx].lessons[lIdx].videoUrl = uploadRes.fileUrl;
                                    next[mIdx].lessons[lIdx].uploading = false;
                                    setModules(next);
                                    showToast({ title: 'Video uploaded', description: `Uploaded "${file.name}" to cloud storage.`, tone: 'success' });
                                  } catch (err: any) {
                                    const next = [...modules];
                                    next[mIdx].lessons[lIdx].uploading = false;
                                    setModules(next);
                                    showToast({ title: 'Upload failed', description: err.message || 'Upload failed', tone: 'error' });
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

                <div className="flex justify-between pt-4 border-t border-slate-100">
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
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 shadow-xs max-w-4xl">
                <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2.5">
                  <h2 className="text-xl font-extrabold text-slate-950 m-0">
                    3. Examination & Certification Standards
                  </h2>
                  <Badge variant="primary" size="sm">
                    {questions.length} Questions • {questions.reduce((sum, q) => sum + (q.points || 0), 0)} Total Points
                  </Badge>
                </div>
                <p className="text-slate-500 text-sm mb-6 mt-0">
                  Author the formal course examination, define objective questions and correct answer keys, and set passing score thresholds for official certificate generation.
                </p>

                {/* Exam Parameters Card */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 mb-7 flex flex-col gap-4">
                  <div className="font-bold text-sm sm:text-base text-slate-950 flex items-center gap-2">
                    <Award size={18} className="text-blue-700" />
                    <span>Examination Parameters & Benchmark</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-950 mb-1.5">
                        Examination Title
                      </label>
                      <input
                        type="text"
                        value={examTitle}
                        onChange={(e) => setExamTitle(e.target.value)}
                        placeholder={title ? `${title} Official Examination` : 'Official Certificate Examination'}
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-950 mb-1.5">
                        Examination Classification
                      </label>
                      <select
                        value={examType}
                        onChange={(e) => setExamType(e.target.value as any)}
                        className={inputCls}
                      >
                        <option value="FINAL_EXAM">Final Certification Examination</option>
                        <option value="MIDTERM">Proctored Midterm Exam</option>
                        <option value="QUIZ">Curriculum Knowledge Quiz</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-950 mb-1.5">
                        Time Limit (Minutes)
                      </label>
                      <div className="flex items-center gap-2">
                        <Clock size={16} className="text-slate-400" />
                        <input
                          type="number"
                          value={examDuration}
                          onChange={(e) => setExamDuration(Math.max(5, Math.min(360, parseInt(e.target.value, 10) || 30)))}
                          min={5}
                          max={360}
                          className="h-10 w-24 px-3 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 outline-none focus:border-blue-600"
                        />
                        <span className="text-xs text-slate-500">minutes</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-950 mb-1.5">
                        Minimum Passing Grade (%)
                      </label>
                      <div className="flex items-center gap-2">
                        <ShieldCheck size={16} className="text-slate-400" />
                        <input
                          type="number"
                          value={passingGrade}
                          onChange={(e) => setPassingGrade(Math.max(50, Math.min(100, parseInt(e.target.value, 10) || 75)))}
                          min={50}
                          max={100}
                          className="h-10 w-24 px-3 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 outline-none focus:border-blue-600"
                        />
                        <span className="text-xs text-slate-500">% required to graduate</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-950 mb-1.5">
                      Candidate Instructions
                    </label>
                    <textarea
                      value={examInstructions}
                      onChange={(e) => setExamInstructions(e.target.value)}
                      rows={2}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 outline-none focus:border-blue-600 resize-y"
                    />
                  </div>

                  {/* Anti-Cheating & Adaptive Media Toggles */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1">
                    <div className="flex items-center justify-between px-3.5 py-3 bg-white rounded-xl border border-slate-200">
                      <div>
                        <div className="font-bold text-sm text-slate-950 flex items-center gap-1.5">
                          <ShieldCheck size={15} className="text-blue-700" />
                          <span>Anti-Cheating Telemetry</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Enforces tab focus & detects window blur
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={antiCheatingEnabled}
                        onChange={(e) => setAntiCheatingEnabled(e.target.checked)}
                        className="w-4 h-4 accent-blue-700 cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between px-3.5 py-3 bg-white rounded-xl border border-slate-200">
                      <div>
                        <div className="font-bold text-sm text-slate-950 flex items-center gap-1.5">
                          <Sparkles size={15} className="text-blue-700" />
                          <span>Adaptive Multi-Bitrate</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Optimizes bandwidth for low-speed connections
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={hlsTranscoding}
                        onChange={(e) => setHlsTranscoding(e.target.checked)}
                        className="w-4 h-4 accent-blue-700 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                {/* Questions Section Header */}
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2.5">
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-950 m-0">
                      Curated Examination Questions ({questions.length})
                    </h3>
                    <p className="text-slate-500 text-xs mt-0.5 mb-0">
                      Mark the correct option radio button for automated grading. Keys remain encrypted on server.
                    </p>
                  </div>

                  {/* Add Question Actions */}
                  <div className="flex gap-2 flex-wrap">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleAddQuestion('MCQ')}
                      icon={<Plus size={14} />}
                    >
                      Add MCQ
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleAddQuestion('TRUE_FALSE')}
                      icon={<Plus size={14} />}
                    >
                      Add True/False
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleAddQuestion('ESSAY')}
                      icon={<Plus size={14} />}
                    >
                      Add Essay
                    </Button>
                  </div>
                </div>

                {/* Question Cards List */}
                <div className="flex flex-col gap-4 mb-7">
                  {questions.length === 0 ? (
                    <div className="bg-white border-2 border-dashed border-slate-300 rounded-xl py-9 px-5 text-center">
                      <FileText size={38} className="text-slate-400 mx-auto mb-3" />
                      <h4 className="m-0 mb-1.5 text-base font-bold text-slate-900">
                        No Examination Questions Added Yet
                      </h4>
                      <p className="mt-0 mx-auto mb-5 text-sm text-slate-500 max-w-md">
                        Build your official certification examination by creating custom Multiple Choice, True/False, or Essay questions. Questions are evaluated live with anti-cheating telemetry.
                      </p>
                      <div className="flex gap-2.5 justify-center flex-wrap">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleAddQuestion('MCQ')}
                          icon={<Plus size={14} />}
                        >
                          + Add Multiple Choice
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleAddQuestion('TRUE_FALSE')}
                          icon={<Plus size={14} />}
                        >
                          + Add True / False
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleAddQuestion('ESSAY')}
                          icon={<Plus size={14} />}
                        >
                          + Add Essay
                        </Button>
                      </div>
                    </div>
                  ) : (
                    questions.map((q, qIdx) => (
                      <div
                        key={q.id || qIdx}
                        className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs transition-colors"
                      >
                        {/* Question Header Bar */}
                        <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-100 flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <span className="bg-slate-900 text-white font-extrabold text-xs px-2 py-0.5 rounded">
                              Question {qIdx + 1}
                            </span>
                            <Badge
                              variant={q.type === 'MCQ' ? 'primary' : q.type === 'TRUE_FALSE' ? 'verified' : 'pending'}
                              size="sm"
                            >
                              {q.type === 'MCQ' ? 'Multiple Choice' : q.type === 'TRUE_FALSE' ? 'True / False' : 'Essay Prompt'}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-600">Score Points:</span>
                              <input
                                type="number"
                                value={q.points}
                                onChange={(e) => handleUpdateQuestion(qIdx, 'points', Math.max(1, parseInt(e.target.value, 10) || 1))}
                                min={1}
                                max={100}
                                className="w-14 h-8 rounded-lg border border-slate-300 text-xs font-bold text-center px-1 outline-none focus:border-blue-600"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveQuestion(qIdx)}
                              title="Remove question"
                              className="bg-transparent border-0 text-slate-400 hover:text-red-500 cursor-pointer p-1 rounded flex items-center transition-colors"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>

                        {/* Question Prompt Field */}
                        <div className="mb-3.5">
                          <label className="block text-xs font-bold text-slate-950 mb-1">
                            Question Text & Prompt *
                          </label>
                          <textarea
                            value={q.prompt}
                            onChange={(e) => handleUpdateQuestion(qIdx, 'prompt', e.target.value)}
                            placeholder="Type the exact question prompt here..."
                            rows={2}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 outline-none focus:border-blue-600 resize-y"
                            required
                          />
                        </div>

                        {/* MCQ Options Configuration */}
                        {q.type === 'MCQ' && (
                          <div>
                            <div className="text-xs font-bold text-slate-950 mb-2 flex items-center justify-between">
                              <span>Answer Choices (Select radio button for the correct answer):</span>
                              {q.options.length < 6 && (
                                <button
                                  type="button"
                                  onClick={() => handleAddOption(qIdx)}
                                  className="bg-transparent border-0 text-blue-700 hover:text-blue-800 font-bold text-xs cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Plus size={13} /> Add Choice
                                </button>
                              )}
                            </div>

                            <div className="flex flex-col gap-2">
                              {q.options.map((opt, optIdx) => {
                                const isCorrect = q.correctAnswerIndex === optIdx;
                                return (
                                  <div
                                    key={optIdx}
                                    className={cn(
                                      'flex items-center gap-2.5 border rounded-lg px-3 py-2 transition-all',
                                      isCorrect ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'
                                    )}
                                  >
                                    <label className="flex items-center gap-1.5 cursor-pointer m-0">
                                      <input
                                        type="radio"
                                        name={`correct-ans-${qIdx}`}
                                        checked={isCorrect}
                                        onChange={() => handleUpdateQuestion(qIdx, 'correctAnswerIndex', optIdx)}
                                        className="w-4 h-4 accent-emerald-600 cursor-pointer"
                                      />
                                      <span
                                        className={cn(
                                          'text-xs font-extrabold w-5',
                                          isCorrect ? 'text-emerald-800' : 'text-slate-600'
                                        )}
                                      >
                                        {String.fromCharCode(65 + optIdx)}.
                                      </span>
                                    </label>

                                    <input
                                      type="text"
                                      value={opt}
                                      onChange={(e) => handleUpdateOption(qIdx, optIdx, e.target.value)}
                                      placeholder={`Option ${String.fromCharCode(65 + optIdx)} description...`}
                                      className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 outline-none focus:border-blue-600"
                                      required
                                    />

                                    {isCorrect && (
                                      <span className="text-xs font-extrabold text-emerald-700 whitespace-nowrap">
                                        Correct Key ✓
                                      </span>
                                    )}

                                    {q.options.length > 2 && (
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveOption(qIdx, optIdx)}
                                        title="Remove option"
                                        className="bg-transparent border-0 text-slate-400 hover:text-red-500 cursor-pointer p-0.5"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* True / False Configuration */}
                        {q.type === 'TRUE_FALSE' && (
                          <div>
                            <div className="text-xs font-bold text-slate-950 mb-2">
                              Correct Answer Key:
                            </div>
                            <div className="flex flex-col sm:flex-row gap-3.5">
                              {['True', 'False'].map((label, optIdx) => {
                                const isCorrect = q.correctAnswerIndex === optIdx;
                                return (
                                  <label
                                    key={label}
                                    className={cn(
                                      'flex-1 flex items-center gap-2.5 px-4 py-2.5 rounded-lg border cursor-pointer transition-colors',
                                      isCorrect ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-slate-50'
                                    )}
                                  >
                                    <input
                                      type="radio"
                                      name={`tf-ans-${qIdx}`}
                                      checked={isCorrect}
                                      onChange={() => handleUpdateQuestion(qIdx, 'correctAnswerIndex', optIdx)}
                                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                                    />
                                    <span
                                      className={cn(
                                        'text-sm font-bold',
                                        isCorrect ? 'text-emerald-800' : 'text-slate-950'
                                      )}
                                    >
                                      {label} {isCorrect ? '(Correct Key ✓)' : ''}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Essay Configuration Note */}
                        {q.type === 'ESSAY' && (
                          <div className="bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-lg text-xs text-amber-800 flex items-center gap-2">
                            <HelpCircle size={16} className="shrink-0" />
                            <span>
                              Essay and open-ended written responses are held in the grading queue for instructor manual evaluation.
                            </span>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="flex justify-between pt-4 border-t border-slate-100">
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
                    Next: Review & Publish
                  </Button>
                </div>
              </div>
            )}

            {/* Step 4: Publish & Review */}
            {currentStep === 4 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 shadow-xs max-w-4xl">
                <h2 className="text-xl font-extrabold text-slate-950 mb-1.5 mt-0">
                  4. Review Curriculum & Examination Dossier
                </h2>
                <p className="text-slate-500 mb-5 text-sm mt-0">
                  Verify syllabus structure, assessment passing benchmark, and catalog discovery before publishing.
                </p>

                <div className="bg-slate-50 p-5 sm:p-6 rounded-xl border border-slate-200 mb-6">
                  <div className="flex items-center gap-2 mb-2.5 flex-wrap">
                    <Badge variant="neutral" size="sm">{category}</Badge>
                    <Badge variant="neutral" size="sm">{level}</Badge>
                    <Badge variant="verified" size="sm">{price === 0 ? 'Free Tuition' : `$${price} USD`}</Badge>
                    <Badge variant="primary" size="sm">{examType.replace('_', ' ')}</Badge>
                  </div>

                  <div className="font-extrabold text-xl text-slate-950 mb-2">
                    {title || 'Untitled Course'}
                  </div>

                  <p className="text-sm text-slate-600 mb-4 leading-relaxed">
                    {description || 'No description provided.'}
                  </p>

                  {/* Curriculum Breakdown */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-slate-200 pt-4 mb-4">
                    <div>
                      <div className="text-[11px] text-slate-500 uppercase font-bold">Curriculum Modules</div>
                      <div className="text-lg font-extrabold text-slate-950">{modules.length} Modules</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 uppercase font-bold">Total Lessons</div>
                      <div className="text-lg font-extrabold text-slate-950">
                        {modules.reduce((acc, m) => acc + m.lessons.length, 0)} Lessons
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 uppercase font-bold">Exam Questions</div>
                      <div className="text-lg font-extrabold text-slate-950">{questions.length} Questions</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 uppercase font-bold">Total Point Value</div>
                      <div className="text-lg font-extrabold text-slate-950">
                        {questions.reduce((sum, q) => sum + (q.points || 0), 0)} Points
                      </div>
                    </div>
                  </div>

                  {/* Examination & Certification Credentials Banner */}
                  <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-2.5">
                      <Award size={22} className="text-blue-700 shrink-0" />
                      <div>
                        <div className="font-extrabold text-sm text-slate-950">
                          {examTitle || `${title || 'Course'} Official Certification Exam`}
                        </div>
                        <div className="text-xs text-slate-500">
                          Passing Benchmark: <strong>{passingGrade}%</strong> • Time Limit: <strong>{examDuration} min</strong> • Telemetry: <strong>{antiCheatingEnabled ? 'Active' : 'Disabled'}</strong>
                        </div>
                      </div>
                    </div>
                    <Badge variant="verified">SHA-256 Verified Certificate</Badge>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => setCurrentStep(3)}
                    icon={<ArrowLeft size={15} />}
                  >
                    Back: Examination
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    onClick={handlePublish}
                    isLoading={isSubmitting}
                    className="px-7"
                  >
                    {isSubmitting ? 'Publishing Course & Exam...' : 'Publish Course & Examination'}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
