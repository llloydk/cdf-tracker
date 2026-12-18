import { Application, DailyExpenditure, Project, ProjectRequest, Report } from '../types';
import { ConstituencyInfo } from '../constituencies';

export const CDF_PER_CONSTITUENCY = 30_400_000;

export interface ProjectMetrics {
  budget: number;
  spent: number;
  remaining: number;
  rawRemaining: number;
  overBudget: boolean;
  overBudgetAmount: number;
  pct: number;
  utilizationPct: number;
  transparencyPct: number;
  dailyLogsCount: number;
  documentedLogsCount: number;
  latestContractor: string;
}

export interface ConstituencyMetrics extends ConstituencyInfo {
  projectsCount: number;
  totalProjectBudget: number;
  budget: number;
  spent: number;
  remaining: number;
  disbursementRatioPct: number;
  allocationUtilizationPct: number;
  completeCount: number;
  stalledCount: number;
  ongoingCount: number;
  plannedCount: number;
  reportCount: number;
  score: number;
}

export interface DashboardSummary {
  constituenciesCount: number;
  totalConstituencyAllocation: number;
  avgConstituencyAllocation: number;
  totalProjectBudget: number;
  totalDisbursed: number;
  totalAllocationRemaining: number;
  totalProjectRemaining: number;
  disbursementRatioPct: number;
  allocationUtilizationPct: number;
  avgProjectTransparencyPct: number;
  avgConstituencyTransparencyPct: number;
  projectsCount: number;
  plannedCount: number;
  ongoingCount: number;
  completeCount: number;
  stalledCount: number;
  reportsCount: number;
  accReportsCount: number;
  requestsCount: number;
  applicationsCount: number;
  constituencyMetrics: ConstituencyMetrics[];
}

export const LEGACY_CONSTITUENCY_ALIASES: Record<string, string> = {
  choma: 'Choma Central',
  livingstone: 'Livingstone Central',
  mansa: 'Mansa West',
  'mansa central': 'Mansa West',
  mbala: 'Mbala Central',
  monze: 'Monze Central',
  chilanga: 'Chilanga North',
  chingola: 'Chingola Central',
  'kapiri mposhi': 'Kapiri Mposhi East',
  bwacha: 'Bwacha North',
  keembe: 'Keembe East',
  mumbwa: 'Mumbwa Central',
  mwembezhi: 'Mwembezhi East',
  lufwanyama: 'Lufwanyama East',
  mpongwe: 'Mpongwe East',
  chadiza: 'Chadiza East',
  chipangali: 'Chipangali East',
  malambo: 'Malambo East',
  nyimba: 'Nyimba North',
  kafue: 'Kafue East',
  chongwe: 'Chongwe East',
  chifunabuli: 'Chifunabuli North',
  mpika: 'Mpika North',
  mpulungu: 'Mpulungu North',
  kabompo: 'Kabompo East',
  mwinilunga: 'Mwinilunga East',
  kalomo: 'Kalomo Central',
  kazungula: 'Kazungula North',
  magoye: 'Magoye East',
  namwala: 'Namwala East',
  solwezi: 'Solwezi Central',
  chinsali: 'Chinsali Central',
  kasama: 'Kasama Central',
  luwingu: 'Luwingu Central',
  mongu: 'Mongu Central',
};

export function normalizeConstituencyKey(name?: string | null): string {
  const cleaned = (name || '')
    .trim()
    .toLowerCase()
    .replace(/[-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+constituency$/i, '')
    .trim();
  if (!cleaned) return '';
  const aliased = LEGACY_CONSTITUENCY_ALIASES[cleaned];
  if (aliased) {
    return aliased
      .trim()
      .toLowerCase()
      .replace(/[-–—]+/g, ' ')
      .replace(/\s+/g, ' ');
  }
  return cleaned;
}

export function resolveCanonicalConstituencyName(
  rawName: string | undefined | null,
  constituencies: Pick<ConstituencyInfo, 'name'>[] = []
): string {
  const raw = (rawName || '').trim();
  if (!raw) return '';
  const targetKey = normalizeConstituencyKey(raw);
  const matched = constituencies.find((c) => normalizeConstituencyKey(c.name) === targetKey);
  if (matched) return matched.name;
  const cleaned = raw
    .toLowerCase()
    .replace(/[-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+constituency$/i, '')
    .trim();
  return LEGACY_CONSTITUENCY_ALIASES[cleaned] || raw.replace(/\s+constituency$/i, '').trim();
}

export function mergeCanonicalAndDbConstituencies(
  canonicalList: ConstituencyInfo[],
  dbList: ConstituencyInfo[],
  projects: Project[] = [],
  deletedNames: ReadonlyArray<string> | Set<string> = []
): ConstituencyInfo[] {
  const deletedRaw = new Set(Array.from(deletedNames).map((s) => s.trim()).filter(Boolean));
  const deletedKeys = new Set(
    Array.from(deletedNames)
      .map((s) => normalizeConstituencyKey(s))
      .filter(Boolean)
  );

  const map = new Map<string, ConstituencyInfo>();

  for (const c of canonicalList) {
    const key = normalizeConstituencyKey(c.name);
    if (!key || deletedKeys.has(key) || deletedRaw.has(c.name)) continue;
    map.set(key, { ...c });
  }

  for (const item of dbList) {
    const key = normalizeConstituencyKey(item.name);
    if (!key || deletedKeys.has(key) || deletedRaw.has(item.name)) continue;
    const existing = map.get(key);
    if (existing) {
      map.set(key, {
        name: existing.name,
        province: item.province || existing.province,
        mp: item.mp || existing.mp,
        party: item.party || existing.party,
        score: typeof item.score === 'number' ? item.score : existing.score,
        allocated:
          typeof item.allocated === 'number' && item.allocated > 0
            ? item.allocated
            : existing.allocated,
      });
    } else {
      map.set(key, {
        ...item,
        name: resolveCanonicalConstituencyName(item.name, canonicalList) || item.name.trim(),
        score: typeof item.score === 'number' ? item.score : 0,
        allocated:
          typeof item.allocated === 'number' && item.allocated > 0
            ? item.allocated
            : CDF_PER_CONSTITUENCY,
      });
    }
  }

  for (const p of projects) {
    const key = normalizeConstituencyKey(p.constituency);
    if (!key || deletedKeys.has(key) || map.has(key)) continue;
    const displayName = resolveCanonicalConstituencyName(p.constituency, canonicalList) || p.constituency.trim();
    map.set(key, {
      name: displayName,
      province: p.province || 'Lusaka',
      mp: p.mp || 'Hon. MP',
      party: 'TBC',
      score: 0,
      allocated: CDF_PER_CONSTITUENCY,
    });
  }

  return Array.from(map.values());
}

/**
 * Builds an O(1) lookup map from normalized constituency name to canonical MP name.
 */
export function buildConstituencyMpMap(constituencies: ConstituencyInfo[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const c of constituencies) {
    const key = normalizeConstituencyKey(c.name);
    if (key && (c.mp || '').trim()) {
      map.set(key, c.mp.trim());
    }
  }
  return map;
}

/**
 * Resolves the canonical MP name for a project using the live Constituency Registry
 * first, falling back to the project's stored MP string.
 */
export function resolveProjectMp(
  project: Pick<Project, 'constituency' | 'mp'>,
  mpMap: Map<string, string>
): string {
  return mpMap.get(normalizeConstituencyKey(project.constituency)) || project.mp;
}

/**
 * Computes total spent for a project from its optional historical baseSpent
 * and all recorded daily expenditure entries.
 * - If dailyLogs exist and baseSpent is defined, spent = baseSpent + sum(dailyLogs).
 * - If dailyLogs exist and baseSpent is undefined, spent = sum(dailyLogs).
 * - If no dailyLogs exist yet, falls back to project.spent (or baseSpent).
 */
export function computeProjectSpent(
  project: Pick<Project, 'spent' | 'baseSpent' | 'dailyLogs'>
): number {
  const logs = project.dailyLogs || [];
  if (logs.length > 0) {
    const logsTotal = logs.reduce((sum, entry) => sum + Math.max(0, Number(entry.amount) || 0), 0);
    const base = Math.max(0, Number(project.baseSpent) || 0);
    return Math.round(base + logsTotal);
  }
  return Math.max(0, Math.round(Number(project.spent ?? project.baseSpent ?? 0) || 0));
}

/**
 * Computes documentation completeness (0 to 1) of a single daily expenditure entry.
 * Evaluates the 4 required transparency pillars:
 *  1. Where funds go (whereItGoes)
 *  2. Things/materials used on (materialsUsed)
 *  3. Contractor or company used (contractorName)
 *  4. Uploaded proof/receipt/photo (attachments)
 */
export function computeDailyLogCompleteness(entry: DailyExpenditure): number {
  let checks = 0;
  if ((entry.whereItGoes || '').trim().length > 0) checks += 1;
  if ((entry.materialsUsed || '').trim().length > 0) checks += 1;
  if ((entry.contractorName || '').trim().length > 0) checks += 1;
  if (Array.isArray(entry.attachments) && entry.attachments.length > 0) checks += 1;
  return checks / 4;
}

/**
 * Computes all synchronized financial and transparency metrics for a project.
 * Used identically by both the Admin maintenance registry and Citizen views.
 */
export function calculateProjectMetrics(project: Project): ProjectMetrics {
  const budget = Math.max(0, Math.round(Number(project.budget) || 0));
  const spent = computeProjectSpent(project);
  const rawRemaining = budget - spent;
  const remaining = Math.max(0, rawRemaining);
  const overBudget = budget > 0 ? spent > budget : spent > 0;
  const overBudgetAmount = overBudget ? spent - budget : 0;

  // Clamped integer utilization (0-100) for progress bars & milestones,
  // plus exact 1-decimal utilization ratio (unclamped) for unified cross-tab metrics.
  const pct = budget > 0 ? Math.min(100, Math.max(0, Math.round((spent / budget) * 100))) : 0;
  const utilizationPct = budget > 0 ? Number(((spent / budget) * 100).toFixed(1)) : 0;

  const logs = project.dailyLogs || [];
  const dailyLogsCount = logs.length;
  const documentedLogsCount = logs.filter((l) => computeDailyLogCompleteness(l) === 1).length;

  // Latest contractor from newest daily log (by date/recordedAt), else project.contractor
  let latestContractor = (project.contractor || '').trim();
  if (logs.length > 0) {
    const sorted = [...logs].sort((a, b) =>
      `${b.date || ''}_${b.recordedAt || ''}`.localeCompare(`${a.date || ''}_${a.recordedAt || ''}`)
    );
    const withContractor = sorted.find((l) => (l.contractorName || '').trim().length > 0);
    if (withContractor) {
      latestContractor = withContractor.contractorName.trim();
    }
  }

  // Transparency % calculation (0 - 100):
  // - 50 pts: Financial utilization (spent / budget, capped at 100% utilization)
  // - 50 pts: Documentation & proof completeness across daily logs
  //           (if legacy seeded project has spent > 0 but no daily logs yet, partial baseline credit by status)
  // - Penalties: -20 if stalled, -15 if overspent without updating budget
  let transparencyPct = 0;
  if (budget > 0 && (spent > 0 || dailyLogsCount > 0)) {
    const utilizationRatio = Math.min(1, spent / budget);
    const utilPoints = utilizationRatio * 50;

    let docPoints = 0;
    if (dailyLogsCount > 0) {
      const avgCompleteness =
        logs.reduce((sum, entry) => sum + computeDailyLogCompleteness(entry), 0) / dailyLogsCount;
      docPoints = avgCompleteness * 50;
    } else if (spent > 0) {
      // Seeded project before daily expenditure logging began
      docPoints =
        project.status === 'complete'
          ? 35
          : project.status === 'ongoing'
            ? 20
            : project.status === 'stalled'
              ? 5
              : 10;
    }

    const stalledPenalty = project.status === 'stalled' ? 20 : 0;
    const overspendPenalty = overBudget ? 15 : 0;
    transparencyPct = Math.round(
      Math.max(0, Math.min(100, utilPoints + docPoints - stalledPenalty - overspendPenalty))
    );
  }

  return {
    budget,
    spent,
    remaining,
    rawRemaining,
    overBudget,
    overBudgetAmount,
    pct,
    utilizationPct,
    transparencyPct,
    dailyLogsCount,
    documentedLogsCount,
    latestContractor,
  };
}

/**
 * Returns an updated Project object with synchronized spent, remaining, pct,
 * transparencyPct, contractor, and lastUpdated fields ready for Firestore persistence.
 */
export function buildSyncedProjectPayload(
  project: Project,
  overrides: Partial<Project> = {}
): Project {
  const merged: Project = {
    ...project,
    ...overrides,
  };
  const metrics = calculateProjectMetrics(merged);
  const next: Project = {
    ...merged,
    budget: metrics.budget,
    spent: metrics.spent,
    remaining: metrics.remaining,
    pct: metrics.pct,
    transparencyPct: metrics.transparencyPct,
    lastUpdated: new Date().toISOString(),
  };
  if (metrics.latestContractor) {
    next.contractor = metrics.latestContractor;
  }
  return next;
}

/**
 * Computes constituency-level metrics and transparency score directly from its
 * Project Maintenance Registry entries (never diluted away from project transparency).
 * - If the constituency has 0 projects in the registry, transparency is 0%.
 * - Otherwise, transparency equals the constituency's Project Maintenance Registry
 *   transparency (budget-weighted average across its projects; exact match for 1 project),
 *   with only active whistleblower reports deducted when filed.
 */
export function calculateConstituencyMetrics(
  constituency: ConstituencyInfo,
  allProjects: Project[],
  allReports: Report[]
): ConstituencyMetrics {
  const targetKey = normalizeConstituencyKey(constituency.name);
  const constProjects = allProjects.filter(
    (p) => normalizeConstituencyKey(p.constituency) === targetKey
  );
  const projectMetrics = constProjects.map((p) => ({
    project: p,
    metrics: calculateProjectMetrics(p),
  }));

  const allocated =
    constituency.allocated != null && Number.isFinite(Number(constituency.allocated)) && Number(constituency.allocated) > 0
      ? Math.round(Number(constituency.allocated))
      : CDF_PER_CONSTITUENCY;

  const totalProjectBudget = projectMetrics.reduce((sum, item) => sum + item.metrics.budget, 0);
  const spent = projectMetrics.reduce((sum, item) => sum + item.metrics.spent, 0);
  const remaining = Math.max(0, allocated - spent);
  const disbursementRatioPct =
    totalProjectBudget > 0 ? Number(((spent / totalProjectBudget) * 100).toFixed(1)) : 0;
  const allocationUtilizationPct =
    allocated > 0 ? Number(((spent / allocated) * 100).toFixed(1)) : 0;

  const completeCount = constProjects.filter((p) => p.status === 'complete').length;
  const stalledCount = constProjects.filter((p) => p.status === 'stalled').length;
  const ongoingCount = constProjects.filter((p) => p.status === 'ongoing').length;
  const plannedCount = constProjects.filter((p) => p.status === 'planned').length;
  const reportCount = allReports.filter(
    (r) => normalizeConstituencyKey(r.constituency) === targetKey
  ).length;

  let score = 0;
  if (constProjects.length > 0) {
    const weightedProjectTransparency =
      totalProjectBudget > 0
        ? projectMetrics.reduce(
            (sum, item) => sum + item.metrics.transparencyPct * item.metrics.budget,
            0
          ) / totalProjectBudget
        : projectMetrics.reduce((sum, item) => sum + item.metrics.transparencyPct, 0) /
          constProjects.length;

    const reportPenalty = Math.min(reportCount * 4, 16);

    score = Math.round(
      Math.max(0, Math.min(100, weightedProjectTransparency - reportPenalty))
    );
  }

  return {
    ...constituency,
    allocated,
    projectsCount: constProjects.length,
    totalProjectBudget,
    budget: totalProjectBudget,
    spent,
    remaining,
    disbursementRatioPct,
    allocationUtilizationPct,
    completeCount,
    stalledCount,
    ongoingCount,
    plannedCount,
    reportCount,
    score,
  };
}

/**
 * Single source of truth for all cross-tab figures across the Hero banner,
 * Projects tab, Constituencies tab, Analytics (Insights) tab, and Admin Section.
 */
export function calculateDashboardSummary(
  constituencies: ConstituencyInfo[],
  projects: Project[],
  reports: Report[],
  requests: ProjectRequest[] = [],
  applications: Application[] = []
): DashboardSummary {
  const constituencyMetrics = constituencies.map((c) =>
    calculateConstituencyMetrics(c, projects, reports)
  );

  let totalProjectBudget = 0;
  let totalDisbursed = 0;
  let totalProjectRemaining = 0;
  let projectTransparencySum = 0;
  let weightedProjectTransparencySum = 0;
  let plannedCount = 0;
  let ongoingCount = 0;
  let completeCount = 0;
  let stalledCount = 0;

  for (const p of projects) {
    const m = calculateProjectMetrics(p);
    totalProjectBudget += m.budget;
    totalDisbursed += m.spent;
    totalProjectRemaining += m.remaining;
    projectTransparencySum += m.transparencyPct;
    weightedProjectTransparencySum += m.transparencyPct * m.budget;
    if (p.status === 'planned') plannedCount += 1;
    else if (p.status === 'ongoing') ongoingCount += 1;
    else if (p.status === 'complete') completeCount += 1;
    else if (p.status === 'stalled') stalledCount += 1;
  }

  const totalConstituencyAllocation = constituencyMetrics.reduce((sum, c) => sum + c.allocated, 0);
  const totalAllocationRemaining = constituencyMetrics.reduce((sum, c) => sum + c.remaining, 0);
  const constituenciesCount = constituencyMetrics.length;
  const avgConstituencyAllocation =
    constituenciesCount > 0
      ? Math.round(totalConstituencyAllocation / constituenciesCount)
      : CDF_PER_CONSTITUENCY;

  const avgConstituencyTransparencyPct =
    constituenciesCount > 0
      ? Math.round(
          constituencyMetrics.reduce((sum, c) => sum + c.score, 0) / constituenciesCount
        )
      : 0;

  const projectsCount = projects.length;
  const avgProjectTransparencyPct =
    projectsCount > 0
      ? Math.round(
          totalProjectBudget > 0
            ? weightedProjectTransparencySum / totalProjectBudget
            : projectTransparencySum / projectsCount
        )
      : 0;

  const disbursementRatioPct =
    totalProjectBudget > 0
      ? Number(((totalDisbursed / totalProjectBudget) * 100).toFixed(1))
      : 0;

  const allocationUtilizationPct =
    totalConstituencyAllocation > 0
      ? Number(((totalDisbursed / totalConstituencyAllocation) * 100).toFixed(1))
      : 0;

  const reportsCount = reports.length;
  const accReportsCount = reports.filter((r) => Boolean(r.acc)).length;

  return {
    constituenciesCount,
    totalConstituencyAllocation,
    avgConstituencyAllocation,
    totalProjectBudget,
    totalDisbursed,
    totalAllocationRemaining,
    totalProjectRemaining,
    disbursementRatioPct,
    allocationUtilizationPct,
    avgProjectTransparencyPct,
    avgConstituencyTransparencyPct,
    projectsCount,
    plannedCount,
    ongoingCount,
    completeCount,
    stalledCount,
    reportsCount,
    accReportsCount,
    requestsCount: requests.length,
    applicationsCount: applications.length,
    constituencyMetrics,
  };
}


