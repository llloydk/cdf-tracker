import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrackingDeepLinkUrl,
  filterStoresForTrackerScope,
  generateTrackingCode,
  getRecordTrackingCode,
  getSubmissionTimelineSteps,
  isDashboardRouteInUrl,
  isPrivateTrackingQueryBlocked,
  lookupCitizenSubmissions,
  lookupCitizenSubmissionsMulti,
  maskContact,
  maskNrc,
  parseTrackingRefFromUrl,
  PUBLIC_DASHBOARD_QR_BASE_URL,
} from './statusTracker';
import { extractSmartTrackingEntities, matchesRecordSearch } from './trackingCode';
import { Application, Project, ProjectRequest, Report } from '../types';

describe('statusTracker', () => {
  it('masks NRC and contact details cleanly', () => {
    assert.equal(maskNrc('123456/11/1'), '•••••••11/1');
    assert.equal(maskContact('mwansa@example.com'), 'mw••••@example.com');
    assert.equal(maskContact('0977123456'), '097•••456');
  });

  it('generates distinct tracking codes and Cloudflare /dashboard QR URLs per record', () => {
    const codeA = generateTrackingCode('APP-001');
    const codeB = generateTrackingCode('APP-002');
    const codeReq = generateTrackingCode('REQ-010');

    assert.equal(codeReq, 'TRK-REQ-010-A5WP');
    assert.match(codeA, /^TRK-APP-001-[0-9A-HJ-NP-Z]{4}$/);
    assert.match(codeB, /^TRK-APP-002-[0-9A-HJ-NP-Z]{4}$/);
    assert.notEqual(codeA, codeB);
    assert.notEqual(codeA, codeReq);
    // Calling generateTrackingCode on an already formatted TRK code preserves it cleanly
    assert.equal(generateTrackingCode(codeA), codeA);

    const urlA = buildTrackingDeepLinkUrl('APP-001');
    const urlB = buildTrackingDeepLinkUrl('APP-002');
    assert.equal(urlA, `${PUBLIC_DASHBOARD_QR_BASE_URL}?track=${encodeURIComponent(codeA)}`);
    assert.equal(urlB, `${PUBLIC_DASHBOARD_QR_BASE_URL}?track=${encodeURIComponent(codeB)}`);
    assert.ok(urlA.startsWith('https://zambia-cdf-tracker.kabandal386.workers.dev/dashboard?track='));
    assert.ok(!urlA.includes('netlify.app'));
    assert.notEqual(urlA, urlB);

    const overrideUrl = buildTrackingDeepLinkUrl(
      'APP-001',
      codeA,
      'https://my-cdf.example.workers.dev/dashboard'
    );
    assert.equal(overrideUrl, `https://my-cdf.example.workers.dev/dashboard?track=${encodeURIComponent(codeA)}`);

    assert.equal(getRecordTrackingCode('APP-001', 'TRK-CUSTOM-99'), 'TRK-CUSTOM-99');
  });

  it('parses /dashboard route paths and ?track= parameters', () => {
    assert.equal(isDashboardRouteInUrl('', '/dashboard'), true);
    assert.equal(isDashboardRouteInUrl('?track=TRK-APP-001-ABCD', '/dashboard'), true);
    assert.equal(isDashboardRouteInUrl('', '/dashboard/APP-001'), true);
    assert.equal(isDashboardRouteInUrl('', '/'), false);

    assert.equal(parseTrackingRefFromUrl('?track=TRK-APP-001-ABCD', '/dashboard'), 'TRK-APP-001-ABCD');
    assert.equal(parseTrackingRefFromUrl('', '/dashboard/REQ-010'), 'REQ-010');
    assert.equal(parseTrackingRefFromUrl('', '/dashboard'), null);
  });

  it('finds applications, requests, reports, and projects by full TRK code, partial prefix, QR URL, NRC (with/without slashes), or email', () => {
    const applications: Application[] = [
      {
        id: 'APP-001',
        trackingCode: 'TRK-APP-001-TEST',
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
    const projects: Project[] = [
      {
        id: 'P001',
        name: 'Kabwata Clinic Maternity Wing',
        constituency: 'Kabwata',
        province: 'Lusaka',
        sector: 'Health',
        budget: 450000,
        spent: 225000,
        pct: 50,
        status: 'ongoing',
        mp: 'Hon. Andrew Tayengwa',
      },
    ];

    const byNrc = lookupCitizenSubmissions('223344/10/1', { applications, requests, reports, projects });
    assert.equal(byNrc.length, 1);
    assert.equal(byNrc[0].status, 'Approved');
    assert.equal(byNrc[0].trackingCode, 'TRK-APP-001-TEST');
    assert.ok(byNrc[0].maskedIdentity.includes('10/1'));
    assert.ok(!byNrc[0].maskedIdentity.includes('223344/10/1'));

    const bySlashlessNrc = lookupCitizenSubmissions('223344101', { applications, requests, reports, projects });
    assert.equal(bySlashlessNrc.length, 1);
    assert.equal(bySlashlessNrc[0].id, 'APP-001');

    const byTrackingCode = lookupCitizenSubmissions('TRK-APP-001-TEST', { applications, requests, reports, projects });
    assert.equal(byTrackingCode.length, 1);
    assert.equal(byTrackingCode[0].id, 'APP-001');

    // Full canonical code TRK-REQ-010-A5WP, prefix TRK-REQ-010, raw REQ-010, Cloudflare QR URL, and legacy Netlify QR URL all match REQ-010
    for (const q of [
      'REQ-010',
      'REF: REQ-010',
      'TRK-REQ-010',
      'TRK-REQ-010-A5WP',
      'CODE: TRK-REQ-010-A5WP',
      'https://zambia-cdf-tracker.kabandal386.workers.dev/dashboard?track=TRK-REQ-010-A5WP',
      'http://zambia-cdf-tracker-system.netlify.app/dashboard?track=TRK-REQ-010-A5WP',
    ]) {
      const found = lookupCitizenSubmissions(q, { applications, requests, reports, projects });
      assert.equal(found.length, 1, `Expected 1 result for query "${q}"`);
      assert.equal(found[0].id, 'REQ-010');
      assert.equal(found[0].trackingCode, 'TRK-REQ-010-A5WP');
    }

    const multi = lookupCitizenSubmissionsMulti(['TRK-REQ-010-A5WP', '223344/10/1'], {
      applications,
      requests,
      reports,
      projects,
    });
    assert.equal(multi.results.length, 2);
    assert.equal(multi.matchedQuery, 'TRK-REQ-010-A5WP');

    const projCode = generateTrackingCode('P001');
    const byProjCode = lookupCitizenSubmissions(projCode, { applications, requests, reports, projects });
    assert.equal(byProjCode.length, 1);
    assert.equal(byProjCode[0].kind, 'project');
    assert.equal(byProjCode[0].id, 'P001');

    const byRptEmail = lookupCitizenSubmissions('tip@example.com', { applications, requests, reports, projects });
    assert.equal(byRptEmail.length, 1);
    assert.equal(byRptEmail[0].steps[2].label, 'Escalated to ACC');
  });

  it('extracts NRC, tracking codes, TPINs, phone, email, and receipt info from scanned text', () => {
    const sample =
      'Verify pass at https://zambia-cdf-tracker.kabandal386.workers.dev/dashboard?track=TRK-REQ-010-A5WP | Applicant NRC 234561 10 1 | TPIN 1004201379 | INV-ZCR-4410 | K45,500 | Call +260 977 451 209 or mwansa@cdf.zm';
    const entities = extractSmartTrackingEntities(sample);
    assert.deepEqual(entities.trackingCodes, ['TRK-REQ-010-A5WP']);
    assert.ok(entities.referenceIds.includes('REQ-010'));
    assert.equal(entities.nrc, '234561/10/1');
    assert.equal(entities.tpin, '1004201379');
    assert.equal(entities.phone, '+260977451209');
    assert.equal(entities.email, 'mwansa@cdf.zm');
    assert.equal(entities.receiptNo, 'INV-ZCR-4410');
    assert.equal(entities.amountZmw, 45500);
    assert.equal(entities.suggestedQuery, 'TRK-REQ-010-A5WP');

    assert.equal(
      matchesRecordSearch('TRK-REQ-010-A5WP', { id: 'REQ-010', textFields: ['Kabwata Borehole'] }),
      true
    );
    assert.equal(
      matchesRecordSearch('TRK-REQ-010', { id: 'REQ-010', textFields: ['Kabwata Borehole'] }),
      true
    );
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

  it('blocks other people from tracking personal requests, reports, applications, or bids while keeping public projects open', () => {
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
        linkedProjectId: 'P001',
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
    const projects: Project[] = [
      {
        id: 'P001',
        sourceRequestId: 'REQ-010',
        name: 'Kabwata Clinic Maternity Wing',
        constituency: 'Kabwata',
        province: 'Lusaka',
        sector: 'Health',
        budget: 450000,
        spent: 225000,
        pct: 50,
        status: 'ongoing',
        mp: 'Hon. Andrew Tayengwa',
      },
    ];
    const fullStores = { applications, requests, reports, projects };

    // Anonymous public scanner visitor (no email, no saved device refs)
    const publicScope = { isAdminOfficer: false, viewerEmail: null, ownedRefIds: [] };
    const publicStores = filterStoresForTrackerScope(fullStores, publicScope);

    // Public project IS openly trackable
    const openProj = lookupCitizenSubmissions('P001', publicStores, { hideProjectSourceRequestIds: true });
    assert.equal(openProj.length, 1);
    assert.equal(openProj[0].kind, 'project');
    assert.equal(isPrivateTrackingQueryBlocked('P001', fullStores, publicStores, publicScope), false);

    // Another person's request, report, application, NRC, and email are strictly BLOCKED
    for (const q of ['REQ-010', 'TRK-REQ-010-A5WP', 'RPT-003', 'APP-001', '223344/10/1', 'tip@example.com']) {
      const hits = lookupCitizenSubmissions(q, publicStores, { hideProjectSourceRequestIds: true });
      assert.equal(hits.length, 0, `Public scanner must NOT return "${q}"`);
      assert.equal(
        isPrivateTrackingQueryBlocked(q, fullStores, publicStores, publicScope),
        true,
        `Public scanner must flag "${q}" as privacy-blocked`
      );
    }

    // Signed-in citizen sees their own APP-001 + public P001, NOT Banda's REQ-010 or anonymous RPT-003
    const citizenScope = { isAdminOfficer: false, viewerEmail: 'mwansa@example.com', ownedRefIds: [] };
    const citizenStores = filterStoresForTrackerScope(fullStores, citizenScope);
    assert.equal(lookupCitizenSubmissions('APP-001', citizenStores, { hideProjectSourceRequestIds: true }).length, 1);
    assert.equal(lookupCitizenSubmissions('P001', citizenStores, { hideProjectSourceRequestIds: true }).length, 1);
    assert.equal(lookupCitizenSubmissions('REQ-010', citizenStores, { hideProjectSourceRequestIds: true }).length, 0);
    assert.equal(lookupCitizenSubmissions('RPT-003', citizenStores, { hideProjectSourceRequestIds: true }).length, 0);

    // Admin officer retains full verification access
    const adminScope = { isAdminOfficer: true };
    const adminStores = filterStoresForTrackerScope(fullStores, adminScope);
    assert.equal(lookupCitizenSubmissions('REQ-010', adminStores).length, 2);
    assert.equal(lookupCitizenSubmissions('RPT-003', adminStores).length, 1);
    assert.equal(lookupCitizenSubmissions('APP-001', adminStores).length, 1);
    assert.equal(isPrivateTrackingQueryBlocked('RPT-003', fullStores, adminStores, adminScope), false);
  });
});

