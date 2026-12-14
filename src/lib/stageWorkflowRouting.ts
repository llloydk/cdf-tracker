import {
  Application,
  ContractorTenderApplication,
  ProjectPipelineStage,
  ProjectRequest,
  SupportPipelineStage,
  TenderPipelineStage,
} from '../types';
import { normalizeConstituencyKey } from './cdfCalculations';
import {
  PROJECT_PIPELINE_STAGES,
  resolveApplicationStage,
  resolveRequestStage,
  SUPPORT_PIPELINE_STAGES,
} from './systematicPipeline';
import { resolveTenderStage, TENDER_PIPELINE_STAGES } from './tenderPipeline';

export type WorkflowKind = 'application' | 'request' | 'tender';

export type AdminWorkflowTabId =
  | 'requests'
  | 'support'
  | 'wdc_appraisals'
  | 'requisitions_suppliers'
  | 'bursary_schedules'
  | 'contracts_ipc'
  | 'cashbook_vouchers'
  | 'fund_loan_tracker'
  | 'tender_bids'
  | 'projects';

export interface AdminTabMeta {
  tabId: AdminWorkflowTabId;
  label: string;
  department: string;
}

export const ADMIN_TAB_META: Record<AdminWorkflowTabId, AdminTabMeta> = {
  requests: {
    tabId: 'requests',
    label: 'Citizen Requests',
    department: 'Request Intake & Email Decision Desk',
  },
  support: {
    tabId: 'support',
    label: 'Support Apps',
    department: 'Application Intake & Email Decision Desk',
  },
  wdc_appraisals: {
    tabId: 'wdc_appraisals',
    label: 'WDC & Appraisals',
    department: 'CDFC & Technical Appraisal Committee',
  },
  bursary_schedules: {
    tabId: 'bursary_schedules',
    label: 'Bursary Schedules',
    department: 'Bursary & CDFC Vetting Desk',
  },
  requisitions_suppliers: {
    tabId: 'requisitions_suppliers',
    label: 'Requisitions & Suppliers',
    department: 'PLGO Procurement & SEP Requisitions',
  },
  contracts_ipc: {
    tabId: 'contracts_ipc',
    label: 'Contracts & IPCs',
    department: 'LA Engineering & IPC Certification Desk',
  },
  cashbook_vouchers: {
    tabId: 'cashbook_vouchers',
    label: 'CDF Cashbook & Vouchers',
    department: 'Council Treasury & Fund Release Desk',
  },
  fund_loan_tracker: {
    tabId: 'fund_loan_tracker',
    label: 'Fund & Loan Tracking',
    department: 'Utilization Audit & Loan Recovery Desk',
  },
  tender_bids: {
    tabId: 'tender_bids',
    label: 'Tender Bids',
    department: 'Procurement & Tender Evaluation Desk',
  },
  projects: {
    tabId: 'projects',
    label: 'Projects & Registry',
    department: 'Public Projects & Constituency Registry',
  },
};



export interface FundReleaseGate {
  label: string;
  done: boolean;
  active: boolean;
}

export interface FundReleaseInfo {
  cdfAccountType:
    | 'Community Projects Account'
    | 'Empowerment Grant Account'
    | 'Empowerment Loan & Revolving Fund'
    | 'Bursary Account';
  phase: 'pre_release' | 'at_release_desk' | 'released' | 'rejected';
  disbursementChannel: string;
  voucherRefPrefix: 'PV-' | 'PV-TND-';
  stepsToRelease: number;
  releaseHeadline: string;
  postReleaseAction: string;
  gates: FundReleaseGate[];
}

export interface StageRouteDescriptor {
  kind: WorkflowKind;
  stage: string;
  stageNumber: number;
  totalStages: number;
  isRejected: boolean;
  isFinalStage: boolean;
  isFundingReleasedExact: boolean;
  isFundingLanded: boolean;
  currentTab: AdminTabMeta;
  nextStage: string | null;
  nextTab: AdminTabMeta | null;
  fundingTargetStage: string;
  fundingStatusLabel: string;
  citizenIndication: string;
  adminHandoffPrompt: string;
  fundReleaseInfo: FundReleaseInfo;
}

function resolveSupportFundChannel(appCategory?: Application['category']): {
  cdfAccountType: FundReleaseInfo['cdfAccountType'];
  disbursementChannel: string;
  postReleaseAction: string;
} {
  if (appCategory === 'Bursary') {
    return {
      cdfAccountType: 'Bursary Account',
      disbursementChannel: 'Direct EFT to School / TEVETA Institution Bursar',
      postReleaseAction: 'Confirm institution fee receipt & term enrollment in Fund & Loan Tracking',
    };
  }
  if (appCategory === 'Empowerment Loan') {
    return {
      cdfAccountType: 'Empowerment Loan & Revolving Fund',
      disbursementChannel: 'Bank / MoMo Sub-Account (3-mo statutory grace period)',
      postReleaseAction: 'Verify equipment/stock receipts, then track monthly repayments after 3-mo grace',
    };
  }
  if (appCategory === 'Agricultural Support') {
    return {
      cdfAccountType: 'Empowerment Grant Account',
      disbursementChannel: 'Agro-Input Supplier / Cooperative Settlement Voucher',
      postReleaseAction: 'Verify farm input delivery receipts in Fund & Loan Tracking',
    };
  }
  return {
    cdfAccountType: 'Empowerment Grant Account',
    disbursementChannel: 'Cooperative Bank / Mobile Money Sub-Account EFT',
    postReleaseAction: 'Verify itemized cooperative expenditure receipts in Fund & Loan Tracking',
  };
}

export function getStageRouteDescriptor(
  kind: WorkflowKind,
  rawStage: string,
  appCategory?: Application['category']
): StageRouteDescriptor {
  if (kind === 'application') {
    const isRejected = rawStage === 'Rejected / Deferred';
    const stageIdx = isRejected
      ? -1
      : Math.max(0, SUPPORT_PIPELINE_STAGES.indexOf(rawStage as SupportPipelineStage));
    const stage = isRejected ? 'Rejected / Deferred' : SUPPORT_PIPELINE_STAGES[stageIdx];
    const totalStages = SUPPORT_PIPELINE_STAGES.length;
    const fundingTargetStage: SupportPipelineStage = 'Funding Released';
    const channelMeta = resolveSupportFundChannel(appCategory);

    const tabForStage = (idx: number): AdminWorkflowTabId => {
      if (idx === 0) return 'support';
      if (idx === 1) return appCategory === 'Bursary' ? 'bursary_schedules' : 'wdc_appraisals';
      if (idx === 2) return 'requisitions_suppliers';
      if (idx === 3) return 'cashbook_vouchers';
      return 'fund_loan_tracker';
    };

    if (isRejected) {
      return {
        kind,
        stage,
        stageNumber: 0,
        totalStages,
        isRejected: true,
        isFinalStage: false,
        isFundingReleasedExact: false,
        isFundingLanded: false,
        currentTab: ADMIN_TAB_META.support,
        nextStage: SUPPORT_PIPELINE_STAGES[0],
        nextTab: ADMIN_TAB_META.support,
        fundingTargetStage,
        fundingStatusLabel: 'Deferred / Not Released',
        citizenIndication:
          'Application was deferred at review. If re-opened, it restarts at Stage 1 (Intake & WDC Screening) in Support Apps.',
        adminHandoffPrompt: 'Re-open into Stage 1: Intake & WDC Screening (Support Apps)',
        fundReleaseInfo: {
          ...channelMeta,
          phase: 'rejected',
          voucherRefPrefix: 'PV-',
          stepsToRelease: 4,
          releaseHeadline: 'Deferred at committee review — no Treasury Payment Voucher issued',
          postReleaseAction: 'Re-open at Stage 1 if additional supporting documents are submitted',
          gates: [
            { label: 'WDC Screening', done: false, active: false },
            { label: 'CDFC / PLGO & Requisition', done: false, active: false },
            { label: 'Treasury Cashbook Release', done: false, active: false },
            { label: 'Utilization / Recovery', done: false, active: false },
          ],
        },
      };
    }

    const currentTab = ADMIN_TAB_META[tabForStage(stageIdx)];
    const nextStage =
      stageIdx < totalStages - 1 ? SUPPORT_PIPELINE_STAGES[stageIdx + 1] : null;
    const nextTab = nextStage ? ADMIN_TAB_META[tabForStage(stageIdx + 1)] : null;
    const isFundingReleasedExact = stage === 'Funding Released';
    const isFundingLanded = stageIdx >= 3;
    const isFinalStage = stageIdx === totalStages - 1;
    const stepsToRelease = Math.max(0, 3 - stageIdx);

    const fundingStatusLabel = isFundingReleasedExact
      ? 'Funding Release Landed'
      : isFundingLanded
        ? 'Funding Released · Active Monitoring'
        : stageIdx === 2
          ? 'Voucher Queued for Cashbook Release (1 stage left)'
          : `Pending Release (${stepsToRelease} stage${stepsToRelease === 1 ? '' : 's'} to Funding Release)`;

    let citizenIndication = '';
    if (isFundingReleasedExact && nextStage && nextTab) {
      citizenIndication =
        `Stage 4 of ${totalStages} (${stage}) settled in ${currentTab.label} — funding release has finally landed! Next stage following: Stage 5 (${nextStage}) handled by ${nextTab.label} admins.`;
    } else if (isFinalStage) {
      citizenIndication =
        `Stage ${totalStages} of ${totalStages} (${stage}) is active in ${currentTab.label} — funds released and live utilization/repayment tracking is underway.`;
    } else if (nextStage && nextTab) {
      citizenIndication =
        `Landed in ${currentTab.label} at Stage ${stageIdx + 1} of ${totalStages} (${stage}). Next stage following: Stage ${stageIdx + 2} (${nextStage}) — admins of ${nextTab.label} have been notified to continue until Funding Released finally lands.`;
    }

    const adminHandoffPrompt =
      nextStage && nextTab
        ? nextStage === fundingTargetStage
          ? `Treasury Pay & Release Funds → ${nextStage} (Notify ${nextTab.label} Admins)`
          : stageIdx === 0
            ? `Approve & Forward → ${nextStage} (${nextTab.label})`
            : `Continue → Advance to ${nextStage} (Notify ${nextTab.label} Admins)`
        : 'All funding & tracking stages active';

    const releaseHeadline = isFundingLanded
      ? `Funds released via ${channelMeta.cdfAccountType} — ${channelMeta.disbursementChannel}`
      : stageIdx === 2
        ? `Requisition & Voucher prepared (LA Approved) — queued in CDF Cashbook & Vouchers for Pay & Release Funds`
        : stageIdx === 1
          ? `CDFC & PLGO appraisal underway before SEP Requisition & Treasury Cashbook release`
          : `Awaiting WDC Intake & Screening before CDFC/PLGO approval and Treasury release`;

    return {
      kind,
      stage,
      stageNumber: stageIdx + 1,
      totalStages,
      isRejected: false,
      isFinalStage,
      isFundingReleasedExact,
      isFundingLanded,
      currentTab,
      nextStage,
      nextTab,
      fundingTargetStage,
      fundingStatusLabel,
      citizenIndication,
      adminHandoffPrompt,
      fundReleaseInfo: {
        ...channelMeta,
        phase: isFundingLanded ? 'released' : stageIdx === 2 ? 'at_release_desk' : 'pre_release',
        voucherRefPrefix: 'PV-',
        stepsToRelease,
        releaseHeadline,
        gates: [
          { label: 'WDC Screening', done: stageIdx >= 1, active: stageIdx === 0 },
          { label: 'CDFC / PLGO & Requisition', done: stageIdx >= 3, active: stageIdx === 1 || stageIdx === 2 },
          { label: 'Treasury Cashbook Release', done: stageIdx >= 3, active: stageIdx === 2 },
          { label: 'Utilization / Recovery', done: stageIdx >= 5, active: stageIdx === 3 || stageIdx === 4 },
        ],
      },
    };
  }

  if (kind === 'request') {
    const isRejected = rawStage === 'Rejected / Deferred';
    const stageIdx = isRejected
      ? -1
      : Math.max(0, PROJECT_PIPELINE_STAGES.indexOf(rawStage as ProjectPipelineStage));
    const stage = isRejected ? 'Rejected / Deferred' : PROJECT_PIPELINE_STAGES[stageIdx];
    const totalStages = PROJECT_PIPELINE_STAGES.length;
    const fundingTargetStage: ProjectPipelineStage = 'Funding & Treasury Release';
    const channelMeta = {
      cdfAccountType: 'Community Projects Account' as const,
      disbursementChannel: 'Council Treasury → Contractor Bank Account (less 10% retention)',
      postReleaseAction: 'Verify site mobilization receipts & IPCs before publishing live to Projects tab',
    };

    const tabForStage = (idx: number): AdminWorkflowTabId => {
      if (idx === 0) return 'requests';
      if (idx === 1) return 'wdc_appraisals';
      if (idx === 2) return 'requisitions_suppliers';
      if (idx === 3) return 'cashbook_vouchers';
      if (idx === 4) return 'contracts_ipc';
      return 'projects';
    };

    if (isRejected) {
      return {
        kind,
        stage,
        stageNumber: 0,
        totalStages,
        isRejected: true,
        isFinalStage: false,
        isFundingReleasedExact: false,
        isFundingLanded: false,
        currentTab: ADMIN_TAB_META.requests,
        nextStage: PROJECT_PIPELINE_STAGES[0],
        nextTab: ADMIN_TAB_META.requests,
        fundingTargetStage,
        fundingStatusLabel: 'Deferred / Not Funded',
        citizenIndication:
          'Community request was deferred. If re-opened, it restarts at Stage 1 (WDC Intake & Desk Appraisal) in Citizen Requests.',
        adminHandoffPrompt: 'Re-open into Stage 1: WDC Intake & Desk Appraisal (Citizen Requests)',
        fundReleaseInfo: {
          ...channelMeta,
          phase: 'rejected',
          voucherRefPrefix: 'PV-',
          stepsToRelease: 4,
          releaseHeadline: 'Community request deferred — no Treasury funding voucher issued',
          gates: [
            { label: 'WDC Desk Appraisal', done: false, active: false },
            { label: 'CDFC & PLGO Procurement', done: false, active: false },
            { label: 'Treasury Release Voucher', done: false, active: false },
            { label: 'IPCs & Public Registry', done: false, active: false },
          ],
        },
      };
    }

    const currentTab = ADMIN_TAB_META[tabForStage(stageIdx)];
    const nextStage =
      stageIdx < totalStages - 1 ? PROJECT_PIPELINE_STAGES[stageIdx + 1] : null;
    const nextTab = nextStage ? ADMIN_TAB_META[tabForStage(stageIdx + 1)] : null;
    const isFundingReleasedExact = stage === 'Funding & Treasury Release';
    const isFundingLanded = stageIdx >= 3;
    const isFinalStage = stageIdx === totalStages - 1;
    const stepsToRelease = Math.max(0, 3 - stageIdx);

    const fundingStatusLabel = isFundingReleasedExact
      ? 'Treasury Funding Landed'
      : isFundingLanded
        ? 'Funded · Public Registry / Delivery'
        : stageIdx === 2
          ? 'Voucher Queued for Cashbook Release (1 stage left)'
          : `Pending Release (${stepsToRelease} stage${stepsToRelease === 1 ? '' : 's'} to Funding Release)`;

    let citizenIndication = '';
    if (isFundingReleasedExact && nextStage && nextTab) {
      citizenIndication =
        `Stage 4 of ${totalStages} (${stage}) settled in ${currentTab.label} — project funding release has finally landed! Next stage following: Stage 5 (${nextStage}) handled by ${nextTab.label} admins.`;
    } else if (isFinalStage) {
      citizenIndication =
        `All ${totalStages} stages completed! Funding landed and this project is now live in the Public Projects & Constituency tabs.`;
    } else if (nextStage && nextTab) {
      citizenIndication =
        `Landed in ${currentTab.label} at Stage ${stageIdx + 1} of ${totalStages} (${stage}). Next stage following: Stage ${stageIdx + 2} (${nextStage}) — admins of ${nextTab.label} have been notified to continue${isFundingLanded ? ' toward Live Public Registry' : ' until Funding & Treasury Release finally lands'}.`;
    }

    const adminHandoffPrompt =
      nextStage && nextTab
        ? nextStage === fundingTargetStage
          ? `Treasury Pay & Release Funds → ${nextStage} (Notify ${nextTab.label} Admins)`
          : stageIdx === 0
            ? `Approve & Forward → ${nextStage} (${nextTab.label})`
            : `Continue → Advance to ${nextStage} (Notify ${nextTab.label} Admins)`
        : 'All stages completed & published live';

    const releaseHeadline = isFundingLanded
      ? `Initial Treasury tranche released from Community Projects Account — site execution & IPC tracking active`
      : stageIdx === 2
        ? `PLGO ratified & Voucher queued in CDF Cashbook — awaiting Finance Officer Pay & Release Funds`
        : stageIdx === 1
          ? `Engineers Field Appraisal & CDFC review underway before PLGO ratification and Treasury release`
          : `Awaiting WDC Desk Appraisal & Constituency prioritization before Treasury funding release`;

    return {
      kind,
      stage,
      stageNumber: stageIdx + 1,
      totalStages,
      isRejected: false,
      isFinalStage,
      isFundingReleasedExact,
      isFundingLanded,
      currentTab,
      nextStage,
      nextTab,
      fundingTargetStage,
      fundingStatusLabel,
      citizenIndication,
      adminHandoffPrompt,
      fundReleaseInfo: {
        ...channelMeta,
        phase: isFundingLanded ? 'released' : stageIdx === 2 ? 'at_release_desk' : 'pre_release',
        voucherRefPrefix: 'PV-',
        stepsToRelease,
        releaseHeadline,
        gates: [
          { label: 'WDC Desk Appraisal', done: stageIdx >= 1, active: stageIdx === 0 },
          { label: 'CDFC & PLGO Procurement', done: stageIdx >= 3, active: stageIdx === 1 || stageIdx === 2 },
          { label: 'Treasury Release Voucher', done: stageIdx >= 3, active: stageIdx === 2 },
          { label: 'IPCs & Public Registry', done: stageIdx >= 5, active: stageIdx === 3 || stageIdx === 4 },
        ],
      },
    };
  }

  // Contractor Tender Bids
  const isRejected = rawStage === 'Rejected / Disqualified';
  const stageIdx = isRejected
    ? -1
    : Math.max(0, TENDER_PIPELINE_STAGES.indexOf(rawStage as TenderPipelineStage));
  const stage = isRejected ? 'Rejected / Disqualified' : TENDER_PIPELINE_STAGES[stageIdx];
  const totalStages = TENDER_PIPELINE_STAGES.length;
  const fundingTargetStage: TenderPipelineStage = 'Mobilization & IPC Tracking';
  const tenderChannelMeta = {
    cdfAccountType: 'Community Projects Account' as const,
    disbursementChannel: 'Council Treasury → Contractor Bank (20% mobilization & IPCs less 10% retention)',
    postReleaseAction: 'Certify Interim Payment Certificates (IPCs) and publish contractor progress live',
  };

  const tabForStage = (idx: number): AdminWorkflowTabId => {
    if (idx === 0 || idx === 2) return 'tender_bids';
    if (idx === 1) return 'wdc_appraisals';
    if (idx === 3) return 'requisitions_suppliers';
    if (idx === 4) return 'cashbook_vouchers';
    return 'contracts_ipc';
  };

  if (isRejected) {
    return {
      kind,
      stage,
      stageNumber: 0,
      totalStages,
      isRejected: true,
      isFinalStage: false,
      isFundingReleasedExact: false,
      isFundingLanded: false,
      currentTab: ADMIN_TAB_META.tender_bids,
      nextStage: TENDER_PIPELINE_STAGES[0],
      nextTab: ADMIN_TAB_META.tender_bids,
      fundingTargetStage,
      fundingStatusLabel: 'Disqualified / Not Awarded',
      citizenIndication:
        'Tender bid was disqualified during evaluation. If re-opened, it restarts at Stage 1 in Tender Bids.',
      adminHandoffPrompt: 'Re-open bid at Stage 1: Bid Received & TPIN Screening',
      fundReleaseInfo: {
        ...tenderChannelMeta,
        phase: 'rejected',
        voucherRefPrefix: 'PV-TND-',
        stepsToRelease: 5,
        releaseHeadline: 'Contractor bid disqualified — no mobilization voucher or contract issued',
        gates: [
          { label: 'TPIN & Technical Vetting', done: false, active: false },
          { label: 'CDFC & PLGO Contract Award', done: false, active: false },
          { label: 'Mobilization Fund Release', done: false, active: false },
          { label: 'Active Contract & IPCs', done: false, active: false },
        ],
      },
    };
  }

  const currentTab = ADMIN_TAB_META[tabForStage(stageIdx)];
  const nextStage =
    stageIdx < totalStages - 1 ? TENDER_PIPELINE_STAGES[stageIdx + 1] : null;
  const nextTab = nextStage ? ADMIN_TAB_META[tabForStage(stageIdx + 1)] : null;
  const isFundingReleasedExact = stage === 'Mobilization & IPC Tracking';
  const isFundingLanded = stageIdx >= 4;
  const isFinalStage = stageIdx === totalStages - 1;
  const stepsToRelease = Math.max(0, 4 - stageIdx);

  const fundingStatusLabel = isFundingReleasedExact
    ? 'Mobilization Funds Released'
    : isFundingLanded
      ? 'Contract Funded & Active'
      : stageIdx === 3
        ? 'Awarded · Ready for Mobilization Release (1 stage left)'
        : `Evaluating (${stepsToRelease} stage${stepsToRelease === 1 ? '' : 's'} to Mobilization Release)`;

  let citizenIndication = '';
  if (isFundingReleasedExact && nextStage && nextTab) {
    citizenIndication =
      `Stage 5 of ${totalStages} (${stage}) settled in ${currentTab.label} — mobilization funding has finally landed! Next stage following: Stage 6 (${nextStage}) handled by ${nextTab.label} admins.`;
  } else if (isFinalStage) {
    citizenIndication =
      `All ${totalStages} tender stages passed! Active contract & IPC delivery is live across Projects, Constituencies & Contractor Scorecards.`;
  } else if (nextStage && nextTab) {
    citizenIndication =
      `Landed in ${currentTab.label} at Stage ${stageIdx + 1} of ${totalStages} (${stage}). Next stage following: Stage ${stageIdx + 2} (${nextStage}) — admins of ${nextTab.label} have been notified to continue.`;
  }

  const adminHandoffPrompt =
    nextStage && nextTab
      ? nextStage === fundingTargetStage
        ? `Release Mobilization Funds → ${nextStage} (Notify ${nextTab.label} Admins)`
        : `Continue → Advance to ${nextStage} (Notify ${nextTab.label} Admins)`
      : 'Contract active in Projects & Contracts Registry';

  const releaseHeadline = isFundingLanded
    ? `20% mobilization tranche paid from Community Projects Account — IPC certification active`
    : stageIdx === 3
      ? `Contract awarded & Supplier enrolled — requisition ready for Mobilization & IPC Treasury release`
      : `TPIN, NCC Grade & committee bid evaluation underway prior to PLGO Award and Mobilization release`;

  return {
    kind,
    stage,
    stageNumber: stageIdx + 1,
    totalStages,
    isRejected: false,
    isFinalStage,
    isFundingReleasedExact,
    isFundingLanded,
    currentTab,
    nextStage,
    nextTab,
    fundingTargetStage,
    fundingStatusLabel,
    citizenIndication,
    adminHandoffPrompt,
    fundReleaseInfo: {
      ...tenderChannelMeta,
      phase: isFundingLanded ? 'released' : stageIdx === 3 ? 'at_release_desk' : 'pre_release',
      voucherRefPrefix: 'PV-TND-',
      stepsToRelease,
      releaseHeadline,
      gates: [
        { label: 'TPIN & Technical Vetting', done: stageIdx >= 2, active: stageIdx === 0 || stageIdx === 1 },
        { label: 'CDFC & PLGO Contract Award', done: stageIdx >= 4, active: stageIdx === 2 || stageIdx === 3 },
        { label: 'Mobilization Fund Release', done: stageIdx >= 4, active: stageIdx === 3 },
        { label: 'Active Contract & IPCs', done: stageIdx >= 5, active: stageIdx === 4 },
      ],
    },
  };
}

export interface AdminTabIncomingItem {
  id: string;
  kind: WorkflowKind;
  title: string;
  subtitle: string;
  constituency: string;
  updatedAt: string;
  amountLabel?: string;
  route: StageRouteDescriptor;
}

export interface AdminTabIncomingSummary {
  byTab: Record<AdminWorkflowTabId, AdminTabIncomingItem[]>;
  counts: Record<AdminWorkflowTabId, number>;
}

function emptyIncomingBuckets(): Record<AdminWorkflowTabId, AdminTabIncomingItem[]> {
  return {
    requests: [],
    support: [],
    wdc_appraisals: [],
    bursary_schedules: [],
    requisitions_suppliers: [],
    contracts_ipc: [],
    cashbook_vouchers: [],
    fund_loan_tracker: [],
    tender_bids: [],
    projects: [],
  };
}

/**
 * Computes which requests, support applications, and tender bids are currently
 * landed at each Admin tab awaiting that tab's administrators to continue to
 * the next stage (and notify the next tab's admins).
 */
export function computeAdminTabIncomingQueues(params: {
  applications: Application[];
  requests: ProjectRequest[];
  tenderBids: ContractorTenderApplication[];
  constScope?: string | null;
}): AdminTabIncomingSummary {
  const buckets = emptyIncomingBuckets();
  const matchesScope = (c: string) =>
    !params.constScope ||
    normalizeConstituencyKey(c) === normalizeConstituencyKey(params.constScope);

  for (const req of params.requests) {
    if (!matchesScope(req.constituency)) continue;
    const stage = resolveRequestStage(req);
    const route = getStageRouteDescriptor('request', stage);
    if (route.isRejected || route.isFinalStage) continue;

    buckets[route.currentTab.tabId].push({
      id: req.id,
      kind: 'request',
      title: req.name,
      subtitle: `${req.id} · ${req.submitterName || 'Citizen'} · ${req.sector}`,
      constituency: req.constituency,
      updatedAt: req.stageUpdatedAt || req.date,
      amountLabel: req.cost ? `K${Number(req.cost).toLocaleString()}` : undefined,
      route,
    });
  }

  for (const app of params.applications) {
    if (!matchesScope(app.constituency)) continue;
    const stage = resolveApplicationStage(app);
    const route = getStageRouteDescriptor('application', stage, app.category);
    if (route.isRejected || route.isFinalStage) continue;

    buckets[route.currentTab.tabId].push({
      id: app.id,
      kind: 'application',
      title: `${app.applicantName} — ${app.category}`,
      subtitle: `${app.id} · ${app.businessName || app.institution || app.farmingType || app.purpose.slice(0, 48)}`,
      constituency: app.constituency,
      updatedAt: app.stageUpdatedAt || app.date,
      amountLabel: app.amount ? `K${Number(app.amount).toLocaleString()}` : undefined,
      route,
    });
  }

  for (const bid of params.tenderBids) {
    if (!matchesScope(bid.constituency)) continue;
    const stage = resolveTenderStage(bid);
    const route = getStageRouteDescriptor('tender', stage);
    if (route.isRejected || route.isFinalStage) continue;

    buckets[route.currentTab.tabId].push({
      id: bid.id,
      kind: 'tender',
      title: `${bid.companyName} — ${bid.tenderTitle}`,
      subtitle: `${bid.id} · ${bid.tenderCode || bid.tenderId} · ${bid.nccGrade}`,
      constituency: bid.constituency,
      updatedAt: bid.stageUpdatedAt || bid.submittedDate,
      amountLabel: bid.bidAmount ? `K${Number(bid.bidAmount).toLocaleString()}` : undefined,
      route,
    });
  }

  const counts = {
    requests: buckets.requests.length,
    support: buckets.support.length,
    wdc_appraisals: buckets.wdc_appraisals.length,
    bursary_schedules: buckets.bursary_schedules.length,
    requisitions_suppliers: buckets.requisitions_suppliers.length,
    contracts_ipc: buckets.contracts_ipc.length,
    cashbook_vouchers: buckets.cashbook_vouchers.length,
    fund_loan_tracker: buckets.fund_loan_tracker.length,
    tender_bids: buckets.tender_bids.length,
    projects: buckets.projects.length,
  };

  for (const key of Object.keys(buckets) as AdminWorkflowTabId[]) {
    buckets[key].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  return { byTab: buckets, counts };
}

export function buildStageNotificationSummary(params: {
  kind: WorkflowKind;
  refId: string;
  itemTitle: string;
  targetStage: string;
  appCategory?: Application['category'];
}): {
  route: StageRouteDescriptor;
  toastMessage: string;
  auditDescription: string;
  emailStageSummary: string;
} {
  const route = getStageRouteDescriptor(params.kind, params.targetStage, params.appCategory);
  if (route.isRejected) {
    return {
      route,
      toastMessage: `${params.itemTitle} (${params.refId}) marked as ${route.stage}.`,
      auditDescription: `Moved ${params.itemTitle} (${params.refId}) to ${route.stage}`,
      emailStageSummary: route.citizenIndication,
    };
  }

  if (route.isFundingReleasedExact) {
    const nextNote =
      route.nextStage && route.nextTab
        ? ` Next stage: ${route.nextStage} (Admins of ${route.nextTab.label} notified).`
        : '';
    return {
      route,
      toastMessage: `Funding released & landed for ${params.itemTitle}!${nextNote}`,
      auditDescription: `Stage ${route.stageNumber}/${route.totalStages} (${route.stage}) settled — funding release landed!${nextNote}`,
      emailStageSummary: route.citizenIndication,
    };
  }

  if (route.isFinalStage) {
    return {
      route,
      toastMessage: `${params.itemTitle} completed Stage ${route.stageNumber}/${route.totalStages}: ${route.stage}!`,
      auditDescription: `Completed final Stage ${route.stageNumber}/${route.totalStages} (${route.stage}) in ${route.currentTab.label}`,
      emailStageSummary: route.citizenIndication,
    };
  }

  const nextNote =
    route.nextStage && route.nextTab
      ? ` Next stage: ${route.nextStage} — Admins of ${route.nextTab.label} notified.`
      : '';
  return {
    route,
    toastMessage: `${params.itemTitle} moved to ${route.stage}.${route.nextTab ? ` Admins of ${route.nextTab.label} notified for ${route.nextStage}.` : ''}`,
    auditDescription: `Moved ${params.itemTitle} (${params.refId}) to Stage ${route.stageNumber}/${route.totalStages} (${route.stage}) in ${route.currentTab.label}.${nextNote}`,
    emailStageSummary: route.citizenIndication,
  };
}
