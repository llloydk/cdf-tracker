import { ConstituencyInfo } from '../constituencies';
import { Application, Project, ProjectRequest, Report } from '../types';
import {
  buildConstituencyMpMap,
  calculateDashboardSummary,
  calculateProjectMetrics,
  ConstituencyMetrics,
  DashboardSummary,
  normalizeConstituencyKey,
  ProjectMetrics,
  resolveProjectMp,
} from './cdfCalculations';

export type AnalyticsRepresentationFormat =
  | 'auto'
  | 'table'
  | 'ranking'
  | 'summary'
  | 'metrics'
  | 'audit';

export type AnalyticsDatasetSubject =
  | 'provinces'
  | 'sectors'
  | 'constituencies'
  | 'projects'
  | 'oversight'
  | 'portfolio';

export interface AnalyticsDatasetScope {
  projects: Project[];
  constituencies: ConstituencyInfo[];
  reports: Report[];
  requests: ProjectRequest[];
  applications: Application[];
  summary: DashboardSummary;
  constScope?: string | null;
}

export interface ProvinceBreakdownRow {
  province: string;
  constituenciesCount: number;
  allocation: number;
  projectsCount: number;
  budget: number;
  spent: number;
  remaining: number;
  utilizationPct: number;
  completeCount: number;
  ongoingCount: number;
  stalledCount: number;
  plannedCount: number;
  avgTransparencyPct: number;
  reportsCount: number;
  accReportsCount: number;
}

export interface SectorBreakdownRow {
  sector: string;
  projectsCount: number;
  budget: number;
  spent: number;
  remaining: number;
  utilizationPct: number;
  completeCount: number;
  ongoingCount: number;
  stalledCount: number;
  plannedCount: number;
  avgTransparencyPct: number;
}

export interface EnrichedProjectRow {
  project: Project;
  metrics: ProjectMetrics;
  resolvedMp: string;
  relatedReportsCount: number;
  accReportsCount: number;
}

export interface AnalyticsAnomalyItem {
  severity: 'critical' | 'high' | 'medium';
  category: string;
  itemLabel: string;
  constituency: string;
  flag: string;
  action: string;
}

export interface AnalyticsColumn {
  key: string;
  label: string;
  align?: 'left' | 'right';
  format?: 'text' | 'currency' | 'percent' | 'number';
}

export type AnalyticsTableRow = Record<string, string | number>;

export interface AnalyticsKpiCard {
  label: string;
  value: string;
  detail: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface VerifiedAnalyticsReport {
  query: string;
  resolvedFormat: Exclude<AnalyticsRepresentationFormat, 'auto'>;
  datasetSubject: AnalyticsDatasetSubject;
  title: string;
  subtitle: string;
  scopeLabel: string;
  kpis: AnalyticsKpiCard[];
  columns: AnalyticsColumn[];
  rows: AnalyticsTableRow[];
  totalsRow?: AnalyticsTableRow;
  highlights: string[];
  recommendations: string[];
}

const CANONICAL_PROVINCES = [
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
] as const;

const KNOWN_SECTORS = ['Education', 'Health', 'Roads', 'Water', 'Agriculture', 'Youth'] as const;

export function normalizeProvinceName(raw?: string | null): string {
  const val = (raw || '').trim();
  if (!val) return 'Unspecified';
  if (/north\s*-?\s*western/i.test(val)) return 'North-Western';
  const found = CANONICAL_PROVINCES.find((p) => p.toLowerCase() === val.toLowerCase());
  return found || val;
}

export function normalizeSectorName(raw?: string | null): string {
  const val = (raw || '').trim();
  if (!val) return 'Other';
  const lower = val.toLowerCase();
  const matched = KNOWN_SECTORS.find(
    (s) => lower === s.toLowerCase() || lower.startsWith(s.toLowerCase())
  );
  return matched || val;
}

export function formatZmwCompact(amount: number): string {
  const value = Math.round(Number(amount) || 0);
  const abs = Math.abs(value);
  const prefix = value < 0 ? '-K' : 'K';
  if (abs >= 1_000_000_000) return `${prefix}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${prefix}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${prefix}${Math.round(abs / 1_000)}K`;
  return `${prefix}${abs.toLocaleString()}`;
}

export function computePortfolioBreakdowns(scope: AnalyticsDatasetScope) {
  const mpMap = buildConstituencyMpMap(scope.constituencies);
  const summary =
    scope.summary ||
    calculateDashboardSummary(
      scope.constituencies,
      scope.projects,
      scope.reports,
      scope.requests,
      scope.applications
    );

  const enrichedProjects: EnrichedProjectRow[] = scope.projects.map((project) => {
    const metrics = calculateProjectMetrics(project);
    const resolvedMp = resolveProjectMp(project, mpMap);
    const projConstKey = normalizeConstituencyKey(project.constituency);
    const projNameLower = project.name.trim().toLowerCase();
    const projIdLower = project.id.trim().toLowerCase();
    const relatedReports = scope.reports.filter((r) => {
      if (normalizeConstituencyKey(r.constituency) !== projConstKey) return false;
      const rProj = (r.proj || '').trim().toLowerCase();
      if (!rProj) return false;
      return (
        rProj === projIdLower ||
        rProj === projNameLower ||
        projNameLower.includes(rProj) ||
        rProj.includes(projNameLower)
      );
    });
    return {
      project,
      metrics,
      resolvedMp,
      relatedReportsCount: relatedReports.length,
      accReportsCount: relatedReports.filter((r) => Boolean(r.acc)).length,
    };
  });

  // Province breakdown reconciled with constituencyMetrics + enrichedProjects
  const provinceNames = Array.from(
    new Set([
      ...CANONICAL_PROVINCES,
      ...summary.constituencyMetrics.map((c) => normalizeProvinceName(c.province)),
      ...enrichedProjects.map((e) => normalizeProvinceName(e.project.province)),
    ])
  );

  const provinces: ProvinceBreakdownRow[] = provinceNames
    .map((province) => {
      const consts = summary.constituencyMetrics.filter(
        (c) => normalizeProvinceName(c.province) === province
      );
      const projs = enrichedProjects.filter(
        (e) => normalizeProvinceName(e.project.province) === province
      );
      const reps = scope.reports.filter((r) => {
        const matchConst = consts.some(
          (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(r.constituency)
        );
        return matchConst;
      });
      if (consts.length === 0 && projs.length === 0) return null;

      const allocation = consts.reduce((s, c) => s + c.allocated, 0);
      const budget = projs.reduce((s, p) => s + p.metrics.budget, 0);
      const spent = projs.reduce((s, p) => s + p.metrics.spent, 0);
      const remaining = Math.max(0, budget - spent);
      const utilizationPct = budget > 0 ? Number(((spent / budget) * 100).toFixed(1)) : 0;
      const avgTransparencyPct =
        projs.length > 0
          ? Math.round(projs.reduce((s, p) => s + p.metrics.transparencyPct, 0) / projs.length)
          : consts.length > 0
            ? Math.round(consts.reduce((s, c) => s + c.score, 0) / consts.length)
            : 0;

      return {
        province,
        constituenciesCount: consts.length,
        allocation,
        projectsCount: projs.length,
        budget,
        spent,
        remaining,
        utilizationPct,
        completeCount: projs.filter((p) => p.project.status === 'complete').length,
        ongoingCount: projs.filter((p) => p.project.status === 'ongoing').length,
        stalledCount: projs.filter((p) => p.project.status === 'stalled').length,
        plannedCount: projs.filter((p) => p.project.status === 'planned').length,
        avgTransparencyPct,
        reportsCount: reps.length,
        accReportsCount: reps.filter((r) => Boolean(r.acc)).length,
      };
    })
    .filter((row): row is ProvinceBreakdownRow => row !== null)
    .sort((a, b) => b.budget - a.budget);

  // Sector breakdown reconciled with enrichedProjects
  const sectorMap = new Map<string, EnrichedProjectRow[]>();
  for (const row of enrichedProjects) {
    const sector = normalizeSectorName(row.project.sector);
    const list = sectorMap.get(sector) || [];
    list.push(row);
    sectorMap.set(sector, list);
  }
  const sectors: SectorBreakdownRow[] = Array.from(sectorMap.entries())
    .map(([sector, projs]) => {
      const budget = projs.reduce((s, p) => s + p.metrics.budget, 0);
      const spent = projs.reduce((s, p) => s + p.metrics.spent, 0);
      const remaining = Math.max(0, budget - spent);
      const utilizationPct = budget > 0 ? Number(((spent / budget) * 100).toFixed(1)) : 0;
      const avgTransparencyPct =
        projs.length > 0
          ? Math.round(projs.reduce((s, p) => s + p.metrics.transparencyPct, 0) / projs.length)
          : 0;
      return {
        sector,
        projectsCount: projs.length,
        budget,
        spent,
        remaining,
        utilizationPct,
        completeCount: projs.filter((p) => p.project.status === 'complete').length,
        ongoingCount: projs.filter((p) => p.project.status === 'ongoing').length,
        stalledCount: projs.filter((p) => p.project.status === 'stalled').length,
        plannedCount: projs.filter((p) => p.project.status === 'planned').length,
        avgTransparencyPct,
      };
    })
    .sort((a, b) => b.budget - a.budget);

  const anomalies = runDeterministicAnomalyScan(scope, enrichedProjects);

  return {
    summary,
    provinces,
    sectors,
    constituencies: summary.constituencyMetrics,
    enrichedProjects,
    anomalies,
  };
}

export function runDeterministicAnomalyScan(
  scope: AnalyticsDatasetScope,
  precomputedProjects?: EnrichedProjectRow[]
): AnalyticsAnomalyItem[] {
  const items: AnalyticsAnomalyItem[] = [];
  const enriched =
    precomputedProjects ||
    scope.projects.map((p) => ({
      project: p,
      metrics: calculateProjectMetrics(p),
      resolvedMp: p.mp,
      relatedReportsCount: 0,
      accReportsCount: 0,
    }));

  // 1. Duplicate NRCs across empowerment applications
  const nrcGroups = new Map<string, Application[]>();
  for (const app of scope.applications) {
    const key = (app.nrc || '').trim().toUpperCase();
    if (!key) continue;
    const list = nrcGroups.get(key) || [];
    list.push(app);
    nrcGroups.set(key, list);
  }
  for (const [nrc, apps] of nrcGroups.entries()) {
    if (apps.length > 1) {
      const totalAmt = apps.reduce((s, a) => s + (Number(a.amount) || 0), 0);
      items.push({
        severity: 'critical',
        category: 'Duplicate Beneficiary NRC',
        itemLabel: `NRC ${nrc} (${apps.length} claims · ${formatZmwCompact(totalAmt)})`,
        constituency: apps.map((a) => a.constituency).join(', '),
        flag: `${apps.length} separate empowerment applications share NRC ${nrc} (${apps.map((a) => a.id).join(', ')}).`,
        action: 'Freeze duplicate disbursements immediately and verify original NRC identity records.',
      });
    }
  }

  // 2. Over-budget expenditures
  for (const row of enriched.filter((e) => e.metrics.overBudget)) {
    items.push({
      severity: 'critical',
      category: 'Over-Budget Disbursement',
      itemLabel: `${row.project.id}: ${row.project.name}`,
      constituency: row.project.constituency,
      flag: `Disbursed ${formatZmwCompact(row.metrics.spent)} against a ${formatZmwCompact(row.metrics.budget)} budget (over by ${formatZmwCompact(row.metrics.overBudgetAmount)}).`,
      action: 'Audit variation orders, contractor invoices, and CDFC budget approval minutes.',
    });
  }

  // 3. Stalled projects with funds released
  const stalledFunded = enriched
    .filter((e) => e.project.status === 'stalled' && e.metrics.spent > 0)
    .sort((a, b) => b.metrics.spent - a.metrics.spent);
  for (const row of stalledFunded.slice(0, 6)) {
    items.push({
      severity: 'high',
      category: 'Stalled Funded Project',
      itemLabel: `${row.project.id}: ${row.project.name}`,
      constituency: row.project.constituency,
      flag: `Status is Stalled after releasing ${formatZmwCompact(row.metrics.spent)} (${row.metrics.utilizationPct}% of budget) with ${row.metrics.transparencyPct}% transparency.`,
      action: 'Dispatch District Planning Engineer for site inspection and issue contractor show-cause notice.',
    });
  }

  // 4. ACC-escalated whistleblower reports
  for (const rep of scope.reports.filter((r) => Boolean(r.acc))) {
    items.push({
      severity: 'critical',
      category: 'ACC Whistleblower Escalation',
      itemLabel: `${rep.id}: ${rep.type}${rep.proj ? ` (${rep.proj})` : ''}`,
      constituency: rep.constituency,
      flag: `Citizen report escalated to ACC: "${rep.desc.slice(0, 120)}${rep.desc.length > 120 ? '...' : ''}"`,
      action: 'Coordinate with Anti-Corruption Commission field officers and suspend disputed payouts.',
    });
  }

  // 5. Large disbursements with zero daily expenditure logs
  const undocumented = enriched
    .filter((e) => e.metrics.spent >= 500_000 && e.metrics.dailyLogsCount === 0)
    .sort((a, b) => b.metrics.spent - a.metrics.spent);
  for (const row of undocumented.slice(0, 4)) {
    items.push({
      severity: 'medium',
      category: 'Missing Daily Audit Logs',
      itemLabel: `${row.project.id}: ${row.project.name}`,
      constituency: row.project.constituency,
      flag: `${formatZmwCompact(row.metrics.spent)} disbursed with 0 itemized daily logs or proof receipts uploaded.`,
      action: 'Require CDFC finance officer to upload contractor payment vouchers and site receipts.',
    });
  }

  const rank: Record<AnalyticsAnomalyItem['severity'], number> = {
    critical: 0,
    high: 1,
    medium: 2,
  };
  return items.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export interface QueryIntent {
  resolvedFormat: Exclude<AnalyticsRepresentationFormat, 'auto'>;
  datasetSubject: AnalyticsDatasetSubject;
  provinceFilter: string;
  sectorFilter: string;
  statusFilter: '' | Project['status'];
  constituencyFilter: string;
  sortDirection: 'asc' | 'desc';
  limit: number | null;
}

export function detectRepresentationIntent(
  query: string,
  requestedFormat: AnalyticsRepresentationFormat,
  constituencies: ConstituencyInfo[],
  explicitFilters?: { province?: string; sector?: string }
): QueryIntent {
  const q = (query || '').trim().toLowerCase();

  let resolvedFormat: Exclude<AnalyticsRepresentationFormat, 'auto'> =
    requestedFormat === 'auto' ? 'table' : requestedFormat;

  if (requestedFormat === 'auto') {
    if (/\b(audit|anomal(?:y|ies)|risks?|fraud|corrupt(?:ion)?|acc|flag(?:ged)?|red flags?|violations?)\b/.test(q)) {
      resolvedFormat = 'audit';
    } else if (/\b(rank(?:ed|ings?)?|top|bottom|leaderboards?|best|worst|highest|lowest|scorecards?)\b/.test(q)) {
      resolvedFormat = 'ranking';
    } else if (/\b(summar(?:y|ies|ize|ise)|brief(?:ing|s)?|executive|overview|explain|narrative|memo|highlights?)\b/.test(q)) {
      resolvedFormat = 'summary';
    } else if (/\b(metrics?|kpis?|ratios?|cards?|figures?|totals?|numbers?|stats?|statistics)\b/.test(q)) {
      resolvedFormat = 'metrics';
    } else {
      resolvedFormat = 'table';
    }
  }

  let provinceFilter = explicitFilters?.province ? normalizeProvinceName(explicitFilters.province) : '';
  if (!provinceFilter) {
    for (const prov of CANONICAL_PROVINCES) {
      if (q.includes(prov.toLowerCase()) || (prov === 'North-Western' && q.includes('north western'))) {
        provinceFilter = prov;
        break;
      }
    }
  }

  let sectorFilter = explicitFilters?.sector ? normalizeSectorName(explicitFilters.sector) : '';
  if (!sectorFilter) {
    for (const sec of KNOWN_SECTORS) {
      if (q.includes(sec.toLowerCase())) {
        sectorFilter = sec;
        break;
      }
    }
  }

  let statusFilter: '' | Project['status'] = '';
  if (/\bstalled\b/.test(q)) statusFilter = 'stalled';
  else if (/\bcomplete(?:d)?\b/.test(q)) statusFilter = 'complete';
  else if (/\bongoing\b/.test(q)) statusFilter = 'ongoing';
  else if (/\bplanned\b/.test(q)) statusFilter = 'planned';

  let constituencyFilter = '';
  const sortedByLen = [...constituencies].sort((a, b) => b.name.length - a.name.length);
  for (const c of sortedByLen) {
    if (q.includes(c.name.toLowerCase())) {
      constituencyFilter = c.name;
      break;
    }
  }

  const asksExplicitProvinces =
    /\b(?:10\s+)?provinces?\b|\bprovincial\b|\bregions?\b|\bregional\b/.test(q) &&
    !constituencyFilter &&
    !/\b(projects?|contractors?|over.?budget|daily logs?)\b/.test(q);

  let datasetSubject: AnalyticsDatasetSubject = 'provinces';
  if (asksExplicitProvinces) {
    datasetSubject = 'provinces';
    statusFilter = '';
  } else if (constituencyFilter || /\b(stalled|ongoing|planned|complete|projects?|contractors?|over.?budget|daily logs?)\b/.test(q)) {
    datasetSubject = 'projects';
  } else if (/\b(constituenc(?:y|ies)|mps?|parliament|wards?)\b/.test(q)) {
    datasetSubject = 'constituencies';
  } else if (/\b(sectors?|education|health|roads?|water|agricultur(?:e|al)|youth)\b/.test(q) && !/\bprovinces?\b/.test(q)) {
    datasetSubject = 'sectors';
  } else if (/\b(reports?|whistleblow(?:er|ing|ers)?|acc|requests?|applications?|bursar(?:y|ies)|grants?|empowerment|oversight)\b/.test(q)) {
    datasetSubject = 'oversight';
  } else if (/\b(provinces?|regional|regions?|10 provinces)\b/.test(q)) {
    datasetSubject = 'provinces';
  } else if (resolvedFormat === 'audit') {
    datasetSubject = 'projects';
  } else if (resolvedFormat === 'summary' || resolvedFormat === 'metrics') {
    datasetSubject = 'portfolio';
  }

  // If user specifically filtered to a province and asked about constituencies/performance without saying "province list"
  if (provinceFilter && /\bconstituenc(?:y|ies)\b/.test(q)) {
    datasetSubject = 'constituencies';
  }

  const sortDirection: 'asc' | 'desc' = /\b(bottom|worst|lowest|lagging|least|underperform)\b/.test(q)
    ? 'asc'
    : 'desc';

  const limitMatch = /\b(?:top|bottom|first|worst|best)\s+(\d{1,3})\b/.exec(q);
  const limit = limitMatch ? Math.min(100, Math.max(1, parseInt(limitMatch[1], 10))) : null;

  return {
    resolvedFormat,
    datasetSubject,
    provinceFilter,
    sectorFilter,
    statusFilter,
    constituencyFilter,
    sortDirection,
    limit,
  };
}

export function buildVerifiedAnalyticsReport(
  query: string,
  requestedFormat: AnalyticsRepresentationFormat,
  scope: AnalyticsDatasetScope,
  explicitFilters?: { province?: string; sector?: string }
): VerifiedAnalyticsReport {
  const intent = detectRepresentationIntent(query, requestedFormat, scope.constituencies, explicitFilters);

  // Apply explicit / detected province & sector scope filters accurately
  const filteredProjects = scope.projects.filter((p) => {
    if (intent.provinceFilter && normalizeProvinceName(p.province) !== intent.provinceFilter) return false;
    if (intent.sectorFilter && normalizeSectorName(p.sector) !== intent.sectorFilter) return false;
    if (intent.constituencyFilter && normalizeConstituencyKey(p.constituency) !== normalizeConstituencyKey(intent.constituencyFilter)) {
      return false;
    }
    return true;
  });

  const filteredConstituencies = scope.constituencies.filter((c) => {
    if (intent.provinceFilter && normalizeProvinceName(c.province) !== intent.provinceFilter) return false;
    if (intent.constituencyFilter && normalizeConstituencyKey(c.name) !== normalizeConstituencyKey(intent.constituencyFilter)) {
      return false;
    }
    return true;
  });

  const filteredConstKeys = new Set(filteredConstituencies.map((c) => normalizeConstituencyKey(c.name)));
  const hasGeoFilter = Boolean(intent.provinceFilter || intent.constituencyFilter);
  const filteredReports = hasGeoFilter
    ? scope.reports.filter((r) => filteredConstKeys.has(normalizeConstituencyKey(r.constituency)))
    : scope.reports;
  const filteredRequests = hasGeoFilter
    ? scope.requests.filter((r) => filteredConstKeys.has(normalizeConstituencyKey(r.constituency)))
    : scope.requests;
  const filteredApplications = hasGeoFilter
    ? scope.applications.filter((a) => filteredConstKeys.has(normalizeConstituencyKey(a.constituency)))
    : scope.applications;

  const scopedSummary =
    intent.provinceFilter || intent.sectorFilter || intent.constituencyFilter
      ? calculateDashboardSummary(
          filteredConstituencies,
          filteredProjects,
          filteredReports,
          filteredRequests,
          filteredApplications
        )
      : scope.summary;

  const breakdowns = computePortfolioBreakdowns({
    projects: filteredProjects,
    constituencies: filteredConstituencies,
    reports: filteredReports,
    requests: filteredRequests,
    applications: filteredApplications,
    summary: scopedSummary,
    constScope: scope.constScope,
  });

  const scopeParts: string[] = [];
  if (scope.constScope) scopeParts.push(`Admin Scope: ${scope.constScope}`);
  if (intent.provinceFilter) scopeParts.push(`${intent.provinceFilter} Province`);
  if (intent.sectorFilter) scopeParts.push(`${intent.sectorFilter} Sector`);
  if (intent.constituencyFilter) scopeParts.push(`${intent.constituencyFilter} Constituency`);
  if (intent.statusFilter) scopeParts.push(`Status: ${intent.statusFilter}`);
  const scopeLabel = scopeParts.length > 0 ? scopeParts.join(' · ') : 'National Live Portfolio';

  const kpis: AnalyticsKpiCard[] = [
    {
      label: 'Tracked Project Budgets',
      value: formatZmwCompact(scopedSummary.totalProjectBudget),
      detail: `${scopedSummary.projectsCount} projects across ${scopedSummary.constituenciesCount} constituencies`,
      tone: 'neutral',
    },
    {
      label: 'Total Disbursed',
      value: formatZmwCompact(scopedSummary.totalDisbursed),
      detail: `${scopedSummary.disbursementRatioPct.toFixed(1)}% disbursement ratio`,
      tone: scopedSummary.disbursementRatioPct >= 60 ? 'positive' : 'warning',
    },
    {
      label: 'Avg Transparency',
      value: `${scopedSummary.avgProjectTransparencyPct}% Proj · ${scopedSummary.avgConstituencyTransparencyPct}% Const`,
      detail: `${scopedSummary.completeCount} complete · ${scopedSummary.ongoingCount} ongoing`,
      tone: scopedSummary.avgProjectTransparencyPct >= 50 ? 'positive' : 'warning',
    },
    {
      label: 'Stalled & Oversight Risk',
      value: `${scopedSummary.stalledCount} Stalled`,
      detail: `${scopedSummary.reportsCount} report(s) (${scopedSummary.accReportsCount} ACC) · ${scopedSummary.requestsCount} reqs`,
      tone: scopedSummary.stalledCount > 0 || scopedSummary.accReportsCount > 0 ? 'danger' : 'positive',
    },
  ];

  // Build subject-specific accurate columns + rows
  let title = 'CDF Portfolio Analysis';
  let subtitle = `Verified figures computed directly from live registry records (${scopeLabel}).`;
  let columns: AnalyticsColumn[] = [];
  let rows: AnalyticsTableRow[] = [];
  let totalsRow: AnalyticsTableRow | undefined;

  if (intent.datasetSubject === 'provinces' && !intent.constituencyFilter) {
    title =
      intent.resolvedFormat === 'ranking'
        ? 'Provincial Disbursement & Transparency Ranking'
        : 'Provincial CDF Performance Breakdown';
    const sorted = [...breakdowns.provinces].sort((a, b) =>
      intent.sortDirection === 'asc'
        ? a.avgTransparencyPct - b.avgTransparencyPct
        : b.utilizationPct - a.utilizationPct || b.budget - a.budget
    );
    const sliced = intent.limit ? sorted.slice(0, intent.limit) : sorted;

    columns = [
      ...(intent.resolvedFormat === 'ranking'
        ? [{ key: 'rank', label: '#', align: 'right' as const, format: 'number' as const }]
        : []),
      { key: 'province', label: 'Province', align: 'left', format: 'text' },
      { key: 'constituenciesCount', label: 'Constituencies', align: 'right', format: 'number' },
      { key: 'projectsCount', label: 'Projects', align: 'right', format: 'number' },
      { key: 'budget', label: 'Project Budget', align: 'right', format: 'currency' },
      { key: 'spent', label: 'Disbursed', align: 'right', format: 'currency' },
      { key: 'utilizationPct', label: 'Disbursed %', align: 'right', format: 'percent' },
      { key: 'stalledCount', label: 'Stalled', align: 'right', format: 'number' },
      { key: 'avgTransparencyPct', label: 'Transparency %', align: 'right', format: 'percent' },
    ];
    rows = sliced.map((p, idx) => ({
      ...(intent.resolvedFormat === 'ranking' ? { rank: idx + 1 } : {}),
      province: p.province,
      constituenciesCount: p.constituenciesCount,
      projectsCount: p.projectsCount,
      budget: p.budget,
      spent: p.spent,
      utilizationPct: p.utilizationPct,
      stalledCount: p.stalledCount,
      avgTransparencyPct: p.avgTransparencyPct,
    }));

    const totalBudget = sliced.reduce((s, p) => s + p.budget, 0);
    const totalSpent = sliced.reduce((s, p) => s + p.spent, 0);
    totalsRow = {
      ...(intent.resolvedFormat === 'ranking' ? { rank: sliced.length } : {}),
      province: `Total (${sliced.length} provinces)`,
      constituenciesCount: sliced.reduce((s, p) => s + p.constituenciesCount, 0),
      projectsCount: sliced.reduce((s, p) => s + p.projectsCount, 0),
      budget: totalBudget,
      spent: totalSpent,
      utilizationPct: totalBudget > 0 ? Number(((totalSpent / totalBudget) * 100).toFixed(1)) : 0,
      stalledCount: sliced.reduce((s, p) => s + p.stalledCount, 0),
      avgTransparencyPct:
        sliced.length > 0
          ? Math.round(sliced.reduce((s, p) => s + p.avgTransparencyPct, 0) / sliced.length)
          : 0,
    };
  } else if (intent.datasetSubject === 'sectors') {
    title =
      intent.resolvedFormat === 'ranking'
        ? 'Sector Execution & Transparency Ranking'
        : 'Sectoral Allocation & Disbursement Matrix';
    const sorted = [...breakdowns.sectors].sort((a, b) =>
      intent.sortDirection === 'asc'
        ? a.utilizationPct - b.utilizationPct
        : b.budget - a.budget
    );
    const sliced = intent.limit ? sorted.slice(0, intent.limit) : sorted;

    columns = [
      ...(intent.resolvedFormat === 'ranking'
        ? [{ key: 'rank', label: '#', align: 'right' as const, format: 'number' as const }]
        : []),
      { key: 'sector', label: 'Sector', align: 'left', format: 'text' },
      { key: 'projectsCount', label: 'Projects', align: 'right', format: 'number' },
      { key: 'budget', label: 'Total Budget', align: 'right', format: 'currency' },
      { key: 'spent', label: 'Disbursed', align: 'right', format: 'currency' },
      { key: 'remaining', label: 'Remaining', align: 'right', format: 'currency' },
      { key: 'utilizationPct', label: 'Disbursed %', align: 'right', format: 'percent' },
      { key: 'completeCount', label: 'Complete', align: 'right', format: 'number' },
      { key: 'stalledCount', label: 'Stalled', align: 'right', format: 'number' },
      { key: 'avgTransparencyPct', label: 'Transparency %', align: 'right', format: 'percent' },
    ];
    rows = sliced.map((s, idx) => ({
      ...(intent.resolvedFormat === 'ranking' ? { rank: idx + 1 } : {}),
      sector: s.sector,
      projectsCount: s.projectsCount,
      budget: s.budget,
      spent: s.spent,
      remaining: s.remaining,
      utilizationPct: s.utilizationPct,
      completeCount: s.completeCount,
      stalledCount: s.stalledCount,
      avgTransparencyPct: s.avgTransparencyPct,
    }));

    const totalBudget = sliced.reduce((s, r) => s + r.budget, 0);
    const totalSpent = sliced.reduce((s, r) => s + r.spent, 0);
    totalsRow = {
      ...(intent.resolvedFormat === 'ranking' ? { rank: sliced.length } : {}),
      sector: `Total (${sliced.length} sectors)`,
      projectsCount: sliced.reduce((s, r) => s + r.projectsCount, 0),
      budget: totalBudget,
      spent: totalSpent,
      remaining: sliced.reduce((s, r) => s + r.remaining, 0),
      utilizationPct: totalBudget > 0 ? Number(((totalSpent / totalBudget) * 100).toFixed(1)) : 0,
      completeCount: sliced.reduce((s, r) => s + r.completeCount, 0),
      stalledCount: sliced.reduce((s, r) => s + r.stalledCount, 0),
      avgTransparencyPct:
        sliced.length > 0
          ? Math.round(sliced.reduce((s, r) => s + r.avgTransparencyPct, 0) / sliced.length)
          : 0,
    };
  } else if (intent.datasetSubject === 'constituencies') {
    title =
      intent.sortDirection === 'asc'
        ? 'Lowest-Performing Constituencies by Transparency'
        : 'Constituency Transparency & Utilization Scorecard';
    const sorted = [...breakdowns.constituencies].sort((a, b) =>
      intent.sortDirection === 'asc'
        ? a.score - b.score || b.stalledCount - a.stalledCount
        : b.score - a.score || b.spent - a.spent
    );
    const effectiveLimit = intent.limit ?? 20;
    const sliced = sorted.slice(0, effectiveLimit);
    subtitle = `Showing ${sliced.length} of ${sorted.length} constituencies sorted by transparency score (${scopeLabel}).`;

    columns = [
      { key: 'rank', label: '#', align: 'right', format: 'number' },
      { key: 'name', label: 'Constituency', align: 'left', format: 'text' },
      { key: 'province', label: 'Province', align: 'left', format: 'text' },
      { key: 'mp', label: 'Member of Parliament', align: 'left', format: 'text' },
      { key: 'projectsCount', label: 'Projects', align: 'right', format: 'number' },
      { key: 'budget', label: 'Project Budget', align: 'right', format: 'currency' },
      { key: 'spent', label: 'Disbursed', align: 'right', format: 'currency' },
      { key: 'stalledCount', label: 'Stalled', align: 'right', format: 'number' },
      { key: 'score', label: 'Transparency %', align: 'right', format: 'percent' },
    ];
    rows = sliced.map((c: ConstituencyMetrics, idx) => ({
      rank: idx + 1,
      name: c.name,
      province: normalizeProvinceName(c.province),
      mp: c.mp,
      projectsCount: c.projectsCount,
      budget: c.totalProjectBudget,
      spent: c.spent,
      stalledCount: c.stalledCount,
      score: c.score,
    }));

    totalsRow = {
      rank: sliced.length,
      name: `Displayed (${sliced.length} constituencies)`,
      province: '-',
      mp: '-',
      projectsCount: sliced.reduce((s, c) => s + c.projectsCount, 0),
      budget: sliced.reduce((s, c) => s + c.totalProjectBudget, 0),
      spent: sliced.reduce((s, c) => s + c.spent, 0),
      stalledCount: sliced.reduce((s, c) => s + c.stalledCount, 0),
      score:
        sliced.length > 0
          ? Math.round(sliced.reduce((s, c) => s + c.score, 0) / sliced.length)
          : 0,
    };
  } else if (intent.datasetSubject === 'oversight') {
    title = 'Citizen Oversight, Requests & Empowerment Ledger';
    const categories = ['Grant', 'Bursary', 'Agricultural Support'];
    columns = [
      { key: 'stream', label: 'Oversight / Support Stream', align: 'left', format: 'text' },
      { key: 'totalRecords', label: 'Total Records', align: 'right', format: 'number' },
      { key: 'actionNeeded', label: 'Pending / Escalated', align: 'right', format: 'number' },
      { key: 'approvedOrResolved', label: 'Approved / Verified', align: 'right', format: 'number' },
      { key: 'totalAmount', label: 'Total Requested / Claimed', align: 'right', format: 'currency' },
    ];
    rows = [
      {
        stream: 'Whistleblower Misuse Reports',
        totalRecords: filteredReports.length,
        actionNeeded: filteredReports.filter((r) => Boolean(r.acc)).length,
        approvedOrResolved: filteredReports.filter((r) => r.status.toLowerCase().includes('resolved')).length,
        totalAmount: filteredReports.reduce((s, r) => s + (Number(String(r.amount || '0').replace(/[^0-9.]/g, '')) || 0), 0),
      },
      {
        stream: 'Community Project Requests',
        totalRecords: filteredRequests.length,
        actionNeeded: filteredRequests.filter((r) => r.status === 'Pending' || r.status === 'Under Review').length,
        approvedOrResolved: filteredRequests.filter((r) => r.status === 'Approved').length,
        totalAmount: filteredRequests.reduce((s, r) => s + (Number(r.cost) || 0), 0),
      },
      ...categories.map((cat) => {
        const apps = filteredApplications.filter((a) => a.category === cat);
        return {
          stream: `Empowerment — ${cat}`,
          totalRecords: apps.length,
          actionNeeded: apps.filter((a) => a.status === 'Pending' || a.status === 'Under Review').length,
          approvedOrResolved: apps.filter((a) => a.status === 'Approved').length,
          totalAmount: apps.reduce((s, a) => s + (Number(a.amount) || 0), 0),
        };
      }),
    ];
    totalsRow = {
      stream: 'All Oversight Streams',
      totalRecords: rows.reduce((s, r) => s + Number(r.totalRecords), 0),
      actionNeeded: rows.reduce((s, r) => s + Number(r.actionNeeded), 0),
      approvedOrResolved: rows.reduce((s, r) => s + Number(r.approvedOrResolved), 0),
      totalAmount: rows.reduce((s, r) => s + Number(r.totalAmount), 0),
    };
  } else if (intent.datasetSubject === 'projects' || intent.resolvedFormat === 'audit') {
    const matching = breakdowns.enrichedProjects.filter((e) => {
      if (intent.statusFilter && e.project.status !== intent.statusFilter) return false;
      if (intent.resolvedFormat === 'audit' && !intent.statusFilter && !intent.constituencyFilter) {
        return (
          e.project.status === 'stalled' ||
          e.metrics.overBudget ||
          e.metrics.transparencyPct < 40 ||
          e.accReportsCount > 0 ||
          Boolean(e.project.flagged)
        );
      }
      return true;
    });
    const sorted = [...matching].sort((a, b) =>
      intent.sortDirection === 'asc'
        ? a.metrics.transparencyPct - b.metrics.transparencyPct || b.metrics.budget - a.metrics.budget
        : b.metrics.spent - a.metrics.spent || b.metrics.budget - a.metrics.budget
    );
    const effectiveLimit = intent.limit ?? 30;
    const sliced = sorted.slice(0, effectiveLimit);

    title =
      intent.resolvedFormat === 'audit'
        ? 'High-Risk & Accountability Project Audit'
        : intent.statusFilter
          ? `${intent.statusFilter.charAt(0).toUpperCase() + intent.statusFilter.slice(1)} Projects Breakdown`
          : 'Project Financial & Transparency Ledger';
    subtitle = `Showing ${sliced.length} matching project(s) out of ${matching.length} total (${scopeLabel}).`;

    columns = [
      { key: 'id', label: 'ID', align: 'left', format: 'text' },
      { key: 'name', label: 'Project Name', align: 'left', format: 'text' },
      { key: 'constituency', label: 'Constituency', align: 'left', format: 'text' },
      { key: 'sector', label: 'Sector', align: 'left', format: 'text' },
      { key: 'status', label: 'Status', align: 'left', format: 'text' },
      { key: 'budget', label: 'Budget', align: 'right', format: 'currency' },
      { key: 'spent', label: 'Disbursed', align: 'right', format: 'currency' },
      { key: 'utilizationPct', label: 'Used %', align: 'right', format: 'percent' },
      { key: 'transparencyPct', label: 'Transp %', align: 'right', format: 'percent' },
    ];
    rows = sliced.map((e) => ({
      id: e.project.id,
      name: e.project.name,
      constituency: `${e.project.constituency} (${normalizeProvinceName(e.project.province)})`,
      sector: normalizeSectorName(e.project.sector),
      status: e.project.status.toUpperCase(),
      budget: e.metrics.budget,
      spent: e.metrics.spent,
      utilizationPct: e.metrics.utilizationPct,
      transparencyPct: e.metrics.transparencyPct,
    }));

    const totalBudget = sliced.reduce((s, e) => s + e.metrics.budget, 0);
    const totalSpent = sliced.reduce((s, e) => s + e.metrics.spent, 0);
    totalsRow = {
      id: `${sliced.length} rows`,
      name: 'Displayed Projects Subtotal',
      constituency: '-',
      sector: '-',
      status: '-',
      budget: totalBudget,
      spent: totalSpent,
      utilizationPct: totalBudget > 0 ? Number(((totalSpent / totalBudget) * 100).toFixed(1)) : 0,
      transparencyPct:
        sliced.length > 0
          ? Math.round(sliced.reduce((s, e) => s + e.metrics.transparencyPct, 0) / sliced.length)
          : 0,
    };
  } else {
    // 'portfolio' summary / metrics view -> default structured breakdown by Sector + Status
    title =
      intent.resolvedFormat === 'metrics'
        ? 'Portfolio Financial & Execution Metrics'
        : 'Executive CDF Portfolio Briefing';
    columns = [
      { key: 'sector', label: 'Sector', align: 'left', format: 'text' },
      { key: 'projectsCount', label: 'Projects', align: 'right', format: 'number' },
      { key: 'budget', label: 'Total Budget', align: 'right', format: 'currency' },
      { key: 'spent', label: 'Disbursed', align: 'right', format: 'currency' },
      { key: 'utilizationPct', label: 'Disbursed %', align: 'right', format: 'percent' },
      { key: 'stalledCount', label: 'Stalled', align: 'right', format: 'number' },
      { key: 'avgTransparencyPct', label: 'Transparency %', align: 'right', format: 'percent' },
    ];
    rows = breakdowns.sectors.map((s) => ({
      sector: s.sector,
      projectsCount: s.projectsCount,
      budget: s.budget,
      spent: s.spent,
      utilizationPct: s.utilizationPct,
      stalledCount: s.stalledCount,
      avgTransparencyPct: s.avgTransparencyPct,
    }));
    const totalBudget = breakdowns.sectors.reduce((s, r) => s + r.budget, 0);
    const totalSpent = breakdowns.sectors.reduce((s, r) => s + r.spent, 0);
    totalsRow = {
      sector: `All Sectors (${breakdowns.sectors.length})`,
      projectsCount: breakdowns.sectors.reduce((s, r) => s + r.projectsCount, 0),
      budget: totalBudget,
      spent: totalSpent,
      utilizationPct: totalBudget > 0 ? Number(((totalSpent / totalBudget) * 100).toFixed(1)) : 0,
      stalledCount: breakdowns.sectors.reduce((s, r) => s + r.stalledCount, 0),
      avgTransparencyPct: scopedSummary.avgProjectTransparencyPct,
    };
  }

  // Verified analytical highlights & actionable recommendations
  const topSector = breakdowns.sectors[0];
  const topProv = [...breakdowns.provinces].sort((a, b) => b.utilizationPct - a.utilizationPct)[0];
  const highestStalledProv = [...breakdowns.provinces].sort((a, b) => b.stalledCount - a.stalledCount)[0];
  const stalledSpend = breakdowns.enrichedProjects
    .filter((e) => e.project.status === 'stalled')
    .reduce((s, e) => s + e.metrics.spent, 0);

  const highlights: string[] = [
    `Portfolio total disbursed stands at ${formatZmwCompact(scopedSummary.totalDisbursed)} of ${formatZmwCompact(scopedSummary.totalProjectBudget)} in tracked project budgets (${scopedSummary.disbursementRatioPct.toFixed(1)}% utilization across ${scopedSummary.projectsCount} projects).`,
    `Status distribution: ${scopedSummary.completeCount} complete, ${scopedSummary.ongoingCount} ongoing, ${scopedSummary.stalledCount} stalled (${formatZmwCompact(stalledSpend)} currently tied in stalled works), and ${scopedSummary.plannedCount} planned.`,
  ];
  if (topSector) {
    highlights.push(
      `Largest sector by allocation is ${topSector.sector} with ${formatZmwCompact(topSector.budget)} across ${topSector.projectsCount} project(s) (${topSector.utilizationPct}% utilized, ${topSector.avgTransparencyPct}% avg transparency).`
    );
  }
  if (topProv) {
    highlights.push(
      `${topProv.province} leads disbursement ratio at ${topProv.utilizationPct}% (${formatZmwCompact(topProv.spent)} of ${formatZmwCompact(topProv.budget)}).`
    );
  }
  if (breakdowns.anomalies.length > 0) {
    highlights.push(
      `Forensic pre-scan detected ${breakdowns.anomalies.length} priority risk alert(s), including ${scopedSummary.accReportsCount} ACC-escalated report(s).`
    );
  }

  const recommendations: string[] = [];
  if (highestStalledProv && highestStalledProv.stalledCount > 0) {
    recommendations.push(
      `Prioritize site audits in ${highestStalledProv.province} (${highestStalledProv.stalledCount} stalled project(s)) to recover blocked capital and enforce contractor milestones.`
    );
  }
  if (scopedSummary.avgProjectTransparencyPct < 60) {
    recommendations.push(
      `Mandate itemized daily expenditure logs and payment receipts for ongoing projects to lift average project transparency above ${scopedSummary.avgProjectTransparencyPct}%.`
    );
  }
  if (breakdowns.anomalies.some((a) => a.category === 'Duplicate Beneficiary NRC')) {
    recommendations.push(
      `Freeze empowerment disbursements flagged for duplicate NRC claims and cross-verify against Constituency Office registries.`
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      `Continue quarterly public ledger reconciliations across all ${scopedSummary.constituenciesCount} constituencies and verify completion certificates for ongoing works.`
    );
  }

  return {
    query,
    resolvedFormat: intent.resolvedFormat,
    datasetSubject: intent.datasetSubject,
    title,
    subtitle,
    scopeLabel,
    kpis,
    columns,
    rows,
    totalsRow,
    highlights,
    recommendations,
    scopeLabelShort: undefined,
  } as VerifiedAnalyticsReport;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildAnalyticsTableCsv(report: VerifiedAnalyticsReport): string {
  const headers = report.columns.map((c) => escapeCsvCell(c.label)).join(',');
  const body = report.rows.map((row) =>
    report.columns.map((c) => escapeCsvCell(row[c.key] ?? '')).join(',')
  );
  if (report.totalsRow) {
    body.push(
      report.columns.map((c) => escapeCsvCell(report.totalsRow?.[c.key] ?? '')).join(',')
    );
  }
  return [headers, ...body].join('\n');
}

export function buildGroundedAiAnalyticsPayload(scope: AnalyticsDatasetScope) {
  const breakdowns = computePortfolioBreakdowns(scope);
  return {
    summary: breakdowns.summary,
    provinceBreakdown: breakdowns.provinces,
    sectorBreakdown: breakdowns.sectors,
    topConstituencies: [...breakdowns.constituencies]
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((c) => ({
        name: c.name,
        province: normalizeProvinceName(c.province),
        mp: c.mp,
        projectsCount: c.projectsCount,
        budget: c.totalProjectBudget,
        spent: c.spent,
        stalledCount: c.stalledCount,
        score: c.score,
      })),
    lowestConstituencies: [...breakdowns.constituencies]
      .sort((a, b) => a.score - b.score || b.stalledCount - a.stalledCount)
      .slice(0, 12)
      .map((c) => ({
        name: c.name,
        province: normalizeProvinceName(c.province),
        mp: c.mp,
        projectsCount: c.projectsCount,
        budget: c.totalProjectBudget,
        spent: c.spent,
        stalledCount: c.stalledCount,
        score: c.score,
      })),
    anomalies: breakdowns.anomalies.slice(0, 15),
  };
}

export function evaluateRequestDeterministic(
  reqItem: ProjectRequest,
  projects: Project[],
  constituencies: ConstituencyInfo[]
): string {
  const constKey = normalizeConstituencyKey(reqItem.constituency);
  const matchingConst = constituencies.find((c) => normalizeConstituencyKey(c.name) === constKey);
  const sectorLower = normalizeSectorName(reqItem.sector).toLowerCase();
  const constProjects = projects.filter((p) => normalizeConstituencyKey(p.constituency) === constKey);
  const sameSectorProjects = constProjects.filter(
    (p) => normalizeSectorName(p.sector).toLowerCase() === sectorLower
  );

  const estCost = Number(reqItem.cost) || 0;
  const beneficiaries = Number(reqItem.beneficiaries) || 0;
  const costPerBeneficiary = beneficiaries > 0 && estCost > 0 ? Math.round(estCost / beneficiaries) : null;
  const allocated = matchingConst?.allocated || 30_400_000;
  const existingSpent = constProjects.reduce((s, p) => s + calculateProjectMetrics(p).spent, 0);
  const approxRemaining = Math.max(0, allocated - existingSpent);

  const eligibleSectors = ['education', 'health', 'roads', 'water', 'agriculture', 'youth'];
  const isStandardEligible = eligibleSectors.includes(sectorLower);

  const votes = reqItem.votes || 0;
  const rejects = reqItem.rejects || 0;
  const priority =
    votes >= 15 || sectorLower === 'water' || sectorLower === 'health'
      ? 'High'
      : votes >= 5
        ? 'Medium'
        : 'Standard Review';

  return [
    `1. ELIGIBILITY (CDF Act No. 11 of 2018): ${isStandardEligible ? 'ELIGIBLE' : 'VERIFY SCOPE'} — Sector "${reqItem.sector}" falls under ${isStandardEligible ? 'approved public community infrastructure/development categories' : 'discretionary community categories requiring CDFC verification'}.`,
    `2. DUPLICATION CHECK (${reqItem.constituency}): ${sameSectorProjects.length === 0 ? `LOW RISK — 0 existing ${normalizeSectorName(reqItem.sector)} projects currently active in ${reqItem.constituency}.` : `MODERATE OVERLAP — ${sameSectorProjects.length} existing ${normalizeSectorName(reqItem.sector)} project(s) recorded (${sameSectorProjects.map((p) => `${p.id} ${p.name}`).slice(0, 3).join('; ')}). Confirm distinct ward placement.`}`,
    `3. COST & CONSTITUENCY HEADROOM: Estimated cost is ${estCost > 0 ? formatZmwCompact(estCost) : 'not specified'}${costPerBeneficiary ? ` (approx. K${costPerBeneficiary.toLocaleString()} per beneficiary across ${beneficiaries.toLocaleString()} citizens)` : ''}. Constituency has approx. ${formatZmwCompact(approxRemaining)} unspent from its ${formatZmwCompact(allocated)} annual allocation.`,
    `4. COMMUNITY SIGNAL & PRIORITY: ${votes} support vote(s) vs ${rejects} objection(s) · Priority: ${priority}.`,
    `5. RECOMMENDATION: ${estCost > approxRemaining && approxRemaining > 0 ? 'Request Revised Phasing — estimated cost exceeds remaining annual constituency headroom.' : sameSectorProjects.length > 2 ? 'Request Ward Mapping — confirm no overlap with existing sector projects before CDFC approval.' : 'Advance to CDFC Technical Appraisal for bill-of-quantities and ward validation.'}`,
  ].join('\n\n');
}

export function evaluateApplicationDeterministic(
  application: Application,
  allApplications: Application[],
  constituencies: ConstituencyInfo[]
): string {
  const nrcKey = (application.nrc || '').trim().toUpperCase();
  const nrcMatches = nrcKey
    ? allApplications.filter((a) => (a.nrc || '').trim().toUpperCase() === nrcKey && a.id !== application.id)
    : [];
  const requestedAmt = Number(application.amount) || 0;
  const constMatch = constituencies.find(
    (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(application.constituency)
  );

  let amountAssessment = 'Amount not specified — verify schedule before disbursement.';
  if (requestedAmt > 0) {
    if (application.category === 'Grant' && requestedAmt > 50_000) {
      amountAssessment = `EXCEEDS TYPICAL CAP — Requested ${formatZmwCompact(requestedAmt)} exceeds standard CDF Grant range (K5,000–K50,000). Require special CDFC justification.`;
    } else if (requestedAmt < 1_000) {
      amountAssessment = `LOW AMOUNT — Requested K${requestedAmt.toLocaleString()} should be confirmed against applicant budget.`;
    } else {
      amountAssessment = `WITHIN BENCHMARK — Requested ${formatZmwCompact(requestedAmt)} aligns with standard ${application.category} empowerment guidelines.`;
    }
  }

  return [
    `1. ELIGIBILITY & RESIDENCY: ${nrcKey ? `NRC ${nrcKey} supplied` : 'MISSING NRC'} for ${application.constituency}${constMatch ? ` (${normalizeProvinceName(constMatch.province)} Province, MP: ${constMatch.mp})` : ''}. Category: ${application.category}.`,
    `2. DUPLICATE NRC CROSS-CHECK: ${nrcMatches.length === 0 ? 'PASS — No conflicting applications found with this NRC in the live registry.' : `ALERT (${nrcMatches.length} CONFLICT) — Same NRC appears on ${nrcMatches.map((m) => `${m.id} (${m.category}, ${m.status})`).join(', ')}. Hold disbursement until verified.`}`,
    `3. AMOUNT REASONABLENESS: ${amountAssessment}`,
    `4. FINAL RECOMMENDATION: ${!nrcKey || nrcMatches.length > 0 ? 'HOLD / VERIFY — Resolve missing or duplicate NRC records prior to approval.' : application.category === 'Grant' && requestedAmt > 50_000 ? 'CONDITIONAL REVIEW — Confirm cooperative size or adjust amount to standard K5,000–K50,000 threshold.' : 'RECOMMEND APPROVAL — Subject to standard Constituency Empowerment Sub-Committee verification.'}`,
  ].join('\n\n');
}

export function answerChatDeterministically(message: string, scope: AnalyticsDatasetScope): string {
  const clean = (message || '').trim().toLowerCase();
  const breakdowns = computePortfolioBreakdowns(scope);
  const { summary, provinces, sectors, enrichedProjects, constituencies } = breakdowns;

  if (/^(hi|hello|hey|help|what can you do)/i.test(clean)) {
    return [
      `Hello! I am the CDF Intelligent Advisor grounded on ${summary.projectsCount} live projects across ${summary.constituenciesCount} constituencies.`,
      `Try asking:`,
      `• "What is the national budget and disbursement rate?"`,
      `• "Show stalled projects and funds blocked"`,
      `• "Compare all 10 provinces by disbursement"`,
      `• "How is [Constituency Name] performing?"`,
      `• "Who is the MP for [Constituency Name]?"`,
    ].join('\n');
  }

  // Specific project ID lookup (e.g. P001, P042)
  const idMatch = /\b(p\d{2,4})\b/i.exec(clean);
  if (idMatch) {
    const targetId = idMatch[1].toUpperCase();
    const match = enrichedProjects.find((e) => e.project.id.toUpperCase() === targetId);
    if (match) {
      return [
        `${match.project.id}: ${match.project.name} (${match.project.constituency}, ${normalizeProvinceName(match.project.province)})`,
        `• Status: ${match.project.status.toUpperCase()} · Sector: ${match.project.sector}`,
        `• MP: ${match.resolvedMp}`,
        `• Budget: ${formatZmwCompact(match.metrics.budget)} · Disbursed: ${formatZmwCompact(match.metrics.spent)} (${match.metrics.utilizationPct}%) · Remaining: ${formatZmwCompact(match.metrics.remaining)}`,
        `• Transparency Score: ${match.metrics.transparencyPct}% (${match.metrics.documentedLogsCount}/${match.metrics.dailyLogsCount} verified daily logs)`,
      ].join('\n');
    }
  }

  // Specific constituency lookup
  const constMatch = [...constituencies]
    .sort((a, b) => b.name.length - a.name.length)
    .find((c) => clean.includes(c.name.toLowerCase()));
  if (constMatch) {
    const cProjs = enrichedProjects.filter(
      (e) => normalizeConstituencyKey(e.project.constituency) === normalizeConstituencyKey(constMatch.name)
    );
    return [
      `${constMatch.name} Constituency (${normalizeProvinceName(constMatch.province)} Province)`,
      `• MP: ${constMatch.mp} (${constMatch.party})`,
      `• Allocation: ${formatZmwCompact(constMatch.allocated)} · Disbursed: ${formatZmwCompact(constMatch.spent)} (${constMatch.allocationUtilizationPct}% of allocation)`,
      `• Tracked Projects: ${cProjs.length} (${constMatch.completeCount} complete, ${constMatch.ongoingCount} ongoing, ${constMatch.stalledCount} stalled) · Transparency: ${constMatch.score}%`,
      ...cProjs
        .slice(0, 5)
        .map(
          (e) =>
            `• ${e.project.id} ${e.project.name} — ${e.project.status.toUpperCase()}, ${formatZmwCompact(e.metrics.spent)} / ${formatZmwCompact(e.metrics.budget)} (${e.metrics.transparencyPct}% transp.)`
        ),
    ].join('\n');
  }

  // Specific province lookup
  const provMatch = CANONICAL_PROVINCES.find(
    (p) => clean.includes(p.toLowerCase()) || (p === 'North-Western' && clean.includes('north western'))
  );
  if (provMatch) {
    const pRow = provinces.find((p) => p.province === provMatch);
    if (pRow) {
      return [
        `${pRow.province} Province CDF Summary`,
        `• Constituencies: ${pRow.constituenciesCount} · Allocation: ${formatZmwCompact(pRow.allocation)}`,
        `• Tracked Projects: ${pRow.projectsCount} (${pRow.completeCount} complete, ${pRow.ongoingCount} ongoing, ${pRow.stalledCount} stalled)`,
        `• Project Budget: ${formatZmwCompact(pRow.budget)} · Disbursed: ${formatZmwCompact(pRow.spent)} (${pRow.utilizationPct}%)`,
        `• Average Transparency: ${pRow.avgTransparencyPct}% · Citizen Reports: ${pRow.reportsCount} (${pRow.accReportsCount} ACC)`,
      ].join('\n');
    }
  }

  if (/\b(stall|delay|stuck|blocked)\b/.test(clean)) {
    const stalled = enrichedProjects
      .filter((e) => e.project.status === 'stalled')
      .sort((a, b) => b.metrics.spent - a.metrics.spent);
    if (stalled.length === 0) {
      return `There are currently 0 stalled projects in the active registry scope.`;
    }
    const stalledBudget = stalled.reduce((s, e) => s + e.metrics.budget, 0);
    const stalledSpent = stalled.reduce((s, e) => s + e.metrics.spent, 0);
    return [
      `Stalled Projects Summary: ${stalled.length} project(s) stalled (${formatZmwCompact(stalledSpent)} disbursed out of ${formatZmwCompact(stalledBudget)} budgeted).`,
      `Top stalled projects by disbursed funds:`,
      ...stalled
        .slice(0, 6)
        .map(
          (e) =>
            `• ${e.project.id}: ${e.project.name} (${e.project.constituency}) — ${formatZmwCompact(e.metrics.spent)} spent (${e.metrics.utilizationPct}%), MP: ${e.resolvedMp}`
        ),
    ].join('\n');
  }

  if (/\b(sector|education|health|roads?|water|agricultur|youth)\b/.test(clean)) {
    return [
      `Sector Breakdown (${summary.projectsCount} tracked projects):`,
      ...sectors.map(
        (s) =>
          `• ${s.sector}: ${s.projectsCount} projects · Budget ${formatZmwCompact(s.budget)} · Disbursed ${formatZmwCompact(s.spent)} (${s.utilizationPct}%) · ${s.avgTransparencyPct}% transp.`
      ),
    ].join('\n');
  }

  if (/\b(bursar|grant|apply|empowerment|agricultur)\b/.test(clean)) {
    return [
      `How to Apply for CDF Empowerment Support:`,
      `• Bursaries: Tuition, boarding, and uniforms for secondary/tertiary students. Submit via the Apply for Support tab or Constituency Office with NRC and school admission/fee letter.`,
      `• Grants (K5,000–K50,000): For youth, women, and disability-led clubs or SMEs.`,
      `• Agricultural Support: Farming inputs, seeds, and irrigation tools for small-scale farmers.`,
      `• Live Applications Tracked: ${summary.applicationsCount} record(s) currently in scope.`,
    ].join('\n');
  }

  if (/\b(corrupt|report|acc|fraud|misuse|whistleblow)\b/.test(clean)) {
    return [
      `Whistleblowing & ACC Escalation Status:`,
      `• Total Reports Filed: ${summary.reportsCount} (${summary.accReportsCount} escalated to the Anti-Corruption Commission).`,
      `• Citizens can submit evidence photos anonymously via the Report Misuse tab or call ACC toll-free on 0800 302 302 / SMS 4747.`,
    ].join('\n');
  }

  return [
    `Live CDF Registry Snapshot (${summary.constituenciesCount} constituencies · ${summary.projectsCount} projects):`,
    `• Constituency Allocation Total: ${formatZmwCompact(summary.totalConstituencyAllocation)} (${formatZmwCompact(summary.totalAllocationRemaining)} remaining)`,
    `• Project Budgets: ${formatZmwCompact(summary.totalProjectBudget)} · Disbursed: ${formatZmwCompact(summary.totalDisbursed)} (${summary.disbursementRatioPct.toFixed(1)}%)`,
    `• Status Split: ${summary.completeCount} complete, ${summary.ongoingCount} ongoing, ${summary.stalledCount} stalled, ${summary.plannedCount} planned`,
    `• Avg Transparency: ${summary.avgProjectTransparencyPct}% projects · ${summary.avgConstituencyTransparencyPct}% constituencies`,
    `Ask about any constituency, project ID (e.g. P001), province, sector, or stalled projects for detailed numbers.`,
  ].join('\n');
}
