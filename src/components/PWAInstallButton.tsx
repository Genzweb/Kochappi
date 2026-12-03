import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { AppEdition } from '../utils/appEdition';

export function PWAInstallButton({ edition }: { edition: AppEdition }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        data-focusable="true"
        onClick={() => void install()}
        className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl theme-cta-btn font-semibold text-xs px-4 py-2.5 transition-all cursor-pointer"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>Install {edition === 'tv' ? 'KochappiMovies TV' : 'KochappiMovies Mobile'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          data-focusable="true"
          onClick={() => setShowIOSGuide(true)}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-white/[0.08] hover:bg-white/15 border border-white/15 text-xs font-semibold text-white px-4 py-2.5 cursor-pointer"
        >
          <Smartphone className="h-4 w-4" aria-hidden="true" />
          <span>Install on iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[var(--theme-surface)] border border-white/15 p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-full bg-white/10 text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="text-xs text-[#C8CDD8] space-y-2 leading-relaxed list-decimal list-inside">
                <li>
                  Tap the <strong className="text-white">Share</strong> button in Safari&apos;s
                  toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-white">Add</strong> to launch full-screen like a
                  native app.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl theme-cta-btn font-semibold text-xs cursor-pointer"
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
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 inline-flex items-center gap-2 rounded-xl bg-amber-500/95 px-3.5 py-2 text-xs font-semibold text-[#08090C] shadow-xl"
    >
      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Offline — Reconnecting to server…</span>
    </div>
  );
}
