import {
  Application,
  IcdfmisBursaryScheduleRecord,
  IcdfmisProcessWorkflowRecord,
  IcdfmisRequisitionRecord,
  IcdfmisSupplierAccount,
  LoanRepaymentInstallment,
  Project,
  ProjectRequest,
  SupportFundTrackerRecord,
} from '../types';
import { inferDistrictForConstituency } from './icdfmisData';

export type UtilizationState =
  | 'Awaiting Disbursement'
  | 'In Progress'
  | 'Fully Accounted'
  | 'Over-Spent Flag';

export type LoanRecoveryState =
  | 'Not Applicable'
  | 'Awaiting Disbursement'
  | 'Grace Period'
  | 'Repaying On Schedule'
  | 'Overdue / Arrears'
  | 'Fully Settled';

export interface ComputedSupportTrackerMetrics {
  tracker: SupportFundTrackerRecord;
  totalUtilized: number;
  unspentBalance: number;
  utilizationPct: number;
  utilizationState: UtilizationState;
  isLoan: boolean;
  monthlyInstallment: number;
  totalRepaid: number;
  outstandingLoanBalance: number;
  loanRecoveryPct: number;
  loanRecoveryState: LoanRecoveryState;
  firstRepaymentDate: string | null;
  lastRepaymentDate: string | null;
  repaymentStarted: boolean;
}

export interface SupportTrackerOverviewKpis {
  totalTrackedItems: number;
  totalApprovedFunds: number;
  totalDisbursedFunds: number;
  totalFundsUtilized: number;
  overallUtilizationPct: number;
  loanCount: number;
  loanPrincipalDisbursed: number;
  loanFundsReturned: number;
  loanRecoveryPct: number;
  activeRepayingLoansCount: number;
  fullySettledLoansCount: number;
}

export function maskNrcPublic(nrc?: string): string {
  const clean = (nrc || '').trim();
  if (!clean) return 'Restricted';
  if (clean.length <= 4) return '****';
  return `****${clean.slice(-4)}`;
}

export function parseTermMonths(termLabel?: string): number {
  const m = String(termLabel || '').match(/(\d+)/);
  if (!m) return 24;
  const val = Number(m[1]);
  return Number.isFinite(val) && val > 0 ? val : 24;
}

function addMonthsIso(dateIso: string, months: number): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateIso;
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().split('T')[0];
}

export function computeSupportTrackerMetrics(
  tracker: SupportFundTrackerRecord,
  referenceDateIso: string = new Date().toISOString().split('T')[0]
): ComputedSupportTrackerMetrics {
  const disbursed = Math.max(0, Number(tracker.disbursedAmount) || 0);
  const totalUtilized = (tracker.utilizationItems || []).reduce(
    (sum, item) => sum + Math.max(0, Number(item.amount) || 0),
    0
  );
  const unspentBalance = Math.max(0, disbursed - totalUtilized);
  const utilizationPct =
    disbursed > 0 ? Math.min(999, Math.round((totalUtilized / disbursed) * 1000) / 10) : 0;

  let utilizationState: UtilizationState = 'Awaiting Disbursement';
  if (disbursed <= 0) {
    utilizationState = 'Awaiting Disbursement';
  } else if (totalUtilized > disbursed) {
    utilizationState = 'Over-Spent Flag';
  } else if (totalUtilized >= disbursed * 0.95) {
    utilizationState = 'Fully Accounted';
  } else {
    utilizationState = 'In Progress';
  }

  const isLoan = tracker.category === 'Empowerment Loan';
  const termMonths = Math.max(1, Number(tracker.repaymentTermMonths) || 24);
  const graceMonths = Math.max(0, Number(tracker.gracePeriodMonths) ?? 3);
  const monthlyInstallment = isLoan && disbursed > 0 ? Math.round(disbursed / termMonths) : 0;

  const sortedRepayments: LoanRepaymentInstallment[] = [...(tracker.loanRepayments || [])].sort(
    (a, b) => (a.date || '').localeCompare(b.date || '')
  );

  const totalRepaid = sortedRepayments.reduce(
    (sum, r) => sum + Math.max(0, Number(r.amount) || 0),
    0
  );
  const outstandingLoanBalance = isLoan ? Math.max(0, disbursed - totalRepaid) : 0;
  const loanRecoveryPct =
    isLoan && disbursed > 0 ? Math.min(100, Math.round((totalRepaid / disbursed) * 1000) / 10) : 0;

  const firstRepaymentDate = sortedRepayments[0]?.date || null;
  const lastRepaymentDate =
    sortedRepayments.length > 0 ? sortedRepayments[sortedRepayments.length - 1].date : null;
  const repaymentStarted = sortedRepayments.length > 0 || totalRepaid > 0;

  let loanRecoveryState: LoanRecoveryState = 'Not Applicable';
  if (isLoan) {
    if (disbursed <= 0) {
      loanRecoveryState = 'Awaiting Disbursement';
    } else if (totalRepaid >= disbursed) {
      loanRecoveryState = 'Fully Settled';
    } else if (repaymentStarted) {
      loanRecoveryState = 'Repaying On Schedule';
    } else {
      const startIso =
        tracker.repaymentStartDate ||
        (tracker.disbursementDate ? addMonthsIso(tracker.disbursementDate, graceMonths) : referenceDateIso);
      loanRecoveryState = referenceDateIso > startIso ? 'Overdue / Arrears' : 'Grace Period';
    }
  }

  return {
    tracker,
    totalUtilized,
    unspentBalance,
    utilizationPct,
    utilizationState,
    isLoan,
    monthlyInstallment,
    totalRepaid,
    outstandingLoanBalance,
    loanRecoveryPct,
    loanRecoveryState,
    firstRepaymentDate,
    lastRepaymentDate,
    repaymentStarted,
  };
}

export function summarizeSupportTrackers(
  rows: ComputedSupportTrackerMetrics[]
): SupportTrackerOverviewKpis {
  const totalApprovedFunds = rows.reduce((s, r) => s + (Number(r.tracker.approvedAmount) || 0), 0);
  const totalDisbursedFunds = rows.reduce((s, r) => s + (Number(r.tracker.disbursedAmount) || 0), 0);
  const totalFundsUtilized = rows.reduce((s, r) => s + r.totalUtilized, 0);
  const overallUtilizationPct =
    totalDisbursedFunds > 0
      ? Math.min(100, Math.round((totalFundsUtilized / totalDisbursedFunds) * 1000) / 10)
      : 0;

  const loans = rows.filter((r) => r.isLoan);
  const loanPrincipalDisbursed = loans.reduce((s, r) => s + (Number(r.tracker.disbursedAmount) || 0), 0);
  const loanFundsReturned = loans.reduce((s, r) => s + r.totalRepaid, 0);
  const loanRecoveryPct =
    loanPrincipalDisbursed > 0
      ? Math.min(100, Math.round((loanFundsReturned / loanPrincipalDisbursed) * 1000) / 10)
      : 0;
  const activeRepayingLoansCount = loans.filter((r) => r.repaymentStarted && r.loanRecoveryState !== 'Fully Settled').length;
  const fullySettledLoansCount = loans.filter((r) => r.loanRecoveryState === 'Fully Settled').length;

  return {
    totalTrackedItems: rows.length,
    totalApprovedFunds,
    totalDisbursedFunds,
    totalFundsUtilized,
    overallUtilizationPct,
    loanCount: loans.length,
    loanPrincipalDisbursed,
    loanFundsReturned,
    loanRecoveryPct,
    activeRepayingLoansCount,
    fullySettledLoansCount,
  };
}

/**
 * Deterministic baseline showcase trackers so citizens & admins see real-looking
 * Empowerment Loan repayments & fund utilization workflows even before custom submissions arrive,
 * while always merging every live Application and ProjectRequest on top.
 */
export const DEFAULT_SEEDED_SUPPORT_TRACKERS: SupportFundTrackerRecord[] = [
  {
    id: 'TRK-LOAN-001',
    sourceKind: 'Application',
    sourceId: 'LOAN-LUS-2026-01',
    category: 'Empowerment Loan',
    title: 'Kabulonga Cold-Chain & Fish Value Cooperative',
    beneficiaryName: 'Bwalya Mwamba (Chair)',
    nrc: '234561/10/1',
    constituency: 'Lusaka Central',
    sourceStatus: 'Approved',
    approvedAmount: 180000,
    disbursedAmount: 180000,
    disbursementDate: '2026-03-10',
    repaymentTermMonths: 24,
    gracePeriodMonths: 3,
    repaymentStartDate: '2026-06-10',
    utilizationItems: [
      {
        id: 'UTL-1',
        date: '2026-03-18',
        category: 'Equipment & Tools',
        description: '2x Solar-powered chest freezers & cold storage shelving',
        supplierName: 'ZamCold Refrigeration Ltd',
        receiptNo: 'INV-ZCR-4410',
        amount: 112000,
        verified: true,
      },
      {
        id: 'UTL-2',
        date: '2026-03-25',
        category: 'Stock & Inventory',
        description: 'Initial Lake Kariba bream wholesale stock & insulated crates',
        supplierName: 'Siavonga Fisheries Coop',
        receiptNo: 'INV-SFC-892',
        amount: 58000,
        verified: true,
      },
    ],
    loanRepayments: [
      {
        id: 'REP-1',
        date: '2026-06-15',
        amount: 7500,
        channel: 'Council Bank Deposit',
        receiptNo: 'GRZ-RV-2026-101',
        notes: 'Month 1 revolving installment returned on schedule',
        recordedBy: 'LA Finance Officer',
      },
      {
        id: 'REP-2',
        date: '2026-07-15',
        amount: 7500,
        channel: 'MTN MoMo',
        receiptNo: 'GRZ-RV-2026-148',
        notes: 'Month 2 installment via MTN merchant code',
        recordedBy: 'LA Finance Officer',
      },
      {
        id: 'REP-3',
        date: '2026-08-14',
        amount: 10000,
        channel: 'Council Bank Deposit',
        receiptNo: 'GRZ-RV-2026-204',
        notes: 'Month 3 installment + K2,500 early principal top-up',
        recordedBy: 'LA Finance Officer',
      },
    ],
    notes: 'Revolving fund repayments actively arriving in Lusaka Central CDF Loan Account.',
    updatedAt: '2026-08-14',
  },
  {
    id: 'TRK-LOAN-002',
    sourceKind: 'Application',
    sourceId: 'LOAN-MAT-2026-02',
    category: 'Empowerment Loan',
    title: 'Matero Youth Hammer Mill & Maize Processing Enterprise',
    beneficiaryName: 'Chisomo Phiri',
    nrc: '449812/10/1',
    constituency: 'Matero',
    sourceStatus: 'Approved',
    approvedAmount: 120000,
    disbursedAmount: 120000,
    disbursementDate: '2026-07-01',
    repaymentTermMonths: 24,
    gracePeriodMonths: 3,
    repaymentStartDate: '2026-10-01',
    utilizationItems: [
      {
        id: 'UTL-3',
        date: '2026-07-12',
        category: 'Equipment & Tools',
        description: 'Diesel hammer mill unit and bagging scale installation',
        supplierName: 'Lusaka Agro-Machines Ltd',
        receiptNo: 'INV-LAM-2219',
        amount: 95000,
        verified: true,
      },
    ],
    loanRepayments: [],
    notes: 'Currently inside 3-month statutory grace period; equipment operational.',
    updatedAt: '2026-07-12',
  },
  {
    id: 'TRK-GRANT-001',
    sourceKind: 'Application',
    sourceId: 'GRT-CHW-2026-01',
    category: 'Grant',
    title: 'Chawama Women Tailoring & School Uniform Cooperative',
    beneficiaryName: 'Mutinta Banda',
    nrc: '781204/10/1',
    constituency: 'Chawama',
    sourceStatus: 'Approved',
    approvedAmount: 40000,
    disbursedAmount: 40000,
    disbursementDate: '2026-05-04',
    repaymentTermMonths: 0,
    gracePeriodMonths: 0,
    utilizationItems: [
      {
        id: 'UTL-4',
        date: '2026-05-11',
        category: 'Equipment & Tools',
        description: '6x Industrial sewing machines and overlocker',
        supplierName: 'Kamwala Textile Machinery',
        receiptNo: 'INV-KTM-918',
        amount: 28500,
        verified: true,
      },
      {
        id: 'UTL-5',
        date: '2026-05-19',
        category: 'Stock & Inventory',
        description: 'Cotton poplin & twill uniform fabric rolls',
        supplierName: 'Zambia Fabric Wholesalers',
        receiptNo: 'INV-ZFW-302',
        amount: 11500,
        verified: true,
      },
    ],
    loanRepayments: [],
    notes: '100% of grant accounted for with receipts verified by WDC.',
    updatedAt: '2026-05-19',
  },
  {
    id: 'TRK-BURS-001',
    sourceKind: 'Application',
    sourceId: 'BUR-NKN-2026-01',
    category: 'Bursary',
    title: 'Nkana TEVETA Automotive Mechanics Skills Bursary Cohort',
    beneficiaryName: 'Kelvin Chanda',
    nrc: '519033/61/1',
    constituency: 'Nkana',
    sourceStatus: 'Approved',
    approvedAmount: 18500,
    disbursedAmount: 18500,
    disbursementDate: '2026-02-02',
    repaymentTermMonths: 0,
    gracePeriodMonths: 0,
    utilizationItems: [
      {
        id: 'UTL-6',
        date: '2026-02-05',
        category: 'Tuition & Boarding',
        description: 'Term 1 & 2 tuition fees + workshop protective gear paid to institute',
        supplierName: 'Kitwe Vocational Training Centre',
        receiptNo: 'KVTC-FEE-771',
        amount: 18500,
        verified: true,
      },
    ],
    loanRepayments: [],
    notes: 'Paid directly to institution bursar account.',
    updatedAt: '2026-02-05',
  },
];

/**
 * Merges live citizen Applications & ProjectRequests with persisted Firestore
 * `icdfmis_support_trackers` + deterministic baseline showcase trackers so every
 * support application, loan, and requested project is effortlessly trackable.
 */
export function buildMergedSupportTrackers(
  applications: Application[],
  requests: ProjectRequest[],
  savedTrackers: SupportFundTrackerRecord[],
  includeBaselineWhenEmpty: boolean = true
): SupportFundTrackerRecord[] {
  const bySourceKey = new Map<string, SupportFundTrackerRecord>();

  const seedList =
    savedTrackers.length > 0 || !includeBaselineWhenEmpty
      ? savedTrackers
      : [...DEFAULT_SEEDED_SUPPORT_TRACKERS];

  for (const t of seedList) {
    bySourceKey.set(`${t.sourceKind}:${t.sourceId}`, t);
  }

  for (const app of applications) {
    const key = `Application:${app.id}`;
    const existing = bySourceKey.get(key);
    const parsedAmt = Number(String(app.amount || '').replace(/[^0-9.]/g, '')) || 0;
    const isApproved = app.status === 'Approved';

    if (existing) {
      bySourceKey.set(key, {
        ...existing,
        sourceStatus: app.status,
        nrc: app.nrc || existing.nrc,
      });
    } else {
      const termMonths = app.category === 'Empowerment Loan' ? parseTermMonths(app.loanRepaymentMonths) : 0;
      bySourceKey.set(key, {
        id: `TRK-${app.id}`,
        sourceKind: 'Application',
        sourceId: app.id,
        category: app.category,
        title: app.businessName || app.institution || `${app.category} — ${app.applicantName}`,
        beneficiaryName: app.applicantName,
        nrc: app.nrc,
        constituency: app.constituency,
        sourceStatus: app.status,
        approvedAmount: parsedAmt,
        disbursedAmount: isApproved ? parsedAmt : 0,
        disbursementDate: isApproved ? app.date : undefined,
        repaymentTermMonths: termMonths,
        gracePeriodMonths: app.category === 'Empowerment Loan' ? 3 : 0,
        repaymentStartDate:
          app.category === 'Empowerment Loan' && isApproved && app.date
            ? addMonthsIso(app.date, 3)
            : undefined,
        utilizationItems: [],
        loanRepayments: [],
        notes: app.purpose,
        updatedAt: app.date || new Date().toISOString().split('T')[0],
      });
    }
  }

  for (const req of requests) {
    const key = `Request:${req.id}`;
    const existing = bySourceKey.get(key);
    const parsedCost = Number(String(req.cost || '').replace(/[^0-9.]/g, '')) || 0;
    const isApproved = req.status === 'Approved';

    if (existing) {
      bySourceKey.set(key, {
        ...existing,
        sourceStatus: req.status,
      });
    } else {
      bySourceKey.set(key, {
        id: `TRK-${req.id}`,
        sourceKind: 'Request',
        sourceId: req.id,
        category: 'Community Request',
        title: req.name,
        beneficiaryName: req.submitterName || 'Community Petitioner',
        constituency: req.constituency,
        sourceStatus: req.status,
        approvedAmount: parsedCost,
        disbursedAmount: isApproved ? parsedCost : 0,
        disbursementDate: isApproved ? req.date : undefined,
        repaymentTermMonths: 0,
        gracePeriodMonths: 0,
        utilizationItems: [],
        loanRepayments: [],
        notes: req.desc,
        updatedAt: req.date || new Date().toISOString().split('T')[0],
      });
    }
  }

  return Array.from(bySourceKey.values()).sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Baseline deterministic builders for extended GRZ iCDFMIS Admin Modules
// ─────────────────────────────────────────────────────────────────────────────

export function buildDefaultSuppliers(projects: Project[]): IcdfmisSupplierAccount[] {
  const seen = new Set<string>();
  const list: IcdfmisSupplierAccount[] = [];

  for (const p of projects.slice(0, 20)) {
    const name = (p.contractor || '').trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    list.push({
      id: `SUP-${(list.length + 1).toString().padStart(3, '0')}`,
      name,
      tpin: `100${String(4200000 + list.length * 1379).slice(0, 7)}`,
      category: p.sector === 'Agriculture' ? 'Agri-Inputs' : p.sector === 'Education' ? 'Training & School' : 'Civil Contractor',
      bankOrMobile: list.length % 2 === 0 ? 'Zanaco Public Sector' : 'Indo Zambia Bank',
      accountNumber: `00419${String(110000 + list.length * 412).slice(0, 6)}`,
      constituency: p.constituency,
      status: 'Active',
      createdAt: p.lastUpdated || '2026-08-01',
    });
  }

  if (list.length === 0) {
    list.push({
      id: 'SUP-001',
      name: 'Zambia Civil Works Contractors Ltd',
      tpin: '1004201379',
      category: 'Civil Contractor',
      bankOrMobile: 'Zanaco Public Sector',
      accountNumber: '00419110412',
      constituency: 'Lusaka Central',
      status: 'Active',
      createdAt: '2026-08-01',
    });
  }
  return list;
}

export function buildDefaultRequisitions(
  projects: Project[],
  applications: Application[]
): IcdfmisRequisitionRecord[] {
  const fromProjects: IcdfmisRequisitionRecord[] = projects.slice(0, 8).map((p, i) => ({
    id: `REQ-PRJ-${p.id}`,
    reqNo: `PRQ-2026-${String(i + 1).padStart(4, '0')}`,
    stream: 'REQUISITIONS-PROJECTS',
    accountType: 'Community Projects Account',
    title: `${p.name} — Civil Works Tranche`,
    supplierName: p.contractor || 'Zambia Civil Works Contractors Ltd',
    constituency: p.constituency,
    amount: Math.round(p.spent > 0 ? p.spent : p.budget * 0.25),
    purpose: `Project requisition against BOQ for ${p.sector} works in ${p.constituency}`,
    status: p.status === 'complete' ? 'Paid' : p.status === 'ongoing' ? 'LA Payment' : 'CDFC Approved',
    date: p.lastUpdated || '2026-08-12',
    createdBy: 'LA Procurement Officer',
  }));

  const fromApps: IcdfmisRequisitionRecord[] = applications.slice(0, 6).map((a, i) => ({
    id: `REQ-SEP-${a.id}`,
    reqNo: `SEP-2026-${String(i + 1).padStart(4, '0')}`,
    stream: 'REQUISITIONS-SEP',
    accountType:
      a.category === 'Bursary'
        ? 'Bursary Account'
        : a.category === 'Empowerment Loan'
          ? 'Empowerment Loan & Revolving Fund'
          : 'Empowerment Grant Account',
    title: `${a.category} Requisition — ${a.applicantName}`,
    supplierName: a.businessName || a.institution || a.applicantName,
    constituency: a.constituency,
    amount: Number(a.amount || 0) || 15000,
    purpose: a.purpose.slice(0, 100),
    status: a.status === 'Approved' ? 'Paid' : a.status === 'Under Review' ? 'WDC Verified' : 'Draft',
    date: a.date || '2026-08-14',
    createdBy: 'Socio-Economic Planner',
  }));

  return [...fromProjects, ...fromApps];
}

export function buildDefaultBursarySchedules(
  applications: Application[]
): IcdfmisBursaryScheduleRecord[] {
  const fromApps: IcdfmisBursaryScheduleRecord[] = applications
    .filter((a) => a.category === 'Bursary')
    .slice(0, 12)
    .map((a) => {
      const level = (a.levelOfStudy || '').toLowerCase();
      const stream: IcdfmisBursaryScheduleRecord['stream'] = level.includes('primary')
        ? 'Primary Bursary'
        : level.includes('skill') || level.includes('trade')
          ? 'Skills Development Bursary'
          : 'Secondary Boarding Bursary';
      const totalAmt = Number(a.amount || 0) || 4500;
      return {
        id: `BUR-${a.id}`,
        stream,
        learnerName: a.applicantName,
        nrcOrStudentId: a.nrc,
        institution: a.institution || 'Government Boarding / TEVETA Institute',
        constituency: a.constituency,
        wardName: `${a.constituency} Ward 1`,
        academicTerm: '2026 Term 2',
        tuitionFee: Math.round(totalAmt * 0.7),
        boardingOrToolsFee: Math.round(totalAmt * 0.3),
        status: a.status === 'Approved' ? 'School Paid' : a.status === 'Under Review' ? 'CDFC Approved' : 'WDC Shortlisted',
        date: a.date || '2026-05-10',
      };
    });

  if (fromApps.length > 0) return fromApps;

  return [
    {
      id: 'BUR-PRIM-001',
      stream: 'Primary Bursary',
      learnerName: 'Mutale Kangwa',
      nrcOrStudentId: 'PRIM-LUS-8821',
      institution: 'Chilenje Primary Boarding Annex',
      constituency: 'Kabwata',
      wardName: 'Kamulanga Ward',
      academicTerm: '2026 Term 2',
      tuitionFee: 1800,
      boardingOrToolsFee: 900,
      status: 'School Paid',
      date: '2026-05-08',
    },
    {
      id: 'BUR-SEC-001',
      stream: 'Secondary Boarding Bursary',
      learnerName: 'Luyando Hachintu',
      nrcOrStudentId: '312098/74/1',
      institution: 'Choma Girls Secondary Boarding School',
      constituency: 'Choma',
      wardName: 'Simacheche Ward',
      academicTerm: '2026 Term 2',
      tuitionFee: 3200,
      boardingOrToolsFee: 1600,
      status: 'CDFC Approved',
      date: '2026-05-12',
    },
    {
      id: 'BUR-SKL-001',
      stream: 'Skills Development Bursary',
      learnerName: 'Kelvin Chanda',
      nrcOrStudentId: '519033/61/1',
      institution: 'Kitwe Vocational Training Centre (TEVETA)',
      constituency: 'Nkana',
      wardName: 'Wusakile Ward',
      academicTerm: '2026 Intake 1',
      tuitionFee: 12500,
      boardingOrToolsFee: 6000,
      status: 'School Paid',
      date: '2026-02-05',
    },
  ];
}

export function buildDefaultProcessWorkflows(
  projects: Project[],
  applications: Application[]
): IcdfmisProcessWorkflowRecord[] {
  const fromProjects: IcdfmisProcessWorkflowRecord[] = projects.slice(0, 10).map((p) => {
    const tier: IcdfmisProcessWorkflowRecord['currentTier'] =
      p.status === 'complete'
        ? 'Finance Menu'
        : p.status === 'ongoing'
          ? 'PLGO Menu'
          : p.status === 'stalled'
            ? 'LA Admin Menu'
            : 'CDFC Menu';
    return {
      id: `WFL-${p.id}`,
      referenceId: p.id,
      title: p.name,
      stream: 'Projects',
      constituency: p.constituency,
      district: inferDistrictForConstituency(p.constituency, p.province),
      wardName: `${p.constituency} Central Ward`,
      currentTier: tier,
      progressPct: p.pct,
      dataEntryOfficer: 'WDC & LA Planning Desk',
      remarks: p.status === 'stalled' ? 'Awaiting LA engineering variation review' : 'Active statutory workflow progression',
      lastActionDate: p.lastUpdated || '2026-08-18',
    };
  });

  const fromApps: IcdfmisProcessWorkflowRecord[] = applications.slice(0, 6).map((a) => ({
    id: `WFL-${a.id}`,
    referenceId: a.id,
    title: `${a.applicantName} — ${a.category}`,
    stream:
      a.category === 'Empowerment Loan'
        ? 'Empowerment Loans'
        : a.category === 'Bursary'
          ? (a.levelOfStudy || '').toLowerCase().includes('primary')
            ? 'Primary Bursary'
            : (a.levelOfStudy || '').toLowerCase().includes('skill')
              ? 'Skills Bursary'
              : 'Secondary Bursary'
          : 'Grants',
    constituency: a.constituency,
    district: inferDistrictForConstituency(a.constituency, 'Lusaka'),
    wardName: `${a.constituency} Ward 1`,
    currentTier: a.status === 'Approved' ? 'Finance Menu' : a.status === 'Under Review' ? 'CDFC Menu' : 'WDC Menu',
    progressPct: a.status === 'Approved' ? 100 : a.status === 'Under Review' ? 50 : 20,
    dataEntryOfficer: 'SEP Data Entry Clerk',
    remarks: a.purpose.slice(0, 90),
    lastActionDate: a.date || '2026-08-15',
  }));

  return [...fromProjects, ...fromApps];
}
