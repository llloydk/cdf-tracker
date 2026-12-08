import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getSubmissionTimelineSteps,
  lookupCitizenSubmissions,
  maskContact,
  maskNrc,
} from './statusTracker';
import { Application, ProjectRequest, Report } from '../types';

describe('statusTracker', () => {
  it('masks NRC and contact details cleanly', () => {
    assert.equal(maskNrc('123456/11/1'), '•••••••11/1');
    assert.equal(maskContact('mwansa@example.com'), 'mw••••@example.com');
    assert.equal(maskContact('0977123456'), '097•••456');
  });

  it('finds applications, requests, and reports by ID, NRC, or email without exposing full PII', () => {
    const applications: Application[] = [
      {
        id: 'APP-001',
        category: 'Bursary',
        applicantName: 'Mwansa Chola',
        nrc: '223344/10/1',
        contact: '0977555111',
        email: 'mwansa@example.com',
        constituency: 'Matero',
        amount: '12000',
        purpose: 'Tuition fee support',
        institution: 'Evelyn Hone College',
        date: '2026-10-01',
        status: 'Approved',
      },
    ];
    const requests: ProjectRequest[] = [
      {
        id: 'REQ-010',
        submitterName: 'Banda',
        submitterContact: '0966111222',
        submitterEmail: 'banda@example.com',
        constituency: 'Kabwata',
        sector: 'Water',
        name: 'Kabwata Borehole',
        cost: '150000',
        beneficiaries: '500 residents',
        desc: 'Clean water access',
        date: '2026-10-05',
        status: 'Under Review',
      },
    ];
    const reports: Report[] = [
      {
        id: 'RPT-003',
        constituency: 'Chawama',
        type: 'Stalled Funded Work',
        proj: 'Chawama Road',
        amount: 'K500,000',
        contact: '0955000999',
        email: 'tip@example.com',
        desc: 'No site progress',
        date: '2026-10-09',
        status: 'Escalated to ACC',
        acc: true,
      },
    ];

    const byNrc = lookupCitizenSubmissions('223344/10/1', { applications, requests, reports });
    assert.equal(byNrc.length, 1);
    assert.equal(byNrc[0].status, 'Approved');
    assert.ok(byNrc[0].maskedIdentity.includes('10/1'));
    assert.ok(!byNrc[0].maskedIdentity.includes('223344/10/1'));

    const byReqId = lookupCitizenSubmissions('REQ-010', { applications, requests, reports });
    assert.equal(byReqId.length, 1);
    assert.equal(byReqId[0].kind, 'request');

    const byRptEmail = lookupCitizenSubmissions('tip@example.com', { applications, requests, reports });
    assert.equal(byRptEmail.length, 1);
    assert.equal(byRptEmail[0].steps[2].label, 'Escalated to ACC');
  });

  it('ignores short queries under 3 chars and computes timeline steps', () => {
    assert.equal(
      lookupCitizenSubmissions('AP', { applications: [], requests: [], reports: [] }).length,
      0
    );
    const steps = getSubmissionTimelineSteps('application', 'Under Review');
    assert.equal(steps[0].completed, true);
    assert.equal(steps[1].active, true);
    assert.equal(steps[2].completed, false);
  });
});
