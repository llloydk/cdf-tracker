import React from 'react';
import { Cookie } from 'lucide-react';
import { buildConsentPreferences, CookieConsentPreferences, saveCookieConsent } from '../lib/cookieConsent';

interface CookieConsentBannerProps {
  onResolved: (prefs: CookieConsentPreferences) => void;
  onOpenPolicy: () => void;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  onResolved,
  onOpenPolicy,
}) => {
  const handleChoice = (allowOptional: boolean) => {
    const saved = saveCookieConsent(buildConsentPreferences(allowOptional, allowOptional));
    onResolved(saved);
  };

  return (
    <div
      data-testid="cookie-consent-banner"
      role="region"
      aria-label="Cookie and browser storage notice"
      className="fixed bottom-4 left-4 right-4 z-[65] max-w-4xl mx-auto bg-white border border-bo shadow-lg rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print"
    >
      <div className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed min-w-0">
        <Cookie className="w-4 h-4 text-forest shrink-0 mt-0.5" />
        <p>
          This portal uses essential browser storage and optional local preferences (language, low-bandwidth mode, and
          watchlist history) with no advertising trackers, aligned with Zambia&apos;s{' '}
          <strong className="text-ink">Data Protection Act No. 3 of 2021</strong>.{' '}
          <button
            type="button"
            onClick={onOpenPolicy}
            className="text-forest hover:underline font-semibold cursor-pointer whitespace-nowrap"
          >
            Read Cookie Policy
          </button>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          data-testid="cookie-banner-essential"
          onClick={() => handleChoice(false)}
          className="px-3 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-ink text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          Essential Only
        </button>
        <button
          type="button"
          data-testid="cookie-banner-accept"
          onClick={() => handleChoice(true)}
          className="px-3.5 py-1.5 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          Accept All
        </button>
      </div>
    </div>
  );
};
