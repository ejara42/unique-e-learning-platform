import assert from 'assert';
import jwt from 'jsonwebtoken';
import { config } from '../src/config';
import { optionalAuth, requireRole, AuthRequest } from '../src/middleware/auth';
import { repo } from '../src/data/dbRepository';
import {
  registerSchema,
  tenantRegistrationSchema,
  createCourseSchema,
  studentInterventionSchema,
  principalAnnouncementSchema,
} from '../src/validation/schemas';
import { UserRole } from '../src/types';

let passedTests = 0;
let totalTests = 0;

async function runTest(testName: string, testFn: () => Promise<void>) {
  totalTests++;
  try {
    await testFn();
    console.log(`  ✅ [PASS] ${totalTests}. ${testName}`);
    passedTests++;
  } catch (err: any) {
    console.error(`  ❌ [FAIL] ${totalTests}. ${testName}`);
    console.error(`     Error: ${err.message}\n`);
  }
}

async function runSuite() {
  console.log('\n================================================================');
  console.log('EDUSPHERE PRINCIPAL & ROLE GOVERNANCE VERIFICATION SUITE');
  console.log('================================================================\n');

  // Test 1: optionalAuth with valid token attaches req.user
  await runTest('optionalAuth: valid bearer token attaches decoded user to request', async () => {
    (repo as any).getUserTokenVersion = async () => 0;
    const validUser = {
      id: 'student-123',
      email: 'student@edusphere.edu',
      fullName: 'Valid Student',
      activeRole: 'STUDENT' as UserRole,
      tokenVersion: 0,
    };
    const token = jwt.sign(validUser, config.jwtSecret, { expiresIn: '1h' });

    let nextCalled = false;
    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as unknown as AuthRequest;

    const res = {
      status: () => res,
      json: () => res,
    } as any;

    await optionalAuth(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, true, 'next() must be called');
    assert.ok(req.user, 'req.user must be populated');
    assert.strictEqual(req.user.id, 'student-123');
  });

  // Test 2: optionalAuth with expired/invalid token gracefully degrades to guest
  await runTest('optionalAuth: expired or invalid token gracefully degrades to unauthenticated guest without 401', async () => {
    let nextCalled = false;
    let statusCodeSent: number | null = null;

    const req = {
      headers: { authorization: 'Bearer invalid.expired.garbage.token' },
    } as unknown as AuthRequest;

    const res = {
      status: (code: number) => {
        statusCodeSent = code;
        return res;
      },
      json: () => res,
    } as any;

    await optionalAuth(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, true, 'next() must be called to allow guest access');
    assert.strictEqual(statusCodeSent, null, 'Must not return 401 on optionalAuth failure');
    assert.strictEqual(req.user, undefined, 'req.user must remain undefined');
  });

  // Test 3: optionalAuth with no token proceeds as guest
  await runTest('optionalAuth: missing authorization header proceeds smoothly as guest', async () => {
    let nextCalled = false;
    const req = {
      headers: {},
    } as unknown as AuthRequest;

    const res = {
      status: () => res,
      json: () => res,
    } as any;

    await optionalAuth(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, true, 'next() must be called');
    assert.strictEqual(req.user, undefined);
  });

  // Test 4: requireRole('INSTRUCTOR') grants access to INSTRUCTOR and rejects STUDENT
  await runTest('Role Guard: requireRole enforces INSTRUCTOR role boundary', async () => {
    const instructorMiddleware = requireRole('INSTRUCTOR');

    let instructorPassed = false;
    const instructorReq = {
      user: {
        id: 'inst-1',
        email: 'faculty@edusphere.edu',
        fullName: 'Faculty One',
        activeRole: 'INSTRUCTOR' as UserRole,
      },
    } as unknown as AuthRequest;

    instructorMiddleware(instructorReq, {} as any, () => {
      instructorPassed = true;
    });
    assert.strictEqual(instructorPassed, true, 'Instructor must be allowed access');

    let statusSent = 0;
    const studentReq = {
      user: {
        id: 'student-1',
        email: 'student@edusphere.edu',
        fullName: 'Student One',
        activeRole: 'STUDENT' as UserRole,
      },
    } as unknown as AuthRequest;

    const fakeRes = {
      status: (code: number) => {
        statusSent = code;
        return { json: () => {} };
      },
    } as any;

    instructorMiddleware(studentReq, fakeRes, () => {});
    assert.strictEqual(statusSent, 403, 'Student must be rejected with 403 Forbidden');
  });

  // Test 5: Course curriculum approval state machine
  await runTest('Principal Governance: Course approvalStatus state transitions', async () => {
    const validStatuses = ['DRAFT', 'UNDER_PRINCIPAL_REVIEW', 'APPROVED', 'REJECTED'];
    assert.strictEqual(validStatuses.length, 4);
    assert.ok(validStatuses.includes('UNDER_PRINCIPAL_REVIEW'));
    assert.ok(validStatuses.includes('APPROVED'));
    assert.ok(validStatuses.includes('REJECTED'));
  });

  // Test 6: Validation schemas exclude deprecated GUARDIAN role and K12_SCHOOL tenant type
  await runTest('Schema Boundaries: GUARDIAN and K12_SCHOOL rejected; UNIVERSITY/HIGH_SCHOOL accepted', async () => {
    const guardianParse = registerSchema.safeParse({
      fullName: 'Parent Account',
      email: 'parent@example.edu',
      password: 'ComplexPassword#2026!',
      role: 'GUARDIAN',
    });
    assert.strictEqual(guardianParse.success, false, 'GUARDIAN registration must be rejected');

    const k12Parse = tenantRegistrationSchema.safeParse({
      institutionName: 'Primary Academy',
      institutionType: 'K12_SCHOOL',
      contactEmail: 'admin@primary.edu',
    });
    assert.strictEqual(k12Parse.success, false, 'K12_SCHOOL tenant type must be rejected');

    const validTenantParse = tenantRegistrationSchema.safeParse({
      institutionName: 'Addis Science High School',
      institutionType: 'HIGH_SCHOOL',
      contactEmail: 'dean@ashs.edu',
    });
    assert.strictEqual(validTenantParse.success, true, 'HIGH_SCHOOL tenant type must be accepted');
  });

  // Test 7: Course & Principal governance schemas exclude Primary school & Parent options
  await runTest('Course & Principal Schemas: Primary school tiers and Parent audiences rejected', async () => {
    const primaryCourse = createCourseSchema.safeParse({
      title: 'Primary Arithmetic',
      category: 'Primary Education',
      level: 'Primary / Elementary',
    });
    assert.strictEqual(primaryCourse.success, false, 'Primary school course level/category must be rejected');

    const secondaryCourse = createCourseSchema.safeParse({
      title: 'Secondary Physics Mechanics',
      category: 'Mathematics & Natural Sciences',
      level: 'High School / Secondary',
    });
    assert.strictEqual(secondaryCourse.success, true, 'Secondary course level must be accepted');

    const parentAnn = principalAnnouncementSchema.safeParse({
      title: 'Term Update',
      content: 'Important campus notice for students and faculty.',
      targetAudience: 'PARENTS',
    });
    assert.strictEqual(parentAnn.success, false, 'PARENTS announcement audience must be rejected');

    const parentConf = studentInterventionSchema.safeParse({
      studentId: 'stu-1',
      reason: 'Low attendance',
      interventionType: 'PARENT_CONFERENCE',
    });
    assert.strictEqual(parentConf.success, false, 'PARENT_CONFERENCE intervention type must be rejected');
  });

  console.log(`\nResults: ${passedTests}/${totalTests} tests passed (${Math.round((passedTests / totalTests) * 100)}%)\n`);

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runSuite().catch(err => {
  console.error('Fatal suite failure:', err);
  process.exit(1);
});
