import React, { useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, Landmark, Search } from 'lucide-react';
import { Application, CashbookVoucherRecord, ProjectRequest } from '../types';
import { buildStageMovementRows } from '../lib/sequentialWorkflow';
import { AdminWorkflowTabId, getStageRouteDescriptor } from '../lib/stageWorkflowRouting';
import { computePlgoSlaStatus } from '../lib/mlgrdWorkflowRules';

interface StageMovementTableProps {
  requests: ProjectRequest[];
  applications: Application[];
  vouchers: CashbookVoucherRecord[];
  zmw: (n: number) => string;
  onNavigateDepartment?: (tabId: AdminWorkflowTabId) => void;
}

export const StageMovementTable: React.FC<StageMovementTableProps> = ({
  requests,
  applications,
  vouchers,
  zmw,
  onNavigateDepartment,
}) => {
  const [kindFilter, setKindFilter] = useState<'ALL' | 'request' | 'application'>('request');
  const [phaseFilter, setPhaseFilter] = useState<'ALL' | 'ACTIVE' | 'FUNDED' | 'DEFERRED'>('ALL');
  const [search, setSearch] = useState('');

  const allRows = useMemo(
    () => buildStageMovementRows({ requests, applications, vouchers }),
    [requests, applications, vouchers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((row) => {
      if (kindFilter !== 'ALL' && row.kind !== kindFilter) return false;
      if (phaseFilter === 'ACTIVE' && (row.isFundingLanded || row.isRejected)) return false;
      if (phaseFilter === 'FUNDED' && !row.isFundingLanded) return false;
      if (phaseFilter === 'DEFERRED' && !row.isRejected) return false;
      if (!q) return true;
      return `${row.id} ${row.title} ${row.applicantOrProposer} ${row.constituency} ${row.currentStage} ${row.currentDepartment} ${row.lastReviewRef} ${row.treasuryRefOrFolio}`
        .toLowerCase()
        .includes(q);
    });
  }, [allRows, kindFilter, phaseFilter, search]);

  return (
    <section
      className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4"
      data-testid="stage-movement-table"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-bo pb-3">
        <div>
          <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
            <Landmark className="w-4 h-4 text-forest shrink-0" />
            <span>Departmental Stage Movement &amp; Progression Table</span>
          </h3>
          <p className="text-xs text-mu mt-0.5">
            Read-only live ledger showing how approved citizen requests and support applications are sequentially moving across downstream departments, PLGO 14-working-day SLA gates, Treasury vouchers, and Cashbook releases.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'request', label: 'Project Requests' },
                { id: 'application', label: 'Support Apps' },
                { id: 'ALL', label: 'All Files' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKindFilter(opt.id)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
                  kindFilter === opt.id
                    ? 'bg-white text-forest shadow-sm'
                    : 'text-mu hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter stage movement phase"
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value as any)}
            className="text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-1.5"
          >
            <option value="ALL">All Stages ({allRows.length})</option>
            <option value="ACTIVE">Pre-Release / In Review</option>
            <option value="FUNDED">Funding Released / Live</option>
            <option value="DEFERRED">Rejected / Deferred</option>
          </select>
        </div>
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search movement table by Ref ID, title, department, review minute, or Cashbook Folio..."
          className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-bo rounded-xl focus:bg-white focus:outline-none focus:border-forest"
        />
      </div>

      {filtered.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-bo bg-slate-50 text-mu font-semibold text-[11px]">
                <th className="p-2.5">Ref &amp; Submission</th>
                <th className="p-2.5">Current Stage &amp; Department</th>
                <th className="p-2.5">Next Sequential Step</th>
                <th className="p-2.5">Last Departmental Review</th>
                <th className="p-2.5">Treasury &amp; Cashbook</th>
                <th className="p-2.5 text-right">Department</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-bo/60">
              {filtered.map((row) => {
                const route = getStageRouteDescriptor(
                  row.kind,
                  row.currentStage
                );
                const plgoSla = computePlgoSlaStatus(row.currentStage, row.updatedAt);
                return (
                  <tr key={`${row.kind}-${row.id}`} className="hover:bg-slate-50/70">
                    <td className="p-2.5 align-top">
                      <div className="font-mono font-bold text-ink">{row.id}</div>
                      <div className="font-semibold text-ink">{row.title}</div>
                      <div className="text-[11px] text-mu">
                        {row.applicantOrProposer} · {row.constituency}
                        {row.amountZmw > 0 ? ` · ${zmw(row.amountZmw)}` : ''}
                      </div>
                    </td>

                    <td className="p-2.5 align-top">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${
                          row.isRejected
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : row.isFundingLanded
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-sky-50 text-sky-900 border-sky-200'
                        }`}
                      >
                        {row.isRejected
                          ? row.currentStage
                          : `Stage ${row.stageNumber}/${row.totalStages}: ${row.currentStage}`}
                      </span>
                      <div className="text-[11px] font-medium text-ink mt-1">
                        Desk: {row.currentDepartment}
                      </div>
                      {plgoSla.applicable && !row.isRejected && (
                        <div
                          className={`text-[10px] font-mono mt-0.5 ${
                            plgoSla.status === 'Overdue'
                              ? 'text-red-700 font-bold'
                              : plgoSla.status === 'Due Soon'
                                ? 'text-amber-800 font-semibold'
                                : 'text-forest'
                          }`}
                        >
                          {plgoSla.label}
                        </div>
                      )}
                    </td>

                    <td className="p-2.5 align-top">
                      {row.nextStage && row.nextDepartment ? (
                        <div className="space-y-0.5">
                          <div className="font-semibold text-forest inline-flex items-center gap-1">
                            <ArrowRight className="w-3 h-3 shrink-0" />
                            <span>{row.nextStage}</span>
                          </div>
                          <div className="text-[11px] text-mu">
                            Dept: {row.nextDepartment}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-mu">
                          {row.isRejected ? 'Closed / Deferred' : 'Final Stage Active'}
                        </span>
                      )}
                    </td>

                    <td className="p-2.5 align-top max-w-[240px]">
                      <div className="font-semibold text-ink text-[11px]">
                        {row.lastReviewer}
                        {row.lastReviewRef !== '—' ? (
                          <span className="font-mono text-forest ml-1.5">
                            [{row.lastReviewRef}]
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-mu line-clamp-2 mt-0.5">
                        {row.lastReviewNote}
                      </p>
                    </td>

                    <td className="p-2.5 align-top">
                      <div
                        className={`text-[11px] font-semibold ${
                          row.isFundingLanded ? 'text-emerald-700' : 'text-amber-800'
                        }`}
                      >
                        {row.treasuryStatus}
                      </div>
                      <div className="text-[10px] font-mono text-mu mt-0.5">
                        {row.treasuryRefOrFolio}
                      </div>
                    </td>

                    <td className="p-2.5 align-top text-right whitespace-nowrap">
                      {onNavigateDepartment &&
                        !row.isRejected &&
                        route.currentTab.tabId !== 'requests' && (
                          <button
                            type="button"
                            onClick={() => onNavigateDepartment(route.currentTab.tabId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-bo bg-white hover:bg-slate-50 text-[11px] font-semibold text-forest cursor-pointer"
                          >
                            <span>{row.currentDepartment}</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-mu italic py-6 text-center">
          No records match the selected movement filter.
        </p>
      )}
    </section>
  );
};
