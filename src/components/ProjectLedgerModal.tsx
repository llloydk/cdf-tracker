import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  Camera,
  CheckCircle,
  Columns2,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Film,
  MapPin,
  Music,
  Navigation,
  Package,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ExpenditureAttachment, MilestonePhoto, Project, ProjectMilestoneStage } from '../types';
import { calculateProjectMetrics } from '../lib/cdfCalculations';
import { formatFileSize, getAttachmentKind } from '../lib/appHelpers';
import { verifyPhotoAgainstProjectGps } from '../lib/geoVerification';
import { ProjectVerificationSummary } from '../lib/communityWatchlist';
import { getRecordTrackingCode } from '../lib/statusTracker';
import { QrTrackingModalTrigger } from './QrTrackingModalTrigger';
import { zmw } from '../utils';

interface ProjectLedgerModalProps {
  project: Project;
  mpName: string;
  canAdminEdit: boolean;
  lowBandwidthMode?: boolean;
  isWatched?: boolean;
  onToggleWatch?: () => void;
  siteVerification?: ProjectVerificationSummary;
  onSiteVerify?: (vote: 'verified' | 'issue') => void;
  onClose: () => void;
  onOpenAdminEdit: () => void;
  onInspectContractor?: (contractorName: string) => void;
  onInspectConstituency?: (constituencyName: string) => void;
  onOpenLiveDashboard?: (codeOrId: string) => void;
  onPreviewAttachment: (att: ExpenditureAttachment) => void;
}

const STAGE_META: Array<{ key: ProjectMilestoneStage; label: string; step: string }> = [
  { key: 'baseline', label: 'Baseline (Before)', step: '01' },
  { key: 'mid_construction', label: 'Mid-Construction', step: '02' },
  { key: 'handover', label: 'Handover (After)', step: '03' },
];

export const ProjectLedgerModal: React.FC<ProjectLedgerModalProps> = ({
  project,
  mpName,
  canAdminEdit,
  lowBandwidthMode = false,
  isWatched = false,
  onToggleWatch,
  siteVerification,
  onSiteVerify,
  onClose,
  onOpenAdminEdit,
  onInspectContractor,
  onInspectConstituency,
  onOpenLiveDashboard,
  onPreviewAttachment,
}) => {
  const metrics = calculateProjectMetrics(project);
  const sortedLogs = [...(project.dailyLogs || [])].sort((a, b) =>
    `${b.date || ''}_${b.recordedAt || ''}`.localeCompare(`${a.date || ''}_${a.recordedAt || ''}`)
  );
  const milestonePhotos = project.milestonePhotos || [];
  const [timelineView, setTimelineView] = useState<'grid' | 'compare'>('grid');
  const [sliderPct, setSliderPct] = useState(50);
  const [loadedLowBwIds, setLoadedLowBwIds] = useState<Record<string, boolean>>({});

  const beforePhoto = milestonePhotos.find((m) => m.stage === 'baseline') || milestonePhotos[0];
  const afterPhoto =
    milestonePhotos.find((m) => m.stage === 'handover') ||
    milestonePhotos.find((m) => m.stage === 'mid_construction') ||
    milestonePhotos[milestonePhotos.length - 1];
  const canCompareBeforeAfter = Boolean(beforePhoto && afterPhoto && beforePhoto.id !== afterPhoto.id);

  const openPhotoInLightbox = (photo: MilestonePhoto) => {
    onPreviewAttachment({
      id: photo.id,
      name: `${STAGE_META.find((s) => s.key === photo.stage)?.label || photo.stage} — ${photo.caption || project.name}`,
      type: 'image/jpeg',
      dataUrl: photo.imageUrl,
      uploadedAt: photo.takenAt,
    });
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const modalContent = (
    <div
      className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-4 backdrop-blur-[2px] animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Project ledger for ${project.name}`}
      onClick={onClose}
    >
      <div
        className="bg-white border border-bo w-full max-w-2xl rounded-xl overflow-hidden shadow-xl relative flex flex-col max-h-[90vh] animate-modal-panel"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-start gap-4 shrink-0 border-b border-slate-800">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-emerald-400">
              Project Ledger Sheet · Synchronized Registry
            </div>
            <h3 className="font-serif font-bold text-lg leading-snug mt-0.5 text-white">
              {project.name}
            </h3>
            <p className="text-xs text-slate-300 mt-1 flex flex-wrap items-center gap-1.5">
              <span>{project.id} ·</span>
              {onInspectConstituency ? (
                <button
                  type="button"
                  onClick={() => onInspectConstituency(project.constituency)}
                  className="text-emerald-300 hover:text-emerald-200 underline cursor-pointer font-medium"
                >
                  {project.constituency} Constituency
                </button>
              ) : (
                <span>{project.constituency} Constituency</span>
              )}
              <span>· {mpName}</span>
            </p>
              <div className="text-xs text-slate-300 mt-1.5 flex flex-wrap items-center gap-2.5">
                <QrTrackingModalTrigger
                  refId={project.id}
                  trackingCode={getRecordTrackingCode(project.id, project.trackingCode)}
                  kindLabel="CDF Registry Project"
                  title={project.name}
                  constituency={project.constituency}
                  status={project.status}
                  onOpenLiveDashboard={onOpenLiveDashboard}
                />
                {metrics.latestContractor && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Contractor: <strong className="text-white font-medium">{metrics.latestContractor}</strong></span>
                    </span>
                    {onInspectContractor && (
                      <button
                        type="button"
                        onClick={() => onInspectContractor(metrics.latestContractor!)}
                        className="text-[11px] text-emerald-300 hover:text-emerald-200 underline cursor-pointer font-medium whitespace-nowrap"
                      >
                        View Scorecard
                      </button>
                    )}
                  </>
                )}
                {onToggleWatch && (
                  <button
                    type="button"
                    onClick={onToggleWatch}
                    aria-pressed={isWatched}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isWatched
                        ? 'bg-emerald-700 border-emerald-500 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <Bell className="w-3 h-3 shrink-0" />
                    <span>{isWatched ? 'Following Project' : 'Watch Project'}</span>
                  </button>
                )}
              </div>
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

          {/* Before & After Photo Timeline & GPS Verification */}
          <div className="space-y-3 border-t border-bo pt-5" data-testid="milestone-photo-timeline">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-2">
                  <Camera className="w-4 h-4 text-forest" />
                  <span>Before &amp; After Photo Timeline ({milestonePhotos.length})</span>
                </h4>
                <p className="text-[11px] text-mu mt-0.5">
                  Site photos checked against project coordinates for GPS proximity verification.
                </p>
              </div>
              {canCompareBeforeAfter && (
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTimelineView('grid')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                      timelineView === 'grid' ? 'bg-white text-ink font-semibold shadow-sm' : 'text-mu hover:text-ink'
                    }`}
                  >
                    3-Stage Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineView('compare')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer inline-flex items-center gap-1 transition-colors ${
                      timelineView === 'compare' ? 'bg-white text-ink font-semibold shadow-sm' : 'text-mu hover:text-ink'
                    }`}
                  >
                    <Columns2 className="w-3 h-3" />
                    <span>Before / After</span>
                  </button>
                </div>
              )}
            </div>

            {milestonePhotos.length === 0 ? (
              <div className="bg-slate-50 border border-bo rounded-lg p-4 text-xs text-mu">
                No baseline, mid-construction, or handover site photos have been uploaded yet. Admins can upload GPS-tagged milestone photos to verify on-site progress.
              </div>
            ) : timelineView === 'compare' && canCompareBeforeAfter && beforePhoto && afterPhoto ? (
              <div className="space-y-3 border border-bo rounded-xl p-3 bg-slate-50">
                <div className="flex items-center justify-between text-[11px] font-semibold text-ink">
                  <span>
                    Before: {STAGE_META.find((s) => s.key === beforePhoto.stage)?.label} ({beforePhoto.takenAt})
                  </span>
                  <span>
                    After: {STAGE_META.find((s) => s.key === afterPhoto.stage)?.label} ({afterPhoto.takenAt})
                  </span>
                </div>
                <div className="relative w-full h-56 sm:h-64 rounded-lg overflow-hidden border border-bo bg-slate-200 select-none">
                  <img
                    src={afterPhoto.imageUrl}
                    alt={afterPhoto.caption || 'After stage'}
                    className="w-full h-full object-cover"
                  />
                  <img
                    src={beforePhoto.imageUrl}
                    alt={beforePhoto.caption || 'Before stage'}
                    className="absolute inset-0 w-full h-full object-cover"
                    style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                  />
                  <div
                    className="absolute inset-y-0 w-0.5 bg-white shadow-md pointer-events-none"
                    style={{ left: `${sliderPct}%` }}
                  />
                  <span className="absolute top-2 left-2 bg-slate-900/80 text-white text-[10px] font-semibold px-2 py-0.5 rounded">
                    Before
                  </span>
                  <span className="absolute top-2 right-2 bg-emerald-900/85 text-white text-[10px] font-semibold px-2 py-0.5 rounded">
                    After
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-mu whitespace-nowrap">Slide comparison</span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={sliderPct}
                    onChange={(e) => setSliderPct(Number(e.target.value))}
                    aria-label="Before and after comparison slider"
                    className="w-full accent-forest cursor-pointer"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {STAGE_META.map((stage) => {
                  const stagePhotos = milestonePhotos.filter((m) => m.stage === stage.key);
                  const latest = stagePhotos[0];
                  if (!latest) {
                    return (
                      <div
                        key={stage.key}
                        className="border border-dashed border-bo rounded-lg p-3 bg-slate-50/70 flex flex-col justify-between min-h-[140px]"
                      >
                        <div className="text-[11px] font-semibold text-mu">
                          {stage.step}. {stage.label}
                        </div>
                        <p className="text-[11px] text-mu">Awaiting site photo</p>
                      </div>
                    );
                  }
                  const gpsCheck =
                    latest.gpsStatus
                      ? {
                          status: latest.gpsStatus,
                          distanceKm: latest.gpsDistanceKm ?? null,
                        }
                      : verifyPhotoAgainstProjectGps(latest.lat, latest.lng, project);
                  const showImage = !lowBandwidthMode || Boolean(loadedLowBwIds[latest.id]);

                  return (
                    <div
                      key={stage.key}
                      className="border border-bo rounded-lg overflow-hidden bg-white flex flex-col"
                    >
                      {showImage ? (
                        <button
                          type="button"
                          onClick={() => openPhotoInLightbox(latest)}
                          className="relative h-28 w-full bg-slate-100 overflow-hidden cursor-pointer group"
                          title="Open full size milestone photo"
                        >
                          <img
                            src={latest.imageUrl}
                            alt={latest.caption || stage.label}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                          />
                          <span className="absolute bottom-1.5 right-1.5 bg-slate-900/75 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                            <Eye className="w-3 h-3" /> Open
                          </span>
                        </button>
                      ) : (
                        <div className="h-28 w-full bg-slate-100 flex flex-col items-center justify-center p-2 text-center gap-1.5">
                          <span className="text-[10px] text-mu">Low-Bandwidth Mode</span>
                          <button
                            type="button"
                            onClick={() => setLoadedLowBwIds((prev) => ({ ...prev, [latest.id]: true }))}
                            className="px-2.5 py-1 rounded bg-white border border-bo text-[11px] font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                          >
                            Load Photo
                          </button>
                        </div>
                      )}

                      <div className="p-2.5 space-y-1.5 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-[11px] font-semibold text-ink">
                            {stage.step}. {stage.label}
                          </div>
                          <p className="text-[11px] text-mu line-clamp-2 mt-0.5">
                            {latest.caption || 'Site milestone progress'}
                          </p>
                        </div>

                        <div className="space-y-1 pt-1 border-t border-bo/60">
                          <div className="text-[10px] text-mu font-mono tabular-nums">
                            {latest.takenAt} · {latest.uploadedBy}
                            {latest.linkedIpcNumber ? ` · ${latest.linkedIpcNumber}` : ''}
                          </div>
                          {gpsCheck.status === 'verified' ? (
                            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 tabular-nums">
                              <CheckCircle className="w-3 h-3 shrink-0" />
                              <span>
                                GPS Verified{gpsCheck.distanceKm != null ? ` (${gpsCheck.distanceKm} km)` : ''}
                                {latest.accuracyMeters ? ` · ±${latest.accuracyMeters}m` : ''}
                              </span>
                            </div>
                          ) : gpsCheck.status === 'mismatch' ? (
                            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-700 tabular-nums">
                              <ShieldAlert className="w-3 h-3 shrink-0" />
                              <span>
                                Outside Site ({gpsCheck.distanceKm} km)
                              </span>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1 text-[10px] font-medium text-mu">
                              <Navigation className="w-3 h-3 shrink-0" />
                              <span>No GPS metadata</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Community Site Verification Check-In */}
          {onSiteVerify && (
            <div className="space-y-3 border-t border-bo pt-5" data-testid="community-site-verification">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-serif font-bold text-sm text-ink">
                    Community Site Verification Check-In
                  </h4>
                  <p className="text-[11px] text-mu">
                    Visited this project site in {project.constituency}? Confirm physical progress or flag an inspection need.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-mu tabular-nums">
                  {(siteVerification?.verifiedCount || 0) + (siteVerification?.flaggedCount || 0)} community check-ins
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onSiteVerify('verified')}
                  aria-pressed={siteVerification?.myVote === 'verified'}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    siteVerification?.myVote === 'verified'
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-slate-50 border-bo text-ink hover:bg-emerald-50 hover:border-emerald-300'
                  }`}
                >
                  <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Verified On-Site ({siteVerification?.verifiedCount || 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSiteVerify('issue')}
                  aria-pressed={siteVerification?.myVote === 'issue'}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    siteVerification?.myVote === 'issue'
                      ? 'bg-red-700 border-red-700 text-white'
                      : 'bg-slate-50 border-bo text-ink hover:bg-red-50 hover:border-red-300'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Needs Inspection ({siteVerification?.flaggedCount || 0})</span>
                </button>
              </div>
            </div>
          )}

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

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
