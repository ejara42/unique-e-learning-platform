import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validate';
import { EnrollmentModel, OrderItemModel, OrderModel, RefundModel } from '../models';
import { emptyQuerySchema, refundRequestSchema } from '../validation/schemas';
import { IEnrollment, IOrder, IOrderItem, IRefund } from '../types';
import { repo } from '../data/dbRepository';

const router = Router();

const MAX_REFUND_WINDOW_DAYS = 30;
const MAX_REFUND_PROGRESS_PCT = 50;

// POST /api/refunds - Learner submits refund request for a paid order item
router.post('/', requireAuth, validateBody(refundRequestSchema), async (req: AuthRequest, res: Response) => {
  try {
    const learnerId = req.user?.id || '';
    const { orderId, orderItemId, reason } = req.body;

    const item = await OrderItemModel.findOne({ id: orderItemId }).lean<IOrderItem | null>();
    if (!item) {
      res.status(404).json({ message: 'Order item not found.' });
      return;
    }

    if (orderId && item.orderId !== orderId) {
      res.status(400).json({ message: 'orderId does not match the supplied orderItemId.' });
      return;
    }

    const order = await OrderModel.findOne({ id: item.orderId }).lean<IOrder | null>();
    if (!order) {
      res.status(404).json({ message: 'Order not found.' });
      return;
    }

    if (order.learnerId !== learnerId) {
      res.status(403).json({ message: 'Forbidden: You may only request refunds for your own orders.' });
      return;
    }

    if (order.status !== 'PAID') {
      res.status(400).json({ message: `Refunds can only be requested for PAID orders (current status: ${order.status}).` });
      return;
    }

    if (item.status === 'REFUNDED') {
      res.status(409).json({ message: 'This course purchase has already been refunded.' });
      return;
    }

    const existingRequest = await RefundModel.findOne({
      orderItemId: item.id,
      status: { $in: ['REQUESTED', 'APPROVED', 'PROCESSING', 'SUCCEEDED'] },
    }).lean<IRefund | null>();
    if (existingRequest) {
      res.status(409).json({
        message: `A refund request (${existingRequest.status}) already exists for this order item.`,
        refund: existingRequest,
      });
      return;
    }

    const paidTimestamp = new Date(order.paidAt || order.createdAt).getTime();
    const ageDays = (Date.now() - paidTimestamp) / (24 * 60 * 60 * 1000);
    if (ageDays > MAX_REFUND_WINDOW_DAYS) {
      res.status(400).json({
        error: 'REFUND_WINDOW_EXPIRED',
        message: `Refund window of ${MAX_REFUND_WINDOW_DAYS} days from purchase has expired.`,
      });
      return;
    }

    const enrollment = await EnrollmentModel.findOne({
      learnerId,
      courseId: item.courseId,
    }).lean<IEnrollment | null>();
    if (enrollment && (enrollment.progressPercentage || 0) >= MAX_REFUND_PROGRESS_PCT) {
      res.status(400).json({
        error: 'REFUND_PROGRESS_EXCEEDED',
        message: `Courses completed ${MAX_REFUND_PROGRESS_PCT}% or more (${enrollment.progressPercentage}%) are ineligible for automatic refund requests.`,
      });
      return;
    }

    const now = new Date().toISOString();
    const platformFeeReversedMinor = item.platformFeeMinor;
    const instructorNetReversedMinor = item.instructorNetMinor;
    const created = await RefundModel.create({
      id: `ref-${uuidv4().slice(0, 12)}`,
      orderId: order.id,
      orderItemId: item.id,
      learnerId,
      courseId: item.courseId,
      instructorId: item.instructorId,
      currency: item.currency,
      amountMinor: item.unitAmountMinor,
      platformFeeReversedMinor,
      instructorNetReversedMinor,
      reason: String(reason).trim(),
      status: 'REQUESTED',
      requestedBy: learnerId,
      requestedAt: now,
    }).then((doc) => doc.toObject() as IRefund);

    await repo.createAuditLog({
      id: `log-${uuidv4().slice(0, 8)}`,
      tenantId: null,
      actorId: learnerId,
      actorName: req.user?.email || learnerId,
      actorRole: req.user?.activeRole || 'LEARNER',
      action: 'REFUND_REQUESTED',
      resourceType: 'PAYMENT',
      resourceId: created.id,
      details: `Requested refund of ${item.currency} ${item.unitAmountMinor} minor units for order ${order.orderNumber}.`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: now,
    });

    res.status(201).json({
      message: 'Refund request submitted for administrator review.',
      refund: created,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to submit refund request', error: err.message });
  }
});

// GET /api/refunds/my-requests - Learner refund history
router.get('/my-requests', requireAuth, validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const learnerId = req.user?.id || '';
    const refunds = await RefundModel.find({ learnerId }).sort({ requestedAt: -1 }).lean<IRefund[]>();
    res.json({ refunds });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to load refund requests', error: err.message });
  }
});

export default router;
