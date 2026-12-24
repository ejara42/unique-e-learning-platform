import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { aiQuizGenerateSchema, aiTutorSchema } from '../validation/schemas';
import { repo } from '../data/dbRepository';
import { AiTokenUsageModel } from '../models';
import {
  AiNotConfiguredError,
  askAiTutor,
  generateAiQuiz,
  getGeminiModelName,
  isAiConfigured,
} from '../services/aiService';

const router = Router();
const inMemoryMonthlyAiUsage = new Map<string, number>();

function getCurrentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

async function checkTenantAiPolicy(
  tenantId: string | null | undefined,
  featureFlag: 'AI_TUTOR' | 'AI_QUIZ_GENERATOR',
  disabledMessage: string
): Promise<{ allowed: true } | { allowed: false; status: number; message: string }> {
  if (!tenantId) return { allowed: true };
  const tenant = await repo.getTenantById(tenantId).catch(() => null);
  const enabledFeatures = tenant?.settings?.enabledFeatures;
  if (Array.isArray(enabledFeatures) && enabledFeatures.length > 0 && !enabledFeatures.includes(featureFlag)) {
    return {
      allowed: false,
      status: 403,
      message: `${featureFlag === 'AI_TUTOR' ? 'AI Socratic Tutor' : 'AI Quiz Generator'} is disabled by institution feature policy.`,
    };
  }
  const quota = tenant?.settings?.aiMonthlyTokenQuota;
  if (quota === 0) {
    return { allowed: false, status: 403, message: disabledMessage };
  }
  if (typeof quota === 'number' && quota > 0) {
    const monthKey = getCurrentMonthKey();
    let used = inMemoryMonthlyAiUsage.get(`${tenantId}:${monthKey}`) || 0;
    if (repo.isMongoActive() && (mongoose.connection.readyState === 1 || Object.prototype.hasOwnProperty.call(AiTokenUsageModel, 'findOne'))) {
      const record: any = await AiTokenUsageModel.findOne({ tenantId, monthKey }).lean().catch(() => null);
      if (record && typeof record.tokensUsed === 'number') {
        used = record.tokensUsed;
      }
    }
    if (used >= quota) {
      return {
        allowed: false,
        status: 429,
        message: `Monthly institutional AI token quota exhausted (${used}/${quota}).`,
      };
    }
  }
  return { allowed: true };
}

async function recordTenantAiTokenUsage(tenantId: string | null | undefined, totalTokens?: number): Promise<void> {
  if (!tenantId || !totalTokens || totalTokens <= 0) return;
  const monthKey = getCurrentMonthKey();
  const cacheKey = `${tenantId}:${monthKey}`;
  inMemoryMonthlyAiUsage.set(cacheKey, (inMemoryMonthlyAiUsage.get(cacheKey) || 0) + totalTokens);

  if (repo.isMongoActive() && (mongoose.connection.readyState === 1 || Object.prototype.hasOwnProperty.call(AiTokenUsageModel, 'findOneAndUpdate'))) {
    await AiTokenUsageModel.findOneAndUpdate(
      { tenantId, monthKey },
      {
        $inc: { tokensUsed: totalTokens, requestCount: 1 },
        $set: { lastUpdatedAt: new Date().toISOString() },
      },
      { upsert: true, new: true }
    ).catch(() => undefined);
  }
}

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
      const isEnrolled = enrollments.some(
        e => e.courseId === course.id && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
      );
      if (!isEnrolled) {
        res.status(403).json({
          message: 'Forbidden: Enroll in this course before accessing the course AI tutor.',
        });
        return;
      }
    }

    const quotaCheck = await checkTenantAiPolicy(course.tenantId, 'AI_TUTOR', 'AI Tutor quota is disabled by institution policy.');
    if (!quotaCheck.allowed) {
      res.status(quotaCheck.status).json({ message: quotaCheck.message });
      return;
    }

    const result = await askAiTutor({
      courseTitle: course.title,
      lessonTitle,
      lessonContext,
      question,
      language,
      history,
    });

    await recordTenantAiTokenUsage(course.tenantId, result.tokenUsage?.totalTokens);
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

      const quotaCheck = await checkTenantAiPolicy(
        req.user?.institutionId,
        'AI_QUIZ_GENERATOR',
        'AI generation is disabled by institution quota policy.'
      );
      if (!quotaCheck.allowed) {
        res.status(quotaCheck.status).json({ message: quotaCheck.message });
        return;
      }

      const result = await generateAiQuiz({
        topic,
        sourceMaterial,
        level,
        count,
        includeTypes,
        language,
      });

      await recordTenantAiTokenUsage(req.user?.institutionId, result.tokenUsage?.totalTokens);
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
