import { useState } from 'react';
import { Film } from 'lucide-react';

interface MediaImageProps {
  src: string | null | undefined;
  alt: string;
  fallbackTitle?: string;
  className?: string;
  loading?: 'eager' | 'lazy';
}

export function MediaImage({
  src,
  alt,
  fallbackTitle,
  className = '',
  loading = 'lazy',
}: MediaImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1A1D26] via-[#12141A] to-[#0B0D12] p-4 text-center ${className}`}
        aria-label={alt}
      >
        <Film className="h-7 w-7 text-white/25 mb-2 shrink-0" aria-hidden="true" />
        {fallbackTitle && (
          <span className="text-xs font-medium text-white/55 line-clamp-2 max-w-[16ch]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#12141A] ${className}`}>
      <img
        src={src}
        alt={alt}
        loading={loading}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
