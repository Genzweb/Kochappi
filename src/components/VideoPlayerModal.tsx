import { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ArrowLeft,
  Captions,
  Gauge,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Server,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  formatSecondsToTimecode,
  getItemImageUrl,
  getSubtitleVttUrl,
  reportPlaybackEvent,
  resolvePlaybackStream,
  stopActiveEncoding,
} from '../services/jellyfinApi';
import type {
  JellyfinItem,
  JellyfinMediaStream,
  JellyfinSession,
  PlaybackResolution,
} from '../types/jellyfin';
import { MediaImage } from './MediaImage';

interface VideoPlayerModalProps {
  item: JellyfinItem;
  session: JellyfinSession;
  startPositionTicks?: number;
  defaultMaxBitrate: number;
  onClose: (watchedPositionTicks?: number) => void;
  onRequestServerConnect: () => void;
}

const BITRATE_OPTIONS = [
  { label: 'Original / Auto (40 Mbps)', value: 40_000_000 },
  { label: '1080p High (12 Mbps)', value: 12_000_000 },
  { label: '720p Mobile (4 Mbps)', value: 4_000_000 },
  { label: 'Data Saver (1.5 Mbps)', value: 1_500_000 },
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

export function VideoPlayerModal({
  item,
  session,
  startPositionTicks = 0,
  defaultMaxBitrate,
  onClose,
  onRequestServerConnect,
}: VideoPlayerModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const resolutionRef = useRef<PlaybackResolution | null>(null);

  const [resolution, setResolution] = useState<PlaybackResolution | null>(null);
  const [loadingStream, setLoadingStream] = useState(session.mode === 'live');
  const [streamError, setStreamError] = useState<string | null>(null);

  const [maxBitrate, setMaxBitrate] = useState(defaultMaxBitrate);
  const [selectedAudioIndex, setSelectedAudioIndex] = useState<number | undefined>(undefined);
  const [selectedSubtitleIndex, setSelectedSubtitleIndex] = useState<number | undefined>(undefined);
  const [playbackRate, setPlaybackRate] = useState(1);

  const initialSeconds = Math.max(0, Math.floor(startPositionTicks / 10_000_000));
  const totalItemSeconds = Math.max(
    1,
    Math.floor((item.RunTimeTicks ?? 54_000_000_000) / 10_000_000)
  );

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(initialSeconds);
  const [duration, setDuration] = useState(totalItemSeconds);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [showHud, setShowHud] = useState(true);
  const [activePopover, setActivePopover] = useState<'tracks' | 'quality' | null>(null);

  const isPreview = session.mode === 'preview';

  const revealHud = useCallback(() => {
    setShowHud(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (!activePopover) setShowHud(false);
    }, 3600);
  }, [activePopover]);

  useEffect(() => {
    revealHud();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [revealHud]);

  // Preview mode simulated streams
  const previewStreams: JellyfinMediaStream[] =
    item.MediaSources?.[0]?.MediaStreams ?? item.MediaStreams ?? [];
  const audioStreams = isPreview
    ? previewStreams.filter((s) => s.Type === 'Audio')
    : resolution?.audioStreams ?? [];
  const subtitleStreams = isPreview
    ? previewStreams.filter((s) => s.Type === 'Subtitle')
    : resolution?.subtitleStreams ?? [];

  // Simulated clock tick when exploring in Interactive Preview Mode
  useEffect(() => {
    if (!isPreview || !isPlaying) return;
    const id = window.setInterval(() => {
      setCurrentTime((prev) => (prev + playbackRate < duration ? prev + playbackRate : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPreview, isPlaying, playbackRate, duration]);

  // Resolve real Jellyfin stream URL (Direct Play or HLS transcode)
  useEffect(() => {
    if (isPreview) return;
    let cancelled = false;

    const loadStream = async () => {
      setLoadingStream(true);
      setStreamError(null);
      try {
        const res = await resolvePlaybackStream(session, item.Id, {
          audioStreamIndex: selectedAudioIndex,
          subtitleStreamIndex: selectedSubtitleIndex,
          maxBitrate,
        });
        if (cancelled) return;
        resolutionRef.current = res;
        setResolution(res);
        if (selectedAudioIndex === undefined && res.selectedAudioIndex !== undefined) {
          setSelectedAudioIndex(res.selectedAudioIndex);
        }
        if (selectedSubtitleIndex === undefined && res.selectedSubtitleIndex !== undefined) {
          setSelectedSubtitleIndex(res.selectedSubtitleIndex);
        }
      } catch (err) {
        if (!cancelled) {
          setStreamError(
            err instanceof Error ? err.message : 'Unable to start stream from Jellyfin server.'
          );
        }
      } finally {
        if (!cancelled) setLoadingStream(false);
      }
    };

    void loadStream();
    return () => {
      cancelled = true;
    };
    // Re-resolve when bitrate or audio track changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPreview, session, item.Id, maxBitrate, selectedAudioIndex]);

  // Mount stream onto <video> via native playback or hls.js
  useEffect(() => {
    if (isPreview || !resolution || !videoRef.current) return;
    const video = videoRef.current;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const seekStart = currentTime > 2 ? currentTime : initialSeconds;

    const startPlayback = () => {
      if (seekStart > 0 && Number.isFinite(video.duration) && seekStart < video.duration - 5) {
        video.currentTime = seekStart;
      }
      video.playbackRate = playbackRate;
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    };

    if (resolution.isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
      });
      hlsRef.current = hls;
      hls.loadSource(resolution.url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        startPlayback();
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          setStreamError('HLS playback encountered a fatal stream error.');
        }
      });
    } else {
      video.src = resolution.url;
      video.addEventListener('loadedmetadata', startPlayback, { once: true });
    }

    void reportPlaybackEvent(session, 'start', {
      itemId: item.Id,
      mediaSourceId: resolution.mediaSourceId,
      playSessionId: resolution.playSessionId,
      positionTicks: seekStart * 10_000_000,
      isPaused: false,
      playMethod: resolution.playMethod,
    });

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolution, isPreview]);

  // Sync playback progress back to Jellyfin every 10 seconds
  useEffect(() => {
    if (isPreview || !resolution) return;
    progressTimerRef.current = window.setInterval(() => {
      const video = videoRef.current;
      if (!video) return;
      void reportPlaybackEvent(session, 'progress', {
        itemId: item.Id,
        mediaSourceId: resolution.mediaSourceId,
        playSessionId: resolution.playSessionId,
        positionTicks: video.currentTime * 10_000_000,
        isPaused: video.paused,
        playMethod: resolution.playMethod,
      });
    }, 10_000);

    return () => {
      if (progressTimerRef.current) window.clearInterval(progressTimerRef.current);
    };
  }, [isPreview, resolution, session, item.Id]);

  const handleExit = useCallback(() => {
    const posSeconds = isPreview ? currentTime : videoRef.current?.currentTime ?? currentTime;
    const ticks = Math.floor(posSeconds * 10_000_000);
    if (!isPreview && resolutionRef.current) {
      const activeRes = resolutionRef.current;
      void reportPlaybackEvent(session, 'stop', {
        itemId: item.Id,
        mediaSourceId: activeRes.mediaSourceId,
        playSessionId: activeRes.playSessionId,
        positionTicks: ticks,
        isPaused: true,
        playMethod: activeRes.playMethod,
      });
      if (activeRes.playMethod === 'Transcode') {
        void stopActiveEncoding(session, activeRes.playSessionId);
      }
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    onClose(ticks);
  }, [isPreview, currentTime, session, item.Id, onClose]);

  const togglePlayPause = useCallback(() => {
    revealHud();
    if (isPreview) {
      setIsPlaying((prev) => !prev);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, [isPreview, revealHud]);

  const seekBy = useCallback(
    (deltaSeconds: number) => {
      revealHud();
      if (isPreview) {
        setCurrentTime((prev) => Math.max(0, Math.min(duration, prev + deltaSeconds)));
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      const next = Math.max(0, Math.min(video.duration || duration, video.currentTime + deltaSeconds));
      video.currentTime = next;
      setCurrentTime(next);
    },
    [isPreview, duration, revealHud]
  );

  const seekTo = (targetSeconds: number) => {
    revealHud();
    setCurrentTime(targetSeconds);
    if (!isPreview && videoRef.current) {
      videoRef.current.currentTime = targetSeconds;
    }
  };

  const toggleMute = useCallback(() => {
    revealHud();
    setIsMuted((prev) => {
      const next = !prev;
      if (videoRef.current) videoRef.current.muted = next;
      return next;
    });
  }, [revealHud]);

  const adjustVolume = useCallback(
    (delta: number) => {
      revealHud();
      setVolume((prev) => {
        const next = Math.max(0, Math.min(1, Number((prev + delta).toFixed(2))));
        if (videoRef.current) {
          videoRef.current.volume = next;
          videoRef.current.muted = next === 0;
        }
        setIsMuted(next === 0);
        return next;
      });
    },
    [revealHud]
  );

  const toggleFullscreen = useCallback(() => {
    revealHud();
    if (!document.fullscreenElement) {
      void containerRef.current?.requestFullscreen?.().catch(() => undefined);
    } else {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  }, [revealHud]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard & TV Remote shortcuts inside Player
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        if (activePopover) {
          setActivePopover(null);
        } else {
          handleExit();
        }
        return;
      }
      if (e.key === ' ' || e.key === 'k' || e.key === 'MediaPlayPause') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekBy(10);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        adjustVolume(0.1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        adjustVolume(-0.1);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePopover, handleExit, togglePlayPause, seekBy, adjustVolume, toggleMute, toggleFullscreen]);

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  };

  const backdropUrl = getItemImageUrl(session, item, 'Backdrop', 1600);
  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const activeSubtitleTrack =
    !isPreview &&
    resolution &&
    selectedSubtitleIndex !== undefined &&
    selectedSubtitleIndex >= 0
      ? subtitleStreams.find((s) => s.Index === selectedSubtitleIndex)
      : undefined;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${item.Name}`}
      onMouseMove={revealHud}
      onTouchStart={revealHud}
      className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-between select-none"
    >
      {/* Video Surface */}
      <div className="absolute inset-0 flex items-center justify-center bg-black">
        {isPreview ? (
          <div className="relative h-full w-full overflow-hidden">
            <MediaImage
              src={backdropUrl}
              alt={item.Name}
              loading="eager"
              className="h-full w-full opacity-75"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/75" />
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center pointer-events-auto">
              <p className="text-xs font-medium text-[#E5A93B] mb-2">
                Interactive Player Preview
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-white max-w-xl">
                {item.SeriesName ? `${item.SeriesName} · ${item.Name}` : item.Name}
              </h2>
              <p className="text-sm text-[#C8CDD8] mt-3 max-w-md leading-relaxed">
                Connect your Jellyfin server to stream your media via Direct Play or adaptive HLS
                with synced progress and WebVTT subtitles.
              </p>
              <button
                type="button"
                onClick={onRequestServerConnect}
                className="mt-6 min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-[#E5A93B] hover:bg-[#F0BC58] text-[#08090C] font-semibold text-sm px-5 py-3 transition-colors cursor-pointer"
              >
                <Server className="h-4 w-4" aria-hidden="true" />
                <span>Connect Jellyfin Server</span>
              </button>
            </div>
          </div>
        ) : (
          <video
            ref={videoRef}
            playsInline
            crossOrigin="anonymous"
            onClick={togglePlayPause}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onDurationChange={(e) => {
              if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                setDuration(e.currentTarget.duration);
              }
            }}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            className="h-full w-full object-contain"
          >
            {activeSubtitleTrack && resolution && (
              <track
                key={`${resolution.mediaSourceId}-${activeSubtitleTrack.Index}`}
                kind="subtitles"
                label={activeSubtitleTrack.DisplayTitle ?? activeSubtitleTrack.Language ?? 'Subtitles'}
                srcLang={activeSubtitleTrack.Language ?? 'en'}
                src={getSubtitleVttUrl(
                  session,
                  item.Id,
                  resolution.mediaSourceId,
                  activeSubtitleTrack
                )}
                default
              />
            )}
          </video>
        )}

        {loadingStream && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-[#E5A93B]" />
            <p className="text-sm text-[#C8CDD8]">Preparing Jellyfin stream…</p>
          </div>
        )}

        {streamError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 px-6 text-center">
            <p className="text-base font-semibold text-white mb-2">Playback Error</p>
            <p className="text-sm text-red-200 max-w-md mb-6">{streamError}</p>
            <button
              type="button"
              onClick={handleExit}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#E5A93B] text-[#08090C] font-semibold text-sm cursor-pointer"
            >
              Return to Library
            </button>
          </div>
        )}
      </div>

      {/* Top HUD */}
      <header
        className={`relative z-20 flex items-center justify-between gap-4 px-5 sm:px-8 pt-5 pb-10 bg-gradient-to-b from-black/85 via-black/45 to-transparent transition-opacity duration-200 ${
          showHud || activePopover ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleExit}
            aria-label="Back to library"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-semibold text-white truncate">
              {item.SeriesName ? `${item.SeriesName} · ${item.Name}` : item.Name}
            </h1>
            <p className="text-xs text-[#C8CDD8] truncate tabular-nums">
              {isPreview
                ? 'Preview Playback · Arrow keys skip ±10s'
                : [
                    resolution?.playMethod === 'DirectPlay' ? 'Direct Play' : 'Adaptive HLS',
                    item.ProductionYear ? String(item.ProductionYear) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setActivePopover((prev) => (prev === 'tracks' ? null : 'tracks'))
            }
            aria-label="Audio and subtitles"
            className={`min-h-[44px] px-3.5 rounded-xl inline-flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
              activePopover === 'tracks'
                ? 'bg-[#E5A93B] text-[#08090C]'
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            <Captions className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Audio &amp; Subs</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((prev) => (prev === 'quality' ? null : 'quality'))
            }
            aria-label="Quality and speed"
            className={`min-h-[44px] px-3.5 rounded-xl inline-flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
              activePopover === 'quality'
                ? 'bg-[#E5A93B] text-[#08090C]'
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Quality</span>
          </button>
        </div>
      </header>

      {/* Tracks / Quality Popover */}
      {activePopover && (
        <div className="relative z-30 self-end mr-5 sm:mr-8 mb-auto w-72 sm:w-80 rounded-2xl bg-[#12141A]/95 backdrop-blur-md border border-white/15 p-4 shadow-2xl space-y-4">
          {activePopover === 'tracks' ? (
            <>
              <div>
                <p className="text-xs font-semibold text-[#9DA3B0] mb-2">Audio Track</p>
                <div className="space-y-1 max-h-36 overflow-y-auto no-scrollbar">
                  {audioStreams.length === 0 ? (
                    <p className="text-xs text-[#6B7280] py-1">Default audio track</p>
                  ) : (
                    audioStreams.map((stream) => (
                      <button
                        key={stream.Index}
                        type="button"
                        onClick={() => {
                          setSelectedAudioIndex(stream.Index);
                          setActivePopover(null);
                        }}
                        className={`w-full min-h-[40px] text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          selectedAudioIndex === stream.Index
                            ? 'bg-[#E5A93B] text-[#08090C]'
                            : 'text-[#C8CDD8] hover:bg-white/10'
                        }`}
                      >
                        {stream.DisplayTitle ?? stream.Title ?? `Audio ${stream.Index}`}
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-white/10">
                <p className="text-xs font-semibold text-[#9DA3B0] mb-2">Subtitles</p>
                <div className="space-y-1 max-h-36 overflow-y-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubtitleIndex(-1);
                      setActivePopover(null);
                    }}
                    className={`w-full min-h-[40px] text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      selectedSubtitleIndex === undefined || selectedSubtitleIndex < 0
                        ? 'bg-[#E5A93B] text-[#08090C]'
                        : 'text-[#C8CDD8] hover:bg-white/10'
                    }`}
                  >
                    Off
                  </button>
                  {subtitleStreams.map((stream) => (
                    <button
                      key={stream.Index}
                      type="button"
                      onClick={() => {
                        setSelectedSubtitleIndex(stream.Index);
                        setActivePopover(null);
                      }}
                      className={`w-full min-h-[40px] text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        selectedSubtitleIndex === stream.Index
                          ? 'bg-[#E5A93B] text-[#08090C]'
                          : 'text-[#C8CDD8] hover:bg-white/10'
                      }`}
                    >
                      {stream.DisplayTitle ?? stream.Title ?? stream.Language ?? `Track ${stream.Index}`}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="text-xs font-semibold text-[#9DA3B0] mb-2">Max Streaming Bitrate</p>
                <div className="space-y-1">
                  {BITRATE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setMaxBitrate(opt.value);
                        setActivePopover(null);
                      }}
                      className={`w-full min-h-[40px] text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        maxBitrate === opt.value
                          ? 'bg-[#E5A93B] text-[#08090C]'
                          : 'text-[#C8CDD8] hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-white/10">
                <p className="text-xs font-semibold text-[#9DA3B0] mb-2 flex items-center gap-1.5">
                  <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Playback Speed</span>
                </p>
                <div className="grid grid-cols-5 gap-1">
                  {SPEED_OPTIONS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => handleSpeedChange(rate)}
                      className={`min-h-[40px] rounded-lg text-xs font-mono tabular-nums font-medium transition-colors cursor-pointer ${
                        playbackRate === rate
                          ? 'bg-[#E5A93B] text-[#08090C]'
                          : 'bg-white/5 text-[#C8CDD8] hover:bg-white/15'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Bottom Transport HUD */}
      <footer
        className={`relative z-20 px-5 sm:px-8 pb-6 pt-12 bg-gradient-to-t from-black/95 via-black/65 to-transparent transition-opacity duration-200 ${
          showHud || activePopover ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Timeline Scrubber */}
        <div className="space-y-2 mb-4">
          <div className="relative flex items-center">
            <input
              type="range"
              min={0}
              max={duration}
              step={1}
              value={Math.min(duration, Math.floor(currentTime))}
              onChange={(e) => seekTo(Number(e.target.value))}
              aria-label="Seek timeline"
              className="w-full h-2 accent-[#E5A93B] cursor-pointer"
            />
          </div>
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#C8CDD8]">
            <span>{formatSecondsToTimecode(currentTime)}</span>
            <span>
              -{formatSecondsToTimecode(Math.max(0, duration - currentTime))} ·{' '}
              {Math.round(progressPercent)}%
            </span>
          </div>
        </div>

        {/* Transport Buttons */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full bg-[#E5A93B] hover:bg-[#F0BC58] text-[#08090C] transition-colors cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-5 w-5 fill-current ml-0.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              aria-label="Rewind 10 seconds"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="Forward 10 seconds"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="hidden sm:flex items-center gap-2 ml-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  setIsMuted(val === 0);
                  if (videoRef.current) {
                    videoRef.current.volume = val;
                    videoRef.current.muted = val === 0;
                  }
                }}
                aria-label="Volume"
                className="w-24 h-1.5 accent-[#E5A93B] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
