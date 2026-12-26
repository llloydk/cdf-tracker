import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  HandHeart,
  Lightbulb,
  LogOut,
  MapPin,
  Megaphone,
  Search,
  Trash2,
  User,
  XCircle,
} from 'lucide-react';
import {
  Announcement,
  Application,
  CitizenAccount,
  ContractorTenderApplication,
  LiveUpdate,
  Project,
  ProjectRequest,
  Report,
  SystemUser,
} from '../types';
import { calculateProjectMetrics } from '../lib/cdfCalculations';
import { CommunityWatchlist, filterWatchlistFeed } from '../lib/communityWatchlist';
import {
  getRecordTrackingCode,
  getSubmissionTimelineSteps,
  maskContact,
  maskNrc,
  RecentSubmissionRef,
  resolveCitizenDecisionBadge,
  TrackedSubmissionKind,
} from '../lib/statusTracker';
import { matchesRecordSearch } from '../lib/trackingCode';
import { resolveApplicationStage, resolveRequestStage } from '../lib/systematicPipeline';
import { resolveTenderStage } from '../lib/tenderPipeline';
import { zmw } from '../utils';
import { CaseStatusTrackerCard } from './CaseStatusTrackerCard';
import { QrTrackingModalTrigger } from './QrTrackingModalTrigger';

interface CitizenDashboardPanelProps {
  citizenAccount: CitizenAccount | null;
  currentUser: SystemUser | null;
  applications: Application[];
  requests: ProjectRequest[];
  reports: Report[];
  tenderBids: ContractorTenderApplication[];
  projects: Project[];
  updates: LiveUpdate[];
  announcements: Announcement[];
  watchlist: CommunityWatchlist;
  recentRefs: RecentSubmissionRef[];
  externalTrackRef: string | null;
  onOpenLiveDashboard: (refId: string) => void;
  onInspectProject: (project: Project) => void;
  onInspectConstituency: (constituencyName: string) => void;
  onToggleWatchProject: (projectId: string) => void;
  onToggleWatchConstituency: (constituencyName: string) => void;
  onNavigateTab: (tab: 'support' | 'requests' | 'projects' | 'constituencies') => void;
  onLogoutCitizen?: () => void;
}

interface DashboardSubmissionItem {
  kind: TrackedSubmissionKind;
  id: string;
  trackingCode: string;
  title: string;
  constituency: string;
  status: string;
  pipelineStage?: string;
  date: string;
  amountLabel?: string;
  maskedIdentity: string;
  steps: Array<{ label: string; completed: boolean; active: boolean }>;
  adminDecisionNote?: string;
}

const KIND_LABEL: Record<TrackedSubmissionKind, string> = {
  application: 'Support Application',
  request: 'Project Request',
  report: 'Whistleblower Report',
  tender: 'Contractor Tender Bid',
  project: 'CDF Registry Project',
};

export const CitizenDashboardPanel: React.FC<CitizenDashboardPanelProps> = ({
  citizenAccount,
  currentUser,
  applications,
  requests,
  reports,
  tenderBids,
  projects,
  updates,
  announcements,
  watchlist,
  recentRefs,
  externalTrackRef,
  onOpenLiveDashboard,
  onInspectProject,
  onInspectConstituency,
  onToggleWatchProject,
  onToggleWatchConstituency,
  onNavigateTab,
  onLogoutCitizen,
}) => {
  const [kindFilter, setKindFilter] = useState<'all' | 'application' | 'request' | 'tender' | 'report'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const citizenEmail = citizenAccount?.email?.trim().toLowerCase() || '';
  const citizenName = citizenAccount?.name?.trim().toLowerCase() || '';
  const recentRefIdSet = useMemo(() => new Set(recentRefs.map((r) => r.id)), [recentRefs]);

  // Match all submissions belonging to the logged-in citizen (by email, name, or device saved refs),
  // or show all user-submitted / recent records when viewing as a logged-in official.
  const mySubmissions = useMemo<DashboardSubmissionItem[]>(() => {
    const items: DashboardSubmissionItem[] = [];
    const showAllForOfficer = Boolean(currentUser && !citizenAccount);

    for (const app of applications) {
      const emailMatch = citizenEmail && (app.email || '').trim().toLowerCase() === citizenEmail;
      const nameMatch = citizenName && (app.applicantName || '').trim().toLowerCase() === citizenName;
      const refMatch = recentRefIdSet.has(app.id);
      if (showAllForOfficer || emailMatch || nameMatch || refMatch) {
        const stage = resolveApplicationStage(app);
        items.push({
          kind: 'application',
          id: app.id,
          trackingCode: getRecordTrackingCode(app.id, app.trackingCode),
          title: `${app.category} — ${app.businessName || app.institution || app.farmingType || app.purpose || 'CDF Support'}`.slice(0, 96),
          constituency: app.constituency,
          status: app.status,
          pipelineStage: stage,
          date: app.date,
          amountLabel: app.amount ? zmw(Number(app.amount)) : undefined,
          maskedIdentity: `NRC ${maskNrc(app.nrc)} · ${maskContact(app.email || app.contact)}`,
          steps: getSubmissionTimelineSteps('application', app.status, stage),
          adminDecisionNote: app.adminDecisionNote,
        });
      }
    }

    for (const req of requests) {
      const emailMatch = citizenEmail && (req.submitterEmail || '').trim().toLowerCase() === citizenEmail;
      const nameMatch = citizenName && (req.submitterName || '').trim().toLowerCase() === citizenName;
      const refMatch = recentRefIdSet.has(req.id);
      if (showAllForOfficer || emailMatch || nameMatch || refMatch) {
        const stage = resolveRequestStage(req);
        items.push({
          kind: 'request',
          id: req.id,
          trackingCode: getRecordTrackingCode(req.id, req.trackingCode),
          title: req.name,
          constituency: req.constituency,
          status: req.status,
          pipelineStage: stage,
          date: req.date,
          amountLabel: req.cost ? `Est. ${zmw(Number(req.cost))}` : undefined,
          maskedIdentity: `${req.submitterName || 'Citizen'} · ${maskContact(req.submitterEmail || req.submitterContact)}`,
          steps: getSubmissionTimelineSteps('request', req.status, stage),
          adminDecisionNote: req.adminDecisionNote,
        });
      }
    }

    for (const bid of tenderBids) {
      const emailMatch = citizenEmail && (bid.email || '').trim().toLowerCase() === citizenEmail;
      const nameMatch = citizenName && (bid.contactPerson || '').trim().toLowerCase() === citizenName;
      const refMatch = recentRefIdSet.has(bid.id);
      if (showAllForOfficer || emailMatch || nameMatch || refMatch) {
        const stage = resolveTenderStage(bid);
        items.push({
          kind: 'tender',
          id: bid.id,
          trackingCode: getRecordTrackingCode(bid.id, bid.trackingCode),
          title: `${bid.companyName} — ${bid.tenderTitle}`.slice(0, 96),
          constituency: bid.constituency,
          status: bid.status,
          pipelineStage: stage,
          date: bid.submittedDate,
          amountLabel: bid.bidAmount ? `Bid ${zmw(Number(bid.bidAmount))}` : undefined,
          maskedIdentity: `TPIN ${maskNrc(bid.tpin)} · ${bid.nccGrade}`,
          steps: getSubmissionTimelineSteps('tender', bid.status, stage),
        });
      }
    }

    for (const rep of reports) {
      const emailMatch = citizenEmail && (rep.email || '').trim().toLowerCase() === citizenEmail;
      const refMatch = recentRefIdSet.has(rep.id);
      if (showAllForOfficer || emailMatch || refMatch) {
        items.push({
          kind: 'report',
          id: rep.id,
          trackingCode: getRecordTrackingCode(rep.id, rep.trackingCode),
          title: `${rep.type} (${rep.proj || 'General'})`,
          constituency: rep.constituency,
          status: rep.status,
          date: rep.date,
          amountLabel: rep.amount || undefined,
          maskedIdentity: `Confidential · ${maskContact(rep.email || rep.contact)}`,
          steps: getSubmissionTimelineSteps('report', rep.status),
        });
      }
    }

    return items.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
  }, [applications, requests, tenderBids, reports, citizenEmail, citizenName, recentRefIdSet, currentUser, citizenAccount]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim();
    return mySubmissions.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (!q) return true;
      return matchesRecordSearch(q, {
        id: item.id,
        trackingCode: item.trackingCode,
        textFields: [item.title, item.constituency, item.status, item.pipelineStage],
      });
    });
  }, [mySubmissions, kindFilter, searchQuery]);

  const watchedProjects = useMemo(() => {
    const map = new Map(projects.map((p) => [p.id, p]));
    return watchlist.projectIds
      .map((id) => ({ id, project: map.get(id) || null }))
      .filter((entry) => Boolean(entry.id));
  }, [projects, watchlist.projectIds]);

  const watchlistFeed = useMemo(
    () => filterWatchlistFeed(watchlist, updates, announcements),
    [watchlist, updates, announcements]
  );

  const approvedCount = useMemo(
    () =>
      mySubmissions.filter((s) => resolveCitizenDecisionBadge(s.status, s.pipelineStage).category === 'Approved').length,
    [mySubmissions]
  );
  const reviewCount = useMemo(
    () =>
      mySubmissions.filter((s) => resolveCitizenDecisionBadge(s.status, s.pipelineStage).category === 'Under Review').length,
    [mySubmissions]
  );
  const totalWatchlistTargets = watchlist.constituencies.length + watchlist.projectIds.length;

  return (
    <div data-testid="citizen-dashboard-panel" className="space-y-6 animate-tab-enter">
      {/* Header Bar */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="text-[11px] font-mono font-semibold text-emerald-300 flex flex-wrap items-center gap-2">
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span>REAL-TIME CITIZEN DASHBOARD · FIRESTORE LIVE SYNC</span>
          </div>
          <h2 className="font-serif font-bold text-2xl text-white">
            {citizenAccount ? `Welcome, ${citizenAccount.name}` : `Citizen & Watchlist Portal (${currentUser?.name || 'Officer'})`}
          </h2>
          <p className="text-xs text-slate-300">
            {citizenAccount
              ? `${citizenAccount.email} · Monitor every application, unique QR tracking pass, and watchlisted constituency project in real time.`
              : 'Viewing live submissions, unique QR passes, and watchlisted CDF projects synced with Firestore.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateTab('support')}
            className="px-3 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <HandHeart className="w-3.5 h-3.5" />
            <span>Apply Support</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('requests')}
            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
            <span>Request Project</span>
          </button>
          {citizenAccount && onLogoutCitizen && (
            <button
              type="button"
              onClick={onLogoutCitizen}
              className="px-3 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Citizen Sign Out</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-bo rounded-xl p-4 space-y-1">
          <span className="text-[11px] font-semibold text-mu uppercase tracking-wider block">My Applications &amp; Records</span>
          <strong className="font-mono text-2xl font-bold text-ink tabular-nums block">{mySubmissions.length}</strong>
        </div>
        <div className="bg-white border border-bo rounded-xl p-4 space-y-1">
          <span className="text-[11px] font-semibold text-mu uppercase tracking-wider block">Approved / Active</span>
          <strong className="font-mono text-2xl font-bold text-emerald-700 tabular-nums block">{approvedCount}</strong>
        </div>
        <div className="bg-white border border-bo rounded-xl p-4 space-y-1">
          <span className="text-[11px] font-semibold text-mu uppercase tracking-wider block">Under Review</span>
          <strong className="font-mono text-2xl font-bold text-amber-700 tabular-nums block">{reviewCount}</strong>
        </div>
        <div className="bg-white border border-bo rounded-xl p-4 space-y-1">
          <span className="text-[11px] font-semibold text-mu uppercase tracking-wider block">Watchlist Targets</span>
          <strong className="font-mono text-2xl font-bold text-forest tabular-nums block">{totalWatchlistTargets}</strong>
        </div>
      </div>

      {/* Real-Time Code & QR Lookup */}
      <div id="citizen-case-status-tracker-section">
        <CaseStatusTrackerCard
          applications={applications}
          requests={requests}
          reports={reports}
          tenderBids={tenderBids}
          projects={projects}
          recentRefs={recentRefs}
          externalTrackRef={externalTrackRef}
          accessScope={{
            isAdminOfficer: Boolean(currentUser && !citizenAccount),
            viewerEmail: citizenAccount?.email || null,
            ownedRefIds: recentRefs.map((r) => r.id),
          }}
          onOpenLiveDashboard={onOpenLiveDashboard}
          onInspectProject={onInspectProject}
          title={
            currentUser && !citizenAccount
              ? 'Instant Application & Tracking Code Lookup'
              : 'Track Open Projects & Your Own Submissions'
          }
          subtitle={
            currentUser && !citizenAccount
              ? 'Verify any record in the Zambia CDF system by unique Tracking Code (TRK-...), Reference ID, NRC/TPIN, or Email and view its direct QR verification pass.'
              : 'Look up any public CDF project or check the live status of your own submitted applications, requests, bids, and reports.'
          }
        />
      </div>

      {/* Main Split: My Submissions vs Watchlisted Projects & Constituencies */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: My Submitted Applications, Requests, Tenders, Reports */}
        <section className="lg:col-span-7 bg-white border border-bo rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bo pb-3">
            <div>
              <h3 className="font-serif font-bold text-lg text-ink flex items-center gap-2">
                <User className="w-4 h-4 text-forest shrink-0" />
                <span>My Submitted Applications &amp; Requests</span>
              </h3>
              <p className="text-xs text-mu mt-0.5">
                Every application carries a unique tracking number and distinct QR verification code linked directly to this dashboard.
              </p>
            </div>
            <span className="text-xs font-mono text-mu tabular-nums">
              {filteredSubmissions.length} shown
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by TRK code, ID, title, or constituency..."
                className="w-full pl-8 pr-3 py-1.5 border border-bo rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:border-forest"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg text-[11px]">
              {([
                { key: 'all', label: 'All' },
                { key: 'application', label: 'Support' },
                { key: 'request', label: 'Requests' },
                { key: 'tender', label: 'Tenders' },
                { key: 'report', label: 'Reports' },
              ] as const).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setKindFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                    kindFilter === tab.key ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredSubmissions.length > 0 ? (
            <div className="space-y-3" data-testid="dashboard-my-applications-list">
              {filteredSubmissions.map((item) => {
                const decision = resolveCitizenDecisionBadge(item.status, item.pipelineStage);
                const statusBadgeStyle =
                  decision.category === 'Approved'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : decision.category === 'Rejected'
                      ? 'bg-red-50 text-red-800 border-red-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200';
                return (
                  <article
                    key={`${item.kind}-${item.id}`}
                    className="border border-bo rounded-xl p-4 space-y-2.5 hover:border-forest/40 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-mu">
                          <QrTrackingModalTrigger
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
                          />
                          <span className="font-mono font-semibold text-ink">{item.id}</span>
                          <span aria-hidden="true">·</span>
                          <span>{KIND_LABEL[item.kind]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.constituency}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{item.date}</span>
                        </div>
                        <h4 className="font-semibold text-sm text-ink truncate">{item.title}</h4>
                      </div>

                      <div className="text-right space-y-1 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${statusBadgeStyle}`}
                        >
                          {decision.category === 'Approved' ? (
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                          ) : decision.category === 'Rejected' ? (
                            <XCircle className="w-3 h-3 shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 shrink-0" />
                          )}
                          <span>{decision.category}</span>
                        </span>
                        {item.amountLabel && (
                          <div className="text-[11px] font-mono text-mu tabular-nums">{item.amountLabel}</div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 border border-bo rounded-lg px-3 py-1.5">
                      <span className="text-slate-700 font-medium truncate">
                        Stage: <strong className="text-ink">{item.pipelineStage || item.status}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenLiveDashboard(item.trackingCode)}
                        className="text-forest hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Inspect Full Timeline</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="bg-slate-50 border border-bo rounded-xl p-6 text-center space-y-3">
              <p className="text-xs text-ink font-semibold">No matched applications on this account yet.</p>
              <p className="text-xs text-mu max-w-md mx-auto leading-relaxed">
                Submit a Grant, Loan, Bursary, or Community Project Request using your email ({citizenAccount?.email || 'logged-in account'}), or enter any Reference ID / Tracking Code above to verify it live.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('support')}
                  className="px-3 py-1.5 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold cursor-pointer"
                >
                  Apply for Support
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('requests')}
                  className="px-3 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-100 text-xs font-semibold text-ink cursor-pointer"
                >
                  Request a Project
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right: My Watchlisted Projects & Constituencies */}
        <section className="lg:col-span-5 bg-white border border-bo rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-bo pb-3">
            <div>
              <h3 className="font-serif font-bold text-lg text-ink flex items-center gap-2">
                <Bell className="w-4 h-4 text-forest shrink-0" />
                <span>Watchlisted Projects &amp; Constituencies</span>
              </h3>
              <p className="text-xs text-mu mt-0.5">Synced live to your account across sessions.</p>
            </div>
            <span className="text-xs font-mono text-forest font-bold tabular-nums">
              {totalWatchlistTargets}
            </span>
          </div>

          {totalWatchlistTargets === 0 ? (
            <div className="bg-slate-50 border border-bo rounded-xl p-5 text-xs text-mu space-y-2.5">
              <p className="font-semibold text-ink">Your watchlist is empty.</p>
              <p>
                Open any project in <strong>Projects</strong> or any constituency in <strong>Constituencies</strong> and click <strong>Watch Project</strong> or <strong>Follow</strong> to track real-time spending and alerts here.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('projects')}
                  className="px-3 py-1.5 rounded-lg bg-forest text-white font-semibold cursor-pointer"
                >
                  Browse Projects
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('constituencies')}
                  className="px-3 py-1.5 rounded-lg border border-bo bg-white text-ink font-semibold cursor-pointer"
                >
                  Constituencies
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4" data-testid="dashboard-watchlist-section">
              {watchedProjects.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-mu">
                    Watched Projects ({watchedProjects.length})
                  </h4>
                  <div className="space-y-2">
                    {watchedProjects.map(({ id, project }) => {
                      const metrics = project ? calculateProjectMetrics(project) : null;
                      const trackCode = getRecordTrackingCode(id, project?.trackingCode);
                      return (
                        <div key={id} className="border border-bo rounded-xl p-3 space-y-2 bg-slate-50/50">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                <QrTrackingModalTrigger
                                  refId={id}
                                  trackingCode={trackCode}
                                  kindLabel="CDF Registry Project"
                                  title={project ? project.name : `Project ${id}`}
                                  constituency={project?.constituency || 'Zambia CDF'}
                                  status={project?.status || 'ongoing'}
                                  onOpenLiveDashboard={onOpenLiveDashboard}
                                />
                                <span className="text-[11px] font-mono text-mu">{id}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => project && onInspectProject(project)}
                                className="font-semibold text-xs text-ink hover:text-forest text-left cursor-pointer block truncate max-w-full"
                              >
                                {project ? project.name : `Project ${id}`}
                              </button>
                              {project && (
                                <p className="text-[11px] text-mu">
                                  {project.constituency} · {project.sector} · {project.status}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onToggleWatchProject(id)}
                              aria-label={`Unwatch ${project ? project.name : id}`}
                              className="p-1.5 rounded-md text-mu hover:text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {metrics && (
                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-1 border-t border-bo/70">
                              <span className="text-ink">Budget {zmw(metrics.budget)}</span>
                              <span className="text-emerald-700 font-semibold">
                                Used {zmw(metrics.spent)} ({metrics.utilizationPct.toFixed(0)}%)
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {watchlist.constituencies.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-mu">
                    Followed Constituencies ({watchlist.constituencies.length})
                  </h4>
                  <div className="divide-y divide-bo border border-bo rounded-xl">
                    {watchlist.constituencies.map((cName) => (
                      <div key={cName} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => onInspectConstituency(cName)}
                          className="text-left font-semibold text-ink hover:text-forest inline-flex items-center gap-1.5 cursor-pointer truncate"
                        >
                          <MapPin className="w-3.5 h-3.5 text-forest shrink-0" />
                          <span>{cName} Constituency</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleWatchConstituency(cName)}
                          aria-label={`Unfollow ${cName}`}
                          className="p-1 rounded text-mu hover:text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {watchlistFeed.announcements.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-bo">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-mu flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5 text-forest" />
                    <span>Matched Notices ({watchlistFeed.announcements.length})</span>
                  </h4>
                  <div className="space-y-1.5">
                    {watchlistFeed.announcements.slice(0, 4).map((ann) => (
                      <div key={ann.id} className="text-xs border border-bo rounded-lg p-2.5 bg-slate-50/40">
                        <div className="text-[10px] font-mono text-forest font-semibold">
                          {ann.type} · {ann.constituency || 'National'} · {ann.date}
                        </div>
                        <div className="font-semibold text-ink truncate">{ann.title}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
