import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AuthPage } from './pages/AuthPage';
import { AppProvider } from './context/AppContext';
import { api, ApiError } from './api';

vi.mock('./api', () => {
  class MockApiError extends Error {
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

  return {
    api: {
      login: vi.fn(),
      register: vi.fn(),
      getMe: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
    },
    ApiError: MockApiError,
  };
});

describe('AuthPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const renderAuth = (initialMode: 'signin' | 'signup' = 'signin') => {
    return render(
      <MemoryRouter initialEntries={[initialMode === 'signin' ? '/login' : '/register']}>
        <AppProvider>
          <AuthPage initialMode={initialMode} />
        </AppProvider>
      </MemoryRouter>
    );
  };

  it('renders clean authentication form without any demo personas or mock quick-login buttons', () => {
    renderAuth('signin');

    // Asserts that no prototype demo personas or instant switches exist
    expect(screen.queryByText(/Demo Login/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Quick Login/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Switch Persona/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/student@edusphere.com/i)).not.toBeInTheDocument();

    // Verifies production fields exist
    expect(screen.getByPlaceholderText(/e\.g\. yourname@domain\.edu/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/At least 8 characters with upper\/lowercase, number & symbol/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In to Account/i })).toBeInTheDocument();
  });

  it('displays field-level validation errors returned from backend Zod validation', async () => {
    vi.mocked(api.login).mockRejectedValueOnce(
      new ApiError('Validation Error', 400, 'VALIDATION_ERROR', false, [
        { field: 'email', message: 'A valid email address is required' },
        { field: 'password', message: 'Password must be at least 8 characters in length' },
      ])
    );

    renderAuth('signin');

    const emailInput = screen.getByPlaceholderText(/e\.g\. yourname@domain\.edu/i);
    const passwordInput = screen.getByPlaceholderText(/At least 8 characters with upper\/lowercase, number & symbol/i);
    const form = emailInput.closest('form')!;

    fireEvent.change(emailInput, { target: { value: 'user@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'short' } });
    fireEvent.submit(form);

    expect(await screen.findByText('A valid email address is required')).toBeInTheDocument();
    expect(await screen.findByText('Password must be at least 8 characters in length')).toBeInTheDocument();
  });

  it('successfully submits valid sign-in credentials and invokes api.login', async () => {
    vi.mocked(api.login).mockResolvedValueOnce({
      token: 'jwt-valid-token-12345',
      user: {
        id: 'u-101',
        fullName: 'Dr. Sarah Connor',
        email: 'sarah.connor@mit.edu',
        role: 'INSTRUCTOR',
        activeRole: 'INSTRUCTOR',
        authorizedRoles: ['INSTRUCTOR'],
      } as any,
    });

    renderAuth('signin');

    const emailInput = screen.getByPlaceholderText(/e\.g\. yourname@domain\.edu/i);
    const passwordInput = screen.getByPlaceholderText(/At least 8 characters with upper\/lowercase, number & symbol/i);
    const submitBtn = screen.getByRole('button', { name: /Sign In to Account/i });

    fireEvent.change(emailInput, { target: { value: 'sarah.connor@mit.edu' } });
    fireEvent.change(passwordInput, { target: { value: 'SecurePass123!' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api.login).toHaveBeenCalledWith('sarah.connor@mit.edu', 'SecurePass123!');
    });
  });

  it('renders sign-up mode cleanly and displays registration field-level errors', async () => {
    vi.mocked(api.register).mockRejectedValueOnce(
      new ApiError('Registration validation failed', 400, 'VALIDATION_ERROR', false, [
        { field: 'fullName', message: 'Name must be at least 2 characters in length' },
      ])
    );

    renderAuth('signup');

    expect(screen.getByPlaceholderText(/Enter your first and last name/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Complete Registration & Enter/i })).toBeInTheDocument();

    const nameInput = screen.getByPlaceholderText(/Enter your first and last name/i);
    const emailInput = screen.getByPlaceholderText(/e\.g\. yourname@domain\.edu/i);
    const passwordInput = screen.getByPlaceholderText(/At least 8 characters with upper\/lowercase, number & symbol/i);
    const submitBtn = screen.getByRole('button', { name: /Complete Registration & Enter/i });

    fireEvent.change(nameInput, { target: { value: 'A' } });
    fireEvent.change(emailInput, { target: { value: 'jane@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'SecurePass123!' } });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Full name must be at least 2 characters in length/i)).toBeInTheDocument();
  });

  it('rejects full name containing numbers or invalid symbols during registration', async () => {
    renderAuth('signup');

    const nameInput = screen.getByPlaceholderText(/Enter your first and last name/i);
    const emailInput = screen.getByPlaceholderText(/e\.g\. yourname@domain\.edu/i);
    const passwordInput = screen.getByPlaceholderText(/At least 8 characters with upper\/lowercase, number & symbol/i);
    const submitBtn = screen.getByRole('button', { name: /Complete Registration & Enter/i });

    fireEvent.change(nameInput, { target: { value: 'John123' } });
    fireEvent.change(emailInput, { target: { value: 'john@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'SecurePass123!' } });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Full name must contain only letters and cannot include numbers or symbols/i)).toBeInTheDocument();
    expect(api.register).not.toHaveBeenCalled();
  });

  it('provides show/hide password toggle button during registration', () => {
    renderAuth('signup');

    const passwordInput = screen.getByPlaceholderText(/At least 8 characters with upper\/lowercase, number & symbol/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    const toggleBtn = screen.getByRole('button', { name: /Show password/i });
    expect(toggleBtn).toBeInTheDocument();

    // Click toggle to reveal password
    fireEvent.click(toggleBtn);
    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: /Hide password/i })).toBeInTheDocument();

    // Click toggle again to conceal password
    fireEvent.click(screen.getByRole('button', { name: /Hide password/i }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('ensures static "Verified" badge is completely absent from the auth header', () => {
    renderAuth('signup');
    // Asserts that no static fake "Verified" badge is rendered next to the form title
    expect(screen.queryByText(/^Verified$/i)).not.toBeInTheDocument();
  });

  it('excludes removed Parent / Guardian role from sign-up role options and supports valid learner registration', async () => {
    vi.mocked(api.register).mockResolvedValueOnce({
      token: 'jwt-student-1',
      user: {
        id: 'u-stu-1',
        fullName: 'Hanna Tesfaye',
        email: 'hanna@university.edu',
        activeRole: 'STUDENT',
        authorizedRoles: ['STUDENT'],
      } as any,
    });

    renderAuth('signup');

    expect(screen.queryByRole('option', { name: /Guardian|Parent/i })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Student \/ Learner/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Teacher \/ Faculty Instructor/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Independent Continuing Learner/i })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Enter your first and last name/i), { target: { value: 'Hanna Tesfaye' } });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. yourname@domain\.edu/i), { target: { value: 'hanna@university.edu' } });
    fireEvent.change(screen.getByPlaceholderText(/At least 8 characters with upper\/lowercase, number & symbol/i), { target: { value: 'SecurePass#2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Complete Registration & Enter/i }));

    await waitFor(() => {
      expect(api.register).toHaveBeenCalledWith('Hanna Tesfaye', 'hanna@university.edu', 'SecurePass#2026', 'STUDENT');
    });
  });

  it('renders auth form visibly on initial mount and syncs immediately when initialMode switches between signin and signup', async () => {
    const view = render(
      <MemoryRouter initialEntries={['/login']}>
        <AppProvider>
          <AuthPage initialMode="signin" />
        </AppProvider>
      </MemoryRouter>
    );

    const signInBtn = screen.getByRole('button', { name: /Sign In to Account/i });
    expect(signInBtn).toBeVisible();
    const formEl = signInBtn.closest('form');
    expect(formEl).toBeTruthy();
    expect(formEl?.closest('main')).toBeVisible();
    expect(screen.queryByPlaceholderText(/Enter your first and last name/i)).not.toBeInTheDocument();

    view.rerender(
      <MemoryRouter initialEntries={['/register']}>
        <AppProvider>
          <AuthPage initialMode="signup" />
        </AppProvider>
      </MemoryRouter>
    );

    expect(await screen.findByPlaceholderText(/Enter your first and last name/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /Complete Registration & Enter/i })).toBeVisible();
  });

  it('preserves left and right icon padding classes on auth inputs so icons do not overlap typed text', () => {
    renderAuth('signin');

    const emailInput = screen.getByPlaceholderText(/e\.g\. yourname@domain\.edu/i);
    const passwordInput = screen.getByPlaceholderText(/At least 8 characters with upper\/lowercase, number & symbol/i);

    expect(emailInput.className).toContain('pl-11');
    expect(emailInput.className).not.toContain('px-3.5');
    expect(passwordInput.className).toContain('pl-11');
    expect(passwordInput.className).toContain('pr-11');
    expect(passwordInput.className).not.toContain('px-3.5');
  });
});
