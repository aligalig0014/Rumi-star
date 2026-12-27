export interface RocketNozzleSpec {
  /** Horizontal center as fraction of sprite width (0..1) */
  x: number;
  /** Vertical nozzle exit rim as fraction of sprite height (0..1) */
  y: number;
  /** Nozzle exit diameter as fraction of sprite width */
  width: number;
  /** Relative thrust scale for center vs side boosters */
  power: number;
}

export interface RocketTierVisualMeta {
  tier: number;
  name: string;
  shortTheme: string;
  badge: string;
  imageUrl: string;
  aspectRatio: number; // width / height of transparent cutout PNG
  nozzles: RocketNozzleSpec[];
  flameCoreHex: string;
  flameMidHex: string;
  flameOuterHex: string;
  accentHex: string;
  glowRgba: string;
  isFinal: boolean;
}

const LV1_NOZZLES: RocketNozzleSpec[] = [
  { x: 0.395, y: 0.938, width: 0.175, power: 1.0 },
  { x: 0.605, y: 0.938, width: 0.175, power: 1.0 },
];

const LV2_NOZZLES: RocketNozzleSpec[] = [
  { x: 0.352, y: 0.965, width: 0.195, power: 1.02 },
  { x: 0.648, y: 0.965, width: 0.195, power: 1.02 },
];

const LV3_NOZZLES: RocketNozzleSpec[] = [
  { x: 0.33, y: 0.978, width: 0.155, power: 0.92 },
  { x: 0.5, y: 0.982, width: 0.17, power: 1.12 },
  { x: 0.67, y: 0.978, width: 0.155, power: 0.92 },
];

const LV4_NOZZLES: RocketNozzleSpec[] = [
  { x: 0.352, y: 0.968, width: 0.21, power: 1.08 },
  { x: 0.648, y: 0.968, width: 0.21, power: 1.08 },
];

const LV5_NOZZLES: RocketNozzleSpec[] = [
  { x: 0.376, y: 0.978, width: 0.125, power: 0.95 },
  { x: 0.5, y: 0.984, width: 0.145, power: 1.18 },
  { x: 0.624, y: 0.978, width: 0.125, power: 0.95 },
];

export const ROCKET_TIER_VISUALS: Record<number, RocketTierVisualMeta> = {
  1: {
    tier: 1,
    name: 'Emerald Striker',
    shortTheme: 'Emerald & Silver',
    badge: 'LV1',
    imageUrl: '/assets/rockets/rocket_lv1_green_silver.png',
    aspectRatio: 502 / 898,
    nozzles: LV1_NOZZLES,
    flameCoreHex: '#ffffff',
    flameMidHex: '#86efac',
    flameOuterHex: '#22c55e',
    accentHex: '#22c55e',
    glowRgba: 'rgba(34, 197, 94, 0.78)',
    isFinal: false,
  },
  2: {
    tier: 2,
    name: 'Sapphire Jet',
    shortTheme: 'Sapphire Blue & Gold',
    badge: 'LV2',
    imageUrl: '/assets/rockets/rocket_lv2_sapphire_gold.png',
    aspectRatio: 520 / 786,
    nozzles: LV2_NOZZLES,
    flameCoreHex: '#ffffff',
    flameMidHex: '#7dd3fc',
    flameOuterHex: '#0284c7',
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.85)',
    isFinal: false,
  },
  3: {
    tier: 3,
    name: 'Royal Amethyst',
    shortTheme: 'Royal Purple & Gold',
    badge: 'LV3',
    imageUrl: '/assets/rockets/rocket_lv3_purple_gold.png',
    aspectRatio: 558 / 787,
    nozzles: LV3_NOZZLES,
    flameCoreHex: '#ffffff',
    flameMidHex: '#fde047',
    flameOuterHex: '#a855f7',
    accentHex: '#a855f7',
    glowRgba: 'rgba(168, 85, 247, 0.86)',
    isFinal: false,
  },
  4: {
    tier: 4,
    name: 'Crimson Solar',
    shortTheme: 'Crimson Red & Gold',
    badge: 'LV4',
    imageUrl: '/assets/rockets/rocket_lv4_crimson_gold.png',
    aspectRatio: 580 / 785,
    nozzles: LV4_NOZZLES,
    flameCoreHex: '#ffffff',
    flameMidHex: '#fde047',
    flameOuterHex: '#ef4444',
    accentHex: '#ef4444',
    glowRgba: 'rgba(239, 68, 68, 0.9)',
    isFinal: false,
  },
  5: {
    tier: 5,
    name: 'Obsidian Sovereign',
    shortTheme: 'Black & 24K Gold',
    badge: 'LV5 FINAL',
    imageUrl: '/assets/rockets/rocket_lv5_black_gold.png',
    aspectRatio: 722 / 857,
    nozzles: LV5_NOZZLES,
    flameCoreHex: '#ffffff',
    flameMidHex: '#fef08a',
    flameOuterHex: '#f97316',
    accentHex: '#f59e0b',
    glowRgba: 'rgba(245, 158, 11, 0.94)',
    isFinal: true,
  },
};

export interface RocketFrameCatalogItem {
  id: string;
  tier: number;
  name: string;
  badgeLabel: string;
  assetUrl: string;
  rocketSpriteUrl: string;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  animationStyle: string;
  durationDays: number;
}

export interface RocketEntryCatalogItem {
  id: string;
  entryKey: string;
  tier: number;
  name: string;
  subtitle: string;
  rocketSpriteUrl: string;
  frameAssetUrl: string;
  primaryColor: string;
  secondaryColor: string;
  accentGradient: string;
  glowRgba: string;
  duration: number;
}

export const ROCKET_FRAME_CATALOG: readonly RocketFrameCatalogItem[] = [
  {
    id: 'frame_rocket_1',
    tier: 1,
    name: 'LV1 Emerald Rocket Crown',
    badgeLabel: 'LV1 ROCKET',
    assetUrl: '/assets/frames/rocket_frame_lv1.png?v=1',
    rocketSpriteUrl: '/assets/rockets/rocket_lv1_green_silver.png',
    primaryColor: '#22c55e',
    secondaryColor: '#e2e8f0',
    glowColor: 'rgba(34, 197, 94, 0.88)',
    animationStyle: 'emerald_mist',
    durationDays: 3,
  },
  {
    id: 'frame_rocket_2',
    tier: 2,
    name: 'LV2 Sapphire Jet Crown',
    badgeLabel: 'LV2 ROCKET',
    assetUrl: '/assets/frames/rocket_frame_lv2.png?v=1',
    rocketSpriteUrl: '/assets/rockets/rocket_lv2_sapphire_gold.png',
    primaryColor: '#38bdf8',
    secondaryColor: '#67e8f9',
    glowColor: 'rgba(56, 189, 248, 0.90)',
    animationStyle: 'neon_surge',
    durationDays: 5,
  },
  {
    id: 'frame_rocket_3',
    tier: 3,
    name: 'LV3 Royal Amethyst Rocket',
    badgeLabel: 'LV3 ROCKET',
    assetUrl: '/assets/frames/rocket_frame_lv3.png?v=1',
    rocketSpriteUrl: '/assets/rockets/rocket_lv3_purple_gold.png',
    primaryColor: '#c084fc',
    secondaryColor: '#f5d0fe',
    glowColor: 'rgba(168, 85, 247, 0.92)',
    animationStyle: 'royal_aura',
    durationDays: 7,
  },
  {
    id: 'frame_rocket_4',
    tier: 4,
    name: 'LV4 Crimson Solar Rocket',
    badgeLabel: 'LV4 ROCKET',
    assetUrl: '/assets/frames/rocket_frame_lv4.png?v=1',
    rocketSpriteUrl: '/assets/rockets/rocket_lv4_crimson_gold.png',
    primaryColor: '#ef4444',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(239, 68, 68, 0.94)',
    animationStyle: 'ruby_pulse',
    durationDays: 10,
  },
  {
    id: 'frame_rocket_5',
    tier: 5,
    name: 'LV5 Obsidian Gold Sovereign',
    badgeLabel: 'LV5 FINAL',
    assetUrl: '/assets/frames/rocket_frame_lv5.png?v=1',
    rocketSpriteUrl: '/assets/rockets/rocket_lv5_black_gold.png',
    primaryColor: '#fbbf24',
    secondaryColor: '#f59e0b',
    glowColor: 'rgba(251, 191, 36, 0.96)',
    animationStyle: 'dragon_legend',
    durationDays: 15,
  },
];

export const ROCKET_ENTRY_CATALOG: readonly RocketEntryCatalogItem[] = [
  {
    id: 'entry_rocket_1',
    entryKey: 'rocket:1',
    tier: 1,
    name: 'LV1 Emerald Rocket Entry',
    subtitle: 'Emerald Twin-Booster Supersonic Arrival',
    rocketSpriteUrl: '/assets/rockets/rocket_lv1_green_silver.png',
    frameAssetUrl: '/assets/frames/rocket_frame_lv1.png?v=1',
    primaryColor: '#22c55e',
    secondaryColor: '#a7f3d0',
    accentGradient: 'from-emerald-300 via-green-400 to-teal-500',
    glowRgba: 'rgba(34, 197, 94, 0.85)',
    duration: 5.5,
  },
  {
    id: 'entry_rocket_2',
    entryKey: 'rocket:2',
    tier: 2,
    name: 'LV2 Sapphire Plasma Entry',
    subtitle: 'Sapphire Blue & Gold Ion-Thruster Arrival',
    rocketSpriteUrl: '/assets/rockets/rocket_lv2_sapphire_gold.png',
    frameAssetUrl: '/assets/frames/rocket_frame_lv2.png?v=1',
    primaryColor: '#38bdf8',
    secondaryColor: '#a5f3fc',
    accentGradient: 'from-cyan-300 via-sky-400 to-blue-500',
    glowRgba: 'rgba(56, 189, 248, 0.88)',
    duration: 6,
  },
  {
    id: 'entry_rocket_3',
    entryKey: 'rocket:3',
    tier: 3,
    name: 'LV3 Amethyst Royal Entry',
    subtitle: 'Royal Purple Star-Cruiser Arrival',
    rocketSpriteUrl: '/assets/rockets/rocket_lv3_purple_gold.png',
    frameAssetUrl: '/assets/frames/rocket_frame_lv3.png?v=1',
    primaryColor: '#c084fc',
    secondaryColor: '#f0abfc',
    accentGradient: 'from-fuchsia-300 via-purple-400 to-violet-600',
    glowRgba: 'rgba(168, 85, 247, 0.90)',
    duration: 6.5,
  },
  {
    id: 'entry_rocket_4',
    entryKey: 'rocket:4',
    tier: 4,
    name: 'LV4 Crimson Solar Entry',
    subtitle: 'Crimson Red & Gold Solar Rocket Arrival',
    rocketSpriteUrl: '/assets/rockets/rocket_lv4_crimson_gold.png',
    frameAssetUrl: '/assets/frames/rocket_frame_lv4.png?v=1',
    primaryColor: '#ef4444',
    secondaryColor: '#fde047',
    accentGradient: 'from-amber-300 via-red-500 to-rose-600',
    glowRgba: 'rgba(239, 68, 68, 0.92)',
    duration: 7,
  },
  {
    id: 'entry_rocket_5',
    entryKey: 'rocket:5',
    tier: 5,
    name: 'LV5 Obsidian Sovereign Entry',
    subtitle: 'Black & 24K Gold Final Rocket Supreme Arrival',
    rocketSpriteUrl: '/assets/rockets/rocket_lv5_black_gold.png',
    frameAssetUrl: '/assets/frames/rocket_frame_lv5.png?v=1',
    primaryColor: '#fbbf24',
    secondaryColor: '#fef08a',
    accentGradient: 'from-yellow-200 via-amber-400 to-orange-600',
    glowRgba: 'rgba(251, 191, 36, 0.96)',
    duration: 7.5,
  },
];

export function normalizeRocketTier(tier: number | string | undefined | null): number {
  const num = Number(tier);
  if (!Number.isFinite(num)) return 1;
  return Math.min(5, Math.max(1, Math.trunc(num)));
}

export function getRocketTierMeta(tier: number | string | undefined | null): RocketTierVisualMeta {
  return ROCKET_TIER_VISUALS[normalizeRocketTier(tier)] || ROCKET_TIER_VISUALS[1];
}

export function getRocketTierImage(tier: number | string | undefined | null): string {
  return getRocketTierMeta(tier).imageUrl;
}

export function getRocketFrameByTier(tier: number | string | undefined | null): RocketFrameCatalogItem {
  const t = normalizeRocketTier(tier);
  return ROCKET_FRAME_CATALOG[t - 1] || ROCKET_FRAME_CATALOG[0];
}

export function getRocketEntryByTier(tier: number | string | undefined | null): RocketEntryCatalogItem {
  const t = normalizeRocketTier(tier);
  return ROCKET_ENTRY_CATALOG[t - 1] || ROCKET_ENTRY_CATALOG[0];
}

export function parseRocketEntryTier(rawId?: string | null): number | null {
  const clean = String(rawId || '').trim();
  if (!clean) return null;
  const m = /^(?:rocket:|vehicle:entry_rocket_|entry_rocket_)([1-5])$/i.exec(clean);
  if (!m) return null;
  return Number(m[1]);
}

export function parseRocketFrameTier(rawId?: string | null): number | null {
  const clean = String(rawId || '').trim();
  if (!clean) return null;
  const m = /^frame_rocket_([1-5])$/i.exec(clean);
  if (!m) return null;
  return Number(m[1]);
}

