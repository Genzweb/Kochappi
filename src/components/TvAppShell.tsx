import { useEffect, useState } from 'react';
import {
  Clapperboard,
  FolderKanban,
  Home,
  Info,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Tv,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  formatTicksToDuration,
  getItemImageUrl,
  getVideoQualityLabel,
} from '../services/jellyfinApi';
import type { JellyfinItem, JellyfinSession } from '../types/jellyfin';
import { CreatorCredit } from './CreatorCredit';
import { LibraryBrowser } from './LibraryBrowser';
import { MediaImage } from './MediaImage';
import { MediaRail } from './MediaRail';
import { SearchView } from './SearchView';

export type NavDestination = 'home' | 'movies' | 'shows' | 'libraries' | 'search';

export interface LibraryRailData {
  view: JellyfinItem;
  items: JellyfinItem[];
}

export interface EditionShellProps {
  session: JellyfinSession;
  userAvatarSrc: string | null;
  nav: NavDestination;
  setNav: (nav: NavDestination) => void;
  selectedLibraryId: string | null;
  setSelectedLibraryId: (id: string | null) => void;
  views: JellyfinItem[];
  resumeItems: JellyfinItem[];
  nextUpItems: JellyfinItem[];
  libraryRails: LibraryRailData[];
  heroCandidates: JellyfinItem[];
  heroIndex: number;
  setHeroIndex: (index: number) => void;
  loadingHome: boolean;
  homeError: string | null;
  onRetryHome: () => void;
  onSelectItem: (item: JellyfinItem) => void;
  onPlayItem: (item: JellyfinItem, startTicks?: number) => void;
  onOpenSettings: () => void;
  onOpenWhoIsWatching: () => void;
  onSwitchEdition: () => void;
}

const BRAND_LOGO_SRC = '/assets/aistudio/file_00000000fa948211ad3ddc31e46a5f66_08b77206.png';

export function TvAppShell({
  session,
  userAvatarSrc,
  nav,
  setNav,
  selectedLibraryId,
  setSelectedLibraryId,
  views,
  resumeItems,
  nextUpItems,
  libraryRails,
  heroCandidates,
  heroIndex,
  setHeroIndex,
  loadingHome,
  homeError,
  onRetryHome,
  onSelectItem,
  onPlayItem,
  onOpenSettings,
  onOpenWhoIsWatching,
  onSwitchEdition,
}: EditionShellProps) {
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const activeHero = heroCandidates[heroIndex] ?? null;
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

  const navItems: Array<{ key: NavDestination; label: string; icon: typeof Home }> = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'movies', label: 'Movies', icon: Clapperboard },
    { key: 'shows', label: 'TV Shows', icon: Tv },
    { key: 'libraries', label: 'Libraries', icon: FolderKanban },
    { key: 'search', label: 'Search', icon: Search },
  ];

  return (
    <div className="min-h-screen bg-[var(--theme-bg)] text-[#F4F4F6] flex transition-colors duration-300">
      {/* 10-Foot Android TV Leanback Left Sidebar Navigation */}
      <aside
        aria-label="TV Navigation"
        data-rail-id="tv-side-rail"
        className="fixed top-0 left-0 bottom-0 z-30 w-[84px] lg:w-[232px] bg-[var(--theme-surface)]/92 backdrop-blur-2xl border-r border-white/[0.08] flex flex-col justify-between py-6 px-3 lg:px-4"
      >
        <div className="space-y-6">
          {/* TV Brand Mark */}
          <button
            type="button"
            data-focusable="true"
            onClick={() => {
              setNav('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="KochappiMovies TV Home"
            className="w-full flex items-center justify-center lg:justify-start px-1 py-1 rounded-xl focus:outline-none cursor-pointer"
          >
            <img
              src={BRAND_LOGO_SRC}
              alt="KochappiMovies"
              referrerPolicy="no-referrer"
              className="hidden lg:block h-10 w-auto object-contain"
            />
            <img
              src="/assets/aistudio/file_0000000000348208b5e729fac5d479f4_2c19ccd6.png"
              alt="KochappiMovies"
              referrerPolicy="no-referrer"
              className="lg:hidden h-11 w-11 rounded-xl object-cover border border-white/15"
            />
          </button>

          {/* Active Viewer Profile Button */}
          <button
            type="button"
            data-focusable="true"
            onClick={onOpenWhoIsWatching}
            className="w-full min-h-[54px] flex items-center justify-center lg:justify-start gap-3 px-2 lg:px-3 py-2 rounded-2xl bg-white/[0.05] hover:bg-white/10 border border-white/[0.08] transition-colors cursor-pointer"
          >
            {userAvatarSrc ? (
              <img
                src={userAvatarSrc}
                alt={session.userName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-full object-cover shrink-0 border border-white/25"
              />
            ) : (
              <span
                className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-bold uppercase shrink-0"
                style={{
                  backgroundColor: 'var(--theme-accent)',
                  color: 'var(--theme-accent-fg)',
                }}
              >
                {session.userName.slice(0, 1)}
              </span>
            )}
            <div className="hidden lg:block min-w-0 text-left">
              <div className="text-sm font-semibold text-white truncate">{session.userName}</div>
              <div className="text-[11px] text-[#9DA3B0] truncate">Switch Profile</div>
            </div>
          </button>

          {/* Primary TV D-Pad Navigation Items */}
          <nav className="space-y-1.5">
            {navItems.map(({ key, label, icon: Icon }) => {
              const active = nav === key;
              return (
                <button
                  key={key}
                  type="button"
                  data-focusable="true"
                  onClick={() => {
                    setNav(key);
                    if (key === 'libraries') setSelectedLibraryId(null);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  style={
                    active
                      ? {
                          backgroundColor: 'rgba(255,255,255,0.1)',
                          borderColor: 'var(--theme-accent)',
                        }
                      : undefined
                  }
                  className={`relative w-full min-h-[52px] flex items-center justify-center lg:justify-start gap-3.5 px-3 lg:px-4 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'text-white font-semibold shadow-md'
                      : 'border-transparent text-[#9DA3B0] hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon
                    className="h-5 w-5 shrink-0"
                    style={active ? { color: 'var(--theme-accent)' } : undefined}
                    aria-hidden="true"
                  />
                  <span className="hidden lg:inline text-[15px] tracking-tight truncate">
                    {label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom TV Utility Actions */}
        <div className="space-y-1.5 pt-4 border-t border-white/[0.08]">
          <button
            type="button"
            data-focusable="true"
            onClick={onOpenSettings}
            className="w-full min-h-[48px] flex items-center justify-center lg:justify-start gap-3 px-3 lg:px-4 rounded-xl text-[#B8C2D4] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Settings className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline text-sm font-medium truncate">Themes &amp; Server</span>
          </button>

          <button
            type="button"
            data-focusable="true"
            onClick={onSwitchEdition}
            className="w-full min-h-[46px] flex items-center justify-center lg:justify-start gap-3 px-3 lg:px-4 rounded-xl text-[#8D99AE] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline text-xs font-medium truncate">Mobile Version</span>
          </button>
        </div>
      </aside>

      {/* Main 10-Foot Living Room Stage */}
      <div className="flex-1 min-w-0 pl-[84px] lg:pl-[232px] flex flex-col">
        {/* Subtle Living Room TV Status Clock Overlay */}
        <div className="pointer-events-none fixed top-5 right-8 z-20 hidden sm:flex items-center gap-3 px-4 py-1.5 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-xs font-mono tabular-nums text-white/90">
          <span style={{ color: 'var(--theme-accent)' }} className="font-sans font-semibold">
            TV
          </span>
          <span aria-hidden="true" className="text-white/30">
            ·
          </span>
          <span>{session.serverName}</span>
          <span aria-hidden="true" className="text-white/30">
            ·
          </span>
          <span>{clockText}</span>
        </div>

        <main className="flex-1">
          {nav === 'home' && (
            <div className="space-y-10 pb-10">
              {/* Full-Bleed 10-Foot TV Cinema Hero */}
              {activeHero ? (
                <section
                  data-rail-id="hero-actions-rail"
                  className="relative w-full min-h-[560px] lg:min-h-[76vh] max-h-[820px] flex items-end overflow-hidden"
                >
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeHero.Id}
                      initial={{ opacity: 0, scale: 1.03 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0"
                    >
                      <MediaImage
                        src={heroBackdrop}
                        alt={activeHero.Name}
                        loading="eager"
                        className="h-full w-full"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[var(--theme-bg)] via-[var(--theme-bg)]/50 to-black/25" />
                      <div className="absolute inset-0 bg-gradient-to-r from-[var(--theme-bg)]/94 via-[var(--theme-bg)]/48 to-transparent" />
                    </motion.div>
                  </AnimatePresence>

                  <div className="relative z-10 w-full px-8 lg:px-12 pb-12 pt-24 flex flex-col xl:flex-row xl:items-end justify-between gap-8">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={`tv-hero-${activeHero.Id}`}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                        className="max-w-2xl space-y-4"
                      >
                        <p
                          className="text-sm font-semibold tracking-wide"
                          style={{ color: 'var(--theme-accent)' }}
                        >
                          {activeHero.Type === 'Series' ? 'Featured Series' : 'Featured Film'}
                          {activeHero.Genres?.length
                            ? ` · ${activeHero.Genres.slice(0, 2).join(' / ')}`
                            : ''}
                        </p>

                        <h1 className="font-display text-4xl sm:text-5xl xl:text-6xl font-bold tracking-tight text-white leading-[1.05] drop-shadow-md">
                          {activeHero.Name}
                        </h1>

                        {heroMetaParts.length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#D6DAE4] tabular-nums">
                            {heroMetaParts.map((part, idx) => (
                              <span
                                key={`${part}-${idx}`}
                                className="inline-flex items-center gap-3"
                              >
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
                          <p className="text-base text-[#D4D8E2] line-clamp-3 leading-relaxed max-w-xl">
                            {activeHero.Overview}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-4 pt-2">
                          <button
                            type="button"
                            data-focusable="true"
                            data-auto-focus="true"
                            onClick={() => {
                              if (activeHero.Type === 'Series') {
                                onSelectItem(activeHero);
                              } else {
                                onPlayItem(activeHero, activeHero.UserData?.PlaybackPositionTicks);
                              }
                            }}
                            className="min-h-[56px] inline-flex items-center justify-center gap-2.5 rounded-xl theme-cta-btn font-bold text-base px-8 py-3.5 transition-all hover:scale-[1.03] focus-visible:scale-[1.05] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Play className="h-5 w-5 fill-current" aria-hidden="true" />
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
                            onClick={() => onSelectItem(activeHero)}
                            className="min-h-[56px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/15 text-white font-semibold text-base px-7 py-3.5 transition-all hover:scale-[1.03] focus-visible:scale-[1.05] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Info className="h-5 w-5" aria-hidden="true" />
                            <span>More Info</span>
                          </button>
                        </div>
                      </motion.div>
                    </AnimatePresence>

                    {heroCandidates.length > 1 && (
                      <div className="flex items-center gap-2 shrink-0">
                        {heroCandidates.map((cand, idx) => (
                          <button
                            key={cand.Id}
                            type="button"
                            data-focusable="true"
                            onClick={() => setHeroIndex(idx)}
                            aria-label={`Spotlight ${cand.Name}`}
                            style={
                              idx === heroIndex
                                ? {
                                    backgroundColor: 'var(--theme-accent)',
                                    color: 'var(--theme-accent-fg)',
                                  }
                                : undefined
                            }
                            className={`min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                              idx === heroIndex
                                ? 'shadow-md'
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
                <div className="h-[540px] flex items-center justify-center gap-3 text-base text-[#9DA3B0]">
                  <Loader2
                    className="h-6 w-6 animate-spin"
                    style={{ color: 'var(--theme-accent)' }}
                  />
                  <span>Loading your TV libraries…</span>
                </div>
              ) : null}

              {homeError && (
                <div className="mx-8 lg:mx-12 rounded-xl bg-red-500/10 border border-red-500/25 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-sm text-red-200">{homeError}</p>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onRetryHome}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              <MediaRail
                title="Continue Watching"
                subtitle="Resume right where you left off"
                items={resumeItems}
                session={session}
                variant="landscape"
                onSelect={onSelectItem}
                onPlayDirect={(item) => onPlayItem(item, item.UserData?.PlaybackPositionTicks)}
              />

              <MediaRail
                title="Next Up"
                subtitle="Next episodes ready on the big screen"
                items={nextUpItems}
                session={session}
                variant="landscape"
                onSelect={onSelectItem}
                onPlayDirect={(item) => onPlayItem(item, item.UserData?.PlaybackPositionTicks)}
              />

              {libraryRails.map(({ view, items }) => (
                <MediaRail
                  key={view.Id}
                  title={`Recently Added in ${view.Name}`}
                  items={items}
                  session={session}
                  variant="poster"
                  onSelect={onSelectItem}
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
                  <div className="px-8 py-20 text-center space-y-2">
                    <p className="text-lg font-medium text-white">Your library is empty</p>
                    <p className="text-sm text-[#9DA3B0]">
                      Add media folders on your server and refresh to browse them here.
                    </p>
                  </div>
                )}
            </div>
          )}

          {nav === 'movies' && (
            <div className="pt-12">
              <LibraryBrowser
                session={session}
                views={views}
                filterType="Movie"
                title="Movies"
                onSelectItem={onSelectItem}
              />
            </div>
          )}

          {nav === 'shows' && (
            <div className="pt-12">
              <LibraryBrowser
                session={session}
                views={views}
                filterType="Series"
                title="TV Shows"
                onSelectItem={onSelectItem}
              />
            </div>
          )}

          {nav === 'libraries' && (
            <div className="pt-12">
              <LibraryBrowser
                session={session}
                views={views}
                initialLibraryId={selectedLibraryId}
                title="Libraries"
                onSelectItem={onSelectItem}
              />
            </div>
          )}

          {nav === 'search' && (
            <div className="pt-12">
              <SearchView session={session} onSelectItem={onSelectItem} />
            </div>
          )}
        </main>

        <footer className="px-8 lg:px-12 py-6 border-t border-white/[0.06]">
          <CreatorCredit />
        </footer>
      </div>
    </div>
  );
}
