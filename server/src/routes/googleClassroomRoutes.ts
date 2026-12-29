import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { emptyBodySchema, googleImportCourseSchema } from '../validation/schemas';
import { repo } from '../data/dbRepository';
import { cacheService } from '../cache/cacheService';
import { eventBus } from '../events/eventBus';
import { ICourse } from '../types';
import {
  GoogleConnectionRequiredError,
  GoogleIntegrationNotConfiguredError,
  buildGoogleAuthUrl,
  disconnectGoogleAccount,
  exchangeGoogleCodeAndStore,
  fetchGoogleClassroomCourseDetail,
  fetchGoogleClassroomCourses,
  getGoogleConnectionInfo,
  isGoogleClassroomConfigured,
  verifyOAuthState,
} from '../services/googleClassroomService';

const router = Router();

async function isGoogleClassroomEnabledForUser(req: AuthRequest): Promise<boolean> {
  const tenantId = req.user?.institutionId;
  if (!tenantId) return true;
  const tenant = await repo.getTenantById(tenantId).catch(() => null);
  const features = tenant?.settings?.enabledFeatures;
  if (Array.isArray(features) && features.length > 0 && !features.includes('GOOGLE_CLASSROOM')) {
    return false;
  }
  return true;
}

// GET /api/integrations/google/status - Check Google Classroom OAuth configuration & user connection
router.get('/status', requireAuth, async (req: AuthRequest, res: Response) => {
  const configured = isGoogleClassroomConfigured();
  const userId = req.user?.id || '';
  const connection = userId ? await getGoogleConnectionInfo(userId) : { connected: false };
  res.json({
    configured,
    connected: connection.connected,
    email: connection.email,
    connectedAt: connection.connectedAt,
  });
});

// GET /api/integrations/google/auth-url - Generate signed Google Classroom OAuth consent URL
router.get(
  '/auth-url',
  requireAuth,
  requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!(await isGoogleClassroomEnabledForUser(req))) {
        res.status(403).json({ message: 'Google Classroom sync is disabled by your institution feature settings.' });
        return;
      }
      const authUrl = buildGoogleAuthUrl({
        userId: req.user!.id,
        tenantId: req.user?.institutionId || null,
      });
      res.json({ authUrl });
    } catch (err: any) {
      if (err instanceof GoogleIntegrationNotConfiguredError || err?.code === 'GOOGLE_CLASSROOM_NOT_CONFIGURED') {
        res.status(503).json({
          error: 'GOOGLE_CLASSROOM_NOT_CONFIGURED',
          message: err.message,
        });
        return;
      }
      res.status(500).json({ message: 'Unable to initiate Google Classroom OAuth', error: err.message });
    }
  }
);

// GET /api/integrations/google/callback - Handle Google OAuth redirect cleanly
router.get('/callback', async (req: Request, res: Response) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

  if (oauthError) {
    res.status(400).send(`Google Classroom authorization declined: ${oauthError}`);
    return;
  }

  const verifiedState = verifyOAuthState(state);
  if (!verifiedState || !code) {
    res.status(400).json({ message: 'Invalid or expired OAuth state/code' });
    return;
  }

  try {
    await exchangeGoogleCodeAndStore(code, verifiedState.userId, verifiedState.tenantId);
    const redirectBase = (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',')[0].trim();
    res.redirect(`${redirectBase}/courses?googleConnected=true`);
  } catch (err: any) {
    res.status(500).json({ message: 'Google Classroom OAuth callback failed', error: err.message });
  }
});

// POST /api/integrations/google/disconnect - Revoke local stored Google Classroom tokens
router.post('/disconnect', requireAuth, validateBody(emptyBodySchema), async (req: AuthRequest, res: Response) => {
  await disconnectGoogleAccount(req.user!.id);
  res.json({ message: 'Google Classroom disconnected', connected: false });
});

// GET /api/integrations/google/courses - Fetch instructor's Google Classroom courses
router.get(
  '/courses',
  requireAuth,
  requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!(await isGoogleClassroomEnabledForUser(req))) {
        res.status(403).json({ message: 'Google Classroom sync is disabled by your institution feature settings.' });
        return;
      }
      const courses = await fetchGoogleClassroomCourses(req.user!.id);
      res.json({ courses });
    } catch (err: any) {
      if (err instanceof GoogleIntegrationNotConfiguredError || err?.code === 'GOOGLE_CLASSROOM_NOT_CONFIGURED') {
        res.status(503).json({ error: 'GOOGLE_CLASSROOM_NOT_CONFIGURED', message: err.message });
        return;
      }
      if (err instanceof GoogleConnectionRequiredError || err?.code === 'GOOGLE_NOT_CONNECTED') {
        res.status(401).json({ error: 'GOOGLE_NOT_CONNECTED', message: err.message });
        return;
      }
      res.status(502).json({ message: 'Failed to retrieve Google Classroom courses', error: err.message });
    }
  }
);

// POST /api/integrations/google/import-course - Import Classroom syllabus & coursework into EduSphere
router.post(
  '/import-course',
  requireAuth,
  requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'),
  validateBody(googleImportCourseSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!(await isGoogleClassroomEnabledForUser(req))) {
        res.status(403).json({ message: 'Google Classroom sync is disabled by your institution feature settings.' });
        return;
      }
      const { classroomId, category, level, passingScorePct } = req.body;
      const { course: gcCourse, courseWork } = await fetchGoogleClassroomCourseDetail(req.user!.id, classroomId);

      const tenantId = req.user?.institutionId || null;
      let institutionName = 'Independent Academy';
      if (tenantId) {
        const tenant = await repo.getTenantById(tenantId);
        if (tenant) institutionName = tenant.name;
      }

      const lessons = (courseWork.length > 0
        ? courseWork
        : [{ id: 'overview', title: `${gcCourse.name} Orientation`, description: gcCourse.description || 'Synced syllabus unit.' }]
      ).map((item: any, idx: number) => ({
        id: `gc-lesson-${idx + 1}-${uuidv4().slice(0, 6)}`,
        title: String(item.title || `Unit ${idx + 1}`).slice(0, 140),
        order: idx + 1,
        contentType: 'DOCUMENT' as const,
        durationMinutes: 15,
        contentUrl: item.alternateLink || gcCourse.alternateLink || '',
        body: String(item.description || `Imported from Google Classroom (${gcCourse.name}).`),
        isFreePreview: idx === 0,
      }));

      const title = String(gcCourse.name || 'Imported Google Classroom Course').slice(0, 140);
      const newCourse: ICourse = {
        id: `course-${uuidv4().slice(0, 8)}`,
        tenantId,
        institutionName,
        title,
        slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-${Date.now().toString().slice(-4)}`,
        tagline: String(gcCourse.section || gcCourse.descriptionHeading || 'Imported from Google Classroom').slice(0, 120),
        description: String(gcCourse.description || `Synchronized from Google Classroom course "${title}".`),
        category,
        level,
        durationHours: Math.max(1, Math.ceil(lessons.length * 0.5)),
        instructorId: req.user!.id,
        instructorName: req.user!.fullName,
        thumbnailUrl: '',
        visibility: 'PUBLIC',
        price: 0,
        priceMinor: 0,
        currency: 'USD',
        currencyMinorUnit: 2,
        rating: 0,
        ratingCount: 0,
        enrolledCount: 0,
        isPublished: false,
        approvalStatus: 'DRAFT',
        quarantined: false,
        quarantineReason: null,
        learningOutcomes: [`Master coursework imported from Google Classroom (${title})`],
        modules: [
          {
            id: `mod-${uuidv4().slice(0, 8)}`,
            title: 'Imported Google Classroom Syllabus',
            order: 1,
            lessons,
          },
        ],
        completionCriteria: {
          minimumPassingGradePct: passingScorePct,
        },
        createdAt: new Date().toISOString(),
      };

      await repo.createCourse(newCourse);
      await cacheService.invalidateByTag('courses:catalog');
      await cacheService.invalidateByTag('categories:public');
      eventBus.publish('COURSE_CREATED', newCourse.id, newCourse);

      res.status(201).json({
        message: `Imported "${newCourse.title}" with ${lessons.length} Google Classroom items.`,
        course: newCourse,
        importedCourseworkCount: courseWork.length,
      });
    } catch (err: any) {
      if (err instanceof GoogleIntegrationNotConfiguredError || err?.code === 'GOOGLE_CLASSROOM_NOT_CONFIGURED') {
        res.status(503).json({ error: 'GOOGLE_CLASSROOM_NOT_CONFIGURED', message: err.message });
        return;
      }
      if (err instanceof GoogleConnectionRequiredError || err?.code === 'GOOGLE_NOT_CONNECTED') {
        res.status(401).json({ error: 'GOOGLE_NOT_CONNECTED', message: err.message });
        return;
      }
      res.status(500).json({ message: 'Failed to import Google Classroom course', error: err.message });
    }
  }
);

export default router;
