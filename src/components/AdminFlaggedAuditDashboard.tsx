import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Flag,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { Project } from '../types';
import {
  buildFlaggedAuditCsv,
  extractDisplayedProjectsForBulkClear,
  filterFlaggedAuditRows,
  FlaggedProjectAuditRow,
  summarizeFlaggedAudit,
} from '../lib/flaggedAudit';
import { sLabel, zmw } from '../utils';

interface AdminFlaggedAuditDashboardProps {
  rows: FlaggedProjectAuditRow[];
  constScope: string | null;
  totalRawFlaggedIds: number;
  onInspectEdit: (project: Project) => void;
  onViewLedger: (project: Project) => void;
  onUpdateStatus: (id: string, nextStatus: Project['status'], pct: number) => Promise<void>;
  onClearFlag: (project: Project) => Promise<void>;
  onClearAllFlags: (projects: Project[]) => Promise<void>;
  onGoToProjects: () => void;
}

export const AdminFlaggedAuditDashboard: React.FC<AdminFlaggedAuditDashboardProps> = ({
  rows,
  constScope,
  totalRawFlaggedIds,
  onInspectEdit,
  onViewLedger,
  onUpdateStatus,
  onClearFlag,
  onClearAllFlags,
  onGoToProjects,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [bulkClearing, setBulkClearing] = useState(false);

  const summary = useMemo(() => summarizeFlaggedAudit(rows), [rows]);

  const filteredRows = useMemo(
    () => filterFlaggedAuditRows(rows, searchQuery, statusFilter, severityFilter),
    [rows, searchQuery, statusFilter, severityFilter]
  );

  const handleExportCsv = () => {
    const csv = buildFlaggedAuditCsv(filteredRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cdf-flagged-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkClearDisplayed = async () => {
    const projectsToClear = extractDisplayedProjectsForBulkClear(filteredRows);
    if (projectsToClear.length === 0 || bulkClearing || clearingAll) return;
    setBulkClearing(true);
    setConfirmClearAll(false);
    try {
      await onClearAllFlags(projectsToClear);
    } finally {
      setBulkClearing(false);
    }
  };

  return (
    <div data-testid="admin-flagged-audit-view" className="space-y-6">
      {/* Header & Actions */}
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-red-600" />
            <h3 className="font-serif font-bold text-lg text-ink">
              Admin Dashboard — Flagged Projects Audit
            </h3>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
              {constScope ? `${constScope} Scoped` : 'National Audit Queue'}
            </span>
          </div>
          <p className="text-xs text-mu">
            Compiles all projects marked with a monitoring flag (🚩) for prioritized review, expenditure verification, status updates, and flag resolution.
          </p>
          {constScope && totalRawFlaggedIds > rows.length && (
            <p className="text-[11px] text-amber-700 font-medium">
              Note: {totalRawFlaggedIds - rows.length} flagged project(s) belong to other constituencies outside your {constScope} scope.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-bo bg-white hover:bg-bg disabled:opacity-50 text-xs font-semibold text-ink transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Audit CSV
          </button>

          {rows.length > 0 && !confirmClearAll && (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Resolve All ({rows.length})
            </button>
          )}

          {rows.length > 0 && confirmClearAll && (
            <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-red-700">Clear all {rows.length} flags?</span>
              <button
                type="button"
                disabled={clearingAll}
                onClick={async () => {
                  setClearingAll(true);
                  try {
                    await onClearAllFlags(rows.map((r) => r.project));
                    setConfirmClearAll(false);
                  } finally {
                    setClearingAll(false);
                  }
                }}
                className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
              >
                {clearingAll ? 'Clearing...' : 'Confirm'}
              </button>
              <button
                type="button"
                disabled={clearingAll}
                onClick={() => setConfirmClearAll(false)}
                className="px-2 py-1 rounded-lg bg-white border border-bo text-ink text-[11px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-bo rounded-2xl p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-mu">Flagged for Audit</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-serif font-bold text-ink tabular-nums">{summary.totalFlagged}</span>
            <span className="text-[11px] font-semibold text-red-600">
              {summary.criticalCount} critical · {summary.stalledCount} stalled
            </span>
          </div>
        </div>
        <div className="bg-white border border-bo rounded-2xl p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-mu">Budget Under Audit</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-serif font-bold text-ink tabular-nums">{zmw(summary.totalBudgetAtRisk)}</span>
            <span className="text-[11px] text-emerald-700 font-semibold tabular-nums">
              Used: {zmw(summary.totalSpent)}
            </span>
          </div>
        </div>
        <div className="bg-white border border-bo rounded-2xl p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-mu">Avg Transparency</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span
              className={`text-2xl font-serif font-bold tabular-nums ${
                summary.totalFlagged === 0
                  ? 'text-ink'
                  : summary.avgTransparencyPct >= 70
                    ? 'text-emerald-700'
                    : summary.avgTransparencyPct >= 45
                      ? 'text-amber-600'
                      : 'text-red-600'
              }`}
            >
              {summary.avgTransparencyPct}%
            </span>
            <span className="text-[11px] font-semibold text-mu">
              {summary.overBudgetCount} over-budget
            </span>
          </div>
        </div>
        <div className="bg-white border border-bo rounded-2xl p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-mu">Linked Citizen Reports</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-serif font-bold text-ink tabular-nums">{summary.totalRelatedReports}</span>
            <span className="text-[11px] font-semibold text-red-600">
              {summary.totalAccReports} ACC escalated
            </span>
          </div>
        </div>
      </div>

      {/* Filters + Audit Table */}
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search flagged audit projects"
              placeholder="Filter flagged projects by name, ID, constituency, MP, or contractor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 border border-bo rounded-xl text-xs bg-white focus:outline-none focus:border-forest"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter flagged audit by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="px-3 py-2 border border-bo rounded-xl text-xs bg-white focus:outline-none focus:border-forest"
            >
              <option value="">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High Risk</option>
              <option value="medium">Standard Review</option>
            </select>
            <select
              aria-label="Filter flagged audit by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-bo rounded-xl text-xs bg-white focus:outline-none focus:border-forest"
            >
              <option value="">All Statuses</option>
              <option value="planned">Planned</option>
              <option value="ongoing">Ongoing</option>
              <option value="stalled">Stalled</option>
              <option value="complete">Complete</option>
            </select>
            <button
              type="button"
              data-testid="bulk-clear-flagged-btn"
              aria-label={`Bulk clear audit flags from ${filteredRows.length} displayed project(s)`}
              disabled={filteredRows.length === 0 || bulkClearing || clearingAll}
              onClick={handleBulkClearDisplayed}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-100 disabled:border-bo disabled:text-mu text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {bulkClearing
                ? 'Clearing...'
                : filteredRows.length > 0
                  ? `Bulk Clear (${filteredRows.length})`
                  : 'Bulk Clear'}
            </button>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="py-12 px-4 text-center border border-dashed border-bo rounded-2xl bg-bg/40 space-y-3">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-emerald-50 text-emerald-700">
              <Flag className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h4 className="font-serif font-bold text-base text-ink">No flagged projects in the audit queue</h4>
              <p className="text-xs text-mu max-w-md mx-auto">
                Flag any project with 🚩 in the Projects registry to compile it here for priority compliance and expenditure audit.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToProjects}
              className="bg-forest hover:bg-leaf text-white px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Browse Projects Registry
            </button>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="py-10 text-center text-xs text-mu border border-dashed border-bo rounded-xl">
            No flagged projects match your current search or filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table data-testid="flagged-audit-table" className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-bg/60 border-b border-bo text-[10px] font-bold uppercase tracking-wider text-mu">
                  <th className="py-2.5 px-3">Priority &amp; Audit Signals</th>
                  <th className="py-2.5 px-3">Project &amp; Location</th>
                  <th className="py-2.5 px-3">Budget &amp; Spend</th>
                  <th className="py-2.5 px-3">Transparency &amp; Logs</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Audit Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-bo/60">
                {filteredRows.map((row) => {
                  const {
                    project,
                    metrics,
                    resolvedMp,
                    severity,
                    riskReasons,
                    relatedReportsCount,
                    accReportsCount,
                  } = row;
                  const isBusy = busyId === project.id;

                  return (
                    <tr key={project.id} className="hover:bg-slate-50/80 transition-colors align-top">
                      <td className="py-3 px-3 space-y-1.5 min-w-[155px]">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            severity === 'critical'
                              ? 'bg-red-100 text-red-700'
                              : severity === 'high'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {severity === 'critical' && <AlertTriangle className="w-3 h-3" />}
                          {severity === 'critical' ? 'Critical' : severity === 'high' ? 'High Risk' : 'Review'}
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {riskReasons
                            .filter((r) => r !== 'Flagged for Review')
                            .map((reason) => (
                              <span
                                key={reason}
                                className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-bg border border-bo text-ink"
                              >
                                {reason}
                              </span>
                            ))}
                        </div>
                      </td>

                      <td className="py-3 px-3 min-w-[200px]">
                        <div className="font-semibold text-ink text-xs leading-snug">{project.name}</div>
                        <div className="text-[10px] text-mu mt-0.5">
                          {project.id} · {project.constituency} ({project.province}) · {project.sector}
                        </div>
                        <div className="text-[10px] text-ink/80 mt-0.5">MP: {resolvedMp}</div>
                        {metrics.latestContractor && (
                          <div className="text-[10px] text-mu">Contractor: {metrics.latestContractor}</div>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums">
                        <div className="font-semibold text-ink">Budget: {zmw(metrics.budget)}</div>
                        <div className="text-[11px] text-emerald-700">Used: {zmw(metrics.spent)}</div>
                        <div
                          className={`text-[10px] ${
                            metrics.overBudget ? 'text-red-600 font-bold' : 'text-amber-700'
                          }`}
                        >
                          {metrics.overBudget
                            ? `Over by ${zmw(metrics.overBudgetAmount)}`
                            : `Remaining: ${zmw(metrics.remaining)}`}
                        </div>
                        <div className="text-[10px] text-mu mt-0.5">{metrics.utilizationPct.toFixed(1)}% utilized</div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div
                          className={`font-mono font-bold text-xs tabular-nums ${
                            metrics.transparencyPct >= 75
                              ? 'text-emerald-700'
                              : metrics.transparencyPct >= 45
                                ? 'text-amber-600'
                                : 'text-red-600'
                          }`}
                        >
                          {metrics.transparencyPct}% transp.
                        </div>
                        <div className="text-[10px] text-mu mt-0.5">
                          {metrics.documentedLogsCount}/{metrics.dailyLogsCount} verified log(s)
                        </div>
                        {relatedReportsCount > 0 && (
                          <div className="text-[10px] font-semibold text-red-600 mt-0.5">
                            {relatedReportsCount} report(s){accReportsCount > 0 ? ` · ${accReportsCount} ACC` : ''}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <select
                          aria-label={`Audit status for ${project.name}`}
                          value={project.status}
                          disabled={isBusy}
                          onChange={async (e) => {
                            const nextStatus = e.target.value as Project['status'];
                            setBusyId(project.id);
                            try {
                              await onUpdateStatus(project.id, nextStatus, metrics.pct);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-2 py-1.5 border border-bo rounded-lg text-xs font-semibold bg-white focus:outline-none focus:border-forest"
                        >
                          <option value="planned">{sLabel('planned')}</option>
                          <option value="ongoing">{sLabel('ongoing')}</option>
                          <option value="stalled">{sLabel('stalled')}</option>
                          <option value="complete">{sLabel('complete')}</option>
                        </select>
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectEdit(project)}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-lg font-semibold text-[11px] cursor-pointer"
                          >
                            Inspect &amp; Log
                          </button>
                          <button
                            type="button"
                            aria-label={`Open public ledger for ${project.name}`}
                            onClick={() => onViewLedger(project)}
                            className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-ink px-2.5 py-1.5 rounded-lg font-semibold text-[11px] cursor-pointer"
                          >
                            Ledger
                            <ExternalLink className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || bulkClearing || clearingAll}
                            onClick={async () => {
                              setBusyId(project.id);
                              try {
                                await onClearFlag(project);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 px-2.5 py-1.5 rounded-lg font-semibold text-[11px] disabled:opacity-50 cursor-pointer"
                          >
                            {isBusy ? 'Clearing...' : 'Clear Flag'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
