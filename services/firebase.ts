import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithCredential,
  setPersistence,
  browserLocalPersistence,
  signOut,
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  collection,
  query,
  where,
  limit,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import firebaseConfig from '../firebase-applet-config.json';
import type { UserProfile } from '../types';

export const firebaseApp = initializeApp(firebaseConfig);
export const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(firebaseApp);

// Keep users signed in across app restarts in mobile Chrome, TWA, and WebView APKs
setPersistence(auth, browserLocalPersistence).catch(() => undefined);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const GLOBAL_FRESH_RESET_EPOCH_MS = 1798363080000;

const ADMIN_EMAILS = new Set([
  'officialmeharg@gmail.com',
  'rumistarofficial2000@gmail.com',
]);

export function isFirebaseAdminUser(): boolean {
  const u = auth.currentUser;
  if (!u || !u.emailVerified || !u.email) return false;
  return ADMIN_EMAILS.has(u.email.trim().toLowerCase());
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    // Skip logging for other errors (e.g. default-deny permission error on test/connection), as this is simply a connectivity check.
  }
}
void testConnection();

export function isEmbeddedAndroidWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua) && (/; wv\)/i.test(ua) || /\bVersion\/\d+\.\d+\s+Chrome\//i.test(ua));
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface CloudUserAccountSnapshot {
  uid: string;
  uniqueUid: string;
  email: string;
  username: string;
  avatarUrl: string;
  bio: string;
  country: string;
  language: string;
  gender: 'Male' | 'Female' | 'Other';
  age: number;
  coins: number;
  demoPoints: number;
  diamonds: number;
  userLevel: number;
  exp: number;
  vipLevel: number;
  svipLevel: number;
  svipPoints: number;
  popularity: number;
  totalGiftSent?: number;
  cpPartnerFirebaseUid?: string;
  cpPartnerUniqueUid?: string;
  cpLevel?: number;
  cpExp?: number;
  cpRingId?: string;
  streakDays: number;
  lastCheckinDate: string;
  equippedFrame: string;
  selectedFrameId: string;
  frameEquipped: boolean;
  equippedVehicle: string;
  selectedEntryId: string;
  nameColor: string;
  equippedProfileTheme?: string;
  customUid: string;
  customUidExpiresAt: number;
  familyId: string;
  ownedItemIds: string[];
  superAdminBadge: boolean;
  coinSellerBadge: boolean;
  sellerCoins: number;
  sellerAssignedTotal: number;
  sellerWhatsapp: string;
  sellerOrders3d: number;
  sellerFrozen: boolean;
  sellerHideBalance: boolean;
  officialBadgeUntil: number;
  csBadgeUntil: number;
  guideBadgeUntil: number;
  adminSyncAt: number;
  role: 'user' | 'admin';
  updatedAtMs?: number;
}

export interface CloudRoomSnapshot {
  roomId: string;
  ownerFirebaseUid: string;
  ownerUniqueUid: string;
  title: string;
  announcement: string;
  category: string;
  country: string;
  language: string;
  themeId: string;
  coverUrl: string;
  roomFrameId: string;
  maxSeats: number;
  chatPermission: 'anyone' | 'seated';
  micPermission: 'anyone' | 'invite';
  giftPermission: 'anyone' | 'seated' | 'off';
  entryEffectsEnabled: boolean;
  superMic: boolean;
  gameEnabled: boolean;
  gameType: 'wheel' | 'crash' | 'slots';
  gameRoundSeconds: number;
  tags: string[];
  isActive: boolean;
  totalGiftCoins?: number;
  updatedAtMs?: number;
}

interface AuthoritativeAdminFields {
  superAdminBadge: boolean;
  coinSellerBadge: boolean;
  sellerCoins: number;
  sellerAssignedTotal: number;
  sellerOrders3d: number;
  sellerFrozen: boolean;
  officialBadgeUntil: number;
  csBadgeUntil: number;
  guideBadgeUntil: number;
  adminSyncAt: number;
  role: 'user' | 'admin';
}

interface ExistingCloudUserMeta {
  uid: string;
  uniqueUid: string;
  role: 'user' | 'admin' | '';
  createdAt: unknown;
  needsCleanReplace: boolean;
}

const VALID_USER_DOC_KEYS = new Set<string>([
  'uid', 'uniqueUid', 'email', 'username', 'avatarUrl', 'bio',
  'country', 'language', 'gender', 'age', 'coins', 'demoPoints',
  'diamonds', 'userLevel', 'exp', 'vipLevel', 'svipLevel',
  'svipPoints', 'popularity', 'totalGiftSent', 'cpPartnerFirebaseUid',
  'cpPartnerUniqueUid', 'cpLevel', 'cpExp', 'cpRingId',
  'streakDays', 'lastCheckinDate',
  'equippedFrame', 'selectedFrameId', 'frameEquipped', 'equippedVehicle',
  'selectedEntryId', 'nameColor', 'equippedProfileTheme', 'customUid', 'customUidExpiresAt',
  'familyId', 'ownedItemIds', 'superAdminBadge', 'coinSellerBadge',
  'sellerCoins', 'sellerAssignedTotal', 'sellerWhatsapp', 'sellerOrders3d',
  'sellerFrozen', 'sellerHideBalance', 'officialBadgeUntil', 'csBadgeUntil',
  'guideBadgeUntil', 'adminSyncAt', 'role', 'createdAt', 'updatedAt',
]);

const OPTIONAL_USER_DOC_KEYS = new Set<string>([
  'equippedProfileTheme',
  'totalGiftSent',
  'cpPartnerFirebaseUid',
  'cpPartnerUniqueUid',
  'cpLevel',
  'cpExp',
  'cpRingId',
]);

function isFirestoreTimestampValue(val: unknown): boolean {
  return Boolean(val && typeof (val as { toMillis?: unknown }).toMillis === 'function');
}

function inspectExistingUserDocMeta(
  firebaseUid: string,
  rawData: Record<string, unknown> | null | undefined
): ExistingCloudUserMeta {
  const data = rawData || {};
  const keys = Object.keys(data);
  const hasExtraKey = keys.some((k) => !VALID_USER_DOC_KEYS.has(k));
  const missingRequiredKey = Array.from(VALID_USER_DOC_KEYS).some(
    (k) => !OPTIONAL_USER_DOC_KEYS.has(k) && !(k in data)
  );
  const hasValidCreatedAt = isFirestoreTimestampValue(data.createdAt);
  const rawUid = typeof data.uid === 'string' ? data.uid.trim() : '';
  const rawUniqueUid = typeof data.uniqueUid === 'string' ? data.uniqueUid.trim() : '';
  const rawRole = data.role === 'admin' ? 'admin' : data.role === 'user' ? 'user' : '';
  return {
    uid: rawUid || firebaseUid,
    uniqueUid: rawUniqueUid,
    role: rawRole,
    createdAt: hasValidCreatedAt ? data.createdAt : null,
    needsCleanReplace: hasExtraKey || missingRequiredKey || !hasValidCreatedAt || !rawUid || !rawUniqueUid,
  };
}

const knownExistingCloudUids = new Set<string>();
const knownExistingRoomIds = new Set<string>();
const lastSyncedFingerprintByUid = new Map<string, string>();
const lastSyncedRoomFingerprintById = new Map<string, string>();
const authoritativeFieldsByUid = new Map<string, AuthoritativeAdminFields>();
const existingDocMetaByUid = new Map<string, ExistingCloudUserMeta>();

function clampNum(val: unknown, min: number, max: number, fallback = min): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function clampNonNegative(val: unknown, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.trunc(n);
}

function sanitizeAvatarUrl(raw: unknown): string {
  const str = String(raw || '').trim();
  if (!str) return '';
  if (str.length > 500) {
    // Avoid exceeding Firestore rule maxLength=500 (e.g., large inline base64 data URLs)
    return '';
  }
  return str;
}

function sanitizeOwnedItemIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    const clean = String(item || '').trim().slice(0, 80);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
    if (result.length >= 100) break;
  }
  return result;
}

function sanitizeRoomTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    const clean = String(item || '').trim().slice(0, 30);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
    if (result.length >= 10) break;
  }
  return result;
}

export function buildCloudAccountPayload(
  firebaseUid: string,
  profile: UserProfile | (Partial<UserProfile> & Record<string, unknown>),
  ownedItemIds: string[] = [],
  options: {
    fallbackEmail?: string;
    asAdmin?: boolean;
    adminSyncAt?: number;
    existingAuthoritative?: AuthoritativeAdminFields | null;
  } = {}
): CloudUserAccountSnapshot {
  const cleanUid = String(firebaseUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const rawPermanentUid = String(
    profile.originalUniqueUid || profile.uniqueUid || (profile as { unique_uid?: string }).unique_uid || ''
  )
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 20);
  const permanentUniqueUid = rawPermanentUid || '10012026';

  const hasActiveCustomUid = Boolean(
    profile.originalUniqueUid &&
      profile.uniqueUid &&
      profile.uniqueUid !== profile.originalUniqueUid &&
      Number(profile.customUidExpiresAt || 0) > Date.now()
  );
  const customUid = hasActiveCustomUid
    ? String(profile.uniqueUid).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)
    : '';
  const customUidExpiresAt = hasActiveCustomUid ? clampNonNegative(profile.customUidExpiresAt, 0) : 0;

  const rawEmail = String(
    profile.email || options.fallbackEmail || (options.asAdmin ? '' : auth.currentUser?.email) || 'user@rumistar.app'
  )
    .trim()
    .toLowerCase()
    .slice(0, 160);
  const cleanEmail = rawEmail.length >= 3 ? rawEmail : 'user@rumistar.app';

  const cleanUsername =
    String(profile.username || (options.asAdmin ? '' : auth.currentUser?.displayName) || 'Rumi Star User')
      .trim()
      .slice(0, 32) || 'Rumi Star User';

  const genderRaw = String(profile.gender || 'Male');
  const gender: 'Male' | 'Female' | 'Other' =
    genderRaw === 'Female' ? 'Female' : genderRaw === 'Other' ? 'Other' : 'Male';

  const selectedFrameId = String(
    profile.selectedFrameId ?? (profile as { selected_frame_id?: string }).selected_frame_id ?? profile.equippedFrame ?? ''
  )
    .trim()
    .slice(0, 80);
  const equippedFrame = String(
    profile.equippedFrame ?? (profile as { equipped_frame?: string }).equipped_frame ?? selectedFrameId
  )
    .trim()
    .slice(0, 80);
  const frameEquipped =
    typeof profile.frameEquipped === 'boolean'
      ? profile.frameEquipped
      : Boolean(Number((profile as { frame_equipped?: number }).frame_equipped ?? (equippedFrame ? 1 : 0)));
  const selectedEntryId = String(
    profile.selectedEntryId ?? (profile as { selected_entry_id?: string }).selected_entry_id ?? profile.equippedVehicle ?? ''
  )
    .trim()
    .slice(0, 80);
  const equippedVehicle = String(
    profile.equippedVehicle ?? (profile as { equipped_vehicle?: string }).equipped_vehicle ?? selectedEntryId
  )
    .trim()
    .slice(0, 80);

  // Admin-controlled fields:
  // - If `asAdmin` is true, take exact authoritative values from profile/SQLite!
  // - If regular owner sync, strictly preserve Firestore's authoritative admin fields so owner sync complies with Firestore rules and never fails or escalates.
  const rawSuperAdmin = Boolean(
    profile.superAdminBadge ?? Number((profile as { super_admin_badge?: number }).super_admin_badge || 0) === 1
  );
  const rawCoinSeller = Boolean(
    profile.coinSellerBadge ?? Number((profile as { coin_seller_badge?: number }).coin_seller_badge || 0) === 1
  );
  const rawSellerCoins = clampNonNegative(
    profile.sellerCoins ?? (profile as { seller_coins?: number }).seller_coins,
    0
  );
  const rawSellerAssigned = clampNonNegative(
    profile.sellerAssignedTotal ?? (profile as { seller_assigned_total?: number }).seller_assigned_total,
    0
  );
  const rawSellerOrders3d = clampNum(
    profile.sellerOrders3d ?? (profile as { seller_orders_3d?: number }).seller_orders_3d,
    0,
    1000000,
    0
  );
  const rawSellerFrozen = Boolean(
    profile.sellerFrozen ?? Number((profile as { seller_frozen?: number }).seller_frozen || 0) === 1
  );
  const rawOfficialUntil = clampNonNegative(
    profile.officialBadgeUntil ?? (profile as { official_badge_until?: number }).official_badge_until,
    0
  );
  const rawCsUntil = clampNonNegative(
    profile.csBadgeUntil ?? (profile as { cs_badge_until?: number }).cs_badge_until,
    0
  );
  const rawGuideUntil = clampNonNegative(
    profile.guideBadgeUntil ?? (profile as { guide_badge_until?: number }).guide_badge_until,
    0
  );
  const rawRole: 'user' | 'admin' = profile.role === 'admin' ? 'admin' : 'user';

  const authCache = options.existingAuthoritative ?? authoritativeFieldsByUid.get(cleanUid) ?? null;

  const superAdminBadge = options.asAdmin ? rawSuperAdmin : (authCache?.superAdminBadge ?? false);
  const coinSellerBadge = options.asAdmin ? rawCoinSeller : (authCache?.coinSellerBadge ?? false);
  const sellerCoins = options.asAdmin
    ? rawSellerCoins
    : authCache
    ? Math.min(rawSellerCoins, authCache.sellerCoins)
    : 0;
  const sellerAssignedTotal = options.asAdmin ? rawSellerAssigned : (authCache?.sellerAssignedTotal ?? 0);
  const sellerOrders3d = options.asAdmin ? rawSellerOrders3d : (authCache?.sellerOrders3d ?? 0);
  const sellerFrozen = options.asAdmin ? rawSellerFrozen : (authCache?.sellerFrozen ?? false);
  const officialBadgeUntil = options.asAdmin ? rawOfficialUntil : (authCache?.officialBadgeUntil ?? 0);
  const csBadgeUntil = options.asAdmin ? rawCsUntil : (authCache?.csBadgeUntil ?? 0);
  const guideBadgeUntil = options.asAdmin ? rawGuideUntil : (authCache?.guideBadgeUntil ?? 0);
  const adminSyncAt = options.asAdmin
    ? clampNonNegative(options.adminSyncAt ?? Date.now(), Date.now())
    : (authCache?.adminSyncAt ?? 0);
  const role: 'user' | 'admin' = options.asAdmin ? rawRole : (authCache?.role ?? 'user');

  return {
    uid: cleanUid,
    uniqueUid: permanentUniqueUid,
    email: cleanEmail,
    username: cleanUsername,
    avatarUrl: sanitizeAvatarUrl(
      profile.avatarUrl ?? (profile as { avatar_url?: string }).avatar_url ?? (options.asAdmin ? '' : auth.currentUser?.photoURL)
    ),
    bio: String(profile.bio || '').trim().slice(0, 200),
    country: String(profile.country || 'Pakistan').trim().slice(0, 40),
    language: String(profile.language || 'Urdu').trim().slice(0, 40),
    gender,
    age: clampNum(profile.age, 18, 99, 24),
    coins: clampNonNegative(profile.coins, 0),
    demoPoints: clampNonNegative(
      profile.demoPoints ?? (profile as { demo_points?: number }).demo_points,
      10000
    ),
    diamonds: clampNonNegative(profile.diamonds, 0),
    userLevel: clampNum(
      profile.userLevel ?? (profile as { user_level?: number }).user_level,
      0,
      1000,
      0
    ),
    exp: clampNonNegative(profile.exp, 0),
    vipLevel: clampNum(profile.vipLevel ?? (profile as { vip_level?: number }).vip_level, 0, 100, 0),
    svipLevel: clampNum(profile.svipLevel ?? (profile as { svip_level?: number }).svip_level, 0, 20, 0),
    svipPoints: clampNonNegative(
      profile.svipPoints ?? (profile as { svip_points?: number }).svip_points,
      0
    ),
    popularity: clampNonNegative(profile.popularity, 0),
    totalGiftSent: clampNonNegative(
      profile.totalGiftSent ?? (profile as { total_gift_sent?: number }).total_gift_sent,
      0
    ),
    cpPartnerFirebaseUid: String(
      profile.cpPartnerFirebaseUid ?? (profile as { cp_partner_firebase_uid?: string }).cp_partner_firebase_uid ?? ''
    )
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 128),
    cpPartnerUniqueUid: String(
      profile.cpPartnerUniqueUid ?? (profile as { cp_partner_unique_uid?: string }).cp_partner_unique_uid ?? ''
    )
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 20),
    cpLevel: clampNum(profile.cpLevel ?? (profile as { cp_level?: number }).cp_level, 0, 50, 0),
    cpExp: clampNonNegative(profile.cpExp ?? (profile as { cp_exp?: number }).cp_exp, 0),
    cpRingId: String(
      profile.cpRingId ?? (profile as { cp_ring_id?: string }).cp_ring_id ?? ''
    )
      .trim()
      .slice(0, 64),
    streakDays: clampNum(
      profile.streakDays ?? (profile as { streak_days?: number }).streak_days,
      0,
      10000,
      0
    ),
    lastCheckinDate: String(
      profile.lastCheckinDate ?? (profile as { last_checkin_date?: string }).last_checkin_date ?? ''
    )
      .trim()
      .slice(0, 32),
    equippedFrame,
    selectedFrameId,
    frameEquipped,
    equippedVehicle,
    selectedEntryId,
    nameColor: String(profile.nameColor ?? (profile as { name_color?: string }).name_color ?? '')
      .trim()
      .slice(0, 40),
    equippedProfileTheme: sanitizeAvatarUrl(
      profile.equippedProfileTheme ??
        (profile as { equipped_profile_theme?: string }).equipped_profile_theme ??
        ''
    ),
    customUid,
    customUidExpiresAt,
    familyId: String(profile.familyId ?? (profile as { family_id?: string }).family_id ?? '')
      .trim()
      .slice(0, 64),
    ownedItemIds: sanitizeOwnedItemIds(ownedItemIds),
    superAdminBadge,
    coinSellerBadge,
    sellerCoins,
    sellerAssignedTotal,
    sellerWhatsapp: String(
      profile.sellerWhatsapp ?? (profile as { seller_whatsapp?: string }).seller_whatsapp ?? ''
    )
      .trim()
      .slice(0, 40),
    sellerOrders3d,
    sellerFrozen,
    sellerHideBalance: Boolean(
      profile.sellerHideBalance ?? Number((profile as { seller_hide_balance?: number }).seller_hide_balance || 0) === 1
    ),
    officialBadgeUntil,
    csBadgeUntil,
    guideBadgeUntil,
    adminSyncAt,
    role,
  };
}

export async function signInWithGoogleIdToken(googleIdToken: string): Promise<{
  firebaseUser: FirebaseUser;
  idToken: string;
}> {
  const credential = GoogleAuthProvider.credential(googleIdToken);
  const result = await signInWithCredential(auth, credential);
  const firebaseUser = result.user;
  const idToken = await firebaseUser.getIdToken(true);
  return { firebaseUser, idToken };
}

export async function consumeGoogleRedirectResult(): Promise<{
  firebaseUser: FirebaseUser;
  idToken: string;
} | null> {
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    const firebaseUser = result.user;
    const idToken = await firebaseUser.getIdToken(true);
    return { firebaseUser, idToken };
  } catch {
    return null;
  }
}

export function initGoogleOneTap(onGoogleIdToken: (googleIdToken: string) => void): () => void {
  const clientId = String((firebaseConfig as { oAuthClientId?: string }).oAuthClientId || '').trim();
  if (!clientId || typeof window === 'undefined') return () => undefined;

  try {
    if (window.self !== window.top) return () => undefined;
    const host = (window.location?.hostname || '').toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.web.app') ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.usercontent.goog')
    ) {
      return () => undefined;
    }
  } catch {
    return () => undefined;
  }

  let cancelled = false;
  let attempts = 0;

  const tryStart = () => {
    if (cancelled) return;
    const gsi = (window as unknown as {
      google?: {
        accounts?: {
          id?: {
            initialize: (cfg: Record<string, unknown>) => void;
            prompt: () => void;
            cancel: () => void;
          };
        };
      };
    }).google?.accounts?.id;

    if (!gsi) {
      if (attempts < 15) {
        attempts += 1;
        window.setTimeout(tryStart, 350);
      }
      return;
    }

    try {
      gsi.initialize({
        client_id: clientId,
        callback: (resp: { credential?: string }) => {
          if (!cancelled && resp?.credential) {
            onGoogleIdToken(resp.credential);
          }
        },
        auto_select: false,
        cancel_on_tap_outside: false,
        use_fedcm_for_prompt: false,
        itp_support: true,
      });
      gsi.prompt();
    } catch {
      // Non-fatal in environments where One Tap is unavailable
    }
  };

  tryStart();

  return () => {
    cancelled = true;
    try {
      const gsi = (window as unknown as { google?: { accounts?: { id?: { cancel?: () => void } } } }).google?.accounts?.id;
      gsi?.cancel?.();
    } catch {
      // ignore
    }
  };
}

export async function signInWithGoogle(): Promise<{
  firebaseUser: FirebaseUser;
  idToken: string;
}> {
  try {
    const credential = await signInWithPopup(auth, googleProvider);
    const firebaseUser = credential.user;
    const idToken = await firebaseUser.getIdToken(true);
    return { firebaseUser, idToken };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      isEmbeddedAndroidWebView()
    ) {
      await signInWithRedirect(auth, googleProvider);
      throw Object.assign(new Error('Redirecting to Google account chooser...'), {
        code: 'auth/redirect-started',
      });
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  try {
    await signOut(auth);
  } catch (err) {
    console.warn('Firebase signOut warning:', err);
  }
}

export function onFirebaseAuthChanged(callback: (user: FirebaseUser | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

function parseCloudUserDoc(
  firebaseUid: string,
  data: Partial<CloudUserAccountSnapshot>
): CloudUserAccountSnapshot {
  const snapshot: CloudUserAccountSnapshot = {
    uid: String(data.uid || firebaseUid),
    uniqueUid: String(data.uniqueUid || ''),
    email: String(data.email || ''),
    username: String(data.username || ''),
    avatarUrl: String(data.avatarUrl || ''),
    bio: String(data.bio || ''),
    country: String(data.country || 'Pakistan'),
    language: String(data.language || 'Urdu'),
    gender:
      data.gender === 'Female' ? 'Female' : data.gender === 'Other' ? 'Other' : 'Male',
    age: clampNum(data.age, 18, 99, 24),
    coins: clampNonNegative(data.coins, 0),
    demoPoints: clampNonNegative(data.demoPoints, 10000),
    diamonds: clampNonNegative(data.diamonds, 0),
    userLevel: clampNum(data.userLevel, 0, 1000, 0),
    exp: clampNonNegative(data.exp, 0),
    vipLevel: clampNum(data.vipLevel, 0, 100, 0),
    svipLevel: clampNum(data.svipLevel, 0, 20, 0),
    svipPoints: clampNonNegative(data.svipPoints, 0),
    popularity: clampNonNegative(data.popularity, 0),
    totalGiftSent: clampNonNegative(data.totalGiftSent, 0),
    cpPartnerFirebaseUid: String(data.cpPartnerFirebaseUid || ''),
    cpPartnerUniqueUid: String(data.cpPartnerUniqueUid || ''),
    cpLevel: clampNum(data.cpLevel, 0, 50, 0),
    cpExp: clampNonNegative(data.cpExp, 0),
    cpRingId: String(data.cpRingId || ''),
    streakDays: clampNum(data.streakDays, 0, 10000, 0),
    lastCheckinDate: String(data.lastCheckinDate || ''),
    equippedFrame: String(data.equippedFrame || ''),
    selectedFrameId: String(data.selectedFrameId || data.equippedFrame || ''),
    frameEquipped:
      typeof data.frameEquipped === 'boolean'
        ? data.frameEquipped
        : Boolean(String(data.equippedFrame || '').trim()),
    equippedVehicle: String(data.equippedVehicle || ''),
    selectedEntryId: String(data.selectedEntryId || data.equippedVehicle || ''),
    nameColor: String(data.nameColor || ''),
    equippedProfileTheme: String(data.equippedProfileTheme || ''),
    customUid: String(data.customUid || ''),
    customUidExpiresAt: clampNonNegative(data.customUidExpiresAt, 0),
    familyId: String(data.familyId || ''),
    ownedItemIds: sanitizeOwnedItemIds(data.ownedItemIds),
    superAdminBadge: Boolean(data.superAdminBadge),
    coinSellerBadge: Boolean(data.coinSellerBadge),
    sellerCoins: clampNonNegative(data.sellerCoins, 0),
    sellerAssignedTotal: clampNonNegative(data.sellerAssignedTotal, 0),
    sellerWhatsapp: String(data.sellerWhatsapp || ''),
    sellerOrders3d: clampNum(data.sellerOrders3d, 0, 1000000, 0),
    sellerFrozen: Boolean(data.sellerFrozen),
    sellerHideBalance: Boolean(data.sellerHideBalance),
    officialBadgeUntil: clampNonNegative(data.officialBadgeUntil, 0),
    csBadgeUntil: clampNonNegative(data.csBadgeUntil, 0),
    guideBadgeUntil: clampNonNegative(data.guideBadgeUntil, 0),
    adminSyncAt: clampNonNegative(data.adminSyncAt, 0),
    role: data.role === 'admin' ? 'admin' : 'user',
    updatedAtMs:
      typeof (data as { updatedAt?: { toMillis?: () => number } }).updatedAt?.toMillis === 'function'
        ? (data as { updatedAt: { toMillis: () => number } }).updatedAt.toMillis()
        : 0,
  };

  authoritativeFieldsByUid.set(firebaseUid, {
    superAdminBadge: snapshot.superAdminBadge,
    coinSellerBadge: snapshot.coinSellerBadge,
    sellerCoins: snapshot.sellerCoins,
    sellerAssignedTotal: snapshot.sellerAssignedTotal,
    sellerOrders3d: snapshot.sellerOrders3d,
    sellerFrozen: snapshot.sellerFrozen,
    officialBadgeUntil: snapshot.officialBadgeUntil,
    csBadgeUntil: snapshot.csBadgeUntil,
    guideBadgeUntil: snapshot.guideBadgeUntil,
    adminSyncAt: snapshot.adminSyncAt,
    role: snapshot.role,
  });
  existingDocMetaByUid.set(
    firebaseUid,
    inspectExistingUserDocMeta(firebaseUid, data as Record<string, unknown>)
  );

  return snapshot;
}

export async function loadCloudUserAccount(
  firebaseUid: string
): Promise<CloudUserAccountSnapshot | null> {
  const path = `users/${firebaseUid}`;
  try {
    const ref = doc(db, 'users', firebaseUid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return null;
    }
    knownExistingCloudUids.add(firebaseUid);
    const rawData = snap.data() as Record<string, unknown>;
    const parsed = parseCloudUserDoc(firebaseUid, rawData as Partial<CloudUserAccountSnapshot>);
    existingDocMetaByUid.set(firebaseUid, inspectExistingUserDocMeta(firebaseUid, rawData));
    authoritativeFieldsByUid.set(firebaseUid, {
      superAdminBadge: parsed.superAdminBadge,
      coinSellerBadge: parsed.coinSellerBadge,
      sellerCoins: parsed.sellerCoins,
      sellerAssignedTotal: parsed.sellerAssignedTotal,
      sellerOrders3d: parsed.sellerOrders3d,
      sellerFrozen: parsed.sellerFrozen,
      officialBadgeUntil: parsed.officialBadgeUntil,
      csBadgeUntil: parsed.csBadgeUntil,
      guideBadgeUntil: parsed.guideBadgeUntil,
      adminSyncAt: parsed.adminSyncAt,
      role: parsed.role,
    });
    return parsed;
  } catch (error) {
    const code = String((error as { code?: string })?.code || '');
    if (code.includes('unavailable') || code.includes('network')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Retrying safe Cloud Firestore loader that distinguishes a genuinely non-existent user
 * (`ok: true, snapshot: null`) from a transient network/offline failure (`ok: false`),
 * so temporary mobile network drops NEVER treat an active user as a blank new account
 * or overwrite their real cloud data.
 */
export async function loadCloudUserAccountSafe(
  firebaseUid: string,
  retries = 2
): Promise<{ ok: boolean; snapshot: CloudUserAccountSnapshot | null }> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const snapshot = await loadCloudUserAccount(firebaseUid);
      return { ok: true, snapshot };
    } catch {
      if (attempt < retries) {
        await new Promise((r) => window.setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  return { ok: false, snapshot: null };
}

export async function syncCloudUserAccount(
  firebaseUid: string,
  profile: UserProfile,
  ownedItemIds: string[] = [],
  options: { force?: boolean; fallbackEmail?: string } = {}
): Promise<{ synced: boolean; syncedAtMs: number }> {
  if (!firebaseUid || !auth.currentUser || auth.currentUser.uid !== firebaseUid) {
    return { synced: false, syncedAtMs: 0 };
  }
  if (!auth.currentUser.emailVerified) {
    return { synced: false, syncedAtMs: 0 };
  }
  const asAdmin = isFirebaseAdminUser();
  const ref = doc(db, 'users', firebaseUid);

  const refreshAuthoritativeFromCloud = async (): Promise<boolean> => {
    const existingSnap = await getDoc(ref);
    const existsNow = existingSnap.exists();
    if (existsNow) {
      knownExistingCloudUids.add(firebaseUid);
      const rawExisting = existingSnap.data() as Record<string, unknown>;
      const existingData = rawExisting as Partial<CloudUserAccountSnapshot>;
      authoritativeFieldsByUid.set(firebaseUid, {
        superAdminBadge: Boolean(existingData?.superAdminBadge),
        coinSellerBadge: Boolean(existingData?.coinSellerBadge),
        sellerCoins: clampNonNegative(existingData?.sellerCoins, 0),
        sellerAssignedTotal: clampNonNegative(existingData?.sellerAssignedTotal, 0),
        sellerOrders3d: clampNum(existingData?.sellerOrders3d, 0, 1000000, 0),
        sellerFrozen: Boolean(existingData?.sellerFrozen),
        officialBadgeUntil: clampNonNegative(existingData?.officialBadgeUntil, 0),
        csBadgeUntil: clampNonNegative(existingData?.csBadgeUntil, 0),
        guideBadgeUntil: clampNonNegative(existingData?.guideBadgeUntil, 0),
        adminSyncAt: clampNonNegative(existingData?.adminSyncAt, 0),
        role: existingData?.role === 'admin' ? 'admin' : 'user',
      });
      existingDocMetaByUid.set(firebaseUid, inspectExistingUserDocMeta(firebaseUid, rawExisting));
    } else {
      knownExistingCloudUids.delete(firebaseUid);
      existingDocMetaByUid.delete(firebaseUid);
    }
    return existsNow;
  };

  try {
    let exists = knownExistingCloudUids.has(firebaseUid);
    const cachedAuth = authoritativeFieldsByUid.get(firebaseUid);
    const cachedMeta = existingDocMetaByUid.get(firebaseUid);
    // If Admin granted/revoked Seller ID, Seller Coins, Super Admin, or Official/CS/Guide tags mid-session,
    // proactively refresh authoritative admin fields from Cloud Firestore before writing so rules never reject.
    const adminFieldsChangedLocally = Boolean(
      !asAdmin &&
        cachedAuth &&
        (Boolean(profile.superAdminBadge) !== cachedAuth.superAdminBadge ||
          Boolean(profile.coinSellerBadge) !== cachedAuth.coinSellerBadge ||
          Number(profile.sellerCoins || 0) > cachedAuth.sellerCoins ||
          Number(profile.sellerAssignedTotal || 0) !== cachedAuth.sellerAssignedTotal ||
          Number(profile.sellerOrders3d || 0) !== cachedAuth.sellerOrders3d ||
          Boolean(profile.sellerFrozen) !== cachedAuth.sellerFrozen ||
          Number(profile.officialBadgeUntil || 0) !== cachedAuth.officialBadgeUntil ||
          Number(profile.csBadgeUntil || 0) !== cachedAuth.csBadgeUntil ||
          Number(profile.guideBadgeUntil || 0) !== cachedAuth.guideBadgeUntil)
    );

    if (!exists || !cachedMeta || (!asAdmin && (!cachedAuth || adminFieldsChangedLocally))) {
      exists = await refreshAuthoritativeFromCloud();
    }

    const writePayload = async (isRetry: boolean): Promise<{ synced: boolean; syncedAtMs: number }> => {
      const payload = buildCloudAccountPayload(firebaseUid, profile, ownedItemIds, {
        fallbackEmail: options.fallbackEmail,
        asAdmin,
        adminSyncAt: asAdmin ? authoritativeFieldsByUid.get(firebaseUid)?.adminSyncAt ?? Date.now() : undefined,
      });
      const fingerprint = JSON.stringify(payload);
      if (!options.force && !isRetry && lastSyncedFingerprintByUid.get(firebaseUid) === fingerprint) {
        return { synced: false, syncedAtMs: 0 };
      }

      if (!exists) {
        await setDoc(ref, {
          ...payload,
          role: asAdmin ? payload.role : 'user',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingCloudUids.add(firebaseUid);
        existingDocMetaByUid.set(firebaseUid, {
          uid: payload.uid,
          uniqueUid: payload.uniqueUid,
          role: asAdmin ? payload.role : 'user',
          createdAt: null,
          needsCleanReplace: false,
        });
        lastSyncedFingerprintByUid.set(firebaseUid, fingerprint);
        return { synced: true, syncedAtMs: Date.now() };
      }

      const meta = existingDocMetaByUid.get(firebaseUid);
      if (meta?.needsCleanReplace || isRetry) {
        const preservedUid = meta?.uid || payload.uid;
        const preservedUniqueUid =
          meta?.uniqueUid && /^[a-zA-Z0-9_-]{1,20}$/.test(meta.uniqueUid)
            ? meta.uniqueUid
            : payload.uniqueUid;
        const preservedRole: 'user' | 'admin' = asAdmin
          ? payload.role
          : meta?.role === 'admin'
          ? 'admin'
          : 'user';
        const preservedCreatedAt = meta?.createdAt || serverTimestamp();
        await setDoc(ref, {
          ...payload,
          uid: preservedUid,
          uniqueUid: preservedUniqueUid,
          role: preservedRole,
          createdAt: preservedCreatedAt,
          updatedAt: serverTimestamp(),
        });
        existingDocMetaByUid.set(firebaseUid, {
          uid: preservedUid,
          uniqueUid: preservedUniqueUid,
          role: preservedRole,
          createdAt: meta?.createdAt || null,
          needsCleanReplace: false,
        });
        lastSyncedFingerprintByUid.set(firebaseUid, fingerprint);
        return { synced: true, syncedAtMs: Date.now() };
      }

      const { uid: _uid, uniqueUid: _uniqueUid, role: _role, ...mutableFields } = payload;
      await updateDoc(ref, {
        ...mutableFields,
        ...(asAdmin ? { role: payload.role } : {}),
        updatedAt: serverTimestamp(),
      });
      lastSyncedFingerprintByUid.set(firebaseUid, fingerprint);
      return { synced: true, syncedAtMs: Date.now() };
    };

    try {
      return await writePayload(false);
    } catch (firstErr) {
      // Self-heal once on permission-denied by refreshing Firestore's existing doc metadata & authoritative fields,
      // then performing a clean full schema replacement (stripping any legacy extra keys while preserving immutable fields).
      const errCode = String((firstErr as { code?: string })?.code || '');
      const errMsg = firstErr instanceof Error ? firstErr.message.toLowerCase() : '';
      if (errCode.includes('permission-denied') || errMsg.includes('permission')) {
        exists = await refreshAuthoritativeFromCloud();
        return await writePayload(true);
      }
      throw firstErr;
    }
  } catch (error) {
    // Gracefully absorb transient/offline/permission edge cases during background sync so
    // the app never spams repeating Firestore errors in the UI on every state tick.
    const errCode = String((error as { code?: string })?.code || '');
    if (errCode.includes('permission-denied') || errCode.includes('unavailable') || errCode.includes('cancelled') || errCode.includes('aborted')) {
      return { synced: false, syncedAtMs: 0 };
    }
    return { synced: false, syncedAtMs: 0 };
  }
}

/**
 * Authoritative Admin Panel cloud sync: writes ANY target user's Seller ID, Seller Coins,
 * Super Admin badge, Official/CS/Guide tags, Coins, SVIP, and Frame directly to Cloud Firestore
 * so admin assignments and removals are permanent and never roll back across container restarts.
 * When `force` is false (background sync), never overwrites a newer Cloud Firestore doc with stale SQLite data.
 */
export async function adminSyncTargetCloudUser(
  targetProfile: UserProfile | (Partial<UserProfile> & Record<string, unknown>),
  ownedItemIds: string[] = [],
  options: { force?: boolean; adminSyncAt?: number; clearOwnedItems?: boolean } = {}
): Promise<boolean> {
  if (!isFirebaseAdminUser()) return false;
  const targetFirebaseUid = String(
    targetProfile.firebaseUid ?? (targetProfile as { firebase_uid?: string }).firebase_uid ?? ''
  )
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  if (!targetFirebaseUid) return false;

  const path = `users/${targetFirebaseUid}`;
  const ref = doc(db, 'users', targetFirebaseUid);
  const stamp = options.adminSyncAt ?? Date.now();

  try {
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists()
      ? (existingSnap.data() as Partial<CloudUserAccountSnapshot> & {
          updatedAt?: { toMillis?: () => number };
        })
      : null;

    const existingUpdatedAtMs =
      typeof existingData?.updatedAt?.toMillis === 'function'
        ? existingData.updatedAt.toMillis()
        : 0;
    const existingIsPreReset = Boolean(
      existingData && existingUpdatedAtMs < GLOBAL_FRESH_RESET_EPOCH_MS
    );

    // Anti-downgrade guard for background syncs:
    // If Cloud Firestore already exists (post-reset) and this is NOT an explicit admin mutation (`force: true`),
    // skip overwriting if SQLite is clean (`local_dirty === 0`) and Cloud Firestore is already up to date!
    if (existingData && !options.force && !existingIsPreReset) {
      const localDirty = Number((targetProfile as { local_dirty?: number }).local_dirty || 0) === 1;
      const localAdminUpdatedAt = clampNonNegative(
        (targetProfile as { admin_updated_at?: number }).admin_updated_at,
        0
      );
      const cloudAdminSyncAt = clampNonNegative(existingData.adminSyncAt, 0);
      if (!localDirty && localAdminUpdatedAt <= cloudAdminSyncAt) {
        return false;
      }
    }

    const mergedOwnedIds =
      options.clearOwnedItems || existingIsPreReset
        ? sanitizeOwnedItemIds(ownedItemIds)
        : ownedItemIds.length > 0
        ? ownedItemIds
        : sanitizeOwnedItemIds(existingData?.ownedItemIds);

    const payload = buildCloudAccountPayload(targetFirebaseUid, targetProfile, mergedOwnedIds, {
      fallbackEmail: String(existingData?.email || targetProfile.email || 'user@rumistar.app'),
      asAdmin: true,
      adminSyncAt: stamp,
    });

    const compareFingerprint = JSON.stringify({ ...payload, adminSyncAt: 0 });
    if (!options.force && lastSyncedFingerprintByUid.get(`admin:${targetFirebaseUid}`) === compareFingerprint) {
      return false;
    }

    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingMeta = inspectExistingUserDocMeta(
        targetFirebaseUid,
        existingSnap.data() as Record<string, unknown>
      );
      if (existingMeta.needsCleanReplace) {
        await setDoc(ref, {
          ...payload,
          uid: existingMeta.uid || targetFirebaseUid,
          createdAt: existingMeta.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const { uid: _uid, ...mutableFields } = payload;
        await updateDoc(ref, {
          ...mutableFields,
          updatedAt: serverTimestamp(),
        });
      }
    }

    knownExistingCloudUids.add(targetFirebaseUid);
    existingDocMetaByUid.set(targetFirebaseUid, {
      uid: targetFirebaseUid,
      uniqueUid: payload.uniqueUid,
      role: payload.role,
      createdAt:
        existingSnap.exists() && isFirestoreTimestampValue((existingSnap.data() as Record<string, unknown>)?.createdAt)
          ? (existingSnap.data() as Record<string, unknown>).createdAt
          : null,
      needsCleanReplace: false,
    });
    authoritativeFieldsByUid.set(targetFirebaseUid, {
      superAdminBadge: payload.superAdminBadge,
      coinSellerBadge: payload.coinSellerBadge,
      sellerCoins: payload.sellerCoins,
      sellerAssignedTotal: payload.sellerAssignedTotal,
      sellerOrders3d: payload.sellerOrders3d,
      sellerFrozen: payload.sellerFrozen,
      officialBadgeUntil: payload.officialBadgeUntil,
      csBadgeUntil: payload.csBadgeUntil,
      guideBadgeUntil: payload.guideBadgeUntil,
      adminSyncAt: payload.adminSyncAt,
      role: payload.role,
    });
    lastSyncedFingerprintByUid.set(`admin:${targetFirebaseUid}`, compareFingerprint);
    return true;
  } catch (error) {
    console.warn('Admin Cloud Firestore sync warning for', path, error);
    return false;
  }
}

export async function loadAllCloudUsersForAdmin(
  maxCount = 500
): Promise<CloudUserAccountSnapshot[]> {
  if (!isFirebaseAdminUser()) return [];
  const bounded = Math.max(1, Math.min(500, Math.trunc(maxCount)));
  try {
    const q = query(collection(db, 'users'), limit(bounded));
    const snap = await getDocs(q);
    const list: CloudUserAccountSnapshot[] = [];
    for (const d of snap.docs) {
      const parsed = parseCloudUserDoc(d.id, d.data() as Partial<CloudUserAccountSnapshot>);
      if (parsed.uid) {
        knownExistingCloudUids.add(parsed.uid);
        list.push(parsed);
      }
    }
    return list;
  } catch (error) {
    console.warn('Admin Cloud users load warning:', error);
    return [];
  }
}

export async function loadAllCloudRoomsForAdmin(
  maxCount = 500
): Promise<CloudRoomSnapshot[]> {
  if (!isFirebaseAdminUser()) return [];
  const bounded = Math.max(1, Math.min(500, Math.trunc(maxCount)));
  try {
    const q = query(collection(db, 'rooms'), limit(bounded));
    const snap = await getDocs(q);
    const rooms: CloudRoomSnapshot[] = [];
    for (const d of snap.docs) {
      const data = d.data() as Partial<CloudRoomSnapshot>;
      const roomId = String(data.roomId || d.id || '').trim();
      if (!roomId) continue;
      knownExistingRoomIds.add(roomId);
      rooms.push({
        roomId,
        ownerFirebaseUid: String(data.ownerFirebaseUid || ''),
        ownerUniqueUid: String(data.ownerUniqueUid || ''),
        title: String(data.title || 'My Voice Room').slice(0, 60),
        announcement: String(data.announcement || '').slice(0, 200),
        category: String(data.category || 'Party').slice(0, 40),
        country: String(data.country || 'Pakistan').slice(0, 40),
        language: String(data.language || 'Urdu').slice(0, 40),
        themeId: String(data.themeId || 'aurora_palace').slice(0, 60),
        coverUrl: sanitizeAvatarUrl(data.coverUrl || ''),
        roomFrameId: String(data.roomFrameId || '').slice(0, 64),
        maxSeats: clampNum(data.maxSeats, 8, 13, 12),
        chatPermission: data.chatPermission === 'seated' ? 'seated' : 'anyone',
        micPermission: data.micPermission === 'invite' ? 'invite' : 'anyone',
        giftPermission:
          data.giftPermission === 'seated' || data.giftPermission === 'off'
            ? data.giftPermission
            : 'anyone',
        entryEffectsEnabled: data.entryEffectsEnabled !== false,
        superMic: Boolean(data.superMic),
        gameEnabled: data.gameEnabled !== false,
        gameType:
          data.gameType === 'crash' || data.gameType === 'slots' ? data.gameType : 'wheel',
        gameRoundSeconds: clampNum(data.gameRoundSeconds, 5, 30, 13),
        tags: sanitizeRoomTags(data.tags),
        isActive: data.isActive !== false,
        totalGiftCoins: clampNonNegative(data.totalGiftCoins, 0),
        updatedAtMs:
          typeof (data as { updatedAt?: { toMillis?: () => number } }).updatedAt?.toMillis === 'function'
            ? (data as { updatedAt: { toMillis: () => number } }).updatedAt.toMillis()
            : 0,
      });
    }
    return rooms;
  } catch (error) {
    console.warn('Admin Cloud rooms load warning:', error);
    return [];
  }
}

export async function loadAllCloudMediaForAdmin(
  maxCount = 500
): Promise<CloudUserMediaSnapshot[]> {
  if (!isFirebaseAdminUser()) return [];
  const bounded = Math.max(1, Math.min(500, Math.trunc(maxCount)));
  try {
    const q = query(collection(db, 'user_media'), limit(bounded));
    const snap = await getDocs(q);
    const items: CloudUserMediaSnapshot[] = [];
    for (const d of snap.docs) {
      const data = d.data() as Partial<CloudUserMediaSnapshot> & {
        updatedAt?: { toMillis?: () => number };
      };
      const mediaId = String(data.mediaId || d.id || '').trim();
      const dataUrl = String(data.dataUrl || '').trim();
      const kind =
        data.kind === 'room_cover'
          ? 'room_cover'
          : data.kind === 'profile_bg'
          ? 'profile_bg'
          : data.kind === 'avatar'
          ? 'avatar'
          : null;
      if (!mediaId || !kind || !dataUrl.startsWith('data:image/')) continue;
      knownExistingMediaIds.add(mediaId);
      items.push({
        mediaId,
        ownerFirebaseUid: String(data.ownerFirebaseUid || ''),
        kind,
        targetId: String(data.targetId || ''),
        dataUrl,
        updatedAtMs:
          typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : 0,
      });
    }
    return items;
  } catch (error) {
    console.warn('Admin Cloud media load warning:', error);
    return [];
  }
}

export async function runChunkedAdminCloudRestore(
  submitBatch: (payload: {
    users: unknown[];
    rooms: unknown[];
    media: unknown[];
  }) => Promise<{
    ok: boolean;
    restoredUsers: number;
    updatedUsers: number;
    restoredRooms: number;
    restoredMedia: number;
    staleUsersToClean?: Array<Record<string, unknown>>;
  }>,
  maxPerCollection = 500
): Promise<{
  restoredUsers: number;
  updatedUsers: number;
  restoredRooms: number;
  restoredMedia: number;
}> {
  const totals = {
    restoredUsers: 0,
    updatedUsers: 0,
    restoredRooms: 0,
    restoredMedia: 0,
  };
  if (!isFirebaseAdminUser()) return totals;

  const [cloudUsers, cloudRooms, cloudMedia] = await Promise.all([
    loadAllCloudUsersForAdmin(maxPerCollection),
    loadAllCloudRoomsForAdmin(maxPerCollection),
    loadAllCloudMediaForAdmin(maxPerCollection),
  ]);

  if (cloudUsers.length > 0 || cloudRooms.length > 0) {
    const coreRes = await submitBatch({
      users: cloudUsers,
      rooms: cloudRooms,
      media: [],
    });
    totals.restoredUsers += coreRes.restoredUsers || 0;
    totals.updatedUsers += coreRes.updatedUsers || 0;
    totals.restoredRooms += coreRes.restoredRooms || 0;

    // Immediately overwrite all pre-reset Cloud Firestore user docs with clean SVIP 0 / Lv.0 state
    if (Array.isArray(coreRes.staleUsersToClean) && coreRes.staleUsersToClean.length > 0) {
      for (const staleUser of coreRes.staleUsersToClean) {
        await adminSyncTargetCloudUser(staleUser, [], {
          force: true,
          clearOwnedItems: true,
        }).catch(() => undefined);
      }
    }
  }

  // Send compressed DP media in small safe chunks (12 images per request) so we never hit 413 Payload Too Large
  const MEDIA_CHUNK_SIZE = 12;
  for (let i = 0; i < cloudMedia.length; i += MEDIA_CHUNK_SIZE) {
    const chunk = cloudMedia.slice(i, i + MEDIA_CHUNK_SIZE);
    try {
      const mediaRes = await submitBatch({
        users: [],
        rooms: [],
        media: chunk,
      });
      totals.restoredMedia += mediaRes.restoredMedia || 0;
    } catch {
      // Continue remaining chunks even if one image fails
    }
  }

  return totals;
}

export async function loadCloudUserRooms(firebaseUid: string): Promise<CloudRoomSnapshot[]> {
  if (!firebaseUid || !auth.currentUser) return [];
  const path = 'rooms';
  try {
    const q = query(
      collection(db, 'rooms'),
      where('ownerFirebaseUid', '==', firebaseUid),
      limit(5)
    );
    const snap = await getDocs(q);
    const rooms: CloudRoomSnapshot[] = [];
    for (const d of snap.docs) {
      const data = d.data() as Partial<CloudRoomSnapshot>;
      const roomId = String(data.roomId || d.id || '').trim();
      if (!roomId) continue;
      knownExistingRoomIds.add(roomId);
      rooms.push({
        roomId,
        ownerFirebaseUid: String(data.ownerFirebaseUid || firebaseUid),
        ownerUniqueUid: String(data.ownerUniqueUid || ''),
        title: String(data.title || 'My Voice Room').slice(0, 60),
        announcement: String(data.announcement || '').slice(0, 200),
        category: String(data.category || 'Party').slice(0, 40),
        country: String(data.country || 'Pakistan').slice(0, 40),
        language: String(data.language || 'Urdu').slice(0, 40),
        themeId: String(data.themeId || 'aurora_palace').slice(0, 60),
        coverUrl: sanitizeAvatarUrl(data.coverUrl || ''),
        roomFrameId: String(data.roomFrameId || '').slice(0, 64),
        maxSeats: clampNum(data.maxSeats, 8, 13, 12),
        chatPermission: data.chatPermission === 'seated' ? 'seated' : 'anyone',
        micPermission: data.micPermission === 'invite' ? 'invite' : 'anyone',
        giftPermission:
          data.giftPermission === 'seated' || data.giftPermission === 'off'
            ? data.giftPermission
            : 'anyone',
        entryEffectsEnabled: data.entryEffectsEnabled !== false,
        superMic: Boolean(data.superMic),
        gameEnabled: data.gameEnabled !== false,
        gameType:
          data.gameType === 'crash' || data.gameType === 'slots' ? data.gameType : 'wheel',
        gameRoundSeconds: clampNum(data.gameRoundSeconds, 5, 30, 13),
        tags: sanitizeRoomTags(data.tags),
        isActive: data.isActive !== false,
        totalGiftCoins: clampNonNegative(data.totalGiftCoins, 0),
        updatedAtMs:
          typeof (data as { updatedAt?: { toMillis?: () => number } }).updatedAt?.toMillis === 'function'
            ? (data as { updatedAt: { toMillis: () => number } }).updatedAt.toMillis()
            : 0,
      });
    }
    return rooms;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncCloudUserRoom(
  room: Record<string, unknown> | null | undefined,
  ownerFirebaseUid: string,
  ownerUniqueUid: string,
  options: { force?: boolean } = {}
): Promise<boolean> {
  if (!room || !ownerFirebaseUid || !auth.currentUser) return false;
  const isAdmin = isFirebaseAdminUser();
  if (!isAdmin && auth.currentUser.uid !== ownerFirebaseUid) return false;

  const roomId = String(room.id || room.roomId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  if (!roomId || roomId === 'room_customer_support') return false;

  const cleanOwnerUid = String(ownerFirebaseUid)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  const cleanOwnerUnique =
    String(ownerUniqueUid || room.ownerUid || '10012026')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 20) || '10012026';

  const payload: Omit<CloudRoomSnapshot, 'updatedAtMs'> = {
    roomId,
    ownerFirebaseUid: cleanOwnerUid,
    ownerUniqueUid: cleanOwnerUnique,
    title: String(room.title || 'My Voice Room').trim().slice(0, 60) || 'My Voice Room',
    announcement: String(room.announcement || '').trim().slice(0, 200),
    category: String(room.category || 'Party').trim().slice(0, 40) || 'Party',
    country: String(room.country || 'Pakistan').trim().slice(0, 40) || 'Pakistan',
    language: String(room.language || 'Urdu').trim().slice(0, 40) || 'Urdu',
    themeId: String(room.themeId || room.theme_id || 'aurora_palace').trim().slice(0, 60) || 'aurora_palace',
    coverUrl: sanitizeAvatarUrl(room.coverUrl || room.cover_url || ''),
    roomFrameId: String(room.roomFrameId || room.room_frame_id || '').trim().slice(0, 64),
    maxSeats: clampNum(room.maxSeats ?? room.max_seats, 8, 13, 12),
    chatPermission:
      (room.chatPermission || room.chat_permission) === 'seated' ? 'seated' : 'anyone',
    micPermission:
      (room.micPermission || room.mic_permission) === 'invite' ? 'invite' : 'anyone',
    giftPermission:
      (room.giftPermission || room.gift_permission) === 'seated' ||
      (room.giftPermission || room.gift_permission) === 'off'
        ? ((room.giftPermission || room.gift_permission) as 'seated' | 'off')
        : 'anyone',
    entryEffectsEnabled:
      room.entryEffectsEnabled !== undefined
        ? Boolean(room.entryEffectsEnabled)
        : room.entry_effects_enabled !== undefined
        ? Boolean(Number(room.entry_effects_enabled))
        : true,
    superMic: Boolean(room.superMic ?? Number(room.super_mic || 0)),
    gameEnabled:
      room.gameEnabled !== undefined
        ? Boolean(room.gameEnabled)
        : room.game_enabled !== undefined
        ? Boolean(Number(room.game_enabled))
        : true,
    gameType:
      (room.gameType || room.game_type) === 'crash' || (room.gameType || room.game_type) === 'slots'
        ? ((room.gameType || room.game_type) as 'crash' | 'slots')
        : 'wheel',
    gameRoundSeconds: clampNum(room.gameRoundSeconds ?? room.game_round_seconds, 5, 30, 13),
    tags: sanitizeRoomTags(room.tags),
    isActive: true,
    totalGiftCoins: clampNonNegative(room.totalHeat ?? room.totalGiftCoins ?? room.total_gift_coins, 0),
  };

  const fingerprint = JSON.stringify(payload);
  if (!options.force && lastSyncedRoomFingerprintById.get(roomId) === fingerprint) {
    return false;
  }

  const path = `rooms/${roomId}`;
  const ref = doc(db, 'rooms', roomId);

  try {
    let exists = knownExistingRoomIds.has(roomId);
    if (!exists) {
      const existingSnap = await getDoc(ref);
      exists = existingSnap.exists();
      if (exists) knownExistingRoomIds.add(roomId);
    }

    if (!exists) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownExistingRoomIds.add(roomId);
      lastSyncedRoomFingerprintById.set(roomId, fingerprint);
      return true;
    }

    const { roomId: _roomId, ownerFirebaseUid: _ownerFb, ...mutableFields } = payload;
    await updateDoc(ref, {
      ...mutableFields,
      updatedAt: serverTimestamp(),
    });
    lastSyncedRoomFingerprintById.set(roomId, fingerprint);
    return true;
  } catch (error) {
    console.warn('CloudRoom sync warning for', path, error);
    return false;
  }
}

export interface CloudUserMediaSnapshot {
  mediaId: string;
  ownerFirebaseUid: string;
  kind: 'avatar' | 'room_cover' | 'profile_bg';
  targetId: string;
  dataUrl: string;
  updatedAtMs: number;
}

const knownExistingMediaIds = new Set<string>();
const lastSyncedMediaFingerprint = new Map<string, string>();

export function buildCloudMediaId(
  ownerFirebaseUid: string,
  kind: 'avatar' | 'room_cover' | 'profile_bg',
  targetId: string
): string {
  const cleanOwner = String(ownerFirebaseUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const cleanTarget = String(targetId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 56);
  if (!cleanOwner) return '';
  if (kind === 'avatar') {
    return `avatar_${cleanOwner}`.slice(0, 128);
  }
  if (kind === 'profile_bg') {
    return `profile_bg_${cleanOwner}`.slice(0, 128);
  }
  if (!cleanTarget) return '';
  return `room_${cleanOwner}_${cleanTarget}`.slice(0, 128);
}

export async function loadCloudUserMedia(firebaseUid: string): Promise<{
  avatar: CloudUserMediaSnapshot | null;
  roomCover: CloudUserMediaSnapshot | null;
  profileBg: CloudUserMediaSnapshot | null;
  items: CloudUserMediaSnapshot[];
}> {
  if (!firebaseUid || !auth.currentUser) {
    return { avatar: null, roomCover: null, profileBg: null, items: [] };
  }
  const path = 'user_media';
  try {
    const q = query(
      collection(db, 'user_media'),
      where('ownerFirebaseUid', '==', firebaseUid),
      limit(6)
    );
    const snap = await getDocs(q);
    const items: CloudUserMediaSnapshot[] = [];
    for (const d of snap.docs) {
      const data = d.data() as Partial<CloudUserMediaSnapshot> & {
        updatedAt?: { toMillis?: () => number };
      };
      const mediaId = String(data.mediaId || d.id || '').trim();
      const dataUrl = String(data.dataUrl || '').trim();
      const kind =
        data.kind === 'room_cover'
          ? 'room_cover'
          : data.kind === 'profile_bg'
          ? 'profile_bg'
          : data.kind === 'avatar'
          ? 'avatar'
          : null;
      if (!mediaId || !kind || !dataUrl.startsWith('data:image/')) continue;
      knownExistingMediaIds.add(mediaId);
      const updatedAtMs =
        typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : 0;
      const item: CloudUserMediaSnapshot = {
        mediaId,
        ownerFirebaseUid: String(data.ownerFirebaseUid || firebaseUid),
        kind,
        targetId: String(data.targetId || ''),
        dataUrl,
        updatedAtMs,
      };
      items.push(item);
      lastSyncedMediaFingerprint.set(mediaId, `${item.kind}|${item.targetId}|${item.dataUrl.length}|${item.dataUrl.slice(0, 64)}|${item.dataUrl.slice(-32)}`);
    }
    items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    const avatar = items.find((i) => i.kind === 'avatar') || null;
    const roomCover = items.find((i) => i.kind === 'room_cover') || null;
    const profileBg = items.find((i) => i.kind === 'profile_bg') || null;
    return { avatar, roomCover, profileBg, items };
  } catch (error) {
    console.warn('CloudUserMedia load warning for', path, error);
    return { avatar: null, roomCover: null, profileBg: null, items: [] };
  }
}

export async function syncCloudUserMedia(params: {
  ownerFirebaseUid: string;
  kind: 'avatar' | 'room_cover' | 'profile_bg';
  targetId: string;
  dataUrl: string;
  force?: boolean;
}): Promise<boolean> {
  if (!auth.currentUser) return false;
  const cleanOwner = String(params.ownerFirebaseUid || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  const cleanTarget = String(params.targetId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  const dataUrl = String(params.dataUrl || '').trim();
  if (!cleanOwner || !cleanTarget || !dataUrl.startsWith('data:image/') || dataUrl.length < 20 || dataUrl.length > 240000) {
    return false;
  }
  const isAdmin = isFirebaseAdminUser();
  if (!isAdmin && auth.currentUser.uid !== cleanOwner) return false;

  const mediaId = buildCloudMediaId(cleanOwner, params.kind, cleanTarget);
  if (!mediaId) return false;

  const fingerprint = `${params.kind}|${cleanTarget}|${dataUrl.length}|${dataUrl.slice(0, 64)}|${dataUrl.slice(-32)}`;
  if (!params.force && lastSyncedMediaFingerprint.get(mediaId) === fingerprint) {
    return false;
  }

  const path = `user_media/${mediaId}`;
  const ref = doc(db, 'user_media', mediaId);

  try {
    let exists = knownExistingMediaIds.has(mediaId);
    if (!exists) {
      const existingSnap = await getDoc(ref);
      exists = existingSnap.exists();
      if (exists) knownExistingMediaIds.add(mediaId);
    }

    if (!exists) {
      await setDoc(ref, {
        mediaId,
        ownerFirebaseUid: cleanOwner,
        kind: params.kind,
        targetId: cleanTarget,
        dataUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownExistingMediaIds.add(mediaId);
      lastSyncedMediaFingerprint.set(mediaId, fingerprint);
      return true;
    }

    await updateDoc(ref, {
      kind: params.kind,
      targetId: cleanTarget,
      dataUrl,
      updatedAt: serverTimestamp(),
    });
    lastSyncedMediaFingerprint.set(mediaId, fingerprint);
    return true;
  } catch (error) {
    console.warn('CloudUserMedia sync warning for', path, error);
    return false;
  }
}

export function clearCloudSyncCache(firebaseUid?: string) {
  if (firebaseUid) {
    lastSyncedFingerprintByUid.delete(firebaseUid);
    lastSyncedFingerprintByUid.delete(`admin:${firebaseUid}`);
    authoritativeFieldsByUid.delete(firebaseUid);
    existingDocMetaByUid.delete(firebaseUid);
    lastSyncedMediaFingerprint.delete(`avatar_${firebaseUid}`);
  } else {
    lastSyncedFingerprintByUid.clear();
    lastSyncedRoomFingerprintById.clear();
    authoritativeFieldsByUid.clear();
    existingDocMetaByUid.clear();
    knownExistingMediaIds.clear();
    lastSyncedMediaFingerprint.clear();
  }
}
