import { ClientSession } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { repo } from '../data/dbRepository';
import {
  OrderItemModel,
  JournalTransactionModel,
  LedgerEntryModel,
  InstructorBalanceModel,
} from '../models';
import { UnbalancedJournalError, DatabaseUnavailableError } from '../errors';
import {
  IInstructorBalance,
  IJournalTransaction,
  ILedgerEntry,
  JournalTransactionType,
  LedgerAccountCode,
  getCurrencyMinorUnit,
} from '../types';
import { config } from '../config';

export interface JournalPostingInput {
  accountCode: LedgerAccountCode;
  instructorId?: string | null;
  direction: 'DEBIT' | 'CREDIT';
  amountMinor: number;
}

export interface PostJournalTransactionInput {
  transactionType: JournalTransactionType;
  referenceType: IJournalTransaction['referenceType'];
  referenceId: string;
  currency: string;
  currencyMinorUnit?: number;
  idempotencyKey: string;
  createdBy: string;
  entries: JournalPostingInput[];
  balanceDeltas?: Array<{
    instructorId: string;
    pendingDelta?: number;
    availableDelta?: number;
    reservedDisputeDelta?: number;
    payoutInFlightDelta?: number;
    deficitDelta?: number;
    grossDelta?: number;
    feesDelta?: number;
    netDelta?: number;
    paidOutDelta?: number;
  }>;
}

export interface ReconciliationDiscrepancy {
  instructorId: string;
  currency: string;
  field: 'pendingClearanceMinor' | 'availableMinor' | 'reservedDisputeMinor' | 'payoutInFlightMinor';
  expectedFromLedger: number;
  materializedValue: number;
}

export interface ReconciliationReport {
  balanced: boolean;
  checkedCount: number;
  discrepancies: ReconciliationDiscrepancy[];
  checkedAt: string;
}

export function validateBalancedJournalPostings(
  entries: JournalPostingInput[],
  currency: string
): { totalDebits: number; totalCredits: number; normalizedCurrency: string } {
  const normalizedCurrency = String(currency || '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalizedCurrency)) {
    throw new UnbalancedJournalError(`Invalid ISO 4217 currency code for journal posting: '${currency}'`);
  }

  if (!Array.isArray(entries) || entries.length < 2) {
    throw new UnbalancedJournalError('A double-entry JournalTransaction requires at least 2 postings (debit & credit).');
  }

  let totalDebits = 0;
  let totalCredits = 0;

  for (const entry of entries) {
    if (!Number.isSafeInteger(entry.amountMinor) || entry.amountMinor <= 0) {
      throw new UnbalancedJournalError(
        `Invalid ledger amountMinor '${entry.amountMinor}' on account '${entry.accountCode}'. Postings must be positive integers.`
      );
    }
    if (entry.direction === 'DEBIT') {
      totalDebits += entry.amountMinor;
    } else if (entry.direction === 'CREDIT') {
      totalCredits += entry.amountMinor;
    } else {
      throw new UnbalancedJournalError(`Invalid ledger direction '${entry.direction}'`);
    }
  }

  if (totalDebits !== totalCredits) {
    throw new UnbalancedJournalError(
      `JournalTransaction out of balance (${normalizedCurrency}): DEBITS=${totalDebits} !== CREDITS=${totalCredits}.`
    );
  }

  return { totalDebits, totalCredits, normalizedCurrency };
}

class LedgerService {
  private applySignedAccountDelta(
    accountCode: LedgerAccountCode,
    direction: 'DEBIT' | 'CREDIT',
    amountMinor: number
  ): number {
    // Liabilities increase on CREDIT and decrease on DEBIT
    void accountCode;
    return direction === 'CREDIT' ? amountMinor : -amountMinor;
  }

  private async upsertBalanceWithDeltas(
    deltaSpec: NonNullable<PostJournalTransactionInput['balanceDeltas']>[number],
    currency: string,
    currencyMinorUnit: number,
    journalTransactionId: string,
    session?: ClientSession
  ): Promise<void> {
    const existing = await InstructorBalanceModel.findOne(
      { instructorId: deltaSpec.instructorId, currency },
      undefined,
      session ? { session } : undefined
    ).lean<IInstructorBalance | null>();

    const base: IInstructorBalance = existing || {
      id: `bal-${uuidv4().slice(0, 10)}`,
      instructorId: deltaSpec.instructorId,
      currency,
      currencyMinorUnit,
      pendingClearanceMinor: 0,
      availableMinor: 0,
      reservedDisputeMinor: 0,
      payoutInFlightMinor: 0,
      deficitMinor: 0,
      lifetimeGrossMinor: 0,
      lifetimeFeesMinor: 0,
      lifetimeNetMinor: 0,
      lifetimePaidOutMinor: 0,
    };

    const nextFields = {
      pendingClearanceMinor: base.pendingClearanceMinor + (deltaSpec.pendingDelta || 0),
      availableMinor: base.availableMinor + (deltaSpec.availableDelta || 0),
      reservedDisputeMinor: base.reservedDisputeMinor + (deltaSpec.reservedDisputeDelta || 0),
      payoutInFlightMinor: base.payoutInFlightMinor + (deltaSpec.payoutInFlightDelta || 0),
      deficitMinor: Math.max(0, base.deficitMinor + (deltaSpec.deficitDelta || 0)),
      lifetimeGrossMinor: base.lifetimeGrossMinor + (deltaSpec.grossDelta || 0),
      lifetimeFeesMinor: base.lifetimeFeesMinor + (deltaSpec.feesDelta || 0),
      lifetimeNetMinor: base.lifetimeNetMinor + (deltaSpec.netDelta || 0),
      lifetimePaidOutMinor: base.lifetimePaidOutMinor + (deltaSpec.paidOutDelta || 0),
      lastJournalTransactionId: journalTransactionId,
    };

    if (
      nextFields.pendingClearanceMinor < 0 ||
      nextFields.availableMinor < 0 ||
      nextFields.reservedDisputeMinor < 0 ||
      nextFields.payoutInFlightMinor < 0
    ) {
      throw new UnbalancedJournalError(
        `Balance underflow blocked for instructor '${deltaSpec.instructorId}' (${currency}).`
      );
    }

    if (existing) {
      await InstructorBalanceModel.findOneAndUpdate(
        { instructorId: deltaSpec.instructorId, currency },
        { $set: nextFields },
        { new: true, ...(session ? { session } : {}) }
      );
    } else {
      await InstructorBalanceModel.create(
        [{ ...base, ...nextFields }],
        session ? { session } : undefined
      );
    }
  }

  async postJournalTransaction(
    input: PostJournalTransactionInput,
    externalSession?: ClientSession
  ): Promise<{ journalTransaction: IJournalTransaction; entries: ILedgerEntry[]; idempotentReplay: boolean }> {
    if (!repo.isMongoActive()) {
      throw new DatabaseUnavailableError(
        'MongoDB persistence is unavailable. Operation halted to prevent in-memory data divergence.'
      );
    }

    const { normalizedCurrency } = validateBalancedJournalPostings(input.entries, input.currency);
    const minorUnit = input.currencyMinorUnit ?? getCurrencyMinorUnit(normalizedCurrency);

    const existingHeader = await JournalTransactionModel.findOne({
      idempotencyKey: input.idempotencyKey,
    })
      .lean<IJournalTransaction | null>();

    if (existingHeader) {
      const existingEntries = (await LedgerEntryModel.find({
        journalTransactionId: existingHeader.id,
      }).lean()) as unknown as ILedgerEntry[];
      return {
        journalTransaction: existingHeader,
        entries: existingEntries,
        idempotentReplay: true,
      };
    }

    const executeWrite = async (session?: ClientSession) => {
      const existingInTx = await JournalTransactionModel.findOne(
        { idempotencyKey: input.idempotencyKey },
        undefined,
        session ? { session } : undefined
      ).lean<IJournalTransaction | null>();

      if (existingInTx) {
        const existingEntries = (await LedgerEntryModel.find(
          { journalTransactionId: existingInTx.id },
          undefined,
          session ? { session } : undefined
        ).lean()) as unknown as ILedgerEntry[];
        return {
          journalTransaction: existingInTx,
          entries: existingEntries,
          idempotentReplay: true,
        };
      }

      const now = new Date().toISOString();
      const jtx: IJournalTransaction = {
        id: `jtx-${uuidv4().slice(0, 10)}`,
        journalNumber: `JRN-${new Date().getFullYear()}-${uuidv4().slice(0, 6).toUpperCase()}`,
        transactionType: input.transactionType,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        currency: normalizedCurrency,
        idempotencyKey: input.idempotencyKey,
        postedAt: now,
        createdBy: input.createdBy,
      };

      const ledgerRows: ILedgerEntry[] = input.entries.map((entry) => ({
        id: `led-${uuidv4().slice(0, 10)}`,
        journalTransactionId: jtx.id,
        accountCode: entry.accountCode,
        instructorId: entry.instructorId ?? null,
        direction: entry.direction,
        amountMinor: entry.amountMinor,
        currency: normalizedCurrency,
        createdAt: now,
      }));

      await JournalTransactionModel.create([jtx], session ? { session } : undefined);
      for (const row of ledgerRows) {
        await LedgerEntryModel.create([row], session ? { session } : undefined);
      }

      for (const delta of input.balanceDeltas || []) {
        await this.upsertBalanceWithDeltas(delta, normalizedCurrency, minorUnit, jtx.id, session);
      }

      return {
        journalTransaction: jtx,
        entries: ledgerRows,
        idempotentReplay: false,
      };
    };

    if (externalSession) {
      return executeWrite(externalSession);
    }

    return repo.runWithOptionalTransaction(executeWrite);
  }

  async postSaleJournal(
    params: {
      orderId: string;
      instructorId: string;
      currency: string;
      currencyMinorUnit?: number;
      grossMinor: number;
      platformFeeMinor: number;
      instructorNetMinor: number;
      idempotencyKey: string;
      createdBy: string;
    },
    session?: ClientSession
  ) {
    const entries: JournalPostingInput[] = [
      { accountCode: 'ASSET:GATEWAY_CLEARING', direction: 'DEBIT', amountMinor: params.grossMinor },
    ];
    if (params.platformFeeMinor > 0) {
      entries.push({
        accountCode: 'REVENUE:PLATFORM_COMMISSION',
        direction: 'CREDIT',
        amountMinor: params.platformFeeMinor,
      });
    }
    if (params.instructorNetMinor > 0) {
      entries.push({
        accountCode: 'LIABILITY:INSTRUCTOR_PENDING',
        instructorId: params.instructorId,
        direction: 'CREDIT',
        amountMinor: params.instructorNetMinor,
      });
    }

    return this.postJournalTransaction(
      {
        transactionType: 'SALE',
        referenceType: 'ORDER',
        referenceId: params.orderId,
        currency: params.currency,
        currencyMinorUnit: params.currencyMinorUnit,
        idempotencyKey: params.idempotencyKey,
        createdBy: params.createdBy,
        entries,
        balanceDeltas: [
          {
            instructorId: params.instructorId,
            pendingDelta: params.instructorNetMinor,
            grossDelta: params.grossMinor,
            feesDelta: params.platformFeeMinor,
            netDelta: params.instructorNetMinor,
          },
        ],
      },
      session
    );
  }

  async postClearanceReleaseJournal(
    params: {
      orderItemId: string;
      instructorId: string;
      currency: string;
      currencyMinorUnit?: number;
      amountMinor: number;
      idempotencyKey: string;
      createdBy: string;
    },
    session?: ClientSession
  ) {
    return this.postJournalTransaction(
      {
        transactionType: 'CLEARANCE_RELEASE',
        referenceType: 'ORDER_ITEM',
        referenceId: params.orderItemId,
        currency: params.currency,
        currencyMinorUnit: params.currencyMinorUnit,
        idempotencyKey: params.idempotencyKey,
        createdBy: params.createdBy,
        entries: [
          {
            accountCode: 'LIABILITY:INSTRUCTOR_PENDING',
            instructorId: params.instructorId,
            direction: 'DEBIT',
            amountMinor: params.amountMinor,
          },
          {
            accountCode: 'LIABILITY:INSTRUCTOR_AVAILABLE',
            instructorId: params.instructorId,
            direction: 'CREDIT',
            amountMinor: params.amountMinor,
          },
        ],
        balanceDeltas: [
          {
            instructorId: params.instructorId,
            pendingDelta: -params.amountMinor,
            availableDelta: params.amountMinor,
          },
        ],
      },
      session
    );
  }

  async postRefundJournal(
    params: {
      refundId: string;
      instructorId: string;
      currency: string;
      currencyMinorUnit?: number;
      grossMinor: number;
      platformFeeReversedMinor: number;
      instructorNetReversedMinor: number;
      sourceBucket: 'PENDING' | 'AVAILABLE';
      idempotencyKey: string;
      createdBy: string;
    },
    session?: ClientSession
  ) {
    const instructorAccount: LedgerAccountCode =
      params.sourceBucket === 'PENDING'
        ? 'LIABILITY:INSTRUCTOR_PENDING'
        : 'LIABILITY:INSTRUCTOR_AVAILABLE';

    const existingBalance = await InstructorBalanceModel.findOne(
      { instructorId: params.instructorId, currency: params.currency.toUpperCase() },
      undefined,
      session ? { session } : undefined
    ).lean<IInstructorBalance | null>();

    const currentBucket =
      params.sourceBucket === 'PENDING'
        ? (existingBalance?.pendingClearanceMinor ?? 0)
        : (existingBalance?.availableMinor ?? 0);

    const debitFromLiability = Math.min(currentBucket, params.instructorNetReversedMinor);
    const shortfall = Math.max(0, params.instructorNetReversedMinor - debitFromLiability);

    const entries: JournalPostingInput[] = [];
    if (params.platformFeeReversedMinor > 0) {
      entries.push({
        accountCode: 'CONTRA_REVENUE:REFUNDS',
        direction: 'DEBIT',
        amountMinor: params.platformFeeReversedMinor,
      });
    }
    if (debitFromLiability > 0) {
      entries.push({
        accountCode: instructorAccount,
        instructorId: params.instructorId,
        direction: 'DEBIT',
        amountMinor: debitFromLiability,
      });
    }
    if (shortfall > 0) {
      entries.push({
        accountCode: 'CONTRA_REVENUE:REFUNDS',
        direction: 'DEBIT',
        amountMinor: shortfall,
      });
    }
    entries.push({
      accountCode: 'ASSET:GATEWAY_CLEARING',
      direction: 'CREDIT',
      amountMinor: params.grossMinor,
    });

    return this.postJournalTransaction(
      {
        transactionType: 'REFUND',
        referenceType: 'REFUND',
        referenceId: params.refundId,
        currency: params.currency,
        currencyMinorUnit: params.currencyMinorUnit,
        idempotencyKey: params.idempotencyKey,
        createdBy: params.createdBy,
        entries,
        balanceDeltas: [
          {
            instructorId: params.instructorId,
            ...(params.sourceBucket === 'PENDING'
              ? { pendingDelta: -debitFromLiability }
              : { availableDelta: -debitFromLiability }),
            deficitDelta: shortfall,
          },
        ],
      },
      session
    );
  }

  async postPayoutApprovalJournal(
    params: {
      payoutId: string;
      instructorId: string;
      currency: string;
      amountMinor: number;
      idempotencyKey: string;
      createdBy: string;
    },
    session?: ClientSession
  ) {
    return this.postJournalTransaction(
      {
        transactionType: 'PAYOUT_APPROVAL',
        referenceType: 'PAYOUT',
        referenceId: params.payoutId,
        currency: params.currency,
        idempotencyKey: params.idempotencyKey,
        createdBy: params.createdBy,
        entries: [
          {
            accountCode: 'LIABILITY:INSTRUCTOR_AVAILABLE',
            instructorId: params.instructorId,
            direction: 'DEBIT',
            amountMinor: params.amountMinor,
          },
          {
            accountCode: 'LIABILITY:PAYOUT_IN_FLIGHT',
            instructorId: params.instructorId,
            direction: 'CREDIT',
            amountMinor: params.amountMinor,
          },
        ],
        balanceDeltas: [
          {
            instructorId: params.instructorId,
            availableDelta: -params.amountMinor,
            payoutInFlightDelta: params.amountMinor,
          },
        ],
      },
      session
    );
  }

  async postPayoutSettledJournal(
    params: {
      payoutId: string;
      instructorId: string;
      currency: string;
      amountMinor: number;
      idempotencyKey: string;
      createdBy: string;
    },
    session?: ClientSession
  ) {
    return this.postJournalTransaction(
      {
        transactionType: 'PAYOUT_SETTLED',
        referenceType: 'PAYOUT',
        referenceId: params.payoutId,
        currency: params.currency,
        idempotencyKey: params.idempotencyKey,
        createdBy: params.createdBy,
        entries: [
          {
            accountCode: 'LIABILITY:PAYOUT_IN_FLIGHT',
            instructorId: params.instructorId,
            direction: 'DEBIT',
            amountMinor: params.amountMinor,
          },
          {
            accountCode: 'ASSET:PLATFORM_TREASURY',
            direction: 'CREDIT',
            amountMinor: params.amountMinor,
          },
        ],
        balanceDeltas: [
          {
            instructorId: params.instructorId,
            payoutInFlightDelta: -params.amountMinor,
            paidOutDelta: params.amountMinor,
          },
        ],
      },
      session
    );
  }

  async postPayoutReversalJournal(
    params: {
      payoutId: string;
      instructorId: string;
      currency: string;
      amountMinor: number;
      idempotencyKey: string;
      createdBy: string;
    },
    session?: ClientSession
  ) {
    return this.postJournalTransaction(
      {
        transactionType: 'PAYOUT_REVERSAL',
        referenceType: 'PAYOUT',
        referenceId: params.payoutId,
        currency: params.currency,
        idempotencyKey: params.idempotencyKey,
        createdBy: params.createdBy,
        entries: [
          {
            accountCode: 'LIABILITY:PAYOUT_IN_FLIGHT',
            instructorId: params.instructorId,
            direction: 'DEBIT',
            amountMinor: params.amountMinor,
          },
          {
            accountCode: 'LIABILITY:INSTRUCTOR_AVAILABLE',
            instructorId: params.instructorId,
            direction: 'CREDIT',
            amountMinor: params.amountMinor,
          },
        ],
        balanceDeltas: [
          {
            instructorId: params.instructorId,
            payoutInFlightDelta: -params.amountMinor,
            availableDelta: params.amountMinor,
          },
        ],
      },
      session
    );
  }

  async releaseEligibleClearances(instructorId?: string, asOfIso?: string): Promise<number> {
    if (!repo.isMongoActive()) return 0;
    const cutoff = asOfIso || new Date().toISOString();
    const filter: Record<string, unknown> = {
      status: 'ACTIVE',
      clearedAt: { $in: [null, undefined] },
      clearanceReleaseAt: { $lte: cutoff },
      instructorNetMinor: { $gt: 0 },
    };
    if (instructorId) filter.instructorId = instructorId;

    const dueItems = await OrderItemModel.find(filter).limit(100).lean();
    let releasedCount = 0;
    for (const item of dueItems as any[]) {
      await repo.runWithOptionalTransaction(async (session) => {
        const res = await this.postClearanceReleaseJournal(
          {
            orderItemId: item.id,
            instructorId: item.instructorId,
            currency: item.currency,
            amountMinor: item.instructorNetMinor,
            idempotencyKey: `clearance-release:${item.id}`,
            createdBy: 'system-clearance-scheduler',
          },
          session
        );
        await OrderItemModel.updateOne(
          { id: item.id, clearedAt: { $in: [null, undefined] } },
          { $set: { clearedAt: new Date().toISOString() } },
          session ? { session } : undefined
        );
        if (!res.idempotentReplay) releasedCount += 1;
      });
    }
    return releasedCount;
  }

  async reconcileInstructorBalances(filter?: {
    instructorId?: string;
    currency?: string;
  }): Promise<ReconciliationReport> {
    if (!repo.isMongoActive()) {
      throw new DatabaseUnavailableError(
        'MongoDB persistence is unavailable. Operation halted to prevent in-memory data divergence.'
      );
    }

    const balanceQuery: Record<string, unknown> = {};
    const entryQuery: Record<string, unknown> = {
      instructorId: { $ne: null },
      accountCode: {
        $in: [
          'LIABILITY:INSTRUCTOR_PENDING',
          'LIABILITY:INSTRUCTOR_AVAILABLE',
          'LIABILITY:INSTRUCTOR_DISPUTE_RESERVE',
          'LIABILITY:PAYOUT_IN_FLIGHT',
        ],
      },
    };
    if (filter?.instructorId) {
      balanceQuery.instructorId = filter.instructorId;
      entryQuery.instructorId = filter.instructorId;
    }
    if (filter?.currency) {
      const normalized = filter.currency.toUpperCase();
      balanceQuery.currency = normalized;
      entryQuery.currency = normalized;
    }

    const [balances, entries] = await Promise.all([
      InstructorBalanceModel.find(balanceQuery).lean<IInstructorBalance[]>(),
      LedgerEntryModel.find(entryQuery).lean<ILedgerEntry[]>(),
    ]);

    const expectedMap = new Map<
      string,
      {
        instructorId: string;
        currency: string;
        pendingClearanceMinor: number;
        availableMinor: number;
        reservedDisputeMinor: number;
        payoutInFlightMinor: number;
      }
    >();

    const ensureBucket = (instructorId: string, currency: string) => {
      const key = `${instructorId}::${currency}`;
      let bucket = expectedMap.get(key);
      if (!bucket) {
        bucket = {
          instructorId,
          currency,
          pendingClearanceMinor: 0,
          availableMinor: 0,
          reservedDisputeMinor: 0,
          payoutInFlightMinor: 0,
        };
        expectedMap.set(key, bucket);
      }
      return bucket;
    };

    for (const entry of entries) {
      if (!entry.instructorId) continue;
      const bucket = ensureBucket(entry.instructorId, entry.currency);
      const signed = this.applySignedAccountDelta(entry.accountCode, entry.direction, entry.amountMinor);
      if (entry.accountCode === 'LIABILITY:INSTRUCTOR_PENDING') {
        bucket.pendingClearanceMinor += signed;
      } else if (entry.accountCode === 'LIABILITY:INSTRUCTOR_AVAILABLE') {
        bucket.availableMinor += signed;
      } else if (entry.accountCode === 'LIABILITY:INSTRUCTOR_DISPUTE_RESERVE') {
        bucket.reservedDisputeMinor += signed;
      } else if (entry.accountCode === 'LIABILITY:PAYOUT_IN_FLIGHT') {
        bucket.payoutInFlightMinor += signed;
      }
    }

    for (const bal of balances) {
      ensureBucket(bal.instructorId, bal.currency);
    }

    const balByKey = new Map<string, IInstructorBalance>(
      balances.map((b) => [`${b.instructorId}::${b.currency}`, b])
    );

    const discrepancies: ReconciliationDiscrepancy[] = [];
    const fields: Array<ReconciliationDiscrepancy['field']> = [
      'pendingClearanceMinor',
      'availableMinor',
      'reservedDisputeMinor',
      'payoutInFlightMinor',
    ];

    for (const [key, expected] of expectedMap.entries()) {
      const actual = balByKey.get(key);
      for (const field of fields) {
        const materializedValue = actual ? Number(actual[field] || 0) : 0;
        const expectedValue = expected[field];
        if (materializedValue !== expectedValue) {
          discrepancies.push({
            instructorId: expected.instructorId,
            currency: expected.currency,
            field,
            expectedFromLedger: expectedValue,
            materializedValue,
          });
        }
      }
    }

    return {
      balanced: discrepancies.length === 0,
      checkedCount: expectedMap.size,
      discrepancies,
      checkedAt: new Date().toISOString(),
    };
  }
}

export const ledgerService = new LedgerService();
