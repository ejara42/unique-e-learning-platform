import { eventBus, DomainEvent } from '../eventBus';
import { CourseModel, CourseReviewModel } from '../../models';
import { cacheService } from '../../cache/cacheService';
import { searchService } from '../../search/searchService';
import { connectionState } from '../../data/mongoConnection';
import { ICourse } from '../../types';

export interface CourseCreatedPayload extends ICourse {}

export interface CourseUpdatedPayload {
  courseId: string;
  updates: Partial<ICourse>;
  course?: ICourse | null;
}

export interface CourseDeletedPayload {
  courseId: string;
}

export interface ReviewSubmittedPayload {
  courseId: string;
  reviewId: string;
  rating: number;
  userId: string;
}

export function registerCourseSubscribers(): void {
  // COURSE_CREATED
  eventBus.subscribe<CourseCreatedPayload>('COURSE_CREATED', async (event: DomainEvent<CourseCreatedPayload>) => {
    try {
      const course = event.payload;
      await cacheService.invalidateByTag('courses:catalog');

      if (course.isPublished && !course.quarantined && course.visibility !== 'UNLISTED') {
        await searchService.indexCourse({
          id: course.id,
          title: course.title,
          slug: course.slug,
          category: course.category,
          categorySlug: course.categorySlug,
          level: course.level,
          instructorName: course.instructorName,
          institutionName: course.institutionName || 'EduSphere Academy',
          price: course.price,
          priceMinor: course.priceMinor,
          currency: course.currency,
          rating: course.rating,
          ratingCount: course.ratingCount,
          durationHours: course.durationHours,
          tags: course.learningOutcomes || [],
          isPublished: course.isPublished,
          approvalStatus: course.approvalStatus,
          quarantined: Boolean(course.quarantined),
          visibility: course.visibility,
          tenantId: course.tenantId || null,
        });
      }
    } catch (err: any) {
      console.error(`[CourseSubscriber Error - COURSE_CREATED]`, err?.message || err);
    }
  });

  // COURSE_UPDATED
  eventBus.subscribe<CourseUpdatedPayload>('COURSE_UPDATED', async (event: DomainEvent<CourseUpdatedPayload>) => {
    try {
      const { courseId, updates, course } = event.payload || ({} as CourseUpdatedPayload);
      if (!courseId || !updates) return;
      await cacheService.invalidateByTag('courses:catalog');
      await cacheService.invalidateByTag(`course:${courseId}`);

      if (updates.isPublished === true && course && !course.quarantined) {
        await searchService.indexCourse({
          id: course.id,
          title: course.title,
          slug: course.slug,
          category: course.category,
          categorySlug: course.categorySlug,
          level: course.level,
          instructorName: course.instructorName,
          institutionName: course.institutionName || 'EduSphere Academy',
          price: course.price,
          priceMinor: course.priceMinor,
          currency: course.currency,
          rating: course.rating,
          ratingCount: course.ratingCount,
          durationHours: course.durationHours,
          tags: course.learningOutcomes || [],
          isPublished: true,
          approvalStatus: course.approvalStatus,
          quarantined: Boolean(course.quarantined),
          visibility: course.visibility,
          tenantId: course.tenantId || null,
        });
        return;
      }

      await searchService.updateCourse(courseId, {
        ...(updates.title && { title: updates.title }),
        ...(updates.category && { category: updates.category }),
        ...(updates.categorySlug !== undefined && { categorySlug: updates.categorySlug }),
        ...(updates.level && { level: updates.level }),
        ...(updates.visibility && { visibility: updates.visibility }),
        ...(updates.approvalStatus && { approvalStatus: updates.approvalStatus }),
        ...(typeof updates.quarantined === 'boolean' && { quarantined: updates.quarantined }),
        ...(typeof updates.durationHours === 'number' && { durationHours: updates.durationHours }),
        ...(typeof updates.price === 'number' && { price: updates.price }),
        ...(typeof updates.priceMinor === 'number' && { priceMinor: updates.priceMinor }),
        ...(updates.currency && { currency: updates.currency }),
        ...(typeof updates.rating === 'number' && { rating: updates.rating }),
        ...(typeof updates.ratingCount === 'number' && { ratingCount: updates.ratingCount }),
        ...(typeof updates.isPublished === 'boolean' && { isPublished: updates.isPublished }),
      });
    } catch (err: any) {
      console.error(`[CourseSubscriber Error - COURSE_UPDATED]`, err?.message || err);
    }
  });

  // COURSE_DELETED
  eventBus.subscribe<CourseDeletedPayload>('COURSE_DELETED', async (event: DomainEvent<CourseDeletedPayload>) => {
    try {
      const courseId = event.payload?.courseId;
      if (!courseId) return;
      await cacheService.invalidateByTag('courses:catalog');
      await cacheService.invalidateByTag(`course:${courseId}`);
      await searchService.deleteCourse(courseId);
    } catch (err: any) {
      console.error(`[CourseSubscriber Error - COURSE_DELETED]`, err?.message || err);
    }
  });

  // REVIEW_SUBMITTED
  eventBus.subscribe<ReviewSubmittedPayload>('REVIEW_SUBMITTED', async (event: DomainEvent<ReviewSubmittedPayload>) => {
    try {
      const { courseId } = event.payload;
      let allReviews: any[] = [];
      if (connectionState.isConnected) {
        try {
          allReviews = await CourseReviewModel.find({ courseId });
        } catch (dbErr: any) {
          console.warn(`[CourseSubscriber] Could not fetch reviews from db: ${dbErr?.message}`);
        }
      }

      if (allReviews.length > 0) {
        const avgRating = allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length;
        const roundedRating = Math.round(avgRating * 10) / 10;
        const ratingCount = allReviews.length;

        if (connectionState.isConnected) {
          try {
            await CourseModel.findOneAndUpdate(
              { id: courseId },
              { rating: roundedRating, ratingCount }
            );
          } catch {}
        }

        await cacheService.invalidateByTag(`course:${courseId}`);
        await cacheService.invalidateByTag('courses:catalog');

        await searchService.updateCourse(courseId, {
          rating: roundedRating,
          ratingCount,
        });
      }
    } catch (err: any) {
      console.error(`[CourseSubscriber Error - REVIEW_SUBMITTED]`, err?.message || err);
    }
  });
}
