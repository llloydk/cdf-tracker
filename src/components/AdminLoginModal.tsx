import React, { useState, useEffect } from 'react';
import { Shield, Eye, EyeOff } from 'lucide-react';
import { ConstituencyInfo } from '../constituencies';
import { LiveUpdate, SystemUser } from '../types';
import { hashPassword } from '../utils';
import { sendOtpEmailDetailed } from '../lib/emailService';

interface AdminLoginModalProps {
  constituencies: ConstituencyInfo[];
  onClose: () => void;
  onLoginSuccess: (user: SystemUser, auditDescription: string, actorOverride: string, constituency: string) => void;
  onLogFailedLogin: (targetId: string, targetName: string, description: string, constituency: string) => void;
  onSwitchToCitizenLogin?: () => void;
}

const STATIC_CREDS: Record<string, { hash: string; name: string; role: 'Admin' | 'Officer' | 'ACC' }> = {
  admin: { hash: 'e191961160fba523909386c4bb2f319a7af5bf58e72f0ab278abe9c5ce3c7a19', name: 'System Administrator', role: 'Admin' },
  officer1: { hash: 'e7629c418753cd8aeef4c6abd38416ccd179855b9e16774f46c066b39c5c5045', name: 'Lusaka District Officer', role: 'Officer' },
  acc: { hash: '14d9ed76e3bfaf2012452bc39f4b7a752a5a93a76b037686e7adfcae575fa6c1', name: 'ACC Officer', role: 'ACC' },
};

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  constituencies,
  onClose,
  onLoginSuccess,
  onLogFailedLogin,
  onSwitchToCitizenLogin,
}) => {
  const [loginMode, setLoginMode] = useState<'national' | 'constituency'>('national');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [nationalBusy, setNationalBusy] = useState(false);

  const [selectedLoginConst, setSelectedLoginConst] = useState(() => constituencies[0]?.name || '');
  const [constEmailInput, setConstEmailInput] = useState('');
  const [constOtpInput, setConstOtpInput] = useState('');
  const [constOtpSent, setConstOtpSent] = useState(false);
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [constLoginError, setConstLoginError] = useState('');
  const [constOtpNotice, setConstOtpNotice] = useState('');
  const [constSendingOtp, setConstSendingOtp] = useState(false);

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

  const handleNationalLogin = async () => {
    setLoginError('');
    const cleanUsername = usernameInput.trim();
    if (!cleanUsername || !passwordInput) {
      setLoginError('Please fill in all credentials.');
      return;
    }

    setNationalBusy(true);
    try {
      const inputHash = await hashPassword(passwordInput);
      const user = STATIC_CREDS[cleanUsername.toLowerCase()];
      if (user && user.hash === inputHash) {
        const systemUser: SystemUser = {
          username: cleanUsername,
          role: user.role,
          name: user.name,
        };
        onLoginSuccess(
          systemUser,
          'Signed in to the admin portal',
          `${systemUser.name} (${systemUser.role})`,
          ''
        );
      } else {
        setLoginError('Incorrect credentials. Access restricted.');
        onLogFailedLogin(
          cleanUsername.toLowerCase(),
          cleanUsername,
          `Failed admin sign-in attempt for username "${cleanUsername}"`,
          ''
        );
      }
    } finally {
      setNationalBusy(false);
    }
  };

  const handleSendConstOtp = async () => {
    setConstLoginError('');
    setConstOtpNotice('');
    const cleanEmail = constEmailInput.trim();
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
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(otp);
    setConstOtpSent(true);

    try {
      const emailRes = await sendOtpEmailDetailed({
        toEmail: cleanEmail,
        toName: `${targetConst} Admin`,
        otp,
        purpose: 'Admin Login',
      });
      if (emailRes.ok) {
        setConstOtpNotice(`📧 Verification code sent to ${cleanEmail} (${emailRes.provider}). Check your inbox or spam folder.`);
      } else {
        setConstOtpNotice(
          `🔑 Simulation OTP code for ${cleanEmail}: ${otp} (${emailRes.error || 'configure SMTP or Resend secrets for direct inbox delivery'})`
        );
      }
    } finally {
      setConstSendingOtp(false);
    }
  };

  const handleVerifyConstOtp = () => {
    setConstLoginError('');
    const cleanEmail = constEmailInput.trim();
    const cleanOtp = constOtpInput.trim();
    const targetConst = selectedLoginConst || constituencies[0]?.name || '';
    if (!cleanOtp) {
      setConstLoginError('Enter the 6-digit verification code.');
      return;
    }
    if (cleanOtp === generatedOtp) {
      const systemUser: SystemUser = {
        username: cleanEmail,
        role: 'Constituency Admin',
        name: `${targetConst} Local Admin`,
        constituency: targetConst,
      };
      onLoginSuccess(
        systemUser,
        `Signed in as ${targetConst} constituency admin (${cleanEmail})`,
        `${systemUser.name} (${systemUser.role})`,
        targetConst
      );
    } else {
      setConstLoginError('Invalid verification code.');
      onLogFailedLogin(
        cleanEmail.toLowerCase(),
        `${targetConst} Local Admin`,
        `Failed constituency admin sign-in (wrong verification code) for ${cleanEmail}`,
        targetConst
      );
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
          <p className="text-xs text-mu">Sign in as National Admin, District Officer, or Local MP.</p>
        </div>

        <div className="flex border border-bo rounded-xl overflow-hidden text-xs font-semibold">
          <button
            type="button"
            onClick={() => { setLoginMode('national'); setLoginError(''); }}
            className={`flex-1 py-2 text-center transition-all cursor-pointer ${loginMode === 'national' ? 'bg-forest text-white' : 'bg-bg text-mu'}`}
          >
            National Officer
          </button>
          <button
            type="button"
            onClick={() => { setLoginMode('constituency'); setConstLoginError(''); }}
            className={`flex-1 py-2 text-center transition-all cursor-pointer ${loginMode === 'constituency' ? 'bg-forest text-white' : 'bg-bg text-mu'}`}
          >
            Constituency Admin
          </button>
        </div>

        {loginMode === 'national' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleNationalLogin();
            }}
            className="space-y-3.5"
          >
            <div className="space-y-1">
              <label className="text-xs text-mu font-semibold block">Username</label>
              <input
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="e.g. admin"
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
                  placeholder="••••••••"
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

            {loginError && <div className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg font-medium">{loginError}</div>}

            <button
              type="submit"
              disabled={nationalBusy}
              className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl text-xs shadow cursor-pointer transition-colors"
            >
              {nationalBusy ? 'Verifying...' : 'Confirm Identity & Session'}
            </button>
          </form>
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
                  <label className="text-xs text-mu font-semibold block">Registered Admin Email</label>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="e.g. admin@constituency.gov"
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
                  {constSendingOtp ? 'Issuing Login Code...' : 'Send Passwordless Login Code 📧'}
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
                  We have issued a 6-digit verification code for <strong className="text-ink">{constEmailInput.trim()}</strong>
                </p>
                {constOtpNotice && (
                  <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-2.5 rounded-lg font-medium text-center">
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
                  onChange={(e) => setConstOtpInput(e.target.value)}
                  className="px-4 py-2 border border-bo rounded-xl text-xl font-bold tracking-widest text-center w-full focus:outline-none focus:border-forest"
                />

                {constLoginError && <div className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg font-medium">{constLoginError}</div>}

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => { setConstOtpSent(false); setConstLoginError(''); }}
                    className="flex-1 bg-white border border-bo text-ink py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-forest hover:bg-leaf text-white py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Verify & Login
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
