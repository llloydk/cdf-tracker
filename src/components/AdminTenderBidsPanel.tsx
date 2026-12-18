import React, { useMemo, useState } from 'react';
import {
  Building2,
  ClipboardCheck,
  ExternalLink,
  Hammer,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Announcement,
  ContractorTenderApplication,
} from '../types';
import {
  buildTenderPromotedProjectId,
  resolveTenderStage,
} from '../lib/tenderPipeline';
import { PipelineStageStepper } from './PipelineStageStepper';
import { AdminWorkflowTabId } from '../lib/stageWorkflowRouting';
import { computePlgoSlaStatus, evaluateTenderBidCompliance } from '../lib/mlgrdWorkflowRules';
import { getRecordTrackingCode } from '../lib/statusTracker';
import { matchesRecordSearch } from '../lib/trackingCode';
import { QrTrackingModalTrigger } from './QrTrackingModalTrigger';
import { zmw } from '../utils';

interface AdminTenderBidsPanelProps {
  bids: ContractorTenderApplication[];
  announcements: Announcement[];
  constScope: string | null;
  onOpenReviewModal: (bid: ContractorTenderApplication) => void;
  onDeleteBid: (bidId: string) => Promise<void>;
  onNavigateAdminTab?: (tabId: AdminWorkflowTabId) => void;
  onOpenLiveDashboard?: (codeOrId: string) => void;
  onViewInProjects: () => void;
  onViewInConstituency: (constituency: string) => void;
  onJumpToContracts: () => void;
  onJumpToSuppliers: () => void;
  onOpenAnnouncementsTab: () => void;
}

export const AdminTenderBidsPanel: React.FC<AdminTenderBidsPanelProps> = ({
  bids,
  announcements,
  constScope,
  onOpenReviewModal,
  onDeleteBid,
  onNavigateAdminTab,
  onOpenLiveDashboard,
  onViewInProjects,
  onViewInConstituency,
  onJumpToContracts,
  onJumpToSuppliers,
  onOpenAnnouncementsTab,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | ContractorTenderApplication['status']
  >('ALL');

  const openTendersCount = useMemo(
    () =>
      announcements.filter(
        (a) =>
          a.type === 'Tender' &&
          (!constScope || !a.constituency || a.constituency.toLowerCase() === constScope.toLowerCase()) &&
          a.tenderStatus !== 'Closed'
      ).length,
    [announcements, constScope]
  );

  const announcementById = useMemo(() => {
    const m = new Map<string, Announcement>();
    for (const a of announcements) m.set(a.id, a);
    return m;
  }, [announcements]);

  const counts = useMemo(() => {
    const awarded = bids.filter((b) => b.status === 'Awarded').length;
    const evaluating = bids.filter((b) => b.status === 'Under Evaluation').length;
    const pending = bids.filter((b) => b.status === 'Pending').length;
    return { total: bids.length, awarded, evaluating, pending };
  }, [bids]);

  const filtered = useMemo(() => {
    const q = search.trim();
    return [...bids]
      .filter((b) => {
        if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
        if (!q) return true;
        return matchesRecordSearch(q, {
          id: b.id,
          trackingCode: getRecordTrackingCode(b.id, b.trackingCode),
          extraIds: [b.tenderCode, b.tenderId, b.linkedProjectId],
          tpin: b.tpin,
          email: b.email,
          phone: b.phone,
          textFields: [b.companyName, b.tenderTitle, b.constituency, b.contactPerson],
        });
      })
      .sort((a, b) => (b.submittedDate || '').localeCompare(a.submittedDate || ''));
  }, [bids, search, statusFilter]);

  return (
    <div className="space-y-5" data-testid="admin-tender-bids-panel">
      {/* Header & Metrics */}
      <div className="bg-white border border-bo rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bo pb-3.5">
          <div>
            <h3 className="font-serif font-bold text-lg text-ink flex items-center gap-2">
              <Hammer className="w-5 h-5 text-indigo-700 shrink-0" />
              <span>Contractor Tender Bids &amp; ZPPA / Local Preference Procurement</span>
            </h3>
            <p className="text-xs text-mu mt-0.5">
              Evaluates 5 statutory ZPPA compliances (PACRA, ZRA Tax Clearance, NCC, ZPPA Reg, Workers&apos; Comp), constituency Local Preference scoring (+15 pts), and 14-working-day PLGO approval before milestone IPC delivery.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenAnnouncementsTab}
              className="px-3 py-1.5 rounded-lg border border-bo bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-ink cursor-pointer whitespace-nowrap"
            >
              Announce New Tender
            </button>
            <button
              type="button"
              onClick={onJumpToContracts}
              className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Contracts &amp; IPCs</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="border border-bo rounded-xl p-3.5 bg-slate-50/50">
            <span className="text-[11px] text-mu block">Active / Open Tenders</span>
            <strong className="font-mono text-xl font-bold text-ink tabular-nums">{openTendersCount}</strong>
          </div>
          <div className="border border-bo rounded-xl p-3.5 bg-slate-50/50">
            <span className="text-[11px] text-mu block">Total Contractor Bids</span>
            <strong className="font-mono text-xl font-bold text-ink tabular-nums">{counts.total}</strong>
          </div>
          <div className="border border-bo rounded-xl p-3.5 bg-slate-50/50">
            <span className="text-[11px] text-mu block">Pending / Evaluating</span>
            <strong className="font-mono text-xl font-bold text-sky-700 tabular-nums">
              {counts.pending + counts.evaluating}
            </strong>
          </div>
          <div className="border border-bo rounded-xl p-3.5 bg-slate-50/50">
            <span className="text-[11px] text-mu block">Awarded &amp; Contracted</span>
            <strong className="font-mono text-xl font-bold text-emerald-700 tabular-nums">{counts.awarded}</strong>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search contractor, Tracking Code (TRK-...), Bid ID, TPIN, Tender Code..."
              className="w-full pl-9 pr-3 py-2 border border-bo rounded-lg text-xs text-ink focus:outline-none focus:border-forest"
            />
          </div>
          <select
            aria-label="Filter contractor bids by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | ContractorTenderApplication['status'])
            }
            className="px-3 py-2 border border-bo rounded-lg text-xs text-ink bg-white focus:outline-none focus:border-forest"
          >
            <option value="ALL">All Bid Statuses ({bids.length})</option>
            <option value="Pending">Pending Screening</option>
            <option value="Under Evaluation">Under Evaluation</option>
            <option value="Awarded">Awarded / Active</option>
            <option value="Rejected">Rejected / Disqualified</option>
          </select>
        </div>
      </div>

      {/* Bids List */}
      {filtered.length > 0 ? (
        <div className="space-y-4">
          {filtered.map((bid) => {
            const tender = announcementById.get(bid.tenderId);
            const stage = resolveTenderStage(bid);
            const estBudget = tender?.tenderBudget;
            const variancePct =
              estBudget && estBudget > 0
                ? Number((((bid.bidAmount - estBudget) / estBudget) * 100).toFixed(1))
                : null;
            const promotedProjId =
              bid.linkedProjectId ||
              tender?.linkedProjectId ||
              buildTenderPromotedProjectId(bid);
            const compliance = evaluateTenderBidCompliance(bid, estBudget);
            const plgoSla = computePlgoSlaStatus(stage, bid.stageUpdatedAt);

            return (
              <article
                key={bid.id}
                className="bg-white border border-bo rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-mu">
                      <span className="font-mono font-bold text-ink">{bid.id}</span>
                      <QrTrackingModalTrigger
                        refId={bid.id}
                        trackingCode={getRecordTrackingCode(bid.id, bid.trackingCode)}
                        kindLabel="Tender Bid"
                        title={`${bid.companyName} — ${bid.tenderTitle}`}
                        constituency={bid.constituency}
                        status={bid.status}
                        stageLabel={stage}
                        maskedIdentity={bid.tpin ? `TPIN ${bid.tpin}` : bid.contactPerson}
                        submittedDate={bid.submittedDate}
                        onOpenLiveDashboard={onOpenLiveDashboard}
                      />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-indigo-700">
                        {bid.tenderCode || bid.tenderId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-forest">{bid.constituency}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{bid.submittedDate}</span>
                    </div>
                    <h4 className="font-serif font-bold text-base text-ink flex flex-wrap items-center gap-2">
                      <Building2 className="w-4 h-4 text-forest shrink-0" />
                      <span>{bid.companyName}</span>
                      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-ink">
                        ZPPA Score {compliance.compositeScore}/100 ({compliance.docsVerifiedCount}/5 Docs)
                      </span>
                      {compliance.isLocalPreferenceEligible && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">
                          Local Preference +{compliance.localPreferenceBonusPts} pts
                        </span>
                      )}
                      {plgoSla.applicable && (
                        <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800">
                          {plgoSla.label}
                        </span>
                      )}
                    </h4>
                    <p className="text-xs text-mu">
                      For Tender: <strong className="text-ink">{bid.tenderTitle}</strong>
                    </p>
                  </div>

                  <div className="text-right space-y-1 shrink-0">
                    <div className="font-mono font-bold text-base text-ink tabular-nums">
                      {zmw(bid.bidAmount)}
                    </div>
                    <div className="text-[11px] font-mono text-mu tabular-nums">
                      {bid.nccGrade} · TPIN {bid.tpin} · {bid.durationWeeks} wks
                      {variancePct !== null && (
                        <span
                          className={`ml-1.5 font-semibold ${
                            variancePct <= 0 ? 'text-emerald-700' : variancePct <= 10 ? 'text-amber-700' : 'text-red-700'
                          }`}
                        >
                          ({variancePct > 0 ? `+${variancePct}%` : `${variancePct}%`} vs est.)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs bg-slate-50/70 border border-bo rounded-xl p-3">
                  <div>
                    <span className="text-[10px] text-mu uppercase font-semibold block">Representative &amp; Base</span>
                    <span className="font-medium text-ink">{bid.contactPerson}</span>
                    <span className="block text-[11px] text-mu font-mono">
                      {bid.phone} · Home: {bid.contractorHomeConstituency || 'Not specified'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-mu uppercase font-semibold block">Settlement &amp; 5 ZPPA Docs</span>
                    <span className="font-medium text-ink">{bid.bankOrMobile} ({bid.accountNumber})</span>
                    <span className="block text-[11px] text-mu">{compliance.recommendationNote}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-mu uppercase font-semibold block">Proposal Summary</span>
                    <span className="text-ink line-clamp-2">{bid.proposalSummary}</span>
                  </div>
                </div>

                <PipelineStageStepper
                  kind="tender"
                  currentStage={stage}
                  compact
                  linkedProjectId={stage === 'Active Contract Delivery' ? promotedProjId : undefined}
                  constituency={bid.constituency}
                  onNavigateAdminTab={onNavigateAdminTab}
                  onViewInProjects={onViewInProjects}
                  onViewInConstituency={onViewInConstituency}
                />

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-bo/60 text-xs">
                  {stage !== 'Rejected / Disqualified' && stage !== 'Active Contract Delivery' && (
                    <button
                      type="button"
                      onClick={() => onOpenReviewModal(bid)}
                      className="px-3 py-1.5 rounded-lg bg-forest hover:bg-leaf text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>Review &amp; Verify Bid →</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onJumpToSuppliers}
                    className="px-2.5 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-[11px] font-semibold text-ink cursor-pointer"
                  >
                    Supplier Registry
                  </button>
                  <button
                    type="button"
                    onClick={onJumpToContracts}
                    className="px-2.5 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-[11px] font-semibold text-ink cursor-pointer"
                  >
                    Contracts &amp; IPCs
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteBid(bid.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-bo rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-ink">
            {bids.length === 0
              ? 'No contractor tender applications have been submitted yet.'
              : 'No contractor bids match the current filter.'}
          </p>
          <p className="text-xs text-mu">
            Publish a Tender Announcement in the Announcements tab so registered contractors can submit systematic bids.
          </p>
        </div>
      )}
    </div>
  );
};
