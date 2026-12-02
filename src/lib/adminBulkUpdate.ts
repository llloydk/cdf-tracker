import { Project } from '../types';
import { buildSyncedProjectPayload } from './cdfCalculations';

export type BulkProjectStatus = Project['status'];

export interface BulkProjectStatusUpdateFields {
  status: BulkProjectStatus;
  pct: number;
  spent: number;
  remaining: number;
  transparencyPct: number;
  lastUpdated: string;
}

export interface BulkProjectStatusUpdateItem {
  id: string;
  previousStatus: BulkProjectStatus;
  project: Project;
  synced: Project;
  fields: BulkProjectStatusUpdateFields;
}

/**
 * Toggles a single project ID in a selection list while preserving uniqueness.
 */
export function toggleAdminSelection(selectedIds: string[], projectId: string): string[] {
  if (!projectId) return selectedIds;
  if (selectedIds.includes(projectId)) {
    return selectedIds.filter((id) => id !== projectId);
  }
  return [...selectedIds, projectId];
}

/**
 * Returns true if every visible project ID is currently selected (and visibleIds is non-empty).
 */
export function areAllVisibleSelected(selectedIds: string[], visibleIds: string[]): boolean {
  if (visibleIds.length === 0) return false;
  const selectedSet = new Set(selectedIds);
  return visibleIds.every((id) => selectedSet.has(id));
}

/**
 * Returns true if at least one (but not all) visible project ID is currently selected.
 */
export function areSomeVisibleSelected(selectedIds: string[], visibleIds: string[]): boolean {
  if (visibleIds.length === 0) return false;
  const selectedSet = new Set(selectedIds);
  const selectedCount = visibleIds.filter((id) => selectedSet.has(id)).length;
  return selectedCount > 0 && selectedCount < visibleIds.length;
}

/**
 * Toggles selection for all currently visible rows without disturbing out-of-filter selections.
 */
export function toggleSelectAllVisible(selectedIds: string[], visibleIds: string[]): string[] {
  if (visibleIds.length === 0) return selectedIds;
  const visibleSet = new Set(visibleIds);
  if (areAllVisibleSelected(selectedIds, visibleIds)) {
    return selectedIds.filter((id) => !visibleSet.has(id));
  }
  const selectedSet = new Set(selectedIds);
  const additions = visibleIds.filter((id) => !selectedSet.has(id));
  return [...selectedIds, ...additions];
}

/**
 * Drops any selected IDs that are no longer present in the currently scoped project list.
 */
export function pruneSelectedProjectIds(
  selectedIds: string[],
  availableProjects: Pick<Project, 'id'>[]
): string[] {
  if (selectedIds.length === 0) return selectedIds;
  const availableSet = new Set(availableProjects.map((p) => p.id));
  const seen = new Set<string>();
  const next: string[] = [];
  for (const id of selectedIds) {
    if (availableSet.has(id) && !seen.has(id)) {
      seen.add(id);
      next.push(id);
    }
  }
  return next;
}

/**
 * Splits items into batches of at most `chunkSize` (defaults to 450 for Firestore 500-op writeBatch safety).
 */
export function chunkArray<T>(items: T[], chunkSize = 450): T[][] {
  const safeSize = Math.max(1, Math.floor(chunkSize));
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

/**
 * Prepares synchronized Firestore update payloads for every valid selected project.
 */
export function prepareBulkProjectStatusUpdates(
  projects: Project[],
  selectedIds: string[],
  nextStatus: BulkProjectStatus
): BulkProjectStatusUpdateItem[] {
  if (selectedIds.length === 0 || projects.length === 0) return [];
  const byId = new Map<string, Project>();
  for (const project of projects) {
    byId.set(project.id, project);
  }

  const seen = new Set<string>();
  const updates: BulkProjectStatusUpdateItem[] = [];

  for (const id of selectedIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const project = byId.get(id);
    if (!project) continue;

    const synced = buildSyncedProjectPayload(project, { status: nextStatus });
    updates.push({
      id: project.id,
      previousStatus: project.status,
      project,
      synced,
      fields: {
        status: synced.status,
        pct: synced.pct,
        spent: synced.spent,
        remaining: synced.remaining ?? 0,
        transparencyPct: synced.transparencyPct ?? 0,
        lastUpdated: synced.lastUpdated || new Date().toISOString(),
      },
    });
  }

  return updates;
}
