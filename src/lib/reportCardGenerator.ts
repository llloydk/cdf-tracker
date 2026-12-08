import { ContractorScorecardItem } from './contractorScorecard';
import { Project, Report, ProjectRequest } from '../types';
import { calculateProjectMetrics } from './cdfCalculations';
import { StatutoryComplianceReport } from './statutoryCompliance';

export interface ConstituencyReportCardInput {
  scopeTitle: string;
  subtitle: string;
  generatedDate: string;
  totalAllocation: number;
  totalProjectBudget: number;
  totalDisbursed: number;
  remainingAllocation: number;
  transparencyScorePct: number;
  projects: Project[];
  reportsCount: number;
  requestsCount: number;
  statutory: StatutoryComplianceReport;
  topContractors: ContractorScorecardItem[];
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatZmw(val: number): string {
  const n = Math.round(Number(val) || 0);
  if (n >= 1_000_000) return `K${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `K${Math.round(n / 1_000).toLocaleString()}K`;
  return `K${n.toLocaleString()}`;
}

export function buildConstituencyReportHtml(data: ConstituencyReportCardInput): string {
  const projectRows = data.projects
    .slice(0, 60)
    .map((p) => {
      const m = calculateProjectMetrics(p);
      return `<tr>
        <td><strong>${escapeHtml(p.name)}</strong><br><small>${escapeHtml(p.constituency)} · ${escapeHtml(p.sector)}</small></td>
        <td>${escapeHtml(p.contractor || '—')}</td>
        <td style="text-align:right;font-family:monospace">${escapeHtml(formatZmw(m.budget))}</td>
        <td style="text-align:right;font-family:monospace">${escapeHtml(formatZmw(m.spent))}</td>
        <td style="text-align:right;font-family:monospace">${m.transparencyPct}%</td>
        <td>${escapeHtml(p.status.toUpperCase())}</td>
      </tr>`;
    })
    .join('');

  const pillarRows = data.statutory.pillars
    .map(
      (pl) => `<tr>
        <td>${escapeHtml(pl.label)}</td>
        <td style="text-align:right;font-family:monospace">${pl.targetPct}% (${escapeHtml(formatZmw(pl.targetAmount))})</td>
        <td style="text-align:right;font-family:monospace">${pl.actualSharePct}% (${escapeHtml(formatZmw(pl.committedAmount))})</td>
        <td style="text-align:right;font-family:monospace">${pl.variancePct > 0 ? `+${pl.variancePct}%` : `${pl.variancePct}%`}</td>
      </tr>`
    )
    .join('');

  const contractorRows = data.topContractors
    .slice(0, 12)
    .map(
      (c) => `<tr>
        <td><strong>${escapeHtml(c.name)}</strong></td>
        <td style="text-align:right;font-family:monospace">${c.projectsCount}</td>
        <td style="text-align:right;font-family:monospace">${escapeHtml(formatZmw(c.totalDisbursed))}</td>
        <td style="text-align:right;font-family:monospace">${c.deliveryScore}%</td>
        <td>${escapeHtml(c.riskLevel)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(data.scopeTitle)} — CDF Accountability Report Card</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px auto; max-width: 960px; padding: 0 20px; line-height: 1.5; }
    header { border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
    h1 { margin: 0; font-size: 22px; }
    h2 { font-size: 15px; margin: 28px 0 10px; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; }
    .meta { font-size: 12px; color: #475569; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; background: #f8fafc; }
    .kpi span { font-size: 11px; color: #64748b; display: block; }
    .kpi strong { font-size: 18px; font-family: monospace; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 6px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 600; color: #334155; }
    footer { margin-top: 32px; font-size: 11px; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 12px; }
  </style>
</head>
<body>
  <header>
    <div>
      <div class="meta">Republic of Zambia · Constituency Development Fund</div>
      <h1>${escapeHtml(data.scopeTitle)}</h1>
      <div class="meta">${escapeHtml(data.subtitle)}</div>
    </div>
    <div class="meta">Generated: ${escapeHtml(data.generatedDate)}</div>
  </header>

  <div class="kpis">
    <div class="kpi"><span>Total CDF Allocation</span><strong>${escapeHtml(formatZmw(data.totalAllocation))}</strong></div>
    <div class="kpi"><span>Project Budgets</span><strong>${escapeHtml(formatZmw(data.totalProjectBudget))}</strong></div>
    <div class="kpi"><span>Total Disbursed</span><strong>${escapeHtml(formatZmw(data.totalDisbursed))}</strong></div>
    <div class="kpi"><span>Transparency Score</span><strong>${data.transparencyScorePct}%</strong></div>
  </div>

  <h2>01. CDF Act Statutory Allocation Split (60 / 20 / 20 Benchmark)</h2>
  <p class="meta">Status: <strong>${escapeHtml(data.statutory.complianceStatus)}</strong> — ${escapeHtml(data.statutory.complianceNote)}</p>
  <table>
    <thead><tr><th>Statutory Pillar</th><th style="text-align:right">CDF Act Target</th><th style="text-align:right">Actual Committed</th><th style="text-align:right">Variance</th></tr></thead>
    <tbody>${pillarRows}</tbody>
  </table>

  <h2>02. Contractor Performance Summary</h2>
  <table>
    <thead><tr><th>Contractor</th><th style="text-align:right">Projects</th><th style="text-align:right">Disbursed</th><th style="text-align:right">Delivery Index</th><th>Risk Tier</th></tr></thead>
    <tbody>${contractorRows || '<tr><td colspan="5">No contractor records in scope.</td></tr>'}</tbody>
  </table>

  <h2>03. Synchronized Project Ledger (${data.projects.length} total${data.projects.length > 60 ? ', showing first 60' : ''})</h2>
  <table>
    <thead><tr><th>Project</th><th>Contractor</th><th style="text-align:right">Budget</th><th style="text-align:right">Used</th><th style="text-align:right">Transparency</th><th>Status</th></tr></thead>
    <tbody>${projectRows || '<tr><td colspan="6">No projects in scope.</td></tr>'}</tbody>
  </table>

  <footer>
    Zambia CDF Tracker Accountability Report Card · Oversight counts: ${data.reportsCount} report(s), ${data.requestsCount} community request(s). Remaining CDF Allocation: ${escapeHtml(formatZmw(data.remainingAllocation))}.
  </footer>
</body>
</html>`;
}
