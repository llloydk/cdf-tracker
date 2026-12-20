import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, User } from 'lucide-react';
import { CitizenAccount } from '../types';
import {
  signInCitizenWithFirebase,
  translateFirebaseCitizenError,
} from '../lib/citizenFirebaseAuth';

interface CitizenLoginModalProps {
  onClose: () => void;
  onLoginSuccess: (
    account: CitizenAccount,
    token: string,
    methodDescription: string,
    uid?: string
  ) => void;
  onLogFailedLogin: (identifier: string, name: string) => void;
}

export const CitizenLoginModal: React.FC<CitizenLoginModalProps> = ({
  onClose,
  onLoginSuccess,
  onLogFailedLogin,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [autofillLocked, setAutofillLocked] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setIdentifier('');
    setPassword('');
    setAutofillLocked(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      setError('Enter your email or username and password.');
      return;
    }

    setBusy(true);
    try {
      const result = await signInCitizenWithFirebase(cleanId, password);
      onLoginSuccess(
        result.account,
        result.idToken,
        'Citizen signed in with email or username and password',
        result.uid
      );
    } catch (err) {
      const friendly = translateFirebaseCitizenError(err);
      setError(friendly);
      onLogFailedLogin(cleanId, 'Citizen');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Citizen Sign In"
    >
      <div className="bg-white border border-bo w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-2xl shadow-2xl animate-modal-panel">
        <div className="px-5 py-4 border-b border-bo flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <User className="w-5 h-5 text-forest shrink-0" />
            <h3 className="font-serif font-bold text-base text-ink truncate">
              Citizen Sign In
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close citizen sign in dialog"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-mu hover:text-ink hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} autoComplete="off" className="p-5 space-y-4">
          <p className="text-xs text-mu leading-relaxed">
            Sign in with the email or username and password you used when creating your account.
          </p>

          <div className="space-y-1.5">
            <label htmlFor="citizen-signin-id" className="text-xs font-semibold text-ink block">
              Email or Username
            </label>
            <input
              id="citizen-signin-id"
              name="cdf-citizen-signin-id"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              readOnly={autofillLocked}
              onFocus={() => setAutofillLocked(false)}
              onPointerDown={() => setAutofillLocked(false)}
              placeholder="e.g. mary@example.com or mary_mwansa"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                setError('');
              }}
              className="w-full min-h-[44px] px-3 py-2.5 border border-bo rounded-xl text-sm text-ink placeholder:text-slate-400 focus:outline-none focus:border-forest"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="citizen-signin-pw" className="text-xs font-semibold text-ink block">
              Password
            </label>
            <div className="relative">
              <input
                id="citizen-signin-pw"
                name="cdf-citizen-signin-pw"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                readOnly={autofillLocked}
                onFocus={() => setAutofillLocked(false)}
                onPointerDown={() => setAutofillLocked(false)}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                className="w-full min-h-[44px] pl-3 pr-11 py-2.5 border border-bo rounded-xl text-sm text-ink placeholder:text-slate-400 focus:outline-none focus:border-forest"
              />
              <button
                type="button"
                onClick={() => {
                  setAutofillLocked(false);
                  setShowPassword((prev) => !prev);
                }}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center text-mu hover:text-ink cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800 font-medium leading-relaxed"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] bg-forest hover:bg-leaf disabled:opacity-60 text-white py-2.5 px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
          >
            {busy ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
};
