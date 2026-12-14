import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CDF_INSTITUTIONAL_ROLES,
  buildQuarterlyTrancheReceipts,
  computeMacroTreasurySplit,
  computePlgoSlaStatus,
  computeSubsidizedLoanEstimate,
  evaluateApplicationMlgrdCompliance,
  evaluateTenderBidCompliance,
} from './mlgrdWorkflowRules';
import { computeStatutoryCompliance } from './statutoryCompliance';
import { Application } from '../types';

test('CDF_INSTITUTIONAL_ROLES lists all 6 Zambian MLGRD institutional actors', () => {
  assert.equal(CDF_INSTITUTIONAL_ROLES.length, 6);
  const ids = CDF_INSTITUTIONAL_ROLES.map((r) => r.id);
  assert.deepEqual(ids, [
    'applicant_citizen_contractor',
    'wdc',
    'technical_appraisal',
    'cdfc',
    'plgo',
    'local_authority',
  ]);
});

test('computeMacroTreasurySplit computes exact 60% (incl. 5% Disaster) / 20% (40% Grants, 60% Loans) / 20% Bursaries split', () => {
  const split = computeMacroTreasurySplit(36_100_000);
  assert.equal(split.annualAllocation, 36_100_000);
  assert.equal(split.quarterlyTrancheAmount, 9_025_000);
  assert.equal(split.communityProjectsTotal, 21_660_000); // 60%
  assert.equal(split.disasterContingencyAmount, 1_805_000); // 5% of total CDF inside 60%
  assert.equal(split.coreProjectsAmount, 19_855_000); // 55%
  assert.equal(split.empowermentTotal, 7_220_000); // 20%
  assert.equal(split.empowermentGrantsAmount, 2_888_000); // 40% of 20%
  assert.equal(split.empowermentLoansAmount, 4_332_000); // 60% of 20%
  assert.equal(split.bursariesTotal, 7_220_000); // 20%
  assert.equal(
    split.coreProjectsAmount +
      split.disasterContingencyAmount +
      split.empowermentGrantsAmount +
      split.empowermentLoansAmount +
      split.bursariesTotal,
    36_100_000
  );

  const receipts = buildQuarterlyTrancheReceipts({
    constituency: 'Lusaka Central',
    province: 'Lusaka',
    quarter: 'Q1',
    fiscalYear: 2026,
    annualAllocation: 36_100_000,
    recordedBy: 'Town Clerk Banda',
    dateIso: '2026-04-02',
  });
  assert.equal(receipts.length, 5);
  assert.ok(receipts.every((r) => r.entryKind === 'Cashbook Receipt' && r.status === 'Paid'));
  const trancheTotal = receipts.reduce((s, r) => s + r.amount, 0);
  assert.equal(trancheTotal, 9_025_000);
});

test('computePlgoSlaStatus tracks 14 working days accurately (excluding weekends)', () => {
  const notPlgo = computePlgoSlaStatus('CDFC & Field Approval', '2026-10-01', '2026-10-10');
  assert.equal(notPlgo.applicable, false);
  assert.equal(notPlgo.status, 'Not At PLGO');

  // Mon 2026-10-05 -> Thu 2026-10-08 = 3 working days elapsed (11 remaining -> On Track)
  const onTrack = computePlgoSlaStatus('PLGO Ratification & Procurement', '2026-10-05', '2026-10-08');
  assert.equal(onTrack.applicable, true);
  assert.equal(onTrack.elapsedWorkingDays, 3);
  assert.equal(onTrack.remainingWorkingDays, 11);
  assert.equal(onTrack.status, 'On Track');

  // Mon 2026-10-05 -> Tue 2026-10-20 = 11 working days elapsed (3 remaining -> Due Soon)
  const dueSoon = computePlgoSlaStatus('PLGO Approval & Contract Award', '2026-10-05', '2026-10-20');
  assert.equal(dueSoon.elapsedWorkingDays, 11);
  assert.equal(dueSoon.remainingWorkingDays, 3);
  assert.equal(dueSoon.status, 'Due Soon');

  // Mon 2026-10-05 -> Tue 2026-10-27 = 16 working days elapsed (-2 remaining -> Overdue)
  const overdue = computePlgoSlaStatus('CDFC & PLGO Approval', '2026-10-05', '2026-10-27');
  assert.equal(overdue.elapsedWorkingDays, 16);
  assert.equal(overdue.remainingWorkingDays, -2);
  assert.equal(overdue.status, 'Overdue');
});

test('evaluateTenderBidCompliance checks 5 statutory compliance docs and awards +15 Local Preference bonus', () => {
  const localBid = evaluateTenderBidCompliance(
    {
      constituency: 'Kabwata',
      contractorHomeConstituency: 'Kabwata',
      tpin: '1004567890',
      nccGrade: 'NCC Grade 4',
      complianceConfirmed: true,
      pacraRegNo: '120200011223',
      zppaRegNo: 'ZPPA-2026-441',
      zraTaxClearanceRef: 'ZRA-TC-9981',
      workersCompCertNo: 'WCFCB-2026-19',
      bidAmount: 950_000,
    },
    950_000
  );
  assert.equal(localBid.docsVerifiedCount, 5);
  assert.equal(localBid.isLocalPreferenceEligible, true);
  assert.equal(localBid.localPreferenceBonusPts, 15);
  assert.equal(localBid.compositeScore, 100);

  const outsideBid = evaluateTenderBidCompliance(
    {
      constituency: 'Kabwata',
      contractorHomeConstituency: 'Ndola Central',
      tpin: '1009998887',
      nccGrade: 'NCC Grade 4',
      complianceConfirmed: false,
      pacraRegNo: '120200099999',
      zraTaxClearanceRef: 'ZRA-TC-1100',
      bidAmount: 950_000,
    },
    950_000
  );
  assert.equal(outsideBid.isLocalPreferenceEligible, false);
  assert.equal(outsideBid.localPreferenceBonusPts, 0);
  assert.equal(outsideBid.docsVerifiedCount, 3); // PACRA, ZRA, NCC
});

test('computeSubsidizedLoanEstimate and evaluateApplicationMlgrdCompliance enforce ~5% loan terms, K40k grant check & zero-cash bursary', () => {
  const loan = computeSubsidizedLoanEstimate(120_000, 24);
  assert.equal(loan.annualInterestPct, 5);
  assert.equal(loan.gracePeriodMonths, 3);
  assert.equal(loan.totalInterest, 12_000);
  assert.equal(loan.totalPayable, 132_000);
  assert.equal(loan.monthlyInstallmentAfterGrace, 5_500);

  const grantWarning = evaluateApplicationMlgrdCompliance({
    category: 'Grant',
    amount: '55000',
    nrc: '112233/10/1',
    residencyMonths: 4,
    groupMemberCount: 7,
  });
  assert.equal(grantWarning.warnings.length, 3);

  const bursaryCheck = evaluateApplicationMlgrdCompliance({
    category: 'Bursary',
    amount: '14000',
    nrc: '445566/10/1',
    institution: 'Nortec Technical College',
    residencyMonths: 24,
    acceptanceLetterRef: 'NRTC-2026-089',
  });
  assert.equal(bursaryCheck.warnings.length, 0);
  assert.match(bursaryCheck.highlights[0], /Zero Cash Policy/i);
});

test('statutoryCompliance includes Empowerment Loan in 20% Empowerment pillar and tracks 40/60 sub-split', () => {
  const apps: Application[] = [
    {
      id: 'A-G',
      category: 'Grant',
      applicantName: 'Co-op Grant',
      nrc: '111111/10/1',
      contact: '0977000111',
      email: 'g@example.zm',
      constituency: 'Kafue',
      amount: '40000',
      purpose: 'Poultry equipment',
      date: '2026-10-01',
      status: 'Approved',
    },
    {
      id: 'A-L',
      category: 'Empowerment Loan',
      applicantName: 'SME Loan',
      nrc: '222222/10/1',
      contact: '0977000222',
      email: 'l@example.zm',
      constituency: 'Kafue',
      amount: '60000',
      purpose: 'Maize milling machine',
      date: '2026-10-01',
      status: 'Approved',
    },
  ];

  const report = computeStatutoryCompliance('Kafue', 1_000_000, [], apps);
  assert.equal(report.disasterReserveTargetAmount, 50_000);
  assert.equal(report.pillars[1].committedAmount, 100_000);
  assert.equal(report.empowermentSubSplit.grantsCommittedAmount, 40_000);
  assert.equal(report.empowermentSubSplit.loansCommittedAmount, 60_000);
  assert.equal(report.empowermentSubSplit.grantsTargetAmount, 80_000);
  assert.equal(report.empowermentSubSplit.loansTargetAmount, 120_000);
});
