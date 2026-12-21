import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Maximize2,
  Printer,
  QrCode,
  Share2,
  X,
} from 'lucide-react';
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

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback for non-HTTPS/WebView browsers
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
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
  const [qrPngDataUrl, setQrPngDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [sharedFeedback, setSharedFeedback] = useState(false);
  const [enlarged, setEnlarged] = useState(false);

  const resolvedCode = getRecordTrackingCode(refId, trackingCode);
  const trackingUrl = buildTrackingDeepLinkUrl(refId, resolvedCode);
  const decision = resolveCitizenDecisionBadge(status, stageLabel);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    let active = true;
    QRCode.toString(trackingUrl, {
      type: 'svg',
      margin: 2,
      width: 240,
      errorCorrectionLevel: 'M',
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

    QRCode.toDataURL(trackingUrl, {
      margin: 2,
      width: 512,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((png) => {
        if (!active) return;
        setQrPngDataUrl(png);
      })
      .catch(() => {
        if (!active) return;
        setQrPngDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [trackingUrl]);

  useEffect(() => {
    if (!enlarged) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setEnlarged(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [enlarged]);

  const handlePrintSlip = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextWithFallback(trackingUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCopyCode = async () => {
    const ok = await copyTextWithFallback(resolvedCode);
    if (ok) {
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1800);
    }
  };

  const handleShare = async () => {
    if (canNativeShare) {
      try {
        await navigator.share({
          title: `Zambia CDF Pass · ${resolvedCode}`,
          text: `${title} (${constituency}) — Status: ${decision.category}`,
          url: trackingUrl,
        });
        setSharedFeedback(true);
        window.setTimeout(() => setSharedFeedback(false), 2000);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    await handleCopyLink();
  };

  const handleDownloadQr = () => {
    if (!qrPngDataUrl || typeof document === 'undefined') return;
    const link = document.createElement('a');
    link.href = qrPngDataUrl;
    link.download = `cdf-qr-${resolvedCode}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
        compact ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5'
      } space-y-3.5`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-bo pb-3">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="text-[11px] font-mono font-semibold text-forest flex flex-wrap items-center gap-1.5">
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            <button
              type="button"
              onClick={handleCopyCode}
              title="Tap to copy tracking code"
              className="inline-flex items-center gap-1 hover:underline active:scale-[0.98] cursor-pointer"
            >
              <span>CODE: {resolvedCode}</span>
              {codeCopied ? (
                <Check className="w-3 h-3 text-emerald-700 shrink-0" />
              ) : (
                <Copy className="w-3 h-3 text-forest/70 shrink-0 no-print" />
              )}
            </button>
            <span aria-hidden="true" className="text-mu">·</span>
            <span className="text-mu">REF: {refId}</span>
          </div>
          <h4 className="font-serif font-bold text-base text-ink break-words">{title}</h4>
          <p className="text-[11px] text-mu leading-relaxed">
            {kindLabel} · {constituency}
            {submittedDate ? ` · Submitted ${submittedDate}` : ''}
            {maskedIdentity ? ` · ${maskedIdentity}` : ''}
          </p>
        </div>

        <div className={`border rounded-lg px-2.5 py-1.5 text-right shrink-0 ${decisionColor}`}>
          <span className="text-[10px] font-bold uppercase tracking-wider block">
            Decision Status
          </span>
          <strong className="text-xs font-mono">{decision.category}</strong>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
        <button
          type="button"
          onClick={() => qrDataUri && setEnlarged(true)}
          disabled={!qrDataUri}
          aria-label={`Tap to enlarge QR code ${resolvedCode} for scanning`}
          className="group relative w-40 h-40 sm:w-36 sm:h-36 shrink-0 border border-bo rounded-xl bg-white p-2 flex items-center justify-center hover:border-forest/60 hover:shadow-sm active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf"
        >
          {qrDataUri ? (
            <>
              <img
                src={qrDataUri}
                alt={`Verification QR code ${resolvedCode} for ${refId}`}
                className="w-full h-full object-contain"
              />
              <span className="no-print absolute bottom-1.5 right-1.5 inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-900/80 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                <Maximize2 className="w-3.5 h-3.5" />
              </span>
            </>
          ) : (
            <span className="text-[10px] text-mu text-center font-mono">QR Ready</span>
          )}
        </button>

        <div className="flex-1 min-w-0 w-full space-y-2.5 text-xs">
          <div className="space-y-1 text-center sm:text-left">
            <span className="text-xs font-semibold text-ink block">
              {decision.headline}
            </span>
            {stageLabel && (
              <p className="text-[11px] text-mu">
                Current Stage: <strong className="text-ink">{stageLabel}</strong>
              </p>
            )}
            <p className="text-[11px] text-mu leading-relaxed">
              Tap the QR code to enlarge for phone scanning, or scan directly to open{' '}
              <span className="font-mono text-ink">/dashboard?track={resolvedCode}</span> for live CDF verification.
            </p>
          </div>

          <a
            href={trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`qr-tracking-url-${refId}`}
            className="block text-[10px] sm:text-[11px] font-mono text-forest hover:underline bg-slate-50 border border-bo rounded-lg px-2.5 py-2 break-all leading-snug"
          >
            {trackingUrl}
          </a>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 pt-0.5 no-print">
            {onOpenLiveDashboard ? (
              <button
                type="button"
                onClick={() => onOpenLiveDashboard(resolvedCode)}
                className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-lg bg-forest hover:bg-leaf active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Open Dashboard Status</span>
              </button>
            ) : (
              <a
                href={trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-lg bg-forest hover:bg-leaf active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Open Dashboard Status</span>
              </a>
            )}

            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-lg border border-bo bg-white hover:bg-slate-50 active:scale-[0.98] text-ink text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-mu shrink-0" />
              )}
              <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-lg border border-bo bg-white hover:bg-slate-50 active:scale-[0.98] text-ink text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
            >
              {sharedFeedback ? (
                <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-mu shrink-0" />
              )}
              <span>{sharedFeedback ? 'Shared' : 'Share'}</span>
            </button>

            {qrPngDataUrl && (
              <button
                type="button"
                onClick={handleDownloadQr}
                className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-lg border border-bo bg-white hover:bg-slate-50 active:scale-[0.98] text-ink text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-mu shrink-0" />
                <span>Save PNG</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrintSlip}
              data-testid={`print-qr-slip-${refId}`}
              className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-lg border border-bo bg-slate-50 hover:bg-slate-100 active:scale-[0.98] text-ink text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-mu shrink-0" />
              <span>Print Slip</span>
            </button>
          </div>
        </div>
      </div>

      {enlarged &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Full-screen QR code for ${resolvedCode}`}
            className="fixed inset-0 z-[130] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 animate-modal-backdrop"
            onClick={(e) => {
              e.stopPropagation();
              setEnlarged(false);
            }}
          >
            <div
              className="w-full max-w-sm bg-white rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 text-center animate-modal-panel"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold text-forest truncate">
                  {resolvedCode}
                </span>
                <button
                  type="button"
                  onClick={() => setEnlarged(false)}
                  aria-label="Close enlarged QR code"
                  className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-ink hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="w-64 h-64 sm:w-72 sm:h-72 mx-auto border border-bo rounded-xl bg-white p-3 flex items-center justify-center">
                <img
                  src={qrDataUri}
                  alt={`Enlarged verification QR code ${resolvedCode}`}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-ink line-clamp-2">{title}</p>
                <p className="text-[11px] text-mu">
                  Hold camera steady to scan this live CDF verification pass
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="min-h-[44px] px-3 rounded-lg border border-bo bg-white hover:bg-slate-50 text-xs font-semibold text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4 text-mu" />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  className="min-h-[44px] px-3 rounded-lg bg-forest hover:bg-leaf text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Save PNG</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
