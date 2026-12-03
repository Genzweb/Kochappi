import { useEffect, useMemo, useState } from 'react';
import { Check, Film, Loader2 } from 'lucide-react';
import {
  formatTicksToDuration,
  getGenres,
  getItemImageUrl,
  getLibraryItems,
} from '../services/jellyfinApi';
import { PREVIEW_ITEMS } from '../services/previewLibrary';
import type { JellyfinItem, JellyfinSession } from '../types/jellyfin';
import { MediaImage } from './MediaImage';

interface LibraryBrowserProps {
  session: JellyfinSession;
  views: JellyfinItem[];
  initialLibraryId?: string | null;
  filterType?: 'Movie' | 'Series' | null;
  title: string;
  onSelectItem: (item: JellyfinItem) => void;
}

type StatusFilter = 'all' | 'unplayed' | 'favorites';
type SortKey = 'DateCreated' | 'SortName' | 'CommunityRating' | 'PremiereDate';

export function LibraryBrowser({
  session,
  views,
  initialLibraryId,
  filterType,
  title,
  onSelectItem,
}: LibraryBrowserProps) {
  const [selectedLibraryId, setSelectedLibraryId] = useState<string>(initialLibraryId ?? 'all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('DateCreated');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [genres, setGenres] = useState<string[]>([]);
  const [items, setItems] = useState<JellyfinItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedLibraryId(initialLibraryId ?? 'all');
  }, [initialLibraryId]);

  useEffect(() => {
    let cancelled = false;
    const loadGenres = async () => {
      if (session.mode === 'preview') {
        const uniq = Array.from(
          new Set(PREVIEW_ITEMS.flatMap((i) => i.Genres ?? []))
        ).sort();
        if (!cancelled) setGenres(uniq);
        return;
      }
      try {
        const list = await getGenres(
          session,
          selectedLibraryId !== 'all' ? selectedLibraryId : undefined
        );
        if (!cancelled) setGenres(list.slice(0, 18));
      } catch {
        if (!cancelled) setGenres([]);
      }
    };
    void loadGenres();
    return () => {
      cancelled = true;
    };
  }, [session, selectedLibraryId]);

  useEffect(() => {
    let cancelled = false;

    const loadItems = async () => {
      setLoading(true);
      setError(null);

      if (session.mode === 'preview') {
        let filtered = [...PREVIEW_ITEMS];
        if (filterType) {
          filtered = filtered.filter((i) => i.Type === filterType);
        } else if (selectedLibraryId === 'lib-movies') {
          filtered = filtered.filter((i) => i.Type === 'Movie');
        } else if (selectedLibraryId === 'lib-shows') {
          filtered = filtered.filter((i) => i.Type === 'Series');
        } else if (selectedLibraryId === 'lib-docs') {
          filtered = filtered.filter((i) => i.Genres?.includes('Documentary'));
        }

        if (statusFilter === 'unplayed') {
          filtered = filtered.filter((i) => !i.UserData?.Played);
        } else if (statusFilter === 'favorites') {
          filtered = filtered.filter((i) => i.UserData?.IsFavorite);
        }
        if (selectedGenre !== 'all') {
          filtered = filtered.filter((i) => i.Genres?.includes(selectedGenre));
        }

        filtered.sort((a, b) => {
          if (sortBy === 'SortName') return a.Name.localeCompare(b.Name);
          if (sortBy === 'CommunityRating') {
            return (b.CommunityRating ?? 0) - (a.CommunityRating ?? 0);
          }
          if (sortBy === 'PremiereDate') {
            return (b.ProductionYear ?? 0) - (a.ProductionYear ?? 0);
          }
          return 0;
        });

        if (!cancelled) {
          setItems(filtered);
          setTotalCount(filtered.length);
          setLoading(false);
        }
        return;
      }

      try {
        const filters: string[] = [];
        if (statusFilter === 'unplayed') filters.push('IsUnplayed');
        if (statusFilter === 'favorites') filters.push('IsFavorite');

        const includeTypes = filterType
          ? [filterType]
          : ['Movie', 'Series', 'MusicVideo', 'Video'];

        const res = await getLibraryItems(session, {
          parentId: selectedLibraryId !== 'all' ? selectedLibraryId : undefined,
          includeItemTypes: includeTypes,
          sortBy,
          sortOrder: sortBy === 'SortName' ? 'Ascending' : 'Descending',
          filters: filters.length ? filters : undefined,
          genres: selectedGenre !== 'all' ? [selectedGenre] : undefined,
          limit: 60,
        });

        if (!cancelled) {
          setItems(res.Items ?? []);
          setTotalCount(res.TotalRecordCount ?? res.Items?.length ?? 0);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load library items.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadItems();
    return () => {
      cancelled = true;
    };
  }, [session, selectedLibraryId, filterType, statusFilter, sortBy, selectedGenre]);

  const showLibraryTabs = useMemo(() => !filterType && views.length > 0, [filterType, views]);

  return (
    <div className="px-5 sm:px-8 lg:px-12 pt-6 pb-16 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-[#9DA3B0] mt-1 tabular-nums">
            {loading ? 'Loading collection…' : `${totalCount} ${totalCount === 1 ? 'title' : 'titles'}`}
          </p>
        </div>

        {/* Interactive Filter & Sort Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Status Segmented Control */}
          <div className="inline-flex items-center p-1 rounded-xl bg-[var(--theme-surface)] border border-white/[0.08]">
            {(
              [
                ['all', 'All'],
                ['unplayed', 'Unwatched'],
                ['favorites', 'Favorites'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-focusable="true"
                onClick={() => setStatusFilter(key)}
                style={
                  statusFilter === key
                    ? { backgroundColor: 'var(--theme-accent)', color: 'var(--theme-accent-fg)' }
                    : undefined
                }
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === key ? '' : 'text-[#9DA3B0] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Sort Select */}
          <label className="sr-only" htmlFor="library-sort">
            Sort titles
          </label>
          <select
            id="library-sort"
            data-focusable="true"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="min-h-[48px] px-3.5 py-2 rounded-xl bg-[var(--theme-surface)] border border-white/[0.08] text-xs font-medium text-white focus:outline-none focus:border-[var(--theme-accent)] cursor-pointer"
          >
            <option value="DateCreated">Recently Added</option>
            <option value="SortName">Title A–Z</option>
            <option value="CommunityRating">Highest Rated</option>
            <option value="PremiereDate">Release Year</option>
          </select>

          {/* Genre Select */}
          {genres.length > 0 && (
            <>
              <label className="sr-only" htmlFor="library-genre">
                Filter by genre
              </label>
              <select
                id="library-genre"
                data-focusable="true"
                value={selectedGenre}
                onChange={(e) => setSelectedGenre(e.target.value)}
                className="min-h-[48px] px-3.5 py-2 rounded-xl bg-[var(--theme-surface)] border border-white/[0.08] text-xs font-medium text-white focus:outline-none focus:border-[var(--theme-accent)] cursor-pointer"
              >
                <option value="all">All Genres</option>
                {genres.map((genre) => (
                  <option key={genre} value={genre}>
                    {genre}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      {/* Library View Selector */}
      {showLibraryTabs && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 border-b border-white/[0.08]">
          <button
            type="button"
            data-focusable="true"
            onClick={() => setSelectedLibraryId('all')}
            style={selectedLibraryId === 'all' ? { borderColor: 'var(--theme-accent)' } : undefined}
            className={`min-h-[44px] px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedLibraryId === 'all'
                ? 'text-white'
                : 'border-transparent text-[#9DA3B0] hover:text-white'
            }`}
          >
            All Libraries
          </button>
          {views.map((view) => (
            <button
              key={view.Id}
              type="button"
              data-focusable="true"
              onClick={() => setSelectedLibraryId(view.Id)}
              style={
                selectedLibraryId === view.Id ? { borderColor: 'var(--theme-accent)' } : undefined
              }
              className={`min-h-[44px] px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedLibraryId === view.Id
                  ? 'text-white'
                  : 'border-transparent text-[#9DA3B0] hover:text-white'
              }`}
            >
              {view.Name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-3 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="space-y-2.5 animate-pulse">
              <div className="aspect-[2/3] rounded-xl bg-[#12141A]" />
              <div className="h-3.5 w-3/4 rounded bg-[#181B22]" />
              <div className="h-3 w-1/2 rounded bg-[#12141A]" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="py-20 text-center space-y-2">
          <Film className="h-9 w-9 text-white/20 mx-auto" aria-hidden="true" />
          <p className="text-base font-medium text-white">No titles match these filters</p>
          <p className="text-sm text-[#9DA3B0]">
            Try clearing the genre or watched filter to browse the full library.
          </p>
          {(statusFilter !== 'all' || selectedGenre !== 'all') && (
            <button
              type="button"
              data-focusable="true"
              onClick={() => {
                setStatusFilter('all');
                setSelectedGenre('all');
              }}
              className="mt-4 min-h-[44px] px-4 py-2 rounded-xl bg-[#181B22] hover:bg-[#222630] text-sm font-medium text-white cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
          {items.map((item) => {
            const poster = getItemImageUrl(session, item, 'Primary', 420);
            const meta: string[] = [];
            if (item.ProductionYear) meta.push(String(item.ProductionYear));
            if (item.RunTimeTicks && item.Type === 'Movie') {
              meta.push(formatTicksToDuration(item.RunTimeTicks));
            } else if (item.CommunityRating) {
              meta.push(`${item.CommunityRating.toFixed(1)} ★`);
            }
            return (
              <button
                key={item.Id}
                type="button"
                data-focusable="true"
                onClick={() => onSelectItem(item)}
                className="group text-left rounded-xl focus:outline-none transition-transform duration-150 hover:scale-[1.02] focus-visible:scale-[1.03] cursor-pointer"
              >
                <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[var(--theme-surface)] border border-white/[0.08]">
                  <MediaImage
                    src={poster}
                    alt={item.Name}
                    fallbackTitle={item.Name}
                    className="h-full w-full transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                  {item.UserData?.Played && (
                    <span
                      title="Watched"
                      style={{ color: 'var(--theme-accent)' }}
                      className="absolute top-2.5 right-2.5 h-6 w-6 rounded-full bg-[var(--theme-bg)]/80 border border-white/15 flex items-center justify-center"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                  {(item.UserData?.PlayedPercentage ?? 0) > 0 &&
                    (item.UserData?.PlayedPercentage ?? 0) < 98 && (
                      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                        <div
                          className="h-full"
                          style={{
                            width: `${Math.max(4, item.UserData?.PlayedPercentage ?? 0)}%`,
                            backgroundColor: 'var(--theme-accent)',
                          }}
                        />
                      </div>
                    )}
                </div>
                <div className="mt-2.5 px-0.5">
                  <div className="text-sm font-semibold text-[#F4F4F6] group-hover:text-white truncate">
                    {item.Name}
                  </div>
                  {meta.length > 0 && (
                    <div className="text-xs text-[#9DA3B0] mt-0.5 truncate tabular-nums">
                      {meta.join(' · ')}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {loading && items.length > 0 && (
        <div className="flex justify-center pt-4">
          <Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--theme-accent)' }} />
        </div>
      )}
    </div>
  );
}
