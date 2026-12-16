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
import { toDeletedIdSet } from './deletedRecords';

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

export function normalizeNrcDigits(nrc?: string): string {
  return (nrc || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export function normalizePhoneDigits(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('260') && digits.length >= 12) return digits.slice(3);
  if (digits.startsWith('0') && digits.length >= 10) return digits.slice(1);
  return digits;
}

export function matchesSupportTrackerQuery(
  row: ComputedSupportTrackerMetrics,
  rawQuery: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const t = row.tracker;
  const hay = [
    t.sourceId,
    t.id,
    t.title,
    t.beneficiaryName,
    t.constituency,
    t.category,
    t.sourceStatus,
    t.nrc,
    t.phone,
    t.email,
    t.businessName,
    t.businessSector,
    t.loanCollateral,
    t.institution,
    t.levelOfStudy,
    t.guardianName,
    t.farmSize,
    t.farmingType,
    t.projectSector,
    t.beneficiaries,
    t.notes,
    ...(t.utilizationItems || []).flatMap((u) => [u.description, u.supplierName, u.receiptNo, u.category]),
    ...(t.loanRepayments || []).flatMap((r) => [r.receiptNo, r.channel, r.notes, r.recordedBy]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (hay.includes(q)) return true;

  const qNormNrc = normalizeNrcDigits(rawQuery);
  if (qNormNrc && normalizeNrcDigits(t.nrc).includes(qNormNrc)) return true;

  const qNormPhone = normalizePhoneDigits(rawQuery);
  const tNormPhone = normalizePhoneDigits(t.phone);
  if (qNormPhone.length >= 3 && tNormPhone && tNormPhone.includes(qNormPhone)) return true;

  return false;
}

export interface SupportTrackerFilterOptions {
  categoryFilter?: string;
  stateFilter?: string;
  query?: string;
  nrcQuery?: string;
  emailQuery?: string;
  phoneQuery?: string;
}

export function filterSupportTrackerRows(
  rows: ComputedSupportTrackerMetrics[],
  filters: SupportTrackerFilterOptions
): ComputedSupportTrackerMetrics[] {
  const {
    categoryFilter = 'ALL',
    stateFilter = 'ALL',
    query = '',
    nrcQuery = '',
    emailQuery = '',
    phoneQuery = '',
  } = filters;

  const nrcNeedle = normalizeNrcDigits(nrcQuery);
  const emailNeedle = emailQuery.trim().toLowerCase();
  const phoneNeedle = normalizePhoneDigits(phoneQuery);
  const phoneRawNeedle = phoneQuery.replace(/\s+/g, '').toLowerCase();

  return rows.filter((row) => {
    if (categoryFilter !== 'ALL' && row.tracker.category !== categoryFilter) return false;
    if (stateFilter === 'REPAYING' && !row.repaymentStarted) return false;
    if (stateFilter === 'GRACE' && row.loanRecoveryState !== 'Grace Period') return false;
    if (stateFilter === 'OVERDUE' && row.loanRecoveryState !== 'Overdue / Arrears') return false;
    if (stateFilter === 'SETTLED' && row.loanRecoveryState !== 'Fully Settled') return false;
    if (stateFilter === 'ACCOUNTED' && row.utilizationState !== 'Fully Accounted') return false;
    if (stateFilter === 'AWAITING' && row.utilizationState !== 'Awaiting Disbursement') return false;

    if (nrcNeedle) {
      const targetNrc = normalizeNrcDigits(row.tracker.nrc);
      if (!targetNrc.includes(nrcNeedle)) return false;
    }

    if (emailNeedle) {
      const targetEmail = (row.tracker.email || '').trim().toLowerCase();
      if (!targetEmail.includes(emailNeedle)) return false;
    }

    if (phoneRawNeedle) {
      const targetPhoneRaw = (row.tracker.phone || '').replace(/\s+/g, '').toLowerCase();
      const targetPhoneNorm = normalizePhoneDigits(row.tracker.phone);
      const rawMatch = targetPhoneRaw.includes(phoneRawNeedle);
      const normMatch = phoneNeedle.length >= 3 && targetPhoneNorm.includes(phoneNeedle);
      if (!rawMatch && !normMatch) return false;
    }

    if (query.trim() && !matchesSupportTrackerQuery(row, query)) return false;

    return true;
  });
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
    phone: '0977451209',
    email: 'bwalya.mwamba@kabulongafish.zm',
    constituency: 'Lusaka Central',
    sourceStatus: 'Approved',
    pipelineStage: 'Active Tracking',
    approvedAmount: 180000,
    disbursedAmount: 180000,
    disbursementDate: '2026-03-10',
    repaymentTermMonths: 24,
    gracePeriodMonths: 3,
    repaymentStartDate: '2026-06-10',
    businessName: 'Kabulonga Cold-Chain & Fish Value Cooperative',
    businessSector: 'Agri-Processing & Cold Storage',
    loanCollateral: 'Cooperative Assets & Solar Freezers Lien',
    applicationDate: '2026-02-18',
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
    phone: '0966318842',
    email: 'chisomo.phiri@materomilling.zm',
    constituency: 'Matero',
    sourceStatus: 'Approved',
    pipelineStage: 'Utilization Verification',
    approvedAmount: 120000,
    disbursedAmount: 120000,
    disbursementDate: '2026-07-01',
    repaymentTermMonths: 24,
    gracePeriodMonths: 3,
    repaymentStartDate: '2026-10-01',
    businessName: 'Matero Youth Hammer Mill & Maize Processing Enterprise',
    businessSector: 'Grain Milling & Agro-Value Addition',
    loanCollateral: 'WDC Cooperative Guarantee & Milling Equipment Charge',
    applicationDate: '2026-06-02',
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
    phone: '0955884120',
    email: 'mutinta.banda@chawamatailor.zm',
    constituency: 'Chawama',
    sourceStatus: 'Approved',
    pipelineStage: 'Active Tracking',
    approvedAmount: 40000,
    disbursedAmount: 40000,
    disbursementDate: '2026-05-04',
    repaymentTermMonths: 0,
    gracePeriodMonths: 0,
    businessName: 'Chawama Women Tailoring & School Uniform Cooperative',
    businessSector: 'Textiles & Garment Production',
    applicationDate: '2026-04-09',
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
    phone: '0978229044',
    email: 'kelvin.chanda@student.kvtc.zm',
    constituency: 'Nkana',
    sourceStatus: 'Approved',
    pipelineStage: 'Active Tracking',
    approvedAmount: 18500,
    disbursedAmount: 18500,
    disbursementDate: '2026-02-02',
    repaymentTermMonths: 0,
    gracePeriodMonths: 0,
    institution: 'Kitwe Vocational Training Centre (TEVETA)',
    levelOfStudy: 'TEVETA / Trades Skills Training',
    guardianName: 'Grace Chanda',
    applicationDate: '2026-01-14',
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
function pickHigherStage(primary: string, existingStage: string | undefined, ordered: readonly string[]): string {
  if (primary === 'Rejected / Deferred') return primary;
  const pIdx = ordered.indexOf(primary);
  const eIdx = existingStage ? ordered.indexOf(existingStage) : -1;
  return eIdx > pIdx && existingStage ? existingStage : primary;
}

const SUPPORT_STAGE_ORDER = [
  'Intake & WDC Screening',
  'CDFC & PLGO Approval',
  'Requisition & Voucher Prepared',
  'Funding Released',
  'Utilization Verification',
  'Active Tracking',
] as const;

const REQUEST_STAGE_ORDER = [
  'WDC Intake & Desk Appraisal',
  'CDFC & Field Approval',
  'PLGO Ratification & Procurement',
  'Funding & Treasury Release',
  'Site Mobilization & Tracking',
  'Live in Public Registry',
] as const;

export function buildMergedSupportTrackers(
  applications: Application[],
  requests: ProjectRequest[],
  savedTrackers: SupportFundTrackerRecord[],
  includeBaselineWhenEmpty: boolean = true,
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): SupportFundTrackerRecord[] {
  const deletedSet = toDeletedIdSet(deletedIds);
  const bySourceKey = new Map<string, SupportFundTrackerRecord>();

  const seedList =
    savedTrackers.length > 0 || !includeBaselineWhenEmpty
      ? savedTrackers
      : [...DEFAULT_SEEDED_SUPPORT_TRACKERS];

  for (const t of seedList) {
    if (deletedSet.has(t.id) || deletedSet.has(t.sourceId)) continue;
    bySourceKey.set(`${t.sourceKind}:${t.sourceId}`, t);
  }

  for (const app of applications) {
    if (deletedSet.has(`TRK-${app.id}`) || deletedSet.has(app.id)) continue;
    const key = `Application:${app.id}`;
    const existing = bySourceKey.get(key);
    const parsedAmt = Number(String(app.amount || '').replace(/[^0-9.]/g, '')) || 0;
    const rawStageLabel =
      app.pipelineStage ||
      (app.status === 'Rejected'
        ? 'Rejected / Deferred'
        : app.status === 'Approved'
          ? 'Funding Released'
          : app.status === 'Under Review'
            ? 'CDFC & PLGO Approval'
            : 'Intake & WDC Screening');
    const stageLabel = pickHigherStage(rawStageLabel, existing?.pipelineStage, SUPPORT_STAGE_ORDER);
    const isFundingReleased =
      (app.status === 'Approved' || stageLabel === 'Funding Released' || stageLabel === 'Utilization Verification' || stageLabel === 'Active Tracking') &&
      stageLabel !== 'Requisition & Voucher Prepared' &&
      stageLabel !== 'Rejected / Deferred';

    if (existing) {
      const hasActivity =
        (existing.utilizationItems?.length || 0) > 0 || (existing.loanRepayments?.length || 0) > 0;
      const nextDisbursed = isFundingReleased
        ? existing.disbursedAmount > 0
          ? existing.disbursedAmount
          : parsedAmt
        : hasActivity
          ? existing.disbursedAmount
          : 0;
      const nextDisbDate = isFundingReleased
        ? existing.disbursementDate || app.stageUpdatedAt || app.date
        : hasActivity
          ? existing.disbursementDate
          : undefined;
      const graceMonths = app.category === 'Empowerment Loan' ? (existing.gracePeriodMonths ?? 3) : 0;
      bySourceKey.set(key, {
        ...existing,
        sourceStatus: app.status,
        pipelineStage: stageLabel,
        stageUpdatedAt: app.stageUpdatedAt || existing.stageUpdatedAt,
        beneficiaryName: app.applicantName || existing.beneficiaryName,
        nrc: app.nrc || existing.nrc,
        phone: app.contact || existing.phone,
        email: app.email || existing.email,
        disbursedAmount: nextDisbursed,
        disbursementDate: nextDisbDate,
        repaymentStartDate:
          app.category === 'Empowerment Loan' && nextDisbDate
            ? existing.repaymentStartDate || addMonthsIso(nextDisbDate, graceMonths)
            : hasActivity
              ? existing.repaymentStartDate
              : undefined,
        businessName: app.businessName || existing.businessName,
        businessSector: app.businessSector || existing.businessSector,
        loanCollateral: app.loanCollateral || existing.loanCollateral,
        institution: app.institution || existing.institution,
        levelOfStudy: app.levelOfStudy || existing.levelOfStudy,
        guardianName: app.guardianName || existing.guardianName,
        farmSize: app.farmSize || existing.farmSize,
        farmingType: app.farmingType || existing.farmingType,
        lat: app.lat ?? existing.lat,
        lng: app.lng ?? existing.lng,
        applicationDate: app.date || existing.applicationDate,
        notes: existing.notes || app.purpose,
      });
    } else {
      const termMonths = app.category === 'Empowerment Loan' ? parseTermMonths(app.loanRepaymentMonths) : 0;
      const disbDate = isFundingReleased ? (app.stageUpdatedAt || app.date) : undefined;
      bySourceKey.set(key, {
        id: `TRK-${app.id}`,
        sourceKind: 'Application',
        sourceId: app.id,
        category: app.category,
        title: app.businessName || app.institution || `${app.category} — ${app.applicantName}`,
        beneficiaryName: app.applicantName,
        nrc: app.nrc,
        phone: app.contact,
        email: app.email,
        constituency: app.constituency,
        sourceStatus: app.status,
        pipelineStage: stageLabel,
        stageUpdatedAt: app.stageUpdatedAt || app.date,
        approvedAmount: parsedAmt,
        disbursedAmount: isFundingReleased ? parsedAmt : 0,
        disbursementDate: disbDate,
        repaymentTermMonths: termMonths,
        gracePeriodMonths: app.category === 'Empowerment Loan' ? 3 : 0,
        repaymentStartDate:
          app.category === 'Empowerment Loan' && disbDate
            ? addMonthsIso(disbDate, 3)
            : undefined,
        businessName: app.businessName,
        businessSector: app.businessSector,
        loanCollateral: app.loanCollateral,
        institution: app.institution,
        levelOfStudy: app.levelOfStudy,
        guardianName: app.guardianName,
        farmSize: app.farmSize,
        farmingType: app.farmingType,
        lat: app.lat,
        lng: app.lng,
        applicationDate: app.date,
        utilizationItems: [],
        loanRepayments: [],
        notes: app.purpose,
        updatedAt: app.stageUpdatedAt || app.date || new Date().toISOString().split('T')[0],
      });
    }
  }

  for (const req of requests) {
    if (deletedSet.has(`TRK-${req.id}`) || deletedSet.has(req.id)) continue;
    const key = `Request:${req.id}`;
    const existing = bySourceKey.get(key);
    const parsedCost = Number(String(req.cost || '').replace(/[^0-9.]/g, '')) || 0;
    const rawReqStage =
      req.pipelineStage ||
      (req.linkedProjectId
        ? 'Live in Public Registry'
        : req.status === 'Rejected'
          ? 'Rejected / Deferred'
          : req.status === 'Approved'
            ? 'PLGO Ratification & Procurement'
            : req.status === 'Under Review'
              ? 'CDFC & Field Approval'
              : 'WDC Intake & Desk Appraisal');
    const reqStage = pickHigherStage(rawReqStage, existing?.pipelineStage, REQUEST_STAGE_ORDER);
    const isFundingReleased =
      reqStage === 'Funding & Treasury Release' ||
      reqStage === 'Site Mobilization & Tracking' ||
      reqStage === 'Live in Public Registry';

    if (existing) {
      const hasActivity = (existing.utilizationItems?.length || 0) > 0;
      const nextDisbursed = isFundingReleased
        ? existing.disbursedAmount > 0
          ? existing.disbursedAmount
          : Math.round(parsedCost * 0.25) || parsedCost
        : hasActivity
          ? existing.disbursedAmount
          : 0;
      bySourceKey.set(key, {
        ...existing,
        sourceStatus: req.status,
        pipelineStage: reqStage,
        stageUpdatedAt: req.stageUpdatedAt || existing.stageUpdatedAt,
        linkedProjectId: req.linkedProjectId || existing.linkedProjectId,
        beneficiaryName: req.submitterName || existing.beneficiaryName,
        phone: req.submitterContact || existing.phone,
        email: req.submitterEmail || existing.email,
        disbursedAmount: nextDisbursed,
        disbursementDate: isFundingReleased
          ? existing.disbursementDate || req.stageUpdatedAt || req.date
          : hasActivity
            ? existing.disbursementDate
            : undefined,
        projectSector: req.sector || existing.projectSector,
        beneficiaries: req.beneficiaries || existing.beneficiaries,
        applicationDate: req.date || existing.applicationDate,
        notes: existing.notes || req.desc,
      });
    } else {
      bySourceKey.set(key, {
        id: `TRK-${req.id}`,
        sourceKind: 'Request',
        sourceId: req.id,
        category: 'Community Request',
        title: req.name,
        beneficiaryName: req.submitterName || 'Community Petitioner',
        phone: req.submitterContact,
        email: req.submitterEmail,
        constituency: req.constituency,
        sourceStatus: req.status,
        pipelineStage: reqStage,
        stageUpdatedAt: req.stageUpdatedAt || req.date,
        linkedProjectId: req.linkedProjectId,
        approvedAmount: parsedCost,
        disbursedAmount: isFundingReleased ? Math.round(parsedCost * 0.25) || parsedCost : 0,
        disbursementDate: isFundingReleased ? (req.stageUpdatedAt || req.date) : undefined,
        repaymentTermMonths: 0,
        gracePeriodMonths: 0,
        projectSector: req.sector,
        beneficiaries: req.beneficiaries,
        applicationDate: req.date,
        utilizationItems: [],
        loanRepayments: [],
        notes: req.desc,
        updatedAt: req.stageUpdatedAt || req.date || new Date().toISOString().split('T')[0],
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
