import React, { useMemo, useState } from 'react';
import {
  Application,
  AppraisalRecord,
  CashbookVoucherRecord,
  ContractIpcRecord,
  IcdfmisAppraisalStage,
  IcdfmisCdfAccountType,
  Project,
  ProjectRequest,
  WdcCommittee,
} from '../types';
import { ConstituencyInfo } from '../constituencies';
import {
  GRZ_ICDFMIS_PROVINCES,
  ICDFMIS_APPRAISAL_STAGES,
  ICDFMIS_CDF_PURPOSES,
  ICDFMIS_CONTRACTOR_GRADES,
  inferDistrictForConstituency,
} from '../lib/icdfmisData';
import {
  buildDistrictComplianceTable,
  computeIpcFinancialSummary,
  deriveDisaggregatedSepSummary,
  deriveIcdfmisCashbookAccounts,
  exportIcdfmisCsv,
} from '../lib/icdfmisEngine';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  HardHat,
  Landmark,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';

function triggerCsvDownload(filename: string, csvText: string) {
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
// 1. WDC, DESK/FIELD APPRAISALS & COMMUNITY COMMITTEES
// ─────────────────────────────────────────────────────────────────────────────

interface WdcAppraisalsProps {
  constScope: string | null;
  constituencies: ConstituencyInfo[];
  projects: Project[];
  applications: Application[];
  requests: ProjectRequest[];
  appraisals: AppraisalRecord[];
  committees: WdcCommittee[];
  currentUserName: string;
  zmw: (n: number) => string;
  onSaveAppraisal: (record: AppraisalRecord) => Promise<void>;
  onDeleteAppraisal: (id: string) => Promise<void>;
  onSaveCommittee: (committee: WdcCommittee) => Promise<void>;
  onDeleteCommittee: (id: string) => Promise<void>;
}

export const IcdfmisWdcAppraisalsPanel: React.FC<WdcAppraisalsProps> = ({
  constScope,
  constituencies,
  projects,
  applications,
  requests,
  appraisals,
  committees,
  currentUserName,
  zmw,
  onSaveAppraisal,
  onDeleteAppraisal,
  onSaveCommittee,
  onDeleteCommittee,
}) => {
  const [subMode, setSubMode] = useState<'appraisals' | 'committees'>('appraisals');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Appraisal Form State
  const [targetType, setTargetType] = useState<AppraisalRecord['targetType']>('Project');
  const [targetId, setTargetId] = useState('');
  const [targetTitle, setTargetTitle] = useState('');
  const [component, setComponent] = useState<AppraisalRecord['component']>('Community Projects');
  const [appConstituency, setAppConstituency] = useState(constScope || constituencies[0]?.name || 'Lusaka Central');
  const [wardName, setWardName] = useState('');
  const [appraisalType, setAppraisalType] = useState<AppraisalRecord['appraisalType']>('Desk Appraisal');
  const [stage, setStage] = useState<IcdfmisAppraisalStage>('Desk Appraisal');
  const [roleLevel, setRoleLevel] = useState<AppraisalRecord['roleLevel']>('CDFC');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [docsVerified, setDocsVerified] = useState(true);
  const [siteVerified, setSiteVerified] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [savingAppraisal, setSavingAppraisal] = useState(false);

  // Committee Form State
  const [wdcConst, setWdcConst] = useState(constScope || constituencies[0]?.name || 'Lusaka Central');
  const matchedConstObj = useMemo(
    () => constituencies.find((c) => c.name === wdcConst),
    [constituencies, wdcConst]
  );
  const [wdcProvince, setWdcProvince] = useState(matchedConstObj?.province || 'Lusaka');
  const availableDistricts = useMemo(
    () => GRZ_ICDFMIS_PROVINCES.find((p) => p.name.toLowerCase() === wdcProvince.toLowerCase())?.districts || GRZ_ICDFMIS_PROVINCES[0].districts,
    [wdcProvince]
  );
  const [wdcDistrict, setWdcDistrict] = useState(() =>
    inferDistrictForConstituency(wdcConst, matchedConstObj?.province || 'Lusaka')
  );
  const [wdcWard, setWdcWard] = useState('');
  const [wdcZone, setWdcZone] = useState('Zone 1');
  const [wdcChair, setWdcChair] = useState('');
  const [wdcPhone, setWdcPhone] = useState('');
  const [wdcSec, setWdcSec] = useState('');
  const [wdcMembers, setWdcMembers] = useState('12');
  const [wdcGroups, setWdcGroups] = useState('25');
  const [wdcStatus, setWdcStatus] = useState<WdcCommittee['status']>('Active');
  const [savingCommittee, setSavingCommittee] = useState(false);

  const stageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of ICDFMIS_APPRAISAL_STAGES) map[s] = 0;
    for (const a of appraisals) map[a.stage] = (map[a.stage] || 0) + 1;
    return map;
  }, [appraisals]);

  const filteredAppraisals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appraisals.filter((a) => {
      if (stageFilter !== 'ALL' && a.stage !== stageFilter) return false;
      if (q && !`${a.targetTitle} ${a.constituency} ${a.wardName} ${a.component} ${a.remarks}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [appraisals, stageFilter, searchQuery]);

  const filteredCommittees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return committees.filter((c) => {
      if (q && !`${c.wardName} ${c.constituency} ${c.district} ${c.chairpersonName}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [committees, searchQuery]);

  const handleSelectLinkedRecord = (selectedId: string) => {
    setTargetId(selectedId);
    if (targetType === 'Project') {
      const p = projects.find((x) => x.id === selectedId);
      if (p) {
        setTargetTitle(p.name);
        setAppConstituency(constScope || p.constituency);
        setEstimatedCost(String(p.budget));
        setComponent('Community Projects');
      }
    } else if (targetType === 'Application') {
      const a = applications.find((x) => x.id === selectedId);
      if (a) {
        setTargetTitle(`${a.applicantName} (${a.category})`);
        setAppConstituency(constScope || a.constituency);
        setEstimatedCost(a.amount || '0');
        setComponent(
          a.category === 'Bursary'
            ? (a.levelOfStudy || '').toLowerCase().includes('skill')
              ? 'Skills Development Bursaries'
              : 'Secondary School Bursaries'
            : a.category === 'Empowerment Loan'
              ? 'Empowerment Loans'
              : a.category === 'Agricultural Support'
                ? 'Agricultural Support'
                : 'Empowerment Grants'
        );
      }
    } else {
      const r = requests.find((x) => x.id === selectedId);
      if (r) {
        setTargetTitle(r.name);
        setAppConstituency(constScope || r.constituency);
        setEstimatedCost(String(r.cost).replace(/[^0-9.]/g, '') || '0');
        setComponent('Community Projects');
      }
    }
  };

  const handleSubmitAppraisal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTitle.trim() || !wardName.trim()) return;
    setSavingAppraisal(true);
    try {
      const rec: AppraisalRecord = {
        id: `APR-${Date.now().toString(36).toUpperCase()}`,
        targetType,
        targetId: targetId.trim() || `REF-${Date.now().toString().slice(-4)}`,
        targetTitle: targetTitle.trim(),
        component,
        constituency: constScope || appConstituency,
        wardName: wardName.trim(),
        stage,
        appraisalType,
        appraisedBy: currentUserName || 'CDFC Appraisal Officer',
        roleLevel,
        docsVerified,
        siteVerified,
        estimatedCost: Number(estimatedCost) || 0,
        remarks: remarks.trim() || 'Appraisal completed in accordance with GRZ CDF guidelines.',
        date: new Date().toISOString().split('T')[0],
      };
      await onSaveAppraisal(rec);
      setTargetTitle('');
      setTargetId('');
      setWardName('');
      setEstimatedCost('');
      setRemarks('');
    } finally {
      setSavingAppraisal(false);
    }
  };

  const handleAdvanceStage = async (rec: AppraisalRecord, nextStage: IcdfmisAppraisalStage) => {
    const updated: AppraisalRecord = {
      ...rec,
      stage: nextStage,
      siteVerified: nextStage === 'Field Appraisal' || nextStage === 'CDFC Approved' || nextStage === 'PLGO Ratified' || nextStage === 'Disbursed' ? true : rec.siteVerified,
      roleLevel: nextStage === 'PLGO Ratified' || nextStage === 'Disbursed' ? 'PLGO' : nextStage === 'CDFC Approved' ? 'CDFC' : rec.roleLevel,
      date: new Date().toISOString().split('T')[0],
    };
    await onSaveAppraisal(updated);
  };

  const handleSubmitCommittee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wdcWard.trim() || !wdcChair.trim()) return;
    setSavingCommittee(true);
    try {
      const item: WdcCommittee = {
        id: `WDC-${Date.now().toString(36).toUpperCase()}`,
        province: wdcProvince,
        district: wdcDistrict,
        constituency: constScope || wdcConst,
        wardName: wdcWard.trim(),
        zoneName: wdcZone.trim() || 'Zone 1',
        chairpersonName: wdcChair.trim(),
        chairpersonPhone: wdcPhone.trim() || '260970000000',
        secretaryName: wdcSec.trim() || 'Pending Appointment',
        memberCount: Math.max(1, Number(wdcMembers) || 10),
        activeGroupMembers: Math.max(0, Number(wdcGroups) || 0),
        status: wdcStatus,
        lastSittingDate: new Date().toISOString().split('T')[0],
      };
      await onSaveCommittee(item);
      setWdcWard('');
      setWdcChair('');
      setWdcPhone('');
      setWdcSec('');
    } finally {
      setSavingCommittee(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="icdfmis-wdc-panel">
      {/* Header & Sub-Mode Toggle */}
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-emerald-700" />
            <span>WDC Intake, Desk &amp; Field Appraisal Pipeline (iCDFMIS)</span>
          </h3>
          <p className="text-xs text-mu mt-0.5">
            Track Ward Development Committee (WDC) submissions through Desk Appraisal, Engineers &amp; Grant Field Appraisal, CDFC approval, and PLGO ratification.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setSubMode('appraisals')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subMode === 'appraisals' ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
            }`}
          >
            Appraisal Queue ({appraisals.length})
          </button>
          <button
            type="button"
            onClick={() => setSubMode('committees')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subMode === 'committees' ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
            }`}
          >
            WDC &amp; Committees ({committees.length})
          </button>
        </div>
      </div>

      {/* Pipeline Stage Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {ICDFMIS_APPRAISAL_STAGES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => {
              setSubMode('appraisals');
              setStageFilter((prev) => (prev === st ? 'ALL' : st));
            }}
            className={`text-left border rounded-xl p-3 transition-colors cursor-pointer ${
              stageFilter === st
                ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                : 'bg-white border-bo hover:border-emerald-300'
            }`}
          >
            <span className="block text-[10px] font-semibold text-mu truncate">{st}</span>
            <strong className="text-lg font-mono tabular-nums font-bold text-ink">
              {stageCounts[st] || 0}
            </strong>
          </button>
        ))}
      </div>

      {subMode === 'appraisals' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Appraisals Queue Table */}
          <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bo pb-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search project, ward, applicant or remarks..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-bo rounded-xl focus:bg-white focus:outline-none focus:border-forest"
                />
              </div>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                aria-label="Filter appraisal stage"
                className="text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2 focus:outline-none focus:border-forest"
              >
                <option value="ALL">All Appraisal Stages</option>
                {ICDFMIS_APPRAISAL_STAGES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {filteredAppraisals.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                      <th className="p-2.5">Target &amp; Ward</th>
                      <th className="p-2.5">Component &amp; Type</th>
                      <th className="p-2.5">Verification</th>
                      <th className="p-2.5 text-right">Est. Cost</th>
                      <th className="p-2.5">Stage</th>
                      <th className="p-2.5 text-right">Advance / Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-bo/60">
                    {filteredAppraisals.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="p-2.5">
                          <div className="font-bold text-ink">{a.targetTitle}</div>
                          <div className="text-[11px] text-mu">
                            {a.constituency} · {a.wardName} · {a.targetId}
                          </div>
                        </td>
                        <td className="p-2.5">
                          <div className="font-medium text-ink">{a.component}</div>
                          <div className="text-[11px] text-mu">
                            {a.appraisalType} ({a.roleLevel})
                          </div>
                        </td>
                        <td className="p-2.5 text-[11px] text-mu">
                          <div>{a.docsVerified ? '✓ Desk Docs' : '○ Pending Docs'}</div>
                          <div>{a.siteVerified ? '✓ Field Site' : '○ Pending Site'}</div>
                        </td>
                        <td className="p-2.5 text-right font-mono tabular-nums font-semibold text-ink">
                          {zmw(a.estimatedCost)}
                        </td>
                        <td className="p-2.5">
                          <span className="text-[11px] font-semibold text-forest">{a.stage}</span>
                        </td>
                        <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                          {a.stage !== 'Disbursed' && a.stage !== 'Deferred / Rejected' && (
                            <button
                              type="button"
                              onClick={() => {
                                const idx = ICDFMIS_APPRAISAL_STAGES.indexOf(a.stage);
                                const next = ICDFMIS_APPRAISAL_STAGES[Math.min(idx + 1, 5)];
                                handleAdvanceStage(a, next);
                              }}
                              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Advance Stage
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteAppraisal(a.id)}
                            aria-label={`Delete appraisal ${a.targetTitle}`}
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
            ) : (
              <p className="text-xs text-mu italic py-6 text-center">No appraisal records match your filter.</p>
            )}
          </div>

          {/* Log New Desk / Field Appraisal Form */}
          <form
            onSubmit={handleSubmitAppraisal}
            className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3"
          >
            <h4 className="font-serif font-bold text-sm text-ink border-b border-bo pb-2 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-700" />
              <span>Log Desk / Field Appraisal</span>
            </h4>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Record Type</label>
                <select
                  value={targetType}
                  onChange={(e) => {
                    setTargetType(e.target.value as AppraisalRecord['targetType']);
                    setTargetId('');
                  }}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
                >
                  <option value="Project">Project</option>
                  <option value="Application">Support Application</option>
                  <option value="Request">Citizen Request</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Link Existing Item</label>
                <select
                  value={targetId}
                  onChange={(e) => handleSelectLinkedRecord(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
                >
                  <option value="">Manual entry...</option>
                  {targetType === 'Project' &&
                    projects.slice(0, 40).map((p) => (
                      <option key={p.id} value={p.id}>{p.id} · {p.name}</option>
                    ))}
                  {targetType === 'Application' &&
                    applications.slice(0, 40).map((a) => (
                      <option key={a.id} value={a.id}>{a.id} · {a.applicantName}</option>
                    ))}
                  {targetType === 'Request' &&
                    requests.slice(0, 40).map((r) => (
                      <option key={r.id} value={r.id}>{r.id} · {r.name}</option>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Project / Applicant Title *</label>
              <input
                type="text"
                required
                value={targetTitle}
                onChange={(e) => setTargetTitle(e.target.value)}
                placeholder="e.g. Chawama Clinic Maternity Wing"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2 focus:bg-white focus:outline-none focus:border-forest"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Constituency *</label>
                <select
                  value={constScope || appConstituency}
                  disabled={!!constScope}
                  onChange={(e) => setAppConstituency(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2 disabled:opacity-70"
                >
                  {constituencies.map((c) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Ward Name *</label>
                <input
                  type="text"
                  required
                  value={wardName}
                  onChange={(e) => setWardName(e.target.value)}
                  placeholder="e.g. Nkoloma Ward"
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2 focus:bg-white focus:outline-none focus:border-forest"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Appraisal Type</label>
                <select
                  value={appraisalType}
                  onChange={(e) => setAppraisalType(e.target.value as AppraisalRecord['appraisalType'])}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
                >
                  <option value="Desk Appraisal">Desk Appraisal</option>
                  <option value="Engineers Field Appraisal">Engineers Field Appraisal</option>
                  <option value="Grant Field Appraisal">Grant Field Appraisal</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Committee Tier</label>
                <select
                  value={roleLevel}
                  onChange={(e) => setRoleLevel(e.target.value as AppraisalRecord['roleLevel'])}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
                >
                  <option value="WDC">WDC</option>
                  <option value="CDFC">CDFC</option>
                  <option value="LA Technical">LA Technical</option>
                  <option value="PLGO">PLGO</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Stage Outcome</label>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as IcdfmisAppraisalStage)}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
                >
                  {ICDFMIS_APPRAISAL_STAGES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Estimated Cost (ZMW)</label>
                <input
                  type="number"
                  min={0}
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  placeholder="e.g. 250000"
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs pt-1">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={docsVerified}
                  onChange={(e) => setDocsVerified(e.target.checked)}
                  className="accent-emerald-700"
                />
                <span>NRC &amp; Quotes Verified</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={siteVerified}
                  onChange={(e) => setSiteVerified(e.target.checked)}
                  className="accent-emerald-700"
                />
                <span>Physical Site Checked</span>
              </label>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Technical Remarks</label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="BOQ feasibility, WDC resolution minutes ref, or site inspection findings..."
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2 focus:bg-white focus:outline-none focus:border-forest"
              />
            </div>

            <button
              type="submit"
              disabled={savingAppraisal}
              className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold text-xs py-2.5 rounded-xl cursor-pointer transition-colors"
            >
              {savingAppraisal ? 'Saving Appraisal...' : 'Record Appraisal Decision'}
            </button>
          </form>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* WDC & Community Committee Directory */}
          <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
              <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-700" />
                <span>Ward Development Committees &amp; Community Groups</span>
              </h4>
              <div className="relative min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ward, district or chairperson..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-bo rounded-xl"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                    <th className="p-2.5">Ward &amp; Zone</th>
                    <th className="p-2.5">District / Constituency</th>
                    <th className="p-2.5">Chairperson &amp; Secretary</th>
                    <th className="p-2.5 text-right">Members / Groups</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bo/60">
                  {filteredCommittees.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="p-2.5">
                        <div className="font-bold text-ink">{c.wardName}</div>
                        <div className="text-[11px] text-mu">{c.zoneName || 'Zone 1'}</div>
                      </td>
                      <td className="p-2.5">
                        <div className="font-medium text-ink">{c.constituency}</div>
                        <div className="text-[11px] text-mu">{c.district} · {c.province}</div>
                      </td>
                      <td className="p-2.5">
                        <div className="font-medium text-ink">{c.chairpersonName}</div>
                        <div className="text-[11px] text-mu">Sec: {c.secretaryName} · {c.chairpersonPhone}</div>
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums">
                        <div className="font-bold text-ink">{c.memberCount} WDC</div>
                        <div className="text-[11px] text-mu">{c.activeGroupMembers} group mbrs</div>
                      </td>
                      <td className="p-2.5">
                        <span className={`text-[11px] font-semibold ${c.status === 'Active' ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteCommittee(c.id)}
                          aria-label={`Remove committee ${c.wardName}`}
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

          {/* Register New WDC / Community Committee Form */}
          <form
            onSubmit={handleSubmitCommittee}
            className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3"
          >
            <h4 className="font-serif font-bold text-sm text-ink border-b border-bo pb-2">
              Register WDC / Community Committee
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Province</label>
                <select
                  value={wdcProvince}
                  onChange={(e) => {
                    const nextProv = e.target.value;
                    setWdcProvince(nextProv);
                    const firstDist = GRZ_ICDFMIS_PROVINCES.find((p) => p.name === nextProv)?.districts[0]?.name || '';
                    setWdcDistrict(firstDist);
                  }}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
                >
                  {GRZ_ICDFMIS_PROVINCES.map((p) => (
                    <option key={p.code} value={p.name}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">GRZ District</label>
                <select
                  value={wdcDistrict}
                  onChange={(e) => setWdcDistrict(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
                >
                  {availableDistricts.map((d) => (
                    <option key={d.code} value={d.name}>{d.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Constituency *</label>
              <select
                value={constScope || wdcConst}
                disabled={!!constScope}
                onChange={(e) => {
                  setWdcConst(e.target.value);
                  const found = constituencies.find((c) => c.name === e.target.value);
                  if (found) {
                    setWdcProvince(found.province);
                    setWdcDistrict(inferDistrictForConstituency(found.name, found.province));
                  }
                }}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2 disabled:opacity-70"
              >
                {constituencies.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Ward Name *</label>
                <input
                  type="text"
                  required
                  value={wdcWard}
                  onChange={(e) => setWdcWard(e.target.value)}
                  placeholder="e.g. Kapwepwe Ward"
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Zone</label>
                <input
                  type="text"
                  value={wdcZone}
                  onChange={(e) => setWdcZone(e.target.value)}
                  placeholder="Zone 1"
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">WDC Chairperson Name *</label>
              <input
                type="text"
                required
                value={wdcChair}
                onChange={(e) => setWdcChair(e.target.value)}
                placeholder="Full Name"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Phone (260...)</label>
                <input
                  type="text"
                  value={wdcPhone}
                  onChange={(e) => setWdcPhone(e.target.value)}
                  placeholder="260977123456"
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Secretary</label>
                <input
                  type="text"
                  value={wdcSec}
                  onChange={(e) => setWdcSec(e.target.value)}
                  placeholder="Secretary Name"
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">WDC Size</label>
                <input
                  type="number"
                  min={1}
                  value={wdcMembers}
                  onChange={(e) => setWdcMembers(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Group Mbrs</label>
                <input
                  type="number"
                  min={0}
                  value={wdcGroups}
                  onChange={(e) => setWdcGroups(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Status</label>
                <select
                  value={wdcStatus}
                  onChange={(e) => setWdcStatus(e.target.value as WdcCommittee['status'])}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2 py-2"
                >
                  <option value="Active">Active</option>
                  <option value="Pending Reconstitution">Pending</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={savingCommittee}
              className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold text-xs py-2.5 rounded-xl cursor-pointer transition-colors"
            >
              {savingCommittee ? 'Saving Committee...' : 'Save WDC Committee'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. PROJECT MANAGEMENT: CONTRACTS, NCC GRADING & IPC TRACKING
// ─────────────────────────────────────────────────────────────────────────────

interface ContractsIpcProps {
  constScope: string | null;
  projects: Project[];
  contracts: ContractIpcRecord[];
  zmw: (n: number) => string;
  onSaveContract: (record: ContractIpcRecord) => Promise<void>;
  onDeleteContract: (id: string) => Promise<void>;
}

export const IcdfmisContractsIpcPanel: React.FC<ContractsIpcProps> = ({
  constScope,
  projects,
  contracts,
  zmw,
  onSaveContract,
  onDeleteContract,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const [contractorName, setContractorName] = useState(projects[0]?.contractor || '');
  const [contractorGrade, setContractorGrade] = useState<ContractIpcRecord['contractorGrade']>('NCC Grade 4');
  const [contractType, setContractType] = useState<ContractIpcRecord['contractType']>('Works');
  const [contractSum, setContractSum] = useState(String(projects[0]?.budget || ''));
  const [variationAmount, setVariationAmount] = useState('0');
  const [ipcNumber, setIpcNumber] = useState('IPC-01');
  const [ipcCertifiedGross, setIpcCertifiedGross] = useState('');
  const [retentionPct, setRetentionPct] = useState('10');
  const [ipcStatus, setIpcStatus] = useState<ContractIpcRecord['ipcStatus']>('Engineer Certified');
  const [completionDate, setCompletionDate] = useState('2026-12-15');
  const [saving, setSaving] = useState(false);

  const summary = useMemo(() => computeIpcFinancialSummary(contracts), [contracts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contracts.filter((c) => {
      if (statusFilter !== 'ALL' && c.ipcStatus !== statusFilter) return false;
      if (q && !`${c.projectName} ${c.contractorName} ${c.constituency} ${c.ipcNumber}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [contracts, search, statusFilter]);

  const handleProjectSelect = (id: string) => {
    setProjectId(id);
    const p = projects.find((x) => x.id === id);
    if (p) {
      setContractorName(p.contractor || '');
      setContractSum(String(p.budget));
      setIpcCertifiedGross(String(p.spent));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = projects.find((x) => x.id === projectId);
    if (!contractorName.trim() || !ipcNumber.trim()) return;
    setSaving(true);
    try {
      const rec: ContractIpcRecord = {
        id: `CTR-${Date.now().toString(36).toUpperCase()}`,
        projectId: p?.id || projectId || 'CUSTOM',
        projectName: p?.name || 'Constituency Civil Contract',
        constituency: constScope || p?.constituency || 'Lusaka Central',
        contractorName: contractorName.trim(),
        contractorGrade,
        contractType,
        contractSum: Number(contractSum) || 0,
        variationAmount: Number(variationAmount) || 0,
        ipcNumber: ipcNumber.trim(),
        ipcCertifiedGross: Number(ipcCertifiedGross) || 0,
        retentionPct: Math.min(25, Math.max(0, Number(retentionPct) || 10)),
        ipcStatus,
        completionDate,
        updatedAt: new Date().toISOString().split('T')[0],
      };
      await onSaveContract(rec);
      setVariationAmount('0');
      setIpcCertifiedGross('');
    } finally {
      setSaving(false);
    }
  };

  const handleAdvanceIpc = async (c: ContractIpcRecord) => {
    const order: ContractIpcRecord['ipcStatus'][] = ['Draft', 'Engineer Certified', 'LA Verified', 'Paid'];
    const idx = order.indexOf(c.ipcStatus);
    const next = order[Math.min(idx + 1, order.length - 1)];
    await onSaveContract({ ...c, ipcStatus: next, updatedAt: new Date().toISOString().split('T')[0] });
  };

  return (
    <div className="space-y-6" data-testid="icdfmis-contracts-panel">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white border border-bo rounded-xl p-3.5">
          <span className="text-[11px] text-mu block">Adjusted Contract Value</span>
          <strong className="text-base font-mono tabular-nums font-bold text-ink">{zmw(summary.adjustedContractValue)}</strong>
          <span className="text-[10px] text-mu block">Incl. {zmw(summary.totalVariations)} variations</span>
        </div>
        <div className="bg-white border border-bo rounded-xl p-3.5">
          <span className="text-[11px] text-mu block">Certified IPC Gross</span>
          <strong className="text-base font-mono tabular-nums font-bold text-forest">{zmw(summary.totalCertifiedGross)}</strong>
          <span className="text-[10px] text-mu block">{contracts.length} active IPCs</span>
        </div>
        <div className="bg-white border border-bo rounded-xl p-3.5">
          <span className="text-[11px] text-mu block">Statutory Retention Held</span>
          <strong className="text-base font-mono tabular-nums font-bold text-amber-700">{zmw(summary.totalRetentionHeld)}</strong>
          <span className="text-[10px] text-mu block">10% defect liability pool</span>
        </div>
        <div className="bg-white border border-bo rounded-xl p-3.5">
          <span className="text-[11px] text-mu block">Net IPC Payable</span>
          <strong className="text-base font-mono tabular-nums font-bold text-ink">{zmw(summary.totalNetPayable)}</strong>
          <span className="text-[10px] text-mu block">Gross less retention</span>
        </div>
        <div className="bg-white border border-bo rounded-xl p-3.5">
          <span className="text-[11px] text-mu block">IPC Clearance</span>
          <strong className="text-base font-mono tabular-nums font-bold text-emerald-700">{summary.paidCount} Paid · {summary.pendingCount} Open</strong>
          <span className="text-[10px] text-mu block">Engineer → LA Verified → Paid</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bo pb-3">
            <div>
              <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
                <HardHat className="w-4 h-4 text-emerald-700" />
                <span>Contracts, Variations &amp; IPC Tracking</span>
              </h3>
              <p className="text-[11px] text-mu">NCC contractor grading, contract variations, and Interim Payment Certificate certification.</p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search contractor or project..."
                className="text-xs bg-slate-50 border border-bo rounded-xl px-3 py-1.5"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-1.5"
              >
                <option value="ALL">All IPC States</option>
                <option value="Draft">Draft</option>
                <option value="Engineer Certified">Engineer Certified</option>
                <option value="LA Verified">LA Verified</option>
                <option value="Paid">Paid</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                  <th className="p-2.5">Project &amp; Contractor</th>
                  <th className="p-2.5">Type / Grade</th>
                  <th className="p-2.5 text-right">Contract Sum</th>
                  <th className="p-2.5 text-right">IPC Certified (Net)</th>
                  <th className="p-2.5">IPC Status</th>
                  <th className="p-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-bo/60">
                {filtered.map((c) => {
                  const net = Math.max(0, c.ipcCertifiedGross - Math.round((c.ipcCertifiedGross * c.retentionPct) / 100));
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="p-2.5">
                        <div className="font-bold text-ink">{c.projectName}</div>
                        <div className="text-[11px] text-mu">{c.contractorName} · {c.constituency}</div>
                      </td>
                      <td className="p-2.5">
                        <div className="font-medium text-ink">{c.contractType} · {c.ipcNumber}</div>
                        <div className="text-[11px] text-mu">{c.contractorGrade}</div>
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums">
                        <div className="font-semibold text-ink">{zmw(c.contractSum)}</div>
                        {c.variationAmount > 0 && (
                          <div className="text-[10px] text-amber-700">+{zmw(c.variationAmount)} var.</div>
                        )}
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums">
                        <div className="font-bold text-forest">{zmw(net)}</div>
                        <div className="text-[10px] text-mu">{c.retentionPct}% retention</div>
                      </td>
                      <td className="p-2.5">
                        <span className={`text-[11px] font-semibold ${c.ipcStatus === 'Paid' ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {c.ipcStatus}
                        </span>
                      </td>
                      <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                        {c.ipcStatus !== 'Paid' && (
                          <button
                            type="button"
                            onClick={() => handleAdvanceIpc(c)}
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                          >
                            Certify / Pay
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteContract(c.id)}
                          aria-label={`Delete contract ${c.projectName}`}
                          className="text-red-600 hover:bg-red-50 p-1 rounded-lg cursor-pointer inline-flex items-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Issue Contract / IPC Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3">
          <h4 className="font-serif font-bold text-sm text-ink border-b border-bo pb-2">
            Issue Contract / Interim Payment Certificate
          </h4>
          <div>
            <label className="block text-[11px] font-semibold text-mu mb-1">Project *</label>
            <select
              value={projectId}
              onChange={(e) => handleProjectSelect(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
            >
              {projects.slice(0, 80).map((p) => (
                <option key={p.id} value={p.id}>{p.id} · {p.name} ({p.constituency})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-mu mb-1">Contractor Name *</label>
            <input
              type="text"
              required
              value={contractorName}
              onChange={(e) => setContractorName(e.target.value)}
              placeholder="Registered Contractor Ltd"
              className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">NCC Grade</label>
              <select
                value={contractorGrade}
                onChange={(e) => setContractorGrade(e.target.value as ContractIpcRecord['contractorGrade'])}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
              >
                {ICDFMIS_CONTRACTOR_GRADES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Contract Type</label>
              <select
                value={contractType}
                onChange={(e) => setContractType(e.target.value as ContractIpcRecord['contractType'])}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
              >
                <option value="Works">Works</option>
                <option value="Goods">Goods</option>
                <option value="Consultancy">Consultancy</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Contract Sum (ZMW)</label>
              <input
                type="number"
                min={0}
                value={contractSum}
                onChange={(e) => setContractSum(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Variation (ZMW)</label>
              <input
                type="number"
                min={0}
                value={variationAmount}
                onChange={(e) => setVariationAmount(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">IPC No.</label>
              <input
                type="text"
                required
                value={ipcNumber}
                onChange={(e) => setIpcNumber(e.target.value)}
                placeholder="IPC-01"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Certified Gross</label>
              <input
                type="number"
                min={0}
                required
                value={ipcCertifiedGross}
                onChange={(e) => setIpcCertifiedGross(e.target.value)}
                placeholder="350000"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Retention %</label>
              <input
                type="number"
                min={0}
                max={25}
                value={retentionPct}
                onChange={(e) => setRetentionPct(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">IPC Status</label>
              <select
                value={ipcStatus}
                onChange={(e) => setIpcStatus(e.target.value as ContractIpcRecord['ipcStatus'])}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
              >
                <option value="Draft">Draft</option>
                <option value="Engineer Certified">Engineer Certified</option>
                <option value="LA Verified">LA Verified</option>
                <option value="Paid">Paid</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Completion Date</label>
              <input
                type="date"
                value={completionDate}
                onChange={(e) => setCompletionDate(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold text-xs py-2.5 rounded-xl cursor-pointer transition-colors"
          >
            {saving ? 'Recording IPC...' : 'Save Contract & Certify IPC'}
          </button>
        </form>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. ACCOUNTS MENU: CONSTITUENCY CDF CASHBOOK, SUB-ACCOUNTS & PAYMENT VOUCHERS
// ─────────────────────────────────────────────────────────────────────────────

interface CashbookVouchersProps {
  constScope: string | null;
  constituencies: ConstituencyInfo[];
  projects: Project[];
  applications: Application[];
  vouchers: CashbookVoucherRecord[];
  currentUserName: string;
  zmw: (n: number) => string;
  onSaveVoucher: (record: CashbookVoucherRecord) => Promise<void>;
  onDeleteVoucher: (id: string) => Promise<void>;
}

export const IcdfmisCashbookVouchersPanel: React.FC<CashbookVouchersProps> = ({
  constScope,
  constituencies,
  projects,
  applications,
  vouchers,
  currentUserName,
  zmw,
  onSaveVoucher,
  onDeleteVoucher,
}) => {
  const [kindFilter, setKindFilter] = useState('ALL');
  const [entryKind, setEntryKind] = useState<CashbookVoucherRecord['entryKind']>('Payment Voucher');
  const [accountType, setAccountType] = useState<IcdfmisCdfAccountType>('Community Projects Account');
  const [constituency, setConstituency] = useState(constScope || constituencies[0]?.name || 'Lusaka Central');
  const [payeeOrSource, setPayeeOrSource] = useState('');
  const [particulars, setParticulars] = useState('');
  const [amount, setAmount] = useState('');
  const [repaymentReturned, setRepaymentReturned] = useState('');
  const [status, setStatus] = useState<CashbookVoucherRecord['status']>('Pending CDFC');
  const [saving, setSaving] = useState(false);

  const accountLedgers = useMemo(
    () => deriveIcdfmisCashbookAccounts(constituencies, projects, applications, vouchers),
    [constituencies, projects, applications, vouchers]
  );

  const filteredVouchers = useMemo(() => {
    if (kindFilter === 'ALL') return vouchers;
    return vouchers.filter((v) => v.entryKind === kindFilter);
  }, [vouchers, kindFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = Number(amount);
    if (!payeeOrSource.trim() || !Number.isFinite(numericAmt) || numericAmt <= 0) return;
    setSaving(true);
    try {
      const targetConst = constScope || constituency;
      const foundConst = constituencies.find((c) => c.name === targetConst);
      const district = inferDistrictForConstituency(targetConst, foundConst?.province || 'Lusaka');
      const prefix = entryKind === 'Payment Voucher' ? 'PV' : 'CB';
      const rec: CashbookVoucherRecord = {
        id: `${prefix}-${Date.now().toString(36).toUpperCase()}`,
        entryKind,
        voucherNo: `${prefix}-2026-${String(vouchers.length + 1).padStart(4, '0')}`,
        accountType,
        constituency: targetConst,
        district,
        payeeOrSource: payeeOrSource.trim(),
        particulars: particulars.trim() || `${accountType} transaction`,
        amount: numericAmt,
        repaymentReturned: accountType === 'Empowerment Loan & Revolving Fund' ? Number(repaymentReturned) || 0 : 0,
        status: entryKind === 'Cashbook Receipt' ? 'Paid' : status,
        date: new Date().toISOString().split('T')[0],
        recordedBy: currentUserName || 'LA Finance Officer',
      };
      await onSaveVoucher(rec);
      setPayeeOrSource('');
      setParticulars('');
      setAmount('');
      setRepaymentReturned('');
    } finally {
      setSaving(false);
    }
  };

  const handleApproveVoucher = async (v: CashbookVoucherRecord) => {
    const order: CashbookVoucherRecord['status'][] = ['Pending CDFC', 'Audit Verified', 'LA Approved', 'Paid'];
    const idx = order.indexOf(v.status);
    const next = order[Math.min(idx + 1, order.length - 1)];
    await onSaveVoucher({ ...v, status: next });
  };

  return (
    <div className="space-y-6" data-testid="icdfmis-cashbook-panel">
      {/* 6 Statutory CDF Sub-Accounts Summary */}
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bo pb-3">
          <div>
            <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
              <Landmark className="w-4 h-4 text-emerald-700" />
              <span>Constituency CDF Accounts &amp; Revolving Fund Ledgers</span>
            </h3>
            <p className="text-[11px] text-mu">
              Real-time statutory account ceilings across Administration, Community Projects, Bursaries, Disaster, Empowerment Grants, and Empowerment Loans.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const csv = exportIcdfmisCsv(
                ['Voucher No', 'Type', 'CDF Account', 'Constituency', 'District', 'Payee / Source', 'Amount ZMW', 'Revolving Repaid', 'Status', 'Date'],
                vouchers.map((v) => [
                  v.voucherNo,
                  v.entryKind,
                  v.accountType,
                  v.constituency,
                  v.district,
                  v.payeeOrSource,
                  v.amount,
                  v.repaymentReturned || 0,
                  v.status,
                  v.date,
                ])
              );
              triggerCsvDownload(`cdf-cashbook-${constScope || 'national'}.csv`, csv);
            }}
            className="bg-white hover:bg-slate-50 border border-bo text-ink text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Cashbook CSV</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                <th className="p-2.5">GRZ CDF Statutory Account</th>
                <th className="p-2.5 text-right">Allocation Ceiling</th>
                <th className="p-2.5 text-right">Cashbook Receipts / Repaid</th>
                <th className="p-2.5 text-right">Disbursed</th>
                <th className="p-2.5 text-right">Available Balance</th>
                <th className="p-2.5 text-right">Utilization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-bo/60">
              {accountLedgers.map((acc) => (
                <tr key={acc.accountType} className="hover:bg-slate-50/70">
                  <td className="p-2.5">
                    <div className="font-bold text-ink">{acc.accountType}</div>
                    <div className="text-[11px] text-mu">{acc.statutoryShareLabel}</div>
                  </td>
                  <td className="p-2.5 text-right font-mono tabular-nums font-semibold text-ink">
                    {zmw(acc.budgetCeiling)}
                  </td>
                  <td className="p-2.5 text-right font-mono tabular-nums text-emerald-700">
                    +{zmw(acc.receiptsIn + acc.revolvingReturned)}
                  </td>
                  <td className="p-2.5 text-right font-mono tabular-nums text-amber-800 font-semibold">
                    {zmw(acc.vouchersDisbursed)}
                  </td>
                  <td className="p-2.5 text-right font-mono tabular-nums font-bold text-forest">
                    {zmw(acc.availableBalance)}
                  </td>
                  <td className="p-2.5 text-right font-mono tabular-nums">
                    {acc.utilizationPct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Vouchers & Cashbook Entry Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
            <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              <span>Constituency Payment Vouchers &amp; Cashbook Entries</span>
            </h4>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {['ALL', 'Payment Voucher', 'Cashbook Receipt', 'Cashbook Payment'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKindFilter(k)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
                    kindFilter === k ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
                  }`}
                >
                  {k === 'ALL' ? 'All Entries' : k}
                </button>
              ))}
            </div>
          </div>

          {filteredVouchers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                    <th className="p-2.5">Voucher / Ref</th>
                    <th className="p-2.5">Account &amp; Constituency</th>
                    <th className="p-2.5">Payee / Source</th>
                    <th className="p-2.5 text-right">Amount</th>
                    <th className="p-2.5">Approval Status</th>
                    <th className="p-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bo/60">
                  {filteredVouchers.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="p-2.5">
                        <div className="font-mono font-bold text-ink">{v.voucherNo}</div>
                        <div className="text-[11px] text-mu">{v.entryKind} · {v.date}</div>
                      </td>
                      <td className="p-2.5">
                        <div className="font-medium text-ink">{v.accountType}</div>
                        <div className="text-[11px] text-mu">{v.constituency} ({v.district})</div>
                      </td>
                      <td className="p-2.5">
                        <div className="font-semibold text-ink">{v.payeeOrSource}</div>
                        <div className="text-[11px] text-mu truncate max-w-[200px]">{v.particulars}</div>
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums font-bold text-ink">
                        {v.entryKind === 'Cashbook Receipt' ? `+${zmw(v.amount)}` : zmw(v.amount)}
                        {v.repaymentReturned ? (
                          <span className="block text-[10px] text-emerald-700 font-normal">
                            Repaid: {zmw(v.repaymentReturned)}
                          </span>
                        ) : null}
                      </td>
                      <td className="p-2.5">
                        <span className={`text-[11px] font-semibold ${v.status === 'Paid' ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {v.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                        {v.status !== 'Paid' && (
                          <button
                            type="button"
                            onClick={() => handleApproveVoucher(v)}
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                          >
                            Approve / Pay
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteVoucher(v.id)}
                          aria-label={`Delete voucher ${v.voucherNo}`}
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
          ) : (
            <p className="text-xs text-mu italic py-6 text-center">
              No custom Payment Vouchers or Cashbook entries recorded yet. Use the form to create a Payment Voucher or record a Cashbook receipt/payment.
            </p>
          )}
        </div>

        {/* Create Payment Voucher / Cashbook Entry Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3">
          <h4 className="font-serif font-bold text-sm text-ink border-b border-bo pb-2">
            CDF Cashbook Entry &amp; Payment Voucher
          </h4>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Entry Kind</label>
              <select
                value={entryKind}
                onChange={(e) => setEntryKind(e.target.value as CashbookVoucherRecord['entryKind'])}
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
              >
                <option value="Payment Voucher">Payment Voucher</option>
                <option value="Cashbook Receipt">Cashbook Receipt</option>
                <option value="Cashbook Payment">Cashbook Payment</option>
              </select>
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
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-mu mb-1">Statutory CDF Sub-Account *</label>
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
            <label className="block text-[11px] font-semibold text-mu mb-1">Payee / Supplier or Funding Source *</label>
            <input
              type="text"
              required
              value={payeeOrSource}
              onChange={(e) => setPayeeOrSource(e.target.value)}
              placeholder="e.g. Lusaka Hardware Suppliers Ltd"
              className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-mu mb-1">Amount (ZMW) *</label>
              <input
                type="number"
                min={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 45000"
                className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
              />
            </div>
            {accountType === 'Empowerment Loan & Revolving Fund' ? (
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Loan Repaid (ZMW)</label>
                <input
                  type="number"
                  min={0}
                  value={repaymentReturned}
                  onChange={(e) => setRepaymentReturned(e.target.value)}
                  placeholder="0"
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold text-mu mb-1">Voucher Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CashbookVoucherRecord['status'])}
                  className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-2"
                >
                  <option value="Pending CDFC">Pending CDFC</option>
                  <option value="Audit Verified">Audit Verified</option>
                  <option value="LA Approved">LA Approved</option>
                  <option value="Paid">Paid</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-mu mb-1">Particulars / Requisition Ref</label>
            <textarea
              rows={2}
              value={particulars}
              onChange={(e) => setParticulars(e.target.value)}
              placeholder="Payment voucher purpose, IPC ref, or bank transfer note..."
              className="w-full text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold text-xs py-2.5 rounded-xl cursor-pointer transition-colors"
          >
            {saving ? 'Posting Entry...' : 'Post Voucher / Cashbook Entry'}
          </button>
        </form>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. MONITORING SEP, DISAGGREGATED SUMMARIES & 116-DISTRICT DATA ENTRY QUERIES
// ─────────────────────────────────────────────────────────────────────────────

interface SepQueriesProps {
  constScope: string | null;
  constituencies: ConstituencyInfo[];
  projects: Project[];
  applications: Application[];
  committees: WdcCommittee[];
  vouchers: CashbookVoucherRecord[];
  zmw: (n: number) => string;
}

export const IcdfmisSepDataQueriesPanel: React.FC<SepQueriesProps> = ({
  constScope,
  constituencies,
  projects,
  applications,
  committees,
  vouchers,
  zmw,
}) => {
  const [provinceFilter, setProvinceFilter] = useState('');
  const [districtSearch, setDistrictSearch] = useState('');
  const [caseQuery, setCaseQuery] = useState('');

  const sepRows = useMemo(
    () => deriveDisaggregatedSepSummary(applications, projects, vouchers),
    [applications, projects, vouchers]
  );

  const districtRows = useMemo(() => {
    const base = buildDistrictComplianceTable(constituencies, projects, applications, committees, provinceFilter);
    const q = districtSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((d) => `${d.districtName} ${d.provinceName} ${d.districtCode}`.toLowerCase().includes(q));
  }, [constituencies, projects, applications, committees, provinceFilter, districtSearch]);

  const caseMatches = useMemo(() => {
    const q = caseQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return applications.filter((a) =>
      `${a.id} ${a.applicantName} ${a.nrc} ${a.constituency} ${a.category}`.toLowerCase().includes(q)
    ).slice(0, 12);
  }, [applications, caseQuery]);

  return (
    <div className="space-y-6" data-testid="icdfmis-sep-queries-panel">
      {/* Disaggregated Application & Component Summary */}
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
          <div>
            <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>CDF Disaggregated SEP &amp; Bursary Summary</span>
            </h3>
            <p className="text-[11px] text-mu">
              Tracks Community Projects, Secondary School Bursaries, Skills Development Bursaries, Empowerment Grants, Empowerment Loans, and Agricultural Support.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const csv = exportIcdfmisCsv(
                ['Component', 'Total', 'Pending/Review', 'Approved/Active', 'Rejected/Stalled', 'Requested ZMW', 'Approved/Disbursed ZMW', 'Revolving Repaid ZMW'],
                sepRows.map((r) => [
                  r.component,
                  r.totalCount,
                  r.pendingCount,
                  r.approvedCount,
                  r.rejectedCount,
                  r.requestedTotal,
                  r.approvedAmount,
                  r.revolvingRepaid,
                ])
              );
              triggerCsvDownload(`icdfmis-sep-summary-${constScope || 'national'}.csv`, csv);
            }}
            className="bg-white hover:bg-slate-50 border border-bo text-ink text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export SEP Report</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-bo bg-slate-50 text-mu font-semibold">
                <th className="p-2.5">CDF Component</th>
                <th className="p-2.5 text-right">Total Cases</th>
                <th className="p-2.5 text-right">Pending / Review</th>
                <th className="p-2.5 text-right">Approved / Active</th>
                <th className="p-2.5 text-right">Deferred / Stalled</th>
                <th className="p-2.5 text-right">Requested / Budget</th>
                <th className="p-2.5 text-right">Approved / Disbursed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-bo/60">
              {sepRows.map((row) => (
                <tr key={row.component} className="hover:bg-slate-50/70">
                  <td className="p-2.5 font-bold text-ink">
                    {row.component}
                    {row.revolvingRepaid > 0 && (
                      <span className="block text-[10px] font-normal text-emerald-700">
                        Revolving Fund Repaid: {zmw(row.revolvingRepaid)}
                      </span>
                    )}
                  </td>
                  <td className="p-2.5 text-right font-mono tabular-nums font-semibold">{row.totalCount}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums text-amber-700">{row.pendingCount}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums text-emerald-700 font-semibold">{row.approvedCount}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums text-red-700">{row.rejectedCount}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums">{zmw(row.requestedTotal)}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums font-bold text-forest">{zmw(row.approvedAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CDF Cases Query (Applicant / NRC Lookup) */}
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>CDF Cases Query (NRC / Applicant / Reference Lookup)</span>
          </h4>
          <input
            type="text"
            value={caseQuery}
            onChange={(e) => setCaseQuery(e.target.value)}
            placeholder="Enter NRC, applicant name, or APP- ID..."
            className="text-xs bg-slate-50 border border-bo rounded-xl px-3 py-2 min-w-[260px]"
          />
        </div>
        {caseQuery.trim().length >= 2 && (
          caseMatches.length > 0 ? (
            <div className="overflow-x-auto border-t border-bo pt-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-mu border-b border-bo">
                    <th className="p-2">Case ID</th>
                    <th className="p-2">Applicant (NRC)</th>
                    <th className="p-2">Component</th>
                    <th className="p-2">Constituency</th>
                    <th className="p-2 text-right">Amount</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bo/50">
                  {caseMatches.map((m) => (
                    <tr key={m.id}>
                      <td className="p-2 font-mono font-bold text-ink">{m.id}</td>
                      <td className="p-2">{m.applicantName} · <span className="font-mono text-mu">{m.nrc}</span></td>
                      <td className="p-2">{m.category}</td>
                      <td className="p-2">{m.constituency}</td>
                      <td className="p-2 text-right font-mono tabular-nums">{zmw(Number(m.amount || 0))}</td>
                      <td className="p-2 font-semibold text-forest">{m.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-mu italic">No matching CDF empowerment case found for "{caseQuery}".</p>
          )
        )}
      </div>

      {/* Official GRZ 10 Provinces & 116 Districts Data Entry Explorer */}
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bo pb-3">
          <div>
            <h4 className="font-serif font-bold text-sm text-ink">
              Official GRZ 10-Province &amp; 116-District Data Entry Report
            </h4>
            <p className="text-[11px] text-mu">
              Mapped directly to Republic of Zambia iCDFMIS Province Codes (88–98) and District Codes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value)}
              aria-label="Filter GRZ province"
              className="text-xs bg-slate-50 border border-bo rounded-xl px-2.5 py-1.5"
            >
              <option value="">All 10 Provinces (116 Districts)</option>
              {GRZ_ICDFMIS_PROVINCES.map((p) => (
                <option key={p.code} value={p.name}>{p.code} · {p.name} ({p.districts.length})</option>
              ))}
            </select>
            <input
              type="text"
              value={districtSearch}
              onChange={(e) => setDistrictSearch(e.target.value)}
              placeholder="Search district..."
              className="text-xs bg-slate-50 border border-bo rounded-xl px-3 py-1.5"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[420px] custom-scrollbar">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-bo text-mu font-semibold">
              <tr>
                <th className="p-2.5">Code</th>
                <th className="p-2.5">District (Province)</th>
                <th className="p-2.5 text-right">Constituencies</th>
                <th className="p-2.5 text-right">Projects</th>
                <th className="p-2.5 text-right">SEP Apps</th>
                <th className="p-2.5 text-right">Active WDCs</th>
                <th className="p-2.5 text-right">Disbursed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-bo/60">
              {districtRows.map((d) => (
                <tr key={d.districtCode} className="hover:bg-slate-50/70">
                  <td className="p-2.5 font-mono text-mu">{d.districtCode}</td>
                  <td className="p-2.5">
                    <span className="font-bold text-ink">{d.districtName}</span>
                    <span className="text-[11px] text-mu ml-1.5">· {d.provinceName}</span>
                  </td>
                  <td className="p-2.5 text-right font-mono tabular-nums">{d.constituencyCount}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums font-semibold">{d.projectCount}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums">{d.applicationCount}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums text-emerald-700">{d.wdcActiveCount}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums font-bold text-forest">{zmw(d.disbursedTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
