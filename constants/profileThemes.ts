export interface ProfileThemeSpec {
  id: string;
  name: string;
  subtitle: string;
  imageUrl: string;
  accentColor: string;
  minSvipLevel: number;
}

export const BUILTIN_PROFILE_THEMES: ProfileThemeSpec[] = [
  {
    id: 'asset_theme_sovereign',
    name: 'Sovereign Gold Palace',
    subtitle: 'Royal golden hall backdrop for your profile card',
    imageUrl: '/src/assets/images/room_royal_party_1794591434464.jpg',
    accentColor: '#fbbf24',
    minSvipLevel: 0,
  },
  {
    id: 'asset_theme_celestial',
    name: 'Celestial Aurora Cyber',
    subtitle: 'Electric neon stage glow theme',
    imageUrl: '/src/assets/images/bg_neon_cyber_stage_1794908133509.jpg',
    accentColor: '#38bdf8',
    minSvipLevel: 0,
  },
  {
    id: 'theme_dragon_cosmic',
    name: 'SVIP Cosmic Dragon',
    subtitle: 'Imperial dragon cosmic nebula backdrop',
    imageUrl: '/assets/backgrounds/rumi_dragon_cosmic.jpg',
    accentColor: '#f59e0b',
    minSvipLevel: 1,
  },
  {
    id: 'theme_lavender_arch',
    name: 'Royal Lavender Arch',
    subtitle: 'Dreamy violet palace arches theme',
    imageUrl: '/assets/backgrounds/rumi_lavender_arch.jpg',
    accentColor: '#c084fc',
    minSvipLevel: 1,
  },
  {
    id: 'theme_pink_moon',
    name: 'Rose Moon Lounge',
    subtitle: 'Luminous rose-gold moonlight backdrop',
    imageUrl: '/assets/backgrounds/rumi_pink_moon.jpg',
    accentColor: '#f472b6',
    minSvipLevel: 1,
  },
];

export function resolveProfileTheme(themeKey?: string | null): ProfileThemeSpec | null {
  const clean = String(themeKey || '').trim();
  if (!clean) return null;
  const matched = BUILTIN_PROFILE_THEMES.find((t) => t.id === clean);
  if (matched) return matched;
  // Support direct custom uploaded image URLs or admin-created profile_theme URLs
  if (/^(\/assets\/|\/src\/assets\/|\/uploads\/|https?:\/\/)/i.test(clean)) {
    return {
      id: clean,
      name: 'Custom Profile Theme',
      subtitle: 'Equipped custom profile backdrop',
      imageUrl: clean,
      accentColor: '#fbbf24',
      minSvipLevel: 0,
    };
  }
  return null;
}
