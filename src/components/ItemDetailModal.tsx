import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Heart, Loader2, Play, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  formatTicksRemaining,
  formatTicksToDuration,
  getAudioLabel,
  getItemDetail,
  getItemImageUrl,
  getPersonDetail,
  getPersonFilmography,
  getPersonImageUrl,
  getSeasonEpisodes,
  getSeriesSeasons,
  getSimilarItems,
  getVideoQualityLabel,
  setFavoriteStatus,
  setPlayedStatus,
} from '../services/jellyfinApi';
import { PREVIEW_EPISODES, PREVIEW_ITEMS, PREVIEW_SEASONS } from '../services/previewLibrary';
import type { JellyfinItem, JellyfinPerson, JellyfinSession } from '../types/jellyfin';
import { MediaImage } from './MediaImage';

interface ItemDetailModalProps {
  item: JellyfinItem;
  session: JellyfinSession;
  onClose: () => void;
  onPlay: (item: JellyfinItem, startPositionTicks?: number) => void;
  onSelectItem: (item: JellyfinItem) => void;
  onItemMutated: (updated: JellyfinItem) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function CastAvatar({
  src,
  name,
  sizeClass = 'h-14 w-14',
  textClass = 'text-sm',
}: {
  src: string | null;
  name: string;
  sizeClass?: string;
  textClass?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${sizeClass} rounded-full shrink-0 border border-white/15 bg-gradient-to-br from-white/15 via-white/5 to-black/40 flex items-center justify-center font-display font-bold text-white/85 ${textClass}`}
      >
        {getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-full object-cover object-top shrink-0 border border-white/15 bg-white/5`}
    />
  );
}

export function ItemDetailModal({
  item,
  session,
  onClose,
  onPlay,
  onSelectItem,
  onItemMutated,
}: ItemDetailModalProps) {
  const [detail, setDetail] = useState<JellyfinItem>(item);
  const [seasons, setSeasons] = useState<JellyfinItem[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);
  const [episodes, setEpisodes] = useState<JellyfinItem[]>([]);
  const [similar, setSimilar] = useState<JellyfinItem[]>([]);
  const [loadingExtra, setLoadingExtra] = useState(false);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [mutatingFav, setMutatingFav] = useState(false);
  const [mutatingPlayed, setMutatingPlayed] = useState(false);

  // Selected Cast Member Detail Overlay State
  const [selectedPerson, setSelectedPerson] = useState<JellyfinPerson | null>(null);
  const [personDetail, setPersonDetail] = useState<JellyfinItem | null>(null);
  const [personCredits, setPersonCredits] = useState<JellyfinItem[]>([]);
  const [loadingPerson, setLoadingPerson] = useState(false);

  useEffect(() => {
    setDetail(item);
    setSeasons([]);
    setSelectedSeasonId(null);
    setEpisodes([]);
    setSimilar([]);
    setSelectedPerson(null);
    setPersonDetail(null);
    setPersonCredits([]);

    let cancelled = false;

    const loadAll = async () => {
      setLoadingExtra(true);
      try {
        if (session.mode === 'preview') {
          const found = PREVIEW_ITEMS.find((p) => p.Id === item.Id) ?? item;
          if (!cancelled) setDetail(found);

          if (found.Type === 'Series') {
            const s = PREVIEW_SEASONS[found.Id] ?? [];
            if (!cancelled) {
              setSeasons(s);
              if (s[0]) {
                setSelectedSeasonId(s[0].Id);
                setEpisodes(PREVIEW_EPISODES[s[0].Id] ?? []);
              }
            }
          }
          if (!cancelled) {
            setSimilar(PREVIEW_ITEMS.filter((p) => p.Id !== found.Id));
          }
          return;
        }

        const [fullDetail, sim] = await Promise.all([
          getItemDetail(session, item.Id).catch(() => item),
          getSimilarItems(session, item.Id, 8).catch(() => []),
        ]);
        if (cancelled) return;
        setDetail(fullDetail);
        setSimilar(sim);

        if (fullDetail.Type === 'Series') {
          const seasonList = await getSeriesSeasons(session, fullDetail.Id).catch(() => []);
          if (cancelled) return;
          setSeasons(seasonList);
          if (seasonList[0]) {
            setSelectedSeasonId(seasonList[0].Id);
            setLoadingEpisodes(true);
            const eps = await getSeasonEpisodes(session, fullDetail.Id, seasonList[0].Id).catch(
              () => []
            );
            if (!cancelled) {
              setEpisodes(eps);
              setLoadingEpisodes(false);
            }
          }
        }
      } finally {
        if (!cancelled) setLoadingExtra(false);
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [item, session]);

  // Load Cast Member Bio & Filmography when a cast card is clicked
  useEffect(() => {
    if (!selectedPerson) {
      setPersonDetail(null);
      setPersonCredits([]);
      setLoadingPerson(false);
      return;
    }

    let cancelled = false;
    const loadPerson = async () => {
      setLoadingPerson(true);
      try {
        if (session.mode === 'preview') {
          const matching = PREVIEW_ITEMS.filter((entry) =>
            entry.People?.some((p) => p.Name === selectedPerson.Name)
          );
          if (!cancelled) {
            setPersonDetail({
              Id: selectedPerson.Id,
              Name: selectedPerson.Name,
              Type: 'Person',
              Overview: `Featured cast member in ${detail.Name}${
                selectedPerson.Role ? ` as ${selectedPerson.Role}` : ''
              }. Connect your live server to browse full biographies and library filmography.`,
            });
            setPersonCredits(matching);
          }
          return;
        }

        const [pDetail, credits] = await Promise.all([
          getPersonDetail(session, selectedPerson.Id).catch(() => null),
          getPersonFilmography(session, selectedPerson.Id).catch(() => []),
        ]);
        if (!cancelled) {
          setPersonDetail(pDetail);
          setPersonCredits(credits);
        }
      } finally {
        if (!cancelled) setLoadingPerson(false);
      }
    };

    void loadPerson();
    return () => {
      cancelled = true;
    };
  }, [selectedPerson, session, detail.Name]);

  const handleSelectSeason = async (seasonId: string) => {
    setSelectedSeasonId(seasonId);
    if (session.mode === 'preview') {
      setEpisodes(PREVIEW_EPISODES[seasonId] ?? []);
      return;
    }
    setLoadingEpisodes(true);
    try {
      const eps = await getSeasonEpisodes(session, detail.Id, seasonId);
      setEpisodes(eps);
    } finally {
      setLoadingEpisodes(false);
    }
  };

  const handleToggleFavorite = async () => {
    const nextFav = !detail.UserData?.IsFavorite;
    setMutatingFav(true);
    try {
      if (session.mode === 'live') {
        await setFavoriteStatus(session, detail.Id, nextFav);
      }
      const updated: JellyfinItem = {
        ...detail,
        UserData: { ...detail.UserData, IsFavorite: nextFav },
      };
      setDetail(updated);
      onItemMutated(updated);
    } finally {
      setMutatingFav(false);
    }
  };

  const handleTogglePlayed = async () => {
    const nextPlayed = !detail.UserData?.Played;
    setMutatingPlayed(true);
    try {
      if (session.mode === 'live') {
        await setPlayedStatus(session, detail.Id, nextPlayed);
      }
      const updated: JellyfinItem = {
        ...detail,
        UserData: {
          ...detail.UserData,
          Played: nextPlayed,
          PlayedPercentage: nextPlayed ? 100 : 0,
          PlaybackPositionTicks: nextPlayed ? detail.RunTimeTicks : 0,
        },
      };
      setDetail(updated);
      onItemMutated(updated);
    } finally {
      setMutatingPlayed(false);
    }
  };

  const backdropUrl = getItemImageUrl(session, detail, 'Backdrop', 1400);
  const posterUrl = getItemImageUrl(session, detail, 'Primary', 500);
  const quality = getVideoQualityLabel(detail);
  const audio = getAudioLabel(detail);
  const resumeTicks = detail.UserData?.PlaybackPositionTicks ?? 0;
  const hasResume =
    detail.Type !== 'Series' &&
    resumeTicks > 600_000_000 &&
    (detail.UserData?.PlayedPercentage ?? 0) < 95;

  const isFavorite = Boolean(detail.UserData?.IsFavorite);
  const isPlayed = Boolean(detail.UserData?.Played);

  const metaParts: string[] = [];
  if (detail.ProductionYear) metaParts.push(String(detail.ProductionYear));
  if (detail.OfficialRating) metaParts.push(detail.OfficialRating);
  if (detail.RunTimeTicks && detail.Type !== 'Series') {
    metaParts.push(formatTicksToDuration(detail.RunTimeTicks));
  }
  if (detail.CommunityRating) metaParts.push(`${detail.CommunityRating.toFixed(1)} ★`);
  if (quality) metaParts.push(quality);
  if (audio) metaParts.push(audio);

  const primaryPlayTarget =
    detail.Type === 'Series'
      ? episodes.find((e) => !e.UserData?.Played) ?? episodes[0] ?? null
      : detail;

  const cast = useMemo(() => {
    const seen = new Set<string>();
    const list: JellyfinPerson[] = [];
    for (const person of detail.People ?? []) {
      if (person.Type !== 'Actor') continue;
      const dedupeKey = `${person.Id}-${person.Name}-${person.Role ?? ''}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      list.push(person);
      if (list.length >= 12) break;
    }
    return list;
  }, [detail.People]);
  const director = (detail.People ?? []).find((p) => p.Type === 'Director');

  const birthYear = personDetail?.PremiereDate
    ? new Date(personDetail.PremiereDate).getFullYear()
    : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      role="dialog"
      aria-modal="true"
      aria-label={selectedPerson ? selectedPerson.Name : detail.Name}
      data-modal-scope="true"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/80 backdrop-blur-md md:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (selectedPerson) {
            setSelectedPerson(null);
          } else {
            onClose();
          }
        }
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-5xl max-h-[92vh] md:max-h-[90vh] overflow-y-auto no-scrollbar rounded-t-3xl md:rounded-2xl bg-[var(--theme-surface)] border border-white/10 shadow-2xl"
      >
        {/* Mobile grab handle */}
        <div className="md:hidden sticky top-0 z-20 flex justify-center pt-3 pb-1 bg-gradient-to-b from-[var(--theme-surface)] to-transparent pointer-events-none">
          <div className="w-10 h-1.5 rounded-full bg-white/25" />
        </div>

        {/* Close Button */}
        <button
          type="button"
          data-focusable="true"
          onClick={onClose}
          aria-label="Close details"
          className="absolute top-4 right-4 z-30 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[var(--theme-bg)]/80 hover:bg-[var(--theme-elevated)] border border-white/15 text-white transition-colors cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <AnimatePresence mode="wait">
          {selectedPerson ? (
            /* Cast Member Rounded Photo Detail & Library Filmography View */
            <motion.div
              key={`person-${selectedPerson.Id}`}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="p-6 sm:p-9 space-y-8"
            >
              <button
                type="button"
                data-focusable="true"
                data-auto-focus="true"
                onClick={() => setSelectedPerson(null)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to {detail.Name}</span>
              </button>

              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 sm:gap-8 text-center sm:text-left">
                <div className="p-1 rounded-full bg-gradient-to-br from-[var(--theme-accent)]/70 via-white/20 to-transparent shadow-2xl shrink-0">
                  <CastAvatar
                    src={getPersonImageUrl(
                      session,
                      selectedPerson.Id,
                      selectedPerson.PrimaryImageTag ?? personDetail?.ImageTags?.Primary,
                      400
                    )}
                    name={selectedPerson.Name}
                    sizeClass="h-32 w-32 sm:h-40 sm:w-40"
                    textClass="text-3xl sm:text-4xl"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-3">
                  <div>
                    <p
                      className="text-xs font-semibold mb-1"
                      style={{ color: 'var(--theme-accent)' }}
                    >
                      Cast Details
                    </p>
                    <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
                      {selectedPerson.Name}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#B8C2D4]">
                      {selectedPerson.Role && <span>As {selectedPerson.Role}</span>}
                      {birthYear && Number.isFinite(birthYear) && (
                        <>
                          {selectedPerson.Role && (
                            <span aria-hidden="true" className="text-white/30">
                              ·
                            </span>
                          )}
                          <span>Born {birthYear}</span>
                        </>
                      )}
                      {personCredits.length > 0 && (
                        <>
                          {(selectedPerson.Role || birthYear) && (
                            <span aria-hidden="true" className="text-white/30">
                              ·
                            </span>
                          )}
                          <span>
                            {personCredits.length}{' '}
                            {personCredits.length === 1 ? 'title' : 'titles'} in library
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {loadingPerson ? (
                    <div className="py-4 flex items-center justify-center sm:justify-start gap-2 text-xs text-[#9DA3B0]">
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        style={{ color: 'var(--theme-accent)' }}
                      />
                      <span>Loading biography and credits…</span>
                    </div>
                  ) : personDetail?.Overview ? (
                    <p className="text-sm sm:text-[15px] text-[#C8CDD8] leading-relaxed max-w-2xl">
                      {personDetail.Overview}
                    </p>
                  ) : (
                    <p className="text-sm text-[#9DA3B0]">
                      No biography available from your media server metadata.
                    </p>
                  )}
                </div>
              </div>

              {/* Appears In (Library Filmography) */}
              <section className="pt-6 border-t border-white/[0.08] space-y-4">
                <h3 className="font-display text-base sm:text-lg font-semibold text-white">
                  Appears In Your Library
                </h3>
                {loadingPerson ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="space-y-2 animate-pulse">
                        <div className="aspect-[2/3] rounded-xl bg-white/[0.06]" />
                        <div className="h-3.5 w-3/4 rounded bg-white/[0.06]" />
                      </div>
                    ))}
                  </div>
                ) : personCredits.length === 0 ? (
                  <p className="text-sm text-[#9DA3B0]">
                    No additional movies or shows found for {selectedPerson.Name}.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-4">
                    {personCredits.map((credit) => (
                      <button
                        key={credit.Id}
                        type="button"
                        data-focusable="true"
                        onClick={() => {
                          setSelectedPerson(null);
                          onSelectItem(credit);
                        }}
                        className="group text-left rounded-xl focus:outline-none cursor-pointer"
                      >
                        <div className="aspect-[2/3] rounded-xl overflow-hidden bg-[var(--theme-elevated)] border border-white/[0.08]">
                          <MediaImage
                            src={getItemImageUrl(session, credit, 'Primary', 360)}
                            alt={credit.Name}
                            fallbackTitle={credit.Name}
                            className="h-full w-full transition-transform duration-300 group-hover:scale-[1.05]"
                          />
                        </div>
                        <div className="mt-2 text-sm font-medium text-white truncate">
                          {credit.Name}
                        </div>
                        <div className="text-xs text-[#9DA3B0] tabular-nums truncate">
                          {[
                            credit.Type === 'Series' ? 'Series' : 'Movie',
                            credit.ProductionYear ? String(credit.ProductionYear) : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </motion.div>
          ) : (
            /* Main Movie / Series Details View */
            <motion.div
              key={`detail-${detail.Id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              {/* Hero Backdrop Area */}
              <div className="relative h-60 sm:h-72 md:h-80 w-full overflow-hidden">
                <MediaImage
                  src={backdropUrl ?? posterUrl}
                  alt={detail.Name}
                  fallbackTitle={detail.Name}
                  loading="eager"
                  className="h-full w-full"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[var(--theme-surface)] via-[var(--theme-surface)]/55 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-r from-[var(--theme-surface)]/85 via-transparent to-transparent" />
              </div>

              {/* Content Body */}
              <div className="relative -mt-24 sm:-mt-28 px-5 sm:px-8 pb-10 space-y-8">
                <div className="flex flex-col sm:flex-row gap-6 items-start">
                  {/* Poster Thumbnail (Desktop/Tablet) */}
                  <div className="hidden sm:block w-36 md:w-44 aspect-[2/3] rounded-xl overflow-hidden border border-white/10 bg-[var(--theme-elevated)] shrink-0 shadow-xl">
                    <MediaImage
                      src={posterUrl}
                      alt={detail.Name}
                      fallbackTitle={detail.Name}
                      className="h-full w-full"
                    />
                  </div>

                  <div className="flex-1 min-w-0 pt-2">
                    {detail.SeriesName && (
                      <p
                        className="text-xs font-medium mb-1"
                        style={{ color: 'var(--theme-accent)' }}
                      >
                        {detail.SeriesName}
                        {detail.ParentIndexNumber !== undefined && detail.IndexNumber !== undefined
                          ? ` · Season ${detail.ParentIndexNumber}, Episode ${detail.IndexNumber}`
                          : ''}
                      </p>
                    )}

                    <h2 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-white">
                      {detail.Name}
                    </h2>

                    {/* Unboxed Metadata Row */}
                    {metaParts.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#C8CDD8] tabular-nums">
                        {metaParts.map((part, idx) => (
                          <span key={`${part}-${idx}`} className="inline-flex items-center gap-2.5">
                            {idx > 0 && (
                              <span aria-hidden="true" className="text-white/30">
                                ·
                              </span>
                            )}
                            <span>{part}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Genres as quiet unboxed typography */}
                    {detail.Genres && detail.Genres.length > 0 && (
                      <p className="mt-1.5 text-xs text-[#9DA3B0]">
                        {detail.Genres.join(' / ')}
                        {director ? ` · Directed by ${director.Name}` : ''}
                      </p>
                    )}

                    {/* Action Controls */}
                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      {primaryPlayTarget && (
                        <button
                          type="button"
                          data-focusable="true"
                          data-auto-focus="true"
                          onClick={() =>
                            onPlay(
                              primaryPlayTarget,
                              hasResume
                                ? resumeTicks
                                : primaryPlayTarget.UserData?.PlaybackPositionTicks
                            )
                          }
                          className="min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-xl theme-cta-btn font-semibold text-sm px-6 py-3 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          <span>
                            {hasResume
                              ? `Resume · ${formatTicksRemaining(detail.RunTimeTicks, resumeTicks)}`
                              : detail.Type === 'Series' &&
                                  primaryPlayTarget.IndexNumber !== undefined
                                ? `Play S${primaryPlayTarget.ParentIndexNumber ?? 1} E${primaryPlayTarget.IndexNumber}`
                                : 'Play'}
                          </span>
                        </button>
                      )}

                      {hasResume && (
                        <button
                          type="button"
                          data-focusable="true"
                          onClick={() => onPlay(detail, 0)}
                          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--theme-elevated)] hover:bg-white/15 border border-white/10 text-white font-medium text-sm px-4 py-3 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Start Over</span>
                        </button>
                      )}

                      <button
                        type="button"
                        data-focusable="true"
                        disabled={mutatingFav}
                        onClick={() => void handleToggleFavorite()}
                        style={
                          isFavorite
                            ? {
                                borderColor: 'var(--theme-accent)',
                                color: 'var(--theme-accent)',
                              }
                            : undefined
                        }
                        className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-medium px-4 py-3 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isFavorite
                            ? 'bg-white/[0.08]'
                            : 'bg-[var(--theme-elevated)] hover:bg-white/15 border-white/10 text-[#C8CDD8]'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{isFavorite ? 'Favorited' : 'Favorite'}</span>
                      </button>

                      <button
                        type="button"
                        data-focusable="true"
                        disabled={mutatingPlayed}
                        onClick={() => void handleTogglePlayed()}
                        className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-medium px-4 py-3 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isPlayed
                            ? 'bg-white/15 border-white/25 text-white'
                            : 'bg-[var(--theme-elevated)] hover:bg-white/15 border-white/10 text-[#C8CDD8]'
                        }`}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>{isPlayed ? 'Watched' : 'Mark Watched'}</span>
                      </button>
                    </div>

                    {detail.Overview && (
                      <p className="mt-5 text-sm sm:text-base text-[#C8CDD8] leading-relaxed max-w-3xl">
                        {detail.Overview}
                      </p>
                    )}
                  </div>
                </div>

                {/* Series Seasons & Episodes */}
                {detail.Type === 'Series' && (
                  <section className="pt-6 border-t border-white/[0.08] space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <h3 className="font-display text-lg font-semibold text-white">Episodes</h3>
                      {seasons.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-xl bg-[var(--theme-elevated)] border border-white/[0.08]">
                          {seasons.map((season) => {
                            const active = season.Id === selectedSeasonId;
                            return (
                              <button
                                key={season.Id}
                                type="button"
                                data-focusable="true"
                                onClick={() => void handleSelectSeason(season.Id)}
                                style={
                                  active
                                    ? {
                                        backgroundColor: 'var(--theme-accent)',
                                        color: 'var(--theme-accent-fg)',
                                      }
                                    : undefined
                                }
                                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  active ? '' : 'text-[#9DA3B0] hover:text-white'
                                }`}
                              >
                                {season.Name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {loadingEpisodes || loadingExtra ? (
                      <div className="py-10 flex items-center justify-center text-[#9DA3B0] gap-2 text-sm">
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          style={{ color: 'var(--theme-accent)' }}
                        />
                        <span>Loading episodes</span>
                      </div>
                    ) : episodes.length === 0 ? (
                      <p className="text-sm text-[#9DA3B0] py-4">
                        No episodes found for this season.
                      </p>
                    ) : (
                      <div className="divide-y divide-white/[0.06]">
                        {episodes.map((ep) => {
                          const epImg = getItemImageUrl(session, ep, 'Primary', 480);
                          const epProgress = ep.UserData?.PlayedPercentage ?? 0;
                          const epPlayed = Boolean(ep.UserData?.Played);
                          return (
                            <button
                              key={ep.Id}
                              type="button"
                              data-focusable="true"
                              onClick={() => onPlay(ep, ep.UserData?.PlaybackPositionTicks)}
                              className="group w-full flex flex-col sm:flex-row items-start sm:items-center gap-4 py-4 px-2 -mx-2 rounded-xl hover:bg-white/[0.04] transition-colors text-left cursor-pointer"
                            >
                              <div className="relative w-full sm:w-44 aspect-video rounded-lg overflow-hidden bg-[var(--theme-elevated)] border border-white/[0.08] shrink-0">
                                <MediaImage
                                  src={epImg}
                                  alt={ep.Name}
                                  fallbackTitle={ep.Name}
                                  className="h-full w-full"
                                />
                                <div className="absolute inset-0 bg-black/25 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                                  <span
                                    className="h-9 w-9 rounded-full flex items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity"
                                    style={{
                                      backgroundColor: 'var(--theme-accent)',
                                      color: 'var(--theme-accent-fg)',
                                    }}
                                  >
                                    <Play
                                      className="h-4 w-4 fill-current ml-0.5"
                                      aria-hidden="true"
                                    />
                                  </span>
                                </div>
                                {epProgress > 0 && epProgress < 98 && (
                                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                                    <div
                                      className="h-full"
                                      style={{
                                        width: `${Math.max(4, epProgress)}%`,
                                        backgroundColor: 'var(--theme-accent)',
                                      }}
                                    />
                                  </div>
                                )}
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 text-xs text-[#9DA3B0] tabular-nums">
                                  <span>Episode {ep.IndexNumber ?? '-'}</span>
                                  {ep.RunTimeTicks && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{formatTicksToDuration(ep.RunTimeTicks)}</span>
                                    </>
                                  )}
                                  {epPlayed && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span style={{ color: 'var(--theme-accent)' }}>Watched</span>
                                    </>
                                  )}
                                </div>
                                <div className="text-sm sm:text-base font-semibold text-white mt-0.5 truncate">
                                  {ep.Name}
                                </div>
                                {ep.Overview && (
                                  <p className="text-xs sm:text-sm text-[#9DA3B0] mt-1 line-clamp-2 leading-relaxed">
                                    {ep.Overview}
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* Cast with Rounded Actor Photos & Clickable Details */}
                {cast.length > 0 && (
                  <section className="pt-6 border-t border-white/[0.08] space-y-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="font-display text-base font-semibold text-white">Cast</h3>
                      <span className="text-xs text-[#9DA3B0]">Select for bio &amp; credits</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {cast.map((person, idx) => (
                        <button
                          key={`${person.Id}-${person.Name}-${idx}`}
                          type="button"
                          data-focusable="true"
                          onClick={() => setSelectedPerson(person)}
                          className="group flex items-center gap-3 rounded-2xl bg-[var(--theme-elevated)]/80 hover:bg-[var(--theme-elevated)] border border-white/[0.07] hover:border-white/25 px-3 py-2.5 text-left transition-all cursor-pointer"
                        >
                          <CastAvatar
                            src={getPersonImageUrl(
                              session,
                              person.Id,
                              person.PrimaryImageTag,
                              220
                            )}
                            name={person.Name}
                            sizeClass="h-14 w-14"
                            textClass="text-sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-white group-hover:text-[var(--theme-accent)] transition-colors truncate">
                              {person.Name}
                            </div>
                            {person.Role && (
                              <div className="text-xs text-[#9DA3B0] truncate mt-0.5">
                                {person.Role}
                              </div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Similar Titles */}
                {similar.length > 0 && (
                  <section className="pt-6 border-t border-white/[0.08] space-y-4">
                    <h3 className="font-display text-base font-semibold text-white">
                      More Like This
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {similar.slice(0, 4).map((simItem) => (
                        <button
                          key={simItem.Id}
                          type="button"
                          data-focusable="true"
                          onClick={() => onSelectItem(simItem)}
                          className="group text-left rounded-xl focus:outline-none cursor-pointer"
                        >
                          <div className="aspect-[2/3] rounded-xl overflow-hidden bg-[var(--theme-elevated)] border border-white/[0.08]">
                            <MediaImage
                              src={getItemImageUrl(session, simItem, 'Primary', 360)}
                              alt={simItem.Name}
                              fallbackTitle={simItem.Name}
                              className="h-full w-full transition-transform duration-300 group-hover:scale-[1.04]"
                            />
                          </div>
                          <div className="mt-2 text-sm font-medium text-white truncate">
                            {simItem.Name}
                          </div>
                          {simItem.ProductionYear && (
                            <div className="text-xs text-[#9DA3B0] tabular-nums">
                              {simItem.ProductionYear}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
