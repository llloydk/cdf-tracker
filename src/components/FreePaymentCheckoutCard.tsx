import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  FREE_ZAMBIA_PAYMENT_GATEWAYS,
  PaymentChannel,
  ProviderRuntimeStatus,
  VerifiedGatewayReceipt,
  detectZambianNetwork,
} from '../lib/paymentGateway';

interface FreePaymentCheckoutCardProps {
  plan: 'monthly' | 'yearly';
  defaultEmail?: string;
  defaultName?: string;
  onPaymentVerified: (receipt: VerifiedGatewayReceipt) => void;
  onBack?: () => void;
  onManualFallback?: () => void;
}

interface PendingInitiation {
  reference: string;
  provider: string;
  providerLabel: string;
  mode: 'live' | 'sandbox';
  phonePromptSent: boolean;
  amount: number;
  currency: 'ZMW';
  channel: PaymentChannel;
  phoneOrEmail: string;
  checkoutUrl: string | null;
  providerNote: string | null;
  promptInstruction: string;
}

export const FreePaymentCheckoutCard: React.FC<FreePaymentCheckoutCardProps> = ({
  plan,
  defaultEmail = '',
  defaultName = '',
  onPaymentVerified,
  onBack,
  onManualFallback,
}) => {
  const amountZmw = plan === 'yearly' ? 500 : 50;
  const [providers, setProviders] = useState<ProviderRuntimeStatus[]>(() =>
    FREE_ZAMBIA_PAYMENT_GATEWAYS.map((g) => ({
      ...g,
      configuredLive: false,
      sandboxModeActive: true,
    }))
  );
  const [selectedProvider, setSelectedProvider] = useState<string>('auto');
  const [channel, setChannel] = useState<PaymentChannel>('MTN');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(defaultEmail);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingTx, setPendingTx] = useState<PendingInitiation | null>(null);
  const [verifiedReceipt, setVerifiedReceipt] = useState<VerifiedGatewayReceipt | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/payments/providers')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.ok && Array.isArray(data.providers)) {
          setProviders(data.providers);
        }
      })
      .catch(() => {
        // Keep static gateway directory if offline
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePhoneChange = (value: string) => {
    setPhone(value);
    const detected = detectZambianNetwork(value);
    if (detected && channel !== 'Card') {
      setChannel(detected);
    }
  };

  const handleInitiatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedProvider,
          channel,
          plan,
          phone,
          email: email.trim() || defaultEmail.trim(),
          fullName: defaultName.trim() || 'Zambia CDF Citizen',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || 'Could not initiate payment with gateway.');
        return;
      }
      setPendingTx({
        reference: data.reference,
        provider: data.provider,
        providerLabel: data.providerLabel,
        mode: data.mode,
        phonePromptSent: Boolean(data.phonePromptSent),
        amount: data.amount,
        currency: data.currency,
        channel: data.channel,
        phoneOrEmail: data.phoneOrEmail,
        checkoutUrl: data.checkoutUrl || null,
        providerNote: data.providerNote || null,
        promptInstruction: data.promptInstruction,
      });
    } catch {
      setErrorMsg('Network error reaching payment server. Ensure the server is running.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAndVerify = async () => {
    if (!pendingTx) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference: pendingTx.reference }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || 'Payment verification failed.');
        return;
      }
      if (data.status === 'pending_authorization') {
        setErrorMsg(
          data.message || 'Still awaiting Mobile Money PIN confirmation on your phone.'
        );
        return;
      }
      if (data.receipt) {
        setVerifiedReceipt(data.receipt);
        onPaymentVerified(data.receipt);
      }
    } catch {
      setErrorMsg('Could not verify payment status with server.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!pendingTx || pendingTx.mode !== 'live' || verifiedReceipt) return;
    let cancelled = false;
    let attempts = 0;

    const timer = window.setInterval(async () => {
      if (cancelled || attempts >= 15) {
        window.clearInterval(timer);
        return;
      }
      attempts += 1;
      try {
        const res = await fetch('/api/payments/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reference: pendingTx.reference }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (data?.ok && data?.receipt) {
          window.clearInterval(timer);
          setVerifiedReceipt(data.receipt);
          onPaymentVerified(data.receipt);
        } else if (data?.status === 'failed') {
          window.clearInterval(timer);
          setErrorMsg(data.error || 'Payment declined on handset.');
        }
      } catch {
        // Retry silently on next poll tick
      }
    }, 4000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [pendingTx, verifiedReceipt, onPaymentVerified]);

  const liveCount = providers.filter((p) => p.configuredLive).length;

  return (
    <div
      className="bg-white border border-bo rounded-2xl p-6 shadow-sm space-y-5 max-w-lg mx-auto"
      data-testid="free-payment-checkout-card"
    >
      <div className="border-b border-bo pb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif font-bold text-lg text-ink flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-forest shrink-0" />
            <span>Gateway Payment Checkout</span>
          </h3>
          <p className="text-xs text-mu mt-0.5">
            Settle <strong>K{amountZmw} ZMW</strong> ({plan} membership) via zero-monthly-fee Zambian gateways.
          </p>
        </div>
        <span
          className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md shrink-0 ${
            liveCount > 0
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
          }`}
        >
          {liveCount > 0 ? `${liveCount} Live Gateway` : 'Free Sandbox Active'}
        </span>
      </div>

      {verifiedReceipt ? (
        <div
          className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 space-y-2.5"
          data-testid="payment-verified-banner"
        >
          <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>
              Payment Verified ({verifiedReceipt.currency} {verifiedReceipt.amount})
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-emerald-950">
            <div>
              <span className="text-[10px] uppercase text-emerald-700 font-semibold block">
                Gateway
              </span>
              <strong>{verifiedReceipt.providerLabel}</strong>
            </div>
            <div>
              <span className="text-[10px] uppercase text-emerald-700 font-semibold block">
                Reference
              </span>
              <strong className="font-mono">{verifiedReceipt.reference}</strong>
            </div>
            <div>
              <span className="text-[10px] uppercase text-emerald-700 font-semibold block">
                Channel / Wallet
              </span>
              <strong>
                {verifiedReceipt.channel} · {verifiedReceipt.walletOrPhone}
              </strong>
            </div>
            <div>
              <span className="text-[10px] uppercase text-emerald-700 font-semibold block">
                Mode
              </span>
              <strong className="uppercase">{verifiedReceipt.mode}</strong>
            </div>
          </div>
        </div>
      ) : pendingTx ? (
        <div className="space-y-4" data-testid="payment-pending-panel">
          <div
            className={`rounded-xl p-4 space-y-2 border ${
              pendingTx.mode === 'live'
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-amber-50/70 border-amber-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  pendingTx.mode === 'live' ? 'text-emerald-900' : 'text-amber-900'
                }`}
              >
                {pendingTx.phonePromptSent
                  ? `📱 USSD PIN Push Sent · ${pendingTx.providerLabel}`
                  : `${pendingTx.providerLabel} · ${pendingTx.mode.toUpperCase()} TEST`}
              </span>
              <span className="font-mono text-xs font-bold text-ink">
                {pendingTx.reference}
              </span>
            </div>
            <p
              className={`text-xs leading-relaxed ${
                pendingTx.mode === 'live' ? 'text-emerald-950' : 'text-amber-950'
              }`}
            >
              {pendingTx.promptInstruction}
            </p>
            {pendingTx.providerNote && (
              <p className="text-[11px] font-medium text-ink bg-white/80 border border-bo rounded-lg px-2.5 py-1.5">
                Carrier / Gateway Note: {pendingTx.providerNote}
              </p>
            )}
            {pendingTx.mode === 'live' && !pendingTx.checkoutUrl && (
              <p className="text-[11px] text-emerald-800 font-medium flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                <span>Waiting for you to enter your Mobile Money PIN on your phone (checking automatically)...</span>
              </p>
            )}
            {pendingTx.checkoutUrl && (
              <a
                href={pendingTx.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-forest hover:underline pt-1"
              >
                <span>Open Secure Gateway Checkout</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {errorMsg && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl font-medium">
              {errorMsg}
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setPendingTx(null);
                setErrorMsg('');
              }}
              className="flex-1 bg-white border border-bo text-ink rounded-xl py-2.5 text-xs font-semibold cursor-pointer"
            >
              Change Method
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmAndVerify}
              data-testid="confirm-gateway-payment-btn"
              className="flex-1 bg-forest hover:bg-leaf disabled:opacity-60 text-white rounded-xl py-2.5 px-3 text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
            >
              {busy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {pendingTx.mode === 'sandbox'
                      ? 'Authorize & Complete Sandbox Test'
                      : 'Check Phone Settlement Now'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleInitiatePayment} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs text-mu font-semibold block">
              1. Select Payment Network / Card *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['MTN', 'Airtel', 'Zamtel', 'Card'] as PaymentChannel[]).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    channel === ch
                      ? 'border-forest bg-emerald-50 text-forest shadow-xs'
                      : 'border-bo bg-white text-ink hover:bg-slate-50'
                  }`}
                >
                  {ch === 'Card' ? (
                    <CreditCard className="w-3.5 h-3.5" />
                  ) : (
                    <Smartphone className="w-3.5 h-3.5" />
                  )}
                  <span>{ch === 'Card' ? 'Visa / Card' : `${ch} MoMo`}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="gateway-provider-select"
              className="text-xs text-mu font-semibold block"
            >
              2. Zero-Monthly-Fee Gateway Provider
            </label>
            <select
              id="gateway-provider-select"
              value={selectedProvider}
              onChange={(e) => setSelectedProvider(e.target.value)}
              className="w-full px-3 py-2 border border-bo rounded-xl text-xs bg-white focus:outline-none focus:border-forest"
            >
              <option value="auto">
                Auto-Select Best Available ({liveCount > 0 ? 'Live Key Ready' : 'Free Sandbox'})
              </option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.monthlyFee} ({p.configuredLive ? 'Live Configured' : 'Sandbox Ready'})
                </option>
              ))}
            </select>
          </div>

          {channel !== 'Card' ? (
            <div className="space-y-1">
              <label
                htmlFor="gateway-phone-input"
                className="text-xs text-mu font-semibold block"
              >
                3. Zambian Mobile Money Number *
              </label>
              <input
                id="gateway-phone-input"
                type="tel"
                inputMode="tel"
                placeholder="e.g. 0961234567 (MTN), 0971234567 (Airtel), 0951234567"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
              />
            </div>
          ) : (
            <div className="space-y-1">
              <label
                htmlFor="gateway-email-input"
                className="text-xs text-mu font-semibold block"
              >
                3. Card Receipt Email *
              </label>
              <input
                id="gateway-email-input"
                type="email"
                placeholder="e.g. mary@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
              />
            </div>
          )}

          {liveCount === 0 && (
            <div
              className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-950 flex items-start gap-2 leading-relaxed"
              data-testid="sandbox-no-pin-notice"
            >
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Sandbox Simulation Active — No Phone PIN Prompt Yet:</strong> Because no live merchant API key is set in <strong>Settings &gt; Secrets</strong>, submitting here runs an instant test simulation and will not push a USSD PIN popup to a physical phone. Add a free gateway secret (e.g. Lenco, Lipila, Flutterwave, or MTN MoMo) in <strong>Settings &gt; Secrets</strong> to send real handset PIN prompts.
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl font-medium">
              {errorMsg}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="bg-white border border-bo text-ink rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
              >
                Back
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              data-testid="initiate-gateway-payment-btn"
              className="flex-1 bg-forest hover:bg-leaf disabled:opacity-60 text-white rounded-xl py-2.5 px-4 text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
            >
              {busy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Connecting Gateway...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Pay K{amountZmw} ZMW via Gateway</span>
                </>
              )}
            </button>
          </div>

          {onManualFallback && (
            <div className="text-center pt-1 border-t border-bo/60">
              <button
                type="button"
                onClick={onManualFallback}
                className="text-[11px] font-semibold text-mu hover:text-forest underline underline-offset-2 cursor-pointer"
              >
                Already transferred manually or using an Admin Activation Code? Skip to profile setup
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
};
