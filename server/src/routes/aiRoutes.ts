import { Router, Response } from 'express';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { aiQuizGenerateSchema, aiTutorSchema } from '../validation/schemas';
import { repo } from '../data/dbRepository';
import {
  AiNotConfiguredError,
  askAiTutor,
  generateAiQuiz,
  getGeminiModelName,
  isAiConfigured,
} from '../services/aiService';

const router = Router();

// GET /api/ai/status - Check whether server-side Gemini AI is configured
router.get('/status', requireAuth, (_req: AuthRequest, res: Response) => {
  res.json({
    configured: isAiConfigured(),
    model: getGeminiModelName(),
  });
});

// POST /api/ai/tutor - Course-grounded Socratic AI tutor (strictly blocked outside learning views)
router.post('/tutor', requireAuth, validateBody(aiTutorSchema), async (req: AuthRequest, res: Response) => {
  try {
    if (!isAiConfigured()) {
      throw new AiNotConfiguredError();
    }

    const userId = req.user?.id || '';
    const role = req.user?.activeRole || 'STUDENT';
    const { courseId, lessonTitle, lessonContext, question, language, history } = req.body;

    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isPrivileged =
      (role === 'PLATFORM_ADMIN' && req.user?.globalRole === 'PLATFORM_SUPERADMIN') ||
      (role === 'INSTITUTION_ADMIN' && Boolean(req.user?.institutionId && req.user.institutionId === course.tenantId)) ||
      (role === 'INSTRUCTOR' && course.instructorId === userId);

    if (!isPrivileged) {
      const enrollments = await repo.getEnrollmentsByLearner(userId);
      const isEnrolled = enrollments.some(e => e.courseId === course.id);
      if (!isEnrolled) {
        res.status(403).json({
          message: 'Forbidden: Enroll in this course before accessing the course AI tutor.',
        });
        return;
      }
    }

    if (course.tenantId) {
      const tenant = await repo.getTenantById(course.tenantId).catch(() => null);
      if (tenant?.settings?.aiMonthlyTokenQuota === 0) {
        res.status(403).json({
          message: 'AI Tutor quota is disabled by institution policy.',
        });
        return;
      }
    }

    const result = await askAiTutor({
      courseTitle: course.title,
      lessonTitle,
      lessonContext,
      question,
      language,
      history,
    });

    res.json(result);
  } catch (err: any) {
    if (err instanceof AiNotConfiguredError || err?.code === 'AI_NOT_CONFIGURED') {
      res.status(503).json({
        error: 'AI_NOT_CONFIGURED',
        message: err.message,
      });
      return;
    }
    res.status(500).json({ message: 'AI tutor request failed', error: err.message });
  }
});

// POST /api/ai/generate-quiz - Instructor AI assessment question generator
router.post(
  '/generate-quiz',
  requireAuth,
  requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'),
  validateBody(aiQuizGenerateSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!isAiConfigured()) {
        throw new AiNotConfiguredError();
      }

      const { topic, sourceMaterial, level, count, includeTypes, language } = req.body;

      if (req.user?.institutionId) {
        const tenant = await repo.getTenantById(req.user.institutionId).catch(() => null);
        if (tenant?.settings?.aiMonthlyTokenQuota === 0) {
          res.status(403).json({
            message: 'AI generation is disabled by institution quota policy.',
          });
          return;
        }
      }

      const result = await generateAiQuiz({
        topic,
        sourceMaterial,
        level,
        count,
        includeTypes,
        language,
      });

      res.json(result);
    } catch (err: any) {
      if (err instanceof AiNotConfiguredError || err?.code === 'AI_NOT_CONFIGURED') {
        res.status(503).json({
          error: 'AI_NOT_CONFIGURED',
          message: err.message,
        });
        return;
      }
      res.status(500).json({ message: 'AI quiz generation failed', error: err.message });
    }
  }
);

export default router;
