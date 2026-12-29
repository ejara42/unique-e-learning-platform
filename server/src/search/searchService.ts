import mongoose from 'mongoose';
import {
  CourseSearchDocument,
  SearchQueryOptions,
  SearchResult,
  ISearchProvider,
} from './searchInterface';
import { CourseModel } from '../models';
import { repo } from '../data/dbRepository';
import { connectionState } from '../data/mongoConnection';
import { DISALLOWED_PRIMARY_COURSE_REGEX, isDisallowedPrimaryCourse } from '../services/primaryScopeCleanup';

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,     // deletion
          dp[i][j - 1] + 1,     // insertion
          dp[i - 1][j - 1] + 1  // substitution
        );
      }
    }
  }

  return dp[m][n];
}

const HIDDEN_SEARCH_APPROVAL_STATUSES = new Set([
  'DRAFT',
  'PENDING_REVIEW',
  'UNDER_PRINCIPAL_REVIEW',
  'REJECTED',
  'SUSPENDED',
]);

function isCourseSearchDiscoverable(course: Partial<CourseSearchDocument>): boolean {
  if (!course.isPublished) return false;
  if (course.quarantined) return false;
  if (course.visibility === 'UNLISTED') return false;
  if (course.approvalStatus && HIDDEN_SEARCH_APPROVAL_STATUSES.has(course.approvalStatus)) return false;
  if (isDisallowedPrimaryCourse(course as any)) return false;
  return true;
}

export class EnterpriseSearchService implements ISearchProvider {
  private indexedCourses: Map<string, CourseSearchDocument> = new Map();
  private isInitialized = false;

  constructor() {}

  public async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      const allCourses = await repo.getCourses();
      for (const c of allCourses) {
        const doc: CourseSearchDocument = {
          id: c.id,
          title: c.title,
          slug: c.slug,
          category: c.category,
          categorySlug: (c as any).categorySlug,
          level: c.level,
          instructorName: c.instructorName,
          institutionName: c.institutionName || 'EduSphere Academy',
          price: c.price,
          priceMinor: (c as any).priceMinor,
          currency: (c as any).currency,
          enrolledCount: c.enrolledCount,
          createdAt: c.createdAt,
          rating: c.rating,
          ratingCount: c.ratingCount,
          durationHours: c.durationHours,
          tags: c.learningOutcomes || [],
          isPublished: c.isPublished,
          approvalStatus: (c as any).approvalStatus,
          quarantined: Boolean((c as any).quarantined),
          tenantId: c.tenantId || null,
          visibility: (c as any).visibility || 'PUBLIC',
        };
        if (isCourseSearchDiscoverable(doc)) {
          this.indexedCourses.set(c.id, doc);
        }
      }
      this.isInitialized = true;
      console.log(`🔎 [EduSphere Search] Initialized search engine with ${this.indexedCourses.size} published courses.`);
    } catch (e: any) {
      console.warn('[Search] Initialization warning:', e.message);
    }
  }

  async indexCourse(course: CourseSearchDocument): Promise<void> {
    if (isCourseSearchDiscoverable(course)) {
      this.indexedCourses.set(course.id, { ...course });
    } else {
      this.indexedCourses.delete(course.id);
    }
  }

  async updateCourse(courseId: string, updates: Partial<CourseSearchDocument>): Promise<void> {
    const existing = this.indexedCourses.get(courseId);
    if (existing) {
      const merged = { ...existing, ...updates };
      if (isCourseSearchDiscoverable(merged)) {
        this.indexedCourses.set(courseId, merged);
      } else {
        this.indexedCourses.delete(courseId);
      }
    }
  }

  async deleteCourse(courseId: string): Promise<void> {
    this.indexedCourses.delete(courseId);
  }

  async searchCourses(options: SearchQueryOptions): Promise<SearchResult<CourseSearchDocument>> {
    const page = Math.max(1, options.page || 1);
    const limit = Math.max(1, Math.min(100, options.limit || 20));
    const sortBy = options.sort || 'relevance';

    // When connected to live MongoDB and in-memory index has not been explicitly populated by offline tests,
    // execute indexed MongoDB $match + $facet aggregation directly so scaling/pagination never load the full catalog.
    const useLiveMongoFacet =
      connectionState.isConnected &&
      mongoose.connection.readyState === 1 &&
      typeof CourseModel.aggregate === 'function' &&
      this.indexedCourses.size === 0;

    if (useLiveMongoFacet) {
      const skip = (page - 1) * limit;
      const baseMatch: Record<string, any> = {
        isPublished: true,
        quarantined: { $ne: true },
        approvalStatus: {
          $nin: ['DRAFT', 'PENDING_REVIEW', 'UNDER_PRINCIPAL_REVIEW', 'REJECTED', 'SUSPENDED'],
        },
        $nor: [
          { title: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
          { category: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
          { level: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
          { slug: { $regex: DISALLOWED_PRIMARY_COURSE_REGEX } },
        ],
      };

      if (options.tenantId) {
        baseMatch.$or = [
          { visibility: 'PUBLIC' },
          { tenantId: options.tenantId, visibility: 'INSTITUTION_RESTRICTED' },
        ];
      } else {
        baseMatch.visibility = 'PUBLIC';
      }
      if (options.instructorId) {
        baseMatch.instructorId = options.instructorId;
      }
      if (options.category) {
        const escapedCat = options.category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const slugCat = options.category.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        baseMatch.$and = [
          ...(baseMatch.$and || []),
          {
            $or: [
              { category: new RegExp(escapedCat, 'i') },
              ...(slugCat ? [{ categorySlug: slugCat }] : []),
            ],
          },
        ];
      }
      if (options.level) {
        baseMatch.level = new RegExp(`^${options.level.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
      }
      if (typeof options.minPrice === 'number' || typeof options.maxPrice === 'number') {
        const priceRange: Record<string, number> = {};
        if (typeof options.minPrice === 'number') priceRange.$gte = options.minPrice;
        if (typeof options.maxPrice === 'number') priceRange.$lte = options.maxPrice;
        baseMatch.price = priceRange;
      }
      if (typeof options.minRating === 'number') {
        baseMatch.rating = { $gte: options.minRating };
      }

      const rawQuery = (options.query || '').trim();
      const queryMatch = { ...baseMatch };
      if (rawQuery) {
        const escapedQ = rawQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        queryMatch.$and = [
          ...(baseMatch.$and || []),
          {
            $or: [
              { title: new RegExp(escapedQ, 'i') },
              { tagline: new RegExp(escapedQ, 'i') },
              { description: new RegExp(escapedQ, 'i') },
              { category: new RegExp(escapedQ, 'i') },
              { instructorName: new RegExp(escapedQ, 'i') },
            ],
          },
        ];
      }

      const mongoSort: Record<string, 1 | -1> =
        sortBy === 'rating'
          ? { rating: -1, ratingCount: -1 }
          : sortBy === 'price_asc'
            ? { priceMinor: 1, price: 1 }
            : sortBy === 'price_desc'
              ? { priceMinor: -1, price: -1 }
              : sortBy === 'newest'
                ? { createdAt: -1 }
                : { enrolledCount: -1, rating: -1 };

      const [agg] = (await CourseModel.aggregate([
        { $match: queryMatch },
        {
          $facet: {
            items: [{ $sort: mongoSort }, { $skip: skip }, { $limit: limit }],
            totalCount: [{ $count: 'count' }],
            categories: [{ $group: { _id: '$category', count: { $sum: 1 } } }],
            levels: [{ $group: { _id: '$level', count: { $sum: 1 } } }],
            priceRanges: [
              {
                $group: {
                  _id: {
                    $switch: {
                      branches: [
                        { case: { $eq: [{ $ifNull: ['$price', 0] }, 0] }, then: 'Free (0)' },
                        { case: { $lt: [{ $ifNull: ['$price', 0] }, 50] }, then: 'Under $50' },
                        { case: { $lte: [{ $ifNull: ['$price', 0] }, 100] }, then: '$50 - $100' },
                      ],
                      default: 'Over $100',
                    },
                  },
                  count: { $sum: 1 },
                },
              },
            ],
          },
        },
      ])) as any[];

      const toSearchDoc = (c: any): CourseSearchDocument => ({
        id: c.id,
        title: c.title,
        slug: c.slug,
        category: c.category,
        categorySlug: c.categorySlug,
        level: c.level,
        instructorName: c.instructorName,
        institutionName: c.institutionName || 'EduSphere Academy',
        price: c.price,
        priceMinor: c.priceMinor,
        currency: c.currency,
        enrolledCount: c.enrolledCount,
        createdAt: c.createdAt,
        rating: c.rating,
        ratingCount: c.ratingCount,
        durationHours: c.durationHours,
        tags: c.learningOutcomes || [],
        isPublished: Boolean(c.isPublished),
        approvalStatus: c.approvalStatus,
        quarantined: Boolean(c.quarantined),
        tenantId: c.tenantId || null,
        visibility: c.visibility || 'PUBLIC',
      });

      const hits = ((agg?.items || []) as any[]).filter((c) => !isDisallowedPrimaryCourse(c)).map(toSearchDoc);
      const totalHits = Number(agg?.totalCount?.[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(totalHits / limit));
      const facets = {
        categories: {} as Record<string, number>,
        levels: {} as Record<string, number>,
        priceRanges: {
          'Free (0)': 0,
          'Under $50': 0,
          '$50 - $100': 0,
          'Over $100': 0,
        } as Record<string, number>,
      };
      for (const row of agg?.categories || []) {
        if (row?._id) facets.categories[String(row._id)] = Number(row.count || 0);
      }
      for (const row of agg?.levels || []) {
        if (row?._id) facets.levels[String(row._id)] = Number(row.count || 0);
      }
      for (const row of agg?.priceRanges || []) {
        if (row?._id && Object.prototype.hasOwnProperty.call(facets.priceRanges, row._id)) {
          facets.priceRanges[row._id] = Number(row.count || 0);
        }
      }

      if (hits.length > 0 || !rawQuery) {
        return { hits, totalHits, page, totalPages, facets };
      }
    }

    if (!this.isInitialized) {
      await this.initialize();
    }

    const rawQuery = (options.query || '').trim().toLowerCase();
    const queryTokens = rawQuery.split(/\s+/).filter(Boolean);

    let candidates = Array.from(this.indexedCourses.values());

    // 0. Moderation, Quarantine & Visibility Isolation
    const requestingTenantId = options.tenantId || null;
    candidates = candidates.filter(c => {
      if (!isCourseSearchDiscoverable(c)) return false;
      const visibility = c.visibility || 'PUBLIC';
      if (visibility === 'PUBLIC') return true;
      if (visibility === 'INSTITUTION_RESTRICTED') {
        return requestingTenantId !== null && c.tenantId === requestingTenantId;
      }
      return false;
    });

    // 1. Facet Filtering
    if (options.category) {
      const catLower = options.category.toLowerCase();
      candidates = candidates.filter(
        c => c.category.toLowerCase() === catLower || (c.categorySlug || '').toLowerCase() === catLower
      );
    }
    if (options.level) {
      const lvlLower = options.level.toLowerCase();
      candidates = candidates.filter(c => c.level.toLowerCase() === lvlLower);
    }
    if (options.tenantId) {
      candidates = candidates.filter(c => c.tenantId === options.tenantId);
    }
    if (typeof options.minPrice === 'number') {
      candidates = candidates.filter(c => c.price >= options.minPrice!);
    }
    if (typeof options.maxPrice === 'number') {
      candidates = candidates.filter(c => c.price <= options.maxPrice!);
    }
    if (typeof options.minRating === 'number') {
      candidates = candidates.filter(c => c.rating >= options.minRating!);
    }

    // Compute Facets before text filtering
    const facets = {
      categories: {} as Record<string, number>,
      levels: {} as Record<string, number>,
      priceRanges: {
        'Free (0)': 0,
        'Under $50': 0,
        '$50 - $100': 0,
        'Over $100': 0,
      },
    };

    for (const c of candidates) {
      facets.categories[c.category] = (facets.categories[c.category] || 0) + 1;
      facets.levels[c.level] = (facets.levels[c.level] || 0) + 1;
      if (c.price === 0) facets.priceRanges['Free (0)']++;
      else if (c.price < 50) facets.priceRanges['Under $50']++;
      else if (c.price <= 100) facets.priceRanges['$50 - $100']++;
      else facets.priceRanges['Over $100']++;
    }

    // 2. Typo-Tolerant & Substring Ranking
    let scoredHits: Array<{ doc: CourseSearchDocument; score: number }> = [];

    if (queryTokens.length === 0) {
      // Default: rank by rating and popularity
      scoredHits = candidates.map(doc => ({ doc, score: doc.rating * 10 + doc.ratingCount }));
    } else {
      for (const doc of candidates) {
        const searchableText = `${doc.title} ${doc.category} ${doc.instructorName} ${doc.institutionName} ${doc.tags.join(' ')}`.toLowerCase();
        let score = 0;
        let allTokensMatched = true;

        for (const token of queryTokens) {
          if (searchableText.includes(token)) {
            // Exact substring match
            score += 10;
            if (doc.title.toLowerCase().includes(token)) {
              score += 15; // Title bonus
            }
          } else {
            // Fuzzy Typo-Tolerance match (allow edit distance <= 2 for words >= 4 chars)
            const words = searchableText.split(/\s+/);
            const minDistance = Math.min(
              ...words.map(w => (Math.abs(w.length - token.length) <= 2 ? levenshteinDistance(w, token) : 99))
            );

            if (minDistance <= 2 && token.length >= 4) {
              score += (3 - minDistance) * 3; // Typo match
            } else {
              allTokensMatched = false;
            }
          }
        }

        if (score > 0 && (queryTokens.length <= 1 || allTokensMatched)) {
          // Weight by rating
          score += doc.rating * 2;
          scoredHits.push({ doc, score });
        }
      }
    }

    if (sortBy === 'popular') {
      scoredHits.sort((a, b) => (b.doc.enrolledCount || 0) - (a.doc.enrolledCount || 0) || b.score - a.score);
    } else if (sortBy === 'rating') {
      scoredHits.sort((a, b) => (b.doc.rating || 0) - (a.doc.rating || 0) || (b.doc.ratingCount || 0) - (a.doc.ratingCount || 0));
    } else if (sortBy === 'price_asc') {
      scoredHits.sort((a, b) => (a.doc.price || 0) - (b.doc.price || 0));
    } else if (sortBy === 'price_desc') {
      scoredHits.sort((a, b) => (b.doc.price || 0) - (a.doc.price || 0));
    } else if (sortBy === 'newest') {
      scoredHits.sort((a, b) => (Date.parse(b.doc.createdAt || '') || 0) - (Date.parse(a.doc.createdAt || '') || 0));
    } else {
      scoredHits.sort((a, b) => b.score - a.score);
    }

    // 3. Pagination
    const totalHits = scoredHits.length;
    const totalPages = Math.ceil(totalHits / limit) || 1;
    const offset = (page - 1) * limit;
    const hits = scoredHits.slice(offset, offset + limit).map(s => s.doc);

    return {
      hits,
      totalHits,
      page,
      totalPages,
      facets,
    };
  }
}

export const searchService = new EnterpriseSearchService();
