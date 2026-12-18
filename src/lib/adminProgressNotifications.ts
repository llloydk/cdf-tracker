import type { AdminWorkflowTabId } from './stageWorkflowRouting';

export type AdminProgressTabId =
  | AdminWorkflowTabId
  | 'inbox'
  | 'reports'
  | 'flagged'
  | 'sep_queries'
  | 'announcements'
  | 'constituencies'
  | 'payments'
  | 'logs';

export interface AdminProgressDispatch {
  id: string;
  actionLabel: string;
  itemLabel: string;
  fromTabId: AdminProgressTabId;
  fromTabLabel: string;
  destinationTabId: AdminProgressTabId;
  destinationTabLabel: string;
  statusChange: string;
  whatIsNext: string;
  severity: 'success' | 'info' | 'warning';
  timestamp: string;
  focusTargetId?: string;
}

export const ADMIN_TAB_LABELS: Record<AdminProgressTabId, string> = {
  inbox: 'Action Inbox',
  projects: 'Projects & Registry',
  requests: 'Citizen Requests',
  reports: 'Misuse Reports (ACC)',
  flagged: 'Flagged Audit',
  support: 'Support Apps',
  fund_loan_tracker: 'Fund & Loan Tracking',
  wdc_appraisals: 'WDC & Appraisals',
  contracts_ipc: 'Contracts & IPCs',
  tender_bids: 'Tender Bids',
  cashbook_vouchers: 'CDF Cashbook & Vouchers',
  sep_queries: 'SEP & Data Queries',
  requisitions_suppliers: 'Requisitions & Suppliers',
  bursary_schedules: 'Bursary Schedules',
  announcements: 'Announcements',
  constituencies: 'Constituencies',
  payments: 'Payment Gateways',
  logs: 'Live Feed',
};

export function getAdminTabLabel(tabId: AdminProgressTabId): string {
  return ADMIN_TAB_LABELS[tabId] || tabId;
}

export interface BuildAdminProgressInput {
  actionLabel: string;
  itemLabel: string;
  fromTabId: AdminProgressTabId;
  destinationTabId?: AdminProgressTabId;
  statusChange: string;
  whatIsNext: string;
  severity?: 'success' | 'info' | 'warning';
  focusTargetId?: string;
}

export function buildAdminProgressDispatch(
  input: BuildAdminProgressInput
): AdminProgressDispatch {
  const destId = input.destinationTabId || input.fromTabId;
  return {
    id: `DSP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    actionLabel: input.actionLabel,
    itemLabel: input.itemLabel,
    fromTabId: input.fromTabId,
    fromTabLabel: getAdminTabLabel(input.fromTabId),
    destinationTabId: destId,
    destinationTabLabel: getAdminTabLabel(destId),
    statusChange: input.statusChange,
    whatIsNext: input.whatIsNext,
    severity: input.severity || 'success',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    ...(input.focusTargetId ? { focusTargetId: input.focusTargetId } : {}),
  };
}

export function formatAdminProgressToast(dispatch: AdminProgressDispatch): string {
  const destNote =
    dispatch.destinationTabId !== dispatch.fromTabId
      ? `Moved to ${dispatch.destinationTabLabel}`
      : `Updated in ${dispatch.destinationTabLabel}`;
  return `${dispatch.actionLabel}: ${dispatch.itemLabel} (${dispatch.statusChange}). ${destNote} — Next: ${dispatch.whatIsNext}`;
}
