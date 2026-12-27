import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { calculateUserLevelFromExp } from '../constants/levelBadges.ts';
import { VIP_ENTRY_DEFAULTS } from '../constants/vipEntries.ts';

const dataDir = path.resolve(process.cwd(), 'data');
const uploadsDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadsDir, { recursive: true });

export const db = new Database(path.join(dataDir, 'malikpk.db'));
db.pragma('busy_timeout = 5000');
db.pragma('journal_mode = WAL');
db.pragma('synchronous = FULL');
db.pragma('foreign_keys = ON');

// Keep WAL cleanly flushed into malikpk.db so coins, SVIP, ID levels, entries & Room DPs survive every restart/update
export const flushWalSafe = (mode: 'PASSIVE' | 'TRUNCATE' = 'PASSIVE') => {
  try {
    db.pragma(`wal_checkpoint(${mode})`);
  } catch {
    // non-fatal
  }
};
setInterval(() => flushWalSafe('PASSIVE'), 15_000).unref();
process.once('SIGINT', () => flushWalSafe('TRUNCATE'));
process.once('SIGTERM', () => flushWalSafe('TRUNCATE'));

function guessMimeFromPath(publicPath: string): string {
  const lower = String(publicPath || '').toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  return 'application/octet-stream';
}

export function persistUploadedMedia(publicPath: string, data: Buffer, mimeType?: string) {
  const cleanPath = String(publicPath || '').trim();
  if (!cleanPath.startsWith('/uploads/') || !Buffer.isBuffer(data) || data.length === 0) return;
  try {
    db.prepare(
      `INSERT INTO uploaded_media (public_path, mime_type, data, updated_at)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(public_path) DO UPDATE SET
         mime_type = excluded.mime_type,
         data = excluded.data,
         updated_at = CURRENT_TIMESTAMP`
    ).run(cleanPath, mimeType || guessMimeFromPath(cleanPath), data);
    flushWalSafe('PASSIVE');
  } catch {
    // non-fatal
  }
}

export function deletePersistedUploadedMedia(publicPath: string) {
  const cleanPath = String(publicPath || '').trim();
  if (!cleanPath.startsWith('/uploads/')) return;
  try {
    db.prepare('DELETE FROM uploaded_media WHERE public_path = ?').run(cleanPath);
  } catch {
    // non-fatal
  }
}

export function getPersistedUploadedMedia(
  publicPath: string
): { data: Buffer; mimeType: string } | null {
  const cleanPath = String(publicPath || '').trim();
  if (!cleanPath.startsWith('/uploads/')) return null;
  try {
    const row = db
      .prepare('SELECT mime_type, data FROM uploaded_media WHERE public_path = ?')
      .get(cleanPath) as { mime_type?: string; data?: Buffer } | undefined;
    if (!row || !row.data) return null;
    const buf = Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data);
    return { data: buf, mimeType: String(row.mime_type || guessMimeFromPath(cleanPath)) };
  } catch {
    return null;
  }
}

export function rehydrateUploadedMediaToDisk() {
  try {
    const rows = db
      .prepare('SELECT public_path, data FROM uploaded_media')
      .all() as Array<{ public_path: string; data: Buffer }>;
    for (const row of rows) {
      const rel = String(row.public_path || '').replace(/^\/+/, '');
      if (!rel.startsWith('uploads/')) continue;
      const diskPath = path.resolve(process.cwd(), rel);
      if (!diskPath.startsWith(uploadsDir + path.sep)) continue;
      if (!fs.existsSync(diskPath) && row.data) {
        fs.mkdirSync(path.dirname(diskPath), { recursive: true });
        fs.writeFileSync(diskPath, Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data));
      }
    }
  } catch {
    // non-fatal
  }
}
try {
  const chk = db.pragma('integrity_check') as Array<{ integrity_check?: string }>;
  if (!Array.isArray(chk) || chk[0]?.integrity_check !== 'ok') {
    db.exec('REINDEX');
  }
} catch {
  try {
    db.exec('REINDEX');
  } catch {
    // non-fatal; continue startup
  }
}

function safeAddColumn(table: string, columnDef: string) {
  try {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${columnDef}`);
  } catch {
    // column already exists
  }
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      unique_uid TEXT UNIQUE NOT NULL,
      username TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      country TEXT DEFAULT 'Pakistan',
      language TEXT DEFAULT 'Urdu',
      role TEXT DEFAULT 'user',
      vip_level INTEGER DEFAULT 0,
      svip_level INTEGER DEFAULT 0,
      svip_points INTEGER DEFAULT 0,
      user_level INTEGER DEFAULT 0,
      exp INTEGER DEFAULT 0,
      coins INTEGER DEFAULT 0,
      demo_points INTEGER DEFAULT 10000,
      diamonds INTEGER DEFAULT 0,
      popularity INTEGER DEFAULT 0,
      streak_days INTEGER DEFAULT 0,
      last_checkin_date TEXT DEFAULT '',
      gender TEXT DEFAULT 'Male',
      age INTEGER DEFAULT 24,
      equipped_frame TEXT DEFAULT '',
      equipped_vehicle TEXT DEFAULT '',
      name_color TEXT DEFAULT '',
      family_id TEXT DEFAULT '',
      visitors_count INTEGER DEFAULT 0,
      cash_balance REAL DEFAULT 0,
      last_svip_bonus_date TEXT DEFAULT '',
      is_banned INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      country TEXT DEFAULT 'Pakistan',
      language TEXT DEFAULT 'Urdu',
      cover_url TEXT DEFAULT '',
      owner_id TEXT NOT NULL,
      max_seats INTEGER DEFAULT 12,
      announcement TEXT DEFAULT 'Welcome to RUMI STAR! Respect each other and enjoy live voice conversations.',
      password TEXT DEFAULT '',
      chat_permission TEXT DEFAULT 'anyone',
      mic_permission TEXT DEFAULT 'anyone',
      super_mic INTEGER DEFAULT 0,
      theme_id TEXT DEFAULT 'night_skyline',
      coins_jar INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      is_featured INTEGER DEFAULT 0,
      pk_active INTEGER DEFAULT 0,
      pk_opponent_name TEXT DEFAULT '',
      pk_score_a INTEGER DEFAULT 0,
      pk_score_b INTEGER DEFAULT 0,
      pk_ends_at INTEGER DEFAULT 0,
      tags TEXT DEFAULT '[]',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (owner_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS room_roles (
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      PRIMARY KEY (room_id, user_id),
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS room_seats (
      room_id TEXT NOT NULL,
      seat_number INTEGER NOT NULL,
      user_id TEXT,
      is_muted INTEGER DEFAULT 0,
      is_locked INTEGER DEFAULT 0,
      PRIMARY KEY (room_id, seat_number),
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS room_blocked (
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      blocked_by TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (room_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS room_kick_history (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      kicked_by TEXT NOT NULL,
      reason TEXT DEFAULT 'Removed from mic seat',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS room_messages (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT DEFAULT 'text',
      gift_icon TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS private_messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS follows (
      follower_id TEXT NOT NULL,
      following_id TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (follower_id, following_id)
    );

    CREATE TABLE IF NOT EXISTS friend_requests (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      meta_json TEXT DEFAULT '{}',
      is_read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS gifts_catalog (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      coin_price INTEGER NOT NULL,
      diamond_reward INTEGER NOT NULL,
      exp_reward INTEGER NOT NULL,
      animation_type TEXT DEFAULT 'burst',
      category TEXT DEFAULT 'Gifts',
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS vip_packages (
      id TEXT PRIMARY KEY,
      tier_level INTEGER NOT NULL,
      name TEXT NOT NULL,
      diamond_price INTEGER NOT NULL,
      duration_days INTEGER DEFAULT 30,
      perks TEXT NOT NULL,
      badge_color TEXT DEFAULT 'from-amber-400 to-orange-500',
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS coin_packages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      coins_amount INTEGER NOT NULL,
      price_usd REAL NOT NULL,
      price_pkr INTEGER NOT NULL,
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS payment_orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      package_id TEXT NOT NULL,
      coins_amount INTEGER NOT NULL,
      amount_display TEXT NOT NULL,
      provider TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      verification_signature TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      currency TEXT NOT NULL,
      amount INTEGER NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS game_bet_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      game_name TEXT NOT NULL,
      bet_amount INTEGER NOT NULL,
      won_amount INTEGER NOT NULL DEFAULT 0,
      net_amount INTEGER NOT NULL,
      result TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_game_bet_history_user_created
    ON game_bet_history (user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS gift_history (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      gift_id TEXT NOT NULL,
      gift_name TEXT NOT NULL,
      gift_icon TEXT NOT NULL,
      coins_spent INTEGER NOT NULL,
      diamonds_earned INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_tasks (
      user_id TEXT NOT NULL,
      task_key TEXT NOT NULL,
      progress INTEGER DEFAULT 0,
      target INTEGER DEFAULT 1,
      reward_coins INTEGER DEFAULT 5000,
      reward_exp INTEGER DEFAULT 500,
      claimed INTEGER DEFAULT 0,
      PRIMARY KEY (user_id, task_key)
    );

    CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      badge_color TEXT DEFAULT 'from-emerald-600 to-amber-500',
      avatar_url TEXT DEFAULT '',
      owner_id TEXT NOT NULL,
      level INTEGER DEFAULT 1,
      exp INTEGER DEFAULT 12000,
      max_members INTEGER DEFAULT 50,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS family_members (
      family_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT DEFAULT 'member',
      joined_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (family_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS cp_relations (
      id TEXT PRIMARY KEY,
      user_a TEXT NOT NULL,
      user_b TEXT NOT NULL,
      type TEXT NOT NULL,
      level INTEGER DEFAULT 1,
      exp INTEGER DEFAULT 0,
      status TEXT DEFAULT 'pending',
      ring_id TEXT DEFAULT 'ring_rose',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS store_items (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      preview_url TEXT DEFAULT '',
      stars INTEGER DEFAULT 2,
      coin_price INTEGER NOT NULL,
      duration_days INTEGER DEFAULT 3,
      description TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS user_inventory (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      purchased_at TEXT DEFAULT CURRENT_TIMESTAMP,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recharge_event_claims (
      user_id TEXT NOT NULL,
      tier_key TEXT NOT NULL,
      claimed_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, tier_key)
    );

    CREATE TABLE IF NOT EXISTS christmas_event_claims (
      user_id TEXT NOT NULL,
      tier_key TEXT NOT NULL,
      claimed_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, tier_key)
    );

    CREATE TABLE IF NOT EXISTS weekly_sender_claims (
      week_key TEXT NOT NULL,
      rank INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      coins_awarded INTEGER NOT NULL,
      claimed_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (week_key, user_id)
    );

    CREATE TABLE IF NOT EXISTS christmas_event_payouts (
      week_key TEXT NOT NULL,
      rank INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      coins_awarded INTEGER NOT NULL,
      frame_id TEXT DEFAULT '',
      theme_awarded INTEGER DEFAULT 0,
      distributed_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (week_key, rank)
    );

    CREATE TABLE IF NOT EXISTS room_visits (
      user_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      visited_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, room_id)
    );

    CREATE TABLE IF NOT EXISTS svip_frames (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      svip_level INTEGER NOT NULL DEFAULT 1,
      asset_url TEXT NOT NULL,
      primary_color TEXT NOT NULL DEFAULT '#fbbf24',
      glow_color TEXT NOT NULL DEFAULT 'rgba(251,191,36,0.75)',
      animation_style TEXT NOT NULL DEFAULT 'crown_glow',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS lucky_bags (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      total_coins INTEGER NOT NULL,
      remaining_coins INTEGER NOT NULL,
      max_users INTEGER NOT NULL,
      claimed_count INTEGER NOT NULL DEFAULT 0,
      shares_json TEXT NOT NULL,
      opens_at_ms INTEGER NOT NULL,
      expires_at_ms INTEGER NOT NULL,
      refunded_coins INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS lucky_bag_claims (
      id TEXT PRIMARY KEY,
      bag_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      coins_won INTEGER NOT NULL,
      claimed_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(bag_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS home_banners (
      id TEXT PRIMARY KEY,
      image_url TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS vip_entries (
      vip_level INTEGER PRIMARY KEY,
      entry_name TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      video_url TEXT NOT NULL,
      sound_url TEXT NOT NULL,
      duration REAL NOT NULL DEFAULT 5.0,
      sound_volume REAL NOT NULL DEFAULT 0.85,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS rocket_contributions (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      cycle_number INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      gift_history_id TEXT NOT NULL,
      coins_spent INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_rocket_contrib_room_cycle
    ON rocket_contributions (room_id, cycle_number, created_at ASC);

    CREATE TABLE IF NOT EXISTS rocket_launch_events (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      cycle_number INTEGER NOT NULL,
      trigger_user_id TEXT NOT NULL,
      total_sent_coins INTEGER NOT NULL,
      reward_pool_coins INTEGER NOT NULL,
      entry_frame_coins INTEGER NOT NULL,
      backup_pool_coins INTEGER NOT NULL,
      total_distributed_coins INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'settled',
      launched_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (room_id, cycle_number),
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_rocket_events_room_launched
    ON rocket_launch_events (room_id, launched_at DESC);

    CREATE TABLE IF NOT EXISTS rocket_reward_payouts (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      cycle_number INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      rank INTEGER NOT NULL,
      role_label TEXT NOT NULL,
      coins_sent INTEGER NOT NULL DEFAULT 0,
      entry_frame_coins INTEGER NOT NULL DEFAULT 0,
      backup_coins INTEGER NOT NULL DEFAULT 0,
      total_coins INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (event_id, user_id),
      FOREIGN KEY (event_id) REFERENCES rocket_launch_events(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_rocket_payouts_room_event
    ON rocket_reward_payouts (room_id, event_id, rank ASC);

    CREATE TABLE IF NOT EXISTS coin_seller_transactions (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      seller_uid TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      receiver_uid TEXT NOT NULL,
      receiver_name TEXT NOT NULL,
      coins_amount INTEGER NOT NULL,
      seller_balance_before INTEGER NOT NULL DEFAULT 0,
      seller_balance_after INTEGER NOT NULL DEFAULT 0,
      note TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_seller_tx_seller_created
    ON coin_seller_transactions (seller_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_seller_tx_created
    ON coin_seller_transactions (created_at DESC);

    CREATE TABLE IF NOT EXISTS hidden_mine_rooms (
      user_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      hidden_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, room_id)
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      actor_role TEXT NOT NULL,
      actor_user_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT DEFAULT '',
      details TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created
    ON admin_audit_logs (created_at DESC);

    CREATE TABLE IF NOT EXISTS custom_uid_orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      old_uid TEXT NOT NULL,
      new_uid TEXT NOT NULL,
      coins_paid INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS family_weekly_claims (
      week_key TEXT NOT NULL,
      family_id TEXT NOT NULL,
      rank INTEGER NOT NULL,
      coins_awarded INTEGER NOT NULL,
      claimed_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (week_key, family_id)
    );

    CREATE TABLE IF NOT EXISTS lucky_fruit_jjj_claims (
      user_id TEXT NOT NULL,
      pkt_date TEXT NOT NULL,
      claim_count INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, pkt_date)
    );

    CREATE TABLE IF NOT EXISTS app_assets (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      thumbnail_url TEXT DEFAULT '',
      metadata_json TEXT DEFAULT '{}',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_app_assets_category
    ON app_assets (category, created_at DESC);

    CREATE TABLE IF NOT EXISTS event_configs (
      key TEXT PRIMARY KEY,
      published_json TEXT NOT NULL,
      draft_json TEXT DEFAULT '',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS reward_deliveries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_ref TEXT NOT NULL,
      reward_name TEXT NOT NULL,
      reward_type TEXT NOT NULL,
      reward_amount INTEGER NOT NULL DEFAULT 0,
      asset_id TEXT DEFAULT '',
      asset_url TEXT DEFAULT '',
      delivered_at TEXT DEFAULT CURRENT_TIMESTAMP,
      expires_at TEXT DEFAULT '',
      transaction_id TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'delivered'
    );
    CREATE INDEX IF NOT EXISTS idx_reward_deliveries_user
    ON reward_deliveries (user_id, delivered_at DESC);

    CREATE TABLE IF NOT EXISTS room_target_payouts (
      id TEXT PRIMARY KEY,
      week_key TEXT NOT NULL,
      room_id TEXT NOT NULL,
      target_level INTEGER NOT NULL,
      owner_id TEXT NOT NULL,
      owner_coins INTEGER NOT NULL DEFAULT 0,
      partner_coins INTEGER NOT NULL DEFAULT 0,
      partner_count INTEGER NOT NULL DEFAULT 0,
      partners_json TEXT DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'delivered',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (week_key, room_id)
    );
    CREATE INDEX IF NOT EXISTS idx_room_target_payouts_room
    ON room_target_payouts (room_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS uploaded_media (
      public_path TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
      data BLOB NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Restore any SQLite-persisted uploaded media (VIP entries, Room DPs, avatars, banners) back to disk
  rehydrateUploadedMediaToDisk();

  // Safe migrations for pre-existing DBs
  safeAddColumn('users', "svip_level INTEGER DEFAULT 0");
  safeAddColumn('users', "svip_points INTEGER DEFAULT 0");
  safeAddColumn('users', "gender TEXT DEFAULT 'Male'");
  safeAddColumn('users', "age INTEGER DEFAULT 24");
  safeAddColumn('users', "equipped_frame TEXT DEFAULT ''");
  safeAddColumn('users', "equipped_vehicle TEXT DEFAULT ''");
  safeAddColumn('users', "name_color TEXT DEFAULT ''");
  safeAddColumn('users', "family_id TEXT DEFAULT ''");
  safeAddColumn('users', "visitors_count INTEGER DEFAULT 0");
  safeAddColumn('users', "cash_balance REAL DEFAULT 0");
  safeAddColumn('users', "last_svip_bonus_date TEXT DEFAULT ''");
  safeAddColumn('users', "ban_reason TEXT DEFAULT ''");
  safeAddColumn('users', "banned_until INTEGER DEFAULT 0");
  safeAddColumn('users', "last_device_id TEXT DEFAULT ''");
  safeAddColumn('users', "selected_frame_id TEXT DEFAULT ''");
  safeAddColumn('users', "frame_status TEXT DEFAULT 'none'");
  safeAddColumn('users', "frame_equipped INTEGER DEFAULT 0");
  safeAddColumn('users', "phone TEXT DEFAULT ''");
  safeAddColumn('users', "entry_show_others INTEGER DEFAULT 1");
  safeAddColumn('users', "entry_play_sound INTEGER DEFAULT 1");
  safeAddColumn('users', "entry_sound_volume REAL DEFAULT 0.85");
  safeAddColumn('users', "super_admin_badge INTEGER DEFAULT 0");
  safeAddColumn('users', "coin_seller_badge INTEGER DEFAULT 0");
  safeAddColumn('users', "seller_whatsapp TEXT DEFAULT ''");
  safeAddColumn('users', "seller_orders_3d INTEGER DEFAULT 0");
  safeAddColumn('users', "seller_coins INTEGER DEFAULT 0");
  safeAddColumn('users', "seller_assigned_total INTEGER DEFAULT 0");
  safeAddColumn('users', "seller_frozen INTEGER DEFAULT 0");
  safeAddColumn('users', "seller_password_hash TEXT DEFAULT ''");
  safeAddColumn('users', "seller_added_at TEXT DEFAULT ''");
  safeAddColumn('users', "seller_hide_balance INTEGER DEFAULT 1");
  safeAddColumn('users', "selected_entry_id TEXT DEFAULT ''");
  safeAddColumn('users', "cs_badge_until INTEGER DEFAULT 0");
  safeAddColumn('users', "official_badge_until INTEGER DEFAULT 0");
  safeAddColumn('users', "guide_badge_until INTEGER DEFAULT 0");
  safeAddColumn('users', "demo_points INTEGER DEFAULT 10000");
  safeAddColumn('users', "referred_by TEXT DEFAULT ''");
  safeAddColumn('users', "hide_online_visitor INTEGER DEFAULT 0");
  safeAddColumn('users', "original_unique_uid TEXT DEFAULT ''");
  safeAddColumn('users', "custom_uid_expires_at INTEGER DEFAULT 0");
  safeAddColumn('users', "firebase_uid TEXT DEFAULT ''");
  safeAddColumn('users', "cloud_synced_at INTEGER DEFAULT 0");
  safeAddColumn('users', "admin_updated_at INTEGER DEFAULT 0");
  safeAddColumn('users', "local_dirty INTEGER DEFAULT 0");
  safeAddColumn('users', "local_updated_at INTEGER DEFAULT 0");
  safeAddColumn('users', "base_gift_sent INTEGER DEFAULT 0");
  safeAddColumn('custom_uid_orders', "expires_at INTEGER DEFAULT 0");
  db.exec(`
    DROP TRIGGER IF EXISTS trg_users_mark_local_dirty;
    CREATE TRIGGER trg_users_mark_local_dirty
    AFTER UPDATE OF
      username, avatar_url, bio, country, language, gender, age,
      coins, demo_points, diamonds, user_level, exp, vip_level,
      svip_level, svip_points, popularity, streak_days, last_checkin_date,
      equipped_frame, selected_frame_id, frame_equipped,
      equipped_vehicle, selected_entry_id, name_color, equipped_profile_theme, family_id,
      super_admin_badge, coin_seller_badge, seller_coins, seller_assigned_total,
      seller_whatsapp, seller_orders_3d, seller_frozen, seller_hide_balance,
      official_badge_until, cs_badge_until, guide_badge_until, role
    ON users
    WHEN NEW.local_dirty = OLD.local_dirty AND NEW.cloud_synced_at = OLD.cloud_synced_at
    BEGIN
      UPDATE users
      SET local_dirty = 1,
          local_updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
      WHERE id = NEW.id;
    END;
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS profile_visitors (
      profile_user_id TEXT NOT NULL,
      visitor_user_id TEXT NOT NULL,
      visited_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (profile_user_id, visitor_user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_profile_visitors_profile
    ON profile_visitors (profile_user_id, visited_at DESC);
  `);
  db.prepare('UPDATE users SET demo_points = 10000 WHERE demo_points IS NULL').run();
  safeAddColumn('room_blocked', "expires_at INTEGER DEFAULT 0");
  safeAddColumn('families', "weekly_coins INTEGER DEFAULT 0");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique ON users(phone) WHERE phone IS NOT NULL AND phone != ''");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_firebase_uid_unique ON users(firebase_uid) WHERE firebase_uid IS NOT NULL AND firebase_uid != ''");

  safeAddColumn('payment_orders', "tx_reference TEXT DEFAULT ''");
  safeAddColumn('payment_orders', "account_info TEXT DEFAULT ''");
  safeAddColumn('payment_orders', "admin_note TEXT DEFAULT ''");

  safeAddColumn('rooms', "announcement TEXT DEFAULT 'Welcome to RUMI STAR! Enjoy voice chat, gifts, and friendly conversations.'");
  safeAddColumn('rooms', "password TEXT DEFAULT ''");
  safeAddColumn('rooms', "chat_permission TEXT DEFAULT 'anyone'");
  safeAddColumn('rooms', "mic_permission TEXT DEFAULT 'anyone'");
  safeAddColumn('rooms', "super_mic INTEGER DEFAULT 0");
  safeAddColumn('rooms', "theme_id TEXT DEFAULT 'night_skyline'");
  safeAddColumn('rooms', "coins_jar INTEGER DEFAULT 0");
  safeAddColumn('rooms', "game_enabled INTEGER DEFAULT 1");
  safeAddColumn('rooms', "game_type TEXT DEFAULT 'wheel'");
  safeAddColumn('rooms', "game_round_seconds INTEGER DEFAULT 13");
  db.prepare('UPDATE rooms SET game_round_seconds = 13 WHERE game_round_seconds IS NULL OR game_round_seconds = 10').run();
  safeAddColumn('rooms', "tags TEXT DEFAULT '[]'");
  safeAddColumn('rooms', "rocket_cycle_number INTEGER DEFAULT 1");
  safeAddColumn('rooms', "rocket_energy INTEGER DEFAULT 0");
  safeAddColumn('rooms', "rocket_progress_coins INTEGER DEFAULT 0");
  safeAddColumn('rooms', "entry_effects_enabled INTEGER DEFAULT 1");
  safeAddColumn('rooms', "gift_permission TEXT DEFAULT 'anyone'");
  safeAddColumn('rooms', "room_frame_id TEXT DEFAULT ''");
  safeAddColumn('rooms', "base_gift_coins INTEGER DEFAULT 0");
  safeAddColumn('rooms', "is_pinned INTEGER DEFAULT 0");
  safeAddColumn('families', "country TEXT DEFAULT 'Pakistan'");
  safeAddColumn('users', "admin_badge INTEGER DEFAULT 0");
  safeAddColumn('gifts_catalog', "sort_order INTEGER DEFAULT 100");
  safeAddColumn('gifts_catalog', "video_url TEXT DEFAULT ''");
  safeAddColumn('gifts_catalog', "is_lucky INTEGER DEFAULT 0");
  safeAddColumn('gifts_catalog', "expires_at TEXT DEFAULT ''");
  safeAddColumn('home_banners', "title TEXT DEFAULT ''");
  safeAddColumn('home_banners', "description TEXT DEFAULT ''");
  safeAddColumn('home_banners', "banner_type TEXT DEFAULT 'custom'");
  safeAddColumn('home_banners', "target_view TEXT DEFAULT 'none'");
  safeAddColumn('home_banners', "status TEXT DEFAULT 'published'");
  safeAddColumn('home_banners', "draft_json TEXT DEFAULT ''");
  safeAddColumn('users', "equipped_chat_bubble TEXT DEFAULT ''");
  safeAddColumn('users', "equipped_profile_theme TEXT DEFAULT ''");
  safeAddColumn('users', "custom_gift_privilege_until INTEGER DEFAULT 0");
  safeAddColumn('private_messages', "message_type TEXT DEFAULT 'text'");
  safeAddColumn('private_messages', "media_url TEXT DEFAULT ''");
  safeAddColumn('private_messages', "duration_sec INTEGER DEFAULT 0");

  const existingCatalog = db.prepare('SELECT COUNT(*) as count FROM gifts_catalog').get() as { count: number };
  if (existingCatalog.count === 0) {
    db.transaction(() => {
      seedInitialData();
    })();
  } else {
    db.transaction(() => {
      seedExtendedCatalogs();
    })();
  }

  // Permanent User Data Protection + One-Time Guarded Clean Refresh (requested by owner):
  // Resets all accounts to Level 0, SVIP 0, fresh balances/history and clears all families ONCE,
  // while strictly preserving Seller IDs/data, CP Heart relations, user DPs, rooms, and role badges.
  db.transaction(() => {
    ensureOfficialSupportRoom();
    ensureOfficialRumiStarAccount();

    // Ensure historical one-time flags remain marked completed without ever touching user data
    db.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('full_user_progress_refresh_v1', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();
    db.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('id_levels_reset_to_zero_v1', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();

    const cleanRefreshDone = db
      .prepare("SELECT value FROM app_settings WHERE key = 'clean_account_refresh_2026_12_27_v1'")
      .get() as { value?: string } | undefined;

    if (!cleanRefreshDone || cleanRefreshDone.value !== '1') {
      // Clear all families cleanly
      db.prepare('DELETE FROM family_members').run();
      db.prepare('DELETE FROM families').run();
      db.prepare('DELETE FROM family_weekly_claims').run();

      // Clear old personal inventory/gift/visitor/game history so IDs start fresh
      db.prepare('DELETE FROM user_inventory').run();
      db.prepare('DELETE FROM gift_history').run();
      db.prepare('DELETE FROM profile_visitors').run();
      db.prepare('DELETE FROM game_bet_history').run();

      // Reset all user progression to Level 0, SVIP 0, fresh stats — preserving Seller IDs/coins, CP hearts, DPs, rooms & role badges
      db.prepare(`
        UPDATE users SET
          user_level = 0,
          exp = 0,
          svip_level = 0,
          svip_points = 0,
          vip_level = 0,
          coins = 0,
          diamonds = 0,
          popularity = 0,
          streak_days = 0,
          last_checkin_date = '',
          last_svip_bonus_date = '',
          base_gift_sent = 0,
          visitors_count = 0,
          family_id = '',
          selected_frame_id = CASE
            WHEN super_admin_badge = 1 THEN 'super_admin_frame'
            WHEN coin_seller_badge = 1 THEN 'coin_seller_frame'
            WHEN COALESCE(official_badge_until, 0) > ? THEN 'official_frame'
            WHEN COALESCE(cs_badge_until, 0) > ? THEN 'cs_frame'
            ELSE ''
          END,
          equipped_frame = CASE
            WHEN super_admin_badge = 1 THEN 'super_admin_frame'
            WHEN coin_seller_badge = 1 THEN 'coin_seller_frame'
            WHEN COALESCE(official_badge_until, 0) > ? THEN 'official_frame'
            WHEN COALESCE(cs_badge_until, 0) > ? THEN 'cs_frame'
            ELSE ''
          END,
          frame_status = CASE
            WHEN super_admin_badge = 1 OR coin_seller_badge = 1 OR COALESCE(official_badge_until, 0) > ? OR COALESCE(cs_badge_until, 0) > ? THEN 'equipped'
            ELSE 'none'
          END,
          frame_equipped = CASE
            WHEN super_admin_badge = 1 OR coin_seller_badge = 1 OR COALESCE(official_badge_until, 0) > ? OR COALESCE(cs_badge_until, 0) > ? THEN 1
            ELSE 0
          END,
          equipped_vehicle = '',
          selected_entry_id = '',
          equipped_chat_bubble = '',
          equipped_profile_theme = ''
      `).run(
        Date.now(), Date.now(),
        Date.now(), Date.now(),
        Date.now(), Date.now(),
        Date.now(), Date.now()
      );

      // Keep all rooms intact, only reset room heat/rocket progress
      db.prepare(`
        UPDATE rooms SET
          coins_jar = 0,
          base_gift_coins = 0,
          rocket_energy = 0,
          rocket_progress_coins = 0,
          rocket_cycle_number = 1
      `).run();

      db.prepare(
        "INSERT INTO app_settings (key, value) VALUES ('clean_account_refresh_2026_12_27_v1', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
      ).run();
    }

    const cleanRefreshV2Done = db
      .prepare("SELECT value FROM app_settings WHERE key = 'clean_account_refresh_2026_12_27_v2'")
      .get() as { value?: string } | undefined;

    if (!cleanRefreshV2Done || cleanRefreshV2Done.value !== '1') {
      const nowMs = Date.now();
      db.prepare('DELETE FROM family_members').run();
      db.prepare('DELETE FROM families').run();
      db.prepare('DELETE FROM family_weekly_claims').run();
      db.prepare('DELETE FROM user_inventory').run();
      db.prepare('DELETE FROM gift_history').run();
      db.prepare('DELETE FROM profile_visitors').run();
      db.prepare('DELETE FROM game_bet_history').run();

      db.prepare(`
        UPDATE users SET
          user_level = 0,
          exp = 0,
          svip_level = 0,
          svip_points = 0,
          vip_level = 0,
          coins = 0,
          diamonds = 0,
          popularity = 0,
          streak_days = 0,
          last_checkin_date = '',
          last_svip_bonus_date = '',
          base_gift_sent = 0,
          visitors_count = 0,
          family_id = '',
          selected_frame_id = CASE
            WHEN super_admin_badge = 1 THEN 'super_admin_frame'
            WHEN coin_seller_badge = 1 THEN 'coin_seller_frame'
            WHEN COALESCE(official_badge_until, 0) > ? THEN 'official_frame'
            WHEN COALESCE(cs_badge_until, 0) > ? THEN 'cs_frame'
            WHEN COALESCE(guide_badge_until, 0) > ? THEN 'guide_frame'
            ELSE ''
          END,
          equipped_frame = CASE
            WHEN super_admin_badge = 1 THEN 'super_admin_frame'
            WHEN coin_seller_badge = 1 THEN 'coin_seller_frame'
            WHEN COALESCE(official_badge_until, 0) > ? THEN 'official_frame'
            WHEN COALESCE(cs_badge_until, 0) > ? THEN 'cs_frame'
            WHEN COALESCE(guide_badge_until, 0) > ? THEN 'guide_frame'
            ELSE ''
          END,
          frame_status = CASE
            WHEN super_admin_badge = 1 OR coin_seller_badge = 1 OR COALESCE(official_badge_until, 0) > ? OR COALESCE(cs_badge_until, 0) > ? OR COALESCE(guide_badge_until, 0) > ? THEN 'equipped'
            ELSE 'none'
          END,
          frame_equipped = CASE
            WHEN super_admin_badge = 1 OR coin_seller_badge = 1 OR COALESCE(official_badge_until, 0) > ? OR COALESCE(cs_badge_until, 0) > ? OR COALESCE(guide_badge_until, 0) > ? THEN 1
            ELSE 0
          END,
          equipped_vehicle = '',
          selected_entry_id = '',
          equipped_chat_bubble = '',
          equipped_profile_theme = '',
          name_color = '',
          hide_online_visitor = 0,
          local_dirty = 1,
          local_updated_at = ?,
          cloud_synced_at = 0
      `).run(
        nowMs, nowMs, nowMs,
        nowMs, nowMs, nowMs,
        nowMs, nowMs, nowMs,
        nowMs, nowMs, nowMs,
        nowMs
      );

      db.prepare(`
        UPDATE rooms SET
          coins_jar = 0,
          base_gift_coins = 0,
          rocket_energy = 0,
          rocket_progress_coins = 0,
          rocket_cycle_number = 1
      `).run();

      db.prepare(
        "INSERT INTO app_settings (key, value) VALUES ('clean_account_refresh_2026_12_27_v2', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
      ).run();
    }

    // ID Level is gifting-only: tasks reward coins only, not EXP
    db.prepare('UPDATE user_tasks SET reward_exp = 0 WHERE reward_exp != 0').run();
  })();
  flushWalSafe('TRUNCATE');
}

export const OFFICIAL_SUPPORT_DP = '/src/assets/images/ha_support_dp_1795028695928.jpg';
export const OFFICIAL_RUMI_LOGO = '/assets/logos/rumi_star_flame.jpg';

function ensureOfficialRumiStarAccount() {
  const officialPass = bcrypt.hashSync(`RumiOfficial#${Date.now()}`, 10);
  db.prepare(`
    INSERT INTO users (
      id, unique_uid, username, email, password_hash, avatar_url, bio,
      country, language, role, vip_level, svip_level, svip_points, user_level, exp,
      coins, diamonds, popularity, streak_days, gender, age, family_id, visitors_count, is_banned
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(id) DO UPDATE SET
      unique_uid = excluded.unique_uid,
      username = excluded.username,
      email = excluded.email,
      avatar_url = excluded.avatar_url,
      bio = excluded.bio,
      role = 'admin',
      svip_level = 0,
      vip_level = 0,
      user_level = 0,
      is_banned = 0
  `).run(
    'u_rumi_official',
    'RUMI',
    'RUMI STAR',
    'official@rumistar.app',
    officialPass,
    OFFICIAL_RUMI_LOGO,
    'Official RUMI STAR System Inbox — Welcome messages & Coin Seller recharge receipts.',
    'Pakistan',
    'English',
    'admin',
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    'Male',
    25,
    '',
    0
  );
}

function ensureOfficialSupportRoom() {
  const supportPass = bcrypt.hashSync('Support#HA2025!', 10);
  db.prepare(`
    INSERT INTO users (
      id, unique_uid, username, email, password_hash, avatar_url, bio,
      country, language, role, vip_level, svip_level, svip_points, user_level, exp,
      coins, diamonds, popularity, streak_days, gender, age, family_id, visitors_count, is_banned
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(id) DO UPDATE SET
      unique_uid = excluded.unique_uid,
      username = excluded.username,
      email = excluded.email,
      avatar_url = excluded.avatar_url,
      bio = excluded.bio,
      role = 'admin',
      svip_level = 0,
      vip_level = 0,
      user_level = 0,
      is_banned = 0
  `).run(
    'u_support',
    '100001',
    'RUMI Customer Support',
    'support@rumistar.app',
    supportPass,
    OFFICIAL_SUPPORT_DP,
    'Official RUMI STAR Customer Support — 24/7 Help Desk.',
    'Pakistan',
    'Urdu',
    'admin',
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    'Male',
    25,
    '',
    0
  );

  // Permanently remove the legacy Customer Support room as requested
  db.prepare("DELETE FROM room_seats WHERE room_id = 'room_customer_support'").run();
  db.prepare("DELETE FROM room_roles WHERE room_id = 'room_customer_support'").run();
  db.prepare("DELETE FROM room_messages WHERE room_id = 'room_customer_support'").run();
  db.prepare("DELETE FROM room_visits WHERE room_id = 'room_customer_support'").run();
  db.prepare("DELETE FROM rooms WHERE id = 'room_customer_support'").run();

  // Deactivate legacy seeded fake demo rooms and vacate any fake seated demo bots
  db.prepare(
    "UPDATE rooms SET is_active = 0, is_featured = 0 WHERE id IN ('room_royal', 'room_music', 'room_pk', 'room_poetry')"
  ).run();
  db.prepare(
    "UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE user_id IN ('u_malik', 'u_zara', 'u_hamza', 'u_ayla')"
  ).run();
}

function seedExtendedCatalogs() {
  // Upsert image gifts (500,000 to 1,000,000 Coins), Lucky gifts (with 1x/3x/5x/15x or 0x backup), and Video gifts (5M to 30M Coins)
  const upsertGift = db.prepare(`
    INSERT INTO gifts_catalog (
      id, name, icon, coin_price, diamond_reward, exp_reward, animation_type, category, sort_order, is_active, video_url, is_lucky
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      icon = excluded.icon,
      coin_price = excluded.coin_price,
      diamond_reward = excluded.diamond_reward,
      exp_reward = excluded.exp_reward,
      animation_type = excluded.animation_type,
      category = excluded.category,
      sort_order = excluded.sort_order,
      is_active = 1,
      video_url = excluded.video_url,
      is_lucky = excluded.is_lucky
  `);

  // 0. Featured Happy New Year 2027 & Christmas Event Gifts — shown at the VERY TOP of the Gifts tray
  upsertGift.run(
    'g_new_year_train_video',
    'Happy New Year Express',
    '/assets/gifts/new_year_train_thumb.jpg?v=1',
    6000000,
    3000000,
    6000000,
    'video',
    'Gifts',
    -3,
    '/assets/aistudio/gemini_generated_video_b5bb9350_51cf0817.mp4',
    0
  );
  upsertGift.run(
    'g_christmas_santa_video',
    'Christmas Mubarak Santa',
    '/assets/gifts/christmas_santa_thumb.webp?v=1',
    5000000,
    2500000,
    5000000,
    'video',
    'Gifts',
    -2,
    '/assets/gifts/christmas_santa_video.mp4?v=1',
    0
  );
  upsertGift.run(
    'g_christmas_royal_box',
    'Christmas Gift Box',
    '/assets/gifts/christmas_gift_box.webp?v=1',
    1500000,
    750000,
    1500000,
    'firework',
    'Gifts',
    -1,
    '',
    0
  );

  // 1. All 15 Full-Screen HD Video Gifts with Real Sound (2,000,000 - 9,000,000 Coins)
  const videoGifts: Array<[string, string, string, number, number]> = [
    ['g_vid_pakflag', 'Pakistan Flag', '/assets/aistudio/1036585657_1796328196654116_fd015b5c.mp4', 2000000, 1],
    ['g_vid_bitcoin_ship', 'Golden Bitcoin Ship', '/assets/aistudio/VID-20261204-WA0103_00adeebb.mp4', 2500000, 2],
    ['g_vid_superbike', 'Red Superbike', '/assets/aistudio/986829027_1796328984708852_8a9b3622.mp4', 3000000, 3],
    ['g_vid_lambo', 'Gold Lamborghini', '/assets/aistudio/104415242_1796326916304471_31683cbe.mp4', 3500000, 4],
    ['g_vid_porsche_gt3', 'Velvet Porsche GT3 RS', '/assets/aistudio/VID-20261204-WA0102_6d13d0e5.mp4', 4000000, 5],
    ['g_vid_phoenix', 'Fire Phoenix', '/assets/aistudio/805865252_1796327746680467_35d322d5.mp4', 4500000, 6],
    ['g_vid_whale', 'Cosmic Galaxy Whale', '/assets/aistudio/323924157_1796327352519788_31b79412.mp4', 5000000, 7],
    ['g_vid_rolls_royce', 'Diamond Rose Rolls-Royce', '/assets/aistudio/VID-20261204-WA0101_14aefe12.mp4', 5500000, 8],
    ['g_vid_golden_dragon', 'Golden Fire Dragon', '/assets/aistudio/726999988_1796326659145836_0f16a8d0.mp4', 6000000, 9],
    ['g_vid_magic_palace', 'Magic Lamp Sky Palace', '/assets/aistudio/VID-20261204-WA0100_1f3bf25f.mp4', 6500000, 10],
    ['g_vid_tiger_dragon', 'Tiger & Fire Dragon', '/assets/aistudio/ssstik.io_1796325772381_43407cc5.mp4', 7000000, 11],
    ['g_vid_president', 'Mr President Throne', '/assets/aistudio/873303231_1796328160546271_787ef49f.mp4', 7500000, 12],
    ['g_vid_lava_dragon', 'Lava Magma Dragon', '/assets/aistudio/VID-20261204-WA0075_1d12c950.mp4', 8000000, 13],
    ['g_vid_cyber_mustang', 'Neon Cyber Mustang', '/assets/aistudio/VID-20261204-WA0077_06f62db1.mp4', 8500000, 14],
    ['g_vid_blue_dragon', 'Blue Lightning Dragon', '/assets/aistudio/gemini_generated_video_d3460204_1529316a.mp4', 9000000, 15],
  ];
  for (const [id, name, videoUrl, price, order] of videoGifts) {
    upsertGift.run(id, name, videoUrl, price, Math.max(1, Math.floor(price / 2)), price, 'video', 'Gifts', order, videoUrl, 0);
  }

  // 2. Luxury Image Gifts (300,000 - 1,000,000 Coins) — transparent cutouts (.webp) listed right after video gifts
  const imageGifts: Array<[string, string, string, number, string, number]> = [
    ['g_img_phoenix', 'Crystal Phoenix', '/assets/aistudio/IMG-20261204-WA4853_f2ffedd8.webp', 300000, 'firework', 20],
    ['g_img_rose', 'Crown Crystal Rose', '/assets/aistudio/IMG-20261204-WA8439_733f6ea5.webp', 350000, 'burst', 21],
    ['g_img_dragon', 'Prismatic Fire Dragon', '/assets/aistudio/IMG-20261204-WA3664_7b13a5d1.webp', 450000, 'firework', 22],
    ['g_img_galaxy', 'Cosmic Saturn Globe', '/assets/aistudio/IMG-20261204-WA2848_47bec1b2.webp', 550000, 'firework', 23],
    ['g_img_lion', 'Winged Lion Throne', '/assets/aistudio/IMG-20261204-WA4898_fb0654f2.webp', 700000, 'firework', 24],
    ['g_ref_yacht', 'Royal Yacht', '/assets/gifts/yacht.png', 300000, 'ride', 25],
    ['g_ref_fireworks', 'Grand Fireworks', '/assets/gifts/fireworks.png', 350000, 'firework', 26],
    ['g_ref_helicopter', 'Golden Chopper', '/assets/gifts/helicopter.png', 400000, 'ride', 27],
    ['g_ref_jersey', 'Champion Jersey', '/assets/gifts/jersey.png', 450000, 'burst', 28],
    ['g_ref_castle', 'Imperial Castle', '/assets/gifts/castle.png', 500000, 'firework', 29],
    ['g_ref_rocket', 'Star Rocket', '/assets/gifts/rocket.png', 600000, 'launch', 30],
    ['g_ref_trophy', 'Crown Trophy', '/assets/gifts/trophy.png', 700000, 'firework', 31],
    ['g_ref_throne', 'Sovereign Throne', '/assets/gifts/throne.png', 800000, 'firework', 32],
    ['g_ref_vip', 'VIP Emblem', '/assets/gifts/vip.png', 900000, 'firework', 33],
    ['g_ref_combo', 'Royal Combo', '/assets/gifts/combo.png', 1000000, 'firework', 34],
  ];
  for (const [id, name, icon, price, anim, order] of imageGifts) {
    upsertGift.run(id, name, icon, price, Math.max(1, Math.floor(price / 2)), price, anim, 'Gifts', order, '', 0);
  }

  // Upgrade any historical .jpg references to transparent .webp
  db.prepare(
    "UPDATE gift_history SET gift_icon = REPLACE(gift_icon, '.jpg', '.webp') WHERE gift_icon LIKE '/assets/aistudio/IMG-20261204-WA%.jpg'"
  ).run();
  db.prepare(
    "UPDATE room_messages SET gift_icon = REPLACE(gift_icon, '.jpg', '.webp') WHERE gift_icon LIKE '/assets/aistudio/IMG-20261204-WA%.jpg'"
  ).run();
  db.prepare("UPDATE gifts_catalog SET is_active = 0 WHERE id = 'g_vid_rumi_flame'").run();

  // 3. Old Gifts converted into Lucky Gifts (with 1x / 3x / 5x / 15x or 0x backup coin rebate) — PRICES UNCHANGED
  const luckyGifts: Array<[string, string, string, number, string, number]> = [
    ['g_ref_rose', 'Lucky Rose', '/assets/gifts/rose.png', 100, 'burst', 1],
    ['g_ref_love', 'Lucky Love', '/assets/gifts/love.png', 500, 'burst', 2],
    ['g_ref_crown', 'Lucky Crown', '/assets/gifts/crown.png', 1000, 'burst', 3],
    ['g_ref_panda', 'Lucky Panda', '/assets/gifts/panda.png', 2000, 'burst', 4],
    ['g_ref_giftbox', 'Lucky Box', '/assets/gifts/gift_box.png', 5000, 'burst', 5],
    ['g_ref_teddy', 'Lucky Teddy', '/assets/gifts/teddy.png', 10000, 'burst', 6],
    ['g_ref_diamond', 'Lucky Diamond', '/assets/gifts/diamond.png', 20000, 'firework', 7],
    ['g_ref_car', 'Lucky Car', '/assets/gifts/car.png', 25000, 'ride', 8],
    ['g_ref_bike', 'Lucky Bike', '/assets/gifts/bike.png', 35000, 'ride', 9],
    ['g_ref_headphone', 'Lucky Beats', '/assets/gifts/headphone.png', 50000, 'burst', 10],
    ['g_rocket', 'Lucky Rocket', '🚀', 25000, 'launch', 11],
    ['g_lucky_box', 'Mystery Dice', '🎲', 60000, 'firework', 12],
  ];
  for (const [id, name, icon, price, anim, order] of luckyGifts) {
    upsertGift.run(id, name, icon, price, Math.max(1, Math.floor(price / 2)), price, anim, 'Lucky', order, '', 1);
  }

  // Deactivate legacy duplicate emoji items in the primary Gifts tab so the luxury image & lucky tabs stay clean
  db.prepare(
    "UPDATE gifts_catalog SET is_active = 0 WHERE id IN ('g_rose', 'g_crown', 'g_car', 'g_special_offer', 'g_lucky_coin')"
  ).run();

  // 4. CP Full-Screen HD Video Gifts (4,500,000 - 9,000,000 Coins, shown at top of 'CP' tab, play full-screen with audio)
  const cpVideoGifts: Array<[string, string, string, string, number, number]> = [
    [
      'g_cp_princess_castle',
      'Crystal Princess',
      '/assets/gifts/cp_princess_castle.webp',
      '/assets/aistudio/VID-20261207-WA0120_59abe3c4.mp4',
      4500000,
      1,
    ],
    [
      'g_cp_winter_palace',
      'Moonlight Palace',
      '/assets/gifts/cp_winter_palace.webp',
      '/assets/aistudio/VID-20261207-WA0122_d11d0f60.mp4',
      6500000,
      2,
    ],
    [
      'g_cp_golden_waltz',
      'Golden Starlight',
      '/assets/gifts/cp_golden_waltz.webp',
      '/assets/aistudio/VID-20261207-WA0119_4264416e.mp4',
      9000000,
      3,
    ],
  ];
  for (const [id, name, thumbIcon, videoUrl, price, order] of cpVideoGifts) {
    upsertGift.run(
      id,
      name,
      thumbIcon,
      price,
      Math.max(1, Math.floor(price / 2)),
      price,
      'video',
      'CP',
      order,
      videoUrl,
      0
    );
  }

  // Ensure category gifts exist for other tabs — scaled into 300,000 to 900,000 Coins (non-Lucky 300K-9M range)
  const categoryGifts: Array<[string, string, string, number, string, string, number]> = [
    ['g_teddy_love', 'Teddy Love', '🧸', 350000, 'burst', 'CP', 10],
    ['g_enchanted_express', 'Enchanted Express', '🚂', 500000, 'ride', 'CP', 11],
    ['g_tree_of_love', 'Tree of Love', '🌳', 800000, 'firework', 'CP', 12],
    ['g_castle', 'Royal Castle', '🏰', 600000, 'firework', 'CP', 13],
    ['g_wizard_hat', "Wizard's Hat", '🧙', 350000, 'burst', 'Customized', 10],
    ['g_magic_dragon', 'Magic Dragon', '🐉', 750000, 'firework', 'Customized', 11],
    ['g_bestie_cheers', 'Bestie Cheers', '🥂', 300000, 'burst', 'Friend', 10],
    ['g_moto', 'Neon Moto', '🏍️', 400000, 'ride', 'Friend', 11],
    ['g_golden_bro', 'Golden Bro', '🤝', 500000, 'burst', 'Friend', 12],
    ['g_yacht', 'Royal Yacht', '🛥️', 500000, 'ride', 'SVIP', 10],
    ['g_galaxy', 'Galaxy Crown', '🌌', 600000, 'firework', 'SVIP', 11],
    ['g_svip_wolf', 'SVIP Wolf', '🐺', 750000, 'firework', 'SVIP', 12],
    ['g_svip_leopard', 'Snow Leopard', '🐆', 900000, 'firework', 'SVIP', 13],
    ['g_love', 'Love Heart', '❤️', 300000, 'burst', 'Couple', 10],
    ['g_heart', 'Crystal Heart', '💖', 350000, 'burst', 'Couple', 11],
    ['g_diamond', 'Galaxy Gem', '💎', 450000, 'firework', 'Couple', 12],
    ['g_diamond_ring', 'Diamond Ring', '💍', 550000, 'burst', 'Couple', 13],
  ];
  for (const [id, name, icon, price, anim, cat, order] of categoryGifts) {
    upsertGift.run(id, name, icon, price, Math.max(1, Math.floor(price / 2)), price, anim, cat, order, '', 0);
  }
  // Ensure NO non-Lucky gift exceeds 9,000,000 Coins or drops below 300,000 Coins (while Lucky gifts stay untouched)
  db.prepare(
    `UPDATE gifts_catalog
     SET coin_price = 9000000, diamond_reward = 4500000, exp_reward = 9000000
     WHERE COALESCE(is_lucky, 0) = 0 AND LOWER(COALESCE(category, '')) != 'lucky' AND coin_price > 9000000`
  ).run();
  db.prepare(
    `UPDATE gifts_catalog
     SET coin_price = 300000, diamond_reward = 150000, exp_reward = 300000
     WHERE COALESCE(is_lucky, 0) = 0 AND LOWER(COALESCE(category, '')) != 'lucky' AND coin_price < 300000 AND is_active = 1`
  ).run();

  // Ensure Store items exist
  const insertStore = db.prepare(`
    INSERT OR IGNORE INTO store_items (id, type, name, icon, preview_url, stars, coin_price, duration_days, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  // Deactivate legacy local placeholder frames & vehicles
  db.prepare(
    `UPDATE store_items SET is_active = 0 WHERE id IN (
      'frame_diamond_crown',
      'frame_speed_legend',
      'frame_sweet_bunny',
      'frame_mystic_moon',
      'frame_hidden_treasure',
      'frame_phoenix_flame',
      'vehicle_golden_wings',
      'vehicle_hypercar_purple',
      'vehicle_royal_yacht',
      'vehicle_dragon_chariot'
    )`
  ).run();

  const upsertStore = db.prepare(`
    INSERT INTO store_items (id, type, name, icon, preview_url, stars, coin_price, duration_days, description, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(id) DO UPDATE SET
      type = excluded.type,
      name = excluded.name,
      icon = excluded.icon,
      preview_url = excluded.preview_url,
      stars = excluded.stars,
      coin_price = excluded.coin_price,
      duration_days = excluded.duration_days,
      description = excluded.description,
      is_active = 1
  `);

  // 8 Animated Circular Store Frames (10M - 40M Coins)
  upsertStore.run('frame_celestial_gold', 'frame', 'Celestial Gold Wings', '🪽', '/assets/frames/store_frame_1.webp', 3, 10000000, 30, 'Animated golden wing & crystal crest circular avatar frame.');
  upsertStore.run('frame_imperial_sapphire', 'frame', 'Imperial Sapphire Crown', '👑', '/assets/frames/store_frame_2.webp', 3, 14000000, 30, 'Animated sapphire royal crown & feathered silver crest.');
  upsertStore.run('frame_golden_phoenix', 'frame', 'Golden Phoenix Crest', '🔥', '/assets/frames/store_frame_3.webp', 3, 18000000, 30, 'Animated blazing golden wing & icy sapphire shield frame.');
  upsertStore.run('frame_cobalt_sovereign', 'frame', 'Cobalt Sovereign Wings', '💎', '/assets/frames/store_frame_4.webp', 3, 22000000, 30, 'Animated emerald-sapphire gemmed golden wing frame.');
  upsertStore.run('frame_aureate_wings', 'frame', 'Royal Aureate Wings', '✨', '/assets/frames/store_frame_5.webp', 3, 26000000, 30, 'Animated gilded angel-wing metallic circular frame.');
  upsertStore.run('frame_amethyst_plum', 'frame', 'Amethyst Imperial Crest', '🔮', '/assets/frames/store_frame_6.webp', 3, 30000000, 30, 'Animated violet plum & carved gold regal avatar frame.');
  upsertStore.run('frame_crimson_fortune', 'frame', 'Crimson Fortune Gem', '❤️', '/assets/frames/store_frame_7.webp', 3, 35000000, 30, 'Animated crimson ruby & gold shimmer ring frame.');
  upsertStore.run('frame_lunar_blossom', 'frame', 'Silver Lunar Blossom', '🌸', '/assets/frames/store_frame_8.webp', 3, 40000000, 30, 'Animated platinum floral & crystal orbit crown frame.');
  upsertStore.run('frame_ruby_wings', 'frame', 'Ruby Winged Emperor', '♦️', '/assets/frames/store_frame_ruby_wings.png', 3, 20000000, 30, 'Royal crimson ruby & gilded dark-wing sovereign avatar frame.');
  upsertStore.run('frame_rumi_star_crown', 'frame', 'RUMI STAR Royal Crown', '👑', '/assets/frames/store_frame_rumi_crown.png', 3, 32000000, 30, 'Signature RUMI STAR violet flame & golden royal crown frame.');
  upsertStore.run('frame_rumi_star_tiger', 'frame', 'RUMI STAR Tiger King', '🐯', '/assets/frames/store_frame_rumi_tiger.png', 3, 45000000, 30, 'Legendary RUMI STAR crowned tiger guardian with violet-gold wings.');

  // Active Room Themes
  insertStore.run('theme_christmas_royal', 'theme', 'Christmas Royal Palace', '🎄', '/assets/themes/christmas_royal_theme.webp?v=1', 3, 250000, 30, 'Exclusive Christmas Event animated royal palace stage with glowing tree & golden snow.');
  db.prepare("UPDATE store_items SET name = 'Christmas Royal Palace', preview_url = '/assets/themes/christmas_royal_theme.webp?v=1', description = 'Exclusive Christmas Event animated royal palace stage with glowing tree & golden snow.' WHERE id = 'theme_christmas_royal'").run();
  insertStore.run('theme_night_skyline', 'theme', 'Night Skyline', '🌃', '/src/assets/images/room_night_skyline_1794591987643.jpg', 2, 99999, 7, 'Deep twilight skyline room stage.');
  insertStore.run('theme_royal_party', 'theme', 'Royal Party', '🏰', '/src/assets/images/room_royal_party_1794591434464.jpg', 3, 199999, 7, 'Malik Royal gold-lit party hall.');
  insertStore.run('theme_music_chill', 'theme', 'Midnight Chill', '🎵', '/src/assets/images/room_music_chill_1794591436110.jpg', 2, 99999, 7, 'Atmospheric acoustic lounge.');
  insertStore.run('theme_gaming_hub', 'theme', 'Neon Gaming', '🎮', '/src/assets/images/room_gaming_hub_1794591435333.jpg', 2, 129999, 7, 'Cyberpunk esports voice stage.');

  // 9 Animated HD Store Room Entries with Sound (12M - 45M Coins)
  upsertStore.run('vehicle_store_mustang', 'vehicle', 'Cyber Mustang Ride', '🏎️', '/assets/vip-entries/store_entry_1.webp', 3, 15000000, 30, 'Full-screen neon supercar drift room entrance with real sound.');
  upsertStore.run('vehicle_store_dragon', 'vehicle', 'Lava Dragon Arrival', '🐉', '/assets/vip-entries/store_entry_2.webp', 3, 30000000, 30, 'Full-screen blazing dragon inferno room entrance with real sound.');
  upsertStore.run('vehicle_store_tank', 'vehicle', 'Imperial Gold Mech Ride', '🦁', '/assets/vip-entries/store_entry_3.webp', 3, 45000000, 30, 'Full-screen sovereign golden titan room entrance with real sound.');
  upsertStore.run('vehicle_store_blue_dragon', 'vehicle', 'Blue Lightning Dragon', '⚡', '/assets/aistudio/IMG-20261204-WA3664_7b13a5d1.webp', 3, 35000000, 30, 'Full-screen electric lightning dragon room entrance with real sound.');
  upsertStore.run('vehicle_store_porsche', 'vehicle', 'Velvet Porsche GT3 RS', '🏁', '/assets/vip-entries/vip_2_car.webp', 3, 18000000, 30, 'Full-screen luxury Porsche GT3 RS sports car arrival with sound.');
  upsertStore.run('vehicle_store_superbike', 'vehicle', 'Red Superbike Entry', '🏍️', '/assets/vip-entries/store_entry_1.webp', 3, 16000000, 30, 'Full-screen turbo red superbike grand room entrance with sound.');
  upsertStore.run('vehicle_store_palace', 'vehicle', 'Magic Lamp Sky Palace', '🕌', '/assets/aistudio/IMG-20261204-WA4898_fb0654f2.webp', 3, 28000000, 30, 'Full-screen royal flying palace room entrance with real sound.');
  upsertStore.run('vehicle_store_whale', 'vehicle', 'Cosmic Galaxy Whale', '🐋', '/assets/aistudio/IMG-20261204-WA2848_47bec1b2.webp', 3, 22000000, 30, 'Full-screen cosmic galaxy whale room entrance with real sound.');
  upsertStore.run('vehicle_store_pakflag', 'vehicle', 'Pakistan Pride Entry', '🇵🇰', '/assets/aistudio/IMG-20261204-WA4853_f2ffedd8.webp', 3, 12000000, 30, 'Full-screen Pakistan Pride flag room entrance with sound.');

  // Exclusive Weekly Top 3 Sender Event Reward Items
  insertStore.run('frame_weekly_champ_1', 'frame', 'Event Leader Frame (#1)', '👑', '/assets/frames/event_leader_top1.webp?v=2', 3, 2000000, 7, '1st Place Weekly Top Sender exclusive animated Event Leader golden frame.');
  insertStore.run('frame_weekly_silver_2', 'frame', 'Celestial Phoenix Frame (#2)', '🦅', '/assets/frames/store_frame_2.webp', 3, 1000000, 7, '2nd Place Weekly Top Sender celestial platinum aura frame.');
  insertStore.run('frame_weekly_bronze_3', 'frame', 'Imperial Flame Frame (#3)', '🔥', '/assets/frames/store_frame_3.webp', 2, 500000, 7, '3rd Place Weekly Top Sender blazing bronze flame frame.');
  db.prepare("UPDATE store_items SET name = 'Event Leader Frame (#1)', preview_url = '/assets/frames/event_leader_top1.webp?v=2', description = '1st Place Weekly Top Sender exclusive animated Event Leader golden frame.' WHERE id = 'frame_weekly_champ_1'").run();
  db.prepare("UPDATE store_items SET preview_url = '/assets/frames/store_frame_2.webp' WHERE id = 'frame_weekly_silver_2' AND (preview_url IS NULL OR preview_url = '')").run();
  db.prepare("UPDATE store_items SET preview_url = '/assets/frames/store_frame_3.webp' WHERE id = 'frame_weekly_bronze_3' AND (preview_url IS NULL OR preview_url = '')").run();
  insertStore.run('vehicle_weekly_champ_1', 'vehicle', 'Sovereign Dragon ID Entry (#1)', '🐉', '/src/assets/images/banner_malik_pk_1794591985888.jpg', 3, 2000000, 7, '1st Place Weekly Top Sender exclusive ID room entry spotlight.');
  insertStore.run('theme_weekly_sovereign', 'theme', 'Sovereign Crown Palace (#1)', '🏰', '/src/assets/images/room_royal_party_1794591434464.jpg', 3, 2000000, 7, '1st Place Weekly Top Sender exclusive royal palace room theme.');
  insertStore.run('theme_weekly_celestial', 'theme', 'Celestial Nebula Stage (#2)', '🌌', '/src/assets/images/room_night_skyline_1794591987643.jpg', 3, 1000000, 7, '2nd Place Weekly Top Sender exclusive nebula room theme.');

  // Upsert Coin Packages at exact $1 = PKR 280 = 4,000,000 Coins rate ($10 = 40M, $100 = 400M)
  const upsertPack = db.prepare(`
    INSERT INTO coin_packages (id, name, coins_amount, price_usd, price_pkr, is_active) VALUES (?, ?, ?, ?, ?, 1)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      coins_amount = excluded.coins_amount,
      price_usd = excluded.price_usd,
      price_pkr = excluded.price_pkr,
      is_active = 1
  `);
  upsertPack.run('pack_starter', 'Starter 2M Pouch', 2000000, 0.50, 140);
  upsertPack.run('pack_party', 'Standard 4M Chest ($1)', 4000000, 1.00, 280);
  upsertPack.run('pack_royal', 'Royal 10M Vault', 10000000, 2.50, 700);
  upsertPack.run('pack_king', 'Sovereign 20M Pack', 20000000, 5.00, 1400);
  upsertPack.run('pack_10usd', 'Emperor 40M Chest ($10)', 40000000, 10.00, 2800);
  upsertPack.run('pack_svip_2m', 'SVIP 50M Supreme', 50000000, 12.50, 3500);
  upsertPack.run('pack_100usd', 'Galaxy 400M Vault ($100)', 400000000, 100.00, 28000);

  // Non-destructive family recovery: restore any user-created families still referenced by users.family_id
  // that were missing from families / family_members tables, without modifying any user balances or existing families.
  try {
    const orphanedFamIds = db
      .prepare(
        `SELECT DISTINCT family_id
         FROM users
         WHERE family_id IS NOT NULL AND TRIM(family_id) != ''
           AND family_id NOT IN (SELECT id FROM families)`
      )
      .all() as Array<{ family_id: string }>;

    for (const row of orphanedFamIds) {
      const famId = String(row.family_id || '').trim();
      if (!famId) continue;
      const members = db
        .prepare(
          `SELECT id, username, avatar_url, created_at
           FROM users
           WHERE family_id = ?
           ORDER BY created_at ASC`
        )
        .all(famId) as Array<{ id: string; username: string; avatar_url: string; created_at: string }>;
      if (members.length === 0) continue;

      const owner = members[0];
      // Derive a clean deterministic 7-digit family code from famId so it never collides
      let hash = 0;
      for (let i = 0; i < famId.length; i++) {
        hash = (hash * 31 + famId.charCodeAt(i)) >>> 0;
      }
      const code = String(5000000 + (hash % 4900000));
      const cleanOwner = String(owner.username || 'RUMI').replace(/\s+/g, ' ').trim().slice(0, 16);
      const restoredName = `${cleanOwner} Family`.toUpperCase().slice(0, 24);
      const avatarUrl =
        owner.avatar_url && String(owner.avatar_url).trim()
          ? String(owner.avatar_url).trim()
          : '/src/assets/images/room_royal_party_1794591434464.jpg';

      db.prepare(
        `INSERT OR IGNORE INTO families (id, code, name, description, avatar_url, owner_id, level, exp, weekly_coins, max_members)
         VALUES (?, ?, ?, ?, ?, ?, 1, 0, 0, 50)`
      ).run(famId, code, restoredName, 'Official RUMI STAR Family.', avatarUrl, owner.id);

      for (let i = 0; i < members.length; i++) {
        const role = i === 0 ? 'owner' : 'member';
        db.prepare(
          'INSERT OR IGNORE INTO family_members (family_id, user_id, role) VALUES (?, ?, ?)'
        ).run(famId, members[i].id, role);
      }
    }

    // Also ensure every user whose family_id exists in families has a row in family_members
    const existingFamUsers = db
      .prepare(
        `SELECT u.id as user_id, u.family_id, f.owner_id
         FROM users u
         JOIN families f ON f.id = u.family_id
         WHERE u.family_id IS NOT NULL AND TRIM(u.family_id) != ''`
      )
      .all() as Array<{ user_id: string; family_id: string; owner_id: string }>;
    for (const u of existingFamUsers) {
      const role = u.user_id === u.owner_id ? 'owner' : 'member';
      db.prepare(
        'INSERT OR IGNORE INTO family_members (family_id, user_id, role) VALUES (?, ?, ?)'
      ).run(u.family_id, u.user_id, role);
    }
  } catch {
    // Non-fatal recovery safeguard
  }

  // Seed 7 SVIP 1–7 Uploaded Transparent PNG Frames (strictly SVIP 1 to SVIP 7)
  const upsertFrame = db.prepare(`
    INSERT OR IGNORE INTO svip_frames (id, name, svip_level, asset_url, primary_color, glow_color, animation_style, is_enabled, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const defaultFrames: [string, string, number, string, string, string, string, number][] = [
    ['svip_frame_1', 'Royal White Horse', 1, '/assets/frames/svip_1_horse.webp?v=4', '#fbbf24', 'rgba(251,191,36,0.80)', 'crown_glow', 1],
    ['svip_frame_2', 'Sapphire Eagle', 2, '/assets/frames/svip_2_eagle.webp?v=4', '#38bdf8', 'rgba(56,189,248,0.84)', 'diamond_spin', 2],
    ['svip_frame_3', 'Flame Tiger', 3, '/assets/frames/svip_3_tiger.webp?v=4', '#f97316', 'rgba(249,115,22,0.84)', 'ruby_pulse', 3],
    ['svip_frame_4', 'Emerald Lion', 4, '/assets/frames/svip_4_lion.webp?v=4', '#22c55e', 'rgba(34,197,94,0.84)', 'emerald_mist', 4],
    ['svip_frame_5', 'Ice Wolf', 5, '/assets/frames/svip_5_wolf.webp?v=4', '#38bdf8', 'rgba(56,189,248,0.86)', 'neon_surge', 5],
    ['svip_frame_6', 'Royal Phoenix', 6, '/assets/frames/svip_6_phoenix.webp?v=4', '#f43f5e', 'rgba(244,63,94,0.86)', 'rose_shimmer', 6],
    ['svip_frame_7', 'Lightning Dragon', 7, '/assets/frames/svip_7_dragon.webp?v=4', '#a855f7', 'rgba(168,85,247,0.90)', 'dragon_legend', 7],
  ];
  const syncSvipFrameRow = db.prepare(`
    UPDATE svip_frames
    SET name = ?, svip_level = ?, asset_url = ?, primary_color = ?, glow_color = ?, animation_style = ?, sort_order = ?
    WHERE id = ?
  `);
  for (const fr of defaultFrames) {
    upsertFrame.run(...fr);
    syncSvipFrameRow.run(fr[1], fr[2], fr[3], fr[4], fr[5], fr[6], fr[7], fr[0]);
  }
  // Enforce strictly SVIP 1–7: remove legacy svip_frame_8 and clamp any legacy SVIP 8 users/entries to SVIP 7
  db.prepare("DELETE FROM svip_frames WHERE id = 'svip_frame_8'").run();
  db.prepare('DELETE FROM vip_entries WHERE vip_level > 7').run();
  db.prepare('UPDATE users SET svip_level = 7 WHERE svip_level > 7').run();
  db.prepare("UPDATE users SET selected_frame_id = 'svip_frame_7' WHERE selected_frame_id = 'svip_frame_8'").run();
  db.prepare("UPDATE users SET equipped_frame = 'svip_frame_7' WHERE equipped_frame = 'svip_frame_8'").run();
  db.prepare("UPDATE users SET selected_entry_id = 'svip:7' WHERE selected_entry_id = 'svip:8'").run();
  upsertFrame.run(
    'super_admin_frame',
    'Super Admin Royal',
    9,
    '/assets/frames/super_admin_royal_v3.gif?v=4',
    '#fbbf24',
    'rgba(251,191,36,0.92)',
    'royal_aura',
    99
  );
  // Ensure existing DB keeps super_admin_frame pointed at the new Super Admin Royal GIF asset (old frame removed)
  db.prepare(
    "UPDATE svip_frames SET asset_url = '/assets/frames/super_admin_royal_v3.gif?v=4', primary_color = '#fbbf24', glow_color = 'rgba(251,191,36,0.92)', svip_level = 9 WHERE id = 'super_admin_frame'"
  ).run();
  // Seed exclusive Official, CS Support, and Guide role frames (unlockable via role badge or Admin assignment)
  upsertFrame.run(
    'official_frame',
    'Official Royal Winged',
    10,
    '/assets/frames/official_royal.webp?v=3',
    '#fbbf24',
    'rgba(251,191,36,0.92)',
    'crown_glow',
    100
  );
  db.prepare(
    "UPDATE svip_frames SET name = 'Official Royal Winged', asset_url = '/assets/frames/official_royal.webp?v=3', svip_level = 10 WHERE id = 'official_frame'"
  ).run();
  upsertFrame.run(
    'cs_frame',
    'CS Support Shield',
    11,
    '/assets/frames/store_frame_4.webp',
    '#22d3ee',
    'rgba(34,211,238,0.88)',
    'neon_surge',
    101
  );
  upsertFrame.run(
    'guide_frame',
    'Official Guide Crest',
    12,
    '/assets/frames/store_frame_5.webp',
    '#10b981',
    'rgba(16,185,129,0.88)',
    'emerald_mist',
    102
  );
  upsertFrame.run(
    'coin_seller_frame',
    'Coin Seller Royal Winged',
    13,
    '/assets/frames/coin_seller_saller.webp?v=3',
    '#fbbf24',
    'rgba(244,114,182,0.92)',
    'crown_glow',
    103
  );
  db.prepare(
    "UPDATE svip_frames SET name = 'Coin Seller Royal Winged', asset_url = '/assets/frames/coin_seller_saller.webp?v=3', svip_level = 13 WHERE id = 'coin_seller_frame'"
  ).run();
  // Seed Christmas Event & First Recharge exclusive transparent frames
  upsertFrame.run(
    'frame_christmas_santa_stars',
    'Christmas Santa Stars',
    14,
    '/assets/frames/christmas_santa_stars.webp?v=1',
    '#ef4444',
    'rgba(239,68,68,0.88)',
    'crown_glow',
    104
  );
  upsertFrame.run(
    'frame_christmas_holly_wreath',
    'Christmas Holly Wreath',
    15,
    '/assets/frames/christmas_holly_wreath.webp?v=1',
    '#10b981',
    'rgba(16,185,129,0.88)',
    'emerald_mist',
    105
  );
  upsertFrame.run(
    'frame_first_recharge_royal',
    'First Recharge Royal',
    16,
    '/assets/frames/first_recharge_royal.webp?v=1',
    '#38bdf8',
    'rgba(56,189,248,0.88)',
    'diamond_spin',
    106
  );

  // Seed 7 SVIP 1 to SVIP 7 Room Entry slots
  const upsertVipEntry = db.prepare(`
    INSERT OR IGNORE INTO vip_entries (
      vip_level, entry_name, subtitle, image_url, video_url, sound_url, duration, sound_volume, enabled
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  const clearVipEntryRow = db.prepare(`
    UPDATE vip_entries
    SET entry_name = ?,
        subtitle = ?,
        image_url = CASE WHEN image_url LIKE '/uploads/vip_entries/%' THEN image_url ELSE '' END,
        video_url = CASE WHEN video_url LIKE '/uploads/vip_entries/%' THEN video_url ELSE '' END,
        sound_url = CASE WHEN sound_url LIKE '/uploads/vip_entries/%' THEN sound_url ELSE '' END,
        duration = ?,
        sound_volume = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE vip_level = ?
  `);
  const svipSlotsCleared = db
    .prepare("SELECT value FROM app_settings WHERE key = 'svip_entry_slots_blank_v2'")
    .get();
  for (const item of VIP_ENTRY_DEFAULTS) {
    upsertVipEntry.run(
      item.vipLevel,
      item.entryName,
      item.subtitle,
      item.imageUrl,
      item.videoUrl,
      item.soundUrl,
      item.duration,
      item.soundVolume
    );
    if (!svipSlotsCleared) {
      clearVipEntryRow.run(
        item.entryName,
        item.subtitle,
        item.duration,
        item.soundVolume,
        item.vipLevel
      );
    }
    // Never auto-clear admin-uploaded VIP entries on restart; persisted media is rehydrated above.
  }
  if (!svipSlotsCleared) {
    db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('svip_entry_slots_blank_v2', '1')").run();
  }
  // Align default Room Entry names from "VIP X ..." to "SVIP X ..."
  db.prepare(`
    UPDATE vip_entries
    SET entry_name = 'SVIP ' || substr(entry_name, 5)
    WHERE entry_name LIKE 'VIP %'
  `).run();
  // One-time safeguard to restore SVIP 1 entry if it was inadvertently disabled in older snapshots
  const vip1Restored = db.prepare("SELECT value FROM app_settings WHERE key = 'vip1_entry_restored_v1'").get();
  if (!vip1Restored) {
    db.prepare('UPDATE vip_entries SET enabled = 1 WHERE vip_level = 1').run();
    db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('vip1_entry_restored_v1', '1')").run();
  }

  // Ensure existing SVIP users who haven't manually removed a frame get their matching SVIP 1–7 frame equipped
  db.prepare(`
    UPDATE users
    SET selected_frame_id = CASE
          WHEN svip_level >= 7 THEN 'svip_frame_7'
          ELSE 'svip_frame_' || svip_level
        END,
        equipped_frame = CASE
          WHEN svip_level >= 7 THEN 'svip_frame_7'
          ELSE 'svip_frame_' || svip_level
        END,
        frame_status = 'equipped',
        frame_equipped = 1
    WHERE svip_level >= 1
      AND (frame_status IS NULL OR frame_status = '' OR frame_status = 'none')
      AND (selected_frame_id IS NULL OR selected_frame_id = '')
  `).run();

  // Seed default configurable app_settings without overwriting existing admin choices
  const seedSetting = db.prepare('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)');
  seedSetting.run('daily_checkin_min', '50000');
  seedSetting.run('daily_checkin_max', '130000');
  seedSetting.run('level_curve_base', '1000');
  seedSetting.run('level_max_cap', '150');
  const envAdminEmailRaw = String(process.env.ADMIN_PANEL_EMAIL || '').trim().toLowerCase();
  const resolvedAdminEmail =
    envAdminEmailRaw.includes('@') && envAdminEmailRaw !== 'officialmeharg@gmail.com'
      ? envAdminEmailRaw
      : 'rumistarofficial2000@gmail.com';
  const envAdminCodeRaw = String(process.env.ADMIN_PANEL_CODE || '').trim();
  const resolvedAdminCode =
    envAdminCodeRaw.length >= 6 && envAdminCodeRaw !== 'Alig00015' ? envAdminCodeRaw : 'Alig0014';

  seedSetting.run('admin_panel_email', resolvedAdminEmail);
  seedSetting.run('admin_panel_code_hash', bcrypt.hashSync(resolvedAdminCode, 10));
  seedSetting.run('addman_panel_code_hash', bcrypt.hashSync(process.env.ADDMAN_PANEL_CODE || 'Addman0014', 10));

  // One-time migration: update Admin/Addman Panel Gmail & code to rumistarofficial2000@gmail.com / Alig0014
  const currentStoredEmailRow = db
    .prepare("SELECT value FROM app_settings WHERE key = 'admin_panel_email'")
    .get() as { value: string } | undefined;
  const currentStoredEmail = String(currentStoredEmailRow?.value || '').trim().toLowerCase();
  const migratedAdminCredsV3 = db
    .prepare("SELECT value FROM app_settings WHERE key = 'admin_creds_migrated_rumistarofficial_v3'")
    .get() as { value: string } | undefined;
  if (
    !migratedAdminCredsV3 ||
    !currentStoredEmail.includes('@') ||
    currentStoredEmail === 'officialmeharg@gmail.com'
  ) {
    const upsertSetting = db.prepare(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    upsertSetting.run('admin_panel_email', resolvedAdminEmail);
    upsertSetting.run('admin_panel_code_hash', bcrypt.hashSync(resolvedAdminCode, 10));
    upsertSetting.run('admin_creds_migrated_rumistarofficial_v3', '1');
  }

  // Non-destructively ensure the core Master Event Home Banners exist (including Christmas Event at top!)
  const seedBanner = db.prepare(`
    INSERT OR IGNORE INTO home_banners (id, image_url, is_active, display_order, title, description, banner_type, target_view, status)
    VALUES (?, ?, 1, ?, ?, ?, ?, ?, 'published')
  `);
  seedBanner.run(
    'bnr_christmas_event',
    '/assets/banners/christmas_event_banner.jpg?v=2',
    0,
    'CHRISTMAS MUBARAK EVENT',
    'Send Christmas Mubarak Santa (10M) & Christmas Gift Box (3M) — Top rewards auto-credited Sunday 12:00 AM!',
    'christmas_event',
    'christmas_event'
  );
  db.prepare(
    "UPDATE home_banners SET image_url = '/assets/banners/christmas_event_banner.jpg?v=2', title = 'CHRISTMAS MUBARAK EVENT', description = 'Send Christmas Mubarak Santa (10M) & Christmas Gift Box (3M) — Top rewards auto-credited Sunday 12:00 AM!', banner_type = 'christmas_event', target_view = 'christmas_event', is_active = 1, status = 'published' WHERE id = 'bnr_christmas_event'"
  ).run();
  seedBanner.run(
    'bnr_weekly_star',
    '/src/assets/images/weekly_star_banner_1796723881484.jpg',
    1,
    'WEEKLY STAR',
    'Top 1: 20M Coins · Top 2: 10M Coins · Top 3: 5M Coins + Exclusive Frames, Entry Effects, Themes & Chat Bubbles',
    'weekly_star',
    'weekly_star'
  );
  seedBanner.run(
    'bnr_recharge_event',
    '/src/assets/images/recharge_event_banner_1796723881128.jpg',
    2,
    'RECHARGE EVENT',
    'Cumulative verified coin recharge tiers from 40M to 500M Coins + Exclusive 30-Day Custom Gift Privilege',
    'recharge_event',
    'recharge_event'
  );
  seedBanner.run(
    'bnr_room_target',
    '/src/assets/images/room_target_banner_1796723881825.jpg',
    3,
    'ROOM SPORT TARGET',
    'Weekly 18-Level Room Visitors & Coins Target Table with Owner & Partner Coin Rewards',
    'room_target',
    'room_target'
  );

  // Repair legacy missing banner URLs non-destructively (only if they match the missing attachment paths)
  const repairBannerUrl = db.prepare('UPDATE home_banners SET image_url = ? WHERE image_url = ?');
  repairBannerUrl.run('/src/assets/images/weekly_star_banner_1796723881484.jpg', '/assets/aistudio/weekly_star_top_cd4dec72.png');
  repairBannerUrl.run('/src/assets/images/recharge_event_banner_1796723881128.jpg', '/assets/aistudio/recharge_event_bottom_39112428.png');
  repairBannerUrl.run('/src/assets/images/room_target_banner_1796723881825.jpg', '/assets/aistudio/file_000000006e408211bcf22b0b4c05c125_b9edc9b2.webp');

  // Non-destructively ensure all built-in event/profile visuals exist in Asset Library
  const insAsset = db.prepare(`
    INSERT OR IGNORE INTO app_assets (id, category, name, url, thumbnail_url, metadata_json, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `);
  insAsset.run('asset_frame_gold', 'profile_frame', 'Lightning Dragon SVIP 7 Frame', '/assets/frames/svip_7_dragon.webp?v=4', '/assets/frames/svip_7_dragon.webp?v=4', JSON.stringify({ rarity: 'legendary' }));
  db.prepare(
    "UPDATE app_assets SET name = 'Lightning Dragon SVIP 7 Frame', url = '/assets/frames/svip_7_dragon.webp?v=4', thumbnail_url = '/assets/frames/svip_7_dragon.webp?v=4' WHERE id = 'asset_frame_gold'"
  ).run();
  insAsset.run('asset_frame_event_leader', 'profile_frame', 'Event Leader #1 Frame', '/assets/frames/event_leader_top1.webp?v=3', '/assets/frames/event_leader_top1.webp?v=3', JSON.stringify({ rarity: 'legendary', event: 'weekly_star_top1' }));
  db.prepare(
    "UPDATE app_assets SET name = 'Event Leader #1 Frame', url = '/assets/frames/event_leader_top1.webp?v=3', thumbnail_url = '/assets/frames/event_leader_top1.webp?v=3' WHERE id = 'asset_frame_event_leader'"
  ).run();
  insAsset.run('asset_frame_emerald', 'profile_frame', 'Ice Wolf SVIP 5 Frame', '/assets/frames/svip_5_wolf.webp?v=4', '/assets/frames/svip_5_wolf.webp?v=4', JSON.stringify({ rarity: 'epic' }));
  db.prepare(
    "UPDATE app_assets SET name = 'Ice Wolf SVIP 5 Frame', url = '/assets/frames/svip_5_wolf.webp?v=4', thumbnail_url = '/assets/frames/svip_5_wolf.webp?v=4' WHERE id = 'asset_frame_emerald'"
  ).run();
  insAsset.run('asset_frame_ruby', 'profile_frame', 'Emerald Lion SVIP 4 Frame', '/assets/frames/svip_4_lion.webp?v=4', '/assets/frames/svip_4_lion.webp?v=4', JSON.stringify({ rarity: 'rare' }));
  db.prepare(
    "UPDATE app_assets SET name = 'Emerald Lion SVIP 4 Frame', url = '/assets/frames/svip_4_lion.webp?v=4', thumbnail_url = '/assets/frames/svip_4_lion.webp?v=4' WHERE id = 'asset_frame_ruby'"
  ).run();
  insAsset.run('asset_frame_diamond', 'profile_frame', 'Sapphire Eagle SVIP 2 Frame', '/assets/frames/svip_2_eagle.webp?v=4', '/assets/frames/svip_2_eagle.webp?v=4', JSON.stringify({ rarity: 'rare' }));
  db.prepare(
    "UPDATE app_assets SET name = 'Sapphire Eagle SVIP 2 Frame', url = '/assets/frames/svip_2_eagle.webp?v=4', thumbnail_url = '/assets/frames/svip_2_eagle.webp?v=4' WHERE id = 'asset_frame_diamond'"
  ).run();
  insAsset.run('asset_frame_official', 'profile_frame', 'Official Royal Winged Frame', '/assets/frames/official_royal.webp?v=3', '/assets/frames/official_royal.webp?v=3', JSON.stringify({ rarity: 'official' }));
  db.prepare(
    "UPDATE app_assets SET name = 'Official Royal Winged Frame', url = '/assets/frames/official_royal.webp?v=3', thumbnail_url = '/assets/frames/official_royal.webp?v=3' WHERE id = 'asset_frame_official'"
  ).run();
  insAsset.run('asset_frame_super_admin', 'profile_frame', 'Super Admin Royal Frame', '/assets/frames/super_admin_royal_v3.gif?v=4', '/assets/frames/super_admin_royal_v3.gif?v=4', JSON.stringify({ rarity: 'super_admin' }));
  db.prepare(
    "UPDATE app_assets SET name = 'Super Admin Royal Frame', url = '/assets/frames/super_admin_royal_v3.gif?v=4', thumbnail_url = '/assets/frames/super_admin_royal_v3.gif?v=4' WHERE id = 'asset_frame_super_admin'"
  ).run();
  insAsset.run('asset_frame_coin_seller', 'profile_frame', 'Coin Seller Royal Winged Frame', '/assets/frames/coin_seller_saller.webp?v=3', '/assets/frames/coin_seller_saller.webp?v=3', JSON.stringify({ rarity: 'seller' }));
  db.prepare(
    "UPDATE app_assets SET name = 'Coin Seller Royal Winged Frame', url = '/assets/frames/coin_seller_saller.webp?v=3', thumbnail_url = '/assets/frames/coin_seller_saller.webp?v=3' WHERE id = 'asset_frame_coin_seller'"
  ).run();
  insAsset.run('asset_frame_christmas_santa_stars', 'profile_frame', 'Christmas Santa Stars Frame', '/assets/frames/christmas_santa_stars.webp?v=1', '/assets/frames/christmas_santa_stars.webp?v=1', JSON.stringify({ rarity: 'legendary', event: 'christmas_event' }));
  insAsset.run('asset_frame_christmas_holly_wreath', 'profile_frame', 'Christmas Holly Wreath Frame', '/assets/frames/christmas_holly_wreath.webp?v=1', '/assets/frames/christmas_holly_wreath.webp?v=1', JSON.stringify({ rarity: 'epic', event: 'christmas_event' }));
  insAsset.run('asset_frame_first_recharge_royal', 'profile_frame', 'First Recharge Royal Frame', '/assets/frames/first_recharge_royal.webp?v=1', '/assets/frames/first_recharge_royal.webp?v=1', JSON.stringify({ rarity: 'rare', event: 'recharge_event' }));
  insAsset.run('asset_frame_cs', 'profile_frame', 'CS Support Shield Frame', '/assets/frames/store_frame_4.webp', '/assets/frames/store_frame_4.webp', JSON.stringify({ rarity: 'cs' }));
  insAsset.run('asset_frame_guide', 'profile_frame', 'Official Guide Crest Frame', '/assets/frames/store_frame_5.webp', '/assets/frames/store_frame_5.webp', JSON.stringify({ rarity: 'guide' }));
  insAsset.run('asset_entry_dragon', 'entry_effect', 'Sovereign Throne Entry', '/assets/vip-entries/vip_7_throne.webm', '/assets/vip-entries/vip_7_throne.webp', JSON.stringify({ duration: 5.5 }));
  insAsset.run('asset_entry_crown', 'entry_effect', 'Imperial Phoenix Entry', '/assets/vip-entries/vip_6_helicopter.webm', '/assets/vip-entries/vip_6_helicopter.webp', JSON.stringify({ duration: 5.0 }));
  insAsset.run('asset_theme_christmas_royal', 'profile_theme', 'Christmas Royal Palace Theme', '/assets/themes/christmas_royal_theme.webp?v=1', '/assets/themes/christmas_royal_theme.webp?v=1', JSON.stringify({ accent: '#ef4444', event: 'christmas_event' }));
  db.prepare(
    "UPDATE app_assets SET name = 'Christmas Royal Palace Theme', url = '/assets/themes/christmas_royal_theme.webp?v=1', thumbnail_url = '/assets/themes/christmas_royal_theme.webp?v=1' WHERE id = 'asset_theme_christmas_royal'"
  ).run();
  insAsset.run('asset_theme_sovereign', 'profile_theme', 'Sovereign Gold Profile Theme', '/src/assets/images/room_royal_party_1794591434464.jpg', '/src/assets/images/room_royal_party_1794591434464.jpg', JSON.stringify({ accent: '#fbbf24' }));
  insAsset.run('asset_theme_celestial', 'profile_theme', 'Celestial Aurora Theme', '/src/assets/images/bg_neon_cyber_stage_1794908133509.jpg', '/src/assets/images/bg_neon_cyber_stage_1794908133509.jpg', JSON.stringify({ accent: '#38bdf8' }));
  insAsset.run('asset_bubble_gold', 'chat_bubble', 'Golden Crown Chat Bubble', '/src/assets/images/weekly_star_banner_1796723881484.jpg', '/src/assets/images/weekly_star_banner_1796723881484.jpg', JSON.stringify({ gradient: 'from-amber-400 via-yellow-500 to-orange-500' }));
  insAsset.run('asset_bubble_neon', 'chat_bubble', 'Cyber Sapphire Chat Bubble', '/src/assets/images/recharge_event_banner_1796723881128.jpg', '/src/assets/images/recharge_event_banner_1796723881128.jpg', JSON.stringify({ gradient: 'from-cyan-500 to-indigo-600' }));
  insAsset.run('asset_banner_christmas', 'event_banner', 'Christmas Mubarak Event Banner', '/assets/banners/christmas_event_banner.jpg?v=2', '/assets/banners/christmas_event_banner.jpg?v=2', '{}');
  db.prepare(
    "UPDATE app_assets SET name = 'Christmas Mubarak Event Banner', url = '/assets/banners/christmas_event_banner.jpg?v=2', thumbnail_url = '/assets/banners/christmas_event_banner.jpg?v=2' WHERE id = 'asset_banner_christmas'"
  ).run();
  insAsset.run('asset_banner_weekly', 'event_banner', 'Weekly Star 20M/10M/5M Banner', '/src/assets/images/weekly_star_banner_1796723881484.jpg', '/src/assets/images/weekly_star_banner_1796723881484.jpg', '{}');
  insAsset.run('asset_banner_recharge', 'event_banner', 'Recharge Event Banner', '/src/assets/images/recharge_event_banner_1796723881128.jpg', '/src/assets/images/recharge_event_banner_1796723881128.jpg', '{}');
  insAsset.run('asset_banner_target', 'event_banner', 'Room Sport Target Banner', '/src/assets/images/room_target_banner_1796723881825.jpg', '/src/assets/images/room_target_banner_1796723881825.jpg', '{}');

  // Ensure Weekly Star (Top Sender Event) Rank #1 reward uses the animated Event Leader Frame in live DB
  try {
    const wsRow = db
      .prepare("SELECT published_json, draft_json FROM event_configs WHERE key = 'weekly_star'")
      .get() as { published_json?: string; draft_json?: string } | undefined;
    if (wsRow?.published_json) {
      const patchWeeklyRank1 = (rawJson: string): string => {
        if (!rawJson || !rawJson.trim()) return rawJson;
        const cfg = JSON.parse(rawJson) as { tiers?: Array<Record<string, unknown>> };
        if (Array.isArray(cfg?.tiers)) {
          let changed = false;
          for (const t of cfg.tiers) {
            if (Number(t.rank) === 1 && t.frameAssetId !== 'asset_frame_event_leader') {
              t.frameAssetId = 'asset_frame_event_leader';
              t.frameName = 'Event Leader Frame';
              t.frameEnabled = true;
              changed = true;
            }
          }
          if (changed) return JSON.stringify(cfg);
        }
        return rawJson;
      };
      const nextPub = patchWeeklyRank1(wsRow.published_json);
      const nextDraft = wsRow.draft_json ? patchWeeklyRank1(wsRow.draft_json) : '';
      if (nextPub !== wsRow.published_json || nextDraft !== (wsRow.draft_json || '')) {
        db.prepare("UPDATE event_configs SET published_json = ?, draft_json = ? WHERE key = 'weekly_star'").run(
          nextPub,
          nextDraft
        );
      }
    }
  } catch {
    // non-fatal
  }

  // Repair legacy missing app_assets URLs non-destructively
  const repairAssetUrl = db.prepare('UPDATE app_assets SET url = ? WHERE url = ?');
  const repairAssetThumb = db.prepare('UPDATE app_assets SET thumbnail_url = ? WHERE thumbnail_url = ?');
  const assetReplacements: Array<[string, string]> = [
    ['/assets/frames/svip_8.webp', '/assets/frames/svip_7_dragon.webp?v=3'],
    ['/assets/frames/svip_7.webp', '/assets/frames/svip_7_dragon.webp?v=3'],
    ['/assets/frames/svip_6.webp', '/assets/frames/svip_6_phoenix.webp?v=3'],
    ['/assets/frames/svip_5.webp', '/assets/frames/svip_5_wolf.webp?v=3'],
    ['/assets/frames/svip_4.webp', '/assets/frames/svip_4_lion.webp?v=3'],
    ['/assets/frames/svip_3.webp', '/assets/frames/svip_3_tiger.webp?v=3'],
    ['/assets/frames/svip_2.webp', '/assets/frames/svip_2_eagle.webp?v=3'],
    ['/assets/frames/svip_1.webp', '/assets/frames/svip_1_horse.webp?v=3'],
    ['/assets/frames/super_admin.webp', '/assets/frames/super_admin_royal_v3.gif?v=4'],
    ['/assets/frames/super_admin_royal.webp', '/assets/frames/super_admin_royal_v3.gif?v=4'],
    ['/assets/frames/super_admin_royal.webp?v=2', '/assets/frames/super_admin_royal_v3.gif?v=4'],
    ['/assets/frames/coin_seller_royal.webp', '/assets/frames/coin_seller_saller.webp?v=2'],
    ['/assets/aistudio/SVIP_7_frame_royal.png', '/assets/frames/svip_7_dragon.webp?v=3'],
    ['/assets/aistudio/SVIP_7_frame_royal.png?v=2', '/assets/frames/svip_7_dragon.webp?v=3'],
    ['/assets/aistudio/SVIP_6_frame_royal.png', '/assets/frames/svip_6_phoenix.webp?v=3'],
    ['/assets/aistudio/SVIP_6_frame_royal.png?v=2', '/assets/frames/svip_6_phoenix.webp?v=3'],
    ['/assets/aistudio/SVIP_5_frame_royal.png', '/assets/frames/svip_5_wolf.webp?v=3'],
    ['/assets/aistudio/SVIP_5_frame_royal.png?v=2', '/assets/frames/svip_5_wolf.webp?v=3'],
    ['/assets/aistudio/SVIP_4_frame_royal.png', '/assets/frames/svip_4_lion.webp?v=3'],
    ['/assets/aistudio/SVIP_4_frame_royal.png?v=2', '/assets/frames/svip_4_lion.webp?v=3'],
    ['/assets/aistudio/SVIP_3_frame_royal.png', '/assets/frames/svip_3_tiger.webp?v=3'],
    ['/assets/aistudio/SVIP_3_frame_royal.png?v=2', '/assets/frames/svip_3_tiger.webp?v=3'],
    ['/assets/aistudio/SVIP_2_frame_royal.png', '/assets/frames/svip_2_eagle.webp?v=3'],
    ['/assets/aistudio/SVIP_2_frame_royal.png?v=2', '/assets/frames/svip_2_eagle.webp?v=3'],
    ['/assets/aistudio/SVIP_1_frame_royal.png', '/assets/frames/svip_1_horse.webp?v=3'],
    ['/assets/aistudio/SVIP_1_frame_royal.png?v=2', '/assets/frames/svip_1_horse.webp?v=3'],
    ['/assets/aistudio/SVIP_7_frame_65af019c.png', '/assets/frames/svip_7_dragon.webp?v=3'],
    ['/assets/aistudio/SVIP_6_frame_2086c393.png', '/assets/frames/svip_6_phoenix.webp?v=3'],
    ['/assets/aistudio/SVIP_5_frame_2c298fbc.png', '/assets/frames/svip_5_wolf.webp?v=3'],
    ['/assets/aistudio/SVIP_4_frame_78171458.png', '/assets/frames/svip_4_lion.webp?v=3'],
    ['/assets/aistudio/SVIP_3_frame_fdafba5c.png', '/assets/frames/svip_3_tiger.webp?v=3'],
    ['/assets/aistudio/SVIP_2_frame_c9c9cc7f.png', '/assets/frames/svip_2_eagle.webp?v=3'],
    ['/assets/aistudio/SVIP_1_frame_e874e5a1.png', '/assets/frames/svip_1_horse.webp?v=3'],
    ['/assets/vip_entries/svip_8_entry.webm', '/assets/vip-entries/vip_7_throne.webm'],
    ['/assets/vip_entries/svip_8_poster.webp', '/assets/vip-entries/vip_7_throne.webp'],
    ['/assets/vip-entries/svip_8_palace.webm', '/assets/vip-entries/vip_7_throne.webm'],
    ['/assets/vip-entries/svip_8_palace.webp', '/assets/vip-entries/vip_7_throne.webp'],
    ['/assets/vip_entries/svip_6_entry.webm', '/assets/vip-entries/vip_6_helicopter.webm'],
    ['/assets/vip_entries/svip_6_poster.webp', '/assets/vip-entries/vip_6_helicopter.webp'],
    ['/assets/rooms/theme_vip_lounge.webp', '/src/assets/images/room_royal_party_1794591434464.jpg'],
    ['/assets/rooms/theme_neon_club.webp', '/src/assets/images/bg_neon_cyber_stage_1794908133509.jpg'],
    ['/assets/aistudio/weekly_star_top_cd4dec72.png', '/src/assets/images/weekly_star_banner_1796723881484.jpg'],
    ['/assets/aistudio/recharge_event_bottom_39112428.png', '/src/assets/images/recharge_event_banner_1796723881128.jpg'],
    ['/assets/aistudio/file_000000006e408211bcf22b0b4c05c125_b9edc9b2.webp', '/src/assets/images/room_target_banner_1796723881825.jpg'],
  ];
  for (const [broken, valid] of assetReplacements) {
    repairAssetUrl.run(valid, broken);
    repairAssetThumb.run(valid, broken);
  }

  // Repair any profile_frame app_assets pointing to missing /uploads/ files and sync custom profile frames into svip_frames
  db.prepare(
    "UPDATE app_assets SET url = '/assets/frames/custom_svip_frame.png', thumbnail_url = '/assets/frames/custom_svip_frame.png' WHERE id = 'asset_1796725178618_4046c3' AND url IN ('/assets/frames/store_frame_1.webp', '/uploads/app_assets/profile_frame_1796725178618_fb3f3b76.png')"
  ).run();
  db.prepare(
    "UPDATE svip_frames SET asset_url = '/assets/frames/custom_svip_frame.png' WHERE id = 'asset_1796725178618_4046c3' AND asset_url = '/assets/frames/store_frame_1.webp'"
  ).run();
  const profileFrameAssets = db
    .prepare("SELECT id, name, url, is_active FROM app_assets WHERE category = 'profile_frame'")
    .all() as Array<{ id: string; name: string; url: string; is_active: number }>;
  for (const pf of profileFrameAssets) {
    let validUrl = String(pf.url || '');
    if (validUrl.startsWith('/uploads/')) {
      const diskPath = path.resolve(process.cwd(), validUrl.replace(/^\/+/, ''));
      if (!fs.existsSync(diskPath)) {
        validUrl = '/assets/frames/custom_svip_frame.png';
        db.prepare('UPDATE app_assets SET url = ?, thumbnail_url = ? WHERE id = ?').run(validUrl, validUrl, pf.id);
      }
    }
    if (!pf.id.startsWith('asset_frame_') && pf.is_active === 1 && validUrl) {
      upsertFrame.run(
        pf.id,
        String(pf.name || 'Custom SVIP Frame').slice(0, 48),
        1,
        validUrl,
        '#fbbf24',
        'rgba(251,191,36,0.82)',
        'crown_glow',
        50
      );
    }
  }
}

function seedInitialData() {
  // No demo users seeded — all real users register fresh on RUMI STAR and are saved permanently.

  // Gifts Catalog
  const insertGift = db.prepare(`
    INSERT INTO gifts_catalog (id, name, icon, coin_price, diamond_reward, exp_reward, animation_type, category)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertGift.run('g_rose', 'Red Rose', '🌹', 100, 50, 100, 'burst', 'Gifts');
  insertGift.run('g_love', 'Love Heart', '💜', 250, 125, 250, 'burst', 'Couple');
  insertGift.run('g_heart', 'Crystal Heart', '💖', 500, 250, 500, 'burst', 'Couple');
  insertGift.run('g_crown', 'Royal Crown', '👑', 1000, 500, 1000, 'burst', 'Gifts');
  insertGift.run('g_car', 'Malik Hypercar', '🏎️', 2500, 1250, 2500, 'ride', 'Gifts');
  insertGift.run('g_moto', 'Neon Moto', '🏍️', 4000, 2000, 4000, 'ride', 'Friend');
  insertGift.run('g_yacht', 'Royal Yacht', '🛥️', 7500, 3750, 7500, 'ride', 'SVIP');
  insertGift.run('g_castle', 'Royal Castle', '🏰', 12000, 6000, 12000, 'firework', 'CP');
  insertGift.run('g_rocket', 'Star Rocket', '🚀', 25000, 12500, 25000, 'launch', 'Lucky');
  insertGift.run('g_diamond', 'Galaxy Gem', '💎', 35000, 17500, 35000, 'firework', 'Couple');
  insertGift.run('g_galaxy', 'Galaxy Crown', '🌌', 50000, 25000, 50000, 'firework', 'SVIP');

  seedExtendedCatalogs();

  // VIP Packages
  const insertVip = db.prepare(`
    INSERT INTO vip_packages (id, tier_level, name, diamond_price, duration_days, perks, badge_color)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertVip.run('vip_1', 3, 'VIP Bronze Knight', 500, 30, 'Bronze badge, priority chat frame, +10% check-in bonus', 'from-amber-600 to-orange-700');
  insertVip.run('vip_2', 7, 'VIP Silver Noble', 1500, 30, 'Silver crest, custom room welcome, animated badge', 'from-slate-300 to-slate-500');
  insertVip.run('vip_3', 12, 'VIP Royal Gold', 4000, 30, 'Golden nameplate, kick immunity from mods, hypercar entry', 'from-amber-400 to-yellow-600');
  insertVip.run('vip_4', 20, 'HA Supreme VIP 20', 10000, 30, 'Supreme crown, global entry spotlight, priority room ranking', 'from-fuchsia-500 via-rose-500 to-amber-400');

  // Coin Packages ($1 = PKR 280 = 4,000,000 Coins rate)
  const insertPack = db.prepare(`
    INSERT OR IGNORE INTO coin_packages (id, name, coins_amount, price_usd, price_pkr) VALUES (?, ?, ?, ?, ?)
  `);
  insertPack.run('pack_starter', 'Starter 2M Pouch', 2000000, 0.50, 140);
  insertPack.run('pack_party', 'Standard 4M Chest ($1)', 4000000, 1.00, 280);
  insertPack.run('pack_royal', 'Royal 10M Vault', 10000000, 2.50, 700);
  insertPack.run('pack_king', 'Sovereign 20M Pack', 20000000, 5.00, 1400);
  insertPack.run('pack_10usd', 'Emperor 40M Chest ($10)', 40000000, 10.00, 2800);
  insertPack.run('pack_svip_2m', 'SVIP 50M Supreme', 50000000, 12.50, 3500);
  insertPack.run('pack_100usd', 'Galaxy 400M Vault ($100)', 400000000, 100.00, 28000);
}

export function ensureUserTasks(userId: string) {
  const seedTasks = db.prepare(`
    INSERT OR IGNORE INTO user_tasks (user_id, task_key, progress, target, reward_coins, reward_exp, claimed)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `);
  seedTasks.run(userId, 'join_room', 0, 1, 2500, 0);
  seedTasks.run(userId, 'send_gift', 0, 1, 5000, 0);
  seedTasks.run(userId, 'send_message', 0, 3, 3000, 0);
  seedTasks.run(userId, 'follow_creator', 0, 1, 2000, 0);
  seedTasks.run(userId, 'room_invite_1', 0, 1, 6000, 0);
  seedTasks.run(userId, 'room_invite_10', 0, 10, 30000, 0);
  seedTasks.run(userId, 'room_invite_3_new', 0, 3, 45000, 0);
}

export function incrementUserTask(userId: string, taskKey: string, delta = 1) {
  ensureUserTasks(userId);
  db.prepare(`
    UPDATE user_tasks
    SET progress = MIN(target, progress + ?)
    WHERE user_id = ? AND task_key = ?
  `).run(delta, userId, taskKey);
}

export function calculateUserLevel(exp: number): number {
  return calculateUserLevelFromExp(exp);
}

export function getAppSetting(key: string, fallback: string): string {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? String(row.value) : fallback;
}

export function setAppSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP'
  ).run(key, String(value));
}
