import { Router, Response, NextFunction } from 'express';
import multer from 'multer';
import { optionalAuth, requireAuth, isAdminRole, AuthRequest } from '../middleware/auth';
import { storageService, FileCategory, resolveAssetPublicFlag } from '../services/storageService';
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

const ALL_UPLOAD_CATEGORIES: FileCategory[] = [
  'COURSE_THUMBNAIL',
  'IMAGE',
  'VIDEO_SOURCE',
  'TRANSCODED_HLS',
  'COURSE_MATERIAL',
  'INSTRUCTOR_VERIFICATION_DOC',
  'VERIFICATION_DOC',
  'BANK_VERIFICATION_DOC',
  'LEGACY_CERTIFICATE_ASSET',
];

function isUploadRoleAllowed(req: AuthRequest, category: FileCategory): { allowed: boolean; message?: string } {
  const user = req.user;
  if (!user) {
    return { allowed: false, message: 'Unauthorized: Authentication is required.' };
  }
  const isPlatformAdmin = isAdminRole(user.activeRole) && user.globalRole === 'PLATFORM_SUPERADMIN';
  if (isPlatformAdmin) return { allowed: true };

  if (category === 'LEGACY_CERTIFICATE_ASSET') {
    return {
      allowed: false,
      message: 'Forbidden: Historical certificate branding assets can only be managed by platform administrators.',
    };
  }
  if (category === 'INSTRUCTOR_VERIFICATION_DOC' || category === 'VERIFICATION_DOC') {
    return { allowed: true };
  }
  if (category === 'BANK_VERIFICATION_DOC') {
    if (user.activeRole === 'INSTRUCTOR') return { allowed: true };
    return {
      allowed: false,
      message: 'Forbidden: Bank/tax KYC verification documents require Instructor authorization.',
    };
  }
  // COURSE_THUMBNAIL, IMAGE, VIDEO_SOURCE, TRANSCODED_HLS, COURSE_MATERIAL
  if (user.activeRole === 'INSTRUCTOR') {
    return { allowed: true };
  }
  return {
    allowed: false,
    message: `Forbidden: Uploading '${category}' assets requires Instructor or Platform Admin authorization.`,
  };
}

// POST /api/storage/upload - Direct multipart file upload with strict 6-class authentication & ACLs
router.post(
  '/upload',
  requireAuth,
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

      if (!ALL_UPLOAD_CATEGORIES.includes(category)) {
        res.status(400).json({ message: `Unsupported upload category '${category}'.` });
        return;
      }

      const roleCheck = isUploadRoleAllowed(req, category);
      if (!roleCheck.allowed) {
        res.status(403).json({ message: roleCheck.message || 'Forbidden' });
        return;
      }

      const rawCourseId = req.body?.courseId ?? req.query.courseId;
      let courseId: string | null = null;
      if (typeof rawCourseId === 'string' && rawCourseId.trim()) {
        if (!/^[A-Za-z0-9_-]{1,128}$/.test(rawCourseId.trim())) {
          res.status(400).json({ message: 'Invalid courseId identifier.' });
          return;
        }
        courseId = rawCourseId.trim();
      }

      const requestedPublic = req.body?.isPublic === undefined
        ? undefined
        : req.body?.isPublic === true || req.body?.isPublic === 'true';
      const isPublic = resolveAssetPublicFlag(category, requestedPublic);
      const ownerId = req.user?.id || '';

      const saved = await storageService.saveManagedAsset({
        fileName: file.originalname,
        fileType: file.mimetype,
        buffer: file.buffer,
        category,
        tenantId: null,
        courseId,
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

// GET /api/storage/files/:assetId - Serve uploaded public thumbnails or authorized class-scoped files
router.get('/files/:assetId', optionalAuth, validateParams(assetIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const assetId = String(req.params.assetId);

    const result = await storageService.getManagedAssetContent({
      assetId,
      requestingTenantId: null,
      requestingUserId: req.user?.id || '',
      requestingUserRole: req.user?.activeRole || 'GUEST',
      requestingUserGlobalRole: req.user?.globalRole,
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
    const { fileName, fileType, fileSize, category, courseId, isPublic } = req.body;

    if (!fileName || !fileType || typeof fileSize !== 'number' || !category) {
      res.status(400).json({
        message: 'Missing required upload parameters: fileName, fileType, fileSize, and category are required.',
      });
      return;
    }

    const roleCheck = isUploadRoleAllowed(req, category as FileCategory);
    if (!roleCheck.allowed) {
      res.status(403).json({ message: roleCheck.message || 'Forbidden' });
      return;
    }

    const ownerId = req.user?.id || '';
    const presigned = await storageService.getPresignedUploadUrl({
      fileName,
      fileType,
      fileSize,
      category: category as FileCategory,
      tenantId: null,
      courseId: courseId || null,
      ownerId,
      isPublic: resolveAssetPublicFlag(category as FileCategory, isPublic),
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

// GET /api/storage/download/:assetId - Get presigned download URL with 6-class ACL enforcement
router.get('/download/:assetId', requireAuth, validateParams(assetIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const assetId = String(req.params.assetId);

    const downloadInfo = await storageService.getPresignedDownloadUrl({
      assetId,
      requestingTenantId: null,
      requestingUserId: req.user?.id || '',
      requestingUserRole: req.user?.activeRole || 'LEARNER',
      requestingUserGlobalRole: req.user?.globalRole,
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

// DELETE /api/storage/:assetId - Delete file asset with per-class retention rules
router.delete('/:assetId', requireAuth, validateParams(assetIdParamsSchema), async (req: AuthRequest, res: Response) => {
  try {
    const assetId = String(req.params.assetId);

    const success = await storageService.deleteAsset(
      assetId,
      null,
      req.user?.id,
      req.user?.activeRole,
      req.user?.globalRole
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
