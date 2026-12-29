import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole, isAdminRole, AuthRequest } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validate';
import { aiQuizGenerateSchema, aiTutorSchema, emptyQuerySchema } from '../validation/schemas';
import { repo } from '../data/dbRepository';
import { AiTokenUsageModel } from '../models';
import { config } from '../config';
import {
  AiNotConfiguredError,
  askAiTutor,
  generateAiQuiz,
  getGeminiModelName,
  isAiConfigured,
} from '../services/aiService';

const router = Router();
const inMemoryUserMonthlyAiUsage = new Map<string, { tokensUsed: number; requestCount: number }>();

function getCurrentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function getEffectiveUserQuota(): number | null {
  if (typeof config.aiUserMonthlyTokenQuota === 'number') {
    return config.aiUserMonthlyTokenQuota;
  }
  return null;
}

async function getUserMonthlyUsage(userId: string): Promise<{ monthKey: string; tokensUsed: number; requestCount: number }> {
  const monthKey = getCurrentMonthKey();
  const cached = inMemoryUserMonthlyAiUsage.get(`${userId}:${monthKey}`);
  let tokensUsed = cached?.tokensUsed || 0;
  let requestCount = cached?.requestCount || 0;

  if (
    repo.isMongoActive() &&
    (mongoose.connection.readyState === 1 || AiTokenUsageModel.findOne !== mongoose.Model.findOne)
  ) {
    const record: any = await AiTokenUsageModel.findOne({ userId, monthKey }).lean().catch(() => null);
    if (record && typeof record.tokensUsed === 'number') {
      tokensUsed = record.tokensUsed;
      requestCount = Number(record.requestCount || 0);
    }
  }
  return { monthKey, tokensUsed, requestCount };
}

async function checkUserAiQuota(
  userId: string
): Promise<{ allowed: true; quota: number | null; tokensUsed: number } | { allowed: false; status: number; message: string }> {
  const quota = getEffectiveUserQuota();
  const usage = await getUserMonthlyUsage(userId);
  if (quota === 0) {
    return {
      allowed: false,
      status: 403,
      message: 'AI Tutor and Quiz generation are disabled by platform quota policy.',
    };
  }
  if (typeof quota === 'number' && quota > 0 && usage.tokensUsed >= quota) {
    return {
      allowed: false,
      status: 429,
      message: `Monthly user AI token quota exhausted (${usage.tokensUsed}/${quota}).`,
    };
  }
  return { allowed: true, quota, tokensUsed: usage.tokensUsed };
}

async function recordUserAiTokenUsage(userId: string, totalTokens?: number): Promise<void> {
  if (!userId || !totalTokens || totalTokens <= 0) return;
  const monthKey = getCurrentMonthKey();
  const cacheKey = `${userId}:${monthKey}`;
  const prev = inMemoryUserMonthlyAiUsage.get(cacheKey) || { tokensUsed: 0, requestCount: 0 };
  inMemoryUserMonthlyAiUsage.set(cacheKey, {
    tokensUsed: prev.tokensUsed + totalTokens,
    requestCount: prev.requestCount + 1,
  });

  if (
    repo.isMongoActive() &&
    (mongoose.connection.readyState === 1 || AiTokenUsageModel.findOneAndUpdate !== mongoose.Model.findOneAndUpdate)
  ) {
    await AiTokenUsageModel.findOneAndUpdate(
      { userId, monthKey },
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

// GET /api/ai/usage - Current user's monthly AI token quota usage (decoupled from tenantId)
router.get('/usage', requireAuth, validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || '';
    const usage = await getUserMonthlyUsage(userId);
    res.json({
      userId,
      ...usage,
      quota: getEffectiveUserQuota(),
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to retrieve AI usage', error: err.message });
  }
});

// POST /api/ai/tutor - Course-grounded Socratic AI tutor (enrollment, course ownership, or ADMIN)
router.post('/tutor', requireAuth, validateBody(aiTutorSchema), async (req: AuthRequest, res: Response) => {
  try {
    if (!isAiConfigured()) {
      throw new AiNotConfiguredError();
    }

    const userId = req.user?.id || '';
    const role = req.user?.activeRole || 'LEARNER';
    const { courseId, lessonTitle, lessonContext, question, language, history } = req.body;

    const course = await repo.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const isPrivileged =
      (isAdminRole(role) && req.user?.globalRole === 'PLATFORM_SUPERADMIN') ||
      (role === 'INSTRUCTOR' && course.instructorId === userId);

    if (!isPrivileged) {
      const enrollments = await repo.getEnrollmentsByLearner(userId);
      const isEnrolled = enrollments.some(
        (e) =>
          e.courseId === course.id &&
          ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status) &&
          !e.refundedAt
      );
      if (!isEnrolled) {
        res.status(403).json({
          message: 'Forbidden: Enroll in this course before accessing the course AI tutor.',
        });
        return;
      }
    }

    const quotaCheck = await checkUserAiQuota(userId);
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

    await recordUserAiTokenUsage(userId, result.tokenUsage?.totalTokens);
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
  requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'),
  validateBody(aiQuizGenerateSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!isAiConfigured()) {
        throw new AiNotConfiguredError();
      }

      const userId = req.user?.id || '';
      const { topic, sourceMaterial, level, count, includeTypes, language } = req.body;

      const quotaCheck = await checkUserAiQuota(userId);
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

      await recordUserAiTokenUsage(userId, result.tokenUsage?.totalTokens);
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
