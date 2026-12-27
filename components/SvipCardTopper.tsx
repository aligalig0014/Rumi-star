import React from 'react';
import { getSvipCardTopAsset, getSvipVisualTheme } from '../constants/svipStyles';

interface SvipCardTopperProps {
  svipLevel: number;
  variant?: 'modal' | 'profile' | 'preview';
  className?: string;
}

/**
 * Pixel-calibrated per-level arch geometry measured directly from the 7 transparent
 * SVIP royal arch WebPs so each horizontal arch bar seats flush on the card's top border,
 * the side pillars hug the left & right corners, and the animal crown rises cleanly above.
 */
const LEVEL_TUNE: Record<
  number,
  {
    translateY: string;
    widthClass: string;
    glow: string;
    crownPadding: string;
    outerMarginTop: string;
  }
> = {
  1: {
    translateY: '-40%',
    widthClass: '-left-[2.2%] w-[104.4%]',
    glow: 'drop-shadow-[0_4px_14px_rgba(245,158,11,0.55)]',
    crownPadding: 'pt-12 sm:pt-14',
    outerMarginTop: 'mt-12 sm:mt-14',
  },
  2: {
    translateY: '-25%',
    widthClass: '-left-[2.2%] w-[104.4%]',
    glow: 'drop-shadow-[0_4px_14px_rgba(56,189,248,0.55)]',
    crownPadding: 'pt-12 sm:pt-14',
    outerMarginTop: 'mt-10 sm:mt-12',
  },
  3: {
    translateY: '-22%',
    widthClass: '-left-[2.2%] w-[104.4%]',
    glow: 'drop-shadow-[0_4px_14px_rgba(249,115,22,0.55)]',
    crownPadding: 'pt-14 sm:pt-16',
    outerMarginTop: 'mt-10 sm:mt-12',
  },
  4: {
    translateY: '-26%',
    widthClass: '-left-[2.5%] w-[105%]',
    glow: 'drop-shadow-[0_4px_16px_rgba(16,185,129,0.58)]',
    crownPadding: 'pt-[72px] sm:pt-[84px]',
    outerMarginTop: 'mt-12 sm:mt-14',
  },
  5: {
    translateY: '-22%',
    widthClass: '-left-[2.2%] w-[104.4%]',
    glow: 'drop-shadow-[0_4px_14px_rgba(56,189,248,0.58)]',
    crownPadding: 'pt-12 sm:pt-14',
    outerMarginTop: 'mt-10 sm:mt-12',
  },
  6: {
    translateY: '-16%',
    widthClass: '-left-[2.5%] w-[105%]',
    glow: 'drop-shadow-[0_4px_16px_rgba(244,114,182,0.58)]',
    crownPadding: 'pt-[70px] sm:pt-[80px]',
    outerMarginTop: 'mt-9 sm:mt-10',
  },
  7: {
    translateY: '-15%',
    widthClass: '-left-[2.2%] w-[104.4%]',
    glow: 'drop-shadow-[0_4px_16px_rgba(168,85,247,0.62)]',
    crownPadding: 'pt-10 sm:pt-12',
    outerMarginTop: 'mt-8 sm:mt-10',
  },
};

export function getSvipTopCrownPadding(svipLevel: number): string {
  const lvl = Math.min(7, Math.max(0, Math.trunc(Number(svipLevel || 0))));
  if (lvl < 1) return '';
  return LEVEL_TUNE[lvl]?.crownPadding || 'pt-12';
}

export function getSvipOuterMarginTop(svipLevel: number): string {
  const lvl = Math.min(7, Math.max(0, Math.trunc(Number(svipLevel || 0))));
  if (lvl < 1) return '';
  return LEVEL_TUNE[lvl]?.outerMarginTop || 'mt-10';
}

export function getSvip3dCardStyle(svipLevel: number): React.CSSProperties | undefined {
  const lvl = Math.trunc(Number(svipLevel || 0));
  if (lvl < 1) return undefined;
  const theme = getSvipVisualTheme(lvl);
  return {
    background: theme.card3dBackground,
    boxShadow: theme.card3dShadow,
  };
}

/**
 * Sculpted 3D inner architectural lighting, diagonal satin gloss, gilded inner frame rim,
 * and recessed bottom plinth glow matched 1:1 to each SVIP 1-7 royal arch color.
 */
export const Svip3dCardSurface: React.FC<{ svipLevel: number }> = ({ svipLevel }) => {
  const lvl = Math.trunc(Number(svipLevel || 0));
  if (lvl < 1) return null;
  const theme = getSvipVisualTheme(lvl);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 rounded-[inherit] overflow-hidden z-[1]"
    >
      {/* Top crown 3D dome spotlight */}
      <div
        className="absolute inset-x-0 top-0 h-36"
        style={{ background: theme.topCrownGlow }}
      />
      {/* Diagonal satin 3D metallic sheen */}
      <div
        className="absolute inset-0"
        style={{ background: theme.satinSheen }}
      />
      {/* Embossed inner metallic 3D plaque bevel */}
      <div
        className="absolute inset-[6px] rounded-[18px]"
        style={{
          border: `1px solid ${theme.innerRimColor}`,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -1px 0 rgba(0,0,0,0.45)',
        }}
      />
      {/* Bottom recessed plinth ambient glow */}
      <div
        className="absolute inset-x-0 bottom-0 h-20"
        style={{ background: theme.bottomPlinthGlow }}
      />
      {/* Top specular razor highlight */}
      <div className="absolute inset-x-8 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/80 to-transparent" />
    </div>
  );
};

export const SvipCardTopper: React.FC<SvipCardTopperProps> = ({
  svipLevel,
  className = '',
}) => {
  const lvl = Math.trunc(Number(svipLevel || 0));
  if (lvl < 1) return null;
  const clamped = Math.min(7, Math.max(1, lvl));
  const src = getSvipCardTopAsset(clamped);
  if (!src) return null;

  const tune = LEVEL_TUNE[clamped] || LEVEL_TUNE[1];

  return (
    <div
      aria-hidden="true"
      style={{ transform: `translateY(${tune.translateY})` }}
      className={`pointer-events-none select-none absolute top-0 ${tune.widthClass} z-40 ${className}`}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className={`w-full h-auto block ${tune.glow}`}
      />
    </div>
  );
};
