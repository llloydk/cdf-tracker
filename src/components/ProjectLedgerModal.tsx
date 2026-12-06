import React from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Film,
  MapPin,
  Music,
  Package,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ExpenditureAttachment, Project } from '../types';
import { calculateProjectMetrics } from '../lib/cdfCalculations';
import { formatFileSize, getAttachmentKind } from '../lib/appHelpers';
import { zmw } from '../utils';

interface ProjectLedgerModalProps {
  project: Project;
  mpName: string;
  canAdminEdit: boolean;
  onClose: () => void;
  onOpenAdminEdit: () => void;
  onPreviewAttachment: (att: ExpenditureAttachment) => void;
}

export const ProjectLedgerModal: React.FC<ProjectLedgerModalProps> = ({
  project,
  mpName,
  canAdminEdit,
  onClose,
  onOpenAdminEdit,
  onPreviewAttachment,
}) => {
  const metrics = calculateProjectMetrics(project);
  const sortedLogs = [...(project.dailyLogs || [])].sort((a, b) =>
    `${b.date || ''}_${b.recordedAt || ''}`.localeCompare(`${a.date || ''}_${a.recordedAt || ''}`)
  );

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-4 backdrop-blur-[2px] animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Project ledger for ${project.name}`}
    >
      <div className="bg-white border border-bo w-full max-w-2xl rounded-xl overflow-hidden shadow-xl relative flex flex-col max-h-[90vh] animate-modal-panel">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-start gap-4 shrink-0 border-b border-slate-800">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-emerald-400">
              Project Ledger Sheet · Synchronized Registry
            </div>
            <h3 className="font-serif font-bold text-lg leading-snug mt-0.5 text-white">
              {project.name}
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              {project.id} · {project.constituency} Constituency · {mpName}
            </p>
            {metrics.latestContractor && (
              <p className="text-xs text-slate-300 mt-1 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Contractor: <strong className="text-white font-medium">{metrics.latestContractor}</strong></span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project ledger"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* Synchronized Financial Flow Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border border-bo rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-bo bg-slate-50/50">
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">Allocation Budget</span>
              <strong className="font-mono font-semibold text-sm text-ink block tabular-nums">{zmw(metrics.budget)}</strong>
            </div>
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">Funds Used</span>
              <strong className="font-mono font-semibold text-sm text-emerald-700 block tabular-nums">{zmw(metrics.spent)}</strong>
            </div>
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">
                {metrics.overBudget ? 'Over Budget By' : 'Remaining Fund'}
              </span>
              <strong className={`font-mono font-semibold text-sm block tabular-nums ${metrics.overBudget ? 'text-red-700' : 'text-amber-700'}`}>
                {metrics.overBudget ? zmw(metrics.overBudgetAmount) : zmw(metrics.remaining)}
              </strong>
            </div>
            <div className="p-3.5 space-y-0.5">
              <span className="text-[11px] text-mu block">Transparency Score</span>
              <strong className={`font-mono font-semibold text-sm block tabular-nums ${
                metrics.transparencyPct >= 75 ? 'text-emerald-700' :
                metrics.transparencyPct >= 45 ? 'text-amber-700' : 'text-red-700'
              }`}>
                {metrics.transparencyPct}%
              </strong>
            </div>
          </div>

          {/* Progress & Transparency Bars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-medium text-mu">
                <span>Fund Utilization</span>
                <span className={`${metrics.overBudget ? 'text-red-700' : 'text-ink'} font-mono font-semibold tabular-nums`}>
                  {metrics.utilizationPct.toFixed(1)}%
                </span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${metrics.pct}%`,
                    backgroundColor:
                      project.status === 'stalled' || metrics.overBudget
                        ? '#dc2626'
                        : project.status === 'complete'
                          ? '#059669'
                          : '#0284c7',
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-medium text-mu">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Auto-Calculated Transparency</span>
                </span>
                <span className="text-emerald-700 font-mono font-semibold tabular-nums">{metrics.transparencyPct}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${metrics.transparencyPct}%`,
                    backgroundColor:
                      metrics.transparencyPct >= 75
                        ? '#059669'
                        : metrics.transparencyPct >= 45
                          ? '#d97706'
                          : '#dc2626',
                  }}
                />
              </div>
            </div>
          </div>

          {project.status === 'stalled' && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <div className="text-xs text-red-900 leading-relaxed">
                <strong>Stalled Project Alert:</strong> Budget allocation of {zmw(metrics.budget)} was committed, but the project is marked Stalled. ACC audit review may apply to this constituency.
              </div>
            </div>
          )}

          {/* Daily Fund Usage, Materials & Contractor Breakdown */}
          <div className="space-y-3 border-t border-bo pt-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-2">
                <Receipt className="w-4 h-4 text-forest" />
                <span>Daily Fund Usage &amp; Contractor Ledger ({sortedLogs.length})</span>
              </h4>
              <span className="text-[11px] text-mu">Live from Admin Registry</span>
            </div>

            {sortedLogs.length === 0 ? (
              <div className="bg-slate-50 border border-bo rounded-lg p-4 text-xs text-mu">
                No daily itemized expenditure logs have been uploaded for this project yet.
              </div>
            ) : (
              <div className="divide-y divide-bo border border-bo rounded-lg max-h-64 overflow-y-auto">
                {sortedLogs.map((entry) => (
                  <div key={entry.id} className="p-3.5 space-y-2 text-xs bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-700 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-mu" /> {entry.date}
                      </span>
                      <span className="font-mono font-semibold text-sm text-emerald-700 tabular-nums">
                        {zmw(entry.amount)} used
                      </span>
                    </div>
                    <p className="text-ink font-medium flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-forest shrink-0 mt-0.5" />
                      <span>Where it goes: {entry.whereItGoes}</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-[11px] text-mu">
                      <div className="flex items-start gap-1.5">
                        <Package className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-medium text-mu block">Materials / Items</span>
                          <span className="text-ink">{entry.materialsUsed}</span>
                        </div>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-medium text-mu block">Contractor</span>
                          <span className="text-ink font-medium">{entry.contractorName}</span>
                        </div>
                      </div>
                    </div>
                    {entry.attachments && entry.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1.5">
                        {entry.attachments.map((att) => {
                          const kind = getAttachmentKind(att.name, att.type, att.dataUrl);
                          const sizeLabel = formatFileSize(att.size);
                          return (
                            <button
                              key={att.id}
                              type="button"
                              onClick={() => onPreviewAttachment(att)}
                              title={`Open ${att.name}`}
                              className="group border border-bo bg-slate-50 hover:border-forest hover:bg-emerald-50/40 rounded-lg p-1.5 flex items-center gap-2 cursor-pointer transition-colors"
                            >
                              {kind === 'image' ? (
                                <img src={att.dataUrl} alt={att.name} className="w-10 h-10 rounded object-cover border border-bo/60 shrink-0" />
                              ) : kind === 'video' ? (
                                <Film className="w-4 h-4 text-purple-600 shrink-0" />
                              ) : kind === 'excel' ? (
                                <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                              ) : kind === 'audio' ? (
                                <Music className="w-4 h-4 text-amber-600 shrink-0" />
                              ) : (
                                <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                              )}
                              <span className="text-[11px] text-slate-700 group-hover:text-forest max-w-[140px] truncate">
                                {att.name}
                              </span>
                              {sizeLabel && (
                                <span className="text-[9px] text-mu font-mono">{sizeLabel}</span>
                              )}
                              <Eye className="w-3.5 h-3.5 text-mu group-hover:text-forest shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Milestones list */}
          <div className="space-y-3 border-t border-bo pt-5">
            <h4 className="font-serif font-bold text-sm text-ink">Milestones Completion</h4>
            <div className="space-y-3 pl-3">
              {[
                { title: 'Project Charter & Allocation Approved', threshold: 10, desc: 'Tender assigned and allocations committed live' },
                { title: 'Ground Clearance & Foundations Complete', threshold: 35, desc: 'Civil engineering structural foundations signed off' },
                { title: 'Superstructure Walling & Roofing', threshold: 65, desc: 'Framing, roof panels, structural safety validated' },
                { title: 'Finishing & Official Handover', threshold: 100, desc: 'Community keys handed over to regional officials' },
              ].map((m, idx) => {
                const active = metrics.pct >= m.threshold;
                return (
                  <div key={idx} className="flex items-start gap-3">
                    <span className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 border ${
                      active ? 'bg-emerald-600 border-emerald-600' : 'bg-white border-slate-300'
                    }`} />
                    <div className="space-y-0.5">
                      <h5 className={`text-xs font-semibold ${active ? 'text-ink' : 'text-mu'}`}>{m.title}</h5>
                      <p className="text-[11px] text-mu">{m.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-3.5 border-t border-bo flex justify-between items-center gap-3 shrink-0">
          {canAdminEdit ? (
            <button
              type="button"
              onClick={onOpenAdminEdit}
              className="bg-forest hover:bg-leaf text-white font-semibold text-xs py-2 px-4 rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Project / Log Spend</span>
            </button>
          ) : (
            <span className="text-xs text-mu">Verified public transparency ledger</span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs py-2 px-4 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
          >
            Close Sheet
          </button>
        </div>
      </div>
    </div>
  );
};
