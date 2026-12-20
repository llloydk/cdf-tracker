import React, { useState, useEffect, useRef } from 'react';
import { Shield, Eye, EyeOff, MailCheck, AlertCircle, ArrowLeft, ArrowRight } from 'lucide-react';
import { ConstituencyInfo } from '../constituencies';
import { SystemUser } from '../types';
import { fetchApiJson } from '../lib/apiBase';

export interface SessionRevocationNotice {
  code: string;
  message: string;
}

interface AdminLoginModalProps {
  constituencies: ConstituencyInfo[];
  revocationNotice?: SessionRevocationNotice | null;
  onDismissRevocationNotice?: () => void;
  onClose: () => void;
  onLoginSuccess: (
    user: SystemUser,
    token: string,
    auditDescription: string,
    actorOverride: string,
    constituency: string
  ) => void;
  onLogFailedLogin: (targetId: string, targetName: string, description: string, constituency: string) => void;
  onSwitchToCitizenLogin?: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  constituencies,
  revocationNotice,
  onDismissRevocationNotice,
  onClose,
  onLoginSuccess,
  onLogFailedLogin,
  onSwitchToCitizenLogin,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [role, setRole] = useState<'Admin' | 'Constituency Admin'>('Admin');
  const [constituency, setConstituency] = useState(() => constituencies[0]?.name || '');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [challengeToken, setChallengeToken] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpNotice, setOtpNotice] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);

  const otpInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!constituency && constituencies.length > 0) {
      setConstituency(constituencies[0].name);
    }
  }, [constituencies, constituency]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (step === 2) {
      window.setTimeout(() => otpInputRef.current?.focus(), 60);
    }
  }, [step]);

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOtpNotice('');
    if (onDismissRevocationNotice && revocationNotice) {
      onDismissRevocationNotice();
    }

    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      setError('Enter your username or email and password.');
      return;
    }
    if (role === 'Constituency Admin' && !constituency.trim()) {
      setError('Select your assigned constituency.');
      return;
    }

    setBusy(true);
    try {
      const result = await fetchApiJson<{
        ok?: boolean;
        challengeToken?: string;
        maskedEmail?: string;
        message?: string;
        error?: string;
        retryAfterSeconds?: number;
      }>('/api/auth/admin/login/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role,
          identifier: cleanId,
          password,
          ...(role === 'Constituency Admin' ? { constituency: constituency.trim() } : {}),
        }),
      });

      const data = result.data;
      if (result.ok && data?.ok && data.challengeToken) {
        setChallengeToken(data.challengeToken);
        setMaskedEmail(data.maskedEmail || '');
        setOtpCode('');
        setOtpNotice(data.message || 'Verification code sent to your registered email.');
        setCooldown(30);
        setPassword('');
        setStep(2);
      } else {
        setError(data?.error || result.error || 'Could not verify credentials.');
        if (result.status === 429 && data?.retryAfterSeconds) {
          setCooldown(Math.max(1, Number(data.retryAfterSeconds)));
        }
        if (result.status === 401) {
          onLogFailedLogin(
            cleanId,
            role === 'Admin' ? 'National Admin' : `${constituency} Admin`,
            `Failed admin credential check for ${cleanId}`,
            role === 'Constituency Admin' ? constituency : ''
          );
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendCode = async () => {
    if (!challengeToken || cooldown > 0 || resending) return;
    setError('');
    setOtpNotice('');
    setResending(true);
    try {
      const result = await fetchApiJson<{
        ok?: boolean;
        message?: string;
        error?: string;
        retryAfterSeconds?: number;
      }>('/api/auth/admin/login/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeToken }),
      });
      const data = result.data;
      if (result.ok && data?.ok) {
        setOtpNotice(data.message || 'A new verification code was sent to your email.');
        setCooldown(30);
        otpInputRef.current?.focus();
      } else {
        setError(data?.error || result.error || 'Could not resend verification code.');
        if (result.status === 401) {
          setStep(1);
          setChallengeToken('');
          setOtpCode('');
        } else if (data?.retryAfterSeconds) {
          setCooldown(Math.max(1, Number(data.retryAfterSeconds)));
        }
      }
    } finally {
      setResending(false);
    }
  };

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanCode = otpCode.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setBusy(true);
    try {
      const result = await fetchApiJson<{
        ok?: boolean;
        token?: string;
        user?: SystemUser;
        code?: string;
        error?: string;
        locked?: boolean;
      }>('/api/auth/admin/login/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeToken,
          code: cleanCode,
        }),
      });

      const data = result.data;
      if (result.ok && data?.ok && data.token && data.user) {
        const signedInUser = data.user;
        onLoginSuccess(
          signedInUser,
          data.token,
          signedInUser.role === 'Admin'
            ? 'National Administrator signed in with credentials and email code'
            : `Constituency Admin (${signedInUser.constituency || constituency}) signed in with credentials and email code`,
          `${signedInUser.name} (${signedInUser.role})`,
          signedInUser.constituency || ''
        );
      } else {
        setError(data?.error || result.error || 'Incorrect or expired verification code.');
        if (
          data?.locked ||
          data?.code === 'CHALLENGE_EXPIRED' ||
          data?.code === 'CREDENTIALS_CHANGED' ||
          data?.code === 'ACCOUNT_REMOVED' ||
          data?.code === 'ACCOUNT_DISABLED'
        ) {
          setStep(1);
          setChallengeToken('');
          setOtpCode('');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Administrator Sign In"
    >
      <div className="bg-white border border-bo w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl shadow-2xl animate-modal-panel">
        {/* Compact Header */}
        <div className="px-5 py-4 border-b border-bo flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-5 h-5 text-forest shrink-0" />
            <div className="min-w-0">
              <h3 className="font-serif font-bold text-base text-ink leading-tight truncate">
                Administrator Sign In
              </h3>
              <p className="text-xs text-mu leading-snug">
                Step {step} of 2 · {step === 1 ? 'Verify preloaded credentials' : 'Verify email code'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-mu hover:text-ink hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-4">
          {revocationNotice && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-900 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  {revocationNotice.code === 'ACCOUNT_DISABLED'
                    ? 'Account disabled'
                    : revocationNotice.code === 'ACCOUNT_REMOVED'
                      ? 'Account removed'
                      : 'Please sign in again'}
                </p>
                <p className="leading-relaxed">{revocationNotice.message}</p>
              </div>
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleStep1Submit} className="space-y-4">
              {/* Role Segmented Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl" role="tablist" aria-label="Administrator role">
                <button
                  type="button"
                  role="tab"
                  aria-selected={role === 'Admin'}
                  onClick={() => {
                    setRole('Admin');
                    setError('');
                  }}
                  className={`min-h-[42px] px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    role === 'Admin'
                      ? 'bg-white text-forest shadow-sm'
                      : 'text-mu hover:text-ink'
                  }`}
                >
                  National Admin
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={role === 'Constituency Admin'}
                  onClick={() => {
                    setRole('Constituency Admin');
                    setError('');
                  }}
                  className={`min-h-[42px] px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    role === 'Constituency Admin'
                      ? 'bg-white text-forest shadow-sm'
                      : 'text-mu hover:text-ink'
                  }`}
                >
                  Constituency Admin
                </button>
              </div>

              {role === 'Constituency Admin' && (
                <div className="space-y-1.5">
                  <label htmlFor="admin-constituency" className="text-xs font-semibold text-ink block">
                    Assigned Constituency
                  </label>
                  <select
                    id="admin-constituency"
                    value={constituency}
                    onChange={(e) => {
                      setConstituency(e.target.value);
                      setError('');
                    }}
                    className="w-full min-h-[44px] px-3 py-2.5 border border-bo rounded-xl text-sm bg-white text-ink focus:outline-none focus:border-forest"
                  >
                    {constituencies.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="admin-identifier" className="text-xs font-semibold text-ink block">
                  Username or Approved Email
                </label>
                <input
                  id="admin-identifier"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={role === 'Admin' ? 'Enter admin username or email' : 'officer@council.gov.zm'}
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setError('');
                  }}
                  className="w-full min-h-[44px] px-3 py-2.5 border border-bo rounded-xl text-sm text-ink focus:outline-none focus:border-forest"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="text-xs font-semibold text-ink block">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError('');
                    }}
                    className="w-full min-h-[44px] pl-3 pr-11 py-2.5 border border-bo rounded-xl text-sm text-ink focus:outline-none focus:border-forest"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center text-mu hover:text-ink cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800 font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] bg-forest hover:bg-leaf disabled:opacity-60 text-white py-2.5 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>{busy ? 'Checking & sending code…' : 'Continue & Send Code'}</span>
                {!busy && <ArrowRight className="w-4 h-4" />}
              </button>

              <p className="text-xs text-mu leading-relaxed text-center">
                A 6-digit verification code is always required after checking your credentials.
              </p>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleStep2Submit} className="space-y-4">
              <div className="flex items-start gap-2.5 text-xs text-ink bg-slate-50 border border-bo rounded-xl px-3.5 py-3">
                <MailCheck className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold">Check your email inbox</p>
                  <p className="text-mu leading-relaxed">
                    {otpNotice || `We sent a 6-digit verification code to ${maskedEmail || 'your approved email'}.`}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-otp" className="text-xs font-semibold text-ink block">
                  6-Digit Verification Code
                </label>
                <input
                  id="admin-otp"
                  ref={otpInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setError('');
                  }}
                  className="w-full min-h-[52px] px-4 py-3 border border-bo rounded-xl text-2xl font-bold tracking-[0.28em] text-center font-mono tabular-nums text-ink focus:outline-none focus:border-forest"
                />
              </div>

              {error && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800 font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || otpCode.length !== 6}
                className="w-full min-h-[44px] bg-forest hover:bg-leaf disabled:opacity-60 text-white py-2.5 px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
              >
                {busy ? 'Verifying…' : 'Verify & Sign In'}
              </button>

              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setChallengeToken('');
                    setOtpCode('');
                    setOtpNotice('');
                    setError('');
                  }}
                  className="inline-flex items-center gap-1.5 text-mu hover:text-ink font-semibold min-h-[40px] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || resending}
                  onClick={() => void handleResendCode()}
                  className="text-forest hover:underline disabled:text-mu disabled:no-underline font-semibold min-h-[40px] tabular-nums cursor-pointer"
                >
                  {resending ? 'Sending…' : cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}

          {/* Subtle Footer */}
          <div className="pt-3 border-t border-bo space-y-2 text-center">
            <p className="text-[11px] text-mu leading-relaxed">
              Administrator accounts and passwords are managed centrally on the server.
            </p>
            {onSwitchToCitizenLogin && (
              <button
                type="button"
                onClick={onSwitchToCitizenLogin}
                className="text-xs font-semibold text-forest hover:underline cursor-pointer min-h-[36px]"
              >
                Citizen account? Sign in here
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
