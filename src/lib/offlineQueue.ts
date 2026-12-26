import { Announcement, DeletedProjectRequest, Project, ProjectRequest, Report } from '../types';

export const OFFLINE_CACHE_KEY = 'cdf_offline_cache_v1';
export const OFFLINE_QUEUE_KEY = 'cdf_offline_queue_v1';
export const LOW_BANDWIDTH_STORAGE_KEY = 'cdf_low_bandwidth';

export interface OfflineSnapshotCache {
  savedAt: string;
  projects: Project[];
  reports: Report[];
  requests: ProjectRequest[];
  deletedRequests?: DeletedProjectRequest[];
  announcements: Announcement[];
}

export type OfflineQueuedSubmission =
  | {
      id: string;
      kind: 'report';
      createdAt: string;
      payload: Report;
    }
  | {
      id: string;
      kind: 'request';
      createdAt: string;
      payload: ProjectRequest;
    };

function compactProjectsForOfflineCache(projects: Project[], stripHeavyMedia: boolean): Project[] {
  if (!stripHeavyMedia) return projects;
  return projects.map((p) => ({
    ...p,
    dailyLogs: p.dailyLogs?.map((log) => ({
      ...log,
      attachments: log.attachments?.map((att) =>
        att.dataUrl?.startsWith('data:') && att.dataUrl.length > 4000
          ? { ...att, dataUrl: '' }
          : att
      ),
    })),
    milestonePhotos: p.milestonePhotos?.map((photo) =>
      photo.imageUrl?.startsWith('data:') && photo.imageUrl.length > 4000
        ? { ...photo, imageUrl: '' }
        : photo
    ),
  }));
}

function compactReportsForOfflineCache(reports: Report[], stripHeavyMedia: boolean): Report[] {
  if (!stripHeavyMedia) return reports;
  return reports.map((r) =>
    r.photoUrl?.startsWith('data:') && r.photoUrl.length > 4000
      ? { ...r, photoUrl: undefined }
      : r
  );
}

export function saveOfflineSnapshotCache(
  data: Partial<Omit<OfflineSnapshotCache, 'savedAt'>>,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  const existing = loadOfflineSnapshotCache(storage);
  const basePayload: OfflineSnapshotCache = {
    savedAt: new Date().toISOString(),
    projects: data.projects ?? existing?.projects ?? [],
    reports: data.reports ?? existing?.reports ?? [],
    requests: data.requests ?? existing?.requests ?? [],
    deletedRequests: data.deletedRequests ?? existing?.deletedRequests ?? [],
    announcements: data.announcements ?? existing?.announcements ?? [],
  };

  try {
    const serialized = JSON.stringify(basePayload);
    if (serialized.length <= 1_800_000) {
      storage.setItem(OFFLINE_CACHE_KEY, serialized);
      return true;
    }
  } catch {
    // Retry compacted below
  }

  try {
    const compacted: OfflineSnapshotCache = {
      ...basePayload,
      projects: compactProjectsForOfflineCache(basePayload.projects, true),
      reports: compactReportsForOfflineCache(basePayload.reports, true),
    };
    storage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(compacted));
    return true;
  } catch {
    return false;
  }
}

export function loadOfflineSnapshotCache(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): OfflineSnapshotCache | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(OFFLINE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      requests: Array.isArray(parsed.requests) ? parsed.requests : [],
      deletedRequests: Array.isArray(parsed.deletedRequests) ? parsed.deletedRequests : [],
      announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
    };
  } catch {
    return null;
  }
}

export function loadOfflineQueue(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): OfflineQueuedSubmission[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(
  queue: OfflineQueuedSubmission[],
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    return true;
  } catch {
    return false;
  }
}

export function enqueueOfflineSubmission(
  item: OfflineQueuedSubmission,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): OfflineQueuedSubmission[] {
  const current = loadOfflineQueue(storage);
  const next = [...current.filter((entry) => entry.id !== item.id), item];
  saveOfflineQueue(next, storage);
  return next;
}

export function removeOfflineQueueItem(
  id: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): OfflineQueuedSubmission[] {
  const next = loadOfflineQueue(storage).filter((entry) => entry.id !== id);
  saveOfflineQueue(next, storage);
  return next;
}

export function isNetworkOfflineError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg = error instanceof Error ? error.message : String(error || '');
  const code = (error as { code?: string } | null)?.code || '';
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    /offline|unavailable|network|failed to fetch|timed out|client is offline|could not reach|didn't respond|deadline[-_ ]exceeded/i.test(msg)
  );
}

export function getSavedLowBandwidthMode(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(LOW_BANDWIDTH_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveLowBandwidthMode(
  enabled: boolean,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
) {
  if (!storage) return;
  try {
    storage.setItem(LOW_BANDWIDTH_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}
