import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  History,
  Landmark,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  Application,
  ContractorTenderApplication,
  DepartmentalReviewEntry,
  ProjectRequest,
} from '../types';
import { resolveApplicationStage, resolveRequestStage } from '../lib/systematicPipeline';
import { resolveTenderStage } from '../lib/tenderPipeline';
import { getStageRouteDescriptor, type AdminWorkflowTabId } from '../lib/stageWorkflowRouting';
import {
  buildDepartmentReviewRecord,
  getDepartmentReviewSpec,
  validateDepartmentReviewSubmission,
} from '../lib/sequentialWorkflow';
import {
  computePlgoSlaStatus,
  evaluateApplicationMlgrdCompliance,
  evaluateTenderBidCompliance,
} from '../lib/mlgrdWorkflowRules';

export type ReviewableWorkflowRecord =
  | { kind: 'application'; data: Application }
  | { kind: 'request'; data: ProjectRequest }
  | { kind: 'tender'; data: ContractorTenderApplication };

interface DepartmentReviewModalProps {
  record: ReviewableWorkflowRecord;
  currentUserName: string;
  zmw: (n: number) => string;
  onApproveAndAdvance: (
    nextStage: string,
    reviewEntry: DepartmentalReviewEntry
  ) => Promise<void>;
  onProcurementHandoffToTreasury?: (
    reviewEntry: DepartmentalReviewEntry
  ) => Promise<void>;
  onDeferReject: (
    rejectedStage: string,
    reviewEntry: DepartmentalReviewEntry
  ) => Promise<void>;
  onReopenRecord?: () => Promise<void>;
  onOpenTreasuryReleaseDesk?: () => void;
  onNavigateAdminTab?: (tabId: AdminWorkflowTabId) => void;
  onClose: () => void;
}

export const DepartmentReviewModal: React.FC<DepartmentReviewModalProps> = ({
  record,
  currentUserName,
  zmw,
  onApproveAndAdvance,
  onProcurementHandoffToTreasury,
  onDeferReject,
  onReopenRecord,
  onOpenTreasuryReleaseDesk,
  onNavigateAdminTab,
  onClose,
}) => {
  const currentStage = useMemo(() => {
    if (record.kind === 'application') return resolveApplicationStage(record.data);
    if (record.kind === 'request') return resolveRequestStage(record.data);
    return resolveTenderStage(record.data);
  }, [record]);

  const appCategory =
    record.kind === 'application' ? record.data.category : undefined;
  const route = useMemo(
    () => getStageRouteDescriptor(record.kind, currentStage, appCategory),
    [record.kind, currentStage, appCategory]
  );
  const spec = useMemo(
    () => getDepartmentReviewSpec(record.kind, currentStage, appCategory),
    [record.kind, currentStage, appCategory]
  );

  const plgoSla = useMemo(
    () => computePlgoSlaStatus(currentStage, record.data.stageUpdatedAt),
    [currentStage, record.data.stageUpdatedAt]
  );
  const appMlgrdEval = useMemo(
    () => (record.kind === 'application' ? evaluateApplicationMlgrdCompliance(record.data) : null),
    [record]
  );
  const tenderCompliance = useMemo(
    () => (record.kind === 'tender' ? evaluateTenderBidCompliance(record.data) : null),
    [record]
  );

  const [reviewedBy, setReviewedBy] = useState(currentUserName || 'CDF Departmental Officer');
  const [meetingOrRefNo, setMeetingOrRefNo] = useState('');
  const [checksCompleted, setChecksCompleted] = useState<string[]>([]);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorList, setErrorList] = useState<string[]>([]);

  useEffect(() => {
    setReviewedBy(currentUserName || 'CDF Departmental Officer');
    setMeetingOrRefNo('');
    setChecksCompleted([]);
    setRemarks('');
    setErrorList([]);
  }, [record.kind, record.data.id, currentStage, currentUserName]);

  const toggleCheck = (id: string) => {
    setChecksCompleted((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setErrorList([]);
  };

  const approveValidation = useMemo(
    () =>
      validateDepartmentReviewSubmission(spec, {
        reviewedBy,
        meetingOrRefNo,
        checksCompleted,
        remarks,
        outcome: 'Approved & Advanced',
      }),
    [spec, reviewedBy, meetingOrRefNo, checksCompleted, remarks]
  );

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spec.nextStage) return;
    if (!approveValidation.valid) {
      setErrorList(approveValidation.errors);
      return;
    }
    setSubmitting(true);
    setErrorList([]);
    try {
      const today = new Date().toISOString().split('T')[0];
      const entry = buildDepartmentReviewRecord(
        spec,
        {
          reviewedBy,
          meetingOrRefNo,
          checksCompleted,
          remarks,
          outcome: 'Approved & Advanced',
        },
        today
      );
      if (spec.requiresTreasuryGateBeforeRelease && onProcurementHandoffToTreasury) {
        onClose();
        await onProcurementHandoffToTreasury(entry);
      } else {
        await onApproveAndAdvance(spec.nextStage, entry);
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeferSubmit = async () => {
    const rejectValidation = validateDepartmentReviewSubmission(spec, {
      reviewedBy,
      meetingOrRefNo,
      checksCompleted,
      remarks,
      outcome: 'Deferred / Rejected',
    });
    if (!rejectValidation.valid) {
      setErrorList(rejectValidation.errors);
      return;
    }
    setSubmitting(true);
    setErrorList([]);
    try {
      const today = new Date().toISOString().split('T')[0];
      const rejectedStage =
        record.kind === 'tender' ? 'Rejected / Disqualified' : 'Rejected / Deferred';
      const entry = buildDepartmentReviewRecord(
        spec,
        {
          reviewedBy,
          meetingOrRefNo,
          checksCompleted,
          remarks,
          outcome: 'Deferred / Rejected',
        },
        today
      );
      await onDeferReject(rejectedStage, entry);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const priorReviews = record.data.departmentalReviews || [];
  const stageHistory = record.data.stageHistory || [];
  const procurementAlreadyVerified =
    spec.requiresTreasuryGateBeforeRelease &&
    priorReviews.some((r) => r.stage === spec.currentStage && r.outcome === 'Approved & Advanced');

  const modalNode = (
    <div
      className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      data-testid="department-review-modal"
    >
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-forest px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
              <span>{spec.departmentLabel}</span>
              <span>·</span>
              <span>
                Stage {route.stageNumber} of {route.totalStages}
              </span>
              <span>·</span>
              <span className="font-mono text-white">{record.data.id}</span>
            </div>
            <h3 className="font-serif font-extrabold text-base sm:text-lg leading-snug">
              {record.kind === 'application'
                ? `${record.data.applicantName} — ${record.data.category}`
                : record.kind === 'request'
                  ? record.data.name
                  : `${record.data.companyName} — ${record.data.tenderTitle}`}
            </h3>
            <p className="text-xs text-emerald-100/90">
              Current Stage: <strong>{route.stage}</strong>
              {spec.nextStage && spec.nextDepartmentLabel
                ? ` → Next: ${spec.nextStage} (${spec.nextDepartmentLabel})`
                : ''}
            </p>
            {plgoSla.applicable && (
              <div className="inline-block mt-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-300/40 text-[10px] font-mono text-amber-100">
                {plgoSla.label}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close departmental review modal"
            className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1 p-5 space-y-5">
          {/* Full Submission Dossier */}
          <section
            className="bg-slate-50 border border-bo rounded-2xl p-4 space-y-3"
            data-testid="review-full-dossier"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-2">
              <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-forest" />
                <span>Complete Applicant / Request File for Verification</span>
              </h4>
              <span className="text-[11px] font-mono text-mu">
                Constituency: <strong className="text-ink">{record.data.constituency}</strong>
              </span>
            </div>

            {record.kind === 'application' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Applicant Name</span>
                    <strong className="text-ink inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-forest shrink-0" />
                      <span>{record.data.applicantName}</span>
                    </strong>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">NRC Number</span>
                    <strong className="font-mono text-ink">{record.data.nrc || 'Not provided'}</strong>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Requested Amount</span>
                    <strong className="font-mono text-forest tabular-nums">
                      {record.data.amount ? zmw(Number(record.data.amount)) : 'N/A'}
                    </strong>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Phone</span>
                    <strong className="font-mono text-ink inline-flex items-center gap-1">
                      <Phone className="w-3 h-3 text-mu" />
                      <span>{record.data.contact || 'Not provided'}</span>
                    </strong>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Email</span>
                    <strong className="text-ink inline-flex items-center gap-1 break-all">
                      <Mail className="w-3 h-3 text-mu shrink-0" />
                      <span>{record.data.email || 'Not provided'}</span>
                    </strong>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Intake Status &amp; Date</span>
                    <strong className="text-ink">
                      {record.data.status} · <span className="font-mono">{record.data.date}</span>
                    </strong>
                  </div>
                </div>

                {/* Category-specific fields */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {record.data.businessName && (
                    <div className="bg-white border border-bo rounded-xl p-2.5">
                      <span className="text-[10px] text-mu uppercase block">Business / Co-op</span>
                      <strong className="text-ink">
                        {record.data.businessName}
                        {record.data.businessSector ? ` (${record.data.businessSector})` : ''}
                      </strong>
                    </div>
                  )}
                  {record.data.loanCollateral && (
                    <div className="bg-white border border-bo rounded-xl p-2.5">
                      <span className="text-[10px] text-mu uppercase block">Loan Collateral / Term</span>
                      <strong className="text-ink">
                        {record.data.loanCollateral}
                        {record.data.loanRepaymentMonths ? ` · ${record.data.loanRepaymentMonths} mos` : ''}
                      </strong>
                    </div>
                  )}
                  {record.data.institution && (
                    <div className="bg-white border border-bo rounded-xl p-2.5">
                      <span className="text-[10px] text-mu uppercase block">School / Institution</span>
                      <strong className="text-ink">
                        {record.data.institution}
                        {record.data.levelOfStudy ? ` · ${record.data.levelOfStudy}` : ''}
                      </strong>
                    </div>
                  )}
                  {record.data.guardianName && (
                    <div className="bg-white border border-bo rounded-xl p-2.5">
                      <span className="text-[10px] text-mu uppercase block">Guardian Name</span>
                      <strong className="text-ink">{record.data.guardianName}</strong>
                    </div>
                  )}
                  {record.data.farmingType && (
                    <div className="bg-white border border-bo rounded-xl p-2.5">
                      <span className="text-[10px] text-mu uppercase block">Farming Enterprise</span>
                      <strong className="text-ink">
                        {record.data.farmingType}
                        {record.data.farmSize ? ` (${record.data.farmSize})` : ''}
                      </strong>
                    </div>
                  )}
                  {record.data.lat != null && record.data.lng != null && (
                    <div className="bg-white border border-bo rounded-xl p-2.5">
                      <span className="text-[10px] text-mu uppercase block">Captured GPS</span>
                      <strong className="font-mono text-emerald-700 inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        <span>
                          {record.data.lat.toFixed(4)}, {record.data.lng.toFixed(4)}
                        </span>
                      </strong>
                    </div>
                  )}
                </div>

                <div className="bg-white border border-bo rounded-xl p-3 space-y-1">
                  <span className="text-[10px] font-bold text-mu uppercase block">
                    Full Application Purpose &amp; Justification
                  </span>
                  <p className="text-xs text-ink leading-relaxed whitespace-pre-wrap">
                    {record.data.purpose}
                  </p>
                </div>

                {appMlgrdEval && (appMlgrdEval.highlights.length > 0 || appMlgrdEval.warnings.length > 0) && (
                  <div className="bg-white border border-bo rounded-xl p-3 space-y-1.5 text-xs">
                    <span className="text-[10px] font-bold text-forest uppercase block">
                      MLGRD &amp; iCDFMIS Statutory Compliance Check
                    </span>
                    {appMlgrdEval.highlights.map((h) => (
                      <div key={h} className="text-emerald-900 flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </div>
                    ))}
                    {appMlgrdEval.warnings.map((w) => (
                      <div key={w} className="text-amber-800 flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {record.data.adminDecisionNote && (
                  <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 text-xs text-indigo-950">
                    <strong className="text-[10px] uppercase tracking-wider text-indigo-700 block mb-0.5">
                      Intake Admin Decision Note
                    </strong>
                    {record.data.adminDecisionNote}
                  </div>
                )}
              </div>
            )}

            {record.kind === 'request' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Community Proposer</span>
                    <strong className="text-ink">{record.data.submitterName || 'Citizen'}</strong>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Contact &amp; Email</span>
                    <strong className="text-ink block font-mono">
                      {record.data.submitterContact || 'N/A'}
                    </strong>
                    <span className="text-[11px] text-mu break-all">
                      {record.data.submitterEmail || 'No email'}
                    </span>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Estimated Budget &amp; Reach</span>
                    <strong className="font-mono text-forest tabular-nums block">
                      {record.data.cost ? zmw(Number(String(record.data.cost).replace(/[^0-9.]/g, ''))) : 'N/A'}
                    </strong>
                    <span className="text-[11px] text-mu">
                      {record.data.beneficiaries ? `${Number(record.data.beneficiaries).toLocaleString()} beneficiaries` : 'Beneficiaries not stated'}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Sector &amp; Date</span>
                    <strong className="text-ink">
                      {record.data.sector} · <span className="font-mono">{record.data.date}</span>
                    </strong>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Community Support Votes</span>
                    <strong className="text-ink tabular-nums">
                      👍 {record.data.votes || 0} support · 👎 {record.data.rejects || 0} object
                    </strong>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Intake Status</span>
                    <strong className="text-emerald-800">{record.data.status}</strong>
                  </div>
                </div>
                <div className="bg-white border border-bo rounded-xl p-3 space-y-1">
                  <span className="text-[10px] font-bold text-mu uppercase block">
                    Full Project Scope &amp; Community Justification
                  </span>
                  <p className="text-xs text-ink leading-relaxed whitespace-pre-wrap">
                    {record.data.desc}
                  </p>
                </div>
                {record.data.adminDecisionNote && (
                  <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 text-xs text-indigo-950">
                    <strong className="text-[10px] uppercase tracking-wider text-indigo-700 block mb-0.5">
                      Intake Admin Decision Note
                    </strong>
                    {record.data.adminDecisionNote}
                  </div>
                )}
              </div>
            )}

            {record.kind === 'tender' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Contractor &amp; Rep</span>
                    <strong className="text-ink inline-flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-forest shrink-0" />
                      <span>{record.data.companyName}</span>
                    </strong>
                    <span className="block text-[11px] text-mu">{record.data.contactPerson}</span>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">NCC Grade &amp; ZRA TPIN</span>
                    <strong className="font-mono text-ink block">{record.data.nccGrade}</strong>
                    <span className="font-mono text-[11px] text-mu">TPIN: {record.data.tpin}</span>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Quoted Bid &amp; Duration</span>
                    <strong className="font-mono text-forest tabular-nums block">
                      {zmw(record.data.bidAmount)}
                    </strong>
                    <span className="text-[11px] text-mu">{record.data.durationWeeks} weeks</span>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Settlement Account</span>
                    <strong className="text-ink">
                      {record.data.bankOrMobile} · <span className="font-mono">{record.data.accountNumber}</span>
                    </strong>
                  </div>
                  <div className="bg-white border border-bo rounded-xl p-2.5">
                    <span className="text-[10px] text-mu uppercase block">Contact Details</span>
                    <strong className="font-mono text-ink">
                      {record.data.phone} · {record.data.email}
                    </strong>
                  </div>
                </div>
                {tenderCompliance && (
                  <div className="bg-white border border-bo rounded-xl p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-mu uppercase">
                        5 ZPPA Statutory Compliances &amp; Local Preference Score
                      </span>
                      <span className="font-mono text-[11px] font-bold text-forest">
                        Composite: {tenderCompliance.compositeScore}/100 ({tenderCompliance.docsVerifiedCount}/5 Docs
                        {tenderCompliance.isLocalPreferenceEligible ? ' + 15 Local Pref' : ''})
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5 text-[11px]">
                      {tenderCompliance.checklist.map((c) => (
                        <div
                          key={c.id}
                          className={`p-2 rounded-lg border ${
                            c.verified
                              ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                              : 'bg-amber-50/60 border-amber-200 text-amber-900'
                          }`}
                        >
                          <div className="font-semibold truncate">{c.label}</div>
                          <div className="font-mono text-[10px] text-mu truncate">{c.detail}</div>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-700">{tenderCompliance.recommendationNote}</p>
                  </div>
                )}

                <div className="bg-white border border-bo rounded-xl p-3 space-y-1">
                  <span className="text-[10px] font-bold text-mu uppercase block">
                    Technical Proposal &amp; Methodology
                  </span>
                  <p className="text-xs text-ink leading-relaxed whitespace-pre-wrap">
                    {record.data.proposalSummary}
                    {record.data.methodologyNote ? `\n\nMethodology: ${record.data.methodologyNote}` : ''}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Prior Departmental Reviews & Stage History */}
          {(priorReviews.length > 0 || stageHistory.length > 0) && (
            <section className="border border-bo rounded-2xl p-4 space-y-2.5 bg-white">
              <h4 className="font-serif font-bold text-xs text-ink uppercase tracking-wider flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-forest" />
                <span>Prior Departmental Audit &amp; Review Trail</span>
              </h4>
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {priorReviews.map((rev, idx) => (
                  <div
                    key={`${rev.stage}-${idx}`}
                    className="bg-emerald-50/50 border border-emerald-200/80 rounded-xl p-2.5 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-emerald-950">
                        {rev.department} — {rev.stage}
                      </strong>
                      <span className="font-mono text-[10px] text-emerald-800">
                        {rev.meetingOrRefNo} · {rev.reviewedAt}
                      </span>
                    </div>
                    <p className="text-slate-700">{rev.remarks}</p>
                    <div className="text-[10px] text-mu">
                      Signed by: <strong className="text-ink">{rev.reviewedBy}</strong> ·{' '}
                      {rev.checksCompleted.length} checks verified · {rev.outcome}
                    </div>
                  </div>
                ))}
                {stageHistory.map((h, idx) => (
                  <div
                    key={`${h.stage}-${idx}`}
                    className="bg-slate-50 border border-bo/80 rounded-xl px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <strong className="text-ink">{h.stage}</strong>
                      {h.note && <span className="text-mu"> — {h.note}</span>}
                    </div>
                    <span className="font-mono text-[10px] text-mu">
                      {h.actor} · {h.updatedAt}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Terminal Active or Rejected/Deferred State (Always offers a Proceeding Action — never Cancel-only) */}
          {route.isRejected ? (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-serif font-bold text-sm text-amber-950">
                    File Currently Deferred / Rejected ({route.stage})
                  </h4>
                  <p className="text-amber-900 leading-relaxed">
                    This submission is currently marked as deferred/rejected. You can re-open it for fresh departmental screening or jump back to its active department queue.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-bo bg-white text-xs font-semibold text-ink cursor-pointer"
                >
                  Close
                </button>
                {onReopenRecord && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      try {
                        await onReopenRecord();
                        onClose();
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-forest hover:bg-leaf text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Re-Open to Department Review</span>
                  </button>
                )}
              </div>
            </div>
          ) : !spec.nextStage ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-serif font-bold text-sm text-emerald-950">
                    All Sequential Stages Completed — {route.stage}
                  </h4>
                  <p className="text-emerald-900 leading-relaxed">
                    This dossier has cleared every departmental and treasury verification stage and is live in <strong>{route.currentTab.label}</strong>.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-bo bg-white text-xs font-semibold text-ink cursor-pointer"
                >
                  Close
                </button>
                {onNavigateAdminTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateAdminTab(route.currentTab.tabId);
                    }}
                    className="px-4 py-2 rounded-xl bg-forest hover:bg-leaf text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Open {route.currentTab.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ) : procurementAlreadyVerified && onOpenTreasuryReleaseDesk ? (
            <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <Landmark className="w-5 h-5 text-indigo-700 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <h4 className="font-serif font-bold text-sm text-indigo-950">
                    Procurement Verified — Complete Treasury 3-Gate Voucher &amp; Cashbook Entry
                  </h4>
                  <p className="text-indigo-900 leading-relaxed">
                    Procurement ratification for this file is already recorded. Fund release cannot be bypassed from a review modal — open the linked Payment Voucher in{' '}
                    <strong>CDF Cashbook &amp; Vouchers</strong> to clear Gate 1 (Pre-Audit), Gate 2 (Internal Audit &amp; Ceiling), and Gate 3 (Bank/EFT Ref, Cashbook Folio &amp; Dual Sign-Off).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-bo bg-white text-xs font-semibold text-ink cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenTreasuryReleaseDesk();
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Landmark className="w-3.5 h-3.5" />
                  <span>Open Treasury 3-Gate Voucher Desk →</span>
                </button>
              </div>
            </div>
          ) : (
            /* Mandatory Sequential Departmental Sign-Off Form */
            <form
              onSubmit={handleApproveSubmit}
              className="border border-emerald-200 bg-emerald-50/30 rounded-2xl p-4 space-y-4"
              data-testid="departmental-review-form"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/80 pb-2.5">
                <h4 className="font-serif font-bold text-sm text-emerald-950 flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4 text-forest" />
                  <span>Mandatory Departmental Verification &amp; Sign-Off</span>
                </h4>
                <span className="text-[11px] font-semibold text-forest">
                  {route.fundReleaseInfo.cdfAccountType}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-mu mb-1">
                    Reviewing Departmental Officer *
                  </label>
                  <input
                    type="text"
                    required
                    value={reviewedBy}
                    onChange={(e) => setReviewedBy(e.target.value)}
                    placeholder="Officer Full Name"
                    className="w-full px-3 py-2 rounded-xl border border-bo bg-white text-xs focus:outline-none focus:border-forest"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-mu mb-1">
                    {spec.refLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={meetingOrRefNo}
                    onChange={(e) => {
                      setMeetingOrRefNo(e.target.value);
                      setErrorList([]);
                    }}
                    placeholder={spec.refPlaceholder}
                    className="w-full px-3 py-2 rounded-xl border border-bo bg-white font-mono text-xs focus:outline-none focus:border-forest"
                  />
                </div>
              </div>

              {/* Required Checkboxes */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-ink block">
                  Required Verification Checklist ({checksCompleted.length}/{spec.requiredChecks.length} verified):
                </span>
                <div className="space-y-2 bg-white border border-bo rounded-xl p-3">
                  {spec.requiredChecks.map((chk) => {
                    const checked = checksCompleted.includes(chk.id);
                    return (
                      <label
                        key={chk.id}
                        className="flex items-start gap-2.5 text-xs text-ink cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCheck(chk.id)}
                          className="mt-0.5 w-4 h-4 accent-forest rounded cursor-pointer"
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
                    Detailed Departmental Findings &amp; Audit Remarks *
                  </label>
                  <span
                    className={`text-[10px] font-mono ${
                      remarks.trim().length >= spec.minRemarksLength
                        ? 'text-emerald-700 font-semibold'
                        : 'text-mu'
                    }`}
                  >
                    {remarks.trim().length}/{spec.minRemarksLength} min chars
                  </span>
                </div>
                <textarea
                  rows={3}
                  required
                  value={remarks}
                  onChange={(e) => {
                    setRemarks(e.target.value);
                    setErrorList([]);
                  }}
                  placeholder="Document field inspection findings, BOQ/fee verification, quorum approval, or conditions before forwarding..."
                  className="w-full px-3 py-2 rounded-xl border border-bo bg-white text-xs focus:outline-none focus:border-forest"
                />
              </div>

              {!approveValidation.valid && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-900">
                  <strong>To enable approval:</strong> {approveValidation.errors.join(' · ')}
                </div>
              )}

              {errorList.length > 0 && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800 space-y-1"
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Complete mandatory departmental verification:</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {errorList.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-200/80">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDeferSubmit}
                  className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Defer / Reject File</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-xl border border-bo bg-white hover:bg-slate-50 text-xs font-semibold text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  {spec.nextStage && (
                    <button
                      type="submit"
                      disabled={submitting || !approveValidation.valid}
                      data-testid="confirm-department-advance-btn"
                      className="px-4 py-2 rounded-xl bg-forest hover:bg-leaf disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {submitting
                          ? 'Recording Review...'
                          : spec.requiresTreasuryGateBeforeRelease && onProcurementHandoffToTreasury
                            ? 'Verify Procurement & Open Treasury 3-Gate Desk'
                            : `Verify & Advance → ${spec.nextStage}`}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
              {spec.requiresTreasuryGateBeforeRelease && (
                <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-2 text-[11px] text-indigo-950 flex items-start gap-2">
                  <Landmark className="w-3.5 h-3.5 text-indigo-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Protected Treasury Gate:</strong> Verifying this procurement dossier records your sign-off and opens the <strong>CDF Cashbook &amp; Vouchers 3-Gate Release</strong> workflow (Pre-Audit → Internal Audit &amp; Ceiling → Cashbook Debit Folio &amp; Dual Sign-Off) before funds can be released.
                  </span>
                </div>
              )}
              {spec.nextDepartmentLabel && (
                <p className="text-[11px] text-mu flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-forest shrink-0" />
                  <span>
                    Upon verification, admins of <strong>{spec.nextDepartmentLabel}</strong> will be automatically notified to review the next sequential stage.
                  </span>
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
