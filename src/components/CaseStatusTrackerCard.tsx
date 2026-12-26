import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  Landmark,
  Lock,
  QrCode,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Application, ContractorTenderApplication, Project, ProjectRequest, Report } from '../types';
import {
  filterStoresForTrackerScope,
  isPrivateTrackingQueryBlocked,
  lookupCitizenSubmissions,
  lookupCitizenSubmissionsMulti,
  RecentSubmissionRef,
  resolveCitizenDecisionBadge,
  SubmissionStores,
  TrackedSubmissionKind,
  TrackedSubmissionResult,
  TrackerAccessScope,
} from '../lib/statusTracker';
import { normalizeTrackingSearchQuery } from '../lib/trackingCode';
import { CaseLedgerModal } from './CaseLedgerModal';
import { QrVerificationPass } from './QrVerificationPass';
import { SmartDocumentScanner, SmartScanResult } from './SmartDocumentScanner';

interface CaseStatusTrackerCardProps {
  applications: Application[];
  requests: ProjectRequest[];
  reports: Report[];
  tenderBids?: ContractorTenderApplication[];
  projects?: Project[];
  recentRefs: RecentSubmissionRef[];
  externalTrackRef?: string | null;
  accessScope?: TrackerAccessScope;
  onRequireSignIn?: () => void;
  onOpenLiveDashboard?: (refId: string) => void;
  onInspectProject?: (project: Project) => void;
  title?: string;
  subtitle?: string;
}

const KIND_LABEL: Record<TrackedSubmissionKind, string> = {
  application: 'Support Application',
  request: 'Project Request',
  report: 'Whistleblower Report',
  tender: 'Contractor Tender Bid',
  project: 'CDF Registry Project',
};

function findLinkedProject(item: TrackedSubmissionResult, projects: Project[]): Project | null {
  if (!projects || projects.length === 0) return null;
  if (item.kind === 'project') {
    return projects.find((p) => p.id === item.id) || null;
  }
  if (item.linkedProjectId) {
    const byLinked = projects.find((p) => p.id === item.linkedProjectId);
    if (byLinked) return byLinked;
  }
  if (item.kind === 'request') {
    return projects.find((p) => p.sourceRequestId === item.id) || null;
  }
  return null;
}

export const CaseStatusTrackerCard: React.FC<CaseStatusTrackerCardProps> = ({
  applications,
  requests,
  reports,
  tenderBids = [],
  projects = [],
  recentRefs,
  externalTrackRef,
  accessScope,
  onRequireSignIn,
  onOpenLiveDashboard,
  onInspectProject,
  title,
  subtitle,
}) => {
  const effectiveScope = useMemo<TrackerAccessScope>(
    () =>
      accessScope ?? {
        isAdminOfficer: false,
        viewerEmail: null,
        ownedRefIds: recentRefs.map((r) => r.id),
      },
    [accessScope, recentRefs]
  );
  const isAdminOfficer = effectiveScope.isAdminOfficer;
  const resolvedTitle =
    title ||
    (isAdminOfficer
      ? 'Track Application, Request, Tender Bid, Project & Report Status'
      : 'Track Open CDF Projects & Your Own Submissions');
  const resolvedSubtitle =
    subtitle ||
    (isAdminOfficer
      ? 'Check real-time approval status (Approved, Rejected, or Under Review) and open the Project Ledger Sheet · Synchronized Registry for any Tracking Code (TRK-...), Reference ID, QR Pass, NRC/TPIN, or Email.'
      : 'Scan a public project QR code or enter a Project ID (e.g. P001, TRK-P001-...) to open its live ledger sheet. Other people’s personal requests, reports, applications, and bids are private and hidden on the open scanner.');

  const [query, setQuery] = useState(externalTrackRef || '');
  const [submittedQuery, setSubmittedQuery] = useState(externalTrackRef || '');
  const [emptySubmitWarning, setEmptySubmitWarning] = useState(false);
  const [scanCandidateQueries, setScanCandidateQueries] = useState<string[] | null>(null);
  const [lastScanInfo, setLastScanInfo] = useState<SmartScanResult | null>(null);
  const [openQrById, setOpenQrById] = useState<Record<string, boolean>>({});
  const [activeLedgerItem, setActiveLedgerItem] = useState<TrackedSubmissionResult | null>(null);
  const lastAutoOpenedRef = useRef<string | null>(null);
  const resultsAnchorRef = useRef<HTMLDivElement | null>(null);

  const openLedgerForResult = useCallback(
    (item: TrackedSubmissionResult) => {
      const linkedProj = findLinkedProject(item, projects);
      if (linkedProj && onInspectProject) {
        setActiveLedgerItem(null);
        onInspectProject(linkedProj);
        return;
      }
      setActiveLedgerItem(item);
    },
    [projects, onInspectProject]
  );

  useEffect(() => {
    if (externalTrackRef && externalTrackRef.trim()) {
      const clean = normalizeTrackingSearchQuery(externalTrackRef.trim());
      setQuery(clean);
      setSubmittedQuery(clean);
      setEmptySubmitWarning(false);
      setScanCandidateQueries(null);
      setLastScanInfo(null);
    }
  }, [externalTrackRef]);

  const fullStores = useMemo<SubmissionStores>(
    () => ({ applications, requests, reports, tenderBids, projects }),
    [applications, requests, reports, tenderBids, projects]
  );

  const scopedStores = useMemo<SubmissionStores>(
    () => filterStoresForTrackerScope(fullStores, effectiveScope),
    [fullStores, effectiveScope]
  );

  const lookupOptions = useMemo(
    () => ({ hideProjectSourceRequestIds: !isAdminOfficer }),
    [isAdminOfficer]
  );

  const sampleRefs = useMemo(() => {
    const items: Array<{ id: string; label: string }> = [];
    for (const r of recentRefs.slice(0, 3)) {
      items.push({ id: r.trackingCode || r.id, label: `${r.trackingCode || r.id} · ${r.label}` });
    }
    if (items.length === 0) {
      // Never expose other people's applications, requests, tender bids, or reports as quick-lookup chips
      for (const proj of (scopedStores.projects || []).slice(0, 3)) {
        items.push({
          id: proj.trackingCode || proj.id,
          label: `${proj.id} · ${proj.constituency} Project`,
        });
      }
      if (isAdminOfficer && items.length === 0) {
        if (scopedStores.applications[0]) items.push({ id: scopedStores.applications[0].trackingCode || scopedStores.applications[0].id, label: `${scopedStores.applications[0].id} · ${scopedStores.applications[0].category}` });
        if (scopedStores.requests[0]) items.push({ id: scopedStores.requests[0].trackingCode || scopedStores.requests[0].id, label: `${scopedStores.requests[0].id} · Request` });
        if ((scopedStores.tenderBids || [])[0]) items.push({ id: scopedStores.tenderBids![0].trackingCode || scopedStores.tenderBids![0].id, label: `${scopedStores.tenderBids![0].id} · Tender Bid` });
        if (scopedStores.reports[0]) items.push({ id: scopedStores.reports[0].trackingCode || scopedStores.reports[0].id, label: `${scopedStores.reports[0].id} · Report` });
      }
    }
    return items;
  }, [recentRefs, scopedStores, isAdminOfficer]);

  const indexedCount =
    scopedStores.applications.length +
    scopedStores.requests.length +
    scopedStores.reports.length +
    (scopedStores.tenderBids?.length || 0) +
    (scopedStores.projects?.length || 0);

  const results: TrackedSubmissionResult[] = useMemo(() => {
    if (scanCandidateQueries && scanCandidateQueries.length > 0) {
      return lookupCitizenSubmissionsMulti(scanCandidateQueries, scopedStores, lookupOptions).results;
    }
    if (!submittedQuery.trim()) return [];
    return lookupCitizenSubmissions(submittedQuery, scopedStores, lookupOptions);
  }, [submittedQuery, scanCandidateQueries, scopedStores, lookupOptions]);

  const blockedByPrivacy = useMemo(() => {
    if (isAdminOfficer || results.length > 0) return false;
    const candidates =
      scanCandidateQueries && scanCandidateQueries.length > 0
        ? scanCandidateQueries
        : submittedQuery.trim()
          ? [submittedQuery]
          : [];
    if (candidates.length === 0) return false;
    return isPrivateTrackingQueryBlocked(candidates, fullStores, scopedStores, effectiveScope);
  }, [isAdminOfficer, results.length, scanCandidateQueries, submittedQuery, fullStores, scopedStores, effectiveScope]);

  // Auto-open Project Ledger Sheet when landing from a QR ?track= deep link once data hydrates
  // (strictly respects privacy scope — never auto-opens another person's request/report/application/bid)
  useEffect(() => {
    const rawExt = (externalTrackRef || '').trim();
    if (!rawExt) return;
    const key = normalizeTrackingSearchQuery(rawExt).toLowerCase();
    if (!key || lastAutoOpenedRef.current === key) return;
    const matched = lookupCitizenSubmissions(rawExt, scopedStores, lookupOptions);
    if (matched.length === 0) return;
    lastAutoOpenedRef.current = key;
    openLedgerForResult(matched[0]);
  }, [externalTrackRef, scopedStores, lookupOptions, openLedgerForResult]);

  const runLookupAndOpenLedger = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      setEmptySubmitWarning(true);
      setSubmittedQuery('');
      return;
    }
    const clean = normalizeTrackingSearchQuery(trimmed);
    setEmptySubmitWarning(false);
    setScanCandidateQueries(null);
    setLastScanInfo(null);
    setQuery(clean);
    setSubmittedQuery(clean);

    const found = lookupCitizenSubmissions(clean, scopedStores, lookupOptions);
    if (found.length === 1) {
      openLedgerForResult(found[0]);
    } else if (found.length > 1) {
      const lower = clean.toLowerCase();
      const exactMatch = found.find(
        (r) => r.trackingCode.toLowerCase() === lower || r.id.toLowerCase() === lower
      );
      if (exactMatch) {
        openLedgerForResult(exactMatch);
      } else {
        window.setTimeout(() => {
          resultsAnchorRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
        }, 60);
      }
    } else {
      window.setTimeout(() => {
        resultsAnchorRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    runLookupAndOpenLedger(query);
  };

  const handleQuickLookup = (id: string) => {
    runLookupAndOpenLedger(id);
  };

  const handleSmartScanApplied = (scan: SmartScanResult) => {
    const candidates = isAdminOfficer
      ? [
          ...scan.trackingCodes,
          ...scan.referenceIds,
          scan.nrc,
          scan.tpin,
          scan.email,
          scan.phone,
          scan.fullName,
          scan.suggestedQuery,
        ]
      : [
          ...scan.trackingCodes,
          ...scan.referenceIds,
          scan.suggestedQuery,
        ];
    const filteredCandidates = candidates.filter((v) => v && v.trim().length >= 3);

    const multi = lookupCitizenSubmissionsMulti(filteredCandidates, scopedStores, lookupOptions);
    const displayQuery = multi.matchedQuery || scan.suggestedQuery || filteredCandidates[0] || '';
    setEmptySubmitWarning(false);
    setLastScanInfo(scan);
    setScanCandidateQueries(filteredCandidates.length > 0 ? filteredCandidates : null);
    setQuery(displayQuery);
    setSubmittedQuery(displayQuery);

    if (multi.results.length >= 1) {
      openLedgerForResult(multi.results[0]);
    } else {
      window.setTimeout(() => {
        resultsAnchorRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  };

  const handleClear = () => {
    setQuery('');
    setSubmittedQuery('');
    setEmptySubmitWarning(false);
    setScanCandidateQueries(null);
    setLastScanInfo(null);
    setActiveLedgerItem(null);
  };

  return (
    <section
      data-testid="citizen-case-status-tracker"
      className="bg-white border border-bo rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-bo pb-4">
        <div className="space-y-1">
          <h3 className="font-serif font-bold text-lg text-ink flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-forest shrink-0" />
            <span>{resolvedTitle}</span>
          </h3>
          <p className="text-xs text-mu leading-relaxed">{resolvedSubtitle}</p>
        </div>
        <div className="text-xs text-mu font-mono tabular-nums whitespace-nowrap">
          {indexedCount} {isAdminOfficer ? 'indexed records' : 'open & own records'}
        </div>
      </div>

      <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5 no-print">
        <div className="relative flex-1">
          <label htmlFor="citizen-case-tracker-input" className="sr-only">
            {isAdminOfficer
              ? 'Tracking Code, Reference ID, NRC or TPIN number, or Email'
              : 'Public Project ID, Project Tracking Code, or your own Reference ID'}
          </label>
          <Search className="w-4 h-4 text-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="citizen-case-tracker-input"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (emptySubmitWarning) setEmptySubmitWarning(false);
            }}
            placeholder={
              isAdminOfficer
                ? 'Enter Tracking Code (TRK-...), Reference ID (APP-001, REQ-001, P001), NRC/TPIN, or Email'
                : 'Enter open Project ID (P001, TRK-P001-...) or project name'
            }
            className="w-full min-h-[44px] pl-9 pr-10 py-2.5 border border-bo rounded-lg text-xs sm:text-sm text-ink bg-slate-50 focus:bg-white focus:outline-none focus:border-forest"
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear status lookup query"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-md text-mu hover:text-ink hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 shrink-0">
          <SmartDocumentScanner
            scanContext="tracking"
            publicOnly={!isAdminOfficer}
            buttonLabel={isAdminOfficer ? 'Scan NRC / Doc / QR' : 'Scan Public QR Pass'}
            onApplyScan={handleSmartScanApplied}
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 py-2.5 rounded-lg bg-forest hover:bg-leaf active:scale-[0.98] text-white text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5"
          >
            <span>Check Case Status</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>

      {emptySubmitWarning && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
          {isAdminOfficer ? (
            <>Enter a Tracking Code (for example <span className="font-mono font-semibold">TRK-P001-...</span>), Reference ID (<span className="font-mono font-semibold">P001</span>, <span className="font-mono font-semibold">APP-001</span>, <span className="font-mono font-semibold">REQ-001</span>), NRC/TPIN, or Email to open its Project Ledger Sheet.</>
          ) : (
            <>Enter a public Project ID (for example <span className="font-mono font-semibold">P001</span> or <span className="font-mono font-semibold">TRK-P001-...</span>), project name, or your own saved reference code to open its Project Ledger Sheet.</>
          )}
        </p>
      )}

      {lastScanInfo && (
        <div
          data-testid="tracker-smart-scan-banner"
          className="bg-emerald-50/70 border border-emerald-200 rounded-lg px-3.5 py-2 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            <strong>Scanned {lastScanInfo.documentType}:</strong>{' '}
            {[
              lastScanInfo.trackingCodes[0] && `Code ${lastScanInfo.trackingCodes[0]}`,
              isAdminOfficer && lastScanInfo.nrc && `NRC ${lastScanInfo.nrc}`,
              isAdminOfficer && lastScanInfo.fullName && lastScanInfo.fullName,
              lastScanInfo.referenceIds[0] && `Ref ${lastScanInfo.referenceIds[0]}`,
            ]
              .filter(Boolean)
              .join(' · ') || (isAdminOfficer ? lastScanInfo.suggestedQuery : 'Checking open registry...')}
          </span>
          <button
            type="button"
            onClick={handleClear}
            className="text-[11px] font-semibold text-emerald-900 hover:underline cursor-pointer"
          >
            Reset scan
          </button>
        </div>
      )}

      {(recentRefs.length > 0 || sampleRefs.length > 0) && (
        <div className="flex items-center gap-2 text-xs no-print overflow-x-auto tab-scrollbar pb-1">
          <span className="text-mu font-medium whitespace-nowrap shrink-0">
            {recentRefs.length > 0 ? 'Your saved references:' : 'Quick lookup:'}
          </span>
          {sampleRefs.map((refItem) => (
            <button
              key={refItem.id}
              type="button"
              onClick={() => handleQuickLookup(refItem.id)}
              className="min-h-[36px] px-3 py-1.5 rounded-md border border-bo bg-slate-50 hover:bg-emerald-50 hover:border-forest/40 active:scale-[0.98] text-ink font-mono text-[11px] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              {refItem.label}
            </button>
          ))}
        </div>
      )}

      {submittedQuery && (
        <div ref={resultsAnchorRef} className="border-t border-bo pt-4 space-y-4">
          {submittedQuery.length < 3 ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
              Enter at least 3 characters ({isAdminOfficer ? 'Tracking Code, Reference ID, full NRC, or Email address' : 'public Project ID, Tracking Code, or project name'}) to search.
            </p>
          ) : blockedByPrivacy ? (
            <div
              data-testid="tracker-privacy-blocked"
              className="text-xs bg-amber-50 border border-amber-200 text-amber-950 rounded-xl p-4 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="font-semibold text-amber-950">
                    Private personal record protected
                  </p>
                  <p className="text-amber-900/90 leading-relaxed">
                    The open QR scanner does not allow tracking another person&apos;s request, whistleblower report, support application, or tender bid. You can freely scan and track open public CDF projects and any submission you made from your own signed-in account or device.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1 pl-6">
                {onRequireSignIn && (
                  <button
                    type="button"
                    onClick={onRequireSignIn}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Sign In to View My Records
                  </button>
                )}
                {sampleRefs.slice(0, 2).map((refItem) => (
                  <button
                    key={`open-alt-${refItem.id}`}
                    type="button"
                    onClick={() => handleQuickLookup(refItem.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-emerald-50 hover:border-forest/40 font-mono text-[11px] text-forest cursor-pointer"
                  >
                    Track {refItem.id}
                  </button>
                ))}
              </div>
            </div>
          ) : results.length === 0 ? (
            <div className="text-xs text-mu bg-slate-50 border border-bo rounded-lg px-4 py-3.5 space-y-2">
              <p>
                {isAdminOfficer ? (
                  <>No matching record found for <span className="font-mono font-semibold text-ink">&ldquo;{submittedQuery}&rdquo;</span>. Verify your exact Tracking Code (for example <span className="font-mono">TRK-P001-...</span>), Reference ID (<span className="font-mono">P001</span>, <span className="font-mono">APP-001</span>, or <span className="font-mono">REQ-001</span>), NRC/TPIN, or Email.</>
                ) : (
                  <>No matching open project or owned submission found for <span className="font-mono font-semibold text-ink">&ldquo;{submittedQuery}&rdquo;</span>. Check the public Project ID (for example <span className="font-mono">P001</span> or <span className="font-mono">TRK-P001-...</span>) or project name.</>
                )}
              </p>
              {sampleRefs.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] font-medium text-ink">
                    {isAdminOfficer ? 'Try a live record:' : 'Try an open public project:'}
                  </span>
                  {sampleRefs.slice(0, 3).map((refItem) => (
                    <button
                      key={`hint-${refItem.id}`}
                      type="button"
                      onClick={() => handleQuickLookup(refItem.id)}
                      className="px-2 py-1 rounded border border-bo bg-white hover:bg-emerald-50 hover:border-forest/40 font-mono text-[11px] text-forest cursor-pointer"
                    >
                      {refItem.id}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-bo border border-bo rounded-lg bg-slate-50/40">
              {results.map((item) => {
                const decision = resolveCitizenDecisionBadge(item.status, item.pipelineStage);
                const linkedProj = findLinkedProject(item, projects);
                const qrExpanded = Boolean(openQrById[item.id] ?? (results.length === 1 && externalTrackRef));
                const bannerStyle =
                  decision.category === 'Approved'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : decision.category === 'Rejected'
                      ? 'bg-red-50 border-red-200 text-red-950'
                      : 'bg-amber-50 border-amber-200 text-amber-950';

                return (
                  <div key={`${item.kind}-${item.id}`} className="p-4 space-y-3 bg-white first:rounded-t-lg last:rounded-b-lg">
                    {/* Prominent Live Decision Dashboard Banner */}
                    <div
                      data-testid={`live-decision-banner-${item.id}`}
                      className={`border rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${bannerStyle}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {decision.category === 'Approved' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        ) : decision.category === 'Rejected' ? (
                          <XCircle className="w-4 h-4 text-red-700 shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <strong className="font-mono uppercase tracking-wider">
                            {decision.category}
                          </strong>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{decision.headline}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 no-print">
                        <button
                          type="button"
                          data-testid={`open-ledger-sheet-${item.id}`}
                          onClick={() => openLedgerForResult(item)}
                          className="min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white active:scale-[0.98] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
                          <span>{linkedProj ? 'Open Project Ledger Sheet' : 'Open Ledger Sheet'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenQrById((prev) => ({
                              ...prev,
                              [item.id]: !qrExpanded,
                            }))
                          }
                          aria-expanded={qrExpanded}
                          className="min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-md border border-current/25 bg-white/85 hover:bg-white active:scale-[0.98] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
                        >
                          <QrCode className="w-3.5 h-3.5 shrink-0" />
                          <span>{qrExpanded ? 'Hide QR Pass' : 'Show / Print QR Pass'}</span>
                        </button>
                      </div>
                    </div>

                    {item.adminDecisionNote && (
                      <div className="bg-slate-50 border border-bo rounded-lg px-3 py-2 text-xs text-ink">
                        <span className="font-semibold">Official Decision Note: </span>
                        <span>{item.adminDecisionNote}</span>
                        {item.decisionEmailStatus && (
                          <span className="text-mu font-mono text-[11px] ml-2">
                            · Email: {item.decisionEmailStatus}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-[11px] text-mu flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-forest bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                            {item.trackingCode}
                          </span>
                          <span className="font-mono font-semibold text-ink">{item.id}</span>
                          <span aria-hidden="true">·</span>
                          <span>{KIND_LABEL[item.kind]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.constituency}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{item.date}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openLedgerForResult(item)}
                          className="font-semibold text-sm text-ink hover:text-forest hover:underline text-left cursor-pointer block truncate max-w-full"
                        >
                          {item.title}
                        </button>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`text-xs font-semibold font-mono ${
                            decision.category === 'Approved'
                              ? 'text-emerald-700'
                              : decision.category === 'Rejected'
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

                    {qrExpanded && (
                      <QrVerificationPass
                        refId={item.id}
                        trackingCode={item.trackingCode}
                        kindLabel={KIND_LABEL[item.kind]}
                        title={item.title}
                        constituency={item.constituency}
                        status={item.status}
                        stageLabel={item.pipelineStage || item.status}
                        maskedIdentity={item.maskedIdentity}
                        submittedDate={item.date}
                        onOpenLiveDashboard={onOpenLiveDashboard}
                        compact
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeLedgerItem && (
        <CaseLedgerModal
          item={activeLedgerItem}
          linkedProject={findLinkedProject(activeLedgerItem, projects)}
          onOpenLinkedProject={
            onInspectProject
              ? (proj) => {
                  setActiveLedgerItem(null);
                  onInspectProject(proj);
                }
              : undefined
          }
          onOpenLiveDashboard={onOpenLiveDashboard}
          onClose={() => setActiveLedgerItem(null)}
        />
      )}
    </section>
  );
};
