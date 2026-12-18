import { DeletedProjectRequest, ProjectRequest } from '../types';

export const ALLOWED_DELETED_REQUEST_KEYS = [
  'id',
  'submitterName',
  'submitterContact',
  'submitterEmail',
  'constituency',
  'sector',
  'name',
  'cost',
  'beneficiaries',
  'desc',
  'date',
  'status',
  'votes',
  'rejects',
  'comments',
  'voters',
  'pipelineStage',
  'stageUpdatedAt',
  'stageHistory',
  'departmentalReviews',
  'linkedProjectId',
  'adminDecisionNote',
  'decisionEmailSentAt',
  'decisionEmailStatus',
  'deletedAt',
  'deletedBy',
  'deletionReason',
  'hadDownstreamRecords',
  'trackingCode',
] as const;

const VALID_STATUSES: ReadonlyArray<ProjectRequest['status']> = [
  'Pending',
  'Approved',
  'Rejected',
  'Under Review',
];

function trimToMax(value: unknown, maxLen: number, fallback = ''): string {
  const str = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
  const base = str || fallback;
  return base.slice(0, maxLen);
}

/**
 * Determines whether a Citizen ProjectRequest already has downstream departmental or
 * public registry records (approved, appraised, procured, contracted, or promoted).
 */
export function hasRequestDownstreamRecords(
  req: Pick<ProjectRequest, 'status' | 'pipelineStage' | 'linkedProjectId' | 'departmentalReviews'>
): boolean {
  if (req.status === 'Approved' || req.status === 'Under Review') return true;
  if (req.linkedProjectId) return true;
  if (Array.isArray(req.departmentalReviews) && req.departmentalReviews.length > 0) return true;
  if (
    req.pipelineStage &&
    req.pipelineStage !== 'WDC Intake & Desk Appraisal' &&
    req.pipelineStage !== 'Rejected / Deferred'
  ) {
    return true;
  }
  return false;
}

/**
 * Builds a schema-aligned DeletedProjectRequest payload for the `deleted_requests`
 * Firestore collection, enforcing strict allowlist keys and length constraints.
 */
export function buildDeletedRequestRecord(
  req: ProjectRequest,
  opts: {
    deletedBy: string;
    deletionReason?: string;
    hadDownstreamRecords?: boolean;
    deletedAt?: string;
  }
): DeletedProjectRequest {
  const status: ProjectRequest['status'] = VALID_STATUSES.includes(req.status)
    ? req.status
    : 'Pending';

  const clean: Record<string, unknown> = {
    id: trimToMax(req.id, 128),
    submitterName: trimToMax(req.submitterName, 160, 'Citizen'),
    submitterContact: trimToMax(req.submitterContact, 120, 'Not provided'),
    constituency: trimToMax(req.constituency, 120, 'Lusaka Central'),
    sector: trimToMax(req.sector, 160, 'Community'),
    name: trimToMax(req.name, 300, 'Untitled Request'),
    cost: trimToMax(req.cost, 64, '0'),
    beneficiaries: trimToMax(req.beneficiaries, 64, '0'),
    desc: trimToMax(req.desc, 4000, ''),
    date: trimToMax(req.date, 32, new Date().toISOString().split('T')[0]),
    status,
    deletedAt: trimToMax(opts.deletedAt || new Date().toISOString(), 64),
    deletedBy: trimToMax(opts.deletedBy, 120, 'CDF Admin'),
    hadDownstreamRecords: Boolean(
      opts.hadDownstreamRecords ?? hasRequestDownstreamRecords(req)
    ),
  };

  if (req.submitterEmail?.trim()) {
    clean.submitterEmail = trimToMax(req.submitterEmail, 200);
  }
  if (typeof req.votes === 'number' && Number.isFinite(req.votes)) {
    clean.votes = Math.max(0, req.votes);
  }
  if (typeof req.rejects === 'number' && Number.isFinite(req.rejects)) {
    clean.rejects = Math.max(0, req.rejects);
  }
  if (Array.isArray(req.comments) && req.comments.length > 0) {
    clean.comments = req.comments;
  }
  if (req.voters && typeof req.voters === 'object') {
    clean.voters = req.voters;
  }
  if (req.pipelineStage) {
    clean.pipelineStage = trimToMax(req.pipelineStage, 120);
  }
  if (req.stageUpdatedAt) {
    clean.stageUpdatedAt = trimToMax(req.stageUpdatedAt, 32);
  }
  if (Array.isArray(req.stageHistory) && req.stageHistory.length > 0) {
    clean.stageHistory = req.stageHistory;
  }
  if (Array.isArray(req.departmentalReviews) && req.departmentalReviews.length > 0) {
    clean.departmentalReviews = req.departmentalReviews;
  }
  if (req.linkedProjectId) {
    clean.linkedProjectId = trimToMax(req.linkedProjectId, 128);
  }
  if (req.adminDecisionNote) {
    clean.adminDecisionNote = trimToMax(req.adminDecisionNote, 1000);
  }
  if (req.decisionEmailSentAt) {
    clean.decisionEmailSentAt = trimToMax(req.decisionEmailSentAt, 64);
  }
  if (req.decisionEmailStatus) {
    clean.decisionEmailStatus = req.decisionEmailStatus;
  }
  if (opts.deletionReason?.trim()) {
    clean.deletionReason = trimToMax(opts.deletionReason, 500);
  }
  if (req.trackingCode?.trim()) {
    clean.trackingCode = trimToMax(req.trackingCode, 64);
  }

  return clean as unknown as DeletedProjectRequest;
}

/**
 * Strips archive-only metadata so a deleted request restores cleanly into `requests`.
 */
export function restoreRequestFromDeleted(deleted: DeletedProjectRequest): ProjectRequest {
  const {
    deletedAt: _deletedAt,
    deletedBy: _deletedBy,
    deletionReason: _deletionReason,
    hadDownstreamRecords: _hadDownstreamRecords,
    ...rest
  } = deleted;
  return rest;
}

export interface PartitionedRequestsResult {
  activeQueue: ProjectRequest[];
  approved: ProjectRequest[];
  deleted: DeletedProjectRequest[];
}

export function partitionAdminRequests(
  requests: ReadonlyArray<ProjectRequest>,
  deletedRequests: ReadonlyArray<DeletedProjectRequest>
): PartitionedRequestsResult {
  const approved: ProjectRequest[] = [];
  const activeQueue: ProjectRequest[] = [];

  for (const r of requests) {
    if (r.status === 'Approved') {
      approved.push(r);
    } else {
      activeQueue.push(r);
    }
  }

  const deleted = [...deletedRequests].sort((a, b) =>
    (b.deletedAt || '').localeCompare(a.deletedAt || '')
  );

  return { activeQueue, approved, deleted };
}
