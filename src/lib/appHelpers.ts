import { Application, Project, ProjectRequest, Report } from '../types';
import { ConstituencyInfo } from '../constituencies';
import {
  buildConstituencyMpMap,
  calculateProjectMetrics,
  DashboardSummary,
  resolveProjectMp,
} from './cdfCalculations';

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|jfif|tiff?)$/i;
const VIDEO_EXT_REGEX = /\.(mp4|webm|mov|m4v|avi|mkv|ogv|3gp)$/i;
const AUDIO_EXT_REGEX = /\.(mp3|wav|ogg|m4a|aac|flac)$/i;
const EXCEL_EXT_REGEX = /\.(xlsx?|xlsm|xlsb|csv|ods)$/i;
const PDF_EXT_REGEX = /\.pdf$/i;

export type AttachmentKind = 'image' | 'video' | 'pdf' | 'excel' | 'audio' | 'document';

/**
 * Checks whether a selected file is an image even if a mobile browser
 * omits `file.type` (empty string) or marks it `application/octet-stream`.
 */
export function isImageFile(fileName: string, mimeType: string): boolean {
  const mime = (mimeType || '').trim().toLowerCase();
  if (mime.startsWith('image/')) return true;
  if ((!mime || mime === 'application/octet-stream') && IMAGE_EXT_REGEX.test((fileName || '').trim())) {
    return true;
  }
  return false;
}

/**
 * Determines the visual/preview category for any uploaded file.
 */
export function getAttachmentKind(
  fileName: string,
  mimeType: string,
  urlOrDataUrl?: string
): AttachmentKind {
  const name = (fileName || '').trim();
  const mime = (mimeType || '').trim().toLowerCase();
  const src = (urlOrDataUrl || '').trim().toLowerCase();

  if (isImageFile(name, mime) || src.startsWith('data:image/')) return 'image';
  if (mime.startsWith('video/') || src.startsWith('data:video/') || VIDEO_EXT_REGEX.test(name)) return 'video';
  if (mime === 'application/pdf' || src.startsWith('data:application/pdf') || PDF_EXT_REGEX.test(name)) return 'pdf';
  if (
    EXCEL_EXT_REGEX.test(name) ||
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime === 'text/csv'
  ) {
    return 'excel';
  }
  if (mime.startsWith('audio/') || src.startsWith('data:audio/') || AUDIO_EXT_REGEX.test(name)) return 'audio';
  return 'document';
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Generates the next sequential ID (e.g. RPT-004, REQ-012, APP-005, P240)
 * using the maximum existing numeric suffix so deleted records or scoped
 * admin lists never cause overwriting collisions.
 */
export function generateNextSequentialId(
  prefix: string,
  existingIds: Array<string | undefined | null>,
  padLength = 3
): string {
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matcher = new RegExp(`^${escapedPrefix}(\\d+)$`, 'i');
  const maxNum = existingIds.reduce((max, id) => {
    if (!id) return max;
    const match = matcher.exec(id.trim());
    if (!match) return max;
    const num = parseInt(match[1], 10);
    return Number.isFinite(num) ? Math.max(max, num) : max;
  }, 0);
  return `${prefix}${String(maxNum + 1).padStart(padLength, '0')}`;
}

/**
 * Recursively strips `undefined` object properties so Firestore `setDoc` /
 * `updateDoc` calls never fail with "Unsupported field value: undefined".
 */
export function sanitizeForFirestore<T>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = sanitizeForFirestore(val);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Estimates serialized UTF-8 payload byte size for Firestore 1 MiB (1,048,576 bytes)
 * document size safety checks before committing attachments.
 */
export function estimateDocumentBytes(docData: unknown): number {
  const json = JSON.stringify(sanitizeForFirestore(docData)) || '';
  return new TextEncoder().encode(json).length;
}

/**
 * Produces a lightweight snapshot for Gemini / AI REST routes with base64 media
 * strings (`dataUrl`, `photoUrl`) stripped and all project financials/MPs synchronized
 * with live CDF calculations.
 */
export function buildCompactAiContext(params: {
  projects?: Project[];
  reports?: Report[];
  requests?: ProjectRequest[];
  applications?: Application[];
  constituencies?: ConstituencyInfo[];
  summary?: DashboardSummary;
}) {
  const mpMap = buildConstituencyMpMap(params.constituencies || []);
  const projects = (params.projects || []).map((p) => {
    const logs = p.dailyLogs || [];
    const attachmentCount = logs.reduce((sum, l) => sum + (l.attachments?.length || 0), 0);
    const m = calculateProjectMetrics(p);
    return {
      id: p.id,
      name: p.name,
      constituency: p.constituency,
      province: p.province,
      sector: p.sector,
      budget: m.budget,
      spent: m.spent,
      remaining: m.remaining,
      pct: m.pct,
      transparencyPct: m.transparencyPct,
      status: p.status,
      mp: resolveProjectMp(p, mpMap),
      contractor: m.latestContractor || p.contractor,
      dailyLogCount: logs.length,
      attachmentCount,
      dailyLogs: logs.slice(0, 10).map((l) => ({
        date: l.date,
        amount: l.amount,
        whereItGoes: l.whereItGoes,
        materialsUsed: l.materialsUsed,
        contractorName: l.contractorName,
        attachmentCount: l.attachments?.length || 0,
      })),
    };
  });

  const reports = (params.reports || []).map((r) => ({
    id: r.id,
    constituency: r.constituency,
    type: r.type,
    proj: r.proj,
    amount: r.amount,
    desc: r.desc,
    date: r.date,
    status: r.status,
    acc: r.acc,
    hasEvidencePhoto: Boolean(r.photoUrl),
  }));

  const requests = (params.requests || []).map((req) => ({
    id: req.id,
    constituency: req.constituency,
    sector: req.sector,
    name: req.name,
    cost: req.cost,
    beneficiaries: req.beneficiaries,
    desc: req.desc,
    date: req.date,
    status: req.status,
    votes: req.votes || 0,
    rejects: req.rejects || 0,
  }));

  const applications = (params.applications || []).map((app) => ({
    id: app.id,
    category: app.category,
    applicantName: app.applicantName,
    nrc: app.nrc,
    constituency: app.constituency,
    amount: app.amount,
    purpose: app.purpose,
    status: app.status,
    date: app.date,
  }));

  const summary = params.summary
    ? {
        constituenciesCount: params.summary.constituenciesCount,
        totalConstituencyAllocation: params.summary.totalConstituencyAllocation,
        avgConstituencyAllocation: params.summary.avgConstituencyAllocation,
        totalProjectBudget: params.summary.totalProjectBudget,
        totalDisbursed: params.summary.totalDisbursed,
        totalAllocationRemaining: params.summary.totalAllocationRemaining,
        totalProjectRemaining: params.summary.totalProjectRemaining,
        disbursementRatioPct: params.summary.disbursementRatioPct,
        avgProjectTransparencyPct: params.summary.avgProjectTransparencyPct,
        avgConstituencyTransparencyPct: params.summary.avgConstituencyTransparencyPct,
        projectsCount: params.summary.projectsCount,
        plannedCount: params.summary.plannedCount,
        ongoingCount: params.summary.ongoingCount,
        completeCount: params.summary.completeCount,
        stalledCount: params.summary.stalledCount,
        reportsCount: params.summary.reportsCount,
        accReportsCount: params.summary.accReportsCount,
        requestsCount: params.summary.requestsCount,
        applicationsCount: params.summary.applicationsCount,
      }
    : undefined;

  return { projects, reports, requests, applications, ...(summary ? { summary } : {}) };
}
