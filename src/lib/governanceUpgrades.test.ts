import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeConstituencyTransparencyRankings,
  computeNationalSectorBenchmarks,
  evaluateStatutoryComplianceAlerts,
} from './statutoryCompliance';
import { buildUnifiedActionInbox } from './actionInbox';
import { filterWardMeetings, mergeWardMeetings } from './wardMeetings';
import { parseTrackingRefFromUrl, resolveCitizenDecisionBadge } from './statusTracker';
import { Application, Project, ProjectRequest, Report, WardMeeting } from '../types';
import { ConstituencyInfo } from '../constituencies';

describe('governanceUpgrades', () => {
  it('flags 60/20/20 imbalances, missing disaster reserve, and unfunded sectors', () => {
    const projects: Project[] = [
      {
        id: 'P-ED-1',
        name: 'Matero Secondary Desk Supply',
        constituency: 'Matero',
        province: 'Lusaka',
        sector: 'Education',
        budget: 4_000_000,
        spent: 1_000_000,
        pct: 25,
        status: 'ongoing',
        mp: 'Hon. Sampa',
      },
    ];
    const alerts = evaluateStatutoryComplianceAlerts('Matero', 36_100_000, projects, []);
    const pillars = alerts.map((a) => a.pillar);
    assert.ok(pillars.includes('Community Projects 60%'));
    assert.ok(pillars.includes('Disaster Reserve 5%'));
    assert.ok(pillars.includes('Empowerment 20%'));
    assert.ok(pillars.includes('Bursaries 20%'));
    assert.ok(pillars.includes('Sector Coverage'));
  });

  it('computes constituency transparency rankings and 6-sector benchmarks', () => {
    const constituencies: ConstituencyInfo[] = [
      { name: 'Lusaka Central', province: 'Lusaka', mp: 'Hon. Mwanza', party: 'UPND', score: 88, allocated: 36_100_000 },
      { name: 'Chawama', province: 'Lusaka', mp: 'Hon. Banda', party: 'PF', score: 72, allocated: 36_100_000 },
    ];
    const projects: Project[] = [
      {
        id: 'P1',
        name: 'Kabulonga Clinic',
        constituency: 'Lusaka Central',
        province: 'Lusaka',
        sector: 'Health',
        budget: 6_000_000,
        spent: 4_500_000,
        pct: 75,
        status: 'complete',
        mp: 'Hon. Mwanza',
        contractor: 'BuildCo',
        milestonePhotos: [
          {
            id: 'MP-1',
            imageUrl: 'https://example.com/a.jpg',
            stage: 'handover',
            caption: 'Done',
            takenAt: '2026-10-01',
            uploadedBy: 'Eng',
            gpsVerified: true,
            gpsStatus: 'verified',
          },
        ],
      },
      {
        id: 'P2',
        name: 'Chawama Road',
        constituency: 'Chawama',
        province: 'Lusaka',
        sector: 'Roads',
        budget: 5_000_000,
        spent: 500_000,
        pct: 10,
        status: 'stalled',
        mp: 'Hon. Banda',
      },
    ];
    const apps: Application[] = [
      {
        id: 'A1',
        category: 'Grant',
        applicantName: 'Lusaka Women Co-op',
        nrc: '123456/10/1',
        contact: '0977000111',
        email: 'women@example.com',
        constituency: 'Lusaka Central',
        amount: '2000000',
        purpose: 'Tailoring equipment',
        date: '2026-10-01',
        status: 'Approved',
      },
      {
        id: 'A2',
        category: 'Bursary',
        applicantName: 'Chanda Mulenga',
        nrc: '223456/10/1',
        contact: '0977000222',
        email: 'chanda@example.com',
        constituency: 'Lusaka Central',
        amount: '2000000',
        purpose: 'TEVETA tuition',
        date: '2026-10-01',
        status: 'Approved',
      },
    ];
    const reports: Report[] = [
      {
        id: 'R1',
        constituency: 'Chawama',
        type: 'Stalled Works',
        proj: 'Chawama Road',
        amount: 'K500,000',
        contact: '0977999999',
        desc: 'Delayed',
        date: '2026-10-02',
        status: 'Escalated to ACC',
        acc: true,
      },
    ];

    const rankings = computeConstituencyTransparencyRankings(constituencies, projects, apps, reports);
    assert.equal(rankings.length, 2);
    assert.equal(rankings[0].constituency, 'Lusaka Central');
    assert.equal(rankings[0].compositeRank, 1);
    assert.equal(rankings[0].geoVerifiedProofPct, 100);
    assert.equal(rankings[1].stalledCount, 1);

    const benchmarks = computeNationalSectorBenchmarks(projects);
    const health = benchmarks.find((b) => b.sector === 'Health');
    assert.ok(health);
    assert.equal(health.completeCount, 1);
    assert.equal(health.completionRatePct, 100);
  });

  it('prioritizes urgent ACC reports and flagged projects in the unified action inbox', () => {
    const requests: ProjectRequest[] = [
      {
        id: 'REQ-1',
        submitterName: 'Banda',
        submitterContact: '0977000333',
        constituency: 'Matero',
        sector: 'Water',
        name: 'Matero Borehole',
        cost: '150000',
        beneficiaries: '300',
        desc: 'Drilling',
        date: '2026-10-01',
        status: 'Pending',
      },
    ];
    const reports: Report[] = [
      {
        id: 'RPT-ACC',
        constituency: 'Matero',
        type: 'Misappropriation',
        proj: 'Matero Road',
        amount: 'K400,000',
        contact: '0977111111',
        desc: 'Urgent tip',
        date: '2026-10-05',
        status: 'Escalated to ACC',
        acc: true,
      },
    ];
    const projects: Project[] = [
      {
        id: 'P-FLG',
        name: 'Flagged Bridge',
        constituency: 'Matero',
        province: 'Lusaka',
        sector: 'Roads',
        budget: 500000,
        spent: 450000,
        pct: 90,
        status: 'ongoing',
        mp: 'Hon. MP',
        flagged: true,
      },
    ];

    const inbox = buildUnifiedActionInbox({
      requests,
      applications: [],
      tenderBids: [],
      reports,
      projects,
      vouchers: [],
      constScope: 'Matero',
    });

    assert.equal(inbox.length, 3);
    assert.equal(inbox[0].sourceKind, 'report');
    assert.equal(inbox[0].priority, 'urgent');
    assert.equal(inbox[1].sourceKind, 'flagged_project');
    assert.equal(inbox[2].targetAdminSubTab, 'requests');
  });

  it('merges and filters ward meetings cleanly by constituency and status', () => {
    const custom: WardMeeting = {
      id: 'WM-CUSTOM-1',
      constituency: 'Matero',
      wardName: 'Lima Ward',
      title: 'Budget Consultation',
      meetingDate: '2026-12-30',
      venue: 'Lima Hall',
      agendaSummary: 'Consult citizens on clinic block',
      status: 'Scheduled',
      rsvpCount: 12,
      chairpersonName: 'Mrs. Mutale',
      resolutions: [],
      recordedAt: '2026-12-10',
    };
    const merged = mergeWardMeetings([custom]);
    assert.ok(merged.some((m) => m.id === 'WM-CUSTOM-1'));
    const filtered = filterWardMeetings(merged, { constituency: 'Matero', status: 'Scheduled' });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].wardName, 'Lima Ward');
  });

  it('parses ?track= QR deep links and maps Approved, Rejected, and Under Review badges', () => {
    assert.equal(parseTrackingRefFromUrl('?track=APP-2026-99'), 'APP-2026-99');
    assert.equal(parseTrackingRefFromUrl('?ref=REQ-010'), 'REQ-010');
    assert.equal(parseTrackingRefFromUrl('?track=ab'), null);

    assert.equal(resolveCitizenDecisionBadge('Approved', 'CDFC & PLGO Approval').category, 'Approved');
    assert.equal(resolveCitizenDecisionBadge('Rejected', 'Rejected / Deferred').category, 'Rejected');
    assert.equal(resolveCitizenDecisionBadge('Pending', 'Intake & WDC Screening').category, 'Under Review');
  });
});
