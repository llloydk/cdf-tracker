import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeStatutoryCompliance } from './statutoryCompliance';
import { Application, Project } from '../types';

describe('statutoryCompliance', () => {
  it('computes 60/20/20 statutory pillars and identifies balanced vs gap allocations', () => {
    const projects: Project[] = [
      {
        id: 'P1',
        name: 'Matero Classroom Block',
        constituency: 'Matero',
        province: 'Lusaka',
        sector: 'Education',
        budget: 600_000,
        spent: 500_000,
        pct: 83,
        status: 'ongoing',
        mp: 'Hon. Sampa',
      },
    ];
    const applications: Application[] = [
      {
        id: 'A1',
        category: 'Grant',
        applicantName: 'Women Co-op',
        nrc: '111111/10/1',
        contact: '0977000111',
        email: 'w@example.com',
        constituency: 'Matero',
        amount: '200000',
        purpose: 'Poultry',
        date: '2026-10-01',
        status: 'Approved',
      },
      {
        id: 'A2',
        category: 'Bursary',
        applicantName: 'Student',
        nrc: '222222/10/1',
        contact: '0977000222',
        email: 's@example.com',
        constituency: 'Matero',
        amount: '200000',
        purpose: 'College tuition',
        date: '2026-10-02',
        status: 'Pending',
      },
      {
        id: 'A3',
        category: 'Bursary',
        applicantName: 'Rejected Applicant',
        nrc: '333333/10/1',
        contact: '0977000333',
        email: 'r@example.com',
        constituency: 'Matero',
        amount: '900000',
        purpose: 'Ignored because rejected',
        date: '2026-10-03',
        status: 'Rejected',
      },
    ];

    const balanced = computeStatutoryCompliance('Matero', 2_000_000, projects, applications);
    assert.equal(balanced.totalCommitted, 1_000_000);
    assert.equal(balanced.pillars[0].actualSharePct, 60);
    assert.equal(balanced.pillars[1].actualSharePct, 20);
    assert.equal(balanced.pillars[2].actualSharePct, 20);
    assert.equal(balanced.complianceStatus, 'Balanced');
    assert.equal(balanced.missingSectors.length, 5);

    const gap = computeStatutoryCompliance('Matero', 2_000_000, projects, []);
    assert.equal(gap.complianceStatus, 'Empowerment Gap');
  });
});
