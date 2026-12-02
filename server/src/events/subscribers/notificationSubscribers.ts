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
    socketService.emitToTenantRole(course.tenantId || null, 'INSTITUTION_ADMIN', 'notification:new', {
      id: `evt-${event.eventId}`,
      userId: 'tenant-admin',
      tenantId: course.tenantId || null,
      type: 'SYSTEM',
      title: 'New Course Authored',
      message: `${course.instructorName || 'Instructor'} published "${course.title}".`,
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

  eventBus.subscribe('PRINCIPAL_ANNOUNCEMENT', async (event) => {
    const ann = event.payload;
    if (!ann?.tenantId) return;
    const payload = {
      id: ann.id,
      tenantId: ann.tenantId,
      type: 'ANNOUNCEMENT',
      title: ann.title,
      message: ann.content,
      read: false,
      createdAt: ann.createdAt || event.timestamp,
    };
    if (ann.targetAudience === 'STUDENTS') {
      socketService.emitToTenantRole(ann.tenantId, 'STUDENT', 'notification:new', payload);
    } else if (ann.targetAudience === 'FACULTY') {
      socketService.emitToTenantRole(ann.tenantId, 'INSTRUCTOR', 'notification:new', payload);
    } else {
      socketService.emitToTenant(ann.tenantId, 'notification:new', payload);
    }
  });
}
