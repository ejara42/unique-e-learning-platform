import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, clearCsrfTokenCache, clearSessionToken } from './index';

describe('API CSRF & Session Auth handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearCsrfTokenCache();
    clearSessionToken();
    sessionStorage.clear();
  });

  it('caches CSRF token returned directly by login without a redundant /auth/csrf call', async () => {
    const fetchMock = vi.fn()
      // Initial /auth/csrf check for login returns null (no existing session cookie)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: null }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      // POST /auth/login returns user + fresh csrfToken
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: 'Login successful',
            csrfToken: 'csrf-token-from-login',
            user: {
              id: 'u-1',
              email: 'prof@edusphere.edu',
              fullName: 'Prof. Ada',
              activeRole: 'INSTRUCTOR',
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      )
      // Subsequent mutation uses cached csrfToken immediately
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ courses: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    await api.login('prof@edusphere.edu', 'StrongPass123!');
    await api.postCourseAnnouncement('course-1', 'Welcome', 'Hello class');

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const announcementCallHeaders = fetchMock.mock.calls[2][1]?.headers as Record<string, string>;
    expect(announcementCallHeaders['X-CSRF-Token']).toBe('csrf-token-from-login');
  });

  it('surfaces an explicit API misconfiguration message when /auth/csrf returns SPA HTML (200 text/html)', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response('<!DOCTYPE html><html><head><title>EduSphere</title></head><body><div id="root"></div></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    let thrown: ApiError | null = null;
    try {
      await api.login('user@edusphere.edu', 'StrongPass123!');
    } catch (err) {
      thrown = err as ApiError;
    }

    expect(thrown).toBeInstanceOf(ApiError);
    expect(thrown?.code).toBe('API_MISCONFIGURED');
    expect(thrown?.message).toMatch(/VITE_API_URL/i);
  });

  it('allows login to proceed when an older backend returns 404 on /auth/csrf', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        new Response('<html><body>Cannot GET /api/auth/csrf</body></html>', {
          status: 404,
          headers: { 'content-type': 'text/html' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: 'Login successful',
            user: {
              id: 'u-2',
              email: 'student@edusphere.edu',
              fullName: 'Student One',
              activeRole: 'STUDENT',
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      );

    vi.stubGlobal('fetch', fetchMock);

    const res = await api.login('student@edusphere.edu', 'StrongPass123!');
    expect(res.user.email).toBe('student@edusphere.edu');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('refreshes the CSRF token and retries once when a mutation fails with a CSRF 403 error', async () => {
    const fetchMock = vi.fn()
      // 1. Initial CSRF token
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: 'stale-csrf-token' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      // 2. Mutation rejected with 403 CSRF error
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'A valid CSRF token is required for cookie-authenticated changes.' }), {
          status: 403,
          headers: { 'content-type': 'application/json' },
        }),
      )
      // 3. Re-fetches CSRF token
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: 'fresh-csrf-token' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      // 4. Retried mutation succeeds
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Updated', course: { id: 'c-1' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    await api.updateCourse('c-1', { title: 'Updated Physics' });

    expect(fetchMock).toHaveBeenCalledTimes(4);
    const retryHeaders = fetchMock.mock.calls[3][1]?.headers as Record<string, string>;
    expect(retryHeaders['X-CSRF-Token']).toBe('fresh-csrf-token');
  });

  it('persists the Bearer session token from login, attaches Authorization header, and ignores stale /auth/me 401s', async () => {
    const unauthorizedEvents: string[] = [];
    const listener = () => unauthorizedEvents.push('unauthorized');
    window.addEventListener('edusphere:unauthorized', listener);

    try {
      const fetchMock = vi.fn()
        // 1. Initial /auth/csrf before login returns null
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ csrfToken: null }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        )
        // 2. POST /auth/login returns token + csrfToken + user
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              message: 'Login successful',
              token: 'jwt-session-token-123',
              csrfToken: 'csrf-from-login',
              user: {
                id: 'u-inst-1',
                email: 'instructor@edusphere.edu',
                fullName: 'Dr. Tesfaye',
                activeRole: 'INSTRUCTOR',
              },
            }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            },
          ),
        )
        // 3. /auth/me returns 401 (e.g. startup probe or transient check) -> must NOT clear token or fire logout
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ message: 'Unauthorized' }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
          }),
        )
        // 4. Subsequent authenticated request sends Authorization: Bearer <token>
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ courses: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        );

      vi.stubGlobal('fetch', fetchMock);

      await api.login('instructor@edusphere.edu', 'StrongPass123!');
      await expect(api.getMe()).rejects.toBeInstanceOf(ApiError);
      await api.getMyAuthoredCourses();

      expect(unauthorizedEvents).toHaveLength(0);
      const authoredHeaders = fetchMock.mock.calls[3][1]?.headers as Record<string, string>;
      expect(authoredHeaders['Authorization']).toBe('Bearer jwt-session-token-123');
    } finally {
      window.removeEventListener('edusphere:unauthorized', listener);
    }
  });

  it('uploads documents via /storage/upload multipart endpoint with Bearer auth and resolves full fileUrl', async () => {
    const fetchMock = vi.fn()
      // 1. POST /auth/login -> sets Bearer token directly
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: null }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: 'Login successful',
            token: 'jwt-upload-token',
            user: {
              id: 'u-inst-2',
              email: 'author@edusphere.edu',
              fullName: 'Prof. Author',
              activeRole: 'INSTRUCTOR',
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      )
      // 2. POST /storage/upload succeeds with 201 and relative /api/storage/files/:id
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            assetId: 'asset-doc-999',
            fileUrl: '/api/storage/files/asset-doc-999',
          }),
          {
            status: 201,
            headers: { 'content-type': 'application/json' },
          },
        ),
      );

    vi.stubGlobal('fetch', fetchMock);

    await api.login('author@edusphere.edu', 'StrongPass123!');
    const samplePdf = new File([new Uint8Array([37, 80, 68, 70])], 'syllabus.pdf', { type: 'application/pdf' });
    const uploaded = await api.uploadFile(samplePdf, 'COURSE_MATERIAL', true);

    expect(uploaded.assetId).toBe('asset-doc-999');
    expect(uploaded.fileUrl).toMatch(/^https?:\/\/.+\/api\/storage\/files\/asset-doc-999$/);
    const uploadHeaders = fetchMock.mock.calls[2][1]?.headers as Record<string, string>;
    expect(uploadHeaders['Authorization']).toBe('Bearer jwt-upload-token');
  });

  it('converts HTML error pages such as legacy Express Cannot DELETE responses into clean ApiError messages', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: 'csrf-html-123' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          '<!DOCTYPE html><html lang="en"><head><title>Error</title></head><body><pre>Cannot DELETE /api/courses/course-college-networking</pre></body></html>',
          {
            status: 404,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          },
        ),
      );

    vi.stubGlobal('fetch', fetchMock);

    await expect(api.deleteCourse('course-college-networking')).rejects.toMatchObject({
      status: 404,
      code: 'ENDPOINT_NOT_FOUND',
    });

    const mock2 = vi.fn().mockResolvedValueOnce(
      new Response(
        '<!DOCTYPE html><html lang="en"><head><title>Error</title></head><body><pre>Cannot DELETE /api/courses/course-college-networking</pre></body></html>',
        {
          status: 404,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        },
      ),
    );
    vi.stubGlobal('fetch', mock2);

    try {
      await api.deleteCourse('course-college-networking');
    } catch (err: any) {
      expect(err.message).toContain('Cannot DELETE /api/courses/course-college-networking');
      expect(err.message).not.toContain('<!DOCTYPE html>');
      expect(err.message).not.toContain('<pre>');
    }
  });
});
