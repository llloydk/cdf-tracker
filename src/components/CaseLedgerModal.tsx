import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Landmark,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Project } from '../types';
import {
  resolveCitizenDecisionBadge,
  TrackedSubmissionKind,
  TrackedSubmissionResult,
} from '../lib/statusTracker';
import { QrVerificationPass } from './QrVerificationPass';

const KIND_LABEL: Record<TrackedSubmissionKind, string> = {
  application: 'Support Application',
  request: 'Project Request',
  report: 'Whistleblower Report',
  tender: 'Contractor Tender Bid',
  project: 'CDF Registry Project',
};

interface CaseLedgerModalProps {
  item: TrackedSubmissionResult;
  linkedProject?: Project | null;
  onOpenLinkedProject?: (project: Project) => void;
  onOpenLiveDashboard?: (codeOrId: string) => void;
  onClose: () => void;
}

export const CaseLedgerModal: React.FC<CaseLedgerModalProps> = ({
  item,
  linkedProject,
  onOpenLinkedProject,
  onOpenLiveDashboard,
  onClose,
}) => {
  const decision = resolveCitizenDecisionBadge(item.status, item.pipelineStage);
  const completedSteps = item.steps.filter((s) => s.completed).length;
  const progressPct =
    item.steps.length > 0 ? Math.round((completedSteps / item.steps.length) * 100) : 0;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const bannerStyle =
    decision.category === 'Approved'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
      : decision.category === 'Rejected'
        ? 'bg-red-50 border-red-200 text-red-950'
        : 'bg-amber-50 border-amber-200 text-amber-950';

  const modalContent = (
    <div
      data-testid={`case-ledger-modal-${item.id}`}
      className="fixed inset-0 bg-slate-950/75 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-[2px] animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Project ledger sheet for ${item.trackingCode}`}
      onClick={onClose}
    >
      <div
        className="bg-white border border-bo w-full max-w-2xl rounded-t-2xl sm:rounded-xl overflow-hidden shadow-2xl relative flex flex-col max-h-[92dvh] animate-modal-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="sm:hidden pt-2 pb-1 bg-slate-900 flex justify-center shrink-0"
          aria-hidden="true"
        >
          <span className="w-10 h-1 rounded-full bg-slate-600" />
        </div>

        {/* Header matching ProjectLedgerModal */}
        <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white flex justify-between items-start gap-4 shrink-0 border-b border-slate-800">
          <div className="min-w-0 space-y-1">
            <div className="text-[11px] font-medium text-emerald-400">
              Project Ledger Sheet · Synchronized Registry
            </div>
            <h3 className="font-serif font-bold text-lg leading-snug text-white break-words">
              {item.title}
            </h3>
            <p className="text-xs text-slate-300 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-emerald-300 font-semibold">{item.trackingCode}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{item.id}</span>
              <span aria-hidden="true">·</span>
              <span>{KIND_LABEL[item.kind]}</span>
              <span aria-hidden="true">·</span>
              <span>{item.constituency} Constituency</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project ledger sheet"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1 overscroll-contain">
          {/* Synchronized Status Banner */}
          <div className={`border rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${bannerStyle}`}>
            <div className="flex items-center gap-2 min-w-0">
              {decision.category === 'Approved' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : decision.category === 'Rejected' ? (
                <XCircle className="w-4 h-4 text-red-700 shrink-0" />
              ) : (
                <Clock className="w-4 h-4 text-amber-700 shrink-0" />
              )}
              <div className="min-w-0">
                <strong className="font-mono uppercase tracking-wider">{decision.category}</strong>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>{decision.headline}</span>
              </div>
            </div>
            <span className="font-mono text-[11px] font-semibold">
              {item.pipelineStage || item.status}
            </span>
          </div>

          {/* Synchronized Key Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border border-bo rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-bo bg-slate-50/60">
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">Record Reference</span>
              <strong className="font-mono font-semibold text-sm text-ink block truncate">
                {item.id}
              </strong>
            </div>
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">Amount / Value</span>
              <strong className="font-mono font-semibold text-sm text-emerald-700 block tabular-nums">
                {item.amountLabel || 'Pending Review'}
              </strong>
            </div>
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">Stage Progress</span>
              <strong className="font-mono font-semibold text-sm text-ink block tabular-nums">
                {completedSteps}/{item.steps.length} ({progressPct}%)
              </strong>
            </div>
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">Date Logged</span>
              <strong className="font-mono font-semibold text-sm text-ink block tabular-nums">
                {item.date || '2026'}
              </strong>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-mu">
              <span>Registry Pipeline Progression</span>
              <span className="font-mono font-semibold text-ink tabular-nums">{progressPct}%</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor:
                    decision.category === 'Rejected'
                      ? '#dc2626'
                      : decision.category === 'Approved'
                        ? '#059669'
                        : '#d97706',
                }}
              />
            </div>
          </div>

          {/* Linked Official Registry Project Callout */}
          {linkedProject && onOpenLinkedProject && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] font-semibold text-emerald-900">
                  Promoted to Active Project Registry
                </div>
                <p className="text-xs text-emerald-950 truncate">
                  {linkedProject.id} · {linkedProject.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenLinkedProject(linkedProject)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>Open Full Construction Ledger</span>
              </button>
            </div>
          )}

          {/* Official Decision Note */}
          {item.adminDecisionNote && (
            <div className="bg-slate-50 border border-bo rounded-xl px-4 py-3 text-xs text-ink space-y-1">
              <span className="font-semibold block">Official Decision Note</span>
              <p className="leading-relaxed">{item.adminDecisionNote}</p>
              {item.decisionEmailStatus && (
                <span className="text-mu font-mono text-[11px] block">
                  Email Notification: {item.decisionEmailStatus}
                </span>
              )}
            </div>
          )}

          {/* Systematic Stage Ledger */}
          <div className="space-y-2.5 border-t border-bo pt-4">
            <h4 className="font-serif font-bold text-sm text-ink">
              Desk Progression &amp; Verification Stages
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {item.steps.map((step, idx) => (
                <div
                  key={step.label}
                  className={`px-3 py-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                    step.active
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950 font-semibold'
                      : step.completed
                        ? 'bg-slate-50 border-bo text-ink font-medium'
                        : 'bg-white border-bo text-mu'
                  }`}
                >
                  {step.completed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="font-mono text-[11px] tabular-nums leading-snug">
                    {idx + 1}. {step.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Account & Next Guidance */}
          <div className="space-y-2.5">
            {item.route && !item.route.isRejected && (
              <div className="border border-bo rounded-lg px-3.5 py-2.5 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
                  <Landmark className="w-3.5 h-3.5 text-forest shrink-0" />
                  <span className="font-semibold text-ink">
                    {item.route.fundReleaseInfo.cdfAccountType}
                  </span>
                  <span className="text-mu">·</span>
                  <span>{item.route.fundReleaseInfo.disbursementChannel}</span>
                </div>
                <span
                  className={`font-semibold text-[10px] px-2 py-0.5 rounded border whitespace-nowrap shrink-0 self-start sm:self-center ${
                    item.route.isFundingLanded
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {item.route.fundingStatusLabel}
                </span>
              </div>
            )}

            <div className="bg-slate-50 border border-bo rounded-lg px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 font-medium text-ink">
                  <ShieldCheck className="w-3.5 h-3.5 text-forest shrink-0" />
                  <span>{item.nextGuidance}</span>
                </div>
                {item.route && !item.route.isRejected && item.route.nextStage && item.route.nextTab && (
                  <div className="text-[11px] text-forest font-semibold pl-5">
                    Current Desk: {item.route.currentTab.label} → Next: {item.route.nextStage} ({item.route.nextTab.label})
                  </div>
                )}
              </div>
              <span className="font-mono text-[11px] text-slate-600 shrink-0">
                {item.maskedIdentity}
              </span>
            </div>
          </div>

          {/* Embedded QR Verification Pass */}
          <div className="border-t border-bo pt-4">
            <QrVerificationPass
              refId={item.id}
              trackingCode={item.trackingCode}
              kindLabel={KIND_LABEL[item.kind]}
              title={item.title}
              constituency={item.constituency}
              status={item.status}
              stageLabel={item.pipelineStage || item.status}
              maskedIdentity={item.maskedIdentity}
              submittedDate={item.date}
              onOpenLiveDashboard={
                onOpenLiveDashboard
                  ? (code) => {
                      onClose();
                      onOpenLiveDashboard(code);
                    }
                  : undefined
              }
              compact
            />
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-5 sm:px-6 py-3.5 border-t border-bo flex justify-between items-center gap-3 shrink-0 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <span className="text-xs text-mu">Verified public transparency ledger</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs py-2 px-4 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
          >
            Close Sheet
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
