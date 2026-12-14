import { Application, Project } from '../types';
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
