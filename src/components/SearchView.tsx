import { useEffect, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { getItemImageUrl, getLibraryItems } from '../services/jellyfinApi';
import { PREVIEW_EPISODES, PREVIEW_ITEMS } from '../services/previewLibrary';
import type { JellyfinItem, JellyfinSession } from '../types/jellyfin';
import { MediaImage } from './MediaImage';

interface SearchViewProps {
  session: JellyfinSession;
  onSelectItem: (item: JellyfinItem) => void;
}

const QUICK_SUGGESTIONS = ['Sci-Fi', 'Thriller', 'Drama', 'Documentary', '4K', '2025'];

export function SearchView({ session, onSelectItem }: SearchViewProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<JellyfinItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setHasSearched(false);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setHasSearched(true);
      try {
        if (session.mode === 'preview') {
          const allEpisodes = Object.values(PREVIEW_EPISODES).flat();
          const pool = [...PREVIEW_ITEMS, ...allEpisodes];
          const lower = trimmed.toLowerCase();
          const matched = pool.filter((item) => {
            const fields = [
              item.Name,
              item.SeriesName,
              item.Overview,
              String(item.ProductionYear ?? ''),
              ...(item.Genres ?? []),
              ...(item.People?.map((p) => p.Name) ?? []),
            ]
              .filter(Boolean)
              .join(' ')
              .toLowerCase();
            return fields.includes(lower);
          });
          if (!cancelled) setResults(matched);
          return;
        }

        const res = await getLibraryItems(session, {
          searchTerm: trimmed,
          includeItemTypes: ['Movie', 'Series', 'Episode'],
          limit: 36,
        });
        if (!cancelled) setResults(res.Items ?? []);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, session]);

  return (
    <div className="px-5 sm:px-8 lg:px-12 pt-6 pb-16 space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Search
        </h1>
        <p className="text-xs sm:text-sm text-[#9DA3B0] mt-1">
          Find movies, series, episodes, and genres across {session.serverName}.
        </p>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#6B7280]"
          aria-hidden="true"
        />
        <input
          type="search"
          data-focusable="true"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search titles, actors, or genres…"
          aria-label="Search library"
          className="w-full min-h-[54px] pl-12 pr-12 py-3.5 rounded-2xl bg-[var(--theme-surface)] border border-white/10 text-base text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[var(--theme-accent)]"
        />
        {query && (
          <button
            type="button"
            data-focusable="true"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9DA3B0] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Quick Filter Buttons (helpful on TV remotes) */}
      {!hasSearched && (
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[#9DA3B0]">Quick Lookups</p>
          <div className="flex flex-wrap gap-2">
            {QUICK_SUGGESTIONS.map((term) => (
              <button
                key={term}
                type="button"
                data-focusable="true"
                onClick={() => setQuery(term)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--theme-surface)] hover:bg-[var(--theme-elevated)] border border-white/[0.08] text-sm font-medium text-[#C8CDD8] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#9DA3B0]">
          <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--theme-accent)' }} />
          <span>Searching library…</span>
        </div>
      )}

      {!loading && hasSearched && results.length === 0 && (
        <div className="py-16 text-center space-y-1.5">
          <p className="text-base font-medium text-white">No matches for “{query}”</p>
          <p className="text-sm text-[#9DA3B0]">
            Check the spelling or try searching by release year or genre.
          </p>
        </div>
      )}

      {!loading && results.length > 0 && (
        <div className="space-y-4">
          <p className="text-xs text-[#9DA3B0] tabular-nums">
            {results.length} {results.length === 1 ? 'result' : 'results'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
            {results.map((item) => {
              const img = getItemImageUrl(
                session,
                item,
                item.Type === 'Episode' ? 'Backdrop' : 'Primary',
                420
              );
              return (
                <button
                  key={item.Id}
                  type="button"
                  data-focusable="true"
                  onClick={() => onSelectItem(item)}
                  className="group text-left rounded-xl focus:outline-none transition-transform duration-150 hover:scale-[1.02] focus-visible:scale-[1.03] cursor-pointer"
                >
                  <div className="aspect-[2/3] rounded-xl overflow-hidden bg-[var(--theme-surface)] border border-white/[0.08]">
                    <MediaImage
                      src={img}
                      alt={item.Name}
                      fallbackTitle={item.Name}
                      className="h-full w-full transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="mt-2.5 px-0.5">
                    <div className="text-sm font-semibold text-white truncate">{item.Name}</div>
                    <div className="text-xs text-[#9DA3B0] mt-0.5 truncate tabular-nums">
                      {[
                        item.Type === 'Series'
                          ? 'Series'
                          : item.Type === 'Episode'
                            ? item.SeriesName ?? 'Episode'
                            : 'Movie',
                        item.ProductionYear ? String(item.ProductionYear) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
