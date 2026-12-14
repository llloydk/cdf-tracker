import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Landmark,
  Layers,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { CashbookVoucherRecord } from '../types';
import { ConstituencyInfo } from '../constituencies';
import {
  buildQuarterlyTrancheReceipts,
  CDF_INSTITUTIONAL_ROLES,
  CdfInstitutionalRoleId,
  computeMacroTreasurySplit,
  MLGRD_ANNUAL_CONSTITUENCY_CYCLE_ZMW,
} from '../lib/mlgrdWorkflowRules';
import { AdminWorkflowTabId } from '../lib/stageWorkflowRouting';

interface InstitutionalRoleLensBarProps {
  activeTab: AdminWorkflowTabId;
  tabCounts: Record<AdminWorkflowTabId, number>;
  onNavigateTab: (tabId: AdminWorkflowTabId) => void;
}

export const InstitutionalRoleLensBar: React.FC<InstitutionalRoleLensBarProps> = ({
  activeTab,
  tabCounts,
  onNavigateTab,
}) => {
  const [selectedRoleId, setSelectedRoleId] = useState<CdfInstitutionalRoleId | null>(null);

  const selectedRole = useMemo(
    () => CDF_INSTITUTIONAL_ROLES.find((r) => r.id === selectedRoleId) || null,
    [selectedRoleId]
  );

  const getRolePendingCount = (ownedTabs: AdminWorkflowTabId[]) =>
    ownedTabs.reduce((sum, t) => sum + (tabCounts[t] || 0), 0);

  return (
    <section
      data-testid="cdf-institutional-roles-bar"
      className="bg-white border border-bo rounded-2xl p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Users className="w-4 h-4 text-forest shrink-0" />
          <div>
            <h3 className="font-serif font-bold text-sm text-ink">
              GRZ MLGRD &amp; iCDFMIS 6 Institutional Actors
            </h3>
            <p className="text-[11px] text-mu">
              Select an institutional actor to inspect its statutory CDF mandate and jump directly to its assigned desk.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('cashbook_vouchers')}
          className="px-3 py-1.5 rounded-lg border border-bo bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-forest inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Landmark className="w-3.5 h-3.5 shrink-0" />
          <span>Treasury Stage 1 Split</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {CDF_INSTITUTIONAL_ROLES.map((role) => {
          const isSelected = selectedRoleId === role.id;
          const isDeskActive = role.ownedTabs.includes(activeTab);
          const pending = getRolePendingCount(role.ownedTabs);
          return (
            <button
              key={role.id}
              type="button"
              onClick={() => setSelectedRoleId(isSelected ? null : role.id)}
              data-testid={`role-lens-btn-${role.id}`}
              className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                isSelected
                  ? 'border-forest bg-emerald-50/60'
                  : isDeskActive
                    ? 'border-emerald-200 bg-slate-50/70 hover:border-forest'
                    : 'border-bo bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold text-ink truncate">
                  {role.shortLabel}
                </span>
                <span
                  className={`text-[10px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded ${
                    pending > 0
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-mu'
                  }`}
                >
                  {pending}
                </span>
              </div>
              <div className="text-[10px] text-mu truncate">{role.icdfmisMenu}</div>
            </button>
          );
        })}
      </div>

      {selectedRole && (
        <div
          data-testid="role-lens-detail"
          className="bg-slate-50 border border-bo rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <strong className="font-serif text-ink">{selectedRole.title}</strong>
              <span className="font-mono text-[10px] text-forest font-semibold">
                {selectedRole.icdfmisMenu}
              </span>
              {selectedRole.slaNote && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>{selectedRole.slaNote}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{selectedRole.mandate}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab(selectedRole.primaryTab)}
            className="px-3.5 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Open Assigned Desk</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      )}
    </section>
  );
};

interface MacroTreasurySplitPanelProps {
  constituencies: ConstituencyInfo[];
  vouchers: CashbookVoucherRecord[];
  constScope: string | null;
  currentUserName: string;
  zmw: (n: number) => string;
  onPostQuarterlyTranche: (receipts: CashbookVoucherRecord[]) => Promise<void>;
}

export const MacroTreasurySplitPanel: React.FC<MacroTreasurySplitPanelProps> = ({
  constituencies,
  vouchers,
  constScope,
  currentUserName,
  zmw,
  onPostQuarterlyTranche,
}) => {
  const defaultConstName =
    constScope || constituencies[0]?.name || 'Lusaka Central';
  const [selectedConstName, setSelectedConstName] = useState(defaultConstName);
  const [quarter, setQuarter] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>('Q1');
  const [posting, setPosting] = useState(false);
  const [feedback, setFeedback] = useState('');

  const activeConst = useMemo(
    () =>
      constituencies.find((c) => c.name === (constScope || selectedConstName)) ||
      constituencies[0],
    [constituencies, constScope, selectedConstName]
  );

  const annualBudget =
    activeConst?.allocated && Number.isFinite(activeConst.allocated) && activeConst.allocated > 0
      ? activeConst.allocated
      : MLGRD_ANNUAL_CONSTITUENCY_CYCLE_ZMW;
  const split = useMemo(
    () => computeMacroTreasurySplit(annualBudget),
    [annualBudget]
  );

  const fiscalYear = 2026;
  const previewReceipts = useMemo(
    () =>
      buildQuarterlyTrancheReceipts({
        constituency: activeConst?.name || defaultConstName,
        province: activeConst?.province || 'Lusaka Province',
        quarter,
        fiscalYear,
        annualAllocation: annualBudget,
        recordedBy: currentUserName || 'Town Clerk / LA Treasury',
      }),
    [activeConst, defaultConstName, quarter, annualBudget, currentUserName]
  );

  const alreadyPostedCount = useMemo(
    () =>
      previewReceipts.filter((rec) => vouchers.some((v) => v.id === rec.id))
        .length,
    [previewReceipts, vouchers]
  );

  const handlePostTranche = async () => {
    setPosting(true);
    setFeedback('');
    try {
      await onPostQuarterlyTranche(previewReceipts);
      setFeedback(
        `Posted ${quarter} ${fiscalYear} MoF -> MLGRD ring-fenced tranche (${zmw(
          split.quarterlyTrancheAmount
        )}) into ${activeConst?.name || defaultConstName} sub-accounts.`
      );
    } catch (err: any) {
      setFeedback(`Could not post tranche: ${err?.message || 'Check connection.'}`);
    } finally {
      setPosting(false);
    }
  };

  return (
    <section
      data-testid="macro-treasury-split-panel"
      className="bg-white border border-bo rounded-2xl p-5 space-y-4 shadow-sm"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-bo pb-3.5">
        <div className="space-y-0.5 min-w-0">
          <div className="text-[11px] font-bold text-forest uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Stage 1 Macro-Level Fund Release · Treasury to Ring-Fenced Council Bank</span>
          </div>
          <h3 className="font-serif font-bold text-base text-ink">
            MoF Quarterly Tranche → MLGRD → Automated 60 / 20 / 20 Ring-Fenced Split
          </h3>
          <p className="text-xs text-mu">
            Automatically apportions Parliament-approved allocations across 5 statutory CDF sub-accounts (60% Community Projects incl. 5% Disaster Reserve · 20% Empowerment [40% Grants / 60% Soft Loans @ 5% p.a.] · 20% Direct Bursaries).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto lg:shrink-0 min-w-0">
          {!constScope && constituencies.length > 0 && (
            <select
              aria-label="Select constituency for Stage 1 tranche split"
              value={activeConst?.name || ''}
              onChange={(e) => {
                setSelectedConstName(e.target.value);
                setFeedback('');
              }}
              className="px-2.5 py-2 border border-bo rounded-lg text-xs text-ink bg-white max-w-full min-w-0"
            >
              {constituencies.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({zmw(c.allocated > 0 ? c.allocated : MLGRD_ANNUAL_CONSTITUENCY_CYCLE_ZMW)})
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Select MoF Treasury Quarter"
            value={quarter}
            onChange={(e) => {
              setQuarter(e.target.value as 'Q1' | 'Q2' | 'Q3' | 'Q4');
              setFeedback('');
            }}
            className="px-2.5 py-2 border border-bo rounded-lg text-xs font-mono font-semibold text-ink bg-white max-w-full min-w-0"
          >
            <option value="Q1">Q1 {fiscalYear} Tranche (25%)</option>
            <option value="Q2">Q2 {fiscalYear} Tranche (25%)</option>
            <option value="Q3">Q3 {fiscalYear} Tranche (25%)</option>
            <option value="Q4">Q4 {fiscalYear} Tranche (25%)</option>
          </select>

          <button
            type="button"
            disabled={posting}
            onClick={handlePostTranche}
            data-testid="post-quarterly-tranche-btn"
            className="px-3.5 py-2 rounded-lg bg-forest hover:bg-leaf disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {posting
                ? 'Posting Tranche...'
                : alreadyPostedCount === previewReceipts.length
                  ? `Sync ${quarter} Cashbook Receipts`
                  : `Post ${quarter} Tranche Receipts`}
            </span>
          </button>
        </div>
      </div>

      {/* Fiscal Pipeline Step Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
        <div className="border border-bo rounded-xl p-3 bg-slate-50/50 space-y-0.5">
          <span className="text-[10px] font-bold uppercase text-mu block">1. Parliament Cycle</span>
          <strong className="font-mono text-sm text-ink tabular-nums">
            {zmw(split.annualAllocation)}
          </strong>
          <span className="text-[11px] text-mu block">Annual constituency ceiling</span>
        </div>
        <div className="border border-bo rounded-xl p-3 bg-slate-50/50 space-y-0.5">
          <span className="text-[10px] font-bold uppercase text-mu block">2. MoF → MLGRD ({quarter})</span>
          <strong className="font-mono text-sm text-forest tabular-nums">
            {zmw(split.quarterlyTrancheAmount)}
          </strong>
          <span className="text-[11px] text-mu block">Quarterly Treasury release</span>
        </div>
        <div className="border border-bo rounded-xl p-3 bg-slate-50/50 space-y-0.5">
          <span className="text-[10px] font-bold uppercase text-mu block">3. Ring-Fenced Bank Split</span>
          <strong className="font-mono text-sm text-ink tabular-nums">60% · 20% · 20%</strong>
          <span className="text-[11px] text-mu block">Zero mixing with general LA funds</span>
        </div>
        <div className="border border-bo rounded-xl p-3 bg-slate-50/50 space-y-0.5">
          <span className="text-[10px] font-bold uppercase text-mu block">4. {quarter} Ledger Status</span>
          <strong className="font-mono text-sm text-emerald-700 tabular-nums">
            {alreadyPostedCount}/{previewReceipts.length} Posted
          </strong>
          <span className="text-[11px] text-mu block">Cashbook Receipts synced</span>
        </div>
      </div>

      {/* 5 Statutory Sub-Account Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
        {split.quarterlyByAccount.map((acc) => {
          const isPosted = previewReceipts.some(
            (r) => r.accountType === acc.accountType && vouchers.some((v) => v.id === r.id)
          );
          return (
            <div
              key={acc.accountType}
              className="border border-bo rounded-xl p-3 bg-white flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-forest truncate">
                    {acc.accountType.replace(' Account', '')}
                  </span>
                  {isPosted && (
                    <ShieldCheck
                      className="w-3.5 h-3.5 text-emerald-700 shrink-0"
                      aria-label="Tranche receipt posted"
                    />
                  )}
                </div>
                <div className="text-[11px] text-mu leading-snug">{acc.statutoryShareText}</div>
              </div>
              <div className="pt-2 border-t border-bo/60 space-y-0.5 tabular-nums">
                <div className="font-mono font-bold text-ink">
                  {quarter}: {zmw(acc.trancheAmount)}
                </div>
                <div className="font-mono text-[10px] text-mu">
                  Annual: {zmw(acc.annualAmount)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </section>
  );
};
