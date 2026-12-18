import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_DELETED_REQUEST_KEYS,
  buildDeletedRequestRecord,
  hasRequestDownstreamRecords,
  partitionAdminRequests,
  restoreRequestFromDeleted,
} from './requestArchive';
import { DeletedProjectRequest, ProjectRequest } from '../types';

function makeBaseRequest(overrides: Partial<ProjectRequest> = {}): ProjectRequest {
  return {
    id: 'REQ-001',
    submitterName: 'Mwila Banda',
    submitterContact: '0977123456',
    submitterEmail: 'mwila@example.zm',
    constituency: 'Chawama',
    sector: 'Education',
    name: 'Chawama Community Classroom Block',
    cost: '450000',
    beneficiaries: '600',
    desc: 'Build a 1x3 classroom block with desks and VIP latrines.',
    date: '2026-03-01',
    status: 'Pending',
    votes: 12,
    rejects: 1,
    ...overrides,
  };
}

test('hasRequestDownstreamRecords identifies intake-only vs downstream requests', () => {
  assert.equal(hasRequestDownstreamRecords(makeBaseRequest({ status: 'Pending' })), false);
  assert.equal(
    hasRequestDownstreamRecords(
      makeBaseRequest({
        status: 'Rejected',
        pipelineStage: 'Rejected / Deferred',
      })
    ),
    false
  );
  assert.equal(
    hasRequestDownstreamRecords(
      makeBaseRequest({
        status: 'Pending',
        pipelineStage: 'WDC Intake & Desk Appraisal',
      })
    ),
    false
  );

  assert.equal(hasRequestDownstreamRecords(makeBaseRequest({ status: 'Approved' })), true);
  assert.equal(hasRequestDownstreamRecords(makeBaseRequest({ status: 'Under Review' })), true);
  assert.equal(
    hasRequestDownstreamRecords(makeBaseRequest({ linkedProjectId: 'PRJ-REQ-001' })),
    true
  );
  assert.equal(
    hasRequestDownstreamRecords(
      makeBaseRequest({ pipelineStage: 'CDFC & Field Approval' })
    ),
    true
  );
  assert.equal(
    hasRequestDownstreamRecords(
      makeBaseRequest({
        departmentalReviews: [
          {
            stage: 'WDC Intake & Desk Appraisal',
            department: 'Ward Development Committee',
            reviewedBy: 'WDC Chair',
            meetingOrRefNo: 'WDC-2026-01',
            checksCompleted: ['Ward Priority Verified'],
            remarks: 'Verified ward priority.',
            outcome: 'Approved & Advanced',
            reviewedAt: '2026-03-02',
          },
        ],
      })
    ),
    true
  );
});

test('buildDeletedRequestRecord enforces allowlist keys, trims bounds, and drops stray/undefined properties', () => {
  const oversizedName = 'A'.repeat(350);
  const oversizedConstituency = 'C'.repeat(180);
  const oversizedDeletedBy = 'Admin '.repeat(40);
  const oversizedReason = 'Reason '.repeat(120);

  const rawWithExtra = {
    ...makeBaseRequest({
      name: oversizedName,
      constituency: oversizedConstituency,
      status: 'Approved',
      linkedProjectId: 'PRJ-REQ-001',
    }),
    extraUnexpectedField: 'should-be-stripped',
    decisionEmailSentAt: undefined,
  } as ProjectRequest;

  const archived = buildDeletedRequestRecord(rawWithExtra, {
    deletedBy: oversizedDeletedBy,
    deletionReason: oversizedReason,
    deletedAt: '2026-03-10T12:00:00.000Z',
  });

  const allowedSet = new Set<string>(ALLOWED_DELETED_REQUEST_KEYS);
  for (const key of Object.keys(archived)) {
    assert.equal(allowedSet.has(key), true, `Unexpected key in archived request: ${key}`);
  }
  assert.equal('extraUnexpectedField' in archived, false);
  assert.equal('decisionEmailSentAt' in archived, false);

  assert.equal(archived.name.length, 300);
  assert.equal(archived.constituency.length, 120);
  assert.equal(archived.deletedBy.length, 120);
  assert.equal((archived.deletionReason || '').length, 500);
  assert.equal(archived.hadDownstreamRecords, true);
  assert.equal(archived.deletedAt, '2026-03-10T12:00:00.000Z');
});

test('restoreRequestFromDeleted strips archive metadata and preserves core intake fields', () => {
  const original = makeBaseRequest({
    id: 'REQ-777',
    trackingCode: 'TRK-REQ777-ABCD',
    status: 'Approved',
    linkedProjectId: 'PRJ-REQ-777',
    votes: 24,
  });
  const archived = buildDeletedRequestRecord(original, {
    deletedBy: 'Council Secretary',
    deletionReason: 'Duplicate intake submission',
    deletedAt: '2026-03-15T09:30:00.000Z',
  });

  assert.equal(archived.trackingCode, 'TRK-REQ777-ABCD');
  const restored = restoreRequestFromDeleted(archived);
  assert.equal(restored.id, 'REQ-777');
  assert.equal(restored.trackingCode, 'TRK-REQ777-ABCD');
  assert.equal(restored.status, 'Approved');
  assert.equal(restored.linkedProjectId, 'PRJ-REQ-777');
  assert.equal(restored.votes, 24);
  assert.equal('deletedAt' in restored, false);
  assert.equal('deletedBy' in restored, false);
  assert.equal('deletionReason' in restored, false);
  assert.equal('hadDownstreamRecords' in restored, false);
});

test('partitionAdminRequests separates activeQueue, approved, and sorts deleted newest-first', () => {
  const requests: ProjectRequest[] = [
    makeBaseRequest({ id: 'REQ-1', status: 'Pending' }),
    makeBaseRequest({ id: 'REQ-2', status: 'Approved' }),
    makeBaseRequest({ id: 'REQ-3', status: 'Under Review' }),
    makeBaseRequest({ id: 'REQ-4', status: 'Rejected' }),
    makeBaseRequest({ id: 'REQ-5', status: 'Approved' }),
  ];

  const deleted: DeletedProjectRequest[] = [
    buildDeletedRequestRecord(makeBaseRequest({ id: 'REQ-OLD' }), {
      deletedBy: 'Admin',
      deletedAt: '2026-03-01T08:00:00.000Z',
    }),
    buildDeletedRequestRecord(makeBaseRequest({ id: 'REQ-NEW' }), {
      deletedBy: 'Admin',
      deletedAt: '2026-03-20T14:00:00.000Z',
    }),
  ];

  const partitioned = partitionAdminRequests(requests, deleted);
  assert.deepEqual(
    partitioned.activeQueue.map((r) => r.id),
    ['REQ-1', 'REQ-3', 'REQ-4']
  );
  assert.deepEqual(
    partitioned.approved.map((r) => r.id),
    ['REQ-2', 'REQ-5']
  );
  assert.deepEqual(
    partitioned.deleted.map((r) => r.id),
    ['REQ-NEW', 'REQ-OLD']
  );
});
