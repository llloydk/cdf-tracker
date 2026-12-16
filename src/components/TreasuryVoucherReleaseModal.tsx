import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  Landmark,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Application,
  CashbookVoucherRecord,
  ContractorTenderApplication,
  ProjectRequest,
} from '../types';
import { CdfAccountLedgerSummary } from '../lib/icdfmisEngine';
import type { AdminWorkflowTabId } from '../lib/stageWorkflowRouting';
import {
  buildTreasuryGateArtifacts,
  getNextTreasuryGate,
  validateTreasuryGateSubmission,
} from '../lib/sequentialWorkflow';

interface TreasuryVoucherReleaseModalProps {
  voucher: CashbookVoucherRecord;
  accountLedger?: CdfAccountLedgerSummary;
  linkedApplication?: Application;
  linkedRequest?: ProjectRequest;
  linkedTenderBid?: ContractorTenderApplication;
  currentUserName: string;
  zmw: (n: number) => string;
  onExecuteTreasuryGate: (
    updatedVoucher: CashbookVoucherRecord,
    cashbookDebitEntry?: CashbookVoucherRecord
  ) => Promise<void>;
  onNavigateAdminTab?: (tabId: AdminWorkflowTabId, focusTargetId?: string) => void;
  onClose: () => void;
}

const PAYMENT_CHANNELS: NonNullable<CashbookVoucherRecord['paymentChannel']>[] = [
  'Bank EFT',
  'Treasury Cheque',
  'MTN MoMo',
  'Airtel Money',
  'Council Bank Deposit',
];

export const TreasuryVoucherReleaseModal: React.FC<TreasuryVoucherReleaseModalProps> = ({
  voucher,
  accountLedger,
  linkedApplication,
  linkedRequest,
  linkedTenderBid,
  currentUserName,
  zmw,
  onExecuteTreasuryGate,
  onNavigateAdminTab,
  onClose,
}) => {
  const gate = useMemo(() => getNextTreasuryGate(voucher.status), [voucher.status]);
  const availableBalance = accountLedger?.availableBalance ?? 0;

  const [officerName, setOfficerName] = useState(currentUserName || 'LA Treasury Officer');
  const [refNo, setRefNo] = useState('');
  const [notes, setNotes] = useState('');
  const [checksCompleted, setChecksCompleted] = useState<string[]>([]);

  // Gate 3 Cashbook entry & dual authorization inputs
  const [paymentChannel, setPaymentChannel] =
    useState<NonNullable<CashbookVoucherRecord['paymentChannel']>>('Bank EFT');
  const [treasuryRefNo, setTreasuryRefNo] = useState('');
  const [cashbookFolio, setCashbookFolio] = useState('');
  const [confirmedAmount, setConfirmedAmount] = useState(String(voucher.amount || 0));
  const [laApproverName, setLaApproverName] = useState('');
  const [laApprovalRef, setLaApprovalRef] = useState('');
  const [dualSignOffConfirmed, setDualSignOffConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    setOfficerName(currentUserName || 'LA Treasury Officer');
    setRefNo('');
    setNotes('');
    setChecksCompleted([]);
    setTreasuryRefNo(voucher.treasuryRefNo || '');
    setCashbookFolio(voucher.cashbookFolio || '');
    setConfirmedAmount(String(voucher.amount || 0));
    setLaApproverName(voucher.laApprovedBy || '');
    setLaApprovalRef(voucher.laApprovalRef || '');
    setDualSignOffConfirmed(false);
    setErrors([]);
  }, [voucher.id, voucher.status, currentUserName, voucher.amount, voucher.treasuryRefNo, voucher.cashbookFolio, voucher.laApprovedBy, voucher.laApprovalRef]);

  const toggleCheck = (id: string) => {
    setChecksCompleted((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setErrors([]);
  };

  const validation = useMemo(() => {
    if (!gate) return { valid: false, errors: [] };
    return validateTreasuryGateSubmission(voucher, gate, {
      officerName,
      refNo,
      notes,
      checksCompleted,
      availableBalance,
      paymentChannel,
      treasuryRefNo,
      cashbookFolio,
      confirmedAmount: Number(confirmedAmount),
      laApproverName,
      laApprovalRef,
      dualSignOffConfirmed,
    });
  }, [
    gate,
    voucher,
    officerName,
    refNo,
    notes,
    checksCompleted,
    availableBalance,
    paymentChannel,
    treasuryRefNo,
    cashbookFolio,
    confirmedAmount,
    laApproverName,
    laApprovalRef,
    dualSignOffConfirmed,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gate) return;
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setSubmitting(true);
    setErrors([]);
    try {
      const today = new Date().toISOString().split('T')[0];
      const artifacts = buildTreasuryGateArtifacts(
        voucher,
        gate,
        {
          officerName,
          refNo,
          notes,
          checksCompleted,
          availableBalance,
          paymentChannel,
          treasuryRefNo,
          cashbookFolio,
          confirmedAmount: Number(confirmedAmount),
          laApproverName,
          laApprovalRef,
          dualSignOffConfirmed,
        },
        today
      );
      await onExecuteTreasuryGate(artifacts.updatedVoucher, artifacts.cashbookDebitEntry);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const gateSteps = [
    {
      num: 1,
      label: 'Accounts Pre-Audit',
      done: Boolean(voucher.preAuditAt) || voucher.status !== 'Pending CDFC',
      active: voucher.status === 'Pending CDFC',
      meta: voucher.preAuditBy
        ? `${voucher.preAuditBy} · ${voucher.preAuditRef || ''} (${voucher.preAuditAt || ''})`
        : null,
    },
    {
      num: 2,
      label: 'Internal Audit & Ceiling',
      done: Boolean(voucher.auditClearedAt) || voucher.status === 'LA Approved' || voucher.status === 'Paid',
      active: voucher.status === 'Audit Verified',
      meta: voucher.auditClearedBy
        ? `${voucher.auditClearedBy} · ${voucher.auditClearanceRef || ''} (${voucher.auditClearedAt || ''})`
        : null,
    },
    {
      num: 3,
      label: 'Cashbook Entry & Release',
      done: voucher.status === 'Paid',
      active: voucher.status === 'LA Approved',
      meta: voucher.treasuryReleasedBy
        ? `${voucher.treasuryReleasedBy} · Folio ${voucher.cashbookFolio || '—'} · Ref ${voucher.treasuryRefNo || '—'}`
        : null,
    },
  ];

  const insufficientBalance =
    accountLedger && Number(voucher.amount || 0) > accountLedger.availableBalance;

  const modalNode = (
    <div
      className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      data-testid="treasury-voucher-release-modal"
    >
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-indigo-200">
              <span>Council Treasury &amp; Cashbook Fund Release</span>
              <span>·</span>
              <span className="font-mono text-white">{voucher.voucherNo}</span>
              <span>·</span>
              <span>{voucher.constituency}</span>
            </div>
            <h3 className="font-serif font-extrabold text-base sm:text-lg leading-snug">
              {voucher.payeeOrSource} — {zmw(voucher.amount)}
            </h3>
            <p className="text-xs text-indigo-100/90">
              CDF Account: <strong>{voucher.accountType}</strong> · Current Voucher Status:{' '}
              <strong>{voucher.status}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Treasury Voucher Release modal"
            className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1 p-5 space-y-5">
          {/* 3-Gate Progress Stepper */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {gateSteps.map((st) => (
              <div
                key={st.num}
                className={`rounded-xl border p-3 text-xs space-y-1 ${
                  st.done
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : st.active
                      ? 'bg-indigo-50 border-indigo-400 text-indigo-950 ring-1 ring-indigo-300'
                      : 'bg-slate-50 border-bo text-mu'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-bold">
                  <span>
                    Gate {st.num}: {st.label}
                  </span>
                  {st.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : st.active ? (
                    <Landmark className="w-4 h-4 text-indigo-700 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </div>
                <div className="text-[10px]">
                  {st.meta ? st.meta : st.active ? 'Active verification gate' : 'Locked until prior gate clears'}
                </div>
              </div>
            ))}
          </div>

          {/* Sub-Account Statutory Ceiling vs Requested Voucher Amount */}
          {accountLedger && (
            <div
              className={`rounded-xl border p-3.5 text-xs flex flex-wrap items-center justify-between gap-3 ${
                insufficientBalance
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-slate-50 border-bo text-ink'
              }`}
            >
              <div>
                <span className="text-[10px] uppercase font-bold block opacity-75">
                  Statutory Sub-Account Balance Check ({accountLedger.accountType})
                </span>
                <span className="text-xs">
                  Ceiling: <strong className="font-mono">{zmw(accountLedger.budgetCeiling)}</strong> ·
                  Disbursed: <strong className="font-mono">{zmw(accountLedger.vouchersDisbursed)}</strong> ·{' '}
                  Available: <strong className="font-mono text-forest">{zmw(accountLedger.availableBalance)}</strong>
                </span>
              </div>
              <div className="font-mono font-bold">
                Voucher Debit: {zmw(voucher.amount)}
                {insufficientBalance && (
                  <span className="block text-[10px] text-red-700">
                    Exceeds available ceiling!
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Linked Underlying File Summary */}
          {(linkedApplication || linkedRequest || linkedTenderBid) && (
            <div className="bg-slate-50 border border-bo rounded-xl p-3.5 text-xs space-y-2">
              <div className="font-bold text-ink flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-forest" />
                <span>Linked Underlying Application / Contract File</span>
              </div>
              {linkedApplication && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] text-mu block">Applicant &amp; NRC</span>
                    <strong className="text-ink">
                      {linkedApplication.applicantName} ({linkedApplication.nrc})
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-mu block">Category &amp; Enterprise</span>
                    <strong className="text-ink">
                      {linkedApplication.category} ·{' '}
                      {linkedApplication.businessName ||
                        linkedApplication.institution ||
                        linkedApplication.farmingType ||
                        'Verified'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-mu block">Contact</span>
                    <strong className="font-mono text-ink">
                      {linkedApplication.contact} · {linkedApplication.email}
                    </strong>
                  </div>
                </div>
              )}
              {linkedRequest && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] text-mu block">Community Project</span>
                    <strong className="text-ink">{linkedRequest.name}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-mu block">Proposer &amp; Sector</span>
                    <strong className="text-ink">
                      {linkedRequest.submitterName} · {linkedRequest.sector}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-mu block">Beneficiaries</span>
                    <strong className="text-ink">{linkedRequest.beneficiaries || 'Community-wide'}</strong>
                  </div>
                </div>
              )}
              {linkedTenderBid && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] text-mu block">Awarded Contractor</span>
                    <strong className="text-ink">
                      {linkedTenderBid.companyName} ({linkedTenderBid.nccGrade})
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-mu block">ZRA TPIN &amp; Account</span>
                    <strong className="font-mono text-ink">
                      TPIN {linkedTenderBid.tpin} · {linkedTenderBid.bankOrMobile} {linkedTenderBid.accountNumber}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-mu block">Tender</span>
                    <strong className="text-ink">{linkedTenderBid.tenderTitle}</strong>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Active Treasury Gate Form or Already Paid Summary */}
          {gate ? (
            <form
              onSubmit={handleSubmit}
              className="border border-indigo-200 bg-indigo-50/25 rounded-2xl p-4 space-y-4"
              data-testid={`treasury-gate-${gate.gateNumber}-form`}
            >
              <div className="border-b border-indigo-200/80 pb-2.5">
                <h4 className="font-serif font-bold text-sm text-indigo-950 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-indigo-700" />
                  <span>{gate.title}</span>
                </h4>
                <p className="text-[11px] text-indigo-900 mt-0.5">{gate.subtitle}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-mu mb-1">
                    {gate.gateNumber === 3
                      ? 'LA Treasurer / Disbursing Officer *'
                      : gate.gateNumber === 2
                        ? 'Internal Auditor Name *'
                        : 'Accounts Pre-Audit Officer *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={officerName}
                    onChange={(e) => setOfficerName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-bo bg-white text-xs"
                  />
                </div>

                {gate.gateNumber !== 3 ? (
                  <div>
                    <label className="block text-[11px] font-semibold text-mu mb-1">
                      {gate.gateNumber === 1
                        ? 'Pre-Audit Voucher Check Ref *'
                        : 'Internal Audit Clearance Ref *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={refNo}
                      onChange={(e) => {
                        setRefNo(e.target.value);
                        setErrors([]);
                      }}
                      placeholder={
                        gate.gateNumber === 1 ? 'e.g. PA-ACC/2026/019' : 'e.g. IA-CLR/2026/042'
                      }
                      className="w-full px-3 py-2 rounded-xl border border-bo bg-white font-mono text-xs"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-semibold text-mu mb-1">
                      Disbursement Channel *
                    </label>
                    <select
                      value={paymentChannel}
                      onChange={(e) =>
                        setPaymentChannel(
                          e.target.value as NonNullable<CashbookVoucherRecord['paymentChannel']>
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border border-bo bg-white text-xs"
                    >
                      {PAYMENT_CHANNELS.map((ch) => (
                        <option key={ch} value={ch}>
                          {ch}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Gate 3 Mandatory Cashbook Entry & Dual Sign-off Fields */}
              {gate.gateNumber === 3 && (
                <div className="bg-white border border-indigo-200 rounded-xl p-3.5 space-y-3">
                  <div className="text-[11px] font-bold text-indigo-950 uppercase tracking-wider">
                    Mandatory Cashbook Debit Ledger Entry &amp; Dual Sign-Off
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-mu mb-1">
                        Bank EFT / Cheque / MoMo Ref *
                      </label>
                      <input
                        type="text"
                        required
                        value={treasuryRefNo}
                        onChange={(e) => {
                          setTreasuryRefNo(e.target.value);
                          setErrors([]);
                        }}
                        placeholder="e.g. EFT-ZNC-2026-0842"
                        className="w-full px-3 py-2 rounded-xl border border-bo bg-slate-50 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-mu mb-1">
                        Cashbook Folio No. *
                      </label>
                      <input
                        type="text"
                        required
                        value={cashbookFolio}
                        onChange={(e) => {
                          setCashbookFolio(e.target.value);
                          setErrors([]);
                        }}
                        placeholder="e.g. CB-2026-F041"
                        className="w-full px-3 py-2 rounded-xl border border-bo bg-slate-50 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-mu mb-1">
                        Cashbook Debit Amount (ZMW) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={voucher.amount}
                        required
                        value={confirmedAmount}
                        onChange={(e) => {
                          setConfirmedAmount(e.target.value);
                          setErrors([]);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-bo bg-slate-50 font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-mu mb-1">
                        Town Clerk / Council Secretary Co-Signatory *
                      </label>
                      <input
                        type="text"
                        required
                        value={laApproverName}
                        onChange={(e) => {
                          setLaApproverName(e.target.value);
                          setErrors([]);
                        }}
                        placeholder="e.g. Town Clerk M. Banda"
                        className="w-full px-3 py-2 rounded-xl border border-bo bg-slate-50 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-mu mb-1">
                        Warrant / Dual Sign-Off Ref *
                      </label>
                      <input
                        type="text"
                        required
                        value={laApprovalRef}
                        onChange={(e) => {
                          setLaApprovalRef(e.target.value);
                          setErrors([]);
                        }}
                        placeholder="e.g. WAR-TC/2026/015"
                        className="w-full px-3 py-2 rounded-xl border border-bo bg-slate-50 font-mono text-xs"
                      />
                    </div>
                  </div>
                  <label className="flex items-start gap-2 text-xs font-semibold text-indigo-950 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={dualSignOffConfirmed}
                      onChange={(e) => {
                        setDualSignOffConfirmed(e.target.checked);
                        setErrors([]);
                      }}
                      className="mt-0.5 w-4 h-4 accent-indigo-700"
                    />
                    <span>
                      I confirm both LA Treasurer and Town Clerk / Council Secretary signed this Payment Voucher and authorized posting Cashbook Payment entry{' '}
                      <span className="font-mono">CB-PAY-{voucher.id}</span>.
                    </span>
                  </label>
                </div>
              )}

              {/* Gate Checklist */}
              <div className="bg-white border border-bo rounded-xl p-3 space-y-2 text-xs">
                <span className="text-[11px] font-bold text-ink block">
                  Required Treasury Gate {gate.gateNumber} Verification:
                </span>
                {gate.requiredChecks.map((chk) => (
                  <label key={chk.id} className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checksCompleted.includes(chk.id)}
                      onChange={() => toggleCheck(chk.id)}
                      className="mt-0.5 w-4 h-4 accent-indigo-700"
                    />
                    <span>{chk.label}</span>
                  </label>
                ))}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">
                  Treasury Gate {gate.gateNumber} Audit &amp; Cashbook Remarks *
                </label>
                <textarea
                  rows={2}
                  required
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    setErrors([]);
                  }}
                  placeholder="Record verification findings, bank/MoMo transfer confirmation, or cashbook folio details..."
                  className="w-full px-3 py-2 rounded-xl border border-bo bg-white text-xs"
                />
              </div>

              {!validation.valid && validation.errors.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-900">
                  <strong>To pass Gate {gate.gateNumber}:</strong> {validation.errors.join(' · ')}
                </div>
              )}

              {errors.length > 0 && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800 space-y-1"
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Cannot advance Treasury Gate {gate.gateNumber}:</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {errors.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-indigo-200/80">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-bo bg-white text-xs font-semibold text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !validation.valid}
                  data-testid={`treasury-gate-${gate.gateNumber}-submit`}
                  className="px-4 py-2 rounded-xl bg-forest hover:bg-leaf disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {submitting
                      ? 'Recording & Syncing...'
                      : gate.gateNumber === 1
                        ? 'Pass Gate 1 → Audit Verified'
                        : gate.gateNumber === 2
                          ? 'Pass Gate 2 → LA Approved'
                          : 'Post Cashbook Debit & Release Funds'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-950 space-y-1.5">
              <div className="font-bold text-sm flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>All 3 Treasury Gates Cleared &amp; Cashbook Entry Settled</span>
              </div>
              <p>
                Payment Channel: <strong>{voucher.paymentChannel || 'Bank EFT'}</strong> ·
                Treasury Ref: <strong className="font-mono">{voucher.treasuryRefNo || 'Settled'}</strong> ·
                Cashbook Folio: <strong className="font-mono">{voucher.cashbookFolio || 'Posted'}</strong>
              </p>
              <div className="pt-2 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded-xl bg-white border border-emerald-300 text-xs font-semibold text-emerald-900 cursor-pointer"
                >
                  Close
                </button>
                {onNavigateAdminTab && (() => {
                  const targetTab: AdminWorkflowTabId =
                    voucher.id.startsWith('PV-IPC-') || voucher.id.startsWith('PV-TND-') || linkedTenderBid
                      ? 'contracts_ipc'
                      : linkedApplication?.category === 'Bursary'
                        ? 'bursary_schedules'
                        : 'fund_loan_tracker';
                  const targetLabel =
                    targetTab === 'contracts_ipc'
                      ? 'Open Contracts & IPCs'
                      : targetTab === 'bursary_schedules'
                        ? 'Open Bursary Schedules'
                        : 'Open Fund & Loan Tracking';
                  const focusId = linkedApplication?.id || linkedRequest?.id || undefined;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateAdminTab(targetTab, focusId);
                      }}
                      className="px-4 py-1.5 rounded-xl bg-forest hover:bg-leaf text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{targetLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
