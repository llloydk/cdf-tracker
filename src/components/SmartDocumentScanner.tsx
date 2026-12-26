import React, { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../lib/apiBase';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Loader2,
  QrCode,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import {
  extractSmartTrackingEntities,
  formatZambianNrc,
  normalizeTrackingSearchQuery,
} from '../lib/trackingCode';
import { resolvePublicDashboardBaseUrl } from '../lib/statusTracker';

export type SmartScanContext = 'tracking' | 'application' | 'receipt' | 'tender';

export interface SmartScanResult {
  documentType: string;
  confidence: string;
  source: 'qr' | 'text' | 'ai-ocr';
  nrc: string;
  trackingCodes: string[];
  referenceIds: string[];
  fullName: string;
  phone: string;
  email: string;
  tpin: string;
  constituency: string;
  ward: string;
  institutionOrBusiness: string;
  receiptOrVoucherNo: string;
  date: string;
  amountZmw: number;
  summary: string;
  warnings: string[];
  suggestedQuery: string;
}

interface SmartDocumentScannerProps {
  scanContext?: SmartScanContext;
  buttonLabel?: string;
  modalTitle?: string;
  modalSubtitle?: string;
  compact?: boolean;
  /** Restricts scanner copy and preview fields to open public CDF project QR codes. */
  publicOnly?: boolean;
  onApplyScan: (result: SmartScanResult) => void;
}

function resizeImageFileToDataUrl(file: File, maxWidth = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (!file.type.startsWith('image/')) {
        resolve(rawUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function detectQrInImageSource(source: ImageBitmapSource): Promise<string | null> {
  try {
    const Detector = (window as any).BarcodeDetector;
    if (!Detector) return null;
    const detector = new Detector({ formats: ['qr_code'] });
    const codes = await detector.detect(source);
    if (Array.isArray(codes) && codes.length > 0 && codes[0]?.rawValue) {
      return String(codes[0].rawValue).trim();
    }
  } catch {
    // BarcodeDetector not supported or no QR code found in frame
  }
  return null;
}

function buildResultFromText(rawText: string, source: 'qr' | 'text', documentType: string): SmartScanResult {
  const entities = extractSmartTrackingEntities(rawText);
  return {
    documentType,
    confidence: entities.suggestedQuery ? 'high' : 'low',
    source,
    nrc: entities.nrc || '',
    trackingCodes: entities.trackingCodes,
    referenceIds: entities.referenceIds,
    fullName: '',
    phone: entities.phone || '',
    email: entities.email || '',
    tpin: entities.tpin || '',
    constituency: '',
    ward: '',
    institutionOrBusiness: '',
    receiptOrVoucherNo: entities.receiptNo || '',
    date: '',
    amountZmw: entities.amountZmw || 0,
    summary: rawText.slice(0, 220),
    warnings: [],
    suggestedQuery: entities.suggestedQuery,
  };
}

export const SmartDocumentScanner: React.FC<SmartDocumentScannerProps> = ({
  scanContext = 'tracking',
  buttonLabel = 'Smart Scan NRC / QR / Doc',
  modalTitle,
  modalSubtitle,
  compact = false,
  publicOnly = false,
  onApplyScan,
}) => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'upload' | 'camera' | 'paste'>('upload');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [scanResult, setScanResult] = useState<SmartScanResult | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [qrSupported] = useState(() => typeof window !== 'undefined' && 'BarcodeDetector' in window);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const qrTimerRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (qrTimerRef.current !== null) {
      window.clearInterval(qrTimerRef.current);
      qrTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!open || mode !== 'camera') {
      stopCamera();
    }
    return () => stopCamera();
  }, [open, mode, stopCamera]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, stopCamera]);

  const finalizeScan = (res: SmartScanResult, autoCloseOnDirectMatch = false) => {
    setScanResult(res);
    if (autoCloseOnDirectMatch && res.suggestedQuery) {
      onApplyScan(res);
      stopCamera();
      setOpen(false);
    }
  };

  const runServerOcr = async (payload: {
    imageDataUrl?: string;
    mimeType?: string;
    fileName?: string;
    rawText?: string;
  }) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/gemini/smart-scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, scanContext }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok || !json?.extracted) {
        throw new Error(json?.error || 'Could not extract structured fields from this document.');
      }

      const ex = json.extracted;
      const mergedText = [
        ex.summary,
        ex.nrc,
        ...(ex.trackingCodes || []),
        ...(ex.referenceIds || []),
        ex.receiptOrVoucherNo,
        ex.phone,
        ex.email,
        ex.tpin,
      ]
        .filter(Boolean)
        .join(' ');
      const fallbackEntities = extractSmartTrackingEntities(mergedText);

      const normalizedTrk = Array.from(
        new Set(
          [...(ex.trackingCodes || []), ...fallbackEntities.trackingCodes].map((c: string) =>
            normalizeTrackingSearchQuery(c).toUpperCase()
          )
        )
      ).filter(Boolean);
      const normalizedRefs = Array.from(
        new Set([...(ex.referenceIds || []), ...fallbackEntities.referenceIds].map((r: string) => r.toUpperCase()))
      ).filter(Boolean);
      const normalizedNrc = formatZambianNrc(ex.nrc) || fallbackEntities.nrc || '';

      const suggestedQuery =
        normalizedTrk[0] ||
        normalizedRefs[0] ||
        normalizedNrc ||
        ex.tpin ||
        ex.email ||
        ex.phone ||
        ex.receiptOrVoucherNo ||
        ex.fullName ||
        '';

      const result: SmartScanResult = {
        documentType: ex.documentType || 'Scanned Document',
        confidence: ex.confidence || 'medium',
        source: 'ai-ocr',
        nrc: normalizedNrc,
        trackingCodes: normalizedTrk,
        referenceIds: normalizedRefs,
        fullName: ex.fullName || '',
        phone: ex.phone || fallbackEntities.phone || '',
        email: ex.email || fallbackEntities.email || '',
        tpin: ex.tpin || fallbackEntities.tpin || '',
        constituency: ex.constituency || '',
        ward: ex.ward || '',
        institutionOrBusiness: ex.institutionOrBusiness || '',
        receiptOrVoucherNo: ex.receiptOrVoucherNo || fallbackEntities.receiptNo || '',
        date: ex.date || '',
        amountZmw: Number(ex.amountZmw) || fallbackEntities.amountZmw || 0,
        summary: ex.summary || '',
        warnings: Array.isArray(ex.warnings) ? ex.warnings : [],
        suggestedQuery,
      };

      finalizeScan(result, false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Document scan failed. Please check the file or try pasting text.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setErrorMsg(null);
    setScanResult(null);

    try {
      if (file.type.startsWith('image/')) {
        const bitmap = await createImageBitmap(file).catch(() => null);
        if (bitmap) {
          const qrValue = await detectQrInImageSource(bitmap);
          bitmap.close();
          if (qrValue) {
            const qrResult = buildResultFromText(qrValue, 'qr', 'CDF QR Verification Pass');
            if (qrResult.suggestedQuery) {
              finalizeScan(qrResult, scanContext === 'tracking');
              return;
            }
          }
        }
      }

      const dataUrl = await resizeImageFileToDataUrl(file);
      await runServerOcr({
        imageDataUrl: dataUrl,
        mimeType: file.type || 'image/jpeg',
        fileName: file.name,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to read document file.');
    }
  };

  const startCamera = async () => {
    setErrorMsg(null);
    setScanResult(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not available in this browser context.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      if (qrSupported && scanContext === 'tracking') {
        qrTimerRef.current = window.setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          const qrVal = await detectQrInImageSource(videoRef.current);
          if (qrVal) {
            const parsed = buildResultFromText(qrVal, 'qr', 'Live Camera QR Pass');
            if (parsed.suggestedQuery) {
              finalizeScan(parsed, true);
            }
          }
        }, 450);
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Camera permission denied or unavailable. Upload an NRC photo/PDF or paste text instead.'
      );
      stopCamera();
    }
  };

  const handleCaptureCameraFrame = async () => {
    if (!videoRef.current || videoRef.current.readyState < 2) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const maxW = 1280;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const qrVal = await detectQrInImageSource(canvas);
    if (qrVal && scanContext === 'tracking') {
      const qrResult = buildResultFromText(qrVal, 'qr', 'Captured QR Pass');
      if (qrResult.suggestedQuery) {
        finalizeScan(qrResult, true);
        return;
      }
    }

    const frameUrl = canvas.toDataURL('image/jpeg', 0.86);
    stopCamera();
    await runServerOcr({
      imageDataUrl: frameUrl,
      mimeType: 'image/jpeg',
      fileName: 'camera-capture.jpg',
    });
  };

  const handleSmartTextParse = async (useAi: boolean) => {
    const clean = pastedText.trim();
    if (!clean) {
      setErrorMsg('Paste an NRC snippet, QR verification link, SMS receipt, or letter text first.');
      return;
    }
    setErrorMsg(null);
    if (!useAi) {
      const parsed = buildResultFromText(clean, 'text', 'Pasted QR / Tracking Text');
      if (
        !parsed.suggestedQuery &&
        !parsed.nrc &&
        !parsed.email &&
        !parsed.phone &&
        !parsed.tpin
      ) {
        // Fall back automatically to Gemini structured extraction for unstructured letters/slips
        await runServerOcr({ rawText: clean });
        return;
      }
      finalizeScan(parsed, false);
      return;
    }
    await runServerOcr({ rawText: clean });
  };

  const resolvedTitle =
    modalTitle ||
    (scanContext === 'application'
      ? 'Smart NRC & Supporting Document Auto-Fill'
      : scanContext === 'receipt'
        ? 'Smart Supplier Receipt & Invoice Scanner'
        : scanContext === 'tender'
          ? 'Smart Contractor TPIN, PACRA & NCC Scanner'
          : publicOnly
            ? 'Public Project QR Code Scanner'
            : 'Smart NRC, QR Pass & Document Tracking Scanner');

  const resolvedSubtitle =
    modalSubtitle ||
    (scanContext === 'application'
      ? 'Scan a Zambian NRC card, school admission letter, or cooperative certificate to populate applicant fields automatically.'
      : scanContext === 'receipt'
        ? 'Scan a supplier tax invoice or cash receipt to populate supplier name, receipt number, date, and ZMW amount.'
        : scanContext === 'tender'
          ? 'Scan a ZRA Tax Clearance, PACRA certificate, or NCC card to extract contractor details.'
          : publicOnly
            ? 'Scan a public CDF project QR pass or paste a project link to inspect open registry records. Other people’s personal requests, reports, applications, and bids are private.'
            : 'Scan a Zambian NRC, printed QR verification pass, CDF letter, or supplier receipt to look up live system records immediately.');

  return (
    <>
      <button
        type="button"
        data-testid={`smart-scan-trigger-${scanContext}`}
        onClick={() => {
          setErrorMsg(null);
          setScanResult(null);
          setOpen(true);
        }}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-bo bg-slate-50 hover:bg-emerald-50 hover:border-forest/50 active:scale-[0.98] text-ink font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 no-print ${
          compact ? 'min-h-[36px] px-2.5 py-1.5 text-[11px]' : 'min-h-[44px] px-3.5 py-2.5 text-xs'
        }`}
      >
        <ScanLine className="w-3.5 h-3.5 text-forest shrink-0" />
        <span>{buttonLabel}</span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={resolvedTitle}
          onClick={(e) => {
            e.stopPropagation();
            stopCamera();
            setOpen(false);
          }}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl border border-bo shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col animate-modal-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-2 pb-1 bg-slate-900 flex justify-center shrink-0" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-slate-600" />
            </div>
            {/* Header */}
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-slate-900 text-white flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-mono font-semibold text-emerald-300 uppercase tracking-wider">
                  <ScanLine className="w-3.5 h-3.5 shrink-0" />
                  <span>Smart Verification &amp; Document OCR</span>
                </div>
                <h3 className="font-serif font-bold text-base sm:text-lg text-white leading-snug">{resolvedTitle}</h3>
                <p className="text-xs text-slate-300">{resolvedSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setOpen(false);
                }}
                aria-label="Close smart scanner"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto overscroll-contain pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {/* Mode Switcher */}
              <div
                role="tablist"
                aria-label="Document scanner input mode"
                className="flex overflow-x-auto tab-scrollbar gap-1 p-1 bg-slate-100 border border-bo rounded-lg text-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'upload'}
                  onClick={() => setMode('upload')}
                  className={`flex-1 min-h-[44px] sm:min-h-[38px] py-2 px-3 rounded-md font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    mode === 'upload' ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>{publicOnly ? 'Upload QR Pass' : 'Upload NRC / Doc'}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'camera'}
                  onClick={() => setMode('camera')}
                  className={`flex-1 min-h-[44px] sm:min-h-[38px] py-2 px-3 rounded-md font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    mode === 'camera' ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>Camera QR Scan</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'paste'}
                  onClick={() => setMode('paste')}
                  className={`flex-1 min-h-[44px] sm:min-h-[38px] py-2 px-3 rounded-md font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    mode === 'paste' ? 'bg-white text-forest shadow-sm' : 'text-mu hover:text-ink'
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                  <span>Paste QR Link</span>
                </button>
              </div>

              {/* Upload Panel */}
              {mode === 'upload' && (
                <div className="border-2 border-dashed border-bo rounded-xl p-6 bg-slate-50/70 text-center space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleFileChange}
                    className="hidden"
                    data-testid="smart-scanner-file-input"
                  />
                  <div className="w-11 h-11 rounded-xl bg-white border border-bo mx-auto flex items-center justify-center">
                    <FileText className="w-5 h-5 text-forest" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-ink">
                      {publicOnly
                        ? 'Select a screenshot or photo of an open CDF project QR pass (JPG, PNG, PDF)'
                        : 'Select an NRC photo, QR pass screenshot, school admission slip, or supplier invoice (JPG, PNG, PDF)'}
                    </p>
                    <p className="text-[11px] text-mu">
                      {publicOnly
                        ? 'Public QR passes are decoded directly on your device. Personal requests, reports, and applications belonging to other people are blocked for privacy.'
                        : 'Printed QR passes are decoded locally first; NRC numbers, names, tracking codes, and receipt totals are read automatically.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-lg bg-forest hover:bg-leaf disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{busy ? 'Scanning Document...' : 'Choose Image or PDF'}</span>
                  </button>
                </div>
              )}

              {/* Camera Panel */}
              {mode === 'camera' && (
                <div className="border border-bo rounded-xl p-4 bg-slate-50 space-y-3">
                  <div className="relative bg-slate-950 rounded-lg overflow-hidden aspect-video flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                    />
                    {!cameraActive && (
                      <div className="text-center p-4 space-y-2">
                        <QrCode className="w-8 h-8 text-emerald-400 mx-auto" />
                        <p className="text-xs text-slate-300">
                          {publicOnly
                            ? 'Point your camera at a public Zambia CDF project QR code to open its live ledger.'
                            : 'Point your camera at a Zambia CDF QR Verification Pass or a clear Zambian NRC / receipt.'}
                        </p>
                        <button
                          type="button"
                          onClick={startCamera}
                          className="px-4 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold cursor-pointer"
                        >
                          Enable Camera
                        </button>
                      </div>
                    )}
                  </div>
                  {cameraActive && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-mu">
                        {qrSupported
                          ? publicOnly
                            ? 'Auto-detecting public project QR codes live.'
                            : 'Auto-detecting QR codes live. Click Capture Frame to read printed NRCs or receipts.'
                          : 'Hold the QR code steady and click Capture & Extract.'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleCaptureCameraFrame}
                          className="px-3.5 py-2 rounded-lg bg-forest hover:bg-leaf disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                          <span>{busy ? 'Reading Frame...' : 'Capture & Extract'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="px-3 py-2 rounded-lg border border-bo bg-white text-xs font-semibold text-mu hover:text-ink cursor-pointer"
                        >
                          Stop
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Paste Panel */}
              {mode === 'paste' && (
                <div className="space-y-2.5">
                  <label htmlFor="smart-scan-paste-area" className="text-xs font-semibold text-ink block">
                    {publicOnly
                      ? 'Paste a Public Project QR URL or Project Code'
                      : 'Paste QR URL, SMS Confirmation, NRC Text, or Letter Excerpt'}
                  </label>
                  <textarea
                    id="smart-scan-paste-area"
                    rows={4}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder={
                      publicOnly
                        ? `e.g. ${resolvePublicDashboardBaseUrl()}?track=TRK-P001-XXXX or P001`
                        : `e.g. ${resolvePublicDashboardBaseUrl()}?track=TRK-REQ-010-A5WP or Applicant Mwansa Chola NRC 234561/10/1 Phone 0977451209`
                    }
                    className="w-full p-3 border border-bo rounded-lg text-xs font-mono bg-slate-50 focus:bg-white focus:outline-none focus:border-forest"
                  />
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSmartTextParse(false)}
                      className="px-3.5 py-2 rounded-lg bg-forest hover:bg-leaf disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                    >
                      {publicOnly ? 'Extract Project Code' : 'Extract Tracking & NRC Fields'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSmartTextParse(true)}
                      className="px-3.5 py-2 rounded-lg border border-bo bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-ink cursor-pointer"
                    >
                      {busy ? 'Analyzing...' : 'Deep Document Parse'}
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="bg-red-50 border border-red-200 text-red-900 rounded-lg p-3 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {scanResult && (
                <div
                  data-testid="smart-scanner-result"
                  className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/70 pb-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>{scanResult.documentType}</span>
                    </div>
                    <span className="font-mono text-[10px] uppercase text-emerald-800 font-semibold">
                      Confidence: {scanResult.confidence} · {scanResult.source}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    {scanResult.trackingCodes.length > 0 && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">Tracking Code</span>
                        <strong className="font-mono text-forest">{scanResult.trackingCodes.join(', ')}</strong>
                      </div>
                    )}
                    {scanResult.referenceIds.length > 0 && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">Reference ID</span>
                        <strong className="font-mono text-ink">{scanResult.referenceIds.join(', ')}</strong>
                      </div>
                    )}
                    {!publicOnly && scanResult.nrc && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">NRC Number</span>
                        <strong className="font-mono text-ink">{scanResult.nrc}</strong>
                      </div>
                    )}
                    {!publicOnly && scanResult.fullName && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">Full Name</span>
                        <strong className="text-ink">{scanResult.fullName}</strong>
                      </div>
                    )}
                    {!publicOnly && scanResult.phone && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">Phone</span>
                        <strong className="font-mono text-ink">{scanResult.phone}</strong>
                      </div>
                    )}
                    {!publicOnly && scanResult.email && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">Email</span>
                        <strong className="text-ink break-all">{scanResult.email}</strong>
                      </div>
                    )}
                    {!publicOnly && scanResult.tpin && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">ZRA TPIN</span>
                        <strong className="font-mono text-ink">{scanResult.tpin}</strong>
                      </div>
                    )}
                    {scanResult.institutionOrBusiness && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">Organization / School</span>
                        <strong className="text-ink">{scanResult.institutionOrBusiness}</strong>
                      </div>
                    )}
                    {scanResult.receiptOrVoucherNo && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">Receipt / Voucher</span>
                        <strong className="font-mono text-ink">{scanResult.receiptOrVoucherNo}</strong>
                      </div>
                    )}
                    {scanResult.amountZmw > 0 && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">Amount (ZMW)</span>
                        <strong className="font-mono text-ink tabular-nums">
                          K{scanResult.amountZmw.toLocaleString()}
                        </strong>
                      </div>
                    )}
                    {scanResult.constituency && (
                      <div>
                        <span className="text-[10px] text-mu block uppercase">Constituency</span>
                        <strong className="text-ink">{scanResult.constituency}</strong>
                      </div>
                    )}
                  </div>

                  {scanResult.warnings.length > 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-[11px] text-amber-950">
                      <span className="font-semibold">Notes: </span>
                      <span>{scanResult.warnings.join(' · ')}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      data-testid="smart-scanner-apply-btn"
                      onClick={() => {
                        onApplyScan(scanResult);
                        stopCamera();
                        setOpen(false);
                      }}
                      className="px-4 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold cursor-pointer"
                    >
                      {scanContext === 'tracking' ? 'Track Record Now' : 'Auto-Fill Fields'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
