import { Router, Request, Response } from 'express';
import { searchService } from '../search/searchService';
import { SearchSortOption } from '../search/searchInterface';
import { validateQuery } from '../middleware/validate';
import { searchCoursesQuerySchema } from '../validation/schemas';

const router = Router();

// GET /api/search/courses - Decoupled Typo-Tolerant, MongoDB Faceted Marketplace Search
router.get('/courses', validateQuery(searchCoursesQuerySchema), async (req: Request, res: Response) => {
  try {
    const {
      q,
      category,
      level,
      instructorId,
      minPrice,
      maxPrice,
      minRating,
      sort,
      page,
      limit,
    } = req.query;

    const results = await searchService.searchCourses({
      query: (q as string) || '',
      category: category as string,
      level: level as string,
      instructorId: instructorId as string,
      tenantId: null,
      minPrice: minPrice !== undefined ? Number(minPrice) : undefined,
      maxPrice: maxPrice !== undefined ? Number(maxPrice) : undefined,
      minRating: minRating !== undefined ? Number(minRating) : undefined,
      sort: (sort as SearchSortOption) || 'relevance',
      page: page ? parseInt(page as string, 10) : 1,
      limit: limit ? parseInt(limit as string, 10) : 20,
    });

    res.json(results);
  } catch (err: any) {
    res.status(500).json({ message: 'Search query execution failed', error: err.message });
  }
});

export default router;
