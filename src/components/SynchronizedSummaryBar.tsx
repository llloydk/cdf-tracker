import React from 'react';
import { DashboardSummary } from '../lib/cdfCalculations';
import { zmw } from '../utils';

export interface SynchronizedSummaryLabels {
  showingFiltered?: string;
  scopeText?: string;
  cdfAllocation?: string;
  constituencyUnit?: string;
  projectBudgets?: string;
  totalProjectsCount?: string;
  totalDisbursed?: string;
  pctOfBudgets?: string;
  allocationRemaining?: string;
  pctAllocUsed?: string;
  transparencyAvg?: string;
  projConstAvg?: string;
  completeOngoing?: string;
  stalledOversight?: string;
  stalledPlanned?: string;
  reportsReqs?: string;
}

interface SynchronizedSummaryBarProps {
  summary: DashboardSummary;
  title: string;
  subtitle?: string;
  constScope?: string | null;
  filteredProjectsCount?: number;
  testId?: string;
  labels?: SynchronizedSummaryLabels;
  actionSlot?: React.ReactNode;
}

export const SynchronizedSummaryBar: React.FC<SynchronizedSummaryBarProps> = ({
  summary,
  title,
  subtitle,
  constScope,
  filteredProjectsCount,
  testId,
  labels,
  actionSlot,
}) => {
  const showFilterNote =
    typeof filteredProjectsCount === 'number' && filteredProjectsCount !== summary.projectsCount;

  return (
    <section
      data-testid={testId}
      className="bg-white border border-bo rounded-xl overflow-hidden animate-card-rise"
    >
      <div className="px-5 py-3.5 border-b border-bo flex flex-wrap items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-serif font-bold text-base text-ink leading-snug">{title}</h3>
          {subtitle && <p className="text-xs text-mu mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-mu tabular-nums">
          {showFilterNote && (
            <>
              <span className="font-semibold text-forest">
                {labels?.showingFiltered ?? `Showing ${filteredProjectsCount} of ${summary.projectsCount} projects`}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="font-medium text-slate-700">
            {labels?.scopeText ?? (constScope
              ? `${constScope} Scope (${summary.constituenciesCount} constituency)`
              : `National Live Registry (${summary.constituenciesCount} constituencies)`)}
          </span>
          {actionSlot}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-bo">
        <div className="p-4 space-y-1 transition-colors duration-150 hover:bg-slate-50/75">
          <span className="text-[11px] font-medium text-mu block">{labels?.cdfAllocation ?? 'CDF Allocation'}</span>
          <strong className="font-mono font-semibold text-base text-ink block tabular-nums">
            {zmw(summary.totalConstituencyAllocation)}
          </strong>
          <span className="text-[11px] text-mu block tabular-nums">
            {labels?.constituencyUnit ?? `${summary.constituenciesCount} ${summary.constituenciesCount === 1 ? 'constituency' : 'constituencies'}`}
          </span>
        </div>

        <div className="p-4 space-y-1 transition-colors duration-150 hover:bg-slate-50/75">
          <span className="text-[11px] font-medium text-mu block">{labels?.projectBudgets ?? 'Project Budgets'}</span>
          <strong className="font-mono font-semibold text-base text-ink block tabular-nums">
            {zmw(summary.totalProjectBudget)}
          </strong>
          <span className="text-[11px] text-mu block tabular-nums">
            {labels?.totalProjectsCount ?? `${summary.projectsCount} total projects`}
          </span>
        </div>

        <div className="p-4 space-y-1 transition-colors duration-150 hover:bg-slate-50/75">
          <span className="text-[11px] font-medium text-mu block">{labels?.totalDisbursed ?? 'Total Disbursed'}</span>
          <strong className="font-mono font-semibold text-base text-emerald-700 block tabular-nums">
            {zmw(summary.totalDisbursed)}
          </strong>
          <span className="text-[11px] text-mu block tabular-nums">
            {labels?.pctOfBudgets ?? `${summary.disbursementRatioPct.toFixed(1)}% of project budgets`}
          </span>
        </div>

        <div className="p-4 space-y-1 transition-colors duration-150 hover:bg-slate-50/75">
          <span className="text-[11px] font-medium text-mu block">{labels?.allocationRemaining ?? 'Allocation Remaining'}</span>
          <strong className="font-mono font-semibold text-base text-amber-700 block tabular-nums">
            {zmw(summary.totalAllocationRemaining)}
          </strong>
          <span className="text-[11px] text-mu block tabular-nums">
            {labels?.pctAllocUsed ?? `${summary.allocationUtilizationPct.toFixed(1)}% allocation used`}
          </span>
        </div>

        <div className="p-4 space-y-1 transition-colors duration-150 hover:bg-slate-50/75">
          <span className="text-[11px] font-medium text-mu block">{labels?.transparencyAvg ?? 'Transparency Avg'}</span>
          <strong className="font-mono font-semibold text-base text-ink block tabular-nums">
            {labels?.projConstAvg ?? `${summary.avgProjectTransparencyPct}% Proj · ${summary.avgConstituencyTransparencyPct}% Const`}
          </strong>
          <span className="text-[11px] text-mu block tabular-nums">
            {labels?.completeOngoing ?? `${summary.completeCount} complete · ${summary.ongoingCount} ongoing`}
          </span>
        </div>

        <div className="p-4 space-y-1 transition-colors duration-150 hover:bg-slate-50/75">
          <span className="text-[11px] font-medium text-mu block">{labels?.stalledOversight ?? 'Stalled & Oversight'}</span>
          <strong className="font-mono font-semibold text-base text-red-700 block tabular-nums">
            {labels?.stalledPlanned ?? `${summary.stalledCount} Stalled · ${summary.plannedCount} Planned`}
          </strong>
          <span className="text-[11px] text-mu block tabular-nums">
            {labels?.reportsReqs ?? `${summary.reportsCount} reports (${summary.accReportsCount} ACC) · ${summary.requestsCount} reqs`}
          </span>
        </div>
      </div>
    </section>
  );
};
