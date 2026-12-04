import { Router, Response, NextFunction } from 'express';
import multer from 'multer';
import { optionalAuth, requireAuth, AuthRequest } from '../middleware/auth';
import { storageService, FileCategory } from '../services/storageService';
import { validateBody, validateParams } from '../middleware/validate';
import { assetIdParamsSchema, storageConfirmSchema, storageUploadSchema } from '../validation/schemas';

const router = Router();

const MAX_DIRECT_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB for managed upload endpoint
const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DIRECT_UPLOAD_BYTES,
    files: 1,
  },
});

function authorizeUploadRequest(req: AuthRequest, res: Response, next: NextFunction): void {
  const requestedCategory = String(req.query.category || req.headers['x-upload-category'] || '').toUpperCase();
  if (req.user) {
    next();
    return;
  }
  if (requestedCategory === 'VERIFICATION_DOC') {
    next();
    return;
  }
  res.status(401).json({
    message: 'Unauthorized: Bearer token required or session cookie required.',
  });
}

// POST /api/storage/upload - Direct multipart file upload with R2 or managed backend storage
router.post(
  '/upload',
  optionalAuth,
  authorizeUploadRequest,
  (req: AuthRequest, res: Response, next: NextFunction) => {
    uploadMiddleware.single('file')(req, res, (err: any) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ message: 'Uploaded file exceeds the 50MB direct upload limit.' });
          return;
        }
        res.status(400).json({ message: err?.message || 'Invalid multipart upload request.' });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ message: 'No file attached. Select an image or document to upload.' });
        return;
      }

      const category = String(
        req.body?.category || req.query.category || req.headers['x-upload-category'] || 'COURSE_MATERIAL'
      ).toUpperCase() as FileCategory;

      if (!req.user && category !== 'VERIFICATION_DOC') {
        res.status(401).json({
          message: 'Unauthorized: Authentication is required to upload files in this category.',
        });
        return;
      }

      const allowedCategories: FileCategory[] = ['COURSE_MATERIAL', 'IMAGE', 'VIDEO_SOURCE', 'VERIFICATION_DOC'];
      if (!allowedCategories.includes(category)) {
        res.status(400).json({ message: `Unsupported upload category '${category}'.` });
        return;
      }

      const isPublic =
        req.body?.isPublic === true ||
        req.body?.isPublic === 'true' ||
        category === 'IMAGE' ||
        category === 'VERIFICATION_DOC';
      const tenantId = req.user?.institutionId || (req as any).tenant?.tenantId || null;
      const ownerId = req.user?.id || 'guest-applicant';

      const saved = await storageService.saveManagedAsset({
        fileName: file.originalname,
        fileType: file.mimetype,
        buffer: file.buffer,
        category,
        tenantId,
        ownerId,
        isPublic,
      });

      res.status(201).json({
        message: 'File uploaded and persisted successfully',
        assetId: saved.assetId,
        fileUrl: saved.fileUrl,
        asset: saved.asset,
      });
    } catch (err: any) {
      const message = err?.message || 'File upload failed';
      const status =
        message.includes('Forbidden') || message.includes('Security Violation')
          ? 403
          : message.includes('exceeds maximum allowable limit')
            ? 413
            : 400;
      res.status(status).json({ message });
    }
  }
);

// GET /api/storage/files/:assetId - Serve uploaded public or authorized tenant/owner files
router.get('/files/:assetId', optionalAuth, validateParams(assetIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const assetId = String(req.params.assetId);
    const tenantId = req.user?.institutionId || (req as any).tenant?.tenantId || null;

    const result = await storageService.getManagedAssetContent({
      assetId,
      requestingTenantId: tenantId,
      requestingUserId: req.user?.id || '',
      requestingUserRole: req.user?.activeRole || 'GUEST',
    });

    if (result.redirectUrl) {
      res.redirect(302, result.redirectUrl);
      return;
    }

    res.setHeader('Content-Type', result.fileType || 'application/octet-stream');
    res.setHeader('Content-Length', String(result.fileSize));
    res.setHeader('Content-Disposition', `inline; filename="${result.fileName.replace(/"/g, '')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(result.buffer);
  } catch (err: any) {
    const status = err?.message?.includes('Forbidden') ? 403 : 404;
    res.status(status).json({ message: err?.message || 'File asset not found' });
  }
});

// POST /api/storage/presigned-upload - Request secure presigned upload URL
router.post('/presigned-upload', requireAuth, validateBody(storageUploadSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { fileName, fileType, fileSize, category, isPublic } = req.body;

    if (!fileName || !fileType || typeof fileSize !== 'number' || !category) {
      res.status(400).json({
        message: 'Missing required upload parameters: fileName, fileType, fileSize, and category are required.',
      });
      return;
    }

    const tenantId = req.user?.institutionId || (req as any).tenant?.tenantId || null;
    const ownerId = req.user?.id || 'anonymous';

    const presigned = await storageService.getPresignedUploadUrl({
      fileName,
      fileType,
      fileSize,
      category: category as FileCategory,
      tenantId,
      ownerId,
      isPublic: Boolean(isPublic),
    });

    res.status(200).json({
      message: 'Presigned upload URL generated successfully',
      ...presigned,
    });
  } catch (err: any) {
    const status = err.message.includes('Forbidden') || err.message.includes('Security Violation') ? 403 : 400;
    res.status(status).json({ message: err.message });
  }
});

// POST /api/storage/confirm-upload - Confirm file has been transferred to R2
router.post('/confirm-upload', requireAuth, validateBody(storageConfirmSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { assetId } = req.body;
    if (!assetId) {
      res.status(400).json({ message: 'assetId is required' });
      return;
    }

    const asset = await storageService.confirmUpload(assetId, req.user?.id || '');
    res.status(200).json({
      message: 'File upload confirmed and activated',
      asset,
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/storage/download/:assetId - Get presigned download URL with tenant isolation
router.get('/download/:assetId', requireAuth, validateParams(assetIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const assetId = String(req.params.assetId);
    const tenantId = req.user?.institutionId || (req as any).tenant?.tenantId || null;

    const downloadInfo = await storageService.getPresignedDownloadUrl({
      assetId,
      requestingTenantId: tenantId,
      requestingUserId: req.user?.id || '',
      requestingUserRole: req.user?.activeRole || 'STUDENT',
    });

    res.status(200).json({
      message: 'Presigned download URL generated successfully',
      ...downloadInfo,
    });
  } catch (err: any) {
    const status = err.message.includes('Forbidden') ? 403 : 404;
    res.status(status).json({ message: err.message });
  }
});

// DELETE /api/storage/:assetId - Delete file asset
router.delete('/:assetId', requireAuth, validateParams(assetIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const assetId = String(req.params.assetId);
    const tenantId = req.user?.institutionId || (req as any).tenant?.tenantId || null;

    const success = await storageService.deleteAsset(
      assetId,
      tenantId,
      req.user?.id,
      req.user?.activeRole
    );

    if (!success) {
      res.status(404).json({ message: 'File asset not found' });
      return;
    }

    res.status(200).json({ message: 'File asset successfully deleted' });
  } catch (err: any) {
    const status = err.message.includes('Forbidden') ? 403 : 500;
    res.status(status).json({ message: err.message });
  }
});

// GET /api/storage/telemetry - Object storage telemetry
router.get('/telemetry', (_req, res) => {
  res.json({ storage: storageService.getTelemetry() });
});

export default router;
