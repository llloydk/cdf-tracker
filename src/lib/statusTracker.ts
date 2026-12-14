import {
  Application,
  ContractorTenderApplication,
  ProjectRequest,
  Report,
} from '../types';
import {
  PROJECT_PIPELINE_STAGES,
  resolveApplicationStage,
  resolveRequestStage,
  SUPPORT_PIPELINE_STAGES,
} from './systematicPipeline';
import { resolveTenderStage, TENDER_PIPELINE_STAGES } from './tenderPipeline';
import { getStageRouteDescriptor, StageRouteDescriptor } from './stageWorkflowRouting';

export type TrackedSubmissionKind = 'application' | 'request' | 'report' | 'tender';

export interface TrackedSubmissionResult {
  kind: TrackedSubmissionKind;
  id: string;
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
  route?: StageRouteDescriptor;
}

export interface RecentSubmissionRef {
  id: string;
  kind: TrackedSubmissionKind;
  label: string;
  constituency: string;
  savedAt: string;
}

export const RECENT_REFS_STORAGE_KEY = 'cdf_recent_submission_refs_v1';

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
  if (kind === 'report') {
    if (s.includes('acc')) return 'Case has been escalated to the Anti-Corruption Commission (ACC) for investigation.';
    if (s.includes('closed')) return 'Investigation closed. Keep your reference ID if further evidence arises.';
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

  return 'Submission queued. Check back using your Reference ID or NRC.';
}

export function lookupCitizenSubmissions(
  rawQuery: string,
  stores: {
    applications: Application[];
    requests: ProjectRequest[];
    reports: Report[];
    tenderBids?: ContractorTenderApplication[];
  }
): TrackedSubmissionResult[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q || q.length < 3) return [];

  const results: TrackedSubmissionResult[] = [];

  for (const app of stores.applications) {
    const matches =
      app.id.toLowerCase() === q ||
      app.id.toLowerCase().includes(q) ||
      (app.email || '').trim().toLowerCase() === q ||
      (app.nrc || '').trim().toLowerCase() === q;

    if (matches) {
      const stage = resolveApplicationStage(app);
      const route = getStageRouteDescriptor('application', stage, app.category);
      results.push({
        kind: 'application',
        id: app.id,
        title: `${app.category} — ${app.businessName || app.institution || app.farmingType || app.purpose || 'CDF Support'}`.slice(0, 90),
        constituency: app.constituency,
        status: app.status,
        pipelineStage: stage,
        date: app.date,
        amountLabel: app.amount ? `K${Number(app.amount).toLocaleString()}` : undefined,
        maskedIdentity: `NRC ${maskNrc(app.nrc)} · ${maskContact(app.email || app.contact)}`,
        steps: getSubmissionTimelineSteps('application', app.status, stage),
        nextGuidance: getNextGuidance('application', app.status, stage, undefined, route),
        route,
      });
    }
  }

  for (const req of stores.requests) {
    const matches =
      req.id.toLowerCase() === q ||
      req.id.toLowerCase().includes(q) ||
      (req.submitterEmail || '').trim().toLowerCase() === q;

    if (matches) {
      const stage = resolveRequestStage(req);
      const route = getStageRouteDescriptor('request', stage);
      results.push({
        kind: 'request',
        id: req.id,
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
        route,
      });
    }
  }

  for (const rep of stores.reports) {
    const matches =
      rep.id.toLowerCase() === q ||
      rep.id.toLowerCase().includes(q) ||
      (rep.email || '').trim().toLowerCase() === q;

    if (matches) {
      results.push({
        kind: 'report',
        id: rep.id,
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
    const matches =
      bid.id.toLowerCase() === q ||
      bid.id.toLowerCase().includes(q) ||
      (bid.tenderCode || '').trim().toLowerCase() === q ||
      (bid.tpin || '').trim().toLowerCase() === q ||
      (bid.email || '').trim().toLowerCase() === q ||
      (bid.phone || '').trim().toLowerCase() === q ||
      bid.companyName.toLowerCase().includes(q);

    if (matches) {
      const stage = resolveTenderStage(bid);
      const route = getStageRouteDescriptor('tender', stage);
      results.push({
        kind: 'tender',
        id: bid.id,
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

  return results;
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
  const next = [item, ...existing].slice(0, 10);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(RECENT_REFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}
