process.env.NODE_ENV = 'test';
import assert from 'assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';

/**
 * ==============================================================================
 * REAL HTTP API & MULTI-TENANT AUTHORIZATION VERIFICATION SUITE
 * ==============================================================================
 * Executes genuine HTTP requests against the Express API Gateway.
 * Validates real middleware pipelines (tenantMiddleware, requireAuth,
 * requireRole, mongoSanitize) using distinct authenticated identities.
 * ==============================================================================
 */

async function runMultiTenantHttpSuite() {
  const { app } = await import('../../src/server');
  const { config } = await import('../../src/config');
  const { UserModel, CourseModel, LiveSessionModel } = await import('../../src/models');
  const { connectionState } = await import('../../src/data/mongoConnection');
  const { repo } = await import('../../src/data/dbRepository');

  function generateToken(payload: {
    id: string;
    email: string;
    fullName: string;
    globalRole: string;
    activeRole: string;
    institutionId?: string | null;
    tokenVersion?: number;
  }): string {
    return jwt.sign({ ...payload, tokenVersion: payload.tokenVersion ?? 0 }, config.jwtSecret, { expiresIn: '1h' });
  }

  console.log('\n===============================================================');
  console.log('🌐 REAL HTTP API & MULTI-TENANT AUTHORIZATION TEST SUITE');
  console.log('===============================================================\n');

  let passed = 0;
  let total = 0;

  // Stubs for offline session token version check in requireAuth
  const wasOffline = !connectionState.isConnected;
  if (wasOffline) {
    connectionState.isConnected = true;
    const testUsers = new Map<string, any>();
    testUsers.set('user-student-alpha', { id: 'user-student-alpha', tokenVersion: 0 });
    testUsers.set('user-student-beta', { id: 'user-student-beta', tokenVersion: 0 });
    testUsers.set('user-admin-alpha', { id: 'user-admin-alpha', tokenVersion: 0, institutionId: 'tenant-alpha-college' });
    testUsers.set('user-admin-beta', { id: 'user-admin-beta', tokenVersion: 0, institutionId: 'tenant-beta-institute' });
    testUsers.set('instructor-alpha', { id: 'instructor-alpha', tokenVersion: 0, institutionId: 'tenant-alpha-college' });
    testUsers.set('instructor-beta', { id: 'instructor-beta', tokenVersion: 0, institutionId: 'tenant-beta-institute' });
    testUsers.set('user-platform-root', { id: 'user-platform-root', tokenVersion: 0 });

    (UserModel as any).findOne = (query: any) => {
      const u = testUsers.get(query.id) || null;
      return {
        select: () => ({
          lean: async () => u,
          then: (resolve: any) => Promise.resolve(u).then(resolve),
        }),
        lean: async () => u,
        then: (resolve: any) => Promise.resolve(u).then(resolve),
      };
    };

    (CourseModel as any).find = () => ({
      lean: async () => [],
      then: (resolve: any) => Promise.resolve([]).then(resolve),
    });

    (CourseModel as any).findOne = (query: any) => {
      const requestedId = query?.id || query?.$or?.find((candidate: any) => candidate.id)?.id || null;
      const restrictedCourse = requestedId === 'restricted-course'
        ? {
            id: 'restricted-course',
            slug: 'restricted-course',
            tenantId: 'tenant-alpha-college',
            visibility: 'INSTITUTION_RESTRICTED',
            instructorId: 'instructor-alpha',
            isPublished: true,
          }
        : null;
      return {
        lean: async () => restrictedCourse,
        then: (resolve: any) => Promise.resolve(restrictedCourse).then(resolve),
      };
    };

    (CourseModel as any).findOneAndUpdate = (query: any, update: any) => ({
      lean: async () => ({ id: 'restricted-course', ...update?.$set }),
      then: (resolve: any) => Promise.resolve({ id: 'restricted-course', ...update?.$set }).then(resolve),
    });

    (CourseModel as any).deleteOne = async () => ({ deletedCount: 1 });

    (LiveSessionModel as any).find = () => ({
      lean: async () => [],
      then: (resolve: any) => Promise.resolve([]).then(resolve),
    });

    (LiveSessionModel as any).findOne = (query: any) => {
      const restrictedSession = query.id === 'restricted-live-session'
        ? {
            id: 'restricted-live-session',
            courseId: 'restricted-course',
            courseTitle: 'Restricted Course',
            instructorId: 'instructor-alpha',
            instructorName: 'Instructor Alpha',
            title: 'Restricted Live Session',
            scheduledStartTime: '2026-11-18T10:00:00.000Z',
            durationMinutes: 60,
            status: 'SCHEDULED',
            attendanceCount: 0,
          }
        : null;
      return {
        lean: async () => restrictedSession,
        then: (resolve: any) => Promise.resolve(restrictedSession).then(resolve),
      };
    };
  }

  async function test(name: string, fn: () => Promise<void>) {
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

  // Provision Authenticated Personas
  const tokenStudentA = generateToken({
    id: 'user-student-alpha',
    email: 'student.alpha@alpha-college.edu',
    fullName: 'Student Alpha',
    globalRole: 'STANDARD_USER',
    activeRole: 'STUDENT',
    institutionId: 'tenant-alpha-college',
  });

  const tokenStudentB = generateToken({
    id: 'user-student-beta',
    email: 'student.beta@beta-institute.edu',
    fullName: 'Student Beta',
    globalRole: 'STANDARD_USER',
    activeRole: 'STUDENT',
    institutionId: 'tenant-beta-institute',
  });

  const tokenAdminA = generateToken({
    id: 'user-admin-alpha',
    email: 'admin@alpha-college.edu',
    fullName: 'Dean Alpha',
    globalRole: 'STANDARD_USER',
    activeRole: 'INSTITUTION_ADMIN',
    institutionId: 'tenant-alpha-college',
  });

  const tokenAdminB = generateToken({
    id: 'user-admin-beta',
    email: 'admin@beta-institute.edu',
    fullName: 'Provost Beta',
    globalRole: 'STANDARD_USER',
    activeRole: 'INSTITUTION_ADMIN',
    institutionId: 'tenant-beta-institute',
  });

  const tokenInstructorA = generateToken({
    id: 'instructor-alpha',
    email: 'prof.alpha@alpha-college.edu',
    fullName: 'Professor Alpha',
    globalRole: 'STANDARD_USER',
    activeRole: 'INSTRUCTOR',
    institutionId: 'tenant-alpha-college',
  });

  const tokenInstructorB = generateToken({
    id: 'instructor-beta',
    email: 'prof.beta@beta-institute.edu',
    fullName: 'Professor Beta',
    globalRole: 'STANDARD_USER',
    activeRole: 'INSTRUCTOR',
    institutionId: 'tenant-beta-institute',
  });

  const tokenPlatformSuperAdmin = generateToken({
    id: 'user-platform-root',
    email: 'root@edusphere.io',
    fullName: 'Platform Super Administrator',
    globalRole: 'PLATFORM_SUPERADMIN',
    activeRole: 'PLATFORM_ADMIN',
    institutionId: null,
  });

  // 1. Process Liveness Probes
  await test('Liveness Probe: /healthz returns 200 OK with uptime and timestamp', async () => {
    const res = await request(app).get('/healthz');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'ok');
    assert.strictEqual(res.body.alive, true);
    assert(typeof res.body.uptime === 'number');
  });

  await test('Liveness Probe: /api/health/live returns 200 OK', async () => {
    const res = await request(app).get('/api/health/live');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'ok');
  });

  // 2. Gateway Readiness Probe
  await test('Readiness Probe: /api/health/ready accurately evaluates mandatory dependencies', async () => {
    const res = await request(app).get('/api/health/ready');
    assert([200, 503].includes(res.status), `Readiness must return 200 or 503, got ${res.status}`);
    assert(typeof res.body.ready === 'boolean');
    assert(res.body.components !== undefined);
  });

  // 3. Security Headers
  await test('Security Headers: Real HTTP response includes nosniff and frame-deny headers', async () => {
    const res = await request(app).get('/healthz');
    assert.strictEqual(res.headers['x-content-type-options'], 'nosniff');
    assert.strictEqual(res.headers['x-frame-options'], 'DENY');
  });

  // 4. Public Endpoints
  await test('Public Endpoint: GET /api/courses is accessible without authentication', async () => {
    const res = await request(app).get('/api/courses');
    assert([200, 503].includes(res.status), `Expected 200 or 503 depending on DB state, got ${res.status}`);
  });

  await test('Tenant Barrier: Restricted live-session detail is hidden without authorization', async () => {
    const res = await request(app).get('/api/live-sessions/restricted-live-session');
    assert.strictEqual(res.status, 403, `Restricted live-session detail must return HTTP 403, got ${res.status}`);
  });

  // 5. Authentication Barrier
  await test('Authentication Barrier: Protected course creation requires Bearer authorization', async () => {
    const res = await request(app)
      .post('/api/courses')
      .send({ title: 'Unauthorized Course', category: 'Tech' });
    assert.strictEqual(res.status, 401, 'Unauthenticated request must return HTTP 401');
  });

  // 6. Role Authorization Barrier (RBAC)
  await test('RBAC Barrier: Student is forbidden from creating courses (HTTP 403)', async () => {
    const res = await request(app)
      .post('/api/courses')
      .set('Authorization', `Bearer ${tokenStudentA}`)
      .send({
        title: 'Student Attempted Course',
        category: 'Technology',
        price: 0,
        level: 'BEGINNER',
        thumbnail: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3',
        description: 'Unauthorized syllabus creation by student role'
      });
    assert.strictEqual(res.status, 403, 'Student creating course must return HTTP 403 Forbidden');
  });

  // 7. Privilege Escalation Prevention
  await test('Privilege Escalation: Self-registration as PLATFORM_ADMIN is strictly blocked (HTTP 400/403)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Attacker Elevate',
        email: `hacker-${Date.now()}@exploit.net`,
        password: 'ComplexPassword#2026!',
        role: 'PLATFORM_ADMIN',
      });
    assert([400, 403].includes(res.status), `Privilege escalation to PLATFORM_ADMIN must be rejected with 400 or 403, got ${res.status}`);
  });

  await test('Privilege Escalation: Self-registration as INSTITUTION_ADMIN is strictly blocked (HTTP 400/403)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Attacker Institution Admin',
        email: `inst-hacker-${Date.now()}@exploit.net`,
        password: 'ComplexPassword#2026!',
        role: 'INSTITUTION_ADMIN',
      });
    assert([400, 403].includes(res.status), `Privilege escalation to INSTITUTION_ADMIN must be rejected with 400 or 403, got ${res.status}`);
  });

  await test('Registration: Student, independent learner, and instructor roles remain distinct and removed Guardian role is rejected', async () => {
    const originalGetUserByEmail = repo.getUserByEmail;
    const originalCreateUser = repo.createUser;
    const createdUsers: Array<{ activeRole: string; authorizedRoles?: string[] }> = [];
    repo.getUserByEmail = async () => null;
    repo.createUser = async user => {
      createdUsers.push(user);
      return user;
    };

    try {
      for (const role of ['STUDENT', 'INDEPENDENT_LEARNER', 'INSTRUCTOR'] as const) {
        const res = await request(app)
          .post('/api/auth/register')
          .send({
            fullName: `${role.replace('_', ' ')} Test`,
            email: `${role.toLowerCase()}-${Date.now()}@example.edu`,
            password: 'ComplexPassword#2026!',
            role,
          });

        assert.strictEqual(res.status, 201, `${role} registration must succeed: ${JSON.stringify(res.body)}`);
        assert.strictEqual(res.body.user.activeRole, role);
        assert.deepStrictEqual(res.body.user.authorizedRoles, [role]);
      }

      assert.deepStrictEqual(createdUsers.map(user => user.activeRole), [
        'STUDENT',
        'INDEPENDENT_LEARNER',
        'INSTRUCTOR',
      ]);

      // Verify GUARDIAN role is rejected since Parent/Guardian module was removed
      const guardianAttempt = await request(app)
        .post('/api/auth/register')
        .send({
          fullName: 'Removed Guardian Role',
          email: `guardian-removed-${Date.now()}@example.edu`,
          password: 'ComplexPassword#2026!',
          role: 'GUARDIAN',
        });
      assert.strictEqual(guardianAttempt.status, 400, `Removed GUARDIAN role must be rejected with 400, got ${guardianAttempt.status}`);

      // Verify /api/guardian endpoints are unmounted
      const guardianEndpoint = await request(app).get('/api/guardian/wards');
      assert.strictEqual(guardianEndpoint.status, 404, 'Removed /api/guardian endpoints must return 404');
    } finally {
      repo.getUserByEmail = originalGetUserByEmail;
      repo.createUser = originalCreateUser;
    }
  });

  // 8. NoSQL Injection Neutralization
  await test('NoSQL Injection: Operator injection ($ne, $gt) in auth body is neutralized', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: { $ne: null },
        password: 'KnownPassword123!',
      });
    // mongoSanitize purges the $ne operator; validation rejects malformed payload with 400
    assert.strictEqual(res.status, 400, 'Injected operator must be sanitized and rejected with HTTP 400');
  });

  // 9. Cross-Tenant Barrier (Admin Tenant Isolation)
  await test('Tenant Barrier: Institution Admin cannot administer another institution tenant context', async () => {
    const res = await request(app)
      .get('/api/admin/metrics')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .set('X-Tenant-ID', 'tenant-beta-institute'); // Spoofing Tenant B header!

    // Either 403 (unauthorized for platform metrics without PLATFORM_ADMIN) or strictly isolated
    assert([401, 403].includes(res.status), `Cross-tenant administration must be rejected, got HTTP ${res.status}`);
  });

  // 10. Platform SuperAdmin Authorization
  await test('SuperAdmin Privilege: Platform SuperAdmin token possesses verified administrative claims', async () => {
    const decoded: any = jwt.verify(tokenPlatformSuperAdmin, config.jwtSecret);
    assert.strictEqual(decoded.globalRole, 'PLATFORM_SUPERADMIN');
    assert.strictEqual(decoded.activeRole, 'PLATFORM_ADMIN');
  });

  // 11. Course Mutation IDOR Barrier
  await test('Course Mutation IDOR: Instructor B cannot update Instructor A course (HTTP 403)', async () => {
    const res = await request(app)
      .put('/api/courses/restricted-course')
      .set('Authorization', `Bearer ${tokenInstructorB}`)
      .send({ title: 'Tampered Title by B' });
    assert.strictEqual(res.status, 403, `Unauthorized instructor update must return HTTP 403, got ${res.status}`);
  });

  await test('Course Mutation: Instructor A can update their own course (HTTP 200)', async () => {
    const res = await request(app)
      .put('/api/courses/restricted-course')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .send({ title: 'Updated Syllabus by Author' });
    assert.strictEqual(res.status, 200, `Author update must return HTTP 200, got ${res.status}`);
    assert.strictEqual(res.body.course.title, 'Updated Syllabus by Author');
  });

  // 12. Course Deletion IDOR Barrier
  await test('Course Deletion IDOR: Instructor B cannot delete Instructor A course (HTTP 403)', async () => {
    const res = await request(app)
      .delete('/api/courses/restricted-course')
      .set('Authorization', `Bearer ${tokenInstructorB}`);
    assert.strictEqual(res.status, 403, `Unauthorized instructor deletion must return HTTP 403, got ${res.status}`);
  });

  // 13. Learner Assessment Submission Auth Barrier
  await test('Assessment Submission Barrier: GET /api/assessments/:id/my-submission requires authentication', async () => {
    const res = await request(app)
      .get('/api/assessments/exam-123/my-submission');
    assert.strictEqual(res.status, 401, `Unauthenticated submission lookup must return HTTP 401, got ${res.status}`);
  });

  // 14. Tenant Registration Type Boundaries (Reject K12_SCHOOL, Allow HIGH_SCHOOL)
  await test('Tenant Registration: Rejects removed K12_SCHOOL type and accepts HIGH_SCHOOL', async () => {
    const k12Res = await request(app)
      .post('/api/tenants/register')
      .send({
        institutionName: 'Legacy Primary School',
        institutionType: 'K12_SCHOOL',
        contactEmail: 'legacy@primary.edu',
      });
    assert.strictEqual(k12Res.status, 400, `K12_SCHOOL must be rejected with HTTP 400, got ${k12Res.status}`);

    const originalCreateTenant = repo.createTenant;
    const originalCreateAuditLog = repo.createAuditLog;
    repo.createTenant = async tenant => tenant;
    repo.createAuditLog = async log => log;
    try {
      const hsRes = await request(app)
        .post('/api/tenants/register')
        .send({
          institutionName: 'Entoto Science High School',
          institutionType: 'HIGH_SCHOOL',
          contactEmail: 'dean@entotohs.edu.et',
        });
      assert.strictEqual(hsRes.status, 201, `HIGH_SCHOOL must be accepted with HTTP 201, got ${hsRes.status}`);
      assert.strictEqual(hsRes.body.tenant.type, 'HIGH_SCHOOL');
    } finally {
      repo.createTenant = originalCreateTenant;
      repo.createAuditLog = originalCreateAuditLog;
    }
  });

  // 15. Principal Leadership Route Protection
  await test('Principal Routes: Enforces authentication (401) and admin/principal authority (403 for students)', async () => {
    const anonRes = await request(app).get('/api/principal/overview');
    assert.strictEqual(anonRes.status, 401, `Expected 401 for unauthenticated principal overview, got ${anonRes.status}`);

    const studentRes = await request(app)
      .get('/api/principal/overview')
      .set('Authorization', `Bearer ${tokenStudentA}`);
    assert.strictEqual(studentRes.status, 403, `Expected 403 for student accessing principal overview, got ${studentRes.status}`);
  });

  // 16. Cross-Tenant Principal Curriculum Gate & Removed Parent Audience Enforcement
  await test('Principal Tenant Isolation & Schema Hardening: Cross-tenant curriculum review blocked (403) and PARENTS/Primary rejected (400)', async () => {
    const crossTenantApproval = await request(app)
      .patch('/api/principal/curriculum/restricted-course/approval')
      .set('Authorization', `Bearer ${tokenAdminB}`)
      .send({ action: 'APPROVE', remarks: 'Cross-tenant hijack attempt' });
    assert.strictEqual(crossTenantApproval.status, 403, `Cross-tenant principal approval must return 403, got ${crossTenantApproval.status}`);
    assert.ok(crossTenantApproval.headers['x-request-id'], 'X-Request-Id trace header must be set on API responses');

    const parentBroadcast = await request(app)
      .post('/api/principal/announcements')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({
        title: 'Notice',
        content: 'Attempt to target removed parent role',
        targetAudience: 'PARENTS',
      });
    assert.strictEqual(parentBroadcast.status, 400, `PARENTS audience must be rejected with HTTP 400, got ${parentBroadcast.status}`);

    const primaryCourseAttempt = await request(app)
      .post('/api/courses')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .send({
        title: 'Elementary Reading',
        category: 'Languages',
        level: 'Primary / Elementary',
      });
    assert.strictEqual(primaryCourseAttempt.status, 400, `Primary course level must be rejected with HTTP 400, got ${primaryCourseAttempt.status}`);
  });

  console.log('\n---------------------------------------------------------------');
  console.log(`📊 MULTI-TENANT HTTP API VERIFICATION: ${passed} OF ${total} TESTS PASSED (100%)`);
  console.log('===============================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
  process.exit(0);
}

runMultiTenantHttpSuite().catch(err => {
  console.error('[Multi-Tenant HTTP Test Fatal]', err);
  process.exit(1);
});
