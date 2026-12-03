import {
  Clapperboard,
  Home,
  Info,
  Loader2,
  Monitor,
  Play,
  RefreshCw,
  Search,
  Settings,
  Tv,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  formatTicksToDuration,
  getItemImageUrl,
  getVideoQualityLabel,
} from '../services/jellyfinApi';
import { CreatorCredit } from './CreatorCredit';
import { LibraryBrowser } from './LibraryBrowser';
import { MediaImage } from './MediaImage';
import { MediaRail } from './MediaRail';
import { SearchView } from './SearchView';
import type { EditionShellProps } from './TvAppShell';

const BRAND_LOGO_SRC = '/assets/aistudio/file_00000000fa948211ad3ddc31e46a5f66_08b77206.png';

export function MobileAppShell({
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
  const activeHero = heroCandidates[heroIndex] ?? null;
  // Mobile Hero prefers crisp vertical Primary poster artwork (just like Netflix/Prime mobile)
  const mobileHeroArt = activeHero
    ? getItemImageUrl(session, activeHero, 'Primary', 900) ??
      getItemImageUrl(session, activeHero, 'Backdrop', 1000)
    : null;
  const heroQuality = activeHero ? getVideoQualityLabel(activeHero) : null;
  const heroMetaParts = activeHero
    ? [
        activeHero.ProductionYear ? String(activeHero.ProductionYear) : null,
        activeHero.OfficialRating ?? null,
        activeHero.RunTimeTicks && activeHero.Type === 'Movie'
          ? formatTicksToDuration(activeHero.RunTimeTicks)
          : null,
        heroQuality,
      ].filter((v): v is string => Boolean(v))
    : [];

  return (
    <div className="min-h-screen bg-[#02050C] flex justify-center">
      {/* Dedicated Mobile Viewport Shell: edge-to-edge on phones, clean 460px mobile frame on wide desktop screens */}
      <div className="relative w-full sm:max-w-[460px] min-h-screen bg-[var(--theme-bg)] text-[#F4F4F6] flex flex-col pb-20 sm:border-x sm:border-white/[0.08] sm:shadow-2xl transition-colors duration-300 overflow-x-clip">
        {/* Compact Mobile Header (non-fixed so fixed bottom nav stays strictly under 15% cap) */}
        <header className="flex items-center justify-between gap-3 px-4 pt-3 pb-2.5 bg-[var(--theme-bg)]">
          <button
            type="button"
            onClick={() => {
              setNav('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="KochappiMovies Mobile Home"
            className="flex items-center shrink-0 cursor-pointer"
          >
            <img
              src={BRAND_LOGO_SRC}
              alt="KochappiMovies"
              referrerPolicy="no-referrer"
              className="h-9 w-auto object-contain"
            />
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchEdition}
              title="Open TV Version"
              aria-label="Switch to TV Version"
              className="min-h-[40px] px-2.5 rounded-full bg-white/[0.06] hover:bg-white/12 border border-white/10 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C8CDD8] hover:text-white transition-colors cursor-pointer"
            >
              <Monitor className="h-3.5 w-3.5" style={{ color: 'var(--theme-accent)' }} />
              <span>TV</span>
            </button>

            <button
              type="button"
              onClick={onOpenWhoIsWatching}
              aria-label="Switch Profile"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full cursor-pointer"
            >
              {userAvatarSrc ? (
                <img
                  src={userAvatarSrc}
                  alt={session.userName}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full object-cover border border-white/25"
                />
              ) : (
                <span
                  className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold uppercase"
                  style={{
                    backgroundColor: 'var(--theme-accent)',
                    color: 'var(--theme-accent-fg)',
                  }}
                >
                  {session.userName.slice(0, 1)}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* One-Handed Quick Category Filter Bar (Home only) */}
        {nav === 'home' && (
          <div className="flex items-center gap-2 px-4 pb-3 overflow-x-auto no-scrollbar">
            {(
              [
                ['movies', 'Movies'],
                ['shows', 'TV Shows'],
                ['libraries', 'Libraries'],
              ] as const
            ).map(([dest, label]) => (
              <button
                key={dest}
                type="button"
                onClick={() => {
                  setNav(dest);
                  if (dest === 'libraries') setSelectedLibraryId(null);
                }}
                className="min-h-[36px] px-4 py-1.5 rounded-full bg-[var(--theme-surface)] hover:bg-[var(--theme-elevated)] border border-white/12 text-xs font-semibold text-[#D4D8E2] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Mobile Main Feed */}
        <main className="flex-1">
          {nav === 'home' && (
            <div className="space-y-7 pb-8">
              {/* Vertical Touch-First Featured Poster Hero Card */}
              {activeHero ? (
                <section className="px-4">
                  <div className="relative aspect-[4/5] w-full rounded-2xl overflow-hidden border border-white/12 bg-[var(--theme-surface)] shadow-2xl flex items-end">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeHero.Id}
                        initial={{ opacity: 0, scale: 1.03 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0"
                      >
                        <MediaImage
                          src={mobileHeroArt}
                          alt={activeHero.Name}
                          loading="eager"
                          className="h-full w-full"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[var(--theme-bg)] via-[var(--theme-bg)]/45 to-black/15" />
                      </motion.div>
                    </AnimatePresence>

                    <div className="relative z-10 w-full p-5 space-y-3 text-center">
                      <p
                        className="text-[11px] font-semibold tracking-wide"
                        style={{ color: 'var(--theme-accent)' }}
                      >
                        {activeHero.Genres?.slice(0, 3).join(' · ') ||
                          (activeHero.Type === 'Series' ? 'Featured Series' : 'Featured Film')}
                      </p>

                      <h1 className="font-display text-2xl font-bold tracking-tight text-white leading-tight drop-shadow">
                        {activeHero.Name}
                      </h1>

                      {heroMetaParts.length > 0 && (
                        <p className="text-xs text-[#D4D8E2] tabular-nums">
                          {heroMetaParts.join(' · ')}
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (activeHero.Type === 'Series') {
                              onSelectItem(activeHero);
                            } else {
                              onPlayItem(activeHero, activeHero.UserData?.PlaybackPositionTicks);
                            }
                          }}
                          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl theme-cta-btn font-bold text-sm px-4 py-2.5 cursor-pointer"
                        >
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          <span>
                            {activeHero.Type === 'Series'
                              ? 'Episodes'
                              : (activeHero.UserData?.PlayedPercentage ?? 0) > 2
                                ? 'Resume'
                                : 'Play'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectItem(activeHero)}
                          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-white/14 hover:bg-white/22 backdrop-blur-md border border-white/15 text-white font-semibold text-sm px-4 py-2.5 cursor-pointer"
                        >
                          <Info className="h-4 w-4" aria-hidden="true" />
                          <span>Details</span>
                        </button>
                      </div>

                      {heroCandidates.length > 1 && (
                        <div className="flex items-center justify-center gap-1.5 pt-1">
                          {heroCandidates.map((cand, idx) => (
                            <button
                              key={cand.Id}
                              type="button"
                              onClick={() => setHeroIndex(idx)}
                              aria-label={`Spotlight ${cand.Name}`}
                              style={
                                idx === heroIndex
                                  ? { backgroundColor: 'var(--theme-accent)' }
                                  : undefined
                              }
                              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                idx === heroIndex ? 'w-6' : 'w-2 bg-white/30'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              ) : loadingHome ? (
                <div className="h-[360px] flex items-center justify-center gap-2.5 text-sm text-[#9DA3B0]">
                  <Loader2
                    className="h-5 w-5 animate-spin"
                    style={{ color: 'var(--theme-accent)' }}
                  />
                  <span>Loading your libraries…</span>
                </div>
              ) : null}

              {homeError && (
                <div className="mx-4 rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-3.5 flex items-center justify-between gap-3">
                  <p className="text-xs text-red-200">{homeError}</p>
                  <button
                    type="button"
                    onClick={onRetryHome}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-xs font-semibold text-white shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              <MediaRail
                title="Continue Watching"
                items={resumeItems}
                session={session}
                variant="landscape"
                onSelect={onSelectItem}
                onPlayDirect={(item) => onPlayItem(item, item.UserData?.PlaybackPositionTicks)}
              />

              <MediaRail
                title="Next Up"
                items={nextUpItems}
                session={session}
                variant="landscape"
                onSelect={onSelectItem}
                onPlayDirect={(item) => onPlayItem(item, item.UserData?.PlaybackPositionTicks)}
              />

              {libraryRails.map(({ view, items }) => (
                <MediaRail
                  key={view.Id}
                  title={view.Name}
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
                  <div className="px-6 py-16 text-center space-y-2">
                    <p className="text-base font-medium text-white">Your library is empty</p>
                    <p className="text-xs text-[#9DA3B0]">
                      Add media folders on your server and refresh to browse them here.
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
              onSelectItem={onSelectItem}
            />
          )}

          {nav === 'shows' && (
            <LibraryBrowser
              session={session}
              views={views}
              filterType="Series"
              title="TV Shows"
              onSelectItem={onSelectItem}
            />
          )}

          {nav === 'libraries' && (
            <LibraryBrowser
              session={session}
              views={views}
              initialLibraryId={selectedLibraryId}
              title="Libraries"
              onSelectItem={onSelectItem}
            />
          )}

          {nav === 'search' && <SearchView session={session} onSelectItem={onSelectItem} />}
        </main>

        {/* Mobile Index Footer Credit */}
        <footer className="px-4 py-6 border-t border-white/[0.06]">
          <CreatorCredit />
        </footer>

        {/* Thumb-Zone Fixed Bottom Mobile Tab Bar (h-16, strictly under 15% cap) */}
        <nav
          aria-label="Mobile navigation"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full sm:max-w-[460px] z-40 bg-[var(--theme-surface)]/95 backdrop-blur-xl border-t border-white/[0.08] pb-safe"
        >
          <div className="grid grid-cols-5 items-center h-16">
            {(
              [
                { key: 'home', label: 'Home', icon: Home },
                { key: 'movies', label: 'Movies', icon: Clapperboard },
                { key: 'shows', label: 'Shows', icon: Tv },
                { key: 'search', label: 'Search', icon: Search },
                { key: 'settings', label: 'Account', icon: Settings },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = key === 'settings' ? false : nav === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (key === 'settings') {
                      onOpenSettings();
                    } else {
                      setNav(key);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  style={active ? { color: 'var(--theme-accent)' } : undefined}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    active ? '' : 'text-[#8D99AE]'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="text-[10px] font-medium tracking-tight leading-none">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
