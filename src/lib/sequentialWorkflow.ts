import {
  Application,
  CashbookVoucherRecord,
  DepartmentalReviewEntry,
  ProjectRequest,
} from '../types';
import {
  PROJECT_PIPELINE_STAGES,
  resolveApplicationStage,
  resolveRequestStage,
  SUPPORT_PIPELINE_STAGES,
} from './systematicPipeline';
import { resolveTenderStage, TENDER_PIPELINE_STAGES } from './tenderPipeline';
import { getStageRouteDescriptor, WorkflowKind } from './stageWorkflowRouting';

export interface SequentialTransitionCheck {
  allowed: boolean;
  currentIndex: number;
  targetIndex: number;
  reason?: string;
}

export interface ReviewCheckRequirement {
  id: string;
  label: string;
}

export interface DepartmentReviewSpec {
  kind: WorkflowKind;
  currentStage: string;
  nextStage: string | null;
  departmentLabel: string;
  nextDepartmentLabel: string | null;
  refLabel: string;
  refPlaceholder: string;
  requiredChecks: ReviewCheckRequirement[];
  minRemarksLength: number;
  requiresTreasuryGateBeforeRelease: boolean;
}

export interface DepartmentReviewInput {
  reviewedBy: string;
  meetingOrRefNo: string;
  checksCompleted: string[];
  remarks: string;
  outcome: 'Approved & Advanced' | 'Deferred / Rejected';
}

export type TreasuryGateNumber = 1 | 2 | 3;

export interface TreasuryGateDescriptor {
  gateNumber: TreasuryGateNumber;
  title: string;
  subtitle: string;
  fromStatus: CashbookVoucherRecord['status'];
  toStatus: CashbookVoucherRecord['status'];
  requiredChecks: ReviewCheckRequirement[];
}

export interface TreasuryGateInput {
  officerName: string;
  refNo: string;
  notes: string;
  checksCompleted: string[];
  availableBalance: number;
  // Gate 3 Cashbook Entry & Dual Sign-off fields
  paymentChannel?: CashbookVoucherRecord['paymentChannel'];
  treasuryRefNo?: string;
  cashbookFolio?: string;
  confirmedAmount?: number;
  laApproverName?: string;
  laApprovalRef?: string;
  dualSignOffConfirmed?: boolean;
}

export interface StageMovementRow {
  id: string;
  kind: 'request' | 'application';
  title: string;
  applicantOrProposer: string;
  constituency: string;
  categoryOrSector: string;
  amountZmw: number;
  intakeStatus: string;
  currentStage: string;
  stageNumber: number;
  totalStages: number;
  currentDepartment: string;
  nextStage: string | null;
  nextDepartment: string | null;
  lastReviewer: string;
  lastReviewRef: string;
  lastReviewNote: string;
  treasuryStatus: string;
  treasuryRefOrFolio: string;
  updatedAt: string;
  isFundingLanded: boolean;
  isFinalStage: boolean;
  isRejected: boolean;
}

export function getWorkflowStages(kind: WorkflowKind): readonly string[] {
  if (kind === 'request') return PROJECT_PIPELINE_STAGES;
  if (kind === 'tender') return TENDER_PIPELINE_STAGES;
  return SUPPORT_PIPELINE_STAGES;
}

export function getRejectedStageLabel(kind: WorkflowKind): string {
  return kind === 'tender' ? 'Rejected / Disqualified' : 'Rejected / Deferred';
}

/**
 * Strictly enforces sequential single-step stage transitions.
 * Prevents skipping stages (e.g. Stage 2 -> Stage 4) or arbitrary stage jumping.
 */
export function canTransitionSequentially(
  kind: WorkflowKind,
  currentStage: string,
  targetStage: string
): SequentialTransitionCheck {
  const stages = getWorkflowStages(kind);
  const rejectedLabel = getRejectedStageLabel(kind);

  const curIsRejected = currentStage === rejectedLabel;
  const targetIsRejected = targetStage === rejectedLabel;

  const currentIndex = curIsRejected ? -1 : stages.indexOf(currentStage);
  const targetIndex = targetIsRejected ? -1 : stages.indexOf(targetStage);

  if (currentStage === targetStage) {
    return {
      allowed: false,
      currentIndex,
      targetIndex,
      reason: `Record is already at stage "${currentStage}".`,
    };
  }

  // Unknown stage names are rejected
  if (!curIsRejected && currentIndex === -1) {
    return {
      allowed: false,
      currentIndex,
      targetIndex,
      reason: `Unknown current stage "${currentStage}".`,
    };
  }
  if (!targetIsRejected && targetIndex === -1) {
    return {
      allowed: false,
      currentIndex,
      targetIndex,
      reason: `Unknown target stage "${targetStage}".`,
    };
  }

  // Defer/reject is allowed from any non-final active stage (and not after already published live)
  if (targetIsRejected) {
    if (curIsRejected) {
      return {
        allowed: false,
        currentIndex,
        targetIndex,
        reason: 'Submission is already deferred/rejected.',
      };
    }
    return { allowed: true, currentIndex, targetIndex };
  }

  // Re-opening from Rejected / Deferred must restart strictly at Stage 1 (index 0)
  if (curIsRejected) {
    if (targetIndex === 0) {
      return { allowed: true, currentIndex, targetIndex };
    }
    return {
      allowed: false,
      currentIndex,
      targetIndex,
      reason: `Re-opened submissions must restart at Stage 1 ("${stages[0]}").`,
    };
  }

  // Normal sequential progression: must move strictly one stage forward (currentIndex + 1)
  if (targetIndex === currentIndex + 1) {
    return { allowed: true, currentIndex, targetIndex };
  }

  if (targetIndex < currentIndex) {
    return {
      allowed: false,
      currentIndex,
      targetIndex,
      reason: `Cannot move backwards from Stage ${currentIndex + 1} ("${currentStage}") to Stage ${targetIndex + 1} ("${targetStage}").`,
    };
  }

  return {
    allowed: false,
    currentIndex,
    targetIndex,
    reason: `Sequential review required: finish "${stages[currentIndex + 1]}" before advancing to "${targetStage}".`,
  };
}

export function getDepartmentReviewSpec(
  kind: WorkflowKind,
  currentStage: string,
  appCategory?: Application['category']
): DepartmentReviewSpec {
  const route = getStageRouteDescriptor(kind, currentStage, appCategory);
  const nextStage = route.nextStage;
  const nextDepartmentLabel = route.nextTab?.label || null;
  const minRemarksLength = 12;

  if (kind === 'request') {
    if (route.stage === 'WDC Intake & Desk Appraisal') {
      return {
        kind,
        currentStage: route.stage,
        nextStage,
        departmentLabel: route.currentTab.label,
        nextDepartmentLabel,
        refLabel: 'Intake Screening & Ward Reference *',
        refPlaceholder: 'e.g. WDC/INT/2026/014',
        minRemarksLength,
        requiresTreasuryGateBeforeRelease: false,
        requiredChecks: [
          { id: 'scope', label: 'Verified WDC zone/ward prioritization, beneficiary reach & community need' },
          { id: 'estimate', label: 'Checked preliminary cost estimate & 60% Community Projects sector fit' },
          { id: 'duplicate', label: 'Confirmed no duplicate active CDF project request in this ward' },
        ],
      };
    }
    if (route.stage === 'CDFC & Field Approval') {
      return {
        kind,
        currentStage: route.stage,
        nextStage,
        departmentLabel: route.currentTab.label,
        nextDepartmentLabel,
        refLabel: 'WDC / CDFC Appraisal Minute Ref *',
        refPlaceholder: 'e.g. CDFC/APP/2026/042',
        minRemarksLength,
        requiresTreasuryGateBeforeRelease: false,
        requiredChecks: [
          { id: 'field_visit', label: 'Completed LA Technical Engineering & QS field appraisal, land title & GPS check' },
          { id: 'boq', label: 'Reviewed drafted Bill of Quantities (BOQ), designs & environmental clearance' },
          { id: 'cdfc_min', label: 'CDFC selection resolution within 60% Infrastructure ceiling verified' },
        ],
      };
    }
    if (route.stage === 'PLGO Ratification & Procurement') {
      return {
        kind,
        currentStage: route.stage,
        nextStage,
        departmentLabel: route.currentTab.label,
        nextDepartmentLabel,
        refLabel: 'PLGO 14-Day SLA & ZPPA Requisition Ref *',
        refPlaceholder: 'e.g. PLGO/RAT/2026/108',
        minRemarksLength,
        requiresTreasuryGateBeforeRelease: true,
        requiredChecks: [
          { id: 'plgo_memo', label: 'PLGO provincial approval within 14-working-day SLA & ZPPA procurement verified' },
          { id: 'supplier_tpin', label: 'Verified supplier/contractor PACRA, ZRA TPIN, NCC, ZPPA & Workers Comp compliance' },
          { id: 'vote_queue', label: 'Prepared project requisition & queued Payment Voucher for Treasury 3-Gate audit' },
        ],
      };
    }
    if (route.stage === 'Funding & Treasury Release') {
      return {
        kind,
        currentStage: route.stage,
        nextStage,
        departmentLabel: route.currentTab.label,
        nextDepartmentLabel,
        refLabel: 'Treasury Remittance / Mobilization Handover Ref *',
        refPlaceholder: 'e.g. TR-MOB/2026/051',
        minRemarksLength,
        requiresTreasuryGateBeforeRelease: false,
        requiredChecks: [
          { id: 'cashbook_posted', label: 'Confirmed Cashbook debit entry & EFT/Cheque settlement posted' },
          { id: 'handover', label: 'Site handover schedule issued to LA Director of Engineering' },
          { id: 'mobilize', label: 'Contractor/team authorized for milestone execution & IPC tracking (no lump-sum payout)' },
        ],
      };
    }
    return {
      kind,
      currentStage: route.stage,
      nextStage,
      departmentLabel: route.currentTab.label,
      nextDepartmentLabel,
      refLabel: 'Engineering IPC / Site Verification Ref *',
      refPlaceholder: 'e.g. IPC-01/ENG/2026',
      minRemarksLength,
      requiresTreasuryGateBeforeRelease: false,
      requiredChecks: [
        { id: 'site_progress', label: 'Verified physical site works & milestone progress inspection' },
        { id: 'retention', label: 'Confirmed statutory retention deduction & Interim Payment Certificate (IPC) sheet' },
        { id: 'public_ready', label: 'Approved record for automatic publication in Projects & Constituency tabs' },
      ],
    };
  }

  if (kind === 'application') {
    if (route.stage === 'Intake & WDC Screening') {
      return {
        kind,
        currentStage: route.stage,
        nextStage,
        departmentLabel: route.currentTab.label,
        nextDepartmentLabel,
        refLabel: 'WDC Vetting & 6-Month Residency Ref *',
        refPlaceholder: 'e.g. WDC/SCR/2026/033',
        minRemarksLength,
        requiresTreasuryGateBeforeRelease: false,
        requiredChecks: [
          { id: 'nrc', label: 'Verified Green/Guardian NRC & 6+ months constituency residency in the ward' },
          { id: 'purpose', label: 'Checked vulnerability status, club/school docs & statutory category eligibility' },
          { id: 'nodup', label: 'Confirmed no conflicting duplicate NRC application in current cycle' },
        ],
      };
    }
    if (route.stage === 'CDFC & PLGO Approval') {
      const isBursary = appCategory === 'Bursary';
      const isLoan = appCategory === 'Empowerment Loan';
      return {
        kind,
        currentStage: route.stage,
        nextStage,
        departmentLabel: route.currentTab.label,
        nextDepartmentLabel,
        refLabel: isBursary
          ? 'CDFC Bursary & PLGO 14d SLA Minute Ref *'
          : 'CDFC Selection & PLGO 14d SLA Ref *',
        refPlaceholder: isBursary ? 'e.g. BUR/PLGO/2026/019' : 'e.g. CDFC/PLGO/2026/077',
        minRemarksLength,
        requiresTreasuryGateBeforeRelease: false,
        requiredChecks: isBursary
          ? [
              { id: 'admission', label: 'Verified official Public Boarding / TEVETA / ZNS acceptance letter & NRC' },
              { id: 'fees', label: 'Confirmed Zero-Cash Policy: tuition/boarding invoice matched to school bank account' },
              { id: 'bursary_min', label: 'CDFC Bursary selection & PLGO final sign-off (14-working-day SLA) recorded' },
            ]
          : isLoan
            ? [
                { id: 'field_vet', label: 'Completed Council & Partnered Bank/MFI technical & creditworthiness appraisal' },
                { id: 'quotes', label: 'Verified business plan, cash flow, collateral & 5% p.a. / 3-month grace terms' },
                { id: 'cdfc_min', label: 'CDFC selection (within 60% Loan ceiling) & PLGO 14d SLA approval recorded' },
              ]
            : [
                { id: 'field_vet', label: 'Verified registered club/co-op (min 10 members, PACRA/Societies cert & field check)' },
                { id: 'quotes', label: 'Checked supplier quotes, group bank/MoMo wallet & ~K40,000 grant ceiling rule' },
                { id: 'cdfc_min', label: 'CDFC selection (within 40% Grant ceiling) & PLGO 14d SLA approval recorded' },
              ],
      };
    }
    if (route.stage === 'Requisition & Voucher Prepared') {
      const isBursary = appCategory === 'Bursary';
      return {
        kind,
        currentStage: route.stage,
        nextStage,
        departmentLabel: route.currentTab.label,
        nextDepartmentLabel,
        refLabel: 'SEP Requisition / Town Clerk Warrant Ref *',
        refPlaceholder: 'e.g. REQ-SEP/2026/210',
        minRemarksLength,
        requiresTreasuryGateBeforeRelease: true,
        requiredChecks: [
          {
            id: 'payee_acc',
            label: isBursary
              ? 'Confirmed Direct EFT solely to School / TEVETA / ZNS bank account (Zero cash to learner/parent)'
              : 'Verified Group / Cooperative corporate bank or MoMo settlement account (no personal payout)',
          },
          { id: 'ceiling', label: 'Confirmed ring-fenced statutory sub-account balance & ceiling availability' },
          { id: 'pv_queued', label: 'Prepared Payment Voucher & routed to Town Clerk / Treasury 3-Gate Cashbook desk' },
        ],
      };
    }
    if (route.stage === 'Funding Released') {
      return {
        kind,
        currentStage: route.stage,
        nextStage,
        departmentLabel: route.currentTab.label,
        nextDepartmentLabel,
        refLabel: 'Utilization Monitoring Commencement Ref *',
        refPlaceholder: 'e.g. MON/UTL/2026/012',
        minRemarksLength,
        requiresTreasuryGateBeforeRelease: false,
        requiredChecks: [
          { id: 'cashbook_conf', label: 'Confirmed Treasury Cashbook debit & institutional/group settlement receipt' },
          { id: 'briefed', label: 'Beneficiary/group briefed on receipt compliance or 3-month loan grace schedule' },
          { id: 'tracker_open', label: 'Transferred file to Fund & Revolving Loan Utilization Verification desk' },
        ],
      };
    }
    return {
      kind,
      currentStage: route.stage,
      nextStage,
      departmentLabel: route.currentTab.label,
      nextDepartmentLabel,
      refLabel: 'Receipt Audit / Compliance Verification Ref *',
      refPlaceholder: 'e.g. AUD/RCT/2026/094',
      minRemarksLength,
      requiresTreasuryGateBeforeRelease: false,
      requiredChecks: [
        { id: 'receipts', label: 'Verified supplier invoices, school fee receipts & delivery notes' },
        { id: 'spotcheck', label: 'Confirmed physical equipment/stock or learner enrollment on site' },
        { id: 'revolving', label: 'Activated ongoing compliance / 5% p.a. revolving loan repayment schedule' },
      ],
    };
  }

  // Tender pipeline
  if (route.stage === 'Bid Received & TPIN Screening') {
    return {
      kind,
      currentStage: route.stage,
      nextStage,
      departmentLabel: route.currentTab.label,
      nextDepartmentLabel,
      refLabel: 'ZPPA / 5-Doc Compliance Screening Ref *',
      refPlaceholder: 'e.g. TND-OPN/2026/011',
      minRemarksLength,
      requiresTreasuryGateBeforeRelease: false,
      requiredChecks: [
        { id: 'tpin', label: 'Verified PACRA registration, ZRA Tax Clearance & ZPPA registration' },
        { id: 'ncc', label: 'Confirmed NCC Contractor Grade & Workers Compensation compliance certificate' },
        { id: 'sealed', label: 'Recorded bid amount, duration & Local Constituency registration status' },
      ],
    };
  }
  if (route.stage === 'WDC & Technical Evaluation') {
    return {
      kind,
      currentStage: route.stage,
      nextStage,
      departmentLabel: route.currentTab.label,
      nextDepartmentLabel,
      refLabel: 'Technical Evaluation & Local Preference Ref *',
      refPlaceholder: 'e.g. TEC-EVL/2026/028',
      minRemarksLength,
      requiresTreasuryGateBeforeRelease: false,
      requiredChecks: [
        { id: 'boq_rate', label: 'Evaluated contractor BOQ unit rates against LA engineering estimate' },
        { id: 'equipment', label: 'Applied ZPPA Local Preference Rule & checked key plant/personnel' },
        { id: 'tech_pass', label: 'Technical Evaluation Committee scorecard signed for CDFC Procurement review' },
      ],
    };
  }
  if (route.stage === 'CDFC Procurement Review') {
    return {
      kind,
      currentStage: route.stage,
      nextStage,
      departmentLabel: route.currentTab.label,
      nextDepartmentLabel,
      refLabel: 'LA Procurement Committee & CDFC Ref *',
      refPlaceholder: 'e.g. CDFC-PROC/2026/045',
      minRemarksLength,
      requiresTreasuryGateBeforeRelease: false,
      requiredChecks: [
        { id: 'compare', label: 'Reviewed bid variance vs 60% budget ceiling and Local Preference composite score' },
        { id: 'conflict', label: 'Cleared conflict-of-interest & constituency anti-fraud screening' },
        { id: 'award_rec', label: 'Recommended contract award to PLGO (14-working-day statutory approval SLA)' },
      ],
    };
  }
  if (route.stage === 'PLGO Approval & Contract Award') {
    return {
      kind,
      currentStage: route.stage,
      nextStage,
      departmentLabel: route.currentTab.label,
      nextDepartmentLabel,
      refLabel: 'PLGO 14d SLA Ratification & Contract Ref *',
      refPlaceholder: 'e.g. PLGO-AWD/2026/063',
      minRemarksLength,
      requiresTreasuryGateBeforeRelease: true,
      requiredChecks: [
        { id: 'award_letter', label: 'PLGO provincial award approval (14-working-day SLA) & formal contract signed' },
        { id: 'supplier_acct', label: 'Contractor enrolled in Supplier Registry & commercial bank verified' },
        { id: 'mob_pv', label: 'Milestone/mobilization voucher queued in Treasury Cashbook (retention & IPC enforced)' },
      ],
    };
  }
  return {
    kind,
    currentStage: route.stage,
    nextStage,
    departmentLabel: route.currentTab.label,
    nextDepartmentLabel,
    refLabel: 'Site Handover & IPC-01 Certification Ref *',
    refPlaceholder: 'e.g. IPC-01/CTR/2026',
    minRemarksLength,
    requiresTreasuryGateBeforeRelease: false,
    requiredChecks: [
      { id: 'mob_paid', label: 'Confirmed mobilization funds settled via Treasury Cashbook' },
      { id: 'site_handover', label: 'Signed Engineering Site Handover & Clerk of Works logbook' },
      { id: 'live_sync', label: 'Authorized contractor activation in Projects, Constituencies & Scorecards' },
    ],
  };
}

export function validateDepartmentReviewSubmission(
  spec: DepartmentReviewSpec,
  input: DepartmentReviewInput
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.reviewedBy.trim() || input.reviewedBy.trim().length < 2) {
    errors.push('Reviewing officer name is required.');
  }
  if (!input.meetingOrRefNo.trim() || input.meetingOrRefNo.trim().length < 3) {
    errors.push(`A valid ${spec.refLabel.replace(' *', '')} (min 3 characters) is required.`);
  }
  if (input.outcome === 'Approved & Advanced') {
    const missingChecks = spec.requiredChecks.filter(
      (chk) => !input.checksCompleted.includes(chk.id)
    );
    if (missingChecks.length > 0) {
      errors.push(
        `Complete all ${spec.requiredChecks.length} mandatory verification checklist items before advancing.`
      );
    }
  }
  if (!input.remarks.trim() || input.remarks.trim().length < spec.minRemarksLength) {
    errors.push(
      `Detailed departmental review remarks (at least ${spec.minRemarksLength} characters) are required.`
    );
  }
  return { valid: errors.length === 0, errors };
}

export function buildDepartmentReviewRecord(
  spec: DepartmentReviewSpec,
  input: DepartmentReviewInput,
  today: string
): DepartmentalReviewEntry {
  return {
    stage: spec.currentStage,
    department: spec.departmentLabel,
    reviewedBy: input.reviewedBy.trim(),
    meetingOrRefNo: input.meetingOrRefNo.trim(),
    checksCompleted: [...input.checksCompleted],
    remarks: input.remarks.trim(),
    outcome: input.outcome,
    reviewedAt: today,
  };
}

export function appendDepartmentalReview(
  existing: DepartmentalReviewEntry[] | undefined,
  entry: DepartmentalReviewEntry
): DepartmentalReviewEntry[] {
  return [...(existing || []), entry];
}

export function getNextTreasuryGate(
  status: CashbookVoucherRecord['status']
): TreasuryGateDescriptor | null {
  if (status === 'Pending CDFC') {
    return {
      gateNumber: 1,
      title: 'Gate 1: Accounts & Pre-Audit Verification',
      subtitle: 'Confirm requisition/IPC match, payee ZRA TPIN & statutory vote line before Internal Audit.',
      fromStatus: 'Pending CDFC',
      toStatus: 'Audit Verified',
      requiredChecks: [
        { id: 'req_match', label: 'Matched voucher amount to PLGO-ratified Requisition or certified IPC' },
        { id: 'payee_bank', label: 'Verified beneficiary/supplier bank account, MoMo number & ZRA TPIN' },
        { id: 'vote_code', label: 'Confirmed correct statutory CDF sub-account & expenditure vote code' },
      ],
    };
  }
  if (status === 'Audit Verified') {
    return {
      gateNumber: 2,
      title: 'Gate 2: Internal Audit & Ceiling Clearance',
      subtitle: 'Verify no duplicate beneficiary NRC/TPIN and confirm sub-account ceiling capacity.',
      fromStatus: 'Audit Verified',
      toStatus: 'LA Approved',
      requiredChecks: [
        { id: 'no_dup', label: 'Cleared duplicate NRC / TPIN & anti-fraud cross-check' },
        { id: 'ceiling_ok', label: 'Confirmed statutory CDF sub-account has sufficient available balance' },
        { id: 'audit_memo', label: 'Signed Internal Audit pre-payment clearance certificate' },
      ],
    };
  }
  if (status === 'LA Approved') {
    return {
      gateNumber: 3,
      title: 'Gate 3: Cashbook Debit Entry & Dual Sign-Off Fund Release',
      subtitle: 'Enter Bank/EFT/MoMo reference, Cashbook Folio, and dual LA Treasurer + Town Clerk authorization.',
      fromStatus: 'LA Approved',
      toStatus: 'Paid',
      requiredChecks: [
        { id: 'cashbook_match', label: 'Posted formal Cashbook Payment debit entry with valid Folio No.' },
        { id: 'dual_signoff', label: 'LA Treasurer & Town Clerk / Council Secretary dual authorization signed' },
      ],
    };
  }
  return null;
}

export function validateTreasuryGateSubmission(
  voucher: CashbookVoucherRecord,
  gate: TreasuryGateDescriptor,
  input: TreasuryGateInput
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!input.officerName.trim() || input.officerName.trim().length < 2) {
    errors.push('Verifying officer name is required.');
  }

  for (const chk of gate.requiredChecks) {
    if (!input.checksCompleted.includes(chk.id)) {
      errors.push(`Mandatory check incomplete: "${chk.label}".`);
    }
  }

  if (gate.gateNumber === 1 || gate.gateNumber === 2) {
    if (!input.refNo.trim() || input.refNo.trim().length < 3) {
      errors.push(
        gate.gateNumber === 1
          ? 'Pre-Audit Voucher Check Ref (min 3 characters) is required.'
          : 'Internal Audit Clearance Ref (min 3 characters) is required.'
      );
    }
    if (!input.notes.trim() || input.notes.trim().length < 10) {
      errors.push('Verification remarks (at least 10 characters) are required.');
    }
  }

  if (gate.gateNumber === 2 || gate.gateNumber === 3) {
    const checkAmt = gate.gateNumber === 3 && input.confirmedAmount !== undefined
      ? Number(input.confirmedAmount)
      : Number(voucher.amount || 0);
    if (checkAmt > Number(input.availableBalance || 0)) {
      errors.push(
        `Insufficient ceiling in ${voucher.accountType}: requested ZMW ${checkAmt.toLocaleString()} exceeds available balance of ZMW ${Math.max(0, Number(input.availableBalance || 0)).toLocaleString()}.`
      );
    }
  }

  if (gate.gateNumber === 3) {
    if (!input.paymentChannel) {
      errors.push('Select the Treasury disbursement channel (Bank EFT, Cheque, or MoMo).');
    }
    if (!input.treasuryRefNo?.trim() || input.treasuryRefNo.trim().length < 4) {
      errors.push('Bank EFT / Cheque / Mobile Money Transaction Reference (min 4 chars) is required.');
    }
    if (!input.cashbookFolio?.trim() || input.cashbookFolio.trim().length < 3) {
      errors.push('Cashbook Ledger Folio Number (min 3 chars, e.g. CB-2026-F014) is required.');
    }
    const amt = Number(input.confirmedAmount ?? voucher.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      errors.push('Disbursed cashbook debit amount must be greater than zero.');
    } else if (amt > Number(voucher.amount || 0)) {
      errors.push('Disbursed amount cannot exceed the approved Payment Voucher amount.');
    }
    if (!input.laApproverName?.trim() || input.laApproverName.trim().length < 3) {
      errors.push('Town Clerk / Council Secretary co-signatory name is required.');
    }
    if (!input.laApprovalRef?.trim() || input.laApprovalRef.trim().length < 3) {
      errors.push('Dual Authorization Minute / Warrant Ref is required.');
    }
    if (!input.dualSignOffConfirmed) {
      errors.push('Confirm dual Treasury signatory clearance before releasing funds.');
    }
    if (!input.notes.trim() || input.notes.trim().length < 10) {
      errors.push('Treasury fund release & cashbook entry remarks (min 10 chars) are required.');
    }
  }

  return { valid: errors.length === 0, errors };
}

export function buildTreasuryGateArtifacts(
  voucher: CashbookVoucherRecord,
  gate: TreasuryGateDescriptor,
  input: TreasuryGateInput,
  today: string
): {
  updatedVoucher: CashbookVoucherRecord;
  cashbookDebitEntry?: CashbookVoucherRecord;
} {
  const officer = input.officerName.trim();

  if (gate.gateNumber === 1) {
    return {
      updatedVoucher: {
        ...voucher,
        status: 'Audit Verified',
        preAuditBy: officer,
        preAuditRef: input.refNo.trim(),
        preAuditNote: input.notes.trim(),
        preAuditAt: today,
      },
    };
  }

  if (gate.gateNumber === 2) {
    return {
      updatedVoucher: {
        ...voucher,
        status: 'LA Approved',
        auditClearedBy: officer,
        auditClearanceRef: input.refNo.trim(),
        auditNote: input.notes.trim(),
        auditClearedAt: today,
      },
    };
  }

  const paidAmount = Number(input.confirmedAmount ?? voucher.amount);
  const channel = input.paymentChannel || 'Bank EFT';
  const treasuryRefNo = (input.treasuryRefNo || '').trim();
  const cashbookFolio = (input.cashbookFolio || '').trim();
  const cashbookId = `CB-PAY-${voucher.id}`;
  const linkedSourceId = voucher.linkedSourceId || voucher.id.replace(/^PV-(?:TND-|IPC-)?/, '');

  const cashbookDebitEntry: CashbookVoucherRecord = {
    id: cashbookId,
    entryKind: 'Cashbook Payment',
    voucherNo: cashbookFolio,
    accountType: voucher.accountType,
    constituency: voucher.constituency,
    district: voucher.district,
    payeeOrSource: voucher.payeeOrSource,
    particulars: `Treasury Release [${channel} · Ref ${treasuryRefNo}] against ${voucher.voucherNo} — ${input.notes.trim()}`,
    amount: paidAmount,
    repaymentReturned: 0,
    status: 'Paid',
    date: today,
    recordedBy: officer,
    paymentChannel: channel,
    treasuryRefNo,
    cashbookFolio,
    preAuditBy: voucher.preAuditBy,
    preAuditRef: voucher.preAuditRef,
    auditClearedBy: voucher.auditClearedBy,
    auditClearanceRef: voucher.auditClearanceRef,
    laApprovedBy: input.laApproverName?.trim(),
    laApprovalRef: input.laApprovalRef?.trim(),
    treasuryReleasedBy: officer,
    treasuryReleasedAt: today,
    linkedSourceId,
  };

  return {
    updatedVoucher: {
      ...voucher,
      amount: paidAmount,
      status: 'Paid',
      date: today,
      paymentChannel: channel,
      treasuryRefNo,
      cashbookFolio,
      laApprovedBy: input.laApproverName?.trim(),
      laApprovalRef: input.laApprovalRef?.trim(),
      laApprovedAt: today,
      treasuryReleasedBy: officer,
      treasuryReleasedAt: today,
      linkedCashbookEntryId: cashbookId,
      linkedSourceId,
      particulars: `${voucher.particulars} | Folio ${cashbookFolio} (${treasuryRefNo})`,
    },
    cashbookDebitEntry,
  };
}

/**
 * Builds the read-only Departmental Stage Movement rows for the oversight table
 * so Requests & Intake admins see where every submission has moved without processing stages there.
 */
export function buildStageMovementRows(params: {
  requests: ProjectRequest[];
  applications: Application[];
  vouchers: CashbookVoucherRecord[];
}): StageMovementRow[] {
  const rows: StageMovementRow[] = [];

  const findVoucherForCase = (id: string) =>
    params.vouchers.find(
      (v) =>
        v.id === `PV-${id}` ||
        v.linkedSourceId === id ||
        (v.entryKind === 'Cashbook Payment' && v.id === `CB-PAY-PV-${id}`)
    );

  const summarizeVoucher = (id: string, isFundingLanded: boolean) => {
    const pv = params.vouchers.find((v) => v.id === `PV-${id}`);
    const cb = params.vouchers.find(
      (v) => v.id === `CB-PAY-PV-${id}` || (v.entryKind === 'Cashbook Payment' && v.linkedSourceId === id)
    );
    const activeVoucher = cb || pv;
    if (!activeVoucher) {
      return {
        treasuryStatus: isFundingLanded ? 'Funds Released' : 'Awaiting Requisition',
        treasuryRefOrFolio: 'Pending PV',
      };
    }
    const statusLabel =
      activeVoucher.status === 'Paid'
        ? 'Paid · Cashbook Debited'
        : activeVoucher.status === 'LA Approved'
          ? 'Gate 3 Ready (LA Approved)'
          : activeVoucher.status === 'Audit Verified'
            ? 'Gate 2 Audit Verified'
            : 'Gate 1 Pending Pre-Audit';
    const refParts = [
      activeVoucher.voucherNo,
      activeVoucher.cashbookFolio ? `Folio ${activeVoucher.cashbookFolio}` : null,
      activeVoucher.treasuryRefNo ? `Ref ${activeVoucher.treasuryRefNo}` : null,
    ].filter(Boolean);
    return {
      treasuryStatus: statusLabel,
      treasuryRefOrFolio: refParts.join(' · '),
    };
  };

  for (const r of params.requests) {
    const stage = resolveRequestStage(r);
    const route = getStageRouteDescriptor('request', stage);
    const latestReview = r.departmentalReviews?.[r.departmentalReviews.length - 1];
    const latestHistory = r.stageHistory?.[r.stageHistory.length - 1];
    const voucherInfo = summarizeVoucher(r.id, route.isFundingLanded);
    const costNum = Number(String(r.cost || '').replace(/[^0-9.]/g, '')) || 0;

    rows.push({
      id: r.id,
      kind: 'request',
      title: r.name,
      applicantOrProposer: r.submitterName || 'Community Proposer',
      constituency: r.constituency,
      categoryOrSector: r.sector || 'Infrastructure',
      amountZmw: costNum,
      intakeStatus: r.status,
      currentStage: route.stage,
      stageNumber: route.stageNumber,
      totalStages: route.totalStages,
      currentDepartment: route.currentTab.label,
      nextStage: route.nextStage,
      nextDepartment: route.nextTab?.label || null,
      lastReviewer: latestReview?.reviewedBy || latestHistory?.actor || 'Intake Desk',
      lastReviewRef: latestReview?.meetingOrRefNo || '—',
      lastReviewNote:
        latestReview?.remarks ||
        latestHistory?.note ||
        r.adminDecisionNote ||
        'Awaiting intake decision',
      treasuryStatus: voucherInfo.treasuryStatus,
      treasuryRefOrFolio: voucherInfo.treasuryRefOrFolio,
      updatedAt: r.stageUpdatedAt || r.date || '',
      isFundingLanded: route.isFundingLanded,
      isFinalStage: route.isFinalStage,
      isRejected: route.isRejected,
    });
  }

  for (const a of params.applications) {
    const stage = resolveApplicationStage(a);
    const route = getStageRouteDescriptor('application', stage, a.category);
    const latestReview = a.departmentalReviews?.[a.departmentalReviews.length - 1];
    const latestHistory = a.stageHistory?.[a.stageHistory.length - 1];
    const voucherInfo = summarizeVoucher(a.id, route.isFundingLanded);
    const amtNum = Number(String(a.amount || '').replace(/[^0-9.]/g, '')) || 0;
    const _v = findVoucherForCase(a.id);
    void _v;

    rows.push({
      id: a.id,
      kind: 'application',
      title: `${a.applicantName} — ${a.category}`,
      applicantOrProposer: a.applicantName,
      constituency: a.constituency,
      categoryOrSector: a.category,
      amountZmw: amtNum,
      intakeStatus: a.status,
      currentStage: route.stage,
      stageNumber: route.stageNumber,
      totalStages: route.totalStages,
      currentDepartment: route.currentTab.label,
      nextStage: route.nextStage,
      nextDepartment: route.nextTab?.label || null,
      lastReviewer: latestReview?.reviewedBy || latestHistory?.actor || 'Intake Desk',
      lastReviewRef: latestReview?.meetingOrRefNo || '—',
      lastReviewNote:
        latestReview?.remarks ||
        latestHistory?.note ||
        a.adminDecisionNote ||
        'Awaiting intake decision',
      treasuryStatus: voucherInfo.treasuryStatus,
      treasuryRefOrFolio: voucherInfo.treasuryRefOrFolio,
      updatedAt: a.stageUpdatedAt || a.date || '',
      isFundingLanded: route.isFundingLanded,
      isFinalStage: route.isFinalStage,
      isRejected: route.isRejected,
    });
  }

  return rows.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}
