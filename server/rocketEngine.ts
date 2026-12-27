import crypto from 'node:crypto';
import { db } from './db.ts';
import type {
  RocketAdminConfig,
  RocketContributorEntry,
  RocketRewardWinner,
  RocketTierConfig,
  RoomRocketLaunchEvent,
  RoomRocketStatusResponse,
} from '../types.ts';

export const ROCKET_CONFIG_KEY = 'rocket_admin_config';
export const ROCKET_DAILY_RESET_KEY = 'rocket_last_daily_reset_window';

export const MAX_DAILY_ROCKET_CYCLES = 5;

export const DEFAULT_ROCKET_TIERS: readonly RocketTierConfig[] = [
  { tier: 1, requiredCoins: 15_000_000, rewardCoins: 2_000_000, enabled: true, videoUrl: '' },
  { tier: 2, requiredCoins: 30_000_000, rewardCoins: 4_000_000, enabled: true, videoUrl: '' },
  { tier: 3, requiredCoins: 50_000_000, rewardCoins: 6_500_000, enabled: true, videoUrl: '' },
  { tier: 4, requiredCoins: 100_000_000, rewardCoins: 12_000_000, enabled: true, videoUrl: '' },
  { tier: 5, requiredCoins: 150_000_000, rewardCoins: 18_000_000, enabled: true, videoUrl: '' },
];

export const DEFAULT_ROCKET_ADMIN_CONFIG: RocketAdminConfig = {
  enabled: true,
  autoLaunch: true,
  countdownSeconds: 4,
  progressSpeed: 1,
  dailyResetTime: '00:00',
  frameEntryRewardCoins: 800_000,
  tiers: DEFAULT_ROCKET_TIERS.map((t) => ({ ...t })),
};

export const ROCKET_TIER_TARGETS = [
  15_000_000,
  30_000_000,
  50_000_000,
  100_000_000,
  150_000_000,
] as const;

export const ROCKET_ENERGY_TARGET_COINS = ROCKET_TIER_TARGETS[0];
export const ROCKET_ENTRY_FRAME_PERCENT = 29;
export const ROCKET_BACKUP_FAST_PERCENT = 40;
export const ROCKET_BACKUP_SECOND_PERCENT = 30;
export const ROCKET_BACKUP_THIRD_PERCENT = 15;
export const ROCKET_MIN_QUALIFY_COINS = 10;

export function sanitizeRocketAdminConfig(raw: Partial<RocketAdminConfig> | null | undefined): RocketAdminConfig {
  const input = raw || {};
  const enabled = typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_ROCKET_ADMIN_CONFIG.enabled;
  const autoLaunch =
    typeof input.autoLaunch === 'boolean' ? input.autoLaunch : DEFAULT_ROCKET_ADMIN_CONFIG.autoLaunch;

  const rawCountdown = Number(input.countdownSeconds);
  const countdownSeconds = Number.isFinite(rawCountdown)
    ? Math.max(3, Math.min(120, Math.trunc(rawCountdown)))
    : DEFAULT_ROCKET_ADMIN_CONFIG.countdownSeconds;

  const rawSpeed = Number(input.progressSpeed);
  const progressSpeed = Number.isFinite(rawSpeed)
    ? Math.max(0.1, Math.min(10, Math.round(rawSpeed * 100) / 100))
    : DEFAULT_ROCKET_ADMIN_CONFIG.progressSpeed;

  const rawReset = String(input.dailyResetTime || DEFAULT_ROCKET_ADMIN_CONFIG.dailyResetTime).trim();
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(rawReset);
  const dailyResetTime = timeMatch ? `${timeMatch[1]}:${timeMatch[2]}` : DEFAULT_ROCKET_ADMIN_CONFIG.dailyResetTime;

  const rawFrameReward = Number(input.frameEntryRewardCoins);
  const frameEntryRewardCoins = Number.isFinite(rawFrameReward)
    ? Math.max(0, Math.min(100_000_000, Math.trunc(rawFrameReward)))
    : DEFAULT_ROCKET_ADMIN_CONFIG.frameEntryRewardCoins;

  const inputTiers = Array.isArray(input.tiers) ? input.tiers : [];
  const tiers: RocketTierConfig[] = DEFAULT_ROCKET_TIERS.map((def) => {
    const match = inputTiers.find((item) => Number(item?.tier) === def.tier);
    const reqCoins = Number(match?.requiredCoins);
    const rewCoins = Number(match?.rewardCoins);
    const rawVideo = typeof match?.videoUrl === 'string' ? match.videoUrl.trim().slice(0, 400) : def.videoUrl || '';
    const videoUrl =
      rawVideo && (rawVideo.startsWith('/uploads/') || rawVideo.startsWith('/assets/'))
        ? rawVideo
        : '';
    return {
      tier: def.tier,
      requiredCoins: Number.isFinite(reqCoins)
        ? Math.max(100_000, Math.min(500_000_000, Math.trunc(reqCoins)))
        : def.requiredCoins,
      rewardCoins: Number.isFinite(rewCoins)
        ? Math.max(10_000, Math.min(200_000_000, Math.trunc(rewCoins)))
        : def.rewardCoins,
      enabled: typeof match?.enabled === 'boolean' ? match.enabled : def.enabled,
      videoUrl,
    };
  });

  return {
    enabled,
    autoLaunch,
    countdownSeconds,
    progressSpeed,
    dailyResetTime,
    frameEntryRewardCoins,
    tiers,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : new Date().toISOString(),
  };
}

const LEGACY_ROCKET_TARGETS = [10_000_000, 15_000_000, 20_000_000, 35_000_000, 50_000_000];

export function getRocketAdminConfig(): RocketAdminConfig {
  try {
    const row = db
      .prepare('SELECT value FROM app_settings WHERE key = ?')
      .get(ROCKET_CONFIG_KEY) as { value: string } | undefined;
    if (!row?.value) {
      return sanitizeRocketAdminConfig(DEFAULT_ROCKET_ADMIN_CONFIG);
    }
    const parsed = JSON.parse(row.value) as Partial<RocketAdminConfig>;
    const sanitized = sanitizeRocketAdminConfig(parsed);
    const isLegacyDefaults =
      sanitized.tiers.length === 5 &&
      sanitized.tiers.every((t, idx) => t.requiredCoins === LEGACY_ROCKET_TARGETS[idx]);
    if (isLegacyDefaults) {
      const migrated = sanitizeRocketAdminConfig({
        ...sanitized,
        tiers: sanitized.tiers.map((t, idx) => ({
          ...t,
          requiredCoins: DEFAULT_ROCKET_TIERS[idx].requiredCoins,
          rewardCoins: DEFAULT_ROCKET_TIERS[idx].rewardCoins,
        })),
        updatedAt: new Date().toISOString(),
      });
      db.prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
      ).run(ROCKET_CONFIG_KEY, JSON.stringify(migrated));
      return migrated;
    }
    return sanitized;
  } catch {
    return sanitizeRocketAdminConfig(DEFAULT_ROCKET_ADMIN_CONFIG);
  }
}

export function saveRocketAdminConfig(next: Partial<RocketAdminConfig>): RocketAdminConfig {
  const current = getRocketAdminConfig();
  const merged = sanitizeRocketAdminConfig({
    ...current,
    ...next,
    tiers: Array.isArray(next.tiers) ? next.tiers : current.tiers,
    updatedAt: new Date().toISOString(),
  });
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
  ).run(ROCKET_CONFIG_KEY, JSON.stringify(merged));
  return merged;
}

export function resetRocketAdminConfig(): RocketAdminConfig {
  const defaults = sanitizeRocketAdminConfig({
    ...DEFAULT_ROCKET_ADMIN_CONFIG,
    tiers: DEFAULT_ROCKET_TIERS.map((t) => ({ ...t })),
    updatedAt: new Date().toISOString(),
  });
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
  ).run(ROCKET_CONFIG_KEY, JSON.stringify(defaults));
  return defaults;
}

// Use PKT (UTC+5) midnight so daily reset happens cleanly at 12:00 AM local night
const ROCKET_TZ_OFFSET_MS = 5 * 60 * 60 * 1000;

function getCurrentResetWindowKey(dailyResetTime: string, nowMs = Date.now()): string {
  const [hhStr, mmStr] = (dailyResetTime || '00:00').split(':');
  const hh = Number(hhStr) || 0;
  const mm = Number(mmStr) || 0;
  const localNow = new Date(nowMs + ROCKET_TZ_OFFSET_MS);
  const todayResetLocal = Date.UTC(
    localNow.getUTCFullYear(),
    localNow.getUTCMonth(),
    localNow.getUTCDate(),
    hh,
    mm,
    0,
    0
  );
  const todayResetUtc = todayResetLocal - ROCKET_TZ_OFFSET_MS;
  const targetDayLocal =
    nowMs >= todayResetUtc
      ? new Date(todayResetLocal)
      : new Date(todayResetLocal - 24 * 60 * 60 * 1000);
  const yyyy = targetDayLocal.getUTCFullYear();
  const mon = String(targetDayLocal.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(targetDayLocal.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mon}-${dd}@${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}+05`;
}

export function getNextRocketResetAtMs(dailyResetTime: string, nowMs = Date.now()): number {
  const [hhStr, mmStr] = (dailyResetTime || '00:00').split(':');
  const hh = Number(hhStr) || 0;
  const mm = Number(mmStr) || 0;
  const localNow = new Date(nowMs + ROCKET_TZ_OFFSET_MS);
  const todayResetLocal = Date.UTC(
    localNow.getUTCFullYear(),
    localNow.getUTCMonth(),
    localNow.getUTCDate(),
    hh,
    mm,
    0,
    0
  );
  const todayResetUtc = todayResetLocal - ROCKET_TZ_OFFSET_MS;
  return nowMs < todayResetUtc ? todayResetUtc : todayResetUtc + 24 * 60 * 60 * 1000;
}

export function ensureDailyRocketReset(config?: RocketAdminConfig): boolean {
  const cfg = config || getRocketAdminConfig();
  const windowKey = getCurrentResetWindowKey(cfg.dailyResetTime);
  const row = db
    .prepare('SELECT value FROM app_settings WHERE key = ?')
    .get(ROCKET_DAILY_RESET_KEY) as { value: string } | undefined;

  if (!row?.value) {
    db.prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
    ).run(ROCKET_DAILY_RESET_KEY, windowKey);
    return false;
  }

  if (row.value === windowKey) return false;

  db.transaction(() => {
    db.prepare(
      'UPDATE rooms SET rocket_energy = 0, rocket_progress_coins = 0, rocket_cycle_number = 1 WHERE rocket_energy > 0 OR rocket_progress_coins > 0 OR rocket_cycle_number > 1'
    ).run();
    db.prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
    ).run(ROCKET_DAILY_RESET_KEY, windowKey);
  })();
  return true;
}

export function getRocketTierInfo(cycleNumber: number, configOverride?: RocketAdminConfig) {
  const cfg = configOverride || getRocketAdminConfig();
  const safeCycle = Math.max(1, Math.trunc(Number(cycleNumber || 1)));
  const enabledTiers = cfg.tiers.filter((t) => t.enabled);
  const rotationPool = enabledTiers.length > 0 ? enabledTiers : cfg.tiers;
  const maxDailyCycles = Math.min(MAX_DAILY_ROCKET_CYCLES, rotationPool.length);
  const completedToday = safeCycle > maxDailyCycles;
  const activeTier = completedToday
    ? rotationPool[Math.max(0, maxDailyCycles - 1)] || cfg.tiers[cfg.tiers.length - 1]
    : rotationPool[safeCycle - 1] || cfg.tiers[0];

  return {
    rocketTier: activeTier.tier,
    videoUrl: activeTier.videoUrl || '',
    targetCoins: activeTier.requiredCoins,
    rewardCoins: activeTier.rewardCoins,
    completedToday,
    maxDailyCycles,
    tiers: cfg.tiers.map((t) => ({
      tier: t.tier,
      targetCoins: t.requiredCoins,
      rewardCoins: t.rewardCoins,
      enabled: t.enabled,
      videoUrl: t.videoUrl || '',
    })),
  };
}

interface AggregatedSenderRow {
  user_id: string;
  coins_sent: number;
  first_sent_at: string;
  unique_uid: string;
  username: string;
  avatar_url: string;
  svip_level: number;
  equipped_frame: string;
  selected_frame_id: string;
  frame_equipped: number;
  name_color: string;
  super_admin_badge: number;
}

export interface RocketSettlementResult {
  launchEvent: RoomRocketLaunchEvent | null;
  rewardedUserIds: string[];
  notificationsToPush: Array<{
    userId: string;
    id: string;
    title: string;
    body: string;
  }>;
}

function getBackupPercentForRank(rank: number): number {
  if (rank === 1) return ROCKET_BACKUP_FAST_PERCENT;
  if (rank === 2) return ROCKET_BACKUP_SECOND_PERCENT;
  if (rank === 3) return ROCKET_BACKUP_THIRD_PERCENT;
  return 0;
}

function getRoleLabelForRank(rank: number): string {
  if (rank === 1) return 'Fast Winner (40% Reward)';
  if (rank === 2) return 'Second Winner (30% Reward)';
  if (rank === 3) return 'Third Winner (15% Reward)';
  return 'Frame Entry Winner';
}

function userHasEquippedEntryFrame(row: {
  frame_equipped?: number;
  selected_frame_id?: string;
  equipped_frame?: string;
}): boolean {
  const frameEquipped = Number(row.frame_equipped ?? 0) === 1;
  const frameId = String(row.selected_frame_id || row.equipped_frame || '').trim();
  return frameEquipped && frameId.length > 0;
}

function distributeEntryFramePool(
  qualifiedFrameSenders: AggregatedSenderRow[],
  entryFramePoolCoins: number
): Map<string, number> {
  const map = new Map<string, number>();
  if (entryFramePoolCoins <= 0 || qualifiedFrameSenders.length === 0) return map;

  const totalFrameCoinsSent = qualifiedFrameSenders.reduce((sum, r) => sum + Number(r.coins_sent || 0), 0);
  if (totalFrameCoinsSent <= 0) return map;

  const parts = qualifiedFrameSenders.map((r, idx) => {
    const exact = (entryFramePoolCoins * Number(r.coins_sent || 0)) / totalFrameCoinsSent;
    const base = Math.floor(exact);
    return {
      userId: r.user_id,
      idx,
      base,
      rem: exact - base,
    };
  });

  let remaining = entryFramePoolCoins - parts.reduce((s, p) => s + p.base, 0);
  const byRemainder = [...parts].sort((a, b) => (b.rem !== a.rem ? b.rem - a.rem : a.idx - b.idx));
  for (let i = 0; i < byRemainder.length && remaining > 0; i++) {
    byRemainder[i].base += 1;
    remaining -= 1;
  }

  for (const p of parts) {
    if (p.base > 0) map.set(p.userId, p.base);
  }
  return map;
}

function settleRocketLaunchInTransaction(params: {
  roomId: string;
  roomTitle: string;
  cycleNumber: number;
  triggerUserId: string;
  triggerUsername: string;
  triggerAvatarUrl: string;
  nextProgress: number;
  config: RocketAdminConfig;
}): RocketSettlementResult {
  const {
    roomId,
    roomTitle,
    cycleNumber,
    triggerUserId,
    triggerUsername,
    triggerAvatarUrl,
    nextProgress,
    config,
  } = params;

  const result: RocketSettlementResult = {
    launchEvent: null,
    rewardedUserIds: [],
    notificationsToPush: [],
  };

  // Prevent duplicate launches for the same energy cycle
  const existingEvent = db
    .prepare('SELECT id FROM rocket_launch_events WHERE room_id = ? AND cycle_number = ?')
    .get(roomId, cycleNumber) as { id: string } | undefined;
  if (existingEvent) {
    db.prepare(
      'UPDATE rooms SET rocket_energy = 0, rocket_progress_coins = 0, rocket_cycle_number = ? WHERE id = ?'
    ).run(cycleNumber + 1, roomId);
    return result;
  }

  const tierInfo = getRocketTierInfo(cycleNumber, config);

  // Mark energy at 100 during processing (reset only after all payouts succeed)
  db.prepare(
    'UPDATE rooms SET rocket_energy = 100, rocket_progress_coins = ? WHERE id = ?'
  ).run(nextProgress, roomId);

  const aggregated = db
    .prepare(
      `SELECT rc.user_id,
              SUM(rc.coins_spent) as coins_sent,
              MIN(rc.created_at) as first_sent_at,
              MIN(rc.rowid) as first_rowid,
              u.unique_uid,
              u.username,
              u.avatar_url,
              u.svip_level,
              u.equipped_frame,
              u.selected_frame_id,
              u.frame_equipped,
              u.name_color,
              u.super_admin_badge
       FROM rocket_contributions rc
       JOIN users u ON u.id = rc.user_id
       WHERE rc.room_id = ? AND rc.cycle_number = ?
       GROUP BY rc.user_id
       ORDER BY coins_sent DESC, first_rowid ASC`
    )
    .all(roomId, cycleNumber) as AggregatedSenderRow[];

  const totalSentCoins = aggregated.reduce((sum, r) => sum + Number(r.coins_sent || 0), 0);
  const qualified = aggregated.filter((r) => Number(r.coins_sent || 0) >= ROCKET_MIN_QUALIFY_COINS);
  const qualifiedFrameHolders = qualified.filter((r) => userHasEquippedEntryFrame(r));

  // Admin-configured LV1-LV5 tier reward + editable Frame Entry Reward
  const tierRewardPool = Math.max(0, Math.trunc(Number(tierInfo.rewardCoins || 0)));
  const entryFramePoolCoins =
    qualifiedFrameHolders.length > 0
      ? Math.max(0, Math.trunc(Number(config.frameEntryRewardCoins || 0)))
      : 0;
  const backupPoolCoins = tierRewardPool;
  const rewardPoolCoins = backupPoolCoins + entryFramePoolCoins;

  const entryFrameAllocation = distributeEntryFramePool(qualifiedFrameHolders, entryFramePoolCoins);

  // Distribute configured tier reward across top winners (Top 1=40%, Top 2=30%, Top 3=15%, Top 4+=pro-rata or Top 1 bonus of remaining 15%)
  const top3BackupPercentsSum = qualified.slice(0, 3).reduce((acc, _row, i) => acc + getBackupPercentForRank(i + 1), 0);
  const remainingTierPool = Math.max(0, backupPoolCoins - Math.floor((backupPoolCoins * top3BackupPercentsSum) / 100));

  const winners: RocketRewardWinner[] = [];
  for (let i = 0; i < qualified.length; i++) {
    const row = qualified[i];
    const rank = i + 1;
    const backupPercent = getBackupPercentForRank(rank);
    let backupCoins = backupPercent > 0 ? Math.floor((backupPoolCoins * backupPercent) / 100) : 0;
    if (rank === 1 && remainingTierPool > 0 && qualified.length <= 3) {
      backupCoins += remainingTierPool;
    } else if (rank > 3 && remainingTierPool > 0) {
      const tailQualified = qualified.slice(3);
      const tailSum = tailQualified.reduce((s, r) => s + Number(r.coins_sent || 0), 0);
      if (tailSum > 0) {
        backupCoins = Math.floor((remainingTierPool * Number(row.coins_sent || 0)) / tailSum);
      }
    }
    const entryFrameCoins = entryFrameAllocation.get(row.user_id) || 0;
    const totalCoins = entryFrameCoins + backupCoins;
    if (totalCoins <= 0) continue;

    const frameEquipped = Number(row.frame_equipped ?? 0) === 1;
    const equippedFrame = frameEquipped ? String(row.selected_frame_id || row.equipped_frame || '') : '';
    winners.push({
      userId: row.user_id,
      uniqueUid: String(row.unique_uid || ''),
      username: String(row.username || 'User'),
      avatarUrl: String(row.avatar_url || ''),
      svipLevel: Number(row.svip_level || 0),
      equippedFrame,
      selectedFrameId: String(row.selected_frame_id || ''),
      frameEquipped,
      nameColor: String(row.name_color || ''),
      superAdminBadge: Boolean(Number(row.super_admin_badge || 0)),
      rank,
      roleLabel: getRoleLabelForRank(rank),
      coinsSent: Number(row.coins_sent || 0),
      entryFrameCoins,
      backupCoins,
      totalCoins,
    });
  }

  const totalDistributedCoins = winners.reduce((sum, w) => sum + w.totalCoins, 0);
  const eventId = `rkt_${crypto.randomUUID()}`;
  const launchedAt = new Date().toISOString();
  const launchedAtMs = Date.now();

  db.prepare(
    `INSERT INTO rocket_launch_events (
       id, room_id, cycle_number, trigger_user_id, total_sent_coins,
       reward_pool_coins, entry_frame_coins, backup_pool_coins,
       total_distributed_coins, status, launched_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'settled', ?)`
  ).run(
    eventId,
    roomId,
    cycleNumber,
    triggerUserId,
    totalSentCoins,
    rewardPoolCoins,
    entryFramePoolCoins,
    backupPoolCoins,
    totalDistributedCoins,
    launchedAt
  );

  const insertPayoutStmt = db.prepare(
    `INSERT INTO rocket_reward_payouts (
       id, event_id, room_id, cycle_number, user_id, rank, role_label,
       coins_sent, entry_frame_coins, backup_coins, total_coins
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const creditUserStmt = db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?');
  const insertTxStmt = db.prepare(
    'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const insertNotifStmt = db.prepare(
    'INSERT INTO notifications (id, user_id, type, title, body, meta_json) VALUES (?, ?, ?, ?, ?, ?)'
  );

  const findInventoryStmt = db.prepare(
    'SELECT id FROM user_inventory WHERE user_id = ? AND item_id = ? LIMIT 1'
  );
  const updateInventoryStmt = db.prepare(
    'UPDATE user_inventory SET expires_at = ? WHERE id = ?'
  );
  const insertInventoryStmt = db.prepare(
    'INSERT INTO user_inventory (id, user_id, item_id, expires_at) VALUES (?, ?, ?, ?)'
  );
  const upsertInventoryItem = (userId: string, itemId: string, expiresIso: string) => {
    const existing = findInventoryStmt.get(userId, itemId) as { id: string } | undefined;
    if (existing?.id) {
      updateInventoryStmt.run(expiresIso, existing.id);
    } else {
      insertInventoryStmt.run(`inv_${crypto.randomUUID()}`, userId, itemId, expiresIso);
    }
  };

  for (const w of winners) {
    insertPayoutStmt.run(
      `rpay_${crypto.randomUUID()}`,
      eventId,
      roomId,
      cycleNumber,
      w.userId,
      w.rank,
      w.roleLabel,
      w.coinsSent,
      w.entryFrameCoins,
      w.backupCoins,
      w.totalCoins
    );
    creditUserStmt.run(w.totalCoins, w.userId);

    // Grant dedicated Animated Rocket Frame + Animated Rocket Room Entry (NOT SVIP frames)
    const awardedTier = Math.max(1, Math.min(5, tierInfo.rocketTier - (w.rank === 1 ? 0 : w.rank === 2 ? 1 : 2)));
    const rocketFrameItemId = `frame_rocket_${awardedTier}`;
    const rocketEntryItemId = `entry_rocket_${awardedTier}`;
    const rewardDays = awardedTier === 5 ? 15 : awardedTier === 4 ? 10 : awardedTier === 3 ? 7 : awardedTier === 2 ? 5 : 3;
    const expiresIso = new Date(Date.now() + rewardDays * 24 * 60 * 60 * 1000).toISOString();
    try {
      if (w.rank <= 3) {
        upsertInventoryItem(w.userId, rocketFrameItemId, expiresIso);
        upsertInventoryItem(w.userId, rocketEntryItemId, expiresIso);
      } else {
        upsertInventoryItem(w.userId, 'frame_rocket_1', expiresIso);
      }
    } catch {
      // Never abort gift sending or rocket payouts if inventory write fails
    }

    insertTxStmt.run(
      `tx_${crypto.randomUUID()}`,
      w.userId,
      'rocket_reward',
      'coins',
      w.totalCoins,
      `LV${tierInfo.rocketTier} Rocket Launch #${cycleNumber} (${roomTitle}) · ${w.roleLabel} · Frame +${w.entryFrameCoins.toLocaleString()} + Tier +${w.backupCoins.toLocaleString()}`
    );

    const notifId = `notif_${crypto.randomUUID()}`;
    const notifTitle = `🚀 LV${tierInfo.rocketTier} Rocket Reward!`;
    const notifBody = `You won +${w.totalCoins.toLocaleString()} Coins + LV${awardedTier} Animated Rocket Frame${w.rank <= 3 ? ' & Rocket Entry' : ''} in ${roomTitle}!`;
    insertNotifStmt.run(
      notifId,
      w.userId,
      'rocket_reward',
      notifTitle,
      notifBody,
      JSON.stringify({
        roomId,
        eventId,
        cycleNumber,
        rocketTier: tierInfo.rocketTier,
        awardedFrameId: w.rank <= 3 ? rocketFrameItemId : 'frame_rocket_1',
        awardedEntryId: w.rank <= 3 ? rocketEntryItemId : '',
        totalCoins: w.totalCoins,
      })
    );
    result.rewardedUserIds.push(w.userId);
    result.notificationsToPush.push({
      userId: w.userId,
      id: notifId,
      title: notifTitle,
      body: notifBody,
    });
  }

  const topSummary = winners
    .slice(0, 3)
    .map((w) => `#${w.rank} ${w.username} (+${w.totalCoins.toLocaleString()})`)
    .join(' · ');
  db.prepare(
    'INSERT INTO room_messages (id, room_id, user_id, message, type, gift_icon) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    `rm_${crypto.randomUUID()}`,
    roomId,
    triggerUserId,
    topSummary
      ? `🚀 LV${tierInfo.rocketTier} Rocket Launched (Cycle #${cycleNumber})! Distributed ${totalDistributedCoins.toLocaleString()} Coins: ${topSummary}`
      : `🚀 LV${tierInfo.rocketTier} Rocket Launched (Cycle #${cycleNumber})!`,
    'system',
    '🚀'
  );

  // Reset Energy ONLY AFTER the launch event, payouts, transactions, and history are persisted
  db.prepare(
    'UPDATE rooms SET rocket_energy = 0, rocket_progress_coins = 0, rocket_cycle_number = ? WHERE id = ?'
  ).run(cycleNumber + 1, roomId);

  result.launchEvent = {
    id: eventId,
    roomId,
    roomTitle,
    cycleNumber,
    rocketTier: tierInfo.rocketTier,
    videoUrl: tierInfo.videoUrl || '',
    countdownSeconds: config.countdownSeconds,
    triggerUserId,
    triggerUsername,
    triggerAvatarUrl,
    totalSentCoins,
    rewardPoolCoins,
    entryFramePoolCoins,
    backupPoolCoins,
    totalDistributedCoins,
    launchedAt,
    launchedAtMs,
    winners,
  };

  return result;
}

/**
 * Records a verified gift send into the room's Rocket Energy cycle and,
 * if Energy reaches 100/100 (and autoLaunch is enabled), atomically executes
 * one Rocket Launch Event + verified payouts inside the active SQLite transaction.
 */
export function processRocketGiftInTransaction(params: {
  roomId: string;
  roomTitle: string;
  senderId: string;
  senderUsername: string;
  senderAvatarUrl: string;
  giftHistoryId: string;
  coinsSpent: number;
}): RocketSettlementResult {
  const { roomId, roomTitle, senderId, senderUsername, senderAvatarUrl, giftHistoryId, coinsSpent } = params;
  const emptyResult: RocketSettlementResult = {
    launchEvent: null,
    rewardedUserIds: [],
    notificationsToPush: [],
  };

  if (coinsSpent <= 0) return emptyResult;

  const config = getRocketAdminConfig();
  if (!config.enabled) return emptyResult;

  ensureDailyRocketReset(config);

  const roomRow = db
    .prepare(
      'SELECT id, rocket_cycle_number, rocket_energy, rocket_progress_coins FROM rooms WHERE id = ?'
    )
    .get(roomId) as
    | {
        id: string;
        rocket_cycle_number: number;
        rocket_energy: number;
        rocket_progress_coins: number;
      }
    | undefined;
  if (!roomRow) return emptyResult;

  const cycleNumber = Math.max(1, Math.trunc(Number(roomRow.rocket_cycle_number || 1)));
  const tierInfo = getRocketTierInfo(cycleNumber, config);
  // After all 5 daily rockets (LV1-LV5) have launched, do NOT wrap back to LV1 until 12:00 AM reset!
  if (tierInfo.completedToday) {
    return emptyResult;
  }
  const prevProgress = Math.max(0, Math.trunc(Number(roomRow.rocket_progress_coins || 0)));
  const effectiveDelta = Math.max(1, Math.round(coinsSpent * config.progressSpeed));
  const nextProgress = prevProgress + effectiveDelta;
  const nextEnergy = Math.min(100, Math.floor((nextProgress * 100) / Math.max(1, tierInfo.targetCoins)));

  db.prepare(
    `INSERT INTO rocket_contributions (id, room_id, cycle_number, user_id, gift_history_id, coins_spent)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(`rc_${crypto.randomUUID()}`, roomId, cycleNumber, senderId, giftHistoryId, coinsSpent);

  if (nextEnergy < 100 || !config.autoLaunch) {
    db.prepare(
      'UPDATE rooms SET rocket_energy = ?, rocket_progress_coins = ? WHERE id = ?'
    ).run(nextEnergy, nextProgress, roomId);
    return emptyResult;
  }

  return settleRocketLaunchInTransaction({
    roomId,
    roomTitle,
    cycleNumber,
    triggerUserId: senderId,
    triggerUsername: senderUsername,
    triggerAvatarUrl: senderAvatarUrl,
    nextProgress,
    config,
  });
}

export function launchReadyRocketInRoom(params: {
  roomId: string;
  triggerUserId: string;
  triggerUsername: string;
  triggerAvatarUrl: string;
}): RocketSettlementResult {
  const config = getRocketAdminConfig();
  if (!config.enabled) {
    return { launchEvent: null, rewardedUserIds: [], notificationsToPush: [] };
  }
  return db.transaction(() => {
    const room = db
      .prepare('SELECT id, title, rocket_cycle_number, rocket_energy, rocket_progress_coins FROM rooms WHERE id = ?')
      .get(params.roomId) as
      | {
          id: string;
          title: string;
          rocket_cycle_number: number;
          rocket_energy: number;
          rocket_progress_coins: number;
        }
      | undefined;
    if (!room || Number(room.rocket_energy || 0) < 100) {
      return { launchEvent: null, rewardedUserIds: [], notificationsToPush: [] };
    }
    const curCycle = Math.max(1, Number(room.rocket_cycle_number || 1));
    if (getRocketTierInfo(curCycle, config).completedToday) {
      return { launchEvent: null, rewardedUserIds: [], notificationsToPush: [] };
    }
    return settleRocketLaunchInTransaction({
      roomId: room.id,
      roomTitle: String(room.title || 'Voice Room'),
      cycleNumber: curCycle,
      triggerUserId: params.triggerUserId,
      triggerUsername: params.triggerUsername,
      triggerAvatarUrl: params.triggerAvatarUrl,
      nextProgress: Number(room.rocket_progress_coins || 0),
      config,
    });
  })();
}

export function getRoomRocketStatus(roomId: string): RoomRocketStatusResponse | null {
  const config = getRocketAdminConfig();
  ensureDailyRocketReset(config);

  const room = db
    .prepare(
      'SELECT id, title, rocket_cycle_number, rocket_energy, rocket_progress_coins FROM rooms WHERE id = ?'
    )
    .get(roomId) as
    | {
        id: string;
        title: string;
        rocket_cycle_number: number;
        rocket_energy: number;
        rocket_progress_coins: number;
      }
    | undefined;
  if (!room) return null;

  const cycleNumber = Math.max(1, Number(room.rocket_cycle_number || 1));
  const contribRows = db
    .prepare(
      `SELECT rc.user_id, SUM(rc.coins_spent) as coins_sent, MIN(rc.created_at) as first_sent_at,
              MIN(rc.rowid) as first_rowid,
              u.unique_uid, u.username, u.avatar_url, u.svip_level,
              u.equipped_frame, u.selected_frame_id, u.frame_equipped
       FROM rocket_contributions rc
       JOIN users u ON u.id = rc.user_id
       WHERE rc.room_id = ? AND rc.cycle_number = ?
       GROUP BY rc.user_id
       ORDER BY coins_sent DESC, first_rowid ASC
       LIMIT 30`
    )
    .all(roomId, cycleNumber) as Array<{
    user_id: string;
    coins_sent: number;
    unique_uid: string;
    username: string;
    avatar_url: string;
    svip_level: number;
    equipped_frame: string;
    selected_frame_id: string;
    frame_equipped: number;
  }>;

  const contributors: RocketContributorEntry[] = contribRows.map((c) => {
    const frameEquipped = Number(c.frame_equipped ?? 0) === 1;
    return {
      userId: c.user_id,
      uniqueUid: String(c.unique_uid || ''),
      username: String(c.username || 'User'),
      avatarUrl: String(c.avatar_url || ''),
      svipLevel: Number(c.svip_level || 0),
      equippedFrame: frameEquipped ? String(c.selected_frame_id || c.equipped_frame || '') : '',
      frameEquipped,
      coinsSent: Number(c.coins_sent || 0),
    };
  });

  const eventRows = db
    .prepare(
      `SELECT rle.*, u.username as trigger_username, u.avatar_url as trigger_avatar_url
       FROM rocket_launch_events rle
       LEFT JOIN users u ON u.id = rle.trigger_user_id
       WHERE rle.room_id = ?
       ORDER BY rle.cycle_number DESC, rle.launched_at DESC
       LIMIT 15`
    )
    .all(roomId) as Array<Record<string, unknown>>;

  const payoutStmt = db.prepare(
    `SELECT rrp.*, u.unique_uid, u.username, u.avatar_url, u.svip_level,
            u.equipped_frame, u.selected_frame_id, u.frame_equipped, u.name_color, u.super_admin_badge
     FROM rocket_reward_payouts rrp
     JOIN users u ON u.id = rrp.user_id
     WHERE rrp.event_id = ?
     ORDER BY rrp.rank ASC`
  );

  const history: RoomRocketLaunchEvent[] = eventRows.map((ev) => {
    const payoutRows = payoutStmt.all(String(ev.id)) as Array<Record<string, unknown>>;
    const winners: RocketRewardWinner[] = payoutRows.map((p) => {
      const frameEquipped = Number(p.frame_equipped ?? 0) === 1;
      return {
        userId: String(p.user_id),
        uniqueUid: String(p.unique_uid || ''),
        username: String(p.username || 'User'),
        avatarUrl: String(p.avatar_url || ''),
        svipLevel: Number(p.svip_level || 0),
        equippedFrame: frameEquipped ? String(p.selected_frame_id || p.equipped_frame || '') : '',
        selectedFrameId: String(p.selected_frame_id || ''),
        frameEquipped,
        nameColor: String(p.name_color || ''),
        superAdminBadge: Boolean(Number(p.super_admin_badge || 0)),
        rank: Number(p.rank || 1),
        roleLabel: String(p.role_label || ''),
        coinsSent: Number(p.coins_sent || 0),
        entryFrameCoins: Number(p.entry_frame_coins || 0),
        backupCoins: Number(p.backup_coins || 0),
        totalCoins: Number(p.total_coins || 0),
      };
    });

    const launchedAt = String(ev.launched_at || '');
    const evCycle = Number(ev.cycle_number || 1);
    return {
      id: String(ev.id),
      roomId: String(ev.room_id),
      roomTitle: room.title,
      cycleNumber: evCycle,
      rocketTier: getRocketTierInfo(evCycle, config).rocketTier,
      triggerUserId: String(ev.trigger_user_id || ''),
      triggerUsername: String(ev.trigger_username || 'User'),
      triggerAvatarUrl: String(ev.trigger_avatar_url || ''),
      totalSentCoins: Number(ev.total_sent_coins || 0),
      rewardPoolCoins: Number(ev.reward_pool_coins || 0),
      entryFramePoolCoins: Number(ev.entry_frame_coins || 0),
      backupPoolCoins: Number(ev.backup_pool_coins || 0),
      totalDistributedCoins: Number(ev.total_distributed_coins || 0),
      launchedAt,
      launchedAtMs: Date.parse(launchedAt) || Date.now(),
      winners,
    };
  });

  const tierInfo = getRocketTierInfo(cycleNumber, config);
  const nextResetAtMs = getNextRocketResetAtMs(config.dailyResetTime);
  const top1Coins = Math.round(tierInfo.rewardCoins * 0.45);
  const top2Coins = Math.round(tierInfo.rewardCoins * 0.3);
  const top3Coins = Math.round(tierInfo.rewardCoins * 0.15);
  const inRoomCoins = Math.max(config.frameEntryRewardCoins, Math.round(tierInfo.rewardCoins * 0.1));

  const rocketFrameByTier: Record<number, { url: string; label: string; days: string }> = {
    1: { url: '/assets/frames/rocket_frame_lv1.png?v=1', label: 'LV1 Emerald Frame', days: 'x3 days' },
    2: { url: '/assets/frames/rocket_frame_lv2.png?v=1', label: 'LV2 Sapphire Frame', days: 'x5 days' },
    3: { url: '/assets/frames/rocket_frame_lv3.png?v=1', label: 'LV3 Amethyst Frame', days: 'x7 days' },
    4: { url: '/assets/frames/rocket_frame_lv4.png?v=1', label: 'LV4 Crimson Frame', days: 'x10 days' },
    5: { url: '/assets/frames/rocket_frame_lv5.png?v=1', label: 'LV5 Obsidian Frame', days: 'x15 days' },
  };
  const rocketEntryByTier: Record<number, { url: string; label: string; days: string }> = {
    1: { url: '/assets/rockets/rocket_lv1_green_silver.png', label: 'LV1 Rocket Entry', days: 'x3 days' },
    2: { url: '/assets/rockets/rocket_lv1_green_silver.png', label: 'LV2 Plasma Entry', days: 'x5 days' },
    3: { url: '/assets/rockets/rocket_lv3_purple_gold.png', label: 'LV3 Royal Entry', days: 'x7 days' },
    4: { url: '/assets/rockets/rocket_lv3_purple_gold.png', label: 'LV4 Solar Entry', days: 'x10 days' },
    5: { url: '/assets/rockets/rocket_lv5_black_gold.png', label: 'LV5 Final Entry', days: 'x15 days' },
  };
  const t1 = Math.max(1, Math.min(5, tierInfo.rocketTier));
  const t2 = Math.max(1, Math.min(5, t1 - 1));
  const t3 = Math.max(1, Math.min(5, t1 - 2));

  return {
    roomId: room.id,
    cycleNumber,
    rocketTier: tierInfo.rocketTier,
    rocketEnergy: tierInfo.completedToday ? 100 : Math.min(100, Math.max(0, Number(room.rocket_energy || 0))),
    progressCoins: tierInfo.completedToday ? tierInfo.targetCoins : Math.max(0, Number(room.rocket_progress_coins || 0)),
    targetCoins: tierInfo.targetCoins,
    rewardCoins: tierInfo.rewardCoins,
    frameEntryRewardCoins: config.frameEntryRewardCoins,
    enabled: config.enabled,
    autoLaunch: config.autoLaunch,
    countdownSeconds: config.countdownSeconds,
    progressSpeed: config.progressSpeed,
    dailyResetTime: config.dailyResetTime,
    nextResetAtMs,
    completedToday: tierInfo.completedToday,
    maxDailyCycles: tierInfo.maxDailyCycles,
    tiers: tierInfo.tiers,
    topContributor: contributors[0] || null,
    rewardSlots: {
      top1: [
        { id: 'r_top1_jackpot', label: '5,000,000', subLabel: '8% Possibility', possibilityBadge: '8% Possibility', icon: '🏰', assetUrl: '/src/assets/images/room_royal_party_1794591434464.jpg', kind: 'jackpot' },
        { id: 'r_top1_exp', label: '40,000', subLabel: 'EXP Boost', icon: 'EXP', kind: 'exp' },
        { id: 'r_top1_coins', label: top1Coins.toLocaleString(), subLabel: 'Coins', icon: '🪙', kind: 'coins' },
        { id: `entry_rocket_${t1}`, label: rocketEntryByTier[t1].days, subLabel: rocketEntryByTier[t1].label, icon: '🚀', assetUrl: rocketEntryByTier[t1].url, kind: 'mount' },
        { id: `frame_rocket_${t1}`, label: rocketFrameByTier[t1].days, subLabel: rocketFrameByTier[t1].label, icon: '👑', assetUrl: rocketFrameByTier[t1].url, kind: 'frame' },
      ],
      top2: [
        { id: 'r_top2_jackpot', label: '2,500,000', subLabel: '5% Possibility', possibilityBadge: '5% Possibility', icon: '🏰', assetUrl: '/src/assets/images/room_royal_party_1794591434464.jpg', kind: 'jackpot' },
        { id: 'r_top2_exp', label: '25,000', subLabel: 'EXP Boost', icon: 'EXP', kind: 'exp' },
        { id: 'r_top2_coins', label: top2Coins.toLocaleString(), subLabel: 'Coins', icon: '🪙', kind: 'coins' },
        { id: `entry_rocket_${t2}`, label: rocketEntryByTier[t2].days, subLabel: rocketEntryByTier[t2].label, icon: '🚀', assetUrl: rocketEntryByTier[t2].url, kind: 'mount' },
        { id: `frame_rocket_${t2}`, label: rocketFrameByTier[t2].days, subLabel: rocketFrameByTier[t2].label, icon: '💎', assetUrl: rocketFrameByTier[t2].url, kind: 'frame' },
      ],
      top3: [
        { id: 'r_top3_jackpot', label: '1,200,000', subLabel: '3% Possibility', possibilityBadge: '3% Possibility', icon: '🏰', assetUrl: '/src/assets/images/room_royal_party_1794591434464.jpg', kind: 'jackpot' },
        { id: 'r_top3_exp', label: '15,000', subLabel: 'EXP Boost', icon: 'EXP', kind: 'exp' },
        { id: 'r_top3_coins', label: top3Coins.toLocaleString(), subLabel: 'Coins', icon: '🪙', kind: 'coins' },
        { id: `entry_rocket_${t3}`, label: rocketEntryByTier[t3].days, subLabel: rocketEntryByTier[t3].label, icon: '🚀', assetUrl: rocketEntryByTier[t3].url, kind: 'mount' },
        { id: `frame_rocket_${t3}`, label: rocketFrameByTier[t3].days, subLabel: rocketFrameByTier[t3].label, icon: '🔥', assetUrl: rocketFrameByTier[t3].url, kind: 'frame' },
      ],
      inRoom: [
        { id: 'r_room_lucky', label: 'Lucky Bag', subLabel: '12% Possibility', possibilityBadge: '12% Possibility', icon: '🧧', kind: 'jackpot' },
        { id: 'r_room_exp', label: '5,000', subLabel: 'EXP Boost', icon: 'EXP', kind: 'exp' },
        { id: 'r_room_coins', label: inRoomCoins.toLocaleString(), subLabel: 'Room Share', icon: '🪙', kind: 'coins' },
        { id: 'frame_rocket_1', label: 'x3 days', subLabel: 'LV1 Rocket Frame', icon: '🚀', assetUrl: rocketFrameByTier[1].url, kind: 'frame' },
        { id: 'r_room_mic', label: '+Heat', subLabel: 'Room Boost', icon: '🎙️', kind: 'mount' },
      ],
    },
    config: {
      entryFramePercent: ROCKET_ENTRY_FRAME_PERCENT,
      fastWinnerBackupPercent: ROCKET_BACKUP_FAST_PERCENT,
      secondWinnerBackupPercent: ROCKET_BACKUP_SECOND_PERCENT,
      thirdWinnerBackupPercent: ROCKET_BACKUP_THIRD_PERCENT,
      minQualifyCoins: ROCKET_MIN_QUALIFY_COINS,
    },
    contributors,
    history,
  };
}
