import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildConstituencyReportHtml } from './reportCardGenerator';
import { computeStatutoryCompliance } from './statutoryCompliance';

describe('reportCardGenerator', () => {
  it('generates XSS-safe accountability report card HTML with statutory split and project rows', () => {
    const statutory = computeStatutoryCompliance('Matero', 30_400_000, [
      {
        id: 'P1',
        name: 'Matero <script>alert(1)</script> School',
        constituency: 'Matero',
        province: 'Lusaka',
        sector: 'Education',
        budget: 1_000_000,
        spent: 800_000,
        pct: 80,
        status: 'ongoing',
        mp: 'Hon. Sampa',
        contractor: 'Lusaka Civic Contractors Ltd',
      },
    ], []);

    const html = buildConstituencyReportHtml({
      scopeTitle: 'Matero Constituency',
      subtitle: 'MP: Hon. Sampa · Lusaka Province',
      generatedDate: '2026-12-08',
      totalAllocation: 30_400_000,
      totalProjectBudget: 1_000_000,
      totalDisbursed: 800_000,
      remainingAllocation: 29_600_000,
      transparencyScorePct: 68,
      projects: [
        {
          id: 'P1',
          name: 'Matero <script>alert(1)</script> School',
          constituency: 'Matero',
          province: 'Lusaka',
          sector: 'Education',
          budget: 1_000_000,
          spent: 800_000,
          pct: 80,
          status: 'ongoing',
          mp: 'Hon. Sampa',
          contractor: 'Lusaka Civic Contractors Ltd',
        },
      ],
      reportsCount: 1,
      requestsCount: 2,
      statutory,
      topContractors: [],
    });

    assert.ok(html.includes('Matero Constituency'));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(html.includes('60%'));
  });
});
