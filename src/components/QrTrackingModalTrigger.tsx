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
 * Opens a responsive modal (bottom sheet on small phones, centered card on desktop)
 * with a scannable QR verification pass linked directly to the Cloudflare `/dashboard?track=<CODE>` route.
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
        className={`inline-flex items-center gap-1.5 rounded-md border border-bo bg-slate-50 hover:bg-emerald-50 hover:border-forest/40 active:scale-[0.98] text-ink font-mono transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf ${
          compact ? 'px-2.5 py-1.5 sm:py-1 text-[10px] sm:text-[11px] min-h-[32px] sm:min-h-[26px]' : 'px-3 py-2 text-[11px] min-h-[40px]'
        }`}
      >
        <QrCode className="w-3.5 h-3.5 text-forest shrink-0" />
        <span className="font-semibold">{resolvedCode}</span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid={`qr-modal-backdrop-${refId}`}
            className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`QR verification pass for ${resolvedCode}`}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              className="w-full max-w-xl max-h-[92dvh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl border border-bo shadow-2xl overflow-hidden animate-modal-panel"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sm:hidden pt-2 pb-1 bg-slate-900 flex justify-center shrink-0" aria-hidden="true">
                <span className="w-10 h-1 rounded-full bg-slate-600" />
              </div>
              <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-emerald-300 min-w-0">
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span className="truncate">QR VERIFICATION PASS · {resolvedCode}</span>
                </div>
                <button
                  type="button"
                  data-testid={`qr-modal-close-${refId}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                  }}
                  aria-label="Close QR verification modal"
                  className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 active:scale-[0.96] cursor-pointer shrink-0 transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-3.5 sm:p-4 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))]">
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
