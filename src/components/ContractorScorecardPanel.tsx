import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Film,
  Megaphone,
  Music,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Announcement, ContractorTenderApplication, ExpenditureAttachment, Project } from '../types';
import { compileContractorScorecards, ContractorScorecardItem } from '../lib/contractorScorecard';
import { formatFileSize, getAttachmentKind } from '../lib/appHelpers';
import { zmw } from '../utils';

interface ContractorScorecardPanelProps {
  projects: Project[];
  announcements: Announcement[];
  tenderBids?: ContractorTenderApplication[];
  initialSearch?: string;
  onSelectProject: (project: Project) => void;
  onPreviewAttachment: (att: ExpenditureAttachment) => void;
}

export const ContractorScorecardPanel: React.FC<ContractorScorecardPanelProps> = ({
  projects,
  announcements,
  tenderBids = [],
  initialSearch = '',
  onSelectProject,
  onPreviewAttachment,
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [riskFilter, setRiskFilter] = useState<'All' | 'Strong' | 'Watchlist' | 'High Risk'>('All');
  const [sortBy, setSortBy] = useState<'score' | 'value' | 'stalled' | 'projects'>('score');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
    }
  }, [initialSearch]);

  const scorecards = useMemo(
    () => compileContractorScorecards(projects, announcements, tenderBids),
    [projects, announcements, tenderBids]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = scorecards.filter((c) => {
      if (riskFilter !== 'All' && c.riskLevel !== riskFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.tpin || '').toLowerCase().includes(q) ||
        (c.nccGrade || '').toLowerCase().includes(q) ||
        c.constituencies.some((name) => name.toLowerCase().includes(q)) ||
        c.sectors.some((sec) => sec.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'value') {
      return [...list].sort((a, b) => b.totalDisbursed - a.totalDisbursed);
    }
    if (sortBy === 'stalled') {
      return [...list].sort((a, b) => b.stalledCount + b.flaggedCount - (a.stalledCount + a.flaggedCount));
    }
    if (sortBy === 'projects') {
      return [...list].sort((a, b) => b.projectsCount - a.projectsCount);
    }
    return list;
  }, [scorecards, search, riskFilter, sortBy]);

  const selectedContractor: ContractorScorecardItem | null = useMemo(() => {
    if (filtered.length === 0) return null;
    if (selectedKey) {
      const found = filtered.find((c) => c.key === selectedKey);
      if (found) return found;
    }
    return filtered[0];
  }, [filtered, selectedKey]);

  const totals = useMemo(() => {
    const strong = scorecards.filter((c) => c.riskLevel === 'Strong').length;
    const highRisk = scorecards.filter((c) => c.riskLevel === 'High Risk').length;
    const totalDocs = scorecards.reduce((sum, c) => sum + c.documentationCount, 0);
    return {
      contractorsCount: scorecards.length,
      strong,
      highRisk,
      totalDocs,
    };
  }, [scorecards]);

  return (
    <div className="space-y-6" data-testid="contractor-scorecard-panel">
      {/* Summary Header Strip */}
      <section className="bg-white border border-bo rounded-xl overflow-hidden animate-card-rise">
        <div className="px-5 py-3.5 border-b border-bo flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h3 className="font-serif font-bold text-base text-ink leading-snug">
              Public Contractor Scorecard &amp; Tender History
            </h3>
            <p className="text-xs text-mu mt-0.5">
              Track completion rates, cost variance, stalled/flagged alerts, and verified receipt documentation per contractor.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-700 tabular-nums">
            {totals.contractorsCount} verified contractors
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-bo">
          <div className="p-4 space-y-1">
            <span className="text-[11px] font-medium text-mu block">Active Contractors</span>
            <strong className="font-mono font-semibold text-base text-ink block tabular-nums">
              {totals.contractorsCount}
            </strong>
            <span className="text-[11px] text-mu block">Across live CDF projects</span>
          </div>
          <div className="p-4 space-y-1">
            <span className="text-[11px] font-medium text-mu block">Strong Delivery</span>
            <strong className="font-mono font-semibold text-base text-emerald-700 block tabular-nums">
              {totals.strong}
            </strong>
            <span className="text-[11px] text-mu block">Delivery score ≥ 75%</span>
          </div>
          <div className="p-4 space-y-1">
            <span className="text-[11px] font-medium text-mu block">Oversight Watchlist</span>
            <strong className="font-mono font-semibold text-base text-red-700 block tabular-nums">
              {totals.highRisk}
            </strong>
            <span className="text-[11px] text-mu block">Stalled, flagged, or over-budget</span>
          </div>
          <div className="p-4 space-y-1">
            <span className="text-[11px] font-medium text-mu block">Uploaded Proof Files</span>
            <strong className="font-mono font-semibold text-base text-ink block tabular-nums">
              {totals.totalDocs}
            </strong>
            <span className="text-[11px] text-mu block">Certificates, receipts &amp; invoices</span>
          </div>
        </div>
      </section>

      {/* Filter & Sort Controls */}
      <div className="bg-white border border-bo rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search contractor, constituency or sector..."
              className="w-full pl-9 pr-3.5 py-2 border border-bo rounded-lg text-sm focus:outline-none focus:border-forest"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Filter contractors by performance">
            {(['All', 'Strong', 'Watchlist', 'High Risk'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setRiskFilter(level)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  riskFilter === level
                    ? 'bg-white text-ink font-semibold shadow-sm'
                    : 'text-mu hover:text-ink'
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        <select
          aria-label="Sort contractors"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="px-3 py-2 border border-bo rounded-lg text-xs font-medium bg-white focus:outline-none focus:border-forest cursor-pointer"
        >
          <option value="score">Sort: Delivery Score</option>
          <option value="value">Sort: Total Disbursed</option>
          <option value="stalled">Sort: Stalled &amp; Flagged</option>
          <option value="projects">Sort: Project Count</option>
        </select>
      </div>

      {/* Master-Detail Scorecard Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-bo rounded-xl p-10 text-center space-y-3">
          <Building2 className="w-9 h-9 text-mu mx-auto" />
          <h4 className="font-serif font-bold text-base text-ink">No contractors match this filter</h4>
          <p className="text-xs text-mu max-w-md mx-auto">
            Try clearing your search query or switching back to All contractors to inspect project delivery records.
          </p>
          {(search || riskFilter !== 'All') && (
            <button
              type="button"
              onClick={() => { setSearch(''); setRiskFilter('All'); }}
              className="px-4 py-2 rounded-lg border border-bo bg-white hover:bg-slate-50 text-xs font-semibold text-ink cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Contractor Directory Table */}
          <div className="lg:col-span-7 bg-white border border-bo rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-bo flex items-center justify-between">
              <h4 className="font-serif font-bold text-sm text-ink">Contractor Performance Ranking</h4>
              <span className="text-xs text-mu font-mono tabular-nums">{filtered.length} shown</span>
            </div>
            <div className="divide-y divide-bo max-h-[640px] overflow-y-auto">
              {filtered.map((item) => {
                const isSelected = selectedContractor?.key === item.key;
                const scoreColor =
                  item.riskLevel === 'Strong'
                    ? 'text-emerald-700'
                    : item.riskLevel === 'High Risk'
                      ? 'text-red-700'
                      : 'text-amber-700';

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedKey(item.key)}
                    className={`w-full text-left p-4 flex items-start justify-between gap-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-pale/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-ink truncate">{item.name}</span>
                        {item.riskLevel === 'High Risk' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            High Risk
                          </span>
                        )}
                        {item.riskLevel === 'Strong' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                            Strong
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-mu">
                        {item.constituencies.join(', ')} · {item.sectors.join(', ')}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-700 tabular-nums">
                        <span>{item.projectsCount} {item.projectsCount === 1 ? 'project' : 'projects'}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>{item.onTimeCompletionRatePct}% completion</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className={item.costVariancePct > 0 ? 'text-red-700 font-semibold' : ''}>
                          {item.costVariancePct > 0 ? `+${item.costVariancePct}%` : `${item.costVariancePct}%`} variance
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>{item.documentationCount} docs</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className={`font-mono font-bold text-lg block tabular-nums ${scoreColor}`}>
                        {item.deliveryScore}%
                      </span>
                      <span className="text-[11px] text-mu block">delivery index</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Contractor Dossier */}
          {selectedContractor && (
            <div className="lg:col-span-5 bg-white border border-bo rounded-xl overflow-hidden">
              <div className="px-5 py-4 bg-slate-900 text-white border-b border-slate-800 space-y-1">
                <div className="text-[11px] font-medium text-emerald-400">
                  Contractor Accountability Dossier
                </div>
                <h4 className="font-serif font-bold text-lg text-white leading-snug">
                  {selectedContractor.name}
                </h4>
                <p className="text-xs text-slate-300">
                  {selectedContractor.constituencies.join(', ')}
                  {selectedContractor.nccGrade ? ` · ${selectedContractor.nccGrade}` : ''}
                  {selectedContractor.tpin ? ` · TPIN ${selectedContractor.tpin}` : ''}
                  {selectedContractor.contacts.length > 0 ? ` · ${selectedContractor.contacts.join(', ')}` : ''}
                </p>
              </div>

              <div className="p-5 space-y-5">
                <div className="grid grid-cols-2 border border-bo rounded-lg divide-x divide-y divide-bo bg-slate-50/50">
                  <div className="p-3 space-y-0.5">
                    <span className="text-[11px] text-mu block">Total Contract Budget</span>
                    <strong className="font-mono font-semibold text-sm text-ink block tabular-nums">
                      {zmw(selectedContractor.totalBudgetAllocated)}
                    </strong>
                  </div>
                  <div className="p-3 space-y-0.5">
                    <span className="text-[11px] text-mu block">Total Disbursed</span>
                    <strong className="font-mono font-semibold text-sm text-emerald-700 block tabular-nums">
                      {zmw(selectedContractor.totalDisbursed)}
                    </strong>
                  </div>
                  <div className="p-3 space-y-0.5">
                    <span className="text-[11px] text-mu block">Stalled / Flagged</span>
                    <strong className={`font-mono font-semibold text-sm block tabular-nums ${
                      selectedContractor.stalledCount + selectedContractor.flaggedCount > 0 ? 'text-red-700' : 'text-ink'
                    }`}>
                      {selectedContractor.stalledCount} stalled · {selectedContractor.flaggedCount} flagged
                    </strong>
                  </div>
                  <div className="p-3 space-y-0.5">
                    <span className="text-[11px] text-mu block">Avg Transparency</span>
                    <strong className="font-mono font-semibold text-sm text-ink block tabular-nums">
                      {selectedContractor.avgTransparencyPct}%
                    </strong>
                  </div>
                </div>

                {/* Assigned Projects */}
                <div className="space-y-2.5">
                  <h5 className="text-xs font-semibold text-ink">
                    Projects Handled ({selectedContractor.projects.length})
                  </h5>
                  <div className="divide-y divide-bo border border-bo rounded-lg max-h-56 overflow-y-auto">
                    {selectedContractor.projects.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectProject(p)}
                        className="w-full text-left p-3 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-ink truncate">{p.name}</div>
                          <div className="text-[11px] text-mu mt-0.5 tabular-nums">
                            {p.constituency} · {p.status} · {zmw(p.spent)} / {zmw(p.budget)}
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-forest shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Uploaded Certificates & Receipts */}
                <div className="space-y-2.5 border-t border-bo pt-4">
                  <h5 className="text-xs font-semibold text-ink flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-forest" />
                    <span>Uploaded Certificates &amp; Receipts ({selectedContractor.attachments.length})</span>
                  </h5>
                  {selectedContractor.attachments.length === 0 ? (
                    <p className="text-xs text-mu">
                      No completion certificates or expenditure documents have been logged for this contractor yet.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {selectedContractor.attachments.map((rec) => {
                        const kind = getAttachmentKind(rec.attachment.name, rec.attachment.type, rec.attachment.dataUrl);
                        const sizeLabel = formatFileSize(rec.attachment.size);
                        return (
                          <button
                            key={`${rec.projectId}-${rec.attachment.id}`}
                            type="button"
                            onClick={() => onPreviewAttachment(rec.attachment)}
                            className="border border-bo bg-slate-50 hover:border-forest hover:bg-emerald-50/40 rounded-lg p-1.5 flex items-center gap-2 text-left cursor-pointer transition-colors"
                            title={`${rec.attachment.name} (${rec.projectName})`}
                          >
                            {kind === 'image' ? (
                              <img src={rec.attachment.dataUrl} alt={rec.attachment.name} className="w-8 h-8 rounded object-cover shrink-0" />
                            ) : kind === 'video' ? (
                              <Film className="w-4 h-4 text-purple-600 shrink-0" />
                            ) : kind === 'excel' ? (
                              <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                            ) : kind === 'audio' ? (
                              <Music className="w-4 h-4 text-amber-600 shrink-0" />
                            ) : (
                              <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                            )}
                            <span className="text-[11px] font-medium text-ink max-w-[130px] truncate">
                              {rec.attachment.name}
                            </span>
                            {sizeLabel && <span className="text-[10px] text-mu font-mono">{sizeLabel}</span>}
                            <Eye className="w-3 h-3 text-mu shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Matching Tender History */}
                <div className="space-y-2.5 border-t border-bo pt-4">
                  <h5 className="text-xs font-semibold text-ink flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5 text-forest" />
                    <span>Related Tender Notices ({selectedContractor.tenderAnnouncements.length})</span>
                  </h5>
                  {selectedContractor.tenderAnnouncements.length === 0 ? (
                    <p className="text-xs text-mu">
                      No matching Tender notices posted in the Announcements board for {selectedContractor.constituencies.join(', ')} yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedContractor.tenderAnnouncements.slice(0, 4).map((ann) => (
                        <div key={ann.id} className="border border-bo rounded-lg p-2.5 bg-slate-50/70 space-y-1">
                          <div className="text-xs font-semibold text-ink">{ann.title}</div>
                          <div className="text-[11px] text-mu">
                            {ann.constituency || 'National'} · {ann.date}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
