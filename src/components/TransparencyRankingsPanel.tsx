import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Award, BarChart2, MapPin, ShieldCheck } from 'lucide-react';
import {
  ConstituencyTransparencyRankingRow,
  NationalSectorBenchmarkRow,
} from '../lib/statutoryCompliance';

interface TransparencyRankingsPanelProps {
  rankings: ConstituencyTransparencyRankingRow[];
  sectorBenchmarks: NationalSectorBenchmarkRow[];
  selectedConstituency?: string | null;
  zmw: (n: number) => string;
  onSelectConstituency: (constituencyName: string) => void;
}

type SortKey =
  | 'compositeRank'
  | 'transparencyScore'
  | 'statutoryBalanceScore'
  | 'disbursementRatePct'
  | 'geoVerifiedProofPct'
  | 'stalledCount';

export const TransparencyRankingsPanel: React.FC<TransparencyRankingsPanelProps> = ({
  rankings,
  sectorBenchmarks,
  selectedConstituency,
  zmw,
  onSelectConstituency,
}) => {
  const [provinceFilter, setProvinceFilter] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('compositeRank');
  const [sortAsc, setSortAsc] = useState(true);

  const provinces = useMemo(
    () => Array.from(new Set(rankings.map((r) => r.province))).sort(),
    [rankings]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rankings.filter((r) => {
      if (provinceFilter && r.province !== provinceFilter) return false;
      if (q && !`${r.constituency} ${r.province} ${r.mp}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (av === bv) return a.compositeRank - b.compositeRank;
      return sortAsc ? (av > bv ? 1 : -1) : av < bv ? 1 : -1;
    });
  }, [rankings, provinceFilter, search, sortBy, sortAsc]);

  const handleToggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(key);
      setSortAsc(key === 'compositeRank' || key === 'stalledCount');
    }
  };

  return (
    <section
      data-testid="transparency-rankings-panel"
      className="bg-white border border-bo rounded-xl p-5 space-y-5"
    >
      {/* Header & Benchmarks */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-bo pb-4">
        <div className="space-y-0.5">
          <div className="text-[11px] font-semibold text-forest flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 shrink-0" />
            <span>National Accountability Scorecard · 6-Sector Parity &amp; Statutory Rankings</span>
          </div>
          <h3 className="font-serif font-bold text-lg text-ink">
            Constituency Transparency Rankings &amp; Sector Benchmarks
          </h3>
        </div>
        <div className="text-xs font-mono text-mu tabular-nums">
          {filteredRows.length} constituencies ranked
        </div>
      </div>

      {/* National 6-Sector Benchmark Strip */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <BarChart2 className="w-3.5 h-3.5 text-forest shrink-0" />
          <span>National Sector Execution Benchmarks</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {sectorBenchmarks.slice(0, 6).map((sec) => (
            <div key={sec.sector} className="border border-bo rounded-lg p-3 bg-slate-50/50 space-y-1">
              <div className="flex items-center justify-between gap-1 text-xs font-semibold text-ink">
                <span className="truncate">{sec.sector}</span>
                <span className="font-mono text-[11px] text-forest tabular-nums">{sec.budgetSharePct}%</span>
              </div>
              <div className="text-[11px] font-mono text-mu tabular-nums">
                {sec.projectsCount} proj · {sec.disbursementRatePct}% spent
              </div>
              <div className="text-[10px] font-mono text-mu tabular-nums">
                {sec.completionRatePct}% complete · {sec.stalledCount} stalled
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter constituency, province, or MP..."
          aria-label="Filter transparency rankings"
          className="flex-1 px-3 py-2 border border-bo rounded-lg text-xs text-ink bg-slate-50 focus:bg-white focus:outline-none focus:border-forest"
        />
        <select
          value={provinceFilter}
          onChange={(e) => setProvinceFilter(e.target.value)}
          aria-label="Filter rankings by province"
          className="px-3 py-2 border border-bo rounded-lg text-xs text-ink bg-white focus:outline-none focus:border-forest"
        >
          <option value="">All Provinces</option>
          {provinces.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {/* Ranked Leaderboard Table */}
      <div className="overflow-x-auto border border-bo rounded-lg max-h-[420px]">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="sticky top-0 bg-slate-50 border-b border-bo text-mu font-semibold">
            <tr>
              <th className="p-2.5 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleToggleSort('compositeRank')}
                  className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                >
                  <span>Rank</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="p-2.5">Constituency · Province</th>
              <th className="p-2.5 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleToggleSort('transparencyScore')}
                  className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                >
                  <span>Transparency</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="p-2.5 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleToggleSort('statutoryBalanceScore')}
                  className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                >
                  <span>60/20/20 Fit</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="p-2.5 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleToggleSort('disbursementRatePct')}
                  className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                >
                  <span>Disbursed</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="p-2.5 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleToggleSort('geoVerifiedProofPct')}
                  className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                >
                  <span>GPS Proofs</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="p-2.5 text-right whitespace-nowrap">Sectors</th>
              <th className="p-2.5 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleToggleSort('stalledCount')}
                  className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                >
                  <span>Stalled</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-bo/70">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-mu">
                  No constituencies match that filter.
                </td>
              </tr>
            ) : (
              filteredRows.slice(0, 60).map((row) => {
                const isSelected = selectedConstituency === row.constituency;
                return (
                  <tr
                    key={row.constituency}
                    onClick={() => onSelectConstituency(row.constituency)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="p-2.5 font-mono font-bold text-ink tabular-nums">
                      #{row.compositeRank}
                    </td>
                    <td className="p-2.5">
                      <div className="font-semibold text-ink flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 text-forest shrink-0" />
                        <span>{row.constituency}</span>
                      </div>
                      <div className="text-[11px] text-mu">
                        {row.province} · {row.mp} · {row.projectCount} proj ({zmw(row.spent)} spent)
                      </div>
                    </td>
                    <td className="p-2.5 text-right font-mono font-semibold tabular-nums">
                      <span
                        className={
                          row.transparencyScore >= 75
                            ? 'text-emerald-700'
                            : row.transparencyScore >= 50
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }
                      >
                        {row.transparencyScore}%
                      </span>
                    </td>
                    <td className="p-2.5 text-right font-mono tabular-nums text-ink">
                      {row.statutoryBalanceScore}%
                    </td>
                    <td className="p-2.5 text-right font-mono tabular-nums text-forest">
                      {row.disbursementRatePct}%
                    </td>
                    <td className="p-2.5 text-right font-mono tabular-nums text-ink">
                      {row.geoVerifiedProofPct > 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <ShieldCheck className="w-3 h-3" />
                          {row.geoVerifiedProofPct}%
                        </span>
                      ) : (
                        <span className="text-mu">0%</span>
                      )}
                    </td>
                    <td className="p-2.5 text-right font-mono tabular-nums text-ink">
                      {row.sectorCoverageCount}/6
                    </td>
                    <td className="p-2.5 text-right font-mono tabular-nums">
                      <span className={row.stalledCount > 0 ? 'text-red-700 font-semibold' : 'text-mu'}>
                        {row.stalledCount}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
