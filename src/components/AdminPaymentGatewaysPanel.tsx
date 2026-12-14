import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, KeyRound, Server, ShieldCheck } from 'lucide-react';
import {
  FREE_ZAMBIA_PAYMENT_GATEWAYS,
  ProviderRuntimeStatus,
} from '../lib/paymentGateway';

export const AdminPaymentGatewaysPanel: React.FC = () => {
  const [providers, setProviders] = useState<ProviderRuntimeStatus[]>(() =>
    FREE_ZAMBIA_PAYMENT_GATEWAYS.map((g) => ({
      ...g,
      configuredLive: false,
      sandboxModeActive: true,
    }))
  );
  const [liveCount, setLiveCount] = useState(0);

  useEffect(() => {
    let active = true;
    fetch('/api/payments/providers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.ok || !Array.isArray(data.providers)) return;
        setProviders(data.providers);
        setLiveCount(
          data.providers.filter((p: ProviderRuntimeStatus) => p.configuredLive).length
        );
      })
      .catch(() => {
        // Offline/static fallback
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div
      className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4"
      data-testid="admin-free-gateways-directory"
    >
      <div className="border-b border-bo pb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
            <Server className="w-4 h-4 text-forest shrink-0" />
            <span>Zero-Monthly-Fee Payment Gateways (Live API + Free Sandbox)</span>
          </h3>
          <p className="text-xs text-mu mt-0.5">
            All providers below offer <strong>K0/month</strong> developer accounts &amp; free sandboxes. Add keys to server <strong>Settings &gt; Secrets</strong> (never stored in browser code) to switch any gateway from Sandbox to Live ZMW settlement.
          </p>
        </div>
        <span
          className={`text-[11px] font-bold px-2.5 py-1 rounded-md border ${
            liveCount > 0
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-indigo-50 text-indigo-800 border-indigo-200'
          }`}
        >
          {liveCount > 0
            ? `${liveCount} Live Provider Configured`
            : 'Sandbox Checkout Operational'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {providers.map((gw) => (
          <div
            key={gw.id}
            className="border border-bo rounded-xl p-4 bg-slate-50/50 flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-bold text-sm text-ink">{gw.name}</h4>
                  <p className="text-[11px] text-mu leading-snug mt-0.5">{gw.tagline}</p>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded shrink-0 border ${
                    gw.configuredLive
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {gw.configuredLive ? 'Live Ready' : 'Sandbox Active'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] bg-white border border-bo/80 rounded-lg p-2.5">
                <div>
                  <span className="text-mu block text-[10px]">Subscription / Setup</span>
                  <strong className="text-emerald-800">
                    {gw.monthlyFee} · {gw.setupFee}
                  </strong>
                </div>
                <div>
                  <span className="text-mu block text-[10px]">Zambia Rails</span>
                  <strong className="text-ink">{gw.supportedChannels.join(', ')}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-mu block text-[10px]">Per-Transaction Fee</span>
                  <span className="text-ink font-medium">{gw.perTransactionFee}</span>
                </div>
              </div>

              <div className="text-[11px] text-mu space-y-1">
                <div className="flex items-start gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-forest shrink-0 mt-0.5" />
                  <span>{gw.kycToGoLive}</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
                  <span>
                    Server Env Vars:{' '}
                    <code className="font-mono text-[10px] bg-slate-100 px-1 py-0.5 rounded text-ink">
                      {gw.envVars.join(', ')}
                    </code>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-bo/70 text-[11px]">
              <a
                href={gw.signupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-forest hover:underline inline-flex items-center gap-1"
              >
                <span>Create Free Account</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={gw.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-mu hover:text-ink inline-flex items-center gap-1"
              >
                <span>API Docs</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-[11px] text-emerald-950 flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
        <span>
          <strong>Note:</strong> Direct bank/mobile-money settlement always incurs operator network charges (typically 1.5%–3.5% only on successful collections), so every gateway above charges <strong>K0/month</strong> and lets you test &amp; integrate completely free in Sandbox mode before live business KYC.
        </span>
      </div>
    </div>
  );
};
