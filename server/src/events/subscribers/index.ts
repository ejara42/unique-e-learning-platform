import { registerEnrollmentSubscribers } from './enrollmentSubscribers';
import { registerCourseSubscribers } from './courseSubscribers';
import { registerNotificationSubscribers } from './notificationSubscribers';

export function registerAllSubscribers(): void {
  registerEnrollmentSubscribers();
  registerCourseSubscribers();
  registerNotificationSubscribers();
  console.log('📡 [EventBus] Enterprise event subscribers successfully registered.');
}
