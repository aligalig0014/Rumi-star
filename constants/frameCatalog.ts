import { useEffect, useState } from 'react';
import { SvipFrameAsset } from '../types';

export const FRAME_ANIMATION_STYLES = [
  { id: 'crown_glow', label: 'Golden Crown Glow' },
  { id: 'diamond_spin', label: 'Silver Diamond Orbit' },
  { id: 'royal_aura', label: 'Royal Purple Aura' },
  { id: 'ruby_pulse', label: 'Ruby Red Flare' },
  { id: 'neon_surge', label: 'Neon Blue Electric' },
  { id: 'emerald_mist', label: 'Emerald Crystal Shine' },
  { id: 'rose_shimmer', label: 'Rose Gold Shimmer' },
  { id: 'dragon_legend', label: 'Legendary Dragon 3D' },
] as const;

export const SVIP_FRAME_ASSET_MAP: Record<number, string> = {
  1: '/assets/frames/svip_1_horse.webp?v=4',
  2: '/assets/frames/svip_2_eagle.webp?v=4',
  3: '/assets/frames/svip_3_tiger.webp?v=4',
  4: '/assets/frames/svip_4_lion.webp?v=4',
  5: '/assets/frames/svip_5_wolf.webp?v=4',
  6: '/assets/frames/svip_6_phoenix.webp?v=4',
  7: '/assets/frames/svip_7_dragon.webp?v=4',
};

export function getSvipFrameAssetUrl(level: number): string {
  const clamped = Math.min(7, Math.max(1, Math.trunc(level || 1)));
  return SVIP_FRAME_ASSET_MAP[clamped] || SVIP_FRAME_ASSET_MAP[1];
}

export const DEFAULT_SVIP_FRAMES: SvipFrameAsset[] = [
  {
    id: 'svip_frame_1',
    name: 'Royal White Horse',
    svipLevel: 1,
    assetUrl: SVIP_FRAME_ASSET_MAP[1],
    primaryColor: '#fbbf24',
    glowColor: 'rgba(251, 191, 36, 0.80)',
    animationStyle: 'crown_glow',
    isEnabled: true,
    sortOrder: 1,
  },
  {
    id: 'svip_frame_2',
    name: 'Sapphire Eagle',
    svipLevel: 2,
    assetUrl: SVIP_FRAME_ASSET_MAP[2],
    primaryColor: '#38bdf8',
    glowColor: 'rgba(56, 189, 248, 0.84)',
    animationStyle: 'diamond_spin',
    isEnabled: true,
    sortOrder: 2,
  },
  {
    id: 'svip_frame_3',
    name: 'Flame Tiger',
    svipLevel: 3,
    assetUrl: SVIP_FRAME_ASSET_MAP[3],
    primaryColor: '#f97316',
    glowColor: 'rgba(249, 115, 22, 0.84)',
    animationStyle: 'ruby_pulse',
    isEnabled: true,
    sortOrder: 3,
  },
  {
    id: 'svip_frame_4',
    name: 'Emerald Lion',
    svipLevel: 4,
    assetUrl: SVIP_FRAME_ASSET_MAP[4],
    primaryColor: '#22c55e',
    glowColor: 'rgba(34, 197, 94, 0.84)',
    animationStyle: 'emerald_mist',
    isEnabled: true,
    sortOrder: 4,
  },
  {
    id: 'svip_frame_5',
    name: 'Ice Wolf',
    svipLevel: 5,
    assetUrl: SVIP_FRAME_ASSET_MAP[5],
    primaryColor: '#38bdf8',
    glowColor: 'rgba(56, 189, 248, 0.86)',
    animationStyle: 'neon_surge',
    isEnabled: true,
    sortOrder: 5,
  },
  {
    id: 'svip_frame_6',
    name: 'Royal Phoenix',
    svipLevel: 6,
    assetUrl: SVIP_FRAME_ASSET_MAP[6],
    primaryColor: '#f43f5e',
    glowColor: 'rgba(244, 63, 94, 0.86)',
    animationStyle: 'rose_shimmer',
    isEnabled: true,
    sortOrder: 6,
  },
  {
    id: 'svip_frame_7',
    name: 'Lightning Dragon',
    svipLevel: 7,
    assetUrl: SVIP_FRAME_ASSET_MAP[7],
    primaryColor: '#a855f7',
    glowColor: 'rgba(168, 85, 247, 0.90)',
    animationStyle: 'dragon_legend',
    isEnabled: true,
    sortOrder: 7,
  },
];

let liveCatalog: SvipFrameAsset[] = [...DEFAULT_SVIP_FRAMES];
const listeners = new Set<() => void>();

export function getCatalogFrames(): SvipFrameAsset[] {
  return liveCatalog;
}

export function setCatalogFrames(next: SvipFrameAsset[]) {
  if (!Array.isArray(next) || next.length === 0) return;
  liveCatalog = next.map((f) => ({
    ...f,
    svipLevel: Number(f.svipLevel || 1),
    isEnabled: Boolean(f.isEnabled),
    sortOrder: Number(f.sortOrder || 0),
  }));
  listeners.forEach((cb) => cb());
}

export function useFrameCatalog(): SvipFrameAsset[] {
  const [frames, setFrames] = useState<SvipFrameAsset[]>(liveCatalog);
  useEffect(() => {
    const sync = () => setFrames(liveCatalog);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return frames;
}

export interface ResolvedFrameSpec {
  id: string;
  name: string;
  badgeLabel: string;
  svipLevel: number;
  assetUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  animationStyle: string;
  isDragon: boolean;
}

const STORE_FRAME_SPECS: Record<string, Omit<ResolvedFrameSpec, 'id' | 'assetUrl'> & { assetUrl?: string }> = {
  frame_christmas_santa_stars: {
    name: 'Christmas Santa Stars',
    badgeLabel: 'XMAS STAR',
    svipLevel: 6,
    assetUrl: '/assets/frames/christmas_santa_stars.webp?v=1',
    primaryColor: '#ef4444',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(251, 191, 36, 0.85)',
    animationStyle: 'crown_glow',
    isDragon: false,
  },
  frame_christmas_holly_wreath: {
    name: 'Christmas Holly Wreath',
    badgeLabel: 'XMAS ROYAL',
    svipLevel: 7,
    assetUrl: '/assets/frames/christmas_holly_wreath.webp?v=1',
    primaryColor: '#dc2626',
    secondaryColor: '#22c55e',
    glowColor: 'rgba(239, 68, 68, 0.85)',
    animationStyle: 'ruby_pulse',
    isDragon: false,
  },
  frame_first_recharge_royal: {
    name: 'First Recharge Royal Crown',
    badgeLabel: 'FIRST RECHARGE',
    svipLevel: 5,
    assetUrl: '/assets/frames/first_recharge_royal.webp?v=1',
    primaryColor: '#3b82f6',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(59, 130, 246, 0.85)',
    animationStyle: 'diamond_spin',
    isDragon: false,
  },
  frame_celestial_gold: {
    name: 'Celestial Gold Wings',
    badgeLabel: 'CELESTIAL',
    svipLevel: 4,
    assetUrl: '/assets/frames/store_frame_1.webp',
    primaryColor: '#fbbf24',
    secondaryColor: '#c084fc',
    glowColor: 'rgba(251, 191, 36, 0.85)',
    animationStyle: 'crown_glow',
    isDragon: false,
  },
  frame_imperial_sapphire: {
    name: 'Imperial Sapphire Crown',
    badgeLabel: 'SAPPHIRE',
    svipLevel: 5,
    assetUrl: '/assets/frames/store_frame_2.webp',
    primaryColor: '#38bdf8',
    secondaryColor: '#818cf8',
    glowColor: 'rgba(56, 189, 248, 0.85)',
    animationStyle: 'diamond_spin',
    isDragon: false,
  },
  frame_golden_phoenix: {
    name: 'Golden Phoenix Crest',
    badgeLabel: 'PHOENIX',
    svipLevel: 6,
    assetUrl: '/assets/frames/store_frame_3.webp',
    primaryColor: '#f59e0b',
    secondaryColor: '#38bdf8',
    glowColor: 'rgba(245, 158, 11, 0.85)',
    animationStyle: 'ruby_pulse',
    isDragon: true,
  },
  frame_cobalt_sovereign: {
    name: 'Cobalt Sovereign Wings',
    badgeLabel: 'SOVEREIGN',
    svipLevel: 5,
    assetUrl: '/assets/frames/store_frame_4.webp',
    primaryColor: '#3b82f6',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(59, 130, 246, 0.85)',
    animationStyle: 'neon_surge',
    isDragon: false,
  },
  frame_aureate_wings: {
    name: 'Royal Aureate Wings',
    badgeLabel: 'AUREATE',
    svipLevel: 7,
    assetUrl: '/assets/frames/store_frame_5.webp',
    primaryColor: '#fde047',
    secondaryColor: '#ea580c',
    glowColor: 'rgba(250, 204, 21, 0.88)',
    animationStyle: 'crown_glow',
    isDragon: false,
  },
  frame_amethyst_plum: {
    name: 'Amethyst Imperial Crest',
    badgeLabel: 'AMETHYST',
    svipLevel: 6,
    assetUrl: '/assets/frames/store_frame_6.webp',
    primaryColor: '#c084fc',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(192, 132, 252, 0.85)',
    animationStyle: 'royal_aura',
    isDragon: false,
  },
  frame_crimson_fortune: {
    name: 'Crimson Fortune Gem',
    badgeLabel: 'CRIMSON',
    svipLevel: 7,
    assetUrl: '/assets/frames/store_frame_7.webp',
    primaryColor: '#fb7185',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(244, 63, 94, 0.88)',
    animationStyle: 'ruby_pulse',
    isDragon: false,
  },
  frame_lunar_blossom: {
    name: 'Silver Lunar Blossom',
    badgeLabel: 'LUNAR',
    svipLevel: 7,
    assetUrl: '/assets/frames/store_frame_8.webp',
    primaryColor: '#f472b6',
    secondaryColor: '#e2e8f0',
    glowColor: 'rgba(244, 114, 182, 0.88)',
    animationStyle: 'rose_shimmer',
    isDragon: true,
  },
  frame_ruby_wings: {
    name: 'Ruby Winged Emperor',
    badgeLabel: 'RUBY KING',
    svipLevel: 6,
    assetUrl: '/assets/frames/store_frame_ruby_wings.png',
    primaryColor: '#ef4444',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(239, 68, 68, 0.88)',
    animationStyle: 'ruby_pulse',
    isDragon: false,
  },
  frame_rumi_star_crown: {
    name: 'RUMI STAR Royal Crown',
    badgeLabel: 'RUMI STAR',
    svipLevel: 7,
    assetUrl: '/assets/frames/store_frame_rumi_crown.png',
    primaryColor: '#a855f7',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(168, 85, 247, 0.9)',
    animationStyle: 'crown_glow',
    isDragon: false,
  },
  frame_rumi_star_tiger: {
    name: 'RUMI STAR Tiger King',
    badgeLabel: 'TIGER KING',
    svipLevel: 7,
    assetUrl: '/assets/frames/store_frame_rumi_tiger.png',
    primaryColor: '#f59e0b',
    secondaryColor: '#a855f7',
    glowColor: 'rgba(245, 158, 11, 0.92)',
    animationStyle: 'dragon_legend',
    isDragon: true,
  },
  frame_weekly_champ_1: {
    name: 'Event Leader Frame',
    badgeLabel: 'EVENT LEADER',
    svipLevel: 7,
    assetUrl: '/assets/frames/event_leader_top1.webp?v=2',
    primaryColor: '#fbbf24',
    secondaryColor: '#f43f5e',
    glowColor: 'rgba(251, 191, 36, 0.90)',
    animationStyle: 'dragon_legend',
    isDragon: true,
  },
  asset_frame_event_leader: {
    name: 'Event Leader Frame',
    badgeLabel: 'EVENT LEADER',
    svipLevel: 7,
    assetUrl: '/assets/frames/event_leader_top1.webp?v=2',
    primaryColor: '#fbbf24',
    secondaryColor: '#f43f5e',
    glowColor: 'rgba(251, 191, 36, 0.90)',
    animationStyle: 'dragon_legend',
    isDragon: true,
  },
  frame_weekly_silver_2: {
    name: 'Celestial Phoenix Frame',
    badgeLabel: '#2 LEGEND',
    svipLevel: 6,
    assetUrl: '/assets/frames/store_frame_2.webp',
    primaryColor: '#38bdf8',
    secondaryColor: '#818cf8',
    glowColor: 'rgba(56, 189, 248, 0.8)',
    animationStyle: 'neon_surge',
    isDragon: false,
  },
  frame_weekly_bronze_3: {
    name: 'Imperial Flame Frame',
    badgeLabel: '#3 ELITE',
    svipLevel: 4,
    assetUrl: '/assets/frames/store_frame_3.webp',
    primaryColor: '#fb923c',
    secondaryColor: '#e11d48',
    glowColor: 'rgba(251, 146, 60, 0.8)',
    animationStyle: 'ruby_pulse',
    isDragon: false,
  },
  asset_frame_gold: {
    name: 'Royal Sovereign Crown Frame',
    badgeLabel: 'ROYAL',
    svipLevel: 7,
    assetUrl: SVIP_FRAME_ASSET_MAP[7],
    primaryColor: '#fbbf24',
    secondaryColor: '#f59e0b',
    glowColor: 'rgba(251, 191, 36, 0.88)',
    animationStyle: 'dragon_legend',
    isDragon: true,
  },
  asset_frame_emerald: {
    name: 'Emerald Champion Frame',
    badgeLabel: 'EMERALD',
    svipLevel: 5,
    assetUrl: SVIP_FRAME_ASSET_MAP[5],
    primaryColor: '#10b981',
    secondaryColor: '#34d399',
    glowColor: 'rgba(16, 185, 129, 0.84)',
    animationStyle: 'emerald_mist',
    isDragon: false,
  },
  asset_frame_ruby: {
    name: 'Crimson Tiger Frame',
    badgeLabel: 'CRIMSON',
    svipLevel: 4,
    assetUrl: SVIP_FRAME_ASSET_MAP[4],
    primaryColor: '#f97316',
    secondaryColor: '#fb7185',
    glowColor: 'rgba(249, 115, 22, 0.84)',
    animationStyle: 'ruby_pulse',
    isDragon: false,
  },
  asset_frame_diamond: {
    name: 'Celestial Diamond Frame',
    badgeLabel: 'DIAMOND',
    svipLevel: 2,
    assetUrl: SVIP_FRAME_ASSET_MAP[2],
    primaryColor: '#38bdf8',
    secondaryColor: '#e2e8f0',
    glowColor: 'rgba(56, 189, 248, 0.82)',
    animationStyle: 'diamond_spin',
    isDragon: false,
  },
  frame_diamond_crown: {
    name: 'Diamond Crown',
    badgeLabel: 'CROWN',
    svipLevel: 2,
    primaryColor: '#f472b6',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(244, 114, 182, 0.78)',
    animationStyle: 'diamond_spin',
    isDragon: false,
  },
  frame_phoenix_flame: {
    name: 'Phoenix Flame',
    badgeLabel: 'PHOENIX',
    svipLevel: 4,
    primaryColor: '#fb7185',
    secondaryColor: '#f59e0b',
    glowColor: 'rgba(251, 113, 133, 0.78)',
    animationStyle: 'ruby_pulse',
    isDragon: false,
  },
  frame_checkin_d3: {
    name: 'Emerald Crown Laurel (D3)',
    badgeLabel: 'DAY 3 REWARD',
    svipLevel: 1,
    assetUrl: '/assets/aistudio/file_00000000f918821090921e4862ea9fbc_7435fe2b.png',
    primaryColor: '#22c55e',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(34, 197, 94, 0.85)',
    animationStyle: 'emerald_mist',
    isDragon: false,
  },
  frame_checkin_d7: {
    name: 'Sapphire Royal Crown (D7)',
    badgeLabel: 'DAY 7 REWARD',
    svipLevel: 2,
    assetUrl: '/assets/aistudio/file_00000000c6b08210a1e3a096c45e7791_bed2ad8c.png',
    primaryColor: '#38bdf8',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(56, 189, 248, 0.88)',
    animationStyle: 'diamond_spin',
    isDragon: false,
  },
  frame_rocket_1: {
    name: 'LV1 Emerald Rocket Crown',
    badgeLabel: 'LV1 ROCKET',
    svipLevel: 1,
    assetUrl: '/assets/frames/rocket_frame_lv1.png?v=1',
    primaryColor: '#22c55e',
    secondaryColor: '#e2e8f0',
    glowColor: 'rgba(34, 197, 94, 0.90)',
    animationStyle: 'emerald_mist',
    isDragon: false,
  },
  frame_rocket_2: {
    name: 'LV2 Sapphire Jet Crown',
    badgeLabel: 'LV2 ROCKET',
    svipLevel: 2,
    assetUrl: '/assets/frames/rocket_frame_lv2.png?v=1',
    primaryColor: '#38bdf8',
    secondaryColor: '#67e8f9',
    glowColor: 'rgba(56, 189, 248, 0.92)',
    animationStyle: 'neon_surge',
    isDragon: false,
  },
  frame_rocket_3: {
    name: 'LV3 Royal Amethyst Rocket',
    badgeLabel: 'LV3 ROCKET',
    svipLevel: 3,
    assetUrl: '/assets/frames/rocket_frame_lv3.png?v=1',
    primaryColor: '#c084fc',
    secondaryColor: '#f5d0fe',
    glowColor: 'rgba(168, 85, 247, 0.94)',
    animationStyle: 'royal_aura',
    isDragon: false,
  },
  frame_rocket_4: {
    name: 'LV4 Crimson Solar Rocket',
    badgeLabel: 'LV4 ROCKET',
    svipLevel: 4,
    assetUrl: '/assets/frames/rocket_frame_lv4.png?v=1',
    primaryColor: '#f97316',
    secondaryColor: '#ef4444',
    glowColor: 'rgba(249, 115, 22, 0.94)',
    animationStyle: 'ruby_pulse',
    isDragon: true,
  },
  frame_rocket_5: {
    name: 'LV5 Obsidian Gold Sovereign',
    badgeLabel: 'LV5 FINAL',
    svipLevel: 5,
    assetUrl: '/assets/frames/rocket_frame_lv5.png?v=1',
    primaryColor: '#fbbf24',
    secondaryColor: '#f59e0b',
    glowColor: 'rgba(251, 191, 36, 0.96)',
    animationStyle: 'dragon_legend',
    isDragon: true,
  },
};

export const ROCKET_FRAME_IDS = [
  'frame_rocket_1',
  'frame_rocket_2',
  'frame_rocket_3',
  'frame_rocket_4',
  'frame_rocket_5',
] as const;

export const DAILY_CHECKIN_D3_FRAME_ID = 'frame_checkin_d3';
export const DAILY_CHECKIN_D7_FRAME_ID = 'frame_checkin_d7';
export const DAILY_CHECKIN_FRAME_MAP: Record<number, { id: string; name: string; assetUrl: string; durationDays: number }> = {
  3: {
    id: DAILY_CHECKIN_D3_FRAME_ID,
    name: 'Emerald Crown Laurel',
    assetUrl: '/assets/aistudio/file_00000000f918821090921e4862ea9fbc_7435fe2b.png',
    durationDays: 7,
  },
  7: {
    id: DAILY_CHECKIN_D7_FRAME_ID,
    name: 'Sapphire Royal Crown',
    assetUrl: '/assets/aistudio/file_00000000c6b08210a1e3a096c45e7791_bed2ad8c.png',
    durationDays: 14,
  },
};

export interface StoreEntryMediaMeta {
  id: string;
  entryName: string;
  subtitle: string;
  imageUrl: string;
  videoUrl: string;
  soundUrl: string;
  duration: number;
  soundVolume: number;
}

export const STORE_ENTRY_MEDIA: Record<string, StoreEntryMediaMeta> = {
  vehicle_store_mustang: {
    id: 'vehicle_store_mustang',
    entryName: 'Cyber Mustang Ride',
    subtitle: 'Full-screen Neon Supercar Arrival',
    imageUrl: '/assets/vip-entries/store_entry_1.webp',
    videoUrl: '/assets/aistudio/VID-20261204-WA0077_06f62db1.mp4',
    soundUrl: '',
    duration: 8,
    soundVolume: 0.9,
  },
  vehicle_store_dragon: {
    id: 'vehicle_store_dragon',
    entryName: 'Lava Dragon Arrival',
    subtitle: 'Full-screen Inferno Dragon Flight',
    imageUrl: '/assets/vip-entries/store_entry_2.webp',
    videoUrl: '/assets/aistudio/VID-20261204-WA0075_1d12c950.mp4',
    soundUrl: '',
    duration: 8,
    soundVolume: 0.9,
  },
  vehicle_store_tank: {
    id: 'vehicle_store_tank',
    entryName: 'Imperial Gold Mech Ride',
    subtitle: 'Full-screen Sovereign Titan Arrival',
    imageUrl: '/assets/vip-entries/store_entry_3.webp',
    videoUrl: '/assets/vip-entries/store_entry_3.mp4',
    soundUrl: '',
    duration: 8,
    soundVolume: 0.9,
  },
  vehicle_store_blue_dragon: {
    id: 'vehicle_store_blue_dragon',
    entryName: 'Blue Lightning Dragon',
    subtitle: 'Full-screen Electric Thunder Dragon Entry',
    imageUrl: '/assets/aistudio/IMG-20261204-WA3664_7b13a5d1.webp',
    videoUrl: '/assets/aistudio/gemini_generated_video_d3460204_1529316a.mp4',
    soundUrl: '',
    duration: 8,
    soundVolume: 0.9,
  },
  vehicle_store_porsche: {
    id: 'vehicle_store_porsche',
    entryName: 'Velvet Porsche GT3 RS',
    subtitle: 'Full-screen Luxury Sports Car Arrival',
    imageUrl: '/assets/vip-entries/vip_2_car.webp',
    videoUrl: '/assets/aistudio/VID-20261204-WA0102_6d13d0e5.mp4',
    soundUrl: '',
    duration: 7,
    soundVolume: 0.9,
  },
  vehicle_store_superbike: {
    id: 'vehicle_store_superbike',
    entryName: 'Red Superbike Entry',
    subtitle: 'Full-screen Turbo Superbike Arrival',
    imageUrl: '/assets/vip-entries/store_entry_1.webp',
    videoUrl: '/assets/aistudio/986829027_1796328984708852_8a9b3622.mp4',
    soundUrl: '',
    duration: 7,
    soundVolume: 0.9,
  },
  vehicle_store_palace: {
    id: 'vehicle_store_palace',
    entryName: 'Magic Lamp Sky Palace',
    subtitle: 'Full-screen Royal Flying Palace Entry',
    imageUrl: '/assets/aistudio/IMG-20261204-WA4898_fb0654f2.webp',
    videoUrl: '/assets/aistudio/VID-20261204-WA0100_1f3bf25f.mp4',
    soundUrl: '',
    duration: 8,
    soundVolume: 0.9,
  },
  vehicle_store_whale: {
    id: 'vehicle_store_whale',
    entryName: 'Cosmic Galaxy Whale',
    subtitle: 'Full-screen Celestial Whale Arrival',
    imageUrl: '/assets/aistudio/IMG-20261204-WA2848_47bec1b2.webp',
    videoUrl: '/assets/aistudio/323924157_1796327352519788_31b79412.mp4',
    soundUrl: '',
    duration: 8,
    soundVolume: 0.9,
  },
  vehicle_store_pakflag: {
    id: 'vehicle_store_pakflag',
    entryName: 'Pakistan Pride Entry',
    subtitle: 'Full-screen Green Crescent Flag Arrival',
    imageUrl: '/assets/aistudio/IMG-20261204-WA4853_f2ffedd8.webp',
    videoUrl: '/assets/aistudio/1036585657_1796328196654116_fd015b5c.mp4',
    soundUrl: '',
    duration: 7,
    soundVolume: 0.9,
  },
};

export const SUPER_ADMIN_FRAME_ID = 'super_admin_frame';
export const OFFICIAL_FRAME_ID = 'official_frame';
export const CS_FRAME_ID = 'cs_frame';
export const GUIDE_FRAME_ID = 'guide_frame';
export const COIN_SELLER_FRAME_ID = 'coin_seller_frame';
export const SPECIAL_ROLE_FRAME_IDS = [
  SUPER_ADMIN_FRAME_ID,
  OFFICIAL_FRAME_ID,
  CS_FRAME_ID,
  GUIDE_FRAME_ID,
  COIN_SELLER_FRAME_ID,
] as const;

export function getVipWingBannerAsset(svipLevel: number): string {
  const clamped = Math.min(7, Math.max(1, Math.trunc(svipLevel || 1)));
  return `/assets/vip-frames/vip_frame_${clamped}.png`;
}

export function getVipEmblemAsset(svipLevel: number): { url: string; kind: 'lion' | 'dragon'; title: string } {
  const clamped = Math.min(7, Math.max(1, Math.trunc(svipLevel || 1)));
  const dragonMap: Record<number, { url: string; kind: 'lion' | 'dragon'; title: string }> = {
    1: { url: '/assets/lions/lion_vip_1.png', kind: 'lion', title: 'Golden Imperial Crest' },
    2: { url: '/assets/dragons/dragon_vip_2.png', kind: 'dragon', title: 'Sapphire Crystal Crest' },
    3: { url: '/assets/lions/lion_vip_4.png', kind: 'lion', title: 'Royal Purple Lion' },
    4: { url: '/assets/lions/lion_vip_5.png', kind: 'lion', title: 'Crimson Fire Tiger' },
    5: { url: '/assets/dragons/dragon_vip_3.png', kind: 'dragon', title: 'Emerald Jade Dragon' },
    6: { url: '/assets/dragons/dragon_vip_6.png', kind: 'dragon', title: 'Royal Phoenix Eagle' },
    7: { url: '/assets/lions/lion_vip_7.png', kind: 'lion', title: 'Imperial Diamond Sovereign' },
  };
  return dragonMap[clamped];
}

export const SUPER_ADMIN_FRAME_SPEC: ResolvedFrameSpec = {
  id: SUPER_ADMIN_FRAME_ID,
  name: 'Super Admin Royal',
  badgeLabel: 'SUPER ADMIN',
  svipLevel: 9,
  assetUrl: '/assets/frames/super_admin_royal_v3.gif?v=4',
  primaryColor: '#fbbf24',
  secondaryColor: '#f59e0b',
  glowColor: 'rgba(251, 191, 36, 0.92)',
  animationStyle: 'royal_aura',
  isDragon: false,
};

export const OFFICIAL_FRAME_SPEC: ResolvedFrameSpec = {
  id: OFFICIAL_FRAME_ID,
  name: 'Official Royal Winged',
  badgeLabel: 'OFFICIAL',
  svipLevel: 10,
  assetUrl: '/assets/frames/official_royal.webp?v=2',
  primaryColor: '#fbbf24',
  secondaryColor: '#a855f7',
  glowColor: 'rgba(251, 191, 36, 0.92)',
  animationStyle: 'crown_glow',
  isDragon: false,
};

export const CS_FRAME_SPEC: ResolvedFrameSpec = {
  id: CS_FRAME_ID,
  name: 'CS Support Shield',
  badgeLabel: 'CS SUPPORT',
  svipLevel: 11,
  assetUrl: '/assets/frames/store_frame_4.webp',
  primaryColor: '#22d3ee',
  secondaryColor: '#3b82f6',
  glowColor: 'rgba(34, 211, 238, 0.88)',
  animationStyle: 'neon_surge',
  isDragon: false,
};

export const GUIDE_FRAME_SPEC: ResolvedFrameSpec = {
  id: GUIDE_FRAME_ID,
  name: 'Official Guide Crest',
  badgeLabel: 'GUIDE',
  svipLevel: 12,
  assetUrl: '/assets/frames/store_frame_5.webp',
  primaryColor: '#10b981',
  secondaryColor: '#fbbf24',
  glowColor: 'rgba(16, 185, 129, 0.88)',
  animationStyle: 'emerald_mist',
  isDragon: false,
};

export const COIN_SELLER_FRAME_SPEC: ResolvedFrameSpec = {
  id: COIN_SELLER_FRAME_ID,
  name: 'Coin Seller Royal Winged',
  badgeLabel: 'COIN SELLER',
  svipLevel: 13,
  assetUrl: '/assets/frames/coin_seller_saller.webp?v=2',
  primaryColor: '#fbbf24',
  secondaryColor: '#ec4899',
  glowColor: 'rgba(244, 114, 182, 0.92)',
  animationStyle: 'crown_glow',
  isDragon: false,
};

const SPECIAL_ROLE_FRAME_MAP: Record<string, ResolvedFrameSpec> = {
  [SUPER_ADMIN_FRAME_ID]: SUPER_ADMIN_FRAME_SPEC,
  [OFFICIAL_FRAME_ID]: OFFICIAL_FRAME_SPEC,
  [CS_FRAME_ID]: CS_FRAME_SPEC,
  [GUIDE_FRAME_ID]: GUIDE_FRAME_SPEC,
  [COIN_SELLER_FRAME_ID]: COIN_SELLER_FRAME_SPEC,
  asset_frame_official: OFFICIAL_FRAME_SPEC,
  asset_frame_cs: CS_FRAME_SPEC,
  asset_frame_guide: GUIDE_FRAME_SPEC,
  asset_frame_coin_seller: COIN_SELLER_FRAME_SPEC,
};

export function resolveActiveFrame(
  opts: {
    svipLevel?: number;
    vipLevel?: number;
    equippedFrame?: string;
    selectedFrameId?: string;
    frameEquipped?: boolean;
  },
  catalog: SvipFrameAsset[] = liveCatalog
): ResolvedFrameSpec | null {
  const { svipLevel = 0, vipLevel = 0, equippedFrame = '', selectedFrameId = '', frameEquipped } = opts;

  // Explicit "Remove Frame" hides frame everywhere across all 12 screens
  if (frameEquipped === false) {
    return null;
  }

  const candidateId = String(selectedFrameId || equippedFrame || '').trim();

  // 0. Exclusive Role-assigned animated frames (Super Admin / Official / CS / Guide)
  const specialBase = SPECIAL_ROLE_FRAME_MAP[candidateId];
  if (specialBase) {
    const match = catalog.find((f) => f.id === specialBase.id);
    if (match && !match.isEnabled) return null;
    return {
      ...specialBase,
      name: match?.name || specialBase.name,
      assetUrl: match?.assetUrl || specialBase.assetUrl,
      primaryColor: match?.primaryColor || specialBase.primaryColor,
      glowColor: match?.glowColor || specialBase.glowColor,
    };
  }

  // 1. Direct match in catalog (SVIP 1-7 or Admin-uploaded custom frames)
  if (candidateId) {
    const normalizedCandidateId = candidateId === 'svip_frame_8' ? 'svip_frame_7' : candidateId;
    const match = catalog.find((f) => f.id === normalizedCandidateId && f.isEnabled);
    if (match) {
      return {
        id: match.id,
        name: match.name,
        badgeLabel: match.svipLevel >= 1 && match.svipLevel <= 7 ? `SVIP ${match.svipLevel}` : match.name.slice(0, 10).toUpperCase(),
        svipLevel: match.svipLevel,
        assetUrl: match.assetUrl || getSvipFrameAssetUrl(match.svipLevel),
        primaryColor: match.primaryColor,
        secondaryColor: match.primaryColor,
        glowColor: match.glowColor,
        animationStyle: match.animationStyle,
        isDragon: match.animationStyle === 'dragon_legend' || match.svipLevel === 7,
      };
    }

    // 1b. Built-in SVIP 1-7 direct fallback if live catalog hasn't hydrated yet
    const svipDirectMatch = /^svip_frame_([1-7])$/.exec(normalizedCandidateId);
    if (svipDirectMatch) {
      const lvl = Number(svipDirectMatch[1]);
      const def = DEFAULT_SVIP_FRAMES.find((f) => f.svipLevel === lvl) || DEFAULT_SVIP_FRAMES[0];
      return {
        id: def.id,
        name: def.name,
        badgeLabel: `SVIP ${def.svipLevel}`,
        svipLevel: def.svipLevel,
        assetUrl: def.assetUrl || getSvipFrameAssetUrl(def.svipLevel),
        primaryColor: def.primaryColor,
        secondaryColor: def.primaryColor,
        glowColor: def.glowColor,
        animationStyle: def.animationStyle,
        isDragon: def.animationStyle === 'dragon_legend' || def.svipLevel === 7,
      };
    }

    // 2. Store / Weekly champion frame
    const storeSpec = STORE_FRAME_SPECS[normalizedCandidateId];
    if (storeSpec) {
      const assetLevel = Math.min(7, Math.max(1, storeSpec.svipLevel));
      return {
        id: normalizedCandidateId,
        ...storeSpec,
        assetUrl: storeSpec.assetUrl || getSvipFrameAssetUrl(assetLevel),
      };
    }
  }

  // 3. Fallback by SVIP level if user hasn't removed frame (strictly prefer canonical svip_frame_{1..7} first)
  if (svipLevel >= 1) {
    const clamped = Math.min(7, Math.max(1, Math.trunc(svipLevel)));
    const canonicalId = `svip_frame_${clamped}`;
    const tierFrame =
      catalog.find((f) => f.id === canonicalId && f.isEnabled) ||
      catalog.find((f) => f.id.startsWith('svip_frame_') && f.svipLevel === clamped && f.isEnabled) ||
      DEFAULT_SVIP_FRAMES.find((f) => f.svipLevel === clamped) ||
      catalog.filter((f) => f.svipLevel <= clamped && f.svipLevel <= 7 && f.isEnabled).sort((a, b) => b.svipLevel - a.svipLevel)[0];
    if (tierFrame) {
      return {
        id: tierFrame.id,
        name: tierFrame.name,
        badgeLabel: `SVIP ${tierFrame.svipLevel}`,
        svipLevel: tierFrame.svipLevel,
        assetUrl: tierFrame.assetUrl || getSvipFrameAssetUrl(tierFrame.svipLevel),
        primaryColor: tierFrame.primaryColor,
        secondaryColor: tierFrame.primaryColor,
        glowColor: tierFrame.glowColor,
        animationStyle: tierFrame.animationStyle,
        isDragon: tierFrame.animationStyle === 'dragon_legend' || tierFrame.svipLevel >= 7,
      };
    }
  }

  // 4. VIP fallback (uses SVIP 1 Royal White Horse if frame not disabled)
  if (vipLevel >= 1) {
    const f1 =
      catalog.find((f) => f.id === 'svip_frame_1' && f.isEnabled) ||
      DEFAULT_SVIP_FRAMES[0];
    return {
      id: `vip_${vipLevel}`,
      name: `VIP ${vipLevel} Crown`,
      badgeLabel: `VIP ${vipLevel}`,
      svipLevel: 1,
      assetUrl: f1?.assetUrl || SVIP_FRAME_ASSET_MAP[1],
      primaryColor: '#fbbf24',
      secondaryColor: '#d97706',
      glowColor: 'rgba(251, 191, 36, 0.65)',
      animationStyle: 'crown_glow',
      isDragon: false,
    };
  }

  return null;
}
