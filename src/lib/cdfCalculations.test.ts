import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateProjectMetrics,
  buildSyncedProjectPayload,
  calculateConstituencyMetrics,
  computeProjectSpent,
  CDF_PER_CONSTITUENCY,
} from './cdfCalculations';
import { Project, Report } from '../types';
import { ConstituencyInfo } from '../constituencies';

const baseProject: Project = {
  id: 'P100',
  name: 'Test School Block',
  constituency: 'TestConst',
  province: 'Lusaka',
  sector: 'Education',
  budget: 1_000_000,
  spent: 0,
  pct: 0,
  status: 'planned',
  mp: 'Hon. Tester',
};

const baseConstituency: ConstituencyInfo = {
  name: 'TestConst',
  province: 'Lusaka',
  mp: 'Hon. Tester',
  party: 'UPND',
  score: 0,
  allocated: 30_400_000,
};

test('newly created project with zero spent has full remaining budget and 0% transparency', () => {
  const m = calculateProjectMetrics(baseProject);
  assert.equal(m.budget, 1_000_000);
  assert.equal(m.spent, 0);
  assert.equal(m.remaining, 1_000_000);
  assert.equal(m.pct, 0);
  assert.equal(m.transparencyPct, 0);
});

test('logging daily fund usage with materials, contractor, where it goes, and uploaded attachment updates spent, remaining, pct, and transparencyPct', () => {
  const withLog: Project = {
    ...baseProject,
    status: 'ongoing',
    dailyLogs: [
      {
        id: 'LOG-1',
        date: '2026-11-17',
        amount: 500_000,
        whereItGoes: 'Classroom Block Foundation & Slab',
        materialsUsed: '250 bags cement, 20t river sand, steel rebar',
        contractorName: 'Zambezi Civil Works Ltd',
        attachments: [
          {
            id: 'ATT-1',
            name: 'receipt.jpg',
            type: 'image/jpeg',
            dataUrl: 'data:image/jpeg;base64,abc',
            uploadedAt: '2026-11-17T10:00:00Z',
          },
        ],
        recordedBy: 'Admin',
        recordedAt: '2026-11-17T10:00:00Z',
      },
    ],
  };

  const m = calculateProjectMetrics(withLog);
  assert.equal(m.spent, 500_000);
  assert.equal(m.remaining, 500_000);
  assert.equal(m.pct, 50);
  // 50% of 50 utilization pts = 25 + 100% of 50 documentation pts = 50 -> 75%
  assert.equal(m.transparencyPct, 75);
  assert.equal(m.latestContractor, 'Zambezi Civil Works Ltd');
});

test('changing budget automatically recalculates remaining fund, pct, and transparencyPct', () => {
  const syncedAfterLog = buildSyncedProjectPayload(baseProject, {
    status: 'ongoing',
    dailyLogs: [
      {
        id: 'LOG-1',
        date: '2026-11-17',
        amount: 500_000,
        whereItGoes: 'Roofing sheets & timber',
        materialsUsed: '100 iron sheets, 40 beams',
        contractorName: 'Kafue Builders Co.',
        attachments: [
          {
            id: 'ATT-1',
            name: 'invoice.png',
            type: 'image/png',
            dataUrl: 'data:image/png;base64,xyz',
            uploadedAt: '2026-11-17T11:00:00Z',
          },
        ],
        recordedBy: 'Admin',
        recordedAt: '2026-11-17T11:00:00Z',
      },
    ],
  });
  assert.equal(syncedAfterLog.spent, 500_000);
  assert.equal(syncedAfterLog.remaining, 500_000);
  assert.equal(syncedAfterLog.pct, 50);
  assert.equal(syncedAfterLog.transparencyPct, 75);

  // Admin doubles the project budget to 2,000,000
  const afterBudgetIncrease = buildSyncedProjectPayload(syncedAfterLog, { budget: 2_000_000 });
  assert.equal(afterBudgetIncrease.spent, 500_000);
  assert.equal(afterBudgetIncrease.remaining, 1_500_000);
  assert.equal(afterBudgetIncrease.pct, 25);
  // 0.25 * 50 = 12.5 + 50 = 62.5 -> 63%
  assert.equal(afterBudgetIncrease.transparencyPct, 63);

  // Admin lowers budget to 500,000 -> 100% used, 0 remaining, 100% transparency
  const afterBudgetMatch = buildSyncedProjectPayload(syncedAfterLog, { budget: 500_000 });
  assert.equal(afterBudgetMatch.remaining, 0);
  assert.equal(afterBudgetMatch.pct, 100);
  assert.equal(afterBudgetMatch.transparencyPct, 100);
});

test('seeded project with existing spent preserves baseSpent when daily logs are added', () => {
  const seeded: Project = {
    ...baseProject,
    budget: 1_200_000,
    spent: 400_000,
    baseSpent: 400_000,
    status: 'ongoing',
    dailyLogs: [
      {
        id: 'LOG-2',
        date: '2026-11-17',
        amount: 200_000,
        whereItGoes: 'Plumbing & borehole pump',
        materialsUsed: 'Submersible pump, PVC pipes',
        contractorName: 'AquaZambia Ltd',
        recordedBy: 'Admin',
        recordedAt: '2026-11-17T12:00:00Z',
      },
    ],
  };

  assert.equal(computeProjectSpent(seeded), 600_000);
  const m = calculateProjectMetrics(seeded);
  assert.equal(m.remaining, 600_000);
  assert.equal(m.pct, 50);
});

test('newly spawned constituency with zero projects has 0% transparency and full remaining allocation', () => {
  const cm = calculateConstituencyMetrics(baseConstituency, [], []);
  assert.equal(cm.projectsCount, 0);
  assert.equal(cm.score, 0);
  assert.equal(cm.spent, 0);
  assert.equal(cm.remaining, CDF_PER_CONSTITUENCY);
});

test('constituency transparency matches project maintenance registry entries in 1:1 unison and updates when reports or allocation change', () => {
  const projectWithFullProof = buildSyncedProjectPayload(baseProject, {
    budget: 10_000_000,
    status: 'ongoing',
    dailyLogs: [
      {
        id: 'LOG-3',
        date: '2026-11-17',
        amount: 5_000_000,
        whereItGoes: 'Feeder road grading & culverts',
        materialsUsed: 'Laterite gravel, concrete culverts',
        contractorName: 'Copperbelt Roads Ltd',
        attachments: [
          {
            id: 'ATT-2',
            name: 'waybill.jpg',
            type: 'image/jpeg',
            dataUrl: 'data:image/jpeg;base64,123',
            uploadedAt: '2026-11-17T12:00:00Z',
          },
        ],
        recordedBy: 'Admin',
        recordedAt: '2026-11-17T12:00:00Z',
      },
    ],
  });

  const cmInitial = calculateConstituencyMetrics(
    { ...baseConstituency, allocated: 20_000_000 },
    [projectWithFullProof],
    [] as Report[]
  );
  assert.equal(cmInitial.spent, 5_000_000);
  assert.equal(cmInitial.remaining, 15_000_000);
  assert.equal(cmInitial.disbursementRatioPct, 50);
  assert.equal(cmInitial.allocationUtilizationPct, 25);
  // Exact 1:1 unison with project transparencyPct (75%) when 0 whistleblower reports exist
  assert.equal(cmInitial.score, projectWithFullProof.transparencyPct);
  assert.equal(cmInitial.score, 75);

  // Admin lowers constituency allocation budget to 10,000,000 -> remaining & allocation utilization auto-update
  const cmReducedAlloc = calculateConstituencyMetrics(
    { ...baseConstituency, allocated: 10_000_000 },
    [projectWithFullProof],
    []
  );
  assert.equal(cmReducedAlloc.remaining, 5_000_000);
  assert.equal(cmReducedAlloc.allocationUtilizationPct, 50);
  assert.equal(cmReducedAlloc.score, 75);
});

import {
  buildConstituencyMpMap,
  resolveProjectMp,
  calculateDashboardSummary,
} from './cdfCalculations';

test('resolveProjectMp keeps constituency MP edits synchronized across projects case-insensitively', () => {
  const constituencies: ConstituencyInfo[] = [
    { ...baseConstituency, name: 'Matero', mp: 'Hon. Updated Matero MP' },
  ];
  const mpMap = buildConstituencyMpMap(constituencies);
  const projectWithOldMp: Project = {
    ...baseProject,
    constituency: ' matero ',
    mp: 'Hon. Old Stale MP',
  };
  assert.equal(resolveProjectMp(projectWithOldMp, mpMap), 'Hon. Updated Matero MP');
  const unmatched: Project = { ...baseProject, constituency: 'Other', mp: 'Hon. Direct MP' };
  assert.equal(resolveProjectMp(unmatched, mpMap), 'Hon. Direct MP');
});

test('calculateDashboardSummary produces identical figures across projects, constituencies, and admin views in national and scoped modes', () => {
  const constituencies: ConstituencyInfo[] = [
    { name: 'Matero', province: 'Lusaka', mp: 'Hon. A', party: 'PF', score: 0, allocated: 30_400_000 },
    { name: 'Kabwata', province: 'Lusaka', mp: 'Hon. B', party: 'UPND', score: 0, allocated: 20_000_000 },
  ];
  const projects: Project[] = [
    buildSyncedProjectPayload(
      { ...baseProject, id: 'P1', constituency: 'Matero', budget: 1_000_000, spent: 500_000, status: 'ongoing' }
    ),
    buildSyncedProjectPayload(
      { ...baseProject, id: 'P2', constituency: 'Matero', budget: 2_000_000, spent: 2_000_000, status: 'complete' }
    ),
    buildSyncedProjectPayload(
      { ...baseProject, id: 'P3', constituency: 'Kabwata', budget: 1_500_000, spent: 300_000, status: 'stalled' }
    ),
  ];
  const reports: Report[] = [
    {
      id: 'RPT-001',
      constituency: 'Matero',
      type: 'Delay',
      proj: 'P1',
      amount: '500000',
      contact: 'Anon',
      desc: 'Slow',
      date: '2026-11-18',
      status: 'Received',
      acc: true,
    },
  ];

  const national = calculateDashboardSummary(constituencies, projects, reports);
  assert.equal(national.constituenciesCount, 2);
  assert.equal(national.projectsCount, 3);
  assert.equal(national.totalConstituencyAllocation, 50_400_000);
  assert.equal(national.totalProjectBudget, 4_500_000);
  assert.equal(national.totalDisbursed, 2_800_000);
  assert.equal(national.completeCount, 1);
  assert.equal(national.ongoingCount, 1);
  assert.equal(national.stalledCount, 1);
  assert.equal(national.plannedCount, 0);
  assert.equal(national.reportsCount, 1);
  assert.equal(national.accReportsCount, 1);

  // Sum across constituencyMetrics must equal project totals
  const sumConstSpent = national.constituencyMetrics.reduce((s, c) => s + c.spent, 0);
  const sumConstProjBudget = national.constituencyMetrics.reduce((s, c) => s + c.totalProjectBudget, 0);
  assert.equal(sumConstSpent, national.totalDisbursed);
  assert.equal(sumConstProjBudget, national.totalProjectBudget);

  // Scoped to single constituency (Constituency Admin) must match that constituency's detail metrics 1:1
  const scopedMatero = calculateDashboardSummary(
    constituencies.filter((c) => c.name === 'Matero'),
    projects.filter((p) => p.constituency === 'Matero'),
    reports.filter((r) => r.constituency === 'Matero')
  );
  assert.equal(scopedMatero.constituenciesCount, 1);
  const materoCard = scopedMatero.constituencyMetrics[0];
  assert.equal(scopedMatero.totalConstituencyAllocation, materoCard.allocated);
  assert.equal(scopedMatero.totalDisbursed, materoCard.spent);
  assert.equal(scopedMatero.totalProjectBudget, materoCard.totalProjectBudget);
  assert.equal(scopedMatero.totalAllocationRemaining, materoCard.remaining);
  assert.equal(scopedMatero.projectsCount, materoCard.projectsCount);
  assert.equal(scopedMatero.avgConstituencyTransparencyPct, materoCard.score);
  assert.equal(scopedMatero.reportsCount, materoCard.reportCount);
});

test('single-project over-budget constituency (Bangweulu case) produces identical transparency and utilization % across Project, Constituency, and Insights', () => {
  const bangweuluConst: ConstituencyInfo = {
    name: 'Bangweulu',
    province: 'Luapula',
    mp: 'Hon. Happy Mampa',
    party: 'PF',
    score: 0,
    allocated: 66_000_000,
  };
  const bangweuluProj = buildSyncedProjectPayload({
    ...baseProject,
    id: 'PF076',
    name: 'Bangweulu School Infrastructure Upgrade',
    constituency: 'Bangweulu',
    province: 'Luapula',
    budget: 1_600_000,
    spent: 1_613_000,
    status: 'complete',
    mp: 'Hon. Happy Mampa',
  });

  const pm = calculateProjectMetrics(bangweuluProj);
  const cm = calculateConstituencyMetrics(bangweuluConst, [bangweuluProj], []);
  const summary = calculateDashboardSummary([bangweuluConst], [bangweuluProj], []);

  assert.equal(pm.overBudget, true);
  assert.equal(pm.overBudgetAmount, 13_000);
  assert.equal(pm.utilizationPct, 100.8);
  assert.equal(cm.disbursementRatioPct, 100.8);
  assert.equal(summary.disbursementRatioPct, 100.8);

  // Exact transparency unison across all 3 levels
  assert.equal(pm.transparencyPct, 70);
  assert.equal(cm.score, 70);
  assert.equal(summary.avgProjectTransparencyPct, 70);
  assert.equal(summary.avgConstituencyTransparencyPct, 70);
});


