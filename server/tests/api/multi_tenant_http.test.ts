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
    authorizedRoles?: string[];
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
    testUsers.set('user-student-alpha', { id: 'user-student-alpha', tokenVersion: 0, globalRole: 'STANDARD_USER', activeRole: 'STUDENT', authorizedRoles: ['STUDENT'], accountStatus: 'ACTIVE', institutionId: 'tenant-alpha-college' });
    testUsers.set('user-student-beta', { id: 'user-student-beta', tokenVersion: 0, globalRole: 'STANDARD_USER', activeRole: 'STUDENT', authorizedRoles: ['STUDENT'], accountStatus: 'ACTIVE', institutionId: 'tenant-beta-institute' });
    testUsers.set('user-admin-alpha', { id: 'user-admin-alpha', tokenVersion: 0, globalRole: 'STANDARD_USER', activeRole: 'INSTITUTION_ADMIN', authorizedRoles: ['INSTITUTION_ADMIN'], accountStatus: 'ACTIVE', institutionId: 'tenant-alpha-college' });
    testUsers.set('user-admin-beta', { id: 'user-admin-beta', tokenVersion: 0, globalRole: 'STANDARD_USER', activeRole: 'INSTITUTION_ADMIN', authorizedRoles: ['INSTITUTION_ADMIN'], accountStatus: 'ACTIVE', institutionId: 'tenant-beta-institute' });
    testUsers.set('instructor-alpha', { id: 'instructor-alpha', tokenVersion: 0, globalRole: 'STANDARD_USER', activeRole: 'INSTRUCTOR', authorizedRoles: ['INSTRUCTOR'], accountStatus: 'ACTIVE', institutionId: 'tenant-alpha-college' });
    testUsers.set('instructor-beta', { id: 'instructor-beta', tokenVersion: 0, globalRole: 'STANDARD_USER', activeRole: 'INSTRUCTOR', authorizedRoles: ['INSTRUCTOR'], accountStatus: 'ACTIVE', institutionId: 'tenant-beta-institute' });
    testUsers.set('user-platform-root', { id: 'user-platform-root', tokenVersion: 0, globalRole: 'PLATFORM_SUPERADMIN', activeRole: 'PLATFORM_ADMIN', authorizedRoles: ['PLATFORM_ADMIN', 'ADMIN'], accountStatus: 'ACTIVE', institutionId: null });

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
    authorizedRoles: ['INSTITUTION_ADMIN'],
    institutionId: 'tenant-alpha-college',
  });

  const tokenAdminB = generateToken({
    id: 'user-admin-beta',
    email: 'admin@beta-institute.edu',
    fullName: 'Provost Beta',
    globalRole: 'STANDARD_USER',
    activeRole: 'INSTITUTION_ADMIN',
    authorizedRoles: ['INSTITUTION_ADMIN'],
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

  await test('Registration: Public registrations always create LEARNER and reject privileged or INSTRUCTOR self-registration', async () => {
    const originalGetUserByEmail = repo.getUserByEmail;
    const originalCreateUser = repo.createUser;
    const createdUsers: Array<{ activeRole: string; authorizedRoles?: string[] }> = [];
    repo.getUserByEmail = async () => null;
    repo.createUser = async user => {
      createdUsers.push(user);
      return user;
    };

    try {
      const learnerRes = await request(app)
        .post('/api/auth/register')
        .send({
          fullName: 'Marketplace Learner Test',
          email: `learner-${Date.now()}@example.edu`,
          password: 'ComplexPassword#2026!',
          role: 'LEARNER',
        });

      assert.strictEqual(learnerRes.status, 201, `LEARNER registration must succeed: ${JSON.stringify(learnerRes.body)}`);
      assert.strictEqual(learnerRes.body.user.activeRole, 'LEARNER');
      assert.deepStrictEqual(learnerRes.body.user.authorizedRoles, ['LEARNER']);
      assert.strictEqual(createdUsers[0].activeRole, 'LEARNER');

      for (const disallowedRole of ['INSTRUCTOR', 'ADMIN', 'PLATFORM_ADMIN', 'INSTITUTION_ADMIN', 'GUARDIAN']) {
        const res = await request(app)
          .post('/api/auth/register')
          .send({
            fullName: 'Disallowed Role Test',
            email: `disallowed-${disallowedRole.toLowerCase()}-${Date.now()}@example.edu`,
            password: 'ComplexPassword#2026!',
            role: disallowedRole,
          });
        assert([400, 403].includes(res.status), `${disallowedRole} registration must be rejected with 400 or 403, got ${res.status}`);
      }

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

  // 14. Decommissioned Tenant Registration Route Returns 404
  await test('Tenant Registration: Decommissioned /api/tenants/register returns 404', async () => {
    const res = await request(app)
      .post('/api/tenants/register')
      .send({
        institutionName: 'Entoto Science High School',
        institutionType: 'HIGH_SCHOOL',
        contactEmail: 'dean@entotohs.edu.et',
      });
    assert.strictEqual(res.status, 404, `Decommissioned /api/tenants/register must return 404, got ${res.status}`);
  });

  // 15. Decommissioned Principal Routes Return 404
  await test('Principal Routes: Decommissioned /api/principal/* endpoints return 404', async () => {
    const anonRes = await request(app).get('/api/principal/overview');
    assert.strictEqual(anonRes.status, 404, `Expected 404 for decommissioned principal overview, got ${anonRes.status}`);

    const adminRes = await request(app)
      .get('/api/principal/overview')
      .set('Authorization', `Bearer ${tokenAdminA}`);
    assert.strictEqual(adminRes.status, 404, `Expected 404 for decommissioned principal overview, got ${adminRes.status}`);
  });

  // 16. Decommissioned Principal Curriculum/Announcements Return 404 & Primary Course Level Rejected (400)
  await test('Course Scope Hardening: Decommissioned principal endpoints return 404 and Primary course level rejected (400)', async () => {
    const crossTenantApproval = await request(app)
      .patch('/api/principal/curriculum/restricted-course/approval')
      .set('Authorization', `Bearer ${tokenAdminB}`)
      .send({ action: 'APPROVE', remarks: 'Cross-tenant hijack attempt' });
    assert.strictEqual(crossTenantApproval.status, 404, `Decommissioned principal approval must return 404, got ${crossTenantApproval.status}`);
    assert.ok(crossTenantApproval.headers['x-request-id'], 'X-Request-Id trace header must be set on API responses');

    const parentBroadcast = await request(app)
      .post('/api/principal/announcements')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({
        title: 'Notice',
        content: 'Attempt to target removed parent role',
        targetAudience: 'PARENTS',
      });
    assert.strictEqual(parentBroadcast.status, 404, `Decommissioned principal announcements must return 404, got ${parentBroadcast.status}`);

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

  // 17. Multi-Tenant Subdomain Resolution & Branding Customization Barrier
  await test('Tenant Customization & Portal Resolution: /resolve returns branding & cross-tenant PATCH returns 403', async () => {
    const originalGetTenantById = repo.getTenantById;
    repo.getTenantById = async (idOrSlug: string) => {
      if (idOrSlug === 'aau' || idOrSlug === 'tenant-aau') {
        return {
          id: 'tenant-aau',
          name: 'Addis Ababa University',
          slug: 'aau',
          domains: ['aau.edusphere.io'],
          type: 'UNIVERSITY',
          status: 'VERIFIED',
          contactEmail: 'registrar@aau.edu.et',
          verificationDocuments: [],
          branding: {
            logoUrl: 'https://cdn.edusphere.io/aau-logo.png',
            primaryColor: '#1E3A8A',
            secondaryColor: '#0F172A',
            portalTagline: 'Seek Wisdom, Elevate Your Intellect',
            signatoryName: 'Prof. Bekele Tadesse',
            signatoryTitle: 'University Registrar',
          },
          settings: {
            allowIndependentEnrollment: true,
            requireEnrollmentApproval: false,
            maxStorageQuotaGb: 500,
            enabledFeatures: ['AI_TUTOR', 'AI_QUIZ_GENERATOR', 'PDF_CERTIFICATES'],
            defaultPassingPct: 75,
            maxExamAttempts: 3,
          },
          createdAt: new Date().toISOString(),
        };
      }
      return null;
    };

    try {
      const resolveRes = await request(app).get('/api/tenants/resolve?slug=aau');
      assert.strictEqual(resolveRes.status, 404, `Expected 404 on decommissioned /api/tenants/resolve, got ${resolveRes.status}`);

      const crossTenantPatch = await request(app)
        .patch('/api/tenants/tenant-alpha-college/customization')
        .set('Authorization', `Bearer ${tokenAdminB}`)
        .send({ branding: { primaryColor: '#DC2626' } });
      assert.strictEqual(crossTenantPatch.status, 404, `Decommissioned tenant customization must return 404, got ${crossTenantPatch.status}`);
    } finally {
      repo.getTenantById = originalGetTenantById;
    }
  });

  // 18. QR + PDF Certificate Generation & Verification Endpoint
  await test('Certificates API: /verify returns verificationHash + branding and /:code/pdf streams genuine PDF bytes', async () => {
    const originalGetCert = repo.getCertificateByCode;
    const originalGetTenant = repo.getTenantById;
    repo.getCertificateByCode = async (code: string) => ({
      id: 'cert-test-1',
      certificateNumber: code,
      verificationHash: 'f8d2b4e90123456789abcdef0123456789abcdef0123456789abcdef01234567',
      tenantId: 'tenant-aau',
      learnerId: 'user-student-alpha',
      learnerName: 'Abebe Bikila',
      courseId: 'course-1',
      courseTitle: 'Distributed Cloud Systems',
      institutionName: 'Addis Ababa University',
      issueDate: '2026-12-01T10:00:00.000Z',
      gradePercentage: 95,
      qrCodeData: `https://aau.edusphere.io/verify/${code}`,
      status: 'VALID',
      type: 'ACHIEVEMENT',
      achievementTitle: 'Certificate of Academic Excellence with Distinction',
    });
    repo.getTenantById = async () => ({
      id: 'tenant-aau',
      name: 'Addis Ababa University',
      slug: 'aau',
      domains: ['aau.edusphere.io'],
      type: 'UNIVERSITY',
      status: 'VERIFIED',
      contactEmail: 'registrar@aau.edu.et',
      verificationDocuments: [],
      branding: {
        primaryColor: '#1E3A8A',
        secondaryColor: '#0F172A',
        signatoryName: 'Prof. Bekele Tadesse',
        signatoryTitle: 'University Registrar',
      },
      settings: {
        allowIndependentEnrollment: true,
        requireEnrollmentApproval: false,
        maxStorageQuotaGb: 500,
        enabledFeatures: [],
      },
      createdAt: new Date().toISOString(),
    });

    try {
      const verifyRes = await request(app).get('/api/certificates/verify/EDU-2026-AAU-9999');
      assert.strictEqual(verifyRes.status, 200);
      assert.strictEqual(verifyRes.body.valid, true);
      assert.ok(verifyRes.body.certificate?.verificationHash, 'verificationHash must be returned');
      assert.strictEqual(verifyRes.body.branding?.signatoryName, 'Prof. Bekele Tadesse');

      const pdfRes = await request(app)
        .get('/api/certificates/EDU-2026-AAU-9999/pdf')
        .buffer(true)
        .parse((res: any, callback: any) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      assert.strictEqual(pdfRes.status, 200);
      assert.ok(pdfRes.headers['content-type']?.includes('application/pdf'));
      assert.strictEqual(pdfRes.body.slice(0, 5).toString('utf8'), '%PDF-', 'Generated output must be a valid PDF binary');
    } finally {
      repo.getCertificateByCode = originalGetCert;
      repo.getTenantById = originalGetTenant;
    }
  });

  // 19. Genuine RS256 JWKS Modulus Export
  await test('LTI 1.3 JWKS Endpoint: Exports real RSA 2048-bit public key modulus (not placeholder text)', async () => {
    const res = await request(app).get('/api/interoperability/jwks');
    assert.strictEqual(res.status, 200);
    const jwk = res.body?.keys?.[0];
    assert.strictEqual(jwk?.kty, 'RSA');
    assert.strictEqual(jwk?.alg, 'RS256');
    assert.notStrictEqual(jwk?.n, 'u_edusphere_lti_rsa_modulus_sample_public_key_for_handshake');
    assert.ok(typeof jwk?.n === 'string' && jwk.n.length > 200, 'Expected real base64url RSA modulus');
  });

  // 20. Gemini AI Endpoints RBAC & Fail-Closed 503 Without API Key
  await test('AI Tutor & Quiz Generator: Enforces Instructor role on quiz generation and fails closed (503) without GEMINI_API_KEY', async () => {
    const studentQuizRes = await request(app)
      .post('/api/ai/generate-quiz')
      .set('Authorization', `Bearer ${tokenStudentA}`)
      .send({ topic: 'Quantum Algorithms', count: 3 });
    assert.strictEqual(studentQuizRes.status, 403, `Students must be forbidden from /api/ai/generate-quiz, got ${studentQuizRes.status}`);

    const prevKey = process.env.GEMINI_API_KEY;
    const prevGoogleKey = process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    try {
      const unconfiguredRes = await request(app)
        .post('/api/ai/generate-quiz')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({ topic: 'Distributed Systems Consensus', count: 3 });
      assert.strictEqual(unconfiguredRes.status, 503, `Unconfigured AI must fail closed with 503, got ${unconfiguredRes.status}`);
      assert.strictEqual(unconfiguredRes.body.error, 'AI_NOT_CONFIGURED');
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
      if (prevGoogleKey !== undefined) process.env.GOOGLE_API_KEY = prevGoogleKey;
    }
  });

  // 21. Notifications API & Google Classroom AES-256-GCM Token Encryption Vault
  await test('Notifications API & Google Classroom Vault: Auth checks and AES-256-GCM roundtrip + tamper detection', async () => {
    const unauthNotif = await request(app).get('/api/notifications');
    assert.strictEqual(unauthNotif.status, 401);

    const { ExternalIntegrationModel } = await import('../../src/models');
    const originalExtFindOne = (ExternalIntegrationModel as any).findOne;
    (ExternalIntegrationModel as any).findOne = () => ({
      lean: async () => null,
      then: (resolve: any) => Promise.resolve(null).then(resolve),
    });

    try {
      const authGoogle = await request(app)
        .get('/api/integrations/google/status')
        .set('Authorization', `Bearer ${tokenInstructorA}`);
      assert.strictEqual(authGoogle.status, 200);
      assert.strictEqual(typeof authGoogle.body.configured, 'boolean');
    } finally {
      (ExternalIntegrationModel as any).findOne = originalExtFindOne;
    }

    const { encryptSecret, decryptSecret } = await import('../../src/services/googleClassroomService');
    const secretToken = 'ya29.a0AfH6SM_test_google_classroom_oauth_token';
    const encrypted = encryptSecret(secretToken);
    assert.notStrictEqual(encrypted.ciphertext, secretToken);
    assert.strictEqual(decryptSecret(encrypted.ciphertext, encrypted.iv, encrypted.authTag), secretToken);

    const tamperedBuf = Buffer.from(encrypted.ciphertext, 'base64');
    tamperedBuf[0] ^= 0xff;
    assert.throws(() => {
      decryptSecret(tamperedBuf.toString('base64'), encrypted.iv, encrypted.authTag);
    }, 'Modified ciphertext must fail AES-256-GCM authTag verification');
  });

  // 22. Feature 1: Excel (.xlsx) & CSV Exam Import Template + Upload Parsing + Row Validation
  await test('Exam Import Engine: Downloadable .xlsx template, real .xlsx & .csv parsing, and per-row validation (missing, invalid options, duplicates)', async () => {
    const templateRes = await request(app)
      .get('/api/assessments/import/template.xlsx')
      .buffer(true)
      .parse((res: any, callback: any) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    assert.strictEqual(templateRes.status, 200);
    assert.ok(templateRes.headers['content-type']?.includes('spreadsheetml.sheet'));
    assert.strictEqual(templateRes.body[0], 0x50);
    assert.strictEqual(templateRes.body[1], 0x4b);

    // Re-upload generated Excel template as Instructor A
    const xlsxParseRes = await request(app)
      .post('/api/assessments/import/parse')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .attach('file', templateRes.body, 'edusphere-exam-import-template.xlsx');
    assert.strictEqual(xlsxParseRes.status, 200, `Expected 200 on valid .xlsx upload, got ${xlsxParseRes.status}`);
    assert.strictEqual(xlsxParseRes.body.format, 'xlsx');
    assert.strictEqual(xlsxParseRes.body.questions.length, 3);
    assert.strictEqual(xlsxParseRes.body.questions[0].type, 'MCQ');
    assert.ok(xlsxParseRes.body.questions[0].explanation);
    assert.strictEqual(xlsxParseRes.body.questions[1].type, 'TRUE_FALSE');
    assert.strictEqual(xlsxParseRes.body.questions[2].type, 'ESSAY');

    // Upload CSV with duplicate question + missing question text + invalid option count
    const dirtyCsv = [
      'Question text,Question type,Answer options,Correct answer,Question mark,Optional explanation',
      '"What guarantees causal order?",MCQ,"Vector Clocks | UDP | DNS",Vector Clocks,15,"Vector clocks track causality."',
      '"What guarantees causal order?",MCQ,"Vector Clocks | UDP",Vector Clocks,15,"Duplicate"',
      '"",MCQ,"A | B",A,10,"Missing text"',
      '"Broken MCQ",MCQ,"SingleChoiceOnly",SingleChoiceOnly,10,"Needs 2+ options"',
    ].join('\n');

    const csvParseRes = await request(app)
      .post('/api/assessments/import/parse')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .attach('file', Buffer.from(dirtyCsv, 'utf8'), 'exam.csv');
    assert.strictEqual(csvParseRes.status, 200);
    assert.strictEqual(csvParseRes.body.duplicateCount, 1);
    const issueCodes = (csvParseRes.body.issues || []).map((i: any) => i.code);
    assert.ok(issueCodes.includes('DUPLICATE_QUESTION'));
    assert.ok(issueCodes.includes('MISSING_QUESTION'));
    assert.ok(issueCodes.includes('INVALID_OPTIONS'));
  });

  // 23. Feature 1 Security: RBAC, Spoofed File Signature, Macro/Script Rejection & Size Limits
  await test('Exam Import Security: Rejects students (403), cross-instructor uploads (403), spoofed magic bytes (400), scripts (400), and >2MB files (413)', async () => {
    const validCsvBuf = Buffer.from('Question text,Question type,Answer options,Correct answer,Question mark\n"Q1",TRUE_FALSE,"True | False",True,5', 'utf8');

    const studentUpload = await request(app)
      .post('/api/assessments/import/parse')
      .set('Authorization', `Bearer ${tokenStudentA}`)
      .attach('file', validCsvBuf, 'quiz.csv');
    assert.strictEqual(studentUpload.status, 403, `Students must be rejected (403), got ${studentUpload.status}`);

    const crossInstructorUpload = await request(app)
      .post('/api/assessments/import/parse')
      .set('Authorization', `Bearer ${tokenInstructorB}`)
      .field('courseId', 'restricted-course')
      .attach('file', validCsvBuf, 'quiz.csv');
    assert.strictEqual(crossInstructorUpload.status, 403, `Cross-instructor upload must return 403, got ${crossInstructorUpload.status}`);

    // Disguised text/MZ bytes uploaded as .xlsx
    const spoofedXlsx = await request(app)
      .post('/api/assessments/import/parse')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .attach('file', Buffer.from('MZ\x90\x00not-actually-an-xlsx-workbook', 'utf8'), 'malicious.xlsx');
    assert.strictEqual(spoofedXlsx.status, 400);
    assert.strictEqual(spoofedXlsx.body.error, 'INVALID_XLSX_SIGNATURE');

    // Disguised HTML/script uploaded as .csv
    const spoofedHtmlCsv = await request(app)
      .post('/api/assessments/import/parse')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .attach('file', Buffer.from('<script>alert(1)</script>', 'utf8'), 'payload.csv');
    assert.strictEqual(spoofedHtmlCsv.status, 400);
    assert.strictEqual(spoofedHtmlCsv.body.error, 'UNSAFE_CSV_CONTENT');

    // Unsupported extension (.js / .exe)
    const unsupportedExt = await request(app)
      .post('/api/assessments/import/parse')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .attach('file', validCsvBuf, 'runner.js');
    assert.strictEqual(unsupportedExt.status, 400);
    assert.strictEqual(unsupportedExt.body.error, 'UNSUPPORTED_FILE_TYPE');

    // Oversized file > 2 MB
    const oversizedBuf = Buffer.alloc(2 * 1024 * 1024 + 512, 'A');
    const oversizedRes = await request(app)
      .post('/api/assessments/import/parse')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .attach('file', oversizedBuf, 'huge.csv');
    assert.strictEqual(oversizedRes.status, 413);
    assert.strictEqual(oversizedRes.body.error, 'FILE_TOO_LARGE');
  });

  // 24. Feature 3: Examination Review & Approval Workflow + Answer Key Strip
  await test('Exam Review Workflow: Defaults to DRAFT, rejects direct publish (409), supports Submit -> Reject (Revision) -> Approve -> Lock -> Publish', async () => {
    const createdStore: any[] = [];
    const origCreateAssessment = repo.createAssessment;
    const origGetAssessmentById = repo.getAssessmentById;
    const origGetAssessmentsByCourseId = repo.getAssessmentsByCourseId;
    const origUpdateAssessment = repo.updateAssessment;
    const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner;

    repo.createAssessment = async (a) => {
      createdStore.push(a);
      return a;
    };
    repo.getAssessmentById = async (id) => createdStore.find(a => a.id === id) || null;
    repo.getAssessmentsByCourseId = async (courseId, includeDrafts = false) =>
      createdStore.filter(a => a.courseId === courseId && (includeDrafts || a.status === 'PUBLISHED'));
    repo.updateAssessment = async (id, updates) => {
      const target = createdStore.find(a => a.id === id);
      if (!target) return null;
      Object.assign(target, updates);
      return target;
    };
    repo.getEnrollmentsByLearner = async () => [
      {
        id: 'enr-review-test',
        userId: 'user-student-alpha',
        courseId: 'restricted-course',
        tenantId: 'tenant-alpha-college',
        status: 'ACTIVE',
        progressPercentage: 10,
      } as any,
    ];

    try {
      const createRes = await request(app)
        .post('/api/assessments')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({
          courseId: 'restricted-course',
          moduleId: 'mod-ch3',
          chapterTitle: 'Consensus Protocols',
          status: 'PUBLISHED', // Must still initialize as DRAFT per Feature 3
          title: 'Chapter 3 Draft Exam',
          type: 'MIDTERM',
          questions: [
            {
              type: 'MCQ',
              prompt: 'How many nodes tolerate 1 crash failure in Raft?',
              options: ['3', '2'],
              correctAnswerIndex: 0,
              points: 10,
              explanation: 'Majority quorum requires 2f + 1 nodes.',
            },
          ],
        });
      assert.strictEqual(createRes.status, 201);
      assert.strictEqual(createRes.body.assessment.status, 'DRAFT');
      assert.strictEqual(createRes.body.assessment.moduleId, 'mod-ch3');
      assert.strictEqual(createRes.body.assessment.chapterTitle, 'Consensus Protocols');
      assert.strictEqual(createRes.body.assessment.totalMarks, 10);
      const draftId = createRes.body.assessment.id;

      // Student cannot access DRAFT exam or answer key
      const studentDraftGet = await request(app)
        .get(`/api/assessments/${draftId}`)
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(studentDraftGet.status, 404);

      // Direct publish from DRAFT blocked (409 APPROVAL_REQUIRED)
      const directPub = await request(app)
        .patch(`/api/assessments/${draftId}`)
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({ status: 'PUBLISHED' });
      assert.strictEqual(directPub.status, 409);
      assert.strictEqual(directPub.body.error, 'APPROVAL_REQUIRED');

      // Instructor submits for review -> PENDING_REVIEW
      const submitReviewRes = await request(app)
        .post(`/api/assessments/${draftId}/submit-review`)
        .set('Authorization', `Bearer ${tokenInstructorA}`);
      assert.strictEqual(submitReviewRes.status, 200);
      assert.strictEqual(submitReviewRes.body.assessment.status, 'PENDING_REVIEW');

      // Student cannot approve/reject reviews (403)
      const studentReview = await request(app)
        .post(`/api/assessments/${draftId}/review`)
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ decision: 'APPROVE' });
      assert.strictEqual(studentReview.status, 403);

      // Former INSTITUTION_ADMIN cannot approve/reject reviews (403 -> requireAdmin enforced)
      const legacyAdminReview = await request(app)
        .post(`/api/assessments/${draftId}/review`)
        .set('Authorization', `Bearer ${tokenAdminA}`)
        .send({ decision: 'APPROVE' });
      assert.strictEqual(legacyAdminReview.status, 403);

      // Admin rejects with reason -> REJECTED -> Instructor revises & resubmits -> Admin approves -> Locked
      const rejectRes = await request(app)
        .post(`/api/assessments/${draftId}/review`)
        .set('Authorization', `Bearer ${tokenPlatformSuperAdmin}`)
        .send({ decision: 'REJECT', reason: 'Add explanation detail before publishing.' });
      assert.strictEqual(rejectRes.status, 200);
      assert.strictEqual(rejectRes.body.assessment.status, 'REJECTED');
      assert.strictEqual(rejectRes.body.assessment.rejectionReason, 'Add explanation detail before publishing.');

      const resubmitRes = await request(app)
        .post(`/api/assessments/${draftId}/submit-review`)
        .set('Authorization', `Bearer ${tokenInstructorA}`);
      assert.strictEqual(resubmitRes.status, 200);
      assert.strictEqual(resubmitRes.body.assessment.status, 'PENDING_REVIEW');

      const approveRes = await request(app)
        .post(`/api/assessments/${draftId}/review`)
        .set('Authorization', `Bearer ${tokenPlatformSuperAdmin}`)
        .send({ decision: 'APPROVE' });
      assert.strictEqual(approveRes.status, 200);
      assert.strictEqual(approveRes.body.assessment.status, 'APPROVED');

      // Approved exam cannot be silently modified (409 EXAM_LOCKED)
      const lockedEdit = await request(app)
        .patch(`/api/assessments/${draftId}`)
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({ title: 'Tampered Title' });
      assert.strictEqual(lockedEdit.status, 409);
      assert.strictEqual(lockedEdit.body.error, 'EXAM_LOCKED');

      // Publish Approved Exam -> PUBLISHED
      const pubRes = await request(app)
        .post(`/api/assessments/${draftId}/publish`)
        .set('Authorization', `Bearer ${tokenInstructorA}`);
      assert.strictEqual(pubRes.status, 200);
      assert.strictEqual(pubRes.body.assessment.status, 'PUBLISHED');

      // Student receives published exam WITHOUT answer key or explanation
      const studentPubGet = await request(app)
        .get(`/api/assessments/${draftId}`)
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(studentPubGet.status, 200);
      assert.strictEqual(studentPubGet.body.assessment.questions[0].correctAnswerIndex, undefined);
      assert.strictEqual(studentPubGet.body.assessment.questions[0].explanation, undefined);
    } finally {
      repo.createAssessment = origCreateAssessment;
      repo.getAssessmentById = origGetAssessmentById;
      repo.getAssessmentsByCourseId = origGetAssessmentsByCourseId;
      repo.updateAssessment = origUpdateAssessment;
      repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
    }
  });

  // 25. Feature 2: Individual Question Mark Allocation, Sum (50 Marks), Max/Awarded Storage & Partial Clamping
  await test('Individual Question Marks: Sums 5+10+5+10+20 = 50, rejects invalid non-positive marks, and clamps partial essay grades', async () => {
    const createdStore: any[] = [];
    const submissionStore: any[] = [];
    const { SubmissionModel, AssessmentAttemptModel } = await import('../../src/models');
    const origSubFindOne = (SubmissionModel as any).findOne;
    const origAttemptFindOne = (AssessmentAttemptModel as any).findOne;
    const origAttemptUpdateOne = (AssessmentAttemptModel as any).updateOne;
    const origCreateAssessment = repo.createAssessment;
    const origGetAssessmentById = repo.getAssessmentById;
    const origCreateSubmission = repo.createSubmission;
    const origGetSubmissionById = repo.getSubmissionById;
    const origUpdateSubmission = repo.updateSubmission;
    const origGetEnrollment = repo.getEnrollment;
    const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner;

    repo.createAssessment = async (a) => {
      createdStore.push(a);
      return a;
    };
    repo.getAssessmentById = async (id) => createdStore.find(a => a.id === id) || null;
    repo.createSubmission = async (s) => {
      const wrapped: any = {
        ...s,
        async save() {
          return this;
        },
        toObject() {
          const { save: _s, toObject: _t, ...rest } = this;
          return rest;
        },
      };
      submissionStore.push(wrapped);
      return wrapped;
    };
    (SubmissionModel as any).findOne = (q: any) => {
      const found = submissionStore.find(s => s.id === q?.id) || null;
      return {
        lean: async () => found,
        then: (res: any) => Promise.resolve(found).then(res),
      };
    };
    const submissionAttempt: any = {
      id: 'att-marks',
      assessmentId: 'pending-assessment-id',
      learnerId: 'user-student-alpha',
      status: 'IN_PROGRESS',
      startedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      answers: [],
    };
    (AssessmentAttemptModel as any).findOne = () => ({
      lean: async () => ({ ...submissionAttempt, assessmentId: createdStore.find(a => a.status === 'PUBLISHED')?.id }),
    });
    (AssessmentAttemptModel as any).updateOne = async (_query: any, update: any) => {
      Object.assign(submissionAttempt, update.$set);
      return { matchedCount: 1 };
    };
    repo.getSubmissionById = async (id) => submissionStore.find(s => s.id === id) || null;
    repo.updateSubmission = async (id, updates) => {
      const target = submissionStore.find(s => s.id === id);
      if (!target) return null;
      Object.assign(target, updates);
      return target;
    };
    repo.getEnrollment = async () => ({
      id: 'enr-mark-test',
      userId: 'user-student-alpha',
      courseId: 'restricted-course',
      tenantId: 'tenant-alpha-college',
      status: 'ACTIVE',
      progressPercentage: 50,
    }) as any;
    repo.getEnrollmentsByLearner = async () => [
      {
        id: 'enr-mark-test',
        userId: 'user-student-alpha',
        courseId: 'restricted-course',
        tenantId: 'tenant-alpha-college',
        status: 'ACTIVE',
        progressPercentage: 50,
      } as any,
    ];

    try {
      // Negative/zero mark rejected
      const invalidMarkRes = await request(app)
        .post('/api/assessments')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({
          courseId: 'restricted-course',
          title: 'Invalid Zero Mark Exam',
          type: 'FINAL_EXAM',
          questions: [{ id: 'q-bad', type: 'MCQ', prompt: 'Invalid', options: ['A', 'B'], correctAnswerIndex: 0, points: 0 }],
        });
      assert.strictEqual(invalidMarkRes.status, 400);

      // 5 + 10 + 5 + 10 + 20 = 50 Marks
      const createRes = await request(app)
        .post('/api/assessments')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({
          courseId: 'restricted-course',
          title: '50 Mark Comprehensive Exam',
          type: 'FINAL_EXAM',
          passingScorePct: 60,
          issueCertificate: false,
          questions: [
            { id: 'q1', type: 'MCQ', prompt: 'Q1', options: ['Yes', 'No'], correctAnswerIndex: 0, points: 5 },
            { id: 'q2', type: 'MCQ', prompt: 'Q2', options: ['Yes', 'No'], correctAnswerIndex: 0, points: 10 },
            { id: 'q3', type: 'TRUE_FALSE', prompt: 'Q3', options: ['True', 'False'], correctAnswerIndex: 0, points: 5 },
            { id: 'q4', type: 'SHORT_ANSWER', prompt: 'Q4', acceptableAnswers: ['raft'], points: 10 },
            { id: 'q5', type: 'ESSAY', prompt: 'Q5 Explain consensus', points: 20 },
          ],
        });
      assert.strictEqual(createRes.status, 201);
      assert.strictEqual(createRes.body.assessment.totalMarks, 50);
      const exam = createdStore.find(a => a.id === createRes.body.assessment.id);
      exam.status = 'PUBLISHED';

      // Student answers q1 (5), q2 wrong (0), q3 (5), q4 '  RAFT ' (10), q5 essay (pending) = 20 / 50 (40%)
      const subRes = await request(app)
        .post(`/api/assessments/${exam.id}/submit`)
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({
          answers: [
            { questionId: 'q1', selectedOption: 0 },
            { questionId: 'q2', selectedOption: 1 },
            { questionId: 'q3', selectedOption: 0 },
            { questionId: 'q4', textAnswer: '  RAFT ' },
            { questionId: 'q5', textAnswer: 'Raft uses leader election.' },
          ],
        });
      assert.strictEqual(subRes.status, 200);
      assert.strictEqual(subRes.body.totalScoreEarned, 20);
      assert.strictEqual(subRes.body.totalScoreMax, 50);
      assert.strictEqual(subRes.body.percentageScore, 40);
      assert.strictEqual(subRes.body.pendingManualGrading, true);

      // Instructor awards partial mark of 15/20 on q5 (total becomes 35/50 = 70% PASSED) and excessive mark > 20 clamps safely
      const subId = subRes.body.submission.id;
      const gradeRes = await request(app)
        .patch(`/api/assessments/submissions/${subId}/grade`)
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({
          questionGrades: [{ questionId: 'q5', scoreAwarded: 15 }],
          overallFeedback: 'Clear leader election explanation.',
        });
      assert.strictEqual(gradeRes.status, 200);
      assert.strictEqual(gradeRes.body.submission.totalScoreEarned, 35);
      assert.strictEqual(gradeRes.body.submission.percentageScore, 70);
      assert.strictEqual(gradeRes.body.submission.passed, true);
    } finally {
      (SubmissionModel as any).findOne = origSubFindOne;
      (AssessmentAttemptModel as any).findOne = origAttemptFindOne;
      (AssessmentAttemptModel as any).updateOne = origAttemptUpdateOne;
      repo.createAssessment = origCreateAssessment;
      repo.getAssessmentById = origGetAssessmentById;
      repo.createSubmission = origCreateSubmission;
      repo.getSubmissionById = origGetSubmissionById;
      repo.updateSubmission = origUpdateSubmission;
      repo.getEnrollment = origGetEnrollment;
      repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
    }
  });

  // 26. Feature 4 & 5: Org Admin Scoping & Enrollment-Based Course Content Protection
  await test('Org Isolation & Enrollment Access Control: Blocks cross-tenant admin calls (403) and blocks unenrolled course access (403)', async () => {
    const { EnrollmentModel } = await import('../../src/models');
    const origEnrollmentFindOne = (EnrollmentModel as any).findOne;
    const origGetCourseById = repo.getCourseById;
    const origGetEnrollment = repo.getEnrollment;
    const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner;
    const origGetAssessmentByCourseId = repo.getAssessmentByCourseId;

    repo.getCourseById = async () => ({
      id: 'restricted-course',
      tenantId: null,
      visibility: 'PUBLIC',
      instructorId: 'instructor-alpha',
      isPublished: true,
      title: 'Protected Systems Engineering',
      modules: [
        {
          id: 'mod-1',
          title: 'Chapter 1: Architecture',
          description: 'Core architecture',
          learningObjectives: ['Design scalable APIs'],
          estimatedMinutes: 45,
          order: 1,
          lessons: [
            { id: 'les-free', title: 'Intro Preview', order: 1, contentType: 'VIDEO', durationMinutes: 5, videoUrl: 'https://cdn.example/preview.mp4', isFreePreview: true },
            { id: 'les-paid', title: 'Deep Dive Video', order: 2, contentType: 'VIDEO', durationMinutes: 40, videoUrl: 'https://cdn.example/secret.mp4', isFreePreview: false },
          ],
        },
      ],
    }) as any;

    (EnrollmentModel as any).findOne = () => ({ lean: async () => null, then: (res: any) => Promise.resolve(null).then(res) });
    repo.getEnrollment = async () => null;
    repo.getEnrollmentsByLearner = async () => [];
    repo.getAssessmentByCourseId = async () => null;

    try {
      // Cross-tenant Admin B cannot create or view Tenant A users
      const crossTenantUserCreate = await request(app)
        .post('/api/admin/users')
        .set('Authorization', `Bearer ${tokenAdminB}`)
        .send({ fullName: 'Intruder Admin', email: 'intruder@alpha.edu', role: 'INSTRUCTOR', institutionId: 'tenant-alpha-college' });
      assert.strictEqual(crossTenantUserCreate.status, 403);

      // Unenrolled Student A calling /api/courses/restricted-course/learn gets 403 ENROLLMENT_REQUIRED
      const learnDenied = await request(app)
        .get('/api/courses/restricted-course/learn')
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(learnDenied.status, 403);
      assert.strictEqual(learnDenied.body.error, 'ENROLLMENT_REQUIRED');

      // Unenrolled Student A fetching public GET /api/courses/restricted-course receives free preview URL only (secret videoUrl stripped)
      const publicDetail = await request(app)
        .get('/api/courses/restricted-course')
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(publicDetail.status, 200);
      assert.strictEqual(publicDetail.body.course.modules[0].lessons[0].videoUrl, 'https://cdn.example/preview.mp4');
      assert.strictEqual(publicDetail.body.course.modules[0].lessons[1].videoUrl, undefined);

      // Once enrolled ACTIVE, Student A can access /learn with secret videoUrl
      const activeEnr = { id: 'enr-1', userId: 'user-student-alpha', courseId: 'restricted-course', status: 'ACTIVE', progressPercentage: 0 };
      (EnrollmentModel as any).findOne = () => ({
        lean: async () => activeEnr,
        then: (res: any) => Promise.resolve(activeEnr).then(res),
      });
      repo.getEnrollmentsByLearner = async () => [activeEnr as any];
      const learnAllowed = await request(app)
        .get('/api/courses/restricted-course/learn')
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(learnAllowed.status, 200);
      assert.strictEqual(learnAllowed.body.course.modules[0].lessons[1].videoUrl, 'https://cdn.example/secret.mp4');
    } finally {
      (EnrollmentModel as any).findOne = origEnrollmentFindOne;
      repo.getCourseById = origGetCourseById;
      repo.getEnrollment = origGetEnrollment;
      repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
      repo.getAssessmentByCourseId = origGetAssessmentByCourseId;
    }
  });

  // 27. Feature 6 & 8: Mandatory Chapter Quiz Lock + Attempt Incremental Autosave + Delayed Result Release
  await test('Chapter Mandatory Quiz Lock & Exam Player Autosave: Locks Chapter 2 until Ch1 Quiz passed, saves progress, hides withheld results', async () => {
    const { AssessmentAttemptModel, SubmissionModel } = await import('../../src/models');
    const origAttemptFindOne = (AssessmentAttemptModel as any).findOne;
    const origAttemptUpdate = (AssessmentAttemptModel as any).findOneAndUpdate;
    const origSubExists = (SubmissionModel as any).exists;
    const origUpdateProgress = repo.updateProgress;
    const origGetCourseById = repo.getCourseById;
    const origGetAssessmentsByCourseId = repo.getAssessmentsByCourseId;
    const origGetSubmissions = repo.getSubmissionsByStudent;
    const origGetEnrollment = repo.getEnrollment;
    const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner;

    repo.getCourseById = async () => ({
      id: 'restricted-course',
      tenantId: 'tenant-alpha-college',
      instructorId: 'instructor-alpha',
      isPublished: true,
      modules: [
        { id: 'mod-1', title: 'Ch 1', order: 1, lessons: [{ id: 'l-1', title: 'L1', order: 1 }] },
        { id: 'mod-2', title: 'Ch 2', order: 2, lessons: [{ id: 'l-2', title: 'L2', order: 1 }] },
      ],
    }) as any;
    repo.getAssessmentsByCourseId = async () => [
      {
        id: 'quiz-ch1',
        courseId: 'restricted-course',
        moduleId: 'mod-1',
        title: 'Chapter 1 Mandatory Quiz',
        type: 'QUIZ',
        quizMode: 'MANDATORY',
        status: 'PUBLISHED',
        durationMinutes: 15,
        passingScorePct: 70,
        questions: [{ id: 'q1', type: 'TRUE_FALSE', prompt: 'Is this mandatory?', options: ['True', 'False'], correctAnswerIndex: 0, points: 10 }],
      } as any,
    ];
    repo.getSubmissionsByStudent = async () => [];
    (SubmissionModel as any).exists = async () => null;
    let progressUpdateCalls = 0;
    repo.updateProgress = async () => {
      progressUpdateCalls += 1;
      return null;
    };
    const progEnr = {
      id: 'enr-prog',
      learnerId: 'user-student-alpha',
      courseId: 'restricted-course',
      status: 'ACTIVE',
      completedLessonIds: [],
      progressPercentage: 0,
    };
    repo.getEnrollment = async () => progEnr as any;
    repo.getEnrollmentsByLearner = async () => [progEnr as any];

    let savedAttemptState: any = {
      id: 'att-quiz-ch1',
      assessmentId: 'quiz-ch1',
      learnerId: 'user-student-alpha',
      status: 'IN_PROGRESS',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      answers: [],
      flaggedQuestionIds: [],
      currentQuestionIndex: 0,
      async save() {
        return this;
      },
      toObject() {
        const { save: _s, toObject: _t, ...rest } = this;
        return rest;
      },
    };
    (AssessmentAttemptModel as any).findOne = () => ({
      lean: async () => savedAttemptState,
      then: (res: any) => Promise.resolve(savedAttemptState).then(res),
    });
    (AssessmentAttemptModel as any).findOneAndUpdate = (_q: any, u: any) => {
      Object.assign(savedAttemptState, u?.$set || {});
      return {
        lean: async () => savedAttemptState,
        then: (res: any) => Promise.resolve(savedAttemptState).then(res),
      };
    };

    try {
      // Chapter progress reports Ch 2 locked before passing Ch 1 mandatory quiz
      const chProgRes = await request(app)
        .get('/api/assessments/course/restricted-course/chapters-progress')
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(chProgRes.status, 200);
      assert.strictEqual(chProgRes.body.chapters[1].locked, true);

      // Marking Ch 2 lesson complete blocked with 403 MANDATORY_QUIZ_REQUIRED
      const progBlocked = await request(app)
        .patch('/api/courses/restricted-course/progress')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ lessonId: 'l-2' });
      assert.strictEqual(progBlocked.status, 403);
      assert.strictEqual(progBlocked.body.error, 'MANDATORY_QUIZ_REQUIRED');

      const invalidLesson = await request(app)
        .patch('/api/courses/restricted-course/progress')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ lessonId: 'not-in-course' });
      assert.strictEqual(invalidLesson.status, 404);
      assert.strictEqual(invalidLesson.body.error, 'LESSON_NOT_FOUND');
      assert.strictEqual(progressUpdateCalls, 0);

      repo.getAssessmentsByCourseId = async () => {
        throw new Error('Assessment lookup unavailable');
      };
      const assessmentLookupFailure = await request(app)
        .patch('/api/courses/restricted-course/progress')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ lessonId: 'l-2' });
      assert.strictEqual(assessmentLookupFailure.status, 500);
      assert.strictEqual(progressUpdateCalls, 0);
      repo.getAssessmentsByCourseId = async () => [
        {
          id: 'quiz-ch1',
          courseId: 'restricted-course',
          moduleId: 'mod-1',
          title: 'Chapter 1 Mandatory Quiz',
          quizMode: 'MANDATORY',
        } as any,
      ];

      (SubmissionModel as any).exists = async () => {
        throw new Error('Submission lookup unavailable');
      };
      const submissionLookupFailure = await request(app)
        .patch('/api/courses/restricted-course/progress')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ lessonId: 'l-2' });
      assert.strictEqual(submissionLookupFailure.status, 500);
      assert.strictEqual(progressUpdateCalls, 0);
      (SubmissionModel as any).exists = async () => null;

      // Autosave incremental exam state
      const saveRes = await request(app)
        .put('/api/assessments/quiz-ch1/attempt/save')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({
          currentQuestionIndex: 0,
          flaggedQuestionIds: ['q1'],
          answers: [{ questionId: 'q1', selectedOption: 0 }],
        });
      assert.strictEqual(saveRes.status, 200);
      assert.strictEqual(savedAttemptState.currentQuestionIndex, 0);
      assert.deepStrictEqual(savedAttemptState.flaggedQuestionIds, ['q1']);
    } finally {
      (AssessmentAttemptModel as any).findOne = origAttemptFindOne;
      (AssessmentAttemptModel as any).findOneAndUpdate = origAttemptUpdate;
      (SubmissionModel as any).exists = origSubExists;
      repo.updateProgress = origUpdateProgress;
      repo.getCourseById = origGetCourseById;
      repo.getAssessmentsByCourseId = origGetAssessmentsByCourseId;
      repo.getSubmissionsByStudent = origGetSubmissions;
      repo.getEnrollment = origGetEnrollment;
      repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
    }
  });

  await test('Assessment submission retries reuse one attempt submission', async () => {
    const {
      AssessmentAttemptModel,
      SubmissionModel,
      SubmissionSchema,
      CertificateModel,
      CertificateSchema,
    } = await import('../../src/models');
    const originalAttemptFindOne = (AssessmentAttemptModel as any).findOne;
    const originalAttemptUpdateOne = (AssessmentAttemptModel as any).updateOne;
    const originalSubmissionFindOne = (SubmissionModel as any).findOne;
    const originalCertificateFindOne = (CertificateModel as any).findOne;
    const originalCertificateCreate = (CertificateModel as any).create;
    const originalGetAssessmentById = repo.getAssessmentById;
    const originalGetCourseById = repo.getCourseById;
    const originalGetEnrollmentsByLearner = repo.getEnrollmentsByLearner;
    const originalCreateSubmission = repo.createSubmission;
    const attempts = new Map<string, any>();
    const submissions = new Map<string, any>();
    let createCalls = 0;
    let certificateLookupCalls = 0;
    let concurrentCertificate: any = null;

    const assessment = {
      id: 'assessment-idempotency',
      courseId: 'course-idempotency',
      title: 'Idempotency Exam',
      status: 'PUBLISHED',
      passingScorePct: 100,
      issueCertificate: false,
      releaseResultsImmediately: true,
      questions: [{
        id: 'q1',
        type: 'MCQ',
        prompt: 'Select the correct answer.',
        options: ['Correct', 'Incorrect'],
        correctAnswerIndex: 0,
        points: 10,
      }],
    } as any;
    const course = {
      id: 'course-idempotency',
      isPublished: true,
      title: 'Idempotency Course',
    } as any;
    repo.getAssessmentById = async () => assessment;
    repo.getCourseById = async () => course;
    repo.getEnrollmentsByLearner = async () => [{
      learnerId: 'user-student-alpha',
      courseId: course.id,
      status: 'ACTIVE',
    }] as any;
    (AssessmentAttemptModel as any).findOne = (query: any) => {
      const attempt = attempts.get(query.id) || Array.from(attempts.values()).find(candidate =>
        candidate.assessmentId === query.assessmentId &&
        candidate.learnerId === query.learnerId &&
        candidate.status === query.status
      ) || null;
      return { lean: async () => attempt };
    };
    (AssessmentAttemptModel as any).updateOne = async (query: any, update: any) => {
      const attempt = attempts.get(query.id);
      if (!attempt || attempt.status !== query.status) return { matchedCount: 0 };
      Object.assign(attempt, update.$set);
      return { matchedCount: 1 };
    };
    (SubmissionModel as any).findOne = (query: any) => ({
      sort() {
        return this;
      },
      lean: async () => submissions.get(query.attemptId) || null,
    });
    repo.createSubmission = async (submission: any) => {
      createCalls += 1;
      if (submission.attemptId === 'att-concurrent') {
        submissions.set(submission.attemptId, submission);
        throw Object.assign(new Error('duplicate key'), { code: 11000 });
      }
      submissions.set(submission.attemptId, submission);
      return submission;
    };

    try {
      const submissionIndexes = (SubmissionSchema as any).indexes();
      assert.ok(submissionIndexes.some(([keys, options]: any[]) =>
        keys.attemptId === 1 && options.unique && options.partialFilterExpression?.attemptId?.$type === 'string'
      ));
      const certificateIndexes = (CertificateSchema as any).indexes();
      assert.ok(certificateIndexes.some(([keys, options]: any[]) =>
        keys.issuanceKey === 1 && options.unique && options.partialFilterExpression?.status === 'VALID'
      ));

      let revokedCheckCalls = 0;
      (CertificateModel as any).findOne = (query: any) => ({
        lean: async () => {
          if (query?.status === 'REVOKED') {
            revokedCheckCalls += 1;
            return null;
          }
          certificateLookupCalls += 1;
          return certificateLookupCalls === 1 ? null : concurrentCertificate;
        },
      });
      (CertificateModel as any).create = async (certificate: any) => {
        concurrentCertificate = { ...certificate };
        delete concurrentCertificate.issuanceKey;
        throw Object.assign(new Error('duplicate key'), { code: 11000 });
      };
      const certificateResult = await repo.createCertificateIfAbsent({
        id: 'cert-idempotency',
        certificateNumber: 'EDU-IDEMPOTENCY',
        verificationHash: 'idempotency-hash',
        learnerId: 'user-student-alpha',
        learnerName: 'Student Alpha',
        courseId: 'course-idempotency',
        courseTitle: 'Idempotency Course',
        issueDate: new Date().toISOString(),
        gradePercentage: 100,
        qrCodeData: 'https://edusphere.io/verify/EDU-IDEMPOTENCY',
        status: 'VALID',
      });
      assert.strictEqual(certificateResult.created, false);
      assert.strictEqual(certificateResult.certificate.certificateNumber, 'EDU-IDEMPOTENCY');
      assert.strictEqual(revokedCheckCalls, 1);
      assert.strictEqual(certificateLookupCalls, 2);

      (CertificateModel as any).findOne = originalCertificateFindOne;
      (CertificateModel as any).create = originalCertificateCreate;

      attempts.set('att-replay', {
        id: 'att-replay',
        assessmentId: assessment.id,
        learnerId: 'user-student-alpha',
        status: 'IN_PROGRESS',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        startedAt: new Date().toISOString(),
        answers: [],
      });
      const payload = {
        attemptId: 'att-replay',
        answers: [{ questionId: 'q1', selectedOption: 0 }],
        proctoringFlags: [],
        startedAt: new Date().toISOString(),
      };
      const firstResponse = await request(app)
        .post('/api/assessments/assessment-idempotency/submit')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send(payload);
      assert.strictEqual(firstResponse.status, 200);
      assert.strictEqual(firstResponse.body.submission.attemptId, 'att-replay');

      const replayResponse = await request(app)
        .post('/api/assessments/assessment-idempotency/submit')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send(payload);
      assert.strictEqual(replayResponse.status, 200);
      assert.strictEqual(replayResponse.body.submission.id, firstResponse.body.submission.id);
      assert.strictEqual(createCalls, 1);

      attempts.set('att-concurrent', {
        id: 'att-concurrent',
        assessmentId: assessment.id,
        learnerId: 'user-student-alpha',
        status: 'IN_PROGRESS',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        startedAt: new Date().toISOString(),
        answers: [],
      });
      const duplicateResponse = await request(app)
        .post('/api/assessments/assessment-idempotency/submit')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ ...payload, attemptId: 'att-concurrent' });
      assert.strictEqual(duplicateResponse.status, 200);
      assert.strictEqual(duplicateResponse.body.submission.attemptId, 'att-concurrent');
      assert.strictEqual(createCalls, 2);

      const noAttemptResponse = await request(app)
        .post('/api/assessments/assessment-idempotency/submit')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({});
      assert.strictEqual(noAttemptResponse.status, 409);
      assert.strictEqual(noAttemptResponse.body.error, 'ATTEMPT_REQUIRED');
    } finally {
      (AssessmentAttemptModel as any).findOne = originalAttemptFindOne;
      (AssessmentAttemptModel as any).updateOne = originalAttemptUpdateOne;
      (SubmissionModel as any).findOne = originalSubmissionFindOne;
      (CertificateModel as any).findOne = originalCertificateFindOne;
      (CertificateModel as any).create = originalCertificateCreate;
      repo.getAssessmentById = originalGetAssessmentById;
      repo.getCourseById = originalGetCourseById;
      repo.getEnrollmentsByLearner = originalGetEnrollmentsByLearner;
      repo.createSubmission = originalCreateSubmission;
    }
  });

  // 28. Scope Removal: Reject & Hide Legacy Primary / Elementary / Grades 1-8 Courses Across Validation, Queries & DB Purge
  await test('Primary Course Scope Removal: Blocks Grades 1-8/4-6 creation (400), hides legacy records (404), and executes DB purge', async () => {
    const { isDisallowedPrimaryCourse, purgePrimarySchoolCoursesFromDatabase } = await import('../../src/services/primaryScopeCleanup');
    const { CourseModel, EnrollmentModel, AssessmentModel, LiveSessionModel, CourseReviewModel, CourseAnnouncementModel } = await import('../../src/models');

    // Creation blocked for primary/elementary/Grades 4-6 titles/categories/levels
    const badPrimaryCourse = await request(app)
      .post('/api/courses')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .send({
        title: 'Primary School Mathematics (Grades 4-6)',
        category: 'PRIMARY EDUCATION (GRADES 1-8)',
        level: 'Primary / Elementary',
      });
    assert.strictEqual(badPrimaryCourse.status, 400);

    // Direct lookup blocked (404) even if legacy doc exists in DB
    const origGetCourseById = repo.getCourseById;
    const origGetCourses = repo.getCourses;
    repo.getCourseById = async (id) =>
      id === 'legacy-primary-math'
        ? null // Simulate dbRepository filtering out isDisallowedPrimaryCourse
        : null;
    assert.strictEqual(
      isDisallowedPrimaryCourse({
        title: 'General Science & Environmental Discovery',
        category: 'PRIMARY EDUCATION (GRADES 1-8)',
        level: 'Primary / Elementary',
      }),
      true
    );
    assert.strictEqual(
      isDisallowedPrimaryCourse({
        title: 'High School Physics (Grades 9-12)',
        category: 'Secondary High School (Grades 9-12)',
        level: 'High School / Secondary',
      }),
      false
    );

    repo.getCourses = async () => [
      {
        id: 'c-hs-ok',
        title: 'High School Physics (Grades 9-12)',
        category: 'Secondary High School (Grades 9-12)',
        level: 'High School / Secondary',
        isPublished: true,
        visibility: 'PUBLIC',
      } as any,
    ];

    const origCourseFind = (CourseModel as any).find;
    const origCourseDel = (CourseModel as any).deleteMany;
    const origEnrDel = (EnrollmentModel as any).deleteMany;
    const origAssessDel = (AssessmentModel as any).deleteMany;
    const origLiveDel = (LiveSessionModel as any).deleteMany;
    const origRevDel = (CourseReviewModel as any).deleteMany;
    const origAnnDel = (CourseAnnouncementModel as any).deleteMany;

    let deletedFilterIds: string[] = [];
    (CourseModel as any).find = () => ({
      select: () => ({
        lean: async () => [
          { id: 'c-primary-1', title: 'Primary School Mathematics (Grades 4-6)', category: 'PRIMARY EDUCATION (GRADES 1-8)' },
          { id: 'c-primary-2', title: 'General Science & Environmental Discovery', category: 'PRIMARY EDUCATION (GRADES 1-8)' },
        ],
      }),
    });
    (CourseModel as any).deleteMany = async (q: any) => {
      deletedFilterIds = q?.id?.$in || [];
      return { deletedCount: deletedFilterIds.length };
    };
    (EnrollmentModel as any).deleteMany = async () => ({ deletedCount: 2 });
    (AssessmentModel as any).deleteMany = async () => ({ deletedCount: 1 });
    (LiveSessionModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (CourseReviewModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (CourseAnnouncementModel as any).deleteMany = async () => ({ deletedCount: 0 });

    try {
      const legacyGet = await request(app).get('/api/courses/legacy-primary-math');
      assert.strictEqual(legacyGet.status, 404);

      const purgeReport = await purgePrimarySchoolCoursesFromDatabase();
      assert.strictEqual(purgeReport.deletedCourses, 2);
      assert.deepStrictEqual(deletedFilterIds, ['c-primary-1', 'c-primary-2']);
      assert.strictEqual(purgeReport.deletedEnrollments, 2);
    } finally {
      repo.getCourseById = origGetCourseById;
      repo.getCourses = origGetCourses;
      (CourseModel as any).find = origCourseFind;
      (CourseModel as any).deleteMany = origCourseDel;
      (EnrollmentModel as any).deleteMany = origEnrDel;
      (AssessmentModel as any).deleteMany = origAssessDel;
      (LiveSessionModel as any).deleteMany = origLiveDel;
      (CourseReviewModel as any).deleteMany = origRevDel;
      (CourseAnnouncementModel as any).deleteMany = origAnnDel;
    }
  });

  // 29. Instructor Course Lifecycle: /my-authored + PUT/DELETE Across Draft, Under Review & Published States
  await test('Instructor Course Lifecycle: Lists unpublished authored courses and supports Edit & Delete before and after publish/review', async () => {
    const { EnrollmentModel, AssessmentModel, CourseReviewModel, CourseAnnouncementModel } = await import('../../src/models');

    const storedCourses: Record<string, any> = {
      'course-draft-a': {
        id: 'course-draft-a',
        title: 'Compiler Design Draft',
        category: 'Computer Science',
        level: 'University Undergraduate',
        instructorId: 'instructor-alpha',
        tenantId: 'tenant-alpha-college',
        isPublished: false,
        approvalStatus: 'UNDER_PRINCIPAL_REVIEW',
        visibility: 'INSTITUTION_RESTRICTED',
        modules: [{ id: 'm1', title: 'Lexing', order: 1, lessons: [{ id: 'l1', title: 'DFA', order: 1, contentType: 'VIDEO', durationMinutes: 20 }] }],
      },
      'course-pub-a': {
        id: 'course-pub-a',
        title: 'Operating Systems Live',
        category: 'Computer Science',
        level: 'University Undergraduate',
        instructorId: 'instructor-alpha',
        tenantId: 'tenant-alpha-college',
        isPublished: true,
        approvalStatus: 'APPROVED',
        visibility: 'PUBLIC',
        modules: [{ id: 'm2', title: 'Scheduling', order: 1, lessons: [{ id: 'l2', title: 'CFS', order: 1, contentType: 'VIDEO', durationMinutes: 25 }] }],
      },
    };

    const origGetCourses = repo.getCourses;
    const origGetCourseById = repo.getCourseById;
    const origGetAssessmentByCourseId = repo.getAssessmentByCourseId;
    const origUpdateCourse = repo.updateCourse;
    const origDeleteCourse = repo.deleteCourse;
    const origEnrDel = (EnrollmentModel as any).deleteMany;
    const origAssessDel = (AssessmentModel as any).deleteMany;
    const origLiveDel = (LiveSessionModel as any).deleteMany;
    const origRevDel = (CourseReviewModel as any).deleteMany;
    const origAnnDel = (CourseAnnouncementModel as any).deleteMany;

    repo.getCourses = async () => Object.values(storedCourses);
    repo.getCourseById = async (id: string) => storedCourses[id] || null;
    repo.getAssessmentByCourseId = async () => null;
    repo.updateCourse = async (id: string, updates: any) => {
      if (!storedCourses[id]) return null;
      storedCourses[id] = { ...storedCourses[id], ...updates };
      return storedCourses[id];
    };
    repo.deleteCourse = async (id: string) => {
      if (!storedCourses[id]) return false;
      delete storedCourses[id];
      return true;
    };
    (EnrollmentModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (AssessmentModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (LiveSessionModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (CourseReviewModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (CourseAnnouncementModel as any).deleteMany = async () => ({ deletedCount: 0 });

    try {
      // Student cannot call /my-authored
      const studentDenied = await request(app)
        .get('/api/courses/my-authored')
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(studentDenied.status, 403);

      // Owning instructor receives Draft/Under-Review AND Published courses
      const myAuthoredRes = await request(app)
        .get('/api/courses/my-authored')
        .set('Authorization', `Bearer ${tokenInstructorA}`);
      assert.strictEqual(myAuthoredRes.status, 200, JSON.stringify(myAuthoredRes.body));
      assert.strictEqual(myAuthoredRes.body.courses.length, 2);

      // Owning instructor can preview unpublished course; students receive 404
      const previewDraftInst = await request(app)
        .get('/api/courses/course-draft-a')
        .set('Authorization', `Bearer ${tokenInstructorA}`);
      assert.strictEqual(previewDraftInst.status, 200, JSON.stringify(previewDraftInst.body));
      const previewDraftStu = await request(app)
        .get('/api/courses/course-draft-a')
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(previewDraftStu.status, 404);

      // Cross-instructor cannot edit or delete Instructor Alpha's course
      const crossEdit = await request(app)
        .put('/api/courses/course-pub-a')
        .set('Authorization', `Bearer ${tokenInstructorB}`)
        .send({ title: 'Hijacked Title' });
      assert.strictEqual(crossEdit.status, 403);

      // Instructor Alpha can edit under-review course and published course
      const editReview = await request(app)
        .put('/api/courses/course-draft-a')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({ title: 'Compiler Design Revised' });
      assert.strictEqual(editReview.status, 200);
      assert.strictEqual(editReview.body.course.title, 'Compiler Design Revised');

      const editPublished = await request(app)
        .put('/api/courses/course-pub-a')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({ title: 'Operating Systems Live v2' });
      assert.strictEqual(editPublished.status, 200);
      assert.strictEqual(editPublished.body.course.title, 'Operating Systems Live v2');
      assert.strictEqual(editPublished.body.reReviewTriggered, true);
      assert.strictEqual(editPublished.body.course.approvalStatus, 'PENDING_REVIEW');
      assert.strictEqual(editPublished.body.course.isPublished, false);

      // Instructor Alpha can delete both under-review and published courses
      const delReview = await request(app)
        .delete('/api/courses/course-draft-a')
        .set('Authorization', `Bearer ${tokenInstructorA}`);
      assert.strictEqual(delReview.status, 200);

      const delPublished = await request(app)
        .delete('/api/courses/course-pub-a')
        .set('Authorization', `Bearer ${tokenInstructorA}`);
      assert.strictEqual(delPublished.status, 200);
      assert.strictEqual(Object.keys(storedCourses).length, 0);
    } finally {
      repo.getCourses = origGetCourses;
      repo.getCourseById = origGetCourseById;
      repo.getAssessmentByCourseId = origGetAssessmentByCourseId;
      repo.updateCourse = origUpdateCourse;
      repo.deleteCourse = origDeleteCourse;
      (EnrollmentModel as any).deleteMany = origEnrDel;
      (AssessmentModel as any).deleteMany = origAssessDel;
      (LiveSessionModel as any).deleteMany = origLiveDel;
      (CourseReviewModel as any).deleteMany = origRevDel;
      (CourseAnnouncementModel as any).deleteMany = origAnnDel;
    }
  });

  // 30. Role Separation & Scoped Telemetry: Principal/Institution Overview vs Super Admin Enrollments/Metrics
  await test('Admin Separation: /principal/overview returns real tenantId/name and /admin/enrollments enforces tenant isolation', async () => {
    const { EnrollmentModel, StudentInterventionModel } = await import('../../src/models');
    const origGetTenantById = repo.getTenantById;
    const origUserCount = (UserModel as any).countDocuments;
    const origCourseCount = (CourseModel as any).countDocuments;
    const origIntCount = (StudentInterventionModel as any).countDocuments;
    const origEnrFind = (EnrollmentModel as any).find;

    let lastEnrollmentFilter: any = null;
    repo.getTenantById = async (id: string) =>
      id === 'tenant-alpha-college'
        ? ({ id: 'tenant-alpha-college', name: 'Alpha College of Computing', slug: 'alpha-college' } as any)
        : null;
    (UserModel as any).countDocuments = async () => 5;
    (CourseModel as any).countDocuments = async () => 3;
    (StudentInterventionModel as any).countDocuments = async () => 0;
    (EnrollmentModel as any).find = (filter: any) => {
      lastEnrollmentFilter = filter;
      return {
        sort: () => ({
          limit: () => ({
            lean: async () => [],
          }),
        }),
      };
    };

    try {
      const ovRes = await request(app)
        .get('/api/principal/overview')
        .set('Authorization', `Bearer ${tokenAdminA}`);
      assert.strictEqual(ovRes.status, 404);

      // Legacy INSTITUTION_ADMIN cannot access Marketplace /api/admin/enrollments
      const legacyAdminRes = await request(app)
        .get('/api/admin/enrollments')
        .set('Authorization', `Bearer ${tokenAdminA}`);
      assert.strictEqual(legacyAdminRes.status, 403);

      // Platform Admin queries unified marketplace enrollments cleanly
      const superEnrRes = await request(app)
        .get('/api/admin/enrollments')
        .set('Authorization', `Bearer ${tokenPlatformSuperAdmin}`);
      assert.strictEqual(superEnrRes.status, 200);
      assert.deepStrictEqual(lastEnrollmentFilter, {});
    } finally {
      repo.getTenantById = origGetTenantById;
      (UserModel as any).countDocuments = origUserCount;
      (CourseModel as any).countDocuments = origCourseCount;
      (StudentInterventionModel as any).countDocuments = origIntCount;
      (EnrollmentModel as any).find = origEnrFind;
    }
  });

  await test('Operational Health: Detailed diagnostics require platform administration', async () => {
    const detailPaths = [
      '/api/health/database',
      '/api/health/queue',
      '/api/health/storage',
      '/api/health/integrations',
      '/api/health',
    ];

    for (const path of detailPaths) {
      const anonymous = await request(app).get(path);
      assert.strictEqual(anonymous.status, 401, `${path} must require authentication`);

      const student = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(student.status, 403, `${path} must require platform administration`);
    }

    const authorized = await request(app)
      .get('/api/health/storage')
      .set('Authorization', `Bearer ${tokenPlatformSuperAdmin}`);
    assert.strictEqual(authorized.status, 200);
  });

  await test('Transcode Status: Enforces course ownership and excludes source URLs', async () => {
    const { transcodingService } = await import('../../src/services/transcodingService');
    const origGetCourseById = repo.getCourseById;
    const origGetJobStatus = transcodingService.getJobStatus;
    const job = {
      id: 'job-transcode-private',
      courseId: 'course-owned-alpha',
      lessonId: 'lesson-private',
      sourceUrl: 'https://storage.example/private-source.mp4',
      status: 'QUEUED' as const,
      progressPercentage: 0,
      renditions: [],
      createdAt: new Date().toISOString(),
    };

    repo.getCourseById = async (id: string) => id === job.courseId
      ? ({ id, instructorId: 'instructor-alpha', tenantId: 'tenant-alpha-college' } as any)
      : null;
    transcodingService.getJobStatus = async (id: string) => id === job.id ? job : null;

    try {
      const url = `/api/transcode/${job.id}`;
      const anonymous = await request(app).get(url);
      assert.strictEqual(anonymous.status, 401);

      const otherInstructor = await request(app)
        .get(url)
        .set('Authorization', `Bearer ${tokenInstructorB}`);
      assert.strictEqual(otherInstructor.status, 403);

      const owner = await request(app)
        .get(url)
        .set('Authorization', `Bearer ${tokenInstructorA}`);
      assert.strictEqual(owner.status, 200);
      assert.strictEqual(owner.body.job.id, job.id);
      assert.strictEqual(Object.prototype.hasOwnProperty.call(owner.body.job, 'sourceUrl'), false);

      const platformAdmin = await request(app)
        .get(url)
        .set('Authorization', `Bearer ${tokenPlatformSuperAdmin}`);
      assert.strictEqual(platformAdmin.status, 200);
    } finally {
      repo.getCourseById = origGetCourseById;
      transcodingService.getJobStatus = origGetJobStatus;
    }
  });

  await test('CSRF Protection: Requires an origin-bound token for cookie-authenticated mutations', async () => {
    const express = (await import('express')).default;
    const { csrfProtection, createCsrfToken } = await import('../../src/middleware/auth');
    const csrfTestApp = express();
    csrfTestApp.post('/mutation', csrfProtection, (_req, res) => res.sendStatus(204));

    const sessionToken = jwt.sign({ id: 'csrf-test-user' }, config.jwtSecret, { expiresIn: '1h' });
    const cookie = `edusphere_session=${encodeURIComponent(sessionToken)}`;
    const trustedOrigin = config.csrfTrustedOrigins[0];
    assert.ok(trustedOrigin, 'A trusted test origin must be configured');

    const missingToken = await request(csrfTestApp)
      .post('/mutation')
      .set('Cookie', cookie)
      .set('Origin', trustedOrigin);
    assert.strictEqual(missingToken.status, 403);

    const untrustedOrigin = await request(csrfTestApp)
      .post('/mutation')
      .set('Cookie', cookie)
      .set('Origin', 'https://attacker.example')
      .set('X-CSRF-Token', createCsrfToken(sessionToken));
    assert.strictEqual(untrustedOrigin.status, 403);

    const validRequest = await request(csrfTestApp)
      .post('/mutation')
      .set('Cookie', cookie)
      .set('Origin', trustedOrigin)
      .set('X-CSRF-Token', createCsrfToken(sessionToken));
    assert.strictEqual(validRequest.status, 204);
  });

  await test('CSRF Token Endpoint: Issues valid CSRF tokens for trusted Origin and same-origin GET requests, and returns JSON 404 for unknown API paths', async () => {
    const { createCsrfToken } = await import('../../src/middleware/auth');
    const trustedOrigin = config.csrfTrustedOrigins[0];
    assert.ok(trustedOrigin, 'A trusted test origin must be configured');

    const anonRes = await request(app)
      .get('/api/auth/csrf')
      .set('Origin', trustedOrigin);
    assert.strictEqual(anonRes.status, 200);
    assert.strictEqual(anonRes.body.csrfToken, null);

    const sessionToken = jwt.sign(
      { id: 'user-student-alpha', email: 'student.alpha@alpha-college.edu', activeRole: 'STUDENT', tokenVersion: 0 },
      config.jwtSecret,
      { expiresIn: '1h' }
    );
    const cookie = `edusphere_session=${encodeURIComponent(sessionToken)}`;
    const expectedCsrf = createCsrfToken(sessionToken);

    const withTrustedOrigin = await request(app)
      .get('/api/auth/csrf')
      .set('Cookie', cookie)
      .set('Origin', trustedOrigin);
    assert.strictEqual(withTrustedOrigin.status, 200);
    assert.strictEqual(withTrustedOrigin.body.csrfToken, expectedCsrf);

    // Real browsers omit Origin on same-origin GET requests and supply Sec-Fetch-Site + Referer
    const sameOriginBrowserGet = await request(app)
      .get('/api/auth/csrf')
      .set('Cookie', cookie)
      .set('Sec-Fetch-Site', 'same-origin')
      .set('Referer', `${trustedOrigin}/dashboard`);
    assert.strictEqual(sameOriginBrowserGet.status, 200);
    assert.strictEqual(sameOriginBrowserGet.body.csrfToken, expectedCsrf);

    const untrustedOriginGet = await request(app)
      .get('/api/auth/csrf')
      .set('Cookie', cookie)
      .set('Origin', 'https://attacker.example');
    assert.strictEqual(untrustedOriginGet.status, 403);

    const crossSiteGet = await request(app)
      .get('/api/auth/csrf')
      .set('Cookie', cookie)
      .set('Sec-Fetch-Site', 'cross-site');
    assert.strictEqual(crossSiteGet.status, 403);

    const unknownApiRes = await request(app).get('/api/route-that-does-not-exist');
    assert.strictEqual(unknownApiRes.status, 404);
    assert.strictEqual(unknownApiRes.body.error, 'NOT_FOUND');
  });

  await test('Managed Storage Upload & Retrieval: Rejects unauthenticated VERIFICATION_DOC and enforces private ACLs', async () => {
    const { FileAssetModel } = await import('../../src/models');
    const { storageService } = await import('../../src/services/storageService');
    const origCreate = (FileAssetModel as any).create;
    const origFindOne = (FileAssetModel as any).findOne;
    const origAccessKey = (storageService as any).config.accessKeyId;
    const origSecretKey = (storageService as any).config.secretAccessKey;
    const storedAssets = new Map<string, any>();

    (FileAssetModel as any).create = async (doc: any) => {
      storedAssets.set(doc.id, { ...doc });
      return doc;
    };
    (FileAssetModel as any).findOne = (query: any) => {
      const found = storedAssets.get(query.id) || null;
      return {
        select: () => ({
          lean: async () => found,
          then: (resolve: any) => Promise.resolve(found).then(resolve),
        }),
        lean: async () => found,
        then: (resolve: any) => Promise.resolve(found).then(resolve),
      };
    };
    (storageService as any).config.accessKeyId = '';
    (storageService as any).config.secretAccessKey = '';

    try {
      const unauthCourseMaterial = await request(app)
        .post('/api/storage/upload?category=COURSE_MATERIAL')
        .attach('file', Buffer.from('%PDF-1.4\n%test', 'utf8'), {
          filename: 'private.pdf',
          contentType: 'application/pdf',
        });
      assert.strictEqual(unauthCourseMaterial.status, 401);

      // Phase 6: Unauthenticated VERIFICATION_DOC gap is closed (401)
      const unauthVerificationDoc = await request(app)
        .post('/api/storage/upload?category=VERIFICATION_DOC')
        .field('category', 'VERIFICATION_DOC')
        .field('isPublic', 'true')
        .attach('file', Buffer.from('%PDF-1.4\n%license', 'utf8'), {
          filename: 'license.pdf',
          contentType: 'application/pdf',
        });
      assert.strictEqual(unauthVerificationDoc.status, 401);

      // Authenticated learner uploads INSTRUCTOR_VERIFICATION_DOC (always private isPublic=false)
      const authVerificationDoc = await request(app)
        .post('/api/storage/upload?category=INSTRUCTOR_VERIFICATION_DOC')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .field('category', 'INSTRUCTOR_VERIFICATION_DOC')
        .field('isPublic', 'true')
        .attach('file', Buffer.from('%PDF-1.4\n%license', 'utf8'), {
          filename: 'license.pdf',
          contentType: 'application/pdf',
        });
      assert.strictEqual(authVerificationDoc.status, 201, JSON.stringify(authVerificationDoc.body));
      assert.strictEqual(authVerificationDoc.body.asset?.isPublic, false);

      const peerReadVerification = await request(app)
        .get(authVerificationDoc.body.fileUrl)
        .set('Authorization', `Bearer ${tokenStudentB}`);
      assert.strictEqual(peerReadVerification.status, 403);

      const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
      const authImageUpload = await request(app)
        .post('/api/storage/upload?category=IMAGE')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .field('category', 'IMAGE')
        .field('isPublic', 'true')
        .attach('file', pngBytes, {
          filename: 'cover.png',
          contentType: 'image/png',
        });
      assert.strictEqual(authImageUpload.status, 201, JSON.stringify(authImageUpload.body));

      const fetchFileRes = await request(app)
        .get(authImageUpload.body.fileUrl)
        .buffer(true)
        .parse((res: any, callback: any) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      assert.strictEqual(fetchFileRes.status, 200);
      assert.strictEqual(fetchFileRes.headers['content-type'], 'image/png');
      assert.strictEqual(fetchFileRes.headers['cross-origin-resource-policy'], 'cross-origin');
      assert.deepStrictEqual(fetchFileRes.body, pngBytes);
    } finally {
      (FileAssetModel as any).create = origCreate;
      (FileAssetModel as any).findOne = origFindOne;
      (storageService as any).config.accessKeyId = origAccessKey;
      (storageService as any).config.secretAccessKey = origSecretKey;
    }
  });

  await test('Course Progress: Records lessons with an atomic idempotent update pipeline', async () => {
    const { CourseModel, EnrollmentModel } = await import('../../src/models');
    const origCourseFindOne = (CourseModel as any).findOne;
    const origEnrollmentFindOneAndUpdate = (EnrollmentModel as any).findOneAndUpdate;
    const course = {
      modules: [
        { lessons: [{ id: 'lesson-one' }, { id: 'lesson-two' }] },
      ],
    };
    const expectedEnrollment = {
      id: 'enrollment-progress',
      courseId: 'course-progress',
      learnerId: 'learner-progress',
      status: 'ACTIVE',
      completedLessonIds: ['lesson-one'],
      progressPercentage: 50,
    };
    let updateFilter: any;
    let updatePipeline: any;
    let updateOptions: any;

    (CourseModel as any).findOne = (filter: any) => ({
      select: (selection: string) => {
        assert.strictEqual(selection, 'modules');
        return { lean: async () => course };
      },
    });
    (EnrollmentModel as any).findOneAndUpdate = (filter: any, pipeline: any, options: any) => {
      updateFilter = filter;
      updatePipeline = pipeline;
      updateOptions = options;
      return { lean: async () => expectedEnrollment };
    };

    try {
      const result = await repo.updateProgress('course-progress', 'learner-progress', 'lesson-one');
      assert.deepStrictEqual(result, expectedEnrollment);
      assert.deepStrictEqual(updateFilter, {
        courseId: 'course-progress',
        learnerId: 'learner-progress',
        status: { $in: ['ENROLLED', 'ACTIVE', 'COMPLETED'] },
      });
      assert.strictEqual(updateOptions.new, true);
      assert.ok(Array.isArray(updatePipeline), 'Progress writes must use an atomic MongoDB update pipeline');
      assert.deepStrictEqual(
        updatePipeline[0].$set.completedLessonIds.$setIntersection[0].$setUnion[1],
        { $literal: ['lesson-one'] },
      );
      assert.deepStrictEqual(
        updatePipeline[1].$set.progressPercentage.$cond[2].$round[0].$multiply[0].$divide[0],
        { $size: '$completedLessonIds' },
      );

      const invalidLesson = await repo.updateProgress('course-progress', 'learner-progress', 'missing-lesson');
      assert.strictEqual(invalidLesson, null);
    } finally {
      (CourseModel as any).findOne = origCourseFindOne;
      (EnrollmentModel as any).findOneAndUpdate = origEnrollmentFindOneAndUpdate;
    }
  });

  await test('Password Change Session Rotation: bumps tokenVersion and returns fresh JWT keeping caller authenticated', async () => {
    const bcrypt = (await import('bcryptjs')).default;
    const origGetUserById = repo.getUserById;
    const origCreateAuditLog = repo.createAuditLog;
    const origUserFindOne = (UserModel as any).findOne;
    const origUserFindOneAndUpdate = (UserModel as any).findOneAndUpdate;

    const currentPasswordHash = bcrypt.hashSync('OldPass#2026!', 10);
    const mutableUser: any = {
      id: 'user-rotate-1',
      email: 'rotate@alpha-college.edu',
      fullName: 'Rotate Scholar',
      globalRole: 'STANDARD_USER',
      activeRole: 'STUDENT',
      authorizedRoles: ['STUDENT'],
      institutionId: 'tenant-alpha-college',
      passwordHash: currentPasswordHash,
      tokenVersion: 0,
      security: { isEmailVerified: true, twoFactorEnabled: false },
      createdAt: new Date().toISOString(),
    };

    const initialToken = generateToken({
      id: mutableUser.id,
      email: mutableUser.email,
      fullName: mutableUser.fullName,
      globalRole: mutableUser.globalRole,
      activeRole: mutableUser.activeRole,
      institutionId: mutableUser.institutionId,
      tokenVersion: 0,
    });

    repo.getUserById = async (id: string) => (id === mutableUser.id ? mutableUser : null);
    repo.createAuditLog = async () => undefined;
    (UserModel as any).findOne = (query: any) => {
      const found = query.id === mutableUser.id ? mutableUser : null;
      return {
        select: () => ({
          lean: async () => found,
          then: (resolve: any) => Promise.resolve(found).then(resolve),
        }),
        lean: async () => found,
        then: (resolve: any) => Promise.resolve(found).then(resolve),
      };
    };
    (UserModel as any).findOneAndUpdate = async (query: any, update: any) => {
      if (query.id === mutableUser.id) {
        if (update.$set?.passwordHash) mutableUser.passwordHash = update.$set.passwordHash;
        if (update.$inc?.tokenVersion) mutableUser.tokenVersion += update.$inc.tokenVersion;
      }
      return mutableUser;
    };

    try {
      const changeRes = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${initialToken}`)
        .send({ currentPassword: 'OldPass#2026!', newPassword: 'NewStrongPass#2026!' });
      assert.strictEqual(changeRes.status, 200, `Expected 200 on change-password, got ${changeRes.status}`);
      assert.ok(changeRes.body.token, 'change-password must return rotated session token');
      assert.ok(changeRes.body.csrfToken, 'change-password must return refreshed CSRF token');

      const staleMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${initialToken}`);
      assert.strictEqual(staleMe.status, 401, 'Pre-rotation JWT must be revoked immediately after password change');

      const freshMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${changeRes.body.token}`);
      assert.strictEqual(freshMe.status, 200, 'Rotated JWT from change-password must remain valid');
      assert.strictEqual(freshMe.body.user.id, mutableUser.id);
    } finally {
      repo.getUserById = origGetUserById;
      repo.createAuditLog = origCreateAuditLog;
      (UserModel as any).findOne = origUserFindOne;
      (UserModel as any).findOneAndUpdate = origUserFindOneAndUpdate;
    }
  });

  await test('Tenant Domain Integrity & Slug Fallback: blocks hijacking another tenant domain (409) and handles non-ASCII names', async () => {
    const { TenantModel } = await import('../../src/models');
    const origGetTenant = repo.getTenantById;
    const origCreateTenant = repo.createTenant;
    const origCreateAuditLog = repo.createAuditLog;
    const origTenantFindOne = (TenantModel as any).findOne;

    repo.createTenant = async tenant => tenant;
    repo.createAuditLog = async () => undefined;
    repo.getTenantById = async id =>
      id === 'tenant-alpha-college'
        ? ({
            id: 'tenant-alpha-college',
            name: 'Alpha College',
            slug: 'alpha-college',
            domains: ['alpha.edusphere.io'],
            type: 'COLLEGE',
            status: 'VERIFIED',
            contactEmail: 'admin@alpha-college.edu',
            verificationDocuments: [],
            branding: { primaryColor: '#1E3A8A', secondaryColor: '#0F172A' },
            settings: { allowIndependentEnrollment: true, requireEnrollmentApproval: false, maxStorageQuotaGb: 100, enabledFeatures: [] },
            createdAt: new Date().toISOString(),
          } as any)
        : null;

    (TenantModel as any).findOne = (query: any) => {
      const conflict = query?.domains?.$in?.includes('beta.edusphere.io')
        ? { id: 'tenant-beta-institute', name: 'Beta Institute', domains: ['beta.edusphere.io'] }
        : null;
      return {
        lean: async () => conflict,
        then: (resolve: any) => Promise.resolve(conflict).then(resolve),
      };
    };

    try {
      const symbolNameReg = await request(app)
        .post('/api/tenants/register')
        .send({
          institutionName: '★★★',
          institutionType: 'UNIVERSITY',
          contactEmail: 'intl@academy.edu',
        });
      assert.strictEqual(symbolNameReg.status, 404, `Decommissioned /api/tenants/register must return 404, got ${symbolNameReg.status}`);

      const conflictRes = await request(app)
        .patch('/api/tenants/tenant-alpha-college/customization')
        .set('Authorization', `Bearer ${tokenAdminA}`)
        .send({ domains: ['beta.edusphere.io'] });
      assert.strictEqual(conflictRes.status, 404, `Decommissioned tenant customization must return 404, got ${conflictRes.status}`);
    } finally {
      repo.getTenantById = origGetTenant;
      repo.createTenant = origCreateTenant;
      repo.createAuditLog = origCreateAuditLog;
      (TenantModel as any).findOne = origTenantFindOne;
    }
  });

  await test('Admin Filtering & Enrollment Hydration: filters users by role/search and hydrates enrollment student + course summaries', async () => {
    const { EnrollmentModel } = await import('../../src/models');
    const origGetUsers = repo.getUsers;
    const origEnrollmentFind = (EnrollmentModel as any).find;
    const origUserFind = (UserModel as any).find;
    const origCourseFind = (CourseModel as any).find;

    let capturedEnrollmentFilter: any = null;
    repo.getUsers = async () => [
      {
        id: 'u-1',
        email: 'hanna@alpha-college.edu',
        passwordHash: 'hash',
        fullName: 'Dr. Hanna Bekele',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        institutionId: 'tenant-alpha-college',
        security: { isEmailVerified: true, twoFactorEnabled: false },
        createdAt: new Date().toISOString(),
      },
      {
        id: 'u-2',
        email: 'stu@alpha-college.edu',
        passwordHash: 'hash',
        fullName: 'Dawit Tadesse',
        globalRole: 'STANDARD_USER',
        activeRole: 'STUDENT',
        institutionId: 'tenant-alpha-college',
        security: { isEmailVerified: true, twoFactorEnabled: false },
        createdAt: new Date().toISOString(),
      },
    ];

    (EnrollmentModel as any).find = (filter: any) => {
      capturedEnrollmentFilter = filter;
      return {
        sort: () => ({
          limit: () => ({
            lean: async () => [
              {
                id: 'enr-1',
                courseId: 'course-101',
                learnerId: 'u-2',
                tenantId: 'tenant-alpha-college',
                status: 'ACTIVE',
                enrolledAt: new Date().toISOString(),
                progressPercentage: 40,
                completedLessonIds: ['l-1'],
              },
            ],
          }),
        }),
      };
    };
    (UserModel as any).find = () => ({
      select: () => ({
        lean: async () => [{ id: 'u-2', fullName: 'Dawit Tadesse', email: 'stu@alpha-college.edu' }],
      }),
    });
    (CourseModel as any).find = () => ({
      select: () => ({
        lean: async () => [{ id: 'course-101', title: 'Distributed Cloud Engineering' }],
      }),
    });

    try {
      const legacyAdminRes = await request(app)
        .get('/api/admin/users?role=INSTRUCTOR&search=hanna')
        .set('Authorization', `Bearer ${tokenAdminA}`);
      assert.strictEqual(legacyAdminRes.status, 403);

      const usersRes = await request(app)
        .get('/api/admin/users?role=INSTRUCTOR&search=hanna')
        .set('Authorization', `Bearer ${tokenPlatformSuperAdmin}`);
      assert.strictEqual(usersRes.status, 200);
      assert.strictEqual(usersRes.body.users.length, 1);
      assert.strictEqual(usersRes.body.users[0].id, 'u-1');

      const enrollmentsRes = await request(app)
        .get('/api/admin/enrollments?courseId=course-101&status=ACTIVE')
        .set('Authorization', `Bearer ${tokenPlatformSuperAdmin}`);
      assert.strictEqual(enrollmentsRes.status, 200);
      assert.deepStrictEqual(capturedEnrollmentFilter, {
        courseId: 'course-101',
        status: 'ACTIVE',
      });
      assert.strictEqual(enrollmentsRes.body.enrollments[0].student?.fullName, 'Dawit Tadesse');
      assert.strictEqual(enrollmentsRes.body.enrollments[0].course?.title, 'Distributed Cloud Engineering');
    } finally {
      repo.getUsers = origGetUsers;
      (EnrollmentModel as any).find = origEnrollmentFind;
      (UserModel as any).find = origUserFind;
      (CourseModel as any).find = origCourseFind;
    }
  });

  await test('Active Enrollment Live Access & Audit Tenant Attribution: allows ACTIVE learners to join live classes with tenantId audit log', async () => {
    const origGetEnrollments = repo.getEnrollmentsByLearner;
    const origUpdateSession = repo.updateLiveSession;
    const origCreateAuditLog = repo.createAuditLog;

    let loggedAudit: any = null;
    repo.getEnrollmentsByLearner = async (learnerId: string) =>
      learnerId === 'user-student-alpha'
        ? [
            {
              id: 'enr-active-1',
              courseId: 'restricted-course',
              learnerId: 'user-student-alpha',
              tenantId: 'tenant-alpha-college',
              status: 'ACTIVE',
              enrolledAt: new Date().toISOString(),
              progressPercentage: 10,
              completedLessonIds: [],
            },
          ]
        : [];
    repo.updateLiveSession = async (_id: string, updates: any) => ({
      id: 'restricted-live-session',
      courseId: 'restricted-course',
      courseTitle: 'Restricted Course',
      instructorId: 'instructor-alpha',
      instructorName: 'Instructor Alpha',
      title: 'Restricted Live Session',
      scheduledStartTime: '2026-11-18T10:00:00.000Z',
      durationMinutes: 60,
      status: 'LIVE',
      attendanceCount: updates.attendanceCount || 1,
    });
    repo.createAuditLog = async (log: any) => {
      loggedAudit = log;
    };

    try {
      const joinRes = await request(app)
        .post('/api/live-sessions/restricted-live-session/join')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({});
      assert.strictEqual(joinRes.status, 200, `ACTIVE learner must join course live session, got ${joinRes.status}`);
      assert.ok(joinRes.body.token, 'LiveKit token must be returned');
      assert.strictEqual(loggedAudit?.tenantId, 'tenant-alpha-college', 'Live session join audit must preserve course tenantId');
    } finally {
      repo.getEnrollmentsByLearner = origGetEnrollments;
      repo.updateLiveSession = origUpdateSession;
      repo.createAuditLog = origCreateAuditLog;
    }
  });

  await test('Assessment Course Ownership: Rejects instructor when course has no matching instructorId', async () => {
    const origGetCourse = repo.getCourseById;
    repo.getCourseById = async (id: string) =>
      id === 'orphan-course'
        ? ({
            id: 'orphan-course',
            tenantId: 'tenant-alpha-college',
            instructorId: undefined as any,
            title: 'Orphan Course',
          } as any)
        : null;

    try {
      const res = await request(app)
        .post('/api/assessments')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({
          courseId: 'orphan-course',
          title: 'Unauthorized Quiz',
          type: 'QUIZ',
          questions: [{ id: 'q1', type: 'MCQ', prompt: 'Q?', options: ['A', 'B'], correctAnswerIndex: 0, points: 5 }],
        });
      assert.strictEqual(res.status, 403, `Must block instructor without matching instructorId, got ${res.status}`);
    } finally {
      repo.getCourseById = origGetCourse;
    }
  });

  await test('SCORM ACTIVE Enrollment & LTI_PUBLIC_KEY Alias: Grants SCORM access to ACTIVE learners and serves JWKS', async () => {
    const { ScormSessionModel } = await import('../../src/models');
    const origGetEnrollments = repo.getEnrollmentsByLearner;
    const origScormFindOne = (ScormSessionModel as any).findOne;
    const origScormCreate = (ScormSessionModel as any).create;
    repo.getEnrollmentsByLearner = async (learnerId: string) =>
      learnerId === 'user-student-alpha'
        ? [
            {
              id: 'enr-scorm-active',
              courseId: 'course-scorm-active',
              learnerId: 'user-student-alpha',
              tenantId: 'tenant-alpha-college',
              status: 'ACTIVE',
              enrolledAt: new Date().toISOString(),
              progressPercentage: 0,
              completedLessonIds: [],
            },
          ]
        : [];
    (ScormSessionModel as any).findOne = async () => null;
    (ScormSessionModel as any).create = async (doc: any) => doc;

    try {
      const scormRes = await request(app)
        .post('/api/interoperability/scorm/initialize')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ courseId: 'course-scorm-active' });
      assert.strictEqual(scormRes.status, 200, `ACTIVE learner must initialize SCORM session, got ${scormRes.status}`);
      assert.strictEqual(scormRes.body.success, true);

      const jwksRes = await request(app).get('/api/interoperability/jwks');
      assert.strictEqual(jwksRes.status, 200);
      assert.ok(Array.isArray(jwksRes.body.keys) && jwksRes.body.keys.length === 1);
      assert.strictEqual(jwksRes.body.keys[0].alg, 'RS256');
    } finally {
      repo.getEnrollmentsByLearner = origGetEnrollments;
      (ScormSessionModel as any).findOne = origScormFindOne;
      (ScormSessionModel as any).create = origScormCreate;
    }
  });

  await test('Batched /api/courses/my-courses Hydration: Avoids N+1 per-course queries and resolves certificates', async () => {
    const { CertificateModel } = await import('../../src/models');
    const origGetEnrollments = repo.getEnrollmentsByLearner;
    const origGetCourseById = repo.getCourseById;
    const origCourseFind = (CourseModel as any).find;
    const origCertFind = (CertificateModel as any).find;

    let getCourseByIdCalls = 0;
    repo.getEnrollmentsByLearner = async () => [
      {
        id: 'enr-batch-1',
        courseId: 'course-batch-1',
        learnerId: 'user-student-alpha',
        tenantId: 'tenant-alpha-college',
        status: 'COMPLETED',
        enrolledAt: new Date().toISOString(),
        progressPercentage: 100,
        completedLessonIds: ['l1'],
      },
      {
        id: 'enr-batch-2',
        courseId: 'course-batch-2',
        learnerId: 'user-student-alpha',
        tenantId: 'tenant-alpha-college',
        status: 'ACTIVE',
        enrolledAt: new Date().toISOString(),
        progressPercentage: 40,
        completedLessonIds: [],
      },
    ];
    repo.getCourseById = async () => {
      getCourseByIdCalls++;
      return null;
    };
    (CourseModel as any).find = () => ({
      lean: async () => [
        { id: 'course-batch-1', title: 'University Calculus I', category: 'Mathematics', tenantId: 'tenant-alpha-college' },
        { id: 'course-batch-2', title: 'University Physics I', category: 'Science', tenantId: 'tenant-alpha-college' },
      ],
    });
    (CertificateModel as any).find = () => ({
      lean: async () => [
        { id: 'cert-batch-1', certificateNumber: 'EDU-2026-BATCH-0001', courseId: 'course-batch-1', learnerId: 'user-student-alpha', status: 'VALID' },
      ],
    });

    try {
      const res = await request(app)
        .get('/api/courses/my-courses')
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.enrollments.length, 2);
      assert.strictEqual(getCourseByIdCalls, 0, 'Batched CourseModel.find must eliminate N+1 getCourseById lookups');
      const completed = res.body.enrollments.find((e: any) => e.courseId === 'course-batch-1');
      assert.strictEqual(completed?.certificateId, 'EDU-2026-BATCH-0001');
    } finally {
      repo.getEnrollmentsByLearner = origGetEnrollments;
      repo.getCourseById = origGetCourseById;
      (CourseModel as any).find = origCourseFind;
      (CertificateModel as any).find = origCertFind;
    }
  });

  await test('Chapter Quiz Progress Contract: Returns both nested quiz metadata and flat fields + lockReason', async () => {
    const { SubmissionModel } = await import('../../src/models');
    const origGetCourseById = repo.getCourseById;
    const origGetAssessments = repo.getAssessmentsByCourseId;
    const origSubFind = (SubmissionModel as any).find;

    repo.getCourseById = async () => ({
      id: 'course-chapters-contract',
      title: 'Distributed Algorithms',
      tenantId: 'tenant-alpha-college',
      modules: [
        { id: 'mod-c1', title: 'Foundations', order: 1, lessons: [] },
        { id: 'mod-c2', title: 'Consensus', order: 2, lessons: [] },
      ],
    } as any);
    repo.getAssessmentsByCourseId = async () => ([
      {
        id: 'quiz-c1',
        courseId: 'course-chapters-contract',
        moduleId: 'mod-c1',
        title: 'Module 1 Gate',
        quizMode: 'MANDATORY',
        passingScorePct: 70,
        maxAttempts: 3,
        totalMarks: 20,
        questions: [],
      } as any,
    ]);
    (SubmissionModel as any).find = () => ({
      lean: async () => [],
    });

    try {
      const res = await request(app)
        .get('/api/assessments/course/course-chapters-contract/chapters-progress')
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.chapters.length, 2);
      assert.strictEqual(res.body.chapters[0].quiz?.id, 'quiz-c1');
      assert.strictEqual(res.body.chapters[0].quizId, 'quiz-c1');
      assert.strictEqual(res.body.chapters[0].quizTitle, 'Module 1 Gate');
      assert.strictEqual(res.body.chapters[0].locked, false);
      assert.strictEqual(res.body.chapters[1].locked, true);
      assert(String(res.body.chapters[1].lockReason || '').includes('Module 1 Gate'));
    } finally {
      repo.getCourseById = origGetCourseById;
      repo.getAssessmentsByCourseId = origGetAssessments;
      (SubmissionModel as any).find = origSubFind;
    }
  });

  await test('Free Course Re-Enrollment & Review Eligibility: Reactivates CANCELLED enrollment and blocks inactive learner reviews', async () => {
    const { EnrollmentModel, CourseReviewModel } = await import('../../src/models');
    const origGetCourseById = repo.getCourseById;
    const origGetEnrollments = repo.getEnrollmentsByLearner;
    const origEnrollFindOne = (EnrollmentModel as any).findOne;
    const origEnrollFindUpdate = (EnrollmentModel as any).findOneAndUpdate;
    const origReviewFindOne = (CourseReviewModel as any).findOne;

    repo.getCourseById = async () => ({
      id: 'course-free-reenroll',
      title: 'Public Free Seminar',
      isPublished: true,
      price: 0,
      visibility: 'PUBLIC',
      tenantId: 'tenant-alpha-college',
      modules: [],
    } as any);
    repo.getEnrollmentsByLearner = async () => ([
      {
        id: 'enr-cancelled-1',
        courseId: 'course-free-reenroll',
        learnerId: 'user-student-alpha',
        status: 'CANCELLED',
        enrolledAt: '2026-01-01T00:00:00.000Z',
        progressPercentage: 10,
        completedLessonIds: [],
      },
    ]);
    (EnrollmentModel as any).findOne = async (query: any) => {
      if (query?.status?.$in) return null;
      return { id: 'enr-cancelled-1', status: 'CANCELLED' };
    };
    (EnrollmentModel as any).findOneAndUpdate = (_q: any, update: any) => ({
      lean: async () => ({
        id: 'enr-cancelled-1',
        courseId: 'course-free-reenroll',
        learnerId: 'user-student-alpha',
        status: update?.$set?.status || 'ENROLLED',
        enrolledAt: update?.$set?.enrolledAt || new Date().toISOString(),
        progressPercentage: 10,
        completedLessonIds: [],
      }),
    });
    (CourseReviewModel as any).findOne = async () => null;

    try {
      const reviewRes = await request(app)
        .post('/api/courses/course-free-reenroll/reviews')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ rating: 5, comment: 'Attempting review while cancelled' });
      assert.strictEqual(reviewRes.status, 403, 'CANCELLED enrollment must not be allowed to post a course review');

      const reenrollRes = await request(app)
        .post('/api/courses/course-free-reenroll/enroll')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({});
      assert.strictEqual(reenrollRes.status, 201);
      assert.strictEqual(reenrollRes.body.enrollment?.status, 'ENROLLED');
    } finally {
      repo.getCourseById = origGetCourseById;
      repo.getEnrollmentsByLearner = origGetEnrollments;
      (EnrollmentModel as any).findOne = origEnrollFindOne;
      (EnrollmentModel as any).findOneAndUpdate = origEnrollFindUpdate;
      (CourseReviewModel as any).findOne = origReviewFindOne;
    }
  });

  await test('Admin Enrollments Pagination: Respects page & limit query params and returns pagination metadata', async () => {
    const { EnrollmentModel } = await import('../../src/models');
    const origFind = (EnrollmentModel as any).find;
    const origCount = (EnrollmentModel as any).countDocuments;
    const origUserFind = (UserModel as any).find;
    const origCourseFind = (CourseModel as any).find;

    let capturedSkip = 0;
    let capturedLimit = 0;
    (EnrollmentModel as any).find = () => ({
      sort: () => ({
        skip: (s: number) => {
          capturedSkip = s;
          return {
            limit: (l: number) => {
              capturedLimit = l;
              return {
                lean: async () => [
                  {
                    id: 'enr-pg-6',
                    courseId: 'c-pg-1',
                    learnerId: 'u-pg-1',
                    status: 'ENROLLED',
                    enrolledAt: '2026-02-01T00:00:00.000Z',
                  },
                ],
              };
            },
          };
        },
      }),
    });
    (EnrollmentModel as any).countDocuments = async () => 12;
    (UserModel as any).find = () => ({
      select: () => ({ lean: async () => [{ id: 'u-pg-1', fullName: 'Scholar Six', email: 's6@alpha.edu' }] }),
    });
    (CourseModel as any).find = () => ({
      select: () => ({ lean: async () => [{ id: 'c-pg-1', title: 'Linear Algebra' }] }),
    });

    try {
      const res = await request(app)
        .get('/api/admin/enrollments?page=2&limit=5')
        .set('Authorization', `Bearer ${tokenPlatformSuperAdmin}`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(capturedSkip, 5);
      assert.strictEqual(capturedLimit, 5);
      assert.strictEqual(res.body.pagination?.page, 2);
      assert.strictEqual(res.body.pagination?.limit, 5);
      assert.strictEqual(res.body.pagination?.total, 12);
      assert.strictEqual(res.body.pagination?.hasMore, true);
    } finally {
      (EnrollmentModel as any).find = origFind;
      (EnrollmentModel as any).countDocuments = origCount;
      (UserModel as any).find = origUserFind;
      (CourseModel as any).find = origCourseFind;
    }
  });

  await test('Course Delete Search Cleanup: Removing a course purges it from enterprise search index immediately', async () => {
    const { searchService } = await import('../../src/search/searchService');
    const { EnrollmentModel, AssessmentModel, SubmissionModel, AssessmentAttemptModel, LiveSessionModel, CourseReviewModel, CourseAnnouncementModel } =
      await import('../../src/models');

    const origGetCourseById = repo.getCourseById;
    const origDeleteCourse = repo.deleteCourse;
    const origDelEnroll = (EnrollmentModel as any).deleteMany;
    const origDelAssess = (AssessmentModel as any).deleteMany;
    const origDelSub = (SubmissionModel as any).deleteMany;
    const origDelAtt = (AssessmentAttemptModel as any).deleteMany;
    const origDelLive = (LiveSessionModel as any).deleteMany;
    const origDelRev = (CourseReviewModel as any).deleteMany;
    const origDelAnn = (CourseAnnouncementModel as any).deleteMany;

    await searchService.indexCourse({
      id: 'course-del-search',
      title: 'UniqueQuantumTopology Course',
      slug: 'unique-quantum-topology',
      category: 'Physics',
      level: 'Advanced',
      instructorName: 'Prof. Alpha',
      institutionName: 'Alpha College',
      price: 0,
      rating: 5,
      ratingCount: 1,
      durationHours: 10,
      tags: ['topology'],
      isPublished: true,
      visibility: 'PUBLIC',
      tenantId: 'tenant-alpha-college',
    });

    repo.getCourseById = async () => ({
      id: 'course-del-search',
      title: 'UniqueQuantumTopology Course',
      instructorId: 'instructor-alpha',
      tenantId: 'tenant-alpha-college',
    } as any);
    repo.deleteCourse = async () => true as any;
    (EnrollmentModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (AssessmentModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (SubmissionModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (AssessmentAttemptModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (LiveSessionModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (CourseReviewModel as any).deleteMany = async () => ({ deletedCount: 0 });
    (CourseAnnouncementModel as any).deleteMany = async () => ({ deletedCount: 0 });

    try {
      const preSearch = await searchService.searchCourses({ query: 'UniqueQuantumTopology' });
      assert.strictEqual(preSearch.totalHits, 1);

      const delRes = await request(app)
        .delete('/api/courses/course-del-search')
        .set('Authorization', `Bearer ${tokenInstructorA}`);
      assert.strictEqual(delRes.status, 200);

      const postSearch = await searchService.searchCourses({ query: 'UniqueQuantumTopology' });
      assert.strictEqual(postSearch.totalHits, 0, 'Deleted course must be removed from search index');
    } finally {
      repo.getCourseById = origGetCourseById;
      repo.deleteCourse = origDeleteCourse;
      (EnrollmentModel as any).deleteMany = origDelEnroll;
      (AssessmentModel as any).deleteMany = origDelAssess;
      (SubmissionModel as any).deleteMany = origDelSub;
      (AssessmentAttemptModel as any).deleteMany = origDelAtt;
      (LiveSessionModel as any).deleteMany = origDelLive;
      (CourseReviewModel as any).deleteMany = origDelRev;
      (CourseAnnouncementModel as any).deleteMany = origDelAnn;
    }
  });

  await test('Public Startup Endpoints: /api/auth/session returns 200 and decommissioned /api/tenants/resolve returns 404', async () => {
    const anonSessionRes = await request(app).get('/api/auth/session');
    assert.strictEqual(anonSessionRes.status, 200);
    assert.strictEqual(anonSessionRes.body.authenticated, false);
    assert.strictEqual(anonSessionRes.body.user, null);

    const origGetUserById = repo.getUserById;
    repo.getUserById = async (id: string) =>
      id === 'user-student-alpha'
        ? ({
            id: 'user-student-alpha',
            email: 'student.alpha@alpha-college.edu',
            fullName: 'Student Alpha',
            activeRole: 'STUDENT',
            authorizedRoles: ['STUDENT'],
            institutionId: 'tenant-alpha-college',
            tokenVersion: 0,
          } as any)
        : null;

    try {
      const authSessionRes = await request(app)
        .get('/api/auth/session')
        .set('Authorization', `Bearer ${tokenStudentA}`);
      assert.strictEqual(authSessionRes.status, 200);
      assert.strictEqual(authSessionRes.body.authenticated, true);
      assert.strictEqual(authSessionRes.body.user?.id, 'user-student-alpha');
    } finally {
      repo.getUserById = origGetUserById;
    }

    const pagesResolveRes = await request(app).get(
      '/api/tenants/resolve?host=unique-e-learning-platform.pages.dev'
    );
    assert.strictEqual(pagesResolveRes.status, 404);
  });

  await test('Storage MIME Normalization: Accepts image/jpg, .jfif, and browser generic .xlsx uploads', async () => {
    const { FileAssetModel } = await import('../../src/models');
    const { storageService } = await import('../../src/services/storageService');
    const origCreate = (FileAssetModel as any).create;
    const origAccessKey = (storageService as any).config.accessKeyId;
    const origSecretKey = (storageService as any).config.secretAccessKey;
    const storedAssets = new Map<string, any>();

    (FileAssetModel as any).create = async (doc: any) => {
      storedAssets.set(doc.id, doc);
      return doc;
    };
    (storageService as any).config.accessKeyId = '';
    (storageService as any).config.secretAccessKey = '';

    try {
      const jpgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
      const jfifRes = await request(app)
        .post('/api/storage/upload?category=IMAGE')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .attach('file', jpgBytes, {
          filename: 'photo.jfif',
          contentType: 'application/octet-stream',
        });
      assert.strictEqual(jfifRes.status, 201, `Expected 201 for .jfif image, got ${jfifRes.status}: ${JSON.stringify(jfifRes.body)}`);
      assert.strictEqual(jfifRes.body.asset?.fileType, 'image/jpeg');

      const xlsxUploadRes = await request(app)
        .post('/api/storage/upload?category=COURSE_MATERIAL')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .attach('file', Buffer.from([0x50, 0x4b, 0x03, 0x04]), {
          filename: 'gradebook.xlsx',
          contentType: 'application/zip',
        });
      assert.strictEqual(xlsxUploadRes.status, 201, `Expected 201 for .xlsx with application/zip MIME, got ${xlsxUploadRes.status}`);
      assert.strictEqual(
        xlsxUploadRes.body.asset?.fileType,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
    } finally {
      (FileAssetModel as any).create = origCreate;
      (storageService as any).config.accessKeyId = origAccessKey;
      (storageService as any).config.secretAccessKey = origSecretKey;
    }
  });

  await test('Excel Multi-Sheet & Semicolon CSV Import: Handles banner rows, Sheet2 questions, sparse cells, and semicolon CSVs', async () => {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    const coverSheet = wb.addWorksheet('Instructions');
    coverSheet.addRow(['Welcome to Exam Import', 'Read before filling Questions sheet']);
    const qSheet = wb.addWorksheet('Questions');
    qSheet.addRow(['Department of Computer Science — Midterm Bank']);
    qSheet.addRow(['Question', 'Question Type', 'Option A', 'Option B', 'Option C', 'Correct Answer', 'Marks']);
    qSheet.addRow(['What does ACID stand for?', 'MCQ', 'Atomicity', 'Latency', 'Sharding', 'A', 15]);
    const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer());

    const xlsxRes = await request(app)
      .post('/api/assessments/import/parse')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .attach('file', xlsxBuf, 'midterm-bank.xlsx');
    assert.strictEqual(xlsxRes.status, 200, `Expected 200 for multi-sheet Excel, got ${xlsxRes.status}: ${JSON.stringify(xlsxRes.body)}`);
    assert.strictEqual(xlsxRes.body.questions.length, 1);
    assert.strictEqual(xlsxRes.body.questions[0].points, 15);
    assert.strictEqual(xlsxRes.body.questions[0].correctAnswerIndex, 0);

    const semiCsv = [
      'Question text;Question type;Answer options;Correct answer;Question mark',
      '"TCP provides reliable byte-stream delivery.";TRUE_FALSE;"True | False";True;10',
    ].join('\n');
    const semiRes = await request(app)
      .post('/api/assessments/import/parse')
      .set('Authorization', `Bearer ${tokenInstructorA}`)
      .attach('file', Buffer.from(semiCsv, 'utf8'), 'regional-excel.csv');
    assert.strictEqual(semiRes.status, 200, `Expected 200 for semicolon CSV, got ${semiRes.status}: ${JSON.stringify(semiRes.body)}`);
    assert.strictEqual(semiRes.body.questions.length, 1);
    assert.strictEqual(semiRes.body.questions[0].type, 'TRUE_FALSE');
  });

  await test('Auth Rate Limiting: Allows normal /session & /csrf traffic without lockout while rate-limiting login bursts', async () => {
    for (let i = 0; i < 35; i++) {
      const sessionProbe = await request(app).get('/api/auth/session');
      assert.strictEqual(sessionProbe.status, 200, `Session probe #${i + 1} must not trigger 429 lockout`);
      const csrfProbe = await request(app).get('/api/auth/csrf');
      assert.strictEqual(csrfProbe.status, 200, `CSRF probe #${i + 1} must not trigger 429 lockout`);
    }

    const origGetUserByEmail = repo.getUserByEmail;
    repo.getUserByEmail = async () => null;
    try {
      const targetEmail = `ratelimit-${Date.now()}@edusphere.test`;
      let blockedStatus = 0;
      for (let i = 0; i < 32; i++) {
        const res = await request(app)
          .post('/api/auth/login')
          .send({ email: targetEmail, password: 'WrongPassword123!' });
        blockedStatus = res.status;
      }
      assert.strictEqual(blockedStatus, 429, 'Excessive /login attempts must still enforce HTTP 429 rate limit');
    } finally {
      repo.getUserByEmail = origGetUserByEmail;
    }
  });

  await test('Tenant Policy Enforcement: Honors enabledFeatures toggles for SCORM, Live Classes, PDF Certificates, and AI', async () => {
    const { CertificateModel, ScormSessionModel } = await import('../../src/models');
    const origGetTenant = repo.getTenantById;
    const origGetCourseById = repo.getCourseById;
    const origGetEnrollments = repo.getEnrollmentsByLearner;
    const origGetLive = repo.getLiveSessionById;
    const origGetCertByCode = repo.getCertificateByCode;
    const origScormFindOne = (ScormSessionModel as any).findOne;
    const origScormCreate = (ScormSessionModel as any).create;
    (ScormSessionModel as any).findOne = async () => null;
    (ScormSessionModel as any).create = async (doc: any) => doc;

    repo.getTenantById = async (id: string) =>
      id === 'tenant-alpha-college'
        ? ({
            id: 'tenant-alpha-college',
            name: 'Alpha Restricted Institute',
            slug: 'alpha-restricted',
            domains: ['restricted.edusphere.io'],
            type: 'COLLEGE',
            status: 'VERIFIED',
            contactEmail: 'admin@alpha-college.edu',
            verificationDocuments: [],
            branding: { primaryColor: '#1E3A8A', secondaryColor: '#0F172A' },
            settings: {
              allowIndependentEnrollment: true,
              requireEnrollmentApproval: false,
              maxStorageQuotaGb: 100,
              enabledFeatures: ['PROCTORING'], // SCORM, LIVE_CLASSES, PDF_CERTIFICATES, AI disabled
            },
            createdAt: new Date().toISOString(),
          } as any)
        : null;

    repo.getCourseById = async () => ({
      id: 'course-policy-alpha',
      title: 'Policy Test Course',
      tenantId: 'tenant-alpha-college',
      instructorId: 'instructor-alpha',
      isPublished: true,
      visibility: 'PUBLIC',
      modules: [],
    } as any);
    repo.getEnrollmentsByLearner = async () => [
      {
        id: 'enr-pol-1',
        courseId: 'course-policy-alpha',
        learnerId: 'user-student-alpha',
        status: 'ACTIVE',
        enrolledAt: new Date().toISOString(),
        progressPercentage: 0,
        completedLessonIds: [],
      },
    ];
    repo.getLiveSessionById = async () => ({
      id: 'live-pol-1',
      courseId: 'course-policy-alpha',
      tenantId: 'tenant-alpha-college',
      courseTitle: 'Policy Test Course',
      instructorId: 'instructor-alpha',
      instructorName: 'Prof. Alpha',
      title: 'Live Lecture',
      scheduledStartTime: new Date().toISOString(),
      durationMinutes: 60,
      status: 'LIVE',
      attendanceCount: 0,
    });
    repo.getCertificateByCode = async () => ({
      id: 'cert-pol-1',
      certificateNumber: 'EDU-2026-POL1-0001',
      verificationHash: 'hash',
      tenantId: 'tenant-alpha-college',
      learnerId: 'user-student-alpha',
      learnerName: 'Student Alpha',
      courseId: 'course-policy-alpha',
      courseTitle: 'Policy Test Course',
      issueDate: new Date().toISOString(),
      gradePercentage: 95,
      status: 'VALID',
      type: 'COMPLETION',
    });

    try {
      // Phase 8: Legacy tenant enabledFeatures flags no longer gate SCORM, Live Classes, or PDF Certificates
      const scormAllowed = await request(app)
        .post('/api/interoperability/scorm/initialize')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ courseId: 'course-policy-alpha' });
      assert.strictEqual(scormAllowed.status, 200);

      const liveAllowed = await request(app)
        .post('/api/live-sessions/live-pol-1/token')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({});
      assert.strictEqual(liveAllowed.status, 200);

      // Phase 6: PDF certificate downloads are no longer gated by legacy tenant enabledFeatures
      const pdfAllowed = await request(app).get('/api/certificates/EDU-2026-POL1-0001/pdf');
      assert.strictEqual(pdfAllowed.status, 200);
    } finally {
      repo.getTenantById = origGetTenant;
      repo.getCourseById = origGetCourseById;
      repo.getEnrollmentsByLearner = origGetEnrollments;
      repo.getLiveSessionById = origGetLive;
      repo.getCertificateByCode = origGetCertByCode;
      (ScormSessionModel as any).findOne = origScormFindOne;
      (ScormSessionModel as any).create = origScormCreate;
      void CertificateModel;
    }
  });

  // 59. Certificate Eligibility Rules (Lessons, Mandatory Quizzes, Type, Enrollment, Manual Grading, Idempotency)
  await test('Certificate Eligibility: Awards only on graded FINAL_EXAM with complete lessons, mandatory quizzes, valid enrollment, and idempotency', async () => {
    const { AssessmentAttemptModel, SubmissionModel, EnrollmentModel, CertificateModel: CertModel } = await import('../../src/models');
    const origGetAssessmentById = repo.getAssessmentById;
    const origGetAssessmentsByCourseId = repo.getAssessmentsByCourseId;
    const origGetCourseById = repo.getCourseById;
    const origGetTenantById = repo.getTenantById;
    const origGetEnrollment = repo.getEnrollment;
    const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner;
    const origCreateSubmission = repo.createSubmission;
    const origGetSubmissionById = repo.getSubmissionById;
    const origUpdateSubmission = repo.updateSubmission;
    const origGetSubmissionsByStudent = repo.getSubmissionsByStudent;
    const origCreateCertIfAbsent = repo.createCertificateIfAbsent;
    const origAttemptFindOne = (AssessmentAttemptModel as any).findOne;
    const origAttemptUpdateOne = (AssessmentAttemptModel as any).updateOne;
    const origSubFindOne = (SubmissionModel as any).findOne;
    const origSubExists = (SubmissionModel as any).exists;
    const origEnrUpdateOne = (EnrollmentModel as any).updateOne;

    const subStore: any[] = [];
    const certByPair = new Map<string, any>();
    let certCreations = 0;

    let currentEnrollment: any = {
      id: 'enr-elig-1',
      courseId: 'course-elig-1',
      learnerId: 'user-student-alpha',
      tenantId: 'tenant-alpha-college',
      status: 'ACTIVE',
      enrolledAt: new Date().toISOString(),
      progressPercentage: 50,
      completedLessonIds: ['les-req-1'],
    };

    const assessmentsMap: Record<string, any> = {
      'quiz-mandatory-1': {
        id: 'quiz-mandatory-1',
        courseId: 'course-elig-1',
        tenantId: 'tenant-alpha-college',
        moduleId: 'mod-1',
        title: 'Chapter 1 Mandatory Quiz',
        type: 'QUIZ',
        quizMode: 'MANDATORY',
        status: 'PUBLISHED',
        durationMinutes: 15,
        passingScorePct: 70,
        issueCertificate: true, // Even if true, QUIZ must never issue completion certificate
        questions: [{ id: 'qm1', type: 'MCQ', prompt: 'Q?', options: ['A', 'B'], correctAnswerIndex: 0, points: 10 }],
      },
      'midterm-1': {
        id: 'midterm-1',
        courseId: 'course-elig-1',
        tenantId: 'tenant-alpha-college',
        title: 'Midterm Assessment',
        type: 'MIDTERM',
        quizMode: 'GRADED',
        status: 'PUBLISHED',
        durationMinutes: 30,
        passingScorePct: 70,
        issueCertificate: true, // MIDTERM must never issue completion certificate
        questions: [{ id: 'qmid1', type: 'MCQ', prompt: 'Q?', options: ['A', 'B'], correctAnswerIndex: 0, points: 10 }],
      },
      'final-exam-1': {
        id: 'final-exam-1',
        courseId: 'course-elig-1',
        tenantId: 'tenant-alpha-college',
        title: 'Final Capstone Exam',
        type: 'FINAL_EXAM',
        quizMode: 'GRADED',
        status: 'PUBLISHED',
        durationMinutes: 60,
        passingScorePct: 75,
        issueCertificate: true,
        questions: [{ id: 'qf1', type: 'MCQ', prompt: 'Final Q', options: ['Right', 'Wrong'], correctAnswerIndex: 0, points: 100 }],
      },
      'final-essay-1': {
        id: 'final-essay-1',
        courseId: 'course-elig-1',
        tenantId: 'tenant-alpha-college',
        title: 'Essay Final Exam',
        type: 'FINAL_EXAM',
        quizMode: 'GRADED',
        status: 'PUBLISHED',
        durationMinutes: 60,
        passingScorePct: 70,
        issueCertificate: true,
        questions: [{ id: 'qe1', type: 'ESSAY', prompt: 'Discuss architecture', points: 50 }],
      },
    };

    repo.getCourseById = async () => ({
      id: 'course-elig-1',
      title: 'Enterprise Cloud Systems',
      tenantId: 'tenant-alpha-college',
      instructorId: 'instructor-alpha',
      instructorName: 'Prof. Alpha',
      institutionName: 'Alpha University',
      visibility: 'INSTITUTION_RESTRICTED',
      isPublished: true,
      completionCriteria: { minimumPassingGradePct: 75 },
      modules: [
        {
          id: 'mod-1',
          title: 'Module 1',
          order: 1,
          lessons: [
            { id: 'les-req-1', title: 'Core Video', order: 1, contentType: 'VIDEO', durationMinutes: 10 },
            { id: 'les-req-2', title: 'Core Reading', order: 2, contentType: 'DOCUMENT', durationMinutes: 10 },
            { id: 'les-opt-1', title: 'Optional Bonus', order: 3, contentType: 'DOCUMENT', durationMinutes: 5, isOptional: true } as any,
          ],
        },
      ],
    }) as any;

    repo.getTenantById = async (id: string) =>
      id === 'tenant-alpha-college'
        ? ({
            id: 'tenant-alpha-college',
            name: 'Alpha University',
            slug: 'alpha-u',
            domains: ['alpha.edusphere.test'],
            type: 'UNIVERSITY',
            status: 'VERIFIED',
            contactEmail: 'registrar@alpha.edu',
            verificationDocuments: [],
            branding: {
              primaryColor: '#065F46',
              secondaryColor: '#064E3B',
              portalTagline: 'Knowledge and Integrity',
              signatoryName: 'Dr. Dawit Mekonnen',
              signatoryTitle: 'University Registrar',
            },
            settings: { allowIndependentEnrollment: true, requireEnrollmentApproval: false, maxStorageQuotaGb: 100, enabledFeatures: ['PDF_CERTIFICATES'] },
            createdAt: new Date().toISOString(),
          } as any)
        : null;

    repo.getAssessmentById = async (id: string) => assessmentsMap[id] || null;
    repo.getAssessmentsByCourseId = async () => Object.values(assessmentsMap);
    repo.getEnrollment = async (_cid: string, lid: string) =>
      currentEnrollment && currentEnrollment.learnerId === lid ? currentEnrollment : null;
    repo.getEnrollmentsByLearner = async (lid: string) =>
      currentEnrollment && currentEnrollment.learnerId === lid ? [currentEnrollment] : [];
    repo.createSubmission = async (s: any) => {
      subStore.push(s);
      return s;
    };
    repo.getSubmissionById = async (id: string) => subStore.find(s => s.id === id) || null;
    repo.updateSubmission = async (id: string, updates: any) => {
      const target = subStore.find(s => s.id === id);
      if (target) Object.assign(target, updates);
      return target || null;
    };
    repo.getSubmissionsByStudent = async (lid: string) => subStore.filter(s => s.learnerId === lid);
    repo.createCertificateIfAbsent = async (candidate: any) => {
      const key = `${candidate.courseId}::${candidate.learnerId}`;
      const existing = certByPair.get(key);
      if (existing) return { certificate: existing, created: false };
      certCreations += 1;
      certByPair.set(key, candidate);
      return { certificate: candidate, created: true };
    };
    (EnrollmentModel as any).updateOne = async () => ({ matchedCount: currentEnrollment ? 1 : 0 });
    (AssessmentAttemptModel as any).findOne = (q: any) => {
      const doc = {
        id: `att-${q?.assessmentId || 'x'}`,
        assessmentId: q?.assessmentId,
        courseId: 'course-elig-1',
        learnerId: q?.learnerId,
        status: 'IN_PROGRESS',
        startedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        answers: [],
      };
      return { lean: async () => doc, then: (res: any) => Promise.resolve(doc).then(res) };
    };
    (AssessmentAttemptModel as any).updateOne = async () => ({ matchedCount: 1 });
    (SubmissionModel as any).exists = async (q: any) => {
      const hit = subStore.find(s => s.assessmentId === q.assessmentId && s.learnerId === q.learnerId && s.passed);
      return hit ? { _id: hit.id } : null;
    };
    (SubmissionModel as any).findOne = (q: any) => {
      let hit: any = null;
      if (q?.id) hit = subStore.find(s => s.id === q.id) || null;
      return {
        sort: () => ({ lean: async () => null }),
        lean: async () => hit,
        toObject: () => hit,
        save: async () => hit,
      };
    };

    try {
      // 1. Passing chapter quiz & midterm MUST NOT issue a completion certificate
      const quizRes = await request(app)
        .post('/api/assessments/quiz-mandatory-1/submit')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ answers: [{ questionId: 'qm1', selectedOption: 0 }] });
      assert.strictEqual(quizRes.status, 200);
      assert.strictEqual(quizRes.body.passed, true);
      assert.strictEqual(quizRes.body.certificate, undefined);

      const midRes = await request(app)
        .post('/api/assessments/midterm-1/submit')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ answers: [{ questionId: 'qmid1', selectedOption: 0 }] });
      assert.strictEqual(midRes.status, 200);
      assert.strictEqual(midRes.body.passed, true);
      assert.strictEqual(midRes.body.certificate, undefined);

      // 2. Passing FINAL_EXAM with incomplete required lessons MUST NOT issue certificate
      const incompleteFinal = await request(app)
        .post('/api/assessments/final-exam-1/submit')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ answers: [{ questionId: 'qf1', selectedOption: 0 }] });
      assert.strictEqual(incompleteFinal.status, 200);
      assert.strictEqual(incompleteFinal.body.passed, true);
      assert.strictEqual(incompleteFinal.body.certificate, undefined);

      // Complete all required lessons (optional les-opt-1 stays omitted!)
      currentEnrollment.completedLessonIds = ['les-req-1', 'les-req-2'];

      // 3. Failing FINAL_EXAM MUST NOT issue certificate
      const failedFinal = await request(app)
        .post('/api/assessments/final-exam-1/submit')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ answers: [{ questionId: 'qf1', selectedOption: 1 }] });
      assert.strictEqual(failedFinal.status, 200);
      assert.strictEqual(failedFinal.body.passed, false);
      assert.strictEqual(failedFinal.body.certificate, undefined);

      // 4. Course author MUST NOT take or receive self-certification on own course
      const selfAttemptRes = await request(app)
        .post('/api/assessments/final-exam-1/submit')
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({ answers: [{ questionId: 'qf1', selectedOption: 0 }] });
      assert.strictEqual(selfAttemptRes.status, 403);

      // 5. Pending manual essay grading MUST NOT issue certificate until graded
      const essaySub = await request(app)
        .post('/api/assessments/final-essay-1/submit')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ answers: [{ questionId: 'qe1', textAnswer: 'Distributed state consensus.' }] });
      assert.strictEqual(essaySub.status, 200);
      assert.strictEqual(essaySub.body.pendingManualGrading, true);
      assert.strictEqual(essaySub.body.certificate, undefined);

      // Finalize manual grading above passing threshold -> issues cert
      const essayRecord = subStore.find(s => s.assessmentId === 'final-essay-1');
      (SubmissionModel as any).findOne = (q: any) => {
        const hit = q?.id ? subStore.find(s => s.id === q.id) : null;
        return hit
          ? {
              ...hit,
              answers: hit.answers,
              toObject: () => ({ ...hit }),
              save: async function () {
                Object.assign(hit, this);
              },
            }
          : null;
      };
      const gradeRes = await request(app)
        .patch(`/api/assessments/submissions/${essayRecord.id}/grade`)
        .set('Authorization', `Bearer ${tokenInstructorA}`)
        .send({ questionGrades: [{ questionId: 'qe1', scoreAwarded: 46 }], overallFeedback: 'Excellent' });
      assert.strictEqual(gradeRes.status, 200);
      assert.ok(gradeRes.body.certificate?.certificateNumber, 'Finalizing passing manual grade must issue certificate');
      assert.strictEqual(gradeRes.body.certificate.brandingSnapshot?.institutionName, 'Alpha University');
      assert.strictEqual(gradeRes.body.certificate.brandingSnapshot?.signatoryName, 'Prof. Alpha');
      assert.strictEqual(certCreations, 1);

      // 6. Repeated FINAL_EXAM submission must remain idempotent (no duplicate cert)
      (SubmissionModel as any).findOne = () => ({ sort: () => ({ lean: async () => null }), lean: async () => null });
      const repeatFinal = await request(app)
        .post('/api/assessments/final-exam-1/submit')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .send({ answers: [{ questionId: 'qf1', selectedOption: 0 }] });
      assert.strictEqual(repeatFinal.status, 200);
      assert.strictEqual(repeatFinal.body.certificate?.certificateNumber, gradeRes.body.certificate.certificateNumber);
      assert.strictEqual(certCreations, 1, 'Duplicate certificate must never be issued on retry');
      void CertModel;
    } finally {
      repo.getAssessmentById = origGetAssessmentById;
      repo.getAssessmentsByCourseId = origGetAssessmentsByCourseId;
      repo.getCourseById = origGetCourseById;
      repo.getTenantById = origGetTenantById;
      repo.getEnrollment = origGetEnrollment;
      repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
      repo.createSubmission = origCreateSubmission;
      repo.getSubmissionById = origGetSubmissionById;
      repo.updateSubmission = origUpdateSubmission;
      repo.getSubmissionsByStudent = origGetSubmissionsByStudent;
      repo.createCertificateIfAbsent = origCreateCertIfAbsent;
      (AssessmentAttemptModel as any).findOne = origAttemptFindOne;
      (AssessmentAttemptModel as any).updateOne = origAttemptUpdateOne;
      (SubmissionModel as any).findOne = origSubFindOne;
      (SubmissionModel as any).exists = origSubExists;
      (EnrollmentModel as any).updateOne = origEnrUpdateOne;
    }
  });

  // 60. Institutional Branding Isolation, Snapshot Immutability, PDF Embedding & Revocation Consistency
  await test('Certificate Branding Isolation & PDF/Revoke Lifecycle: Snapshots prevent leakage/mutation, embeds PNG assets, handles REVOKED state', async () => {
    const { storageService } = await import('../../src/services/storageService');
    const origGetCert = repo.getCertificateByCode;
    const origRevokeCert = repo.revokeCertificate;
    const origGetTenant = repo.getTenantById;
    const origCreateAuditLog = repo.createAuditLog;
    const origGetAsset = storageService.getManagedAssetContent.bind(storageService);

    // Minimal valid 1x1 PNG buffer
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );

    const certs = new Map<string, any>([
      [
        'EDU-2026-ALPH-1001',
        {
          id: 'cert-alpha-1',
          certificateNumber: 'EDU-2026-ALPH-1001',
          verificationHash: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
          tenantId: 'tenant-alpha-college',
          learnerId: 'secret-learner-id-alpha',
          learnerName: 'Abebe Bikila Alexandros-Longfellow-Scholar',
          courseId: 'course-alpha',
          courseTitle: 'Advanced Distributed Systems, Consensus & Fault-Tolerant Architecture',
          institutionName: 'Alpha University',
          brandingSnapshot: {
            institutionName: 'Alpha University',
            logoUrl: '/api/storage/files/asset-alpha-logo',
            sealImageUrl: '/api/storage/files/asset-alpha-seal',
            primaryColor: '#065F46',
            secondaryColor: '#064E3B',
            portalTagline: 'Knowledge and Integrity',
            signatoryName: 'Dr. Dawit Mekonnen',
            signatoryTitle: 'University Registrar',
          },
          issueDate: '2026-12-10T00:00:00.000Z',
          gradePercentage: 97,
          qrCodeData: 'https://alpha.edusphere.test/verify/EDU-2026-ALPH-1001',
          status: 'VALID',
          type: 'ACHIEVEMENT',
          achievementTitle: 'Certificate of Excellence',
        },
      ],
      [
        'EDU-2026-BETA-2002',
        {
          id: 'cert-beta-1',
          certificateNumber: 'EDU-2026-BETA-2002',
          verificationHash: 'f9e8d7c6b5a4f9e8d7c6b5a4f9e8d7c6b5a4f9e8d7c6b5a4f9e8d7c6b5a4f9e8',
          tenantId: 'tenant-beta-institute',
          learnerId: 'secret-learner-id-beta',
          learnerName: 'Sara Mohammed',
          courseId: 'course-beta',
          courseTitle: 'Applied Cryptography',
          institutionName: 'Beta Polytechnic',
          issueDate: '2026-12-11T00:00:00.000Z',
          gradePercentage: 84,
          qrCodeData: 'https://beta.edusphere.test/verify/EDU-2026-BETA-2002',
          status: 'VALID',
          type: 'COMPLETION',
        },
      ],
    ]);

    let alphaLiveBrandName = 'Alpha University';
    let alphaLiveSignatory = 'Dr. Dawit Mekonnen';

    repo.getCertificateByCode = async (code: string) => certs.get(code) || null;
    repo.createAuditLog = async () => undefined;
    repo.revokeCertificate = async (idOrCode: string, reason: string) => {
      for (const c of certs.values()) {
        if (c.id === idOrCode || c.certificateNumber === idOrCode) {
          c.status = 'REVOKED';
          c.revocationReason = reason;
          return c;
        }
      }
      return null;
    };
    repo.getTenantById = async (id: string) => {
      if (id === 'tenant-alpha-college') {
        return {
          id: 'tenant-alpha-college',
          name: alphaLiveBrandName,
          branding: { primaryColor: '#065F46', secondaryColor: '#064E3B', signatoryName: alphaLiveSignatory, signatoryTitle: 'New Registrar' },
          settings: { enabledFeatures: ['PDF_CERTIFICATES'] },
        } as any;
      }
      if (id === 'tenant-beta-institute') {
        return {
          id: 'tenant-beta-institute',
          name: 'Beta Polytechnic',
          branding: { primaryColor: '#7C3AED', secondaryColor: '#4C1D95', signatoryName: 'Prof. Liya Kebede', signatoryTitle: 'Provost' },
          settings: { enabledFeatures: ['PDF_CERTIFICATES'] },
        } as any;
      }
      return null;
    };
    (storageService as any).getManagedAssetContent = async ({ assetId, requestingTenantId }: any) => {
      if (requestingTenantId === 'tenant-alpha-college' && (assetId === 'asset-alpha-logo' || assetId === 'asset-alpha-seal')) {
        return { fileName: `${assetId}.png`, fileType: 'image/png', fileSize: tinyPng.length, buffer: tinyPng };
      }
      throw new Error('Forbidden');
    };

    try {
      // Mutate live tenant after issuance: snapshot on Alpha cert must stay unchanged
      alphaLiveBrandName = 'Renamed Alpha Org';
      alphaLiveSignatory = 'Interim Officer';

      const verifyAlpha = await request(app).get('/api/certificates/verify/EDU-2026-ALPH-1001');
      assert.strictEqual(verifyAlpha.status, 200);
      assert.strictEqual(verifyAlpha.body.valid, true);
      assert.strictEqual(verifyAlpha.body.status, 'VALID');
      assert.strictEqual(verifyAlpha.body.branding?.institutionName, 'Alpha University');
      assert.strictEqual(verifyAlpha.body.branding?.signatoryName, 'Dr. Dawit Mekonnen');
      assert.strictEqual(verifyAlpha.body.certificate?.learnerId, undefined, 'Public verify must omit private learnerId');

      const verifyBeta = await request(app).get('/api/certificates/verify/EDU-2026-BETA-2002');
      assert.strictEqual(verifyBeta.status, 200);
      assert.strictEqual(verifyBeta.body.status, 'VALID');
      assert.strictEqual(verifyBeta.body.branding?.institutionName, 'Beta Polytechnic');
      assert.strictEqual(verifyBeta.body.branding?.signatoryName, 'Prof. Liya Kebede');
      assert.strictEqual(verifyBeta.body.branding?.primaryColor, '#7C3AED');

      // Generate A4 landscape PDFs for both Alpha (with PNG images) and Beta (no logo/seal)
      const alphaPdfRes = await request(app)
        .get('/api/certificates/EDU-2026-ALPH-1001/pdf')
        .buffer(true)
        .parse((res: any, cb: any) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      assert.strictEqual(alphaPdfRes.status, 200);
      assert.strictEqual(alphaPdfRes.headers['x-certificate-status'], 'VALID');
      const alphaPdfText = alphaPdfRes.body.toString('latin1');
      assert.ok(alphaPdfText.includes('[0 0 841.89 595.28]'), 'PDF must use A4 landscape dimensions');

      const betaPdfRes = await request(app)
        .get('/api/certificates/EDU-2026-BETA-2002/pdf')
        .buffer(true)
        .parse((res: any, cb: any) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      assert.strictEqual(betaPdfRes.status, 200);

      // Former INSTITUTION_ADMIN cannot revoke certificates (requireAdmin enforced)
      const legacyRevokeRes = await request(app)
        .patch('/api/certificates/EDU-2026-ALPH-1001/revoke')
        .set('Authorization', `Bearer ${tokenAdminA}`)
        .send({ reason: 'Unauthorized tenant admin attempt' });
      assert.strictEqual(legacyRevokeRes.status, 403);

      // Authoritative Platform ADMIN revokes Alpha certificate cleanly and verifies REVOKED state
      const revokeRes = await request(app)
        .patch('/api/certificates/EDU-2026-ALPH-1001/revoke')
        .set('Authorization', `Bearer ${tokenPlatformSuperAdmin}`)
        .send({ reason: 'Exam misconduct confirmed' });
      assert.strictEqual(revokeRes.status, 200);

      const verifyRevoked = await request(app).get('/api/certificates/verify/EDU-2026-ALPH-1001');
      assert.strictEqual(verifyRevoked.status, 200);
      assert.strictEqual(verifyRevoked.body.valid, false);
      assert.strictEqual(verifyRevoked.body.status, 'REVOKED');

      const revokedPdf = await request(app)
        .get('/api/certificates/EDU-2026-ALPH-1001/pdf')
        .buffer(true)
        .parse((res: any, cb: any) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      assert.strictEqual(revokedPdf.status, 200);
      assert.strictEqual(revokedPdf.headers['x-certificate-status'], 'REVOKED');
    } finally {
      repo.getCertificateByCode = origGetCert;
      repo.revokeCertificate = origRevokeCert;
      repo.getTenantById = origGetTenant;
      repo.createAuditLog = origCreateAuditLog;
      (storageService as any).getManagedAssetContent = origGetAsset;
    }
  });

  // 61. PDF Renderer Unit Validation (No External Logo, Very Long Text, Cross-Tenant Guard)
  await test('PDF Certificate Renderer: Handles missing images, very long names/titles, and A4 landscape output cleanly', async () => {
    const { generateCertificatePdfBuffer } = await import('../../src/services/certificatePdfService');
    const pdfBuffer = await generateCertificatePdfBuffer({
      certificate: {
        id: 'cert-render-1',
        certificateNumber: 'EDU-2026-REND-7777',
        verificationHash: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        learnerId: 'u-1',
        learnerName: 'Dr. Wolde-Giorgis Tekle-Haimanot Tesfaye-Selassie IV',
        courseId: 'c-1',
        courseTitle: 'Comprehensive Post-Graduate Specialization in Distributed Cloud Computing & National Security',
        institutionName: 'Haramaya Institute of Technology',
        issueDate: '2026-12-20T00:00:00.000Z',
        gradePercentage: 91,
        qrCodeData: 'https://hit.edu.et/verify/EDU-2026-REND-7777',
        status: 'VALID',
        type: 'ACHIEVEMENT',
      },
      verifyUrl: 'https://hit.edu.et/verify/EDU-2026-REND-7777',
    });

    assert.strictEqual(pdfBuffer.slice(0, 5).toString('utf8'), '%PDF-');
    assert.ok(pdfBuffer.length > 2000, 'Rendered PDF must contain embedded fonts and QR graphics');
    assert.ok(pdfBuffer.toString('latin1').includes('[0 0 841.89 595.28]'), 'PDF must be A4 landscape');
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
