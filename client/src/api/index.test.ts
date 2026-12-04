import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, clearCsrfTokenCache } from './index';

describe('API CSRF handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearCsrfTokenCache();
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
});
