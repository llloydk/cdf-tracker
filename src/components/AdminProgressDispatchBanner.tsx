import React from 'react';
import { ArrowRight, BellRing, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import type { AdminProgressDispatch, AdminProgressTabId } from '../lib/adminProgressNotifications';

interface AdminProgressDispatchBannerProps {
  dispatch: AdminProgressDispatch | null;
  activeTabId: AdminProgressTabId;
  onNavigateTab: (tabId: AdminProgressTabId, focusTargetId?: string) => void;
  onDismiss: () => void;
}

export const AdminProgressDispatchBanner: React.FC<AdminProgressDispatchBannerProps> = ({
  dispatch,
  activeTabId,
  onNavigateTab,
  onDismiss,
}) => {
  if (!dispatch) return null;

  const isWarning = dispatch.severity === 'warning';
  const isInfo = dispatch.severity === 'info';
  const borderBg = isWarning
    ? 'bg-amber-50 border-amber-300 text-amber-950'
    : isInfo
      ? 'bg-slate-50 border-slate-300 text-slate-900'
      : 'bg-emerald-50 border-emerald-300 text-emerald-950';

  const badgeBg = isWarning
    ? 'bg-amber-200/80 text-amber-950'
    : isInfo
      ? 'bg-slate-200 text-slate-800'
      : 'bg-emerald-200/80 text-emerald-950';

  const Icon = isWarning ? AlertTriangle : isInfo ? Info : CheckCircle2;
  const showJump = dispatch.destinationTabId !== activeTabId;

  return (
    <div
      data-testid="admin-progress-dispatch-banner"
      role="status"
      aria-live="polite"
      className={`border rounded-2xl p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${borderBg}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="mt-0.5 shrink-0">
          <Icon className="w-4 h-4" />
        </div>
        <div className="space-y-1 text-xs min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${badgeBg}`}>
              <BellRing className="w-3 h-3" />
              {dispatch.actionLabel}
            </span>
            <strong className="font-semibold truncate max-w-[260px] sm:max-w-none">
              {dispatch.itemLabel}
            </strong>
            <span className="font-mono text-[10px] opacity-80">({dispatch.statusChange})</span>
            <span className="text-[10px] opacity-60">· {dispatch.timestamp}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
            <span>
              <strong>Destination:</strong> {dispatch.destinationTabLabel}
            </span>
            <span className="opacity-90">
              <strong>What&apos;s Next:</strong> {dispatch.whatIsNext}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 justify-end">
        {showJump && (
          <button
            type="button"
            data-testid="admin-progress-jump-btn"
            onClick={() => onNavigateTab(dispatch.destinationTabId, dispatch.focusTargetId)}
            className="bg-forest hover:bg-leaf text-white text-[11px] font-bold px-3 py-1.5 rounded-xl inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>Open {dispatch.destinationTabLabel}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss progress notification"
          className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
