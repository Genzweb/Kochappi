export type AppEdition = 'tv' | 'mobile';

const EDITION_STORAGE_KEY = 'kochappi_app_edition';

export function detectInitialEdition(): AppEdition {
  if (typeof window === 'undefined') return 'tv';

  const path = window.location.pathname.toLowerCase();
  if (path === '/tv' || path.startsWith('/tv/')) return 'tv';
  if (path === '/mobile' || path.startsWith('/mobile/')) return 'mobile';

  const params = new URLSearchParams(window.location.search);
  const modeParam = params.get('mode')?.toLowerCase();
  if (modeParam === 'tv') return 'tv';
  if (modeParam === 'mobile') return 'mobile';

  try {
    const saved = localStorage.getItem(EDITION_STORAGE_KEY);
    if (saved === 'tv' || saved === 'mobile') return saved;
  } catch {
    // ignore storage errors
  }

  // Auto-detect Android TV / Smart TV vs smartphone
  const ua = navigator.userAgent.toLowerCase();
  const isTvUa =
    ua.includes('aft') ||
    ua.includes('android tv') ||
    ua.includes('smarttv') ||
    ua.includes('smart-tv') ||
    ua.includes('tizen') ||
    ua.includes('webos') ||
    ua.includes('crkey') ||
    ua.includes('googletv');

  if (isTvUa) return 'tv';
  return window.innerWidth < 768 ? 'mobile' : 'tv';
}

export function applyEditionMetadata(edition: AppEdition, syncUrl = false): void {
  if (typeof document === 'undefined') return;

  document.title = edition === 'tv' ? 'KochappiMovies TV' : 'KochappiMovies Mobile';
  document.documentElement.dataset.edition = edition;

  const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (manifestLink) {
    manifestLink.href =
      edition === 'tv' ? '/manifest-tv.webmanifest' : '/manifest-mobile.webmanifest';
  }

  try {
    localStorage.setItem(EDITION_STORAGE_KEY, edition);
  } catch {
    // ignore
  }

  if (syncUrl && typeof window !== 'undefined') {
    const targetPath = edition === 'tv' ? '/tv' : '/mobile';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ edition }, '', targetPath);
    }
  }
}
