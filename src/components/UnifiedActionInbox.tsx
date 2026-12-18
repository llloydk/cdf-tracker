import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Inbox,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { ActionInboxItem, ActionInboxSourceKind } from '../lib/actionInbox';
import { StatutoryComplianceAlert } from '../lib/statutoryCompliance';
import { StatutoryAlertsBanner } from './StatutoryAlertsBanner';

interface UnifiedActionInboxProps {
  items: ActionInboxItem[];
  statutoryAlerts: StatutoryComplianceAlert[];
  scopeLabel: string;
  onInspectItem: (item: ActionInboxItem) => void;
  onOpenAdminSubTab: (subTab: ActionInboxItem['targetAdminSubTab']) => void;
}

const KIND_LABELS: Record<ActionInboxSourceKind, string> = {
  request: 'Citizen Request',
  application: 'Support App',
  tender: 'Tender Bid',
  report: 'ACC Report',
  flagged_project: 'Flagged Audit',
  voucher: 'Treasury Voucher',
};

export const UnifiedActionInbox: React.FC<UnifiedActionInboxProps> = ({
  items,
  statutoryAlerts,
  scopeLabel,
  onInspectItem,
  onOpenAdminSubTab,
}) => {
  const [kindFilter, setKindFilter] = useState<'ALL' | ActionInboxSourceKind>('ALL');
  const [search, setSearch] = useState('');

  const countsByKind = useMemo(() => {
    const counts: Record<ActionInboxSourceKind, number> = {
      request: 0,
      application: 0,
      tender: 0,
      report: 0,
      flagged_project: 0,
      voucher: 0,
    };
    for (const item of items) {
      counts[item.sourceKind] += 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (kindFilter !== 'ALL' && item.sourceKind !== kindFilter) return false;
      if (
        q &&
        !`${item.title} ${item.subtitle} ${item.constituency} ${item.currentDesk} ${item.statusLabel}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, kindFilter, search]);

  return (
    <div data-testid="unified-action-inbox" className="space-y-5">
      {/* Top 60/20/20 Statutory Compliance Alerts */}
      <StatutoryAlertsBanner
        alerts={statutoryAlerts}
        scopeLabel={scopeLabel}
        onDrilldown={(view) => {
          if (view === 'admin_inbox') {
            onOpenAdminSubTab('support');
          } else if (view === 'constituencies') {
            onOpenAdminSubTab('constituencies');
          } else {
            onOpenAdminSubTab('projects');
          }
        }}
      />

      {/* Unified Queue Card */}
      <section className="bg-white border border-bo rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-bo pb-3.5">
          <div className="space-y-0.5">
            <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
              <Inbox className="w-4 h-4 text-forest shrink-0" />
              <span>Unified Officer Action Inbox ({items.length} Open)</span>
            </h3>
            <p className="text-xs text-mu">
              All pending Citizen Requests, Support Applications, Tender Bids, ACC Reports, Flagged Audits, and Treasury Vouchers prioritized in one single queue.
            </p>
          </div>
          <div className="text-xs font-mono text-mu tabular-nums">
            {items.filter((i) => i.priority === 'urgent').length} urgent · {filteredItems.length} shown
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setKindFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                kindFilter === 'ALL'
                  ? 'bg-forest border-forest text-white'
                  : 'bg-slate-50 border-bo text-ink hover:bg-slate-100'
              }`}
            >
              All ({items.length})
            </button>
            {(Object.keys(KIND_LABELS) as ActionInboxSourceKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap tabular-nums ${
                  kindFilter === k
                    ? 'bg-forest border-forest text-white font-semibold'
                    : 'bg-white border-bo text-mu hover:text-ink hover:bg-slate-50'
                }`}
              >
                {KIND_LABELS[k]} ({countsByKind[k]})
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter queue..."
              className="w-full pl-8 pr-3 py-1.5 border border-bo rounded-lg text-xs text-ink bg-slate-50 focus:bg-white focus:outline-none focus:border-forest"
            />
          </div>
        </div>

        {/* Queue Rows */}
        {filteredItems.length === 0 ? (
          <div className="border border-bo rounded-xl p-8 text-center space-y-2 bg-slate-50/40 text-xs text-mu">
            <CheckCircle2 className="w-6 h-6 text-emerald-700 mx-auto" />
            <p className="font-semibold text-ink">Queue clear for this filter</p>
            <p>All cases in the selected stream are either resolved or settled.</p>
          </div>
        ) : (
          <div className="divide-y divide-bo border border-bo rounded-xl max-h-[540px] overflow-y-auto">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="p-3.5 bg-white hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-mu">
                    {item.priority === 'urgent' ? (
                      <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                        <ShieldAlert className="w-3 h-3 shrink-0" />
                        Urgent
                      </span>
                    ) : item.priority === 'high' ? (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        Priority
                      </span>
                    ) : (
                      <span className="text-forest font-semibold">Active</span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-ink">{KIND_LABELS[item.sourceKind]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.constituency}</span>
                    <span aria-hidden="true">·</span>
                    <span>Desk: {item.currentDesk}</span>
                  </div>
                  <div className="font-semibold text-sm text-ink truncate">{item.title}</div>
                  <div className="text-[11px] text-mu truncate">
                    {item.subtitle} · Stage: <strong className="text-ink">{item.statusLabel}</strong>
                    {item.amountLabel ? ` · ${item.amountLabel}` : ''}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onInspectItem(item)}
                  className="px-3.5 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <span>{item.reviewKind ? 'Review & Advance' : 'Open Desk'}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
