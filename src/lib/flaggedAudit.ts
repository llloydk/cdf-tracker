import { ConstituencyInfo } from '../constituencies';
import { Project, Report } from '../types';
import {
  buildConstituencyMpMap,
  calculateProjectMetrics,
  normalizeConstituencyKey,
  ProjectMetrics,
  resolveProjectMp,
} from './cdfCalculations';

export type AuditSeverity = 'critical' | 'high' | 'medium';

export interface FlaggedProjectAuditRow {
  project: Project;
  metrics: ProjectMetrics;
  resolvedMp: string;
  relatedReportsCount: number;
  accReportsCount: number;
  riskReasons: string[];
  severity: AuditSeverity;
  severityRank: number;
}

export interface FlaggedAuditSummary {
  totalFlagged: number;
  totalBudgetAtRisk: number;
  totalSpent: number;
  criticalCount: number;
  highCount: number;
  stalledCount: number;
  overBudgetCount: number;
  totalRelatedReports: number;
  totalAccReports: number;
  avgTransparencyPct: number;
}

function matchesProjectReport(report: Report, project: Project): boolean {
  const reportConst = normalizeConstituencyKey(report.constituency);
  const projectConst = normalizeConstituencyKey(project.constituency);
  if (!reportConst || reportConst !== projectConst) return false;

  const reportProj = (report.proj || '').trim().toLowerCase();
  const projectName = (project.name || '').trim().toLowerCase();
  const projectId = (project.id || '').trim().toLowerCase();
  if (!reportProj) return false;

  return (
    reportProj === projectId ||
    reportProj === projectName ||
    projectName.includes(reportProj) ||
    reportProj.includes(projectName)
  );
}

/**
 * Compiles all projects marked with a flag (`flaggedProjectIds` or `project.flagged === true`)
 * into an audit-ready array sorted by severity, transparency score, and budget exposure.
 */
export function compileFlaggedProjectsAudit(
  projects: Project[],
  flaggedIds: Set<string> | Iterable<string>,
  constituencies: ConstituencyInfo[] = [],
  reports: Report[] = []
): FlaggedProjectAuditRow[] {
  const flaggedSet = flaggedIds instanceof Set ? flaggedIds : new Set(flaggedIds);
  const mpMap = buildConstituencyMpMap(constituencies);

  const rows: FlaggedProjectAuditRow[] = [];

  for (const project of projects) {
    if (!flaggedSet.has(project.id) && project.flagged !== true) {
      continue;
    }

    const metrics = calculateProjectMetrics(project);
    const resolvedMp = resolveProjectMp(project, mpMap);

    const relatedReports = reports.filter((r) => matchesProjectReport(r, project));
    const relatedReportsCount = relatedReports.length;
    const accReportsCount = relatedReports.filter((r) => Boolean(r.acc)).length;

    const riskReasons: string[] = ['Flagged for Review'];
    if (project.status === 'stalled') {
      riskReasons.push('Stalled');
    }
    if (metrics.overBudget) {
      riskReasons.push('Over Budget');
    }
    if (metrics.transparencyPct < 40) {
      riskReasons.push('Low Transparency');
    }
    if (metrics.dailyLogsCount === 0 && metrics.spent > 0) {
      riskReasons.push('No Daily Logs');
    }
    if (accReportsCount > 0) {
      riskReasons.push(`ACC Escalated (${accReportsCount})`);
    } else if (relatedReportsCount > 0) {
      riskReasons.push(`Misuse Reports (${relatedReportsCount})`);
    }

    let severity: AuditSeverity = 'medium';
    if (
      project.status === 'stalled' ||
      metrics.overBudget ||
      accReportsCount > 0 ||
      metrics.transparencyPct < 35
    ) {
      severity = 'critical';
    } else if (relatedReportsCount > 0 || metrics.transparencyPct < 55 || metrics.dailyLogsCount === 0) {
      severity = 'high';
    }

    const severityRank = severity === 'critical' ? 0 : severity === 'high' ? 1 : 2;

    rows.push({
      project,
      metrics,
      resolvedMp,
      relatedReportsCount,
      accReportsCount,
      riskReasons,
      severity,
      severityRank,
    });
  }

  return rows.sort((a, b) => {
    if (a.severityRank !== b.severityRank) return a.severityRank - b.severityRank;
    if (a.metrics.transparencyPct !== b.metrics.transparencyPct) {
      return a.metrics.transparencyPct - b.metrics.transparencyPct;
    }
    return b.metrics.budget - a.metrics.budget;
  });
}

/**
 * Filters compiled flagged audit rows by search query, project status, and severity.
 */
export function filterFlaggedAuditRows(
  rows: FlaggedProjectAuditRow[],
  searchQuery: string,
  statusFilter = '',
  severityFilter = ''
): FlaggedProjectAuditRow[] {
  const q = searchQuery.trim().toLowerCase();
  return rows.filter((row) => {
    const { project, resolvedMp, metrics, severity } = row;
    if (statusFilter && project.status !== statusFilter) return false;
    if (severityFilter && severity !== severityFilter) return false;
    if (!q) return true;

    return (
      project.name.toLowerCase().includes(q) ||
      project.id.toLowerCase().includes(q) ||
      project.constituency.toLowerCase().includes(q) ||
      project.province.toLowerCase().includes(q) ||
      project.sector.toLowerCase().includes(q) ||
      resolvedMp.toLowerCase().includes(q) ||
      (metrics.latestContractor || '').toLowerCase().includes(q)
    );
  });
}

/**
 * Summarizes KPI totals across compiled flagged audit rows.
 */
export function summarizeFlaggedAudit(rows: FlaggedProjectAuditRow[]): FlaggedAuditSummary {
  if (rows.length === 0) {
    return {
      totalFlagged: 0,
      totalBudgetAtRisk: 0,
      totalSpent: 0,
      criticalCount: 0,
      highCount: 0,
      stalledCount: 0,
      overBudgetCount: 0,
      totalRelatedReports: 0,
      totalAccReports: 0,
      avgTransparencyPct: 0,
    };
  }

  let totalBudgetAtRisk = 0;
  let totalSpent = 0;
  let criticalCount = 0;
  let highCount = 0;
  let stalledCount = 0;
  let overBudgetCount = 0;
  let totalRelatedReports = 0;
  let totalAccReports = 0;
  let transparencySum = 0;

  for (const row of rows) {
    totalBudgetAtRisk += row.metrics.budget;
    totalSpent += row.metrics.spent;
    if (row.severity === 'critical') criticalCount += 1;
    if (row.severity === 'high') highCount += 1;
    if (row.project.status === 'stalled') stalledCount += 1;
    if (row.metrics.overBudget) overBudgetCount += 1;
    totalRelatedReports += row.relatedReportsCount;
    totalAccReports += row.accReportsCount;
    transparencySum += row.metrics.transparencyPct;
  }

  return {
    totalFlagged: rows.length,
    totalBudgetAtRisk,
    totalSpent,
    criticalCount,
    highCount,
    stalledCount,
    overBudgetCount,
    totalRelatedReports,
    totalAccReports,
    avgTransparencyPct: Math.round(transparencySum / rows.length),
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC-4180 CSV export string for the flagged projects audit table.
 */
export function buildFlaggedAuditCsv(rows: FlaggedProjectAuditRow[]): string {
  const headers = [
    'Project ID',
    'Project Name',
    'Constituency',
    'Province',
    'Sector',
    'Assigned MP',
    'Status',
    'Severity',
    'Budget (ZMW)',
    'Disbursed (ZMW)',
    'Remaining (ZMW)',
    'Utilization (%)',
    'Transparency (%)',
    'Daily Logs',
    'Misuse Reports',
    'ACC Escalated',
    'Audit Signals',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    const { project, metrics, resolvedMp, severity, relatedReportsCount, accReportsCount, riskReasons } = row;
    lines.push(
      [
        project.id,
        project.name,
        project.constituency,
        project.province,
        project.sector,
        resolvedMp,
        project.status,
        severity.toUpperCase(),
        metrics.budget,
        metrics.spent,
        metrics.rawRemaining,
        metrics.utilizationPct.toFixed(1),
        metrics.transparencyPct,
        metrics.dailyLogsCount,
        relatedReportsCount,
        accReportsCount,
        riskReasons.join(' | '),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\n');
}

/**
 * Extracts unique Project objects from the currently displayed (filtered) audit rows
 * for one-click bulk flag clearing.
 */
export function extractDisplayedProjectsForBulkClear(
  displayedRows: FlaggedProjectAuditRow[]
): Project[] {
  const seen = new Set<string>();
  const projects: Project[] = [];
  for (const row of displayedRows) {
    if (!seen.has(row.project.id)) {
      seen.add(row.project.id);
      projects.push(row.project);
    }
  }
  return projects;
}

