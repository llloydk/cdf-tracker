import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { compileContractorScorecards, enrichSeededProjectsWithContractors } from './contractorScorecard';
import { Announcement, ContractorTenderApplication, Project } from '../types';

describe('compileContractorScorecards', () => {
  it('aggregates contractor projects, cost variance, documentation count, and tender history without duplication', () => {
    const projects: Project[] = [
      {
        id: 'P1',
        name: 'Kabwata Clinic Roof',
        constituency: 'Kabwata',
        province: 'Lusaka',
        sector: 'Health',
        budget: 200000,
        spent: 180000,
        baseSpent: 0,
        pct: 90,
        status: 'complete',
        mp: 'Hon. MP',
        contractor: 'Zambezi Civil Works Ltd',
        dailyLogs: [
          {
            id: 'D1',
            date: '2026-10-12',
            amount: 180000,
            whereItGoes: 'Roofing trusses and handover',
            materialsUsed: '120 roof sheets, timber',
            contractorName: 'Zambezi Civil Works Ltd',
            contractorContact: '0977111222',
            attachments: [
              {
                id: 'A1',
                name: 'completion_cert.pdf',
                type: 'application/pdf',
                dataUrl: 'data:application/pdf;base64,AA==',
                uploadedAt: '2026-10-12T10:00:00Z',
              },
            ],
            recordedBy: 'Admin',
            recordedAt: '2026-10-12T10:00:00Z',
          },
        ],
      },
      {
        id: 'P2',
        name: 'Matero Feeder Culvert',
        constituency: 'Matero',
        province: 'Lusaka',
        sector: 'Roads',
        budget: 100000,
        spent: 130000,
        pct: 100,
        status: 'stalled',
        flagged: true,
        mp: 'Hon. MP 2',
        contractor: 'Copperstone Builders',
      },
    ];

    const announcements: Announcement[] = [
      {
        id: 'ANN-1',
        title: 'Tender Award: Kabwata Clinic Roof',
        body: 'Awarded to Zambezi Civil Works Ltd under 2026 CDF cycle.',
        type: 'Tender',
        constituency: 'Kabwata',
        postedBy: 'Admin',
        date: '2026-09-01',
      },
    ];

    const cards = compileContractorScorecards(projects, announcements);
    assert.equal(cards.length, 2);

    const zambezi = cards.find((c) => c.name === 'Zambezi Civil Works Ltd');
    assert.ok(zambezi);
    assert.equal(zambezi.projectsCount, 1);
    assert.equal(zambezi.completedCount, 1);
    assert.equal(zambezi.documentationCount, 1);
    assert.equal(zambezi.onTimeCompletionRatePct, 100);
    assert.equal(zambezi.costVariancePct, -10);
    assert.equal(zambezi.tenderAnnouncements.length, 1);
    assert.equal(zambezi.riskLevel, 'Strong');

    const copperstone = cards.find((c) => c.name === 'Copperstone Builders');
    assert.ok(copperstone);
    assert.equal(copperstone.stalledCount, 1);
    assert.equal(copperstone.overBudgetCount, 1);
    assert.equal(copperstone.riskLevel, 'High Risk');
  });

  it('enriches seeded projects with deterministic contractors without overwriting admin-assigned projects', () => {
    const seeded: Project[] = [
      {
        id: 'P001',
        name: 'Matero Primary School Block',
        constituency: 'Matero',
        province: 'Lusaka',
        sector: 'Education',
        budget: 850000,
        spent: 820000,
        pct: 96,
        status: 'complete',
        mp: 'Hon. MP',
      },
      {
        id: 'P002',
        name: 'Kabulonga Clinic Extension',
        constituency: 'Lusaka Central',
        province: 'Lusaka',
        sector: 'Health',
        budget: 1200000,
        spent: 540000,
        pct: 45,
        status: 'ongoing',
        mp: 'Hon. MP',
        contractor: 'Custom Admin Contractor Ltd',
      },
      {
        id: 'P250',
        name: 'New Admin Project Without Contractor',
        constituency: 'Choma',
        province: 'Southern',
        sector: 'Water',
        budget: 500000,
        spent: 0,
        pct: 0,
        status: 'planned',
        mp: 'Hon. MP',
      },
    ];

    const enriched = enrichSeededProjectsWithContractors(seeded);
    assert.ok(enriched[0].contractor && enriched[0].contractor.length > 0);
    assert.equal(enriched[1].contractor, 'Custom Admin Contractor Ltd');
    assert.equal(enriched[2].contractor, undefined);
  });

  it('enrolls and enriches contractor scorecards directly from Awarded ContractorTenderApplication bids', () => {
    const awardedBid: ContractorTenderApplication = {
      id: 'BID-SC-1',
      tenderId: 'ANN-99',
      tenderTitle: 'Chawama Borehole Construction',
      constituency: 'Chawama',
      sector: 'Water',
      companyName: 'Kafue Hydro Works Ltd',
      contactPerson: 'Mulenga Bwalya',
      phone: '0977554433',
      email: 'bids@kafuehydro.zm',
      tpin: '1009988776',
      nccGrade: 'NCC Grade 3',
      bankOrMobile: 'Zanaco',
      accountNumber: '0044556677',
      bidAmount: 320000,
      durationWeeks: 12,
      proposalSummary: 'Turnkey borehole drilling.',
      complianceConfirmed: true,
      submittedDate: '2026-10-01',
      status: 'Awarded',
      pipelineStage: 'PLGO Approval & Contract Award',
    };
    const pendingBid: ContractorTenderApplication = {
      ...awardedBid,
      id: 'BID-SC-2',
      companyName: 'Unverified Screening Firm',
      status: 'Pending',
      pipelineStage: 'Bid Received & TPIN Screening',
    };

    const cards = compileContractorScorecards([], [], [awardedBid, pendingBid]);
    assert.equal(cards.length, 1);
    assert.equal(cards[0].name, 'Kafue Hydro Works Ltd');
    assert.equal(cards[0].tpin, '1009988776');
    assert.equal(cards[0].nccGrade, 'NCC Grade 3');
    assert.deepEqual(cards[0].constituencies, ['Chawama']);
    assert.ok(cards[0].contacts.includes('0977554433'));
  });
});
