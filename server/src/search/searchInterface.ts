import { CourseApprovalStatus, CourseVisibility } from '../types';

export interface CourseSearchDocument {
  id: string;
  title: string;
  slug: string;
  category: string;
  categorySlug?: string;
  level: string;
  instructorName: string;
  institutionName: string;
  price: number;
  priceMinor?: number;
  currency?: string;
  enrolledCount?: number;
  createdAt?: string;
  rating: number;
  ratingCount: number;
  durationHours: number;
  tags: string[];
  isPublished: boolean;
  approvalStatus?: CourseApprovalStatus;
  quarantined?: boolean;
  tenantId: string | null;
  visibility?: CourseVisibility;
}

export type SearchSortOption = 'relevance' | 'popular' | 'rating' | 'price_asc' | 'price_desc' | 'newest';

export interface SearchQueryOptions {
  query?: string;
  category?: string;
  level?: string;
  instructorId?: string;
  tenantId?: string | null;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  sort?: SearchSortOption;
  page?: number;
  limit?: number;
}

export interface SearchResult<T> {
  hits: T[];
  totalHits: number;
  page: number;
  totalPages: number;
  facets: {
    categories: Record<string, number>;
    levels: Record<string, number>;
    priceRanges: Record<string, number>;
  };
}

export interface ISearchProvider {
  indexCourse(course: CourseSearchDocument): Promise<void>;
  updateCourse(courseId: string, updates: Partial<CourseSearchDocument>): Promise<void>;
  deleteCourse(courseId: string): Promise<void>;
  searchCourses(options: SearchQueryOptions): Promise<SearchResult<CourseSearchDocument>>;
}
