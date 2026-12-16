export type DeletedRecordScope =
  | 'bursaries'
  | 'requisitions'
  | 'suppliers'
  | 'appraisals'
  | 'committees'
  | 'contracts'
  | 'vouchers'
  | 'workflows'
  | 'support_trackers'
  | 'projects'
  | 'applications'
  | 'requests'
  | 'tender_bids'
  | 'reports'
  | 'announcements'
  | 'constituencies'
  | 'paymentMethods';

export type DeletedRecordsMap = Partial<Record<DeletedRecordScope, string[]>>;

const STORAGE_KEY = 'cdf_deleted_records_v1';

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function resolveStorage(override?: StorageLike): StorageLike | null {
  if (override) return override;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return null;
}

export function loadDeletedRecordsMap(storageOverride?: StorageLike): DeletedRecordsMap {
  const store = resolveStorage(storageOverride);
  if (!store) return {};
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const cleaned: DeletedRecordsMap = {};
    for (const [scope, val] of Object.entries(parsed)) {
      if (Array.isArray(val)) {
        const ids = Array.from(
          new Set(val.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))
        );
        if (ids.length > 0) {
          cleaned[scope as DeletedRecordScope] = ids;
        }
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function persistDeletedRecordsMap(
  map: DeletedRecordsMap,
  storageOverride?: StorageLike
): void {
  const store = resolveStorage(storageOverride);
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

export function markRecordsDeleted(
  currentMap: DeletedRecordsMap,
  entries: Array<{ scope: DeletedRecordScope; id: string }>,
  storageOverride?: StorageLike
): DeletedRecordsMap {
  const next: DeletedRecordsMap = { ...currentMap };
  for (const { scope, id } of entries) {
    const cleanId = (id || '').trim();
    if (!cleanId) continue;
    const existing = next[scope] || [];
    if (!existing.includes(cleanId)) {
      next[scope] = [...existing, cleanId];
    }
  }
  persistDeletedRecordsMap(next, storageOverride);
  return next;
}

export function markRecordDeleted(
  currentMap: DeletedRecordsMap,
  scope: DeletedRecordScope,
  id: string,
  storageOverride?: StorageLike
): DeletedRecordsMap {
  return markRecordsDeleted(currentMap, [{ scope, id }], storageOverride);
}

export function unmarkRecordDeleted(
  currentMap: DeletedRecordsMap,
  scope: DeletedRecordScope,
  id: string,
  storageOverride?: StorageLike
): DeletedRecordsMap {
  const cleanId = (id || '').trim();
  if (!cleanId) return currentMap;
  const existing = currentMap[scope];
  if (!existing || !existing.includes(cleanId)) return currentMap;
  const filtered = existing.filter((item) => item !== cleanId);
  const next: DeletedRecordsMap = { ...currentMap };
  if (filtered.length > 0) {
    next[scope] = filtered;
  } else {
    delete next[scope];
  }
  persistDeletedRecordsMap(next, storageOverride);
  return next;
}

export function toDeletedIdSet(
  deleted?: Set<string> | ReadonlyArray<string> | null
): Set<string> {
  if (!deleted) return new Set<string>();
  return deleted instanceof Set ? deleted : new Set(deleted);
}

export function filterOutDeleted<T extends { id: string }>(
  items: ReadonlyArray<T>,
  deleted?: Set<string> | ReadonlyArray<string> | null
): T[] {
  const set = toDeletedIdSet(deleted);
  if (set.size === 0) return [...items];
  return items.filter((item) => !set.has(item.id));
}
