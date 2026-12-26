import React, { useEffect, useState } from 'react';
import { Bell, CloudOff, Download, RefreshCw, Share, Smartphone, Wifi, WifiOff, X, Zap } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-forest hover:bg-leaf min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap max-w-full"
        aria-label="Install Zambia CDF Tracker app"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="sm:hidden">Install</span>
        <span className="hidden sm:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-ink transition-colors cursor-pointer whitespace-nowrap max-w-full"
          aria-label="Install Zambia CDF Tracker on iPhone or iPad"
        >
          <Smartphone className="w-3.5 h-3.5 text-forest shrink-0" />
          <span className="sm:hidden">Install</span>
          <span className="hidden sm:inline">Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-label="Install Zambia CDF Tracker on iPhone or iPad"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full sm:max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-xl bg-white border border-bo p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto w-10 h-1 rounded-full bg-slate-300 sm:hidden" aria-hidden="true" />
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-serif font-bold text-base text-ink">
                  Install Zambia CDF Tracker
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="text-mu hover:text-ink cursor-pointer min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-slate-100 shrink-0"
                  aria-label="Close install instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs text-slate-700 space-y-2 leading-relaxed list-decimal pl-4">
                <li>
                  Tap the <strong className="inline-flex items-center gap-1"><Share className="w-3 h-3" /> Share</strong> button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong> for offline access in rural areas.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] sm:min-h-[38px] rounded-lg bg-slate-900 hover:bg-slate-800 py-2 text-xs font-semibold text-white cursor-pointer transition-colors"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

interface OfflineBandwidthToolbarProps {
  isOnline: boolean;
  lowBandwidth: boolean;
  onToggleLowBandwidth: () => void;
  queuedCount: number;
  syncingQueue: boolean;
  onSyncQueue: () => void;
  cachedAt?: string;
  watchlistCount?: number;
  onOpenWatchlist?: () => void;
}

export const OfflineBandwidthToolbar: React.FC<OfflineBandwidthToolbarProps> = ({
  isOnline,
  lowBandwidth,
  onToggleLowBandwidth,
  queuedCount,
  syncingQueue,
  onSyncQueue,
  cachedAt,
  watchlistCount = 0,
  onOpenWatchlist,
}) => {
  const formattedCached = cachedAt
    ? new Date(cachedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div
      data-testid="pwa-connectivity-bar"
      className={`border-b transition-colors w-full max-w-full overflow-x-clip ${
        !isOnline
          ? 'bg-amber-50 border-amber-200 text-amber-950'
          : 'bg-slate-50 border-bo text-ink'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 py-2 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
          {!isOnline ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900 min-w-0">
              <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="min-w-0 break-words">
                Offline Mode · Cached registry{formattedCached ? ` (${formattedCached})` : ''}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-slate-600 min-w-0">
              <Wifi className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="min-w-0 break-words">
                Offline-ready PWA{formattedCached ? ` · Synced ${formattedCached}` : ''}
              </span>
            </span>
          )}

          {queuedCount > 0 && (
            <>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800 tabular-nums">
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
                <span>{queuedCount} queued offline {queuedCount === 1 ? 'submission' : 'submissions'}</span>
              </span>
              {isOnline && (
                <button
                  type="button"
                  onClick={onSyncQueue}
                  disabled={syncingQueue}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3 h-3 shrink-0 ${syncingQueue ? 'animate-spin' : ''}`} />
                  <span>{syncingQueue ? 'Syncing...' : 'Sync Now'}</span>
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 w-full lg:w-auto lg:justify-end">
          {onOpenWatchlist && (
            <button
              type="button"
              onClick={onOpenWatchlist}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-100 text-xs font-medium text-ink transition-colors cursor-pointer whitespace-nowrap"
              title="Open followed constituencies & projects alert feed"
            >
              <Bell className={`w-3.5 h-3.5 shrink-0 ${watchlistCount > 0 ? 'text-forest' : 'text-mu'}`} />
              <span className="tabular-nums">Watchlist ({watchlistCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleLowBandwidth}
            aria-pressed={lowBandwidth}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              lowBandwidth
                ? 'bg-emerald-900 text-white border-emerald-800 font-semibold'
                : 'bg-white text-ink border-bo hover:bg-slate-100'
            }`}
            title="Defer map tiles and heavy images to save mobile data on 2G/3G connections"
          >
            <Zap className={`w-3.5 h-3.5 shrink-0 ${lowBandwidth ? 'text-amber-300' : 'text-mu'}`} />
            <span className="sm:hidden">{lowBandwidth ? 'Data Saver: On' : 'Data Saver'}</span>
            <span className="hidden sm:inline">{lowBandwidth ? 'Low-Bandwidth: On' : 'Low-Bandwidth Mode'}</span>
          </button>

          <PWAInstallButton />
        </div>
      </div>
    </div>
  );
};
