import { Router, Response } from 'express';
import { repo } from '../data/dbRepository';
import { cacheService } from '../cache/cacheService';
import { validateQuery } from '../middleware/validate';
import { emptyQuerySchema } from '../validation/schemas';

const router = Router();

// GET /api/categories - Public marketplace category directory with published public course counts
router.get('/', validateQuery(emptyQuerySchema), async (_req, res: Response, next) => {
  try {
    const cacheKey = 'categories:public';
    const cached = await cacheService.get<{ categories: any[]; total: number }>(cacheKey);
    if (cached) {
      res.setHeader('X-Cache-Status', 'HIT');
      res.json(cached);
      return;
    }

    const rawCategories = await repo.getCategoriesWithCourseCounts();
    const categories = rawCategories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description || '',
      icon: cat.icon || 'BookOpen',
      displayOrder: cat.displayOrder,
      isActive: cat.isActive,
      courseCount: cat.courseCount ?? 0,
    }));

    const payload = { categories, total: categories.length };
    await cacheService.set(cacheKey, payload, {
      ttlSeconds: 300,
      tags: ['categories:public', 'courses:catalog'],
    });

    res.setHeader('X-Cache-Status', 'MISS');
    res.json(payload);
  } catch (err: any) {
    if (
      err.name === 'DatabaseUnavailableError' ||
      err.statusCode === 503 ||
      err.name === 'MongooseError' ||
      err.name === 'MongoServerSelectionError' ||
      (typeof err.message === 'string' && err.message.includes('buffering timed out'))
    ) {
      res.status(503).json({ error: 'SERVICE_UNAVAILABLE', message: err.message });
      return;
    }
    next(err);
  }
});

export default router;
