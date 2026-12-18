import React from 'react';
import { Bell, CheckCircle2, ArrowRight, Landmark } from 'lucide-react';
import { Application } from '../types';
import { getStageRouteDescriptor, WorkflowKind } from '../lib/stageWorkflowRouting';
import { getRecordTrackingCode } from '../lib/statusTracker';
import { QrVerificationPass } from './QrVerificationPass';

interface CitizenSubmissionNextStageCardProps {
  kind: WorkflowKind;
  refId: string;
  trackingCode?: string;
  title: string;
  constituency: string;
  stage: string;
  status?: string;
  appCategory?: Application['category'];
  onOpenLiveDashboard?: (refId: string) => void;
}

const KIND_HUMAN_LABEL: Record<WorkflowKind, string> = {
  application: 'CDF Support Application',
  request: 'Community Project Request',
  tender: 'Contractor Tender Bid',
};

export const CitizenSubmissionNextStageCard: React.FC<CitizenSubmissionNextStageCardProps> = ({
  kind,
  refId,
  trackingCode,
  title,
  constituency,
  stage,
  status = 'Pending',
  appCategory,
  onOpenLiveDashboard,
}) => {
  const route = getStageRouteDescriptor(kind, stage, appCategory);
  const resolvedCode = getRecordTrackingCode(refId, trackingCode);

  return (
    <div
      data-testid={`submission-landed-card-${kind}`}
      className="border border-emerald-200 bg-emerald-50/70 rounded-xl p-4 space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-emerald-950 flex flex-wrap items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            Submission Landed ({refId} · Code {resolvedCode}) · {constituency}
          </span>
        </div>
        <span className="font-mono text-[11px] font-semibold text-emerald-900 bg-white border border-emerald-200 px-2 py-0.5 rounded-md tabular-nums">
          Stage {route.stageNumber}/{route.totalStages}
        </span>
      </div>

      <p className="text-slate-800 font-medium">{title}</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
        <div className="bg-white border border-emerald-200/80 rounded-lg p-2.5 space-y-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-mu block">
            Current Desk &amp; Stage
          </span>
          <strong className="text-ink block">{route.stage}</strong>
          <span className="text-[11px] text-slate-600 block">
            {route.currentTab.label} ({route.currentTab.department})
          </span>
        </div>

        <div className="bg-white border border-emerald-200/80 rounded-lg p-2.5 space-y-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-forest flex items-center gap-1">
            <Bell className="w-3 h-3 shrink-0" />
            <span>Next Stage Following</span>
          </span>
          <strong className="text-ink flex items-center gap-1">
            <span>{route.nextStage || route.stage}</span>
            {route.nextStage && <ArrowRight className="w-3 h-3 text-forest shrink-0" />}
          </strong>
          <span className="text-[11px] text-slate-600 block">
            {route.nextTab
              ? `Admins of ${route.nextTab.label} notified to continue until ${route.fundingTargetStage} lands.`
              : 'All stages completed.'}
          </span>
        </div>
      </div>

      <div className="bg-white border border-emerald-200/80 rounded-lg px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
          <Landmark className="w-3.5 h-3.5 text-forest shrink-0" />
          <span className="font-semibold text-ink">{route.fundReleaseInfo.cdfAccountType}:</span>
          <span>{route.fundReleaseInfo.disbursementChannel}</span>
        </div>
        <span className="font-mono text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded tabular-nums">
          {route.fundingStatusLabel}
        </span>
      </div>

      <p className="text-[11px] text-emerald-950 leading-relaxed pt-0.5">
        {route.citizenIndication}
      </p>

      <QrVerificationPass
        refId={refId}
        trackingCode={resolvedCode}
        kindLabel={KIND_HUMAN_LABEL[kind]}
        title={title}
        constituency={constituency}
        status={status}
        stageLabel={route.stage}
        submittedDate={new Date().toISOString().split('T')[0]}
        onOpenLiveDashboard={onOpenLiveDashboard}
        compact
      />
    </div>
  );
};

