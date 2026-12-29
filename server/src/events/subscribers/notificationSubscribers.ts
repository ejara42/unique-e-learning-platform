import { eventBus } from '../eventBus';
import { dispatchPersistentNotification } from '../../routes/notificationRoutes';
import { socketService } from '../../services/socketService';

export function registerNotificationSubscribers(): void {
  eventBus.subscribe('COURSE_ENROLLED', async (event) => {
    const { learnerId, courseId, courseTitle } = event.payload || {};
    if (!learnerId) return;
    await dispatchPersistentNotification({
      userId: learnerId,
      type: 'ENROLLMENT',
      title: 'Enrollment Confirmed',
      message: `You are now enrolled in ${courseTitle || 'your course'}.`,
      actionUrl: `/courses/${courseId}`,
    });
  });

  eventBus.subscribe('COURSE_CREATED', async (event) => {
    const course = event.payload;
    if (!course) return;
    socketService.emitToAdmin('notification:new', {
      id: `evt-${event.eventId}`,
      userId: 'platform-admin',
      tenantId: null,
      type: 'SYSTEM',
      title: 'New Course Authored',
      message: `${course.instructorName || 'Instructor'} submitted "${course.title}".`,
      actionUrl: `/courses/${course.id}`,
      read: false,
      createdAt: event.timestamp,
    });
  });

  eventBus.subscribe('CERTIFICATE_ISSUED', async (event) => {
    const cert = event.payload;
    if (!cert?.learnerId) return;
    await dispatchPersistentNotification({
      userId: cert.learnerId,
      tenantId: cert.tenantId || null,
      type: 'CERTIFICATE_ISSUED',
      title: 'Verifiable Certificate Awarded',
      message: `Earned ${cert.achievementTitle || cert.courseTitle} (${cert.certificateNumber}).`,
      actionUrl: `/verify/${cert.certificateNumber}`,
    });
  });

  eventBus.subscribe('ASSESSMENT_GRADED', async (event) => {
    const { learnerId, assessmentTitle, percentageScore, passed, courseId } = event.payload || {};
    if (!learnerId) return;
    await dispatchPersistentNotification({
      userId: learnerId,
      type: 'ASSESSMENT_GRADED',
      title: 'Exam / Essay Grade Finalized',
      message: `${assessmentTitle || 'Assessment'} graded: ${percentageScore}% (${passed ? 'PASSED' : 'Review Result'}).`,
      actionUrl: `/courses/${courseId}`,
    });
  });
}
