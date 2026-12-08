import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Landmark,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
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
  maskNrcPublic,
  summarizeSupportTrackers,
} from '../lib/icdfmisTrackingEngine';
import { exportIcdfmisCsv } from '../lib/icdfmisEngine';

interface SupportFundTrackerPanelProps {
  mode: 'public' | 'admin';
  constScope?: string | null;
  records: SupportFundTrackerRecord[];
  currentUserName?: string;
  zmw: (n: number) => string;
  onSaveTracker?: (record: SupportFundTrackerRecord) => Promise<void>;
  onRecordLoanRepayment?: (
    tracker: SupportFundTrackerRecord,
    installment: LoanRepaymentInstallment
  ) => Promise<void>;
  onNavigateToApply?: () => void;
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
  currentUserName = 'LA Finance Officer',
  zmw,
  onSaveTracker,
  onRecordLoanRepayment,
  onNavigateToApply,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [stateFilter, setStateFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [unlockedNrc, setUnlockedNrc] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(records[0]?.id || null);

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
    const q = searchQuery.trim().toLowerCase();
    return computedRows.filter((row) => {
      if (categoryFilter !== 'ALL' && row.tracker.category !== categoryFilter) return false;
      if (stateFilter === 'REPAYING' && !row.repaymentStarted) return false;
      if (stateFilter === 'GRACE' && row.loanRecoveryState !== 'Grace Period') return false;
      if (stateFilter === 'OVERDUE' && row.loanRecoveryState !== 'Overdue / Arrears') return false;
      if (stateFilter === 'SETTLED' && row.loanRecoveryState !== 'Fully Settled') return false;
      if (stateFilter === 'ACCOUNTED' && row.utilizationState !== 'Fully Accounted') return false;
      if (stateFilter === 'AWAITING' && row.utilizationState !== 'Awaiting Disbursement') return false;

      if (q) {
        const hay = `${row.tracker.sourceId} ${row.tracker.title} ${row.tracker.beneficiaryName} ${row.tracker.constituency} ${row.tracker.category} ${row.tracker.nrc || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [computedRows, categoryFilter, stateFilter, searchQuery]);

  const selectedRow = useMemo(() => {
    return (
      filteredRows.find((r) => r.tracker.id === selectedId) ||
      computedRows.find((r) => r.tracker.id === selectedId) ||
      filteredRows[0] ||
      null
    );
  }, [filteredRows, computedRows, selectedId]);

  useEffect(() => {
    if (!selectedRow) return;
    setEditDisbursed(String(selectedRow.tracker.disbursedAmount || 0));
    setEditDisbursementDate(selectedRow.tracker.disbursementDate || new Date().toISOString().split('T')[0]);
    setEditTermMonths(String(selectedRow.tracker.repaymentTermMonths || 24));
    setEditGraceMonths(String(selectedRow.tracker.gracePeriodMonths ?? 3));
    setEditRepayStartDate(selectedRow.tracker.repaymentStartDate || '');
    setActionFeedback(null);
  }, [selectedRow?.tracker.id]);

  const canSeeFullNrc = (row: SupportFundTrackerRecord) => {
    if (mode === 'admin') return true;
    const cleanUnlocked = unlockedNrc.trim().toLowerCase();
    if (!cleanUnlocked) return false;
    return (
      (row.nrc || '').trim().toLowerCase() === cleanUnlocked ||
      row.sourceId.trim().toLowerCase() === cleanUnlocked
    );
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
                ? 'Support Utilization & Empowerment Loan Recovery Console'
                : 'CDF Support, Request & Revolving Loan Tracker'}
            </span>
          </h2>
          <p className="text-xs text-mu max-w-3xl">
            Track approved grants, bursaries, agricultural packages, community project requests, and Empowerment Loans — showing itemized receipts of how funds are used and real-time repayments as loan recipients bring funds back into the CDF Revolving Fund.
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
                  'Title / Business',
                  'Constituency',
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
                  r.tracker.constituency,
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

      {/* Filter Toolbar & Private NRC Unlock */}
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
            <div className="relative min-w-[255px]">
              <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, business, constituency..."
                aria-label="Search tracked support items"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-bo rounded-xl focus:bg-white focus:outline-none focus:border-forest"
              />
            </div>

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
          </div>
        </div>

        {mode === 'public' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-bo/60 text-xs">
            <span className="text-mu flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-mu" />
              <span>Borrower NRCs are masked publicly. Enter your exact NRC or Case ID to verify your full repayment &amp; receipt ledger:</span>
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
            <span className="text-xs text-mu">Click any row to inspect receipts &amp; repayments</span>
          </div>

          {filteredRows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                    <th className="p-2.5">Support / Borrower</th>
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
                            className="text-left w-full cursor-pointer group"
                          >
                            <div className="font-bold text-ink group-hover:text-forest transition-colors">
                              {row.tracker.title}
                            </div>
                            <div className="text-[11px] text-mu flex flex-wrap items-center gap-1">
                              <span>{row.tracker.category}</span>
                              <span>·</span>
                              <span>{row.tracker.constituency}</span>
                              <span>·</span>
                              <span className="font-mono">{row.tracker.sourceId}</span>
                            </div>
                          </button>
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
              <p className="text-xs text-mu">No support applications, loans, or requests match your filters.</p>
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('ALL');
                  setStateFilter('ALL');
                  setSearchQuery('');
                }}
                className="text-xs font-semibold text-forest hover:underline cursor-pointer"
              >
                Reset all filters
              </button>
            </div>
          )}
        </div>

        {/* Right: Selected Item Detailed Utilization & Loan Recovery Inspector */}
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
                  </div>
                  <span className={`text-xs font-bold shrink-0 ${stateBadgeTextColor(selectedRow)}`}>
                    {selectedRow.isLoan ? selectedRow.loanRecoveryState : selectedRow.utilizationState}
                  </span>
                </div>
                <div className="text-xs text-mu flex flex-wrap items-center gap-2 pt-1">
                  <span>Beneficiary: <strong className="text-ink">{selectedRow.tracker.beneficiaryName}</strong></span>
                  {selectedRow.tracker.nrc && (
                    <span className="font-mono inline-flex items-center gap-1">
                      {canSeeFullNrc(selectedRow.tracker) ? (
                        <>
                          <Unlock className="w-3 h-3 text-emerald-700" />
                          <span className="text-ink">{selectedRow.tracker.nrc}</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3 text-mu" />
                          <span>{maskNrcPublic(selectedRow.tracker.nrc)}</span>
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>

              {actionFeedback && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-2 text-xs font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{actionFeedback}</span>
                </div>
              )}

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
                    <div className="text-xs font-bold text-ink flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Log Fund Expenditure / Receipt</span>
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
