import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConsentPreferences,
  clearNonEssentialLocalData,
  COOKIE_CONSENT_STORAGE_KEY,
  loadCookieConsent,
  NON_ESSENTIAL_HISTORY_KEYS,
  NON_ESSENTIAL_PREFERENCE_KEYS,
  saveCookieConsent,
} from './cookieConsent';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

describe('cookieConsent', () => {
  it('saves and loads consent preferences while enforcing strictly necessary true', () => {
    const store = createMemoryStorage();
    assert.equal(loadCookieConsent(store), null);

    const prefs = buildConsentPreferences(true, false, '2026-12-19T00:00:00.000Z');
    saveCookieConsent(prefs, store);

    const loaded = loadCookieConsent(store);
    assert.ok(loaded);
    assert.equal(loaded.necessary, true);
    assert.equal(loaded.functionalPreferences, true);
    assert.equal(loaded.localConvenienceHistory, false);
    assert.ok(store.map.has(COOKIE_CONSENT_STORAGE_KEY));
  });

  it('removes only disabled non-essential keys while preserving session accounts', () => {
    const store = createMemoryStorage();
    store.setItem('citizen_account', '{"email":"a@b.zm"}');
    store.setItem('system_user', '{"username":"admin"}');
    for (const k of [...NON_ESSENTIAL_PREFERENCE_KEYS, ...NON_ESSENTIAL_HISTORY_KEYS]) {
      store.setItem(k, '1');
    }

    const essentialOnly = buildConsentPreferences(false, false);
    saveCookieConsent(essentialOnly, store);

    assert.equal(store.getItem('citizen_account'), '{"email":"a@b.zm"}');
    assert.equal(store.getItem('system_user'), '{"username":"admin"}');
    for (const k of [...NON_ESSENTIAL_PREFERENCE_KEYS, ...NON_ESSENTIAL_HISTORY_KEYS]) {
      assert.equal(store.getItem(k), null);
    }
  });

  it('clears all non-essential keys explicitly when requested', () => {
    const store = createMemoryStorage();
    store.setItem('cdf_home_lang', 'bem');
    store.setItem('cdf_community_watchlist_v1', '[]');
    store.setItem('citizen_account', '{"email":"citizen@zm"}');

    const count = clearNonEssentialLocalData(store);
    assert.equal(count, NON_ESSENTIAL_PREFERENCE_KEYS.length + NON_ESSENTIAL_HISTORY_KEYS.length);
    assert.equal(store.getItem('cdf_home_lang'), null);
    assert.equal(store.getItem('cdf_community_watchlist_v1'), null);
    assert.equal(store.getItem('citizen_account'), '{"email":"citizen@zm"}');
  });
});
