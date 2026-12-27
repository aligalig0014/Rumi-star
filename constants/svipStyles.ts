export interface SvipNameColorOption {
  id: string;
  label: string;
  textClass: string;
  swatchClass: string;
  borderClass: string;
}

export const SVIP_NAME_COLORS: SvipNameColorOption[] = [
  {
    id: 'default',
    label: 'Classic Pearl',
    textClass: 'text-white',
    swatchClass: 'from-slate-200 to-slate-400',
    borderClass: 'border-white/25',
  },
  {
    id: 'gold',
    label: 'Royal Gold',
    textClass: 'bg-gradient-to-r from-amber-200 via-yellow-400 to-orange-400 bg-clip-text text-transparent',
    swatchClass: 'from-amber-200 via-yellow-400 to-orange-500',
    borderClass: 'border-amber-400/60',
  },
  {
    id: 'rose',
    label: 'Crimson Rose',
    textClass: 'bg-gradient-to-r from-rose-200 via-pink-400 to-fuchsia-400 bg-clip-text text-transparent',
    swatchClass: 'from-rose-300 via-pink-500 to-fuchsia-500',
    borderClass: 'border-rose-400/60',
  },
  {
    id: 'cyan',
    label: 'Electric Cyan',
    textClass: 'bg-gradient-to-r from-cyan-200 via-sky-300 to-indigo-400 bg-clip-text text-transparent',
    swatchClass: 'from-cyan-300 via-sky-400 to-indigo-500',
    borderClass: 'border-cyan-400/60',
  },
  {
    id: 'emerald',
    label: 'Imperial Jade',
    textClass: 'bg-gradient-to-r from-emerald-200 via-teal-300 to-amber-300 bg-clip-text text-transparent',
    swatchClass: 'from-emerald-300 via-teal-400 to-amber-300',
    borderClass: 'border-emerald-400/60',
  },
  {
    id: 'amethyst',
    label: 'Royal Amethyst',
    textClass: 'bg-gradient-to-r from-fuchsia-200 via-violet-300 to-amber-200 bg-clip-text text-transparent',
    swatchClass: 'from-fuchsia-400 via-violet-500 to-amber-300',
    borderClass: 'border-fuchsia-400/60',
  },
  {
    id: 'rainbow',
    label: 'Sovereign Prism',
    textClass: 'bg-gradient-to-r from-amber-300 via-rose-400 via-fuchsia-400 to-cyan-300 bg-clip-text text-transparent',
    swatchClass: 'from-amber-300 via-fuchsia-500 to-cyan-400',
    borderClass: 'border-amber-300/70',
  },
];

export const ALLOWED_SVIP_COLOR_IDS = SVIP_NAME_COLORS.map((c) => c.id);

export function getNameColorClass(nameColor?: string, svipLevel = 0): string {
  if (svipLevel < 1) return 'text-white';
  const effectiveId = nameColor && nameColor !== '' ? nameColor : 'gold';
  const found = SVIP_NAME_COLORS.find((c) => c.id === effectiveId);
  return found ? found.textClass : SVIP_NAME_COLORS[1].textClass;
}

export function getSvipProfileCardAsset(_svipLevel: number): string | null {
  return null;
}

export const SVIP_CARD_TOP_MAP: Record<number, string> = {
  1: '/assets/svip-cards/svip_card_top_1.webp?v=2',
  2: '/assets/svip-cards/svip_card_top_2.webp?v=2',
  3: '/assets/svip-cards/svip_card_top_3.webp?v=2',
  4: '/assets/svip-cards/svip_card_top_4.webp?v=2',
  5: '/assets/svip-cards/svip_card_top_5.webp?v=2',
  6: '/assets/svip-cards/svip_card_top_6.webp?v=2',
  7: '/assets/svip-cards/svip_card_top_7.webp?v=2',
};

export function getSvipCardTopAsset(svipLevel: number): string | null {
  const lvl = Math.trunc(Number(svipLevel || 0));
  if (lvl < 1) return null;
  const clamped = Math.min(7, Math.max(1, lvl));
  return SVIP_CARD_TOP_MAP[clamped] || null;
}

export interface SvipVisualTheme {
  cardBg: string;
  cardBorder: string;
  card3dBackground: string;
  card3dShadow: string;
  innerRimColor: string;
  topCrownGlow: string;
  satinSheen: string;
  bottomPlinthGlow: string;
  frameGradient: string;
  frameShadow: string;
  entryBannerBg: string;
  entryBorder: string;
  badgeBg: string;
  mascot: string;
  title: string;
}

export function getSvipVisualTheme(svipLevel: number): SvipVisualTheme {
  // SVIP 7 — Lightning Dragon: Electric Royal Amethyst Violet + Midnight Indigo + Imperial Gold
  if (svipLevel >= 7) {
    return {
      cardBg: 'bg-gradient-to-br from-[#4c1d95] via-[#2b1063] to-[#0f0628]',
      cardBorder: 'border-violet-300/85',
      card3dBackground:
        'radial-gradient(ellipse 92% 46% at 50% -4%, rgba(216,180,254,0.44) 0%, rgba(139,92,246,0.34) 36%, rgba(46,16,101,0) 74%), radial-gradient(circle at 86% 88%, rgba(56,189,248,0.22) 0%, transparent 55%), linear-gradient(162deg, #5b21b6 0%, #37157a 36%, #1e0d4a 72%, #0e0626 100%)',
      card3dShadow:
        'inset 0 2px 1.5px rgba(243,232,255,0.68), inset 0 -14px 28px rgba(8,3,24,0.88), inset 2px 0 6px rgba(192,132,252,0.32), inset -2px 0 6px rgba(251,191,36,0.24), 0 24px 54px rgba(0,0,0,0.78), 0 0 34px rgba(168,85,247,0.46)',
      innerRimColor: 'rgba(233,213,255,0.34)',
      topCrownGlow: 'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(216,180,254,0.46) 0%, rgba(139,92,246,0.14) 55%, transparent 100%)',
      satinSheen: 'linear-gradient(128deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.03) 34%, transparent 56%)',
      bottomPlinthGlow: 'linear-gradient(0deg, rgba(124,58,237,0.26) 0%, transparent 100%)',
      frameGradient: 'from-violet-200 via-purple-400 to-sky-400',
      frameShadow: 'shadow-[0_0_28px_rgba(168,85,247,0.72)]',
      entryBannerBg: 'from-violet-600/95 via-indigo-600/95 to-sky-500/95',
      entryBorder: 'border-violet-200/90',
      badgeBg: 'from-violet-200 via-purple-400 to-sky-400',
      mascot: '🐉',
      title: 'SVIP 7 Lightning Dragon',
    };
  }
  // SVIP 6 — Rose Phoenix: Luminous Rose-Pink / Blossom Magenta + Champagne Rose-Gold
  if (svipLevel === 6) {
    return {
      cardBg: 'bg-gradient-to-br from-[#9d174d] via-[#6b103a] to-[#230414]',
      cardBorder: 'border-pink-300/85',
      card3dBackground:
        'radial-gradient(ellipse 92% 46% at 50% -4%, rgba(253,164,175,0.48) 0%, rgba(244,114,182,0.36) 36%, rgba(112,16,58,0) 74%), radial-gradient(circle at 84% 88%, rgba(253,230,138,0.2) 0%, transparent 55%), linear-gradient(162deg, #be185d 0%, #831246 36%, #4a0a29 72%, #240415 100%)',
      card3dShadow:
        'inset 0 2px 1.5px rgba(252,231,243,0.68), inset 0 -14px 28px rgba(24,3,14,0.86), inset 2px 0 6px rgba(251,113,133,0.32), inset -2px 0 6px rgba(253,224,71,0.24), 0 24px 52px rgba(0,0,0,0.76), 0 0 32px rgba(244,114,182,0.44)',
      innerRimColor: 'rgba(251,207,232,0.34)',
      topCrownGlow: 'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(251,207,232,0.44) 0%, rgba(244,114,182,0.16) 55%, transparent 100%)',
      satinSheen: 'linear-gradient(128deg, rgba(255,241,242,0.2) 0%, rgba(255,255,255,0.03) 34%, transparent 56%)',
      bottomPlinthGlow: 'linear-gradient(0deg, rgba(236,72,153,0.24) 0%, transparent 100%)',
      frameGradient: 'from-amber-200 via-rose-400 to-pink-500',
      frameShadow: 'shadow-[0_0_25px_rgba(244,63,94,0.65)]',
      entryBannerBg: 'from-rose-600/95 via-pink-600/95 to-amber-500/95',
      entryBorder: 'border-rose-200/85',
      badgeBg: 'from-amber-200 via-rose-400 to-pink-500',
      mascot: '🔥',
      title: 'SVIP 6 Royal Phoenix',
    };
  }
  // SVIP 5 — Ice Wolf: Frosty Crystal Ice-Blue + Glacial Sapphire + Silver-Gold
  if (svipLevel === 5) {
    return {
      cardBg: 'bg-gradient-to-br from-[#0c4a6e] via-[#0a2f56] to-[#051024]',
      cardBorder: 'border-sky-200/85',
      card3dBackground:
        'radial-gradient(ellipse 92% 46% at 50% -4%, rgba(186,230,253,0.48) 0%, rgba(56,189,248,0.34) 36%, rgba(12,74,110,0) 74%), radial-gradient(circle at 86% 88%, rgba(125,211,252,0.22) 0%, transparent 55%), linear-gradient(162deg, #0e5a84 0%, #0b3966 36%, #072042 72%, #041024 100%)',
      card3dShadow:
        'inset 0 2px 1.5px rgba(224,242,254,0.72), inset 0 -14px 28px rgba(3,10,24,0.86), inset 2px 0 6px rgba(125,211,252,0.34), inset -2px 0 6px rgba(254,240,138,0.22), 0 24px 52px rgba(0,0,0,0.76), 0 0 32px rgba(56,189,248,0.42)',
      innerRimColor: 'rgba(186,230,253,0.36)',
      topCrownGlow: 'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(224,242,254,0.44) 0%, rgba(56,189,248,0.16) 55%, transparent 100%)',
      satinSheen: 'linear-gradient(128deg, rgba(240,249,255,0.22) 0%, rgba(255,255,255,0.04) 34%, transparent 56%)',
      bottomPlinthGlow: 'linear-gradient(0deg, rgba(14,165,233,0.24) 0%, transparent 100%)',
      frameGradient: 'from-cyan-100 via-sky-400 to-blue-500',
      frameShadow: 'shadow-[0_0_24px_rgba(56,189,248,0.62)]',
      entryBannerBg: 'from-sky-600/95 via-blue-600/95 to-cyan-400/95',
      entryBorder: 'border-sky-200/85',
      badgeBg: 'from-cyan-100 via-sky-300 to-blue-500',
      mascot: '🐺',
      title: 'SVIP 5 Ice Wolf',
    };
  }
  // SVIP 4 — Emerald Lion: Lush Peacock Emerald Green + Deep Teal + Radiant Royal Gold
  if (svipLevel === 4) {
    return {
      cardBg: 'bg-gradient-to-br from-[#065f46] via-[#064236] to-[#031814]',
      cardBorder: 'border-emerald-300/85',
      card3dBackground:
        'radial-gradient(ellipse 92% 46% at 50% -4%, rgba(167,243,208,0.42) 0%, rgba(16,185,129,0.34) 36%, rgba(6,78,59,0) 74%), radial-gradient(circle at 86% 88%, rgba(251,191,36,0.22) 0%, transparent 55%), linear-gradient(162deg, #047857 0%, #064e3b 36%, #042c24 72%, #021714 100%)',
      card3dShadow:
        'inset 0 2px 1.5px rgba(209,250,229,0.64), inset 0 -14px 28px rgba(2,16,12,0.86), inset 2px 0 6px rgba(52,211,153,0.32), inset -2px 0 6px rgba(251,191,36,0.26), 0 24px 52px rgba(0,0,0,0.76), 0 0 32px rgba(16,185,129,0.42)',
      innerRimColor: 'rgba(167,243,208,0.34)',
      topCrownGlow: 'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(167,243,208,0.42) 0%, rgba(16,185,129,0.16) 55%, transparent 100%)',
      satinSheen: 'linear-gradient(128deg, rgba(236,253,245,0.2) 0%, rgba(255,255,255,0.03) 34%, transparent 56%)',
      bottomPlinthGlow: 'linear-gradient(0deg, rgba(16,185,129,0.24) 0%, transparent 100%)',
      frameGradient: 'from-amber-200 via-emerald-400 to-green-500',
      frameShadow: 'shadow-[0_0_24px_rgba(34,197,94,0.6)]',
      entryBannerBg: 'from-emerald-600/95 via-green-600/95 to-amber-500/95',
      entryBorder: 'border-emerald-200/80',
      badgeBg: 'from-amber-200 via-emerald-400 to-green-500',
      mascot: '🦁',
      title: 'SVIP 4 Emerald Lion',
    };
  }
  // SVIP 3 — Flame Tiger: Fiery Molten Amber-Orange + Burnished Imperial Gold + Deep Ember
  if (svipLevel === 3) {
    return {
      cardBg: 'bg-gradient-to-br from-[#9a3412] via-[#6b1e08] to-[#220703]',
      cardBorder: 'border-amber-300/85',
      card3dBackground:
        'radial-gradient(ellipse 92% 46% at 50% -4%, rgba(254,215,170,0.46) 0%, rgba(249,115,22,0.38) 36%, rgba(124,45,18,0) 74%), radial-gradient(circle at 86% 88%, rgba(251,191,36,0.22) 0%, transparent 55%), linear-gradient(162deg, #c2410c 0%, #832709 36%, #451205 72%, #220703 100%)',
      card3dShadow:
        'inset 0 2px 1.5px rgba(254,243,199,0.66), inset 0 -14px 28px rgba(20,5,2,0.86), inset 2px 0 6px rgba(251,146,60,0.34), inset -2px 0 6px rgba(251,191,36,0.28), 0 24px 52px rgba(0,0,0,0.76), 0 0 32px rgba(249,115,22,0.44)',
      innerRimColor: 'rgba(253,186,116,0.34)',
      topCrownGlow: 'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(254,215,170,0.44) 0%, rgba(249,115,22,0.16) 55%, transparent 100%)',
      satinSheen: 'linear-gradient(128deg, rgba(255,247,237,0.2) 0%, rgba(255,255,255,0.03) 34%, transparent 56%)',
      bottomPlinthGlow: 'linear-gradient(0deg, rgba(234,88,12,0.26) 0%, transparent 100%)',
      frameGradient: 'from-amber-200 via-orange-400 to-red-500',
      frameShadow: 'shadow-[0_0_22px_rgba(249,115,22,0.6)]',
      entryBannerBg: 'from-orange-600/95 via-red-600/95 to-amber-500/95',
      entryBorder: 'border-amber-200/80',
      badgeBg: 'from-amber-200 via-orange-400 to-red-500',
      mascot: '🐯',
      title: 'SVIP 3 Flame Tiger',
    };
  }
  // SVIP 2 — Sapphire Eagle: Deep Cobalt Royal Blue + Bright Gold Filigree + Sapphire Gems
  if (svipLevel === 2) {
    return {
      cardBg: 'bg-gradient-to-br from-[#1d4ed8] via-[#132c75] to-[#060e29]',
      cardBorder: 'border-sky-300/80',
      card3dBackground:
        'radial-gradient(ellipse 92% 46% at 50% -4%, rgba(147,197,253,0.45) 0%, rgba(37,99,235,0.38) 36%, rgba(23,37,84,0) 74%), radial-gradient(circle at 86% 88%, rgba(251,191,36,0.2) 0%, transparent 55%), linear-gradient(162deg, #1e40af 0%, #152b6e 36%, #0b1844 72%, #050c24 100%)',
      card3dShadow:
        'inset 0 2px 1.5px rgba(219,234,254,0.66), inset 0 -14px 28px rgba(3,8,24,0.86), inset 2px 0 6px rgba(96,165,250,0.34), inset -2px 0 6px rgba(251,191,36,0.24), 0 24px 52px rgba(0,0,0,0.76), 0 0 30px rgba(59,130,246,0.44)',
      innerRimColor: 'rgba(147,197,253,0.34)',
      topCrownGlow: 'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(191,219,254,0.42) 0%, rgba(59,130,246,0.16) 55%, transparent 100%)',
      satinSheen: 'linear-gradient(128deg, rgba(239,246,255,0.2) 0%, rgba(255,255,255,0.03) 34%, transparent 56%)',
      bottomPlinthGlow: 'linear-gradient(0deg, rgba(37,99,235,0.26) 0%, transparent 100%)',
      frameGradient: 'from-cyan-200 via-sky-400 to-blue-500',
      frameShadow: 'shadow-[0_0_20px_rgba(56,189,248,0.6)]',
      entryBannerBg: 'from-sky-600/95 via-blue-600/95 to-cyan-500/95',
      entryBorder: 'border-cyan-200/75',
      badgeBg: 'from-cyan-200 via-sky-400 to-blue-500',
      mascot: '🦅',
      title: 'SVIP 2 Sapphire Eagle',
    };
  }
  // SVIP 1 — Royal White Horse: Royal Crimson Red Velvet + Burnished Imperial Gold + Ruby Gems
  if (svipLevel === 1) {
    return {
      cardBg: 'bg-gradient-to-br from-[#88131d] via-[#540a11] to-[#1c0306]',
      cardBorder: 'border-amber-300/80',
      card3dBackground:
        'radial-gradient(ellipse 92% 46% at 50% -4%, rgba(254,240,138,0.38) 0%, rgba(220,38,38,0.4) 36%, rgba(84,10,17,0) 74%), radial-gradient(circle at 86% 88%, rgba(251,191,36,0.22) 0%, transparent 55%), linear-gradient(162deg, #991b1b 0%, #610d13 36%, #36060a 72%, #1a0305 100%)',
      card3dShadow:
        'inset 0 2px 1.5px rgba(254,243,199,0.64), inset 0 -14px 28px rgba(18,2,4,0.86), inset 2px 0 6px rgba(248,113,113,0.3), inset -2px 0 6px rgba(251,191,36,0.28), 0 24px 52px rgba(0,0,0,0.76), 0 0 30px rgba(220,38,38,0.4)',
      innerRimColor: 'rgba(253,230,138,0.34)',
      topCrownGlow: 'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(254,240,138,0.38) 0%, rgba(220,38,38,0.16) 55%, transparent 100%)',
      satinSheen: 'linear-gradient(128deg, rgba(255,251,235,0.2) 0%, rgba(255,255,255,0.03) 34%, transparent 56%)',
      bottomPlinthGlow: 'linear-gradient(0deg, rgba(185,28,28,0.26) 0%, transparent 100%)',
      frameGradient: 'from-amber-200 via-orange-400 to-red-500',
      frameShadow: 'shadow-[0_0_18px_rgba(245,158,11,0.58)]',
      entryBannerBg: 'from-amber-500/95 via-orange-600/95 to-red-700/95',
      entryBorder: 'border-amber-200/75',
      badgeBg: 'from-amber-200 via-amber-400 to-orange-500',
      mascot: '🐎',
      title: 'SVIP 1 Royal White Horse',
    };
  }
  return {
    cardBg: 'bg-gradient-to-b from-[#20113a] via-[#17092d] to-[#110524]',
    cardBorder: 'border-white/15',
    card3dBackground: '',
    card3dShadow: '',
    innerRimColor: 'rgba(255,255,255,0.12)',
    topCrownGlow: '',
    satinSheen: '',
    bottomPlinthGlow: '',
    frameGradient: 'from-white/25 to-white/10',
    frameShadow: '',
    entryBannerBg: 'from-violet-600/90 to-fuchsia-600/90',
    entryBorder: 'border-white/30',
    badgeBg: 'from-slate-300 to-slate-500',
    mascot: '🛡️',
    title: 'Standard Member',
  };
}

export function calculateSvipLevelFromPoints(points: number): number {
  if (points >= 30_000_000) return 7;
  if (points >= 20_000_000) return 6;
  if (points >= 14_000_000) return 5;
  if (points >= 8_000_000) return 4;
  if (points >= 4_000_000) return 3;
  if (points >= 2_000_000) return 2;
  if (points >= 400_000) return 1;
  return 0;
}

export function getEquippedFrameVisual(equippedFrame?: string): {
  gradient: string;
  badge?: string;
} | null {
  switch (equippedFrame) {
    case 'frame_weekly_champ_1':
      return {
        gradient: 'from-amber-200 via-yellow-400 via-orange-500 to-rose-500',
        badge: '👑 #1 Sender',
      };
    case 'frame_weekly_silver_2':
      return {
        gradient: 'from-slate-100 via-cyan-300 to-indigo-500',
        badge: '🦅 #2 Sender',
      };
    case 'frame_weekly_bronze_3':
      return {
        gradient: 'from-amber-400 via-orange-500 to-red-600',
        badge: '🔥 #3 Sender',
      };
    case 'frame_diamond_crown':
      return { gradient: 'from-amber-200 via-fuchsia-400 to-amber-500' };
    case 'frame_phoenix_flame':
      return { gradient: 'from-orange-400 via-rose-500 to-amber-300' };
    default:
      return null;
  }
}
