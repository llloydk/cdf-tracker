import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  Hammer,
  HandHeart,
  Lightbulb,
  Lock,
  Megaphone,
  Shield,
  ShieldAlert,
  UserCheck,
  Workflow,
} from 'lucide-react';
import { PROJECT_PIPELINE_STAGES, SUPPORT_PIPELINE_STAGES } from '../lib/systematicPipeline';
import { TENDER_PIPELINE_STAGES } from '../lib/tenderPipeline';

type GuideView = 'citizens' | 'admins' | 'systematic';

interface PortalGuideSectionProps {
  isAdminSignedIn: boolean;
  constScope?: string | null;
  openTendersCount: number;
  onNavigateTab: (
    tab:
      | 'projects'
      | 'constituencies'
      | 'contractors'
      | 'analytics'
      | 'report'
      | 'requests'
      | 'announcements'
      | 'support'
      | 'pricing'
      | 'admin'
  ) => void;
}

export const PortalGuideSection: React.FC<PortalGuideSectionProps> = ({
  isAdminSignedIn,
  constScope,
  openTendersCount,
  onNavigateTab,
}) => {
  const [view, setView] = useState<GuideView>('citizens');
  const [expanded, setExpanded] = useState(true);

  return (
    <section
      data-testid="portal-handbook-section"
      aria-labelledby="portal-handbook-heading"
      className="bg-white border border-bo rounded-xl overflow-hidden"
    >
      {/* Document Header */}
      <div className="px-5 py-4 border-b border-bo bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-forest uppercase tracking-wider">
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Official CDF Portal Charter &amp; Operations Manual</span>
          </div>
          <h2 id="portal-handbook-heading" className="font-serif font-bold text-lg text-ink">
            Platform Functionality, Citizen Limitations &amp; Systematic Auto-Workflow
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Portal guide sections"
            className="inline-flex flex-wrap max-w-full rounded-lg border border-bo bg-white p-0.5 text-xs gap-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === 'citizens'}
              onClick={() => {
                setView('citizens');
                setExpanded(true);
              }}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                view === 'citizens'
                  ? 'bg-forest text-white'
                  : 'text-mu hover:text-ink'
              }`}
            >
              Citizens &amp; Limitations
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'admins'}
              onClick={() => {
                setView('admins');
                setExpanded(true);
              }}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                view === 'admins'
                  ? 'bg-forest text-white'
                  : 'text-mu hover:text-ink'
              }`}
            >
              Admin Functions
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'systematic'}
              onClick={() => {
                setView('systematic');
                setExpanded(true);
              }}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                view === 'systematic'
                  ? 'bg-forest text-white'
                  : 'text-mu hover:text-ink'
              }`}
            >
              Systematic Auto-Flow
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="px-2.5 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-xs font-medium text-ink inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>{expanded ? 'Hide Guide' : 'Read Guide'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-5 space-y-5">
          {view === 'citizens' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* What Citizens & Contractors Can Do */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-forest">
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>What Citizens &amp; Contractors Can Do</span>
                </div>
                <div className="border border-bo rounded-xl divide-y divide-bo bg-white">
                  <div className="p-3.5 space-y-1">
                    <div className="text-xs font-semibold text-ink">1. Inspect Budgets, Maps &amp; Expenditure Ledgers</div>
                    <p className="text-xs text-mu leading-relaxed">
                      Filter all 156+ constituencies and public projects by sector or status, inspect daily expenditure receipts, compare two projects side-by-side, verify contractor scorecards, and download public reports in multiple Zambian languages.
                    </p>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="text-xs font-semibold text-ink">2. Understand the 3 Separate Submission Channels</div>
                    <p className="text-xs text-mu leading-relaxed">
                      <strong>Community Project Requests</strong> are for public infrastructure (schools, clinics, boreholes, roads) voted on by residents. <strong>Support Applications</strong> are for Empowerment Grants, Revolving Loans, Bursaries, or Farm Inputs. Both receive an <strong>Approved</strong> or <strong>Rejected</strong> email decision at intake before departments process funds—even offline with auto-sync.
                    </p>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="text-xs font-semibold text-ink">3. Reply to Admin Tenders as a Registered Contractor</div>
                    <p className="text-xs text-mu leading-relaxed">
                      Open the Announcements board, review active Tenders{openTendersCount > 0 ? ` (${openTendersCount} open)` : ''}, and submit a structured bid with your ZRA TPIN, NCC Grade, bid amount, duration, and work methodology.
                    </p>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="text-xs font-semibold text-ink">4. Track Any Case in Real Time</div>
                    <p className="text-xs text-mu leading-relaxed">
                      Use your Reference ID (<span className="font-mono">APP-</span>, <span className="font-mono">REQ-</span>, <span className="font-mono">BID-</span>, <span className="font-mono">RPT-</span>), NRC/TPIN, or email to inspect your live 6-stage governance progress while personal details stay masked.
                    </p>
                  </div>
                </div>
              </div>

              {/* Citizen Limitations & System Boundaries */}
              <div className="lg:col-span-6 space-y-3" data-testid="citizen-limitations-panel">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Citizen Limitations &amp; System Boundaries</span>
                </div>
                <div className="border border-amber-200 bg-amber-50/40 rounded-xl divide-y divide-amber-200/70">
                  <div className="p-3.5 space-y-1">
                    <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>Read-Only on Public Budgets &amp; Project Records</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Citizens cannot edit project budgets, alter disbursed Kwacha amounts, mark works complete, clear audit flags, or delete entries from the Live Transparency Feed. Only authorized council/constituency admins can record official project updates.
                    </p>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>No Self-Approval or Direct Stage Skipping</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Citizens and contractors cannot advance their own support applications, project requests, or tender bids past WDC, CDFC, or PLGO approval gates. Submissions enter at Stage 1 and move only upon committee review.
                    </p>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>One-Account-One-Vote &amp; Identity Rules</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Anonymous visitors can browse and submit reports, but voting Yes/No on community requests requires a verified account (1 permanent vote per identity). Contractors bidding on tenders must declare a valid ZRA TPIN, NCC Grade, and banking/mobile settlement account.
                    </p>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>Privacy Masking &amp; Immutable Audit Logs</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Full NRC numbers, personal phone numbers, private whistleblower details, and unredacted cashbook bank vouchers are restricted to authorized admins. Once submitted, audit records and ACC escalations cannot be erased by citizens.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {view === 'admins' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="border border-bo rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-forest uppercase tracking-wider">
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>Role Scopes &amp; Controls</span>
                </div>
                <ul className="text-xs text-slate-700 space-y-2 leading-relaxed">
                  <li>
                    <strong className="text-ink">National / ACC / Officer:</strong> National oversight across all constituencies, flagged audit queues, ACC escalations, and statutory compliance rules.
                  </li>
                  <li>
                    <strong className="text-ink">Constituency Admin:</strong> Strictly locked to their assigned constituency{constScope ? ` (${constScope})` : ''} across projects, requests, support, cashbooks, and tenders.
                  </li>
                  <li>
                    <strong className="text-ink">Audit &amp; Daily Ledgers:</strong> Record daily material expenditures, receipt attachments, milestone site photos with GPS distance checks, and bulk status updates.
                  </li>
                </ul>
              </div>

              <div className="border border-bo rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-800 uppercase tracking-wider">
                  <Workflow className="w-4 h-4 shrink-0" />
                  <span>Email Intake vs Departmental Execution</span>
                </div>
                <ul className="text-xs text-slate-700 space-y-2 leading-relaxed">
                  <li>
                    <strong className="text-ink">Requests &amp; Support Intake (Email Only):</strong> Screen community requests and support applications and email the applicant <strong>Approved</strong> or <strong>Rejected</strong> (with an optional decision note). Stages do not execute in Requests; track downstream movement in the read-only progression table.
                  </li>
                  <li>
                    <strong className="text-ink">Sequential Departmental Verification:</strong> Every stage is locked until its assigned department (WDC &amp; Appraisals, Bursary Schedules, Requisitions &amp; Suppliers, Contracts &amp; IPCs) inspects the complete file, signs off all checklist items, records a minute ref, and documents findings.
                  </li>
                  <li>
                    <strong className="text-ink">Auto-Promotion:</strong> Passing Treasury Release, IPC certification, or utilization tracking updates <strong>Projects</strong> &amp; <strong>Constituencies</strong> automatically.
                  </li>
                </ul>
              </div>

              <div className="border border-bo rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 uppercase tracking-wider">
                  <Megaphone className="w-4 h-4 shrink-0" />
                  <span>Tenders &amp; Procurement Desk</span>
                </div>
                <ul className="text-xs text-slate-700 space-y-2 leading-relaxed">
                  <li>
                    <strong className="text-ink">Publish Structured Tenders:</strong> Announce constituency or national tenders with tender code, estimated budget, sector, closing date, and NCC grade requirements.
                  </li>
                  <li>
                    <strong className="text-ink">Sequential Bid Review:</strong> Every stage from Bid Screening through Technical Evaluation, CDFC, and PLGO Award requires full bid review &amp; signed checklists.
                  </li>
                  <li>
                    <strong className="text-ink">Treasury-Gated Mobilization:</strong> Awarded tenders queue a Payment Voucher that must clear all 3 Cashbook gates before mobilization funds release into Contracts, IPCs &amp; Projects.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {view === 'systematic' && (
            <div className="space-y-4">
              <p className="text-xs text-mu leading-relaxed">
                <strong>Citizen Requests</strong> and <strong>Support Apps</strong> handle intake screening and communicate Approved or Rejected decisions via email. Once approved, files advance strictly one stage at a time—requiring full departmental dossier review—and funds release only after passing all 3 Treasury Cashbook gates.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Flow 1: Support Applications */}
                <div className="border border-bo rounded-xl p-4 space-y-3 bg-slate-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink inline-flex items-center gap-1.5">
                      <HandHeart className="w-4 h-4 text-forest shrink-0" />
                      <span>1. Support &amp; Loan Track</span>
                    </span>
                    <span className="text-[10px] font-mono text-forest font-semibold">APP → TRK</span>
                  </div>
                  <ol className="space-y-1.5 text-[11px] text-slate-700">
                    {SUPPORT_PIPELINE_STAGES.map((stage, i) => (
                      <li key={stage} className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-full bg-white border border-bo text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <span>{stage}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="text-[11px] text-mu pt-2 border-t border-bo leading-relaxed">
                    Auto-syncs <strong className="text-ink">Appraisal</strong>, <strong className="text-ink">SEP Requisition</strong>, <strong className="text-ink">Payment Voucher</strong>, <strong className="text-ink">Bursary Schedule</strong>, and <strong className="text-ink">Fund &amp; Revolving Loan Tracker</strong>.
                  </p>
                </div>

                {/* Flow 2: Community Project Requests */}
                <div className="border border-bo rounded-xl p-4 space-y-3 bg-slate-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink inline-flex items-center gap-1.5">
                      <Lightbulb className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>2. Community Project Track</span>
                    </span>
                    <span className="text-[10px] font-mono text-amber-800 font-semibold">REQ → PRJ</span>
                  </div>
                  <ol className="space-y-1.5 text-[11px] text-slate-700">
                    {PROJECT_PIPELINE_STAGES.map((stage, i) => (
                      <li key={stage} className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-full bg-white border border-bo text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <span>{stage}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="text-[11px] text-mu pt-2 border-t border-bo leading-relaxed">
                    Once Stage 6 passes, automatically lands live in the <strong className="text-ink">Projects</strong> tab and its matching <strong className="text-ink">Constituency</strong> tab without manual spawn.
                  </p>
                </div>

                {/* Flow 3: Tender -> Contractor Application */}
                <div className="border border-bo rounded-xl p-4 space-y-3 bg-slate-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink inline-flex items-center gap-1.5">
                      <Hammer className="w-4 h-4 text-indigo-700 shrink-0" />
                      <span>3. Tender &amp; Contractor Track</span>
                    </span>
                    <span className="text-[10px] font-mono text-indigo-800 font-semibold">TND → BID → CTR</span>
                  </div>
                  <ol className="space-y-1.5 text-[11px] text-slate-700">
                    {TENDER_PIPELINE_STAGES.map((stage, i) => (
                      <li key={stage} className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-full bg-white border border-bo text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <span>{stage}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="text-[11px] text-mu pt-2 border-t border-bo leading-relaxed">
                    Award &amp; delivery automatically enroll <strong className="text-ink">Supplier Account</strong>, generate <strong className="text-ink">Contract &amp; IPC</strong>, post <strong className="text-ink">Mobilization Voucher</strong>, and update <strong className="text-ink">Projects &amp; Contractor Scorecards</strong>.
                  </p>
                </div>
              </div>

              {/* How Fund Releasing Works across iCDFMIS */}
              <div
                data-testid="fund-release-guide-strip"
                className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">
                    How Fund Releasing Works (Zambia CDF Act &amp; 3-Gate Treasury Cashbook Controls)
                  </span>
                  <span className="text-[11px] font-mono text-forest font-semibold">
                    3 TREASURY GATES + CASHBOOK FOLIO
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
                  <div className="bg-white border border-bo rounded-lg p-2.5 space-y-0.5">
                    <div className="font-bold text-ink">1. WDC, CDFC &amp; Procurement</div>
                    <p className="text-mu leading-snug">
                      Every stage requires signed checklist verification and prepares a Payment Voucher (<span className="font-mono">Pending CDFC</span>).
                    </p>
                  </div>
                  <div className="bg-white border border-bo rounded-lg p-2.5 space-y-0.5">
                    <div className="font-bold text-ink">2. Accounts &amp; Internal Audit</div>
                    <p className="text-mu leading-snug">
                      Gate 1 Pre-Audit verifies supporting quotes &amp; TPIN/NRC; Gate 2 Internal Audit checks the sub-account ceiling and grants LA approval.
                    </p>
                  </div>
                  <div className="bg-white border border-emerald-200 rounded-lg p-2.5 space-y-0.5">
                    <div className="font-bold text-forest">3. Cashbook Debit &amp; Dual Sign-Off</div>
                    <p className="text-slate-700 leading-snug">
                      Gate 3 posts a real <span className="font-mono font-semibold">CB-PAY</span> Cashbook Payment Entry (Bank EFT/Cheque/MoMo ref, Folio &amp; Dual Sign-Off) to release funds.
                    </p>
                  </div>
                  <div className="bg-white border border-bo rounded-lg p-2.5 space-y-0.5">
                    <div className="font-bold text-ink">4. Utilization, IPCs &amp; Recovery</div>
                    <p className="text-mu leading-snug">
                      Post-release receipts, 3-month loan grace &amp; repayments, or 10% IPC works publish live into Trackers, Projects &amp; Constituencies.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Quick Action Footer Bar */}
          <div className="pt-3 border-t border-bo flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-mu">
              <CheckCircle2 className="w-4 h-4 text-forest shrink-0" />
              <span>
                All citizen submissions, tender bids, and admin approvals sync transparently across public &amp; iCDFMIS ledgers.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('requests')}
                className="px-3 py-1.5 rounded-lg border border-bo bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-700" />
                <span>Request Project</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('support')}
                className="px-3 py-1.5 rounded-lg border border-bo bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileCheck2 className="w-3.5 h-3.5 text-forest" />
                <span>Support &amp; Status Lookup</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('announcements')}
                className="px-3 py-1.5 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Open Tenders{openTendersCount > 0 ? ` (${openTendersCount})` : ''}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {isAdminSignedIn && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('admin')}
                  className="px-3 py-1.5 rounded-lg border border-forest/40 bg-pale hover:bg-emerald-100/70 text-forest text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Admin Console</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
