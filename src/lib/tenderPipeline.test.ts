import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TENDER_PIPELINE_STAGES,
  buildAutoTenderCode,
  buildTenderStageCascade,
  getNextTenderStage,
  mapTenderStageToStatus,
  mergeTenderContracts,
  mergeTenderProjects,
  mergeTenderRequisitions,
  mergeTenderSuppliers,
  mergeTenderVouchers,
  resolveTenderStage,
} from './tenderPipeline';
import { lookupCitizenSubmissions } from './statusTracker';
import { Announcement, ContractorTenderApplication, Project } from '../types';
import { ConstituencyInfo } from '../constituencies';

const CONSTITUENCIES: ConstituencyInfo[] = [
  {
    name: 'Kabwata',
    province: 'Lusaka',
    mp: 'Hon. Andrew Tayengwa',
    party: 'UPND',
    score: 85,
    allocated: 30400000,
  },
];

const SAMPLE_TENDER: Announcement = {
  id: 'ANN-T1',
  title: 'Construction of Kabwata Youth Skills Center',
  body: 'Open CDF civil works tender for NCC Grade 4+ contractors.',
  type: 'Tender',
  constituency: 'Kabwata',
  postedBy: 'Kabwata CDF Admin',
  date: '2026-10-01',
  tenderCode: 'CDF/KAB/2026/T001',
  tenderSector: 'Youth',
  tenderBudget: 950000,
  tenderClosingDate: '2026-10-30',
  tenderRequirements: 'NCC Grade 4+, valid ZRA TPIN & ZPPA Certificate',
  tenderStatus: 'Open',
};

const SAMPLE_BID: ContractorTenderApplication = {
  id: 'BID-001',
  tenderId: 'ANN-T1',
  tenderTitle: SAMPLE_TENDER.title,
  tenderCode: SAMPLE_TENDER.tenderCode,
  constituency: 'Kabwata',
  sector: 'Youth',
  companyName: 'Kabwata Civic Builders Ltd',
  contactPerson: 'MutaleMwamba',
  phone: '0977889900',
  email: 'tenders@kabwatabuilders.zm',
  tpin: '1004567890',
  nccGrade: 'NCC Grade 4',
  bankOrMobile: 'Zanaco Commercial',
  accountNumber: '001122334455',
  bidAmount: 910000,
  durationWeeks: 18,
  proposalSummary: 'Full turnkey construction of Youth Skills Center workshop and solar bay.',
  complianceConfirmed: true,
  submittedDate: '2026-10-05',
  status: 'Pending',
  pipelineStage: 'Bid Received & TPIN Screening',
};

test('Contractor tender pipeline steps deterministically across all 6 stages and generates auto tender codes', () => {
  assert.equal(buildAutoTenderCode('Kabwata', []), 'CDF/KAB/2026/T001');
  assert.equal(buildAutoTenderCode('Kabwata', [SAMPLE_TENDER]), 'CDF/KAB/2026/T002');

  let stage = resolveTenderStage(SAMPLE_BID);
  assert.equal(stage, TENDER_PIPELINE_STAGES[0]);

  const seen: string[] = [stage];
  while (true) {
    const next = getNextTenderStage(stage);
    if (!next) break;
    stage = next;
    seen.push(stage);
  }
  assert.deepEqual(seen, [...TENDER_PIPELINE_STAGES]);
  assert.equal(stage, 'Active Contract Delivery');
  assert.equal(mapTenderStageToStatus(stage), 'Awarded');
  assert.equal(mapTenderStageToStatus('WDC & Technical Evaluation'), 'Under Evaluation');
  assert.equal(mapTenderStageToStatus('Rejected / Disqualified'), 'Rejected');
});

test('Tender cascade automatically enrolls Supplier, Contract IPC, Requisition, Voucher, and Project upon Stage 4-6', () => {
  const stage1 = buildTenderStageCascade(SAMPLE_BID, SAMPLE_TENDER, CONSTITUENCIES, []);
  assert.equal(stage1.supplier, undefined);
  assert.equal(stage1.contract, undefined);
  assert.equal(stage1.workflow.currentTier, 'WDC Menu');

  const stage4Bid: ContractorTenderApplication = {
    ...SAMPLE_BID,
    status: 'Awarded',
    pipelineStage: 'PLGO Approval & Contract Award',
    stageUpdatedAt: '2026-10-12',
  };
  const stage4 = buildTenderStageCascade(stage4Bid, SAMPLE_TENDER, CONSTITUENCIES, []);
  assert.equal(stage4.supplier?.tpin, '1004567890');
  assert.equal(stage4.contract?.contractorName, 'Kabwata Civic Builders Ltd');
  assert.equal(stage4.contract?.ipcStatus, 'Draft');
  assert.equal(stage4.requisition?.stream, 'REQUISITIONS-PROJECTS');
  assert.equal(stage4.voucher, undefined);
  assert.equal(stage4.announcementAwardUpdate?.tenderStatus, 'Awarded');

  const stage6Bid: ContractorTenderApplication = {
    ...SAMPLE_BID,
    status: 'Awarded',
    pipelineStage: 'Active Contract Delivery',
    stageUpdatedAt: '2026-10-20',
  };
  const stage6 = buildTenderStageCascade(stage6Bid, SAMPLE_TENDER, CONSTITUENCIES, []);
  assert.equal(stage6.contract?.ipcStatus, 'LA Verified');
  assert.equal(stage6.contract?.ipcCertifiedGross, 182000);
  assert.equal(stage6.voucher?.amount, 182000);
  assert.ok(stage6.updatedProject);
  assert.equal(stage6.updatedProject?.contractor, 'Kabwata Civic Builders Ltd');
  assert.equal(stage6.updatedProject?.constituency, 'Kabwata');
  assert.equal(stage6.updatedProject?.budget, 910000);
  assert.equal(stage6.updatedProject?.spent, 182000);

  const mergedProjects = mergeTenderProjects([], [stage6Bid], [SAMPLE_TENDER], CONSTITUENCIES);
  assert.equal(mergedProjects.length, 1);
  assert.equal(mergedProjects[0].contractor, 'Kabwata Civic Builders Ltd');

  // If project already existed, contractor gets auto-assigned without duplicating
  const existingProject: Project = {
    id: 'PRJ-ANN-T1',
    name: SAMPLE_TENDER.title,
    constituency: 'Kabwata',
    province: 'Lusaka',
    sector: 'Youth',
    budget: 950000,
    spent: 0,
    pct: 0,
    status: 'planned',
    mp: 'Hon. Andrew Tayengwa',
  };
  const enriched = mergeTenderProjects([existingProject], [stage6Bid], [SAMPLE_TENDER], CONSTITUENCIES);
  assert.equal(enriched.length, 1);
  assert.equal(enriched[0].contractor, 'Kabwata Civic Builders Ltd');

  assert.equal(mergeTenderSuppliers([], [stage6Bid], [SAMPLE_TENDER], CONSTITUENCIES).length, 1);
  assert.equal(mergeTenderContracts([], [stage6Bid], [SAMPLE_TENDER], CONSTITUENCIES, []).length, 1);
  assert.equal(mergeTenderRequisitions([], [stage6Bid], [SAMPLE_TENDER], CONSTITUENCIES).length, 1);
  assert.equal(mergeTenderVouchers([], [stage6Bid], [SAMPLE_TENDER], CONSTITUENCIES).length, 1);

  const trackerHits = lookupCitizenSubmissions('1004567890', {
    applications: [],
    requests: [],
    reports: [],
    tenderBids: [stage6Bid],
  });
  assert.equal(trackerHits.length, 1);
  assert.equal(trackerHits[0].kind, 'tender');
  assert.equal(trackerHits[0].pipelineStage, 'Active Contract Delivery');
  assert.equal(trackerHits[0].steps.length, 6);
});
