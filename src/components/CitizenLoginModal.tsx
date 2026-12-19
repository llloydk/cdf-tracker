import React, { useState, useEffect } from 'react';
import { CitizenAccount } from '../types';
import { API_BASE_URL } from '../lib/apiBase';

interface CitizenLoginModalProps {
  onClose: () => void;
  onLoginSuccess: (account: CitizenAccount, token: string, methodDescription: string) => void;
  onLogFailedLogin: (email: string, name: string) => void;
}

export const CitizenLoginModal: React.FC<CitizenLoginModalProps> = ({
  onClose,
  onLoginSuccess,
  onLogFailedLogin,
}) => {
  const [stage, setStage] = useState<'lookup' | 'password' | 'otp'>('lookup');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [error, setError] = useState('');
  const [otpNotice, setOtpNotice] = useState('');
  const [accountDisplayName, setAccountDisplayName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleLookup = async () => {
    setError('');
    setOtpNotice('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter the email address you registered with.');
      return;
    }
    setUsername('');
    setPassword('');
    setOtpInput('');
    setAccountDisplayName('');
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/citizen/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Could not verify account status right now.');
        return;
      }
      if (!data.exists) {
        setError('No account found for that email. Use the signup flow to register first.');
        return;
      }

      setAccountDisplayName(String(data.name || 'Citizen'));

      if (data.loginMethod === 'password') {
        setStage('password');
      } else {
        const otpRes = await fetch(`${API_BASE_URL}/api/auth/citizen/otp/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail }),
        });
        const otpData = await otpRes.json();
        if (!otpRes.ok || !otpData?.ok) {
          setError(otpData?.error || 'Could not send login code right now.');
          return;
        }
        setOtpNotice(otpData.message || 'A login verification code was sent to your email.');
        setStage('otp');
      }
    } catch {
      setError('Could not reach the authentication server — please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async () => {
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (!username.trim() || !password) {
      setError('Enter both your username and password.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/citizen/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          username: username.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.ok && data?.token && data?.account) {
        onLoginSuccess(
          data.account as CitizenAccount,
          String(data.token),
          'Citizen signed in with server-verified password'
        );
      } else {
        setError(data?.error || 'Incorrect username or password.');
        onLogFailedLogin(cleanEmail, accountDisplayName || 'Citizen');
      }
    } catch {
      setError('Could not reach the authentication server.');
    } finally {
      setBusy(false);
    }
  };

  const handleOtpSubmit = async () => {
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = otpInput.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      setError('Enter the 6-digit verification code from your email.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/citizen/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          code: cleanCode,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.ok && data?.token && data?.account) {
        onLoginSuccess(
          data.account as CitizenAccount,
          String(data.token),
          'Citizen signed in with server-verified email code'
        );
      } else {
        setError(data?.error || 'Incorrect or expired verification code.');
      }
    } catch {
      setError('Could not reach the authentication server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Citizen Log In"
    >
      <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden animate-modal-panel">
        <div className="p-5 border-b border-bo flex items-center justify-between">
          <h3 className="font-serif font-bold text-lg">Citizen Log In</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close citizen log in dialog"
            className="text-mu hover:text-ink text-lg leading-none cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-4">
          {stage === 'lookup' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleLookup();
              }}
              className="space-y-4"
            >
              <p className="text-xs text-mu">
                Enter the email you registered with. Premium citizens sign in with their password; free citizens receive a single-use email code.
              </p>
              <div className="space-y-1">
                <label className="text-xs text-mu font-semibold block">Email Address</label>
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setUsername('');
                    setPassword('');
                    setAccountDisplayName('');
                    setError('');
                  }}
                  className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              {error && <div className="text-xs text-red-600 bg-red-50 p-3 rounded-lg font-medium">{error}</div>}
              <button
                type="submit"
                disabled={busy}
                className="w-full bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors"
              >
                {busy ? 'Checking…' : 'Continue'}
              </button>
            </form>
          )}

          {stage === 'password' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handlePasswordSubmit();
              }}
              className="space-y-4"
            >
              <p className="text-xs text-mu">
                Welcome back, <strong>{accountDisplayName}</strong> — enter your username and password to continue.
              </p>
              <div className="space-y-1">
                <label className="text-xs text-mu font-semibold block">Username</label>
                <input
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Enter your username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-mu font-semibold block">Password</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              {error && <div className="text-xs text-red-600 bg-red-50 p-3 rounded-lg font-medium">{error}</div>}
              <button
                type="submit"
                disabled={busy}
                className="w-full bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors"
              >
                {busy ? 'Verifying…' : 'Log In'}
              </button>
            </form>
          )}

          {stage === 'otp' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleOtpSubmit();
              }}
              className="space-y-4"
            >
              <p className="text-xs text-mu text-center">
                Enter the 6-digit single-use verification code sent to your email.
              </p>
              {otpNotice && (
                <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg font-medium text-center">
                  {otpNotice}
                </div>
              )}
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="px-4 py-3 border border-bo rounded-xl text-2xl font-bold tracking-widest text-center w-full focus:outline-none focus:border-sky-500"
              />
              {error && <div className="text-xs text-red-600 bg-red-50 p-3 rounded-lg font-medium">{error}</div>}
              <button
                type="submit"
                disabled={busy}
                className="w-full bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors"
              >
                {busy ? 'Verifying…' : 'Verify Code & Log In'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
