import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Landmark,
  RotateCcw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppraisalRecord,
  ContractIpcRecord,
  IcdfmisAppraisalStage,
  IcdfmisBursaryScheduleRecord,
  IcdfmisProcessWorkflowRecord,
  IcdfmisRequisitionRecord,
} from '../types';
import type { AdminWorkflowTabId } from '../lib/stageWorkflowRouting';

export type ReviewableIcdfmisModuleRecord =
  | { kind: 'contract'; data: ContractIpcRecord }
  | { kind: 'bursary'; data: IcdfmisBursaryScheduleRecord }
  | { kind: 'appraisal'; data: AppraisalRecord }
  | { kind: 'requisition'; data: IcdfmisRequisitionRecord }
  | { kind: 'workflow'; data: IcdfmisProcessWorkflowRecord };

export interface IcdfmisRecordReviewSubmitPayload {
  officerName: string;
  referenceNo: string;
  remarks: string;
  outcome: 'advance' | 'defer' | 'reopen';
  nextStatusOrStage: string;
  openCashbookAfter?: boolean;
}

interface ReviewSpec {
  title: string;
  subtitle: string;
  currentStageLabel: string;
  nextStageLabel: string | null;
  nextStageValue: string | null;
  reopenStageValue?: string | null;
  reopenStageLabel?: string | null;
  deferStageValue?: string | null;
  refLabel: string;
  refPlaceholder: string;
  nextDestinationTab?: AdminWorkflowTabId;
  nextDestinationLabel?: string;
  canRouteCashbook?: boolean;
  isTerminal: boolean;
  isRejectedOrDeferred: boolean;
  checklist: Array<{ id: string; label: string }>;
  summaryLines: Array<{ label: string; value: string }>;
}

const PROCESS_TIERS: IcdfmisProcessWorkflowRecord['currentTier'][] = [
  'WDC Menu',
  'CDFC Menu',
  'LA Admin Menu',
  'PLGO Menu',
  'Finance Menu',
];

function buildSpec(record: ReviewableIcdfmisModuleRecord): ReviewSpec {
  if (record.kind === 'contract') {
    const c = record.data;
    const gross = Number(c.ipcCertifiedGross) || 0;
    const net = Math.max(0, gross - Math.round((gross * (Number(c.retentionPct) || 0)) / 100));
    const nextMap: Record<ContractIpcRecord['ipcStatus'], { val: ContractIpcRecord['ipcStatus'] | null; label: string | null }> = {
      Draft: { val: 'Engineer Certified', label: 'Engineer Certified (Site Measurement Verified)' },
      'Engineer Certified': { val: 'LA Verified', label: 'LA Verified (Ready for Cashbook Voucher)' },
      'LA Verified': { val: 'Paid', label: 'Paid (Voucher & EFT Settled)' },
      Paid: { val: null, label: null },
    };
    const next = nextMap[c.ipcStatus];
    return {
      title: `Contract & IPC Verification — ${c.projectName}`,
      subtitle: `${c.contractorName} · ${c.ipcNumber} (${c.contractorGrade})`,
      currentStageLabel: c.ipcStatus,
      nextStageLabel: next.label,
      nextStageValue: next.val,
      refLabel:
        c.ipcStatus === 'Draft'
          ? 'Director of Engineering Inspection Ref *'
          : c.ipcStatus === 'Engineer Certified'
            ? 'LA / Town Clerk IPC Verification Minute Ref *'
            : 'Cashbook Folio / Bank EFT Settlement Ref *',
      refPlaceholder:
        c.ipcStatus === 'Draft'
          ? 'e.g. ENG-INSP/2026/014'
          : c.ipcStatus === 'Engineer Certified'
            ? 'e.g. LA-IPC/2026/022'
            : 'e.g. CB-2026-F019 / EFT-9921',
      canRouteCashbook: c.ipcStatus === 'Engineer Certified' || c.ipcStatus === 'LA Verified',
      nextDestinationTab: c.ipcStatus === 'Engineer Certified' ? 'cashbook_vouchers' : 'projects',
      nextDestinationLabel:
        c.ipcStatus === 'Engineer Certified' ? 'CDF Cashbook & Vouchers' : 'Projects & Registry',
      isTerminal: c.ipcStatus === 'Paid',
      isRejectedOrDeferred: false,
      checklist:
        c.ipcStatus === 'Draft'
          ? [
              { id: 'site_meas', label: 'Confirmed LA Civil Engineer physical site visit & stage measurement sheet' },
              { id: 'boq_spec', label: 'Verified works meet Bill of Quantities (BOQ), ZPPA spec & quality standards' },
              { id: 'compliance', label: 'Confirmed valid NCC Grade, ZRA TPIN, PACRA & Workers Comp clearance' },
            ]
          : c.ipcStatus === 'Engineer Certified'
            ? [
                { id: 'ret_calc', label: `Verified gross IPC (K${gross.toLocaleString()}) less ${c.retentionPct}% retention = K${net.toLocaleString()} net` },
                { id: 'photos', label: 'Checked site milestone photos & project vote balance within 60% budget' },
                { id: 'la_sign', label: 'Authorized IPC voucher preparation for Town Clerk / Cashbook 3-Gate release' },
              ]
            : [
                { id: 'pv_cleared', label: 'Confirmed Payment Voucher cleared Pre-Audit & Internal Audit in Cashbook' },
                { id: 'eft_post', label: 'Verified Bank EFT / Treasury Remittance directly to contractor bank account' },
                { id: 'proj_sync', label: 'Authorized updating public Project Registry spent figure & utilization %' },
              ],
      summaryLines: [
        { label: 'Constituency', value: c.constituency },
        { label: 'Contractor', value: `${c.contractorName} (${c.contractorGrade})` },
        { label: 'Contract Sum', value: `K${(Number(c.contractSum) || 0).toLocaleString()}` },
        { label: 'Net IPC Payable', value: `K${net.toLocaleString()} (${c.retentionPct}% retention)` },
      ],
    };
  }

  if (record.kind === 'bursary') {
    const b = record.data;
    const total = (Number(b.tuitionFee) || 0) + (Number(b.boardingOrToolsFee) || 0);
    const nextMap: Record<IcdfmisBursaryScheduleRecord['status'], { val: IcdfmisBursaryScheduleRecord['status'] | null; label: string | null }> = {
      'WDC Shortlisted': { val: 'CDFC Approved', label: 'CDFC Approved & PLGO Ratified' },
      'CDFC Approved': { val: 'Voucher Queued', label: 'Voucher Queued (Cashbook 3-Gate)' },
      'Voucher Queued': { val: 'School Paid', label: 'School Paid (Direct Zero-Cash EFT)' },
      'School Paid': { val: 'Completed', label: 'Completed (Term Fees Settled)' },
      Completed: { val: null, label: null },
      'Deferred / Rejected': { val: null, label: null },
    };
    const next = nextMap[b.status];
    const isRejected = b.status === 'Deferred / Rejected';
    return {
      title: `Bursary Schedule Verification — ${b.learnerName}`,
      subtitle: `${b.stream} · ${b.institution} (${b.academicTerm})`,
      currentStageLabel: b.status,
      nextStageLabel: next.label,
      nextStageValue: next.val,
      reopenStageValue: isRejected ? 'WDC Shortlisted' : null,
      reopenStageLabel: isRejected ? 'Re-Open to WDC Shortlisted' : null,
      deferStageValue: 'Deferred / Rejected',
      refLabel:
        b.status === 'WDC Shortlisted'
          ? 'CDFC Selection & PLGO Minute Ref *'
          : b.status === 'CDFC Approved'
            ? 'Requisition & Bursary Voucher Ref *'
            : b.status === 'Voucher Queued'
              ? 'Direct School Bank EFT / Cashbook Ref *'
              : 'School Receipt / Term Confirmation Ref *',
      refPlaceholder:
        b.status === 'WDC Shortlisted'
          ? 'e.g. CDFC/BUR/2026/018'
          : b.status === 'CDFC Approved'
            ? 'e.g. PV-BUR/2026/041'
            : b.status === 'Voucher Queued'
              ? 'e.g. EFT-SCH/2026/099'
              : 'e.g. RCPT-TERM2/2026',
      canRouteCashbook: b.status === 'CDFC Approved' || b.status === 'Voucher Queued',
      nextDestinationTab: b.status === 'CDFC Approved' ? 'cashbook_vouchers' : 'bursary_schedules',
      nextDestinationLabel: b.status === 'CDFC Approved' ? 'CDF Cashbook & Vouchers' : 'Bursary Schedules',
      isTerminal: b.status === 'Completed',
      isRejectedOrDeferred: isRejected,
      checklist: [
        { id: 'residency', label: 'Verified Green/Guardian NRC, ward residency (6+ months) & vulnerability criteria' },
        { id: 'admission', label: 'Verified official public boarding / TEVETA / ZNS acceptance letter & fee invoice' },
        { id: 'zero_cash', label: 'Confirmed Zero-Cash Policy: EFT strictly to institution bank account (K0 cash to learner)' },
      ],
      summaryLines: [
        { label: 'Learner & NRC/ID', value: `${b.learnerName} (${b.nrcOrStudentId})` },
        { label: 'Institution', value: b.institution },
        { label: 'Ward / Constituency', value: `${b.wardName} · ${b.constituency}` },
        { label: 'Tuition + Boarding/Tools', value: `K${total.toLocaleString()}` },
      ],
    };
  }

  if (record.kind === 'appraisal') {
    const a = record.data;
    const order: IcdfmisAppraisalStage[] = [
      'WDC Intake',
      'Desk Appraisal',
      'Field Appraisal',
      'CDFC Approved',
      'PLGO Ratified',
      'Disbursed',
    ];
    const idx = order.indexOf(a.stage);
    const isRejected = a.stage === 'Deferred / Rejected';
    const nextStage = !isRejected && idx >= 0 && idx < order.length - 1 ? order[idx + 1] : null;
    return {
      title: `WDC & Technical Appraisal Review — ${a.targetTitle}`,
      subtitle: `${a.targetType} (${a.targetId}) · ${a.component}`,
      currentStageLabel: a.stage,
      nextStageLabel: nextStage,
      nextStageValue: nextStage,
      reopenStageValue: isRejected ? 'WDC Intake' : null,
      reopenStageLabel: isRejected ? 'Re-Open to WDC Intake' : null,
      deferStageValue: 'Deferred / Rejected',
      refLabel: 'WDC / Technical Appraisal / CDFC Minute Ref *',
      refPlaceholder: 'e.g. APR/WDC/2026/025',
      nextDestinationTab: nextStage === 'PLGO Ratified' ? 'requisitions_suppliers' : 'wdc_appraisals',
      nextDestinationLabel:
        nextStage === 'PLGO Ratified' ? 'Requisitions & Suppliers' : 'WDC & Appraisals',
      isTerminal: a.stage === 'Disbursed',
      isRejectedOrDeferred: isRejected,
      checklist: [
        { id: 'docs', label: 'Checked statutory documentation, NRC/registration & ward priority minutes' },
        { id: 'tech', label: 'Verified technical/site feasibility, costing & constituency budget ceiling' },
        { id: 'quorum', label: 'Confirmed WDC / CDFC / PLGO quorum sign-off for this appraisal step' },
      ],
      summaryLines: [
        { label: 'Target ID & Type', value: `${a.targetId} (${a.targetType})` },
        { label: 'Constituency & Ward', value: `${a.constituency} · ${a.wardName}` },
        { label: 'Estimated Cost', value: `K${(Number(a.estimatedCost) || 0).toLocaleString()}` },
        { label: 'Verification Flags', value: `${a.docsVerified ? 'Docs ✓' : 'Docs Pending'} · ${a.siteVerified ? 'Site ✓' : 'Site Pending'}` },
      ],
    };
  }

  if (record.kind === 'requisition') {
    const r = record.data;
    const order: IcdfmisRequisitionRecord['status'][] = ['Draft', 'WDC Verified', 'CDFC Approved', 'LA Payment', 'Paid'];
    const idx = order.indexOf(r.status);
    const nextVal = idx >= 0 && idx < order.length - 1 ? order[idx + 1] : null;
    return {
      title: `Requisition Verification — ${r.title}`,
      subtitle: `${r.reqNo} · ${r.stream} · ${r.supplierName}`,
      currentStageLabel: r.status,
      nextStageLabel: nextVal,
      nextStageValue: nextVal,
      refLabel: 'Procurement / CDFC / Cashbook Voucher Ref *',
      refPlaceholder: 'e.g. ZPPA/REQ/2026/088',
      canRouteCashbook: r.status === 'CDFC Approved' || r.status === 'LA Payment',
      nextDestinationTab: r.status === 'CDFC Approved' ? 'cashbook_vouchers' : 'requisitions_suppliers',
      nextDestinationLabel: r.status === 'CDFC Approved' ? 'CDF Cashbook & Vouchers' : 'Requisitions & Suppliers',
      isTerminal: r.status === 'Paid',
      isRejectedOrDeferred: false,
      checklist: [
        { id: 'tpin', label: `Confirmed supplier "${r.supplierName}" has active ZRA TPIN & verified bank details` },
        { id: 'vote', label: `Confirmed K${(Number(r.amount) || 0).toLocaleString()} is within ${r.accountType} balance` },
        { id: 'auth', label: 'Verified supporting invoice, WDC/CDFC minute & procurement authorization' },
      ],
      summaryLines: [
        { label: 'Requisition No.', value: r.reqNo },
        { label: 'Supplier / Payee', value: r.supplierName },
        { label: 'Account Vote', value: r.accountType },
        { label: 'Amount', value: `K${(Number(r.amount) || 0).toLocaleString()}` },
      ],
    };
  }

  const w = record.data;
  const idx = PROCESS_TIERS.indexOf(w.currentTier);
  const nextTier = idx >= 0 && idx < PROCESS_TIERS.length - 1 ? PROCESS_TIERS[idx + 1] : null;
  return {
    title: `Governance Workflow Escalation — ${w.title}`,
    subtitle: `${w.referenceId} · ${w.stream} · ${w.constituency}`,
    currentStageLabel: `${w.currentTier} (${w.progressPct}%)`,
    nextStageLabel: nextTier ? `${nextTier} (${Math.min(100, (idx + 2) * 20)}%)` : null,
    nextStageValue: nextTier,
    refLabel: 'Governance Committee Minute / Circular Ref *',
    refPlaceholder: 'e.g. MIN/CDFC/2026/012',
    nextDestinationTab: nextTier === 'Finance Menu' ? 'cashbook_vouchers' : 'wdc_appraisals',
    nextDestinationLabel: nextTier === 'Finance Menu' ? 'CDF Cashbook & Vouchers' : 'WDC & Appraisals',
    isTerminal: w.currentTier === 'Finance Menu',
    isRejectedOrDeferred: false,
    checklist: [
      { id: 'tier_done', label: `Confirmed all ${w.currentTier} review duties & documentation are complete` },
      { id: 'next_ready', label: 'Verified file dossier is ready for next statutory committee tier' },
    ],
    summaryLines: [
      { label: 'Reference ID', value: w.referenceId },
      { label: 'District / Ward', value: `${w.district} · ${w.wardName}` },
      { label: 'Current Officer', value: w.dataEntryOfficer },
      { label: 'Progress', value: `${w.progressPct}%` },
    ],
  };
}

interface IcdfmisRecordReviewModalProps {
  record: ReviewableIcdfmisModuleRecord | null;
  currentOfficerName: string;
  onClose: () => void;
  onSubmitReview: (
    record: ReviewableIcdfmisModuleRecord,
    payload: IcdfmisRecordReviewSubmitPayload
  ) => Promise<void>;
  onNavigateTab?: (tabId: AdminWorkflowTabId) => void;
}

export const IcdfmisRecordReviewModal: React.FC<IcdfmisRecordReviewModalProps> = ({
  record,
  currentOfficerName,
  onClose,
  onSubmitReview,
  onNavigateTab,
}) => {
  const spec = useMemo(() => (record ? buildSpec(record) : null), [record]);

  const [officerName, setOfficerName] = useState(currentOfficerName || 'CDF Departmental Officer');
  const [referenceNo, setReferenceNo] = useState('');
  const [checks, setChecks] = useState<string[]>([]);
  const [remarks, setRemarks] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!record) return;
    setOfficerName(currentOfficerName || 'CDF Departmental Officer');
    setReferenceNo('');
    setChecks([]);
    setRemarks('');
    setErrors([]);
  }, [record, currentOfficerName]);

  if (!record || !spec) return null;

  const missingItems: string[] = [];
  if (officerName.trim().length < 2) missingItems.push('Officer Name');
  if (referenceNo.trim().length < 3) missingItems.push('Official Reference No. (min 3 chars)');
  if (checks.length < spec.checklist.length) {
    missingItems.push(`${spec.checklist.length - checks.length} checklist item(s)`);
  }
  if (remarks.trim().length < 8) missingItems.push('Verification remarks (min 8 chars)');
  const formValid = missingItems.length === 0;

  const toggleCheck = (id: string) => {
    setChecks((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setErrors([]);
  };

  const handleAdvance = async (e: React.FormEvent, openCashbookAfter: boolean = false) => {
    e.preventDefault();
    if (!spec.nextStageValue) return;
    if (!formValid) {
      setErrors([`Please complete: ${missingItems.join(', ')}.`]);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitReview(record, {
        officerName: officerName.trim(),
        referenceNo: referenceNo.trim(),
        remarks: remarks.trim(),
        outcome: 'advance',
        nextStatusOrStage: spec.nextStageValue,
        openCashbookAfter,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDefer = async () => {
    if (!spec.deferStageValue) return;
    if (!officerName.trim() || remarks.trim().length < 8) {
      setErrors(['Provide Reviewing Officer Name and reason for deferring/rejecting (min 8 chars).']);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitReview(record, {
        officerName: officerName.trim(),
        referenceNo: referenceNo.trim() || 'DEFER-NOTE',
        remarks: remarks.trim(),
        outcome: 'defer',
        nextStatusOrStage: spec.deferStageValue,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopen = async () => {
    if (!spec.reopenStageValue) return;
    setSubmitting(true);
    try {
      await onSubmitReview(record, {
        officerName: officerName.trim() || currentOfficerName || 'CDF Admin',
        referenceNo: referenceNo.trim() || 'REOPEN-REVIEW',
        remarks: remarks.trim() || 'Re-opened file for fresh departmental verification.',
        outcome: 'reopen',
        nextStatusOrStage: spec.reopenStageValue,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const modalNode = (
    <div
      className="fixed inset-0 bg-black/75 z-[90] flex items-center justify-center p-3 sm:p-5 animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={spec.title}
      data-testid="icdfmis-record-review-modal"
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] animate-modal-panel">
        <div className="px-5 py-4 bg-gradient-to-r from-forest to-emerald-900 text-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-200 block">
              Mandatory Departmental Review &amp; Verification
            </span>
            <h3 className="font-serif font-extrabold text-base leading-snug mt-0.5 truncate">
              {spec.title}
            </h3>
            <p className="text-xs text-emerald-100 mt-0.5 truncate">{spec.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review modal"
            className="text-white/80 hover:text-white p-1.5 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-4">
          {/* Summary Grid */}
          <div className="grid grid-cols-2 gap-2.5 bg-slate-50 border border-bo rounded-xl p-3 text-xs">
            {spec.summaryLines.map((line) => (
              <div key={line.label}>
                <span className="text-[10px] text-mu block">{line.label}</span>
                <strong className="text-ink">{line.value}</strong>
              </div>
            ))}
          </div>

          {/* Stage Transition Banner */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase text-mu block">Current Status</span>
              <strong className="text-ink">{spec.currentStageLabel}</strong>
            </div>
            {spec.nextStageLabel && (
              <>
                <ArrowRight className="w-4 h-4 text-forest shrink-0" />
                <div>
                  <span className="text-[10px] font-bold uppercase text-forest block">Next Verification Step</span>
                  <strong className="text-emerald-950">{spec.nextStageLabel}</strong>
                </div>
              </>
            )}
          </div>

          {spec.isRejectedOrDeferred ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3 text-xs">
              <p className="text-amber-950">
                This file is currently <strong>Deferred / Rejected</strong>. You can re-open it for fresh departmental screening or close this view.
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-bo bg-white text-xs font-semibold text-ink cursor-pointer"
                >
                  Close
                </button>
                {spec.reopenStageValue && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleReopen}
                    className="px-4 py-2 rounded-xl bg-forest hover:bg-leaf text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{spec.reopenStageLabel || 'Re-Open for Review'}</span>
                  </button>
                )}
              </div>
            </div>
          ) : spec.isTerminal ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3 text-xs">
              <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>All Verification Steps Completed ({spec.currentStageLabel})</span>
              </div>
              <p className="text-emerald-900">
                All required departmental and financial sign-offs on this record are settled.
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-bo bg-white text-xs font-semibold text-ink cursor-pointer"
                >
                  Close
                </button>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab(spec.nextDestinationTab || 'cashbook_vouchers');
                    }}
                    className="px-4 py-2 rounded-xl bg-forest hover:bg-leaf text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Open {spec.nextDestinationLabel || 'Cashbook & Vouchers'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => handleAdvance(e, false)}
              className="border border-emerald-200 bg-emerald-50/30 rounded-2xl p-4 space-y-3.5"
              data-testid="icdfmis-record-review-form"
            >
              <h4 className="font-serif font-bold text-sm text-emerald-950 flex items-center gap-1.5 border-b border-emerald-200/70 pb-2">
                <ClipboardCheck className="w-4 h-4 text-forest" />
                <span>Verification Checklist &amp; Officer Sign-Off</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-mu mb-1">
                    Reviewing Officer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={officerName}
                    onChange={(e) => {
                      setOfficerName(e.target.value);
                      setErrors([]);
                    }}
                    placeholder="Officer Full Name"
                    className="w-full px-3 py-2 rounded-xl border border-bo bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-mu mb-1">
                    {spec.refLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={referenceNo}
                    onChange={(e) => {
                      setReferenceNo(e.target.value);
                      setErrors([]);
                    }}
                    placeholder={spec.refPlaceholder}
                    className="w-full px-3 py-2 rounded-xl border border-bo bg-white font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <span className="text-[11px] font-bold text-ink block">
                  Mandatory Verification Checklist ({checks.length}/{spec.checklist.length} checked):
                </span>
                <div className="space-y-2 bg-white border border-bo rounded-xl p-3">
                  {spec.checklist.map((chk) => {
                    const checked = checks.includes(chk.id);
                    return (
                      <label key={chk.id} className="flex items-start gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCheck(chk.id)}
                          className="mt-0.5 w-4 h-4 accent-forest cursor-pointer"
                        />
                        <span className={checked ? 'font-semibold text-emerald-950' : ''}>
                          {chk.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-mu">
                    Verification Findings &amp; Audit Remarks *
                  </label>
                  <span
                    className={`text-[10px] font-mono ${
                      remarks.trim().length >= 8 ? 'text-emerald-700 font-semibold' : 'text-mu'
                    }`}
                  >
                    {remarks.trim().length}/8 min chars
                  </span>
                </div>
                <textarea
                  rows={2}
                  required
                  value={remarks}
                  onChange={(e) => {
                    setRemarks(e.target.value);
                    setErrors([]);
                  }}
                  placeholder="Enter verification notes, physical site checks, fee verification, or EFT details..."
                  className="w-full px-3 py-2 rounded-xl border border-bo bg-white text-xs"
                />
              </div>

              {!formValid && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  <strong>Remaining before approval:</strong> {missingItems.join(' · ')}
                </p>
              )}

              {errors.length > 0 && (
                <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-xs text-red-800 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errors.join(' ')}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-200/70">
                {spec.deferStageValue ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleDefer}
                    className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Defer / Hold</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-xl border border-bo bg-white text-xs font-semibold text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  {spec.canRouteCashbook && onNavigateTab && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={(e) => handleAdvance(e as unknown as React.FormEvent, true)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Landmark className="w-3.5 h-3.5" />
                      <span>Verify &amp; Open Cashbook 3-Gate →</span>
                    </button>
                  )}
                  {spec.nextStageValue && (
                    <button
                      type="submit"
                      disabled={submitting || !formValid}
                      data-testid="icdfmis-record-review-submit"
                      className="px-4 py-2 rounded-xl bg-forest hover:bg-leaf disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        {submitting ? 'Saving...' : `Verify & Confirm → ${spec.nextStageValue}`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
