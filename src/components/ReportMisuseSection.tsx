import React, { useState, useEffect } from 'react';
import { Camera, Eye, Lock, Shield, ShieldCheck, X } from 'lucide-react';
import { ConstituencyInfo } from '../constituencies';
import { processEvidencePhoto, resolvePreviewBlobUrl } from '../lib/imageUtils';
import { QrVerificationPass } from './QrVerificationPass';

export interface ReportDraftSubmission {
  constituency: string;
  type: string;
  proj: string;
  amount: string;
  contact: string;
  email: string;
  desc: string;
  acc: boolean;
  photoUrl?: string | null;
}

interface ReportMisuseSectionProps {
  constituencies: ConstituencyInfo[];
  onSubmitReport: (payload: ReportDraftSubmission) => Promise<{ ok: boolean; reportId?: string; message: string }>;
  onPreviewPhoto?: (dataUrl: string) => void;
  onOpenLiveDashboard?: (refId: string) => void;
}

const readInitialReportDraft = () => {
  try {
    const raw = sessionStorage.getItem('cdf_report_draft');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const ReportMisuseSection: React.FC<ReportMisuseSectionProps> = ({
  constituencies,
  onSubmitReport,
  onPreviewPhoto,
  onOpenLiveDashboard,
}) => {
  const initialDraft = readInitialReportDraft();
  const [reportConst, setReportConst] = useState<string>(
    () => initialDraft?.reportConst || constituencies[0]?.name || 'Lusaka Central'
  );
  const [reportType, setReportType] = useState<string>(
    initialDraft?.reportType || 'Project not started (funds released)'
  );
  const [reportProj, setReportProj] = useState<string>(initialDraft?.reportProj || '');
  const [reportAmount, setReportAmount] = useState<string>(initialDraft?.reportAmount || '');
  const [reportDesc, setReportDesc] = useState<string>(initialDraft?.reportDesc || '');
  const [reportContact, setReportContact] = useState<string>(initialDraft?.reportContact || '');
  const [reportEmail, setReportEmail] = useState<string>(initialDraft?.reportEmail || '');
  const [reportAcc, setReportAcc] = useState<boolean>(Boolean(initialDraft?.reportAcc));
  const [reportPhoto, setReportPhoto] = useState<string | null>(initialDraft?.reportPhoto || null);
  const [reportPhotoError, setReportPhotoError] = useState('');
  const [uploadingReportPhoto, setUploadingReportPhoto] = useState(false);
  const [localPreviewOpen, setLocalPreviewOpen] = useState(false);
  const onOpenLiveDashboardProp = onOpenLiveDashboard;
  const [submitting, setSubmitting] = useState(false);
  const [reportFeedback, setReportFeedback] = useState('');
  const [lastSubmittedReport, setLastSubmittedReport] = useState<{
    id: string;
    title: string;
    constituency: string;
  } | null>(null);

  useEffect(() => {
    if (!reportConst && constituencies.length > 0) {
      setReportConst(constituencies[0].name);
    }
  }, [constituencies, reportConst]);

  useEffect(() => {
    const hasDraft = Boolean(
      reportDesc || reportProj || reportAmount || reportContact || reportEmail || reportPhoto || reportAcc
    );
    const persistReportDraft = () => {
      try {
        if (hasDraft) {
          sessionStorage.setItem(
            'cdf_report_draft',
            JSON.stringify({
              reportDesc,
              reportConst,
              reportType,
              reportProj,
              reportAmount,
              reportContact,
              reportEmail,
              reportAcc,
              reportPhoto,
            })
          );
        } else {
          sessionStorage.removeItem('cdf_report_draft');
        }
      } catch {
        // Ignore quota errors
      }
    };
    if (!reportPhoto) {
      persistReportDraft();
      return;
    }
    const timer = window.setTimeout(persistReportDraft, 250);
    return () => window.clearTimeout(timer);
  }, [reportDesc, reportConst, reportType, reportProj, reportAmount, reportContact, reportEmail, reportAcc, reportPhoto]);

  const handleReportPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setReportPhotoError('');
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    setUploadingReportPhoto(true);
    try {
      const { dataUrl } = await processEvidencePhoto(file);
      setReportPhoto(dataUrl);
    } catch (err: any) {
      setReportPhotoError(err?.message || 'Could not read that image file.');
    } finally {
      setUploadingReportPhoto(false);
      if (inputEl) inputEl.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportFeedback('');
    if (!reportDesc || reportDesc.trim().length < 20) {
      setReportFeedback('Please describe the issue with at least 20 characters.');
      return;
    }
    const cleanEmail = reportEmail.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setReportFeedback('Please enter a valid email address or leave email blank to stay anonymous.');
      return;
    }

    const targetConst = reportConst || constituencies[0]?.name || 'Lusaka Central';
    setSubmitting(true);
    try {
      const result = await onSubmitReport({
        constituency: targetConst,
        type: reportType,
        proj: reportProj.trim(),
        amount: reportAmount.trim(),
        contact: reportContact.trim(),
        email: cleanEmail,
        desc: reportDesc.trim(),
        acc: reportAcc,
        photoUrl: reportPhoto,
      });
      setReportFeedback(result.message);
      if (result.ok) {
        if (result.reportId) {
          setLastSubmittedReport({
            id: result.reportId,
            title: `${reportType}${reportProj.trim() ? ` — ${reportProj.trim()}` : ''}`,
            constituency: targetConst,
          });
        }
        setReportDesc('');
        setReportProj('');
        setReportAmount('');
        setReportContact('');
        setReportEmail('');
        setReportAcc(false);
        setReportPhoto(null);
        setReportPhotoError('');
        try {
          sessionStorage.removeItem('cdf_report_draft');
        } catch {}
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 bg-white border border-bo rounded-lg text-sm text-ink focus:outline-none focus:border-red-600 transition-colors';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 bg-white border border-bo rounded-xl p-6 space-y-5">
        <div className="border-b border-bo pb-4">
          <h3 className="font-serif font-bold text-lg text-ink flex items-center gap-2">
            <Shield className="w-5 h-5 text-red-700" />
            <span>Secure Whistleblowing System</span>
          </h3>
          <p className="text-xs text-mu mt-1">
            Submit suspected CDF misallocations, ghost contractors, and tender irregularities directly to oversight officers.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-ink font-medium block">Target Constituency *</label>
              <select
                value={reportConst}
                onChange={(e) => setReportConst(e.target.value)}
                className={inputClass}
              >
                {constituencies.map((c) => (
                  <option key={`${c.name}-${c.province}`} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-ink font-medium block">Issue Classification *</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className={inputClass}
              >
                <option>Project not started (funds released)</option>
                <option>Project abandoned mid-construction</option>
                <option>Inflated contractor costs</option>
                <option>Funds not accounted for</option>
                <option>Nepotism / tender irregularity</option>
                <option>MP diverting funds</option>
                <option>Ghost project</option>
                <option>Other misconduct</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-ink font-medium block">Project Name (if known)</label>
              <input
                type="text"
                placeholder="e.g. Matero Clinic Repair"
                value={reportProj}
                onChange={(e) => setReportProj(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-ink font-medium block">Estimated Damaged Funds (ZMW)</label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 500000"
                value={reportAmount}
                onChange={(e) => setReportAmount(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-ink font-medium block">Incident Description (Be Specific) *</label>
            <textarea
              rows={4}
              placeholder="State what you witnessed. Include dates, company names, and specific site remarks..."
              value={reportDesc}
              onChange={(e) => setReportDesc(e.target.value)}
              className={`${inputClass} resize-none`}
            />
          </div>

          <div className="space-y-2">
            <span className="text-xs text-ink font-medium block">Attach Evidence Photo (optional)</span>
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="report-evidence-upload"
                aria-disabled={uploadingReportPhoto}
                className={`inline-flex items-center gap-2 bg-slate-50 hover:bg-slate-100 border border-bo text-ink font-medium text-xs px-4 py-2 rounded-lg cursor-pointer transition-colors ${
                  uploadingReportPhoto ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <Camera className="w-4 h-4 text-red-700" />
                <span>{uploadingReportPhoto ? 'Compressing photo...' : 'Choose Photo or Camera'}</span>
              </label>
              <span className="text-xs text-mu">
                Auto-compressed cleanly without reloading the page.
              </span>
            </div>
            {reportPhotoError && (
              <p className="text-xs text-red-700">{reportPhotoError}</p>
            )}
            {reportPhoto && (
              <div className="relative inline-block mt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onPreviewPhoto) {
                      onPreviewPhoto(reportPhoto);
                    } else {
                      setLocalPreviewOpen(true);
                    }
                  }}
                  className="group relative block rounded-lg overflow-hidden border border-bo hover:border-red-600 cursor-pointer transition-colors"
                  title="Click to open full image"
                >
                  <img src={reportPhoto} alt="Evidence preview" className="h-28 w-auto max-w-[220px] object-cover" />
                  <span className="absolute bottom-1.5 left-1.5 bg-black/70 text-white text-[10px] font-semibold px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                    <Eye className="w-3 h-3" /> Open
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => { setReportPhoto(null); setReportPhotoError(''); setLocalPreviewOpen(false); }}
                  className="absolute -top-2 -right-2 bg-red-700 hover:bg-red-800 text-white rounded-full w-6 h-6 flex items-center justify-center cursor-pointer shadow-sm"
                  aria-label="Remove photo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-ink font-medium block">Optional Contact Details (Blank for Anonymous)</label>
              <input
                type="text"
                placeholder="e.g. 097xxxxxxx"
                value={reportContact}
                onChange={(e) => setReportContact(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-ink font-medium block">
                Email Address <span className="text-mu font-normal">(optional outcome alerts)</span>
              </label>
              <input
                type="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="e.g. yourname@gmail.com"
                value={reportEmail}
                onChange={(e) => setReportEmail(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <input
              type="checkbox"
              id="flagAcc"
              checked={reportAcc}
              onChange={(e) => setReportAcc(e.target.checked)}
              className="w-4 h-4 rounded accent-red-700 cursor-pointer"
            />
            <label htmlFor="flagAcc" className="text-xs font-medium text-ink select-none cursor-pointer">
              Simultaneously flag report directly to Anti-Corruption Commission (ACC)
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting || uploadingReportPhoto}
            className="w-full bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white font-semibold text-sm rounded-lg py-2.5 px-4 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            <span>{submitting ? 'Encrypting & Dispatching...' : 'Submit Encrypted Misuse Report'}</span>
          </button>

          {reportFeedback && (
            <div
              className={`p-3.5 rounded-lg border text-xs font-medium ${
                reportFeedback.startsWith('✅')
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {reportFeedback}
            </div>
          )}

          {lastSubmittedReport && (
            <QrVerificationPass
              refId={lastSubmittedReport.id}
              kindLabel="Whistleblower Report"
              title={lastSubmittedReport.title}
              constituency={lastSubmittedReport.constituency}
              status="Received"
              stageLabel="Received"
              maskedIdentity="Identity Confidential"
              onOpenLiveDashboard={onOpenLiveDashboardProp}
              compact
            />
          )}
        </form>

        {/* Kept strictly outside <form> to avoid browser form reset / submit quirks */}
        <input
          id="report-evidence-upload"
          type="file"
          accept="image/*"
          disabled={uploadingReportPhoto}
          onChange={handleReportPhotoChange}
          className="sr-only"
          aria-label="Attach evidence photo"
        />

        {localPreviewOpen && reportPhoto && (() => {
          const resolved = resolvePreviewBlobUrl(reportPhoto, 'image/jpeg');
          return (
            <div
              className="fixed inset-0 bg-black/85 z-[60] flex items-center justify-center p-4"
              onClick={() => setLocalPreviewOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Evidence image preview"
            >
              <div
                className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
                  <span className="text-xs font-semibold">Evidence Photo</span>
                  <div className="flex items-center gap-2">
                    <a
                      href={resolved.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-lg font-medium"
                    >
                      Open Full Size
                    </a>
                    <button
                      type="button"
                      onClick={() => setLocalPreviewOpen(false)}
                      className="text-white/80 hover:text-white cursor-pointer"
                      aria-label="Close photo preview"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
                <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[78vh] overflow-auto">
                  <img src={reportPhoto} alt="Evidence full preview" className="max-w-full max-h-[70vh] rounded-lg object-contain shadow" />
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      <aside className="lg:col-span-4 space-y-4">
        <div className="bg-white border border-bo rounded-xl p-5 space-y-3">
          <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-forest" />
            <span>Whistleblowing Protection</span>
          </h4>
          <p className="text-xs text-mu leading-relaxed">
            All submissions are encrypted in transit and stored securely in the oversight ledger. Leaving phone and email fields blank guarantees full reporter anonymity.
          </p>
          <div className="border-t border-bo pt-3 text-xs text-mu space-y-1">
            <div className="font-medium text-ink">ACC Toll-Free Hotline</div>
            <div className="font-mono text-ink">0800 302 302 · SMS 4747</div>
          </div>
        </div>
      </aside>
    </div>
  );
};
