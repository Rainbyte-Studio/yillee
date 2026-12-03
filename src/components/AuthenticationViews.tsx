import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  Eye,
  EyeOff,
  Key,
  Lock,
  Mail,
  RefreshCw,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  MIN_PASSWORD_LENGTH,
  validateLoginInput,
  validatePasswordResetInput,
  validateRegistrationInput,
} from '../domain/businessLogic';
import { OFFICIAL_MARKETING_URL } from '../config/appMeta';
import { ThemePreference } from '../types/domain';
import { YilleWordmark } from './YilleWordmark';
import { fetchStudioSignupMode, type StudioSignupMode } from '../services/workspaceRepository';

export function AuthenticationCard(props: {
  pendingStudioInvite?: boolean;
  pendingMemberInvite?: boolean;
  pendingPortalInvite?: boolean;
}) {
  const {
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    error: globalError,
    clearError,
  } = useWorkspace();

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot_password'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState(false);

  const activeError = authError || globalError;

  // Private beta notice for people registering without an invitation.
  const [signupMode, setSignupMode] = useState<StudioSignupMode | null>(null);
  const hasInvite = Boolean(props.pendingStudioInvite || props.pendingMemberInvite || props.pendingPortalInvite);
  useEffect(() => {
    if (authMode !== 'register' || hasInvite || signupMode !== null) return;
    let cancelled = false;
    fetchStudioSignupMode().then((mode) => {
      if (!cancelled) setSignupMode(mode);
    });
    return () => {
      cancelled = true;
    };
  }, [authMode, hasInvite, signupMode]);

  const handleModeSwitch = (mode: 'login' | 'register' | 'forgot_password') => {
    setAuthMode(mode);
    setFieldErrors({});
    setAuthError(null);
    clearError();
    setResetSuccess(false);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setAuthError(null);

    const validation = validateLoginInput({ email, password });
    if (!validation.isValid) {
      setFieldErrors(validation.errors as Record<string, string>);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setAuthError(null);

    const validation = validateRegistrationInput({
      fullName,
      email,
      password,
      confirmPassword,
    });
    if (!validation.isValid) {
      setFieldErrors(validation.errors as Record<string, string>);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await registerWithEmail(fullName, email, password);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setAuthError(null);

    const validation = validatePasswordResetInput(email);
    if (!validation.isValid) {
      setFieldErrors({ email: validation.error || 'Please enter a valid email.' });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await sendPasswordReset(email);
      setResetSuccess(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to send password reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    clearError();
    setAuthError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="yille-solid-card rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm border border-[var(--border-subtle)]">
      {/* Header and Branding */}
      <div className="space-y-2 text-center">
        <div className="flex justify-center mb-1">
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-[var(--border-subtle)]">
            Early Access
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#17181B] dark:text-[#F5F5F7] font-display">
          {authMode === 'login' && 'Welcome back'}
          {authMode === 'register' && 'Create your account'}
          {authMode === 'forgot_password' && 'Reset your password'}
        </h1>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-sm mx-auto">
          {authMode === 'login' && 'Sign in to access your studio workspace or client portal.'}
          {authMode === 'register' && 'Register your verified email to join your team on Yillee.'}
          {authMode === 'forgot_password' &&
            "Enter your email address and we'll send you instructions to reset your password."}
        </p>
      </div>

      {/* Invitation Badges */}
      {props.pendingStudioInvite ? (
        <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 text-xs text-blue-900 dark:text-blue-200 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Early-Access Studio Invitation</span>
          </div>
          <p className="text-[11px] text-blue-800 dark:text-blue-300 leading-relaxed">
            You have been invited to set up your studio workspace on Yillee. Sign in or create an
            account using your invited email address to continue.
          </p>
        </div>
      ) : props.pendingMemberInvite ? (
        <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 text-xs text-blue-900 dark:text-blue-200 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Studio Team Invitation</span>
          </div>
          <p className="text-[11px] text-blue-800 dark:text-blue-300 leading-relaxed">
            You have been invited to join a studio team workspace on Yillee. Sign in or create an
            account using your invited email address to review and accept.
          </p>
        </div>
      ) : props.pendingPortalInvite ? (
        <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 text-xs text-blue-900 dark:text-blue-200 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Client Portal Invitation</span>
          </div>
          <p className="text-[11px] text-blue-800 dark:text-blue-300 leading-relaxed">
            You have an invitation waiting. Sign in or create an account to review and accept your
            organization&apos;s portal access.
          </p>
        </div>
      ) : null}

      {/* Error Banner */}
      {activeError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">{activeError}</div>
        </div>
      )}

      {/* LOGIN FORM */}
      {authMode === 'login' && (
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-[#17181B] dark:text-[#F5F5F7] mb-1.5"
            >
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
              }}
              placeholder="you@studio.com"
              className={`w-full px-3.5 py-2.5 text-xs rounded-xl border bg-[var(--surface-solid)] text-[#17181B] dark:text-[#F5F5F7] focus:outline-hidden focus:ring-2 focus:ring-[#0066DD] transition-all ${
                fieldErrors.email
                  ? 'border-red-500 dark:border-red-600'
                  : 'border-[var(--border-subtle)]'
              }`}
            />
            {fieldErrors.email && (
              <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-[#17181B] dark:text-[#F5F5F7]"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => handleModeSwitch('forgot_password')}
                className="text-[11px] text-[#0066DD] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
                }}
                placeholder="Enter your password"
                className={`w-full px-3.5 py-2.5 pr-10 text-xs rounded-xl border bg-[var(--surface-solid)] text-[#17181B] dark:text-[#F5F5F7] focus:outline-hidden focus:ring-2 focus:ring-[#0066DD] transition-all ${
                  fieldErrors.password
                    ? 'border-red-500 dark:border-red-600'
                    : 'border-[var(--border-subtle)]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl yille-btn-primary text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-opacity"
          >
            {submitting ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <span>Sign In</span>
            )}
          </button>
        </form>
      )}

      {/* REGISTRATION FORM */}
      {authMode === 'register' && !hasInvite && signupMode !== null && signupMode !== 'open' && (
        <div
          role="note"
          className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[var(--border-subtle)] text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed"
        >
          <span className="font-semibold text-[#17181B] dark:text-[#F5F5F7]">Private beta. </span>
          {signupMode === 'waitlist'
            ? 'New studios join the waitlist: create your account, then request access during setup. We will review it and open your workspace once approved.'
            : 'New studios join by invitation only for now.'}{' '}
          Invited team members and clients can sign up right away.
        </div>
      )}

      {authMode === 'register' && (
        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label
              htmlFor="reg-name"
              className="block text-xs font-medium text-[#17181B] dark:text-[#F5F5F7] mb-1.5"
            >
              Full name
            </label>
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (fieldErrors.fullName) setFieldErrors((prev) => ({ ...prev, fullName: '' }));
              }}
              placeholder="e.g. Elena Rostova"
              className={`w-full px-3.5 py-2.5 text-xs rounded-xl border bg-[var(--surface-solid)] text-[#17181B] dark:text-[#F5F5F7] focus:outline-hidden focus:ring-2 focus:ring-[#0066DD] transition-all ${
                fieldErrors.fullName
                  ? 'border-red-500 dark:border-red-600'
                  : 'border-[var(--border-subtle)]'
              }`}
            />
            {fieldErrors.fullName && (
              <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                {fieldErrors.fullName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-email"
              className="block text-xs font-medium text-[#17181B] dark:text-[#F5F5F7] mb-1.5"
            >
              Email address
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
              }}
              placeholder="you@studio.com"
              className={`w-full px-3.5 py-2.5 text-xs rounded-xl border bg-[var(--surface-solid)] text-[#17181B] dark:text-[#F5F5F7] focus:outline-hidden focus:ring-2 focus:ring-[#0066DD] transition-all ${
                fieldErrors.email
                  ? 'border-red-500 dark:border-red-600'
                  : 'border-[var(--border-subtle)]'
              }`}
            />
            {fieldErrors.email && (
              <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="reg-password"
                className="block text-xs font-medium text-[#17181B] dark:text-[#F5F5F7]"
              >
                Password
              </label>
              <span className="text-[10px] text-zinc-400">Min. {MIN_PASSWORD_LENGTH} characters</span>
            </div>
            <div className="relative">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
                }}
                placeholder="Choose a strong password"
                className={`w-full px-3.5 py-2.5 pr-10 text-xs rounded-xl border bg-[var(--surface-solid)] text-[#17181B] dark:text-[#F5F5F7] focus:outline-hidden focus:ring-2 focus:ring-[#0066DD] transition-all ${
                  fieldErrors.password
                    ? 'border-red-500 dark:border-red-600'
                    : 'border-[var(--border-subtle)]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-confirm-password"
              className="block text-xs font-medium text-[#17181B] dark:text-[#F5F5F7] mb-1.5"
            >
              Confirm password
            </label>
            <div className="relative">
              <input
                id="reg-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (fieldErrors.confirmPassword)
                    setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                }}
                placeholder="Re-enter your password"
                className={`w-full px-3.5 py-2.5 pr-10 text-xs rounded-xl border bg-[var(--surface-solid)] text-[#17181B] dark:text-[#F5F5F7] focus:outline-hidden focus:ring-2 focus:ring-[#0066DD] transition-all ${
                  fieldErrors.confirmPassword
                    ? 'border-red-500 dark:border-red-600'
                    : 'border-[var(--border-subtle)]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                tabIndex={-1}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                {showConfirmPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {fieldErrors.confirmPassword && (
              <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl yille-btn-primary text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-opacity"
          >
            {submitting ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Creating Account...</span>
              </>
            ) : (
              <span>Create Account</span>
            )}
          </button>
        </form>
      )}

      {/* FORGOT PASSWORD FORM */}
      {authMode === 'forgot_password' && (
        <div className="space-y-4">
          {resetSuccess ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 text-xs text-blue-900 dark:text-blue-200 space-y-1.5 leading-relaxed">
                <div className="font-semibold flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Password Reset Instructions Sent</span>
                </div>
                <p className="text-[11px] text-blue-800 dark:text-blue-300">
                  If an account exists with <strong>{email}</strong>, we have sent a link to reset
                  your password. Please check your inbox and junk folder.
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleModeSwitch('login')}
                className="w-full py-2.5 px-4 rounded-xl yille-btn-secondary text-xs font-medium flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Sign In</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-medium text-[#17181B] dark:text-[#F5F5F7] mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
                  }}
                  placeholder="you@studio.com"
                  className={`w-full px-3.5 py-2.5 text-xs rounded-xl border bg-[var(--surface-solid)] text-[#17181B] dark:text-[#F5F5F7] focus:outline-hidden focus:ring-2 focus:ring-[#0066DD] transition-all ${
                    fieldErrors.email
                      ? 'border-red-500 dark:border-red-600'
                      : 'border-[var(--border-subtle)]'
                  }`}
                />
                {fieldErrors.email && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl yille-btn-primary text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-opacity"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending Instructions...</span>
                  </>
                ) : (
                  <span>Send Reset Instructions</span>
                )}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('login')}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sign In</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* SEPARATOR AND GOOGLE SIGN IN (for login and register) */}
      {authMode !== 'forgot_password' && (
        <div className="space-y-4 pt-1">
          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--border-subtle)]" />
            </div>
            <div className="relative flex justify-center text-[10px] uppercase tracking-wider text-zinc-400">
              <span className="bg-[var(--surface-solid)] px-3 font-medium">or continue with</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] hover:bg-[var(--surface-elevated)] text-[#17181B] dark:text-[#F5F5F7] text-xs font-semibold flex items-center justify-center gap-2.5 cursor-pointer transition-colors shadow-xs"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          {/* Mode Switch Footers */}
          <div className="pt-2 text-center text-xs text-zinc-500">
            {authMode === 'login' ? (
              <span>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => handleModeSwitch('register')}
                  className="font-semibold text-[#0066DD] hover:underline cursor-pointer"
                >
                  Sign up
                </button>
              </span>
            ) : (
              <span>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => handleModeSwitch('login')}
                  className="font-semibold text-[#0066DD] hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Footer navigation */}
      <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
        <a
          href={OFFICIAL_MARKETING_URL}
          className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 hover:text-[#17181B] dark:hover:text-[#F5F5F7] font-medium"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to website</span>
        </a>
        <span className="text-[11px] text-zinc-400">Early-access sign-in</span>
      </div>
    </div>
  );
}

export function EmailVerificationPendingScreen(props: {
  userEmail: string;
  onRefreshStatus: () => Promise<boolean>;
  onResendEmail: () => Promise<void>;
  onLogout: () => Promise<void>;
  themePreference: ThemePreference;
  onSetThemePreference: (theme: ThemePreference) => Promise<void>;
}) {
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const interval = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldown]);

  const handleCheckStatus = async () => {
    setChecking(true);
    setStatusMessage(null);
    try {
      const verified = await props.onRefreshStatus();
      if (!verified) {
        setStatusMessage({
          type: 'info',
          text: 'Email not verified yet. Please click the link sent to your inbox, then click Check Verification Status.',
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to check verification status.',
      });
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setResending(true);
    setStatusMessage(null);
    try {
      await props.onResendEmail();
      setCooldown(60);
      setStatusMessage({
        type: 'success',
        text: 'A fresh verification email has been sent. Please check your inbox and spam folder.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to resend verification email.',
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-6 md:p-12 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <header className="max-w-4xl w-full mx-auto flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <YilleWordmark size="lg" />
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-200/70 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 border border-[var(--border-subtle)]">
            Email Verification
          </span>
        </div>
        <button
          type="button"
          onClick={props.onLogout}
          className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
        >
          Sign out
        </button>
      </header>

      <main className="max-w-md w-full mx-auto my-auto py-12">
        <div className="yille-solid-card rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm border border-[var(--border-subtle)]">
          <div className="space-y-3 text-center">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#0066DD] flex items-center justify-center mx-auto border border-blue-200/60 dark:border-blue-900/60">
              <Mail className="w-6 h-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold text-[#17181B] dark:text-[#F5F5F7] font-display">
              Verify your email address
            </h1>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              We&apos;ve sent a verification link to{' '}
              <strong className="text-[#17181B] dark:text-[#F5F5F7] break-all">
                {props.userEmail}
              </strong>
              .
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs text-zinc-600 dark:text-zinc-400 space-y-2 leading-relaxed">
            <p>
              Please open the email from Yillee / Firebase and click the verification link to confirm
              your address.
            </p>
            <p className="text-[11px] text-zinc-500">
              Can&apos;t find it? Check your spam or promotions folder, or click below to resend.
            </p>
          </div>

          {statusMessage && (
            <div
              className={`p-3.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2 ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                  : statusMessage.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
                  : 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-900/60 text-blue-900 dark:text-blue-300'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">{statusMessage.text}</div>
            </div>
          )}

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleCheckStatus}
              disabled={checking}
              className="w-full py-2.5 px-4 rounded-xl yille-btn-primary text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              {checking ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Checking Status...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Check Verification Status</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleResend}
              disabled={resending || cooldown > 0}
              className="w-full py-2.5 px-4 rounded-xl yille-btn-secondary text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              {resending ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Sending Email...</span>
                </>
              ) : cooldown > 0 ? (
                <span>Resend verification email ({cooldown}s)</span>
              ) : (
                <>
                  <Mail className="w-3.5 h-3.5" />
                  <span>Resend Verification Email</span>
                </>
              )}
            </button>
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)] text-center text-xs text-zinc-500">
            Wrong email address?{' '}
            <button
              type="button"
              onClick={props.onLogout}
              className="font-semibold text-[#0066DD] hover:underline cursor-pointer"
            >
              Sign out and try another
            </button>
          </div>
        </div>
      </main>

      <footer className="max-w-4xl w-full mx-auto text-center text-xs text-zinc-500">
        Yillee — Built by Rainbyte Studio
      </footer>
    </div>
  );
}
