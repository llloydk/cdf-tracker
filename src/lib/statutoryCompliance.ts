import { Application, CashbookVoucherRecord, Project, Report } from '../types';
import { ConstituencyInfo } from '../constituencies';
import { calculateProjectMetrics, normalizeConstituencyKey } from './cdfCalculations';

export const STATUTORY_BENCHMARKS = {
  communityProjectsPct: 60,
  empowermentPct: 20,
  bursariesPct: 20,
} as const;

export const CORE_SECTORS = ['Education', 'Health', 'Roads', 'Water', 'Agriculture', 'Youth'] as const;

export interface StatutoryPillarBreakdown {
  key: 'communityProjects' | 'empowerment' | 'bursaries';
  label: string;
  targetPct: number;
  targetAmount: number;
  committedAmount: number;
  actualSharePct: number;
  variancePct: number;
  itemCount: number;
}

export interface SectorDistributionItem {
  sector: string;
  projectsCount: number;
  budget: number;
  spent: number;
  sharePct: number;
}

export interface EmpowermentSubSplit {
  grantsTargetPct: number;
  loansTargetPct: number;
  grantsTargetAmount: number;
  loansTargetAmount: number;
  grantsCommittedAmount: number;
  loansCommittedAmount: number;
}

export interface StatutoryComplianceReport {
  scopeLabel: string;
  totalAllocation: number;
  totalCommitted: number;
  utilizationOfAllocationPct: number;
  disasterReserveTargetAmount: number;
  empowermentSubSplit: EmpowermentSubSplit;
  pillars: StatutoryPillarBreakdown[];
  sectorDistribution: SectorDistributionItem[];
  missingSectors: string[];
  complianceStatus: 'Balanced' | 'Infrastructure-Heavy' | 'Empowerment Gap' | 'Low Commitment';
  complianceNote: string;
}

function parseNumericAmount(raw?: string): number {
  const cleaned = String(raw || '').replace(/[^0-9.]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
}

export function computeStatutoryCompliance(
  scopeConstituency: string | null,
  totalAllocation: number,
  projects: Project[],
  applications: Application[]
): StatutoryComplianceReport {
  const targetKey = scopeConstituency ? normalizeConstituencyKey(scopeConstituency) : '';
  const scopedProjects = targetKey
    ? projects.filter((p) => normalizeConstituencyKey(p.constituency) === targetKey)
    : projects;
  const scopedApps = targetKey
    ? applications.filter((a) => normalizeConstituencyKey(a.constituency) === targetKey)
    : applications;

  const projectBudgetTotal = scopedProjects.reduce((sum, p) => sum + calculateProjectMetrics(p).budget, 0);

  const nonRejectedApps = scopedApps.filter((a) => a.status !== 'Rejected');
  const grantAndAgriApps = nonRejectedApps.filter(
    (a) =>
      a.category === 'Grant' ||
      a.category === 'Empowerment Loan' ||
      a.category === 'Agricultural Support'
  );
  const bursaryApps = nonRejectedApps.filter((a) => a.category === 'Bursary');

  const grantsAndAgriOnlyAmount = nonRejectedApps
    .filter((a) => a.category === 'Grant' || a.category === 'Agricultural Support')
    .reduce((sum, a) => sum + parseNumericAmount(a.amount), 0);
  const softLoansAmount = nonRejectedApps
    .filter((a) => a.category === 'Empowerment Loan')
    .reduce((sum, a) => sum + parseNumericAmount(a.amount), 0);

  const empowermentAmount = grantAndAgriApps.reduce((sum, a) => sum + parseNumericAmount(a.amount), 0);
  const bursariesAmount = bursaryApps.reduce((sum, a) => sum + parseNumericAmount(a.amount), 0);

  const totalCommitted = projectBudgetTotal + empowermentAmount + bursariesAmount;
  const allocation = Math.max(0, Math.round(totalAllocation));
  const denom = totalCommitted > 0 ? totalCommitted : 1;

  const projectSharePct = totalCommitted > 0 ? Number(((projectBudgetTotal / denom) * 100).toFixed(1)) : 0;
  const empowermentSharePct = totalCommitted > 0 ? Number(((empowermentAmount / denom) * 100).toFixed(1)) : 0;
  const bursarySharePct = totalCommitted > 0 ? Number(((bursariesAmount / denom) * 100).toFixed(1)) : 0;

  const empowermentTargetTotal = Math.round(allocation * 0.2);

  const pillars: StatutoryPillarBreakdown[] = [
    {
      key: 'communityProjects',
      label: 'Community Infrastructure Projects (incl. 5% Disaster Reserve)',
      targetPct: STATUTORY_BENCHMARKS.communityProjectsPct,
      targetAmount: Math.round(allocation * 0.6),
      committedAmount: projectBudgetTotal,
      actualSharePct: projectSharePct,
      variancePct: Number((projectSharePct - STATUTORY_BENCHMARKS.communityProjectsPct).toFixed(1)),
      itemCount: scopedProjects.length,
    },
    {
      key: 'empowerment',
      label: 'Youth, Women & Community Empowerment (40% Grants / 60% Soft Loans)',
      targetPct: STATUTORY_BENCHMARKS.empowermentPct,
      targetAmount: empowermentTargetTotal,
      committedAmount: empowermentAmount,
      actualSharePct: empowermentSharePct,
      variancePct: Number((empowermentSharePct - STATUTORY_BENCHMARKS.empowermentPct).toFixed(1)),
      itemCount: grantAndAgriApps.length,
    },
    {
      key: 'bursaries',
      label: 'Secondary Boarding & TEVETA Skills Bursaries',
      targetPct: STATUTORY_BENCHMARKS.bursariesPct,
      targetAmount: Math.round(allocation * 0.2),
      committedAmount: bursariesAmount,
      actualSharePct: bursarySharePct,
      variancePct: Number((bursarySharePct - STATUTORY_BENCHMARKS.bursariesPct).toFixed(1)),
      itemCount: bursaryApps.length,
    },
  ];

  const sectorDistribution: SectorDistributionItem[] = CORE_SECTORS.map((sec) => {
    const matches = scopedProjects.filter((p) => p.sector === sec);
    const budget = matches.reduce((s, p) => s + calculateProjectMetrics(p).budget, 0);
    const spent = matches.reduce((s, p) => s + calculateProjectMetrics(p).spent, 0);
    const sharePct = projectBudgetTotal > 0 ? Number(((budget / projectBudgetTotal) * 100).toFixed(1)) : 0;
    return {
      sector: sec,
      projectsCount: matches.length,
      budget,
      spent,
      sharePct,
    };
  });

  const missingSectors = sectorDistribution.filter((s) => s.projectsCount === 0).map((s) => s.sector);
  const utilizationOfAllocationPct =
    allocation > 0 ? Number(((totalCommitted / allocation) * 100).toFixed(1)) : 0;

  let complianceStatus: StatutoryComplianceReport['complianceStatus'] = 'Balanced';
  let complianceNote =
    'Project, empowerment (40% Grants / 60% Soft Loans), and bursary commitments sit close to the CDF Act 60 / 20 / 20 guideline.';

  if (totalCommitted === 0 || utilizationOfAllocationPct < 10) {
    complianceStatus = 'Low Commitment';
    complianceNote =
      'Less than 10% of the statutory CDF allocation is committed across infrastructure, empowerment, or bursaries yet.';
  } else if (empowermentSharePct < 5 && bursarySharePct < 5) {
    complianceStatus = 'Empowerment Gap';
    complianceNote =
      'Commitments are concentrated in capital projects; Grants, Soft Loans, and Bursaries are below the 20% + 20% CDF benchmarks.';
  } else if (projectSharePct > 78) {
    complianceStatus = 'Infrastructure-Heavy';
    complianceNote =
      'Capital project share exceeds 78% of committed funds compared to the 60% CDF Act benchmark.';
  }

  return {
    scopeLabel: scopeConstituency ? `${scopeConstituency} Constituency` : 'National CDF Registry',
    totalAllocation: allocation,
    totalCommitted,
    utilizationOfAllocationPct,
    disasterReserveTargetAmount: Math.round(allocation * 0.05),
    empowermentSubSplit: {
      grantsTargetPct: 40,
      loansTargetPct: 60,
      grantsTargetAmount: Math.round(empowermentTargetTotal * 0.4),
      loansTargetAmount: Math.round(empowermentTargetTotal * 0.6),
      grantsCommittedAmount: grantsAndAgriOnlyAmount,
      loansCommittedAmount: softLoansAmount,
    },
    pillars,
    sectorDistribution,
    missingSectors,
    complianceStatus,
    complianceNote,
  };
}

export type StatutoryAlertSeverity = 'critical' | 'warning' | 'info';

export interface StatutoryComplianceAlert {
  id: string;
  severity: StatutoryAlertSeverity;
  constituency: string;
  pillar:
    | 'Community Projects 60%'
    | 'Disaster Reserve 5%'
    | 'Empowerment 20%'
    | 'Grants vs Loans 40:60'
    | 'Bursaries 20%'
    | 'Sector Coverage';
  headline: string;
  detail: string;
  targetView: 'constituencies' | 'admin_inbox' | 'analytics';
}

export interface ConstituencyTransparencyRankingRow {
  constituency: string;
  province: string;
  mp: string;
  compositeRank: number;
  transparencyScore: number;
  statutoryBalanceScore: number;
  disbursementRatePct: number;
  geoVerifiedProofPct: number;
  sectorCoverageCount: number;
  projectCount: number;
  stalledCount: number;
  allocated: number;
  spent: number;
  complianceStatus: StatutoryComplianceReport['complianceStatus'];
}

export interface NationalSectorBenchmarkRow {
  sector: string;
  projectsCount: number;
  completeCount: number;
  stalledCount: number;
  budget: number;
  spent: number;
  budgetSharePct: number;
  disbursementRatePct: number;
  completionRatePct: number;
}

export function evaluateStatutoryComplianceAlerts(
  scopeConstituency: string | null,
  totalAllocation: number,
  projects: Project[],
  applications: Application[],
  vouchers: CashbookVoucherRecord[] = []
): StatutoryComplianceAlert[] {
  const report = computeStatutoryCompliance(
    scopeConstituency,
    totalAllocation,
    projects,
    applications
  );
  const scopeLabel = scopeConstituency || 'National CDF Portfolio';
  const targetKey = scopeConstituency ? normalizeConstituencyKey(scopeConstituency) : '';

  const scopedProjects = targetKey
    ? projects.filter((p) => normalizeConstituencyKey(p.constituency) === targetKey)
    : projects;
  const scopedVouchers = targetKey
    ? vouchers.filter((v) => normalizeConstituencyKey(v.constituency) === targetKey)
    : vouchers;

  const alerts: StatutoryComplianceAlert[] = [];
  const projPillar = report.pillars[0];
  const empPillar = report.pillars[1];
  const burPillar = report.pillars[2];

  if (report.utilizationOfAllocationPct < 15) {
    alerts.push({
      id: `ALERT-LOW-COMMIT-${targetKey || 'NAT'}`,
      severity: 'critical',
      constituency: scopeLabel,
      pillar: 'Community Projects 60%',
      headline: `Low Annual Allocation Commitment (${report.utilizationOfAllocationPct}%)`,
      detail: `Only ${report.utilizationOfAllocationPct}% of the K${report.totalAllocation.toLocaleString()} ceiling is committed across 60/20/20 pillars.`,
      targetView: 'admin_inbox',
    });
  }

  if (projPillar && projPillar.actualSharePct > 75 && report.totalCommitted > 0) {
    alerts.push({
      id: `ALERT-INFRA-OVER-${targetKey || 'NAT'}`,
      severity: 'critical',
      constituency: scopeLabel,
      pillar: 'Community Projects 60%',
      headline: `Infrastructure Share Above Statutory 60% Benchmark (${projPillar.actualSharePct}%)`,
      detail: `Community projects absorb ${projPillar.actualSharePct}% of commitments (+${projPillar.variancePct}% above 60%), crowding out Empowerment and Bursaries.`,
      targetView: 'analytics',
    });
  }

  const hasDisasterReserveActivity =
    scopedProjects.some((p) => /disaster|emergency|contingenc|flood|relief/i.test(`${p.name} ${p.sector}`)) ||
    scopedVouchers.some((v) => /disaster|emergency|contingenc/i.test(`${v.accountType} ${v.particulars}`));

  if (report.totalAllocation > 0 && !hasDisasterReserveActivity) {
    alerts.push({
      id: `ALERT-DISASTER-5PCT-${targetKey || 'NAT'}`,
      severity: 'warning',
      constituency: scopeLabel,
      pillar: 'Disaster Reserve 5%',
      headline: `5% Disaster Contingency Reserve Unverified (K${report.disasterReserveTargetAmount.toLocaleString()})`,
      detail: `CDF guidelines ring-fence 5% of the 60% infrastructure pool (K${report.disasterReserveTargetAmount.toLocaleString()}) for emergency disaster mitigation.`,
      targetView: 'admin_inbox',
    });
  }

  if (empPillar && report.totalCommitted > 0 && empPillar.actualSharePct < 10) {
    alerts.push({
      id: `ALERT-EMP-LAG-${targetKey || 'NAT'}`,
      severity: 'warning',
      constituency: scopeLabel,
      pillar: 'Empowerment 20%',
      headline: `Empowerment Commitments Below 20% Target (${empPillar.actualSharePct}%)`,
      detail: `Youth, Women & Community Empowerment sits at ${empPillar.actualSharePct}% vs the statutory 20% share.`,
      targetView: 'admin_inbox',
    });
  }

  const grantsAmt = report.empowermentSubSplit.grantsCommittedAmount;
  const loansAmt = report.empowermentSubSplit.loansCommittedAmount;
  const empCombined = grantsAmt + loansAmt;
  if (empCombined > 0) {
    const loansShare = Number(((loansAmt / empCombined) * 100).toFixed(1));
    if (loansShare < 35 || loansShare > 85) {
      alerts.push({
        id: `ALERT-EMP-SPLIT-${targetKey || 'NAT'}`,
        severity: 'warning',
        constituency: scopeLabel,
        pillar: 'Grants vs Loans 40:60',
        headline: `Empowerment 40% Grants / 60% Soft Loans Split Skewed (${(100 - loansShare).toFixed(0)}% / ${loansShare.toFixed(0)}%)`,
        detail: `Soft revolving loans account for ${loansShare}% of empowerment commitments instead of the 60% statutory ratio.`,
        targetView: 'analytics',
      });
    }
  }

  if (burPillar && report.totalCommitted > 0 && burPillar.actualSharePct < 10) {
    alerts.push({
      id: `ALERT-BUR-LAG-${targetKey || 'NAT'}`,
      severity: 'warning',
      constituency: scopeLabel,
      pillar: 'Bursaries 20%',
      headline: `Bursaries Share Under 20% Statutory Target (${burPillar.actualSharePct}%)`,
      detail: `Secondary Boarding & TEVETA Skills bursaries represent ${burPillar.actualSharePct}% of commitments vs 20% statutory guideline.`,
      targetView: 'admin_inbox',
    });
  }

  if (report.missingSectors.length > 0) {
    alerts.push({
      id: `ALERT-SECTORS-${targetKey || 'NAT'}`,
      severity: 'info',
      constituency: scopeLabel,
      pillar: 'Sector Coverage',
      headline: `${report.missingSectors.length} Core Sector${report.missingSectors.length === 1 ? '' : 's'} Unfunded`,
      detail: `No active projects logged for: ${report.missingSectors.join(', ')}.`,
      targetView: 'constituencies',
    });
  }

  return alerts;
}

export function computeConstituencyTransparencyRankings(
  constituencies: ConstituencyInfo[],
  projects: Project[],
  applications: Application[],
  reports: Report[] = []
): ConstituencyTransparencyRankingRow[] {
  const rows: ConstituencyTransparencyRankingRow[] = constituencies.map((c) => {
    const key = normalizeConstituencyKey(c.name);
    const cProjects = projects.filter((p) => normalizeConstituencyKey(p.constituency) === key);
    const cApps = applications.filter((a) => normalizeConstituencyKey(a.constituency) === key);
    const cReports = reports.filter((r) => normalizeConstituencyKey(r.constituency) === key);

    let totalBudget = 0;
    let totalSpent = 0;
    let stalledCount = 0;
    let transparencySum = 0;
    let totalPhotos = 0;
    let verifiedPhotos = 0;
    const sectorSet = new Set<string>();

    for (const p of cProjects) {
      const m = calculateProjectMetrics(p);
      totalBudget += m.budget;
      totalSpent += m.spent;
      if (p.status === 'stalled') stalledCount += 1;
      transparencySum += m.transparencyPct;
      if (p.sector) sectorSet.add(p.sector);
      const photos = p.milestonePhotos || [];
      totalPhotos += photos.length;
      verifiedPhotos += photos.filter((ph) => ph.gpsVerified || ph.gpsStatus === 'verified').length;
    }

    const allocated = c.allocated > 0 ? c.allocated : 30_400_000;
    const report = computeStatutoryCompliance(c.name, allocated, cProjects, cApps);

    const avgProjectTransparency =
      cProjects.length > 0 ? Math.round(transparencySum / cProjects.length) : Math.round(c.score || 0);
    const accPenalty = cReports.filter((r) => r.acc && r.status !== 'Closed').length * 4;
    const stalledPenalty = stalledCount * 5;
    const transparencyScore = Math.max(0, Math.min(100, avgProjectTransparency - accPenalty - stalledPenalty));

    const varianceSum = report.pillars.reduce((acc, p) => acc + Math.abs(p.variancePct), 0);
    const statutoryBalanceScore =
      report.totalCommitted === 0 ? 0 : Math.max(0, Math.min(100, Math.round(100 - varianceSum * 0.8)));

    const disbursementRatePct =
      totalBudget > 0 ? Number(((totalSpent / totalBudget) * 100).toFixed(1)) : 0;
    const geoVerifiedProofPct =
      totalPhotos > 0 ? Number(((verifiedPhotos / totalPhotos) * 100).toFixed(1)) : 0;

    return {
      constituency: c.name,
      province: c.province,
      mp: c.mp,
      compositeRank: 0,
      transparencyScore,
      statutoryBalanceScore,
      disbursementRatePct,
      geoVerifiedProofPct,
      sectorCoverageCount: sectorSet.size,
      projectCount: cProjects.length,
      stalledCount,
      allocated,
      spent: totalSpent,
      complianceStatus: report.complianceStatus,
    };
  });

  rows.sort((a, b) => {
    const scoreA = a.transparencyScore * 0.55 + a.statutoryBalanceScore * 0.3 + Math.min(100, a.disbursementRatePct) * 0.15;
    const scoreB = b.transparencyScore * 0.55 + b.statutoryBalanceScore * 0.3 + Math.min(100, b.disbursementRatePct) * 0.15;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.constituency.localeCompare(b.constituency);
  });

  return rows.map((row, index) => ({
    ...row,
    compositeRank: index + 1,
  }));
}

export function computeNationalSectorBenchmarks(projects: Project[]): NationalSectorBenchmarkRow[] {
  const totalBudget = projects.reduce((sum, p) => sum + calculateProjectMetrics(p).budget, 0);
  const sectorNames = Array.from(
    new Set([...CORE_SECTORS, ...projects.map((p) => p.sector).filter(Boolean)])
  );

  return sectorNames.map((sector) => {
    const matches = projects.filter((p) => p.sector === sector);
    const budget = matches.reduce((s, p) => s + calculateProjectMetrics(p).budget, 0);
    const spent = matches.reduce((s, p) => s + calculateProjectMetrics(p).spent, 0);
    const completeCount = matches.filter((p) => p.status === 'complete').length;
    const stalledCount = matches.filter((p) => p.status === 'stalled').length;
    return {
      sector,
      projectsCount: matches.length,
      completeCount,
      stalledCount,
      budget,
      spent,
      budgetSharePct: totalBudget > 0 ? Number(((budget / totalBudget) * 100).toFixed(1)) : 0,
      disbursementRatePct: budget > 0 ? Number(((spent / budget) * 100).toFixed(1)) : 0,
      completionRatePct: matches.length > 0 ? Number(((completeCount / matches.length) * 100).toFixed(1)) : 0,
    };
  });
}
