process.env.NODE_ENV = 'test';
process.env.PAYOUT_DATA_ENCRYPTION_KEYS = JSON.stringify({
  '1': 'phase7_test_key_v1_0123456789abcdef0123456789abcdef',
  '2': 'phase7_test_key_v2_fedcba9876543210fedcba9876543210',
});
process.env.PAYOUT_DATA_ENCRYPTION_KEY_CURRENT_VERSION = '1';

import assert from 'assert';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/server';
import { config } from '../src/config';
import { repo } from '../src/data/dbRepository';
import { connectionState } from '../src/data/mongoConnection';
import {
  CourseModel,
  EnrollmentModel,
  InstructorBalanceModel,
  InstructorPayoutProfileModel,
  JournalTransactionModel,
  LedgerEntryModel,
  OrderItemModel,
  OrderModel,
  PayoutModel,
  ProcessedWebhookEventModel,
  RefundModel,
  TransactionModel,
} from '../src/models';
import { paymentService } from '../src/services/paymentService';
import { ledgerService } from '../src/services/ledgerService';
import { decryptPayoutDestination, encryptPayoutDestination } from '../src/services/payoutCryptoService';
import { UnbalancedJournalError } from '../src/errors';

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

function matchesQuery(doc: any, query: any): boolean {
  if (!query || Object.keys(query).length === 0) return true;
  for (const [key, cond] of Object.entries(query)) {
    if (key === '$or' && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesQuery(doc, sub))) return false;
      continue;
    }
    const val = doc[key];
    if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
      const c = cond as Record<string, any>;
      if ('$in' in c && !c.$in.some((item: any) => (item === undefined ? val === undefined || val === null : val === item))) {
        return false;
      }
      if ('$ne' in c && val === c.$ne) return false;
      if ('$gt' in c && !(typeof val === 'number' && val > c.$gt)) return false;
      if ('$lte' in c && !(val !== undefined && val !== null && String(val) <= String(c.$lte))) return false;
    } else if (val !== cond) {
      return false;
    }
  }
  return true;
}

function applyUpdate(target: any, update: any) {
  if (!update) return;
  for (const [k, v] of Object.entries(update)) {
    if (!k.startsWith('$')) {
      target[k] = v;
    }
  }
  if (update.$set) Object.assign(target, update.$set);
  if (update.$unset) {
    for (const k of Object.keys(update.$unset)) delete target[k];
  }
  if (update.$inc) {
    for (const [k, v] of Object.entries(update.$inc)) {
      target[k] = (Number(target[k]) || 0) + Number(v);
    }
  }
}

function createMemoryModelStub(store: any[]) {
  const wrapDoc = (doc: any) => ({
    ...doc,
    toObject: () => ({ ...doc }),
    save: async () => doc,
  });

  const makeChain = (items: any[]) => ({
    sort: (spec: Record<string, number>) => {
      const [[field, dir]] = Object.entries(spec);
      const sorted = [...items].sort((a, b) => {
        const av = String(a[field] || '');
        const bv = String(b[field] || '');
        return dir < 0 ? bv.localeCompare(av) : av.localeCompare(bv);
      });
      return makeChain(sorted);
    },
    skip: (n: number) => makeChain(items.slice(n)),
    limit: (n: number) => makeChain(items.slice(0, n)),
    lean: async () => items.map((d) => ({ ...d })),
  });

  const makeOneChain = (doc: any | null) => ({
    lean: async () => (doc ? { ...doc } : null),
    then: (resolve: any, reject: any) => Promise.resolve(doc ? wrapDoc(doc) : null).then(resolve, reject),
  });

  return {
    create: async (input: any) => {
      const list = Array.isArray(input) ? input : [input];
      const inserted: any[] = [];
      for (const item of list) {
        if (item.idempotencyKey && store.some((d) => d.idempotencyKey === item.idempotencyKey)) {
          const dupErr: any = new Error('Duplicate idempotencyKey');
          dupErr.code = 11000;
          throw dupErr;
        }
        const clone = { ...item };
        store.push(clone);
        inserted.push(wrapDoc(clone));
      }
      return Array.isArray(input) ? inserted : inserted[0];
    },
    findOne: (query: any) => makeOneChain(store.find((d) => matchesQuery(d, query)) || null),
    find: (query: any) => makeChain(store.filter((d) => matchesQuery(d, query))),
    countDocuments: async (query: any) => store.filter((d) => matchesQuery(d, query)).length,
    findOneAndUpdate: (query: any, update: any, opts?: any) => {
      let target = store.find((d) => matchesQuery(d, query));
      if (!target && opts?.upsert) {
        target = { ...(update?.$setOnInsert || {}), ...(query || {}) };
        store.push(target);
      }
      if (!target) return makeOneChain(null);
      applyUpdate(target, update);
      return makeOneChain(target);
    },
    updateOne: async (query: any, update: any) => {
      const target = store.find((d) => matchesQuery(d, query));
      if (!target) return { modifiedCount: 0 };
      applyUpdate(target, update);
      return { modifiedCount: 1 };
    },
    updateMany: async (query: any, update: any) => {
      const matched = store.filter((d) => matchesQuery(d, query));
      for (const target of matched) {
        applyUpdate(target, update);
      }
      return { modifiedCount: matched.length };
    },
  };
}

async function runPhase7Suite() {
  console.log('\n================================================================');
  console.log('💳 EDUSPHERE PHASE 7: COMMERCE, BALANCED LEDGER & PAYOUT TREASURY');
  console.log('================================================================\n');

  const stores = {
    orders: [] as any[],
    orderItems: [] as any[],
    transactions: [] as any[],
    journals: [] as any[],
    ledgerEntries: [] as any[],
    refunds: [] as any[],
    balances: [] as any[],
    payouts: [] as any[],
    payoutProfiles: [] as any[],
    enrollments: [] as any[],
    webhookEvents: [] as any[],
    auditLogs: [] as any[],
    courses: [
      {
        id: 'course-p7-paid',
        slug: 'distributed-ledgers-101',
        title: 'Distributed Ledgers & Treasury Engineering',
        description: 'Rigorous course on accounting and financial ledgers',
        instructorId: 'inst-p7-1',
        instructorName: 'Prof. Ledger',
        price: 100,
        priceMinor: 10000,
        currency: 'USD',
        currencyMinorUnit: 2,
        isPublished: true,
        approvalStatus: 'PUBLISHED',
        quarantined: false,
        enrollmentCount: 0,
        modules: [],
      },
    ] as any[],
  };

  const users = new Map<string, any>([
    [
      'learner-p7',
      {
        id: 'learner-p7',
        email: 'learner7@edusphere.edu',
        fullName: 'Learner Seven',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'other-learner-p7',
      {
        id: 'other-learner-p7',
        email: 'other7@edusphere.edu',
        fullName: 'Other Learner',
        globalRole: 'STANDARD_USER',
        activeRole: 'LEARNER',
        authorizedRoles: ['LEARNER'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'inst-p7-1',
      {
        id: 'inst-p7-1',
        email: 'inst7@edusphere.edu',
        fullName: 'Prof. Ledger',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'admin-p7',
      {
        id: 'admin-p7',
        email: 'admin7@edusphere.edu',
        fullName: 'Treasury Admin',
        globalRole: 'PLATFORM_SUPERADMIN',
        activeRole: 'PLATFORM_ADMIN',
        authorizedRoles: ['LEARNER', 'INSTRUCTOR', 'PLATFORM_ADMIN'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
    [
      'legacy-inst-admin-p7',
      {
        id: 'legacy-inst-admin-p7',
        email: 'legacy@uni.edu',
        fullName: 'Former Institutional Admin',
        globalRole: 'STANDARD_USER',
        activeRole: 'INSTITUTION_ADMIN',
        authorizedRoles: ['LEARNER', 'INSTITUTION_ADMIN'],
        accountStatus: 'ACTIVE',
        tokenVersion: 0,
      },
    ],
  ]);

  const tokenLearner = signToken(users.get('learner-p7'));
  const tokenOtherLearner = signToken(users.get('other-learner-p7'));
  const tokenInstructor = signToken(users.get('inst-p7-1'));
  const tokenAdmin = signToken(users.get('admin-p7'));
  const tokenLegacyAdmin = signToken(users.get('legacy-inst-admin-p7'));

  const stubs = {
    OrderModel: createMemoryModelStub(stores.orders),
    OrderItemModel: createMemoryModelStub(stores.orderItems),
    TransactionModel: createMemoryModelStub(stores.transactions),
    JournalTransactionModel: createMemoryModelStub(stores.journals),
    LedgerEntryModel: createMemoryModelStub(stores.ledgerEntries),
    RefundModel: createMemoryModelStub(stores.refunds),
    InstructorBalanceModel: createMemoryModelStub(stores.balances),
    PayoutModel: createMemoryModelStub(stores.payouts),
    InstructorPayoutProfileModel: createMemoryModelStub(stores.payoutProfiles),
    EnrollmentModel: createMemoryModelStub(stores.enrollments),
    ProcessedWebhookEventModel: createMemoryModelStub(stores.webhookEvents),
    CourseModel: createMemoryModelStub(stores.courses),
  };

  const origConnected = connectionState.isConnected;
  const origStripeKey = process.env.STRIPE_SECRET_KEY;
  const origGetUserTv = repo.getUserTokenVersion;
  const origGetUserAuth = repo.getUserAuthState;
  const origGetUserById = repo.getUserById;
  const origGetCourseById = repo.getCourseById;
  const origGetEnrollmentsByLearner = repo.getEnrollmentsByLearner;
  const origCreateEnrollment = repo.createEnrollment;
  const origCreateAuditLog = repo.createAuditLog;
  const origRunTx = repo.runWithOptionalTransaction;
  const origStripeCreate = (paymentService as any).stripe.checkout.sessions.create;

  const modelKeys = Object.keys(stubs) as Array<keyof typeof stubs>;
  const modelsMap: Record<string, any> = {
    OrderModel,
    OrderItemModel,
    TransactionModel,
    JournalTransactionModel,
    LedgerEntryModel,
    RefundModel,
    InstructorBalanceModel,
    PayoutModel,
    InstructorPayoutProfileModel,
    EnrollmentModel,
    ProcessedWebhookEventModel,
    CourseModel,
  };
  const savedMethods: Record<string, Record<string, any>> = {};

  for (const mk of modelKeys) {
    savedMethods[mk] = {};
    const target = modelsMap[mk];
    const stub = stubs[mk];
    for (const [fnName, fnImpl] of Object.entries(stub)) {
      savedMethods[mk][fnName] = target[fnName];
      target[fnName] = fnImpl;
    }
  }

  connectionState.isConnected = true;
  process.env.STRIPE_SECRET_KEY = 'sk_test_phase7_local_mock_123456';
  repo.getUserTokenVersion = async (id: string) => users.get(id)?.tokenVersion ?? 0;
  repo.getUserAuthState = async (id: string) => {
    const u = users.get(id);
    if (!u) return null;
    return {
      id: u.id,
      globalRole: u.globalRole,
      activeRole: u.activeRole,
      authorizedRoles: u.authorizedRoles,
      accountStatus: u.accountStatus,
      tokenVersion: u.tokenVersion,
    };
  };
  repo.getUserById = async (id: string) => users.get(id) || null;
  repo.getCourseById = async (id: string) => stores.courses.find((c) => c.id === id) || null;
  repo.getEnrollmentsByLearner = async (learnerId: string) =>
    stores.enrollments.filter((e) => e.learnerId === learnerId);
  repo.createEnrollment = async (enr: any) => {
    stores.enrollments.push({ ...enr });
    return enr;
  };
  repo.createAuditLog = async (log: any) => {
    stores.auditLogs.push({ ...log });
    return log;
  };
  repo.runWithOptionalTransaction = async (work: any) => await work(undefined);

  try {
    await test('Double-entry invariant rejects unbalanced debit/credit journal with UnbalancedJournalError', async () => {
      let caught: any = null;
      try {
        await ledgerService.postJournalTransaction({
          transactionType: 'SALE',
          referenceType: 'ORDER',
          referenceId: 'order-bad',
          currency: 'USD',
          idempotencyKey: 'bad-journal-1',
          createdBy: 'test',
          entries: [
            { accountCode: 'ASSET:GATEWAY_CLEARING', direction: 'DEBIT', amountMinor: 10000 },
            { accountCode: 'REVENUE:PLATFORM_COMMISSION', direction: 'CREDIT', amountMinor: 1500 },
            // Missing 8500 credit -> must fail!
          ],
        });
      } catch (err) {
        caught = err;
      }
      assert(caught instanceof UnbalancedJournalError, 'Must throw UnbalancedJournalError');
      assert.strictEqual(caught.code, 'UNBALANCED_JOURNAL');
    });

    await test('Payment capabilities advertise Stripe active, Ethiopian PSPs & Stripe Connect UNIMPLEMENTED (501)', async () => {
      const capRes = await request(app).get('/api/payments/capabilities');
      assert.strictEqual(capRes.status, 200);
      assert.strictEqual(capRes.body.buyerCheckout.stripe.implemented, true);
      assert.strictEqual(capRes.body.buyerCheckout.ethiopianLocalPsps.implemented, false);
      assert.strictEqual(capRes.body.instructorPayouts.stripeConnect.implemented, false);
      assert.strictEqual(capRes.body.instructorPayouts.bankTransferManual.implemented, true);

      const ethRes = await request(app)
        .post('/api/payments/ethiopia/checkout')
        .set('Authorization', `Bearer ${tokenLearner}`)
        .send({ provider: 'CHAPA' });
      assert.strictEqual(ethRes.status, 501);
      assert.strictEqual(ethRes.body.error, 'PAYMENT_RAIL_UNIMPLEMENTED');

      const connectProfileRes = await request(app)
        .put('/api/instructors/me/payout-profile')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .send({
          countryCode: 'ET',
          payoutMethod: 'STRIPE_CONNECT',
          accountHolderName: 'Prof Ledger',
          bankName: 'Bank of Ethiopia',
          accountNumberOrIban: '1000123456789',
        });
      assert.strictEqual(connectProfileRes.status, 501);
    });

    await test('Self-checkout blocked for course author (403) while learner checkout persists PENDING order & completes via webhook', async () => {
      let checkoutCounter = 0;
      (paymentService as any).stripe.checkout.sessions.create = async () => ({
        id: `cs_test_p7_${++checkoutCounter}`,
        url: `https://checkout.stripe.com/pay/cs_test_p7_${checkoutCounter}`,
      });

      const selfRes = await request(app)
        .post('/api/payments/create-checkout-session')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .send({ courseId: 'course-p7-paid' });
      assert.strictEqual(selfRes.status, 403);
      assert.strictEqual(selfRes.body.error, 'SELF_CHECKOUT_FORBIDDEN');

      const checkoutRes = await request(app)
        .post('/api/payments/create-checkout-session')
        .set('Authorization', `Bearer ${tokenLearner}`)
        .send({ courseId: 'course-p7-paid' });
      assert.strictEqual(checkoutRes.status, 200);
      assert.strictEqual(checkoutRes.body.session.amount, 10000);
      assert.strictEqual(stores.orders.length, 1);
      assert.strictEqual(stores.orders[0].status, 'PENDING');

      const eventPayload = {
        id: 'evt_p7_sale_1',
        type: 'checkout.session.completed',
        created: Math.floor(Date.now() / 1000),
        data: {
          object: {
            id: checkoutRes.body.session.sessionId,
            payment_status: 'paid',
            amount_total: 10000,
            currency: 'usd',
            payment_intent: 'pi_p7_1',
            client_reference_id: 'learner-p7',
            metadata: {
              courseId: 'course-p7-paid',
              learnerId: 'learner-p7',
              orderId: checkoutRes.body.session.orderId,
            },
          },
        },
      };
      const raw = JSON.stringify(eventPayload);
      const sig = paymentService.generateTestWebhookSignature(raw);

      const whRes = await request(app)
        .post('/api/payments/webhook')
        .set('stripe-signature', sig)
        .set('Content-Type', 'application/json')
        .send(raw);
      assert.strictEqual(whRes.status, 200);

      // Replay same webhook event -> must deduplicate without double-crediting instructor!
      const replayRes = await request(app)
        .post('/api/payments/webhook')
        .set('stripe-signature', sig)
        .set('Content-Type', 'application/json')
        .send(raw);
      assert.strictEqual(replayRes.status, 200);
      assert.strictEqual(replayRes.body.idempotentReplay, true);

      assert.strictEqual(stores.orders[0].status, 'PAID');
      assert.strictEqual(stores.balances[0].pendingClearanceMinor, 8500);
      assert.strictEqual(stores.balances[0].availableMinor, 0);
      assert.strictEqual(stores.enrollments.length, 1);
    });

    await test('Order receipt endpoint enforces strict buyer/admin ownership (403 for other learners)', async () => {
      const orderId = stores.orders[0].id;
      const myOrders = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${tokenLearner}`);
      assert.strictEqual(myOrders.status, 200);
      assert.strictEqual(myOrders.body.orders.length, 1);

      const forbiddenRes = await request(app)
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${tokenOtherLearner}`);
      assert.strictEqual(forbiddenRes.status, 403);
    });

    await test('AES-256-GCM AAD bank encryption masks API output, binds AAD & supports key rotation', async () => {
      const saveRes = await request(app)
        .put('/api/instructors/me/payout-profile')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .send({
          countryCode: 'ET',
          payoutMethod: 'BANK_TRANSFER_MANUAL',
          accountHolderName: 'Prof Ledger',
          bankName: 'Commercial Bank of Ethiopia',
          accountNumberOrIban: '1000234567890',
          routingOrSwift: 'CBETETAA',
        });
      assert.strictEqual(saveRes.status, 200);
      assert.strictEqual(saveRes.body.profile.destinationMasked, '****7890');
      assert.strictEqual(saveRes.body.profile.encryptedDestination, undefined);

      const stored = stores.payoutProfiles[0];
      assert(stored.encryptedDestination.startsWith('v1:'), 'Must encrypt under keyring v1');
      assert(!stored.encryptedDestination.includes('7890'), 'Plaintext digits must not leak');

      // Wrong instructor AAD must reject decryption
      assert.throws(() => {
        decryptPayoutDestination(stored.encryptedDestination, {
          instructorId: 'wrong-instructor',
          profileId: stored.id,
          encKeyVersion: stored.encKeyVersion,
        });
      });

      // Key rotation check: rotate current version to v2 in memory, v1 ciphertext MUST still decrypt!
      config.payoutDataEncryptionKeys[2] = 'phase7_test_key_v2_fedcba9876543210fedcba9876543210';
      (config as any).payoutDataEncryptionKeyVersion = 2;
      const decryptedOld = decryptPayoutDestination(stored.encryptedDestination, {
        instructorId: 'inst-p7-1',
        profileId: stored.id,
        encKeyVersion: stored.encKeyVersion,
      });
      assert.strictEqual(decryptedOld.accountNumberOrIban, '1000234567890');

      const v2Encrypted = encryptPayoutDestination(decryptedOld, {
        instructorId: 'inst-p7-1',
        profileId: stored.id,
      });
      assert.strictEqual(v2Encrypted.encKeyVersion, 2);
      assert(v2Encrypted.encryptedDestination.startsWith('v2:'));
      (config as any).payoutDataEncryptionKeyVersion = 1;
      delete config.payoutDataEncryptionKeys[2];
    });

    await test('Payout lifecycle enforces KYC, 14-day clearance release & two-step Admin Approve -> Settle', async () => {
      // KYC is still PENDING -> blocked (403)
      const noKycRes = await request(app)
        .post('/api/instructors/me/payouts')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .send({ currency: 'USD', amountMinor: 5000, method: 'BANK_TRANSFER_MANUAL' });
      assert.strictEqual(noKycRes.status, 403);

      // Legacy institution admin CANNOT approve KYC or payouts (403)
      const legacyKyc = await request(app)
        .patch('/api/admin/instructors/inst-p7-1/kyc')
        .set('Authorization', `Bearer ${tokenLegacyAdmin}`)
        .send({ kycStatus: 'VERIFIED' });
      assert.strictEqual(legacyKyc.status, 403);

      // Authoritative ADMIN verifies KYC
      const kycOk = await request(app)
        .patch('/api/admin/instructors/inst-p7-1/kyc')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ kycStatus: 'VERIFIED', remarks: 'TIN & bank book checked' });
      assert.strictEqual(kycOk.status, 200);
      assert.strictEqual(kycOk.body.profile.kycStatus, 'VERIFIED');

      // Funds still in 14-day clearance -> blocked (409)
      const notClearedRes = await request(app)
        .post('/api/instructors/me/payouts')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .send({ currency: 'USD', amountMinor: 5000, method: 'BANK_TRANSFER_MANUAL' });
      assert.strictEqual(notClearedRes.status, 409);

      // Fast-forward 14-day clearance timestamp & fetch instructor earnings -> triggers release
      stores.orderItems[0].clearanceReleaseAt = new Date(Date.now() - 60_000).toISOString();
      const earnRes = await request(app)
        .get('/api/instructors/me/earnings')
        .set('Authorization', `Bearer ${tokenInstructor}`);
      assert.strictEqual(earnRes.status, 200);
      assert.strictEqual(earnRes.body.balances[0].pendingClearanceMinor, 0);
      assert.strictEqual(earnRes.body.balances[0].availableMinor, 8500);

      // Below min payout threshold -> 400
      const belowMin = await request(app)
        .post('/api/instructors/me/payouts')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .send({ currency: 'USD', amountMinor: 1000, method: 'BANK_TRANSFER_MANUAL' });
      assert.strictEqual(belowMin.status, 400);

      // Valid payout request -> REQUESTED
      const reqPayout = await request(app)
        .post('/api/instructors/me/payouts')
        .set('Authorization', `Bearer ${tokenInstructor}`)
        .send({ currency: 'USD', amountMinor: 6000, method: 'BANK_TRANSFER_MANUAL' });
      assert.strictEqual(reqPayout.status, 201);
      const payoutId = reqPayout.body.payout.id;

      // Direct settle BEFORE approve must fail (409 PAYOUT_NOT_APPROVED)
      const skipApprove = await request(app)
        .post(`/api/admin/payouts/${payoutId}/settle`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ settlementReference: 'CBE-WIRE-SKIP' });
      assert.strictEqual(skipApprove.status, 409);

      // Step 1: Approve -> moves 6000 from available to payoutInFlight
      const approveRes = await request(app)
        .patch(`/api/admin/payouts/${payoutId}/approve`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ remarks: 'Approved for batch wire' });
      assert.strictEqual(approveRes.status, 200);
      assert.strictEqual(stores.balances[0].availableMinor, 2500);
      assert.strictEqual(stores.balances[0].payoutInFlightMinor, 6000);

      // Step 2: Settle -> posts PAYOUT_SETTLED & updates lifetimePaidOutMinor
      const settleRes = await request(app)
        .post(`/api/admin/payouts/${payoutId}/settle`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ settlementReference: 'CBE-WIRE-2026-0042' });
      assert.strictEqual(settleRes.status, 200);
      assert.strictEqual(settleRes.body.payout.status, 'PAID');
      assert.strictEqual(stores.balances[0].payoutInFlightMinor, 0);
      assert.strictEqual(stores.balances[0].lifetimePaidOutMinor, 6000);
    });

    await test('Refund reversal revokes enrollment, records post-payout deficit cleanly & maintains zero reconciliation mismatch', async () => {
      // Learner submits refund for the $100 course (instructor only has $25 available because $60 was paid out!)
      const reqRef = await request(app)
        .post('/api/refunds')
        .set('Authorization', `Bearer ${tokenLearner}`)
        .send({
          orderId: stores.orders[0].id,
          orderItemId: stores.orderItems[0].id,
          reason: 'Course content did not match expectations',
        });
      assert.strictEqual(reqRef.status, 201);
      const refundId = reqRef.body.refund.id;

      // Admin approves refund -> reverses $85 net ($25 from available + $60 deficit shortfall!)
      const appRef = await request(app)
        .post(`/api/admin/refunds/${refundId}/approve`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ remarks: 'Approved within 30-day policy' });
      assert.strictEqual(appRef.status, 200);
      assert.strictEqual(stores.orders[0].status, 'REFUNDED');
      assert.strictEqual(stores.enrollments[0].status, 'CANCELLED');
      assert(stores.enrollments[0].refundedAt, 'Enrollment refundedAt must be recorded');
      assert.strictEqual(stores.balances[0].availableMinor, 0);
      assert.strictEqual(stores.balances[0].deficitMinor, 6000);

      // Verify EVERY posted journal transaction is strictly balanced DEBIT === CREDIT
      for (const jtx of stores.journals) {
        const rows = stores.ledgerEntries.filter((e) => e.journalTransactionId === jtx.id);
        const debits = rows.filter((r) => r.direction === 'DEBIT').reduce((s, r) => s + r.amountMinor, 0);
        const credits = rows.filter((r) => r.direction === 'CREDIT').reduce((s, r) => s + r.amountMinor, 0);
        assert.strictEqual(debits, credits, `Journal ${jtx.journalNumber} (${jtx.transactionType}) must balance`);
      }

      // Verify LedgerEntry <-> InstructorBalance reconciliation reports 0 mismatches!
      const recRes = await request(app)
        .get('/api/admin/reconciliation')
        .set('Authorization', `Bearer ${tokenAdmin}`);
      assert.strictEqual(recRes.status, 200);
      assert.strictEqual(recRes.body.mismatchCount, 0);
    });
  } finally {
    connectionState.isConnected = origConnected;
    if (origStripeKey !== undefined) process.env.STRIPE_SECRET_KEY = origStripeKey;
    else delete process.env.STRIPE_SECRET_KEY;
    repo.getUserTokenVersion = origGetUserTv;
    repo.getUserAuthState = origGetUserAuth;
    repo.getUserById = origGetUserById;
    repo.getCourseById = origGetCourseById;
    repo.getEnrollmentsByLearner = origGetEnrollmentsByLearner;
    repo.createEnrollment = origCreateEnrollment;
    repo.createAuditLog = origCreateAuditLog;
    repo.runWithOptionalTransaction = origRunTx;
    (paymentService as any).stripe.checkout.sessions.create = origStripeCreate;
    for (const mk of modelKeys) {
      const target = modelsMap[mk];
      for (const [fnName, origFn] of Object.entries(savedMethods[mk])) {
        target[fnName] = origFn;
      }
    }
  }

  console.log('\n----------------------------------------------------------------');
  console.log(`📊 PHASE 7 VERIFICATION RESULT: ${passed} OF ${total} TESTS PASSED`);
  console.log('----------------------------------------------------------------\n');
}

runPhase7Suite()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('[Phase 7 Test Fatal]', err);
    process.exit(1);
  });
