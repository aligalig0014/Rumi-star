import React, { useId, useState, useEffect } from 'react';
import { UserAvatar } from './MediaFallback';
import {
  COIN_SELLER_FRAME_ID,
  CS_FRAME_ID,
  GUIDE_FRAME_ID,
  OFFICIAL_FRAME_ID,
  getVipEmblemAsset,
  getVipWingBannerAsset,
  resolveActiveFrame,
  ResolvedFrameSpec,
  SUPER_ADMIN_FRAME_ID,
  useFrameCatalog,
} from '../constants/frameCatalog';
import { resolveProfileTheme } from '../constants/profileThemes';
import { getSvipCardTopAsset, getSvipVisualTheme } from '../constants/svipStyles';
import { getRocketFrameByTier, parseRocketFrameTier } from '../constants/rocketAssets';

export type VideoFrameSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface VideoVipFrameProps {
  src?: string;
  name?: string | null;
  svipLevel?: number;
  vipLevel?: number;
  equippedFrame?: string;
  selectedFrameId?: string;
  frameEquipped?: boolean;
  frameSpecOverride?: ResolvedFrameSpec;
  size?: VideoFrameSize;
  speaking?: boolean;
  labelOverride?: string;
  showBadge?: boolean;
  overlayEmoji?: { emoji: string; ts: number } | null;
  className?: string;
}

const SIZE_MAP: Record<
  VideoFrameSize,
  {
    wrapper: string;
    avatar: string;
    ringInset: string;
    svgOrbit: string;
    plaqueText: string;
    plaquePad: string;
    showParticles: boolean;
  }
> = {
  xs: {
    wrapper: 'w-10 h-10',
    avatar: 'w-7 h-7',
    ringInset: '-inset-[2px]',
    svgOrbit: '-inset-[4px]',
    plaqueText: 'text-[6px]',
    plaquePad: 'px-1 py-[1px] -bottom-1',
    showParticles: false,
  },
  sm: {
    wrapper: 'w-[54px] h-[54px] sm:w-14 sm:h-14',
    avatar: 'w-10 h-10 sm:w-11 sm:h-11',
    ringInset: '-inset-[2px]',
    svgOrbit: '-inset-[4px]',
    plaqueText: 'text-[6.5px]',
    plaquePad: 'px-1.5 py-[1px] -bottom-1',
    showParticles: true,
  },
  md: {
    wrapper: 'w-[68px] h-[68px] sm:w-[72px] sm:h-[72px]',
    avatar: 'w-12 h-12 sm:w-[54px] sm:h-[54px]',
    ringInset: '-inset-[2px]',
    svgOrbit: '-inset-[5px]',
    plaqueText: 'text-[7.5px]',
    plaquePad: 'px-2 py-[1px] -bottom-1',
    showParticles: true,
  },
  lg: {
    wrapper: 'w-[84px] h-[84px]',
    avatar: 'w-16 h-16',
    ringInset: '-inset-[4px]',
    svgOrbit: '-inset-[7px]',
    plaqueText: 'text-[8.5px]',
    plaquePad: 'px-2.5 py-0.5 -bottom-1.5',
    showParticles: true,
  },
  xl: {
    wrapper: 'w-28 h-28',
    avatar: 'w-20 h-20',
    ringInset: '-inset-[5px]',
    svgOrbit: '-inset-[9px]',
    plaqueText: 'text-[9.5px]',
    plaquePad: 'px-3 py-0.5 -bottom-2',
    showParticles: true,
  },
};

interface FrameApertureFit {
  avatarPct: number;
  framePct: number;
  holeCxPct: number;
  holeCyPct: number;
}

// Visually & mathematically verified inner-ring aperture fits for every built-in frame.
// Keeps circular Profile DP a consistent 74% across seats (matching unframed avatars) while scaling
// every frame's inner circular ring flush around the DP with zero gap and zero overflow.
const KNOWN_FRAME_FITS: Record<string, FrameApertureFit> = {
  'svip_1_horse.webp': { avatarPct: 74, framePct: 198, holeCxPct: 46.2, holeCyPct: 48.6 },
  'svip_2_eagle.webp': { avatarPct: 74, framePct: 186, holeCxPct: 47.4, holeCyPct: 45.2 },
  'svip_3_tiger.webp': { avatarPct: 74, framePct: 176, holeCxPct: 44.5, holeCyPct: 47.8 },
  'svip_4_lion.webp': { avatarPct: 74, framePct: 194, holeCxPct: 41.6, holeCyPct: 48.6 },
  'svip_5_wolf.webp': { avatarPct: 74, framePct: 168, holeCxPct: 46.5, holeCyPct: 45.8 },
  'svip_6_phoenix.webp': { avatarPct: 74, framePct: 176, holeCxPct: 47.8, holeCyPct: 45.4 },
  'svip_7_dragon.webp': { avatarPct: 74, framePct: 196, holeCxPct: 46.6, holeCyPct: 51.2 },
  'super_admin_royal.webp': { avatarPct: 74, framePct: 192, holeCxPct: 42.2, holeCyPct: 49.8 },
  'super_admin_royal_v3.gif': { avatarPct: 74, framePct: 156, holeCxPct: 48.0, holeCyPct: 49.2 },
  'coin_seller_saller.webp': { avatarPct: 74, framePct: 182, holeCxPct: 50.6, holeCyPct: 49.4 },
  'coin_seller_royal.webp': { avatarPct: 74, framePct: 182, holeCxPct: 50.6, holeCyPct: 49.4 },
  'official_royal.webp': { avatarPct: 74, framePct: 128, holeCxPct: 50.0, holeCyPct: 53.0 },
  'event_leader_top1.webp': { avatarPct: 74, framePct: 164, holeCxPct: 49.4, holeCyPct: 50.8 },
  'christmas_santa_stars.webp': { avatarPct: 74, framePct: 138, holeCxPct: 51.4, holeCyPct: 51.0 },
  'christmas_holly_wreath.webp': { avatarPct: 74, framePct: 138, holeCxPct: 50.6, holeCyPct: 47.4 },
  'first_recharge_royal.webp': { avatarPct: 74, framePct: 173, holeCxPct: 50.0, holeCyPct: 44.5 },
  'store_frame_1.webp': { avatarPct: 74, framePct: 118, holeCxPct: 50.0, holeCyPct: 50.0 },
  'store_frame_2.webp': { avatarPct: 74, framePct: 118, holeCxPct: 50.0, holeCyPct: 50.0 },
  'store_frame_3.webp': { avatarPct: 74, framePct: 118, holeCxPct: 50.0, holeCyPct: 50.0 },
  'store_frame_4.webp': { avatarPct: 74, framePct: 118, holeCxPct: 50.0, holeCyPct: 50.0 },
  'store_frame_5.webp': { avatarPct: 74, framePct: 118, holeCxPct: 50.0, holeCyPct: 50.0 },
  'store_frame_6.webp': { avatarPct: 74, framePct: 118, holeCxPct: 50.0, holeCyPct: 50.0 },
  'store_frame_7.webp': { avatarPct: 74, framePct: 118, holeCxPct: 50.0, holeCyPct: 50.0 },
  'store_frame_8.webp': { avatarPct: 74, framePct: 118, holeCxPct: 49.8, holeCyPct: 50.2 },
  'store_frame_ruby_wings.png': { avatarPct: 74, framePct: 160, holeCxPct: 50.0, holeCyPct: 51.6 },
  'store_frame_rumi_crown.png': { avatarPct: 74, framePct: 132, holeCxPct: 50.0, holeCyPct: 43.4 },
  'store_frame_rumi_tiger.png': { avatarPct: 74, framePct: 165, holeCxPct: 50.0, holeCyPct: 53.9 },
  'custom_svip_frame.png': { avatarPct: 74, framePct: 160, holeCxPct: 51.4, holeCyPct: 50.0 },
  'file_00000000f918821090921e4862ea9fbc_7435fe2b.png': { avatarPct: 74, framePct: 122, holeCxPct: 49.8, holeCyPct: 51.0 },
  'file_00000000c6b08210a1e3a096c45e7791_bed2ad8c.png': { avatarPct: 74, framePct: 122, holeCxPct: 49.8, holeCyPct: 51.0 },
  'rocket_frame_lv1.png': { avatarPct: 74, framePct: 114, holeCxPct: 50.0, holeCyPct: 55.5 },
  'rocket_frame_lv2.png': { avatarPct: 74, framePct: 114, holeCxPct: 50.0, holeCyPct: 55.5 },
  'rocket_frame_lv3.png': { avatarPct: 74, framePct: 114, holeCxPct: 50.0, holeCyPct: 55.5 },
  'rocket_frame_lv4.png': { avatarPct: 74, framePct: 114, holeCxPct: 50.0, holeCyPct: 55.5 },
  'rocket_frame_lv5.png': { avatarPct: 74, framePct: 114, holeCxPct: 50.0, holeCyPct: 55.5 },
};

const runtimeApertureCache = new Map<string, FrameApertureFit>();

function extractAssetFilename(url?: string | null): string {
  if (!url) return '';
  const clean = url.split('?')[0].split('#')[0];
  const parts = clean.split('/');
  return (parts[parts.length - 1] || '').toLowerCase();
}

function measureCanvasApertureFit(img: HTMLImageElement): FrameApertureFit | null {
  try {
    const N = 120;
    const canvas = document.createElement('canvas');
    canvas.width = N;
    canvas.height = N;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return null;
    const scale = Math.min(N / iw, N / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.clearRect(0, 0, N, N);
    ctx.drawImage(img, (N - dw) / 2, (N - dh) / 2, dw, dh);
    const data = ctx.getImageData(0, 0, N, N).data;

    const solid = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) {
      if (data[i * 4 + 3] >= 90) solid[i] = 1;
    }

    const outside = new Uint8Array(N * N);
    const q = new Int32Array(N * N);
    let qh = 0;
    let qt = 0;
    const push = (x: number, y: number) => {
      const idx = y * N + x;
      if (!solid[idx] && !outside[idx]) {
        outside[idx] = 1;
        q[qt++] = idx;
      }
    };
    for (let i = 0; i < N; i++) {
      push(i, 0);
      push(i, N - 1);
      push(0, i);
      push(N - 1, i);
    }
    while (qh < qt) {
      const cur = q[qh++];
      const cx = cur % N;
      const cy = (cur / N) | 0;
      if (cx > 0) push(cx - 1, cy);
      if (cx < N - 1) push(cx + 1, cy);
      if (cy > 0) push(cx, cy - 1);
      if (cy < N - 1) push(cx, cy + 1);
    }

    const visited = new Uint8Array(N * N);
    let bestPts: number[] | null = null;
    for (let y = 1; y < N - 1; y++) {
      for (let x = 1; x < N - 1; x++) {
        const idx = y * N + x;
        if (solid[idx] || outside[idx] || visited[idx]) continue;
        let h = 0;
        let t = 0;
        visited[idx] = 1;
        q[t++] = idx;
        const pts: number[] = [];
        while (h < t) {
          const cur = q[h++];
          pts.push(cur);
          const nbs = [cur - 1, cur + 1, cur - N, cur + N];
          for (const nb of nbs) {
            if (nb >= 0 && nb < N * N && !solid[nb] && !outside[nb] && !visited[nb]) {
              visited[nb] = 1;
              q[t++] = nb;
            }
          }
        }
        if (!bestPts || pts.length > bestPts.length) bestPts = pts;
      }
    }

    if (!bestPts || bestPts.length < 40) return null;
    let minX = N;
    let maxX = 0;
    let minY = N;
    let maxY = 0;
    for (const idx of bestPts) {
      const x = idx % N;
      const y = (idx / N) | 0;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const holeDia = Math.min(maxX - minX + 1, maxY - minY + 1);
    const safeDiaPct = ((holeDia * 1.03) / N) * 100;
    if (safeDiaPct < 14 || safeDiaPct > 92) return null;

    let avatarPct = 74;
    let framePct = Math.round(((avatarPct + 1.5) / safeDiaPct) * 100);
    if (framePct > 210) {
      framePct = 210;
      avatarPct = Math.max(64, Math.round((safeDiaPct * framePct) / 100));
    } else if (framePct < 112) {
      framePct = 112;
      avatarPct = Math.min(76, Math.round((safeDiaPct * framePct) / 100));
    }
    return {
      avatarPct,
      framePct,
      holeCxPct: Number(((cx / N) * 100).toFixed(1)),
      holeCyPct: Number(((cy / N) * 100).toFixed(1)),
    };
  } catch {
    return null;
  }
}

export const VideoVipFrame: React.FC<VideoVipFrameProps> = ({
  src,
  name,
  svipLevel = 0,
  vipLevel = 0,
  equippedFrame,
  selectedFrameId,
  frameEquipped,
  frameSpecOverride,
  size = 'md',
  speaking = false,
  labelOverride,
  showBadge = true,
  overlayEmoji = null,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const catalog = useFrameCatalog();
  const spec =
    frameSpecOverride ||
    resolveActiveFrame(
      { svipLevel, vipLevel, equippedFrame, selectedFrameId, frameEquipped },
      catalog
    );
  const dim = SIZE_MAP[size];
  const [imgFailed, setImgFailed] = useState(false);
  const [detectedFit, setDetectedFit] = useState<FrameApertureFit | null>(() => {
    const url = spec?.assetUrl || '';
    return url ? runtimeApertureCache.get(url) || null : null;
  });

  useEffect(() => {
    setImgFailed(false);
    const url = spec?.assetUrl || '';
    if (!url) {
      setDetectedFit(null);
      return;
    }
    const fname = extractAssetFilename(url);
    if (KNOWN_FRAME_FITS[fname]) {
      setDetectedFit(KNOWN_FRAME_FITS[fname]);
      return;
    }
    const cached = runtimeApertureCache.get(url);
    if (cached) {
      setDetectedFit(cached);
      return;
    }
    setDetectedFit(null);
    let cancelled = false;
    const probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onload = () => {
      if (cancelled) return;
      const fit = measureCanvasApertureFit(probe);
      if (fit) {
        runtimeApertureCache.set(url, fit);
        setDetectedFit(fit);
      }
    };
    probe.src = url;
    return () => {
      cancelled = true;
    };
  }, [spec?.assetUrl]);

  const emojiSizeClass =
    size === 'xs'
      ? 'text-2xl'
      : size === 'sm'
      ? 'text-[34px] sm:text-[38px]'
      : size === 'md'
      ? 'text-[42px] sm:text-[46px]'
      : 'text-[50px] sm:text-[56px]';

  // No frame equipped or frame removed: render clean circular avatar only (emoji floats ABOVE avatar without clipping)
  if (!spec) {
    return (
      <div className={`relative inline-flex items-center justify-center ${dim.wrapper} ${className}`}>
        <div
          className={`relative z-10 rounded-full overflow-hidden flex items-center justify-center ${
            speaking
              ? 'ring-2 ring-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.8)]'
              : 'ring-1 ring-white/25'
          }`}
        >
          <UserAvatar src={src} name={name} className={dim.avatar} />
        </div>
        {overlayEmoji && (
          <span
            key={overlayEmoji.ts}
            className={`pointer-events-none absolute inset-0 z-[45] flex items-center justify-center leading-none animate-bounce drop-shadow-[0_4px_10px_rgba(0,0,0,0.95)] ${emojiSizeClass}`}
          >
            {overlayEmoji.emoji}
          </span>
        )}
      </div>
    );
  }

  const label = labelOverride || spec.badgeLabel;
  const gradId = `svipGrad_${uid}`;
  const assetFilename = extractAssetFilename(spec.assetUrl);
  const isSuperAdmin =
    spec.id === SUPER_ADMIN_FRAME_ID ||
    assetFilename === 'super_admin_royal_v3.gif' ||
    assetFilename === 'super_admin_royal.webp';
  const isOfficialFrame =
    spec.id === OFFICIAL_FRAME_ID || assetFilename === 'official_royal.webp';
  const isCoinSellerFrame =
    spec.id === COIN_SELLER_FRAME_ID ||
    assetFilename === 'coin_seller_saller.webp' ||
    assetFilename === 'coin_seller_royal.webp';
  const isKnownWebpOrPng = Boolean(KNOWN_FRAME_FITS[assetFilename]);
  const isCustomCutoutFrame =
    isKnownWebpOrPng ||
    /^(\/uploads\/(frames|app_assets)\/|\/assets\/vip-frames\/|data:image\/(png|webp|gif))/i.test(
      spec.assetUrl || ''
    );
  const rocketFrameTier =
    parseRocketFrameTier(spec.id) ||
    (/^rocket_frame_lv([1-5])\.png$/i.exec(assetFilename)?.[1]
      ? Number(/^rocket_frame_lv([1-5])\.png$/i.exec(assetFilename)![1])
      : null);
  const isRocketFrame = rocketFrameTier !== null;
  const rocketFrameMeta = isRocketFrame ? getRocketFrameByTier(rocketFrameTier) : null;
  const isAnimatedWebpFrame =
    isSuperAdmin ||
    isOfficialFrame ||
    isCoinSellerFrame ||
    isKnownWebpOrPng ||
    isCustomCutoutFrame;
  const isDragon = spec.isDragon;
  const isFast = spec.animationStyle === 'neon_surge' || spec.animationStyle === 'dragon_legend';

  // Automatic Frame Aperture Fit: uses visually-verified exact fits for all built-in frames
  // and automatic offscreen canvas alpha-aperture detection for any custom/admin-uploaded frame.
  const autoFrameFit: FrameApertureFit =
    KNOWN_FRAME_FITS[assetFilename] ||
    detectedFit ||
    (isCustomCutoutFrame
      ? { avatarPct: 74, framePct: 126, holeCxPct: 50, holeCyPct: 50 }
      : { avatarPct: 74, framePct: isDragon ? 126 : 122, holeCxPct: 50, holeCyPct: 50 });

  // Radial-mask ring guarantees 100% transparent aperture behind/over user face
  const perimeterRingMask = 'radial-gradient(circle, transparent 60%, #000000 63%)';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none bg-transparent ${dim.wrapper} ${className}`}
      style={
        speaking
          ? { filter: 'drop-shadow(0 0 10px rgba(52,211,153,0.9))' }
          : isRocketFrame && rocketFrameMeta
          ? { filter: `drop-shadow(0 0 9px ${rocketFrameMeta.glowColor})` }
          : !isAnimatedWebpFrame
          ? { filter: `drop-shadow(0 0 8px ${spec.glowColor})` }
          : undefined
      }
    >
      {/* 1. Auto-Fitted Centered User Avatar (Photo or SVIP 5-7 Video DP) */}
      <div
        className={`relative z-10 rounded-full overflow-hidden flex items-center justify-center bg-transparent ${
          speaking ? 'ring-2 ring-emerald-400' : ''
        }`}
        style={{
          width: `${autoFrameFit.avatarPct}%`,
          height: `${autoFrameFit.avatarPct}%`,
        }}
      >
        <UserAvatar src={src} name={name} className="w-full h-full" />
      </div>

      {/* 2. Continuous 360-Degree Neon Perimeter Halo (only for custom/static non-WebP frames) */}
      {!isAnimatedWebpFrame && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute ${dim.ringInset} rounded-full z-10 ${
            isFast ? 'animate-video-aura-spin' : 'animate-spin-360'
          }`}
          style={{
            background: isDragon
              ? `conic-gradient(from 0deg, #fde047, #f97316, #ef4444, #fbbf24, #f59e0b, #fde047)`
              : `conic-gradient(from 0deg, ${spec.primaryColor}, transparent 38%, #ffffff 50%, ${spec.primaryColor} 78%, transparent 95%, ${spec.primaryColor})`,
            maskImage: perimeterRingMask,
            WebkitMaskImage: perimeterRingMask,
            opacity: 0.9,
          }}
        />
      )}

      {/* 3. Continuous 360-Degree Orbiting Diamonds, Stars & Dragon Flame Ring (non-WebP fallback) */}
      {!isAnimatedWebpFrame && (
        <svg
          viewBox="0 0 120 120"
          aria-hidden="true"
          className={`pointer-events-none absolute ${dim.svgOrbit} z-20 overflow-visible`}
        >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="45%" stopColor={spec.primaryColor} />
            <stop offset="100%" stopColor={spec.secondaryColor} />
          </linearGradient>
        </defs>

        {/* Primary 360° Rotating Diamond & Star Orbit */}
        <g
          className="animate-spin-360"
          style={{ transformOrigin: '60px 60px' }}
        >
          <circle
            cx="60"
            cy="60"
            r="53"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={isDragon ? '1.8' : '1.4'}
            strokeDasharray={isDragon ? '8 5 2 5' : '6 6'}
            opacity="0.88"
          />
          {/* Top & Bottom Rotating Diamonds */}
          <polygon points="60,2 64,7 60,12 56,7" fill="#ffffff" />
          <polygon points="60,108 64,113 60,118 56,113" fill={spec.primaryColor} />
          {/* Left & Right Orbit Stars */}
          <polygon points="6,60 10,57 12,60 10,63" fill={spec.primaryColor} />
          <polygon points="114,60 110,57 108,60 110,63" fill="#ffffff" />
        </g>

        {/* Secondary Counter-Rotating Orbit Stars (and Legendary Dragon Ember Ring for SVIP 8) */}
        {(dim.showParticles || isDragon) && (
          <g
            className="animate-reverse-spin-360"
            style={{ transformOrigin: '60px 60px' }}
          >
            <circle cx="21" cy="21" r={isDragon ? '2.2' : '1.6'} fill="#ffffff" className="animate-orbit-sparkle" />
            <circle cx="99" cy="21" r={isDragon ? '2.0' : '1.5'} fill={spec.primaryColor} className="animate-orbit-sparkle" />
            <circle cx="99" cy="99" r={isDragon ? '2.2' : '1.6'} fill="#ffffff" className="animate-orbit-sparkle" />
            <circle cx="21" cy="99" r={isDragon ? '2.0' : '1.5'} fill={spec.primaryColor} className="animate-orbit-sparkle" />
            {isDragon && (
              <circle
                cx="60"
                cy="60"
                r="57"
                fill="none"
                stroke="#f97316"
                strokeWidth="1.2"
                strokeDasharray="3 10"
                opacity="0.85"
              />
            )}
          </g>
        )}
      </svg>
      )}

      {/* 4. Floating Sparkle Particles (Ember / Bokeh) */}
      {dim.showParticles && (
        <div className="pointer-events-none absolute -inset-3 overflow-visible z-20" aria-hidden="true">
          <span
            className="absolute top-0 left-1.5 w-1.5 h-1.5 rounded-full animate-ember-float"
            style={{ backgroundColor: '#ffffff', animationDelay: '0s' }}
          />
          <span
            className="absolute top-1.5 right-1 w-1.5 h-1.5 rounded-full animate-ember-float"
            style={{ backgroundColor: spec.primaryColor, animationDelay: '0.65s' }}
          />
          <span
            className="absolute bottom-2 -left-0.5 w-1 h-1 rounded-full animate-ember-float"
            style={{ backgroundColor: spec.primaryColor, animationDelay: '1.25s' }}
          />
          {(isDragon || isAnimatedWebpFrame) && (
            <span
              className="absolute bottom-1 -right-1 w-2 h-2 rounded-full animate-ember-float"
              style={{
                backgroundColor: isSuperAdmin ? '#fbbf24' : spec.primaryColor || '#fb923c',
                animationDelay: '1.75s',
              }}
            />
          )}
        </div>
      )}

      {/* 5. Circular Transparent PNG / WebP Decorative Frame Overlay (Auto-Aligned to Aperture Center) */}
      {spec.assetUrl && !imgFailed && (
        <img
          key={spec.assetUrl}
          src={spec.assetUrl}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className={`pointer-events-none absolute top-1/2 left-1/2 max-w-none z-20 select-none ${
            isRocketFrame
              ? rocketFrameTier && rocketFrameTier >= 4
                ? 'animate-dragon-breath'
                : 'animate-frame-breath'
              : !isAnimatedWebpFrame
              ? isDragon
                ? 'animate-dragon-breath'
                : 'animate-frame-breath'
              : ''
          }`}
          style={{
            width: `${autoFrameFit.framePct}%`,
            height: `${autoFrameFit.framePct}%`,
            transform: `translate(-${autoFrameFit.holeCxPct}%, -${autoFrameFit.holeCyPct}%)`,
            objectFit: 'contain',
          }}
        />
      )}

      {/* 5b. Dedicated Animated Rocket Frame Per-Tier Energy Orbit + Live Thrusting Mini Rocket Built Onto Frame */}
      {isRocketFrame && rocketFrameMeta && (
        <>
          {/* Per-tier rotating plasma energy aura */}
          <svg
            viewBox="0 0 120 120"
            aria-hidden="true"
            className={`pointer-events-none absolute ${dim.svgOrbit} z-[22] overflow-visible`}
          >
            <g
              className={rocketFrameTier && rocketFrameTier >= 4 ? 'animate-video-aura-spin' : 'animate-spin-360'}
              style={{ transformOrigin: '60px 60px' }}
            >
              <circle
                cx="60"
                cy="60"
                r="55"
                fill="none"
                stroke={rocketFrameMeta.primaryColor}
                strokeWidth={rocketFrameTier === 5 ? '2' : '1.4'}
                strokeDasharray={
                  rocketFrameTier === 1
                    ? '10 8'
                    : rocketFrameTier === 2
                    ? '4 6 14 6'
                    : rocketFrameTier === 3
                    ? '8 5 2 5'
                    : rocketFrameTier === 4
                    ? '14 4 3 4'
                    : '18 4 4 4'
                }
                opacity="0.88"
              />
              <polygon points="60,1 63.5,6 60,11 56.5,6" fill="#ffffff" />
              <polygon points="60,109 63.5,114 60,119 56.5,114" fill={rocketFrameMeta.secondaryColor} />
            </g>
            {rocketFrameTier && rocketFrameTier >= 3 && (
              <g className="animate-reverse-spin-360" style={{ transformOrigin: '60px 60px' }}>
                <circle cx="14" cy="28" r="2.2" fill="#ffffff" className="animate-orbit-sparkle" />
                <circle cx="106" cy="28" r="2.2" fill={rocketFrameMeta.primaryColor} className="animate-orbit-sparkle" />
                <circle cx="14" cy="92" r="1.9" fill={rocketFrameMeta.secondaryColor} className="animate-orbit-sparkle" />
                {rocketFrameTier === 5 && (
                  <circle
                    cx="60"
                    cy="60"
                    r="58"
                    fill="none"
                    stroke="#fef08a"
                    strokeWidth="1.2"
                    strokeDasharray="3 12"
                    opacity="0.9"
                  />
                )}
              </g>
            )}
          </svg>

          {/* Live Built-In Animated Mini Rocket + Flickering Thruster Flame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-[26] select-none flex flex-col items-center"
            style={{
              right: size === 'xl' ? '-12%' : size === 'lg' ? '-11%' : '-10%',
              bottom: size === 'xl' ? '-8%' : '-6%',
              width: size === 'xl' ? '44%' : size === 'lg' ? '42%' : size === 'xs' ? '38%' : '40%',
              transform: 'rotate(24deg)',
              filter: `drop-shadow(0 0 6px ${rocketFrameMeta.glowColor})`,
            }}
          >
            <img
              src={rocketFrameMeta.rocketSpriteUrl}
              alt=""
              draggable={false}
              className="w-full h-auto object-contain animate-bounce"
              style={{
                animationDuration: rocketFrameTier === 5 ? '1.35s' : '1.75s',
              }}
            />
            {/* Pulsing Live Fire Plume Beneath the Mini Rocket Nozzles */}
            <div
              className="-mt-1.5 rounded-full animate-pulse"
              style={{
                width: '44%',
                height: size === 'xl' ? '16px' : size === 'lg' ? '12px' : '9px',
                background:
                  rocketFrameTier === 5
                    ? 'radial-gradient(ellipse at top, #ffffff 0%, #fde047 38%, #f97316 74%, transparent 100%)'
                    : `radial-gradient(ellipse at top, #ffffff 0%, ${rocketFrameMeta.secondaryColor} 40%, ${rocketFrameMeta.primaryColor} 78%, transparent 100%)`,
                boxShadow: `0 4px 10px ${rocketFrameMeta.glowColor}`,
                animationDuration: '0.45s',
              }}
            />
          </div>
        </>
      )}

      {/* 6. Bottom Beveled SVIP / VIP Plaque with Specular Sheen (suppressed on animated WebP frames with built-in SVIP ribbon) */}
      {showBadge && !(isAnimatedWebpFrame && !labelOverride && !spec.id.startsWith('vip_')) && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 z-30 rounded-full overflow-hidden border shadow-lg whitespace-nowrap ${dim.plaquePad}`}
          style={{
            background: isSuperAdmin
              ? 'linear-gradient(90deg, #581c87 0%, #c026d3 50%, #f59e0b 100%)'
              : isDragon
              ? 'linear-gradient(90deg, #451a03 0%, #ea580c 45%, #fbbf24 75%, #451a03 100%)'
              : `linear-gradient(90deg, #120624 0%, ${spec.primaryColor} 50%, #120624 100%)`,
            borderColor: spec.primaryColor,
            boxShadow: `0 2px 10px ${spec.glowColor}`,
          }}
        >
          <div
            className="pointer-events-none absolute inset-y-0 w-7 bg-gradient-to-r from-transparent via-white/60 to-transparent animate-video-sheen"
            aria-hidden="true"
          />
          <span
            className={`relative z-10 font-display font-black tracking-wider uppercase leading-none block text-white ${dim.plaqueText}`}
            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}
          >
            {label}
          </span>
        </div>
      )}

      {/* 7. Room Seat Emoji Reaction — Rendered Strictly ABOVE Frame & Badge (Never Clipped Inside Frame) */}
      {overlayEmoji && (
        <span
          key={overlayEmoji.ts}
          className={`pointer-events-none absolute inset-0 z-[45] flex items-center justify-center leading-none animate-bounce drop-shadow-[0_4px_12px_rgba(0,0,0,0.95)] ${emojiSizeClass}`}
        >
          {overlayEmoji.emoji}
        </span>
      )}
    </div>
  );
};

/* Full-width animated SVIP Hero Header for Profile / User Card */
export const SvipHeroBanner: React.FC<{
  svipLevel: number;
  vipLevel?: number;
  selectedFrameId?: string;
  equippedFrame?: string;
  frameEquipped?: boolean;
  equippedProfileTheme?: string;
  children?: React.ReactNode;
}> = ({
  svipLevel,
  vipLevel = 0,
  selectedFrameId,
  equippedFrame,
  frameEquipped,
  equippedProfileTheme,
  children,
}) => {
  const catalog = useFrameCatalog();
  const spec = resolveActiveFrame(
    { svipLevel, vipLevel, selectedFrameId, equippedFrame, frameEquipped },
    catalog
  );
  const profileTheme = resolveProfileTheme(equippedProfileTheme);

  const isSuperAdminBanner = spec?.id === SUPER_ADMIN_FRAME_ID;
  const isOfficialBanner = spec?.id === OFFICIAL_FRAME_ID;
  const isCsBanner = spec?.id === CS_FRAME_ID;
  const isGuideBanner = spec?.id === GUIDE_FRAME_ID;
  const isCoinSellerBanner = spec?.id === COIN_SELLER_FRAME_ID;
  const bgGradient = isSuperAdminBanner
    ? 'from-[#2e0749] via-[#701a75] to-[#1d0533]'
    : isCoinSellerBanner
    ? 'from-[#3b1c03] via-[#b45309] to-[#231002]'
    : isOfficialBanner
    ? 'from-[#2b1a04] via-[#92400e] to-[#1c1003]'
    : isCsBanner
    ? 'from-[#08203e] via-[#0369a1] to-[#081b33]'
    : isGuideBanner
    ? 'from-[#042f24] via-[#047857] to-[#06241b]'
    : svipLevel >= 7
    ? 'from-[#0d224a] via-[#1d4ed8] to-[#0b132b]'
    : svipLevel === 6
    ? 'from-[#3b0740] via-[#a21caf] to-[#1e0629]'
    : svipLevel === 5
    ? 'from-[#042f24] via-[#047857] to-[#06241b]'
    : svipLevel === 4
    ? 'from-[#3d1106] via-[#b45309] to-[#1f0804]'
    : svipLevel === 3
    ? 'from-[#1a0b2e] via-[#6d28d9] to-[#140826]'
    : svipLevel === 2
    ? 'from-[#08203e] via-[#0369a1] to-[#0c1938]'
    : svipLevel === 1
    ? 'from-[#261705] via-[#623d0d] to-[#1e1204]'
    : 'from-[#1d1734] via-[#4a2b69] to-[#261a3b]';

  const accentColor = spec?.primaryColor || '#fbbf24';
  const glow = spec?.glowColor || 'rgba(251, 191, 36, 0.5)';
  const bannerTier = Math.min(7, Math.max(1, svipLevel >= 1 ? svipLevel : vipLevel >= 1 ? vipLevel : 0));
  const wingBannerUrl = svipLevel < 1 && vipLevel >= 1 ? getVipWingBannerAsset(bannerTier) : null;
  const emblemInfo = svipLevel >= 1 || vipLevel >= 1 ? getVipEmblemAsset(bannerTier) : null;

  return (
    <div
      className={`relative h-24 sm:h-28 px-4 pt-3 bg-gradient-to-r ${bgGradient} overflow-hidden flex flex-col justify-between gap-2`}
    >
      {profileTheme?.imageUrl && (
        <>
          <img
            src={profileTheme.imageUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-75 select-none"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0f0520]/80 via-[#1b0b38]/45 to-[#0f0520]/75"
          />
        </>
      )}
      {wingBannerUrl && (
        <img
          src={wingBannerUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-20 sm:h-24 w-auto object-contain opacity-45 mix-blend-screen select-none"
        />
      )}
      {spec && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            className="absolute -bottom-8 left-1/2 -translate-x-1/2 w-[125%] h-20 rounded-[100%] blur-xl opacity-55"
            style={{ background: accentColor }}
          />
          <span
            className="absolute top-5 left-[22%] w-2 h-2 rounded-full animate-ember-float"
            style={{ backgroundColor: '#ffffff', animationDelay: '0.1s' }}
          />
          <span
            className="absolute top-12 left-[34%] w-1.5 h-1.5 rounded-full animate-ember-float"
            style={{ backgroundColor: accentColor, animationDelay: '0.9s' }}
          />
          <span
            className="absolute top-6 right-[24%] w-2 h-2 rounded-full animate-ember-float"
            style={{ backgroundColor: '#ffffff', animationDelay: '0.5s' }}
          />
          <span
            className="absolute top-14 right-[35%] w-1.5 h-1.5 rounded-full animate-ember-float"
            style={{ backgroundColor: accentColor, animationDelay: '1.4s' }}
          />
          <div className="absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-video-sheen" />
        </div>
      )}

      <div
        className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 w-[112%] h-12 rounded-t-[100%] border-t-2"
        style={{
          borderColor: spec ? accentColor : 'rgba(255,255,255,0.2)',
          background: 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, #160c24 55%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex items-center justify-between gap-2 w-full">
        <div className="flex items-center gap-2 min-w-0">
          {emblemInfo && (
            <img
              src={emblemInfo.url}
              alt={emblemInfo.title}
              className="w-7 h-7 rounded-full object-contain bg-black/35 border border-amber-300/40 p-0.5 shrink-0"
            />
          )}
          {spec ? (
            <span
              className="font-display font-black text-sm sm:text-base tracking-wide drop-shadow text-white truncate"
              style={{ textShadow: `0 2px 10px ${glow}` }}
            >
              {isSuperAdminBanner
                ? '👑 SUPER ADMIN · Royal Winged'
                : isCoinSellerBanner
                ? '🪙 COIN SELLER · Official Merchant'
                : isOfficialBanner
                ? '✅ OFFICIAL · Star Royal Crest'
                : isCsBanner
                ? '🎧 CS OFFICIAL · Support Shield'
                : isGuideBanner
                ? '🧭 GUIDE · Official Guide Crest'
                : `${spec.badgeLabel} · ${emblemInfo?.title || spec.name}`}
            </span>
          ) : (
            <span className="text-xs font-extrabold text-amber-200/90">🎙️ RUMI STAR Member</span>
          )}
        </div>

        <div className="relative z-10 shrink-0">{children}</div>
      </div>
    </div>
  );
};

/* New SVIP 1–7 Royal Arch Card Crest Showcase */
export const SvipProfileCardBanner: React.FC<{
  svipLevel: number;
  className?: string;
  compact?: boolean;
  fullBleed?: boolean;
}> = ({ svipLevel, className = '' }) => {
  const topUrl = getSvipCardTopAsset(svipLevel);
  if (!topUrl) return null;
  const clamped = Math.min(7, Math.max(1, Math.trunc(svipLevel)));
  const theme = getSvipVisualTheme(clamped);

  return (
    <div
      className={`relative w-full rounded-2xl ${theme.cardBg} border ${theme.cardBorder} px-3 pt-2 pb-2.5 flex items-center justify-center shadow-[0_10px_24px_rgba(0,0,0,0.45)] select-none ${className}`}
    >
      <img
        src={topUrl}
        alt={`SVIP ${clamped} Royal Arch`}
        loading="lazy"
        decoding="async"
        className="w-full max-w-[320px] h-auto object-contain select-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.55)]"
      />
    </div>
  );
};

/* Royal Purple-Gold Super Admin ID Tag Badge */
export const SuperAdminIdTag: React.FC<{ size?: 'xs' | 'sm' | 'md'; className?: string }> = ({
  size = 'sm',
  className = '',
}) => {
  const sizeCls =
    size === 'xs'
      ? 'px-1.5 py-[1px] text-[7px] gap-0.5'
      : size === 'md'
      ? 'px-2 py-0.5 text-[9px] gap-1'
      : 'px-1.5 py-[1px] text-[8px] gap-0.5';
  return (
    <span
      className={`relative overflow-hidden inline-flex items-center rounded-full bg-gradient-to-r from-[#6b21a8] via-[#d946ef] to-[#f59e0b] border border-amber-300/80 font-display font-black tracking-wide uppercase text-white shadow-[0_0_8px_rgba(217,70,239,0.55)] whitespace-nowrap shrink-0 ${sizeCls} ${className}`}
      style={{ textShadow: '0 1px 2px rgba(0,0,0,0.85)' }}
    >
      <span className="pointer-events-none absolute inset-y-0 w-5 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-video-sheen" />
      <span className="relative z-10 leading-none">👑</span>
      <span className="relative z-10 leading-none">SUPER ADMIN</span>
    </span>
  );
};

/* Royal Crimson-Gold Admin Tag Badge */
export const AdminIdTag: React.FC<{ size?: 'xs' | 'sm' | 'md'; className?: string }> = ({
  size = 'sm',
  className = '',
}) => {
  const sizeCls =
    size === 'xs'
      ? 'px-1.5 py-[1px] text-[7px] gap-0.5'
      : size === 'md'
      ? 'px-2 py-0.5 text-[9px] gap-1'
      : 'px-1.5 py-[1px] text-[8px] gap-0.5';
  return (
    <span
      className={`relative overflow-hidden inline-flex items-center rounded-full bg-gradient-to-r from-[#b91c1c] via-[#ef4444] to-[#f59e0b] border border-amber-300/80 font-display font-black tracking-wide uppercase text-white shadow-[0_0_8px_rgba(239,68,68,0.55)] whitespace-nowrap shrink-0 ${sizeCls} ${className}`}
      style={{ textShadow: '0 1px 2px rgba(0,0,0,0.85)' }}
    >
      <span className="pointer-events-none absolute inset-y-0 w-5 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-video-sheen" />
      <span className="relative z-10 leading-none">🛡️</span>
      <span className="relative z-10 leading-none">ADMIN</span>
    </span>
  );
};

/* Royal Super Admin Honor Medal Badge */
export const SuperAdminMedalBadge: React.FC<{ compact?: boolean; className?: string }> = ({
  compact = false,
  className = '',
}) => {
  if (compact) {
    return (
      <span
        title="Super Admin Royal Medal"
        className={`inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full bg-gradient-to-r from-fuchsia-600/85 via-purple-700/85 to-amber-500/85 border border-amber-300/75 text-amber-100 text-[8px] font-black shadow-[0_0_8px_rgba(232,121,249,0.45)] ${className}`}
      >
        <span>🏅</span>
        <span>Super Admin</span>
      </span>
    );
  }
  return (
    <div
      title="Super Admin Royal Honor Medal"
      className={`flex flex-col items-center justify-center p-1.5 rounded-xl bg-gradient-to-b from-fuchsia-500/35 via-purple-800/45 to-amber-500/35 border border-amber-300/80 shadow-[0_0_10px_rgba(217,70,239,0.35)] ${className}`}
    >
      <span className="text-lg drop-shadow">👑</span>
      <span className="text-[7px] font-black text-black bg-gradient-to-r from-amber-300 to-fuchsia-300 px-1 rounded truncate w-full text-center mt-0.5 uppercase">
        SuperAdmin
      </span>
    </div>
  );
};

/* Official Offline Coin Seller Golden Tag */
export const CoinSellerIdTag: React.FC<{ size?: 'xs' | 'sm' | 'md'; className?: string }> = ({
  size = 'sm',
  className = '',
}) => {
  const sizeCls =
    size === 'xs'
      ? 'px-1.5 py-[1px] text-[7px] gap-0.5'
      : size === 'md'
      ? 'px-2 py-0.5 text-[9px] gap-1'
      : 'px-1.5 py-[1px] text-[8px] gap-0.5';
  return (
    <span
      className={`relative overflow-hidden inline-flex items-center rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-500 border border-amber-100/90 font-display font-black tracking-wide uppercase text-[#240f02] shadow-[0_0_8px_rgba(251,191,36,0.55)] whitespace-nowrap shrink-0 ${sizeCls} ${className}`}
    >
      <span className="pointer-events-none absolute inset-y-0 w-5 bg-gradient-to-r from-transparent via-white/50 to-transparent animate-video-sheen" />
      <span className="relative z-10 leading-none">🪙</span>
      <span className="relative z-10 leading-none">COIN SELLER</span>
    </span>
  );
};

/* Temporary 24h/48h Customer Support (CS) Tag */
export const CsIdTag: React.FC<{ size?: 'xs' | 'sm'; className?: string }> = ({
  size = 'xs',
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 border border-sky-200/80 font-display font-black uppercase text-white shadow-sm whitespace-nowrap shrink-0 ${
      size === 'xs' ? 'px-1.5 py-[1px] text-[7px]' : 'px-2 py-0.5 text-[8.5px]'
    } ${className}`}
  >
    <span>🎧</span>
    <span>CS</span>
  </span>
);

/* Royal Golden-Purple Official Tag */
export const OfficialIdTag: React.FC<{ size?: 'xs' | 'sm'; className?: string }> = ({
  size = 'xs',
  className = '',
}) => (
  <span
    className={`relative overflow-hidden inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-[#581c87] via-[#9333ea] to-[#f59e0b] border border-amber-300/90 font-display font-black tracking-wide uppercase text-amber-100 shadow-[0_0_8px_rgba(251,191,36,0.55)] whitespace-nowrap shrink-0 ${
      size === 'xs' ? 'px-1.5 py-[1px] text-[7px]' : 'px-2 py-0.5 text-[8.5px]'
    } ${className}`}
    style={{ textShadow: '0 1px 2px rgba(0,0,0,0.85)' }}
  >
    <span className="pointer-events-none absolute inset-y-0 w-5 bg-gradient-to-r from-transparent via-white/45 to-transparent animate-video-sheen" />
    <span className="relative z-10 leading-none">👑</span>
    <span className="relative z-10 leading-none">OFFICIAL</span>
  </span>
);

/* Official Guide Tag */
export const GuideIdTag: React.FC<{ size?: 'xs' | 'sm'; className?: string }> = ({
  size = 'xs',
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 border border-emerald-200/85 font-display font-black uppercase text-white shadow-sm whitespace-nowrap shrink-0 ${
      size === 'xs' ? 'px-1.5 py-[1px] text-[7px]' : 'px-2 py-0.5 text-[8.5px]'
    } ${className}`}
  >
    <span>🧭</span>
    <span>GUIDE</span>
  </span>
);

/* Centered Dragon / Lion Winged VIP Banner with 100% Transparent Avatar Aperture */
export const VipWingedBannerPreview: React.FC<{
  vipLevel: number;
  src?: string;
  name?: string | null;
  className?: string;
}> = ({ vipLevel, src, name, className = '' }) => {
  const bannerUrl = getVipWingBannerAsset(vipLevel);
  const clamped = Math.min(7, Math.max(1, Math.trunc(vipLevel || 1)));

  return (
    <div className={`relative w-full max-w-[330px] mx-auto aspect-[700/268] flex items-center justify-center select-none ${className}`}>
      {/* Centered User DP inside the transparent circular aperture (aligned at 50%, 47%) */}
      <div
        className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full overflow-hidden z-10 ring-2 ring-amber-300/60"
        style={{ top: '47%', width: '16.5%', aspectRatio: '1 / 1' }}
      >
        <UserAvatar src={src} name={name} className="w-full h-full" />
      </div>

      {/* Transparent Dragon/Lion Winged VIP Decoration Overlay */}
      <img
        src={bannerUrl}
        alt={`VIP ${clamped} Winged Crest`}
        className="relative z-20 w-full h-full object-contain pointer-events-none drop-shadow-[0_6px_18px_rgba(0,0,0,0.6)]"
      />
    </div>
  );
};

/* Luxury Golden 3D Metallic Plate for Custom 4-Digit VIP IDs */
export const isCustomGoldenUid = (uid?: string | null, isCustomUid?: boolean): boolean => {
  if (isCustomUid) return true;
  const clean = String(uid || '').trim();
  return /^\d{2,4}$/.test(clean);
};

export const formatCustomUidRemaining = (expiresAt?: number): string => {
  if (!expiresAt || expiresAt <= Date.now()) return '';
  const diffMs = expiresAt - Date.now();
  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  const hours = Math.floor((diffMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  if (days >= 1) return `${days}d ${hours}h left`;
  return `${Math.max(1, hours)}h left`;
};

const CUSTOM_UID_PLATE_IMAGE =
  '/assets/aistudio/file_00000000ce4c8211abb5fbbcd3623158_573dc42a.png';

export const CustomUidPlate: React.FC<{
  uid?: string | null;
  isCustomUid?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showPrefix?: boolean;
  className?: string;
  normalClassName?: string;
  rightSlot?: React.ReactNode;
}> = ({
  uid,
  isCustomUid,
  size = 'sm',
  showPrefix = true,
  className = '',
  normalClassName = '',
  rightSlot,
}) => {
  const cleanUid = String(uid || '').trim();
  const golden = isCustomGoldenUid(cleanUid, isCustomUid);

  if (!golden) {
    return (
      <span className={`inline-flex items-center gap-1 tabular-nums ${normalClassName} ${className}`}>
        <span>{showPrefix ? `ID: ${cleanUid}` : cleanUid}</span>
        {rightSlot}
      </span>
    );
  }

  // Exact 3:1 aspect ratio matching the 2172x724 golden crown plate, compactly sized
  const sizeSpec =
    size === 'xs'
      ? { box: 'w-[69px] h-[23px]', text: 'text-[8px] tracking-tight', offset: 'pt-[2.5px] px-[14px]' }
      : size === 'lg'
      ? { box: 'w-[144px] h-[48px]', text: 'text-[15px] tracking-[0.16em]', offset: 'pt-[5px] px-[28px]' }
      : size === 'md'
      ? { box: 'w-[96px] h-[32px]', text: 'text-[10.5px] tracking-wide', offset: 'pt-[3.5px] px-[19px]' }
      : { box: 'w-[81px] h-[27px]', text: 'text-[9px] tracking-tight', offset: 'pt-[3px] px-[16px]' };

  return (
    <span className={`inline-flex items-center gap-1 shrink-0 align-middle ${className}`}>
      <span
        className={`relative inline-flex items-center justify-center select-none shrink-0 ${sizeSpec.box}`}
        style={{
          filter:
            size === 'lg'
              ? 'drop-shadow(0 4px 10px rgba(245, 158, 11, 0.5))'
              : 'drop-shadow(0 2px 5px rgba(245, 158, 11, 0.42))',
        }}
      >
        <img
          src={CUSTOM_UID_PLATE_IMAGE}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute inset-0 w-full h-full object-contain select-none"
        />
        <span
          className={`relative z-10 font-mono font-black tabular-nums leading-none text-[#2d0c00] whitespace-nowrap ${sizeSpec.text} ${sizeSpec.offset}`}
          style={{
            textShadow: '0 1px 0 rgba(255, 250, 210, 0.92), 0 0 2px rgba(255, 240, 150, 0.55)',
          }}
        >
          {showPrefix ? `ID:${cleanUid}` : cleanUid}
        </span>
      </span>
      {rightSlot && <span className="inline-flex items-center shrink-0">{rightSlot}</span>}
    </span>
  );
};


