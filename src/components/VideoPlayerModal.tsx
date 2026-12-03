import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ArrowLeft,
  Bookmark,
  Captions,
  Check,
  Expand,
  Gauge,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Server,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  formatSecondsToTimecode,
  getItemDetail,
  getItemImageUrl,
  getSeasonEpisodes,
  getSubtitleVttUrl,
  reportPlaybackEvent,
  resolvePlaybackStream,
  stopActiveEncoding,
} from '../services/jellyfinApi';
import { PREVIEW_EPISODES } from '../services/previewLibrary';
import type {
  JellyfinChapter,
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
  onSwitchItem: (nextItem: JellyfinItem, startTicks?: number) => void;
  onRequestServerConnect: () => void;
}

const BITRATE_OPTIONS = [
  { label: 'Original / Auto', detail: 'Up to 40 Mbps', value: 40_000_000 },
  { label: '1080p High', detail: '12 Mbps', value: 12_000_000 },
  { label: '720p Mobile', detail: '4 Mbps', value: 4_000_000 },
  { label: 'Data Saver', detail: '1.5 Mbps', value: 1_500_000 },
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];
type SubtitleSize = 'sm' | 'md' | 'lg';
type VideoFitMode = 'contain' | 'cover';
type DrawerTab = 'tracks' | 'quality' | 'chapters';

interface HudFeedback {
  id: number;
  label: string;
  side: 'left' | 'center' | 'right';
}

export function VideoPlayerModal({
  item,
  session,
  startPositionTicks = 0,
  defaultMaxBitrate,
  onClose,
  onSwitchItem,
  onRequestServerConnect,
}: VideoPlayerModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const resolutionRef = useRef<PlaybackResolution | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' | 'center' }>({
    time: 0,
    side: 'center',
  });

  const [fullItem, setFullItem] = useState<JellyfinItem>(item);
  const [nextEpisode, setNextEpisode] = useState<JellyfinItem | null>(null);
  const [upNextDismissed, setUpNextDismissed] = useState(false);

  const [resolution, setResolution] = useState<PlaybackResolution | null>(null);
  const [loadingStream, setLoadingStream] = useState(session.mode === 'live');
  const [isBuffering, setIsBuffering] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const [maxBitrate, setMaxBitrate] = useState(defaultMaxBitrate);
  const [selectedAudioIndex, setSelectedAudioIndex] = useState<number | undefined>(undefined);
  const [selectedSubtitleIndex, setSelectedSubtitleIndex] = useState<number | undefined>(undefined);
  const [subtitleSize, setSubtitleSize] = useState<SubtitleSize>('md');
  const [videoFit, setVideoFit] = useState<VideoFitMode>('contain');
  const [playbackRate, setPlaybackRate] = useState(1);

  const initialSeconds = Math.max(0, Math.floor(startPositionTicks / 10_000_000));
  const totalItemSeconds = Math.max(
    1,
    Math.floor((item.RunTimeTicks ?? 54_000_000_000) / 10_000_000)
  );

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(initialSeconds);
  const [bufferedTime, setBufferedTime] = useState(initialSeconds);
  const [duration, setDuration] = useState(totalItemSeconds);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canPip, setCanPip] = useState(false);

  const [showHud, setShowHud] = useState(true);
  const [drawerTab, setDrawerTab] = useState<DrawerTab | null>(null);
  const [feedback, setFeedback] = useState<HudFeedback | null>(null);

  // Scrubber hover / drag state
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState(0);

  const isPreview = session.mode === 'preview';

  const triggerFeedback = useCallback((label: string, side: 'left' | 'center' | 'right' = 'center') => {
    const id = Date.now();
    setFeedback({ id, label, side });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.id === id ? null : prev));
    }, 650);
  }, []);

  const revealHud = useCallback(() => {
    setShowHud(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (!drawerTab && !isScrubbing) setShowHud(false);
    }, 3800);
  }, [drawerTab, isScrubbing]);

  useEffect(() => {
    revealHud();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [revealHud]);

  useEffect(() => {
    setCanPip(typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled));
  }, []);

  // Load full item details (for Chapters) & find Next Episode when watching a TV show
  useEffect(() => {
    setFullItem(item);
    setNextEpisode(null);
    setUpNextDismissed(false);
    setCurrentTime(Math.max(0, Math.floor(startPositionTicks / 10_000_000)));
    setSelectedAudioIndex(undefined);
    setSelectedSubtitleIndex(undefined);

    let cancelled = false;

    const loadContext = async () => {
      if (isPreview) {
        if (item.Type === 'Episode' && item.SeasonId) {
          const eps = PREVIEW_EPISODES[item.SeasonId] ?? [];
          const idx = eps.findIndex((e) => e.Id === item.Id);
          if (!cancelled && idx >= 0 && eps[idx + 1]) {
            setNextEpisode(eps[idx + 1]);
          }
        }
        return;
      }

      try {
        const detailed = await getItemDetail(session, item.Id);
        if (!cancelled) setFullItem(detailed);

        if (detailed.Type === 'Episode' && detailed.SeriesId) {
          const eps = await getSeasonEpisodes(session, detailed.SeriesId, detailed.SeasonId).catch(
            () => []
          );
          const idx = eps.findIndex((e) => e.Id === detailed.Id);
          if (!cancelled && idx >= 0 && eps[idx + 1]) {
            setNextEpisode(eps[idx + 1]);
          }
        }
      } catch {
        // Keep existing item metadata
      }
    };

    void loadContext();
    return () => {
      cancelled = true;
    };
  }, [item, session, isPreview, startPositionTicks]);

  const chapters: JellyfinChapter[] = useMemo(() => {
    const raw = fullItem.Chapters ?? [];
    return raw.filter((c) => Number.isFinite(c.StartPositionTicks));
  }, [fullItem.Chapters]);

  const activeChapterName = useMemo(() => {
    if (chapters.length === 0) return null;
    const targetTicks = (hoverTime ?? currentTime) * 10_000_000;
    let matched: JellyfinChapter | null = null;
    for (const ch of chapters) {
      if (ch.StartPositionTicks <= targetTicks) {
        matched = ch;
      } else {
        break;
      }
    }
    return matched?.Name ?? null;
  }, [chapters, hoverTime, currentTime]);

  const previewStreams: JellyfinMediaStream[] =
    fullItem.MediaSources?.[0]?.MediaStreams ?? fullItem.MediaStreams ?? [];
  const audioStreams = isPreview
    ? previewStreams.filter((s) => s.Type === 'Audio')
    : resolution?.audioStreams ?? [];
  const subtitleStreams = isPreview
    ? previewStreams.filter((s) => s.Type === 'Subtitle')
    : resolution?.subtitleStreams ?? [];

  // Simulated clock tick in Preview Mode
  useEffect(() => {
    if (!isPreview || !isPlaying) return;
    const id = window.setInterval(() => {
      setCurrentTime((prev) => (prev + playbackRate < duration ? prev + playbackRate : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPreview, isPlaying, playbackRate, duration]);

  // Resolve real Jellyfin stream (Direct Play or HLS)
  useEffect(() => {
    if (isPreview) return;
    let cancelled = false;

    const loadStream = async () => {
      // Stop any previous active transcode session cleanly before starting a new track/bitrate
      if (resolutionRef.current?.playMethod === 'Transcode') {
        void stopActiveEncoding(session, resolutionRef.current.playSessionId);
      }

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
            err instanceof Error ? err.message : 'Unable to start stream from server.'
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPreview, session, item.Id, maxBitrate, selectedAudioIndex]);

  // Mount Direct Play or HLS stream onto <video>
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
        .then(() => {
          setIsPlaying(true);
          setIsBuffering(false);
        })
        .catch(() => setIsPlaying(false));
    };

    if (resolution.isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 30,
        backBufferLength: 30,
      });
      hlsRef.current = hls;
      hls.loadSource(resolution.url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        startPlayback();
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setStreamError('Stream encountered a playback error.');
          }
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

  // Sync watch progress every 10s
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

  const cleanupCurrentSession = useCallback(() => {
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
    return ticks;
  }, [isPreview, currentTime, session, item.Id]);

  const handleExit = useCallback(() => {
    const ticks = cleanupCurrentSession();
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    onClose(ticks);
  }, [cleanupCurrentSession, onClose]);

  const handlePlayNextEpisode = useCallback(() => {
    if (!nextEpisode) return;
    cleanupCurrentSession();
    onSwitchItem(nextEpisode, 0);
  }, [nextEpisode, cleanupCurrentSession, onSwitchItem]);

  const togglePlayPause = useCallback(() => {
    revealHud();
    if (isPreview) {
      setIsPlaying((prev) => {
        triggerFeedback(prev ? 'Paused' : 'Playing', 'center');
        return !prev;
      });
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
      setIsPlaying(true);
      triggerFeedback('Play', 'center');
    } else {
      video.pause();
      setIsPlaying(false);
      triggerFeedback('Paused', 'center');
    }
  }, [isPreview, revealHud, triggerFeedback]);

  const seekBy = useCallback(
    (deltaSeconds: number) => {
      revealHud();
      triggerFeedback(deltaSeconds > 0 ? `+${deltaSeconds}s` : `${deltaSeconds}s`, deltaSeconds > 0 ? 'right' : 'left');
      if (isPreview) {
        setCurrentTime((prev) => Math.max(0, Math.min(duration, prev + deltaSeconds)));
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      const next = Math.max(
        0,
        Math.min(video.duration || duration, video.currentTime + deltaSeconds)
      );
      video.currentTime = next;
      setCurrentTime(next);
    },
    [isPreview, duration, revealHud, triggerFeedback]
  );

  const seekTo = useCallback(
    (targetSeconds: number) => {
      const clamped = Math.max(0, Math.min(duration, targetSeconds));
      revealHud();
      setCurrentTime(clamped);
      if (!isPreview && videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
    },
    [duration, isPreview, revealHud]
  );

  const toggleMute = useCallback(() => {
    revealHud();
    setIsMuted((prev) => {
      const next = !prev;
      if (videoRef.current) videoRef.current.muted = next;
      triggerFeedback(next ? 'Muted' : 'Unmuted', 'center');
      return next;
    });
  }, [revealHud, triggerFeedback]);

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
        triggerFeedback(`Volume ${Math.round(next * 100)}%`, 'center');
        return next;
      });
    },
    [revealHud, triggerFeedback]
  );

  const toggleFullscreen = useCallback(() => {
    revealHud();
    if (!document.fullscreenElement) {
      void containerRef.current?.requestFullscreen?.().catch(() => undefined);
    } else {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  }, [revealHud]);

  const togglePip = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP gesture errors
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Android TV Remote & Keyboard Controls inside Player
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' ||
        e.key === 'Backspace' ||
        e.key === 'GoBack' ||
        e.key === 'BrowserBack'
      ) {
        e.preventDefault();
        if (drawerTab) {
          setDrawerTab(null);
        } else {
          handleExit();
        }
        return;
      }

      // Let focus navigate inside the Settings Drawer when open
      if (drawerTab) return;

      if (
        e.key === ' ' ||
        e.key === 'k' ||
        e.key === 'MediaPlayPause' ||
        e.key === 'MediaPlay' ||
        e.key === 'MediaPause' ||
        e.key === 'Select'
      ) {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'ArrowRight' || e.key === 'MediaFastForward') {
        e.preventDefault();
        seekBy(10);
      } else if (e.key === 'ArrowLeft' || e.key === 'MediaRewind') {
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
      } else if (e.key === 'MediaTrackNext' && nextEpisode) {
        e.preventDefault();
        handlePlayNextEpisode();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    drawerTab,
    handleExit,
    togglePlayPause,
    seekBy,
    adjustVolume,
    toggleMute,
    toggleFullscreen,
    nextEpisode,
    handlePlayNextEpisode,
  ]);

  // Custom Netflix Scrubber pointer calculations
  const calcTimeFromClientX = useCallback(
    (clientX: number) => {
      const bar = timelineRef.current;
      if (!bar) return { pct: 0, seconds: 0 };
      const rect = bar.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return { pct: pct * 100, seconds: pct * duration };
    },
    [duration]
  );

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScrubbing(true);
    const { pct, seconds } = calcTimeFromClientX(e.clientX);
    setHoverPercent(pct);
    setHoverTime(seconds);
    seekTo(seconds);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const { pct, seconds } = calcTimeFromClientX(e.clientX);
    setHoverPercent(pct);
    setHoverTime(seconds);
    if (isScrubbing) {
      seekTo(seconds);
    }
  };

  const handleScrubPointerUp = () => {
    setIsScrubbing(false);
  };

  // Surface tap handler: single tap toggles HUD / play; mobile double-tap left/right skips ±10s!
  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (drawerTab) {
      setDrawerTab(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const side: 'left' | 'right' | 'center' =
      relX < 0.32 ? 'left' : relX > 0.68 ? 'right' : 'center';
    const now = Date.now();

    if (now - lastTapRef.current.time < 300 && lastTapRef.current.side === side && side !== 'center') {
      seekBy(side === 'right' ? 10 : -10);
      lastTapRef.current = { time: 0, side: 'center' };
      return;
    }

    lastTapRef.current = { time: now, side };
    if (showHud) {
      togglePlayPause();
    } else {
      revealHud();
    }
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  };

  const backdropUrl = getItemImageUrl(session, fullItem, 'Backdrop', 1600);
  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPercent = duration > 0 ? Math.min(100, (bufferedTime / duration) * 100) : 0;

  const remainingSeconds = Math.max(0, duration - currentTime);
  const showUpNextCard =
    Boolean(nextEpisode) && !upNextDismissed && duration > 60 && remainingSeconds <= 45;

  const activeSubtitleTrack =
    !isPreview &&
    resolution &&
    selectedSubtitleIndex !== undefined &&
    selectedSubtitleIndex >= 0
      ? subtitleStreams.find((s) => s.Index === selectedSubtitleIndex)
      : undefined;

  return (
    <motion.div
      ref={containerRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${fullItem.Name}`}
      onMouseMove={revealHud}
      onTouchStart={revealHud}
      className={`fixed inset-0 z-50 bg-black text-white flex flex-col justify-between select-none sub-size-${subtitleSize}`}
    >
      {/* Video Playback Surface */}
      <div
        onClick={handleSurfaceClick}
        className="absolute inset-0 flex items-center justify-center bg-black overflow-hidden"
      >
        {isPreview ? (
          <div className="relative h-full w-full overflow-hidden">
            <MediaImage
              src={backdropUrl}
              alt={fullItem.Name}
              loading="eager"
              className="h-full w-full opacity-75"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/75" />
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center pointer-events-auto">
              <p className="text-xs font-medium mb-2" style={{ color: 'var(--theme-accent)' }}>
                Interactive Player Preview
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-white max-w-xl">
                {fullItem.SeriesName ? `${fullItem.SeriesName} · ${fullItem.Name}` : fullItem.Name}
              </h2>
              <p className="text-sm text-[#C8CDD8] mt-3 max-w-md leading-relaxed">
                Connect your server to stream full-resolution Direct Play and adaptive HLS video
                with synced progress, chapters, and WebVTT subtitles.
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRequestServerConnect();
                }}
                className="mt-6 min-h-[48px] inline-flex items-center gap-2 rounded-xl theme-cta-btn font-semibold text-sm px-5 py-3 transition-all cursor-pointer"
              >
                <Server className="h-4 w-4" aria-hidden="true" />
                <span>Connect Server</span>
              </button>
            </div>
          </div>
        ) : (
          <video
            ref={videoRef}
            playsInline
            crossOrigin="anonymous"
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              setCurrentTime(v.currentTime);
              if (v.buffered.length > 0) {
                setBufferedTime(v.buffered.end(v.buffered.length - 1));
              }
            }}
            onProgress={(e) => {
              const v = e.currentTarget;
              if (v.buffered.length > 0) {
                setBufferedTime(v.buffered.end(v.buffered.length - 1));
              }
            }}
            onDurationChange={(e) => {
              if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                setDuration(e.currentTarget.duration);
              }
            }}
            onWaiting={() => setIsBuffering(true)}
            onCanPlay={() => setIsBuffering(false)}
            onPlaying={() => {
              setIsPlaying(true);
              setIsBuffering(false);
            }}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              if (nextEpisode) {
                handlePlayNextEpisode();
              } else {
                setIsPlaying(false);
                setShowHud(true);
              }
            }}
            className={`h-full w-full transition-all duration-300 ${
              videoFit === 'cover' ? 'object-cover' : 'object-contain'
            }`}
          >
            {activeSubtitleTrack && resolution && (
              <track
                key={`${resolution.mediaSourceId}-${activeSubtitleTrack.Index}`}
                kind="subtitles"
                label={
                  activeSubtitleTrack.DisplayTitle ?? activeSubtitleTrack.Language ?? 'Subtitles'
                }
                srcLang={activeSubtitleTrack.Language ?? 'en'}
                src={getSubtitleVttUrl(
                  session,
                  fullItem.Id,
                  resolution.mediaSourceId,
                  activeSubtitleTrack
                )}
                default
              />
            )}
          </video>
        )}

        {/* Stream Preparation / Buffering Ring */}
        {(loadingStream || isBuffering) && !streamError && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[1px] gap-3">
            <Loader2 className="h-11 w-11 animate-spin" style={{ color: 'var(--theme-accent)' }} />
            {loadingStream && (
              <p className="text-sm font-medium text-white/90">Starting stream…</p>
            )}
          </div>
        )}

        {/* Netflix-style Instant Visual Feedback Badge (-10s / +10s / Volume / Play) */}
        <AnimatePresence>
          {feedback && (
            <motion.div
              key={feedback.id}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.08 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-none absolute top-1/2 -translate-y-1/2 px-5 py-3 rounded-2xl bg-black/75 backdrop-blur-md border border-white/15 font-display text-lg font-bold text-white shadow-2xl ${
                feedback.side === 'left'
                  ? 'left-10 sm:left-20'
                  : feedback.side === 'right'
                    ? 'right-10 sm:right-20'
                    : 'left-1/2 -translate-x-1/2'
              }`}
            >
              {feedback.label}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Playback Error Screen */}
        {streamError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 px-6 text-center z-30">
            <p className="font-display text-lg font-semibold text-white mb-2">Playback Error</p>
            <p className="text-sm text-red-200 max-w-md mb-6">{streamError}</p>
            <button
              type="button"
              onClick={handleExit}
              className="min-h-[48px] px-6 py-2.5 rounded-xl theme-cta-btn font-semibold text-sm cursor-pointer"
            >
              Return to Library
            </button>
          </div>
        )}
      </div>

      {/* Top Cinema Header HUD */}
      <header
        className={`relative z-20 flex items-center justify-between gap-4 px-5 sm:px-8 pt-5 pb-14 bg-gradient-to-b from-black/90 via-black/50 to-transparent transition-opacity duration-300 ${
          showHud || drawerTab ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            data-focusable="true"
            onClick={handleExit}
            aria-label="Back to library"
            className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-white transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-xl font-bold text-white truncate">
              {fullItem.SeriesName
                ? `${fullItem.SeriesName} · S${fullItem.ParentIndexNumber ?? 1} E${String(
                    fullItem.IndexNumber ?? 1
                  ).padStart(2, '0')} · ${fullItem.Name}`
                : fullItem.Name}
            </h1>
            <p className="text-xs text-[#C8CDD8] truncate tabular-nums mt-0.5">
              {isPreview
                ? 'Preview Mode · Double-tap or Arrow keys skip ±10s'
                : [
                    resolution?.playMethod === 'DirectPlay' ? 'Direct Play' : 'Adaptive HLS',
                    activeChapterName,
                    fullItem.ProductionYear ? String(fullItem.ProductionYear) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {chapters.length > 0 && (
            <button
              type="button"
              data-focusable="true"
              onClick={() => setDrawerTab((prev) => (prev === 'chapters' ? null : 'chapters'))}
              style={
                drawerTab === 'chapters'
                  ? { backgroundColor: 'var(--theme-accent)', color: 'var(--theme-accent-fg)' }
                  : undefined
              }
              className={`min-h-[44px] px-3.5 rounded-xl inline-flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                drawerTab === 'chapters'
                  ? ''
                  : 'bg-white/10 hover:bg-white/20 backdrop-blur-md text-white'
              }`}
            >
              <Bookmark className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Chapters</span>
            </button>
          )}

          <button
            type="button"
            data-focusable="true"
            onClick={() => setDrawerTab((prev) => (prev === 'tracks' ? null : 'tracks'))}
            style={
              drawerTab === 'tracks'
                ? { backgroundColor: 'var(--theme-accent)', color: 'var(--theme-accent-fg)' }
                : undefined
            }
            className={`min-h-[44px] px-3.5 rounded-xl inline-flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${
              drawerTab === 'tracks'
                ? ''
                : 'bg-white/10 hover:bg-white/20 backdrop-blur-md text-white'
            }`}
          >
            <Captions className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Audio &amp; Subs</span>
          </button>

          <button
            type="button"
            data-focusable="true"
            onClick={() => setDrawerTab((prev) => (prev === 'quality' ? null : 'quality'))}
            style={
              drawerTab === 'quality'
                ? { backgroundColor: 'var(--theme-accent)', color: 'var(--theme-accent-fg)' }
                : undefined
            }
            className={`min-h-[44px] px-3.5 rounded-xl inline-flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${
              drawerTab === 'quality'
                ? ''
                : 'bg-white/10 hover:bg-white/20 backdrop-blur-md text-white'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Playback</span>
          </button>
        </div>
      </header>

      {/* Up Next Episode Card */}
      <AnimatePresence>
        {showUpNextCard && nextEpisode && !drawerTab && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16 }}
            className="relative z-30 self-end mr-5 sm:mr-8 mb-3 w-80 rounded-2xl bg-[var(--theme-surface)]/95 backdrop-blur-xl border border-white/15 p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold" style={{ color: 'var(--theme-accent)' }}>
                  Up Next
                </p>
                <p className="text-sm font-semibold text-white truncate mt-0.5">
                  S{nextEpisode.ParentIndexNumber ?? 1} E
                  {String(nextEpisode.IndexNumber ?? 1).padStart(2, '0')} · {nextEpisode.Name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpNextDismissed(true)}
                aria-label="Dismiss next episode"
                className="p-1 text-white/60 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              data-focusable="true"
              onClick={handlePlayNextEpisode}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl theme-cta-btn font-semibold text-xs px-4 py-2.5 transition-all cursor-pointer"
            >
              <SkipForward className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Play Next Episode</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Slide-Over Netflix Player Settings Drawer */}
      <AnimatePresence>
        {drawerTab && (
          <motion.aside
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            data-modal-scope="true"
            className="fixed top-20 right-4 sm:right-8 bottom-28 z-30 w-[calc(100vw-2rem)] sm:w-96 rounded-2xl bg-[var(--theme-surface)]/95 backdrop-blur-xl border border-white/15 p-5 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-white/5">
                {(
                  [
                    ['tracks', 'Audio & Subs'],
                    ['quality', 'Playback'],
                    ...(chapters.length > 0 ? [['chapters', 'Chapters']] : []),
                  ] as Array<[DrawerTab, string]>
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDrawerTab(tab)}
                    style={
                      drawerTab === tab
                        ? { backgroundColor: 'var(--theme-accent)', color: 'var(--theme-accent-fg)' }
                        : undefined
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      drawerTab === tab ? '' : 'text-[#9DA3B0] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setDrawerTab(null)}
                aria-label="Close settings"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 text-white/75 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar pt-4 space-y-5">
              {drawerTab === 'tracks' && (
                <>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#9DA3B0]">Audio Track</p>
                    <div className="space-y-1.5">
                      {audioStreams.length === 0 ? (
                        <p className="text-xs text-[#6B7280] py-1">Default audio track</p>
                      ) : (
                        audioStreams.map((stream) => {
                          const active = selectedAudioIndex === stream.Index;
                          return (
                            <button
                              key={`audio-${stream.Index}`}
                              type="button"
                              onClick={() => setSelectedAudioIndex(stream.Index)}
                              style={
                                active
                                  ? {
                                      backgroundColor: 'var(--theme-accent)',
                                      color: 'var(--theme-accent-fg)',
                                    }
                                  : undefined
                              }
                              className={`w-full min-h-[44px] flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'font-semibold'
                                  : 'bg-white/[0.04] text-[#D4D8E2] hover:bg-white/10'
                              }`}
                            >
                              <span className="truncate">
                                {stream.DisplayTitle ?? stream.Title ?? `Audio ${stream.Index}`}
                              </span>
                              {active && <Check className="h-4 w-4 shrink-0" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/10 space-y-2">
                    <p className="text-xs font-semibold text-[#9DA3B0]">Subtitles</p>
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedSubtitleIndex(-1)}
                        style={
                          selectedSubtitleIndex === undefined || selectedSubtitleIndex < 0
                            ? {
                                backgroundColor: 'var(--theme-accent)',
                                color: 'var(--theme-accent-fg)',
                              }
                            : undefined
                        }
                        className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                          selectedSubtitleIndex === undefined || selectedSubtitleIndex < 0
                            ? 'font-semibold'
                            : 'bg-white/[0.04] text-[#D4D8E2] hover:bg-white/10'
                        }`}
                      >
                        <span>Off</span>
                        {(selectedSubtitleIndex === undefined || selectedSubtitleIndex < 0) && (
                          <Check className="h-4 w-4 shrink-0" />
                        )}
                      </button>
                      {subtitleStreams.map((stream) => {
                        const active = selectedSubtitleIndex === stream.Index;
                        return (
                          <button
                            key={`sub-${stream.Index}`}
                            type="button"
                            onClick={() => setSelectedSubtitleIndex(stream.Index)}
                            style={
                              active
                                ? {
                                    backgroundColor: 'var(--theme-accent)',
                                    color: 'var(--theme-accent-fg)',
                                  }
                                : undefined
                            }
                            className={`w-full min-h-[44px] flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? 'font-semibold'
                                : 'bg-white/[0.04] text-[#D4D8E2] hover:bg-white/10'
                            }`}
                          >
                            <span className="truncate">
                              {stream.DisplayTitle ??
                                stream.Title ??
                                stream.Language ??
                                `Subtitle ${stream.Index}`}
                            </span>
                            {active && <Check className="h-4 w-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/10 space-y-2">
                    <p className="text-xs font-semibold text-[#9DA3B0]">Subtitle Size</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['sm', 'Small'],
                          ['md', 'Medium'],
                          ['lg', 'Large'],
                        ] as const
                      ).map(([sz, label]) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setSubtitleSize(sz)}
                          style={
                            subtitleSize === sz
                              ? {
                                  backgroundColor: 'var(--theme-accent)',
                                  color: 'var(--theme-accent-fg)',
                                }
                              : undefined
                          }
                          className={`min-h-[42px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                            subtitleSize === sz
                              ? ''
                              : 'bg-white/[0.05] text-[#C8CDD8] hover:bg-white/10'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {drawerTab === 'quality' && (
                <>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#9DA3B0]">Streaming Quality</p>
                    <div className="space-y-1.5">
                      {BITRATE_OPTIONS.map((opt) => {
                        const active = maxBitrate === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setMaxBitrate(opt.value)}
                            style={
                              active
                                ? {
                                    backgroundColor: 'var(--theme-accent)',
                                    color: 'var(--theme-accent-fg)',
                                  }
                                : undefined
                            }
                            className={`w-full min-h-[46px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                              active ? '' : 'bg-white/[0.04] text-[#D4D8E2] hover:bg-white/10'
                            }`}
                          >
                            <div>
                              <div className="text-xs font-semibold">{opt.label}</div>
                              <div
                                className={`text-[11px] tabular-nums ${
                                  active ? 'opacity-80' : 'text-[#9DA3B0]'
                                }`}
                              >
                                {opt.detail}
                              </div>
                            </div>
                            {active && <Check className="h-4 w-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/10 space-y-2">
                    <p className="text-xs font-semibold text-[#9DA3B0] flex items-center gap-1.5">
                      <Expand className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Screen Fit</span>
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['contain', 'Original Fit'],
                          ['cover', 'Zoom Fill'],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setVideoFit(mode)}
                          style={
                            videoFit === mode
                              ? {
                                  backgroundColor: 'var(--theme-accent)',
                                  color: 'var(--theme-accent-fg)',
                                }
                              : undefined
                          }
                          className={`min-h-[44px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                            videoFit === mode
                              ? ''
                              : 'bg-white/[0.05] text-[#C8CDD8] hover:bg-white/10'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/10 space-y-2">
                    <p className="text-xs font-semibold text-[#9DA3B0] flex items-center gap-1.5">
                      <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Playback Speed</span>
                    </p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {SPEED_OPTIONS.map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => handleSpeedChange(rate)}
                          style={
                            playbackRate === rate
                              ? {
                                  backgroundColor: 'var(--theme-accent)',
                                  color: 'var(--theme-accent-fg)',
                                }
                              : undefined
                          }
                          className={`min-h-[42px] rounded-xl text-xs font-mono tabular-nums font-semibold transition-colors cursor-pointer ${
                            playbackRate === rate
                              ? ''
                              : 'bg-white/[0.05] text-[#C8CDD8] hover:bg-white/10'
                          }`}
                        >
                          {rate}x
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {drawerTab === 'chapters' && (
                <div className="space-y-1.5">
                  {chapters.map((ch, idx) => {
                    const sec = Math.floor(ch.StartPositionTicks / 10_000_000);
                    return (
                      <button
                        key={`chapter-${idx}-${ch.StartPositionTicks}`}
                        type="button"
                        onClick={() => {
                          seekTo(sec);
                          setDrawerTab(null);
                        }}
                        className="w-full min-h-[48px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/10 text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-white truncate">
                          {ch.Name || `Chapter ${idx + 1}`}
                        </span>
                        <span
                          className="text-xs font-mono tabular-nums shrink-0"
                          style={{ color: 'var(--theme-accent)' }}
                        >
                          {formatSecondsToTimecode(sec)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Bottom Netflix Transport HUD */}
      <footer
        className={`relative z-20 px-5 sm:px-8 pb-6 pt-14 bg-gradient-to-t from-black/95 via-black/75 to-transparent transition-opacity duration-300 ${
          showHud || drawerTab || isScrubbing ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Custom Cinema Timeline Scrubber */}
        <div className="space-y-2.5 mb-4">
          <div
            ref={timelineRef}
            role="slider"
            aria-label="Seek timeline"
            aria-valuemin={0}
            aria-valuemax={Math.floor(duration)}
            aria-valuenow={Math.floor(currentTime)}
            tabIndex={0}
            onPointerDown={handleScrubPointerDown}
            onPointerMove={handleScrubPointerMove}
            onPointerUp={handleScrubPointerUp}
            onPointerLeave={() => {
              if (!isScrubbing) setHoverTime(null);
            }}
            className="group/scrub relative h-7 flex items-center cursor-pointer touch-none"
          >
            {/* Floating Hover Timecode & Chapter Tooltip */}
            {hoverTime !== null && (
              <div
                style={{ left: `${Math.max(4, Math.min(96, hoverPercent))}%` }}
                className="pointer-events-none absolute -top-10 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-[#12141A]/95 border border-white/15 shadow-xl whitespace-nowrap text-center"
              >
                <div className="text-xs font-mono tabular-nums font-semibold text-white">
                  {formatSecondsToTimecode(hoverTime)}
                </div>
                {activeChapterName && (
                  <div className="text-[10px] text-[#9DA3B0] max-w-[160px] truncate">
                    {activeChapterName}
                  </div>
                )}
              </div>
            )}

            {/* Track Background */}
            <div className="relative w-full h-1.5 group-hover/scrub:h-2.5 transition-all duration-150 rounded-full bg-white/20 overflow-hidden">
              {/* Buffered Range */}
              <div
                className="absolute inset-y-0 left-0 bg-white/30 transition-all duration-300"
                style={{ width: `${bufferedPercent}%` }}
              />
              {/* Watched Theme Accent Progress */}
              <div
                className="absolute inset-y-0 left-0"
                style={{
                  width: `${progressPercent}%`,
                  background: 'var(--theme-gradient)',
                }}
              />
              {/* Chapter Tick Markers */}
              {chapters.map((ch, idx) => {
                const posPct =
                  duration > 0 ? (ch.StartPositionTicks / 10_000_000 / duration) * 100 : 0;
                if (posPct <= 0.5 || posPct >= 99.5) return null;
                return (
                  <span
                    key={`tick-${idx}-${ch.StartPositionTicks}`}
                    style={{ left: `${posPct}%` }}
                    className="absolute top-0 bottom-0 w-0.5 bg-black/70"
                  />
                );
              })}
            </div>

            {/* Scrubber Thumb */}
            <div
              style={{
                left: `${progressPercent}%`,
                boxShadow: '0 0 14px var(--theme-accent-glow)',
                borderColor: 'var(--theme-accent)',
              }}
              className="pointer-events-none absolute -translate-x-1/2 h-4 w-4 group-hover/scrub:h-5 group-hover/scrub:w-5 rounded-full bg-white border-2 transition-all duration-150"
            />
          </div>

          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#D4D8E2]">
            <span>{formatSecondsToTimecode(currentTime)}</span>
            <span>
              -{formatSecondsToTimecode(remainingSeconds)}
              {playbackRate !== 1 ? ` · ${playbackRate}x` : ''}
            </span>
          </div>
        </div>

        {/* Transport Control Row */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              data-focusable="true"
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="min-h-[50px] min-w-[50px] flex items-center justify-center rounded-full theme-cta-btn shadow-lg transition-transform active:scale-95 cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-5 w-5 fill-current ml-0.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              data-focusable="true"
              onClick={() => seekBy(-10)}
              aria-label="Rewind 10 seconds"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-focusable="true"
              onClick={() => seekBy(10)}
              aria-label="Forward 10 seconds"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
            </button>

            {nextEpisode && (
              <button
                type="button"
                data-focusable="true"
                onClick={handlePlayNextEpisode}
                className="min-h-[44px] px-3.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Next Ep</span>
              </button>
            )}

            <div className="hidden sm:flex items-center gap-2 ml-2">
              <button
                type="button"
                data-focusable="true"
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
                style={{ accentColor: 'var(--theme-accent)' }}
                className="w-24 h-1.5 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canPip && !isPreview && (
              <button
                type="button"
                data-focusable="true"
                onClick={() => void togglePip()}
                aria-label="Picture in picture"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <PictureInPicture2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              data-focusable="true"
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
    </motion.div>
  );
}
