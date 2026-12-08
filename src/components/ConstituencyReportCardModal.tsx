import React from 'react';
import { Download, FileText, Printer, ShieldCheck, X } from 'lucide-react';
import { buildConstituencyReportHtml, ConstituencyReportCardInput } from '../lib/reportCardGenerator';
import { calculateProjectMetrics } from '../lib/cdfCalculations';
import { zmw } from '../utils';

interface ConstituencyReportCardModalProps {
  report: ConstituencyReportCardInput;
  onClose: () => void;
}

export const ConstituencyReportCardModal: React.FC<ConstituencyReportCardModalProps> = ({
  report,
  onClose,
}) => {
  const handleDownloadHtml = () => {
    const html = buildConstituencyReportHtml(report);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug = report.scopeTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.href = url;
    link.download = `${safeSlug || 'cdf-accountability'}-report-card-${report.generatedDate}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-4 backdrop-blur-[2px] animate-modal-backdrop print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label={`${report.scopeTitle} Accountability Report Card`}
      onClick={onClose}
    >
      <div
        data-testid="constituency-report-card-modal"
        className="bg-white border border-bo w-full max-w-4xl rounded-xl overflow-hidden shadow-xl flex flex-col max-h-[90vh] animate-modal-panel print:max-h-none print:shadow-none print:border-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-emerald-400">
              Republic of Zambia · CDF Accountability Report Card
            </div>
            <h3 className="font-serif font-bold text-xl text-white mt-0.5 truncate">
              {report.scopeTitle}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
              {report.subtitle} · Generated {report.generatedDate}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 print:hidden">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="px-3 py-1.5 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Report (.html)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close accountability report card"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1 print:overflow-visible">
          {/* Executive KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border border-bo rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-bo bg-slate-50/40">
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">CDF Allocation</span>
              <strong className="font-mono font-semibold text-base text-ink tabular-nums block">
                {zmw(report.totalAllocation)}
              </strong>
            </div>
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">Project Budgets</span>
              <strong className="font-mono font-semibold text-base text-ink tabular-nums block">
                {zmw(report.totalProjectBudget)}
              </strong>
            </div>
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">Total Disbursed</span>
              <strong className="font-mono font-semibold text-base text-emerald-700 tabular-nums block">
                {zmw(report.totalDisbursed)}
              </strong>
            </div>
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">Transparency Score</span>
              <strong className="font-mono font-semibold text-base text-forest tabular-nums block">
                {report.transparencyScorePct}%
              </strong>
            </div>
          </div>

          {/* 01. Statutory 60/20/20 Compliance */}
          <div className="space-y-3 border-t border-bo pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-forest" />
                <span>01. CDF Act 60 / 20 / 20 Statutory Allocation Split</span>
              </h4>
              <span className="text-xs font-mono font-semibold text-ink">
                Status: {report.statutory.complianceStatus}
              </span>
            </div>
            <p className="text-xs text-mu">{report.statutory.complianceNote}</p>

            <div className="overflow-x-auto border border-bo rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-bo text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Statutory Pillar</th>
                    <th className="py-2.5 px-3 font-semibold text-right">CDF Act Target</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actual Committed</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bo">
                  {report.statutory.pillars.map((pillar) => (
                    <tr key={pillar.key}>
                      <td className="py-2.5 px-3 font-medium text-ink">{pillar.label}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-mu">
                        {pillar.targetPct}% ({zmw(pillar.targetAmount)})
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink font-semibold">
                        {pillar.actualSharePct}% ({zmw(pillar.committedAmount)})
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                          Math.abs(pillar.variancePct) <= 10
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {pillar.variancePct > 0 ? `+${pillar.variancePct}%` : `${pillar.variancePct}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {report.statutory.missingSectors.length > 0 && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
                Sector Equity Alert: Zero projects currently recorded in{' '}
                <strong>{report.statutory.missingSectors.join(', ')}</strong>.
              </p>
            )}
          </div>

          {/* 02. Top Contractors Summary */}
          <div className="space-y-3 border-t border-bo pt-5">
            <h4 className="font-serif font-bold text-sm text-ink">
              02. Contractor Performance Summary ({report.topContractors.length})
            </h4>
            {report.topContractors.length === 0 ? (
              <p className="text-xs text-mu">No contractor records assigned in this scope yet.</p>
            ) : (
              <div className="overflow-x-auto border border-bo rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-bo text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Contractor</th>
                      <th className="py-2 px-3 font-semibold text-right">Projects</th>
                      <th className="py-2 px-3 font-semibold text-right">Disbursed</th>
                      <th className="py-2 px-3 font-semibold text-right">Delivery Index</th>
                      <th className="py-2 px-3 font-semibold">Risk Tier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-bo">
                    {report.topContractors.slice(0, 10).map((c) => (
                      <tr key={c.key}>
                        <td className="py-2 px-3 font-medium text-ink">{c.name}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{c.projectsCount}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{zmw(c.totalDisbursed)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">{c.deliveryScore}%</td>
                        <td className="py-2 px-3 text-xs font-medium">{c.riskLevel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 03. Project Ledger Summary */}
          <div className="space-y-3 border-t border-bo pt-5">
            <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-2">
              <FileText className="w-4 h-4 text-forest" />
              <span>03. Synchronized Project Ledger ({report.projects.length} projects)</span>
            </h4>
            {report.projects.length === 0 ? (
              <p className="text-xs text-mu">No projects recorded in this scope.</p>
            ) : (
              <div className="overflow-x-auto border border-bo rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-bo text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Project</th>
                      <th className="py-2 px-3 font-semibold">Contractor</th>
                      <th className="py-2 px-3 font-semibold text-right">Budget</th>
                      <th className="py-2 px-3 font-semibold text-right">Used</th>
                      <th className="py-2 px-3 font-semibold text-right">Transp.</th>
                      <th className="py-2 px-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-bo">
                    {report.projects.slice(0, 25).map((p) => {
                      const m = calculateProjectMetrics(p);
                      return (
                        <tr key={p.id}>
                          <td className="py-2 px-3">
                            <span className="font-medium text-ink block">{p.name}</span>
                            <span className="text-[11px] text-mu">{p.constituency} · {p.sector}</span>
                          </td>
                          <td className="py-2 px-3 text-mu">{p.contractor || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{zmw(m.budget)}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">{zmw(m.spent)}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{m.transparencyPct}%</td>
                          <td className="py-2 px-3 capitalize font-medium">{p.status}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {report.projects.length > 25 && (
              <p className="text-[11px] text-mu">
                Showing first 25 projects in preview; downloaded HTML report exports up to 60 projects.
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-3.5 border-t border-bo flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
          <span className="text-xs text-mu tabular-nums">
            Oversight ledger: {report.reportsCount} report(s) · {report.requestsCount} request(s) · Remaining CDF: {zmw(report.remainingAllocation)}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs py-2 px-4 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
          >
            Close Report Card
          </button>
        </div>
      </div>
    </div>
  );
};
