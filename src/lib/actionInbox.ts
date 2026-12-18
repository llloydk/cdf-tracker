import {
  Application,
  CashbookVoucherRecord,
  ContractorTenderApplication,
  Project,
  ProjectRequest,
  Report,
} from '../types';
import { normalizeConstituencyKey } from './cdfCalculations';
import { AdminWorkflowTabId, getStageRouteDescriptor } from './stageWorkflowRouting';
import { resolveApplicationStage, resolveRequestStage } from './systematicPipeline';
import { resolveTenderStage } from './tenderPipeline';

export type ActionInboxSourceKind =
  | 'request'
  | 'application'
  | 'tender'
  | 'report'
  | 'flagged_project'
  | 'voucher';

export interface ActionInboxItem {
  id: string;
  sourceKind: ActionInboxSourceKind;
  title: string;
  subtitle: string;
  constituency: string;
  currentDesk: string;
  statusLabel: string;
  priority: 'urgent' | 'high' | 'normal';
  priorityScore: number;
  updatedAt: string;
  amountLabel?: string;
  targetAdminSubTab: AdminWorkflowTabId | 'reports' | 'flagged';
  reviewId?: string;
  reviewKind?: 'Request' | 'Application' | 'Tender';
}

export function buildUnifiedActionInbox(params: {
  requests: ProjectRequest[];
  applications: Application[];
  tenderBids: ContractorTenderApplication[];
  reports: Report[];
  projects: Project[];
  vouchers: CashbookVoucherRecord[];
  constScope?: string | null;
}): ActionInboxItem[] {
  const items: ActionInboxItem[] = [];
  const scopeKey = params.constScope ? normalizeConstituencyKey(params.constScope) : '';
  const inScope = (c: string) => !scopeKey || normalizeConstituencyKey(c) === scopeKey;

  for (const req of params.requests) {
    if (!inScope(req.constituency)) continue;
    const stage = resolveRequestStage(req);
    const route = getStageRouteDescriptor('request', stage);
    if (route.isRejected || route.isFinalStage) continue;

    items.push({
      id: `REQ-${req.id}`,
      sourceKind: 'request',
      title: req.name,
      subtitle: `${req.id} · ${req.submitterName || 'Citizen'} · ${req.sector}`,
      constituency: req.constituency,
      currentDesk: route.currentTab.label,
      statusLabel: stage,
      priority: stage.includes('WDC Intake') ? 'high' : 'normal',
      priorityScore: stage.includes('WDC Intake') ? 80 : 65,
      updatedAt: req.stageUpdatedAt || req.date || '',
      amountLabel: req.cost ? `K${Number(req.cost).toLocaleString()}` : undefined,
      targetAdminSubTab: route.currentTab.tabId,
      reviewId: req.id,
      reviewKind: 'Request',
    });
  }

  for (const app of params.applications) {
    if (!inScope(app.constituency)) continue;
    const stage = resolveApplicationStage(app);
    const route = getStageRouteDescriptor('application', stage, app.category);
    if (route.isRejected || route.isFinalStage) continue;

    items.push({
      id: `APP-${app.id}`,
      sourceKind: 'application',
      title: `${app.applicantName} — ${app.category}`,
      subtitle: `${app.id} · ${app.businessName || app.institution || app.purpose.slice(0, 44)}`,
      constituency: app.constituency,
      currentDesk: route.currentTab.label,
      statusLabel: stage,
      priority: stage.includes('Intake') ? 'high' : 'normal',
      priorityScore: stage.includes('Intake') ? 78 : 62,
      updatedAt: app.stageUpdatedAt || app.date || '',
      amountLabel: app.amount ? `K${Number(app.amount).toLocaleString()}` : undefined,
      targetAdminSubTab: route.currentTab.tabId,
      reviewId: app.id,
      reviewKind: 'Application',
    });
  }

  for (const bid of params.tenderBids) {
    if (!inScope(bid.constituency)) continue;
    const stage = resolveTenderStage(bid);
    const route = getStageRouteDescriptor('tender', stage);
    if (route.isRejected || route.isFinalStage) continue;

    items.push({
      id: `TND-${bid.id}`,
      sourceKind: 'tender',
      title: `${bid.companyName} — ${bid.tenderTitle}`,
      subtitle: `${bid.id} · ${bid.nccGrade} · TPIN ${bid.tpin}`,
      constituency: bid.constituency,
      currentDesk: route.currentTab.label,
      statusLabel: stage,
      priority: 'high',
      priorityScore: 76,
      updatedAt: bid.stageUpdatedAt || bid.submittedDate || '',
      amountLabel: bid.bidAmount ? `K${Number(bid.bidAmount).toLocaleString()}` : undefined,
      targetAdminSubTab: route.currentTab.tabId,
      reviewId: bid.id,
      reviewKind: 'Tender',
    });
  }

  for (const rep of params.reports) {
    if (!inScope(rep.constituency) || rep.status === 'Closed') continue;
    const isUrgent = rep.acc || rep.status === 'Escalated to ACC';
    items.push({
      id: `RPT-${rep.id}`,
      sourceKind: 'report',
      title: `${rep.type}${rep.proj ? ` — ${rep.proj}` : ''}`,
      subtitle: `${rep.id} · Whistleblower / Audit Desk`,
      constituency: rep.constituency,
      currentDesk: 'Misuse Reports (ACC)',
      statusLabel: rep.status,
      priority: isUrgent ? 'urgent' : 'high',
      priorityScore: isUrgent ? 98 : 84,
      updatedAt: rep.date || '',
      amountLabel: rep.amount || undefined,
      targetAdminSubTab: 'reports',
    });
  }

  for (const proj of params.projects) {
    if (!inScope(proj.constituency)) continue;
    if (!proj.flagged && proj.status !== 'stalled') continue;
    items.push({
      id: `FLG-${proj.id}`,
      sourceKind: 'flagged_project',
      title: proj.name,
      subtitle: `${proj.id} · ${proj.sector} · ${proj.status === 'stalled' ? 'Stalled Works' : 'Flagged Audit'}`,
      constituency: proj.constituency,
      currentDesk: 'Flagged Audit',
      statusLabel: proj.flagged ? 'Audit Flagged' : 'Stalled',
      priority: proj.flagged ? 'urgent' : 'high',
      priorityScore: proj.flagged ? 94 : 82,
      updatedAt: proj.flaggedAt || proj.lastUpdated || '',
      amountLabel: proj.budget ? `K${Number(proj.budget).toLocaleString()}` : undefined,
      targetAdminSubTab: 'flagged',
    });
  }

  for (const v of params.vouchers) {
    if (!inScope(v.constituency) || v.status === 'Paid' || v.entryKind === 'Cashbook Receipt') continue;
    items.push({
      id: `VCH-${v.id}`,
      sourceKind: 'voucher',
      title: `${v.voucherNo} — ${v.payeeOrSource}`,
      subtitle: `${v.accountType} · ${v.particulars.slice(0, 48)}`,
      constituency: v.constituency,
      currentDesk: 'CDF Cashbook & Vouchers',
      statusLabel: v.status,
      priority: v.status === 'LA Approved' ? 'high' : 'normal',
      priorityScore: v.status === 'LA Approved' ? 86 : 70,
      updatedAt: v.date || '',
      amountLabel: v.amount ? `K${Number(v.amount).toLocaleString()}` : undefined,
      targetAdminSubTab: 'cashbook_vouchers',
      reviewId: v.id,
    });
  }

  return items.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}
