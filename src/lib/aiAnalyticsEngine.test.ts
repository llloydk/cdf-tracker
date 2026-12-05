import test from 'node:test';
import assert from 'node:assert/strict';
import { ConstituencyInfo } from '../constituencies';
import { Application, Project, ProjectRequest, Report } from '../types';
import { calculateDashboardSummary } from './cdfCalculations';
import {
  answerChatDeterministically,
  buildAnalyticsTableCsv,
  buildVerifiedAnalyticsReport,
  computePortfolioBreakdowns,
  evaluateApplicationDeterministic,
  evaluateRequestDeterministic,
  runDeterministicAnomalyScan,
} from './aiAnalyticsEngine';

const sampleConstituencies: ConstituencyInfo[] = [
  { name: 'Matero', province: 'Lusaka', mp: 'Hon. Miles Sampa', party: 'PF', score: 70, allocated: 30_400_000 },
  { name: 'Choma Central', province: 'Southern', mp: 'Hon. Cornelius Mweetwa', party: 'UPND', score: 85, allocated: 30_400_000 },
  { name: 'Bangweulu', province: 'Luapula', mp: 'Hon. Anthony Kasandwe', party: 'PF', score: 40, allocated: 30_400_000 },
];

const sampleProjects: Project[] = [
  {
    id: 'P001',
    name: 'Matero Classroom Block',
    constituency: 'Matero',
    province: 'Lusaka',
    sector: 'Education',
    budget: 1_000_000,
    spent: 600_000,
    pct: 60,
    status: 'ongoing',
    mp: 'Hon. Old Name',
    transparencyPct: 50,
  },
  {
    id: 'P002',
    name: 'Choma Rural Health Post',
    constituency: 'Choma Central',
    province: 'Southern',
    sector: 'Health',
    budget: 800_000,
    spent: 800_000,
    pct: 100,
    status: 'complete',
    mp: 'Hon. Cornelius Mweetwa',
    transparencyPct: 85,
  },
  {
    id: 'P003',
    name: 'Bangweulu Feeder Road',
    constituency: 'Bangweulu',
    province: 'Luapula',
    sector: 'Roads',
    budget: 2_000_000,
    spent: 2_200_000,
    pct: 100,
    status: 'stalled',
    mp: 'Hon. Anthony Kasandwe',
    transparencyPct: 20,
    flagged: true,
  },
];

const sampleReports: Report[] = [
  {
    id: 'RPT-001',
    constituency: 'Bangweulu',
    type: 'Over-Budget / Stalled',
    proj: 'Bangweulu Feeder Road',
    amount: '2200000',
    contact: 'Anonymous',
    desc: 'Road works stalled after full payout',
    date: '2026-10-10',
    status: 'Escalated to ACC',
    acc: true,
  },
];

const sampleRequests: ProjectRequest[] = [
  {
    id: 'REQ-001',
    submitterName: 'Mwansa',
    submitterContact: '0977000000',
    constituency: 'Matero',
    sector: 'Water',
    name: 'Ward 24 Borehole',
    cost: '450000',
    beneficiaries: '1500',
    desc: 'Clean water access',
    date: '2026-10-12',
    status: 'Pending',
    votes: 18,
  },
];

const sampleApplications: Application[] = [
  {
    id: 'APP-001',
    category: 'Grant',
    applicantName: 'Chanda Mulenga',
    nrc: '123456/10/1',
    contact: '0977000001',
    email: 'chanda1@example.zm',
    constituency: 'Matero',
    amount: '25000',
    purpose: 'Tailoring cooperative',
    status: 'Pending',
    date: '2026-10-11',
  },
  {
    id: 'APP-002',
    category: 'Grant',
    applicantName: 'Chanda M.',
    nrc: '123456/10/1',
    contact: '0977000002',
    email: 'chanda2@example.zm',
    constituency: 'Matero',
    amount: '30000',
    purpose: 'Poultry cooperative',
    status: 'Pending',
    date: '2026-10-12',
  },
];

function makeScope() {
  const summary = calculateDashboardSummary(
    sampleConstituencies,
    sampleProjects,
    sampleReports,
    sampleRequests,
    sampleApplications
  );
  return {
    projects: sampleProjects,
    constituencies: sampleConstituencies,
    reports: sampleReports,
    requests: sampleRequests,
    applications: sampleApplications,
    summary,
  };
}

test('computePortfolioBreakdowns sums reconcile 1:1 with calculateDashboardSummary across provinces and sectors', () => {
  const scope = makeScope();
  const breakdowns = computePortfolioBreakdowns(scope);

  const provBudgetSum = breakdowns.provinces.reduce((s, p) => s + p.budget, 0);
  const provSpentSum = breakdowns.provinces.reduce((s, p) => s + p.spent, 0);
  const sectorBudgetSum = breakdowns.sectors.reduce((s, sec) => s + sec.budget, 0);
  const sectorSpentSum = breakdowns.sectors.reduce((s, sec) => s + sec.spent, 0);

  assert.equal(provBudgetSum, scope.summary.totalProjectBudget);
  assert.equal(provSpentSum, scope.summary.totalDisbursed);
  assert.equal(sectorBudgetSum, scope.summary.totalProjectBudget);
  assert.equal(sectorSpentSum, scope.summary.totalDisbursed);
  assert.equal(breakdowns.enrichedProjects[0].resolvedMp, 'Hon. Miles Sampa');
});

test('buildVerifiedAnalyticsReport produces accurate table, ranking, audit, and CSV output matching query intent', () => {
  const scope = makeScope();

  const provTable = buildVerifiedAnalyticsReport('Compare all 10 provinces by disbursement and stalled count', 'auto', scope);
  assert.equal(provTable.resolvedFormat, 'table');
  assert.equal(provTable.datasetSubject, 'provinces');
  assert.equal(provTable.rows.length, 3);
  assert.equal(provTable.totalsRow?.budget, 3_800_000);
  assert.equal(provTable.totalsRow?.spent, 3_600_000);

  const csv = buildAnalyticsTableCsv(provTable);
  assert.ok(csv.includes('Province,Constituencies,Projects'));
  assert.ok(csv.includes('Luapula'));

  const topConst = buildVerifiedAnalyticsReport('Rank top 2 constituencies by transparency', 'auto', scope);
  assert.equal(topConst.resolvedFormat, 'ranking');
  assert.equal(topConst.datasetSubject, 'constituencies');
  assert.equal(topConst.rows.length, 2);
  assert.equal(topConst.rows[0].name, 'Choma Central');

  const stalledAudit = buildVerifiedAnalyticsReport('Show stalled projects audit', 'audit', scope);
  assert.equal(stalledAudit.resolvedFormat, 'audit');
  assert.equal(stalledAudit.rows.length, 1);
  assert.equal(stalledAudit.rows[0].id, 'P003');
});

test('runDeterministicAnomalyScan identifies duplicate NRCs, over-budget spend, stalled funded projects, and ACC reports', () => {
  const scope = makeScope();
  const anomalies = runDeterministicAnomalyScan(scope);

  assert.ok(anomalies.some((a) => a.category === 'Duplicate Beneficiary NRC' && a.severity === 'critical'));
  assert.ok(anomalies.some((a) => a.category === 'Over-Budget Disbursement' && a.itemLabel.includes('P003')));
  assert.ok(anomalies.some((a) => a.category === 'ACC Whistleblower Escalation'));
  assert.ok(anomalies.some((a) => a.category === 'Stalled Funded Project'));
});

test('deterministic request, application, and chat evaluators return grounded live metrics', () => {
  const scope = makeScope();
  const reqEval = evaluateRequestDeterministic(sampleRequests[0], sampleProjects, sampleConstituencies);
  assert.ok(reqEval.includes('ELIGIBLE'));
  assert.ok(reqEval.includes('LOW RISK'));
  assert.ok(reqEval.includes('18 support vote(s)'));

  const appEval = evaluateApplicationDeterministic(sampleApplications[0], sampleApplications, sampleConstituencies);
  assert.ok(appEval.includes('ALERT (1 CONFLICT)'));
  assert.ok(appEval.includes('APP-002'));

  const chatProj = answerChatDeterministically('What is the status of P001?', scope);
  assert.ok(chatProj.includes('Matero Classroom Block'));
  assert.ok(chatProj.includes('Hon. Miles Sampa'));

  const chatConst = answerChatDeterministically('How is Bangweulu performing?', scope);
  assert.ok(chatConst.includes('Bangweulu Constituency'));
  assert.ok(chatConst.includes('Hon. Anthony Kasandwe'));
});
