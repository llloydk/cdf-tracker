import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, FileCheck2, Landmark, Search, ShieldCheck, X } from 'lucide-react';
import { Application, ContractorTenderApplication, ProjectRequest, Report } from '../types';
import {
  lookupCitizenSubmissions,
  RecentSubmissionRef,
  TrackedSubmissionKind,
  TrackedSubmissionResult,
} from '../lib/statusTracker';

interface CaseStatusTrackerCardProps {
  applications: Application[];
  requests: ProjectRequest[];
  reports: Report[];
  tenderBids?: ContractorTenderApplication[];
  recentRefs: RecentSubmissionRef[];
  title?: string;
  subtitle?: string;
}

const KIND_LABEL: Record<TrackedSubmissionKind, string> = {
  application: 'Support Application',
  request: 'Project Request',
  report: 'Whistleblower Report',
  tender: 'Contractor Tender Bid',
};

export const CaseStatusTrackerCard: React.FC<CaseStatusTrackerCardProps> = ({
  applications,
  requests,
  reports,
  tenderBids = [],
  recentRefs,
  title = 'Track Application, Request, Tender Bid & Report Status',
  subtitle = 'Check real-time CDFC progress across Empowerment Grants, Bursaries, Community Requests, Contractor Bids, and Reports using your Reference ID, NRC/TPIN, or Email. Identities stay masked.',
}) => {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');

  const sampleRefs = useMemo(() => {
    const items: Array<{ id: string; label: string }> = [];
    for (const r of recentRefs.slice(0, 3)) {
      items.push({ id: r.id, label: `${r.id} · ${r.label}` });
    }
    if (items.length === 0) {
      if (applications[0]) items.push({ id: applications[0].id, label: `${applications[0].id} · ${applications[0].category}` });
      if (requests[0]) items.push({ id: requests[0].id, label: `${requests[0].id} · Request` });
      if (tenderBids[0]) items.push({ id: tenderBids[0].id, label: `${tenderBids[0].id} · Tender Bid` });
      if (reports[0]) items.push({ id: reports[0].id, label: `${reports[0].id} · Report` });
    }
    return items;
  }, [recentRefs, applications, requests, reports, tenderBids]);

  const results: TrackedSubmissionResult[] = useMemo(() => {
    if (!submittedQuery.trim()) return [];
    return lookupCitizenSubmissions(submittedQuery, { applications, requests, reports, tenderBids });
  }, [submittedQuery, applications, requests, reports, tenderBids]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(query.trim());
  };

  const handleQuickLookup = (id: string) => {
    setQuery(id);
    setSubmittedQuery(id);
  };

  const handleClear = () => {
    setQuery('');
    setSubmittedQuery('');
  };

  return (
    <section
      data-testid="citizen-case-status-tracker"
      className="bg-white border border-bo rounded-xl p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-bo pb-4">
        <div className="space-y-1">
          <h3 className="font-serif font-bold text-lg text-ink flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-forest shrink-0" />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-mu leading-relaxed">
            {subtitle}
          </p>
        </div>
        <div className="text-xs text-mu font-mono tabular-nums whitespace-nowrap">
          {applications.length + requests.length + reports.length + tenderBids.length} indexed records
        </div>
      </div>

      <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <label htmlFor="citizen-case-tracker-input" className="sr-only">
            Reference ID, NRC or TPIN number, or Email
          </label>
          <Search className="w-4 h-4 text-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="citizen-case-tracker-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter Reference ID (APP-001, REQ-001, BID-001), NRC/TPIN, or Email"
            className="w-full pl-9 pr-9 py-2.5 border border-bo rounded-lg text-xs text-ink bg-slate-50 focus:bg-white focus:outline-none focus:border-forest"
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear status lookup query"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-mu hover:text-ink cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="px-4 py-2.5 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5"
        >
          <span>Check Case Status</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </form>

      {(recentRefs.length > 0 || sampleRefs.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-mu font-medium">
            {recentRefs.length > 0 ? 'Your saved references:' : 'Quick lookup:'}
          </span>
          {sampleRefs.map((refItem) => (
            <button
              key={refItem.id}
              type="button"
              onClick={() => handleQuickLookup(refItem.id)}
              className="px-2.5 py-1 rounded-md border border-bo bg-slate-50 hover:bg-slate-100 text-ink font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {refItem.label}
            </button>
          ))}
        </div>
      )}

      {submittedQuery && (
        <div className="border-t border-bo pt-4 space-y-4">
          {submittedQuery.length < 3 ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
              Enter at least 3 characters (Reference ID, full NRC, or Email address) to search.
            </p>
          ) : results.length === 0 ? (
            <div className="text-xs text-mu bg-slate-50 border border-bo rounded-lg px-4 py-3.5">
              No matching record found for <span className="font-mono font-semibold text-ink">&ldquo;{submittedQuery}&rdquo;</span>. Verify your exact Reference ID (such as <span className="font-mono">APP-001</span> or <span className="font-mono">REQ-001</span>) or full NRC / email.
            </div>
          ) : (
            <div className="divide-y divide-bo border border-bo rounded-lg bg-slate-50/40">
              {results.map((item) => (
                <div key={`${item.kind}-${item.id}`} className="p-4 space-y-3 bg-white first:rounded-t-lg last:rounded-b-lg">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-[11px] text-mu flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-semibold text-forest">{item.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>{KIND_LABEL[item.kind]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.constituency}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{item.date}</span>
                      </div>
                      <h4 className="font-semibold text-sm text-ink truncate">{item.title}</h4>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`text-xs font-semibold font-mono ${
                          item.status.toLowerCase().includes('approved') || item.status.toLowerCase().includes('closed')
                            ? 'text-emerald-700'
                            : item.status.toLowerCase().includes('reject') || item.status.toLowerCase().includes('acc')
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {item.pipelineStage || item.status}
                      </span>
                      {item.amountLabel && (
                        <div className="text-[11px] font-mono text-mu tabular-nums">{item.amountLabel}</div>
                      )}
                    </div>
                  </div>

                  {/* Systematic progress rail */}
                  <div className={`grid gap-2 pt-1 ${item.steps.length > 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-3'}`}>
                    {item.steps.map((step, idx) => (
                      <div
                        key={step.label}
                        className={`px-3 py-2 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                          step.active
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-semibold'
                            : step.completed
                              ? 'bg-slate-50 border-bo text-ink font-medium'
                              : 'bg-white border-bo text-mu'
                        }`}
                      >
                        {step.completed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className="truncate font-mono tabular-nums">
                          {idx + 1}. {step.label}
                        </span>
                      </div>
                    ))}
                  </div>

                  {item.route && !item.route.isRejected && (
                    <div className="border border-bo rounded-lg px-3 py-2 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
                        <Landmark className="w-3.5 h-3.5 text-forest shrink-0" />
                        <span className="font-semibold text-ink">{item.route.fundReleaseInfo.cdfAccountType}</span>
                        <span className="text-mu">·</span>
                        <span>{item.route.fundReleaseInfo.disbursementChannel}</span>
                      </div>
                      <span
                        className={`font-semibold text-[10px] px-2 py-0.5 rounded border whitespace-nowrap shrink-0 self-start sm:self-center ${
                          item.route.isFundingLanded
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        {item.route.fundingStatusLabel}
                      </span>
                    </div>
                  )}

                  <div className="bg-slate-50 border border-bo rounded-lg px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="inline-flex items-center gap-1.5 font-medium text-ink">
                        <ShieldCheck className="w-3.5 h-3.5 text-forest shrink-0" />
                        <span>{item.nextGuidance}</span>
                      </div>
                      {item.route && !item.route.isRejected && item.route.nextStage && item.route.nextTab && (
                        <div className="text-[10px] text-forest font-semibold pl-5">
                          Current Desk: {item.route.currentTab.label} → Next Stage: {item.route.nextStage} ({item.route.nextTab.label} Admins notified)
                        </div>
                      )}
                    </div>
                    <span className="font-mono text-slate-600 shrink-0">{item.maskedIdentity}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

