import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FolderKanban,
  Home,
  Info,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Server,
} from 'lucide-react';
import { ItemDetailModal } from './components/ItemDetailModal';
import { LibraryBrowser } from './components/LibraryBrowser';
import { MediaImage } from './components/MediaImage';
import { MediaRail } from './components/MediaRail';
import { SearchView } from './components/SearchView';
import { ServerConnectScreen } from './components/ServerConnectScreen';
import { ServerDrawer } from './components/ServerDrawer';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { useSpatialNavigation } from './hooks/useSpatialNavigation';
import {
  formatTicksToDuration,
  getItemImageUrl,
  getLatestItems,
  getNextUpItems,
  getResumeItems,
  getUserViews,
  getVideoQualityLabel,
} from './services/jellyfinApi';
import {
  PREVIEW_EPISODES,
  PREVIEW_ITEMS,
  PREVIEW_SESSION,
  PREVIEW_VIEWS,
} from './services/previewLibrary';
import type { JellyfinItem, JellyfinSession } from './types/jellyfin';

type NavDestination = 'home' | 'movies' | 'shows' | 'libraries' | 'search';

interface LibraryRailData {
  view: JellyfinItem;
  items: JellyfinItem[];
}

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
  const [session, setSession] = useState<JellyfinSession | null>(null);
  const [showConnectOverlay, setShowConnectOverlay] = useState(false);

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
      setHomeError(err instanceof Error ? err.message : 'Unable to load Jellyfin home libraries.');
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
    const pool = [
      ...libraryRails.flatMap((r) => r.items),
      ...resumeItems,
    ];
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

  const activeHero = heroCandidates[heroIndex] ?? null;

  // TV Remote / Keyboard Spatial Navigation
  const hasModal = Boolean(detailItem || showServerDrawer);
  useSpatialNavigation({
    enabled: !playingState,
    scopeSelector: hasModal ? '[data-modal-scope="true"]' : undefined,
    onBack: () => {
      if (detailItem) {
        setDetailItem(null);
      } else if (showServerDrawer) {
        setShowServerDrawer(false);
      } else if (showConnectOverlay && session) {
        setShowConnectOverlay(false);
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

  // Show Server Connect Screen on first arrival or when switching servers
  if (!session || showConnectOverlay) {
    return (
      <ServerConnectScreen
        onAuthenticated={(newSession) => {
          setSession(newSession);
          setShowConnectOverlay(false);
          setNav('home');
        }}
        onEnterPreview={() => {
          setSession(PREVIEW_SESSION);
          setShowConnectOverlay(false);
          setNav('home');
        }}
        onCancel={session ? () => setShowConnectOverlay(false) : undefined}
      />
    );
  }

  const heroBackdrop = activeHero
    ? getItemImageUrl(session, activeHero, 'Backdrop', 1600) ??
      getItemImageUrl(session, activeHero, 'Primary', 1200)
    : null;
  const heroQuality = activeHero ? getVideoQualityLabel(activeHero) : null;
  const heroMetaParts = activeHero
    ? [
        activeHero.ProductionYear ? String(activeHero.ProductionYear) : null,
        activeHero.OfficialRating ?? null,
        activeHero.RunTimeTicks && activeHero.Type === 'Movie'
          ? formatTicksToDuration(activeHero.RunTimeTicks)
          : null,
        activeHero.CommunityRating ? `${activeHero.CommunityRating.toFixed(1)} ★` : null,
        heroQuality,
      ].filter((v): v is string => Boolean(v))
    : [];

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F4F4F6] flex flex-col pb-20 md:pb-10">
      {/* Desktop / Smart TV Top Bar: Strict 3-Zone Contract separated by gap-8 */}
      <header className="hidden md:flex sticky top-0 z-30 items-center justify-between gap-8 px-8 lg:px-12 h-16 bg-[#08090C]/90 backdrop-blur-md border-b border-white/[0.07]">
        {/* Zone 1: Single-element Brand Logo */}
        <button
          type="button"
          data-focusable="true"
          onClick={() => setNav('home')}
          aria-label="KochappiMovies Home"
          className="flex items-center shrink-0 rounded-lg focus:outline-none cursor-pointer"
        >
          <img
            src="/assets/aistudio/file_000000005c08820895dd51affaca556f_97377975.png"
            alt="KochappiMovies"
            referrerPolicy="no-referrer"
            className="h-9 w-auto object-contain"
          />
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="flex items-center gap-7 text-sm font-medium">
          {(
            [
              ['home', 'Home'],
              ['movies', 'Movies'],
              ['shows', 'Shows'],
              ['libraries', 'Libraries'],
              ['search', 'Search'],
            ] as const
          ).map(([key, label]) => {
            const active = nav === key;
            return (
              <button
                key={key}
                type="button"
                data-focusable="true"
                onClick={() => {
                  setNav(key);
                  if (key === 'libraries') setSelectedLibraryId(null);
                }}
                className={`min-h-[40px] py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[#E5A93B] text-white'
                    : 'border-transparent text-[#9DA3B0] hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            data-focusable="true"
            onClick={() => setShowServerDrawer(true)}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#181B22] hover:bg-[#232732] border border-white/10 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[180px] truncate"
          >
            {session.mode === 'preview' ? 'Connect Server' : session.serverName}
          </button>
        </div>
      </header>

      {/* Mobile Compact Header (non-sticky so fixed bottom nav stays strictly under 15% cap) */}
      <header className="flex md:hidden items-center justify-between gap-4 px-5 h-13 border-b border-white/[0.06] bg-[#08090C]">
        <button
          type="button"
          onClick={() => setNav('home')}
          aria-label="KochappiMovies Home"
          className="flex items-center shrink-0"
        >
          <img
            src="/assets/aistudio/file_000000005c08820895dd51affaca556f_97377975.png"
            alt="KochappiMovies"
            referrerPolicy="no-referrer"
            className="h-8 w-auto object-contain"
          />
        </button>
        <button
          type="button"
          onClick={() => setShowServerDrawer(true)}
          className="min-h-[44px] px-3 text-xs font-medium text-[#E5A93B] whitespace-nowrap shrink-0 truncate max-w-[180px]"
        >
          {session.mode === 'preview' ? 'Connect Server' : session.serverName}
        </button>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1">
        {nav === 'home' && (
          <div className="space-y-10 pb-10">
            {/* Hero Cinema Spotlight */}
            {activeHero ? (
              <section className="relative w-full min-h-[460px] sm:min-h-[520px] lg:min-h-[580px] flex items-end overflow-hidden border-b border-white/[0.06]">
                <div className="absolute inset-0">
                  <MediaImage
                    src={heroBackdrop}
                    alt={activeHero.Name}
                    loading="eager"
                    className="h-full w-full"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/55 to-black/25" />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#08090C]/90 via-[#08090C]/45 to-transparent" />
                </div>

                <div className="relative z-10 w-full px-5 sm:px-8 lg:px-12 pb-10 pt-24 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
                  <div className="max-w-2xl space-y-4">
                    <p className="text-xs font-medium text-[#E5A93B]">
                      {activeHero.Type === 'Series' ? 'Featured Series' : 'Featured Film'}
                      {activeHero.Genres?.length ? ` · ${activeHero.Genres.slice(0, 2).join(' / ')}` : ''}
                    </p>

                    <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.08]">
                      {activeHero.Name}
                    </h1>

                    {heroMetaParts.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#D6DAE4] tabular-nums">
                        {heroMetaParts.map((part, idx) => (
                          <span key={`${part}-${idx}`} className="inline-flex items-center gap-2.5">
                            {idx > 0 && (
                              <span aria-hidden="true" className="text-white/35">
                                ·
                              </span>
                            )}
                            <span>{part}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {activeHero.Overview && (
                      <p className="text-sm sm:text-base text-[#C8CDD8] line-clamp-2 sm:line-clamp-3 leading-relaxed max-w-xl">
                        {activeHero.Overview}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() => {
                          if (activeHero.Type === 'Series') {
                            setDetailItem(activeHero);
                          } else {
                            handleOpenPlayer(
                              activeHero,
                              activeHero.UserData?.PlaybackPositionTicks
                            );
                          }
                        }}
                        className="min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#E5A93B] hover:bg-[#F0BC58] text-[#08090C] font-semibold text-sm px-6 py-3 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        <span>
                          {activeHero.Type === 'Series'
                            ? 'Browse Episodes'
                            : (activeHero.UserData?.PlayedPercentage ?? 0) > 2
                              ? 'Resume'
                              : 'Play Now'}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() => setDetailItem(activeHero)}
                        className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 backdrop-blur-sm border border-white/15 text-white font-medium text-sm px-5 py-3 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Info className="h-4 w-4" aria-hidden="true" />
                        <span>Details</span>
                      </button>
                    </div>
                  </div>

                  {/* Hero Spotlight Switcher */}
                  {heroCandidates.length > 1 && (
                    <div className="flex items-center gap-2 shrink-0">
                      {heroCandidates.map((cand, idx) => (
                        <button
                          key={cand.Id}
                          type="button"
                          data-focusable="true"
                          onClick={() => setHeroIndex(idx)}
                          aria-label={`Spotlight ${cand.Name}`}
                          className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            idx === heroIndex
                              ? 'bg-white text-[#08090C]'
                              : 'bg-white/10 text-[#C8CDD8] hover:bg-white/20'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            ) : loadingHome ? (
              <div className="h-[460px] flex items-center justify-center gap-2 text-sm text-[#9DA3B0]">
                <Loader2 className="h-5 w-5 animate-spin text-[#E5A93B]" />
                <span>Loading your Jellyfin libraries…</span>
              </div>
            ) : null}

            {homeError && (
              <div className="mx-5 sm:mx-8 lg:mx-12 rounded-xl bg-red-500/10 border border-red-500/25 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm text-red-200">{homeError}</p>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => void loadHomeData(session)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {/* Continue Watching Rail */}
            <MediaRail
              title="Continue Watching"
              subtitle="Pick up where you left off across TV and mobile"
              items={resumeItems}
              session={session}
              variant="landscape"
              onSelect={(item) => setDetailItem(item)}
              onPlayDirect={(item) =>
                handleOpenPlayer(item, item.UserData?.PlaybackPositionTicks)
              }
            />

            {/* Next Up TV Rail */}
            <MediaRail
              title="Next Up"
              subtitle="Upcoming episodes in your active series"
              items={nextUpItems}
              session={session}
              variant="landscape"
              onSelect={(item) => setDetailItem(item)}
              onPlayDirect={(item) =>
                handleOpenPlayer(item, item.UserData?.PlaybackPositionTicks)
              }
            />

            {/* Per-Library Latest Added Rails */}
            {libraryRails.map(({ view, items }) => (
              <MediaRail
                key={view.Id}
                title={`Recently Added in ${view.Name}`}
                items={items}
                session={session}
                variant="poster"
                onSelect={(item) => setDetailItem(item)}
                onSeeAll={() => {
                  setSelectedLibraryId(view.Id);
                  setNav('libraries');
                }}
              />
            ))}

            {!loadingHome &&
              resumeItems.length === 0 &&
              nextUpItems.length === 0 &&
              libraryRails.length === 0 &&
              !homeError && (
                <div className="px-6 py-20 text-center space-y-2">
                  <p className="text-base font-medium text-white">Your Jellyfin library is empty</p>
                  <p className="text-sm text-[#9DA3B0]">
                    Add media folders in your Jellyfin Dashboard and refresh to browse them here.
                  </p>
                </div>
              )}
          </div>
        )}

        {nav === 'movies' && (
          <LibraryBrowser
            session={session}
            views={views}
            filterType="Movie"
            title="Movies"
            onSelectItem={(item) => setDetailItem(item)}
          />
        )}

        {nav === 'shows' && (
          <LibraryBrowser
            session={session}
            views={views}
            filterType="Series"
            title="TV Shows"
            onSelectItem={(item) => setDetailItem(item)}
          />
        )}

        {nav === 'libraries' && (
          <LibraryBrowser
            session={session}
            views={views}
            initialLibraryId={selectedLibraryId}
            title="Libraries"
            onSelectItem={(item) => setDetailItem(item)}
          />
        )}

        {nav === 'search' && (
          <SearchView session={session} onSelectItem={(item) => setDetailItem(item)} />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (4 evenly distributed thumb-zone destinations, 64px height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D0F14]/95 backdrop-blur-md border-t border-white/[0.08] pb-safe"
      >
        <div className="grid grid-cols-4 items-center h-16">
          {(
            [
              { key: 'home', label: 'Home', icon: Home },
              { key: 'libraries', label: 'Libraries', icon: FolderKanban },
              { key: 'search', label: 'Search', icon: Search },
              { key: 'server', label: 'Server', icon: Server },
            ] as const
          ).map(({ key, label, icon: Icon }) => {
            const active =
              key === 'server'
                ? showServerDrawer
                : nav === key || (key === 'libraries' && (nav === 'movies' || nav === 'shows'));
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  if (key === 'server') {
                    setShowServerDrawer(true);
                  } else {
                    setNav(key);
                    if (key === 'libraries') setSelectedLibraryId(null);
                  }
                }}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#E5A93B]' : 'text-[#9DA3B0]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[11px] font-medium tracking-tight leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Item Detail Modal / Bottom Sheet */}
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

      {/* Server & Preferences Drawer */}
      {showServerDrawer && (
        <ServerDrawer
          session={session}
          defaultMaxBitrate={defaultMaxBitrate}
          onChangeMaxBitrate={handleBitrateChange}
          onSwitchServer={() => {
            setShowServerDrawer(false);
            setShowConnectOverlay(true);
          }}
          onSignOut={() => {
            setShowServerDrawer(false);
            setSession(null);
            setShowConnectOverlay(false);
          }}
          onClose={() => setShowServerDrawer(false)}
        />
      )}

      {/* Fullscreen Cinema Video Player */}
      {playingState && (
        <VideoPlayerModal
          item={playingState.item}
          session={session}
          startPositionTicks={playingState.startTicks}
          defaultMaxBitrate={defaultMaxBitrate}
          onClose={handleClosePlayer}
          onRequestServerConnect={() => {
            setPlayingState(null);
            setShowConnectOverlay(true);
          }}
        />
      )}
    </div>
  );
}
