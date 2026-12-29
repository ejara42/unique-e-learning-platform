import { registerEnrollmentSubscribers } from './enrollmentSubscribers';
import { registerCourseSubscribers } from './courseSubscribers';
import { registerNotificationSubscribers } from './notificationSubscribers';

let subscribersRegistered = false;

export function registerAllSubscribers(): void {
  if (subscribersRegistered) return;
  subscribersRegistered = true;
  registerEnrollmentSubscribers();
  registerCourseSubscribers();
  registerNotificationSubscribers();
  console.log('📡 [EventBus] Enterprise event subscribers successfully registered.');
}
