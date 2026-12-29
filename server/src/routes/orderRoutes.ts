import { Router, Response } from 'express';
import { requireAuth, isAdminRole, AuthRequest } from '../middleware/auth';
import { validateParams, validateQuery } from '../middleware/validate';
import { OrderItemModel, OrderModel, RefundModel, TransactionModel } from '../models';
import { emptyQuerySchema, identifierParamsSchema } from '../validation/schemas';
import { IOrder, IOrderItem, IRefund, ITransaction } from '../types';

const router = Router();

// GET /api/orders/my-orders - Learner's own orders & items
router.get('/my-orders', requireAuth, validateQuery(emptyQuerySchema), async (req: AuthRequest, res: Response) => {
  try {
    const learnerId = req.user?.id || '';
    const orders = await OrderModel.find({ learnerId }).sort({ createdAt: -1 }).lean<IOrder[]>();
    const orderIds = orders.map((o) => o.id);

    const [items, refunds] = orderIds.length > 0
      ? await Promise.all([
          OrderItemModel.find({ orderId: { $in: orderIds } }).lean<IOrderItem[]>(),
          RefundModel.find({ orderId: { $in: orderIds } }).lean<IRefund[]>(),
        ])
      : [[], []];

    const enriched = orders.map((order) => ({
      ...order,
      items: items.filter((item) => item.orderId === order.id),
      refunds: refunds.filter((ref) => ref.orderId === order.id),
    }));

    res.json({
      orders: enriched,
      totalOrders: enriched.length,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to retrieve your orders', error: err.message });
  }
});

// GET /api/orders/:id - Single order receipt (strictly owner or ADMIN)
router.get('/:id', requireAuth, validateParams(identifierParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const orderId = String(req.params.id);
    const order = await OrderModel.findOne({ id: orderId }).lean<IOrder | null>();
    if (!order) {
      res.status(404).json({ message: 'Order not found.' });
      return;
    }

    const isOwner = order.learnerId === req.user?.id;
    const isAdmin = isAdminRole(req.user?.activeRole) && req.user?.globalRole === 'PLATFORM_SUPERADMIN';
    if (!isOwner && !isAdmin) {
      res.status(403).json({ message: 'Forbidden: You may only view your own order receipts.' });
      return;
    }

    const [items, transactions, refunds] = await Promise.all([
      OrderItemModel.find({ orderId: order.id }).lean<IOrderItem[]>(),
      TransactionModel.find({ orderId: order.id }).sort({ createdAt: -1 }).lean<ITransaction[]>(),
      RefundModel.find({ orderId: order.id }).sort({ createdAt: -1 }).lean<IRefund[]>(),
    ]);

    res.json({
      order,
      items,
      transactions,
      refunds,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to load order details', error: err.message });
  }
});

export default router;
