import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { db, getAppSetting } from './db.ts';

export type AssetCategory =
  | 'profile_frame'
  | 'entry_effect'
  | 'profile_theme'
  | 'chat_bubble'
  | 'custom_gift'
  | 'reward_icon'
  | 'event_banner';

export interface AppAssetRecord {
  id: string;
  category: AssetCategory;
  name: string;
  url: string;
  thumbnailUrl: string;
  metadata: Record<string, unknown>;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RechargeEventTierConfig {
  key: string;
  title: string;
  coinsRequired: number;
  rewardCoins: number;
  enabled: boolean;
  badgeColor: string;
  frameAssetId: string;
  frameName: string;
  frameEnabled: boolean;
  entryAssetId: string;
  entryName: string;
  entryEnabled: boolean;
  themeAssetId: string;
  themeName: string;
  themeEnabled: boolean;
  chatBubbleAssetId: string;
  chatBubbleName: string;
  chatBubbleEnabled: boolean;
  customGiftPrivilegeDays: number;
  customGiftPrivilegeEnabled: boolean;
}

export interface RechargeEventConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  description: string;
  bannerUrl: string;
  startDate: string;
  endDate: string;
  autoDeliver: boolean;
  tiers: RechargeEventTierConfig[];
  updatedAt: string;
}

export interface WeeklyStarTierConfig {
  rank: 1 | 2 | 3;
  title: string;
  enabled: boolean;
  coins: number;
  description: string;
  badgeGradient: string;
  frameAssetId: string;
  frameName: string;
  frameEnabled: boolean;
  entryAssetId: string;
  entryName: string;
  entryEnabled: boolean;
  themeAssetId: string;
  themeName: string;
  themeEnabled: boolean;
  chatBubbleAssetId: string;
  chatBubbleName: string;
  chatBubbleEnabled: boolean;
}

export interface WeeklyStarConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  description: string;
  bannerUrl: string;
  autoSettle: boolean;
  tiers: WeeklyStarTierConfig[];
  updatedAt: string;
}

export interface RoomTargetLevelRow {
  level: number;
  section: '1-13' | '14-18';
  roomVisitors: number;
  roomCoins: number;
  totalCoins: number;
  ownerCoins: number;
  partnerCoins: number;
  numberOfPartners: number;
  enabled: boolean;
}

export interface RoomTargetsConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  description: string;
  bannerUrl: string;
  autoDistribute: boolean;
  levels: RoomTargetLevelRow[];
  updatedAt: string;
}

export interface DailyCheckinDayConfig {
  day: number;
  label: string;
  coins: number;
  bonusBadge: string;
  enabled: boolean;
  frameId?: string;
  frameName?: string;
  frameUrl?: string;
  frameDurationDays?: number;
}

export interface DailyCheckinConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  minCoins: number;
  maxCoins: number;
  days: DailyCheckinDayConfig[];
  updatedAt: string;
}

export interface CustomGiftConfig {
  creationCostCoins: number;
  activeDurationDays: number;
  rechargePrivilegeDays: number;
  updatedAt: string;
}

export interface AddmanPermissions {
  banners: boolean;
  rechargeEvent: boolean;
  weeklyStar: boolean;
  topSender: boolean;
  roomTargets: boolean;
  rocket: boolean;
  dailyCheckin: boolean;
  assetLibrary: boolean;
  rewardHistory: boolean;
  auditLogs: boolean;
  frames: boolean;
  vipEntries: boolean;
}

export const DEFAULT_ADDMAN_PERMISSIONS: AddmanPermissions = {
  banners: true,
  rechargeEvent: true,
  weeklyStar: true,
  topSender: true,
  roomTargets: true,
  rocket: true,
  dailyCheckin: true,
  assetLibrary: true,
  rewardHistory: true,
  auditLogs: true,
  frames: true,
  vipEntries: true,
};

export const DEFAULT_RECHARGE_EVENT_CONFIG: RechargeEventConfig = {
  enabled: true,
  title: 'RECHARGE EVENT',
  subtitle: 'Verified Coin Recharge Milestones · Exclusive Elite Rewards',
  description:
    'Recharge coins via verified coin sellers or approved payment orders to unlock all cumulative reward chests automatically.',
  bannerUrl: '/src/assets/images/recharge_event_banner_1796723881128.jpg',
  startDate: '',
  endDate: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
  autoDeliver: true,
  tiers: [
    {
      key: 'tier_40m',
      title: 'Emerald Vanguard Chest (40M)',
      coinsRequired: 40_000_000,
      rewardCoins: 0,
      enabled: true,
      badgeColor: 'from-emerald-500 to-teal-600',
      frameAssetId: 'asset_frame_diamond',
      frameName: 'Exclusive Profile Frame',
      frameEnabled: true,
      entryAssetId: '',
      entryName: '',
      entryEnabled: false,
      themeAssetId: '',
      themeName: '',
      themeEnabled: false,
      chatBubbleAssetId: '',
      chatBubbleName: '',
      chatBubbleEnabled: false,
      customGiftPrivilegeDays: 0,
      customGiftPrivilegeEnabled: false,
    },
    {
      key: 'tier_80m',
      title: 'Ruby Sovereign Chest (80M)',
      coinsRequired: 80_000_000,
      rewardCoins: 0,
      enabled: true,
      badgeColor: 'from-rose-500 to-pink-600',
      frameAssetId: 'asset_frame_ruby',
      frameName: 'Premium Exclusive Profile Frame',
      frameEnabled: true,
      entryAssetId: '',
      entryName: '',
      entryEnabled: false,
      themeAssetId: '',
      themeName: '',
      themeEnabled: false,
      chatBubbleAssetId: '',
      chatBubbleName: '',
      chatBubbleEnabled: false,
      customGiftPrivilegeDays: 0,
      customGiftPrivilegeEnabled: false,
    },
    {
      key: 'tier_180m',
      title: 'Sapphire Monarch Vault (180M)',
      coinsRequired: 180_000_000,
      rewardCoins: 5_000_000,
      enabled: true,
      badgeColor: 'from-sky-500 to-indigo-600',
      frameAssetId: 'asset_frame_emerald',
      frameName: 'Premium Profile Frame',
      frameEnabled: true,
      entryAssetId: '',
      entryName: '',
      entryEnabled: false,
      themeAssetId: 'asset_theme_celestial',
      themeName: 'Special Profile Theme',
      themeEnabled: true,
      chatBubbleAssetId: '',
      chatBubbleName: '',
      chatBubbleEnabled: false,
      customGiftPrivilegeDays: 0,
      customGiftPrivilegeEnabled: false,
    },
    {
      key: 'tier_300m',
      title: 'Imperial Crown Reserve (300M)',
      coinsRequired: 300_000_000,
      rewardCoins: 12_000_000,
      enabled: true,
      badgeColor: 'from-purple-500 to-fuchsia-600',
      frameAssetId: 'asset_frame_gold',
      frameName: 'Exclusive Profile Frame',
      frameEnabled: true,
      entryAssetId: 'asset_entry_crown',
      entryName: 'Imperial Entry Effect',
      entryEnabled: true,
      themeAssetId: 'asset_theme_sovereign',
      themeName: 'Sovereign Profile Theme',
      themeEnabled: true,
      chatBubbleAssetId: 'asset_bubble_neon',
      chatBubbleName: 'Premium Chat Bubble',
      chatBubbleEnabled: true,
      customGiftPrivilegeDays: 0,
      customGiftPrivilegeEnabled: false,
    },
    {
      key: 'tier_500m',
      title: 'Galaxy Emperor Treasury (500M)',
      coinsRequired: 500_000_000,
      rewardCoins: 25_000_000,
      enabled: true,
      badgeColor: 'from-amber-400 via-orange-500 to-rose-600',
      frameAssetId: 'asset_frame_gold',
      frameName: 'Supreme Exclusive Profile Frame',
      frameEnabled: true,
      entryAssetId: 'asset_entry_dragon',
      entryName: 'Sovereign Dragon Entry Effect',
      entryEnabled: true,
      themeAssetId: 'asset_theme_sovereign',
      themeName: 'Supreme Profile Theme',
      themeEnabled: true,
      chatBubbleAssetId: 'asset_bubble_gold',
      chatBubbleName: 'Royal Gold Chat Bubble',
      chatBubbleEnabled: true,
      customGiftPrivilegeDays: 30,
      customGiftPrivilegeEnabled: true,
    },
  ],
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_WEEKLY_STAR_CONFIG: WeeklyStarConfig = {
  enabled: true,
  title: 'WEEKLY STAR',
  subtitle: 'TOP 1 SE TOP 3 · Weekly Gift Senders Championship',
  description:
    'Send gifts inside live RUMI STAR Voice Rooms all week to claim Top 1 (20M), Top 2 (10M), and Top 3 (5M) coin & luxury asset packages.',
  bannerUrl: '/src/assets/images/weekly_star_banner_1796723881484.jpg',
  autoSettle: true,
  tiers: [
    {
      rank: 1,
      title: 'TOP 1 · Supreme Weekly Star',
      enabled: true,
      coins: 20_000_000,
      description: '20,000,000 Coins + Event Leader Frame + Dragon Entry + Sovereign Theme + Gold Chat Bubble',
      badgeGradient: 'from-amber-200 via-yellow-400 to-orange-500',
      frameAssetId: 'asset_frame_event_leader',
      frameName: 'Event Leader Frame',
      frameEnabled: true,
      entryAssetId: 'asset_entry_dragon',
      entryName: 'Sovereign Dragon Entry',
      entryEnabled: true,
      themeAssetId: 'asset_theme_sovereign',
      themeName: 'Sovereign Crown Theme',
      themeEnabled: true,
      chatBubbleAssetId: 'asset_bubble_gold',
      chatBubbleName: 'Golden Crown Chat Bubble',
      chatBubbleEnabled: true,
    },
    {
      rank: 2,
      title: 'TOP 2 · Celestial Legend',
      enabled: true,
      coins: 10_000_000,
      description: '10,000,000 Coins + Emerald Champion Frame + Phoenix Entry + Celestial Theme + Cyber Chat Bubble',
      badgeGradient: 'from-slate-100 via-cyan-300 to-indigo-400',
      frameAssetId: 'asset_frame_emerald',
      frameName: 'Emerald Champion Frame',
      frameEnabled: true,
      entryAssetId: 'asset_entry_crown',
      entryName: 'Imperial Phoenix Entry',
      entryEnabled: true,
      themeAssetId: 'asset_theme_celestial',
      themeName: 'Celestial Aurora Theme',
      themeEnabled: true,
      chatBubbleAssetId: 'asset_bubble_neon',
      chatBubbleName: 'Cyber Sapphire Chat Bubble',
      chatBubbleEnabled: true,
    },
    {
      rank: 3,
      title: 'TOP 3 · Imperial Elite',
      enabled: true,
      coins: 5_000_000,
      description: '5,000,000 Coins + Crimson Dragon Frame + Imperial Theme',
      badgeGradient: 'from-orange-300 via-amber-500 to-rose-500',
      frameAssetId: 'asset_frame_ruby',
      frameName: 'Crimson Dragon Frame',
      frameEnabled: true,
      entryAssetId: '',
      entryName: '',
      entryEnabled: false,
      themeAssetId: 'asset_theme_celestial',
      themeName: 'Imperial Aurora Theme',
      themeEnabled: true,
      chatBubbleAssetId: '',
      chatBubbleName: '',
      chatBubbleEnabled: false,
    },
  ],
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_ROOM_TARGET_LEVELS: RoomTargetLevelRow[] = [
  { level: 1, section: '1-13', roomVisitors: 10, roomCoins: 10_000_000, totalCoins: 600_000, ownerCoins: 300_000, partnerCoins: 150_000, numberOfPartners: 2, enabled: true },
  { level: 2, section: '1-13', roomVisitors: 15, roomCoins: 20_000_000, totalCoins: 1_100_000, ownerCoins: 600_000, partnerCoins: 250_000, numberOfPartners: 2, enabled: true },
  { level: 3, section: '1-13', roomVisitors: 20, roomCoins: 35_000_000, totalCoins: 1_800_000, ownerCoins: 1_000_000, partnerCoins: 400_000, numberOfPartners: 2, enabled: true },
  { level: 4, section: '1-13', roomVisitors: 25, roomCoins: 50_000_000, totalCoins: 3_000_000, ownerCoins: 1_500_000, partnerCoins: 500_000, numberOfPartners: 3, enabled: true },
  { level: 5, section: '1-13', roomVisitors: 30, roomCoins: 75_000_000, totalCoins: 4_300_000, ownerCoins: 2_200_000, partnerCoins: 700_000, numberOfPartners: 3, enabled: true },
  { level: 6, section: '1-13', roomVisitors: 35, roomCoins: 100_000_000, totalCoins: 5_700_000, ownerCoins: 3_000_000, partnerCoins: 900_000, numberOfPartners: 3, enabled: true },
  { level: 7, section: '1-13', roomVisitors: 40, roomCoins: 140_000_000, totalCoins: 8_600_000, ownerCoins: 4_200_000, partnerCoins: 1_100_000, numberOfPartners: 4, enabled: true },
  { level: 8, section: '1-13', roomVisitors: 45, roomCoins: 180_000_000, totalCoins: 11_100_000, ownerCoins: 5_500_000, partnerCoins: 1_400_000, numberOfPartners: 4, enabled: true },
  { level: 9, section: '1-13', roomVisitors: 50, roomCoins: 230_000_000, totalCoins: 13_800_000, ownerCoins: 7_000_000, partnerCoins: 1_700_000, numberOfPartners: 4, enabled: true },
  { level: 10, section: '1-13', roomVisitors: 60, roomCoins: 300_000_000, totalCoins: 19_000_000, ownerCoins: 9_000_000, partnerCoins: 2_000_000, numberOfPartners: 5, enabled: true },
  { level: 11, section: '1-13', roomVisitors: 70, roomCoins: 380_000_000, totalCoins: 24_000_000, ownerCoins: 11_500_000, partnerCoins: 2_500_000, numberOfPartners: 5, enabled: true },
  { level: 12, section: '1-13', roomVisitors: 80, roomCoins: 480_000_000, totalCoins: 29_500_000, ownerCoins: 14_500_000, partnerCoins: 3_000_000, numberOfPartners: 5, enabled: true },
  { level: 13, section: '1-13', roomVisitors: 90, roomCoins: 600_000_000, totalCoins: 39_600_000, ownerCoins: 18_000_000, partnerCoins: 3_600_000, numberOfPartners: 6, enabled: true },
  { level: 14, section: '14-18', roomVisitors: 110, roomCoins: 800_000_000, totalCoins: 51_000_000, ownerCoins: 24_000_000, partnerCoins: 4_500_000, numberOfPartners: 6, enabled: true },
  { level: 15, section: '14-18', roomVisitors: 130, roomCoins: 1_000_000_000, totalCoins: 68_500_000, ownerCoins: 30_000_000, partnerCoins: 5_500_000, numberOfPartners: 7, enabled: true },
  { level: 16, section: '14-18', roomVisitors: 150, roomCoins: 1_300_000_000, totalCoins: 88_000_000, ownerCoins: 39_000_000, partnerCoins: 7_000_000, numberOfPartners: 7, enabled: true },
  { level: 17, section: '14-18', roomVisitors: 175, roomCoins: 1_650_000_000, totalCoins: 118_000_000, ownerCoins: 50_000_000, partnerCoins: 8_500_000, numberOfPartners: 8, enabled: true },
  { level: 18, section: '14-18', roomVisitors: 200, roomCoins: 2_000_000_000, totalCoins: 142_000_000, ownerCoins: 62_000_000, partnerCoins: 10_000_000, numberOfPartners: 8, enabled: true },
];

export const DEFAULT_ROOM_TARGETS_CONFIG: RoomTargetsConfig = {
  enabled: true,
  title: 'ROOM SPORT TARGET',
  subtitle: 'Weekly 18-Level Host & Partner Coin Distribution Program',
  description:
    'Grow weekly room gift coins and active room visitors across Level 1–18 to automatically unlock Owner Coins & Partner Coins every week.',
  bannerUrl: '/src/assets/images/room_target_banner_1796723881825.jpg',
  autoDistribute: true,
  levels: DEFAULT_ROOM_TARGET_LEVELS,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_DAILY_CHECKIN_CONFIG: DailyCheckinConfig = {
  enabled: true,
  title: 'Daily Check-in Rewards',
  subtitle: 'Resets 00:00 PKT · D3 Frame & D7 Frame + Coins',
  minCoins: 50_000,
  maxCoins: 130_000,
  days: [
    { day: 1, label: 'Day 1', coins: 50_000, bonusBadge: 'Starter', enabled: true },
    { day: 2, label: 'Day 2', coins: 60_000, bonusBadge: '+20%', enabled: true },
    {
      day: 3,
      label: 'Day 3',
      coins: 75_000,
      bonusBadge: 'D3 Frame',
      enabled: true,
      frameId: 'frame_checkin_d3',
      frameName: 'Emerald Crown Laurel',
      frameUrl: '/assets/aistudio/file_00000000f918821090921e4862ea9fbc_7435fe2b.png',
      frameDurationDays: 7,
    },
    { day: 4, label: 'Day 4', coins: 85_000, bonusBadge: 'Hot', enabled: true },
    { day: 5, label: 'Day 5', coins: 95_000, bonusBadge: 'VIP Boost', enabled: true },
    { day: 6, label: 'Day 6', coins: 110_000, bonusBadge: 'Super', enabled: true },
    {
      day: 7,
      label: 'Day 7',
      coins: 130_000,
      bonusBadge: 'Frame+Coins',
      enabled: true,
      frameId: 'frame_checkin_d7',
      frameName: 'Sapphire Royal Crown',
      frameUrl: '/assets/aistudio/file_00000000c6b08210a1e3a096c45e7791_bed2ad8c.png',
      frameDurationDays: 14,
    },
  ],
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_CUSTOM_GIFT_CONFIG: CustomGiftConfig = {
  creationCostCoins: 30_000_000,
  activeDurationDays: 60,
  rechargePrivilegeDays: 30,
  updatedAt: new Date().toISOString(),
};

const APP_ASSET_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'app_assets');
if (!fs.existsSync(APP_ASSET_UPLOAD_DIR)) {
  fs.mkdirSync(APP_ASSET_UPLOAD_DIR, { recursive: true });
}

export function saveUploadedAppAssetDataUrl(dataUrl: string, prefix = 'asset'): string | null {
  const raw = String(dataUrl || '').trim();
  if (!raw) return null;
  if (raw.startsWith('/assets/') || raw.startsWith('/uploads/') || raw.startsWith('/src/')) {
    return raw;
  }
  const match = raw.match(
    /^data:(image\/(?:png|jpeg|jpg|webp|gif)|video\/(?:mp4|webm|quicktime)|audio\/(?:mpeg|mp3|wav|ogg|webm|mp4));base64,([A-Za-z0-9+/=]+)$/i
  );
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const base64 = match[2];
  const extMap: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/ogg': 'ogg',
    'audio/webm': 'webm',
    'audio/mp4': 'm4a',
  };
  const ext = extMap[mime] || 'bin';
  const buf = Buffer.from(base64, 'base64');
  if (buf.length > 15 * 1024 * 1024) {
    throw new Error('Asset file size must be under 15 MB');
  }
  const filename = `${prefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
  fs.writeFileSync(path.join(APP_ASSET_UPLOAD_DIR, filename), buf);
  return `/uploads/app_assets/${filename}`;
}

function getConfigBundle<T>(key: string, fallback: T): { published: T; draft: T | null; hasDraft: boolean; updatedAt: string } {
  const row = db
    .prepare('SELECT published_json, draft_json, updated_at FROM event_configs WHERE key = ?')
    .get(key) as { published_json: string; draft_json: string; updated_at: string } | undefined;

  if (!row) {
    return {
      published: JSON.parse(JSON.stringify(fallback)),
      draft: null,
      hasDraft: false,
      updatedAt: new Date().toISOString(),
    };
  }

  let published: T = JSON.parse(JSON.stringify(fallback));
  try {
    published = { ...fallback, ...(JSON.parse(row.published_json) as Partial<T>) };
  } catch {
    published = JSON.parse(JSON.stringify(fallback));
  }

  let draft: T | null = null;
  if (row.draft_json && row.draft_json.trim()) {
    try {
      draft = { ...published, ...(JSON.parse(row.draft_json) as Partial<T>) };
    } catch {
      draft = null;
    }
  }

  return {
    published,
    draft,
    hasDraft: Boolean(draft),
    updatedAt: String(row.updated_at || ''),
  };
}

function saveConfigBundle<T>(key: string, nextValue: T, mode: 'draft' | 'publish', currentPublished: T): { published: T; draft: T | null } {
  const now = new Date().toISOString();
  const payload = { ...(nextValue as object), updatedAt: now } as T;
  if (mode === 'draft') {
    db.prepare(`
      INSERT INTO event_configs (key, published_json, draft_json, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET draft_json = excluded.draft_json, updated_at = excluded.updated_at
    `).run(key, JSON.stringify(currentPublished), JSON.stringify(payload), now);
    return { published: currentPublished, draft: payload };
  }
  db.prepare(`
    INSERT INTO event_configs (key, published_json, draft_json, updated_at)
    VALUES (?, ?, '', ?)
    ON CONFLICT(key) DO UPDATE SET published_json = excluded.published_json, draft_json = '', updated_at = excluded.updated_at
  `).run(key, JSON.stringify(payload), now);
  return { published: payload, draft: null };
}

export function listAppAssets(category?: string): AppAssetRecord[] {
  const rows = (category
    ? db.prepare('SELECT * FROM app_assets WHERE category = ? ORDER BY created_at DESC').all(category)
    : db.prepare('SELECT * FROM app_assets ORDER BY category ASC, created_at DESC').all()) as Record<string, unknown>[];

  return rows.map((r) => {
    let metadata: Record<string, unknown> = {};
    try {
      metadata = JSON.parse(String(r.metadata_json || '{}'));
    } catch {
      metadata = {};
    }
    return {
      id: String(r.id),
      category: String(r.category) as AssetCategory,
      name: String(r.name),
      url: String(r.url),
      thumbnailUrl: String(r.thumbnail_url || r.url),
      metadata,
      isActive: Number(r.is_active ?? 1) === 1,
      createdAt: String(r.created_at || ''),
      updatedAt: String(r.updated_at || ''),
    };
  });
}

export function getAppAssetById(id: string): AppAssetRecord | null {
  if (!id) return null;
  const r = db.prepare('SELECT * FROM app_assets WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!r) return null;
  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(String(r.metadata_json || '{}'));
  } catch {
    metadata = {};
  }
  return {
    id: String(r.id),
    category: String(r.category) as AssetCategory,
    name: String(r.name),
    url: String(r.url),
    thumbnailUrl: String(r.thumbnail_url || r.url),
    metadata,
    isActive: Number(r.is_active ?? 1) === 1,
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

export function getAddmanPermissions(): AddmanPermissions {
  const raw = getAppSetting('addman_permissions_json', '');
  if (!raw) return { ...DEFAULT_ADDMAN_PERMISSIONS };
  try {
    return { ...DEFAULT_ADDMAN_PERMISSIONS, ...(JSON.parse(raw) as Partial<AddmanPermissions>) };
  } catch {
    return { ...DEFAULT_ADDMAN_PERMISSIONS };
  }
}

export function saveAddmanPermissions(next: Partial<AddmanPermissions>): AddmanPermissions {
  const merged = { ...getAddmanPermissions(), ...next };
  const clean: AddmanPermissions = {
    banners: Boolean(merged.banners),
    rechargeEvent: Boolean(merged.rechargeEvent),
    weeklyStar: Boolean(merged.weeklyStar),
    topSender: Boolean(merged.topSender),
    roomTargets: Boolean(merged.roomTargets),
    rocket: Boolean(merged.rocket),
    dailyCheckin: Boolean(merged.dailyCheckin),
    assetLibrary: Boolean(merged.assetLibrary),
    rewardHistory: Boolean(merged.rewardHistory),
    auditLogs: Boolean(merged.auditLogs),
    frames: Boolean(merged.frames),
    vipEntries: Boolean(merged.vipEntries),
  };
  db.prepare(`
    INSERT INTO app_settings (key, value, updated_at) VALUES ('addman_permissions_json', ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `).run(JSON.stringify(clean));
  return clean;
}

export function getRechargeEventBundle() {
  return getConfigBundle<RechargeEventConfig>('recharge_event', DEFAULT_RECHARGE_EVENT_CONFIG);
}

export function saveRechargeEventBundle(cfg: Partial<RechargeEventConfig>, mode: 'draft' | 'publish') {
  const curr = getRechargeEventBundle();
  const base = mode === 'draft' ? (curr.draft || curr.published) : curr.published;
  const tiers: RechargeEventTierConfig[] = Array.isArray(cfg.tiers)
    ? cfg.tiers
        .map((t, idx) => ({
          key: String(t.key || `tier_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || `tier_${idx + 1}`,
          title: String(t.title || `Recharge Tier ${idx + 1}`).slice(0, 80),
          coinsRequired: Math.max(10_000, Math.trunc(Number(t.coinsRequired || 10_000))),
          rewardCoins: Math.max(0, Math.trunc(Number(t.rewardCoins || 0))),
          enabled: t.enabled !== false,
          badgeColor: String(t.badgeColor || 'from-amber-400 to-orange-500').slice(0, 80),
          frameAssetId: String(t.frameAssetId || ''),
          frameName: String(t.frameName || ''),
          frameEnabled: Boolean(t.frameEnabled),
          entryAssetId: String(t.entryAssetId || ''),
          entryName: String(t.entryName || ''),
          entryEnabled: Boolean(t.entryEnabled),
          themeAssetId: String(t.themeAssetId || ''),
          themeName: String(t.themeName || ''),
          themeEnabled: Boolean(t.themeEnabled),
          chatBubbleAssetId: String(t.chatBubbleAssetId || ''),
          chatBubbleName: String(t.chatBubbleName || ''),
          chatBubbleEnabled: Boolean(t.chatBubbleEnabled),
          customGiftPrivilegeDays: Math.max(0, Math.min(365, Math.trunc(Number(t.customGiftPrivilegeDays || 0)))),
          customGiftPrivilegeEnabled: Boolean(t.customGiftPrivilegeEnabled),
        }))
        .sort((a, b) => a.coinsRequired - b.coinsRequired)
    : base.tiers;

  const merged: RechargeEventConfig = {
    enabled: typeof cfg.enabled === 'boolean' ? cfg.enabled : base.enabled,
    title: String(cfg.title ?? base.title).slice(0, 80),
    subtitle: String(cfg.subtitle ?? base.subtitle).slice(0, 140),
    description: String(cfg.description ?? base.description).slice(0, 400),
    bannerUrl: String(cfg.bannerUrl ?? base.bannerUrl).slice(0, 300),
    startDate: String(cfg.startDate ?? base.startDate).slice(0, 32),
    endDate: String(cfg.endDate ?? base.endDate).slice(0, 32),
    autoDeliver: typeof cfg.autoDeliver === 'boolean' ? cfg.autoDeliver : base.autoDeliver,
    tiers,
    updatedAt: new Date().toISOString(),
  };
  return saveConfigBundle('recharge_event', merged, mode, curr.published);
}

export function getWeeklyStarBundle() {
  return getConfigBundle<WeeklyStarConfig>('weekly_star', DEFAULT_WEEKLY_STAR_CONFIG);
}

export function saveWeeklyStarBundle(cfg: Partial<WeeklyStarConfig>, mode: 'draft' | 'publish') {
  const curr = getWeeklyStarBundle();
  const base = mode === 'draft' ? (curr.draft || curr.published) : curr.published;
  const tiers: WeeklyStarTierConfig[] = ([1, 2, 3] as const).map((rank) => {
    const incoming = Array.isArray(cfg.tiers) ? cfg.tiers.find((t) => Number(t.rank) === rank) : undefined;
    const prev = base.tiers.find((t) => t.rank === rank) || DEFAULT_WEEKLY_STAR_CONFIG.tiers[rank - 1];
    const t = incoming || prev;
    return {
      rank,
      title: String(t.title || prev.title).slice(0, 80),
      enabled: t.enabled !== false,
      coins: Math.max(0, Math.trunc(Number(t.coins ?? prev.coins))),
      description: String(t.description ?? prev.description).slice(0, 260),
      badgeGradient: String(t.badgeGradient || prev.badgeGradient).slice(0, 90),
      frameAssetId: String(t.frameAssetId ?? prev.frameAssetId),
      frameName: String(t.frameName ?? prev.frameName),
      frameEnabled: typeof t.frameEnabled === 'boolean' ? t.frameEnabled : prev.frameEnabled,
      entryAssetId: String(t.entryAssetId ?? prev.entryAssetId),
      entryName: String(t.entryName ?? prev.entryName),
      entryEnabled: typeof t.entryEnabled === 'boolean' ? t.entryEnabled : prev.entryEnabled,
      themeAssetId: String(t.themeAssetId ?? prev.themeAssetId),
      themeName: String(t.themeName ?? prev.themeName),
      themeEnabled: typeof t.themeEnabled === 'boolean' ? t.themeEnabled : prev.themeEnabled,
      chatBubbleAssetId: String(t.chatBubbleAssetId ?? prev.chatBubbleAssetId),
      chatBubbleName: String(t.chatBubbleName ?? prev.chatBubbleName),
      chatBubbleEnabled: typeof t.chatBubbleEnabled === 'boolean' ? t.chatBubbleEnabled : prev.chatBubbleEnabled,
    };
  });

  const merged: WeeklyStarConfig = {
    enabled: typeof cfg.enabled === 'boolean' ? cfg.enabled : base.enabled,
    title: String(cfg.title ?? base.title).slice(0, 80),
    subtitle: String(cfg.subtitle ?? base.subtitle).slice(0, 140),
    description: String(cfg.description ?? base.description).slice(0, 400),
    bannerUrl: String(cfg.bannerUrl ?? base.bannerUrl).slice(0, 300),
    autoSettle: typeof cfg.autoSettle === 'boolean' ? cfg.autoSettle : base.autoSettle,
    tiers,
    updatedAt: new Date().toISOString(),
  };
  return saveConfigBundle('weekly_star', merged, mode, curr.published);
}

export function getRoomTargetsBundle() {
  return getConfigBundle<RoomTargetsConfig>('room_targets', DEFAULT_ROOM_TARGETS_CONFIG);
}

export function saveRoomTargetsBundle(cfg: Partial<RoomTargetsConfig>, mode: 'draft' | 'publish') {
  const curr = getRoomTargetsBundle();
  const base = mode === 'draft' ? (curr.draft || curr.published) : curr.published;
  const levels: RoomTargetLevelRow[] = Array.isArray(cfg.levels)
    ? cfg.levels
        .map((r, idx) => {
          const level = Math.max(1, Math.min(30, Math.trunc(Number(r.level || idx + 1))));
          const roomVisitors = Math.max(1, Math.trunc(Number(r.roomVisitors || 1)));
          const roomCoins = Math.max(0, Math.trunc(Number(r.roomCoins || 0)));
          const ownerCoins = Math.max(0, Math.trunc(Number(r.ownerCoins || 0)));
          const partnerCoins = Math.max(0, Math.trunc(Number(r.partnerCoins || 0)));
          const numberOfPartners = Math.max(0, Math.min(50, Math.trunc(Number(r.numberOfPartners || 0))));
          const computedTotal = Math.max(0, Math.trunc(Number(r.totalCoins || ownerCoins + partnerCoins * numberOfPartners)));
          return {
            level,
            section: level <= 13 ? ('1-13' as const) : ('14-18' as const),
            roomVisitors,
            roomCoins,
            totalCoins: computedTotal,
            ownerCoins,
            partnerCoins,
            numberOfPartners,
            enabled: r.enabled !== false,
          };
        })
        .sort((a, b) => a.level - b.level)
    : base.levels;

  const merged: RoomTargetsConfig = {
    enabled: typeof cfg.enabled === 'boolean' ? cfg.enabled : base.enabled,
    title: String(cfg.title ?? base.title).slice(0, 80),
    subtitle: String(cfg.subtitle ?? base.subtitle).slice(0, 140),
    description: String(cfg.description ?? base.description).slice(0, 400),
    bannerUrl: String(cfg.bannerUrl ?? base.bannerUrl).slice(0, 300),
    autoDistribute: typeof cfg.autoDistribute === 'boolean' ? cfg.autoDistribute : base.autoDistribute,
    levels,
    updatedAt: new Date().toISOString(),
  };
  return saveConfigBundle('room_targets', merged, mode, curr.published);
}

export function getDailyCheckinBundle() {
  const bundle = getConfigBundle<DailyCheckinConfig>('daily_checkin', DEFAULT_DAILY_CHECKIN_CONFIG);
  const ensureDayFrames = (cfg: DailyCheckinConfig | null) => {
    if (!cfg || !Array.isArray(cfg.days)) return;
    cfg.days = [1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
      const def = DEFAULT_DAILY_CHECKIN_CONFIG.days[dayNum - 1];
      const existing = cfg.days.find((d) => Number(d.day) === dayNum);
      if (!existing) return { ...def };
      return {
        ...existing,
        day: dayNum,
        frameId: existing.frameId || def.frameId || undefined,
        frameName: existing.frameName || def.frameName || undefined,
        frameUrl: existing.frameUrl || def.frameUrl || undefined,
        frameDurationDays: existing.frameDurationDays || def.frameDurationDays || undefined,
      };
    });
  };
  ensureDayFrames(bundle.published);
  ensureDayFrames(bundle.draft);
  // Keep synced with legacy min/max app_settings if untouched
  const legacyMin = Number(getAppSetting('daily_checkin_min', String(bundle.published.minCoins)));
  const legacyMax = Number(getAppSetting('daily_checkin_max', String(bundle.published.maxCoins)));
  if (Number.isFinite(legacyMin) && legacyMin > 0 && bundle.published.minCoins === DEFAULT_DAILY_CHECKIN_CONFIG.minCoins) {
    bundle.published.minCoins = legacyMin;
  }
  if (Number.isFinite(legacyMax) && legacyMax >= bundle.published.minCoins && bundle.published.maxCoins === DEFAULT_DAILY_CHECKIN_CONFIG.maxCoins) {
    bundle.published.maxCoins = legacyMax;
  }
  return bundle;
}

export function saveDailyCheckinBundle(cfg: Partial<DailyCheckinConfig>, mode: 'draft' | 'publish') {
  const curr = getDailyCheckinBundle();
  const base = mode === 'draft' ? (curr.draft || curr.published) : curr.published;
  const minCoins = Math.max(1000, Math.trunc(Number(cfg.minCoins ?? base.minCoins)));
  const maxCoins = Math.max(minCoins, Math.trunc(Number(cfg.maxCoins ?? base.maxCoins)));
  const days: DailyCheckinDayConfig[] = [1, 2, 3, 4, 5, 6, 7].map((day) => {
    const inc = Array.isArray(cfg.days) ? cfg.days.find((d) => Number(d.day) === day) : undefined;
    const prev = base.days.find((d) => d.day === day) || DEFAULT_DAILY_CHECKIN_CONFIG.days[day - 1];
    const def = DEFAULT_DAILY_CHECKIN_CONFIG.days[day - 1];
    const frameId = String(inc?.frameId ?? prev.frameId ?? def.frameId ?? '').trim();
    const frameName = String(inc?.frameName ?? prev.frameName ?? def.frameName ?? '').trim();
    const frameUrl = String(inc?.frameUrl ?? prev.frameUrl ?? def.frameUrl ?? '').trim();
    const frameDurationDays = Math.max(
      0,
      Math.trunc(Number(inc?.frameDurationDays ?? prev.frameDurationDays ?? def.frameDurationDays ?? 0))
    );
    return {
      day,
      label: String(inc?.label ?? prev.label).slice(0, 24),
      coins: Math.max(1000, Math.trunc(Number(inc?.coins ?? prev.coins))),
      bonusBadge: String(inc?.bonusBadge ?? prev.bonusBadge).slice(0, 24),
      enabled: inc ? inc.enabled !== false : prev.enabled,
      ...(frameId
        ? {
            frameId,
            frameName: frameName || def.frameName || 'Reward Frame',
            frameUrl: frameUrl || def.frameUrl || '',
            frameDurationDays: frameDurationDays || def.frameDurationDays || 7,
          }
        : {}),
    };
  });

  const merged: DailyCheckinConfig = {
    enabled: typeof cfg.enabled === 'boolean' ? cfg.enabled : base.enabled,
    title: String(cfg.title ?? base.title).slice(0, 80),
    subtitle: String(cfg.subtitle ?? base.subtitle).slice(0, 120),
    minCoins,
    maxCoins,
    days,
    updatedAt: new Date().toISOString(),
  };

  if (mode === 'publish') {
    db.prepare(`
      INSERT INTO app_settings (key, value, updated_at) VALUES ('daily_checkin_min', ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `).run(String(minCoins));
    db.prepare(`
      INSERT INTO app_settings (key, value, updated_at) VALUES ('daily_checkin_max', ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `).run(String(maxCoins));
  }

  return saveConfigBundle('daily_checkin', merged, mode, curr.published);
}

let customGift30mMigrationChecked = false;

export function getCustomGiftConfig(): CustomGiftConfig {
  const bundle = getConfigBundle<CustomGiftConfig>('custom_gift_rules', DEFAULT_CUSTOM_GIFT_CONFIG);
  if (!customGift30mMigrationChecked) {
    customGift30mMigrationChecked = true;
    try {
      const flag = db
        .prepare("SELECT value FROM app_settings WHERE key = 'custom_gift_price_30m_v1'")
        .get() as { value?: string } | undefined;
      if (!flag) {
        db.prepare(`
          INSERT INTO app_settings (key, value, updated_at) VALUES ('custom_gift_price_30m_v1', '1', CURRENT_TIMESTAMP)
          ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP
        `).run();
        if (bundle.published.creationCostCoins !== 30_000_000) {
          const upgraded: CustomGiftConfig = {
            ...bundle.published,
            creationCostCoins: 30_000_000,
            updatedAt: new Date().toISOString(),
          };
          return saveConfigBundle('custom_gift_rules', upgraded, 'publish', bundle.published).published;
        }
      }
    } catch {
      // ignore migration check failure
    }
  }
  return bundle.published;
}

export function saveCustomGiftConfig(cfg: Partial<CustomGiftConfig>): CustomGiftConfig {
  const curr = getCustomGiftConfig();
  const next: CustomGiftConfig = {
    creationCostCoins: Math.max(100_000, Math.trunc(Number(cfg.creationCostCoins ?? curr.creationCostCoins))),
    activeDurationDays: Math.max(1, Math.min(365, Math.trunc(Number(cfg.activeDurationDays ?? curr.activeDurationDays)))),
    rechargePrivilegeDays: Math.max(1, Math.min(365, Math.trunc(Number(cfg.rechargePrivilegeDays ?? curr.rechargePrivilegeDays)))),
    updatedAt: new Date().toISOString(),
  };
  return saveConfigBundle('custom_gift_rules', next, 'publish', curr).published;
}

export function getIsoWeekInfo(date = new Date()): { weekKey: string; weekStartIso: string; weekEndsAt: number; prevWeekKey: string } {
  const utcMidnight = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utcMidnight.getUTCDay() || 7;
  const monday = new Date(utcMidnight);
  monday.setUTCDate(monday.getUTCDate() - (dayNum - 1));
  const nextMonday = new Date(monday);
  nextMonday.setUTCDate(nextMonday.getUTCDate() + 7);

  const thursday = new Date(monday);
  thursday.setUTCDate(monday.getUTCDate() + 3);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  const weekKey = `${thursday.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;

  const prevDate = new Date(monday.getTime() - 3 * 86_400_000);
  const prevThu = new Date(Date.UTC(prevDate.getUTCFullYear(), prevDate.getUTCMonth(), prevDate.getUTCDate()));
  const prevYearStart = new Date(Date.UTC(prevThu.getUTCFullYear(), 0, 1));
  const prevWeekNo = Math.ceil(((prevThu.getTime() - prevYearStart.getTime()) / 86_400_000 + 1) / 7);
  const prevWeekKey = `${prevThu.getUTCFullYear()}-W${String(prevWeekNo).padStart(2, '0')}`;

  return {
    weekKey,
    weekStartIso: monday.toISOString(),
    weekEndsAt: nextMonday.getTime(),
    prevWeekKey,
  };
}

export function recordRewardDelivery(params: {
  userId: string;
  sourceType: 'recharge_event' | 'weekly_star' | 'room_target_owner' | 'room_target_partner' | 'rocket' | 'daily_checkin';
  sourceRef: string;
  rewardName: string;
  rewardType: 'coins' | 'profile_frame' | 'entry_effect' | 'profile_theme' | 'chat_bubble' | 'custom_gift_privilege';
  rewardAmount?: number;
  assetId?: string;
  assetUrl?: string;
  expiresAt?: string;
  transactionId?: string;
}) {
  const id = `rew_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(`
    INSERT INTO reward_deliveries (
      id, user_id, source_type, source_ref, reward_name, reward_type,
      reward_amount, asset_id, asset_url, expires_at, transaction_id, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'delivered')
  `).run(
    id,
    params.userId,
    params.sourceType,
    params.sourceRef,
    params.rewardName.slice(0, 120),
    params.rewardType,
    Math.trunc(Number(params.rewardAmount || 0)),
    params.assetId || '',
    params.assetUrl || '',
    params.expiresAt || '',
    params.transactionId || ''
  );
  return id;
}

export function applyAssetRewardToUser(params: {
  userId: string;
  assetId: string;
  fallbackName: string;
  category: 'profile_frame' | 'entry_effect' | 'profile_theme' | 'chat_bubble';
  sourceType: 'recharge_event' | 'weekly_star';
  sourceRef: string;
  durationDays?: number;
}) {
  if (!params.assetId && !params.fallbackName) return null;
  const asset = params.assetId ? getAppAssetById(params.assetId) : null;
  const rewardName = asset?.name || params.fallbackName;
  const assetUrl = asset?.url || '';
  const days = Math.max(1, params.durationDays || 14);
  const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();

  if (params.category === 'profile_frame') {
    const frameKey = asset?.id || params.assetId || 'svip_frame_7';
    db.prepare(
      "UPDATE users SET equipped_frame = ?, selected_frame_id = ?, frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
    ).run(frameKey, frameKey, params.userId);
    db.prepare('INSERT INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, ?, ?)').run(
      `inv_${crypto.randomUUID()}`,
      params.userId,
      frameKey,
      expiresAt
    );
  } else if (params.category === 'entry_effect') {
    const entryKey = asset?.id || params.assetId || 'asset_entry_dragon';
    db.prepare('UPDATE users SET equipped_vehicle = ? WHERE id = ?').run(entryKey, params.userId);
    db.prepare('INSERT INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, ?, ?)').run(
      `inv_${crypto.randomUUID()}`,
      params.userId,
      entryKey,
      expiresAt
    );
  } else if (params.category === 'profile_theme') {
    const themeKey = asset?.id || params.assetId || 'asset_theme_sovereign';
    db.prepare('UPDATE users SET equipped_profile_theme = ? WHERE id = ?').run(themeKey, params.userId);
    db.prepare('INSERT INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, ?, ?)').run(
      `inv_${crypto.randomUUID()}`,
      params.userId,
      themeKey,
      expiresAt
    );
  } else if (params.category === 'chat_bubble') {
    const bubbleKey = asset?.id || params.assetId || 'asset_bubble_gold';
    db.prepare('UPDATE users SET equipped_chat_bubble = ? WHERE id = ?').run(bubbleKey, params.userId);
  }

  recordRewardDelivery({
    userId: params.userId,
    sourceType: params.sourceType,
    sourceRef: params.sourceRef,
    rewardName,
    rewardType: params.category,
    rewardAmount: 1,
    assetId: asset?.id || params.assetId,
    assetUrl,
    expiresAt,
  });

  return rewardName;
}

/**
 * Automatically delivers all unlocked cumulative Recharge Event tiers based strictly on
 * verified payment orders (`status = 'verified'`). Idempotent via `recharge_event_claims`.
 */
export function deliverEligibleRechargeRewardsForUser(userId: string): {
  rechargedTotal: number;
  newlyDeliveredTiers: string[];
} {
  const { published } = getRechargeEventBundle();
  const recharged = db
    .prepare("SELECT COALESCE(SUM(coins_amount), 0) as total FROM payment_orders WHERE user_id = ? AND status = 'verified'")
    .get(userId) as { total: number };
  const rechargedTotal = Number(recharged?.total || 0);

  if (!published.enabled) {
    return { rechargedTotal, newlyDeliveredTiers: [] };
  }

  const claims = db
    .prepare('SELECT tier_key FROM recharge_event_claims WHERE user_id = ?')
    .all(userId) as { tier_key: string }[];
  const claimedSet = new Set(claims.map((c) => c.tier_key));
  const newlyDeliveredTiers: string[] = [];

  for (const tier of published.tiers) {
    if (!tier.enabled || rechargedTotal < tier.coinsRequired || claimedSet.has(tier.key)) continue;

    db.transaction(() => {
      const ins = db
        .prepare('INSERT OR IGNORE INTO recharge_event_claims (user_id, tier_key) VALUES (?, ?)')
        .run(userId, tier.key);
      if (!ins || ins.changes === 0) return;

      if (tier.rewardCoins > 0) {
        const txId = `tx_${crypto.randomUUID()}`;
        db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(tier.rewardCoins, userId);
        db.prepare(
          'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(txId, userId, 'recharge_event', 'coins', tier.rewardCoins, `Recharge Event: ${tier.title}`);
        recordRewardDelivery({
          userId,
          sourceType: 'recharge_event',
          sourceRef: tier.key,
          rewardName: `${tier.title} Coins`,
          rewardType: 'coins',
          rewardAmount: tier.rewardCoins,
          transactionId: txId,
        });
      }

      if (tier.frameEnabled) {
        applyAssetRewardToUser({
          userId,
          assetId: tier.frameAssetId,
          fallbackName: tier.frameName || 'Exclusive Profile Frame',
          category: 'profile_frame',
          sourceType: 'recharge_event',
          sourceRef: tier.key,
          durationDays: 30,
        });
      }
      if (tier.entryEnabled) {
        applyAssetRewardToUser({
          userId,
          assetId: tier.entryAssetId,
          fallbackName: tier.entryName || 'Exclusive Entry Effect',
          category: 'entry_effect',
          sourceType: 'recharge_event',
          sourceRef: tier.key,
          durationDays: 30,
        });
      }
      if (tier.themeEnabled) {
        applyAssetRewardToUser({
          userId,
          assetId: tier.themeAssetId,
          fallbackName: tier.themeName || 'Special Profile Theme',
          category: 'profile_theme',
          sourceType: 'recharge_event',
          sourceRef: tier.key,
          durationDays: 30,
        });
      }
      if (tier.chatBubbleEnabled) {
        applyAssetRewardToUser({
          userId,
          assetId: tier.chatBubbleAssetId,
          fallbackName: tier.chatBubbleName || 'Premium Chat Bubble',
          category: 'chat_bubble',
          sourceType: 'recharge_event',
          sourceRef: tier.key,
          durationDays: 30,
        });
      }
      if (tier.customGiftPrivilegeEnabled && tier.customGiftPrivilegeDays > 0) {
        const currentUserRow = db
          .prepare('SELECT COALESCE(custom_gift_privilege_until, 0) as until_ms FROM users WHERE id = ?')
          .get(userId) as { until_ms: number } | undefined;
        const baseMs = Math.max(Date.now(), Number(currentUserRow?.until_ms || 0));
        const nextUntil = baseMs + tier.customGiftPrivilegeDays * 86_400_000;
        db.prepare('UPDATE users SET custom_gift_privilege_until = ? WHERE id = ?').run(nextUntil, userId);
        recordRewardDelivery({
          userId,
          sourceType: 'recharge_event',
          sourceRef: tier.key,
          rewardName: `Custom Gift Creation Privilege (${tier.customGiftPrivilegeDays} Days)`,
          rewardType: 'custom_gift_privilege',
          rewardAmount: tier.customGiftPrivilegeDays,
          expiresAt: new Date(nextUntil).toISOString(),
        });
      }

      newlyDeliveredTiers.push(tier.key);
    })();
  }

  return { rechargedTotal, newlyDeliveredTiers };
}

export function computeRoomWeeklyMetrics(roomId: string, weekStartIso: string, liveVisitorCount = 0) {
  const coinRow = db
    .prepare(
      `SELECT COALESCE(SUM(coins_spent), 0) as total_coins,
              COUNT(DISTINCT sender_id) as unique_gifters
       FROM gift_history
       WHERE room_id = ? AND created_at >= ?`
    )
    .get(roomId, weekStartIso) as { total_coins: number; unique_gifters: number };

  const chatterRow = db
    .prepare(
      `SELECT COUNT(DISTINCT user_id) as unique_chatters
       FROM room_messages
       WHERE room_id = ? AND created_at >= ?`
    )
    .get(roomId, weekStartIso) as { unique_chatters: number };

  const currentCoins = Number(coinRow?.total_coins || 0);
  const distinctActivity = Math.max(
    Number(coinRow?.unique_gifters || 0),
    Number(chatterRow?.unique_chatters || 0),
    Math.trunc(liveVisitorCount)
  );
  // Also count seats/contributors in the current activity window cleanly without inflation
  const seatCountRow = db
    .prepare('SELECT COUNT(*) as seated FROM room_seats WHERE room_id = ? AND user_id IS NOT NULL')
    .get(roomId) as { seated: number };
  const currentVisitors = Math.max(distinctActivity, Number(seatCountRow?.seated || 0));

  return {
    currentCoins,
    currentVisitors,
  };
}

export function getRoomTargetProgressForRoom(roomId: string, liveVisitorCount = 0) {
  const { published } = getRoomTargetsBundle();
  const { weekKey, weekStartIso, weekEndsAt, prevWeekKey } = getIsoWeekInfo();
  const room = db.prepare('SELECT id, title, owner_id, cover_url FROM rooms WHERE id = ?').get(roomId) as
    | { id: string; title: string; owner_id: string; cover_url: string }
    | undefined;
  if (!room) return null;

  const { currentCoins, currentVisitors } = computeRoomWeeklyMetrics(roomId, weekStartIso, liveVisitorCount);
  const enabledLevels = published.levels.filter((l) => l.enabled).sort((a, b) => a.level - b.level);

  let achievedLevel: RoomTargetLevelRow | null = null;
  for (const lvl of enabledLevels) {
    if (currentCoins >= lvl.roomCoins && currentVisitors >= lvl.roomVisitors) {
      achievedLevel = lvl;
    }
  }
  const nextLevel =
    enabledLevels.find((lvl) => lvl.level > (achievedLevel?.level || 0)) || enabledLevels[enabledLevels.length - 1] || null;

  const progressCoinsPct = nextLevel && nextLevel.roomCoins > 0 ? Math.min(100, Math.round((currentCoins / nextLevel.roomCoins) * 100)) : 100;
  const progressVisitorsPct =
    nextLevel && nextLevel.roomVisitors > 0 ? Math.min(100, Math.round((currentVisitors / nextLevel.roomVisitors) * 100)) : 100;
  const overallProgressPct = Math.round((progressCoinsPct + progressVisitorsPct) / 2);

  // Determine eligible room partners (admin/moderator roles or top contributors excluding owner)
  const rolePartners = db
    .prepare(
      `SELECT rr.user_id, u.username, u.unique_uid, u.avatar_url, rr.role
       FROM room_roles rr JOIN users u ON u.id = rr.user_id
       WHERE rr.room_id = ? AND rr.user_id != ?
       ORDER BY CASE WHEN rr.role = 'admin' THEN 0 ELSE 1 END, rr.user_id ASC`
    )
    .all(roomId, room.owner_id) as Array<{
    user_id: string;
    username: string;
    unique_uid: string;
    avatar_url: string;
    role: string;
  }>;

  const currentPayout = db
    .prepare('SELECT * FROM room_target_payouts WHERE week_key = ? AND room_id = ?')
    .get(weekKey, roomId) as Record<string, unknown> | undefined;

  const lastWeekPayout = db
    .prepare('SELECT * FROM room_target_payouts WHERE room_id = ? AND week_key != ? ORDER BY created_at DESC LIMIT 1')
    .get(roomId, weekKey) as Record<string, unknown> | undefined;

  return {
    roomId: room.id,
    roomTitle: room.title,
    ownerId: room.owner_id,
    weekKey,
    prevWeekKey,
    weekEndsAt,
    enabled: published.enabled,
    currentCoins,
    currentVisitors,
    achievedLevel: achievedLevel ? achievedLevel.level : 0,
    achievedRow: achievedLevel,
    nextRow: nextLevel,
    progressCoinsPct,
    progressVisitorsPct,
    overallProgressPct,
    eligiblePartnersCount: rolePartners.length,
    eligiblePartners: rolePartners.map((p) => ({
      userId: p.user_id,
      username: p.username,
      uniqueUid: p.unique_uid,
      avatarUrl: p.avatar_url,
      role: p.role,
    })),
    currentWeekPayout: currentPayout
      ? {
          weekKey: String(currentPayout.week_key),
          targetLevel: Number(currentPayout.target_level),
          ownerCoins: Number(currentPayout.owner_coins),
          partnerCoins: Number(currentPayout.partner_coins),
          partnerCount: Number(currentPayout.partner_count),
          status: String(currentPayout.status),
          createdAt: String(currentPayout.created_at),
        }
      : null,
    lastWeekResult: lastWeekPayout
      ? {
          weekKey: String(lastWeekPayout.week_key),
          targetLevel: Number(lastWeekPayout.target_level),
          ownerCoins: Number(lastWeekPayout.owner_coins),
          partnerCoins: Number(lastWeekPayout.partner_coins),
          partnerCount: Number(lastWeekPayout.partner_count),
          status: String(lastWeekPayout.status),
          createdAt: String(lastWeekPayout.created_at),
        }
      : null,
  };
}

/**
 * Atomic, duplicate-protected weekly Room Sport Target reward payout.
 * Can settle the current active week (when manually triggered by admin or end-of-week) for any specific room or all active rooms.
 */
export function settleRoomTargetsForWeek(weekKeyOverride?: string, targetRoomId?: string) {
  const { published } = getRoomTargetsBundle();
  if (!published.enabled) return { settledRooms: 0, totalCoinsPaid: 0, details: [] as Array<{ roomId: string; level: number; ownerCoins: number }> };

  const info = getIsoWeekInfo();
  const weekKey = weekKeyOverride || info.weekKey;
  const rooms = (targetRoomId
    ? db.prepare("SELECT id, title, owner_id FROM rooms WHERE id = ? AND is_active = 1").all(targetRoomId)
    : db.prepare("SELECT id, title, owner_id FROM rooms WHERE is_active = 1 AND owner_id != 'u_support'").all()) as Array<{
    id: string;
    title: string;
    owner_id: string;
  }>;

  let settledRooms = 0;
  let totalCoinsPaid = 0;
  const details: Array<{ roomId: string; level: number; ownerCoins: number }> = [];

  for (const r of rooms) {
    const existing = db
      .prepare('SELECT 1 FROM room_target_payouts WHERE week_key = ? AND room_id = ?')
      .get(weekKey, r.id);
    if (existing) continue;

    const progress = getRoomTargetProgressForRoom(r.id);
    if (!progress || !progress.achievedRow) continue;

    const row = progress.achievedRow;
    const partners = progress.eligiblePartners.slice(0, row.numberOfPartners);
    const partnerIds = partners.map((p) => p.userId);

    db.transaction(() => {
      const ins = db
        .prepare(
          `INSERT OR IGNORE INTO room_target_payouts (
            id, week_key, room_id, target_level, owner_id, owner_coins,
            partner_coins, partner_count, partners_json, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'delivered')`
        )
        .run(
          `rtp_${crypto.randomUUID().slice(0, 12)}`,
          weekKey,
          r.id,
          row.level,
          r.owner_id,
          row.ownerCoins,
          row.partnerCoins,
          partnerIds.length,
          JSON.stringify(partnerIds)
        );
      if (!ins || ins.changes === 0) return;

      if (row.ownerCoins > 0) {
        const txId = `tx_${crypto.randomUUID()}`;
        db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(row.ownerCoins, r.owner_id);
        db.prepare(
          'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(txId, r.owner_id, 'room_target_owner', 'coins', row.ownerCoins, `Room Target Lv.${row.level} Owner Reward (${weekKey})`);
        recordRewardDelivery({
          userId: r.owner_id,
          sourceType: 'room_target_owner',
          sourceRef: `${weekKey}:${r.id}:Lv${row.level}`,
          rewardName: `${r.title} · Lv.${row.level} Owner Target Reward`,
          rewardType: 'coins',
          rewardAmount: row.ownerCoins,
          transactionId: txId,
        });
        totalCoinsPaid += row.ownerCoins;
      }

      if (row.partnerCoins > 0) {
        for (const pUid of partnerIds) {
          const pTxId = `tx_${crypto.randomUUID()}`;
          db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(row.partnerCoins, pUid);
          db.prepare(
            'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
          ).run(pTxId, pUid, 'room_target_partner', 'coins', row.partnerCoins, `Room Target Lv.${row.level} Partner Reward (${weekKey})`);
          recordRewardDelivery({
            userId: pUid,
            sourceType: 'room_target_partner',
            sourceRef: `${weekKey}:${r.id}:Lv${row.level}`,
            rewardName: `${r.title} · Lv.${row.level} Partner Reward`,
            rewardType: 'coins',
            rewardAmount: row.partnerCoins,
            transactionId: pTxId,
          });
          totalCoinsPaid += row.partnerCoins;
        }
      }

      settledRooms += 1;
      details.push({ roomId: r.id, level: row.level, ownerCoins: row.ownerCoins });
    })();
  }

  return { settledRooms, totalCoinsPaid, details };
}
