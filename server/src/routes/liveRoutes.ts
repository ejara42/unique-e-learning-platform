import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { repo } from '../data/dbRepository';
import { livekitService } from '../services/livekitService';
import { optionalAuth, requireAuth, requireRole, isAdminRole, AuthRequest } from '../middleware/auth';
import { ILiveSession } from '../types';
import { isDisallowedPrimaryCourse } from '../services/primaryScopeCleanup';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import {
  createLiveSessionSchema,
  emptyBodySchema,
  identifierParamsSchema,
  liveRecordingSchema,
  liveSessionQuerySchema,
  updateLiveSessionSchema,
} from '../validation/schemas';

const router = Router();

async function mayManageSession(session: ILiveSession, req: AuthRequest): Promise<boolean> {
  const user = req.user;
  if (!user) return false;
  if (isAdminRole(user.activeRole) && user.globalRole === 'PLATFORM_SUPERADMIN') return true;
  if (user.activeRole === 'INSTRUCTOR') {
    if (session.instructorId !== user.id) return false;
    const course = await repo.getCourseById(session.courseId).catch(() => null);
    if (course && course.instructorId && course.instructorId !== user.id) return false;
    return true;
  }
  return false;
}

async function mayJoinSession(session: ILiveSession, req: AuthRequest): Promise<boolean> {
  if (await mayManageSession(session, req)) return true;
  if (!req.user?.id) return false;
  const allowedParticipantRoles = ['LEARNER', 'STUDENT', 'INDEPENDENT_LEARNER', 'INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'];
  if (!allowedParticipantRoles.includes(req.user.activeRole)) return false;
  const enrollments = await repo.getEnrollmentsByLearner(req.user.id);
  return enrollments.some(enrollment =>
    enrollment.courseId === session.courseId &&
    ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(enrollment.status) &&
    !enrollment.refundedAt
  );
}

async function mayViewSession(session: ILiveSession, req: AuthRequest): Promise<boolean> {
  const course = await repo.getCourseById(session.courseId);
  if (!course) return false;

  if (course.visibility === 'PUBLIC' && course.isPublished && !course.quarantined) return true;
  if (!req.user) return false;
  if (isAdminRole(req.user.activeRole) && req.user.globalRole === 'PLATFORM_SUPERADMIN') return true;
  if (session.instructorId === req.user.id || course.instructorId === req.user.id) return true;

  if (req.user.id) {
    const enrollments = await repo.getEnrollmentsByLearner(req.user.id);
    return enrollments.some(enrollment =>
      enrollment.courseId === session.courseId &&
      ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(enrollment.status) &&
      !enrollment.refundedAt
    );
  }

  return false;
}

// GET /api/live-sessions - List live sessions
router.get('/', optionalAuth, validateQuery(liveSessionQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const { courseId, status } = req.query;
    let sessions = await repo.getLiveSessions();

    if (courseId) {
      sessions = sessions.filter(s => s.courseId === courseId);
    }
    if (status) {
      sessions = sessions.filter(s => s.status === (status as string).toUpperCase());
    }

    const visibleSessions: ILiveSession[] = [];
    for (const session of sessions) {
      if (await mayViewSession(session, req)) visibleSessions.push(session);
    }

    res.json({ sessions: visibleSessions });
  } catch (err: any) {
    res.status(500).json({ message: 'Error retrieving live sessions', error: err.message });
  }
});

// GET /api/live-sessions/:id - Get session details
router.get('/:id', optionalAuth, validateParams(identifierParamsSchema), async (req: AuthRequest, res: Response, next) => {
  try {
    const session = await repo.getLiveSessionById(req.params.id as string);
    if (!session) {
      res.status(404).json({ message: 'Live session not found' });
      return;
    }
    if (!await mayViewSession(session, req)) {
      res.status(403).json({ message: 'Live session is restricted to authorized course participants.' });
      return;
    }
    res.json({ session });
  } catch (err: any) {
    if (err?.name === 'DatabaseUnavailableError' || err?.statusCode === 503) {
      next(err);
      return;
    }
    res.status(500).json({ message: 'Error retrieving live session', error: err.message });
  }
});

// POST /api/live-sessions - Schedule live classroom session strictly scoped to course instructor or platform admin
router.post(
  '/',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'),
  validateBody(createLiveSessionSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const { courseId, title, scheduledStartTime, durationMinutes, status } = req.body;
      const course = await repo.getCourseById(courseId);
      if (!course || isDisallowedPrimaryCourse(course)) {
        res.status(404).json({ message: 'Target course not found.' });
        return;
      }

      const isPlatformAdmin =
        isAdminRole(req.user?.activeRole) && req.user?.globalRole === 'PLATFORM_SUPERADMIN';
      const isCourseAuthor = Boolean(req.user?.id && course.instructorId === req.user.id);

      if (!isPlatformAdmin && !isCourseAuthor) {
        res.status(403).json({
          message: 'Forbidden: You can only schedule live classroom sessions for courses you instruct.',
        });
        return;
      }

      const newSession: ILiveSession = {
        id: `live-${uuidv4().slice(0, 8)}`,
        courseId: course.id,
        tenantId: null,
        courseTitle: course.title,
        instructorId: course.instructorId || req.user?.id || '',
        instructorName: course.instructorName || req.user?.fullName || 'Faculty Instructor',
        title,
        scheduledStartTime,
        durationMinutes: Number(durationMinutes) || 60,
        status: status || 'SCHEDULED',
        attendanceCount: 0,
      };

      const created = await repo.createLiveSession(newSession);

      if (repo.isMongoActive() || Object.prototype.hasOwnProperty.call(repo, 'createAuditLog')) {
        await repo.createAuditLog({
          id: `log-${uuidv4().slice(0, 8)}`,
          tenantId: course.tenantId ?? null,
          actorId: req.user?.id || 'instructor',
          actorName: req.user?.fullName || 'Instructor',
          actorRole: req.user?.activeRole || 'INSTRUCTOR',
          action: 'LIVE_SESSION_CREATED',
          resourceType: 'LIVE_SESSION',
          resourceId: created.id,
          details: `Scheduled live classroom "${created.title}" for course "${course.title}".`,
          ipAddress: req.ip || '127.0.0.1',
          timestamp: new Date().toISOString(),
        }).catch(() => undefined);
      }

      res.status(201).json({
        message: 'Live classroom session scheduled successfully.',
        session: created,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to schedule live session', error: err.message });
    }
  }
);

// PATCH /api/live-sessions/:id - Update scheduled live session state or timing (Owner Instructor / Admin only)
router.patch(
  '/:id',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'),
  validateParams(identifierParamsSchema),
  validateBody(updateLiveSessionSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const session = await repo.getLiveSessionById(req.params.id as string);
      if (!session) {
        res.status(404).json({ message: 'Live session not found' });
        return;
      }

      if (!(await mayManageSession(session, req))) {
        res.status(403).json({ message: 'Forbidden: Only the course instructor or platform admin may update this session.' });
        return;
      }

      const updated = await repo.updateLiveSession(session.id, req.body);
      if (!updated) {
        res.status(404).json({ message: 'Live session not found' });
        return;
      }

      res.json({
        message: 'Live classroom session updated.',
        session: updated,
      });
    } catch (err: any) {
      res.status(500).json({ message: 'Failed to update live session', error: err.message });
    }
  }
);

// POST /api/live-sessions/:id/token - Request real-time LiveKit WebRTC access token
router.post('/:id/token', requireAuth, validateParams(identifierParamsSchema), validateBody(emptyBodySchema), async (req: AuthRequest, res: Response) => {
  try {
    const session = await repo.getLiveSessionById(req.params.id as string);
    if (!session) {
      res.status(404).json({ message: 'Live session not found' });
      return;
    }

    if (!await mayJoinSession(session, req)) {
      res.status(403).json({ message: 'Active course enrollment or session ownership is required.' });
      return;
    }

    if (!req.user?.id) {
      res.status(401).json({ message: 'Unauthorized: User identity required' });
      return;
    }

    const userId = req.user.id;
    const userName = req.user.fullName || 'Participant';
    const role = req.user?.activeRole || 'STUDENT';
    const isHost = req.user?.id === session.instructorId || (isAdminRole(role) && req.user?.globalRole === 'PLATFORM_SUPERADMIN');

    const roomToken = livekitService.generateToken({
      roomName: `room-${session.id}`,
      participantIdentity: userId,
      participantName: userName,
      role,
      isHost,
      metadata: {
        sessionId: session.id,
        courseTitle: session.courseTitle,
      },
    });

    res.json({
      message: 'LiveKit token successfully minted',
      ...roomToken,
      roomName: `room-${session.id}`,
      participant: {
        id: userId,
        name: userName,
        role,
        isHost,
      },
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to mint LiveKit token', error: err.message });
  }
});

// POST /api/live-sessions/:id/join - Join live room & get WebRTC token with attendance increment
router.post('/:id/join', requireAuth, validateParams(identifierParamsSchema), validateBody(emptyBodySchema), async (req: AuthRequest, res: Response) => {
  try {
    const session = await repo.getLiveSessionById(req.params.id as string);
    if (!session) {
      res.status(404).json({ message: 'Live session not found' });
      return;
    }

    if (!req.user?.id) {
      res.status(401).json({ message: 'Unauthorized: User identity required' });
      return;
    }

    if (!await mayJoinSession(session, req)) {
      res.status(403).json({ message: 'Active course enrollment or session ownership is required.' });
      return;
    }

    await repo.updateLiveSession(session.id, {
      attendanceCount: (session.attendanceCount || 0) + 1
    });

    const userId = req.user.id;
    const userName = req.user.fullName || 'Participant';
    const role = req.user?.activeRole || 'STUDENT';
    const isHost = req.user?.id === session.instructorId || (isAdminRole(role) && req.user?.globalRole === 'PLATFORM_SUPERADMIN');

    const livekitAuth = livekitService.generateToken({
      roomName: `room-${session.id}`,
      participantIdentity: userId,
      participantName: userName,
      role,
      isHost,
    });

    const course = await repo.getCourseById(session.courseId);
    const resolvedTenantId = (session as any).tenantId ?? course?.tenantId ?? null;

    // Record attendance telemetry in audit log
    await repo.createAuditLog({
      id: `log-${uuidv4().slice(0, 8)}`,
      tenantId: resolvedTenantId,
      actorId: userId,
      actorName: userName,
      actorRole: role,
      action: 'LIVE_CLASS_JOIN',
      resourceType: 'LIVE_SESSION',
      resourceId: session.id,
      details: `Joined session ${session.title}. Total attendance: ${session.attendanceCount}`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: new Date().toISOString(),
    });

    res.json({
      message: 'Authorized to enter live classroom via LiveKit WebRTC SFU',
      session,
      ...livekitAuth,
      participant: {
        id: userId,
        name: userName,
        role,
        isHost,
      },
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to join session', error: err.message });
  }
});

// POST /api/live-sessions/:id/recording - Toggle recording state (Instructor/Admin only)
router.post('/:id/recording', requireAuth, requireRole('INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN'), validateParams(identifierParamsSchema), validateBody(liveRecordingSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { action } = req.body; // 'START' | 'STOP'
    const session = await repo.getLiveSessionById(req.params.id as string);
    if (!session) {
      res.status(404).json({ message: 'Live session not found' });
      return;
    }

    if (!await mayManageSession(session, req)) {
      res.status(403).json({ message: 'Session ownership or platform administration is required.' });
      return;
    }

    const isStarting = action === 'START';
    const recordingUrl = isStarting ? `https://recordings.edusphere.io/${session.id}/master.m3u8` : undefined;
    const updatedSession = await repo.updateLiveSession(session.id, { recordingUrl }) || session;
    session.recordingUrl = updatedSession.recordingUrl;

    const course = await repo.getCourseById(session.courseId);
    const resolvedTenantId = (session as any).tenantId ?? course?.tenantId ?? null;

    await repo.createAuditLog({
      id: `log-${uuidv4().slice(0, 8)}`,
      tenantId: resolvedTenantId,
      actorId: req.user?.id || 'host',
      actorName: req.user?.fullName || 'Session Host',
      actorRole: req.user?.activeRole || 'INSTRUCTOR',
      action: `LIVE_RECORDING_${action}`,
      resourceType: 'LIVE_SESSION',
      resourceId: session.id,
      details: `Session recording ${isStarting ? 'started' : 'stopped'}. Target: ${session.recordingUrl || 'N/A'}`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: new Date().toISOString(),
    });

    res.json({
      message: `Live stream recording ${isStarting ? 'initiated' : 'stopped'} successfully.`,
      recordingActive: isStarting,
      recordingUrl: session.recordingUrl,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update recording state', error: err.message });
  }
});

export default router;
