import React, { useState, useEffect } from 'react';
import { Shield, Eye, EyeOff, Lock, KeyRound } from 'lucide-react';
import { ConstituencyInfo } from '../constituencies';
import { SystemUser } from '../types';
import { fetchApiJson } from '../lib/apiBase';

interface AdminLoginModalProps {
  constituencies: ConstituencyInfo[];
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
  onClose,
  onLoginSuccess,
  onLogFailedLogin,
  onSwitchToCitizenLogin,
}) => {
  const [loginMode, setLoginMode] = useState<'national' | 'constituency'>('national');
  const [bootstrapAllowed, setBootstrapAllowed] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);

  // First-run Admin Setup state (only shown when no admin is configured yet)
  const [setupName, setSetupName] = useState('System Administrator');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);

  // Standard National Officer sign-in state
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [nationalBusy, setNationalBusy] = useState(false);

  // Constituency Admin OTP sign-in state
  const [selectedLoginConst, setSelectedLoginConst] = useState(() => constituencies[0]?.name || '');
  const [constEmailInput, setConstEmailInput] = useState('');
  const [constOtpInput, setConstOtpInput] = useState('');
  const [constOtpSent, setConstOtpSent] = useState(false);
  const [constLoginError, setConstLoginError] = useState('');
  const [constOtpNotice, setConstOtpNotice] = useState('');
  const [constSendingOtp, setConstSendingOtp] = useState(false);
  const [constVerifyingOtp, setConstVerifyingOtp] = useState(false);

  useEffect(() => {
    if (!selectedLoginConst && constituencies.length > 0) {
      setSelectedLoginConst(constituencies[0].name);
    }
  }, [constituencies, selectedLoginConst]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const checkAuthStatus = async () => {
    setCheckingStatus(true);
    setLoginError('');
    const result = await fetchApiJson<{ ok?: boolean; bootstrapAllowed?: boolean }>(
      '/api/auth/status',
      { method: 'GET' },
      { retries: 1, timeoutMs: 12_000 }
    );
    if (result.ok && result.data?.ok) {
      setBootstrapAllowed(Boolean(result.data.bootstrapAllowed));
    } else {
      setLoginError(result.error || 'Unable to reach sign-in service. Please try again.');
    }
    setCheckingStatus(false);
  };

  useEffect(() => {
    void checkAuthStatus();
  }, []);

  const handleFirstRunSetup = async () => {
    setLoginError('');
    const cleanUsername = setupUsername.trim();
    const cleanName = setupName.trim() || 'System Administrator';
    if (!/^[a-z0-9._-]{3,40}$/i.test(cleanUsername)) {
      setLoginError('Choose a username between 3 and 40 characters (letters, numbers, dot, dash, underscore).');
      return;
    }
    if (setupPassword.length < 10 || !/[A-Za-z]/.test(setupPassword) || !/\d/.test(setupPassword)) {
      setLoginError('Password must be at least 10 characters and include both letters and numbers.');
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setLoginError('Passwords do not match.');
      return;
    }

    setSetupBusy(true);
    try {
      const result = await fetchApiJson<any>('/api/auth/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanUsername,
          name: cleanName,
          password: setupPassword,
        }),
      });
      const data = result.data;
      if (!result.ok || !data?.ok || !data?.token || !data?.user) {
        setLoginError(result.error || data?.error || 'Could not complete administrator setup.');
        return;
      }
      setBootstrapAllowed(false);
      onLoginSuccess(
        data.user as SystemUser,
        String(data.token),
        'Initialized administrator credentials and signed in',
        `${data.user.name} (${data.user.role})`,
        ''
      );
    } finally {
      setSetupBusy(false);
    }
  };

  const handleNationalLogin = async () => {
    setLoginError('');
    const cleanUsername = usernameInput.trim();
    if (!cleanUsername || !passwordInput) {
      setLoginError('Please enter both username and password.');
      return;
    }

    setNationalBusy(true);
    try {
      const result = await fetchApiJson<any>('/api/auth/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanUsername,
          password: passwordInput,
        }),
      });
      const data = result.data;
      if (result.ok && data?.ok && data?.token && data?.user) {
        const systemUser = data.user as SystemUser;
        onLoginSuccess(
          systemUser,
          String(data.token),
          systemUser.constituency
            ? `Signed in as ${systemUser.constituency} constituency admin`
            : 'Signed in to the admin portal',
          `${systemUser.name} (${systemUser.role})`,
          systemUser.constituency || ''
        );
      } else {
        setLoginError(result.error || data?.error || 'Incorrect credentials. Access restricted.');
        if (result.status === 401) {
          onLogFailedLogin(
            cleanUsername.toLowerCase(),
            cleanUsername,
            `Failed admin sign-in attempt for username "${cleanUsername}"`,
            ''
          );
        }
      }
    } finally {
      setNationalBusy(false);
    }
  };

  const handleSendConstOtp = async () => {
    setConstLoginError('');
    setConstOtpNotice('');
    const cleanEmail = constEmailInput.trim().toLowerCase();
    const targetConst = selectedLoginConst || constituencies[0]?.name || '';
    if (!targetConst) {
      setConstLoginError('Constituency list is still loading. Please try again.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setConstLoginError('Please enter a valid registered email address.');
      return;
    }

    setConstSendingOtp(true);
    try {
      const result = await fetchApiJson<any>('/api/auth/admin/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          constituency: targetConst,
        }),
      });
      const data = result.data;
      if (!result.ok || !data?.ok) {
        setConstLoginError(result.error || data?.error || 'Could not dispatch verification code right now.');
        return;
      }
      setConstOtpSent(true);
      setConstOtpNotice(data.message || 'Verification code sent to your registered email address.');
    } finally {
      setConstSendingOtp(false);
    }
  };

  const handleVerifyConstOtp = async () => {
    setConstLoginError('');
    const cleanEmail = constEmailInput.trim().toLowerCase();
    const cleanOtp = constOtpInput.replace(/\D/g, '').trim();
    const targetConst = selectedLoginConst || constituencies[0]?.name || '';
    if (cleanOtp.length !== 6) {
      setConstLoginError('Enter the 6-digit verification code from your email.');
      return;
    }

    setConstVerifyingOtp(true);
    try {
      const result = await fetchApiJson<any>('/api/auth/admin/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          constituency: targetConst,
          code: cleanOtp,
        }),
      });
      const data = result.data;
      if (result.ok && data?.ok && data?.token && data?.user) {
        const systemUser = data.user as SystemUser;
        onLoginSuccess(
          systemUser,
          String(data.token),
          `Signed in as ${targetConst} constituency admin`,
          `${systemUser.name} (${systemUser.role})`,
          targetConst
        );
      } else {
        setConstLoginError(result.error || data?.error || 'Invalid or expired verification code.');
        if (result.status === 401) {
          onLogFailedLogin(
            cleanEmail,
            `${targetConst} Local Admin`,
            `Failed constituency admin sign-in (invalid verification code)`,
            targetConst
          );
        }
      }
    } finally {
      setConstVerifyingOtp(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Tracker Secure Access"
    >
      <div className="bg-white w-full max-w-sm rounded-2xl p-6 shadow-2xl relative space-y-4 animate-modal-panel">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 text-mu hover:text-ink text-lg font-bold cursor-pointer"
        >
          ✕
        </button>
        <div className="text-center space-y-1">
          <Shield className="w-8 h-8 text-forest mx-auto" />
          <h3 className="font-serif font-bold text-lg text-forest">Tracker Secure Access</h3>
          <p className="text-xs text-mu">
            Authorized staff and constituency administrator sign-in.
          </p>
        </div>

        <div className="flex border border-bo rounded-xl overflow-hidden text-xs font-semibold">
          <button
            type="button"
            onClick={() => { setLoginMode('national'); setLoginError(''); }}
            className={`flex-1 py-2 text-center transition-all cursor-pointer ${loginMode === 'national' ? 'bg-forest text-white' : 'bg-bg text-mu'}`}
          >
            Password Sign-In
          </button>
          <button
            type="button"
            onClick={() => { setLoginMode('constituency'); setConstLoginError(''); }}
            className={`flex-1 py-2 text-center transition-all cursor-pointer ${loginMode === 'constituency' ? 'bg-forest text-white' : 'bg-bg text-mu'}`}
          >
            Email Code
          </button>
        </div>

        {loginMode === 'national' ? (
          checkingStatus ? (
            <div className="py-6 text-center text-xs text-mu">Loading…</div>
          ) : bootstrapAllowed ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleFirstRunSetup();
              }}
              className="space-y-3"
            >
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-950 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  First-Time Administrator Setup
                </div>
                <p>
                  No administrator password is configured yet. Create your private credentials below — this setup locks permanently once saved.
                </p>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-mu font-semibold block">Display Name</label>
                <input
                  type="text"
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  placeholder="Full name or title"
                  className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-mu font-semibold block">Choose Admin Username</label>
                <input
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Minimum 3 characters"
                  value={setupUsername}
                  onChange={(e) => setSetupUsername(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-mu font-semibold block">Strong Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="10+ chars with letters & numbers"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 -translate-y-1/2 right-3 text-mu hover:text-ink cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-mu font-semibold block">Confirm Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Repeat strong password"
                  value={setupConfirmPassword}
                  onChange={(e) => setSetupConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
                />
              </div>

              {loginError && <div className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg font-medium">{loginError}</div>}

              <button
                type="submit"
                disabled={setupBusy}
                className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl text-xs shadow cursor-pointer transition-colors"
              >
                {setupBusy ? 'Saving…' : 'Create Administrator Account'}
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleNationalLogin();
              }}
              className="space-y-3.5"
            >
              <div className="space-y-1">
                <label className="text-xs text-mu font-semibold block">Officer Username</label>
                <input
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Enter your assigned username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-mu font-semibold block">Secret Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••••"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 -translate-y-1/2 right-3 text-mu hover:text-ink cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {loginError && (
                <div className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg font-medium flex items-center justify-between gap-2">
                  <span>{loginError}</span>
                  <button
                    type="button"
                    onClick={() => void checkAuthStatus()}
                    className="shrink-0 underline font-semibold text-red-700 hover:text-red-900 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={nationalBusy}
                className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl text-xs shadow cursor-pointer transition-colors flex items-center justify-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                {nationalBusy ? 'Signing in…' : 'Confirm Identity & Session'}
              </button>
            </form>
          )
        ) : (
          <div className="space-y-3.5">
            {!constOtpSent ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendConstOtp();
                }}
                className="space-y-3.5"
              >
                <div className="space-y-1">
                  <label className="text-xs text-mu font-semibold block">Your Constituency</label>
                  <select
                    value={selectedLoginConst}
                    onChange={(e) => setSelectedLoginConst(e.target.value)}
                    className="w-full px-3 py-2 border border-bo rounded-xl text-sm bg-white focus:outline-none focus:border-forest"
                  >
                    {constituencies.map((c) => (
                      <option key={c.name} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-mu font-semibold block">Approved Admin Email</label>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Enter your approved email"
                    value={constEmailInput}
                    onChange={(e) => setConstEmailInput(e.target.value)}
                    className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
                  />
                </div>

                {constLoginError && <div className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg font-medium">{constLoginError}</div>}

                <button
                  type="submit"
                  disabled={constSendingOtp}
                  className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl text-xs shadow cursor-pointer transition-colors"
                >
                  {constSendingOtp ? 'Dispatching Secure Code…' : 'Send One-Time Login Code'}
                </button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleVerifyConstOtp();
                }}
                className="space-y-3.5"
              >
                <p className="text-xs text-mu text-center">
                  Enter the 6-digit single-use code delivered to your email inbox.
                </p>
                {constOtpNotice && (
                  <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg font-medium text-center">
                    {constOtpNotice}
                  </div>
                )}
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  value={constOtpInput}
                  onChange={(e) => setConstOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="px-4 py-2 border border-bo rounded-xl text-xl font-bold tracking-widest text-center w-full focus:outline-none focus:border-forest"
                />

                {constLoginError && <div className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg font-medium">{constLoginError}</div>}

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => { setConstOtpSent(false); setConstOtpInput(''); setConstLoginError(''); }}
                    className="flex-1 bg-white border border-bo text-ink py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={constVerifyingOtp}
                    className="flex-1 bg-forest hover:bg-leaf disabled:opacity-60 text-white py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    {constVerifyingOtp ? 'Verifying…' : 'Verify & Login'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {onSwitchToCitizenLogin && (
          <div className="pt-3 border-t border-bo text-center">
            <button
              type="button"
              data-testid="switch-to-citizen-login-btn"
              onClick={onSwitchToCitizenLogin}
              className="text-xs font-semibold text-forest hover:underline cursor-pointer"
            >
              Citizen Account? Log in to My Dashboard →
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
