import {
  Application,
  ContractorTenderApplication,
  Project,
  ProjectRequest,
  Report,
} from '../types';
import { calculateProjectMetrics } from './cdfCalculations';
import {
  PROJECT_PIPELINE_STAGES,
  resolveApplicationStage,
  resolveRequestStage,
  SUPPORT_PIPELINE_STAGES,
} from './systematicPipeline';
import { resolveTenderStage, TENDER_PIPELINE_STAGES } from './tenderPipeline';
import { getStageRouteDescriptor, StageRouteDescriptor } from './stageWorkflowRouting';
import {
  generateTrackingCode,
  getRecordTrackingCode,
  matchesRecordSearch,
  normalizeTrackingSearchQuery,
} from './trackingCode';

export { generateTrackingCode, getRecordTrackingCode };

export type TrackedSubmissionKind = 'application' | 'request' | 'report' | 'tender' | 'project';

export const DEFAULT_CLOUDFLARE_APP_ORIGIN =
  'https://zambia-cdf-tracker.kabandal386.workers.dev';

export const DEFAULT_CLOUDFLARE_DASHBOARD_BASE_URL =
  `${DEFAULT_CLOUDFLARE_APP_ORIGIN}/dashboard`;

function sanitizeBaseOrigin(raw?: string): string {
  const clean = (raw || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

/**
 * Resolves the public `/dashboard` base URL used when generating QR verification links.
 * Always directs scans straight to `https://zambia-cdf-tracker.kabandal386.workers.dev/dashboard`
 * unless explicitly overridden with `VITE_PUBLIC_APP_URL`.
 */
export function resolvePublicDashboardBaseUrl(): string {
  const viteEnvUrl =
    typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_PUBLIC_APP_URL;
  const nodeEnvUrl =
    typeof process !== 'undefined' ? process.env?.VITE_PUBLIC_APP_URL : '';
  const configuredOrigin = sanitizeBaseOrigin(viteEnvUrl || nodeEnvUrl);
  if (configuredOrigin) {
    return `${configuredOrigin}/dashboard`;
  }

  return DEFAULT_CLOUDFLARE_DASHBOARD_BASE_URL;
}

export const PUBLIC_DASHBOARD_QR_BASE_URL = resolvePublicDashboardBaseUrl();

export interface TrackedSubmissionResult {
  kind: TrackedSubmissionKind;
  id: string;
  trackingCode: string;
  title: string;
  constituency: string;
  status: string;
  pipelineStage?: string;
  linkedProjectId?: string;
  date: string;
  amountLabel?: string;
  maskedIdentity: string;
  steps: Array<{ label: string; completed: boolean; active: boolean }>;
  nextGuidance: string;
  adminDecisionNote?: string;
  decisionEmailStatus?: string;
  route?: StageRouteDescriptor;
}

export interface RecentSubmissionRef {
  id: string;
  trackingCode?: string;
  kind: TrackedSubmissionKind;
  label: string;
  constituency: string;
  savedAt: string;
}

export const RECENT_REFS_STORAGE_KEY = 'cdf_recent_submission_refs_v1';

const _TRACKING_CODE_REEXPORT_CHECK = true;
void _TRACKING_CODE_REEXPORT_CHECK;

export function maskNrc(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return 'Masked';
  if (clean.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

export function maskContact(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return 'Not provided';
  if (clean.includes('@')) {
    const [local, domain] = clean.split('@');
    if (!domain) return '•••';
    const prefix = local.slice(0, 2);
    return `${prefix}${'•'.repeat(Math.max(2, local.length - 2))}@${domain}`;
  }
  if (clean.length <= 4) return '••••';
  return `${clean.slice(0, 3)}•••${clean.slice(-3)}`;
}

export function getSubmissionTimelineSteps(
  kind: TrackedSubmissionKind,
  status: string,
  pipelineStage?: string
): Array<{ label: string; completed: boolean; active: boolean }> {
  const s = (status || '').toLowerCase();
  if (kind === 'project') {
    const isComplete = s === 'complete';
    const isOngoing = s === 'ongoing';
    const isStalled = s === 'stalled';
    return [
      { label: 'Registry Charter', completed: true, active: s === 'planned' },
      { label: 'Procurement & Mobilization', completed: isOngoing || isStalled || isComplete, active: isOngoing || isStalled },
      {
        label: isStalled ? 'Stalled · Audit Flagged' : isComplete ? 'Completed & Handed Over' : 'Delivery & Handover',
        completed: isComplete || isStalled,
        active: isComplete || isStalled,
      },
    ];
  }

  if (kind === 'report') {
    const isUnderReview = s.includes('review');
    const isEscalatedOrClosed = s.includes('acc') || s.includes('closed');
    return [
      { label: 'Received', completed: true, active: s === 'received' },
      { label: 'Under Review', completed: isUnderReview || isEscalatedOrClosed, active: isUnderReview },
      {
        label: s.includes('acc') ? 'Escalated to ACC' : s.includes('closed') ? 'Closed' : 'ACC / Outcome',
        completed: isEscalatedOrClosed,
        active: isEscalatedOrClosed,
      },
    ];
  }

  if (kind === 'tender') {
    const resolvedTender = pipelineStage
      ? (pipelineStage as (typeof TENDER_PIPELINE_STAGES)[number] | 'Rejected / Disqualified')
      : resolveTenderStage({ status: (status || 'Pending') as ContractorTenderApplication['status'] });
    if (resolvedTender === 'Rejected / Disqualified') {
      return [
        { label: 'Bid Received & TPIN Screening', completed: true, active: false },
        { label: 'WDC & Technical Evaluation', completed: true, active: false },
        { label: 'Rejected / Disqualified', completed: true, active: true },
      ];
    }
    const activeIdx = Math.max(0, TENDER_PIPELINE_STAGES.indexOf(resolvedTender));
    return TENDER_PIPELINE_STAGES.map((label, idx) => ({
      label,
      completed: idx <= activeIdx,
      active: idx === activeIdx,
    }));
  }

  if (kind === 'application') {
    const resolved = pipelineStage
      ? (pipelineStage as (typeof SUPPORT_PIPELINE_STAGES)[number] | 'Rejected / Deferred')
      : resolveApplicationStage({ status: (status || 'Pending') as Application['status'] });
    if (resolved === 'Rejected / Deferred') {
      return [
        { label: 'Intake & WDC Screening', completed: true, active: false },
        { label: 'CDFC & PLGO Approval', completed: true, active: false },
        { label: 'Rejected / Deferred', completed: true, active: true },
      ];
    }
    const activeIdx = Math.max(0, SUPPORT_PIPELINE_STAGES.indexOf(resolved));
    return SUPPORT_PIPELINE_STAGES.map((label, idx) => ({
      label,
      completed: idx <= activeIdx,
      active: idx === activeIdx,
    }));
  }

  const resolvedReq = pipelineStage
    ? (pipelineStage as (typeof PROJECT_PIPELINE_STAGES)[number] | 'Rejected / Deferred')
    : resolveRequestStage({ status: (status || 'Pending') as ProjectRequest['status'] });
  if (resolvedReq === 'Rejected / Deferred') {
    return [
      { label: 'WDC Intake & Desk Appraisal', completed: true, active: false },
      { label: 'CDFC & Field Approval', completed: true, active: false },
      { label: 'Rejected / Deferred', completed: true, active: true },
    ];
  }
  const activeIdx = Math.max(0, PROJECT_PIPELINE_STAGES.indexOf(resolvedReq));
  return PROJECT_PIPELINE_STAGES.map((label, idx) => ({
    label,
    completed: idx <= activeIdx,
    active: idx === activeIdx,
  }));
}

function getNextGuidance(
  kind: TrackedSubmissionKind,
  status: string,
  pipelineStage?: string,
  linkedProjectId?: string,
  route?: StageRouteDescriptor
): string {
  const s = (status || '').toLowerCase();
  if (kind === 'project') {
    if (s === 'complete') return 'Project verified complete in the public registry & constituency ledger.';
    if (s === 'stalled') return 'Project marked Stalled — flagged for constituency oversight & corrective action.';
    if (s === 'ongoing') return 'Active works underway. Inspect daily logs, milestone photos, and IPC disbursements.';
    return 'Planned project registered in constituency allocation schedule awaiting mobilization.';
  }

  if (kind === 'report') {
    if (s.includes('acc')) return 'Case has been escalated to the Anti-Corruption Commission (ACC) for investigation.';
    if (s.includes('closed')) return 'Investigation closed. Keep your tracking code if further evidence arises.';
    if (s.includes('review')) return 'Audit officers are reviewing uploaded evidence and project ledger entries.';
    return 'Report logged securely. Whistleblower identity remains confidential.';
  }

  if (route) {
    if (kind === 'request' && route.isFinalStage && linkedProjectId) {
      return `${route.citizenIndication} Project ID: ${linkedProjectId}.`;
    }
    if (kind === 'tender' && route.isFinalStage && linkedProjectId) {
      return `${route.citizenIndication} Project ID: ${linkedProjectId}.`;
    }
    return route.citizenIndication;
  }

  if (
    pipelineStage === 'Rejected / Deferred' ||
    pipelineStage === 'Rejected / Disqualified' ||
    s === 'rejected'
  ) {
    return 'Not approved in the current tranche. Review eligibility criteria and resubmit in the next cycle.';
  }

  return 'Submission queued. Check back using your Tracking Code, Reference ID, or NRC.';
}

export interface SubmissionStores {
  applications: Application[];
  requests: ProjectRequest[];
  reports: Report[];
  tenderBids?: ContractorTenderApplication[];
  projects?: Project[];
}

export interface TrackerAccessScope {
  /** Signed-in admin or constituency officer can verify any record. */
  isAdminOfficer: boolean;
  /** Signed-in citizen email (exact case-insensitive match grants access to own records). */
  viewerEmail?: string | null;
  /** Record IDs saved locally on the device where the user submitted them. */
  ownedRefIds?: ReadonlySet<string> | string[];
}

function toRefIdSet(ownedRefIds?: ReadonlySet<string> | string[]): Set<string> {
  if (!ownedRefIds) return new Set();
  if (Array.isArray(ownedRefIds)) {
    return new Set(ownedRefIds.map((id) => (id || '').trim().toLowerCase()).filter(Boolean));
  }
  return new Set(Array.from(ownedRefIds).map((id) => id.trim().toLowerCase()));
}

/**
 * Filters record stores according to who is scanning/searching:
 * - Authorized admin officers can verify all records.
 * - Public visitors & regular citizens can ALWAYS track open public CDF projects,
 *   plus ONLY personal applications/requests/reports/tender bids that belong to them
 *   (matching their signed-in email or saved on the device that submitted them).
 */
export function filterStoresForTrackerScope(
  stores: SubmissionStores,
  scope: TrackerAccessScope
): SubmissionStores {
  if (scope.isAdminOfficer) {
    return stores;
  }

  const viewerEmail = (scope.viewerEmail || '').trim().toLowerCase();
  const ownedIds = toRefIdSet(scope.ownedRefIds);

  const ownsById = (id?: string) => Boolean(id && ownedIds.has(id.trim().toLowerCase()));
  const ownsByEmail = (email?: string) =>
    Boolean(viewerEmail && email && email.trim().toLowerCase() === viewerEmail);

  return {
    projects: stores.projects || [],
    applications: (stores.applications || []).filter(
      (app) => ownsById(app.id) || ownsByEmail(app.email)
    ),
    requests: (stores.requests || []).filter(
      (req) => ownsById(req.id) || ownsByEmail(req.submitterEmail)
    ),
    reports: (stores.reports || []).filter(
      (rep) => ownsById(rep.id) || ownsByEmail(rep.email)
    ),
    tenderBids: (stores.tenderBids || []).filter(
      (bid) => ownsById(bid.id) || ownsByEmail(bid.email)
    ),
  };
}

const PRIVATE_REF_PREFIX_RE = /^(?:TRK-)?(?:REQ|RPT|APP|BID)-/i;
const NRC_PATTERN_RE = /^\d{5,6}\s*[/\-\s]?\s*\d{2}\s*[/\-\s]?\s*\d$/;

/**
 * Detects when a non-admin visitor tries to look up a personal request, report,
 * application, or bid that does not belong to them. Never returns any record data.
 */
export function isPrivateTrackingQueryBlocked(
  rawQueryOrCandidates: string | Array<string | null | undefined>,
  fullStores: SubmissionStores,
  scopedStores: SubmissionStores,
  scope: TrackerAccessScope
): boolean {
  if (scope.isAdminOfficer) return false;

  const candidates = Array.isArray(rawQueryOrCandidates)
    ? rawQueryOrCandidates
    : [rawQueryOrCandidates];

  const scopedKeys = new Set<string>();
  for (const cand of candidates) {
    const clean = (cand || '').trim();
    if (clean.length < 3) continue;
    for (const r of lookupCitizenSubmissions(clean, scopedStores, { hideProjectSourceRequestIds: true })) {
      scopedKeys.add(`${r.kind}:${r.id}`);
    }
  }

  // If the query legitimately matches an open public project (or the viewer's own submission),
  // never flag it as blocked even if a hidden private request also links to that public project.
  if (scopedKeys.size > 0) {
    return false;
  }

  for (const cand of candidates) {
    const clean = normalizeTrackingSearchQuery(cand || '');
    if (clean.length < 3) continue;

    // Check if the query actually hit a private record that was filtered out by scope
    const fullHits = lookupCitizenSubmissions(clean, fullStores);
    const hasBlockedPrivateHit = fullHits.some((hit) => hit.kind !== 'project');
    if (hasBlockedPrivateHit) return true;

    // Even if not present in current slice, flag obvious personal tracking prefixes / NRCs
    if (PRIVATE_REF_PREFIX_RE.test(clean) || NRC_PATTERN_RE.test(clean)) {
      return true;
    }
  }

  return false;
}

export function lookupCitizenSubmissions(
  rawQuery: string,
  stores: SubmissionStores,
  options?: { hideProjectSourceRequestIds?: boolean }
): TrackedSubmissionResult[] {
  const normalizedQuery = normalizeTrackingSearchQuery(rawQuery);
  const q = normalizedQuery.trim().toLowerCase();
  if (!q || q.length < 3) return [];

  const results: TrackedSubmissionResult[] = [];
  const seen = new Set<string>();

  for (const app of stores.applications) {
    const trackingCode = getRecordTrackingCode(app.id, app.trackingCode);
    const matches = matchesRecordSearch(normalizedQuery, {
      id: app.id,
      trackingCode,
      nrc: app.nrc,
      phone: app.contact,
      email: app.email,
      textFields: [app.applicantName, app.businessName, app.institution],
    });

    if (matches && !seen.has(`application:${app.id}`)) {
      seen.add(`application:${app.id}`);
      const stage = resolveApplicationStage(app);
      const route = getStageRouteDescriptor('application', stage, app.category);
      results.push({
        kind: 'application',
        id: app.id,
        trackingCode,
        title: `${app.category} — ${app.businessName || app.institution || app.farmingType || app.purpose || 'CDF Support'}`.slice(0, 90),
        constituency: app.constituency,
        status: app.status,
        pipelineStage: stage,
        date: app.date,
        amountLabel: app.amount ? `K${Number(app.amount).toLocaleString()}` : undefined,
        maskedIdentity: `NRC ${maskNrc(app.nrc)} · ${maskContact(app.email || app.contact)}`,
        steps: getSubmissionTimelineSteps('application', app.status, stage),
        nextGuidance: getNextGuidance('application', app.status, stage, undefined, route),
        adminDecisionNote: app.adminDecisionNote,
        decisionEmailStatus: app.decisionEmailStatus,
        route,
      });
    }
  }

  for (const req of stores.requests) {
    const trackingCode = getRecordTrackingCode(req.id, req.trackingCode);
    const matches = matchesRecordSearch(normalizedQuery, {
      id: req.id,
      trackingCode,
      extraIds: [req.linkedProjectId],
      phone: req.submitterContact,
      email: req.submitterEmail,
      textFields: [req.name, req.submitterName],
    });

    if (matches && !seen.has(`request:${req.id}`)) {
      seen.add(`request:${req.id}`);
      const stage = resolveRequestStage(req);
      const route = getStageRouteDescriptor('request', stage);
      results.push({
        kind: 'request',
        id: req.id,
        trackingCode,
        title: req.name,
        constituency: req.constituency,
        status: req.status,
        pipelineStage: stage,
        linkedProjectId: req.linkedProjectId,
        date: req.date,
        amountLabel: req.cost ? `Est. K${Number(req.cost).toLocaleString()}` : undefined,
        maskedIdentity: `${req.submitterName || 'Citizen'} · ${maskContact(req.submitterEmail || req.submitterContact)}`,
        steps: getSubmissionTimelineSteps('request', req.status, stage),
        nextGuidance: getNextGuidance('request', req.status, stage, req.linkedProjectId, route),
        adminDecisionNote: req.adminDecisionNote,
        decisionEmailStatus: req.decisionEmailStatus,
        route,
      });
    }
  }

  for (const rep of stores.reports) {
    const trackingCode = getRecordTrackingCode(rep.id, rep.trackingCode);
    const matches = matchesRecordSearch(normalizedQuery, {
      id: rep.id,
      trackingCode,
      phone: rep.contact,
      email: rep.email,
      textFields: [rep.proj, rep.type],
    });

    if (matches && !seen.has(`report:${rep.id}`)) {
      seen.add(`report:${rep.id}`);
      results.push({
        kind: 'report',
        id: rep.id,
        trackingCode,
        title: `${rep.type} (${rep.proj || 'General'})`,
        constituency: rep.constituency,
        status: rep.status,
        date: rep.date,
        amountLabel: rep.amount || undefined,
        maskedIdentity: `Confidential · ${maskContact(rep.email || rep.contact)}`,
        steps: getSubmissionTimelineSteps('report', rep.status),
        nextGuidance: getNextGuidance('report', rep.status),
      });
    }
  }

  for (const bid of stores.tenderBids || []) {
    const trackingCode = getRecordTrackingCode(bid.id, bid.trackingCode);
    const matches = matchesRecordSearch(normalizedQuery, {
      id: bid.id,
      trackingCode,
      extraIds: [bid.tenderCode, bid.linkedProjectId],
      tpin: bid.tpin,
      email: bid.email,
      phone: bid.phone,
      textFields: [bid.companyName, bid.tenderTitle, bid.contactPerson],
    });

    if (matches && !seen.has(`tender:${bid.id}`)) {
      seen.add(`tender:${bid.id}`);
      const stage = resolveTenderStage(bid);
      const route = getStageRouteDescriptor('tender', stage);
      results.push({
        kind: 'tender',
        id: bid.id,
        trackingCode,
        title: `${bid.companyName} — ${bid.tenderTitle}`.slice(0, 90),
        constituency: bid.constituency,
        status: bid.status,
        pipelineStage: stage,
        linkedProjectId: bid.linkedProjectId,
        date: bid.submittedDate,
        amountLabel: bid.bidAmount ? `Bid K${Number(bid.bidAmount).toLocaleString()}` : undefined,
        maskedIdentity: `TPIN ${maskNrc(bid.tpin)} · ${bid.nccGrade} · ${maskContact(bid.email || bid.phone)}`,
        steps: getSubmissionTimelineSteps('tender', bid.status, stage),
        nextGuidance: getNextGuidance('tender', bid.status, stage, bid.linkedProjectId, route),
        route,
      });
    }
  }

  for (const proj of stores.projects || []) {
    const trackingCode = getRecordTrackingCode(proj.id, proj.trackingCode);
    const matches = matchesRecordSearch(normalizedQuery, {
      id: proj.id,
      trackingCode,
      extraIds: options?.hideProjectSourceRequestIds ? [] : [proj.sourceRequestId],
      textFields: [proj.name, proj.contractor, proj.mp],
    });

    if (matches && !seen.has(`project:${proj.id}`)) {
      seen.add(`project:${proj.id}`);
      const metrics = calculateProjectMetrics(proj);
      const stageLabel =
        proj.status === 'complete'
          ? 'Completed · Live in Public Registry'
          : proj.status === 'stalled'
            ? 'Stalled · Audit Oversight'
            : proj.status === 'ongoing'
              ? `Active Implementation (${metrics.utilizationPct.toFixed(0)}% spent)`
              : 'Planned · Registered in Constituency';

      results.push({
        kind: 'project',
        id: proj.id,
        trackingCode,
        title: proj.name,
        constituency: proj.constituency,
        status: proj.status,
        pipelineStage: stageLabel,
        linkedProjectId: proj.id,
        date: proj.lastUpdated || '2026',
        amountLabel: `Budget K${Math.round(metrics.budget).toLocaleString()} · Spent K${Math.round(metrics.spent).toLocaleString()}`,
        maskedIdentity: `${proj.sector} · ${proj.contractor || proj.mp}`,
        steps: getSubmissionTimelineSteps('project', proj.status),
        nextGuidance: getNextGuidance('project', proj.status),
      });
    }
  }

  return results;
}

export function lookupCitizenSubmissionsMulti(
  candidateQueries: Array<string | null | undefined>,
  stores: SubmissionStores,
  options?: { hideProjectSourceRequestIds?: boolean }
): { matchedQuery: string | null; results: TrackedSubmissionResult[] } {
  const combined: TrackedSubmissionResult[] = [];
  const seen = new Set<string>();
  let matchedQuery: string | null = null;

  for (const cand of candidateQueries) {
    const clean = (cand || '').trim();
    if (clean.length < 3) continue;
    const found = lookupCitizenSubmissions(clean, stores, options);
    if (found.length > 0 && !matchedQuery) {
      matchedQuery = normalizeTrackingSearchQuery(clean);
    }
    for (const item of found) {
      const key = `${item.kind}:${item.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(item);
      }
    }
  }
  return { matchedQuery, results: combined };
}

export function loadRecentSubmissionRefs(): RecentSubmissionRef[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_REFS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecentSubmissionRef(item: RecentSubmissionRef): RecentSubmissionRef[] {
  const existing = loadRecentSubmissionRefs().filter((x) => x.id !== item.id);
  const enriched: RecentSubmissionRef = {
    ...item,
    trackingCode: item.trackingCode || generateTrackingCode(item.id),
  };
  const next = [enriched, ...existing].slice(0, 12);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(RECENT_REFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export type CitizenDecisionCategory = 'Approved' | 'Rejected' | 'Under Review';

export function resolveCitizenDecisionBadge(
  status: string,
  pipelineStage?: string
): {
  category: CitizenDecisionCategory;
  headline: string;
} {
  const s = (status || '').toLowerCase();
  const stage = (pipelineStage || '').toLowerCase();

  if (
    s.includes('reject') ||
    s.includes('disqualif') ||
    s === 'stalled' ||
    stage.includes('reject') ||
    stage.includes('disqualif') ||
    stage.includes('deferred') ||
    stage.includes('stalled')
  ) {
    return {
      category: 'Rejected',
      headline: s === 'stalled' ? 'Stalled / Escalated Oversight' : 'Not Approved / Deferred',
    };
  }

  if (
    s.includes('approved') ||
    s.includes('paid') ||
    s.includes('closed') ||
    s === 'complete' ||
    s === 'ongoing' ||
    stage.includes('funding released') ||
    stage.includes('funding & treasury release') ||
    stage.includes('active tracking') ||
    stage.includes('live in public registry') ||
    stage.includes('active contract delivery') ||
    stage.includes('mobilization & ipc tracking')
  ) {
    return {
      category: 'Approved',
      headline:
        s === 'complete'
          ? 'Completed · Verified in Registry'
          : s === 'ongoing'
            ? 'Active Project in Registry'
            : s.includes('paid') || stage.includes('released')
              ? 'Approved · Funds Released'
              : 'Approved · Active Progression',
    };
  }

  return {
    category: 'Under Review',
    headline: status === 'Received' ? 'Logged & Queued for Review' : 'Under Committee & Technical Review',
  };
}

/**
 * Generates the direct QR verification URL pointing to the Cloudflare `/dashboard`
 * route with the record's unique tracking code (`?track=<CODE>`).
 */
export function buildTrackingDeepLinkUrl(
  refId: string,
  explicitTrackingCode?: string,
  baseUrlOverride?: string
): string {
  const cleanId = (refId || '').trim();
  const code = getRecordTrackingCode(cleanId, explicitTrackingCode);
  const baseUrl = (baseUrlOverride || resolvePublicDashboardBaseUrl()).replace(/\/+$/, '');
  return `${baseUrl}?track=${encodeURIComponent(code)}`;
}

export function parseTrackingRefFromUrl(search: string, pathname?: string): string | null {
  try {
    const params = new URLSearchParams(search || '');
    const raw = (params.get('track') || params.get('ref') || '').trim();
    if (raw.length >= 3) return raw;
  } catch {
    // ignore malformed query string
  }

  if (pathname) {
    const cleaned = pathname.replace(/\/+$/, '');
    const match = cleaned.match(/\/dashboard\/([^/?#]+)$/i);
    if (match && match[1]) {
      try {
        const decoded = decodeURIComponent(match[1]).trim();
        if (decoded.length >= 3) return decoded;
      } catch {
        return match[1].trim();
      }
    }
  }
  return null;
}

export function isDashboardRouteInUrl(search?: string, pathname?: string): boolean {
  if (parseTrackingRefFromUrl(search || '', pathname)) return true;
  if (pathname) {
    const cleaned = pathname.replace(/\/+$/, '').toLowerCase();
    if (cleaned === '/dashboard' || cleaned.startsWith('/dashboard/')) {
      return true;
    }
  }
  return false;
}
