import { Project } from './types';
import { calculateProjectMetrics } from './lib/cdfCalculations';

// Currency formatter
export function zmw(v: number): string {
  if (v >= 1000000) {
    return 'K' + (v / 1000000).toFixed(1) + 'M';
  }
  if (v >= 1000) {
    return 'K' + (v / 1000).toFixed(0) + 'K';
  }
  return 'K' + Math.round(v).toLocaleString();
}

// Escapes special characters
export function esc(s: string): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c);
  });
}

// CSS class for project status
export function sClass(status: string): string {
  switch (status) {
    case 'ongoing': return 'bg-sky-50 text-sky-800 border border-sky-200 font-semibold';
    case 'complete': return 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold';
    case 'stalled': return 'bg-red-50 text-red-800 border border-red-200 font-semibold';
    case 'planned': return 'bg-slate-100 text-slate-700 border border-slate-200 font-medium';
    default: return 'bg-slate-100 text-slate-700 border border-slate-200';
  }
}

// Labels for project status
export function sLabel(status: string): string {
  switch (status) {
    case 'ongoing': return 'Ongoing';
    case 'complete': return 'Complete';
    case 'stalled': return 'Stalled';
    case 'planned': return 'Planned';
    default: return status;
  }
}

// Export data to CSV (synchronized with live calculateProjectMetrics and MP registry)
export function expCSV(projects: Project[], resolveMp?: (p: Project) => string) {
  const rows = [['ID', 'Project', 'Constituency', 'Province', 'Sector', 'Budget', 'Spent', 'Remaining', '% Used', 'Transparency %', 'Status', 'MP']];
  projects.forEach((p) => {
    const m = calculateProjectMetrics(p);
    const mpName = resolveMp ? resolveMp(p) : p.mp;
    rows.push([
      p.id,
      p.name,
      p.constituency,
      p.province,
      p.sector,
      m.budget.toString(),
      m.spent.toString(),
      m.remaining.toString(),
      m.utilizationPct.toFixed(1) + '%',
      m.transparencyPct + '%',
      p.status,
      mpName,
    ]);
  });
  dlCSV(rows, 'cdf-projects.csv');
}

function dlCSV(rows: string[][], filename: string) {
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
