import {
  IUser,
  ICourse,
  IEnrollment,
  IAssessment,
  IAssessmentSubmission,
  ICertificate,
  ILiveSession,
  IAuditLog,
  UserRole,
  CatalogSortOption,
  ICategory,
  ICatalogFacets,
  ICatalogPagination,
  INotification,
  IInstructorApplication,
  IAdminMarketplaceMetrics,
  ISupportTicket,
} from '../types';

export class ApiError extends Error {
  status?: number;
  code?: string;
  retryable: boolean;
  details?: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    status?: number,
    code?: string,
    retryable = false,
    details?: Array<{ field: string; message: string }>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
    this.details = details;
  }
}

// In local development, Vite proxies '/api' to 'http://localhost:5000'.
// Production browser sessions use the same-site API host at 'https://api.edusphere.io'.
const rawApiUrl = import.meta.env.VITE_API_URL?.trim();
const API_BASE = rawApiUrl
  ? rawApiUrl.replace(/\/+$/, '').endsWith('/api')
    ? rawApiUrl.replace(/\/+$/, '')
    : `${rawApiUrl.replace(/\/+$/, '')}/api`
  : '/api';

export function getApiBaseUrl(): string {
  return API_BASE;
}

export function getSocketBaseUrl(): string {
  if (rawApiUrl) {
    return rawApiUrl.replace(/\/+$/, '').replace(/\/api$/, '');
  }
  return typeof window !== 'undefined' ? window.location.origin : '';
}

function getRequestTimeoutMs() {
  return 20000;
}

const SESSION_TOKEN_STORAGE_KEY = 'edusphere_session_token';

let cachedCsrfToken: string | null = null;
let csrfTokenLoaded = false;
let csrfTokenRequest: Promise<string | null> | null = null;
let cachedSessionToken: string | null = null;
let authSessionEpoch = 0;

export function getSessionToken(): string | null {
  if (cachedSessionToken) return cachedSessionToken;
  if (typeof window === 'undefined') return null;
  try {
    const stored = sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY)?.trim() || null;
    if (stored) cachedSessionToken = stored;
    return stored;
  } catch {
    return null;
  }
}

export function setSessionToken(token: string | null): void {
  authSessionEpoch += 1;
  const normalized = token?.trim() || null;
  cachedSessionToken = normalized;
  if (typeof window === 'undefined') return;
  try {
    if (normalized) {
      sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, normalized);
    } else {
      sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore sessionStorage restrictions
  }
}

export function clearSessionToken(): void {
  setSessionToken(null);
}

function setCachedCsrfToken(token: string | null): void {
  cachedCsrfToken = token;
  csrfTokenLoaded = true;
}

export function clearCsrfTokenCache(): void {
  cachedCsrfToken = null;
  csrfTokenLoaded = false;
}

function resolveApiFileUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  if (rawUrl.startsWith('/api/')) {
    if (/^https?:\/\//i.test(API_BASE)) {
      const apiOriginBase = API_BASE.replace(/\/api$/i, '');
      return `${apiOriginBase}${rawUrl}`;
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}${rawUrl}`;
    }
  }
  return rawUrl;
}

const UPLOAD_MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv',
  txt: 'text/plain',
  md: 'text/markdown',
  zip: 'application/zip',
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

function inferUploadMimeType(file: File): string {
  const raw = file.type?.trim().toLowerCase() || '';
  if (raw && raw !== 'application/octet-stream') {
    return raw === 'image/jpg' ? 'image/jpeg' : raw;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return UPLOAD_MIME_BY_EXT[ext] || raw || 'application/octet-stream';
}

function extractHtmlErrorSummary(text: string, status: number): string {
  const preMatch = text.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
  const cleanSummary = (preMatch?.[1] || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleanSummary
    ? `${cleanSummary}. Ensure the latest EduSphere backend API server is built, restarted, or deployed.`
    : `The backend API server returned an unexpected HTML error response (HTTP ${status}). Ensure the latest backend is deployed.`;
}

async function parseExamImportFileWithFallback(
  res: Response
): Promise<{ data: any; htmlErrorSummary: string | null }> {
  const contentType = (typeof res.headers?.get === 'function' ? res.headers.get('content-type') || '' : '').toLowerCase();
  if (contentType.includes('application/json') || (!contentType && typeof res.json === 'function')) {
    return {
      data: await res.json().catch(() => ({})),
      htmlErrorSummary: null,
    };
  }
  const text = await res.text().catch(() => '');
  if (isHtmlResponseText(text)) {
    return {
      data: {},
      htmlErrorSummary: extractHtmlErrorSummary(text, res.status),
    };
  }
  return {
    data: { message: text || `Failed with HTTP ${res.status}` },
    htmlErrorSummary: null,
  };
}

function isHtmlResponseText(text: string): boolean {
  const sample = text.trimStart().slice(0, 256).toLowerCase();
  return sample.startsWith('<!doctype') || sample.startsWith('<html') || sample.includes('<head');
}

function createCsrfNonJsonError(status: number, bodyText: string): ApiError {
  if (isHtmlResponseText(bodyText) && status === 200) {
    return new ApiError(
      'Unable to reach the EduSphere API server cleanly (received web app HTML from /api/auth/csrf). Check that the backend server is running and VITE_API_URL is configured correctly.',
      502,
      'API_MISCONFIGURED',
      false
    );
  }

  if (status >= 500 || status === 0) {
    return new ApiError(
      `The backend API server is unreachable or starting up (HTTP ${status || 'network'}). Please ensure the API server is running and retry shortly.`,
      status || 502,
      'CSRF_BACKEND_UNAVAILABLE',
      true
    );
  }

  return new ApiError(
    `The server returned a non-JSON CSRF token response (HTTP ${status}).`,
    status,
    'INVALID_CSRF_RESPONSE',
    false
  );
}

async function getCsrfToken(): Promise<string | null> {
  if (csrfTokenLoaded) return cachedCsrfToken;
  if (!csrfTokenRequest) {
    csrfTokenRequest = (async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), getRequestTimeoutMs());
      let response: Response;
      try {
        response = await fetch(`${API_BASE}/auth/csrf`, {
          credentials: 'include',
          signal: controller.signal,
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          throw new ApiError('Timed out while contacting the server for a CSRF token.', 408, 'CSRF_TIMEOUT', true);
        }
        const message = error instanceof Error ? error.message : 'Network error while obtaining a CSRF token.';
        throw new ApiError(message, 0, 'CSRF_NETWORK_ERROR', true);
      } finally {
        clearTimeout(timeoutId);
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        const bodyText = await response.text().catch(() => '');
        // Older API builds without /api/auth/csrf return 404; let unauthenticated endpoints respond directly.
        if (response.status === 404) {
          clearCsrfTokenCache();
          return null;
        }
        throw createCsrfNonJsonError(response.status, bodyText);
      }

      let data: { csrfToken?: unknown; message?: string };
      try {
        data = await response.json() as { csrfToken?: unknown; message?: string };
      } catch {
        throw new ApiError('The server returned malformed JSON from the CSRF token endpoint.', response.status, 'INVALID_CSRF_RESPONSE', response.status >= 500);
      }

      if (response.status === 404) {
        clearCsrfTokenCache();
        return null;
      }

      if (!response.ok) {
        throw new ApiError(
          data.message || 'Unable to obtain a CSRF token.',
          response.status,
          'CSRF_TOKEN_ERROR',
          response.status >= 500
        );
      }

      if (data.csrfToken !== null && typeof data.csrfToken !== 'string') {
        throw new ApiError('The server returned an invalid CSRF token payload.', response.status, 'INVALID_CSRF_RESPONSE');
      }

      const nextToken = typeof data.csrfToken === 'string' ? data.csrfToken : null;
      setCachedCsrfToken(nextToken);
      return nextToken;
    })().finally(() => {
      csrfTokenRequest = null;
    });
  }
  return csrfTokenRequest;
}

async function request<T>(endpoint: string, options: RequestInit = {}, hasRetriedCsrf = false): Promise<T> {
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const cleanEndpoint = normalizedEndpoint.startsWith('/api/')
    ? normalizedEndpoint.slice(4)
    : normalizedEndpoint === '/api'
      ? ''
      : normalizedEndpoint;

  const url = endpoint.startsWith('http://') || endpoint.startsWith('https://')
    ? endpoint
    : `${API_BASE}${cleanEndpoint}`;

  const method = (options.method || 'GET').toUpperCase();
  const isApiRequest = !endpoint.startsWith('http://') && !endpoint.startsWith('https://');
  const sessionEpochAtStart = authSessionEpoch;
  const bearerToken = isApiRequest ? getSessionToken() : null;
  const needsCsrf = isApiRequest && !bearerToken && !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const csrfToken = needsCsrf ? await getCsrfToken() : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
    ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), getRequestTimeoutMs());

  try {
    const res = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
      credentials: 'include',
    });

    let data: any;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    try {
      if (contentType.includes('application/json')) {
        data = await res.json();
      } else {
        const text = await res.text();
        if (isHtmlResponseText(text)) {
          if (res.ok) {
            throw new ApiError(
              'Unable to reach the EduSphere API server cleanly (received web app HTML instead of JSON). Verify that VITE_API_URL or the /api proxy points to the backend server.',
              502,
              'API_MISCONFIGURED',
              false
            );
          }
          const preMatch = text.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
          const cleanSummary = (preMatch?.[1] || '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          throw new ApiError(
            cleanSummary
              ? `${cleanSummary}. Ensure the latest EduSphere backend API server is built, restarted, or deployed.`
              : `The backend API server returned an unexpected HTML error response (HTTP ${res.status}). Ensure the latest backend is deployed.`,
            res.status,
            res.status === 404 ? 'ENDPOINT_NOT_FOUND' : 'API_HTML_ERROR',
            res.status >= 500
          );
        }
        data = { message: text || `HTTP ${res.status}: ${res.statusText}` };
      }
    } catch (parseErr) {
      if (parseErr instanceof ApiError) throw parseErr;
      throw new ApiError('The server returned an invalid JSON response.', res.status, 'INVALID_JSON', res.status >= 500 || res.status === 408);
    }

    if (res.status === 401) {
      const isStaleSessionResponse = sessionEpochAtStart !== authSessionEpoch;
      const isStartupProbe = cleanEndpoint === '/auth/me';
      const isPublicAuthAttempt = cleanEndpoint.startsWith('/auth/login') || cleanEndpoint.startsWith('/auth/register');
      if (!isStaleSessionResponse) {
        clearCsrfTokenCache();
        if (!isStartupProbe && !isPublicAuthAttempt) {
          clearSessionToken();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('edusphere:unauthorized'));
          }
        }
      }
      throw new ApiError(data?.message || 'Your session has expired. Please sign in again.', 401, 'UNAUTHORIZED', false);
    }

    if (res.status === 403) {
      if (
        needsCsrf &&
        !hasRetriedCsrf &&
        typeof data?.message === 'string' &&
        data.message.toLowerCase().includes('csrf')
      ) {
        clearCsrfTokenCache();
        return request<T>(endpoint, options, true);
      }
      throw new ApiError(data?.message || 'You are not authorized to access this resource.', 403, 'FORBIDDEN', false);
    }

    if (!res.ok) {
      const message = data?.message || data?.error || `API request failed with status ${res.status}`;
      const code = data?.code || (data?.error === 'VALIDATION_ERROR' ? 'VALIDATION_ERROR' : 'HTTP_ERROR');
      throw new ApiError(
        message,
        res.status,
        code,
        res.status >= 500 || res.status === 429 || res.status === 408,
        data?.details
      );
    }

    return data as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError('The request timed out. Please try again.', 408, 'TIMEOUT', false);
    }

    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof Error) {
      throw new ApiError(error.message || 'A network error occurred while contacting the server.', 0, 'NETWORK_ERROR', true);
    }

    throw new ApiError('A network error occurred while contacting the server.', 0, 'NETWORK_ERROR', true);
  } finally {
    clearTimeout(timeoutId);
  }
}

export const api = {
  // Auth
  async login(email: string, password: string): Promise<{ user: IUser; token?: string; csrfToken?: string | null }> {
    const res = await request<{ user: IUser; token?: string; csrfToken?: string | null }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (typeof res.token === 'string' && res.token.trim()) {
      setSessionToken(res.token);
    }
    if (typeof res.csrfToken === 'string' || res.csrfToken === null) {
      setCachedCsrfToken(res.csrfToken);
    } else {
      clearCsrfTokenCache();
    }
    return res;
  },
  async register(fullName: string, email: string, password: string): Promise<{ user: IUser; token?: string; csrfToken?: string | null }> {
    const res = await request<{ user: IUser; token?: string; csrfToken?: string | null }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, email, password }),
    });
    if (typeof res.token === 'string' && res.token.trim()) {
      setSessionToken(res.token);
    }
    if (typeof res.csrfToken === 'string' || res.csrfToken === null) {
      setCachedCsrfToken(res.csrfToken);
    } else {
      clearCsrfTokenCache();
    }
    return res;
  },
  async getSession(): Promise<{ authenticated: boolean; user: IUser | null }> {
    return request('/auth/session');
  },
  async getMe(): Promise<{ user: IUser }> {
    return request('/auth/me');
  },
  async switchRole(newRole: UserRole): Promise<{ user: IUser; token?: string; csrfToken?: string | null }> {
    const res = await request<{ user: IUser; token?: string; csrfToken?: string | null }>('/auth/switch-role', {
      method: 'POST',
      body: JSON.stringify({ newRole }),
    });
    if (typeof res.token === 'string' && res.token.trim()) {
      setSessionToken(res.token);
    }
    if (typeof res.csrfToken === 'string' || res.csrfToken === null) {
      setCachedCsrfToken(res.csrfToken);
    } else {
      clearCsrfTokenCache();
    }
    return res;
  },
  async updateProfile(updates: { fullName?: string; bio?: string; avatarUrl?: string }): Promise<{ user: IUser; message: string }> {
    return request<{ user: IUser; message: string }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  },
  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ message: string; token?: string; csrfToken?: string | null }> {
    const res = await request<{ message: string; token?: string; csrfToken?: string | null }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (typeof res.token === 'string' && res.token.trim()) {
      setSessionToken(res.token);
    }
    if (typeof res.csrfToken === 'string' || res.csrfToken === null) {
      setCachedCsrfToken(res.csrfToken);
    } else {
      clearCsrfTokenCache();
    }
    return res;
  },
  async logout(): Promise<void> {
    try {
      await request('/auth/logout', { method: 'POST' });
    } finally {
      clearSessionToken();
      clearCsrfTokenCache();
    }
  },

  // Courses & Marketplace Discovery
  async getCategories(): Promise<{ categories: Array<ICategory & { courseCount?: number }>; total: number }> {
    return request('/categories');
  },
  async getCourses(params?: {
    category?: string;
    search?: string;
    level?: string;
    instructorId?: string;
    minPrice?: number;
    maxPrice?: number;
    minRating?: number;
    sort?: CatalogSortOption;
    page?: number;
    limit?: number;
  }): Promise<{
    courses: ICourse[];
    total?: number;
    facets?: ICatalogFacets;
    pagination?: ICatalogPagination;
  }> {
    const query = new URLSearchParams();
    if (params?.category) query.append('category', params.category);
    if (params?.search) query.append('search', params.search);
    if (params?.level) query.append('level', params.level);
    if (params?.instructorId) query.append('instructorId', params.instructorId);
    if (typeof params?.minPrice === 'number') query.append('minPrice', String(params.minPrice));
    if (typeof params?.maxPrice === 'number') query.append('maxPrice', String(params.maxPrice));
    if (typeof params?.minRating === 'number') query.append('minRating', String(params.minRating));
    if (params?.sort) query.append('sort', params.sort);
    if (typeof params?.page === 'number') query.append('page', String(params.page));
    if (typeof params?.limit === 'number') query.append('limit', String(params.limit));
    const qs = query.toString();
    return request(`/courses${qs ? `?${qs}` : ''}`);
  },
  async searchCourses(params?: {
    q?: string;
    category?: string;
    level?: string;
    instructorId?: string;
    minPrice?: number;
    maxPrice?: number;
    minRating?: number;
    sort?: 'relevance' | CatalogSortOption;
    page?: number;
    limit?: number;
  }): Promise<{
    hits: ICourse[];
    totalHits: number;
    page: number;
    totalPages: number;
    facets: ICatalogFacets;
  }> {
    const query = new URLSearchParams();
    if (params?.q) query.append('q', params.q);
    if (params?.category) query.append('category', params.category);
    if (params?.level) query.append('level', params.level);
    if (params?.instructorId) query.append('instructorId', params.instructorId);
    if (typeof params?.minPrice === 'number') query.append('minPrice', String(params.minPrice));
    if (typeof params?.maxPrice === 'number') query.append('maxPrice', String(params.maxPrice));
    if (typeof params?.minRating === 'number') query.append('minRating', String(params.minRating));
    if (params?.sort) query.append('sort', params.sort);
    if (typeof params?.page === 'number') query.append('page', String(params.page));
    if (typeof params?.limit === 'number') query.append('limit', String(params.limit));
    const qs = query.toString();
    return request(`/search/courses${qs ? `?${qs}` : ''}`);
  },
  async getCourse(id: string): Promise<{ course: ICourse; assessmentPreview?: any }> {
    return request(`/courses/${id}`);
  },
  async getMyCourses(): Promise<{ enrollments: IEnrollment[] }> {
    return request('/courses/my-courses');
  },
  async getMyAuthoredCourses(): Promise<{ courses: ICourse[] }> {
    return request('/courses/my-authored');
  },
  async createCourse(courseData: Partial<ICourse>): Promise<{ course: ICourse }> {
    return request('/courses', {
      method: 'POST',
      body: JSON.stringify(courseData),
    });
  },
  async updateCourse(id: string, data: Partial<ICourse>): Promise<{ course: ICourse; message: string }> {
    return request(`/courses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteCourse(id: string): Promise<{ message: string; courseId: string }> {
    return request(`/courses/${id}`, {
      method: 'DELETE',
    });
  },
  async submitCourseForReview(id: string): Promise<{ message: string; course: ICourse }> {
    return request(`/courses/${encodeURIComponent(id)}/submit-review`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  async publishCourse(id: string): Promise<{ message: string; course: ICourse }> {
    return request(`/courses/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  async enroll(courseId: string): Promise<{ enrollment: IEnrollment }> {
    return request(`/courses/${courseId}/enroll`, {
      method: 'POST',
    });
  },
  async updateProgress(courseId: string, lessonId: string): Promise<{ enrollment: IEnrollment }> {
    return request(`/courses/${courseId}/progress`, {
      method: 'PATCH',
      body: JSON.stringify({ lessonId }),
    });
  },

  // Assessments & Anti-Cheating
  async getAssessment(id: string): Promise<{ assessment: IAssessment }> {
    return request(`/assessments/${id}`);
  },
  async getAssessmentByCourse(courseId: string): Promise<{ assessment: IAssessment | null }> {
    return request(`/assessments/course/${courseId}`);
  },
  async getAssessmentsByCourse(courseId: string): Promise<{ assessments: IAssessment[] }> {
    return request(`/assessments/course/${courseId}/list`);
  },
  async createAssessment(data: {
    courseId: string;
    moduleId?: string;
    chapterTitle?: string;
    status?: string;
    quizMode?: 'PRACTICE' | 'GRADED' | 'MANDATORY';
    maxAttempts?: number;
    releaseResultsImmediately?: boolean;
    title: string;
    type?: string;
    instructions?: string;
    durationMinutes?: number;
    passingScorePct?: number;
    issueCertificate?: boolean;
    certificateTitle?: string;
    questions: any[];
  }): Promise<{ assessment: IAssessment; message: string }> {
    return request('/assessments', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateAssessment(
    id: string,
    data: Partial<{
      moduleId: string;
      chapterTitle: string;
      status: string;
      quizMode: 'PRACTICE' | 'GRADED' | 'MANDATORY';
      maxAttempts: number;
      releaseResultsImmediately: boolean;
      title: string;
      type: string;
      instructions: string;
      durationMinutes: number;
      passingScorePct: number;
      issueCertificate: boolean;
      certificateTitle: string;
      questions: any[];
    }>
  ): Promise<{ assessment: IAssessment; message: string }> {
    return request(`/assessments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },
  async submitAssessmentForReview(id: string): Promise<{ assessment: IAssessment; message: string }> {
    return request(`/assessments/${encodeURIComponent(id)}/submit-review`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  async reviewAssessment(
    id: string,
    payload: { decision: 'APPROVE' | 'REJECT'; reason?: string }
  ): Promise<{ assessment: IAssessment; message: string }> {
    return request(`/assessments/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async publishApprovedAssessment(id: string): Promise<{ assessment: IAssessment; message: string }> {
    return request(`/assessments/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  async archiveAssessment(id: string): Promise<{ assessment: IAssessment; message: string }> {
    return request(`/assessments/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  async getAssessmentReviewQueue(): Promise<{ assessments: IAssessment[] }> {
    return request('/assessments/review-queue');
  },
  async getCourseProtectedLearn(courseId: string): Promise<{ course: ICourse; enrollment: IEnrollment | null; studioPreview?: boolean }> {
    return request(`/courses/${encodeURIComponent(courseId)}/learn`);
  },
  async getChaptersQuizProgress(courseId: string): Promise<{ chapters: any[] }> {
    return request(`/assessments/course/${encodeURIComponent(courseId)}/chapters-progress`);
  },
  async saveAssessmentAttemptProgress(
    assessmentId: string,
    payload: {
      currentQuestionIndex?: number;
      flaggedQuestionIds?: string[];
      answers: Array<{ questionId: string; selectedOption?: number; textAnswer?: string }>;
    }
  ): Promise<{ savedAt: string; answeredCount: number }> {
    return request(`/assessments/${encodeURIComponent(assessmentId)}/attempt/save`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  async deleteAssessment(id: string): Promise<{ message: string; assessmentId: string }> {
    return request(`/assessments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  getExamTemplateXlsxUrl(): string {
    return `${API_BASE}/assessments/import/template.xlsx`;
  },
  async downloadSampleExamTemplateXlsx(): Promise<Blob> {
    const bearerToken = getSessionToken();
    const res = await fetch(`${API_BASE}/assessments/import/template.xlsx`, {
      method: 'GET',
      headers: {
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
      },
      credentials: 'include',
    });
    if (!res.ok) {
      throw new ApiError('Unable to download sample Excel template.', res.status, 'TEMPLATE_ERROR');
    }
    return res.blob();
  },
  async parseExamImportFile(
    file: File,
    courseId?: string,
    hasRetriedCsrf = false
  ): Promise<{
    format: 'xlsx' | 'csv';
    fileName: string;
    fileSize: number;
    totalRowsScanned: number;
    questions: any[];
    issues: Array<{ rowNumber: number; severity: 'error' | 'warning'; code: string; message: string }>;
    duplicateCount: number;
  }> {
    const formData = new FormData();
    formData.append('file', file);
    if (courseId) {
      formData.append('courseId', courseId);
    }

    const bearerToken = getSessionToken();
    const csrfToken = !bearerToken ? await getCsrfToken() : null;
    const res = await fetch(`${API_BASE}/assessments/import/parse`, {
      method: 'POST',
      headers: {
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      },
      body: formData,
      credentials: 'include',
    });

    const { data, htmlErrorSummary } = await parseExamImportFileWithFallback(res);
    if (
      res.status === 403 &&
      !bearerToken &&
      !hasRetriedCsrf &&
      typeof data?.message === 'string' &&
      data.message.toLowerCase().includes('csrf')
    ) {
      clearCsrfTokenCache();
      return this.parseExamImportFile(file, courseId, true);
    }
    if (!res.ok) {
      throw new ApiError(
        htmlErrorSummary || data?.message || 'Failed to parse uploaded examination file.',
        res.status,
        htmlErrorSummary ? (res.status === 404 ? 'ENDPOINT_NOT_FOUND' : 'API_HTML_ERROR') : (data?.error || 'PARSE_ERROR'),
        res.status >= 500
      );
    }
    return data;
  },
  async submitAssessment(
    id: string,
    payload: {
      answers: Array<{ questionId: string; selectedOption?: number; textAnswer?: string }>;
      proctoringFlags: any[];
      startedAt: string;
      attemptId?: string;
    }
  ): Promise<{
    submission: any;
    totalScoreEarned?: number;
    totalScoreMax?: number;
    percentageScore?: number;
    passed?: boolean;
    pendingManualGrading?: boolean;
    resultsReleased?: boolean;
    certificate?: ICertificate;
    questionFeedback?: Array<{
      questionId: string;
      prompt: string;
      scoreAwarded: number;
      maxMarks: number;
      correctAnswer?: string;
      explanation?: string;
    }>;
  }> {
    return request(`/assessments/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async recordTelemetry(assessmentId: string, eventType: string, details?: string): Promise<any> {
    return request(`/assessments/${assessmentId}/telemetry`, {
      method: 'POST',
      body: JSON.stringify({ eventType, details }),
    });
  },
  async getAssessmentSubmissions(assessmentId: string): Promise<{ submissions: IAssessmentSubmission[]; count: number }> {
    return request(`/assessments/${assessmentId}/submissions`);
  },
  async getMyAssessmentSubmission(assessmentId: string): Promise<{ submission: IAssessmentSubmission }> {
    return request(`/assessments/${assessmentId}/my-submission`);
  },
  async gradeAssessmentSubmission(submissionId: string, payload: {
    questionGrades: Array<{
      questionId: string;
      scoreAwarded: number;
      feedback?: string;
    }>;
    overallFeedback?: string;
  }): Promise<{ submission: IAssessmentSubmission; percentageScore: number; passed: boolean; certificate?: ICertificate; message: string }> {
    return request(`/assessments/submissions/${submissionId}/grade`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // Unified Marketplace Administration (Phase 9)
  async getAdminMetrics(): Promise<{
    metrics: IAdminMarketplaceMetrics;
    recentActivities: IAuditLog[];
  }> {
    return request('/admin/metrics');
  },

  async getAdminCourses(params?: {
    approvalStatus?: string;
    category?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ courses: ICourse[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> {
    const query = new URLSearchParams();
    if (params?.approvalStatus && params.approvalStatus !== 'ALL') query.set('approvalStatus', params.approvalStatus);
    if (params?.category) query.set('category', params.category);
    if (params?.search) query.set('search', params.search);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request(`/admin/courses${qs ? `?${qs}` : ''}`);
  },

  async moderateAdminCourse(
    courseId: string,
    status: 'APPROVED' | 'REJECTED' | 'PUBLISHED' | 'UNPUBLISHED' | 'SUSPENDED' | 'ARCHIVED',
    remarks?: string
  ): Promise<{ message: string; course: ICourse }> {
    return request(`/admin/courses/${encodeURIComponent(courseId)}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(remarks ? { remarks } : {}) }),
    });
  },

  async getAdminUsers(params?: {
    role?: string;
    accountStatus?: string;
    migratedOnly?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ users: IUser[]; pagination?: { total: number; page: number; limit: number; totalPages: number } }> {
    const query = new URLSearchParams();
    if (params?.role) query.set('role', params.role);
    if (params?.accountStatus) query.set('accountStatus', params.accountStatus);
    if (params?.migratedOnly) query.set('migratedOnly', 'true');
    if (params?.search) query.set('search', params.search);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request(`/admin/users${qs ? `?${qs}` : ''}`);
  },

  async createAdminUser(payload: {
    name: string;
    email: string;
    password?: string;
    role: 'LEARNER' | 'INSTRUCTOR' | 'STUDENT';
  }): Promise<{ user: IUser }> {
    return request('/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        fullName: payload.name,
        email: payload.email,
        ...(payload.password ? { password: payload.password } : {}),
        role: payload.role === 'INSTRUCTOR' ? 'INSTRUCTOR' : 'LEARNER',
      }),
    });
  },

  async updateAdminUserStatus(
    userId: string,
    accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DISABLED',
    remarks?: string
  ): Promise<{ message: string; user: IUser }> {
    return request(`/admin/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ accountStatus, ...(remarks ? { remarks } : {}) }),
    });
  },

  async getAdminEnrollments(params?: {
    courseId?: string;
    status?: string;
  }): Promise<{ enrollments: Array<IEnrollment & { student?: { id: string; name: string; email: string } | null; course?: { id: string; title: string } | null }> }> {
    const query = new URLSearchParams();
    if (params?.courseId) query.set('courseId', params.courseId);
    if (params?.status) query.set('status', params.status);
    const qs = query.toString();
    return request(`/admin/enrollments${qs ? `?${qs}` : ''}`);
  },

  async createManualEnrollment(payload: {
    studentId?: string;
    studentEmail?: string;
    courseId: string;
    status?: IEnrollment['status'];
  }): Promise<{ enrollment: IEnrollment }> {
    return request('/admin/enrollments', {
      method: 'POST',
      body: JSON.stringify({
        courseId: payload.courseId,
        ...(payload.studentId ? { learnerId: payload.studentId } : {}),
        ...(payload.studentEmail ? { learnerEmail: payload.studentEmail } : {}),
        ...(payload.status && payload.status !== 'REJECTED' ? { status: payload.status } : {}),
      }),
    });
  },

  async updateEnrollmentStatus(
    enrollmentId: string,
    status: IEnrollment['status']
  ): Promise<{ enrollment: IEnrollment }> {
    return request(`/admin/enrollments/${enrollmentId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async getAdminSupportTickets(params?: { status?: string; category?: string }): Promise<{ tickets: ISupportTicket[] }> {
    const query = new URLSearchParams();
    if (params?.status && params.status !== 'ALL') query.set('status', params.status);
    if (params?.category && params.category !== 'ALL') query.set('category', params.category);
    const qs = query.toString();
    return request(`/admin/support-tickets${qs ? `?${qs}` : ''}`);
  },

  async updateAdminSupportTicket(
    ticketId: string,
    status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED',
    remarks?: string
  ): Promise<{ message: string; ticket: ISupportTicket }> {
    return request(`/admin/support-tickets/${encodeURIComponent(ticketId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(remarks ? { remarks } : {}) }),
    });
  },

  async getAdminAuditLogs(): Promise<{ auditLogs: IAuditLog[] }> {
    return request('/admin/audit-logs');
  },

  // Live Classrooms
  async getLiveSessions(params?: { courseId?: string; status?: string }): Promise<{ sessions: ILiveSession[] }> {
    const query = new URLSearchParams();
    if (params?.courseId) query.append('courseId', params.courseId);
    if (params?.status) query.append('status', params.status);
    const qs = query.toString();
    return request(`/live-sessions${qs ? `?${qs}` : ''}`);
  },
  async createLiveSession(data: {
    courseId: string;
    title: string;
    scheduledStartTime: string;
    durationMinutes: number;
    status?: 'SCHEDULED' | 'LIVE';
  }): Promise<{ message: string; session: ILiveSession }> {
    return request('/live-sessions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateLiveSession(
    id: string,
    data: {
      title?: string;
      scheduledStartTime?: string;
      durationMinutes?: number;
      status?: 'SCHEDULED' | 'LIVE' | 'CONCLUDED';
    }
  ): Promise<{ message: string; session: ILiveSession }> {
    return request(`/live-sessions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },
  async joinLiveSession(id: string): Promise<{ session: ILiveSession; token: string; participant: any }> {
    return request(`/live-sessions/${id}/join`, {
      method: 'POST',
    });
  },
  async toggleRecording(id: string, action: 'START' | 'STOP'): Promise<{ message: string; recordingActive: boolean; recordingUrl?: string }> {
    return request(`/live-sessions/${id}/recording`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  // Certificates (listing, public read-only verification page, admin revocation & PDF download)
  async getCertificates(): Promise<{ certificates: ICertificate[] }> {
    return request('/certificates');
  },
  async getAdminCertificates(params?: { status?: string; search?: string; limit?: number }): Promise<{
    certificates: ICertificate[];
    total: number;
  }> {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/admin/certificates${suffix}`);
  },
  async revokeCertificate(idOrCode: string, reason: string): Promise<{
    message: string;
    alreadyRevoked?: boolean;
    certificate: ICertificate;
  }> {
    return request(`/certificates/${encodeURIComponent(idOrCode)}/revoke`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    });
  },
  async verifyCertificate(code: string): Promise<{
    valid: boolean;
    status: 'VALID' | 'REVOKED';
    certificate: ICertificate;
    branding?: ICertificate['brandingSnapshot'] | null;
    message: string;
  }> {
    return request(`/certificates/verify/${encodeURIComponent(code)}`);
  },

  // Payments (Stripe Checkout)
  async createCheckoutSession(courseId: string, successUrl?: string, cancelUrl?: string): Promise<{
    message: string;
    session: {
      sessionId: string;
      paymentUrl: string;
      amount: number;
      currency: string;
      status: string;
    };
  }> {
    return request('/payments/create-checkout-session', {
      method: 'POST',
      body: JSON.stringify({ courseId, successUrl, cancelUrl }),
    });
  },

  // Storage & Persistent Cloudflare R2 Uploads
  async getPresignedUpload(params: {
    fileName: string;
    fileType: string;
    fileSize: number;
    category: 'COURSE_MATERIAL' | 'IMAGE' | 'VIDEO_SOURCE' | 'VERIFICATION_DOC';
    isPublic?: boolean;
  }): Promise<{
    message: string;
    assetId: string;
    uploadUrl: string;
    downloadUrl: string;
    key: string;
    headers?: Record<string, string>;
  }> {
    return request('/storage/presigned-upload', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },
  async confirmUpload(assetId: string): Promise<{ message: string; asset: any }> {
    return request('/storage/confirm-upload', {
      method: 'POST',
      body: JSON.stringify({ assetId }),
    });
  },
  async uploadFile(
    file: File,
    category: 'COURSE_MATERIAL' | 'IMAGE' | 'VIDEO_SOURCE' | 'VERIFICATION_DOC' = 'COURSE_MATERIAL',
    isPublic: boolean = false,
    hasRetriedCsrf: boolean = false
  ): Promise<{ assetId: string; fileUrl: string }> {
    const inferredMimeType = inferUploadMimeType(file);
    const MAX_DIRECT_MULTIPART_BYTES = 50 * 1024 * 1024;

    if (file.size <= MAX_DIRECT_MULTIPART_BYTES) {
      const sessionEpochAtStart = authSessionEpoch;
      const bearerToken = getSessionToken();
      const csrfToken = !bearerToken ? await getCsrfToken() : null;
      const formData = new FormData();
      formData.append('category', category);
      formData.append('isPublic', String(Boolean(isPublic)));
      formData.append('file', file, file.name);

      const uploadHeaders: Record<string, string> = {
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      };

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);

      let directRes: Response;
      try {
        directRes = await fetch(`${API_BASE}/storage/upload?category=${encodeURIComponent(category)}`, {
          method: 'POST',
          headers: uploadHeaders,
          body: formData,
          credentials: 'include',
          signal: controller.signal,
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          throw new ApiError('File upload timed out. Please try again with a stable connection.', 408, 'TIMEOUT', true);
        }
        throw new ApiError(
          error instanceof Error ? error.message : 'Network error during file upload.',
          0,
          'UPLOAD_NETWORK_ERROR',
          true
        );
      } finally {
        clearTimeout(timeoutId);
      }

      if (directRes.status !== 404) {
        let data: any = {};
        const contentType = (directRes.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('application/json')) {
          data = await directRes.json().catch(() => ({}));
        } else {
          const text = await directRes.text().catch(() => '');
          if (directRes.ok && isHtmlResponseText(text)) {
            throw new ApiError(
              'Unable to reach the upload API cleanly (received web app HTML instead of JSON). Verify VITE_API_URL points to your EduSphere API server.',
              502,
              'API_MISCONFIGURED',
              false
            );
          }
          data = { message: text || `Upload failed with HTTP status ${directRes.status}` };
        }

        if (directRes.status === 401) {
          if (sessionEpochAtStart === authSessionEpoch && bearerToken) {
            clearSessionToken();
            clearCsrfTokenCache();
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('edusphere:unauthorized'));
            }
          }
          throw new ApiError(
            data?.message || 'Please sign in again to upload files.',
            401,
            'UNAUTHORIZED',
            false
          );
        }

        if (
          directRes.status === 403 &&
          !bearerToken &&
          !hasRetriedCsrf &&
          typeof data?.message === 'string' &&
          data.message.toLowerCase().includes('csrf')
        ) {
          clearCsrfTokenCache();
          return this.uploadFile(file, category, isPublic, true);
        }

        if (!directRes.ok) {
          throw new ApiError(
            data?.message || `Upload failed with HTTP status ${directRes.status}`,
            directRes.status,
            'UPLOAD_FAILED',
            directRes.status >= 500
          );
        }

        const resolvedUrl = resolveApiFileUrl(data.fileUrl || data.asset?.fileUrl || `/api/storage/files/${data.assetId}`);
        return {
          assetId: data.assetId,
          fileUrl: resolvedUrl,
        };
      }
    }

    try {
      const presigned = await this.getPresignedUpload({
        fileName: file.name,
        fileType: inferredMimeType,
        fileSize: file.size,
        category,
        isPublic,
      });

      const putRes = await fetch(presigned.uploadUrl, {
        method: 'PUT',
        headers: presigned.headers || { 'Content-Type': inferredMimeType },
        body: file,
      });

      if (!putRes.ok) {
        throw new Error(`Direct storage upload failed with HTTP status ${putRes.status}`);
      }

      const confirmed = await this.confirmUpload(presigned.assetId);
      const rawUrl = confirmed.asset?.fileUrl || presigned.downloadUrl || presigned.uploadUrl.split('?')[0];
      return {
        assetId: presigned.assetId,
        fileUrl: resolveApiFileUrl(rawUrl),
      };
    } catch (presignErr: any) {
      if (file.size <= MAX_DIRECT_MULTIPART_BYTES) {
        throw new ApiError(
          presignErr?.message
            ? `${presignErr.message} (Ensure the latest EduSphere backend API server with /api/storage/upload is deployed.)`
            : 'Upload endpoint /api/storage/upload is unavailable on the active backend server.',
          presignErr?.status || 502,
          'UPLOAD_ENDPOINT_UNAVAILABLE',
          false
        );
      }
      throw presignErr;
    }
  },

  // Password Recovery & Security Tokens
  async forgotPassword(email: string): Promise<{ message: string }> {
    return request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },
  async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
    return request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    });
  },
  async verifyEmail(token: string): Promise<{ message: string }> {
    return request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  // Course Reviews & Ratings (WEB-10)
  async getCourseReviews(courseId: string): Promise<{ reviews: any[] }> {
    return request(`/courses/${courseId}/reviews`);
  },
  async submitCourseReview(courseId: string, rating: number, comment: string): Promise<{ message: string; review: any }> {
    return request(`/courses/${courseId}/reviews`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment }),
    });
  },

  // Course Announcements (LRN-07)
  async getCourseAnnouncements(courseId: string): Promise<{ announcements: any[] }> {
    return request(`/courses/${courseId}/announcements`);
  },
  async postCourseAnnouncement(courseId: string, title: string, content: string): Promise<{ message: string; announcement: any }> {
    return request(`/courses/${courseId}/announcements`, {
      method: 'POST',
      body: JSON.stringify({ title, content }),
    });
  },

  // Support & Help Desk (WEB-02, ADM-04)
  async submitSupportTicket(data: {
    fullName: string;
    email: string;
    category?: string;
    subject: string;
    message: string;
  }): Promise<{ message: string; ticket: any }> {
    return request('/support/ticket', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // ============================================================================
  // PDF CERTIFICATE DOWNLOAD & TIMED EXAM SESSIONS
  // ============================================================================
  getCertificatePdfUrl(code: string): string {
    return `${API_BASE}/certificates/${encodeURIComponent(code)}/pdf`;
  },
  async downloadCertificatePdf(code: string): Promise<Blob> {
    const bearerToken = getSessionToken();
    const res = await fetch(`${API_BASE}/certificates/${encodeURIComponent(code)}/pdf`, {
      method: 'GET',
      headers: {
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
      },
      credentials: 'include',
    });
    if (!res.ok) {
      throw new ApiError('Unable to generate PDF certificate at this time.', res.status, 'PDF_ERROR');
    }
    return res.blob();
  },
  async startAssessmentAttempt(assessmentId: string): Promise<{ attempt: any; resumed: boolean }> {
    return request(`/assessments/${encodeURIComponent(assessmentId)}/start`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  // ============================================================================
  // REAL-TIME NOTIFICATIONS
  // ============================================================================
  async getNotifications(): Promise<{ notifications: INotification[]; unreadCount: number }> {
    return request('/notifications');
  },
  async markNotificationRead(id: string): Promise<{ notification: INotification }> {
    return request(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
  },
  async markAllNotificationsRead(): Promise<{ message: string }> {
    return request('/notifications/read-all', {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
  },

  // ============================================================================
  // GEMINI AI TUTOR & QUIZ GENERATOR
  // ============================================================================
  async getAiStatus(): Promise<{ configured: boolean; model: string }> {
    return request('/ai/status');
  },
  async askAiTutor(payload: {
    courseId: string;
    lessonId?: string;
    lessonTitle?: string;
    lessonContext?: string;
    question: string;
    language?: string;
    history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  }): Promise<{ reply: string; model: string }> {
    return request('/ai/tutor', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async generateAiQuiz(payload: {
    topic: string;
    sourceMaterial?: string;
    level?: string;
    count?: number;
    includeTypes?: Array<'MCQ' | 'TRUE_FALSE' | 'ESSAY'>;
    language?: string;
  }): Promise<{ questions: any[]; model: string }> {
    return request('/ai/generate-quiz', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // ============================================================================
  // GOOGLE CLASSROOM OAUTH2 SYNC
  // ============================================================================
  async getGoogleClassroomStatus(): Promise<{
    configured: boolean;
    connected: boolean;
    email?: string;
    connectedAt?: string;
  }> {
    return request('/integrations/google/status');
  },
  async getGoogleClassroomAuthUrl(): Promise<{ authUrl: string }> {
    return request('/integrations/google/auth-url');
  },
  async getGoogleClassroomCourses(): Promise<{ courses: any[] }> {
    return request('/integrations/google/courses');
  },
  async importGoogleClassroomCourse(payload: {
    classroomId: string;
    category?: string;
    level?: string;
    passingScorePct?: number;
  }): Promise<{ message: string; course: ICourse; importedCourseworkCount: number }> {
    return request('/integrations/google/import-course', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async disconnectGoogleClassroom(): Promise<{ connected: boolean }> {
    return request('/integrations/google/disconnect', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  // ============================================================================
  // PHASE 2: INSTRUCTOR APPLICATIONS & ADMIN APPROVAL
  // ============================================================================
  async applyAsInstructor(payload: {
    fullName?: string;
    phoneNumber?: string;
    degreeLevel?: import('../types').InstructorDegreeLevel;
    fieldOfStudy?: string;
    institutionOrCompany?: string;
    yearsOfExperience?: number;
    teachingLanguages?: string[];
    headline: string;
    bio: string;
    expertiseCategories: string[];
    portfolioUrl?: string;
    linkedinOrAcademicUrl?: string;
    sampleLessonUrl?: string;
    motivation?: string;
    agreesToGuidelines?: boolean;
    verificationAssetIds?: string[];
  }): Promise<{ message: string; application: IInstructorApplication }> {
    return request('/instructors/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async getMyInstructorApplication(): Promise<{
    application: IInstructorApplication | null;
    isInstructor: boolean;
  }> {
    return request('/instructors/me/application');
  },
  async getInstructorAnalytics(courseId?: string): Promise<import('../types').IInstructorAnalyticsResponse> {
    const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : '';
    return request(`/instructors/me/analytics${qs}`);
  },
  async getAdminInstructorApplications(status?: string): Promise<{
    applications: IInstructorApplication[];
  }> {
    const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    return request(`/admin/instructor-applications${qs}`);
  },
  async reviewInstructorApplication(
    id: string,
    decision: 'APPROVE' | 'REJECT',
    remarks?: string
  ): Promise<{ message: string; application: IInstructorApplication }> {
    return request(`/admin/instructor-applications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision, ...(remarks ? { remarks } : {}) }),
    });
  },

  // ============================================================================
  // PHASE 7: COMMERCE, ORDERS, REFUNDS, EARNINGS & PAYOUT TREASURY
  // ============================================================================
  async getPaymentCapabilities(): Promise<import('../types').IPaymentRailCapabilities> {
    return request('/payments/capabilities');
  },
  async getMyOrders(): Promise<{ orders: import('../types').IOrder[]; totalOrders: number }> {
    return request('/orders/my-orders');
  },
  async getOrderDetail(id: string): Promise<{
    order: import('../types').IOrder;
    items: import('../types').IOrderItem[];
    transactions: any[];
    refunds: import('../types').IRefund[];
  }> {
    return request(`/orders/${encodeURIComponent(id)}`);
  },
  async requestRefund(payload: {
    orderItemId: string;
    orderId?: string;
    reason: string;
  }): Promise<{ message: string; refund: import('../types').IRefund }> {
    return request('/refunds', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async getMyRefundRequests(): Promise<{ refunds: import('../types').IRefund[] }> {
    return request('/refunds/my-requests');
  },
  async getInstructorEarnings(): Promise<import('../types').IInstructorEarningsResponse> {
    return request('/instructors/me/earnings');
  },
  async getInstructorPayoutProfile(): Promise<{
    profile: import('../types').IInstructorPayoutProfile | null;
    capabilities: import('../types').IPaymentRailCapabilities;
  }> {
    return request('/instructors/me/payout-profile');
  },
  async updateInstructorPayoutProfile(payload: {
    countryCode: string;
    payoutMethod: 'BANK_TRANSFER_MANUAL' | 'STRIPE_CONNECT';
    accountHolderName: string;
    bankName: string;
    accountNumberOrIban: string;
    routingOrSwift?: string;
  }): Promise<{ message: string; profile: import('../types').IInstructorPayoutProfile }> {
    return request('/instructors/me/payout-profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  async getInstructorPayouts(): Promise<{ payouts: import('../types').IPayout[] }> {
    return request('/instructors/me/payouts');
  },
  async requestInstructorPayout(payload: {
    currency: string;
    amountMinor: number;
    method: 'BANK_TRANSFER_MANUAL' | 'STRIPE_CONNECT';
  }): Promise<{ message: string; payout: import('../types').IPayout }> {
    return request('/instructors/me/payouts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async getAdminOrders(params?: { status?: string; page?: number; limit?: number }): Promise<{
    orders: import('../types').IOrder[];
    total: number;
  }> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/admin/orders${suffix}`);
  },
  async getAdminRefunds(status?: string): Promise<{ refunds: import('../types').IRefund[]; total: number }> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return request(`/admin/refunds${qs}`);
  },
  async approveAdminRefund(id: string, remarks?: string): Promise<{ message: string; refund: import('../types').IRefund }> {
    return request(`/admin/refunds/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify(remarks ? { remarks } : {}),
    });
  },
  async rejectAdminRefund(id: string, remarks: string): Promise<{ message: string; refund: import('../types').IRefund }> {
    return request(`/admin/refunds/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ remarks }),
    });
  },
  async getAdminPayouts(status?: string): Promise<{
    payouts: import('../types').IPayout[];
    profiles: import('../types').IInstructorPayoutProfile[];
    capabilities: import('../types').IPaymentRailCapabilities;
    total: number;
  }> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return request(`/admin/payouts${qs}`);
  },
  async approveAdminPayout(id: string, remarks?: string): Promise<{ message: string; payout: import('../types').IPayout }> {
    return request(`/admin/payouts/${encodeURIComponent(id)}/approve`, {
      method: 'PATCH',
      body: JSON.stringify(remarks ? { remarks } : {}),
    });
  },
  async rejectAdminPayout(id: string, remarks: string): Promise<{ message: string; payout: import('../types').IPayout }> {
    return request(`/admin/payouts/${encodeURIComponent(id)}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ remarks }),
    });
  },
  async settleAdminPayout(
    id: string,
    payload: { settlementReference: string; providerTransferId?: string; remarks?: string }
  ): Promise<{ message: string; payout: import('../types').IPayout }> {
    return request(`/admin/payouts/${encodeURIComponent(id)}/settle`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async failAdminPayout(id: string, reason: string): Promise<{ message: string; payout: import('../types').IPayout }> {
    return request(`/admin/payouts/${encodeURIComponent(id)}/fail`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    });
  },
  async updateAdminInstructorKyc(
    instructorId: string,
    kycStatus: 'VERIFIED' | 'REJECTED',
    remarks?: string
  ): Promise<{ message: string; profile: import('../types').IInstructorPayoutProfile }> {
    return request(`/admin/instructors/${encodeURIComponent(instructorId)}/kyc`, {
      method: 'PATCH',
      body: JSON.stringify({ kycStatus, ...(remarks ? { remarks } : {}) }),
    });
  },
  async getAdminReconciliation(): Promise<import('../types').IReconciliationReport> {
    return request('/admin/reconciliation');
  },
  async getAdminJournal(currency?: string): Promise<{ journalTransactions: any[]; total: number }> {
    const qs = currency ? `?currency=${encodeURIComponent(currency)}` : '';
    return request(`/admin/journal${qs}`);
  },
};
