import React from 'react';
import { ArrowRight, Bell, CheckCircle2, ClipboardCheck, ExternalLink, Landmark } from 'lucide-react';
import {
  ADMIN_TAB_META,
  AdminTabIncomingItem,
  AdminWorkflowTabId,
} from '../lib/stageWorkflowRouting';
import { isPlgoReviewStage } from '../lib/mlgrdWorkflowRules';

interface AdminTabHandoffBannerProps {
  tabId: AdminWorkflowTabId;
  items: AdminTabIncomingItem[];
  onReviewItem: (item: AdminTabIncomingItem) => void;
  onNavigateTab?: (tabId: AdminWorkflowTabId) => void;
}

export const AdminTabHandoffBanner: React.FC<AdminTabHandoffBannerProps> = ({
  tabId,
  items,
  onReviewItem,
  onNavigateTab,
}) => {
  const meta = ADMIN_TAB_META[tabId];

  if (items.length === 0) return null;

  return (
    <section
      data-testid={`admin-tab-handoff-${tabId}`}
      className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
        <div className="space-y-0.5">
          <div className="text-[11px] font-bold text-forest uppercase tracking-wider flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 shrink-0" />
            <span>
              {meta.department} · Mandatory Review Queue ({items.length})
            </span>
          </div>
          <h4 className="font-serif font-bold text-sm text-ink">
            Items Landed in {meta.label} Awaiting Departmental Inspection
          </h4>
        </div>
        <span className="text-[11px] text-mu">
          {tabId === 'cashbook_vouchers'
            ? 'Clear all 3 Treasury Voucher & Cashbook gates before funds release, then verify utilization handover.'
            : 'Admins must review the full applicant file, sign the audit checklist, and record remarks before forwarding one stage.'}
        </span>
      </div>

      <div className="divide-y divide-bo border border-bo rounded-xl bg-slate-50/40">
        {items.map((item) => {
          const isTreasuryGate =
            tabId === 'cashbook_vouchers' || item.route.fundReleaseInfo.phase === 'at_release_desk';
          const isPlgoStage = isPlgoReviewStage(item.route.stage);
          return (
            <div
              key={`${item.kind}-${item.id}`}
              className="p-3.5 bg-white first:rounded-t-xl last:rounded-b-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-mu">
                  <span className="font-mono font-bold text-forest">{item.id}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-ink">{item.constituency}</span>
                  {item.amountLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-semibold text-ink">
                        {item.amountLabel}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-semibold ${
                      item.route.isFundingLanded
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : item.route.fundReleaseInfo.phase === 'at_release_desk'
                          ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                          : 'bg-sky-50 text-sky-900 border border-sky-200'
                    }`}
                  >
                    Stage {item.route.stageNumber}/{item.route.totalStages}: {item.route.stage}
                  </span>
                  {isPlgoStage && (
                    <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                      PLGO 14-Working-Day SLA
                    </span>
                  )}
                </div>

                <div className="font-semibold text-xs sm:text-sm text-ink truncate">
                  {item.title}
                </div>

                <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-2">
                  <span>{item.subtitle}</span>
                  {item.route.nextStage && item.route.nextTab && (
                    <span className="text-forest font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>
                        Next after verification: {item.route.nextStage} ({item.route.nextTab.label})
                      </span>
                    </span>
                  )}
                </div>

                <div className="text-[10px] text-slate-600 flex flex-wrap items-center gap-1.5 pt-0.5">
                  <Landmark className="w-3 h-3 text-forest shrink-0" />
                  <span className="font-semibold text-ink">{item.route.fundReleaseInfo.cdfAccountType}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.route.fundReleaseInfo.disbursementChannel}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {item.route.nextStage && (
                  <button
                    type="button"
                    onClick={() => onReviewItem(item)}
                    data-testid={`handoff-review-btn-${item.id}`}
                    className={`px-3.5 py-2 rounded-lg text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      isTreasuryGate
                        ? 'bg-indigo-700 hover:bg-indigo-800'
                        : 'bg-forest hover:bg-leaf'
                    }`}
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {tabId === 'cashbook_vouchers'
                        ? 'Review & Verify Handover'
                        : item.route.fundReleaseInfo.phase === 'at_release_desk'
                          ? 'Review Requisition & Treasury Gate'
                          : 'Review & Verify File'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
                {onNavigateTab && item.route.nextTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab(item.route.nextTab!.tabId)}
                    className="px-2.5 py-2 rounded-lg border border-bo bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-ink inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>View {item.route.nextTab.label}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
