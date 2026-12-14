import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  ListOrdered,
  Search,
  ShieldAlert,
  Sparkles,
  Table2,
  TrendingUp,
} from 'lucide-react';
import {
  AnalyticsColumn,
  AnalyticsDatasetScope,
  AnalyticsRepresentationFormat,
  AnalyticsTableRow,
  buildAnalyticsTableCsv,
  buildGroundedAiAnalyticsPayload,
  buildVerifiedAnalyticsReport,
  computePortfolioBreakdowns,
  formatZmwCompact,
  normalizeProvinceName,
  VerifiedAnalyticsReport,
} from '../lib/aiAnalyticsEngine';
import { checkGeminiConfigured } from '../lib/apiBase';

export interface GeminiStructuredAnalysis {
  recommendedFormat: string;
  headline: string;
  narrativeSummary: string;
  keyFindings: string[];
  recommendations: string[];
  followUpPrompts: string[];
}

export interface AnalyticsAiStudioProps {
  scope: AnalyticsDatasetScope;
  apiBaseUrl: string;
  onSelectProject?: (projectId: string) => void;
  onSelectConstituency?: (constituencyName: string) => void;
}

const FORMAT_OPTIONS: {
  id: AnalyticsRepresentationFormat;
  label: string;
  hint: string;
}[] = [
  { id: 'auto', label: 'Auto (AI Choice)', hint: 'Let the engine match format to your question' },
  { id: 'table', label: 'Data Table', hint: 'Structured financial & status matrix' },
  { id: 'ranking', label: 'Ranked Scorecard', hint: 'Ordered top/bottom leaderboard' },
  { id: 'summary', label: 'Executive Brief', hint: 'Narrative synthesis & key highlights' },
  { id: 'metrics', label: 'KPI Breakdown', hint: 'Ratio, utilization & transparency cards' },
  { id: 'audit', label: 'Audit & Risk Ledger', hint: 'Stalled, over-budget & ACC alerts' },
];

const QUICK_PROMPTS: { label: string; query: string; format: AnalyticsRepresentationFormat }[] = [
  {
    label: '10 Provinces Table',
    query: 'Compare all 10 provinces by disbursement and stalled count',
    format: 'table',
  },
  {
    label: 'Top 10 Constituencies',
    query: 'Rank top 10 constituencies by transparency and utilization',
    format: 'ranking',
  },
  {
    label: 'Stalled & High-Risk Audit',
    query: 'Audit stalled projects, over-budget items, and ACC risk anomalies',
    format: 'audit',
  },
  {
    label: 'Sector Execution Metrics',
    query: 'Break down sector budgets, disbursement ratios, and completion metrics',
    format: 'metrics',
  },
  {
    label: 'Executive Portfolio Brief',
    query: 'Summarize overall national CDF performance and citizen oversight priorities',
    format: 'summary',
  },
];

const PROVINCES_LIST = [
  'Central',
  'Copperbelt',
  'Eastern',
  'Luapula',
  'Lusaka',
  'Muchinga',
  'Northern',
  'North-Western',
  'Southern',
  'Western',
];

const SECTORS_LIST = ['Education', 'Health', 'Roads', 'Water', 'Agriculture', 'Youth'];

function formatCellValue(val: string | number | undefined, col: AnalyticsColumn): string {
  if (val === undefined || val === null || val === '') return '-';
  if (typeof val === 'number') {
    if (col.format === 'currency') return formatZmwCompact(val);
    if (col.format === 'percent') return `${val}%`;
    return val.toLocaleString();
  }
  return String(val);
}

export const AnalyticsAiStudio: React.FC<AnalyticsAiStudioProps> = ({
  scope,
  apiBaseUrl,
  onSelectProject,
  onSelectConstituency,
}) => {
  const [queryInput, setQueryInput] = useState(
    'Compare all 10 provinces by disbursement and stalled count'
  );
  const [activeQuery, setActiveQuery] = useState(
    'Compare all 10 provinces by disbursement and stalled count'
  );
  const [requestedFormat, setRequestedFormat] = useState<AnalyticsRepresentationFormat>('auto');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [sectorFilter, setSectorFilter] = useState('');
  const [sortCol, setSortCol] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<GeminiStructuredAnalysis | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiModelUsed, setAiModelUsed] = useState<string | null>(null);
  const lastFetchedKeyRef = useRef<string>('');

  // Always-accurate deterministic report computed from live registry data
  const verifiedReport: VerifiedAnalyticsReport = useMemo(
    () =>
      buildVerifiedAnalyticsReport(activeQuery, requestedFormat, scope, {
        province: provinceFilter || undefined,
        sector: sectorFilter || undefined,
      }),
    [activeQuery, requestedFormat, scope, provinceFilter, sectorFilter]
  );

  const scopedAnomalies = useMemo(() => {
    const breakdowns = computePortfolioBreakdowns(scope);
    if (!provinceFilter) return breakdowns.anomalies;
    const provConstNames = new Set<string>(
      scope.constituencies
        .filter((c) => normalizeProvinceName(c.province) === provinceFilter)
        .map((c) => c.name.toLowerCase())
    );
    return breakdowns.anomalies.filter((a) =>
      Array.from(provConstNames).some((name) => a.constituency.toLowerCase().includes(name))
    );
  }, [scope, provinceFilter]);

  const executeAnalysis = async (
    nextQuery: string,
    nextFormat: AnalyticsRepresentationFormat,
    nextProv: string,
    nextSector: string,
    forceRefresh = false
  ) => {
    const trimmed = nextQuery.trim() || 'Summarize overall CDF performance across all records';
    setActiveQuery(trimmed);
    setSortCol(null);

    const cacheKey = `${trimmed}::${nextProv}::${nextSector}`;
    if (!forceRefresh && lastFetchedKeyRef.current === cacheKey && aiAnalysis) {
      return;
    }

    const computedReport = buildVerifiedAnalyticsReport(trimmed, nextFormat, scope, {
      province: nextProv || undefined,
      sector: nextSector || undefined,
    });

    setAiLoading(true);
    setAiNotice(null);

    try {
      const geminiReady = await checkGeminiConfigured(apiBaseUrl);
      if (!geminiReady) {
        setAiAnalysis(null);
        setAiModelUsed(null);
        lastFetchedKeyRef.current = '';
        setAiNotice(
          'Live Gemini synthesis is offline (API key not configured). Showing verified figures computed directly from the live CDF registry.'
        );
        return;
      }

      const response = await fetch(`${apiBaseUrl}/api/gemini/analytics-query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          requestedFormat: nextFormat,
          verifiedReport: computedReport,
          analyticsSnapshot: buildGroundedAiAnalyticsPayload(scope),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.analysis) {
        setAiAnalysis(null);
        setAiModelUsed(null);
        lastFetchedKeyRef.current = '';
        setAiNotice(
          data?.error ||
            `Live Gemini synthesis unavailable (HTTP ${response.status}). Showing verified figures computed directly from the live CDF registry.`
        );
      } else {
        setAiAnalysis(data.analysis);
        setAiModelUsed(data.model || 'gemini-4-hydrogen');
        lastFetchedKeyRef.current = cacheKey;
        setAiNotice(null);
      }
    } catch {
      setAiAnalysis(null);
      setAiModelUsed(null);
      lastFetchedKeyRef.current = '';
      setAiNotice(
        'Could not reach the AI analytics service. Showing verified figures computed directly from the live CDF registry.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeAnalysis(queryInput, requestedFormat, provinceFilter, sectorFilter, true);
  };

  const handleQuickPrompt = (item: { query: string; format: AnalyticsRepresentationFormat }) => {
    setQueryInput(item.query);
    setRequestedFormat(item.format);
    void executeAnalysis(item.query, item.format, provinceFilter, sectorFilter, true);
  };

  const handleFormatSwitch = (nextFmt: AnalyticsRepresentationFormat) => {
    setRequestedFormat(nextFmt);
    setSortCol(null);
  };

  const handleExportCsv = () => {
    const csv = buildAnalyticsTableCsv(verifiedReport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cdf-ai-analysis-${verifiedReport.resolvedFormat}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const displayedRows: AnalyticsTableRow[] = useMemo(() => {
    if (!sortCol) return verifiedReport.rows;
    const copy = [...verifiedReport.rows];
    copy.sort((a, b) => {
      const av = a[sortCol.key];
      const bv = b[sortCol.key];
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortCol.dir === 'asc' ? av - bv : bv - av;
      }
      return sortCol.dir === 'asc'
        ? String(av ?? '').localeCompare(String(bv ?? ''))
        : String(bv ?? '').localeCompare(String(av ?? ''));
    });
    return copy;
  }, [verifiedReport.rows, sortCol]);

  const toggleSort = (key: string) => {
    setSortCol((prev) => {
      if (!prev || prev.key !== key) return { key, dir: 'desc' };
      return { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' };
    });
  };

  const handleRowEntityClick = (row: AnalyticsTableRow) => {
    if (verifiedReport.datasetSubject === 'projects' && typeof row.id === 'string' && onSelectProject) {
      onSelectProject(row.id);
    } else if (
      verifiedReport.datasetSubject === 'constituencies' &&
      typeof row.name === 'string' &&
      onSelectConstituency
    ) {
      onSelectConstituency(row.name);
    }
  };

  const activeFormat = verifiedReport.resolvedFormat;

  return (
    <div className="space-y-6" data-testid="analytics-ai-studio">
      {/* Control Workspace */}
      <div className="bg-white border border-bo rounded-2xl p-5 md:p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-bo pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest">
              <Sparkles className="w-4 h-4" />
              <span>AI Data Analysis &amp; Custom Representation Studio</span>
            </div>
            <h3 className="font-serif font-extrabold text-xl text-ink">
              Ask in plain English &amp; choose how the numbers are presented
            </h3>
            <p className="text-xs text-mu">
              Zero speculative charts — every figure is audited directly against live constituency, project, and oversight totals.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start md:self-center">
            <button
              type="button"
              data-testid="analytics-export-csv"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-ink font-semibold text-xs px-3.5 py-2 rounded-xl border border-bo cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Natural-Language Query Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-mu absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="analytics-ai-prompt"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Ask e.g. 'Compare Copperbelt and Lusaka provinces in a table' or 'Rank worst 10 constituencies by transparency'..."
                className="w-full bg-slate-50 border border-bo rounded-xl pl-10 pr-4 py-2.5 text-sm text-ink focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <select
                aria-label="Filter analytics by province"
                data-testid="analytics-province-filter"
                value={provinceFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setProvinceFilter(val);
                  if (aiAnalysis) void executeAnalysis(queryInput, requestedFormat, val, sectorFilter);
                }}
                className="bg-slate-50 border border-bo rounded-xl px-3 py-2.5 text-xs font-medium text-ink focus:bg-white focus:outline-none focus:border-forest cursor-pointer"
              >
                <option value="">All Provinces</option>
                {PROVINCES_LIST.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter analytics by sector"
                data-testid="analytics-sector-filter"
                value={sectorFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSectorFilter(val);
                  if (aiAnalysis) void executeAnalysis(queryInput, requestedFormat, provinceFilter, val);
                }}
                className="bg-slate-50 border border-bo rounded-xl px-3 py-2.5 text-xs font-medium text-ink focus:bg-white focus:outline-none focus:border-forest cursor-pointer"
              >
                <option value="">All Sectors</option>
                {SECTORS_LIST.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                data-testid="analytics-ai-submit"
                disabled={aiLoading}
                className="bg-forest hover:bg-leaf text-white font-semibold text-xs px-5 py-2.5 rounded-xl cursor-pointer transition-colors flex items-center gap-2 disabled:opacity-60 shrink-0"
              >
                {aiLoading ? (
                  <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Analyze &amp; Represent
              </button>
            </div>
          </div>

          {/* Representation Format Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-mu">
              Representation Format
            </span>
            <div
              role="group"
              aria-label="Choose representation format"
              className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl"
            >
              {FORMAT_OPTIONS.map((opt) => {
                const isSelected = requestedFormat === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`format-btn-${opt.id}`}
                    title={opt.hint}
                    onClick={() => handleFormatSwitch(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white text-forest shadow-sm'
                        : 'text-mu hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick-Select Presets */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-medium text-mu">Try:</span>
            {QUICK_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleQuickPrompt(item)}
                className="text-xs font-medium bg-slate-50 hover:bg-emerald-50 text-ink hover:text-forest border border-bo rounded-lg px-2.5 py-1 transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </form>
      </div>

      {/* Verified KPI Strip for Current Query Scope */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-testid="analytics-verified-kpis">
        {verifiedReport.kpis.map((kpi) => {
          const toneClass =
            kpi.tone === 'positive'
              ? 'text-emerald-700'
              : kpi.tone === 'danger'
                ? 'text-red-700'
                : kpi.tone === 'warning'
                  ? 'text-amber-700'
                  : 'text-ink';
          return (
            <div key={kpi.label} className="bg-white border border-bo rounded-2xl p-4 shadow-sm space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-mu">{kpi.label}</div>
              <div className={`font-serif font-extrabold text-xl tabular-nums ${toneClass}`}>
                {kpi.value}
              </div>
              <div className="text-xs text-mu">{kpi.detail}</div>
            </div>
          );
        })}
      </div>

      {/* AI Narrative Synthesis OR Honest Offline-Registry Notice */}
      <div className="bg-white border border-bo rounded-2xl p-5 md:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-forest" />
            <h4 className="font-serif font-bold text-base text-ink">
              {aiAnalysis ? aiAnalysis.headline : verifiedReport.title}
            </h4>
          </div>
          <div className="text-[11px] font-medium text-mu">
            {aiModelUsed ? `Gemini Synthesis (${aiModelUsed})` : 'Verified Live Registry Engine'} · View: {activeFormat.toUpperCase()} · {verifiedReport.scopeLabel}
          </div>
        </div>

        {aiLoading && (
          <div className="flex items-center gap-2.5 text-xs text-mu py-2">
            <span className="animate-spin inline-block w-4 h-4 border-2 border-forest border-t-transparent rounded-full" />
            <span>Synthesizing live CDF datasets with exact mathematical verification...</span>
          </div>
        )}

        {aiNotice && !aiLoading && (
          <div
            data-testid="analytics-ai-notice"
            className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900"
          >
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Verified Registry Analysis Active: </span>
              <span>{aiNotice}</span>
            </div>
          </div>
        )}

        {aiAnalysis && !aiLoading && (
          <div className="space-y-4">
            <p className="text-sm text-ink leading-relaxed">{aiAnalysis.narrativeSummary}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 border border-bo rounded-xl p-4 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-forest">
                  Verified Analytical Findings
                </div>
                <ul className="space-y-1.5 text-xs text-ink">
                  {aiAnalysis.keyFindings.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="bg-slate-50 border border-bo rounded-xl p-4 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-ink">
                  Priority Governance Recommendations
                </div>
                <ul className="space-y-1.5 text-xs text-ink">
                  {aiAnalysis.recommendations.map((rec, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="font-mono font-bold text-forest">{i + 1}.</span>
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {aiAnalysis.followUpPrompts?.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-semibold text-mu">Follow-up queries:</span>
                {aiAnalysis.followUpPrompts.map((fp) => (
                  <button
                    key={fp}
                    type="button"
                    onClick={() => {
                      setQueryInput(fp);
                      void executeAnalysis(fp, requestedFormat, provinceFilter, sectorFilter);
                    }}
                    className="text-xs bg-slate-100 hover:bg-emerald-50 text-ink hover:text-forest border border-bo rounded-lg px-2.5 py-1 cursor-pointer transition-colors"
                  >
                    {fp}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* When Gemini is offline or Executive Brief is selected without Gemini, display exact registry highlights */}
        {(!aiAnalysis || activeFormat === 'summary') && !aiLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-50 border border-bo rounded-xl p-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-forest">
                Audited Registry Highlights
              </div>
              <ul className="space-y-1.5 text-xs text-ink">
                {verifiedReport.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="bg-slate-50 border border-bo rounded-xl p-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-ink">
                Recommended Actions
              </div>
              <ul className="space-y-1.5 text-xs text-ink">
                {verifiedReport.recommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono font-bold text-forest">{i + 1}.</span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* REPRESENTATION PANEL: AUDIT RISK ALERTS (shown in audit mode) */}
      {activeFormat === 'audit' && (
        <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4" data-testid="analytics-audit-panel">
          <div className="flex items-center justify-between gap-2 border-b border-bo pb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-600" />
              <h4 className="font-serif font-bold text-base text-ink">
                Prioritized Forensic &amp; Governance Signals ({scopedAnomalies.length})
              </h4>
            </div>
            <span className="text-xs text-mu">Sorted Critical → High → Medium</span>
          </div>

          {scopedAnomalies.length === 0 ? (
            <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              No duplicate NRCs, over-budget disbursements, stalled funded works, or ACC escalations detected in the selected scope.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {scopedAnomalies.map((item, idx) => {
                const badgeClass =
                  item.severity === 'critical'
                    ? 'bg-red-100 text-red-800 border-red-200'
                    : item.severity === 'high'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200';
                return (
                  <div key={`${item.category}-${idx}`} className="border border-bo rounded-xl p-4 space-y-2 bg-slate-50/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">{item.category}</span>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${badgeClass}`}>
                        {item.severity}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-forest">
                      {item.itemLabel} · {item.constituency}
                    </div>
                    <p className="text-xs text-ink leading-relaxed">{item.flag}</p>
                    <p className="text-[11px] text-mu">
                      <span className="font-semibold text-ink">Action:</span> {item.action}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* REPRESENTATION PANEL: RANKED SCORECARD VIEW */}
      {activeFormat === 'ranking' && (
        <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4" data-testid="analytics-ranking-view">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
            <div className="flex items-center gap-2">
              <ListOrdered className="w-4 h-4 text-forest" />
              <h4 className="font-serif font-bold text-base text-ink">{verifiedReport.title}</h4>
            </div>
            <span className="text-xs text-mu">{verifiedReport.subtitle}</span>
          </div>

          <div className="space-y-2.5">
            {displayedRows.map((row, idx) => {
              const primaryLabel =
                String(
                  row.name || row.province || row.sector || row.stream || row.id || `Item ${idx + 1}`
                );
              const scorePct = Number(
                row.avgTransparencyPct ?? row.score ?? row.transparencyPct ?? row.utilizationPct ?? 0
              );
              const budgetVal = Number(row.budget ?? row.totalAmount ?? 0);
              const spentVal = Number(row.spent ?? 0);
              const stalledVal = row.stalledCount !== undefined ? Number(row.stalledCount) : null;
              const clickable =
                (verifiedReport.datasetSubject === 'projects' && Boolean(onSelectProject)) ||
                (verifiedReport.datasetSubject === 'constituencies' && Boolean(onSelectConstituency));

              return (
                <div
                  key={`${primaryLabel}-${idx}`}
                  onClick={() => clickable && handleRowEntityClick(row)}
                  className={`border border-bo rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    clickable ? 'hover:bg-emerald-50/40 cursor-pointer transition-colors' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-ink font-mono font-bold text-xs flex items-center justify-center shrink-0">
                      #{row.rank ?? idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-ink truncate">
                        {primaryLabel}
                        {row.province && row.name ? ` · ${row.province}` : ''}
                      </div>
                      <div className="text-xs text-mu">
                        {row.mp ? `MP: ${row.mp} · ` : ''}
                        {row.projectsCount !== undefined ? `${row.projectsCount} projects · ` : ''}
                        Budget {formatZmwCompact(budgetVal)}
                        {row.spent !== undefined ? ` · Disbursed ${formatZmwCompact(spentVal)}` : ''}
                        {stalledVal !== null && stalledVal > 0 ? ` · ${stalledVal} stalled` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 md:w-56">
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          scorePct >= 65
                            ? 'bg-emerald-600'
                            : scorePct >= 40
                              ? 'bg-amber-500'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, scorePct))}%` }}
                      />
                    </div>
                    <span className="font-mono font-bold text-xs text-ink tabular-nums w-12 text-right">
                      {scorePct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* REPRESENTATION PANEL: KPI METRIC BREAKDOWN CARDS (when metrics format is selected) */}
      {activeFormat === 'metrics' && (
        <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4" data-testid="analytics-metrics-view">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-forest" />
              <h4 className="font-serif font-bold text-base text-ink">
                Metric Breakdown Grid ({verifiedReport.rows.length} groups)
              </h4>
            </div>
            <span className="text-xs text-mu">{verifiedReport.subtitle}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedRows.map((row, idx) => {
              const title = String(row.sector || row.province || row.name || row.stream || `Group ${idx + 1}`);
              const budget = Number(row.budget ?? row.totalAmount ?? 0);
              const spent = Number(row.spent ?? 0);
              const util = Number(row.utilizationPct ?? 0);
              const transp = Number(row.avgTransparencyPct ?? row.score ?? row.transparencyPct ?? 0);
              return (
                <div key={`${title}-${idx}`} className="border border-bo rounded-xl p-4 space-y-3 bg-slate-50/40">
                  <div className="flex items-center justify-between">
                    <h5 className="font-serif font-bold text-sm text-ink">{title}</h5>
                    {row.projectsCount !== undefined && (
                      <span className="text-xs font-mono text-mu">{row.projectsCount} proj</span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <div className="text-[11px] text-mu">Budget</div>
                      <div className="font-mono font-bold text-ink tabular-nums">{formatZmwCompact(budget)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-mu">Disbursed</div>
                      <div className="font-mono font-bold text-emerald-700 tabular-nums">{formatZmwCompact(spent)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-mu">Utilization</div>
                      <div className="font-mono font-semibold text-ink tabular-nums">{util}%</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-mu">Transparency</div>
                      <div className="font-mono font-semibold text-ink tabular-nums">{transp}%</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STRUCTURED DATA TABLE (Rendered as primary representation in 'table'/'summary'/'audit', and as full backing ledger below metrics/ranking) */}
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4" data-testid="analytics-data-table-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
          <div className="flex items-center gap-2">
            <Table2 className="w-4 h-4 text-forest" />
            <h4 className="font-serif font-bold text-base text-ink">
              {activeFormat === 'table'
                ? verifiedReport.title
                : `Supporting Audited Data Table (${verifiedReport.rows.length} rows)`}
            </h4>
          </div>
          <span className="text-xs text-mu">{verifiedReport.subtitle}</span>
        </div>

        {displayedRows.length === 0 ? (
          <div className="text-xs text-mu py-6 text-center bg-slate-50 rounded-xl border border-bo">
            No records matched those exact filters. Clear Province or Sector filters to view the wider portfolio.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" data-testid="analytics-data-table">
              <thead>
                <tr className="border-b border-bo bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-mu">
                  {verifiedReport.columns.map((col) => (
                    <th
                      key={col.key}
                      onClick={() => toggleSort(col.key)}
                      className={`py-2.5 px-3 cursor-pointer select-none hover:text-ink transition-colors whitespace-nowrap ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {col.label}
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {displayedRows.map((row, rowIdx) => {
                  const clickable =
                    (verifiedReport.datasetSubject === 'projects' && Boolean(onSelectProject)) ||
                    (verifiedReport.datasetSubject === 'constituencies' && Boolean(onSelectConstituency));
                  return (
                    <tr
                      key={rowIdx}
                      onClick={() => clickable && handleRowEntityClick(row)}
                      className={
                        clickable
                          ? 'hover:bg-emerald-50/50 cursor-pointer transition-colors'
                          : 'hover:bg-slate-50/70 transition-colors'
                      }
                    >
                      {verifiedReport.columns.map((col, colIdx) => {
                        const raw = row[col.key];
                        const isStalledCell = col.key === 'stalledCount' && Number(raw) > 0;
                        const isStatusStalled = col.key === 'status' && String(raw).toUpperCase() === 'STALLED';
                        return (
                          <td
                            key={col.key}
                            className={`py-2.5 px-3 whitespace-nowrap ${
                              col.align === 'right' ? 'text-right font-mono tabular-nums' : 'text-left'
                            } ${colIdx === 0 ? 'font-semibold text-ink' : 'text-slate-700'} ${
                              isStalledCell || isStatusStalled ? 'text-red-700 font-semibold' : ''
                            }`}
                          >
                            {formatCellValue(raw, col)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
              {verifiedReport.totalsRow && (
                <tfoot>
                  <tr
                    data-testid="analytics-totals-row"
                    className="border-t-2 border-slate-300 bg-slate-50 font-bold text-xs text-ink"
                  >
                    {verifiedReport.columns.map((col) => (
                      <td
                        key={col.key}
                        className={`py-3 px-3 whitespace-nowrap ${
                          col.align === 'right' ? 'text-right font-mono tabular-nums' : 'text-left'
                        }`}
                      >
                        {formatCellValue(verifiedReport.totalsRow?.[col.key], col)}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
