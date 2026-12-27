import type {
  UserProfile,
  RoomSummary,
  RoomDetail,
  GiftItem,
  VipPackage,
  CoinPackage,
  PaymentOrder,
  TransactionRecord,
  GiftHistoryRecord,
  MessageThread,
  PrivateMessage,
  FriendRequestItem,
  NotificationItem,
  RewardSummary,
  IntegrationStatus,
  CompactUser,
  TopRoomRanking,
  CpStarRankingResponse,
  StoreItem,
  InventoryItem,
  SvipTier,
  CpRelation,
  FamilyItem,
  FamilyMemberItem,
  RechargeEventTier,
  RoomParticipant,
  WeeklySenderEventData,
  EndedEventPayload,
  WeeklyContributionTrend,
  AdminUserRecord,
  HomeBannerItem,
  SvipFrameAsset,
  RoomGameState,
  VipEntryConfig,
  RoomRocketStatusResponse,
  PublicCoinSeller,
  CoinSellerTransaction,
  SellerDashboardMe,
  HomeHighlights,
  AdminPanelRole,
  CustomUidOffer,
  FamilyWeeklyRankingResponse,
  AdminAppSettings,
  AdminAuditLogItem,
  RechargeEventConfig,
  WeeklyStarConfig,
  RoomTargetsConfig,
  MyRoomTargetProgress,
  DailyCheckinConfig,
  AddmanPermissions,
  AppAssetItem,
  AssetCategory,
  RewardDeliveryRecord,
  CustomGiftConfig,
} from '../types';

const TOKEN_KEY = 'malikpk_auth_token';
const CACHED_USER_KEY = 'malikpk_cached_user';
const ADMIN_TOKEN_KEY = 'ha_admin_panel_token';
const ADMIN_ROLE_KEY = 'ha_admin_panel_role';
const DEVICE_ID_KEY = 'ha_device_id';
const EXPLICIT_LOGOUT_KEY = 'ha_explicit_logout';
const SELLER_TOKEN_KEY = 'ha_coin_seller_token';

// In-memory mirrors guarantee ID, Auth, and Admin/Addman sessions keep working
// even in strict Android WebViews where localStorage/sessionStorage/cookies are restricted.
let inMemoryAuthToken: string | null = null;
let inMemoryCachedUser: UserProfile | null = null;
let inMemoryAdminToken: string | null = null;
let inMemoryAdminRole: AdminPanelRole | null = null;
let inMemoryDeviceId: string | null = null;
let inMemoryExplicitLogout: boolean | null = null;
let inMemorySellerToken: string | null = null;

function safeRandomId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fallback below
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}_${Math.random().toString(36).slice(2, 10)}`;
}

function safeStorageGet(storage: 'local' | 'session', key: string): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const store = storage === 'local' ? window.localStorage : window.sessionStorage;
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeStorageSet(storage: 'local' | 'session', key: string, value: string | null) {
  try {
    if (typeof window === 'undefined') return;
    const store = storage === 'local' ? window.localStorage : window.sessionStorage;
    if (!store) return;
    if (value === null) store.removeItem(key);
    else store.setItem(key, value);
  } catch {
    // ignore WebView storage quota/security errors
  }
}

function readCookieValue(name: string): string | null {
  try {
    if (typeof document === 'undefined' || !document.cookie) return null;
    const prefix = `${encodeURIComponent(name)}=`;
    for (const part of document.cookie.split(';')) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return decodeURIComponent(trimmed.slice(prefix.length));
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function writeCookieValue(name: string, value: string | null, days = 365) {
  try {
    if (typeof document === 'undefined') return;
    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    const sameSiteAttrs = isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
    if (value) {
      const maxAge = days * 24 * 60 * 60;
      document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; ${sameSiteAttrs}`;
    } else {
      document.cookie = `${encodeURIComponent(name)}=; path=/; max-age=0; ${sameSiteAttrs}`;
    }
  } catch {
    // ignore
  }
}

export function getSellerToken(): string | null {
  if (inMemorySellerToken) return inMemorySellerToken;
  const saved = safeStorageGet('session', SELLER_TOKEN_KEY);
  if (saved) inMemorySellerToken = saved;
  return saved;
}

export function setSellerToken(token: string | null) {
  inMemorySellerToken = token ? String(token) : null;
  safeStorageSet('session', SELLER_TOKEN_KEY, inMemorySellerToken);
}

export interface BanInfo {
  reason: string;
  bannedUntil: number;
  remainingText: string;
}

export class ApiError extends Error {
  status: number;
  banInfo?: BanInfo;
  constructor(message: string, status = 500, banInfo?: BanInfo) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.banInfo = banInfo;
  }
}

export function getOrCreateDeviceId(): string {
  let id =
    inMemoryDeviceId ||
    safeStorageGet('local', DEVICE_ID_KEY) ||
    safeStorageGet('session', DEVICE_ID_KEY) ||
    readCookieValue(DEVICE_ID_KEY);
  if (!id || id.length < 8) {
    id = `dev_${safeRandomId()}`;
  }
  inMemoryDeviceId = id;
  safeStorageSet('local', DEVICE_ID_KEY, id);
  safeStorageSet('session', DEVICE_ID_KEY, id);
  writeCookieValue(DEVICE_ID_KEY, id, 365);
  return id;
}

export function isExplicitLogout(): boolean {
  if (inMemoryExplicitLogout !== null) return inMemoryExplicitLogout;
  const val =
    safeStorageGet('local', EXPLICIT_LOGOUT_KEY) ||
    safeStorageGet('session', EXPLICIT_LOGOUT_KEY) ||
    readCookieValue(EXPLICIT_LOGOUT_KEY);
  return val === '1';
}

export function setExplicitLogout(flag: boolean) {
  inMemoryExplicitLogout = flag;
  const val = flag ? '1' : null;
  safeStorageSet('local', EXPLICIT_LOGOUT_KEY, val);
  safeStorageSet('session', EXPLICIT_LOGOUT_KEY, val);
  writeCookieValue(EXPLICIT_LOGOUT_KEY, val, 30);
}

export function getAuthToken(): string | null {
  if (inMemoryAuthToken) return inMemoryAuthToken;
  const found =
    safeStorageGet('local', TOKEN_KEY) ||
    safeStorageGet('session', TOKEN_KEY) ||
    readCookieValue(TOKEN_KEY);
  if (found) {
    inMemoryAuthToken = found;
    safeStorageSet('local', TOKEN_KEY, found);
    safeStorageSet('session', TOKEN_KEY, found);
    return found;
  }
  return null;
}

const FRESH_CACHE_EPOCH_KEY = 'rumi_fresh_reset_epoch_v2';
const FRESH_CACHE_EPOCH_VALUE = '1798363080000';

export function getCachedUser(): UserProfile | null {
  try {
    const savedEpoch =
      safeStorageGet('local', FRESH_CACHE_EPOCH_KEY) ||
      safeStorageGet('session', FRESH_CACHE_EPOCH_KEY);
    if (savedEpoch !== FRESH_CACHE_EPOCH_VALUE) {
      inMemoryCachedUser = null;
      safeStorageSet('local', CACHED_USER_KEY, null);
      safeStorageSet('session', CACHED_USER_KEY, null);
      safeStorageSet('local', FRESH_CACHE_EPOCH_KEY, FRESH_CACHE_EPOCH_VALUE);
      safeStorageSet('session', FRESH_CACHE_EPOCH_KEY, FRESH_CACHE_EPOCH_VALUE);
      return null;
    }
  } catch {
    // ignore storage errors
  }
  if (inMemoryCachedUser) return inMemoryCachedUser;
  try {
    const raw = safeStorageGet('local', CACHED_USER_KEY) || safeStorageGet('session', CACHED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (parsed && typeof parsed.id === 'string' && parsed.id) {
      inMemoryCachedUser = parsed;
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function setCachedUser(user: UserProfile | null) {
  inMemoryCachedUser = user && user.id ? user : null;
  const serialized = user && user.id ? JSON.stringify(user) : null;
  safeStorageSet('local', CACHED_USER_KEY, serialized);
  safeStorageSet('session', CACHED_USER_KEY, serialized);
}

export function getAdminPanelToken(): string | null {
  if (inMemoryAdminToken) return inMemoryAdminToken;
  const found =
    safeStorageGet('local', ADMIN_TOKEN_KEY) ||
    safeStorageGet('session', ADMIN_TOKEN_KEY) ||
    readCookieValue(ADMIN_TOKEN_KEY);
  if (found) {
    inMemoryAdminToken = found;
    safeStorageSet('local', ADMIN_TOKEN_KEY, found);
    safeStorageSet('session', ADMIN_TOKEN_KEY, found);
    return found;
  }
  return null;
}

export function getAdminPanelRole(): AdminPanelRole {
  if (inMemoryAdminRole) return inMemoryAdminRole;
  const val =
    safeStorageGet('local', ADMIN_ROLE_KEY) ||
    safeStorageGet('session', ADMIN_ROLE_KEY) ||
    readCookieValue(ADMIN_ROLE_KEY);
  return val === 'addman' ? 'addman' : 'super_admin';
}

export function setAdminPanelRole(role: AdminPanelRole | null) {
  inMemoryAdminRole = role;
  safeStorageSet('local', ADMIN_ROLE_KEY, role);
  safeStorageSet('session', ADMIN_ROLE_KEY, role);
  writeCookieValue(ADMIN_ROLE_KEY, role, 7);
}

export function setAdminPanelToken(token: string | null) {
  inMemoryAdminToken = token ? String(token) : null;
  if (token) {
    safeStorageSet('local', ADMIN_TOKEN_KEY, token);
    safeStorageSet('session', ADMIN_TOKEN_KEY, token);
    writeCookieValue(ADMIN_TOKEN_KEY, token, 7);
  } else {
    inMemoryAdminRole = null;
    safeStorageSet('local', ADMIN_TOKEN_KEY, null);
    safeStorageSet('session', ADMIN_TOKEN_KEY, null);
    safeStorageSet('local', ADMIN_ROLE_KEY, null);
    safeStorageSet('session', ADMIN_ROLE_KEY, null);
    writeCookieValue(ADMIN_TOKEN_KEY, null);
    writeCookieValue(ADMIN_ROLE_KEY, null);
  }
}

export function setAuthToken(token: string | null) {
  inMemoryAuthToken = token ? String(token) : null;
  if (token) {
    inMemoryExplicitLogout = false;
    safeStorageSet('local', TOKEN_KEY, token);
    safeStorageSet('session', TOKEN_KEY, token);
    safeStorageSet('local', EXPLICIT_LOGOUT_KEY, null);
    safeStorageSet('session', EXPLICIT_LOGOUT_KEY, null);
    writeCookieValue(TOKEN_KEY, token, 365);
    writeCookieValue(EXPLICIT_LOGOUT_KEY, null);
  } else {
    safeStorageSet('local', TOKEN_KEY, null);
    safeStorageSet('session', TOKEN_KEY, null);
    writeCookieValue(TOKEN_KEY, null);
  }
}

let sessionAutoRecoverHandler: (() => Promise<boolean>) | null = null;
let inFlightRecoverPromise: Promise<boolean> | null = null;

export function registerSessionAutoRecover(handler: (() => Promise<boolean>) | null) {
  sessionAutoRecoverHandler = handler;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  isRecoveryRetry = false
): Promise<T> {
  const token = getAuthToken();
  const adminToken = getAdminPanelToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-device-id': getOrCreateDeviceId(),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (adminToken && path.startsWith('/api/admin')) {
    headers['x-admin-code-token'] = adminToken;
  }
  if (path.startsWith('/api/seller')) {
    const sellerTok = getSellerToken();
    if (sellerTok) {
      headers['x-seller-token'] = sellerTok;
    }
  }

  const res = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
    headers,
  });

  let parsed: unknown = null;
  let jsonOk = false;
  try {
    parsed = await res.json();
    jsonOk = true;
  } catch {
    parsed = {};
  }
  const data = (parsed && typeof parsed === 'object' ? parsed : {}) as {
    error?: string;
    errorCode?: string;
    banInfo?: BanInfo;
  };
  if (!res.ok) {
    // Seamless mid-session recovery: if the server container restarted and returned 401,
    // silently re-authenticate & restore from Cloud Firestore once and retry the request!
    if (
      res.status === 401 &&
      !isRecoveryRetry &&
      !data.banInfo &&
      data.errorCode !== 'SELLER_SESSION_EXPIRED' &&
      sessionAutoRecoverHandler &&
      !path.startsWith('/api/auth/') &&
      !path.startsWith('/api/admin/')
    ) {
      if (!inFlightRecoverPromise) {
        inFlightRecoverPromise = sessionAutoRecoverHandler()
          .catch(() => false)
          .finally(() => {
            inFlightRecoverPromise = null;
          });
      }
      const recovered = await inFlightRecoverPromise;
      if (recovered) {
        return request<T>(path, options, true);
      }
    }
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.banInfo);
  }
  if (!jsonOk && res.status !== 204) {
    throw new ApiError('Unexpected non-JSON response from server', 502);
  }
  return parsed as T;
}

export const api = {
  // Auth
  login: (identifier: string, password: string) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, email: identifier, password, deviceId: getOrCreateDeviceId() }),
    }),

  firebaseLogin: (payload: {
    idToken: string;
    referrerUid?: string;
    cloudSnapshot?: Record<string, unknown> | null;
    cloudRooms?: Record<string, unknown>[];
    cloudAvatarMedia?: { dataUrl: string; updatedAtMs?: number } | null;
    cloudRoomCoverMedia?: { roomId: string; dataUrl: string; updatedAtMs?: number } | null;
    cloudProfileBgMedia?: { dataUrl: string; updatedAtMs?: number } | null;
  }) =>
    request<{
      token: string;
      user: UserProfile;
      ownedItemIds: string[];
      ownedRoom?: Record<string, unknown> | null;
      isNewAccount: boolean;
      restoredFromCloud?: boolean;
      forceCloudOverwrite?: boolean;
    }>('/api/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ ...payload, deviceId: getOrCreateDeviceId() }),
    }),

  register: (payload: {
    username: string;
    phone?: string;
    email?: string;
    password: string;
    country: string;
    language: string;
    referrerUid?: string;
  }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...payload, deviceId: getOrCreateDeviceId() }),
    }),

  demoLogin: (account: 'malik' | 'admin') =>
    request<{ token: string; user: UserProfile }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ account, deviceId: getOrCreateDeviceId() }),
    }),

  deviceResume: () =>
    request<{ token: string; user: UserProfile }>('/api/auth/device-resume', {
      method: 'POST',
      body: JSON.stringify({ deviceId: getOrCreateDeviceId() }),
    }),

  logoutDevice: () =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ deviceId: getOrCreateDeviceId() }),
    }),

  me: () =>
    request<{ user: UserProfile; ownedItemIds?: string[]; ownedRoom?: Record<string, unknown> | null }>(
      '/api/auth/me'
    ),

  ackCloudSync: (syncedAtMs: number, startedAtMs: number) =>
    request<{ ok: boolean }>('/api/auth/cloud-sync-ack', {
      method: 'POST',
      body: JSON.stringify({ syncedAtMs, startedAtMs }),
    }),

  // Profile & Social
  updateProfile: (payload: {
    username: string;
    bio: string;
    country: string;
    language: string;
    gender?: string;
    age?: number;
    nameColor?: string;
    phone?: string;
    equippedProfileTheme?: string;
    hideOnlineVisitor?: boolean;
  }) =>
    request<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  uploadAvatar: (dataUrl: string) =>
    request<{ avatarUrl: string; user: UserProfile }>('/api/profile/avatar', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  uploadAvatarVideo: async (file: File): Promise<{ avatarUrl: string; user: UserProfile }> => {
    const token = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': file.type || 'video/mp4',
      'x-device-id': getOrCreateDeviceId(),
      'x-file-name': encodeURIComponent(file.name || 'profile.mp4'),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch('/api/profile/avatar-video', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      body: file,
    });
    let parsed: unknown = {};
    try {
      parsed = await res.json();
    } catch {
      parsed = {};
    }
    const data = (parsed && typeof parsed === 'object' ? parsed : {}) as {
      error?: string;
      avatarUrl?: string;
      user?: UserProfile;
    };
    if (!res.ok) {
      throw new ApiError(data.error || `Video upload failed (${res.status})`, res.status);
    }
    return data as { avatarUrl: string; user: UserProfile };
  },

  setStealthVisitor: (hideOnlineVisitor: boolean) =>
    request<{ ok: boolean; hideOnlineVisitor: boolean; user: UserProfile }>('/api/profile/stealth-visitor', {
      method: 'POST',
      body: JSON.stringify({ hideOnlineVisitor }),
    }),

  updateEntrySettings: (payload: {
    entryShowOthers?: boolean;
    entryPlaySound?: boolean;
    entrySoundVolume?: number;
  }) =>
    request<{ user: UserProfile }>('/api/profile/entry-settings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  selectEntry: (entryId: string) =>
    request<{ user: UserProfile }>('/api/profile/select-entry', {
      method: 'POST',
      body: JSON.stringify({ entryId }),
    }),

  getProfileThemes: () =>
    request<{
      themes: Array<{ id: string; name: string; url: string; thumbnailUrl: string }>;
    }>('/api/profile/themes'),

  selectProfileTheme: (themeId: string) =>
    request<{ user: UserProfile }>('/api/profile/select-theme', {
      method: 'POST',
      body: JSON.stringify({ themeId }),
    }),

  uploadProfileBackground: (dataUrl: string) =>
    request<{ backgroundUrl: string; user: UserProfile }>('/api/profile/background', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  getVipEntries: () => request<{ entries: VipEntryConfig[] }>('/api/vip-entries'),

  getUser: (userId: string) => request<{ user: UserProfile }>(`/api/users/${userId}`),

  getUserConnections: (userId: string) =>
    request<{ followers: CompactUser[]; following: CompactUser[] }>(`/api/users/${userId}/connections`),

  toggleFollow: (userId: string) =>
    request<{ isFollowing: boolean; user: UserProfile }>(`/api/users/${userId}/follow`, {
      method: 'POST',
    }),

  // Home, Banners, Discover, Search, Rankings
  getBanners: () => request<{ banners: HomeBannerItem[] }>('/api/banners'),

  getHome: (filters?: { country?: string; language?: string; category?: string }) => {
    const params = new URLSearchParams();
    if (filters?.country && filters.country !== 'All') params.set('country', filters.country);
    if (filters?.language && filters.language !== 'All') params.set('language', filters.language);
    if (filters?.category && filters.category !== 'All' && filters.category !== 'Popular') {
      params.set('category', filters.category);
    }
    const qs = params.toString();
    return request<{
      liveRooms: RoomSummary[];
      popularRooms: RoomSummary[];
      recommendedRooms: RoomSummary[];
      myOwnedRoom?: RoomSummary | null;
      visitedRooms?: RoomSummary[];
      followedLiveRooms?: RoomSummary[];
      newUsers: CompactUser[];
      hiddenMineRoomIds?: string[];
      highlights?: HomeHighlights;
    }>(`/api/home${qs ? `?${qs}` : ''}`);
  },

  hideMineRoom: (roomId: string) =>
    request<{ ok: boolean; roomId: string }>(`/api/rooms/${roomId}/hide-mine`, {
      method: 'POST',
    }),

  search: (q: string) =>
    request<{ rooms: Record<string, unknown>[]; users: CompactUser[] }>(
      `/api/search?q=${encodeURIComponent(q)}`
    ),

  getRankings: (period: 'daily' | 'weekly' | 'monthly' = 'monthly') =>
    request<{
      period?: 'daily' | 'weekly' | 'monthly';
      topPopularity: CompactUser[];
      topGifters: CompactUser[];
      topRooms: TopRoomRanking[];
      myScores?: { honor: number; charm: number; room: number };
      weeklyTrend?: WeeklyContributionTrend;
    }>(`/api/rankings?period=${encodeURIComponent(period)}`),

  getCpStarRanking: () => request<CpStarRankingResponse>('/api/rankings/cp-star'),

  // Lucky Bag
  getRoomLuckyBag: (roomId: string) =>
    request<{
      activeBag: import('../types').LuckyBagState | null;
      records: import('../types').LuckyBagRecord[];
    }>(`/api/rooms/${roomId}/lucky-bag`),

  sendRoomLuckyBag: (roomId: string, totalCoins: number, maxUsers: number) =>
    request<{
      user: UserProfile;
      activeBag: import('../types').LuckyBagState;
    }>(`/api/rooms/${roomId}/lucky-bag`, {
      method: 'POST',
      body: JSON.stringify({ totalCoins, maxUsers }),
    }),

  claimRoomLuckyBag: (roomId: string, bagId: string) =>
    request<{
      user: UserProfile;
      coinsWon: number;
      activeBag: import('../types').LuckyBagState;
    }>(`/api/rooms/${roomId}/lucky-bag/${bagId}/claim`, {
      method: 'POST',
    }),

  // Rooms
  getMyRoom: () => request<{ room: RoomSummary | null }>('/api/rooms/my-room'),

  createRoom: (payload: {
    title: string;
    category: string;
    country: string;
    language: string;
    maxSeats: 8 | 10 | 12 | 13;
    themeId?: string;
    coverDataUrl?: string;
    announcement?: string;
    password?: string;
    tags?: string[];
  }) =>
    request<{ room: RoomDetail }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getRoom: (roomId: string) =>
    request<{
      room: RoomDetail;
      music?: {
        roomId: string;
        trackId: string;
        trackName: string;
        audioUrl: string;
        isPlaying: boolean;
        positionSec: number;
        updatedAtMs: number;
        serverNowMs?: number;
        djUserId: string;
        djUsername: string;
      } | null;
    }>(`/api/rooms/${roomId}`),

  uploadRoomMusic: async (
    roomId: string,
    file: File
  ): Promise<{
    music: {
      roomId: string;
      trackId: string;
      trackName: string;
      audioUrl: string;
      isPlaying: boolean;
      positionSec: number;
      updatedAtMs: number;
      serverNowMs: number;
      djUserId: string;
      djUsername: string;
    };
  }> => {
    const token = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': file.type || 'audio/mpeg',
      'x-device-id': getOrCreateDeviceId(),
      'x-file-name': encodeURIComponent(file.name || 'song.mp3'),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/music`, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      body: file,
    });
    let parsed: unknown = {};
    try {
      parsed = await res.json();
    } catch {
      parsed = {};
    }
    const data = (parsed && typeof parsed === 'object' ? parsed : {}) as {
      error?: string;
      music?: {
        roomId: string;
        trackId: string;
        trackName: string;
        audioUrl: string;
        isPlaying: boolean;
        positionSec: number;
        updatedAtMs: number;
        serverNowMs: number;
        djUserId: string;
        djUsername: string;
      };
    };
    if (!res.ok || !data.music) {
      throw new ApiError(data.error || `Music upload failed (${res.status})`, res.status);
    }
    return { music: data.music };
  },

  getRtcConfig: () =>
    request<{
      iceServers: RTCIceServer[];
      iceCandidatePoolSize?: number;
      bundlePolicy?: RTCBundlePolicy;
      rtcpMuxPolicy?: RTCRtcpMuxPolicy;
      turnConfigured?: boolean;
    }>('/api/rtc/config'),

  verifyRoomPassword: (roomId: string, password: string) =>
    request<{ ok: boolean }>(`/api/rooms/${roomId}/verify-password`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  updateRoomSettings: (
    roomId: string,
    payload: {
      title?: string;
      announcement?: string;
      chatPermission?: 'anyone' | 'seated';
      micPermission?: 'anyone' | 'invite';
      giftPermission?: 'anyone' | 'seated' | 'off';
      entryEffectsEnabled?: boolean;
      roomFrameId?: string;
      maxSeats?: 8 | 10 | 12 | 13;
      password?: string;
      clearPassword?: boolean;
      superMic?: boolean;
      themeId?: string;
      coverUrl?: string;
      coverDataUrl?: string;
      tags?: string[];
      isActive?: boolean;
      gameEnabled?: boolean;
      gameType?: 'wheel' | 'crash' | 'slots';
      gameRoundSeconds?: number;
    }
  ) =>
    request<{ room: RoomDetail }>(`/api/rooms/${roomId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getRoomGameState: (roomId: string) =>
    request<{ gameState: RoomGameState | null }>(`/api/rooms/${roomId}/game-state`),

  placeRoomGameBet: (roomId: string, amount: number, choice: string) =>
    request<{ ok: boolean; user: UserProfile; gameState: RoomGameState }>(`/api/rooms/${roomId}/game/bet`, {
      method: 'POST',
      body: JSON.stringify({ amount, choice }),
    }),

  getRoomModeration: (roomId: string) =>
    request<{
      blocked: { user_id: string; username: string; unique_uid: string; avatar_url: string; created_at: string }[];
      kicks: { id: string; user_id: string; username: string; unique_uid: string; reason: string; created_at: string }[];
      participants: RoomParticipant[];
    }>(`/api/rooms/${roomId}/moderation`),

  getRoomVisitors: (roomId: string) =>
    request<{ visitors: RoomParticipant[]; listenerCount: number }>(`/api/rooms/${roomId}/visitors`),

  blockRoomUser: (roomId: string, targetQuery: string, reason?: string) =>
    request<{ ok: boolean; room?: RoomDetail }>(`/api/rooms/${roomId}/block`, {
      method: 'POST',
      body: JSON.stringify({ targetQuery, reason }),
    }),

  unblockRoomUser: (roomId: string, targetId: string) =>
    request<{ ok: boolean }>(`/api/rooms/${roomId}/block/${targetId}`, {
      method: 'DELETE',
    }),

  kickRoomUser: (roomId: string, targetUserId: string, mode: 'room' | 'seat' = 'room', reason?: string) =>
    request<{ ok: boolean; room?: RoomDetail }>(`/api/rooms/${roomId}/kick`, {
      method: 'POST',
      body: JSON.stringify({ targetUserId, mode, reason }),
    }),

  muteRoomUser: (roomId: string, targetUserId: string, isMuted: boolean) =>
    request<{ ok: boolean; room?: RoomDetail }>(`/api/rooms/${roomId}/mute`, {
      method: 'POST',
      body: JSON.stringify({ targetUserId, isMuted }),
    }),

  toggleRoomChatBan: (roomId: string, targetUserId: string, banned: boolean) =>
    request<{ ok: boolean; banned: boolean; bannedUserIds?: string[] }>(`/api/rooms/${roomId}/chat-ban`, {
      method: 'POST',
      body: JSON.stringify({ targetUserId, banned }),
    }),

  muteAllRoomMics: (roomId: string, isMuted: boolean) =>
    request<{ ok: boolean; room?: RoomDetail }>(`/api/rooms/${roomId}/mute-all`, {
      method: 'POST',
      body: JSON.stringify({ isMuted }),
    }),

  lockAllRoomMics: (roomId: string, isLocked: boolean) =>
    request<{ ok: boolean; room?: RoomDetail }>(`/api/rooms/${roomId}/lock-all`, {
      method: 'POST',
      body: JSON.stringify({ isLocked }),
    }),

  takeRoomSeat: (roomId: string, seatNumber: number) =>
    request<{ ok: boolean; room?: RoomDetail }>(`/api/rooms/${roomId}/seat/take`, {
      method: 'POST',
      body: JSON.stringify({ seatNumber }),
    }),

  leaveRoomSeat: (roomId: string) =>
    request<{ ok: boolean; room?: RoomDetail }>(`/api/rooms/${roomId}/seat/leave`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  muteRoomSeat: (roomId: string, seatNumber: number, isMuted: boolean) =>
    request<{ ok: boolean; room?: RoomDetail }>(`/api/rooms/${roomId}/seat/mute`, {
      method: 'POST',
      body: JSON.stringify({ seatNumber, isMuted }),
    }),

  lockRoomSeat: (roomId: string, seatNumber: number, isLocked: boolean) =>
    request<{ ok: boolean; room?: RoomDetail }>(`/api/rooms/${roomId}/seat/lock`, {
      method: 'POST',
      body: JSON.stringify({ seatNumber, isLocked }),
    }),

  getRoomContributions: (roomId: string, period: 'daily' | 'weekly' | 'monthly') =>
    request<{
      period: string;
      contributors: {
        id: string;
        unique_uid: string;
        username: string;
        avatar_url: string;
        vip_level: number;
        svip_level: number;
        user_level: number;
        total_coins: number;
      }[];
    }>(`/api/rooms/${roomId}/contributions?period=${period}`),

  getRoomCoinsJar: (roomId: string) =>
    request<{
      roomId: string;
      roomTitle: string;
      coinsJar: number;
      tasks: {
        taskKey: string;
        title: string;
        progress: number;
        target: number;
        rewardCoins: number;
        rewardExp: number;
        claimed: boolean;
      }[];
    }>(`/api/rooms/${roomId}/coins-jar`),

  getRoomRocketStatus: (roomId: string) =>
    request<RoomRocketStatusResponse>(`/api/rooms/${roomId}/rocket`),

  setRoomRole: (roomId: string, targetQuery: string, role: 'admin' | 'moderator' | 'remove') =>
    request<{ room: RoomDetail }>(`/api/rooms/${roomId}/roles`, {
      method: 'POST',
      body: JSON.stringify({ targetQuery, role }),
    }),

  inviteToRoom: (roomId: string, targetUserId: string) =>
    request<{ ok: boolean }>(`/api/rooms/${roomId}/invite`, {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),

  startPkBattle: (roomId: string, opponentName: string) =>
    request<{ room: RoomDetail }>(`/api/rooms/${roomId}/pk/start`, {
      method: 'POST',
      body: JSON.stringify({ opponentName }),
    }),

  // Lucky Games
  playGame: (payload: { gameId: string; bet: number; roomId?: string }) =>
    request<{
      user: UserProfile;
      gameId: string;
      bet: number;
      wonCoins: number;
      multiplier: number;
      symbols: string[];
      outcomeLabel: string;
    }>('/api/games/play', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  startCrashRound: (payload: { bet: number; roomId?: string; roundId?: string }) =>
    request<{
      roundId: string;
      crashPoint: number;
      bet: number;
      addedBet?: number;
      user: UserProfile;
    }>('/api/games/crash/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cashoutCrashRound: (payload: { roundId: string; multiplier: number }) =>
    request<{
      wonCoins: number;
      multiplier: number;
      user: UserProfile;
    }>('/api/games/crash/cashout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCrashLiveBets: () =>
    request<{
      bets: Array<{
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
      }>;
      activeCount: number;
      totalPool: number;
    }>('/api/games/crash/live-bets'),

  getLiveGameState: (gameKey: 'fruit77' | 'luckyfruit' | 'wheel' | 'delicious' | 'teenpatti') =>
    request<{
      state: {
        gameKey: 'fruit77' | 'luckyfruit' | 'wheel' | 'delicious' | 'teenpatti';
        roundNumber: number;
        phase: 'betting' | 'spinning' | 'result';
        serverNow: number;
        phaseStartedAt: number;
        phaseEndsAt: number;
        remainingSec: number;
        bettingDurationSec: number;
        poolTotals: Record<string, number>;
        history: string[];
        currentResult: {
          roundNumber: number;
          winnerId: string;
          winnerLabel: string;
          winnerEmoji?: string;
          multiplierApplied: number;
          sliceIndex?: number;
          bonusFruits?: Array<'watermelon' | 'plum'>;
          hands?: Record<
            'fish' | 'tiger' | 'crown',
            {
              cards: Array<{ rank: number; label: string; suit: 'S' | 'H' | 'D' | 'C' }>;
              category: number;
              handName: string;
              numericScore: number;
            }
          >;
        } | null;
        myBets: Record<string, number>;
        myPayout: { betCoins: number; wonCoins: number; netCoins: number } | null;
        payouts?: Record<string, { betCoins: number; wonCoins: number; netCoins: number }>;
      };
      user: UserProfile;
    }>(`/api/games/live/${encodeURIComponent(gameKey)}/state`),

  placeLiveGameBet: (
    gameKey: 'fruit77' | 'luckyfruit' | 'wheel' | 'delicious' | 'teenpatti',
    payload: {
      roomId?: string;
      bets: Record<string, number>;
      mode?: 'basic' | 'advanced';
    }
  ) =>
    request<{
      ok: boolean;
      state: {
        gameKey: 'fruit77' | 'luckyfruit' | 'wheel' | 'delicious' | 'teenpatti';
        roundNumber: number;
        phase: 'betting' | 'spinning' | 'result';
        serverNow: number;
        phaseStartedAt: number;
        phaseEndsAt: number;
        remainingSec: number;
        bettingDurationSec: number;
        poolTotals: Record<string, number>;
        history: string[];
        currentResult: {
          roundNumber: number;
          winnerId: string;
          winnerLabel: string;
          winnerEmoji?: string;
          multiplierApplied: number;
          sliceIndex?: number;
          bonusFruits?: Array<'watermelon' | 'plum'>;
          hands?: Record<
            'fish' | 'tiger' | 'crown',
            {
              cards: Array<{ rank: number; label: string; suit: 'S' | 'H' | 'D' | 'C' }>;
              category: number;
              handName: string;
              numericScore: number;
            }
          >;
        } | null;
        myBets: Record<string, number>;
        myPayout: { betCoins: number; wonCoins: number; netCoins: number } | null;
        payouts?: Record<string, { betCoins: number; wonCoins: number; netCoins: number }>;
      };
      user: UserProfile;
    }>(`/api/games/live/${encodeURIComponent(gameKey)}/bet`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  spinCircusWheel: (payload: {
    roomId?: string;
    mode: 'basic' | 'advanced';
    bets: Record<string, number>;
  }) =>
    request<{
      winnerId: string;
      multiplierApplied: number;
      wonCoins: number;
      totalBet: number;
      user: UserProfile;
    }>('/api/games/wheel/spin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  spinDeliciousWheel: (payload: {
    roomId?: string;
    bets: Record<string, number>;
  }) =>
    request<{
      winnerId: 'hotdog' | 'skewer' | 'chicken' | 'steak' | 'carrot' | 'corn' | 'cabbage' | 'tomato';
      multiplierApplied: number;
      wonCoins: number;
      totalBet: number;
      todayPrize: number;
      user: UserProfile;
    }>('/api/games/delicious/spin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDeliciousStatus: () =>
    request<{
      todayPrize: number;
      roundNumber: number;
      ranking: Array<{
        userId: string;
        uniqueUid: string;
        username: string;
        avatarUrl: string;
        totalWon: number;
      }>;
    }>('/api/games/delicious/status'),

  spinFruit77Wheel: (payload: {
    roomId?: string;
    bets: Record<string, number>;
  }) =>
    request<{
      sliceIndex: number;
      winnerId: 'watermelon' | '77' | 'plum';
      bonusFruits?: Array<'watermelon' | 'plum'>;
      multiplierApplied: number;
      wonCoins: number;
      totalBet: number;
      user: UserProfile;
    }>('/api/games/fruit77/spin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  refillDemoPoints: () =>
    request<{ user: UserProfile; demoPoints: number }>('/api/games/demo-refill', {
      method: 'POST',
    }),

  spinLuckyFruitJackpot: (payload: {
    roomId?: string;
    bets: Record<string, number>;
  }) =>
    request<{
      winnerFruit: 'lemon' | 'raspberry' | 'kiwi' | 'plum' | 'strawberry' | 'banana' | 'watermelon' | 'cherry';
      winnerLabel: string;
      winnerEmoji: string;
      multiplierApplied: number;
      wonCoins: number;
      totalBet: number;
      user: UserProfile;
    }>('/api/games/lucky-fruit/spin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getLuckyFruitStatus: () =>
    request<{ claimedToday: number; maxDailyClaims: number; remainingClaims: number }>(
      '/api/games/lucky-fruit/status'
    ),

  claimLuckyFruitJjjBonus: () =>
    request<{
      bonusCoins: number;
      claimedToday: number;
      maxDailyClaims: number;
      remainingClaims: number;
      user: UserProfile;
    }>('/api/games/lucky-fruit/jjj-bonus', {
      method: 'POST',
    }),

  playTeenPatti: (payload: {
    roomId?: string;
    bets: Record<string, number>;
  }) =>
    request<{
      hands: Record<
        'fish' | 'tiger' | 'crown',
        {
          cards: Array<{ rank: number; label: string; suit: 'S' | 'H' | 'D' | 'C' }>;
          category: number;
          handName: string;
          numericScore: number;
        }
      >;
      winnerHouse: 'fish' | 'tiger' | 'crown';
      payoutMultiplier: number;
      wonCoins: number;
      totalBet: number;
      user: UserProfile;
    }>('/api/games/teenpatti/play', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  spinLuckySlots: (payload: { roomId?: string; bet: number }) =>
    request<{
      grid: string[][];
      winningLines: number[];
      wonCoins: number;
      outcomeLabel: string;
      user: UserProfile;
    }>('/api/games/slots/spin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getGameBetHistory: () =>
    request<{
      history: import('../types').GameBetHistoryItem[];
    }>('/api/games/history'),

  getGameRoundWinners: (gameName: string) =>
    request<{
      winners: Array<{
        rank: number;
        userId: string;
        uniqueUid: string;
        username: string;
        avatarUrl: string;
        wonCoins: number;
        betCoins: number;
      }>;
    }>(`/api/games/round-winners?gameName=${encodeURIComponent(gameName)}`),

  joinGamePresence: (gameKey: string) =>
    request<{ ok: boolean }>('/api/games/presence/join', {
      method: 'POST',
      body: JSON.stringify({ gameKey }),
    }),

  leaveGamePresence: (gameKey: string) =>
    request<{ ok: boolean }>('/api/games/presence/leave', {
      method: 'POST',
      body: JSON.stringify({ gameKey }),
    }),

  // Store & My Items
  getStore: () =>
    request<{ items: StoreItem[]; inventory: InventoryItem[]; user: UserProfile }>('/api/store'),

  buyStoreItem: (itemId: string) =>
    request<{ user: UserProfile }>('/api/store/buy', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    }),

  equipStoreItem: (itemId: string, type: 'frame' | 'theme' | 'vehicle') =>
    request<{ user: UserProfile }>('/api/store/equip', {
      method: 'POST',
      body: JSON.stringify({ itemId, type }),
    }),

  // SVIP & Daily Bonus
  getSvip: () =>
    request<{ tiers: SvipTier[]; user: UserProfile; canClaimDailyBonus: boolean }>('/api/svip'),

  upgradeSvip: (level: number) =>
    request<{ user: UserProfile }>('/api/svip/upgrade', {
      method: 'POST',
      body: JSON.stringify({ level }),
    }),

  claimSvipDailyBonus: () =>
    request<{ user: UserProfile; bonusCoins: number }>('/api/svip/daily-bonus', {
      method: 'POST',
    }),

  // SVIP Frames Collection
  getFrames: () =>
    request<{
      frames: SvipFrameAsset[];
      svipLevel: number;
      selectedFrameId: string;
      frameStatus: string;
      frameEquipped: boolean;
    }>('/api/frames'),

  equipFrame: (frameId: string) =>
    request<{ user: UserProfile }>('/api/frames/equip', {
      method: 'POST',
      body: JSON.stringify({ frameId }),
    }),

  removeFrame: () =>
    request<{ user: UserProfile }>('/api/frames/remove', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  // CP & Friend Space
  getCpSpace: () =>
    request<{ relations: CpRelation[]; candidates: CompactUser[] }>('/api/cp'),

  inviteCp: (targetQuery: string, type: 'cp' | 'friend') =>
    request<{ id: string }>('/api/cp/invite', {
      method: 'POST',
      body: JSON.stringify({ targetQuery, type }),
    }),

  respondCp: (id: string, action: 'accept' | 'decline') =>
    request<{ status: string }>('/api/cp/respond', {
      method: 'POST',
      body: JSON.stringify({ id, action }),
    }),

  updateCpRing: (id: string, ringId: string) =>
    request<{ ok: boolean; ringId: string }>(`/api/cp/${id}/ring`, {
      method: 'POST',
      body: JSON.stringify({ ringId }),
    }),

  removeCp: (id: string) =>
    request<{ ok: boolean }>(`/api/cp/${id}`, {
      method: 'DELETE',
    }),

  // Families
  getFamilies: (q = '') =>
    request<{ families: FamilyItem[]; myMembers: FamilyMemberItem[]; user: UserProfile }>(
      `/api/families${q ? `?q=${encodeURIComponent(q)}` : ''}`
    ),

  createFamily: (name: string, description: string, avatarDataUrl?: string, country?: string) =>
    request<{ id: string; code: string; avatarUrl?: string; country?: string; user: UserProfile }>('/api/families', {
      method: 'POST',
      body: JSON.stringify({ name, description, avatarDataUrl, country }),
    }),

  uploadFamilyAvatar: (familyId: string, dataUrl: string) =>
    request<{ ok: boolean; avatarUrl: string }>(`/api/families/${encodeURIComponent(familyId)}/avatar`, {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  updateFamilyDetails: (familyId: string, name: string, description: string, country?: string) =>
    request<{ ok: boolean; name: string; description: string; country?: string }>(`/api/families/${encodeURIComponent(familyId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name, description, country }),
    }),

  setFamilyAdmin: (familyId: string, userId: string, isAdmin: boolean) =>
    request<{ ok: boolean; userId: string; role: string; adminCount: number; maxAdmins: number }>(
      `/api/families/${encodeURIComponent(familyId)}/admins`,
      {
        method: 'POST',
        body: JSON.stringify({ userId, isAdmin }),
      }
    ),

  joinFamily: (familyId: string) =>
    request<{ user: UserProfile }>(`/api/families/${familyId}/join`, {
      method: 'POST',
    }),

  leaveFamily: () =>
    request<{ user: UserProfile }>('/api/families/leave', {
      method: 'POST',
    }),

  getFamilyWeeklyRanking: () =>
    request<FamilyWeeklyRankingResponse>('/api/families/weekly-ranking'),

  claimFamilyWeeklyReward: () =>
    request<{ user: UserProfile; rank: number; coinsAwarded: number; weekKey: string }>(
      '/api/families/weekly-ranking/claim',
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    ),

  // Custom 4-Digit ID Store (20M Coins • 15 Days)
  getCustomUids: (q = '') =>
    request<{ priceCoins: number; durationDays?: number; userCurrentUid: string; offers: CustomUidOffer[] }>(
      `/api/store/custom-ids${q ? `?q=${encodeURIComponent(q)}` : ''}`
    ),

  buyCustomUid: (uidDigits: string) =>
    request<{ user: UserProfile; newUid: string; oldUid: string; expiresAt?: number; durationDays?: number }>('/api/store/custom-ids/buy', {
      method: 'POST',
      body: JSON.stringify({ uidDigits }),
    }),

  // Recharge Event & Rewards
  getRechargeEvent: () =>
    request<{
      event?: RechargeEventConfig;
      rechargedTotal: number;
      newlyDelivered?: string[];
      tiers: RechargeEventTier[];
    }>('/api/events/recharge'),

  claimRechargeEvent: (tierKey: string) =>
    request<{ user: UserProfile; rewardCoins: number; newlyDelivered?: string[] }>('/api/events/recharge/claim', {
      method: 'POST',
      body: JSON.stringify({ tierKey }),
    }),

  getWeeklySenderEvent: () =>
    request<WeeklySenderEventData>('/api/events/weekly-sender'),

  claimWeeklySenderReward: () =>
    request<{
      user: UserProfile;
      rank: 1 | 2 | 3;
      coinsAwarded: number;
      unlockedItems: string[];
      eventPayload?: EndedEventPayload;
    }>('/api/events/weekly-sender/claim', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  settleWeeklySenderEvent: () =>
    request<{
      eventPayload: EndedEventPayload;
      newlyDistributedCount: number;
      user: UserProfile;
    }>('/api/events/weekly-sender/settle', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  earnCash: (diamonds: number) =>
    request<{ user: UserProfile; usdEarned: number }>('/api/rewards/earn-cash', {
      method: 'POST',
      body: JSON.stringify({ diamonds }),
    }),

  claimInviteShareBonus: () =>
    request<{ user: UserProfile; bonusCoins: number }>('/api/rewards/invite-share', {
      method: 'POST',
    }),

  // Gifts, Wallet, VIP
  getGifts: () => request<{ gifts: GiftItem[]; customGiftConfig?: CustomGiftConfig }>('/api/gifts'),

  getWallet: () =>
    request<{
      user: UserProfile;
      coinPackages: CoinPackage[];
      vipPackages: VipPackage[];
      transactions: TransactionRecord[];
      giftHistory: GiftHistoryRecord[];
      orders: PaymentOrder[];
      coinSellers?: PublicCoinSeller[];
    }>('/api/wallet'),

  getCoinSellers: () =>
    request<{ sellers: PublicCoinSeller[] }>('/api/wallet/sellers'),

  // Offline Coin Seller Dashboard (Authenticated Seller)
  sellerGetMe: () =>
    request<SellerDashboardMe>('/api/seller/me'),

  sellerSetupPassword: (password: string) =>
    request<{ ok: boolean; sellerToken: string }>('/api/seller/setup-password', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  sellerLogin: (password: string) =>
    request<{ ok: boolean; sellerToken: string }>('/api/seller/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  sellerChangePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/seller/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  sellerUpdateProfile: (payload: { whatsappNumber: string }) =>
    request<{ ok: boolean; whatsappNumber: string }>('/api/seller/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  sellerSetBalanceVisibility: (hideBalance: boolean) =>
    request<{ ok: boolean; hideBalance: boolean; user: UserProfile }>('/api/seller/balance-visibility', {
      method: 'PATCH',
      body: JSON.stringify({ hideBalance }),
    }),

  sellerLookupReceiver: (uid: string) =>
    request<{
      user: {
        id: string;
        uniqueUid: string;
        username: string;
        avatarUrl: string;
        country: string;
        svipLevel: number;
        userLevel: number;
      };
    }>(`/api/seller/lookup-receiver?uid=${encodeURIComponent(uid)}`),

  sellerTransferCoins: (payload: { receiverUid: string; amount: number; note?: string }) =>
    request<{
      ok: boolean;
      transaction: CoinSellerTransaction;
      sellerCoinsRemaining: number;
      orders3d: number;
    }>('/api/seller/transfer', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createOrder: (packageId: string, provider: string, txReference?: string, accountInfo?: string) =>
    request<{
      order: {
        id: string;
        packageName: string;
        coinsAmount: number;
        amountDisplay: string;
        provider: string;
        txReference: string;
        accountInfo: string;
        status: string;
        verificationSignature: string;
        requiresLiveGatewayKeys: boolean;
      };
    }>('/api/wallet/create-order', {
      method: 'POST',
      body: JSON.stringify({ packageId, provider, txReference, accountInfo }),
    }),

  verifyOrder: (orderId: string, verificationSignature: string) =>
    request<{
      user: UserProfile;
      verifiedOrderId: string;
      svipPointsAdded: number;
      svipNewlyUnlocked: boolean;
      unlockedSvipLevel: number;
    }>('/api/wallet/verify-order', {
      method: 'POST',
      body: JSON.stringify({ orderId, verificationSignature }),
    }),

  exchangeDiamonds: (diamonds: number, all = false) =>
    request<{ user: UserProfile; coinsEarned: number; diamondsUsed?: number }>('/api/wallet/exchange', {
      method: 'POST',
      body: JSON.stringify(all ? { all: true } : { diamonds }),
    }),

  sendGift: (payload: {
    roomId: string;
    receiverId?: string;
    sendToAllMics?: boolean;
    comboCount?: number;
    giftId: string;
    pkSide?: 'A' | 'B';
    quantity?: number;
  }) =>
    request<{
      user: UserProfile;
      room: RoomDetail;
      leveledUp: boolean;
      previousLevel: number;
      newLevel: number;
      expEarned: number;
      allMics?: boolean;
      recipientCount?: number;
      comboCount?: number;
      totalCost?: number;
      isLucky?: boolean;
      luckyMultiplier?: number;
      luckyBackupCoins?: number;
      rocketLaunch?: import('../types').RoomRocketLaunchEvent | null;
    }>('/api/gifts/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createCustomGift: (payload: {
    name: string;
    mediaType: 'image' | 'video';
    dataUrl: string;
    durationSeconds?: number;
    sendPrice?: number;
  }) =>
    request<{
      gift: GiftItem;
      user: UserProfile;
    }>('/api/gifts/custom', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  purchaseVip: (packageId: string) =>
    request<{ user: UserProfile }>('/api/vip/purchase', {
      method: 'POST',
      body: JSON.stringify({ packageId }),
    }),

  // Rewards
  getRewards: () => request<RewardSummary>('/api/rewards'),

  dailyCheckIn: () =>
    request<{
      user: UserProfile;
      rewardCoins: number;
      normalCoins?: number;
      svipBonusCoins?: number;
      svipLevel?: number;
      rewardFrame?: { id: string; name: string; assetUrl: string; durationDays: number } | null;
      streakDays: number;
      nextResetAtMs?: number;
      nextResetInMs?: number;
    }>('/api/rewards/checkin', {
      method: 'POST',
    }),

  claimTask: (taskKey: string) =>
    request<{ user: UserProfile }>('/api/rewards/claim-task', {
      method: 'POST',
      body: JSON.stringify({ taskKey }),
    }),

  // Messaging, Friends & Notifications
  getMessageThreads: () => request<{ threads: MessageThread[] }>('/api/messages/threads'),

  getMessagesWithUser: (otherUserId: string) =>
    request<{ messages: PrivateMessage[]; peer: UserProfile }>(`/api/messages/${otherUserId}`),

  sendDirectMessage: (
    otherUserId: string,
    message: string,
    opts?: { messageType?: 'text' | 'voice' | 'image'; mediaUrl?: string; durationSec?: number }
  ) =>
    request<{ message: PrivateMessage }>(`/api/messages/${otherUserId}`, {
      method: 'POST',
      body: JSON.stringify({
        message,
        messageType: opts?.messageType || 'text',
        mediaUrl: opts?.mediaUrl || '',
        durationSec: opts?.durationSec || 0,
      }),
    }),

  getFriendRequests: () =>
    request<{ incoming: FriendRequestItem[]; friends: CompactUser[] }>('/api/friends/requests'),

  sendFriendRequest: (receiverId: string) =>
    request<{ id: string }>('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify({ receiverId }),
    }),

  respondFriendRequest: (requestId: string, action: 'accept' | 'decline') =>
    request<{ status: string }>('/api/friends/respond', {
      method: 'POST',
      body: JSON.stringify({ requestId, action }),
    }),

  getNotifications: () => request<{ notifications: NotificationItem[] }>('/api/notifications'),

  markNotificationsRead: () =>
    request<{ ok: boolean }>('/api/notifications/read', { method: 'POST' }),

  // System Integrations & Admin
  getIntegrations: () => request<IntegrationStatus>('/api/system/integrations'),

  unlockAdminPanel: (email: string, password: string) =>
    request<{ adminToken: string; adminRole: AdminPanelRole; adminEmail?: string; permissions?: AddmanPermissions }>(
      '/api/admin/unlock',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }
    ),

  getAdminAccount: () =>
    request<{ adminEmail: string; adminRole: AdminPanelRole }>('/api/admin/account'),

  changeAdminPassword: (oldPassword: string, newPassword: string, confirmPassword: string) =>
    request<{ ok: boolean; message: string }>('/api/admin/change-password', {
      method: 'POST',
      body: JSON.stringify({ oldPassword, newPassword, confirmPassword }),
    }),

  changeAdminPasswordByCredentials: (
    email: string,
    oldPassword: string,
    newPassword: string,
    confirmPassword: string
  ) =>
    request<{ ok: boolean; message: string }>('/api/admin/change-password-by-credentials', {
      method: 'POST',
      body: JSON.stringify({ email, oldPassword, newPassword, confirmPassword }),
    }),

  getAdminOverview: () =>
    request<{
      adminRole?: AdminPanelRole;
      permissions?: AddmanPermissions;
      users: AdminUserRecord[];
      rooms: Record<string, unknown>[];
      gifts: GiftItem[];
      vipPackages: VipPackage[];
      orders: PaymentOrder[];
    }>('/api/admin/overview'),

  adminAssignTempBadge: (
    userId: string,
    badgeType: 'cs' | 'official' | 'guide',
    hours: 0 | 24 | 48 | 168 | 720 | -1,
    equipFrame = true
  ) =>
    request<{ ok: boolean; user: UserProfile; assignedSpecialUid?: string | null }>(`/api/admin/users/${userId}/temp-badge`, {
      method: 'POST',
      body: JSON.stringify({ badgeType, hours, equipFrame }),
    }),

  adminGetSettings: () =>
    request<{ settings: AdminAppSettings }>('/api/admin/settings'),

  adminUpdateSettings: (settings: Partial<AdminAppSettings>) =>
    request<{ settings: AdminAppSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  adminGetAuditLogs: () =>
    request<{ logs: AdminAuditLogItem[] }>('/api/admin/audit-logs'),

  approvePaymentOrder: (orderId: string, note?: string) =>
    request<{
      ok: boolean;
      orderId: string;
      svipNewlyUnlocked: boolean;
      svipPointsAdded?: number;
      unlockedSvipLevel?: number;
      user?: UserProfile;
    }>(
      `/api/admin/orders/${orderId}/approve`,
      {
        method: 'POST',
        body: JSON.stringify({ note }),
      }
    ),

  rejectPaymentOrder: (orderId: string, note?: string) =>
    request<{ ok: boolean; orderId: string }>(`/api/admin/orders/${orderId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  adminUpdateUser: (
    userId: string,
    payload: {
      role?: 'user' | 'admin';
      isBanned?: boolean;
      banReason?: string;
      banHours?: number;
      coinsAdjust?: number;
      svipLevel?: number;
      selectedFrameId?: string;
      frameEquipped?: boolean;
      superAdminBadge?: boolean;
    }
  ) =>
    request<{
      user: UserProfile;
      svipPointsAdded?: number;
      svipNewlyUnlocked?: boolean;
      unlockedSvipLevel?: number;
    }>(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminGrantSuperAdminFrame: (userQuery: string, enabled: boolean) =>
    request<{ ok: boolean; user: UserProfile; enabled: boolean; assignedSpecialUid?: string | null }>('/api/admin/super-admin-frame', {
      method: 'POST',
      body: JSON.stringify({ userQuery, enabled }),
    }),

  adminGetOfficialFrameHolders: () =>
    request<{
      holders: Array<{
        id: string;
        uniqueUid: string;
        username: string;
        avatarUrl: string;
        svipLevel: number;
        officialBadgeUntil: number;
      }>;
    }>('/api/admin/official-frame/holders'),

  adminGrantOfficialFrame: (userQuery: string, enabled: boolean, hours?: 0 | 24 | 48 | 168 | 720 | -1) =>
    request<{ ok: boolean; user: UserProfile; enabled: boolean; assignedSpecialUid?: string | null }>('/api/admin/official-frame', {
      method: 'POST',
      body: JSON.stringify({ userQuery, enabled, hours }),
    }),

  adminAssignSpecialUid: (userId: string, customUid: string) =>
    request<{ ok: boolean; user: UserProfile; assignedSpecialUid: string }>(`/api/admin/users/${userId}/special-uid`, {
      method: 'POST',
      body: JSON.stringify({ customUid }),
    }),

  adminGetFrames: () => request<{ frames: SvipFrameAsset[] }>('/api/admin/frames'),

  adminCreateFrame: (payload: {
    name: string;
    svipLevel: number;
    primaryColor?: string;
    glowColor?: string;
    animationStyle?: string;
    isEnabled?: boolean;
    assetUrl?: string;
    assetDataUrl?: string;
  }) =>
    request<{ frame: SvipFrameAsset }>('/api/admin/frames', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateFrame: (
    frameId: string,
    payload: {
      name?: string;
      svipLevel?: number;
      primaryColor?: string;
      glowColor?: string;
      animationStyle?: string;
      isEnabled?: boolean;
      assetUrl?: string;
      assetDataUrl?: string;
    }
  ) =>
    request<{ frame: SvipFrameAsset }>(`/api/admin/frames/${frameId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminDeleteFrame: (frameId: string) =>
    request<{ ok: boolean }>(`/api/admin/frames/${frameId}`, {
      method: 'DELETE',
    }),

  adminGetBanners: () => request<{ banners: HomeBannerItem[] }>('/api/admin/banners'),

  adminUploadBanner: (
    imageDataUrl: string,
    meta?: {
      title?: string;
      description?: string;
      bannerType?: 'weekly_star' | 'recharge_event' | 'room_target' | 'christmas_event' | 'custom';
      targetView?: 'weekly_star' | 'recharge_event' | 'room_target' | 'christmas_event' | 'none';
      status?: 'draft' | 'published';
    }
  ) =>
    request<{ banners: HomeBannerItem[]; created: HomeBannerItem[] }>('/api/admin/banners', {
      method: 'POST',
      body: JSON.stringify({ imageDataUrl, ...(meta || {}) }),
    }),

  adminUploadBanners: async (dataUrls: string[]) => {
    let latestBanners: HomeBannerItem[] = [];
    const created: HomeBannerItem[] = [];
    for (const dataUrl of dataUrls) {
      const res = await request<{ banners: HomeBannerItem[]; created: HomeBannerItem[] }>('/api/admin/banners', {
        method: 'POST',
        body: JSON.stringify({ imageDataUrl: dataUrl }),
      });
      latestBanners = res.banners;
      if (Array.isArray(res.created)) {
        created.push(...res.created);
      }
    }
    return { banners: latestBanners, created };
  },

  adminUpdateBanner: (
    bannerId: string,
    payload: {
      isActive?: boolean;
      displayOrder?: number;
      imageDataUrl?: string;
      title?: string;
      description?: string;
      bannerType?: 'weekly_star' | 'recharge_event' | 'room_target' | 'christmas_event' | 'custom';
      targetView?: 'weekly_star' | 'recharge_event' | 'room_target' | 'christmas_event' | 'none';
      status?: 'draft' | 'published';
    }
  ) =>
    request<{ banner: HomeBannerItem; banners: HomeBannerItem[] }>(`/api/admin/banners/${bannerId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getChristmasEvent: () =>
    request<{
      event: {
        id: string;
        title: string;
        subtitle: string;
        bannerUrl: string;
        themeId: string;
        themeItemId: string;
        themeName: string;
        themePreviewUrl: string;
        autoDistributeSchedule?: string;
      };
      weekKey: string;
      weekEndsAt: number;
      featuredGifts: Array<{
        id: string;
        name: string;
        price: number;
        type: 'video' | 'photo';
        icon: string;
        videoUrl: string;
        tag: string;
      }>;
      rankRewards: Array<{
        rank: 1 | 2 | 3;
        title: string;
        coins: number;
        frameId: string;
        frameName: string;
        frameUrl: string;
        themeName: string;
        themeDays: number;
        badge: string;
      }>;
      leaderboard: Array<{
        rank: number;
        id: string;
        unique_uid: string;
        username: string;
        avatar_url: string;
        vip_level: number;
        svip_level: number;
        user_level: number;
        name_color: string;
        equipped_frame: string;
        selected_frame_id: string;
        frame_equipped: number;
        christmas_coins: number;
        christmas_gift_count: number;
      }>;
      myRank: number | null;
      myChristmasCoins: number;
      myChristmasGiftsCount: number;
      giftedCoins: number;
      ownsChristmasTheme: boolean;
      userRooms: Array<{ id: string; title: string; theme: string }>;
      pastPayouts: Array<{
        week_key: string;
        rank: number;
        user_id: string;
        coins_awarded: number;
        frame_id: string;
        distributed_at: string;
        username: string;
        unique_uid: string;
        avatar_url: string;
      }>;
    }>('/api/events/christmas'),

  claimChristmasEvent: (tierKey: string) =>
    request<{ ok: boolean; user: UserProfile; bonusCoins: number; themeDays: number; message: string }>(
      '/api/events/christmas/claim',
      {
        method: 'POST',
        body: JSON.stringify({ tierKey }),
      }
    ),

  applyChristmasTheme: () =>
    request<{ ok: boolean; updatedRooms: number; message: string }>('/api/events/christmas/apply-theme', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  adminDeleteBanner: (bannerId: string) =>
    request<{ ok: boolean; banners: HomeBannerItem[] }>(`/api/admin/banners/${bannerId}`, {
      method: 'DELETE',
    }),

  getSplashBanner: () =>
    request<{
      banner: {
        enabled: boolean;
        imageUrl: string;
        title: string;
        durationSec: number;
        updatedAt: string;
      } | null;
    }>('/api/splash-banner'),

  adminSaveSplashBanner: (payload: {
    imageDataUrl?: string;
    imageUrl?: string;
    title?: string;
    enabled?: boolean;
  }) =>
    request<{
      banner: {
        enabled: boolean;
        imageUrl: string;
        title: string;
        durationSec: number;
        updatedAt: string;
      };
    }>('/api/admin/splash-banner', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminDeleteSplashBanner: () =>
    request<{ ok: boolean; banner: null }>('/api/admin/splash-banner', {
      method: 'DELETE',
    }),

  adminGetVipEntries: () => request<{ entries: VipEntryConfig[] }>('/api/admin/vip-entries'),

  adminUpdateVipEntry: (
    vipLevel: number,
    payload: {
      entryName?: string;
      subtitle?: string;
      duration?: number;
      soundVolume?: number;
      enabled?: boolean;
      resetMedia?: 'image' | 'video' | 'sound';
    }
  ) =>
    request<{ entry: VipEntryConfig; entries: VipEntryConfig[] }>(`/api/admin/vip-entries/${vipLevel}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminUploadVipEntryMedia: async (
    vipLevel: number,
    mediaType: 'image' | 'video' | 'sound',
    file: File
  ): Promise<{ url: string; entry: VipEntryConfig; entries: VipEntryConfig[] }> => {
    const token = getAuthToken();
    const adminToken = getAdminPanelToken();
    const headers: Record<string, string> = {
      'Content-Type': file.type || 'application/octet-stream',
      'x-vip-media-kind': mediaType,
      'x-vip-filename': encodeURIComponent(file.name || `${mediaType}.bin`),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (adminToken) headers['x-admin-code-token'] = adminToken;

    const res = await fetch(
      `/api/admin/vip-entries/${vipLevel}/upload?mediaType=${encodeURIComponent(mediaType)}`,
      {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers,
        body: file,
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      url?: string;
      entry?: VipEntryConfig;
      entries?: VipEntryConfig[];
    };
    if (!res.ok || !data.entry) {
      throw new ApiError(data.error || `Upload failed (${res.status})`, res.status);
    }
    return {
      url: data.url || '',
      entry: data.entry,
      entries: data.entries || [],
    };
  },

  adminSendCoins: (targetUserId: string, amount: number, note?: string) =>
    request<{
      ok: boolean;
      user: UserProfile;
      sentAmount: number;
      targetUid: string;
      targetUsername: string;
      svipPointsAdded?: number;
      svipNewlyUnlocked?: boolean;
      unlockedSvipLevel?: number;
    }>('/api/admin/send-coins', {
      method: 'POST',
      body: JSON.stringify({ targetUserId, amount, note }),
    }),

  adminCreateRoom: (payload: {
    title: string;
    ownerUid?: string;
    category?: string;
    country?: string;
    language?: string;
    maxSeats?: 8 | 10 | 12 | 13;
    themeId?: string;
    coverDataUrl?: string;
    isFeatured?: boolean;
    tags?: string[];
  }) =>
    request<{ room: RoomDetail }>('/api/admin/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateRoom: (roomId: string, payload: { isActive?: boolean; isFeatured?: boolean; isPinned?: boolean }) =>
    request<{ ok: boolean }>(`/api/admin/rooms/${roomId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminSetAdminBadge: (userQuery: string, enabled: boolean) =>
    request<{ ok: boolean; user: UserProfile; enabled: boolean; assignedSpecialUid?: string | null }>(
      '/api/admin/admin-badge',
      {
        method: 'POST',
        body: JSON.stringify({ userQuery, enabled }),
      }
    ),

  // Super Admin Console Panel (strictly for Super Admin Tag holders)
  superAdminConsoleSearch: (q = '') =>
    request<{ users: UserProfile[] }>(`/api/super-admin-console/search?q=${encodeURIComponent(q)}`),

  superAdminConsoleBan48h: (userId: string, reason?: string) =>
    request<{ ok: boolean; user: UserProfile }>(`/api/super-admin-console/users/${encodeURIComponent(userId)}/ban-48h`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  superAdminConsoleUnban: (userId: string) =>
    request<{ ok: boolean; user: UserProfile }>(`/api/super-admin-console/users/${encodeURIComponent(userId)}/unban`, {
      method: 'POST',
    }),

  superAdminConsoleRemoveDp: (userId: string) =>
    request<{ ok: boolean; user: UserProfile }>(`/api/super-admin-console/users/${encodeURIComponent(userId)}/remove-dp`, {
      method: 'POST',
    }),

  superAdminConsoleSetOfficial: (userId: string, enabled: boolean) =>
    request<{ ok: boolean; user: UserProfile; assignedSpecialUid?: string | null }>(
      `/api/super-admin-console/users/${encodeURIComponent(userId)}/official`,
      {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      }
    ),

  superAdminConsoleSetCsFrame: (userId: string, enabled: boolean) =>
    request<{ ok: boolean; user: UserProfile; assignedSpecialUid?: string | null }>(
      `/api/super-admin-console/users/${encodeURIComponent(userId)}/cs-frame`,
      {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      }
    ),

  superAdminConsoleUpdateProfile: (userId: string, payload: { country?: string; gender?: string }) =>
    request<{ ok: boolean; user: UserProfile }>(`/api/super-admin-console/users/${encodeURIComponent(userId)}/profile`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminCreateGift: (payload: {
    name: string;
    icon?: string;
    dataUrl?: string;
    videoUrl?: string;
    coinPrice: number;
    diamondReward?: number;
    expReward?: number;
    category?: string;
    animationType?: string;
    isLucky?: boolean;
  }) =>
    request<{ id: string; icon?: string; videoUrl?: string }>('/api/admin/gifts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateGift: (
    giftId: string,
    payload: {
      isActive?: boolean;
      coinPrice?: number;
      name?: string;
      icon?: string;
      dataUrl?: string;
      videoUrl?: string;
      category?: string;
      animationType?: string;
      isLucky?: boolean;
    }
  ) =>
    request<{ ok: boolean }>(`/api/admin/gifts/${giftId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminCreateVip: (payload: {
    tierLevel: number;
    name: string;
    diamondPrice: number;
    perks?: string;
  }) =>
    request<{ id: string }>('/api/admin/vip', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateVip: (vipId: string, payload: { diamondPrice?: number; isActive?: boolean }) =>
    request<{ ok: boolean }>(`/api/admin/vip/${vipId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Admin Offline Coin Seller Management
  adminGetCoinSellers: () =>
    request<{
      sellers: Array<{
        id: string;
        uniqueUid: string;
        username: string;
        avatarUrl: string;
        country: string;
        svipLevel: number;
        userLevel: number;
        whatsappNumber: string;
        orders3d: number;
        sellerCoins: number;
        sellerAssignedTotal: number;
        totalTransferred: number;
        isFrozen: boolean;
        hasPassword: boolean;
        addedAt: string;
      }>;
      transactions: CoinSellerTransaction[];
    }>('/api/admin/coin-sellers'),

  adminSaveCoinSeller: (payload: {
    userQuery: string;
    whatsappNumber: string;
    orders3d?: number;
    initialCoins?: number;
    initialPassword?: string;
  }) =>
    request<{ ok: boolean; user: UserProfile }>('/api/admin/coin-sellers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminRemoveCoinSeller: (userId: string) =>
    request<{ ok: boolean; user?: UserProfile }>(`/api/admin/coin-sellers/${userId}`, {
      method: 'DELETE',
    }),

  adminAdjustSellerCoins: (
    userId: string,
    amount: number,
    mode: 'add' | 'deduct' | 'set' = 'add',
    note?: string
  ) =>
    request<{ ok: boolean; sellerCoins: number; sellerAssignedTotal: number; user?: UserProfile }>(
      `/api/admin/coin-sellers/${userId}/coins`,
      {
        method: 'POST',
        body: JSON.stringify({ amount, mode, note }),
      }
    ),

  adminToggleSellerFreeze: (userId: string, frozen: boolean) =>
    request<{ ok: boolean; frozen: boolean; user?: UserProfile }>(`/api/admin/coin-sellers/${userId}/freeze`, {
      method: 'POST',
      body: JSON.stringify({ frozen }),
    }),

  adminResetSellerPassword: (userId: string, newPassword?: string) =>
    request<{ ok: boolean; cleared: boolean }>(`/api/admin/coin-sellers/${userId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }),

  // Rocket System Admin Config & Launch
  getRocketConfig: () =>
    request<{
      config: import('../types').RocketAdminConfig;
      defaults: import('../types').RocketAdminConfig;
    }>('/api/rocket/config'),

  launchReadyRocket: (roomId: string) =>
    request<{
      ok: boolean;
      launchEvent: import('../types').RoomRocketLaunchEvent;
      status: import('../types').RoomRocketStatusResponse;
    }>(`/api/rooms/${roomId}/rocket/launch`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  adminGetRocketConfig: () =>
    request<{
      config: import('../types').RocketAdminConfig;
      defaults: import('../types').RocketAdminConfig;
    }>('/api/admin/rocket-config'),

  adminUpdateRocketConfig: (payload: Partial<import('../types').RocketAdminConfig>) =>
    request<{
      ok: boolean;
      config: import('../types').RocketAdminConfig;
    }>('/api/admin/rocket-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminResetRocketConfig: () =>
    request<{
      ok: boolean;
      config: import('../types').RocketAdminConfig;
    }>('/api/admin/rocket-config/reset', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  adminUploadRocketTierVideo: async (tier: number, file: File) => {
    const token = getAuthToken();
    const adminToken = getAdminPanelToken();
    const headers: Record<string, string> = {
      'Content-Type': file.type || 'video/mp4',
      'x-device-id': getOrCreateDeviceId(),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (adminToken) headers['x-admin-code-token'] = adminToken;
    const res = await fetch(`/api/admin/rocket-config/tier/${tier}/video`, {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: file,
    });
    const parsed = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      videoUrl?: string;
      config?: import('../types').RocketAdminConfig;
      error?: string;
    };
    if (!res.ok || !parsed.config) {
      throw new ApiError(parsed.error || `Video upload failed (${res.status})`, res.status);
    }
    return { ok: true, videoUrl: String(parsed.videoUrl || ''), config: parsed.config };
  },

  adminDeleteRocketTierVideo: (tier: number) =>
    request<{
      ok: boolean;
      config: import('../types').RocketAdminConfig;
    }>(`/api/admin/rocket-config/tier/${tier}/video`, {
      method: 'DELETE',
    }),

  adminCloudRestoreAll: (payload: {
    users: unknown[];
    rooms: unknown[];
    media: unknown[];
  }) =>
    request<{
      ok: boolean;
      restoredUsers: number;
      updatedUsers: number;
      restoredRooms: number;
      restoredMedia: number;
      staleUsersToClean?: Array<Record<string, unknown>>;
    }>('/api/admin/cloud-restore-all', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminCloudBootstrap: (payload: {
    users: unknown[];
    rooms: unknown[];
    media: unknown[];
  }) =>
    request<{
      ok: boolean;
      restoredUsers: number;
      updatedUsers: number;
      restoredRooms: number;
      restoredMedia: number;
      staleUsersToClean?: Array<Record<string, unknown>>;
    }>('/api/auth/admin-cloud-bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Room Sport Target & Private My Room Target
  getRoomTargets: () =>
    request<{ config: RoomTargetsConfig; weekKey: string; weekEndsAt: number }>('/api/room-targets'),

  getMyRoomTargets: () =>
    request<{ targets: MyRoomTargetProgress[] }>('/api/rooms/my-targets'),

  getRoomTargetProgress: (roomId: string) =>
    request<{ progress: MyRoomTargetProgress }>(`/api/rooms/${roomId}/target-progress`),

  getDailyCheckinConfig: () =>
    request<{ config: DailyCheckinConfig }>('/api/daily-checkin/config'),

  getRewardHistory: () =>
    request<{ deliveries: RewardDeliveryRecord[] }>('/api/rewards/history'),

  // Master Admin Controls (Permissions, Recharge Event, Weekly Star, Room Targets, Daily Check-in, Asset Library, Reward History, Custom Gift Rules)
  adminGetPermissions: () =>
    request<{ permissions: AddmanPermissions }>('/api/admin/permissions'),

  adminUpdatePermissions: (permissions: Partial<AddmanPermissions>) =>
    request<{ ok: boolean; permissions: AddmanPermissions }>('/api/admin/permissions', {
      method: 'PUT',
      body: JSON.stringify(permissions),
    }),

  adminGetRechargeEvent: () =>
    request<{ published: RechargeEventConfig; draft: RechargeEventConfig | null }>('/api/admin/events/recharge'),

  adminSaveRechargeEvent: (config: Partial<RechargeEventConfig>, mode: 'draft' | 'publish') =>
    request<{ ok: boolean; published: RechargeEventConfig; draft: RechargeEventConfig | null }>(
      '/api/admin/events/recharge',
      {
        method: 'PUT',
        body: JSON.stringify({ config, mode }),
      }
    ),

  adminGetWeeklyStar: () =>
    request<{ published: WeeklyStarConfig; draft: WeeklyStarConfig | null }>('/api/admin/events/weekly-star'),

  adminSaveWeeklyStar: (config: Partial<WeeklyStarConfig>, mode: 'draft' | 'publish') =>
    request<{ ok: boolean; published: WeeklyStarConfig; draft: WeeklyStarConfig | null }>(
      '/api/admin/events/weekly-star',
      {
        method: 'PUT',
        body: JSON.stringify({ config, mode }),
      }
    ),

  adminSettleWeeklyStar: () =>
    request<{ ok: boolean; settled: number; eventPayload: EndedEventPayload }>('/api/admin/events/weekly-star/settle', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  adminGetRoomTargets: () =>
    request<{
      published: RoomTargetsConfig;
      draft: RoomTargetsConfig | null;
      roomProgressList: MyRoomTargetProgress[];
      payouts: Array<{
        id: string;
        week_key: string;
        room_id: string;
        room_title?: string;
        owner_id: string;
        owner_name?: string;
        owner_uid?: string;
        target_level: number;
        room_coins: number;
        room_visitors: number;
        owner_coins: number;
        partner_coins: number;
        partner_count: number;
        status: string;
        created_at: string;
      }>;
    }>('/api/admin/room-targets'),

  adminSaveRoomTargets: (config: Partial<RoomTargetsConfig>, mode: 'draft' | 'publish') =>
    request<{ ok: boolean; published: RoomTargetsConfig; draft: RoomTargetsConfig | null }>(
      '/api/admin/room-targets',
      {
        method: 'PUT',
        body: JSON.stringify({ config, mode }),
      }
    ),

  adminSettleRoomTargets: (payload?: { weekKey?: string; roomId?: string }) =>
    request<{ ok: boolean; weekKey: string; settledRooms: number; totalCoinsPaid: number }>(
      '/api/admin/room-targets/settle',
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }
    ),

  adminGetDailyCheckin: () =>
    request<{ published: DailyCheckinConfig; draft: DailyCheckinConfig | null }>('/api/admin/daily-checkin'),

  adminSaveDailyCheckin: (config: Partial<DailyCheckinConfig>, mode: 'draft' | 'publish') =>
    request<{ ok: boolean; published: DailyCheckinConfig; draft: DailyCheckinConfig | null }>(
      '/api/admin/daily-checkin',
      {
        method: 'PUT',
        body: JSON.stringify({ config, mode }),
      }
    ),

  adminGetAssets: (category?: AssetCategory) =>
    request<{ assets: AppAssetItem[] }>(
      `/api/admin/assets${category ? `?category=${encodeURIComponent(category)}` : ''}`
    ),

  adminCreateAsset: (payload: {
    category: AssetCategory;
    name: string;
    dataUrl?: string;
    url?: string;
    thumbnailUrl?: string;
    metadata?: Record<string, unknown>;
  }) =>
    request<{ asset: AppAssetItem; assets: AppAssetItem[] }>('/api/admin/assets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateAsset: (
    assetId: string,
    payload: { name?: string; isActive?: boolean; dataUrl?: string; url?: string }
  ) =>
    request<{ asset: AppAssetItem; assets: AppAssetItem[] }>(`/api/admin/assets/${assetId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminDeleteAsset: (assetId: string) =>
    request<{ ok: boolean; assets: AppAssetItem[] }>(`/api/admin/assets/${assetId}`, {
      method: 'DELETE',
    }),

  adminGetRewardHistory: (sourceType?: string) =>
    request<{ deliveries: RewardDeliveryRecord[] }>(
      `/api/admin/reward-history${sourceType ? `?sourceType=${encodeURIComponent(sourceType)}` : ''}`
    ),

  adminGetCustomGiftConfig: () =>
    request<{ config: CustomGiftConfig }>('/api/admin/custom-gift-config'),

  adminUpdateCustomGiftConfig: (payload: Partial<CustomGiftConfig>) =>
    request<{ ok: boolean; config: CustomGiftConfig }>('/api/admin/custom-gift-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
