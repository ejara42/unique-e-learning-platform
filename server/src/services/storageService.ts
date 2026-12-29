import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  FileAssetModel,
  IFileAssetDocument,
  EnrollmentModel,
  CertificateModel,
  InstructorApplicationModel,
} from '../models';
import { connectionState } from '../data/mongoConnection';

export type FileCategory =
  | 'COURSE_THUMBNAIL'
  | 'IMAGE'
  | 'VIDEO_SOURCE'
  | 'TRANSCODED_HLS'
  | 'COURSE_MATERIAL'
  | 'INSTRUCTOR_VERIFICATION_DOC'
  | 'VERIFICATION_DOC'
  | 'BANK_VERIFICATION_DOC'
  | 'LEGACY_CERTIFICATE_ASSET';

export interface StorageConfig {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  region: string;
  publicDomain?: string;
}

export interface PresignedUploadOptions {
  fileName: string;
  fileType: string;
  fileSize: number;
  category: FileCategory;
  tenantId?: string | null;
  courseId?: string | null;
  ownerId: string;
  isPublic?: boolean;
}

export interface PresignedUploadResult {
  assetId: string;
  key: string;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresInSeconds: number;
  publicUrl?: string;
}

export interface PresignedDownloadOptions {
  assetId: string;
  requestingTenantId?: string | null;
  requestingUserId: string;
  requestingUserRole: string;
  requestingUserGlobalRole?: string;
  allowCertificateBrandingAsset?: boolean;
}

const IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
];

const VERIFICATION_DOC_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const ALLOWED_MIME_TYPES: Record<FileCategory, string[]> = {
  COURSE_THUMBNAIL: IMAGE_MIME_TYPES,
  IMAGE: IMAGE_MIME_TYPES,
  LEGACY_CERTIFICATE_ASSET: ['image/jpeg', 'image/png', 'image/webp'],
  COURSE_MATERIAL: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
    'text/plain',
    'text/csv',
    'application/csv',
    'text/markdown',
    ...IMAGE_MIME_TYPES,
  ],
  VIDEO_SOURCE: [
    'video/mp4',
    'video/quicktime',
    'video/webm',
    'video/x-matroska',
  ],
  TRANSCODED_HLS: [
    'application/vnd.apple.mpegurl',
    'application/x-mpegurl',
    'video/mp2t',
  ],
  INSTRUCTOR_VERIFICATION_DOC: VERIFICATION_DOC_MIME_TYPES,
  VERIFICATION_DOC: VERIFICATION_DOC_MIME_TYPES,
  BANK_VERIFICATION_DOC: VERIFICATION_DOC_MIME_TYPES,
};

const EXTENSION_MIME_MAP: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip',
  txt: 'text/plain',
  csv: 'text/csv',
  md: 'text/markdown',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
};

const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/x-png': 'image/png',
  'image/x-webp': 'image/webp',
  'application/x-zip-compressed': 'application/zip',
  'application/x-compressed': 'application/zip',
  'application/x-csv': 'text/csv',
  'text/x-csv': 'text/csv',
  'text/comma-separated-values': 'text/csv',
  'application/x-msexcel': 'application/vnd.ms-excel',
};

const MAX_INLINE_MONGO_BYTES = 12 * 1024 * 1024;
const LOCAL_UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

const MAX_FILE_SIZE_BYTES: Record<FileCategory, number> = {
  COURSE_THUMBNAIL: 10 * 1024 * 1024, // 10 MB
  IMAGE: 10 * 1024 * 1024, // 10 MB
  LEGACY_CERTIFICATE_ASSET: 10 * 1024 * 1024, // 10 MB
  INSTRUCTOR_VERIFICATION_DOC: 25 * 1024 * 1024, // 25 MB
  VERIFICATION_DOC: 25 * 1024 * 1024, // 25 MB
  BANK_VERIFICATION_DOC: 25 * 1024 * 1024, // 25 MB
  COURSE_MATERIAL: 50 * 1024 * 1024, // 50 MB
  TRANSCODED_HLS: 100 * 1024 * 1024, // 100 MB per segment
  VIDEO_SOURCE: 1024 * 1024 * 1024, // 1 GB
};

export function resolveAssetPublicFlag(category: FileCategory, requestedPublic?: boolean): boolean {
  if (category === 'COURSE_THUMBNAIL' || category === 'IMAGE') {
    return requestedPublic !== false;
  }
  return false;
}

export class StorageService {
  private config: StorageConfig;
  private localMemoryAssets = new Map<string, any>();

  constructor() {
    this.config = {
      endpoint: process.env.R2_ENDPOINT || process.env.S3_ENDPOINT || 'https://cloudflare-r2.edusphere.io',
      accessKeyId: process.env.R2_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || process.env.S3_SECRET_ACCESS_KEY || '',
      bucketName: process.env.R2_BUCKET_NAME || process.env.S3_BUCKET_NAME || 'edusphere-media-production',
      region: process.env.S3_REGION || 'auto',
      publicDomain: process.env.R2_PUBLIC_DOMAIN || process.env.S3_PUBLIC_DOMAIN,
    };
  }

  public resolveMimeType(fileName: string, rawFileType?: string): string {
    const normalized = rawFileType?.trim().toLowerCase().split(';')[0] || '';
    const aliased = MIME_ALIASES[normalized] || normalized;
    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    const fromExt = EXTENSION_MIME_MAP[ext];
    if (aliased && aliased !== 'application/octet-stream') {
      // Windows/Linux tools sometimes tag Office Open XML or CSV files with generic zip/text MIME types; prefer the known extension type
      if (fromExt && ['xlsx', 'docx', 'pptx', 'csv'].includes(ext) && aliased !== fromExt) {
        return fromExt;
      }
      return aliased;
    }
    return fromExt || aliased || 'application/octet-stream';
  }

  public validateUploadRequest(options: {
    fileName: string;
    fileType: string;
    fileSize: number;
    category: FileCategory;
  }): string {
    const { fileName, fileType, fileSize, category } = options;

    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    const dangerousExtensions = ['exe', 'bat', 'cmd', 'sh', 'php', 'js', 'jar', 'vbs', 'scr', 'msi', 'com', 'svg', 'html', 'htm'];
    if (dangerousExtensions.includes(ext)) {
      throw new Error(`Security Violation: Uploading executable file type '.${ext}' is prohibited.`);
    }

    const resolvedMimeType = this.resolveMimeType(fileName, fileType);
    const allowedTypes = ALLOWED_MIME_TYPES[category];
    if (!allowedTypes || !allowedTypes.includes(resolvedMimeType)) {
      throw new Error(`Forbidden file type '${resolvedMimeType}' for category '${category}'. Permitted types: ${allowedTypes?.join(', ') || 'none'}`);
    }

    const maxSize = MAX_FILE_SIZE_BYTES[category];
    if (!Number.isSafeInteger(fileSize) || fileSize <= 0 || fileSize > maxSize) {
      throw new Error(`File size ${Math.round(fileSize / (1024 * 1024))}MB exceeds maximum allowable limit of ${Math.round(maxSize / (1024 * 1024))}MB for category '${category}'.`);
    }

    return resolvedMimeType;
  }

  public isConfigured(): boolean {
    return Boolean(
      this.config.endpoint &&
      this.config.accessKeyId &&
      this.config.secretAccessKey &&
      this.config.bucketName
    );
  }

  public getTelemetry() {
    const configured = this.isConfigured();
    return {
      configured,
      provider: configured
        ? 'Cloudflare R2 (S3-Compatible Object Storage)'
        : 'Managed Platform Storage (MongoDB + Disk Fallback)',
      bucket: this.config.bucketName,
      region: this.config.region,
      endpointConfigured: Boolean(this.config.endpoint),
      status: configured ? 'ONLINE' : 'FALLBACK_ACTIVE',
    };
  }

  /**
   * Generates AWS SigV4 Presigned URL for Upload (PUT)
   */
  async getPresignedUploadUrl(options: PresignedUploadOptions): Promise<PresignedUploadResult> {
    const { fileName, fileSize, category, tenantId, courseId, ownerId } = options;
    const isPublic = resolveAssetPublicFlag(category, options.isPublic);
    const resolvedFileType = this.validateUploadRequest({
      fileName,
      fileType: options.fileType,
      fileSize,
      category,
    });

    if (!this.isConfigured()) {
      throw new Error('Object storage is not configured; upload URL generation is unavailable.');
    }
    if (!connectionState.isConnected) {
      throw new Error('MongoDB is required to persist uploaded file metadata.');
    }

    // 4. Construct S3/R2 Object Key (preserve legacy tenant prefix when provided, marketplace otherwise)
    const assetId = `asset-${uuidv4().slice(0, 12)}`;
    const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const tenantPrefix = tenantId ? `tenants/${tenantId}` : 'marketplace';
    const key = `${tenantPrefix}/${category.toLowerCase()}/${ownerId}/${assetId}-${sanitizedFileName}`;

    // 5. Generate SigV4 Presigned Upload URL (15 minutes expiry)
    const expiresInSeconds = 900;
    const uploadUrl = this.generateSigV4Url('PUT', key, expiresInSeconds, {
      'content-type': resolvedFileType,
    });

    // 6. Persist the asset record before returning a URL.
    const assetRecord = {
      id: assetId,
      key,
      bucket: this.config.bucketName,
      fileName: sanitizedFileName,
      fileType: resolvedFileType,
      fileSize,
      tenantId: tenantId || null,
      courseId: courseId || null,
      ownerId,
      category,
      isPublic,
      status: 'PENDING',
      storageProvider: 'R2' as const,
      createdAt: new Date().toISOString(),
    };
    await FileAssetModel.create(assetRecord);

    const publicUrl = isPublic
      ? (this.config.publicDomain
          ? `${this.config.publicDomain.replace(/\/+$/, '')}/${key}`
          : `${this.config.endpoint.replace(/\/+$/, '')}/${this.config.bucketName}/${key}`)
      : undefined;

    return {
      assetId,
      key,
      uploadUrl,
      method: 'PUT',
      headers: {
        'Content-Type': resolvedFileType,
      },
      expiresInSeconds,
      publicUrl,
    };
  }

  /**
   * Uploads and persists an asset via backend storage (R2 when configured, managed MongoDB/disk fallback otherwise).
   */
  async saveManagedAsset(options: {
    fileName: string;
    fileType: string;
    buffer: Buffer;
    category: FileCategory;
    tenantId?: string | null;
    courseId?: string | null;
    ownerId: string;
    isPublic?: boolean;
  }): Promise<{ assetId: string; fileUrl: string; asset: any }> {
    const { fileName, buffer, category, tenantId, courseId, ownerId } = options;
    const isPublic = resolveAssetPublicFlag(category, options.isPublic);
    const fileSize = buffer.length;
    const resolvedFileType = this.validateUploadRequest({
      fileName,
      fileType: options.fileType,
      fileSize,
      category,
    });

    const assetId = `asset-${uuidv4().slice(0, 12)}`;
    const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const tenantPrefix = tenantId ? `tenants/${tenantId}` : 'marketplace';
    const key = `${tenantPrefix}/${category.toLowerCase()}/${ownerId}/${assetId}-${sanitizedFileName}`;

    let storageProvider: 'R2' | 'MANAGED_DB' | 'LOCAL_DISK' = 'MANAGED_DB';
    let r2PublicUrl: string | undefined;
    let inlineData: Buffer | undefined;
    let localPath: string | undefined;

    if (this.isConfigured()) {
      try {
        r2PublicUrl = await this.uploadBuffer(key, buffer, resolvedFileType);
        storageProvider = 'R2';
      } catch (r2Err: any) {
        console.warn('[Storage] R2 managed upload fallback activated:', r2Err?.message || r2Err);
      }
    }

    if (storageProvider !== 'R2') {
      if (connectionState.isConnected && fileSize <= MAX_INLINE_MONGO_BYTES) {
        inlineData = buffer;
        storageProvider = 'MANAGED_DB';
      } else {
        fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
        const diskFileName = `${assetId}-${sanitizedFileName}`;
        const resolvedPath = path.resolve(LOCAL_UPLOADS_DIR, diskFileName);
        if (!resolvedPath.startsWith(LOCAL_UPLOADS_DIR + path.sep)) {
          throw new Error('Security Violation: Resolved storage path escapes upload root.');
        }
        fs.writeFileSync(resolvedPath, buffer);
        localPath = diskFileName;
        storageProvider = 'LOCAL_DISK';
      }
    }

    const assetRecord = {
      id: assetId,
      key,
      bucket: this.config.bucketName,
      fileName: sanitizedFileName,
      fileType: resolvedFileType,
      fileSize,
      tenantId: tenantId || null,
      courseId: courseId || null,
      ownerId,
      category,
      isPublic,
      status: 'READY' as const,
      storageProvider,
      inlineData,
      localPath,
      createdAt: new Date().toISOString(),
    };

    if (connectionState.isConnected) {
      await FileAssetModel.create(assetRecord);
    } else {
      this.localMemoryAssets.set(assetId, assetRecord);
    }

    const fileUrl =
      storageProvider === 'R2' && isPublic && r2PublicUrl
        ? r2PublicUrl
        : `/api/storage/files/${assetId}`;

    const { inlineData: _omitBytes, localPath: _omitPath, ...publicMetadata } = assetRecord;
    return {
      assetId,
      fileUrl,
      asset: {
        ...publicMetadata,
        fileUrl,
      },
    };
  }

  private isPlatformAdminCaller(role?: string, globalRole?: string): boolean {
    const isAdminRoleName = role === 'ADMIN' || role === 'PLATFORM_ADMIN' || role === 'PLATFORM_SUPERADMIN';
    if (!isAdminRoleName) return false;
    if (globalRole !== undefined) {
      return globalRole === 'PLATFORM_SUPERADMIN';
    }
    return true;
  }

  private async hasActiveCourseEnrollment(courseId: string, learnerId: string): Promise<boolean> {
    if (!courseId || !learnerId) return false;
    try {
      const { repo } = await import('../data/dbRepository');
      if (repo.isMongoActive() && typeof repo.getEnrollment === 'function') {
        const direct = await repo.getEnrollment(courseId, learnerId).catch(() => null);
        if (direct && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(direct.status)) {
          return true;
        }
      }
      if (typeof EnrollmentModel.findOne === 'function') {
        const found = await EnrollmentModel.findOne({
          courseId,
          learnerId,
          status: { $in: ['ENROLLED', 'ACTIVE', 'COMPLETED'] },
        }).lean();
        if (found) return true;
      }
    } catch {
      // ignore offline stub fallback failure
    }
    return false;
  }

  private async isAssetInCertificateSnapshot(assetId: string): Promise<boolean> {
    try {
      const targetSuffix = `/api/storage/files/${assetId}`;
      const escapedSuffix = targetSuffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`${escapedSuffix}$`);
      const match = await CertificateModel.findOne({
        $or: [
          { 'brandingSnapshot.logoUrl': regex },
          { 'brandingSnapshot.sealImageUrl': regex },
        ],
      }).lean();
      return Boolean(match);
    } catch {
      return false;
    }
  }

  private async authorizeAssetRead(
    asset: any,
    options: {
      requestingTenantId?: string | null;
      requestingUserId?: string;
      requestingUserRole?: string;
      requestingUserGlobalRole?: string;
      allowCertificateBrandingAsset?: boolean;
    }
  ): Promise<void> {
    const isAdmin = this.isPlatformAdminCaller(options.requestingUserRole, options.requestingUserGlobalRole);
    const isOwner = Boolean(options.requestingUserId && asset.ownerId === options.requestingUserId);
    const category = String(asset.category || 'COURSE_MATERIAL') as FileCategory;

    if (category === 'COURSE_THUMBNAIL' || category === 'IMAGE') {
      if (asset.isPublic || isOwner || isAdmin) return;
      throw new Error('Forbidden: Thumbnail access requires ownership or platform administration.');
    }

    if (category === 'VIDEO_SOURCE' || category === 'TRANSCODED_HLS') {
      if (isOwner || isAdmin) return;
      throw new Error('Forbidden: Raw video assets and HLS objects are restricted to the course author or signed DRM playback.');
    }

    if (category === 'INSTRUCTOR_VERIFICATION_DOC' || category === 'VERIFICATION_DOC') {
      if (isOwner || isAdmin) return;
      throw new Error('Forbidden: Verification documents are strictly private to the uploading applicant and platform administrators.');
    }

    if (category === 'BANK_VERIFICATION_DOC') {
      if (!isOwner && !isAdmin) {
        throw new Error('Forbidden: Financial KYC documents are restricted to the owner and platform administrators.');
      }
      const { repo } = await import('../data/dbRepository');
      if (repo.isMongoActive() || Object.prototype.hasOwnProperty.call(repo, 'createAuditLog')) {
        await repo.createAuditLog({
          id: `log-${uuidv4().slice(0, 8)}`,
          tenantId: null,
          actorId: options.requestingUserId || 'admin',
          actorName: isAdmin ? 'Platform Administrator' : 'Asset Owner',
          actorRole: options.requestingUserRole || 'ADMIN',
          action: 'BANK_KYC_DOC_VIEWED',
          resourceType: 'FILE_ASSET',
          resourceId: asset.id,
          details: `Accessed private bank verification document ${asset.fileName}.`,
          ipAddress: '127.0.0.1',
          timestamp: new Date().toISOString(),
        }).catch(() => undefined);
      }
      return;
    }

    if (category === 'LEGACY_CERTIFICATE_ASSET') {
      if (isAdmin || options.allowCertificateBrandingAsset || (await this.isAssetInCertificateSnapshot(asset.id))) {
        return;
      }
      throw new Error('Forbidden: Historical certificate branding asset is only accessible for verified credential snapshots or administrators.');
    }

    // COURSE_MATERIAL (Class 3): strictly ownerId, ADMIN, or active non-refunded enrolled learner in asset.courseId (never isSameTenant)
    if (isOwner || isAdmin) return;
    if (asset.courseId && options.requestingUserId) {
      const enrolled = await this.hasActiveCourseEnrollment(asset.courseId, options.requestingUserId);
      if (enrolled) return;
    }
    throw new Error('Forbidden: Active course enrollment or ownership is required to access course material.');
  }

  /**
   * Streams or resolves managed asset bytes with strict 6-class asset authorization.
   */
  async getManagedAssetContent(options: {
    assetId: string;
    requestingTenantId?: string | null;
    requestingUserId?: string;
    requestingUserRole?: string;
    requestingUserGlobalRole?: string;
    allowCertificateBrandingAsset?: boolean;
  }): Promise<{
    fileName: string;
    fileType: string;
    fileSize: number;
    buffer?: Buffer;
    redirectUrl?: string;
  }> {
    const { assetId } = options;

    let asset: any = null;
    if (connectionState.isConnected) {
      asset = await FileAssetModel.findOne({ id: assetId }).select('+inlineData +localPath').lean();
    } else {
      asset = this.localMemoryAssets.get(assetId) || null;
    }

    if (!asset) {
      throw new Error(`File asset '${assetId}' not found`);
    }
    if (asset.status === 'DELETED') {
      throw new Error('Requested file asset has been deleted');
    }

    await this.authorizeAssetRead(asset, options);

    if (asset.storageProvider === 'R2') {
      const downloadUrl = this.generateSigV4Url('GET', asset.key, 3600);
      return {
        fileName: asset.fileName,
        fileType: asset.fileType,
        fileSize: asset.fileSize,
        redirectUrl: downloadUrl,
      };
    }

    if (asset.inlineData) {
      const buffer = Buffer.isBuffer(asset.inlineData)
        ? asset.inlineData
        : Buffer.from(asset.inlineData.buffer || asset.inlineData);
      return {
        fileName: asset.fileName,
        fileType: asset.fileType,
        fileSize: buffer.length,
        buffer,
      };
    }

    if (asset.localPath) {
      const resolvedPath = path.resolve(LOCAL_UPLOADS_DIR, path.basename(asset.localPath));
      if (!resolvedPath.startsWith(LOCAL_UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
        throw new Error('Stored file bytes are unavailable on disk');
      }
      const buffer = fs.readFileSync(resolvedPath);
      return {
        fileName: asset.fileName,
        fileType: asset.fileType,
        fileSize: buffer.length,
        buffer,
      };
    }

    throw new Error('File asset content is unavailable');
  }

  /**
   * Confirms upload completion and activates file asset
   */
  async confirmUpload(assetId: string, ownerId: string): Promise<any> {
    if (!connectionState.isConnected) {
      throw new Error('MongoDB is required to confirm uploaded file metadata.');
    }
    const asset: any = await FileAssetModel.findOne({ id: assetId });
    if (!asset) {
      throw new Error(`File asset '${assetId}' not found`);
    }
    if (asset.ownerId !== ownerId) {
      throw new Error('Forbidden: Only the asset owner can confirm upload completion');
    }

    const headUrl = this.generateSigV4Url('HEAD', asset.key, 300);
    const objectResponse = await fetch(headUrl, { method: 'HEAD' });
    if (!objectResponse.ok) {
      throw new Error(`Uploaded object verification failed with HTTP ${objectResponse.status}`);
    }
    const actualSize = Number(objectResponse.headers.get('content-length'));
    if (!Number.isSafeInteger(actualSize) || actualSize !== asset.fileSize) {
      throw new Error('Uploaded object size does not match the declared file size.');
    }

    asset.status = 'READY';
    await asset.save();
    return asset;
  }

  /**
   * Generates secure Presigned Download URL with 6-Class Asset Access Control
   */
  async getPresignedDownloadUrl(options: PresignedDownloadOptions): Promise<{ downloadUrl: string; expiresInSeconds: number; fileName: string }> {
    const { assetId } = options;

    if (!connectionState.isConnected) {
      throw new Error('MongoDB is required to authorize file downloads.');
    }
    const asset: any = await FileAssetModel.findOne({ id: assetId });
    if (!asset) {
      throw new Error(`File asset '${assetId}' not found`);
    }
    if (asset.status === 'DELETED') {
      throw new Error('Requested file asset has been deleted');
    }

    await this.authorizeAssetRead(asset, options);

    if (asset.storageProvider === 'MANAGED_DB' || asset.storageProvider === 'LOCAL_DISK') {
      return {
        downloadUrl: `/api/storage/files/${asset.id}`,
        expiresInSeconds: 3600,
        fileName: asset.fileName,
      };
    }

    const expiresInSeconds = 3600; // 1 hour
    const downloadUrl = this.generateSigV4Url('GET', asset.key, expiresInSeconds);

    return {
      downloadUrl,
      expiresInSeconds,
      fileName: asset.fileName,
    };
  }

  /**
   * Deletes object from R2 and marks asset as DELETED with strict per-class retention rules
   */
  async deleteAsset(
    assetId: string,
    _requestingTenantId?: string | null,
    requestingUserId?: string,
    requestingUserRole?: string,
    requestingUserGlobalRole?: string
  ): Promise<boolean> {
    if (!connectionState.isConnected) {
      throw new Error('MongoDB is required to authorize file deletion.');
    }
    const asset: any = await FileAssetModel.findOne({ id: assetId });
    if (!asset) return false;

    const isOwner = Boolean(requestingUserId && asset.ownerId === requestingUserId);
    const isAdmin = this.isPlatformAdminCaller(requestingUserRole, requestingUserGlobalRole);
    const category = String(asset.category || 'COURSE_MATERIAL') as FileCategory;

    if (category === 'LEGACY_CERTIFICATE_ASSET') {
      if (!isAdmin) {
        throw new Error('Forbidden: Historical certificate branding assets may only be deleted by platform administrators.');
      }
    } else if (category === 'BANK_VERIFICATION_DOC') {
      if (!isAdmin) {
        throw new Error('Forbidden: Financial KYC documents are subject to administrator retention policy.');
      }
    } else if (category === 'INSTRUCTOR_VERIFICATION_DOC' || category === 'VERIFICATION_DOC') {
      if (!isAdmin) {
        if (!isOwner) {
          throw new Error('Forbidden: Insufficient privileges to delete this verification document.');
        }
        try {
          const lockedApp = await InstructorApplicationModel.findOne({
            userId: asset.ownerId,
            verificationAssetIds: asset.id,
            status: 'APPROVED',
          }).lean();
          if (lockedApp) {
            throw new Error('Forbidden: Verification documents linked to an approved instructor application cannot be deleted.');
          }
        } catch (err: any) {
          if (String(err?.message || '').includes('Forbidden')) throw err;
        }
      }
    } else if (!isOwner && !isAdmin) {
      throw new Error('Forbidden: Insufficient privileges to delete this file asset');
    }

    asset.status = 'DELETED';
    await asset.save();

    const { repo } = await import('../data/dbRepository');
    if (category === 'LEGACY_CERTIFICATE_ASSET' && (repo.isMongoActive() || Object.prototype.hasOwnProperty.call(repo, 'createAuditLog'))) {
      await repo.createAuditLog({
        id: `log-${uuidv4().slice(0, 8)}`,
        tenantId: null,
        actorId: requestingUserId || 'admin',
        actorName: 'Platform Administrator',
        actorRole: requestingUserRole || 'ADMIN',
        action: 'LEGACY_CERTIFICATE_ASSET_DELETED',
        resourceType: 'FILE_ASSET',
        resourceId: asset.id,
        details: `Deleted legacy certificate branding asset ${asset.fileName}.`,
        ipAddress: '127.0.0.1',
        timestamp: new Date().toISOString(),
      }).catch(() => undefined);
    }

    // If R2 credentials are fully configured for an R2-backed asset, dispatch remote S3 DELETE request
    if (asset.storageProvider !== 'MANAGED_DB' && asset.storageProvider !== 'LOCAL_DISK' && this.isConfigured()) {
      const deleteUrl = this.generateSigV4Url('DELETE', asset.key, 300);
      const response = await fetch(deleteUrl, { method: 'DELETE' });
      if (!response.ok) {
        throw new Error(`Remote object deletion failed with HTTP ${response.status}`);
      }
    }

    return true;
  }

  /**
   * Helper: uploads buffer directly (used by worker for HLS master manifest and video segments)
   */
  async uploadBuffer(key: string, buffer: Buffer, contentType: string): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error('Object storage is not configured; buffer upload is unavailable.');
    }

    const putUrl = this.generateSigV4Url('PUT', key, 600, { 'content-type': contentType });
    const res = await fetch(putUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: new Uint8Array(buffer),
    });

    if (!res.ok) {
      throw new Error(`Failed to upload object to R2: HTTP ${res.status} ${res.statusText}`);
    }

    return this.config.publicDomain
      ? `${this.config.publicDomain.replace(/\/+$/, '')}/${key}`
      : `${this.config.endpoint.replace(/\/+$/, '')}/${this.config.bucketName}/${key}`;
  }

  /**
   * Cryptographic AWS Signature Version 4 (SigV4) Presigned URL Generator
   * Pure Node.js built-in crypto implementation - ZERO external packages required!
   */
  public generateSigV4Url(
    method: 'GET' | 'PUT' | 'DELETE' | 'HEAD',
    objectKey: string,
    expiresInSeconds: number = 900,
    headersToSign: Record<string, string> = {}
  ): string {
    const rawEndpoint = (
      this.config.endpoint.includes('://')
        ? this.config.endpoint
        : `https://${this.config.endpoint}`
    ).replace(/\/+$/, '');
    const cleanKey = objectKey.replace(/^\/+/, '');
    const urlObj = new URL(rawEndpoint);
    const host = urlObj.host;

    // Path Style vs Virtual Hosted Style: R2 standard format is /bucket/key
    const canonicalUri = `/${this.config.bucketName}/${cleanKey}`;
    const date = new Date();
    const amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, ''); // YYYYMMDDTHHMMSSZ
    const dateStamp = amzDate.slice(0, 8); // YYYYMMDD
    const region = this.config.region || 'auto';
    const service = 's3';
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

    const accessKey = this.config.accessKeyId;
    const secretKey = this.config.secretAccessKey;
    if (!accessKey || !secretKey) {
      throw new Error('Object storage credentials are not configured.');
    }

    const queryParams: Record<string, string> = {
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${accessKey}/${credentialScope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': expiresInSeconds.toString(),
      'X-Amz-SignedHeaders': 'host',
    };

    // Sort query parameters
    const canonicalQueryString = Object.keys(queryParams)
      .sort()
      .map(k => `${encodeURIComponent(k)}=${encodeURIComponent(queryParams[k])}`)
      .join('&');

    const canonicalHeaders = `host:${host}\n`;
    const signedHeaders = 'host';
    const payloadHash = 'UNSIGNED-PAYLOAD';

    const canonicalRequest = [
      method,
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');

    // Derive Signing Key
    const kDate = crypto.createHmac('sha256', `AWS4${secretKey}`).update(dateStamp).digest();
    const kRegion = crypto.createHmac('sha256', kDate).update(region).digest();
    const kService = crypto.createHmac('sha256', kRegion).update(service).digest();
    const kSigning = crypto.createHmac('sha256', kService).update('aws4_request').digest();

    const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    return `${rawEndpoint}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
  }
}

export const storageService = new StorageService();
