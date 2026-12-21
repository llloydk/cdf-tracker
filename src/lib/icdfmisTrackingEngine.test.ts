import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultBursarySchedules,
  buildDefaultRequisitions,
  buildMergedSupportTrackers,
  computeSupportTrackerMetrics,
  filterSupportTrackerRows,
  maskNrcPublic,
  matchesSupportTrackerQuery,
  normalizeNrcDigits,
  normalizePhoneDigits,
  summarizeSupportTrackers,
} from './icdfmisTrackingEngine';
import { getRecordTrackingCode } from './trackingCode';
import { Application, ProjectRequest, SupportFundTrackerRecord } from '../types';

test('maskNrcPublic conceals sensitive leading NRC digits while keeping suffix identifiable', () => {
  assert.equal(maskNrcPublic('234561/10/1'), '****10/1');
  assert.equal(maskNrcPublic(''), 'Restricted');
});

test('normalizeNrcDigits and normalizePhoneDigits standardize Zambian NRCs and mobile numbers', () => {
  assert.equal(normalizeNrcDigits('234561/10/1'), '234561101');
  assert.equal(normalizePhoneDigits('+260 977-451-209'), '977451209');
  assert.equal(normalizePhoneDigits('0977451209'), '977451209');
  assert.equal(normalizePhoneDigits('260966318842'), '966318842');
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
    phone: '0977123456',
    email: 'mwila@ndolabakery.zm',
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

test('buildMergedSupportTrackers preserves all applicant NRC, phone, email & category fields and supports multi-field tracking', () => {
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
      businessSector: 'Agro-Processing',
      loanRepaymentMonths: '12 Months',
      loanCollateral: 'Mill Machine Chattel Charge',
      lat: -15.38,
      lng: 28.29,
      date: '2026-05-01',
      status: 'Approved',
    },
    {
      id: 'APP-902',
      category: 'Bursary',
      applicantName: 'Mutale Sichone',
      nrc: '551122/61/1',
      contact: '+260966554433',
      email: 'mutale.sichone@school.zm',
      constituency: 'Nkana',
      amount: '9500',
      purpose: 'TEVETA Electrical Engineering fees',
      institution: 'NORTEC Ndola',
      levelOfStudy: 'TEVETA / Trades Skills Training',
      guardianName: 'Joseph Sichone',
      date: '2026-05-10',
      status: 'Approved',
    },
  ];
  const reqs: ProjectRequest[] = [
    {
      id: 'REQ-801',
      submitterName: 'Chisomo Zulu',
      submitterContact: '0966001122',
      submitterEmail: 'chisomo.zulu@matero.zm',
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
  assert.equal(merged.length, 3);
  const loanRow = merged.find((r) => r.sourceId === 'APP-901')!;
  assert.equal(loanRow.disbursedAmount, 60000);
  assert.equal(loanRow.repaymentTermMonths, 12);
  assert.equal(loanRow.repaymentStartDate, '2026-08-01');
  assert.equal(loanRow.phone, '0977001122');
  assert.equal(loanRow.email, 'besa@example.zm');
  assert.equal(loanRow.loanCollateral, 'Mill Machine Chattel Charge');
  assert.equal(loanRow.lat, -15.38);

  const reqRow = merged.find((r) => r.sourceId === 'REQ-801')!;
  assert.equal(reqRow.phone, '0966001122');
  assert.equal(reqRow.email, 'chisomo.zulu@matero.zm');
  assert.equal(reqRow.projectSector, 'Water');
  assert.equal(reqRow.beneficiaries, '1200');
  assert.equal(reqRow.pipelineStage, 'PLGO Ratification & Procurement');
  assert.equal(reqRow.disbursedAmount, 0);

  const computed = merged.map((m) => computeSupportTrackerMetrics(m, '2026-07-01'));
  // Track by NRC without slashes
  assert.equal(filterSupportTrackerRows(computed, { nrcQuery: '998877101' }).length, 1);
  // Track by phone in international or local format
  assert.equal(filterSupportTrackerRows(computed, { phoneQuery: '+260 977 001 122' }).length, 1);
  assert.equal(filterSupportTrackerRows(computed, { phoneQuery: '0966554433' }).length, 1);
  // Track by email
  assert.equal(filterSupportTrackerRows(computed, { emailQuery: 'CHISOMO.ZULU@MATERO.ZM' }).length, 1);
  // Track by any applicant field (guardian name, collateral, institution)
  assert.equal(matchesSupportTrackerQuery(computed.find((c) => c.tracker.sourceId === 'APP-902')!, 'Joseph Sichone'), true);
  assert.equal(matchesSupportTrackerQuery(computed.find((c) => c.tracker.sourceId === 'APP-901')!, 'Chattel Charge'), true);
  // Track by full deterministic TRK-...-XXXX code, prefix TRK-..., raw ID, and pasted QR URL
  const reqComputed = computed.find((c) => c.tracker.sourceId === 'REQ-801')!;
  const fullReqCode = getRecordTrackingCode('REQ-801');
  assert.equal(matchesSupportTrackerQuery(reqComputed, fullReqCode), true);
  assert.equal(matchesSupportTrackerQuery(reqComputed, 'TRK-REQ-801'), true);
  assert.equal(
    matchesSupportTrackerQuery(
      reqComputed,
      `https://zambia-cdf-tracker.kabandal386.workers.dev/dashboard?track=${fullReqCode}`
    ),
    true
  );

  const kpis = summarizeSupportTrackers(computed);
  assert.equal(kpis.totalTrackedItems, 3);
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
