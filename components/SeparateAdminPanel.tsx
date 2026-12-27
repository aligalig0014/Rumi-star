import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Shield,
  Lock,
  Unlock,
  Users,
  CreditCard,
  Radio,
  Gift,
  Search,
  CheckCircle2,
  XCircle,
  Ban,
  RefreshCw,
  ArrowLeft,
  Crown,
  Plus,
  Coins,
  Gem,
  Eye,
  EyeOff,
  AlertTriangle,
  UserCheck,
  Clock,
  Sparkles,
  Upload,
  Trash2,
  Edit3,
  Image as ImageIcon,
  ArrowUp,
  ArrowDown,
  Store,
  KeyRound,
  Snowflake,
  Play,
  Phone,
  Settings,
  FileText,
  Rocket,
  RotateCcw,
  Save,
  X,
  Calendar,
  FolderOpen,
  History,
  Trophy,
  Mail,
} from 'lucide-react';
import {
  api,
  getAdminPanelRole,
  getAdminPanelToken,
  setAdminPanelRole,
  setAdminPanelToken,
} from '../services/api';
import {
  adminSyncTargetCloudUser,
  isFirebaseAdminUser,
  runChunkedAdminCloudRestore,
  syncCloudUserRoom,
} from '../services/firebase';
import { getRocketTierImage, getRocketTierMeta } from '../constants/rocketAssets';
import { RocketLaunchOverlay } from './RocketLaunchOverlay';
import { wsClient } from '../services/wsClient';
import {
  AddmanPermissions,
  AdminAppSettings,
  AdminAuditLogItem,
  AdminPanelRole,
  AdminUserRecord,
  CoinSellerTransaction,
  COUNTRIES,
  GiftItem,
  HomeBannerItem,
  IntegrationStatus,
  LANGUAGES,
  PaymentOrder,
  RocketAdminConfig,
  ROOM_CATEGORIES,
  SvipFrameAsset,
  VipEntryConfig,
  VipPackage,
} from '../types';
import { CURATED_IMAGE_THEMES } from '../constants/roomThemes';
import { FRAME_ANIMATION_STYLES, OFFICIAL_FRAME_SPEC, SPECIAL_ROLE_FRAME_IDS, SUPER_ADMIN_FRAME_ID, SUPER_ADMIN_FRAME_SPEC, getSvipFrameAssetUrl, setCatalogFrames } from '../constants/frameCatalog';
import { UserAvatar } from './MediaFallback';
import { VideoVipFrame, SuperAdminIdTag, AdminIdTag, SuperAdminMedalBadge, CoinSellerIdTag, CsIdTag, OfficialIdTag, GuideIdTag } from './VideoVipFrame';
import { GiftVisual } from './GiftVisual';
import { AdminVipEntryManagement } from './AdminVipEntryManagement';
import { AdminAssetLibraryTab } from './admin/AdminAssetLibraryTab';
import { AdminRoomTargetsTab } from './admin/AdminRoomTargetsTab';
import {
  AdminAddmanPermissionsPanel,
  AdminDailyCheckinPanel,
  AdminRechargeEventPanel,
  AdminRewardHistoryPanel,
  AdminWeeklyStarPanel,
} from './admin/AdminMasterEventsTab';
import { formatBannerImageDataUrl, isImageFile, readImageFileAsDataUrl, removeFrameBackgroundDataUrl } from '../utils/imagePicker';

interface SeparateAdminPanelProps {
  onClose?: () => void;
  embedded?: boolean;
}

export const SeparateAdminPanel: React.FC<SeparateAdminPanelProps> = ({
  onClose,
  embedded = false,
}) => {
  const [unlocked, setUnlocked] = useState<boolean>(() => Boolean(getAdminPanelToken()));
  const [adminRole, setAdminRole] = useState<AdminPanelRole>(() => getAdminPanelRole());
  const [adminEmail, setAdminEmail] = useState('');
  const [activeAdminEmail, setActiveAdminEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [unlockSuccess, setUnlockSuccess] = useState('');
  const [lockScreenMode, setLockScreenMode] = useState<'login' | 'change_password'>('login');

  // Change Password modal state
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [oldPasswordInput, setOldPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showOldPwd, setShowOldPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [changePasswordError, setChangePasswordError] = useState('');
  const [changePasswordSuccess, setChangePasswordSuccess] = useState('');

  type AdminTabId =
    | 'requests'
    | 'coins'
    | 'sellers'
    | 'banners'
    | 'recharge_event'
    | 'weekly_star'
    | 'room_targets'
    | 'daily_checkin'
    | 'assets'
    | 'reward_history'
    | 'vip_entries'
    | 'users'
    | 'rooms'
    | 'frames'
    | 'rocket'
    | 'catalog'
    | 'settings';

  const [tab, setTab] = useState<AdminTabId>(() =>
    getAdminPanelRole() === 'addman' ? 'banners' : 'requests'
  );
  const [addmanPermissions, setAddmanPermissions] = useState<AddmanPermissions>({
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
  });
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [appSettings, setAppSettings] = useState<AdminAppSettings>({
    dailyCheckinMin: 50000,
    dailyCheckinMax: 130000,
    levelCurveBase: 1000,
    levelMaxCap: 150,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogItem[]>([]);
  const [busyTempBadge, setBusyTempBadge] = useState(false);

  const [rocketConfig, setRocketConfig] = useState<RocketAdminConfig>({
    enabled: true,
    autoLaunch: true,
    countdownSeconds: 4,
    progressSpeed: 1,
    dailyResetTime: '00:00',
    frameEntryRewardCoins: 800000,
    tiers: [
      { tier: 1, requiredCoins: 10000000, rewardCoins: 1500000, enabled: true },
      { tier: 2, requiredCoins: 15000000, rewardCoins: 2500000, enabled: true },
      { tier: 3, requiredCoins: 20000000, rewardCoins: 3500000, enabled: true },
      { tier: 4, requiredCoins: 35000000, rewardCoins: 5500000, enabled: true },
      { tier: 5, requiredCoins: 50000000, rewardCoins: 8500000, enabled: true },
    ],
  });
  const [savingRocket, setSavingRocket] = useState(false);
  const [resettingRocket, setResettingRocket] = useState(false);
  const [uploadingRocketVideoTier, setUploadingRocketVideoTier] = useState<number | null>(null);
  const [rocketPreviewOpen, setRocketPreviewOpen] = useState(false);
  const [rocketPreviewTier, setRocketPreviewTier] = useState(5);
  const [rocketTestEvent, setRocketTestEvent] = useState<import('../types').RoomRocketLaunchEvent | null>(null);
  const cloudBulkRestoredRef = useRef(false);

  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [rooms, setRooms] = useState<Record<string, unknown>[]>([]);
  const [gifts, setGifts] = useState<GiftItem[]>([]);
  const [vipPackages, setVipPackages] = useState<VipPackage[]>([]);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [frames, setFrames] = useState<SvipFrameAsset[]>([]);
  const [banners, setBanners] = useState<HomeBannerItem[]>([]);
  const [vipEntries, setVipEntries] = useState<VipEntryConfig[]>([]);
  const [uploadingBanners, setUploadingBanners] = useState(false);
  const [busyBannerId, setBusyBannerId] = useState<string | null>(null);
  const [newBannerTitle, setNewBannerTitle] = useState('');
  const [newBannerDescription, setNewBannerDescription] = useState('');
  const [newBannerType, setNewBannerType] = useState<'weekly_star' | 'recharge_event' | 'room_target' | 'custom'>('custom');
  const [newBannerStatus, setNewBannerStatus] = useState<'draft' | 'published'>('published');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [editBannerDraft, setEditBannerDraft] = useState<{
    title: string;
    description: string;
    bannerType: 'weekly_star' | 'recharge_event' | 'room_target' | 'custom';
    targetView: 'weekly_star' | 'recharge_event' | 'room_target' | 'none';
    status: 'draft' | 'published';
  }>({
    title: '',
    description: '',
    bannerType: 'custom',
    targetView: 'none',
    status: 'published',
  });
  const [previewBanner, setPreviewBanner] = useState<HomeBannerItem | null>(null);
  const [confirmDeleteBanner, setConfirmDeleteBanner] = useState<HomeBannerItem | null>(null);
  const addBannerInputRef = useRef<HTMLInputElement | null>(null);
  const replaceBannerInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetBannerIdRef = useRef<string | null>(null);
  const splashBannerInputRef = useRef<HTMLInputElement | null>(null);
  const [splashBannerConfig, setSplashBannerConfig] = useState<{
    enabled: boolean;
    imageUrl: string;
    title: string;
    durationSec: number;
    updatedAt: string;
  } | null>(null);
  const [splashBannerTitle, setSplashBannerTitle] = useState('');
  const [busySplashBanner, setBusySplashBanner] = useState(false);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);

  // Payment Requests filters & action notes
  const [orderFilter, setOrderFilter] = useState<'pending' | 'verified' | 'rejected' | 'all'>('pending');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderNoteMap, setOrderNoteMap] = useState<Record<string, string>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // Users filters & selected user inspector
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'blocked'>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [banReasonInput, setBanReasonInput] = useState('');
  const [banHoursInput, setBanHoursInput] = useState<number>(24);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Frame Management forms & state
  const [busyFrameId, setBusyFrameId] = useState<string | null>(null);
  const [previewLightBg, setPreviewLightBg] = useState(false);
  const [newFrameName, setNewFrameName] = useState('');
  const [newFrameSvipLevel, setNewFrameSvipLevel] = useState<number>(7);
  const [newFrameAnimStyle, setNewFrameAnimStyle] = useState<string>('dragon_legend');
  const [newFrameColor, setNewFrameColor] = useState('#f59e0b');
  const [newFrameAssetDataUrl, setNewFrameAssetDataUrl] = useState('');
  const [editingFrameId, setEditingFrameId] = useState<string | null>(null);
  const [editFrameDraft, setEditFrameDraft] = useState<{
    name: string;
    svipLevel: number;
    animationStyle: string;
    primaryColor: string;
    assetDataUrl: string;
  }>({
    name: '',
    svipLevel: 1,
    animationStyle: 'crown_glow',
    primaryColor: '#fbbf24',
    assetDataUrl: '',
  });
  const [superAdminTargetUid, setSuperAdminTargetUid] = useState('');
  const [busySuperAdmin, setBusySuperAdmin] = useState(false);
  const [specialUidTargetQuery, setSpecialUidTargetQuery] = useState('');
  const [specialUidCode, setSpecialUidCode] = useState('111');
  const [busySpecialUid, setBusySpecialUid] = useState(false);
  const [officialTargetUid, setOfficialTargetUid] = useState('');
  const [officialDurationHours, setOfficialDurationHours] = useState<-1 | 24 | 48 | 168 | 720>(-1);
  const [busyOfficialFrame, setBusyOfficialFrame] = useState(false);
  const [officialHolders, setOfficialHolders] = useState<
    Array<{ id: string; uniqueUid: string; username: string; avatarUrl: string; svipLevel: number; officialBadgeUntil: number }>
  >([]);

  // Direct Send Coins to User ID (Coin Management Tab)
  const [coinTargetUid, setCoinTargetUid] = useState('');
  const [coinAmountInput, setCoinAmountInput] = useState('50000');
  const [coinNoteInput, setCoinNoteInput] = useState('');
  const [sendingCoins, setSendingCoins] = useState(false);
  const [inspectorCoinsInput, setInspectorCoinsInput] = useState('25000');
  const [recentCoinCredits, setRecentCoinCredits] = useState<
    Array<{ id: string; targetUid: string; targetUsername: string; amount: number; newBalance: number; at: string }>
  >([]);

  // Admin Create Room form
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [newRoomOwnerUid, setNewRoomOwnerUid] = useState('');
  const [newRoomCategory, setNewRoomCategory] = useState('Party');
  const [newRoomCountry, setNewRoomCountry] = useState('Pakistan');
  const [newRoomLanguage, setNewRoomLanguage] = useState('Urdu');
  const [newRoomSeats, setNewRoomSeats] = useState<8 | 10 | 12 | 13>(12);
  const [newRoomThemeId, setNewRoomThemeId] = useState(CURATED_IMAGE_THEMES[0]?.id || 'aurora_palace');
  const [newRoomCoverDataUrl, setNewRoomCoverDataUrl] = useState('');
  const adminRoomCoverInputRef = useRef<HTMLInputElement | null>(null);
  const [newRoomFeatured, setNewRoomFeatured] = useState(true);
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Catalog Create Gift / VIP forms
  const [giftName, setGiftName] = useState('');
  const [giftIcon, setGiftIcon] = useState('💎');
  const [giftPrice, setGiftPrice] = useState('1500');
  const [giftCategory, setGiftCategory] = useState('Gifts');
  const [giftAnimationType, setGiftAnimationType] = useState('burst');
  const [giftMediaDataUrl, setGiftMediaDataUrl] = useState('');
  const [giftMediaFileName, setGiftMediaFileName] = useState('');
  const [creatingGift, setCreatingGift] = useState(false);
  const [editingGiftId, setEditingGiftId] = useState<string | null>(null);
  const [editGiftDraft, setEditGiftDraft] = useState<{
    name: string;
    coinPrice: string;
    category: string;
    animationType: string;
    dataUrl: string;
  }>({ name: '', coinPrice: '', category: 'Gifts', animationType: 'burst', dataUrl: '' });
  const [vipTier, setVipTier] = useState('15');
  const [vipName, setVipName] = useState('');
  const [vipPrice, setVipPrice] = useState('6000');

  // Offline Coin Sellers Management state
  type AdminCoinSellerItem = {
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
  };
  const [coinSellersList, setCoinSellersList] = useState<AdminCoinSellerItem[]>([]);
  const [sellerTransactions, setSellerTransactions] = useState<CoinSellerTransaction[]>([]);
  const [sellerFormQuery, setSellerFormQuery] = useState('');
  const [sellerFormWhatsapp, setSellerFormWhatsapp] = useState('');
  const [sellerFormOrders3d, setSellerFormOrders3d] = useState('0');
  const [sellerFormInitialCoins, setSellerFormInitialCoins] = useState('100000');
  const [sellerFormPassword, setSellerFormPassword] = useState('');
  const [savingSeller, setSavingSeller] = useState(false);
  const [busySellerId, setBusySellerId] = useState<string | null>(null);
  const [sellerCoinModeMap, setSellerCoinModeMap] = useState<Record<string, 'add' | 'deduct' | 'set'>>({});
  const [sellerCoinAmtMap, setSellerCoinAmtMap] = useState<Record<string, string>>({});
  const [sellerCoinNoteMap, setSellerCoinNoteMap] = useState<Record<string, string>>({});
  const [sellerResetPwdMap, setSellerResetPwdMap] = useState<Record<string, string>>({});
  const [sellerTxSearch, setSellerTxSearch] = useState('');

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setErrorMsg('');
    window.setTimeout(() => setStatusMsg(''), 3500);
  };

  const loadOverview = useCallback(async () => {
    if (!getAdminPanelToken()) {
      setUnlocked(false);
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const ov = await api.getAdminOverview();
      const resolvedRole: AdminPanelRole = ov.adminRole === 'addman' ? 'addman' : 'super_admin';
      setAdminRole(resolvedRole);
      setAdminPanelRole(resolvedRole);
      if (ov.permissions) {
        setAddmanPermissions(ov.permissions);
      }

      if (resolvedRole === 'addman') {
        const perm = ov.permissions || addmanPermissions;
        const [frRes, bnrRes, splashRes, vipRes, rocketRes, officialRes] = await Promise.all([
          perm.frames ? api.adminGetFrames().catch(() => ({ frames: [] })) : Promise.resolve({ frames: [] }),
          perm.banners ? api.adminGetBanners().catch(() => ({ banners: [] })) : Promise.resolve({ banners: [] }),
          perm.banners ? api.getSplashBanner().catch(() => ({ banner: null })) : Promise.resolve({ banner: null }),
          perm.vipEntries ? api.adminGetVipEntries().catch(() => ({ entries: [] })) : Promise.resolve({ entries: [] }),
          perm.rocket ? api.adminGetRocketConfig().catch(() => null) : Promise.resolve(null),
          perm.frames ? api.adminGetOfficialFrameHolders().catch(() => ({ holders: [] })) : Promise.resolve({ holders: [] }),
        ]);
        setUsers([]);
        setRooms([]);
        setOrders([]);
        setVipPackages([]);
        setCoinSellersList([]);
        setSellerTransactions([]);
        setAuditLogs([]);
        setGifts(ov.gifts || []);
        setFrames(frRes.frames);
        if (frRes.frames.length > 0) setCatalogFrames(frRes.frames);
        setOfficialHolders(officialRes.holders || []);
        setBanners(bnrRes.banners || []);
        setSplashBannerConfig(splashRes.banner || null);
        setSplashBannerTitle(splashRes.banner?.title || '');
        setVipEntries(vipRes.entries || []);
        if (rocketRes?.config) setRocketConfig(rocketRes.config);
        setUnlocked(true);
        return;
      }

      const [intg, frRes, bnrRes, splashRes, vipRes, sellersRes, settingsRes, logsRes, rocketRes, officialRes] = await Promise.all([
        api.getIntegrations(),
        api.adminGetFrames(),
        api.adminGetBanners(),
        api.getSplashBanner().catch(() => ({ banner: null })),
        api.adminGetVipEntries(),
        api.adminGetCoinSellers().catch(() => ({ sellers: [], transactions: [] })),
        api.adminGetSettings().catch(() => null),
        api.adminGetAuditLogs().catch(() => ({ logs: [] })),
        api.adminGetRocketConfig().catch(() => null),
        api.adminGetOfficialFrameHolders().catch(() => ({ holders: [] })),
      ]);
      setUsers(ov.users);
      setRooms(ov.rooms);
      setGifts(ov.gifts);
      setVipPackages(ov.vipPackages);
      setOrders(ov.orders);
      setIntegrations(intg);
      setFrames(frRes.frames);
      setCatalogFrames(frRes.frames);
      setOfficialHolders(officialRes.holders || []);
      setBanners(bnrRes.banners || []);
      setSplashBannerConfig(splashRes.banner || null);
      setSplashBannerTitle(splashRes.banner?.title || '');
      setVipEntries(vipRes.entries || []);
      setCoinSellersList(sellersRes.sellers || []);
      setSellerTransactions(sellersRes.transactions || []);
      if (settingsRes?.settings) setAppSettings(settingsRes.settings);
      if (rocketRes?.config) setRocketConfig(rocketRes.config);
      setAuditLogs(logsRes.logs || []);
      setUnlocked(true);

      // First bulk-restore any active users, permanent rooms & DP media from Cloud Firestore
      // (runs once per panel session so restarts never hide active users), then safely back up
      // without ever downgrading newer cloud progress.
      if (isFirebaseAdminUser()) {
        void (async () => {
          let latestUsers = ov.users || [];
          let latestRooms = ov.rooms || [];

          if (!cloudBulkRestoredRef.current) {
            cloudBulkRestoredRef.current = true;
            try {
              const restoreRes = await runChunkedAdminCloudRestore(
                (batch) => api.adminCloudRestoreAll(batch),
                500
              );
              const totalChanged =
                (restoreRes.restoredUsers || 0) +
                (restoreRes.updatedUsers || 0) +
                (restoreRes.restoredRooms || 0) +
                (restoreRes.restoredMedia || 0);
              if (totalChanged > 0) {
                const [refreshed, refreshedSellers] = await Promise.all([
                  api.getAdminOverview().catch(() => null),
                  api.adminGetCoinSellers().catch(() => null),
                ]);
                if (refreshed) {
                  latestUsers = refreshed.users || latestUsers;
                  latestRooms = refreshed.rooms || latestRooms;
                  setUsers(latestUsers);
                  setRooms(latestRooms);
                }
                if (refreshedSellers) {
                  setCoinSellersList(refreshedSellers.sellers || []);
                  setSellerTransactions(refreshedSellers.transactions || []);
                }
              }
            } catch {
              // Non-blocking: keep local overview visible even if Firestore list fails
            }
          }

          for (const u of latestUsers) {
            const rec = u as unknown as Record<string, unknown>;
            if (!String(rec.firebase_uid || '').trim()) continue;
            const isCleanFresh = Number(rec.svip_level || 0) === 0 && Number(rec.user_level || 0) === 0;
            await adminSyncTargetCloudUser(rec, [], { clearOwnedItems: isCleanFresh }).catch(() => undefined);
          }
          for (const r of latestRooms) {
            const rec = r as Record<string, unknown>;
            const ownerFbUid = String(rec.owner_firebase_uid || '').trim();
            if (!ownerFbUid) continue;
            await syncCloudUserRoom(
              rec,
              ownerFbUid,
              String(rec.owner_unique_uid || '10012026')
            ).catch(() => undefined);
          }
        })();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Session expired';
      if (msg.toLowerCase().includes('admin') || msg.toLowerCase().includes('unauthorized')) {
        setAdminPanelToken(null);
        setAdminPanelRole(null);
        setUnlocked(false);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (unlocked) {
      loadOverview();
    }
  }, [unlocked, loadOverview]);

  useEffect(() => {
    if (!unlocked) return;
    const offOrder = wsClient.on('admin:order_created', () => {
      if (adminRole === 'super_admin') loadOverview();
    });
    const offFrames = wsClient.on('frames:catalog_updated', () => {
      loadOverview();
    });
    const offBanners = wsClient.on('banners:updated', () => {
      api.adminGetBanners().then((res) => setBanners(res.banners || [])).catch(() => {});
    });
    const offSplashBanner = wsClient.on('splash_banner:updated', () => {
      api
        .getSplashBanner()
        .then((res) => {
          setSplashBannerConfig(res.banner || null);
          setSplashBannerTitle(res.banner?.title || '');
        })
        .catch(() => {});
    });
    const offVipEntries = wsClient.on('vip_entries:updated', (payload) => {
      const data = payload as { entries?: VipEntryConfig[] };
      if (Array.isArray(data?.entries)) {
        setVipEntries(data.entries);
      } else {
        api.adminGetVipEntries().then((res) => setVipEntries(res.entries || [])).catch(() => {});
      }
    });
    const offSellers = wsClient.on('sellers:updated', () => {
      if (adminRole !== 'super_admin') return;
      api
        .adminGetCoinSellers()
        .then((res) => {
          setCoinSellersList(res.sellers || []);
          setSellerTransactions(res.transactions || []);
        })
        .catch(() => {});
    });
    const offPermissions = wsClient.on('admin:permissions_updated', (payload) => {
      const data = payload as { permissions?: AddmanPermissions };
      if (data?.permissions) {
        setAddmanPermissions(data.permissions);
      }
    });
    return () => {
      offOrder();
      offFrames();
      offBanners();
      offSplashBanner();
      offVipEntries();
      offSellers();
      offPermissions();
    };
  }, [unlocked, adminRole, loadOverview]);

  useEffect(() => {
    if (!unlocked) return;
    let cancelled = false;
    api
      .getAdminAccount()
      .then((res) => {
        if (!cancelled && res.adminEmail) setActiveAdminEmail(res.adminEmail);
      })
      .catch(() => {
        // Ignore if token expired; overview loader handles re-locking
      });
    return () => {
      cancelled = true;
    };
  }, [unlocked]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    setUnlockSuccess('');
    const normalizedEmail = adminEmail.trim().toLowerCase();
    const trimmedPassword = passcode.trim();
    if (!normalizedEmail || !trimmedPassword) {
      setUnlockError('Please enter both Gmail and password');
      return;
    }
    setUnlocking(true);
    try {
      const res = await api.unlockAdminPanel(normalizedEmail, trimmedPassword);
      const nextRole: AdminPanelRole = res.adminRole === 'addman' ? 'addman' : 'super_admin';
      setAdminPanelToken(res.adminToken);
      setAdminPanelRole(nextRole);
      setAdminRole(nextRole);
      setActiveAdminEmail(res.adminEmail || normalizedEmail);
      if (res.permissions) setAddmanPermissions(res.permissions);
      setTab(nextRole === 'addman' ? 'banners' : 'requests');
      setPasscode('');
      setUnlocked(true);
      await loadOverview();
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Invalid Gmail or password');
    } finally {
      setUnlocking(false);
    }
  };

  const openLoginChangePasswordMode = () => {
    setUnlockError('');
    setUnlockSuccess('');
    setChangePasswordError('');
    setChangePasswordSuccess('');
    setOldPasswordInput('');
    setNewPasswordInput('');
    setConfirmPasswordInput('');
    setShowOldPwd(false);
    setShowNewPwd(false);
    setShowConfirmPwd(false);
    setLockScreenMode('change_password');
  };

  const handleLoginScreenChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePasswordError('');
    setChangePasswordSuccess('');
    const normalizedEmail = adminEmail.trim().toLowerCase();
    const oldPwd = oldPasswordInput.trim();
    const newPwd = newPasswordInput.trim();
    const confirmPwd = confirmPasswordInput.trim();
    if (!normalizedEmail || !oldPwd || !newPwd || !confirmPwd) {
      setChangePasswordError('Please enter Gmail, old password, new password, and confirm password.');
      return;
    }
    if (newPwd.length < 6) {
      setChangePasswordError('New password must be at least 6 characters long.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setChangePasswordError('New password and confirm password do not match.');
      return;
    }
    if (newPwd === oldPwd) {
      setChangePasswordError('New password must be different from old password.');
      return;
    }
    setChangingPassword(true);
    try {
      const res = await api.changeAdminPasswordByCredentials(normalizedEmail, oldPwd, newPwd, confirmPwd);
      setOldPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setPasscode('');
      setUnlockError('');
      setUnlockSuccess(res.message || 'Password changed successfully! Now login with your new password.');
      setLockScreenMode('login');
    } catch (err) {
      setChangePasswordError(err instanceof Error ? err.message : 'Failed to change password');
    } finally {
      setChangingPassword(false);
    }
  };

  const openChangePasswordModal = () => {
    setOldPasswordInput('');
    setNewPasswordInput('');
    setConfirmPasswordInput('');
    setShowOldPwd(false);
    setShowNewPwd(false);
    setShowConfirmPwd(false);
    setChangePasswordError('');
    setChangePasswordSuccess('');
    setShowChangePasswordModal(true);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePasswordError('');
    setChangePasswordSuccess('');
    const oldPwd = oldPasswordInput.trim();
    const newPwd = newPasswordInput.trim();
    const confirmPwd = confirmPasswordInput.trim();
    if (!oldPwd || !newPwd || !confirmPwd) {
      setChangePasswordError('Please fill in old password, new password, and confirm password.');
      return;
    }
    if (newPwd.length < 6) {
      setChangePasswordError('New password must be at least 6 characters long.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setChangePasswordError('New password and confirm password do not match.');
      return;
    }
    if (newPwd === oldPwd) {
      setChangePasswordError('New password must be different from old password.');
      return;
    }
    setChangingPassword(true);
    try {
      const res = await api.changeAdminPassword(oldPwd, newPwd, confirmPwd);
      setOldPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      const msg = res.message || 'Password changed successfully!';
      setChangePasswordSuccess(msg);
      flash(msg);
      window.setTimeout(() => {
        setShowChangePasswordModal(false);
        setChangePasswordSuccess('');
      }, 1200);
    } catch (err) {
      setChangePasswordError(err instanceof Error ? err.message : 'Failed to change password');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleLockPanel = () => {
    setAdminPanelToken(null);
    setAdminPanelRole(null);
    setAdminRole('super_admin');
    setUnlocked(false);
    setPasscode('');
    setShowChangePasswordModal(false);
    setOldPasswordInput('');
    setNewPasswordInput('');
    setConfirmPasswordInput('');
    setSelectedUserId(null);
  };

  const handleAssignTempBadge = async (
    target: AdminUserRecord,
    badgeType: 'cs' | 'official' | 'guide',
    hours: 0 | 24 | 48 | 168 | 720 | -1
  ) => {
    setBusyTempBadge(true);
    setErrorMsg('');
    try {
      const res = await api.adminAssignTempBadge(target.id, badgeType, hours, true);
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      const label = badgeType === 'cs' ? 'CS' : badgeType === 'official' ? 'OFFICIAL' : 'GUIDE';
      const durText =
        hours === -1 ? 'permanently' : hours === 168 ? 'for 7 days' : hours === 720 ? 'for 30 days' : `for ${hours}h`;
      const uidSuffix = res.assignedSpecialUid ? ` + Permanent Special ID: ${res.assignedSpecialUid}` : '';
      flash(
        hours !== 0
          ? `Assigned ${label} badge & frame to ${target.username} ${durText}${uidSuffix}.`
          : `Removed ${label} badge from ${target.username}.`
      );
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update badge');
    } finally {
      setBusyTempBadge(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg('');
    try {
      const res = await api.adminUpdateSettings(appSettings);
      setAppSettings(res.settings);
      flash('App Settings updated and logged.');
      const logsRes = await api.adminGetAuditLogs().catch(() => null);
      if (logsRes) setAuditLogs(logsRes.logs || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveRocketConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingRocket(true);
    setErrorMsg('');
    try {
      const res = await api.adminUpdateRocketConfig(rocketConfig);
      setRocketConfig(res.config);
      flash('Rocket settings saved and applied to live rooms.');
      const logsRes = await api.adminGetAuditLogs().catch(() => null);
      if (logsRes) setAuditLogs(logsRes.logs || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save Rocket settings');
    } finally {
      setSavingRocket(false);
    }
  };

  const handleResetRocketConfig = async () => {
    setResettingRocket(true);
    setErrorMsg('');
    try {
      const res = await api.adminResetRocketConfig();
      setRocketConfig(res.config);
      flash('Rocket settings reset to defaults (10M–50M req, 1.5M–8.5M rewards, 800K Frame reward).');
      const logsRes = await api.adminGetAuditLogs().catch(() => null);
      if (logsRes) setAuditLogs(logsRes.logs || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset Rocket settings');
    } finally {
      setResettingRocket(false);
    }
  };

  const updateRocketTierField = (
    tierNum: number,
    patch: Partial<{ requiredCoins: number; rewardCoins: number; enabled: boolean; videoUrl?: string }>
  ) => {
    setRocketConfig((prev) => ({
      ...prev,
      tiers: prev.tiers.map((t) => (t.tier === tierNum ? { ...t, ...patch } : t)),
    }));
  };

  const handleUploadRocketTierVideo = async (tierNum: number, file: File | null) => {
    if (!file) return;
    setUploadingRocketVideoTier(tierNum);
    setErrorMsg('');
    try {
      const res = await api.adminUploadRocketTierVideo(tierNum, file);
      setRocketConfig(res.config);
      flash(`LV${tierNum} Rocket video saved permanently with real sound.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Unable to upload LV${tierNum} rocket video`);
    } finally {
      setUploadingRocketVideoTier(null);
    }
  };

  const handleDeleteRocketTierVideo = async (tierNum: number) => {
    setUploadingRocketVideoTier(tierNum);
    setErrorMsg('');
    try {
      const res = await api.adminDeleteRocketTierVideo(tierNum);
      setRocketConfig(res.config);
      flash(`LV${tierNum} custom rocket video removed.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Unable to remove LV${tierNum} rocket video`);
    } finally {
      setUploadingRocketVideoTier(null);
    }
  };

  const handleApproveOrder = async (order: PaymentOrder) => {
    setBusyOrderId(order.id);
    setErrorMsg('');
    try {
      const note = (orderNoteMap[order.id] || '').trim() || 'Payment verified & credited';
      const res = await api.approvePaymentOrder(order.id, note);
      const ptsMsg = res.svipPointsAdded ? ` +${res.svipPointsAdded.toLocaleString()} SVIP Pts` : '';
      const svipMsg = res.svipNewlyUnlocked && res.unlockedSvipLevel ? ` • SVIP ${res.unlockedSvipLevel} Unlocked!` : '';
      flash(`Approved ${order.coins_amount.toLocaleString()} Coins${ptsMsg} for ${order.username || order.unique_uid}${svipMsg}`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to approve request');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRejectOrder = async (order: PaymentOrder) => {
    setBusyOrderId(order.id);
    setErrorMsg('');
    try {
      const note = (orderNoteMap[order.id] || '').trim() || 'Transaction reference not matched';
      await api.rejectPaymentOrder(order.id, note);
      flash(`Rejected payment request ${order.id}`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reject request');
    } finally {
      setBusyOrderId(null);
    }
  };

  const formatBanCountdown = (bannedUntil?: number): string => {
    const until = Number(bannedUntil || 0);
    if (!until) return 'Manual Admin Unblock';
    const diff = until - Date.now();
    if (diff <= 0) return 'Unblocking shortly...';
    const totalMins = Math.ceil(diff / 60000);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hrs >= 24) {
      const days = Math.floor(hrs / 24);
      const remHrs = hrs % 24;
      return `Unblocks in ${days}d ${remHrs}h`;
    }
    return hrs > 0 ? `Unblocks in ${hrs}h ${mins}m` : `Unblocks in ${mins}m`;
  };

  const handleBlockToggle = async (target: AdminUserRecord, block: boolean, customHours?: number) => {
    setBusyUserId(target.id);
    setErrorMsg('');
    const hrs = block ? Number(customHours ?? banHoursInput ?? 0) : 0;
    try {
      await api.adminUpdateUser(target.id, {
        isBanned: block,
        banReason: block ? banReasonInput.trim() || 'Blocked by Admin Console' : '',
        banHours: hrs,
      });
      setBanReasonInput('');
      flash(
        block
          ? `User ID ${target.unique_uid} blocked${hrs > 0 ? ` for ${hrs}h (auto-unblock enabled)` : ' (Manual Unblock)'}.`
          : `User ID ${target.unique_uid} (${target.username}) has been UNBLOCKED.`
      );
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update block status');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleAdjustCoins = async (target: AdminUserRecord, delta: number) => {
    setBusyUserId(target.id);
    setErrorMsg('');
    try {
      const res = await api.adminUpdateUser(target.id, { coinsAdjust: delta });
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      const ptsMsg = res.svipPointsAdded ? ` (+${res.svipPointsAdded.toLocaleString()} SVIP Pts)` : '';
      const svipMsg = res.svipNewlyUnlocked && res.unlockedSvipLevel ? ` • SVIP ${res.unlockedSvipLevel} Unlocked!` : '';
      flash(`${delta > 0 ? '+' : ''}${delta.toLocaleString()} Coins${ptsMsg} updated for ${target.username}${svipMsg}`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to adjust coins');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleSendCoinsToUid = async (e?: React.FormEvent, overrideUid?: string, overrideAmount?: number) => {
    if (e) e.preventDefault();
    const target = (overrideUid ?? coinTargetUid).trim();
    const parsedAmount = Math.floor(Number(overrideAmount ?? coinAmountInput));
    if (!target) {
      setErrorMsg('Please enter the User ID (UID) first.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Please enter a valid positive coin amount.');
      return;
    }
    setSendingCoins(true);
    setErrorMsg('');
    try {
      const res = await api.adminSendCoins(target, parsedAmount, coinNoteInput.trim() || undefined);
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      setRecentCoinCredits((prev) => [
        {
          id: `${Date.now()}`,
          targetUid: res.targetUid,
          targetUsername: res.targetUsername,
          amount: res.sentAmount,
          newBalance: Number(res.user?.coins || 0),
          at: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 9),
      ]);
      const ptsMsg = res.svipPointsAdded ? ` (+${res.svipPointsAdded.toLocaleString()} SVIP Pts)` : '';
      const svipMsg = res.svipNewlyUnlocked && res.unlockedSvipLevel ? ` • SVIP ${res.unlockedSvipLevel} Unlocked!` : '';
      flash(
        `Sent +${res.sentAmount.toLocaleString()} Coins${ptsMsg} to ${res.targetUsername} (ID: ${res.targetUid})${svipMsg}`
      );
      if (!overrideUid) {
        setCoinNoteInput('');
      }
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send coins to that User ID');
    } finally {
      setSendingCoins(false);
    }
  };

  const handleSaveCoinSeller = async (e: React.FormEvent) => {
    e.preventDefault();
    const userQuery = sellerFormQuery.trim();
    const whatsappNumber = sellerFormWhatsapp.trim();
    if (!userQuery || !whatsappNumber) {
      setErrorMsg('User ID / Username and WhatsApp number are required.');
      return;
    }
    setSavingSeller(true);
    setErrorMsg('');
    try {
      const orders3d = Math.max(0, Math.floor(Number(sellerFormOrders3d) || 0));
      const initialCoins = Math.max(0, Math.floor(Number(sellerFormInitialCoins) || 0));
      const res = await api.adminSaveCoinSeller({
        userQuery,
        whatsappNumber,
        orders3d,
        initialCoins,
        initialPassword: sellerFormPassword.trim() || undefined,
      });
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      flash(
        `Saved Official Coin Seller: ${res.user.username} (ID: ${res.user.uniqueUid}) with ${Number(res.user.sellerCoins || 0).toLocaleString()} Seller Coins.`
      );
      setSellerFormQuery('');
      setSellerFormWhatsapp('');
      setSellerFormPassword('');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save coin seller');
    } finally {
      setSavingSeller(false);
    }
  };

  const handleAdjustSellerCoins = async (seller: AdminCoinSellerItem) => {
    const mode = sellerCoinModeMap[seller.id] || 'add';
    const rawAmt = Math.floor(Number(sellerCoinAmtMap[seller.id] || 0));
    if (!Number.isFinite(rawAmt) || rawAmt < 0 || (mode !== 'set' && rawAmt <= 0)) {
      setErrorMsg('Enter a valid coin amount.');
      return;
    }
    setBusySellerId(seller.id);
    setErrorMsg('');
    try {
      const note = (sellerCoinNoteMap[seller.id] || '').trim() || undefined;
      const res = await api.adminAdjustSellerCoins(seller.id, rawAmt, mode, note);
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      flash(
        `Updated ${seller.username}'s stock (${mode}): ${res.sellerCoins.toLocaleString()} available coins.`
      );
      setSellerCoinAmtMap((prev) => ({ ...prev, [seller.id]: '' }));
      setSellerCoinNoteMap((prev) => ({ ...prev, [seller.id]: '' }));
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to adjust seller coins');
    } finally {
      setBusySellerId(null);
    }
  };

  const handleToggleSellerFreeze = async (seller: AdminCoinSellerItem) => {
    setBusySellerId(seller.id);
    setErrorMsg('');
    try {
      const nextFrozen = !seller.isFrozen;
      const res = await api.adminToggleSellerFreeze(seller.id, nextFrozen);
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      flash(
        nextFrozen
          ? `Frozen Coin Seller account for ${seller.username}.`
          : `Activated Coin Seller account for ${seller.username}.`
      );
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to toggle seller freeze state');
    } finally {
      setBusySellerId(null);
    }
  };

  const handleResetSellerPassword = async (seller: AdminCoinSellerItem) => {
    setBusySellerId(seller.id);
    setErrorMsg('');
    try {
      const newPassword = (sellerResetPwdMap[seller.id] || '').trim();
      const res = await api.adminResetSellerPassword(seller.id, newPassword || undefined);
      setSellerResetPwdMap((prev) => ({ ...prev, [seller.id]: '' }));
      flash(
        res.cleared
          ? `Cleared password for ${seller.username}. Seller can now set a fresh password.`
          : `Updated password for ${seller.username}.`
      );
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset seller password');
    } finally {
      setBusySellerId(null);
    }
  };

  const handleRemoveCoinSeller = async (seller: AdminCoinSellerItem) => {
    setBusySellerId(seller.id);
    setErrorMsg('');
    try {
      const res = await api.adminRemoveCoinSeller(seller.id);
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      flash(`Removed Coin Seller badge & permissions from ${seller.username} (ID: ${seller.uniqueUid}).`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove coin seller');
    } finally {
      setBusySellerId(null);
    }
  };

  const handleAdminCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newRoomTitle.trim().length < 3) {
      setErrorMsg('Room title must be at least 3 characters.');
      return;
    }
    setCreatingRoom(true);
    setErrorMsg('');
    try {
      const res = await api.adminCreateRoom({
        title: newRoomTitle.trim(),
        ownerUid: newRoomOwnerUid.trim() || undefined,
        category: newRoomCategory,
        country: newRoomCountry,
        language: newRoomLanguage,
        maxSeats: newRoomSeats,
        themeId: newRoomThemeId,
        coverDataUrl: newRoomCoverDataUrl || undefined,
        isFeatured: newRoomFeatured,
      });
      setNewRoomTitle('');
      setNewRoomOwnerUid('');
      setNewRoomCoverDataUrl('');
      flash(`Created room "${res.room.title}" (${res.room.maxSeats} mics).`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create room');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleToggleRole = async (target: AdminUserRecord) => {
    setBusyUserId(target.id);
    try {
      const res = await api.adminUpdateUser(target.id, { role: target.role === 'admin' ? 'user' : 'admin' });
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      flash(`Updated role for ${target.username}`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to change role');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleRoomActive = async (r: Record<string, unknown>) => {
    setErrorMsg('');
    try {
      await api.adminUpdateRoom(String(r.id), { isActive: !Boolean(r.is_active) });
      flash('Room active status updated.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update room status');
    }
  };

  const handleToggleRoomFeatured = async (r: Record<string, unknown>) => {
    setErrorMsg('');
    try {
      await api.adminUpdateRoom(String(r.id), { isFeatured: !Boolean(r.is_featured) });
      flash('Room featured status updated.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update featured status');
    }
  };

  const handleToggleRoomPinned = async (r: Record<string, unknown>) => {
    setErrorMsg('');
    try {
      const nextPinned = !Boolean(r.is_pinned);
      await api.adminUpdateRoom(String(r.id), { isPinned: nextPinned });
      flash(nextPinned ? 'Room pinned to TOP of Home!' : 'Room unpinned.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update room pin status');
    }
  };

  const handleToggleAdminBadge = async (uid: string, enabled: boolean) => {
    setErrorMsg('');
    setBusySuperAdmin(true);
    try {
      const res = await api.adminSetAdminBadge(uid, enabled);
      flash(
        enabled
          ? `Admin Tag granted!${res.assignedSpecialUid ? ` (2-Digit ID: ${res.assignedSpecialUid})` : ''}`
          : 'Admin Tag revoked.'
      );
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update Admin Tag');
    } finally {
      setBusySuperAdmin(false);
    }
  };

  const handleGiftMediaFileChange = (
    file: File | undefined,
    onLoaded: (dataUrl: string, fileName: string, isVideo: boolean) => void
  ) => {
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const maxBytes = isVideo ? 18 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setErrorMsg(isVideo ? 'Gift video must be under 18MB.' : 'Gift image must be under 5MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoaded(reader.result, file.name, isVideo);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateGift = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setCreatingGift(true);
    try {
      await api.adminCreateGift({
        name: giftName.trim(),
        icon: giftMediaDataUrl ? undefined : giftIcon.trim() || '🎁',
        dataUrl: giftMediaDataUrl || undefined,
        coinPrice: Number(giftPrice),
        category: giftCategory,
        animationType: giftAnimationType,
        isLucky: giftCategory === 'Lucky',
      });
      setGiftName('');
      setGiftMediaDataUrl('');
      setGiftMediaFileName('');
      flash('New virtual gift added and synced live.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add gift');
    } finally {
      setCreatingGift(false);
    }
  };

  const handleSaveEditGift = async (giftId: string) => {
    setErrorMsg('');
    try {
      await api.adminUpdateGift(giftId, {
        name: editGiftDraft.name.trim() || undefined,
        coinPrice: Number(editGiftDraft.coinPrice) > 0 ? Number(editGiftDraft.coinPrice) : undefined,
        category: editGiftDraft.category,
        animationType: editGiftDraft.animationType,
        isLucky: editGiftDraft.category === 'Lucky',
        dataUrl: editGiftDraft.dataUrl || undefined,
      });
      setEditingGiftId(null);
      flash('Gift updated and synced live.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update gift');
    }
  };

  const handleToggleGift = async (g: GiftItem) => {
    setErrorMsg('');
    try {
      await api.adminUpdateGift(g.id, { isActive: !Boolean(g.is_active) });
      flash('Gift catalog updated.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to toggle gift');
    }
  };

  const handleCreateVip = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api.adminCreateVip({
        tierLevel: Number(vipTier),
        name: vipName,
        diamondPrice: Number(vipPrice),
        perks: 'Custom VIP crown, priority room rank & spotlight',
      });
      setVipName('');
      flash('VIP package added.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create VIP package');
    }
  };

  const handleToggleVip = async (v: VipPackage) => {
    setErrorMsg('');
    try {
      await api.adminUpdateVip(v.id, { isActive: !Boolean(v.is_active) });
      flash('VIP package updated.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update VIP package');
    }
  };

  const handleSetUserSvip = async (target: AdminUserRecord, nextSvip: number) => {
    setBusyUserId(target.id);
    setErrorMsg('');
    try {
      const res = await api.adminUpdateUser(target.id, { svipLevel: nextSvip });
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      flash(`Updated ${target.username} to SVIP ${nextSvip} (SVIP 1-${nextSvip} frames unlocked).`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update SVIP level');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleSetUserFrame = async (
    target: AdminUserRecord,
    selectedFrameId: string,
    frameEquipped: boolean
  ) => {
    setBusyUserId(target.id);
    setErrorMsg('');
    try {
      const res = await api.adminUpdateUser(target.id, { selectedFrameId, frameEquipped });
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      flash(
        frameEquipped
          ? `Assigned frame ${selectedFrameId} to ${target.username}.`
          : `Removed equipped frame for ${target.username}.`
      );
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update user frame');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleAssignSuperAdminByUid = async (targetQuery: string, enabled: boolean) => {
    const clean = targetQuery.trim();
    if (!clean) {
      setErrorMsg('Please enter a User ID number (e.g. 100001).');
      return;
    }
    setBusySuperAdmin(true);
    setErrorMsg('');
    try {
      const res = await api.adminGrantSuperAdminFrame(clean, enabled);
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      const uidSuffix = res.assignedSpecialUid ? ` + Permanent Special ID ${res.assignedSpecialUid}` : '';
      flash(
        enabled
          ? `Super Admin Frame, Medal & ID Tag activated for ${res.user.username} (ID: ${res.user.uniqueUid})${uidSuffix}.`
          : `Removed Super Admin Frame, Medal & ID Tag from ${res.user.username} (ID: ${res.user.uniqueUid}).`
      );
      if (enabled) setSuperAdminTargetUid('');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update Super Admin frame');
    } finally {
      setBusySuperAdmin(false);
    }
  };

  const handleAssignPermanentSpecialUid = async (targetQuery: string, customUid: string) => {
    const cleanTarget = targetQuery.trim();
    const cleanUid = customUid.trim();
    if (!cleanTarget) {
      setErrorMsg('Please enter a User ID or username first.');
      return;
    }
    if (!/^\d{3,4}$/.test(cleanUid)) {
      setErrorMsg('Special Custom ID must be 3 or 4 digits (e.g. 111, 444, 555).');
      return;
    }
    const found = users.find(
      (u) =>
        u.unique_uid.toLowerCase() === cleanTarget.toLowerCase() ||
        u.id.toLowerCase() === cleanTarget.toLowerCase() ||
        u.username.toLowerCase() === cleanTarget.toLowerCase()
    );
    if (!found) {
      setErrorMsg(`User "${cleanTarget}" not found in user list.`);
      return;
    }
    setBusySpecialUid(true);
    setErrorMsg('');
    try {
      const res = await api.adminAssignSpecialUid(found.id, cleanUid);
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      flash(`Permanent Special ID ${res.assignedSpecialUid} assigned to ${res.user.username}!`);
      setSpecialUidTargetQuery('');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to assign special 3-digit ID');
    } finally {
      setBusySpecialUid(false);
    }
  };

  const handleAssignOfficialByUid = async (
    targetQuery: string,
    enabled: boolean,
    hours?: 0 | 24 | 48 | 168 | 720 | -1
  ) => {
    const clean = targetQuery.trim();
    if (!clean) {
      setErrorMsg('Please enter a User ID number (e.g. 100001).');
      return;
    }
    setBusyOfficialFrame(true);
    setErrorMsg('');
    try {
      const res = await api.adminGrantOfficialFrame(clean, enabled, enabled ? (hours ?? officialDurationHours) : 0);
      if (res.user) {
        await adminSyncTargetCloudUser(res.user as unknown as Record<string, unknown>, [], { force: true }).catch(() => undefined);
      }
      const uidSuffix = res.assignedSpecialUid ? ` + Permanent Special ID ${res.assignedSpecialUid}` : '';
      flash(
        enabled
          ? `OFFICIAL Royal Frame & OFFICIAL Tag sent to ${res.user.username} (ID: ${res.user.uniqueUid})${uidSuffix}.`
          : `Removed OFFICIAL Royal Frame & OFFICIAL Tag from ${res.user.username} (ID: ${res.user.uniqueUid}).`
      );
      if (enabled) setOfficialTargetUid('');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update Official frame');
    } finally {
      setBusyOfficialFrame(false);
    }
  };

  const handleFrameFileUpload = async (file: File | undefined, onLoaded: (dataUrl: string) => void) => {
    if (!file) return;
    if (!['image/png', 'image/webp', 'image/jpeg', 'image/jpg'].includes(file.type) && !/\.(png|webp|jpe?g)$/i.test(file.name)) {
      setErrorMsg('Please upload a PNG, WebP, or JPG circular frame.');
      return;
    }
    try {
      setErrorMsg('');
      const cleaned = await removeFrameBackgroundDataUrl(file);
      onLoaded(cleaned);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process uploaded frame image.');
    }
  };

  const handleCreateFrame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFrameName.trim()) return;
    setBusyFrameId('creating');
    setErrorMsg('');
    try {
      await api.adminCreateFrame({
        name: newFrameName.trim(),
        svipLevel: newFrameSvipLevel,
        primaryColor: newFrameColor,
        glowColor: `${newFrameColor}cc`,
        animationStyle: newFrameAnimStyle,
        isEnabled: true,
        assetDataUrl: newFrameAssetDataUrl || undefined,
      });
      setNewFrameName('');
      setNewFrameAssetDataUrl('');
      flash('New SVIP circular frame created and synced.');
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create frame');
    } finally {
      setBusyFrameId(null);
    }
  };

  const startEditingFrame = (f: SvipFrameAsset) => {
    setEditingFrameId(f.id);
    setEditFrameDraft({
      name: f.name,
      svipLevel: f.svipLevel,
      animationStyle: f.animationStyle,
      primaryColor: f.primaryColor,
      assetDataUrl: '',
    });
  };

  const handleSaveFrameEdit = async (frame: SvipFrameAsset) => {
    setBusyFrameId(frame.id);
    setErrorMsg('');
    try {
      await api.adminUpdateFrame(frame.id, {
        name: editFrameDraft.name.trim() || frame.name,
        svipLevel: editFrameDraft.svipLevel,
        animationStyle: editFrameDraft.animationStyle,
        primaryColor: editFrameDraft.primaryColor,
        glowColor: `${editFrameDraft.primaryColor}cc`,
        assetDataUrl: editFrameDraft.assetDataUrl || undefined,
      });
      setEditingFrameId(null);
      flash(`Frame "${editFrameDraft.name.trim() || frame.name}" updated.`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update frame');
    } finally {
      setBusyFrameId(null);
    }
  };

  const handleToggleFrameEnabled = async (frame: SvipFrameAsset) => {
    setBusyFrameId(frame.id);
    setErrorMsg('');
    try {
      await api.adminUpdateFrame(frame.id, { isEnabled: !frame.isEnabled });
      flash(`${frame.name} ${!frame.isEnabled ? 'enabled' : 'disabled'}.`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to toggle frame status');
    } finally {
      setBusyFrameId(null);
    }
  };

  const handleDeleteFrame = async (frame: SvipFrameAsset) => {
    setBusyFrameId(frame.id);
    setErrorMsg('');
    try {
      await api.adminDeleteFrame(frame.id);
      flash(`Removed custom frame "${frame.name}".`);
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete frame');
    } finally {
      setBusyFrameId(null);
    }
  };

  const handleBannerFilesUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const imageFiles = Array.from(files).filter((f) => isImageFile(f));
    if (imageFiles.length === 0) {
      setErrorMsg('Please select valid image files (JPG, PNG, WebP, GIF).');
      return;
    }
    setUploadingBanners(true);
    setErrorMsg('');
    try {
      const dataUrls = await Promise.all(
        imageFiles.map((file) => formatBannerImageDataUrl(file, 1280, 480))
      );
      let latestBanners: HomeBannerItem[] = [];
      const targetView = newBannerType === 'custom' ? 'none' : newBannerType;
      for (const dataUrl of dataUrls) {
        const res = await api.adminUploadBanner(dataUrl, {
          title: newBannerTitle.trim() || undefined,
          description: newBannerDescription.trim() || undefined,
          bannerType: newBannerType,
          targetView,
          status: newBannerStatus,
        });
        latestBanners = res.banners;
      }
      setBanners(latestBanners);
      setNewBannerTitle('');
      setNewBannerDescription('');
      flash(
        imageFiles.length === 1
          ? `Banner ${newBannerStatus === 'draft' ? 'saved as Draft' : 'published to Home Page'}.`
          : `${imageFiles.length} banners ${newBannerStatus === 'draft' ? 'saved as Draft' : 'published to Home Page'}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload banner photo');
    } finally {
      setUploadingBanners(false);
    }
  };

  const handleReplaceBannerFile = async (files: FileList | null) => {
    const targetId = replaceTargetBannerIdRef.current;
    replaceTargetBannerIdRef.current = null;
    if (!targetId || !files || files.length === 0) return;
    const file = files[0];
    if (!isImageFile(file)) {
      setErrorMsg('Please select a valid image file (JPG, PNG, WebP, GIF).');
      return;
    }
    setBusyBannerId(targetId);
    setErrorMsg('');
    try {
      const dataUrl = await formatBannerImageDataUrl(file, 1280, 480);
      const res = await api.adminUpdateBanner(targetId, { imageDataUrl: dataUrl });
      setBanners(res.banners);
      flash('Banner photo auto-fitted from gallery and published to Home Page.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to change banner photo');
    } finally {
      setBusyBannerId(null);
    }
  };

  const openAddBannerGallery = () => {
    if (uploadingBanners) return;
    addBannerInputRef.current?.click();
  };

  const openChangeBannerGallery = (bannerId: string) => {
    if (busyBannerId) return;
    replaceTargetBannerIdRef.current = bannerId;
    replaceBannerInputRef.current?.click();
  };

  const startEditingBanner = (banner: HomeBannerItem) => {
    setEditingBannerId(banner.id);
    setEditBannerDraft({
      title: banner.title || '',
      description: banner.description || '',
      bannerType: banner.bannerType || 'custom',
      targetView: banner.targetView || 'none',
      status: banner.status || 'published',
    });
  };

  const handleSaveBannerMeta = async (bannerId: string, overrideStatus?: 'draft' | 'published') => {
    setBusyBannerId(bannerId);
    setErrorMsg('');
    try {
      const res = await api.adminUpdateBanner(bannerId, {
        title: editBannerDraft.title.trim(),
        description: editBannerDraft.description.trim(),
        bannerType: editBannerDraft.bannerType,
        targetView: editBannerDraft.targetView,
        status: overrideStatus || editBannerDraft.status,
      });
      setBanners(res.banners);
      setEditingBannerId(null);
      flash('Banner details updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update banner details');
    } finally {
      setBusyBannerId(null);
    }
  };

  const handleToggleBannerStatus = async (banner: HomeBannerItem) => {
    const nextStatus = banner.status === 'draft' ? 'published' : 'draft';
    setBusyBannerId(banner.id);
    setErrorMsg('');
    try {
      const res = await api.adminUpdateBanner(banner.id, { status: nextStatus });
      setBanners(res.banners);
      flash(nextStatus === 'published' ? 'Banner published to Home Page.' : 'Banner moved to Draft.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to change banner status');
    } finally {
      setBusyBannerId(null);
    }
  };

  const handleToggleBannerActive = async (banner: HomeBannerItem) => {
    setBusyBannerId(banner.id);
    setErrorMsg('');
    try {
      const res = await api.adminUpdateBanner(banner.id, { isActive: !banner.isActive });
      setBanners(res.banners);
      flash(!banner.isActive ? 'Banner set to Active.' : 'Banner set to Inactive (hidden from users).');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update banner status');
    } finally {
      setBusyBannerId(null);
    }
  };

  const handleChangeBannerOrder = async (banner: HomeBannerItem, nextOrder: number) => {
    if (!Number.isFinite(nextOrder) || nextOrder < 1) return;
    setBusyBannerId(banner.id);
    setErrorMsg('');
    try {
      const res = await api.adminUpdateBanner(banner.id, { displayOrder: Math.trunc(nextOrder) });
      setBanners(res.banners);
      flash(`Display order updated to #${Math.trunc(nextOrder)}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update display order');
    } finally {
      setBusyBannerId(null);
    }
  };

  const handleMoveBanner = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= banners.length) return;
    const current = banners[index];
    const neighbor = banners[targetIdx];
    setBusyBannerId(current.id);
    setErrorMsg('');
    try {
      const currentOrder = current.displayOrder === neighbor.displayOrder ? index + 1 : current.displayOrder;
      const neighborOrder = current.displayOrder === neighbor.displayOrder ? targetIdx + 1 : neighbor.displayOrder;
      await api.adminUpdateBanner(current.id, { displayOrder: neighborOrder });
      const res = await api.adminUpdateBanner(neighbor.id, { displayOrder: currentOrder });
      setBanners(res.banners);
      flash('Banner display order updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reorder banners');
    } finally {
      setBusyBannerId(null);
    }
  };

  const handleDeleteBanner = async (banner: HomeBannerItem) => {
    setBusyBannerId(banner.id);
    setErrorMsg('');
    try {
      const res = await api.adminDeleteBanner(banner.id);
      setBanners(res.banners);
      setConfirmDeleteBanner(null);
      flash('Banner deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete banner');
    } finally {
      setBusyBannerId(null);
    }
  };

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );
  const blockedUsersCount = useMemo(
    () => users.filter((u) => Boolean(u.is_banned)).length,
    [users]
  );
  const verifiedOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'verified').length,
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      if (!q) return true;
      return (
        String(o.unique_uid || '').toLowerCase().includes(q) ||
        String(o.username || '').toLowerCase().includes(q) ||
        String(o.tx_reference || '').toLowerCase().includes(q) ||
        String(o.account_info || '').toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, orderSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'active' && Boolean(u.is_banned)) return false;
      if (userFilter === 'blocked' && !Boolean(u.is_banned)) return false;
      if (!q) return true;
      return (
        u.unique_uid.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        String(u.phone || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [users, userFilter, userSearch]);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) || null,
    [users, selectedUserId]
  );

  const matchedCoinTarget = useMemo(() => {
    const q = coinTargetUid.trim().toLowerCase();
    if (!q) return null;
    return (
      users.find(
        (u) =>
          u.unique_uid.toLowerCase() === q ||
          u.id.toLowerCase() === q ||
          u.username.toLowerCase() === q
      ) || null
    );
  }, [users, coinTargetUid]);

  // ---------------- PASSCODE LOCK GATE (NO CODE HINTS OR USER PASSWORDS) ----------------
  if (!unlocked) {
    return (
      <div
        className={
          embedded
            ? 'min-h-[75dvh] flex items-center justify-center p-2'
            : 'fixed inset-0 z-[70] bg-[#070312]/95 backdrop-blur-xl flex items-center justify-center p-4'
        }
      >
        <div className="w-full max-w-[400px] rounded-3xl bg-gradient-to-b from-[#1d0e3b] via-[#130826] to-[#0c051a] border border-amber-400/35 p-6 shadow-2xl space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-extrabold text-white">
                  HA Admin Console
                </h2>
                <p className="text-[11px] text-slate-400">
                  Separate Payment &amp; User Security Portal
                </p>
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300"
                aria-label="Back to App"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 text-xs text-slate-300 flex items-start gap-2.5">
            {lockScreenMode === 'change_password' ? (
              <KeyRound className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            )}
            <span>
              {lockScreenMode === 'change_password'
                ? 'Enter your Admin / Addman Gmail and Old Password first, then set your New Password.'
                : 'Sign in with your Admin / Addman Gmail and password to manage users, sellers, banners, frames, entries, and recharge requests.'}
            </span>
          </div>

          {lockScreenMode === 'login' ? (
            <>
              {unlockError && (
                <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 font-semibold">
                  {unlockError}
                </div>
              )}

              {unlockSuccess && (
                <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{unlockSuccess}</span>
                </div>
              )}

              <form onSubmit={handleUnlock} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Admin / Addman Gmail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      autoFocus
                      autoComplete="username"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="Enter Admin / Addman Gmail..."
                      className="w-full pl-10 pr-3.5 py-3 rounded-2xl bg-black/50 border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showCode ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="Enter password..."
                      className="w-full pl-10 pr-10 py-3 rounded-2xl bg-black/50 border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCode((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      aria-label="Toggle password visibility"
                    >
                      {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={openLoginChangePasswordMode}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 hover:text-amber-200 transition"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Change Password
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={unlocking || !adminEmail.trim() || !passcode.trim()}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-extrabold text-sm shadow-lg shadow-amber-500/20 hover:brightness-110 transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Unlock className="w-4 h-4" />
                  {unlocking ? 'Verifying Login...' : 'Login to Admin / Addman Panel'}
                </button>
              </form>
            </>
          ) : (
            <>
              {changePasswordError && (
                <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 font-semibold">
                  {changePasswordError}
                </div>
              )}

              <form onSubmit={handleLoginScreenChangePassword} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Admin / Addman Gmail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      autoComplete="username"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="Enter Admin / Addman Gmail..."
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-black/50 border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Old Password
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showOldPwd ? 'text' : 'password'}
                      required
                      autoFocus
                      autoComplete="current-password"
                      value={oldPasswordInput}
                      onChange={(e) => setOldPasswordInput(e.target.value)}
                      placeholder="Enter old password..."
                      className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-black/50 border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOldPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      aria-label="Toggle old password visibility"
                    >
                      {showOldPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="Enter new password (min 6 chars)..."
                      className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-black/50 border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      aria-label="Toggle new password visibility"
                    >
                      {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showConfirmPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      placeholder="Confirm new password..."
                      className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-black/50 border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLockScreenMode('login');
                      setChangePasswordError('');
                    }}
                    className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-extrabold text-sm shadow-lg shadow-amber-500/20 hover:brightness-110 transition disabled:opacity-50"
                  >
                    {changingPassword ? 'Changing Password...' : 'Change Password'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  // ---------------- UNLOCKED ADMIN CONSOLE (MOBILE PRODUCT WIDTH) ----------------
  return (
    <div
      className={
        embedded
          ? 'space-y-4 pb-10'
          : 'fixed inset-0 z-[70] bg-[#080314] overflow-y-auto'
      }
    >
      <div className={embedded ? 'space-y-4' : 'max-w-5xl mx-auto min-h-[100dvh] bg-[#0e061d] md:border-x border-amber-400/20 px-4 sm:px-6 lg:px-8 py-5 space-y-4 pb-12'}>
        {/* Admin Header */}
        <div className="p-3.5 rounded-3xl bg-gradient-to-r from-amber-500/20 via-fuchsia-600/15 to-[#170933] border border-amber-400/35 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-black/40 border border-white/10 text-slate-200 hover:bg-black/60 shrink-0"
                title="Back to App"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-sm font-black text-white flex items-center gap-1.5 truncate">
                <Shield className="w-4 h-4 text-amber-400 shrink-0" />
                {adminRole === 'addman' ? 'RUMI STAR Addman Control Center' : 'RUMI STAR Super Admin Console'}
              </h1>
              <p className="text-[10px] text-amber-200/80 truncate">
                {adminRole === 'addman'
                  ? 'Banners, Events, Room Targets, Rocket, Check-in, Assets & Entries'
                  : 'Full Control: Payments, Sellers, Events, Room Targets, Rocket, Permissions & Logs'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openChangePasswordModal}
              className="px-2.5 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/35 text-amber-200 hover:bg-amber-400/25 text-[11px] font-bold flex items-center gap-1"
              title="Change Panel Password"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Password</span>
            </button>
            <button
              type="button"
              onClick={loadOverview}
              disabled={loading}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-white"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLockPanel}
              className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/30 text-rose-200 text-[11px] font-bold flex items-center gap-1"
              title="Lock Admin Panel"
            >
              <Lock className="w-3.5 h-3.5" />
              Lock
            </button>
          </div>
        </div>

        {/* Change Password Modal */}
        {showChangePasswordModal && (
          <div className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-[#16082e] border border-amber-400/35 p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5 text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black text-white">Change Panel Password</h2>
                    <p className="text-[11px] text-amber-200/80 truncate">
                      {activeAdminEmail || 'Admin / Addman Account'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowChangePasswordModal(false)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300"
                  aria-label="Close password modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {changePasswordError && (
                <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 font-semibold">
                  {changePasswordError}
                </div>
              )}

              {changePasswordSuccess && (
                <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{changePasswordSuccess}</span>
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Old Password
                  </label>
                  <div className="relative">
                    <input
                      type={showOldPwd ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={oldPasswordInput}
                      onChange={(e) => setOldPasswordInput(e.target.value)}
                      placeholder="Enter current (old) password"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-2xl bg-black/50 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOldPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      aria-label="Toggle old password visibility"
                    >
                      {showOldPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="Enter new password (min 6 characters)"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-2xl bg-black/50 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      aria-label="Toggle new password visibility"
                    >
                      {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-2xl bg-black/50 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowChangePasswordModal(false)}
                    className="flex-1 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black text-xs font-black shadow-lg shadow-amber-500/20 disabled:opacity-50"
                  >
                    {changingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* KPI Cards */}
        {adminRole === 'addman' ? (
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setTab('frames')}
              className="p-2.5 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-left"
            >
              <div className="text-[10px] text-amber-200 font-bold">Frames</div>
              <div className="font-display text-lg font-black text-white tabular-nums">
                {frames.length}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTab('banners')}
              className="p-2.5 rounded-2xl bg-sky-500/15 border border-sky-400/30 text-left"
            >
              <div className="text-[10px] text-sky-200 font-bold">Banners</div>
              <div className="font-display text-lg font-black text-white tabular-nums">
                {banners.filter((b) => b.isActive).length}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTab('vip_entries')}
              className="p-2.5 rounded-2xl bg-violet-500/15 border border-violet-400/30 text-left"
            >
              <div className="text-[10px] text-violet-200 font-bold">SVIP Entries</div>
              <div className="font-display text-lg font-black text-white tabular-nums">
                {vipEntries.filter((e) => e.enabled).length}
              </div>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => {
                setTab('requests');
                setOrderFilter('pending');
              }}
              className="p-2.5 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-left"
            >
              <div className="text-[10px] text-amber-200 font-bold">Pending</div>
              <div className="font-display text-lg font-black text-white tabular-nums">
                {pendingOrdersCount}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('requests');
                setOrderFilter('verified');
              }}
              className="p-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-left"
            >
              <div className="text-[10px] text-emerald-200 font-bold">Approved</div>
              <div className="font-display text-lg font-black text-white tabular-nums">
                {verifiedOrdersCount}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('users');
                setUserFilter('all');
              }}
              className="p-2.5 rounded-2xl bg-violet-500/15 border border-violet-400/30 text-left"
            >
              <div className="text-[10px] text-violet-200 font-bold">Users</div>
              <div className="font-display text-lg font-black text-white tabular-nums">
                {users.length}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('users');
                setUserFilter('blocked');
              }}
              className="p-2.5 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-left"
            >
              <div className="text-[10px] text-rose-200 font-bold">Blocked</div>
              <div className="font-display text-lg font-black text-white tabular-nums">
                {blockedUsersCount}
              </div>
            </button>
          </div>
        )}

        {statusMsg && (
          <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-2xl bg-white/5 border border-white/10">
          {(adminRole === 'addman'
            ? [
                ...(addmanPermissions.banners
                  ? [{ id: 'banners', label: 'Banners', badge: banners.filter((b) => b.isActive).length, icon: ImageIcon }]
                  : []),
                ...(addmanPermissions.rechargeEvent
                  ? [{ id: 'recharge_event', label: 'Recharge Event', badge: 0, icon: Sparkles }]
                  : []),
                ...(addmanPermissions.weeklyStar || addmanPermissions.topSender
                  ? [{ id: 'weekly_star', label: 'Weekly Star', badge: 0, icon: Crown }]
                  : []),
                ...(addmanPermissions.roomTargets
                  ? [{ id: 'room_targets', label: 'Room Targets', badge: 0, icon: Trophy }]
                  : []),
                ...(addmanPermissions.dailyCheckin
                  ? [{ id: 'daily_checkin', label: 'Daily Check-in', badge: 0, icon: Calendar }]
                  : []),
                ...(addmanPermissions.rocket
                  ? [{ id: 'rocket', label: 'Rocket', badge: 0, icon: Rocket }]
                  : []),
                ...(addmanPermissions.assetLibrary
                  ? [{ id: 'assets', label: 'Asset Library', badge: 0, icon: FolderOpen }]
                  : []),
                ...(addmanPermissions.rewardHistory
                  ? [{ id: 'reward_history', label: 'Reward History', badge: 0, icon: History }]
                  : []),
                ...(addmanPermissions.vipEntries
                  ? [{ id: 'vip_entries', label: 'SVIP Entry', badge: vipEntries.filter((e) => e.enabled).length, icon: Crown }]
                  : []),
                ...(addmanPermissions.frames
                  ? [{ id: 'frames', label: 'Frames', badge: 0, icon: Sparkles }]
                  : []),
              ]
            : [
                { id: 'requests', label: 'Pay', badge: pendingOrdersCount, icon: CreditCard },
                { id: 'coins', label: 'Coin Management', badge: 0, icon: Coins },
                { id: 'sellers', label: 'Coin Sellers', badge: coinSellersList.length, icon: Store },
                { id: 'banners', label: 'Banners', badge: banners.filter((b) => b.isActive).length, icon: ImageIcon },
                { id: 'recharge_event', label: 'Recharge Event', badge: 0, icon: Sparkles },
                { id: 'weekly_star', label: 'Weekly Star', badge: 0, icon: Crown },
                { id: 'room_targets', label: 'Room Targets', badge: 0, icon: Trophy },
                { id: 'daily_checkin', label: 'Daily Check-in', badge: 0, icon: Calendar },
                { id: 'rocket', label: 'Rocket', badge: 0, icon: Rocket },
                { id: 'assets', label: 'Asset Library', badge: 0, icon: FolderOpen },
                { id: 'reward_history', label: 'Reward History', badge: 0, icon: History },
                { id: 'vip_entries', label: 'SVIP Entry', badge: vipEntries.filter((e) => e.enabled).length, icon: Crown },
                { id: 'frames', label: 'Frames', badge: 0, icon: Sparkles },
                { id: 'users', label: 'Users', badge: 0, icon: Users },
                { id: 'rooms', label: 'Rooms', badge: 0, icon: Radio },
                { id: 'catalog', label: 'Store', badge: 0, icon: Gift },
                { id: 'settings', label: 'Settings & Logs', badge: auditLogs.length, icon: Settings },
              ]
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as AdminTabId)}
                className={`relative py-2 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-black shadow'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                      active ? 'bg-black text-amber-300' : 'bg-rose-500 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ---------------- TAB 1: PAYMENT REQUESTS ---------------- */}
        {tab === 'requests' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search by User ID, Name, TID or Account..."
                className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-[#190934] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {(['pending', 'verified', 'rejected', 'all'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderFilter(st)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase shrink-0 ${
                    orderFilter === st
                      ? 'bg-amber-400 text-black'
                      : 'bg-white/5 text-slate-300 border border-white/10'
                  }`}
                >
                  {st === 'verified' ? 'Approved' : st}
                </button>
              ))}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="p-8 rounded-3xl bg-[#16092e] border border-white/10 text-center text-xs text-slate-400">
                No {orderFilter === 'all' ? '' : orderFilter} payment requests found.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredOrders.map((o) => {
                  const isPending = o.status === 'pending';
                  const isVerified = o.status === 'verified';
                  return (
                    <div
                      key={o.id}
                      className={`p-3.5 rounded-2xl border space-y-2.5 text-xs ${
                        isPending
                          ? 'bg-gradient-to-b from-[#29140e] to-[#170930] border-amber-400/45'
                          : 'bg-[#170930] border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            src={o.avatar_url}
                            name={o.username || 'User'}
                            className="w-9 h-9 shrink-0 ring-1 ring-amber-400/40"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {o.username || 'User'}
                            </div>
                            <div className="text-[10px] text-amber-300 font-mono">
                              UID: {o.unique_uid || 'N/A'}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 flex items-center gap-1 ${
                            isVerified
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : isPending
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {isPending && <Clock className="w-3 h-3" />}
                          {isVerified ? 'Approved' : o.status}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 grid grid-cols-2 gap-1.5 text-[11px]">
                        <div>
                          <span className="text-slate-400">Package: </span>
                          <span className="font-extrabold text-amber-300">
                            +{o.coins_amount.toLocaleString()} 🪙
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-400">Amount: </span>
                          <span className="font-extrabold text-white">{o.amount_display}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Method: </span>
                          <span className="font-bold text-cyan-300 uppercase">{o.provider}</span>
                        </div>
                        <div className="text-right text-[10px] text-slate-400">
                          {new Date(o.created_at).toLocaleString()}
                        </div>
                        {o.tx_reference && (
                          <div className="col-span-2 text-emerald-200 font-mono break-all">
                            TID / Ref: <strong className="text-white">{o.tx_reference}</strong>
                          </div>
                        )}
                        {o.account_info && (
                          <div className="col-span-2 text-slate-200 break-all">
                            Sender Account: <strong className="text-white">{o.account_info}</strong>
                          </div>
                        )}
                        {o.admin_note && !isPending && (
                          <div className="col-span-2 text-slate-300 italic">
                            Note: {o.admin_note}
                          </div>
                        )}
                      </div>

                      {isPending && (
                        <div className="space-y-2 pt-1">
                          <input
                            type="text"
                            value={orderNoteMap[o.id] || ''}
                            onChange={(e) =>
                              setOrderNoteMap((prev) => ({ ...prev, [o.id]: e.target.value }))
                            }
                            placeholder="Optional admin remark (e.g. Verified via JazzCash)"
                            className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-[11px] text-white placeholder-slate-500"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={busyOrderId === o.id}
                              onClick={() => handleApproveOrder(o)}
                              className="py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 text-black font-extrabold text-xs flex items-center justify-center gap-1 hover:brightness-110 disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve &amp; Credit
                            </button>
                            <button
                              type="button"
                              disabled={busyOrderId === o.id}
                              onClick={() => handleRejectOrder(o)}
                              className="py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/35 text-rose-200 font-extrabold text-xs flex items-center justify-center gap-1 hover:bg-rose-500/30 disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ---------------- TAB 2: COIN MANAGEMENT ---------------- */}
        {tab === 'coins' && (
          <div className="space-y-3.5">
            <form
              onSubmit={(e) => void handleSendCoinsToUid(e)}
              className="p-4 rounded-3xl bg-gradient-to-br from-[#27124d] via-[#1a0b36] to-[#120624] border border-amber-400/45 space-y-3 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-black text-amber-300 flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-amber-400" />
                  <span>Coin Management</span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[10px] font-bold text-emerald-300">
                  Admin Verified
                </span>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label htmlFor="coin-mgmt-user-id" className="block text-[11px] font-bold text-slate-200 mb-1">
                    User ID
                  </label>
                  <input
                    id="coin-mgmt-user-id"
                    type="text"
                    required
                    value={coinTargetUid}
                    onChange={(e) => setCoinTargetUid(e.target.value)}
                    placeholder="Enter User ID (e.g. 10052551)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                {coinTargetUid.trim() && (
                  <div
                    className={`px-3 py-2 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
                      matchedCoinTarget
                        ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    {matchedCoinTarget ? (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <UserAvatar
                            src={matchedCoinTarget.avatar_url}
                            name={matchedCoinTarget.username}
                            className="w-7 h-7 shrink-0"
                          />
                          <div className="min-w-0 truncate">
                            <span className="font-bold text-white">{matchedCoinTarget.username}</span>{' '}
                            <span className="text-[10px] font-mono text-amber-300">
                              (ID:{matchedCoinTarget.unique_uid})
                            </span>
                          </div>
                        </div>
                        <span className="font-extrabold text-amber-300 shrink-0 tabular-nums">
                          {Number(matchedCoinTarget.coins).toLocaleString()} 🪙
                        </span>
                      </>
                    ) : (
                      <span className="text-[10px] text-amber-200/90">
                        User ID will be verified on the server before crediting coins.
                      </span>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="coin-mgmt-amount" className="block text-[11px] font-bold text-slate-200 mb-1">
                    Coin Amount
                  </label>
                  <input
                    id="coin-mgmt-amount"
                    type="number"
                    required
                    min={1}
                    max={1000000000}
                    value={coinAmountInput}
                    onChange={(e) => setCoinAmountInput(e.target.value)}
                    placeholder="Enter Coin Amount (e.g. 50000)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-sm text-amber-300 font-extrabold placeholder-slate-500 focus:outline-none focus:border-amber-400 tabular-nums"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {[1000, 10000, 50000, 100000, 500000, 1000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCoinAmountInput(String(amt))}
                      className={`px-2.5 py-1.5 rounded-full text-[10px] font-extrabold border whitespace-nowrap shrink-0 transition ${
                        Number(coinAmountInput) === amt
                          ? 'bg-amber-400 text-black border-amber-300'
                          : 'bg-black/40 text-slate-200 border-white/15 hover:bg-white/10'
                      }`}
                    >
                      +{amt >= 1000000 ? '1M' : `${amt / 1000}K`}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={coinNoteInput}
                  onChange={(e) => setCoinNoteInput(e.target.value)}
                  placeholder="Optional admin remark (e.g. Official Recharge Credit)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />

                {Number(coinAmountInput) > 0 && (
                  <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-200 font-semibold flex items-center justify-between">
                    <span>Auto SVIP Progress:</span>
                    <span className="font-extrabold tabular-nums">
                      +{Math.floor(Number(coinAmountInput) / 2).toLocaleString()} SVIP Pts
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={sendingCoins}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-black text-xs shadow-lg hover:brightness-110 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <Coins className="w-4 h-4" />
                  <span>{sendingCoins ? 'Sending Coins...' : 'Send Coins & SVIP Points'}</span>
                </button>
              </div>
            </form>

            {/* Quick Pick User IDs */}
            <div className="p-3.5 rounded-3xl bg-[#16092e] border border-white/10 space-y-2.5">
              <div className="text-[11px] font-extrabold text-slate-200">Quick Select User ID</div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {users.slice(0, 12).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setCoinTargetUid(u.unique_uid)}
                    className={`w-full p-2.5 rounded-2xl border flex items-center justify-between text-left transition ${
                      coinTargetUid.trim() === u.unique_uid
                        ? 'bg-amber-400/15 border-amber-400/50'
                        : 'bg-black/35 border-white/10 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar src={u.avatar_url} name={u.username} className="w-8 h-8 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{u.username}</div>
                        <div className="text-[10px] font-mono text-amber-300">ID: {u.unique_uid}</div>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-amber-200 tabular-nums shrink-0">
                      {Number(u.coins).toLocaleString()} 🪙
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {recentCoinCredits.length > 0 && (
              <div className="p-3.5 rounded-3xl bg-[#16092e] border border-emerald-400/25 space-y-2">
                <div className="text-[11px] font-extrabold text-emerald-300">Recent Transfers This Session</div>
                <div className="space-y-1.5">
                  {recentCoinCredits.map((tx) => (
                    <div
                      key={tx.id}
                      className="px-3 py-2 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between text-[11px]"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-bold text-white">{tx.targetUsername}</span>{' '}
                        <span className="font-mono text-slate-400">(ID:{tx.targetUid})</span>
                      </div>
                      <span className="font-black text-emerald-300 shrink-0 tabular-nums">
                        +{tx.amount.toLocaleString()} 🪙
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ---------------- TAB 2B: OFFLINE COIN SELLERS MANAGEMENT ---------------- */}
        {tab === 'sellers' && (
          <div className="space-y-4">
            {/* Assign / Update Official Coin Seller Form */}
            <form
              onSubmit={(e) => void handleSaveCoinSeller(e)}
              className="p-4 rounded-3xl bg-gradient-to-br from-[#2b1448] via-[#1a0b36] to-[#120624] border border-amber-400/50 space-y-3 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-black text-amber-300 flex items-center gap-1.5">
                  <Store className="w-4 h-4 text-amber-400" />
                  <span>Add / Update Offline Coin Seller</span>
                </div>
                <CoinSellerIdTag size="xs" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-200 mb-1">
                    User ID (UID) or Username
                  </label>
                  <input
                    type="text"
                    required
                    value={sellerFormQuery}
                    onChange={(e) => setSellerFormQuery(e.target.value)}
                    placeholder="e.g. 10052551 or ali"
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-200 mb-1">
                    Quick Pick Existing User
                  </label>
                  <select
                    aria-label="Quick Pick Existing User"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setSellerFormQuery(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#120626] border border-white/15 text-xs text-white"
                  >
                    <option value="">Select user from list...</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.unique_uid}>
                        {u.username} (ID: {u.unique_uid})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-200 mb-1">
                    WhatsApp Number
                  </label>
                  <input
                    type="text"
                    required
                    value={sellerFormWhatsapp}
                    onChange={(e) => setSellerFormWhatsapp(e.target.value)}
                    placeholder="+92-3001234567"
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-200 mb-1">
                    Assign / Add Seller Coins
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={sellerFormInitialCoins}
                    onChange={(e) => setSellerFormInitialCoins(e.target.value)}
                    placeholder="100000"
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-amber-300 font-bold tabular-nums focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-200 mb-1">
                    3-Day Orders Display
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={sellerFormOrders3d}
                    onChange={(e) => setSellerFormOrders3d(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white tabular-nums focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-200 mb-1">
                  Optional Initial Seller Password (leave blank so seller sets on first tap)
                </label>
                <input
                  type="password"
                  value={sellerFormPassword}
                  onChange={(e) => setSellerFormPassword(e.target.value)}
                  placeholder="Optional 4+ char password"
                  className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="submit"
                disabled={savingSeller}
                className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-black text-xs shadow-lg hover:brightness-110 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <Store className="w-4 h-4" />
                <span>{savingSeller ? 'Saving Seller...' : 'Assign / Update Coin Seller'}</span>
              </button>
            </form>

            {/* Active Offline Coin Sellers List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-amber-200 px-1">
                <span>Active Official Coin Sellers ({coinSellersList.length})</span>
                <span className="text-[10px] text-slate-400">Appears in Wallet → Official agent</span>
              </div>

              {coinSellersList.length === 0 ? (
                <div className="p-6 rounded-2xl bg-white/5 border border-white/10 text-center text-xs text-slate-400">
                  No Coin Sellers assigned yet. Use the form above to add an Official Coin Seller by User ID.
                </div>
              ) : (
                coinSellersList.map((seller) => {
                  const busy = busySellerId === seller.id;
                  const coinMode = sellerCoinModeMap[seller.id] || 'add';
                  return (
                    <div
                      key={seller.id}
                      className={`p-3.5 rounded-3xl border space-y-3 ${
                        seller.isFrozen
                          ? 'bg-rose-950/25 border-rose-500/40'
                          : 'bg-[#170930] border-amber-400/35'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar src={seller.avatarUrl} name={seller.username} className="w-11 h-11 shrink-0" />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-sm font-black text-white truncate">{seller.username}</span>
                              <CoinSellerIdTag size="xs" />
                              {seller.isFrozen ? (
                                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black">
                                  FROZEN
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[9px] font-black">
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-300 flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-amber-300">ID: {seller.uniqueUid}</span>
                              <span className="flex items-center gap-1 text-sky-300">
                                <Phone className="w-3 h-3" /> {seller.whatsappNumber}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {seller.hasPassword ? '🔐 Password Set' : '🔓 First-Time Setup Pending'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRemoveCoinSeller(seller)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/35 text-rose-200 text-[10px] font-bold flex items-center gap-1 shrink-0 hover:bg-rose-500/30"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      </div>

                      {/* Seller Stock Metrics */}
                      <div className="grid grid-cols-4 gap-1.5 text-[10px]">
                        <div className="p-2 rounded-xl bg-black/40 border border-white/10">
                          <div className="text-slate-400">Available Stock</div>
                          <div className="font-black text-amber-300 tabular-nums mt-0.5">
                            {seller.sellerCoins.toLocaleString()}
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-black/40 border border-white/10">
                          <div className="text-slate-400">Assigned Total</div>
                          <div className="font-black text-white tabular-nums mt-0.5">
                            {seller.sellerAssignedTotal.toLocaleString()}
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-black/40 border border-white/10">
                          <div className="text-slate-400">Transferred</div>
                          <div className="font-black text-emerald-300 tabular-nums mt-0.5">
                            {seller.totalTransferred.toLocaleString()}
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-black/40 border border-white/10">
                          <div className="text-slate-400">3d Orders</div>
                          <div className="font-black text-sky-300 tabular-nums mt-0.5">
                            {seller.orders3d}
                          </div>
                        </div>
                      </div>

                      {/* Coin Stock Adjustment Row */}
                      <div className="p-2.5 rounded-2xl bg-black/35 border border-white/10 space-y-2">
                        <div className="text-[10px] font-bold text-amber-200">Manage Seller Coin Stock</div>
                        <div className="flex flex-wrap gap-1.5">
                          <select
                            aria-label="Seller Coin Action Mode"
                            value={coinMode}
                            onChange={(e) =>
                              setSellerCoinModeMap((prev) => ({
                                ...prev,
                                [seller.id]: e.target.value as 'add' | 'deduct' | 'set',
                              }))
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-[#120626] border border-white/15 text-[11px] font-bold text-white"
                          >
                            <option value="add">+ Add Coins</option>
                            <option value="deduct">- Deduct Coins</option>
                            <option value="set">= Set Exact Stock</option>
                          </select>
                          <input
                            type="number"
                            min={0}
                            value={sellerCoinAmtMap[seller.id] || ''}
                            onChange={(e) =>
                              setSellerCoinAmtMap((prev) => ({ ...prev, [seller.id]: e.target.value }))
                            }
                            placeholder="Coin amount"
                            className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-[11px] text-amber-300 font-bold tabular-nums"
                          />
                          <input
                            type="text"
                            value={sellerCoinNoteMap[seller.id] || ''}
                            onChange={(e) =>
                              setSellerCoinNoteMap((prev) => ({ ...prev, [seller.id]: e.target.value }))
                            }
                            placeholder="Optional note"
                            className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-[11px] text-white"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAdjustSellerCoins(seller)}
                            className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-black text-[11px] font-black shrink-0 disabled:opacity-50"
                          >
                            Apply
                          </button>
                        </div>
                      </div>

                      {/* Freeze & Password Reset Controls */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleSellerFreeze(seller)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 ${
                            seller.isFrozen
                              ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                              : 'bg-sky-500/20 border border-sky-400/40 text-sky-200'
                          }`}
                        >
                          {seller.isFrozen ? <Play className="w-3.5 h-3.5" /> : <Snowflake className="w-3.5 h-3.5" />}
                          <span>{seller.isFrozen ? 'Activate Seller' : 'Freeze Seller'}</span>
                        </button>

                        <div className="flex-1 flex items-center gap-1.5 min-w-[200px]">
                          <input
                            type="password"
                            value={sellerResetPwdMap[seller.id] || ''}
                            onChange={(e) =>
                              setSellerResetPwdMap((prev) => ({ ...prev, [seller.id]: e.target.value }))
                            }
                            placeholder="New password (blank = clear for self-setup)"
                            className="flex-1 px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/15 text-[11px] text-white placeholder-slate-500"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleResetSellerPassword(seller)}
                            className="px-3 py-1.5 rounded-xl bg-violet-500/25 border border-violet-400/40 text-violet-200 text-[11px] font-bold flex items-center gap-1 shrink-0"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Reset Pwd</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Complete Coin Seller Transaction History */}
            <div className="p-3.5 rounded-3xl bg-[#16092e] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>All Coin Seller Transfer History ({sellerTransactions.length})</span>
                </div>
                <input
                  type="text"
                  value={sellerTxSearch}
                  onChange={(e) => setSellerTxSearch(e.target.value)}
                  placeholder="Filter UID, Seller or Receiver..."
                  className="px-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-[11px] text-white placeholder-slate-500"
                />
              </div>

              {(() => {
                const q = sellerTxSearch.trim().toLowerCase();
                const filteredTx = !q
                  ? sellerTransactions
                  : sellerTransactions.filter(
                      (t) =>
                        t.sellerName.toLowerCase().includes(q) ||
                        t.sellerUid.toLowerCase().includes(q) ||
                        t.receiverName.toLowerCase().includes(q) ||
                        t.receiverUid.toLowerCase().includes(q) ||
                        (t.note || '').toLowerCase().includes(q)
                    );
                if (filteredTx.length === 0) {
                  return (
                    <div className="py-5 text-center text-xs text-slate-400">
                      No coin seller transfers recorded yet.
                    </div>
                  );
                }
                return (
                  <div className="space-y-1.5 max-h-72 overflow-y-auto">
                    {filteredTx.map((tx) => (
                      <div
                        key={tx.id}
                        className="p-2.5 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-bold text-white truncate">
                            {tx.sellerName} <span className="text-slate-400 font-mono">({tx.sellerUid})</span>{' '}
                            → <span className="text-amber-200">{tx.receiverName}</span>{' '}
                            <span className="text-slate-400 font-mono">({tx.receiverUid})</span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {new Date(tx.createdAt).toLocaleString()} · Balance: {tx.sellerBalanceBefore.toLocaleString()} → {tx.sellerBalanceAfter.toLocaleString()}
                            {tx.note ? ` · "${tx.note}"` : ''}
                          </div>
                        </div>
                        <span className="font-black text-emerald-300 tabular-nums shrink-0">
                          +{tx.coinsAmount.toLocaleString()} 🪙
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* ---------------- TAB 3: USERS DETAILS & BLOCK / UNBLOCK ---------------- */}
        {tab === 'users' && (
          <div className="space-y-3">

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by User ID (UID), Username or Email..."
                className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-[#190934] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex gap-1.5">
              {(['all', 'active', 'blocked'] as const).map((uf) => (
                <button
                  key={uf}
                  type="button"
                  onClick={() => setUserFilter(uf)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold capitalize ${
                    userFilter === uf
                      ? 'bg-amber-400 text-black'
                      : 'bg-white/5 text-slate-300 border border-white/10'
                  }`}
                >
                  {uf} ({uf === 'all' ? users.length : uf === 'blocked' ? blockedUsersCount : users.length - blockedUsersCount})
                </button>
              ))}
            </div>

            {/* Selected User Detailed Inspector (NEVER shows passwords) */}
            {selectedUser && (
              <div className="p-4 rounded-3xl bg-gradient-to-b from-[#231047] to-[#14082b] border-2 border-amber-400/50 space-y-3.5 shadow-xl">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <VideoVipFrame
                      src={selectedUser.avatar_url}
                      name={selectedUser.username}
                      size="sm"
                      svipLevel={selectedUser.svip_level}
                      vipLevel={selectedUser.vip_level}
                      selectedFrameId={selectedUser.selected_frame_id}
                      frameEquipped={selectedUser.frame_equipped !== 0}
                      showBadge={false}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-display text-sm font-black text-white truncate">
                          {selectedUser.username}
                        </h3>
                        {Number(selectedUser.super_admin_badge || 0) === 1 && <SuperAdminIdTag size="xs" />}
                        {Number(selectedUser.coin_seller_badge || 0) === 1 && <CoinSellerIdTag size="xs" />}
                        {Boolean(selectedUser.is_banned) ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black">
                            BLOCKED
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[9px] font-black">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-amber-300">
                        User ID: {selectedUser.unique_uid}
                      </div>
                      <div className="text-[10px] text-slate-300 truncate">
                        {selectedUser.phone ? `${selectedUser.phone} • ` : ''}{selectedUser.email}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedUserId(null)}
                    className="px-2.5 py-1 rounded-xl bg-white/10 text-[10px] font-bold text-slate-200"
                  >
                    Close
                  </button>
                </div>

                {/* User Details Grid (Safe Fields Only — Zero Password Data) */}
                <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-black/40 border border-white/10 text-[11px]">
                  <div>
                    <span className="text-slate-400">Country: </span>
                    <span className="text-white font-semibold">{selectedUser.country}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Language: </span>
                    <span className="text-white font-semibold">{selectedUser.language}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Gender / Age: </span>
                    <span className="text-white font-semibold">
                      {selectedUser.gender} · {selectedUser.age}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Role: </span>
                    <span className="text-amber-300 font-bold uppercase">{selectedUser.role}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5 text-amber-300" />
                    <span className="font-extrabold text-white tabular-nums">
                      {Number(selectedUser.coins).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Gem className="w-3.5 h-3.5 text-cyan-300" />
                    <span className="font-extrabold text-white tabular-nums">
                      {Number(selectedUser.diamonds).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Level: </span>
                    <span className="text-fuchsia-300 font-bold">Lv.{selectedUser.user_level}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">SVIP / VIP: </span>
                    <span className="text-amber-300 font-bold">
                      SVIP {selectedUser.svip_level} · VIP {selectedUser.vip_level}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Followers: </span>
                    <span className="text-white font-bold">{selectedUser.followers_count}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Popularity: </span>
                    <span className="text-white font-bold">
                      {Number(selectedUser.popularity).toLocaleString()}
                    </span>
                  </div>
                  <div className="col-span-2 text-slate-300">
                    <span className="text-slate-400">Bio: </span>
                    {selectedUser.bio || 'No bio'}
                  </div>
                  <div className="col-span-2 text-[10px] text-slate-400">
                    Joined: {new Date(selectedUser.created_at).toLocaleString()}
                  </div>
                  {Boolean(selectedUser.is_banned) && (
                    <div className="col-span-2 p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-rose-100 space-y-1">
                      <div className="font-bold">
                        Block Reason: {selectedUser.ban_reason || 'Blocked by Admin'}
                      </div>
                      <div className="text-[10px] text-amber-200 flex items-center gap-1 font-semibold">
                        <Clock className="w-3 h-3" />
                        {formatBanCountdown(selectedUser.banned_until)}
                      </div>
                    </div>
                  )}
                </div>

                {/* Block / Unblock Controls with Timed Auto-Unblock Duration */}
                <div className="space-y-2.5">
                  {!Boolean(selectedUser.is_banned) && (
                    <>
                      <input
                        type="text"
                        value={banReasonInput}
                        onChange={(e) => setBanReasonInput(e.target.value)}
                        placeholder="Block reason (optional, e.g. Fake TID / Spam)"
                        className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white placeholder-slate-500"
                      />
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold text-slate-300 flex items-center justify-between">
                          <span>Auto-Unblock Duration (Hours)</span>
                          <span className="text-amber-300">
                            {banHoursInput > 0 ? `${banHoursInput} hour${banHoursInput === 1 ? '' : 's'}` : 'Manual Unblock'}
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1">
                          {[
                            { label: '1h', hrs: 1 },
                            { label: '6h', hrs: 6 },
                            { label: '24h', hrs: 24 },
                            { label: '72h', hrs: 72 },
                            { label: 'Manual', hrs: 0 },
                          ].map((opt) => (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => setBanHoursInput(opt.hrs)}
                              className={`py-1.5 rounded-xl text-[10px] font-extrabold border transition ${
                                banHoursInput === opt.hrs
                                  ? 'bg-amber-400 text-black border-amber-300'
                                  : 'bg-black/40 text-slate-300 border-white/15'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {Boolean(selectedUser.is_banned) ? (
                      <button
                        type="button"
                        disabled={busyUserId === selectedUser.id}
                        onClick={() => handleBlockToggle(selectedUser, false)}
                        className="col-span-2 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 text-black font-extrabold text-xs flex items-center justify-center gap-1.5"
                      >
                        <UserCheck className="w-4 h-4" />
                        Unblock User ID ({selectedUser.unique_uid})
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyUserId === selectedUser.id}
                        onClick={() => handleBlockToggle(selectedUser, true)}
                        className="col-span-2 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 text-white font-extrabold text-xs flex items-center justify-center gap-1.5"
                      >
                        <Ban className="w-4 h-4" />
                        Block User ID ({banHoursInput > 0 ? `${banHoursInput}h Auto-Unblock` : 'Manual'})
                      </button>
                    )}
                  </div>
                </div>

                {/* Quick Coin Credits, Custom Amount & Role */}
                <div className="space-y-2 pt-1">
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={1000000000}
                      value={inspectorCoinsInput}
                      onChange={(e) => setInspectorCoinsInput(e.target.value)}
                      placeholder="Custom coins amount"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-amber-300 font-bold focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      disabled={sendingCoins || busyUserId === selectedUser.id}
                      onClick={() =>
                        void handleSendCoinsToUid(
                          undefined,
                          selectedUser.unique_uid,
                          Math.floor(Number(inspectorCoinsInput))
                        )
                      }
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      Send Coins
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      disabled={busyUserId === selectedUser.id}
                      onClick={() => handleAdjustCoins(selectedUser, 10_000)}
                      className="py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-200 text-[10px] font-extrabold"
                    >
                      +10K 🪙
                    </button>
                    <button
                      type="button"
                      disabled={busyUserId === selectedUser.id}
                      onClick={() => handleAdjustCoins(selectedUser, 100_000)}
                      className="py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-200 text-[10px] font-extrabold"
                    >
                      +100K 🪙
                    </button>
                    <button
                      type="button"
                      disabled={busyUserId === selectedUser.id}
                      onClick={() => handleAdjustCoins(selectedUser, 1_000_000)}
                      className="py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-200 text-[10px] font-extrabold"
                    >
                      +1M 🪙
                    </button>
                    <button
                      type="button"
                      disabled={busyUserId === selectedUser.id}
                      onClick={() => handleToggleRole(selectedUser)}
                      className="py-1.5 rounded-xl bg-white/10 text-slate-200 text-[10px] font-bold"
                    >
                      {selectedUser.role === 'admin' ? 'Make User' : 'Make Admin'}
                    </button>
                  </div>
                </div>

                {/* SVIP Tier (0-7) & Frame Permission Controls */}
                <div className="p-3 rounded-2xl bg-black/45 border border-fuchsia-400/25 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-extrabold text-amber-300 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" /> SVIP Tier (0–7) &amp; Frame Permissions
                    </span>
                    <span className="text-[10px] text-slate-300">
                      Equipped: <strong className="text-white">{selectedUser.frame_equipped === 0 ? 'None' : (selectedUser.selected_frame_id || `SVIP ${selectedUser.svip_level}`)}</strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        disabled={busyUserId === selectedUser.id}
                        onClick={() => handleSetUserSvip(selectedUser, lvl)}
                        className={`py-1.5 rounded-lg text-[10px] font-black transition ${
                          selectedUser.svip_level === lvl
                            ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-black'
                            : 'bg-white/10 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Assign SVIP Frame"
                      value={selectedUser.selected_frame_id || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val) {
                          handleSetUserFrame(selectedUser, val, true);
                        }
                      }}
                      className="flex-1 px-2.5 py-2 rounded-xl bg-[#120626] border border-white/15 text-[11px] text-white"
                    >
                      <option value="">Auto / Default Tier Frame</option>
                      {frames.map((fr) => (
                        <option key={fr.id} value={fr.id}>
                          {fr.id === SUPER_ADMIN_FRAME_ID ? 'SUPER ADMIN' : `SVIP ${fr.svipLevel}`} · {fr.name} {!fr.isEnabled ? '(Disabled)' : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busyUserId === selectedUser.id}
                      onClick={() =>
                        handleSetUserFrame(
                          selectedUser,
                          selectedUser.selected_frame_id || '',
                          selectedUser.frame_equipped === 0
                        )
                      }
                      className={`px-3 py-2 rounded-xl text-[10px] font-extrabold shrink-0 ${
                        selectedUser.frame_equipped === 0
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                          : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                      }`}
                    >
                      {selectedUser.frame_equipped === 0 ? 'Enable Frame' : 'Remove Frame'}
                    </button>
                  </div>

                  {/* Quick Super Admin Frame + Medal + ID Tag Grant for Selected User */}
                  <div className="pt-1 flex items-center justify-between gap-2 border-t border-white/10">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <SuperAdminIdTag size="xs" />
                      <span className="text-[10px] text-slate-300 truncate">
                        {Number(selectedUser.super_admin_badge || 0) === 1
                          ? 'Active on this ID'
                          : 'Frame + Medal + ID Tag'}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={busySuperAdmin || busyUserId === selectedUser.id}
                      onClick={() =>
                        void handleAssignSuperAdminByUid(
                          selectedUser.unique_uid,
                          Number(selectedUser.super_admin_badge || 0) !== 1
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-black shrink-0 transition ${
                        Number(selectedUser.super_admin_badge || 0) === 1
                          ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                          : 'bg-gradient-to-r from-fuchsia-500 via-purple-500 to-amber-400 text-white shadow'
                      }`}
                    >
                      {Number(selectedUser.super_admin_badge || 0) === 1
                        ? 'Revoke Super Admin'
                        : 'Send Super Admin'}
                    </button>
                  </div>

                  {/* Quick Admin Tag (Addman Tag + 2-Digit Admin ID) */}
                  <div className="pt-1 flex items-center justify-between gap-2 border-t border-white/10">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AdminIdTag size="xs" />
                      <span className="text-[10px] text-slate-300 truncate">
                        {Number((selectedUser as unknown as { admin_badge?: number }).admin_badge || 0) === 1
                          ? 'Active on this ID (2-Digit Admin ID)'
                          : 'Admin Tag + 2-Digit ID'}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={busySuperAdmin || busyUserId === selectedUser.id}
                      onClick={() =>
                        void handleToggleAdminBadge(
                          selectedUser.unique_uid,
                          Number((selectedUser as unknown as { admin_badge?: number }).admin_badge || 0) !== 1
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-black shrink-0 transition ${
                        Number((selectedUser as unknown as { admin_badge?: number }).admin_badge || 0) === 1
                          ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                          : 'bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 text-white shadow'
                      }`}
                    >
                      {Number((selectedUser as unknown as { admin_badge?: number }).admin_badge || 0) === 1
                        ? 'Revoke Admin Tag'
                        : 'Send Admin Tag'}
                    </button>
                  </div>

                  {/* Official, CS & Guide Role Badges + Exclusive Frames */}
                  <div className="pt-2 space-y-2.5 border-t border-white/10">
                    <div className="text-[10px] font-extrabold text-cyan-200 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Official / CS / Guide Badges &amp; Exclusive Frames
                    </div>
                    {(
                      [
                        {
                          type: 'official' as const,
                          until: Number(selectedUser.official_badge_until || 0),
                          tag: <OfficialIdTag size="xs" />,
                          btnCls: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
                        },
                        {
                          type: 'cs' as const,
                          until: Number(selectedUser.cs_badge_until || 0),
                          tag: <CsIdTag size="xs" />,
                          btnCls: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200',
                        },
                        {
                          type: 'guide' as const,
                          until: Number(selectedUser.guide_badge_until || 0),
                          tag: <GuideIdTag size="xs" />,
                          btnCls: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
                        },
                      ]
                    ).map((row) => {
                      const active = row.until > Date.now();
                      const isPerm = row.until >= 4_000_000_000_000;
                      return (
                        <div key={row.type} className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {row.tag}
                              <span className="text-[10px] text-slate-300 truncate">
                                {active
                                  ? isPerm
                                    ? 'Permanent Active'
                                    : `Until ${new Date(row.until).toLocaleString()}`
                                  : 'Inactive'}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 flex-wrap">
                            {(
                              [
                                [24, '24h'],
                                [48, '48h'],
                                [168, '7d'],
                                [720, '30d'],
                                [-1, 'Perm'],
                              ] as Array<[24 | 48 | 168 | 720 | -1, string]>
                            ).map(([hrs, lbl]) => (
                              <button
                                key={lbl}
                                type="button"
                                disabled={busyTempBadge}
                                onClick={() => void handleAssignTempBadge(selectedUser, row.type, hrs)}
                                className={`px-2 py-1 rounded-lg border text-[10px] font-black ${row.btnCls}`}
                              >
                                {lbl}
                              </button>
                            ))}
                            {active && (
                              <button
                                type="button"
                                disabled={busyTempBadge}
                                onClick={() => void handleAssignTempBadge(selectedUser, row.type, 0)}
                                className="px-2 py-1 rounded-lg bg-rose-500/25 border border-rose-400/40 text-rose-200 text-[10px] font-black"
                              >
                                Off
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* User List */}
            <div className="space-y-2">
              {filteredUsers.map((u) => {
                const banned = Boolean(u.is_banned);
                const isSelected = selectedUserId === u.id;
                return (
                  <div
                    key={u.id}
                    onClick={() => setSelectedUserId(isSelected ? null : u.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setSelectedUserId(isSelected ? null : u.id);
                    }}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                      isSelected
                        ? 'bg-[#251146] border-amber-400/60'
                        : banned
                        ? 'bg-rose-950/25 border-rose-500/30'
                        : 'bg-[#170930] border-white/10 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <VideoVipFrame
                        src={u.avatar_url}
                        name={u.username}
                        size="xs"
                        svipLevel={u.svip_level}
                        vipLevel={u.vip_level}
                        selectedFrameId={u.selected_frame_id}
                        frameEquipped={u.frame_equipped !== 0}
                        showBadge={false}
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                          <span className="truncate">{u.username}</span>
                          {Number(u.super_admin_badge || 0) === 1 && <SuperAdminIdTag size="xs" />}
                          {Number(u.coin_seller_badge || 0) === 1 && <CoinSellerIdTag size="xs" />}
                          {Number(u.official_badge_until || 0) > Date.now() && <OfficialIdTag size="xs" />}
                          {Number(u.cs_badge_until || 0) > Date.now() && <CsIdTag size="xs" />}
                          {Number(u.guide_badge_until || 0) > Date.now() && <GuideIdTag size="xs" />}
                          {banned && (
                            <span className="px-1.5 py-0.2 rounded bg-rose-500 text-white text-[9px] font-black shrink-0">
                              {u.banned_until ? formatBanCountdown(u.banned_until) : 'BLOCKED'}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          ID: <span className="text-amber-300 font-mono">{u.unique_uid}</span> · Lv.{u.user_level} · {Number(u.coins).toLocaleString()} 🪙
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBlockToggle(u, !banned);
                        }}
                        disabled={busyUserId === u.id}
                        className={`px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold flex items-center gap-1 ${
                          banned
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                        }`}
                      >
                        {banned ? <UserCheck className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                        {banned ? 'Unblock' : 'Block'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {filteredUsers.length === 0 && (
                <div className="p-6 rounded-2xl bg-white/5 text-center text-xs text-slate-400">
                  No users matched that User ID or query.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ---------------- TAB 3: SVIP 3D FRAMES MANAGEMENT ---------------- */}
        {tab === 'frames' && (
          <div className="space-y-4">
            {/* Exclusive OFFICIAL Royal Winged Frame + OFFICIAL Tag Assignment by User ID (Super Admin & Addman) */}
            <div className="p-4 rounded-3xl bg-gradient-to-br from-[#321704] via-[#270b3d] to-[#120624] border border-amber-400/65 shadow-[0_0_25px_rgba(251,191,36,0.22)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-300" /> Send OFFICIAL Frame &amp; OFFICIAL Tag
                </div>
                <OfficialIdTag size="sm" />
              </div>

              <div className="flex items-center gap-5 p-3.5 rounded-2xl bg-black/45 border border-amber-400/25 overflow-visible">
                <div className="px-3 py-1.5 shrink-0">
                  <VideoVipFrame
                    src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=240&q=80"
                    name="Official"
                    size="lg"
                    frameSpecOverride={OFFICIAL_FRAME_SPEC}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-black text-amber-200">Official Royal Winged Animated Frame</div>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <OfficialIdTag size="xs" />
                    <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/35 text-[9px] font-extrabold text-amber-200">
                      Exclusive · Only Shown on Sent ID
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-300 leading-relaxed">
                    Enter any User ID below. Only that User ID receives this animated OFFICIAL Frame, and the OFFICIAL Tag is automatically activated on their ID.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-amber-200 mr-1">Duration:</span>
                {(
                  [
                    [-1, 'Permanent'],
                    [24, '24h'],
                    [48, '48h'],
                    [168, '7 Days'],
                    [720, '30 Days'],
                  ] as Array<[-1 | 24 | 48 | 168 | 720, string]>
                ).map(([hrs, lbl]) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setOfficialDurationHours(hrs)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition ${
                      officialDurationHours === hrs
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-black border-amber-200'
                        : 'bg-black/40 text-amber-200 border-amber-400/30 hover:bg-amber-400/15'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={officialTargetUid}
                  onChange={(e) => setOfficialTargetUid(e.target.value)}
                  placeholder="Enter User ID number (e.g. 100001)"
                  className="flex-1 px-3 py-2.5 rounded-xl bg-black/55 border border-amber-400/45 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-300"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyOfficialFrame}
                    onClick={() => void handleAssignOfficialByUid(officialTargetUid, true, officialDurationHours)}
                    className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 text-black font-black text-xs shadow-lg hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
                  >
                    {busyOfficialFrame ? 'Sending...' : 'Send Official Frame'}
                  </button>
                  <button
                    type="button"
                    disabled={busyOfficialFrame}
                    onClick={() => void handleAssignOfficialByUid(officialTargetUid, false, 0)}
                    className="px-3 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold text-xs hover:bg-rose-500/30 disabled:opacity-50 whitespace-nowrap"
                  >
                    Remove
                  </button>
                </div>
              </div>

              {officialHolders.length > 0 && (
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <div className="text-[10px] font-bold text-amber-200 uppercase tracking-wider">
                    Active OFFICIAL Frame &amp; Tag Holders ({officialHolders.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {officialHolders.map((u) => (
                      <div
                        key={u.id}
                        className="inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-full bg-amber-500/20 border border-amber-300/45 text-[10px] text-white"
                      >
                        <OfficialIdTag size="xs" />
                        <span className="font-bold">{u.username}</span>
                        <span className="text-amber-300 font-mono">ID:{u.uniqueUid}</span>
                        <button
                          type="button"
                          disabled={busyOfficialFrame}
                          onClick={() => void handleAssignOfficialByUid(u.uniqueUid, false, 0)}
                          className="px-1.5 py-0.5 rounded-full bg-rose-500/40 hover:bg-rose-500 text-white text-[9px] font-black"
                          title="Remove Official Frame & Tag"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Exclusive Super Admin Royal Frame + Medal + ID Tag Assignment by User ID (Super Admin Only) */}
            {adminRole === 'super_admin' && (
            <div className="p-4 rounded-3xl bg-gradient-to-br from-[#2d074b] via-[#1c0836] to-[#120624] border border-fuchsia-400/60 shadow-[0_0_25px_rgba(217,70,239,0.22)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-fuchsia-300" /> Send Super Admin Frame, Medal &amp; ID Tag
                </div>
                <SuperAdminIdTag size="xs" />
              </div>

              <div className="flex items-center gap-4 p-3 rounded-2xl bg-black/45 border border-white/10">
                <VideoVipFrame
                  src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=240&q=80"
                  name="Super Admin"
                  size="lg"
                  frameSpecOverride={SUPER_ADMIN_FRAME_SPEC}
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-black text-white">Super Admin Royal Animated Frame</div>
                  <div className="flex flex-wrap gap-1">
                    <SuperAdminIdTag size="xs" />
                    <SuperAdminMedalBadge compact />
                  </div>
                  <p className="text-[10px] text-slate-300 leading-relaxed">
                    Enter any User ID number below. Only that User ID gets this animated frame, Super Admin Medal, and Profile ID Tag.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={superAdminTargetUid}
                  onChange={(e) => setSuperAdminTargetUid(e.target.value)}
                  placeholder="Enter User ID number (e.g. 100001)"
                  className="flex-1 px-3 py-2.5 rounded-xl bg-black/55 border border-fuchsia-400/40 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busySuperAdmin}
                    onClick={() => void handleAssignSuperAdminByUid(superAdminTargetUid, true)}
                    className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 via-purple-500 to-amber-400 text-white font-black text-xs shadow-lg hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
                  >
                    {busySuperAdmin ? 'Sending...' : 'Send to User ID'}
                  </button>
                  <button
                    type="button"
                    disabled={busySuperAdmin}
                    onClick={() => void handleAssignSuperAdminByUid(superAdminTargetUid, false)}
                    className="px-3 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold text-xs hover:bg-rose-500/30 disabled:opacity-50 whitespace-nowrap"
                  >
                    Remove
                  </button>
                </div>
              </div>

              {users.some((u) => Number(u.super_admin_badge || 0) === 1) && (
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <div className="text-[10px] font-bold text-fuchsia-200 uppercase tracking-wider">
                    Active Super Admin ID Holders
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {users
                      .filter((u) => Number(u.super_admin_badge || 0) === 1)
                      .map((u) => (
                        <div
                          key={u.id}
                          className="inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-full bg-fuchsia-500/20 border border-fuchsia-300/45 text-[10px] text-white"
                        >
                          <span className="font-bold">{u.username}</span>
                          <span className="text-amber-300 font-mono">ID:{u.unique_uid}</span>
                          <button
                            type="button"
                            disabled={busySuperAdmin}
                            onClick={() => void handleAssignSuperAdminByUid(u.unique_uid, false)}
                            className="px-1.5 py-0.5 rounded-full bg-rose-500/40 hover:bg-rose-500 text-white text-[9px] font-black"
                            title="Revoke Super Admin Frame & Tag"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Permanent 2-Digit Special Custom IDs (Super Admin · Official · CS · Admin) */}
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-black text-amber-300">
                    Permanent 2-Digit Role IDs (10 · 30 · 50 · 70)
                  </div>
                  <span className="text-[9.5px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 rounded-full">
                    2-DIGIT PERMANENT
                  </span>
                </div>
                <p className="text-[10px] text-slate-300">
                  Super Admin gets <b className="text-amber-200">10–29</b>, Official gets <b className="text-sky-200">30–49</b>, CS gets <b className="text-cyan-200">50–69</b>, Admin gets <b className="text-rose-200">70–89</b> automatically — or assign directly below:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {([
                    { id: '10', label: '10 · Super Admin' },
                    { id: '30', label: '30 · Official' },
                    { id: '50', label: '50 · CS Support' },
                    { id: '70', label: '70 · Admin' },
                  ] as const).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSpecialUidCode(preset.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition ${
                        specialUidCode === preset.id
                          ? 'bg-amber-400 text-black border-amber-300'
                          : 'bg-black/40 text-amber-200 border-amber-400/30 hover:bg-white/10'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={specialUidTargetQuery}
                    onChange={(e) => setSpecialUidTargetQuery(e.target.value)}
                    placeholder="Current User ID or Username"
                    className="flex-1 px-3 py-2 rounded-xl bg-black/55 border border-amber-400/35 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
                  />
                  <input
                    type="text"
                    maxLength={4}
                    value={specialUidCode}
                    onChange={(e) => setSpecialUidCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="111"
                    className="w-24 px-3 py-2 rounded-xl bg-black/55 border border-amber-400/35 text-xs font-mono font-black text-amber-300 text-center focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    disabled={busySpecialUid}
                    onClick={() => void handleAssignPermanentSpecialUid(specialUidTargetQuery, specialUidCode)}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-black font-black text-xs shadow hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
                  >
                    {busySpecialUid ? 'Assigning...' : 'Set Permanent ID'}
                  </button>
                </div>
              </div>
            </div>
            )}

            {/* Live Preview Contrast Bar + Upload / Create Frame Form */}
            <form
              onSubmit={handleCreateFrame}
              className="p-4 rounded-3xl bg-gradient-to-b from-[#231047] to-[#14082b] border border-amber-400/35 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Upload &amp; Create SVIP 3D Frame
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewLightBg((v) => !v)}
                  className="px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-bold text-slate-200"
                >
                  BG: {previewLightBg ? 'Light Check' : 'Dark Check'}
                </button>
              </div>

              <div
                className={`p-4 rounded-2xl flex items-center justify-center transition ${
                  previewLightBg ? 'bg-slate-100' : 'bg-[#090414]'
                }`}
              >
                <VideoVipFrame
                  src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=240&q=80"
                  name={newFrameName || 'Preview'}
                  size="lg"
                  svipLevel={newFrameSvipLevel}
                  frameSpecOverride={{
                    id: 'admin_preview',
                    name: newFrameName || 'New Frame',
                    badgeLabel: `SVIP ${newFrameSvipLevel}`,
                    svipLevel: newFrameSvipLevel,
                    assetUrl:
                      newFrameAssetDataUrl || getSvipFrameAssetUrl(newFrameSvipLevel),
                    primaryColor: newFrameColor,
                    secondaryColor: newFrameColor,
                    glowColor: `${newFrameColor}cc`,
                    animationStyle: newFrameAnimStyle,
                    isDragon: newFrameAnimStyle === 'dragon_legend' || newFrameSvipLevel >= 7,
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Frame Name (e.g. Celestial Dragon)"
                  value={newFrameName}
                  onChange={(e) => setNewFrameName(e.target.value)}
                  className="col-span-2 px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white placeholder-slate-500"
                />
                <select
                  aria-label="Assign SVIP Level"
                  value={newFrameSvipLevel}
                  onChange={(e) => setNewFrameSvipLevel(Number(e.target.value))}
                  className="px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white"
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      SVIP Level {lvl}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Animation Style"
                  value={newFrameAnimStyle}
                  onChange={(e) => setNewFrameAnimStyle(e.target.value)}
                  className="px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white"
                >
                  {FRAME_ANIMATION_STYLES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-[11px] text-slate-200">
                  <span>Glow Color</span>
                  <input
                    type="color"
                    value={newFrameColor}
                    onChange={(e) => setNewFrameColor(e.target.value)}
                    className="w-7 h-6 rounded bg-transparent border-0 cursor-pointer ml-auto"
                  />
                </label>
                <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-fuchsia-600/25 border border-fuchsia-400/40 text-[11px] font-bold text-fuchsia-200 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{newFrameAssetDataUrl ? 'Auto-Cutout Ready' : 'Upload Frame (Auto BG Remove)'}</span>
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg,image/jpg"
                    className="hidden"
                    onChange={(e) => void handleFrameFileUpload(e.target.files?.[0], setNewFrameAssetDataUrl)}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busyFrameId === 'creating'}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-black font-extrabold text-xs flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {busyFrameId === 'creating' ? 'Saving Frame...' : 'Save & Publish Circular Frame'}
              </button>
            </form>

            {/* Existing Frames List */}
            <div className="space-y-2.5">
              {frames.map((f) => {
                const isEditing = editingFrameId === f.id;
                const isSpecialRole = (SPECIAL_ROLE_FRAME_IDS as readonly string[]).includes(f.id);
                const isBuiltin = f.id.startsWith('svip_frame_') || isSpecialRole;
                const roleBadgeText =
                  f.id === SUPER_ADMIN_FRAME_ID
                    ? 'SUPER ADMIN'
                    : f.id === 'coin_seller_frame'
                    ? 'COIN SELLER'
                    : f.id === 'official_frame'
                    ? 'OFFICIAL'
                    : f.id === 'cs_frame'
                    ? 'CS SUPPORT'
                    : f.id === 'guide_frame'
                    ? 'GUIDE'
                    : `SVIP ${f.svipLevel}`;
                const roleRequirementText =
                  f.id === SUPER_ADMIN_FRAME_ID
                    ? 'Exclusive · Admin Send by User ID'
                    : f.id === 'coin_seller_frame'
                    ? 'Exclusive · Coin Seller Badge Frame'
                    : f.id === 'official_frame'
                    ? 'Exclusive · OFFICIAL Badge Frame'
                    : f.id === 'cs_frame'
                    ? 'Exclusive · CS Support Badge Frame'
                    : f.id === 'guide_frame'
                    ? 'Exclusive · GUIDE Badge Frame'
                    : `Required: SVIP ${f.svipLevel}`;
                return (
                  <div
                    key={f.id}
                    className={`p-3.5 rounded-2xl border space-y-3 text-xs ${
                      f.isEnabled
                        ? 'bg-[#170930] border-white/15'
                        : 'bg-[#120724] border-rose-500/30 opacity-80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`p-2 rounded-2xl ${previewLightBg ? 'bg-slate-100' : 'bg-black/50'}`}>
                          <VideoVipFrame
                            src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80"
                            name={f.name}
                            size="sm"
                            svipLevel={f.svipLevel}
                            frameSpecOverride={{
                              id: f.id,
                              name: f.name,
                              badgeLabel: roleBadgeText,
                              svipLevel: f.svipLevel,
                              assetUrl: f.assetUrl,
                              primaryColor: f.primaryColor,
                              secondaryColor: f.primaryColor,
                              glowColor: f.glowColor,
                              animationStyle: f.animationStyle,
                              isDragon: f.animationStyle === 'dragon_legend' || (f.svipLevel === 7 && !isSpecialRole),
                            }}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-extrabold text-white truncate">{f.name}</div>
                          <div className="text-[10px] text-amber-300 font-bold">
                            {roleRequirementText}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {FRAME_ANIMATION_STYLES.find((s) => s.id === f.animationStyle)?.label || f.animationStyle}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingFrameId(null) : startEditingFrame(f))}
                          className="p-2 rounded-xl bg-white/10 text-slate-200 hover:bg-white/15"
                          title="Edit Frame"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyFrameId === f.id}
                          onClick={() => handleToggleFrameEnabled(f)}
                          className={`px-2.5 py-1.5 rounded-xl font-bold text-[10px] ${
                            f.isEnabled
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                          }`}
                        >
                          {f.isEnabled ? 'Enabled' : 'Disabled'}
                        </button>
                        {!isBuiltin && (
                          <button
                            type="button"
                            disabled={busyFrameId === f.id}
                            onClick={() => handleDeleteFrame(f)}
                            className="p-2 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                            title="Delete Custom Frame"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="p-3 rounded-2xl bg-black/45 border border-amber-400/30 space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={editFrameDraft.name}
                            onChange={(e) => setEditFrameDraft((d) => ({ ...d, name: e.target.value }))}
                            placeholder="Frame Name"
                            className="col-span-2 px-2.5 py-2 rounded-xl bg-[#120626] border border-white/15 text-xs text-white"
                          />
                          <select
                            value={editFrameDraft.svipLevel}
                            onChange={(e) =>
                              setEditFrameDraft((d) => ({ ...d, svipLevel: Number(e.target.value) }))
                            }
                            className="px-2.5 py-2 rounded-xl bg-[#120626] border border-white/15 text-xs text-white"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => (
                              <option key={lvl} value={lvl}>
                                SVIP {lvl}
                              </option>
                            ))}
                          </select>
                          <select
                            value={editFrameDraft.animationStyle}
                            onChange={(e) =>
                              setEditFrameDraft((d) => ({ ...d, animationStyle: e.target.value }))
                            }
                            className="px-2.5 py-2 rounded-xl bg-[#120626] border border-white/15 text-xs text-white"
                          >
                            {FRAME_ANIMATION_STYLES.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                          <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#120626] border border-white/15 text-[11px] text-slate-200">
                            <span>Color</span>
                            <input
                              type="color"
                              value={editFrameDraft.primaryColor}
                              onChange={(e) =>
                                setEditFrameDraft((d) => ({ ...d, primaryColor: e.target.value }))
                              }
                              className="w-6 h-5 rounded bg-transparent border-0 ml-auto cursor-pointer"
                            />
                          </label>
                          <label className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-fuchsia-600/25 border border-fuchsia-400/35 text-[10px] font-bold text-fuchsia-200 cursor-pointer">
                            <Upload className="w-3 h-3" />
                            <span>{editFrameDraft.assetDataUrl ? 'Auto-Cutout Ready' : 'Replace (Auto BG Remove)'}</span>
                            <input
                              type="file"
                              accept="image/png,image/webp,image/jpeg,image/jpg"
                              className="hidden"
                              onChange={(e) =>
                                void handleFrameFileUpload(e.target.files?.[0], (url) =>
                                  setEditFrameDraft((d) => ({ ...d, assetDataUrl: url }))
                                )
                              }
                            />
                          </label>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busyFrameId === f.id}
                            onClick={() => handleSaveFrameEdit(f)}
                            className="flex-1 py-2 rounded-xl bg-amber-400 text-black font-extrabold text-[11px]"
                          >
                            Save Changes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFrameId(null)}
                            className="px-3 py-2 rounded-xl bg-white/10 text-slate-200 font-bold text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ---------------- COMPLETE BANNER MANAGEMENT ---------------- */}
        {tab === 'banners' && (
          <div className="space-y-4">
            {/* Hidden-offscreen file inputs (sr-only works reliably on mobile WebViews & browsers) */}
            <input
              ref={addBannerInputRef}
              type="file"
              accept="image/*"
              multiple
              disabled={uploadingBanners}
              className="sr-only"
              onChange={(e) => {
                const inputEl = e.currentTarget;
                void handleBannerFilesUpload(inputEl.files).finally(() => {
                  inputEl.value = '';
                });
              }}
            />
            <input
              ref={replaceBannerInputRef}
              type="file"
              accept="image/*"
              disabled={Boolean(busyBannerId)}
              className="sr-only"
              onChange={(e) => {
                const inputEl = e.currentTarget;
                void handleReplaceBannerFile(inputEl.files).finally(() => {
                  inputEl.value = '';
                });
              }}
            />
            <input
              ref={splashBannerInputRef}
              type="file"
              accept="image/*"
              disabled={busySplashBanner}
              className="sr-only"
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                const inputEl = e.currentTarget;
                if (!file) return;
                setBusySplashBanner(true);
                setErrorMsg('');
                setStatusMsg('');
                const reader = new FileReader();
                reader.onload = async () => {
                  try {
                    const dataUrl = String(reader.result || '');
                    const res = await api.adminSaveSplashBanner({
                      imageDataUrl: dataUrl,
                      title: splashBannerTitle.trim(),
                      enabled: true,
                    });
                    setSplashBannerConfig(res.banner);
                    setStatusMsg('Full-screen 3-second App Launch Banner uploaded & live!');
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Unable to upload launch banner');
                  } finally {
                    setBusySplashBanner(false);
                    inputEl.value = '';
                  }
                };
                reader.onerror = () => {
                  setBusySplashBanner(false);
                  setErrorMsg('Failed to read launch banner image.');
                  inputEl.value = '';
                };
                reader.readAsDataURL(file);
              }}
            />

            {/* FULL-SCREEN 4-SECOND APP LAUNCH BANNER (ADMIN & ADDMAN) */}
            <div className="p-4 rounded-3xl bg-gradient-to-br from-[#2a104f] via-[#1b0b38] to-[#120628] border border-emerald-400/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-black text-emerald-300 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-300" />
                  <span>App Open Full-Screen Banner (4 Seconds)</span>
                </div>
                <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200">
                  {splashBannerConfig?.enabled && splashBannerConfig?.imageUrl ? 'Active · 4s' : 'Not Set'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300">
                Shows full-screen for <strong>4 seconds</strong> whenever a user opens the app, then opens the rooms &amp; full website. Both Admin &amp; Addman can upload, update, or remove this banner.
              </p>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={splashBannerTitle}
                  onChange={(e) => setSplashBannerTitle(e.target.value)}
                  placeholder="Optional banner overlay text (leave blank for pure image)"
                  className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-slate-500"
                />
                {splashBannerConfig?.imageUrl && (
                  <button
                    type="button"
                    disabled={busySplashBanner}
                    onClick={async () => {
                      setBusySplashBanner(true);
                      setErrorMsg('');
                      try {
                        const res = await api.adminSaveSplashBanner({
                          imageUrl: splashBannerConfig.imageUrl,
                          title: splashBannerTitle.trim(),
                          enabled: true,
                        });
                        setSplashBannerConfig(res.banner);
                        setStatusMsg('Launch banner text saved!');
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : 'Unable to save launch banner');
                      } finally {
                        setBusySplashBanner(false);
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-400 text-black text-xs font-black shrink-0 disabled:opacity-50"
                  >
                    Save Text
                  </button>
                )}
              </div>

              {splashBannerConfig?.imageUrl && (
                <div className="relative rounded-2xl overflow-hidden border border-emerald-400/40 bg-black/60 max-h-56">
                  <img
                    src={splashBannerConfig.imageUrl}
                    alt={splashBannerConfig.title || 'App Launch Banner'}
                    className="w-full h-56 object-cover"
                  />
                  <div className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-black/70 text-[10px] font-black text-amber-300">
                    3s Full Screen
                  </div>
                  {splashBannerConfig.title && (
                    <div className="absolute bottom-2 inset-x-3 text-center">
                      <span className="inline-block px-3 py-1 rounded-xl bg-black/65 text-xs font-extrabold text-white">
                        {splashBannerConfig.title}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busySplashBanner}
                  onClick={() => splashBannerInputRef.current?.click()}
                  className="flex-1 py-2.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-black flex items-center justify-center gap-2 shadow disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {busySplashBanner
                      ? 'Uploading...'
                      : splashBannerConfig?.imageUrl
                      ? 'Replace Launch Banner Photo'
                      : '+ Add Full-Screen Launch Banner'}
                  </span>
                </button>
                {splashBannerConfig?.imageUrl && (
                  <button
                    type="button"
                    disabled={busySplashBanner}
                    onClick={async () => {
                      setBusySplashBanner(true);
                      setErrorMsg('');
                      try {
                        await api.adminDeleteSplashBanner();
                        setSplashBannerConfig(null);
                        setSplashBannerTitle('');
                        setStatusMsg('Full-screen 3-second launch banner deleted & removed.');
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : 'Unable to delete launch banner');
                      } finally {
                        setBusySplashBanner(false);
                      }
                    }}
                    className="px-4 py-2.5 rounded-2xl bg-rose-600/85 hover:bg-rose-600 text-white text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete / Remove</span>
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 rounded-3xl bg-gradient-to-br from-[#231047] to-[#130729] border border-amber-400/35 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-black text-amber-300 flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-amber-400" />
                  <span>Complete Home Banner Management</span>
                </div>
                <span className="text-[11px] font-bold text-slate-300">
                  {banners.filter((b) => b.isActive && b.status !== 'draft').length} Published / {banners.length} Total
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newBannerTitle}
                  onChange={(e) => setNewBannerTitle(e.target.value)}
                  placeholder="Banner Title (e.g. WEEKLY STAR)"
                  className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-slate-500"
                />
                <select
                  aria-label="New Banner Destination"
                  value={newBannerType}
                  onChange={(e) =>
                    setNewBannerType(
                      e.target.value as 'weekly_star' | 'recharge_event' | 'room_target' | 'custom'
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                >
                  <option value="weekly_star">Target: WEEKLY STAR</option>
                  <option value="recharge_event">Target: RECHARGE EVENT</option>
                  <option value="room_target">Target: ROOM SPORT TARGET</option>
                  <option value="custom">Target: Custom / Display Only</option>
                </select>
                <select
                  aria-label="New Banner Publish Mode"
                  value={newBannerStatus}
                  onChange={(e) => setNewBannerStatus(e.target.value as 'draft' | 'published')}
                  className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-amber-200"
                >
                  <option value="published">Publish Immediately</option>
                  <option value="draft">Save as Draft First</option>
                </select>
                <input
                  type="text"
                  value={newBannerDescription}
                  onChange={(e) => setNewBannerDescription(e.target.value)}
                  placeholder="Optional Banner Description..."
                  className="sm:col-span-3 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-slate-500"
                />
              </div>

              <button
                type="button"
                disabled={uploadingBanners}
                onClick={openAddBannerGallery}
                className={`w-full py-4 px-4 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99] ${
                  uploadingBanners
                    ? 'border-amber-400/60 bg-amber-400/10 opacity-70'
                    : 'border-fuchsia-400/45 bg-fuchsia-600/15 hover:bg-fuchsia-600/25'
                }`}
              >
                <Upload className="w-6 h-6 text-amber-300" />
                <span className="text-xs font-extrabold text-white">
                  {uploadingBanners ? 'Uploading Banner Photos...' : '+ Upload Banner Photo (Mobile Gallery)'}
                </span>
                <span className="text-[10px] text-slate-300 text-center">
                  Tap here to upload 1 or multiple auto-fitted 16:6 banners
                </span>
              </button>
            </div>

            {banners.length === 0 ? (
              <div className="p-6 rounded-3xl bg-[#170930] border border-white/10 text-center text-xs text-slate-400">
                No banner photos uploaded yet. Tap Upload Banner above to pick photos from your gallery.
              </div>
            ) : (
              <div className="space-y-3">
                {banners.map((b, idx) => {
                  const busy = busyBannerId === b.id;
                  const isEditingMeta = editingBannerId === b.id;
                  return (
                    <div
                      key={b.id}
                      className={`p-3 rounded-3xl border space-y-2.5 ${
                        b.isActive && b.status !== 'draft'
                          ? 'bg-[#170930] border-white/15'
                          : 'bg-[#120724] border-amber-500/35 opacity-90'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">
                            {b.title || `Banner #${idx + 1}`}
                          </div>
                          {b.description && (
                            <div className="text-[10px] text-slate-300 truncate">{b.description}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/20 border border-fuchsia-400/35 text-[9px] font-black text-fuchsia-200 uppercase">
                            {(b.targetView && b.targetView !== 'none' ? b.targetView : b.bannerType || 'custom').replace('_', ' ')}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                              b.status === 'draft'
                                ? 'bg-amber-400/20 border border-amber-300/40 text-amber-200'
                                : 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                            }`}
                          >
                            {b.status === 'draft' ? 'Draft' : 'Published'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openChangeBannerGallery(b.id)}
                        className="relative w-full aspect-[16/6] rounded-2xl overflow-hidden bg-[#0e051d] border border-white/10 block group"
                        title="Tap to replace banner image"
                      >
                        <img
                          src={b.imageUrl}
                          alt={b.title || `Banner ${idx + 1}`}
                          className="w-full h-full object-cover object-center block"
                        />
                        <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/75 border border-amber-300/60 text-[10px] font-black text-amber-200 flex items-center gap-1 shadow">
                          <Upload className="w-3 h-3" />
                          {busy ? 'Updating...' : 'Replace Image'}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-300">Order:</span>
                          <select
                            aria-label="Banner Display Order"
                            disabled={busy}
                            value={b.displayOrder}
                            onChange={(e) => handleChangeBannerOrder(b, Number(e.target.value))}
                            className="px-2 py-1.5 rounded-xl bg-black/50 border border-white/15 text-[11px] font-bold text-amber-300"
                          >
                            {Array.from({ length: Math.max(banners.length, b.displayOrder) }, (_, i) => i + 1).map(
                              (ord) => (
                                <option key={ord} value={ord}>
                                  #{ord}
                                </option>
                              )
                            )}
                          </select>

                          <button
                            type="button"
                            disabled={busy || idx === 0}
                            onClick={() => handleMoveBanner(idx, -1)}
                            aria-label="Move Banner Up"
                            className="p-1.5 rounded-xl bg-white/10 text-slate-200 hover:bg-white/15 disabled:opacity-35"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || idx === banners.length - 1}
                            onClick={() => handleMoveBanner(idx, 1)}
                            aria-label="Move Banner Down"
                            className="p-1.5 rounded-xl bg-white/10 text-slate-200 hover:bg-white/15 disabled:opacity-35"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setPreviewBanner(b)}
                            className="px-2.5 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold text-[11px] flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => (isEditingMeta ? setEditingBannerId(null) : startEditingBanner(b))}
                            className="px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/15 text-white font-bold text-[11px] flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Info</span>
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleBannerStatus(b)}
                            className={`px-2.5 py-1.5 rounded-xl font-extrabold text-[11px] border ${
                              b.status === 'draft'
                                ? 'bg-amber-400/20 text-amber-200 border-amber-400/40'
                                : 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                            }`}
                          >
                            {b.status === 'draft' ? 'Publish' : 'Set Draft'}
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleBannerActive(b)}
                            className={`px-3 py-1.5 rounded-xl font-extrabold text-[11px] transition ${
                              b.isActive
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-400/35'
                            }`}
                          >
                            {b.isActive ? 'Active' : 'Disabled'}
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteBanner(b)}
                            className="px-2.5 py-1.5 rounded-xl bg-rose-600/25 border border-rose-500/35 text-rose-200 hover:bg-rose-600/40 font-bold text-[11px] flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>

                      {isEditingMeta && (
                        <div className="p-3 rounded-2xl bg-black/45 border border-amber-400/30 space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editBannerDraft.title}
                              onChange={(e) => setEditBannerDraft((d) => ({ ...d, title: e.target.value }))}
                              placeholder="Banner Title"
                              className="px-2.5 py-2 rounded-xl bg-[#120626] border border-white/15 text-xs text-white"
                            />
                            <select
                              aria-label="Banner Type"
                              value={editBannerDraft.bannerType}
                              onChange={(e) => {
                                const bt = e.target.value as 'weekly_star' | 'recharge_event' | 'room_target' | 'custom';
                                setEditBannerDraft((d) => ({
                                  ...d,
                                  bannerType: bt,
                                  targetView: bt === 'custom' ? 'none' : bt,
                                }));
                              }}
                              className="px-2.5 py-2 rounded-xl bg-[#120626] border border-white/15 text-xs text-white"
                            >
                              <option value="weekly_star">WEEKLY STAR</option>
                              <option value="recharge_event">RECHARGE EVENT</option>
                              <option value="room_target">ROOM SPORT TARGET</option>
                              <option value="custom">Custom Banner</option>
                            </select>
                            <input
                              type="text"
                              value={editBannerDraft.description}
                              onChange={(e) => setEditBannerDraft((d) => ({ ...d, description: e.target.value }))}
                              placeholder="Banner Description"
                              className="sm:col-span-2 px-2.5 py-2 rounded-xl bg-[#120626] border border-white/15 text-xs text-white"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSaveBannerMeta(b.id, 'draft')}
                              className="px-3 py-2 rounded-xl bg-white/10 text-white font-bold text-[11px]"
                            >
                              Save Draft
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSaveBannerMeta(b.id, 'published')}
                              className="flex-1 py-2 rounded-xl bg-amber-400 text-black font-extrabold text-[11px]"
                            >
                              Save &amp; Publish
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingBannerId(null)}
                              className="px-3 py-2 rounded-xl bg-white/10 text-slate-200 font-bold text-[11px]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Banner Preview Modal */}
            {previewBanner && (
              <div className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
                <div className="w-full max-w-lg rounded-3xl bg-[#180a33] border border-amber-400/45 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-display text-sm font-black text-amber-300">
                      Home Screen Banner Preview
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewBanner(null)}
                      className="p-1.5 rounded-xl bg-white/10 text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="rounded-2xl overflow-hidden border border-white/15 aspect-[16/6] bg-black">
                    <img
                      src={previewBanner.imageUrl}
                      alt={previewBanner.title || 'Banner Preview'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-black text-white">{previewBanner.title || 'Untitled Banner'}</div>
                    <div className="text-slate-300">{previewBanner.description || 'No description'}</div>
                    <div className="text-[10px] text-amber-300 font-bold uppercase">
                      Click Action: Opens {(previewBanner.targetView || 'none').replace('_', ' ')}
                    </div>
                  </div>
                  {previewBanner.status === 'draft' && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = previewBanner;
                        setPreviewBanner(null);
                        void handleToggleBannerStatus(target);
                      }}
                      className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-500 text-black font-black text-xs"
                    >
                      Publish Banner Now
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Banner Delete Confirmation Modal */}
            {confirmDeleteBanner && (
              <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
                <div className="w-full max-w-sm rounded-3xl bg-[#1a0a33] border border-rose-400/45 p-5 space-y-3">
                  <h3 className="font-display text-sm font-black text-white">Remove Banner?</h3>
                  <p className="text-xs text-slate-300">
                    Remove <strong className="text-amber-300">{confirmDeleteBanner.title || 'this banner'}</strong> from the banner carousel?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyBannerId === confirmDeleteBanner.id}
                      onClick={() => void handleDeleteBanner(confirmDeleteBanner)}
                      className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-black text-xs"
                    >
                      Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBanner(null)}
                      className="flex-1 py-2.5 rounded-xl bg-white/10 text-slate-200 font-bold text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ---------------- MASTER EVENTS, ROOM TARGETS, ASSETS & HISTORY ---------------- */}
        {tab === 'recharge_event' && (
          <AdminRechargeEventPanel onFlash={flash} onError={setErrorMsg} />
        )}

        {tab === 'weekly_star' && (
          <AdminWeeklyStarPanel onFlash={flash} onError={setErrorMsg} />
        )}

        {tab === 'room_targets' && (
          <AdminRoomTargetsTab onFlash={flash} onError={setErrorMsg} />
        )}

        {tab === 'daily_checkin' && (
          <AdminDailyCheckinPanel onFlash={flash} onError={setErrorMsg} />
        )}

        {tab === 'assets' && (
          <AdminAssetLibraryTab onFlash={flash} onError={setErrorMsg} />
        )}

        {tab === 'reward_history' && (
          <AdminRewardHistoryPanel onFlash={flash} onError={setErrorMsg} />
        )}

        {/* ---------------- TAB 4: ROOMS ---------------- */}
        {tab === 'rooms' && (
          <div className="space-y-3">
            {/* Admin Create New Voice Room */}
            <form
              onSubmit={handleAdminCreateRoom}
              className="p-3.5 rounded-3xl bg-gradient-to-br from-[#231047] to-[#130729] border border-amber-400/35 space-y-2.5"
            >
              <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                <Radio className="w-4 h-4 text-amber-400" />
                <span>Create New Voice Room</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={60}
                  value={newRoomTitle}
                  onChange={(e) => setNewRoomTitle(e.target.value)}
                  placeholder="Room Title (e.g. Royal Majlis)"
                  className="col-span-2 px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white placeholder-slate-500"
                />
                <input
                  type="text"
                  value={newRoomOwnerUid}
                  onChange={(e) => setNewRoomOwnerUid(e.target.value)}
                  placeholder="Owner UID (optional)"
                  className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white font-mono placeholder-slate-500"
                />
                <select
                  aria-label="Room Mic Seats"
                  value={newRoomSeats}
                  onChange={(e) => setNewRoomSeats(Number(e.target.value) as 8 | 10 | 12 | 13)}
                  className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white"
                >
                  <option value={8}>8 Mic Seats</option>
                  <option value={10}>10 Mic Seats</option>
                  <option value={12}>12 Mic Seats</option>
                  <option value={13}>13 Mic Seats</option>
                </select>
                <select
                  aria-label="Room Category"
                  value={newRoomCategory}
                  onChange={(e) => setNewRoomCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white"
                >
                  {ROOM_CATEGORIES.filter((c) => c !== 'All' && c !== 'Popular').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Room Background Theme"
                  value={newRoomThemeId}
                  onChange={(e) => setNewRoomThemeId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white"
                >
                  {CURATED_IMAGE_THEMES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Room Country"
                  value={newRoomCountry}
                  onChange={(e) => setNewRoomCountry(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white"
                >
                  {COUNTRIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Room Language"
                  value={newRoomLanguage}
                  onChange={(e) => setNewRoomLanguage(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white"
                >
                  {LANGUAGES.filter((l) => l !== 'All').map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-black/35 border border-white/10">
                <input
                  ref={adminRoomCoverInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const inputEl = e.currentTarget;
                    const file = inputEl.files?.[0];
                    if (file) {
                      void readImageFileAsDataUrl(file, { maxDimension: 1200, quality: 0.88 })
                        .then((url) => setNewRoomCoverDataUrl(url))
                        .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Invalid Room DP'))
                        .finally(() => {
                          inputEl.value = '';
                        });
                    }
                  }}
                />
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={
                      newRoomCoverDataUrl ||
                      CURATED_IMAGE_THEMES.find((t) => t.id === newRoomThemeId)?.image ||
                      CURATED_IMAGE_THEMES[0]?.image
                    }
                    alt="Admin Room DP"
                    className="w-9 h-9 rounded-lg object-cover border border-amber-400/40 shrink-0"
                  />
                  <span className="text-[11px] font-bold text-slate-200 truncate">
                    {newRoomCoverDataUrl ? 'Custom Room DP Selected' : 'Room DP (Optional Gallery)'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => adminRoomCoverInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-amber-400 text-black text-[10px] font-extrabold flex items-center gap-1"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Gallery DP</span>
                  </button>
                  {newRoomCoverDataUrl && (
                    <button
                      type="button"
                      onClick={() => setNewRoomCoverDataUrl('')}
                      className="px-2 py-1 rounded-lg bg-white/10 text-[10px] font-bold text-slate-200"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <label className="flex items-center gap-2 text-[11px] text-slate-200 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newRoomFeatured}
                    onChange={(e) => setNewRoomFeatured(e.target.checked)}
                    className="rounded accent-amber-400"
                  />
                  Featured on Home
                </label>
                <button
                  type="submit"
                  disabled={creatingRoom}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-extrabold flex items-center gap-1 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {creatingRoom ? 'Creating...' : 'Create Room'}
                </button>
              </div>
            </form>

            {rooms.map((r) => (
              <div
                key={String(r.id)}
                className="p-3.5 rounded-2xl bg-[#170930] border border-white/10 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{String(r.title)}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    Host: {String(r.owner_name)} · {String(r.category)} · {Number(r.max_seats)} mics
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleRoomPinned(r)}
                    className={`px-2.5 py-1.5 rounded-xl font-bold text-[10px] ${
                      Boolean(r.is_pinned)
                        ? 'bg-gradient-to-r from-amber-300 to-orange-500 text-slate-950 shadow'
                        : 'bg-white/10 text-amber-200 hover:bg-amber-500/20'
                    }`}
                  >
                    {Boolean(r.is_pinned) ? '📌 Pinned Top' : '📌 Pin Top'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleRoomFeatured(r)}
                    className={`px-2.5 py-1.5 rounded-xl font-bold text-[10px] ${
                      Boolean(r.is_featured)
                        ? 'bg-fuchsia-600 text-white'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {Boolean(r.is_featured) ? 'Featured' : 'Feature'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleRoomActive(r)}
                    className={`px-2.5 py-1.5 rounded-xl font-bold text-[10px] ${
                      Boolean(r.is_active)
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {Boolean(r.is_active) ? 'Active' : 'Closed'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ---------------- VIP ENTRY MANAGEMENT (SVIP 1–7) ---------------- */}
        {tab === 'vip_entries' && (
          <AdminVipEntryManagement
            entries={vipEntries}
            onEntriesUpdated={setVipEntries}
            onFlash={flash}
            onError={setErrorMsg}
          />
        )}

        {/* ---------------- ROCKET ADMIN PANEL ---------------- */}
        {tab === 'rocket' && (adminRole === 'super_admin' || addmanPermissions.rocket) && (
          <div className="space-y-4">
            <form onSubmit={handleSaveRocketConfig} className="space-y-4">
              {/* Header + Master Controls */}
              <div className="p-4 rounded-3xl bg-gradient-to-br from-[#191645] via-[#130b33] to-[#0a061c] border border-cyan-400/40 shadow-[0_0_25px_rgba(34,211,238,0.18)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-black text-cyan-200 flex items-center gap-1.5">
                      <Rocket className="w-4 h-4 text-cyan-300" /> ROCKET ADMIN PANEL (LV1–LV5 LIVE CONTROL)
                    </h2>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Control LV1–LV5 coin requirements, rocket rewards, frame entry bonus, countdown, speed &amp; daily reset live across all rooms.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRocketConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black border transition ${
                        rocketConfig.enabled
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45'
                          : 'bg-rose-500/20 text-rose-300 border-rose-400/45'
                      }`}
                    >
                      {rocketConfig.enabled ? 'Rocket Enabled' : 'Rocket Disabled'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRocketConfig((prev) => ({ ...prev, autoLaunch: !prev.autoLaunch }))}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black border transition ${
                        rocketConfig.autoLaunch
                          ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45'
                          : 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                      }`}
                    >
                      {rocketConfig.autoLaunch ? 'Auto Launch: ON' : 'Auto Launch: OFF'}
                    </button>
                  </div>
                </div>

                {/* Global Parameters */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold text-cyan-200 mb-1">
                      Frame Entry Reward (🪙)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000000}
                      step={50000}
                      value={rocketConfig.frameEntryRewardCoins}
                      onChange={(e) =>
                        setRocketConfig((prev) => ({
                          ...prev,
                          frameEntryRewardCoins: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-black/50 border border-cyan-400/30 text-xs font-extrabold text-amber-300 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-cyan-200 mb-1">
                      Countdown (Seconds)
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={120}
                      value={rocketConfig.countdownSeconds}
                      onChange={(e) =>
                        setRocketConfig((prev) => ({
                          ...prev,
                          countdownSeconds: Math.max(3, Math.min(120, Math.trunc(Number(e.target.value) || 4))),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs font-extrabold text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-cyan-200 mb-1">
                      Progress Speed (x)
                    </label>
                    <input
                      type="number"
                      min={0.1}
                      max={10}
                      step={0.1}
                      value={rocketConfig.progressSpeed}
                      onChange={(e) =>
                        setRocketConfig((prev) => ({
                          ...prev,
                          progressSpeed: Math.max(0.1, Math.min(10, Number(e.target.value) || 1)),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs font-extrabold text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-cyan-200 mb-1">
                      Daily Reset Time (UTC)
                    </label>
                    <input
                      type="time"
                      value={rocketConfig.dailyResetTime}
                      onChange={(e) =>
                        setRocketConfig((prev) => ({
                          ...prev,
                          dailyResetTime: e.target.value || '00:00',
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs font-extrabold text-white tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* LV1 - LV5 Independent Coin Requirements, Rewards & Real MP4 Video Upload */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {rocketConfig.tiers.map((tier) => {
                  const meta = getRocketTierMeta(tier.tier);
                  const isUploadingThisTier = uploadingRocketVideoTier === tier.tier;
                  return (
                    <div
                      key={tier.tier}
                      className={`p-3.5 rounded-3xl border space-y-2.5 transition ${
                        tier.enabled
                          ? tier.tier === 5
                            ? 'bg-gradient-to-br from-[#1b1408] via-[#120b2e] to-[#0b0718] border-amber-400/60 shadow-[0_0_24px_rgba(245,158,11,0.2)]'
                            : 'bg-[#120b2e] border-cyan-400/35 shadow-lg'
                          : 'bg-[#0d0720] border-rose-500/30 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-12 h-16 rounded-xl bg-gradient-to-b from-[#1a1345] to-[#0b0720] border border-cyan-400/30 flex items-center justify-center overflow-hidden shrink-0 p-1">
                            <img
                              src={getRocketTierImage(tier.tier)}
                              alt={`LV${tier.tier} Rocket`}
                              className="w-full h-full object-contain drop-shadow-[0_4px_10px_rgba(251,191,36,0.45)]"
                            />
                          </div>
                          <div>
                            <div className="font-display text-sm font-black text-white flex items-center gap-1.5 flex-wrap">
                              <span>Rocket LV{tier.tier}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[9px] font-black ${
                                  tier.tier === 5
                                    ? 'bg-amber-400 text-black'
                                    : 'bg-white/10 text-cyan-200'
                                }`}
                              >
                                {tier.tier === 5 ? 'FINAL · BLACK & GOLD' : meta.shortTheme}
                              </span>
                            </div>
                            <div className="text-[10px] text-cyan-300 font-bold">
                              Req: {(tier.requiredCoins / 1_000_000).toFixed(1).replace(/\.0$/, '')}M · Reward: {(tier.rewardCoins / 1_000_000).toFixed(1).replace(/\.0$/, '')}M 🪙
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateRocketTierField(tier.tier, { enabled: !tier.enabled })}
                          className={`px-2.5 py-1 rounded-xl text-[10px] font-black border ${
                            tier.enabled
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                              : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                          }`}
                        >
                          {tier.enabled ? 'Active' : 'Off'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-300 mb-1">
                            Coin Requirement
                          </label>
                          <input
                            type="number"
                            min={100000}
                            max={500000000}
                            step={500000}
                            value={tier.requiredCoins}
                            onChange={(e) =>
                              updateRocketTierField(tier.tier, {
                                requiredCoins: Math.max(100000, Math.trunc(Number(e.target.value) || 100000)),
                              })
                            }
                            className="w-full px-2.5 py-2 rounded-xl bg-black/50 border border-white/15 text-xs font-bold text-cyan-200 tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-300 mb-1">
                            Rocket Reward
                          </label>
                          <input
                            type="number"
                            min={10000}
                            max={200000000}
                            step={100000}
                            value={tier.rewardCoins}
                            onChange={(e) =>
                              updateRocketTierField(tier.tier, {
                                rewardCoins: Math.max(10000, Math.trunc(Number(e.target.value) || 10000)),
                              })
                            }
                            className="w-full px-2.5 py-2 rounded-xl bg-black/50 border border-white/15 text-xs font-bold text-amber-300 tabular-nums"
                          />
                        </div>
                      </div>

                      {/* Optional Custom Real MP4 Video + Real Sound Upload */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                        <div className="text-[10px] font-bold text-slate-300 truncate">
                          {tier.videoUrl ? (
                            <span className="text-emerald-300">Custom MP4 + Real Sound Active</span>
                          ) : (
                            <span>Built-in Full-Screen Rocket + Real Roar</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className="cursor-pointer px-2.5 py-1 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[10px] font-black text-cyan-200 flex items-center gap-1">
                            <Upload className="w-3 h-3" />
                            <span>{isUploadingThisTier ? 'Uploading...' : tier.videoUrl ? 'Replace MP4' : 'Upload MP4'}</span>
                            <input
                              type="file"
                              accept="video/mp4,video/webm,video/quicktime"
                              disabled={isUploadingThisTier}
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                e.target.value = '';
                                void handleUploadRocketTierVideo(tier.tier, f);
                              }}
                            />
                          </label>
                          {tier.videoUrl && (
                            <button
                              type="button"
                              disabled={isUploadingThisTier}
                              onClick={() => void handleDeleteRocketTierVideo(tier.tier)}
                              className="p-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-300"
                              title="Remove custom video"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Action Buttons: Save Changes / Reset to Default / Preview Settings */}
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="submit"
                  disabled={savingRocket}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-lg hover:brightness-110 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingRocket ? 'Saving Changes...' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  disabled={resettingRocket}
                  onClick={() => void handleResetRocketConfig()}
                  className="min-h-[44px] py-2.5 px-4 rounded-2xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" />
                  {resettingRocket ? 'Resetting...' : 'Reset to Default'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRocketPreviewTier(5);
                    setRocketPreviewOpen(true);
                  }}
                  className="min-h-[44px] py-2.5 px-4 rounded-2xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  Preview Settings
                </button>
              </div>
            </form>

            {/* Interactive Rocket Launchpad Preview Modal */}
            {rocketPreviewOpen && (() => {
              const previewTierCfg = rocketConfig.tiers.find((t) => t.tier === rocketPreviewTier);
              const previewMeta = getRocketTierMeta(rocketPreviewTier);
              return (
              <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
                <div className="relative w-full max-w-sm rounded-3xl overflow-hidden border border-cyan-400/50 bg-gradient-to-b from-[#171142] via-[#1f1356] to-[#0b0824] shadow-[0_0_50px_rgba(34,211,238,0.35)]">
                  {previewTierCfg?.videoUrl ? (
                    <video
                      key={previewTierCfg.videoUrl}
                      src={previewTierCfg.videoUrl}
                      autoPlay
                      loop
                      playsInline
                      controls
                      className="w-full h-[540px] object-contain mix-blend-screen"
                    />
                  ) : (
                    <div className="relative w-full h-[540px] flex flex-col items-center justify-center pb-20 overflow-hidden">
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 opacity-60"
                        style={{
                          background: `radial-gradient(circle at 50% 45%, ${previewMeta.glowRgba} 0%, transparent 65%)`,
                        }}
                      />
                      <div className="relative flex flex-col items-center animate-rocket-pad-float">
                        <div
                          aria-hidden="true"
                          className="absolute left-1/2 -translate-x-1/2 -bottom-11 flex items-start justify-center gap-2 z-0"
                        >
                          {(rocketPreviewTier <= 2 ? [0, 1] : [0, 1, 2]).map((idx) => (
                            <div
                              key={idx}
                              className="animate-rocket-flame relative flex flex-col items-center"
                              style={{
                                animationDelay: `${idx * 45}ms`,
                                width: idx === 1 && rocketPreviewTier >= 3 ? '22px' : '17px',
                                height: '64px',
                              }}
                            >
                              <span
                                className="absolute inset-0 rounded-b-full blur-[2px]"
                                style={{
                                  background:
                                    'linear-gradient(to bottom, #ffffff 0%, #fef08a 26%, #fb923c 62%, rgba(239,68,68,0.4) 85%, transparent 100%)',
                                }}
                              />
                              <span
                                className="absolute top-0 w-[55%] h-[60%] rounded-b-full"
                                style={{
                                  background:
                                    'linear-gradient(to bottom, #ffffff 0%, #fef9c3 60%, transparent 100%)',
                                }}
                              />
                            </div>
                          ))}
                        </div>
                        <img
                          src={getRocketTierImage(rocketPreviewTier)}
                          alt={`Rocket LV${rocketPreviewTier} Transparent Preview`}
                          className="relative z-10 w-56 h-72 object-contain drop-shadow-[0_14px_30px_rgba(251,146,60,0.6)] select-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRocketTestEvent({
                            id: `admin_test_${Date.now()}`,
                            roomId: 'preview',
                            roomTitle: 'Admin Rocket Test',
                            cycleNumber: rocketPreviewTier,
                            rocketTier: rocketPreviewTier,
                            tierName: previewMeta.name,
                            videoUrl: previewTierCfg?.videoUrl || '',
                            targetCoins: previewTierCfg?.requiredCoins || 10_000_000,
                            rewardPoolCoins: previewTierCfg?.rewardCoins || 1_500_000,
                            totalDistributedCoins: previewTierCfg?.rewardCoins || 1_500_000,
                            triggerUserId: 'admin_preview',
                            triggerUsername: 'Admin Test',
                            triggerAvatarUrl: '',
                            launchedAtMs: Date.now(),
                            winners: [],
                          });
                        }}
                        className="relative z-20 mt-10 px-4 py-2 rounded-full bg-gradient-to-r from-amber-300 via-orange-400 to-rose-500 text-black text-xs font-black shadow-[0_0_24px_rgba(251,146,60,0.85)] flex items-center gap-1.5 hover:brightness-110 transition"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Test Live Launch (4s + Real Fire)</span>
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setRocketPreviewOpen(false)}
                    className="absolute top-3 right-3 z-20 p-2 rounded-full bg-black/65 border border-white/20 text-white hover:bg-black"
                    aria-label="Close Rocket Preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full bg-black/75 border border-amber-400/55 text-[10px] font-black text-amber-200">
                    {previewMeta.badge} · {previewMeta.shortTheme} · {rocketConfig.countdownSeconds}s
                  </div>

                  {/* Frame Reward Readout */}
                  <div className="absolute right-3 top-14 text-center bg-black/75 border border-cyan-400/40 rounded-xl px-2 py-1.5 max-w-[88px]">
                    <div className="text-[8px] font-bold text-cyan-300 uppercase">Frame Bonus</div>
                    <div className="text-[10px] font-black text-amber-300 tabular-nums">
                      {(rocketConfig.frameEntryRewardCoins / 1000).toLocaleString()}K
                    </div>
                    <div className="text-[8px] text-slate-300">{rocketConfig.countdownSeconds}s · {rocketConfig.progressSpeed}x</div>
                  </div>

                  {/* Bottom 5 Tier Selector Cards */}
                  <div className="absolute inset-x-3 bottom-[44px] grid grid-cols-5 gap-1.5 z-20">
                    {rocketConfig.tiers.map((t) => {
                      const active = rocketPreviewTier === t.tier;
                      return (
                        <button
                          key={t.tier}
                          type="button"
                          onClick={() => setRocketPreviewTier(t.tier)}
                          className={`p-1 rounded-xl border text-center transition ${
                            active
                              ? 'bg-amber-500/35 border-amber-300 scale-105'
                              : 'bg-black/60 border-cyan-400/35 hover:bg-black/80'
                          } ${!t.enabled ? 'opacity-45' : ''}`}
                        >
                          <img
                            src={getRocketTierImage(t.tier)}
                            alt={`LV${t.tier}`}
                            className="w-8 h-11 object-contain mx-auto drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
                          />
                          <div className="text-[8px] font-black text-white leading-tight mt-0.5">
                            {t.tier === 5 ? 'LV5★' : `LV${t.tier}`}
                          </div>
                          <div className="text-[7px] font-bold text-amber-300 leading-tight">
                            +{(t.rewardCoins / 1_000_000).toFixed(1).replace(/\.0$/, '')}M
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="absolute inset-x-4 bottom-3 text-center text-[10px] font-bold text-cyan-100 bg-black/65 rounded-full py-0.5">
                    Auto Launch: {rocketConfig.autoLaunch ? 'ON' : 'OFF'} · Daily Reset: {rocketConfig.dailyResetTime} UTC
                  </div>
                </div>
              </div>
              );
            })()}
            <RocketLaunchOverlay
              event={rocketTestEvent}
              currentUserId="admin_preview"
              soundEnabled={true}
              onComplete={() => setRocketTestEvent(null)}
            />
          </div>
        )}

        {/* ---------------- TAB 5: CATALOG & KEYS ---------------- */}
        {tab === 'catalog' && (
          <div className="space-y-4">
            <form onSubmit={handleCreateGift} className="p-3.5 rounded-2xl bg-[#170930] border border-white/10 grid grid-cols-4 gap-2">
              <div className="col-span-4 text-xs font-extrabold text-white flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5 text-fuchsia-400" /> Add Virtual Gift (Emoji, Image, or Video)
                </span>
                {giftMediaDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setGiftMediaDataUrl('');
                      setGiftMediaFileName('');
                    }}
                    className="text-[10px] text-rose-300 underline"
                  >
                    Clear Media
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                placeholder="Gift Name"
                value={giftName}
                onChange={(e) => setGiftName(e.target.value)}
                className="col-span-2 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white"
              />
              <input
                type="text"
                required={!giftMediaDataUrl}
                placeholder="Emoji / URL"
                value={giftIcon}
                onChange={(e) => setGiftIcon(e.target.value)}
                className="px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white text-center"
              />
              <input
                type="number"
                required
                min={10}
                placeholder="Coins Price"
                value={giftPrice}
                onChange={(e) => setGiftPrice(e.target.value)}
                className="px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white"
              />
              <select
                value={giftCategory}
                onChange={(e) => setGiftCategory(e.target.value)}
                className="col-span-2 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white"
              >
                {['Gifts', 'Lucky', 'CP', 'Couple', 'Friend', 'SVIP', 'Customized'].map((cat) => (
                  <option key={cat} value={cat}>
                    Category: {cat}
                  </option>
                ))}
              </select>
              <select
                value={giftAnimationType}
                onChange={(e) => setGiftAnimationType(e.target.value)}
                className="col-span-2 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white"
              >
                <option value="burst">Anim: Burst</option>
                <option value="firework">Anim: Firework</option>
                <option value="ride">Anim: Ride</option>
                <option value="launch">Anim: Launch</option>
                <option value="video">Anim: Full-Screen Video</option>
              </select>
              <label className="col-span-4 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-fuchsia-600/20 border border-fuchsia-400/35 text-[11px] font-bold text-fuchsia-200 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span className="truncate">
                  {giftMediaFileName || 'Upload Gift Image (PNG/WebP/GIF) or Video (MP4/WebM)'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg,image/gif,video/mp4,video/webm"
                  className="hidden"
                  onChange={(e) =>
                    handleGiftMediaFileChange(e.target.files?.[0], (url, fname, isVid) => {
                      setGiftMediaDataUrl(url);
                      setGiftMediaFileName(fname);
                      if (isVid) setGiftAnimationType('video');
                    })
                  }
                />
              </label>
              <button
                type="submit"
                disabled={creatingGift}
                className="col-span-4 py-2 rounded-xl bg-fuchsia-600 text-xs font-bold text-white flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" /> {creatingGift ? 'Adding Gift...' : 'Add Gift'}
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {gifts.map((g) => {
                const isEditing = editingGiftId === g.id;
                return (
                  <div key={g.id} className="p-3 rounded-2xl bg-[#170930] border border-white/10 text-xs flex flex-col justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <GiftVisual icon={g.icon} videoUrl={g.video_url} name={g.name} className="w-10 h-10 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white truncate">{g.name}</div>
                        <div className="text-amber-300 font-bold text-[11px]">
                          {g.coin_price.toLocaleString()} 🪙 · <span className="text-slate-400">{g.category}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingGiftId(null);
                          } else {
                            setEditingGiftId(g.id);
                            setEditGiftDraft({
                              name: g.name,
                              coinPrice: String(g.coin_price),
                              category: g.category || 'Gifts',
                              animationType: g.animation_type || 'burst',
                              dataUrl: '',
                            });
                          }
                        }}
                        className="p-1.5 rounded-lg bg-white/10 text-slate-200 hover:bg-white/15"
                        title="Edit Gift"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {isEditing && (
                      <div className="p-2 rounded-xl bg-black/45 border border-fuchsia-400/30 space-y-1.5">
                        <input
                          type="text"
                          value={editGiftDraft.name}
                          onChange={(e) => setEditGiftDraft((d) => ({ ...d, name: e.target.value }))}
                          placeholder="Gift Name"
                          className="w-full px-2 py-1.5 rounded-lg bg-[#120626] border border-white/15 text-[11px] text-white"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="number"
                            min={10}
                            value={editGiftDraft.coinPrice}
                            onChange={(e) => setEditGiftDraft((d) => ({ ...d, coinPrice: e.target.value }))}
                            placeholder="Coins"
                            className="px-2 py-1.5 rounded-lg bg-[#120626] border border-white/15 text-[11px] text-white"
                          />
                          <select
                            value={editGiftDraft.category}
                            onChange={(e) => setEditGiftDraft((d) => ({ ...d, category: e.target.value }))}
                            className="px-2 py-1.5 rounded-lg bg-[#120626] border border-white/15 text-[11px] text-white"
                          >
                            {['Gifts', 'Lucky', 'CP', 'Couple', 'Friend', 'SVIP', 'Customized'].map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                        <label className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/30 text-[10px] font-bold text-fuchsia-200 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>{editGiftDraft.dataUrl ? 'New Media Ready' : 'Replace Image/Video'}</span>
                          <input
                            type="file"
                            accept="image/png,image/webp,image/jpeg,image/gif,video/mp4,video/webm"
                            className="hidden"
                            onChange={(e) =>
                              handleGiftMediaFileChange(e.target.files?.[0], (url, _f, isVid) => {
                                setEditGiftDraft((d) => ({
                                  ...d,
                                  dataUrl: url,
                                  animationType: isVid ? 'video' : d.animationType,
                                }));
                              })
                            }
                          />
                        </label>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleSaveEditGift(g.id)}
                            className="flex-1 py-1 rounded-lg bg-emerald-500 text-black font-black text-[10px]"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingGiftId(null)}
                            className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-200 font-bold text-[10px]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleToggleGift(g)}
                      className={`py-1 rounded-lg font-bold text-[10px] ${
                        g.is_active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {g.is_active ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleCreateVip} className="p-3.5 rounded-2xl bg-[#170930] border border-white/10 grid grid-cols-3 gap-2">
              <div className="col-span-3 text-xs font-extrabold text-white flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5 text-amber-400" /> Add VIP Tier
              </div>
              <input
                type="text"
                required
                placeholder="VIP Tier Name"
                value={vipName}
                onChange={(e) => setVipName(e.target.value)}
                className="col-span-3 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white"
              />
              <input
                type="number"
                required
                min={1}
                placeholder="Tier #"
                value={vipTier}
                onChange={(e) => setVipTier(e.target.value)}
                className="px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white"
              />
              <input
                type="number"
                required
                min={100}
                placeholder="Diamonds"
                value={vipPrice}
                onChange={(e) => setVipPrice(e.target.value)}
                className="col-span-2 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white"
              />
              <button
                type="submit"
                className="col-span-3 py-2 rounded-xl bg-amber-400 text-black text-xs font-extrabold"
              >
                + Create VIP Package
              </button>
            </form>

            <div className="space-y-2">
              {vipPackages.map((v) => (
                <div key={v.id} className="p-3 rounded-2xl bg-[#170930] border border-white/10 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-white">
                      {v.name} (VIP {v.tier_level})
                    </div>
                    <div className="text-fuchsia-300 text-[11px]">
                      {v.diamond_price.toLocaleString()} Diamonds
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleVip(v)}
                    className={`px-3 py-1 rounded-xl font-bold text-[10px] ${
                      v.is_active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {v.is_active ? 'Active' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>

            {integrations && (
              <div className="p-3.5 rounded-2xl bg-[#170930] border border-white/10 space-y-2 text-[11px]">
                <div className="font-bold text-white">Gateway &amp; RTC Integrations</div>
                <div className="text-slate-300">
                  Agora RTC: {integrations.agora.configured ? 'Configured' : 'Browser Demo / Key Pending'}
                </div>
                <div className="text-slate-300">
                  Gateways: {integrations.payments.note}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ---------------- SUPER ADMIN SETTINGS, PERMISSIONS & AUDIT LOGS ---------------- */}
        {tab === 'settings' && adminRole === 'super_admin' && (
          <div className="space-y-4">
            <div className="p-4 rounded-3xl bg-[#170930] border border-amber-400/30 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-black text-white">Admin / Addman Login Security</div>
                  <div className="text-[11px] text-amber-200/85 truncate">
                    Login Gmail: {activeAdminEmail || 'rumistarofficial2000@gmail.com'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={openChangePasswordModal}
                className="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-500 text-black text-xs font-black shadow flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Change Password
              </button>
            </div>

            <AdminAddmanPermissionsPanel onFlash={flash} onError={setErrorMsg} />
            <form
              onSubmit={handleSaveSettings}
              className="p-4 rounded-3xl bg-[#170930] border border-amber-400/30 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="text-sm font-black text-white flex items-center gap-2">
                  <Settings className="w-4 h-4 text-amber-400" /> App Settings &amp; Daily Bonus Config
                </div>
                <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-[10px] font-bold text-amber-200">
                  Super Admin Only
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-300 mb-1">
                    Daily Check-In Min Coins
                  </label>
                  <input
                    type="number"
                    min={1000}
                    max={5000000}
                    value={appSettings.dailyCheckinMin}
                    onChange={(e) =>
                      setAppSettings((prev) => ({ ...prev, dailyCheckinMin: Number(e.target.value) || 50000 }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-amber-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-300 mb-1">
                    Daily Check-In Max Coins
                  </label>
                  <input
                    type="number"
                    min={1000}
                    max={10000000}
                    value={appSettings.dailyCheckinMax}
                    onChange={(e) =>
                      setAppSettings((prev) => ({ ...prev, dailyCheckinMax: Number(e.target.value) || 130000 }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-amber-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-300 mb-1">
                    Level Curve Base EXP
                  </label>
                  <input
                    type="number"
                    min={100}
                    max={100000}
                    value={appSettings.levelCurveBase}
                    onChange={(e) =>
                      setAppSettings((prev) => ({ ...prev, levelCurveBase: Number(e.target.value) || 1000 }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-300 mb-1">
                    Max User Level Cap
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={300}
                    value={appSettings.levelMaxCap}
                    onChange={(e) =>
                      setAppSettings((prev) => ({ ...prev, levelMaxCap: Number(e.target.value) || 150 }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-500 text-black text-xs font-black shadow disabled:opacity-50"
              >
                {savingSettings ? 'Saving Settings...' : 'Save App Settings'}
              </button>
            </form>

            <div className="p-4 rounded-3xl bg-[#170930] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-black text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-sky-400" /> Admin &amp; Addman Audit Logs ({auditLogs.length})
                </div>
                <button
                  type="button"
                  onClick={() => void loadOverview()}
                  className="px-2.5 py-1 rounded-xl bg-white/10 text-[10px] font-bold text-slate-200"
                >
                  Refresh
                </button>
              </div>

              {auditLogs.length === 0 ? (
                <div className="p-4 rounded-2xl bg-black/30 text-xs text-slate-400 text-center">
                  No audit log actions recorded yet.
                </div>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-2xl bg-black/35 border border-white/10 text-[11px] flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                              log.actorRole === 'addman'
                                ? 'bg-cyan-500/25 text-cyan-200'
                                : 'bg-amber-500/25 text-amber-200'
                            }`}
                          >
                            {log.actorRole}
                          </span>
                          <span className="font-bold text-white">{log.action}</span>
                          {log.target && <span className="text-sky-300 font-mono">{log.target}</span>}
                        </div>
                        <div className="text-slate-300">{log.details}</div>
                      </div>
                      <span className="text-[9px] text-slate-500 shrink-0 tabular-nums">
                        {log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
