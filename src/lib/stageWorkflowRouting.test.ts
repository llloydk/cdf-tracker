import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStageNotificationSummary,
  computeAdminTabIncomingQueues,
  getStageRouteDescriptor,
} from './stageWorkflowRouting';
import { buildDecisionEmailCopy } from './emailService';
import { Application, ContractorTenderApplication, ProjectRequest } from '../types';

test('Support application stage routing guides through tabs until Funding Released lands and beyond', () => {
  const s1 = getStageRouteDescriptor('application', 'Intake & WDC Screening', 'Grant');
  assert.equal(s1.stageNumber, 1);
  assert.equal(s1.currentTab.tabId, 'support');
  assert.equal(s1.nextStage, 'CDFC & PLGO Approval');
  assert.equal(s1.nextTab?.tabId, 'wdc_appraisals');
  assert.equal(s1.isFundingLanded, false);
  assert.ok(s1.citizenIndication.includes('WDC & Appraisals'));
  assert.ok(s1.citizenIndication.includes('Funding Released'));

  const bursaryS2 = getStageRouteDescriptor('application', 'CDFC & PLGO Approval', 'Bursary');
  assert.equal(bursaryS2.currentTab.tabId, 'bursary_schedules');
  assert.equal(bursaryS2.nextTab?.tabId, 'requisitions_suppliers');

  const s3 = getStageRouteDescriptor('application', 'Requisition & Voucher Prepared', 'Empowerment Loan');
  assert.equal(s3.currentTab.tabId, 'requisitions_suppliers');
  assert.equal(s3.nextStage, 'Funding Released');
  assert.equal(s3.nextTab?.tabId, 'cashbook_vouchers');

  const s4 = getStageRouteDescriptor('application', 'Funding Released', 'Empowerment Loan');
  assert.equal(s4.isFundingReleasedExact, true);
  assert.equal(s4.isFundingLanded, true);
  assert.equal(s4.currentTab.tabId, 'cashbook_vouchers');
  assert.equal(s4.nextStage, 'Utilization Verification');
  assert.equal(s4.nextTab?.tabId, 'fund_loan_tracker');
  assert.ok(s4.citizenIndication.toLowerCase().includes('funding release has finally landed'));

  const s6 = getStageRouteDescriptor('application', 'Active Tracking', 'Empowerment Loan');
  assert.equal(s6.isFinalStage, true);
  assert.equal(s6.isFundingLanded, true);
  assert.equal(s6.nextStage, null);
});

test('Project Request routing tracks Citizen Requests -> WDC & Appraisals -> Requisitions -> Cashbook Funding Release -> Contracts -> Public Registry', () => {
  const s1 = getStageRouteDescriptor('request', 'WDC Intake & Desk Appraisal');
  assert.equal(s1.currentTab.tabId, 'requests');
  assert.equal(s1.nextStage, 'CDFC & Field Approval');
  assert.equal(s1.nextTab?.tabId, 'wdc_appraisals');
  assert.equal(s1.isFundingLanded, false);

  const s4 = getStageRouteDescriptor('request', 'Funding & Treasury Release');
  assert.equal(s4.isFundingReleasedExact, true);
  assert.equal(s4.isFundingLanded, true);
  assert.equal(s4.currentTab.tabId, 'cashbook_vouchers');
  assert.equal(s4.nextStage, 'Site Mobilization & Tracking');
  assert.equal(s4.nextTab?.tabId, 'contracts_ipc');

  const s6 = getStageRouteDescriptor('request', 'Live in Public Registry');
  assert.equal(s6.isFinalStage, true);
  assert.equal(s6.isFundingLanded, true);
});

test('computeAdminTabIncomingQueues routes active items to the right Admin tabs with scope filtering', () => {
  const applications: Application[] = [
    {
      id: 'APP-101',
      category: 'Grant',
      applicantName: 'Bwalya Coop',
      nrc: '111222/10/1',
      contact: '0977111222',
      email: 'bwalya@example.zm',
      constituency: 'Lusaka Central',
      amount: '25000',
      purpose: 'Tailoring cooperative workshop expansion.',
      date: '2026-10-01',
      status: 'Pending',
      pipelineStage: 'Intake & WDC Screening',
    },
    {
      id: 'APP-102',
      category: 'Bursary',
      applicantName: 'Mutale Chisenga',
      nrc: '222333/10/1',
      contact: '0966222333',
      email: 'mutale@example.zm',
      constituency: 'Matero',
      amount: '9500',
      purpose: 'Secondary boarding fees.',
      date: '2026-10-02',
      status: 'Under Review',
      pipelineStage: 'CDFC & PLGO Approval',
    },
    {
      id: 'APP-103',
      category: 'Empowerment Loan',
      applicantName: 'Chanda Dairy',
      nrc: '333444/10/1',
      contact: '0955333444',
      email: 'chanda@example.zm',
      constituency: 'Lusaka Central',
      amount: '80000',
      purpose: 'Cold storage expansion.',
      date: '2026-10-03',
      status: 'Approved',
      pipelineStage: 'Funding Released',
    },
  ];

  const requests: ProjectRequest[] = [
    {
      id: 'REQ-201',
      submitterName: 'Mary Mwansa',
      submitterContact: '0977000111',
      constituency: 'Lusaka Central',
      sector: 'Water',
      name: 'Ward 2 Borehole',
      cost: '320000',
      beneficiaries: '2500',
      desc: 'Clean drinking water borehole for Ward 2 clinic and school.',
      date: '2026-10-04',
      status: 'Approved',
      pipelineStage: 'PLGO Ratification & Procurement',
    },
    {
      id: 'REQ-202',
      submitterName: 'John Phiri',
      submitterContact: '0977000222',
      constituency: 'Lusaka Central',
      sector: 'Health',
      name: 'Completed Clinic Extension',
      cost: '900000',
      beneficiaries: '6000',
      desc: 'Completed clinic block already live.',
      date: '2026-10-01',
      status: 'Approved',
      pipelineStage: 'Live in Public Registry',
      linkedProjectId: 'PRJ-REQ-202',
    },
  ];

  const tenderBids: ContractorTenderApplication[] = [
    {
      id: 'BID-301',
      tenderId: 'ANN-1',
      tenderTitle: 'Lusaka Central Maternity Annex',
      constituency: 'Lusaka Central',
      companyName: 'ZamBuild Contractors',
      contactPerson: 'Peter Zulu',
      phone: '0977888999',
      email: 'bids@zambuild.zm',
      tpin: '1002003001',
      nccGrade: 'NCC Grade 4',
      bankOrMobile: 'Zanaco',
      accountNumber: '100020003',
      bidAmount: 780000,
      durationWeeks: 16,
      proposalSummary: 'Full civil works execution plan.',
      complianceConfirmed: true,
      submittedDate: '2026-10-05',
      status: 'Under Evaluation',
      pipelineStage: 'WDC & Technical Evaluation',
    },
  ];

  const allQueues = computeAdminTabIncomingQueues({ applications, requests, tenderBids });
  assert.equal(allQueues.counts.support, 1);
  assert.equal(allQueues.counts.bursary_schedules, 1);
  assert.equal(allQueues.counts.cashbook_vouchers, 1);
  assert.equal(allQueues.counts.requisitions_suppliers, 1);
  assert.equal(allQueues.counts.wdc_appraisals, 1);
  // Final-stage requests do not linger as pending action items
  assert.equal(allQueues.counts.projects, 0);

  const scoped = computeAdminTabIncomingQueues({
    applications,
    requests,
    tenderBids,
    constScope: 'Lusaka Central',
  });
  assert.equal(scoped.counts.bursary_schedules, 0);
  assert.equal(scoped.counts.support, 1);

  const summary = buildStageNotificationSummary({
    kind: 'application',
    refId: 'APP-101',
    itemTitle: 'Bwalya Coop',
    targetStage: 'Funding Released',
    appCategory: 'Grant',
  });
  assert.equal(summary.route.isFundingReleasedExact, true);
  assert.ok(summary.toastMessage.includes('Funding released'));
  assert.ok(summary.toastMessage.includes('Fund & Loan Tracking'));
});

test('fundReleaseInfo clearly specifies CDF Sub-Account, disbursement channel, and 4-gate treasury sign-off across lifecycles', () => {
  const loanS1 = getStageRouteDescriptor('application', 'Intake & WDC Screening', 'Empowerment Loan');
  assert.equal(loanS1.fundReleaseInfo.cdfAccountType, 'Empowerment Loan & Revolving Fund');
  assert.equal(loanS1.fundReleaseInfo.phase, 'pre_release');
  assert.equal(loanS1.fundReleaseInfo.stepsToRelease, 3);
  assert.equal(loanS1.fundReleaseInfo.gates.length, 4);
  assert.ok(loanS1.fundReleaseInfo.disbursementChannel.includes('3-mo statutory grace period'));

  const bursaryS3 = getStageRouteDescriptor('application', 'Requisition & Voucher Prepared', 'Bursary');
  assert.equal(bursaryS3.fundReleaseInfo.cdfAccountType, 'Bursary Account');
  assert.equal(bursaryS3.fundReleaseInfo.phase, 'at_release_desk');
  assert.equal(bursaryS3.fundReleaseInfo.stepsToRelease, 1);
  assert.equal(bursaryS3.fundReleaseInfo.gates[2].active, true);

  const reqS4 = getStageRouteDescriptor('request', 'Funding & Treasury Release');
  assert.equal(reqS4.fundReleaseInfo.cdfAccountType, 'Community Projects Account');
  assert.equal(reqS4.fundReleaseInfo.phase, 'released');
  assert.equal(reqS4.fundReleaseInfo.stepsToRelease, 0);
  assert.equal(reqS4.fundReleaseInfo.gates[2].done, true);

  const tenderS4 = getStageRouteDescriptor('tender', 'PLGO Approval & Contract Award');
  assert.equal(tenderS4.fundReleaseInfo.cdfAccountType, 'Community Projects Account');
  assert.equal(tenderS4.fundReleaseInfo.phase, 'at_release_desk');
  assert.equal(tenderS4.fundReleaseInfo.voucherRefPrefix, 'PV-TND-');

  const tenderS5 = getStageRouteDescriptor('tender', 'Mobilization & IPC Tracking');
  assert.equal(tenderS5.fundReleaseInfo.phase, 'released');
  assert.equal(tenderS5.fundReleaseInfo.stepsToRelease, 0);
});

test('buildDecisionEmailCopy produces clear Approved/Rejected intake decision emails with custom note and responsible department', () => {
  const approvedReq = buildDecisionEmailCopy({
    toName: 'Mary Mwansa',
    refId: 'REQ-901',
    itemLabel: 'Ward 4 Borehole',
    status: 'Approved',
    kind: 'request',
    pipelineStage: 'CDFC & Field Approval',
    nextStage: 'PLGO Ratification & Procurement',
    nextAdminTab: 'WDC & Appraisals',
    adminNote: 'Forwarded for technical BOQ verification.',
    isIntakeDecision: true,
  });
  assert.ok(approvedReq.headline.includes('APPROVED'));
  assert.ok(approvedReq.fullMessage.includes('Responsible Department: WDC & Appraisals'));
  assert.ok(approvedReq.fullMessage.includes('Admin Decision Note: Forwarded for technical BOQ verification.'));

  const rejectedApp = buildDecisionEmailCopy({
    toName: 'Chanda Dairy',
    refId: 'APP-902',
    itemLabel: 'Cold Storage Expansion',
    status: 'Rejected',
    kind: 'application',
    category: 'Empowerment Loan',
    pipelineStage: 'Rejected / Deferred',
    adminNote: 'Missing cooperative registration certificate.',
    isIntakeDecision: true,
  });
  assert.ok(rejectedApp.headline.includes('REJECTED'));
  assert.ok(rejectedApp.fullMessage.includes('Admin Decision Note: Missing cooperative registration certificate.'));
  assert.ok(!rejectedApp.fullMessage.includes('Responsible Department:'));
});


