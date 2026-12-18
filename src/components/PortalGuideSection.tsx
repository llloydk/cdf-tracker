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
      | 'ward_meetings'
      | 'contractors'
      | 'analytics'
      | 'report'
      | 'requests'
      | 'announcements'
      | 'support'
      | 'dashboard'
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
                  <span>6 Institutional Actors (iCDFMIS)</span>
                </div>
                <ul className="text-xs text-slate-700 space-y-2 leading-relaxed">
                  <li>
                    <strong className="text-ink">WDC &amp; Technical Appraisal Team:</strong> Grassroots residency (6+ mos) vetting, zone prioritization, Civil/QS feasibility, land &amp; BOQs.
                  </li>
                  <li>
                    <strong className="text-ink">CDFC &amp; PLGO (14-Working-Day SLA):</strong> CDFC selects priority works/scholars within ceilings{constScope ? ` (${constScope})` : ''}; PLGO grants final provincial sign-off within 14 working days.
                  </li>
                  <li>
                    <strong className="text-ink">Local Authority (Town Clerk):</strong> Accounting officer managing the ring-fenced CDF bank account, ZPPA procurement, IPC retention &amp; disbursements.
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
                    <strong className="text-ink">Intake Desks (Email Only):</strong> Citizen Requests and Support Apps send Approved/Rejected email decisions. Stages advance sequentially in downstream departments and appear in the read-only movement table.
                  </li>
                  <li>
                    <strong className="text-ink">Zero-Cash Bursaries &amp; 5% Soft Loans:</strong> Tuition transfers directly to School/TEVETA/ZNS bank accounts; Grants require 10+ members; Soft Loans carry 5% p.a. with a 3-month grace period.
                  </li>
                  <li>
                    <strong className="text-ink">Auto-Promotion:</strong> Certified IPCs, Treasury releases, and utilization audits sync live into <strong>Projects</strong> &amp; <strong>Constituencies</strong>.
                  </li>
                </ul>
              </div>

              <div className="border border-bo rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 uppercase tracking-wider">
                  <Megaphone className="w-4 h-4 shrink-0" />
                  <span>ZPPA Tendering &amp; Local Preference</span>
                </div>
                <ul className="text-xs text-slate-700 space-y-2 leading-relaxed">
                  <li>
                    <strong className="text-ink">5 Statutory Compliances:</strong> Bidders declare PACRA, ZRA Tax Clearance, NCC Grade, ZPPA Registration, and Workers&apos; Compensation.
                  </li>
                  <li>
                    <strong className="text-ink">Local Preference Rule (+15 pts):</strong> Contractors registered and operating inside the target constituency receive preferential evaluation scoring.
                  </li>
                  <li>
                    <strong className="text-ink">Milestone IPCs (No Lump Sum):</strong> Engineers inspect works and issue certified IPCs with statutory retention before Town Clerk payment.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {view === 'systematic' && (
            <div className="space-y-4">
              <p className="text-xs text-mu leading-relaxed">
                <strong>Stage 1 National Macro Release:</strong> Parliament&apos;s annual CDF allocation flows from <strong>MoF quarterly tranches → MLGRD → each Local Authority&apos;s ring-fenced CDF Bank Account</strong>, automatically divided into <strong>60% Community Projects</strong> (incl. 5% Disaster Contingency), <strong>20% Empowerment</strong> (40% Grants / 60% Soft Loans @ 5% p.a.), and <strong>20% Direct-to-School Bursaries</strong>.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Flow 1: Support Applications */}
                <div className="border border-bo rounded-xl p-4 space-y-3 bg-slate-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink inline-flex items-center gap-1.5">
                      <HandHeart className="w-4 h-4 text-forest shrink-0" />
                      <span>1. Bursary, Grant &amp; Loan Track</span>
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
                    Zero-cash EFT for Boarding/TEVETA Bursaries; 10+ member club Grants; 5% p.a. (3-mo grace) Partnered Bank/MFI Soft Loans.
                  </p>
                </div>

                {/* Flow 2: Community Project Requests */}
                <div className="border border-bo rounded-xl p-4 space-y-3 bg-slate-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink inline-flex items-center gap-1.5">
                      <Lightbulb className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>2. Community Infrastructure (60%)</span>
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
                    WDC need ID → LA Engineering BOQ appraisal → CDFC 60% selection → PLGO 14-working-day approval → milestone IPCs into <strong className="text-ink">Projects</strong>.
                  </p>
                </div>

                {/* Flow 3: Tender -> Contractor Application */}
                <div className="border border-bo rounded-xl p-4 space-y-3 bg-slate-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink inline-flex items-center gap-1.5">
                      <Hammer className="w-4 h-4 text-indigo-700 shrink-0" />
                      <span>3. ZPPA Tender &amp; IPC Track</span>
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
                    5 ZPPA compliance docs + Local Preference scoring → Supplier Registry → Contract &amp; IPCs → Milestone Voucher into <strong className="text-ink">Projects &amp; Scorecards</strong>.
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
                    How Fund Releasing Works (MoF Ring-Fenced Tranches &amp; 3-Gate Town Clerk Cashbook Controls)
                  </span>
                  <span className="text-[11px] font-mono text-forest font-semibold">
                    PLGO 14d SLA + 3 TREASURY GATES
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
                  <div className="bg-white border border-bo rounded-lg p-2.5 space-y-0.5">
                    <div className="font-bold text-ink">1. MoF → MLGRD Ring-Fence</div>
                    <p className="text-mu leading-snug">
                      Quarterly tranches credit dedicated council CDF sub-accounts (60% incl. 5% Disaster / 20% [40% Grants &amp; 60% Loans] / 20% Bursaries).
                    </p>
                  </div>
                  <div className="bg-white border border-bo rounded-lg p-2.5 space-y-0.5">
                    <div className="font-bold text-ink">2. WDC, CDFC &amp; PLGO (14d SLA)</div>
                    <p className="text-mu leading-snug">
                      Sequential signed checklist verification at each desk generates a queued Payment Voucher (<span className="font-mono">Pending CDFC</span>).
                    </p>
                  </div>
                  <div className="bg-white border border-emerald-200 rounded-lg p-2.5 space-y-0.5">
                    <div className="font-bold text-forest">3. 3-Gate Cashbook &amp; Dual Sign-Off</div>
                    <p className="text-slate-700 leading-snug">
                      Gate 1 Pre-Audit → Gate 2 Internal Audit &amp; Ceiling → Gate 3 formal <span className="font-mono font-semibold">CB-PAY</span> Cashbook Folio &amp; Town Clerk Dual Sign-Off.
                    </p>
                  </div>
                  <div className="bg-white border border-bo rounded-lg p-2.5 space-y-0.5">
                    <div className="font-bold text-ink">4. Zero-Cash, Retention &amp; Grace</div>
                    <p className="text-mu leading-snug">
                      Direct School EFT (Zero Cash), IPC milestones with retention, and 5% p.a. loan recovery sync live into Trackers &amp; Projects.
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
                <span>Apply Support</span>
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
