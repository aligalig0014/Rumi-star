import React, { useEffect, useRef, useState } from 'react';

interface GiftVisualProps {
  icon: string;
  videoUrl?: string;
  name?: string;
  alt?: string;
  className?: string;
  lazy?: boolean;
}

export const GiftVisual: React.FC<GiftVisualProps> = ({
  icon,
  videoUrl,
  name = 'Gift',
  alt,
  className = 'w-10 h-10',
  lazy = true,
}) => {
  const [mediaFailed, setMediaFailed] = useState(false);
  const [inView, setInView] = useState(!lazy);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const rawVideo = String(videoUrl || '').trim();
  const raw = String(icon || '').trim();
  const isVideoSrc =
    Boolean(rawVideo) ||
    /\.mp4(\?.*)?$/i.test(raw) ||
    /\.webm(\?.*)?$/i.test(raw);
  const videoSrc = rawVideo || raw;

  useEffect(() => {
    setMediaFailed(false);
  }, [videoSrc, raw]);

  useEffect(() => {
    if (!lazy || !isVideoSrc) {
      setInView(true);
      return;
    }
    const el = videoRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setInView(true);
          if (el.paused) {
            el.play().catch(() => {});
          }
        } else if (!el.paused) {
          el.pause();
        }
      },
      { rootMargin: '80px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [lazy, isVideoSrc, videoSrc]);

  const isImageSrc =
    raw.startsWith('/') ||
    raw.startsWith('http://') ||
    raw.startsWith('https://') ||
    raw.startsWith('data:image/');

  const posterSrc =
    isImageSrc && !/\.mp4(\?.*)?$/i.test(raw) && !/\.webm(\?.*)?$/i.test(raw)
      ? raw
      : undefined;

  if (isVideoSrc && videoSrc && !mediaFailed) {
    return (
      <video
        ref={videoRef}
        src={inView ? videoSrc : undefined}
        poster={posterSrc}
        muted
        loop
        autoPlay={inView}
        playsInline
        preload={inView ? 'metadata' : 'none'}
        onError={() => setMediaFailed(true)}
        className={`object-cover rounded-lg select-none pointer-events-none bg-transparent ${className}`}
      />
    );
  }

  if (isImageSrc && !mediaFailed) {
    return (
      <img
        src={raw}
        alt={alt || name}
        loading={lazy ? 'lazy' : 'eager'}
        decoding="async"
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setMediaFailed(true)}
        className={`object-contain select-none pointer-events-none bg-transparent ${className}`}
      />
    );
  }

  const fallbackSymbol =
    !isImageSrc && !isVideoSrc && raw
      ? raw
      : name.toLowerCase().includes('rose')
      ? '🌹'
      : name.toLowerCase().includes('love')
      ? '❤️'
      : name.toLowerCase().includes('crown')
      ? '👑'
      : name.toLowerCase().includes('car')
      ? '🏎️'
      : name.toLowerCase().includes('diamond')
      ? '💎'
      : isVideoSrc
      ? '🎬'
      : '🎁';

  return (
    <span
      role="img"
      aria-label={alt || name}
      className={`inline-flex items-center justify-center leading-none select-none ${className}`}
    >
      {fallbackSymbol}
    </span>
  );
};
