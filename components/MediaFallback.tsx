import React, { useState, useEffect } from 'react';
import { Mic } from 'lucide-react';

interface AvatarProps {
  src?: string;
  name?: string | null;
  className?: string;
}

const AVATAR_TONES = [
  'from-fuchsia-600 to-purple-800',
  'from-amber-500 to-rose-600',
  'from-indigo-600 to-violet-800',
  'from-rose-500 to-pink-700',
  'from-sky-500 to-indigo-700',
];

const isSafeMediaUrl = (url: string): boolean => {
  if (!url) return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  if (/^https?:\/\//i.test(url)) return true;
  if (/^data:(image|video)\//i.test(url)) return true;
  return false;
};

export const isVideoAvatarUrl = (url?: string): boolean => {
  const s = typeof url === 'string' ? url.trim() : '';
  if (!s) return false;
  return /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(s) || /^data:video\//i.test(s);
};

export const UserAvatar: React.FC<AvatarProps> = ({ src, name, className = 'w-10 h-10' }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  const safeName = typeof name === 'string' && name.trim() ? name.trim() : 'RUMI STAR';
  const initials =
    safeName
      .split(/[\s_]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'M';
  const toneIndex =
    safeName.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % AVATAR_TONES.length;

  const safeSrc = typeof src === 'string' ? src.trim() : '';

  if (!safeSrc || !isSafeMediaUrl(safeSrc) || failed) {
    return (
      <div
        className={`${className} rounded-full bg-gradient-to-br ${AVATAR_TONES[toneIndex]} flex items-center justify-center font-display font-bold text-white select-none shrink-0`}
        aria-label={safeName}
      >
        <span className="text-xs tracking-wide">{initials}</span>
      </div>
    );
  }

  if (isVideoAvatarUrl(safeSrc)) {
    return (
      <video
        src={safeSrc}
        aria-label={safeName}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
        className={`${className} rounded-full object-cover shrink-0 pointer-events-none`}
      />
    );
  }

  return (
    <img
      src={safeSrc}
      alt={safeName}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} rounded-full object-cover shrink-0`}
    />
  );
};

interface CoverImageProps {
  src?: string;
  alt: string;
  title: string;
  className?: string;
}

export const CoverImage: React.FC<CoverImageProps> = ({
  src,
  alt,
  title,
  className = 'w-full h-full object-cover',
}) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  const safeSrc = typeof src === 'string' ? src.trim() : '';

  if (!safeSrc || failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#2d123a] via-[#1b0c26] to-[#0e0714] flex flex-col items-center justify-center p-4 text-center">
        <Mic className="w-7 h-7 text-fuchsia-400 mb-1.5" />
        <span className="text-xs font-semibold text-slate-200">{title}</span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
