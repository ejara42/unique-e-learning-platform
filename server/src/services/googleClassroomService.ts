import crypto from 'crypto';
import { config } from '../config';
import { ExternalIntegrationModel } from '../models';
import { connectionState } from '../data/mongoConnection';

export class GoogleIntegrationNotConfiguredError extends Error {
  public readonly statusCode = 503;
  public readonly code = 'GOOGLE_CLASSROOM_NOT_CONFIGURED';

  constructor(
    message = 'Google Classroom OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server.'
  ) {
    super(message);
    this.name = 'GoogleIntegrationNotConfiguredError';
  }
}

export class GoogleConnectionRequiredError extends Error {
  public readonly statusCode = 401;
  public readonly code = 'GOOGLE_NOT_CONNECTED';

  constructor(message = 'Connect your Google Classroom account first.') {
    super(message);
    this.name = 'GoogleConnectionRequiredError';
  }
}

const GOOGLE_CLASSROOM_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.students.readonly',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
];

function getEncryptionKey(): Buffer {
  const source = (process.env.INTEGRATION_ENCRYPTION_KEY || config.jwtSecret).trim();
  return crypto.createHash('sha256').update(source).digest();
}

export function encryptSecret(plaintext: string): { ciphertext: string; iv: string; authTag: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

export function decryptSecret(ciphertext: string, ivBase64: string, authTagBase64: string): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivBase64, 'base64')
  );
  decipher.setAuthTag(Buffer.from(authTagBase64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function getGoogleOAuthConfig() {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const redirectUri = (
    process.env.GOOGLE_REDIRECT_URI ||
    `${config.apiBaseUrl}/api/integrations/google/callback`
  ).trim();

  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri,
  };
}

export function isGoogleClassroomConfigured(): boolean {
  return getGoogleOAuthConfig().configured;
}

export function signOAuthState(payload: { userId: string; tenantId?: string | null }): string {
  const body = Buffer.from(
    JSON.stringify({
      userId: payload.userId,
      tenantId: payload.tenantId || null,
      nonce: crypto.randomBytes(8).toString('hex'),
      exp: Date.now() + 10 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', config.jwtSecret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyOAuthState(state: string): { userId: string; tenantId?: string | null } | null {
  const parts = String(state || '').split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', config.jwtSecret).update(body).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed?.userId || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return { userId: String(parsed.userId), tenantId: parsed.tenantId || null };
  } catch {
    return null;
  }
}

export function buildGoogleAuthUrl(params: { userId: string; tenantId?: string | null }): string {
  const oauth = getGoogleOAuthConfig();
  if (!oauth.configured) {
    throw new GoogleIntegrationNotConfiguredError();
  }

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', oauth.clientId);
  url.searchParams.set('redirect_uri', oauth.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('scope', GOOGLE_CLASSROOM_SCOPES.join(' '));
  url.searchParams.set('state', signOAuthState(params));
  return url.toString();
}

const inMemoryVault = new Map<string, {
  id: string;
  provider: 'GOOGLE_CLASSROOM';
  userId: string;
  tenantId?: string | null;
  email?: string;
  encryptedAccessToken: string;
  encryptedRefreshToken?: string;
  tokenIv: string;
  tokenAuthTag: string;
  refreshTokenIv?: string;
  refreshTokenAuthTag?: string;
  expiresAt?: number;
  scope?: string;
  connectedAt: string;
}>();

export async function saveGoogleTokens(params: {
  userId: string;
  tenantId?: string | null;
  email?: string;
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds?: number;
  scope?: string;
}): Promise<void> {
  const encAccess = encryptSecret(params.accessToken);
  const encRefresh = params.refreshToken ? encryptSecret(params.refreshToken) : null;
  const record = {
    id: `gint-${params.userId}`,
    provider: 'GOOGLE_CLASSROOM' as const,
    userId: params.userId,
    tenantId: params.tenantId || null,
    email: params.email,
    encryptedAccessToken: encAccess.ciphertext,
    tokenIv: encAccess.iv,
    tokenAuthTag: encAccess.authTag,
    ...(encRefresh
      ? {
          encryptedRefreshToken: encRefresh.ciphertext,
          refreshTokenIv: encRefresh.iv,
          refreshTokenAuthTag: encRefresh.authTag,
        }
      : {}),
    expiresAt: params.expiresInSeconds ? Date.now() + params.expiresInSeconds * 1000 : undefined,
    scope: params.scope,
    connectedAt: new Date().toISOString(),
  };

  inMemoryVault.set(params.userId, record);

  if (connectionState.isConnected) {
    await ExternalIntegrationModel.findOneAndUpdate(
      { provider: 'GOOGLE_CLASSROOM', userId: params.userId },
      record,
      { upsert: true, new: true }
    );
  }
}

export async function getGoogleConnectionInfo(userId: string): Promise<{
  connected: boolean;
  email?: string;
  connectedAt?: string;
}> {
  let doc: any = null;
  if (connectionState.isConnected) {
    doc = await ExternalIntegrationModel.findOne({ provider: 'GOOGLE_CLASSROOM', userId }).lean();
  } else {
    doc = inMemoryVault.get(userId) || null;
  }

  if (!doc) return { connected: false };
  return {
    connected: true,
    email: doc.email,
    connectedAt: doc.connectedAt,
  };
}

export async function disconnectGoogleAccount(userId: string): Promise<void> {
  inMemoryVault.delete(userId);
  if (connectionState.isConnected) {
    await ExternalIntegrationModel.deleteOne({ provider: 'GOOGLE_CLASSROOM', userId });
  }
}

async function getValidAccessToken(userId: string): Promise<string> {
  const oauth = getGoogleOAuthConfig();
  if (!oauth.configured) {
    throw new GoogleIntegrationNotConfiguredError();
  }

  const doc: any = connectionState.isConnected
    ? await ExternalIntegrationModel.findOne({ provider: 'GOOGLE_CLASSROOM', userId }).lean()
    : inMemoryVault.get(userId) || null;

  if (!doc) {
    throw new GoogleConnectionRequiredError();
  }

  if (doc.expiresAt && doc.expiresAt > Date.now() + 60_000) {
    return decryptSecret(doc.encryptedAccessToken, doc.tokenIv, doc.tokenAuthTag);
  }

  if (doc.encryptedRefreshToken && doc.refreshTokenIv && doc.refreshTokenAuthTag) {
    const refreshToken = decryptSecret(
      doc.encryptedRefreshToken,
      doc.refreshTokenIv,
      doc.refreshTokenAuthTag
    );
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: oauth.clientId,
        client_secret: oauth.clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });
    if (tokenRes.ok) {
      const tokenJson: any = await tokenRes.json();
      if (tokenJson.access_token) {
        await saveGoogleTokens({
          userId,
          tenantId: doc.tenantId,
          email: doc.email,
          accessToken: tokenJson.access_token,
          refreshToken,
          expiresInSeconds: tokenJson.expires_in,
          scope: tokenJson.scope || doc.scope,
        });
        return tokenJson.access_token;
      }
    }
  }

  return decryptSecret(doc.encryptedAccessToken, doc.tokenIv, doc.tokenAuthTag);
}

export async function exchangeGoogleCodeAndStore(code: string, userId: string, tenantId?: string | null) {
  const oauth = getGoogleOAuthConfig();
  if (!oauth.configured) {
    throw new GoogleIntegrationNotConfiguredError();
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: oauth.clientId,
      client_secret: oauth.clientSecret,
      redirect_uri: oauth.redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Google OAuth token exchange failed: ${errText}`);
  }

  const tokenData: any = await tokenRes.json();
  let email: string | undefined;
  try {
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (profileRes.ok) {
      const profile: any = await profileRes.json();
      email = profile.email;
    }
  } catch {
    // non-fatal
  }

  await saveGoogleTokens({
    userId,
    tenantId,
    email,
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token,
    expiresInSeconds: tokenData.expires_in,
    scope: tokenData.scope,
  });

  return { email };
}

export async function fetchGoogleClassroomCourses(userId: string): Promise<Array<{
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  room?: string;
  alternateLink?: string;
  courseState?: string;
}>> {
  const token = await getValidAccessToken(userId);
  const res = await fetch('https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE&pageSize=25', {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 401) {
    throw new GoogleConnectionRequiredError('Google Classroom authorization expired. Please reconnect.');
  }
  if (!res.ok) {
    throw new Error(`Google Classroom API error (${res.status})`);
  }

  const data: any = await res.json();
  return Array.isArray(data.courses) ? data.courses : [];
}

export async function fetchGoogleClassroomCourseDetail(userId: string, classroomId: string): Promise<{
  course: any;
  courseWork: any[];
}> {
  const token = await getValidAccessToken(userId);

  const [courseRes, workRes] = await Promise.all([
    fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(classroomId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
    fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(classroomId)}/courseWork?pageSize=50`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
  ]);

  if (!courseRes.ok) {
    throw new Error(`Unable to fetch Google Classroom course ${classroomId} (${courseRes.status})`);
  }

  const course = await courseRes.json();
  const workData: any = workRes.ok ? await workRes.json() : { courseWork: [] };
  return {
    course,
    courseWork: Array.isArray(workData.courseWork) ? workData.courseWork : [],
  };
}
