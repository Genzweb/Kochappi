import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';

interface SplashScreenProps {
  onFinish: () => void;
}

const SPLASH_VIDEO_SRC = '/assets/aistudio/884670036_1796310051283315_cb5ee302.mp4';

export function SplashScreen({ onFinish }: SplashScreenProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const finishedRef = useRef(false);
  const [isMuted, setIsMuted] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [exiting, setExiting] = useState(false);

  const triggerFinish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onFinish();
    }, 380);
  }, [onFinish]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // Attempt unmuted playback first (works on Android TV WebView); gracefully fall back to muted autoplay on desktop/mobile web
    video.muted = false;
    const playPromise = video.play();
    if (playPromise) {
      playPromise.catch(() => {
        video.muted = true;
        setIsMuted(true);
        video.play().catch(() => {
          setNeedsTapToPlay(true);
        });
      });
    }

    // Safety ceiling so the splash never stalls on slower TV decoders
    const safetyTimer = window.setTimeout(() => {
      triggerFinish();
    }, 10_000);

    return () => {
      window.clearTimeout(safetyTimer);
    };
  }, [triggerFinish]);

  // Allow Android TV remote Enter / Select / Back / Escape to skip intro smoothly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' ||
        e.key === 'Backspace' ||
        e.key === 'Enter' ||
        e.key === ' ' ||
        e.key === 'Select'
      ) {
        e.preventDefault();
        triggerFinish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerFinish]);

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (video.paused) {
      void video.play().catch(() => undefined);
      setNeedsTapToPlay(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-[100] bg-[#06070A] flex items-center justify-center overflow-hidden select-none"
    >
      <video
        ref={videoRef}
        src={SPLASH_VIDEO_SRC}
        playsInline
        preload="auto"
        onEnded={triggerFinish}
        onError={triggerFinish}
        onClick={() => {
          if (needsTapToPlay && videoRef.current) {
            void videoRef.current.play().catch(() => triggerFinish());
            setNeedsTapToPlay(false);
          }
        }}
        className="h-full w-full object-contain sm:object-cover"
      />

      {/* Subtle Bottom Controls for TV Remote & Mobile */}
      <div className="absolute bottom-6 right-6 sm:bottom-8 sm:right-10 flex items-center gap-3 z-10">
        {isMuted && (
          <button
            type="button"
            onClick={toggleSound}
            aria-label="Unmute intro"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-xs font-medium text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <VolumeX className="h-4 w-4" style={{ color: 'var(--theme-accent)' }} aria-hidden="true" />
            <span>Unmute</span>
          </button>
        )}
        {!isMuted && (
          <button
            type="button"
            onClick={toggleSound}
            aria-label="Mute intro"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-black/40 hover:bg-black/65 backdrop-blur-md border border-white/10 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={triggerFinish}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-black/55 hover:bg-black/80 backdrop-blur-md border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
        >
          Skip Intro
        </button>
      </div>
    </motion.div>
  );
}
