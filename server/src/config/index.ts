import path from 'path';
import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

function resolveJwtSecret(): string {
  const configuredSecret = process.env.JWT_SECRET?.trim();

  if (isProduction) {
    if (!configuredSecret) {
      throw new Error('[FATAL] In production mode, JWT_SECRET must be explicitly configured to a secure, unique secret.');
    }
    if (configuredSecret.length < 32) {
      throw new Error('[FATAL] In production mode, JWT_SECRET must be at least 32 characters in length.');
    }
    return configuredSecret;
  }

  return configuredSecret || 'edusphere-development-secret-do-not-use-in-production';
}

function resolveApiBaseUrl(): string {
  const configured = (process.env.API_BASE_URL || process.env.RENDER_EXTERNAL_URL)?.trim();
  if (isProduction) {
    if (!configured) {
      // In Render deployments, RENDER_EXTERNAL_URL is automatically injected by Render
      const renderUrl = process.env.RENDER_EXTERNAL_URL?.trim();
      if (renderUrl) return renderUrl.replace(/\/+$/, '');
      return 'https://api.edusphere.io';
    }
    return configured.replace(/\/+$/, '');
  }
  return (configured || `http://localhost:${process.env.PORT || 5000}`).replace(/\/+$/, '');
}

function resolveStoragePublicUrl(): string {
  const configured = (
    process.env.STORAGE_PUBLIC_URL ||
    process.env.R2_PUBLIC_DOMAIN ||
    process.env.CDN_HOSTNAME
  )?.trim();
  if (configured) {
    return configured.startsWith('http') ? configured.replace(/\/+$/, '') : `https://${configured.replace(/\/+$/, '')}`;
  }
  return 'https://stream.edusphere.io';
}

function isLoopbackHttpOrigin(parsed: URL): boolean {
  return (
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  );
}

function resolveCsrfTrustedOrigins(): string[] {
  const explicitOrigins = process.env.CSRF_TRUSTED_ORIGINS?.trim();
  const fallbackOrigins = [process.env.FRONTEND_URL, process.env.CORS_ORIGIN]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(',');
  const configuredOrigins = explicitOrigins || fallbackOrigins;
  if (isProduction && !configuredOrigins) {
    throw new Error('[FATAL] CSRF_TRUSTED_ORIGINS must explicitly list the trusted frontend origins in production.');
  }

  const rawEntries = (configuredOrigins || 'http://localhost:5173')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

  const origins: string[] = [];
  for (const origin of rawEntries) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`[FATAL] Invalid CSRF trusted origin: ${origin}`);
    }

    if (parsed.origin !== origin.replace(/\/+$/, '')) {
      throw new Error(`[FATAL] CSRF trusted origins must be exact origins${isProduction ? ' using HTTPS' : ''}: ${origin}`);
    }

    if (isProduction && parsed.protocol !== 'https:') {
      if (isLoopbackHttpOrigin(parsed)) {
        console.warn(`[Config] Ignoring non-HTTPS loopback origin in production CSRF allowlist: ${origin}`);
        continue;
      }
      throw new Error(`[FATAL] CSRF trusted origins must be exact origins using HTTPS: ${origin}`);
    }

    origins.push(parsed.origin);
  }

  if (isProduction && origins.length === 0) {
    const httpsFallbackCandidates = [
      process.env.FRONTEND_URL,
      ...(process.env.CORS_ORIGIN || '').split(','),
      process.env.API_BASE_URL,
      process.env.RENDER_EXTERNAL_URL,
    ];
    for (const candidate of httpsFallbackCandidates) {
      const trimmed = candidate?.trim().replace(/\/+$/, '');
      if (!trimmed || !trimmed.startsWith('https://')) continue;
      try {
        origins.push(new URL(trimmed).origin);
      } catch {
        // ignore invalid URL
      }
    }
  }

  if (isProduction && origins.length === 0) {
    throw new Error('[FATAL] At least one HTTPS origin is required in CSRF_TRUSTED_ORIGINS, FRONTEND_URL, or CORS_ORIGIN in production.');
  }

  return [...new Set(origins)];
}

function resolveFrontendUrl(): string {
  const candidates = [
    process.env.FRONTEND_URL,
    ...(process.env.CORS_ORIGIN || '').split(','),
    process.env.RENDER_EXTERNAL_URL,
  ]
    .map(v => v?.trim().replace(/\/+$/, ''))
    .filter((v): v is string => Boolean(v));

  if (isProduction) {
    const httpsCandidate = candidates.find(v => v.startsWith('https://'));
    if (httpsCandidate) return httpsCandidate;
  }

  return candidates[0] || 'http://localhost:5173';
}

if (isProduction) {
  const mongoUri = process.env.MONGODB_URI || '';
  if (!mongoUri || mongoUri.includes('localhost') || mongoUri.includes('127.0.0.1')) {
    throw new Error(
      '[FATAL] In production mode, MONGODB_URI must be a remote MongoDB Atlas connection string. ' +
      'A localhost URI will fail on Render — configure MONGODB_URI in the Render environment variables panel.'
    );
  }
}

export function resolveMarketplaceRequireCourseReview(rawValue = process.env.MARKETPLACE_REQUIRE_COURSE_REVIEW): boolean {
  const normalized = rawValue?.trim().toLowerCase();
  return normalized !== 'false';
}

function resolvePayoutKeyring(): { currentVersion: number; keys: Record<number, string> } {
  const keys: Record<number, string> = {};
  const keyringRaw = process.env.PAYOUT_DATA_ENCRYPTION_KEYS?.trim();
  const singleKey = process.env.PAYOUT_DATA_ENCRYPTION_KEY?.trim();

  if (keyringRaw) {
    for (const pair of keyringRaw.split(',')) {
      const idx = pair.indexOf(':');
      if (idx <= 0) continue;
      const versionNum = Number(pair.slice(0, idx).trim());
      const keySecret = pair.slice(idx + 1).trim();
      if (Number.isInteger(versionNum) && versionNum >= 1 && keySecret.length >= 32) {
        keys[versionNum] = keySecret;
      }
    }
  }

  const configuredVersion = Number(process.env.PAYOUT_DATA_ENCRYPTION_KEY_CURRENT_VERSION || 1);
  const currentVersion = Number.isInteger(configuredVersion) && configuredVersion >= 1 ? configuredVersion : 1;

  if (singleKey) {
    if (isProduction && singleKey.length < 32) {
      throw new Error('[FATAL] PAYOUT_DATA_ENCRYPTION_KEY must be at least 32 characters in production mode.');
    }
    if (singleKey.length >= 32 && !keys[currentVersion]) {
      keys[currentVersion] = singleKey;
    }
  }

  if (isProduction && (!keys[currentVersion] || keys[currentVersion].length < 32)) {
    throw new Error(
      '[FATAL] In production mode, PAYOUT_DATA_ENCRYPTION_KEY (or PAYOUT_DATA_ENCRYPTION_KEYS with CURRENT_VERSION) must be explicitly configured and strictly separate from JWT_SECRET.'
    );
  }

  if (!keys[currentVersion]) {
    // Non-production test/dev-only isolated secret (never shares JWT_SECRET)
    keys[currentVersion] = 'edusphere-dev-payout-aes256-key-32b!';
  }

  return { currentVersion, keys };
}

function resolveAiUserMonthlyTokenQuota(): number | null {
  const raw = process.env.AI_USER_MONTHLY_TOKEN_QUOTA?.trim();
  if (!raw) return null;
  const parsed = Number(raw);
  if (Number.isInteger(parsed) && parsed >= 0) {
    return parsed;
  }
  return null;
}

const payoutKeyring = resolvePayoutKeyring();

function resolvePlatformFeePctBps(): number {
  const rawPct = process.env.STRIPE_COMMISSION_PCT;
  if (rawPct !== undefined && rawPct.trim() !== '') {
    const parsed = Number(rawPct);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 50) {
      return Math.round(parsed * 100);
    }
  }
  const rawBps = process.env.MARKETPLACE_PLATFORM_FEE_BPS;
  if (rawBps !== undefined && rawBps.trim() !== '') {
    const parsed = Number(rawBps);
    if (Number.isInteger(parsed) && parsed >= 100 && parsed <= 5000) {
      return parsed;
    }
  }
  return 1500; // Default 15%
}

export const config = {
  port: process.env.PORT ? parseInt(process.env.PORT, 10) : 5000,
  nodeEnv,
  isProduction,
  jwtSecret: resolveJwtSecret(),
  certificateSigningSecret: process.env.CERTIFICATE_SIGNING_SECRET?.trim() || resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/edusphere',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  frontendUrl: resolveFrontendUrl(),
  csrfTrustedOrigins: resolveCsrfTrustedOrigins(),
  apiBaseUrl: resolveApiBaseUrl(),
  storagePublicUrl: resolveStoragePublicUrl(),
  marketplaceRequireCourseReview: resolveMarketplaceRequireCourseReview(),
  payoutDataEncryptionKeyVersion: payoutKeyring.currentVersion,
  payoutDataEncryptionKeys: payoutKeyring.keys,
  platformFeePctBps: resolvePlatformFeePctBps(),
  clearanceHoldDays: Math.max(0, Number(process.env.MARKETPLACE_CLEARANCE_HOLD_DAYS || 14) || 14),
  minPayoutThresholdMinor: Math.max(100, Number(process.env.MARKETPLACE_MIN_PAYOUT_MINOR || 5000) || 5000),
  aiUserMonthlyTokenQuota: resolveAiUserMonthlyTokenQuota(),
};
