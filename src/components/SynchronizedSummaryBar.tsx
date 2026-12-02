import React from 'react';
import { DashboardSummary } from '../lib/cdfCalculations';
import { zmw } from '../utils';

interface SynchronizedSummaryBarProps {
  summary: DashboardSummary;
  title: string;
  subtitle?: string;
  constScope?: string | null;
  filteredProjectsCount?: number;
  testId?: string;
}

export const SynchronizedSummaryBar: React.FC<SynchronizedSummaryBarProps> = ({
  summary,
  title,
  subtitle,
  constScope,
  filteredProjectsCount,
  testId,
}) => {
  const showFilterNote =
    typeof filteredProjectsCount === 'number' && filteredProjectsCount !== summary.projectsCount;

  return (
    <div
      data-testid={testId}
      className="bg-white border border-bo rounded-2xl p-4 sm:p-5 shadow-sm space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo/60 pb-2.5">
        <div>
          <h3 className="font-serif font-bold text-sm text-ink">{title}</h3>
          {subtitle && <p className="text-[11px] text-mu mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {showFilterNote && (
            <span className="font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-md tabular-nums">
              Showing {filteredProjectsCount} of {summary.projectsCount} projects
            </span>
          )}
          <span className="font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-md tabular-nums">
            {constScope
              ? `${constScope} Scope (${summary.constituenciesCount} constituency)`
              : `National Live Registry (${summary.constituenciesCount} constituencies)`}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-slate-50 border border-bo/70 rounded-xl p-3">
          <span className="text-[10px] font-semibold text-mu uppercase block">CDF Allocation</span>
          <strong className="font-serif font-extrabold text-sm text-forest block mt-0.5 tabular-nums">
            {zmw(summary.totalConstituencyAllocation)}
          </strong>
          <span className="text-[10px] text-mu block mt-0.5 tabular-nums">
            {summary.constituenciesCount} {summary.constituenciesCount === 1 ? 'constituency' : 'constituencies'}
          </span>
        </div>

        <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-3">
          <span className="text-[10px] font-semibold text-mu uppercase block">Project Budgets</span>
          <strong className="font-serif font-extrabold text-sm text-blue-800 block mt-0.5 tabular-nums">
            {zmw(summary.totalProjectBudget)}
          </strong>
          <span className="text-[10px] text-mu block mt-0.5 tabular-nums">
            {summary.projectsCount} total projects
          </span>
        </div>

        <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-3">
          <span className="text-[10px] font-semibold text-mu uppercase block">Total Disbursed</span>
          <strong className="font-serif font-extrabold text-sm text-emerald-700 block mt-0.5 tabular-nums">
            {zmw(summary.totalDisbursed)}
          </strong>
          <span className="text-[10px] text-emerald-800/80 block mt-0.5 tabular-nums">
            {summary.disbursementRatioPct.toFixed(1)}% of project budgets
          </span>
        </div>

        <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3">
          <span className="text-[10px] font-semibold text-mu uppercase block">Allocation Remaining</span>
          <strong className="font-serif font-extrabold text-sm text-amber-800 block mt-0.5 tabular-nums">
            {zmw(summary.totalAllocationRemaining)}
          </strong>
          <span className="text-[10px] text-mu block mt-0.5 tabular-nums">
            {summary.allocationUtilizationPct.toFixed(1)}% allocation used
          </span>
        </div>

        <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-3">
          <span className="text-[10px] font-semibold text-mu uppercase block">Transparency Avg</span>
          <strong className="font-serif font-extrabold text-sm text-indigo-800 block mt-0.5 tabular-nums">
            {summary.avgProjectTransparencyPct}% Proj · {summary.avgConstituencyTransparencyPct}% Const
          </strong>
          <span className="text-[10px] text-mu block mt-0.5 tabular-nums">
            {summary.completeCount} complete · {summary.ongoingCount} ongoing
          </span>
        </div>

        <div className="bg-red-50/50 border border-red-100 rounded-xl p-3">
          <span className="text-[10px] font-semibold text-mu uppercase block">Stalled &amp; Oversight</span>
          <strong className="font-serif font-extrabold text-sm text-red-700 block mt-0.5 tabular-nums">
            {summary.stalledCount} Stalled · {summary.plannedCount} Planned
          </strong>
          <span className="text-[10px] text-mu block mt-0.5 tabular-nums">
            {summary.reportsCount} reports ({summary.accReportsCount} ACC) · {summary.requestsCount} reqs
          </span>
        </div>
      </div>
    </div>
  );
};
