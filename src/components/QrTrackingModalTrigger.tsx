import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { QrCode, X } from 'lucide-react';
import { getRecordTrackingCode } from '../lib/statusTracker';
import { QrVerificationPass } from './QrVerificationPass';

interface QrTrackingModalTriggerProps {
  refId: string;
  trackingCode?: string;
  kindLabel: string;
  title: string;
  constituency: string;
  status: string;
  stageLabel?: string;
  maskedIdentity?: string;
  submittedDate?: string;
  onOpenLiveDashboard?: (codeOrId: string) => void;
  compact?: boolean;
}

/**
 * Compact inline trigger displaying a record's unique Tracking Code + QR button.
 * Opens a dedicated modal with a scannable QR verification pass linked directly to
 * `http://zambia-cdf-tracker-system.netlify.app/dashboard?track=<CODE>`.
 */
export const QrTrackingModalTrigger: React.FC<QrTrackingModalTriggerProps> = ({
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
  compact = true,
}) => {
  const [open, setOpen] = useState(false);
  const resolvedCode = getRecordTrackingCode(refId, trackingCode);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        data-testid={`qr-trigger-${refId}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        title={`Open unique QR tracking pass (${resolvedCode})`}
        className={`inline-flex items-center gap-1 rounded-md border border-bo bg-slate-50 hover:bg-emerald-50 hover:border-forest/40 text-ink font-mono transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        }`}
      >
        <QrCode className="w-3 h-3 text-forest shrink-0" />
        <span className="font-semibold">{resolvedCode}</span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid={`qr-modal-backdrop-${refId}`}
            className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-4 animate-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`QR verification pass for ${resolvedCode}`}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              className="w-full max-w-xl max-h-[90vh] flex flex-col bg-white rounded-xl border border-bo shadow-2xl overflow-hidden animate-modal-panel"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-emerald-300 min-w-0">
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span className="truncate">SYSTEM VERIFICATION &amp; QR PASS · {resolvedCode}</span>
                </div>
                <button
                  type="button"
                  data-testid={`qr-modal-close-${refId}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                  }}
                  aria-label="Close QR verification modal"
                  className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto">
                <QrVerificationPass
                  refId={refId}
                  trackingCode={resolvedCode}
                  kindLabel={kindLabel}
                  title={title}
                  constituency={constituency}
                  status={status}
                  stageLabel={stageLabel}
                  maskedIdentity={maskedIdentity}
                  submittedDate={submittedDate}
                  onOpenLiveDashboard={
                    onOpenLiveDashboard
                      ? (code) => {
                          setOpen(false);
                          onOpenLiveDashboard(code);
                        }
                      : undefined
                  }
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
