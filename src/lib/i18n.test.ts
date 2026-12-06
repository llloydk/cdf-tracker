import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import i18n, { ZAMBIAN_LANGUAGES } from './i18n';

const REQUIRED_SECTIONS = ['hero', 'switcher', 'summary', 'filters', 'map', 'table'] as const;

describe('Zambian Home-tab i18n dictionaries', () => {
  it('registers all 8 Zambian languages including English and 7 major local languages', () => {
    const codes = ZAMBIAN_LANGUAGES.map((l) => l.code);
    assert.deepEqual(codes, ['en', 'bem', 'ny', 'toi', 'loz', 'lun', 'lue', 'kqn']);

    for (const lang of ZAMBIAN_LANGUAGES) {
      for (const section of REQUIRED_SECTIONS) {
        const bundle = i18n.getResourceBundle(lang.code, 'translation') as Record<string, Record<string, string>> | undefined;
        assert.ok(bundle, `Missing resource bundle for ${lang.code}`);
        assert.ok(bundle[section], `Missing section ${section} for ${lang.code}`);
      }
    }
  });

  it('has matching keys across every Zambian language compared to English', () => {
    const enBundle = i18n.getResourceBundle('en', 'translation') as Record<string, Record<string, string>>;
    for (const lang of ZAMBIAN_LANGUAGES) {
      if (lang.code === 'en') continue;
      const bundle = i18n.getResourceBundle(lang.code, 'translation') as Record<string, Record<string, string>>;
      for (const section of REQUIRED_SECTIONS) {
        const enKeys = Object.keys(enBundle[section]).sort();
        const langKeys = Object.keys(bundle[section]).sort();
        assert.deepEqual(langKeys, enKeys, `Key mismatch in ${lang.code}.${section}`);
      }
    }
  });
});
