import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultBursarySchedules,
  buildDefaultRequisitions,
  buildMergedSupportTrackers,
  computeSupportTrackerMetrics,
  maskNrcPublic,
  summarizeSupportTrackers,
} from './icdfmisTrackingEngine';
import { Application, ProjectRequest, SupportFundTrackerRecord } from '../types';

test('maskNrcPublic conceals sensitive leading NRC digits while keeping suffix identifiable', () => {
  assert.equal(maskNrcPublic('234561/10/1'), '****10/1');
  assert.equal(maskNrcPublic(''), 'Restricted');
});

test('computeSupportTrackerMetrics accurately tracks loan utilization and when funds start returning', () => {
  const loan: SupportFundTrackerRecord = {
    id: 'TRK-T1',
    sourceKind: 'Application',
    sourceId: 'APP-T1',
    category: 'Empowerment Loan',
    title: 'Ndola Bakery Coop',
    beneficiaryName: 'Mwila Banda',
    nrc: '112233/61/1',
    constituency: 'Ndola Central',
    sourceStatus: 'Approved',
    approvedAmount: 100000,
    disbursedAmount: 100000,
    disbursementDate: '2026-03-01',
    repaymentTermMonths: 20,
    gracePeriodMonths: 3,
    repaymentStartDate: '2026-06-01',
    utilizationItems: [
      {
        id: 'u1',
        date: '2026-03-10',
        category: 'Equipment & Tools',
        description: 'Deck baking oven',
        supplierName: 'Copperbelt Bakery Eqpt',
        receiptNo: 'INV-10',
        amount: 75000,
        verified: true,
      },
    ],
    loanRepayments: [
      {
        id: 'r1',
        date: '2026-06-05',
        amount: 5000,
        channel: 'MTN MoMo',
        receiptNo: 'RV-1',
        recordedBy: 'LA Finance',
      },
      {
        id: 'r2',
        date: '2026-07-05',
        amount: 10000,
        channel: 'Council Bank Deposit',
        receiptNo: 'RV-2',
        recordedBy: 'LA Finance',
      },
    ],
    updatedAt: '2026-07-05',
  };

  const metrics = computeSupportTrackerMetrics(loan, '2026-08-01');
  assert.equal(metrics.totalUtilized, 75000);
  assert.equal(metrics.unspentBalance, 25000);
  assert.equal(metrics.utilizationPct, 75);
  assert.equal(metrics.utilizationState, 'In Progress');
  assert.equal(metrics.monthlyInstallment, 5000);
  assert.equal(metrics.totalRepaid, 15000);
  assert.equal(metrics.outstandingLoanBalance, 85000);
  assert.equal(metrics.loanRecoveryPct, 15);
  assert.equal(metrics.repaymentStarted, true);
  assert.equal(metrics.firstRepaymentDate, '2026-06-05');
  assert.equal(metrics.lastRepaymentDate, '2026-07-05');
  assert.equal(metrics.loanRecoveryState, 'Repaying On Schedule');
});

test('computeSupportTrackerMetrics detects Grace Period, Overdue, and Fully Settled loan states', () => {
  const baseLoan: SupportFundTrackerRecord = {
    id: 'TRK-T2',
    sourceKind: 'Application',
    sourceId: 'APP-T2',
    category: 'Empowerment Loan',
    title: 'Kabwe Dairy Coop',
    beneficiaryName: 'Chanda Mulenga',
    constituency: 'Kabwe Central',
    sourceStatus: 'Approved',
    approvedAmount: 50000,
    disbursedAmount: 50000,
    disbursementDate: '2026-06-01',
    repaymentTermMonths: 10,
    gracePeriodMonths: 3,
    repaymentStartDate: '2026-09-01',
    utilizationItems: [],
    loanRepayments: [],
    updatedAt: '2026-06-01',
  };

  assert.equal(computeSupportTrackerMetrics(baseLoan, '2026-08-15').loanRecoveryState, 'Grace Period');
  assert.equal(computeSupportTrackerMetrics(baseLoan, '2026-09-15').loanRecoveryState, 'Overdue / Arrears');

  const settledLoan: SupportFundTrackerRecord = {
    ...baseLoan,
    loanRepayments: [
      {
        id: 'rep-full',
        date: '2026-09-10',
        amount: 50000,
        channel: 'Council Bank Deposit',
        receiptNo: 'RV-FULL',
        recordedBy: 'Admin',
      },
    ],
  };
  const settled = computeSupportTrackerMetrics(settledLoan, '2026-09-15');
  assert.equal(settled.outstandingLoanBalance, 0);
  assert.equal(settled.loanRecoveryPct, 100);
  assert.equal(settled.loanRecoveryState, 'Fully Settled');
});

test('buildMergedSupportTrackers merges live Applications and ProjectRequests cleanly', () => {
  const apps: Application[] = [
    {
      id: 'APP-901',
      category: 'Empowerment Loan',
      applicantName: 'Besa Tembo',
      nrc: '998877/10/1',
      contact: '0977001122',
      email: 'besa@example.zm',
      constituency: 'Mandevu',
      amount: '60000',
      purpose: 'Maize milling machine',
      businessName: 'Mandevu Milling Enterprise',
      loanRepaymentMonths: '12 Months',
      date: '2026-05-01',
      status: 'Approved',
    },
  ];
  const reqs: ProjectRequest[] = [
    {
      id: 'REQ-801',
      submitterName: 'Chisomo Zulu',
      submitterContact: '0966001122',
      constituency: 'Matero',
      sector: 'Water',
      name: 'Matero Market Borehole',
      cost: '150000',
      beneficiaries: '1200',
      desc: 'Clean drinking water kiosk',
      date: '2026-05-15',
      status: 'Approved',
    },
  ];

  const merged = buildMergedSupportTrackers(apps, reqs, [], false);
  assert.equal(merged.length, 2);
  const loanRow = merged.find((r) => r.sourceId === 'APP-901')!;
  assert.equal(loanRow.disbursedAmount, 60000);
  assert.equal(loanRow.repaymentTermMonths, 12);
  assert.equal(loanRow.repaymentStartDate, '2026-08-01');

  const kpis = summarizeSupportTrackers(merged.map((m) => computeSupportTrackerMetrics(m, '2026-07-01')));
  assert.equal(kpis.totalTrackedItems, 2);
  assert.equal(kpis.loanCount, 1);
  assert.equal(kpis.loanPrincipalDisbursed, 60000);
});

test('default GRZ iCDFMIS Requisitions and Bursary Schedules cover Primary, Secondary and Skills streams', () => {
  const bursaries = buildDefaultBursarySchedules([]);
  const streams = new Set(bursaries.map((b) => b.stream));
  assert.equal(streams.has('Primary Bursary'), true);
  assert.equal(streams.has('Secondary Boarding Bursary'), true);
  assert.equal(streams.has('Skills Development Bursary'), true);

  const reqs = buildDefaultRequisitions([], [
    {
      id: 'APP-B1',
      category: 'Bursary',
      applicantName: 'Lungu Mary',
      nrc: '123/10/1',
      contact: '0971111111',
      email: '',
      constituency: 'Kabwe Central',
      amount: '5000',
      purpose: 'Secondary boarding fees',
      institution: 'Kabwe High',
      levelOfStudy: 'Secondary School',
      date: '2026-04-01',
      status: 'Approved',
    },
  ]);
  assert.equal(reqs.some((r) => r.stream === 'REQUISITIONS-SEP' && r.accountType === 'Bursary Account'), true);
});
