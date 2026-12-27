import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { WebSocketServer, WebSocket } from 'ws';
import {
  db,
  initDatabase,
  ensureUserTasks,
  incrementUserTask,
  calculateUserLevel,
  getAppSetting,
  setAppSetting,
  flushWalSafe,
  persistUploadedMedia,
  deletePersistedUploadedMedia,
  getPersistedUploadedMedia,
} from './server/db.ts';
import {
  ALLOWED_SVIP_COLOR_IDS,
  calculateSvipLevelFromPoints,
} from './constants/svipStyles.ts';
import {
  VIP_ENTRY_DEFAULTS,
  getVipEntryDefault,
  resolveEffectiveVipLevel,
} from './constants/vipEntries.ts';
import { RoomGameEngine } from './server/roomGameEngine.ts';
import { createLiveGameEngine } from './server/liveGameEngine.ts';
import { autoRemoveImageBackground } from './server/bgRemover.ts';
import {
  DEFAULT_ROCKET_ADMIN_CONFIG,
  ROCKET_ENERGY_TARGET_COINS,
  getRocketAdminConfig,
  getRocketTierInfo,
  getRoomRocketStatus,
  launchReadyRocketInRoom,
  processRocketGiftInTransaction,
  resetRocketAdminConfig,
  saveRocketAdminConfig,
} from './server/rocketEngine.ts';
import {
  DEFAULT_ADDMAN_PERMISSIONS,
  applyAssetRewardToUser,
  deliverEligibleRechargeRewardsForUser,
  getAddmanPermissions,
  getAppAssetById,
  getCustomGiftConfig,
  getDailyCheckinBundle,
  getIsoWeekInfo,
  getRechargeEventBundle,
  getRoomTargetProgressForRoom,
  getRoomTargetsBundle,
  getWeeklyStarBundle,
  listAppAssets,
  recordRewardDelivery,
  saveAddmanPermissions,
  saveCustomGiftConfig,
  saveDailyCheckinBundle,
  saveRechargeEventBundle,
  saveRoomTargetsBundle,
  saveUploadedAppAssetDataUrl,
  saveWeeklyStarBundle,
  settleRoomTargetsForWeek,
  type AddmanPermissions,
  type AssetCategory,
} from './server/masterEvents.ts';

initDatabase();

function getPktDateInfo() {
  const offsetMs = 5 * 60 * 60 * 1000; // Asia/Karachi UTC+5
  const nowMs = Date.now();
  const pkt = new Date(nowMs + offsetMs);
  const yyyy = pkt.getUTCFullYear();
  const mm = String(pkt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(pkt.getUTCDate()).padStart(2, '0');
  const todayPkt = `${yyyy}-${mm}-${dd}`;
  const nextMidnightAtMs = Date.UTC(yyyy, pkt.getUTCMonth(), pkt.getUTCDate() + 1, 0, 0, 0) - offsetMs;
  return {
    todayPkt,
    nextResetAtMs: nextMidnightAtMs,
    nextResetInMs: Math.max(1000, nextMidnightAtMs - nowMs),
  };
}

const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || 'malikpk-dev-jwt-secret-change-in-prod';
const ORDER_HMAC_SECRET = process.env.ORDER_HMAC_SECRET || JWT_SECRET;
const ADMIN_PANEL_CODE = (() => {
  const raw = String(process.env.ADMIN_PANEL_CODE || '').trim();
  return raw.length >= 6 && raw !== 'Alig00015' ? raw : 'Alig0014';
})();
const DEFAULT_ADMIN_PANEL_EMAIL = 'rumistarofficial2000@gmail.com';
const AUTHORIZED_ADMIN_EMAILS = new Set<string>([
  'rumistarofficial2000@gmail.com',
  'officialmeharg@gmail.com',
]);
function isAuthorizedAdminEmail(email?: string | null): boolean {
  const normalized = String(email || '').trim().toLowerCase();
  return Boolean(normalized) && AUTHORIZED_ADMIN_EMAILS.has(normalized);
}
const ADDMAN_PANEL_CODE = process.env.ADDMAN_PANEL_CODE || 'Addman0014';

const FIREBASE_PROJECT_ID = (() => {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      if (parsed?.projectId) return String(parsed.projectId).trim();
    }
  } catch {
    // ignore
  }
  return String(process.env.FIREBASE_PROJECT_ID || '').trim();
})();

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedGoogleCerts: Record<string, string> = {};
let cachedGoogleCertsExpiresAt = 0;

async function getGoogleFirebaseCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedGoogleCertsExpiresAt > now && Object.keys(cachedGoogleCerts).length > 0) {
    return cachedGoogleCerts;
  }
  const response = await fetch(GOOGLE_SECURETOKEN_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Google Firebase public keys (${response.status})`);
  }
  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  cachedGoogleCerts = certs;
  cachedGoogleCertsExpiresAt = now + maxAgeSec * 1000;
  return certs;
}

interface VerifiedFirebaseToken {
  firebaseUid: string;
  email: string;
  name: string;
  picture: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseToken> {
  const raw = String(idToken || '').trim();
  if (!raw || raw.split('.').length !== 3) {
    throw new Error('Invalid Firebase ID token format');
  }
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Firebase project configuration is missing on server');
  }

  const decodedComplete = jwt.decode(raw, { complete: true }) as
    | { header?: { kid?: string; alg?: string } }
    | null;
  const kid = decodedComplete?.header?.kid;
  if (!kid) {
    throw new Error('Firebase ID token missing key ID');
  }

  let certs = await getGoogleFirebaseCerts(false);
  let cert = certs[kid];
  if (!cert) {
    certs = await getGoogleFirebaseCerts(true);
    cert = certs[kid];
  }
  if (!cert) {
    throw new Error('Unrecognized Firebase signing key');
  }

  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  const payload = jwt.verify(raw, cert, {
    algorithms: ['RS256'],
    audience: FIREBASE_PROJECT_ID,
    issuer: expectedIssuer,
    clockTolerance: 60,
  }) as jwt.JwtPayload & {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  const firebaseUid = String(payload.sub || '').trim();
  const email = String(payload.email || '').trim().toLowerCase();
  if (!firebaseUid || firebaseUid.length > 128) {
    throw new Error('Firebase token subject is invalid');
  }
  if (!email || !email.includes('@') || payload.email_verified !== true) {
    throw new Error('Verified Google email is required to sign in');
  }

  return {
    firebaseUid,
    email,
    name: String(payload.name || '').trim().slice(0, 32),
    picture: String(payload.picture || '').trim().slice(0, 500),
  };
}

function getUserOwnedItemIds(userId: string): string[] {
  try {
    const rows = db
      .prepare('SELECT DISTINCT item_id FROM user_inventory WHERE user_id = ? LIMIT 100')
      .all(userId) as Array<{ item_id?: string }>;
    return rows
      .map((r) => String(r.item_id || '').trim().slice(0, 80))
      .filter(Boolean);
  } catch {
    return [];
  }
}

type AdminPanelRole = 'super_admin' | 'addman';

const CUSTOM_UID_PRICE_COINS = 20_000_000;
const CUSTOM_UID_DURATION_DAYS = 15;
const CUSTOM_UID_DURATION_MS = CUSTOM_UID_DURATION_DAYS * 24 * 60 * 60 * 1000;
const CURATED_CUSTOM_UIDS = [
  '0007', '0077', '0786', '1010', '1111', '1122', '1234', '2026',
  '2222', '3030', '3333', '4321', '4444', '5050', '5555', '6666',
  '7070', '7777', '7788', '8080', '8888', '9090', '9900', '9999',
];

function generateFallbackRegularUid(): string {
  for (let i = 0; i < 40; i++) {
    const candidate = String(10000000 + Math.floor(Math.random() * 89999999));
    const exists = db.prepare('SELECT 1 FROM users WHERE unique_uid = ?').get(candidate);
    if (!exists) return candidate;
  }
  return String(Date.now()).slice(-8);
}

function expireElapsedCustomUids(specificUserId?: string) {
  const now = Date.now();
  const rows = specificUserId
    ? (db
        .prepare(
          'SELECT id, unique_uid, original_unique_uid FROM users WHERE id = ? AND custom_uid_expires_at > 0 AND custom_uid_expires_at <= ?'
        )
        .all(specificUserId, now) as Array<{ id: string; unique_uid: string; original_unique_uid?: string }>)
    : (db
        .prepare(
          'SELECT id, unique_uid, original_unique_uid FROM users WHERE custom_uid_expires_at > 0 AND custom_uid_expires_at <= ?'
        )
        .all(now) as Array<{ id: string; unique_uid: string; original_unique_uid?: string }>);

  for (const r of rows) {
    let restoreUid = String(r.original_unique_uid || '').trim();
    if (!restoreUid || /^\d{4}$/.test(restoreUid)) {
      restoreUid = generateFallbackRegularUid();
    } else {
      const conflict = db
        .prepare('SELECT id FROM users WHERE unique_uid = ? AND id != ?')
        .get(restoreUid, r.id);
      if (conflict) {
        restoreUid = generateFallbackRegularUid();
      }
    }
    db.prepare(
      "UPDATE users SET unique_uid = ?, original_unique_uid = '', custom_uid_expires_at = 0 WHERE id = ?"
    ).run(restoreUid, r.id);
  }
}

const FAMILY_LEVEL_THRESHOLDS = [
  0, // L1
  500_000, // L2
  2_000_000, // L3
  5_000_000, // L4
  12_000_000, // L5
  25_000_000, // L6
  50_000_000, // L7
  100_000_000, // L8
  200_000_000, // L9
  400_000_000, // L10
];

function calculateFamilyLevel(rawExp: number): number {
  const exp = Math.max(0, Math.floor(Number(rawExp || 0)));
  let level = 1;
  for (let i = FAMILY_LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    if (exp >= FAMILY_LEVEL_THRESHOLDS[i]) {
      level = i + 1;
      break;
    }
  }
  return Math.max(1, Math.min(10, level));
}

function getFamilyLevelProgress(rawExp: number) {
  const exp = Math.max(0, Math.floor(Number(rawExp || 0)));
  const level = calculateFamilyLevel(exp);
  if (level >= 10) {
    return { level: 10, nextLevelExp: FAMILY_LEVEL_THRESHOLDS[9], progressPct: 100 };
  }
  const currFloor = FAMILY_LEVEL_THRESHOLDS[level - 1] || 0;
  const nextFloor = FAMILY_LEVEL_THRESHOLDS[level] || currFloor;
  const span = Math.max(1, nextFloor - currFloor);
  const progressPct = Math.min(100, Math.max(0, Math.round(((exp - currFloor) / span) * 100)));
  return { level, nextLevelExp: nextFloor, progressPct };
}

const FAMILY_WEEKLY_TIERS: Array<{ rank: 1 | 2 | 3; label: string; rewardCoins: number }> = [
  { rank: 1, label: '1st Place Royal Family', rewardCoins: 5_000_000 },
  { rank: 2, label: '2nd Place Sovereign Family', rewardCoins: 2_500_000 },
  { rank: 3, label: '3rd Place Elite Family', rewardCoins: 1_300_000 },
];

const uploadsDir = path.resolve(process.cwd(), 'uploads');
const frameUploadsDir = path.join(uploadsDir, 'frames');
const bannerUploadsDir = path.join(uploadsDir, 'banners');
const roomUploadsDir = path.join(uploadsDir, 'rooms');
const musicUploadsDir = path.join(uploadsDir, 'music');
const vipEntryUploadsDir = path.join(uploadsDir, 'vip_entries');
const customGiftUploadsDir = path.join(uploadsDir, 'custom_gifts');
fs.mkdirSync(uploadsDir, { recursive: true });
fs.mkdirSync(frameUploadsDir, { recursive: true });
fs.mkdirSync(bannerUploadsDir, { recursive: true });
fs.mkdirSync(roomUploadsDir, { recursive: true });
fs.mkdirSync(musicUploadsDir, { recursive: true });
fs.mkdirSync(vipEntryUploadsDir, { recursive: true });
fs.mkdirSync(customGiftUploadsDir, { recursive: true });

interface RoomMusicState {
  roomId: string;
  trackId: string;
  trackName: string;
  audioUrl: string;
  isPlaying: boolean;
  positionSec: number;
  updatedAtMs: number;
  djUserId: string;
  djUsername: string;
}

const roomMusicMap = new Map<string, RoomMusicState>();

function getEffectiveRoomMusic(roomId: string): (RoomMusicState & { serverNowMs: number }) | null {
  const st = roomMusicMap.get(roomId);
  if (!st) return null;
  const now = Date.now();
  const elapsedSec = st.isPlaying ? Math.max(0, (now - st.updatedAtMs) / 1000) : 0;
  return {
    ...st,
    positionSec: Math.max(0, Number((st.positionSec + elapsedSec).toFixed(3))),
    updatedAtMs: now,
    serverNowMs: now,
  };
}

function cleanupRoomMusicFile(audioUrl: string) {
  if (!audioUrl || !audioUrl.startsWith('/uploads/music/')) return;
  try {
    const filePath = path.resolve(musicUploadsDir, path.basename(audioUrl));
    if (filePath.startsWith(musicUploadsDir + path.sep) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup errors
  }
  deletePersistedUploadedMedia(audioUrl);
}

const SVIP_UPLOADED_FRAME_ASSETS: Record<number, string> = {
  1: '/assets/frames/svip_1_horse.webp?v=4',
  2: '/assets/frames/svip_2_eagle.webp?v=4',
  3: '/assets/frames/svip_3_tiger.webp?v=4',
  4: '/assets/frames/svip_4_lion.webp?v=4',
  5: '/assets/frames/svip_5_wolf.webp?v=4',
  6: '/assets/frames/svip_6_phoenix.webp?v=4',
  7: '/assets/frames/svip_7_dragon.webp?v=4',
};

function getDefaultSvipFrameUrl(svipLevel: number): string {
  const lvl = Math.max(1, Math.min(7, Math.trunc(svipLevel || 1)));
  return SVIP_UPLOADED_FRAME_ASSETS[lvl] || SVIP_UPLOADED_FRAME_ASSETS[1];
}

function mapVipEntryRow(row: Record<string, unknown>) {
  const lvl = Math.max(1, Math.min(7, Math.trunc(Number(row.vip_level || 1))));
  const def = getVipEntryDefault(lvl);
  return {
    vipLevel: lvl,
    entryName: String(row.entry_name || def.entryName),
    subtitle: String(row.subtitle || def.subtitle),
    imageUrl: String(row.image_url || def.imageUrl),
    videoUrl: String(row.video_url || def.videoUrl),
    soundUrl: String(row.sound_url || def.soundUrl),
    duration: Number.isFinite(Number(row.duration)) ? Math.max(2, Math.min(15, Number(row.duration))) : def.duration,
    soundVolume: Number.isFinite(Number(row.sound_volume))
      ? Math.max(0, Math.min(1, Number(row.sound_volume)))
      : def.soundVolume,
    enabled: Boolean(Number(row.enabled ?? 1)),
    updatedAt: String(row.updated_at || ''),
  };
}

function getAllVipEntries() {
  const rows = db.prepare('SELECT * FROM vip_entries WHERE vip_level BETWEEN 1 AND 7 ORDER BY vip_level ASC').all() as Record<string, unknown>[];
  if (rows.length === 7) return rows.map(mapVipEntryRow);
  const byLevel = new Map(rows.map((r) => [Number(r.vip_level), mapVipEntryRow(r)]));
  return VIP_ENTRY_DEFAULTS.map((d) => byLevel.get(d.vipLevel) || { ...d, enabled: true, updatedAt: '' });
}

function getVipEntryByLevel(vipLevel: number) {
  const lvl = Math.max(1, Math.min(7, Math.trunc(vipLevel)));
  const row = db.prepare('SELECT * FROM vip_entries WHERE vip_level = ?').get(lvl) as Record<string, unknown> | undefined;
  if (row) return mapVipEntryRow(row);
  const def = getVipEntryDefault(lvl);
  return { ...def, enabled: true, updatedAt: '' };
}

function removeUploadedVipEntryFile(fileUrl: string) {
  if (!fileUrl || !fileUrl.startsWith('/uploads/vip_entries/')) return;
  const base = path.basename(fileUrl);
  const resolved = path.resolve(vipEntryUploadsDir, base);
  if (!resolved.startsWith(vipEntryUploadsDir + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
  } catch {
    // ignore cleanup errors
  }
  deletePersistedUploadedMedia(fileUrl);
}

function saveAdminGiftMediaDataUrl(dataUrl: string): { url: string; isVideo: boolean } | null {
  const raw = String(dataUrl || '').trim();
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif)|video\/(?:mp4|webm));base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const extMap: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
  };
  const ext = extMap[mime];
  if (!ext) return null;
  const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  const isVideo = mime.startsWith('video/');
  const maxBytes = isVideo ? 18 * 1024 * 1024 : 5 * 1024 * 1024;
  if (buf.length === 0 || buf.length > maxBytes) return null;
  const filename = `admin_gift_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const destPath = path.resolve(customGiftUploadsDir, filename);
  if (!destPath.startsWith(customGiftUploadsDir + path.sep)) return null;
  fs.writeFileSync(destPath, buf);
  return { url: `/uploads/custom_gifts/${filename}`, isVideo };
}

interface UserFrameRoleFlags {
  superAdmin?: boolean;
  official?: boolean;
  cs?: boolean;
  guide?: boolean;
  coinSeller?: boolean;
}

const SPECIAL_ROLE_FRAME_SET = new Set([
  'super_admin_frame',
  'official_frame',
  'cs_frame',
  'guide_frame',
  'coin_seller_frame',
]);

// Global fresh-start reset cutoff (2026-12-27T09:18:00.000Z):
// Pre-reset Cloud Firestore docs (updatedAtMs < epoch) never restore old SVIP, levels, coins,
// diamonds, SVIP/store frames, entries, or families — while preserving Seller IDs/coins,
// CP Hearts, DPs, Rooms, custom UIDs, and Role Badges. Recharges after this epoch persist normally.
const GLOBAL_FRESH_RESET_EPOCH_MS = 1798363080000;

function resolvePreservedRoleFrameFromSnap(snap: Record<string, unknown> | null): string {
  if (!snap) return '';
  const nowMs = Date.now();
  const candidate = String(snap.selectedFrameId || snap.equippedFrame || '').trim().slice(0, 80);
  if (candidate && SPECIAL_ROLE_FRAME_SET.has(candidate)) {
    if (candidate === 'super_admin_frame' && snap.superAdminBadge) return candidate;
    if (candidate === 'coin_seller_frame' && snap.coinSellerBadge) return candidate;
    if (candidate === 'official_frame' && Number(snap.officialBadgeUntil || 0) > nowMs) return candidate;
    if (candidate === 'cs_frame' && Number(snap.csBadgeUntil || 0) > nowMs) return candidate;
    if (candidate === 'guide_frame' && Number(snap.guideBadgeUntil || 0) > nowMs) return candidate;
  }
  if (snap.superAdminBadge) return 'super_admin_frame';
  if (snap.coinSellerBadge) return 'coin_seller_frame';
  if (Number(snap.officialBadgeUntil || 0) > nowMs) return 'official_frame';
  if (Number(snap.csBadgeUntil || 0) > nowMs) return 'cs_frame';
  if (Number(snap.guideBadgeUntil || 0) > nowMs) return 'guide_frame';
  return '';
}

function mapSvipFrameRow(
  row: Record<string, unknown>,
  userSvipLevel = 0,
  roleFlags: boolean | UserFrameRoleFlags = false
) {
  const flags: UserFrameRoleFlags =
    typeof roleFlags === 'boolean' ? { superAdmin: roleFlags } : roleFlags || {};
  const id = String(row.id);
  const svipLevel = Number(row.svip_level || 1);
  let unlocked = userSvipLevel >= svipLevel;
  if (id === 'super_admin_frame') unlocked = Boolean(flags.superAdmin);
  else if (id === 'official_frame') unlocked = Boolean(flags.official);
  else if (id === 'cs_frame') unlocked = Boolean(flags.cs || flags.superAdmin);
  else if (id === 'guide_frame') unlocked = Boolean(flags.guide || flags.superAdmin);
  else if (id === 'coin_seller_frame') unlocked = Boolean(flags.coinSeller);
  return {
    id,
    name: String(row.name),
    svipLevel,
    assetUrl: String(row.asset_url || getDefaultSvipFrameUrl(svipLevel)),
    primaryColor: String(row.primary_color || '#fbbf24'),
    glowColor: String(row.glow_color || 'rgba(251,191,36,0.72)'),
    animationStyle: String(row.animation_style || 'crown_glow'),
    isEnabled: Boolean(row.is_enabled),
    sortOrder: Number(row.sort_order || svipLevel),
    unlocked,
  };
}

function getSvipFramesCatalog(
  includeDisabled = false,
  userSvipLevel = 0,
  roleFlags: boolean | UserFrameRoleFlags = false
) {
  const flags: UserFrameRoleFlags =
    typeof roleFlags === 'boolean' ? { superAdmin: roleFlags } : roleFlags || {};
  const rows = db
    .prepare(
      `SELECT * FROM svip_frames ${includeDisabled ? '' : 'WHERE is_enabled = 1'} ORDER BY svip_level ASC, sort_order ASC`
    )
    .all() as Record<string, unknown>[];
  return rows
    .filter((r) => {
      if (includeDisabled) return true;
      const id = String(r.id);
      if (id === 'super_admin_frame') return Boolean(flags.superAdmin);
      if (id === 'official_frame') return Boolean(flags.official);
      if (id === 'coin_seller_frame') return Boolean(flags.coinSeller);
      return true;
    })
    .map((r) => mapSvipFrameRow(r, userSvipLevel, flags));
}

function syncUserSvipFrame(uid: string, nextSvipLevel: number) {
  const fresh = db
    .prepare(
      'SELECT svip_level, selected_frame_id, frame_status, frame_equipped, equipped_frame, super_admin_badge, official_badge_until, cs_badge_until, guide_badge_until, coin_seller_badge FROM users WHERE id = ?'
    )
    .get(uid) as
    | {
        svip_level: number;
        selected_frame_id?: string;
        frame_status?: string;
        frame_equipped?: number;
        equipped_frame?: string;
        super_admin_badge?: number;
        official_badge_until?: number;
        cs_badge_until?: number;
        guide_badge_until?: number;
        coin_seller_badge?: number;
      }
    | undefined;
  if (!fresh) return;

  const clampedSvip = Math.max(0, Math.min(7, Math.trunc(nextSvipLevel)));
  const currentSelected = String(fresh.selected_frame_id || fresh.equipped_frame || '');
  const explicitlyRemoved = fresh.frame_status === 'removed' && Number(fresh.frame_equipped || 0) === 0;
  const nowMs = Date.now();

  // Never overwrite an active exclusive role frame grant via SVIP tier sync
  if (
    (currentSelected === 'super_admin_frame' && Number(fresh.super_admin_badge || 0) === 1) ||
    (currentSelected === 'official_frame' && Number(fresh.official_badge_until || 0) > nowMs) ||
    (currentSelected === 'cs_frame' && Number(fresh.cs_badge_until || 0) > nowMs) ||
    (currentSelected === 'guide_frame' && Number(fresh.guide_badge_until || 0) > nowMs) ||
    (currentSelected === 'coin_seller_frame' && Number(fresh.coin_seller_badge || 0) === 1)
  ) {
    return;
  }

  if (clampedSvip >= 1) {
    // Check if currently selected SVIP frame exceeds new level (ignoring exclusive role frames)
    const currentFrameRow =
      currentSelected && !SPECIAL_ROLE_FRAME_SET.has(currentSelected)
        ? (db.prepare('SELECT svip_level FROM svip_frames WHERE id = ?').get(currentSelected) as { svip_level: number } | undefined)
        : undefined;

    if (currentFrameRow && currentFrameRow.svip_level > clampedSvip) {
      // Downgrade: auto-select highest unlocked SVIP frame
      const fallbackFrame = db
        .prepare("SELECT id FROM svip_frames WHERE is_enabled = 1 AND svip_level <= 7 AND svip_level <= ? ORDER BY svip_level DESC LIMIT 1")
        .get(clampedSvip) as { id: string } | undefined;
      const nextId = fallbackFrame?.id || `svip_frame_${clampedSvip}`;
      db.prepare(
        "UPDATE users SET selected_frame_id = ?, equipped_frame = ?, frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
      ).run(nextId, nextId, uid);
      return;
    }

    // Upgrade or newly unlocked: if user has not explicitly removed frame, auto-equip highest unlocked or matching SVIP tier frame
    if (!explicitlyRemoved && (!currentSelected || currentSelected.startsWith('svip_frame_'))) {
      const targetFrame = db
        .prepare("SELECT id FROM svip_frames WHERE is_enabled = 1 AND svip_level <= 7 AND svip_level <= ? ORDER BY svip_level DESC, sort_order ASC LIMIT 1")
        .get(clampedSvip) as { id: string } | undefined;
      const nextId = targetFrame?.id || `svip_frame_${clampedSvip}`;
      db.prepare(
        "UPDATE users SET selected_frame_id = ?, equipped_frame = ?, frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
      ).run(nextId, nextId, uid);
    }
  } else if (currentSelected.startsWith('svip_frame_')) {
    db.prepare(
      "UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_status = 'locked', frame_equipped = 0 WHERE id = ?"
    ).run(uid);
  }
}

function saveFrameAssetFromDataUrl(dataUrl: string): string | null {
  const match = String(dataUrl || '').match(/^data:image\/(png|webp|gif|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > 6_000_000) return null;
  const filename = `frame_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const destPath = path.resolve(frameUploadsDir, filename);
  if (!destPath.startsWith(frameUploadsDir + path.sep)) return null;
  fs.writeFileSync(destPath, buf);
  const publicUrl = `/uploads/frames/${filename}`;
  persistUploadedMedia(publicUrl, buf, `image/${rawExt === 'jpg' ? 'jpeg' : rawExt}`);
  flushWalSafe('PASSIVE');
  return publicUrl;
}

function saveBannerImageFromDataUrl(dataUrl: string): string | null {
  const trimmed = String(dataUrl || '').trim();
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/')) {
    return trimmed;
  }
  const match = trimmed.match(/^data:image\/(png|webp|gif|jpeg|jpg|bmp|avif);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > 10_000_000) return null;
  const filename = `banner_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
  fs.writeFileSync(path.join(bannerUploadsDir, filename), buf);
  return `/uploads/banners/${filename}`;
}

function saveRoomCoverFromDataUrl(dataUrl: string): string | null {
  const match = String(dataUrl || '').match(/^data:image\/(png|webp|gif|jpeg|jpg|bmp|avif);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > 10_000_000) return null;
  const filename = `room_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
  fs.mkdirSync(roomUploadsDir, { recursive: true });
  fs.writeFileSync(path.join(roomUploadsDir, filename), buf);
  const publicUrl = `/uploads/rooms/${filename}`;
  persistUploadedMedia(publicUrl, buf, `image/${rawExt === 'jpg' ? 'jpeg' : rawExt}`);
  return publicUrl;
}

function saveAvatarFromDataUrl(dataUrl: string): string | null {
  const match = /^data:image\/(png|jpeg|jpg|webp|gif|bmp|avif|heic|heif);base64,([A-Za-z0-9+/=]+)$/i.exec(
    String(dataUrl || '').trim()
  );
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const buf = Buffer.from(match[2], 'base64');
  if (buf.byteLength === 0 || buf.byteLength > 10 * 1024 * 1024) return null;
  fs.mkdirSync(uploadsDir, { recursive: true });
  const fileName = `avatar_${crypto.randomUUID()}.${ext}`;
  const destPath = path.resolve(uploadsDir, fileName);
  if (!destPath.startsWith(uploadsDir + path.sep)) return null;
  fs.writeFileSync(destPath, buf);
  const publicUrl = `/uploads/${fileName}`;
  persistUploadedMedia(publicUrl, buf, `image/${rawExt === 'jpg' ? 'jpeg' : rawExt}`);
  return publicUrl;
}

function isLocalUploadAvailable(publicUrl: string): boolean {
  const cleanUrl = String(publicUrl || '').trim().split('?')[0];
  if (!cleanUrl.startsWith('/uploads/')) return false;
  const rel = cleanUrl.slice('/uploads/'.length);
  if (!rel || rel.includes('..')) return false;
  const diskPath = path.resolve(uploadsDir, rel);
  if (diskPath.startsWith(uploadsDir + path.sep) && fs.existsSync(diskPath)) {
    return true;
  }
  return Boolean(getPersistedUploadedMedia(cleanUrl));
}

function mapHomeBannerRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    imageUrl: String(row.image_url),
    isActive: Boolean(row.is_active),
    displayOrder: Number(row.display_order || 0),
    title: String(row.title || ''),
    description: String(row.description || ''),
    bannerType: String(row.banner_type || 'custom') as 'weekly_star' | 'recharge_event' | 'room_target' | 'christmas_event' | 'custom',
    targetView: String(row.target_view || 'none') as 'weekly_star' | 'recharge_event' | 'room_target' | 'christmas_event' | 'none',
    status: (String(row.status || 'published') === 'draft' ? 'draft' : 'published') as 'draft' | 'published',
    createdAt: String(row.created_at || ''),
  };
}

function getHomeBanners(onlyActive = true) {
  const rows = db
    .prepare(
      `SELECT * FROM home_banners ${
        onlyActive ? "WHERE is_active = 1 AND COALESCE(status, 'published') = 'published'" : ''
      } ORDER BY display_order ASC, created_at ASC`
    )
    .all() as Record<string, unknown>[];
  return rows.map(mapHomeBannerRow);
}

interface JwtPayload {
  userId: string;
}

interface AuthedRequest extends express.Request {
  authUser?: Record<string, unknown>;
  adminRole?: AdminPanelRole;
}

function recordAdminAuditLog(
  req: express.Request | null,
  action: string,
  target = '',
  details = '',
  explicitRole?: AdminPanelRole
) {
  try {
    const authed = req as AuthedRequest | null;
    const actorRole = explicitRole || authed?.adminRole || 'super_admin';
    const actorUserId = String(authed?.authUser?.id || actorRole);
    const actorName = String(
      authed?.authUser?.username || (actorRole === 'addman' ? 'Addman Asset Manager' : 'Super Admin')
    );
    db.prepare(
      `INSERT INTO admin_audit_logs (id, actor_role, actor_user_id, actor_name, action, target, details)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `aud_${crypto.randomUUID().slice(0, 12)}`,
      actorRole,
      actorUserId,
      actorName.slice(0, 64),
      String(action || '').slice(0, 80),
      String(target || '').slice(0, 120),
      String(details || '').slice(0, 240)
    );
  } catch {
    // never crash request flow if audit log write fails
  }
}

function getUserMedals(row: Record<string, unknown>) {
  const userLevel = Number(row.user_level || 1);
  const svipLevel = Number(row.svip_level || 0);
  const popularity = Number(row.popularity || 0);
  const hasSuperAdmin = Boolean(Number(row.super_admin_badge || 0));
  const base = [
    { id: 'medal_expert', title: 'Medal Expert', icon: '🏆', color: 'from-emerald-400 to-amber-400', unlocked: userLevel >= 5 },
    { id: 'mic_star', title: 'Mic Star', icon: '🎙️', color: 'from-violet-500 to-fuchsia-500', unlocked: userLevel >= 10 },
    { id: 'top_admin', title: 'Top Room Admin', icon: '👑', color: 'from-amber-400 to-rose-500', unlocked: row.role === 'admin' || userLevel >= 15 },
    { id: 'room_star', title: 'Room Star', icon: '🏛️', color: 'from-purple-500 to-indigo-500', unlocked: popularity >= 5000 },
    { id: 'lucky_77', title: 'Lucky 77 Pro', icon: '🎰', color: 'from-yellow-400 to-orange-500', unlocked: userLevel >= 20 },
    { id: 'gift_hero', title: 'Gift Hero', icon: '💝', color: 'from-rose-400 to-amber-400', unlocked: svipLevel >= 1 || popularity >= 10000 },
  ];
  if (hasSuperAdmin) {
    return [
      { id: 'super_admin_medal', title: 'Super Admin', icon: '👑', color: 'from-fuchsia-500 via-purple-600 to-amber-400', unlocked: true },
      ...base,
    ];
  }
  return base;
}

function formatRemainingDuration(ms: number): string {
  if (ms <= 0) return '0 mins';
  const totalMinutes = Math.ceil(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours} hour${hours === 1 ? '' : 's'}`;
  return `${mins} min${mins === 1 ? '' : 's'}`;
}

function resolveUserBanState(userId: string): {
  isBanned: boolean;
  banReason: string;
  bannedUntil: number;
  remainingMs: number;
  remainingText: string;
} {
  const row = db
    .prepare('SELECT is_banned, ban_reason, banned_until FROM users WHERE id = ?')
    .get(userId) as
    | { is_banned: number; ban_reason?: string; banned_until?: number }
    | undefined;
  if (!row || !row.is_banned) {
    return {
      isBanned: false,
      banReason: '',
      bannedUntil: 0,
      remainingMs: 0,
      remainingText: '',
    };
  }
  const bannedUntil = Number(row.banned_until || 0);
  if (bannedUntil > 0 && Date.now() >= bannedUntil) {
    // Auto-unblock once timer expires
    db.prepare("UPDATE users SET is_banned = 0, ban_reason = '', banned_until = 0 WHERE id = ?").run(userId);
    db.prepare('INSERT INTO notifications (id, user_id, type, title, body) VALUES (?, ?, ?, ?, ?)').run(
      `notif_${crypto.randomUUID()}`,
      userId,
      'account_unblocked',
      'User ID Unblocked Automatically',
      'Your block duration has ended and your User ID has been automatically unblocked. Welcome back!'
    );
    return {
      isBanned: false,
      banReason: '',
      bannedUntil: 0,
      remainingMs: 0,
      remainingText: '',
    };
  }

  const remainingMs = bannedUntil > 0 ? Math.max(0, bannedUntil - Date.now()) : 0;
  const remainingText =
    bannedUntil > 0 ? `Auto-unblock in ${formatRemainingDuration(remainingMs)}` : 'Manual Admin unblock required';
  return {
    isBanned: true,
    banReason: String(row.ban_reason || 'Blocked by Administrator'),
    bannedUntil,
    remainingMs,
    remainingText,
  };
}

function normalizePhoneNumber(input: string): string {
  const raw = String(input || '').trim();
  if (!raw) return '';
  let cleaned = raw.replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2);
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  if (digits.length === 11 && digits.startsWith('03')) {
    return `+92${digits.slice(1)}`;
  }
  if (digits.length === 13 && digits.startsWith('9203')) {
    return `+92${digits.slice(3)}`;
  }
  return `+${digits}`;
}

function hashSellerPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySellerPassword(password: string, storedHash: string): boolean {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function normalizeSellerWhatsapp(input: string): string {
  const raw = String(input || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 16) return '';
  if (digits.length === 11 && digits.startsWith('03')) {
    return `+92-${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('92')) {
    return `+92-${digits.slice(2)}`;
  }
  return `+${digits}`;
}

function getUserSafe(userId: string) {
  expireElapsedCustomUids(userId);
  const banState = resolveUserBanState(userId);
  const row = db
    .prepare(
      `SELECT u.id, u.unique_uid, u.username, u.phone, u.email, u.avatar_url, u.bio, u.country, u.language, u.role,
              u.vip_level, u.svip_level, u.svip_points, u.user_level, u.exp, u.coins, u.demo_points, u.diamonds, u.popularity,
              u.streak_days, u.last_checkin_date, u.gender, u.age, u.equipped_frame, u.selected_frame_id,
              u.frame_status, u.frame_equipped, u.equipped_vehicle, u.selected_entry_id, u.name_color,
              u.entry_show_others, u.entry_play_sound, u.entry_sound_volume, u.super_admin_badge, u.admin_badge,
              u.coin_seller_badge, u.seller_whatsapp, u.seller_orders_3d, u.seller_coins,
              u.seller_assigned_total, u.seller_frozen, u.seller_password_hash, u.seller_hide_balance,
              u.cs_badge_until, u.official_badge_until, u.guide_badge_until,
              u.equipped_chat_bubble, u.equipped_profile_theme, u.custom_gift_privilege_until,
              u.hide_online_visitor, u.original_unique_uid, u.custom_uid_expires_at, u.firebase_uid,
              u.base_gift_sent,
              u.family_id, u.visitors_count, u.cash_balance, u.last_svip_bonus_date, u.is_banned, u.ban_reason, u.banned_until, u.created_at,
              f.name as family_name, f.code as family_code, f.level as family_level
       FROM users u
       LEFT JOIN families f ON f.id = u.family_id
       WHERE u.id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) return null;

  const realProfileVisitorsRow = db
    .prepare('SELECT COUNT(*) as c FROM profile_visitors WHERE profile_user_id = ?')
    .get(userId) as { c: number } | undefined;

  const followers = db
    .prepare('SELECT COUNT(*) as c FROM follows WHERE following_id = ?')
    .get(userId) as { c: number };
  const following = db
    .prepare('SELECT COUNT(*) as c FROM follows WHERE follower_id = ?')
    .get(userId) as { c: number };

  const liveGiftSentRow = db
    .prepare('SELECT COALESCE(SUM(coins_spent), 0) as total FROM gift_history WHERE sender_id = ?')
    .get(userId) as { total: number } | undefined;
  const totalGiftSent = Number(row.base_gift_sent || 0) + Number(liveGiftSentRow?.total || 0);

  const activeCpRow = db
    .prepare(
      `SELECT r.level, r.exp, r.ring_id,
              u.firebase_uid as partner_firebase_uid,
              COALESCE(NULLIF(u.original_unique_uid, ''), u.unique_uid) as partner_unique_uid
       FROM cp_relations r
       JOIN users u ON u.id = CASE WHEN r.user_a = ? THEN r.user_b ELSE r.user_a END
       WHERE r.type = 'cp' AND r.status = 'accepted' AND (r.user_a = ? OR r.user_b = ?)
       ORDER BY r.exp DESC, r.level DESC
       LIMIT 1`
    )
    .get(userId, userId, userId) as
    | {
        level?: number;
        exp?: number;
        ring_id?: string;
        partner_firebase_uid?: string;
        partner_unique_uid?: string;
      }
    | undefined;

  const svipLevel = Number(row.svip_level || 0);
  const rawFrameEquipped = row.frame_equipped !== undefined ? Number(row.frame_equipped) : 0;
  const rawSelected = String(row.selected_frame_id || row.equipped_frame || '');
  const rawStatus = String(row.frame_status || (rawFrameEquipped ? 'equipped' : 'none'));
  const frameEquipped = rawStatus === 'removed' || rawStatus === 'locked' ? false : rawFrameEquipped === 1;
  const activeFrame = frameEquipped ? rawSelected : '';
  const nowMs = Date.now();
  const csBadgeUntil = Number(row.cs_badge_until || 0);
  const officialBadgeUntil = Number(row.official_badge_until || 0);
  const guideBadgeUntil = Number(row.guide_badge_until || 0);

  return {
    id: row.id,
    uniqueUid: row.unique_uid,
    originalUniqueUid: String(row.original_unique_uid || ''),
    firebaseUid: String(row.firebase_uid || ''),
    username: row.username,
    phone: String(row.phone || ''),
    email: row.email,
    avatarUrl: row.avatar_url,
    bio: row.bio,
    country: row.country,
    language: row.language,
    role: row.role,
    vipLevel: row.vip_level,
    svipLevel,
    svipPoints: Number(row.svip_points || 0),
    userLevel: row.user_level,
    exp: row.exp,
    coins: row.coins,
    demoPoints: row.demo_points !== undefined && row.demo_points !== null ? Number(row.demo_points) : 10000,
    diamonds: row.diamonds,
    popularity: row.popularity,
    totalGiftSent,
    cpPartnerFirebaseUid: String(activeCpRow?.partner_firebase_uid || ''),
    cpPartnerUniqueUid: String(activeCpRow?.partner_unique_uid || ''),
    cpLevel: Number(activeCpRow?.level || 0),
    cpExp: Number(activeCpRow?.exp || 0),
    cpRingId: String(activeCpRow?.ring_id || ''),
    streakDays: row.streak_days,
    lastCheckinDate: row.last_checkin_date,
    gender: String(row.gender || 'Male'),
    age: Number(row.age || 24),
    equippedFrame: activeFrame,
    selectedFrameId: rawSelected,
    frameStatus: rawStatus as 'none' | 'equipped' | 'removed' | 'locked',
    frameEquipped,
    equippedVehicle: String(row.equipped_vehicle || ''),
    nameColor: String(row.name_color || ''),
    familyId: String(row.family_id || ''),
    familyName: String(row.family_name || ''),
    familyCode: String(row.family_code || ''),
    familyLevel: Number(row.family_level || 1),
    visitorsCount: Number(realProfileVisitorsRow?.c || 0),
    cashBalance: Number(row.cash_balance || 0),
    lastSvipBonusDate: String(row.last_svip_bonus_date || ''),
    medals: getUserMedals(row),
    isBanned: banState.isBanned,
    banReason: banState.banReason,
    bannedUntil: banState.bannedUntil,
    banRemainingText: banState.remainingText,
    createdAt: row.created_at,
    followersCount: followers.c,
    followingCount: following.c,
    entryShowOthers: row.entry_show_others !== undefined ? Boolean(Number(row.entry_show_others)) : true,
    entryPlaySound: row.entry_play_sound !== undefined ? Boolean(Number(row.entry_play_sound)) : true,
    entrySoundVolume:
      row.entry_sound_volume !== undefined ? Math.max(0, Math.min(1, Number(row.entry_sound_volume))) : 0.85,
    superAdminBadge: Boolean(Number(row.super_admin_badge || 0)),
    adminBadge: Boolean(Number(row.admin_badge || 0)),
    coinSellerBadge: Boolean(Number(row.coin_seller_badge || 0)),
    csBadgeUntil,
    officialBadgeUntil,
    guideBadgeUntil,
    csBadgeActive: csBadgeUntil > nowMs,
    officialBadgeActive: officialBadgeUntil > nowMs || activeFrame === 'official_frame',
    guideBadgeActive: guideBadgeUntil > nowMs,
    sellerWhatsapp: String(row.seller_whatsapp || ''),
    sellerOrders3d: Number(row.seller_orders_3d || 0),
    sellerCoins: Number(row.seller_coins || 0),
    sellerAssignedTotal: Number(row.seller_assigned_total || 0),
    sellerFrozen: Boolean(Number(row.seller_frozen || 0)),
    sellerHasPassword: Boolean(String(row.seller_password_hash || '').trim()),
    sellerHideBalance: row.seller_hide_balance !== undefined ? Boolean(Number(row.seller_hide_balance)) : true,
    selectedEntryId: String(row.selected_entry_id || ''),
    equippedChatBubble: String(row.equipped_chat_bubble || ''),
    equippedProfileTheme: String(row.equipped_profile_theme || ''),
    customGiftPrivilegeUntil: Number(row.custom_gift_privilege_until || 0),
    hideOnlineVisitor: svipLevel >= 6 && Boolean(Number(row.hide_online_visitor || 0)),
    customUidExpiresAt: Number(row.custom_uid_expires_at || 0),
    isCustomUid:
      Number(row.custom_uid_expires_at || 0) > nowMs || /^\d{2,4}$/.test(String(row.unique_uid || '').trim()),
  };
}

function parseRoomTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((t) => String(t).trim()).filter(Boolean).slice(0, 4);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((t) => String(t).trim()).filter(Boolean).slice(0, 4);
      }
    } catch {
      return raw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 4);
    }
  }
  return [];
}

function normalizeRoomTagsInput(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    const clean = String(item || '').replace(/[#<>]/g, '').trim().slice(0, 18);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 4) break;
  }
  return out;
}

const FAKE_SYSTEM_USER_IDS = new Set([
  'u_admin',
  'u_support',
  'u_rumi_official',
  'u_malik',
  'u_zara',
  'u_hamza',
  'u_ayla',
]);
let isUserOnlineInRoomFn: (roomId: string, uid: string) => boolean = () => false;
let isUserOnlineGloballyFn: (uid: string) => boolean = () => false;
let removeUserFromAllGamesFn: (uid: string) => void = () => {};

function getRoomSnapshot(roomId: string) {
  const room = db
    .prepare(
      `SELECT r.*, u.username as owner_name, u.avatar_url as owner_avatar, u.unique_uid as owner_uid,
              u.svip_level as owner_svip, u.user_level as owner_level, u.equipped_frame as owner_frame,
              u.selected_frame_id as owner_selected_frame, u.frame_equipped as owner_frame_equipped, u.name_color as owner_name_color,
              u.super_admin_badge as owner_super_admin_badge,
              u.coin_seller_badge as owner_coin_seller_badge,
              f.name as family_name, f.level as family_level
       FROM rooms r
       JOIN users u ON u.id = r.owner_id
       LEFT JOIN families f ON f.id = u.family_id
       WHERE r.id = ?`
    )
    .get(roomId) as Record<string, unknown> | undefined;

  if (!room) return null;

  // Auto-end expired PK battle
  if (room.pk_active && Number(room.pk_ends_at) > 0 && Date.now() > Number(room.pk_ends_at)) {
    db.prepare('UPDATE rooms SET pk_active = 0 WHERE id = ?').run(roomId);
    room.pk_active = 0;
  }

  const seatQuery = db.prepare(
    `SELECT rs.seat_number, rs.user_id, rs.is_muted, rs.is_locked,
            u.username, u.unique_uid, u.avatar_url, u.vip_level, u.svip_level, u.user_level,
            u.equipped_frame, u.selected_frame_id, u.frame_equipped, u.name_color, u.super_admin_badge, u.coin_seller_badge,
            u.cs_badge_until, u.official_badge_until, u.guide_badge_until,
            u.gender, u.age, u.bio, f.name as family_name
     FROM room_seats rs
     LEFT JOIN users u ON u.id = rs.user_id
     LEFT JOIN families f ON f.id = u.family_id
     WHERE rs.room_id = ?
     ORDER BY rs.seat_number ASC`
  );
  let seats = seatQuery.all(roomId) as Record<string, unknown>[];
  if (seats.length === 0) {
    const totalSeats = Math.max(8, Number(room.max_seats || 12));
    const initSeat = db.prepare(
      'INSERT OR IGNORE INTO room_seats (room_id, seat_number, user_id, is_muted, is_locked) VALUES (?, ?, NULL, 0, 0)'
    );
    for (let i = 1; i <= totalSeats; i++) {
      initSeat.run(roomId, i);
    }
    seats = seatQuery.all(roomId) as Record<string, unknown>[];
  }

  const roles = (
    db
      .prepare(
        `SELECT rr.user_id, rr.role, u.username, u.unique_uid
         FROM room_roles rr
         JOIN users u ON u.id = rr.user_id
         WHERE rr.room_id = ?`
      )
      .all(roomId) as Record<string, unknown>[]
  ).filter((r) => !FAKE_SYSTEM_USER_IDS.has(String(r.user_id || '')));

  // Always start every room entry/re-entry with a clean chat (never load old past chat history)
  const messages: Record<string, unknown>[] = [];

  const roomHeat = db
    .prepare('SELECT COALESCE(SUM(coins_spent), 0) as total FROM gift_history WHERE room_id = ?')
    .get(roomId) as { total: number };

  const ownerFrameEquipped = Number(room.owner_frame_equipped ?? 0) === 1;
  const ownerFrame = ownerFrameEquipped ? String(room.owner_selected_frame || room.owner_frame || '') : '';

  // Map active accepted CP relations for seated users so the room displays a glowing CP heart between seated partners
  const seatedUserIds = seats
    .map((s) => (s.user_id ? String(s.user_id) : ''))
    .filter((uid) => Boolean(uid) && !FAKE_SYSTEM_USER_IDS.has(uid));
  const seatCpMap = new Map<string, { partnerId: string; level: number }>();
  if (seatedUserIds.length >= 2) {
    const ph = seatedUserIds.map(() => '?').join(',');
    const cpRows = db
      .prepare(
        `SELECT user_a, user_b, level
         FROM cp_relations
         WHERE type = 'cp' AND status = 'accepted'
           AND (user_a IN (${ph}) OR user_b IN (${ph}))`
      )
      .all(...seatedUserIds, ...seatedUserIds) as Array<{ user_a: string; user_b: string; level: number }>;
    for (const row of cpRows) {
      const a = String(row.user_a);
      const b = String(row.user_b);
      const lv = Math.max(1, Number(row.level || 1));
      seatCpMap.set(a, { partnerId: b, level: lv });
      seatCpMap.set(b, { partnerId: a, level: lv });
    }
  }

  return {
    id: room.id,
    title: room.title,
    category: room.category,
    country: room.country,
    language: room.language,
    coverUrl: room.cover_url,
    ownerId: room.owner_id,
    ownerName: room.owner_name,
    ownerAvatar: room.owner_avatar,
    ownerUid: room.owner_uid,
    ownerSvip: Number(room.owner_svip || 0),
    ownerLevel: Number(room.owner_level || 1),
    ownerFrame,
    ownerSelectedFrameId: String(room.owner_selected_frame || ''),
    ownerFrameEquipped,
    ownerNameColor: String(room.owner_name_color || ''),
    ownerSuperAdminBadge: Boolean(Number(room.owner_super_admin_badge || 0)),
    ownerCoinSellerBadge: Boolean(Number(room.owner_coin_seller_badge || 0)),
    familyName: String(room.family_name || ''),
    familyLevel: Number(room.family_level || 1),
    maxSeats: room.max_seats,
    announcement: String(room.announcement || 'Welcome to RUMI STAR! Enjoy live voice chat.'),
    hasPassword: Boolean(room.password && String(room.password).length > 0),
    chatPermission: String(room.chat_permission || 'anyone'),
    micPermission: String(room.mic_permission || 'anyone'),
    giftPermission: (String(room.gift_permission || 'anyone') as 'anyone' | 'seated' | 'off'),
    entryEffectsEnabled: room.entry_effects_enabled !== 0,
    roomFrameId: String(room.room_frame_id || ''),
    superMic: Boolean(room.super_mic),
    themeId: String(room.theme_id || 'night_skyline'),
    coinsJar: Number(room.coins_jar || 0),
    totalHeat: Number(room.base_gift_coins || 0) + Number(roomHeat.total || 0),
    isActive: Boolean(room.is_active),
    isFeatured: Boolean(room.is_featured),
    isOfficial: String(room.id) === 'room_customer_support',
    ownerOnline:
      !FAKE_SYSTEM_USER_IDS.has(String(room.owner_id)) &&
      isUserOnlineInRoomFn(roomId, String(room.owner_id)),
    pkActive: Boolean(room.pk_active),
    pkOpponentName: room.pk_opponent_name,
    pkScoreA: room.pk_score_a,
    pkScoreB: room.pk_score_b,
    pkEndsAt: room.pk_ends_at,
    gameEnabled: room.game_enabled !== 0,
    gameType: (String(room.game_type || 'wheel') as 'wheel' | 'crash' | 'slots'),
    gameRoundSeconds: Number(room.game_round_seconds || 13),
    tags: parseRoomTags(room.tags),
    ...(() => {
      const rCycle = Math.max(1, Number(room.rocket_cycle_number || 1));
      const rTierInfo = getRocketTierInfo(rCycle);
      return {
        rocketEnergy: rTierInfo.completedToday ? 100 : Math.min(100, Math.max(0, Number(room.rocket_energy || 0))),
        rocketCycleNumber: rCycle,
        rocketTier: rTierInfo.rocketTier,
        rocketProgressCoins: rTierInfo.completedToday
          ? rTierInfo.targetCoins
          : Math.max(0, Number(room.rocket_progress_coins || 0)),
        rocketTargetCoins: rTierInfo.targetCoins || ROCKET_ENERGY_TARGET_COINS,
        rocketRewardCoins: rTierInfo.rewardCoins,
        rocketEnabled: getRocketAdminConfig().enabled,
        rocketCompletedToday: rTierInfo.completedToday,
      };
    })(),
    seats: seats.map((s) => {
      const rawSeatUid = s.user_id ? String(s.user_id) : '';
      const isFakeSeatUser = Boolean(rawSeatUid && FAKE_SYSTEM_USER_IDS.has(rawSeatUid));
      if (isFakeSeatUser) {
        db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(
          roomId,
          s.seat_number
        );
      }
      const seatUid = isFakeSeatUser ? null : (s.user_id as string | null);
      const seatFrameEq = Number(s.frame_equipped ?? 0) === 1;
      const seatFrame = seatFrameEq ? String(s.selected_frame_id || s.equipped_frame || '') : '';
      return {
        seatNumber: s.seat_number,
        userId: seatUid,
        isMuted: seatUid ? Boolean(s.is_muted) : false,
        isLocked: Boolean(s.is_locked),
        user: seatUid
          ? {
              id: seatUid,
              username: s.username,
              uniqueUid: s.unique_uid,
              avatarUrl: s.avatar_url,
              vipLevel: s.vip_level,
              svipLevel: Number(s.svip_level || 0),
              userLevel: s.user_level,
              equippedFrame: seatFrame,
              selectedFrameId: String(s.selected_frame_id || ''),
              frameEquipped: seatFrameEq,
              nameColor: String(s.name_color || ''),
              gender: String(s.gender || 'Male'),
              age: Number(s.age || 24),
              bio: String(s.bio || ''),
              familyName: String(s.family_name || ''),
              superAdminBadge: Boolean(Number(s.super_admin_badge || 0)),
              coinSellerBadge: Boolean(Number(s.coin_seller_badge || 0)),
              csBadgeActive: Number(s.cs_badge_until || 0) > Date.now(),
              officialBadgeActive: Number(s.official_badge_until || 0) > Date.now() || seatFrame === 'official_frame',
              guideBadgeActive: Number(s.guide_badge_until || 0) > Date.now(),
              cpPartnerId: seatCpMap.get(seatUid)?.partnerId || '',
              cpLevel: seatCpMap.get(seatUid)?.level || 0,
            }
          : null,
      };
    }),
    roles: roles.map((r) => ({
      userId: r.user_id,
      role: r.role,
      username: r.username,
      uniqueUid: r.unique_uid,
    })),
    messages: messages.map((m) => {
      const msgFrameEq = Number(m.frame_equipped ?? 0) === 1;
      const msgFrameId = msgFrameEq ? String(m.selected_frame_id || m.equipped_frame || '') : '';
      const nowMs = Date.now();
      return {
        id: m.id,
        roomId: m.room_id,
        userId: m.user_id,
        username: m.username,
        avatarUrl: m.avatar_url,
        vipLevel: m.vip_level,
        svipLevel: Number(m.svip_level || 0),
        equippedFrame: msgFrameId,
        frameEquipped: msgFrameEq,
        nameColor: String(m.name_color || ''),
        superAdminBadge: Boolean(Number(m.super_admin_badge || 0)),
        coinSellerBadge: Boolean(Number(m.coin_seller_badge || 0)),
        csBadgeActive: Number(m.cs_badge_until || 0) > nowMs,
        officialBadgeActive: Number(m.official_badge_until || 0) > nowMs || msgFrameId === 'official_frame',
        guideBadgeActive: Number(m.guide_badge_until || 0) > nowMs,
        userLevel: m.user_level,
        message: m.message,
        type: m.type,
        giftIcon: m.gift_icon,
        createdAt: m.created_at,
      };
    }),
  };
}

function getRoomUserRole(roomId: string, userId: string): string | null {
  const room = db.prepare('SELECT owner_id FROM rooms WHERE id = ?').get(roomId) as
    | { owner_id: string }
    | undefined;
  if (room?.owner_id === userId) return 'owner';
  const roleRow = db
    .prepare('SELECT role FROM room_roles WHERE room_id = ? AND user_id = ?')
    .get(roomId, userId) as { role: string } | undefined;
  return roleRow?.role || null;
}

function signToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '365d' });
}

function extractToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }
  return null;
}

const requireAuth: express.RequestHandler = (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
    const user = getUserSafe(decoded.userId);
    if (!user) {
      res.status(401).json({ error: 'Account not found' });
      return;
    }
    if (user.isBanned) {
      res.status(403).json({
        error: `This User ID is blocked (${user.banReason || 'Blocked by Admin'}). ${user.banRemainingText || ''}`.trim(),
        banInfo: {
          reason: user.banReason || 'Blocked by Admin',
          bannedUntil: user.bannedUntil || 0,
          remainingText: user.banRemainingText || '',
        },
      });
      return;
    }
    (req as AuthedRequest).authUser = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token' });
  }
};

const optionalAuth: express.RequestHandler = (req, _res, next) => {
  const token = extractToken(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
      const user = getUserSafe(decoded.userId);
      if (user && !user.isBanned) {
        (req as AuthedRequest).authUser = user;
      }
    } catch {
      // ignore invalid optional token
    }
  }
  next();
};

const requireAdminOrAddman: express.RequestHandler = (req, res, next) => {
  const passcodeToken = req.headers['x-admin-code-token'];
  if (typeof passcodeToken === 'string' && passcodeToken.trim()) {
    try {
      const decoded = jwt.verify(passcodeToken.trim(), JWT_SECRET) as {
        scope?: string;
        role?: AdminPanelRole;
        email?: string;
      };
      if (
        decoded &&
        decoded.scope === 'admin_panel' &&
        isAuthorizedAdminEmail(decoded.email)
      ) {
        (req as AuthedRequest).adminRole = decoded.role === 'addman' ? 'addman' : 'super_admin';
        next();
        return;
      }
    } catch {
      // fall through to user token check
    }
  }

  requireAuth(req, res, () => {
    const user = (req as AuthedRequest).authUser;
    if (!user || !isAuthorizedAdminEmail(String(user.email || ''))) {
      res.status(403).json({ error: 'Admin panel access is restricted to authorized accounts only' });
      return;
    }
    (req as AuthedRequest).adminRole = 'super_admin';
    next();
  });
};

const requireSuperAdmin: express.RequestHandler = (req, res, next) => {
  requireAdminOrAddman(req, res, () => {
    const role = (req as AuthedRequest).adminRole || 'super_admin';
    if (role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin permission required for this action' });
      return;
    }
    next();
  });
};

const requireAdmin = requireSuperAdmin;

function requireAddmanPermission(permKey: keyof AddmanPermissions): express.RequestHandler {
  return (req, res, next) => {
    requireAdminOrAddman(req, res, () => {
      const role = (req as AuthedRequest).adminRole || 'super_admin';
      if (role === 'super_admin') {
        next();
        return;
      }
      const perms = getAddmanPermissions();
      if (!perms[permKey]) {
        res.status(403).json({ error: `Addman permission disabled for ${permKey} by Super Admin` });
        return;
      }
      next();
    });
  };
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', perMessageDeflate: false });

  // Android WebView & mobile compatibility headers (mic/autoplay permissions, CORS, no stale API caching)
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'microphone=*, camera=*, autoplay=*, fullscreen=*');
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Authorization, Content-Type, x-device-id, x-admin-code-token, x-seller-token, x-vip-media-kind, x-vip-filename'
    );
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '24mb' }));

  // Explicit SEO endpoints so Google Search Console always gets strict XML/plain text (never SPA HTML)
  const SITEMAP_FALLBACK_XML = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url>',
    '    <loc>https://remix-ali-voice-room-719.ai.studio/</loc>',
    '    <lastmod>2026-12-23</lastmod>',
    '    <changefreq>daily</changefreq>',
    '    <priority>1.0</priority>',
    '  </url>',
    '</urlset>',
    '',
  ].join('\n');

  const ROBOTS_FALLBACK_TXT = [
    'User-agent: *',
    'Allow: /',
    '',
    'Sitemap: https://remix-ali-voice-room-719.ai.studio/sitemap.xml',
    '',
  ].join('\n');

  app.get('/sitemap.xml', (_req, res) => {
    const sitemapPath = path.resolve(process.cwd(), 'public', 'sitemap.xml');
    let xml = SITEMAP_FALLBACK_XML;
    try {
      if (fs.existsSync(sitemapPath)) {
        xml = fs.readFileSync(sitemapPath, 'utf8');
      }
    } catch {
      xml = SITEMAP_FALLBACK_XML;
    }
    res.status(200);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'all');
    res.send(xml);
  });

  app.get('/sitemap.xml/', (_req, res) => {
    res.redirect(301, '/sitemap.xml');
  });

  app.get('/robots.txt', (_req, res) => {
    const robotsPath = path.resolve(process.cwd(), 'public', 'robots.txt');
    let txt = ROBOTS_FALLBACK_TXT;
    try {
      if (fs.existsSync(robotsPath)) {
        txt = fs.readFileSync(robotsPath, 'utf8');
      }
    } catch {
      txt = ROBOTS_FALLBACK_TXT;
    }
    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(txt);
  });

  app.get('/manifest.json', (_req, res) => {
    const manifestPath = path.resolve(process.cwd(), 'public', 'manifest.json');
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    if (fs.existsSync(manifestPath)) {
      res.status(200).send(fs.readFileSync(manifestPath, 'utf8'));
      return;
    }
    res.status(200).json({
      name: 'Rumi Star Voice Chat',
      short_name: 'RUMI STAR',
      start_url: '/',
      display: 'standalone',
      background_color: '#090510',
      theme_color: '#1b093b',
    });
  });

  app.use('/uploads', express.static(uploadsDir));
  // Fallback: serve any persisted upload from SQLite uploaded_media (with Range support for MP4/WebM) and restore to disk
  app.use('/uploads', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    let cleanReqPath = '';
    try {
      cleanReqPath = decodeURIComponent(req.path || '');
    } catch {
      res.status(400).end();
      return;
    }
    const publicPath = `/uploads${cleanReqPath.startsWith('/') ? cleanReqPath : `/${cleanReqPath}`}`;
    const stored = getPersistedUploadedMedia(publicPath);
    if (!stored) {
      res.status(404).end();
      return;
    }
    // Rehydrate to disk for fast future static serving
    try {
      const diskPath = path.resolve(uploadsDir, cleanReqPath.replace(/^\/+/, ''));
      if (diskPath.startsWith(uploadsDir + path.sep) && !fs.existsSync(diskPath)) {
        fs.mkdirSync(path.dirname(diskPath), { recursive: true });
        fs.writeFileSync(diskPath, stored.data);
      }
    } catch {
      // ignore disk cache write errors
    }

    const total = stored.data.length;
    res.setHeader('Content-Type', stored.mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    const range = req.headers.range;
    if (range && /^bytes=\d*-\d*$/.test(range)) {
      const [startStr, endStr] = range.replace(/^bytes=/, '').split('-');
      const start = startStr ? Math.min(total - 1, Math.max(0, Number(startStr))) : 0;
      const end = endStr ? Math.min(total - 1, Math.max(start, Number(endStr))) : total - 1;
      const chunk = stored.data.subarray(start, end + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(chunk.length));
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(chunk);
      }
      return;
    }

    res.setHeader('Content-Length', String(total));
    if (req.method === 'HEAD') {
      res.end();
    } else {
      res.end(stored.data);
    }
  });
  app.use('/src/assets/images', express.static(path.resolve(process.cwd(), 'src/assets/images')));

  // WebSocket client registry
  interface ClientMeta {
    ws: WebSocket;
    userId: string;
    roomId: string | null;
  }
  const clients = new Set<ClientMeta>();
  const recentRoomEntryMap = new Map<string, number>();
  const pendingDisconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const activeRoomEntrySession = new Set<string>();

  // Keep occupied room seats persistent across restarts so users stay seated until they explicitly leave.
  const ROOM_KICK_DURATION_MS = 24 * 60 * 60 * 1000;

  function formatKickRemaining(ms: number): string {
    const clamped = Math.max(60_000, ms);
    const totalMinutes = Math.ceil(clamped / 60_000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
    if (hours > 0) return `${hours}h`;
    return `${minutes}m`;
  }

  function getActiveRoomKick(roomId: string, userId: string): { expiresAt: number; remainingText: string } | null {
    const row = db
      .prepare('SELECT expires_at, created_at FROM room_blocked WHERE room_id = ? AND user_id = ?')
      .get(roomId, userId) as { expires_at?: number; created_at?: string } | undefined;
    if (!row) return null;
    let expiresAt = Number(row.expires_at || 0);
    if (!expiresAt && row.created_at) {
      const parsed = Date.parse(String(row.created_at).includes('T') ? String(row.created_at) : `${String(row.created_at)}Z`);
      expiresAt = (Number.isFinite(parsed) ? parsed : Date.now()) + ROOM_KICK_DURATION_MS;
    }
    if (expiresAt <= Date.now()) {
      db.prepare('DELETE FROM room_blocked WHERE room_id = ? AND user_id = ?').run(roomId, userId);
      return null;
    }
    return {
      expiresAt,
      remainingText: formatKickRemaining(expiresAt - Date.now()),
    };
  }

  interface AppSplashBannerConfig {
    enabled: boolean;
    imageUrl: string;
    title: string;
    durationSec: number;
    updatedAt: string;
  }

  function getAppSplashBanner(): AppSplashBannerConfig | null {
    const raw = getAppSetting('app_splash_banner', '');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<AppSplashBannerConfig>;
      if (!parsed || !parsed.imageUrl) return null;
      return {
        enabled: parsed.enabled !== false,
        imageUrl: String(parsed.imageUrl),
        title: String(parsed.title || ''),
        durationSec: 4,
        updatedAt: String(parsed.updatedAt || new Date().toISOString()),
      };
    } catch {
      return null;
    }
  }

  isUserOnlineInRoomFn = (rid: string, uid: string) => {
    for (const c of clients) {
      if (c.ws.readyState === WebSocket.OPEN && c.roomId === rid && c.userId === uid) return true;
    }
    return false;
  };
  isUserOnlineGloballyFn = (uid: string) => {
    for (const c of clients) {
      if (c.ws.readyState === WebSocket.OPEN && c.userId === uid) return true;
    }
    return false;
  };

  function sendToUser(userId: string, event: string, payload: unknown) {
    const msg = JSON.stringify({ event, payload });
    for (const c of clients) {
      if (c.userId === userId && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(msg);
      }
    }
  }

  const voiceSeatAllowedCache = new Map<string, { allowed: boolean; expiresAt: number }>();

  function invalidateVoiceSeatCache(roomId: string, userId?: string) {
    if (userId) {
      voiceSeatAllowedCache.delete(`${roomId}:${userId}`);
    } else {
      for (const k of Array.from(voiceSeatAllowedCache.keys())) {
        if (k.startsWith(`${roomId}:`)) voiceSeatAllowedCache.delete(k);
      }
    }
  }

  function canUserSpeakInRoomFast(roomId: string, userId: string): boolean {
    const key = `${roomId}:${userId}`;
    const now = Date.now();
    const cached = voiceSeatAllowedCache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.allowed;
    }
    const seat = db
      .prepare('SELECT is_muted FROM room_seats WHERE room_id = ? AND user_id = ?')
      .get(roomId, userId) as { is_muted: number } | undefined;
    const allowed = Boolean(seat && !seat.is_muted);
    voiceSeatAllowedCache.set(key, { allowed, expiresAt: now + (allowed ? 1000 : 200) });
    if (voiceSeatAllowedCache.size > 2000) {
      for (const [k, v] of voiceSeatAllowedCache.entries()) {
        if (v.expiresAt <= now) voiceSeatAllowedCache.delete(k);
      }
    }
    return allowed;
  }

  function broadcastToRoom(roomId: string, event: string, payload: unknown, excludeUserId?: string) {
    const msg = JSON.stringify({ event, payload });
    const isRealtimeVoice = event === 'voice:audio';
    for (const c of clients) {
      if (
        c.roomId === roomId &&
        c.ws.readyState === WebSocket.OPEN &&
        (!excludeUserId || c.userId !== excludeUserId)
      ) {
        if (isRealtimeVoice && c.ws.bufferedAmount > 192_000) {
          continue;
        }
        c.ws.send(msg);
      }
    }
  }

  function broadcastAll(event: string, payload: unknown) {
    const msg = JSON.stringify({ event, payload });
    for (const c of clients) {
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(msg);
      }
    }
  }

  function broadcastGameWinGlobal(
    roomId: string,
    uid: string,
    gameName: string,
    icon: string,
    wonCoins: number
  ) {
    if (wonCoins < 500_000) return;
    const winner = getUserSafe(uid);
    if (!winner) return;
    const roomRow = roomId
      ? (db.prepare('SELECT title FROM rooms WHERE id = ?').get(roomId) as { title?: string } | undefined)
      : undefined;
    broadcastAll('gift:global_broadcast', {
      kind: 'game_win',
      id: `gw_${crypto.randomUUID()}`,
      roomId: roomId || '',
      roomTitle: String(roomRow?.title || 'RUMI Game Hall'),
      senderId: uid,
      senderUid: String(winner.uniqueUid || ''),
      senderName: String(winner.username || 'Player'),
      senderAvatar: String(winner.avatarUrl || ''),
      senderSvipLevel: Number(winner.svipLevel || 0),
      senderEquippedFrame: winner.frameEquipped ? String(winner.equippedFrame || '') : '',
      senderFrameEquipped: Boolean(winner.frameEquipped),
      receiverId: uid,
      receiverName: String(winner.username || 'Player'),
      receiverAvatar: String(winner.avatarUrl || ''),
      receiverSvipLevel: Number(winner.svipLevel || 0),
      receiverEquippedFrame: '',
      receiverFrameEquipped: false,
      giftName: gameName,
      gameName,
      giftIcon: icon,
      quantity: 1,
      totalCoins: wonCoins,
      createdAt: new Date().toISOString(),
    });
  }

  const roomGameEngine = new RoomGameEngine(
    (rid, state) => {
      broadcastToRoom(rid, 'room:game_state', state);
    },
    (uid) => {
      const updatedUser = getUserSafe(uid);
      if (updatedUser) {
        sendToUser(uid, 'wallet:updated', { user: updatedUser });
      }
    }
  );

  setInterval(() => {
    const activeRooms = new Set<string>();
    for (const c of clients) {
      if (c.roomId && c.ws.readyState === WebSocket.OPEN) {
        activeRooms.add(c.roomId);
      }
    }
    roomGameEngine.tickActiveRooms(Array.from(activeRooms));
  }, 500);

  const SUPPORT_ROOM_ID = 'room_customer_support';
  const HIDDEN_DEMO_USER_IDS = ['u_malik', 'u_zara', 'u_hamza', 'u_ayla'];
  const HIDDEN_DEMO_ROOM_IDS = ['room_royal', 'room_music', 'room_pk', 'room_poetry', 'room_customer_support'];

  function getOnlineUserIds(): Set<string> {
    const ids = new Set<string>();
    for (const c of clients) {
      if (c.ws.readyState === WebSocket.OPEN && c.userId) {
        ids.add(c.userId);
      }
    }
    return ids;
  }

  function isSvipKickMuteProtected(targetUserId: string): boolean {
    if (!targetUserId) return false;
    const row = db
      .prepare('SELECT svip_level FROM users WHERE id = ?')
      .get(targetUserId) as { svip_level?: number } | undefined;
    return Number(row?.svip_level || 0) >= 5;
  }

  function getRoomVisitors(roomId: string) {
    const connectedIds = new Set<string>();
    for (const c of clients) {
      if (c.roomId === roomId && c.ws.readyState === WebSocket.OPEN && c.userId && !FAKE_SYSTEM_USER_IDS.has(c.userId)) {
        connectedIds.add(c.userId);
      }
    }
    const seatedRows = db
      .prepare(
        `SELECT rs.user_id, rs.seat_number, rs.is_muted
         FROM room_seats rs
         WHERE rs.room_id = ? AND rs.user_id IS NOT NULL`
      )
      .all(roomId) as { user_id: string; seat_number: number; is_muted: number }[];
    const seatByUser = new Map<string, { seatNumber: number; isMuted: boolean }>();
    for (const sr of seatedRows) {
      if (FAKE_SYSTEM_USER_IDS.has(sr.user_id)) continue;
      connectedIds.add(sr.user_id);
      seatByUser.set(sr.user_id, { seatNumber: sr.seat_number, isMuted: Boolean(sr.is_muted) });
    }

    const visitors: Record<string, unknown>[] = [];
    for (const pid of connectedIds) {
      if (FAKE_SYSTEM_USER_IDS.has(pid)) continue;
      const u = db
        .prepare(
          `SELECT id, unique_uid, username, avatar_url, user_level, svip_level, vip_level,
                  equipped_frame, selected_frame_id, frame_equipped, name_color, super_admin_badge, coin_seller_badge,
                  cs_badge_until, official_badge_until, guide_badge_until, country, hide_online_visitor
           FROM users WHERE id = ?`
        )
        .get(pid) as Record<string, unknown> | undefined;
      if (!u) continue;
      // SVIP 6 & 7 Stealth Mode: hide ID completely from Room Online Visitors
      const userSvip = Number(u.svip_level || 0);
      if (userSvip >= 6 && Number(u.hide_online_visitor || 0) === 1) continue;
      const seatInfo = seatByUser.get(pid);
      const rRole = getRoomUserRole(roomId, pid);
      const frameEq = Number(u.frame_equipped ?? 0);
      visitors.push({
        id: String(u.id),
        unique_uid: String(u.unique_uid),
        username: String(u.username),
        avatar_url: String(u.avatar_url || ''),
        user_level: Number(u.user_level || 1),
        svip_level: userSvip,
        vip_level: Number(u.vip_level || 0),
        equipped_frame: frameEq === 1 ? String(u.selected_frame_id || u.equipped_frame || '') : '',
        selected_frame_id: String(u.selected_frame_id || ''),
        frame_equipped: frameEq,
        name_color: String(u.name_color || ''),
        super_admin_badge: Number(u.super_admin_badge || 0),
        coin_seller_badge: Number(u.coin_seller_badge || 0),
        cs_badge_until: Number(u.cs_badge_until || 0),
        official_badge_until: Number(u.official_badge_until || 0),
        guide_badge_until: Number(u.guide_badge_until || 0),
        country: String(u.country || ''),
        isSeated: Boolean(seatInfo),
        seatNumber: seatInfo ? seatInfo.seatNumber : null,
        isMuted: seatInfo ? seatInfo.isMuted : false,
        roomRole: rRole,
      });
    }

    const roleWeight = (r: unknown) => (r === 'owner' ? 0 : r === 'admin' ? 1 : r === 'moderator' ? 2 : 3);
    visitors.sort((a, b) => {
      const rw = roleWeight(a.roomRole) - roleWeight(b.roomRole);
      if (rw !== 0) return rw;
      if (a.isSeated !== b.isSeated) return a.isSeated ? -1 : 1;
      if (a.isSeated && b.isSeated) {
        return Number(a.seatNumber || 99) - Number(b.seatNumber || 99);
      }
      const svipDiff = Number(b.svip_level || 0) - Number(a.svip_level || 0);
      if (svipDiff !== 0) return svipDiff;
      const lvDiff = Number(b.user_level || 1) - Number(a.user_level || 1);
      if (lvDiff !== 0) return lvDiff;
      return String(a.username || '').localeCompare(String(b.username || ''));
    });

    return visitors;
  }

  function getRoomListenerCount(roomId: string): number {
    return getRoomVisitors(roomId).length;
  }

  function createAndPushNotification(
    userId: string,
    type: string,
    title: string,
    body: string,
    skipInboxMirror = false
  ) {
    const id = `notif_${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    db.prepare('INSERT INTO notifications (id, user_id, type, title, body) VALUES (?, ?, ?, ?, ?)').run(
      id,
      userId,
      type,
      title,
      body
    );

    // Deliver all non-DM notifications directly into the user's Messages Inbox from RUMI STAR
    if (!skipInboxMirror && type !== 'dm' && userId !== 'u_rumi_official') {
      const cleanTitle = String(title || '').trim();
      const cleanBody = String(body || '').trim();
      const formattedText =
        cleanTitle && cleanBody && !cleanBody.startsWith(cleanTitle)
          ? `${cleanTitle}\n${cleanBody}`
          : cleanBody || cleanTitle;
      if (formattedText) {
        const msgId = `pm_${crypto.randomUUID()}`;
        const officialId = 'u_rumi_official';
        db.prepare(
          'INSERT INTO private_messages (id, sender_id, receiver_id, message, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)'
        ).run(msgId, officialId, userId, formattedText, createdAt);

        const officialUser = getUserSafe(officialId) || {
          id: officialId,
          uniqueUid: 'RUMI',
          username: 'RUMI STAR',
          avatarUrl: '/assets/logos/rumi_star_flame.jpg',
        };
        sendToUser(userId, 'dm:new', {
          message: {
            id: msgId,
            sender_id: officialId,
            receiver_id: userId,
            message: formattedText,
            is_read: 0,
            created_at: createdAt,
          },
          sender: officialUser,
        });
      }
    }

    sendToUser(userId, 'notification:new', {
      id,
      type,
      title,
      body,
      isRead: false,
      createdAt,
    });
  }

  function sendOfficialRumiStarInboxMessage(
    toUserId: string,
    messageText: string,
    notifTitle?: string,
    notifType = 'system'
  ) {
    const msgId = `pm_${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    const officialId = 'u_rumi_official';
    db.prepare(
      'INSERT INTO private_messages (id, sender_id, receiver_id, message, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)'
    ).run(msgId, officialId, toUserId, messageText, createdAt);

    const officialUser = getUserSafe(officialId) || {
      id: officialId,
      uniqueUid: 'RUMI',
      username: 'RUMI STAR',
      avatarUrl: '/assets/logos/rumi_star_flame.jpg',
    };
    const msgObj = {
      id: msgId,
      sender_id: officialId,
      receiver_id: toUserId,
      message: messageText,
      is_read: 0,
      created_at: createdAt,
    };
    sendToUser(toUserId, 'dm:new', { message: msgObj, sender: officialUser });

    if (notifTitle) {
      createAndPushNotification(toUserId, notifType, notifTitle, messageText, true);
    }
  }

  function broadcastUserFrameUpdate(uid: string) {
    const updated = getUserSafe(uid);
    if (!updated) return;
    broadcastAll('user:frame_updated', { userId: uid, user: updated });
    const touchedRooms = new Set<string>();
    const seatedRows = db.prepare('SELECT DISTINCT room_id FROM room_seats WHERE user_id = ?').all(uid) as { room_id: string }[];
    for (const r of seatedRows) touchedRooms.add(r.room_id);
    const ownedRows = db.prepare('SELECT id FROM rooms WHERE owner_id = ?').all(uid) as { id: string }[];
    for (const r of ownedRows) touchedRooms.add(r.id);
    for (const c of clients) {
      if (c.userId === uid && c.roomId) touchedRooms.add(c.roomId);
    }
    for (const rid of touchedRooms) {
      const snap = getRoomSnapshot(rid);
      if (snap) {
        broadcastToRoom(rid, 'room:state', {
          ...snap,
          listenerCount: getRoomListenerCount(rid),
          visitors: getRoomVisitors(rid),
        });
      }
    }
  }

  const roomChatBannedUsers = new Map<string, Set<string>>();

  wss.on('connection', (ws, req) => {
    try {
      const rawSock = (ws as unknown as { _socket?: { setNoDelay?: (noDelay: boolean) => void } })._socket;
      rawSock?.setNoDelay?.(true);
    } catch {
      // ignore socket option failures
    }
    let url: URL;
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      ws.close(4000, 'Invalid WebSocket URL');
      return;
    }
    const token = url.searchParams.get('token');
    if (!token) {
      ws.close(4001, 'Missing auth token');
      return;
    }

    let userId = '';
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
      const user = getUserSafe(decoded.userId);
      if (!user || user.isBanned) {
        if (user?.isBanned) {
          ws.send(
            JSON.stringify({
              event: 'account:blocked',
              payload: {
                reason: user.banReason || 'Your User ID is blocked by Admin.',
                bannedUntil: user.bannedUntil || 0,
                remainingText: user.banRemainingText || '',
              },
            })
          );
        }
        ws.close(4003, 'Unauthorized');
        return;
      }
      userId = decoded.userId;
    } catch {
      ws.close(4002, 'Invalid token');
      return;
    }

    const meta: ClientMeta = { ws, userId, roomId: null };
    const existingTimer = pendingDisconnectTimers.get(userId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      pendingDisconnectTimers.delete(userId);
    }
    clients.add(meta);
    broadcastAll('presence:online_updated', { userId, onlineCount: getOnlineUserIds().size });

    ws.on('message', (raw) => {
      try {
        const data = JSON.parse(String(raw)) as { event: string; payload?: Record<string, unknown> };
        const payload = data.payload || {};

        if (data.event === 'ws:ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ event: 'ws:pong', payload: { ts: Date.now() } }));
          }
          return;
        }

        if (data.event === 'room:join') {
          const timerOnJoin = pendingDisconnectTimers.get(userId);
          if (timerOnJoin) {
            clearTimeout(timerOnJoin);
            pendingDisconnectTimers.delete(userId);
          }
          const banState = resolveUserBanState(userId);
          if (banState.isBanned) {
            ws.send(
              JSON.stringify({
                event: 'account:blocked',
                payload: {
                  reason: banState.banReason,
                  bannedUntil: banState.bannedUntil,
                  remainingText: banState.remainingText,
                },
              })
            );
            ws.close(4003, 'User ID blocked');
            return;
          }
          const roomId = String(payload.roomId || '');
          const prevMetaRoomId = meta.roomId;
          if (prevMetaRoomId && prevMetaRoomId !== roomId) {
            activeRoomEntrySession.delete(`${prevMetaRoomId}:${userId}`);
          }
          const room = getRoomSnapshot(roomId);
          if (!room) return;
          const activeKick = getActiveRoomKick(roomId, userId);
          if (activeKick) {
            ws.send(
              JSON.stringify({
                event: 'room:ejected',
                payload: {
                  roomId,
                  type: 'kick',
                  reason: `You were kicked from this room for 24 hours. You can rejoin in ${activeKick.remainingText}.`,
                },
              })
            );
            return;
          }
          // Vacate any stale mic seats this user occupied in other rooms before joining this room
          const otherSeats = db
            .prepare('SELECT DISTINCT room_id FROM room_seats WHERE user_id = ? AND room_id != ?')
            .all(userId, roomId) as { room_id: string }[];
          if (otherSeats.length > 0) {
            db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE user_id = ? AND room_id != ?').run(
              userId,
              roomId
            );
            for (const o of otherSeats) {
              const oSnap = getRoomSnapshot(o.room_id);
              if (oSnap) {
                broadcastToRoom(o.room_id, 'room:state', {
                  ...oSnap,
                  listenerCount: getRoomListenerCount(o.room_id),
                });
              }
            }
          }
          meta.roomId = roomId;
          incrementUserTask(userId, 'join_room', 1);
          const freshJoinedRoom = getRoomSnapshot(roomId) || room;
          const liveCount = getRoomListenerCount(roomId);
          const liveVisitors = getRoomVisitors(roomId);
          ws.send(
            JSON.stringify({
              event: 'room:state',
              payload: { ...freshJoinedRoom, listenerCount: liveCount, visitors: liveVisitors },
            })
          );
          broadcastToRoom(
            roomId,
            'room:state',
            { ...freshJoinedRoom, listenerCount: liveCount, visitors: liveVisitors },
            userId
          );
          broadcastToRoom(roomId, 'room:presence', {
            roomId,
            listenerCount: liveCount,
            visitors: liveVisitors,
          });
          broadcastAll('rooms:updated', { roomId, reason: 'join' });

          const initialGameState = roomGameEngine.ensureRoomState(roomId);
          if (initialGameState) {
            ws.send(JSON.stringify({ event: 'room:game_state', payload: initialGameState }));
          }

          const activeMusic = getEffectiveRoomMusic(roomId);
          if (activeMusic) {
            ws.send(JSON.stringify({ event: 'room:music', payload: activeMusic }));
          }

          const joiningUser = getUserSafe(userId);
          const selectedEntryId = String(joiningUser?.selectedEntryId || '');
          const svipOverrideMatch = /^svip:(\d+)$/.exec(selectedEntryId);
          const vehicleOverrideMatch = /^vehicle:(.+)$/.exec(selectedEntryId);
          const activeVehicleId = vehicleOverrideMatch
            ? vehicleOverrideMatch[1]
            : selectedEntryId === '' && joiningUser?.equippedVehicle
            ? String(joiningUser.equippedVehicle)
            : '';
          const STORE_ENTRY_CONFIGS: Record<string, { entryName: string; subtitle: string; imageUrl: string; videoUrl: string }> = {
            vehicle_store_mustang: {
              entryName: 'Cyber Mustang Ride',
              subtitle: 'Full-screen Neon Supercar Arrival',
              imageUrl: '/assets/vip-entries/store_entry_1.webp',
              videoUrl: '/assets/aistudio/VID-20261204-WA0077_06f62db1.mp4',
            },
            vehicle_store_dragon: {
              entryName: 'Lava Dragon Arrival',
              subtitle: 'Full-screen Inferno Dragon Flight',
              imageUrl: '/assets/vip-entries/store_entry_2.webp',
              videoUrl: '/assets/aistudio/VID-20261204-WA0075_1d12c950.mp4',
            },
            vehicle_store_tank: {
              entryName: 'Imperial Gold Mech Ride',
              subtitle: 'Full-screen Sovereign Titan Arrival',
              imageUrl: '/assets/vip-entries/store_entry_3.webp',
              videoUrl: '/assets/vip-entries/store_entry_3.mp4',
            },
            vehicle_store_blue_dragon: {
              entryName: 'Blue Lightning Dragon',
              subtitle: 'Full-screen Electric Thunder Dragon Entry',
              imageUrl: '/assets/aistudio/IMG-20261204-WA3664_7b13a5d1.webp',
              videoUrl: '/assets/aistudio/gemini_generated_video_d3460204_1529316a.mp4',
            },
            vehicle_store_porsche: {
              entryName: 'Velvet Porsche GT3 RS',
              subtitle: 'Full-screen Luxury Sports Car Arrival',
              imageUrl: '/assets/vip-entries/vip_2_car.webp',
              videoUrl: '/assets/aistudio/VID-20261204-WA0102_6d13d0e5.mp4',
            },
            vehicle_store_superbike: {
              entryName: 'Red Superbike Entry',
              subtitle: 'Full-screen Turbo Superbike Arrival',
              imageUrl: '/assets/vip-entries/store_entry_1.webp',
              videoUrl: '/assets/aistudio/986829027_1796328984708852_8a9b3622.mp4',
            },
            vehicle_store_palace: {
              entryName: 'Magic Lamp Sky Palace',
              subtitle: 'Full-screen Royal Flying Palace Entry',
              imageUrl: '/assets/aistudio/IMG-20261204-WA4898_fb0654f2.webp',
              videoUrl: '/assets/aistudio/VID-20261204-WA0100_1f3bf25f.mp4',
            },
            vehicle_store_whale: {
              entryName: 'Cosmic Galaxy Whale',
              subtitle: 'Full-screen Celestial Whale Arrival',
              imageUrl: '/assets/aistudio/IMG-20261204-WA2848_47bec1b2.webp',
              videoUrl: '/assets/aistudio/323924157_1796327352519788_31b79412.mp4',
            },
            vehicle_store_pakflag: {
              entryName: 'Pakistan Pride Entry',
              subtitle: 'Full-screen Green Crescent Flag Arrival',
              imageUrl: '/assets/aistudio/IMG-20261204-WA4853_f2ffedd8.webp',
              videoUrl: '/assets/aistudio/1036585657_1796328196654116_fd015b5c.mp4',
            },
            entry_rocket_1: {
              entryName: 'LV1 Emerald Rocket Entry',
              subtitle: 'Emerald Twin-Booster Supersonic Arrival',
              imageUrl: '/assets/rockets/rocket_lv1_green_silver.png',
              videoUrl: 'entry_rocket_1',
            },
            entry_rocket_2: {
              entryName: 'LV2 Sapphire Plasma Entry',
              subtitle: 'Cyan Ion-Thruster Warp Arrival',
              imageUrl: '/assets/rockets/rocket_lv1_green_silver.png',
              videoUrl: 'entry_rocket_2',
            },
            entry_rocket_3: {
              entryName: 'LV3 Amethyst Royal Entry',
              subtitle: 'Royal Purple Star-Cruiser Arrival',
              imageUrl: '/assets/rockets/rocket_lv3_purple_gold.png',
              videoUrl: 'entry_rocket_3',
            },
            entry_rocket_4: {
              entryName: 'LV4 Crimson Solar Entry',
              subtitle: 'Blazing Solar Phoenix Rocket Arrival',
              imageUrl: '/assets/rockets/rocket_lv3_purple_gold.png',
              videoUrl: 'entry_rocket_4',
            },
            entry_rocket_5: {
              entryName: 'LV5 Obsidian Sovereign Entry',
              subtitle: 'Black & Gold Final Rocket Supreme Arrival',
              imageUrl: '/assets/rockets/rocket_lv5_black_gold.png',
              videoUrl: 'entry_rocket_5',
            },
          };
          const rocketEntryMatch = /^rocket:([1-5])$/i.exec(selectedEntryId);
          const resolvedVehicleId = rocketEntryMatch
            ? `entry_rocket_${rocketEntryMatch[1]}`
            : activeVehicleId;
          const matchedStoreEntry = resolvedVehicleId ? STORE_ENTRY_CONFIGS[resolvedVehicleId] : undefined;

          const effectiveVipLevel = joiningUser
            ? selectedEntryId === 'none'
              ? 0
              : svipOverrideMatch
              ? Math.min(7, Math.max(1, Number(svipOverrideMatch[1])))
              : resolveEffectiveVipLevel(Number(joiningUser.svipLevel || 0), Number(joiningUser.vipLevel || 0))
            : 0;
          const vipEntryConfig = matchedStoreEntry
            ? {
                vipLevel: Math.max(1, effectiveVipLevel || 1),
                entryName: matchedStoreEntry.entryName,
                subtitle: matchedStoreEntry.subtitle,
                imageUrl: matchedStoreEntry.imageUrl,
                videoUrl: matchedStoreEntry.videoUrl,
                soundUrl: '',
                duration: resolvedVehicleId?.startsWith('entry_rocket_') ? 6.5 : 8,
                soundVolume: 0.9,
                enabled: true,
                updatedAt: new Date().toISOString(),
              }
            : effectiveVipLevel >= 1 && selectedEntryId !== 'none'
            ? getVipEntryByLevel(effectiveVipLevel)
            : null;
          const hasVipCinematicEntry = Boolean(
            vipEntryConfig &&
              vipEntryConfig.enabled &&
              (String(vipEntryConfig.videoUrl || '').trim() || String(vipEntryConfig.imageUrl || '').trim())
          );
          const hasWeeklyRewardEntry =
            selectedEntryId !== 'none' && Boolean(joiningUser?.equippedVehicle || rocketEntryMatch);

          const isReconnect = Boolean(payload.isReconnect);
          const entryKey = `${roomId}:${userId}`;
          const lastEntryAt = recentRoomEntryMap.get(entryKey) || 0;
          const alreadyEnteredVisit = activeRoomEntrySession.has(entryKey);
          const isReconnectDuplicate = isReconnect || alreadyEnteredVisit || Date.now() - lastEntryAt < 3500;

          const roomAllowsEntryEffects = freshJoinedRoom?.entryEffectsEnabled !== false;
          const isStealthJoin = Boolean(joiningUser?.hideOnlineVisitor && Number(joiningUser?.svipLevel || 0) >= 6);
          if (joiningUser && !isStealthJoin && roomAllowsEntryEffects && !isReconnectDuplicate && (hasVipCinematicEntry || hasWeeklyRewardEntry)) {
            recentRoomEntryMap.set(entryKey, Date.now());
            activeRoomEntrySession.add(entryKey);
            const entryId = `entry_${crypto.randomUUID()}`;
            const isRocketEntryJoin = Boolean(resolvedVehicleId && resolvedVehicleId.startsWith('entry_rocket_'));
            broadcastToRoom(roomId, 'room:entry', {
              id: entryId,
              roomId,
              userId,
              username: joiningUser.username,
              avatarUrl: joiningUser.avatarUrl,
              vipLevel: matchedStoreEntry ? Math.max(1, effectiveVipLevel || 1) : effectiveVipLevel,
              svipLevel: joiningUser.svipLevel,
              nameColor: joiningUser.nameColor || 'gold',
              equippedFrame: joiningUser.frameEquipped ? joiningUser.equippedFrame || '' : '',
              frameEquipped: Boolean(joiningUser.frameEquipped),
              equippedVehicle: resolvedVehicleId || joiningUser.equippedVehicle || '',
              selectedEntryId,
              entryConfig: vipEntryConfig && vipEntryConfig.enabled ? vipEntryConfig : undefined,
            });
            broadcastToRoom(roomId, 'room:chat', {
              id: `rm_entry_${crypto.randomUUID()}`,
              roomId,
              userId,
              username: joiningUser.username,
              avatarUrl: joiningUser.avatarUrl,
              vipLevel: joiningUser.vipLevel,
              svipLevel: joiningUser.svipLevel,
              equippedFrame: joiningUser.frameEquipped ? joiningUser.equippedFrame || '' : '',
              frameEquipped: Boolean(joiningUser.frameEquipped),
              nameColor: joiningUser.nameColor || 'gold',
              superAdminBadge: Boolean(joiningUser.superAdminBadge),
              coinSellerBadge: Boolean(joiningUser.coinSellerBadge),
              userLevel: joiningUser.userLevel,
              message:
                joiningUser.equippedVehicle === 'vehicle_weekly_champ_1'
                  ? 'Arrived with #1 Weekly Sovereign Dragon ID Entry!'
                  : isRocketEntryJoin
                  ? `Launched in with ${vipEntryConfig?.entryName || 'Animated Rocket Entry'}!`
                  : `${vipEntryConfig?.entryName || `SVIP ${effectiveVipLevel}`} entered the room!`,
              type: 'system',
              giftIcon: isRocketEntryJoin
                ? '🚀'
                : joiningUser.equippedVehicle === 'vehicle_weekly_champ_1' || activeVehicleId === 'vehicle_store_dragon'
                ? '🐉'
                : activeVehicleId
                ? '🏎️'
                : '👑',
              createdAt: new Date().toISOString(),
            });
          } else if (joiningUser && !isReconnect) {
            activeRoomEntrySession.add(entryKey);
          }
        }

        if (data.event === 'room:leave') {
          const prevRoomId = meta.roomId;
          meta.roomId = null;
          if (prevRoomId) {
            recentRoomEntryMap.delete(`${prevRoomId}:${userId}`);
            activeRoomEntrySession.delete(`${prevRoomId}:${userId}`);
            db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(
              prevRoomId,
              userId
            );
            const snap = getRoomSnapshot(prevRoomId);
            const liveCount = getRoomListenerCount(prevRoomId);
            const liveVisitors = getRoomVisitors(prevRoomId);
            if (snap) {
              broadcastToRoom(prevRoomId, 'room:state', {
                ...snap,
                listenerCount: liveCount,
                visitors: liveVisitors,
              });
            }
            broadcastToRoom(prevRoomId, 'room:presence', {
              roomId: prevRoomId,
              listenerCount: liveCount,
              visitors: liveVisitors,
            });
            broadcastAll('rooms:updated', { roomId: prevRoomId, reason: 'leave' });
          }
        }

        if (data.event === 'seat:take') {
          const roomId = String(payload.roomId || meta.roomId || '');
          const seatNumber = Number(payload.seatNumber);
          if (!roomId || !seatNumber) return;

          const activeKick = getActiveRoomKick(roomId, userId);
          if (activeKick) return;

          const roomPerm = db.prepare('SELECT mic_permission, owner_id FROM rooms WHERE id = ?').get(roomId) as
            | { mic_permission: string; owner_id: string }
            | undefined;
          if (!roomPerm) return;
          if (seatNumber === 1 && String(roomPerm.owner_id) !== userId) {
            sendToUser(userId, 'room:error', { error: 'Top Seat #1 is reserved exclusively for the Room Owner.' });
            return;
          }
          const actorRole = getRoomUserRole(roomId, userId);
          if (roomPerm.mic_permission === 'invite' && !actorRole) return;

          const seat = db
            .prepare('SELECT user_id, is_locked FROM room_seats WHERE room_id = ? AND seat_number = ?')
            .get(roomId, seatNumber) as { user_id: string | null; is_locked: number } | undefined;

          if (!seat || seat.is_locked || seat.user_id) return;

          db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(
            roomId,
            userId
          );
          db.prepare('UPDATE room_seats SET user_id = ?, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(
            userId,
            roomId,
            seatNumber
          );
          invalidateVoiceSeatCache(roomId, userId);
          incrementUserTask(userId, 'room_invite_1', 1);
          incrementUserTask(userId, 'room_invite_10', 1);

          const snap = getRoomSnapshot(roomId);
          if (snap) {
            broadcastToRoom(roomId, 'room:state', {
              ...snap,
              listenerCount: getRoomListenerCount(roomId),
              visitors: getRoomVisitors(roomId),
            });
          }
        }

        if (data.event === 'seat:leave') {
          const roomId = String(payload.roomId || meta.roomId || '');
          if (!roomId) return;
          db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(
            roomId,
            userId
          );
          invalidateVoiceSeatCache(roomId, userId);
          const snap = getRoomSnapshot(roomId);
          if (snap) {
            const liveVisitors = getRoomVisitors(roomId);
            broadcastToRoom(roomId, 'room:state', {
              ...snap,
              listenerCount: liveVisitors.length,
              visitors: liveVisitors,
            });
          }
        }

        if (data.event === 'seat:mute') {
          const roomId = String(payload.roomId || meta.roomId || '');
          const seatNumber = Number(payload.seatNumber);
          const isMuted = Boolean(payload.isMuted);
          const seat = db
            .prepare('SELECT user_id FROM room_seats WHERE room_id = ? AND seat_number = ?')
            .get(roomId, seatNumber) as { user_id: string | null } | undefined;
          if (!seat) return;
          const role = getRoomUserRole(roomId, userId);
          const canMod = role === 'owner' || role === 'admin' || role === 'moderator' || seat.user_id === userId;
          if (!canMod) return;
          // SVIP 5, 6 & 7 cannot be muted by room owner/admin/mod
          if (seat.user_id && seat.user_id !== userId && isSvipKickMuteProtected(seat.user_id)) {
            return;
          }
          db.prepare('UPDATE room_seats SET is_muted = ? WHERE room_id = ? AND seat_number = ?').run(
            isMuted ? 1 : 0,
            roomId,
            seatNumber
          );
          if (seat.user_id) invalidateVoiceSeatCache(roomId, seat.user_id);
          if (seat.user_id && seat.user_id !== userId) {
            sendToUser(seat.user_id, 'room:muted_notice', { roomId, seatNumber, isMuted });
          }
          const snap = getRoomSnapshot(roomId);
          if (snap) {
            const liveVisitors = getRoomVisitors(roomId);
            broadcastToRoom(roomId, 'room:state', {
              ...snap,
              listenerCount: liveVisitors.length,
              visitors: liveVisitors,
            });
          }
        }

        if (data.event === 'seat:lock' || data.event === 'seat:kick') {
          const roomId = String(payload.roomId || meta.roomId || '');
          const seatNumber = Number(payload.seatNumber);
          const role = getRoomUserRole(roomId, userId);
          const actor = getUserSafe(userId);
          const isGlobalAdmin = actor?.role === 'admin';
          if (role !== 'owner' && role !== 'admin' && role !== 'moderator' && !isGlobalAdmin) return;

          if (data.event === 'seat:lock') {
            const isLocked = Boolean(payload.isLocked);
            const prevSeat = db
              .prepare('SELECT user_id FROM room_seats WHERE room_id = ? AND seat_number = ?')
              .get(roomId, seatNumber) as { user_id: string | null } | undefined;
            // Locking an occupied seat would kick the seated user — protect SVIP 5, 6 & 7
            if (isLocked && prevSeat?.user_id && prevSeat.user_id !== userId && isSvipKickMuteProtected(prevSeat.user_id)) {
              return;
            }
            db.prepare('UPDATE room_seats SET is_locked = ?, user_id = CASE WHEN ? = 1 THEN NULL ELSE user_id END, is_muted = CASE WHEN ? = 1 THEN 0 ELSE is_muted END WHERE room_id = ? AND seat_number = ?').run(
              isLocked ? 1 : 0,
              isLocked ? 1 : 0,
              isLocked ? 1 : 0,
              roomId,
              seatNumber
            );
            if (isLocked && prevSeat?.user_id && prevSeat.user_id !== userId) {
              sendToUser(prevSeat.user_id, 'room:muted_notice', {
                roomId,
                seatNumber,
                isMuted: true,
                removedFromSeat: true,
              });
            }
          } else {
            const kickedRow = db
              .prepare('SELECT user_id FROM room_seats WHERE room_id = ? AND seat_number = ?')
              .get(roomId, seatNumber) as { user_id: string | null } | undefined;
            // SVIP 5, 6 & 7 cannot be kicked from mic seat by room owner/admin/mod
            if (kickedRow?.user_id && kickedRow.user_id !== userId && isSvipKickMuteProtected(kickedRow.user_id)) {
              return;
            }
            if (kickedRow?.user_id) {
              db.prepare(
                'INSERT INTO room_kick_history (id, room_id, user_id, kicked_by, reason) VALUES (?, ?, ?, ?, ?)'
              ).run(`kick_${crypto.randomUUID()}`, roomId, kickedRow.user_id, userId, 'Removed from mic seat');
              if (kickedRow.user_id !== userId) {
                sendToUser(kickedRow.user_id, 'room:muted_notice', {
                  roomId,
                  seatNumber,
                  isMuted: true,
                  removedFromSeat: true,
                });
              }
            }
            db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(
              roomId,
              seatNumber
            );
          }

          const snap = getRoomSnapshot(roomId);
          if (snap) {
            const liveVisitors = getRoomVisitors(roomId);
            broadcastToRoom(roomId, 'room:state', {
              ...snap,
              listenerCount: liveVisitors.length,
              visitors: liveVisitors,
            });
          }
        }

        if (data.event === 'room:chat') {
          const roomId = String(payload.roomId || meta.roomId || '');
          const text = String(payload.message || '').trim().slice(0, 400);
          if (!roomId || !text) return;
          const activeKick = getActiveRoomKick(roomId, userId);
          if (activeKick) return;
          if (roomChatBannedUsers.get(roomId)?.has(userId)) {
            sendToUser(userId, 'room:chat_ban', { roomId, banned: true });
            return;
          }
          const roomPerm = db.prepare('SELECT chat_permission FROM rooms WHERE id = ?').get(roomId) as
            | { chat_permission: string }
            | undefined;
          if (roomPerm?.chat_permission === 'seated') {
            const onSeat = db.prepare('SELECT 1 FROM room_seats WHERE room_id = ? AND user_id = ?').get(roomId, userId);
            const actorRole = getRoomUserRole(roomId, userId);
            if (!onSeat && !actorRole) return;
          }
          const user = getUserSafe(userId);
          if (!user) return;
          const msgId = `rm_${crypto.randomUUID()}`;
          db.prepare(
            'INSERT INTO room_messages (id, room_id, user_id, message, type) VALUES (?, ?, ?, ?, ?)'
          ).run(msgId, roomId, userId, text, 'text');
          incrementUserTask(userId, 'send_message', 1);

          broadcastToRoom(roomId, 'room:chat', {
            id: msgId,
            roomId,
            userId,
            username: user.username,
            avatarUrl: user.avatarUrl,
            vipLevel: user.vipLevel,
            svipLevel: user.svipLevel,
            equippedFrame: user.frameEquipped ? user.equippedFrame : '',
            frameEquipped: Boolean(user.frameEquipped),
            nameColor: user.nameColor,
            superAdminBadge: Boolean(user.superAdminBadge),
            coinSellerBadge: Boolean(user.coinSellerBadge),
            userLevel: user.userLevel,
            message: text,
            type: 'text',
            giftIcon: '',
            createdAt: new Date().toISOString(),
          });
        }

        if (data.event === 'voice:speaking') {
          const roomId = String(payload.roomId || meta.roomId || '');
          if (!roomId) return;
          broadcastToRoom(
            roomId,
            'voice:speaking',
            { userId, speaking: Boolean(payload.speaking) },
            userId
          );
        }

        if (data.event === 'voice:fx') {
          const roomId = String(payload.roomId || meta.roomId || '');
          if (!roomId) return;
          broadcastToRoom(roomId, 'voice:fx', {
            userId,
            fxId: String(payload.fxId || 'normal'),
          });
        }

        if (data.event === 'webrtc:signal') {
          const targetUserId = String(payload.targetUserId || '');
          const signalRoomId = String(payload.roomId || meta.roomId || '');
          if (!targetUserId || targetUserId === userId) return;
          sendToUser(targetUserId, 'webrtc:signal', {
            fromUserId: userId,
            signal: payload.signal,
            roomId: signalRoomId,
          });
        }

        if (data.event === 'voice:audio') {
          const roomId = String(payload.roomId || meta.roomId || '');
          const pcm = typeof payload.pcm === 'string' ? payload.pcm : '';
          const codec = payload.codec === 'adpcm' ? 'adpcm' : 'pcm';
          const sr = Math.min(48000, Math.max(8000, Math.trunc(Number(payload.sr || 16000))));
          if (!roomId || !pcm || pcm.length > 24000) return;
          if (!canUserSpeakInRoomFast(roomId, userId)) return;
          if (!meta.roomId) {
            meta.roomId = roomId;
          }
          broadcastToRoom(
            roomId,
            'voice:audio',
            {
              fromUserId: userId,
              roomId,
              sr,
              codec,
              pcm,
            },
            userId
          );
        }

        if (data.event === 'room:music_control') {
          const roomId = String(payload.roomId || meta.roomId || '');
          const action = String(payload.action || '');
          if (!roomId) return;
          // Strictly allow ONLY Room Owner, Room Admin, or App Admin to control room music
          const actorRoomRole = getRoomUserRole(roomId, userId);
          const actorUserRow = db
            .prepare('SELECT role, super_admin_badge FROM users WHERE id = ?')
            .get(userId) as { role?: string; super_admin_badge?: number } | undefined;
          const canControlRoomMusic =
            actorRoomRole === 'owner' ||
            actorRoomRole === 'admin' ||
            actorUserRow?.role === 'admin' ||
            Number(actorUserRow?.super_admin_badge || 0) === 1;
          if (!canControlRoomMusic) {
            return;
          }
          const current = roomMusicMap.get(roomId);
          if (!current) {
            if (action === 'stop') {
              broadcastToRoom(roomId, 'room:music', { roomId, stopped: true });
            }
            return;
          }
          const now = Date.now();
          if (action === 'stop') {
            roomMusicMap.delete(roomId);
            cleanupRoomMusicFile(current.audioUrl);
            broadcastToRoom(roomId, 'room:music', { roomId, stopped: true, serverNowMs: now });
            return;
          }
          const reportedPos = Number(payload.positionSec);
          const computedPos = Number.isFinite(reportedPos) && reportedPos >= 0
            ? reportedPos
            : current.positionSec + (current.isPlaying ? Math.max(0, (now - current.updatedAtMs) / 1000) : 0);

          if (action === 'pause') {
            current.isPlaying = false;
            current.positionSec = Number(computedPos.toFixed(3));
            current.updatedAtMs = now;
            roomMusicMap.set(roomId, current);
            broadcastToRoom(roomId, 'room:music', { ...current, serverNowMs: now });
          } else if (action === 'play' || action === 'seek') {
            current.isPlaying = action === 'play' ? true : current.isPlaying;
            current.positionSec = Number(computedPos.toFixed(3));
            current.updatedAtMs = now;
            roomMusicMap.set(roomId, current);
            broadcastToRoom(roomId, 'room:music', { ...current, serverNowMs: now });
          }
        }
      } catch (err) {
        console.error('WS message error:', err);
      }
    });

    ws.on('close', () => {
      const prevRoomId = meta.roomId;
      clients.delete(meta);
      const stillInPrevRoom =
        prevRoomId &&
        Array.from(clients).some((c) => c.ws.readyState === WebSocket.OPEN && c.userId === userId && c.roomId === prevRoomId);
      const stillOnlineAnywhere = isUserOnlineGloballyFn(userId);

      // Do NOT remove users from room seats on WebSocket disconnect, backgrounding, or reconnects.
      // Users remain seated in their room indefinitely until they explicitly leave or are kicked by Host/Mod.
      if (prevRoomId && !stillInPrevRoom) {
        const snap = getRoomSnapshot(prevRoomId);
        const liveCount = getRoomListenerCount(prevRoomId);
        const liveVisitors = getRoomVisitors(prevRoomId);
        if (snap) {
          broadcastToRoom(prevRoomId, 'room:presence', {
            roomId: prevRoomId,
            listenerCount: liveCount,
            visitors: liveVisitors,
          });
        }
      }
      if (!stillOnlineAnywhere) {
        removeUserFromAllGamesFn(userId);
        const prevTimer = pendingDisconnectTimers.get(userId);
        if (prevTimer) clearTimeout(prevTimer);
        const graceTimer = setTimeout(() => {
          pendingDisconnectTimers.delete(userId);
          if (isUserOnlineGloballyFn(userId)) return;
          broadcastAll('presence:online_updated', { userId, onlineCount: getOnlineUserIds().size });
        }, 15_000);
        pendingDisconnectTimers.set(userId, graceTimer);
      }
    });
  });

  // ---------------- AUTH ROUTES ----------------
  app.post('/api/auth/register', (req, res) => {
    const {
      username,
      phone = '',
      email = '',
      password,
      country = 'Pakistan',
      language = 'Urdu',
      deviceId = '',
      referrerUid = '',
    } = req.body || {};
    const cleanName = String(username || '').trim().slice(0, 32);
    const rawPhoneInput = String(phone || '').trim();
    const canonicalPhone = rawPhoneInput ? normalizePhoneNumber(rawPhoneInput) : '';
    const rawEmail = String(email || '').trim().toLowerCase().replace(/\s+/g, '');
    const cleanPass = String(password || '').trim();
    const cleanDeviceId = String(deviceId || '').trim().slice(0, 120);
    const cleanReferrerUid = String(referrerUid || '').trim().replace(/[^0-9A-Za-z_-]/g, '').slice(0, 40);

    if (!cleanName || cleanName.length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters' });
      return;
    }
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid Gmail / Email address (e.g. yourname@gmail.com)' });
      return;
    }
    if (rawPhoneInput && !canonicalPhone) {
      res.status(400).json({ error: 'Please enter a valid mobile number (7–15 digits, e.g. 03001234567)' });
      return;
    }
    if (!rawEmail && !canonicalPhone) {
      res.status(400).json({ error: 'Please enter your Gmail / Email address (or mobile number)' });
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }

    if (canonicalPhone) {
      const phoneExists = db
        .prepare('SELECT id, unique_uid FROM users WHERE phone = ?')
        .get(canonicalPhone) as { id: string; unique_uid: string } | undefined;
      if (phoneExists) {
        res.status(409).json({
          error: `This mobile number is already registered (ID: ${phoneExists.unique_uid}). Sign in to open your existing ID & level.`,
        });
        return;
      }
    }

    const cleanEmail = rawEmail || `phone_${canonicalPhone.replace(/\D/g, '')}@phone.havoice.local`;
    const emailExists = db
      .prepare('SELECT id, unique_uid FROM users WHERE LOWER(TRIM(email)) = ?')
      .get(cleanEmail) as { id: string; unique_uid: string } | undefined;
    if (emailExists) {
      res.status(409).json({
        error: `This Gmail is already registered (ID: ${emailExists.unique_uid}). Please Sign In with this Gmail to open your existing ID.`,
      });
      return;
    }

    const userId = `u_${crypto.randomUUID().slice(0, 8)}`;
    const hash = bcrypt.hashSync(cleanPass, 10);

    const generateSequentialUid = () => {
      const maxRow = db
        .prepare(
          "SELECT MAX(CAST(unique_uid AS INTEGER)) as max_uid FROM users WHERE unique_uid GLOB '[0-9]*' AND CAST(unique_uid AS INTEGER) >= 10012026"
        )
        .get() as { max_uid?: number } | undefined;
      let candidate = maxRow?.max_uid ? Number(maxRow.max_uid) + 1 : 10012026;
      while (db.prepare('SELECT 1 FROM users WHERE unique_uid = ?').get(String(candidate))) {
        candidate += 1;
      }
      return String(candidate);
    };

    let inserted = false;
    for (let retry = 0; retry < 5; retry++) {
      const uniqueUid = generateSequentialUid();
      try {
        db.prepare(`
          INSERT INTO users (
            id, unique_uid, username, phone, email, password_hash, bio, country, language,
            role, vip_level, svip_level, svip_points, user_level, exp, name_color, coins, demo_points, diamonds,
            super_admin_badge, coin_seller_badge, last_device_id
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'user', 0, 0, 0, 0, 0, '', 0, 10000, 0, 0, 0, ?)
        `).run(
          userId,
          uniqueUid,
          cleanName,
          canonicalPhone,
          cleanEmail,
          hash,
          'New on RUMI STAR!',
          country,
          language,
          cleanDeviceId
        );
        inserted = true;
        break;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('users.phone')) {
          res.status(409).json({ error: 'This mobile number is already registered. Please sign in.' });
          return;
        }
        if (msg.includes('users.email')) {
          res.status(409).json({ error: 'This Gmail is already registered. Please Sign In with this Gmail.' });
          return;
        }
        if (msg.includes('users.unique_uid') && retry < 4) {
          continue;
        }
        throw err;
      }
    }
    if (!inserted) {
      res.status(500).json({ error: 'Unable to assign a unique ID right now, please try again.' });
      return;
    }

    if (cleanDeviceId) {
      db.prepare("UPDATE users SET last_device_id = '' WHERE last_device_id = ? AND id != ?").run(cleanDeviceId, userId);
    }

    ensureUserTasks(userId);

    // Flush newly created user record to main SQLite DB file immediately
    try {
      db.pragma('wal_checkpoint(PASSIVE)');
    } catch {
      // non-fatal
    }

    const createdUser = getUserSafe(userId);
    const welcomeUid = createdUser ? String(createdUser.uniqueUid) : '';

    // Credit 7 Lakh (700,000) Coins to inviter ONLY when the invited user registers a new ID via their invite link
    if (cleanReferrerUid) {
      const referrer = db
        .prepare('SELECT id, unique_uid, username, last_device_id FROM users WHERE unique_uid = ? OR id = ?')
        .get(cleanReferrerUid, cleanReferrerUid) as
        | { id: string; unique_uid: string; username: string; last_device_id?: string }
        | undefined;
      if (referrer && referrer.id !== userId) {
        const INVITE_SIGNUP_COINS = 700_000;
        db.transaction(() => {
          db.prepare('UPDATE users SET referred_by = ? WHERE id = ?').run(referrer.id, userId);
          db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(INVITE_SIGNUP_COINS, referrer.id);
          db.prepare(
            'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
          ).run(
            `tx_${crypto.randomUUID()}`,
            referrer.id,
            'invite_signup_reward',
            'coins',
            INVITE_SIGNUP_COINS,
            `Invite Signup Reward (7 Lakh Coins) — ${cleanName} (ID: ${welcomeUid})`
          );
        })();
        const updatedReferrer = getUserSafe(referrer.id);
        if (updatedReferrer) {
          sendToUser(referrer.id, 'wallet:updated', { user: updatedReferrer });
        }
        sendOfficialRumiStarInboxMessage(
          referrer.id,
          `🎉 Congratulations ${referrer.username}! Your invited friend ${cleanName} (ID: ${welcomeUid}) just created their RUMI STAR account using your invite link. You earned +700,000 Coins (7 Lakh)!`,
          'Invite Reward: +7 Lakh Coins!',
          'invite_reward'
        );
      }
    }

    sendOfficialRumiStarInboxMessage(
      userId,
      `Welcome to RUMI STAR, ${cleanName}! 🌟 Your permanent User ID is ${welcomeUid} (Lv.0 · SVIP 0). Claim your Daily Check-in rewards, top up safely via Wallet or Official Coin Sellers, and enjoy live voice rooms!`,
      'Welcome to RUMI STAR!',
      'welcome'
    );

    const token = signToken(userId);
    res.status(201).json({ token, user: createdUser });
  });

  app.post('/api/auth/login', (req, res) => {
    const { identifier, phone, email, password, deviceId = '' } = req.body || {};
    const rawLogin = String(identifier || email || phone || '').trim();
    const rawPass = String(password || '');
    const trimmedPass = rawPass.trim();
    const cleanDeviceId = String(deviceId || '').trim().slice(0, 120);

    if (!rawLogin) {
      res.status(400).json({ error: 'Please enter your registered Gmail, mobile number, or User ID' });
      return;
    }

    let row: { id: string; password_hash: string } | undefined;

    if (rawLogin.includes('@')) {
      // 1. Email / Gmail login: match case-insensitively and NEVER misinterpret digits in Gmail as a phone number
      const cleanLoginEmail = rawLogin.toLowerCase().replace(/\s+/g, '');
      row = db
        .prepare('SELECT id, password_hash FROM users WHERE LOWER(TRIM(email)) = ?')
        .get(cleanLoginEmail) as { id: string; password_hash: string } | undefined;
    } else {
      const compactNumeric = rawLogin.replace(/\s+/g, '');
      // 2. Exact User ID match (supports 4-digit Custom UIDs, 6-digit, and 8-digit Real IDs)
      if (/^\d{4,12}$/.test(compactNumeric)) {
        row = db
          .prepare('SELECT id, password_hash FROM users WHERE unique_uid = ?')
          .get(compactNumeric) as { id: string; password_hash: string } | undefined;
      }

      // 3. Canonical mobile number match
      if (!row) {
        const canonicalPhone = normalizePhoneNumber(rawLogin);
        if (canonicalPhone) {
          row = db
            .prepare('SELECT id, password_hash FROM users WHERE phone = ?')
            .get(canonicalPhone) as { id: string; password_hash: string } | undefined;
        }
      }
    }

    const passwordMatches =
      Boolean(row) &&
      (bcrypt.compareSync(rawPass, row!.password_hash) ||
        (trimmedPass !== rawPass && bcrypt.compareSync(trimmedPass, row!.password_hash)));

    if (!row || !passwordMatches) {
      res.status(401).json({ error: 'Invalid Gmail / Mobile / ID or password' });
      return;
    }
    const banState = resolveUserBanState(row.id);
    if (banState.isBanned) {
      res.status(403).json({
        error: `This User ID is blocked (${banState.banReason}). ${banState.remainingText}`,
        banInfo: {
          reason: banState.banReason,
          bannedUntil: banState.bannedUntil,
          remainingText: banState.remainingText,
        },
      });
      return;
    }
    if (cleanDeviceId) {
      db.prepare("UPDATE users SET last_device_id = '' WHERE last_device_id = ? AND id != ?").run(cleanDeviceId, row.id);
      db.prepare('UPDATE users SET last_device_id = ? WHERE id = ?').run(cleanDeviceId, row.id);
    }
    ensureUserTasks(row.id);
    const token = signToken(row.id);
    res.json({ token, user: getUserSafe(row.id) });
  });

  const getOwnedRoomForCloudSync = (userId: string) => {
    const ownedRow = db
      .prepare(
        `SELECT r.*, u.unique_uid as owner_uid
         FROM rooms r
         JOIN users u ON u.id = r.owner_id
         WHERE r.owner_id = ?
           AND r.id NOT IN (${HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',')})
         ORDER BY r.is_active DESC, r.created_at DESC
         LIMIT 1`
      )
      .get(userId, ...HIDDEN_DEMO_ROOM_IDS) as Record<string, unknown> | undefined;
    if (!ownedRow) return null;
    if (Number(ownedRow.is_active || 0) !== 1) {
      db.prepare('UPDATE rooms SET is_active = 1 WHERE id = ?').run(String(ownedRow.id));
    }
    const liveRoomHeat = db
      .prepare('SELECT COALESCE(SUM(coins_spent), 0) as total FROM gift_history WHERE room_id = ?')
      .get(String(ownedRow.id)) as { total: number } | undefined;
    const totalGiftCoins = Number(ownedRow.base_gift_coins || 0) + Number(liveRoomHeat?.total || 0);
    return {
      id: String(ownedRow.id),
      roomId: String(ownedRow.id),
      ownerUid: String(ownedRow.owner_uid || ''),
      title: String(ownedRow.title || 'My Voice Room'),
      announcement: String(ownedRow.announcement || ''),
      category: String(ownedRow.category || 'Party'),
      country: String(ownedRow.country || 'Pakistan'),
      language: String(ownedRow.language || 'Urdu'),
      themeId: String(ownedRow.theme_id || 'aurora_palace'),
      coverUrl: String(ownedRow.cover_url || ''),
      roomFrameId: String(ownedRow.room_frame_id || ''),
      maxSeats: Number(ownedRow.max_seats || 12),
      chatPermission: String(ownedRow.chat_permission || 'anyone'),
      micPermission: String(ownedRow.mic_permission || 'anyone'),
      giftPermission: String(ownedRow.gift_permission || 'anyone'),
      entryEffectsEnabled: Number(ownedRow.entry_effects_enabled ?? 1) === 1,
      superMic: Number(ownedRow.super_mic || 0) === 1,
      gameEnabled: Number(ownedRow.game_enabled ?? 1) === 1,
      gameType: String(ownedRow.game_type || 'wheel'),
      gameRoundSeconds: Number(ownedRow.game_round_seconds || 13),
      tags: parseRoomTags(ownedRow.tags),
      totalGiftCoins,
      totalHeat: totalGiftCoins,
      isActive: true,
    };
  };

  const PERMANENT_SPECIAL_UID_EXPIRES_MS = 4_102_444_800_000; // Year 2100

  const assignPermanentRoyal3DigitUid = (
    userId: string,
    roleType: 'super_admin' | 'official' | 'cs' | 'admin',
    explicitCustomUid?: string
  ): string | null => {
    const row = db
      .prepare('SELECT id, unique_uid, original_unique_uid, custom_uid_expires_at FROM users WHERE id = ?')
      .get(userId) as
      | { id: string; unique_uid: string; original_unique_uid?: string; custom_uid_expires_at?: number }
      | undefined;
    if (!row) return null;

    const currentUid = String(row.unique_uid || '').trim();
    const cleanedExplicit = String(explicitCustomUid || '').replace(/\D/g, '');
    if (cleanedExplicit && cleanedExplicit.length >= 2 && cleanedExplicit.length <= 4) {
      const taken = db
        .prepare('SELECT id FROM users WHERE unique_uid = ? AND id != ?')
        .get(cleanedExplicit, userId);
      if (taken) return null;
      const orig = String(row.original_unique_uid || '').trim() || currentUid;
      db.prepare(
        'UPDATE users SET unique_uid = ?, original_unique_uid = ?, custom_uid_expires_at = ? WHERE id = ?'
      ).run(cleanedExplicit, orig === cleanedExplicit ? '' : orig, PERMANENT_SPECIAL_UID_EXPIRES_MS, userId);
      return cleanedExplicit;
    }

    // Distinct non-overlapping 2-digit Custom ID ranges per role:
    // Super Admin: 10-29 | Official: 30-49 | CS: 50-69 | Admin: 70-89
    const preferredByRole: Record<'super_admin' | 'official' | 'cs' | 'admin', string[]> = {
      super_admin: ['11', '10', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29'],
      official: ['33', '30', '31', '32', '34', '35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46', '47', '48', '49'],
      cs: ['55', '50', '51', '52', '53', '54', '56', '57', '58', '59', '60', '61', '62', '63', '64', '65', '66', '67', '68', '69'],
      admin: ['77', '70', '71', '72', '73', '74', '75', '76', '78', '79', '80', '81', '82', '83', '84', '85', '86', '87', '88', '89'],
    };
    const candidates = preferredByRole[roleType];

    // If user already holds a 2-digit ID from this role's distinct range, keep it permanent
    if (candidates.includes(currentUid)) {
      db.prepare('UPDATE users SET custom_uid_expires_at = ? WHERE id = ?').run(
        PERMANENT_SPECIAL_UID_EXPIRES_MS,
        userId
      );
      return currentUid;
    }

    let chosen = '';
    for (const cand of candidates) {
      const exists = db.prepare('SELECT 1 FROM users WHERE unique_uid = ? AND id != ?').get(cand, userId);
      if (!exists) {
        chosen = cand;
        break;
      }
    }
    if (!chosen) return currentUid;

    const orig = String(row.original_unique_uid || '').trim() || currentUid;
    db.prepare(
      'UPDATE users SET unique_uid = ?, original_unique_uid = ?, custom_uid_expires_at = ? WHERE id = ?'
    ).run(chosen, orig === chosen ? '' : orig, PERMANENT_SPECIAL_UID_EXPIRES_MS, userId);
    return chosen;
  };

  const restoreCloudCpBondForUser = (userId: string, snap: Record<string, unknown> | null | undefined): boolean => {
    if (!snap || !userId) return false;
    const partnerFb = String(snap.cpPartnerFirebaseUid || '').trim();
    const partnerUid = String(snap.cpPartnerUniqueUid || '').trim();
    if (!partnerFb && !partnerUid) return false;

    let partnerRow: { id: string } | undefined;
    if (partnerFb) {
      partnerRow = db.prepare('SELECT id FROM users WHERE firebase_uid = ? LIMIT 1').get(partnerFb) as
        | { id: string }
        | undefined;
    }
    if (!partnerRow && partnerUid) {
      partnerRow = db
        .prepare('SELECT id FROM users WHERE unique_uid = ? OR original_unique_uid = ? LIMIT 1')
        .get(partnerUid, partnerUid) as { id: string } | undefined;
    }
    if (!partnerRow || partnerRow.id === userId) return false;

    const cpLevel = Math.max(1, Math.min(50, Math.trunc(Number(snap.cpLevel || 1) || 1)));
    const cpExp = Math.max(0, Math.trunc(Number(snap.cpExp || 0) || 0));
    const cpRingId = String(snap.cpRingId || 'ring_diamond').trim().slice(0, 64) || 'ring_diamond';

    const existingBond = db
      .prepare(
        `SELECT id, level, exp, status FROM cp_relations
         WHERE type = 'cp' AND ((user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?))
         LIMIT 1`
      )
      .get(userId, partnerRow.id, partnerRow.id, userId) as
      | { id: string; level: number; exp: number; status: string }
      | undefined;

    if (existingBond) {
      const nextLvl = Math.max(Number(existingBond.level || 1), cpLevel);
      const nextExp = Math.max(Number(existingBond.exp || 0), cpExp);
      db.prepare(
        "UPDATE cp_relations SET status = 'accepted', level = ?, exp = ?, ring_id = CASE WHEN ? != '' THEN ? ELSE ring_id END WHERE id = ?"
      ).run(nextLvl, nextExp, cpRingId, cpRingId, existingBond.id);
      return true;
    }

    const eitherHasCp = db
      .prepare(
        "SELECT id FROM cp_relations WHERE type = 'cp' AND status = 'accepted' AND (user_a IN (?, ?) OR user_b IN (?, ?)) LIMIT 1"
      )
      .get(userId, partnerRow.id, userId, partnerRow.id);
    if (eitherHasCp) return false;

    try {
      db.prepare(
        `INSERT INTO cp_relations (id, user_a, user_b, type, level, exp, status, ring_id)
         VALUES (?, ?, ?, 'cp', ?, ?, 'accepted', ?)`
      ).run(`cp_${crypto.randomUUID().slice(0, 10)}`, userId, partnerRow.id, cpLevel, cpExp, cpRingId);
      return true;
    } catch {
      return false;
    }
  };

  const restoreCloudRoomsForUser = (userId: string, verifiedFirebaseUid: string, rawCloudRooms: unknown) => {
    if (!Array.isArray(rawCloudRooms) || rawCloudRooms.length === 0) return false;
    const validRooms = rawCloudRooms
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .filter(
        (r) =>
          String(r.ownerFirebaseUid || '') === verifiedFirebaseUid &&
          /^[a-zA-Z0-9_-]{1,64}$/.test(String(r.roomId || '')) &&
          !HIDDEN_DEMO_ROOM_IDS.includes(String(r.roomId || ''))
      )
      .sort((a, b) => Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0));

    const best = validRooms[0];
    const cloudTotalGiftCoins = Math.max(0, Math.trunc(Number(best?.totalGiftCoins || 0) || 0));

    const existingOwned = db
      .prepare(
        `SELECT id, is_active, max_seats, COALESCE(base_gift_coins, 0) as base_gift_coins FROM rooms
         WHERE owner_id = ?
           AND id NOT IN (${HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',')})
         LIMIT 1`
      )
      .get(userId, ...HIDDEN_DEMO_ROOM_IDS) as
      | { id: string; is_active?: number; max_seats?: number; base_gift_coins?: number }
      | undefined;
    if (existingOwned?.id) {
      let repaired = false;
      if (Number(existingOwned.is_active || 0) !== 1) {
        db.prepare('UPDATE rooms SET is_active = 1 WHERE id = ?').run(existingOwned.id);
        repaired = true;
      }
      if (cloudTotalGiftCoins > 0) {
        const liveHeatRow = db
          .prepare('SELECT COALESCE(SUM(coins_spent), 0) as total FROM gift_history WHERE room_id = ?')
          .get(existingOwned.id) as { total: number } | undefined;
        const liveHeat = Number(liveHeatRow?.total || 0);
        const neededBase = Math.max(0, cloudTotalGiftCoins - liveHeat);
        if (neededBase > Number(existingOwned.base_gift_coins || 0)) {
          db.prepare('UPDATE rooms SET base_gift_coins = ? WHERE id = ?').run(neededBase, existingOwned.id);
          repaired = true;
        }
      }
      db.prepare('INSERT OR IGNORE INTO room_roles (room_id, user_id, role) VALUES (?, ?, ?)').run(
        existingOwned.id,
        userId,
        'owner'
      );
      const seatCount = db
        .prepare('SELECT COUNT(*) as c FROM room_seats WHERE room_id = ?')
        .get(existingOwned.id) as { c: number };
      const targetSeats = Math.max(8, Math.min(13, Number(existingOwned.max_seats || 12)));
      if ((seatCount?.c || 0) < targetSeats) {
        const seatStmt = db.prepare(
          'INSERT OR IGNORE INTO room_seats (room_id, seat_number, user_id, is_muted, is_locked) VALUES (?, ?, NULL, 0, 0)'
        );
        for (let s = 1; s <= targetSeats; s++) {
          seatStmt.run(existingOwned.id, s);
        }
        repaired = true;
      }
      return repaired;
    }

    if (!best) return false;

    const roomId = String(best.roomId).slice(0, 64);
    const idCollision = db.prepare('SELECT id, owner_id FROM rooms WHERE id = ?').get(roomId) as
      | { id: string; owner_id: string }
      | undefined;
    if (idCollision && idCollision.owner_id !== userId) return false;

    const title = String(best.title || 'My Voice Room').trim().slice(0, 60) || 'My Voice Room';
    const announcement =
      String(best.announcement || '').trim().slice(0, 200) ||
      'Welcome to RUMI STAR! Enjoy live voice chat, gifts, and friendly conversations.';
    const category = String(best.category || 'Party').trim().slice(0, 40) || 'Party';
    const country = String(best.country || 'Pakistan').trim().slice(0, 40) || 'Pakistan';
    const language = String(best.language || 'Urdu').trim().slice(0, 40) || 'Urdu';
    const themeId = String(best.themeId || 'aurora_palace').trim().slice(0, 60) || 'aurora_palace';
    const coverUrl =
      String(best.coverUrl || '').trim().slice(0, 500) ||
      '/src/assets/images/bg_aurora_palace_1794908132663.jpg';
    const roomFrameId = String(best.roomFrameId || '').trim().slice(0, 64);
    const allowedSeats = [8, 10, 12, 13];
    const maxSeats = allowedSeats.includes(Number(best.maxSeats)) ? Number(best.maxSeats) : 12;
    const chatPermission = best.chatPermission === 'seated' ? 'seated' : 'anyone';
    const micPermission = best.micPermission === 'invite' ? 'invite' : 'anyone';
    const giftPermission =
      best.giftPermission === 'seated' || best.giftPermission === 'off' ? best.giftPermission : 'anyone';
    const entryEffectsEnabled = best.entryEffectsEnabled !== false ? 1 : 0;
    const superMic = best.superMic ? 1 : 0;
    const gameEnabled = best.gameEnabled !== false ? 1 : 0;
    const gameType =
      best.gameType === 'crash' || best.gameType === 'slots' ? best.gameType : 'wheel';
    const gameRoundSeconds = Math.max(5, Math.min(30, Math.trunc(Number(best.gameRoundSeconds || 13))));
    const tagsJson = JSON.stringify(normalizeRoomTagsInput(best.tags));

    db.transaction(() => {
      db.prepare(
        `INSERT OR IGNORE INTO rooms (
           id, title, category, country, language, cover_url, owner_id, max_seats,
           announcement, password, theme_id, tags, room_frame_id, chat_permission,
           mic_permission, gift_permission, entry_effects_enabled, super_mic,
           game_enabled, game_type, game_round_seconds, base_gift_coins, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      ).run(
        roomId,
        title,
        category,
        country,
        language,
        coverUrl,
        userId,
        maxSeats,
        announcement,
        themeId,
        tagsJson,
        roomFrameId,
        chatPermission,
        micPermission,
        giftPermission,
        entryEffectsEnabled,
        superMic,
        gameEnabled,
        gameType,
        gameRoundSeconds,
        cloudTotalGiftCoins
      );
      db.prepare('INSERT OR IGNORE INTO room_roles (room_id, user_id, role) VALUES (?, ?, ?)').run(
        roomId,
        userId,
        'owner'
      );
      const seatStmt = db.prepare(
        'INSERT OR IGNORE INTO room_seats (room_id, seat_number, user_id, is_muted, is_locked) VALUES (?, ?, NULL, 0, 0)'
      );
      for (let s = 1; s <= maxSeats; s++) {
        seatStmt.run(roomId, s);
      }
    })();
    return true;
  };

  const restoreCloudAvatarForUser = (
    userId: string,
    localAvatarUrl: string,
    localCloudSyncedAt: number,
    cloudAvatarMedia: unknown
  ): boolean => {
    if (!cloudAvatarMedia || typeof cloudAvatarMedia !== 'object') return false;
    const rawDataUrl = String((cloudAvatarMedia as Record<string, unknown>).dataUrl || '').trim();
    if (!rawDataUrl.startsWith('data:image/')) return false;
    const mediaUpdatedAtMs = Math.max(
      0,
      Math.trunc(Number((cloudAvatarMedia as Record<string, unknown>).updatedAtMs || 0) || 0)
    );
    const trimmedLocal = String(localAvatarUrl || '').trim();
    const localMissing = !trimmedLocal || (trimmedLocal.startsWith('/uploads/') && !isLocalUploadAvailable(trimmedLocal));
    const localIsDefaultOrRemote = !trimmedLocal.startsWith('/uploads/');
    const cloudIsNewer = mediaUpdatedAtMs > 0 && (localCloudSyncedAt === 0 || mediaUpdatedAtMs > localCloudSyncedAt);
    if (!localMissing && !localIsDefaultOrRemote && !cloudIsNewer) {
      return false;
    }
    const restoredUrl = saveAvatarFromDataUrl(rawDataUrl);
    if (!restoredUrl) return false;
    db.prepare(
      'UPDATE users SET avatar_url = ?, cloud_synced_at = MAX(COALESCE(cloud_synced_at, 0), ?) WHERE id = ?'
    ).run(restoredUrl, Math.max(mediaUpdatedAtMs, Date.now()), userId);
    return true;
  };

  const restoreCloudRoomCoverForUser = (
    userId: string,
    localCloudSyncedAt: number,
    cloudRoomCoverMedia: unknown
  ): boolean => {
    if (!cloudRoomCoverMedia || typeof cloudRoomCoverMedia !== 'object') return false;
    const rawDataUrl = String((cloudRoomCoverMedia as Record<string, unknown>).dataUrl || '').trim();
    if (!rawDataUrl.startsWith('data:image/')) return false;
    const mediaUpdatedAtMs = Math.max(
      0,
      Math.trunc(Number((cloudRoomCoverMedia as Record<string, unknown>).updatedAtMs || 0) || 0)
    );
    const ownedRoom = db
      .prepare(
        `SELECT id, cover_url FROM rooms
         WHERE owner_id = ?
           AND id NOT IN (${HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',')})
         ORDER BY is_active DESC, created_at ASC
         LIMIT 1`
      )
      .get(userId, ...HIDDEN_DEMO_ROOM_IDS) as { id: string; cover_url?: string } | undefined;
    if (!ownedRoom?.id) return false;
    const currentCover = String(ownedRoom.cover_url || '').trim();
    const coverMissing =
      !currentCover || (currentCover.startsWith('/uploads/') && !isLocalUploadAvailable(currentCover));
    const coverIsDefaultTheme =
      currentCover.startsWith('/src/assets/images/') || currentCover.startsWith('/assets/themes/');
    const cloudIsNewer = mediaUpdatedAtMs > 0 && (localCloudSyncedAt === 0 || mediaUpdatedAtMs > localCloudSyncedAt);
    if (!coverMissing && !coverIsDefaultTheme && !cloudIsNewer) {
      return false;
    }
    const restoredCoverUrl = saveRoomCoverFromDataUrl(rawDataUrl);
    if (!restoredCoverUrl) return false;
    db.prepare('UPDATE rooms SET cover_url = ? WHERE id = ?').run(restoredCoverUrl, ownedRoom.id);
    return true;
  };

  const saveProfileBgFromDataUrl = (rawDataUrl: string): string | null => {
    const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
      String(rawDataUrl || '').trim()
    );
    if (!match) return null;
    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const buf = Buffer.from(match[2], 'base64');
    if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) return null;
    const fileName = `profile_bg_${crypto.randomUUID()}.${ext}`;
    const destPath = path.resolve(uploadsDir, fileName);
    if (!destPath.startsWith(uploadsDir + path.sep)) return null;
    fs.writeFileSync(destPath, buf);
    const urlPath = `/uploads/${fileName}`;
    persistUploadedMedia(urlPath, buf, `image/${rawExt === 'jpg' ? 'jpeg' : rawExt}`);
    return urlPath;
  };

  const restoreCloudProfileBgForUser = (
    userId: string,
    localTheme: string,
    localCloudSyncedAt: number,
    cloudProfileBgMedia: unknown,
    snapTheme?: unknown
  ): boolean => {
    const trimmedLocal = String(localTheme || '').trim();
    const localMissing = !trimmedLocal || (trimmedLocal.startsWith('/uploads/') && !isLocalUploadAvailable(trimmedLocal));
    if (cloudProfileBgMedia && typeof cloudProfileBgMedia === 'object') {
      const rawDataUrl = String((cloudProfileBgMedia as Record<string, unknown>).dataUrl || '').trim();
      const mediaUpdatedAtMs = Math.max(
        0,
        Math.trunc(Number((cloudProfileBgMedia as Record<string, unknown>).updatedAtMs || 0) || 0)
      );
      const cloudIsNewer = mediaUpdatedAtMs > 0 && (localCloudSyncedAt === 0 || mediaUpdatedAtMs > localCloudSyncedAt);
      if (rawDataUrl.startsWith('data:image/') && (localMissing || cloudIsNewer)) {
        const restoredBgUrl = saveProfileBgFromDataUrl(rawDataUrl);
        if (restoredBgUrl) {
          db.prepare(
            'UPDATE users SET equipped_profile_theme = ?, cloud_synced_at = MAX(COALESCE(cloud_synced_at, 0), ?) WHERE id = ?'
          ).run(restoredBgUrl, Math.max(mediaUpdatedAtMs, Date.now()), userId);
          return true;
        }
      }
    }
    const cleanSnapTheme = String(snapTheme || '').trim().slice(0, 500);
    if (localMissing && cleanSnapTheme && !cleanSnapTheme.startsWith('/uploads/')) {
      db.prepare('UPDATE users SET equipped_profile_theme = ? WHERE id = ?').run(cleanSnapTheme, userId);
      return true;
    }
    return false;
  };

  app.post('/api/auth/firebase', async (req, res) => {
    const {
      idToken,
      deviceId = '',
      referrerUid = '',
      cloudSnapshot = null,
      cloudRooms = [],
      cloudAvatarMedia = null,
      cloudRoomCoverMedia = null,
      cloudProfileBgMedia = null,
    } = req.body || {};
    const cleanDeviceId = String(deviceId || '').trim().slice(0, 120);
    const cleanReferrerUid = String(referrerUid || '').trim();

    let verified: VerifiedFirebaseToken;
    try {
      verified = await verifyFirebaseIdToken(String(idToken || ''));
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid or expired Google Firebase sign-in token',
      });
      return;
    }

    const snap =
      cloudSnapshot &&
      typeof cloudSnapshot === 'object' &&
      String((cloudSnapshot as Record<string, unknown>).uid || '') === verified.firebaseUid
        ? (cloudSnapshot as Record<string, unknown>)
        : null;

    const cleanNum = (v: unknown, min: number, max: number, fallback: number) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.trunc(n)));
    };
    const cleanNonNeg = (v: unknown, fallback = 0) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) return fallback;
      return Math.trunc(n);
    };
    const snapUpdatedAtMs = snap ? cleanNonNeg(snap.updatedAtMs, 0) : 0;
    const snapAdminSyncAt = snap ? cleanNonNeg(snap.adminSyncAt, 0) : 0;
    // Any Cloud Firestore snapshot saved before the global fresh reset epoch must NOT restore
    // old SVIP, levels, coins, diamonds, SVIP/store frames, entries, or families — while still
    // keeping Seller IDs/coins, CP Hearts, DPs, Rooms, custom UIDs, and Role Badges intact.
    const isPreResetSnapshot = Boolean(snap && snapUpdatedAtMs < GLOBAL_FRESH_RESET_EPOCH_MS);
    const keepCloudProgress = Boolean(snap) && !isPreResetSnapshot;

    // 1. Locate existing account by verified firebase_uid first, then exact normalized email
    type ExistingUserReconcileRow = {
      id: string;
      unique_uid?: string;
      firebase_uid?: string;
      avatar_url?: string;
      equipped_profile_theme?: string;
      coins?: number;
      demo_points?: number;
      diamonds?: number;
      user_level?: number;
      exp?: number;
      vip_level?: number;
      svip_level?: number;
      svip_points?: number;
      popularity?: number;
      streak_days?: number;
      cloud_synced_at?: number;
      admin_updated_at?: number;
      local_dirty?: number;
      local_updated_at?: number;
    };
    const reconcileCols =
      'id, unique_uid, firebase_uid, avatar_url, equipped_profile_theme, coins, demo_points, diamonds, user_level, exp, vip_level, svip_level, svip_points, popularity, streak_days, cloud_synced_at, admin_updated_at, local_dirty, local_updated_at';

    let existingRow = db
      .prepare(`SELECT ${reconcileCols} FROM users WHERE firebase_uid = ?`)
      .get(verified.firebaseUid) as ExistingUserReconcileRow | undefined;

    if (!existingRow) {
      existingRow = db
        .prepare(`SELECT ${reconcileCols} FROM users WHERE LOWER(TRIM(email)) = ?`)
        .get(verified.email) as ExistingUserReconcileRow | undefined;
    }

    if (existingRow) {
      const banState = resolveUserBanState(existingRow.id);
      if (banState.isBanned) {
        res.status(403).json({
          error: `This User ID is blocked (${banState.banReason}). ${banState.remainingText}`,
          banInfo: {
            reason: banState.banReason,
            bannedUntil: banState.bannedUntil,
            remainingText: banState.remainingText,
          },
        });
        return;
      }

      if (existingRow.firebase_uid !== verified.firebaseUid) {
        try {
          db.prepare('UPDATE users SET firebase_uid = ? WHERE id = ?').run(
            verified.firebaseUid,
            existingRow.id
          );
        } catch {
          // ignore if unique constraint race
        }
      }

      let reconciledFromCloud = false;
      const localCloudSyncedAt = cleanNonNeg(existingRow.cloud_synced_at, 0);
      const localAdminUpdatedAt = cleanNonNeg(existingRow.admin_updated_at, 0);
      const localDirty = Number(existingRow.local_dirty || 0) === 1;

      // Zero-rollback reconciliation:
      // - Monotonic progress (EXP, ID Level, SVIP Points/Level, Popularity, Owned Items) NEVER rolls back.
      // - If local SQLite has unsynced live changes (local_dirty = 1, e.g., offline Seller coin transfer,
      //   gift earnings, or game win), preserve SQLite's live coins/diamonds instead of rolling back to older cloud data.
      // - If local SQLite is clean (local_dirty = 0) and Cloud Firestore has a newer snapshot (e.g., from another
      //   container/device or older container image), restore the newer cloud balances & cosmetics cleanly.
      if (snap && keepCloudProgress) {
        const snapHasAnyAdminGrant = Boolean(
          snap.superAdminBadge ||
            snap.coinSellerBadge ||
            cleanNonNeg(snap.sellerCoins, 0) > 0 ||
            cleanNonNeg(snap.officialBadgeUntil, 0) > 0 ||
            cleanNonNeg(snap.csBadgeUntil, 0) > 0 ||
            cleanNonNeg(snap.guideBadgeUntil, 0) > 0
        );
        const cloudHasNewerAdminState =
          snapAdminSyncAt > localAdminUpdatedAt ||
          (localAdminUpdatedAt === 0 && snapHasAnyAdminGrant);
        const snapCoins = cleanNonNeg(snap.coins, 0);
        const localCoins = cleanNonNeg(existingRow.coins, 0);
        const cloudHasNewerUserState =
          !localDirty &&
          (
            (snapUpdatedAtMs > 0 && (localCloudSyncedAt === 0 || snapUpdatedAtMs > localCloudSyncedAt + 2000)) ||
            (snapCoins > 0 && localCoins === 0)
          );

        const mergedExp = Math.max(cleanNonNeg(existingRow.exp, 0), cleanNonNeg(snap.exp, 0));
        const mergedUserLevel = Math.max(
          cleanNum(existingRow.user_level, 0, 1000, 0),
          cleanNum(snap.userLevel, 0, 1000, 0),
          calculateUserLevel(mergedExp)
        );
        const mergedSvipPoints = Math.max(
          cleanNonNeg(existingRow.svip_points, 0),
          cleanNonNeg(snap.svipPoints, 0)
        );
        const mergedSvipLevel = Math.max(
          cleanNum(existingRow.svip_level, 0, 20, 0),
          cleanNum(snap.svipLevel, 0, 20, 0)
        );
        const mergedVipLevel = Math.max(
          cleanNum(existingRow.vip_level, 0, 100, 0),
          cleanNum(snap.vipLevel, 0, 100, 0)
        );
        const mergedPopularity = Math.max(
          cleanNonNeg(existingRow.popularity, 0),
          cleanNonNeg(snap.popularity, 0)
        );
        const snapTotalGiftSent = cleanNonNeg(snap.totalGiftSent, 0);
        if (snapTotalGiftSent > 0) {
          const liveSentRow = db
            .prepare('SELECT COALESCE(SUM(coins_spent), 0) as total FROM gift_history WHERE sender_id = ?')
            .get(existingRow.id) as { total: number } | undefined;
          const neededBaseSent = Math.max(0, snapTotalGiftSent - Number(liveSentRow?.total || 0));
          db.prepare(
            'UPDATE users SET base_gift_sent = MAX(COALESCE(base_gift_sent, 0), ?) WHERE id = ?'
          ).run(neededBaseSent, existingRow.id);
        }

        // Restore active custom UID (including permanent 3-digit 111/444/555 or 4-digit vanity UID) if valid in cloud
        const snapCustomUid = String(snap.customUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
        const snapCustomExp = cleanNonNeg(snap.customUidExpiresAt, 0);
        if (snapCustomUid && snapCustomExp > Date.now() && existingRow.unique_uid !== snapCustomUid) {
          const taken = db
            .prepare('SELECT id FROM users WHERE unique_uid = ? AND id != ?')
            .get(snapCustomUid, existingRow.id);
          if (!taken) {
            const origBase = String(snap.uniqueUid || existingRow.unique_uid || '').trim();
            db.prepare(
              'UPDATE users SET unique_uid = ?, original_unique_uid = CASE WHEN original_unique_uid = \'\' THEN ? ELSE original_unique_uid END, custom_uid_expires_at = ? WHERE id = ?'
            ).run(snapCustomUid, origBase, snapCustomExp, existingRow.id);
            reconciledFromCloud = true;
          }
        }

        if (cloudHasNewerUserState) {
          const restoredFrame = String(snap.selectedFrameId || snap.equippedFrame || '').trim().slice(0, 80);
          const restoredFrameEquipped =
            typeof snap.frameEquipped === 'boolean'
              ? snap.frameEquipped
              : Boolean(restoredFrame);
          const restoredVehicle = String(snap.selectedEntryId || snap.equippedVehicle || '').trim().slice(0, 80);
          const restoredProfileTheme = String(snap.equippedProfileTheme || '').trim().slice(0, 500);

          db.prepare(
            `UPDATE users
             SET username = CASE WHEN ? != '' THEN ? ELSE username END,
                 bio = ?,
                 country = CASE WHEN ? != '' THEN ? ELSE country END,
                 language = CASE WHEN ? != '' THEN ? ELSE language END,
                 coins = ?,
                 demo_points = ?,
                 diamonds = ?,
                 user_level = ?,
                 exp = ?,
                 vip_level = ?,
                 svip_level = ?,
                 svip_points = ?,
                 popularity = ?,
                 streak_days = MAX(COALESCE(streak_days, 0), ?),
                 last_checkin_date = CASE WHEN ? != '' THEN ? ELSE last_checkin_date END,
                 equipped_frame = ?,
                 selected_frame_id = ?,
                 frame_status = ?,
                 frame_equipped = ?,
                 equipped_vehicle = ?,
                 selected_entry_id = ?,
                 name_color = ?,
                 equipped_profile_theme = CASE WHEN ? != '' THEN ? ELSE equipped_profile_theme END,
                 family_id = CASE WHEN ? != '' THEN ? ELSE family_id END,
                 seller_whatsapp = CASE WHEN ? != '' THEN ? ELSE seller_whatsapp END,
                 seller_hide_balance = ?,
                 cloud_synced_at = ?,
                 local_dirty = 0
             WHERE id = ?`
          ).run(
            String(snap.username || '').trim().slice(0, 32),
            String(snap.username || '').trim().slice(0, 32),
            String(snap.bio || '').trim().slice(0, 200),
            String(snap.country || '').trim().slice(0, 40),
            String(snap.country || '').trim().slice(0, 40),
            String(snap.language || '').trim().slice(0, 40),
            String(snap.language || '').trim().slice(0, 40),
            snapCoins,
            cleanNonNeg(snap.demoPoints, 10000),
            cleanNonNeg(snap.diamonds, 0),
            mergedUserLevel,
            mergedExp,
            mergedVipLevel,
            mergedSvipLevel,
            mergedSvipPoints,
            mergedPopularity,
            cleanNum(snap.streakDays, 0, 10000, 0),
            String(snap.lastCheckinDate || '').trim().slice(0, 32),
            String(snap.lastCheckinDate || '').trim().slice(0, 32),
            restoredFrame,
            restoredFrame,
            restoredFrameEquipped && restoredFrame ? 'equipped' : 'none',
            restoredFrameEquipped && restoredFrame ? 1 : 0,
            restoredVehicle,
            restoredVehicle,
            String(snap.nameColor || '').trim().slice(0, 40),
            restoredProfileTheme,
            restoredProfileTheme,
            String(snap.familyId || '').trim().slice(0, 64),
            String(snap.familyId || '').trim().slice(0, 64),
            String(snap.sellerWhatsapp || '').trim().slice(0, 40),
            String(snap.sellerWhatsapp || '').trim().slice(0, 40),
            snap.sellerHideBalance ? 1 : 0,
            Math.max(snapUpdatedAtMs, Date.now()),
            existingRow.id
          );
          reconciledFromCloud = true;
        } else if (
          mergedExp > cleanNonNeg(existingRow.exp, 0) ||
          mergedUserLevel > cleanNum(existingRow.user_level, 0, 1000, 0) ||
          mergedSvipPoints > cleanNonNeg(existingRow.svip_points, 0) ||
          mergedSvipLevel > cleanNum(existingRow.svip_level, 0, 20, 0) ||
          mergedPopularity > cleanNonNeg(existingRow.popularity, 0)
        ) {
          // Even when SQLite has live local coins, never let monotonic progress lag behind Cloud Firestore
          db.prepare(
            `UPDATE users
             SET user_level = ?,
                 exp = ?,
                 vip_level = ?,
                 svip_level = ?,
                 svip_points = ?,
                 popularity = ?,
                 cloud_synced_at = MAX(COALESCE(cloud_synced_at, 0), ?)
             WHERE id = ?`
          ).run(
            mergedUserLevel,
            mergedExp,
            mergedVipLevel,
            mergedSvipLevel,
            mergedSvipPoints,
            mergedPopularity,
            snapUpdatedAtMs,
            existingRow.id
          );
          reconciledFromCloud = true;
        }

        // Always restore accepted CP relationship from Cloud Firestore if missing in SQLite
        if (restoreCloudCpBondForUser(existingRow.id, snap)) {
          reconciledFromCloud = true;
        }

        // Always UNION owned items from Cloud Firestore so purchased/SVIP frames & entries never vanish
        if (Array.isArray(snap.ownedItemIds) && snap.ownedItemIds.length > 0) {
          const expiresIso = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
          const insertInv = db.prepare(
            'INSERT OR IGNORE INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, ?, ?)'
          );
          for (const rawItem of snap.ownedItemIds.slice(0, 100)) {
            const itemId = String(rawItem || '').trim().slice(0, 80);
            if (!itemId) continue;
            const already = db
              .prepare('SELECT 1 FROM user_inventory WHERE user_id = ? AND item_id = ? LIMIT 1')
              .get(existingRow.id, itemId);
            if (!already) {
              insertInv.run(`inv_${crypto.randomUUID().slice(0, 10)}`, existingRow.id, itemId, expiresIso);
              reconciledFromCloud = true;
            }
          }
        }

        // Authoritative Admin state restoration (Seller ID, Seller Coins, Super Admin, Official/CS/Guide tags)
        if (cloudHasNewerAdminState) {
          const restoredSuperAdmin = snap.superAdminBadge ? 1 : 0;
          const restoredCoinSeller = snap.coinSellerBadge ? 1 : 0;
          const restoredSellerCoins = cleanNonNeg(snap.sellerCoins, 0);
          const restoredSellerAssigned = cleanNonNeg(snap.sellerAssignedTotal, 0);
          const restoredSellerOrders3d = cleanNum(snap.sellerOrders3d, 0, 1000000, 0);
          const restoredSellerFrozen = snap.sellerFrozen ? 1 : 0;
          const restoredSellerWa = String(snap.sellerWhatsapp || '').trim().slice(0, 40);
          const restoredOfficialUntil = cleanNonNeg(snap.officialBadgeUntil, 0);
          const restoredCsUntil = cleanNonNeg(snap.csBadgeUntil, 0);
          const restoredGuideUntil = cleanNonNeg(snap.guideBadgeUntil, 0);
          const restoredRole = snap.role === 'admin' ? 'admin' : 'user';
          const restoredFrame = String(snap.selectedFrameId || snap.equippedFrame || '').trim().slice(0, 80);
          const restoredFrameEquipped =
            typeof snap.frameEquipped === 'boolean'
              ? snap.frameEquipped
              : Boolean(restoredFrame);

          db.prepare(
            `UPDATE users
             SET role = ?,
                 super_admin_badge = ?,
                 coin_seller_badge = ?,
                 seller_coins = ?,
                 seller_assigned_total = ?,
                 seller_whatsapp = CASE WHEN ? != '' THEN ? ELSE seller_whatsapp END,
                 seller_orders_3d = ?,
                 seller_frozen = ?,
                 official_badge_until = ?,
                 cs_badge_until = ?,
                 guide_badge_until = ?,
                 selected_frame_id = CASE WHEN ? != '' THEN ? ELSE selected_frame_id END,
                 equipped_frame = CASE WHEN ? != '' THEN ? ELSE equipped_frame END,
                 frame_status = CASE WHEN ? != '' THEN ? ELSE frame_status END,
                 frame_equipped = CASE WHEN ? != '' THEN ? ELSE frame_equipped END,
                 admin_updated_at = ?,
                 cloud_synced_at = MAX(COALESCE(cloud_synced_at, 0), ?)
             WHERE id = ?`
          ).run(
            restoredRole,
            restoredSuperAdmin,
            restoredCoinSeller,
            restoredSellerCoins,
            restoredSellerAssigned,
            restoredSellerWa,
            restoredSellerWa,
            restoredSellerOrders3d,
            restoredSellerFrozen,
            restoredOfficialUntil,
            restoredCsUntil,
            restoredGuideUntil,
            restoredFrame,
            restoredFrame,
            restoredFrame,
            restoredFrame,
            restoredFrame,
            restoredFrameEquipped && restoredFrame ? 'equipped' : 'none',
            restoredFrame,
            restoredFrameEquipped && restoredFrame ? 1 : 0,
            snapAdminSyncAt,
            Math.max(snapUpdatedAtMs, snapAdminSyncAt),
            existingRow.id
          );
          reconciledFromCloud = true;
        }
      } else if (snap && isPreResetSnapshot) {
        // Pre-reset Cloud Firestore doc: preserve active custom UID, CP Heart, Seller ID/coins & Role Badges,
        // while keeping SQLite's clean SVIP 0 / Lv.0 / 0 coins state and forcing client to overwrite Firestore.
        const snapCustomUid = String(snap.customUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
        const snapCustomExp = cleanNonNeg(snap.customUidExpiresAt, 0);
        if (snapCustomUid && snapCustomExp > Date.now() && existingRow.unique_uid !== snapCustomUid) {
          const taken = db
            .prepare('SELECT id FROM users WHERE unique_uid = ? AND id != ?')
            .get(snapCustomUid, existingRow.id);
          if (!taken) {
            const origBase = String(snap.uniqueUid || existingRow.unique_uid || '').trim();
            db.prepare(
              "UPDATE users SET unique_uid = ?, original_unique_uid = CASE WHEN original_unique_uid = '' THEN ? ELSE original_unique_uid END, custom_uid_expires_at = ? WHERE id = ?"
            ).run(snapCustomUid, origBase, snapCustomExp, existingRow.id);
            reconciledFromCloud = true;
          }
        }
        if (restoreCloudCpBondForUser(existingRow.id, snap)) {
          reconciledFromCloud = true;
        }
        const snapHasAnyAdminGrant = Boolean(
          snap.superAdminBadge ||
            snap.coinSellerBadge ||
            cleanNonNeg(snap.sellerCoins, 0) > 0 ||
            cleanNonNeg(snap.officialBadgeUntil, 0) > 0 ||
            cleanNonNeg(snap.csBadgeUntil, 0) > 0 ||
            cleanNonNeg(snap.guideBadgeUntil, 0) > 0
        );
        const cloudHasNewerAdminState =
          snapAdminSyncAt > localAdminUpdatedAt ||
          (localAdminUpdatedAt === 0 && snapHasAnyAdminGrant);
        if (cloudHasNewerAdminState) {
          const roleFrame = resolvePreservedRoleFrameFromSnap(snap);
          db.prepare(
            `UPDATE users
             SET role = ?,
                 super_admin_badge = ?,
                 coin_seller_badge = ?,
                 seller_coins = ?,
                 seller_assigned_total = ?,
                 seller_whatsapp = CASE WHEN ? != '' THEN ? ELSE seller_whatsapp END,
                 seller_orders_3d = ?,
                 seller_frozen = ?,
                 official_badge_until = ?,
                 cs_badge_until = ?,
                 guide_badge_until = ?,
                 selected_frame_id = ?,
                 equipped_frame = ?,
                 frame_status = ?,
                 frame_equipped = ?,
                 admin_updated_at = ?,
                 local_dirty = 1
             WHERE id = ?`
          ).run(
            snap.role === 'admin' ? 'admin' : 'user',
            snap.superAdminBadge ? 1 : 0,
            snap.coinSellerBadge ? 1 : 0,
            cleanNonNeg(snap.sellerCoins, 0),
            cleanNonNeg(snap.sellerAssignedTotal, 0),
            String(snap.sellerWhatsapp || '').trim().slice(0, 40),
            String(snap.sellerWhatsapp || '').trim().slice(0, 40),
            cleanNum(snap.sellerOrders3d, 0, 1000000, 0),
            snap.sellerFrozen ? 1 : 0,
            cleanNonNeg(snap.officialBadgeUntil, 0),
            cleanNonNeg(snap.csBadgeUntil, 0),
            cleanNonNeg(snap.guideBadgeUntil, 0),
            roleFrame,
            roleFrame,
            roleFrame ? 'equipped' : 'none',
            roleFrame ? 1 : 0,
            snapAdminSyncAt,
            existingRow.id
          );
          reconciledFromCloud = true;
        }
      }

      // Restore permanent Profile DP & Profile Background if wiped after container restart or newer in cloud
      if (restoreCloudAvatarForUser(existingRow.id, String(existingRow.avatar_url || ''), localCloudSyncedAt, cloudAvatarMedia)) {
        reconciledFromCloud = true;
      }
      if (
        restoreCloudProfileBgForUser(
          existingRow.id,
          String(existingRow.equipped_profile_theme || ''),
          localCloudSyncedAt,
          cloudProfileBgMedia,
          snap?.equippedProfileTheme
        )
      ) {
        reconciledFromCloud = true;
      }

      // Restore permanent user room if missing from SQLite after container restart
      const roomRestored = restoreCloudRoomsForUser(existingRow.id, verified.firebaseUid, cloudRooms);
      // Restore permanent Room DP even when room row already exists in SQLite (e.g. after restart or next-day reopen)
      const roomCoverRestored = restoreCloudRoomCoverForUser(existingRow.id, localCloudSyncedAt, cloudRoomCoverMedia);
      if (roomRestored || roomCoverRestored) {
        reconciledFromCloud = true;
        broadcastAll('rooms:updated', { ownerId: existingRow.id });
      }

      if (cleanDeviceId) {
        db.prepare("UPDATE users SET last_device_id = '' WHERE last_device_id = ? AND id != ?").run(
          cleanDeviceId,
          existingRow.id
        );
        db.prepare('UPDATE users SET last_device_id = ? WHERE id = ?').run(
          cleanDeviceId,
          existingRow.id
        );
      }

      ensureUserTasks(existingRow.id);
      flushWalSafe('PASSIVE');

      const token = signToken(existingRow.id);
      res.json({
        token,
        user: getUserSafe(existingRow.id),
        ownedItemIds: getUserOwnedItemIds(existingRow.id),
        ownedRoom: getOwnedRoomForCloudSync(existingRow.id),
        isNewAccount: false,
        restoredFromCloud: reconciledFromCloud,
        forceCloudOverwrite: isPreResetSnapshot,
      });
      return;
    }

    // 2. Account does not exist in local SQLite yet -> either restore from verified Firestore cloudSnapshot or create brand-new permanent ID
    const generateSequentialUid = () => {
      const maxRow = db
        .prepare(
          "SELECT MAX(CAST(unique_uid AS INTEGER)) as max_uid FROM users WHERE unique_uid GLOB '[0-9]*' AND CAST(unique_uid AS INTEGER) >= 10012026"
        )
        .get() as { max_uid?: number } | undefined;
      let candidate = maxRow?.max_uid ? Number(maxRow.max_uid) + 1 : 10012026;
      while (db.prepare('SELECT 1 FROM users WHERE unique_uid = ?').get(String(candidate))) {
        candidate += 1;
      }
      return String(candidate);
    };

    const userId = `u_${crypto.randomUUID().slice(0, 8)}`;
    const randomPasswordHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 8);
    const defaultName =
      verified.name || verified.email.split('@')[0]?.slice(0, 24) || 'Rumi Star User';

    const restoredUsername = snap
      ? String(snap.username || defaultName).trim().slice(0, 32) || defaultName
      : defaultName;
    const restoredAvatar = snap
      ? String(snap.avatarUrl || verified.picture || '').trim().slice(0, 500)
      : verified.picture;
    const restoredBio = snap
      ? String(snap.bio || 'New on RUMI STAR!').trim().slice(0, 200)
      : 'New on RUMI STAR!';
    const restoredCountry = snap
      ? String(snap.country || 'Pakistan').trim().slice(0, 40) || 'Pakistan'
      : 'Pakistan';
    const restoredLanguage = snap
      ? String(snap.language || 'Urdu').trim().slice(0, 40) || 'Urdu'
      : 'Urdu';
    const restoredGenderRaw = snap ? String(snap.gender || 'Male') : 'Male';
    const restoredGender =
      restoredGenderRaw === 'Female'
        ? 'Female'
        : restoredGenderRaw === 'Other'
        ? 'Other'
        : 'Male';
    const restoredAge = snap ? cleanNum(snap.age, 18, 99, 24) : 24;
    const restoredCoins = keepCloudProgress ? cleanNonNeg(snap!.coins, 0) : 0;
    const restoredDemoPoints = keepCloudProgress ? cleanNonNeg(snap!.demoPoints, 10000) : 10000;
    const restoredDiamonds = keepCloudProgress ? cleanNonNeg(snap!.diamonds, 0) : 0;
    const restoredUserLevel = keepCloudProgress ? cleanNum(snap!.userLevel, 0, 1000, 0) : 0;
    const restoredExp = keepCloudProgress ? cleanNonNeg(snap!.exp, 0) : 0;
    const restoredVipLevel = keepCloudProgress ? cleanNum(snap!.vipLevel, 0, 100, 0) : 0;
    const restoredSvipLevel = keepCloudProgress ? cleanNum(snap!.svipLevel, 0, 20, 0) : 0;
    const restoredSvipPoints = keepCloudProgress ? cleanNonNeg(snap!.svipPoints, 0) : 0;
    const restoredPopularity = keepCloudProgress ? cleanNonNeg(snap!.popularity, 0) : 0;
    const restoredStreakDays = keepCloudProgress ? cleanNum(snap!.streakDays, 0, 10000, 0) : 0;
    const restoredLastCheckin = keepCloudProgress ? String(snap!.lastCheckinDate || '').trim().slice(0, 32) : '';
    const restoredFrame = keepCloudProgress
      ? String(snap!.selectedFrameId || snap!.equippedFrame || '').trim().slice(0, 80)
      : isPreResetSnapshot
      ? resolvePreservedRoleFrameFromSnap(snap)
      : '';
    const restoredFrameEquipped = keepCloudProgress
      ? typeof snap!.frameEquipped === 'boolean'
        ? snap!.frameEquipped
        : Boolean(restoredFrame)
      : Boolean(restoredFrame);
    const restoredVehicle = keepCloudProgress
      ? String(snap!.selectedEntryId || snap!.equippedVehicle || '').trim().slice(0, 80)
      : '';
    const restoredNameColor = keepCloudProgress ? String(snap!.nameColor || '').trim().slice(0, 40) : '';
    const restoredFamilyId = keepCloudProgress ? String(snap!.familyId || '').trim().slice(0, 64) : '';
    const restoredRole = Boolean(snap) && snap?.role === 'admin' ? 'admin' : 'user';
    const restoredSuperAdmin = Boolean(snap) && snap?.superAdminBadge ? 1 : 0;
    const restoredCoinSeller = Boolean(snap) && snap?.coinSellerBadge ? 1 : 0;
    const restoredSellerCoins = snap ? cleanNonNeg(snap?.sellerCoins, 0) : 0;
    const restoredSellerAssigned = snap ? cleanNonNeg(snap?.sellerAssignedTotal, 0) : 0;
    const restoredSellerWhatsapp = snap ? String(snap?.sellerWhatsapp || '').trim().slice(0, 40) : '';
    const restoredSellerOrders3d = snap ? cleanNum(snap?.sellerOrders3d, 0, 1000000, 0) : 0;
    const restoredSellerFrozen = Boolean(snap) && snap?.sellerFrozen ? 1 : 0;
    const restoredSellerHideBalance = Boolean(snap) && snap?.sellerHideBalance ? 1 : 0;
    const restoredOfficialUntil = snap ? cleanNonNeg(snap?.officialBadgeUntil, 0) : 0;
    const restoredCsUntil = snap ? cleanNonNeg(snap?.csBadgeUntil, 0) : 0;
    const restoredGuideUntil = snap ? cleanNonNeg(snap?.guideBadgeUntil, 0) : 0;

    // Preserve exact permanent ID & active custom UID when restoring from Firestore
    const rawSnapUniqueUid = snap
      ? String(snap.uniqueUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)
      : '';
    const rawSnapCustomUid = snap
      ? String(snap.customUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)
      : '';
    const rawSnapCustomExpires = snap ? cleanNonNeg(snap.customUidExpiresAt, 0) : 0;
    const customStillActive = Boolean(rawSnapCustomUid && rawSnapCustomExpires > Date.now());

    let preferredUid = customStillActive ? rawSnapCustomUid : rawSnapUniqueUid;
    let preferredOriginalUid = customStillActive ? rawSnapUniqueUid : '';
    let preferredCustomExpires = customStillActive ? rawSnapCustomExpires : 0;

    if (preferredUid) {
      const collision = db.prepare('SELECT 1 FROM users WHERE unique_uid = ?').get(preferredUid);
      if (collision) {
        preferredUid = '';
        preferredOriginalUid = '';
        preferredCustomExpires = 0;
      }
    }

    let inserted = false;
    for (let retry = 0; retry < 5; retry++) {
      const finalUid = retry === 0 && preferredUid ? preferredUid : generateSequentialUid();
      const finalOriginalUid = retry === 0 && preferredUid ? preferredOriginalUid : '';
      const finalCustomExpires = retry === 0 && preferredUid ? preferredCustomExpires : 0;
      try {
        db.prepare(`
          INSERT INTO users (
            id, unique_uid, original_unique_uid, custom_uid_expires_at, firebase_uid,
            username, phone, email, password_hash, avatar_url, bio, country, language,
            gender, age, role, vip_level, svip_level, svip_points, user_level, exp,
            coins, demo_points, diamonds, popularity, streak_days, last_checkin_date,
            equipped_frame, selected_frame_id, frame_status, frame_equipped,
            equipped_vehicle, selected_entry_id, name_color, family_id,
            super_admin_badge, coin_seller_badge, seller_coins, seller_assigned_total,
            seller_whatsapp, seller_orders_3d, seller_frozen, seller_hide_balance,
            official_badge_until, cs_badge_until, guide_badge_until,
            cloud_synced_at, admin_updated_at, last_device_id
          )
          VALUES (
            ?, ?, ?, ?, ?,
            ?, '', ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?
          )
        `).run(
          userId,
          finalUid,
          finalOriginalUid,
          finalCustomExpires,
          verified.firebaseUid,
          restoredUsername,
          verified.email,
          randomPasswordHash,
          restoredAvatar,
          restoredBio,
          restoredCountry,
          restoredLanguage,
          restoredGender,
          restoredAge,
          restoredRole,
          restoredVipLevel,
          restoredSvipLevel,
          restoredSvipPoints,
          restoredUserLevel,
          restoredExp,
          restoredCoins,
          restoredDemoPoints,
          restoredDiamonds,
          restoredPopularity,
          restoredStreakDays,
          restoredLastCheckin,
          restoredFrame,
          restoredFrame,
          restoredFrameEquipped && restoredFrame ? 'equipped' : 'none',
          restoredFrameEquipped && restoredFrame ? 1 : 0,
          restoredVehicle,
          restoredVehicle,
          restoredNameColor,
          restoredFamilyId,
          restoredSuperAdmin,
          restoredCoinSeller,
          restoredSellerCoins,
          restoredSellerAssigned,
          restoredSellerWhatsapp,
          restoredSellerOrders3d,
          restoredSellerFrozen,
          restoredSellerHideBalance,
          restoredOfficialUntil,
          restoredCsUntil,
          restoredGuideUntil,
          isPreResetSnapshot ? 0 : snapUpdatedAtMs > 0 ? snapUpdatedAtMs : Date.now(),
          snapAdminSyncAt,
          cleanDeviceId
        );
        if (isPreResetSnapshot) {
          db.prepare('UPDATE users SET local_dirty = 1, local_updated_at = ? WHERE id = ?').run(Date.now(), userId);
        }
        inserted = true;
        break;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('users.unique_uid') && retry < 4) {
          continue;
        }
        throw err;
      }
    }

    if (!inserted) {
      res.status(500).json({ error: 'Unable to create or restore your account right now. Please try again.' });
      return;
    }

    // Restore owned inventory items if coming from a post-refresh Firestore snapshot
    if (keepCloudProgress && snap && Array.isArray(snap.ownedItemIds)) {
      const expiresIso = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      const insertInv = db.prepare(
        'INSERT OR IGNORE INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, ?, ?)'
      );
      for (const rawItem of snap.ownedItemIds.slice(0, 100)) {
        const itemId = String(rawItem || '').trim().slice(0, 80);
        if (!itemId) continue;
        insertInv.run(`inv_${crypto.randomUUID().slice(0, 10)}`, userId, itemId, expiresIso);
      }
    }

    // Restore persistent lifetime gift sending ranking total (only post-reset) & CP relationship (always) from Cloud Firestore
    if (snap) {
      if (keepCloudProgress) {
        const snapTotalGiftSent = cleanNonNeg(snap.totalGiftSent, 0);
        if (snapTotalGiftSent > 0) {
          db.prepare('UPDATE users SET base_gift_sent = MAX(COALESCE(base_gift_sent, 0), ?) WHERE id = ?').run(
            snapTotalGiftSent,
            userId
          );
        }
      }
      restoreCloudCpBondForUser(userId, snap);
    }

    // Restore permanent Profile DP & Profile Background from Cloud Firestore media if user had uploaded one
    restoreCloudAvatarForUser(userId, restoredAvatar, 0, cloudAvatarMedia);
    restoreCloudProfileBgForUser(userId, '', 0, cloudProfileBgMedia, snap?.equippedProfileTheme);

    // Restore permanent room & Room DP from Cloud Firestore if user already created one before restart
    const newBranchRoomRestored = restoreCloudRoomsForUser(userId, verified.firebaseUid, cloudRooms);
    const newBranchCoverRestored = restoreCloudRoomCoverForUser(userId, 0, cloudRoomCoverMedia);
    if (newBranchRoomRestored || newBranchCoverRestored) {
      broadcastAll('rooms:updated', { ownerId: userId });
    }

    if (cleanDeviceId) {
      db.prepare("UPDATE users SET last_device_id = '' WHERE last_device_id = ? AND id != ?").run(
        cleanDeviceId,
        userId
      );
    }

    ensureUserTasks(userId);
    flushWalSafe('PASSIVE');

    const createdUser = getUserSafe(userId);
    const welcomeUid = createdUser ? String(createdUser.uniqueUid) : '';
    const isNewAccount = !snap;

    // Credit 7 Lakh Coins to inviter ONLY for brand-new accounts (not cloud restores)
    if (isNewAccount && cleanReferrerUid) {
      const referrer = db
        .prepare('SELECT id, unique_uid, username FROM users WHERE unique_uid = ? OR id = ?')
        .get(cleanReferrerUid, cleanReferrerUid) as
        | { id: string; unique_uid: string; username: string }
        | undefined;
      if (referrer && referrer.id !== userId) {
        const INVITE_SIGNUP_COINS = 700_000;
        db.transaction(() => {
          db.prepare('UPDATE users SET referred_by = ? WHERE id = ?').run(referrer.id, userId);
          db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(
            INVITE_SIGNUP_COINS,
            referrer.id
          );
          db.prepare(
            'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
          ).run(
            `tx_${crypto.randomUUID()}`,
            referrer.id,
            'invite_signup_reward',
            'coins',
            INVITE_SIGNUP_COINS,
            `Invite Signup Reward (7 Lakh Coins) — ${restoredUsername} (ID: ${welcomeUid})`
          );
        })();
        const updatedReferrer = getUserSafe(referrer.id);
        if (updatedReferrer) {
          sendToUser(referrer.id, 'wallet:updated', { user: updatedReferrer });
        }
        sendOfficialRumiStarInboxMessage(
          referrer.id,
          `🎉 Congratulations ${referrer.username}! Your invited friend ${restoredUsername} (ID: ${welcomeUid}) joined RUMI STAR with Google using your invite link. You earned +700,000 Coins (7 Lakh)!`,
          'Invite Reward: +7 Lakh Coins!',
          'invite_reward'
        );
      }
    }

    if (isNewAccount) {
      sendOfficialRumiStarInboxMessage(
        userId,
        `Welcome to RUMI STAR, ${restoredUsername}! 🌟 Your permanent Google-linked User ID is ${welcomeUid}. Your ID, Level, Coins & SVIP are now saved permanently to your Google account!`,
        'Welcome to RUMI STAR!',
        'welcome'
      );
    }

    const token = signToken(userId);
    res.status(isNewAccount ? 201 : 200).json({
      token,
      user: createdUser,
      ownedItemIds: getUserOwnedItemIds(userId),
      ownedRoom: getOwnedRoomForCloudSync(userId),
      isNewAccount,
      restoredFromCloud: !isNewAccount,
      forceCloudOverwrite: isPreResetSnapshot,
    });
  });

  app.post('/api/auth/demo-login', (req, res) => {
    const account = String(req.body?.account || 'malik');
    const cleanDeviceId = String(req.body?.deviceId || '').trim().slice(0, 120);
    const targetEmail = account === 'admin' ? 'admin@malikpk.com' : 'malik@malikpk.com';
    const row = db.prepare('SELECT id FROM users WHERE email = ?').get(targetEmail) as
      | { id: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Demo account unavailable' });
      return;
    }
    const banState = resolveUserBanState(row.id);
    if (banState.isBanned) {
      res.status(403).json({
        error: `This User ID is blocked (${banState.banReason}). ${banState.remainingText}`,
        banInfo: {
          reason: banState.banReason,
          bannedUntil: banState.bannedUntil,
          remainingText: banState.remainingText,
        },
      });
      return;
    }
    if (cleanDeviceId) {
      db.prepare("UPDATE users SET last_device_id = '' WHERE last_device_id = ? AND id != ?").run(cleanDeviceId, row.id);
      db.prepare('UPDATE users SET last_device_id = ? WHERE id = ?').run(cleanDeviceId, row.id);
    }
    ensureUserTasks(row.id);
    const token = signToken(row.id);
    res.json({ token, user: getUserSafe(row.id) });
  });

  // Same-device automatic session resume
  app.post('/api/auth/device-resume', (req, res) => {
    const cleanDeviceId = String(req.body?.deviceId || '').trim().slice(0, 120);
    if (!cleanDeviceId || cleanDeviceId.length < 6) {
      res.status(400).json({ error: 'Valid deviceId required' });
      return;
    }
    const row = db
      .prepare('SELECT id FROM users WHERE last_device_id = ? LIMIT 1')
      .get(cleanDeviceId) as { id: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'No saved account bound to this device' });
      return;
    }
    const banState = resolveUserBanState(row.id);
    if (banState.isBanned) {
      res.status(403).json({
        error: `Your User ID is blocked (${banState.banReason}). ${banState.remainingText}`,
        banInfo: {
          reason: banState.banReason,
          bannedUntil: banState.bannedUntil,
          remainingText: banState.remainingText,
        },
      });
      return;
    }
    ensureUserTasks(row.id);
    const token = signToken(row.id);
    res.json({ token, user: getUserSafe(row.id) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const cleanDeviceId = String(req.body?.deviceId || '').trim().slice(0, 120);
    const token = extractToken(req);
    let clearedByToken = false;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
        db.prepare("UPDATE users SET last_device_id = '' WHERE id = ?").run(decoded.userId);
        clearedByToken = true;
      } catch {
        // ignore
      }
    }
    if (!clearedByToken && cleanDeviceId) {
      db.prepare("UPDATE users SET last_device_id = '' WHERE last_device_id = ?").run(cleanDeviceId);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const headerDeviceId = String(req.headers['x-device-id'] || '').trim().slice(0, 120);
    if (headerDeviceId.length >= 6) {
      try {
        db.prepare('UPDATE users SET last_device_id = ? WHERE id = ?').run(headerDeviceId, String(authUser.id));
      } catch {
        // ignore
      }
    }
    res.json({
      user: authUser,
      ownedItemIds: getUserOwnedItemIds(String(authUser.id)),
      ownedRoom: getOwnedRoomForCloudSync(String(authUser.id)),
    });
  });

  app.post('/api/auth/cloud-sync-ack', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const syncedAtMs = Math.max(0, Math.trunc(Number(req.body?.syncedAtMs || 0) || 0));
    const startedAtMs = Math.max(0, Math.trunc(Number(req.body?.startedAtMs || 0) || 0));
    try {
      const row = db
        .prepare('SELECT COALESCE(local_updated_at, 0) as local_updated_at, COALESCE(cloud_synced_at, 0) as cloud_synced_at FROM users WHERE id = ?')
        .get(uid) as { local_updated_at: number; cloud_synced_at: number } | undefined;
      if (row) {
        const nextSyncedAt = syncedAtMs > 0 ? Math.max(row.cloud_synced_at, syncedAtMs) : row.cloud_synced_at;
        // Clear local_dirty only if no newer SQLite mutation occurred after the client started syncing
        const stillClean = startedAtMs === 0 || row.local_updated_at <= startedAtMs + 1000;
        if (stillClean) {
          db.prepare('UPDATE users SET cloud_synced_at = ?, local_dirty = 0 WHERE id = ?').run(nextSyncedAt, uid);
        } else if (nextSyncedAt > row.cloud_synced_at) {
          db.prepare('UPDATE users SET cloud_synced_at = ? WHERE id = ?').run(nextSyncedAt, uid);
        }
      }
    } catch {
      // non-fatal
    }
    res.json({ ok: true });
  });

  // ---------------- PROFILE & SOCIAL ----------------
  app.patch('/api/profile', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const { username, bio, country, language, gender, age, nameColor, phone } = req.body || {};
    const cleanName = String(username ?? authUser.username).trim().slice(0, 32);
    const cleanBio = String(bio ?? authUser.bio).trim().slice(0, 200);
    const cleanCountry = String(country ?? authUser.country).trim().slice(0, 40);
    const cleanLang = String(language ?? authUser.language).trim().slice(0, 40);
    const cleanGender =
      gender === 'Female'
        ? 'Female'
        : gender === 'Other'
        ? 'Other'
        : gender === 'Male'
        ? 'Male'
        : String(authUser.gender || 'Male');
    const cleanAge = Math.min(99, Math.max(18, Math.trunc(Number(age ?? authUser.age ?? 24))));
    let nextNameColor = String(authUser.nameColor || '');
    let nextPhone = String(authUser.phone || '');

    if (phone !== undefined && String(phone).trim() !== '') {
      const canonicalPhone = normalizePhoneNumber(String(phone));
      if (!canonicalPhone) {
        res.status(400).json({ error: 'Please enter a valid mobile number (7–15 digits)' });
        return;
      }
      const conflict = db
        .prepare('SELECT id FROM users WHERE phone = ? AND id != ?')
        .get(canonicalPhone, uid);
      if (conflict) {
        res.status(409).json({ error: 'This mobile number is already linked to another User ID' });
        return;
      }
      nextPhone = canonicalPhone;
    }

    if (nameColor !== undefined) {
      const requestedColor = String(nameColor || '').trim();
      if (requestedColor && requestedColor !== 'default') {
        if (Number(authUser.svipLevel || 0) < 1) {
          res.status(403).json({ error: 'Reach 400,000 SVIP Points to open SVIP & unlock Premium Name Colors' });
          return;
        }
        if (!ALLOWED_SVIP_COLOR_IDS.includes(requestedColor)) {
          res.status(400).json({ error: 'Invalid SVIP name color selection' });
          return;
        }
      }
      nextNameColor = requestedColor;
    }

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Username must be at least 2 characters' });
      return;
    }

    const nextProfileTheme =
      req.body?.equippedProfileTheme !== undefined
        ? String(req.body.equippedProfileTheme || '').trim().slice(0, 260)
        : String(authUser.equippedProfileTheme || '');

    let nextHideOnlineVisitor = Boolean(authUser.hideOnlineVisitor);
    if (typeof req.body?.hideOnlineVisitor === 'boolean') {
      if (req.body.hideOnlineVisitor && Number(authUser.svipLevel || 0) < 6) {
        res.status(403).json({ error: 'Hide ID in Room Online Visitors is exclusive to SVIP 6 & SVIP 7.' });
        return;
      }
      nextHideOnlineVisitor = req.body.hideOnlineVisitor && Number(authUser.svipLevel || 0) >= 6;
    }

    db.prepare(
      'UPDATE users SET username = ?, bio = ?, country = ?, language = ?, gender = ?, age = ?, name_color = ?, phone = ?, equipped_profile_theme = ?, hide_online_visitor = ? WHERE id = ?'
    ).run(
      cleanName,
      cleanBio,
      cleanCountry,
      cleanLang,
      cleanGender,
      cleanAge,
      nextNameColor,
      nextPhone,
      nextProfileTheme,
      nextHideOnlineVisitor ? 1 : 0,
      uid
    );
    res.json({ user: getUserSafe(uid) });
  });

  app.post('/api/profile/stealth-visitor', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const hideOnlineVisitor = Boolean(req.body?.hideOnlineVisitor);
    if (hideOnlineVisitor && Number(authUser.svipLevel || 0) < 6) {
      res.status(403).json({ error: 'Hide ID in Room Online Visitors is exclusive to SVIP 6 & SVIP 7.' });
      return;
    }
    const effective = hideOnlineVisitor && Number(authUser.svipLevel || 0) >= 6;
    db.prepare('UPDATE users SET hide_online_visitor = ? WHERE id = ?').run(effective ? 1 : 0, uid);

    // Immediately sync visibility across all rooms where this user is connected or seated
    const affectedRoomIds = new Set<string>();
    for (const c of clients) {
      if (c.userId === uid && c.roomId && c.ws.readyState === WebSocket.OPEN) {
        affectedRoomIds.add(c.roomId);
      }
    }
    const seatedRooms = db
      .prepare('SELECT DISTINCT room_id FROM room_seats WHERE user_id = ?')
      .all(uid) as { room_id: string }[];
    for (const sr of seatedRooms) affectedRoomIds.add(sr.room_id);

    for (const rid of affectedRoomIds) {
      const snap = getRoomSnapshot(rid);
      const liveVisitors = getRoomVisitors(rid);
      if (snap) {
        broadcastToRoom(rid, 'room:state', {
          ...snap,
          listenerCount: liveVisitors.length,
          visitors: liveVisitors,
        });
      }
      broadcastToRoom(rid, 'room:presence', {
        roomId: rid,
        listenerCount: liveVisitors.length,
        visitors: liveVisitors,
      });
    }

    res.json({ ok: true, hideOnlineVisitor: effective, user: getUserSafe(uid) });
  });

  app.post('/api/profile/avatar', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const { dataUrl } = req.body || {};
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Invalid image payload' });
      return;
    }
    const match = /^data:image\/(png|jpeg|jpg|webp|gif|bmp|avif|heic|heif);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
    if (!match) {
      res.status(400).json({ error: 'Supported formats: JPG, PNG, WebP, GIF' });
      return;
    }
    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const buf = Buffer.from(match[2], 'base64');
    if (buf.byteLength === 0 || buf.byteLength > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be smaller than 10MB' });
      return;
    }
    const prevRow = db.prepare('SELECT avatar_url FROM users WHERE id = ?').get(uid) as { avatar_url?: string } | undefined;
    const fileName = `avatar_${crypto.randomUUID()}.${ext}`;
    const destPath = path.resolve(uploadsDir, fileName);
    if (!destPath.startsWith(uploadsDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination' });
      return;
    }
    fs.writeFileSync(destPath, buf);
    const avatarUrl = `/uploads/${fileName}`;
    persistUploadedMedia(avatarUrl, buf, `image/${rawExt === 'jpg' ? 'jpeg' : rawExt}`);
    db.prepare('UPDATE users SET avatar_url = ?, cloud_synced_at = ? WHERE id = ?').run(
      avatarUrl,
      Date.now(),
      uid
    );
    flushWalSafe('PASSIVE');
    const prevAvatar = String(prevRow?.avatar_url || '');
    if (prevAvatar.startsWith('/uploads/avatar_')) {
      try {
        const oldPath = path.resolve(uploadsDir, path.basename(prevAvatar));
        if (oldPath.startsWith(uploadsDir + path.sep) && fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // ignore
      }
      deletePersistedUploadedMedia(prevAvatar);
    }
    // Sync live DP into any voice room where user is seated
    const seatedRooms = db
      .prepare('SELECT DISTINCT room_id FROM room_seats WHERE user_id = ?')
      .all(uid) as { room_id: string }[];
    for (const sr of seatedRooms) {
      const snap = getRoomSnapshot(sr.room_id);
      if (snap) {
        const liveVisitors = getRoomVisitors(sr.room_id);
        broadcastToRoom(sr.room_id, 'room:state', {
          ...snap,
          listenerCount: liveVisitors.length,
          visitors: liveVisitors,
        });
      }
    }
    res.json({ avatarUrl, user: getUserSafe(uid) });
  });

  app.post('/api/profile/background', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const { dataUrl } = req.body || {};
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Invalid profile background image payload' });
      return;
    }
    const match = /^data:image\/(png|jpeg|jpg|webp|gif|bmp|avif|heic|heif);base64,([A-Za-z0-9+/=]+)$/i.exec(
      dataUrl.trim()
    );
    if (!match) {
      res.status(400).json({ error: 'Supported formats: JPG, PNG, WebP, GIF' });
      return;
    }
    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const buf = Buffer.from(match[2], 'base64');
    if (buf.byteLength === 0 || buf.byteLength > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Background image must be smaller than 10MB' });
      return;
    }
    const prevRow = db
      .prepare('SELECT equipped_profile_theme FROM users WHERE id = ?')
      .get(uid) as { equipped_profile_theme?: string } | undefined;
    const fileName = `profile_bg_${crypto.randomUUID()}.${ext}`;
    const destPath = path.resolve(uploadsDir, fileName);
    if (!destPath.startsWith(uploadsDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination' });
      return;
    }
    fs.writeFileSync(destPath, buf);
    const backgroundUrl = `/uploads/${fileName}`;
    persistUploadedMedia(backgroundUrl, buf, `image/${rawExt === 'jpg' ? 'jpeg' : rawExt}`);
    db.prepare('UPDATE users SET equipped_profile_theme = ?, cloud_synced_at = ? WHERE id = ?').run(
      backgroundUrl,
      Date.now(),
      uid
    );
    flushWalSafe('PASSIVE');
    const prevBg = String(prevRow?.equipped_profile_theme || '');
    if (prevBg.startsWith('/uploads/profile_bg_')) {
      try {
        const oldPath = path.resolve(uploadsDir, path.basename(prevBg));
        if (oldPath.startsWith(uploadsDir + path.sep) && fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // ignore
      }
      deletePersistedUploadedMedia(prevBg);
    }
    res.json({ backgroundUrl, user: getUserSafe(uid) });
  });

  app.post(
    '/api/profile/avatar-video',
    requireAuth,
    express.raw({ type: '*/*', limit: '16mb' }),
    (req, res) => {
      const authUser = (req as AuthedRequest).authUser!;
      const uid = String(authUser.id);
      if (Number(authUser.svipLevel || 0) < 5) {
        res.status(403).json({ error: 'Video Profile DP is exclusive to SVIP 5, 6 & 7 members.' });
        return;
      }
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.byteLength === 0 || buf.byteLength > 15 * 1024 * 1024) {
        res.status(400).json({ error: 'Video must be between 1KB and 15MB.' });
        return;
      }

      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      // Verify real container magic bytes to prevent spoofed file uploads
      const isEbmlWebm =
        buf.byteLength >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
      const isIsoBmff =
        buf.byteLength >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp';

      let ext = '';
      if (isEbmlWebm && (contentType.includes('webm') || contentType === '' || contentType === 'application/octet-stream')) {
        ext = 'webm';
      } else if (
        isIsoBmff &&
        (contentType.includes('mp4') ||
          contentType.includes('quicktime') ||
          contentType.includes('m4v') ||
          contentType === '' ||
          contentType === 'application/octet-stream')
      ) {
        ext = contentType.includes('quicktime') ? 'mov' : 'mp4';
      }

      if (!ext) {
        res.status(400).json({ error: 'Supported video formats: MP4, WebM, MOV.' });
        return;
      }

      const prevRow = db.prepare('SELECT avatar_url FROM users WHERE id = ?').get(uid) as { avatar_url?: string } | undefined;
      const fileName = `avatar_vid_${crypto.randomUUID()}.${ext}`;
      const destPath = path.resolve(uploadsDir, fileName);
      if (!destPath.startsWith(uploadsDir + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination' });
        return;
      }
      fs.writeFileSync(destPath, buf);
      const avatarUrl = `/uploads/${fileName}`;
      persistUploadedMedia(avatarUrl, buf, ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : 'video/mp4');
      db.prepare('UPDATE users SET avatar_url = ?, cloud_synced_at = ? WHERE id = ?').run(
        avatarUrl,
        Date.now(),
        uid
      );
      flushWalSafe('PASSIVE');

      const prevAvatar = String(prevRow?.avatar_url || '');
      if (prevAvatar.startsWith('/uploads/avatar_')) {
        try {
          const oldPath = path.resolve(uploadsDir, path.basename(prevAvatar));
          if (oldPath.startsWith(uploadsDir + path.sep) && fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        } catch {
          // ignore
        }
        deletePersistedUploadedMedia(prevAvatar);
      }

      const seatedRooms = db
        .prepare('SELECT DISTINCT room_id FROM room_seats WHERE user_id = ?')
        .all(uid) as { room_id: string }[];
      for (const sr of seatedRooms) {
        const snap = getRoomSnapshot(sr.room_id);
        if (snap) {
          const liveVisitors = getRoomVisitors(sr.room_id);
          broadcastToRoom(sr.room_id, 'room:state', {
            ...snap,
            listenerCount: liveVisitors.length,
            visitors: liveVisitors,
          });
        }
      }
      res.json({ avatarUrl, user: getUserSafe(uid) });
    }
  );

  app.post('/api/profile/entry-settings', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const body = req.body || {};
    const nextShowOthers =
      typeof body.entryShowOthers === 'boolean'
        ? body.entryShowOthers
        : Boolean(authUser.entryShowOthers ?? true);
    const nextPlaySound =
      typeof body.entryPlaySound === 'boolean'
        ? body.entryPlaySound
        : Boolean(authUser.entryPlaySound ?? true);
    const rawVol = Number(body.entrySoundVolume ?? authUser.entrySoundVolume ?? 0.85);
    const nextVol = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, Number(rawVol.toFixed(2)))) : 0.85;

    db.prepare(
      'UPDATE users SET entry_show_others = ?, entry_play_sound = ?, entry_sound_volume = ? WHERE id = ?'
    ).run(nextShowOthers ? 1 : 0, nextPlaySound ? 1 : 0, nextVol, uid);

    res.json({ user: getUserSafe(uid) });
  });

  app.post('/api/profile/select-entry', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const entryId = String(req.body?.entryId || '').trim();
    if (!entryId || entryId === 'none') {
      db.prepare("UPDATE users SET selected_entry_id = 'none', equipped_vehicle = '' WHERE id = ?").run(uid);
      res.json({ user: getUserSafe(uid) });
      return;
    }

    const svipMatch = /^svip:([1-7])$/.exec(entryId);
    if (svipMatch) {
      const targetLevel = Number(svipMatch[1]);
      const userSvip = Number(authUser.svipLevel || 0);
      if (!authUser.superAdminBadge && userSvip < targetLevel) {
        res.status(403).json({ error: `Unlock SVIP ${targetLevel} to equip this room entry effect` });
        return;
      }
      db.prepare("UPDATE users SET selected_entry_id = ?, equipped_vehicle = '' WHERE id = ?").run(entryId, uid);
      res.json({ user: getUserSafe(uid) });
      return;
    }

    const rocketEntryMatch = /^rocket:([1-5])$/i.exec(entryId);
    if (rocketEntryMatch) {
      const targetTier = Number(rocketEntryMatch[1]);
      const rocketItemId = `entry_rocket_${targetTier}`;
      const owned = db.prepare('SELECT 1 FROM user_inventory WHERE user_id = ? AND item_id = ?').get(uid, rocketItemId);
      if (!authUser.superAdminBadge && !owned) {
        res.status(403).json({ error: `Win LV${targetTier} Rocket Launch to unlock this animated Rocket Entry` });
        return;
      }
      db.prepare('UPDATE users SET selected_entry_id = ?, equipped_vehicle = ? WHERE id = ?').run(
        `rocket:${targetTier}`,
        rocketItemId,
        uid
      );
      res.json({ user: getUserSafe(uid) });
      return;
    }

    if (entryId.startsWith('vehicle:')) {
      const itemId = entryId.slice('vehicle:'.length).trim();
      const owned = db.prepare('SELECT 1 FROM user_inventory WHERE user_id = ? AND item_id = ?').get(uid, itemId);
      if (!owned && !authUser.superAdminBadge) {
        res.status(403).json({ error: 'Purchase this entry ride in the Store first' });
        return;
      }
      db.prepare('UPDATE users SET selected_entry_id = ?, equipped_vehicle = ? WHERE id = ?').run(entryId, itemId, uid);
      res.json({ user: getUserSafe(uid) });
      return;
    }

    res.status(400).json({ error: 'Invalid entry selection' });
  });

  app.get('/api/profile/themes', optionalAuth, (_req, res) => {
    const rows = db
      .prepare("SELECT id, name, url, thumbnail_url FROM app_assets WHERE category = 'profile_theme' AND is_active = 1 ORDER BY created_at DESC")
      .all() as Array<{ id: string; name: string; url: string; thumbnail_url?: string }>;
    res.json({
      themes: rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        url: String(r.url),
        thumbnailUrl: String(r.thumbnail_url || r.url),
      })),
    });
  });

  app.post('/api/profile/select-theme', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const themeId = String(req.body?.themeId || '').trim().slice(0, 260);
    if (!themeId || themeId === 'none') {
      db.prepare("UPDATE users SET equipped_profile_theme = '' WHERE id = ?").run(uid);
      res.json({ user: getUserSafe(uid) });
      return;
    }
    const svipOnlyThemes = new Set(['theme_dragon_cosmic', 'theme_lavender_arch', 'theme_pink_moon']);
    if (svipOnlyThemes.has(themeId) && Number(authUser.svipLevel || 0) < 1 && !authUser.superAdminBadge) {
      res.status(403).json({ error: 'Unlock SVIP 1 or higher to equip SVIP Profile Themes' });
      return;
    }
    // Check if themeId matches a DB profile_theme asset and store its URL or ID
    const dbAsset = db
      .prepare("SELECT id, url FROM app_assets WHERE id = ? AND category = 'profile_theme' AND is_active = 1")
      .get(themeId) as { id: string; url: string } | undefined;
    const storedVal = dbAsset ? dbAsset.url || dbAsset.id : themeId;
    db.prepare('UPDATE users SET equipped_profile_theme = ? WHERE id = ?').run(storedVal, uid);
    res.json({ user: getUserSafe(uid) });
  });

  app.get('/api/users/:id', optionalAuth, (req, res) => {
    const targetId = String(req.params.id);
    const authUser = (req as AuthedRequest).authUser;
    if (
      authUser &&
      String(authUser.id) !== targetId &&
      !FAKE_SYSTEM_USER_IDS.has(String(authUser.id)) &&
      !(Number(authUser.svipLevel || 0) >= 6 && Boolean(authUser.hideOnlineVisitor))
    ) {
      db.prepare(
        'INSERT OR REPLACE INTO profile_visitors (profile_user_id, visitor_user_id, visited_at) VALUES (?, ?, CURRENT_TIMESTAMP)'
      ).run(targetId, String(authUser.id));
    }
    const target = getUserSafe(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    let isFollowing = false;
    let friendStatus = 'none';
    if (authUser) {
      const f = db
        .prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?')
        .get(authUser.id, target.id);
      isFollowing = Boolean(f);
      const fr = db
        .prepare(
          `SELECT status, sender_id FROM friend_requests
           WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
           ORDER BY created_at DESC LIMIT 1`
        )
        .get(authUser.id, target.id, target.id, authUser.id) as
        | { status: string; sender_id: string }
        | undefined;
      if (fr) {
        friendStatus = fr.status === 'pending' && fr.sender_id === authUser.id ? 'sent' : fr.status;
      }
    }
    // Profile showcase data for scrollable in-room profile sheet (real DB records only)
    let showcaseFamily: {
      id: string;
      name: string;
      code: string;
      level: number;
      avatarUrl: string;
      badgeColor: string;
      memberCount: number;
      maxMembers: number;
      role: 'Owner' | 'Admin' | 'Member';
    } | null = null;
    if (target.familyId) {
      const famRow = db
        .prepare(
          `SELECT f.id, f.code, f.name, f.level, f.avatar_url, f.badge_color, f.owner_id, f.max_members,
                  (SELECT COUNT(*) FROM family_members fm WHERE fm.family_id = f.id) as member_count,
                  (SELECT fm2.role FROM family_members fm2 WHERE fm2.family_id = f.id AND fm2.user_id = ?) as member_role
           FROM families f WHERE f.id = ? LIMIT 1`
        )
        .get(target.id, target.familyId) as
        | {
            id: string;
            code: string;
            name: string;
            level: number;
            avatar_url: string;
            badge_color: string;
            owner_id: string;
            max_members: number;
            member_count: number;
            member_role?: string;
          }
        | undefined;
      if (famRow) {
        const normalizedRole =
          String(famRow.owner_id) === String(target.id)
            ? 'Owner'
            : String(famRow.member_role || '').toLowerCase() === 'admin'
            ? 'Admin'
            : 'Member';
        showcaseFamily = {
          id: famRow.id,
          name: famRow.name,
          code: famRow.code,
          level: Number(famRow.level || 1),
          avatarUrl: famRow.avatar_url || '',
          badgeColor: famRow.badge_color || 'from-emerald-600 to-amber-500',
          memberCount: Number(famRow.member_count || 1),
          maxMembers: Number(famRow.max_members || 100),
          role: normalizedRole,
        };
      }
    }

    const cpRow = db
      .prepare(
        `SELECT r.id, r.level, r.exp, r.ring_id,
                u.id as partner_id, u.username as partner_username, u.unique_uid as partner_uid,
                u.avatar_url as partner_avatar, u.svip_level as partner_svip,
                u.vip_level as partner_vip, u.user_level as partner_user_level,
                u.equipped_frame as partner_equipped_frame,
                u.selected_frame_id as partner_selected_frame_id,
                u.frame_equipped as partner_frame_equipped
         FROM cp_relations r
         JOIN users u ON u.id = CASE WHEN r.user_a = ? THEN r.user_b ELSE r.user_a END
         WHERE r.type = 'cp' AND r.status = 'accepted' AND (r.user_a = ? OR r.user_b = ?)
         ORDER BY r.exp DESC, r.created_at DESC
         LIMIT 1`
      )
      .get(target.id, target.id, target.id) as
      | {
          id: string;
          level: number;
          exp: number;
          ring_id: string;
          partner_id: string;
          partner_username: string;
          partner_uid: string;
          partner_avatar: string;
          partner_svip: number;
          partner_vip: number;
          partner_user_level: number;
          partner_equipped_frame: string;
          partner_selected_frame_id: string;
          partner_frame_equipped: number;
        }
      | undefined;

    const showcaseCp = cpRow
      ? {
          id: cpRow.id,
          level: Number(cpRow.level || 1),
          exp: Number(cpRow.exp || 0),
          ringId: cpRow.ring_id || 'ring_rose',
          partnerId: cpRow.partner_id,
          partnerUsername: cpRow.partner_username,
          partnerUniqueUid: cpRow.partner_uid,
          partnerAvatarUrl: cpRow.partner_avatar || '',
          partnerSvipLevel: Number(cpRow.partner_svip || 0),
          partnerVipLevel: Number(cpRow.partner_vip || 0),
          partnerUserLevel: Number(cpRow.partner_user_level || 1),
          partnerEquippedFrame: cpRow.partner_equipped_frame || '',
          partnerSelectedFrameId: cpRow.partner_selected_frame_id || '',
          partnerFrameEquipped: Boolean(cpRow.partner_frame_equipped),
        }
      : null;

    const bfRows = db
      .prepare(
        `SELECT r.id, r.level,
                u.id as friend_id, u.username as friend_username, u.unique_uid as friend_uid,
                u.avatar_url as friend_avatar, u.svip_level as friend_svip
         FROM cp_relations r
         JOIN users u ON u.id = CASE WHEN r.user_a = ? THEN r.user_b ELSE r.user_a END
         WHERE r.type = 'friend' AND r.status = 'accepted' AND (r.user_a = ? OR r.user_b = ?)
         ORDER BY r.level DESC, r.exp DESC, r.created_at DESC
         LIMIT 6`
      )
      .all(target.id, target.id, target.id) as Array<{
      id: string;
      level: number;
      friend_id: string;
      friend_username: string;
      friend_uid: string;
      friend_avatar: string;
      friend_svip: number;
    }>;

    const showcaseBestFriends = bfRows.map((row) => ({
      id: row.id,
      level: Number(row.level || 1),
      userId: row.friend_id,
      username: row.friend_username,
      uniqueUid: row.friend_uid,
      avatarUrl: row.friend_avatar || '',
      svipLevel: Number(row.friend_svip || 0),
    }));

    const invRows = db
      .prepare(
        `SELECT DISTINCT s.id, s.type, s.name, s.icon, s.preview_url, s.stars
         FROM user_inventory ui
         JOIN store_items s ON s.id = ui.item_id
         WHERE ui.user_id = ? AND datetime(ui.expires_at) > datetime('now')
         ORDER BY s.stars DESC, ui.purchased_at DESC`
      )
      .all(target.id) as Array<{
      id: string;
      type: string;
      name: string;
      icon: string;
      preview_url: string;
      stars: number;
    }>;

    const showcaseVehicles = invRows
      .filter((item) => item.type === 'vehicle')
      .map((item) => ({
        id: item.id,
        name: item.name,
        icon: item.icon || '🏎️',
        previewUrl: item.preview_url || '',
        stars: Math.min(3, Math.max(1, Number(item.stars || 2))),
        isEquipped:
          String(target.equippedVehicle || '') === item.id ||
          String(target.selectedEntryId || '') === item.id,
      }));

    // Also include currently equipped store vehicle if present in store_items
    const equippedVehicleId = String(target.selectedEntryId || target.equippedVehicle || '').trim();
    if (
      equippedVehicleId &&
      !showcaseVehicles.some((v) => v.id === equippedVehicleId)
    ) {
      const eqVeh = db
        .prepare("SELECT id, name, icon, preview_url, stars FROM store_items WHERE id = ? AND type = 'vehicle' LIMIT 1")
        .get(equippedVehicleId) as
        | { id: string; name: string; icon: string; preview_url: string; stars: number }
        | undefined;
      if (eqVeh) {
        showcaseVehicles.unshift({
          id: eqVeh.id,
          name: eqVeh.name,
          icon: eqVeh.icon || '🏎️',
          previewUrl: eqVeh.preview_url || '',
          stars: Math.min(3, Math.max(1, Number(eqVeh.stars || 3))),
          isEquipped: true,
        });
      }
    }

    const showcaseFrames = invRows
      .filter((item) => item.type === 'frame')
      .map((item) => ({
        id: item.id,
        name: item.name,
        assetUrl: item.preview_url || '',
        stars: Math.min(3, Math.max(1, Number(item.stars || 2))),
        isEquipped:
          String(target.selectedFrameId || '') === item.id ||
          String(target.equippedFrame || '') === item.id,
      }));

    const giftRows = db
      .prepare(
        `SELECT gh.gift_id, gh.gift_name, gh.gift_icon, gh.coins_spent,
                gc.name as catalog_name, gc.icon as catalog_icon, gc.video_url as catalog_video, gc.coin_price as catalog_price
         FROM gift_history gh
         LEFT JOIN gifts_catalog gc ON gc.id = gh.gift_id
         WHERE gh.receiver_id = ?
         ORDER BY gh.created_at DESC
         LIMIT 500`
      )
      .all(target.id) as Array<{
      gift_id: string;
      gift_name: string;
      gift_icon: string;
      coins_spent: number;
      catalog_name?: string;
      catalog_icon?: string;
      catalog_video?: string;
      catalog_price?: number;
    }>;

    const giftTotals = new Map<
      string,
      { giftId: string; name: string; icon: string; videoUrl: string; count: number; totalCoins: number }
    >();
    for (const row of giftRows) {
      const qtyMatch = String(row.gift_name || '').match(/\sx(\d+)\s*$/i);
      const parsedQty = qtyMatch
        ? Math.max(1, Number(qtyMatch[1]))
        : Number(row.catalog_price || 0) > 0
        ? Math.max(1, Math.round(Number(row.coins_spent || 0) / Number(row.catalog_price)))
        : 1;
      const cleanName =
        row.catalog_name || String(row.gift_name || 'Gift').replace(/\sx\d+\s*$/i, '').trim() || 'Gift';
      const existing = giftTotals.get(row.gift_id);
      if (existing) {
        existing.count += parsedQty;
        existing.totalCoins += Number(row.coins_spent || 0);
      } else {
        giftTotals.set(row.gift_id, {
          giftId: row.gift_id,
          name: cleanName,
          icon: row.catalog_icon || row.gift_icon || '🎁',
          videoUrl: row.catalog_video || '',
          count: parsedQty,
          totalCoins: Number(row.coins_spent || 0),
        });
      }
    }

    const showcaseReceivedGifts = Array.from(giftTotals.values())
      .sort((a, b) => b.totalCoins - a.totalCoins || b.count - a.count)
      .slice(0, 16)
      .map(({ giftId, name, icon, videoUrl, count }) => ({
        giftId,
        name,
        icon,
        videoUrl: videoUrl || undefined,
        count,
      }));

    res.json({
      user: {
        ...target,
        isFollowing,
        friendStatus,
        showcase: {
          family: showcaseFamily,
          cp: showcaseCp,
          bestFriends: showcaseBestFriends,
          vehicles: showcaseVehicles,
          frames: showcaseFrames,
          receivedGifts: showcaseReceivedGifts,
        },
      },
    });
  });

  app.get('/api/users/:id/connections', (req, res) => {
    const uid = String(req.params.id);
    const followers = db
      .prepare(
        `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level,
                u.equipped_frame, u.selected_frame_id, u.frame_equipped, u.name_color, u.user_level, u.country
         FROM follows f JOIN users u ON u.id = f.follower_id
         WHERE f.following_id = ?`
      )
      .all(uid);
    const following = db
      .prepare(
        `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level,
                u.equipped_frame, u.selected_frame_id, u.frame_equipped, u.name_color, u.user_level, u.country
         FROM follows f JOIN users u ON u.id = f.following_id
         WHERE f.follower_id = ?`
      )
      .all(uid);
    res.json({ followers, following });
  });

  app.post('/api/users/:id/follow', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const me = String(authUser.id);
    const targetId = String(req.params.id);
    if (me === targetId) {
      res.status(400).json({ error: 'Cannot follow yourself' });
      return;
    }
    const target = getUserSafe(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const existing = db
      .prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?')
      .get(me, targetId);

    let followingNow = false;
    if (existing) {
      db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(me, targetId);
      db.prepare('UPDATE users SET popularity = MAX(0, popularity - 50) WHERE id = ?').run(targetId);
    } else {
      db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)').run(me, targetId);
      db.prepare('UPDATE users SET popularity = popularity + 50 WHERE id = ?').run(targetId);
      incrementUserTask(me, 'follow_creator', 1);
      createAndPushNotification(
        targetId,
        'follow',
        'New Follower',
        `${String(authUser.username)} started following you.`
      );
      followingNow = true;
    }
    res.json({ isFollowing: followingNow, user: getUserSafe(targetId) });
  });

  // ---------------- HOME, DISCOVER, SEARCH, RANKINGS ----------------
  app.get('/api/home', optionalAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser;
    const authUid = authUser ? String(authUser.id) : '';
    const country = String(req.query.country || '').trim();
    const language = String(req.query.language || '').trim();
    const category = String(req.query.category || '').trim();

    let query = `
      SELECT r.*, u.username as owner_name, u.unique_uid as owner_uid, u.avatar_url as owner_avatar,
             (SELECT COUNT(*) FROM room_seats rs WHERE rs.room_id = r.id AND rs.user_id IS NOT NULL) as seated_count
      FROM rooms r
      JOIN users u ON u.id = r.owner_id
      WHERE r.is_active = 1
        AND r.id NOT IN (${HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',')})
    `;
    const params: unknown[] = [...HIDDEN_DEMO_ROOM_IDS];
    if (country && country !== 'All') {
      query += ' AND r.country = ?';
      params.push(country);
    }
    if (language && language !== 'All') {
      query += ' AND r.language = ?';
      params.push(language);
    }
    if (category && category !== 'All' && category !== 'Popular') {
      query += ' AND r.category = ?';
      params.push(category);
    }
    query += ' ORDER BY COALESCE(r.is_pinned, 0) DESC, r.is_featured DESC, seated_count DESC, r.created_at DESC';

    const mapHomeRoom = (r: Record<string, unknown>) => {
      const id = String(r.id);
      const seatedCount = Number(r.seated_count || 0);
      const listenerCount = getRoomListenerCount(id);
      return {
        id,
        title: String(r.title),
        category: String(r.category),
        country: String(r.country),
        language: String(r.language),
        coverUrl: String(r.cover_url || ''),
        ownerId: String(r.owner_id),
        ownerUid: FAKE_SYSTEM_USER_IDS.has(String(r.owner_id)) ? '' : String(r.owner_uid || ''),
        ownerName: String(r.owner_name || ''),
        ownerAvatar: String(r.owner_avatar || ''),
        maxSeats: Number(r.max_seats || 12),
        isFeatured: Boolean(r.is_featured),
        isPinned: Boolean(r.is_pinned),
        isOfficial: false,
        pkActive: Boolean(r.pk_active),
        tags: parseRoomTags(r.tags),
        announcement: String(r.announcement || ''),
        seatedCount,
        listenerCount,
      };
    };

    const allMapped = (db.prepare(query).all(...params) as Record<string, unknown>[]).map(mapHomeRoom);

    const visibleRooms = allMapped
      .filter((r) => r.isPinned || r.listenerCount > 0 || r.seatedCount > 0 || (authUid && r.ownerId === authUid))
      .sort(
        (a, b) =>
          Number(b.isPinned ? 1 : 0) - Number(a.isPinned ? 1 : 0) ||
          Number(b.listenerCount) - Number(a.listenerCount) ||
          Number(b.seatedCount) - Number(a.seatedCount)
      );

    // Fetch user's own room + deduplicated visited rooms + live followed host rooms for the Mine tab
    let myOwnedRoom: ReturnType<typeof mapHomeRoom> | null = null;
    let visitedRooms: ReturnType<typeof mapHomeRoom>[] = [];
    let followedLiveRooms: ReturnType<typeof mapHomeRoom>[] = [];
    if (authUid) {
      const ownedRow = db
        .prepare(
          `SELECT r.*, u.username as owner_name, u.unique_uid as owner_uid, u.avatar_url as owner_avatar,
                  (SELECT COUNT(*) FROM room_seats rs WHERE rs.room_id = r.id AND rs.user_id IS NOT NULL) as seated_count
           FROM rooms r
           JOIN users u ON u.id = r.owner_id
           WHERE r.owner_id = ?
             AND r.id NOT IN (${HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',')})
           ORDER BY r.is_active DESC, r.created_at DESC
           LIMIT 1`
        )
        .get(authUid, ...HIDDEN_DEMO_ROOM_IDS) as Record<string, unknown> | undefined;
      if (ownedRow) {
        if (Number(ownedRow.is_active || 0) !== 1) {
          db.prepare('UPDATE rooms SET is_active = 1 WHERE id = ?').run(String(ownedRow.id));
          ownedRow.is_active = 1;
        }
        // Owner's permanent room must never be hidden from Mine
        db.prepare('DELETE FROM hidden_mine_rooms WHERE user_id = ? AND room_id = ?').run(
          authUid,
          String(ownedRow.id)
        );
        myOwnedRoom = mapHomeRoom(ownedRow);
      }

      const visitedRows = db
        .prepare(
          `SELECT r.*, u.username as owner_name, u.unique_uid as owner_uid, u.avatar_url as owner_avatar,
                  (SELECT COUNT(*) FROM room_seats rs WHERE rs.room_id = r.id AND rs.user_id IS NOT NULL) as seated_count,
                  rv.visited_at
           FROM room_visits rv
           JOIN rooms r ON r.id = rv.room_id
           JOIN users u ON u.id = r.owner_id
           WHERE rv.user_id = ? AND r.is_active = 1
             AND r.id NOT IN (${HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',')})
           ORDER BY rv.visited_at DESC
           LIMIT 30`
        )
        .all(authUid, ...HIDDEN_DEMO_ROOM_IDS) as Record<string, unknown>[];

      const seenMine = new Set<string>();
      visitedRooms = [];
      for (const vr of visitedRows) {
        const mapped = mapHomeRoom(vr);
        if (!seenMine.has(mapped.id)) {
          seenMine.add(mapped.id);
          visitedRooms.push(mapped);
        }
      }

      // Live open rooms belonging to users that authUid follows (shown in Mine -> Follow tab)
      const followedRows = db
        .prepare(
          `SELECT r.*, u.username as owner_name, u.unique_uid as owner_uid, u.avatar_url as owner_avatar,
                  (SELECT COUNT(*) FROM room_seats rs WHERE rs.room_id = r.id AND rs.user_id IS NOT NULL) as seated_count
           FROM follows f
           JOIN rooms r ON r.owner_id = f.following_id
           JOIN users u ON u.id = r.owner_id
           WHERE f.follower_id = ?
             AND r.is_active = 1
             AND r.id NOT IN (${HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',')})
           ORDER BY seated_count DESC, r.created_at DESC
           LIMIT 50`
        )
        .all(authUid, ...HIDDEN_DEMO_ROOM_IDS) as Record<string, unknown>[];

      const seenFollowed = new Set<string>();
      followedLiveRooms = [];
      for (const fr of followedRows) {
        const mapped = mapHomeRoom(fr);
        if (!seenFollowed.has(mapped.id) && (mapped.listenerCount > 0 || mapped.seatedCount > 0)) {
          seenFollowed.add(mapped.id);
          followedLiveRooms.push(mapped);
        }
      }
      followedLiveRooms.sort(
        (a, b) =>
          Number(b.listenerCount) - Number(a.listenerCount) ||
          Number(b.seatedCount) - Number(a.seatedCount)
      );
    }

    const onlineSet = getOnlineUserIds();
    if (authUid) onlineSet.add(authUid);
    const excludedUsers = new Set<string>(['u_admin', 'u_support', 'u_rumi_official', ...HIDDEN_DEMO_USER_IDS]);
    const onlineRealIds = Array.from(onlineSet).filter((id) => !excludedUsers.has(id));

    const newUsers =
      onlineRealIds.length > 0
        ? (
            db
              .prepare(
                `SELECT id, unique_uid, username, avatar_url, bio, country, language, vip_level, svip_level,
                        equipped_frame, selected_frame_id, frame_equipped, name_color, super_admin_badge, coin_seller_badge, official_badge_until, user_level, popularity
                 FROM users
                 WHERE is_banned = 0 AND id IN (${onlineRealIds.map(() => '?').join(',')})
                 ORDER BY created_at DESC LIMIT 30`
              )
              .all(...onlineRealIds) as Record<string, unknown>[]
          ).map((u) => ({
            ...u,
            isOnline: true,
          }))
        : [];

    const hiddenMineRoomIds = authUid
      ? (
          db
            .prepare('SELECT room_id FROM hidden_mine_rooms WHERE user_id = ?')
            .all(authUid) as { room_id: string }[]
        ).map((r) => String(r.room_id))
      : [];

    const excludedHighlightUsers = [...HIDDEN_DEMO_USER_IDS, 'u_support', 'u_rumi_official'];
    const topGiftersRaw = db
      .prepare(
        `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.svip_level,
                COALESCE(SUM(gh.coins_spent), 0) as total_coins
         FROM users u
         LEFT JOIN gift_history gh ON gh.sender_id = u.id
         WHERE u.is_banned = 0 AND u.id NOT IN (${excludedHighlightUsers.map(() => '?').join(',')})
         GROUP BY u.id
         ORDER BY total_coins DESC, u.exp DESC, u.popularity DESC
         LIMIT 3`
      )
      .all(...excludedHighlightUsers) as Array<Record<string, unknown>>;

    const topCpRaw = db
      .prepare(
        `SELECT cr.id, cr.level, cr.exp,
                ua.id as a_id, ua.username as a_name, ua.avatar_url as a_avatar,
                ub.id as b_id, ub.username as b_name, ub.avatar_url as b_avatar
         FROM cp_relations cr
         JOIN users ua ON ua.id = cr.user_a
         JOIN users ub ON ub.id = cr.user_b
         WHERE cr.status = 'accepted' AND cr.type = 'cp'
         ORDER BY cr.level DESC, cr.exp DESC
         LIMIT 1`
      )
      .get() as Record<string, unknown> | undefined;

    const topFamilyRaw = db
      .prepare(
        `SELECT f.id, f.name, f.code, f.level, f.avatar_url, f.exp, f.weekly_coins
         FROM families f
         ORDER BY f.weekly_coins DESC, f.level DESC, f.exp DESC
         LIMIT 1`
      )
      .get() as Record<string, unknown> | undefined;

    const topFamilyMembers = topFamilyRaw
      ? (db
          .prepare(
            `SELECT u.id, u.username, u.avatar_url
             FROM family_members fm
             JOIN users u ON u.id = fm.user_id
             WHERE fm.family_id = ?
             ORDER BY u.exp DESC
             LIMIT 4`
          )
          .all(String(topFamilyRaw.id)) as Array<{ id: string; username: string; avatar_url: string }>)
      : [];

    const highlights = {
      topGifters: topGiftersRaw.map((u) => ({
        id: String(u.id),
        uniqueUid: String(u.unique_uid || ''),
        username: String(u.username || 'Star'),
        avatarUrl: String(u.avatar_url || ''),
        svipLevel: Number(u.svip_level || 0),
        totalCoins: Number(u.total_coins || 0),
      })),
      topCp: topCpRaw
        ? {
            id: String(topCpRaw.id),
            level: Number(topCpRaw.level || 1),
            exp: Number(topCpRaw.exp || 0),
            userA: {
              id: String(topCpRaw.a_id),
              username: String(topCpRaw.a_name || 'Partner A'),
              avatarUrl: String(topCpRaw.a_avatar || ''),
            },
            userB: {
              id: String(topCpRaw.b_id),
              username: String(topCpRaw.b_name || 'Partner B'),
              avatarUrl: String(topCpRaw.b_avatar || ''),
            },
          }
        : null,
      topFamily: topFamilyRaw
        ? {
            id: String(topFamilyRaw.id),
            name: String(topFamilyRaw.name || 'Family'),
            code: String(topFamilyRaw.code || ''),
            level: Number(topFamilyRaw.level || 1),
            avatarUrl: String(topFamilyRaw.avatar_url || ''),
            weeklyCoins: Number(topFamilyRaw.weekly_coins || topFamilyRaw.exp || 0),
            memberAvatars: topFamilyMembers.map((m) => ({
              id: String(m.id),
              username: String(m.username || ''),
              avatarUrl: String(m.avatar_url || ''),
            })),
          }
        : null,
    };

    res.json({
      liveRooms: visibleRooms,
      popularRooms: [...visibleRooms].sort((a, b) => Number(b.listenerCount) - Number(a.listenerCount)),
      recommendedRooms: visibleRooms.filter((r) => r.isFeatured).concat(visibleRooms.filter((r) => !r.isFeatured)).slice(0, 4),
      myOwnedRoom,
      visitedRooms,
      followedLiveRooms,
      newUsers,
      hiddenMineRoomIds,
      highlights,
    });
  });

  app.get('/api/search', (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ rooms: [], users: [] });
      return;
    }
    const like = `%${q}%`;
    const roomsRaw = db
      .prepare(
        `SELECT r.*, u.username as owner_name, u.unique_uid as owner_uid
         FROM rooms r JOIN users u ON u.id = r.owner_id
         WHERE r.is_active = 1
           AND r.id NOT IN (${HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',')})
           AND (r.title LIKE ? OR r.category LIKE ? OR r.tags LIKE ? OR u.username LIKE ? OR u.unique_uid LIKE ?)
         LIMIT 20`
      )
      .all(...HIDDEN_DEMO_ROOM_IDS, like, like, like, like, like) as Record<string, unknown>[];
    const rooms = roomsRaw.map((r) => ({
      ...r,
      tags: parseRoomTags(r.tags),
    }));
    const excludedSearchUsers = [...HIDDEN_DEMO_USER_IDS, 'u_support', 'u_rumi_official'];
    const users = db
      .prepare(
        `SELECT id, unique_uid, username, avatar_url, bio, country, language, vip_level, svip_level,
                equipped_frame, selected_frame_id, frame_equipped, name_color, super_admin_badge, coin_seller_badge, user_level, popularity
         FROM users
         WHERE is_banned = 0
           AND id NOT IN (${excludedSearchUsers.map(() => '?').join(',')})
           AND (username LIKE ? OR unique_uid LIKE ?)
         LIMIT 20`
      )
      .all(...excludedSearchUsers, like, like);
    res.json({ rooms, users });
  });

  app.get('/api/rankings', optionalAuth, (req, res) => {
    const rawPeriod = String(req.query.period || 'monthly').toLowerCase();
    const period: 'daily' | 'weekly' | 'monthly' =
      rawPeriod === 'daily' || rawPeriod === 'weekly' ? rawPeriod : 'monthly';
    const authUser = (req as AuthedRequest).authUser;
    const excludedRankUsers = [...HIDDEN_DEMO_USER_IDS, 'u_support', 'u_rumi_official'];
    const excludedUserPlaceholders = excludedRankUsers.map(() => '?').join(',');
    const excludedRoomPlaceholders = HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',');

    let topPopularity: Record<string, unknown>[];
    let topGifters: Record<string, unknown>[];
    let topRooms: Record<string, unknown>[];

    if (period === 'daily' || period === 'weekly') {
      const windowModifier = period === 'daily' ? '-1 day' : '-7 days';
      topPopularity = db
        .prepare(
          `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level,
                  u.equipped_frame, u.selected_frame_id, u.frame_equipped, u.name_color,
                  u.super_admin_badge, u.coin_seller_badge, u.user_level, u.country,
                  COALESCE(SUM(gh.coins_spent), 0) as popularity
           FROM users u
           LEFT JOIN gift_history gh ON gh.receiver_id = u.id AND gh.created_at >= datetime('now', ?)
           WHERE u.is_banned = 0 AND u.id NOT IN (${excludedUserPlaceholders})
           GROUP BY u.id
           ORDER BY popularity DESC, u.popularity DESC
           LIMIT 30`
        )
        .all(windowModifier, ...excludedRankUsers) as Record<string, unknown>[];

      topGifters = db
        .prepare(
          `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level,
                  u.equipped_frame, u.selected_frame_id, u.frame_equipped, u.name_color,
                  u.super_admin_badge, u.coin_seller_badge, u.user_level,
                  COALESCE(SUM(gh.coins_spent), 0) as total_gifted
           FROM users u
           LEFT JOIN gift_history gh ON gh.sender_id = u.id AND gh.created_at >= datetime('now', ?)
           WHERE u.is_banned = 0 AND u.id NOT IN (${excludedUserPlaceholders})
           GROUP BY u.id
           ORDER BY total_gifted DESC, u.base_gift_sent DESC, u.exp DESC
           LIMIT 30`
        )
        .all(windowModifier, ...excludedRankUsers) as Record<string, unknown>[];

      topRooms = db
        .prepare(
          `SELECT r.id, r.title, r.category, r.country, r.cover_url,
                  u.username as owner_name, u.avatar_url as owner_avatar,
                  u.svip_level as owner_svip, u.user_level as owner_level,
                  COALESCE((SELECT SUM(gh.coins_spent) FROM gift_history gh WHERE gh.room_id = r.id AND gh.created_at >= datetime('now', ?)), 0) as total_heat,
                  (SELECT COUNT(*) FROM room_seats rs WHERE rs.room_id = r.id AND rs.user_id IS NOT NULL) as seated_count
           FROM rooms r
           JOIN users u ON u.id = r.owner_id
           WHERE r.is_active = 1 AND r.id NOT IN (${excludedRoomPlaceholders})
           ORDER BY total_heat DESC, r.base_gift_coins DESC, r.is_featured DESC, seated_count DESC
           LIMIT 30`
        )
        .all(windowModifier, ...HIDDEN_DEMO_ROOM_IDS) as Record<string, unknown>[];
    } else {
      topPopularity = db
        .prepare(
          `SELECT id, unique_uid, username, avatar_url, vip_level, svip_level,
                  equipped_frame, selected_frame_id, frame_equipped, name_color, super_admin_badge, coin_seller_badge, user_level, popularity, country
           FROM users
           WHERE is_banned = 0 AND id NOT IN (${excludedUserPlaceholders})
           ORDER BY popularity DESC LIMIT 30`
        )
        .all(...excludedRankUsers) as Record<string, unknown>[];

      topGifters = db
        .prepare(
          `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level,
                  u.equipped_frame, u.selected_frame_id, u.frame_equipped, u.name_color, u.super_admin_badge, u.coin_seller_badge, u.user_level,
                  (COALESCE(u.base_gift_sent, 0) + COALESCE(SUM(gh.coins_spent), 0)) as total_gifted
           FROM users u
           LEFT JOIN gift_history gh ON gh.sender_id = u.id
           WHERE u.is_banned = 0 AND u.id NOT IN (${excludedUserPlaceholders})
           GROUP BY u.id
           ORDER BY total_gifted DESC, u.exp DESC
           LIMIT 30`
        )
        .all(...excludedRankUsers) as Record<string, unknown>[];

      topRooms = db
        .prepare(
          `SELECT r.id, r.title, r.category, r.country, r.cover_url,
                  u.username as owner_name, u.avatar_url as owner_avatar,
                  u.svip_level as owner_svip, u.user_level as owner_level,
                  (COALESCE(r.base_gift_coins, 0) + COALESCE((SELECT SUM(gh.coins_spent) FROM gift_history gh WHERE gh.room_id = r.id), 0)) as total_heat,
                  (SELECT COUNT(*) FROM room_seats rs WHERE rs.room_id = r.id AND rs.user_id IS NOT NULL) as seated_count
           FROM rooms r
           JOIN users u ON u.id = r.owner_id
           WHERE r.is_active = 1 AND r.id NOT IN (${excludedRoomPlaceholders})
           ORDER BY total_heat DESC, r.is_featured DESC, seated_count DESC
           LIMIT 30`
        )
        .all(...HIDDEN_DEMO_ROOM_IDS) as Record<string, unknown>[];
    }

    let myHonorScore = 0;
    let myCharmScore = 0;
    let myRoomScore = 0;
    if (authUser?.id) {
      const uid = String(authUser.id);
      if (period === 'daily' || period === 'weekly') {
        const windowModifier = period === 'daily' ? '-1 day' : '-7 days';
        const sentRow = db
          .prepare(
            `SELECT COALESCE(SUM(coins_spent), 0) as s FROM gift_history WHERE sender_id = ? AND created_at >= datetime('now', ?)`
          )
          .get(uid, windowModifier) as { s?: number } | undefined;
        const recvRow = db
          .prepare(
            `SELECT COALESCE(SUM(coins_spent), 0) as s FROM gift_history WHERE receiver_id = ? AND created_at >= datetime('now', ?)`
          )
          .get(uid, windowModifier) as { s?: number } | undefined;
        const roomRow = db
          .prepare(
            `SELECT COALESCE(SUM(gh.coins_spent), 0) as s
             FROM rooms r LEFT JOIN gift_history gh ON gh.room_id = r.id AND gh.created_at >= datetime('now', ?)
             WHERE r.owner_id = ?`
          )
          .get(windowModifier, uid) as { s?: number } | undefined;
        myHonorScore = Number(sentRow?.s || 0);
        myCharmScore = Number(recvRow?.s || 0);
        myRoomScore = Number(roomRow?.s || 0);
      } else {
        const uRow = db
          .prepare('SELECT base_gift_sent, popularity FROM users WHERE id = ?')
          .get(uid) as { base_gift_sent?: number; popularity?: number } | undefined;
        const sentRow = db
          .prepare('SELECT COALESCE(SUM(coins_spent), 0) as s FROM gift_history WHERE sender_id = ?')
          .get(uid) as { s?: number } | undefined;
        const roomRow = db
          .prepare(
            `SELECT COALESCE(SUM(r.base_gift_coins), 0) + COALESCE((SELECT SUM(gh.coins_spent) FROM gift_history gh JOIN rooms r2 ON r2.id = gh.room_id WHERE r2.owner_id = ?), 0) as s
             FROM rooms r WHERE r.owner_id = ?`
          )
          .get(uid, uid) as { s?: number } | undefined;
        myHonorScore = Number(uRow?.base_gift_sent || 0) + Number(sentRow?.s || 0);
        myCharmScore = Number(uRow?.popularity || 0);
        myRoomScore = Number(roomRow?.s || 0);
      }
    }

    // 7-day Weekly Contribution Trend for Top 3 Gift Senders
    const top3WeeklySenders = db
      .prepare(
        `SELECT u.id, u.username, COALESCE(SUM(gh.coins_spent), 0) as total_coins
         FROM gift_history gh
         JOIN users u ON u.id = gh.sender_id
         WHERE u.is_banned = 0 AND gh.created_at >= datetime('now', '-6 days', 'start of day')
         GROUP BY u.id
         HAVING total_coins > 0
         ORDER BY total_coins DESC, u.exp DESC
         LIMIT 3`
      )
      .all() as { id: string; username: string; total_coins: number }[];

    const trendPalette = ['#fbbf24', '#38bdf8', '#fb7185'];
    const series = top3WeeklySenders.map((u, idx) => ({
      key: `u${idx}`,
      userId: String(u.id),
      username: String(u.username),
      color: trendPalette[idx] || '#a855f7',
      totalCoins: Number(u.total_coins || 0),
    }));

    const dailyRows =
      series.length > 0
        ? (db
            .prepare(
              `SELECT date(gh.created_at) as day_key, gh.sender_id, COALESCE(SUM(gh.coins_spent), 0) as coins
               FROM gift_history gh
               WHERE gh.created_at >= datetime('now', '-6 days', 'start of day')
                 AND gh.sender_id IN (${series.map(() => '?').join(',')})
               GROUP BY day_key, gh.sender_id`
            )
            .all(...series.map((s) => s.userId)) as { day_key: string; sender_id: string; coins: number }[])
        : [];

    const dailyMap = new Map<string, number>();
    for (const r of dailyRows) {
      dailyMap.set(`${r.day_key}:${r.sender_id}`, Number(r.coins || 0));
    }

    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const nowUtc = new Date();
    const trendData: Record<string, string | number>[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), nowUtc.getUTCDate() - offset));
      const isoDate = d.toISOString().slice(0, 10);
      const label = offset === 0 ? 'Today' : `${dayNames[d.getUTCDay()]} ${d.getUTCDate()}`;
      const point: Record<string, string | number> = { date: isoDate, label };
      series.forEach((s) => {
        point[s.key] = dailyMap.get(`${isoDate}:${s.userId}`) || 0;
      });
      trendData.push(point);
    }

    res.json({
      period,
      topPopularity,
      topGifters,
      topRooms,
      myScores: {
        honor: myHonorScore,
        charm: myCharmScore,
        room: myRoomScore,
      },
      weeklyTrend: { series, data: trendData },
    });
  });

  // ============================================================
  // LUCKY BAG SYSTEM (15s Countdown · Random Shares · Unclaimed Refund · 3s Global Slide)
  // ============================================================
  function generateLuckyBagShares(totalCoins: number, maxUsers: number): number[] {
    const shares: number[] = [];
    let remaining = totalCoins;
    for (let i = 0; i < maxUsers; i++) {
      const left = maxUsers - i;
      if (left === 1) {
        shares.push(Math.max(1, remaining));
        break;
      }
      const avg = remaining / left;
      const minShare = Math.max(1, Math.floor(avg * 0.35));
      const maxShare = Math.max(minShare + 1, Math.min(remaining - (left - 1), Math.floor(avg * 1.95)));
      const pick = minShare + Math.floor(Math.random() * (maxShare - minShare + 1));
      shares.push(pick);
      remaining -= pick;
    }
    for (let i = shares.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = shares[i];
      shares[i] = shares[j];
      shares[j] = tmp;
    }
    return shares;
  }

  function buildLuckyBagPayload(bagRow: Record<string, unknown>, viewerId?: string) {
    const sender = db
      .prepare('SELECT id, username, avatar_url, svip_level FROM users WHERE id = ?')
      .get(String(bagRow.sender_id)) as
      | { id: string; username: string; avatar_url: string; svip_level: number }
      | undefined;

    const claimers = db
      .prepare(
        `SELECT c.user_id, c.coins_won, c.claimed_at, u.username, u.avatar_url, u.svip_level
         FROM lucky_bag_claims c
         JOIN users u ON u.id = c.user_id
         WHERE c.bag_id = ?
         ORDER BY c.claimed_at DESC
         LIMIT 50`
      )
      .all(String(bagRow.id)) as Array<{
      user_id: string;
      coins_won: number;
      claimed_at: string;
      username: string;
      avatar_url: string;
      svip_level: number;
    }>;

    const myClaim = viewerId
      ? claimers.find((c) => String(c.user_id) === String(viewerId))
      : undefined;

    return {
      id: String(bagRow.id),
      roomId: String(bagRow.room_id),
      senderId: String(bagRow.sender_id),
      senderName: String(sender?.username || 'User'),
      senderAvatar: String(sender?.avatar_url || ''),
      senderSvipLevel: Number(sender?.svip_level || 0),
      totalCoins: Number(bagRow.total_coins || 0),
      remainingCoins: Number(bagRow.remaining_coins || 0),
      maxUsers: Number(bagRow.max_users || 30),
      claimedCount: Number(bagRow.claimed_count || 0),
      opensAtMs: Number(bagRow.opens_at_ms || 0),
      expiresAtMs: Number(bagRow.expires_at_ms || 0),
      serverNowMs: Date.now(),
      status: String(bagRow.status || 'active'),
      myClaimedCoins: myClaim ? Number(myClaim.coins_won || 0) : null,
      claimers: claimers.map((c) => ({
        userId: String(c.user_id),
        username: String(c.username),
        avatarUrl: String(c.avatar_url || ''),
        svipLevel: Number(c.svip_level || 0),
        coinsWon: Number(c.coins_won || 0),
        claimedAt: String(c.claimed_at || ''),
      })),
    };
  }

  function settleExpiredLuckyBags(roomId?: string) {
    const nowMs = Date.now();
    const expiredBags = roomId
      ? (db
          .prepare(
            `SELECT * FROM lucky_bags WHERE status = 'active' AND room_id = ? AND (expires_at_ms <= ? OR claimed_count >= max_users)`
          )
          .all(roomId, nowMs) as Record<string, unknown>[])
      : (db
          .prepare(
            `SELECT * FROM lucky_bags WHERE status = 'active' AND (expires_at_ms <= ? OR claimed_count >= max_users)`
          )
          .all(nowMs) as Record<string, unknown>[]);

    for (const bag of expiredBags) {
      const bagId = String(bag.id);
      const bagRoomId = String(bag.room_id);
      db.transaction(() => {
        const fresh = db.prepare('SELECT id, status FROM lucky_bags WHERE id = ?').get(bagId) as
          | { id?: string; status?: string }
          | undefined;
        if (!fresh || String(fresh.status) !== 'active') return;
        // Unclaimed coins expire (cut — never refunded back to sender)
        db.prepare(
          `UPDATE lucky_bags SET status = 'completed', remaining_coins = 0, refunded_coins = 0 WHERE id = ?`
        ).run(bagId);
      })();

      broadcastToRoom(bagRoomId, 'room:lucky_bag', { roomId: bagRoomId, activeBag: null });
    }
  }

  // Periodic background sweep to return unclaimed coins promptly when Lucky Bags expire
  setInterval(() => {
    try {
      settleExpiredLuckyBags();
    } catch {
      // ignore transient sweep error
    }
  }, 8000);

  app.get('/api/rooms/:id/lucky-bag', optionalAuth, (req, res) => {
    const roomId = String(req.params.id || '');
    const authUser = (req as AuthedRequest).authUser;
    settleExpiredLuckyBags(roomId);

    const activeRow = db
      .prepare(
        `SELECT * FROM lucky_bags WHERE room_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1`
      )
      .get(roomId) as Record<string, unknown> | undefined;

    const recordRows = db
      .prepare(
        `SELECT lb.id, lb.room_id, lb.sender_id, lb.total_coins, lb.max_users, lb.claimed_count,
                lb.refunded_coins, lb.status, lb.created_at, u.username as sender_name, u.avatar_url as sender_avatar
         FROM lucky_bags lb
         JOIN users u ON u.id = lb.sender_id
         WHERE lb.room_id = ?
         ORDER BY lb.created_at DESC
         LIMIT 20`
      )
      .all(roomId) as Record<string, unknown>[];

    const records = recordRows.map((r) => ({
      id: String(r.id),
      senderId: String(r.sender_id),
      senderName: String(r.sender_name || 'User'),
      senderAvatar: String(r.sender_avatar || ''),
      totalCoins: Number(r.total_coins || 0),
      maxUsers: Number(r.max_users || 30),
      claimedCount: Number(r.claimed_count || 0),
      refundedCoins: Number(r.refunded_coins || 0),
      status: String(r.status || 'completed'),
      createdAt: String(r.created_at || ''),
    }));

    res.json({
      activeBag: activeRow ? buildLuckyBagPayload(activeRow, authUser?.id ? String(authUser.id) : undefined) : null,
      records,
    });
  });

  app.post('/api/rooms/:id/lucky-bag', requireAuth, (req, res) => {
    const roomId = String(req.params.id || '');
    const authUser = (req as AuthedRequest).authUser!;
    const senderId = String(authUser.id);
    settleExpiredLuckyBags(roomId);

    const room = db.prepare('SELECT id, title FROM rooms WHERE id = ? AND is_active = 1').get(roomId) as
      | { id: string; title: string }
      | undefined;
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }

    const totalCoins = Math.floor(Number(req.body?.totalCoins || 0));
    const maxUsers = Math.floor(Number(req.body?.maxUsers || 30));

    if (!Number.isFinite(totalCoins) || totalCoins < 10_000 || totalCoins > 50_000_000) {
      res.status(400).json({ error: 'Lucky Bag amount must be between 10,000 and 50,000,000 coins' });
      return;
    }
    if (!Number.isFinite(maxUsers) || maxUsers < 5 || maxUsers > 200) {
      res.status(400).json({ error: 'Number of users must be between 5 and 200' });
      return;
    }

    const nowMs = Date.now();
    const opensAtMs = nowMs + 15_000; // Exact 15-second countdown before users can open!
    const expiresAtMs = opensAtMs + 60_000; // 60-second claiming window, then unclaimed refund!
    const shares = generateLuckyBagShares(totalCoins, maxUsers);

    const txRes = db.transaction(() => {
      const existingActive = db
        .prepare(`SELECT id FROM lucky_bags WHERE room_id = ? AND status = 'active' LIMIT 1`)
        .get(roomId) as { id?: string } | undefined;
      if (existingActive?.id) {
        return { error: 'Only one Lucky Bag can be sent in a room at the same time.' };
      }

      const freshSender = db
        .prepare('SELECT id, username, avatar_url, coins, svip_level FROM users WHERE id = ?')
        .get(senderId) as { id: string; username: string; avatar_url: string; coins: number; svip_level: number } | undefined;
      if (!freshSender || Number(freshSender.coins || 0) < totalCoins) {
        return { error: 'Insufficient coins to send this Lucky Bag.' };
      }

      db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(totalCoins, senderId);
      const bagId = `lb_${crypto.randomUUID()}`;
      db.prepare(
        `INSERT INTO lucky_bags (id, room_id, sender_id, total_coins, remaining_coins, max_users, claimed_count, shares_json, opens_at_ms, expires_at_ms, refunded_coins, status)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, 'active')`
      ).run(bagId, roomId, senderId, totalCoins, totalCoins, maxUsers, JSON.stringify(shares), opensAtMs, expiresAtMs);

      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        senderId,
        'lucky_bag_sent',
        'coins',
        -totalCoins,
        `Sent ${totalCoins.toLocaleString()} Coins Lucky Bag (${maxUsers} users) in ${room.title}`
      );

      const chatId = `rm_${crypto.randomUUID()}`;
      const chatText = `🧧 Sent a ${totalCoins.toLocaleString()} coins Lucky Bag for ${maxUsers} users! Opens in 15s!`;
      db.prepare(
        'INSERT INTO room_messages (id, room_id, user_id, message, type, gift_icon) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(chatId, roomId, senderId, chatText, 'gift', '🧧');

      const insertedBag = db.prepare('SELECT * FROM lucky_bags WHERE id = ?').get(bagId) as Record<string, unknown>;
      return { bag: insertedBag, chatId, chatText };
    })();

    if ('error' in txRes && txRes.error) {
      res.status(400).json({ error: txRes.error });
      return;
    }

    const updatedSender = getUserSafe(senderId)!;
    const bagPayload = buildLuckyBagPayload(txRes.bag, senderId);

    // Room chat announcement
    broadcastToRoom(roomId, 'room:chat', {
      id: txRes.chatId,
      roomId,
      userId: senderId,
      username: updatedSender.username,
      avatarUrl: updatedSender.avatarUrl,
      svipLevel: updatedSender.svipLevel,
      vipLevel: updatedSender.vipLevel,
      userLevel: updatedSender.userLevel,
      nameColor: updatedSender.nameColor,
      chatBubble: updatedSender.equippedChatBubble || '',
      superAdminBadge: updatedSender.superAdminBadge,
      coinSellerBadge: updatedSender.coinSellerBadge,
      message: txRes.chatText,
      type: 'gift',
      giftIcon: '🧧',
      createdAt: new Date().toISOString(),
    });

    // Live room Lucky Bag update
    broadcastToRoom(roomId, 'room:lucky_bag', { roomId, activeBag: bagPayload });

    // Global 3-second royal top slide broadcast to ALL online users!
    broadcastAll('gift:global_broadcast', {
      kind: 'lucky_bag',
      id: bagPayload.id,
      roomId,
      roomTitle: String(room.title),
      senderId,
      senderUid: String(updatedSender.uniqueUid || ''),
      senderName: String(updatedSender.username),
      senderAvatar: String(updatedSender.avatarUrl || ''),
      senderSvipLevel: Number(updatedSender.svipLevel || 0),
      senderEquippedFrame: updatedSender.frameEquipped ? String(updatedSender.equippedFrame || '') : '',
      senderFrameEquipped: Boolean(updatedSender.frameEquipped),
      receiverId: roomId,
      receiverName: String(room.title),
      giftName: 'Lucky Bag',
      giftIcon: '🧧',
      quantity: maxUsers,
      maxUsers,
      opensAtMs,
      totalCoins,
      createdAt: new Date().toISOString(),
    });

    res.json({ user: updatedSender, activeBag: bagPayload });
  });

  app.post('/api/rooms/:id/lucky-bag/:bagId/claim', requireAuth, (req, res) => {
    const roomId = String(req.params.id || '');
    const bagId = String(req.params.bagId || '');
    const authUser = (req as AuthedRequest).authUser!;
    const userId = String(authUser.id);
    settleExpiredLuckyBags(roomId);

    const nowMs = Date.now();
    const txRes = db.transaction(() => {
      const bag = db
        .prepare(`SELECT * FROM lucky_bags WHERE id = ? AND room_id = ?`)
        .get(bagId, roomId) as Record<string, unknown> | undefined;

      if (!bag || String(bag.status) !== 'active') {
        return { error: 'This Lucky Bag has already ended or been fully claimed.' };
      }
      const opensAtMs = Number(bag.opens_at_ms || 0);
      if (nowMs < opensAtMs) {
        const secsLeft = Math.max(1, Math.ceil((opensAtMs - nowMs) / 1000));
        return { error: `Lucky Bag opens in ${secsLeft}s! Please wait...` };
      }

      const already = db
        .prepare('SELECT coins_won FROM lucky_bag_claims WHERE bag_id = ? AND user_id = ?')
        .get(bagId, userId) as { coins_won?: number } | undefined;
      if (already) {
        return { error: `You already opened this Lucky Bag and won ${Number(already.coins_won || 0).toLocaleString()} coins!` };
      }

      const claimedCount = Number(bag.claimed_count || 0);
      const maxUsers = Number(bag.max_users || 30);
      if (claimedCount >= maxUsers) {
        return { error: 'All Lucky Bag coins have been claimed!' };
      }

      let shares: number[] = [];
      try {
        shares = JSON.parse(String(bag.shares_json || '[]'));
      } catch {
        shares = [];
      }
      const remainingCoins = Number(bag.remaining_coins || 0);
      const rawShare = Number(shares[claimedCount] || 0);
      const coinsWon =
        rawShare > 0
          ? Math.min(remainingCoins, rawShare)
          : Math.max(1, Math.floor(remainingCoins / Math.max(1, maxUsers - claimedCount)));

      if (coinsWon <= 0) {
        return { error: 'All Lucky Bag coins have been claimed!' };
      }

      const nextRemaining = Math.max(0, remainingCoins - coinsWon);
      const nextClaimed = claimedCount + 1;
      const nextStatus = nextClaimed >= maxUsers || nextRemaining <= 0 ? 'completed' : 'active';

      db.prepare(
        'INSERT INTO lucky_bag_claims (id, bag_id, user_id, coins_won) VALUES (?, ?, ?, ?)'
      ).run(`lbc_${crypto.randomUUID()}`, bagId, userId, coinsWon);

      db.prepare(
        'UPDATE lucky_bags SET remaining_coins = ?, claimed_count = ?, status = ? WHERE id = ?'
      ).run(nextRemaining, nextClaimed, nextStatus, bagId);

      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(coinsWon, userId);

      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        userId,
        'lucky_bag_claim',
        'coins',
        coinsWon,
        `Opened Lucky Bag and won +${coinsWon.toLocaleString()} Coins`
      );

      const updatedBag = db.prepare('SELECT * FROM lucky_bags WHERE id = ?').get(bagId) as Record<string, unknown>;
      return { coinsWon, bag: updatedBag, finished: nextStatus === 'completed' };
    })();

    if ('error' in txRes && txRes.error) {
      res.status(400).json({ error: txRes.error });
      return;
    }

    const updatedUser = getUserSafe(userId)!;
    const bagPayload = buildLuckyBagPayload(txRes.bag, userId);

    broadcastToRoom(roomId, 'room:lucky_bag', {
      roomId,
      activeBag: txRes.finished ? null : bagPayload,
    });

    res.json({
      user: updatedUser,
      coinsWon: txRes.coinsWon,
      activeBag: bagPayload,
    });
  });

  app.get('/api/rankings/cp-star', optionalAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser;
    const currentUid = authUser ? String(authUser.id) : '';
    const rows = db
      .prepare(
        `SELECT cr.id, cr.level, cr.exp, cr.ring_id, cr.created_at,
                ua.id as a_id, ua.unique_uid as a_uid, ua.username as a_name, ua.avatar_url as a_avatar,
                ua.svip_level as a_svip, ua.vip_level as a_vip, ua.user_level as a_lv,
                ua.equipped_frame as a_frame, ua.selected_frame_id as a_sel_frame, ua.frame_equipped as a_frame_eq,
                ub.id as b_id, ub.unique_uid as b_uid, ub.username as b_name, ub.avatar_url as b_avatar,
                ub.svip_level as b_svip, ub.vip_level as b_vip, ub.user_level as b_lv,
                ub.equipped_frame as b_frame, ub.selected_frame_id as b_sel_frame, ub.frame_equipped as b_frame_eq,
                COALESCE((
                  SELECT SUM(gh.coins_spent)
                  FROM gift_history gh
                  WHERE gh.created_at >= datetime('now', '-7 days')
                    AND ((gh.sender_id = ua.id AND gh.receiver_id = ub.id)
                      OR (gh.sender_id = ub.id AND gh.receiver_id = ua.id))
                ), 0) as weekly_gift_coins,
                COALESCE((
                  SELECT SUM(gh.coins_spent)
                  FROM gift_history gh
                  WHERE gh.created_at >= datetime('now', '-14 days')
                    AND gh.created_at < datetime('now', '-7 days')
                    AND ((gh.sender_id = ua.id AND gh.receiver_id = ub.id)
                      OR (gh.sender_id = ub.id AND gh.receiver_id = ua.id))
                ), 0) as prev_week_gift_coins
         FROM cp_relations cr
         JOIN users ua ON ua.id = cr.user_a
         JOIN users ub ON ub.id = cr.user_b
         WHERE cr.status = 'accepted' AND cr.type = 'cp'
           AND ua.is_banned = 0 AND ub.is_banned = 0
         ORDER BY (cr.exp + weekly_gift_coins) DESC, cr.level DESC, cr.created_at ASC
         LIMIT 50`
      )
      .all() as Array<Record<string, unknown>>;

    const mapRow = (r: Record<string, unknown>, idx: number, scoreVal: number) => ({
      rank: idx + 1,
      id: String(r.id),
      level: Math.max(1, Number(r.level || 1)),
      exp: Math.max(0, Number(r.exp || 0)),
      weeklyScore: Math.max(1, Math.round(scoreVal)),
      ringId: String(r.ring_id || 'ring_diamond'),
      createdAt: String(r.created_at || ''),
      userA: {
        id: String(r.a_id),
        uniqueUid: String(r.a_uid || ''),
        username: String(r.a_name || 'Star A'),
        avatarUrl: String(r.a_avatar || ''),
        svipLevel: Number(r.a_svip || 0),
        vipLevel: Number(r.a_vip || 0),
        userLevel: Number(r.a_lv || 1),
        equippedFrame: String(r.a_frame || ''),
        selectedFrameId: String(r.a_sel_frame || ''),
        frameEquipped: Number(r.a_frame_eq ?? 1) === 1,
      },
      userB: {
        id: String(r.b_id),
        uniqueUid: String(r.b_uid || ''),
        username: String(r.b_name || 'Star B'),
        avatarUrl: String(r.b_avatar || ''),
        svipLevel: Number(r.b_svip || 0),
        vipLevel: Number(r.b_vip || 0),
        userLevel: Number(r.b_lv || 1),
        equippedFrame: String(r.b_frame || ''),
        selectedFrameId: String(r.b_sel_frame || ''),
        frameEquipped: Number(r.b_frame_eq ?? 1) === 1,
      },
    });

    const thisWeek = rows.map((r, idx) =>
      mapRow(r, idx, Number(r.exp || 0) + Number(r.weekly_gift_coins || 0) + Number(r.level || 1) * 500)
    );

    const lastWeekSorted = [...rows].sort((a, b) => {
      const scoreA = Number(a.prev_week_gift_coins || 0) + Number(a.exp || 0) * 0.85 + Number(a.level || 1) * 400;
      const scoreB = Number(b.prev_week_gift_coins || 0) + Number(b.exp || 0) * 0.85 + Number(b.level || 1) * 400;
      return scoreB - scoreA;
    });
    const lastWeek = lastWeekSorted.slice(0, 3).map((r, idx) =>
      mapRow(
        r,
        idx,
        Number(r.prev_week_gift_coins || 0) + Math.round(Number(r.exp || 0) * 0.85) + Number(r.level || 1) * 400
      )
    );

    let myRank: number | null = null;
    let myCouple: ReturnType<typeof mapRow> | null = null;
    if (currentUid) {
      const foundIdx = thisWeek.findIndex(
        (item) => item.userA.id === currentUid || item.userB.id === currentUid
      );
      if (foundIdx >= 0) {
        myRank = foundIdx + 1;
        myCouple = thisWeek[foundIdx];
      }
    }

    // Next Monday 00:00 UTC weekly countdown reset
    const now = new Date();
    const day = now.getUTCDay(); // 0=Sun..6=Sat
    const daysUntilMonday = ((8 - day) % 7) || 7;
    const nextReset = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + daysUntilMonday,
      0,
      0,
      0
    );

    res.json({
      thisWeek,
      lastWeek,
      myRank,
      myCouple,
      nextResetAt: nextReset,
    });
  });

  // ---------------- ROOMS, MODERATION & PK BATTLES ----------------
  app.get('/api/rooms/my-room', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const ownedRow = db
      .prepare(
        `SELECT r.*, u.username as owner_name, u.unique_uid as owner_uid, u.avatar_url as owner_avatar,
                (SELECT COUNT(*) FROM room_seats rs WHERE rs.room_id = r.id AND rs.user_id IS NOT NULL) as seated_count
         FROM rooms r
         JOIN users u ON u.id = r.owner_id
         WHERE r.owner_id = ?
           AND r.id NOT IN (${HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',')})
         ORDER BY r.is_active DESC, r.created_at DESC
         LIMIT 1`
      )
      .get(uid, ...HIDDEN_DEMO_ROOM_IDS) as Record<string, unknown> | undefined;

    if (!ownedRow) {
      res.json({ room: null });
      return;
    }

    const roomId = String(ownedRow.id);
    if (Number(ownedRow.is_active || 0) !== 1) {
      db.prepare('UPDATE rooms SET is_active = 1 WHERE id = ?').run(roomId);
      ownedRow.is_active = 1;
    }
    db.prepare('DELETE FROM hidden_mine_rooms WHERE user_id = ? AND room_id = ?').run(uid, roomId);

    const liveCounts = new Map<string, number>();
    liveCounts.set(roomId, getRoomListenerCount(roomId));
    const roomSummary = {
      id: roomId,
      title: String(ownedRow.title || 'My Voice Room'),
      category: String(ownedRow.category || 'Party'),
      country: String(ownedRow.country || 'Pakistan'),
      language: String(ownedRow.language || 'Urdu'),
      coverUrl: String(ownedRow.cover_url || ''),
      ownerId: String(ownedRow.owner_id),
      ownerName: String(ownedRow.owner_name || ''),
      ownerUid: String(ownedRow.owner_uid || ''),
      ownerAvatar: String(ownedRow.owner_avatar || ''),
      maxSeats: Number(ownedRow.max_seats || 12),
      themeId: String(ownedRow.theme_id || 'aurora_palace'),
      tags: parseRoomTags(ownedRow.tags),
      isFeatured: Boolean(ownedRow.is_featured),
      isOfficial: Boolean(ownedRow.is_official),
      pkActive: Boolean(ownedRow.pk_active),
      hasPassword: Boolean(String(ownedRow.password || '').trim()),
      listenerCount: liveCounts.get(roomId) || 0,
      seatedCount: Number(ownedRow.seated_count || 0),
    };
    res.json({ room: roomSummary });
  });

  app.post('/api/rooms', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);

    // Once a user creates a room, ALWAYS reuse & reactivate their permanent room (never force creating again!)
    const existingOwnedRoom = db
      .prepare(
        `SELECT id, is_active FROM rooms
         WHERE owner_id = ?
           AND id NOT IN (${HIDDEN_DEMO_ROOM_IDS.map(() => '?').join(',')})
         ORDER BY is_active DESC, created_at DESC LIMIT 1`
      )
      .get(uid, ...HIDDEN_DEMO_ROOM_IDS) as { id: string; is_active?: number } | undefined;
    if (existingOwnedRoom?.id) {
      if (Number(existingOwnedRoom.is_active || 0) !== 1) {
        db.prepare('UPDATE rooms SET is_active = 1 WHERE id = ?').run(existingOwnedRoom.id);
      }
      db.prepare('DELETE FROM hidden_mine_rooms WHERE user_id = ? AND room_id = ?').run(uid, existingOwnedRoom.id);
      db.prepare('INSERT OR IGNORE INTO room_roles (room_id, user_id, role) VALUES (?, ?, ?)').run(
        existingOwnedRoom.id,
        uid,
        'owner'
      );
      res.status(200).json({ room: getRoomSnapshot(existingOwnedRoom.id), reusedExisting: true });
      return;
    }

    const {
      title,
      category = 'Party',
      country = 'Pakistan',
      language = 'Urdu',
      maxSeats = 12,
      themeId,
      coverDataUrl,
      announcement,
      password,
      tags,
    } = req.body || {};
    const cleanTitle = String(title || '').trim().slice(0, 60);
    if (cleanTitle.length < 3) {
      res.status(400).json({ error: 'Room title must be at least 3 characters' });
      return;
    }
    const allowedSeats = [8, 10, 12, 13];
    const seatsCount = allowedSeats.includes(Number(maxSeats)) ? Number(maxSeats) : 12;
    const roomId = `room_${crypto.randomUUID().slice(0, 8)}`;

    const themeCoverMap: Record<string, string> = {
      aurora_palace: '/src/assets/images/bg_aurora_palace_1794908132663.jpg',
      royal_throne_hall: '/src/assets/images/bg_royal_throne_hall_1794908133851.jpg',
      neon_cyber_stage: '/src/assets/images/bg_neon_cyber_stage_1794908133509.jpg',
      desert_starlight: '/src/assets/images/bg_desert_starlight_1794908134251.jpg',
      night_skyline: '/src/assets/images/room_night_skyline_1794591987643.jpg',
      christmas_royal: '/assets/themes/christmas_royal_theme.webp?v=1',
      royal_party: '/src/assets/images/room_royal_party_1794591434464.jpg',
      music_chill: '/src/assets/images/room_music_chill_1794591436110.jpg',
      cyber_neon: '/src/assets/images/room_gaming_hub_1794591435333.jpg',
      sunset_poetry: '/src/assets/images/room_poetry_salon_1794591435794.jpg',
    };
    const chosenTheme = String(themeId || '').trim() || (
      category === 'Video/Music' || category === 'Music'
        ? 'music_chill'
        : category === 'Game' || category === 'Gaming'
        ? 'cyber_neon'
        : category === 'Poetry'
        ? 'sunset_poetry'
        : 'aurora_palace'
    );
    let defaultCover = themeCoverMap[chosenTheme] || '/src/assets/images/bg_aurora_palace_1794908132663.jpg';
    if (typeof coverDataUrl === 'string' && coverDataUrl.trim()) {
      const uploadedCover = saveRoomCoverFromDataUrl(coverDataUrl.trim());
      if (!uploadedCover) {
        res.status(400).json({ error: 'Invalid Room DP image (supported: JPG, PNG, WebP, GIF up to 10MB)' });
        return;
      }
      defaultCover = uploadedCover;
    }
    const cleanAnnouncement = String(announcement || '').trim().slice(0, 200)
      || 'Welcome to RUMI STAR! Enjoy live voice chat, gifts, and friendly conversations.';
    const cleanPassword = String(password || '').trim().slice(0, 20);
    const cleanTags = normalizeRoomTagsInput(tags);
    const tagsJson = JSON.stringify(cleanTags);

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO rooms (id, title, category, country, language, cover_url, owner_id, max_seats, announcement, password, theme_id, tags, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      ).run(roomId, cleanTitle, category, country, language, defaultCover, uid, seatsCount, cleanAnnouncement, cleanPassword, chosenTheme, tagsJson);
      db.prepare('INSERT INTO room_roles (room_id, user_id, role) VALUES (?, ?, ?)').run(roomId, uid, 'owner');
      const seatStmt = db.prepare(
        'INSERT INTO room_seats (room_id, seat_number, user_id, is_muted, is_locked) VALUES (?, ?, ?, 0, 0)'
      );
      for (let i = 1; i <= seatsCount; i++) {
        seatStmt.run(roomId, i, i === 1 ? uid : null);
      }
      db.prepare(
        'INSERT INTO room_messages (id, room_id, user_id, message, type) VALUES (?, ?, ?, ?, ?)'
      ).run(`rm_${crypto.randomUUID()}`, roomId, uid, `${String(authUser.username)} created the room.`, 'system');
    });
    tx();
    flushWalSafe('PASSIVE');

    broadcastAll('rooms:updated', { roomId });
    res.status(201).json({ room: getRoomSnapshot(roomId) });
  });

  app.post('/api/rooms/:id/hide-mine', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const roomId = String(req.params.id || '').trim();
    if (!roomId) {
      res.status(400).json({ error: 'Invalid room ID' });
      return;
    }
    const owned = db
      .prepare('SELECT id FROM rooms WHERE id = ? AND owner_id = ?')
      .get(roomId, uid) as { id: string } | undefined;
    if (owned) {
      res.json({ ok: true, roomId, ownerProtected: true });
      return;
    }
    db.prepare('INSERT OR IGNORE INTO hidden_mine_rooms (user_id, room_id) VALUES (?, ?)').run(uid, roomId);
    res.json({ ok: true, roomId });
  });

  app.post('/api/rooms/:id/unhide-mine', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const roomId = String(req.params.id || '').trim();
    db.prepare('DELETE FROM hidden_mine_rooms WHERE user_id = ? AND room_id = ?').run(uid, roomId);
    res.json({ ok: true, roomId });
  });

  app.get('/api/rooms/my-targets', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const ownedRooms = db
      .prepare('SELECT id FROM rooms WHERE owner_id = ? AND is_active = 1 ORDER BY created_at DESC')
      .all(uid) as Array<{ id: string }>;

    const targets = ownedRooms
      .map((r) => getRoomTargetProgressForRoom(r.id, getRoomListenerCount(r.id)))
      .filter(Boolean);

    res.json({ targets });
  });

  app.get('/api/rooms/:id', optionalAuth, (req, res) => {
    const roomId = String(req.params.id);
    // Check global User ID block even if optionalAuth filtered the user
    const rawToken = extractToken(req);
    if (rawToken) {
      try {
        const decoded = jwt.verify(rawToken, JWT_SECRET) as JwtPayload;
        const banState = resolveUserBanState(decoded.userId);
        if (banState.isBanned) {
          res.status(403).json({
            error: `Your User ID is blocked and cannot enter any room (${banState.banReason}). ${banState.remainingText}`,
            banInfo: {
              reason: banState.banReason,
              bannedUntil: banState.bannedUntil,
              remainingText: banState.remainingText,
            },
          });
          return;
        }
      } catch {
        // ignore invalid token
      }
    }

    const authUser = (req as AuthedRequest).authUser;
    if (authUser) {
      const activeKick = getActiveRoomKick(roomId, String(authUser.id));
      if (activeKick) {
        res.status(403).json({
          error: `You were kicked from this room for 24 hours. You can rejoin in ${activeKick.remainingText}.`,
        });
        return;
      }
    }
    const snap = getRoomSnapshot(roomId);
    if (!snap || HIDDEN_DEMO_ROOM_IDS.includes(roomId)) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    // Persist room visit history for deduplicated Mine tab display
    if (authUser) {
      try {
        db.prepare(
          `INSERT INTO room_visits (user_id, room_id, visited_at)
           VALUES (?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, room_id) DO UPDATE SET visited_at = CURRENT_TIMESTAMP`
        ).run(String(authUser.id), roomId);
      } catch {
        // non-fatal
      }
    }
    const liveVisitors = getRoomVisitors(roomId);
    res.json({
      room: {
        ...snap,
        listenerCount: Math.max(liveVisitors.length, getRoomListenerCount(roomId)),
        visitors: liveVisitors,
      },
      music: getEffectiveRoomMusic(roomId),
    });
  });

  app.post(
    '/api/rooms/:id/music',
    requireAuth,
    express.raw({ type: '*/*', limit: '22mb' }),
    (req, res) => {
      const authUser = (req as AuthedRequest).authUser!;
      const roomId = String(req.params.id || '').trim();
      const snap = getRoomSnapshot(roomId);
      if (!snap || HIDDEN_DEMO_ROOM_IDS.includes(roomId)) {
        res.status(404).json({ error: 'Room not found' });
        return;
      }
      const activeKick = getActiveRoomKick(roomId, String(authUser.id));
      if (activeKick) {
        res.status(403).json({ error: 'You cannot play music in this room right now.' });
        return;
      }
      // Strictly allow ONLY Room Owner, Room Admin, or App Admin to upload/play room music
      const musicActorRole = getRoomUserRole(roomId, String(authUser.id));
      const canPlayRoomMusic =
        musicActorRole === 'owner' ||
        musicActorRole === 'admin' ||
        String(snap.ownerId) === String(authUser.id) ||
        authUser.role === 'admin' ||
        Boolean(authUser.superAdminBadge);
      if (!canPlayRoomMusic) {
        res.status(403).json({ error: 'Only Room Owner or Room Admin can play room music.' });
        return;
      }

      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.byteLength < 1024 || buf.byteLength > 20 * 1024 * 1024) {
        res.status(400).json({ error: 'Please select an audio song smaller than 20MB.' });
        return;
      }

      let rawFileName = 'Room Song.mp3';
      try {
        const hdrName = String(req.headers['x-file-name'] || '').trim();
        if (hdrName) rawFileName = decodeURIComponent(hdrName);
      } catch {
        // fallback
      }
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      const extMatch = /\.([a-z0-9]{2,5})$/i.exec(rawFileName);
      const rawExt = (extMatch?.[1] || '').toLowerCase();

      const mimeByExt: Record<string, string> = {
        mp3: 'audio/mpeg',
        m4a: 'audio/mp4',
        mp4: 'audio/mp4',
        aac: 'audio/aac',
        wav: 'audio/wav',
        ogg: 'audio/ogg',
        oga: 'audio/ogg',
        opus: 'audio/ogg',
        webm: 'audio/webm',
        flac: 'audio/flac',
      };

      let ext = mimeByExt[rawExt] ? rawExt : '';
      if (!ext) {
        if (contentType.includes('mpeg') || contentType.includes('mp3')) ext = 'mp3';
        else if (contentType.includes('mp4') || contentType.includes('m4a')) ext = 'm4a';
        else if (contentType.includes('wav')) ext = 'wav';
        else if (contentType.includes('ogg') || contentType.includes('opus')) ext = 'ogg';
        else if (contentType.includes('aac')) ext = 'aac';
        else if (contentType.includes('webm')) ext = 'webm';
        else if (contentType.includes('flac')) ext = 'flac';
        else ext = 'mp3';
      }
      const resolvedMime = mimeByExt[ext] || 'audio/mpeg';

      fs.mkdirSync(musicUploadsDir, { recursive: true });
      const safeRoomPart = roomId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'room';
      const fileName = `music_${safeRoomPart}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
      const destPath = path.resolve(musicUploadsDir, fileName);
      if (!destPath.startsWith(musicUploadsDir + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination' });
        return;
      }

      const prevState = roomMusicMap.get(roomId);
      fs.writeFileSync(destPath, buf);
      const audioUrl = `/uploads/music/${fileName}`;
      persistUploadedMedia(audioUrl, buf, resolvedMime);

      const cleanTrackName =
        rawFileName
          .replace(/^.*[\\/]/, '')
          .replace(/\.[^.]+$/, '')
          .trim()
          .slice(0, 80) || 'Room Music';

      const now = Date.now();
      const nextState: RoomMusicState = {
        roomId,
        trackId: `trk_${crypto.randomUUID().slice(0, 10)}`,
        trackName: cleanTrackName,
        audioUrl,
        isPlaying: true,
        positionSec: 0,
        updatedAtMs: now,
        djUserId: String(authUser.id),
        djUsername: String(authUser.username || 'Host'),
      };
      roomMusicMap.set(roomId, nextState);

      if (prevState?.audioUrl && prevState.audioUrl !== audioUrl) {
        cleanupRoomMusicFile(prevState.audioUrl);
      }

      const payloadWithClock = { ...nextState, serverNowMs: now };
      broadcastToRoom(roomId, 'room:music', payloadWithClock);
      res.status(201).json({ music: payloadWithClock });
    }
  );

  app.get('/api/rooms/:id/visitors', optionalAuth, (req, res) => {
    const roomId = String(req.params.id);
    const snap = getRoomSnapshot(roomId);
    if (!snap) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const visitors = getRoomVisitors(roomId);
    res.json({
      visitors,
      listenerCount: Math.max(visitors.length, getRoomListenerCount(roomId)),
    });
  });

  app.post('/api/rooms/:id/roles', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const actorRole = getRoomUserRole(roomId, String(authUser.id));
    if (actorRole !== 'owner' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Only the room owner can manage admins and moderators' });
      return;
    }
    const { targetQuery, role } = req.body || {};
    const target = db
      .prepare('SELECT id, username FROM users WHERE id = ? OR unique_uid = ?')
      .get(String(targetQuery || ''), String(targetQuery || '')) as { id: string; username: string } | undefined;

    if (!target) {
      res.status(404).json({ error: 'Target user ID not found' });
      return;
    }
    if (role === 'remove') {
      db.prepare("DELETE FROM room_roles WHERE room_id = ? AND user_id = ? AND role != 'owner'").run(
        roomId,
        target.id
      );
    } else if (role === 'admin' || role === 'moderator') {
      db.prepare(
        `INSERT INTO room_roles (room_id, user_id, role) VALUES (?, ?, ?)
         ON CONFLICT(room_id, user_id) DO UPDATE SET role = excluded.role`
      ).run(roomId, target.id, role);
      createAndPushNotification(
        target.id,
        'room_role',
        'Room Role Updated',
        `You were appointed as ${role} in a room.`
      );
    } else {
      res.status(400).json({ error: 'Invalid role' });
      return;
    }
    const snap = getRoomSnapshot(roomId);
    if (snap) broadcastToRoom(roomId, 'room:state', snap);
    res.json({ room: snap });
  });

  app.post('/api/rooms/:id/invite', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const room = getRoomSnapshot(String(req.params.id));
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const { targetUserId } = req.body || {};
    if (targetUserId) {
      createAndPushNotification(
        String(targetUserId),
        'room_invite',
        'Voice Room Invite',
        `${String(authUser.username)} invited you to take a mic in "${room.title}".`
      );
      sendToUser(String(targetUserId), 'room:mic_invite', {
        roomId: room.id,
        roomTitle: room.title,
        inviterId: String(authUser.id),
        inviterName: String(authUser.username),
      });
    }
    res.json({ ok: true });
  });

  app.post('/api/rooms/:id/pk/start', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const role = getRoomUserRole(roomId, String(authUser.id));
    if (role !== 'owner' && role !== 'admin' && role !== 'moderator' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Only room owner, admin, or moderator can start a PK battle' });
      return;
    }
    const opponentName = String(req.body?.opponentName || 'Challenger Squad').trim().slice(0, 40);
    const endsAt = Date.now() + 180_000; // 3 minute PK
    db.prepare(
      `UPDATE rooms SET pk_active = 1, pk_opponent_name = ?, pk_score_a = 0, pk_score_b = 0, pk_ends_at = ? WHERE id = ?`
    ).run(opponentName, endsAt, roomId);

    const msgId = `rm_${crypto.randomUUID()}`;
    db.prepare('INSERT INTO room_messages (id, room_id, user_id, message, type) VALUES (?, ?, ?, ?, ?)').run(
      msgId,
      roomId,
      String(authUser.id),
      `PK Battle started vs ${opponentName}! Send gifts to boost your room score.`,
      'system'
    );

    const snap = getRoomSnapshot(roomId);
    if (snap) broadcastToRoom(roomId, 'room:state', snap);
    res.json({ room: snap });
  });

  // ---------------- WALLET, PAYMENTS, EXCHANGE, GIFTS & VIP ----------------
  app.get('/api/gifts', (_req, res) => {
    const gifts = db
      .prepare(
        `SELECT * FROM gifts_catalog
         WHERE is_active = 1
           AND (COALESCE(expires_at, '') = '' OR datetime(expires_at) > datetime('now'))
         ORDER BY COALESCE(sort_order, 100) ASC, coin_price ASC`
      )
      .all();
    res.json({ gifts, customGiftConfig: getCustomGiftConfig() });
  });

  app.get('/api/wallet', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const coinPackages = db.prepare('SELECT * FROM coin_packages WHERE is_active = 1 ORDER BY coins_amount ASC').all();
    const vipPackages = db.prepare('SELECT * FROM vip_packages WHERE is_active = 1 ORDER BY tier_level ASC').all();
    const transactions = db
      .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
      .all(uid);
    const giftHistory = db
      .prepare(
        `SELECT gh.*, su.username as sender_name, ru.username as receiver_name
         FROM gift_history gh
         JOIN users su ON su.id = gh.sender_id
         JOIN users ru ON ru.id = gh.receiver_id
         WHERE gh.sender_id = ? OR gh.receiver_id = ?
         ORDER BY gh.created_at DESC LIMIT 40`
      )
      .all(uid, uid);
    const orders = db
      .prepare('SELECT id, package_id, coins_amount, amount_display, provider, status, tx_reference, account_info, admin_note, created_at FROM payment_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(uid);
    const coinSellers = listPublicCoinSellers();

    res.json({
      user: getUserSafe(uid),
      coinPackages,
      vipPackages,
      transactions,
      giftHistory,
      orders,
      coinSellers,
    });
  });

  function listPublicCoinSellers() {
    const rows = db
      .prepare(
        `SELECT id, unique_uid, username, avatar_url, country, svip_level, user_level,
                seller_whatsapp, seller_orders_3d, seller_coins, seller_hide_balance
         FROM users
         WHERE coin_seller_badge = 1
           AND COALESCE(seller_frozen, 0) = 0
           AND is_banned = 0
         ORDER BY seller_orders_3d DESC, seller_coins DESC, username ASC`
      )
      .all() as Record<string, unknown>[];

    const onlineSet = getOnlineUserIds();
    const threeDaysAgoIso = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const recentOrderCounts = db
      .prepare(
        `SELECT seller_id, COUNT(*) as cnt
         FROM coin_seller_transactions
         WHERE created_at >= ?
         GROUP BY seller_id`
      )
      .all(threeDaysAgoIso) as { seller_id: string; cnt: number }[];
    const countMap = new Map(recentOrderCounts.map((r) => [r.seller_id, Number(r.cnt || 0)]));

    return rows.map((r) => {
      const sid = String(r.id);
      const liveOrders = countMap.get(sid) || 0;
      const baseOrders = Number(r.seller_orders_3d || 0);
      const hideBal = r.seller_hide_balance !== undefined ? Boolean(Number(r.seller_hide_balance)) : true;
      return {
        id: sid,
        uniqueUid: String(r.unique_uid),
        username: String(r.username),
        avatarUrl: String(r.avatar_url || ''),
        country: String(r.country || 'Pakistan'),
        svipLevel: Number(r.svip_level || 0),
        userLevel: Number(r.user_level || 1),
        whatsappNumber: String(r.seller_whatsapp || ''),
        orders3d: Math.max(baseOrders, liveOrders),
        sellerCoins: hideBal ? null : Number(r.seller_coins || 0),
        balanceHidden: hideBal,
        isOnline: onlineSet.has(sid),
      };
    });
  }

  function mapCoinSellerTxRow(r: Record<string, unknown>) {
    return {
      id: String(r.id),
      sellerId: String(r.seller_id),
      sellerUid: String(r.seller_uid),
      sellerName: String(r.seller_name),
      receiverId: String(r.receiver_id),
      receiverUid: String(r.receiver_uid),
      receiverName: String(r.receiver_name),
      receiverAvatar: String(r.receiver_avatar || ''),
      coinsAmount: Number(r.coins_amount || 0),
      sellerBalanceBefore: Number(r.seller_balance_before || 0),
      sellerBalanceAfter: Number(r.seller_balance_after || 0),
      note: String(r.note || ''),
      createdAt: String(r.created_at || ''),
    };
  }

  app.get('/api/wallet/sellers', requireAuth, (_req, res) => {
    res.json({ sellers: listPublicCoinSellers() });
  });

  // ---------------- OFFLINE COIN SELLER DASHBOARD ROUTES ----------------
  app.get('/api/seller/me', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const row = db
      .prepare(
        `SELECT id, unique_uid, username, avatar_url, country, coin_seller_badge, seller_whatsapp,
                seller_orders_3d, seller_coins, seller_assigned_total, seller_frozen, seller_password_hash, seller_added_at, seller_hide_balance
         FROM users WHERE id = ?`
      )
      .get(uid) as Record<string, unknown> | undefined;

    if (!row || Number(row.coin_seller_badge || 0) !== 1) {
      res.json({
        isSeller: false,
        isFrozen: false,
        hasPassword: false,
        seller: null,
        transactions: [],
      });
      return;
    }

    const totalTransferredRow = db
      .prepare('SELECT COALESCE(SUM(coins_amount), 0) as total FROM coin_seller_transactions WHERE seller_id = ?')
      .get(uid) as { total: number };
    const txRows = db
      .prepare(
        `SELECT t.*, ru.avatar_url as receiver_avatar
         FROM coin_seller_transactions t
         LEFT JOIN users ru ON ru.id = t.receiver_id
         WHERE t.seller_id = ?
         ORDER BY t.created_at DESC
         LIMIT 80`
      )
      .all(uid) as Record<string, unknown>[];

    res.json({
      isSeller: true,
      isFrozen: Boolean(Number(row.seller_frozen || 0)),
      hasPassword: Boolean(String(row.seller_password_hash || '').trim()),
      seller: {
        id: String(row.id),
        uniqueUid: String(row.unique_uid),
        username: String(row.username),
        avatarUrl: String(row.avatar_url || ''),
        country: String(row.country || 'Pakistan'),
        whatsappNumber: String(row.seller_whatsapp || ''),
        orders3d: Number(row.seller_orders_3d || 0),
        sellerCoins: Number(row.seller_coins || 0),
        sellerAssignedTotal: Number(row.seller_assigned_total || 0),
        totalTransferred: Number(totalTransferredRow?.total || 0),
        addedAt: String(row.seller_added_at || ''),
        hideBalance: row.seller_hide_balance !== undefined ? Boolean(Number(row.seller_hide_balance)) : true,
      },
      transactions: txRows.map(mapCoinSellerTxRow),
    });
  });

  app.post('/api/seller/setup-password', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const password = String(req.body?.password || '');
    if (password.length < 6 || password.length > 64) {
      res.status(400).json({ error: 'Seller password must be 6 to 64 characters' });
      return;
    }
    const row = db
      .prepare('SELECT coin_seller_badge, seller_frozen, seller_password_hash FROM users WHERE id = ?')
      .get(uid) as { coin_seller_badge?: number; seller_frozen?: number; seller_password_hash?: string } | undefined;
    if (!row || Number(row.coin_seller_badge || 0) !== 1) {
      res.status(403).json({ error: 'Only Admin-approved Coin Sellers can set a seller password' });
      return;
    }
    if (Number(row.seller_frozen || 0) === 1) {
      res.status(403).json({ error: 'Your Coin Seller access is temporarily paused by Admin' });
      return;
    }
    if (String(row.seller_password_hash || '').trim()) {
      res.status(409).json({ error: 'Seller password is already set. Please sign in with your seller password.' });
      return;
    }

    const hash = hashSellerPassword(password);
    db.prepare('UPDATE users SET seller_password_hash = ? WHERE id = ?').run(hash, uid);
    const sellerToken = jwt.sign({ sellerId: uid, scope: 'coin_seller' }, JWT_SECRET, { expiresIn: '6h' });
    res.json({ ok: true, sellerToken });
  });

  app.post('/api/seller/login', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const password = String(req.body?.password || '');
    const row = db
      .prepare('SELECT coin_seller_badge, seller_frozen, seller_password_hash FROM users WHERE id = ?')
      .get(uid) as { coin_seller_badge?: number; seller_frozen?: number; seller_password_hash?: string } | undefined;
    if (!row || Number(row.coin_seller_badge || 0) !== 1) {
      res.status(403).json({ error: 'Coin Seller access is not active on this account' });
      return;
    }
    if (Number(row.seller_frozen || 0) === 1) {
      res.status(403).json({ error: 'Your Coin Seller access is frozen by Admin' });
      return;
    }
    const storedHash = String(row.seller_password_hash || '').trim();
    if (!storedHash) {
      res.status(400).json({ error: 'Seller password is not set yet. Set your Seller Password first.' });
      return;
    }
    if (!verifySellerPassword(password, storedHash)) {
      res.status(401).json({ error: 'Incorrect Coin Seller password' });
      return;
    }
    const sellerToken = jwt.sign({ sellerId: uid, scope: 'coin_seller' }, JWT_SECRET, { expiresIn: '6h' });
    res.json({ ok: true, sellerToken });
  });

  const requireSellerToken: express.RequestHandler = (req, res, next) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const tokenHeader = req.headers['x-seller-token'];
    const rawToken = typeof tokenHeader === 'string' ? tokenHeader.trim() : '';
    if (!rawToken) {
      res.status(401).json({
        error: 'Seller authentication required. Please enter your Seller Password.',
        errorCode: 'SELLER_SESSION_EXPIRED',
      });
      return;
    }
    try {
      const decoded = jwt.verify(rawToken, JWT_SECRET) as { sellerId?: string; scope?: string };
      if (!decoded || decoded.scope !== 'coin_seller' || decoded.sellerId !== uid) {
        res.status(401).json({
          error: 'Invalid seller session. Please log in again.',
          errorCode: 'SELLER_SESSION_EXPIRED',
        });
        return;
      }
    } catch {
      res.status(401).json({
        error: 'Seller session expired. Please log in again.',
        errorCode: 'SELLER_SESSION_EXPIRED',
      });
      return;
    }
    const sellerRow = db
      .prepare('SELECT coin_seller_badge, seller_frozen FROM users WHERE id = ?')
      .get(uid) as { coin_seller_badge?: number; seller_frozen?: number } | undefined;
    if (!sellerRow || Number(sellerRow.coin_seller_badge || 0) !== 1) {
      res.status(403).json({ error: 'Coin Seller status was revoked by Admin' });
      return;
    }
    if (Number(sellerRow.seller_frozen || 0) === 1) {
      res.status(403).json({ error: 'Coin Seller access is frozen by Admin' });
      return;
    }
    next();
  };

  app.post('/api/seller/change-password', requireAuth, requireSellerToken, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 6 || newPassword.length > 64) {
      res.status(400).json({ error: 'New seller password must be 6 to 64 characters' });
      return;
    }
    const row = db
      .prepare('SELECT seller_password_hash FROM users WHERE id = ?')
      .get(uid) as { seller_password_hash?: string } | undefined;
    if (!row || !verifySellerPassword(currentPassword, String(row.seller_password_hash || ''))) {
      res.status(401).json({ error: 'Current seller password is incorrect' });
      return;
    }
    db.prepare('UPDATE users SET seller_password_hash = ? WHERE id = ?').run(hashSellerPassword(newPassword), uid);
    res.json({ ok: true });
  });

  app.patch('/api/seller/profile', requireAuth, requireSellerToken, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const rawWa = String(req.body?.whatsappNumber || '').trim();
    const cleanedWa = rawWa.replace(/[^\d+\-\s]/g, '').trim().slice(0, 24);
    const digitsOnly = cleanedWa.replace(/\D/g, '');
    if (!cleanedWa || digitsOnly.length < 7 || digitsOnly.length > 16) {
      res.status(400).json({ error: 'Enter a valid WhatsApp number (7 to 16 digits, e.g. +923001234567)' });
      return;
    }
    db.prepare('UPDATE users SET seller_whatsapp = ? WHERE id = ?').run(cleanedWa, uid);
    broadcastAll('sellers:updated', { reason: 'profile_updated', sellerId: uid });
    const updatedUser = getUserSafe(uid);
    if (updatedUser) {
      sendToUser(uid, 'wallet:updated', { user: updatedUser });
    }
    res.json({ ok: true, whatsappNumber: cleanedWa });
  });

  app.patch('/api/seller/balance-visibility', requireAuth, requireSellerToken, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const hideBalance = Boolean(req.body?.hideBalance);
    db.prepare('UPDATE users SET seller_hide_balance = ? WHERE id = ?').run(hideBalance ? 1 : 0, uid);
    broadcastAll('sellers:updated', { reason: 'visibility_updated', sellerId: uid });
    const updatedUser = getUserSafe(uid);
    if (updatedUser) {
      sendToUser(uid, 'wallet:updated', { user: updatedUser });
    }
    res.json({ ok: true, hideBalance, user: updatedUser });
  });

  app.get('/api/seller/lookup-receiver', requireAuth, requireSellerToken, (req, res) => {
    const query = String(req.query.uid || '').trim();
    if (!query) {
      res.status(400).json({ error: 'Enter a User ID number' });
      return;
    }
    const userRow = db
      .prepare(
        `SELECT id, unique_uid, username, avatar_url, country, svip_level, user_level, is_banned
         FROM users
         WHERE (unique_uid = ? OR id = ?)
           AND id NOT IN (${HIDDEN_DEMO_USER_IDS.map(() => '?').join(',')}, 'u_support', 'u_rumi_official')
         LIMIT 1`
      )
      .get(query, query, ...HIDDEN_DEMO_USER_IDS) as Record<string, unknown> | undefined;

    if (!userRow) {
      res.status(404).json({ error: `No user found with ID "${query}"` });
      return;
    }
    res.json({
      user: {
        id: String(userRow.id),
        uniqueUid: String(userRow.unique_uid),
        username: String(userRow.username),
        avatarUrl: String(userRow.avatar_url || ''),
        country: String(userRow.country || 'Pakistan'),
        svipLevel: Number(userRow.svip_level || 0),
        userLevel: Number(userRow.user_level || 1),
      },
    });
  });

  app.post('/api/seller/transfer', requireAuth, requireSellerToken, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const sellerId = String(authUser.id);
    const receiverUid = String(req.body?.receiverUid || '').trim();
    const amount = Math.trunc(Number(req.body?.amount || 0));
    const note = String(req.body?.note || '').trim().slice(0, 120);

    if (!receiverUid) {
      res.status(400).json({ error: 'Receiver User ID is required' });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 500_000_000) {
      res.status(400).json({ error: 'Enter a valid coin amount greater than 0' });
      return;
    }

    const receiver = db
      .prepare(
        `SELECT id, unique_uid, username, avatar_url, is_banned
         FROM users
         WHERE (unique_uid = ? OR id = ?)
           AND id NOT IN (${HIDDEN_DEMO_USER_IDS.map(() => '?').join(',')}, 'u_support', 'u_rumi_official')
         LIMIT 1`
      )
      .get(receiverUid, receiverUid, ...HIDDEN_DEMO_USER_IDS) as
      | { id: string; unique_uid: string; username: string; avatar_url: string; is_banned: number }
      | undefined;

    if (!receiver) {
      res.status(404).json({ error: `No user found with User ID "${receiverUid}"` });
      return;
    }
    if (Number(receiver.is_banned || 0) === 1) {
      res.status(400).json({ error: 'Cannot transfer coins to a blocked User ID' });
      return;
    }

    const txId = `STX-${Date.now()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const result = db.transaction(() => {
      const sellerFresh = db
        .prepare(
          'SELECT id, unique_uid, username, coin_seller_badge, seller_frozen, seller_coins, seller_orders_3d FROM users WHERE id = ?'
        )
        .get(sellerId) as
        | {
            id: string;
            unique_uid: string;
            username: string;
            coin_seller_badge: number;
            seller_frozen: number;
            seller_coins: number;
            seller_orders_3d: number;
          }
        | undefined;

      if (!sellerFresh || Number(sellerFresh.coin_seller_badge || 0) !== 1 || Number(sellerFresh.seller_frozen || 0) === 1) {
        return { error: 'Coin Seller access is inactive or frozen', status: 403 as const };
      }

      const beforeBal = Number(sellerFresh.seller_coins || 0);
      if (beforeBal < amount) {
        return { error: `Insufficient Seller Coin Balance (Available: ${beforeBal.toLocaleString()} coins)`, status: 400 as const };
      }

      const deductRes = db
        .prepare(
          'UPDATE users SET seller_coins = seller_coins - ?, seller_orders_3d = COALESCE(seller_orders_3d, 0) + 1 WHERE id = ? AND seller_coins >= ?'
        )
        .run(amount, sellerId, amount);

      if (deductRes.changes !== 1) {
        return { error: 'Insufficient Seller Coin Balance', status: 400 as const };
      }

      const afterBal = beforeBal - amount;
      const svipPointsAdded = Math.floor(amount / 100);
      const recvFresh = db
        .prepare('SELECT svip_points, svip_level, name_color FROM users WHERE id = ?')
        .get(receiver.id) as { svip_points: number; svip_level: number; name_color: string } | undefined;
      const prevSvip = Number(recvFresh?.svip_level || 0);
      const nextPts = Number(recvFresh?.svip_points || 0) + svipPointsAdded;
      const nextSvip = Math.max(prevSvip, calculateSvipLevelFromPoints(nextPts));
      const nextColor =
        nextSvip >= 1 && (!recvFresh?.name_color || recvFresh.name_color === '')
          ? 'gold'
          : String(recvFresh?.name_color || '');

      db.prepare('UPDATE users SET coins = coins + ?, svip_points = ?, svip_level = ?, name_color = ? WHERE id = ?').run(
        amount,
        nextPts,
        nextSvip,
        nextColor,
        receiver.id
      );

      db.prepare(
        `INSERT INTO coin_seller_transactions
         (id, seller_id, seller_uid, seller_name, receiver_id, receiver_uid, receiver_name, coins_amount, seller_balance_before, seller_balance_after, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        txId,
        sellerId,
        sellerFresh.unique_uid,
        sellerFresh.username,
        receiver.id,
        receiver.unique_uid,
        receiver.username,
        amount,
        beforeBal,
        afterBal,
        note || 'Offline Coin Seller Transfer'
      );

      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        receiver.id,
        'recharge',
        'coins',
        amount,
        `Offline Coin Seller Recharge from ${sellerFresh.username} (ID: ${sellerFresh.unique_uid}) · +${svipPointsAdded.toLocaleString()} SVIP Pts · ${txId}`
      );

      return {
        ok: true as const,
        sellerCoinsRemaining: afterBal,
        orders3d: Number(sellerFresh.seller_orders_3d || 0) + 1,
        svipPointsAdded,
        svipNewlyUnlocked: prevSvip < 1 && nextSvip >= 1,
        svipIncreased: nextSvip > prevSvip,
        nextSvip,
        txRecord: {
          id: txId,
          sellerId,
          sellerUid: sellerFresh.unique_uid,
          sellerName: sellerFresh.username,
          receiverId: receiver.id,
          receiverUid: receiver.unique_uid,
          receiverName: receiver.username,
          receiverAvatar: receiver.avatar_url || '',
          coinsAmount: amount,
          sellerBalanceBefore: beforeBal,
          sellerBalanceAfter: afterBal,
          note: note || 'Offline Coin Seller Transfer',
          createdAt: new Date().toISOString(),
        },
      };
    })();

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    if (result.svipIncreased) {
      syncUserSvipFrame(receiver.id, result.nextSvip);
      broadcastUserFrameUpdate(receiver.id);
      createAndPushNotification(
        receiver.id,
        'svip',
        result.svipNewlyUnlocked ? 'SVIP Unlocked!' : `SVIP Upgraded to SVIP ${result.nextSvip}!`,
        `Your Coin Seller recharge granted +${result.svipPointsAdded.toLocaleString()} SVIP Points and unlocked SVIP ${result.nextSvip} benefits & frame!`
      );
    }

    const receiverSafe = getUserSafe(receiver.id);
    if (receiverSafe) {
      sendToUser(receiver.id, 'wallet:updated', { user: receiverSafe });
    }
    const sellerDisplayName = result.txRecord.sellerName;
    const sellerDisplayUid = result.txRecord.sellerUid;
    sendOfficialRumiStarInboxMessage(
      receiver.id,
      `RUMI STAR Recharge Receipt 🪙: +${amount.toLocaleString()} Coins (+${result.svipPointsAdded.toLocaleString()} SVIP Pts) have been added to your account by Official Coin Seller ${sellerDisplayName} (Seller ID: ${sellerDisplayUid}). Receipt Ref: ${txId}`,
      'Coins Received from RUMI STAR Seller',
      'recharge'
    );
    const sellerSafe = getUserSafe(sellerId);
    if (sellerSafe) {
      sendToUser(sellerId, 'wallet:updated', { user: sellerSafe });
    }
    broadcastAll('sellers:updated', { reason: 'transfer', sellerId });

    res.json({
      ok: true,
      transaction: result.txRecord,
      sellerCoinsRemaining: result.sellerCoinsRemaining,
      orders3d: result.orders3d,
    });
  });

  app.post('/api/wallet/create-order', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const {
      packageId,
      provider = 'jazzcash',
      txReference = '',
      accountInfo = '',
    } = req.body || {};
    const pack = db.prepare('SELECT * FROM coin_packages WHERE id = ? AND is_active = 1').get(String(packageId || '')) as
      | { id: string; name: string; coins_amount: number; price_usd: number; price_pkr: number }
      | undefined;

    if (!pack) {
      res.status(404).json({ error: 'Coin package not found' });
      return;
    }

    const cleanProvider = ['stripe', 'jazzcash', 'easypaisa', 'sadapay', 'bank', 'sandbox'].includes(String(provider))
      ? String(provider)
      : 'jazzcash';
    const orderId = `ord_${crypto.randomUUID().slice(0, 12)}`;
    const amountDisplay = ['jazzcash', 'easypaisa', 'sadapay', 'bank'].includes(cleanProvider)
      ? `Rs. ${pack.price_pkr.toLocaleString()}`
      : `$${pack.price_usd.toFixed(2)}`;

    const sig = crypto
      .createHmac('sha256', ORDER_HMAC_SECRET)
      .update(`${orderId}:${uid}:${pack.coins_amount}:${cleanProvider}`)
      .digest('hex');

    const cleanRef = String(txReference || '').trim().slice(0, 64);
    const cleanAcc = String(accountInfo || '').trim().slice(0, 80);

    db.prepare(
      `INSERT INTO payment_orders (id, user_id, package_id, coins_amount, amount_display, provider, status, verification_signature, tx_reference, account_info)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
    ).run(orderId, uid, pack.id, pack.coins_amount, amountDisplay, cleanProvider, sig, cleanRef, cleanAcc);

    broadcastAll('admin:order_created', {
      id: orderId,
      username: authUser.username,
      coinsAmount: pack.coins_amount,
      provider: cleanProvider,
    });

    res.status(201).json({
      order: {
        id: orderId,
        packageName: pack.name,
        coinsAmount: pack.coins_amount,
        amountDisplay,
        provider: cleanProvider,
        txReference: cleanRef,
        accountInfo: cleanAcc,
        status: 'pending',
        verificationSignature: sig,
        requiresLiveGatewayKeys:
          (cleanProvider === 'stripe' && !process.env.STRIPE_SECRET_KEY) ||
          (cleanProvider === 'jazzcash' && !process.env.JAZZCASH_MERCHANT_ID) ||
          (cleanProvider === 'easypaisa' && !process.env.EASYPAISA_STORE_ID),
      },
    });
  });

  app.post('/api/wallet/verify-order', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const { orderId, verificationSignature } = req.body || {};

    const order = db
      .prepare('SELECT * FROM payment_orders WHERE id = ? AND user_id = ?')
      .get(String(orderId || ''), uid) as
      | {
          id: string;
          user_id: string;
          coins_amount: number;
          amount_display: string;
          provider: string;
          status: string;
          verification_signature: string;
        }
      | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    if (order.status === 'verified') {
      res.status(409).json({ error: 'Order already verified and credited' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', ORDER_HMAC_SECRET)
      .update(`${order.id}:${uid}:${order.coins_amount}:${order.provider}`)
      .digest('hex');

    if (verificationSignature !== expectedSig || order.verification_signature !== expectedSig) {
      res.status(403).json({ error: 'Invalid payment verification signature' });
      return;
    }

    const svipPointsAdded = Math.floor(order.coins_amount / 100);

    const txResult = db.transaction(() => {
      const fresh = db.prepare('SELECT svip_points, svip_level, name_color FROM users WHERE id = ?').get(uid) as {
        svip_points: number;
        svip_level: number;
        name_color: string;
      };
      const prevSvipLevel = Number(fresh?.svip_level || 0);
      const nextSvipPoints = Number(fresh?.svip_points || 0) + svipPointsAdded;
      const pointsUnlockedLevel = calculateSvipLevelFromPoints(nextSvipPoints);
      const nextSvipLevel = Math.max(prevSvipLevel, pointsUnlockedLevel);
      const nextNameColor =
        nextSvipLevel >= 1 && (!fresh?.name_color || fresh.name_color === '')
          ? 'gold'
          : String(fresh?.name_color || '');

      db.prepare("UPDATE payment_orders SET status = 'verified' WHERE id = ?").run(order.id);
      db.prepare(
        'UPDATE users SET coins = coins + ?, svip_points = ?, svip_level = ?, name_color = ? WHERE id = ?'
      ).run(order.coins_amount, nextSvipPoints, nextSvipLevel, nextNameColor, uid);
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'recharge',
        'coins',
        order.coins_amount,
        `Verified Recharge (${order.provider.toUpperCase()} · ${order.amount_display}) · +${svipPointsAdded.toLocaleString()} SVIP Pts`
      );
      return {
        svipNewlyUnlocked: prevSvipLevel < 1 && nextSvipLevel >= 1,
        svipIncreased: nextSvipLevel > prevSvipLevel,
        unlockedSvipLevel: nextSvipLevel,
      };
    })();

    if (txResult.svipIncreased) {
      syncUserSvipFrame(uid, txResult.unlockedSvipLevel);
      broadcastUserFrameUpdate(uid);
    }

    if (txResult.svipNewlyUnlocked) {
      createAndPushNotification(
        uid,
        'svip',
        'SVIP Unlocked!',
        `Congratulations! You reached 400,000+ SVIP Points and unlocked SVIP ${txResult.unlockedSvipLevel} Profile Card, Premium Frame, Entry Coloring & Custom Colored Name.`
      );
    }

    const rechargeDelivery = deliverEligibleRechargeRewardsForUser(uid);
    if (rechargeDelivery.newlyDeliveredTiers.length > 0) {
      broadcastUserFrameUpdate(uid);
      createAndPushNotification(
        uid,
        'event_reward',
        'Recharge Event Milestone Unlocked!',
        `Verified recharge automatically delivered rewards for ${rechargeDelivery.newlyDeliveredTiers.join(', ')}!`
      );
    }

    res.json({
      user: getUserSafe(uid),
      verifiedOrderId: order.id,
      svipPointsAdded,
      svipNewlyUnlocked: txResult.svipNewlyUnlocked,
      unlockedSvipLevel: txResult.unlockedSvipLevel,
      rechargeNewlyDelivered: rechargeDelivery.newlyDeliveredTiers,
    });
  });

  app.post('/api/wallet/exchange', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const exchangeAll = Boolean(req.body?.all);
    const diamondsRequested = Math.floor(Number(req.body?.diamonds || 0));
    if (!exchangeAll && (!Number.isFinite(diamondsRequested) || diamondsRequested < 3)) {
      res.status(400).json({ error: 'Minimum exchange is 3 Diamonds (3 Diamonds = 1 Coin)' });
      return;
    }

    const result = db.transaction(() => {
      const fresh = db.prepare('SELECT diamonds FROM users WHERE id = ?').get(uid) as { diamonds: number };
      const available = Math.floor(Number(fresh?.diamonds || 0));
      const targetDiamonds = exchangeAll ? available : diamondsRequested;
      if (!fresh || available < 3 || targetDiamonds < 3) {
        return { error: 'Minimum exchange is 3 Diamonds (3 Diamonds = 1 Coin)' };
      }
      const coinsEarned = Math.floor(targetDiamonds / 3);
      const diamondsUsed = coinsEarned * 3;
      if (available < diamondsUsed) {
        return { error: 'Insufficient diamonds balance' };
      }
      db.prepare('UPDATE users SET diamonds = diamonds - ?, coins = coins + ? WHERE id = ?').run(
        diamondsUsed,
        coinsEarned,
        uid
      );
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'exchange',
        'coins',
        coinsEarned,
        `Converted ${diamondsUsed.toLocaleString()} Diamonds to ${coinsEarned.toLocaleString()} Coins (3:1)`
      );
      return { coinsEarned, diamondsUsed };
    })();

    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: getUserSafe(uid), coinsEarned: result.coinsEarned, diamondsUsed: result.diamondsUsed });
  });

  // ---------------- CUSTOM USER GIFT CREATION (10,000,000 Coins or Active 30-Day Privilege, Active 60 Days) ----------------
  app.post('/api/gifts/custom', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const customCfg = getCustomGiftConfig();
    const hasActivePrivilege = Number(authUser.customGiftPrivilegeUntil || 0) > Date.now();
    const CUSTOM_GIFT_CREATION_FEE = hasActivePrivilege ? 0 : customCfg.creationCostCoins;
    const rawName = String(req.body?.name || '').trim().replace(/[<>]/g, '').slice(0, 28);
    const mediaType = req.body?.mediaType === 'video' ? 'video' : 'image';
    const dataUrl = String(req.body?.dataUrl || '').trim();
    const durationSeconds = Number(req.body?.durationSeconds || 0);
    const rawSendPrice = Math.trunc(Number(req.body?.sendPrice || 500_000));
    const sendPrice = Math.max(50_000, Math.min(10_000_000, Number.isFinite(rawSendPrice) ? rawSendPrice : 500_000));

    if (rawName.length < 2) {
      res.status(400).json({ error: 'Gift name must be 2 to 28 characters' });
      return;
    }

    let ext = '';
    let base64Body = '';
    if (mediaType === 'video') {
      const m = /^data:video\/(mp4|webm|quicktime|x-m4v);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
      if (!m) {
        res.status(400).json({ error: 'Upload a valid MP4 or WebM video with sound' });
        return;
      }
      if (Number.isFinite(durationSeconds) && durationSeconds > 8.5) {
        res.status(400).json({ error: 'Custom gift video must be 8 seconds or shorter' });
        return;
      }
      const rawExt = m[1].toLowerCase();
      ext = rawExt === 'quicktime' || rawExt === 'x-m4v' ? 'mp4' : rawExt;
      base64Body = m[2];
    } else {
      const m = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
      if (!m) {
        res.status(400).json({ error: 'Upload a valid PNG, JPG, WebP, or GIF image' });
        return;
      }
      ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
      base64Body = m[2];
    }

    const buf = Buffer.from(base64Body, 'base64');
    if (buf.byteLength === 0 || buf.byteLength > 14 * 1024 * 1024) {
      res.status(400).json({ error: 'Custom gift file must be smaller than 14MB' });
      return;
    }

    const filename = `cg_${uid}_${Date.now()}_${crypto.randomUUID().slice(0, 6)}.${ext}`;
    const destPath = path.resolve(customGiftUploadsDir, filename);
    if (!destPath.startsWith(customGiftUploadsDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path' });
      return;
    }

    try {
      fs.writeFileSync(destPath, buf);
      if (mediaType === 'video') {
        try {
          const out = execFileSync(
            'ffprobe',
            ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', destPath],
            { timeout: 5000 }
          )
            .toString()
            .trim();
          const probedDuration = parseFloat(out);
          if (Number.isFinite(probedDuration) && probedDuration > 8.6) {
            fs.unlinkSync(destPath);
            res.status(400).json({ error: `Video is ${probedDuration.toFixed(1)}s. Maximum allowed is 8 seconds.` });
            return;
          }
        } catch {
          // ffprobe unavailable or non-standard header — rely on validated client duration check
        }
      }
    } catch {
      res.status(500).json({ error: 'Failed to save custom gift file' });
      return;
    }

    const publicUrl = `/uploads/custom_gifts/${filename}`;
    const giftId = `g_cust_${crypto.randomUUID().slice(0, 10)}`;
    const activeExpiresAt = new Date(Date.now() + customCfg.activeDurationDays * 86_400_000).toISOString();

    const tx = db.transaction(() => {
      if (CUSTOM_GIFT_CREATION_FEE > 0) {
        const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number } | undefined;
        if (!fresh || fresh.coins < CUSTOM_GIFT_CREATION_FEE) {
          return { error: `Creating a custom gift costs ${CUSTOM_GIFT_CREATION_FEE.toLocaleString()} Coins` };
        }
        const upd = db
          .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?')
          .run(CUSTOM_GIFT_CREATION_FEE, uid, CUSTOM_GIFT_CREATION_FEE);
        if (!upd || upd.changes === 0) {
          return { error: 'Insufficient coins balance' };
        }
        db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
          `tx_${crypto.randomUUID()}`,
          uid,
          'custom_gift_create',
          'coins',
          -CUSTOM_GIFT_CREATION_FEE,
          `Created Custom Gift "${rawName}" (Active ${customCfg.activeDurationDays} Days)`
        );
      }
      db.prepare(
        `INSERT INTO gifts_catalog (id, name, icon, coin_price, diamond_reward, exp_reward, animation_type, category, sort_order, is_active, video_url, is_lucky, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Customized', 1, 1, ?, 0, ?)`
      ).run(
        giftId,
        rawName,
        publicUrl,
        sendPrice,
        Math.max(1, Math.floor(sendPrice / 2)),
        sendPrice,
        mediaType === 'video' ? 'video' : 'firework',
        mediaType === 'video' ? publicUrl : '',
        activeExpiresAt
      );
      return { ok: true };
    })();

    if ('error' in tx) {
      try {
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      } catch {
        // ignore cleanup
      }
      res.status(400).json({ error: tx.error });
      return;
    }

    const gift = db.prepare('SELECT * FROM gifts_catalog WHERE id = ?').get(giftId);
    broadcastAll('gifts:updated', { reason: 'custom_gift_created', giftId });
    res.status(201).json({ gift, user: getUserSafe(uid), feePaid: CUSTOM_GIFT_CREATION_FEE, expiresAt: activeExpiresAt });
  });

  app.post('/api/gifts/send', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const senderId = String(authUser.id);
    const {
      roomId,
      receiverId,
      sendToAllMics = false,
      comboCount = 1,
      giftId,
      pkSide = 'A',
      quantity = 1,
    } = req.body || {};
    const qty = Math.min(99999, Math.max(1, Math.trunc(Number(quantity || 1))));
    const safeComboCount = Math.min(99999, Math.max(1, Math.trunc(Number(comboCount || 1))));
    const isAllMics = Boolean(sendToAllMics);

    const gift = db.prepare('SELECT * FROM gifts_catalog WHERE id = ? AND is_active = 1').get(String(giftId || '')) as
      | {
          id: string;
          name: string;
          icon: string;
          coin_price: number;
          diamond_reward: number;
          exp_reward: number;
          animation_type: string;
          category?: string;
          video_url?: string;
          is_lucky?: number;
        }
      | undefined;

    if (!gift) {
      res.status(404).json({ error: 'Gift not found' });
      return;
    }

    const room = db
      .prepare('SELECT id, title, owner_id, pk_active, gift_permission FROM rooms WHERE id = ?')
      .get(String(roomId || '')) as
      | { id: string; title: string; owner_id: string; pk_active: number; gift_permission?: string }
      | undefined;
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const giftPerm = String(room.gift_permission || 'anyone');
    if (giftPerm === 'off' && authUser.role !== 'admin' && String(room.owner_id) !== senderId) {
      res.status(403).json({ error: 'Gifting is currently disabled in this room by the host' });
      return;
    }
    if (giftPerm === 'seated' && authUser.role !== 'admin' && String(room.owner_id) !== senderId) {
      const senderRole = getRoomUserRole(room.id, senderId);
      const onSeat = db
        .prepare('SELECT seat_number FROM room_seats WHERE room_id = ? AND user_id = ?')
        .get(room.id, senderId);
      if (!onSeat && senderRole !== 'admin' && senderRole !== 'owner') {
        res.status(403).json({ error: 'Only seated speakers can send gifts in this room' });
        return;
      }
    }

    // Resolve recipient list (either ALL seated mic users or a single target user)
    let recipients: NonNullable<ReturnType<typeof getUserSafe>>[] = [];
    if (isAllMics) {
      const seatedRows = db
        .prepare(
          `SELECT DISTINCT user_id FROM room_seats
           WHERE room_id = ? AND user_id IS NOT NULL AND user_id NOT IN ('u_support', 'u_admin')`
        )
        .all(room.id) as { user_id: string }[];
      const resolvedSeated = seatedRows
        .map((r) => getUserSafe(String(r.user_id)))
        .filter((u): u is NonNullable<ReturnType<typeof getUserSafe>> => Boolean(u));
      if (resolvedSeated.length === 0) {
        res.status(400).json({ error: 'No users are currently on mic in this room.' });
        return;
      }
      recipients = resolvedSeated;
    } else {
      const targetId = String(receiverId || room.owner_id);
      const targetUser = getUserSafe(targetId);
      if (!targetUser) {
        res.status(404).json({ error: 'Recipient user not found' });
        return;
      }
      recipients = [targetUser];
    }

    const recipientCount = recipients.length;
    const primaryTarget = recipients[0];
    const perRecipientCost = gift.coin_price * qty;
    const perRecipientDiamonds = gift.diamond_reward * qty;
    const totalCost = perRecipientCost * recipientCount;
    const totalExp = totalCost; // 1 Coin Gifted = 1 ID EXP (Gifting only)
    const jarBonus = Math.max(1, Math.floor(totalCost * 0.05));
    const isLuckyGift = String(gift.category || '').toLowerCase() === 'lucky' || Number(gift.is_lucky || 0) === 1;

    // Server-authoritative Lucky Gift Backup Multiplier (balanced payout): 0x, 1x, 2x, 5x, or 10x
    let luckyMultiplier = 0;
    if (isLuckyGift) {
      const roll = Math.random();
      if (roll < 0.56) luckyMultiplier = 0;
      else if (roll < 0.82) luckyMultiplier = 1;
      else if (roll < 0.93) luckyMultiplier = 2;
      else if (roll < 0.98) luckyMultiplier = 5;
      else luckyMultiplier = 10;
    }
    const luckyBackupCoins = luckyMultiplier > 0 ? totalCost * luckyMultiplier : 0;

    const receiverDisplayName = isAllMics
      ? `All Mics (${recipientCount})`
      : String(primaryTarget.username);
    const comboSuffix = safeComboCount > 1 ? ` [COMBO x${safeComboCount}]` : '';

    const txResult = db.transaction(() => {
      const senderFresh = db
        .prepare('SELECT username, avatar_url, coins, exp, user_level, family_id FROM users WHERE id = ?')
        .get(senderId) as {
        username: string;
        avatar_url: string;
        coins: number;
        exp: number;
        user_level: number;
        family_id?: string;
      };
      if (!senderFresh || senderFresh.coins < totalCost) {
        return { error: 'Insufficient coins balance. Recharge in Wallet.' };
      }

      const prevLevel = Number(senderFresh.user_level ?? 0);
      const newExp = senderFresh.exp + totalExp;
      const newLevel = calculateUserLevel(newExp);
      const netSenderCoinDelta = -totalCost + luckyBackupCoins;

      db.prepare('UPDATE users SET coins = coins + ?, exp = ?, user_level = ? WHERE id = ?').run(
        netSenderCoinDelta,
        newExp,
        newLevel,
        senderId
      );

      if (senderFresh.family_id) {
        const famRow = db
          .prepare('SELECT id, exp FROM families WHERE id = ?')
          .get(senderFresh.family_id) as { id: string; exp: number } | undefined;
        if (famRow) {
          const nextFamExp = Number(famRow.exp || 0) + totalCost;
          const nextFamLevel = calculateFamilyLevel(nextFamExp);
          db.prepare(
            'UPDATE families SET exp = ?, level = ?, weekly_coins = COALESCE(weekly_coins, 0) + ? WHERE id = ?'
          ).run(nextFamExp, nextFamLevel, totalCost, famRow.id);
        }
      }

      let primaryGiftHistoryId = '';
      for (const rec of recipients) {
        const recId = String(rec.id);
        db.prepare('UPDATE users SET diamonds = diamonds + ?, popularity = popularity + ? WHERE id = ?').run(
          perRecipientDiamonds,
          perRecipientCost,
          recId
        );

        // Boost CP / Friend bond if active between sender & receiver
        db.prepare(
          `UPDATE cp_relations
           SET exp = exp + ?, level = MIN(6, MAX(level, 1 + CAST((exp + ?) / 100000 AS INTEGER)))
           WHERE status = 'accepted' AND ((user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?))`
        ).run(perRecipientCost, perRecipientCost, senderId, recId, recId, senderId);

        const ghId = `gh_${crypto.randomUUID()}`;
        if (!primaryGiftHistoryId) primaryGiftHistoryId = ghId;
        db.prepare(
          `INSERT INTO gift_history (id, sender_id, receiver_id, room_id, gift_id, gift_name, gift_icon, coins_spent, diamonds_earned)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          ghId,
          senderId,
          recId,
          room.id,
          gift.id,
          qty > 1 ? `${gift.name} x${qty}` : gift.name,
          gift.icon,
          perRecipientCost,
          perRecipientDiamonds
        );

        db.prepare(
          'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(
          `tx_${crypto.randomUUID()}`,
          recId,
          'gift_received',
          'diamonds',
          perRecipientDiamonds,
          `Received ${gift.name} x${qty} from ${String(authUser.username)}${isAllMics ? ' (All Mics)' : ''}`
        );
      }

      db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarBonus, room.id);

      if (room.pk_active) {
        if (pkSide === 'B') {
          db.prepare('UPDATE rooms SET pk_score_b = pk_score_b + ? WHERE id = ?').run(totalCost, room.id);
        } else {
          db.prepare('UPDATE rooms SET pk_score_a = pk_score_a + ? WHERE id = ?').run(totalCost, room.id);
        }
      }

      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        senderId,
        'gift_sent',
        'coins',
        -totalCost,
        `Sent ${gift.name} x${qty} to ${receiverDisplayName}${comboSuffix}`
      );

      if (luckyBackupCoins > 0) {
        db.prepare(
          'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(
          `tx_${crypto.randomUUID()}`,
          senderId,
          'lucky_gift_backup',
          'coins',
          luckyBackupCoins,
          `Lucky Gift ${luckyMultiplier}x Backup Reward (${gift.name} x${qty})`
        );
      }

      const chatId = `rm_${crypto.randomUUID()}`;
      const giftMsg =
        luckyMultiplier > 0
          ? `Sent ${gift.name} x${qty} to ${receiverDisplayName}${comboSuffix} — Lucky ${luckyMultiplier}x Backup (+${luckyBackupCoins.toLocaleString()} Coins)!`
          : `Sent ${gift.name} x${qty} to ${receiverDisplayName}${comboSuffix}`;
      db.prepare(
        'INSERT INTO room_messages (id, room_id, user_id, message, type, gift_icon) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(chatId, room.id, senderId, giftMsg, 'gift', gift.icon);

      incrementUserTask(senderId, 'send_gift', 1);

      let rocketSettlement: ReturnType<typeof processRocketGiftInTransaction> | null = null;
      try {
        rocketSettlement = processRocketGiftInTransaction({
          roomId: String(room.id),
          roomTitle: String(room.title),
          senderId,
          senderUsername: String(senderFresh.username || authUser.username || 'User'),
          senderAvatarUrl: String(senderFresh.avatar_url || ''),
          giftHistoryId: primaryGiftHistoryId,
          coinsSpent: totalCost,
        });
      } catch (rocketErr) {
        console.warn('[Rocket] Non-fatal gift settlement error (gift still succeeded):', rocketErr);
      }

      return {
        chatId,
        previousLevel: prevLevel,
        newLevel,
        leveledUp: newLevel > prevLevel,
        rocketSettlement,
      };
    })();

    if ('error' in txResult) {
      res.status(400).json({ error: txResult.error });
      return;
    }

    const updatedSender = getUserSafe(senderId)!;
    const snap = getRoomSnapshot(room.id);

    broadcastToRoom(room.id, 'room:gift', {
      id: txResult.chatId,
      roomId: room.id,
      senderId,
      senderName: updatedSender.username,
      senderAvatar: updatedSender.avatarUrl,
      senderSvipLevel: updatedSender.svipLevel,
      senderEquippedFrame: updatedSender.frameEquipped ? updatedSender.equippedFrame : '',
      senderFrameEquipped: Boolean(updatedSender.frameEquipped),
      receiverId: isAllMics ? '__ALL_MICS__' : String(primaryTarget.id),
      receiverName: receiverDisplayName,
      receiverAvatar: primaryTarget.avatarUrl,
      receiverSvipLevel: isAllMics ? 0 : primaryTarget.svipLevel,
      receiverEquippedFrame: !isAllMics && primaryTarget.frameEquipped ? primaryTarget.equippedFrame : '',
      receiverFrameEquipped: !isAllMics && Boolean(primaryTarget.frameEquipped),
      quantity: qty,
      comboCount: safeComboCount,
      allMics: isAllMics,
      recipientCount,
      gift,
      isLucky: isLuckyGift,
      luckyMultiplier,
      luckyBackupCoins,
      leveledUp: txResult.leveledUp,
      newLevel: txResult.newLevel,
    });

    // Global Gift Broadcast across the entire platform for high-value gifts (>= 1,000 Coins)
    if (totalCost >= 1000) {
      broadcastAll('gift:global_broadcast', {
        kind: isLuckyGift ? 'lucky_gift' : 'gift',
        id: txResult.chatId,
        roomId: String(room.id),
        roomTitle: String(room.title),
        senderId,
        senderUid: String(updatedSender.uniqueUid || ''),
        senderName: String(updatedSender.username),
        senderAvatar: String(updatedSender.avatarUrl || ''),
        senderSvipLevel: Number(updatedSender.svipLevel || 0),
        senderEquippedFrame: updatedSender.frameEquipped ? String(updatedSender.equippedFrame || '') : '',
        senderFrameEquipped: Boolean(updatedSender.frameEquipped),
        receiverId: isAllMics ? '__ALL_MICS__' : String(primaryTarget.id),
        receiverName: receiverDisplayName,
        receiverAvatar: String(primaryTarget.avatarUrl || ''),
        receiverSvipLevel: isAllMics ? 0 : Number(primaryTarget.svipLevel || 0),
        receiverEquippedFrame: !isAllMics && primaryTarget.frameEquipped ? String(primaryTarget.equippedFrame || '') : '',
        receiverFrameEquipped: !isAllMics && Boolean(primaryTarget.frameEquipped),
        giftName: safeComboCount > 1 ? `${String(gift.name)} (Combo x${safeComboCount})` : String(gift.name),
        giftIcon: String(gift.icon),
        quantity: qty,
        totalCoins: totalCost,
        createdAt: new Date().toISOString(),
      });
    }

    // Synchronized 100-Energy Rocket Launch Event broadcast + Global Notification + winner wallet push
    if (txResult.rocketSettlement?.launchEvent) {
      const lev = txResult.rocketSettlement.launchEvent;
      broadcastToRoom(room.id, 'room:rocket_launch', lev);
      const roomMeta = db
        .prepare('SELECT r.title, u.username as owner_name, u.avatar_url as owner_avatar FROM rooms r JOIN users u ON u.id = r.owner_id WHERE r.id = ?')
        .get(room.id) as { title?: string; owner_name?: string; owner_avatar?: string } | undefined;
      broadcastAll('rocket:global_launch', {
        id: lev.id,
        roomId: room.id,
        roomTitle: String(roomMeta?.title || lev.roomTitle || 'Live Room'),
        ownerName: String(roomMeta?.owner_name || lev.triggerUsername || 'Host'),
        ownerAvatar: String(roomMeta?.owner_avatar || ''),
        rocketTier: Number(lev.rocketTier || 1),
        rewardPoolCoins: Number(lev.rewardPoolCoins || 0),
        triggerUsername: lev.triggerUsername,
        launchedAtMs: lev.launchedAtMs,
      });
      for (const winnerUid of txResult.rocketSettlement.rewardedUserIds) {
        const freshWinner = getUserSafe(winnerUid);
        if (freshWinner) {
          sendToUser(winnerUid, 'wallet:updated', { user: freshWinner });
        }
      }
      for (const n of txResult.rocketSettlement.notificationsToPush) {
        sendToUser(n.userId, 'notification:new', {
          id: n.id,
          type: 'rocket_reward',
          title: n.title,
          body: n.body,
        });
      }
    }

    if (snap) {
      broadcastToRoom(room.id, 'room:state', {
        ...snap,
        listenerCount: getRoomListenerCount(room.id),
      });
    }
    for (const rec of recipients) {
      const recId = String(rec.id);
      if (recId !== senderId) {
        createAndPushNotification(
          recId,
          'gift',
          'Virtual Gift Received',
          `${String(updatedSender.username)} sent you ${gift.video_url ? '🎬' : gift.icon} ${gift.name} x${qty}${isAllMics ? ' (All Mics)' : ''} (+${perRecipientDiamonds} Diamonds).`
        );
      }
    }

    res.json({
      user: updatedSender,
      room: snap,
      leveledUp: txResult.leveledUp,
      previousLevel: txResult.previousLevel,
      newLevel: txResult.newLevel,
      expEarned: totalExp,
      allMics: isAllMics,
      recipientCount,
      comboCount: safeComboCount,
      totalCost,
      isLucky: isLuckyGift,
      luckyMultiplier,
      luckyBackupCoins,
      rocketLaunch: txResult.rocketSettlement?.launchEvent || null,
    });
  });

  app.post('/api/vip/purchase', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const { packageId } = req.body || {};

    const pkg = db.prepare('SELECT * FROM vip_packages WHERE id = ? AND is_active = 1').get(String(packageId || '')) as
      | { id: string; tier_level: number; name: string; diamond_price: number }
      | undefined;

    if (!pkg) {
      res.status(404).json({ error: 'VIP package not found' });
      return;
    }

    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT diamonds, vip_level FROM users WHERE id = ?').get(uid) as {
        diamonds: number;
        vip_level: number;
      };
      if (!fresh || fresh.diamonds < pkg.diamond_price) {
        return { error: 'Insufficient diamonds for this VIP package' };
      }
      const nextVip = Math.max(fresh.vip_level, pkg.tier_level);
      db.prepare('UPDATE users SET diamonds = diamonds - ?, vip_level = ? WHERE id = ?').run(
        pkg.diamond_price,
        nextVip,
        uid
      );
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'vip_purchase',
        'diamonds',
        -pkg.diamond_price,
        `Activated ${pkg.name} (VIP ${pkg.tier_level})`
      );
      return { nextVip };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }
    res.json({ user: getUserSafe(uid) });
  });

  // ---------------- REWARDS: CHECK-IN, TASKS & ACHIEVEMENTS ----------------
  app.get('/api/rewards', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    ensureUserTasks(uid);
    const pkt = getPktDateInfo();
    const dailyMinCoins = Math.max(1000, Number(getAppSetting('daily_checkin_min', '50000')) || 50000);
    const dailyMaxCoins = Math.max(dailyMinCoins, Number(getAppSetting('daily_checkin_max', '130000')) || 130000);
    const tasks = db.prepare('SELECT * FROM user_tasks WHERE user_id = ?').all(uid) as Record<
      string,
      unknown
    >[];

    const taskMeta: Record<string, { title: string; description: string }> = {
      join_room: { title: 'Enter a Live Voice Room', description: 'Join any voice room stage or audience.' },
      send_gift: { title: 'Send a Virtual Gift', description: 'Support a room host with any gift.' },
      send_message: { title: 'Chat in a Room', description: 'Send 3 messages in live room chat.' },
      follow_creator: { title: 'Follow a Creator', description: 'Follow any host or creator profile.' },
    };

    const userLevel = Number(authUser.userLevel || 0);
    const vipLevel = Number(authUser.vipLevel || 0);
    const popularity = Number(authUser.popularity || 0);

    const achievements = [
      {
        id: 'ach_voice',
        title: 'Voice Pioneer',
        description: 'Reach Level 5 on RUMI STAR',
        unlocked: userLevel >= 5,
      },
      {
        id: 'ach_vip',
        title: 'Royal Patron',
        description: 'Activate VIP Membership Tier 3+',
        unlocked: vipLevel >= 3,
      },
      {
        id: 'ach_star',
        title: 'Popular Host',
        description: 'Earn 5,000+ Popularity Score',
        unlocked: popularity >= 5000,
      },
      {
        id: 'ach_streak',
        title: 'Dedicated Member',
        description: 'Build a 3-Day Check-In Streak',
        unlocked: Number(authUser.streakDays || 0) >= 3,
      },
    ];

    res.json({
      canCheckIn: authUser.lastCheckinDate !== pkt.todayPkt,
      streakDays: authUser.streakDays,
      dailyMinCoins,
      dailyMaxCoins,
      todayPktDate: pkt.todayPkt,
      nextResetAtMs: pkt.nextResetAtMs,
      nextResetInMs: pkt.nextResetInMs,
      tasks: tasks.map((t) => ({
        taskKey: t.task_key,
        title: taskMeta[String(t.task_key)]?.title || String(t.task_key),
        description: taskMeta[String(t.task_key)]?.description || '',
        progress: t.progress,
        target: t.target,
        rewardCoins: t.reward_coins,
        rewardExp: 0,
        claimed: Boolean(t.claimed),
      })),
      achievements,
    });
  });

  app.post('/api/rewards/checkin', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const pkt = getPktDateInfo();
    const checkinCfg = getDailyCheckinBundle().published;
    if (!checkinCfg.enabled) {
      res.status(400).json({ error: 'Daily check-in rewards are temporarily paused by Administrator' });
      return;
    }

    if (authUser.lastCheckinDate === pkt.todayPkt) {
      res.status(400).json({ error: 'Daily check-in already claimed today (resets at 00:00 PKT)' });
      return;
    }

    const nextStreak = (Number(authUser.streakDays || 0) % 7) + 1;
    const matchedDay = checkinCfg.days.find((d) => d.day === nextStreak && d.enabled);
    const dailyMinCoins = Math.max(1000, Number(getAppSetting('daily_checkin_min', String(checkinCfg.minCoins))) || checkinCfg.minCoins);
    const dailyMaxCoins = Math.max(dailyMinCoins, Number(getAppSetting('daily_checkin_max', String(checkinCfg.maxCoins))) || checkinCfg.maxCoins);
    const stepSpan = Math.max(0, dailyMaxCoins - dailyMinCoins);
    const rawRand = dailyMinCoins + Math.floor(Math.random() * (stepSpan + 1));
    const normalCoins = matchedDay
      ? matchedDay.coins
      : Math.min(dailyMaxCoins, Math.max(dailyMinCoins, Math.round(rawRand / 1000) * 1000));

    const userSvipLevel = Math.max(0, Math.min(7, Math.trunc(Number(authUser.svipLevel || 0))));
    const svipBaseMap: Record<number, number> = {
      1: 30_000,
      2: 60_000,
      3: 100_000,
      4: 160_000,
      5: 250_000,
      6: 380_000,
      7: 550_000,
    };
    const svipStepMap: Record<number, number> = {
      1: 5_000,
      2: 10_000,
      3: 15_000,
      4: 20_000,
      5: 30_000,
      6: 40_000,
      7: 50_000,
    };
    const svipBonusCoins =
      userSvipLevel > 0
        ? (svipBaseMap[userSvipLevel] || 30_000) + (nextStreak - 1) * (svipStepMap[userSvipLevel] || 5_000)
        : 0;
    const rewardCoins = normalCoins + svipBonusCoins;

    const rewardFrameSpec =
      matchedDay?.frameId && matchedDay?.frameUrl
        ? {
            id: matchedDay.frameId,
            name: matchedDay.frameName || (nextStreak === 3 ? 'Emerald Crown Laurel' : 'Sapphire Royal Crown'),
            assetUrl: matchedDay.frameUrl,
            durationDays: Math.max(1, Number(matchedDay.frameDurationDays || (nextStreak === 7 ? 14 : 7))),
          }
        : nextStreak === 3
        ? {
            id: 'frame_checkin_d3',
            name: 'Emerald Crown Laurel',
            assetUrl: '/assets/aistudio/file_00000000f918821090921e4862ea9fbc_7435fe2b.png',
            durationDays: 7,
          }
        : nextStreak === 7
        ? {
            id: 'frame_checkin_d7',
            name: 'Sapphire Royal Crown',
            assetUrl: '/assets/aistudio/file_00000000c6b08210a1e3a096c45e7791_bed2ad8c.png',
            durationDays: 14,
          }
        : null;

    const tx = db.transaction(() => {
      const upd = db
        .prepare(
          "UPDATE users SET coins = coins + ?, streak_days = ?, last_checkin_date = ? WHERE id = ? AND COALESCE(last_checkin_date, '') != ?"
        )
        .run(rewardCoins, nextStreak, pkt.todayPkt, uid, pkt.todayPkt);
      if (!upd || upd.changes === 0) {
        return { error: 'Daily check-in already claimed today (resets at 00:00 PKT)' };
      }
      const txId = `tx_${crypto.randomUUID()}`;
      const svipLabel = svipBonusCoins > 0 ? ` + SVIP ${userSvipLevel} Bonus (+${svipBonusCoins.toLocaleString()})` : '';
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        txId,
        uid,
        'checkin_reward',
        'coins',
        rewardCoins,
        rewardFrameSpec
          ? `Day ${nextStreak} Daily Check-In Reward${svipLabel} (+${rewardFrameSpec.name} Frame · ${pkt.todayPkt} PKT)`
          : `Day ${nextStreak} Daily Check-In Reward${svipLabel} (${pkt.todayPkt} PKT)`
      );
      recordRewardDelivery({
        userId: uid,
        sourceType: 'daily_checkin',
        sourceRef: `${pkt.todayPkt}:Day${nextStreak}`,
        rewardName: `Day ${nextStreak} Daily Check-in Coins${svipBonusCoins > 0 ? ` (incl. SVIP ${userSvipLevel})` : ''}`,
        rewardType: 'coins',
        rewardAmount: rewardCoins,
        transactionId: txId,
      });

      if (rewardFrameSpec) {
        const expiresAt = new Date(Date.now() + rewardFrameSpec.durationDays * 86_400_000).toISOString();
        db.prepare('INSERT INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, ?, ?)').run(
          `inv_${crypto.randomUUID()}`,
          uid,
          rewardFrameSpec.id,
          expiresAt
        );
        db.prepare(
          "UPDATE users SET equipped_frame = ?, selected_frame_id = ?, frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
        ).run(rewardFrameSpec.id, rewardFrameSpec.id, uid);
        recordRewardDelivery({
          userId: uid,
          sourceType: 'daily_checkin',
          sourceRef: `${pkt.todayPkt}:Day${nextStreak}:Frame`,
          rewardName: `${rewardFrameSpec.name} (${rewardFrameSpec.durationDays}d)`,
          rewardType: 'profile_frame',
          rewardAmount: 1,
          assetId: rewardFrameSpec.id,
          assetUrl: rewardFrameSpec.assetUrl,
          expiresAt,
        });
      }
      return { ok: true };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }

    if (rewardFrameSpec) {
      broadcastUserFrameUpdate(uid);
    }

    res.json({
      user: getUserSafe(uid),
      rewardCoins,
      normalCoins,
      svipBonusCoins,
      svipLevel: userSvipLevel,
      rewardFrame: rewardFrameSpec,
      streakDays: nextStreak,
      nextResetAtMs: pkt.nextResetAtMs,
      nextResetInMs: pkt.nextResetInMs,
    });
  });

  app.post('/api/rewards/claim-task', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const taskKey = String(req.body?.taskKey || '');

    const task = db
      .prepare('SELECT * FROM user_tasks WHERE user_id = ? AND task_key = ?')
      .get(uid, taskKey) as
      | { progress: number; target: number; reward_coins: number; reward_exp: number; claimed: number }
      | undefined;

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    if (task.claimed) {
      res.status(400).json({ error: 'Task reward already claimed' });
      return;
    }
    if (task.progress < task.target) {
      res.status(400).json({ error: 'Task requirements not yet completed' });
      return;
    }

    db.transaction(() => {
      db.prepare('UPDATE user_tasks SET claimed = 1 WHERE user_id = ? AND task_key = ?').run(uid, taskKey);
      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(task.reward_coins, uid);
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'task_reward',
        'coins',
        task.reward_coins,
        `Task Reward (${taskKey})`
      );
    })();

    res.json({ user: getUserSafe(uid) });
  });

  // ---------------- PRIVATE MESSAGES, FRIENDS & NOTIFICATIONS ----------------
  app.get('/api/messages/threads', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const otherUsers = db
      .prepare(
        `SELECT id, unique_uid, username, avatar_url, vip_level, svip_level,
                equipped_frame, selected_frame_id, frame_equipped, name_color, user_level, country
         FROM users
         WHERE id != ? AND is_banned = 0
           AND id NOT IN (${HIDDEN_DEMO_USER_IDS.map(() => '?').join(',')}, 'u_support')
         ORDER BY popularity DESC`
      )
      .all(uid, ...HIDDEN_DEMO_USER_IDS) as Record<string, unknown>[];

    const threads = otherUsers
      .map((other) => {
        const lastMsg = db
          .prepare(
            `SELECT message, message_type, created_at, sender_id FROM private_messages
             WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
             ORDER BY created_at DESC LIMIT 1`
          )
          .get(uid, other.id, other.id, uid) as
          | { message: string; message_type?: string; created_at: string; sender_id: string }
          | undefined;
        if (String(other.id) === 'u_rumi_official' && !lastMsg) {
          return null;
        }
        const unread = db
          .prepare('SELECT COUNT(*) as c FROM private_messages WHERE sender_id = ? AND receiver_id = ? AND is_read = 0')
          .get(other.id, uid) as { c: number };

        const lastPreview =
          lastMsg?.message_type === 'voice'
            ? '🎤 Voice message'
            : lastMsg?.message_type === 'image'
            ? '📷 Photo'
            : lastMsg?.message || '';

        return {
          user: other,
          lastMessage: lastPreview,
          lastAt: lastMsg?.created_at || null,
          unreadCount: unread.c,
        };
      })
      .filter((t): t is NonNullable<typeof t> => Boolean(t));

    threads.sort((a, b) => (b.lastAt || '').localeCompare(a.lastAt || ''));
    res.json({ threads });
  });

  app.get('/api/messages/:otherUserId', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const otherId = String(req.params.otherUserId);

    db.prepare('UPDATE private_messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ?').run(otherId, uid);
    if (otherId === 'u_rumi_official') {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(uid);
    }
    const messages = db
      .prepare(
        `SELECT * FROM private_messages
         WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
         ORDER BY created_at ASC LIMIT 100`
      )
      .all(uid, otherId, otherId, uid);
    res.json({ messages, peer: getUserSafe(otherId) });
  });

  app.post('/api/messages/:otherUserId', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const otherId = String(req.params.otherUserId);
    if (otherId === 'u_rumi_official') {
      res.status(400).json({ error: 'RUMI STAR official inbox is notification-only.' });
      return;
    }

    const rawType = String(req.body?.messageType || 'text').toLowerCase();
    const messageType: 'text' | 'voice' | 'image' =
      rawType === 'voice' ? 'voice' : rawType === 'image' ? 'image' : 'text';
    const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim() : '';
    const durationSec = Math.max(0, Math.min(120, Math.trunc(Number(req.body?.durationSec || 0))));
    let text = String(req.body?.message || '').trim().slice(0, 600);

    if (messageType === 'voice' || messageType === 'image') {
      const senderRow = db
        .prepare('SELECT svip_level FROM users WHERE id = ?')
        .get(uid) as { svip_level?: number } | undefined;
      if (Number(senderRow?.svip_level || 0) < 1) {
        res.status(403).json({
          error: 'SVIP 1 open hone par aap Inbox me Voice Message aur Photo send kar sakte hain!',
        });
        return;
      }
      if (messageType === 'image') {
        if (!mediaUrl.startsWith('data:image/') || mediaUrl.length > 2_500_000) {
          res.status(400).json({ error: 'Invalid or too large photo.' });
          return;
        }
        if (!text) text = '📷 Photo';
      } else {
        if (!mediaUrl.startsWith('data:audio/') || mediaUrl.length > 2_800_000) {
          res.status(400).json({ error: 'Invalid or too large voice message.' });
          return;
        }
        if (!text) text = `🎤 Voice (${Math.max(1, durationSec)}s)`;
      }
    } else if (!text) {
      res.status(400).json({ error: 'Message cannot be empty' });
      return;
    }

    const peer = getUserSafe(otherId);
    if (!peer) {
      res.status(404).json({ error: 'Recipient not found' });
      return;
    }
    const id = `pm_${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO private_messages (id, sender_id, receiver_id, message, message_type, media_url, duration_sec, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, uid, otherId, text, messageType, messageType === 'text' ? '' : mediaUrl, durationSec, createdAt);

    const msgObj = {
      id,
      sender_id: uid,
      receiver_id: otherId,
      message: text,
      message_type: messageType,
      media_url: messageType === 'text' ? '' : mediaUrl,
      duration_sec: durationSec,
      is_read: 0,
      created_at: createdAt,
    };
    sendToUser(otherId, 'dm:new', { message: msgObj, sender: authUser });
    createAndPushNotification(
      otherId,
      'dm',
      `Message from ${String(authUser.username)}`,
      messageType === 'voice' ? '🎤 Sent a voice message' : messageType === 'image' ? '📷 Sent a photo' : text.slice(0, 80)
    );
    res.status(201).json({ message: msgObj });
  });

  app.get('/api/friends/requests', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const incoming = db
      .prepare(
        `SELECT fr.*, u.username, u.unique_uid, u.avatar_url, u.vip_level, u.svip_level,
                u.equipped_frame, u.selected_frame_id, u.frame_equipped, u.user_level
         FROM friend_requests fr JOIN users u ON u.id = fr.sender_id
         WHERE fr.receiver_id = ? AND fr.status = 'pending'
         ORDER BY fr.created_at DESC`
      )
      .all(uid);
    const friends = db
      .prepare(
        `SELECT DISTINCT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level,
                u.equipped_frame, u.selected_frame_id, u.frame_equipped, u.name_color, u.user_level, u.country
         FROM users u
         WHERE u.id != ? AND u.is_banned = 0
           AND (
             EXISTS (SELECT 1 FROM friend_requests fr WHERE fr.status = 'accepted' AND ((fr.sender_id = ? AND fr.receiver_id = u.id) OR (fr.receiver_id = ? AND fr.sender_id = u.id)))
             OR EXISTS (SELECT 1 FROM follows f1 JOIN follows f2 ON f1.following_id = f2.follower_id AND f1.follower_id = f2.following_id WHERE f1.follower_id = ? AND f1.following_id = u.id)
           )`
      )
      .all(uid, uid, uid, uid);
    res.json({ incoming, friends });
  });

  app.post('/api/friends/request', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const targetId = String(req.body?.receiverId || '');
    if (!targetId || targetId === uid) {
      res.status(400).json({ error: 'Invalid target user' });
      return;
    }
    const existing = db
      .prepare(
        `SELECT id FROM friend_requests
         WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))
         AND status IN ('pending', 'accepted')`
      )
      .get(uid, targetId, targetId, uid);
    if (existing) {
      res.status(409).json({ error: 'Friend request already active' });
      return;
    }
    const id = `fr_${crypto.randomUUID()}`;
    db.prepare('INSERT INTO friend_requests (id, sender_id, receiver_id, status) VALUES (?, ?, ?, ?)').run(
      id,
      uid,
      targetId,
      'pending'
    );
    createAndPushNotification(
      targetId,
      'friend_request',
      'Friend Request',
      `${String(authUser.username)} wants to add you as a friend.`
    );
    res.status(201).json({ id });
  });

  app.post('/api/friends/respond', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const { requestId, action } = req.body || {};
    const reqRow = db
      .prepare('SELECT * FROM friend_requests WHERE id = ? AND receiver_id = ?')
      .get(String(requestId || ''), uid) as { id: string; sender_id: string } | undefined;

    if (!reqRow) {
      res.status(404).json({ error: 'Friend request not found' });
      return;
    }
    const nextStatus = action === 'accept' ? 'accepted' : 'declined';
    db.prepare('UPDATE friend_requests SET status = ? WHERE id = ?').run(nextStatus, reqRow.id);
    if (nextStatus === 'accepted') {
      db.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id) VALUES (?, ?)').run(uid, reqRow.sender_id);
      db.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id) VALUES (?, ?)').run(reqRow.sender_id, uid);
      createAndPushNotification(
        reqRow.sender_id,
        'friend_accept',
        'Friend Request Accepted',
        `${String(authUser.username)} accepted your friend request.`
      );
    }
    res.json({ status: nextStatus });
  });

  app.get('/api/notifications', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
      .all(String(authUser.id));
    res.json({ notifications });
  });

  app.post('/api/notifications/read', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(String(authUser.id));
    res.json({ ok: true });
  });

  // ---------------- ADMIN DASHBOARD & SYSTEM INTEGRATIONS ----------------
  app.get('/api/system/integrations', (_req, res) => {
    res.json({
      agora: {
        configured: Boolean(process.env.VITE_AGORA_APP_ID && process.env.AGORA_APP_CERTIFICATE),
        appIdPresent: Boolean(process.env.VITE_AGORA_APP_ID),
        note: 'WebRTC + Web Audio live microphone mesh works locally; set VITE_AGORA_APP_ID and AGORA_APP_CERTIFICATE for Agora cloud relay.',
      },
      payments: {
        stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
        jazzcashConfigured: Boolean(process.env.JAZZCASH_MERCHANT_ID),
        easypaisaConfigured: Boolean(process.env.EASYPAISA_STORE_ID),
        note: 'Orders use server-side HMAC verification in sandbox mode until live payment provider keys are added in environment variables.',
      },
      firebase: {
        configured: false,
        note: 'Firebase setup was declined; Auth, Real-time database, WebSockets, and Profile Photo Storage run on Express + SQLite + ws.',
      },
    });
  });

  app.get('/api/rtc/config', (_req, res) => {
    const rawStun = String(
      process.env.STUN_URLS ||
        'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302,stun:stun2.l.google.com:19302,stun:stun.cloudflare.com:3478'
    );
    const stunUrls = rawStun
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);

    const iceServers: { urls: string | string[]; username?: string; credential?: string }[] = stunUrls.map((url) => ({
      urls: url,
    }));

    const turnUrls = String(process.env.TURN_URLS || '')
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    const turnUsername = String(process.env.TURN_USERNAME || '').trim();
    const turnCredential = String(process.env.TURN_CREDENTIAL || '').trim();

    if (turnUrls.length > 0) {
      iceServers.push({
        urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
    }

    res.json({
      iceServers,
      iceCandidatePoolSize: 4,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      turnConfigured: turnUrls.length > 0,
    });
  });

  // Rate limiter for Admin / Addman panel login attempts (prevents brute-force guessing)
  const adminUnlockAttempts = new Map<string, { count: number; resetAt: number }>();
  const ADMIN_UNLOCK_WINDOW_MS = 15 * 60 * 1000;
  const ADMIN_UNLOCK_MAX_ATTEMPTS = 15;

  const getAdminClientKey = (req: express.Request): string => {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return fwd || req.ip || 'unknown';
  };

  // Separate Gmail + Password Admin / Addman Unlock (never exposes passwords or hashes to client)
  app.post('/api/admin/unlock', (req, res) => {
    const clientKey = getAdminClientKey(req);
    const now = Date.now();
    const attempt = adminUnlockAttempts.get(clientKey);
    if (attempt && now < attempt.resetAt && attempt.count >= ADMIN_UNLOCK_MAX_ATTEMPTS) {
      res.status(429).json({ error: 'Too many failed login attempts. Please wait a few minutes and try again.' });
      return;
    }

    const suppliedEmail = String(req.body?.email || '').trim().toLowerCase();
    const suppliedPassword = String(req.body?.password ?? req.body?.code ?? '').trim();

    // If a logged-in user token is present, require their account email to be one of the 2 authorized admin emails
    const rawUserToken = extractToken(req);
    if (rawUserToken) {
      try {
        const decodedUser = jwt.verify(rawUserToken, JWT_SECRET) as JwtPayload;
        const dbUser = db
          .prepare('SELECT email FROM users WHERE id = ?')
          .get(decodedUser.userId) as { email?: string } | undefined;
        if (!dbUser || !isAuthorizedAdminEmail(dbUser.email)) {
          res.status(403).json({ error: 'Admin panel access is restricted to authorized accounts only' });
          return;
        }
      } catch {
        // ignore invalid user token
      }
    }

    if (!suppliedEmail || !suppliedEmail.includes('@') || !suppliedPassword) {
      res.status(400).json({ error: 'Please enter both Gmail and password' });
      return;
    }

    const storedAdminHash = getAppSetting('admin_panel_code_hash', '');
    const storedAddmanHash = getAppSetting('addman_panel_code_hash', '');

    let adminRole: AdminPanelRole | null = null;
    if (isAuthorizedAdminEmail(suppliedEmail)) {
      const superAdminMatches = storedAdminHash
        ? bcrypt.compareSync(suppliedPassword, storedAdminHash)
        : suppliedPassword === ADMIN_PANEL_CODE;
      const addmanMatches =
        !superAdminMatches &&
        (storedAddmanHash
          ? bcrypt.compareSync(suppliedPassword, storedAddmanHash)
          : suppliedPassword === ADDMAN_PANEL_CODE);

      if (superAdminMatches) {
        adminRole = 'super_admin';
      } else if (addmanMatches) {
        adminRole = 'addman';
      }
    }

    if (!adminRole) {
      const nextCount = attempt && now < attempt.resetAt ? attempt.count + 1 : 1;
      const resetAt = attempt && now < attempt.resetAt ? attempt.resetAt : now + ADMIN_UNLOCK_WINDOW_MS;
      adminUnlockAttempts.set(clientKey, { count: nextCount, resetAt });
      res.status(403).json({ error: 'Invalid Gmail or password' });
      return;
    }

    adminUnlockAttempts.delete(clientKey);
    const adminToken = jwt.sign(
      { scope: 'admin_panel', role: adminRole, email: suppliedEmail },
      JWT_SECRET,
      { expiresIn: '12h' }
    );
    recordAdminAuditLog(req, 'admin_unlock', adminRole, `Unlocked console as ${adminRole} (${suppliedEmail})`, adminRole);
    res.json({
      adminToken,
      adminRole,
      adminEmail: suppliedEmail,
      permissions: adminRole === 'super_admin' ? { ...DEFAULT_ADDMAN_PERMISSIONS } : getAddmanPermissions(),
    });
  });

  app.get('/api/admin/account', requireAdminOrAddman, (req, res) => {
    const adminRole = (req as AuthedRequest).adminRole || 'super_admin';
    const adminEmail = getAppSetting('admin_panel_email', DEFAULT_ADMIN_PANEL_EMAIL)
      .trim()
      .toLowerCase();
    res.json({ adminEmail, adminRole });
  });

  app.post('/api/admin/change-password', requireAdminOrAddman, (req, res) => {
    const adminRole = (req as AuthedRequest).adminRole || 'super_admin';
    const oldPassword = String(req.body?.oldPassword ?? req.body?.currentPassword ?? '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();
    const confirmPassword = req.body?.confirmPassword !== undefined ? String(req.body.confirmPassword).trim() : newPassword;

    if (!oldPassword || !newPassword) {
      res.status(400).json({ error: 'Please enter both old password and new password' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirm password do not match' });
      return;
    }
    if (newPassword === oldPassword) {
      res.status(400).json({ error: 'New password must be different from old password' });
      return;
    }

    const settingKey = adminRole === 'addman' ? 'addman_panel_code_hash' : 'admin_panel_code_hash';
    const fallbackCode = adminRole === 'addman' ? ADDMAN_PANEL_CODE : ADMIN_PANEL_CODE;
    const currentHash = getAppSetting(settingKey, '');

    const oldPasswordMatches = currentHash
      ? bcrypt.compareSync(oldPassword, currentHash)
      : oldPassword === fallbackCode;

    if (!oldPasswordMatches) {
      res.status(403).json({ error: 'Old password is incorrect' });
      return;
    }

    const nextHash = bcrypt.hashSync(newPassword, 10);
    setAppSetting(settingKey, nextHash);
    recordAdminAuditLog(req, 'admin_password_changed', adminRole, 'Changed Admin / Addman panel login password', adminRole);
    res.json({ ok: true, message: 'Password changed successfully!' });
  });

  app.post('/api/admin/change-password-by-credentials', (req, res) => {
    const clientKey = getAdminClientKey(req);
    const now = Date.now();
    const attempt = adminUnlockAttempts.get(clientKey);
    if (attempt && now < attempt.resetAt && attempt.count >= ADMIN_UNLOCK_MAX_ATTEMPTS) {
      res.status(429).json({ error: 'Too many failed attempts. Please wait a few minutes and try again.' });
      return;
    }

    const suppliedEmail = String(req.body?.email || '').trim().toLowerCase();
    const oldPassword = String(req.body?.oldPassword ?? req.body?.currentPassword ?? '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();
    const confirmPassword =
      req.body?.confirmPassword !== undefined ? String(req.body.confirmPassword).trim() : newPassword;

    if (!suppliedEmail || !suppliedEmail.includes('@') || !oldPassword || !newPassword) {
      res.status(400).json({ error: 'Please enter Gmail, old password, and new password' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirm password do not match' });
      return;
    }
    if (newPassword === oldPassword) {
      res.status(400).json({ error: 'New password must be different from old password' });
      return;
    }

    const storedAdminHash = getAppSetting('admin_panel_code_hash', '');
    const storedAddmanHash = getAppSetting('addman_panel_code_hash', '');

    let matchedRole: AdminPanelRole | null = null;
    if (isAuthorizedAdminEmail(suppliedEmail)) {
      const superAdminMatches = storedAdminHash
        ? bcrypt.compareSync(oldPassword, storedAdminHash)
        : oldPassword === ADMIN_PANEL_CODE;
      const addmanMatches =
        !superAdminMatches &&
        (storedAddmanHash
          ? bcrypt.compareSync(oldPassword, storedAddmanHash)
          : oldPassword === ADDMAN_PANEL_CODE);
      if (superAdminMatches) matchedRole = 'super_admin';
      else if (addmanMatches) matchedRole = 'addman';
    }

    if (!matchedRole) {
      const nextCount = attempt && now < attempt.resetAt ? attempt.count + 1 : 1;
      const resetAt = attempt && now < attempt.resetAt ? attempt.resetAt : now + ADMIN_UNLOCK_WINDOW_MS;
      adminUnlockAttempts.set(clientKey, { count: nextCount, resetAt });
      res.status(403).json({ error: 'Invalid Gmail or old password' });
      return;
    }

    adminUnlockAttempts.delete(clientKey);
    const settingKey = matchedRole === 'addman' ? 'addman_panel_code_hash' : 'admin_panel_code_hash';
    const nextHash = bcrypt.hashSync(newPassword, 10);
    setAppSetting(settingKey, nextHash);
    recordAdminAuditLog(
      req,
      'admin_password_changed',
      matchedRole,
      `Changed Admin / Addman panel password via login screen (${suppliedEmail})`,
      matchedRole
    );
    res.json({ ok: true, message: 'Password changed successfully! Now login with your new password.' });
  });

  app.get('/api/admin/overview', requireAdminOrAddman, (req, res) => {
    const adminRole = (req as AuthedRequest).adminRole || 'super_admin';
    const gifts = db.prepare('SELECT * FROM gifts_catalog ORDER BY coin_price ASC').all();

    // Addman receives asset-only overview without user PII, coins, orders, or financial tables
    if (adminRole === 'addman') {
      res.json({
        adminRole: 'addman',
        users: [],
        rooms: [],
        gifts,
        vipPackages: [],
        orders: [],
      });
      return;
    }

    // Auto-expire any finished timed bans before loading admin overview
    const bannedIds = db
      .prepare('SELECT id FROM users WHERE is_banned = 1 AND banned_until > 0 AND banned_until <= ?')
      .all(Date.now()) as { id: string }[];
    for (const b of bannedIds) {
      resolveUserBanState(b.id);
    }

    // Explicitly exclude password_hash so passwords are NEVER exposed in admin panel
    const users = db
      .prepare(
        `SELECT id, unique_uid, COALESCE(firebase_uid, '') as firebase_uid, username, COALESCE(phone, '') as phone, email, avatar_url, role, country, language, gender, age, bio,
                vip_level, svip_level, svip_points, user_level, exp, coins, demo_points, diamonds, popularity,
                streak_days, last_checkin_date, equipped_frame, selected_frame_id, frame_status, frame_equipped,
                equipped_vehicle, selected_entry_id, name_color, family_id, super_admin_badge, COALESCE(admin_badge, 0) as admin_badge,
                coin_seller_badge, seller_whatsapp, seller_orders_3d, seller_coins, seller_assigned_total, seller_frozen, seller_hide_balance,
                COALESCE(cs_badge_until, 0) as cs_badge_until,
                COALESCE(official_badge_until, 0) as official_badge_until,
                COALESCE(guide_badge_until, 0) as guide_badge_until,
                COALESCE(cloud_synced_at, 0) as cloud_synced_at,
                COALESCE(admin_updated_at, 0) as admin_updated_at,
                COALESCE(local_dirty, 0) as local_dirty,
                COALESCE(local_updated_at, 0) as local_updated_at,
                CASE WHEN COALESCE(seller_password_hash, '') != '' THEN 1 ELSE 0 END as seller_has_password,
                (SELECT COUNT(*) FROM follows WHERE following_id = users.id) as followers_count,
                is_banned, ban_reason, banned_until, created_at
         FROM users ORDER BY created_at DESC`
      )
      .all();
    const rooms = db
      .prepare(
        `SELECT r.*, u.username as owner_name, COALESCE(u.firebase_uid, '') as owner_firebase_uid, u.unique_uid as owner_unique_uid
         FROM rooms r JOIN users u ON u.id = r.owner_id ORDER BY COALESCE(r.is_pinned, 0) DESC, r.created_at DESC`
      )
      .all();
    const vipPackages = db.prepare('SELECT * FROM vip_packages ORDER BY tier_level ASC').all();
    const orders = db
      .prepare(
        `SELECT po.id, po.user_id, po.package_id, po.coins_amount, po.amount_display, po.provider, po.status,
                po.tx_reference, po.account_info, po.admin_note, po.created_at,
                u.username, u.unique_uid, u.avatar_url, u.email
         FROM payment_orders po
         JOIN users u ON u.id = po.user_id
         ORDER BY po.created_at DESC LIMIT 80`
      )
      .all();

    res.json({ adminRole: 'super_admin', users, rooms, gifts, vipPackages, orders });
  });

  const restoreCloudBatchToSqlite = (
    rawUsers: Array<Record<string, unknown>>,
    rawRooms: Array<Record<string, unknown>>,
    rawMedia: Array<Record<string, unknown>>
  ) => {
    const cleanNum = (v: unknown, min: number, max: number, fallback: number) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.trunc(n)));
    };
    const cleanNonNeg = (v: unknown, fallback = 0) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) return fallback;
      return Math.trunc(n);
    };
    const generateSequentialUid = () => {
      const maxRow = db
        .prepare(
          "SELECT MAX(CAST(unique_uid AS INTEGER)) as max_uid FROM users WHERE unique_uid GLOB '[0-9]*' AND CAST(unique_uid AS INTEGER) >= 10012026"
        )
        .get() as { max_uid?: number } | undefined;
      let candidate = maxRow?.max_uid ? Number(maxRow.max_uid) + 1 : 10012026;
      while (db.prepare('SELECT 1 FROM users WHERE unique_uid = ?').get(String(candidate))) {
        candidate += 1;
      }
      return String(candidate);
    };

    let restoredUsers = 0;
    let updatedUsers = 0;
    let restoredRooms = 0;
    let restoredMedia = 0;
    const staleUsersToClean: Array<Record<string, unknown>> = [];

    for (const snap of rawUsers.slice(0, 500)) {
      const fbUid = String(snap?.uid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      const email = String(snap?.email || '').trim().toLowerCase().slice(0, 160);
      if (!fbUid || !email || !email.includes('@')) continue;

      const snapUpdatedAtMs = cleanNonNeg(snap.updatedAtMs, 0);
      const snapAdminSyncAt = cleanNonNeg(snap.adminSyncAt, 0);
      const isPreResetSnapshot = snapUpdatedAtMs < GLOBAL_FRESH_RESET_EPOCH_MS;

      let existing = db
        .prepare(
          'SELECT id, unique_uid, firebase_uid, avatar_url, coins, exp, user_level, vip_level, svip_level, svip_points, popularity, cloud_synced_at, admin_updated_at, local_dirty FROM users WHERE firebase_uid = ?'
        )
        .get(fbUid) as
        | {
            id: string;
            unique_uid?: string;
            firebase_uid?: string;
            avatar_url?: string;
            coins?: number;
            exp?: number;
            user_level?: number;
            vip_level?: number;
            svip_level?: number;
            svip_points?: number;
            popularity?: number;
            cloud_synced_at?: number;
            admin_updated_at?: number;
            local_dirty?: number;
          }
        | undefined;
      if (!existing) {
        existing = db
          .prepare(
            'SELECT id, unique_uid, firebase_uid, avatar_url, coins, exp, user_level, vip_level, svip_level, svip_points, popularity, cloud_synced_at, admin_updated_at, local_dirty FROM users WHERE LOWER(TRIM(email)) = ?'
          )
          .get(email) as typeof existing;
      }

      if (existing) {
        if (existing.firebase_uid !== fbUid) {
          try {
            db.prepare('UPDATE users SET firebase_uid = ? WHERE id = ?').run(fbUid, existing.id);
          } catch {
            // ignore unique race
          }
        }
        const localDirty = Number(existing.local_dirty || 0) === 1;
        const localCloudSyncedAt = cleanNonNeg(existing.cloud_synced_at, 0);
        const localAdminUpdatedAt = cleanNonNeg(existing.admin_updated_at, 0);
        const snapCoinsVal = cleanNonNeg(snap.coins, 0);
        const existingCoinsVal = cleanNonNeg(existing.coins, 0);
        const cloudHasNewerState =
          !localDirty &&
          (
            (snapUpdatedAtMs > 0 && (localCloudSyncedAt === 0 || snapUpdatedAtMs > localCloudSyncedAt + 2000)) ||
            (snapCoinsVal > 0 && existingCoinsVal === 0)
          );
        const snapHasAnyAdminGrant = Boolean(
          snap.superAdminBadge ||
            snap.coinSellerBadge ||
            cleanNonNeg(snap.sellerCoins, 0) > 0 ||
            cleanNonNeg(snap.officialBadgeUntil, 0) > 0 ||
            cleanNonNeg(snap.csBadgeUntil, 0) > 0 ||
            cleanNonNeg(snap.guideBadgeUntil, 0) > 0
        );
        const cloudHasNewerAdmin =
          snapAdminSyncAt > localAdminUpdatedAt ||
          (localAdminUpdatedAt === 0 && snapHasAnyAdminGrant);

        const snapTotalGiftSent = cleanNonNeg(snap.totalGiftSent, 0);
        if (!isPreResetSnapshot && snapTotalGiftSent > 0) {
          const liveSentRow = db
            .prepare('SELECT COALESCE(SUM(coins_spent), 0) as total FROM gift_history WHERE sender_id = ?')
            .get(existing.id) as { total: number } | undefined;
          const neededBaseSent = Math.max(0, snapTotalGiftSent - Number(liveSentRow?.total || 0));
          db.prepare('UPDATE users SET base_gift_sent = MAX(COALESCE(base_gift_sent, 0), ?) WHERE id = ?').run(
            neededBaseSent,
            existing.id
          );
        }

        if (!isPreResetSnapshot && cloudHasNewerState) {
          const mergedExp = Math.max(cleanNonNeg(existing.exp, 0), cleanNonNeg(snap.exp, 0));
          const mergedLevel = Math.max(
            cleanNum(existing.user_level, 0, 1000, 0),
            cleanNum(snap.userLevel, 0, 1000, 0),
            calculateUserLevel(mergedExp)
          );
          const mergedSvipPts = Math.max(cleanNonNeg(existing.svip_points, 0), cleanNonNeg(snap.svipPoints, 0));
          const mergedSvipLvl = Math.max(cleanNum(existing.svip_level, 0, 20, 0), cleanNum(snap.svipLevel, 0, 20, 0));
          const restoredFrame = String(snap.selectedFrameId || snap.equippedFrame || '').trim().slice(0, 80);
          const restoredFrameEq = typeof snap.frameEquipped === 'boolean' ? snap.frameEquipped : Boolean(restoredFrame);
          const restoredVehicle = String(snap.selectedEntryId || snap.equippedVehicle || '').trim().slice(0, 80);
          const restoredProfileTheme = String(snap.equippedProfileTheme || '').trim().slice(0, 500);

          db.prepare(
            `UPDATE users
             SET username = CASE WHEN ? != '' THEN ? ELSE username END,
                 coins = ?, demo_points = ?, diamonds = ?,
                 user_level = ?, exp = ?, vip_level = MAX(COALESCE(vip_level, 0), ?),
                 svip_level = ?, svip_points = ?, popularity = MAX(COALESCE(popularity, 0), ?),
                 equipped_frame = ?, selected_frame_id = ?, frame_status = ?, frame_equipped = ?,
                 equipped_vehicle = ?, selected_entry_id = ?,
                 equipped_profile_theme = CASE WHEN ? != '' THEN ? ELSE equipped_profile_theme END,
                 cloud_synced_at = ?, local_dirty = 0
             WHERE id = ?`
          ).run(
            String(snap.username || '').trim().slice(0, 32),
            String(snap.username || '').trim().slice(0, 32),
            snapCoinsVal,
            cleanNonNeg(snap.demoPoints, 10000),
            cleanNonNeg(snap.diamonds, 0),
            mergedLevel,
            mergedExp,
            cleanNum(snap.vipLevel, 0, 100, 0),
            mergedSvipLvl,
            mergedSvipPts,
            cleanNonNeg(snap.popularity, 0),
            restoredFrame,
            restoredFrame,
            restoredFrameEq && restoredFrame ? 'equipped' : 'none',
            restoredFrameEq && restoredFrame ? 1 : 0,
            restoredVehicle,
            restoredVehicle,
            restoredProfileTheme,
            restoredProfileTheme,
            Math.max(snapUpdatedAtMs, Date.now()),
            existing.id
          );
          updatedUsers += 1;
        }
        if (cloudHasNewerAdmin) {
          db.prepare(
            `UPDATE users
             SET role = ?, super_admin_badge = ?, coin_seller_badge = ?,
                 seller_coins = ?, seller_assigned_total = ?, seller_orders_3d = ?,
                 seller_frozen = ?, official_badge_until = ?, cs_badge_until = ?,
                 guide_badge_until = ?, admin_updated_at = ?,
                 cloud_synced_at = CASE WHEN ? = 1 THEN 0 ELSE MAX(COALESCE(cloud_synced_at, 0), ?) END
             WHERE id = ?`
          ).run(
            snap.role === 'admin' ? 'admin' : 'user',
            snap.superAdminBadge ? 1 : 0,
            snap.coinSellerBadge ? 1 : 0,
            cleanNonNeg(snap.sellerCoins, 0),
            cleanNonNeg(snap.sellerAssignedTotal, 0),
            cleanNum(snap.sellerOrders3d, 0, 1000000, 0),
            snap.sellerFrozen ? 1 : 0,
            cleanNonNeg(snap.officialBadgeUntil, 0),
            cleanNonNeg(snap.csBadgeUntil, 0),
            cleanNonNeg(snap.guideBadgeUntil, 0),
            snapAdminSyncAt,
            isPreResetSnapshot ? 1 : 0,
            Math.max(snapUpdatedAtMs, snapAdminSyncAt),
            existing.id
          );
          updatedUsers += 1;
        }
        if (isPreResetSnapshot) {
          const cleanRow = db.prepare('SELECT * FROM users WHERE id = ?').get(existing.id) as
            | Record<string, unknown>
            | undefined;
          if (cleanRow) {
            delete cleanRow.password_hash;
            staleUsersToClean.push(cleanRow);
          }
        }
        continue;
      }

      // User missing in SQLite -> restore 100% intact with original permanent ID!
      const userId = `u_${crypto.randomUUID().slice(0, 8)}`;
      const randomHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 6);
      const rawUnique = String(snap.uniqueUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
      const rawCustom = String(snap.customUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
      const rawCustomExp = cleanNonNeg(snap.customUidExpiresAt, 0);
      const customActive = Boolean(rawCustom && rawCustomExp > Date.now());
      let finalUid = customActive ? rawCustom : rawUnique;
      let finalOriginalUid = customActive ? rawUnique : '';
      let finalCustomExp = customActive ? rawCustomExp : 0;
      if (!finalUid || db.prepare('SELECT 1 FROM users WHERE unique_uid = ?').get(finalUid)) {
        finalUid = generateSequentialUid();
        finalOriginalUid = '';
        finalCustomExp = 0;
      }
      const restoredFrame = isPreResetSnapshot
        ? resolvePreservedRoleFrameFromSnap(snap)
        : String(snap.selectedFrameId || snap.equippedFrame || '').trim().slice(0, 80);
      const restoredFrameEq = isPreResetSnapshot
        ? Boolean(restoredFrame)
        : typeof snap.frameEquipped === 'boolean'
        ? snap.frameEquipped
        : Boolean(restoredFrame);
      const restoredVehicle = isPreResetSnapshot
        ? ''
        : String(snap.selectedEntryId || snap.equippedVehicle || '').trim().slice(0, 80);
      const genderRaw = String(snap.gender || 'Male');
      const gender = genderRaw === 'Female' ? 'Female' : genderRaw === 'Other' ? 'Other' : 'Male';

      try {
        db.prepare(
          `INSERT INTO users (
            id, unique_uid, original_unique_uid, custom_uid_expires_at, firebase_uid,
            username, phone, email, password_hash, avatar_url, bio, country, language,
            gender, age, role, vip_level, svip_level, svip_points, user_level, exp,
            coins, demo_points, diamonds, popularity, streak_days, last_checkin_date,
            equipped_frame, selected_frame_id, frame_status, frame_equipped,
            equipped_vehicle, selected_entry_id, name_color, family_id,
            super_admin_badge, coin_seller_badge, seller_coins, seller_assigned_total,
            seller_whatsapp, seller_orders_3d, seller_frozen, seller_hide_balance,
            official_badge_until, cs_badge_until, guide_badge_until,
            cloud_synced_at, admin_updated_at, local_dirty
          ) VALUES (
            ?, ?, ?, ?, ?,
            ?, '', ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?
          )`
        ).run(
          userId,
          finalUid,
          finalOriginalUid,
          finalCustomExp,
          fbUid,
          String(snap.username || 'Rumi Star User').trim().slice(0, 32) || 'Rumi Star User',
          email,
          randomHash,
          String(snap.avatarUrl || '').trim().slice(0, 500),
          String(snap.bio || 'New on RUMI STAR!').trim().slice(0, 200),
          String(snap.country || 'Pakistan').trim().slice(0, 40) || 'Pakistan',
          String(snap.language || 'Urdu').trim().slice(0, 40) || 'Urdu',
          gender,
          cleanNum(snap.age, 18, 99, 24),
          snap.role === 'admin' ? 'admin' : 'user',
          isPreResetSnapshot ? 0 : cleanNum(snap.vipLevel, 0, 100, 0),
          isPreResetSnapshot ? 0 : cleanNum(snap.svipLevel, 0, 20, 0),
          isPreResetSnapshot ? 0 : cleanNonNeg(snap.svipPoints, 0),
          isPreResetSnapshot ? 0 : cleanNum(snap.userLevel, 0, 1000, 0),
          isPreResetSnapshot ? 0 : cleanNonNeg(snap.exp, 0),
          isPreResetSnapshot ? 0 : cleanNonNeg(snap.coins, 0),
          isPreResetSnapshot ? 10000 : cleanNonNeg(snap.demoPoints, 10000),
          isPreResetSnapshot ? 0 : cleanNonNeg(snap.diamonds, 0),
          isPreResetSnapshot ? 0 : cleanNonNeg(snap.popularity, 0),
          isPreResetSnapshot ? 0 : cleanNum(snap.streakDays, 0, 10000, 0),
          isPreResetSnapshot ? '' : String(snap.lastCheckinDate || '').trim().slice(0, 32),
          restoredFrame,
          restoredFrame,
          restoredFrameEq && restoredFrame ? 'equipped' : 'none',
          restoredFrameEq && restoredFrame ? 1 : 0,
          restoredVehicle,
          restoredVehicle,
          isPreResetSnapshot ? '' : String(snap.nameColor || '').trim().slice(0, 40),
          isPreResetSnapshot ? '' : String(snap.familyId || '').trim().slice(0, 64),
          snap.superAdminBadge ? 1 : 0,
          snap.coinSellerBadge ? 1 : 0,
          cleanNonNeg(snap.sellerCoins, 0),
          cleanNonNeg(snap.sellerAssignedTotal, 0),
          String(snap.sellerWhatsapp || '').trim().slice(0, 40),
          cleanNum(snap.sellerOrders3d, 0, 1000000, 0),
          snap.sellerFrozen ? 1 : 0,
          snap.sellerHideBalance ? 1 : 0,
          cleanNonNeg(snap.officialBadgeUntil, 0),
          cleanNonNeg(snap.csBadgeUntil, 0),
          cleanNonNeg(snap.guideBadgeUntil, 0),
          isPreResetSnapshot ? 0 : snapUpdatedAtMs > 0 ? snapUpdatedAtMs : Date.now(),
          snapAdminSyncAt,
          isPreResetSnapshot ? 1 : 0
        );
        if (!isPreResetSnapshot && Array.isArray(snap.ownedItemIds)) {
          const expiresIso = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
          const insertInv = db.prepare(
            'INSERT OR IGNORE INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, ?, ?)'
          );
          for (const rawItem of snap.ownedItemIds.slice(0, 100)) {
            const itemId = String(rawItem || '').trim().slice(0, 80);
            if (itemId) insertInv.run(`inv_${crypto.randomUUID().slice(0, 10)}`, userId, itemId, expiresIso);
          }
        }
        const snapTotalGiftSentNew = cleanNonNeg(snap.totalGiftSent, 0);
        if (!isPreResetSnapshot && snapTotalGiftSentNew > 0) {
          db.prepare('UPDATE users SET base_gift_sent = MAX(COALESCE(base_gift_sent, 0), ?) WHERE id = ?').run(
            snapTotalGiftSentNew,
            userId
          );
        }
        const snapProfileThemeNew = isPreResetSnapshot
          ? ''
          : String(snap.equippedProfileTheme || '').trim().slice(0, 500);
        if (snapProfileThemeNew) {
          db.prepare('UPDATE users SET equipped_profile_theme = ? WHERE id = ?').run(snapProfileThemeNew, userId);
        }
        ensureUserTasks(userId);
        restoredUsers += 1;
        if (isPreResetSnapshot) {
          const cleanRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
            | Record<string, unknown>
            | undefined;
          if (cleanRow) {
            delete cleanRow.password_hash;
            staleUsersToClean.push(cleanRow);
          }
        }
      } catch {
        // skip duplicate/conflicting rows cleanly
      }
    }

    // Second pass: restore accepted CP bonds now that all cloud users are present in SQLite
    for (const snap of rawUsers.slice(0, 500)) {
      const fbUid = String(snap?.uid || '').trim();
      if (!fbUid) continue;
      const uRow = db.prepare('SELECT id FROM users WHERE firebase_uid = ? LIMIT 1').get(fbUid) as
        | { id: string }
        | undefined;
      if (uRow) {
        restoreCloudCpBondForUser(uRow.id, snap);
      }
    }

    // Restore missing permanent user rooms
    const roomsByOwner = new Map<string, Array<Record<string, unknown>>>();
    for (const r of rawRooms.slice(0, 500)) {
      const ownerFb = String(r?.ownerFirebaseUid || '').trim();
      if (!ownerFb) continue;
      if (!roomsByOwner.has(ownerFb)) roomsByOwner.set(ownerFb, []);
      roomsByOwner.get(ownerFb)!.push(r);
    }
    for (const [ownerFb, list] of roomsByOwner.entries()) {
      const ownerRow = db.prepare('SELECT id FROM users WHERE firebase_uid = ?').get(ownerFb) as
        | { id: string }
        | undefined;
      if (!ownerRow) continue;
      if (restoreCloudRoomsForUser(ownerRow.id, ownerFb, list)) {
        restoredRooms += 1;
      }
    }

    // Restore missing Profile DPs, Room DPs & Profile Backgrounds
    for (const m of rawMedia.slice(0, 500)) {
      const ownerFb = String(m?.ownerFirebaseUid || '').trim();
      const kind = String(m?.kind || '');
      const dataUrl = String(m?.dataUrl || '');
      const targetId = String(m?.targetId || '');
      const updatedAtMs = cleanNonNeg(m?.updatedAtMs, 0);
      if (!ownerFb || !dataUrl.startsWith('data:image/')) continue;
      const ownerRow = db
        .prepare(
          'SELECT id, avatar_url, equipped_profile_theme, COALESCE(cloud_synced_at, 0) as cloud_synced_at FROM users WHERE firebase_uid = ?'
        )
        .get(ownerFb) as
        | { id: string; avatar_url?: string; equipped_profile_theme?: string; cloud_synced_at: number }
        | undefined;
      if (!ownerRow) continue;
      if (kind === 'avatar') {
        if (restoreCloudAvatarForUser(ownerRow.id, String(ownerRow.avatar_url || ''), ownerRow.cloud_synced_at, { dataUrl, updatedAtMs })) {
          restoredMedia += 1;
        }
      } else if (kind === 'room_cover') {
        if (restoreCloudRoomCoverForUser(ownerRow.id, ownerRow.cloud_synced_at, { roomId: targetId, dataUrl, updatedAtMs })) {
          restoredMedia += 1;
        }
      } else if (kind === 'profile_bg') {
        if (
          restoreCloudProfileBgForUser(
            ownerRow.id,
            String(ownerRow.equipped_profile_theme || ''),
            ownerRow.cloud_synced_at,
            { dataUrl, updatedAtMs }
          )
        ) {
          restoredMedia += 1;
        }
      }
    }

    if (restoredUsers > 0 || updatedUsers > 0 || restoredRooms > 0 || restoredMedia > 0) {
      flushWalSafe('PASSIVE');
      broadcastAll('rooms:updated', {});
      broadcastAll('sellers:updated', {});
    }

    return { ok: true, restoredUsers, updatedUsers, restoredRooms, restoredMedia, staleUsersToClean };
  };

  app.post('/api/admin/cloud-restore-all', requireAdmin, (req, res) => {
    const rawUsers = Array.isArray(req.body?.users) ? (req.body.users as Array<Record<string, unknown>>) : [];
    const rawRooms = Array.isArray(req.body?.rooms) ? (req.body.rooms as Array<Record<string, unknown>>) : [];
    const rawMedia = Array.isArray(req.body?.media) ? (req.body.media as Array<Record<string, unknown>>) : [];
    res.json(restoreCloudBatchToSqlite(rawUsers, rawRooms, rawMedia));
  });

  app.post('/api/auth/admin-cloud-bootstrap', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const email = String(authUser.email || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(email) && String(authUser.role || '') !== 'admin') {
      res.status(403).json({ error: 'Authorized admin account required' });
      return;
    }
    const rawUsers = Array.isArray(req.body?.users) ? (req.body.users as Array<Record<string, unknown>>) : [];
    const rawRooms = Array.isArray(req.body?.rooms) ? (req.body.rooms as Array<Record<string, unknown>>) : [];
    const rawMedia = Array.isArray(req.body?.media) ? (req.body.media as Array<Record<string, unknown>>) : [];
    res.json(restoreCloudBatchToSqlite(rawUsers, rawRooms, rawMedia));
  });

  app.post('/api/admin/users/:id/temp-badge', requireSuperAdmin, (req, res) => {
    const targetId = String(req.params.id);
    const badgeType = String(req.body?.badgeType || '').toLowerCase();
    const hoursRaw = Number(req.body?.hours ?? 0);
    const equipRoleFrame = req.body?.equipFrame !== false;
    if (badgeType !== 'cs' && badgeType !== 'official' && badgeType !== 'guide') {
      res.status(400).json({ error: 'badgeType must be cs, official, or guide' });
      return;
    }
    const allowedDurations = [0, 24, 48, 168, 720, -1];
    if (!allowedDurations.includes(hoursRaw)) {
      res.status(400).json({ error: 'hours must be 0, 24, 48, 168 (7d), 720 (30d), or -1 (Permanent)' });
      return;
    }
    const target = getUserSafe(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const PERMANENT_UNTIL_MS = 4_102_444_800_000; // Year 2100
    const isActivating = hoursRaw !== 0;
    const untilMs = hoursRaw === -1 ? PERMANENT_UNTIL_MS : hoursRaw > 0 ? Date.now() + hoursRaw * 3600_000 : 0;
    const col =
      badgeType === 'cs' ? 'cs_badge_until' : badgeType === 'official' ? 'official_badge_until' : 'guide_badge_until';
    const label =
      badgeType === 'cs' ? 'CS (Customer Support)' : badgeType === 'official' ? 'OFFICIAL' : 'GUIDE';
    const roleFrameId =
      badgeType === 'cs' ? 'cs_frame' : badgeType === 'official' ? 'official_frame' : 'guide_frame';
    const durationText =
      hoursRaw === -1
        ? 'permanently'
        : hoursRaw === 168
        ? 'for 7 days'
        : hoursRaw === 720
        ? 'for 30 days'
        : `for ${hoursRaw}h`;

    db.prepare(`UPDATE users SET ${col} = ? WHERE id = ?`).run(untilMs, targetId);
    let assignedSpecialUid: string | null = null;
    if (isActivating && (badgeType === 'official' || badgeType === 'cs')) {
      assignedSpecialUid = assignPermanentRoyal3DigitUid(targetId, badgeType);
    }
    if (isActivating && equipRoleFrame) {
      db.prepare(
        "UPDATE users SET selected_frame_id = ?, equipped_frame = ?, frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
      ).run(roleFrameId, roleFrameId, targetId);
    } else if (!isActivating && String(target.selectedFrameId || '') === roleFrameId) {
      db.prepare(
        "UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_status = 'none', frame_equipped = 0 WHERE id = ?"
      ).run(targetId);
      syncUserSvipFrame(targetId, Number(target.svipLevel || 0));
    }

    const uidAfter = assignedSpecialUid || String(target.uniqueUid);
    recordAdminAuditLog(
      req,
      'temp_badge_update',
      `UID:${uidAfter}`,
      isActivating
        ? `Granted ${label} badge ${durationText}${assignedSpecialUid ? ` + Permanent Special ID ${assignedSpecialUid}` : ''}`
        : `Removed ${label} badge`
    );

    createAndPushNotification(
      targetId,
      'badge_update',
      isActivating ? `${label} Badge Activated` : `${label} Badge Removed`,
      isActivating
        ? `Super Admin assigned the ${label} badge & exclusive frame to your account ${durationText}.${
            assignedSpecialUid ? ` Your Permanent 3-Digit Special ID is now ${assignedSpecialUid}!` : ''
          }`
        : `Super Admin removed the ${label} badge from your User ID (${String(target.uniqueUid)}).`
    );

    const nowStamp = Date.now();
    db.prepare('UPDATE users SET admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?').run(nowStamp, nowStamp, targetId);
    flushWalSafe('PASSIVE');
    broadcastUserFrameUpdate(targetId);
    const updatedUser = getUserSafe(targetId);
    if (updatedUser) {
      sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    }
    res.json({ ok: true, user: updatedUser, assignedSpecialUid });
  });

  app.post('/api/admin/users/:id/special-uid', requireSuperAdmin, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    const rawUid = String(req.body?.customUid || '').replace(/\D/g, '');
    if (!/^\d{2,4}$/.test(rawUid)) {
      res.status(400).json({ error: 'Please enter a valid 2-digit, 3-digit, or 4-digit Special ID (e.g. 11, 33, 55, 77).' });
      return;
    }
    const target = getUserSafe(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const taken = db.prepare('SELECT id, username FROM users WHERE unique_uid = ? AND id != ?').get(rawUid, targetId) as
      | { id: string; username: string }
      | undefined;
    if (taken) {
      res.status(409).json({ error: `Special ID ${rawUid} is already assigned to ${taken.username}.` });
      return;
    }
    const assigned = assignPermanentRoyal3DigitUid(targetId, 'super_admin', rawUid);
    if (!assigned) {
      res.status(400).json({ error: 'Unable to assign special ID right now.' });
      return;
    }
    const nowStamp = Date.now();
    db.prepare('UPDATE users SET admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?').run(nowStamp, nowStamp, targetId);
    flushWalSafe('PASSIVE');
    const updatedUser = getUserSafe(targetId);
    recordAdminAuditLog(req, 'special_uid_assign', `UID:${assigned}`, `Assigned Permanent Special ID ${assigned}`);
    createAndPushNotification(
      targetId,
      'badge_update',
      `Permanent Special ID ${assigned} Unlocked`,
      `Super Admin assigned Permanent Royal Custom ID ${assigned} to your account!`
    );
    if (updatedUser) {
      sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    }
    res.json({ ok: true, user: updatedUser, assignedUid: assigned });
  });

  app.get('/api/admin/settings', requireSuperAdmin, (_req, res) => {
    res.json({
      settings: {
        dailyCheckinMin: Number(getAppSetting('daily_checkin_min', '50000')) || 50000,
        dailyCheckinMax: Number(getAppSetting('daily_checkin_max', '130000')) || 130000,
        levelCurveBase: Number(getAppSetting('level_curve_base', '1000')) || 1000,
        levelMaxCap: Number(getAppSetting('level_max_cap', '150')) || 150,
      },
    });
  });

  app.put('/api/admin/settings', requireSuperAdmin, (req, res) => {
    const body = req.body || {};
    const rawMin = Number(body.dailyCheckinMin);
    const rawMax = Number(body.dailyCheckinMax);
    const rawBase = Number(body.levelCurveBase);
    const rawCap = Number(body.levelMaxCap);

    const dailyCheckinMin = Math.max(1000, Math.min(5_000_000, Math.trunc(Number.isFinite(rawMin) ? rawMin : 50000)));
    const dailyCheckinMax = Math.max(
      dailyCheckinMin,
      Math.min(10_000_000, Math.trunc(Number.isFinite(rawMax) ? rawMax : 130000))
    );
    const levelCurveBase = Math.max(100, Math.min(100_000, Math.trunc(Number.isFinite(rawBase) ? rawBase : 1000)));
    const levelMaxCap = Math.max(50, Math.min(300, Math.trunc(Number.isFinite(rawCap) ? rawCap : 150)));

    setAppSetting('daily_checkin_min', String(dailyCheckinMin));
    setAppSetting('daily_checkin_max', String(dailyCheckinMax));
    setAppSetting('level_curve_base', String(levelCurveBase));
    setAppSetting('level_max_cap', String(levelMaxCap));

    recordAdminAuditLog(
      req,
      'settings_update',
      'app_settings',
      `Daily=${dailyCheckinMin}-${dailyCheckinMax}, Base=${levelCurveBase}, MaxLv=${levelMaxCap}`
    );

    res.json({
      settings: {
        dailyCheckinMin,
        dailyCheckinMax,
        levelCurveBase,
        levelMaxCap,
      },
    });
  });

  app.get('/api/admin/audit-logs', requireAddmanPermission('auditLogs'), (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 160')
      .all() as Record<string, unknown>[];
    res.json({
      logs: rows.map((r) => ({
        id: String(r.id),
        actorRole: String(r.actor_role),
        actorUserId: String(r.actor_user_id),
        actorName: String(r.actor_name),
        action: String(r.action),
        target: String(r.target || ''),
        details: String(r.details || ''),
        createdAt: String(r.created_at || ''),
      })),
    });
  });

  app.post('/api/admin/orders/:id/approve', requireAdmin, (req, res) => {
    const orderId = String(req.params.id);
    const adminNote = String(req.body?.note || 'Approved by Admin').trim().slice(0, 120);

    const order = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(orderId) as
      | {
          id: string;
          user_id: string;
          coins_amount: number;
          amount_display: string;
          provider: string;
          status: string;
        }
      | undefined;

    if (!order) {
      res.status(404).json({ error: 'Payment request not found' });
      return;
    }
    if (order.status === 'verified') {
      res.status(409).json({ error: 'Payment request is already approved and credited' });
      return;
    }

    const svipPointsAdded = Math.floor(order.coins_amount / 100);
    const txResult = db.transaction(() => {
      const fresh = db.prepare('SELECT svip_points, svip_level, name_color FROM users WHERE id = ?').get(order.user_id) as
        | { svip_points: number; svip_level: number; name_color: string }
        | undefined;
      const prevSvip = Number(fresh?.svip_level || 0);
      const nextPts = Number(fresh?.svip_points || 0) + svipPointsAdded;
      const unlocked = calculateSvipLevelFromPoints(nextPts);
      const nextSvip = Math.max(prevSvip, unlocked);
      const nextColor = nextSvip >= 1 && (!fresh?.name_color || fresh.name_color === '') ? 'gold' : String(fresh?.name_color || '');

      db.prepare("UPDATE payment_orders SET status = 'verified', admin_note = ? WHERE id = ?").run(adminNote, order.id);
      db.prepare('UPDATE users SET coins = coins + ?, svip_points = ?, svip_level = ?, name_color = ? WHERE id = ?').run(
        order.coins_amount,
        nextPts,
        nextSvip,
        nextColor,
        order.user_id
      );
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        order.user_id,
        'recharge',
        'coins',
        order.coins_amount,
        `Offline/Admin Approved Recharge (${order.provider.toUpperCase()} · ${order.amount_display}) · +${svipPointsAdded.toLocaleString()} SVIP Pts`
      );
      return { svipNewlyUnlocked: prevSvip < 1 && nextSvip >= 1, svipIncreased: nextSvip > prevSvip, nextSvip };
    })();

    if (txResult.svipIncreased) {
      syncUserSvipFrame(order.user_id, txResult.nextSvip);
      broadcastUserFrameUpdate(order.user_id);
      createAndPushNotification(
        order.user_id,
        'svip',
        txResult.svipNewlyUnlocked ? 'SVIP Unlocked!' : `SVIP Upgraded to SVIP ${txResult.nextSvip}!`,
        `Your offline recharge granted +${svipPointsAdded.toLocaleString()} SVIP Points and unlocked SVIP ${txResult.nextSvip} benefits & frame!`
      );
    }

    const rechargeDelivery = deliverEligibleRechargeRewardsForUser(order.user_id);
    if (rechargeDelivery.newlyDeliveredTiers.length > 0) {
      broadcastUserFrameUpdate(order.user_id);
      createAndPushNotification(
        order.user_id,
        'event_reward',
        'Recharge Event Milestone Unlocked!',
        `Approved recharge delivered rewards for ${rechargeDelivery.newlyDeliveredTiers.join(', ')}!`
      );
    }

    const updatedUser = getUserSafe(order.user_id);
    recordAdminAuditLog(
      req,
      'order_approve',
      `Order:${order.id}`,
      `Approved ${order.coins_amount.toLocaleString()} Coins (${order.amount_display}) for ${updatedUser?.uniqueUid || order.user_id}`
    );
    createAndPushNotification(
      order.user_id,
      'recharge',
      'Recharge Request Approved',
      `+${order.coins_amount.toLocaleString()} Coins (${order.amount_display}) & +${svipPointsAdded.toLocaleString()} SVIP Points credited to your wallet!`
    );
    if (updatedUser) {
      sendToUser(order.user_id, 'wallet:updated', { user: updatedUser });
    }

    res.json({
      ok: true,
      orderId: order.id,
      svipPointsAdded,
      svipNewlyUnlocked: txResult.svipNewlyUnlocked,
      unlockedSvipLevel: txResult.nextSvip,
      user: updatedUser,
      rechargeNewlyDelivered: rechargeDelivery.newlyDeliveredTiers,
    });
  });

  app.post('/api/admin/orders/:id/reject', requireAdmin, (req, res) => {
    const orderId = String(req.params.id);
    const adminNote = String(req.body?.note || 'Payment reference could not be verified').trim().slice(0, 120);

    const order = db.prepare('SELECT id, user_id, amount_display, status FROM payment_orders WHERE id = ?').get(orderId) as
      | { id: string; user_id: string; amount_display: string; status: string }
      | undefined;

    if (!order) {
      res.status(404).json({ error: 'Payment request not found' });
      return;
    }
    if (order.status === 'verified') {
      res.status(409).json({ error: 'Cannot reject an already approved payment' });
      return;
    }

    db.prepare("UPDATE payment_orders SET status = 'rejected', admin_note = ? WHERE id = ?").run(adminNote, order.id);
    recordAdminAuditLog(req, 'order_reject', `Order:${order.id}`, `Rejected (${order.amount_display}): ${adminNote}`);
    createAndPushNotification(
      order.user_id,
      'recharge',
      'Recharge Request Declined',
      `Your payment request (${order.amount_display}) was declined: ${adminNote}`
    );
    const updatedUser = getUserSafe(order.user_id);
    if (updatedUser) {
      sendToUser(order.user_id, 'wallet:updated', { user: updatedUser });
    }

    res.json({ ok: true, orderId: order.id });
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
    const targetId = String(req.params.id);
    const {
      role,
      isBanned,
      banReason = '',
      banHours = 0,
      coinsAdjust,
      svipLevel,
      selectedFrameId,
      frameEquipped,
      superAdminBadge,
    } = req.body || {};
    const target = getUserSafe(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (role === 'user' || role === 'admin') {
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
    }
    if (typeof superAdminBadge === 'boolean') {
      if (superAdminBadge) {
        db.prepare(
          "UPDATE users SET super_admin_badge = 1, selected_frame_id = 'super_admin_frame', equipped_frame = 'super_admin_frame', frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
        ).run(targetId);
        createAndPushNotification(
          targetId,
          'super_admin',
          'Super Admin Frame & Medal Activated',
          'Admin activated the exclusive Super Admin Frame, Medal, and ID Tag on your account!'
        );
      } else {
        db.prepare('UPDATE users SET super_admin_badge = 0 WHERE id = ?').run(targetId);
        if (target.selectedFrameId === 'super_admin_frame' || target.equippedFrame === 'super_admin_frame') {
          db.prepare(
            "UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_status = 'none', frame_equipped = 0 WHERE id = ?"
          ).run(targetId);
          syncUserSvipFrame(targetId, Number(target.svipLevel || 0));
        }
        createAndPushNotification(
          targetId,
          'super_admin',
          'Super Admin Frame & Badge Removed',
          'Admin removed the Super Admin Frame & ID badge from your account.'
        );
      }
      broadcastUserFrameUpdate(targetId);
    }
    if (typeof svipLevel === 'number' && Number.isFinite(svipLevel)) {
      const clamped = Math.max(0, Math.min(7, Math.trunc(svipLevel)));
      const pointsFloor = [0, 400000, 2000000, 4000000, 8000000, 14000000, 20000000, 30000000][clamped] || 0;
      db.prepare('UPDATE users SET svip_level = ?, svip_points = MAX(svip_points, ?) WHERE id = ?').run(
        clamped,
        pointsFloor,
        targetId
      );
      if (clamped >= 1 && !target.nameColor) {
        db.prepare("UPDATE users SET name_color = 'gold' WHERE id = ?").run(targetId);
      }
      syncUserSvipFrame(targetId, clamped);
      createAndPushNotification(
        targetId,
        'svip',
        `SVIP Level Updated to SVIP ${clamped}`,
        `Administrator updated your SVIP tier to SVIP ${clamped}. Unlocked frames have been synchronized.`
      );
      broadcastUserFrameUpdate(targetId);
    }
    if (typeof selectedFrameId === 'string') {
      if (selectedFrameId === '') {
        db.prepare("UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_status = 'removed', frame_equipped = 0 WHERE id = ?").run(targetId);
      } else if (selectedFrameId === 'super_admin_frame') {
        db.prepare(
          "UPDATE users SET super_admin_badge = 1, selected_frame_id = 'super_admin_frame', equipped_frame = 'super_admin_frame', frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
        ).run(targetId);
      } else {
        db.prepare("UPDATE users SET selected_frame_id = ?, equipped_frame = ?, frame_status = 'equipped', frame_equipped = 1 WHERE id = ?").run(
          selectedFrameId,
          selectedFrameId,
          targetId
        );
      }
      broadcastUserFrameUpdate(targetId);
    } else if (typeof frameEquipped === 'boolean') {
      db.prepare("UPDATE users SET frame_equipped = ?, frame_status = ? WHERE id = ?").run(
        frameEquipped ? 1 : 0,
        frameEquipped ? 'equipped' : 'removed',
        targetId
      );
      broadcastUserFrameUpdate(targetId);
    }
    if (typeof isBanned === 'boolean') {
      if (isBanned) {
        const cleanReason = String(banReason || 'Blocked by Administrator').trim().slice(0, 120);
        const hoursNum = Math.max(0, Number(banHours || 0));
        const bannedUntil = hoursNum > 0 ? Date.now() + Math.round(hoursNum * 3600 * 1000) : 0;
        const remainingText =
          hoursNum > 0
            ? `Auto-unblock in ${formatRemainingDuration(bannedUntil - Date.now())}`
            : 'Manual Admin unblock required';
        db.prepare('UPDATE users SET is_banned = 1, ban_reason = ?, banned_until = ? WHERE id = ?').run(
          cleanReason,
          bannedUntil,
          targetId
        );

        const notifBody =
          hoursNum > 0
            ? `Your User ID (${String(target.uniqueUid)}) has been blocked (${cleanReason}). It will automatically unblock in ${hoursNum} hour${hoursNum === 1 ? '' : 's'} or manually by Admin.`
            : `Your User ID (${String(target.uniqueUid)}) has been blocked (${cleanReason}). Contact Admin for manual unblock.`;

        createAndPushNotification(targetId, 'account_ban', 'User ID Blocked', notifBody);
        sendToUser(targetId, 'account:blocked', {
          reason: cleanReason || 'Your User ID has been blocked by Admin.',
          bannedUntil,
          banHours: hoursNum,
          remainingText,
        });

        // Vacate any occupied mic seats & refresh room state for remaining listeners
        const occupiedRooms = db
          .prepare('SELECT DISTINCT room_id FROM room_seats WHERE user_id = ?')
          .all(targetId) as { room_id: string }[];
        db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE user_id = ?').run(targetId);
        for (const r of occupiedRooms) {
          const snap = getRoomSnapshot(r.room_id);
          if (snap) {
            broadcastToRoom(r.room_id, 'room:state', {
              ...snap,
              listenerCount: getRoomListenerCount(r.room_id),
            });
          }
        }
        for (const c of clients) {
          if (c.userId === targetId) {
            try {
              c.ws.close();
            } catch {
              // ignore
            }
          }
        }
      } else {
        db.prepare("UPDATE users SET is_banned = 0, ban_reason = '', banned_until = 0 WHERE id = ?").run(targetId);
        createAndPushNotification(
          targetId,
          'account_unblocked',
          'User ID Unblocked',
          `Good news! Your User ID (${String(target.uniqueUid)}) has been unblocked by Administrator. You can now enter voice rooms.`
        );
      }
    }
    let adjustSvipPointsAdded = 0;
    let adjustSvipNewlyUnlocked = false;
    let adjustUnlockedSvipLevel = 0;
    if (typeof coinsAdjust === 'number' && coinsAdjust !== 0) {
      const delta = Math.trunc(coinsAdjust);
      if (delta > 0) {
        const svipPointsAdded = Math.floor(delta / 100);
        adjustSvipPointsAdded = svipPointsAdded;
        const txResult = db.transaction(() => {
          const fresh = db
            .prepare('SELECT svip_points, svip_level, name_color FROM users WHERE id = ?')
            .get(targetId) as { svip_points: number; svip_level: number; name_color: string } | undefined;
          const prevSvip = Number(fresh?.svip_level || 0);
          const nextPts = Number(fresh?.svip_points || 0) + svipPointsAdded;
          const nextSvip = Math.max(prevSvip, calculateSvipLevelFromPoints(nextPts));
          const nextColor =
            nextSvip >= 1 && (!fresh?.name_color || fresh.name_color === '')
              ? 'gold'
              : String(fresh?.name_color || '');
          db.prepare(
            'UPDATE users SET coins = coins + ?, svip_points = ?, svip_level = ?, name_color = ? WHERE id = ?'
          ).run(delta, nextPts, nextSvip, nextColor, targetId);
          db.prepare(
            'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
          ).run(
            `tx_${crypto.randomUUID()}`,
            targetId,
            'recharge',
            'coins',
            delta,
            `Admin Recharge Credit · +${svipPointsAdded.toLocaleString()} SVIP Pts`
          );
          return {
            svipNewlyUnlocked: prevSvip < 1 && nextSvip >= 1,
            svipIncreased: nextSvip > prevSvip,
            nextSvip,
          };
        })();
        adjustSvipNewlyUnlocked = txResult.svipNewlyUnlocked;
        adjustUnlockedSvipLevel = txResult.svipIncreased ? txResult.nextSvip : 0;
        if (txResult.svipIncreased) {
          syncUserSvipFrame(targetId, txResult.nextSvip);
          broadcastUserFrameUpdate(targetId);
          createAndPushNotification(
            targetId,
            'svip',
            txResult.svipNewlyUnlocked ? 'SVIP Unlocked!' : `SVIP Upgraded to SVIP ${txResult.nextSvip}!`,
            `Admin recharge added +${svipPointsAdded.toLocaleString()} SVIP Points and unlocked SVIP ${txResult.nextSvip} & frame!`
          );
        }
      } else {
        db.prepare('UPDATE users SET coins = MAX(0, coins + ?) WHERE id = ?').run(delta, targetId);
        db.prepare(
          'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(`tx_${crypto.randomUUID()}`, targetId, 'admin_adjust', 'coins', delta, 'Admin Balance Adjustment');
      }
      const refreshed = getUserSafe(targetId);
      if (refreshed) {
        sendToUser(targetId, 'wallet:updated', { user: refreshed });
      }
    }

    const nowStamp = Date.now();
    db.prepare('UPDATE users SET admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?').run(nowStamp, nowStamp, targetId);
    flushWalSafe('PASSIVE');

    recordAdminAuditLog(
      req,
      'user_update',
      `UID:${String(target.uniqueUid)}`,
      `Updated user${typeof isBanned === 'boolean' ? ` banned=${isBanned}` : ''}${typeof coinsAdjust === 'number' && coinsAdjust !== 0 ? ` coinsAdjust=${coinsAdjust}` : ''}${typeof svipLevel === 'number' ? ` svip=${svipLevel}` : ''}`
    );

    res.json({
      user: getUserSafe(targetId),
      svipPointsAdded: adjustSvipPointsAdded,
      svipNewlyUnlocked: adjustSvipNewlyUnlocked,
      unlockedSvipLevel: adjustUnlockedSvipLevel,
    });
  });

  app.post('/api/admin/send-coins', requireAdmin, (req, res) => {
    const rawQuery = String(req.body?.targetUserId || req.body?.uniqueUid || '').trim();
    const rawAmount = Number(req.body?.amount);
    const note = String(req.body?.note || '').trim().slice(0, 120);

    if (!rawQuery) {
      res.status(400).json({ error: 'Please enter a valid User ID' });
      return;
    }
    if (!Number.isFinite(rawAmount) || Math.trunc(rawAmount) <= 0 || Math.trunc(rawAmount) > 1_000_000_000) {
      res.status(400).json({ error: 'Please enter a valid coin amount between 1 and 1,000,000,000' });
      return;
    }

    const amount = Math.trunc(rawAmount);
    const targetRow = db
      .prepare(
        `SELECT id, unique_uid, username, coins
         FROM users
         WHERE unique_uid = ? OR id = ? OR LOWER(username) = LOWER(?)
         LIMIT 1`
      )
      .get(rawQuery, rawQuery, rawQuery) as
      | { id: string; unique_uid: string; username: string; coins: number }
      | undefined;

    if (!targetRow) {
      res.status(404).json({ error: `User ID "${rawQuery}" not found` });
      return;
    }

    const svipPointsAdded = Math.floor(amount / 100);
    const txDesc = note
      ? `Admin Coin Recharge (${note}) · +${svipPointsAdded.toLocaleString()} SVIP Pts`
      : `Admin Coin Recharge to ID ${targetRow.unique_uid} · +${svipPointsAdded.toLocaleString()} SVIP Pts`;

    const txResult = db.transaction(() => {
      const fresh = db
        .prepare('SELECT svip_points, svip_level, name_color FROM users WHERE id = ?')
        .get(targetRow.id) as { svip_points: number; svip_level: number; name_color: string } | undefined;
      const prevSvip = Number(fresh?.svip_level || 0);
      const nextPts = Number(fresh?.svip_points || 0) + svipPointsAdded;
      const nextSvip = Math.max(prevSvip, calculateSvipLevelFromPoints(nextPts));
      const nextColor =
        nextSvip >= 1 && (!fresh?.name_color || fresh.name_color === '')
          ? 'gold'
          : String(fresh?.name_color || '');

      db.prepare(
        'UPDATE users SET coins = coins + ?, svip_points = ?, svip_level = ?, name_color = ? WHERE id = ?'
      ).run(amount, nextPts, nextSvip, nextColor, targetRow.id);
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(`tx_${crypto.randomUUID()}`, targetRow.id, 'recharge', 'coins', amount, txDesc);

      return {
        svipNewlyUnlocked: prevSvip < 1 && nextSvip >= 1,
        svipIncreased: nextSvip > prevSvip,
        nextSvip,
      };
    })();

    if (txResult.svipIncreased) {
      syncUserSvipFrame(targetRow.id, txResult.nextSvip);
      broadcastUserFrameUpdate(targetRow.id);
      createAndPushNotification(
        targetRow.id,
        'svip',
        txResult.svipNewlyUnlocked ? 'SVIP Unlocked!' : `SVIP Upgraded to SVIP ${txResult.nextSvip}!`,
        `Admin recharge granted +${svipPointsAdded.toLocaleString()} SVIP Points and unlocked SVIP ${txResult.nextSvip} benefits & frame!`
      );
    }

    const nowStamp = Date.now();
    db.prepare('UPDATE users SET admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?').run(nowStamp, nowStamp, targetRow.id);
    flushWalSafe('PASSIVE');
    const updatedUser = getUserSafe(targetRow.id);
    recordAdminAuditLog(
      req,
      'admin_send_coins',
      `UID:${targetRow.unique_uid}`,
      `Sent ${amount.toLocaleString()} Coins${note ? ` (${note})` : ''}`
    );
    createAndPushNotification(
      targetRow.id,
      'recharge',
      'Coins & SVIP Points Received from Admin',
      `+${amount.toLocaleString()} Coins & +${svipPointsAdded.toLocaleString()} SVIP Points have been sent to your User ID (${targetRow.unique_uid})${note ? ` — ${note}` : ''}.`
    );
    if (updatedUser) {
      sendToUser(targetRow.id, 'wallet:updated', { user: updatedUser });
    }

    res.json({
      ok: true,
      user: updatedUser,
      sentAmount: amount,
      svipPointsAdded,
      svipNewlyUnlocked: txResult.svipNewlyUnlocked,
      unlockedSvipLevel: txResult.nextSvip,
      targetUid: targetRow.unique_uid,
      targetUsername: targetRow.username,
    });
  });

  // ---------------- ADMIN SVIP FRAME MANAGEMENT ----------------
  app.get('/api/admin/frames', requireAdminOrAddman, (_req, res) => {
    res.json({ frames: getSvipFramesCatalog(true, 8, true) });
  });

  app.post('/api/admin/super-admin-frame', requireAdmin, (req, res) => {
    const userQuery = String(req.body?.userQuery || '').trim();
    const enabled = req.body?.enabled !== false;
    if (!userQuery) {
      res.status(400).json({ error: 'Please enter a valid User ID number' });
      return;
    }

    const row = db
      .prepare('SELECT id, svip_level, selected_frame_id, equipped_frame FROM users WHERE unique_uid = ? OR id = ? OR LOWER(username) = LOWER(?) LIMIT 1')
      .get(userQuery, userQuery, userQuery) as
      | { id: string; svip_level: number; selected_frame_id?: string; equipped_frame?: string }
      | undefined;

    if (!row) {
      res.status(404).json({ error: `No user found matching User ID "${userQuery}"` });
      return;
    }

    let assignedSpecialUid: string | null = null;
    if (enabled) {
      db.prepare(
        "UPDATE users SET super_admin_badge = 1, selected_frame_id = 'super_admin_frame', equipped_frame = 'super_admin_frame', frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
      ).run(row.id);
      assignedSpecialUid = assignPermanentRoyal3DigitUid(row.id, 'super_admin');
      createAndPushNotification(
        row.id,
        'super_admin',
        'Super Admin Frame & Special ID Activated',
        `Admin sent and activated the Super Admin Royal Frame, Super Admin Medal, and ID Tag!${
          assignedSpecialUid ? ` Your Permanent 3-Digit Special ID is ${assignedSpecialUid}!` : ''
        }`
      );
    } else {
      db.prepare('UPDATE users SET super_admin_badge = 0 WHERE id = ?').run(row.id);
      if (row.selected_frame_id === 'super_admin_frame' || row.equipped_frame === 'super_admin_frame') {
        db.prepare(
          "UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_status = 'none', frame_equipped = 0 WHERE id = ?"
        ).run(row.id);
        syncUserSvipFrame(row.id, Number(row.svip_level || 0));
      }
      createAndPushNotification(
        row.id,
        'super_admin',
        'Super Admin Badge Removed',
        'Admin removed the Super Admin Frame, Medal, and ID Tag from your User ID.'
      );
    }

    const nowStamp = Date.now();
    db.prepare('UPDATE users SET admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?').run(nowStamp, nowStamp, row.id);
    flushWalSafe('PASSIVE');
    broadcastUserFrameUpdate(row.id);
    const updatedUser = getUserSafe(row.id);
    recordAdminAuditLog(
      req,
      'super_admin_frame',
      `UID:${String(updatedUser?.uniqueUid || userQuery)}`,
      enabled
        ? `Activated Super Admin Frame & Tag${assignedSpecialUid ? ` + Permanent ID ${assignedSpecialUid}` : ''}`
        : 'Removed Super Admin Frame & Tag'
    );
    if (updatedUser) {
      sendToUser(row.id, 'wallet:updated', { user: updatedUser });
    }
    res.json({ ok: true, user: updatedUser, enabled, assignedSpecialUid });
  });

  // Grant or Revoke the dedicated Admin Tag (Addman Tag) with separate 2-digit ID (70-89)
  app.post('/api/admin/admin-badge', requireAdmin, (req, res) => {
    const userQuery = String(req.body?.userQuery || '').trim();
    const enabled = req.body?.enabled !== false;
    if (!userQuery) {
      res.status(400).json({ error: 'Please enter a valid User ID number' });
      return;
    }
    const row = db
      .prepare('SELECT id FROM users WHERE unique_uid = ? OR id = ? OR LOWER(username) = LOWER(?) LIMIT 1')
      .get(userQuery, userQuery, userQuery) as { id: string } | undefined;
    if (!row) {
      res.status(404).json({ error: `No user found matching User ID "${userQuery}"` });
      return;
    }
    let assignedSpecialUid: string | null = null;
    db.prepare('UPDATE users SET admin_badge = ? WHERE id = ?').run(enabled ? 1 : 0, row.id);
    if (enabled) {
      assignedSpecialUid = assignPermanentRoyal3DigitUid(row.id, 'admin');
      createAndPushNotification(
        row.id,
        'badge_update',
        'ADMIN Tag Activated',
        `Admin assigned the official ADMIN Tag to your account!${assignedSpecialUid ? ` Your 2-Digit Special ID is ${assignedSpecialUid}.` : ''}`
      );
    } else {
      createAndPushNotification(row.id, 'badge_update', 'ADMIN Tag Removed', 'Admin removed the ADMIN Tag from your account.');
    }
    const nowStamp = Date.now();
    db.prepare('UPDATE users SET admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?').run(nowStamp, nowStamp, row.id);
    flushWalSafe('PASSIVE');
    broadcastUserFrameUpdate(row.id);
    const updatedUser = getUserSafe(row.id);
    if (updatedUser) sendToUser(row.id, 'wallet:updated', { user: updatedUser });
    recordAdminAuditLog(req, 'admin_badge', `UID:${String(updatedUser?.uniqueUid || userQuery)}`, enabled ? 'Granted Admin Tag' : 'Removed Admin Tag');
    res.json({ ok: true, user: updatedUser, enabled, assignedSpecialUid });
  });

  // ---------------- SUPER ADMIN CONSOLE PANEL (STRICTLY FOR SUPER ADMIN TAG HOLDERS) ----------------
  const requireSuperAdminTag = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    requireAuth(req, res, () => {
      const authUser = (req as AuthedRequest).authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const row = db
        .prepare('SELECT id, role, super_admin_badge FROM users WHERE id = ?')
        .get(String(authUser.id)) as { id: string; role?: string; super_admin_badge?: number } | undefined;
      if (!row || (Number(row.super_admin_badge || 0) !== 1 && row.role !== 'admin')) {
        res.status(403).json({ error: 'Access denied: Super Admin Tag required.' });
        return;
      }
      next();
    });
  };

  app.get('/api/super-admin-console/search', requireSuperAdminTag, (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 64);
    const rows = q
      ? (db
          .prepare(
            `SELECT id FROM users
             WHERE unique_uid = ? OR original_unique_uid = ? OR LOWER(username) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?)
             ORDER BY created_at DESC LIMIT 25`
          )
          .all(q, q, `%${q}%`, `%${q}%`) as { id: string }[])
      : (db.prepare('SELECT id FROM users ORDER BY created_at DESC LIMIT 25').all() as { id: string }[]);
    const users = rows.map((r) => getUserSafe(r.id)).filter(Boolean);
    res.json({ users });
  });

  app.post('/api/super-admin-console/users/:id/ban-48h', requireSuperAdminTag, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    const actor = (req as AuthedRequest).authUser!;
    if (targetId === String(actor.id)) {
      res.status(400).json({ error: 'You cannot ban your own account.' });
      return;
    }
    const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(targetId) as { id: string; role?: string } | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const reason = String(req.body?.reason || 'Banned 48 hours by Super Admin Console').trim().slice(0, 160);
    const untilMs = Date.now() + 48 * 3600_000;
    db.prepare('UPDATE users SET is_banned = 1, ban_reason = ?, banned_until = ? WHERE id = ?').run(reason, untilMs, targetId);
    flushWalSafe('PASSIVE');
    const updatedUser = getUserSafe(targetId);
    sendToUser(targetId, 'account:banned', { reason, bannedUntil: untilMs });
    res.json({ ok: true, user: updatedUser });
  });

  app.post('/api/super-admin-console/users/:id/unban', requireSuperAdminTag, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    const target = db.prepare('SELECT id FROM users WHERE id = ?').get(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    db.prepare("UPDATE users SET is_banned = 0, ban_reason = '', banned_until = 0 WHERE id = ?").run(targetId);
    flushWalSafe('PASSIVE');
    const updatedUser = getUserSafe(targetId);
    if (updatedUser) sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    res.json({ ok: true, user: updatedUser });
  });

  app.post('/api/super-admin-console/users/:id/remove-dp', requireSuperAdminTag, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    const target = db.prepare('SELECT id, avatar_url FROM users WHERE id = ?').get(targetId) as
      | { id: string; avatar_url?: string }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const prevAvatar = String(target.avatar_url || '');
    db.prepare("UPDATE users SET avatar_url = '/assets/logos/rumi_star_flame.jpg' WHERE id = ?").run(targetId);
    if (prevAvatar.startsWith('/uploads/')) {
      try {
        const oldPath = path.resolve(uploadsDir, path.basename(prevAvatar));
        if (oldPath.startsWith(uploadsDir + path.sep) && fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // ignore
      }
      deletePersistedUploadedMedia(prevAvatar);
    }
    flushWalSafe('PASSIVE');
    broadcastUserFrameUpdate(targetId);
    const updatedUser = getUserSafe(targetId);
    if (updatedUser) sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    res.json({ ok: true, user: updatedUser });
  });

  app.post('/api/super-admin-console/users/:id/official', requireSuperAdminTag, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    const enabled = req.body?.enabled !== false;
    const target = db
      .prepare('SELECT id, svip_level, selected_frame_id, equipped_frame FROM users WHERE id = ?')
      .get(targetId) as { id: string; svip_level: number; selected_frame_id?: string; equipped_frame?: string } | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    let assignedSpecialUid: string | null = null;
    if (enabled) {
      db.prepare(
        "UPDATE users SET official_badge_until = ?, selected_frame_id = 'official_frame', equipped_frame = 'official_frame', frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
      ).run(PERMANENT_SPECIAL_UID_EXPIRES_MS, targetId);
      assignedSpecialUid = assignPermanentRoyal3DigitUid(targetId, 'official');
    } else {
      db.prepare('UPDATE users SET official_badge_until = 0 WHERE id = ?').run(targetId);
      if (target.selected_frame_id === 'official_frame' || target.equipped_frame === 'official_frame') {
        db.prepare("UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_status = 'none', frame_equipped = 0 WHERE id = ?").run(targetId);
        syncUserSvipFrame(targetId, Number(target.svip_level || 0));
      }
    }
    flushWalSafe('PASSIVE');
    broadcastUserFrameUpdate(targetId);
    const updatedUser = getUserSafe(targetId);
    if (updatedUser) sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    res.json({ ok: true, user: updatedUser, assignedSpecialUid });
  });

  app.post('/api/super-admin-console/users/:id/cs-frame', requireSuperAdminTag, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    const enabled = req.body?.enabled !== false;
    const target = db
      .prepare('SELECT id, svip_level, selected_frame_id, equipped_frame FROM users WHERE id = ?')
      .get(targetId) as { id: string; svip_level: number; selected_frame_id?: string; equipped_frame?: string } | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    let assignedSpecialUid: string | null = null;
    if (enabled) {
      db.prepare(
        "UPDATE users SET cs_badge_until = ?, selected_frame_id = 'cs_frame', equipped_frame = 'cs_frame', frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
      ).run(PERMANENT_SPECIAL_UID_EXPIRES_MS, targetId);
      assignedSpecialUid = assignPermanentRoyal3DigitUid(targetId, 'cs');
    } else {
      db.prepare('UPDATE users SET cs_badge_until = 0 WHERE id = ?').run(targetId);
      if (target.selected_frame_id === 'cs_frame' || target.equipped_frame === 'cs_frame') {
        db.prepare("UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_status = 'none', frame_equipped = 0 WHERE id = ?").run(targetId);
        syncUserSvipFrame(targetId, Number(target.svip_level || 0));
      }
    }
    flushWalSafe('PASSIVE');
    broadcastUserFrameUpdate(targetId);
    const updatedUser = getUserSafe(targetId);
    if (updatedUser) sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    res.json({ ok: true, user: updatedUser, assignedSpecialUid });
  });

  app.patch('/api/super-admin-console/users/:id/profile', requireSuperAdminTag, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    const target = db.prepare('SELECT id, country, gender FROM users WHERE id = ?').get(targetId) as
      | { id: string; country?: string; gender?: string }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const nextCountry =
      typeof req.body?.country === 'string' && req.body.country.trim()
        ? req.body.country.trim().slice(0, 48)
        : String(target.country || 'Pakistan');
    const rawGender = typeof req.body?.gender === 'string' ? req.body.gender.trim() : '';
    const allowedGenders = new Set(['Male', 'Female', 'Other']);
    const nextGender = allowedGenders.has(rawGender) ? rawGender : String(target.gender || 'Male');

    db.prepare('UPDATE users SET country = ?, gender = ? WHERE id = ?').run(nextCountry, nextGender, targetId);
    flushWalSafe('PASSIVE');
    const updatedUser = getUserSafe(targetId);
    if (updatedUser) sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    res.json({ ok: true, user: updatedUser });
  });

  app.get('/api/admin/official-frame/holders', requireAdminOrAddman, (_req, res) => {
    const nowMs = Date.now();
    const holders = db
      .prepare(
        `SELECT id, unique_uid, username, avatar_url, svip_level, official_badge_until, selected_frame_id, equipped_frame, frame_equipped
         FROM users
         WHERE COALESCE(official_badge_until, 0) > ? OR (frame_equipped = 1 AND (selected_frame_id = 'official_frame' OR equipped_frame = 'official_frame'))
         ORDER BY official_badge_until DESC, username ASC`
      )
      .all(nowMs) as Array<Record<string, unknown>>;
    res.json({
      holders: holders.map((u) => ({
        id: String(u.id),
        uniqueUid: String(u.unique_uid),
        username: String(u.username),
        avatarUrl: String(u.avatar_url || ''),
        svipLevel: Number(u.svip_level || 0),
        officialBadgeUntil: Number(u.official_badge_until || 0),
      })),
    });
  });

  app.post('/api/admin/official-frame', requireAdminOrAddman, (req, res) => {
    const userQuery = String(req.body?.userQuery || '').trim();
    const enabled = req.body?.enabled !== false;
    const hoursRaw = req.body?.hours !== undefined ? Number(req.body.hours) : enabled ? -1 : 0;
    if (!userQuery) {
      res.status(400).json({ error: 'Please enter a valid User ID number' });
      return;
    }

    const row = db
      .prepare(
        'SELECT id, svip_level, selected_frame_id, equipped_frame FROM users WHERE unique_uid = ? OR id = ? OR LOWER(username) = LOWER(?) LIMIT 1'
      )
      .get(userQuery, userQuery, userQuery) as
      | { id: string; svip_level: number; selected_frame_id?: string; equipped_frame?: string }
      | undefined;

    if (!row) {
      res.status(404).json({ error: `No user found matching User ID "${userQuery}"` });
      return;
    }

    const PERMANENT_UNTIL_MS = 4_102_444_800_000; // Year 2100
    const allowedDurations = [0, 24, 48, 168, 720, -1];
    const safeHours = allowedDurations.includes(hoursRaw) ? hoursRaw : enabled ? -1 : 0;

    let assignedSpecialUid: string | null = null;
    if (enabled && safeHours !== 0) {
      const untilMs = safeHours === -1 ? PERMANENT_UNTIL_MS : Date.now() + safeHours * 3600_000;
      const durationText =
        safeHours === -1
          ? 'permanently'
          : safeHours === 168
          ? 'for 7 days'
          : safeHours === 720
          ? 'for 30 days'
          : `for ${safeHours}h`;
      db.prepare(
        "UPDATE users SET official_badge_until = ?, selected_frame_id = 'official_frame', equipped_frame = 'official_frame', frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
      ).run(untilMs, row.id);
      assignedSpecialUid = assignPermanentRoyal3DigitUid(row.id, 'official');
      createAndPushNotification(
        row.id,
        'badge_update',
        'OFFICIAL Frame, Tag & Special ID Activated',
        `Admin sent the exclusive OFFICIAL Royal Winged Frame & OFFICIAL Tag (${durationText}).${
          assignedSpecialUid ? ` Your Permanent 3-Digit Special ID is ${assignedSpecialUid}!` : ''
        }`
      );
    } else {
      db.prepare('UPDATE users SET official_badge_until = 0 WHERE id = ?').run(row.id);
      if (row.selected_frame_id === 'official_frame' || row.equipped_frame === 'official_frame') {
        db.prepare(
          "UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_status = 'none', frame_equipped = 0 WHERE id = ?"
        ).run(row.id);
        syncUserSvipFrame(row.id, Number(row.svip_level || 0));
      }
      createAndPushNotification(
        row.id,
        'badge_update',
        'OFFICIAL Frame & Tag Removed',
        'Admin removed the OFFICIAL Royal Frame & OFFICIAL Tag from your User ID.'
      );
    }

    const nowStamp = Date.now();
    db.prepare('UPDATE users SET admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?').run(nowStamp, nowStamp, row.id);
    flushWalSafe('PASSIVE');
    broadcastUserFrameUpdate(row.id);
    const updatedUser = getUserSafe(row.id);
    recordAdminAuditLog(
      req,
      'official_frame',
      `UID:${String(updatedUser?.uniqueUid || userQuery)}`,
      enabled && safeHours !== 0
        ? `Activated Official Royal Frame & OFFICIAL Tag${assignedSpecialUid ? ` + Permanent ID ${assignedSpecialUid}` : ''}`
        : 'Removed Official Royal Frame & OFFICIAL Tag'
    );
    if (updatedUser) {
      sendToUser(row.id, 'wallet:updated', { user: updatedUser });
    }
    res.json({ ok: true, user: updatedUser, enabled: enabled && safeHours !== 0 });
  });

  // ---------------- ADMIN OFFLINE COIN SELLER MANAGEMENT ----------------
  app.get('/api/admin/coin-sellers', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.country, u.svip_level, u.user_level,
                u.seller_whatsapp, u.seller_orders_3d, u.seller_coins, u.seller_assigned_total,
                u.seller_frozen, u.seller_password_hash, u.seller_added_at,
                COALESCE((SELECT SUM(coins_amount) FROM coin_seller_transactions t WHERE t.seller_id = u.id), 0) as total_transferred
         FROM users u
         WHERE u.coin_seller_badge = 1
         ORDER BY u.seller_added_at DESC, u.username ASC`
      )
      .all() as Record<string, unknown>[];

    const txRows = db
      .prepare(
        `SELECT t.*, ru.avatar_url as receiver_avatar
         FROM coin_seller_transactions t
         LEFT JOIN users ru ON ru.id = t.receiver_id
         ORDER BY t.created_at DESC
         LIMIT 200`
      )
      .all() as Record<string, unknown>[];

    res.json({
      sellers: rows.map((r) => ({
        id: String(r.id),
        uniqueUid: String(r.unique_uid),
        username: String(r.username),
        avatarUrl: String(r.avatar_url || ''),
        country: String(r.country || 'Pakistan'),
        svipLevel: Number(r.svip_level || 0),
        userLevel: Number(r.user_level || 1),
        whatsappNumber: String(r.seller_whatsapp || ''),
        orders3d: Number(r.seller_orders_3d || 0),
        sellerCoins: Number(r.seller_coins || 0),
        sellerAssignedTotal: Number(r.seller_assigned_total || 0),
        totalTransferred: Number(r.total_transferred || 0),
        isFrozen: Boolean(Number(r.seller_frozen || 0)),
        hasPassword: Boolean(String(r.seller_password_hash || '').trim()),
        addedAt: String(r.seller_added_at || ''),
      })),
      transactions: txRows.map(mapCoinSellerTxRow),
    });
  });

  app.post('/api/admin/coin-sellers', requireAdmin, (req, res) => {
    const userQuery = String(req.body?.userQuery || '').trim();
    const rawWa = String(req.body?.whatsappNumber || '').trim();
    const orders3d = Math.max(0, Math.trunc(Number(req.body?.orders3d || 0)));
    const initialCoins = Math.max(0, Math.trunc(Number(req.body?.initialCoins || 0)));
    const initialPassword = String(req.body?.initialPassword || '');

    if (!userQuery) {
      res.status(400).json({ error: 'Enter User ID number or Username' });
      return;
    }
    const cleanWhatsapp = normalizeSellerWhatsapp(rawWa);
    if (!cleanWhatsapp) {
      res.status(400).json({ error: 'Enter a valid WhatsApp number (e.g. +92-3118285787)' });
      return;
    }
    if (initialPassword && (initialPassword.length < 6 || initialPassword.length > 64)) {
      res.status(400).json({ error: 'Optional Seller Password must be 6 to 64 characters' });
      return;
    }

    const target = db
      .prepare('SELECT id, coin_seller_badge, seller_added_at, seller_password_hash FROM users WHERE unique_uid = ? OR id = ? OR LOWER(username) = LOWER(?) LIMIT 1')
      .get(userQuery, userQuery, userQuery) as
      | { id: string; coin_seller_badge?: number; seller_added_at?: string; seller_password_hash?: string }
      | undefined;

    if (!target) {
      res.status(404).json({ error: `No user found matching "${userQuery}"` });
      return;
    }

    const wasAlreadySeller = Number(target.coin_seller_badge || 0) === 1;
    const nowIso = target.seller_added_at || new Date().toISOString();
    const nextPassHash = initialPassword ? hashSellerPassword(initialPassword) : String(target.seller_password_hash || '');

    db.transaction(() => {
      db.prepare(
        `UPDATE users
         SET coin_seller_badge = 1,
             seller_whatsapp = ?,
             seller_orders_3d = ?,
             seller_frozen = 0,
             seller_added_at = ?,
             seller_password_hash = ?,
             selected_frame_id = 'coin_seller_frame',
             equipped_frame = 'coin_seller_frame',
             frame_status = 'equipped',
             frame_equipped = 1
         WHERE id = ?`
      ).run(cleanWhatsapp, orders3d, nowIso, nextPassHash, target.id);

      if (initialCoins > 0) {
        db.prepare(
          'UPDATE users SET seller_coins = COALESCE(seller_coins, 0) + ?, seller_assigned_total = COALESCE(seller_assigned_total, 0) + ? WHERE id = ?'
        ).run(initialCoins, initialCoins, target.id);
      }
    })();

    createAndPushNotification(
      target.id,
      'coin_seller',
      wasAlreadySeller ? 'Coin Seller Details Updated' : 'Official Coin Seller Approved',
      wasAlreadySeller
        ? `Admin updated your Official Coin Seller profile & Saller Frame${initialCoins > 0 ? ` (+${initialCoins.toLocaleString()} Seller Coins assigned)` : ''}.`
        : `You have been approved as an Official RUMI STAR Offline Coin Seller! Your exclusive Coin Seller Frame & Tag are now active on your ID.`
    );
    const nowStamp = Date.now();
    db.prepare('UPDATE users SET admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?').run(nowStamp, nowStamp, target.id);
    flushWalSafe('PASSIVE');
    broadcastUserFrameUpdate(target.id);
    const updatedUser = getUserSafe(target.id);
    recordAdminAuditLog(
      req,
      wasAlreadySeller ? 'coin_seller_update' : 'coin_seller_add',
      `UID:${String(updatedUser?.uniqueUid || userQuery)}`,
      `WhatsApp=${cleanWhatsapp}, initialCoins=${initialCoins}`
    );
    if (updatedUser) sendToUser(target.id, 'wallet:updated', { user: updatedUser });
    broadcastAll('sellers:updated', { reason: 'admin_save', sellerId: target.id });
    res.json({ ok: true, user: updatedUser });
  });

  app.delete('/api/admin/coin-sellers/:id', requireAdmin, (req, res) => {
    const targetId = String(req.params.id);
    const target = getUserSafe(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    // Preserves coin_seller_transactions audit trail while revoking Coin Seller status & badge
    const nowStamp = Date.now();
    db.prepare(
      "UPDATE users SET coin_seller_badge = 0, seller_frozen = 0, admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?"
    ).run(nowStamp, nowStamp, targetId);
    db.prepare(
      "UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_status = 'none', frame_equipped = 0 WHERE id = ? AND (selected_frame_id = 'coin_seller_frame' OR equipped_frame = 'coin_seller_frame')"
    ).run(targetId);
    syncUserSvipFrame(targetId, Number(target.svipLevel || 0));
    flushWalSafe('PASSIVE');

    createAndPushNotification(
      targetId,
      'coin_seller',
      'Coin Seller Access Removed',
      'Admin removed your Official Coin Seller status and badge.'
    );
    broadcastUserFrameUpdate(targetId);
    const updatedUser = getUserSafe(targetId);
    if (updatedUser) sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    broadcastAll('sellers:updated', { reason: 'admin_remove', sellerId: targetId });
    res.json({ ok: true, user: updatedUser });
  });

  app.post('/api/admin/coin-sellers/:id/coins', requireAdmin, (req, res) => {
    const targetId = String(req.params.id);
    const amount = Math.trunc(Number(req.body?.amount || 0));
    const mode = String(req.body?.mode || 'add') as 'add' | 'deduct' | 'set';
    if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000_000) {
      res.status(400).json({ error: 'Enter a valid coin amount' });
      return;
    }
    const row = db
      .prepare('SELECT id, coin_seller_badge, seller_coins, seller_assigned_total FROM users WHERE id = ?')
      .get(targetId) as { id: string; coin_seller_badge?: number; seller_coins?: number; seller_assigned_total?: number } | undefined;
    if (!row || Number(row.coin_seller_badge || 0) !== 1) {
      res.status(404).json({ error: 'Active Coin Seller not found' });
      return;
    }

    const currentCoins = Number(row.seller_coins || 0);
    const currentAssigned = Number(row.seller_assigned_total || 0);
    let nextCoins = currentCoins;
    let nextAssigned = currentAssigned;

    if (mode === 'add') {
      nextCoins = currentCoins + amount;
      nextAssigned = currentAssigned + amount;
    } else if (mode === 'deduct') {
      nextCoins = Math.max(0, currentCoins - amount);
    } else if (mode === 'set') {
      nextCoins = amount;
      if (amount > currentCoins) {
        nextAssigned = currentAssigned + (amount - currentCoins);
      }
    }

    const nowStamp = Date.now();
    db.prepare('UPDATE users SET seller_coins = ?, seller_assigned_total = ?, admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?').run(
      nextCoins,
      nextAssigned,
      nowStamp,
      nowStamp,
      targetId
    );
    flushWalSafe('PASSIVE');
    createAndPushNotification(
      targetId,
      'coin_seller',
      'Seller Coin Balance Updated',
      `Admin updated your Coin Seller inventory balance to ${nextCoins.toLocaleString()} coins.`
    );
    const updatedUser = getUserSafe(targetId);
    recordAdminAuditLog(
      req,
      'coin_seller_coins',
      `UID:${String(updatedUser?.uniqueUid || targetId)}`,
      `mode=${mode}, amount=${amount}, nextBalance=${nextCoins}`
    );
    if (updatedUser) sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    broadcastAll('sellers:updated', { reason: 'admin_coins', sellerId: targetId });
    res.json({ ok: true, sellerCoins: nextCoins, sellerAssignedTotal: nextAssigned, user: updatedUser });
  });

  app.post('/api/admin/coin-sellers/:id/freeze', requireAdmin, (req, res) => {
    const targetId = String(req.params.id);
    const frozen = Boolean(req.body?.frozen);
    const row = db.prepare('SELECT id, coin_seller_badge FROM users WHERE id = ?').get(targetId) as
      | { id: string; coin_seller_badge?: number }
      | undefined;
    if (!row || Number(row.coin_seller_badge || 0) !== 1) {
      res.status(404).json({ error: 'Coin Seller not found' });
      return;
    }
    const nowStamp = Date.now();
    db.prepare('UPDATE users SET seller_frozen = ?, admin_updated_at = ?, cloud_synced_at = ? WHERE id = ?').run(
      frozen ? 1 : 0,
      nowStamp,
      nowStamp,
      targetId
    );
    flushWalSafe('PASSIVE');
    createAndPushNotification(
      targetId,
      'coin_seller',
      frozen ? 'Coin Seller Access Paused' : 'Coin Seller Access Reactivated',
      frozen
        ? 'Admin temporarily paused your Coin Seller transfers.'
        : 'Admin reactivated your Coin Seller transfers.'
    );
    const updatedUser = getUserSafe(targetId);
    if (updatedUser) sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    broadcastAll('sellers:updated', { reason: 'admin_freeze', sellerId: targetId });
    res.json({ ok: true, frozen, user: updatedUser });
  });

  app.post('/api/admin/coin-sellers/:id/reset-password', requireAdmin, (req, res) => {
    const targetId = String(req.params.id);
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword && (newPassword.length < 6 || newPassword.length > 64)) {
      res.status(400).json({ error: 'Temporary password must be 6 to 64 characters' });
      return;
    }
    const row = db.prepare('SELECT id, coin_seller_badge FROM users WHERE id = ?').get(targetId) as
      | { id: string; coin_seller_badge?: number }
      | undefined;
    if (!row || Number(row.coin_seller_badge || 0) !== 1) {
      res.status(404).json({ error: 'Coin Seller not found' });
      return;
    }
    const nextHash = newPassword ? hashSellerPassword(newPassword) : '';
    db.prepare('UPDATE users SET seller_password_hash = ? WHERE id = ?').run(nextHash, targetId);
    createAndPushNotification(
      targetId,
      'coin_seller',
      'Seller Password Reset',
      newPassword
        ? 'Admin set a new temporary password for your Coin Seller Dashboard.'
        : 'Admin reset your Coin Seller password. Open your Coin Seller menu to set a new password.'
    );
    const updatedUser = getUserSafe(targetId);
    if (updatedUser) sendToUser(targetId, 'wallet:updated', { user: updatedUser });
    res.json({ ok: true, cleared: !newPassword });
  });

  app.post('/api/admin/frames', requireAdminOrAddman, (req, res) => {
    const {
      name,
      svipLevel = 1,
      primaryColor = '#fbbf24',
      glowColor = 'rgba(251, 191, 36, 0.75)',
      animationStyle = 'crown_glow',
      isEnabled = true,
      assetUrl,
      assetDataUrl,
    } = req.body || {};

    const cleanName = String(name || '').trim().slice(0, 48);
    if (!cleanName) {
      res.status(400).json({ error: 'Frame name is required' });
      return;
    }
    const levelNum = Math.max(1, Math.min(7, Math.trunc(Number(svipLevel || 1))));
    let finalAssetUrl = String(assetUrl || '').trim();
    if (typeof assetDataUrl === 'string' && assetDataUrl.startsWith('data:image/')) {
      const saved = saveFrameAssetFromDataUrl(assetDataUrl);
      if (!saved) {
        res.status(400).json({ error: 'Invalid PNG/WebP frame asset (max 3.5MB)' });
        return;
      }
      finalAssetUrl = saved;
    }
    if (!finalAssetUrl) {
      finalAssetUrl = getDefaultSvipFrameUrl(levelNum);
    }

    const id = `svip_custom_${crypto.randomUUID().slice(0, 8)}`;
    const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 7) as m FROM svip_frames').get() as { m: number };
    db.prepare(
      `INSERT INTO svip_frames (id, name, svip_level, asset_url, primary_color, glow_color, animation_style, is_enabled, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      cleanName,
      levelNum,
      finalAssetUrl,
      String(primaryColor || '#fbbf24').slice(0, 32),
      String(glowColor || 'rgba(251,191,36,0.75)').slice(0, 64),
      String(animationStyle || 'crown_glow').slice(0, 32),
      isEnabled ? 1 : 0,
      Number(maxSort.m || 7) + 1
    );

    const row = db.prepare('SELECT * FROM svip_frames WHERE id = ?').get(id) as Record<string, unknown>;
    recordAdminAuditLog(req, 'frame_create', id, `Created frame ${cleanName} (SVIP ${levelNum})`);
    broadcastAll('frames:catalog_updated', { frames: getSvipFramesCatalog(false, 0) });
    res.status(201).json({ frame: mapSvipFrameRow(row, 7) });
  });

  app.patch('/api/admin/frames/:id', requireAdminOrAddman, (req, res) => {
    const frameId = String(req.params.id);
    const existing = db.prepare('SELECT * FROM svip_frames WHERE id = ?').get(frameId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Frame not found' });
      return;
    }

    const body = req.body || {};
    const name = body.name !== undefined ? String(body.name).trim().slice(0, 48) : String(existing.name);
    const svipLevel = SPECIAL_ROLE_FRAME_SET.has(frameId)
      ? Number(existing.svip_level)
      : body.svipLevel !== undefined
      ? Math.max(1, Math.min(7, Math.trunc(Number(body.svipLevel))))
      : Number(existing.svip_level);
    const primaryColor =
      body.primaryColor !== undefined ? String(body.primaryColor).slice(0, 32) : String(existing.primary_color);
    const glowColor =
      body.glowColor !== undefined ? String(body.glowColor).slice(0, 64) : String(existing.glow_color);
    const animationStyle =
      body.animationStyle !== undefined ? String(body.animationStyle).slice(0, 32) : String(existing.animation_style);
    const isEnabled =
      typeof body.isEnabled === 'boolean' ? (body.isEnabled ? 1 : 0) : Number(existing.is_enabled);

    let assetUrl = body.assetUrl !== undefined ? String(body.assetUrl).trim() : String(existing.asset_url);
    if (typeof body.assetDataUrl === 'string' && body.assetDataUrl.startsWith('data:image/')) {
      const saved = saveFrameAssetFromDataUrl(body.assetDataUrl);
      if (!saved) {
        res.status(400).json({ error: 'Invalid PNG/WebP frame asset (max 3.5MB)' });
        return;
      }
      assetUrl = saved;
    }

    db.prepare(
      `UPDATE svip_frames
       SET name = ?, svip_level = ?, asset_url = ?, primary_color = ?, glow_color = ?, animation_style = ?, is_enabled = ?
       WHERE id = ?`
    ).run(name || String(existing.name), svipLevel, assetUrl, primaryColor, glowColor, animationStyle, isEnabled, frameId);

    const updated = db.prepare('SELECT * FROM svip_frames WHERE id = ?').get(frameId) as Record<string, unknown>;
    recordAdminAuditLog(req, 'frame_update', frameId, `Updated frame ${name || String(existing.name)}`);
    broadcastAll('frames:catalog_updated', { frames: getSvipFramesCatalog(false, 0) });
    res.json({ frame: mapSvipFrameRow(updated, 7, { superAdmin: true, official: true, cs: true, guide: true, coinSeller: true }) });
  });

  app.delete('/api/admin/frames/:id', requireAdminOrAddman, (req, res) => {
    const frameId = String(req.params.id);
    if (frameId.startsWith('svip_frame_') || SPECIAL_ROLE_FRAME_SET.has(frameId)) {
      res.status(400).json({ error: 'Built-in frames can be disabled or revoked by User ID, not deleted.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM svip_frames WHERE id = ?').get(frameId);
    if (!existing) {
      res.status(404).json({ error: 'Frame not found' });
      return;
    }
    const affectedUsers = db
      .prepare('SELECT id, svip_level FROM users WHERE selected_frame_id = ? OR equipped_frame = ?')
      .all(frameId, frameId) as { id: string; svip_level: number }[];
    db.prepare('DELETE FROM svip_frames WHERE id = ?').run(frameId);
    for (const u of affectedUsers) {
      db.prepare("UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_equipped = 0, frame_status = 'none' WHERE id = ?").run(u.id);
      syncUserSvipFrame(u.id, u.svip_level);
      broadcastUserFrameUpdate(u.id);
    }
    recordAdminAuditLog(req, 'frame_delete', frameId, 'Deleted custom frame');
    broadcastAll('frames:catalog_updated', { frames: getSvipFramesCatalog(false, 0) });
    res.json({ ok: true });
  });

  // ---------------- HOME BANNER MANAGEMENT (DYNAMIC + DRAFT/PUBLISH + ROUTING) ----------------
  app.get('/api/banners', (_req, res) => {
    res.json({ banners: getHomeBanners(true) });
  });

  app.get('/api/admin/banners', requireAddmanPermission('banners'), (_req, res) => {
    res.json({ banners: getHomeBanners(false) });
  });

  app.post('/api/admin/banners', requireAddmanPermission('banners'), (req, res) => {
    const body = req.body || {};
    const dataUrls: string[] = [];
    if (typeof body.imageDataUrl === 'string' && body.imageDataUrl.trim()) {
      dataUrls.push(body.imageDataUrl.trim());
    }
    if (Array.isArray(body.images)) {
      for (const item of body.images) {
        if (typeof item === 'string' && item.trim()) {
          dataUrls.push(item.trim());
        } else if (item && typeof item === 'object' && typeof (item as { dataUrl?: unknown }).dataUrl === 'string') {
          dataUrls.push(String((item as { dataUrl: string }).dataUrl).trim());
        }
      }
    }

    if (dataUrls.length === 0) {
      res.status(400).json({ error: 'Please select at least one banner photo to upload.' });
      return;
    }

    const title = String(body.title || '').trim().slice(0, 80);
    const description = String(body.description || '').trim().slice(0, 260);
    const bannerType = ['weekly_star', 'recharge_event', 'room_target', 'christmas_event', 'custom'].includes(String(body.bannerType))
      ? String(body.bannerType)
      : 'custom';
    const targetView = ['weekly_star', 'recharge_event', 'room_target', 'christmas_event', 'none'].includes(String(body.targetView))
      ? String(body.targetView)
      : bannerType === 'custom'
      ? 'none'
      : bannerType;
    const status = body.status === 'draft' ? 'draft' : 'published';

    const maxOrderRow = db
      .prepare('SELECT COALESCE(MAX(display_order), 0) as m FROM home_banners')
      .get() as { m: number };
    let nextOrder = Number(maxOrderRow?.m || 0) + 1;

    const created: ReturnType<typeof mapHomeBannerRow>[] = [];
    const insertStmt = db.prepare(
      `INSERT INTO home_banners (id, image_url, is_active, display_order, title, description, banner_type, target_view, status)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)`
    );

    for (const dataUrl of dataUrls) {
      const savedUrl = saveBannerImageFromDataUrl(dataUrl);
      if (!savedUrl) {
        res.status(400).json({ error: 'Invalid banner image format or file exceeds 10MB.' });
        return;
      }
      const id = `bnr_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
      insertStmt.run(id, savedUrl, nextOrder, title, description, bannerType, targetView, status);
      const row = db.prepare('SELECT * FROM home_banners WHERE id = ?').get(id) as Record<string, unknown>;
      created.push(mapHomeBannerRow(row));
      nextOrder += 1;
    }

    recordAdminAuditLog(req, 'banner_upload', 'home_banners', `Uploaded ${created.length} banner(s) (${status})`);
    broadcastAll('banners:updated', { banners: getHomeBanners(true) });
    res.status(201).json({ created, banners: getHomeBanners(false) });
  });

  app.patch('/api/admin/banners/:id', requireAddmanPermission('banners'), (req, res) => {
    const bannerId = String(req.params.id);
    const existing = db.prepare('SELECT * FROM home_banners WHERE id = ?').get(bannerId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Banner not found' });
      return;
    }

    const body = req.body || {};
    const nextIsActive =
      typeof body.isActive === 'boolean' ? (body.isActive ? 1 : 0) : Number(existing.is_active);
    const nextDisplayOrder =
      body.displayOrder !== undefined && Number.isFinite(Number(body.displayOrder))
        ? Math.max(1, Math.trunc(Number(body.displayOrder)))
        : Number(existing.display_order);
    const nextTitle = body.title !== undefined ? String(body.title).trim().slice(0, 80) : String(existing.title || '');
    const nextDescription =
      body.description !== undefined ? String(body.description).trim().slice(0, 260) : String(existing.description || '');
    const nextBannerType =
      body.bannerType && ['weekly_star', 'recharge_event', 'room_target', 'christmas_event', 'custom'].includes(String(body.bannerType))
        ? String(body.bannerType)
        : String(existing.banner_type || 'custom');
    const nextTargetView =
      body.targetView && ['weekly_star', 'recharge_event', 'room_target', 'christmas_event', 'none'].includes(String(body.targetView))
        ? String(body.targetView)
        : String(existing.target_view || 'none');
    const nextStatus = body.status === 'draft' ? 'draft' : body.status === 'published' ? 'published' : String(existing.status || 'published');

    let nextImageUrl = String(existing.image_url || '');
    const oldImgUrl = nextImageUrl;
    if (typeof body.imageDataUrl === 'string' && body.imageDataUrl.trim()) {
      const savedUrl = saveBannerImageFromDataUrl(body.imageDataUrl.trim());
      if (!savedUrl) {
        res.status(400).json({ error: 'Invalid banner image format or file exceeds 10MB.' });
        return;
      }
      nextImageUrl = savedUrl;
    }

    db.prepare(
      `UPDATE home_banners
       SET image_url = ?, is_active = ?, display_order = ?, title = ?, description = ?, banner_type = ?, target_view = ?, status = ?
       WHERE id = ?`
    ).run(nextImageUrl, nextIsActive, nextDisplayOrder, nextTitle, nextDescription, nextBannerType, nextTargetView, nextStatus, bannerId);

    if (nextImageUrl !== oldImgUrl && oldImgUrl.startsWith('/uploads/banners/')) {
      const oldPath = path.join(bannerUploadsDir, path.basename(oldImgUrl));
      try {
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // ignore cleanup error
      }
    }

    const updatedRow = db.prepare('SELECT * FROM home_banners WHERE id = ?').get(bannerId) as Record<string, unknown>;
    recordAdminAuditLog(req, 'banner_update', bannerId, `Updated banner active=${nextIsActive} status=${nextStatus} order=${nextDisplayOrder}`);
    broadcastAll('banners:updated', { banners: getHomeBanners(true) });
    res.json({ banner: mapHomeBannerRow(updatedRow), banners: getHomeBanners(false) });
  });

  app.delete('/api/admin/banners/:id', requireAddmanPermission('banners'), (req, res) => {
    const bannerId = String(req.params.id);
    const existing = db.prepare('SELECT * FROM home_banners WHERE id = ?').get(bannerId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Banner not found' });
      return;
    }

    const imgUrl = String(existing.image_url || '');
    db.prepare('DELETE FROM home_banners WHERE id = ?').run(bannerId);

    if (imgUrl.startsWith('/uploads/banners/')) {
      const filePath = path.join(bannerUploadsDir, path.basename(imgUrl));
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // ignore cleanup error
      }
    }

    recordAdminAuditLog(req, 'banner_delete', bannerId, 'Deleted banner');
    broadcastAll('banners:updated', { banners: getHomeBanners(true) });
    res.json({ ok: true, banners: getHomeBanners(false) });
  });

  // ---------------- FULL-SCREEN 3-SECOND APP LAUNCH SPLASH BANNER (ADMIN & ADDMAN) ----------------
  app.get('/api/splash-banner', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({ banner: getAppSplashBanner() });
  });

  app.put('/api/admin/splash-banner', requireAddmanPermission('banners'), (req, res) => {
    const body = req.body || {};
    const prev = getAppSplashBanner();
    let imageUrl = prev?.imageUrl || '';

    if (typeof body.imageDataUrl === 'string' && body.imageDataUrl.trim()) {
      const savedUrl = saveBannerImageFromDataUrl(body.imageDataUrl.trim());
      if (!savedUrl) {
        res.status(400).json({ error: 'Invalid banner image format or file exceeds 10MB.' });
        return;
      }
      imageUrl = savedUrl;
    } else if (typeof body.imageUrl === 'string' && body.imageUrl.trim()) {
      imageUrl = body.imageUrl.trim();
    }

    if (!imageUrl) {
      res.status(400).json({ error: 'Please upload a full-screen splash banner image first.' });
      return;
    }

    if (prev?.imageUrl && prev.imageUrl !== imageUrl && prev.imageUrl.startsWith('/uploads/banners/')) {
      const oldPath = path.join(bannerUploadsDir, path.basename(prev.imageUrl));
      try {
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // ignore cleanup error
      }
    }

    const nextConfig: AppSplashBannerConfig = {
      enabled: body.enabled !== false,
      imageUrl,
      title: String(body.title ?? prev?.title ?? '').trim().slice(0, 80),
      durationSec: 4,
      updatedAt: new Date().toISOString(),
    };
    setAppSetting('app_splash_banner', JSON.stringify(nextConfig));
    recordAdminAuditLog(req, 'splash_banner_save', 'app_splash_banner', `Updated 4s launch banner (enabled=${nextConfig.enabled})`);
    broadcastAll('splash_banner:updated', { banner: nextConfig });
    res.json({ banner: nextConfig });
  });

  app.delete('/api/admin/splash-banner', requireAddmanPermission('banners'), (req, res) => {
    const prev = getAppSplashBanner();
    if (prev?.imageUrl && prev.imageUrl.startsWith('/uploads/banners/')) {
      const oldPath = path.join(bannerUploadsDir, path.basename(prev.imageUrl));
      try {
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // ignore cleanup error
      }
    }
    setAppSetting('app_splash_banner', '');
    recordAdminAuditLog(req, 'splash_banner_delete', 'app_splash_banner', 'Removed 3s launch splash banner');
    broadcastAll('splash_banner:updated', { banner: null });
    res.json({ ok: true, banner: null });
  });

  // ---------------- VIP 1-7 CINEMATIC ROOM ENTRY MANAGEMENT ----------------
  app.get('/api/vip-entries', (_req, res) => {
    res.json({ entries: getAllVipEntries() });
  });

  app.get('/api/admin/vip-entries', requireAdminOrAddman, (_req, res) => {
    res.json({ entries: getAllVipEntries() });
  });

  app.post(
    '/api/admin/vip-entries/:vipLevel/upload',
    requireAdminOrAddman,
    express.raw({ type: '*/*', limit: '55mb' }),
    (req, res) => {
      const vipLevel = Math.trunc(Number(req.params.vipLevel));
      if (!Number.isFinite(vipLevel) || vipLevel < 1 || vipLevel > 7) {
        res.status(400).json({ error: 'VIP level must be between 1 and 7.' });
        return;
      }

      const kind = String(req.query.mediaType || req.headers['x-vip-media-kind'] || '').toLowerCase();
      if (!['image', 'video', 'sound'].includes(kind)) {
        res.status(400).json({ error: 'mediaType must be image, video, or sound.' });
        return;
      }

      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length === 0) {
        res.status(400).json({ error: 'Uploaded file is empty.' });
        return;
      }

      const maxBytes = kind === 'video' ? 50 * 1024 * 1024 : kind === 'sound' ? 15 * 1024 * 1024 : 10 * 1024 * 1024;
      if (buf.length > maxBytes) {
        res.status(400).json({
          error: `File exceeds limit (${Math.round(maxBytes / (1024 * 1024))}MB max for ${kind}).`,
        });
        return;
      }

      let rawName = '';
      try {
        rawName = decodeURIComponent(String(req.headers['x-vip-filename'] || '')).toLowerCase();
      } catch {
        rawName = String(req.headers['x-vip-filename'] || '').toLowerCase();
      }
      const rawMime = String(req.headers['content-type'] || '').toLowerCase().split(';')[0].trim();
      const extFromName = path.extname(rawName).replace('.', '').toLowerCase();

      const detectExt = (): string | null => {
        if (kind === 'image') {
          const allowed = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
          if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
          if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
          if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
          if (buf.length >= 3 && buf.subarray(0, 3).toString('ascii') === 'GIF') return 'gif';
          if (allowed.includes(extFromName)) return extFromName === 'jpeg' ? 'jpg' : extFromName;
          if (rawMime.startsWith('image/')) {
            const sub = rawMime.slice(6).replace('jpeg', 'jpg');
            if (allowed.includes(sub)) return sub;
          }
          return null;
        }
        if (kind === 'video') {
          if (buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp') return 'mp4';
          if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'webm';
          if (extFromName === 'mp4' || rawMime === 'video/mp4') return 'mp4';
          if (extFromName === 'webm' || rawMime === 'video/webm') return 'webm';
          return null;
        }
        if (kind === 'sound') {
          if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WAVE') return 'wav';
          if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'OggS') return 'ogg';
          if (
            (buf.length >= 3 && buf.subarray(0, 3).toString('ascii') === 'ID3') ||
            (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
          ) {
            return 'mp3';
          }
          if (extFromName === 'mp3' || rawMime === 'audio/mpeg' || rawMime === 'audio/mp3') return 'mp3';
          if (extFromName === 'wav' || rawMime === 'audio/wav' || rawMime === 'audio/x-wav' || rawMime === 'audio/wave') return 'wav';
          if (extFromName === 'ogg' || rawMime === 'audio/ogg') return 'ogg';
          return null;
        }
        return null;
      };

      const ext = detectExt();
      if (!ext) {
        const expected = kind === 'image' ? 'PNG, JPG, WebP, GIF' : kind === 'video' ? 'MP4 or WebM' : 'MP3, WAV, or OGG';
        res.status(400).json({ error: `Invalid ${kind} file format. Allowed: ${expected}.` });
        return;
      }

      const current = getVipEntryByLevel(vipLevel);
      const filename = `vip_${vipLevel}_${kind}_${Date.now()}_${crypto.randomUUID().slice(0, 6)}.${ext}`;
      const destPath = path.resolve(vipEntryUploadsDir, filename);
      if (!destPath.startsWith(vipEntryUploadsDir + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }

      fs.mkdirSync(vipEntryUploadsDir, { recursive: true });
      fs.writeFileSync(destPath, buf);
      // Keep original entry background 100% intact (no background stripping)
      const finalFilename = filename;
      const backgroundRemoved = false;
      const publicUrl = `/uploads/vip_entries/${finalFilename}`;
      const resolvedMime =
        ext === 'mp4'
          ? 'video/mp4'
          : ext === 'webm'
          ? 'video/webm'
          : ext === 'png'
          ? 'image/png'
          : ext === 'jpg'
          ? 'image/jpeg'
          : ext === 'webp'
          ? 'image/webp'
          : ext === 'gif'
          ? 'image/gif'
          : ext === 'mp3'
          ? 'audio/mpeg'
          : ext === 'wav'
          ? 'audio/wav'
          : ext === 'ogg'
          ? 'audio/ogg'
          : 'application/octet-stream';
      persistUploadedMedia(publicUrl, buf, resolvedMime);

      const col = kind === 'image' ? 'image_url' : kind === 'video' ? 'video_url' : 'sound_url';
      const oldUrl = kind === 'image' ? current.imageUrl : kind === 'video' ? current.videoUrl : current.soundUrl;

      db.prepare(`UPDATE vip_entries SET ${col} = ?, updated_at = CURRENT_TIMESTAMP WHERE vip_level = ?`).run(
        publicUrl,
        vipLevel
      );
      flushWalSafe('PASSIVE');

      if (oldUrl && oldUrl !== publicUrl) {
        removeUploadedVipEntryFile(oldUrl);
      }

      const updated = getVipEntryByLevel(vipLevel);
      const entries = getAllVipEntries();
      recordAdminAuditLog(
        req,
        'vip_entry_upload',
        `SVIP ${vipLevel}`,
        `Uploaded ${kind} entry asset (full screen with original background)`
      );
      broadcastAll('vip_entries:updated', { vipLevel, entries });
      res.status(201).json({ url: publicUrl, backgroundRemoved, entry: updated, entries });
    }
  );

  app.put('/api/admin/vip-entries/:vipLevel', requireAdminOrAddman, (req, res) => {
    const vipLevel = Math.trunc(Number(req.params.vipLevel));
    if (!Number.isFinite(vipLevel) || vipLevel < 1 || vipLevel > 7) {
      res.status(400).json({ error: 'VIP level must be between 1 and 7.' });
      return;
    }

    const current = getVipEntryByLevel(vipLevel);
    const def = getVipEntryDefault(vipLevel);
    const body = req.body || {};

    const entryName =
      typeof body.entryName === 'string' && body.entryName.trim()
        ? body.entryName.trim().slice(0, 64)
        : current.entryName;
    const subtitle =
      typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 120) : current.subtitle;
    const durationRaw = body.duration !== undefined ? Number(body.duration) : current.duration;
    const duration = Number.isFinite(durationRaw) ? Math.max(2, Math.min(15, Number(durationRaw.toFixed(1)))) : current.duration;
    const volRaw = body.soundVolume !== undefined ? Number(body.soundVolume) : current.soundVolume;
    const soundVolume = Number.isFinite(volRaw) ? Math.max(0, Math.min(1, Number(volRaw.toFixed(2)))) : current.soundVolume;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : current.enabled;

    let imageUrl = current.imageUrl;
    let videoUrl = current.videoUrl;
    let soundUrl = current.soundUrl;

    if (body.resetMedia === 'image') {
      removeUploadedVipEntryFile(imageUrl);
      imageUrl = def.imageUrl;
    } else if (body.resetMedia === 'video') {
      removeUploadedVipEntryFile(videoUrl);
      videoUrl = def.videoUrl;
    } else if (body.resetMedia === 'sound') {
      removeUploadedVipEntryFile(soundUrl);
      soundUrl = def.soundUrl;
    }

    db.prepare(
      `UPDATE vip_entries
       SET entry_name = ?, subtitle = ?, image_url = ?, video_url = ?, sound_url = ?,
           duration = ?, sound_volume = ?, enabled = ?, updated_at = CURRENT_TIMESTAMP
       WHERE vip_level = ?`
    ).run(entryName, subtitle, imageUrl, videoUrl, soundUrl, duration, soundVolume, enabled ? 1 : 0, vipLevel);
    flushWalSafe('PASSIVE');

    const updated = getVipEntryByLevel(vipLevel);
    const entries = getAllVipEntries();
    recordAdminAuditLog(req, 'vip_entry_update', `SVIP ${vipLevel}`, `Updated entry "${entryName}"`);
    broadcastAll('vip_entries:updated', { vipLevel, entries });
    res.json({ entry: updated, entries });
  });

  app.post('/api/admin/rooms', requireAdmin, (req, res) => {
    const {
      title,
      ownerUid,
      category = 'Party',
      country = 'Pakistan',
      language = 'Urdu',
      maxSeats = 12,
      themeId = 'aurora_palace',
      coverDataUrl,
      isFeatured = true,
      tags,
    } = req.body || {};

    const cleanTitle = String(title || '').trim().slice(0, 60);
    if (cleanTitle.length < 3) {
      res.status(400).json({ error: 'Room title must be at least 3 characters' });
      return;
    }

    let ownerRow: { id: string; username: string } | undefined;
    const rawOwner = String(ownerUid || '').trim();
    if (rawOwner) {
      ownerRow = db
        .prepare('SELECT id, username FROM users WHERE unique_uid = ? OR id = ? LIMIT 1')
        .get(rawOwner, rawOwner) as { id: string; username: string } | undefined;
    }
    if (!ownerRow) {
      ownerRow = db
        .prepare("SELECT id, username FROM users WHERE role = 'admin' OR is_banned = 0 ORDER BY created_at ASC LIMIT 1")
        .get() as { id: string; username: string } | undefined;
    }
    if (!ownerRow) {
      res.status(400).json({ error: 'No valid owner user found' });
      return;
    }

    const allowedSeats = [8, 10, 12, 13];
    const seatsCount = allowedSeats.includes(Number(maxSeats)) ? Number(maxSeats) : 12;
    const roomId = `room_${crypto.randomUUID().slice(0, 8)}`;
    const themeCoverMap: Record<string, string> = {
      aurora_palace: '/src/assets/images/bg_aurora_palace_1794908132663.jpg',
      royal_throne_hall: '/src/assets/images/bg_royal_throne_hall_1794908133851.jpg',
      neon_cyber_stage: '/src/assets/images/bg_neon_cyber_stage_1794908133509.jpg',
      desert_starlight: '/src/assets/images/bg_desert_starlight_1794908134251.jpg',
      night_skyline: '/src/assets/images/room_night_skyline_1794591987643.jpg',
      christmas_royal: '/assets/themes/christmas_royal_theme.webp?v=1',
      royal_party: '/src/assets/images/room_royal_party_1794591434464.jpg',
      music_chill: '/src/assets/images/room_music_chill_1794591436110.jpg',
      cyber_neon: '/src/assets/images/room_gaming_hub_1794591435333.jpg',
      sunset_poetry: '/src/assets/images/room_poetry_salon_1794591435794.jpg',
    };
    const chosenTheme = String(themeId || 'aurora_palace');
    let coverUrl = themeCoverMap[chosenTheme] || '/src/assets/images/bg_aurora_palace_1794908132663.jpg';
    if (typeof coverDataUrl === 'string' && coverDataUrl.trim()) {
      const uploadedCover = saveRoomCoverFromDataUrl(coverDataUrl.trim());
      if (!uploadedCover) {
        res.status(400).json({ error: 'Invalid Room DP image (supported: JPG, PNG, WebP, GIF up to 10MB)' });
        return;
      }
      coverUrl = uploadedCover;
    }
    const tagsJson = JSON.stringify(normalizeRoomTagsInput(tags));

    db.transaction(() => {
      db.prepare(
        `INSERT INTO rooms (id, title, category, country, language, cover_url, owner_id, max_seats, theme_id, tags, is_featured, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      ).run(roomId, cleanTitle, category, country, language, coverUrl, ownerRow!.id, seatsCount, chosenTheme, tagsJson, isFeatured ? 1 : 0);
      db.prepare('INSERT INTO room_roles (room_id, user_id, role) VALUES (?, ?, ?)').run(roomId, ownerRow!.id, 'owner');
      const seatStmt = db.prepare(
        'INSERT INTO room_seats (room_id, seat_number, user_id, is_muted, is_locked) VALUES (?, ?, NULL, 0, 0)'
      );
      for (let i = 1; i <= seatsCount; i++) {
        seatStmt.run(roomId, i);
      }
      db.prepare(
        'INSERT INTO room_messages (id, room_id, user_id, message, type) VALUES (?, ?, ?, ?, ?)'
      ).run(`rm_${crypto.randomUUID()}`, roomId, ownerRow!.id, `Official room "${cleanTitle}" launched!`, 'system');
    })();

    broadcastAll('rooms:updated', { roomId });
    res.status(201).json({ room: getRoomSnapshot(roomId) });
  });

  app.patch('/api/admin/rooms/:id', requireAdmin, (req, res) => {
    const roomId = String(req.params.id);
    const { isActive, isFeatured, isPinned } = req.body || {};
    if (typeof isActive === 'boolean') {
      db.prepare('UPDATE rooms SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, roomId);
    }
    if (typeof isFeatured === 'boolean') {
      db.prepare('UPDATE rooms SET is_featured = ? WHERE id = ?').run(isFeatured ? 1 : 0, roomId);
    }
    if (typeof isPinned === 'boolean') {
      db.prepare('UPDATE rooms SET is_pinned = ? WHERE id = ?').run(isPinned ? 1 : 0, roomId);
    }
    flushWalSafe('PASSIVE');
    broadcastAll('rooms:updated', { roomId });
    res.json({ ok: true });
  });

  app.post('/api/admin/gifts', requireAdmin, (req, res) => {
    const {
      name,
      icon = '🎁',
      dataUrl = '',
      videoUrl = '',
      coinPrice,
      diamondReward,
      expReward,
      category = 'Gifts',
      animationType = 'burst',
      isLucky = false,
    } = req.body || {};
    const cleanName = String(name || '').trim().slice(0, 48);
    const numericPrice = Number(coinPrice);
    if (!cleanName || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      res.status(400).json({ error: 'Valid gift name and coin price required' });
      return;
    }
    const allowedCategories = new Set(['Gifts', 'Lucky', 'CP', 'Couple', 'Friend', 'SVIP', 'Customized']);
    const finalCategory = allowedCategories.has(String(category)) ? String(category) : 'Gifts';
    const allowedAnim = new Set(['burst', 'ride', 'firework', 'launch', 'video']);
    let finalAnim = allowedAnim.has(String(animationType)) ? String(animationType) : 'burst';
    let finalIcon = String(icon || '🎁').trim().slice(0, 260) || '🎁';
    let finalVideoUrl = String(videoUrl || '').trim().slice(0, 260);

    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
      const saved = saveAdminGiftMediaDataUrl(dataUrl);
      if (!saved) {
        res.status(400).json({ error: 'Invalid gift media (PNG, WebP, JPG, GIF max 5MB or MP4/WebM max 18MB)' });
        return;
      }
      finalIcon = saved.url;
      if (saved.isVideo) {
        finalVideoUrl = saved.url;
        finalAnim = 'video';
      }
    } else if (finalVideoUrl) {
      finalAnim = 'video';
    }

    const priceInt = Math.trunc(numericPrice);
    const id = `g_${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO gifts_catalog (id, name, icon, coin_price, diamond_reward, exp_reward, animation_type, category, is_active, video_url, is_lucky, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 15)`
    ).run(
      id,
      cleanName,
      finalIcon,
      priceInt,
      Math.trunc(Number(diamondReward || Math.floor(priceInt / 2))),
      Math.trunc(Number(expReward || priceInt)),
      finalAnim,
      finalCategory,
      finalVideoUrl,
      isLucky || finalCategory === 'Lucky' ? 1 : 0
    );
    recordAdminAuditLog(req, 'gift_create', id, `Created gift "${cleanName}" (${priceInt} coins, ${finalCategory})`);
    broadcastAll('gifts:updated', { giftId: id });
    res.status(201).json({ id, icon: finalIcon, videoUrl: finalVideoUrl });
  });

  app.patch('/api/admin/gifts/:id', requireAdmin, (req, res) => {
    const giftId = String(req.params.id);
    const existing = db.prepare('SELECT * FROM gifts_catalog WHERE id = ?').get(giftId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Gift not found' });
      return;
    }
    const { isActive, coinPrice, name, icon, dataUrl, videoUrl, category, animationType, isLucky } = req.body || {};
    let nextName = name !== undefined ? String(name).trim().slice(0, 48) || String(existing.name) : String(existing.name);
    let nextPrice =
      typeof coinPrice === 'number' && Number.isFinite(coinPrice) && coinPrice > 0
        ? Math.trunc(coinPrice)
        : Number(existing.coin_price);
    let nextActive = typeof isActive === 'boolean' ? (isActive ? 1 : 0) : Number(existing.is_active);
    let nextIcon = icon !== undefined ? String(icon).trim().slice(0, 260) || String(existing.icon) : String(existing.icon);
    let nextVideo = videoUrl !== undefined ? String(videoUrl).trim().slice(0, 260) : String(existing.video_url || '');
    const allowedCategories = new Set(['Gifts', 'Lucky', 'CP', 'Couple', 'Friend', 'SVIP', 'Customized']);
    let nextCategory =
      category !== undefined && allowedCategories.has(String(category))
        ? String(category)
        : String(existing.category || 'Gifts');
    const allowedAnim = new Set(['burst', 'ride', 'firework', 'launch', 'video']);
    let nextAnim =
      animationType !== undefined && allowedAnim.has(String(animationType))
        ? String(animationType)
        : String(existing.animation_type || 'burst');
    let nextLucky = typeof isLucky === 'boolean' ? (isLucky ? 1 : 0) : Number(existing.is_lucky || 0);

    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
      const saved = saveAdminGiftMediaDataUrl(dataUrl);
      if (!saved) {
        res.status(400).json({ error: 'Invalid gift media (PNG, WebP, JPG, GIF max 5MB or MP4/WebM max 18MB)' });
        return;
      }
      nextIcon = saved.url;
      if (saved.isVideo) {
        nextVideo = saved.url;
        nextAnim = 'video';
      } else {
        nextVideo = '';
        if (nextAnim === 'video') nextAnim = 'firework';
      }
    }

    db.prepare(
      `UPDATE gifts_catalog
       SET name = ?, icon = ?, coin_price = ?, diamond_reward = ?, exp_reward = ?, animation_type = ?, category = ?, is_active = ?, video_url = ?, is_lucky = ?
       WHERE id = ?`
    ).run(
      nextName,
      nextIcon,
      nextPrice,
      Math.max(1, Math.floor(nextPrice / 2)),
      nextPrice,
      nextAnim,
      nextCategory,
      nextActive,
      nextVideo,
      nextLucky,
      giftId
    );
    recordAdminAuditLog(req, 'gift_update', giftId, `Updated gift "${nextName}" (${nextPrice} coins, active=${nextActive})`);
    broadcastAll('gifts:updated', { giftId });
    res.json({ ok: true });
  });

  app.post('/api/admin/vip', requireAdmin, (req, res) => {
    const { tierLevel, name, diamondPrice, perks } = req.body || {};
    if (!name || Number(tierLevel) <= 0 || Number(diamondPrice) <= 0) {
      res.status(400).json({ error: 'Tier level, name, and diamond price required' });
      return;
    }
    const id = `vip_${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO vip_packages (id, tier_level, name, diamond_price, duration_days, perks, is_active)
       VALUES (?, ?, ?, ?, 30, ?, 1)`
    ).run(id, Math.trunc(Number(tierLevel)), String(name), Math.trunc(Number(diamondPrice)), String(perks || ''));
    res.status(201).json({ id });
  });

  app.patch('/api/admin/vip/:id', requireAdmin, (req, res) => {
    const { diamondPrice, isActive } = req.body || {};
    if (typeof diamondPrice === 'number' && diamondPrice > 0) {
      db.prepare('UPDATE vip_packages SET diamond_price = ? WHERE id = ?').run(Math.trunc(diamondPrice), String(req.params.id));
    }
    if (typeof isActive === 'boolean') {
      db.prepare('UPDATE vip_packages SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, String(req.params.id));
    }
    res.json({ ok: true });
  });

  // ---------------- ROOM SETTINGS, CONTRIBUTIONS, COINS JAR & MODERATION ----------------
  app.post('/api/rooms/:id/verify-password', requireAuth, (req, res) => {
    const roomId = String(req.params.id);
    const room = db.prepare('SELECT password FROM rooms WHERE id = ?').get(roomId) as { password: string } | undefined;
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    if (!room.password || room.password === String(req.body?.password || '')) {
      res.json({ ok: true });
      return;
    }
    res.status(403).json({ error: 'Incorrect room password' });
  });

  app.patch('/api/rooms/:id/settings', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const actorRole = getRoomUserRole(roomId, String(authUser.id));
    if (actorRole !== 'owner' && actorRole !== 'admin' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Only the room owner or room admin can change settings' });
      return;
    }

    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as Record<string, unknown> | undefined;
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }

    const body = req.body || {};
    const title = body.title !== undefined ? String(body.title).trim().slice(0, 60) : String(room.title);
    const announcement =
      body.announcement !== undefined ? String(body.announcement).trim().slice(0, 200) : String(room.announcement || '');
    const chatPermission = body.chatPermission === 'seated' ? 'seated' : body.chatPermission === 'anyone' ? 'anyone' : String(room.chat_permission || 'anyone');
    const micPermission = body.micPermission === 'invite' ? 'invite' : body.micPermission === 'anyone' ? 'anyone' : String(room.mic_permission || 'anyone');
    const giftPermission =
      body.giftPermission === 'seated' || body.giftPermission === 'off' || body.giftPermission === 'anyone'
        ? body.giftPermission
        : String(room.gift_permission || 'anyone');
    const entryEffectsEnabled =
      typeof body.entryEffectsEnabled === 'boolean'
        ? body.entryEffectsEnabled
          ? 1
          : 0
        : Number(room.entry_effects_enabled ?? 1);
    const roomFrameId =
      body.roomFrameId !== undefined
        ? String(body.roomFrameId || '').trim().slice(0, 64)
        : String(room.room_frame_id || '');
    const superMic = typeof body.superMic === 'boolean' ? (body.superMic ? 1 : 0) : Number(room.super_mic || 0);
    const themeId = body.themeId !== undefined ? String(body.themeId).slice(0, 40) : String(room.theme_id || 'night_skyline');
    const password = body.clearPassword
      ? ''
      : body.password !== undefined
      ? String(body.password).slice(0, 20)
      : String(room.password || '');
    const allowedSeats = [8, 10, 12, 13];
    const maxSeats = body.maxSeats !== undefined && allowedSeats.includes(Number(body.maxSeats))
      ? Number(body.maxSeats)
      : Number(room.max_seats || 12);

    const coverMap: Record<string, string> = {
      aurora_palace: '/src/assets/images/bg_aurora_palace_1794908132663.jpg',
      royal_throne_hall: '/src/assets/images/bg_royal_throne_hall_1794908133851.jpg',
      neon_cyber_stage: '/src/assets/images/bg_neon_cyber_stage_1794908133509.jpg',
      desert_starlight: '/src/assets/images/bg_desert_starlight_1794908134251.jpg',
      night_skyline: '/src/assets/images/room_night_skyline_1794591987643.jpg',
      christmas_royal: '/assets/themes/christmas_royal_theme.webp?v=1',
      royal_party: '/src/assets/images/room_royal_party_1794591434464.jpg',
      music_chill: '/src/assets/images/room_music_chill_1794591436110.jpg',
      gaming_hub: '/src/assets/images/room_gaming_hub_1794591435333.jpg',
      cyber_neon: '/src/assets/images/room_gaming_hub_1794591435333.jpg',
      sunset_poetry: '/src/assets/images/room_poetry_salon_1794591435794.jpg',
      aurora_cosmos: '/src/assets/images/bg_aurora_palace_1794908132663.jpg',
      solar_ember_pulse: '/src/assets/images/room_royal_party_1794591434464.jpg',
      weekly_sovereign: '/src/assets/images/room_royal_party_1794591434464.jpg',
      weekly_celestial: '/src/assets/images/room_night_skyline_1794591987643.jpg',
    };
    const oldCoverUrl = String(room.cover_url || '');
    const hasCustomCover =
      oldCoverUrl.startsWith('/uploads/rooms/') || oldCoverUrl.startsWith('data:image/');
    const themeChanged = body.themeId !== undefined && themeId !== String(room.theme_id || '');
    let nextCover = oldCoverUrl;
    let uploadedNewCover = false;

    if (typeof body.coverDataUrl === 'string' && body.coverDataUrl.trim()) {
      const uploadedCover = saveRoomCoverFromDataUrl(body.coverDataUrl.trim());
      if (!uploadedCover) {
        res.status(400).json({ error: 'Invalid Room DP image (supported: JPG, PNG, WebP, GIF up to 10MB)' });
        return;
      }
      nextCover = uploadedCover;
      uploadedNewCover = true;
    } else if (typeof body.coverUrl === 'string' && body.coverUrl.trim()) {
      nextCover = String(body.coverUrl).trim();
    } else if (!hasCustomCover && themeChanged && coverMap[themeId]) {
      nextCover = coverMap[themeId];
    } else if (!nextCover && coverMap[themeId]) {
      nextCover = coverMap[themeId];
    }

    const nextIsActive =
      typeof body.isActive === 'boolean' && (actorRole === 'owner' || authUser.role === 'admin')
        ? body.isActive
          ? 1
          : 0
        : Number(room.is_active ?? 1);
    const nextGameEnabled =
      typeof body.gameEnabled === 'boolean'
        ? body.gameEnabled
          ? 1
          : 0
        : Number(room.game_enabled ?? 1);
    const nextGameType =
      body.gameType === 'crash' || body.gameType === 'slots' || body.gameType === 'wheel'
        ? body.gameType
        : String(room.game_type || 'wheel');
    const nextGameRoundSeconds =
      body.gameRoundSeconds !== undefined
        ? Math.max(5, Math.min(30, Number(body.gameRoundSeconds || 13)))
        : Number(room.game_round_seconds || 13);

    const nextTagsJson =
      Array.isArray(body.tags)
        ? JSON.stringify(normalizeRoomTagsInput(body.tags))
        : String(room.tags || '[]');

    db.transaction(() => {
      db.prepare(
        `UPDATE rooms
         SET title = ?, announcement = ?, chat_permission = ?, mic_permission = ?, gift_permission = ?,
             entry_effects_enabled = ?, room_frame_id = ?, max_seats = ?,
             password = ?, super_mic = ?, theme_id = ?, cover_url = ?, tags = ?, is_active = ?,
             game_enabled = ?, game_type = ?, game_round_seconds = ?
         WHERE id = ?`
      ).run(
        title,
        announcement,
        chatPermission,
        micPermission,
        giftPermission,
        entryEffectsEnabled,
        roomFrameId,
        maxSeats,
        password,
        superMic,
        themeId,
        nextCover,
        nextTagsJson,
        nextIsActive,
        nextGameEnabled,
        nextGameType,
        nextGameRoundSeconds,
        roomId
      );

      // Sync room_seats rows to match maxSeats
      for (let s = 1; s <= maxSeats; s++) {
        db.prepare('INSERT OR IGNORE INTO room_seats (room_id, seat_number, user_id, is_muted, is_locked) VALUES (?, ?, NULL, 0, 0)').run(
          roomId,
          s
        );
      }
      db.prepare('DELETE FROM room_seats WHERE room_id = ? AND seat_number > ?').run(roomId, maxSeats);
    })();

    flushWalSafe('PASSIVE');

    // Only clean up an old Room DP when the user explicitly uploaded a brand-new Room DP replacing it
    if (uploadedNewCover && nextCover !== oldCoverUrl && oldCoverUrl.startsWith('/uploads/rooms/')) {
      try {
        const oldPath = path.join(roomUploadsDir, path.basename(oldCoverUrl));
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // ignore
      }
      deletePersistedUploadedMedia(oldCoverUrl);
    }

    const syncedGame = roomGameEngine.syncRoomSettings(roomId);
    if (!syncedGame) {
      broadcastToRoom(roomId, 'room:game_disabled', { roomId });
    }

    const snap = getRoomSnapshot(roomId);
    const liveVisitors = getRoomVisitors(roomId);
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: liveVisitors.length,
        visitors: liveVisitors,
      });
      broadcastAll('rooms:updated', { roomId });
    }
    res.json({ room: snap ? { ...snap, listenerCount: liveVisitors.length, visitors: liveVisitors } : null });
  });

  app.get('/api/rooms/:id/game-state', optionalAuth, (req, res) => {
    const roomId = String(req.params.id);
    const gameState = roomGameEngine.ensureRoomState(roomId);
    res.json({ gameState });
  });

  app.post('/api/rooms/:id/game/bet', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const roomId = String(req.params.id);
    const amount = Number(req.body?.amount || 0);
    const choice = String(req.body?.choice || '');

    const result = roomGameEngine.placeBet(
      roomId,
      {
        id: uid,
        uniqueUid: String(authUser.uniqueUid),
        username: String(authUser.username),
        avatarUrl: String(authUser.avatarUrl || ''),
        svipLevel: Number(authUser.svipLevel || 0),
        equippedFrame: authUser.frameEquipped ? String(authUser.equippedFrame || '') : '',
        frameEquipped: Boolean(authUser.frameEquipped),
      },
      amount,
      choice
    );

    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.json({
      ok: true,
      user: getUserSafe(uid),
      gameState: result.state,
    });
  });

  app.get('/api/rooms/:id/moderation', requireAuth, (req, res) => {
    const roomId = String(req.params.id);
    const nowMs = Date.now();
    // Clean up any expired 24-hour room kicks automatically
    db.prepare('DELETE FROM room_blocked WHERE room_id = ? AND expires_at > 0 AND expires_at <= ?').run(roomId, nowMs);
    const blocked = db
      .prepare(
        `SELECT rb.user_id, rb.created_at, rb.expires_at, u.username, u.unique_uid, u.avatar_url
         FROM room_blocked rb JOIN users u ON u.id = rb.user_id
         WHERE rb.room_id = ? ORDER BY rb.created_at DESC`
      )
      .all(roomId);
    const kicks = db
      .prepare(
        `SELECT rk.id, rk.user_id, rk.reason, rk.created_at, u.username, u.unique_uid, u.avatar_url
         FROM room_kick_history rk JOIN users u ON u.id = rk.user_id
         WHERE rk.room_id = ? ORDER BY rk.created_at DESC LIMIT 40`
      )
      .all(roomId);

    const participants = getRoomVisitors(roomId);
    res.json({ blocked, kicks, participants });
  });

  // Room-level moderation only supports 24-hour Room Kick (never permanent room ban)
  app.post('/api/rooms/:id/block', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const role = getRoomUserRole(roomId, String(authUser.id));
    if (role !== 'owner' && role !== 'admin' && role !== 'moderator' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Moderator permission required' });
      return;
    }
    const targetQuery = String(req.body?.targetQuery || '').trim();
    const reason = String(req.body?.reason || 'Kicked from room for 24 hours by Host/Moderator').trim().slice(0, 120);
    const target = db
      .prepare('SELECT id, username FROM users WHERE id = ? OR unique_uid = ?')
      .get(targetQuery, targetQuery) as { id: string; username: string } | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const targetRole = getRoomUserRole(roomId, target.id);
    if (targetRole === 'owner') {
      res.status(400).json({ error: 'Cannot kick the room owner' });
      return;
    }
    if (target.id !== String(authUser.id) && isSvipKickMuteProtected(target.id)) {
      res.status(403).json({ error: 'SVIP 5, 6 & 7 users are protected and cannot be kicked by room owners.' });
      return;
    }
    const expiresAt = Date.now() + ROOM_KICK_DURATION_MS;
    db.transaction(() => {
      db.prepare(
        'INSERT OR REPLACE INTO room_blocked (room_id, user_id, blocked_by, expires_at, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)'
      ).run(roomId, target.id, String(authUser.id), expiresAt);
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(roomId, target.id);
      db.prepare('INSERT INTO room_kick_history (id, room_id, user_id, kicked_by, reason) VALUES (?, ?, ?, ?, ?)').run(
        `kick_${crypto.randomUUID()}`,
        roomId,
        target.id,
        String(authUser.id),
        `Kicked 24h: ${reason}`
      );
    })();

    for (const c of clients) {
      if (c.userId === target.id && c.roomId === roomId) {
        c.roomId = null;
        if (c.ws.readyState === WebSocket.OPEN) {
          c.ws.send(
            JSON.stringify({
              event: 'room:ejected',
              payload: { roomId, type: 'kick', reason: 'You were kicked from this room for 24 hours.' },
            })
          );
        }
      }
    }

    const snap = getRoomSnapshot(roomId);
    const liveVisitors = getRoomVisitors(roomId);
    const liveCount = liveVisitors.length;
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: liveCount,
        visitors: liveVisitors,
      });
    }
    broadcastToRoom(roomId, 'room:presence', {
      roomId,
      listenerCount: liveCount,
      visitors: liveVisitors,
    });
    res.json({ ok: true, expiresAt, room: snap ? { ...snap, listenerCount: liveCount, visitors: liveVisitors } : null });
  });

  app.delete('/api/rooms/:id/block/:targetId', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const role = getRoomUserRole(roomId, String(authUser.id));
    if (role !== 'owner' && role !== 'admin' && role !== 'moderator' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Moderator permission required' });
      return;
    }
    db.prepare('DELETE FROM room_blocked WHERE room_id = ? AND user_id = ?').run(roomId, String(req.params.targetId));
    res.json({ ok: true });
  });

  app.post('/api/rooms/:id/kick', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const role = getRoomUserRole(roomId, String(authUser.id));
    if (role !== 'owner' && role !== 'admin' && role !== 'moderator' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Moderator permission required' });
      return;
    }
    const targetUserId = String(req.body?.targetUserId || '').trim();
    const mode = req.body?.mode === 'seat' ? 'seat' : 'room';
    const reason = String(
      req.body?.reason || (mode === 'room' ? 'Kicked from voice room for 24 hours by Host/Admin' : 'Removed from mic seat')
    )
      .trim()
      .slice(0, 120);

    const targetRole = getRoomUserRole(roomId, targetUserId);
    if (targetRole === 'owner') {
      res.status(400).json({ error: 'Cannot kick the room owner' });
      return;
    }
    if (targetUserId !== String(authUser.id) && isSvipKickMuteProtected(targetUserId)) {
      res.status(403).json({ error: 'SVIP 5, 6 & 7 users are protected and cannot be kicked by room owners.' });
      return;
    }

    const expiresAt = mode === 'room' ? Date.now() + ROOM_KICK_DURATION_MS : 0;
    db.transaction(() => {
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(
        roomId,
        targetUserId
      );
      if (mode === 'room') {
        db.prepare(
          'INSERT OR REPLACE INTO room_blocked (room_id, user_id, blocked_by, expires_at, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)'
        ).run(roomId, targetUserId, String(authUser.id), expiresAt);
      }
      db.prepare('INSERT INTO room_kick_history (id, room_id, user_id, kicked_by, reason) VALUES (?, ?, ?, ?, ?)').run(
        `kick_${crypto.randomUUID()}`,
        roomId,
        targetUserId,
        String(authUser.id),
        reason
      );
    })();

    if (mode === 'room') {
      for (const c of clients) {
        if (c.userId === targetUserId && c.roomId === roomId) {
          c.roomId = null;
          if (c.ws.readyState === WebSocket.OPEN) {
            c.ws.send(
              JSON.stringify({
                event: 'room:ejected',
                payload: {
                  roomId,
                  type: 'kick',
                  reason: 'You have been kicked from this room for 24 hours.',
                },
              })
            );
          }
        }
      }
    } else {
      sendToUser(targetUserId, 'room:muted_notice', { roomId, isMuted: true, removedFromSeat: true });
    }

    const snap = getRoomSnapshot(roomId);
    const liveVisitors = getRoomVisitors(roomId);
    const liveCount = liveVisitors.length;
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: liveCount,
        visitors: liveVisitors,
      });
    }
    broadcastToRoom(roomId, 'room:presence', {
      roomId,
      listenerCount: liveCount,
      visitors: liveVisitors,
    });
    res.json({
      ok: true,
      expiresAt,
      room: snap ? { ...snap, listenerCount: liveCount, visitors: liveVisitors } : null,
    });
  });

  app.post('/api/rooms/:id/mute', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const role = getRoomUserRole(roomId, String(authUser.id));
    if (role !== 'owner' && role !== 'admin' && role !== 'moderator' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Moderator permission required' });
      return;
    }
    const targetUserId = String(req.body?.targetUserId || '');
    const isMuted = Boolean(req.body?.isMuted);
    if (targetUserId && targetUserId !== String(authUser.id) && isSvipKickMuteProtected(targetUserId)) {
      res.status(403).json({ error: 'SVIP 5, 6 & 7 users are protected and cannot be muted by room owners.' });
      return;
    }
    db.prepare('UPDATE room_seats SET is_muted = ? WHERE room_id = ? AND user_id = ?').run(
      isMuted ? 1 : 0,
      roomId,
      targetUserId
    );
    if (targetUserId !== String(authUser.id)) {
      sendToUser(targetUserId, 'room:muted_notice', { roomId, isMuted });
    }
    const snap = getRoomSnapshot(roomId);
    const liveVisitors = getRoomVisitors(roomId);
    const liveCount = liveVisitors.length;
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: liveCount,
        visitors: liveVisitors,
      });
    }
    res.json({ ok: true, room: snap ? { ...snap, listenerCount: liveCount, visitors: liveVisitors } : null });
  });

  app.post('/api/rooms/:id/chat-ban', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const role = getRoomUserRole(roomId, String(authUser.id));
    if (role !== 'owner' && role !== 'admin' && role !== 'moderator' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Moderator permission required' });
      return;
    }
    const targetUserId = String(req.body?.targetUserId || '').trim();
    const banned = Boolean(req.body?.banned);
    if (!targetUserId) {
      res.status(400).json({ error: 'targetUserId required' });
      return;
    }
    const targetRole = getRoomUserRole(roomId, targetUserId);
    if (targetRole === 'owner') {
      res.status(400).json({ error: 'Cannot ban the room owner from public chat' });
      return;
    }
    if (targetUserId !== String(authUser.id) && isSvipKickMuteProtected(targetUserId)) {
      res.status(403).json({ error: 'SVIP 5, 6 & 7 users are protected and cannot be chat-banned.' });
      return;
    }
    let set = roomChatBannedUsers.get(roomId);
    if (!set) {
      set = new Set<string>();
      roomChatBannedUsers.set(roomId, set);
    }
    if (banned) set.add(targetUserId);
    else set.delete(targetUserId);
    sendToUser(targetUserId, 'room:chat_ban', { roomId, banned });
    res.json({ ok: true, banned, bannedUserIds: Array.from(set) });
  });

  app.post('/api/rooms/:id/mute-all', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const role = getRoomUserRole(roomId, String(authUser.id));
    if (role !== 'owner' && role !== 'admin' && role !== 'moderator' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Moderator permission required' });
      return;
    }
    const isMuted = Boolean(req.body?.isMuted);
    // Protect SVIP 5, 6 & 7 seated users from being muted by Mute All
    const affectedSeats = db
      .prepare(
        `SELECT rs.user_id, rs.seat_number
         FROM room_seats rs
         JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? AND rs.user_id IS NOT NULL AND rs.user_id != ? AND COALESCE(u.svip_level, 0) < 5`
      )
      .all(roomId, String(authUser.id)) as Array<{ user_id: string; seat_number: number }>;

    db.prepare(
      `UPDATE room_seats
       SET is_muted = ?
       WHERE room_id = ?
         AND user_id IS NOT NULL
         AND user_id != ?
         AND user_id NOT IN (SELECT id FROM users WHERE COALESCE(svip_level, 0) >= 5)`
    ).run(isMuted ? 1 : 0, roomId, String(authUser.id));

    for (const s of affectedSeats) {
      sendToUser(s.user_id, 'room:muted_notice', { roomId, seatNumber: s.seat_number, isMuted });
    }
    const snap = getRoomSnapshot(roomId);
    const liveVisitors = getRoomVisitors(roomId);
    const liveCount = liveVisitors.length;
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: liveCount,
        visitors: liveVisitors,
      });
    }
    res.json({ ok: true, room: snap ? { ...snap, listenerCount: liveCount, visitors: liveVisitors } : null });
  });

  app.post('/api/rooms/:id/lock-all', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const role = getRoomUserRole(roomId, String(authUser.id));
    if (role !== 'owner' && role !== 'admin' && role !== 'moderator' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Moderator permission required' });
      return;
    }
    const isLocked = Boolean(req.body?.isLocked);
    if (isLocked) {
      db.prepare('UPDATE room_seats SET is_locked = 1 WHERE room_id = ? AND user_id IS NULL').run(roomId);
    } else {
      db.prepare('UPDATE room_seats SET is_locked = 0 WHERE room_id = ?').run(roomId);
    }
    const snap = getRoomSnapshot(roomId);
    const liveVisitors = getRoomVisitors(roomId);
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: liveVisitors.length,
        visitors: liveVisitors,
      });
    }
    res.json({ ok: true, room: snap ? { ...snap, listenerCount: liveVisitors.length, visitors: liveVisitors } : null });
  });

  app.post('/api/rooms/:id/seat/take', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const userId = String(authUser.id);
    const seatNumber = Number(req.body?.seatNumber);
    if (!seatNumber || seatNumber < 1) {
      res.status(400).json({ error: 'Valid seat number required' });
      return;
    }

    const activeKick = getActiveRoomKick(roomId, userId);
    if (activeKick) {
      res.status(403).json({ error: `You were kicked from this room for 24 hours. Try again in ${activeKick.remainingText}.` });
      return;
    }

    const roomPerm = db.prepare('SELECT mic_permission, owner_id FROM rooms WHERE id = ?').get(roomId) as
      | { mic_permission: string; owner_id: string }
      | undefined;
    if (!roomPerm) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    if (seatNumber === 1 && String(roomPerm.owner_id) !== userId) {
      res.status(403).json({ error: 'Top Seat #1 is reserved exclusively for the Room Owner.' });
      return;
    }
    const actorRole = getRoomUserRole(roomId, userId);
    if (roomPerm.mic_permission === 'invite' && !actorRole && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Host invite required to take a mic in this room.' });
      return;
    }

    const seat = db
      .prepare('SELECT user_id, is_locked FROM room_seats WHERE room_id = ? AND seat_number = ?')
      .get(roomId, seatNumber) as { user_id: string | null; is_locked: number } | undefined;

    if (!seat) {
      res.status(404).json({ error: `Mic seat No.${seatNumber} not found.` });
      return;
    }
    if (seat.is_locked) {
      res.status(400).json({ error: `Mic seat No.${seatNumber} is locked.` });
      return;
    }
    if (seat.user_id && seat.user_id !== userId) {
      res.status(400).json({ error: `Mic seat No.${seatNumber} is already occupied.` });
      return;
    }

    db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE user_id = ? AND room_id != ?').run(
      userId,
      roomId
    );
    db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(
      roomId,
      userId
    );
    db.prepare('UPDATE room_seats SET user_id = ?, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(
      userId,
      roomId,
      seatNumber
    );
    invalidateVoiceSeatCache(roomId, userId);
    incrementUserTask(userId, 'room_invite_1', 1);
    incrementUserTask(userId, 'room_invite_10', 1);

    const snap = getRoomSnapshot(roomId);
    const liveCount = getRoomListenerCount(roomId);
    const liveVisitors = getRoomVisitors(roomId);
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: liveCount,
        visitors: liveVisitors,
      });
    }
    res.json({ ok: true, room: snap ? { ...snap, listenerCount: liveCount, visitors: liveVisitors } : null });
  });

  app.post('/api/rooms/:id/seat/leave', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const userId = String(authUser.id);
    db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(
      roomId,
      userId
    );
    invalidateVoiceSeatCache(roomId, userId);
    const snap = getRoomSnapshot(roomId);
    const liveCount = getRoomListenerCount(roomId);
    const liveVisitors = getRoomVisitors(roomId);
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: liveCount,
        visitors: liveVisitors,
      });
    }
    res.json({ ok: true, room: snap ? { ...snap, listenerCount: liveCount, visitors: liveVisitors } : null });
  });

  app.post('/api/rooms/:id/seat/mute', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const userId = String(authUser.id);
    const seatNumber = Number(req.body?.seatNumber);
    const isMuted = Boolean(req.body?.isMuted);

    const seat = db
      .prepare('SELECT user_id FROM room_seats WHERE room_id = ? AND seat_number = ?')
      .get(roomId, seatNumber) as { user_id: string | null } | undefined;
    if (!seat) {
      res.status(404).json({ error: 'Seat not found' });
      return;
    }
    const role = getRoomUserRole(roomId, userId);
    const canMod = role === 'owner' || role === 'admin' || role === 'moderator' || authUser.role === 'admin' || seat.user_id === userId;
    if (!canMod) {
      res.status(403).json({ error: 'Permission denied' });
      return;
    }
    if (seat.user_id && seat.user_id !== userId && isSvipKickMuteProtected(seat.user_id)) {
      res.status(403).json({ error: 'SVIP 5, 6 & 7 users are protected and cannot be muted by room owners.' });
      return;
    }
    db.prepare('UPDATE room_seats SET is_muted = ? WHERE room_id = ? AND seat_number = ?').run(
      isMuted ? 1 : 0,
      roomId,
      seatNumber
    );
    if (seat.user_id) invalidateVoiceSeatCache(roomId, seat.user_id);
    if (seat.user_id && seat.user_id !== userId) {
      sendToUser(seat.user_id, 'room:muted_notice', { roomId, seatNumber, isMuted });
    }
    const snap = getRoomSnapshot(roomId);
    const liveVisitors = getRoomVisitors(roomId);
    const liveCount = liveVisitors.length;
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: liveCount,
        visitors: liveVisitors,
      });
    }
    res.json({ ok: true, room: snap ? { ...snap, listenerCount: liveCount, visitors: liveVisitors } : null });
  });

  app.post('/api/rooms/:id/seat/lock', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const userId = String(authUser.id);
    const seatNumber = Number(req.body?.seatNumber);
    const isLocked = Boolean(req.body?.isLocked);

    const role = getRoomUserRole(roomId, userId);
    if (role !== 'owner' && role !== 'admin' && role !== 'moderator' && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Moderator permission required' });
      return;
    }
    if (isLocked) {
      const prevSeat = db
        .prepare('SELECT user_id FROM room_seats WHERE room_id = ? AND seat_number = ?')
        .get(roomId, seatNumber) as { user_id: string | null } | undefined;
      if (prevSeat?.user_id && prevSeat.user_id !== userId && isSvipKickMuteProtected(prevSeat.user_id)) {
        res.status(403).json({ error: 'SVIP 5, 6 & 7 users are protected and cannot be kicked off mic by room owners.' });
        return;
      }
    }
    db.prepare(
      'UPDATE room_seats SET is_locked = ?, user_id = CASE WHEN ? = 1 THEN NULL ELSE user_id END, is_muted = CASE WHEN ? = 1 THEN 0 ELSE is_muted END WHERE room_id = ? AND seat_number = ?'
    ).run(isLocked ? 1 : 0, isLocked ? 1 : 0, isLocked ? 1 : 0, roomId, seatNumber);

    const snap = getRoomSnapshot(roomId);
    const liveVisitors = getRoomVisitors(roomId);
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: liveVisitors.length,
        visitors: liveVisitors,
      });
    }
    res.json({ ok: true, room: snap ? { ...snap, listenerCount: liveVisitors.length, visitors: liveVisitors } : null });
  });

  app.get('/api/rooms/:id/contributions', (req, res) => {
    const roomId = String(req.params.id);
    const period = String(req.query.period || 'daily');
    let dateFilter = '';
    if (period === 'daily') dateFilter = "AND gh.created_at >= datetime('now', '-1 day')";
    else if (period === 'weekly') dateFilter = "AND gh.created_at >= datetime('now', '-7 days')";
    else if (period === 'monthly') dateFilter = "AND gh.created_at >= datetime('now', '-30 days')";

    const excludedContrib = Array.from(FAKE_SYSTEM_USER_IDS);
    const contributors = db
      .prepare(
        `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level, u.user_level,
                SUM(gh.coins_spent) as total_coins
         FROM gift_history gh
         JOIN users u ON u.id = gh.sender_id
         WHERE gh.room_id = ?
           AND u.id NOT IN (${excludedContrib.map(() => '?').join(',')})
           ${dateFilter}
         GROUP BY u.id
         ORDER BY total_coins DESC
         LIMIT 25`
      )
      .all(roomId, ...excludedContrib);
    res.json({ period, contributors });
  });

  app.get('/api/rooms/:id/coins-jar', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const roomId = String(req.params.id);
    const room = db.prepare('SELECT id, title, coins_jar, owner_id FROM rooms WHERE id = ?').get(roomId) as
      | { id: string; title: string; coins_jar: number; owner_id: string }
      | undefined;
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    ensureUserTasks(uid);
    const roomTasks = db
      .prepare("SELECT * FROM user_tasks WHERE user_id = ? AND task_key LIKE 'room_invite_%'")
      .all(uid) as Record<string, unknown>[];

    const labels: Record<string, string> = {
      room_invite_1: 'Successfully invited 1 user on mic.',
      room_invite_10: 'Successfully invited 10 users on mic.',
      room_invite_3_new: 'Successfully invited 3 new users on mic.',
    };

    res.json({
      roomId: room.id,
      roomTitle: room.title,
      coinsJar: room.coins_jar,
      tasks: roomTasks.map((t) => ({
        taskKey: String(t.task_key),
        title: labels[String(t.task_key)] || String(t.task_key),
        progress: Number(t.progress),
        target: Number(t.target),
        rewardCoins: Number(t.reward_coins),
        rewardExp: 0,
        claimed: Boolean(t.claimed),
      })),
    });
  });

  app.get('/api/rooms/:id/rocket', requireAuth, (req, res) => {
    const roomId = String(req.params.id);
    const status = getRoomRocketStatus(roomId);
    if (!status) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    res.json(status);
  });

  app.get('/api/rocket/config', requireAuth, (_req, res) => {
    res.json({ config: getRocketAdminConfig(), defaults: DEFAULT_ROCKET_ADMIN_CONFIG });
  });

  app.get('/api/admin/rocket-config', requireAddmanPermission('rocket'), (_req, res) => {
    res.json({ config: getRocketAdminConfig(), defaults: DEFAULT_ROCKET_ADMIN_CONFIG });
  });

  app.put('/api/admin/rocket-config', requireAddmanPermission('rocket'), (req, res) => {
    const body = req.body || {};
    const saved = saveRocketAdminConfig({
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      autoLaunch: typeof body.autoLaunch === 'boolean' ? body.autoLaunch : undefined,
      countdownSeconds: body.countdownSeconds !== undefined ? Number(body.countdownSeconds) : undefined,
      progressSpeed: body.progressSpeed !== undefined ? Number(body.progressSpeed) : undefined,
      dailyResetTime: typeof body.dailyResetTime === 'string' ? body.dailyResetTime : undefined,
      frameEntryRewardCoins:
        body.frameEntryRewardCoins !== undefined ? Number(body.frameEntryRewardCoins) : undefined,
      tiers: Array.isArray(body.tiers) ? body.tiers : undefined,
    });
    recordAdminAuditLog(
      req,
      'rocket_config_update',
      'RocketSystem',
      `Enabled=${saved.enabled} Auto=${saved.autoLaunch} FrameReward=${saved.frameEntryRewardCoins.toLocaleString()} Tiers=[${saved.tiers.map((t) => `LV${t.tier}:${t.requiredCoins / 1_000_000}M->${t.rewardCoins / 1_000_000}M`).join(', ')}]`
    );
    broadcastAll('rocket:config_updated', { config: saved });
    res.json({ ok: true, config: saved });
  });

  app.post('/api/admin/rocket-config/reset', requireAddmanPermission('rocket'), (req, res) => {
    const reset = resetRocketAdminConfig();
    recordAdminAuditLog(req, 'rocket_config_reset', 'RocketSystem', 'Reset Rocket Admin settings to defaults');
    broadcastAll('rocket:config_updated', { config: reset });
    res.json({ ok: true, config: reset });
  });

  const rocketVideoUploadsDir = path.join(uploadsDir, 'rockets');
  fs.mkdirSync(rocketVideoUploadsDir, { recursive: true });

  app.post(
    '/api/admin/rocket-config/tier/:tier/video',
    requireAddmanPermission('rocket'),
    express.raw({ type: '*/*', limit: '26mb' }),
    (req, res) => {
      const tierNum = Math.trunc(Number(req.params.tier));
      if (!Number.isFinite(tierNum) || tierNum < 1 || tierNum > 5) {
        res.status(400).json({ error: 'Rocket tier must be between 1 and 5.' });
        return;
      }
      const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (rawBuf.length === 0) {
        res.status(400).json({ error: 'Empty video file received.' });
        return;
      }
      if (rawBuf.length > 25 * 1024 * 1024) {
        res.status(413).json({ error: 'Rocket video must be 25MB or smaller.' });
        return;
      }
      const contentType = String(req.headers['content-type'] || 'video/mp4').toLowerCase();
      const ext = contentType.includes('webm') ? '.webm' : '.mp4';
      const mimeType = ext === '.webm' ? 'video/webm' : 'video/mp4';
      const filename = `rocket_lv${tierNum}_${Date.now()}${ext}`;
      const diskPath = path.join(rocketVideoUploadsDir, filename);
      const publicUrl = `/uploads/rockets/${filename}`;

      try {
        fs.writeFileSync(diskPath, rawBuf);
        persistUploadedMedia(publicUrl, rawBuf, mimeType);
      } catch {
        res.status(500).json({ error: 'Failed to save rocket video file.' });
        return;
      }

      const current = getRocketAdminConfig();
      const prevTier = current.tiers.find((t) => t.tier === tierNum);
      if (prevTier?.videoUrl && prevTier.videoUrl.startsWith('/uploads/rockets/')) {
        deletePersistedUploadedMedia(prevTier.videoUrl);
        try {
          const oldDisk = path.resolve(process.cwd(), prevTier.videoUrl.replace(/^\/+/, ''));
          if (oldDisk.startsWith(rocketVideoUploadsDir) && fs.existsSync(oldDisk)) {
            fs.unlinkSync(oldDisk);
          }
        } catch {
          // ignore
        }
      }

      const nextTiers = current.tiers.map((t) =>
        t.tier === tierNum ? { ...t, videoUrl: publicUrl } : t
      );
      const saved = saveRocketAdminConfig({ tiers: nextTiers });
      recordAdminAuditLog(req, 'rocket_video_upload', 'RocketSystem', `Uploaded LV${tierNum} Rocket video (${publicUrl})`);
      broadcastAll('rocket:config_updated', { config: saved });
      res.json({ ok: true, videoUrl: publicUrl, config: saved });
    }
  );

  app.delete('/api/admin/rocket-config/tier/:tier/video', requireAddmanPermission('rocket'), (req, res) => {
    const tierNum = Math.trunc(Number(req.params.tier));
    if (!Number.isFinite(tierNum) || tierNum < 1 || tierNum > 5) {
      res.status(400).json({ error: 'Rocket tier must be between 1 and 5.' });
      return;
    }
    const current = getRocketAdminConfig();
    const prevTier = current.tiers.find((t) => t.tier === tierNum);
    if (prevTier?.videoUrl && prevTier.videoUrl.startsWith('/uploads/rockets/')) {
      deletePersistedUploadedMedia(prevTier.videoUrl);
      try {
        const oldDisk = path.resolve(process.cwd(), prevTier.videoUrl.replace(/^\/+/, ''));
        if (oldDisk.startsWith(rocketVideoUploadsDir) && fs.existsSync(oldDisk)) {
          fs.unlinkSync(oldDisk);
        }
      } catch {
        // ignore
      }
    }
    const nextTiers = current.tiers.map((t) => (t.tier === tierNum ? { ...t, videoUrl: '' } : t));
    const saved = saveRocketAdminConfig({ tiers: nextTiers });
    recordAdminAuditLog(req, 'rocket_video_remove', 'RocketSystem', `Removed custom video for LV${tierNum} Rocket`);
    broadcastAll('rocket:config_updated', { config: saved });
    res.json({ ok: true, config: saved });
  });

  app.post('/api/rooms/:id/rocket/launch', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const roomId = String(req.params.id);
    const uid = String(authUser.id);
    const room = db.prepare('SELECT id, owner_id FROM rooms WHERE id = ?').get(roomId) as
      | { id: string; owner_id: string }
      | undefined;
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const rRole = getRoomUserRole(roomId, uid);
    if (authUser.role !== 'admin' && room.owner_id !== uid && rRole !== 'owner' && rRole !== 'admin') {
      res.status(403).json({ error: 'Only Room Host/Admin can manually trigger a ready Rocket launch' });
      return;
    }
    const settlement = launchReadyRocketInRoom({
      roomId,
      triggerUserId: uid,
      triggerUsername: String(authUser.username || 'Host'),
      triggerAvatarUrl: String(authUser.avatar_url || authUser.avatarUrl || ''),
    });
    if (!settlement.launchEvent) {
      res.status(400).json({ error: 'Rocket energy is not yet at 100/100 or system is disabled' });
      return;
    }
    const lev = settlement.launchEvent;
    broadcastToRoom(roomId, 'room:rocket_launch', lev);
    const roomMeta = db
      .prepare('SELECT r.title, u.username as owner_name, u.avatar_url as owner_avatar FROM rooms r JOIN users u ON u.id = r.owner_id WHERE r.id = ?')
      .get(roomId) as { title?: string; owner_name?: string; owner_avatar?: string } | undefined;
    broadcastAll('rocket:global_launch', {
      id: lev.id,
      roomId,
      roomTitle: String(roomMeta?.title || lev.roomTitle || 'Live Room'),
      ownerName: String(roomMeta?.owner_name || lev.triggerUsername || 'Host'),
      ownerAvatar: String(roomMeta?.owner_avatar || ''),
      rocketTier: Number(lev.rocketTier || 1),
      rewardPoolCoins: Number(lev.rewardPoolCoins || 0),
      triggerUsername: lev.triggerUsername,
      launchedAtMs: lev.launchedAtMs,
    });
    for (const n of settlement.notificationsToPush) {
      sendToUser(n.userId, 'notification:new', {
        id: n.id,
        type: 'rocket_reward',
        title: n.title,
        body: n.body,
        createdAt: new Date().toISOString(),
      });
    }
    for (const rUid of settlement.rewardedUserIds) {
      const updatedRewardUser = getUserSafe(rUid);
      if (updatedRewardUser) {
        sendToUser(rUid, 'wallet:updated', { user: updatedRewardUser });
      }
    }
    const snap = getRoomSnapshot(roomId);
    if (snap) {
      broadcastToRoom(roomId, 'room:state', {
        ...snap,
        listenerCount: getRoomListenerCount(roomId),
      });
    }
    res.json({ ok: true, launchEvent: lev, status: getRoomRocketStatus(roomId) });
  });

  // ---------------- LUCKY GAMES ----------------
  app.post('/api/games/play', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const gameId = String(req.body?.gameId || 'Lucky77 Pro');
    const bet = Math.trunc(Number(req.body?.bet || 1000));
    const roomId = req.body?.roomId ? String(req.body.roomId) : '';

    if (!Number.isFinite(bet) || bet < 50_000) {
      res.status(400).json({ error: 'Minimum bet is 50,000 coins' });
      return;
    }

    const roll = Math.random();
    let multiplier = 0;
    let outcomeLabel = 'Try Again!';
    if (roll > 0.96) {
      multiplier = 8;
      outcomeLabel = 'MEGA JACKPOT 8x!';
    } else if (roll > 0.88) {
      multiplier = 3;
      outcomeLabel = 'SUPER WIN 3x!';
    } else if (roll > 0.68) {
      multiplier = 2;
      outcomeLabel = 'DOUBLE WIN 2x!';
    } else if (roll > 0.48) {
      multiplier = 1.5;
      outcomeLabel = 'NICE WIN 1.5x!';
    }

    const wonCoins = Math.floor(bet * multiplier);
    const netChange = wonCoins - bet;
    const jarCut = Math.max(10, Math.floor(bet * 0.05));
    const iconPool = ['🍒', '🍋', '💎', '7️⃣', '👑', '🚀', '🍀'];
    const symbols =
      multiplier >= 3
        ? ['7️⃣', '7️⃣', '7️⃣']
        : multiplier >= 1.5
        ? ['💎', '💎', '👑']
        : [
            iconPool[Math.floor(Math.random() * iconPool.length)],
            iconPool[Math.floor(Math.random() * iconPool.length)],
            iconPool[Math.floor(Math.random() * iconPool.length)],
          ];

    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number };
      if (!fresh || fresh.coins < bet) {
        return { error: 'Insufficient coins balance for this spin.' };
      }
      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(netChange, uid);
      if (roomId) {
        db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarCut, roomId);
      }
      db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'game',
        'coins',
        netChange,
        `${gameId} (${multiplier}x)`
      );
      db.prepare(
        `INSERT INTO game_bet_history (id, user_id, game_name, bet_amount, won_amount, net_amount, result, details)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `gbh_${crypto.randomUUID()}`,
        uid,
        gameId,
        bet,
        wonCoins,
        netChange,
        wonCoins > 0 ? 'win' : 'loss',
        `${outcomeLabel} (${multiplier}x)`
      );
      return { ok: true };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }

    if (roomId && wonCoins >= bet * 2) {
      broadcastToRoom(roomId, 'room:chat', {
        id: `rm_${crypto.randomUUID()}`,
        roomId,
        userId: uid,
        username: authUser.username,
        avatarUrl: authUser.avatarUrl,
        vipLevel: authUser.vipLevel,
        svipLevel: authUser.svipLevel,
        userLevel: authUser.userLevel,
        message: `won ${wonCoins.toLocaleString()} coins in ${gameId}!`,
        type: 'system',
        giftIcon: '🎰',
        createdAt: new Date().toISOString(),
      });
    }
    broadcastGameWinGlobal(roomId, uid, gameId, '🎰', wonCoins);

    res.json({
      user: getUserSafe(uid),
      gameId,
      bet,
      wonCoins,
      multiplier,
      symbols,
      outcomeLabel,
    });
  });

  // Aviator (Crash) state store (authoritative server settlement)
  const activeCrashRounds = new Map<
    string,
    { userId: string; roomId: string; bet: number; crashPoint: number; cashedOut: boolean; createdAt: number }
  >();
  const userCrashProgress = new Map<string, { roundsSinceHigh: number; nextHighAt: number }>();

  const pickNextHighRocketThreshold = (): number => {
    // Mostly every 10–15 bets (72%), occasionally 8–10 bets (28%)
    if (Math.random() < 0.72) {
      return 10 + Math.floor(Math.random() * 6); // 10..15
    }
    return 8 + Math.floor(Math.random() * 3); // 8..10
  };

  const generateCrashPointForUser = (uid: string): number => {
    let prog = userCrashProgress.get(uid);
    if (!prog) {
      prog = { roundsSinceHigh: 0, nextHighAt: pickNextHighRocketThreshold() };
      userCrashProgress.set(uid, prog);
    }
    prog.roundsSinceHigh += 1;

    // Guaranteed high flight after 8–15 bets (mostly 10–15 bets)
    if (prog.roundsSinceHigh >= prog.nextHighAt) {
      prog.roundsSinceHigh = 0;
      prog.nextHighAt = pickNextHighRocketThreshold();
      const highRoll = Math.random();
      if (highRoll < 0.3) {
        // 25x to 50x big Aviator flight
        return Number((25 + Math.random() * 25).toFixed(2));
      }
      if (highRoll < 0.58) {
        // 24x to 25.5x zone
        return Number((24 + Math.random() * 1.5).toFixed(2));
      }
      if (highRoll < 0.84) {
        // 20x to 23.99x zone
        return Number((20 + Math.random() * 3.99).toFixed(2));
      }
      // 25x peak zone
      return Number((24.8 + Math.random() * 0.7).toFixed(2));
    }

    const r = Math.random();
    if (r < 0.14) {
      return Number((1.02 + Math.random() * 0.18).toFixed(2));
    }
    if (r < 0.56) {
      return Number((1.2 + Math.random() * 1.25).toFixed(2));
    }
    if (r < 0.85) {
      return Number((2.45 + Math.random() * 3.35).toFixed(2));
    }
    if (r < 0.96) {
      return Number((5.8 + Math.random() * 7.2).toFixed(2));
    }
    // Occasional early high flight (20x–35x), resets cycle cleanly
    prog.roundsSinceHigh = 0;
    prog.nextHighAt = pickNextHighRocketThreshold();
    return Number((20 + Math.random() * 15).toFixed(2));
  };

  app.post('/api/games/crash/start', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const bet = Math.trunc(Number(req.body?.bet || 1000));
    const roomId = req.body?.roomId ? String(req.body.roomId) : '';
    const existingRoundId = req.body?.roundId ? String(req.body.roundId) : '';

    if (!Number.isFinite(bet) || bet < 50_000 || bet > 10_000_000) {
      res.status(400).json({ error: 'Bet must be between 50,000 and 10,000,000 coins' });
      return;
    }

    // Prune stale rounds (> 5 mins)
    const now = Date.now();
    for (const [key, val] of activeCrashRounds.entries()) {
      if (now - val.createdAt > 300_000) activeCrashRounds.delete(key);
    }

    // Stack onto an active round if roundId is supplied and belongs to this user
    if (existingRoundId) {
      const existing = activeCrashRounds.get(existingRoundId);
      if (existing && existing.userId === uid && !existing.cashedOut) {
        const topupTx = db.transaction(() => {
          const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number };
          if (!fresh || fresh.coins < bet) {
            return { error: 'Insufficient coins balance to stack onto this bet.' };
          }
          const upd = db
            .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?')
            .run(bet, uid, bet);
          if (!upd || upd.changes === 0) {
            return { error: 'Insufficient coins balance to stack onto this bet.' };
          }
          if (roomId) {
            const jarCut = Math.max(10, Math.floor(bet * 0.03));
            db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarCut, roomId);
          }
          db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
            `tx_${crypto.randomUUID()}`,
            uid,
            'game',
            'coins',
            -bet,
            `Aviator add bet (+${bet.toLocaleString()})`
          );
          db.prepare(
            `UPDATE game_bet_history
             SET bet_amount = bet_amount + ?, net_amount = net_amount - ?
             WHERE id = ? AND user_id = ?`
          ).run(bet, bet, existingRoundId, uid);
          return { ok: true };
        })();

        if ('error' in topupTx) {
          res.status(400).json({ error: topupTx.error });
          return;
        }

        existing.bet += bet;
        res.json({
          roundId: existingRoundId,
          crashPoint: existing.crashPoint,
          bet: existing.bet,
          addedBet: bet,
          user: getUserSafe(uid),
        });
        return;
      }
    }

    const crashPoint = generateCrashPointForUser(uid);

    const roundId = `cr_${crypto.randomUUID()}`;
    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number };
      if (!fresh || fresh.coins < bet) {
        return { error: 'Insufficient coins balance for this Aviator bet.' };
      }
      const upd = db
        .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?')
        .run(bet, uid, bet);
      if (!upd || upd.changes === 0) {
        return { error: 'Insufficient coins balance for this Aviator bet.' };
      }
      if (roomId) {
        const jarCut = Math.max(10, Math.floor(bet * 0.03));
        db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarCut, roomId);
      }
      db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'game',
        'coins',
        -bet,
        `Aviator bet (${bet.toLocaleString()})`
      );
      db.prepare(
        `INSERT INTO game_bet_history (id, user_id, game_name, bet_amount, won_amount, net_amount, result, details)
         VALUES (?, ?, 'Aviator', ?, 0, ?, 'loss', 'Aviator Flight')`
      ).run(roundId, uid, bet, -bet);
      return { ok: true };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }

    activeCrashRounds.set(roundId, {
      userId: uid,
      roomId,
      bet,
      crashPoint,
      cashedOut: false,
      createdAt: now,
    });

    res.json({
      roundId,
      crashPoint,
      bet,
      addedBet: bet,
      user: getUserSafe(uid),
    });
  });

  app.post('/api/games/crash/cashout', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const roundId = String(req.body?.roundId || '');
    const multiplier = Number(Number(req.body?.multiplier || 0).toFixed(2));

    const round = activeCrashRounds.get(roundId);
    if (!round || round.userId !== uid) {
      res.status(404).json({ error: 'Active Aviator round not found.' });
      return;
    }
    if (round.cashedOut) {
      res.status(400).json({ error: 'Prize already collected for this round.' });
      return;
    }
    if (!Number.isFinite(multiplier) || multiplier < 1.01 || multiplier > round.crashPoint + 0.005) {
      res.status(400).json({ error: 'Plane flew away before cashout!' });
      return;
    }

    round.cashedOut = true;
    activeCrashRounds.delete(roundId);

    const wonCoins = Math.floor(round.bet * multiplier);
    db.transaction(() => {
      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(wonCoins, uid);
      db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'game',
        'coins',
        wonCoins,
        `Aviator cashout (${multiplier.toFixed(2)}x)`
      );
      db.prepare(
        `UPDATE game_bet_history
         SET won_amount = ?, net_amount = ? - bet_amount, result = 'win', details = ?
         WHERE id = ? AND user_id = ?`
      ).run(wonCoins, wonCoins, `Cashout @${multiplier.toFixed(2)}x`, roundId, uid);
    })();

    if (round.roomId && wonCoins >= round.bet * 1.5) {
      broadcastToRoom(round.roomId, 'room:chat', {
        id: `rm_${crypto.randomUUID()}`,
        roomId: round.roomId,
        userId: uid,
        username: authUser.username,
        avatarUrl: authUser.avatarUrl,
        vipLevel: authUser.vipLevel,
        svipLevel: authUser.svipLevel,
        userLevel: authUser.userLevel,
        message: `cashed out ${wonCoins.toLocaleString()} coins (${multiplier.toFixed(2)}x) in Aviator!`,
        type: 'system',
        giftIcon: '✈️',
        createdAt: new Date().toISOString(),
      });
    }
    broadcastGameWinGlobal(round.roomId, uid, 'Aviator', '✈️', wonCoins);

    res.json({
      wonCoins,
      multiplier,
      user: getUserSafe(uid),
    });
  });

  // Live Game Active-Presence Tracking: ONLY show users actively open & playing in that game!
  const GAME_PRESENCE_TTL_MS = 22_000;
  const activeGamePresence = new Map<string, Map<string, number>>();

  const normalizeGamePresenceKey = (raw: string): string => {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return '';
    if (s.includes('aviator') || s.includes('crash')) return 'crash';
    if (s.includes('delicious')) return 'delicious';
    if (s.includes('teen') || s.includes('patti')) return 'teenpatti';
    if (s.includes('circus') || s === 'wheel') return 'wheel';
    if (s.includes('777') || s.includes('slots')) return 'slots';
    if (s.includes('77')) return 'fruit77';
    if (s.includes('fruit')) return 'luckyfruit';
    return s;
  };

  const markUserActiveInGame = (rawGameKey: string, userId: string) => {
    const key = normalizeGamePresenceKey(rawGameKey);
    if (!key || !userId) return;
    let map = activeGamePresence.get(key);
    if (!map) {
      map = new Map<string, number>();
      activeGamePresence.set(key, map);
    }
    map.set(userId, Date.now());
  };

  const removeUserFromGame = (rawGameKey: string, userId: string) => {
    const key = normalizeGamePresenceKey(rawGameKey);
    if (!key || !userId) return;
    activeGamePresence.get(key)?.delete(userId);
    if (key === 'crash') {
      for (const [roundId, entry] of activeCrashRounds.entries()) {
        if (entry.userId === userId) {
          activeCrashRounds.delete(roundId);
        }
      }
    }
  };

  removeUserFromAllGamesFn = (userId: string) => {
    for (const [key, map] of activeGamePresence.entries()) {
      map.delete(userId);
      if (key === 'crash') {
        for (const [roundId, entry] of activeCrashRounds.entries()) {
          if (entry.userId === userId) {
            activeCrashRounds.delete(roundId);
          }
        }
      }
    }
  };

  const isUserActiveInGame = (rawGameKey: string, userId: string): boolean => {
    const key = normalizeGamePresenceKey(rawGameKey);
    if (!key || !userId) return false;
    const map = activeGamePresence.get(key);
    if (!map) return false;
    const ts = map.get(userId);
    if (!ts) return false;
    if (Date.now() - ts > GAME_PRESENCE_TTL_MS) {
      map.delete(userId);
      return false;
    }
    return true;
  };

  app.post('/api/games/presence/join', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const gameKey = normalizeGamePresenceKey(String(req.body?.gameKey || ''));
    if (gameKey) markUserActiveInGame(gameKey, uid);
    res.json({ ok: true });
  });

  app.post('/api/games/presence/leave', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const gameKey = normalizeGamePresenceKey(String(req.body?.gameKey || ''));
    if (gameKey) removeUserFromGame(gameKey, uid);
    else removeUserFromAllGamesFn(uid);
    res.json({ ok: true });
  });

  app.get('/api/games/crash/live-bets', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    markUserActiveInGame('crash', String(authUser.id));
    const now = Date.now();
    for (const [key, val] of activeCrashRounds.entries()) {
      if (now - val.createdAt > 120_000) activeCrashRounds.delete(key);
    }

    type LiveBetItem = {
      id: string;
      userId: string;
      username: string;
      uniqueUid: string;
      avatarUrl: string;
      bet: number;
      wonCoins: number;
      cashedOut: boolean;
      multiplier: number | null;
      isLive: boolean;
    };

    const userStmt = db.prepare('SELECT username, unique_uid, avatar_url FROM users WHERE id = ?');
    const bets: LiveBetItem[] = [];
    const activeEntries = Array.from(activeCrashRounds.entries()).sort((a, b) => b[1].bet - a[1].bet);

    // Strictly show ONLY players who have an active bet right now AND have NOT closed the game
    for (const [roundId, entry] of activeEntries) {
      if (!isUserActiveInGame('crash', entry.userId)) continue;
      const u = userStmt.get(entry.userId) as
        | { username?: string; unique_uid?: string; avatar_url?: string }
        | undefined;
      bets.push({
        id: roundId,
        userId: entry.userId,
        username: String(u?.username || u?.unique_uid || 'Player'),
        uniqueUid: String(u?.unique_uid || ''),
        avatarUrl: String(u?.avatar_url || ''),
        bet: Number(entry.bet || 0),
        wonCoins: 0,
        cashedOut: Boolean(entry.cashedOut),
        multiplier: null,
        isLive: true,
      });
    }

    const activePool = bets.reduce((sum, item) => sum + item.bet, 0);

    res.json({
      bets,
      activeCount: bets.length,
      totalPool: activePool,
    });
  });

  // Synchronized Server-Authoritative Multiplayer Live Game Tables (shared clock, shared pools, shared winner for all users)
  const liveGameEngine = createLiveGameEngine({
    db,
    broadcastAll,
    broadcastToRoom,
    broadcastGameWinGlobal,
    getUserSafe,
  });

  app.get('/api/games/live/:gameKey/state', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const gameKey = String(req.params.gameKey || '');
    if (!liveGameEngine.isValidGameKey(gameKey)) {
      res.status(404).json({ error: 'Unknown live game table.' });
      return;
    }
    markUserActiveInGame(gameKey, uid);
    res.json({
      state: liveGameEngine.getState(gameKey, uid),
      user: getUserSafe(uid),
    });
  });

  app.post('/api/games/live/:gameKey/bet', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const gameKey = String(req.params.gameKey || '');
    if (!liveGameEngine.isValidGameKey(gameKey)) {
      res.status(404).json({ error: 'Unknown live game table.' });
      return;
    }
    markUserActiveInGame(gameKey, uid);
    const roomId = req.body?.roomId ? String(req.body.roomId) : '';
    const mode = req.body?.mode === 'advanced' ? 'advanced' : req.body?.mode === 'basic' ? 'basic' : undefined;
    const rawBets =
      req.body?.bets && typeof req.body.bets === 'object'
        ? (req.body.bets as Record<string, number>)
        : req.body?.choice && req.body?.amount
        ? { [String(req.body.choice)]: Number(req.body.amount) }
        : {};

    const result = liveGameEngine.placeBet({
      gameKey,
      uid,
      roomId,
      bets: rawBets,
      mode,
    });
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  // Greedy Circus Ferris Wheel
  app.post('/api/games/wheel/spin', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const roomId = req.body?.roomId ? String(req.body.roomId) : '';
    const mode = req.body?.mode === 'advanced' ? 'advanced' : 'basic';
    const rawBets = (req.body?.bets && typeof req.body.bets === 'object' ? req.body.bets : {}) as Record<string, unknown>;

    const baseMultipliers: Record<string, number> = {
      rabbit: 5,
      monkey: 5,
      sheep: 5,
      horse: 5,
      wolf: mode === 'advanced' ? 12 : 10,
      bear: mode === 'advanced' ? 18 : 15,
      tiger: mode === 'advanced' ? 30 : 25,
      lion: mode === 'advanced' ? 55 : 45,
    };
    const herbs = new Set(['rabbit', 'monkey', 'sheep', 'horse']);
    const meats = new Set(['wolf', 'bear', 'tiger', 'lion']);

    const cleanBets: Record<string, number> = {};
    let totalBet = 0;
    for (const key of [...Object.keys(baseMultipliers), 'salad', 'meat']) {
      const val = Math.trunc(Number(rawBets[key] || 0));
      if (Number.isFinite(val) && val > 0) {
        cleanBets[key] = val;
        totalBet += val;
      }
    }

    if (!Number.isFinite(totalBet) || totalBet < 50_000) {
      res.status(400).json({ error: 'Total bet must be at least 50,000 coins to spin.' });
      return;
    }

    const weightedPool: Array<{ id: string; w: number }> = [
      { id: 'rabbit', w: 19 },
      { id: 'monkey', w: 19 },
      { id: 'sheep', w: 19 },
      { id: 'horse', w: 19 },
      { id: 'wolf', w: 10 },
      { id: 'bear', w: 7 },
      { id: 'tiger', w: 4.5 },
      { id: 'lion', w: 2.5 },
    ];
    const totalWeight = weightedPool.reduce((acc, p) => acc + p.w, 0);
    let pick = Math.random() * totalWeight;
    let winnerId = 'rabbit';
    for (const p of weightedPool) {
      pick -= p.w;
      if (pick <= 0) {
        winnerId = p.id;
        break;
      }
    }

    const mult = baseMultipliers[winnerId] || 5;
    let wonCoins = (cleanBets[winnerId] || 0) * mult;
    const groupMult = mode === 'advanced' ? 2.2 : 2;
    if (herbs.has(winnerId) && cleanBets.salad) {
      wonCoins += Math.floor(cleanBets.salad * groupMult);
    }
    if (meats.has(winnerId) && cleanBets.meat) {
      wonCoins += Math.floor(cleanBets.meat * groupMult);
    }

    const netChange = wonCoins - totalBet;

    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number };
      if (!fresh || fresh.coins < totalBet) {
        return { error: 'Insufficient coins balance for these Ferris Wheel bets.' };
      }
      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(netChange, uid);
      if (roomId) {
        const jarCut = Math.max(10, Math.floor(totalBet * 0.04));
        db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarCut, roomId);
      }
      db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'game',
        'coins',
        netChange,
        `Greedy Circus (${winnerId.toUpperCase()} x${mult})`
      );
      db.prepare(
        `INSERT INTO game_bet_history (id, user_id, game_name, bet_amount, won_amount, net_amount, result, details)
         VALUES (?, ?, 'Greedy Circus', ?, ?, ?, ?, ?)`
      ).run(
        `gbh_${crypto.randomUUID()}`,
        uid,
        totalBet,
        wonCoins,
        netChange,
        wonCoins > 0 ? 'win' : 'loss',
        `${winnerId.toUpperCase()} x${mult}`
      );
      return { ok: true };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }

    if (roomId && wonCoins >= totalBet * 2) {
      broadcastToRoom(roomId, 'room:chat', {
        id: `rm_${crypto.randomUUID()}`,
        roomId,
        userId: uid,
        username: authUser.username,
        avatarUrl: authUser.avatarUrl,
        vipLevel: authUser.vipLevel,
        svipLevel: authUser.svipLevel,
        userLevel: authUser.userLevel,
        message: `won ${wonCoins.toLocaleString()} coins on ${winnerId.toUpperCase()} (x${mult}) in Greedy Circus!`,
        type: 'system',
        giftIcon: '🎡',
        createdAt: new Date().toISOString(),
      });
    }
    broadcastGameWinGlobal(roomId, uid, 'Greedy Circus', '🎡', wonCoins);

    res.json({
      winnerId,
      multiplierApplied: mult,
      wonCoins,
      totalBet,
      user: getUserSafe(uid),
    });
  });

  // Delicious 8-Food Ferris Wheel (Tomato/Cabbage/Corn/Carrot 5x, Hotdog 10x, Skewer 15x, Chicken 25x, Steak 45x)
  app.post('/api/games/delicious/spin', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const roomId = req.body?.roomId ? String(req.body.roomId) : '';
    const rawBets = (req.body?.bets && typeof req.body.bets === 'object' ? req.body.bets : {}) as Record<string, unknown>;

    const foodMultipliers: Record<string, number> = {
      hotdog: 10,
      skewer: 15,
      chicken: 25,
      steak: 45,
      carrot: 5,
      corn: 5,
      cabbage: 5,
      tomato: 5,
    };

    const foodLabels: Record<string, string> = {
      hotdog: 'Hot Dog',
      skewer: 'BBQ Skewer',
      chicken: 'Chicken Leg',
      steak: 'Steak',
      carrot: 'Carrot',
      corn: 'Corn',
      cabbage: 'Cabbage',
      tomato: 'Tomato',
    };

    const cleanBets: Record<string, number> = {};
    let totalBet = 0;
    for (const key of Object.keys(foodMultipliers)) {
      const val = Math.trunc(Number(rawBets[key] || 0));
      if (Number.isFinite(val) && val > 0) {
        cleanBets[key] = val;
        totalBet += val;
      }
    }

    if (!Number.isFinite(totalBet) || totalBet < 10_000) {
      res.status(400).json({ error: 'Total bet must be at least 10,000 coins to play Delicious.' });
      return;
    }

    const weightedPool: Array<{ id: string; w: number }> = [
      { id: 'tomato', w: 19 },
      { id: 'cabbage', w: 19 },
      { id: 'corn', w: 19 },
      { id: 'carrot', w: 19 },
      { id: 'hotdog', w: 10 },
      { id: 'skewer', w: 7 },
      { id: 'chicken', w: 4.5 },
      { id: 'steak', w: 2.5 },
    ];
    const totalWeight = weightedPool.reduce((acc, p) => acc + p.w, 0);
    let pick = Math.random() * totalWeight;
    let winnerId = 'tomato';
    for (const p of weightedPool) {
      pick -= p.w;
      if (pick <= 0) {
        winnerId = p.id;
        break;
      }
    }

    const mult = foodMultipliers[winnerId] || 5;
    const wonCoins = (cleanBets[winnerId] || 0) * mult;
    const netChange = wonCoins - totalBet;
    const label = foodLabels[winnerId] || winnerId;

    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number };
      if (!fresh || fresh.coins < totalBet) {
        return { error: 'Insufficient coins balance for these Delicious bets.' };
      }
      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(netChange, uid);
      if (roomId) {
        const jarCut = Math.max(10, Math.floor(totalBet * 0.04));
        db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarCut, roomId);
      }
      db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'game',
        'coins',
        netChange,
        `Delicious (${label} x${mult})`
      );
      db.prepare(
        `INSERT INTO game_bet_history (id, user_id, game_name, bet_amount, won_amount, net_amount, result, details)
         VALUES (?, ?, 'Delicious', ?, ?, ?, ?, ?)`
      ).run(
        `gbh_${crypto.randomUUID()}`,
        uid,
        totalBet,
        wonCoins,
        netChange,
        wonCoins > 0 ? 'win' : 'loss',
        `${label} x${mult}`
      );
      const todayRow = db
        .prepare(
          `SELECT COALESCE(SUM(won_amount), 0) AS total
           FROM game_bet_history
           WHERE user_id = ? AND game_name = 'Delicious' AND created_at >= date('now')`
        )
        .get(uid) as { total: number } | undefined;
      return { ok: true, todayPrize: Number(todayRow?.total || 0) };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }

    if (roomId && wonCoins >= totalBet * 2) {
      broadcastToRoom(roomId, 'room:chat', {
        id: `rm_${crypto.randomUUID()}`,
        roomId,
        userId: uid,
        username: authUser.username,
        avatarUrl: authUser.avatarUrl,
        vipLevel: authUser.vipLevel,
        svipLevel: authUser.svipLevel,
        userLevel: authUser.userLevel,
        message: `won ${wonCoins.toLocaleString()} coins on ${label} (x${mult}) in Delicious!`,
        type: 'system',
        giftIcon: '🍽️',
        createdAt: new Date().toISOString(),
      });
    }
    broadcastGameWinGlobal(roomId, uid, 'Delicious', '🍽️', wonCoins);

    res.json({
      winnerId,
      multiplierApplied: mult,
      wonCoins,
      totalBet,
      todayPrize: tx.todayPrize,
      user: getUserSafe(uid),
    });
  });

  app.get('/api/games/delicious/status', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    markUserActiveInGame('delicious', uid);
    const todayRow = db
      .prepare(
        `SELECT COALESCE(SUM(won_amount), 0) AS total
         FROM game_bet_history
         WHERE user_id = ? AND game_name = 'Delicious' AND created_at >= date('now')`
      )
      .get(uid) as { total: number } | undefined;

    const rawRankingRows = db
      .prepare(
        `SELECT g.user_id, u.unique_uid, u.username, u.avatar_url,
                SUM(g.won_amount) AS total_won
         FROM game_bet_history g
         JOIN users u ON u.id = g.user_id
         WHERE g.game_name = 'Delicious' AND g.won_amount > 0 AND g.created_at >= date('now')
         GROUP BY g.user_id
         ORDER BY total_won DESC
         LIMIT 25`
      )
      .all() as Array<{
      user_id: string;
      unique_uid: string;
      username: string;
      avatar_url: string;
      total_won: number;
    }>;

    // Strictly hide any user who is NOT currently playing / has closed Delicious
    const rankingRows = rawRankingRows
      .filter((r) => isUserActiveInGame('delicious', String(r.user_id)))
      .slice(0, 10);

    const roundNumber = 2441 + (Math.floor(Date.now() / 22000) % 7500);

    res.json({
      todayPrize: Number(todayRow?.total || 0),
      roundNumber,
      ranking: rankingRows.map((r) => ({
        userId: String(r.user_id),
        uniqueUid: String(r.unique_uid || ''),
        username: String(r.username || 'Player'),
        avatarUrl: String(r.avatar_url || ''),
        totalWon: Number(r.total_won || 0),
      })),
    });
  });

  // 77 Fruit Wheel (9-slice wheel: 4 Watermelon x2, 4 Plum x2, 1 "77" x8)
  app.post('/api/games/fruit77/spin', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const roomId = req.body?.roomId ? String(req.body.roomId) : '';
    const rawBets = (req.body?.bets && typeof req.body.bets === 'object' ? req.body.bets : {}) as Record<string, unknown>;

    const multipliers: Record<string, number> = {
      watermelon: 2,
      '77': 8,
      plum: 2,
    };

    const cleanBets: Record<string, number> = {};
    let totalBet = 0;
    for (const key of Object.keys(multipliers)) {
      const val = Math.trunc(Number(rawBets[key] || 0));
      if (Number.isFinite(val) && val > 0) {
        cleanBets[key] = val;
        totalBet += val;
      }
    }

    if (!Number.isFinite(totalBet) || totalBet < 50_000) {
      res.status(400).json({ error: 'Total bet must be at least 50,000 coins on Watermelon, 77, or Plum.' });
      return;
    }

    // Exact 9-slice wheel clockwise from top (0..8)
    const wheelSlices: Array<'plum' | 'watermelon' | '77'> = [
      'plum',       // 0 (12:00)
      'watermelon', // 1
      'plum',       // 2
      '77',         // 3 (pink 77 slice)
      'watermelon', // 4
      'plum',       // 5
      'watermelon', // 6
      'plum',       // 7
      'watermelon', // 8
    ];

    const sliceIndex = Math.floor(Math.random() * wheelSlices.length);
    const winnerId = wheelSlices[sliceIndex];
    const mult = multipliers[winnerId] || 2;

    // When "77" lands, automatically trigger 1 or 2 bonus fruits (Watermelon and/or Plum x2) alongside 77 (x8)
    let bonusFruits: Array<'watermelon' | 'plum'> = [];
    let wonCoins = (cleanBets[winnerId] || 0) * mult;
    if (winnerId === '77') {
      const bonusCombos: Array<Array<'watermelon' | 'plum'>> = [
        ['watermelon'],
        ['plum'],
        ['watermelon', 'plum'],
      ];
      bonusFruits = bonusCombos[Math.floor(Math.random() * bonusCombos.length)];
      for (const bf of bonusFruits) {
        wonCoins += (cleanBets[bf] || 0) * (multipliers[bf] || 2);
      }
    }

    const netChange = wonCoins - totalBet;
    const detailLabel =
      winnerId === '77' && bonusFruits.length > 0
        ? `77 x8 + ${bonusFruits.map((f) => `${f.toUpperCase()} x2`).join(' & ')}`
        : `${winnerId.toUpperCase()} x${mult}`;

    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number };
      if (!fresh || fresh.coins < totalBet) {
        return { error: 'Insufficient coins balance for this spin.' };
      }
      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(netChange, uid);
      if (roomId) {
        const jarCut = Math.max(10, Math.floor(totalBet * 0.04));
        db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarCut, roomId);
      }
      db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'game',
        'coins',
        netChange,
        `77 Lucky (${detailLabel})`
      );
      db.prepare(
        `INSERT INTO game_bet_history (id, user_id, game_name, bet_amount, won_amount, net_amount, result, details)
         VALUES (?, ?, '77 Fruit Wheel', ?, ?, ?, ?, ?)`
      ).run(
        `gbh_${crypto.randomUUID()}`,
        uid,
        totalBet,
        wonCoins,
        netChange,
        wonCoins > 0 ? 'win' : 'loss',
        detailLabel
      );
      return { ok: true };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }

    if (roomId && wonCoins >= totalBet * 2) {
      broadcastToRoom(roomId, 'room:chat', {
        id: `rm_${crypto.randomUUID()}`,
        roomId,
        userId: uid,
        username: authUser.username,
        avatarUrl: authUser.avatarUrl,
        vipLevel: authUser.vipLevel,
        svipLevel: authUser.svipLevel,
        userLevel: authUser.userLevel,
        message: `won ${wonCoins.toLocaleString()} coins on ${detailLabel} in 77 Lucky!`,
        type: 'system',
        giftIcon: winnerId === '77' ? '7️⃣' : winnerId === 'watermelon' ? '🍉' : '🫐',
        createdAt: new Date().toISOString(),
      });
    }
    broadcastGameWinGlobal(
      roomId,
      uid,
      '77 Lucky',
      winnerId === '77' ? '7️⃣' : winnerId === 'watermelon' ? '🍉' : '🫐',
      wonCoins
    );

    res.json({
      sliceIndex,
      winnerId,
      bonusFruits,
      multiplierApplied: mult,
      wonCoins,
      totalBet,
      user: getUserSafe(uid),
    });
  });

  // Non-monetary free-play points refill for Teen Patti & Fruit Lucky Spin testing
  app.post('/api/games/demo-refill', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const fresh = db.prepare('SELECT COALESCE(demo_points, 10000) as demo_points FROM users WHERE id = ?').get(uid) as
      | { demo_points: number }
      | undefined;
    const current = Number(fresh?.demo_points ?? 10000);
    const nextPoints = current < 10000 ? 10000 : current;
    db.prepare('UPDATE users SET demo_points = ? WHERE id = ?').run(nextPoints, uid);
    const user = getUserSafe(uid);
    res.json({ user, demoPoints: nextPoints });
  });

  // Fruit Lucky Spin (13-Second 3x3 8-Fruit Coin Arcade: 4x5x + 10x, 15x, 25x, 40x, 50K+ unlimited coin bets)
  app.post('/api/games/lucky-fruit/spin', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const roomId = req.body?.roomId ? String(req.body.roomId) : '';
    const rawBets = (req.body?.bets && typeof req.body.bets === 'object' ? req.body.bets : {}) as Record<string, unknown>;

    const fruitsMeta: Array<{
      id: 'lemon' | 'raspberry' | 'kiwi' | 'plum' | 'strawberry' | 'banana' | 'watermelon' | 'cherry';
      label: string;
      emoji: string;
      multiplier: number;
      weight: number;
    }> = [
      { id: 'lemon', label: 'Lemon', emoji: '🍋', multiplier: 5, weight: 18 },
      { id: 'raspberry', label: 'Raspberry', emoji: '🍇', multiplier: 5, weight: 18 },
      { id: 'kiwi', label: 'Kiwi', emoji: '🥝', multiplier: 5, weight: 18 },
      { id: 'plum', label: 'Plum', emoji: '🍑', multiplier: 5, weight: 18 },
      { id: 'banana', label: 'Banana', emoji: '🍌', multiplier: 10, weight: 11 },
      { id: 'strawberry', label: 'Strawberry', emoji: '🍓', multiplier: 15, weight: 8 },
      { id: 'watermelon', label: 'Watermelon', emoji: '🍉', multiplier: 25, weight: 6 },
      { id: 'cherry', label: 'Cherry', emoji: '🍒', multiplier: 40, weight: 3 },
    ];

    const cleanBets: Record<string, number> = {};
    let totalBet = 0;
    for (const f of fruitsMeta) {
      const val = Math.trunc(Number(rawBets[f.id] || 0));
      if (Number.isFinite(val) && val > 0) {
        cleanBets[f.id] = val;
        totalBet += val;
      }
    }

    if (totalBet > 0 && totalBet < 50_000) {
      res.status(400).json({ error: 'Minimum bet is 50,000 coins before the timer finishes.' });
      return;
    }

    const totalWeight = fruitsMeta.reduce((acc, f) => acc + f.weight, 0);
    let r = Math.random() * totalWeight;
    let picked = fruitsMeta[0];
    for (const f of fruitsMeta) {
      r -= f.weight;
      if (r <= 0) {
        picked = f;
        break;
      }
    }

    const wonCoins = (cleanBets[picked.id] || 0) * picked.multiplier;
    const netChange = wonCoins - totalBet;

    if (totalBet >= 50_000) {
      const tx = db.transaction(() => {
        const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number } | undefined;
        if (!fresh || fresh.coins < totalBet) {
          return { error: 'Insufficient coins balance for this round.' };
        }
        db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(netChange, uid);
        if (roomId) {
          const jarCut = Math.max(10, Math.floor(totalBet * 0.04));
          db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarCut, roomId);
        }
        db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
          `tx_${crypto.randomUUID()}`,
          uid,
          'game',
          'coins',
          netChange,
          `Fruit Lucky Spin (${picked.label} x${picked.multiplier})`
        );
        db.prepare(
          `INSERT INTO game_bet_history (id, user_id, game_name, bet_amount, won_amount, net_amount, result, details)
           VALUES (?, ?, 'Fruit Lucky Spin', ?, ?, ?, ?, ?)`
        ).run(
          `gbh_${crypto.randomUUID()}`,
          uid,
          totalBet,
          wonCoins,
          netChange,
          wonCoins > 0 ? 'win' : 'loss',
          `${picked.label} x${picked.multiplier}`
        );
        return { ok: true };
      })();

      if ('error' in tx) {
        res.status(400).json({ error: tx.error });
        return;
      }

      if (roomId && wonCoins >= totalBet * 3) {
        broadcastToRoom(roomId, 'room:chat', {
          id: `rm_${crypto.randomUUID()}`,
          roomId,
          userId: uid,
          username: authUser.username,
          avatarUrl: authUser.avatarUrl,
          vipLevel: authUser.vipLevel,
          svipLevel: authUser.svipLevel,
          userLevel: authUser.userLevel,
          message: `hit ${picked.label} (x${picked.multiplier}) and won ${wonCoins.toLocaleString()} coins in Fruit Lucky Spin!`,
          type: 'system',
          giftIcon: picked.emoji,
          createdAt: new Date().toISOString(),
        });
      }
      broadcastGameWinGlobal(roomId, uid, 'Fruit Lucky Spin', picked.emoji, wonCoins);
    }

    res.json({
      winnerFruit: picked.id,
      winnerLabel: picked.label,
      winnerEmoji: picked.emoji,
      multiplierApplied: picked.multiplier,
      wonCoins,
      totalBet,
      user: getUserSafe(uid),
    });
  });

  app.get('/api/games/lucky-fruit/status', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const pkt = getPktDateInfo();
    const row = db
      .prepare('SELECT claim_count FROM lucky_fruit_jjj_claims WHERE user_id = ? AND pkt_date = ?')
      .get(uid, pkt.todayPkt) as { claim_count: number } | undefined;
    const claimedToday = Number(row?.claim_count || 0);
    res.json({
      claimedToday,
      maxDailyClaims: 3,
      remainingClaims: Math.max(0, 3 - claimedToday),
    });
  });

  app.post('/api/games/lucky-fruit/jjj-bonus', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const pkt = getPktDateInfo();
    const rewardOptions = [15_000, 25_000, 35_000, 50_000];
    const bonusCoins = rewardOptions[Math.floor(Math.random() * rewardOptions.length)];

    const tx = db.transaction(() => {
      db.prepare(
        'INSERT OR IGNORE INTO lucky_fruit_jjj_claims (user_id, pkt_date, claim_count) VALUES (?, ?, 0)'
      ).run(uid, pkt.todayPkt);
      const upd = db
        .prepare(
          'UPDATE lucky_fruit_jjj_claims SET claim_count = claim_count + 1, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND pkt_date = ? AND claim_count < 3'
        )
        .run(uid, pkt.todayPkt);
      if (!upd || upd.changes === 0) {
        return { error: 'Daily JJJ bonus limit reached (3/3 today). Resets at 12:00 AM PKT!' };
      }
      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(bonusCoins, uid);
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'game_bonus',
        'coins',
        bonusCoins,
        `Fruit Lucky Spin JJ Bonus (${pkt.todayPkt} PKT)`
      );
      const latest = db
        .prepare('SELECT claim_count FROM lucky_fruit_jjj_claims WHERE user_id = ? AND pkt_date = ?')
        .get(uid, pkt.todayPkt) as { claim_count: number };
      return { claimedToday: Number(latest?.claim_count || 1) };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }

    res.json({
      bonusCoins,
      claimedToday: tx.claimedToday,
      maxDailyClaims: 3,
      remainingClaims: Math.max(0, 3 - tx.claimedToday),
      user: getUserSafe(uid),
    });
  });

  // Teen Patti (3-Panel 52-Card Coin Game: Fish | Tiger | Crown, 500K+ unlimited coin bets)
  app.post('/api/games/teenpatti/play', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const roomId = req.body?.roomId ? String(req.body.roomId) : '';
    const rawBets = (req.body?.bets && typeof req.body.bets === 'object' ? req.body.bets : {}) as Record<string, unknown>;

    const houses = ['fish', 'tiger', 'crown'] as const;
    type HouseId = (typeof houses)[number];

    const normalizedRaw: Record<HouseId, unknown> = {
      fish: rawBets.fish ?? rawBets.wolf ?? 0,
      tiger: rawBets.tiger ?? rawBets.lion ?? 0,
      crown: rawBets.crown ?? 0,
    };

    const cleanBets: Record<HouseId, number> = { fish: 0, tiger: 0, crown: 0 };
    let totalBet = 0;
    for (const h of houses) {
      const val = Math.trunc(Number(normalizedRaw[h] || 0));
      if (Number.isFinite(val) && val > 0) {
        cleanBets[h] = val;
        totalBet += val;
      }
    }

    if (totalBet > 0 && totalBet < 500_000) {
      res.status(400).json({ error: 'Minimum bet is 500,000 coins on Fish, Tiger, or Crown.' });
      return;
    }

    type Suit = 'S' | 'H' | 'D' | 'C';
    interface CardObj {
      rank: number; // 2..14 (14 = Ace)
      label: string;
      suit: Suit;
    }

    const rankLabels: Record<number, string> = {
      14: 'A',
      13: 'K',
      12: 'Q',
      11: 'J',
      10: '10',
      9: '9',
      8: '8',
      7: '7',
      6: '6',
      5: '5',
      4: '4',
      3: '3',
      2: '2',
    };

    const evalTeenPatti = (cards: CardObj[]) => {
      const sorted = [...cards].sort((a, b) => b.rank - a.rank);
      const r0 = sorted[0].rank;
      const r1 = sorted[1].rank;
      const r2 = sorted[2].rank;
      const isFlush = cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;
      const isTrio = r0 === r1 && r1 === r2;
      let isSeq = false;
      let seqHigh = r0;
      if (r0 === r1 + 1 && r1 === r2 + 1) {
        isSeq = true;
        seqHigh = r0;
      } else if (r0 === 14 && r1 === 3 && r2 === 2) {
        isSeq = true;
        seqHigh = 13.5;
      } else if (r0 === 14 && r1 === 13 && r2 === 12) {
        isSeq = true;
        seqHigh = 14;
      }

      let category = 1; // 6=Trail, 5=PureSeq, 4=Seq, 3=Color, 2=Pair, 1=High
      let handName = 'High Card';
      let tieScore: number[] = [r0, r1, r2];

      if (isTrio) {
        category = 6;
        handName = 'Trail';
        tieScore = [r0];
      } else if (isSeq && isFlush) {
        category = 5;
        handName = 'Pure Seq';
        tieScore = [seqHigh];
      } else if (isSeq) {
        category = 4;
        handName = 'Sequence';
        tieScore = [seqHigh];
      } else if (isFlush) {
        category = 3;
        handName = 'Color';
        tieScore = [r0, r1, r2];
      } else if (r0 === r1 || r1 === r2 || r0 === r2) {
        category = 2;
        handName = 'Pair';
        const pairRank = r0 === r1 ? r0 : r1 === r2 ? r1 : r0;
        const kicker = r0 === r1 ? r2 : r1 === r2 ? r0 : r1;
        tieScore = [pairRank, kicker];
      }

      const suitOrder: Record<Suit, number> = { S: 4, H: 3, D: 2, C: 1 };
      const suitTie = suitOrder[sorted[0].suit];
      const numericScore =
        category * 10_000_000 +
        (tieScore[0] || 0) * 50_000 +
        (tieScore[1] || 0) * 1_500 +
        (tieScore[2] || 0) * 40 +
        suitTie;

      return { category, handName, numericScore };
    };

    const suits: Suit[] = ['S', 'H', 'D', 'C'];
    const deck: CardObj[] = [];
    for (const suit of suits) {
      for (let rank = 2; rank <= 14; rank += 1) {
        deck.push({ rank, label: rankLabels[rank], suit });
      }
    }
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    const hands = {
      fish: { cards: deck.slice(0, 3), ...evalTeenPatti(deck.slice(0, 3)) },
      tiger: { cards: deck.slice(3, 6), ...evalTeenPatti(deck.slice(3, 6)) },
      crown: { cards: deck.slice(6, 9), ...evalTeenPatti(deck.slice(6, 9)) },
    };

    let winnerHouse: HouseId = 'fish';
    for (const h of houses) {
      if (hands[h].numericScore > hands[winnerHouse].numericScore) {
        winnerHouse = h;
      }
    }

    const payoutMultiplier = 2.9;
    const wonCoins = Math.floor((cleanBets[winnerHouse] || 0) * payoutMultiplier);
    const netChange = wonCoins - totalBet;
    const houseLabel = winnerHouse === 'fish' ? 'Fish' : winnerHouse === 'tiger' ? 'Tiger' : 'Crown';

    if (totalBet >= 500_000) {
      const tx = db.transaction(() => {
        const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number } | undefined;
        if (!fresh || fresh.coins < totalBet) {
          return { error: 'Insufficient coins balance for these Teen Patti bets.' };
        }
        db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(netChange, uid);
        if (roomId) {
          const jarCut = Math.max(10, Math.floor(totalBet * 0.04));
          db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarCut, roomId);
        }
        db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
          `tx_${crypto.randomUUID()}`,
          uid,
          'game',
          'coins',
          netChange,
          `Teen Patti (${houseLabel} - ${hands[winnerHouse].handName})`
        );
        db.prepare(
          `INSERT INTO game_bet_history (id, user_id, game_name, bet_amount, won_amount, net_amount, result, details)
           VALUES (?, ?, 'Teen Patti', ?, ?, ?, ?, ?)`
        ).run(
          `gbh_${crypto.randomUUID()}`,
          uid,
          totalBet,
          wonCoins,
          netChange,
          wonCoins > 0 ? 'win' : 'loss',
          `${houseLabel} (${hands[winnerHouse].handName})`
        );
        return { ok: true };
      })();

      if ('error' in tx) {
        res.status(400).json({ error: tx.error });
        return;
      }

      if (roomId && wonCoins >= totalBet * 2) {
        broadcastToRoom(roomId, 'room:chat', {
          id: `rm_${crypto.randomUUID()}`,
          roomId,
          userId: uid,
          username: authUser.username,
          avatarUrl: authUser.avatarUrl,
          vipLevel: authUser.vipLevel,
          svipLevel: authUser.svipLevel,
          userLevel: authUser.userLevel,
          message: `won ${wonCoins.toLocaleString()} coins on ${houseLabel} (${hands[winnerHouse].handName}) in Teen Patti!`,
          type: 'system',
          giftIcon: '🃏',
          createdAt: new Date().toISOString(),
        });
      }
      broadcastGameWinGlobal(roomId, uid, 'Teen Patti', '🃏', wonCoins);
    }

    res.json({
      hands,
      winnerHouse,
      payoutMultiplier,
      wonCoins,
      totalBet,
      user: getUserSafe(uid),
    });
  });

  // Lucky 777 Slot Machine
  app.post('/api/games/slots/spin', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const roomId = req.body?.roomId ? String(req.body.roomId) : '';
    const bet = Math.trunc(Number(req.body?.bet || 1000));

    if (!Number.isFinite(bet) || bet < 50_000) {
      res.status(400).json({ error: 'Minimum bet is 50,000 coins' });
      return;
    }

    const slotSymbols: Array<{ sym: string; w: number; mult: number }> = [
      { sym: '7️⃣', w: 9, mult: 15 },
      { sym: '👑', w: 12, mult: 10 },
      { sym: '💎', w: 15, mult: 6 },
      { sym: '🔔', w: 19, mult: 4 },
      { sym: '🍇', w: 22, mult: 3 },
      { sym: '🍒', w: 23, mult: 2 },
    ];
    const wSum = slotSymbols.reduce((s, x) => s + x.w, 0);
    const pickSym = () => {
      let r = Math.random() * wSum;
      for (const s of slotSymbols) {
        r -= s.w;
        if (r <= 0) return s.sym;
      }
      return '🍒';
    };

    // 3 columns x 3 rows
    const grid: string[][] = [
      [pickSym(), pickSym(), pickSym()],
      [pickSym(), pickSym(), pickSym()],
      [pickSym(), pickSym(), pickSym()],
    ];

    const paylines: Array<{ id: number; cells: [number, number][] }> = [
      { id: 1, cells: [[0, 0], [1, 0], [2, 0]] },
      { id: 2, cells: [[0, 1], [1, 1], [2, 1]] },
      { id: 3, cells: [[0, 2], [1, 2], [2, 2]] },
      { id: 4, cells: [[0, 0], [1, 1], [2, 2]] },
      { id: 5, cells: [[0, 2], [1, 1], [2, 0]] },
    ];

    let wonCoins = 0;
    const winningLines: number[] = [];

    for (const line of paylines) {
      const a = grid[line.cells[0][0]][line.cells[0][1]];
      const b = grid[line.cells[1][0]][line.cells[1][1]];
      const c = grid[line.cells[2][0]][line.cells[2][1]];
      if (a === b && b === c) {
        winningLines.push(line.id);
        const mult = slotSymbols.find((s) => s.sym === a)?.mult || 2;
        wonCoins += Math.floor(bet * mult);
      }
    }

    // Near-miss scatter on center row for 7️⃣ or 👑
    if (wonCoins === 0) {
      const mid = [grid[0][1], grid[1][1], grid[2][1]];
      if (mid.filter((s) => s === '7️⃣').length === 2 || mid.filter((s) => s === '👑').length === 2) {
        wonCoins = Math.floor(bet * 0.6);
        winningLines.push(2);
      }
    }

    const netChange = wonCoins - bet;
    const outcomeLabel =
      wonCoins >= bet * 10
        ? 'MEGA 777 JACKPOT!'
        : wonCoins >= bet * 4
        ? 'SUPER LINE WIN!'
        : wonCoins > 0
        ? 'LUCKY SPIN WIN!'
        : 'Spin Again!';

    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number };
      if (!fresh || fresh.coins < bet) {
        return { error: 'Insufficient coins balance for this spin.' };
      }
      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(netChange, uid);
      if (roomId) {
        const jarCut = Math.max(10, Math.floor(bet * 0.04));
        db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarCut, roomId);
      }
      db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'game',
        'coins',
        netChange,
        `Lucky 777 Slots (${outcomeLabel})`
      );
      db.prepare(
        `INSERT INTO game_bet_history (id, user_id, game_name, bet_amount, won_amount, net_amount, result, details)
         VALUES (?, ?, 'Lucky 777 Slots', ?, ?, ?, ?, ?)`
      ).run(
        `gbh_${crypto.randomUUID()}`,
        uid,
        bet,
        wonCoins,
        netChange,
        wonCoins > 0 ? 'win' : 'loss',
        outcomeLabel
      );
      return { ok: true };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }

    if (roomId && wonCoins >= bet * 3) {
      broadcastToRoom(roomId, 'room:chat', {
        id: `rm_${crypto.randomUUID()}`,
        roomId,
        userId: uid,
        username: authUser.username,
        avatarUrl: authUser.avatarUrl,
        vipLevel: authUser.vipLevel,
        svipLevel: authUser.svipLevel,
        userLevel: authUser.userLevel,
        message: `hit ${wonCoins.toLocaleString()} coins on Lucky 777 Slots!`,
        type: 'system',
        giftIcon: '7️⃣',
        createdAt: new Date().toISOString(),
      });
    }
    broadcastGameWinGlobal(roomId, uid, 'Lucky 777 Slots', '7️⃣', wonCoins);

    res.json({
      grid,
      winningLines,
      wonCoins,
      outcomeLabel,
      user: getUserSafe(uid),
    });
  });

  app.get('/api/games/history', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const rows = db
      .prepare(
        `SELECT id, game_name, bet_amount, won_amount, net_amount, result, details, created_at
         FROM game_bet_history
         WHERE user_id = ?
         ORDER BY created_at DESC, rowid DESC
         LIMIT 20`
      )
      .all(uid) as Array<{
      id: string;
      game_name: string;
      bet_amount: number;
      won_amount: number;
      net_amount: number;
      result: string;
      details: string;
      created_at: string;
    }>;

    res.json({
      history: rows.map((r) => ({
        id: String(r.id),
        gameName: String(r.game_name),
        betAmount: Number(r.bet_amount || 0),
        wonAmount: Number(r.won_amount || 0),
        netAmount: Number(r.net_amount || 0),
        result: r.result === 'win' ? 'win' : 'loss',
        details: String(r.details || ''),
        createdAt: String(r.created_at || ''),
      })),
    });
  });

  app.get('/api/games/round-winners', requireAuth, (req, res) => {
    const gameName = String(req.query.gameName || '').trim();
    const altGameName = gameName === 'Aviator' ? 'Crash Rocket' : gameName;
    const presenceKey = normalizeGamePresenceKey(gameName);
    const recentRows = db
      .prepare(
        `SELECT g.user_id, u.unique_uid, u.username, u.avatar_url,
                MAX(g.won_amount) AS won_amount,
                MAX(g.bet_amount) AS bet_amount
         FROM game_bet_history g
         JOIN users u ON u.id = g.user_id
         WHERE g.won_amount > 0
           AND (? = '' OR g.game_name = ? OR g.game_name = ?)
           AND g.created_at >= datetime('now', '-25 seconds')
         GROUP BY g.user_id
         ORDER BY won_amount DESC
         LIMIT 12`
      )
      .all(gameName, gameName, altGameName) as Array<{
      user_id: string;
      unique_uid: string;
      username: string;
      avatar_url: string;
      won_amount: number;
      bet_amount: number;
    }>;

    // Strictly show ONLY users who actually played & won this round AND still have the game open
    const activeWinners = recentRows
      .filter((r) => !presenceKey || isUserActiveInGame(presenceKey, String(r.user_id)))
      .sort((a, b) => Number(b.won_amount || 0) - Number(a.won_amount || 0))
      .slice(0, 3);

    res.json({
      winners: activeWinners.map((r, idx) => ({
        rank: idx + 1,
        userId: String(r.user_id),
        uniqueUid: String(r.unique_uid || ''),
        username: String(r.username || 'Player'),
        avatarUrl: String(r.avatar_url || ''),
        wonCoins: Number(r.won_amount || 0),
        betCoins: Number(r.bet_amount || 0),
      })),
    });
  });

  // ---------------- STORE & MY ITEMS ----------------
  const isExclusiveNonPurchasableStoreItem = (item: {
    id?: string;
    name?: string;
    description?: string;
  }): boolean => {
    const id = String(item.id || '').trim();
    const name = String(item.name || '').trim();
    const desc = String(item.description || '').trim();
    if (
      /^(frame_weekly_|vehicle_weekly_|theme_weekly_|theme_christmas_|svip_|official_|super_admin|admin_|addman_|cs_|guide_|coin_seller_|event_|checkin_)/i.test(
        id
      )
    ) {
      return true;
    }
    if (/\b(event|weekly|christmas|svip|official|admin|addman|super\s*admin|coin\s*seller|cs\s*official|guide)\b/i.test(name)) {
      return true;
    }
    if (/\b(weekly top sender|exclusive christmas event|event reward|svip\s*[1-7]|super\s*admin|official\s*badge|addman)\b/i.test(desc)) {
      return true;
    }
    return false;
  };

  app.get('/api/store', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const rawItems = db
      .prepare('SELECT * FROM store_items WHERE is_active = 1 ORDER BY type ASC, coin_price ASC')
      .all() as { id: string; name: string; description?: string }[];
    const items = rawItems.filter((item) => !isExclusiveNonPurchasableStoreItem(item));
    const inventory = db
      .prepare(
        `SELECT ui.*, si.type, si.name, si.icon, si.preview_url, si.stars, si.description
         FROM user_inventory ui
         JOIN store_items si ON si.id = ui.item_id
         WHERE ui.user_id = ? AND si.is_active = 1
         ORDER BY ui.purchased_at DESC`
      )
      .all(uid);
    res.json({ items, inventory, user: getUserSafe(uid) });
  });

  app.post('/api/store/buy', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const itemId = String(req.body?.itemId || '').trim();
    if (isExclusiveNonPurchasableStoreItem({ id: itemId })) {
      res.status(403).json({
        error: 'Event, SVIP, Official, and Admin frames cannot be purchased from the Store.',
      });
      return;
    }
    const item = db.prepare('SELECT * FROM store_items WHERE id = ? AND is_active = 1').get(itemId) as
      | { id: string; type: string; name: string; description?: string; coin_price: number; duration_days: number }
      | undefined;

    if (!item) {
      res.status(404).json({ error: 'Store item not found' });
      return;
    }
    if (isExclusiveNonPurchasableStoreItem(item)) {
      res.status(403).json({
        error: 'Event, SVIP, Official, and Admin items cannot be purchased from the Store.',
      });
      return;
    }

    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(uid) as { coins: number };
      if (!fresh || fresh.coins < item.coin_price) {
        return { error: 'Insufficient coins balance. Recharge in Wallet.' };
      }
      db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(item.coin_price, uid);
      const expiresAt = new Date(Date.now() + item.duration_days * 86_400_000).toISOString();
      const invId = `inv_${crypto.randomUUID()}`;
      db.prepare('INSERT INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, ?, ?)').run(
        invId,
        uid,
        item.id,
        expiresAt
      );
      if (item.type === 'frame') {
        db.prepare(
          "UPDATE users SET equipped_frame = ?, selected_frame_id = ?, frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
        ).run(item.id, item.id, uid);
      } else if (item.type === 'vehicle') {
        db.prepare('UPDATE users SET equipped_vehicle = ?, selected_entry_id = ? WHERE id = ?').run(
          item.id,
          `vehicle:${item.id}`,
          uid
        );
      }
      db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'store_buy',
        'coins',
        -item.coin_price,
        `Purchased ${item.name} (${item.duration_days} Days)`
      );
      return { invId };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }
    res.json({ user: getUserSafe(uid) });
  });

  app.post('/api/store/equip', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const itemId = String(req.body?.itemId || '');
    const type = String(req.body?.type || 'frame');
    if (!itemId) {
      if (type === 'frame') {
        db.prepare(
          "UPDATE users SET equipped_frame = '', selected_frame_id = '', frame_status = 'removed', frame_equipped = 0 WHERE id = ?"
        ).run(uid);
        broadcastUserFrameUpdate(uid);
      }
      if (type === 'vehicle') db.prepare("UPDATE users SET equipped_vehicle = '', selected_entry_id = '' WHERE id = ?").run(uid);
      res.json({ user: getUserSafe(uid) });
      return;
    }
    const authUser = (req as AuthedRequest).authUser!;
    const isRocketCosmetic = /^(frame_rocket_|entry_rocket_)[1-5]$/i.test(itemId);
    const owned = db.prepare('SELECT 1 FROM user_inventory WHERE user_id = ? AND item_id = ?').get(uid, itemId);
    if (!owned && !(isRocketCosmetic && authUser.superAdminBadge)) {
      res.status(403).json({ error: isRocketCosmetic ? 'Win this Rocket Launch tier to unlock it' : 'Purchase this item in the Store first' });
      return;
    }
    if (type === 'frame') {
      db.prepare(
        "UPDATE users SET equipped_frame = ?, selected_frame_id = ?, frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
      ).run(itemId, itemId, uid);
      broadcastUserFrameUpdate(uid);
    } else if (type === 'vehicle') {
      const rktM = /^entry_rocket_([1-5])$/i.exec(itemId);
      db.prepare('UPDATE users SET equipped_vehicle = ?, selected_entry_id = ? WHERE id = ?').run(
        itemId,
        rktM ? `rocket:${rktM[1]}` : `vehicle:${itemId}`,
        uid
      );
    }
    res.json({ user: getUserSafe(uid) });
  });

  // ---------------- CUSTOM 4-DIGIT ID STORE (20M COINS) ----------------
  app.get('/api/store/custom-ids', requireAuth, (req, res) => {
    expireElapsedCustomUids();
    const authUser = (req as AuthedRequest).authUser!;
    const rawQuery = String(req.query.q || '').trim().replace(/\D/g, '').slice(0, 4);
    const takenRows = db
      .prepare('SELECT unique_uid FROM users WHERE LENGTH(unique_uid) = 4')
      .all() as Array<{ unique_uid: string }>;
    const takenSet = new Set(takenRows.map((r) => String(r.unique_uid)));

    const list = [...CURATED_CUSTOM_UIDS];
    if (rawQuery.length === 4 && !list.includes(rawQuery)) {
      list.unshift(rawQuery);
    }

    const filtered = rawQuery
      ? list.filter((digits) => digits.includes(rawQuery))
      : list;

    const tierLabelFor = (digits: string) => {
      if (new Set(digits.split('')).size === 1) return 'Royal Quad';
      if (digits === '0786' || digits === '0007' || digits === '2026') return 'Signature VIP';
      if (digits === '1234' || digits === '4321') return 'Sequence VIP';
      return 'Lucky 4-Digit';
    };

    res.json({
      priceCoins: CUSTOM_UID_PRICE_COINS,
      durationDays: CUSTOM_UID_DURATION_DAYS,
      userCurrentUid: String(authUser.uniqueUid),
      offers: filtered.map((uidDigits) => ({
        id: `uid_${uidDigits}`,
        uidDigits,
        priceCoins: CUSTOM_UID_PRICE_COINS,
        tierLabel: tierLabelFor(uidDigits),
        available: !takenSet.has(uidDigits),
      })),
    });
  });

  app.post('/api/store/custom-ids/buy', requireAuth, (req, res) => {
    expireElapsedCustomUids();
    const uid = String((req as AuthedRequest).authUser!.id);
    const uidDigits = String(req.body?.uidDigits || '').trim();
    if (!/^\d{4}$/.test(uidDigits)) {
      res.status(400).json({ error: 'Please select or enter a valid 4-digit User ID (e.g. 7777 or 0007).' });
      return;
    }

    const expiresAt = Date.now() + CUSTOM_UID_DURATION_MS;
    const tx = db.transaction(() => {
      const fresh = db
        .prepare('SELECT coins, unique_uid, original_unique_uid FROM users WHERE id = ?')
        .get(uid) as { coins: number; unique_uid: string; original_unique_uid?: string } | undefined;
      if (!fresh) {
        return { error: 'User account not found', status: 404 as const };
      }
      if (fresh.unique_uid === uidDigits) {
        return { error: `You already own User ID ${uidDigits}!`, status: 400 as const };
      }
      const taken = db.prepare('SELECT id FROM users WHERE unique_uid = ?').get(uidDigits);
      if (taken) {
        return { error: `User ID ${uidDigits} is already taken by another user.`, status: 409 as const };
      }
      if (fresh.coins < CUSTOM_UID_PRICE_COINS) {
        return {
          error: `Custom 4-Digit ID costs ${CUSTOM_UID_PRICE_COINS.toLocaleString()} Coins.`,
          status: 400 as const,
        };
      }

      // Preserve the user's true original regular UID so it is safely restored after 15 days
      const preservedOriginalUid =
        String(fresh.original_unique_uid || '').trim() ||
        (!/^\d{4}$/.test(String(fresh.unique_uid || '').trim()) ? String(fresh.unique_uid) : '');

      db.prepare(
        'UPDATE users SET coins = coins - ?, unique_uid = ?, original_unique_uid = ?, custom_uid_expires_at = ? WHERE id = ?'
      ).run(CUSTOM_UID_PRICE_COINS, uidDigits, preservedOriginalUid, expiresAt, uid);

      db.prepare(
        'INSERT INTO custom_uid_orders (id, user_id, old_uid, new_uid, coins_paid, expires_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `cuid_${crypto.randomUUID().slice(0, 10)}`,
        uid,
        String(fresh.unique_uid),
        uidDigits,
        CUSTOM_UID_PRICE_COINS,
        expiresAt
      );
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'custom_uid_buy',
        'coins',
        -CUSTOM_UID_PRICE_COINS,
        `Purchased Custom 4-Digit ID: ${uidDigits} (${CUSTOM_UID_DURATION_DAYS} Days + Golden 3D Plate)`
      );
      return { oldUid: String(fresh.unique_uid) };
    })();

    if ('error' in tx) {
      res.status(tx.status).json({ error: tx.error });
      return;
    }

    sendOfficialRumiStarInboxMessage(
      uid,
      `Congratulations! Your Custom 4-Digit ID (${uidDigits}) with Golden 3D Plate is now active for ${CUSTOM_UID_DURATION_DAYS} days (original ID: ${tx.oldUid} will be safely restored after 15 days).`,
      'Custom 4-Digit ID Activated (15 Days)!',
      'welcome'
    );
    const updatedUser = getUserSafe(uid);
    if (updatedUser) {
      sendToUser(uid, 'wallet:updated', { user: updatedUser });
    }
    broadcastAll('rooms:updated', { reason: 'uid_changed', userId: uid });
    res.json({ user: updatedUser, newUid: uidDigits, oldUid: tx.oldUid, expiresAt, durationDays: CUSTOM_UID_DURATION_DAYS });
  });

  // ---------------- SVIP 1-7 & DAILY BONUS ----------------
  const SVIP_TIERS = [
    { level: 0, code: 'VIP+', title: 'VIP+ Noble', mascot: '🛡️', pointsRequired: 100000, diamondCost: 500, dailyBonus: 3000 },
    { level: 1, code: 'SVIP1', title: 'SVIP 1 Royal White Horse ($10 · 40M Coins)', mascot: '🐴', pointsRequired: 400000, diamondCost: 1500, dailyBonus: 10000 },
    { level: 2, code: 'SVIP2', title: 'SVIP 2 Sapphire Eagle ($50 · 200M Coins)', mascot: '🦅', pointsRequired: 2000000, diamondCost: 4000, dailyBonus: 25000 },
    { level: 3, code: 'SVIP3', title: 'SVIP 3 Flame Tiger ($100 · 400M Coins)', mascot: '🐯', pointsRequired: 4000000, diamondCost: 8000, dailyBonus: 50000 },
    { level: 4, code: 'SVIP4', title: 'SVIP 4 Emerald Lion ($200 · 800M Coins)', mascot: '🦁', pointsRequired: 8000000, diamondCost: 15000, dailyBonus: 100000 },
    { level: 5, code: 'SVIP5', title: 'SVIP 5 Ice Wolf ($350 · 1,400M Coins)', mascot: '🐺', pointsRequired: 14000000, diamondCost: 25000, dailyBonus: 160000 },
    { level: 6, code: 'SVIP6', title: 'SVIP 6 Royal Phoenix ($500 · 2,000M Coins)', mascot: '🔥', pointsRequired: 20000000, diamondCost: 40000, dailyBonus: 250000 },
    { level: 7, code: 'SVIP7', title: 'SVIP 7 Lightning Dragon ($750 · 3,000M Coins)', mascot: '🐉', pointsRequired: 30000000, diamondCost: 65000, dailyBonus: 400000 },
  ];

  app.get('/api/svip', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const today = new Date().toISOString().slice(0, 10);
    res.json({
      tiers: SVIP_TIERS,
      user: authUser,
      canClaimDailyBonus: authUser.lastSvipBonusDate !== today,
    });
  });

  app.post('/api/svip/upgrade', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const targetLevel = Number(req.body?.level || 1);
    const tier = SVIP_TIERS.find((t) => t.level === targetLevel);
    if (!tier) {
      res.status(404).json({ error: 'SVIP tier not found' });
      return;
    }

    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT svip_level, svip_points, name_color FROM users WHERE id = ?').get(uid) as {
        svip_level: number;
        svip_points: number;
        name_color: string;
      };
      const unlockedByPoints = fresh.svip_points >= tier.pointsRequired;
      if (!unlockedByPoints) {
        return { error: `Need ${tier.pointsRequired.toLocaleString()} SVIP Points (via Recharge) to unlock ${tier.title}` };
      }
      const nextLv = Math.max(fresh.svip_level, tier.level);
      const nextNameColor =
        nextLv >= 1 && (!fresh.name_color || fresh.name_color === '') ? 'gold' : String(fresh.name_color || '');
      db.prepare('UPDATE users SET svip_level = ?, name_color = ? WHERE id = ?').run(nextLv, nextNameColor, uid);
      return { ok: true, nextLv };
    })();

    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }
    syncUserSvipFrame(uid, tx.nextLv);
    broadcastUserFrameUpdate(uid);
    res.json({ user: getUserSafe(uid) });
  });

  app.post('/api/svip/daily-bonus', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const today = new Date().toISOString().slice(0, 10);
    if (authUser.lastSvipBonusDate === today) {
      res.status(400).json({ error: 'SVIP Daily Bonus already claimed today' });
      return;
    }
    const tier = SVIP_TIERS.find((t) => t.level === Number(authUser.svipLevel || 0)) || SVIP_TIERS[0];
    db.transaction(() => {
      db.prepare('UPDATE users SET coins = coins + ?, last_svip_bonus_date = ? WHERE id = ?').run(
        tier.dailyBonus,
        today,
        uid
      );
      db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'svip_daily_bonus',
        'coins',
        tier.dailyBonus,
        `${tier.code} Daily Coin Bonus`
      );
    })();
    res.json({ user: getUserSafe(uid), bonusCoins: tier.dailyBonus });
  });

  // ---------------- SVIP FRAME COLLECTION ----------------
  app.get('/api/frames', optionalAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser;
    const svipLevel = authUser ? Number(authUser.svipLevel || 0) : 0;
    const roleFlags: UserFrameRoleFlags = {
      superAdmin: Boolean(authUser?.superAdminBadge),
      official: Boolean(authUser?.officialBadgeActive),
      cs: Boolean(authUser?.csBadgeActive),
      guide: Boolean(authUser?.guideBadgeActive),
      coinSeller: Boolean(authUser?.coinSellerBadge),
    };
    res.json({
      frames: getSvipFramesCatalog(false, svipLevel, roleFlags),
      svipLevel,
      selectedFrameId: authUser ? String(authUser.selectedFrameId || '') : '',
      frameStatus: authUser ? String(authUser.frameStatus || 'none') : 'none',
      frameEquipped: authUser ? Boolean(authUser.frameEquipped) : false,
    });
  });

  app.post('/api/frames/equip', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const frameId = String(req.body?.frameId || '').trim();
    if (!frameId) {
      res.status(400).json({ error: 'Frame ID is required' });
      return;
    }

    const frameRow = db
      .prepare('SELECT * FROM svip_frames WHERE id = ?')
      .get(frameId) as Record<string, unknown> | undefined;

    if (frameRow) {
      if (!frameRow.is_enabled) {
        res.status(403).json({ error: 'This frame is currently disabled by Admin' });
        return;
      }
      if (frameId === 'super_admin_frame') {
        if (!authUser.superAdminBadge) {
          res.status(403).json({ error: 'Super Admin Royal Frame can only be activated for your User ID by Admin.' });
          return;
        }
      } else if (frameId === 'official_frame') {
        if (!authUser.officialBadgeActive) {
          res.status(403).json({ error: 'Official Royal Frame can only be activated for your User ID by Admin.' });
          return;
        }
      } else if (frameId === 'cs_frame') {
        if (!authUser.csBadgeActive && !authUser.superAdminBadge) {
          res.status(403).json({ error: 'CS Support Frame requires an active CS badge.' });
          return;
        }
      } else if (frameId === 'guide_frame') {
        if (!authUser.guideBadgeActive && !authUser.superAdminBadge) {
          res.status(403).json({ error: 'Official Guide Frame requires an active GUIDE badge.' });
          return;
        }
      } else if (frameId === 'coin_seller_frame') {
        if (!authUser.coinSellerBadge) {
          res.status(403).json({ error: 'Coin Seller Frame is exclusive to Official Offline Coin Seller IDs.' });
          return;
        }
      } else {
        const reqSvip = Number(frameRow.svip_level || 1);
        const userSvip = Number(authUser.svipLevel || 0);
        if (!authUser.superAdminBadge && userSvip < reqSvip) {
          res.status(403).json({ error: `Requires SVIP ${reqSvip} or higher to unlock "${String(frameRow.name)}"` });
          return;
        }
      }
      db.prepare(
        "UPDATE users SET selected_frame_id = ?, equipped_frame = ?, frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
      ).run(frameId, frameId, uid);
      broadcastUserFrameUpdate(uid);
      res.json({ user: getUserSafe(uid) });
      return;
    }

    // Also allow equipping owned store frames via this endpoint
    const ownedStore = db.prepare('SELECT 1 FROM user_inventory WHERE user_id = ? AND item_id = ?').get(uid, frameId);
    if (!ownedStore) {
      res.status(404).json({ error: 'Frame not found or not unlocked' });
      return;
    }
    db.prepare(
      "UPDATE users SET selected_frame_id = ?, equipped_frame = ?, frame_status = 'equipped', frame_equipped = 1 WHERE id = ?"
    ).run(frameId, frameId, uid);
    broadcastUserFrameUpdate(uid);
    res.json({ user: getUserSafe(uid) });
  });

  app.post('/api/frames/remove', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    db.prepare(
      "UPDATE users SET selected_frame_id = '', equipped_frame = '', frame_status = 'removed', frame_equipped = 0 WHERE id = ?"
    ).run(uid);
    broadcastUserFrameUpdate(uid);
    res.json({ user: getUserSafe(uid) });
  });

  // ---------------- CP & FRIEND SPACE ----------------
  app.get('/api/cp', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const relations = db
      .prepare(
        `SELECT r.*,
                ua.username as name_a, ua.unique_uid as uid_a, ua.avatar_url as avatar_a, ua.user_level as lv_a,
                ua.vip_level as vip_a, ua.svip_level as svip_a, ua.equipped_frame as frame_a,
                ua.selected_frame_id as selected_frame_a, ua.frame_equipped as frame_equipped_a,
                ub.username as name_b, ub.unique_uid as uid_b, ub.avatar_url as avatar_b, ub.user_level as lv_b,
                ub.vip_level as vip_b, ub.svip_level as svip_b, ub.equipped_frame as frame_b,
                ub.selected_frame_id as selected_frame_b, ub.frame_equipped as frame_equipped_b
         FROM cp_relations r
         JOIN users ua ON ua.id = r.user_a
         JOIN users ub ON ub.id = r.user_b
         WHERE r.user_a = ? OR r.user_b = ?
         ORDER BY r.created_at DESC`
      )
      .all(uid, uid);

    const candidates = db
      .prepare(
        `SELECT id, unique_uid, username, avatar_url, vip_level, svip_level,
                equipped_frame, selected_frame_id, frame_equipped, name_color, user_level, country
         FROM users WHERE id != ? AND is_banned = 0`
      )
      .all(uid);

    res.json({ relations, candidates });
  });

  app.post('/api/cp/invite', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const targetQuery = String(req.body?.targetQuery || '').trim();
    if (!targetQuery) {
      res.status(400).json({ error: 'Please enter or select a user to invite.' });
      return;
    }
    const type = req.body?.type === 'friend' ? 'friend' : 'cp';
    const target = db
      .prepare(
        'SELECT id, username FROM users WHERE is_banned = 0 AND (id = ? OR unique_uid = ? OR LOWER(username) = LOWER(?)) LIMIT 1'
      )
      .get(targetQuery, targetQuery, targetQuery) as { id: string; username: string } | undefined;

    if (!target || target.id === uid) {
      res.status(404).json({ error: 'Valid partner user ID not found' });
      return;
    }

    if (type === 'cp') {
      const existingMyCp = db
        .prepare(
          "SELECT id FROM cp_relations WHERE type = 'cp' AND status = 'accepted' AND (user_a = ? OR user_b = ?)"
        )
        .get(uid, uid);
      if (existingMyCp) {
        res.status(400).json({ error: 'You already have an active CP partner. Unbind first to invite another.' });
        return;
      }
      const existingTargetCp = db
        .prepare(
          "SELECT id FROM cp_relations WHERE type = 'cp' AND status = 'accepted' AND (user_a = ? OR user_b = ?)"
        )
        .get(target.id, target.id);
      if (existingTargetCp) {
        res.status(400).json({ error: `${target.username} already has an active CP partner.` });
        return;
      }
    } else {
      const effectiveVip = Math.max(
        Math.trunc(Number(authUser.svipLevel ?? authUser.svip_level ?? 0)),
        Math.trunc(Number(authUser.vipLevel ?? authUser.vip_level ?? 0))
      );
      const maxFriendSlots = effectiveVip >= 7 ? 9 : 6;
      const friendCountRow = db
        .prepare(
          "SELECT COUNT(*) as cnt FROM cp_relations WHERE type = 'friend' AND status = 'accepted' AND (user_a = ? OR user_b = ?)"
        )
        .get(uid, uid) as { cnt: number } | undefined;
      if ((friendCountRow?.cnt || 0) >= maxFriendSlots) {
        const nextUnlock = maxFriendSlots < 9 ? 'SVIP 7 unlocks up to 9 slots' : 'All 9 slots are full';
        res.status(400).json({ error: `Your Best Friend slots (${maxFriendSlots}/${maxFriendSlots}) are full. ${nextUnlock}.` });
        return;
      }
    }

    const duplicate = db
      .prepare(
        `SELECT id, status FROM cp_relations
         WHERE type = ? AND status IN ('pending', 'accepted')
           AND ((user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?))`
      )
      .get(type, uid, target.id, target.id, uid) as { id: string; status: string } | undefined;
    if (duplicate) {
      res.status(400).json({
        error:
          duplicate.status === 'accepted'
            ? `You are already bonded with ${target.username}.`
            : `An invitation with ${target.username} is already pending.`,
      });
      return;
    }

    const id = `cp_${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      'INSERT INTO cp_relations (id, user_a, user_b, type, level, exp, status, ring_id) VALUES (?, ?, ?, ?, 1, 120000, ?, ?)'
    ).run(id, uid, target.id, type, 'pending', type === 'cp' ? 'ring_diamond' : 'ring_rose');

    createAndPushNotification(
      target.id,
      'cp_invite',
      type === 'cp' ? 'CP Bond Invitation' : 'Best Friend Invitation',
      `${String(authUser.username)} invited you to form a ${type === 'cp' ? 'CP' : 'Best Friend'} bond on RUMI STAR!`
    );
    res.status(201).json({ id });
  });

  app.post('/api/cp/respond', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const id = String(req.body?.id || '');
    const action = req.body?.action === 'accept' ? 'accepted' : 'declined';
    const rel = db
      .prepare('SELECT * FROM cp_relations WHERE id = ? AND user_b = ?')
      .get(id, uid) as { id: string; user_a: string; user_b: string; type: string; status: string } | undefined;
    if (!rel) {
      res.status(404).json({ error: 'Invitation not found' });
      return;
    }
    if (action === 'accepted' && rel.type === 'cp') {
      const busy = db
        .prepare(
          "SELECT id FROM cp_relations WHERE type = 'cp' AND status = 'accepted' AND id != ? AND (user_a IN (?, ?) OR user_b IN (?, ?))"
        )
        .get(rel.id, rel.user_a, rel.user_b, rel.user_a, rel.user_b);
      if (busy) {
        res.status(400).json({ error: 'One of the users already has an active CP partner.' });
        return;
      }
    }
    if (action === 'accepted') {
      db.prepare('UPDATE cp_relations SET status = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?').run(action, id);
      createAndPushNotification(
        rel.user_a,
        'cp_invite',
        rel.type === 'cp' ? 'CP Bond Accepted 💖' : 'Best Friend Accepted ✨',
        `${String(authUser.username)} accepted your ${rel.type === 'cp' ? 'CP' : 'Best Friend'} invitation!`
      );
    } else {
      db.prepare('UPDATE cp_relations SET status = ? WHERE id = ?').run(action, id);
    }
    res.json({ status: action });
  });

  app.post('/api/cp/:id/ring', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const id = String(req.params.id);
    const ringId = String(req.body?.ringId || '').trim();
    const allowedRings = new Set(['ring_rose', 'ring_diamond', 'ring_crown', 'ring_watermelon']);
    if (!allowedRings.has(ringId)) {
      res.status(400).json({ error: 'Invalid ring selection' });
      return;
    }
    const rel = db
      .prepare("SELECT id FROM cp_relations WHERE id = ? AND status = 'accepted' AND (user_a = ? OR user_b = ?)")
      .get(id, uid, uid);
    if (!rel) {
      res.status(404).json({ error: 'Active relation not found' });
      return;
    }
    db.prepare('UPDATE cp_relations SET ring_id = ? WHERE id = ?').run(ringId, id);
    res.json({ ok: true, ringId });
  });

  app.delete('/api/cp/:id', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    db.prepare('DELETE FROM cp_relations WHERE id = ? AND (user_a = ? OR user_b = ?)').run(String(req.params.id), uid, uid);
    res.json({ ok: true });
  });

  // ---------------- FAMILIES (L1-L10 & WEEKLY RANKING) ----------------
  function getFamilyWeeklyRankingList() {
    const rows = db
      .prepare(
        `SELECT f.*, u.username as owner_name, u.country as owner_country,
                (SELECT COUNT(*) FROM family_members fm WHERE fm.family_id = f.id) as member_count
         FROM families f
         JOIN users u ON u.id = f.owner_id
         ORDER BY COALESCE(f.weekly_coins, 0) DESC, f.level DESC, f.exp DESC, f.created_at ASC
         LIMIT 50`
      )
      .all() as Record<string, unknown>[];

    return rows.map((r, idx) => {
      const rank = idx + 1;
      const tier = FAMILY_WEEKLY_TIERS.find((t) => t.rank === rank);
      return {
        rank,
        id: String(r.id),
        code: String(r.code),
        name: String(r.name),
        country: String(r.country || r.owner_country || 'Pakistan'),
        avatar_url: String(r.avatar_url || ''),
        owner_id: String(r.owner_id),
        owner_name: String(r.owner_name || ''),
        level: calculateFamilyLevel(Number(r.exp || 0)),
        exp: Number(r.exp || 0),
        weekly_coins: Number(r.weekly_coins || 0),
        member_count: Number(r.member_count || 0),
        rewardCoins: tier ? tier.rewardCoins : 0,
      };
    });
  }

  function saveFamilyAvatarDataUrl(dataUrl: string): string | null {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
    const match = /^data:image\/(png|jpeg|jpg|webp|gif|bmp|avif|heic|heif);base64,([A-Za-z0-9+/=]+)$/i.exec(
      dataUrl.trim()
    );
    if (!match) return null;
    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const buf = Buffer.from(match[2], 'base64');
    if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) return null;
    const fileName = `family_${crypto.randomUUID()}.${ext}`;
    const destPath = path.resolve(uploadsDir, fileName);
    if (!destPath.startsWith(uploadsDir + path.sep)) return null;
    fs.writeFileSync(destPath, buf);
    const publicUrl = `/uploads/${fileName}`;
    persistUploadedMedia(publicUrl, buf, `image/${rawExt === 'jpg' ? 'jpeg' : rawExt}`);
    flushWalSafe('PASSIVE');
    return publicUrl;
  }

  app.get('/api/families', requireAuth, (req, res) => {
    const q = String(req.query.q || '').trim();
    const rawFamilies = db
      .prepare(
        `SELECT f.*, u.username as owner_name, u.country as owner_country,
                (SELECT COUNT(*) FROM family_members fm WHERE fm.family_id = f.id) as member_count,
                (SELECT COUNT(*) FROM family_members fm2 WHERE fm2.family_id = f.id AND fm2.role = 'admin') as admin_count
         FROM families f
         JOIN users u ON u.id = f.owner_id
         WHERE ? = '' OR f.name LIKE ? OR f.code LIKE ?
         ORDER BY COALESCE(f.weekly_coins, 0) DESC, f.level DESC, f.exp DESC`
      )
      .all(q, `%${q}%`, `%${q}%`) as Record<string, unknown>[];

    const families = rawFamilies.map((f) => {
      const exp = Number(f.exp || 0);
      const prog = getFamilyLevelProgress(exp);
      return {
        ...f,
        country: String(f.country || f.owner_country || 'Pakistan'),
        level: prog.level,
        exp,
        weekly_coins: Number(f.weekly_coins || 0),
        admin_count: Number(f.admin_count || 0),
        max_admins: 8,
        next_level_exp: prog.nextLevelExp,
        level_progress_pct: prog.progressPct,
      };
    });

    const uid = String((req as AuthedRequest).authUser!.id);
    const user = getUserSafe(uid);
    const myMembers = user?.familyId
      ? db
          .prepare(
            `SELECT fm.role, fm.joined_at, u.id, u.unique_uid, u.username, u.avatar_url, u.user_level, u.svip_level
             FROM family_members fm JOIN users u ON u.id = fm.user_id
             WHERE fm.family_id = ?
             ORDER BY CASE fm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.user_level DESC`
          )
          .all(user.familyId)
      : [];

    res.json({ families, myMembers, user });
  });

  app.get('/api/families/weekly-ranking', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const user = getUserSafe(uid);
    const { weekKey, weekEndsAt } = getCurrentWeekWindow();
    const ranking = getFamilyWeeklyRankingList();

    const myFamilyEntry = user?.familyId ? ranking.find((f) => f.id === user.familyId) : undefined;
    const myFamilyRank = myFamilyEntry ? myFamilyEntry.rank : null;

    let claimedRank: number | null = null;
    let canClaim = false;
    if (user?.familyId) {
      const claimRow = db
        .prepare('SELECT rank FROM family_weekly_claims WHERE week_key = ? AND family_id = ?')
        .get(weekKey, user.familyId) as { rank: number } | undefined;
      if (claimRow) {
        claimedRank = Number(claimRow.rank);
      } else if (
        myFamilyEntry &&
        (myFamilyEntry.rank === 1 || myFamilyEntry.rank === 2 || myFamilyEntry.rank === 3) &&
        myFamilyEntry.owner_id === uid &&
        myFamilyEntry.level >= 1
      ) {
        canClaim = true;
      }
    }

    res.json({
      weekKey,
      weekEndsAt,
      tiers: FAMILY_WEEKLY_TIERS,
      ranking,
      myFamilyRank,
      canClaim,
      claimedRank,
    });
  });

  app.post('/api/families/weekly-ranking/claim', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const user = getUserSafe(uid);
    if (!user?.familyId) {
      res.status(400).json({ error: 'Join or create a Family first.' });
      return;
    }

    const { weekKey } = getCurrentWeekWindow();
    const ranking = getFamilyWeeklyRankingList();
    const myEntry = ranking.find((f) => f.id === user.familyId);
    if (!myEntry || myEntry.rank > 3 || myEntry.rewardCoins <= 0) {
      res.status(400).json({ error: 'Only Top 3 active Families in Weekly Ranking can claim rewards.' });
      return;
    }
    if (myEntry.owner_id !== uid) {
      res.status(403).json({ error: 'Only the Family Owner can claim the Weekly Top-3 Family prize.' });
      return;
    }

    const already = db
      .prepare('SELECT 1 FROM family_weekly_claims WHERE week_key = ? AND family_id = ?')
      .get(weekKey, myEntry.id);
    if (already) {
      res.status(409).json({ error: 'Weekly Family Top-3 reward already claimed for this week.' });
      return;
    }

    db.transaction(() => {
      db.prepare(
        'INSERT INTO family_weekly_claims (week_key, family_id, rank, coins_awarded) VALUES (?, ?, ?, ?)'
      ).run(weekKey, myEntry.id, myEntry.rank, myEntry.rewardCoins);
      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(myEntry.rewardCoins, uid);
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'family_weekly_reward',
        'coins',
        myEntry.rewardCoins,
        `Weekly Family Rank #${myEntry.rank} Prize (${myEntry.name})`
      );
    })();

    sendOfficialRumiStarInboxMessage(
      uid,
      `Congratulations! Your Family "${myEntry.name}" placed #${myEntry.rank} in the Weekly Family Ranking. +${myEntry.rewardCoins.toLocaleString()} Coins have been credited!`,
      `Weekly Family Rank #${myEntry.rank} Prize!`,
      'reward'
    );
    const updatedUser = getUserSafe(uid);
    if (updatedUser) sendToUser(uid, 'wallet:updated', { user: updatedUser });
    res.json({ user: updatedUser, rank: myEntry.rank, coinsAwarded: myEntry.rewardCoins });
  });

  app.post('/api/families', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const existingOwned = db.prepare('SELECT id, name FROM families WHERE owner_id = ?').get(uid) as
      | { id: string; name: string }
      | undefined;
    if (existingOwned) {
      res.status(409).json({ error: `You already created family "${existingOwned.name}". One account can own only one family.` });
      return;
    }
    const creatorRow = db.prepare('SELECT country FROM users WHERE id = ?').get(uid) as { country?: string } | undefined;
    const name = String(req.body?.name || '').trim().slice(0, 24);
    const description = String(req.body?.description || '').trim().slice(0, 120);
    const country = String(req.body?.country || creatorRow?.country || 'Pakistan').trim().slice(0, 48) || 'Pakistan';
    const avatarDataUrl = typeof req.body?.avatarDataUrl === 'string' ? req.body.avatarDataUrl : '';
    if (name.length < 3) {
      res.status(400).json({ error: 'Family name must be at least 3 characters' });
      return;
    }
    let avatarUrl = '/src/assets/images/room_royal_party_1794591434464.jpg';
    if (avatarDataUrl) {
      const saved = saveFamilyAvatarDataUrl(avatarDataUrl);
      if (!saved) {
        res.status(400).json({ error: 'Invalid Family DP image. Supported: JPG, PNG, WebP, GIF (<8MB)' });
        return;
      }
      avatarUrl = saved;
    }
    const id = `fam_${crypto.randomUUID().slice(0, 8)}`;
    const code = String(Math.floor(5000000 + Math.random() * 4999999));

    db.transaction(() => {
      db.prepare(
        `INSERT INTO families (id, code, name, description, country, avatar_url, owner_id, level, exp, weekly_coins, max_members)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, 0, 50)`
      ).run(id, code, name.toUpperCase(), description || 'Official RUMI STAR Family.', country, avatarUrl, uid);
      db.prepare('DELETE FROM family_members WHERE user_id = ?').run(uid);
      db.prepare("INSERT INTO family_members (family_id, user_id, role) VALUES (?, ?, 'owner')").run(id, uid);
      db.prepare('UPDATE users SET family_id = ? WHERE id = ?').run(id, uid);
    })();
    flushWalSafe('PASSIVE');
    res.status(201).json({ id, code, avatarUrl, country, user: getUserSafe(uid) });
  });

  // Upload/Update Family DP (and optional name/description) — allowed for Family Owner & Family Admins
  app.post('/api/families/:id/avatar', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const famId = String(req.params.id);
    const fam = db
      .prepare('SELECT id, owner_id, avatar_url, name, description FROM families WHERE id = ?')
      .get(famId) as { id: string; owner_id: string; avatar_url: string; name: string; description: string } | undefined;
    if (!fam) {
      res.status(404).json({ error: 'Family not found' });
      return;
    }
    const memberRow = db
      .prepare('SELECT role FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(famId, uid) as { role?: string } | undefined;
    const isOwnerOrAdmin = fam.owner_id === uid || memberRow?.role === 'owner' || memberRow?.role === 'admin';
    if (!isOwnerOrAdmin) {
      res.status(403).json({ error: 'Only Family Owner or Family Admin can change the Family DP.' });
      return;
    }
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const saved = saveFamilyAvatarDataUrl(dataUrl);
    if (!saved) {
      res.status(400).json({ error: 'Invalid Family DP image. Supported: JPG, PNG, WebP, GIF (<8MB)' });
      return;
    }
    const prevAvatar = String(fam.avatar_url || '');
    db.prepare('UPDATE families SET avatar_url = ? WHERE id = ?').run(saved, famId);
    flushWalSafe('PASSIVE');
    if (prevAvatar.startsWith('/uploads/family_')) {
      try {
        const oldPath = path.resolve(uploadsDir, path.basename(prevAvatar));
        if (oldPath.startsWith(uploadsDir + path.sep) && fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // ignore
      }
      deletePersistedUploadedMedia(prevAvatar);
    }
    res.json({ ok: true, avatarUrl: saved });
  });

  // Update Family Name / Description / Country — allowed for Family Owner & Family Admins
  app.patch('/api/families/:id', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const famId = String(req.params.id);
    const fam = db
      .prepare('SELECT id, owner_id, name, description, country FROM families WHERE id = ?')
      .get(famId) as { id: string; owner_id: string; name: string; description: string; country?: string } | undefined;
    if (!fam) {
      res.status(404).json({ error: 'Family not found' });
      return;
    }
    const memberRow = db
      .prepare('SELECT role FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(famId, uid) as { role?: string } | undefined;
    const isOwnerOrAdmin = fam.owner_id === uid || memberRow?.role === 'owner' || memberRow?.role === 'admin';
    if (!isOwnerOrAdmin) {
      res.status(403).json({ error: 'Only your Family Owner or Family Admin can edit this family name & details.' });
      return;
    }
    const nextName =
      typeof req.body?.name === 'string' && req.body.name.trim().length >= 3
        ? req.body.name.trim().slice(0, 24).toUpperCase()
        : fam.name;
    const nextDesc =
      typeof req.body?.description === 'string'
        ? req.body.description.trim().slice(0, 120)
        : fam.description;
    const nextCountry =
      typeof req.body?.country === 'string' && req.body.country.trim()
        ? req.body.country.trim().slice(0, 48)
        : String(fam.country || 'Pakistan');
    db.prepare('UPDATE families SET name = ?, description = ?, country = ? WHERE id = ?').run(
      nextName,
      nextDesc,
      nextCountry,
      famId
    );
    flushWalSafe('PASSIVE');
    res.json({ ok: true, name: nextName, description: nextDesc, country: nextCountry });
  });

  // Assign or Remove Family Admin (Max 8 Family Admins per Family — Family Owner only)
  app.post('/api/families/:id/admins', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const famId = String(req.params.id);
    const targetUserId = String(req.body?.userId || '').trim();
    const makeAdmin = Boolean(req.body?.isAdmin);

    const fam = db.prepare('SELECT id, owner_id FROM families WHERE id = ?').get(famId) as
      | { id: string; owner_id: string }
      | undefined;
    if (!fam) {
      res.status(404).json({ error: 'Family not found' });
      return;
    }
    if (fam.owner_id !== uid) {
      res.status(403).json({ error: 'Only the Family Owner can add or remove Family Admins.' });
      return;
    }
    if (!targetUserId || targetUserId === fam.owner_id) {
      res.status(400).json({ error: 'Cannot change Family Owner role.' });
      return;
    }
    const targetMember = db
      .prepare('SELECT role FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(famId, targetUserId) as { role?: string } | undefined;
    if (!targetMember) {
      res.status(404).json({ error: 'User is not a member of this family.' });
      return;
    }

    if (makeAdmin && targetMember.role !== 'admin') {
      const countRow = db
        .prepare("SELECT COUNT(*) as c FROM family_members WHERE family_id = ? AND role = 'admin'")
        .get(famId) as { c: number };
      if (Number(countRow?.c || 0) >= 8) {
        res.status(400).json({ error: 'Maximum 8 Family Admins are allowed per family.' });
        return;
      }
    }

    const nextRole = makeAdmin ? 'admin' : 'member';
    db.prepare('UPDATE family_members SET role = ? WHERE family_id = ? AND user_id = ?').run(
      nextRole,
      famId,
      targetUserId
    );
    flushWalSafe('PASSIVE');
    const adminCountRow = db
      .prepare("SELECT COUNT(*) as c FROM family_members WHERE family_id = ? AND role = 'admin'")
      .get(famId) as { c: number };
    res.json({ ok: true, userId: targetUserId, role: nextRole, adminCount: Number(adminCountRow?.c || 0), maxAdmins: 8 });
  });

  app.post('/api/families/:id/join', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const famId = String(req.params.id);
    const fam = db.prepare('SELECT id, owner_id FROM families WHERE id = ?').get(famId) as
      | { id: string; owner_id: string }
      | undefined;
    if (!fam) {
      res.status(404).json({ error: 'Family not found' });
      return;
    }
    // Strict rule: if a user created/owns a family, they CANNOT join another family
    const ownedFam = db.prepare('SELECT id, name FROM families WHERE owner_id = ?').get(uid) as
      | { id: string; name: string }
      | undefined;
    if (ownedFam && ownedFam.id !== famId) {
      res.status(403).json({
        error: `Aap apni family "${ownedFam.name}" create kar chuke hain, dusri family join nahi kar sakte!`,
      });
      return;
    }
    db.transaction(() => {
      db.prepare('DELETE FROM family_members WHERE user_id = ?').run(uid);
      db.prepare("INSERT OR REPLACE INTO family_members (family_id, user_id, role) VALUES (?, ?, ?)").run(
        famId,
        uid,
        fam.owner_id === uid ? 'owner' : 'member'
      );
      db.prepare('UPDATE users SET family_id = ? WHERE id = ?').run(famId, uid);
    })();
    flushWalSafe('PASSIVE');
    res.json({ user: getUserSafe(uid) });
  });

  app.post('/api/families/leave', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const ownedFam = db.prepare('SELECT id, name FROM families WHERE owner_id = ?').get(uid) as
      | { id: string; name: string }
      | undefined;
    if (ownedFam) {
      res.status(400).json({
        error: `You are the Owner of "${ownedFam.name}". Family Owners cannot leave their own family.`,
      });
      return;
    }
    db.transaction(() => {
      db.prepare('DELETE FROM family_members WHERE user_id = ?').run(uid);
      db.prepare("UPDATE users SET family_id = '' WHERE id = ?").run(uid);
    })();
    flushWalSafe('PASSIVE');
    res.json({ user: getUserSafe(uid) });
  });

  // ---------------- MASTER RECHARGE EVENT (DYNAMIC 40M - 500M + VERIFIED ORDERS ONLY) ----------------
  app.get('/api/events/recharge', optionalAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser;
    const { published } = getRechargeEventBundle();
    let rechargedTotal = 0;
    const claimedSet = new Set<string>();
    let newlyDelivered: string[] = [];

    if (authUser) {
      const uid = String(authUser.id);
      if (published.autoDeliver && published.enabled) {
        const delivery = deliverEligibleRechargeRewardsForUser(uid);
        rechargedTotal = delivery.rechargedTotal;
        newlyDelivered = delivery.newlyDeliveredTiers;
      } else {
        const recharged = db
          .prepare("SELECT COALESCE(SUM(coins_amount), 0) as total FROM payment_orders WHERE user_id = ? AND status = 'verified'")
          .get(uid) as { total: number };
        rechargedTotal = Number(recharged.total || 0);
      }
      const claims = db
        .prepare('SELECT tier_key FROM recharge_event_claims WHERE user_id = ?')
        .all(uid) as { tier_key: string }[];
      for (const c of claims) claimedSet.add(c.tier_key);
    }

    res.json({
      event: published,
      rechargedTotal,
      newlyDelivered,
      tiers: published.tiers.map((t) => ({
        ...t,
        unlocked: rechargedTotal >= t.coinsRequired,
        claimed: claimedSet.has(t.key),
      })),
    });
  });

  app.post('/api/events/recharge/claim', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const tierKey = String(req.body?.tierKey || '');
    const { published } = getRechargeEventBundle();
    if (!published.enabled) {
      res.status(400).json({ error: 'Recharge Event is currently disabled by Administrator' });
      return;
    }
    const tier = published.tiers.find((t) => t.key === tierKey && t.enabled);
    if (!tier) {
      res.status(404).json({ error: 'Recharge tier not found or disabled' });
      return;
    }
    const recharged = db
      .prepare("SELECT COALESCE(SUM(coins_amount), 0) as total FROM payment_orders WHERE user_id = ? AND status = 'verified'")
      .get(uid) as { total: number };
    if (Number(recharged.total || 0) < tier.coinsRequired) {
      res.status(400).json({
        error: `Verified recharge of at least ${tier.coinsRequired.toLocaleString()} coins required to unlock this tier`,
      });
      return;
    }
    const already = db
      .prepare('SELECT 1 FROM recharge_event_claims WHERE user_id = ? AND tier_key = ?')
      .get(uid, tierKey);
    if (already) {
      res.status(400).json({ error: 'Chest reward already claimed' });
      return;
    }

    const result = deliverEligibleRechargeRewardsForUser(uid);
    if (result.newlyDeliveredTiers.length > 0) {
      broadcastUserFrameUpdate(uid);
    }

    res.json({
      user: getUserSafe(uid),
      rewardCoins: tier.rewardCoins,
      newlyDelivered: result.newlyDeliveredTiers,
    });
  });

  // ---------------- CHRISTMAS ROYAL THEME EVENT ----------------
  const CHRISTMAS_EVENT_TIERS = [
    {
      key: 'xmas_welcome',
      title: 'Snowfall Welcome Gift',
      subtitle: 'Free Holiday Gift for All RUMI STAR Users',
      requiredGiftCoins: 0,
      themeDays: 3,
      bonusCoins: 50000,
      badge: 'FREE GIFT',
    },
    {
      key: 'xmas_festive',
      title: 'Festive Star Gifter',
      subtitle: 'Send 500,000 Coins in Gifts in Any Voice Room',
      requiredGiftCoins: 500000,
      themeDays: 15,
      bonusCoins: 250000,
      badge: 'FESTIVE',
    },
    {
      key: 'xmas_royal',
      title: 'Christmas Royal Champion',
      subtitle: 'Send 2,000,000 Coins in Gifts in Any Voice Room',
      requiredGiftCoins: 2000000,
      themeDays: 30,
      bonusCoins: 1000000,
      badge: 'ROYAL 30D',
    },
  ];

  const CHRISTMAS_GIFT_IDS = ['g_christmas_santa_video', 'g_christmas_royal_box'];
  const CHRISTMAS_RANK_REWARDS = [
    {
      rank: 1 as const,
      title: 'Christmas Champion #1',
      coins: 25000000,
      frameId: 'frame_christmas_santa_stars',
      frameName: 'Christmas Santa Stars Frame',
      frameUrl: '/assets/frames/christmas_santa_stars.webp?v=1',
      themeName: 'Christmas Royal Palace Animated Theme',
      themeDays: 30,
      badge: 'TOP 1',
    },
    {
      rank: 2 as const,
      title: 'Christmas Star #2',
      coins: 15000000,
      frameId: 'frame_christmas_holly_wreath',
      frameName: 'Christmas Holly Wreath Frame',
      frameUrl: '/assets/frames/christmas_holly_wreath.webp?v=1',
      themeName: 'Christmas Royal Palace Animated Theme',
      themeDays: 15,
      badge: 'TOP 2',
    },
    {
      rank: 3 as const,
      title: 'Christmas Star #3',
      coins: 8000000,
      frameId: 'frame_christmas_holly_wreath',
      frameName: 'Christmas Holly Wreath Frame',
      frameUrl: '/assets/frames/christmas_holly_wreath.webp?v=1',
      themeName: 'Christmas Royal Palace Animated Theme',
      themeDays: 7,
      badge: 'TOP 3',
    },
  ];

  function getChristmasLeaderboard(startIso?: string, endIso?: string) {
    const { weekStartIso } = getIsoWeekInfo();
    const effectiveStart = startIso || weekStartIso;
    const sql = endIso
      ? `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level,
                u.user_level, u.name_color, u.equipped_frame, u.selected_frame_id, u.frame_equipped,
                COALESCE(SUM(gh.coins_spent), 0) as christmas_coins,
                COUNT(gh.id) as christmas_gift_count
         FROM gift_history gh
         JOIN users u ON u.id = gh.sender_id
         WHERE u.is_banned = 0
           AND gh.gift_id IN (?, ?)
           AND gh.created_at >= datetime(?)
           AND gh.created_at < datetime(?)
         GROUP BY u.id
         HAVING christmas_coins > 0
         ORDER BY christmas_coins DESC, u.exp DESC
         LIMIT 20`
      : `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level,
                u.user_level, u.name_color, u.equipped_frame, u.selected_frame_id, u.frame_equipped,
                COALESCE(SUM(gh.coins_spent), 0) as christmas_coins,
                COUNT(gh.id) as christmas_gift_count
         FROM gift_history gh
         JOIN users u ON u.id = gh.sender_id
         WHERE u.is_banned = 0
           AND gh.gift_id IN (?, ?)
           AND gh.created_at >= datetime(?)
         GROUP BY u.id
         HAVING christmas_coins > 0
         ORDER BY christmas_coins DESC, u.exp DESC
         LIMIT 20`;

    const rows = (
      endIso
        ? db.prepare(sql).all(CHRISTMAS_GIFT_IDS[0], CHRISTMAS_GIFT_IDS[1], effectiveStart, endIso)
        : db.prepare(sql).all(CHRISTMAS_GIFT_IDS[0], CHRISTMAS_GIFT_IDS[1], effectiveStart)
    ) as Record<string, unknown>[];

    return rows.map((r, idx) => {
      const frameEq = Number(r.frame_equipped ?? 0) === 1;
      return {
        rank: idx + 1,
        id: String(r.id),
        unique_uid: String(r.unique_uid),
        username: String(r.username),
        avatar_url: String(r.avatar_url || ''),
        vip_level: Number(r.vip_level || 0),
        svip_level: Number(r.svip_level || 0),
        user_level: Number(r.user_level || 1),
        name_color: String(r.name_color || ''),
        equipped_frame: frameEq ? String(r.selected_frame_id || r.equipped_frame || '') : '',
        selected_frame_id: String(r.selected_frame_id || ''),
        frame_equipped: Number(r.frame_equipped ?? 0),
        christmas_coins: Number(r.christmas_coins || 0),
        christmas_gift_count: Number(r.christmas_gift_count || 0),
      };
    });
  }

  function awardChristmasRankToUser(weekKey: string, rank: 1 | 2 | 3, uid: string): boolean {
    const reward = CHRISTMAS_RANK_REWARDS.find((r) => r.rank === rank);
    if (!reward) return false;
    const already = db
      .prepare('SELECT 1 FROM christmas_event_payouts WHERE week_key = ? AND rank = ?')
      .get(weekKey, rank);
    if (already) return false;

    const expiresAt = new Date(Date.now() + reward.themeDays * 24 * 60 * 60 * 1000).toISOString();
    db.transaction(() => {
      const ins = db
        .prepare(
          'INSERT OR IGNORE INTO christmas_event_payouts (week_key, rank, user_id, coins_awarded, frame_id, theme_awarded) VALUES (?, ?, ?, ?, ?, 1)'
        )
        .run(weekKey, rank, uid, reward.coins, reward.frameId);
      if (!ins || ins.changes === 0) return;

      if (reward.coins > 0) {
        const txId = `tx_${crypto.randomUUID()}`;
        db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(reward.coins, uid);
        db.prepare(
          'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(
          txId,
          uid,
          'christmas_event_auto',
          'coins',
          reward.coins,
          `Christmas Mubarak Event Top #${rank} (${weekKey}) Auto Reward · ${reward.frameName} + Theme`
        );
      }

      // Grant & equip Christmas Frame
      db.prepare('UPDATE users SET equipped_frame = ?, selected_frame_id = ?, frame_equipped = 1 WHERE id = ?').run(
        reward.frameId,
        reward.frameId,
        uid
      );
      const existingFrameInv = db
        .prepare('SELECT id FROM user_inventory WHERE user_id = ? AND item_id = ?')
        .get(uid, reward.frameId) as { id?: string } | undefined;
      if (existingFrameInv?.id) {
        db.prepare('UPDATE user_inventory SET expires_at = ? WHERE id = ?').run(expiresAt, existingFrameInv.id);
      } else {
        db.prepare(
          'INSERT INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, ?, ?)'
        ).run(`inv_xmas_fr_${uid}_${Date.now()}`, uid, reward.frameId, expiresAt);
      }

      // Grant Christmas Royal Palace Theme
      const existingThemeInv = db
        .prepare("SELECT id FROM user_inventory WHERE user_id = ? AND item_id = 'theme_christmas_royal'")
        .get(uid) as { id?: string } | undefined;
      if (existingThemeInv?.id) {
        db.prepare('UPDATE user_inventory SET expires_at = ? WHERE id = ?').run(expiresAt, existingThemeInv.id);
      } else {
        db.prepare(
          "INSERT INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, 'theme_christmas_royal', ?)"
        ).run(`inv_xmas_th_${uid}_${Date.now()}`, uid, expiresAt);
      }
      db.prepare("UPDATE rooms SET theme_id = 'christmas_royal' WHERE owner_id = ?").run(uid);
    })();

    broadcastUserFrameUpdate(uid);
    createAndPushNotification(
      uid,
      'event_reward',
      `Christmas Event #${rank} Auto Reward Added!`,
      `Sunday 12:00 AM auto-reward credited: +${reward.coins.toLocaleString()} Coins, ${reward.frameName} & Christmas Royal Palace Theme (${reward.themeDays} Days)!`
    );
    return true;
  }

  app.get('/api/events/christmas', optionalAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser;
    const uid = authUser ? String(authUser.id) : '';
    const { weekKey, weekEndsAt, weekStartIso } = getIsoWeekInfo();
    const leaderboard = getChristmasLeaderboard(weekStartIso);

    let myChristmasCoins = 0;
    let myChristmasGiftsCount = 0;
    let myRank: number | null = null;
    let ownsChristmasTheme = false;
    let userRooms: Array<{ id: string; title: string; theme: string }> = [];

    if (uid) {
      const found = leaderboard.find((e) => e.id === uid);
      if (found) {
        myRank = found.rank;
        myChristmasCoins = found.christmas_coins;
        myChristmasGiftsCount = found.christmas_gift_count;
      }
      const inv = db
        .prepare("SELECT id, expires_at FROM user_inventory WHERE user_id = ? AND item_id = 'theme_christmas_royal'")
        .get(uid) as { id?: string; expires_at?: string } | undefined;
      ownsChristmasTheme = Boolean(inv?.id);
      const myRooms = db
        .prepare('SELECT id, title, theme_id FROM rooms WHERE owner_id = ? AND is_active = 1 ORDER BY created_at DESC LIMIT 5')
        .all(uid) as Array<{ id: string; title: string; theme_id: string }>;
      userRooms = myRooms.map((rm) => ({
        id: String(rm.id),
        title: String(rm.title || 'My Room'),
        theme: String(rm.theme_id || ''),
      }));
    }

    const pastPayouts = db
      .prepare(
        `SELECT cp.week_key, cp.rank, cp.user_id, cp.coins_awarded, cp.frame_id, cp.distributed_at,
                u.username, u.unique_uid, u.avatar_url
         FROM christmas_event_payouts cp
         JOIN users u ON u.id = cp.user_id
         ORDER BY cp.distributed_at DESC LIMIT 12`
      )
      .all();

    res.json({
      event: {
        id: 'christmas_royal_event',
        title: 'Christmas Mubarak Event',
        subtitle: 'Send Christmas Mubarak Santa (10M) & Christmas Gift Box (3M) — Top rewards auto-added Sunday 12:00 AM!',
        bannerUrl: '/assets/banners/christmas_event_banner.jpg?v=2',
        themeId: 'christmas_royal',
        themeItemId: 'theme_christmas_royal',
        themeName: 'Christmas Royal Palace',
        themePreviewUrl: '/assets/themes/christmas_royal_theme.webp?v=1',
        autoDistributeSchedule: 'Every Sunday 12:00 AM (Automatic to User ID)',
      },
      weekKey,
      weekEndsAt,
      featuredGifts: [
        {
          id: 'g_christmas_santa_video',
          name: 'Christmas Mubarak Santa',
          price: 10000000,
          type: 'video',
          icon: '/assets/gifts/christmas_santa_thumb.webp?v=1',
          videoUrl: '/assets/gifts/christmas_santa_video.mp4?v=1',
          tag: '10M EVENT VIDEO GIFT',
        },
        {
          id: 'g_christmas_royal_box',
          name: 'Christmas Gift Box',
          price: 3000000,
          type: 'photo',
          icon: '/assets/gifts/christmas_gift_box.webp?v=1',
          videoUrl: '',
          tag: '3M EVENT GIFT BOX',
        },
      ],
      rankRewards: CHRISTMAS_RANK_REWARDS,
      leaderboard,
      myRank,
      myChristmasCoins,
      myChristmasGiftsCount,
      giftedCoins: myChristmasCoins,
      ownsChristmasTheme,
      userRooms,
      pastPayouts,
    });
  });

  app.post('/api/events/christmas/claim', requireAuth, (_req, res) => {
    res.status(400).json({
      error: 'Manual claim is disabled. Christmas Event rewards are automatically credited to winning User IDs every Sunday at 12:00 AM.',
    });
  });

  app.post('/api/events/christmas/apply-theme', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const inv = db
      .prepare("SELECT id FROM user_inventory WHERE user_id = ? AND item_id = 'theme_christmas_royal'")
      .get(uid) as { id?: string } | undefined;
    if (!inv?.id) {
      res.status(400).json({ error: 'Win Top 3 in the Christmas Event (auto-credited Sunday 12:00 AM) to unlock this theme.' });
      return;
    }
    const result = db
      .prepare("UPDATE rooms SET theme_id = 'christmas_royal' WHERE owner_id = ?")
      .run(uid);
    res.json({
      ok: true,
      updatedRooms: Number(result.changes || 0),
      message:
        result.changes > 0
          ? 'Christmas Royal Palace Animated Theme applied to your room!'
          : 'Theme unlocked! Open your voice room to enjoy the animated Christmas Palace stage.',
    });
  });

  // ---------------- WEEKLY STAR / TOP 3 SENDER EVENT (20M / 10M / 5M + AUTO SUNDAY 12:00 AM REWARDS) ----------------
  function getCurrentWeekWindow() {
    const info = getIsoWeekInfo();
    return { weekKey: info.weekKey, weekEndsAt: info.weekEndsAt, weekStartIso: info.weekStartIso, prevWeekKey: info.prevWeekKey };
  }

  function getWeeklySenderLeaderboard(startIso?: string, endIso?: string) {
    const { weekStartIso } = getIsoWeekInfo();
    const effectiveStart = startIso || weekStartIso;
    const sql = endIso
      ? `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level,
                u.user_level, u.name_color, u.equipped_frame, u.selected_frame_id, u.frame_equipped,
                COALESCE(SUM(gh.coins_spent), 0) as weekly_sent
         FROM gift_history gh
         JOIN users u ON u.id = gh.sender_id
         WHERE u.is_banned = 0 AND gh.created_at >= datetime(?) AND gh.created_at < datetime(?)
         GROUP BY u.id
         HAVING weekly_sent > 0
         ORDER BY weekly_sent DESC, u.exp DESC
         LIMIT 20`
      : `SELECT u.id, u.unique_uid, u.username, u.avatar_url, u.vip_level, u.svip_level,
                u.user_level, u.name_color, u.equipped_frame, u.selected_frame_id, u.frame_equipped,
                COALESCE(SUM(gh.coins_spent), 0) as weekly_sent
         FROM gift_history gh
         JOIN users u ON u.id = gh.sender_id
         WHERE u.is_banned = 0 AND gh.created_at >= datetime(?)
         GROUP BY u.id
         HAVING weekly_sent > 0
         ORDER BY weekly_sent DESC, u.exp DESC
         LIMIT 20`;

    const rows = (
      endIso ? db.prepare(sql).all(effectiveStart, endIso) : db.prepare(sql).all(effectiveStart)
    ) as Record<string, unknown>[];

    return rows.map((r, index) => {
      const frameEq = Number(r.frame_equipped ?? 0) === 1;
      return {
        rank: index + 1,
        id: String(r.id),
        unique_uid: String(r.unique_uid),
        username: String(r.username),
        avatar_url: String(r.avatar_url || ''),
        vip_level: Number(r.vip_level || 0),
        svip_level: Number(r.svip_level || 0),
        user_level: Number(r.user_level || 1),
        name_color: String(r.name_color || ''),
        equipped_frame: frameEq ? String(r.selected_frame_id || r.equipped_frame || '') : '',
        selected_frame_id: String(r.selected_frame_id || ''),
        frame_equipped: Number(r.frame_equipped ?? 0),
        weekly_sent: Number(r.weekly_sent || 0),
      };
    });
  }

  function buildWeeklyTiersResponse() {
    const { published } = getWeeklyStarBundle();
    return published.tiers.map((t) => {
      const perks: string[] = [];
      if (t.coins > 0) perks.push(`${t.coins.toLocaleString()} Coins`);
      if (t.frameEnabled) perks.push(t.frameName || 'Profile Frame');
      if (t.entryEnabled) perks.push(t.entryName || 'Entry Effect');
      if (t.themeEnabled) perks.push(t.themeName || 'Profile Theme');
      if (t.chatBubbleEnabled) perks.push(t.chatBubbleName || 'Chat Bubble');
      return {
        rank: t.rank,
        title: t.title,
        enabled: t.enabled,
        coins: t.coins,
        description: t.description,
        frameId: t.frameAssetId || `frame_weekly_champ_${t.rank}`,
        frameName: t.frameName || 'Profile Frame',
        frameEnabled: t.frameEnabled,
        frameAssetUrl: getAppAssetById(t.frameAssetId)?.url || '',
        vehicleId: t.entryEnabled ? t.entryAssetId || `vehicle_weekly_${t.rank}` : '',
        vehicleName: t.entryEnabled ? t.entryName || 'Entry Effect' : '',
        entryEnabled: t.entryEnabled,
        entryAssetUrl: getAppAssetById(t.entryAssetId)?.url || '',
        roomThemeId: t.themeEnabled ? t.themeAssetId || `theme_weekly_${t.rank}` : '',
        roomThemeName: t.themeEnabled ? t.themeName || 'Profile Theme' : '',
        themeEnabled: t.themeEnabled,
        themeAssetUrl: getAppAssetById(t.themeAssetId)?.url || '',
        chatBubbleId: t.chatBubbleEnabled ? t.chatBubbleAssetId || `bubble_weekly_${t.rank}` : '',
        chatBubbleName: t.chatBubbleEnabled ? t.chatBubbleName || 'Chat Bubble' : '',
        chatBubbleEnabled: t.chatBubbleEnabled,
        chatBubbleAssetUrl: getAppAssetById(t.chatBubbleAssetId)?.url || '',
        perks,
        badgeGradient: t.badgeGradient,
      };
    });
  }

  app.get('/api/events/weekly-sender', optionalAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser;
    const { weekKey, weekEndsAt, weekStartIso } = getCurrentWeekWindow();
    const { published } = getWeeklyStarBundle();
    const leaderboard = getWeeklySenderLeaderboard(weekStartIso);

    let myRank: number | null = null;
    let myWeeklySent = 0;
    let claimedRank: number | null = null;

    if (authUser) {
      const uid = String(authUser.id);
      const found = leaderboard.find((entry) => entry.id === uid);
      if (found) {
        myRank = found.rank;
        myWeeklySent = found.weekly_sent;
      }
      const existingClaim = db
        .prepare('SELECT rank FROM weekly_sender_claims WHERE week_key = ? AND user_id = ?')
        .get(weekKey, uid) as { rank: number } | undefined;

      if (existingClaim) {
        claimedRank = Number(existingClaim.rank);
      }
    }

    const pastPayouts = db
      .prepare(
        `SELECT wsc.week_key, wsc.rank, wsc.user_id, wsc.coins_awarded, wsc.claimed_at,
                u.username, u.unique_uid, u.avatar_url
         FROM weekly_sender_claims wsc
         JOIN users u ON u.id = wsc.user_id
         ORDER BY wsc.claimed_at DESC LIMIT 18`
      )
      .all();

    res.json({
      event: published,
      weekKey,
      weekEndsAt,
      tiers: buildWeeklyTiersResponse(),
      leaderboard,
      myRank,
      myWeeklySent,
      // Manual Claim disabled — rewards are automatically credited to winning User IDs every Sunday 12:00 AM
      canClaimRank: null,
      claimedRank,
      autoDistributeSchedule: 'Every Sunday 12:00 AM (Automatic to User ID)',
      pastPayouts,
    });
  });

  function awardWeeklyTierToUser(
    weekKey: string,
    rank: 1 | 2 | 3,
    uid: string
  ): { awarded: boolean; unlockedItems: string[] } {
    const { published } = getWeeklyStarBundle();
    const tier = published.tiers.find((t) => t.rank === rank);
    if (!tier || !tier.enabled) {
      return { awarded: false, unlockedItems: [] };
    }

    const existing = db
      .prepare('SELECT rank FROM weekly_sender_claims WHERE week_key = ? AND user_id = ?')
      .get(weekKey, uid);

    const unlockedItems: string[] = [];
    if (tier.frameEnabled) unlockedItems.push(tier.frameName || 'Profile Frame');
    if (tier.entryEnabled) unlockedItems.push(tier.entryName || 'Entry Effect');
    if (tier.themeEnabled) unlockedItems.push(tier.themeName || 'Profile Theme');
    if (tier.chatBubbleEnabled) unlockedItems.push(tier.chatBubbleName || 'Chat Bubble');

    if (existing) {
      return { awarded: false, unlockedItems };
    }

    db.transaction(() => {
      const ins = db
        .prepare(
          'INSERT OR IGNORE INTO weekly_sender_claims (week_key, rank, user_id, coins_awarded) VALUES (?, ?, ?, ?)'
        )
        .run(weekKey, tier.rank, uid, tier.coins);
      if (!ins || ins.changes === 0) return;

      if (tier.coins > 0) {
        const txId = `tx_${crypto.randomUUID()}`;
        db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(tier.coins, uid);
        db.prepare(
          'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(
          txId,
          uid,
          'weekly_sender_event',
          'coins',
          tier.coins,
          `Weekly Star Top ${tier.rank} (${weekKey}) · ${unlockedItems.join(' + ') || 'Coins Prize'}`
        );
        recordRewardDelivery({
          userId: uid,
          sourceType: 'weekly_star',
          sourceRef: `${weekKey}:Top${tier.rank}`,
          rewardName: `Weekly Star Top ${tier.rank} Coins`,
          rewardType: 'coins',
          rewardAmount: tier.coins,
          transactionId: txId,
        });
      }

      if (tier.frameEnabled) {
        applyAssetRewardToUser({
          userId: uid,
          assetId: tier.frameAssetId,
          fallbackName: tier.frameName || 'Weekly Star Frame',
          category: 'profile_frame',
          sourceType: 'weekly_star',
          sourceRef: `${weekKey}:Top${tier.rank}`,
          durationDays: 14,
        });
      }
      if (tier.entryEnabled) {
        applyAssetRewardToUser({
          userId: uid,
          assetId: tier.entryAssetId,
          fallbackName: tier.entryName || 'Weekly Star Entry Effect',
          category: 'entry_effect',
          sourceType: 'weekly_star',
          sourceRef: `${weekKey}:Top${tier.rank}`,
          durationDays: 14,
        });
      }
      if (tier.themeEnabled) {
        applyAssetRewardToUser({
          userId: uid,
          assetId: tier.themeAssetId,
          fallbackName: tier.themeName || 'Weekly Star Profile Theme',
          category: 'profile_theme',
          sourceType: 'weekly_star',
          sourceRef: `${weekKey}:Top${tier.rank}`,
          durationDays: 14,
        });
      }
      if (tier.chatBubbleEnabled) {
        applyAssetRewardToUser({
          userId: uid,
          assetId: tier.chatBubbleAssetId,
          fallbackName: tier.chatBubbleName || 'Weekly Star Chat Bubble',
          category: 'chat_bubble',
          sourceType: 'weekly_star',
          sourceRef: `${weekKey}:Top${tier.rank}`,
          durationDays: 14,
        });
      }
    })();

    broadcastUserFrameUpdate(uid);
    createAndPushNotification(
      uid,
      'event_reward',
      `Weekly Star #${tier.rank} Reward Distributed!`,
      `You received +${tier.coins.toLocaleString()} Coins${unlockedItems.length ? ` and unlocked ${unlockedItems.join(', ')}` : ''}.`
    );

    return { awarded: true, unlockedItems };
  }

  function buildEndedWeeklyEventPayload(weekKey: string) {
    const { published } = getWeeklyStarBundle();
    const leaderboard = getWeeklySenderLeaderboard().slice(0, 3);
    const claims = db
      .prepare('SELECT user_id, rank FROM weekly_sender_claims WHERE week_key = ?')
      .all(weekKey) as { user_id: string; rank: number }[];
    const claimedSet = new Set(claims.map((c) => c.user_id));

    const winners = leaderboard.map((entry, idx) => {
      const rank = (idx + 1) as 1 | 2 | 3;
      const tier = published.tiers.find((t) => t.rank === rank) || published.tiers[0];
      const rewards: string[] = [];
      if (tier.frameEnabled) rewards.push(tier.frameName || 'Profile Frame');
      if (tier.entryEnabled) rewards.push(tier.entryName || 'Entry Effect');
      if (tier.themeEnabled) rewards.push(tier.themeName || 'Profile Theme');
      if (tier.chatBubbleEnabled) rewards.push(tier.chatBubbleName || 'Chat Bubble');

      return {
        rank,
        userId: entry.id,
        uniqueUid: entry.unique_uid,
        username: entry.username,
        avatarUrl: entry.avatar_url,
        svipLevel: entry.svip_level,
        nameColor: entry.name_color,
        equippedFrame: claimedSet.has(entry.id) ? tier.frameAssetId : entry.equipped_frame,
        frameEquipped: claimedSet.has(entry.id) ? true : Number(entry.frame_equipped ?? 0) === 1,
        weeklySent: entry.weekly_sent,
        coinsAwarded: tier.coins,
        rewards,
        distributed: claimedSet.has(entry.id),
      };
    });

    return {
      eventId: `weekly_sender_${weekKey}`,
      eventTitle: published.title || 'Weekly Star Top 3',
      weekKey,
      endedAt: Date.now(),
      totalCoinsDistributed: winners.reduce((sum, w) => sum + w.coinsAwarded, 0),
      winners,
    };
  }

  app.post('/api/events/weekly-sender/claim', requireAuth, (_req, res) => {
    res.status(400).json({
      error: 'Manual claim is disabled. Weekly Star rewards are automatically added to winning User IDs every Sunday at 12:00 AM.',
    });
  });

  app.post('/api/events/weekly-sender/settle', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const { weekKey, weekEndsAt, weekStartIso } = getCurrentWeekWindow();

    if (authUser.role !== 'admin' && Date.now() < weekEndsAt) {
      res.status(403).json({
        error: 'Only event administrators can manually conclude the round before Sunday 12:00 AM.',
      });
      return;
    }

    const top3 = getWeeklySenderLeaderboard(weekStartIso).slice(0, 3);
    if (top3.length === 0) {
      res.status(400).json({ error: 'No qualified weekly gift senders to distribute rewards to yet.' });
      return;
    }

    let newlyDistributedCount = 0;
    for (let i = 0; i < top3.length; i++) {
      const winner = top3[i];
      const outcome = awardWeeklyTierToUser(weekKey, (i + 1) as 1 | 2 | 3, winner.id);
      if (outcome.awarded) newlyDistributedCount += 1;
    }

    const eventPayload = buildEndedWeeklyEventPayload(weekKey);
    broadcastAll('event:ended', eventPayload);

    res.json({
      eventPayload,
      newlyDistributedCount,
      user: getUserSafe(uid),
    });
  });

  // Automatic Sunday 12:00 AM reward distribution scheduler for Weekly Star & Christmas Event
  function autoSettleEndedWeeklyEvents() {
    try {
      const { prevWeekKey, weekStartIso } = getCurrentWeekWindow();
      const prevStartDate = new Date(new Date(weekStartIso).getTime() - 7 * 24 * 60 * 60 * 1000);
      const prevStartIso = prevStartDate.toISOString();

      // 1. Auto-settle Weekly Star Top 1–3 for the week that just ended at Sunday 12:00 AM
      const weeklyDoneKey = `auto_settled_weekly_${prevWeekKey}`;
      const alreadyWeekly = db
        .prepare('SELECT value FROM app_settings WHERE key = ?')
        .get(weeklyDoneKey) as { value?: string } | undefined;
      if (!alreadyWeekly) {
        const prevWeeklyTop3 = getWeeklySenderLeaderboard(prevStartIso, weekStartIso).slice(0, 3);
        for (let i = 0; i < prevWeeklyTop3.length; i++) {
          awardWeeklyTierToUser(prevWeekKey, (i + 1) as 1 | 2 | 3, prevWeeklyTop3[i].id);
        }
        db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)').run(weeklyDoneKey, new Date().toISOString());
      }

      // 2. Auto-settle Christmas Event Top 1–3 (10M Santa + 3M Gift Box) for the week that just ended at Sunday 12:00 AM
      const xmasDoneKey = `auto_settled_christmas_${prevWeekKey}`;
      const alreadyXmas = db
        .prepare('SELECT value FROM app_settings WHERE key = ?')
        .get(xmasDoneKey) as { value?: string } | undefined;
      if (!alreadyXmas) {
        const prevXmasTop3 = getChristmasLeaderboard(prevStartIso, weekStartIso).slice(0, 3);
        for (let i = 0; i < prevXmasTop3.length; i++) {
          awardChristmasRankToUser(prevWeekKey, (i + 1) as 1 | 2 | 3, prevXmasTop3[i].id);
        }
        db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)').run(xmasDoneKey, new Date().toISOString());
      }
    } catch (err) {
      console.error('[AutoSettleEvents] error:', err);
    }
  }
  autoSettleEndedWeeklyEvents();
  setInterval(autoSettleEndedWeeklyEvents, 60_000);

  // ---------------- ROOM SPORT TARGET & PRIVATE MY ROOM PERSONAL TARGET ----------------
  app.get('/api/room-targets', (_req, res) => {
    const { published } = getRoomTargetsBundle();
    const week = getIsoWeekInfo();
    res.json({
      config: published,
      weekKey: week.weekKey,
      weekEndsAt: week.weekEndsAt,
    });
  });

  app.get('/api/rooms/:id/target-progress', requireAuth, (req, res) => {
    const authUser = (req as AuthedRequest).authUser!;
    const uid = String(authUser.id);
    const roomId = String(req.params.id);
    const room = db.prepare('SELECT id, owner_id FROM rooms WHERE id = ?').get(roomId) as
      | { id: string; owner_id: string }
      | undefined;
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    if (room.owner_id !== uid && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Private: Only the Room Owner or Super Admin can inspect this room target progress.' });
      return;
    }
    const progress = getRoomTargetProgressForRoom(roomId, getRoomListenerCount(roomId));
    res.json({ progress });
  });

  app.get('/api/daily-checkin/config', (_req, res) => {
    const { published } = getDailyCheckinBundle();
    res.json({ config: published });
  });

  app.get('/api/rewards/history', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const rows = db
      .prepare('SELECT * FROM reward_deliveries WHERE user_id = ? ORDER BY delivered_at DESC LIMIT 100')
      .all(uid) as Record<string, unknown>[];
    res.json({
      deliveries: rows.map((r) => ({
        id: String(r.id),
        userId: String(r.user_id),
        sourceType: String(r.source_type),
        sourceRef: String(r.source_ref),
        rewardName: String(r.reward_name),
        rewardType: String(r.reward_type),
        rewardAmount: Number(r.reward_amount || 0),
        assetId: String(r.asset_id || ''),
        assetUrl: String(r.asset_url || ''),
        deliveredAt: String(r.delivered_at || ''),
        expiresAt: String(r.expires_at || ''),
        transactionId: String(r.transaction_id || ''),
        status: String(r.status || 'delivered'),
      })),
    });
  });

  // ---------------- ADDMAN / ADMIN MASTER CONTROL ROUTES (DRAFT / PREVIEW / PUBLISH) ----------------
  app.get('/api/admin/permissions', requireSuperAdmin, (_req, res) => {
    res.json({ permissions: getAddmanPermissions() });
  });

  app.put('/api/admin/permissions', requireSuperAdmin, (req, res) => {
    const saved = saveAddmanPermissions(req.body || {});
    recordAdminAuditLog(req, 'addman_permissions_update', 'AddmanPermissions', JSON.stringify(saved));
    broadcastAll('admin:permissions_updated', { permissions: saved });
    res.json({ ok: true, permissions: saved });
  });

  app.get('/api/admin/events/recharge', requireAddmanPermission('rechargeEvent'), (_req, res) => {
    res.json(getRechargeEventBundle());
  });

  app.put('/api/admin/events/recharge', requireAddmanPermission('rechargeEvent'), (req, res) => {
    const mode = req.body?.mode === 'draft' ? 'draft' : 'publish';
    const nextCfg = req.body?.config || req.body || {};
    const result = saveRechargeEventBundle(nextCfg, mode);
    recordAdminAuditLog(req, `recharge_event_${mode}`, 'RechargeEvent', `Tiers=${(result.draft || result.published).tiers.length} mode=${mode}`);
    if (mode === 'publish') {
      broadcastAll('events:config_updated', { type: 'recharge_event', config: result.published });
    }
    res.json({ ok: true, ...result });
  });

  app.get('/api/admin/events/weekly-star', requireAddmanPermission('weeklyStar'), (_req, res) => {
    res.json(getWeeklyStarBundle());
  });

  app.put('/api/admin/events/weekly-star', requireAddmanPermission('weeklyStar'), (req, res) => {
    const mode = req.body?.mode === 'draft' ? 'draft' : 'publish';
    const nextCfg = req.body?.config || req.body || {};
    const result = saveWeeklyStarBundle(nextCfg, mode);
    recordAdminAuditLog(req, `weekly_star_${mode}`, 'WeeklyStar', `Mode=${mode}`);
    if (mode === 'publish') {
      broadcastAll('events:config_updated', { type: 'weekly_star', config: result.published });
    }
    res.json({ ok: true, ...result });
  });

  app.post('/api/admin/events/weekly-star/settle', requireAddmanPermission('weeklyStar'), (req, res) => {
    const { weekKey } = getCurrentWeekWindow();
    const top3 = getWeeklySenderLeaderboard().slice(0, 3);
    if (top3.length === 0) {
      res.status(400).json({ error: 'No qualified weekly senders yet.' });
      return;
    }
    let settled = 0;
    for (let i = 0; i < top3.length; i++) {
      const outcome = awardWeeklyTierToUser(weekKey, (i + 1) as 1 | 2 | 3, top3[i].id);
      if (outcome.awarded) settled += 1;
    }
    const eventPayload = buildEndedWeeklyEventPayload(weekKey);
    broadcastAll('event:ended', eventPayload);
    recordAdminAuditLog(req, 'weekly_star_settle', weekKey, `Settled ${settled} winner(s)`);
    res.json({ ok: true, settled, eventPayload });
  });

  app.get('/api/admin/room-targets', requireAddmanPermission('roomTargets'), (_req, res) => {
    const bundle = getRoomTargetsBundle();
    const activeRooms = db
      .prepare("SELECT id, title, owner_id FROM rooms WHERE is_active = 1 AND owner_id != 'u_support' ORDER BY coins_jar DESC, created_at DESC LIMIT 40")
      .all() as Array<{ id: string; title: string; owner_id: string }>;
    const roomProgressList = activeRooms
      .map((r) => getRoomTargetProgressForRoom(r.id, getRoomListenerCount(r.id)))
      .filter(Boolean);
    const payouts = db
      .prepare('SELECT rtp.*, r.title as room_title, u.username as owner_name, u.unique_uid as owner_uid FROM room_target_payouts rtp LEFT JOIN rooms r ON r.id = rtp.room_id LEFT JOIN users u ON u.id = rtp.owner_id ORDER BY rtp.created_at DESC LIMIT 60')
      .all();
    res.json({ ...bundle, roomProgressList, payouts });
  });

  app.put('/api/admin/room-targets', requireAddmanPermission('roomTargets'), (req, res) => {
    const mode = req.body?.mode === 'draft' ? 'draft' : 'publish';
    const nextCfg = req.body?.config || req.body || {};
    const result = saveRoomTargetsBundle(nextCfg, mode);
    recordAdminAuditLog(req, `room_targets_${mode}`, 'RoomTargets', `Levels=${(result.draft || result.published).levels.length} mode=${mode}`);
    if (mode === 'publish') {
      broadcastAll('events:config_updated', { type: 'room_targets', config: result.published });
    }
    res.json({ ok: true, ...result });
  });

  app.post('/api/admin/room-targets/settle', requireAddmanPermission('roomTargets'), (req, res) => {
    const weekKey = typeof req.body?.weekKey === 'string' && req.body.weekKey.trim() ? req.body.weekKey.trim() : undefined;
    const roomId = typeof req.body?.roomId === 'string' && req.body.roomId.trim() ? req.body.roomId.trim() : undefined;
    const result = settleRoomTargetsForWeek(weekKey, roomId);
    recordAdminAuditLog(
      req,
      'room_targets_settle',
      roomId || 'ALL_ROOMS',
      `Settled ${result.settledRooms} room(s) · Paid ${result.totalCoinsPaid.toLocaleString()} Coins`
    );
    res.json({ ok: true, ...result });
  });

  app.get('/api/admin/daily-checkin', requireAddmanPermission('dailyCheckin'), (_req, res) => {
    res.json(getDailyCheckinBundle());
  });

  app.put('/api/admin/daily-checkin', requireAddmanPermission('dailyCheckin'), (req, res) => {
    const mode = req.body?.mode === 'draft' ? 'draft' : 'publish';
    const nextCfg = req.body?.config || req.body || {};
    const result = saveDailyCheckinBundle(nextCfg, mode);
    recordAdminAuditLog(req, `daily_checkin_${mode}`, 'DailyCheckin', `Min=${(result.draft || result.published).minCoins} Max=${(result.draft || result.published).maxCoins} mode=${mode}`);
    if (mode === 'publish') {
      broadcastAll('daily_checkin:updated', { config: result.published });
    }
    res.json({ ok: true, ...result });
  });

  app.get('/api/admin/assets', requireAddmanPermission('assetLibrary'), (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    res.json({ assets: listAppAssets(category) });
  });

  app.post('/api/admin/assets', requireAddmanPermission('assetLibrary'), (req, res) => {
    const body = req.body || {};
    const validCategories: AssetCategory[] = [
      'profile_frame',
      'entry_effect',
      'profile_theme',
      'chat_bubble',
      'custom_gift',
      'reward_icon',
      'event_banner',
    ];
    const category = validCategories.includes(body.category) ? (body.category as AssetCategory) : 'reward_icon';
    const name = String(body.name || '').trim().slice(0, 80);
    if (name.length < 2) {
      res.status(400).json({ error: 'Asset name must be at least 2 characters' });
      return;
    }
    try {
      const savedUrl = saveUploadedAppAssetDataUrl(String(body.dataUrl || body.url || ''), category);
      if (!savedUrl) {
        res.status(400).json({ error: 'Valid image, video, audio file, or existing asset path is required' });
        return;
      }
      const id = `asset_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
      const thumb = saveUploadedAppAssetDataUrl(String(body.thumbnailUrl || ''), 'thumb') || savedUrl;
      db.prepare(
        `INSERT INTO app_assets (id, category, name, url, thumbnail_url, metadata_json, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      ).run(id, category, name, savedUrl, thumb, JSON.stringify(body.metadata || {}));
      if (category === 'profile_frame') {
        const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 50) as m FROM svip_frames').get() as { m: number };
        db.prepare(
          `INSERT OR REPLACE INTO svip_frames (id, name, svip_level, asset_url, primary_color, glow_color, animation_style, is_enabled, sort_order)
           VALUES (?, ?, 1, ?, '#fbbf24', 'rgba(251,191,36,0.82)', 'crown_glow', 1, ?)`
        ).run(id, name.slice(0, 48), savedUrl, Number(maxSort.m || 50) + 1);
        broadcastAll('frames:catalog_updated', { frames: getSvipFramesCatalog(false, 0) });
      }
      const asset = getAppAssetById(id);
      recordAdminAuditLog(req, 'asset_create', id, `${category}: ${name}`);
      res.status(201).json({ asset, assets: listAppAssets() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save asset' });
    }
  });

  app.put('/api/admin/assets/:id', requireAddmanPermission('assetLibrary'), (req, res) => {
    const assetId = String(req.params.id);
    const existing = getAppAssetById(assetId);
    if (!existing) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    const body = req.body || {};
    const name = body.name !== undefined ? String(body.name).trim().slice(0, 80) : existing.name;
    const isActive = typeof body.isActive === 'boolean' ? (body.isActive ? 1 : 0) : existing.isActive ? 1 : 0;
    let url = existing.url;
    if (body.dataUrl || body.url) {
      try {
        const nextUrl = saveUploadedAppAssetDataUrl(String(body.dataUrl || body.url), existing.category);
        if (nextUrl) url = nextUrl;
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid replacement file' });
        return;
      }
    }
    db.prepare(
      `UPDATE app_assets SET name = ?, url = ?, thumbnail_url = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).run(name || existing.name, url, url, isActive, assetId);
    if (existing.category === 'profile_frame') {
      db.prepare('UPDATE svip_frames SET name = ?, asset_url = ?, is_enabled = ? WHERE id = ?').run(
        (name || existing.name).slice(0, 48),
        url,
        isActive,
        assetId
      );
      broadcastAll('frames:catalog_updated', { frames: getSvipFramesCatalog(false, 0) });
    }
    recordAdminAuditLog(req, 'asset_update', assetId, `Updated asset "${name}" active=${isActive}`);
    res.json({ asset: getAppAssetById(assetId), assets: listAppAssets() });
  });

  app.delete('/api/admin/assets/:id', requireAddmanPermission('assetLibrary'), (req, res) => {
    const assetId = String(req.params.id);
    const existing = getAppAssetById(assetId);
    if (!existing) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    db.prepare('DELETE FROM app_assets WHERE id = ?').run(assetId);
    if (existing.category === 'profile_frame' && !assetId.startsWith('asset_frame_')) {
      db.prepare('DELETE FROM svip_frames WHERE id = ?').run(assetId);
      broadcastAll('frames:catalog_updated', { frames: getSvipFramesCatalog(false, 0) });
    }
    recordAdminAuditLog(req, 'asset_delete', assetId, `Deleted asset "${existing.name}"`);
    res.json({ ok: true, assets: listAppAssets() });
  });

  app.get('/api/admin/reward-history', requireAddmanPermission('rewardHistory'), (req, res) => {
    const sourceType = typeof req.query.sourceType === 'string' && req.query.sourceType.trim() ? req.query.sourceType.trim() : '';
    const rows = (sourceType
      ? db
          .prepare(
            `SELECT rd.*, u.username, u.unique_uid
             FROM reward_deliveries rd LEFT JOIN users u ON u.id = rd.user_id
             WHERE rd.source_type = ?
             ORDER BY rd.delivered_at DESC LIMIT 200`
          )
          .all(sourceType)
      : db
          .prepare(
            `SELECT rd.*, u.username, u.unique_uid
             FROM reward_deliveries rd LEFT JOIN users u ON u.id = rd.user_id
             ORDER BY rd.delivered_at DESC LIMIT 200`
          )
          .all()) as Record<string, unknown>[];

    res.json({
      deliveries: rows.map((r) => ({
        id: String(r.id),
        userId: String(r.user_id),
        username: String(r.username || 'User'),
        uniqueUid: String(r.unique_uid || ''),
        sourceType: String(r.source_type),
        sourceRef: String(r.source_ref),
        rewardName: String(r.reward_name),
        rewardType: String(r.reward_type),
        rewardAmount: Number(r.reward_amount || 0),
        assetId: String(r.asset_id || ''),
        assetUrl: String(r.asset_url || ''),
        deliveredAt: String(r.delivered_at || ''),
        expiresAt: String(r.expires_at || ''),
        transactionId: String(r.transaction_id || ''),
        status: String(r.status || 'delivered'),
      })),
    });
  });

  app.get('/api/admin/custom-gift-config', requireAddmanPermission('assetLibrary'), (_req, res) => {
    res.json({ config: getCustomGiftConfig() });
  });

  app.put('/api/admin/custom-gift-config', requireAddmanPermission('assetLibrary'), (req, res) => {
    const saved = saveCustomGiftConfig(req.body || {});
    recordAdminAuditLog(
      req,
      'custom_gift_config_update',
      'CustomGiftRules',
      `Cost=${saved.creationCostCoins.toLocaleString()} ActiveDays=${saved.activeDurationDays} PrivilegeDays=${saved.rechargePrivilegeDays}`
    );
    res.json({ ok: true, config: saved });
  });

  // ---------------- EARN CASH & INVITE FRIENDS ----------------
  app.post('/api/rewards/earn-cash', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    const diamonds = Math.trunc(Number(req.body?.diamonds || 0));
    if (!Number.isFinite(diamonds) || diamonds < 100) {
      res.status(400).json({ error: 'Minimum 100 Diamonds required to convert to cash balance' });
      return;
    }
    const usdEarned = Number((diamonds * 0.01).toFixed(2));
    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT diamonds FROM users WHERE id = ?').get(uid) as { diamonds: number };
      if (!fresh || fresh.diamonds < diamonds) {
        return { error: 'Insufficient diamonds balance' };
      }
      db.prepare('UPDATE users SET diamonds = diamonds - ?, cash_balance = cash_balance + ? WHERE id = ?').run(
        diamonds,
        usdEarned,
        uid
      );
      db.prepare('INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)').run(
        `tx_${crypto.randomUUID()}`,
        uid,
        'earn_cash',
        'diamonds',
        -diamonds,
        `Converted ${diamonds} Diamonds to $${usdEarned.toFixed(2)} Cash Balance`
      );
      return { usdEarned };
    })();
    if ('error' in tx) {
      res.status(400).json({ error: tx.error });
      return;
    }
    res.json({ user: getUserSafe(uid), usdEarned: tx.usdEarned });
  });

  app.post('/api/rewards/invite-share', requireAuth, (req, res) => {
    const uid = String((req as AuthedRequest).authUser!.id);
    res.json({
      user: getUserSafe(uid),
      bonusCoins: 0,
      message: 'Invite link shared! You will earn 700,000 Coins (7 Lakh) when your friend registers a new ID using your invite link.',
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'healthy' });
  });

  // Clean JSON error handler for malformed request bodies, URIError, or invalid arguments
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const maybeErr = err as { status?: number; type?: string; message?: string } | null;
    if (err instanceof SyntaxError || err instanceof URIError || maybeErr?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid request payload or argument.' });
      return;
    }
    const statusCode = Number(maybeErr?.status || 500);
    res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
      error: statusCode < 500 ? String(maybeErr?.message || 'Bad request') : 'Internal server error',
    });
  });

  // Vite dev middleware or production static serving (Cloud Run resilient)
  const publicDir = path.resolve(process.cwd(), 'public');
  const srcAssetsDir = path.resolve(process.cwd(), 'src/assets');
  const distDir = path.resolve(process.cwd(), 'dist');
  const hasDistBuild = fs.existsSync(path.join(distDir, 'index.html'));
  const mountStaticProduction = () => {
    app.use('/src/assets', express.static(srcAssetsDir, { maxAge: '7d' }));
    app.use(express.static(publicDir, { maxAge: '7d' }));
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get('/{*splat}', (_req, res) => {
      if (fs.existsSync(path.join(distDir, 'index.html'))) {
        res.sendFile(path.join(distDir, 'index.html'));
      } else {
        res.status(200).send('RUMI STAR server running');
      }
    });
  };

  const preferProductionStatic =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start';

  if (!preferProductionStatic) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (viteErr) {
      console.warn('Vite dev middleware unavailable, falling back to static dist build:', viteErr);
      mountStaticProduction();
    }
  } else if (hasDistBuild) {
    mountStaticProduction();
  } else {
    mountStaticProduction();
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RUMI STAR server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal error starting RUMI STAR server:', err);
  process.exit(1);
});
