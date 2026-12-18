import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Landmark,
  Lock,
  Mail,
  Pencil,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import {
  FundUtilizationItem,
  LoanPaymentChannel,
  LoanRepaymentInstallment,
  SupportFundTrackerRecord,
} from '../types';
import {
  computeSupportTrackerMetrics,
  ComputedSupportTrackerMetrics,
  filterSupportTrackerRows,
  maskNrcPublic,
  summarizeSupportTrackers,
} from '../lib/icdfmisTrackingEngine';
import { exportIcdfmisCsv } from '../lib/icdfmisEngine';
import { PipelineStageStepper } from './PipelineStageStepper';
import { resolveApplicationStage, resolveRequestStage } from '../lib/systematicPipeline';
import { getStageRouteDescriptor } from '../lib/stageWorkflowRouting';
import { QrTrackingModalTrigger } from './QrTrackingModalTrigger';
import { getRecordTrackingCode } from '../lib/statusTracker';
import { SmartDocumentScanner, SmartScanResult } from './SmartDocumentScanner';

interface SupportFundTrackerPanelProps {
  mode: 'public' | 'admin';
  constScope?: string | null;
  records: SupportFundTrackerRecord[];
  focusedTrackerId?: string | null;
  currentUserName?: string;
  zmw: (n: number) => string;
  onSaveTracker?: (record: SupportFundTrackerRecord) => Promise<void>;
  onRecordLoanRepayment?: (
    tracker: SupportFundTrackerRecord,
    installment: LoanRepaymentInstallment
  ) => Promise<void>;
  onOpenReviewModal?: (tracker: SupportFundTrackerRecord) => void;
  onViewInProjects?: () => void;
  onViewInConstituency?: (constituency: string) => void;
  onNavigateToApply?: () => void;
  onOpenLiveDashboard?: (codeOrId: string) => void;
}

const UTILIZATION_CATEGORIES: FundUtilizationItem['category'][] = [
  'Equipment & Tools',
  'Stock & Inventory',
  'Farm Inputs',
  'Tuition & Boarding',
  'Civil Materials & Labour',
  'Operating Expense',
];

const PAYMENT_CHANNELS: LoanPaymentChannel[] = [
  'MTN MoMo',
  'Airtel Money',
  'Zamtel Kwacha',
  'Council Bank Deposit',
  'LA Cashbook Receipt',
];

function triggerCsv(filename: string, csvText: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SupportFundTrackerPanel: React.FC<SupportFundTrackerPanelProps> = ({
  mode,
  constScope,
  records,
  focusedTrackerId,
  currentUserName = 'LA Finance Officer',
  zmw,
  onSaveTracker,
  onRecordLoanRepayment,
  onOpenReviewModal,
  onViewInProjects,
  onViewInConstituency,
  onNavigateToApply,
  onOpenLiveDashboard,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [stateFilter, setStateFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [nrcFilter, setNrcFilter] = useState('');
  const [emailFilter, setEmailFilter] = useState('');
  const [phoneFilter, setPhoneFilter] = useState('');
  const [unlockedNrc, setUnlockedNrc] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(focusedTrackerId || records[0]?.id || null);

  // Admin: Edit applicant tracking info
  const [editingProfile, setEditingProfile] = useState(false);
  const [editApplicantName, setEditApplicantName] = useState('');
  const [editNrc, setEditNrc] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editBusinessOrSchool, setEditBusinessOrSchool] = useState('');
  const [editExtraDetail, setEditExtraDetail] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Admin: Disbursement update form
  const [editDisbursed, setEditDisbursed] = useState('');
  const [editDisbursementDate, setEditDisbursementDate] = useState('');
  const [editTermMonths, setEditTermMonths] = useState('24');
  const [editGraceMonths, setEditGraceMonths] = useState('3');
  const [editRepayStartDate, setEditRepayStartDate] = useState('');
  const [savingDisbursement, setSavingDisbursement] = useState(false);

  // Admin: Log fund utilization form
  const [utilDate, setUtilDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [utilCategory, setUtilCategory] = useState<FundUtilizationItem['category']>('Equipment & Tools');
  const [utilDescription, setUtilDescription] = useState('');
  const [utilSupplier, setUtilSupplier] = useState('');
  const [utilReceipt, setUtilReceipt] = useState('');
  const [utilAmount, setUtilAmount] = useState('');
  const [utilVerified, setUtilVerified] = useState(true);
  const [savingUtil, setSavingUtil] = useState(false);

  // Admin: Record loan repayment (bringing funds back)
  const [repDate, setRepDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [repAmount, setRepAmount] = useState('');
  const [repChannel, setRepChannel] = useState<LoanPaymentChannel>('MTN MoMo');
  const [repReceiptNo, setRepReceiptNo] = useState('');
  const [repNotes, setRepNotes] = useState('');
  const [savingRep, setSavingRep] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const computedRows = useMemo<ComputedSupportTrackerMetrics[]>(
    () => records.map((r) => computeSupportTrackerMetrics(r)),
    [records]
  );

  const overviewKpis = useMemo(
    () => summarizeSupportTrackers(computedRows),
    [computedRows]
  );

  const filteredRows = useMemo(() => {
    return filterSupportTrackerRows(computedRows, {
      categoryFilter,
      stateFilter,
      query: searchQuery,
      nrcQuery: nrcFilter,
      emailQuery: emailFilter,
      phoneQuery: phoneFilter,
    });
  }, [computedRows, categoryFilter, stateFilter, searchQuery, nrcFilter, emailFilter, phoneFilter]);

  useEffect(() => {
    if (!focusedTrackerId) return;
    const match = computedRows.find(
      (r) => r.tracker.id === focusedTrackerId || r.tracker.sourceId === focusedTrackerId
    );
    if (match) {
      setSelectedId(match.tracker.id);
      setCategoryFilter('ALL');
      setStateFilter('ALL');
      setSearchQuery('');
      setNrcFilter('');
      setEmailFilter('');
      setPhoneFilter('');
    }
  }, [focusedTrackerId, computedRows]);

  const selectedRow = useMemo(() => {
    return (
      filteredRows.find((r) => r.tracker.id === selectedId) ||
      filteredRows[0] ||
      null
    );
  }, [filteredRows, selectedId]);

  useEffect(() => {
    if (!selectedRow) return;
    const t = selectedRow.tracker;
    setEditDisbursed(String(t.disbursedAmount || 0));
    setEditDisbursementDate(t.disbursementDate || new Date().toISOString().split('T')[0]);
    setEditTermMonths(String(t.repaymentTermMonths || 24));
    setEditGraceMonths(String(t.gracePeriodMonths ?? 3));
    setEditRepayStartDate(t.repaymentStartDate || '');
    setEditApplicantName(t.beneficiaryName || '');
    setEditNrc(t.nrc || '');
    setEditPhone(t.phone || '');
    setEditEmail(t.email || '');
    setEditBusinessOrSchool(t.businessName || t.institution || t.farmingType || t.projectSector || '');
    setEditExtraDetail(t.loanCollateral || t.guardianName || t.levelOfStudy || t.farmSize || t.beneficiaries || '');
    setEditNotes(t.notes || '');
    setEditingProfile(false);
    setActionFeedback(null);
  }, [selectedRow?.tracker.id]);

  const canSeeFullNrc = (row: SupportFundTrackerRecord) => {
    if (mode === 'admin') return true;
    const cleanUnlocked = unlockedNrc.trim().toLowerCase();
    if (!cleanUnlocked) return false;
    return (
      (row.nrc || '').trim().toLowerCase() === cleanUnlocked ||
      (row.email || '').trim().toLowerCase() === cleanUnlocked ||
      (row.phone || '').trim().toLowerCase() === cleanUnlocked ||
      row.sourceId.trim().toLowerCase() === cleanUnlocked
    );
  };

  const handleSaveApplicantProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow || !onSaveTracker) return;
    setSavingProfile(true);
    setActionFeedback(null);
    try {
      const t = selectedRow.tracker;
      const updated: SupportFundTrackerRecord = {
        ...t,
        beneficiaryName: editApplicantName.trim() || t.beneficiaryName,
        nrc: editNrc.trim(),
        phone: editPhone.trim(),
        email: editEmail.trim(),
        notes: editNotes.trim(),
        ...(t.category === 'Grant' || t.category === 'Empowerment Loan'
          ? {
              businessName: editBusinessOrSchool.trim() || t.businessName,
              loanCollateral: editExtraDetail.trim() || t.loanCollateral,
            }
          : t.category === 'Bursary'
            ? {
                institution: editBusinessOrSchool.trim() || t.institution,
                guardianName: editExtraDetail.trim() || t.guardianName,
              }
            : t.category === 'Agricultural Support'
              ? {
                  farmingType: editBusinessOrSchool.trim() || t.farmingType,
                  farmSize: editExtraDetail.trim() || t.farmSize,
                }
              : {
                  projectSector: editBusinessOrSchool.trim() || t.projectSector,
                  beneficiaries: editExtraDetail.trim() || t.beneficiaries,
                }),
        updatedAt: new Date().toISOString().split('T')[0],
      };
      await onSaveTracker(updated);
      setEditingProfile(false);
      setActionFeedback('Updated applicant NRC, phone, email & tracking profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveDisbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow || !onSaveTracker) return;
    setSavingDisbursement(true);
    setActionFeedback(null);
    try {
      const updated: SupportFundTrackerRecord = {
        ...selectedRow.tracker,
        disbursedAmount: Math.max(0, Number(editDisbursed) || 0),
        disbursementDate: editDisbursementDate || selectedRow.tracker.disbursementDate,
        repaymentTermMonths: Math.max(0, Number(editTermMonths) || 0),
        gracePeriodMonths: Math.max(0, Number(editGraceMonths) || 0),
        repaymentStartDate: editRepayStartDate || selectedRow.tracker.repaymentStartDate,
        updatedAt: new Date().toISOString().split('T')[0],
      };
      await onSaveTracker(updated);
      setActionFeedback('Saved disbursement ceiling & repayment terms.');
    } finally {
      setSavingDisbursement(false);
    }
  };

  const handleAddUtilization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow || !onSaveTracker) return;
    const amt = Number(utilAmount);
    if (!utilDescription.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setSavingUtil(true);
    setActionFeedback(null);
    try {
      const item: FundUtilizationItem = {
        id: `UTL-${Date.now().toString(36).toUpperCase()}`,
        date: utilDate || new Date().toISOString().split('T')[0],
        category: utilCategory,
        description: utilDescription.trim(),
        supplierName: utilSupplier.trim() || 'Local Verified Supplier',
        receiptNo: utilReceipt.trim() || `RCT-${Date.now().toString().slice(-4)}`,
        amount: amt,
        verified: utilVerified,
      };
      const updated: SupportFundTrackerRecord = {
        ...selectedRow.tracker,
        utilizationItems: [...(selectedRow.tracker.utilizationItems || []), item],
        updatedAt: new Date().toISOString().split('T')[0],
      };
      await onSaveTracker(updated);
      setUtilDescription('');
      setUtilSupplier('');
      setUtilReceipt('');
      setUtilAmount('');
      setActionFeedback('Logged fund utilization item to ledger.');
    } finally {
      setSavingUtil(false);
    }
  };

  const handleDeleteUtilization = async (itemId: string) => {
    if (!selectedRow || !onSaveTracker) return;
    const updated: SupportFundTrackerRecord = {
      ...selectedRow.tracker,
      utilizationItems: (selectedRow.tracker.utilizationItems || []).filter((u) => u.id !== itemId),
      updatedAt: new Date().toISOString().split('T')[0],
    };
    await onSaveTracker(updated);
  };

  const handleAddRepayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow) return;
    const amt = Number(repAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setSavingRep(true);
    setActionFeedback(null);
    try {
      const installment: LoanRepaymentInstallment = {
        id: `REP-${Date.now().toString(36).toUpperCase()}`,
        date: repDate || new Date().toISOString().split('T')[0],
        amount: amt,
        channel: repChannel,
        receiptNo: repReceiptNo.trim() || `RV-2026-${String((selectedRow.tracker.loanRepayments?.length || 0) + 1).padStart(3, '0')}`,
        notes: repNotes.trim() || 'Revolving fund loan repayment installment',
        recordedBy: currentUserName,
      };
      if (onRecordLoanRepayment) {
        await onRecordLoanRepayment(selectedRow.tracker, installment);
      } else if (onSaveTracker) {
        const updated: SupportFundTrackerRecord = {
          ...selectedRow.tracker,
          repaymentStartDate: selectedRow.tracker.repaymentStartDate || installment.date,
          loanRepayments: [...(selectedRow.tracker.loanRepayments || []), installment],
          updatedAt: installment.date,
        };
        await onSaveTracker(updated);
      }
      setRepAmount('');
      setRepReceiptNo('');
      setRepNotes('');
      setActionFeedback('Recorded loan repayment installment and synced to CDF Revolving Fund.');
    } finally {
      setSavingRep(false);
    }
  };

  const handleApplyTrackerScan = (scan: SmartScanResult) => {
    setCategoryFilter('ALL');
    setStateFilter('ALL');
    const primaryCode = scan.trackingCodes[0] || scan.referenceIds[0] || '';
    if (primaryCode) {
      setSearchQuery(primaryCode);
      setNrcFilter('');
      setEmailFilter('');
      setPhoneFilter('');
    } else if (scan.nrc) {
      setSearchQuery('');
      setNrcFilter(scan.nrc);
      setEmailFilter('');
      setPhoneFilter('');
    } else if (scan.email) {
      setSearchQuery('');
      setNrcFilter('');
      setEmailFilter(scan.email);
      setPhoneFilter('');
    } else if (scan.phone) {
      setSearchQuery('');
      setNrcFilter('');
      setEmailFilter('');
      setPhoneFilter(scan.phone);
    } else if (scan.suggestedQuery || scan.fullName) {
      setSearchQuery(scan.suggestedQuery || scan.fullName);
    }

    if (mode === 'public' && (scan.nrc || scan.email || scan.phone || scan.referenceIds[0])) {
      setUnlockedNrc(scan.nrc || scan.email || scan.phone || scan.referenceIds[0]);
    }
  };

  const handleApplyReceiptScan = (scan: SmartScanResult) => {
    if (scan.institutionOrBusiness) setUtilSupplier(scan.institutionOrBusiness);
    if (scan.receiptOrVoucherNo) setUtilReceipt(scan.receiptOrVoucherNo);
    if (scan.amountZmw > 0) setUtilAmount(String(scan.amountZmw));
    if (scan.date && /^\d{4}-\d{2}-\d{2}$/.test(scan.date)) setUtilDate(scan.date);
    if (scan.summary) setUtilDescription(scan.summary.slice(0, 120));
    setActionFeedback('Populated receipt fields from scanned invoice. Verify amounts and click Add Fund Use.');
  };

  const handleDeleteRepayment = async (repId: string) => {
    if (!selectedRow || !onSaveTracker) return;
    const updated: SupportFundTrackerRecord = {
      ...selectedRow.tracker,
      loanRepayments: (selectedRow.tracker.loanRepayments || []).filter((r) => r.id !== repId),
      updatedAt: new Date().toISOString().split('T')[0],
    };
    await onSaveTracker(updated);
  };

  const stateBadgeTextColor = (row: ComputedSupportTrackerMetrics) => {
    if (row.isLoan) {
      if (row.loanRecoveryState === 'Fully Settled') return 'text-emerald-700';
      if (row.loanRecoveryState === 'Repaying On Schedule') return 'text-forest';
      if (row.loanRecoveryState === 'Overdue / Arrears') return 'text-red-700';
      if (row.loanRecoveryState === 'Grace Period') return 'text-amber-700';
    }
    if (row.utilizationState === 'Fully Accounted') return 'text-emerald-700';
    if (row.utilizationState === 'Over-Spent Flag') return 'text-red-700';
    if (row.utilizationState === 'In Progress') return 'text-sky-700';
    return 'text-mu';
  };

  return (
    <div className="space-y-6" data-testid={`support-fund-tracker-${mode}`}>
      {/* Header Banner */}
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-serif font-extrabold text-xl text-ink flex items-center gap-2">
            <RefreshCw className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>
              {mode === 'admin'
                ? 'Admin Fund Utilization & Revolving Loan Recovery Tracker'
                : 'CDF Support, Request & Revolving Loan Tracker'}
            </span>
          </h2>
          <p className="text-xs text-mu max-w-3xl">
            Track every grant, bursary, agricultural package, community project request, and Empowerment Loan by NRC, email, phone number, business or institution, itemized fund usage receipts, and when loan recipients start bringing funds back.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {mode === 'public' && onNavigateToApply && (
            <button
              type="button"
              onClick={onNavigateToApply}
              className="bg-forest hover:bg-leaf text-white text-xs font-semibold px-4 py-2 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              + Apply for Support
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const csv = exportIcdfmisCsv(
                [
                  'Ref ID',
                  'Category',
                  'Title / Business / Project',
                  'Applicant Name',
                  'NRC',
                  'Phone',
                  'Email',
                  'Constituency',
                  'Business / School / Farm / Sector',
                  'Collateral / Level / Beneficiaries',
                  'Approved ZMW',
                  'Disbursed ZMW',
                  'Utilized ZMW',
                  'Utilization %',
                  'Loan Repaid ZMW',
                  'Outstanding Loan ZMW',
                  'Recovery State',
                  'First Repayment Date',
                ],
                filteredRows.map((r) => [
                  r.tracker.sourceId,
                  r.tracker.category,
                  r.tracker.title,
                  r.tracker.beneficiaryName,
                  mode === 'admin' ? r.tracker.nrc || '' : maskNrcPublic(r.tracker.nrc),
                  mode === 'admin' ? r.tracker.phone || '' : '',
                  mode === 'admin' ? r.tracker.email || '' : '',
                  r.tracker.constituency,
                  r.tracker.businessName || r.tracker.institution || r.tracker.farmingType || r.tracker.projectSector || '',
                  r.tracker.loanCollateral || r.tracker.levelOfStudy || r.tracker.farmSize || r.tracker.beneficiaries || '',
                  r.tracker.approvedAmount,
                  r.tracker.disbursedAmount,
                  r.totalUtilized,
                  r.utilizationPct,
                  r.totalRepaid,
                  r.outstandingLoanBalance,
                  r.loanRecoveryState,
                  r.firstRepaymentDate || 'Not started',
                ])
              );
              triggerCsv(`cdf-support-loan-tracker-${constScope || 'national'}.csv`, csv);
            }}
            className="bg-white hover:bg-slate-50 border border-bo text-ink text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Tracker CSV</span>
          </button>
        </div>
      </div>

      {/* 5-Column Financial & Recovery KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-bo rounded-xl p-4">
          <span className="text-[11px] font-medium text-mu block">Tracked Support &amp; Requests</span>
          <strong className="text-lg font-mono tabular-nums font-bold text-ink">{overviewKpis.totalTrackedItems}</strong>
          <span className="text-[11px] text-mu block">{zmw(overviewKpis.totalApprovedFunds)} approved value</span>
        </div>
        <div className="bg-white border border-bo rounded-xl p-4">
          <span className="text-[11px] font-medium text-mu block">Total Funds Disbursed</span>
          <strong className="text-lg font-mono tabular-nums font-bold text-ink">{zmw(overviewKpis.totalDisbursedFunds)}</strong>
          <span className="text-[11px] text-mu block">Released to beneficiaries</span>
        </div>
        <div className="bg-white border border-bo rounded-xl p-4">
          <span className="text-[11px] font-medium text-mu block">Verified Fund Usage</span>
          <strong className="text-lg font-mono tabular-nums font-bold text-forest">
            {zmw(overviewKpis.totalFundsUtilized)}
          </strong>
          <span className="text-[11px] text-mu block">{overviewKpis.overallUtilizationPct}% accounted by receipts</span>
        </div>
        <div className="bg-white border border-bo rounded-xl p-4">
          <span className="text-[11px] font-medium text-mu block">Revolving Loan Principal</span>
          <strong className="text-lg font-mono tabular-nums font-bold text-indigo-800">
            {zmw(overviewKpis.loanPrincipalDisbursed)}
          </strong>
          <span className="text-[11px] text-mu block">{overviewKpis.loanCount} loan facility record(s)</span>
        </div>
        <div className="bg-white border border-bo rounded-xl p-4">
          <span className="text-[11px] font-medium text-mu block">Loan Funds Brought Back</span>
          <strong className="text-lg font-mono tabular-nums font-bold text-emerald-700">
            {zmw(overviewKpis.loanFundsReturned)}
          </strong>
          <span className="text-[11px] text-mu block">
            {overviewKpis.loanRecoveryPct}% recovered · {overviewKpis.activeRepayingLoansCount} actively repaying
          </span>
        </div>
      </div>

      {/* Filter Toolbar: Category, Multi-Field NRC / Email / Phone & General Applicant Lookup */}
      <div className="bg-white border border-bo rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Segmented Category Buttons */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { key: 'ALL', label: 'All Tracked' },
                { key: 'Empowerment Loan', label: 'Empowerment Loans' },
                { key: 'Grant', label: 'Grants' },
                { key: 'Bursary', label: 'Bursaries' },
                { key: 'Agricultural Support', label: 'Farm Inputs' },
                { key: 'Community Request', label: 'Project Requests' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategoryFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  categoryFilter === tab.key ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              aria-label="Filter by utilization or repayment state"
              className="text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-forest"
            >
              <option value="ALL">All Usage &amp; Recovery States</option>
              <option value="REPAYING">Loans: Repayment Started</option>
              <option value="GRACE">Loans: In Grace Period</option>
              <option value="OVERDUE">Loans: Overdue / Arrears</option>
              <option value="SETTLED">Loans: Fully Repaid</option>
              <option value="ACCOUNTED">Funds: Fully Accounted</option>
              <option value="AWAITING">Funds: Awaiting Disbursement</option>
            </select>

            <SmartDocumentScanner
              scanContext="tracking"
              buttonLabel="Smart Scan NRC / QR"
              compact
              onApplyScan={handleApplyTrackerScan}
            />

            {(categoryFilter !== 'ALL' || stateFilter !== 'ALL' || searchQuery || nrcFilter || emailFilter || phoneFilter) && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('ALL');
                  setStateFilter('ALL');
                  setSearchQuery('');
                  setNrcFilter('');
                  setEmailFilter('');
                  setPhoneFilter('');
                }}
                className="text-xs font-semibold text-red-700 hover:bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Multi-Attribute Applicant & Fund Tracking Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-bo/60">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Track TRK-..., Name, ID, School..."
              aria-label="Track by applicant name, Tracking Code, ID, business, school, collateral, farm, or receipt"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-bo rounded-xl focus:bg-white focus:outline-none focus:border-forest"
            />
          </div>
          <div className="relative">
            <UserCheck className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={nrcFilter}
              onChange={(e) => setNrcFilter(e.target.value)}
              placeholder="Track by NRC (e.g. 234561/10/1)"
              aria-label="Track by applicant NRC number"
              className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-slate-50 border border-bo rounded-xl focus:bg-white focus:outline-none focus:border-forest"
            />
          </div>
          <div className="relative">
            <Mail className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={emailFilter}
              onChange={(e) => setEmailFilter(e.target.value)}
              placeholder="Track by Email Address"
              aria-label="Track by applicant email address"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-bo rounded-xl focus:bg-white focus:outline-none focus:border-forest"
            />
          </div>
          <div className="relative">
            <Phone className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={phoneFilter}
              onChange={(e) => setPhoneFilter(e.target.value)}
              placeholder="Track by Phone (0977 / +260)"
              aria-label="Track by applicant phone number"
              className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-slate-50 border border-bo rounded-xl focus:bg-white focus:outline-none focus:border-forest"
            />
          </div>
        </div>

        {mode === 'public' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-bo/60 text-xs">
            <span className="text-mu flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-mu" />
              <span>Borrower NRCs are masked publicly. Enter your exact NRC, Email, Phone, or Case ID to verify your full ledger:</span>
            </span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={unlockedNrc}
                onChange={(e) => setUnlockedNrc(e.target.value)}
                placeholder="Enter NRC (e.g. 234561/10/1)"
                aria-label="Unlock borrower NRC or Case ID"
                className="text-xs bg-slate-50 border border-bo rounded-xl px-3 py-1.5 font-mono w-56 max-w-full focus:bg-white focus:outline-none focus:border-forest"
              />
              {unlockedNrc && (
                <button
                  type="button"
                  onClick={() => setUnlockedNrc('')}
                  className="text-xs text-mu hover:text-ink px-2 py-1 cursor-pointer"
                >
                  Lock
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Split Workspace: Ledger List + Deep Fund Usage & Loan Return Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: High-Density Scannable Support & Loan Table */}
        <div className="lg:col-span-7 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-bo pb-3">
            <h3 className="font-serif font-bold text-base text-ink">
              Tracked Supports, Loans &amp; Requests ({filteredRows.length})
            </h3>
            <span className="text-xs text-mu">Click any row to inspect profile, receipts &amp; repayments</span>
          </div>

          {filteredRows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                    <th className="p-2.5">Applicant / Support / Contact</th>
                    <th className="p-2.5 text-right">Disbursed</th>
                    <th className="p-2.5 text-right">Fund Used</th>
                    <th className="p-2.5 text-right">Brought Back</th>
                    <th className="p-2.5">Tracking Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bo/60">
                  {filteredRows.map((row) => {
                    const isSelected = selectedRow?.tracker.id === row.tracker.id;
                    return (
                      <tr
                        key={row.tracker.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="p-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedId(row.tracker.id)}
                            className="text-left w-full cursor-pointer group space-y-0.5"
                          >
                            <div className="font-bold text-ink group-hover:text-forest transition-colors">
                              {row.tracker.title}
                            </div>
                            <div className="text-[11px] text-ink/80 font-medium flex flex-wrap items-center gap-1">
                              <span>{row.tracker.beneficiaryName}</span>
                              {row.tracker.nrc && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono">
                                    {canSeeFullNrc(row.tracker) ? row.tracker.nrc : maskNrcPublic(row.tracker.nrc)}
                                  </span>
                                </>
                              )}
                              {mode === 'admin' && row.tracker.phone && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono">{row.tracker.phone}</span>
                                </>
                              )}
                            </div>
                            <div className="text-[11px] text-mu flex flex-wrap items-center gap-1">
                              <span>{row.tracker.category}</span>
                              <span>·</span>
                              <span>{row.tracker.constituency}</span>
                              <span>·</span>
                              <span className="font-mono">{row.tracker.sourceId}</span>
                              {row.tracker.pipelineStage && (
                                <>
                                  <span>·</span>
                                  <span className="font-semibold text-forest">{row.tracker.pipelineStage}</span>
                                </>
                              )}
                              {mode === 'admin' && row.tracker.email && (
                                <>
                                  <span>·</span>
                                  <span className="truncate max-w-[180px]">{row.tracker.email}</span>
                                </>
                              )}
                            </div>
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <QrTrackingModalTrigger
                              refId={row.tracker.sourceId}
                              trackingCode={getRecordTrackingCode(row.tracker.sourceId)}
                              kindLabel={row.tracker.category}
                              title={row.tracker.title}
                              constituency={row.tracker.constituency}
                              status={row.tracker.sourceStatus || (row.isLoan ? row.loanRecoveryState : row.utilizationState)}
                              stageLabel={row.tracker.pipelineStage}
                              maskedIdentity={canSeeFullNrc(row.tracker) ? row.tracker.nrc : maskNrcPublic(row.tracker.nrc)}
                              onOpenLiveDashboard={onOpenLiveDashboard}
                            />
                          </div>
                        </td>
                        <td className="p-2.5 text-right font-mono tabular-nums font-semibold text-ink">
                          {zmw(row.tracker.disbursedAmount)}
                        </td>
                        <td className="p-2.5 text-right font-mono tabular-nums">
                          <div className="font-semibold text-ink">{zmw(row.totalUtilized)}</div>
                          <div className="text-[10px] text-mu">{row.utilizationPct}% used</div>
                        </td>
                        <td className="p-2.5 text-right font-mono tabular-nums">
                          {row.isLoan ? (
                            <>
                              <div className="font-bold text-emerald-700">{zmw(row.totalRepaid)}</div>
                              <div className="text-[10px] text-mu">
                                {row.loanRecoveryPct}% of principal
                              </div>
                            </>
                          ) : (
                            <span className="text-[11px] text-mu">Non-repayable</span>
                          )}
                        </td>
                        <td className="p-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedId(row.tracker.id)}
                            className={`text-left text-[11px] font-semibold cursor-pointer ${stateBadgeTextColor(row)}`}
                          >
                            {row.isLoan ? row.loanRecoveryState : row.utilizationState}
                          </button>
                          {row.isLoan && row.firstRepaymentDate && (
                            <div className="text-[10px] text-mu font-mono">
                              Started {row.firstRepaymentDate}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-10 text-center space-y-2">
              <p className="text-xs text-mu">No support applications, loans, or requests match that NRC, email, phone, or keyword.</p>
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('ALL');
                  setStateFilter('ALL');
                  setSearchQuery('');
                  setNrcFilter('');
                  setEmailFilter('');
                  setPhoneFilter('');
                }}
                className="text-xs font-semibold text-forest hover:underline cursor-pointer"
              >
                Reset all filters
              </button>
            </div>
          )}
        </div>

        {/* Right: Selected Item Detailed Applicant Profile, Fund Usage & Loan Recovery Inspector */}
        <div className="lg:col-span-5 space-y-4">
          {selectedRow ? (
            <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-5" data-testid="tracker-detail-inspector">
              {/* Header */}
              <div className="border-b border-bo pb-3 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-mu flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-ink">{selectedRow.tracker.sourceId}</span>
                      <span>·</span>
                      <span>{selectedRow.tracker.category}</span>
                      <span>·</span>
                      <span>{selectedRow.tracker.constituency}</span>
                    </div>
                    <h4 className="font-serif font-bold text-base text-ink mt-0.5">
                      {selectedRow.tracker.title}
                    </h4>
                    <div className="mt-1.5">
                      <QrTrackingModalTrigger
                        compact={false}
                        refId={selectedRow.tracker.sourceId}
                        trackingCode={getRecordTrackingCode(selectedRow.tracker.sourceId)}
                        kindLabel={selectedRow.tracker.category}
                        title={selectedRow.tracker.title}
                        constituency={selectedRow.tracker.constituency}
                        status={selectedRow.tracker.sourceStatus || (selectedRow.isLoan ? selectedRow.loanRecoveryState : selectedRow.utilizationState)}
                        stageLabel={selectedRow.tracker.pipelineStage}
                        maskedIdentity={canSeeFullNrc(selectedRow.tracker) ? selectedRow.tracker.nrc : maskNrcPublic(selectedRow.tracker.nrc)}
                        onOpenLiveDashboard={onOpenLiveDashboard}
                      />
                    </div>
                  </div>
                  <span className={`text-xs font-bold shrink-0 ${stateBadgeTextColor(selectedRow)}`}>
                    {selectedRow.isLoan ? selectedRow.loanRecoveryState : selectedRow.utilizationState}
                  </span>
                </div>
              </div>

              {/* Systematic Governance & Funding Stage Stepper */}
              <PipelineStageStepper
                kind={selectedRow.tracker.sourceKind === 'Request' ? 'request' : 'application'}
                currentStage={
                  selectedRow.tracker.pipelineStage ||
                  (selectedRow.tracker.sourceKind === 'Request'
                    ? resolveRequestStage({
                        status: (selectedRow.tracker.sourceStatus || 'Pending') as any,
                        linkedProjectId: selectedRow.tracker.linkedProjectId,
                      })
                    : resolveApplicationStage({
                        status: (selectedRow.tracker.sourceStatus || 'Pending') as any,
                      }))
                }
                compact
                linkedProjectId={selectedRow.tracker.linkedProjectId}
                constituency={selectedRow.tracker.constituency}
                onViewInProjects={onViewInProjects}
                onViewInConstituency={onViewInConstituency}
              />

              {mode === 'admin' &&
                onOpenReviewModal &&
                (() => {
                  const st =
                    selectedRow.tracker.pipelineStage ||
                    (selectedRow.tracker.sourceKind === 'Request'
                      ? resolveRequestStage({
                          status: (selectedRow.tracker.sourceStatus || 'Pending') as any,
                          linkedProjectId: selectedRow.tracker.linkedProjectId,
                        })
                      : resolveApplicationStage({
                          status: (selectedRow.tracker.sourceStatus || 'Pending') as any,
                        }));
                  const route = getStageRouteDescriptor(
                    selectedRow.tracker.sourceKind === 'Request' ? 'request' : 'application',
                    st
                  );
                  if (route.isRejected || route.isFinalStage) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => onOpenReviewModal(selectedRow.tracker)}
                      className="w-full py-2.5 px-3.5 rounded-xl bg-forest hover:bg-leaf text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Review Dossier &amp; Verify Utilization Stage →</span>
                    </button>
                  );
                })()}

              {/* Section 0: Full Applicant & Submission Tracking Profile */}
              <div className="bg-slate-50 border border-bo rounded-xl p-3.5 space-y-2.5 text-xs" data-testid="applicant-tracking-profile">
                <div className="flex items-center justify-between gap-2">
                  <h5 className="font-bold text-ink flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-forest" />
                    <span>Applicant &amp; Submission Details</span>
                  </h5>
                  {mode === 'admin' && onSaveTracker && (
                    <button
                      type="button"
                      onClick={() => setEditingProfile((prev) => !prev)}
                      className="text-[11px] font-semibold text-forest hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{editingProfile ? 'Cancel' : 'Edit Contact / Info'}</span>
                    </button>
                  )}
                </div>

                {editingProfile && mode === 'admin' && onSaveTracker ? (
                  <form onSubmit={handleSaveApplicantProfile} className="space-y-2 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-mu mb-0.5">Applicant Name</label>
                        <input
                          type="text"
                          value={editApplicantName}
                          onChange={(e) => setEditApplicantName(e.target.value)}
                          className="w-full text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-mu mb-0.5">NRC Number</label>
                        <input
                          type="text"
                          value={editNrc}
                          onChange={(e) => setEditNrc(e.target.value)}
                          placeholder="e.g. 234561/10/1"
                          className="w-full text-xs font-mono bg-white border border-bo rounded-lg px-2 py-1.5"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-mu mb-0.5">Phone Number</label>
                        <input
                          type="text"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          placeholder="e.g. 0977123456"
                          className="w-full text-xs font-mono bg-white border border-bo rounded-lg px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-mu mb-0.5">Email Address</label>
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          placeholder="applicant@example.zm"
                          className="w-full text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-mu mb-0.5">
                          {selectedRow.tracker.category === 'Bursary'
                            ? 'School / Institution'
                            : selectedRow.tracker.category === 'Agricultural Support'
                              ? 'Farming Type'
                              : selectedRow.tracker.category === 'Community Request'
                                ? 'Project Sector'
                                : 'Business / Coop Name'}
                        </label>
                        <input
                          type="text"
                          value={editBusinessOrSchool}
                          onChange={(e) => setEditBusinessOrSchool(e.target.value)}
                          className="w-full text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-mu mb-0.5">
                          {selectedRow.tracker.category === 'Bursary'
                            ? 'Guardian / Level'
                            : selectedRow.tracker.category === 'Agricultural Support'
                              ? 'Farm Size (Ha)'
                              : selectedRow.tracker.category === 'Community Request'
                                ? 'Target Beneficiaries'
                                : 'Security / Collateral'}
                        </label>
                        <input
                          type="text"
                          value={editExtraDetail}
                          onChange={(e) => setEditExtraDetail(e.target.value)}
                          className="w-full text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-mu mb-0.5">Purpose / Tracking Notes</label>
                      <textarea
                        rows={2}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        className="w-full text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white text-xs font-semibold py-1.5 rounded-lg cursor-pointer"
                    >
                      {savingProfile ? 'Saving Details...' : 'Save Applicant Tracking Info'}
                    </button>
                  </form>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                      <div>
                        <span className="text-[10px] text-mu block">Applicant / Lead</span>
                        <strong className="text-ink">{selectedRow.tracker.beneficiaryName}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-mu block">NRC Number</span>
                        <strong className="font-mono text-ink inline-flex items-center gap-1">
                          {canSeeFullNrc(selectedRow.tracker) ? (
                            <>
                              {mode === 'public' && <Unlock className="w-3 h-3 text-emerald-700" />}
                              <span>{selectedRow.tracker.nrc || 'Not provided'}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3 text-mu" />
                              <span>{maskNrcPublic(selectedRow.tracker.nrc)}</span>
                            </>
                          )}
                        </strong>
                      </div>
                      {mode === 'admin' && (
                        <>
                          <div>
                            <span className="text-[10px] text-mu block">Phone Number</span>
                            {selectedRow.tracker.phone ? (
                              <a
                                href={`tel:${selectedRow.tracker.phone}`}
                                className="font-mono font-semibold text-forest hover:underline"
                              >
                                {selectedRow.tracker.phone}
                              </a>
                            ) : (
                              <span className="text-mu">Not provided</span>
                            )}
                          </div>
                          <div>
                            <span className="text-[10px] text-mu block">Email Address</span>
                            {selectedRow.tracker.email ? (
                              <a
                                href={`mailto:${selectedRow.tracker.email}`}
                                className="font-semibold text-forest hover:underline break-all"
                              >
                                {selectedRow.tracker.email}
                              </a>
                            ) : (
                              <span className="text-mu">Not provided</span>
                            )}
                          </div>
                        </>
                      )}
                      {selectedRow.tracker.applicationDate && (
                        <div>
                          <span className="text-[10px] text-mu block">Submitted Date</span>
                          <span className="font-mono text-ink">{selectedRow.tracker.applicationDate}</span>
                        </div>
                      )}
                      {selectedRow.tracker.lat != null && selectedRow.tracker.lng != null && (
                        <div>
                          <span className="text-[10px] text-mu block">Captured GPS</span>
                          <span className="font-mono text-ink">
                            {selectedRow.tracker.lat.toFixed(4)}, {selectedRow.tracker.lng.toFixed(4)}
                          </span>
                        </div>
                      )}
                      {selectedRow.tracker.businessSector && (
                        <div>
                          <span className="text-[10px] text-mu block">Business Sector</span>
                          <span className="text-ink font-medium">{selectedRow.tracker.businessSector}</span>
                        </div>
                      )}
                      {selectedRow.tracker.loanCollateral && (
                        <div>
                          <span className="text-[10px] text-mu block">Collateral / Security</span>
                          <span className="text-ink font-medium">{selectedRow.tracker.loanCollateral}</span>
                        </div>
                      )}
                      {selectedRow.tracker.institution && (
                        <div>
                          <span className="text-[10px] text-mu block">School / Institute</span>
                          <span className="text-ink font-medium">{selectedRow.tracker.institution}</span>
                        </div>
                      )}
                      {selectedRow.tracker.levelOfStudy && (
                        <div>
                          <span className="text-[10px] text-mu block">Level of Study</span>
                          <span className="text-ink font-medium">{selectedRow.tracker.levelOfStudy}</span>
                        </div>
                      )}
                      {selectedRow.tracker.guardianName && (
                        <div>
                          <span className="text-[10px] text-mu block">Guardian Name</span>
                          <span className="text-ink font-medium">{selectedRow.tracker.guardianName}</span>
                        </div>
                      )}
                      {selectedRow.tracker.farmSize && (
                        <div>
                          <span className="text-[10px] text-mu block">Farm Size</span>
                          <span className="text-ink font-medium">{selectedRow.tracker.farmSize}</span>
                        </div>
                      )}
                      {selectedRow.tracker.farmingType && (
                        <div>
                          <span className="text-[10px] text-mu block">Farming Type</span>
                          <span className="text-ink font-medium">{selectedRow.tracker.farmingType}</span>
                        </div>
                      )}
                      {selectedRow.tracker.projectSector && (
                        <div>
                          <span className="text-[10px] text-mu block">Request Sector</span>
                          <span className="text-ink font-medium">{selectedRow.tracker.projectSector}</span>
                        </div>
                      )}
                      {selectedRow.tracker.beneficiaries && (
                        <div>
                          <span className="text-[10px] text-mu block">Target Beneficiaries</span>
                          <span className="text-ink font-medium">{selectedRow.tracker.beneficiaries}</span>
                        </div>
                      )}
                    </div>
                    {selectedRow.tracker.notes && (
                      <div className="pt-1.5 border-t border-bo/60">
                        <span className="text-[10px] text-mu block">Application Purpose / Notes</span>
                        <p className="text-ink/90 leading-relaxed">{selectedRow.tracker.notes}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {actionFeedback && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-2 text-xs font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{actionFeedback}</span>
                </div>
              )}

              {(() => {
                const resolvedStage =
                  selectedRow.tracker.pipelineStage ||
                  (selectedRow.tracker.sourceKind === 'Request'
                    ? resolveRequestStage({
                        status: (selectedRow.tracker.sourceStatus || 'Pending') as any,
                        linkedProjectId: selectedRow.tracker.linkedProjectId,
                      })
                    : resolveApplicationStage({
                        status: (selectedRow.tracker.sourceStatus || 'Pending') as any,
                      }));
                const releaseRoute = getStageRouteDescriptor(
                  selectedRow.tracker.sourceKind === 'Request' ? 'request' : 'application',
                  resolvedStage,
                  selectedRow.tracker.sourceKind === 'Application'
                    ? (selectedRow.tracker.category as any)
                    : undefined
                );
                const fr = releaseRoute.fundReleaseInfo;
                const badgeStyle =
                  fr.phase === 'released'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : fr.phase === 'at_release_desk'
                      ? 'bg-amber-50 border-amber-200 text-amber-950'
                      : fr.phase === 'rejected'
                        ? 'bg-red-50 border-red-200 text-red-900'
                        : 'bg-slate-50 border-bo text-ink';
                return (
                  <div
                    className={`border rounded-xl p-3.5 space-y-2 text-xs ${badgeStyle}`}
                    data-testid="tracker-fund-release-snapshot"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-forest shrink-0" />
                        <span>Treasury Fund Release Snapshot</span>
                      </span>
                      <span className="font-mono text-[11px] font-semibold">
                        PV-{selectedRow.tracker.sourceId}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] opacity-75 block">CDF Sub-Account</span>
                        <strong className="text-[11px]">{fr.cdfAccountType}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] opacity-75 block">Release Status &amp; Date</span>
                        <strong className="text-[11px]">
                          {releaseRoute.fundingStatusLabel}
                          {selectedRow.tracker.disbursementDate ? ` · ${selectedRow.tracker.disbursementDate}` : ''}
                        </strong>
                      </div>
                    </div>
                    <div className="pt-1.5 border-t border-current/15 space-y-1 text-[11px]">
                      <div>
                        <span className="font-semibold">Channel: </span>
                        <span>{fr.disbursementChannel}</span>
                      </div>
                      <div className="opacity-90">
                        <span className="font-semibold">Post-Release Rule: </span>
                        <span>{fr.postReleaseAction}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Section 1: How the Fund Is Being Used */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-bold text-ink flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-emerald-700" />
                    <span>1. How the Fund Is Being Used</span>
                  </h5>
                  <span className="text-xs font-mono tabular-nums font-bold text-forest">
                    {selectedRow.utilizationPct}% utilized
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      selectedRow.utilizationState === 'Over-Spent Flag' ? 'bg-red-600' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.min(100, selectedRow.utilizationPct)}%` }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 border border-bo rounded-xl p-3">
                  <div>
                    <span className="text-[10px] text-mu block">Disbursed</span>
                    <strong className="font-mono tabular-nums text-ink">{zmw(selectedRow.tracker.disbursedAmount)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-mu block">Accounted Used</span>
                    <strong className="font-mono tabular-nums text-emerald-700">{zmw(selectedRow.totalUtilized)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-mu block">Unspent Balance</span>
                    <strong className="font-mono tabular-nums text-amber-800">{zmw(selectedRow.unspentBalance)}</strong>
                  </div>
                </div>

                {/* Itemized Utilization Receipts */}
                {selectedRow.tracker.utilizationItems.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {selectedRow.tracker.utilizationItems.map((u) => (
                      <div key={u.id} className="border border-bo rounded-xl p-2.5 text-xs flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-ink">{u.description}</div>
                          <div className="text-[11px] text-mu">
                            {u.category} · {u.supplierName} · <span className="font-mono">{u.receiptNo}</span> · {u.date}
                          </div>
                        </div>
                        <div className="text-right shrink-0 flex items-center gap-2">
                          <div>
                            <div className="font-mono tabular-nums font-bold text-ink">{zmw(u.amount)}</div>
                            <div className="text-[10px] text-emerald-700">
                              {u.verified ? '✓ Verified' : 'Pending check'}
                            </div>
                          </div>
                          {mode === 'admin' && onSaveTracker && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUtilization(u.id)}
                              aria-label={`Delete utilization item ${u.description}`}
                              className="text-red-600 hover:bg-red-50 p-1 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-mu italic bg-slate-50 border border-bo/60 rounded-xl p-3">
                    No expenditure receipts logged yet.
                  </p>
                )}

                {/* Admin Form: Log Fund Usage */}
                {mode === 'admin' && onSaveTracker && (
                  <form onSubmit={handleAddUtilization} className="border border-bo rounded-xl p-3 bg-slate-50/60 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-ink flex items-center gap-1">
                        <Plus className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Log Fund Expenditure / Receipt</span>
                      </div>
                      <SmartDocumentScanner
                        scanContext="receipt"
                        buttonLabel="Scan Receipt"
                        compact
                        onApplyScan={handleApplyReceiptScan}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={utilCategory}
                        onChange={(e) => setUtilCategory(e.target.value as FundUtilizationItem['category'])}
                        aria-label="Expense category"
                        className="text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                      >
                        {UTILIZATION_CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={utilDate}
                        onChange={(e) => setUtilDate(e.target.value)}
                        aria-label="Expenditure date"
                        className="text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={utilDescription}
                      onChange={(e) => setUtilDescription(e.target.value)}
                      placeholder="What funds were used on (e.g. Solar Mill Unit)"
                      className="w-full text-xs bg-white border border-bo rounded-lg px-2.5 py-1.5"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={utilSupplier}
                        onChange={(e) => setUtilSupplier(e.target.value)}
                        placeholder="Supplier"
                        className="text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                      />
                      <input
                        type="text"
                        value={utilReceipt}
                        onChange={(e) => setUtilReceipt(e.target.value)}
                        placeholder="Receipt No."
                        className="text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                      />
                      <input
                        type="number"
                        required
                        min={1}
                        value={utilAmount}
                        onChange={(e) => setUtilAmount(e.target.value)}
                        placeholder="Amount ZMW"
                        className="text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                      />
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <label className="flex items-center gap-1.5 text-[11px] text-mu cursor-pointer">
                        <input
                          type="checkbox"
                          checked={utilVerified}
                          onChange={(e) => setUtilVerified(e.target.checked)}
                          className="accent-emerald-700"
                        />
                        <span>WDC / LA Receipt Verified</span>
                      </label>
                      <button
                        type="submit"
                        disabled={savingUtil}
                        className="bg-forest hover:bg-leaf disabled:opacity-60 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        {savingUtil ? 'Saving...' : 'Add Fund Use'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Section 2: Loan Repayment & Bringing Funds Back */}
              {selectedRow.isLoan && (
                <div className="border-t border-bo pt-4 space-y-3" data-testid="loan-recovery-section">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold text-ink flex items-center gap-1.5">
                      <Landmark className="w-3.5 h-3.5 text-indigo-700" />
                      <span>2. Revolving Loan Repayment (Funds Brought Back)</span>
                    </h5>
                    <span className="text-xs font-mono tabular-nums font-bold text-emerald-700">
                      {selectedRow.loanRecoveryPct}% recovered
                    </span>
                  </div>

                  {/* Repayment Progress Bar */}
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all"
                      style={{ width: `${Math.min(100, selectedRow.loanRecoveryPct)}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs bg-slate-50 border border-bo rounded-xl p-3">
                    <div>
                      <span className="text-[10px] text-mu block">Brought Back</span>
                      <strong className="font-mono tabular-nums text-emerald-700">{zmw(selectedRow.totalRepaid)}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-mu block">Outstanding Loan</span>
                      <strong className="font-mono tabular-nums text-ink">{zmw(selectedRow.outstandingLoanBalance)}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-mu block">Monthly Target</span>
                      <strong className="font-mono tabular-nums text-ink">{zmw(selectedRow.monthlyInstallment)}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-mu block">Loan Term</span>
                      <strong className="font-mono text-ink">{selectedRow.tracker.repaymentTermMonths} mos</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-mu block">Expected Start</span>
                      <strong className="font-mono text-ink">{selectedRow.tracker.repaymentStartDate || 'After grace'}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-mu block">First Return Logged</span>
                      <strong className="font-mono text-emerald-700">
                        {selectedRow.firstRepaymentDate || 'Not started yet'}
                      </strong>
                    </div>
                  </div>

                  {/* Installments Brought Back */}
                  {selectedRow.tracker.loanRepayments.length > 0 ? (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {selectedRow.tracker.loanRepayments.map((rep) => (
                        <div key={rep.id} className="border border-bo rounded-xl p-2.5 text-xs flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-ink flex items-center gap-1.5">
                              <span>{rep.channel}</span>
                              <span>·</span>
                              <span className="font-mono text-mu">{rep.receiptNo}</span>
                            </div>
                            <div className="text-[11px] text-mu">
                              {rep.date}{rep.notes ? ` · ${rep.notes}` : ''}
                            </div>
                          </div>
                          <div className="text-right shrink-0 flex items-center gap-2">
                            <span className="font-mono tabular-nums font-bold text-emerald-700">
                              +{zmw(rep.amount)}
                            </span>
                            {mode === 'admin' && onSaveTracker && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRepayment(rep.id)}
                                aria-label={`Delete repayment ${rep.receiptNo}`}
                                className="text-red-600 hover:bg-red-50 p-1 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-mu italic bg-slate-50 border border-bo/60 rounded-xl p-3">
                      {selectedRow.loanRecoveryState === 'Grace Period'
                        ? `Borrower is currently in the ${selectedRow.tracker.gracePeriodMonths}-month statutory grace period. Repayments begin ${selectedRow.tracker.repaymentStartDate || 'soon'}.`
                        : 'No loan repayment installments brought back yet.'}
                    </p>
                  )}

                  {/* Admin Form: Record Borrower Bringing Funds Back */}
                  {mode === 'admin' && (onRecordLoanRepayment || onSaveTracker) && (
                    <form onSubmit={handleAddRepayment} className="border border-bo rounded-xl p-3 bg-indigo-50/30 space-y-2.5">
                      <div className="text-xs font-bold text-ink flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-indigo-700" />
                        <span>Record Loan Return (Borrower Bringing Funds Back)</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={repDate}
                          onChange={(e) => setRepDate(e.target.value)}
                          aria-label="Repayment date"
                          className="text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                        />
                        <input
                          type="number"
                          required
                          min={1}
                          value={repAmount}
                          onChange={(e) => setRepAmount(e.target.value)}
                          placeholder="Amount Returned (ZMW)"
                          aria-label="Repayment amount ZMW"
                          className="text-xs bg-white border border-bo rounded-lg px-2.5 py-1.5"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={repChannel}
                          onChange={(e) => setRepChannel(e.target.value as LoanPaymentChannel)}
                          aria-label="Repayment payment channel"
                          className="text-xs bg-white border border-bo rounded-lg px-2 py-1.5"
                        >
                          {PAYMENT_CHANNELS.map((ch) => (
                            <option key={ch} value={ch}>{ch}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={repReceiptNo}
                          onChange={(e) => setRepReceiptNo(e.target.value)}
                          placeholder="Voucher / MoMo Ref"
                          aria-label="Repayment receipt reference"
                          className="text-xs bg-white border border-bo rounded-lg px-2.5 py-1.5"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={repNotes}
                          onChange={(e) => setRepNotes(e.target.value)}
                          placeholder="Installment note (e.g. Month 1 return)"
                          className="flex-1 text-xs bg-white border border-bo rounded-lg px-2.5 py-1.5"
                        />
                        <button
                          type="submit"
                          disabled={savingRep}
                          className="bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {savingRep ? 'Recording...' : 'Record Return'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Admin Section 3: Configure Disbursement Ceiling & Grace Schedule */}
              {mode === 'admin' && onSaveTracker && (
                <form onSubmit={handleSaveDisbursement} className="border-t border-bo pt-4 space-y-2.5">
                  <h5 className="text-xs font-bold text-ink flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-mu" />
                    <span>3. Update Disbursed Amount &amp; Schedule</span>
                  </h5>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-mu mb-0.5">Disbursed (ZMW)</label>
                      <input
                        type="number"
                        min={0}
                        value={editDisbursed}
                        onChange={(e) => setEditDisbursed(e.target.value)}
                        className="w-full text-xs bg-slate-50 border border-bo rounded-lg px-2 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-mu mb-0.5">Released Date</label>
                      <input
                        type="date"
                        value={editDisbursementDate}
                        onChange={(e) => setEditDisbursementDate(e.target.value)}
                        className="w-full text-xs bg-slate-50 border border-bo rounded-lg px-2 py-1.5"
                      />
                    </div>
                    {selectedRow.isLoan && (
                      <div>
                        <label className="block text-[10px] font-semibold text-mu mb-0.5">Repay Start</label>
                        <input
                          type="date"
                          value={editRepayStartDate}
                          onChange={(e) => setEditRepayStartDate(e.target.value)}
                          className="w-full text-xs bg-slate-50 border border-bo rounded-lg px-2 py-1.5"
                        />
                      </div>
                    )}
                  </div>
                  {selectedRow.isLoan && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-mu mb-0.5">Loan Term (Months)</label>
                        <input
                          type="number"
                          min={1}
                          value={editTermMonths}
                          onChange={(e) => setEditTermMonths(e.target.value)}
                          className="w-full text-xs bg-slate-50 border border-bo rounded-lg px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-mu mb-0.5">Grace Period (Months)</label>
                        <input
                          type="number"
                          min={0}
                          value={editGraceMonths}
                          onChange={(e) => setEditGraceMonths(e.target.value)}
                          className="w-full text-xs bg-slate-50 border border-bo rounded-lg px-2 py-1.5"
                        />
                      </div>
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={savingDisbursement}
                    className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold py-2 rounded-xl cursor-pointer transition-colors"
                  >
                    {savingDisbursement ? 'Updating Schedule...' : 'Save Disbursement & Terms'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="bg-white border border-bo rounded-2xl p-6 text-center text-xs text-mu">
              Select a support application, loan, or community request from the table to inspect how funds are used and tracked.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
