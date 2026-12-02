import React, { useState, useEffect, useRef } from 'react';
import { Shield } from 'lucide-react';
import { ConstituencyInfo } from '../constituencies';
import { processEvidencePhoto } from '../lib/imageUtils';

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
  onSubmitReport: (payload: ReportDraftSubmission) => Promise<{ ok: boolean; message: string }>;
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
  const [submitting, setSubmitting] = useState(false);
  const [reportFeedback, setReportFeedback] = useState('');
  const reportFileInputRef = useRef<HTMLInputElement | null>(null);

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

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
      <div className="md:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
        <div className="border-b border-bo pb-3">
          <h3 className="font-serif font-bold text-lg text-red-700 flex items-center gap-2">
            <Shield className="w-5 h-5 text-red-600" /> Secure Whistleblowing System
          </h3>
          <p className="text-xs text-mu mt-1">
            Submit suspected CDF misallocations, ghost contractors, and tender irregularities. Reports are sent securely.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-mu font-semibold block">Target Constituency *</label>
              <select
                value={reportConst}
                onChange={(e) => setReportConst(e.target.value)}
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-red-500"
              >
                {constituencies.map((c) => (
                  <option key={`${c.name}-${c.province}`} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-mu font-semibold block">Issue Classification *</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-red-500"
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
            <div className="space-y-1">
              <label className="text-xs text-mu font-semibold block">Project Name (if known)</label>
              <input
                type="text"
                placeholder="e.g. Matero Clinic Repair"
                value={reportProj}
                onChange={(e) => setReportProj(e.target.value)}
                className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-red-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-mu font-semibold block">Estimated Damaged Funds (ZMW)</label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 500000"
                value={reportAmount}
                onChange={(e) => setReportAmount(e.target.value)}
                className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-red-500"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-mu font-semibold block">Incident Description (Be Specific) *</label>
            <textarea
              rows={4}
              placeholder="State what you witnessed. Include dates, company names, specific site remarks..."
              value={reportDesc}
              onChange={(e) => setReportDesc(e.target.value)}
              className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-red-500 resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-mu font-semibold block">📸 Attach Evidence Photo (optional)</span>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={uploadingReportPhoto}
                onClick={(ev) => {
                  ev.preventDefault();
                  ev.stopPropagation();
                  reportFileInputRef.current?.click();
                }}
                className="inline-flex items-center gap-1.5 bg-red-50 hover:bg-red-100 disabled:opacity-60 border border-red-200 text-red-700 font-semibold text-xs px-3.5 py-2 rounded-xl cursor-pointer transition-colors"
              >
                <span>{uploadingReportPhoto ? 'Compressing photo...' : 'Choose Photo / Camera'}</span>
              </button>
              <span className="text-[11px] text-mu">
                Auto-compressed cleanly without reloading the page.
              </span>
            </div>
            {reportPhotoError && (
              <p className="text-[11px] text-red-600">{reportPhotoError}</p>
            )}
            {reportPhoto && (
              <div className="relative inline-block mt-2">
                <img src={reportPhoto} alt="Evidence preview" className="h-28 rounded-lg border border-bo object-cover" />
                <button
                  type="button"
                  onClick={() => { setReportPhoto(null); setReportPhotoError(''); }}
                  className="absolute -top-2 -right-2 bg-red-600 hover:bg-red-700 text-white rounded-full w-5 h-5 flex items-center justify-center text-[10px] cursor-pointer"
                  aria-label="Remove photo"
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs text-mu font-semibold block">Optional Contact Details (Stay Blank for Anonymous)</label>
            <input
              type="text"
              placeholder="e.g. 097xxxxxxx (Fully anonymous if empty)"
              value={reportContact}
              onChange={(e) => setReportContact(e.target.value)}
              className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-red-500"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs text-mu font-semibold block">
              Email Address <span className="text-red-600 font-bold">(optional — so admin can notify you of the outcome)</span>
            </label>
            <input
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="e.g. yourname@gmail.com — leave blank to stay fully anonymous"
              value={reportEmail}
              onChange={(e) => setReportEmail(e.target.value)}
              className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-red-500"
            />
            <p className="text-[10px] text-mu">
              When the admin updates your report status (Under Review, Escalated to ACC, Closed), you will receive an email notification at this address.
            </p>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="flagAcc"
              checked={reportAcc}
              onChange={(e) => setReportAcc(e.target.checked)}
              className="w-4 h-4 rounded text-red-600 focus:ring-red-500 cursor-pointer"
            />
            <label htmlFor="flagAcc" className="text-xs font-semibold text-mu select-none cursor-pointer">
              Simultaneously flag report directly to Anti-Corruption Commission (ACC)
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting || uploadingReportPhoto}
            className="w-full bg-red-700 hover:bg-red-600 disabled:opacity-60 text-white font-medium text-sm rounded-xl py-3 shadow transition-colors cursor-pointer"
          >
            {submitting ? 'Encrypting & Dispatching...' : 'Submit Encrypted Misuse Report 🔒'}
          </button>

          {reportFeedback && (
            <div
              className={`p-4 rounded-xl text-xs font-medium ${
                reportFeedback.startsWith('✅') ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
              }`}
            >
              {reportFeedback}
            </div>
          )}
        </form>

        {/* Kept strictly outside <form> to avoid browser form reset / submit quirks */}
        <input
          ref={reportFileInputRef}
          type="file"
          accept="image/*"
          onChange={handleReportPhotoChange}
          className="hidden"
          aria-label="Attach evidence photo"
        />
      </div>

      <div className="md:col-span-4 space-y-4">
        <div className="bg-white border border-bo rounded-2xl p-4 shadow-sm space-y-3">
          <h4 className="font-serif font-bold text-sm text-ink">💡 Whistleblowing Guarantee</h4>
          <p className="text-xs text-mu leading-relaxed">
            This tracker ensures that all submissions are stored securely in Firestore. Leaving personal details blank guarantees full anonymity.
          </p>
        </div>
      </div>
    </div>
  );
};
