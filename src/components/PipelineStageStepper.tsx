import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, ExternalLink, FastForward, XCircle } from 'lucide-react';
import { PROJECT_PIPELINE_STAGES, SUPPORT_PIPELINE_STAGES } from '../lib/systematicPipeline';
import { TENDER_PIPELINE_STAGES } from '../lib/tenderPipeline';

interface PipelineStageStepperProps {
  kind: 'application' | 'request' | 'tender';
  currentStage: string;
  compact?: boolean;
  disabled?: boolean;
  linkedProjectId?: string;
  constituency?: string;
  onSelectStage?: (stage: string) => Promise<void> | void;
  onViewInProjects?: () => void;
  onViewInConstituency?: (constituency: string) => void;
}

export const PipelineStageStepper: React.FC<PipelineStageStepperProps> = ({
  kind,
  currentStage,
  compact = false,
  disabled = false,
  linkedProjectId,
  constituency,
  onSelectStage,
  onViewInProjects,
  onViewInConstituency,
}) => {
  const [busy, setBusy] = useState(false);
  const stages: readonly string[] =
    kind === 'request'
      ? PROJECT_PIPELINE_STAGES
      : kind === 'tender'
        ? TENDER_PIPELINE_STAGES
        : SUPPORT_PIPELINE_STAGES;
  const isRejected =
    currentStage === 'Rejected / Deferred' || currentStage === 'Rejected / Disqualified';
  const activeIdx = isRejected ? -1 : Math.max(0, stages.indexOf(currentStage));
  const nextStage = isRejected
    ? stages[0]
    : activeIdx < stages.length - 1
      ? stages[activeIdx + 1]
      : null;
  const finalStage = stages[stages.length - 1];
  const isFinal = !isRejected && activeIdx === stages.length - 1;

  const triggerStage = async (target: string) => {
    if (!onSelectStage || disabled || busy) return;
    setBusy(true);
    try {
      await onSelectStage(target);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`rounded-xl border border-bo bg-slate-50/70 ${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-3'}`}
      data-testid={`pipeline-stepper-${kind}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-bold text-ink flex items-center gap-1.5">
          <span className="uppercase tracking-wider text-mu">Systematic Stage:</span>
          <span
            className={`px-2 py-0.5 rounded-md font-semibold ${
              isRejected
                ? 'bg-red-100 text-red-800'
                : isFinal
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-sky-100 text-sky-900'
            }`}
          >
            {isRejected ? currentStage : `${activeIdx + 1}/${stages.length} · ${currentStage}`}
          </span>
        </div>

        {(kind === 'request' || kind === 'tender') && isFinal && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              {kind === 'tender' ? 'Contract & Contractor Live' : 'Live'} in Projects &amp; {constituency || 'Constituency'}
              {linkedProjectId ? ` (${linkedProjectId})` : ''}
            </span>
            {onViewInProjects && (
              <button
                type="button"
                onClick={onViewInProjects}
                className="text-[10px] font-bold text-forest hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span>Projects Tab</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            )}
            {onViewInConstituency && constituency && (
              <button
                type="button"
                onClick={() => onViewInConstituency(constituency)}
                className="text-[10px] font-bold text-sky-800 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span>{constituency} Tab</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {isRejected ? (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-[11px] text-red-800">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <XCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{kind === 'tender' ? 'Contractor bid disqualified or declined.' : 'Submission deferred or rejected.'}</span>
          </span>
          {onSelectStage && !disabled && (
            <button
              type="button"
              disabled={busy}
              onClick={() => triggerStage(stages[0])}
              className="text-[10px] font-bold bg-white border border-red-200 hover:bg-red-100 text-red-800 px-2.5 py-1 rounded-md cursor-pointer"
            >
              Re-open at Stage 1
            </button>
          )}
        </div>
      ) : (
        <div className={`grid gap-1.5 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'}`}>
          {stages.map((label, idx) => {
            const completed = idx < activeIdx || (idx === activeIdx && isFinal);
            const active = idx === activeIdx;
            const clickable = Boolean(onSelectStage && !disabled && !busy && idx !== activeIdx);
            const baseClass = active
              ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold ring-1 ring-emerald-300/70'
              : completed
                ? 'bg-white border-emerald-200 text-ink font-medium'
                : 'bg-white/70 border-bo text-mu';

            return clickable ? (
              <button
                key={label}
                type="button"
                disabled={busy}
                onClick={() => triggerStage(label)}
                title={`Jump to Stage ${idx + 1}: ${label}`}
                className={`text-left px-2 py-1.5 rounded-lg border text-[10px] flex items-center gap-1.5 transition-colors hover:border-forest cursor-pointer ${baseClass}`}
              >
                {completed || active ? (
                  <CheckCircle2 className={`w-3 h-3 shrink-0 ${active ? 'text-emerald-700' : 'text-emerald-600'}`} />
                ) : (
                  <Clock className="w-3 h-3 shrink-0 text-slate-400" />
                )}
                <span className="truncate">
                  {idx + 1}. {label}
                </span>
              </button>
            ) : (
              <div
                key={label}
                className={`px-2 py-1.5 rounded-lg border text-[10px] flex items-center gap-1.5 ${baseClass}`}
              >
                {completed || active ? (
                  <CheckCircle2 className={`w-3 h-3 shrink-0 ${active ? 'text-emerald-700' : 'text-emerald-600'}`} />
                ) : (
                  <Clock className="w-3 h-3 shrink-0 text-slate-400" />
                )}
                <span className="truncate">
                  {idx + 1}. {label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {onSelectStage && !disabled && !isRejected && !isFinal && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {nextStage && (
            <button
              type="button"
              disabled={busy}
              onClick={() => triggerStage(nextStage)}
              className="bg-forest hover:bg-leaf disabled:opacity-60 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>{busy ? 'Syncing...' : `Advance to: ${nextStage}`}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => triggerStage(finalStage)}
            className="bg-amber-50 hover:bg-amber-100 border border-amber-200 disabled:opacity-60 text-amber-900 text-[11px] font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <FastForward className="w-3 h-3" />
            <span>
              {kind === 'request'
                ? 'Pass All Stages & Publish Live'
                : kind === 'tender'
                  ? 'Pass All Stages & Activate Contract'
                  : 'Pass All Stages & Activate Tracking'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
