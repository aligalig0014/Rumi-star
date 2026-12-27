import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Mic, X } from 'lucide-react';
import {
  View,
  UserProfile,
  EndedEventPayload,
  GlobalGiftBroadcastPayload,
  GlobalRocketLaunchPayload,
} from './types';
import {
  api,
  ApiError,
  BanInfo,
  getAuthToken,
  getCachedUser,
  isExplicitLogout,
  registerSessionAutoRecover,
  setAuthToken,
  setCachedUser,
  setExplicitLogout,
  setSellerToken,
} from './services/api';
import {
  auth as firebaseAuth,
  clearCloudSyncCache,
  GLOBAL_FRESH_RESET_EPOCH_MS,
  isFirebaseAdminUser,
  loadCloudUserAccountSafe,
  loadCloudUserMedia,
  loadCloudUserRooms,
  onFirebaseAuthChanged,
  runChunkedAdminCloudRestore,
  signOutFirebase,
  syncCloudUserAccount,
  syncCloudUserMedia,
  syncCloudUserRoom,
} from './services/firebase';
import { compressImageToCloudDataUrl } from './utils/imagePicker';
import { wsClient } from './services/wsClient';
import { AuthScreen } from './components/AuthScreen';
import { TopBar, BottomNav } from './components/Navigation';
import { HomeScreen } from './components/HomeScreen';
import { DiscoverScreen } from './components/DiscoverScreen';
import { MessagesScreen } from './components/MessagesScreen';
import { WalletScreen } from './components/WalletScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { VoiceRoomScreen } from './components/VoiceRoomScreen';
import { RankingsScreen } from './components/RankingsScreen';
import { PkArenaScreen } from './components/PkArenaScreen';
import { SeparateAdminPanel } from './components/SeparateAdminPanel';
import { isAuthorizedAdminEmail } from './constants/adminAccess';
import { UserCardModal } from './components/UserCardModal';
import { SvipScreen } from './components/SvipScreen';
import { StoreScreen } from './components/StoreScreen';
import { CpFriendScreen } from './components/CpFriendScreen';
import { CpStarRankingScreen } from './components/CpStarRankingScreen';
import { FamilyScreen } from './components/FamilyScreen';
import { RechargeEventModal } from './components/RechargeEventModal';
import { RechargeEventPage } from './components/RechargeEventPage';
import { WeeklyStarPage } from './components/WeeklyStarPage';
import { RoomSportTargetPage } from './components/RoomSportTargetPage';
import { ChristmasEventPage } from './components/ChristmasEventPage';
import { GlobalRocketNotification } from './components/GlobalRocketNotification';
import { EventRewardModal } from './components/EventRewardModal';
import { GlobalGiftBroadcastBanner } from './components/GlobalGiftBroadcastBanner';
import { FrameCollectionScreen } from './components/FrameCollectionScreen';
import { setCatalogFrames } from './constants/frameCatalog';
import { SvipFrameAsset } from './types';
import { getRoomEffectPrefs, useRoomEffectPrefs } from './utils/roomEffectPrefs';

const App: React.FC = () => {
  const [roomEffectPrefs] = useRoomEffectPrefs();
  const [user, setUserState] = useState<UserProfile | null>(() => {
    if (isExplicitLogout()) return null;
    const token = getAuthToken();
    return token ? getCachedUser() : null;
  });
  const setUser: React.Dispatch<React.SetStateAction<UserProfile | null>> = useCallback((action) => {
    setUserState((prev) => {
      const next = typeof action === 'function' ? action(prev) : action;
      if (next) {
        setCachedUser(next);
      }
      return next;
    });
  }, []);
  const [booting, setBooting] = useState(() => !(getAuthToken() && getCachedUser() && !isExplicitLogout()));
  const [splashVisible, setSplashVisible] = useState(true);
  const [splashSecondsLeft, setSplashSecondsLeft] = useState(3);
  const [splashBanner, setSplashBanner] = useState<{
    enabled: boolean;
    imageUrl: string;
    title: string;
    durationSec: number;
    updatedAt: string;
  } | null>(() => {
    try {
      const raw = window.localStorage.getItem('rumi_cached_splash_banner');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.enabled && parsed.imageUrl ? parsed : null;
    } catch {
      return null;
    }
  });
  const splashBannerRef = useRef(splashBanner);
  splashBannerRef.current = splashBanner;
  const splashTimersRef = useRef<{ timer: number | null; interval: number | null }>({
    timer: null,
    interval: null,
  });
  const hiddenAtRef = useRef<number>(0);

  const playLaunchSplashBanner = useCallback((durationSec = 3) => {
    const secs = Math.max(1, Math.min(10, Math.round(durationSec || 3)));
    if (splashTimersRef.current.timer) window.clearTimeout(splashTimersRef.current.timer);
    if (splashTimersRef.current.interval) window.clearInterval(splashTimersRef.current.interval);
    setSplashSecondsLeft(secs);
    setSplashVisible(true);
    splashTimersRef.current.interval = window.setInterval(() => {
      setSplashSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    splashTimersRef.current.timer = window.setTimeout(() => {
      setSplashVisible(false);
      if (splashTimersRef.current.interval) {
        window.clearInterval(splashTimersRef.current.interval);
        splashTimersRef.current.interval = null;
      }
      splashTimersRef.current.timer = null;
    }, secs * 1000);
  }, []);
  const [currentView, setCurrentView] = useState<View>('home');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomMinimized, setRoomMinimized] = useState(false);
  const [roomGameOpen, setRoomGameOpen] = useState(false);
  const [activeRoomMeta, setActiveRoomMeta] = useState<{ title?: string; coverUrl?: string } | null>(null);
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [storeInitialMine, setStoreInitialMine] = useState(false);
  const [svipInitialTab, setSvipInitialTab] = useState<'svip' | 'entry' | 'bonus'>('svip');
  const [rechargeEventOpen, setRechargeEventOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [blockedInfo, setBlockedInfo] = useState<BanInfo | null>(null);
  const [endedEventModal, setEndedEventModal] = useState<EndedEventPayload | null>(null);
  const [claimingEndedReward, setClaimingEndedReward] = useState(false);
  const [canClaimEndedRank, setCanClaimEndedRank] = useState<1 | 2 | 3 | null>(null);
  const [broadcastQueue, setBroadcastQueue] = useState<GlobalGiftBroadcastPayload[]>([]);
  const [globalRocketQueue, setGlobalRocketQueue] = useState<GlobalRocketLaunchPayload[]>([]);

  const [unreadMessages, setUnreadMessages] = useState(0);
  const [dmTargetUserId, setDmTargetUserId] = useState<string | null>(null);
  const [messagesSubTab, setMessagesSubTab] = useState<
    'chats' | 'friends' | 'requests' | 'notifications'
  >('chats');

  const refreshBadges = useCallback(async () => {
    try {
      const tRes = await api.getMessageThreads();
      const dmCount = tRes.threads.reduce((sum, t) => sum + (t.unreadCount || 0), 0);
      setUnreadMessages(dmCount);
    } catch {
      // ignore
    }
  }, []);

  const ownedItemIdsRef = useRef<string[]>([]);
  const cloudWriteAllowedRef = useRef<boolean>(false);
  const adminCloudBootstrappedRef = useRef<boolean>(false);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(() => firebaseAuth.currentUser?.uid || null);
  const [cloudHydrated, setCloudHydrated] = useState(false);

  const performCloudSync = useCallback(
    async (
      fbUid: string,
      profile: UserProfile,
      options: { force?: boolean; fallbackEmail?: string } = {}
    ) => {
      if (!cloudWriteAllowedRef.current) return false;
      const startedAtMs = Date.now();
      const res = await syncCloudUserAccount(fbUid, profile, ownedItemIdsRef.current, options);
      if (res.synced) {
        api.ackCloudSync(res.syncedAtMs || Date.now(), startedAtMs).catch(() => undefined);
      }
      return res.synced;
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onFirebaseAuthChanged((fbUser) => {
      setFirebaseUid(fbUser ? fbUser.uid : null);
      setFirebaseAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const restoreSession = useCallback(async (): Promise<boolean> => {
    setCloudHydrated(false);

    // 1. If signed in via Google Firebase, ALWAYS reconcile against Cloud Firestore FIRST
    //    so a container restart with an older SQLite DB NEVER rolls back coins, Seller ID,
    //    Super Admin/Official tags, SVIP, level, or created room — and never overwrites newer cloud data!
    const activeFbUser = firebaseAuth.currentUser;
    if (activeFbUser && !isExplicitLogout()) {
      try {
        const idToken = await activeFbUser.getIdToken();
        const [cloudRead, cloudRooms, cloudMedia] = await Promise.all([
          loadCloudUserAccountSafe(activeFbUser.uid, 2),
          loadCloudUserRooms(activeFbUser.uid).catch(() => []),
          loadCloudUserMedia(activeFbUser.uid).catch(() => ({
            avatar: null,
            roomCover: null,
            profileBg: null,
            items: [],
          })),
        ]);
        // Only permit client -> Firestore writes if Firestore read genuinely succeeded
        // (prevents a transient offline read from ever overwriting an existing user's cloud doc)
        cloudWriteAllowedRef.current = cloudRead.ok;
        const cloudSnapshot = cloudRead.snapshot;

        const buildFirebasePayload = (tok: string) => ({
          idToken: tok,
          cloudSnapshot: cloudSnapshot ? { ...cloudSnapshot } : null,
          cloudRooms: cloudRooms.map((r) => ({ ...r })),
          cloudAvatarMedia: cloudMedia.avatar
            ? { dataUrl: cloudMedia.avatar.dataUrl, updatedAtMs: cloudMedia.avatar.updatedAtMs }
            : null,
          cloudRoomCoverMedia: cloudMedia.roomCover
            ? {
                roomId: cloudMedia.roomCover.targetId,
                dataUrl: cloudMedia.roomCover.dataUrl,
                updatedAtMs: cloudMedia.roomCover.updatedAtMs,
              }
            : null,
          cloudProfileBgMedia: cloudMedia.profileBg
            ? { dataUrl: cloudMedia.profileBg.dataUrl, updatedAtMs: cloudMedia.profileBg.updatedAtMs }
            : null,
        });

        let fbRes;
        try {
          fbRes = await api.firebaseLogin(buildFirebasePayload(idToken));
        } catch (firstAuthErr) {
          if (firstAuthErr instanceof ApiError && firstAuthErr.status === 401) {
            const refreshedIdToken = await activeFbUser.getIdToken(true);
            fbRes = await api.firebaseLogin(buildFirebasePayload(refreshedIdToken));
          } else {
            throw firstAuthErr;
          }
        }
        ownedItemIdsRef.current = fbRes.ownedItemIds || [];
        setAuthToken(fbRes.token);
        setBlockedInfo(null);
        setUser(fbRes.user);
        if (
          fbRes.forceCloudOverwrite ||
          (cloudSnapshot && Number(cloudSnapshot.updatedAtMs || 0) < GLOBAL_FRESH_RESET_EPOCH_MS)
        ) {
          const startedAtMs = Date.now();
          syncCloudUserAccount(
            activeFbUser.uid,
            fbRes.user,
            fbRes.ownedItemIds || [],
            { force: true, fallbackEmail: activeFbUser.email || '' }
          )
            .then((syncRes) => {
              if (syncRes.synced) {
                api.ackCloudSync(syncRes.syncedAtMs || Date.now(), startedAtMs).catch(() => undefined);
              }
            })
            .catch(() => undefined);
        }
        if (isFirebaseAdminUser() && !adminCloudBootstrappedRef.current) {
          adminCloudBootstrappedRef.current = true;
          void runChunkedAdminCloudRestore((batch) => api.adminCloudBootstrap(batch), 500).catch(
            () => undefined
          );
        }
        if (fbRes.ownedRoom) {
          syncCloudUserRoom(
            fbRes.ownedRoom,
            activeFbUser.uid,
            fbRes.user.originalUniqueUid || fbRes.user.uniqueUid
          ).catch(() => undefined);
        }
        // Silently back up any existing live local /uploads/... Profile DP or Room DP that isn't in cloud yet
        if (!cloudMedia.avatar && fbRes.user?.avatarUrl?.startsWith('/uploads/')) {
          compressImageToCloudDataUrl(fbRes.user.avatarUrl, { maxDimension: 420, maxChars: 175000 })
            .then((compact) => {
              if (compact) {
                return syncCloudUserMedia({
                  ownerFirebaseUid: activeFbUser.uid,
                  kind: 'avatar',
                  targetId: activeFbUser.uid,
                  dataUrl: compact,
                });
              }
              return false;
            })
            .catch(() => undefined);
        }
        const ownedRoomId = String(fbRes.ownedRoom?.id || fbRes.ownedRoom?.roomId || '');
        const ownedRoomCover = String(fbRes.ownedRoom?.coverUrl || '');
        if (!cloudMedia.roomCover && ownedRoomId && ownedRoomCover.startsWith('/uploads/rooms/')) {
          compressImageToCloudDataUrl(ownedRoomCover, { maxDimension: 560, maxChars: 215000 })
            .then((compact) => {
              if (compact) {
                return syncCloudUserMedia({
                  ownerFirebaseUid: activeFbUser.uid,
                  kind: 'room_cover',
                  targetId: ownedRoomId,
                  dataUrl: compact,
                });
              }
              return false;
            })
            .catch(() => undefined);
        }
        const equippedBg = String(fbRes.user?.equippedProfileTheme || '');
        if (!cloudMedia.profileBg && equippedBg.startsWith('/uploads/profile_bg_')) {
          compressImageToCloudDataUrl(equippedBg, { maxDimension: 640, maxChars: 215000 })
            .then((compact) => {
              if (compact) {
                return syncCloudUserMedia({
                  ownerFirebaseUid: activeFbUser.uid,
                  kind: 'profile_bg',
                  targetId: activeFbUser.uid,
                  dataUrl: compact,
                });
              }
              return false;
            })
            .catch(() => undefined);
        }
        setCloudHydrated(true);
        setBooting(false);
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.banInfo) {
          setBlockedInfo(err.banInfo);
          setCloudHydrated(true);
          setBooting(false);
          return false;
        }
        // If Firebase network call failed, fall through to local session fallback below
      }
    }

    const token = getAuthToken();
    if (token && !isExplicitLogout()) {
      try {
        const res = await api.me();
        if (Array.isArray(res.ownedItemIds)) {
          ownedItemIdsRef.current = res.ownedItemIds;
        }
        setBlockedInfo(null);
        setUser(res.user);
        setCloudHydrated(true);
        setBooting(false);
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.banInfo) {
          setBlockedInfo(err.banInfo);
          setCloudHydrated(true);
          setBooting(false);
          return false;
        }
        const isAuthRejected = err instanceof ApiError && err.status === 401;
        if (!isAuthRejected) {
          const cached = getCachedUser();
          if (cached) {
            setUserState(cached);
          }
          setCloudHydrated(true);
          setBooting(false);
          return Boolean(cached);
        }
      }
    }

    // Same-device persistent login fallback for non-Firebase sessions
    if (!isExplicitLogout()) {
      try {
        const resumed = await api.deviceResume();
        setAuthToken(resumed.token);
        setBlockedInfo(null);
        setUser(resumed.user);
        setCloudHydrated(true);
        setBooting(false);
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.banInfo) {
          setBlockedInfo(err.banInfo);
          setCloudHydrated(true);
          setBooting(false);
          return false;
        }
        const isNotFoundOrAuth = err instanceof ApiError && (err.status === 401 || err.status === 404);
        if (isNotFoundOrAuth && token) {
          setAuthToken(null);
          setCachedUser(null);
          setUserState(null);
        }
      }
    }
    setCloudHydrated(true);
    setBooting(false);
    return false;
  }, [setUser]);

  useEffect(() => {
    registerSessionAutoRecover(restoreSession);
    return () => registerSessionAutoRecover(null);
  }, [restoreSession]);

  useEffect(() => {
    // Only run full restore once Firebase Auth state is initialized so cloud reconciliation always runs first
    if (firebaseAuthReady) {
      void restoreSession();
    }
  }, [firebaseAuthReady, restoreSession]);

  // Immediate Cloud Firestore sync whenever coins, SVIP, diamonds, ID level, Ranking, CP, Seller ID, or badges change
  // Gated behind cloudHydrated + cloudWriteAllowedRef so stale local data NEVER overwrites newer Cloud Firestore records
  useEffect(() => {
    if (!firebaseAuthReady || !cloudHydrated || !firebaseUid || !user) return;
    if (user.firebaseUid && user.firebaseUid !== firebaseUid) return;

    performCloudSync(firebaseUid, user, {
      fallbackEmail: firebaseAuth.currentUser?.email || user.email,
    }).catch(() => undefined);
  }, [
    firebaseAuthReady,
    cloudHydrated,
    firebaseUid,
    performCloudSync,
    user?.id,
    user?.uniqueUid,
    user?.coins,
    user?.diamonds,
    user?.userLevel,
    user?.exp,
    user?.popularity,
    user?.totalGiftSent,
    user?.cpPartnerFirebaseUid,
    user?.cpPartnerUniqueUid,
    user?.cpLevel,
    user?.cpExp,
    user?.cpRingId,
    user?.vipLevel,
    user?.svipLevel,
    user?.svipPoints,
    user?.superAdminBadge,
    user?.coinSellerBadge,
    user?.sellerCoins,
    user?.sellerAssignedTotal,
    user?.sellerFrozen,
    user?.officialBadgeUntil,
    user?.csBadgeUntil,
    user?.guideBadgeUntil,
  ]);

  // Fast debounced Cloud Firestore sync for profile, frames, entries & cosmetic updates
  useEffect(() => {
    if (!firebaseAuthReady || !cloudHydrated || !firebaseUid || !user) return;
    if (user.firebaseUid && user.firebaseUid !== firebaseUid) return;

    const timer = window.setTimeout(() => {
      // Refresh ownedItemIds & owned room sending heat whenever frames/vehicles/SVIP/gifts change
      api
        .me()
        .then((res) => {
          if (Array.isArray(res.ownedItemIds)) {
            ownedItemIdsRef.current = res.ownedItemIds;
          }
          if (res.ownedRoom) {
            syncCloudUserRoom(
              res.ownedRoom,
              firebaseUid,
              user.originalUniqueUid || user.uniqueUid
            ).catch(() => undefined);
          }
        })
        .catch(() => undefined)
        .finally(() => {
          performCloudSync(firebaseUid, user, {
            fallbackEmail: firebaseAuth.currentUser?.email || user.email,
          }).catch(() => undefined);
        });
    }, 600);

    return () => window.clearTimeout(timer);
  }, [
    firebaseAuthReady,
    cloudHydrated,
    firebaseUid,
    performCloudSync,
    user?.originalUniqueUid,
    user?.equippedProfileTheme,
    user?.username,
    user?.avatarUrl,
    user?.bio,
    user?.country,
    user?.language,
    user?.gender,
    user?.age,
    user?.demoPoints,
    user?.popularity,
    user?.streakDays,
    user?.lastCheckinDate,
    user?.equippedFrame,
    user?.selectedFrameId,
    user?.frameEquipped,
    user?.equippedVehicle,
    user?.selectedEntryId,
    user?.nameColor,
    user?.customUidExpiresAt,
    user?.familyId,
    user?.sellerWhatsapp,
    user?.sellerHideBalance,
  ]);

  // Flush latest state to Cloud Firestore when app tab goes hidden or unloads
  useEffect(() => {
    if (!cloudHydrated || !firebaseUid || !user) return;
    const flushNow = () => {
      performCloudSync(firebaseUid, user, {
        fallbackEmail: firebaseAuth.currentUser?.email || user.email,
      }).catch(() => undefined);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
    };
  }, [cloudHydrated, firebaseUid, user, performCloudSync]);

  useEffect(() => {
    // Capture invite ?ref= UID immediately on app open so new users registering earn inviter 8 Lakh Coins
    try {
      const params = new URLSearchParams(window.location.search);
      const refUid = (params.get('ref') || '').trim();
      if (refUid) {
        window.localStorage.setItem('rumi_pending_ref_uid', refUid);
      }
    } catch {
      // ignore
    }

    const syncSplashBannerFromServer = (replayIfNewlyLoaded: boolean) => {
      api
        .getSplashBanner()
        .then((res) => {
          const next = res.banner && res.banner.enabled && res.banner.imageUrl ? res.banner : null;
          const hadBannerBefore = Boolean(splashBannerRef.current?.imageUrl);
          setSplashBanner(next);
          splashBannerRef.current = next;
          try {
            if (next) {
              window.localStorage.setItem('rumi_cached_splash_banner', JSON.stringify(next));
            } else {
              window.localStorage.removeItem('rumi_cached_splash_banner');
            }
          } catch {
            // ignore storage errors
          }
          if (replayIfNewlyLoaded && next && !hadBannerBefore) {
            playLaunchSplashBanner(next.durationSec || 4);
          }
        })
        .catch(() => undefined);
    };

    // Always play full 4-second launch splash banner on every app open
    playLaunchSplashBanner(splashBannerRef.current?.durationSec || 4);
    syncSplashBannerFromServer(true);

    // Also replay the 4-second screen banner whenever the user closes/minimizes the app and opens it again
    const handleVisibilityResume = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        return;
      }
      if (document.visibilityState === 'visible') {
        const awayMs = hiddenAtRef.current ? Date.now() - hiddenAtRef.current : 0;
        hiddenAtRef.current = 0;
        if (awayMs >= 2000) {
          if (splashBannerRef.current?.enabled && splashBannerRef.current?.imageUrl) {
            playLaunchSplashBanner(splashBannerRef.current.durationSec || 4);
          }
          syncSplashBannerFromServer(true);
        }
      }
    };

    const handlePageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted) {
        if (splashBannerRef.current?.enabled && splashBannerRef.current?.imageUrl) {
          playLaunchSplashBanner(splashBannerRef.current.durationSec || 4);
        }
        syncSplashBannerFromServer(true);
      }
    };

    const offSplashUpdated = wsClient.on('splash_banner:updated', (payload) => {
      const p = payload as { banner?: typeof splashBanner } | undefined;
      const next = p?.banner && p.banner.enabled && p.banner.imageUrl ? p.banner : null;
      setSplashBanner(next);
      splashBannerRef.current = next;
      try {
        if (next) {
          window.localStorage.setItem('rumi_cached_splash_banner', JSON.stringify(next));
        } else {
          window.localStorage.removeItem('rumi_cached_splash_banner');
        }
      } catch {
        // ignore
      }
    });

    document.addEventListener('visibilitychange', handleVisibilityResume);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityResume);
      window.removeEventListener('pageshow', handlePageShow);
      offSplashUpdated();
      if (splashTimersRef.current.timer) window.clearTimeout(splashTimersRef.current.timer);
      if (splashTimersRef.current.interval) window.clearInterval(splashTimersRef.current.interval);
    };
  }, [playLaunchSplashBanner]);

  useEffect(() => {
    if (!user) return;
    wsClient.connect();
    refreshBadges();

    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setActiveRoomId(roomParam);
      setRoomMinimized(false);
      setCurrentView('room');
      window.history.replaceState({}, '', window.location.pathname);
    }

    const offDm = wsClient.on('dm:new', () => {
      refreshBadges();
    });
    const offNotif = wsClient.on('notification:new', () => {
      refreshBadges();
    });
    const offWallet = wsClient.on('wallet:updated', (payload) => {
      const data = payload as { user?: UserProfile };
      if (data?.user) {
        setUser(data.user);
      }
      refreshBadges();
    });
    const offBlocked = wsClient.on('account:blocked', (payload) => {
      const data = payload as {
        reason?: string;
        bannedUntil?: number;
        remainingText?: string;
      };
      wsClient.disconnect();
      setAuthToken(null);
      setCachedUser(null);
      setUserState(null);
      setActiveRoomId(null);
      setRoomMinimized(false);
      setActiveRoomMeta(null);
      setCurrentView('home');
      setBlockedInfo({
        reason: data?.reason || 'Your User ID has been blocked by Admin.',
        bannedUntil: Number(data?.bannedUntil || 0),
        remainingText: String(data?.remainingText || ''),
      });
    });

    const offEventEnded = wsClient.on('event:ended', (payload) => {
      const eventData = payload as EndedEventPayload;
      if (!eventData || !Array.isArray(eventData.winners)) return;
      const myWin = eventData.winners.find((w) => w.userId === user.id);
      setCanClaimEndedRank(myWin && !myWin.distributed ? myWin.rank : null);
      setEndedEventModal(eventData);
      api
        .me()
        .then((res) => setUser(res.user))
        .catch(() => undefined);
      refreshBadges();
    });

    const offGlobalGift = wsClient.on('gift:global_broadcast', (payload) => {
      const b = payload as GlobalGiftBroadcastPayload;
      if (!b || !b.id) return;
      const fx = getRoomEffectPrefs();
      if (b.kind === 'game_win' && !fx.gameBroadcast) return;
      if (b.kind === 'lucky_bag' && !fx.luckyBagBroadcast) return;
      if (b.kind === 'lucky_gift' && !fx.luckyGiftBroadcast) return;
      if ((!b.kind || b.kind === 'gift') && !fx.giftBroadcast) return;
      setBroadcastQueue((prev) => (prev.some((item) => item.id === b.id) ? prev : [...prev, b]));
    });

    const offFrameCatalog = wsClient.on('frames:catalog_updated', (payload) => {
      const data = payload as { frames?: SvipFrameAsset[] };
      if (data?.frames) setCatalogFrames(data.frames);
    });

    const offUserFrame = wsClient.on('user:frame_updated', (payload) => {
      const data = payload as { user?: UserProfile; userId?: string };
      if (data?.user && data.user.id === user.id) {
        setUser(data.user);
      }
    });

    const offGlobalRocket = wsClient.on('rocket:global_launch', (payload) => {
      const r = payload as GlobalRocketLaunchPayload;
      if (!r || !r.id || !r.roomId) return;
      if (!getRoomEffectPrefs().rocketEffect) return;
      setGlobalRocketQueue((prev) => (prev.some((x) => x.id === r.id) ? prev : [...prev, r]));
    });

    api
      .getFrames()
      .then((res) => setCatalogFrames(res.frames))
      .catch(() => undefined);

    let endTimer: number | null = null;
    api
      .getWeeklySenderEvent()
      .then((ev) => {
        const msLeft = ev.weekEndsAt - Date.now();
        if (msLeft > 0 && msLeft <= 2_147_483_647) {
          endTimer = window.setTimeout(() => {
            api
              .settleWeeklySenderEvent()
              .then((settled) => {
                setUser(settled.user);
                const myWin = settled.eventPayload.winners.find((w) => w.userId === user.id);
                setCanClaimEndedRank(myWin && !myWin.distributed ? myWin.rank : null);
                setEndedEventModal(settled.eventPayload);
              })
              .catch(() => undefined);
          }, msLeft + 500);
        }
      })
      .catch(() => undefined);

    return () => {
      offDm();
      offNotif();
      offWallet();
      offBlocked();
      offEventEnded();
      offGlobalGift();
      offFrameCatalog();
      offUserFrame();
      offGlobalRocket();
      if (endTimer !== null) window.clearTimeout(endTimer);
    };
  }, [user?.id, refreshBadges]);

  const activeBroadcast = broadcastQueue[0] || null;
  const activeGlobalRocket = globalRocketQueue[0] || null;

  useEffect(() => {
    if (!activeBroadcast) return;
    const durationMs = activeBroadcast.kind === 'lucky_bag' ? 3000 : 4600;
    const timer = window.setTimeout(() => {
      setBroadcastQueue((prev) => prev.slice(1));
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [activeBroadcast?.id, activeBroadcast?.kind]);

  useEffect(() => {
    if (!activeGlobalRocket) return;
    const timer = window.setTimeout(() => {
      setGlobalRocketQueue((prev) => prev.slice(1));
    }, 8500);
    return () => window.clearTimeout(timer);
  }, [activeGlobalRocket?.id]);

  const handleOpenEventFinale = useCallback(
    (payload: EndedEventPayload) => {
      if (!user) return;
      const myWin = payload.winners.find((w) => w.userId === user.id);
      setCanClaimEndedRank(myWin && !myWin.distributed ? myWin.rank : null);
      setEndedEventModal(payload);
    },
    [user]
  );

  const handleClaimFromModal = useCallback(async () => {
    setClaimingEndedReward(true);
    try {
      const res = await api.claimWeeklySenderReward();
      setUser(res.user);
      setCanClaimEndedRank(null);
      if (res.eventPayload) {
        setEndedEventModal(res.eventPayload);
      } else {
        setEndedEventModal((prev) =>
          prev && user
            ? {
                ...prev,
                winners: prev.winners.map((w) =>
                  w.userId === user.id ? { ...w, distributed: true } : w
                ),
              }
            : prev
        );
      }
      refreshBadges();
    } catch {
      // ignore
    } finally {
      setClaimingEndedReward(false);
    }
  }, [user, refreshBadges]);

  const handleAuthenticated = (loggedInUser: UserProfile, ownedItemIds?: string[]) => {
    if (Array.isArray(ownedItemIds)) {
      ownedItemIdsRef.current = ownedItemIds;
    }
    cloudWriteAllowedRef.current = true;
    setExplicitLogout(false);
    setBlockedInfo(null);
    setUser(loggedInUser);
    setCurrentView('home');
  };

  const handleLogout = async () => {
    setExplicitLogout(true);
    // Flush latest coins, level, SVIP & profile to Cloud Firestore BEFORE signing out
    const activeFbUid = firebaseAuth.currentUser?.uid;
    if (activeFbUid && user && (!user.firebaseUid || user.firebaseUid === activeFbUid)) {
      try {
        const latest = await api.me().catch(() => null);
        const latestUser = latest?.user || user;
        const latestItems = latest?.ownedItemIds || ownedItemIdsRef.current;
        await syncCloudUserAccount(activeFbUid, latestUser, latestItems, {
          force: true,
          fallbackEmail: firebaseAuth.currentUser?.email || latestUser.email,
        });
      } catch {
        // Proceed with clean logout even if offline
      }
    }
    clearCloudSyncCache();
    await signOutFirebase();
    api.logoutDevice().catch(() => undefined);
    wsClient.disconnect();
    setAuthToken(null);
    setCachedUser(null);
    setSellerToken(null);
    ownedItemIdsRef.current = [];
    setUserState(null);
    setActiveRoomId(null);
    setRoomMinimized(false);
    setActiveRoomMeta(null);
    setCurrentView('home');
  };

  const handleEnterRoom = (
    roomId: string,
    meta?: { title?: string; coverUrl?: string }
  ) => {
    if (user?.isBanned) {
      setBlockedInfo({
        reason: user.banReason || 'Your User ID is blocked by Admin.',
        bannedUntil: user.bannedUntil || 0,
        remainingText: user.banRemainingText || '',
      });
      return;
    }

    // If re-opening the currently kept room, just restore it instantly without re-entering!
    if (activeRoomId === roomId) {
      setRoomMinimized(false);
      setCurrentView('room');
      return;
    }

    if (meta?.title || meta?.coverUrl) {
      setActiveRoomMeta(meta);
    }

    setActiveRoomId(roomId);
    setRoomMinimized(false);
    setCurrentView('room');
  };

  const handleRoomMetaLoaded = useCallback((meta: { title?: string; coverUrl?: string }) => {
    setActiveRoomMeta((prev) => {
      const nextTitle = meta.title ?? prev?.title;
      const nextCover = meta.coverUrl ?? prev?.coverUrl;
      if (prev && prev.title === nextTitle && prev.coverUrl === nextCover) {
        return prev;
      }
      return { ...prev, title: nextTitle, coverUrl: nextCover };
    });
  }, []);

  const handleOpenCreateRoom = async () => {
    try {
      const myRoomRes = await api.getMyRoom();
      if (myRoomRes?.room?.id) {
        handleEnterRoom(myRoomRes.room.id, {
          title: myRoomRes.room.title,
          coverUrl: myRoomRes.room.coverUrl,
        });
        return;
      }
      const home = await api.getHome();
      const existing =
        home?.myOwnedRoom ||
        (Array.isArray(home?.liveRooms)
          ? home.liveRooms.find((r) => r.ownerId === user?.id && r.id !== 'room_customer_support')
          : null);
      if (existing) {
        handleEnterRoom(existing.id, { title: existing.title, coverUrl: existing.coverUrl });
        return;
      }
    } catch {
      // fall through to modal
    }
    setCurrentView('home');
    setCreateModalOpen(true);
  };

  const handleMessageUser = (peerId: string) => {
    setDmTargetUserId(peerId);
    setMessagesSubTab('chats');
    setCurrentView('messages');
  };

  if (booting || splashVisible) {
    const hasCustomLaunchBanner = Boolean(splashBanner && splashBanner.enabled && splashBanner.imageUrl);
    return (
      <div className="fixed inset-0 z-[100] bg-[#0b0419] flex items-center justify-center overflow-hidden">
        {hasCustomLaunchBanner ? (
          <>
            <img
              src={splashBanner!.imageUrl}
              alt={splashBanner!.title || 'RUMI STAR'}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/50 pointer-events-none" />
            {splashBanner!.title && (
              <div className="absolute bottom-10 inset-x-4 z-10 text-center pointer-events-none">
                <div className="inline-block px-5 py-2 rounded-2xl bg-black/55 backdrop-blur-md border border-amber-300/40 font-display text-lg sm:text-2xl font-black text-white shadow-2xl">
                  {splashBanner!.title}
                </div>
              </div>
            )}
            <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/20 text-xs font-extrabold text-amber-300 tabular-nums">
                {Math.max(1, splashSecondsLeft)}s
              </span>
              {!booting && (
                <button
                  type="button"
                  onClick={() => setSplashVisible(false)}
                  className="px-3.5 py-1.5 rounded-full bg-black/70 hover:bg-black/85 border border-amber-300/50 text-xs font-extrabold text-white transition"
                >
                  Skip
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <img
              src="/assets/backgrounds/rumi_dragon_cosmic.jpg"
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#090314]/65 via-[#130628]/70 to-[#090314]/95" />
            <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-full bg-black/60 border border-white/15 text-xs font-extrabold text-amber-300 tabular-nums">
                {Math.max(1, splashSecondsLeft)}s
              </span>
              {!booting && (
                <button
                  type="button"
                  onClick={() => setSplashVisible(false)}
                  className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-amber-300/40 text-xs font-extrabold text-amber-200 transition"
                >
                  Skip
                </button>
              )}
            </div>
            <div className="relative z-10 text-center space-y-4 max-w-xs px-4">
              <div className="mx-auto w-24 h-24 rounded-3xl overflow-hidden border-2 border-amber-300/70 shadow-[0_0_35px_rgba(251,191,36,0.45)]">
                <img
                  src="/assets/logos/rumi_star_flame.jpg"
                  alt="RUMI STAR"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-1">
                <div className="font-display text-3xl sm:text-4xl font-black text-white tracking-wider drop-shadow-lg">
                  RUMI <span className="text-amber-300">STAR</span>
                </div>
                <div className="text-xs sm:text-sm text-amber-100/85 font-semibold">
                  Live Voice Lounges • SVIP Royal Club
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={handleAuthenticated}
        onOpenAdminPanel={() => {}}
        blockedInfo={blockedInfo}
        onRetryDeviceResume={restoreSession}
      />
    );
  }

  const handleKeepActiveRoom = (meta?: { title?: string; coverUrl?: string }, targetView: View = 'home') => {
    if (meta && (meta.title || meta.coverUrl)) {
      setActiveRoomMeta((prev) => ({ ...prev, ...meta }));
    }
    setRoomGameOpen(false);
    setRoomMinimized(true);
    setCurrentView(targetView);
  };

  const handleExitActiveRoom = () => {
    if (activeRoomId) {
      wsClient.send('room:leave', { roomId: activeRoomId });
    }
    setRoomGameOpen(false);
    setActiveRoomId(null);
    setRoomMinimized(false);
    setActiveRoomMeta(null);
    if (currentView === 'room') {
      setCurrentView('home');
    }
  };

  const isRoomExpanded = Boolean(activeRoomId && !roomMinimized);
  const isHomeLight = currentView !== 'svip';
  const canAccessAdmin = isAuthorizedAdminEmail(user?.email);

  return (
    <div
      className={`min-h-[100dvh] flex flex-col transition-colors ${
        isHomeLight
          ? 'bg-gradient-to-b from-[#F5F8FF] via-[#F2F6FF] to-[#E6F0FF] text-slate-900'
          : 'bg-gradient-to-b from-[#F5F8FF] via-[#F2F6FF] to-[#E6F0FF] text-slate-900'
      }`}
    >
      <div className="w-full min-h-[100dvh] relative flex flex-col">
        <TopBar
          currentView={currentView}
          setView={(v) => {
            if (v === 'messages') setMessagesSubTab('chats');
            if (v === 'store') setStoreInitialMine(false);
            setCurrentView(v);
          }}
          unreadMessages={unreadMessages}
          onOpenCreateRoom={handleOpenCreateRoom}
          onOpenAdminPanel={() => {
            if (canAccessAdmin) setAdminPanelOpen(true);
          }}
          canAccessAdmin={canAccessAdmin}
          lightTheme={true}
        />

        <main className="flex-1 w-full max-w-7xl mx-auto min-w-0 px-3.5 sm:px-6 lg:px-8 pt-4 md:pt-6 pb-24 md:pb-10">
          {currentView === 'home' && (
            <HomeScreen
              user={user}
              onUpdateUser={setUser}
              onEnterRoom={handleEnterRoom}
              onSelectUser={(uid) => setInspectedUserId(uid)}
              onOpenPk={() => setCurrentView('pk')}
              onOpenRankings={() => setCurrentView('rankings')}
              onOpenDiscover={() => setCurrentView('discover')}
              onOpenCp={() => setCurrentView('cp_ranking')}
              onOpenFamily={() => setCurrentView('family')}
              onOpenSvip={() => {
                setSvipInitialTab('svip');
                setCurrentView('svip');
              }}
              onOpenStore={() => {
                setStoreInitialMine(false);
                setCurrentView('store');
              }}
              onOpenRechargeEvent={() => setCurrentView('recharge_event')}
              onOpenBannerTarget={(target) => setCurrentView(target)}
              createModalOpen={createModalOpen}
              setCreateModalOpen={setCreateModalOpen}
            />
          )}

          {currentView === 'discover' && (
            <DiscoverScreen
              onEnterRoom={handleEnterRoom}
              onSelectUser={(uid) => setInspectedUserId(uid)}
            />
          )}

          {currentView === 'rankings' && (
            <RankingsScreen
              currentUser={user}
              onUpdateUser={setUser}
              onBack={() => setCurrentView('home')}
              onSelectUser={(uid) => setInspectedUserId(uid)}
              onEnterRoom={handleEnterRoom}
              onTriggerEventFinale={handleOpenEventFinale}
            />
          )}

          {currentView === 'pk' && (
            <PkArenaScreen
              onBack={() => setCurrentView('home')}
              onEnterRoom={handleEnterRoom}
              onOpenRankings={() => setCurrentView('rankings')}
            />
          )}

          {currentView === 'messages' && (
            <MessagesScreen
              currentUserId={user.id}
              currentUserSvipLevel={Number(user.svipLevel || 0)}
              initialPeerId={dmTargetUserId}
              initialSubTab={messagesSubTab}
              onClearInitialPeer={() => setDmTargetUserId(null)}
              onNotificationsRead={refreshBadges}
            />
          )}

          {currentView === 'wallet' && (
            <WalletScreen
              user={user}
              onUpdateUser={setUser}
              onMessageUser={handleMessageUser}
            />
          )}

          {currentView === 'profile' && (
            <ProfileScreen
              user={user}
              onUpdateUser={setUser}
              onLogout={handleLogout}
              onOpenAdmin={() => {
                if (canAccessAdmin) setAdminPanelOpen(true);
              }}
              canAccessAdmin={canAccessAdmin}
              onOpenWallet={() => setCurrentView('wallet')}
              onOpenSvip={() => {
                setSvipInitialTab('svip');
                setCurrentView('svip');
              }}
              onOpenSvipEntry={() => {
                setSvipInitialTab('entry');
                setCurrentView('svip');
              }}
              onOpenFrames={() => setCurrentView('frames')}
              onOpenStore={(mine) => {
                setStoreInitialMine(Boolean(mine));
                setCurrentView('store');
              }}
              onOpenCpFriend={() => setCurrentView('cp')}
              onOpenFamily={() => setCurrentView('family')}
              onOpenRechargeEvent={() => setRechargeEventOpen(true)}
              onSelectUser={(uid) => setInspectedUserId(uid)}
            />
          )}

          {currentView === 'svip' && (
            <SvipScreen
              user={user}
              initialTab={svipInitialTab}
              onUpdateUser={setUser}
              onBack={() => setCurrentView('profile')}
              onOpenWallet={() => setCurrentView('wallet')}
              onOpenFrames={() => setCurrentView('frames')}
            />
          )}

          {currentView === 'frames' && (
            <FrameCollectionScreen
              user={user}
              onUpdateUser={setUser}
              onBack={() => setCurrentView('profile')}
              onOpenSvip={() => {
                setSvipInitialTab('svip');
                setCurrentView('svip');
              }}
            />
          )}

          {currentView === 'store' && (
            <StoreScreen
              user={user}
              initialMine={storeInitialMine}
              onUpdateUser={setUser}
              onBack={() => setCurrentView('profile')}
              onOpenWallet={() => setCurrentView('wallet')}
            />
          )}

          {currentView === 'cp' && (
            <CpFriendScreen
              user={user}
              onBack={() => setCurrentView('profile')}
            />
          )}

          {currentView === 'cp_ranking' && (
            <CpStarRankingScreen
              currentUser={user}
              onBack={() => setCurrentView('home')}
              onSelectUser={(uid) => setInspectedUserId(uid)}
              onOpenMyCpSpace={() => setCurrentView('cp')}
            />
          )}

          {currentView === 'family' && (
            <FamilyScreen
              user={user}
              onUpdateUser={setUser}
              onBack={() => setCurrentView('profile')}
            />
          )}

          {currentView === 'recharge_event' && (
            <RechargeEventPage
              user={user}
              onUpdateUser={setUser}
              onBack={() => setCurrentView('home')}
              onGoToWallet={() => setCurrentView('wallet')}
            />
          )}

          {currentView === 'weekly_star' && (
            <WeeklyStarPage
              currentUser={user}
              onUpdateUser={setUser}
              onBack={() => setCurrentView('home')}
              onSelectUser={(uid) => setInspectedUserId(uid)}
            />
          )}

          {currentView === 'room_target' && (
            <RoomSportTargetPage
              onBack={() => setCurrentView('home')}
              onEnterRoom={(rid, meta) => handleEnterRoom(rid, meta)}
            />
          )}

          {currentView === 'christmas_event' && (
            <ChristmasEventPage
              user={user}
              onUpdateUser={setUser}
              onBack={() => setCurrentView('home')}
              onSelectUser={(uid) => setInspectedUserId(uid)}
            />
          )}
        </main>

        <footer
          className={`hidden md:block border-t ${
            isHomeLight
              ? 'border-blue-200/80 bg-[#EEF4FF]/90 text-slate-600'
              : 'border-white/10 bg-[#0b0419]/80 text-slate-400'
          }`}
        >
          <div className="max-w-7xl mx-auto px-6 lg:px-8 py-4 flex items-center justify-between text-xs">
            <span className={`font-semibold ${isHomeLight ? 'text-slate-800' : 'text-slate-300'}`}>
              RUMI STAR · Live Social Voice Lounges
            </span>
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => setCurrentView('home')}
                className={isHomeLight ? 'hover:text-blue-700 transition' : 'hover:text-white transition'}
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => setCurrentView('discover')}
                className={isHomeLight ? 'hover:text-blue-700 transition' : 'hover:text-white transition'}
              >
                Discover
              </button>
              <button
                type="button"
                onClick={() => setCurrentView('rankings')}
                className={isHomeLight ? 'hover:text-blue-700 transition' : 'hover:text-white transition'}
              >
                Rankings
              </button>
              <button
                type="button"
                onClick={() => setCurrentView('wallet')}
                className={isHomeLight ? 'hover:text-blue-700 transition' : 'hover:text-white transition'}
              >
                Wallet
              </button>
              <button
                type="button"
                onClick={() => setAdminPanelOpen(true)}
                className={isHomeLight ? 'hover:text-blue-700 transition' : 'hover:text-amber-300 transition'}
              >
                Admin Portal
              </button>
            </div>
          </div>
        </footer>

        <BottomNav
          currentView={currentView}
          setView={(v) => {
            if (v === 'messages') setMessagesSubTab('chats');
            if (v === 'store') setStoreInitialMine(false);
            setCurrentView(v);
          }}
          unreadMessages={unreadMessages}
          lightTheme={true}
        />

        {/* PERSISTENT VOICE ROOM MOUNT (Stays Live When Kept/Minimized) */}
        {activeRoomId && (
          <div
            className={
              isRoomExpanded
                ? 'fixed inset-0 z-40 h-[100lvh] max-h-screen overflow-hidden bg-[#05020d] flex justify-center md:p-4 lg:p-6'
                : 'hidden'
            }
          >
            <div className="w-full max-w-6xl h-full md:h-[calc(100dvh-3rem)] bg-[#0b0618] relative flex flex-col md:rounded-3xl md:border md:border-fuchsia-500/25 md:shadow-[0_0_90px_rgba(139,92,246,0.22)] overflow-hidden">
              <VoiceRoomScreen
                key={activeRoomId}
                roomId={activeRoomId}
                currentUser={user}
                onUpdateUser={setUser}
                onExit={handleExitActiveRoom}
                onKeepRoom={(meta) => handleKeepActiveRoom(meta, currentView === 'room' ? 'home' : currentView)}
                onRoomMetaLoaded={handleRoomMetaLoaded}
                onSelectUser={(uid) => setInspectedUserId(uid)}
                onMessageUser={(uid) => {
                  if (activeRoomId) setRoomMinimized(true);
                  handleMessageUser(uid);
                }}
                onGoToWallet={() => handleKeepActiveRoom(undefined, 'wallet')}
                onOpenRankings={() => handleKeepActiveRoom(undefined, 'rankings')}
                onOpenMessages={() => {
                  setMessagesSubTab('chats');
                  handleKeepActiveRoom(undefined, 'messages');
                }}
                onOpenSvip={() => {
                  setSvipInitialTab('svip');
                  handleKeepActiveRoom(undefined, 'svip');
                }}
                onOpenRechargeEvent={() => setRechargeEventOpen(true)}
                onOpenBannerTarget={(target) => handleKeepActiveRoom(undefined, target)}
                onGameOpenChange={setRoomGameOpen}
                onOpenPk={() => handleKeepActiveRoom(undefined, 'pk')}
              />
            </div>
          </div>
        )}

        {/* FLOATING "KEEP ROOM" LIVE MINI-PLAYER CAPSULE */}
        {activeRoomId && roomMinimized && (
          <div className="fixed bottom-20 right-3.5 z-40 flex items-center gap-2 pl-2 pr-2 py-1.5 rounded-full bg-gradient-to-r from-[#1a0b38]/95 via-[#261152]/95 to-[#16092e]/95 border-2 border-emerald-400/75 shadow-[0_10px_30px_rgba(0,0,0,0.65)] backdrop-blur-md max-w-[240px]">
            <button
              type="button"
              onClick={() => {
                setRoomMinimized(false);
                setCurrentView('room');
              }}
              className="flex items-center gap-2 min-w-0 text-left group"
              title="Return to Live Room"
            >
              <div className="relative w-10 h-10 rounded-full shrink-0 p-[2px] bg-gradient-to-tr from-emerald-400 via-fuchsia-500 to-amber-300">
                {activeRoomMeta?.coverUrl ? (
                  <img
                    src={activeRoomMeta.coverUrl}
                    alt={activeRoomMeta.title || 'Live Room'}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-violet-900 flex items-center justify-center">
                    <Mic className="w-4 h-4 text-emerald-300" />
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-[#1a0b38] animate-pulse" />
              </div>
              <div className="min-w-0 pr-1">
                <div className="text-[11px] font-black text-white truncate max-w-[115px] group-hover:text-amber-300 transition">
                  {activeRoomMeta?.title || 'Live Voice Room'}
                </div>
                <div className="text-[9.5px] font-extrabold text-emerald-300 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  <span>Kept Live · Tap</span>
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={handleExitActiveRoom}
              aria-label="Leave Kept Room"
              title="Exit Room"
              className="w-7 h-7 rounded-full bg-rose-500/25 hover:bg-rose-500/50 border border-rose-400/50 text-rose-200 flex items-center justify-center shrink-0 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {inspectedUserId && (
          <UserCardModal
            userId={inspectedUserId}
            currentUserId={user.id}
            currentUser={user}
            onClose={() => setInspectedUserId(null)}
            onSelectUser={(uid) => setInspectedUserId(uid)}
            onOpenFamily={() => {
              setInspectedUserId(null);
              if (activeRoomId) setRoomMinimized(true);
              setCurrentView('family');
            }}
            onOpenCpHub={() => {
              setInspectedUserId(null);
              if (activeRoomId) setRoomMinimized(true);
              setCurrentView('cp');
            }}
            onMessageUser={(uid) => {
              setInspectedUserId(null);
              if (activeRoomId) setRoomMinimized(true);
              handleMessageUser(uid);
            }}
          />
        )}

        {rechargeEventOpen && (
          <RechargeEventModal
            onClose={() => setRechargeEventOpen(false)}
            onUpdateUser={setUser}
            onGoToWallet={() => {
              setRechargeEventOpen(false);
              if (activeRoomId) setRoomMinimized(true);
              setCurrentView('wallet');
            }}
          />
        )}

        {endedEventModal && (
          <EventRewardModal
            event={endedEventModal}
            currentUser={user}
            canClaimMyRank={canClaimEndedRank}
            claiming={claimingEndedReward}
            onClaimMyReward={handleClaimFromModal}
            onClose={() => setEndedEventModal(null)}
            onSelectUser={(uid) => {
              setEndedEventModal(null);
              setInspectedUserId(uid);
            }}
            onGoToWallet={() => {
              if (activeRoomId) setRoomMinimized(true);
              setCurrentView('wallet');
            }}
          />
        )}

        {activeBroadcast &&
          !roomGameOpen &&
          ((activeBroadcast.kind === 'game_win' && roomEffectPrefs.gameBroadcast) ||
            (activeBroadcast.kind === 'lucky_bag' && roomEffectPrefs.luckyBagBroadcast) ||
            (activeBroadcast.kind === 'lucky_gift' && roomEffectPrefs.luckyGiftBroadcast) ||
            ((!activeBroadcast.kind || activeBroadcast.kind === 'gift') && roomEffectPrefs.giftBroadcast)) && (
            <GlobalGiftBroadcastBanner
              broadcast={activeBroadcast}
              onJoinRoom={(rid) => {
                setBroadcastQueue((prev) => prev.slice(1));
                handleEnterRoom(rid, { title: activeBroadcast.roomTitle });
              }}
              onDismiss={() => setBroadcastQueue((prev) => prev.slice(1))}
            />
          )}

        {activeGlobalRocket && !roomGameOpen && roomEffectPrefs.rocketEffect && (
          <GlobalRocketNotification
            payload={activeGlobalRocket}
            currentRoomId={activeRoomId}
            onJoinRoom={(rid, meta) => {
              setGlobalRocketQueue((prev) => prev.slice(1));
              handleEnterRoom(rid, meta);
            }}
            onDismiss={() => setGlobalRocketQueue((prev) => prev.slice(1))}
          />
        )}

        {adminPanelOpen && canAccessAdmin && (
          <SeparateAdminPanel onClose={() => setAdminPanelOpen(false)} />
        )}
      </div>
    </div>
  );
};

export default App;
