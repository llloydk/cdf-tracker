import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROJECT_PIPELINE_STAGES,
  SUPPORT_PIPELINE_STAGES,
  buildApplicationStageCascade,
  buildPromotedProjectId,
  buildRequestStageCascade,
  deriveProjectFromRequest,
  getNextApplicationStage,
  getNextRequestStage,
  mapApplicationStageToStatus,
  mapRequestStageToStatus,
  mergePromotedRequestProjects,
  mergeSystematicAppraisals,
  mergeSystematicWorkflows,
  normalizeProjectSector,
  resolveApplicationStage,
  resolveRequestStage,
} from './systematicPipeline';
import { getSubmissionTimelineSteps, lookupCitizenSubmissions } from './statusTracker';
import { buildMergedSupportTrackers } from './icdfmisTrackingEngine';
import { Application, Project, ProjectRequest } from '../types';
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
