import React from 'react';
import { Bell, CheckCircle2, Clock, ExternalLink, Landmark, XCircle } from 'lucide-react';
import { Application } from '../types';
import { PROJECT_PIPELINE_STAGES, SUPPORT_PIPELINE_STAGES } from '../lib/systematicPipeline';
import { TENDER_PIPELINE_STAGES } from '../lib/tenderPipeline';
import { AdminWorkflowTabId, getStageRouteDescriptor } from '../lib/stageWorkflowRouting';

interface PipelineStageStepperProps {
  kind: 'application' | 'request' | 'tender';
  currentStage: string;
  appCategory?: Application['category'];
  compact?: boolean;
  linkedProjectId?: string;
  constituency?: string;
  onNavigateAdminTab?: (tabId: AdminWorkflowTabId) => void;
  onViewInProjects?: () => void;
  onViewInConstituency?: (constituency: string) => void;
}

export const PipelineStageStepper: React.FC<PipelineStageStepperProps> = ({
  kind,
  currentStage,
  appCategory,
  compact = false,
  linkedProjectId,
  constituency,
  onNavigateAdminTab,
  onViewInProjects,
  onViewInConstituency,
}) => {
  const stages: readonly string[] =
    kind === 'request'
      ? PROJECT_PIPELINE_STAGES
      : kind === 'tender'
        ? TENDER_PIPELINE_STAGES
        : SUPPORT_PIPELINE_STAGES;
  const route = getStageRouteDescriptor(kind, currentStage, appCategory);
  const isRejected = route.isRejected;
  const activeIdx = isRejected ? -1 : Math.max(0, stages.indexOf(route.stage));
  const nextStage = route.nextStage;
  const isFinal = route.isFinalStage;

  return (
    <div
      className={`rounded-xl border border-bo bg-slate-50/70 ${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-3'}`}
      data-testid={`pipeline-stepper-${kind}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-bold text-ink flex flex-wrap items-center gap-1.5">
          <span className="uppercase tracking-wider text-mu">Stage:</span>
          <span
            className={`px-2 py-0.5 rounded-md font-semibold ${
              isRejected
                ? 'bg-red-100 text-red-800'
                : route.isFundingLanded
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-sky-100 text-sky-900'
            }`}
          >
            {isRejected ? currentStage : `${activeIdx + 1}/${stages.length} · ${route.stage}`}
          </span>
          {!isRejected && (
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                route.isFundingLanded
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : route.fundReleaseInfo.phase === 'at_release_desk'
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {route.fundingStatusLabel}
            </span>
          )}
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
                className="text-[10px] font-bold text-forest hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
              >
                <span>Projects Tab</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            )}
            {onViewInConstituency && constituency && (
              <button
                type="button"
                onClick={() => onViewInConstituency(constituency)}
                className="text-[10px] font-bold text-sky-800 hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
              >
                <span>{constituency} Tab</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Embedded Departmental Ownership & Next Stage Notification Strip */}
      {!isRejected && (
        <div className="bg-white border border-bo rounded-lg px-2.5 py-2 text-[11px] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-slate-700 leading-snug">
              <span className="font-semibold text-ink">Current Desk:</span>{' '}
              <span>{route.currentTab.label}</span>{' '}
              <span className="text-mu">({route.currentTab.department})</span>
              {nextStage && route.nextTab && (
                <>
                  <span className="mx-1.5 text-mu">→</span>
                  <span className="font-semibold text-forest inline-flex items-center gap-1">
                    <Bell className="w-3 h-3 shrink-0" />
                    <span>
                      Next Stage: {nextStage} ({route.nextTab.label} Admins)
                    </span>
                  </span>
                </>
              )}
            </div>
            {onNavigateAdminTab && route.nextTab && !isFinal && (
              <button
                type="button"
                onClick={() => onNavigateAdminTab(route.nextTab!.tabId)}
                className="text-[10px] font-bold text-indigo-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>Open {route.nextTab.label}</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          {/* Treasury Fund Release Gate Summary */}
          <div
            data-testid={`fund-release-bar-${kind}`}
            className="border-t border-bo/70 pt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px]"
          >
            <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
              <Landmark className="w-3 h-3 text-forest shrink-0" />
              <span className="font-semibold text-ink">{route.fundReleaseInfo.cdfAccountType}</span>
              <span className="text-mu">·</span>
              <span>{route.fundReleaseInfo.disbursementChannel}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {route.fundReleaseInfo.gates.map((gate, gIdx) => (
                <span
                  key={gate.label}
                  className={`px-1.5 py-0.5 rounded border font-medium whitespace-nowrap ${
                    gate.done
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : gate.active
                        ? 'bg-sky-50 border-sky-200 text-sky-900 font-semibold'
                        : 'bg-slate-50 border-bo text-mu'
                  }`}
                >
                  {gIdx + 1}. {gate.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {isRejected ? (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-[11px] text-red-800">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <XCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{kind === 'tender' ? 'Contractor bid disqualified or declined.' : 'Submission deferred or rejected.'}</span>
          </span>
        </div>
      ) : (
        <div className={`grid gap-1.5 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'}`}>
          {stages.map((label, idx) => {
            const completed = idx < activeIdx || (idx === activeIdx && isFinal);
            const active = idx === activeIdx;
            const baseClass = active
              ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold ring-1 ring-emerald-300/70'
              : completed
                ? 'bg-white border-emerald-200 text-ink font-medium'
                : 'bg-white/70 border-bo text-mu';

            return (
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
    </div>
  );
};