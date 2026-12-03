import { useRef } from 'react';
import { Check, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import {
  formatTicksRemaining,
  formatTicksToDuration,
  getItemImageUrl,
} from '../services/jellyfinApi';
import type { JellyfinItem, JellyfinSession } from '../types/jellyfin';
import { MediaImage } from './MediaImage';

interface MediaRailProps {
  title: string;
  subtitle?: string;
  items: JellyfinItem[];
  session: JellyfinSession;
  variant: 'poster' | 'landscape';
  onSelect: (item: JellyfinItem) => void;
  onPlayDirect?: (item: JellyfinItem) => void;
  onSeeAll?: () => void;
}

export function MediaRail({
  title,
  subtitle,
  items,
  session,
  variant,
  onSelect,
  onPlayDirect,
  onSeeAll,
}: MediaRailProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  if (items.length === 0) return null;

  const scrollByAmount = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(320, el.clientWidth * 0.78);
    el.scrollBy({ left: direction * distance, behavior: 'smooth' });
  };

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4 px-5 sm:px-8 lg:px-12">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-white truncate">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-[#9DA3B0] mt-0.5 truncate">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onSeeAll && (
            <button
              type="button"
              data-focusable="true"
              onClick={onSeeAll}
              className="min-h-[44px] px-3 text-xs font-medium text-[#9DA3B0] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              View All
            </button>
          )}
          <div className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollByAmount(-1)}
              aria-label={`Scroll ${title} left`}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#12141A] hover:bg-[#1C2029] border border-white/[0.08] text-[#C8CDD8] hover:text-white transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollByAmount(1)}
              aria-label={`Scroll ${title} right`}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#12141A] hover:bg-[#1C2029] border border-white/[0.08] text-[#C8CDD8] hover:text-white transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar scroll-smooth px-5 sm:px-8 lg:px-12 py-1.5"
      >
        {items.map((item) => {
          const isEpisode = item.Type === 'Episode';
          const imgType = variant === 'landscape' ? 'Backdrop' : 'Primary';
          const imgUrl = getItemImageUrl(
            session,
            item,
            imgType,
            variant === 'landscape' ? 720 : 420
          );
          const progress = item.UserData?.PlayedPercentage ?? 0;
          const isPlayed = Boolean(item.UserData?.Played);

          const primaryTitle = isEpisode ? item.SeriesName ?? item.Name : item.Name;
          const metaParts: string[] = [];

          if (isEpisode && item.ParentIndexNumber !== undefined && item.IndexNumber !== undefined) {
            metaParts.push(
              `S${item.ParentIndexNumber} E${String(item.IndexNumber).padStart(2, '0')}`
            );
            if (item.Name) metaParts.push(item.Name);
          } else {
            if (item.ProductionYear) metaParts.push(String(item.ProductionYear));
            if (progress > 0 && progress < 95 && item.RunTimeTicks) {
              metaParts.push(
                formatTicksRemaining(item.RunTimeTicks, item.UserData?.PlaybackPositionTicks)
              );
            } else if (item.RunTimeTicks && item.Type === 'Movie') {
              metaParts.push(formatTicksToDuration(item.RunTimeTicks));
            } else if (item.CommunityRating) {
              metaParts.push(`${item.CommunityRating.toFixed(1)} ★`);
            }
          }

          return (
            <button
              key={item.Id}
              type="button"
              data-focusable="true"
              onClick={() => (variant === 'landscape' && onPlayDirect ? onPlayDirect(item) : onSelect(item))}
              className={`group text-left shrink-0 rounded-xl focus:outline-none transition-transform duration-150 ease-out hover:scale-[1.02] focus-visible:scale-[1.03] cursor-pointer ${
                variant === 'landscape'
                  ? 'w-[272px] sm:w-[320px] lg:w-[344px]'
                  : 'w-[144px] sm:w-[168px] lg:w-[186px]'
              }`}
            >
              <div
                className={`relative overflow-hidden rounded-xl bg-[#12141A] border border-white/[0.08] ${
                  variant === 'landscape' ? 'aspect-video' : 'aspect-[2/3]'
                }`}
              >
                <MediaImage
                  src={imgUrl}
                  alt={primaryTitle}
                  fallbackTitle={primaryTitle}
                  className="h-full w-full transition-transform duration-300 group-hover:scale-[1.04]"
                />

                {/* Subtle Hover / TV Focus Play Affordance */}
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 group-focus-visible:bg-black/30 transition-colors flex items-center justify-center">
                  <span className="h-11 w-11 rounded-full bg-[#E5A93B] text-[#08090C] flex items-center justify-center opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 group-focus-visible:opacity-100 group-focus-visible:scale-100 transition-all duration-150 shadow-lg">
                    <Play className="h-5 w-5 fill-current ml-0.5" aria-hidden="true" />
                  </span>
                </div>

                {/* Played indicator */}
                {isPlayed && progress < 1 && (
                  <span
                    title="Watched"
                    className="absolute top-2.5 right-2.5 h-6 w-6 rounded-full bg-[#08090C]/80 border border-white/15 text-[#E5A93B] flex items-center justify-center"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                )}

                {/* Playback Progress Bar */}
                {progress > 0 && progress < 98 && (
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                    <div
                      className="h-full bg-[#E5A93B]"
                      style={{ width: `${Math.min(100, Math.max(4, progress))}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="mt-2.5 px-0.5">
                <div className="text-sm font-semibold text-[#F4F4F6] group-hover:text-white truncate">
                  {primaryTitle}
                </div>
                {metaParts.length > 0 && (
                  <div className="text-xs text-[#9DA3B0] mt-0.5 truncate tabular-nums">
                    {metaParts.join(' · ')}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
