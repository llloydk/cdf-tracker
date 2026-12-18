import React, { useMemo, useState } from 'react';
import {
  Building2,
  ClipboardList,
  Download,
  GraduationCap,
  Layers,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  IcdfmisBursaryScheduleRecord,
  IcdfmisCdfAccountType,
  IcdfmisProcessWorkflowRecord,
  IcdfmisRequisitionRecord,
  IcdfmisSupplierAccount,
} from '../types';
import { ConstituencyInfo } from '../constituencies';
import { ICDFMIS_CDF_PURPOSES, inferDistrictForConstituency } from '../lib/icdfmisData';
import { exportIcdfmisCsv } from '../lib/icdfmisEngine';
import type { ReviewableIcdfmisModuleRecord } from './IcdfmisRecordReviewModal';
import { QrTrackingModalTrigger } from './QrTrackingModalTrigger';
import { getRecordTrackingCode } from '../lib/statusTracker';
import { matchesRecordSearch } from '../lib/trackingCode';

function downloadCsv(filename: string, csvText: string) {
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

// ─────────────────────────────────────────────────────────────────────────────
// 1. GRZ iCDFMIS REQUISITIONS (SEP / PROJECTS / OPERATING COST) & SUPPLIERS
// ─────────────────────────────────────────────────────────────────────────────

interface RequisitionsSuppliersProps {
  constScope: string | null;
  constituencies: ConstituencyInfo[];
  requisitions: IcdfmisRequisitionRecord[];
  suppliers: IcdfmisSupplierAccount[];
  currentUserName: string;
  zmw: (n: number) => string;
  onSaveRequisition: (record: IcdfmisRequisitionRecord) => Promise<void>;
  onDeleteRequisition: (id: string) => Promise<void>;
  onSaveSupplier: (supplier: IcdfmisSupplierAccount) => Promise<void>;
  onDeleteSupplier: (id: string) => Promise<void>;
  onOpenCashbook?: (targetVoucherId?: string) => void;
  onReviewLinkedItem?: (
    targetId: string,
    preferredKind?: 'Application' | 'Request' | 'Tender'
  ) => void;
  onReviewModuleRecord?: (record: ReviewableIcdfmisModuleRecord) => void;
  onOpenLiveDashboard?: (codeOrId: string) => void;
}

export const IcdfmisRequisitionsSuppliersPanel: React.FC<RequisitionsSuppliersProps> = ({
  constScope,
  constituencies,
  requisitions,
  suppliers,
  currentUserName,
  zmw,
  onSaveRequisition,
  onDeleteRequisition,
  onSaveSupplier,
  onDeleteSupplier,
  onOpenCashbook,
  onReviewLinkedItem,
  onReviewModuleRecord,
  onOpenLiveDashboard,
}) => {
  const [viewMode, setViewMode] = useState<'requisitions' | 'suppliers'>('requisitions');
  const [streamFilter, setStreamFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Requisition form
  const [stream, setStream] = useState<IcdfmisRequisitionRecord['stream']>('REQUISITIONS-SEP');
  const [accountType, setAccountType] = useState<IcdfmisCdfAccountType>('Empowerment Grant Account');
  const [reqTitle, setReqTitle] = useState('');
  const [supplierName, setSupplierName] = useState(suppliers[0]?.name || '');
  const [reqConst, setReqConst] = useState(constScope || constituencies[0]?.name || 'Lusaka Central');
  const [reqAmount, setReqAmount] = useState('');
  const [reqPurpose, setReqPurpose] = useState('');
  const [reqStatus, setReqStatus] = useState<IcdfmisRequisitionRecord['status']>('WDC Verified');
  const [savingReq, setSavingReq] = useState(false);

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supTpin, setSupTpin] = useState('');
  const [supCategory, setSupCategory] = useState<IcdfmisSupplierAccount['category']>('Hardware & Materials');
  const [supBank, setSupBank] = useState('Zanaco Public Sector');
  const [supAcc, setSupAcc] = useState('');
  const [supConst, setSupConst] = useState(constScope || constituencies[0]?.name || 'Lusaka Central');
  const [savingSup, setSavingSup] = useState(false);

  const filteredRequisitions = useMemo(() => {
    const q = search.trim();
    return requisitions.filter((r) => {
      if (streamFilter !== 'ALL' && r.stream !== streamFilter) return false;
      if (q) {
        const linkedRef = r.id.match(/^REQ-(SEP|PRJ|TND)-(.+)$/)?.[2] || r.id;
        return matchesRecordSearch(q, {
          id: linkedRef,
          trackingCode: getRecordTrackingCode(linkedRef),
          extraIds: [r.id, r.reqNo],
          textFields: [r.title, r.supplierName, r.constituency, r.accountType, r.purpose],
        });
      }
      return true;
    });
  }, [requisitions, streamFilter, search]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim();
    return suppliers.filter((s) => {
      if (q) {
        return matchesRecordSearch(q, {
          id: s.id,
          trackingCode: getRecordTrackingCode(s.id),
          tpin: s.tpin,
          textFields: [s.name, s.constituency, s.category, s.bankOrMobile],
        });
      }
      return true;
    });
  }, [suppliers, search]);

  const totalReqAmount = useMemo(
    () => filteredRequisitions.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    [filteredRequisitions]
  );

  const handleCreateRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(reqAmount);
    if (!reqTitle.trim() || !supplierName.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setSavingReq(true);
    try {
      const prefix = stream === 'REQUISITIONS-PROJECTS' ? 'PRQ' : stream === 'OPERATING-COST' ? 'OPR' : 'SEP';
      const rec: IcdfmisRequisitionRecord = {
        id: `REQ-${Date.now().toString(36).toUpperCase()}`,
        reqNo: `${prefix}-2026-${String(requisitions.length + 1).padStart(4, '0')}`,
        stream,
        accountType,
        title: reqTitle.trim(),
        supplierName: supplierName.trim(),
        constituency: constScope || reqConst,
        amount: amt,
        purpose: reqPurpose.trim() || `${stream} payment requisition`,
        status: reqStatus,
        date: new Date().toISOString().split('T')[0],
        createdBy: currentUserName || 'LA Procurement Officer',
      };
      await onSaveRequisition(rec);
      setReqTitle('');
      setReqAmount('');
      setReqPurpose('');
    } finally {
      setSavingReq(false);
    }
  };

  const handleAdvanceReq = async (r: IcdfmisRequisitionRecord) => {
    const order: IcdfmisRequisitionRecord['status'][] = ['Draft', 'WDC Verified', 'CDFC Approved', 'LA Payment', 'Paid'];
    const idx = order.indexOf(r.status);
    const next = order[Math.min(idx + 1, order.length - 1)];
    await onSaveRequisition({ ...r, status: next });
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim() || !supTpin.trim()) return;
    setSavingSup(true);
    try {
      const item: IcdfmisSupplierAccount = {
        id: `SUP-${Date.now().toString(36).toUpperCase()}`,
        name: supName.trim(),
        tpin: supTpin.trim(),
        category: supCategory,
        bankOrMobile: supBank.trim() || 'Zanaco',
        accountNumber: supAcc.trim() || 'Pending Account No.',
        constituency: constScope || supConst,
        status: 'Active',
        createdAt: new Date().toISOString().split('T')[0],
      };
      await onSaveSupplier(item);
      setSupName('');
      setSupTpin('');
      setSupAcc('');
    } finally {
      setSavingSup(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="icdfmis-requisitions-panel">
      {/* Header & Sub-Mode Toggle */}
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-emerald-700" />
            <span>Requisitions (SEP &amp; Projects), Operating Costs &amp; Supplier Accounts</span>
          </h3>
          <p className="text-xs text-mu mt-0.5">
            Official iCDFMIS requisition tracking across REQUISITIONS-SEP, REQUISITIONS-PROJECTS, CDF Operating Cost Ref, and ZRA-TPIN verified Supplier Accounts.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('requisitions')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'requisitions' ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
            }`}
          >
            Requisitions ({requisitions.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('suppliers')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'suppliers' ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
            }`}
          >
            Supplier Accounts ({suppliers.length})
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-bo rounded-xl p-3.5">
          <span className="text-[11px] text-mu block">Filtered Requisition Volume</span>
          <strong className="text-base font-mono tabular-nums font-bold text-ink">{zmw(totalReqAmount)}</strong>
        </div>
        <div className="bg-white border border-bo rounded-xl p-3.5">
          <span className="text-[11px] text-mu block">SEP Requisitions</span>
          <strong className="text-base font-mono tabular-nums font-bold text-forest">
            {requisitions.filter((r) => r.stream === 'REQUISITIONS-SEP').length}
          </strong>
        </div>
        <div className="bg-white border border-bo rounded-xl p-3.5">
          <span className="text-[11px] text-mu block">Project Requisitions</span>
          <strong className="text-base font-mono tabular-nums font-bold text-ink">
            {requisitions.filter((r) => r.stream === 'REQUISITIONS-PROJECTS').length}
          </strong>
        </div>
        <div className="bg-white border border-bo rounded-xl p-3.5">
          <span className="text-[11px] text-mu block">Verified Suppliers (TPIN)</span>
          <strong className="text-base font-mono tabular-nums font-bold text-emerald-700">{suppliers.length}</strong>
        </div>
      </div>

      {viewMode === 'requisitions' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search requisition ref, supplier, title..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-bo rounded-xl"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={streamFilter}
                  onChange={(e) => setStreamFilter(e.target.value)}
                  aria-label="Filter requisition stream"
                  className="text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-1.5"
                >
                  <option value="ALL">All Requisition Streams</option>
                  <option value="REQUISITIONS-SEP">REQUISITIONS-SEP</option>
                  <option value="REQUISITIONS-PROJECTS">REQUISITIONS-PROJECTS</option>
                  <option value="OPERATING-COST">CDF Operating Cost Ref</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const csv = exportIcdfmisCsv(
                      ['Req No', 'Stream', 'CDF Account', 'Title', 'Supplier', 'Constituency', 'Amount ZMW', 'Status', 'Date'],
                      filteredRequisitions.map((r) => [
                        r.reqNo,
                        r.stream,
                        r.accountType,
                        r.title,
                        r.supplierName,
                        r.constituency,
                        r.amount,
                        r.status,
                        r.date,
                      ])
                    );
                    downloadCsv(`icdfmis-requisitions-${constScope || 'national'}.csv`, csv);
                  }}
                  className="bg-white hover:bg-slate-50 border border-bo text-ink text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                    <th className="p-2.5">Req Ref &amp; Title</th>
                    <th className="p-2.5">Stream &amp; Supplier</th>
                    <th className="p-2.5 text-right">Amount</th>
                    <th className="p-2.5">Payment Status</th>
                    <th className="p-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bo/60">
                  {filteredRequisitions.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="p-2.5">
                        <div className="font-bold text-ink">{r.title}</div>
                        <div className="text-[11px] text-mu flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="font-mono">{r.reqNo}</span>
                          <span>· {r.constituency} · {r.date}</span>
                          {(() => {
                            const linkedRef = r.id.match(/^REQ-(SEP|PRJ|TND)-(.+)$/)?.[2] || r.id;
                            return (
                              <QrTrackingModalTrigger
                                refId={linkedRef}
                                trackingCode={getRecordTrackingCode(linkedRef)}
                                kindLabel={r.stream}
                                title={r.title}
                                constituency={r.constituency}
                                status={r.status}
                                stageLabel={r.status}
                                submittedDate={r.date}
                                onOpenLiveDashboard={onOpenLiveDashboard}
                              />
                            );
                          })()}
                        </div>
                      </td>
                      <td className="p-2.5">
                        <div className="font-medium text-ink">{r.supplierName}</div>
                        <div className="text-[11px] text-mu">{r.stream} · {r.accountType}</div>
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums font-bold text-ink">
                        {zmw(r.amount)}
                      </td>
                      <td className="p-2.5">
                        <span className={`text-[11px] font-semibold ${r.status === 'Paid' ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                        {r.status !== 'Paid' && (() => {
                          const linkedMatch = r.id.match(/^REQ-(SEP|PRJ|TND)-(.+)$/);
                          if (linkedMatch) {
                            const prefix = linkedMatch[1];
                            const targetId = linkedMatch[2];
                            const preferredKind =
                              prefix === 'TND' ? 'Tender' : prefix === 'PRJ' ? 'Request' : 'Application';
                            const targetVoucherId = prefix === 'TND' ? `PV-TND-${targetId}` : `PV-${targetId}`;

                            if (r.status === 'LA Payment' && onOpenCashbook) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => onOpenCashbook(targetVoucherId)}
                                  className="bg-indigo-700 hover:bg-indigo-800 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  Open Treasury 3-Gate Desk →
                                </button>
                              );
                            }
                            if (onReviewLinkedItem) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => onReviewLinkedItem(targetId, preferredKind)}
                                  className="bg-forest hover:bg-leaf text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  Review &amp; Verify Requisition →
                                </button>
                              );
                            }
                          }

                          return r.status === 'LA Payment' && onOpenCashbook ? (
                            <button
                              type="button"
                              onClick={() => onOpenCashbook()}
                              className="bg-indigo-700 hover:bg-indigo-800 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Pay in Cashbook →
                            </button>
                          ) : onReviewModuleRecord ? (
                            <button
                              type="button"
                              onClick={() => onReviewModuleRecord({ kind: 'requisition', data: r })}
                              className="bg-forest hover:bg-leaf text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              {r.status === 'Draft'
                                ? 'Review & WDC Verify →'
                                : r.status === 'WDC Verified'
                                  ? 'Review & CDFC Approve →'
                                  : 'Verify & Queue Cashbook →'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAdvanceReq(r)}
                              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              {r.status === 'Draft'
                                ? 'WDC Verify'
                                : r.status === 'WDC Verified'
                                  ? 'CDFC Approve'
                                  : r.status === 'CDFC Approved'
                                    ? 'Queue in Cashbook'
                                    : 'Confirm Paid'}
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => onDeleteRequisition(r.id)}
                          aria-label={`Delete requisition ${r.reqNo}`}
                          className="text-red-600 hover:bg-red-50 p-1 rounded-lg cursor-pointer inline-flex items-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form onSubmit={handleCreateRequisition} className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3">
            <h4 className="font-serif font-bold text-sm text-ink border-b border-bo pb-2 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-700" />
              <span>Create Requisition (SEP / Project)</span>
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Requisition Stream</label>
                <select
                  value={stream}
                  onChange={(e) => setStream(e.target.value as IcdfmisRequisitionRecord['stream'])}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2 py-2"
                >
                  <option value="REQUISITIONS-SEP">REQUISITIONS-SEP</option>
                  <option value="REQUISITIONS-PROJECTS">REQUISITIONS-PROJECTS</option>
                  <option value="OPERATING-COST">Operating Cost Ref</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Constituency</label>
                <select
                  value={constScope || reqConst}
                  disabled={!!constScope}
                  onChange={(e) => setReqConst(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2 py-2 disabled:opacity-70"
                >
                  {constituencies.map((c) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">CDF Account</label>
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as IcdfmisCdfAccountType)}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
              >
                {ICDFMIS_CDF_PURPOSES.map((p) => (
                  <option key={p.accountType} value={p.accountType}>{p.accountType}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Requisition Title *</label>
              <input
                type="text"
                required
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder="e.g. Roofing Sheets Supply — Matero School"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Supplier / Payee Account *</label>
              <input
                type="text"
                required
                list="icdfmis-supplier-options"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Supplier Ltd or Beneficiary"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
              <datalist id="icdfmis-supplier-options">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Amount (ZMW) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={reqAmount}
                  onChange={(e) => setReqAmount(e.target.value)}
                  placeholder="75000"
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Initial Stage</label>
                <select
                  value={reqStatus}
                  onChange={(e) => setReqStatus(e.target.value as IcdfmisRequisitionRecord['status'])}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2 py-2"
                >
                  <option value="Draft">Draft</option>
                  <option value="WDC Verified">WDC Verified</option>
                  <option value="CDFC Approved">CDFC Approved</option>
                  <option value="LA Payment">LA Payment (Requires Cashbook)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Purpose &amp; BOQ / SEP Ref</label>
              <textarea
                rows={2}
                value={reqPurpose}
                onChange={(e) => setReqPurpose(e.target.value)}
                placeholder="Invoice/LPO details or operating expense breakdown..."
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
            <button
              type="submit"
              disabled={savingReq}
              className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold text-xs py-2.5 rounded-xl cursor-pointer transition-colors"
            >
              {savingReq ? 'Saving Requisition...' : 'Submit CDF Requisition'}
            </button>
          </form>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
              <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-emerald-700" />
                <span>Registered CDF Supplier Accounts</span>
              </h4>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search supplier or ZRA TPIN..."
                className="text-xs bg-slate-50 border border-bo rounded-xl px-3 py-1.5 min-w-[220px]"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                    <th className="p-2.5">Supplier Name &amp; TPIN</th>
                    <th className="p-2.5">Category &amp; Constituency</th>
                    <th className="p-2.5">Bank / Account No.</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bo/60">
                  {filteredSuppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="p-2.5">
                        <div className="font-bold text-ink">{s.name}</div>
                        <div className="text-[11px] font-mono text-mu">TPIN: {s.tpin}</div>
                      </td>
                      <td className="p-2.5">
                        <div className="font-medium text-ink">{s.category}</div>
                        <div className="text-[11px] text-mu">{s.constituency}</div>
                      </td>
                      <td className="p-2.5">
                        <div className="font-medium text-ink">{s.bankOrMobile}</div>
                        <div className="text-[11px] font-mono text-mu">{s.accountNumber}</div>
                      </td>
                      <td className="p-2.5">
                        <span className="text-[11px] font-semibold text-emerald-700">{s.status}</span>
                      </td>
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteSupplier(s.id)}
                          aria-label={`Remove supplier ${s.name}`}
                          className="text-red-600 hover:bg-red-50 p-1 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form onSubmit={handleCreateSupplier} className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3">
            <h4 className="font-serif font-bold text-sm text-ink border-b border-bo pb-2">
              Register New Supplier Account
            </h4>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Registered Company / Supplier *</label>
              <input
                type="text"
                required
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="e.g. Lusaka Hardware Supplies Ltd"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">ZRA TPIN *</label>
                <input
                  type="text"
                  required
                  value={supTpin}
                  onChange={(e) => setSupTpin(e.target.value)}
                  placeholder="1009988776"
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Category</label>
                <select
                  value={supCategory}
                  onChange={(e) => setSupCategory(e.target.value as IcdfmisSupplierAccount['category'])}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2 py-2"
                >
                  <option value="Civil Contractor">Civil Contractor</option>
                  <option value="Hardware & Materials">Hardware &amp; Materials</option>
                  <option value="Training & School">Training &amp; School</option>
                  <option value="Agri-Inputs">Agri-Inputs</option>
                  <option value="General Services">General Services</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Bank / MoMo Provider</label>
                <input
                  type="text"
                  value={supBank}
                  onChange={(e) => setSupBank(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Account / Wallet No.</label>
                <input
                  type="text"
                  value={supAcc}
                  onChange={(e) => setSupAcc(e.target.value)}
                  placeholder="00419..."
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Primary Constituency</label>
              <select
                value={constScope || supConst}
                disabled={!!constScope}
                onChange={(e) => setSupConst(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2 disabled:opacity-70"
              >
                {constituencies.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={savingSup}
              className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold text-xs py-2.5 rounded-xl cursor-pointer"
            >
              {savingSup ? 'Saving Supplier...' : 'Register Supplier Account'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. GRZ iCDFMIS BURSARY SCHEDULES (PRIMARY, SECONDARY & TEVETA SKILLS)
// ─────────────────────────────────────────────────────────────────────────────

interface BursarySchedulesProps {
  constScope: string | null;
  constituencies: ConstituencyInfo[];
  schedules: IcdfmisBursaryScheduleRecord[];
  zmw: (n: number) => string;
  onSaveSchedule: (record: IcdfmisBursaryScheduleRecord) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
  onReviewLinkedItem?: (
    targetId: string,
    preferredKind?: 'Application' | 'Request' | 'Tender'
  ) => void;
  onReviewModuleRecord?: (record: ReviewableIcdfmisModuleRecord) => void;
  onOpenCashbook?: (targetVoucherId?: string) => void;
  onOpenLiveDashboard?: (codeOrId: string) => void;
}

export const IcdfmisBursarySchedulesPanel: React.FC<BursarySchedulesProps> = ({
  constScope,
  constituencies,
  schedules,
  zmw,
  onSaveSchedule,
  onDeleteSchedule,
  onReviewLinkedItem,
  onReviewModuleRecord,
  onOpenCashbook,
  onOpenLiveDashboard,
}) => {
  const [streamFilter, setStreamFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [stream, setStream] = useState<IcdfmisBursaryScheduleRecord['stream']>('Secondary Boarding Bursary');
  const [learnerName, setLearnerName] = useState('');
  const [nrcOrStudentId, setNrcOrStudentId] = useState('');
  const [institution, setInstitution] = useState('');
  const [constituency, setConstituency] = useState(constScope || constituencies[0]?.name || 'Lusaka Central');
  const [wardName, setWardName] = useState('');
  const [academicTerm, setAcademicTerm] = useState('2026 Term 2');
  const [tuitionFee, setTuitionFee] = useState('');
  const [boardingOrToolsFee, setBoardingOrToolsFee] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim();
    return schedules.filter((s) => {
      if (streamFilter !== 'ALL' && s.stream !== streamFilter) return false;
      if (q) {
        const linkedAppId = s.id.startsWith('BUR-APP-') ? s.id.replace(/^BUR-/, '') : s.id;
        return matchesRecordSearch(q, {
          id: linkedAppId,
          trackingCode: getRecordTrackingCode(linkedAppId),
          extraIds: [s.id],
          nrc: s.nrcOrStudentId,
          textFields: [s.learnerName, s.institution, s.constituency, s.wardName, s.academicTerm],
        });
      }
      return true;
    });
  }, [schedules, streamFilter, search]);

  const totalFees = useMemo(
    () => filtered.reduce((s, r) => s + (Number(r.tuitionFee) || 0) + (Number(r.boardingOrToolsFee) || 0), 0),
    [filtered]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!learnerName.trim() || !institution.trim()) return;
    setSaving(true);
    try {
      const rec: IcdfmisBursaryScheduleRecord = {
        id: `BUR-${Date.now().toString(36).toUpperCase()}`,
        stream,
        learnerName: learnerName.trim(),
        nrcOrStudentId: nrcOrStudentId.trim() || 'PENDING-ID',
        institution: institution.trim(),
        constituency: constScope || constituency,
        wardName: wardName.trim() || 'Central Ward',
        academicTerm,
        tuitionFee: Number(tuitionFee) || 0,
        boardingOrToolsFee: Number(boardingOrToolsFee) || 0,
        status: 'CDFC Approved',
        date: new Date().toISOString().split('T')[0],
      };
      await onSaveSchedule(rec);
      setLearnerName('');
      setNrcOrStudentId('');
      setInstitution('');
      setTuitionFee('');
      setBoardingOrToolsFee('');
    } finally {
      setSaving(false);
    }
  };

  const handleAdvanceStatus = async (s: IcdfmisBursaryScheduleRecord) => {
    const order: IcdfmisBursaryScheduleRecord['status'][] = ['WDC Shortlisted', 'CDFC Approved', 'School Paid', 'Completed'];
    const idx = order.indexOf(s.status);
    const next = order[Math.min(idx + 1, order.length - 1)];
    await onSaveSchedule({ ...s, status: next });
  };

  return (
    <div className="space-y-6" data-testid="icdfmis-bursaries-panel">
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-emerald-700" />
            <span>Secondary Boarding &amp; TEVETA Skills Bursary Schedules (iCDFMIS · 20%)</span>
          </h3>
          <p className="text-xs text-mu mt-0.5">
            <strong>Zero-Cash Policy:</strong> Tuition, boarding &amp; user fees are paid by Direct Bank EFT strictly to public boarding schools, TEVETA institutes, or ZNS — zero cash is issued to learners or parents.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
          {(['ALL', 'Primary Bursary', 'Secondary Boarding Bursary', 'Skills Development Bursary'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStreamFilter(tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                streamFilter === tab ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
              }`}
            >
              {tab === 'ALL' ? 'All Bursaries' : tab.replace(' Bursary', '')}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search learner, NRC/ID, or school/institute..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-bo rounded-xl"
              />
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono tabular-nums font-bold text-forest">
                Schedule Total: {zmw(totalFees)}
              </span>
              <button
                type="button"
                onClick={() => {
                  const csv = exportIcdfmisCsv(
                    ['Stream', 'Learner', 'ID/NRC', 'Institution', 'Constituency', 'Term', 'Tuition ZMW', 'Boarding/Tools ZMW', 'Status'],
                    filtered.map((s) => [
                      s.stream,
                      s.learnerName,
                      s.nrcOrStudentId,
                      s.institution,
                      s.constituency,
                      s.academicTerm,
                      s.tuitionFee,
                      s.boardingOrToolsFee,
                      s.status,
                    ])
                  );
                  downloadCsv(`icdfmis-bursary-schedule-${constScope || 'national'}.csv`, csv);
                }}
                className="bg-white hover:bg-slate-50 border border-bo text-ink text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Schedule</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                  <th className="p-2.5">Learner &amp; Stream</th>
                  <th className="p-2.5">Institution &amp; Term</th>
                  <th className="p-2.5 text-right">Tuition + Boarding/Tools</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-bo/60">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="p-2.5">
                      <div className="font-bold text-ink">{s.learnerName}</div>
                      <div className="text-[11px] text-mu flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>{s.stream} · <span className="font-mono">{s.nrcOrStudentId}</span></span>
                        {(() => {
                          const linkedAppId = s.id.startsWith('BUR-APP-') ? s.id.replace(/^BUR-/, '') : s.id;
                          return (
                            <QrTrackingModalTrigger
                              refId={linkedAppId}
                              trackingCode={getRecordTrackingCode(linkedAppId)}
                              kindLabel="Bursary Schedule"
                              title={`${s.learnerName} — ${s.institution}`}
                              constituency={s.constituency}
                              status={s.status}
                              stageLabel={s.status}
                              submittedDate={s.academicTerm}
                              onOpenLiveDashboard={onOpenLiveDashboard}
                            />
                          );
                        })()}
                      </div>
                    </td>
                    <td className="p-2.5">
                      <div className="font-medium text-ink">{s.institution}</div>
                      <div className="text-[11px] text-mu">{s.constituency} · {s.academicTerm}</div>
                    </td>
                    <td className="p-2.5 text-right font-mono tabular-nums">
                      <div className="font-bold text-ink">{zmw(s.tuitionFee + s.boardingOrToolsFee)}</div>
                      <div className="text-[10px] text-mu">
                        {zmw(s.tuitionFee)} + {zmw(s.boardingOrToolsFee)}
                      </div>
                    </td>
                    <td className="p-2.5">
                      <span
                        className={`text-[11px] font-semibold ${
                          s.status === 'School Paid' || s.status === 'Completed'
                            ? 'text-emerald-700'
                            : s.status === 'Voucher Queued'
                              ? 'text-indigo-700'
                              : s.status === 'Deferred / Rejected'
                                ? 'text-red-700'
                                : 'text-amber-700'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                      {s.status !== 'Completed' && (() => {
                        if (s.id.startsWith('BUR-APP-')) {
                          const linkedAppId = s.id.replace(/^BUR-/, '');
                          if (s.status === 'Voucher Queued' && onOpenCashbook) {
                            return (
                              <button
                                type="button"
                                onClick={() => onOpenCashbook(`PV-${linkedAppId}`)}
                                className="bg-indigo-700 hover:bg-indigo-800 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                              >
                                Pay School in Cashbook →
                              </button>
                            );
                          }
                          if (onReviewLinkedItem) {
                            return (
                              <button
                                type="button"
                                onClick={() => onReviewLinkedItem(linkedAppId, 'Application')}
                                className="bg-forest hover:bg-leaf text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                              >
                                {s.status === 'Deferred / Rejected'
                                  ? 'Re-Open Bursary Review →'
                                  : s.status === 'School Paid'
                                    ? 'Verify Term / Receipts →'
                                    : 'Review & Verify Bursary →'}
                              </button>
                            );
                          }
                        }

                        if (onReviewModuleRecord) {
                          if (s.status === 'Voucher Queued' && onOpenCashbook) {
                            return (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onReviewModuleRecord({ kind: 'bursary', data: s })}
                                  className="bg-forest hover:bg-leaf text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  Verify EFT Paid →
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenCashbook()}
                                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-bold px-2 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  Cashbook →
                                </button>
                              </>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => onReviewModuleRecord({ kind: 'bursary', data: s })}
                              className="bg-forest hover:bg-leaf text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              {s.status === 'Deferred / Rejected'
                                ? 'Re-Open Review →'
                                : s.status === 'WDC Shortlisted'
                                  ? 'Review & CDFC Approve →'
                                  : s.status === 'CDFC Approved'
                                    ? 'Review & Queue Cashbook →'
                                    : 'Verify Term Completed →'}
                            </button>
                          );
                        }

                        return (
                          <button
                            type="button"
                            onClick={() => handleAdvanceStatus(s)}
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            {s.status === 'WDC Shortlisted'
                              ? 'CDFC Approve'
                              : s.status === 'CDFC Approved'
                                ? 'Mark School Paid'
                                : 'Confirm Term Completed'}
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => onDeleteSchedule(s.id)}
                        aria-label={`Delete bursary ${s.learnerName}`}
                        className="text-red-600 hover:bg-red-50 p-1 rounded-lg cursor-pointer inline-flex items-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3">
          <h4 className="font-serif font-bold text-sm text-ink border-b border-bo pb-2">
            Add Learner to Bursary Schedule
          </h4>
          <div>
            <label className="block text-[11px] font-semibold text-mu mb-1">Bursary Stream</label>
            <select
              value={stream}
              onChange={(e) => setStream(e.target.value as IcdfmisBursaryScheduleRecord['stream'])}
              className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
            >
              <option value="Primary Bursary">Primary Bursary (Vulnerable / Boarding)</option>
              <option value="Secondary Boarding Bursary">Secondary Boarding Bursary</option>
              <option value="Skills Development Bursary">Skills Development Bursary (TEVETA)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Learner Full Name *</label>
              <input
                type="text"
                required
                value={learnerName}
                onChange={(e) => setLearnerName(e.target.value)}
                placeholder="e.g. Chileshe Mumba"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">NRC / Exam ID</label>
              <input
                type="text"
                value={nrcOrStudentId}
                onChange={(e) => setNrcOrStudentId(e.target.value)}
                placeholder="123456/10/1"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2 font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-mu mb-1">School / TEVETA Institution *</label>
            <input
              type="text"
              required
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="e.g. Nortec Technical College"
              className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Constituency</label>
              <select
                value={constScope || constituency}
                disabled={!!constScope}
                onChange={(e) => setConstituency(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2 disabled:opacity-70"
              >
                {constituencies.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Academic Term</label>
              <input
                type="text"
                value={academicTerm}
                onChange={(e) => setAcademicTerm(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Tuition Fee (ZMW)</label>
              <input
                type="number"
                min={0}
                value={tuitionFee}
                onChange={(e) => setTuitionFee(e.target.value)}
                placeholder="4500"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Boarding / Tools (ZMW)</label>
              <input
                type="number"
                min={0}
                value={boardingOrToolsFee}
                onChange={(e) => setBoardingOrToolsFee(e.target.value)}
                placeholder="2200"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-mu mb-1">Ward Name</label>
            <input
              type="text"
              value={wardName}
              onChange={(e) => setWardName(e.target.value)}
              placeholder="Central Ward"
              className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold text-xs py-2.5 rounded-xl cursor-pointer"
          >
            {saving ? 'Saving Learner...' : 'Add to Bursary Schedule'}
          </button>
        </form>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. GRZ iCDFMIS GOVERNANCE WORKFLOW (WDC -> CDFC -> LA ADMIN -> PLGO -> FINANCE)
// ─────────────────────────────────────────────────────────────────────────────

interface ProcessWorkflowProps {
  constScope: string | null;
  constituencies: ConstituencyInfo[];
  workflows: IcdfmisProcessWorkflowRecord[];
  currentUserName: string;
  onSaveWorkflow: (record: IcdfmisProcessWorkflowRecord) => Promise<void>;
  onDeleteWorkflow: (id: string) => Promise<void>;
  onReviewLinkedItem?: (
    targetId: string,
    preferredKind?: 'Application' | 'Request' | 'Tender'
  ) => void;
  onReviewModuleRecord?: (record: ReviewableIcdfmisModuleRecord) => void;
  onOpenLiveDashboard?: (codeOrId: string) => void;
}

const PROCESS_TIERS: IcdfmisProcessWorkflowRecord['currentTier'][] = [
  'WDC Menu',
  'CDFC Menu',
  'LA Admin Menu',
  'PLGO Menu',
  'Finance Menu',
];

export const IcdfmisProcessWorkflowPanel: React.FC<ProcessWorkflowProps> = ({
  constScope,
  constituencies,
  workflows,
  currentUserName,
  onSaveWorkflow,
  onDeleteWorkflow,
  onReviewLinkedItem,
  onReviewModuleRecord,
  onOpenLiveDashboard,
}) => {
  const [tierFilter, setTierFilter] = useState('ALL');
  const [streamFilter, setStreamFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Quick Data Entry Track Form
  const [refId, setRefId] = useState('');
  const [title, setTitle] = useState('');
  const [stream, setStream] = useState<IcdfmisProcessWorkflowRecord['stream']>('Projects');
  const [constituency, setConstituency] = useState(constScope || constituencies[0]?.name || 'Lusaka Central');
  const [wardName, setWardName] = useState('');
  const [tier, setTier] = useState<IcdfmisProcessWorkflowRecord['currentTier']>('WDC Menu');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const tierCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of PROCESS_TIERS) map[t] = 0;
    for (const w of workflows) map[w.currentTier] = (map[w.currentTier] || 0) + 1;
    return map;
  }, [workflows]);

  const filtered = useMemo(() => {
    const q = search.trim();
    return workflows.filter((w) => {
      if (tierFilter !== 'ALL' && w.currentTier !== tierFilter) return false;
      if (streamFilter !== 'ALL' && w.stream !== streamFilter) return false;
      if (q) {
        return matchesRecordSearch(q, {
          id: w.referenceId || w.id,
          trackingCode: getRecordTrackingCode(w.referenceId || w.id),
          extraIds: [w.id, w.referenceId],
          textFields: [w.title, w.constituency, w.district, w.dataEntryOfficer, w.wardName],
        });
      }
      return true;
    });
  }, [workflows, tierFilter, streamFilter, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const targetConst = constScope || constituency;
      const found = constituencies.find((c) => c.name === targetConst);
      const tierIdx = PROCESS_TIERS.indexOf(tier);
      const rec: IcdfmisProcessWorkflowRecord = {
        id: `WFL-${Date.now().toString(36).toUpperCase()}`,
        referenceId: refId.trim() || `TRK-${Date.now().toString().slice(-4)}`,
        title: title.trim(),
        stream,
        constituency: targetConst,
        district: inferDistrictForConstituency(targetConst, found?.province || 'Lusaka'),
        wardName: wardName.trim() || `${targetConst} Ward 1`,
        currentTier: tier,
        progressPct: Math.min(100, (tierIdx + 1) * 20),
        dataEntryOfficer: currentUserName || 'CDF Data Entry Staff',
        remarks: remarks.trim() || `Captured in ${tier}`,
        lastActionDate: new Date().toISOString().split('T')[0],
      };
      await onSaveWorkflow(rec);
      setRefId('');
      setTitle('');
      setWardName('');
      setRemarks('');
    } finally {
      setSaving(false);
    }
  };

  const handleAdvanceTier = async (w: IcdfmisProcessWorkflowRecord) => {
    const idx = PROCESS_TIERS.indexOf(w.currentTier);
    const nextIdx = Math.min(idx + 1, PROCESS_TIERS.length - 1);
    const nextTier = PROCESS_TIERS[nextIdx];
    await onSaveWorkflow({
      ...w,
      currentTier: nextTier,
      progressPct: Math.min(100, (nextIdx + 1) * 20),
      lastActionDate: new Date().toISOString().split('T')[0],
    });
  };

  return (
    <div className="space-y-6" data-testid="icdfmis-workflow-panel">
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm">
        <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
          <Layers className="w-4 h-4 text-emerald-700" />
          <span>CDF Governance Workflow &amp; Data Entry Track (WDC · CDFC · LA · PLGO · Finance)</span>
        </h3>
        <p className="text-xs text-mu mt-0.5">
          Mirrors GRZ iCDFMIS role queues across WDC Menu, CDFC Menu, LA Admin Menu, PLGO Ratification, and Finance Menu across all 6 CDF application streams.
        </p>
      </div>

      {/* 5 Statutory Menu Tier Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {PROCESS_TIERS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTierFilter((prev) => (prev === t ? 'ALL' : t))}
            className={`text-left border rounded-xl p-3.5 cursor-pointer transition-colors ${
              tierFilter === t ? 'bg-emerald-50 border-emerald-400' : 'bg-white border-bo hover:border-emerald-300'
            }`}
          >
            <span className="block text-[11px] font-semibold text-mu">{t}</span>
            <strong className="text-xl font-mono tabular-nums font-bold text-ink">{tierCounts[t] || 0}</strong>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search file ref, district, officer or title..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-bo rounded-xl"
              />
            </div>
            <select
              value={streamFilter}
              onChange={(e) => setStreamFilter(e.target.value)}
              aria-label="Filter workflow stream"
              className="text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-1.5"
            >
              <option value="ALL">All 6 Streams</option>
              <option value="Projects">Projects</option>
              <option value="Grants">Grants</option>
              <option value="Empowerment Loans">Empowerment Loans</option>
              <option value="Primary Bursary">Primary Bursary</option>
              <option value="Secondary Bursary">Secondary Bursary</option>
              <option value="Skills Bursary">Skills Bursary</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                  <th className="p-2.5">Submission &amp; Stream</th>
                  <th className="p-2.5">Ward / District</th>
                  <th className="p-2.5">Current Tier &amp; Officer</th>
                  <th className="p-2.5 text-right">Progress</th>
                  <th className="p-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-bo/60">
                {filtered.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/70">
                    <td className="p-2.5">
                      <div className="font-bold text-ink">{w.title}</div>
                      <div className="text-[11px] text-mu flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span className="font-mono">{w.referenceId}</span>
                        <span>· {w.stream}</span>
                        <QrTrackingModalTrigger
                          refId={w.referenceId || w.id}
                          trackingCode={getRecordTrackingCode(w.referenceId || w.id)}
                          kindLabel={w.stream}
                          title={w.title}
                          constituency={w.constituency}
                          status={w.currentTier}
                          stageLabel={`${w.currentTier} (${w.progressPct}%)`}
                          submittedDate={w.lastActionDate}
                          onOpenLiveDashboard={onOpenLiveDashboard}
                        />
                      </div>
                    </td>
                    <td className="p-2.5">
                      <div className="font-medium text-ink">{w.constituency}</div>
                      <div className="text-[11px] text-mu">{w.wardName} · {w.district}</div>
                    </td>
                    <td className="p-2.5">
                      <div className="font-semibold text-forest">{w.currentTier}</div>
                      <div className="text-[11px] text-mu">{w.dataEntryOfficer} · {w.lastActionDate}</div>
                    </td>
                    <td className="p-2.5 text-right font-mono tabular-nums font-bold text-ink">
                      {w.progressPct}%
                    </td>
                    <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                      {w.currentTier !== 'Finance Menu' && (
                        w.id.startsWith('WFL-') && w.referenceId && onReviewLinkedItem ? (
                          <button
                            type="button"
                            onClick={() =>
                              onReviewLinkedItem(
                                w.referenceId,
                                w.stream === 'Projects'
                                  ? w.id.startsWith('WFL-TND-')
                                    ? 'Tender'
                                    : 'Request'
                                  : 'Application'
                              )
                            }
                            className="bg-forest hover:bg-leaf text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Review File →
                          </button>
                        ) : onReviewModuleRecord ? (
                          <button
                            type="button"
                            onClick={() => onReviewModuleRecord({ kind: 'workflow', data: w })}
                            className="bg-forest hover:bg-leaf text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Review &amp; Escalate Tier →
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAdvanceTier(w)}
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                          >
                            Escalate Tier
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteWorkflow(w.id)}
                        aria-label={`Delete workflow ${w.referenceId}`}
                        className="text-red-600 hover:bg-red-50 p-1 rounded-lg cursor-pointer inline-flex items-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3">
          <h4 className="font-serif font-bold text-sm text-ink border-b border-bo pb-2">
            Log Data Entry Track / Tier Action
          </h4>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Stream</label>
              <select
                value={stream}
                onChange={(e) => setStream(e.target.value as IcdfmisProcessWorkflowRecord['stream'])}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2 py-2"
              >
                <option value="Projects">Projects</option>
                <option value="Grants">Grants</option>
                <option value="Empowerment Loans">Empowerment Loans</option>
                <option value="Primary Bursary">Primary Bursary</option>
                <option value="Secondary Bursary">Secondary Bursary</option>
                <option value="Skills Bursary">Skills Bursary</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Active GRZ Tier</label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as IcdfmisProcessWorkflowRecord['currentTier'])}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2 py-2"
              >
                {PROCESS_TIERS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">File / App ID</label>
              <input
                type="text"
                value={refId}
                onChange={(e) => setRefId(e.target.value)}
                placeholder="e.g. P002"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Ward Name</label>
              <input
                type="text"
                value={wardName}
                onChange={(e) => setWardName(e.target.value)}
                placeholder="Ward 1"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-mu mb-1">Constituency</label>
            <select
              value={constScope || constituency}
              disabled={!!constScope}
              onChange={(e) => setConstituency(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2 disabled:opacity-70"
            >
              {constituencies.map((c) => (
                <option key={c.name} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-mu mb-1">Case / Submission Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Chawama Borehole Committee File"
              className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-mu mb-1">Officer Remarks</label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="PLGO circular minute number or WDC review note..."
              className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold text-xs py-2.5 rounded-xl cursor-pointer"
          >
            {saving ? 'Recording...' : 'Record Workflow Progress'}
          </button>
        </form>
      </div>
    </div>
  );
};
