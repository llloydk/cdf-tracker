import {
  Application,
  CashbookVoucherRecord,
  ContractorTenderApplication,
  IcdfmisCdfAccountType,
} from '../types';
import { normalizeConstituencyKey } from './cdfCalculations';
import { inferDistrictForConstituency } from './icdfmisData';
import type { AdminWorkflowTabId } from './stageWorkflowRouting';

export type CdfInstitutionalRoleId =
  | 'applicant_citizen_contractor'
  | 'wdc'
  | 'technical_appraisal'
  | 'cdfc'
  | 'plgo'
  | 'local_authority';

export interface CdfInstitutionalRoleProfile {
  id: CdfInstitutionalRoleId;
  shortLabel: string;
  title: string;
  icdfmisMenu: string;
  mandate: string;
  primaryTab: AdminWorkflowTabId;
  ownedTabs: AdminWorkflowTabId[];
  slaNote?: string;
}

export const CDF_INSTITUTIONAL_ROLES: readonly CdfInstitutionalRoleProfile[] = [
  {
    id: 'applicant_citizen_contractor',
    shortLabel: 'Applicant / Contractor',
    title: 'Applicant / Citizen / Contractor',
    icdfmisMenu: 'Public Portal & Intake',
    mandate:
      'Submits bursary, grant, and soft loan applications, proposes ward projects, or bids on published ZPPA tenders.',
    primaryTab: 'requests',
    ownedTabs: ['requests', 'support'],
  },
  {
    id: 'wdc',
    shortLabel: 'WDC',
    title: 'Ward Development Committee (WDC)',
    icdfmisMenu: 'WDC Menu',
    mandate:
      'Grassroots entry point; verifies 6+ months constituency residency, vulnerability status, and prioritizes ward needs.',
    primaryTab: 'wdc_appraisals',
    ownedTabs: ['wdc_appraisals', 'requests', 'support'],
  },
  {
    id: 'technical_appraisal',
    shortLabel: 'Technical Appraisal',
    title: 'Technical Appraisal Team (Council Officers)',
    icdfmisMenu: 'LA Technical / Engineering',
    mandate:
      'Civil engineers, quantity surveyors, environmental & socio-economic planners who inspect sites, verify land & BOQs, and check document completeness.',
    primaryTab: 'wdc_appraisals',
    ownedTabs: ['wdc_appraisals', 'contracts_ipc'],
  },
  {
    id: 'cdfc',
    shortLabel: 'CDFC',
    title: 'Constituency Development Fund Committee (CDFC)',
    icdfmisMenu: 'CDFC Menu',
    mandate:
      'Chaired by community representative with MP & councillors; selects priority projects, empowerment beneficiaries, and bursary scholars within statutory ceilings.',
    primaryTab: 'bursary_schedules',
    ownedTabs: ['wdc_appraisals', 'bursary_schedules', 'tender_bids'],
  },
  {
    id: 'plgo',
    shortLabel: 'PLGO (14d SLA)',
    title: 'Provincial Local Government Officer (PLGO)',
    icdfmisMenu: 'PLGO Menu',
    mandate:
      'Final provincial approving authority (14-working-day statutory review SLA) eliminating Lusaka bottlenecks.',
    primaryTab: 'requisitions_suppliers',
    ownedTabs: ['requisitions_suppliers', 'tender_bids'],
    slaNote: '14 working days statutory approval ceiling',
  },
  {
    id: 'local_authority',
    shortLabel: 'Town Clerk / LA',
    title: 'Local Authority (Town Clerk / Council Secretary)',
    icdfmisMenu: 'LA Admin & Finance Menu',
    mandate:
      'Accounting officer managing the ring-fenced CDF bank account, ZPPA procurement, IPC milestone payments, and direct institutional disbursements.',
    primaryTab: 'cashbook_vouchers',
    ownedTabs: ['cashbook_vouchers', 'contracts_ipc', 'requisitions_suppliers', 'fund_loan_tracker'],
  },
] as const;

export const MLGRD_ANNUAL_CONSTITUENCY_CYCLE_ZMW = 36_100_000;
export const MLGRD_PLGO_WORKING_DAYS_SLA = 14;
export const MLGRD_GRANT_CEILING_GUIDELINE_ZMW = 40_000;
export const MLGRD_LOAN_INTEREST_RATE_PA = 5;
export const MLGRD_LOAN_GRACE_PERIOD_MONTHS = 3;
export const MLGRD_MIN_RESIDENCY_MONTHS = 6;
export const MLGRD_MIN_GROUP_MEMBERS = 10;

export interface MacroTreasurySplit {
  annualAllocation: number;
  quarterlyTrancheAmount: number;
  // Primary 60 / 20 / 20 statutory split
  communityProjectsTotal: number; // 60%
  coreProjectsAmount: number; // 55% (of total CDF)
  disasterContingencyAmount: number; // 5% (earmarked inside 60%)
  empowermentTotal: number; // 20%
  empowermentGrantsAmount: number; // 40% of 20% = 8% of total
  empowermentLoansAmount: number; // 60% of 20% = 12% of total
  bursariesTotal: number; // 20% (Secondary Boarding & TEVETA Skills)
  quarterlyByAccount: {
    accountType: IcdfmisCdfAccountType;
    label: string;
    statutoryShareText: string;
    annualAmount: number;
    trancheAmount: number;
  }[];
}

/**
 * Computes automated Stage 1 National Treasury (MoF) -> MLGRD -> Ring-Fenced Council Bank split:
 * - 60% Community Projects (with 5% of total CDF earmarked for Disaster/Emergency Contingency)
 * - 20% Youth, Women & Community Empowerment (sub-split: 40% Grants / 60% Soft Loans)
 * - 20% Secondary Boarding School & TEVETA Skills Development Bursaries
 */
export function computeMacroTreasurySplit(
  annualAllocation: number = MLGRD_ANNUAL_CONSTITUENCY_CYCLE_ZMW
): MacroTreasurySplit {
  const safeTotal = Math.max(0, Math.round(annualAllocation));
  const quarterlyTrancheAmount = Math.round(safeTotal / 4);

  const communityProjectsTotal = Math.round(safeTotal * 0.6);
  const disasterContingencyAmount = Math.round(safeTotal * 0.05);
  const coreProjectsAmount = communityProjectsTotal - disasterContingencyAmount;

  const empowermentTotal = Math.round(safeTotal * 0.2);
  const empowermentGrantsAmount = Math.round(empowermentTotal * 0.4);
  const empowermentLoansAmount = empowermentTotal - empowermentGrantsAmount;

  const bursariesTotal = safeTotal - communityProjectsTotal - empowermentTotal;

  const quarterlyByAccount: MacroTreasurySplit['quarterlyByAccount'] = [
    {
      accountType: 'Community Projects Account',
      label: 'Community Infrastructure Projects',
      statutoryShareText: '55% Base Works (part of 60% Infrastructure ceiling)',
      annualAmount: coreProjectsAmount,
      trancheAmount: Math.round(coreProjectsAmount / 4),
    },
    {
      accountType: 'Disaster Account',
      label: 'Disaster & Emergency Contingency',
      statutoryShareText: '5% Ring-Fenced Disaster Reserve (within 60%)',
      annualAmount: disasterContingencyAmount,
      trancheAmount: Math.round(disasterContingencyAmount / 4),
    },
    {
      accountType: 'Empowerment Grant Account',
      label: 'Empowerment Non-Repayable Grants',
      statutoryShareText: '40% of 20% Empowerment (8% of CDF)',
      annualAmount: empowermentGrantsAmount,
      trancheAmount: Math.round(empowermentGrantsAmount / 4),
    },
    {
      accountType: 'Empowerment Loan & Revolving Fund',
      label: 'Empowerment Soft Revolving Loans',
      statutoryShareText: '60% of 20% Empowerment (12% of CDF @ 5% p.a.)',
      annualAmount: empowermentLoansAmount,
      trancheAmount: Math.round(empowermentLoansAmount / 4),
    },
    {
      accountType: 'Bursary Account',
      label: 'Secondary Boarding & TEVETA Bursaries',
      statutoryShareText: '20% Direct-to-Institution Tuition & Boarding',
      annualAmount: bursariesTotal,
      trancheAmount: Math.round(bursariesTotal / 4),
    },
  ];

  return {
    annualAllocation: safeTotal,
    quarterlyTrancheAmount,
    communityProjectsTotal,
    coreProjectsAmount,
    disasterContingencyAmount,
    empowermentTotal,
    empowermentGrantsAmount,
    empowermentLoansAmount,
    bursariesTotal,
    quarterlyByAccount,
  };
}

/**
 * Generates automatic Cashbook Receipt entries for a MoF -> MLGRD quarterly tranche
 * deposited into a Constituency's ring-fenced CDF bank sub-accounts.
 */
export function buildQuarterlyTrancheReceipts(params: {
  constituency: string;
  province: string;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  fiscalYear?: number;
  annualAllocation?: number;
  recordedBy: string;
  dateIso?: string;
}): CashbookVoucherRecord[] {
  const year = params.fiscalYear || 2026;
  const today = params.dateIso || new Date().toISOString().split('T')[0];
  const district = inferDistrictForConstituency(params.constituency, params.province);
  const split = computeMacroTreasurySplit(params.annualAllocation);
  const cleanConst = params.constituency.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'NAT';

  return split.quarterlyByAccount.map((item, idx) => ({
    id: `CB-REC-${year}-${params.quarter}-${cleanConst}-${idx + 1}`,
    entryKind: 'Cashbook Receipt',
    voucherNo: `MLGRD-${year}-${params.quarter}-${String(idx + 1).padStart(2, '0')}`,
    accountType: item.accountType,
    constituency: params.constituency,
    district,
    payeeOrSource: `Ministry of Finance -> MLGRD (${params.quarter} ${year} Tranche)`,
    particulars: `Ring-fenced CDF tranche auto-split (${item.statutoryShareText})`,
    amount: item.trancheAmount,
    repaymentReturned: 0,
    status: 'Paid',
    date: today,
    recordedBy: params.recordedBy || 'Town Clerk / LA Treasury',
    paymentChannel: 'Bank EFT',
    treasuryRefNo: `MOF-MLGRD-${year}-${params.quarter}-${cleanConst}`,
    cashbookFolio: `CB-TRF-${year}-${params.quarter}`,
  }));
}

export interface PlgoSlaStatus {
  applicable: boolean;
  submittedDate: string;
  deadlineDateIso: string;
  elapsedWorkingDays: number;
  remainingWorkingDays: number;
  status: 'On Track' | 'Due Soon' | 'Overdue' | 'Not At PLGO';
  label: string;
}

function parseIsoUtc(dateStr: string): Date | null {
  if (!dateStr) return null;
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function formatUtcIso(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addWorkingDaysIso(startIso: string, workingDays: number): string {
  const start = parseIsoUtc(startIso);
  if (!start) return startIso;
  const cursor = new Date(start.getTime());
  let added = 0;
  while (added < workingDays) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      added += 1;
    }
  }
  return formatUtcIso(cursor);
}

export function countWorkingDaysBetween(startIso: string, endIso: string): number {
  const start = parseIsoUtc(startIso);
  const end = parseIsoUtc(endIso);
  if (!start || !end || end <= start) return 0;
  let count = 0;
  const cursor = new Date(start.getTime());
  while (cursor < end) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
  }
  return count;
}

export function isPlgoReviewStage(stage: string): boolean {
  const s = (stage || '').toLowerCase();
  return (
    s.includes('plgo') ||
    s === 'cdfc approved'
  );
}

/**
 * Computes the statutory 14-working-day PLGO SLA status for submissions awaiting Provincial approval.
 */
export function computePlgoSlaStatus(
  stage: string,
  submittedAtIso?: string,
  referenceTodayIso: string = new Date().toISOString().split('T')[0]
): PlgoSlaStatus {
  if (!isPlgoReviewStage(stage)) {
    return {
      applicable: false,
      submittedDate: submittedAtIso || '',
      deadlineDateIso: '',
      elapsedWorkingDays: 0,
      remainingWorkingDays: MLGRD_PLGO_WORKING_DAYS_SLA,
      status: 'Not At PLGO',
      label: 'Not at PLGO gate',
    };
  }

  const baseDate = submittedAtIso && parseIsoUtc(submittedAtIso) ? submittedAtIso.slice(0, 10) : referenceTodayIso;
  const elapsedWorkingDays = countWorkingDaysBetween(baseDate, referenceTodayIso);
  const remainingWorkingDays = MLGRD_PLGO_WORKING_DAYS_SLA - elapsedWorkingDays;
  const deadlineDateIso = addWorkingDaysIso(baseDate, MLGRD_PLGO_WORKING_DAYS_SLA);

  if (remainingWorkingDays < 0) {
    return {
      applicable: true,
      submittedDate: baseDate,
      deadlineDateIso,
      elapsedWorkingDays,
      remainingWorkingDays,
      status: 'Overdue',
      label: `PLGO SLA Overdue (${Math.abs(remainingWorkingDays)}w-days past 14d limit)`,
    };
  }

  if (remainingWorkingDays <= 3) {
    return {
      applicable: true,
      submittedDate: baseDate,
      deadlineDateIso,
      elapsedWorkingDays,
      remainingWorkingDays,
      status: 'Due Soon',
      label: `PLGO SLA: ${remainingWorkingDays} working day${remainingWorkingDays === 1 ? '' : 's'} left (due ${deadlineDateIso})`,
    };
  }

  return {
    applicable: true,
    submittedDate: baseDate,
    deadlineDateIso,
    elapsedWorkingDays,
    remainingWorkingDays,
    status: 'On Track',
    label: `PLGO 14d SLA: ${elapsedWorkingDays}/14 working days elapsed (due ${deadlineDateIso})`,
  };
}

export interface TenderComplianceEvaluation {
  docsVerifiedCount: number;
  docsTotalCount: number;
  checklist: { id: string; label: string; verified: boolean; detail: string }[];
  isLocalPreferenceEligible: boolean;
  localPreferenceBonusPts: number;
  baseCompliancePts: number;
  compositeScore: number;
  recommendationNote: string;
}

/**
 * Evaluates a contractor bid against the 5 statutory Zambian ZPPA requirements
 * (PACRA, ZRA Tax Clearance, NCC Grade, ZPPA Registration, Workers' Compensation)
 * and applies the Local Preference Rule for contractors registered inside the constituency.
 */
export function evaluateTenderBidCompliance(
  bid: Pick<
    ContractorTenderApplication,
    | 'constituency'
    | 'contractorHomeConstituency'
    | 'tpin'
    | 'nccGrade'
    | 'complianceConfirmed'
    | 'pacraRegNo'
    | 'zppaRegNo'
    | 'zraTaxClearanceRef'
    | 'workersCompCertNo'
    | 'bidAmount'
  >,
  tenderBudget?: number
): TenderComplianceEvaluation {
  const hasPacra = Boolean(bid.pacraRegNo?.trim()) || Boolean(bid.complianceConfirmed);
  const hasZra = Boolean(bid.zraTaxClearanceRef?.trim()) || (Boolean(bid.tpin?.trim()) && Boolean(bid.complianceConfirmed));
  const hasNcc = Boolean(bid.nccGrade);
  const hasZppa = Boolean(bid.zppaRegNo?.trim()) || Boolean(bid.complianceConfirmed);
  const hasWorkersComp = Boolean(bid.workersCompCertNo?.trim()) || Boolean(bid.complianceConfirmed);

  const checklist = [
    {
      id: 'pacra',
      label: 'PACRA Registration',
      verified: hasPacra,
      detail: bid.pacraRegNo?.trim() || (bid.complianceConfirmed ? 'Declared compliant' : 'Pending ref'),
    },
    {
      id: 'zra',
      label: 'ZRA Tax Clearance',
      verified: hasZra,
      detail: bid.zraTaxClearanceRef?.trim() || (bid.tpin ? `TPIN ${bid.tpin}` : 'Pending TPIN'),
    },
    {
      id: 'ncc',
      label: 'NCC Grading',
      verified: hasNcc,
      detail: bid.nccGrade || 'Missing grade',
    },
    {
      id: 'zppa',
      label: 'ZPPA Registration',
      verified: hasZppa,
      detail: bid.zppaRegNo?.trim() || (bid.complianceConfirmed ? 'Declared compliant' : 'Pending cert'),
    },
    {
      id: 'workers_comp',
      label: "Workers' Compensation",
      verified: hasWorkersComp,
      detail: bid.workersCompCertNo?.trim() || (bid.complianceConfirmed ? 'Declared compliant' : 'Pending cert'),
    },
  ];

  const docsVerifiedCount = checklist.filter((c) => c.verified).length;
  const homeConst = (bid.contractorHomeConstituency || '').trim();
  const isLocalPreferenceEligible =
    homeConst.length > 0 &&
    normalizeConstituencyKey(homeConst) === normalizeConstituencyKey(bid.constituency);
  const localPreferenceBonusPts = isLocalPreferenceEligible ? 15 : 0;

  // Base compliance + budget competitiveness score (max 85) + Local Preference bonus (15) = 100
  const docPts = Math.round((docsVerifiedCount / 5) * 55);
  let pricePts = 25;
  if (tenderBudget && tenderBudget > 0 && bid.bidAmount > 0) {
    const varianceRatio = Math.abs(bid.bidAmount - tenderBudget) / tenderBudget;
    pricePts = Math.max(5, Math.round(30 - varianceRatio * 60));
  }
  const baseCompliancePts = docPts + pricePts;
  const compositeScore = Math.min(100, baseCompliancePts + localPreferenceBonusPts);

  const recommendationNote = isLocalPreferenceEligible
    ? `Local Constituency Preference Applied (+15 pts): ${homeConst} contractor meets ${docsVerifiedCount}/5 statutory checks.`
    : `${docsVerifiedCount}/5 statutory compliance checks verified${homeConst ? ` (Registered in ${homeConst})` : ''}.`;

  return {
    docsVerifiedCount,
    docsTotalCount: 5,
    checklist,
    isLocalPreferenceEligible,
    localPreferenceBonusPts,
    baseCompliancePts,
    compositeScore,
    recommendationNote,
  };
}

export interface SoftLoanEstimate {
  principal: number;
  annualInterestPct: number;
  termMonths: number;
  gracePeriodMonths: number;
  totalInterest: number;
  totalPayable: number;
  monthlyInstallmentAfterGrace: number;
}

export function computeSubsidizedLoanEstimate(
  principal: number,
  termMonths: number = 24,
  annualInterestPct: number = MLGRD_LOAN_INTEREST_RATE_PA,
  gracePeriodMonths: number = MLGRD_LOAN_GRACE_PERIOD_MONTHS
): SoftLoanEstimate {
  const p = Math.max(0, Number(principal) || 0);
  const months = Math.max(1, Math.round(termMonths));
  const years = months / 12;
  const totalInterest = Math.round(p * (annualInterestPct / 100) * years);
  const totalPayable = p + totalInterest;
  const monthlyInstallmentAfterGrace = Math.round(totalPayable / months);

  return {
    principal: p,
    annualInterestPct,
    termMonths: months,
    gracePeriodMonths,
    totalInterest,
    totalPayable,
    monthlyInstallmentAfterGrace,
  };
}

export function evaluateApplicationMlgrdCompliance(
  app: Pick<
    Application,
    | 'category'
    | 'amount'
    | 'nrc'
    | 'institution'
    | 'residencyMonths'
    | 'groupMemberCount'
    | 'registrationCertNo'
    | 'acceptanceLetterRef'
    | 'loanCollateral'
  >
): { warnings: string[]; highlights: string[] } {
  const warnings: string[] = [];
  const highlights: string[] = [];
  const amt = Number(String(app.amount || '').replace(/[^0-9.]/g, '')) || 0;

  if (app.residencyMonths !== undefined && app.residencyMonths < MLGRD_MIN_RESIDENCY_MONTHS) {
    warnings.push(
      `Constituency residency (${app.residencyMonths} mos) is below the ${MLGRD_MIN_RESIDENCY_MONTHS}-month MLGRD requirement.`
    );
  }

  if (app.category === 'Bursary') {
    highlights.push('Zero Cash Policy: Tuition & boarding fees paid strictly by EFT to School / TEVETA / ZNS bank account.');
    if (!app.acceptanceLetterRef?.trim()) {
      warnings.push('Ensure official Boarding School, TEVETA, or ZNS acceptance letter reference is verified at WDC/CDFC vetting.');
    }
  } else if (app.category === 'Grant') {
    if (app.groupMemberCount !== undefined && app.groupMemberCount < MLGRD_MIN_GROUP_MEMBERS) {
      warnings.push(
        `Club/Cooperative reports ${app.groupMemberCount} members; MLGRD Empowerment Grant requires at least ${MLGRD_MIN_GROUP_MEMBERS} members.`
      );
    }
    if (amt > MLGRD_GRANT_CEILING_GUIDELINE_ZMW) {
      warnings.push(
        `Requested grant ZMW ${amt.toLocaleString()} exceeds the standard K${MLGRD_GRANT_CEILING_GUIDELINE_ZMW.toLocaleString()} grant cycle guideline.`
      );
    }
    highlights.push('Disbursed strictly to Group / Cooperative corporate bank or registered MoMo wallet.');
  } else if (app.category === 'Empowerment Loan') {
    const est = computeSubsidizedLoanEstimate(amt || 50000, 24);
    highlights.push(
      `Subsidized Revolving Loan: ${est.annualInterestPct}% p.a. with ${est.gracePeriodMonths}-month grace period (~K${est.monthlyInstallmentAfterGrace.toLocaleString()}/mo on 24 mos).`
    );
    if (!app.loanCollateral?.trim()) {
      warnings.push('Partnered Bank/MFI creditworthiness review requires collateral or cooperative guarantee details.');
    }
  }

  return { warnings, highlights };
}
