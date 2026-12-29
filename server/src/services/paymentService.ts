import Stripe from 'stripe';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { repo } from '../data/dbRepository';
import {
  IEnrollment,
  IOrder,
  IOrderItem,
  IRefund,
  ITransaction,
  getCurrencyMinorUnit,
  resolveCoursePricing,
} from '../types';
import {
  CourseModel,
  EnrollmentModel,
  OrderItemModel,
  OrderModel,
  ProcessedWebhookEventModel,
  RefundModel,
  TransactionModel,
} from '../models';
import { connectionState } from '../data/mongoConnection';
import { config } from '../config';
import { ledgerService } from './ledgerService';

export interface CheckoutSessionOptions {
  courseId: string;
  learnerId: string;
  learnerEmail: string;
  successUrl: string;
  cancelUrl: string;
}

export interface StripeCheckoutSession {
  sessionId: string;
  orderId?: string;
  orderNumber?: string;
  paymentUrl: string;
  amount: number;
  currency: string;
  platformFee: number;
  instructorPayout: number;
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED';
  courseId: string;
  learnerId: string;
}

export interface WebhookGateDecision {
  shouldProcess: boolean;
  status: 'NEW' | 'ALREADY_COMPLETED' | 'IN_FLIGHT' | 'RETRY_ALLOWED';
  reason?: string;
}

function generateOrderNumber(): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `ORD-${stamp}-${uuidv4().slice(0, 8).toUpperCase()}`;
}

export class PaymentService {
  private stripe: Stripe;
  public webhookSecret: string;

  constructor() {
    const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

    if (process.env.NODE_ENV === 'production') {
      if (!apiKey) {
        throw new Error('[FATAL] STRIPE_SECRET_KEY must be configured in production mode.');
      }
      if (!webhookSecret) {
        throw new Error('[FATAL] STRIPE_WEBHOOK_SECRET must be configured in production mode.');
      }
    }

    this.stripe = new Stripe(apiKey || 'sk_test_edusphere_local_tests_only', {
      apiVersion: '2025-01-27.acacia' as any,
    });
    this.webhookSecret = webhookSecret || 'whsec_local_tests_only';
  }

  private hasActiveOrderPersistence(): boolean {
    return (
      connectionState.isConnected &&
      (mongoose.connection.readyState === 1 || OrderModel.create !== mongoose.Model.create)
    );
  }

  private getEffectiveFeeBps(): number {
    if (process.env.STRIPE_COMMISSION_PCT) {
      const pct = Math.min(Math.max(parseFloat(process.env.STRIPE_COMMISSION_PCT) / 100, 0.01), 0.50);
      return Math.round(pct * 10000);
    }
    return config.platformFeePctBps || 1500;
  }

  /**
   * Creates a Stripe Checkout Session + PENDING Order & ACTIVE-pending OrderItem.
   */
  async createCheckoutSession(options: CheckoutSessionOptions): Promise<StripeCheckoutSession> {
    const { courseId, learnerId, learnerEmail, successUrl, cancelUrl } = options;

    const course = await repo.getCourseById(courseId);
    if (!course) {
      const err: any = new Error('Course not found');
      err.statusCode = 404;
      throw err;
    }
    if (course.instructorId && course.instructorId === learnerId) {
      const err: any = new Error('Forbidden: Course authors cannot purchase their own courses.');
      err.statusCode = 403;
      err.code = 'SELF_CHECKOUT_FORBIDDEN';
      throw err;
    }
    if (!course.isPublished || course.quarantined || (course.approvalStatus && course.approvalStatus !== 'PUBLISHED')) {
      const err: any = new Error('Course is not available for purchase');
      err.statusCode = 404;
      throw err;
    }

    const existingEnrollments = await repo.getEnrollmentsByLearner(learnerId);
    const activeEnrollment = existingEnrollments.find(
      (e) => e.courseId === courseId && e.status !== 'CANCELLED' && !e.refundedAt
    );
    if (activeEnrollment) {
      const err: any = new Error('You are already enrolled in this course.');
      err.statusCode = 409;
      err.code = 'ALREADY_ENROLLED';
      throw err;
    }

    const resolvedPricing = resolveCoursePricing({
      priceMinor: course.priceMinor,
      price: course.priceMinor === undefined ? course.price : undefined,
      currency: course.currency || 'USD',
      currencyMinorUnit: course.currencyMinorUnit,
    });
    if (resolvedPricing.priceMinor <= 0) {
      const err: any = new Error('Only paid courses can be checked out');
      err.statusCode = 400;
      throw err;
    }

    const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!apiKey || apiKey === 'sk_test_edusphere_local_tests_only') {
      throw new Error('A real STRIPE_SECRET_KEY must be configured before checkout.');
    }

    const priceAmount = resolvedPricing.priceMinor;
    const checkoutCurrency = resolvedPricing.currency.toLowerCase();
    const upperCurrency = resolvedPricing.currency.toUpperCase();
    const minorUnit = resolvedPricing.currencyMinorUnit;
    const feeBps = this.getEffectiveFeeBps();
    const platformFee = Math.round((priceAmount * feeBps) / 10000);
    const instructorPayout = priceAmount - platformFee;
    const orderId = `order-${uuidv4().slice(0, 12)}`;
    const orderNumber = generateOrderNumber();

    const stripeSession = await this.stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: learnerEmail,
      client_reference_id: learnerId,
      success_url: successUrl,
      cancel_url: cancelUrl,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: checkoutCurrency,
          unit_amount: priceAmount,
          product_data: {
            name: course.title,
            description: (course.description || course.title).slice(0, 500),
          },
        },
      }],
      metadata: {
        courseId: course.id,
        learnerId,
        orderId,
        orderNumber,
      },
    });
    if (!stripeSession.url) throw new Error('Stripe did not return a Checkout URL.');

    if (this.hasActiveOrderPersistence()) {
      const now = new Date().toISOString();
      const orderDoc: IOrder = {
        id: orderId,
        orderNumber,
        learnerId,
        currency: upperCurrency,
        currencyMinorUnit: minorUnit,
        subtotalMinor: priceAmount,
        discountMinor: 0,
        taxMinor: 0,
        totalAmountMinor: priceAmount,
        status: 'PENDING',
        paymentProvider: 'STRIPE',
        checkoutSessionId: stripeSession.id,
        createdAt: now,
      };
      const itemDoc: IOrderItem = {
        id: `oi-${uuidv4().slice(0, 12)}`,
        orderId,
        courseId: course.id,
        instructorId: course.instructorId || 'platform-instructor',
        courseTitleSnapshot: course.title,
        currency: upperCurrency,
        unitAmountMinor: priceAmount,
        platformFeePctBps: feeBps,
        platformFeeMinor: platformFee,
        instructorNetMinor: instructorPayout,
        status: 'ACTIVE',
      };
      await OrderModel.create(orderDoc);
      await OrderItemModel.create(itemDoc);
    }

    return {
      sessionId: stripeSession.id,
      orderId,
      orderNumber,
      paymentUrl: stripeSession.url,
      amount: priceAmount,
      currency: checkoutCurrency,
      platformFee,
      instructorPayout,
      status: 'PENDING',
      courseId: course.id,
      learnerId,
    };
  }

  constructWebhookEvent(rawBody: Buffer | string, signatureHeader: string): Stripe.Event {
    if (!signatureHeader) {
      throw new Error('Missing stripe-signature header');
    }
    return this.stripe.webhooks.constructEvent(rawBody, signatureHeader, this.webhookSecret);
  }

  verifyWebhookSignature(payloadRaw: string | Buffer, signatureHeader: string): boolean {
    try {
      this.constructWebhookEvent(typeof payloadRaw === 'string' ? Buffer.from(payloadRaw) : payloadRaw, signatureHeader);
      return true;
    } catch {
      return false;
    }
  }

  generateTestWebhookSignature(payloadRaw: string | Buffer, secret?: string): string {
    return this.stripe.webhooks.generateTestHeaderString({
      payload: typeof payloadRaw === 'string' ? payloadRaw : payloadRaw.toString('utf8'),
      secret: secret || this.webhookSecret,
    });
  }

  async beginEventProcessing(event: Stripe.Event): Promise<WebhookGateDecision> {
    const eventId = event.id;
    if (!connectionState.isConnected) throw new Error('MongoDB is required to maintain the Stripe webhook idempotency ledger.');
    try {
      const existing = await ProcessedWebhookEventModel.findOne({ eventId });
      if (existing) {
        if (existing.status === 'COMPLETED') {
          return { shouldProcess: false, status: 'ALREADY_COMPLETED', reason: 'Event already recorded as COMPLETED in ledger.' };
        }

        if (existing.status === 'PROCESSING') {
          const ageMs = Date.now() - new Date(existing.receivedAt).getTime();
          if (ageMs < 60000) {
            return { shouldProcess: false, status: 'IN_FLIGHT', reason: 'Concurrent delivery is already in flight.' };
          }
        }

        existing.status = 'PROCESSING';
        existing.receivedAt = new Date().toISOString();
        await existing.save();
        return { shouldProcess: true, status: 'RETRY_ALLOWED', reason: 'Recovering from prior failure or crash on retry.' };
      }

      await ProcessedWebhookEventModel.create({
        eventId,
        eventType: event.type,
        status: 'PROCESSING',
        receivedAt: new Date().toISOString(),
        payloadSummary: {
          id: event.id,
          type: event.type,
          created: event.created,
        },
      });
    } catch (err: any) {
      if (err.code === 11000) {
        return { shouldProcess: false, status: 'IN_FLIGHT', reason: 'Concurrent event creation conflict handled safely.' };
      }
      throw err;
    }
    return { shouldProcess: true, status: 'NEW' };
  }

  async markEventCompleted(eventId: string): Promise<void> {
    if (!connectionState.isConnected) throw new Error('MongoDB is required to maintain the Stripe webhook idempotency ledger.');
    await ProcessedWebhookEventModel.findOneAndUpdate(
      { eventId },
      { status: 'COMPLETED', processedAt: new Date().toISOString() }
    );
  }

  async markEventFailed(eventId: string, errorMessage: string): Promise<void> {
    if (!connectionState.isConnected) throw new Error('MongoDB is required to maintain the Stripe webhook idempotency ledger.');
    await ProcessedWebhookEventModel.findOneAndUpdate(
      { eventId },
      { status: 'FAILED', errorMessage }
    );
  }

  async registerEventIfNew(event: Stripe.Event): Promise<boolean> {
    const decision = await this.beginEventProcessing(event);
    if (decision.shouldProcess) {
      await this.markEventCompleted(event.id);
      return true;
    }
    return false;
  }

  /**
   * Processes verified Stripe checkout.session.completed event (Strictly Idempotent)
   * Records PAID Order, CHARGE Transaction, balanced SALE journal postings, and Enrollment.
   */
  async handleCheckoutCompleted(sessionOrId: string | any): Promise<IEnrollment> {
    let sessionId: string;
    let courseId: string;
    let learnerId: string;
    let amount: number;
    let sessionCurrency: string | undefined;
    let paymentIntentId: string | undefined;

    if (typeof sessionOrId === 'string') {
      throw new Error(`Checkout session object is required to process Stripe session ${sessionOrId}`);
    } else {
      sessionId = sessionOrId.id;
      courseId = sessionOrId.metadata?.courseId || sessionOrId.client_reference_id;
      learnerId = sessionOrId.metadata?.learnerId || sessionOrId.client_reference_id;
      amount = sessionOrId.amount_total;
      sessionCurrency = typeof sessionOrId.currency === 'string' ? sessionOrId.currency.toUpperCase() : undefined;
      paymentIntentId = typeof sessionOrId.payment_intent === 'string'
        ? sessionOrId.payment_intent
        : sessionOrId.payment_intent?.id;
      if (sessionOrId.payment_status !== 'paid' || !Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error(`Checkout session ${sessionId} is not a paid session with a valid amount.`);
      }
    }

    if (!courseId || !learnerId) {
      throw new Error(`Session ${sessionId} missing required courseId or learnerId`);
    }
    const course = await repo.getCourseById(courseId);
    const resolvedPricing = course
      ? resolveCoursePricing({
          priceMinor: course.priceMinor,
          price: course.priceMinor === undefined ? course.price : undefined,
          currency: course.currency || 'USD',
          currencyMinorUnit: course.currencyMinorUnit,
        })
      : null;

    if (
      !course ||
      !course.isPublished ||
      course.quarantined ||
      !resolvedPricing ||
      resolvedPricing.priceMinor !== amount ||
      (sessionCurrency && sessionCurrency !== resolvedPricing.currency)
    ) {
      throw new Error(`Checkout session ${sessionId} does not match an available course and its current price.`);
    }

    if (course.instructorId && course.instructorId === learnerId) {
      throw new Error(`Checkout session ${sessionId} violates self-purchase restriction.`);
    }

    const now = new Date().toISOString();
    const clearanceDate = new Date(Date.now() + config.clearanceHoldDays * 24 * 60 * 60 * 1000).toISOString();
    const feeBps = this.getEffectiveFeeBps();
    const platformFee = Math.round((amount * feeBps) / 10000);
    const instructorPayout = amount - platformFee;
    const currency = resolvedPricing.currency;
    const minorUnit = resolvedPricing.currencyMinorUnit;

    let orderRecord: IOrder | null = null;
    let orderItemRecord: IOrderItem | null = null;

    if (this.hasActiveOrderPersistence()) {
      orderRecord = await OrderModel.findOne({ checkoutSessionId: sessionId }).lean<IOrder | null>();
      if (!orderRecord && sessionOrId.metadata?.orderId) {
        orderRecord = await OrderModel.findOne({ id: sessionOrId.metadata.orderId }).lean<IOrder | null>();
      }

      if (!orderRecord) {
        const orderId = sessionOrId.metadata?.orderId || `order-${uuidv4().slice(0, 12)}`;
        const createdOrder: IOrder = {
          id: orderId,
          orderNumber: sessionOrId.metadata?.orderNumber || generateOrderNumber(),
          learnerId,
          currency,
          currencyMinorUnit: minorUnit,
          subtotalMinor: amount,
          discountMinor: 0,
          taxMinor: 0,
          totalAmountMinor: amount,
          status: 'PAID',
          paymentProvider: 'STRIPE',
          checkoutSessionId: sessionId,
          paymentIntentId,
          paidAt: now,
          createdAt: now,
        };
        orderRecord = await OrderModel.create(createdOrder).then((doc) => doc.toObject() as IOrder);

        const createdItem: IOrderItem = {
          id: `oi-${uuidv4().slice(0, 12)}`,
          orderId: createdOrder.id,
          courseId,
          instructorId: course.instructorId || 'platform-instructor',
          courseTitleSnapshot: course.title,
          currency,
          unitAmountMinor: amount,
          platformFeePctBps: feeBps,
          platformFeeMinor: platformFee,
          instructorNetMinor: instructorPayout,
          clearanceReleaseAt: clearanceDate,
          status: 'ACTIVE',
        };
        orderItemRecord = await OrderItemModel.create(createdItem).then((doc) => doc.toObject() as IOrderItem);
      } else {
        orderRecord = await OrderModel.findOneAndUpdate(
          { id: orderRecord.id },
          {
            $set: {
              status: 'PAID',
              paymentIntentId: paymentIntentId || orderRecord.paymentIntentId,
              paidAt: orderRecord.paidAt || now,
            },
          },
          { new: true }
        ).lean<IOrder | null>();

        orderItemRecord = await OrderItemModel.findOneAndUpdate(
          { orderId: orderRecord!.id, courseId },
          {
            $set: {
              clearanceReleaseAt: clearanceDate,
            },
          },
          { new: true }
        ).lean<IOrderItem | null>();
      }

      const providerObjId = paymentIntentId || sessionId;
      const existingTx = await TransactionModel.findOne({
        orderId: orderRecord?.id,
        type: 'CHARGE',
        providerObjectId: providerObjId,
      }).lean<ITransaction | null>();
      if (!existingTx && orderRecord) {
        await TransactionModel.create({
          id: `tx-${uuidv4().slice(0, 12)}`,
          orderId: orderRecord.id,
          provider: 'STRIPE',
          providerObjectId: providerObjId,
          type: 'CHARGE',
          amountMinor: amount,
          currency,
          status: 'SUCCEEDED',
          occurredAt: now,
        });
      }

      if (orderRecord && orderItemRecord) {
        await ledgerService.postSaleJournal({
          orderId: orderRecord.id,
          instructorId: orderItemRecord.instructorId,
          currency,
          currencyMinorUnit: minorUnit,
          grossMinor: orderItemRecord.unitAmountMinor,
          platformFeeMinor: orderItemRecord.platformFeeMinor,
          instructorNetMinor: orderItemRecord.instructorNetMinor,
          idempotencyKey: `sale:${orderItemRecord.id}`,
          createdBy: 'STRIPE_WEBHOOK',
        });
      }
    }

    const existing = await repo.getEnrollmentsByLearner(learnerId);
    const existingEnrollment = existing.find((e) => e.courseId === courseId);

    if (existingEnrollment) {
      if (existingEnrollment.status === 'CANCELLED' || existingEnrollment.refundedAt) {
        const reactivated = await EnrollmentModel.findOneAndUpdate(
          { id: existingEnrollment.id },
          {
            $set: {
              status: 'ENROLLED',
              orderId: orderRecord?.id,
              orderItemId: orderItemRecord?.id,
              source: 'PAID',
            },
            $unset: { refundedAt: 1 },
          },
          { new: true }
        ).lean<IEnrollment | null>();
        if (reactivated) return reactivated;
      }
      return existingEnrollment;
    }

    const newEnrollment: IEnrollment = {
      id: `enr-${uuidv4().slice(0, 8)}`,
      courseId,
      learnerId,
      tenantId: course.tenantId || null,
      orderId: orderRecord?.id,
      orderItemId: orderItemRecord?.id,
      source: 'PAID',
      status: 'ENROLLED',
      enrolledAt: now,
      progressPercentage: 0,
      completedLessonIds: [],
    };

    try {
      await repo.createEnrollment(newEnrollment);
      if (this.hasActiveOrderPersistence()) {
        await CourseModel.updateOne({ id: courseId }, { $inc: { enrollmentCount: 1 } }).catch(() => undefined);
      }
    } catch {
      const concurrentExisting = (await repo.getEnrollmentsByLearner(learnerId)).find((e) => e.courseId === courseId);
      if (concurrentExisting) {
        return concurrentExisting;
      }
      throw new Error(`Failed to provision enrollment for session ${sessionId}`);
    }

    await repo.createAuditLog({
      id: `log-${uuidv4().slice(0, 8)}`,
      tenantId: null,
      actorId: learnerId,
      actorName: learnerId,
      actorRole: 'LEARNER',
      action: 'STRIPE_PAYMENT_ENROLLED',
      resourceType: 'PAYMENT',
      resourceId: sessionId,
      details: `Paid ${currency} ${(amount / Math.pow(10, minorUnit)).toFixed(minorUnit)}. Order ${orderRecord?.orderNumber || orderRecord?.id || 'N/A'}.`,
      ipAddress: '127.0.0.1',
      timestamp: now,
    });

    return newEnrollment;
  }

  /**
   * Executes a balanced REFUND journal entry, creates REFUND Transaction, updates Order/OrderItem,
   * and revokes learner enrollment access (`status: 'CANCELLED'`, `refundedAt`).
   */
  async executeRefundTransaction(params: {
    refundRecordId?: string;
    orderId: string;
    orderItemId?: string;
    amountMinor?: number;
    reason: string;
    actorId: string;
    actorRole: string;
    providerRefundId?: string;
    idempotencyKey?: string;
  }): Promise<{
    order: IOrder;
    orderItem: IOrderItem;
    refund: IRefund;
    journalTransactionId: string;
    enrollmentRevoked: boolean;
  }> {
    if (!connectionState.isConnected) {
      throw new Error('MongoDB is required for refund transactions.');
    }

    const order = await OrderModel.findOne({ id: params.orderId }).lean<IOrder | null>();
    if (!order) {
      const err: any = new Error('Order not found.');
      err.statusCode = 404;
      throw err;
    }

    if (order.status === 'REFUNDED') {
      const err: any = new Error('Order has already been fully refunded.');
      err.statusCode = 409;
      throw err;
    }

    if (!['PAID', 'PARTIALLY_REFUNDED'].includes(order.status)) {
      const err: any = new Error(`Order in status ${order.status} cannot be refunded.`);
      err.statusCode = 400;
      throw err;
    }

    const orderItem = params.orderItemId
      ? await OrderItemModel.findOne({ id: params.orderItemId, orderId: order.id }).lean<IOrderItem | null>()
      : await OrderItemModel.findOne({ orderId: order.id }).lean<IOrderItem | null>();

    if (!orderItem) {
      const err: any = new Error('Order item not found.');
      err.statusCode = 404;
      throw err;
    }

    if (orderItem.status === 'REFUNDED') {
      const err: any = new Error('Order item has already been refunded.');
      err.statusCode = 409;
      throw err;
    }

    const refundAmountMinor = params.amountMinor ?? orderItem.unitAmountMinor;
    if (!Number.isSafeInteger(refundAmountMinor) || refundAmountMinor <= 0 || refundAmountMinor > orderItem.unitAmountMinor) {
      const err: any = new Error('Invalid refund amount in minor units.');
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    const refundId = params.refundRecordId || `ref-${uuidv4().slice(0, 12)}`;
    const ratio = refundAmountMinor / orderItem.unitAmountMinor;
    const platformFeeReversedMinor = Math.round(orderItem.platformFeeMinor * ratio);
    const instructorNetReversedMinor = refundAmountMinor - platformFeeReversedMinor;
    const sourceBucket: 'PENDING' | 'AVAILABLE' = orderItem.clearedAt ? 'AVAILABLE' : 'PENDING';
    const currencyMinorUnit = order.currencyMinorUnit ?? getCurrencyMinorUnit(orderItem.currency);

    const journalRes = await ledgerService.postRefundJournal({
      refundId,
      instructorId: orderItem.instructorId,
      currency: orderItem.currency,
      currencyMinorUnit,
      grossMinor: refundAmountMinor,
      platformFeeReversedMinor,
      instructorNetReversedMinor,
      sourceBucket,
      idempotencyKey: params.idempotencyKey || `refund:${orderItem.id}:${refundId}`,
      createdBy: params.actorId,
    });

    await TransactionModel.create({
      id: `tx-${uuidv4().slice(0, 12)}`,
      orderId: order.id,
      refundId,
      provider: order.paymentProvider === 'STRIPE' ? 'STRIPE' : 'MANUAL_TREASURY',
      providerObjectId: params.providerRefundId || `ref_local_${refundId}`,
      type: 'REFUND',
      amountMinor: refundAmountMinor,
      currency: orderItem.currency,
      status: 'SUCCEEDED',
      occurredAt: now,
    });

    const updatedItem = await OrderItemModel.findOneAndUpdate(
      { id: orderItem.id },
      { $set: { status: 'REFUNDED' } },
      { new: true }
    ).lean<IOrderItem>();

    const nextOrderStatus = refundAmountMinor === order.totalAmountMinor ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
    const updatedOrder = await OrderModel.findOneAndUpdate(
      { id: order.id },
      { $set: { status: nextOrderStatus } },
      { new: true }
    ).lean<IOrder>();

    const existingRefund = params.refundRecordId
      ? await RefundModel.findOne({ id: params.refundRecordId }).lean<IRefund | null>()
      : null;

    let refundDoc: IRefund;
    if (existingRefund) {
      refundDoc = (await RefundModel.findOneAndUpdate(
        { id: existingRefund.id },
        {
          $set: {
            status: 'SUCCEEDED',
            providerRefundId: params.providerRefundId || `ref_${refundId}`,
            reviewedBy: params.actorId,
            remarks: params.reason,
            processedAt: now,
          },
        },
        { new: true }
      ).lean<IRefund>()) as IRefund;
    } else {
      refundDoc = await RefundModel.create({
        id: refundId,
        orderId: order.id,
        orderItemId: orderItem.id,
        learnerId: order.learnerId,
        courseId: orderItem.courseId,
        instructorId: orderItem.instructorId,
        currency: orderItem.currency,
        amountMinor: refundAmountMinor,
        platformFeeReversedMinor,
        instructorNetReversedMinor,
        reason: params.reason,
        status: 'SUCCEEDED',
        providerRefundId: params.providerRefundId || `ref_${refundId}`,
        requestedBy: order.learnerId,
        reviewedBy: params.actorId,
        requestedAt: now,
        processedAt: now,
      }).then((doc) => doc.toObject() as IRefund);
    }

    const enrResult = await EnrollmentModel.updateMany(
      { learnerId: order.learnerId, courseId: orderItem.courseId, status: { $ne: 'CANCELLED' } },
      { $set: { status: 'CANCELLED', refundedAt: now } }
    );

    if (enrResult.modifiedCount > 0) {
      await CourseModel.updateOne(
        { id: orderItem.courseId, enrollmentCount: { $gt: 0 } },
        { $inc: { enrollmentCount: -1 } }
      ).catch(() => undefined);
    }

    await repo.createAuditLog({
      id: `log-${uuidv4().slice(0, 8)}`,
      tenantId: null,
      actorId: params.actorId,
      actorName: params.actorId,
      actorRole: params.actorRole,
      action: 'ORDER_REFUND_PROCESSED',
      resourceType: 'PAYMENT',
      resourceId: order.id,
      details: `Refunded ${orderItem.currency} ${refundAmountMinor} (minor units) for course ${orderItem.courseId}. Reason: ${params.reason}`,
      ipAddress: '127.0.0.1',
      timestamp: now,
    });

    return {
      order: updatedOrder || order,
      orderItem: updatedItem || orderItem,
      refund: refundDoc,
      journalTransactionId: journalRes.journalTransaction.id,
      enrollmentRevoked: enrResult.modifiedCount > 0,
    };
  }

  async handleChargeRefunded(charge: any): Promise<void> {
    if (!connectionState.isConnected) return;
    const paymentIntentId = typeof charge?.payment_intent === 'string'
      ? charge.payment_intent
      : charge?.payment_intent?.id;
    const chargeId = charge?.id;
    const order = await OrderModel.findOne({
      $or: [
        ...(paymentIntentId ? [{ paymentIntentId }] : []),
        ...(chargeId ? [{ checkoutSessionId: chargeId }] : []),
      ],
    }).lean<IOrder | null>();

    if (!order || order.status === 'REFUNDED') return;
    const item = await OrderItemModel.findOne({ orderId: order.id }).lean<IOrderItem | null>();
    if (!item || item.status === 'REFUNDED') return;

    await this.executeRefundTransaction({
      orderId: order.id,
      orderItemId: item.id,
      amountMinor: typeof charge?.amount_refunded === 'number' && charge.amount_refunded > 0
        ? Math.min(charge.amount_refunded, item.unitAmountMinor)
        : item.unitAmountMinor,
      reason: 'Stripe charge.refunded webhook notification',
      actorId: 'STRIPE_WEBHOOK',
      actorRole: 'SYSTEM',
      providerRefundId: charge?.refunds?.data?.[0]?.id || chargeId,
      idempotencyKey: `stripe:charge_refunded:${chargeId || paymentIntentId}:${order.id}`,
    });
  }

  async handleDisputeCreated(dispute: any): Promise<void> {
    if (!connectionState.isConnected) return;
    const paymentIntentId = typeof dispute?.payment_intent === 'string'
      ? dispute.payment_intent
      : dispute?.payment_intent?.id;
    if (!paymentIntentId) return;

    const order = await OrderModel.findOne({ paymentIntentId }).lean<IOrder | null>();
    if (!order) return;
    const item = await OrderItemModel.findOne({ orderId: order.id }).lean<IOrderItem | null>();
    if (!item || item.status === 'REFUNDED') return;

    const now = new Date().toISOString();
    const amountMinor = typeof dispute?.amount === 'number' && dispute.amount > 0
      ? Math.min(dispute.amount, item.unitAmountMinor)
      : item.unitAmountMinor;
    const ratio = amountMinor / item.unitAmountMinor;
    const feeReversed = Math.round(item.platformFeeMinor * ratio);
    const instructorReversed = amountMinor - feeReversed;
    const currencyMinorUnit = order.currencyMinorUnit ?? getCurrencyMinorUnit(item.currency);

    await ledgerService.postRefundJournal({
      refundId: `dispute-${dispute?.id || uuidv4().slice(0, 8)}`,
      instructorId: item.instructorId,
      currency: item.currency,
      currencyMinorUnit,
      grossMinor: amountMinor,
      platformFeeReversedMinor: feeReversed,
      instructorNetReversedMinor: instructorReversed,
      sourceBucket: item.clearedAt ? 'AVAILABLE' : 'PENDING',
      idempotencyKey: `stripe:dispute:${dispute?.id || paymentIntentId}`,
      createdBy: 'STRIPE_WEBHOOK',
    });

    await OrderModel.updateOne({ id: order.id }, { $set: { status: 'DISPUTED' } });
    await OrderItemModel.updateOne({ id: item.id }, { $set: { status: 'DISPUTED' } });
    await EnrollmentModel.updateMany(
      { learnerId: order.learnerId, courseId: item.courseId },
      { $set: { status: 'CANCELLED', refundedAt: now } }
    );
  }

  async reconcileStripeSession(sessionId: string): Promise<{
    sessionId: string;
    paymentStatus: string;
    reconciled: boolean;
    enrollment?: IEnrollment;
  }> {
    const stripeSession = await this.stripe.checkout.sessions.retrieve(sessionId);
    if (stripeSession.payment_status === 'paid') {
      const enrollment = await this.handleCheckoutCompleted(stripeSession);
      return {
        sessionId: stripeSession.id,
        paymentStatus: stripeSession.payment_status,
        reconciled: true,
        enrollment,
      };
    }
    return {
      sessionId: stripeSession.id,
      paymentStatus: stripeSession.payment_status || 'unpaid',
      reconciled: false,
    };
  }
}

export const paymentService = new PaymentService();
