process.env.NODE_ENV = 'test';
import assert from 'assert';
import { Server } from 'http';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { connectionState } from '../src/data/mongoConnection';
import { AiTokenUsageModel } from '../src/models';
import { socketService } from '../src/services/socketService';

let passed = 0;
let total = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  total++;
  try {
    await fn();
    console.log(`  ✅ [PASS] ${total}. ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ❌ [FAIL] ${total}. ${name}`);
    console.error(`     Reason: ${err.message}`);
    throw err;
  }
}

function signToken(payload: Record<string, unknown>): string {
  return jwt.sign({ tokenVersion: 0, ...payload }, config.jwtSecret, { expiresIn: '1h' });
}

async function runPhase8Suite() {
  console.log('\n================================================================');
  console.log('🎙️ EDUSPHERE PHASE 8: LIVE CLASSROOMS, AI QUOTAS & SOCKET ROOMS');
  console.log('================================================================\n');

  const users = new Map<string, any>([
    [
      'learner-p8',
      {
        id: 'learner-p8',
        email: 'learner8@edusphere.edu',
        fullName: 'Learner Eight',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'refunded-learner-p8',
      {
        id: 'refunded-learner-p8',
        email: 'refunded8@edusphere.edu',
        fullName: 'Refunded Learner',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'inst-p8',
      {
        id: 'inst-p8',
        email: 'inst8@edusphere.edu',
        fullName: 'Prof. Stream',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'legacy-admin-p8',
      {
        id: 'legacy-admin-p8',
        email: 'legacy8@uni.edu',
        fullName: 'Legacy Tenant Admin',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTITUTION_ADMIN',
        authorizedRoles: ['LEARNER', 'INSTITUTION_ADMIN'],
        institutionId: 'tenant-legacy-8',
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'admin-p8',
      {
        id: 'admin-p8',
        email: 'admin8@edusphere.edu',
        fullName: 'Marketplace Admin',
        globalRole: 'PLATFORM_SUPERADMIN',
        activeRole: 'PLATFORM_ADMIN',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR', 'PLATFORM_ADMIN'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
  ]);

  const tokenLearner = signToken(users.get('learner-p8'));
  const tokenRefunded = signToken(users.get('refunded-learner-p8'));
  const tokenInstructor = signToken(users.get('inst-p8'));
  const tokenLegacyAdmin = signToken(users.get('legacy-admin-p8'));
  const tokenAdmin = signToken(users.get('admin-p8'));

  const aiUsageStore: Array<{ userId: string; monthKey: string; tokensUsed: number; requestCount: number }> = [];
  const liveSessions = new Map<string, any>([
    [
      'live-p8-1',
      {
        id: 'live-p8-1',
        courseId: 'course-p8-1',
        tenantId: 'tenant-legacy-8',
        courseTitle: 'Distributed Consensus Live',
        instructorId: 'inst-p8',
        instructorName: 'Prof. Stream',
        title: 'Raft Consensus Q&A',
        scheduledStartTime: new Date().toISOString(),
        durationMinutes: 60,
        status: 'LIVE',
        attendanceCount: 0,
      },
    ],
  ]);
  const course = {
    id: 'course-p8-1',
    tenantId: 'tenant-legacy-8',
    title: 'Distributed Consensus Live',
    instructorId: 'inst-p8',
    isPublished: true,
    visibility: 'PUBLIC',
    quarantined: false,
    modules: [],
  };
  const enrollmentsByUser: Record<string, any[]> = {
    'learner-p8': [
      { id: 'enr-p8-1', courseId: 'course-p8-1', learnerId: 'learner-p8', status: 'ACTIVE', enrolledAt: new Date().toISOString(), progressPercentage: 10, completedLessonIds: [] },
    ],
    'refunded-learner-p8': [
      {
        id: 'enr-p8-2',
        courseId: 'course-p8-1',
        learnerId: 'refunded-learner-p8',
        status: 'CANCELLED',
        refundedAt: new Date().toISOString(),
        enrolledAt: new Date().toISOString(),
        progressPercentage: 0,
        completedLessonIds: [],
      },
    ],
  };

  const origConnected = connectionState.isConnected;
  const origGetTv = repo.getUserTokenVersion;
  const origGetAuth = repo.getUserAuthState;
  const origGetUser = repo.getUserById;
  const origGetCourse = repo.getCourseById;
  const origGetEnr = repo.getEnrollmentsByLearner;
  const origGetLive = repo.getLiveSessionById;
  const origUpdateLive = repo.updateLiveSession;
  const origCreateLive = repo.createLiveSession;
  const origGetTenant = repo.getTenantById;
  const origCreateAudit = repo.createAuditLog;
  const origAiFindOne = AiTokenUsageModel.findOne;
  const origAiFindUpdate = AiTokenUsageModel.findOneAndUpdate;
  const origGeminiKey = process.env.GEMINI_API_KEY;
  const origUserQuota = config.aiUserMonthlyTokenQuota;

  connectionState.isConnected = true;
  repo.getUserTokenVersion = async (id: string) => users.get(id)?.tokenVersion ?? 0;
  repo.getUserAuthState = async (id: string) => {
    const u = users.get(id);
    return u
      ? {
          id: u.id,
          globalRole: u.globalRole,
          activeRole: u.activeRole,
          authorizedRoles: u.authorizedRoles,
          accountStatus: u.accountStatus,
          tokenVersion: u.tokenVersion,
        }
      : null;
  };
  repo.getUserById = async (id: string) => users.get(id) || null;
  repo.getCourseById = async (id: string) => (id === 'course-p8-1' ? course : null);
  repo.getEnrollmentsByLearner = async (uid: string) => enrollmentsByUser[uid] || [];
  repo.getLiveSessionById = async (id: string) => liveSessions.get(id) || null;
  repo.updateLiveSession = async (id: string, updates: any) => {
    const cur = liveSessions.get(id);
    if (!cur) return null;
    const next = { ...cur, ...updates };
    liveSessions.set(id, next);
    return next;
  };
  repo.createLiveSession = async (s: any) => {
    liveSessions.set(s.id, { ...s });
    return s;
  };
  repo.getTenantById = async () => ({
    id: 'tenant-legacy-8',
    settings: { enabledFeatures: [], aiMonthlyTokenQuota: 0 },
  } as any);
  repo.createAuditLog = async (l: any) => l;

  (AiTokenUsageModel as any).findOne = (query: any) => ({
    lean: async () => aiUsageStore.find((r) => r.userId === query.userId && r.monthKey === query.monthKey) || null,
  });
  (AiTokenUsageModel as any).findOneAndUpdate = async (query: any, update: any) => {
    let row = aiUsageStore.find((r) => r.userId === query.userId && r.monthKey === query.monthKey);
    if (!row) {
      row = { userId: query.userId, monthKey: query.monthKey, tokensUsed: 0, requestCount: 0 };
      aiUsageStore.push(row);
    }
    if (update?.$inc) {
      row.tokensUsed += Number(update.$inc.tokensUsed || 0);
      row.requestCount += Number(update.$inc.requestCount || 0);
    }
    return row;
  };

  try {
    await test('Live routes drop tenant flags and INSTITUTION_ADMIN privileges while blocking refunded learners', async () => {
      // Active learner joins successfully despite legacy tenant enabledFeatures=[]
      const joinRes = await request(app)
        .post('/api/live-sessions/live-p8-1/join')
        .set('Authorization', `Bearer ${tokenLearner}`)
        .send({});
      assert.strictEqual(joinRes.status, 200);
      assert(joinRes.body.token, 'LiveKit token must be returned');
      assert.strictEqual(joinRes.body.participant.isHost, false);

      // Refunded learner is blocked (403)
      const refundedTokenRes = await request(app)
        .post('/api/live-sessions/live-p8-1/token')
        .set('Authorization', `Bearer ${tokenRefunded}`)
        .send({});
      assert.strictEqual(refundedTokenRes.status, 403);

      // Legacy INSTITUTION_ADMIN cannot hijack live session updates or recording
      const legacyPatch = await request(app)
        .patch('/api/live-sessions/live-p8-1')
        .set('Authorization', `Bearer ${tokenLegacyAdmin}`)
        .send({ title: 'Hijacked Live Title' });
      assert.strictEqual(legacyPatch.status, 403);

      const legacyRec = await request(app)
        .post('/api/live-sessions/live-p8-1/recording')
        .set('Authorization', `Bearer ${tokenLegacyAdmin}`)
        .send({ action: 'START' });
      assert.strictEqual(legacyRec.status, 403);

      // Course instructor mints host token and schedules decoupled live session (tenantId: null)
      const hostJoin = await request(app)
        .post('/api/live-sessions/live-p8-1/token')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .send({});
      assert.strictEqual(hostJoin.status, 200);
      assert.strictEqual(hostJoin.body.participant.isHost, true);

      const created = await request(app)
        .post('/api/live-sessions')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .send({
          courseId: 'course-p8-1',
          title: 'Week 2 Workshop',
          scheduledStartTime: new Date(Date.now() + 3600_000).toISOString(),
          durationMinutes: 45,
        });
      assert.strictEqual(created.status, 201);
      assert.strictEqual(created.body.session.tenantId, null);
    });

    await test('AI Tutor enforces userId+monthKey quota isolation, blocks refunded learners & blocks INSTITUTION_ADMIN quiz gen', async () => {
      process.env.GEMINI_API_KEY = 'phase8_dummy_gemini_key';

      // Refunded learner is blocked before quota checks
      const refTutor = await request(app)
        .post('/api/ai/tutor')
        .set('Authorization', `Bearer ${tokenRefunded}`)
        .send({ courseId: 'course-p8-1', question: 'Explain consensus safety?' });
      assert.strictEqual(refTutor.status, 403);

      // Legacy INSTITUTION_ADMIN blocked from instructor/admin AI quiz generation
      const legacyQuiz = await request(app)
        .post('/api/ai/generate-quiz')
        .set('Authorization', `Bearer ${tokenLegacyAdmin}`)
        .send({ topic: 'Raft Consensus', level: 'University Undergraduate', count: 2 });
      assert.strictEqual(legacyQuiz.status, 403);

      // Simulate exhausted monthly quota for learner-p8 only (userId-scoped, NOT tenant-scoped!)
      const monthKey = new Date().toISOString().slice(0, 7);
      aiUsageStore.push({ userId: 'learner-p8', monthKey, tokensUsed: 5000, requestCount: 12 });
      (config as any).aiUserMonthlyTokenQuota = 5000;

      const exhaustedRes = await request(app)
        .post('/api/ai/tutor')
        .set('Authorization', `Bearer ${tokenLearner}`)
        .send({ courseId: 'course-p8-1', question: 'Explain leader election?' });
      assert.strictEqual(exhaustedRes.status, 429);
      assert(exhaustedRes.body.message.includes('Monthly user AI token quota exhausted'));

      const usageRes = await request(app)
        .get('/api/ai/usage')
        .set('Authorization', `Bearer ${tokenLearner}`);
      assert.strictEqual(usageRes.status, 200);
      assert.strictEqual(usageRes.body.userId, 'learner-p8');
      assert.strictEqual(usageRes.body.tokensUsed, 5000);
      assert.strictEqual(usageRes.body.quota, 5000);

      // Instructor has 0 usage on own userId despite shared course legacy tenantId -> quota check passes!
      const instUsageRes = await request(app)
        .get('/api/ai/usage')
        .set('Authorization', `Bearer ${tokenInstructor}`);
      assert.strictEqual(instUsageRes.status, 200);
      assert.strictEqual(instUsageRes.body.tokensUsed, 0);
    });

    await test('Socket.IO aligns rooms to user:*, role:ADMIN, and classroom:* while rejecting tenant & host spoofing', async () => {
      const dummyServer = new Server();
      const io = socketService.initialize(dummyServer, ['http://localhost:5173']);
      const connHandler = io.listeners('connection')[0] as (socket: any) => void;

      const joinedRoomsByUser: Record<string, string[]> = { 'admin-p8': [], 'legacy-admin-p8': [] };
      const classroomErrors: string[] = [];

      const makeFakeSocket = (uid: string) => {
        const handlers: Record<string, Function> = {};
        return {
          id: `sock-${uid}`,
          data: { user: users.get(uid) },
          handlers,
          join: (room: string) => {
            if (!joinedRoomsByUser[uid]) joinedRoomsByUser[uid] = [];
            joinedRoomsByUser[uid].push(room);
          },
          leave: () => {},
          emit: (evt: string, payload: any) => {
            if (evt === 'classroom:error' && payload?.message) {
              classroomErrors.push(payload.message);
            }
          },
          to: () => ({ emit: () => {} }),
          on: (evt: string, cb: Function) => {
            handlers[evt] = cb;
          },
          disconnect: () => {},
        };
      };

      const adminSocket = makeFakeSocket('admin-p8');
      const legacySocket = makeFakeSocket('legacy-admin-p8');
      const refundedSocket = makeFakeSocket('refunded-learner-p8');

      connHandler(adminSocket);
      connHandler(legacySocket);
      connHandler(refundedSocket);

      assert(joinedRoomsByUser['admin-p8'].includes('user:admin-p8'));
      assert(joinedRoomsByUser['admin-p8'].includes('role:ADMIN'));
      assert(!joinedRoomsByUser['admin-p8'].some((r) => r.startsWith('tenant:')));

      assert(!joinedRoomsByUser['legacy-admin-p8'].includes('role:ADMIN'));
      assert(!joinedRoomsByUser['legacy-admin-p8'].some((r) => r.startsWith('tenant:')));

      await legacySocket.handlers['classroom:join']({ sessionId: 'live-p8-1' });
      await refundedSocket.handlers['classroom:join']({ sessionId: 'live-p8-1' });
      assert.strictEqual(classroomErrors.length, 2, 'Both legacy tenant admin and refunded learner must be rejected from classroom');

      io.close();
      dummyServer.close();
    });
  } finally {
    connectionState.isConnected = origConnected;
    repo.getUserTokenVersion = origGetTv;
    repo.getUserAuthState = origGetAuth;
    repo.getUserById = origGetUser;
    repo.getCourseById = origGetCourse;
    repo.getEnrollmentsByLearner = origGetEnr;
    repo.getLiveSessionById = origGetLive;
    repo.updateLiveSession = origUpdateLive;
    repo.createLiveSession = origCreateLive;
    repo.getTenantById = origGetTenant;
    repo.createAuditLog = origCreateAudit;
    (AiTokenUsageModel as any).findOne = origAiFindOne;
    (AiTokenUsageModel as any).findOneAndUpdate = origAiFindUpdate;
    if (origGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origGeminiKey;
    (config as any).aiUserMonthlyTokenQuota = origUserQuota;
  }

  console.log('\n----------------------------------------------------------------');
  console.log(`📊 PHASE 8 VERIFICATION RESULT: ${passed} OF ${total} TESTS PASSED`);
  console.log('----------------------------------------------------------------\n');
}

runPhase8Suite()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('[Phase 8 Test Fatal]', err);
    process.exit(1);
  });
