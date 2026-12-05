import test from 'node:test';
import assert from 'node:assert/strict';
import { ConstituencyInfo } from '../constituencies';
import { Project, Report } from '../types';
import {
  buildFlaggedAuditCsv,
  compileFlaggedProjectsAudit,
  extractDisplayedProjectsForBulkClear,
  filterFlaggedAuditRows,
  summarizeFlaggedAudit,
} from './flaggedAudit';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'P001',
    name: 'Classroom Block',
    constituency: 'Matero',
    province: 'Lusaka',
    sector: 'Education',
    budget: 1_000_000,
    spent: 500_000,
    pct: 50,
    status: 'ongoing',
    mp: 'Hon. Old MP',
    transparencyPct: 45,
    ...overrides,
  };
}

const sampleConstituencies: ConstituencyInfo[] = [
  { name: 'Matero', province: 'Lusaka', mp: 'Hon. Miles Sampa', party: 'PF', score: 70, allocated: 30_400_000 },
  { name: 'Choma', province: 'Southern', mp: 'Hon. Cornelius Mweetwa', party: 'UPND', score: 80, allocated: 30_400_000 },
];

const sampleReports: Report[] = [
  {
    id: 'R001',
    constituency: 'Matero',
    type: 'Stalled Work',
    proj: 'Classroom Block',
    amount: '200000',
    contact: 'Anonymous',
    desc: 'Roofing halted',
    date: '2026-10-01',
    status: 'Escalated to ACC',
    acc: true,
  },
];

test('compileFlaggedProjectsAudit compiles flaggedProjectIds and project.flagged entries sorted by severity', () => {
  const projects = [
    makeProject({ id: 'P001', name: 'Classroom Block', constituency: 'Matero', status: 'stalled', budget: 1_200_000, spent: 500_000 }),
    makeProject({ id: 'P002', name: 'Solar Borehole', constituency: 'Choma', province: 'Southern', status: 'complete', budget: 800_000, spent: 800_000, flagged: true }),
    makeProject({ id: 'P003', name: 'Unflagged Road', constituency: 'Matero', status: 'ongoing' }),
  ];

  const rows = compileFlaggedProjectsAudit(projects, new Set(['P001']), sampleConstituencies, sampleReports);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].project.id, 'P001');
  assert.equal(rows[0].severity, 'critical');
  assert.equal(rows[0].resolvedMp, 'Hon. Miles Sampa');
  assert.equal(rows[0].accReportsCount, 1);
  assert.ok(rows[0].riskReasons.includes('Stalled'));
  assert.ok(rows[0].riskReasons.includes('ACC Escalated (1)'));

  assert.equal(rows[1].project.id, 'P002');
  assert.equal(rows[1].severity, 'high'); // 0 daily logs
  assert.equal(rows[1].resolvedMp, 'Hon. Cornelius Mweetwa');
});

test('filterFlaggedAuditRows filters accurately by query, status, and severity', () => {
  const projects = [
    makeProject({ id: 'P001', name: 'Classroom Block', constituency: 'Matero', status: 'stalled' }),
    makeProject({ id: 'P002', name: 'Solar Borehole', constituency: 'Choma', province: 'Southern', status: 'complete', budget: 800_000, spent: 800_000 }),
  ];
  const rows = compileFlaggedProjectsAudit(projects, ['P001', 'P002'], sampleConstituencies, sampleReports);

  assert.equal(filterFlaggedAuditRows(rows, 'choma').length, 1);
  assert.equal(filterFlaggedAuditRows(rows, 'Miles Sampa').length, 1);
  assert.equal(filterFlaggedAuditRows(rows, '', 'complete').length, 1);
  assert.equal(filterFlaggedAuditRows(rows, '', '', 'critical').length, 1);
});

test('summarizeFlaggedAudit computes KPI totals accurately across flagged rows', () => {
  const projects = [
    makeProject({ id: 'P001', constituency: 'Matero', status: 'stalled', budget: 1_000_000, spent: 1_150_000 }),
    makeProject({ id: 'P002', constituency: 'Choma', status: 'complete', budget: 500_000, spent: 500_000 }),
  ];
  const rows = compileFlaggedProjectsAudit(projects, new Set(['P001', 'P002']), sampleConstituencies, sampleReports);
  const summary = summarizeFlaggedAudit(rows);

  assert.equal(summary.totalFlagged, 2);
  assert.equal(summary.totalBudgetAtRisk, 1_500_000);
  assert.equal(summary.totalSpent, 1_650_000);
  assert.equal(summary.criticalCount, 1);
  assert.equal(summary.stalledCount, 1);
  assert.equal(summary.overBudgetCount, 1);
  assert.equal(summary.totalAccReports, 1);
});

test('buildFlaggedAuditCsv generates valid CSV headers and rows with escaped fields', () => {
  const projects = [
    makeProject({ id: 'P001', name: 'Block "A", Wing 1', constituency: 'Matero', status: 'stalled' }),
  ];
  const rows = compileFlaggedProjectsAudit(projects, new Set(['P001']), sampleConstituencies, sampleReports);
  const csv = buildFlaggedAuditCsv(rows);
  const lines = csv.split('\n');

  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('Project ID,Project Name,Constituency'));
  assert.ok(lines[1].includes('"Block ""A"", Wing 1"'));
  assert.ok(lines[1].includes('CRITICAL'));
});

test('extractDisplayedProjectsForBulkClear returns only unique projects from displayed rows', () => {
  const projects = [
    makeProject({ id: 'P001', name: 'Classroom Block', constituency: 'Matero', status: 'stalled' }),
    makeProject({ id: 'P002', name: 'Solar Borehole', constituency: 'Choma', province: 'Southern', status: 'complete', budget: 800_000, spent: 800_000 }),
  ];
  const allRows = compileFlaggedProjectsAudit(projects, ['P001', 'P002'], sampleConstituencies, sampleReports);
  const filtered = filterFlaggedAuditRows(allRows, 'choma');

  const toClear = extractDisplayedProjectsForBulkClear([...filtered, ...filtered]);
  assert.equal(toClear.length, 1);
  assert.equal(toClear[0].id, 'P002');
  assert.deepEqual(extractDisplayedProjectsForBulkClear([]), []);
});
