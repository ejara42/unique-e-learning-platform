import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { NotificationModel } from '../models';
import { connectionState } from '../data/mongoConnection';
import { validateBody, validateParams } from '../middleware/validate';
import { emptyBodySchema, identifierParamsSchema } from '../validation/schemas';

const router = Router();

export async function dispatchPersistentNotification(input: {
  userId: string;
  tenantId?: string | null;
  type:
    | 'COURSE_APPROVED'
    | 'COURSE_REJECTED'
    | 'ASSESSMENT_GRADED'
    | 'CERTIFICATE_ISSUED'
    | 'ANNOUNCEMENT'
    | 'INTERVENTION'
    | 'ENROLLMENT'
    | 'INSTRUCTOR_APPLICATION'
    | 'INSTRUCTOR_APPROVED'
    | 'INSTRUCTOR_REJECTED'
    | 'SYSTEM';
  title: string;
  message: string;
  actionUrl?: string;
}) {
  const { socketService } = await import('../services/socketService');
  const notification = {
    id: `notif-${uuidv4().slice(0, 10)}`,
    userId: input.userId,
    tenantId: input.tenantId || null,
    type: input.type,
    title: input.title,
    message: input.message,
    actionUrl: input.actionUrl,
    read: false,
    createdAt: new Date().toISOString(),
  };

  if (connectionState.isConnected) {
    try {
      await NotificationModel.create(notification);
    } catch {
      // ignore non-fatal DB errors on background alert creation
    }
  }

  socketService.emitToUser(input.userId, 'notification:new', notification);
  return notification;
}

// GET /api/notifications - List current user's notifications
router.get('/', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    if (!connectionState.isConnected) {
      res.json({ notifications: [], unreadCount: 0 });
      return;
    }

    const notifications = await NotificationModel.find({ userId })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();
    const unreadCount = notifications.filter((n: any) => !n.read).length;

    res.json({ notifications, unreadCount });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to retrieve notifications', error: err.message });
  }
});

// PATCH /api/notifications/read-all - Mark all unread notifications as read
router.patch('/read-all', requireAuth, validateBody(emptyBodySchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }
    if (connectionState.isConnected) {
      await NotificationModel.updateMany(
        { userId, read: false },
        { $set: { read: true, readAt: new Date().toISOString() } }
      );
    }
    res.json({ message: 'All notifications marked as read' });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to mark notifications as read', error: err.message });
  }
});

// PATCH /api/notifications/:id/read - Mark single notification as read (ownership enforced)
router.patch('/:id/read', requireAuth, validateParams(identifierParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    const notif = await NotificationModel.findOneAndUpdate(
      { id: req.params.id, userId },
      { $set: { read: true, readAt: new Date().toISOString() } },
      { new: true }
    ).lean();

    if (!notif) {
      res.status(404).json({ message: 'Notification not found' });
      return;
    }
    res.json({ notification: notif });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to update notification', error: err.message });
  }
});

export default router;
