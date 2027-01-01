import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { Logo } from '../components/Logo';
import { LanguageCode } from '../i18n';
import {
  Lock,
  Mail,
  User,
  ShieldCheck,
  CheckCircle,
  LogIn,
  UserPlus,
  ArrowLeft,
  KeyRound,
  Eye,
  EyeOff,
  Globe,
  MailCheck,
} from 'lucide-react';
import { UserRole } from '../types';
import { Button, Input, ThemeToggle, AuroraBackground, ProgressBar, TextReveal } from '../components/ui';

interface AuthPageProps {
  initialMode?: 'signin' | 'signup' | 'forgot' | 'reset' | 'verify';
}

const isStrongPassword = (value: string) =>
  value.length >= 8 &&
  value.length <= 128 &&
  /[a-z]/.test(value) &&
  /[A-Z]/.test(value) &&
  /[0-9]/.test(value) &&
  /[^A-Za-z0-9]/.test(value);

export const AuthPage: React.FC<AuthPageProps> = ({ initialMode = 'signin' }) => {
  const location = useLocation();
  const { loginUser, registerUser, setCurrentPage, t, language, setLanguage, navigate } = useApp();
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot' | 'reset' | 'verify'>(initialMode);

  const rawNext = new URLSearchParams(location.search).get('next')?.trim() || '';
  const safeNextPath =
    rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.includes('://') ? rawNext : '';
  const isTeachIntent = safeNextPath === '/teach';

  // Dynamic Sign In State
  const [signInEmail, setSignInEmail] = useState(() => {
    try {
      return localStorage.getItem('edusphere_remembered_email') || '';
    } catch {
      return '';
    }
  });
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return localStorage.getItem('edusphere_remember_preference') !== 'false';
    } catch {
      return true;
    }
  });

  // Dynamic Sign Up State (New public signups always begin as LEARNER)
  const [fullName, setFullName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [confirmSignUpPassword, setConfirmSignUpPassword] = useState('');
  const [showConfirmSignUpPassword, setShowConfirmSignUpPassword] = useState(false);

  // Password Recovery & Email Verification State
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg('');
    setSuccessMsg('');
    setFieldErrors({});
  }, [initialMode]);

  useEffect(() => {
    const queryToken = new URLSearchParams(location.search).get('token')?.trim();
    if (!queryToken) return;
    if (initialMode === 'reset') {
      setResetToken(queryToken);
    } else if (initialMode === 'verify') {
      setVerifyToken(queryToken);
    }
  }, [location.search, initialMode]);

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
      setErrorMsg('Please enter a valid email address');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const res = await api.forgotPassword(forgotEmail.trim().toLowerCase());
      setSuccessMsg(res.message || 'If an account exists, recovery instructions have been dispatched.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to dispatch password reset request.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken.trim()) {
      setErrorMsg('Please enter the security token from your email.');
      return;
    }
    if (!isStrongPassword(newPassword)) {
      setErrorMsg('Use at least 8 characters with uppercase and lowercase letters, a number, and a special character.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const res = await api.resetPassword(resetToken.trim(), newPassword);
      setSuccessMsg(res.message || 'Password successfully updated! You may now sign in.');
      setSignInEmail(forgotEmail);
      setTimeout(() => {
        setMode('signin');
      }, 2000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to reset password. The code may be expired or invalid.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyToken.trim()) {
      setErrorMsg('Please enter the email verification token.');
      return;
    }
    if (typeof api.verifyEmail !== 'function') {
      setErrorMsg('Email verification service is unavailable right now.');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const res = await api.verifyEmail(verifyToken.trim());
      setSuccessMsg(res.message || 'Your email address has been verified. You can now sign in.');
      window.setTimeout(() => setMode('signin'), 1800);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Verification failed. The link or token may be invalid or expired.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFieldErrors({});
    setIsLoading(true);
    try {
      try {
        localStorage.setItem('edusphere_remember_preference', String(rememberMe));
        if (rememberMe && signInEmail.trim()) {
          localStorage.setItem('edusphere_remembered_email', signInEmail.trim());
        } else {
          localStorage.removeItem('edusphere_remembered_email');
        }
      } catch {
        // ignore storage errors
      }
      await loginUser(signInEmail, signInPassword, safeNextPath || undefined);
    } catch (err: any) {
      if (err.details && Array.isArray(err.details)) {
        const map: Record<string, string> = {};
        err.details.forEach((d: any) => {
          if (d.field) map[d.field] = d.message;
        });
        setFieldErrors(map);
      }
      setErrorMsg(err.message || 'Authentication failed. Please verify your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameTrimmed = fullName.trim();
    if (nameTrimmed.length < 2) {
      setFieldErrors({ fullName: 'Full name must be at least 2 characters in length.' });
      setErrorMsg('Please correct the highlighted fields.');
      return;
    }
    if (!/^[\p{L}\s'-]+$/u.test(nameTrimmed)) {
      setFieldErrors({ fullName: 'Full name must contain only letters and cannot include numbers or symbols.' });
      setErrorMsg('Please correct the highlighted fields.');
      return;
    }
    const emailTrimmed = signUpEmail.trim();
    if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(emailTrimmed)) {
      setFieldErrors({ email: 'A valid email address is required (e.g. name@domain.edu).' });
      setErrorMsg('Please correct the highlighted fields.');
      return;
    }
    if (!isStrongPassword(signUpPassword)) {
      setFieldErrors({ password: 'Use at least 8 characters with uppercase and lowercase letters, a number, and a special character.' });
      setErrorMsg('Please correct the highlighted fields.');
      return;
    }
    if (confirmSignUpPassword && confirmSignUpPassword !== signUpPassword) {
      setFieldErrors({ confirmPassword: 'Passwords do not match.' });
      setErrorMsg('Please ensure both password fields match.');
      return;
    }
    setErrorMsg('');
    setFieldErrors({});
    setIsLoading(true);
    try {
      await registerUser(
        fullName.trim(),
        signUpEmail.trim().toLowerCase(),
        signUpPassword,
        safeNextPath || undefined
      );
    } catch (err: any) {
      if (err.details && Array.isArray(err.details)) {
        const map: Record<string, string> = {};
        err.details.forEach((d: any) => {
          if (d.field) map[d.field] = d.message;
        });
        setFieldErrors(map);
      }
      setErrorMsg(err.message || 'Registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background text-foreground transition-colors duration-200">
      {/* Left Branded Storytelling Panel with Animated Mesh & Aurora */}
      <aside
        className="order-2 lg:order-1 relative overflow-hidden w-full lg:w-[480px] xl:w-[530px] bg-mesh-dark text-white p-8 sm:p-12 lg:p-14 flex flex-col justify-between border-t lg:border-t-0 lg:border-r border-slate-800/80 flex-shrink-0"
        aria-label="Platform highlights and learning marketplace overview"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-blue-500/20 blur-3xl animate-aurora-drift motion-reduce:animate-none" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-cyan-400/20 blur-3xl animate-aurora-drift motion-reduce:animate-none" style={{ animationDelay: '-7s' }} />
        <div aria-hidden="true" className="absolute inset-0 bg-grid-pattern-dark opacity-45 pointer-events-none" />

        {/* Top: Brand Navigation */}
        <div className="relative z-10">
          <button
            type="button"
            onClick={() => setCurrentPage('landing')}
            className="group inline-flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl p-1.5 -m-1.5 transition-transform hover:-translate-y-0.5 cursor-pointer"
            aria-label="Return to EduSphere homepage"
          >
            <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center transition-colors group-hover:bg-white/15 shadow-sm overflow-hidden">
              <Logo size={26} />
            </div>
            <div>
              <div className="text-xl font-extrabold text-white tracking-tight">
                EduSphere
              </div>
              <div className="text-xs text-slate-400 font-semibold flex items-center gap-1.5 mt-0.5">
                <span>Online Learning Marketplace</span>
              </div>
            </div>
          </button>
        </div>

        {/* Center: Mission & High-Trust Features */}
        <div className="relative z-10 my-10 lg:my-12 max-w-md">
          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm border border-white/15 px-3.5 py-1.5 rounded-full text-xs font-bold text-slate-200 mb-5 tracking-wide">
            <ShieldCheck size={14} className="text-blue-400 flex-shrink-0" />
            <span>Verified Learning Marketplace</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-white leading-tight tracking-tight mb-4">
            Learn &amp; Teach Without{' '}
            <span className="font-serif italic font-bold text-blue-400">Limits</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-8">
            {t.heroSubtitle}
          </p>

          <div className="flex flex-col gap-3.5 text-sm text-slate-300 bg-white/[0.04] border border-white/10 rounded-2xl p-5 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0">
                <CheckCircle size={14} />
              </div>
              <span className="font-semibold text-slate-100">Quality-Reviewed Marketplace Curriculum</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0">
                <CheckCircle size={14} />
              </div>
              <span className="font-semibold text-slate-100">Low-Latency WebRTC Live Classrooms</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0">
                <CheckCircle size={14} />
              </div>
              <span className="font-semibold text-slate-100">Cryptographically Verified SHA-256 Certificates</span>
            </div>
          </div>
        </div>

        {/* Bottom: Guarantee */}
        <div className="relative z-10 pt-6 border-t border-white/10 flex items-center gap-2.5 text-xs text-slate-400">
          <ShieldCheck size={16} className="text-blue-400 flex-shrink-0" />
          <span className="line-clamp-2">{t.footerAccreditation}</span>
        </div>
      </aside>

      {/* Right Form Panel */}
      <AuroraBackground
        variant="hero"
        showGrid
        className="order-1 lg:order-2 flex-1 flex flex-col justify-center items-center p-5 sm:p-10 lg:p-12 lg:min-h-screen"
      >
        <div className="relative z-10 w-full max-w-[490px] flex items-center justify-between gap-2 mb-3">
          <button
            type="button"
            onClick={() => setCurrentPage('landing')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#2563EB] dark:hover:text-sky-300 bg-card/85 backdrop-blur-sm border border-border rounded-xl px-3 py-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={13} />
            <span>Back to Portal</span>
          </button>

          <div className="flex items-center gap-2">
            <label htmlFor="auth-language-select" className="sr-only">
              Select language
            </label>
            <div className="inline-flex items-center gap-1 bg-card/85 backdrop-blur-sm border border-border rounded-xl px-2.5 py-1 text-xs font-semibold text-foreground">
              <Globe size={13} className="text-[#2563EB] dark:text-sky-400 shrink-0" />
              <select
                id="auth-language-select"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                aria-label="Language selector"
                className="bg-transparent border-0 text-xs font-semibold text-foreground focus:outline-none cursor-pointer"
              >
                <option value="en">English</option>
                <option value="am">አማርኛ</option>
                <option value="om">Afaan Oromoo</option>
                <option value="ar">العربية</option>
                <option value="fr">Français</option>
              </select>
            </div>
            <ThemeToggle variant="compact" />
          </div>
        </div>
        <main
          aria-label="Authentication form"
          className="relative z-10 w-full max-w-[490px] bg-card/95 backdrop-blur-md border border-border ring-1 ring-slate-900/[0.04] dark:ring-white/[0.06] rounded-2xl shadow-[0_24px_56px_-16px_rgba(15,23,42,0.14)] p-6 sm:p-9 outline-none"
          tabIndex={-1}
        >
          {/* Header Tagline */}
          <div className="mb-5">
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-extrabold text-blue-700 dark:text-sky-300 bg-blue-50 dark:bg-blue-500/15 px-2.5 py-0.5 rounded-full border border-blue-100 dark:border-blue-500/30">
              <Lock size={11} />
              <span>Secure Access</span>
            </div>
            <TextReveal
              as="h2"
              inView={false}
              delay={0.08}
              duration={1.1}
              className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight mt-2"
            >
              {mode === 'signin'
                ? 'Welcome back'
                : mode === 'signup'
                ? 'Create account'
                : mode === 'forgot'
                ? 'Reset Password'
                : mode === 'verify'
                ? 'Verify Email Address'
                : 'Set New Password'}
            </TextReveal>
          </div>

          {/* Toggle Mode Tabs (Sign In vs Register vs Back) */}
          {mode === 'forgot' || mode === 'reset' || mode === 'verify' ? (
            <Button
              type="button"
              variant="secondary"
              size="md"
              leftIcon={<ArrowLeft size={16} />}
              onClick={() => {
                setMode('signin');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className="w-full mb-6"
            >
              Back to Sign In
            </Button>
          ) : (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 p-1 bg-muted rounded-xl border border-border mb-6 select-none"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => {
                  setMode('signin');
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                className={`relative flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-bold transition-colors duration-150 outline-none cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-card text-foreground shadow-xs border border-border'
                    : 'text-muted-foreground hover:text-foreground border border-transparent'
                }`}
              >
                <LogIn size={16} className={`relative z-10 ${mode === 'signin' ? 'text-blue-600 dark:text-sky-400' : 'text-muted-foreground'}`} />
                <span className="relative z-10">{t.signIn}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => {
                  setMode('signup');
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                className={`relative flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-bold transition-colors duration-150 outline-none cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-card text-foreground shadow-xs border border-border'
                    : 'text-muted-foreground hover:text-foreground border border-transparent'
                }`}
              >
                <UserPlus size={16} className={`relative z-10 ${mode === 'signup' ? 'text-blue-600 dark:text-sky-400' : 'text-muted-foreground'}`} />
                <span className="relative z-10">{t.signUp}</span>
              </button>
            </div>
          )}

          {/* Title Subtitle */}
          <div className="mb-6">
            <h3 className="text-lg font-bold text-foreground tracking-tight">
              {mode === 'signin'
                ? t.signInTitle
                : mode === 'signup'
                ? t.signUpTitle
                : mode === 'forgot'
                ? 'Recover Password'
                : mode === 'verify'
                ? 'Account Email Verification'
                : 'Set New Password'}
            </h3>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">
              {mode === 'signin'
                ? t.signInSubtitle
                : mode === 'signup'
                ? t.signUpSubtitle
                : mode === 'forgot'
                ? 'Enter your registered email address and we will dispatch secure recovery instructions.'
                : mode === 'verify'
                ? 'Paste the single-use verification token sent to your registered email address.'
                : 'Enter your recovery code and choose a new secure password.'}
            </p>
          </div>

          {/* Success Alert */}
          {successMsg && (
            <div
              role="status"
              className="mb-5 p-3.5 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2.5"
            >
              <CheckCircle size={18} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Error Alert */}
          {errorMsg && (
            <div
              role="alert"
              className="mb-5 p-3.5 bg-red-50 dark:bg-red-500/15 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-500/30 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2.5"
            >
              <span>{errorMsg}</span>
            </div>
          )}

          {/* FORGOT PASSWORD / VERIFY / RESET / SIGNIN / SIGNUP FORMS */}
          {mode === 'verify' ? (
            <form onSubmit={handleVerifyEmail} className="flex flex-col gap-4">
              <Input
                label="Email Verification Token"
                type="text"
                value={verifyToken}
                onChange={(e) => setVerifyToken(e.target.value)}
                placeholder="Paste your verification token"
                leftIcon={<MailCheck size={16} />}
                inputSize="md"
                className="font-mono"
                required
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                className="w-full mt-2"
              >
                {isLoading ? 'Verifying...' : 'Verify Email Address'}
              </Button>
            </form>
          ) : mode === 'forgot' ? (
            <form onSubmit={handleForgotPassword} className="flex flex-col gap-4">
              <Input
                label={t.emailLabel}
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="name@example.com"
                leftIcon={<Mail size={16} />}
                inputSize="md"
                required
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                className="w-full mt-2"
              >
                {isLoading ? 'Dispatching...' : 'Send Recovery Instructions'}
              </Button>

              <div className="flex justify-between items-center text-xs mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-blue-600 dark:text-sky-400 hover:text-blue-700 font-bold focus:outline-none cursor-pointer"
                >
                  Have a recovery code? Enter token →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-muted-foreground hover:text-foreground font-semibold focus:outline-none cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : mode === 'reset' ? (
            /* RESET PASSWORD FORM */
            <form onSubmit={handleResetPassword} className="flex flex-col gap-4">
              <Input
                label="Recovery Token / Code"
                type="text"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Paste the token sent to your email"
                leftIcon={<KeyRound size={16} />}
                inputSize="md"
                className="font-mono"
                required
              />

              <Input
                label="New Password (minimum 8 characters; upper/lowercase, number & symbol)"
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                leftIcon={<Lock size={16} />}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    title={showNewPassword ? 'Hide password' : 'Show password'}
                    className="text-muted-foreground hover:text-foreground focus:outline-none p-1 cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
                minLength={8}
                maxLength={128}
                inputSize="md"
                required
              />

              {newPassword.length > 0 && (() => {
                const checks = [
                  { ok: newPassword.length >= 8, label: '8+ chars' },
                  { ok: /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword), label: 'Upper & lower' },
                  { ok: /[0-9]/.test(newPassword), label: 'Number' },
                  { ok: /[^A-Za-z0-9]/.test(newPassword), label: 'Symbol' },
                ];
                const score = checks.filter((c) => c.ok).length;
                return (
                  <div className="rounded-xl bg-surface-subtle border border-border p-3 space-y-2">
                    <ProgressBar
                      value={score}
                      max={4}
                      label="Password Strength"
                      showValue
                      size="sm"
                      tone={score === 4 ? 'emerald' : score >= 2 ? 'amber' : 'primary'}
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {checks.map((c) => (
                        <span
                          key={c.label}
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                            c.ok
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                              : 'bg-card text-muted-foreground border-border'
                          }`}
                        >
                          {c.ok ? '✓ ' : ''}{c.label}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <Input
                label="Confirm New Password"
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-type new password"
                leftIcon={<Lock size={16} />}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    title={showConfirmPassword ? 'Hide password' : 'Show password'}
                    className="text-muted-foreground hover:text-foreground focus:outline-none p-1 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
                minLength={8}
                maxLength={128}
                inputSize="md"
                required
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                className="w-full mt-2"
              >
                {isLoading ? 'Updating...' : 'Update Password'}
              </Button>

              <div className="text-center mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-xs font-bold text-blue-600 dark:text-sky-400 hover:text-blue-700 focus:outline-none cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          ) : mode === 'signin' ? (
            /* SIGN IN FORM */
            <form onSubmit={handleSignIn} className="flex flex-col gap-4">
              {isTeachIntent && (
                <div className="rounded-xl bg-teal-50/90 dark:bg-teal-500/10 border border-teal-200 dark:border-teal-500/30 p-3.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  <div className="font-bold text-teal-900 dark:text-teal-300 mb-0.5">
                    Continue to Instructor Application
                  </div>
                  Sign in to go straight to the full instructor form (name, degree, experience, portfolio, links &amp; course idea).
                </div>
              )}
              <Input
                label={t.emailLabel}
                type="email"
                value={signInEmail}
                onChange={(e) => setSignInEmail(e.target.value)}
                placeholder={t.emailPlaceholder}
                leftIcon={<Mail size={16} />}
                error={fieldErrors['email']}
                maxLength={255}
                inputSize="md"
                required
              />

              <Input
                label={t.passwordLabel}
                type={showSignInPassword ? 'text' : 'password'}
                value={signInPassword}
                onChange={(e) => setSignInPassword(e.target.value)}
                placeholder={t.passwordPlaceholder}
                leftIcon={<Lock size={16} />}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowSignInPassword(!showSignInPassword)}
                    aria-label={showSignInPassword ? 'Hide password' : 'Show password'}
                    title={showSignInPassword ? 'Hide password' : 'Show password'}
                    className="text-muted-foreground hover:text-foreground focus:outline-none p-1 cursor-pointer"
                  >
                    {showSignInPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
                error={fieldErrors['password']}
                inputSize="md"
                required
              />

              <div className="flex items-center justify-between text-xs pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-muted-foreground font-medium select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="accent-blue-600 w-4 h-4 rounded"
                  />
                  <span>{t.rememberMe}</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotEmail(signInEmail);
                    setMode('forgot');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-blue-600 dark:text-sky-400 hover:text-blue-700 font-bold focus:outline-none cursor-pointer"
                >
                  {t.forgotPassword}
                </button>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                className="w-full mt-2"
              >
                {isLoading ? 'Authenticating...' : t.signInBtn}
              </Button>

              {/* Switch to Sign Up & Verification */}
              <div className="text-center mt-3 text-xs text-muted-foreground space-y-2">
                <div>
                  {t.dontHaveAccount}{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setErrorMsg('');
                    }}
                    className="text-blue-600 dark:text-sky-400 hover:text-blue-700 font-extrabold focus:outline-none ml-1 cursor-pointer"
                  >
                    {t.signUp}
                  </button>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('verify');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="text-xs font-semibold text-muted-foreground hover:text-[#2563EB] dark:hover:text-sky-300 focus:outline-none cursor-pointer"
                  >
                    Have an email verification code?
                  </button>
                </div>
              </div>
            </form>
          ) : (
            /* SIGN UP FORM */
            <form onSubmit={handleSignUp} className="flex flex-col gap-4">
              {isTeachIntent && (
                <div className="rounded-xl bg-teal-50/90 dark:bg-teal-500/10 border border-teal-200 dark:border-teal-500/30 p-3.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  <div className="font-bold text-teal-900 dark:text-teal-300 mb-0.5">
                    Step 1 of 2 — Create Your Account
                  </div>
                  Right after this step, you&apos;ll be taken straight to the full <strong>Instructor Application</strong> form (degree, experience, portfolio, links &amp; teaching bio).
                </div>
              )}

              <Input
                label={t.fullNameLabel}
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t.fullNamePlaceholder}
                leftIcon={<User size={16} />}
                error={fieldErrors['fullName'] || fieldErrors['name']}
                minLength={2}
                maxLength={100}
                inputSize="md"
                required
              />

              <Input
                label={t.emailLabel}
                type="email"
                value={signUpEmail}
                onChange={(e) => setSignUpEmail(e.target.value)}
                placeholder={t.emailPlaceholder}
                leftIcon={<Mail size={16} />}
                error={fieldErrors['email']}
                maxLength={255}
                inputSize="md"
                required
              />

              <Input
                label={t.passwordLabel}
                type={showSignUpPassword ? 'text' : 'password'}
                value={signUpPassword}
                onChange={(e) => setSignUpPassword(e.target.value)}
                placeholder={t.passwordPlaceholder}
                leftIcon={<Lock size={16} />}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                    aria-label={showSignUpPassword ? 'Hide password' : 'Show password'}
                    title={showSignUpPassword ? 'Hide password' : 'Show password'}
                    className="text-muted-foreground hover:text-foreground focus:outline-none p-1 cursor-pointer"
                  >
                    {showSignUpPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
                error={fieldErrors['password']}
                minLength={8}
                maxLength={128}
                inputSize="md"
                required
              />

              {signUpPassword.length > 0 && (() => {
                const checks = [
                  { ok: signUpPassword.length >= 8, label: '8+ chars' },
                  { ok: /[a-z]/.test(signUpPassword) && /[A-Z]/.test(signUpPassword), label: 'Upper & lower' },
                  { ok: /[0-9]/.test(signUpPassword), label: 'Number' },
                  { ok: /[^A-Za-z0-9]/.test(signUpPassword), label: 'Symbol' },
                ];
                const score = checks.filter((c) => c.ok).length;
                return (
                  <div className="rounded-xl bg-surface-subtle border border-border p-3 space-y-2">
                    <ProgressBar
                      value={score}
                      max={4}
                      label="Password Strength"
                      showValue
                      size="sm"
                      tone={score === 4 ? 'emerald' : score >= 2 ? 'amber' : 'primary'}
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {checks.map((c) => (
                        <span
                          key={c.label}
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                            c.ok
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                              : 'bg-card text-muted-foreground border-border'
                          }`}
                        >
                          {c.ok ? '✓ ' : ''}{c.label}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <Input
                label="Confirm Password (recommended)"
                type={showConfirmSignUpPassword ? 'text' : 'password'}
                value={confirmSignUpPassword}
                onChange={(e) => setConfirmSignUpPassword(e.target.value)}
                placeholder="Re-enter your password to confirm"
                leftIcon={<Lock size={16} />}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowConfirmSignUpPassword(!showConfirmSignUpPassword)}
                    aria-label={showConfirmSignUpPassword ? 'Hide confirm password' : 'Show confirm password'}
                    title={showConfirmSignUpPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="text-muted-foreground hover:text-foreground focus:outline-none p-1 cursor-pointer"
                  >
                    {showConfirmSignUpPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
                error={fieldErrors['confirmPassword']}
                inputSize="md"
              />

              {!isTeachIntent && (
                <div className="rounded-xl bg-blue-50/80 dark:bg-sky-500/10 border border-blue-200/80 dark:border-sky-500/30 p-3.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  <div className="font-bold text-blue-800 dark:text-sky-300 mb-0.5 flex items-center gap-1.5">
                    <ShieldCheck size={14} className="shrink-0" />
                    <span>Want to Teach on EduSphere?</span>
                  </div>
                  Every account starts with learning access. To apply as an instructor with your degree, experience, and portfolio,{' '}
                  <button
                    type="button"
                    onClick={() => navigate('/teach')}
                    className="font-bold text-[#2563EB] dark:text-sky-300 underline underline-offset-2 hover:text-blue-800 bg-transparent border-0 p-0 cursor-pointer"
                  >
                    open the Instructor Application form
                  </button>
                  .
                </div>
              )}

              <p className="text-[11px] text-muted-foreground leading-relaxed m-0">
                By creating an account, you agree to EduSphere&apos;s{' '}
                <button
                  type="button"
                  onClick={() => setCurrentPage('about')}
                  className="text-[#2563EB] dark:text-sky-400 hover:underline font-semibold cursor-pointer bg-transparent border-0 p-0"
                >
                  Academic Terms &amp; Data Privacy Standards
                </button>
                .
              </p>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                className="w-full mt-2"
              >
                {isLoading ? 'Creating Account...' : t.signUpBtn}
              </Button>

              {/* Switch to Sign In */}
              <div className="text-center mt-3 text-xs text-muted-foreground">
                {t.alreadyHaveAccount}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg('');
                  }}
                  className="text-blue-600 dark:text-sky-400 hover:text-blue-700 font-extrabold focus:outline-none ml-1 cursor-pointer"
                >
                  {t.signIn}
                </button>
              </div>
            </form>
          )}
        </main>
      </AuroraBackground>
    </div>
  );
};
