import crypto from 'crypto';
import http from 'http';
import express from 'express';
import cors from 'cors';
import { config } from './config';
import { tenantMiddleware } from './middleware/tenant';
import { connectMongoDB, disconnectMongoDB, connectionState } from './data/mongoConnection';
import { DatabaseUnavailableError } from './errors';
import { csrfProtection, requireAuth, requireRole, requireAdmin, AuthRequest } from './middleware/auth';
import authRoutes from './routes/authRoutes';
import notificationRoutes from './routes/notificationRoutes';
import aiRoutes from './routes/aiRoutes';
import googleClassroomRoutes from './routes/googleClassroomRoutes';
import { socketService } from './services/socketService';
import courseRoutes from './routes/courseRoutes';
import categoryRoutes from './routes/categoryRoutes';
import assessmentRoutes from './routes/assessmentRoutes';
import liveRoutes from './routes/liveRoutes';
import certificateRoutes from './routes/certificateRoutes';
import adminRoutes from './routes/adminRoutes';
import paymentRoutes from './routes/paymentRoutes';
import orderRoutes from './routes/orderRoutes';
import refundRoutes from './routes/refundRoutes';
import interoperabilityRoutes from './routes/interoperabilityRoutes';
import storageRoutes from './routes/storageRoutes';
import supportRoutes from './routes/supportRoutes';
import mediaRoutes from './routes/mediaRoutes';
import searchRoutes from './routes/searchRoutes';
import instructorRoutes from './routes/instructorRoutes';
import { transcodingService } from './services/transcodingService';
import { livekitService } from './services/livekitService';
import { storageService } from './services/storageService';
import { emailService } from './services/emailService';
import { mongoSanitize } from './middleware/mongoSanitize';
import { repo } from './data/dbRepository';
import { validateBody, validateParams, validateQuery } from './middleware/validate';
import { emptyQuerySchema, transcodeJobParamsSchema, transcodeLessonParamsSchema, transcodeRequestSchema } from './validation/schemas';

const app = express();

const authRequestWindowMs = 15 * 60 * 1000;
const apiRateWindowMs = 60 * 1000;

function canManageCourse(
  user: AuthRequest['user'],
  course: { instructorId: string; tenantId?: string | null },
): boolean {
  return Boolean(
    (user?.activeRole === 'PLATFORM_ADMIN' && user.globalRole === 'PLATFORM_SUPERADMIN') ||
    (user?.activeRole === 'INSTRUCTOR' && course.instructorId === user.id) ||
    (user?.activeRole === 'INSTITUTION_ADMIN' && user.institutionId && course.tenantId === user.institutionId)
  );
}

function resolveRateLimitClientIp(req: express.Request): string {
  const cfIp = typeof req.headers['cf-connecting-ip'] === 'string' ? req.headers['cf-connecting-ip'].trim() : '';
  if (cfIp) return cfIp;
  const trueClientIp = typeof req.headers['true-client-ip'] === 'string' ? req.headers['true-client-ip'].trim() : '';
  if (trueClientIp) return trueClientIp;
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function createWindowRateLimiter(
  windowMs: number,
  maxRequests: number,
  errorMessage: string,
  keyResolver?: (req: express.Request) => string
) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, value] of buckets.entries()) {
      if (value.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, windowMs);
  cleanupInterval.unref();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const bucketKey = keyResolver ? keyResolver(req) : resolveRateLimitClientIp(req);
    const now = Date.now();
    const existing = buckets.get(bucketKey);

    if (!existing || existing.resetAt <= now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - 1)));
      next();
      return;
    }

    existing.count += 1;
    const remaining = Math.max(0, maxRequests - existing.count);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (existing.count > maxRequests) {
      const retryAfterSecs = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSecs));
      res.status(429).json({ message: errorMessage, retryAfterSeconds: retryAfterSecs });
      return;
    }

    next();
  };
}

const SENSITIVE_CREDENTIAL_AUTH_PATHS = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/change-password',
]);

const authRateLimiter = createWindowRateLimiter(
  authRequestWindowMs,
  30,
  'Too many authentication requests. Please retry shortly.',
  (req) => {
    const ip = resolveRateLimitClientIp(req);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return email ? `${ip}:${req.path}:${email}` : `${ip}:${req.path}`;
  }
);

const authReadRateLimiter = createWindowRateLimiter(
  apiRateWindowMs,
  180,
  'Request rate threshold exceeded. Please pause briefly and try again.'
);

const apiMutationRateLimiter = createWindowRateLimiter(
  apiRateWindowMs,
  180,
  'Request rate threshold exceeded. Please pause briefly and try again.'
);

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  const incomingRequestId = typeof req.headers['x-request-id'] === 'string' && /^[A-Za-z0-9._-]{4,64}$/.test(req.headers['x-request-id'])
    ? req.headers['x-request-id']
    : `req-${crypto.randomUUID().slice(0, 12)}`;
  (req as any).requestId = incomingRequestId;
  res.setHeader('X-Request-Id', incomingRequestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https: wss:; media-src 'self' blob: https:; frame-src 'self' https:"
  );
  next();
});

// Browser access is limited to explicitly configured frontend origins.
const allowedOrigins = config.corsOrigin
  ? config.corsOrigin.split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean)
  : [];

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser requests (e.g. mobile apps, curl, server-to-server)
    if (!origin) return callback(null, true);

    // In development or test mode, allow all origins
    if (!config.isProduction) return callback(null, true);

    if (allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
      return callback(null, true);
    }

    const corsError: any = new Error(`CORS blocked: Origin ${origin} is not allowed`);
    corsError.statusCode = 403;
    callback(corsError);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Requested-With', 'X-Tenant-Slug', 'x-tenant-slug', 'x-tenant-id', 'X-Upload-Category'],
};

app.use(cors(corsOptions));

// Express JSON with raw body capture for cryptographic webhook signatures
app.use(express.json({
  limit: '1mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  }
}));

// NoSQL Injection Mitigation (OWASP A03:2021)
app.use(mongoSanitize);
app.use(csrfProtection);

app.use('/api/auth', (req, res, next) => {
  if (req.method === 'POST' && SENSITIVE_CREDENTIAL_AUTH_PATHS.has(req.path)) {
    authRateLimiter(req, res, next);
    return;
  }
  authReadRateLimiter(req, res, next);
});
app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' || req.path.startsWith('/auth')) {
    next();
    return;
  }
  apiMutationRateLimiter(req, res, next);
});
app.use(tenantMiddleware);

// ==============================================================================
// HEALTH & READINESS PROBES (Separated Liveness, Readiness & Telemetry)
// ==============================================================================

// 1. Process Liveness Probes: Verifies HTTP server is up and event loop is responsive
app.get(['/healthz', '/api/health/live'], (_req, res) => {
  res.status(200).json({
    status: 'ok',
    alive: true,
    service: 'edusphere-api',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// 2. Gateway Readiness Probe: Fails with HTTP 503 if mandatory dependencies are unavailable
app.get('/api/health/ready', (_req, res) => {
  const isDbReady = connectionState.isConnected;
  const isQueueReady = connectionState.isConnected;
  const isReady = isDbReady && isQueueReady;

  const statusCode = isReady ? 200 : 503;
  res.status(statusCode).json({
    ready: isReady,
    status: isReady ? 'READY' : 'NOT_READY',
    timestamp: new Date().toISOString(),
    components: {
      database: isDbReady ? 'READY' : 'UNAVAILABLE',
      queue: isQueueReady ? 'READY' : 'UNAVAILABLE',
    },
    ...(!isReady && {
      reason: !isDbReady ? 'Mandatory MongoDB persistence is disconnected.' : 'Queue persistence is unavailable.'
    })
  });
});

// 3. Granular Component Probes
app.get('/api/health/database', requireAuth, requireAdmin, (_req, res) => {
  if (connectionState.isConnected) {
    res.status(200).json({ status: 'READY', connected: true, database: connectionState.databaseName || 'edusphere' });
  } else {
    res.status(503).json({ status: 'UNAVAILABLE', connected: false, error: connectionState.error || 'Database connection dropped.' });
  }
});

app.get('/api/health/queue', requireAuth, requireAdmin, (_req, res) => {
  if (connectionState.isConnected) {
    res.status(200).json({ status: 'READY', provider: 'MongoDB Persistent FIFO Queue', ready: true });
  } else {
    res.status(503).json({ status: 'UNAVAILABLE', provider: 'MongoDB Persistent FIFO Queue', ready: false, reason: 'Database offline.' });
  }
});

app.get('/api/health/storage', requireAuth, requireAdmin, (_req, res) => {
  const storageTel = storageService.getTelemetry();
  res.status(storageTel.configured ? 200 : 200).json({
    status: storageTel.configured ? 'CONFIGURED' : 'UNCONFIGURED',
    telemetry: storageTel,
  });
});

app.get('/api/health/integrations', requireAuth, requireAdmin, async (_req, res) => {
  const livekitTelemetry = await livekitService.getTelemetry();
  const emailTelemetry = emailService.getTelemetry();
  res.status(200).json({
    liveKit: livekitTelemetry,
    transactionalEmail: emailTelemetry,
    stripe: {
      configured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY !== 'sk_test_edusphere_local_tests_only'),
      webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET && process.env.STRIPE_WEBHOOK_SECRET !== 'whsec_local_tests_only'),
    }
  });
});

// 4. Comprehensive Telemetry Endpoint
app.get('/api/health', requireAuth, requireAdmin, async (req, res) => {
  const livekitTelemetry = await livekitService.getTelemetry();
  const transcodingTelemetry = await transcodingService.getTelemetry();
  const storageTelemetry = storageService.getTelemetry();
  const emailTelemetry = emailService.getTelemetry();

  const isDbReady = connectionState.isConnected;
  const isReady = isDbReady;

  const status = isReady ? 'ONLINE' : 'DEGRADED';
  const statusCode = isReady ? 200 : 503;

  res.status(statusCode).json({
    status,
    ready: isReady,
    environment: config.nodeEnv,
    version: '1.0.0',
    service: 'EduSphere Enterprise API Gateway',
    timestamp: new Date().toISOString(),
    liveness: {
      alive: true,
      uptime: process.uptime(),
    },
    readiness: {
      overall: isReady,
      database: isDbReady ? 'READY' : 'DEGRADED',
      queue: isDbReady ? 'READY' : 'DEGRADED',
    },
    database: {
      provider: 'MongoDB 8.x / Mongoose ODM',
      connected: connectionState.isConnected,
      activeDatabase: connectionState.databaseName || 'UNAVAILABLE',
      error: connectionState.error,
    },
    multiTenancy: {
      mode: 'AsyncLocalStorage Logical Partitioning',
      activeContext: (req as any).tenant || null,
    },
    queue: {
      architecture: 'Persistent MongoDB FIFO Queue',
      status: isDbReady ? 'READY' : 'UNAVAILABLE',
    },
    mediaTranscoding: transcodingTelemetry,
    objectStorage: storageTelemetry,
    transactionalEmail: emailTelemetry,
    liveKit: livekitTelemetry,
  });
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/integrations/google', googleClassroomRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use('/api/live-sessions', liveRoutes);
app.use('/api/certificates', certificateRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/refunds', refundRoutes);
app.use('/api/interoperability', interoperabilityRoutes);
app.use('/api/storage', storageRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/instructors', instructorRoutes);

// Transcoding & HLS Streaming endpoints
app.post('/api/transcode/enqueue', requireAuth, requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'), validateBody(transcodeRequestSchema), async (req: AuthRequest, res) => {
  try {
    const { courseId, lessonId, sourceUrl } = req.body;
    const course = await repo.getCourseById(courseId);
    if (!course || !course.modules.some(module => module.lessons.some(lesson => lesson.id === lessonId))) {
      res.status(404).json({ message: 'Course lesson was not found' });
      return;
    }

    if (!canManageCourse(req.user, course)) {
      res.status(403).json({ message: 'Course ownership or offering-institution administration is required.' });
      return;
    }

    const job = await transcodingService.enqueueTranscodeJob(
      courseId,
      lessonId,
      sourceUrl,
      req.user?.institutionId || null
    );
    res.status(202).json({ message: 'Transcoding job queued into BullMQ runner', job });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to enqueue transcoding job', error: err.message });
  }
});

app.get(
  '/api/transcode/:jobId',
  requireAuth,
  requireRole('INSTRUCTOR', 'INSTITUTION_ADMIN', 'PLATFORM_ADMIN'),
  validateParams(transcodeJobParamsSchema),
  validateQuery(emptyQuerySchema),
  async (req: AuthRequest, res, next) => {
    try {
      const jobId = req.params.jobId;
      if (typeof jobId !== 'string') {
        res.status(400).json({ message: 'Invalid transcode job ID' });
        return;
      }

      const job = await transcodingService.getJobStatus(jobId);
      if (!job) {
        res.status(404).json({ message: 'Transcode job not found' });
        return;
      }

      const course = await repo.getCourseById(job.courseId);
      if (!course) {
        res.status(404).json({ message: 'Course not found' });
        return;
      }
      if (!canManageCourse(req.user, course)) {
        res.status(403).json({ message: 'Course ownership or offering-institution administration is required.' });
        return;
      }

      const {
        id,
        courseId,
        lessonId,
        status,
        progressPercentage,
        outputMasterPlaylist,
        renditions,
        createdAt,
        completedAt,
      } = job;
      res.json({
        job: {
          id,
          courseId,
          lessonId,
          status,
          progressPercentage,
          outputMasterPlaylist,
          renditions,
          createdAt,
          completedAt,
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

app.get('/api/transcode/hls/:courseId/:lessonId/master.m3u8', validateParams(transcodeLessonParamsSchema), validateQuery(emptyQuerySchema), (req, res) => {
  const { courseId, lessonId } = req.params;
  if (typeof courseId !== 'string' || typeof lessonId !== 'string') {
    res.status(400).json({ message: 'Invalid course or lesson ID' });
    return;
  }
  const manifest = transcodingService.generateHlsMasterManifest(courseId, lessonId);
  res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
  res.send(manifest);
});

app.use('/api', (_req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: 'Requested API endpoint was not found.',
  });
});

// Centralized Enterprise Error Handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (
    err instanceof DatabaseUnavailableError ||
    err?.name === 'DatabaseUnavailableError' ||
    err?.name === 'MongooseError' ||
    err?.name === 'MongoServerSelectionError' ||
    err?.name === 'MongoNetworkError' ||
    err?.name === 'MongoTimeoutError' ||
    (typeof err?.message === 'string' && (
      err.message.includes('buffering timed out') ||
      err.message.includes('Could not connect to any servers')
    ))
  ) {
    res.status(503).json({
      error: 'SERVICE_UNAVAILABLE',
      message: err.message || 'Database persistence is currently unavailable.',
    });
    return;
  }

  const statusCode = typeof err.statusCode === 'number' ? err.statusCode : 500;
  console.error('[EduSphere Server Error]', err);
  const isInternal = statusCode >= 500;
  res.status(statusCode).json({
    message: isInternal && config.isProduction ? 'Internal Server Error' : (err?.message || 'Internal Server Error'),
    error: isInternal && config.isProduction ? 'ServerError' : (err?.name || 'ServerError'),
  });
});

// Start Server and initialize MongoDB connection if not running in test mode
const server = http.createServer(app);
socketService.initialize(server, allowedOrigins);

if (process.env.NODE_ENV !== 'test') {
  server.listen(config.port, async () => {
    console.log(`=======================================================`);
    console.log(`🚀 EduSphere Backend API Server is active!`);
    console.log(`📡 URL: http://localhost:${config.port}`);
    console.log(`🛡️  Multi-Tenant Context: AsyncLocalStorage Active`);
    console.log(`=======================================================`);

    try {
      await connectMongoDB();

      // Automatically purge any legacy primary/elementary/Grades 1-8 courses from MongoDB
      try {
        const { purgePrimarySchoolCoursesFromDatabase } = await import('./services/primaryScopeCleanup');
        const purgeReport = await purgePrimarySchoolCoursesFromDatabase();
        if (purgeReport.deletedCourses > 0) {
          console.log(
            `🧹 [EduSphere Scope Cleanup] Removed ${purgeReport.deletedCourses} legacy primary-school course(s) from MongoDB (${purgeReport.deletedCourseIds.join(', ')}).`
          );
        }
      } catch (purgeErr: any) {
        console.warn('[EduSphere Scope Cleanup] Primary course cleanup warning:', purgeErr?.message);
      }

      // Initialize real-time MongoDB Change Streams for intelligent cache invalidation
      try {
        const { mongoChangeStreamWatcher } = await import('./cache/mongoChangeStreamWatcher');
        mongoChangeStreamWatcher.initialize();
      } catch { }

      // Initialize Decoupled Faceted Search Engine
      try {
        const { searchService } = await import('./search/searchService');
        await searchService.initialize();
      } catch { }

      // Initialize Decoupled Event Bus Subscribers
      try {
        const { registerAllSubscribers } = await import('./events/subscribers');
        registerAllSubscribers();
      } catch (subErr: any) {
        console.warn('[EventBus] Subscriber registration warning:', subErr?.message);
      }

      // Automated Platform Admin provisioning on deployment if configured in Environment
      if (process.env.INITIAL_ADMIN_EMAIL && process.env.INITIAL_ADMIN_PASSWORD) {
        try {
          const { bootstrapPlatformAdmin } = await import('./scripts/bootstrapAdmin');
          await bootstrapPlatformAdmin({
            email: process.env.INITIAL_ADMIN_EMAIL,
            password: process.env.INITIAL_ADMIN_PASSWORD,
            fullName: process.env.INITIAL_ADMIN_NAME || 'Platform Administrator',
            preserveConnection: true,
          });
        } catch (adminBootstrapErr: any) {
          console.error('[EduSphere Admin Bootstrap Error]', adminBootstrapErr?.message || adminBootstrapErr);
        }
      }
    } catch (err: any) {
      if (config.isProduction) {
        console.error('[FATAL] Process exiting due to production database connection failure.');
        process.exit(1);
      }
    }
  });

  // Graceful process termination (SIGINT for local dev, SIGTERM for cloud orchestrators like Render/Kubernetes)
  const handleGracefulShutdown = async (signal: string) => {
    console.log(`\n[EduSphere] Received ${signal}. Shutting down gracefully...`);
    try {
      const { mongoChangeStreamWatcher } = await import('./cache/mongoChangeStreamWatcher');
      mongoChangeStreamWatcher.stop();
    } catch { }
    try {
      await disconnectMongoDB();
    } catch (err: any) {
      console.error('[EduSphere] Error disconnecting MongoDB during shutdown:', err?.message || err);
    }
    server?.close(() => {
      console.log('[EduSphere] HTTP server closed cleanly.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));
}

export { app, server };
