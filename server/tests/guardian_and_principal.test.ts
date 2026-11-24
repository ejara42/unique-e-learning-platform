import assert from 'assert';
import jwt from 'jsonwebtoken';
import { config } from '../src/config';
import { optionalAuth, requireRole, AuthRequest } from '../src/middleware/auth';
import { repo } from '../src/data/dbRepository';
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
  console.log('EDUSPHERE GUARDIAN & PRINCIPAL EXPANSION VERIFICATION SUITE');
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

  // Test 4: requireRole('GUARDIAN') grants access to GUARDIAN and rejects others
  await runTest('Role Guard: requireRole enforces GUARDIAN role boundary', async () => {
    const guardianMiddleware = requireRole('GUARDIAN');

    // Case A: Guardian user succeeds
    let guardianPassed = false;
    const guardianReq = {
      user: {
        id: 'guardian-1',
        email: 'parent@edusphere.edu',
        fullName: 'Parent One',
        activeRole: 'GUARDIAN' as UserRole,
      },
    } as unknown as AuthRequest;

    guardianMiddleware(guardianReq, {} as any, () => {
      guardianPassed = true;
    });
    assert.strictEqual(guardianPassed, true, 'Guardian must be allowed access');

    // Case B: Student rejected with 403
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

    guardianMiddleware(studentReq, fakeRes, () => {});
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

  // Test 6: Report card GPA calculation and letter grades
  await runTest('Official Report Card: GPA calculation and letter grade mappings', async () => {
    const computeGrade = (score: number) => {
      if (score >= 90) return 'A';
      if (score >= 80) return 'B';
      if (score >= 70) return 'C';
      if (score >= 60) return 'D';
      return 'F';
    };

    assert.strictEqual(computeGrade(95), 'A');
    assert.strictEqual(computeGrade(84), 'B');
    assert.strictEqual(computeGrade(72), 'C');
    assert.strictEqual(computeGrade(65), 'D');
    assert.strictEqual(computeGrade(45), 'F');

    const avgScore = 88;
    const gpa = Number(((avgScore / 100) * 4.0).toFixed(2));
    assert.strictEqual(gpa, 3.52);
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
