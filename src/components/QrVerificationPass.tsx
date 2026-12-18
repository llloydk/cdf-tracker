import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, Printer, QrCode } from 'lucide-react';
import {
  buildTrackingDeepLinkUrl,
  getRecordTrackingCode,
  resolveCitizenDecisionBadge,
} from '../lib/statusTracker';

interface QrVerificationPassProps {
  refId: string;
  trackingCode?: string;
  kindLabel: string;
  title: string;
  constituency: string;
  status: string;
  stageLabel?: string;
  maskedIdentity?: string;
  submittedDate?: string;
  onOpenLiveDashboard?: (refId: string) => void;
  compact?: boolean;
}

export const QrVerificationPass: React.FC<QrVerificationPassProps> = ({
  refId,
  trackingCode,
  kindLabel,
  title,
  constituency,
  status,
  stageLabel,
  maskedIdentity,
  submittedDate,
  onOpenLiveDashboard,
  compact = false,
}) => {
  const [qrDataUri, setQrDataUri] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const resolvedCode = getRecordTrackingCode(refId, trackingCode);
  const trackingUrl = buildTrackingDeepLinkUrl(refId, resolvedCode);
  const decision = resolveCitizenDecisionBadge(status, stageLabel);

  useEffect(() => {
    let active = true;
    QRCode.toString(trackingUrl, {
      type: 'svg',
      margin: 1,
      width: 148,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((svg) => {
        if (!active) return;
        setQrDataUri(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
      })
      .catch(() => {
        if (!active) return;
        setQrDataUri('');
      });
    return () => {
      active = false;
    };
  }, [trackingUrl]);

  const handlePrintSlip = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(trackingUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const decisionColor =
    decision.category === 'Approved'
      ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
      : decision.category === 'Rejected'
        ? 'text-red-800 bg-red-50 border-red-200'
        : 'text-amber-800 bg-amber-50 border-amber-200';

  return (
    <div
      data-testid={`qr-verification-pass-${refId}`}
      className={`qr-print-sheet bg-white border border-bo rounded-xl ${
        compact ? 'p-4' : 'p-5'
      } space-y-3`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-bo pb-3">
        <div className="space-y-0.5 min-w-0">
          <div className="text-[11px] font-mono font-semibold text-forest flex flex-wrap items-center gap-1.5">
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            <span>CODE: {resolvedCode}</span>
            <span aria-hidden="true" className="text-mu">·</span>
            <span className="text-mu">REF: {refId}</span>
          </div>
          <h4 className="font-serif font-bold text-base text-ink truncate">{title}</h4>
          <p className="text-[11px] text-mu">
            {kindLabel} · {constituency}
            {submittedDate ? ` · Submitted ${submittedDate}` : ''}
            {maskedIdentity ? ` · ${maskedIdentity}` : ''}
          </p>
        </div>

        <div className={`border rounded-lg px-2.5 py-1 text-right shrink-0 ${decisionColor}`}>
          <span className="text-[10px] font-bold uppercase tracking-wider block">
            Decision Status
          </span>
          <strong className="text-xs font-mono">{decision.category}</strong>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="w-32 h-32 shrink-0 border border-bo rounded-lg bg-white p-1.5 flex items-center justify-center">
          {qrDataUri ? (
            <img
              src={qrDataUri}
              alt={`Verification QR code ${resolvedCode} for ${refId}`}
              className="w-full h-full object-contain"
            />
          ) : (
            <span className="text-[10px] text-mu text-center font-mono">QR Ready</span>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2 text-xs">
          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold text-ink block">
              {decision.headline}
            </span>
            {stageLabel && (
              <p className="text-[11px] text-mu">
                Current Stage: <strong className="text-ink">{stageLabel}</strong>
              </p>
            )}
            <p className="text-[11px] text-mu leading-relaxed">
              Scanning this unique QR code opens{' '}
              <span className="font-mono text-ink">/dashboard?track={resolvedCode}</span> directly to verify this record in the CDF system and show its live status.
            </p>
          </div>

          <div
            data-testid={`qr-tracking-url-${refId}`}
            className="text-[10px] font-mono text-mu bg-slate-50 border border-bo rounded-md px-2.5 py-1.5 truncate"
          >
            {trackingUrl}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5 no-print">
            <button
              type="button"
              onClick={handlePrintSlip}
              data-testid={`print-qr-slip-${refId}`}
              className="px-3 py-1.5 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Print Verification Slip</span>
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-ink text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-mu shrink-0" />
              )}
              <span>{copied ? 'Link Copied' : 'Copy QR Link'}</span>
            </button>

            {onOpenLiveDashboard && (
              <button
                type="button"
                onClick={() => onOpenLiveDashboard(resolvedCode)}
                className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Open Dashboard Status</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
