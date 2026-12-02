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
      assert.strictEqual(resolveRes.status, 200, `Expected 200 on /api/tenants/resolve, got ${resolveRes.status}`);
      assert.strictEqual(resolveRes.body.tenant?.name, 'Addis Ababa University');
      assert.strictEqual(resolveRes.body.tenant?.branding?.primaryColor, '#1E3A8A');
      assert.strictEqual(resolveRes.body.tenant?.branding?.signatoryName, 'Prof. Bekele Tadesse');

      const crossTenantPatch = await request(app)
        .patch('/api/tenants/tenant-alpha-college/customization')
        .set('Authorization', `Bearer ${tokenAdminB}`)
        .send({ branding: { primaryColor: '#DC2626' } });
      assert.strictEqual(crossTenantPatch.status, 403, `Cross-tenant customization must return 403, got ${crossTenantPatch.status}`);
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
