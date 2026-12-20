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

type AdminRoleTab = 'Admin' | 'Constituency Admin';

interface RoleFormState {
  step: 1 | 2;
  identifier: string;
  password: string;
  showPassword: boolean;
  challengeToken: string;
  maskedEmail: string;
  otpCode: string;
  otpNotice: string;
  cooldown: number;
  error: string;
  busy: boolean;
  resending: boolean;
}

function createEmptyRoleState(): RoleFormState {
  return {
    step: 1,
    identifier: '',
    password: '',
    showPassword: false,
    challengeToken: '',
    maskedEmail: '',
    otpCode: '',
    otpNotice: '',
    cooldown: 0,
    error: '',
    busy: false,
    resending: false,
  };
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
  const [role, setRole] = useState<AdminRoleTab>('Admin');
  const [constituency, setConstituency] = useState(() => constituencies[0]?.name || '');
  const [forms, setForms] = useState<Record<AdminRoleTab, RoleFormState>>({
    Admin: createEmptyRoleState(),
    'Constituency Admin': createEmptyRoleState(),
  });

  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const current = forms[role];

  const patchRole = (targetRole: AdminRoleTab, patch: Partial<RoleFormState>) => {
    setForms((prev) => ({
      ...prev,
      [targetRole]: {
        ...prev[targetRole],
        ...patch,
      },
    }));
  };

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
    const natCd = forms.Admin.cooldown;
    const constCd = forms['Constituency Admin'].cooldown;
    if (natCd <= 0 && constCd <= 0) return;
    const t = window.setTimeout(() => {
      setForms((prev) => ({
        Admin: prev.Admin.cooldown > 0 ? { ...prev.Admin, cooldown: Math.max(0, prev.Admin.cooldown - 1) } : prev.Admin,
        'Constituency Admin':
          prev['Constituency Admin'].cooldown > 0
            ? { ...prev['Constituency Admin'], cooldown: Math.max(0, prev['Constituency Admin'].cooldown - 1) }
            : prev['Constituency Admin'],
      }));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [forms.Admin.cooldown, forms['Constituency Admin'].cooldown]);

  useEffect(() => {
    if (current.step === 2) {
      window.setTimeout(() => otpInputRef.current?.focus(), 60);
    }
  }, [role, current.step]);

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeRole = role;
    const activeForm = forms[activeRole];
    if (activeForm.busy) return;

    patchRole(activeRole, { error: '', otpNotice: '' });
    if (onDismissRevocationNotice && revocationNotice) {
      onDismissRevocationNotice();
    }

    const cleanId = activeForm.identifier.trim();
    const activeConst = activeRole === 'Constituency Admin' ? constituency.trim() : '';
    if (!cleanId || !activeForm.password) {
      patchRole(activeRole, { error: 'Enter your username or email and password.' });
      return;
    }
    if (activeRole === 'Constituency Admin' && !activeConst) {
      patchRole(activeRole, { error: 'Select your assigned constituency.' });
      return;
    }

    patchRole(activeRole, { busy: true });
    try {
      const result = await fetchApiJson<{
        ok?: boolean;
        challengeToken?: string;
        maskedEmail?: string;
        message?: string;
        error?: string;
        retryAfterSeconds?: number;
      }>(
        '/api/auth/admin/login/start',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            role: activeRole,
            identifier: cleanId,
            password: activeForm.password,
            ...(activeRole === 'Constituency Admin' ? { constituency: activeConst } : {}),
          }),
        },
        { timeoutMs: 22_000, retries: 0 }
      );

      const data = result.data;
      if (result.ok && data?.ok && data.challengeToken) {
        patchRole(activeRole, {
          challengeToken: data.challengeToken,
          maskedEmail: data.maskedEmail || '',
          otpCode: '',
          otpNotice: data.message || 'Verification code sent to your registered email.',
          cooldown: 20,
          password: '',
          error: '',
          step: 2,
          busy: false,
        });
      } else {
        patchRole(activeRole, {
          error: data?.error || (result.status === 0 ? result.error || 'Could not reach the sign-in service.' : 'Invalid credentials.'),
          ...(result.status === 429 && data?.retryAfterSeconds
            ? { cooldown: Math.max(1, Number(data.retryAfterSeconds)) }
            : {}),
          busy: false,
        });
        if (result.status === 401) {
          onLogFailedLogin(
            cleanId,
            activeRole === 'Admin' ? 'National Admin' : `${activeConst} Admin`,
            `Failed admin sign-in attempt for ${cleanId}`,
            activeConst
          );
        }
      }
    } catch {
      patchRole(activeRole, { error: 'Could not reach the sign-in service.', busy: false });
    }
  };

  const handleResendCode = async () => {
    const activeRole = role;
    const activeForm = forms[activeRole];
    if (!activeForm.challengeToken || activeForm.cooldown > 0 || activeForm.resending) return;

    patchRole(activeRole, { error: '', otpNotice: '', resending: true });
    try {
      const result = await fetchApiJson<{
        ok?: boolean;
        message?: string;
        error?: string;
        retryAfterSeconds?: number;
      }>(
        '/api/auth/admin/login/resend',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ challengeToken: activeForm.challengeToken }),
        },
        { timeoutMs: 22_000, retries: 0 }
      );
      const data = result.data;
      if (result.ok && data?.ok) {
        patchRole(activeRole, {
          otpNotice: data.message || 'A new verification code was sent to your email.',
          cooldown: 20,
          resending: false,
        });
        otpInputRef.current?.focus();
      } else {
        patchRole(activeRole, {
          error: data?.error || 'Could not resend verification code.',
          ...(result.status === 401
            ? { step: 1, challengeToken: '', otpCode: '' }
            : data?.retryAfterSeconds
              ? { cooldown: Math.max(1, Number(data.retryAfterSeconds)) }
              : {}),
          resending: false,
        });
      }
    } catch {
      patchRole(activeRole, { error: 'Could not resend verification code.', resending: false });
    }
  };

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeRole = role;
    const activeForm = forms[activeRole];
    if (activeForm.busy) return;

    patchRole(activeRole, { error: '' });
    const cleanCode = activeForm.otpCode.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      patchRole(activeRole, { error: 'Enter the 6-digit verification code sent to your email.' });
      return;
    }

    patchRole(activeRole, { busy: true });
    try {
      const result = await fetchApiJson<{
        ok?: boolean;
        token?: string;
        user?: SystemUser;
        code?: string;
        error?: string;
        locked?: boolean;
      }>(
        '/api/auth/admin/login/verify',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeToken: activeForm.challengeToken,
            code: cleanCode,
          }),
        },
        { timeoutMs: 15_000, retries: 0 }
      );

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
        const mustRestart =
          data?.locked ||
          data?.code === 'CHALLENGE_EXPIRED' ||
          data?.code === 'CREDENTIALS_CHANGED' ||
          data?.code === 'ACCOUNT_REMOVED' ||
          data?.code === 'ACCOUNT_DISABLED';
        patchRole(activeRole, {
          error: data?.error || 'Invalid or expired verification code.',
          ...(mustRestart ? { step: 1, challengeToken: '', otpCode: '' } : {}),
          busy: false,
        });
      }
    } catch {
      patchRole(activeRole, { error: 'Could not verify sign-in code.', busy: false });
    }
  };

  const idPrefix = role === 'Admin' ? 'national-admin' : 'constituency-admin';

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
                {role === 'Admin' ? 'National Admin' : 'Constituency Admin'} · Step {current.step} of 2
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

          {/* Role Segmented Switcher — each tab keeps completely separate fields & steps */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl" role="tablist" aria-label="Administrator role">
            <button
              type="button"
              role="tab"
              aria-selected={role === 'Admin'}
              onClick={() => setRole('Admin')}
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
              onClick={() => setRole('Constituency Admin')}
              className={`min-h-[42px] px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                role === 'Constituency Admin'
                  ? 'bg-white text-forest shadow-sm'
                  : 'text-mu hover:text-ink'
              }`}
            >
              Constituency Admin
            </button>
          </div>

          {current.step === 1 && (
            <form key={`${role}-step1`} onSubmit={handleStep1Submit} className="space-y-4" autoComplete="off">
              {role === 'Constituency Admin' && (
                <div className="space-y-1.5">
                  <label htmlFor={`${idPrefix}-constituency`} className="text-xs font-semibold text-ink block">
                    Assigned Constituency
                  </label>
                  <select
                    id={`${idPrefix}-constituency`}
                    name={`${idPrefix}-constituency`}
                    value={constituency}
                    onChange={(e) => {
                      setConstituency(e.target.value);
                      patchRole('Constituency Admin', { error: '' });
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
                <label htmlFor={`${idPrefix}-identifier`} className="text-xs font-semibold text-ink block">
                  Username or Approved Email
                </label>
                <input
                  id={`${idPrefix}-identifier`}
                  name={`${idPrefix}-identifier`}
                  type="text"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={role === 'Admin' ? 'Enter admin username or email' : 'officer@email.com'}
                  value={current.identifier}
                  onChange={(e) => patchRole(role, { identifier: e.target.value, error: '' })}
                  className="w-full min-h-[44px] px-3 py-2.5 border border-bo rounded-xl text-sm text-ink focus:outline-none focus:border-forest"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor={`${idPrefix}-password`} className="text-xs font-semibold text-ink block">
                  Password
                </label>
                <div className="relative">
                  <input
                    id={`${idPrefix}-password`}
                    name={`${idPrefix}-password`}
                    type={current.showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Enter your password"
                    value={current.password}
                    onChange={(e) => patchRole(role, { password: e.target.value, error: '' })}
                    className="w-full min-h-[44px] pl-3 pr-11 py-2.5 border border-bo rounded-xl text-sm text-ink focus:outline-none focus:border-forest"
                  />
                  <button
                    type="button"
                    onClick={() => patchRole(role, { showPassword: !current.showPassword })}
                    aria-label={current.showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center text-mu hover:text-ink cursor-pointer"
                  >
                    {current.showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {current.error && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800 font-medium">
                  {current.error}
                </div>
              )}

              <button
                type="submit"
                disabled={current.busy}
                className="w-full min-h-[44px] bg-forest hover:bg-leaf disabled:opacity-60 text-white py-2.5 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>{current.busy ? 'Sending verification code…' : 'Continue & Send Code'}</span>
                {!current.busy && <ArrowRight className="w-4 h-4" />}
              </button>

              <p className="text-xs text-mu leading-relaxed text-center">
                Sign in with either role independently. A 6-digit email code completes sign-in.
              </p>
            </form>
          )}

          {current.step === 2 && (
            <form key={`${role}-step2`} onSubmit={handleStep2Submit} className="space-y-4">
              <div className="flex items-start gap-2.5 text-xs text-ink bg-slate-50 border border-bo rounded-xl px-3.5 py-3">
                <MailCheck className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold">Check your email inbox</p>
                  <p className="text-mu leading-relaxed">
                    {current.otpNotice || `We sent a 6-digit verification code to ${current.maskedEmail || 'your approved email'}.`}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor={`${idPrefix}-otp`} className="text-xs font-semibold text-ink block">
                  6-Digit Verification Code
                </label>
                <input
                  id={`${idPrefix}-otp`}
                  ref={otpInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  value={current.otpCode}
                  onChange={(e) =>
                    patchRole(role, {
                      otpCode: e.target.value.replace(/\D/g, '').slice(0, 6),
                      error: '',
                    })
                  }
                  className="w-full min-h-[52px] px-4 py-3 border border-bo rounded-xl text-2xl font-bold tracking-[0.28em] text-center font-mono tabular-nums text-ink focus:outline-none focus:border-forest"
                />
              </div>

              {current.error && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800 font-medium">
                  {current.error}
                </div>
              )}

              <button
                type="submit"
                disabled={current.busy || current.otpCode.length !== 6}
                className="w-full min-h-[44px] bg-forest hover:bg-leaf disabled:opacity-60 text-white py-2.5 px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
              >
                {current.busy ? 'Verifying…' : 'Verify & Sign In'}
              </button>

              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    patchRole(role, {
                      step: 1,
                      challengeToken: '',
                      otpCode: '',
                      otpNotice: '',
                      error: '',
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-mu hover:text-ink font-semibold min-h-[40px] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={current.cooldown > 0 || current.resending}
                  onClick={() => void handleResendCode()}
                  className="text-forest hover:underline disabled:text-mu disabled:no-underline font-semibold min-h-[40px] tabular-nums cursor-pointer"
                >
                  {current.resending
                    ? 'Sending…'
                    : current.cooldown > 0
                      ? `Resend code in ${current.cooldown}s`
                      : 'Resend code'}
                </button>
              </div>
            </form>
          )}

          {/* Subtle Footer */}
          <div className="pt-3 border-t border-bo space-y-2 text-center">
            <p className="text-[11px] text-mu leading-relaxed">
              Authorized administrators only.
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
