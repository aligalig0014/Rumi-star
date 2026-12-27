import React from 'react';
import { Crown } from 'lucide-react';
import { UserAvatar } from './MediaFallback';

export const MalikLogoMark: React.FC<{ compact?: boolean; lightTheme?: boolean }> = ({
  compact = false,
  lightTheme = false,
}) => (
  <div className="flex items-center gap-2 select-none">
    <div
      className={`relative w-9 h-9 rounded-full flex items-center justify-center shrink-0 overflow-hidden ${
        lightTheme
          ? 'bg-gradient-to-br from-blue-600 to-sky-500 border border-blue-400/70 shadow-md shadow-blue-500/20'
          : 'bg-gradient-to-br from-[#2a0b52] to-[#120428] border border-amber-400/75 shadow-lg shadow-amber-500/30'
      }`}
    >
      <img
        src="/assets/logos/rumi_star_flame.jpg"
        alt="RUMI STAR"
        className="w-full h-full object-cover"
      />
    </div>
    {!compact && (
      <div className="leading-none">
        <div className="font-display font-black text-base tracking-tight flex items-center gap-1">
          <span
            className={
              lightTheme
                ? 'bg-gradient-to-b from-blue-600 via-blue-700 to-indigo-800 bg-clip-text text-transparent'
                : 'bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 bg-clip-text text-transparent drop-shadow'
            }
          >
            RUMI
          </span>
          <span
            className={
              lightTheme
                ? 'text-slate-900'
                : 'bg-gradient-to-b from-white via-amber-100 to-slate-300 bg-clip-text text-transparent'
            }
          >
            STAR
          </span>
        </div>
        <div
          className={`text-[8.5px] font-semibold tracking-wider uppercase ${
            lightTheme ? 'text-blue-600' : 'text-amber-300/85'
          }`}
        >
          Voice Chat Room
        </div>
      </div>
    )}
  </div>
);

interface WingedAvatarProps {
  src?: string;
  name?: string | null;
  variant?: 'gold' | 'neon';
  vipLevel?: number;
  badgeText?: string;
  size?: 'sm' | 'md' | 'lg';
  children?: React.ReactNode;
}

export const WingedAvatar: React.FC<WingedAvatarProps> = ({
  src,
  name,
  variant = 'gold',
  vipLevel,
  badgeText,
  size = 'lg',
  children,
}) => {
  const isGold = variant === 'gold' || (typeof vipLevel === 'number' && vipLevel >= 1);
  const ringClass = isGold
    ? 'ring-[3px] ring-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.5)]'
    : 'ring-[3px] ring-fuchsia-400 shadow-[0_0_26px_rgba(192,132,252,0.55)]';
  const avatarDim =
    size === 'lg' ? 'w-20 h-20 sm:w-24 sm:h-24' : size === 'md' ? 'w-16 h-16' : 'w-12 h-12';
  const wingDims =
    size === 'sm' ? 'w-32 h-16' : 'w-48 sm:w-52 h-24';

  return (
    <div className={`relative inline-flex flex-col items-center justify-center ${size === 'sm' ? 'py-1' : 'py-2'}`}>
      {/* Left & Right Wings SVG */}
      <svg
        viewBox="0 0 220 110"
        className={`${wingDims} pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`wingGrad_${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
            {isGold ? (
              <>
                <stop offset="0%" stopColor="#fde047" />
                <stop offset="55%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#b45309" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#e879f9" />
                <stop offset="50%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#22d3ee" />
              </>
            )}
          </linearGradient>
        </defs>
        {/* Left Wing Feathers */}
        <path
          d="M72,56 C44,36 22,16 10,10 C18,28 30,42 54,52 C32,44 18,36 12,32 C20,46 36,56 58,62 C38,60 24,56 18,54 C28,68 46,72 68,72 Z"
          fill={`url(#wingGrad_${variant})`}
          opacity="0.92"
        />
        {/* Right Wing Feathers */}
        <path
          d="M148,56 C176,36 198,16 210,10 C202,28 190,42 166,52 C188,44 202,36 208,32 C200,46 184,56 162,62 C182,60 196,56 202,54 C192,68 174,72 152,72 Z"
          fill={`url(#wingGrad_${variant})`}
          opacity="0.92"
        />
      </svg>

      {/* Top Crown */}
      <div className={`relative z-10 ${size === 'sm' ? '-mb-1.5' : '-mb-2.5'}`}>
        <Crown
          className={`${size === 'sm' ? 'w-4 h-4' : 'w-6 h-6'} drop-shadow-md ${
            isGold ? 'text-amber-300 fill-amber-400' : 'text-amber-300 fill-amber-300'
          }`}
        />
      </div>

      {/* Circular Avatar */}
      <div className="relative z-10">
        {children ? (
          children
        ) : (
          <UserAvatar src={src} name={name} className={`${avatarDim} ${ringClass}`} />
        )}
        {badgeText && (
          <span
            className={`absolute -bottom-2 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide shadow-md whitespace-nowrap ${
              isGold
                ? 'bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black'
                : 'bg-gradient-to-r from-pink-500 to-fuchsia-600 text-white'
            }`}
          >
            {badgeText}
          </span>
        )}
      </div>
    </div>
  );
};
