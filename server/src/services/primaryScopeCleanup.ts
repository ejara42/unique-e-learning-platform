import {
  AssessmentModel,
  CourseAnnouncementModel,
  CourseModel,
  CourseReviewModel,
  EnrollmentModel,
  LiveSessionModel,
} from '../models';
import { cacheService } from '../cache/cacheService';

/**
 * Matches removed primary / elementary / K-12 / Grades 1-8 scope identifiers
 * while preserving Secondary High School (Grades 9-12) and higher education tiers.
 */
export const DISALLOWED_PRIMARY_COURSE_REGEX =
  /\b(primary|elementary|k-?12|kindergarten|pre-?school)\b|grades?\s*[1-8](?:\s*[-–]\s*[1-8])?(?![0-9])/i;

export function isDisallowedPrimaryCourse(course?: {
  title?: string | null;
  category?: string | null;
  level?: string | null;
  slug?: string | null;
} | null): boolean {
  if (!course) return false;
  return [course.title, course.category, course.level, course.slug].some(
    (field) => typeof field === 'string' && DISALLOWED_PRIMARY_COURSE_REGEX.test(field)
  );
}

export interface PrimaryPurgeReport {
  deletedCourses: number;
  deletedCourseIds: string[];
  deletedEnrollments: number;
  deletedAssessments: number;
  deletedLiveSessions: number;
  deletedReviews: number;
  deletedAnnouncements: number;
}

/**
 * Permanently removes legacy primary/elementary/Grades 1-8 courses and dependent
 * records from MongoDB, and invalidates cached catalog entries.
 */
export async function purgePrimarySchoolCoursesFromDatabase(): Promise<PrimaryPurgeReport> {
  const matchingCourses = await CourseModel.find({
    $or: [
      { title: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
      { category: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
      { level: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
      { slug: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
    ],
  })
    .select('id title category level')
    .lean();

  const courseIds = matchingCourses.map((c: any) => c.id).filter(Boolean);

  if (courseIds.length === 0) {
    return {
      deletedCourses: 0,
      deletedCourseIds: [],
      deletedEnrollments: 0,
      deletedAssessments: 0,
      deletedLiveSessions: 0,
      deletedReviews: 0,
      deletedAnnouncements: 0,
    };
  }

  const [courseDel, enrDel, assessDel, liveDel, revDel, annDel] = await Promise.all([
    CourseModel.deleteMany({ id: { $in: courseIds } }),
    EnrollmentModel.deleteMany({ courseId: { $in: courseIds } }),
    AssessmentModel.deleteMany({ courseId: { $in: courseIds } }),
    LiveSessionModel.deleteMany({ courseId: { $in: courseIds } }),
    CourseReviewModel.deleteMany({ courseId: { $in: courseIds } }),
    CourseAnnouncementModel.deleteMany({ courseId: { $in: courseIds } }),
  ]);

  await cacheService.invalidateByTag('courses:catalog');
  for (const id of courseIds) {
    await cacheService.invalidateByTag(`course:${id}`);
  }

  return {
    deletedCourses: courseDel.deletedCount || 0,
    deletedCourseIds: courseIds,
    deletedEnrollments: enrDel.deletedCount || 0,
    deletedAssessments: assessDel.deletedCount || 0,
    deletedLiveSessions: liveDel.deletedCount || 0,
    deletedReviews: revDel.deletedCount || 0,
    deletedAnnouncements: annDel.deletedCount || 0,
  };
}
