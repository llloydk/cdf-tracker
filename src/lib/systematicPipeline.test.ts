import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROJECT_PIPELINE_STAGES,
  SUPPORT_PIPELINE_STAGES,
  buildApplicationStageCascade,
  buildPromotedProjectId,
  buildRequestStageCascade,
  deriveProjectFromRequest,
  deriveRequestStageFromTracker,
  deriveSupportStageFromTracker,
  getNextApplicationStage,
  getNextRequestStage,
  mapApplicationStageToStatus,
  mapAppraisalStageToApplicationStage,
  mapAppraisalStageToRequestStage,
  mapBursaryStatusToApplicationStage,
  mapRequisitionStatusToApplicationStage,
  mapRequisitionStatusToRequestStage,
  mapRequestStageToStatus,
  mapVoucherStatusToApplicationStage,
  mapVoucherStatusToRequestStage,
  mapWorkflowTierToApplicationStage,
  mapWorkflowTierToRequestStage,
  mergePromotedRequestProjects,
  mergeSystematicAppraisals,
  mergeSystematicBursaries,
  mergeSystematicContracts,
  mergeSystematicRequisitions,
  mergeSystematicVouchers,
  mergeSystematicWorkflows,
  normalizeProjectSector,
  resolveApplicationStage,
  resolveRequestStage,
} from './systematicPipeline';
import { getSubmissionTimelineSteps, lookupCitizenSubmissions } from './statusTracker';
import {
  buildDefaultBursarySchedules,
  buildDefaultRequisitions,
  buildMergedSupportTrackers,
  computeSupportTrackerMetrics,
} from './icdfmisTrackingEngine';
import {
  buildDefaultAppraisals,
  buildDefaultContractsFromProjects,
  deriveIcdfmisCashbookAccounts,
} from './icdfmisEngine';
import {
  buildAdminProgressDispatch,
  formatAdminProgressToast,
} from './adminProgressNotifications';
import {
  Application,
  AppraisalRecord,
  CashbookVoucherRecord,
  IcdfmisBursaryScheduleRecord,
  IcdfmisProcessWorkflowRecord,
  IcdfmisRequisitionRecord,
  Project,
  ProjectRequest,
  SupportFundTrackerRecord,
} from '../types';
import { ConstituencyInfo } from '../constituencies';

const CONSTITUENCIES: ConstituencyInfo[] = [
  {
    name: 'Chawama',
    province: 'Lusaka',
    mp: 'Hon. Tasila Lungu',
    party: 'PF',
    score: 82,
    allocated: 30400000,
  },
  {
    name: 'Lusaka Central',
    province: 'Lusaka',
    mp: 'Hon. Mulambo Haimbe',
    party: 'UPND',
    score: 88,
    allocated: 30400000,
  },
];

const SAMPLE_LOAN_APP: Application = {
  id: 'APP-099',
  category: 'Empowerment Loan',
  applicantName: 'Chanda Mulenga',
  nrc: '334455/10/1',
  contact: '0977001122',
  email: 'chanda@example.zm',
  constituency: 'Lusaka Central',
  amount: '90000',
  purpose: 'Solar cold-room and dairy chilling cooperative enterprise in Ward 3.',
  businessName: 'Chanda Dairy Coop',
  businessSector: 'Agriculture & Poultry',
  loanRepaymentMonths: '24 Months',
  loanCollateral: 'Cooperative Equipment Charge',
  date: '2026-09-01',
  status: 'Pending',
  pipelineStage: 'Intake & WDC Screening',
};

const SAMPLE_REQ: ProjectRequest = {
  id: 'REQ-077',
  submitterName: 'Bwalya Tembo',
  submitterContact: '0966554433',
  submitterEmail: 'bwalya@example.zm',
  constituency: 'Chawama',
  sector: 'Water (borehole, water kiosk)',
  name: 'Chawama Ward 4 Solar Water Kiosk',
  cost: '640000',
  beneficiaries: '3500',
  desc: 'Construct a solar powered borehole and community water kiosk to eliminate water shortages.',
  date: '2026-09-02',
  status: 'Pending',
  pipelineStage: 'WDC Intake & Desk Appraisal',
};

test('Support pipeline progresses through all 6 ordered stages up to Active Tracking', () => {
  let stage = resolveApplicationStage(SAMPLE_LOAN_APP);
  assert.equal(stage, SUPPORT_PIPELINE_STAGES[0]);

  const seen: string[] = [stage];
  while (true) {
    const next = getNextApplicationStage(stage);
    if (!next) break;
    stage = next;
    seen.push(stage);
  }
  assert.deepEqual(seen, [...SUPPORT_PIPELINE_STAGES]);
  assert.equal(stage, 'Active Tracking');
  assert.equal(mapApplicationStageToStatus(stage), 'Approved');
  assert.equal(mapApplicationStageToStatus('CDFC & PLGO Approval'), 'Under Review');
  assert.equal(mapApplicationStageToStatus('Intake & WDC Screening'), 'Pending');
});

test('Application stage cascade syncs Requisition, Voucher, Workflow, Appraisal, and Loan Tracker on Funding Released', () => {
  const stage1 = buildApplicationStageCascade(SAMPLE_LOAN_APP, CONSTITUENCIES);
  assert.equal(stage1.requisition, undefined);
  assert.equal(stage1.voucher, undefined);
  assert.equal(stage1.tracker.disbursedAmount, 0);
  assert.equal(stage1.workflow.currentTier, 'WDC Menu');

  const stage4App: Application = {
    ...SAMPLE_LOAN_APP,
    status: 'Approved',
    pipelineStage: 'Funding Released',
    stageUpdatedAt: '2026-09-10',
  };
  const stage4 = buildApplicationStageCascade(stage4App, CONSTITUENCIES);
  assert.equal(stage4.requisition?.status, 'Paid');
  assert.equal(stage4.voucher?.status, 'Paid');
  assert.equal(stage4.voucher?.amount, 90000);
  assert.equal(stage4.tracker.disbursedAmount, 90000);
  assert.equal(stage4.tracker.repaymentStartDate, '2026-12-10');
  assert.equal(stage4.workflow.currentTier, 'Finance Menu');

  const mergedTrackers = buildMergedSupportTrackers([stage4App], [], []);
  const matched = mergedTrackers.find((t) => t.sourceId === 'APP-099');
  assert.ok(matched);
  assert.equal(matched.pipelineStage, 'Funding Released');
  assert.equal(matched.disbursedAmount, 90000);
});

test('Project Request auto-promotes to Projects and Constituencies registries once all stages pass even without manual spawn', () => {
  let stage = resolveRequestStage(SAMPLE_REQ);
  assert.equal(stage, PROJECT_PIPELINE_STAGES[0]);

  const seen: string[] = [stage];
  while (true) {
    const next = getNextRequestStage(stage);
    if (!next) break;
    stage = next;
    seen.push(stage);
  }
  assert.deepEqual(seen, [...PROJECT_PIPELINE_STAGES]);
  assert.equal(stage, 'Live in Public Registry');
  assert.equal(mapRequestStageToStatus(stage), 'Approved');
  assert.equal(normalizeProjectSector(SAMPLE_REQ.sector), 'Water');

  const liveReq: ProjectRequest = {
    ...SAMPLE_REQ,
    status: 'Approved',
    pipelineStage: 'Live in Public Registry',
    stageUpdatedAt: '2026-09-15',
  };

  // Even when Firestore projects list has zero spawned project documents, mergePromotedRequestProjects materializes it!
  const baseProjects: Project[] = [];
  const merged = mergePromotedRequestProjects(baseProjects, [liveReq], CONSTITUENCIES);
  assert.equal(merged.length, 1);

  const autoProject = merged[0];
  assert.equal(autoProject.id, buildPromotedProjectId(liveReq.id));
  assert.equal(autoProject.sourceRequestId, liveReq.id);
  assert.equal(autoProject.constituency, 'Chawama');
  assert.equal(autoProject.province, 'Lusaka');
  assert.equal(autoProject.mp, 'Hon. Tasila Lungu');
  assert.equal(autoProject.sector, 'Water');
  assert.equal(autoProject.budget, 640000);
  assert.equal(autoProject.spent, 160000);

  // If a project already exists for that request (e.g. saved in Firestore), merge avoids duplicates
  const existing = deriveProjectFromRequest(liveReq, CONSTITUENCIES);
  const deduped = mergePromotedRequestProjects([existing], [liveReq], CONSTITUENCIES);
  assert.equal(deduped.length, 1);
});

test('Systematic cascade populates Appraisals, Workflows, Contracts/IPCs, and Vouchers alongside citizen status steps', () => {
  const liveReq: ProjectRequest = {
    ...SAMPLE_REQ,
    status: 'Approved',
    pipelineStage: 'Live in Public Registry',
    stageUpdatedAt: '2026-09-15',
  };
  const cascade = buildRequestStageCascade(liveReq, CONSTITUENCIES);
  assert.equal(cascade.appraisal.stage, 'Disbursed');
  assert.equal(cascade.workflow.progressPct, 100);
  assert.equal(cascade.requisition?.stream, 'REQUISITIONS-PROJECTS');
  assert.equal(cascade.contract?.projectId, 'PRJ-REQ-077');
  assert.equal(cascade.voucher?.status, 'Paid');
  assert.ok(cascade.promotedProject);

  // Even if saved appraisals already exist, mergeSystematicAppraisals includes new live requests
  const mergedAppraisals = mergeSystematicAppraisals(
    [{ ...cascade.appraisal, id: 'APR-OTHER', targetId: 'OTHER', targetTitle: 'Other' }],
    [],
    [SAMPLE_LOAN_APP],
    [liveReq],
    CONSTITUENCIES
  );
  assert.ok(mergedAppraisals.some((a) => a.targetId === 'REQ-077'));
  assert.ok(mergedAppraisals.some((a) => a.targetId === 'APP-099'));

  const mergedWorkflows = mergeSystematicWorkflows([], [], [SAMPLE_LOAN_APP], [liveReq], CONSTITUENCIES);
  assert.ok(mergedWorkflows.some((w) => w.referenceId === 'REQ-077' && w.progressPct === 100));

  const steps = getSubmissionTimelineSteps('request', liveReq.status, liveReq.pipelineStage);
  assert.equal(steps.length, 6);
  assert.equal(steps[5].label, 'Live in Public Registry');
  assert.equal(steps[5].active, true);

  const lookup = lookupCitizenSubmissions('REQ-077', {
    applications: [],
    requests: [liveReq],
    reports: [],
  });
  assert.equal(lookup.length, 1);
  assert.equal(lookup[0].pipelineStage, 'Live in Public Registry');
  assert.equal(lookup[0].steps.length, 6);
});

test('deriveSupportStageFromTracker and deriveRequestStageFromTracker auto-advance stages on receipts & loan repayments', () => {
  const fundedLoanTracker: SupportFundTrackerRecord = {
    id: 'TRK-APP-099',
    sourceKind: 'Application',
    sourceId: 'APP-099',
    category: 'Empowerment Loan',
    title: 'Chanda Dairy Coop',
    beneficiaryName: 'Chanda Mulenga',
    constituency: 'Lusaka Central',
    sourceStatus: 'Approved',
    pipelineStage: 'Funding Released',
    approvedAmount: 90000,
    disbursedAmount: 90000,
    repaymentTermMonths: 24,
    gracePeriodMonths: 3,
    utilizationItems: [
      {
        id: 'UTL-1',
        date: '2026-09-15',
        category: 'Equipment & Tools',
        description: 'Solar cold room compressor',
        supplierName: 'ZamCold Ltd',
        receiptNo: 'INV-101',
        amount: 45000,
        verified: true,
      },
    ],
    loanRepayments: [],
    updatedAt: '2026-09-15',
  };

  const partialMetrics = computeSupportTrackerMetrics(fundedLoanTracker);
  assert.equal(deriveSupportStageFromTracker(fundedLoanTracker, partialMetrics), 'Utilization Verification');

  const repaidTracker: SupportFundTrackerRecord = {
    ...fundedLoanTracker,
    pipelineStage: 'Utilization Verification',
    loanRepayments: [
      {
        id: 'REP-1',
        date: '2026-10-15',
        amount: 5000,
        channel: 'MTN MoMo',
        receiptNo: 'RV-1001',
        recordedBy: 'Finance Officer',
      },
    ],
  };
  const repaidMetrics = computeSupportTrackerMetrics(repaidTracker);
  assert.equal(deriveSupportStageFromTracker(repaidTracker, repaidMetrics), 'Active Tracking');

  // Community Project Request auto-advance
  const partialReqTracker: SupportFundTrackerRecord = {
    id: 'TRK-REQ-077',
    sourceKind: 'Request',
    sourceId: 'REQ-077',
    category: 'Community Request',
    title: 'Chawama Ward 4 Solar Water Kiosk',
    beneficiaryName: 'Bwalya Tembo',
    constituency: 'Chawama',
    sourceStatus: 'Approved',
    pipelineStage: 'Funding & Treasury Release',
    approvedAmount: 640000,
    disbursedAmount: 160000,
    repaymentTermMonths: 0,
    gracePeriodMonths: 0,
    utilizationItems: [
      {
        id: 'UTL-R1',
        date: '2026-09-18',
        category: 'Civil Materials & Labour',
        description: 'Borehole casing & solar pump deposit',
        supplierName: 'Kafue Hydro',
        receiptNo: 'INV-202',
        amount: 80000,
        verified: true,
      },
    ],
    loanRepayments: [],
    updatedAt: '2026-09-18',
  };
  assert.equal(
    deriveRequestStageFromTracker(partialReqTracker, computeSupportTrackerMetrics(partialReqTracker)),
    'Site Mobilization & Tracking'
  );

  const fullReqTracker: SupportFundTrackerRecord = {
    ...partialReqTracker,
    pipelineStage: 'Site Mobilization & Tracking',
    utilizationItems: [
      ...partialReqTracker.utilizationItems,
      {
        id: 'UTL-R2',
        date: '2026-09-25',
        category: 'Civil Materials & Labour',
        description: 'Tank stand & piping completion',
        supplierName: 'Kafue Hydro',
        receiptNo: 'INV-209',
        amount: 80000,
        verified: true,
      },
    ],
  };
  assert.equal(
    deriveRequestStageFromTracker(fullReqTracker, computeSupportTrackerMetrics(fullReqTracker)),
    'Live in Public Registry'
  );
});

test('Bi-directional reverse mappers and rank-aware cascade merges supersede stale earlier-stage Firestore docs', () => {
  assert.equal(mapAppraisalStageToApplicationStage('CDFC Approved'), 'CDFC & PLGO Approval');
  assert.equal(mapAppraisalStageToRequestStage('PLGO Ratified'), 'PLGO Ratification & Procurement');
  assert.equal(mapWorkflowTierToApplicationStage('Finance Menu', 85), 'Utilization Verification');
  assert.equal(mapWorkflowTierToRequestStage('Finance Menu', 100), 'Live in Public Registry');
  assert.equal(mapBursaryStatusToApplicationStage('Completed'), 'Active Tracking');
  assert.equal(mapRequisitionStatusToApplicationStage('Paid'), 'Funding Released');
  assert.equal(mapRequisitionStatusToRequestStage('CDFC Approved'), 'PLGO Ratification & Procurement');

  const liveReq: ProjectRequest = {
    ...SAMPLE_REQ,
    status: 'Approved',
    pipelineStage: 'Live in Public Registry',
    stageUpdatedAt: '2026-09-20',
  };
  const fundedApp: Application = {
    ...SAMPLE_LOAN_APP,
    status: 'Approved',
    pipelineStage: 'Funding Released',
    stageUpdatedAt: '2026-09-18',
  };
  const bursaryApp: Application = {
    ...SAMPLE_LOAN_APP,
    id: 'APP-BUR-1',
    category: 'Bursary',
    institution: 'Kitwe VTC',
    levelOfStudy: 'TEVETA / Trades Skills Training',
    status: 'Approved',
    pipelineStage: 'Active Tracking',
    stageUpdatedAt: '2026-09-22',
  };

  // Stale Stage 1 saved docs must be superseded when parent records advance
  const staleAppraisal: AppraisalRecord = {
    id: 'APR-REQ-077',
    targetType: 'Request',
    targetId: 'REQ-077',
    targetTitle: SAMPLE_REQ.name,
    component: 'Community Projects',
    constituency: 'Chawama',
    wardName: 'Ward 1',
    stage: 'WDC Intake',
    appraisalType: 'Desk Appraisal',
    appraisedBy: 'Clerk',
    roleLevel: 'WDC',
    docsVerified: false,
    siteVerified: false,
    estimatedCost: 640000,
    remarks: 'Old intake record',
    date: '2026-09-02',
  };
  const mergedAppraisals = mergeSystematicAppraisals([staleAppraisal], [], [fundedApp], [liveReq], CONSTITUENCIES);
  assert.equal(mergedAppraisals.find((a) => a.id === 'APR-REQ-077')?.stage, 'Disbursed');

  const staleWorkflow: IcdfmisProcessWorkflowRecord = {
    id: 'WFL-REQ-077',
    referenceId: 'REQ-077',
    title: SAMPLE_REQ.name,
    stream: 'Projects',
    constituency: 'Chawama',
    district: 'Lusaka',
    wardName: 'Ward 1',
    currentTier: 'WDC Menu',
    progressPct: 17,
    dataEntryOfficer: 'Clerk',
    remarks: 'Stale tier',
    lastActionDate: '2026-09-02',
  };
  const mergedWorkflows = mergeSystematicWorkflows([staleWorkflow], [], [fundedApp], [liveReq], CONSTITUENCIES);
  assert.equal(mergedWorkflows.find((w) => w.id === 'WFL-REQ-077')?.currentTier, 'Finance Menu');
  assert.equal(mergedWorkflows.find((w) => w.id === 'WFL-REQ-077')?.progressPct, 100);

  const staleReqRec: IcdfmisRequisitionRecord = {
    id: 'REQ-SEP-APP-099',
    reqNo: 'SEP-APP-099',
    stream: 'REQUISITIONS-SEP',
    accountType: 'Empowerment Loan & Revolving Fund',
    title: 'Stale',
    supplierName: 'Chanda Dairy Coop',
    constituency: 'Lusaka Central',
    amount: 90000,
    purpose: 'Stale',
    status: 'CDFC Approved',
    date: '2026-09-05',
    createdBy: 'Clerk',
  };
  const mergedReqs = mergeSystematicRequisitions([staleReqRec], [], [fundedApp], [liveReq], CONSTITUENCIES);
  assert.equal(mergedReqs.find((r) => r.id === 'REQ-SEP-APP-099')?.status, 'Paid');

  const staleBursary: IcdfmisBursaryScheduleRecord = {
    id: 'BUR-APP-BUR-1',
    stream: 'Skills Development Bursary',
    learnerName: 'Chanda Mulenga',
    nrcOrStudentId: '334455/10/1',
    institution: 'Kitwe VTC',
    constituency: 'Lusaka Central',
    wardName: 'Ward 1',
    academicTerm: '2026 Term 2',
    tuitionFee: 63000,
    boardingOrToolsFee: 27000,
    status: 'WDC Shortlisted',
    date: '2026-09-01',
  };
  const mergedBursaries = mergeSystematicBursaries([staleBursary], [], [bursaryApp], CONSTITUENCIES);
  assert.equal(mergedBursaries.find((b) => b.id === 'BUR-APP-BUR-1')?.status, 'Completed');

  const staleVoucher: CashbookVoucherRecord = {
    id: 'PV-APP-099',
    entryKind: 'Payment Voucher',
    voucherNo: 'PV-2026-APP-099',
    accountType: 'Empowerment Loan & Revolving Fund',
    constituency: 'Lusaka Central',
    district: 'Lusaka',
    payeeOrSource: 'Chanda Dairy Coop',
    particulars: 'Pending voucher',
    amount: 90000,
    status: 'Pending CDFC',
    date: '2026-09-05',
    recordedBy: 'Clerk',
  };
  const mergedVouchers = mergeSystematicVouchers([staleVoucher], [fundedApp], [liveReq], CONSTITUENCIES);
  assert.equal(mergedVouchers.find((v) => v.id === 'PV-APP-099')?.status, 'Paid');
});

test('Stage 3 prepares Pending CDFC voucher without inflating disbursed Cashbook totals until Paid, and stage regression resets unverified disbursement', () => {
  const stage3App: Application = {
    ...SAMPLE_LOAN_APP,
    status: 'Approved',
    pipelineStage: 'Requisition & Voucher Prepared',
    stageUpdatedAt: '2026-09-08',
  };
  const stage3 = buildApplicationStageCascade(stage3App, CONSTITUENCIES);
  assert.equal(stage3.voucher?.id, 'PV-APP-099');
  assert.equal(stage3.voucher?.status, 'Pending CDFC');
  assert.equal(stage3.tracker.disbursedAmount, 0);

  const stage3Req: ProjectRequest = {
    ...SAMPLE_REQ,
    status: 'Approved',
    pipelineStage: 'PLGO Ratification & Procurement',
    stageUpdatedAt: '2026-09-08',
  };
  const stage3ReqCascade = buildRequestStageCascade(stage3Req, CONSTITUENCIES);
  assert.equal(stage3ReqCascade.voucher?.id, 'PV-REQ-077');
  assert.equal(stage3ReqCascade.voucher?.status, 'Pending CDFC');
  assert.equal(stage3ReqCascade.tracker.disbursedAmount, 0);

  // Prepared 'Pending CDFC' voucher must NOT count as disbursed in Cashbook Accounts until status === 'Paid'
  const preparedOnlyAccounts = deriveIcdfmisCashbookAccounts(
    CONSTITUENCIES,
    [],
    [{ ...SAMPLE_LOAN_APP, status: 'Pending', pipelineStage: 'Requisition & Voucher Prepared' }],
    [stage3.voucher!]
  );
  const loanAccountPrepared = preparedOnlyAccounts.find((a) => a.accountType === 'Empowerment Loan & Revolving Fund')!;
  assert.equal(loanAccountPrepared.vouchersDisbursed, 0);

  const paidAccounts = deriveIcdfmisCashbookAccounts(
    CONSTITUENCIES,
    [],
    [{ ...SAMPLE_LOAN_APP, status: 'Pending', pipelineStage: 'Requisition & Voucher Prepared' }],
    [{ ...stage3.voucher!, status: 'Paid' }]
  );
  const loanAccountPaid = paidAccounts.find((a) => a.accountType === 'Empowerment Loan & Revolving Fund')!;
  assert.equal(loanAccountPaid.vouchersDisbursed, 90000);

  // Regressing an unutilized Stage 4 tracker back to Stage 2 clears disbursedAmount & dates cleanly
  const staleReleasedTracker: SupportFundTrackerRecord = {
    ...stage3.tracker,
    disbursedAmount: 90000,
    disbursementDate: '2026-09-10',
    repaymentStartDate: '2026-12-10',
    utilizationItems: [],
    loanRepayments: [],
  };
  const regressed = buildApplicationStageCascade(
    { ...SAMPLE_LOAN_APP, status: 'Under Review', pipelineStage: 'CDFC & PLGO Approval' },
    CONSTITUENCIES,
    staleReleasedTracker
  );
  assert.equal(regressed.tracker.disbursedAmount, 0);
  assert.equal(regressed.tracker.disbursementDate, undefined);
  assert.equal(regressed.tracker.repaymentStartDate, undefined);

  assert.equal(mapVoucherStatusToApplicationStage('Paid'), 'Funding Released');
  assert.equal(mapVoucherStatusToApplicationStage('LA Approved'), 'Requisition & Voucher Prepared');
  assert.equal(mapVoucherStatusToRequestStage('Paid'), 'Funding & Treasury Release');
  assert.equal(mapVoucherStatusToRequestStage('Audit Verified'), 'PLGO Ratification & Procurement');
});

test('Tombstone deletedIds prevent deleted seeded defaults and cascaded records from respawning across snapshots', () => {
  const bursaryApp: Application = {
    ...SAMPLE_LOAN_APP,
    id: 'APP-BUR-DEL',
    category: 'Bursary',
    institution: 'Kabwe Trades',
    status: 'Approved',
    pipelineStage: 'CDFC & PLGO Approval',
  };

  const defaults = buildDefaultBursarySchedules([bursaryApp]);
  const deletedDefaultId = defaults[0]?.id;
  assert.ok(deletedDefaultId, 'Expected seeded default bursary schedule');

  const withoutDeleted = mergeSystematicBursaries(
    [],
    defaults,
    [bursaryApp],
    CONSTITUENCIES,
    new Set([deletedDefaultId, 'BUR-APP-BUR-DEL'])
  );
  assert.equal(withoutDeleted.some((b) => b.id === deletedDefaultId), false);
  assert.equal(withoutDeleted.some((b) => b.id === 'BUR-APP-BUR-DEL'), false);

  const reqApproved: ProjectRequest = {
    ...SAMPLE_REQ,
    id: 'REQ-DEL-1',
    status: 'Approved',
    pipelineStage: 'Funding & Treasury Release',
  };
  const contractDefaults = buildDefaultContractsFromProjects([]);
  const mergedContracts = mergeSystematicContracts(
    [],
    contractDefaults,
    [reqApproved],
    CONSTITUENCIES,
    new Set(['CTR-PRJ-REQ-DEL-1'])
  );
  assert.equal(mergedContracts.some((c) => c.id === 'CTR-PRJ-REQ-DEL-1'), false);

  const mergedAppraisals = mergeSystematicAppraisals(
    [],
    buildDefaultAppraisals([], [bursaryApp], [reqApproved]),
    [bursaryApp],
    [reqApproved],
    CONSTITUENCIES,
    new Set(['APR-APP-BUR-DEL', 'APR-REQ-DEL-1'])
  );
  assert.equal(mergedAppraisals.some((a) => a.id === 'APR-APP-BUR-DEL'), false);
  assert.equal(mergedAppraisals.some((a) => a.id === 'APR-REQ-DEL-1'), false);

  const mergedReqs = mergeSystematicRequisitions(
    [],
    buildDefaultRequisitions([], [bursaryApp]),
    [bursaryApp],
    [reqApproved],
    CONSTITUENCIES,
    new Set(['REQ-SEP-APP-BUR-DEL', 'REQ-PRJ-REQ-DEL-1'])
  );
  assert.equal(mergedReqs.some((r) => r.id === 'REQ-SEP-APP-BUR-DEL'), false);
  assert.equal(mergedReqs.some((r) => r.id === 'REQ-PRJ-REQ-DEL-1'), false);

  const mergedTrackers = buildMergedSupportTrackers(
    [bursaryApp],
    [reqApproved],
    [],
    true,
    new Set(['TRK-APP-BUR-DEL', 'TRK-REQ-DEL-1'])
  );
  assert.equal(mergedTrackers.some((t) => t.id === 'TRK-APP-BUR-DEL'), false);
  assert.equal(mergedTrackers.some((t) => t.id === 'TRK-REQ-DEL-1'), false);

  assert.equal(mapBursaryStatusToApplicationStage('Voucher Queued'), 'Requisition & Voucher Prepared');
  assert.equal(mapBursaryStatusToApplicationStage('Deferred / Rejected'), 'Rejected / Deferred');
});

test('buildAdminProgressDispatch and formatAdminProgressToast summarize destination and next step', () => {
  const crossTabDispatch = buildAdminProgressDispatch({
    actionLabel: 'Bursary Schedule Verified',
    itemLabel: 'Mwansa Chola',
    fromTabId: 'bursary_schedules',
    destinationTabId: 'cashbook_vouchers',
    statusChange: 'CDFC Approved → Voucher Queued',
    whatIsNext: 'Complete 3-Gate Cashbook EFT settlement to pay institution directly.',
    focusTargetId: 'PV-BUR-001',
  });
  assert.equal(crossTabDispatch.fromTabLabel, 'Bursary Schedules');
  assert.equal(crossTabDispatch.destinationTabLabel, 'CDF Cashbook & Vouchers');
  assert.equal(crossTabDispatch.focusTargetId, 'PV-BUR-001');

  const toastMsg = formatAdminProgressToast(crossTabDispatch);
  assert.match(toastMsg, /Moved to CDF Cashbook & Vouchers/);
  assert.match(toastMsg, /Mwansa Chola/);
  assert.match(toastMsg, /3-Gate Cashbook EFT/);
});
