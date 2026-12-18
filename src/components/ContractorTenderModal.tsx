import React, { useState } from 'react';
import { Building2, CheckCircle2, FileCheck2, Hammer, X } from 'lucide-react';
import { Announcement, ContractorTenderApplication } from '../types';
import { TENDER_PIPELINE_STAGES } from '../lib/tenderPipeline';
import { CitizenSubmissionNextStageCard } from './CitizenSubmissionNextStageCard';
import { SmartDocumentScanner, SmartScanResult } from './SmartDocumentScanner';
import { zmw } from '../utils';

export interface ContractorBidDraft {
  tenderId: string;
  tenderTitle: string;
  tenderCode?: string;
  constituency: string;
  contractorHomeConstituency?: string;
  sector?: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  tpin: string;
  pacraRegNo?: string;
  zppaRegNo?: string;
  zraTaxClearanceRef?: string;
  workersCompCertNo?: string;
  nccGrade: ContractorTenderApplication['nccGrade'];
  bankOrMobile: string;
  accountNumber: string;
  bidAmount: number;
  durationWeeks: number;
  proposalSummary: string;
  methodologyNote?: string;
  complianceConfirmed: boolean;
  linkedProjectId?: string;
  linkedRequestId?: string;
}

interface ContractorTenderModalProps {
  tender: Announcement;
  constituencyOptions: string[];
  onClose: () => void;
  onSubmitBid: (draft: ContractorBidDraft) => Promise<{ ok: boolean; bidId?: string; message: string }>;
  onOpenLiveDashboard?: (refId: string) => void;
}

const NCC_GRADES: ContractorTenderApplication['nccGrade'][] = [
  'NCC Grade 1',
  'NCC Grade 2',
  'NCC Grade 3',
  'NCC Grade 4',
  'NCC Grade 5',
  'NCC Grade 6',
];

export const ContractorTenderModal: React.FC<ContractorTenderModalProps> = ({
  tender,
  constituencyOptions,
  onClose,
  onSubmitBid,
  onOpenLiveDashboard,
}) => {
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [tpin, setTpin] = useState('');
  const [pacraRegNo, setPacraRegNo] = useState('');
  const [zppaRegNo, setZppaRegNo] = useState('');
  const [zraTaxClearanceRef, setZraTaxClearanceRef] = useState('');
  const [workersCompCertNo, setWorkersCompCertNo] = useState('');
  const [nccGrade, setNccGrade] = useState<ContractorTenderApplication['nccGrade']>('NCC Grade 4');
  const [constituency, setConstituency] = useState(
    tender.constituency || constituencyOptions[0] || 'Lusaka Central'
  );
  const [contractorHomeConstituency, setContractorHomeConstituency] = useState(
    tender.constituency || constituencyOptions[0] || 'Lusaka Central'
  );
  const [bankOrMobile, setBankOrMobile] = useState('Zanaco Commercial');
  const [accountNumber, setAccountNumber] = useState('');
  const [bidAmount, setBidAmount] = useState(
    tender.tenderBudget ? String(tender.tenderBudget) : ''
  );
  const [durationWeeks, setDurationWeeks] = useState('16');
  const [proposalSummary, setProposalSummary] = useState('');
  const [methodologyNote, setMethodologyNote] = useState('');
  const [complianceConfirmed, setComplianceConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedRef, setSubmittedRef] = useState<{ bidId: string; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!companyName.trim() || !contactPerson.trim() || !phone.trim() || !email.trim()) {
      setErrorMsg('Provide registered company name, contact person, phone number, and email.');
      return;
    }
    if (!tpin.trim() || tpin.trim().length < 6) {
      setErrorMsg('Provide a valid ZRA TPIN (at least 6 characters).');
      return;
    }
    if (!accountNumber.trim()) {
      setErrorMsg('Provide your settlement bank or mobile account number.');
      return;
    }
    const numericBid = Number(bidAmount);
    const numericWeeks = Number(durationWeeks);
    if (!Number.isFinite(numericBid) || numericBid <= 0) {
      setErrorMsg('Enter a valid bid amount in ZMW.');
      return;
    }
    if (!Number.isFinite(numericWeeks) || numericWeeks <= 0) {
      setErrorMsg('Enter proposed execution duration in weeks.');
      return;
    }
    if (!proposalSummary.trim() || proposalSummary.trim().length < 20) {
      setErrorMsg('Describe your technical proposal and delivery schedule (minimum 20 characters).');
      return;
    }
    if (!complianceConfirmed) {
      setErrorMsg('Confirm statutory ZPPA, PACRA, ZRA, NCC & Workers Compensation compliance before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSubmitBid({
        tenderId: tender.id,
        tenderTitle: tender.title,
        tenderCode: tender.tenderCode,
        constituency: tender.constituency || constituency,
        contractorHomeConstituency,
        sector: tender.tenderSector || 'Community',
        companyName: companyName.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        email: email.trim(),
        tpin: tpin.trim().toUpperCase(),
        pacraRegNo: pacraRegNo.trim() || undefined,
        zppaRegNo: zppaRegNo.trim() || undefined,
        zraTaxClearanceRef: zraTaxClearanceRef.trim() || undefined,
        workersCompCertNo: workersCompCertNo.trim() || undefined,
        nccGrade,
        bankOrMobile: bankOrMobile.trim(),
        accountNumber: accountNumber.trim(),
        bidAmount: Math.round(numericBid),
        durationWeeks: Math.round(numericWeeks),
        proposalSummary: proposalSummary.trim(),
        methodologyNote: methodologyNote.trim() || undefined,
        complianceConfirmed,
        linkedProjectId: tender.linkedProjectId,
        linkedRequestId: tender.linkedRequestId,
      });
      if (!res.ok) {
        setErrorMsg(res.message);
      } else {
        setSubmittedRef({ bidId: res.bidId || 'BID', message: res.message });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contractor-tender-modal-title"
    >
      <div className="bg-white border border-bo rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 bg-white border-b border-bo px-5 py-4 flex items-start justify-between gap-3 z-10">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-indigo-700">
              <Hammer className="w-3.5 h-3.5 shrink-0" />
              <span>Contractor Tender Reply</span>
              {tender.tenderCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{tender.tenderCode}</span>
                </>
              )}
            </div>
            <h3 id="contractor-tender-modal-title" className="font-serif font-bold text-lg text-ink">
              {tender.title}
            </h3>
            <p className="text-xs text-mu">
              {tender.constituency || 'National'}
              {tender.tenderSector ? ` · ${tender.tenderSector}` : ''}
              {tender.tenderBudget ? ` · Est. Budget: ${zmw(tender.tenderBudget)}` : ''}
              {tender.tenderClosingDate ? ` · Closes ${tender.tenderClosingDate}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contractor bid modal"
            className="p-1.5 rounded-lg text-mu hover:text-ink hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedRef ? (
          <div className="p-6 space-y-4">
            <CitizenSubmissionNextStageCard
              kind="tender"
              refId={submittedRef.bidId}
              title={`${companyName} — ${tender.title}`}
              constituency={tender.constituency || constituency}
              stage={TENDER_PIPELINE_STAGES[0]}
              onOpenLiveDashboard={(refId) => {
                onOpenLiveDashboard?.(refId);
                onClose();
              }}
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-bo rounded-xl px-3.5 py-2.5">
              <div className="text-[11px] text-mu">
                <strong className="text-ink">Fast Bid Auto-Fill:</strong> Scan a ZRA Tax Clearance, PACRA certificate, or NCC card to populate contractor fields.
              </div>
              <SmartDocumentScanner
                scanContext="tender"
                buttonLabel="Scan TPIN / PACRA Doc"
                compact
                onApplyScan={(scan: SmartScanResult) => {
                  if (scan.institutionOrBusiness) setCompanyName(scan.institutionOrBusiness);
                  if (scan.fullName) setContactPerson(scan.fullName);
                  if (scan.phone) setPhone(scan.phone);
                  if (scan.email) setEmail(scan.email);
                  if (scan.tpin) setTpin(scan.tpin);
                  if (scan.receiptOrVoucherNo) setZraTaxClearanceRef(scan.receiptOrVoucherNo);
                  if (scan.amountZmw > 0) setBidAmount(String(scan.amountZmw));
                }}
              />
            </div>

            {tender.tenderRequirements && (
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl px-3.5 py-2.5 text-xs text-indigo-950 flex items-start gap-2">
                <FileCheck2 className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Eligibility &amp; Technical Requirements: </span>
                  <span>{tender.tenderRequirements}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="bid-company-name" className="text-xs font-semibold text-mu block">
                  Registered Company / Contractor Name *
                </label>
                <input
                  id="bid-company-name"
                  type="text"
                  required
                  placeholder="e.g. Zambezi Civil Contractors Ltd"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs text-ink focus:outline-none focus:border-forest"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="bid-contact-person" className="text-xs font-semibold text-mu block">
                  Authorized Representative *
                </label>
                <input
                  id="bid-contact-person"
                  type="text"
                  required
                  placeholder="e.g. Eng. Mutale Banda"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs text-ink focus:outline-none focus:border-forest"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="bid-phone" className="text-xs font-semibold text-mu block">
                  Phone Number *
                </label>
                <input
                  id="bid-phone"
                  type="tel"
                  required
                  placeholder="0977 000 000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs text-ink focus:outline-none focus:border-forest"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="bid-email" className="text-xs font-semibold text-mu block">
                  Company Email *
                </label>
                <input
                  id="bid-email"
                  type="email"
                  required
                  placeholder="tenders@company.co.zm"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs text-ink focus:outline-none focus:border-forest"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="bid-tpin" className="text-xs font-semibold text-mu block">
                  ZRA TPIN *
                </label>
                <input
                  id="bid-tpin"
                  type="text"
                  required
                  placeholder="1001234567"
                  value={tpin}
                  onChange={(e) => setTpin(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs font-mono text-ink focus:outline-none focus:border-forest"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="bid-ncc-grade" className="text-xs font-semibold text-mu block">
                  NCC Registration Grade *
                </label>
                <select
                  id="bid-ncc-grade"
                  value={nccGrade}
                  onChange={(e) => setNccGrade(e.target.value as ContractorTenderApplication['nccGrade'])}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs text-ink bg-white focus:outline-none focus:border-forest"
                >
                  {NCC_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="bid-bank" className="text-xs font-semibold text-mu block">
                  Settlement Bank / Payment Channel *
                </label>
                <input
                  id="bid-bank"
                  type="text"
                  required
                  placeholder="Zanaco / Indo Zambia Bank / Atlas Mara"
                  value={bankOrMobile}
                  onChange={(e) => setBankOrMobile(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs text-ink focus:outline-none focus:border-forest"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="bid-account" className="text-xs font-semibold text-mu block">
                  Account Number *
                </label>
                <input
                  id="bid-account"
                  type="text"
                  required
                  placeholder="Account number for IPC payments"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs font-mono text-ink focus:outline-none focus:border-forest"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="bid-amount" className="text-xs font-semibold text-mu block">
                  Quoted Bid Amount (ZMW) *
                </label>
                <input
                  id="bid-amount"
                  type="number"
                  min={1}
                  required
                  placeholder="e.g. 920000"
                  value={bidAmount}
                  onChange={(e) => setBidAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs font-mono text-ink focus:outline-none focus:border-forest"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="bid-duration" className="text-xs font-semibold text-mu block">
                  Execution Duration (Weeks) *
                </label>
                <input
                  id="bid-duration"
                  type="number"
                  min={1}
                  max={260}
                  required
                  value={durationWeeks}
                  onChange={(e) => setDurationWeeks(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs font-mono text-ink focus:outline-none focus:border-forest"
                />
              </div>
            </div>

            {/* ZPPA 5 Statutory Compliances & Local Constituency Preference */}
            <div className="border border-bo rounded-xl p-3.5 bg-slate-50/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-forest">
                  ZPPA Statutory Compliance &amp; Local Preference
                </span>
                <span className="text-[10px] text-mu">
                  Local Constituency contractors earn +15 Local Preference evaluation points
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="bid-home-const" className="text-xs font-semibold text-mu block">
                    Contractor Registered Home Constituency
                  </label>
                  <select
                    id="bid-home-const"
                    value={contractorHomeConstituency}
                    onChange={(e) => setContractorHomeConstituency(e.target.value)}
                    className="w-full px-3 py-2 border border-bo rounded-lg text-xs text-ink bg-white focus:outline-none focus:border-forest"
                  >
                    {constituencyOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="bid-pacra" className="text-xs font-semibold text-mu block">
                    PACRA Reg No. (optional)
                  </label>
                  <input
                    id="bid-pacra"
                    type="text"
                    placeholder="e.g. 120180009412"
                    value={pacraRegNo}
                    onChange={(e) => setPacraRegNo(e.target.value)}
                    className="w-full px-3 py-2 border border-bo rounded-lg text-xs font-mono text-ink bg-white focus:outline-none focus:border-forest"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="bid-zra-tcc" className="text-xs font-semibold text-mu block">
                    ZRA Tax Clearance Cert Ref (optional)
                  </label>
                  <input
                    id="bid-zra-tcc"
                    type="text"
                    placeholder="e.g. TCC-2026-88412"
                    value={zraTaxClearanceRef}
                    onChange={(e) => setZraTaxClearanceRef(e.target.value)}
                    className="w-full px-3 py-2 border border-bo rounded-lg text-xs font-mono text-ink bg-white focus:outline-none focus:border-forest"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="bid-zppa" className="text-xs font-semibold text-mu block">
                    ZPPA Reg &amp; Workers&apos; Comp Ref (optional)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      id="bid-zppa"
                      type="text"
                      placeholder="ZPPA Reg"
                      value={zppaRegNo}
                      onChange={(e) => setZppaRegNo(e.target.value)}
                      className="w-full px-2.5 py-2 border border-bo rounded-lg text-xs font-mono text-ink bg-white focus:outline-none focus:border-forest"
                    />
                    <input
                      aria-label="Workers Compensation Certificate Number"
                      type="text"
                      placeholder="Workers Comp"
                      value={workersCompCertNo}
                      onChange={(e) => setWorkersCompCertNo(e.target.value)}
                      className="w-full px-2.5 py-2 border border-bo rounded-lg text-xs font-mono text-ink bg-white focus:outline-none focus:border-forest"
                    />
                  </div>
                </div>
              </div>
            </div>

            {!tender.constituency && (
              <div className="space-y-1">
                <label htmlFor="bid-constituency" className="text-xs font-semibold text-mu block">
                  Target Constituency for Delivery *
                </label>
                <select
                  id="bid-constituency"
                  value={constituency}
                  onChange={(e) => setConstituency(e.target.value)}
                  className="w-full px-3 py-2 border border-bo rounded-lg text-xs text-ink bg-white focus:outline-none focus:border-forest"
                >
                  {constituencyOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="bid-proposal" className="text-xs font-semibold text-mu block">
                Technical Proposal &amp; BOQ Delivery Plan *
              </label>
              <textarea
                id="bid-proposal"
                rows={3}
                required
                placeholder="Summarize bill of quantities approach, key equipment, past similar CDF works, and workforce mobilization plan..."
                value={proposalSummary}
                onChange={(e) => setProposalSummary(e.target.value)}
                className="w-full px-3 py-2 border border-bo rounded-lg text-xs text-ink focus:outline-none focus:border-forest resize-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="bid-methodology" className="text-xs font-semibold text-mu block">
                Quality Assurance &amp; Site Compliance Notes (optional)
              </label>
              <input
                id="bid-methodology"
                type="text"
                placeholder="e.g. Engineer sign-off at foundation, slab & roofing IPC milestones"
                value={methodologyNote}
                onChange={(e) => setMethodologyNote(e.target.value)}
                className="w-full px-3 py-2 border border-bo rounded-lg text-xs text-ink focus:outline-none focus:border-forest"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 bg-slate-50 border border-bo rounded-xl p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={complianceConfirmed}
                onChange={(e) => setComplianceConfirmed(e.target.checked)}
                className="mt-0.5 accent-forest cursor-pointer"
              />
              <span>
                I confirm this company holds valid PACRA registration, ZRA Tax Clearance, NCC grading, ZPPA registration, and Workers&apos; Compensation compliance, and accepts milestone IPC &amp; retention audit rules.
              </span>
            </label>

            {errorMsg && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 font-medium">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-bo">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-bo bg-white hover:bg-slate-50 text-xs font-medium text-mu cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-forest hover:bg-leaf disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{submitting ? 'Submitting Bid...' : 'Submit Contractor Bid'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
