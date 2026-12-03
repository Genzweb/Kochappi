import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { ItemDetailModal } from './components/ItemDetailModal';
import { MobileAppShell } from './components/MobileAppShell';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ServerConnectScreen } from './components/ServerConnectScreen';
import { ServerDrawer } from './components/ServerDrawer';
import { SplashScreen } from './components/SplashScreen';
import {
  TvAppShell,
  type LibraryRailData,
  type NavDestination,
} from './components/TvAppShell';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { resolveProfileAvatarSrc, WhoIsWatchingScreen } from './components/WhoIsWatchingScreen';
import { useSpatialNavigation } from './hooks/useSpatialNavigation';
import {
  clearPersistedSession,
  getLatestItems,
  getNextUpItems,
  getResumeItems,
  getUserViews,
  restorePersistedSession,
} from './services/jellyfinApi';
import {
  PREVIEW_EPISODES,
  PREVIEW_ITEMS,
  PREVIEW_SESSION,
  PREVIEW_VIEWS,
} from './services/previewLibrary';
import { applyThemeToDocument, loadSavedThemeId, type ThemeId } from './themes/themes';
import type { JellyfinItem, JellyfinSession } from './types/jellyfin';
import {
  applyEditionMetadata,
  detectInitialEdition,
  type AppEdition,
} from './utils/appEdition';

const BITRATE_STORAGE_KEY = 'kino_default_bitrate';

function loadDefaultBitrate(): number {
  try {
    const raw = localStorage.getItem(BITRATE_STORAGE_KEY);
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 1_000_000) return num;
  } catch {
    // ignore
  }
  return 40_000_000;
}

export default function App() {
  const [edition, setEdition] = useState<AppEdition>(() => detectInitialEdition());
  // Video splash screen plays on TV version launch; Mobile version opens directly
  const [showSplash, setShowSplash] = useState<boolean>(() => detectInitialEdition() === 'tv');
  const [session, setSession] = useState<JellyfinSession | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [showWhoIsWatching, setShowWhoIsWatching] = useState(false);
  const [showConnectOverlay, setShowConnectOverlay] = useState(false);
  const [prefillAccount, setPrefillAccount] = useState<{
    username?: string;
    serverUrl?: string;
  } | null>(null);

  const [themeId, setThemeId] = useState<ThemeId>(() => loadSavedThemeId());
  const [avatarVersion, setAvatarVersion] = useState(0);

  const [nav, setNav] = useState<NavDestination>('home');
  const [selectedLibraryId, setSelectedLibraryId] = useState<string | null>(null);

  const [views, setViews] = useState<JellyfinItem[]>([]);
  const [resumeItems, setResumeItems] = useState<JellyfinItem[]>([]);
  const [nextUpItems, setNextUpItems] = useState<JellyfinItem[]>([]);
  const [libraryRails, setLibraryRails] = useState<LibraryRailData[]>([]);
  const [heroIndex, setHeroIndex] = useState(0);
  const [loadingHome, setLoadingHome] = useState(false);
  const [homeError, setHomeError] = useState<string | null>(null);

  const [detailItem, setDetailItem] = useState<JellyfinItem | null>(null);
  const [playingState, setPlayingState] = useState<{
    item: JellyfinItem;
    startTicks?: number;
  } | null>(null);
  const [showServerDrawer, setShowServerDrawer] = useState(false);
  const [defaultMaxBitrate, setDefaultMaxBitrate] = useState<number>(loadDefaultBitrate);

  // Sync document title, PWA manifest (/manifest-tv vs /manifest-mobile), and browser navigation
  useEffect(() => {
    applyEditionMetadata(edition, false);
  }, [edition]);

  useEffect(() => {
    const onPopState = () => {
      const next = detectInitialEdition();
      setEdition(next);
      applyEditionMetadata(next, false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleChangeEdition = useCallback((next: AppEdition) => {
    setEdition(next);
    applyEditionMetadata(next, true);
    setShowServerDrawer(false);
    window.scrollTo({ top: 0 });
  }, []);

  // Apply active theme CSS variables immediately and whenever changed
  useEffect(() => {
    applyThemeToDocument(themeId);
  }, [themeId]);

  // Restore persistent encrypted HttpOnly cookie session on app boot
  useEffect(() => {
    let cancelled = false;
    void restorePersistedSession()
      .then((restored) => {
        if (cancelled) return;
        if (restored) {
          setSession(restored);
          setShowWhoIsWatching(true);
        }
      })
      .finally(() => {
        if (!cancelled) setSessionReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleBitrateChange = (bitrate: number) => {
    setDefaultMaxBitrate(bitrate);
    try {
      localStorage.setItem(BITRATE_STORAGE_KEY, String(bitrate));
    } catch {
      // ignore
    }
  };

  const loadHomeData = useCallback(async (activeSession: JellyfinSession) => {
    setLoadingHome(true);
    setHomeError(null);

    if (activeSession.mode === 'preview') {
      setViews(PREVIEW_VIEWS);
      setResumeItems(
        PREVIEW_ITEMS.filter((i) => (i.UserData?.PlayedPercentage ?? 0) > 0 && !i.UserData?.Played)
      );
      setNextUpItems([PREVIEW_EPISODES['prev-alpine-s1'][1], PREVIEW_EPISODES['prev-alpine-s1'][2]]);
      setLibraryRails([
        {
          view: PREVIEW_VIEWS[0],
          items: PREVIEW_ITEMS.filter((i) => i.Type === 'Movie'),
        },
        {
          view: PREVIEW_VIEWS[1],
          items: PREVIEW_ITEMS.filter((i) => i.Type === 'Series'),
        },
      ]);
      setLoadingHome(false);
      return;
    }

    try {
      const [userViews, resume, nextUp] = await Promise.all([
        getUserViews(activeSession),
        getResumeItems(activeSession, 12).catch(() => []),
        getNextUpItems(activeSession, 12).catch(() => []),
      ]);

      const mediaViews = userViews.filter(
        (v) =>
          !['music', 'books', 'photos', 'playlists'].includes(
            (v.CollectionType ?? '').toLowerCase()
          )
      );
      const effectiveViews = mediaViews.length > 0 ? mediaViews : userViews;
      setViews(effectiveViews);
      setResumeItems(resume);
      setNextUpItems(nextUp);

      const latestRails = await Promise.all(
        effectiveViews.slice(0, 5).map(async (view) => {
          const items = await getLatestItems(activeSession, view.Id, 16).catch(() => []);
          return { view, items };
        })
      );

      setLibraryRails(latestRails.filter((r) => r.items.length > 0));
    } catch (err) {
      setHomeError(err instanceof Error ? err.message : 'Unable to load home libraries.');
    } finally {
      setLoadingHome(false);
    }
  }, []);

  useEffect(() => {
    if (session) {
      void loadHomeData(session);
    }
  }, [session, loadHomeData]);

  // Build Hero Spotlight items from Latest Movies/Shows + Continue Watching
  const heroCandidates = useMemo(() => {
    const seen = new Set<string>();
    const list: JellyfinItem[] = [];
    const pool = [...libraryRails.flatMap((r) => r.items), ...resumeItems];
    for (const item of pool) {
      if (seen.has(item.Id)) continue;
      if (item.Type === 'Movie' || item.Type === 'Series') {
        seen.add(item.Id);
        list.push(item);
      }
      if (list.length >= 4) break;
    }
    return list;
  }, [libraryRails, resumeItems]);

  useEffect(() => {
    if (heroIndex >= heroCandidates.length && heroCandidates.length > 0) {
      setHeroIndex(0);
    }
  }, [heroCandidates.length, heroIndex]);

  // Gentle Hero Spotlight auto-rotation when idle on Home
  useEffect(() => {
    if (
      showSplash ||
      !session ||
      showWhoIsWatching ||
      showConnectOverlay ||
      nav !== 'home' ||
      detailItem ||
      playingState ||
      showServerDrawer ||
      heroCandidates.length <= 1
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroCandidates.length);
    }, 9500);
    return () => window.clearInterval(timer);
  }, [
    showSplash,
    session,
    showWhoIsWatching,
    showConnectOverlay,
    nav,
    detailItem,
    playingState,
    showServerDrawer,
    heroCandidates.length,
  ]);

  // Android TV & 10-foot Spatial D-pad Navigation
  const hasModal = Boolean(detailItem || showServerDrawer);
  useSpatialNavigation({
    enabled: !showSplash && !playingState && (edition === 'tv' || !session || showWhoIsWatching),
    scopeSelector: hasModal ? '[data-modal-scope="true"]' : undefined,
    autoFocusKey:
      detailItem?.Id ??
      (showServerDrawer
        ? 'server-drawer'
        : showWhoIsWatching
          ? 'who-is-watching'
          : showConnectOverlay || !session
            ? 'login-screen'
            : edition),
    onBack: () => {
      if (detailItem) {
        setDetailItem(null);
      } else if (showServerDrawer) {
        setShowServerDrawer(false);
      } else if (showConnectOverlay && session) {
        setShowConnectOverlay(false);
        setPrefillAccount(null);
      } else if (nav !== 'home') {
        setNav('home');
      }
    },
  });

  const handleItemMutated = (updated: JellyfinItem) => {
    const patch = (arr: JellyfinItem[]) =>
      arr.map((entry) => (entry.Id === updated.Id ? { ...entry, ...updated } : entry));
    setResumeItems((prev) => patch(prev));
    setNextUpItems((prev) => patch(prev));
    setLibraryRails((prev) => prev.map((r) => ({ ...r, items: patch(r.items) })));
  };

  const handleOpenPlayer = (item: JellyfinItem, startTicks?: number) => {
    setDetailItem(null);
    setPlayingState({ item, startTicks });
  };

  const handleClosePlayer = () => {
    setPlayingState(null);
    if (session && session.mode === 'live') {
      void loadHomeData(session);
    }
  };

  const handleSignOut = async () => {
    setShowServerDrawer(false);
    setShowWhoIsWatching(false);
    setShowConnectOverlay(false);
    setPrefillAccount(null);
    await clearPersistedSession();
    setSession(null);
  };

  const userAvatarSrc =
    session && avatarVersion >= 0
      ? resolveProfileAvatarSrc(session, session.userId, session.userPrimaryImageTag)
      : null;

  return (
    <>
      {/* Animated Splash Video on Launch (TV Version) */}
      <AnimatePresence>
        {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
      </AnimatePresence>

      <OfflineIndicator />

      {/* Brief loading shield if /api/session is still resolving */}
      {!sessionReady && !session ? (
        <div
          className="min-h-screen w-full flex items-center justify-center"
          style={{ backgroundColor: 'var(--theme-bg)' }}
        >
          <Loader2 className="h-7 w-7 animate-spin" style={{ color: 'var(--theme-accent)' }} />
        </div>
      ) : !session || showConnectOverlay ? (
        /* Two-Step Server Validation -> Password or Link with Code Login Screen */
        <ServerConnectScreen
          key={`${prefillAccount?.serverUrl ?? ''}-${prefillAccount?.username ?? ''}`}
          edition={edition}
          onChangeEdition={handleChangeEdition}
          prefillUsername={prefillAccount?.username}
          prefillServerUrl={prefillAccount?.serverUrl ?? session?.serverUrl}
          onAuthenticated={(newSession) => {
            setSession(newSession);
            setShowConnectOverlay(false);
            setPrefillAccount(null);
            setShowWhoIsWatching(true);
            setNav('home');
          }}
          onEnterPreview={() => {
            setSession(PREVIEW_SESSION);
            setShowConnectOverlay(false);
            setPrefillAccount(null);
            setShowWhoIsWatching(true);
            setNav('home');
          }}
          onCancel={
            session
              ? () => {
                  setShowConnectOverlay(false);
                  setPrefillAccount(null);
                }
              : undefined
          }
        />
      ) : showWhoIsWatching ? (
        /* Who's Watching? Profile Selector + Custom Profile Photo Upload */
        <WhoIsWatchingScreen
          session={session}
          avatarVersion={avatarVersion}
          onSelectProfile={() => setShowWhoIsWatching(false)}
          onSwitchAccount={(targetUsername) => {
            setPrefillAccount({
              username: targetUsername,
              serverUrl: session.serverUrl,
            });
            setShowConnectOverlay(true);
          }}
          onAvatarUpdated={() => setAvatarVersion((v) => v + 1)}
        />
      ) : (
        <>
          {/* Completely Separate TV Version (/tv) vs Mobile Version (/mobile) Shells */}
          {edition === 'tv' ? (
            <TvAppShell
              session={session}
              userAvatarSrc={userAvatarSrc}
              nav={nav}
              setNav={setNav}
              selectedLibraryId={selectedLibraryId}
              setSelectedLibraryId={setSelectedLibraryId}
              views={views}
              resumeItems={resumeItems}
              nextUpItems={nextUpItems}
              libraryRails={libraryRails}
              heroCandidates={heroCandidates}
              heroIndex={heroIndex}
              setHeroIndex={setHeroIndex}
              loadingHome={loadingHome}
              homeError={homeError}
              onRetryHome={() => void loadHomeData(session)}
              onSelectItem={(item) => setDetailItem(item)}
              onPlayItem={(item, startTicks) => handleOpenPlayer(item, startTicks)}
              onOpenSettings={() => setShowServerDrawer(true)}
              onOpenWhoIsWatching={() => setShowWhoIsWatching(true)}
              onSwitchEdition={() => handleChangeEdition('mobile')}
            />
          ) : (
            <MobileAppShell
              session={session}
              userAvatarSrc={userAvatarSrc}
              nav={nav}
              setNav={setNav}
              selectedLibraryId={selectedLibraryId}
              setSelectedLibraryId={setSelectedLibraryId}
              views={views}
              resumeItems={resumeItems}
              nextUpItems={nextUpItems}
              libraryRails={libraryRails}
              heroCandidates={heroCandidates}
              heroIndex={heroIndex}
              setHeroIndex={setHeroIndex}
              loadingHome={loadingHome}
              homeError={homeError}
              onRetryHome={() => void loadHomeData(session)}
              onSelectItem={(item) => setDetailItem(item)}
              onPlayItem={(item, startTicks) => handleOpenPlayer(item, startTicks)}
              onOpenSettings={() => setShowServerDrawer(true)}
              onOpenWhoIsWatching={() => setShowWhoIsWatching(true)}
              onSwitchEdition={() => handleChangeEdition('tv')}
            />
          )}

          {/* Animated Item Detail & Cast Biography Modal */}
          <AnimatePresence>
            {detailItem && (
              <ItemDetailModal
                item={detailItem}
                session={session}
                onClose={() => setDetailItem(null)}
                onPlay={(target, startTicks) => handleOpenPlayer(target, startTicks)}
                onSelectItem={(next) => setDetailItem(next)}
                onItemMutated={handleItemMutated}
              />
            )}
          </AnimatePresence>

          {/* Account, App Version, Themes & Playback Settings Drawer */}
          {showServerDrawer && (
            <ServerDrawer
              session={session}
              edition={edition}
              onChangeEdition={handleChangeEdition}
              avatarVersion={avatarVersion}
              activeThemeId={themeId}
              onChangeTheme={(nextTheme) => setThemeId(nextTheme)}
              defaultMaxBitrate={defaultMaxBitrate}
              onChangeMaxBitrate={handleBitrateChange}
              onOpenWhoIsWatching={() => {
                setShowServerDrawer(false);
                setShowWhoIsWatching(true);
              }}
              onSwitchServer={() => {
                setShowServerDrawer(false);
                setPrefillAccount({ serverUrl: session.serverUrl });
                setShowConnectOverlay(true);
              }}
              onSignOut={() => void handleSignOut()}
              onClose={() => setShowServerDrawer(false)}
            />
          )}

          {/* Fullscreen Cinema Video Player */}
          <AnimatePresence>
            {playingState && (
              <VideoPlayerModal
                item={playingState.item}
                session={session}
                startPositionTicks={playingState.startTicks}
                defaultMaxBitrate={defaultMaxBitrate}
                onClose={handleClosePlayer}
                onSwitchItem={(nextItem, startTicks) =>
                  setPlayingState({ item: nextItem, startTicks })
                }
                onRequestServerConnect={() => {
                  setPlayingState(null);
                  setShowConnectOverlay(true);
                }}
              />
            )}
          </AnimatePresence>
        </>
      )}
    </>
  );
}
