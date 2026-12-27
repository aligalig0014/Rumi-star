export interface VipEntryDefaultMeta {
  vipLevel: number;
  slug: string;
  entryName: string;
  shortTitle: string;
  subtitle: string;
  effectTheme:
    | 'tiger_fire'
    | 'car_headlights'
    | 'ship_ocean'
    | 'dragon_lightning'
    | 'eagle_wind'
    | 'heli_city'
    | 'throne_crown'
    | 'palace_fireworks';
  imageUrl: string;
  videoUrl: string;
  soundUrl: string;
  duration: number;
  soundVolume: number;
  accentGradient: string;
  borderColor: string;
  badgeText: string;
}

export const VIP_ENTRY_DEFAULTS: VipEntryDefaultMeta[] = [
  {
    vipLevel: 1,
    slug: 'tiger',
    entryName: 'SVIP 1 Entry',
    shortTitle: 'SVIP 1',
    subtitle: 'Empty slot · Upload SVIP 1 entry from Admin Panel',
    effectTheme: 'tiger_fire',
    imageUrl: '',
    videoUrl: '',
    soundUrl: '',
    duration: 6.0,
    soundVolume: 0.9,
    accentGradient: 'from-amber-500 via-orange-500 to-yellow-400',
    borderColor: 'border-amber-400/80',
    badgeText: 'SVIP 1 • ENTRY',
  },
  {
    vipLevel: 2,
    slug: 'car',
    entryName: 'SVIP 2 Entry',
    shortTitle: 'SVIP 2',
    subtitle: 'Empty slot · Upload SVIP 2 entry from Admin Panel',
    effectTheme: 'car_headlights',
    imageUrl: '',
    videoUrl: '',
    soundUrl: '',
    duration: 6.0,
    soundVolume: 0.9,
    accentGradient: 'from-yellow-400 via-amber-500 to-sky-400',
    borderColor: 'border-yellow-300/80',
    badgeText: 'SVIP 2 • ENTRY',
  },
  {
    vipLevel: 3,
    slug: 'ship',
    entryName: 'SVIP 3 Entry',
    shortTitle: 'SVIP 3',
    subtitle: 'Empty slot · Upload SVIP 3 entry from Admin Panel',
    effectTheme: 'ship_ocean',
    imageUrl: '',
    videoUrl: '',
    soundUrl: '',
    duration: 6.0,
    soundVolume: 0.9,
    accentGradient: 'from-cyan-400 via-blue-500 to-amber-300',
    borderColor: 'border-cyan-300/80',
    badgeText: 'SVIP 3 • ENTRY',
  },
  {
    vipLevel: 4,
    slug: 'dragon',
    entryName: 'SVIP 4 Entry',
    shortTitle: 'SVIP 4',
    subtitle: 'Empty slot · Upload SVIP 4 entry from Admin Panel',
    effectTheme: 'dragon_lightning',
    imageUrl: '',
    videoUrl: '',
    soundUrl: '',
    duration: 6.0,
    soundVolume: 0.9,
    accentGradient: 'from-amber-400 via-red-500 to-yellow-300',
    borderColor: 'border-red-400/80',
    badgeText: 'SVIP 4 • ENTRY',
  },
  {
    vipLevel: 5,
    slug: 'eagle',
    entryName: 'SVIP 5 Entry',
    shortTitle: 'SVIP 5',
    subtitle: 'Empty slot · Upload SVIP 5 entry from Admin Panel',
    effectTheme: 'eagle_wind',
    imageUrl: '',
    videoUrl: '',
    soundUrl: '',
    duration: 6.0,
    soundVolume: 0.9,
    accentGradient: 'from-sky-400 via-indigo-400 to-amber-300',
    borderColor: 'border-sky-300/80',
    badgeText: 'SVIP 5 • ENTRY',
  },
  {
    vipLevel: 6,
    slug: 'helicopter',
    entryName: 'SVIP 6 Entry',
    shortTitle: 'SVIP 6',
    subtitle: 'Empty slot · Upload SVIP 6 entry from Admin Panel',
    effectTheme: 'heli_city',
    imageUrl: '',
    videoUrl: '',
    soundUrl: '',
    duration: 6.5,
    soundVolume: 0.9,
    accentGradient: 'from-violet-400 via-fuchsia-500 to-cyan-300',
    borderColor: 'border-violet-300/80',
    badgeText: 'SVIP 6 • ENTRY',
  },
  {
    vipLevel: 7,
    slug: 'throne',
    entryName: 'SVIP 7 Entry',
    shortTitle: 'SVIP 7',
    subtitle: 'Empty slot · Upload SVIP 7 entry from Admin Panel',
    effectTheme: 'throne_crown',
    imageUrl: '',
    videoUrl: '',
    soundUrl: '',
    duration: 7.0,
    soundVolume: 0.95,
    accentGradient: 'from-rose-500 via-amber-400 to-yellow-200',
    borderColor: 'border-amber-300/90',
    badgeText: 'SVIP 7 • ENTRY',
  },
];

export function getVipEntryDefault(vipLevel: number): VipEntryDefaultMeta {
  const clamped = Math.max(1, Math.min(7, Math.trunc(vipLevel || 1)));
  return VIP_ENTRY_DEFAULTS[clamped - 1] || VIP_ENTRY_DEFAULTS[0];
}

export function resolveEffectiveVipLevel(svipLevel?: number, vipLevel?: number): number {
  const svip = Math.trunc(Number(svipLevel || 0));
  if (svip >= 1) return Math.min(7, svip);
  const vip = Math.trunc(Number(vipLevel || 0));
  if (vip >= 1) return Math.min(7, vip);
  return 0;
}
