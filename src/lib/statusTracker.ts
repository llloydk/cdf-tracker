import { Application, ProjectRequest, Report } from '../types';

export type TrackedSubmissionKind = 'application' | 'request' | 'report';

export interface TrackedSubmissionResult {
  kind: TrackedSubmissionKind;
  id: string;
  title: string;
  constituency: string;
  status: string;
  date: string;
  amountLabel?: string;
  maskedIdentity: string;
  steps: Array<{ label: string; completed: boolean; active: boolean }>;
  nextGuidance: string;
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
  status: string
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

  const isUnderReview = s.includes('review');
  const isFinal = s === 'approved' || s === 'rejected';
  return [
    { label: 'Submitted', completed: true, active: s === 'pending' || (!isUnderReview && !isFinal) },
    { label: 'CDFC Review', completed: isUnderReview || isFinal, active: isUnderReview },
    {
      label: s === 'approved' ? 'Approved' : s === 'rejected' ? 'Not Approved' : 'Final Decision',
      completed: isFinal,
      active: isFinal,
    },
  ];
}

function getNextGuidance(kind: TrackedSubmissionKind, status: string): string {
  const s = (status || '').toLowerCase();
  if (kind === 'report') {
    if (s.includes('acc')) return 'Case has been escalated to the Anti-Corruption Commission (ACC) for investigation.';
    if (s.includes('closed')) return 'Investigation closed. Keep your reference ID if further evidence arises.';
    if (s.includes('review')) return 'Audit officers are reviewing uploaded evidence and project ledger entries.';
    return 'Report logged securely. Whistleblower identity remains confidential.';
  }
  if (s === 'approved') {
    return 'Approved by CDFC. Watch Announcements or wait for SMS/email confirmation with disbursement schedule.';
  }
  if (s === 'rejected') {
    return 'Not approved in the current tranche. Review eligibility criteria and resubmit in the next cycle.';
  }
  if (s.includes('review')) {
    return 'Currently undergoing Constituency Development Fund Committee (CDFC) verification.';
  }
  return 'Queued for CDFC review. Check back using your Reference ID.';
}

export function lookupCitizenSubmissions(
  rawQuery: string,
  stores: {
    applications: Application[];
    requests: ProjectRequest[];
    reports: Report[];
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
      results.push({
        kind: 'application',
        id: app.id,
        title: `${app.category} — ${app.businessName || app.institution || app.farmingType || app.purpose || 'CDF Support'}`.slice(0, 90),
        constituency: app.constituency,
        status: app.status,
        date: app.date,
        amountLabel: app.amount ? `K${Number(app.amount).toLocaleString()}` : undefined,
        maskedIdentity: `NRC ${maskNrc(app.nrc)} · ${maskContact(app.email || app.contact)}`,
        steps: getSubmissionTimelineSteps('application', app.status),
        nextGuidance: getNextGuidance('application', app.status),
      });
    }
  }

  for (const req of stores.requests) {
    const matches =
      req.id.toLowerCase() === q ||
      req.id.toLowerCase().includes(q) ||
      (req.submitterEmail || '').trim().toLowerCase() === q;

    if (matches) {
      results.push({
        kind: 'request',
        id: req.id,
        title: req.name,
        constituency: req.constituency,
        status: req.status,
        date: req.date,
        amountLabel: req.cost ? `Est. K${Number(req.cost).toLocaleString()}` : undefined,
        maskedIdentity: `${req.submitterName || 'Citizen'} · ${maskContact(req.submitterEmail || req.submitterContact)}`,
        steps: getSubmissionTimelineSteps('request', req.status),
        nextGuidance: getNextGuidance('request', req.status),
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
