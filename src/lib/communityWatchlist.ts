import { Announcement, LiveUpdate } from '../types';
import { normalizeConstituencyKey } from './cdfCalculations';

export const WATCHLIST_STORAGE_KEY = 'cdf_community_watchlist_v1';
export const SITE_VERIFICATIONS_STORAGE_KEY = 'cdf_site_verifications_v1';

export interface CommunityWatchlist {
  constituencies: string[];
  projectIds: string[];
}

export interface ProjectVerificationSummary {
  verifiedCount: number;
  flaggedCount: number;
  myVote?: 'verified' | 'issue';
  lastCheckedAt?: string;
}

export type ProjectVerificationsMap = Record<string, ProjectVerificationSummary>;

export function loadWatchlist(): CommunityWatchlist {
  if (typeof localStorage === 'undefined') {
    return { constituencies: [], projectIds: [] };
  }
  try {
    const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return { constituencies: [], projectIds: [] };
    const parsed = JSON.parse(raw);
    return {
      constituencies: Array.isArray(parsed?.constituencies) ? parsed.constituencies : [],
      projectIds: Array.isArray(parsed?.projectIds) ? parsed.projectIds : [],
    };
  } catch {
    return { constituencies: [], projectIds: [] };
  }
}

export function saveWatchlist(list: CommunityWatchlist): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function toggleWatchedConstituency(
  current: CommunityWatchlist,
  constituencyName: string
): CommunityWatchlist {
  const clean = constituencyName.trim();
  if (!clean) return current;
  const targetKey = normalizeConstituencyKey(clean);
  const exists = current.constituencies.some((c) => normalizeConstituencyKey(c) === targetKey);
  const constituencies = exists
    ? current.constituencies.filter((c) => normalizeConstituencyKey(c) !== targetKey)
    : [...current.constituencies, clean];
  const next = { ...current, constituencies };
  saveWatchlist(next);
  return next;
}

export function toggleWatchedProject(
  current: CommunityWatchlist,
  projectId: string
): CommunityWatchlist {
  const exists = current.projectIds.includes(projectId);
  const projectIds = exists
    ? current.projectIds.filter((id) => id !== projectId)
    : [...current.projectIds, projectId];
  const next = { ...current, projectIds };
  saveWatchlist(next);
  return next;
}

export function filterWatchlistFeed(
  watchlist: CommunityWatchlist,
  updates: LiveUpdate[],
  announcements: Announcement[]
): { updates: LiveUpdate[]; announcements: Announcement[] } {
  const constKeys = new Set(watchlist.constituencies.map((c) => normalizeConstituencyKey(c)));
  const projIds = new Set(watchlist.projectIds);

  if (constKeys.size === 0 && projIds.size === 0) {
    return { updates: [], announcements: [] };
  }

  const matchedUpdates = updates.filter((u) => {
    if (u.visibility === 'private') return false;
    if (projIds.has(u.targetId)) return true;
    if (u.constituency && constKeys.has(normalizeConstituencyKey(u.constituency))) return true;
    return false;
  });

  const matchedAnnouncements = announcements.filter((a) => {
    if (!a.constituency) return true; // national notices affect everyone
    return constKeys.has(normalizeConstituencyKey(a.constituency));
  });

  return {
    updates: matchedUpdates.slice(0, 25),
    announcements: matchedAnnouncements.slice(0, 15),
  };
}

export function loadProjectVerifications(): ProjectVerificationsMap {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SITE_VERIFICATIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function recordProjectSiteVerification(
  current: ProjectVerificationsMap,
  projectId: string,
  vote: 'verified' | 'issue'
): ProjectVerificationsMap {
  const prev = current[projectId] || { verifiedCount: 0, flaggedCount: 0 };
  let verifiedCount = prev.verifiedCount;
  let flaggedCount = prev.flaggedCount;

  if (prev.myVote === vote) {
    // Toggle off
    if (vote === 'verified') verifiedCount = Math.max(0, verifiedCount - 1);
    else flaggedCount = Math.max(0, flaggedCount - 1);
    const next = {
      ...current,
      [projectId]: {
        verifiedCount,
        flaggedCount,
        lastCheckedAt: new Date().toISOString(),
      },
    };
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(SITE_VERIFICATIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
    }
    return next;
  }

  if (prev.myVote === 'verified') verifiedCount = Math.max(0, verifiedCount - 1);
  if (prev.myVote === 'issue') flaggedCount = Math.max(0, flaggedCount - 1);

  if (vote === 'verified') verifiedCount += 1;
  else flaggedCount += 1;

  const next: ProjectVerificationsMap = {
    ...current,
    [projectId]: {
      verifiedCount,
      flaggedCount,
      myVote: vote,
      lastCheckedAt: new Date().toISOString(),
    },
  };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(SITE_VERIFICATIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}
