export const COOKIE_CONSENT_STORAGE_KEY = 'cdf_cookie_consent_v1';

export interface CookieConsentPreferences {
  necessary: true;
  functionalPreferences: boolean;
  localConvenienceHistory: boolean;
  updatedAt: string;
  version: string;
}

export const CONSENT_POLICY_VERSION = '2026-12';

export const NON_ESSENTIAL_PREFERENCE_KEYS = [
  'cdf_home_lang',
  'cdf_low_bandwidth',
] as const;

export const NON_ESSENTIAL_HISTORY_KEYS = [
  'cdf_recent_submission_refs_v1',
  'cdf_community_watchlist_v1',
  'cdf_site_verifications_v1',
  'cdf_ward_meeting_rsvps_v1',
  'cdf_flagged_projects',
] as const;

export function buildConsentPreferences(
  functionalPreferences: boolean,
  localConvenienceHistory: boolean,
  nowIso = new Date().toISOString()
): CookieConsentPreferences {
  return {
    necessary: true,
    functionalPreferences,
    localConvenienceHistory,
    updatedAt: nowIso,
    version: CONSENT_POLICY_VERSION,
  };
}

export function loadCookieConsent(
  storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null
): CookieConsentPreferences | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentPreferences>;
    if (
      typeof parsed.functionalPreferences !== 'boolean' ||
      typeof parsed.localConvenienceHistory !== 'boolean'
    ) {
      return null;
    }
    return {
      necessary: true,
      functionalPreferences: parsed.functionalPreferences,
      localConvenienceHistory: parsed.localConvenienceHistory,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      version: typeof parsed.version === 'string' ? parsed.version : CONSENT_POLICY_VERSION,
    };
  } catch {
    return null;
  }
}

export function saveCookieConsent(
  prefs: CookieConsentPreferences,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null
): CookieConsentPreferences {
  if (storage) {
    try {
      storage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(prefs));
      if (!prefs.functionalPreferences) {
        for (const key of NON_ESSENTIAL_PREFERENCE_KEYS) {
          storage.removeItem(key);
        }
      }
      if (!prefs.localConvenienceHistory) {
        for (const key of NON_ESSENTIAL_HISTORY_KEYS) {
          storage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage quota or private-browsing write restrictions
    }
  }
  return prefs;
}

export function clearNonEssentialLocalData(
  storage: Pick<Storage, 'removeItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null
): number {
  if (!storage) return 0;
  let removed = 0;
  const allOptional = [...NON_ESSENTIAL_PREFERENCE_KEYS, ...NON_ESSENTIAL_HISTORY_KEYS];
  for (const key of allOptional) {
    try {
      storage.removeItem(key);
      removed += 1;
    } catch {
      // Ignore storage errors
    }
  }
  return removed;
}
