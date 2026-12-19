import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Cookie,
  FileText,
  Landmark,
  Mail,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  buildConsentPreferences,
  clearNonEssentialLocalData,
  CONSENT_POLICY_VERSION,
  CookieConsentPreferences,
  loadCookieConsent,
  saveCookieConsent,
} from '../lib/cookieConsent';

export type LegalModalSection = 'about' | 'developer' | 'terms' | 'cookies';

interface LegalInfoModalProps {
  section: LegalModalSection;
  onChangeSection: (section: LegalModalSection) => void;
  onClose: () => void;
  onConsentSaved?: (prefs: CookieConsentPreferences) => void;
  onOpenReportTab?: () => void;
}

const STORAGE_INVENTORY: Array<{
  key: string;
  category: 'Strictly Necessary' | 'Functional Preference' | 'Local History & Watchlist';
  purpose: string;
  retention: string;
}> = [
  {
    key: 'In-memory session token',
    category: 'Strictly Necessary',
    purpose: 'Authenticated admin and citizen Bearer tokens (HMAC-SHA256) are held strictly in browser memory only and never saved to localStorage.',
    retention: 'Cleared on refresh or sign-out',
  },
  {
    key: 'cdf_cookie_consent_v1',
    category: 'Strictly Necessary',
    purpose: 'Stores your chosen cookie and browser-storage privacy preferences.',
    retention: '12 months / until cleared',
  },
  {
    key: 'cdf_deleted_records_v1',
    category: 'Strictly Necessary',
    purpose: 'Tracks administrative tombstones locally to prevent deleted workflow records from reappearing.',
    retention: 'Browser lifetime / cleared',
  },
  {
    key: 'cdf_home_lang',
    category: 'Functional Preference',
    purpose: 'Remembers your selected Zambian language (English, Bemba, Nyanja, Tonga, Lozi, Lunda, Luvale, or Kaonde).',
    retention: 'Until changed or cleared',
  },
  {
    key: 'cdf_low_bandwidth',
    category: 'Functional Preference',
    purpose: 'Saves your low-bandwidth data-saver setting for slower mobile or rural network connections.',
    retention: 'Until changed or cleared',
  },
  {
    key: 'cdf_recent_submission_refs_v1',
    category: 'Local History & Watchlist',
    purpose: 'Stores recent application/request tracking codes on this device for quick one-click lookup.',
    retention: 'Until cleared',
  },
  {
    key: 'cdf_community_watchlist_v1',
    category: 'Local History & Watchlist',
    purpose: 'Keeps your bookmarked constituency projects inside My Dashboard watchlist.',
    retention: 'Until removed or cleared',
  },
  {
    key: 'cdf_site_verifications_v1',
    category: 'Local History & Watchlist',
    purpose: 'Records local citizen site-verification votes on project ledger sheets.',
    retention: 'Until cleared',
  },
  {
    key: 'cdf_ward_meeting_rsvps_v1',
    category: 'Local History & Watchlist',
    purpose: 'Remembers public ward meeting RSVPs confirmed on this browser.',
    retention: 'Until cleared',
  },
  {
    key: 'cdf_flagged_projects',
    category: 'Local History & Watchlist',
    purpose: 'Tracks projects you bookmarked for follow-up or audit review.',
    retention: 'Until cleared',
  },
];

export const LegalInfoModal: React.FC<LegalInfoModalProps> = ({
  section,
  onChangeSection,
  onClose,
  onConsentSaved,
  onOpenReportTab,
}) => {
  const existing = loadCookieConsent();
  const [functionalPrefs, setFunctionalPrefs] = useState(existing?.functionalPreferences ?? true);
  const [historyPrefs, setHistoryPrefs] = useState(existing?.localConvenienceHistory ?? true);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const handleSavePrefs = (fnVal: boolean, histVal: boolean, message: string) => {
    const saved = saveCookieConsent(buildConsentPreferences(fnVal, histVal));
    setFunctionalPrefs(fnVal);
    setHistoryPrefs(histVal);
    setFeedback(message);
    onConsentSaved?.(saved);
  };

  const handleClearOptional = () => {
    const count = clearNonEssentialLocalData();
    setFeedback(`Cleared ${count} non-essential browser storage entries. Active sign-in sessions were preserved.`);
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const headerTitle =
    section === 'about'
      ? 'About the Zambia CDF Tracker & Ministry Mandate'
      : section === 'developer'
        ? 'About the Developer'
        : section === 'terms'
          ? 'Terms & Conditions of Use'
          : 'Cookie & Browser Storage Policy';

  const modalContent = (
    <div
      data-testid="legal-info-modal"
      className="fixed inset-0 z-[105] bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 animate-modal-backdrop print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label={headerTitle}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white border border-bo rounded-xl shadow-2xl overflow-hidden flex flex-col animate-modal-panel print:max-h-none print:shadow-none print:border-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="text-[11px] font-mono text-emerald-300">
              Republic of Zambia · Ministry of Local Government &amp; Rural Development Aligned
            </div>
            <h2 className="font-serif font-bold text-xl sm:text-2xl text-white leading-snug">
              {headerTitle}
            </h2>
            <p className="text-xs text-slate-300">
              Effective Date: December 2026 · Policy Version {CONSENT_POLICY_VERSION}
            </p>
          </div>
          <button
            type="button"
            data-testid="legal-modal-close"
            onClick={onClose}
            aria-label="Close policy window"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0 no-print"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Switcher */}
        <div className="bg-slate-50 border-b border-bo px-6 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0 no-print">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Governance and policy sections">
            {[
              { id: 'about' as const, label: 'Ministry Mandate', icon: Landmark },
              { id: 'developer' as const, label: 'About', icon: User },
              { id: 'terms' as const, label: 'Terms & Conditions', icon: FileText },
              { id: 'cookies' as const, label: 'Cookie Policy', icon: Cookie },
            ].map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`legal-tab-${item.id}`}
                  onClick={() => {
                    setFeedback(null);
                    onChangeSection(item.id);
                  }}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                    active
                      ? 'border-forest text-forest'
                      : 'border-transparent text-mu hover:text-ink'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-100 text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-mu" />
            <span>Print Document</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 sm:p-8 overflow-y-auto space-y-8 text-sm text-slate-700 leading-relaxed">
          {section === 'about' && (
            <>
              <section className="space-y-3">
                <h3 className="font-serif font-bold text-lg text-ink">
                  1. Purpose &amp; Statutory Mandate
                </h3>
                <p>
                  The <strong>Zambia CDF Tracker &amp; iCDFMIS Governance Portal</strong> is a public accountability,
                  application intake, and monitoring platform designed to strengthen transparency in the administration
                  of the <strong>Constituency Development Fund (CDF)</strong> across Zambia&apos;s parliamentary
                  constituencies. Its workflows align with the{' '}
                  <strong>Constituency Development Fund Act No. 11 of 2018</strong>, the{' '}
                  <strong>Constitution (Amendment) Act No. 13 of 2025</strong>, and implementation guidelines issued
                  by the <strong>Ministry of Local Government and Rural Development (MLGRD)</strong>.
                </p>
                <p>
                  All public funds flow through statutory channels: <em>Ministry of Finance &amp; National Planning</em>{' '}
                  &rarr; <em>Local Authority CDF Accounts</em> &rarr; <em>CDFC-Approved Community Projects, Empowerment
                  Windows &amp; Bursary Schedules</em> &rarr; <em>Verified Contractors, Suppliers, Students &amp;
                  Cooperatives</em>.
                </p>
              </section>

              <section className="space-y-3 border-t border-bo pt-6">
                <h3 className="font-serif font-bold text-lg text-ink">
                  2. Statutory 60 / 20 / 20 CDF Allocation Framework
                </h3>
                <div className="overflow-x-auto border border-bo rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-ink font-semibold border-b border-bo">
                      <tr>
                        <th className="py-2.5 px-4">Statutory Pillar</th>
                        <th className="py-2.5 px-4 font-mono">Share</th>
                        <th className="py-2.5 px-4">Eligible Programmes &amp; Oversight</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-bo">
                      <tr>
                        <td className="py-3 px-4 font-semibold text-ink">Community Projects</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-forest font-semibold">60%</td>
                        <td className="py-3 px-4">
                          Schools, classroom blocks, rural health posts, boreholes, feeder roads, culverts, bridges,
                          irrigation schemes, market shelters, and disaster-mitigation works recommended by WDCs.
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-semibold text-ink">Youth, Women &amp; Community Empowerment</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-forest font-semibold">20%</td>
                        <td className="py-3 px-4">
                          Grants and soft empowerment loans (with statutory 3-month grace period on loan repayments) for
                          registered cooperatives, clubs, women&apos;s groups, youth enterprises, and persons with disabilities.
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-semibold text-ink">Secondary Boarding &amp; Skills Bursaries</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-forest font-semibold">20%</td>
                        <td className="py-3 px-4">
                          Tuition and boarding fees for vulnerable secondary boarding learners and TEVETA-accredited
                          vocational and trades skills training institutions.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-mu">
                  Note: Statutory administrative costs are governed strictly within MLGRD-prescribed ceilings (5% of
                  annual constituency allocation) and audited under the Public Finance Management Act No. 1 of 2018.
                </p>
              </section>

              <section className="space-y-3 border-t border-bo pt-6">
                <h3 className="font-serif font-bold text-lg text-ink">
                  3. Institutional Governance Chain
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-xs">
                  <div className="border-b border-bo pb-3">
                    <div className="font-semibold text-ink">Ward Development Committee (WDC)</div>
                    <p className="text-mu mt-1">
                      Collects community needs through public ward meetings, prioritizes local project proposals, and
                      submits minutes and resolutions for technical appraisal.
                    </p>
                  </div>
                  <div className="border-b border-bo pb-3">
                    <div className="font-semibold text-ink">Constituency Development Fund Committee (CDFC)</div>
                    <p className="text-mu mt-1">
                      Reviews appraised proposals, bursary lists, and empowerment applications in line with statutory
                      ceilings and submits recommendations to the Local Authority.
                    </p>
                  </div>
                  <div className="border-b border-bo pb-3">
                    <div className="font-semibold text-ink">Local Authority (Council)</div>
                    <p className="text-mu mt-1">
                      Conducts engineering, procurement, ZRA/PACRA/NCC checks, cashbook accounting, Interim Payment
                      Certificate (IPC) certification, and receipt reconciliation.
                    </p>
                  </div>
                  <div className="border-b border-bo pb-3">
                    <div className="font-semibold text-ink">Provincial Local Government Officer (PLGO) &amp; MLGRD</div>
                    <p className="text-mu mt-1">
                      Provides statutory ratification, policy oversight, compliance audits, and national monitoring
                      across provinces and districts.
                    </p>
                  </div>
                </div>
              </section>

              <section className="space-y-4 border-t border-bo pt-6">
                <h3 className="font-serif font-bold text-lg text-ink">
                  4. Official Ministry &amp; Oversight Contacts
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-ink">
                      Ministry of Local Government &amp; Rural Development
                    </div>
                    <p className="flex items-start gap-1.5 text-mu">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-forest" />
                      <span>Corner of United Nations &amp; Pandit Nehru Roads, P.O. Box 50027, Lusaka, Zambia</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-mu font-mono">
                      <Phone className="w-3.5 h-3.5 shrink-0 text-forest" />
                      <span>+260 211 250528 / 250732</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-mu">
                      <Mail className="w-3.5 h-3.5 shrink-0 text-forest" />
                      <span>info@mlgrd.gov.zm · mlgrd.gov.zm</span>
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-semibold text-ink">
                      Anti-Corruption Commission (ACC)
                    </div>
                    <p className="text-mu">
                      Report suspected ghost projects, stalled funded works, kickbacks, or duplicate NRC claims in
                      confidence.
                    </p>
                    <p className="font-mono text-ink font-semibold">Toll-Free: 0800 302 302</p>
                    <p className="font-mono text-mu">SMS Tip Line: 4747</p>
                    {onOpenReportTab && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenReportTab();
                        }}
                        className="text-forest hover:underline font-semibold cursor-pointer pt-1"
                      >
                        Open Report Misuse Desk &rarr;
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-semibold text-ink">
                      Office of the Data Protection Commissioner
                    </div>
                    <p className="text-mu">
                      Oversees personal data protection and citizen privacy rights under the Data Protection Act No. 3
                      of 2021.
                    </p>
                    <p className="flex items-center gap-1.5 text-mu font-mono">
                      <Phone className="w-3.5 h-3.5 shrink-0 text-forest" />
                      <span>+260 750 799 801</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-mu">
                      <Mail className="w-3.5 h-3.5 shrink-0 text-forest" />
                      <span>info@dataprotection.gov.zm</span>
                    </p>
                  </div>
                </div>
                <p className="text-xs text-mu pt-2 border-t border-bo">
                  Notice: This web portal serves citizen transparency, intake tracking, and workflow coordination. Final
                  funding approvals, disbursements, and statutory directives remain the sole authority of the respective
                  Local Authority, CDFC, PLGO, and MLGRD under Zambian law.
                </p>
              </section>
            </>
          )}

          {section === 'developer' && (
            <div className="space-y-6">
              <section className="space-y-3 border-b border-bo pb-6">
                <div className="text-[11px] font-mono text-forest font-semibold">
                  Creator &amp; Lead Developer
                </div>
                <h3 className="font-serif font-bold text-2xl text-ink">
                  Lloyd Kabanda
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed max-w-2xl">
                  Designer and developer of the <strong>Zambia CDF Tracker &amp; iCDFMIS Governance Portal</strong>.
                  This platform was built to give Zambian citizens, ward committees, students, cooperatives,
                  contractors, and local authorities a clear, accountable digital system for monitoring Constituency
                  Development Fund projects and public support programmes.
                </p>
              </section>

              <section className="space-y-3 border-b border-bo pb-6">
                <h4 className="font-serif font-bold text-base text-ink">
                  What Was Built Into This Portal
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-xs">
                  <div className="border-b border-bo pb-3">
                    <div className="font-semibold text-ink">Public Project &amp; Constituency Registry</div>
                    <p className="text-mu mt-1">
                      Track infrastructure projects, sector budgets, spending progress, contractor scorecards, and
                      statutory 60/20/20 compliance across constituencies.
                    </p>
                  </div>
                  <div className="border-b border-bo pb-3">
                    <div className="font-semibold text-ink">Citizen Dashboard &amp; QR Verification</div>
                    <p className="text-mu mt-1">
                      Personal dashboards for applications and watchlists, paired with unique printable QR verification
                      passes linked directly to live status tracking.
                    </p>
                  </div>
                  <div className="border-b border-bo pb-3">
                    <div className="font-semibold text-ink">Smart NRC, QR &amp; Document Scanning</div>
                    <p className="text-mu mt-1">
                      Scan printed QR passes, Zambian NRCs, receipts, and contractor certificates to look up tracking
                      codes and populate intake forms faster.
                    </p>
                  </div>
                  <div className="border-b border-bo pb-3">
                    <div className="font-semibold text-ink">End-to-End Accountability Workflows</div>
                    <p className="text-mu mt-1">
                      Connected WDC appraisals, tender evaluations, contracts &amp; IPCs, bursary schedules, cashbook
                      vouchers, loan recovery tracking, and ACC misuse reporting.
                    </p>
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <h4 className="font-serif font-bold text-base text-ink">
                  Contact the Developer
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed max-w-2xl">
                  For technical feedback, portal suggestions, bug reports, or collaboration inquiries related to this
                  platform, reach out directly:
                </p>
                <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                  <a
                    href="mailto:kabandal386@gmail.com"
                    className="inline-flex items-center gap-1.5 font-semibold text-forest hover:underline"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span>kabandal386@gmail.com</span>
                  </a>
                  <span className="text-mu">Zambia · © 2026 Lloyd Kabanda</span>
                </div>
              </section>
            </div>
          )}

          {section === 'terms' && (
            <div className="space-y-6">
              <div className="bg-slate-50 border border-bo rounded-lg p-4 text-xs text-slate-700 leading-relaxed">
                By accessing, submitting information to, or using the <strong>Zambia CDF Tracker</strong> portal (including
                the public registry, QR verification dashboard, smart NRC/document scanner, contractor bidding forms,
                and administrative workflow modules), you agree to abide by these Terms &amp; Conditions and all
                applicable laws of the Republic of Zambia.
              </div>

              {[
                {
                  title: '01. Statutory Framework & Scope',
                  body: 'Portal operations are guided by the Constituency Development Fund Act No. 11 of 2018, the Constitution (Amendment) Act No. 13 of 2025, the Public Finance Management Act No. 1 of 2018, the Public Procurement Act No. 8 of 2020, and the Data Protection Act No. 3 of 2021. Nothing on this portal supersedes written statutory guidelines or directives issued by the Ministry of Local Government and Rural Development (MLGRD).',
                },
                {
                  title: '02. Truthful Citizen & Applicant Submissions',
                  body: 'All citizens, cooperatives, learners, and petitioners submitting community project proposals, bursary applications, empowerment grant/loan forms, or scanned identity documents warrant that all details—including National Registration Card (NRC) numbers, contact details, institution admission letters, and cost estimates—are complete, authentic, and lawfully theirs to submit. Submitting forged documents or duplicate empowerment claims across multiple constituencies may result in immediate disqualification and referral to relevant authorities.',
                },
                {
                  title: '03. No Automatic Entitlement or Guarantee of Funding',
                  body: 'Receiving a tracking code (for example TRK-APP-... or TRK-REQ-...) or QR verification pass confirms intake registration only. It does not constitute an award or guarantee of funding. Every submission must pass WDC prioritization, Local Authority technical/financial appraisal, CDFC approval, and PLGO ratification where applicable.',
                },
                {
                  title: '04. Empowerment Loans, Grants & Bursary Accountability',
                  body: 'Beneficiaries of CDF Empowerment Loans are subject to statutory repayment terms, including a standard three-month (3-month) grace period prior to scheduled installments. Grants and bursaries must be applied strictly to approved purposes (equipment, inputs, cooperative enterprise, or accredited tuition/boarding). Beneficiaries and Local Authority finance officers must verify utilization using authentic supplier invoices and receipts.',
                },
                {
                  title: '05. Contractor & Tender Bidding Compliance',
                  body: 'Contractors submitting bids through this portal must maintain valid statutory compliance documentation, including ZRA TPIN and Tax Clearance Certificate, PACRA registration, NCC grade certification, and ZPPA registration where required by law. Collusive bidding, bid rigging, misrepresentation of capacity, or offering inducements violates the Public Procurement Act and Anti-Corruption Act and will lead to blacklisting and legal action.',
                },
                {
                  title: '06. Whistleblowing & Anti-Corruption Reporting',
                  body: 'The Report Misuse desk enables good-faith reporting of suspected fraud, ghost projects, stalled funded works, inflated pricing, or governance irregularities. Reports may be escalated to the Anti-Corruption Commission (ACC). While good-faith whistleblowers are protected against improper disclosure, deliberately submitting fabricated, defamatory, or malicious reports is prohibited under Zambian law.',
                },
                {
                  title: '07. Privacy, NRC Masking & QR Verification Passes',
                  body: 'To uphold citizen privacy under the Data Protection Act No. 3 of 2021, sensitive identifiers such as full NRC numbers and personal contacts are masked in public tracking outputs. Unique QR verification passes link directly to live status verification pages; holders are responsible for keeping printed or digital slips containing personal tracking codes safe from unauthorized sharing. When you use the optional Smart Document Scanner for images or PDFs, document contents are processed solely to extract structured form fields and are not retained on server-side model storage.',
                },
                {
                  title: '08. Authorized Officer Access & Audit Trail',
                  body: 'Administrative dashboards are restricted to authorized Council, CDFC, PLGO, and oversight officers. Every approval, rejection, budget revision, IPC certification, voucher release, and record deletion is recorded in the platform audit log for accountability and inspection.',
                },
                {
                  title: '09. Platform Availability, Offline Queues & Accuracy',
                  body: 'Public project metrics, budgets, expenditures, and constituency rankings reflect synchronized Local Authority entries and citizen updates. While reasonable efforts are made to keep data accurate and online services available (including offline drafting on low-bandwidth connections), the portal is provided on an "as available" basis. Citizens should verify final contract figures or payment schedules with their Local Authority.',
                },
                {
                  title: '10. Governing Law & Amendments',
                  body: 'These Terms & Conditions are governed by the laws of the Republic of Zambia. Policy updates reflecting revised MLGRD CDF guidelines or statutory amendments take effect upon publication on this portal.',
                },
              ].map((item) => (
                <section key={item.title} className="space-y-1.5 border-b border-bo pb-5 last:border-b-0 last:pb-0">
                  <h3 className="font-serif font-bold text-base text-ink">{item.title}</h3>
                  <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">{item.body}</p>
                </section>
              ))}
            </div>
          )}

          {section === 'cookies' && (
            <div className="space-y-6">
              <section className="space-y-2.5">
                <h3 className="font-serif font-bold text-lg text-ink">
                  1. How This Portal Uses Cookies &amp; Browser Storage
                </h3>
                <p>
                  In line with the <strong>Zambia Data Protection Act No. 3 of 2021</strong>, the Zambia CDF Tracker uses{' '}
                  <strong>minimal browser storage</strong> (primarily <code>localStorage</code> and essential session
                  tokens) to keep sign-in sessions secure, preserve your chosen Zambian language, support low-bandwidth
                  rural access, and remember your local project watchlist.
                </p>
                <p className="text-xs text-mu">
                  <strong>No Advertising Trackers:</strong> This portal does <strong>not</strong> place third-party
                  advertising cookies, cross-site profiling trackers, or sell citizen browsing data.
                </p>
              </section>

              {/* Interactive Consent Controls */}
              <section className="border border-bo rounded-xl bg-slate-50/70 p-5 space-y-4 no-print">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-ink font-semibold text-sm">
                    <ShieldCheck className="w-4 h-4 text-forest shrink-0" />
                    <span>Manage Your Cookie &amp; Storage Preferences</span>
                  </div>
                  <span className="text-[11px] font-mono text-mu">
                    Saved Policy: {CONSENT_POLICY_VERSION}
                  </span>
                </div>

                <div className="divide-y divide-bo border border-bo rounded-lg bg-white">
                  <div className="p-3.5 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-semibold text-ink">Strictly Necessary Storage</div>
                      <p className="text-[11px] text-mu mt-0.5">
                        Required for sign-in sessions, consent settings, and core portal integrity. Cannot be disabled.
                      </p>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-emerald-800 shrink-0 pt-0.5">
                      Always On
                    </span>
                  </div>

                  <label className="p-3.5 flex items-start justify-between gap-4 cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-ink">Functional Preferences</div>
                      <p className="text-[11px] text-mu mt-0.5">
                        Remembers your preferred Zambian language and low-bandwidth data-saver setting.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={functionalPrefs}
                      onChange={(e) => setFunctionalPrefs(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-forest cursor-pointer shrink-0"
                      aria-label="Allow functional preferences storage"
                    />
                  </label>

                  <label className="p-3.5 flex items-start justify-between gap-4 cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-ink">Local Convenience History &amp; Watchlist</div>
                      <p className="text-[11px] text-mu mt-0.5">
                        Keeps recent tracking codes, bookmarked watchlist projects, ward meeting RSVPs, and local
                        site-verification votes on this device.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={historyPrefs}
                      onChange={(e) => setHistoryPrefs(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-forest cursor-pointer shrink-0"
                      aria-label="Allow local convenience history and watchlist storage"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="save-cookie-prefs-btn"
                      onClick={() =>
                        handleSavePrefs(
                          functionalPrefs,
                          historyPrefs,
                          'Your cookie and browser storage preferences have been saved.'
                        )
                      }
                      className="px-4 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Preferences</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleSavePrefs(
                          false,
                          false,
                          'Saved Essential Only mode and removed optional local preference/history entries.'
                        )
                      }
                      className="px-3.5 py-2 rounded-lg border border-bo bg-white hover:bg-slate-100 text-ink text-xs font-semibold cursor-pointer"
                    >
                      Essential Only
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearOptional}
                    className="px-3 py-2 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Optional Local Data</span>
                  </button>
                </div>

                {feedback && (
                  <div
                    data-testid="cookie-prefs-feedback"
                    className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"
                  >
                    {feedback}
                  </div>
                )}
              </section>

              {/* Real Storage Key Table */}
              <section className="space-y-3 border-t border-bo pt-6">
                <h3 className="font-serif font-bold text-lg text-ink">
                  2. Inventory of Active Browser Storage Keys
                </h3>
                <div className="overflow-x-auto border border-bo rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-ink font-semibold border-b border-bo">
                      <tr>
                        <th className="py-2.5 px-3">Storage Key</th>
                        <th className="py-2.5 px-3">Category</th>
                        <th className="py-2.5 px-3">Purpose</th>
                        <th className="py-2.5 px-3">Retention</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-bo">
                      {STORAGE_INVENTORY.map((row) => (
                        <tr key={row.key}>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-ink whitespace-nowrap">
                            {row.key}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-mu font-medium">
                            {row.category}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{row.purpose}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-mu">{row.retention}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="space-y-2 border-t border-bo pt-6">
                <h3 className="font-serif font-bold text-lg text-ink">
                  3. Essential Infrastructure Services &amp; Your Rights
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                  To deliver real-time public registries, interactive maps, and optional document scanning, the portal
                  communicates with cloud database services (Firebase Cloud Firestore &amp; Authentication), public map
                  tile providers (OpenStreetMap via Leaflet), and server-side OCR processing when a user explicitly
                  uploads an image or PDF inside the Smart Scanner. You may withdraw optional storage consent, clear
                  browser data at any time through your browser settings, or contact the Office of the Data Protection
                  Commissioner (<code>info@dataprotection.gov.zm</code>) regarding your statutory data rights under Act
                  No. 3 of 2021.
                </p>
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-bo px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 no-print">
          <span className="text-[11px] text-mu">
            Zambia CDF Tracker · Aligned with MLGRD &amp; Data Protection Act No. 3 of 2021
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
