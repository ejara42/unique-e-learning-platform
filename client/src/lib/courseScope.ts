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
