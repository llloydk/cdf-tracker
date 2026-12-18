import React, { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CitizenAccount } from '../types';
import { hashPassword } from '../utils';
import { sendOtpEmailDetailed } from '../lib/emailService';

interface CitizenLoginModalProps {
  onClose: () => void;
  onLoginSuccess: (account: CitizenAccount, methodDescription: string) => void;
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
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [error, setError] = useState('');
  const [otpNotice, setOtpNotice] = useState('');
  const [foundAccount, setFoundAccount] = useState<CitizenAccount | null>(null);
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
    setGeneratedOtp('');
    setFoundAccount(null);
    setBusy(true);
    try {
      const snap = await getDoc(doc(db, 'citizens', cleanEmail));
      if (!snap.exists()) {
        setError('No account found for that email. Use the signup flow above to register first.');
        return;
      }
      const account = snap.data() as CitizenAccount;
      setFoundAccount(account);

      if (account.premium && account.passwordHash) {
        setStage('password');
      } else {
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        setGeneratedOtp(otp);
        const emailRes = await sendOtpEmailDetailed({
          toEmail: account.email,
          toName: account.name,
          otp,
          purpose: 'Citizen Login',
        });
        if (emailRes.ok) {
          setOtpNotice(`📧 A login verification code was sent to ${account.email} (${emailRes.provider}). Check your inbox or spam folder.`);
        } else {
          setOtpNotice(
            `🔑 Simulation OTP code for ${account.email}: ${otp} (${emailRes.error || 'email relay unavailable'})`
          );
        }
        setStage('otp');
      }
    } catch (err) {
      console.error(err);
      setError('Could not reach the database — please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async () => {
    setError('');
    if (!foundAccount) return;
    if (!username.trim() || !password) {
      setError('Enter both your username and password.');
      return;
    }
    const inputHash = await hashPassword(password);
    const usernameMatches = username.trim().toLowerCase() === foundAccount.username.toLowerCase();
    const passwordMatches = inputHash === foundAccount.passwordHash;
    if (usernameMatches && passwordMatches) {
      onLoginSuccess(foundAccount, 'Citizen signed in with username & password');
    } else {
      setError('Incorrect username or password.');
      onLogFailedLogin(foundAccount.email, foundAccount.name);
    }
  };

  const handleOtpSubmit = () => {
    setError('');
    if (!foundAccount) return;
    if (otpInput.trim() === generatedOtp) {
      onLoginSuccess(foundAccount, 'Citizen signed in with email verification code');
    } else {
      setError('Incorrect verification code.');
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
          <h3 className="font-serif font-bold text-lg">👤 Citizen Log In</h3>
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
                Enter the email you registered with. Premium citizens log straight in with a password; free citizens verify with a one-time code, same as signup.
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
                  placeholder="e.g. mary@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setUsername('');
                    setPassword('');
                    setFoundAccount(null);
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

          {stage === 'password' && foundAccount && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handlePasswordSubmit();
              }}
              className="space-y-4"
            >
              <p className="text-xs text-mu">
                Welcome back, <strong>{foundAccount.name}</strong> 💎 — enter your username and password to continue.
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
                className="w-full bg-sky-600 hover:bg-sky-500 text-white py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors"
              >
                Log In
              </button>
            </form>
          )}

          {stage === 'otp' && foundAccount && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleOtpSubmit();
              }}
              className="space-y-4"
            >
              <p className="text-xs text-mu text-center">
                A login verification code was sent to <strong>{foundAccount.email}</strong>.
              </p>
              {otpNotice && (
                <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-2.5 rounded-lg font-medium text-center">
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
                onChange={(e) => setOtpInput(e.target.value)}
                className="px-4 py-3 border border-bo rounded-xl text-2xl font-bold tracking-widest text-center w-full focus:outline-none focus:border-sky-500"
              />
              {error && <div className="text-xs text-red-600 bg-red-50 p-3 rounded-lg font-medium">{error}</div>}
              <button
                type="submit"
                className="w-full bg-sky-600 hover:bg-sky-500 text-white py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors"
              >
                Verify Code & Log In
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
