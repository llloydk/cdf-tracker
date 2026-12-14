import {
  Application,
  AppraisalRecord,
  CashbookVoucherRecord,
  ContractIpcRecord,
  IcdfmisAppraisalStage,
  IcdfmisCdfAccountType,
  Project,
  ProjectRequest,
  WdcCommittee,
} from '../types';
import { ConstituencyInfo } from '../constituencies';
import {
  GRZ_ICDFMIS_PROVINCES,
  ICDFMIS_APPRAISAL_STAGES,
  ICDFMIS_CDF_PURPOSES,
  ICDFMIS_CONTRACTOR_GRADES,
  inferDistrictForConstituency,
} from './icdfmisData';

export interface CdfAccountLedgerSummary {
  accountType: IcdfmisCdfAccountType;
  label: string;
  statutoryShareLabel: string;
  budgetCeiling: number;
  receiptsIn: number;
  vouchersDisbursed: number;
  revolvingReturned: number;
  availableBalance: number;
  utilizationPct: number;
}

export interface DisaggregatedSepRow {
  component:
    | 'Community Projects'
    | 'Secondary School Bursaries'
    | 'Skills Development Bursaries'
    | 'Empowerment Grants'
    | 'Empowerment Loans'
    | 'Agricultural Support';
  totalCount: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  requestedTotal: number;
  approvedAmount: number;
  revolvingRepaid: number;
}

export interface IpcFinancialSummary {
  totalContractSum: number;
  totalVariations: number;
  adjustedContractValue: number;
  totalCertifiedGross: number;
  totalRetentionHeld: number;
  totalNetPayable: number;
  paidCount: number;
  pendingCount: number;
}

export interface DistrictComplianceRow {
  provinceCode: string;
  provinceName: string;
  districtCode: string;
  districtName: string;
  constituencyCount: number;
  projectCount: number;
  applicationCount: number;
  allocatedTotal: number;
  disbursedTotal: number;
  wdcActiveCount: number;
}

function normKey(val: string | undefined | null): string {
  return (val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

/** Filters any constituency-scoped collection for a Constituency Admin or passes all through for National Admin. */
export function filterIcdfmisByScope<T extends { constituency?: string }>(
  items: T[],
  constScope: string | null | undefined
): T[] {
  if (!constScope) return items;
  const target = normKey(constScope);
  return items.filter((item) => normKey(item.constituency) === target);
}

/**
 * Generates deterministic initial iCDFMIS baseline records from live projects/constituencies
 * when Firestore collections are empty, so admins immediately inspect realistic GRZ data
 * without overwriting anything they save later.
 */
export function buildDefaultAppraisals(
  projects: Project[],
  applications: Application[],
  requests: ProjectRequest[]
): AppraisalRecord[] {
  const fromProjects = projects.slice(0, 14).map((p, idx): AppraisalRecord => {
    const stage: IcdfmisAppraisalStage =
      p.status === 'complete'
        ? 'Disbursed'
        : p.status === 'ongoing'
          ? 'CDFC Approved'
          : p.status === 'stalled'
            ? 'Field Appraisal'
            : idx % 2 === 0
              ? 'Desk Appraisal'
              : 'WDC Intake';
    return {
      id: `APR-${p.id}`,
      targetType: 'Project',
      targetId: p.id,
      targetTitle: p.name,
      component: 'Community Projects',
      constituency: p.constituency,
      wardName: `${p.constituency} Central Ward`,
      stage,
      appraisalType:
        stage === 'Desk Appraisal' || stage === 'WDC Intake'
          ? 'Desk Appraisal'
          : 'Engineers Field Appraisal',
      appraisedBy: idx % 2 === 0 ? 'LA Director of Engineering' : 'CDFC Technical Desk',
      roleLevel: stage === 'WDC Intake' ? 'WDC' : stage === 'Disbursed' ? 'PLGO' : 'CDFC',
      docsVerified: stage !== 'WDC Intake',
      siteVerified: (['Field Appraisal', 'CDFC Approved', 'PLGO Ratified', 'Disbursed'] as IcdfmisAppraisalStage[]).includes(stage),
      estimatedCost: p.budget,
      remarks:
        p.status === 'stalled'
          ? 'Field engineering inspection flagged stalled contractor progress; variation review active.'
          : 'BOQ, WDC minutes, and ward prioritization certificate verified.',
      date: p.lastUpdated || '2026-08-18',
    };
  });

  const fromApps = applications.slice(0, 10).map((a): AppraisalRecord => ({
    id: `APR-${a.id}`,
    targetType: 'Application',
    targetId: a.id,
    targetTitle: `${a.applicantName} (${a.category})`,
    component:
      a.category === 'Bursary'
        ? (a.levelOfStudy || '').toLowerCase().includes('skill')
          ? 'Skills Development Bursaries'
          : 'Secondary School Bursaries'
        : a.category === 'Empowerment Loan'
          ? 'Empowerment Loans'
          : a.category === 'Agricultural Support'
            ? 'Agricultural Support'
            : 'Empowerment Grants',
    constituency: a.constituency,
    wardName: `${a.constituency} Ward 1`,
    stage:
      a.status === 'Approved'
        ? 'CDFC Approved'
        : a.status === 'Rejected'
          ? 'Deferred / Rejected'
          : a.status === 'Under Review'
            ? 'Field Appraisal'
            : 'Desk Appraisal',
    appraisalType: 'Grant Field Appraisal',
    appraisedBy: 'WDC & Socio-Economic Planner',
    roleLevel: a.status === 'Approved' ? 'CDFC' : 'WDC',
    docsVerified: true,
    siteVerified: a.status === 'Approved' || a.status === 'Under Review',
    estimatedCost: Number(a.amount || 0),
    remarks: a.purpose.slice(0, 120),
    date: a.date,
  }));

  const fromReqs = requests.slice(0, 6).map((r): AppraisalRecord => ({
    id: `APR-${r.id}`,
    targetType: 'Request',
    targetId: r.id,
    targetTitle: r.name,
    component: 'Community Projects',
    constituency: r.constituency,
    wardName: `${r.constituency} Ward 2`,
    stage:
      r.status === 'Approved'
        ? 'PLGO Ratified'
        : r.status === 'Rejected'
          ? 'Deferred / Rejected'
          : 'WDC Intake',
    appraisalType: 'Desk Appraisal',
    appraisedBy: 'Ward Development Committee',
    roleLevel: 'WDC',
    docsVerified: r.status !== 'Pending',
    siteVerified: r.status === 'Approved',
    estimatedCost: Number(String(r.cost || '').replace(/[^0-9.]/g, '')) || 0,
    remarks: `Community request submitted by ${r.submitterName}`,
    date: r.date,
  }));

  return [...fromProjects, ...fromApps, ...fromReqs];
}

export function buildDefaultContractsFromProjects(projects: Project[]): ContractIpcRecord[] {
  return projects.slice(0, 18).map((p, idx) => {
    const h = hashSeed(p.id + p.name);
    const grade = ICDFMIS_CONTRACTOR_GRADES[h % ICDFMIS_CONTRACTOR_GRADES.length];
    const variation = p.status === 'stalled' ? Math.round(p.budget * 0.08) : 0;
    const retentionPct = 10;
    const ipcNumber = p.status === 'complete' ? 'IPC-03 (Final)' : p.spent > 0 ? 'IPC-02' : 'IPC-01';
    const ipcStatus: ContractIpcRecord['ipcStatus'] =
      p.status === 'complete'
        ? 'Paid'
        : p.status === 'ongoing'
          ? idx % 2 === 0
            ? 'LA Verified'
            : 'Engineer Certified'
          : p.status === 'stalled'
            ? 'Engineer Certified'
            : 'Draft';

    return {
      id: `CTR-${p.id}`,
      projectId: p.id,
      projectName: p.name,
      constituency: p.constituency,
      contractorName: p.contractor || 'Zambia Civil Works Contractors Ltd',
      contractorGrade: grade,
      contractType: p.sector === 'Education' || p.sector === 'Agriculture' ? 'Goods' : 'Works',
      contractSum: p.budget,
      variationAmount: variation,
      ipcNumber,
      ipcCertifiedGross: p.spent,
      retentionPct,
      ipcStatus,
      completionDate: p.status === 'complete' ? '2026-07-15' : '2026-12-20',
      updatedAt: p.lastUpdated || '2026-08-20',
    };
  });
}

export function buildDefaultWdcCommittees(constituencies: ConstituencyInfo[]): WdcCommittee[] {
  return constituencies.slice(0, 24).map((c, idx) => {
    const h = hashSeed(c.name);
    return {
      id: `WDC-${(idx + 1).toString().padStart(3, '0')}`,
      province: c.province,
      district: inferDistrictForConstituency(c.name, c.province),
      constituency: c.name,
      wardName: `${c.name} Central Ward`,
      zoneName: `Zone ${1 + (h % 4)}`,
      chairpersonName: ['Mutale Chanda', 'Bwalya Tembo', 'Luyando Mweemba', 'Chisomo Banda', 'Lubinda Sinyangwe'][h % 5],
      chairpersonPhone: `26097${String(1000000 + (h % 8999999)).slice(0, 7)}`,
      secretaryName: ['Grace Phiri', 'Kelvin Mwansa', 'Thandiwe Zulu', 'Pumulo Sikota', 'Daniel Kaunda'][(h + 2) % 5],
      memberCount: 10 + (h % 5),
      activeGroupMembers: 24 + (h % 40),
      status: h % 11 === 0 ? 'Pending Reconstitution' : 'Active',
      lastSittingDate: '2026-08-12',
    };
  });
}

/**
 * Computes the 6 official GRZ iCDFMIS Statutory CDF Account balances across
 * Constituencies, live Projects, Applications, and Cashbook Vouchers.
 */
export function deriveIcdfmisCashbookAccounts(
  constituencies: ConstituencyInfo[],
  projects: Project[],
  applications: Application[],
  vouchers: CashbookVoucherRecord[]
): CdfAccountLedgerSummary[] {
  const totalAllocation = constituencies.reduce((sum, c) => sum + (Number(c.allocated) || 0), 0);
  const projectSpentTotal = projects.reduce((sum, p) => sum + (Number(p.spent) || 0), 0);

  const approvedAppTotals: Record<IcdfmisCdfAccountType, number> = {
    'Community Projects Account': projectSpentTotal,
    'Bursary Account': 0,
    'Empowerment Grant Account': 0,
    'Empowerment Loan & Revolving Fund': 0,
    'Administration Account': 0,
    'Disaster Account': 0,
  };

  for (const app of applications) {
    const stage = app.pipelineStage;
    const isPreReleaseStage =
      stage === 'Intake & WDC Screening' ||
      stage === 'CDFC & PLGO Approval' ||
      stage === 'Requisition & Voucher Prepared' ||
      stage === 'Rejected / Deferred';
    if (app.status !== 'Approved' || isPreReleaseStage) continue;
    const amt = Number(app.amount || 0);
    if (!Number.isFinite(amt) || amt <= 0) continue;
    if (app.category === 'Bursary') approvedAppTotals['Bursary Account'] += amt;
    else if (app.category === 'Empowerment Loan') approvedAppTotals['Empowerment Loan & Revolving Fund'] += amt;
    else approvedAppTotals['Empowerment Grant Account'] += amt;
  }

  return ICDFMIS_CDF_PURPOSES.map((purpose) => {
    const budgetCeiling = Math.round(totalAllocation * purpose.shareFraction);
    const matchingVouchers = vouchers.filter((v) => v.accountType === purpose.accountType);

    const receiptsIn = matchingVouchers
      .filter((v) => v.entryKind === 'Cashbook Receipt')
      .reduce((s, v) => s + (Number(v.amount) || 0), 0);

    const cashbookEntryIds = new Set(
      matchingVouchers
        .filter((v) => v.entryKind === 'Cashbook Payment' && v.status === 'Paid')
        .map((v) => v.id)
    );

    const voucherPayments = matchingVouchers
      .filter((v) => {
        if (v.entryKind === 'Cashbook Receipt' || v.status !== 'Paid') return false;
        // When a Paid Payment Voucher has generated a paired Cashbook Payment debit entry, count the debit once
        if (
          v.entryKind === 'Payment Voucher' &&
          ((v.linkedCashbookEntryId && cashbookEntryIds.has(v.linkedCashbookEntryId)) ||
            cashbookEntryIds.has(`CB-PAY-${v.id}`))
        ) {
          return false;
        }
        return true;
      })
      .reduce((s, v) => s + (Number(v.amount) || 0), 0);

    const revolvingReturned = matchingVouchers.reduce((s, v) => s + (Number(v.repaymentReturned) || 0), 0);

    const derivedSpent = approvedAppTotals[purpose.accountType] || 0;
    const vouchersDisbursed = derivedSpent + voucherPayments;
    const effectiveFunds = budgetCeiling + receiptsIn + revolvingReturned;
    const availableBalance = Math.max(0, effectiveFunds - vouchersDisbursed);
    const utilizationPct =
      effectiveFunds > 0 ? Math.min(100, Math.round((vouchersDisbursed / effectiveFunds) * 1000) / 10) : 0;

    return {
      accountType: purpose.accountType,
      label: purpose.label,
      statutoryShareLabel: purpose.statutoryShareLabel,
      budgetCeiling,
      receiptsIn,
      vouchersDisbursed,
      revolvingReturned,
      availableBalance,
      utilizationPct,
    };
  });
}

/** Summarizes IPC valuations, 10% statutory retention held, and net payable across contracts. */
export function computeIpcFinancialSummary(contracts: ContractIpcRecord[]): IpcFinancialSummary {
  return contracts.reduce<IpcFinancialSummary>(
    (acc, c) => {
      const sum = Number(c.contractSum) || 0;
      const variation = Number(c.variationAmount) || 0;
      const gross = Number(c.ipcCertifiedGross) || 0;
      const retentionPct = Number(c.retentionPct ?? 10);
      const retentionHeld = Math.round(gross * (retentionPct / 100));
      const netPayable = Math.max(0, gross - retentionHeld);

      acc.totalContractSum += sum;
      acc.totalVariations += variation;
      acc.adjustedContractValue += sum + variation;
      acc.totalCertifiedGross += gross;
      acc.totalRetentionHeld += retentionHeld;
      acc.totalNetPayable += netPayable;
      if (c.ipcStatus === 'Paid') acc.paidCount += 1;
      else acc.pendingCount += 1;
      return acc;
    },
    {
      totalContractSum: 0,
      totalVariations: 0,
      adjustedContractValue: 0,
      totalCertifiedGross: 0,
      totalRetentionHeld: 0,
      totalNetPayable: 0,
      paidCount: 0,
      pendingCount: 0,
    }
  );
}

/**
 * Reproduces GRZ iCDFMIS Disaggregated Application & Component Summary
 * separating Secondary School Bursaries, Skills Development Bursaries,
 * Empowerment Grants, Empowerment Loans, Agricultural Support, and Community Projects.
 */
export function deriveDisaggregatedSepSummary(
  applications: Application[],
  projects: Project[],
  vouchers: CashbookVoucherRecord[]
): DisaggregatedSepRow[] {
  const map = new Map<DisaggregatedSepRow['component'], DisaggregatedSepRow>();

  const components: DisaggregatedSepRow['component'][] = [
    'Community Projects',
    'Secondary School Bursaries',
    'Skills Development Bursaries',
    'Empowerment Grants',
    'Empowerment Loans',
    'Agricultural Support',
  ];

  for (const comp of components) {
    map.set(comp, {
      component: comp,
      totalCount: 0,
      pendingCount: 0,
      approvedCount: 0,
      rejectedCount: 0,
      requestedTotal: 0,
      approvedAmount: 0,
      revolvingRepaid: 0,
    });
  }

  for (const p of projects) {
    const row = map.get('Community Projects')!;
    row.totalCount += 1;
    row.requestedTotal += Number(p.budget) || 0;
    row.approvedAmount += Number(p.spent) || 0;
    if (p.status === 'complete' || p.status === 'ongoing') row.approvedCount += 1;
    else if (p.status === 'stalled') row.rejectedCount += 1;
    else row.pendingCount += 1;
  }

  for (const a of applications) {
    let comp: DisaggregatedSepRow['component'] = 'Empowerment Grants';
    if (a.category === 'Bursary') {
      comp = (a.levelOfStudy || '').toLowerCase().includes('skill')
        ? 'Skills Development Bursaries'
        : 'Secondary School Bursaries';
    } else if (a.category === 'Empowerment Loan') {
      comp = 'Empowerment Loans';
    } else if (a.category === 'Agricultural Support') {
      comp = 'Agricultural Support';
    }
    const row = map.get(comp)!;
    const amt = Number(a.amount || 0);
    row.totalCount += 1;
    row.requestedTotal += Number.isFinite(amt) ? amt : 0;
    if (a.status === 'Approved') {
      row.approvedCount += 1;
      row.approvedAmount += Number.isFinite(amt) ? amt : 0;
    } else if (a.status === 'Rejected') {
      row.rejectedCount += 1;
    } else {
      row.pendingCount += 1;
    }
  }

  const loanRepaid = vouchers
    .filter((v) => v.accountType === 'Empowerment Loan & Revolving Fund')
    .reduce((s, v) => s + (Number(v.repaymentReturned) || 0), 0);
  map.get('Empowerment Loans')!.revolvingRepaid = loanRepaid;

  return components.map((c) => map.get(c)!);
}

/** Builds official 10-Province / 116-District Data Entry & Constituency Coverage Table. */
export function buildDistrictComplianceTable(
  constituencies: ConstituencyInfo[],
  projects: Project[],
  applications: Application[],
  committees: WdcCommittee[],
  provinceFilter?: string
): DistrictComplianceRow[] {
  const rows: DistrictComplianceRow[] = [];

  for (const prov of GRZ_ICDFMIS_PROVINCES) {
    if (provinceFilter && prov.name.toLowerCase() !== provinceFilter.trim().toLowerCase()) continue;

    const provConsts = constituencies.filter(
      (c) => c.province.toLowerCase() === prov.name.toLowerCase()
    );

    for (const dist of prov.districts) {
      const distConsts = provConsts.filter(
        (c) => inferDistrictForConstituency(c.name, prov.name) === dist.name
      );
      const constNames = new Set(distConsts.map((c) => normKey(c.name)));
      const distProjects = projects.filter((p) => constNames.has(normKey(p.constituency)));
      const distApps = applications.filter((a) => constNames.has(normKey(a.constituency)));
      const distWdc = committees.filter(
        (w) => w.district.toUpperCase() === dist.name && w.status === 'Active'
      );

      rows.push({
        provinceCode: prov.code,
        provinceName: prov.name,
        districtCode: dist.code,
        districtName: dist.name,
        constituencyCount: distConsts.length,
        projectCount: distProjects.length,
        applicationCount: distApps.length,
        allocatedTotal: distConsts.reduce((s, c) => s + (Number(c.allocated) || 0), 0),
        disbursedTotal: distProjects.reduce((s, p) => s + (Number(p.spent) || 0), 0),
        wdcActiveCount: distWdc.length,
      });
    }
  }

  return rows;
}

/** Builds RFC-4180 escaped CSV for Constituency Cashbook or District Data Entry reports. */
export function exportIcdfmisCsv(headers: string[], rows: (string | number)[][]): string {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
}

export { ICDFMIS_APPRAISAL_STAGES, ICDFMIS_CONTRACTOR_GRADES };
