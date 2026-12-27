import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  Mic,
  MicOff,
  Lock,
  Unlock,
  Send,
  Gift,
  Users,
  Swords,
  UserPlus,
  UserCheck,
  Copy,
  Check,
  X,
  Crown,
  Flame,
  UserMinus,
  Share2,
  Smile,
  Settings,
  Power,
  Volume2,
  VolumeX,
  Mail,
  Gamepad2,
  Trophy,
  ChevronRight,
  Coins,
  Shield,
  DoorOpen,
  Sparkles,
  Search,
  Upload,
  Play,
  Pause,
  Target,
  Minimize2,
  EyeOff,
  Eye,
  User,
  MessageCircle,
  MessageSquareOff,
  AtSign,
  LogOut,
  UserCog,
  Heart,
  Home,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '../services/api';
import { wsClient } from '../services/wsClient';
import {
  RoomDetail,
  RoomSeat,
  RoomParticipant,
  UserProfile,
  GiftItem,
  ActiveGiftAnimation,
  CompactUser,
  RoomGameState,
  RoomEntryEvent,
  VipEntryConfig,
  RoomRocketLaunchEvent,
  RoomRocketStatusResponse,
  CustomGiftConfig,
  MedalItem,
  UserProfileShowcase,
  HomeBannerItem,
  View,
} from '../types';
import {
  VideoVipFrame,
  SuperAdminIdTag,
  SuperAdminMedalBadge,
  CoinSellerIdTag,
  CsIdTag,
  OfficialIdTag,
  GuideIdTag,
  VipWingedBannerPreview,
  CustomUidPlate,
} from './VideoVipFrame';
import { resolveActiveFrame } from '../constants/frameCatalog';
import { VipEntryOverlay } from './VipEntryOverlay';
import { RocketLaunchOverlay } from './RocketLaunchOverlay';
import { getRocketTierImage } from '../constants/rocketAssets';
import { GiftVisual } from './GiftVisual';
import { MyRoomTargetCard } from './MyRoomTargetCard';
import { RoomBondInviteModal, BondCandidate } from './RoomBondInviteModal';
import {
  playArcadeTone,
  playGiftSignatureSound,
  playVideoGiftRealAudio,
  stopVideoGiftRealAudio,
  unlockArcadeAudio,
} from '../utils/arcadeAudio';
import { RoomSettingsModal } from './RoomSettingsModal';
import { RoomGamesDrawer } from './RoomGamesDrawer';
import { LuckyBagModal } from './LuckyBagModal';
import { RoomManagementModal, RoomAdminTab } from './RoomManagementModal';
import { RoomCustomizationModal } from './RoomCustomizationModal';
import { VoiceFxModal } from './VoiceFxModal';
import { InviteUsersModal } from './InviteUsersModal';
import { PartyVisualizerOverlay } from './PartyVisualizerOverlay';
import { getRoomTheme } from '../constants/roomThemes';
import { getNameColorClass, getSvipVisualTheme } from '../constants/svipStyles';
import { getLevelBadgeVisual } from '../constants/levelBadges';
import { getRoomEffectPrefs, useRoomEffectPrefs } from '../utils/roomEffectPrefs';
import {
  voiceFxEngine,
  VoiceFxSettings,
  getVoiceFxPreset,
} from '../services/voiceFxEngine';
import { SmoothVoicePlayer, SmoothVoiceCapturer, VoiceCodec } from '../services/smoothVoiceTransport';
import { getVideoGiftKeyMode, TransparentVideoGift } from './TransparentVideoGift';
import { SvipCardTopper, Svip3dCardSurface, getSvip3dCardStyle, getSvipTopCrownPadding, getSvipOuterMarginTop } from './SvipCardTopper';
import { CpHeartLevelBadge } from './CpHeartLevelBadge';

interface VoiceRoomScreenProps {
  roomId: string;
  currentUser: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onExit: () => void;
  onSelectUser: (userId: string) => void;
  onMessageUser?: (userId: string) => void;
  onGoToWallet: () => void;
  onOpenRankings: () => void;
  onOpenMessages: () => void;
  onOpenSvip: () => void;
  onOpenRechargeEvent: () => void;
  onOpenBannerTarget?: (target: View) => void;
  onGameOpenChange?: (open: boolean) => void;
  onOpenPk: () => void;
  onKeepRoom?: (meta: { title: string; coverUrl?: string }) => void;
  onRoomMetaLoaded?: (meta: { title: string; coverUrl?: string }) => void;
}

const GIFT_TABS = ['Gifts', 'Lucky', 'Customized', 'Friend', 'CP', 'SVIP', 'Couple'] as const;
const GIFT_QUANTITIES = [1, 10, 66, 99, 188] as const;
const ALL_MICS_TARGET = '__ALL_MICS__';
const QUICK_EMOJIS = [
  '❤️', '🔥', '😂', '😍', '🥰',
  '👏', '👍', '🙌', '🥳', '🎉',
  '👑', '💎', '🌹', '💐', '✨',
  '😎', '🤩', '😘', '😜', '😭',
  '🙈', '💔', '🎵', '🚀', '💯',
];
const DEFAULT_ROCKET_TIERS = [
  { tier: 1, targetCoins: 15_000_000, rewardCoins: 2_000_000, enabled: true },
  { tier: 2, targetCoins: 30_000_000, rewardCoins: 4_000_000, enabled: true },
  { tier: 3, targetCoins: 50_000_000, rewardCoins: 6_500_000, enabled: true },
  { tier: 4, targetCoins: 100_000_000, rewardCoins: 12_000_000, enabled: true },
  { tier: 5, targetCoins: 150_000_000, rewardCoins: 18_000_000, enabled: true },
] as const;

function formatCompactRocketCoins(val: number): string {
  const num = Number(val || 0);
  if (num >= 1_000_000) {
    const m = num / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (num >= 1_000) {
    const k = num / 1_000;
    return `${Number.isInteger(k) ? k : k.toFixed(0)}K`;
  }
  return num.toLocaleString();
}

function tuneOpusSdp(sdp?: string): string | undefined {
  if (!sdp) return sdp;
  const opusMatch = sdp.match(/a=rtpmap:(\d+)\s+opus\/48000\/2/i);
  if (!opusMatch) return sdp;
  const pt = opusMatch[1];
  const fmtpRegex = new RegExp(`(a=fmtp:${pt}\\s+)([^\\r\\n]+)`, 'i');
  if (fmtpRegex.test(sdp)) {
    return sdp.replace(fmtpRegex, (_full, prefix: string, params: string) => {
      let next = params;
      if (!/useinbandfec=/i.test(next)) next += ';useinbandfec=1';
      else next = next.replace(/useinbandfec=\d/gi, 'useinbandfec=1');
      if (!/usedtx=/i.test(next)) next += ';usedtx=0';
      else next = next.replace(/usedtx=\d/gi, 'usedtx=0');
      if (!/cbr=/i.test(next)) next += ';cbr=1';
      else next = next.replace(/cbr=\d/gi, 'cbr=1');
      if (!/stereo=/i.test(next)) next += ';stereo=0';
      else next = next.replace(/stereo=\d/gi, 'stereo=0');
      if (!/maxaveragebitrate=/i.test(next)) next += ';maxaveragebitrate=36000';
      else next = next.replace(/maxaveragebitrate=\d+/gi, 'maxaveragebitrate=36000');
      if (!/ptime=/i.test(next)) next += ';ptime=20';
      return `${prefix}${next}`;
    });
  }
  return sdp.replace(
    new RegExp(`(a=rtpmap:${pt}\\s+opus\\/48000\\/2\\r?\\n)`, 'i'),
    `$1a=fmtp:${pt} minptime=10;useinbandfec=1;usedtx=0;cbr=1;stereo=0;maxaveragebitrate=36000;ptime=20\r\n`
  );
}

export const VoiceRoomScreen: React.FC<VoiceRoomScreenProps> = ({
  roomId,
  currentUser,
  onUpdateUser,
  onExit,
  onSelectUser,
  onMessageUser,
  onGoToWallet,
  onOpenRankings,
  onOpenMessages,
  onOpenSvip,
  onOpenRechargeEvent,
  onOpenBannerTarget,
  onGameOpenChange,
  onOpenPk,
  onKeepRoom,
  onRoomMetaLoaded,
}) => {
  const [roomEventBanners, setRoomEventBanners] = useState<HomeBannerItem[]>([]);
  const [roomEventBannerIdx, setRoomEventBannerIdx] = useState(0);
  const [lockedViewportHeight, setLockedViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 0
  );
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [chatInputFocused, setChatInputFocused] = useState(false);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const [roomEffectPrefs] = useRoomEffectPrefs();

  // Lock room container height so opening mobile keyboard NEVER shifts the room header, DP, or mics upward
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let baseH = window.innerHeight;
    setLockedViewportHeight(baseH);

    const handleViewportUpdate = () => {
      const vv = window.visualViewport;
      const activeTag = document.activeElement?.tagName;
      const inputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA';

      if (!inputFocused && window.innerHeight > 0) {
        if (Math.abs(window.innerHeight - baseH) > 40 && (!vv || Math.abs(vv.height - window.innerHeight) < 40)) {
          baseH = window.innerHeight;
          setLockedViewportHeight(baseH);
        }
      } else if (window.innerHeight > baseH) {
        baseH = window.innerHeight;
        setLockedViewportHeight(baseH);
      }

      if (vv) {
        const inset = Math.max(0, Math.round(baseH - vv.height - vv.offsetTop));
        setKeyboardInset(inset > 70 ? inset : 0);
        if (inset > 70 && window.scrollY !== 0) {
          window.scrollTo(0, 0);
        }
      } else {
        setKeyboardInset(0);
      }
    };

    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleViewportUpdate);
    vv?.addEventListener('scroll', handleViewportUpdate);
    window.addEventListener('resize', handleViewportUpdate);
    window.addEventListener('orientationchange', handleViewportUpdate);
    return () => {
      vv?.removeEventListener('resize', handleViewportUpdate);
      vv?.removeEventListener('scroll', handleViewportUpdate);
      window.removeEventListener('resize', handleViewportUpdate);
      window.removeEventListener('orientationchange', handleViewportUpdate);
    };
  }, []);

  // Load live Home Event Banners (preferring non-recharge event banners) for the room tile above Rocket
  useEffect(() => {
    let active = true;
    api
      .getBanners()
      .then((res) => {
        if (!active) return;
        const all = (res.banners || []).filter((b) => Boolean(b.imageUrl));
        const nonRecharge = all.filter(
          (b) =>
            b.targetView !== 'recharge_event' &&
            !/recharge/i.test(String(b.title || '')) &&
            !/recharge/i.test(String(b.bannerType || ''))
        );
        setRoomEventBanners(nonRecharge.length > 0 ? nonRecharge : all);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (roomEventBanners.length <= 1) return;
    const id = window.setInterval(() => {
      setRoomEventBannerIdx((i) => (i + 1) % roomEventBanners.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [roomEventBanners.length]);
  const [room, setRoomState] = useState<RoomDetail | null>(null);
  const onRoomMetaLoadedRef = useRef(onRoomMetaLoaded);
  onRoomMetaLoadedRef.current = onRoomMetaLoaded;
  useEffect(() => {
    if (room && onRoomMetaLoadedRef.current) {
      const theme = getRoomTheme(room.themeId);
      onRoomMetaLoadedRef.current({
        title: room.title,
        coverUrl: room.coverUrl || theme.image,
      });
    }
  }, [room?.title, room?.coverUrl, room?.themeId]);
  const sessionMessagesRef = useRef<RoomDetail['messages']>([]);
  const setRoom: React.Dispatch<React.SetStateAction<RoomDetail | null>> = useCallback((action) => {
    setRoomState((prev) => {
      const next = typeof action === 'function' ? action(prev) : action;
      if (!next) return next;
      return { ...next, messages: sessionMessagesRef.current };
    });
  }, []);
  const [gifts, setGifts] = useState<GiftItem[]>([]);
  const [giftTab, setGiftTab] = useState<string>('Gifts');
  const [selectedGift, setSelectedGift] = useState<GiftItem | null>(null);
  const [giftQty, setGiftQty] = useState<number>(1);
  const [sendingGift, setSendingGift] = useState(false);
  const [giftCombo, setGiftCombo] = useState<{
    gift: GiftItem;
    targetId: string;
    sendToAllMics: boolean;
    targetLabel: string;
    quantity: number;
    comboCount: number;
    expiresAt: number;
  } | null>(null);
  const [comboProgress, setComboProgress] = useState(0);

  useEffect(() => {
    if (!giftCombo) {
      setComboProgress(0);
      return;
    }
    const durationMs = 5000;
    const tick = () => {
      const rem = giftCombo.expiresAt - Date.now();
      if (rem <= 0) {
        setGiftCombo(null);
        setComboProgress(0);
      } else {
        setComboProgress(Math.min(1, Math.max(0, rem / durationMs)));
      }
    };
    tick();
    const id = window.setInterval(tick, 60);
    return () => window.clearInterval(id);
  }, [giftCombo]);

  const [speakingUsers, setSpeakingUsers] = useState<Record<string, boolean>>({});
  const [chatText, setChatText] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [seatReactions, setSeatReactions] = useState<Record<string, { emoji: string; ts: number }>>({});
  const seatReactionTimersRef = useRef<Record<string, number>>({});
  const triggerSeatReaction = (userId: string, emoji: string) => {
    if (!userId || !emoji) return;
    setSeatReactions((prev) => ({ ...prev, [userId]: { emoji, ts: Date.now() } }));
    const existingTimer = seatReactionTimersRef.current[userId];
    if (existingTimer) window.clearTimeout(existingTimer);
    seatReactionTimersRef.current[userId] = window.setTimeout(() => {
      setSeatReactions((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      delete seatReactionTimersRef.current[userId];
    }, 3200);
  };
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Password gate
  const [passwordUnlocked, setPasswordUnlocked] = useState(false);
  const [roomPasswordInput, setRoomPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Mic / Audio & Voice FX state
  const [micEnabled, setMicEnabled] = useState(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const [fxModalOpen, setFxModalOpen] = useState(false);
  const [activeLuckyBag, setActiveLuckyBag] = useState<import('../types').LuckyBagState | null>(null);
  const [luckyBagModalOpen, setLuckyBagModalOpen] = useState(false);
  const [luckyBagModalMode, setLuckyBagModalMode] = useState<'send' | 'open'>('send');
  const [luckyBagTickMs, setLuckyBagTickMs] = useState(() => Date.now());
  const [claimingLuckyBag, setClaimingLuckyBag] = useState(false);
  const [luckyBagWinCard, setLuckyBagWinCard] = useState<{ coinsWon: number; senderName: string } | null>(null);
  const [monitorEnabled, setMonitorEnabled] = useState(false);
  const [fxBands, setFxBands] = useState<number[]>(() => new Array(12).fill(0));
  const [localAudioLevel, setLocalAudioLevel] = useState(0);
  const [remotePartyBands, setRemotePartyBands] = useState<number[]>(() => new Array(12).fill(0));
  const [partyHoldActive, setPartyHoldActive] = useState(false);
  const [partyMode, setPartyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('malik_party_mode_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [userFxMap, setUserFxMap] = useState<Record<string, string>>({});
  const [fxSettings, setFxSettings] = useState<VoiceFxSettings>(() => {
    try {
      const saved = localStorage.getItem('malik_voice_fx_v1');
      if (saved) return JSON.parse(saved) as VoiceFxSettings;
    } catch {
      // ignore
    }
    return {
      id: 'normal',
      pitch: 0,
      robotMix: 0,
      reverbMix: 0.04,
      freqShift: 0,
    };
  });
  const fxSettingsRef = useRef(fxSettings);
  const monitorRef = useRef(monitorEnabled);
  useEffect(() => {
    fxSettingsRef.current = fxSettings;
  }, [fxSettings]);
  useEffect(() => {
    monitorRef.current = monitorEnabled;
  }, [monitorEnabled]);

  // Modals / Drawers
  const [inspectedUser, setInspectedUser] = useState<{
    id: string;
    username: string;
    uniqueUid: string;
    avatarUrl: string;
    svipLevel: number;
    vipLevel?: number;
    userLevel: number;
    equippedFrame?: string;
    selectedFrameId?: string;
    frameEquipped?: boolean;
    nameColor?: string;
    gender?: string;
    age?: number;
    bio?: string;
    familyName?: string;
    superAdminBadge?: boolean;
    coinSellerBadge?: boolean;
    officialBadgeActive?: boolean;
    csBadgeActive?: boolean;
    guideBadgeActive?: boolean;
    followersCount?: number;
    followingCount?: number;
    visitorsCount?: number;
    medals?: MedalItem[];
    showcase?: UserProfileShowcase;
  } | null>(null);
  const [inspectedFollowState, setInspectedFollowState] = useState<{
    isFollowing: boolean;
    followersCount?: number;
    loading: boolean;
  }>({ isFollowing: false, loading: false });
  const [chatBannedIds, setChatBannedIds] = useState<Record<string, boolean>>({});
  const [bondInviteModal, setBondInviteModal] = useState<{
    open: boolean;
    type: 'cp' | 'friend';
    target: BondCandidate | null;
  }>({ open: false, type: 'cp', target: null });
  const [emptySeatAction, setEmptySeatAction] = useState<RoomSeat | null>(null);
  const [giftDrawerOpen, setGiftDrawerOpen] = useState(false);
  const [giftTargetId, setGiftTargetId] = useState<string>('');
  const [pkSide, setPkSide] = useState<'A' | 'B'>('A');
  const [activeAnimation, setActiveAnimation] = useState<ActiveGiftAnimation | null>(null);
  const [customGiftModalOpen, setCustomGiftModalOpen] = useState(false);
  const [customGiftName, setCustomGiftName] = useState('');
  const [customGiftType, setCustomGiftType] = useState<'image' | 'video'>('image');
  const [customGiftDataUrl, setCustomGiftDataUrl] = useState('');
  const [customGiftDuration, setCustomGiftDuration] = useState<number>(0);
  const [customGiftSendPrice, setCustomGiftSendPrice] = useState<number>(500_000);
  const [creatingCustomGift, setCreatingCustomGift] = useState(false);
  const [customGiftConfig, setCustomGiftConfig] = useState<CustomGiftConfig>({
    creationCostCoins: 30_000_000,
    activeDurationDays: 60,
    rechargePrivilegeDays: 30,
  });
  const [myTargetModalOpen, setMyTargetModalOpen] = useState(false);
  const [vipEntriesCatalog, setVipEntriesCatalog] = useState<VipEntryConfig[]>([]);
  const [activeVipEntry, setActiveVipEntry] = useState<RoomEntryEvent | null>(null);
  const vipEntryQueueRef = useRef<RoomEntryEvent[]>([]);
  const seenEntryIdsRef = useRef<Set<string>>(new Set());
  const [svipEntryBanner, setSvipEntryBanner] = useState<{
    id: string;
    username: string;
    avatarUrl: string;
    svipLevel: number;
    nameColor?: string;
    equippedFrame?: string;
    equippedVehicle?: string;
  } | null>(null);
  const [levelUpBanner, setLevelUpBanner] = useState<{
    previousLevel: number;
    newLevel: number;
    expEarned: number;
  } | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [manageTab, setManageTab] = useState<RoomAdminTab>('theme');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [gamesDrawerOpen, setGamesDrawerOpen] = useState(false);

  useEffect(() => {
    onGameOpenChange?.(gamesDrawerOpen);
    return () => {
      onGameOpenChange?.(false);
    };
  }, [gamesDrawerOpen, onGameOpenChange]);
  const [roomGameState, setRoomGameState] = useState<RoomGameState | null>(null);
  const [quickBetChip, setQuickBetChip] = useState<number>(50000);
  const [placingRoomBet, setPlacingRoomBet] = useState(false);
  const [exitSheetOpen, setExitSheetOpen] = useState(false);
  const [exitingRoom, setExitingRoom] = useState(false);
  const [ejectedInfo, setEjectedInfo] = useState<{ type: 'kick' | 'ban'; reason: string } | null>(null);
  const didAutoSeatRef = useRef(false);

  // Two-way WebRTC peer audio mesh + WebSocket PCM fallback refs
  const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  const iceServersRef = useRef<RTCIceServer[]>(DEFAULT_ICE_SERVERS);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteAudioMapRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const remoteAudioContainerRef = useRef<HTMLDivElement | null>(null);
  const pendingIceCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const makingOfferMapRef = useRef<Map<string, boolean>>(new Map());
  const micAttemptIdRef = useRef(0);
  const unmuteIntentUntilRef = useRef(0);
  const lastAutoMicRetryAtRef = useRef(0);
  const roomRef = useRef<RoomDetail | null>(null);
  const mySeatRef = useRef<RoomSeat | null>(null);
  const visitorsRef = useRef<RoomParticipant[]>([]);
  const speakerMutedRef = useRef(speakerMuted);
  const micEnabledRef = useRef(micEnabled);
  const smoothPlayerRef = useRef<SmoothVoicePlayer | null>(null);
  const smoothCapturerRef = useRef<SmoothVoiceCapturer | null>(null);
  const rtcHealthySinceRef = useRef<Map<string, number>>(new Map());
  const wsCaptureLevelRef = useRef(0);
  const fxModalOpenRef = useRef(false);
  const partyModeRef = useRef(false);
  const [audioUnlockNeeded, setAudioUnlockNeeded] = useState(false);
  const [micPermissionStatus, setMicPermissionStatus] = useState<
    'prompt' | 'granted' | 'denied' | 'insecure' | 'unsupported'
  >('prompt');
  const [micErrorMessage, setMicErrorMessage] = useState<string>('');
  const micPermissionStatusRef = useRef<'prompt' | 'granted' | 'denied' | 'insecure' | 'unsupported'>('prompt');
  const userActivatedMicRef = useRef(false);
  const setMicStatus = (next: 'prompt' | 'granted' | 'denied' | 'insecure' | 'unsupported') => {
    micPermissionStatusRef.current = next;
    setMicPermissionStatus(next);
  };

  const giftVideoRef = useRef<HTMLVideoElement | null>(null);
  const [videoSoundBlocked, setVideoSoundBlocked] = useState(false);
  const videoGiftQueueRef = useRef<ActiveGiftAnimation[]>([]);
  const activeAnimationTimerRef = useRef<number | null>(null);
  const canControlMusicRef = useRef<boolean>(false);

  const scheduleAnimationWatchdog = useCallback((anim: ActiveGiftAnimation) => {
    if (activeAnimationTimerRef.current) {
      window.clearTimeout(activeAnimationTimerRef.current);
      activeAnimationTimerRef.current = null;
    }
    const isVideo = Boolean(anim.gift?.video_url);
    // Video gifts complete naturally on `onEnded`; generous 28s safety watchdog only guards against stalled loads
    const timeoutMs = isVideo ? 28000 : 6000;
    activeAnimationTimerRef.current = window.setTimeout(() => {
      activeAnimationTimerRef.current = null;
      setActiveAnimation((curr) => {
        if (!curr || curr.id !== anim.id) return curr;
        const nextQueued = videoGiftQueueRef.current.shift() || null;
        if (nextQueued) {
          scheduleAnimationWatchdog(nextQueued);
        }
        return nextQueued;
      });
    }, timeoutMs);
  }, []);

  const advanceActiveAnimation = useCallback(
    (expectedId?: string) => {
      stopVideoGiftRealAudio();
      setActiveAnimation((curr) => {
        if (expectedId && curr && curr.id !== expectedId) return curr;
        if (activeAnimationTimerRef.current) {
          window.clearTimeout(activeAnimationTimerRef.current);
          activeAnimationTimerRef.current = null;
        }
        const nextQueued = videoGiftQueueRef.current.shift() || null;
        if (nextQueued) {
          scheduleAnimationWatchdog(nextQueued);
        }
        return nextQueued;
      });
    },
    [scheduleAnimationWatchdog]
  );

  useEffect(() => {
    return () => {
      stopVideoGiftRealAudio();
      if (activeAnimationTimerRef.current) {
        window.clearTimeout(activeAnimationTimerRef.current);
        activeAnimationTimerRef.current = null;
      }
      videoGiftQueueRef.current = [];
    };
  }, []);

  // Unlock shared Web Audio context on any room interaction so gift sounds never get muted after async sends
  useEffect(() => {
    const handleUnlock = () => {
      unlockArcadeAudio();
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('touchstart', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('touchstart', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  useEffect(() => {
    roomRef.current = room;
    mySeatRef.current = room?.seats.find((s) => s.userId === currentUser.id) || null;
  }, [room, currentUser.id]);
  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    remoteAudioMapRef.current.forEach((audioEl) => {
      audioEl.muted = speakerMuted;
    });
    smoothPlayerRef.current?.setMuted(speakerMuted);
    if (speakerMuted) {
      stopVideoGiftRealAudio();
    }
    if (giftVideoRef.current && !videoSoundBlocked) {
      giftVideoRef.current.muted = true;
      giftVideoRef.current.volume = 0.24;
    }
  }, [speakerMuted, videoSoundBlocked]);
  useEffect(() => {
    micEnabledRef.current = micEnabled;
  }, [micEnabled]);
  useEffect(() => {
    fxModalOpenRef.current = fxModalOpen;
  }, [fxModalOpen]);
  useEffect(() => {
    partyModeRef.current = partyMode;
  }, [partyMode]);

  useEffect(() => {
    if (!activeAnimation?.gift?.video_url) {
      setVideoSoundBlocked(false);
      stopVideoGiftRealAudio();
      return;
    }
    setVideoSoundBlocked(false);
    // TransparentVideoGift manages its own HD GPU playback + real broadcast-normalized Web Audio!
    // Only manage hidden audio-only <video> when games drawer is open.
    if (!gamesDrawerOpen) {
      return;
    }
    if (!speakerMutedRef.current) {
      void playVideoGiftRealAudio(activeAnimation.gift.video_url, true, {
        giftId: activeAnimation.gift.id,
        giftName: activeAnimation.gift.name,
        coinPrice: activeAnimation.gift.coin_price,
        volume: 0.32,
      });
    }
  }, [
    activeAnimation?.id,
    activeAnimation?.gift?.id,
    activeAnimation?.gift?.name,
    activeAnimation?.gift?.coin_price,
    activeAnimation?.gift?.video_url,
    gamesDrawerOpen,
  ]);

  const vipEntriesCatalogRef = useRef<VipEntryConfig[]>([]);
  useEffect(() => {
    vipEntriesCatalogRef.current = vipEntriesCatalog;
  }, [vipEntriesCatalog]);

  const handleVipEntryComplete = useCallback((finishedId: string) => {
    setActiveVipEntry((curr) => {
      if (curr && curr.id !== finishedId) return curr;
      return vipEntryQueueRef.current.shift() || null;
    });
  }, []);

  // 100 Energy Rocket Launch & Reward Overlay State
  const [activeRocketLaunch, setActiveRocketLaunch] = useState<RoomRocketLaunchEvent | null>(null);
  const rocketLaunchQueueRef = useRef<RoomRocketLaunchEvent[]>([]);
  const seenRocketLaunchIdsRef = useRef<Set<string>>(new Set());
  const [rocketModalOpen, setRocketModalOpen] = useState(false);
  const [rocketStatusData, setRocketStatusData] = useState<RoomRocketStatusResponse | null>(null);
  const [loadingRocketStatus, setLoadingRocketStatus] = useState(false);
  const [rocketRulesOpen, setRocketRulesOpen] = useState(false);
  const [launchingManualRocket, setLaunchingManualRocket] = useState(false);
  const [rocketSelectedTier, setRocketSelectedTier] = useState<number | null>(null);
  const [rocketRewardTab, setRocketRewardTab] = useState<'top1' | 'top2' | 'top3' | 'inRoom'>('top1');
  const [rocketClockTick, setRocketClockTick] = useState(0);
  const rocketRecordsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!rocketModalOpen) return;
    const id = window.setInterval(() => setRocketClockTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [rocketModalOpen]);

  const enqueueRocketLaunchEvent = useCallback((ev: RoomRocketLaunchEvent | null | undefined) => {
    if (!ev || !ev.id) return;
    if (!getRoomEffectPrefs().rocketEffect) return;
    if (seenRocketLaunchIdsRef.current.has(ev.id)) return;
    seenRocketLaunchIdsRef.current.add(ev.id);
    if (seenRocketLaunchIdsRef.current.size > 100) {
      const oldest = Array.from(seenRocketLaunchIdsRef.current).slice(0, 50);
      oldest.forEach((id) => seenRocketLaunchIdsRef.current.delete(id));
    }
    setRocketModalOpen(false);
    setActiveRocketLaunch((curr) => {
      if (!curr) return ev;
      rocketLaunchQueueRef.current.push(ev);
      return curr;
    });
  }, []);

  const handleRocketLaunchComplete = useCallback((finishedId: string) => {
    setActiveRocketLaunch((curr) => {
      if (curr && curr.id !== finishedId) return curr;
      return rocketLaunchQueueRef.current.shift() || null;
    });
  }, []);

  // Contribution Sheet
  const [contribOpen, setContribOpen] = useState(false);
  const [contribPeriod, setContribPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [contributors, setContributors] = useState<
    {
      id: string;
      unique_uid: string;
      username: string;
      avatar_url: string;
      vip_level: number;
      svip_level: number;
      user_level: number;
      total_coins: number;
    }[]
  >([]);

  // Real-time Room Visitors Sheet
  const [visitorsOpen, setVisitorsOpen] = useState(false);
  const [visitors, setVisitors] = useState<RoomParticipant[]>([]);
  const [visitorsFilter, setVisitorsFilter] = useState<'all' | 'seated' | 'listeners'>('all');
  const [visitorSearch, setVisitorSearch] = useState('');
  const [loadingVisitors, setLoadingVisitors] = useState(false);
  const [togglingStealth, setTogglingStealth] = useState(false);

  const handleToggleStealthVisitor = async () => {
    if (currentUser.svipLevel < 6) {
      showToast('Hide ID in Online Visitors is exclusive to SVIP 6 & 7.');
      return;
    }
    setTogglingStealth(true);
    try {
      const next = !currentUser.hideOnlineVisitor;
      const res = await api.setStealthVisitor(next);
      onUpdateUser(res.user);
      const vRes = await api.getRoomVisitors(roomId);
      setVisitors(vRes.visitors || []);
      setRoom((prev) => (prev ? { ...prev, listenerCount: vRes.listenerCount } : prev));
      showToast(
        next
          ? 'Stealth ON: Your ID is now hidden from Room Online Visitors.'
          : 'Stealth OFF: Your ID is now visible in Room Online Visitors.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update stealth visitor mode');
    } finally {
      setTogglingStealth(false);
    }
  };
  useEffect(() => {
    visitorsRef.current = visitors;
  }, [visitors]);

  // Coins Jar Modal
  const [coinsJarOpen, setCoinsJarOpen] = useState(false);
  const [coinsJarData, setCoinsJarData] = useState<{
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
  } | null>(null);

  // Share Sheet & Invite Users
  const [shareOpen, setShareOpen] = useState(false);
  const [inviteUsersOpen, setInviteUsersOpen] = useState(false);
  const [friendInviteOpen, setFriendInviteOpen] = useState(false);
  const [inviteCandidates, setInviteCandidates] = useState<CompactUser[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  // PK Countdown
  const [pkModalOpen, setPkModalOpen] = useState(false);
  const [pkOpponent, setPkOpponent] = useState('Royal Challengers');
  const [pkSecondsLeft, setPkSecondsLeft] = useState(0);

  // Clean Chat & Synchronized Room-Wide Music Player
  const chatClearedAtRef = useRef<number>(0);
  const clearedMessageIdsRef = useRef<Set<string>>(new Set());
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const roomMusicAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicUrlRef = useRef<string | null>(null);
  const musicVolumeRef = useRef<number>(0.75);
  const activeRoomMusicRef = useRef<{
    roomId: string;
    trackId: string;
    trackName: string;
    audioUrl: string;
    isPlaying: boolean;
    positionSec: number;
    receivedAtMs: number;
    djUserId: string;
    djUsername: string;
  } | null>(null);
  const [musicTrackName, setMusicTrackName] = useState<string>('');
  const [musicDjName, setMusicDjName] = useState<string>('');
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicUploading, setMusicUploading] = useState(false);
  const [musicAutoplayBlocked, setMusicAutoplayBlocked] = useState(false);
  const [musicVolume, setMusicVolume] = useState<number>(0.75);

  useEffect(() => {
    musicVolumeRef.current = musicVolume;
    if (roomMusicAudioRef.current) {
      roomMusicAudioRef.current.volume = speakerMuted ? 0 : Math.max(0, Math.min(1, musicVolume));
    }
  }, [musicVolume, speakerMuted]);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((curr) => (curr === msg ? '' : curr)), 3200);
  };

  const handleCleanChat = () => {
    chatClearedAtRef.current = Date.now();
    sessionMessagesRef.current.forEach((m) => {
      if (m.id) clearedMessageIdsRef.current.add(m.id);
    });
    sessionMessagesRef.current = [];
    setRoomState((prev) => (prev ? { ...prev, messages: [] } : prev));
    showToast('Room chat cleaned!');
  };

  const applyRemoteRoomMusic = (incoming: {
    roomId?: string;
    stopped?: boolean;
    trackId?: string;
    trackName?: string;
    audioUrl?: string;
    isPlaying?: boolean;
    positionSec?: number;
    updatedAtMs?: number;
    serverNowMs?: number;
    djUserId?: string;
    djUsername?: string;
  } | null) => {
    const audio = roomMusicAudioRef.current;
    if (!incoming || incoming.stopped || !incoming.audioUrl) {
      activeRoomMusicRef.current = null;
      musicUrlRef.current = null;
      setMusicTrackName('');
      setMusicDjName('');
      setMusicPlaying(false);
      setMusicAutoplayBlocked(false);
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      return;
    }

    const nowMs = Date.now();
    const serverClockMs = Number(incoming.serverNowMs || incoming.updatedAtMs || nowMs);
    const updatedAtMs = Number(incoming.updatedAtMs || serverClockMs);
    const extraElapsedSec = incoming.isPlaying ? Math.max(0, (serverClockMs - updatedAtMs) / 1000) : 0;
    const basePositionSec = Math.max(0, Number(incoming.positionSec || 0) + extraElapsedSec);

    const nextState = {
      roomId: String(incoming.roomId || roomId),
      trackId: String(incoming.trackId || incoming.audioUrl),
      trackName: String(incoming.trackName || 'Room Music'),
      audioUrl: String(incoming.audioUrl),
      isPlaying: Boolean(incoming.isPlaying),
      positionSec: basePositionSec,
      receivedAtMs: nowMs,
      djUserId: String(incoming.djUserId || ''),
      djUsername: String(incoming.djUsername || ''),
    };
    activeRoomMusicRef.current = nextState;
    setMusicTrackName(nextState.trackName);
    setMusicDjName(nextState.djUsername);
    setMusicPlaying(nextState.isPlaying);

    if (!audio) return;
    const isNewSource = musicUrlRef.current !== nextState.audioUrl;
    if (isNewSource) {
      musicUrlRef.current = nextState.audioUrl;
      audio.src = nextState.audioUrl;
      audio.loop = true;
      audio.preload = 'auto';
      audio.load();
    }
    audio.volume = speakerMutedRef.current ? 0 : Math.max(0, Math.min(1, musicVolumeRef.current));

    const syncSeekAndPlay = () => {
      const latest = activeRoomMusicRef.current;
      if (!latest || latest.audioUrl !== nextState.audioUrl) return;
      const liveElapsed = latest.isPlaying ? Math.max(0, (Date.now() - latest.receivedAtMs) / 1000) : 0;
      let targetTime = latest.positionSec + liveElapsed;
      if (Number.isFinite(audio.duration) && audio.duration > 0.5) {
        targetTime = targetTime % audio.duration;
      }
      if (Number.isFinite(targetTime) && Math.abs((audio.currentTime || 0) - targetTime) > 1.2) {
        try {
          audio.currentTime = targetTime;
        } catch {
          // seek not ready yet
        }
      }
      audio.volume = speakerMutedRef.current ? 0 : Math.max(0, Math.min(1, musicVolumeRef.current));
      if (latest.isPlaying) {
        audio
          .play()
          .then(() => {
            setMusicPlaying(true);
            setMusicAutoplayBlocked(false);
          })
          .catch(() => {
            setMusicAutoplayBlocked(true);
          });
      } else {
        audio.pause();
        setMusicPlaying(false);
        setMusicAutoplayBlocked(false);
      }
    };

    if (audio.readyState >= 1 && !isNewSource) {
      syncSeekAndPlay();
    } else {
      audio.onloadedmetadata = () => {
        syncSeekAndPlay();
      };
      if (nextState.isPlaying) {
        audio
          .play()
          .then(() => {
            setMusicPlaying(true);
            setMusicAutoplayBlocked(false);
          })
          .catch(() => {
            setMusicAutoplayBlocked(true);
          });
      } else {
        audio.pause();
      }
    }
  };

  const handleMusicFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!canControlMusicRef.current) {
      showToast('Sirf Room Owner ya Room Admin music laga sakte hain! 🎵');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      showToast('Please select a song smaller than 20MB.');
      return;
    }
    const cleanName = file.name.replace(/\.[^.]+$/, '') || file.name;
    setMusicUploading(true);
    showToast(`Loading "${cleanName}" for everyone in room...`);
    try {
      const res = await api.uploadRoomMusic(roomId, file);
      applyRemoteRoomMusic(res.music);
      showToast(`🎵 Playing "${res.music.trackName}" live for everyone in room!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to play selected song in room.');
    } finally {
      setMusicUploading(false);
    }
  };

  const handleToggleMusicPlayback = () => {
    const audio = roomMusicAudioRef.current;
    const current = activeRoomMusicRef.current;
    if (!audio || !current || !musicTrackName) {
      if (!canControlMusicRef.current) {
        showToast('Sirf Room Owner ya Room Admin music laga sakte hain! 🎵');
        return;
      }
      musicInputRef.current?.click();
      return;
    }
    // If browser blocked autoplay for ANY listener while song is live, one tap unlocks clear audio immediately
    if (musicAutoplayBlocked && current.isPlaying) {
      audio.volume = speakerMutedRef.current ? 0 : Math.max(0, Math.min(1, musicVolumeRef.current));
      const elapsed = Math.max(0, (Date.now() - current.receivedAtMs) / 1000);
      let target = current.positionSec + elapsed;
      if (Number.isFinite(audio.duration) && audio.duration > 0.5) {
        target = target % audio.duration;
      }
      try {
        audio.currentTime = target;
      } catch {
        // ignore
      }
      audio
        .play()
        .then(() => {
          setMusicAutoplayBlocked(false);
          setMusicPlaying(true);
        })
        .catch(() => showToast('Tap Play again to allow room music audio.'));
      return;
    }

    if (!canControlMusicRef.current) {
      // Non-admin listener: ensure local audio is playing if live, never broadcast pause/play to room
      if (current.isPlaying && audio.paused) {
        audio.volume = speakerMutedRef.current ? 0 : Math.max(0, Math.min(1, musicVolumeRef.current));
        audio
          .play()
          .then(() => {
            setMusicAutoplayBlocked(false);
            setMusicPlaying(true);
          })
          .catch(() => showToast('Tap again to hear room music.'));
      } else {
        showToast('🎵 Room music Owner/Admin control mein hai — aap apna volume adjust kar sakte hain.');
      }
      return;
    }

    const pos = Number.isFinite(audio.currentTime) ? Number(audio.currentTime.toFixed(3)) : current.positionSec;
    if (musicPlaying) {
      audio.pause();
      setMusicPlaying(false);
      wsClient.send('room:music_control', { roomId, action: 'pause', positionSec: pos });
    } else {
      audio.volume = speakerMutedRef.current ? 0 : Math.max(0, Math.min(1, musicVolumeRef.current));
      audio
        .play()
        .then(() => {
          setMusicPlaying(true);
          setMusicAutoplayBlocked(false);
          wsClient.send('room:music_control', { roomId, action: 'play', positionSec: pos });
        })
        .catch(() => showToast('Tap Play again to allow audio playback.'));
    }
  };

  const handleClearMusicTrack = () => {
    if (!canControlMusicRef.current) {
      showToast('Sirf Room Owner ya Room Admin music band kar sakte hain.');
      return;
    }
    wsClient.send('room:music_control', { roomId, action: 'stop' });
    applyRemoteRoomMusic(null);
  };

  useEffect(() => {
    didAutoSeatRef.current = false;
    setEjectedInfo(null);
    chatClearedAtRef.current = Date.now();
    clearedMessageIdsRef.current.clear();
    sessionMessagesRef.current = [];
    let active = true;
    api
      .getRoom(roomId)
      .then((res) => {
        if (!active) return;
        setRoom(res.room);
        if (Array.isArray(res.room.visitors)) {
          setVisitors(res.room.visitors);
        }
        if (res.music) {
          applyRemoteRoomMusic(res.music);
        } else {
          applyRemoteRoomMusic(null);
        }
        setGiftTargetId(res.room.ownerId);
        const isPriv =
          res.room.ownerId === currentUser.id ||
          currentUser.role === 'admin' ||
          res.room.roles.some((r) => r.userId === currentUser.id);
        if (!res.room.hasPassword || isPriv) {
          setPasswordUnlocked(true);
        }
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Unable to load room'));

    api
      .getRtcConfig()
      .then((cfg) => {
        if (!active) return;
        if (Array.isArray(cfg?.iceServers) && cfg.iceServers.length > 0) {
          iceServersRef.current = cfg.iceServers;
        }
      })
      .catch(() => {});

    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname === '[::1]');
    const isSecure =
      typeof window !== 'undefined' &&
      (window.isSecureContext || window.location.protocol === 'https:' || isLocalHost);

    if (!isSecure) {
      setMicStatus('insecure');
      setMicErrorMessage('Microphone requires a secure HTTPS connection. Please open this app over https://.');
    } else if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicStatus('unsupported');
      setMicErrorMessage(
        'Microphone API unavailable in this WebView/browser. Open in Google Chrome or an Android APK with WebView microphone permission support.'
      );
    } else if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((permStatus) => {
          if (!active) return;
          const mapState = (s: PermissionState) =>
            s === 'granted' ? 'granted' : s === 'denied' ? 'denied' : 'prompt';
          setMicStatus(mapState(permStatus.state));
          permStatus.onchange = () => {
            if (!active) return;
            const mapped = mapState(permStatus.state);
            setMicStatus(mapped);
            if (mapped === 'granted') {
              setMicErrorMessage('');
            }
          };
        })
        .catch(() => {
          // Android WebView often does not support navigator.permissions.query({ name: 'microphone' }) — keep 'prompt'
        });
    }

    api
      .getGifts()
      .then((res) => {
        if (!active) return;
        setGifts(res.gifts);
        if (res.customGiftConfig) setCustomGiftConfig(res.customGiftConfig);
        if (res.gifts.length > 0) setSelectedGift(res.gifts[0]);
      })
      .catch(() => {});

    api
      .getVipEntries()
      .then((res) => {
        if (!active) return;
        setVipEntriesCatalog(res.entries || []);
      })
      .catch(() => {});

    wsClient.connect();
    wsClient.send('room:join', { roomId, isReconnect: false });
    // Immediately attempt audio unlock on room entry (entering a room is a user tap gesture)
    unlockRoomAudio();

    const offWsOpen = wsClient.on('ws:open', (payload) => {
      const p = payload as { reconnected?: boolean } | undefined;
      wsClient.send('room:join', { roomId, isReconnect: Boolean(p?.reconnected) });
      // Re-negotiate any broken WebRTC connections (e.g. WiFi <-> 4G/5G handoff)
      Array.from(peerConnectionsRef.current.entries()).forEach(([peerId, pc]) => {
        if (
          pc.connectionState === 'failed' ||
          pc.connectionState === 'disconnected' ||
          pc.connectionState === 'closed'
        ) {
          closePeerConnection(peerId);
        }
      });
      if (micEnabledRef.current) {
        window.setTimeout(() => {
          if (active && micEnabledRef.current) {
            void connectAudioToAllRoomPeers();
          }
        }, 350);
      }
    });

    const offState = wsClient.on('room:state', (payload) => {
      const next = payload as RoomDetail;
      if (next.id === roomId) {
        setRoom(next);
        if (Array.isArray(next.visitors)) {
          setVisitors(next.visitors);
        }
        const myNextSeat = next.seats.find((s) => s.userId === currentUser.id) || null;
        if (Date.now() > unmuteIntentUntilRef.current) {
          if (!myNextSeat && micEnabledRef.current) {
            stopMicrophone();
          } else if (myNextSeat && myNextSeat.isMuted && micEnabledRef.current) {
            stopMicrophone();
          }
        }
      }
    });

    const offPresence = wsClient.on('room:presence', (payload) => {
      const p = payload as { roomId: string; listenerCount: number; visitors?: RoomParticipant[] };
      if (p.roomId === roomId) {
        setRoom((prev) => (prev ? { ...prev, listenerCount: p.listenerCount } : prev));
        if (Array.isArray(p.visitors)) {
          setVisitors(p.visitors);
        }
      }
    });

    const offChat = wsClient.on('room:chat', (payload) => {
      const msg = payload as RoomDetail['messages'][number];
      if (msg.roomId === roomId) {
        if (msg.id && clearedMessageIdsRef.current.has(msg.id)) return;
        const trimmedEmoji = (msg.message || '').trim();
        if (msg.userId && QUICK_EMOJIS.includes(trimmedEmoji)) {
          triggerSeatReaction(msg.userId, trimmedEmoji);
        }
        if (!sessionMessagesRef.current.some((m) => m.id === msg.id)) {
          sessionMessagesRef.current = [...sessionMessagesRef.current.slice(-119), msg];
        }
        setRoomState((prev) => (prev ? { ...prev, messages: sessionMessagesRef.current } : prev));
      }
    });

    api
      .getRoomGameState(roomId)
      .then((res) => {
        if (active) setRoomGameState(res.gameState);
      })
      .catch(() => {});

    const offGameState = wsClient.on('room:game_state', (payload) => {
      const st = payload as RoomGameState;
      if (st.roomId === roomId) {
        setRoomGameState(st);
      }
    });

    const offGameDisabled = wsClient.on('room:game_disabled', (payload) => {
      const p = payload as { roomId: string };
      if (p.roomId === roomId) {
        setRoomGameState(null);
      }
    });

    api
      .getRoomLuckyBag(roomId)
      .then((res) => {
        if (active) setActiveLuckyBag(res.activeBag || null);
      })
      .catch(() => {});

    const offLuckyBag = wsClient.on('room:lucky_bag', (payload) => {
      const p = payload as { roomId?: string; activeBag?: import('../types').LuckyBagState | null };
      if (p && p.roomId === roomId) {
        setActiveLuckyBag(p.activeBag || null);
      }
    });

    const offGift = wsClient.on('room:gift', (payload) => {
      const g = payload as {
        id: string;
        roomId: string;
        senderName: string;
        senderAvatar?: string;
        senderSvipLevel?: number;
        senderEquippedFrame?: string;
        senderFrameEquipped?: boolean;
        receiverName: string;
        receiverAvatar?: string;
        receiverSvipLevel?: number;
        receiverEquippedFrame?: string;
        receiverFrameEquipped?: boolean;
        quantity?: number;
        comboCount?: number;
        allMics?: boolean;
        recipientCount?: number;
        gift: GiftItem;
        isLucky?: boolean;
        luckyMultiplier?: number;
        luckyBackupCoins?: number;
      };
      if (g.roomId === roomId) {
        if (!getRoomEffectPrefs().giftEffect) return;
        const qty = g.quantity || 1;
        const isVideoGift = Boolean(g.gift?.video_url);
        if (!speakerMutedRef.current && !isVideoGift) {
          playGiftSignatureSound(
            g.gift?.id || 'gift',
            g.gift?.name || 'Gift',
            Number(g.gift?.coin_price || 1000),
            true
          );
        }
        const nextAnim: ActiveGiftAnimation = {
          id: g.id,
          senderName: g.senderName,
          senderAvatar: g.senderAvatar,
          senderSvipLevel: g.senderSvipLevel,
          senderEquippedFrame: g.senderEquippedFrame,
          senderFrameEquipped: g.senderFrameEquipped,
          receiverName: g.receiverName,
          receiverAvatar: g.receiverAvatar,
          receiverSvipLevel: g.receiverSvipLevel,
          receiverEquippedFrame: g.receiverEquippedFrame,
          receiverFrameEquipped: g.receiverFrameEquipped,
          quantity: qty,
          comboCount: g.comboCount,
          allMics: g.allMics,
          recipientCount: g.recipientCount,
          isLucky: g.isLucky,
          luckyMultiplier: g.luckyMultiplier,
          luckyBackupCoins: g.luckyBackupCoins,
          gift: g.gift,
        };

        setActiveAnimation((curr) => {
          // Never cut off a currently playing video gift — queue incoming video gifts smoothly!
          if (curr?.gift?.video_url) {
            if (isVideoGift && videoGiftQueueRef.current.length < 10) {
              videoGiftQueueRef.current.push(nextAnim);
            }
            return curr;
          }
          scheduleAnimationWatchdog(nextAnim);
          return nextAnim;
        });
      }
    });

    const offSpeak = wsClient.on('voice:speaking', (payload) => {
      const s = payload as { userId: string; speaking: boolean };
      setSpeakingUsers((prev) => ({ ...prev, [s.userId]: s.speaking }));
    });

    const offFx = wsClient.on('voice:fx', (payload) => {
      const f = payload as { userId: string; fxId: string };
      setUserFxMap((prev) => ({ ...prev, [f.userId]: f.fxId }));
    });

    const offVipUpdated = wsClient.on('vip_entries:updated', (payload) => {
      const data = payload as { entries?: VipEntryConfig[] };
      if (Array.isArray(data?.entries)) {
        setVipEntriesCatalog(data.entries);
      }
    });

    const offEntry = wsClient.on('room:entry', (payload) => {
      const p = payload as RoomEntryEvent;
      if (!p || p.roomId !== roomId || !p.id) return;
      if (seenEntryIdsRef.current.has(p.id)) return;
      seenEntryIdsRef.current.add(p.id);
      // Also prevent playing self-entry more than once during the same room mount
      const visitKey = `visit:${roomId}:${p.userId}`;
      if (p.userId === currentUser.id && seenEntryIdsRef.current.has(visitKey)) return;
      if (p.userId === currentUser.id) seenEntryIdsRef.current.add(visitKey);
      if (seenEntryIdsRef.current.size > 150) {
        const oldest = Array.from(seenEntryIdsRef.current).slice(0, 75);
        oldest.forEach((id) => seenEntryIdsRef.current.delete(id));
      }

      const isSelf = p.userId === currentUser.id;
      const showOthers = currentUser.entryShowOthers !== false;
      if (!isSelf && !showOthers) return;

      const fxPrefs = getRoomEffectPrefs();
      if (!fxPrefs.roomEntryEffects) return;
      if (p.equippedVehicle && !fxPrefs.vehicleEffect) return;

      const effLevel = Math.max(0, Math.trunc(p.vipLevel || p.svipLevel || 0));
      const matchedCfg = p.entryConfig || vipEntriesCatalogRef.current.find((e) => e.vipLevel === effLevel);
      const cinematicEnabled = Boolean(matchedCfg?.videoUrl)
        ? matchedCfg.enabled
        : effLevel >= 1 && (matchedCfg ? matchedCfg.enabled : true);

      if (cinematicEnabled) {
        setActiveVipEntry((curr) => {
          if (!curr) return p;
          vipEntryQueueRef.current.push(p);
          return curr;
        });
      } else if (p.equippedVehicle || p.equippedFrame) {
        setSvipEntryBanner({
          id: p.id,
          username: p.username,
          avatarUrl: p.avatarUrl,
          svipLevel: p.svipLevel,
          nameColor: p.nameColor,
          equippedFrame: p.equippedFrame,
          equippedVehicle: p.equippedVehicle,
        });
        window.setTimeout(() => {
          setSvipEntryBanner((curr) => (curr?.id === p.id ? null : curr));
        }, 4100);
      }
    });

    const offEjected = wsClient.on('room:ejected', (payload) => {
      const p = payload as { roomId: string; type: 'kick' | 'ban'; reason: string };
      if (p.roomId === roomId) {
        stopMicrophone();
        setEjectedInfo({ type: p.type, reason: p.reason });
      }
    });

    const offMutedNotice = wsClient.on('room:muted_notice', (payload) => {
      const p = payload as { roomId: string; isMuted: boolean; removedFromSeat?: boolean };
      if (p.roomId === roomId) {
        if (p.removedFromSeat) {
          stopMicrophone();
          showToast('You were removed from the mic seat by Host/Moderator.');
        } else if (p.isMuted) {
          stopMicrophone();
          showToast('Your microphone was muted by Host/Moderator.');
        } else {
          showToast('Host unmuted your microphone.');
          void startMicrophone(true);
        }
      }
    });

    const offWebRtcSignal = wsClient.on('webrtc:signal', (payload) => {
      const data = payload as {
        fromUserId: string;
        roomId?: string;
        signal?: {
          type?: 'offer' | 'answer' | 'ice';
          sdp?: RTCSessionDescriptionInit;
          candidate?: RTCIceCandidateInit;
        };
      };
      if (!data.fromUserId || (data.roomId && data.roomId !== roomId) || !data.signal) return;
      void handleIncomingWebRtcSignal(data.fromUserId, data.signal);
    });

    const offVoiceAudio = wsClient.on('voice:audio', (payload) => {
      const chunk = payload as { fromUserId: string; roomId?: string; sr?: number; codec?: VoiceCodec; pcm?: string };
      if (!chunk.fromUserId || chunk.fromUserId === currentUser.id) return;
      if (chunk.roomId && chunk.roomId !== roomId) return;
      if (!chunk.pcm) return;
      playIncomingWsAudio(
        chunk.fromUserId,
        chunk.pcm,
        Number(chunk.sr || 16000),
        chunk.codec === 'adpcm' ? 'adpcm' : 'pcm'
      );
    });

    const offRocketLaunch = wsClient.on('room:rocket_launch', (payload) => {
      const ev = payload as RoomRocketLaunchEvent;
      if (!ev || ev.roomId !== roomId || !ev.id) return;
      enqueueRocketLaunchEvent(ev);
      api
        .getRoomRocketStatus(roomId)
        .then((status) => {
          if (active) setRocketStatusData(status);
        })
        .catch(() => {});
    });

    const offRocketConfigUpdated = wsClient.on('rocket:config_updated', (payload) => {
      const p = payload as { config?: import('../types').RocketAdminConfig } | undefined;
      if (p?.config) {
        setRoom((prev) => (prev ? { ...prev, rocketEnabled: p.config!.enabled } : prev));
      }
      api
        .getRoomRocketStatus(roomId)
        .then((status) => {
          if (active) setRocketStatusData(status);
        })
        .catch(() => {});
    });

    const offChatBan = wsClient.on('room:chat_ban', (payload) => {
      const p = payload as { roomId?: string; banned?: boolean };
      if (!p || p.roomId !== roomId) return;
      showToast(
        p.banned
          ? 'You have been banned from public chat in this room.'
          : 'Your public chat ban in this room was lifted.'
      );
    });

    const offMicInvite = wsClient.on('room:mic_invite', (payload) => {
      const p = payload as { roomId?: string; inviterName?: string };
      if (!p || p.roomId !== roomId) return;
      showToast(`${p.inviterName || 'Host'} invited you to take a mic seat!`);
    });

    const offRoomMusic = wsClient.on('room:music', (payload) => {
      const p = payload as {
        roomId?: string;
        stopped?: boolean;
        trackId?: string;
        trackName?: string;
        audioUrl?: string;
        isPlaying?: boolean;
        positionSec?: number;
        updatedAtMs?: number;
        serverNowMs?: number;
        djUserId?: string;
        djUsername?: string;
      };
      if (!p || (p.roomId && p.roomId !== roomId)) return;
      applyRemoteRoomMusic(p);
    });

    const tryAutoRecoverMic = () => {
      // Only auto-recover after the user has explicitly activated the mic and permission was granted
      if (!userActivatedMicRef.current || micPermissionStatusRef.current !== 'granted') return;
      const seat = mySeatRef.current;
      if (!seat || seat.isMuted) return;
      const tracks = localStreamRef.current?.getAudioTracks() || [];
      const hasLiveTrack = tracks.some((t) => t.readyState === 'live' && t.enabled);
      if (micEnabledRef.current && hasLiveTrack) return;
      const now = Date.now();
      if (now - lastAutoMicRetryAtRef.current < 3500) return;
      lastAutoMicRetryAtRef.current = now;
      void startMicrophone(true);
    };

    // Background survival keep-alive (keeps room seat, WS & voice audio alive when switching to WhatsApp/other apps)
    let keepAliveAudioEl: HTMLAudioElement | null = null;
    let keepAliveBlobUrl: string | null = null;
    const startBackgroundVoiceKeepAlive = () => {
      try {
        if (!keepAliveAudioEl && typeof window !== 'undefined') {
          // 1-second 8kHz silent PCM WAV so mobile OS classifies tab as active voice call
          const numSamples = 8000;
          const wav = new ArrayBuffer(44 + numSamples * 2);
          const view = new DataView(wav);
          const writeStr = (off: number, s: string) => {
            for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
          };
          writeStr(0, 'RIFF');
          view.setUint32(4, 36 + numSamples * 2, true);
          writeStr(8, 'WAVE');
          writeStr(12, 'fmt ');
          view.setUint32(16, 16, true);
          view.setUint16(20, 1, true);
          view.setUint16(22, 1, true);
          view.setUint32(24, 8000, true);
          view.setUint32(28, 16000, true);
          view.setUint16(32, 2, true);
          view.setUint16(34, 16, true);
          writeStr(36, 'data');
          view.setUint32(40, numSamples * 2, true);
          keepAliveBlobUrl = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
          keepAliveAudioEl = new Audio(keepAliveBlobUrl);
          keepAliveAudioEl.loop = true;
          keepAliveAudioEl.volume = 0.001;
          keepAliveAudioEl.setAttribute('playsinline', 'true');
        }
        keepAliveAudioEl?.play().catch(() => {});
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          try {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: roomRef.current?.title || 'RUMI STAR Voice Room',
              artist: 'Live Voice Room',
              album: 'RUMI STAR',
            });
            navigator.mediaSession.playbackState = 'playing';
          } catch {
            // ignore unsupported MediaSession environments
          }
        }
      } catch {
        // ignore
      }
    };

    const handleGestureUnlock = () => {
      unlockRoomAudio();
      startBackgroundVoiceKeepAlive();
      tryAutoRecoverMic();
    };
    const handleVisibilityResume = () => {
      if (document.visibilityState === 'visible') {
        wsClient.connect();
        wsClient.send('room:join', { roomId });
        unlockRoomAudio();
        startBackgroundVoiceKeepAlive();
        tryAutoRecoverMic();
      } else {
        // Switching to WhatsApp or another app: keep audio alive and NEVER leave the room
        startBackgroundVoiceKeepAlive();
      }
    };
    const handleWindowFocus = () => {
      wsClient.connect();
      unlockRoomAudio();
      startBackgroundVoiceKeepAlive();
      tryAutoRecoverMic();
    };
    startBackgroundVoiceKeepAlive();
    window.addEventListener('pointerdown', handleGestureUnlock, { passive: true });
    window.addEventListener('touchstart', handleGestureUnlock, { passive: true });
    window.addEventListener('click', handleGestureUnlock, { passive: true });
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('pageshow', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityResume);

    return () => {
      active = false;
      window.removeEventListener('pointerdown', handleGestureUnlock);
      window.removeEventListener('touchstart', handleGestureUnlock);
      window.removeEventListener('click', handleGestureUnlock);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('pageshow', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityResume);
      if (keepAliveAudioEl) {
        try {
          keepAliveAudioEl.pause();
          keepAliveAudioEl.src = '';
        } catch {
          // ignore
        }
        keepAliveAudioEl = null;
      }
      if (keepAliveBlobUrl) {
        URL.revokeObjectURL(keepAliveBlobUrl);
        keepAliveBlobUrl = null;
      }
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'none';
        } catch {
          // ignore
        }
      }
      wsClient.send('room:leave', { roomId });
      offWsOpen();
      offState();
      offPresence();
      offChat();
      offGameState();
      offGameDisabled();
      offGift();
      offSpeak();
      offFx();
      offVipUpdated();
      offEntry();
      offEjected();
      offMutedNotice();
      offWebRtcSignal();
      offVoiceAudio();
      offRocketLaunch();
      offRocketConfigUpdated();
      offChatBan();
      offMicInvite();
      offRoomMusic();
      offLuckyBag();
      closeAllPeerConnections();
      stopMicrophone();
      stopWsAudioCapture(true);
      stopPlaybackContext();
      if (roomMusicAudioRef.current) {
        roomMusicAudioRef.current.pause();
      }
      musicUrlRef.current = null;
      activeRoomMusicRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [room?.messages.length]);

  useEffect(() => {
    if (!room?.pkActive || !room.pkEndsAt) {
      setPkSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.floor((room.pkEndsAt - Date.now()) / 1000));
      setPkSecondsLeft(rem);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [room?.pkActive, room?.pkEndsAt]);

  useEffect(() => {
    if (!activeLuckyBag || activeLuckyBag.status !== 'active') return;
    setLuckyBagTickMs(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      setLuckyBagTickMs(now);
      if (now >= activeLuckyBag.expiresAtMs) {
        setActiveLuckyBag(null);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [activeLuckyBag?.id, activeLuckyBag?.status, activeLuckyBag?.expiresAtMs]);

  useEffect(() => {
    if (!luckyBagWinCard) return;
    const t = window.setTimeout(() => setLuckyBagWinCard(null), 3500);
    return () => window.clearTimeout(t);
  }, [luckyBagWinCard]);

  const handleQuickOpenLuckyBag = async () => {
    if (!activeLuckyBag || activeLuckyBag.status !== 'active' || claimingLuckyBag) return;
    const secsLeft = Math.max(0, Math.ceil((activeLuckyBag.opensAtMs - Date.now()) / 1000));
    if (secsLeft > 0) {
      showToast(`🧧 Lucky Bag opens in ${secsLeft}s!`);
      return;
    }
    if (activeLuckyBag.myClaimedCoins !== null) {
      setLuckyBagWinCard({
        coinsWon: activeLuckyBag.myClaimedCoins,
        senderName: activeLuckyBag.senderName,
      });
      return;
    }
    setClaimingLuckyBag(true);
    try {
      const res = await api.claimRoomLuckyBag(roomId, activeLuckyBag.id);
      onUpdateUser(res.user);
      setActiveLuckyBag(res.activeBag.status === 'active' ? res.activeBag : null);
      setLuckyBagWinCard({
        coinsWon: res.coinsWon,
        senderName: activeLuckyBag.senderName,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open Lucky Bag');
    } finally {
      setClaimingLuckyBag(false);
    }
  };

  const getActiveAudioStream = (): MediaStream | null => {
    return voiceFxEngine.getBroadcastStream() || localStreamRef.current;
  };

  const getAllRoomPeerIds = (): string[] => {
    const ids = new Set<string>();
    roomRef.current?.seats.forEach((s) => {
      if (s.userId && s.userId !== currentUser.id) ids.add(s.userId);
    });
    visitorsRef.current.forEach((v) => {
      if (v.id && v.id !== currentUser.id) ids.add(v.id);
    });
    return Array.from(ids);
  };

  const ensureSmoothPlayer = (): SmoothVoicePlayer => {
    if (!smoothPlayerRef.current) {
      smoothPlayerRef.current = new SmoothVoicePlayer();
      smoothPlayerRef.current.setMuted(speakerMutedRef.current);
    }
    return smoothPlayerRef.current;
  };

  const stopPlaybackContext = () => {
    rtcHealthySinceRef.current.clear();
    if (smoothPlayerRef.current) {
      smoothPlayerRef.current.dispose();
      smoothPlayerRef.current = null;
    }
  };

  const unlockRoomAudio = () => {
    unlockArcadeAudio();
    void voiceFxEngine.resumeContext();
    const player = ensureSmoothPlayer();
    void player.resume().then((running) => {
      if (running && smoothCapturerRef.current?.getState() !== 'suspended') {
        setAudioUnlockNeeded(false);
      }
    });
    if (smoothCapturerRef.current) {
      void smoothCapturerRef.current.resume().then(() => {
        if (player.getState() === 'running' && smoothCapturerRef.current?.getState() !== 'suspended') {
          setAudioUnlockNeeded(false);
        }
      });
    }
    let anyBlocked = false;
    remoteAudioMapRef.current.forEach((audioEl) => {
      if (remoteAudioContainerRef.current && !audioEl.isConnected) {
        remoteAudioContainerRef.current.appendChild(audioEl);
      }
      audioEl.muted = speakerMutedRef.current;
      if (audioEl.srcObject && audioEl.paused) {
        audioEl.play().catch(() => {
          anyBlocked = true;
        });
      }
    });
    // Also auto-resume live synchronized room music on first user gesture
    const liveMusic = activeRoomMusicRef.current;
    const musicEl = roomMusicAudioRef.current;
    if (liveMusic?.isPlaying && musicEl && musicEl.paused && !speakerMutedRef.current) {
      const elapsed = Math.max(0, (Date.now() - liveMusic.receivedAtMs) / 1000);
      let target = liveMusic.positionSec + elapsed;
      if (Number.isFinite(musicEl.duration) && musicEl.duration > 0.5) {
        target = target % musicEl.duration;
      }
      if (Number.isFinite(target) && Math.abs((musicEl.currentTime || 0) - target) > 1.2) {
        try {
          musicEl.currentTime = target;
        } catch {
          // ignore
        }
      }
      musicEl.volume = Math.max(0, Math.min(1, musicVolumeRef.current));
      musicEl
        .play()
        .then(() => {
          setMusicAutoplayBlocked(false);
          setMusicPlaying(true);
        })
        .catch(() => {
          // still blocked
        });
    }
    if (!anyBlocked && player.getState() === 'running' && smoothCapturerRef.current?.getState() !== 'suspended') {
      setAudioUnlockNeeded(false);
    }
  };

  const playIncomingWsAudio = (
    fromUserId: string,
    payloadB64: string,
    sampleRate: number,
    codec: VoiceCodec = 'pcm'
  ) => {
    if (speakerMutedRef.current) return;
    // Switch cleanly to WebRTC P2P once stably connected for 250ms (zero double-voice echo)
    // and instantaneously fall back to WS ADPCM with 0ms gap if WebRTC hiccups.
    const existingPc = peerConnectionsRef.current.get(fromUserId);
    const existingEl = remoteAudioMapRef.current.get(fromUserId);
    const rtcConnected = Boolean(
      existingPc &&
        (existingPc.connectionState === 'connected' ||
          existingPc.iceConnectionState === 'connected' ||
          existingPc.iceConnectionState === 'completed')
    );
    const remoteStream = (existingEl?.srcObject as MediaStream | null) || null;
    const hasLiveRtcTrack = Boolean(
      remoteStream?.getAudioTracks().some((t) => t.readyState === 'live' && !t.muted)
    );
    if (rtcConnected && existingEl && !existingEl.paused && !existingEl.muted && hasLiveRtcTrack) {
      const since = rtcHealthySinceRef.current.get(fromUserId) || Date.now();
      if (!rtcHealthySinceRef.current.has(fromUserId)) {
        rtcHealthySinceRef.current.set(fromUserId, since);
      }
      if (Date.now() - since >= 250) {
        smoothPlayerRef.current?.clearSpeaker(fromUserId);
        return;
      }
    } else {
      rtcHealthySinceRef.current.delete(fromUserId);
    }

    const player = ensureSmoothPlayer();
    const ok = player.pushAudioFrame(fromUserId, payloadB64, sampleRate, codec);
    if (!ok) {
      setAudioUnlockNeeded(true);
    }
  };

  const stopWsAudioCapture = (closeContext = false) => {
    wsCaptureLevelRef.current = 0;
    if (smoothCapturerRef.current) {
      smoothCapturerRef.current.stop(closeContext);
      if (closeContext) {
        smoothCapturerRef.current = null;
      }
    }
  };

  const startWsAudioCapture = (stream: MediaStream) => {
    if (!smoothCapturerRef.current) {
      smoothCapturerRef.current = new SmoothVoiceCapturer();
    }
    void smoothCapturerRef.current
      .start(stream, {
        onLevel: (level) => {
          wsCaptureLevelRef.current = level;
        },
        shouldSendFrame: () => {
          if (!micEnabledRef.current || mySeatRef.current?.isMuted) return false;
          const activeTracks = stream.getAudioTracks();
          if (!activeTracks.some((t) => t.enabled && t.readyState === 'live')) return false;
          // Always relay compact ADPCM audio through the room WebSocket server whenever mic is live.
          // Listeners automatically deduplicate with WebRTC P2P once a remote RTC audio track is
          // confirmed live & playing (zero echo, 100% delivery even behind strict mobile NAT/WebView).
          return true;
        },
        onAudioFrame: (payloadB64, sr, codec) => {
          wsClient.sendRealtime('voice:audio', {
            roomId,
            sr,
            codec,
            pcm: payloadB64,
          });
        },
      })
      .then(() => {
        window.setTimeout(() => {
          if (micEnabledRef.current && smoothCapturerRef.current?.getState() === 'suspended') {
            setAudioUnlockNeeded(true);
          }
        }, 300);
      });
  };

  const closePeerConnection = (peerId: string) => {
    const pc = peerConnectionsRef.current.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      peerConnectionsRef.current.delete(peerId);
    }
    pendingIceCandidatesRef.current.delete(peerId);
    makingOfferMapRef.current.delete(peerId);
    const audioEl = remoteAudioMapRef.current.get(peerId);
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.srcObject = null;
        audioEl.remove();
      } catch {
        // ignore
      }
      remoteAudioMapRef.current.delete(peerId);
    }
  };

  const closeAllPeerConnections = () => {
    const peerIds = Array.from(peerConnectionsRef.current.keys()) as string[];
    peerIds.forEach((peerId) => {
      closePeerConnection(peerId);
    });
  };

  const flushPendingIce = async (peerId: string, pc: RTCPeerConnection) => {
    const queue = pendingIceCandidatesRef.current.get(peerId);
    if (!queue || queue.length === 0) return;
    pendingIceCandidatesRef.current.delete(peerId);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE
      }
    }
  };

  const getOrCreatePeerConnection = (peerId: string): RTCPeerConnection | null => {
    if (typeof RTCPeerConnection === 'undefined') {
      return null;
    }
    const existing = peerConnectionsRef.current.get(peerId);
    if (existing && existing.signalingState !== 'closed') {
      return existing;
    }
    const pc = new RTCPeerConnection({
      iceServers: iceServersRef.current,
      iceCandidatePoolSize: 4,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
    });
    peerConnectionsRef.current.set(peerId, pc);

    const outStream = getActiveAudioStream();
    if (outStream && micEnabledRef.current) {
      outStream.getAudioTracks().forEach((track) => {
        const already = pc.getSenders().some((s) => s.track === track);
        if (!already) pc.addTrack(track, outStream);
      });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        wsClient.send('webrtc:signal', {
          targetUserId: peerId,
          roomId,
          signal: { type: 'ice', candidate: ev.candidate.toJSON() },
        });
      }
    };

    pc.ontrack = (ev) => {
      const remoteStream = ev.streams?.[0] || new MediaStream([ev.track]);
      if (!remoteStream) return;
      let audioEl = remoteAudioMapRef.current.get(peerId);
      if (!audioEl) {
        audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        audioEl.controls = false;
        audioEl.playsInline = true;
        audioEl.setAttribute('playsinline', 'true');
        audioEl.setAttribute('webkit-playsinline', 'true');
        audioEl.volume = 1.0;
        remoteAudioMapRef.current.set(peerId, audioEl);
      }
      if (remoteAudioContainerRef.current && !audioEl.isConnected) {
        remoteAudioContainerRef.current.appendChild(audioEl);
      }
      if (audioEl.srcObject !== remoteStream) {
        audioEl.srcObject = remoteStream;
      }
      audioEl.volume = 1.0;
      audioEl.muted = speakerMutedRef.current;
      const tryPlayRemote = () => {
        if (!audioEl) return;
        audioEl.muted = speakerMutedRef.current;
        void audioEl.play().catch(() => {
          if (!speakerMutedRef.current) setAudioUnlockNeeded(true);
        });
      };
      tryPlayRemote();
      ev.track.onunmute = () => {
        tryPlayRemote();
      };
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
        try {
          pc.restartIce?.();
        } catch {
          // ignore if unsupported
        }
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        closePeerConnection(peerId);
        if (micEnabledRef.current && getAllRoomPeerIds().includes(peerId)) {
          window.setTimeout(() => {
            if (micEnabledRef.current) {
              void connectAudioToAllRoomPeers();
            }
          }, 1100);
        }
      }
    };

    return pc;
  };

  const handleIncomingWebRtcSignal = async (
    fromUserId: string,
    signal: { type?: 'offer' | 'answer' | 'ice'; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }
  ) => {
    try {
      const pc = getOrCreatePeerConnection(fromUserId);
      if (!pc) return;
      const polite = currentUser.id < fromUserId;

      if (signal.type === 'offer' && signal.sdp) {
        const makingOffer = Boolean(makingOfferMapRef.current.get(fromUserId));
        const offerCollision = makingOffer || pc.signalingState !== 'stable';
        if (!polite && offerCollision) {
          return;
        }
        if (pc.signalingState === 'have-local-offer') {
          await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
        }
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        await flushPendingIce(fromUserId, pc);

        const outStream = getActiveAudioStream();
        const outTrack = outStream?.getAudioTracks()[0] || null;
        if (outStream && outTrack && micEnabledRef.current) {
          const audioTransceiver = pc
            .getTransceivers()
            .find((t) => t.receiver?.track?.kind === 'audio' || t.sender?.track?.kind === 'audio' || t.sender?.track === null);
          if (audioTransceiver) {
            if (audioTransceiver.sender.track !== outTrack) {
              await audioTransceiver.sender.replaceTrack(outTrack);
            }
            if (audioTransceiver.direction === 'recvonly' || audioTransceiver.direction === 'inactive') {
              audioTransceiver.direction = 'sendrecv';
            }
          } else {
            pc.addTrack(outTrack, outStream);
          }
        }
        const rawAnswer = await pc.createAnswer();
        const answer: RTCSessionDescriptionInit = {
          type: rawAnswer.type,
          sdp: tuneOpusSdp(rawAnswer.sdp),
        };
        await pc.setLocalDescription(answer);
        wsClient.send('webrtc:signal', {
          targetUserId: fromUserId,
          roomId,
          signal: { type: 'answer', sdp: answer },
        });
      } else if (signal.type === 'answer' && signal.sdp) {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          await flushPendingIce(fromUserId, pc);
        }
      } else if (signal.type === 'ice' && signal.candidate) {
        if (!pc.remoteDescription || !pc.remoteDescription.type) {
          const queue = pendingIceCandidatesRef.current.get(fromUserId) || [];
          queue.push(signal.candidate);
          pendingIceCandidatesRef.current.set(fromUserId, queue);
        } else {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        }
      }
    } catch {
      // ignore transient WebRTC negotiation races
    }
  };

  const connectAudioToAllRoomPeers = async () => {
    const outStream = getActiveAudioStream();
    const outTrack = outStream?.getAudioTracks()[0] || null;
    if (!roomRef.current || !outStream || !outTrack || !micEnabledRef.current) return;

    const peerIds = getAllRoomPeerIds();
    for (const peerId of peerIds) {
      const pc = getOrCreatePeerConnection(peerId);
      if (!pc) continue;
      const audioTransceiver = pc
        .getTransceivers()
        .find((t) => t.receiver?.track?.kind === 'audio' || t.sender?.track?.kind === 'audio' || t.sender?.track === null);
      let needsOffer = false;

      if (audioTransceiver) {
        if (audioTransceiver.sender.track !== outTrack) {
          try {
            await audioTransceiver.sender.replaceTrack(outTrack);
          } catch {
            // fallback handled below
          }
        }
        // If peer originally connected as recvonly listener, promote transceiver to sendrecv & renegotiate
        if (audioTransceiver.direction === 'recvonly' || audioTransceiver.direction === 'inactive') {
          audioTransceiver.direction = 'sendrecv';
          needsOffer = true;
        }
      } else {
        pc.addTrack(outTrack, outStream);
        needsOffer = true;
      }

      // If newly added track, direction upgraded, or connection hasn't received remote SDP yet, send offer
      if ((needsOffer || !pc.remoteDescription) && pc.signalingState === 'stable' && !makingOfferMapRef.current.get(peerId)) {
        try {
          makingOfferMapRef.current.set(peerId, true);
          const rawOffer = await pc.createOffer();
          const offer: RTCSessionDescriptionInit = {
            type: rawOffer.type,
            sdp: tuneOpusSdp(rawOffer.sdp),
          };
          if (pc.signalingState === 'stable') {
            await pc.setLocalDescription(offer);
            wsClient.send('webrtc:signal', {
              targetUserId: peerId,
              roomId,
              signal: { type: 'offer', sdp: offer },
            });
          }
        } catch {
          // ignore
        } finally {
          makingOfferMapRef.current.set(peerId, false);
        }
      }
    }
  };

  const stopMicrophone = () => {
    micAttemptIdRef.current += 1;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopWsAudioCapture(false);
    // Detach outgoing audio tracks cleanly without tearing down incoming listener audio!
    peerConnectionsRef.current.forEach((pc) => {
      pc.getSenders().forEach((sender) => {
        if (sender.track && sender.track.kind === 'audio') {
          void sender.replaceTrack(null).catch(() => {});
        }
      });
    });
    voiceFxEngine.stop();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    micEnabledRef.current = false;
    setMicEnabled(false);
    setFxBands(new Array(12).fill(0));
    setLocalAudioLevel(0);
    setSpeakingUsers((prev) => ({ ...prev, [currentUser.id]: false }));
    wsClient.send('voice:speaking', { roomId, speaking: false });
  };

  const handleExitRoomCleanly = async () => {
    if (exitingRoom) return;
    setExitingRoom(true);
    setExitSheetOpen(false);
    try {
      closeAllPeerConnections();
      stopMicrophone();
      const seated = roomRef.current?.seats.some((s) => s.userId === currentUser.id);
      if (seated) {
        await api.leaveRoomSeat(roomId).catch(() => {});
      }
      wsClient.send('room:leave', { roomId });
    } finally {
      setExitingRoom(false);
      onExit();
    }
  };

  const handleCloseRoomAsOwner = async () => {
    if (exitingRoom) return;
    setExitingRoom(true);
    setExitSheetOpen(false);
    try {
      await api.updateRoomSettings(roomId, { isActive: false }).catch(() => {});
      closeAllPeerConnections();
      stopMicrophone();
      wsClient.send('room:leave', { roomId });
    } finally {
      setExitingRoom(false);
      onExit();
    }
  };

  const handleChangeFx = (next: VoiceFxSettings) => {
    setFxSettings(next);
    const needsFxEngine =
      next.id !== 'normal' ||
      Math.abs(next.pitch) > 0.05 ||
      next.robotMix > 0.02 ||
      next.reverbMix > 0.06 ||
      Math.abs(next.freqShift) > 1 ||
      monitorRef.current;

    try {
      localStorage.setItem('malik_voice_fx_v1', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    setUserFxMap((prev) => ({ ...prev, [currentUser.id]: next.id }));
    wsClient.send('voice:fx', { roomId, fxId: next.id });

    if (micEnabledRef.current && localStreamRef.current) {
      if (needsFxEngine) {
        if (!voiceFxEngine.isRunning()) {
          void voiceFxEngine.start(localStreamRef.current, next, monitorRef.current).then(() => {
            if (!micEnabledRef.current) return;
            const stream = getActiveAudioStream();
            if (stream) startWsAudioCapture(stream);
            void connectAudioToAllRoomPeers();
          });
        } else {
          voiceFxEngine.applySettings(next);
          const stream = getActiveAudioStream();
          if (stream) startWsAudioCapture(stream);
          void connectAudioToAllRoomPeers();
        }
      } else {
        voiceFxEngine.stop();
        startWsAudioCapture(localStreamRef.current);
        void connectAudioToAllRoomPeers();
      }
    } else {
      voiceFxEngine.applySettings(next);
    }
  };

  const handleToggleMonitor = (enabled: boolean) => {
    setMonitorEnabled(enabled);
    if (enabled && micEnabledRef.current && localStreamRef.current && !voiceFxEngine.isRunning()) {
      void voiceFxEngine.start(localStreamRef.current, fxSettingsRef.current, true);
    } else {
      voiceFxEngine.setMonitor(enabled);
    }
  };

  const handleTogglePartyMode = (enabled: boolean) => {
    setPartyMode(enabled);
    try {
      localStorage.setItem('malik_party_mode_v1', enabled ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
    showToast(enabled ? 'Party Mode ON — visualizer reacts to mic audio' : 'Party Mode OFF');
  };

  const hasLocalAudio = micEnabled && (localAudioLevel > 0.05 || Boolean(speakingUsers[currentUser.id]));
  const hasRemoteSpeaking = Object.entries(speakingUsers).some(
    ([uid, isSpeaking]) => isSpeaking && uid !== currentUser.id
  );
  const rawAudioDetected = partyMode && (hasLocalAudio || hasRemoteSpeaking);

  useEffect(() => {
    if (!partyMode) {
      setPartyHoldActive(false);
      return;
    }
    if (rawAudioDetected) {
      setPartyHoldActive(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setPartyHoldActive(false);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [partyMode, rawAudioDetected]);

  useEffect(() => {
    if (!partyMode || !hasRemoteSpeaking || hasLocalAudio) {
      setRemotePartyBands((prev) => (prev.some((v) => v > 0) ? new Array(12).fill(0) : prev));
      return;
    }
    let step = 0;
    const id = window.setInterval(() => {
      step += 1;
      setRemotePartyBands(
        Array.from({ length: 12 }, (_, i) => {
          const wave = Math.abs(Math.sin(step * 0.42 + i * 0.55));
          const beat = Math.abs(Math.cos(step * 0.27 - i * 0.35));
          return Math.min(1, 0.22 + wave * 0.48 + beat * 0.25);
        })
      );
    }, 75);
    return () => window.clearInterval(id);
  }, [partyMode, hasRemoteSpeaking, hasLocalAudio]);

  const checkMicrophoneEnvironment = (): { ok: true } | { ok: false; status: 'insecure' | 'unsupported'; message: string } => {
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname === '[::1]');
    const isSecure =
      typeof window !== 'undefined' &&
      (window.isSecureContext || window.location.protocol === 'https:' || isLocalHost);

    if (!isSecure) {
      return {
        ok: false,
        status: 'insecure',
        message: 'Microphone requires HTTPS. Please open this app over a secure https:// connection.',
      };
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      return {
        ok: false,
        status: 'unsupported',
        message:
          'Microphone access is unavailable in this WebView/browser. Open in Google Chrome or an Android APK with WebView microphone permission handling enabled.',
      };
    }
    return { ok: true };
  };

  const requestMicStreamWebViewSafe = async (): Promise<MediaStream> => {
    // Always use standard navigator.mediaDevices.getUserMedia() so Chrome & Android WebView
    // WebChromeClient.onPermissionRequest(RESOURCE_AUDIO_CAPTURE) handle permissions natively.
    const constraintStages: MediaStreamConstraints[] = [
      {
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
        video: false,
      },
      {
        audio: {
          echoCancellation: true,
        },
        video: false,
      },
      { audio: true, video: false },
    ];

    let lastErr: unknown = null;
    for (const constraints of constraintStages) {
      try {
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (err) {
        lastErr = err;
        const errName = (err as { name?: string })?.name || '';
        // Only fall back to simpler audio constraints on constraint-mismatch errors.
        // Never retry permission denial, security errors, busy mic, or missing device errors.
        const isConstraintError =
          errName === 'OverconstrainedError' ||
          errName === 'ConstraintNotSatisfiedError' ||
          errName === 'TypeError';
        if (!isConstraintError) {
          throw err;
        }
      }
    }
    throw lastErr || new Error('Unable to acquire microphone stream');
  };

  const startMicrophone = async (silentOnDenied = false): Promise<boolean> => {
    const attemptId = ++micAttemptIdRef.current;
    try {
      const envCheck = checkMicrophoneEnvironment();
      if (envCheck.ok === false) {
        setMicStatus(envCheck.status);
        setMicErrorMessage(envCheck.message);
        if (!silentOnDenied) {
          showToast(envCheck.message);
        }
        return false;
      }

      // IMPORTANT: Call navigator.mediaDevices.getUserMedia() FIRST before any async work
      // so the user's actual tap on the Mic button preserves user activation in Android WebView & Chrome.
      const stream = await requestMicStreamWebViewSafe();

      // Resume AudioContexts / remote playback right after mic permission resolves
      unlockRoomAudio();

      if (attemptId !== micAttemptIdRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return micEnabledRef.current;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      userActivatedMicRef.current = true;
      setMicStatus('granted');
      setMicErrorMessage('');
      localStreamRef.current = stream;

      // Never auto-mute seat if Android OS/WebView temporarily interrupts a mic track — recover cleanly instead
      stream.getAudioTracks().forEach((track) => {
        track.enabled = true;
        track.onended = () => {
          if (localStreamRef.current !== stream) return;
          micEnabledRef.current = false;
          setMicEnabled(false);
          const seat = mySeatRef.current;
          if (seat && !seat.isMuted && userActivatedMicRef.current && micPermissionStatusRef.current === 'granted') {
            window.setTimeout(() => {
              if (
                mySeatRef.current &&
                !mySeatRef.current.isMuted &&
                !micEnabledRef.current &&
                micPermissionStatusRef.current === 'granted'
              ) {
                void startMicrophone(true);
              }
            }, 900);
          }
        };
      });
      micEnabledRef.current = true;
      setMicEnabled(true);
      setUserFxMap((prev) => ({ ...prev, [currentUser.id]: fxSettingsRef.current.id }));
      wsClient.send('voice:fx', { roomId, fxId: fxSettingsRef.current.id });

      // Start WebRTC + low-bandwidth ADPCM WS audio immediately
      startWsAudioCapture(stream);
      void connectAudioToAllRoomPeers();

      // Only open Voice FX AudioContext when a voice filter or monitor is actually enabled.
      // For Normal voice, keeping a single AudioContext eliminates Android WebView HAL stuttering!
      const fxNow = fxSettingsRef.current;
      const needsFxEngine =
        fxNow.id !== 'normal' ||
        Math.abs(fxNow.pitch) > 0.05 ||
        fxNow.robotMix > 0.02 ||
        fxNow.reverbMix > 0.06 ||
        Math.abs(fxNow.freqShift) > 1 ||
        monitorRef.current;
      if (needsFxEngine) {
        void voiceFxEngine.start(stream, fxNow, monitorRef.current).then(() => {
          if (attemptId !== micAttemptIdRef.current || !micEnabledRef.current) return;
          const broadcastStream = getActiveAudioStream();
          if (broadcastStream && broadcastStream !== stream) {
            startWsAudioCapture(broadcastStream);
            void connectAudioToAllRoomPeers();
          }
        });
      } else {
        voiceFxEngine.stop();
      }

      let lastSpeakState = false;
      let lastMeterAt = 0;

      const loop = (ts: number) => {
        if (!micEnabledRef.current) return;
        const fxMetrics = voiceFxEngine.getMetrics();
        const fallbackLevel = wsCaptureLevelRef.current;
        const level = Math.max(fxMetrics.level, fallbackLevel);
        const speaking = fxMetrics.speaking || fallbackLevel > 0.04;
        if (speaking !== lastSpeakState) {
          lastSpeakState = speaking;
          setSpeakingUsers((prev) => ({ ...prev, [currentUser.id]: speaking }));
          wsClient.send('voice:speaking', { roomId, speaking });
        }
        if (ts - lastMeterAt > 180) {
          lastMeterAt = ts;
          if (fxModalOpenRef.current || partyModeRef.current) {
            setFxBands(
              fxMetrics.level > 0.01
                ? fxMetrics.bands
                : Array.from({ length: 12 }, (_, i) => Math.min(1, fallbackLevel * (0.6 + ((i % 4) * 0.15))))
            );
            setLocalAudioLevel(level);
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(loop);
      return true;
    } catch (err) {
      const errName = (err as { name?: string })?.name || '';
      let friendlyMsg = 'Unable to start microphone — tap the Mic button to try again.';

      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setMicStatus('denied');
        friendlyMsg =
          'Microphone permission denied. Allow Microphone access in Chrome or Android App Settings (Permissions → Microphone), then tap Mic again.';
      } else if (errName === 'SecurityError') {
        setMicStatus('insecure');
        friendlyMsg =
          'Microphone blocked by browser/WebView security policy. Ensure this app is opened over HTTPS and WebView allows audio capture.';
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        friendlyMsg = 'No microphone was found on this device.';
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        friendlyMsg =
          'Microphone is currently in use by another app or call. Close other audio apps and tap Mic again.';
      } else if (errName === 'AbortError') {
        friendlyMsg = 'Microphone startup was interrupted. Tap the Mic button to try again.';
      } else if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
        friendlyMsg = 'Microphone audio constraints are not supported on this device. Tap Mic to retry.';
      }

      setMicErrorMessage(friendlyMsg);
      if (!silentOnDenied) {
        showToast(friendlyMsg);
      }
      return false;
    }
  };

  const mySeat = room?.seats.find((s) => s.userId === currentUser.id) || null;
  const myRole =
    room?.ownerId === currentUser.id
      ? 'owner'
      : room?.roles.find((r) => r.userId === currentUser.id)?.role || null;
  const canModerate = myRole === 'owner' || myRole === 'admin' || myRole === 'moderator' || currentUser.role === 'admin';
  const canEditSettings = myRole === 'owner' || myRole === 'admin' || currentUser.role === 'admin';
  const canControlMusic =
    myRole === 'owner' ||
    myRole === 'admin' ||
    currentUser.role === 'admin' ||
    Boolean(currentUser.superAdminBadge);
  canControlMusicRef.current = canControlMusic;

  // Keep WebRTC peer links synced when ANY participant (seated OR listener) joins/changes while mic is live
  const roomPeerKey = [
    ...(room?.seats.map((s) => s.userId || '').filter(Boolean) || []),
    ...visitors.map((v) => v.id),
  ]
    .filter((id, idx, arr) => id !== currentUser.id && arr.indexOf(id) === idx)
    .sort()
    .join(',');
  useEffect(() => {
    if (micEnabled) {
      void connectAudioToAllRoomPeers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [micEnabled, roomPeerKey]);

  // Reset auto-seat tracker when entering a different room
  useEffect(() => {
    didAutoSeatRef.current = false;
  }, [roomId]);

  const takeSeatDirect = async (seatNumber: number, silent = false) => {
    if (seatNumber === 1 && roomRef.current && roomRef.current.ownerId !== currentUser.id) {
      if (!silent) {
        showToast('Top Mic No.1 is reserved for the Room Owner only.');
      }
      return;
    }

    // Protect against transient room:state broadcasts killing the mic while takeRoomSeat is in flight
    let startedMicOnClick = false;
    if (!silent) {
      unmuteIntentUntilRef.current = Date.now() + 5000;
      startedMicOnClick = await startMicrophone(false);
    }

    try {
      unmuteIntentUntilRef.current = Date.now() + 5000;
      const res = await api.takeRoomSeat(roomId, seatNumber);
      if (res.room) setRoom(res.room);
      if (!silent) showToast(`Joined Mic No.${seatNumber}`);
      // For automatic seat join on room enter (silent === true), ONLY start mic if permission was already granted.
      // Otherwise wait for the user's explicit click on the Mic button.
      if (silent && micPermissionStatusRef.current === 'granted') {
        await startMicrophone(true);
      } else if (startedMicOnClick) {
        if (localStreamRef.current) {
          startWsAudioCapture(getActiveAudioStream() || localStreamRef.current);
        }
        void connectAudioToAllRoomPeers();
      }
    } catch (err) {
      unmuteIntentUntilRef.current = 0;
      if (startedMicOnClick) {
        stopMicrophone();
      }
      wsClient.send('seat:take', { roomId, seatNumber });
      if (!silent) {
        showToast(err instanceof Error ? err.message : `Unable to join Mic No.${seatNumber}`);
      }
    }
  };

  const leaveSeatDirect = async () => {
    userActivatedMicRef.current = false;
    stopMicrophone();
    try {
      const res = await api.leaveRoomSeat(roomId);
      if (res.room) setRoom(res.room);
      showToast('Left mic seat.');
    } catch {
      wsClient.send('seat:leave', { roomId });
    }
  };

  const toggleSeatMuteDirect = async (seatNumber: number, isMuted: boolean) => {
    try {
      const res = await api.muteRoomSeat(roomId, seatNumber, isMuted);
      if (res.room) setRoom(res.room);
    } catch {
      wsClient.send('seat:mute', { roomId, seatNumber, isMuted });
    }
  };

  const toggleSeatLockDirect = async (seatNumber: number, isLocked: boolean) => {
    try {
      const res = await api.lockRoomSeat(roomId, seatNumber, isLocked);
      if (res.room) setRoom(res.room);
      showToast(isLocked ? `Seat No.${seatNumber} locked` : `Seat No.${seatNumber} unlocked`);
    } catch {
      wsClient.send('seat:lock', { roomId, seatNumber, isLocked });
      showToast(isLocked ? `Seat No.${seatNumber} locked` : `Seat No.${seatNumber} unlocked`);
    }
  };

  // Auto-take an available unlocked mic seat when entering a room.
  // Never fire an unprompted getUserMedia() before user clicks Mic unless permission is already granted.
  useEffect(() => {
    if (!room || !passwordUnlocked || ejectedInfo || didAutoSeatRef.current) return;
    didAutoSeatRef.current = true;

    const alreadySeated = room.seats.find((s) => s.userId === currentUser.id);
    if (alreadySeated) {
      if (!alreadySeated.isMuted && micPermissionStatusRef.current === 'granted') {
        void startMicrophone(true);
      }
      return;
    }

    const allowedToAutoTake = room.micPermission !== 'invite' || canModerate;
    if (!allowedToAutoTake) return;

    const freeSeat = room.seats.find(
      (s) => !s.userId && !s.isLocked && (s.seatNumber !== 1 || room.ownerId === currentUser.id)
    );
    if (freeSeat) {
      void takeSeatDirect(freeSeat.seatNumber, true);
      showToast(`Mic No.${freeSeat.seatNumber} ready — tap Mic to talk`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, passwordUnlocked, ejectedInfo]);

  const handleToggleMyMic = async () => {
    if (!room) return;
    if (!mySeat) {
      if (room.micPermission === 'invite' && !canModerate) {
        showToast('Host invite required to take a mic in this room.');
        return;
      }
      const freeSeat = room.seats.find(
        (s) => !s.userId && !s.isLocked && (s.seatNumber !== 1 || room.ownerId === currentUser.id)
      );
      if (!freeSeat) {
        showToast('All unlocked mic seats are currently full.');
        return;
      }
      await takeSeatDirect(freeSeat.seatNumber, false);
      return;
    }
    if (mySeat.isMuted || !micEnabled) {
      // Trigger navigator.mediaDevices.getUserMedia() DIRECTLY from the user's Mic button click
      // before any async network call so Android WebView & Chrome preserve user activation.
      unmuteIntentUntilRef.current = Date.now() + 3500;
      const started = await startMicrophone(false);
      if (started && mySeat.isMuted) {
        await toggleSeatMuteDirect(mySeat.seatNumber, false);
      }
      return;
    }
    userActivatedMicRef.current = false;
    unmuteIntentUntilRef.current = 0;
    stopMicrophone();
    await toggleSeatMuteDirect(mySeat.seatNumber, true);
  };

  const openRoomUserModal = (targetUserId: string, seatHint?: RoomSeat) => {
    if (!room) return;
    const seatMatch = seatHint || room.seats.find((s) => s.userId === targetUserId);
    const msgMatch = [...room.messages].reverse().find((m) => m.userId === targetUserId);

    const initialUser = seatMatch?.user
      ? {
          id: seatMatch.user.id,
          username: seatMatch.user.username,
          uniqueUid: seatMatch.user.uniqueUid,
          avatarUrl: seatMatch.user.avatarUrl,
          svipLevel: seatMatch.user.svipLevel,
          vipLevel: seatMatch.user.vipLevel,
          userLevel: seatMatch.user.userLevel,
          equippedFrame: seatMatch.user.equippedFrame,
          selectedFrameId: seatMatch.user.selectedFrameId,
          frameEquipped: seatMatch.user.frameEquipped,
          nameColor: seatMatch.user.nameColor,
          gender: seatMatch.user.gender,
          age: seatMatch.user.age,
          bio: seatMatch.user.bio,
          familyName: seatMatch.user.familyName,
          superAdminBadge: Boolean(seatMatch.user.superAdminBadge),
          coinSellerBadge: Boolean(seatMatch.user.coinSellerBadge),
        }
      : targetUserId === room.ownerId
      ? {
          id: room.ownerId,
          username: room.ownerName,
          uniqueUid: room.ownerUid,
          avatarUrl: room.ownerAvatar,
          svipLevel: room.ownerSvip,
          userLevel: room.ownerLevel,
          equippedFrame: room.ownerFrame,
          selectedFrameId: room.ownerSelectedFrameId,
          frameEquipped: room.ownerFrameEquipped,
          nameColor: room.ownerNameColor,
          familyName: room.familyName,
          superAdminBadge: Boolean(room.ownerSuperAdminBadge),
          coinSellerBadge: Boolean(room.ownerCoinSellerBadge),
        }
      : {
          id: targetUserId,
          username: msgMatch?.username || 'Member',
          uniqueUid: targetUserId.replace(/^u_/, ''),
          avatarUrl: msgMatch?.avatarUrl || '',
          svipLevel: Number(msgMatch?.svipLevel || 0),
          vipLevel: Number(msgMatch?.vipLevel || 0),
          userLevel: Number(msgMatch?.userLevel || 1),
          equippedFrame: msgMatch?.equippedFrame,
          frameEquipped: msgMatch?.frameEquipped,
          nameColor: msgMatch?.nameColor,
          superAdminBadge: Boolean(msgMatch?.superAdminBadge),
          coinSellerBadge: Boolean(msgMatch?.coinSellerBadge),
        };

    setInspectedUser(initialUser);
    setInspectedFollowState({ isFollowing: false, loading: true });
    api
      .getUser(targetUserId)
      .then((res) => {
        setInspectedUser((prev) =>
          prev && prev.id === targetUserId
            ? {
                id: res.user.id,
                username: res.user.username,
                uniqueUid: res.user.uniqueUid,
                avatarUrl: res.user.avatarUrl,
                svipLevel: res.user.svipLevel,
                vipLevel: res.user.vipLevel,
                userLevel: res.user.userLevel,
                equippedFrame: res.user.equippedFrame,
                selectedFrameId: res.user.selectedFrameId,
                frameEquipped: res.user.frameEquipped,
                nameColor: res.user.nameColor,
                gender: res.user.gender,
                age: res.user.age,
                bio: res.user.bio,
                familyName: res.user.familyName,
                superAdminBadge: Boolean(res.user.superAdminBadge),
                coinSellerBadge: Boolean(res.user.coinSellerBadge),
                officialBadgeActive: Boolean(res.user.officialBadgeActive),
                csBadgeActive: Boolean(res.user.csBadgeActive),
                guideBadgeActive: Boolean(res.user.guideBadgeActive),
                followersCount: res.user.followersCount,
                followingCount: res.user.followingCount,
                visitorsCount: res.user.visitorsCount,
                medals: res.user.medals,
                showcase: res.user.showcase,
              }
            : prev
        );
        setInspectedFollowState({
          isFollowing: Boolean(res.user.isFollowing),
          followersCount: res.user.followersCount,
          loading: false,
        });
      })
      .catch(() => {
        setInspectedFollowState((prev) => ({ ...prev, loading: false }));
      });
  };

  const handleToggleFollowInspected = async () => {
    if (!inspectedUser || inspectedUser.id === currentUser.id) return;
    try {
      const res = await api.toggleFollow(inspectedUser.id);
      setInspectedFollowState({
        isFollowing: res.isFollowing,
        followersCount: res.user.followersCount,
        loading: false,
      });
      showToast(
        res.isFollowing
          ? `Followed ${inspectedUser.username}`
          : `Unfollowed ${inspectedUser.username}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update follow status');
    }
  };

  const handleSeatClick = (seat: RoomSeat) => {
    if (!room) return;
    if (seat.user) {
      openRoomUserModal(seat.user.id, seat);
      return;
    }
    if (seat.seatNumber === 1 && room.ownerId !== currentUser.id) {
      showToast('Top Mic No.1 is reserved exclusively for the Room Owner.');
      return;
    }
    if (canModerate) {
      setEmptySeatAction(seat);
      return;
    }
    if (seat.isLocked) {
      showToast(`Seat No.${seat.seatNumber} is locked by Host/Admin.`);
      return;
    }
    if (room.micPermission === 'invite') {
      showToast('This room currently requires Host/Admin invite to take a mic.');
      return;
    }
    void takeSeatDirect(seat.seatNumber);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed || !room) return;
    if (room.chatPermission === 'seated' && !mySeat && !canModerate) {
      showToast('Only seated users can chat right now.');
      return;
    }
    wsClient.send('room:chat', { roomId, message: trimmed });
    setChatText('');
    setEmojiOpen(false);
  };

  const executeGiftSend = async (opts: {
    gift: GiftItem;
    targetId: string;
    sendToAllMics: boolean;
    quantity: number;
    comboCount: number;
    closeDrawer: boolean;
  }) => {
    if (!room || sendingGift) return;
    const isRoomPrivileged =
      room.ownerId === currentUser.id ||
      currentUser.role === 'admin' ||
      room.roles.some((r) => r.userId === currentUser.id);
    if (room.giftPermission === 'off' && !isRoomPrivileged) {
      showToast('Gifts are currently disabled in this room.');
      return;
    }
    if (room.giftPermission === 'seated' && !isRoomPrivileged && !mySeat) {
      showToast('Only seated speakers can send gifts in this room.');
      return;
    }

    const activeMicSpeakers = seatedParticipants.filter(
      (s) => s.user && s.user.id !== 'u_support' && s.user.id !== 'u_admin'
    );
    if (opts.sendToAllMics && activeMicSpeakers.length === 0) {
      showToast('No speakers are currently seated on mic.');
      return;
    }

    const isSystemOwner = room.ownerId === 'u_support' || room.ownerId === 'u_admin';
    const fallbackSeated =
      activeMicSpeakers.find((s) => s.user && s.user.id !== currentUser.id)?.user?.id ||
      activeMicSpeakers[0]?.user?.id ||
      '';
    const resolvedTargetId = opts.sendToAllMics
      ? ''
      : opts.targetId || (isSystemOwner ? fallbackSeated : room.ownerId);

    if (!opts.sendToAllMics && (!resolvedTargetId || resolvedTargetId === 'u_support' || resolvedTargetId === 'u_admin')) {
      showToast('Select a seated user or All Mics to send a gift.');
      return;
    }

    const targetLabel = opts.sendToAllMics
      ? `All Mics (${activeMicSpeakers.length})`
      : resolvedTargetId === room.ownerId
      ? room.ownerName
      : activeMicSpeakers.find((s) => s.user?.id === resolvedTargetId)?.user?.username || 'Speaker';

    setSendingGift(true);
    try {
      const res = await api.sendGift({
        roomId: room.id,
        receiverId: opts.sendToAllMics ? undefined : resolvedTargetId,
        sendToAllMics: opts.sendToAllMics,
        comboCount: opts.comboCount,
        giftId: opts.gift.id,
        quantity: opts.quantity,
        pkSide: room.pkActive ? pkSide : undefined,
      });
      onUpdateUser(res.user);
      setRoom(res.room);
      if (res.rocketLaunch) {
        setGiftDrawerOpen(false);
        enqueueRocketLaunchEvent(res.rocketLaunch);
      } else if (opts.closeDrawer) {
        setGiftDrawerOpen(false);
      }
      // Keep live 5-second rapid-tap Combo button active on stage
      setGiftCombo({
        gift: opts.gift,
        targetId: resolvedTargetId,
        sendToAllMics: opts.sendToAllMics,
        targetLabel: res.allMics ? `All Mics (${res.recipientCount || activeMicSpeakers.length})` : targetLabel,
        quantity: opts.quantity,
        comboCount: opts.comboCount,
        expiresAt: Date.now() + 5000,
      });

      if (res.isLucky) {
        if ((res.luckyMultiplier || 0) > 0) {
          showToast(
            `🍀 LUCKY ${res.luckyMultiplier}x BACKUP! +${Number(res.luckyBackupCoins || 0).toLocaleString()} Coins returned!`
          );
        } else {
          showToast('🍀 Lucky Gift Sent! Tap COMBO to roll again!');
        }
      } else if (res.leveledUp) {
        setLevelUpBanner({
          previousLevel: res.previousLevel,
          newLevel: res.newLevel,
          expEarned: res.expEarned,
        });
        window.setTimeout(() => {
          setLevelUpBanner(null);
        }, 4200);
      } else if (res.allMics) {
        showToast(
          `🎙️ Sent ${opts.gift.name} ×${opts.quantity} to All ${res.recipientCount || activeMicSpeakers.length} Mics${
            opts.comboCount > 1 ? ` (COMBO ×${opts.comboCount})` : ''
          }!`
        );
      } else if (opts.comboCount > 1) {
        showToast(`🔥 Gift COMBO ×${opts.comboCount}! +${res.expEarned.toLocaleString()} EXP`);
      } else if (res.expEarned) {
        showToast(`+${res.expEarned.toLocaleString()} EXP earned! (Lv.${res.user.userLevel})`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send gift');
    } finally {
      setSendingGift(false);
    }
  };

  const handleSendGift = async (keepDrawerOpenForCombo = false) => {
    if (!selectedGift || !room || sendingGift) return;
    const isAllMics = giftTargetId === ALL_MICS_TARGET;
    const sameComboChain =
      giftCombo &&
      giftCombo.expiresAt > Date.now() &&
      giftCombo.gift.id === selectedGift.id &&
      giftCombo.sendToAllMics === isAllMics &&
      (isAllMics || giftCombo.targetId === giftTargetId) &&
      giftCombo.quantity === giftQty;
    const nextCombo = sameComboChain ? giftCombo.comboCount + 1 : 1;
    await executeGiftSend({
      gift: selectedGift,
      targetId: isAllMics ? '' : giftTargetId,
      sendToAllMics: isAllMics,
      quantity: giftQty,
      comboCount: nextCombo,
      closeDrawer: !keepDrawerOpenForCombo,
    });
  };

  const handleTapFloatingCombo = async () => {
    if (!giftCombo || sendingGift) return;
    await executeGiftSend({
      gift: giftCombo.gift,
      targetId: giftCombo.targetId,
      sendToAllMics: giftCombo.sendToAllMics,
      quantity: giftCombo.quantity,
      comboCount: giftCombo.comboCount + 1,
      closeDrawer: false,
    });
  };

  const handleCustomGiftFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 14 * 1024 * 1024) {
      showToast('Custom gift file must be smaller than 14MB.');
      return;
    }
    const isVideo = file.type.startsWith('video/');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      if (isVideo) {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.src = dataUrl;
        probe.onloadedmetadata = () => {
          const dur = Number(probe.duration || 0);
          if (Number.isFinite(dur) && dur > 8.1) {
            showToast(`Video is ${dur.toFixed(1)}s. Custom gift video must be 8 seconds or less.`);
            return;
          }
          setCustomGiftType('video');
          setCustomGiftDuration(dur || 8);
          setCustomGiftDataUrl(dataUrl);
        };
        probe.onerror = () => {
          showToast('Unsupported video format. Use MP4 or WebM with sound.');
        };
      } else {
        setCustomGiftType('image');
        setCustomGiftDuration(0);
        setCustomGiftDataUrl(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateCustomGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingCustomGift) return;
    if (customGiftName.trim().length < 2) {
      showToast('Enter a custom gift name (2–28 characters).');
      return;
    }
    if (!customGiftDataUrl) {
      showToast('Please select a photo or <= 8s video with sound.');
      return;
    }
    const hasPrivilege = Number(currentUser.customGiftPrivilegeUntil || 0) > Date.now();
    const creationCost = hasPrivilege ? 0 : customGiftConfig.creationCostCoins;
    if (creationCost > 0 && currentUser.coins < creationCost) {
      showToast(`Creating a custom gift costs ${creationCost.toLocaleString()} Coins.`);
      return;
    }
    setCreatingCustomGift(true);
    try {
      const safeSendPrice = Math.max(50_000, Math.min(10_000_000, Math.trunc(Number(customGiftSendPrice || 500_000))));
      const res = await api.createCustomGift({
        name: customGiftName.trim(),
        mediaType: customGiftType,
        dataUrl: customGiftDataUrl,
        durationSeconds: customGiftType === 'video' ? customGiftDuration : undefined,
        sendPrice: safeSendPrice,
      });
      onUpdateUser(res.user);
      setGifts((prev) => [res.gift, ...prev]);
      setSelectedGift(res.gift);
      setGiftTab('Customized');
      setCustomGiftModalOpen(false);
      setCustomGiftName('');
      setCustomGiftDataUrl('');
      setCustomGiftDuration(0);
      showToast(`Custom Gift "${res.gift.name}" created & added!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create custom gift');
    } finally {
      setCreatingCustomGift(false);
    }
  };

  const handlePlaceQuickBet = async (choice: string) => {
    if (!room) return;
    if (roomGameState && roomGameState.phase !== 'betting') {
      showToast('Round ended — showing 2s results, next 13s round starting!');
      return;
    }
    const rawStake = Math.trunc(Number(quickBetChip || 0));
    if (!Number.isFinite(rawStake) || rawStake < 50_000 || rawStake > 10_000_000) {
      showToast('Bet must be between 50,000 and 10,000,000 Coins.');
      return;
    }
    const stake = Math.max(50_000, Math.min(10_000_000, rawStake));
    if (currentUser.coins < stake) {
      showToast('Insufficient coins for this bet. Recharge in Wallet!');
      return;
    }
    setPlacingRoomBet(true);
    try {
      const res = await api.placeRoomGameBet(room.id, stake, choice);
      setRoomGameState(res.gameState);
      if (res.user) onUpdateUser(res.user);
      playArcadeTone(!speakerMuted, 720, 0.06, 'triangle', 0.05);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to place bet');
    } finally {
      setPlacingRoomBet(false);
    }
  };

  const openContributions = async (period: 'daily' | 'weekly' | 'monthly' = contribPeriod) => {
    setContribPeriod(period);
    setContribOpen(true);
    try {
      const res = await api.getRoomContributions(roomId, period);
      setContributors(res.contributors);
    } catch {
      setContributors([]);
    }
  };

  const openVisitorsSheet = async () => {
    setVisitorsOpen(true);
    setLoadingVisitors(true);
    try {
      const res = await api.getRoomVisitors(roomId);
      setVisitors(res.visitors || []);
      setRoom((prev) => (prev ? { ...prev, listenerCount: res.listenerCount } : prev));
    } catch {
      // Keep live WS visitors list if HTTP refresh fails
    } finally {
      setLoadingVisitors(false);
    }
  };

  const openCoinsJar = async () => {
    setCoinsJarOpen(true);
    try {
      const res = await api.getRoomCoinsJar(roomId);
      setCoinsJarData({ coinsJar: res.coinsJar, tasks: res.tasks });
    } catch {
      // ignore
    }
  };

  const openRocketModal = async () => {
    setRocketRulesOpen(false);
    setRocketModalOpen(true);
    setLoadingRocketStatus(true);
    try {
      const res = await api.getRoomRocketStatus(roomId);
      setRocketStatusData(res);
    } catch {
      // keep previous status if offline temporarily
    } finally {
      setLoadingRocketStatus(false);
    }
  };

  const handleManualRocketLaunch = async () => {
    if (launchingManualRocket) return;
    setLaunchingManualRocket(true);
    try {
      const res = await api.launchReadyRocket(roomId);
      if (res.launchEvent) {
        enqueueRocketLaunchEvent(res.launchEvent);
        showToast(`🚀 LV${res.launchEvent.rocketTier || 1} Rocket launched!`);
      } else {
        showToast('Rocket launch triggered.');
      }
      if (res.status) {
        setRocketStatusData(res.status);
      } else {
        const status = await api.getRoomRocketStatus(roomId);
        setRocketStatusData(status);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to launch rocket yet');
    } finally {
      setLaunchingManualRocket(false);
    }
  };

  const handleClaimJarTask = async (taskKey: string) => {
    try {
      const res = await api.claimTask(taskKey);
      onUpdateUser(res.user);
      showToast('Room task reward claimed!');
      openCoinsJar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to claim task');
    }
  };

  const handleShareAction = async (platform: string) => {
    const shareUrl = `${window.location.origin}/?room=${roomId}&ref=${encodeURIComponent(currentUser.uniqueUid)}`;
    if (platform === 'Invite Users') {
      setShareOpen(false);
      setInviteUsersOpen(true);
      return;
    }
    if (platform === 'Copy Link') {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    }
    if (platform === 'Friend') {
      setFriendInviteOpen(true);
      try {
        const res = await api.getFriendRequests();
        setInviteCandidates(res.friends);
      } catch {
        setInviteCandidates([]);
      }
      return;
    }
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    try {
      await api.claimInviteShareBonus();
    } catch {
      // ignore
    }
    showToast(`Link copied for ${platform}! Earn 7 Lakh Coins when your friend registers via your link.`);
    setShareOpen(false);
  };

  const handleInviteFriend = async (friendId: string, name: string) => {
    try {
      await api.inviteToRoom(roomId, friendId);
      showToast(`Invited ${name} to join the room!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to invite friend');
    }
  };

  const handleStartPk = async () => {
    if (!room) return;
    try {
      const res = await api.startPkBattle(room.id, pkOpponent || 'Royal Challengers');
      setRoom(res.room);
      setPkModalOpen(false);
      showToast('PK Battle started!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start PK');
    }
  };

  const handleUnlockPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    try {
      await api.verifyRoomPassword(roomId, roomPasswordInput);
      setPasswordUnlocked(true);
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Incorrect room password');
    }
  };

  if (ejectedInfo) {
    return (
      <div className="animate-room-enter min-h-screen bg-[#0c071b] flex items-center justify-center p-4">
        <div className="max-w-sm w-full rounded-3xl bg-[#190c33] border border-rose-500/40 p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-300 flex items-center justify-center mx-auto">
            <DoorOpen className="w-6 h-6" />
          </div>
          <div className="text-lg font-extrabold text-white">
            Kicked from Room (24 Hours)
          </div>
          <p className="text-xs text-slate-300">{ejectedInfo.reason}</p>
          <button
            type="button"
            onClick={onExit}
            className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-extrabold"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="animate-room-enter min-h-screen bg-[#0c071b] flex items-center justify-center p-4">
        <div className="max-w-sm w-full rounded-3xl bg-[#190c33] border border-fuchsia-500/30 p-6 text-center space-y-4">
          <div className="text-lg font-extrabold text-white">Room Unavailable</div>
          <p className="text-xs text-slate-300">{errorMsg}</p>
          <button
            type="button"
            onClick={onExit}
            className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-extrabold"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="animate-room-enter min-h-[100dvh] bg-[#0c071b] flex items-center justify-center text-slate-300 text-sm">
        Connecting to RUMI STAR live stage...
      </div>
    );
  }

  if (room.hasPassword && !passwordUnlocked) {
    return (
      <div className="animate-room-enter min-h-screen bg-[#0a0618] flex items-center justify-center p-4">
        <form
          onSubmit={handleUnlockPassword}
          className="max-w-sm w-full rounded-3xl bg-[#180d31] border border-amber-400/30 p-6 space-y-4 shadow-2xl"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/20 flex items-center justify-center text-amber-300">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white">{room.title}</div>
              <div className="text-[11px] text-slate-400">ID:{room.ownerUid} • Locked Room</div>
            </div>
          </div>
          {passwordError && (
            <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3 py-2">
              {passwordError}
            </div>
          )}
          <input
            type="password"
            value={roomPasswordInput}
            onChange={(e) => setRoomPasswordInput(e.target.value)}
            placeholder="Enter room password..."
            required
            className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onExit}
              className="flex-1 py-2.5 rounded-xl bg-white/10 text-xs font-bold text-slate-200"
            >
              Leave
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-extrabold"
            >
              Unlock Room
            </button>
          </div>
        </form>
      </div>
    );
  }

  const activeTheme = getRoomTheme(room.themeId);
  const seatedParticipants = room.seats.filter((s) => s.user);
  const filteredGifts = (() => {
    const byTab = gifts.filter((g) => {
      if (giftTab === 'Gifts') {
        return (
          g.category === 'Gifts' ||
          g.category === 'Hot' ||
          g.category === 'Special' ||
          Boolean(g.video_url)
        );
      }
      return g.category.toLowerCase() === giftTab.toLowerCase();
    });
    const list = byTab.length > 0 ? [...byTab] : [...gifts];
    if (giftTab === 'Gifts') {
      list.sort((a, b) => (Boolean(b.video_url) ? 1 : 0) - (Boolean(a.video_url) ? 1 : 0));
    }
    return list;
  })();

  const pkTotal = Math.max(1, room.pkScoreA + room.pkScoreB);
  const pkPercentA = Math.round((room.pkScoreA / pkTotal) * 100);

  return (
    <div
      style={lockedViewportHeight > 0 ? { height: `${lockedViewportHeight}px`, maxHeight: `${lockedViewportHeight}px` } : undefined}
      className="animate-room-enter relative flex-1 h-full flex flex-col overflow-hidden bg-[#0a0819] text-white select-none"
    >
      {/* Mounted Remote WebRTC Audio Container (ensures reliable mobile iOS/Android playback) */}
      <div ref={remoteAudioContainerRef} className="sr-only" aria-hidden="true" />
      {/* Room Theme Animated Background */}
      {activeTheme.image ? (
        <>
          <div
            className="absolute inset-0 bg-cover bg-center opacity-65 transition-all duration-500"
            style={{ backgroundImage: `url('${activeTheme.image}')` }}
          />
          <div className={`absolute inset-0 ${activeTheme.stageOverlay} transition-all duration-500`} />
          <div className={activeTheme.animatedBgClass} aria-hidden="true" />
        </>
      ) : (
        <>
          <div className={`absolute inset-0 ${activeTheme.stageOverlay} transition-all duration-500`} />
          <div className={activeTheme.animatedBgClass} aria-hidden="true" />
        </>
      )}

      {/* Party Mode Audio-Reactive Visualizer Overlay */}
      <PartyVisualizerOverlay
        enabled={partyMode}
        audioActive={partyHoldActive}
        bands={hasLocalAudio ? fxBands : hasRemoteSpeaking ? remotePartyBands : fxBands}
        intensity={
          hasLocalAudio
            ? Math.min(1, localAudioLevel * 1.45)
            : hasRemoteSpeaking
            ? Math.min(1, remotePartyBands.reduce((a, b) => a + b, 0) / 12)
            : 0
        }
      />

      {/* Full-Screen Cinematic VIP 1 to VIP 8 Room Entry Overlay (Suppressed While Game Dashboard Open or Blocked) */}
      <VipEntryOverlay
        entry={
          gamesDrawerOpen ||
          !roomEffectPrefs.roomEntryEffects ||
          (activeVipEntry?.equippedVehicle && !roomEffectPrefs.vehicleEffect)
            ? null
            : activeVipEntry
        }
        vipCatalog={vipEntriesCatalog}
        soundEnabled={!speakerMuted && currentUser.entryPlaySound !== false}
        userVolume={currentUser.entrySoundVolume ?? 0.85}
        onComplete={handleVipEntryComplete}
      />

      {/* Synchronized 100 Energy 3D Rocket Launch & 2-Second Reward Popup */}
      <RocketLaunchOverlay
        event={roomEffectPrefs.rocketEffect ? activeRocketLaunch : null}
        currentUserId={currentUser.id}
        soundEnabled={!speakerMuted}
        hideVisuals={gamesDrawerOpen || !roomEffectPrefs.rocketEffect}
        onComplete={handleRocketLaunchComplete}
      />

      {/* Winged VIP / SVIP Room Entry Frame Banner */}
      {svipEntryBanner &&
        !activeVipEntry &&
        !gamesDrawerOpen &&
        roomEffectPrefs.roomEntryEffects &&
        (!svipEntryBanner.equippedVehicle || roomEffectPrefs.vehicleEffect) && (
        <div className="fixed inset-x-0 top-12 z-50 max-w-lg mx-auto flex flex-col items-center px-3 pointer-events-none">
          <div className="animate-svip-entry flex flex-col items-center w-full max-w-[300px]">
            <VipWingedBannerPreview
              vipLevel={Math.max(1, Math.min(8, svipEntryBanner.svipLevel || 1))}
              src={svipEntryBanner.avatarUrl}
              name={svipEntryBanner.username}
              className="w-[240px] sm:w-[270px] -mb-3"
            />
            <div
              className={`relative z-30 px-3.5 py-1 rounded-full bg-gradient-to-r ${
                svipEntryBanner.equippedVehicle === 'vehicle_weekly_champ_1'
                  ? 'from-amber-500/95 via-rose-600/95 to-purple-700/95'
                  : getSvipVisualTheme(svipEntryBanner.svipLevel).entryBannerBg
              } border ${getSvipVisualTheme(svipEntryBanner.svipLevel).entryBorder} shadow-2xl flex items-center gap-2`}
            >
              <span className="px-1.5 py-0.2 rounded-full bg-black/50 text-amber-200 text-[9px] font-black whitespace-nowrap">
                {svipEntryBanner.equippedVehicle === 'vehicle_weekly_champ_1'
                  ? '🐉 #1 Weekly Champion'
                  : `${getSvipVisualTheme(svipEntryBanner.svipLevel).mascot} SVIP ${svipEntryBanner.svipLevel}`}
              </span>
              <span className="text-[11px] font-black text-white drop-shadow truncate max-w-[115px]">
                {svipEntryBanner.username}
              </span>
              <span className="text-[9.5px] font-bold text-amber-100 whitespace-nowrap">
                entered!
              </span>
            </div>
          </div>
        </div>
      )}

      {/* One-tap Room Speaker Audio Unlock Banner (when browser blocks autoplay before tap) */}
      {audioUnlockNeeded && !speakerMuted && (
        <div className="fixed inset-x-0 top-14 z-50 max-w-lg mx-auto flex justify-center px-4">
          <button
            type="button"
            onClick={() => unlockRoomAudio()}
            className="px-4 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black shadow-xl border border-emerald-200 flex items-center gap-1.5 animate-pulse"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Tap to Enable Clear Room Voice Audio
          </button>
        </div>
      )}

      {/* One-tap Mobile/WebView Mic Permission & Activation Pill when seated unmuted or on mic error */}
      {!micEnabled && ((mySeat && !mySeat.isMuted) || Boolean(micErrorMessage)) && (
        <div
          className={`fixed inset-x-0 ${
            audioUnlockNeeded && !speakerMuted ? 'top-24' : 'top-14'
          } z-50 max-w-lg mx-auto flex flex-col items-center gap-1.5 px-4`}
        >
          <button
            type="button"
            onClick={() => void handleToggleMyMic()}
            className={`px-4 py-1.5 rounded-full text-xs font-black shadow-xl border flex items-center gap-1.5 ${
              micPermissionStatus === 'denied' || micPermissionStatus === 'insecure' || micPermissionStatus === 'unsupported'
                ? 'bg-rose-500 hover:bg-rose-400 text-white border-rose-200'
                : 'bg-amber-400 hover:bg-amber-300 text-black border-amber-100 animate-pulse'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            {micPermissionStatus === 'insecure'
              ? 'HTTPS Required for Microphone'
              : micPermissionStatus === 'unsupported'
              ? 'Microphone Unsupported in This WebView'
              : micPermissionStatus === 'denied'
              ? 'Mic Permission Denied — Allow & Tap to Retry'
              : 'Tap to Activate Microphone'}
          </button>
          {micErrorMessage && (
            <div className="max-w-sm px-3 py-1.5 rounded-2xl bg-black/85 border border-rose-400/45 text-[11px] font-semibold text-rose-100 text-center shadow-lg flex items-center gap-2">
              <span>{micErrorMessage}</span>
              <button
                type="button"
                onClick={() => setMicErrorMessage('')}
                aria-label="Dismiss microphone error"
                className="p-0.5 rounded-full hover:bg-white/10 text-rose-200 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ID Level Up Celebration Banner */}
      {levelUpBanner && !gamesDrawerOpen && (
        <div className="fixed inset-x-0 top-28 z-50 max-w-lg mx-auto flex justify-center px-4 pointer-events-none">
          <div className="animate-bounce px-5 py-2.5 rounded-3xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 border-2 border-amber-200/80 shadow-2xl text-center">
            <div className="text-xs font-black text-white">
              🎉 ID LEVEL UP! Lv.{levelUpBanner.previousLevel} → Lv.{levelUpBanner.newLevel}
            </div>
            <div className="text-[10px] font-bold text-amber-100">
              +{levelUpBanner.expEarned.toLocaleString()} EXP from sending gifts!
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Video Gift (Hidden Audio-Only When Playing Games so Bets Are Never Blocked!) */}
      {activeAnimation && roomEffectPrefs.giftEffect && activeAnimation.gift.video_url && gamesDrawerOpen ? (
        <video
          ref={giftVideoRef}
          key={activeAnimation.id}
          src={activeAnimation.gift.video_url}
          autoPlay
          playsInline
          preload="auto"
          muted
          onEnded={() => advanceActiveAnimation(activeAnimation.id)}
          onError={() => advanceActiveAnimation(activeAnimation.id)}
          aria-hidden="true"
          className="fixed top-0 left-0 w-1 h-1 opacity-[0.001] pointer-events-none"
        />
      ) : activeAnimation && roomEffectPrefs.giftEffect && activeAnimation.gift.video_url && !gamesDrawerOpen ? (
        <div className="fixed inset-0 z-[80] bg-transparent pointer-events-none flex flex-col items-center justify-center overflow-hidden">
          <TransparentVideoGift
            key={activeAnimation.id}
            src={activeAnimation.gift.video_url}
            muted={speakerMuted}
            keyMode={getVideoGiftKeyMode(activeAnimation.gift.id, activeAnimation.gift.video_url)}
            giftId={activeAnimation.gift.id}
            giftName={activeAnimation.gift.name}
            coinPrice={activeAnimation.gift.coin_price}
            videoRef={giftVideoRef}
            onEnded={() => advanceActiveAnimation(activeAnimation.id)}
            onError={() => advanceActiveAnimation(activeAnimation.id)}
            onSoundBlocked={() => setVideoSoundBlocked(true)}
          />

          {/* Top Gift & Skip Controls */}
          <div className="absolute top-4 inset-x-4 flex items-center justify-between gap-2 z-10 pointer-events-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-amber-300/60 text-xs font-black text-amber-200 shadow-lg">
              {activeAnimation.gift.category === 'CP' && (
                <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-rose-500 to-fuchsia-500 text-[9px] font-black text-white uppercase tracking-wider">
                  CP
                </span>
              )}
              <span>✨ {activeAnimation.gift.name}</span>
              <span>×{activeAnimation.quantity || 1}</span>
              {activeAnimation.allMics && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-400 text-black text-[9px] font-black">
                  ALL MICS
                </span>
              )}
              {(activeAnimation.comboCount || 1) > 1 && (
                <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-300 to-orange-500 text-black text-[9px] font-black">
                  COMBO ×{activeAnimation.comboCount}
                </span>
              )}
              <span className="text-yellow-300 tabular-nums">
                · {((activeAnimation.gift.coin_price || 0) * (activeAnimation.quantity || 1) * (activeAnimation.recipientCount || 1)).toLocaleString()} Coins
              </span>
            </div>
            <div className="flex items-center gap-2">
              {videoSoundBlocked && !speakerMuted && (
                <button
                  type="button"
                  onClick={() => {
                    unlockArcadeAudio();
                    const v = giftVideoRef.current;
                    if (activeAnimation.gift.video_url) {
                      void playVideoGiftRealAudio(activeAnimation.gift.video_url, true, {
                        giftId: activeAnimation.gift.id,
                        giftName: activeAnimation.gift.name,
                        coinPrice: activeAnimation.gift.coin_price,
                        offsetSec: v?.currentTime || 0,
                        volume: 0.32,
                      }).then((handled) => {
                        if (!handled && v) {
                          v.muted = false;
                          v.volume = 0.26;
                          v.play().catch(() => {});
                        }
                      });
                    }
                    setVideoSoundBlocked(false);
                  }}
                  className="px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black shadow-lg animate-pulse"
                >
                  🔊 Tap for Sound
                </button>
              )}
              <button
                type="button"
                onClick={() => advanceActiveAnimation(activeAnimation.id)}
                className="w-9 h-9 rounded-full bg-black/70 hover:bg-black/90 border border-white/25 text-white flex items-center justify-center"
                aria-label="Close Video Gift"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Bottom Sender -> Receiver Banner */}
          <div className="absolute bottom-8 inset-x-4 flex justify-center pointer-events-none z-10">
            <div className="flex items-center justify-center gap-3 bg-black/70 backdrop-blur-md rounded-2xl px-4 py-2.5 border border-amber-300/50 shadow-2xl">
              <div className="flex items-center gap-1.5 min-w-0">
                <VideoVipFrame
                  src={activeAnimation.senderAvatar}
                  name={activeAnimation.senderName}
                  svipLevel={activeAnimation.senderSvipLevel}
                  equippedFrame={activeAnimation.senderEquippedFrame}
                  frameEquipped={activeAnimation.senderFrameEquipped}
                  size="xs"
                  showBadge={false}
                />
                <span className="text-xs font-extrabold text-amber-200 truncate max-w-[110px]">
                  {activeAnimation.senderName}
                </span>
              </div>
              <span className="text-sm font-black text-rose-400 shrink-0">→</span>
              <div className="flex items-center gap-1.5 min-w-0">
                <VideoVipFrame
                  src={activeAnimation.receiverAvatar}
                  name={activeAnimation.receiverName}
                  svipLevel={activeAnimation.receiverSvipLevel}
                  equippedFrame={activeAnimation.receiverEquippedFrame}
                  frameEquipped={activeAnimation.receiverFrameEquipped}
                  size="xs"
                  showBadge={false}
                />
                <span className="text-xs font-extrabold text-cyan-200 truncate max-w-[110px]">
                  {activeAnimation.receiverName}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : activeAnimation && roomEffectPrefs.giftEffect && !gamesDrawerOpen ? (
        <div className="fixed inset-0 z-50 max-w-2xl mx-auto flex items-center justify-center px-3 pointer-events-none overflow-hidden">
          <div className="animate-gift-stage-6s relative w-full max-w-[360px] rounded-[28px] bg-gradient-to-br from-[#2a0a4a]/92 via-[#6b115d]/90 to-[#8a2b0d]/92 border-2 border-amber-300/80 shadow-[0_20px_70px_rgba(251,191,36,0.45)] backdrop-blur-md p-4 text-center">
            {/* Orbiting Sparkles */}
            <Sparkles className="animate-sparkle-twinkle absolute top-2.5 left-4 w-5 h-5 text-amber-200" />
            <Sparkles
              style={{ animationDelay: '350ms' }}
              className="animate-sparkle-twinkle absolute top-3 right-5 w-4 h-4 text-fuchsia-200"
            />
            <Sparkles
              style={{ animationDelay: '700ms' }}
              className="animate-sparkle-twinkle absolute bottom-3 left-6 w-4 h-4 text-cyan-200"
            />
            <Sparkles
              style={{ animationDelay: '500ms' }}
              className="animate-sparkle-twinkle absolute bottom-2.5 right-6 w-5 h-5 text-yellow-200"
            />

            {/* Large Floating 3D Gift Asset framed with ornamental luxury Gift Frame */}
            <div className="flex justify-center mb-2">
              <div className="relative w-32 h-32 flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full animate-spin-360"
                  style={{
                    background:
                      (activeAnimation.gift.coin_price || 0) >= 50000
                        ? 'conic-gradient(from 0deg, #fde047, #f97316, #ec4899, #a855f7, #fde047)'
                        : 'conic-gradient(from 0deg, #fbbf24, transparent 35%, #ffffff 50%, #f472b6 75%, transparent 92%, #fbbf24)',
                    maskImage: 'radial-gradient(circle, transparent 62%, #000000 66%)',
                    WebkitMaskImage: 'radial-gradient(circle, transparent 62%, #000000 66%)',
                    opacity: 0.9,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-1 rounded-full border border-amber-300/60 shadow-[0_0_24px_rgba(251,191,36,0.45)]"
                />
                <GiftVisual
                  icon={activeAnimation.gift.icon}
                  videoUrl={activeAnimation.gift.video_url}
                  name={activeAnimation.gift.name}
                  className="relative z-10 animate-gift-float-3d w-24 h-24 text-6xl"
                />
              </div>
            </div>

            {/* Lucky Gift Backup Badge */}
            {activeAnimation.isLucky && (
              <div
                className={`mb-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black border shadow ${
                  (activeAnimation.luckyMultiplier || 0) > 0
                    ? 'bg-gradient-to-r from-emerald-400 to-amber-300 text-black border-white animate-bounce'
                    : 'bg-white/10 text-slate-200 border-white/20'
                }`}
              >
                {(activeAnimation.luckyMultiplier || 0) > 0
                  ? `🍀 LUCKY ${activeAnimation.luckyMultiplier}x BACKUP! +${Number(
                      activeAnimation.luckyBackupCoins || 0
                    ).toLocaleString()} Coins`
                  : '🍀 Lucky Roll: No Backup This Time'}
              </div>
            )}

            {/* Gift Title, Combo & Coin Value */}
            <div className="flex items-center justify-center gap-1.5 flex-wrap mb-2">
              {activeAnimation.allMics && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-black text-[10px] font-black shadow">
                  🎙️ ALL MICS ({activeAnimation.recipientCount || 1})
                </span>
              )}
              {(activeAnimation.comboCount || 1) > 1 && (
                <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-yellow-300 via-amber-400 to-orange-500 text-black text-[11px] font-black shadow animate-bounce">
                  🔥 COMBO ×{activeAnimation.comboCount}
                </span>
              )}
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-black/50 border border-amber-300/60 text-[11px] font-black text-amber-200 mb-2">
              <span>{activeAnimation.gift.name}</span>
              <span>×{activeAnimation.quantity || 1}</span>
              <span>·</span>
              <span className="text-yellow-300 tabular-nums">
                {((activeAnimation.gift.coin_price || 0) * (activeAnimation.quantity || 1) * (activeAnimation.recipientCount || 1)).toLocaleString()} Coins
              </span>
            </div>

            {/* Sender -> Receiver Profile Showcase */}
            <div className="flex items-center justify-center gap-2.5 bg-black/35 rounded-2xl px-3 py-2 border border-white/10">
              <div className="flex items-center gap-1.5 min-w-0">
                <VideoVipFrame
                  src={activeAnimation.senderAvatar}
                  name={activeAnimation.senderName}
                  svipLevel={activeAnimation.senderSvipLevel}
                  equippedFrame={activeAnimation.senderEquippedFrame}
                  frameEquipped={activeAnimation.senderFrameEquipped}
                  size="xs"
                  showBadge={false}
                />
                <span className="text-xs font-extrabold text-amber-200 truncate max-w-[95px]">
                  {activeAnimation.senderName}
                </span>
              </div>
              <span className="text-xs font-black text-rose-300 shrink-0">→</span>
              <div className="flex items-center gap-1.5 min-w-0">
                <VideoVipFrame
                  src={activeAnimation.receiverAvatar}
                  name={activeAnimation.receiverName}
                  svipLevel={activeAnimation.receiverSvipLevel}
                  equippedFrame={activeAnimation.receiverEquippedFrame}
                  frameEquipped={activeAnimation.receiverFrameEquipped}
                  size="xs"
                  showBadge={false}
                />
                <span className="text-xs font-extrabold text-cyan-200 truncate max-w-[95px]">
                  {activeAnimation.receiverName}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Compact Round Bottom Gift COMBO Button */}
      {giftCombo && !giftDrawerOpen && !gamesDrawerOpen && comboProgress > 0 && (() => {
        const ringR = 25;
        const ringC = 2 * Math.PI * ringR;
        const ringOffset = ringC * (1 - comboProgress);
        return (
          <div className="fixed bottom-16 right-4 sm:right-6 z-[60]">
            <button
              type="button"
              disabled={sendingGift}
              onClick={() => void handleTapFloatingCombo()}
              title={`${giftCombo.gift.name} ×${giftCombo.quantity} → ${giftCombo.targetLabel}`}
              aria-label={`Combo gift ${giftCombo.comboCount}`}
              className={`relative w-14 h-14 rounded-full bg-gradient-to-br from-yellow-300 via-amber-400 to-orange-600 text-[#2b0e00] shadow-[0_6px_22px_rgba(245,158,11,0.7)] active:scale-90 transition-transform flex flex-col items-center justify-center select-none ${
                sendingGift ? 'scale-95 opacity-90' : ''
              }`}
            >
              <svg
                className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
                viewBox="0 0 56 56"
                aria-hidden="true"
              >
                <circle
                  cx="28"
                  cy="28"
                  r={ringR}
                  fill="none"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="3"
                />
                <circle
                  cx="28"
                  cy="28"
                  r={ringR}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="relative z-10 text-[8.5px] font-black uppercase tracking-wider leading-none">
                COMBO
              </span>
              <span className="relative z-10 font-mono text-sm font-black leading-tight tabular-nums">
                ×{giftCombo.comboCount}
              </span>
            </button>
          </div>
        );
      })()}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-16 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
          <div className="px-4 py-2 rounded-full bg-black/85 border border-amber-400/40 text-xs font-bold text-amber-200 shadow-xl">
            {toastMsg}
          </div>
        </div>
      )}

      {/* TOP HEADER — ALWAYS PINNED TOP (ROOM DP, ROOM NAME, SETTINGS, EXIT) */}
      <header className="relative z-30 shrink-0 px-2.5 lg:px-6 py-1.5 sm:py-2 bg-black/45 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-1.5 max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (canEditSettings) {
                setManageTab('theme');
                setManageOpen(true);
              } else {
                setSettingsOpen(true);
              }
            }}
            className="relative shrink-0 w-12 h-12 sm:w-[52px] sm:h-[52px] flex items-center justify-center transition"
            title={canEditSettings ? 'Room Theme & Frame' : room.title}
          >
            {(() => {
              const roomFrameSpec = room.roomFrameId
                ? resolveActiveFrame({ selectedFrameId: room.roomFrameId, frameEquipped: true })
                : null;
              return (
                <>
                  <div
                    className={`overflow-hidden shadow ${
                      roomFrameSpec
                        ? 'w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-amber-300/60'
                        : 'w-11 h-11 sm:w-12 sm:h-12 rounded-xl border border-amber-300/45 hover:border-amber-300'
                    }`}
                  >
                    <img
                      src={room.coverUrl || activeTheme.image || '/src/assets/images/bg_aurora_palace_1794908132663.jpg'}
                      alt={room.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {roomFrameSpec?.assetUrl && (
                    <img
                      src={roomFrameSpec.assetUrl}
                      alt={roomFrameSpec.name}
                      className="pointer-events-none absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)] max-w-none object-contain z-20 drop-shadow-[0_0_8px_rgba(251,191,36,0.65)]"
                    />
                  )}
                </>
              );
            })()}
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-xs sm:text-sm font-extrabold text-white truncate leading-tight">
              {room.title}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-300 leading-tight mt-0.5 overflow-hidden">
              {(room.isOfficial || room.id === 'room_customer_support') && (
                <span className="px-1.5 py-0.2 rounded bg-amber-400/20 border border-amber-400/40 text-amber-200 font-extrabold text-[9px] shrink-0">
                  Official
                </span>
              )}
              {room.ownerId !== 'u_support' && room.ownerUid && (
                <CustomUidPlate
                  uid={room.ownerUid}
                  size="xs"
                  normalClassName="truncate font-semibold text-amber-200/90 shrink-0"
                />
              )}
              <button
                type="button"
                onClick={() => void openVisitorsSheet()}
                aria-label="Room Visitors"
                title="View Real Room Visitors"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-slate-100 shrink-0 tabular-nums transition"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <Users className="w-3 h-3 text-amber-300" />
                <span>{visitors.length}</span>
                {currentUser.svipLevel >= 6 && currentUser.hideOnlineVisitor && (
                  <EyeOff className="w-2.5 h-2.5 text-fuchsia-300" title="Stealth Mode ON" />
                )}
                <span className="hidden xs:inline text-[9px] font-bold text-amber-200/90">Visitors</span>
              </button>
              {room.superMic && (
                <span className="px-1 rounded bg-emerald-500/30 text-emerald-200 font-bold text-[8.5px] shrink-0">
                  SuperMic
                </span>
              )}
              {room.tags &&
                room.tags.slice(0, 2).map((tag) => (
                  <span
                    key={tag}
                    className="hidden sm:inline-block px-1.5 rounded bg-fuchsia-500/25 border border-fuchsia-400/30 text-fuchsia-200 font-semibold text-[8.5px] shrink-0"
                  >
                    #{tag}
                  </span>
                ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(room.ownerId === currentUser.id || currentUser.role === 'admin') && (
            <button
              type="button"
              onClick={() => setMyTargetModalOpen(true)}
              className="h-8 px-2 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/35 transition flex items-center gap-1 text-[10px] font-extrabold whitespace-nowrap shrink-0"
              title="Private Room Owner Target Progress"
              aria-label="My Target"
            >
              <Target className="w-3 h-3 shrink-0" />
              <span className="hidden xs:inline">My Target</span>
            </button>
          )}
          {canModerate && (
            <button
              type="button"
              onClick={() => {
                setManageTab(canEditSettings ? 'theme' : 'users');
                setManageOpen(true);
              }}
              className="h-8 px-2 rounded-full bg-amber-400/20 border border-amber-400/45 text-amber-200 hover:bg-amber-400/30 transition flex items-center gap-1 text-[10px] font-extrabold whitespace-nowrap shrink-0"
              title="Room Admin & Background Themes"
              aria-label="Room Admin"
            >
              <Shield className="w-3 h-3 shrink-0" />
              <span className="hidden xs:inline">Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setExitSheetOpen(true)}
            className="h-8 px-2.5 rounded-full bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 text-rose-100 transition flex items-center gap-1 text-[10px] font-extrabold whitespace-nowrap shrink-0"
            title="Exit, Keep or Share Room"
            aria-label="Exit Room"
          >
            <Power className="w-3.5 h-3.5 shrink-0" />
            <span>Exit</span>
          </button>
        </div>
      </header>

      {/* COMPACT SUB-HEADER: Room Gifting (Millions) + Family Badge + Room Tasks */}
      <div className="relative z-10 shrink-0 px-2.5 lg:px-6 py-1 flex items-center justify-between gap-2 max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => openContributions('daily')}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/45 border border-amber-400/35 text-[10px] sm:text-[11px] font-extrabold text-amber-300 hover:bg-black/65 transition tabular-nums"
            title={`Room Gifting: ${room.totalHeat.toLocaleString()} Coins`}
          >
            <Trophy className="w-3 h-3 text-amber-400 shrink-0" />
            <span>
              {(() => {
                const v = Math.max(0, Number(room.totalHeat || 0));
                if (v === 0) return '0 Million';
                const m = v / 1_000_000;
                if (v >= 10_000) {
                  return `${Number(m.toFixed(m >= 100 ? 1 : 2)).toLocaleString()} Million`;
                }
                return `${v.toLocaleString()}`;
              })()}
            </span>
            <ChevronRight className="w-3 h-3 shrink-0" />
          </button>

          {room.familyName &&
            room.familyName.trim().length > 0 &&
            room.familyName.trim().toUpperCase() !== 'ALI KING' && (
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-emerald-900/90 to-amber-700/80 border border-amber-400/50 text-[10px] font-extrabold text-amber-100 shadow truncate">
                <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 text-black text-[8.5px] font-black flex items-center justify-center shrink-0">
                  {room.familyLevel || 1}
                </span>
                <span className="truncate">{room.familyName}</span>
              </div>
            )}
        </div>

        {/* Compact Room Daily Tasks Button (Coins hidden outside) */}
        <button
          type="button"
          onClick={openCoinsJar}
          className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-violet-900/85 to-amber-700/65 border border-amber-300/40 shadow hover:brightness-110 transition shrink-0"
          title="Open Room Daily Tasks"
        >
          <span className="text-[11px] leading-none">🫙</span>
          <span className="text-[10px] font-extrabold text-amber-100 whitespace-nowrap">Room Tasks</span>
        </button>
      </div>

      {/* LUCKY BAG COMPACT CARD — RIGHT BELOW ROOM SENDING (15s COUNTDOWN + YELLOW OPEN BUTTON) */}
      {activeLuckyBag && activeLuckyBag.status === 'active' && (() => {
        const secsLeft = Math.max(0, Math.ceil((activeLuckyBag.opensAtMs - luckyBagTickMs) / 1000));
        const isOpenReady = secsLeft <= 0;
        const alreadyClaimed = activeLuckyBag.myClaimedCoins !== null;
        return (
          <div className="relative z-20 shrink-0 px-2.5 lg:px-6 pb-1 max-w-5xl w-full mx-auto">
            <div
              className="inline-flex items-center gap-2 rounded-2xl border-[1.5px] border-amber-300/90 px-2.5 py-1.5 shadow-[0_6px_20px_rgba(220,38,38,0.55),0_0_16px_rgba(251,191,36,0.3)]"
              style={{
                background:
                  'linear-gradient(105deg, rgba(153,27,27,0.96) 0%, rgba(220,38,38,0.95) 52%, rgba(234,88,12,0.95) 100%)',
              }}
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-b from-amber-200 via-amber-400 to-orange-600 border border-yellow-100/90 flex items-center justify-center shadow shrink-0">
                <span className="text-lg leading-none drop-shadow">🧧</span>
              </div>
              <div className="leading-tight min-w-0">
                <div className="text-[10.5px] font-display font-black text-amber-100 truncate">
                  Lucky Bag
                </div>
                <div className="text-[10px] font-extrabold text-yellow-200 tabular-nums">
                  🪙 {activeLuckyBag.totalCoins.toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                disabled={claimingLuckyBag}
                onClick={() => void handleQuickOpenLuckyBag()}
                className={`ml-1 px-3 py-1 rounded-full text-[11px] font-display font-black tracking-wide tabular-nums transition active:scale-95 shrink-0 ${
                  alreadyClaimed
                    ? 'bg-emerald-500/90 text-white border border-emerald-200/80'
                    : isOpenReady
                    ? 'bg-gradient-to-b from-yellow-200 via-yellow-400 to-amber-500 text-slate-950 border border-yellow-100 shadow-[0_0_14px_rgba(250,204,21,0.95)] animate-pulse'
                    : 'bg-black/45 text-yellow-300 border border-yellow-300/75'
                }`}
              >
                {claimingLuckyBag
                  ? '...'
                  : alreadyClaimed
                  ? `+${activeLuckyBag.myClaimedCoins!.toLocaleString()}`
                  : isOpenReady
                  ? 'OPEN'
                  : `${secsLeft}s`}
              </button>
            </div>
          </div>
        );
      })()}

      {/* LIVE PK BAR */}
      {room.pkActive && (
        <div className="relative z-10 shrink-0 max-w-5xl w-full mx-auto px-2.5 lg:px-6 my-0.5">
          <div className="rounded-2xl bg-black/55 border border-rose-400/35 px-2.5 py-1.5 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-extrabold">
              <span className="text-sky-300 truncate">
                {room.ownerName} • {room.pkScoreA.toLocaleString()}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white shrink-0">
                PK {Math.floor(pkSecondsLeft / 60)}:{String(pkSecondsLeft % 60).padStart(2, '0')}
              </span>
              <span className="text-rose-300 truncate">
                {room.pkScoreB.toLocaleString()} • {room.pkOpponentName}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-rose-500 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-indigo-500 transition-all duration-300"
                style={{ width: `${pkPercentA}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* RESPONSIVE NO-SCROLL STAGE: MIC GRID + INTERNAL SCROLL CHAT */}
      <div className="relative z-10 flex-1 min-h-0 max-w-5xl w-full mx-auto px-2.5 lg:px-6 flex flex-col lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start overflow-hidden">
      {/* OWNER EXCLUSIVE TOP MIC #1 + REDESIGNED MIC GRID (CLEAN USERNAMES ONLY) */}
      <div className="w-full pt-0.5 lg:col-span-7 shrink-0">
        {(() => {
          const topOwnerSeat = room.seats.find((s) => s.seatNumber === 1) || null;
          const regularSeats = room.seats.filter((s) => s.seatNumber !== 1);
          const ownerSvipNum = Number(room.ownerSvip || 0);
          const hasRoyalMicSkin = ownerSvipNum >= 3 && ownerSvipNum <= 7;

          const getRoyalMicSkinFilter = (svipLv: number): string => {
            switch (svipLv) {
              case 3:
                // SVIP 3: Royal Crimson & Gold (classic radiant gold/ruby)
                return 'drop-shadow(0 0 12px rgba(251,191,36,0.78))';
              case 4:
                // SVIP 4: Sapphire Ocean Blue
                return 'hue-rotate(192deg) saturate(1.4) brightness(1.06) drop-shadow(0 0 13px rgba(56,189,248,0.85))';
              case 5:
                // SVIP 5: Imperial Emerald Green
                return 'hue-rotate(96deg) saturate(1.35) brightness(1.05) drop-shadow(0 0 13px rgba(34,197,94,0.85))';
              case 6:
                // SVIP 6: Royal Amethyst Purple
                return 'hue-rotate(256deg) saturate(1.4) brightness(1.08) drop-shadow(0 0 14px rgba(168,85,247,0.88))';
              case 7:
                // SVIP 7: Mythic Rose-Magenta Supreme
                return 'hue-rotate(308deg) saturate(1.5) brightness(1.1) drop-shadow(0 0 15px rgba(244,63,94,0.92))';
              default:
                return 'drop-shadow(0 0 12px rgba(251,191,36,0.75))';
            }
          };
          const royalMicSkinFilter = getRoyalMicSkinFilter(ownerSvipNum);

          const renderCpHeartBadge = (lv: number, _keySuffix: string) => {
            return (
              <div
                className="pointer-events-none select-none flex items-center justify-center"
                title={`CP Level ${lv}`}
              >
                <CpHeartLevelBadge level={lv} size="sm" />
              </div>
            );
          };

          // Check if Owner Top Mic #1 is seated together with their CP partner on any regular seat
          const ownerCpPartnerSeated = Boolean(
            topOwnerSeat?.user?.cpPartnerId &&
              regularSeats.some((rs) => rs.user?.id === topOwnerSeat.user?.cpPartnerId)
          );

          return (
            <>
              {/* Centered Exclusive Owner Top Mic (No.1) — refined balanced crown slot */}
              {topOwnerSeat && (
                <div className="relative flex flex-col items-center mb-1.5 sm:mb-2">
                  <button
                    type="button"
                    onClick={() => handleSeatClick(topOwnerSeat)}
                    onContextMenu={(e) => {
                      if (!topOwnerSeat.user && canModerate) {
                        e.preventDefault();
                        setEmptySeatAction(topOwnerSeat);
                      }
                    }}
                    className="flex flex-col items-center gap-0.5 group"
                    title="Owner Exclusive Top Mic #1"
                  >
                    <div className="relative p-1 overflow-visible">
                      {topOwnerSeat.user ? (
                        <div className="relative flex items-center justify-center">
                          <VideoVipFrame
                            src={topOwnerSeat.user.avatarUrl}
                            name={topOwnerSeat.user.username}
                            svipLevel={topOwnerSeat.user.svipLevel}
                            vipLevel={topOwnerSeat.user.vipLevel}
                            equippedFrame={topOwnerSeat.user.equippedFrame}
                            selectedFrameId={topOwnerSeat.user.selectedFrameId}
                            frameEquipped={topOwnerSeat.user.frameEquipped}
                            size="md"
                            showBadge={false}
                            speaking={Boolean(topOwnerSeat.userId && speakingUsers[topOwnerSeat.userId])}
                            overlayEmoji={
                              topOwnerSeat.userId ? seatReactions[topOwnerSeat.userId] || null : null
                            }
                          />
                          {topOwnerSeat.isMuted && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-rose-600 border border-black flex items-center justify-center z-30">
                              <MicOff className="w-2.5 h-2.5 text-white" />
                            </span>
                          )}
                        </div>
                      ) : hasRoyalMicSkin ? (
                        <div className="relative w-[68px] h-[68px] sm:w-[74px] sm:h-[74px] flex items-center justify-center transition group-hover:scale-105">
                          <img
                            src="/assets/svip2_winged_mic.png"
                            alt={`Royal SVIP ${ownerSvipNum} Winged Mic`}
                            draggable={false}
                            style={{ filter: royalMicSkinFilter }}
                            className={`w-full h-full object-contain ${
                              topOwnerSeat.isLocked ? 'opacity-55 grayscale-[30%]' : ''
                            }`}
                          />
                          {topOwnerSeat.isLocked && (
                            <span className="absolute inset-0 flex items-center justify-center">
                              <span className="w-6 h-6 rounded-full bg-black/75 border border-amber-300/80 flex items-center justify-center">
                                <Lock className="w-3.5 h-3.5 text-amber-300" />
                              </span>
                            </span>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`w-[64px] h-[64px] sm:w-[70px] sm:h-[70px] rounded-full border-2 border-amber-300/85 shadow-[0_0_20px_rgba(251,191,36,0.4)] flex flex-col items-center justify-center transition ${activeTheme.seatBg}`}
                        >
                          {topOwnerSeat.isLocked ? (
                            <Lock className="w-4 h-4 text-amber-300" />
                          ) : (
                            <Crown className="w-5 h-5 text-amber-300" />
                          )}
                        </div>
                      )}
                    </div>
                    <div className="text-[10.5px] sm:text-xs font-extrabold max-w-[140px] flex items-center justify-center gap-1 leading-tight">
                      {topOwnerSeat.user && topOwnerSeat.user.id === room.ownerId && (
                        <span
                          title="Room Owner"
                          aria-label="Room Owner"
                          className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 border border-amber-100/80 shadow-[0_0_6px_rgba(251,191,36,0.75)] shrink-0"
                        >
                          <Home className="w-2.5 h-2.5 text-white fill-white/25 stroke-[2.6]" />
                        </span>
                      )}
                      <span
                        className={`truncate ${
                          topOwnerSeat.user
                            ? getNameColorClass(topOwnerSeat.user.nameColor, topOwnerSeat.user.svipLevel)
                            : 'text-amber-200/95'
                        }`}
                      >
                        {topOwnerSeat.user ? topOwnerSeat.user.username : 'Owner Mic #1'}
                      </span>
                    </div>
                  </button>
                  {ownerCpPartnerSeated && topOwnerSeat.user && (
                    <div className="-mt-1">
                      {renderCpHeartBadge(Math.max(1, Number(topOwnerSeat.user.cpLevel || 1)), 'owner')}
                    </div>
                  )}
                </div>
              )}

              {/* 4-Column Redesigned Host Mic Grid — Enlarged seats below Owner Mic */}
              <div className="grid grid-cols-4 gap-y-2 gap-x-1 sm:gap-y-2.5 sm:gap-x-2">
                {regularSeats.map((seat, idx) => {
                  const occupied = Boolean(seat.user);
                  const speaking = seat.userId ? Boolean(speakingUsers[seat.userId]) : false;
                  const nextInRow = idx % 4 !== 3 ? regularSeats[idx + 1] : null;
                  const showRightCpHeart = Boolean(
                    occupied &&
                      seat.user?.cpPartnerId &&
                      nextInRow?.user?.id &&
                      nextInRow.user.id === seat.user.cpPartnerId
                  );
                  const cpPairLevel = Math.max(
                    1,
                    Number(seat.user?.cpLevel || nextInRow?.user?.cpLevel || 1)
                  );

                  return (
                    <div key={seat.seatNumber} className="relative flex flex-col items-center">
                      <button
                        type="button"
                        onClick={() => handleSeatClick(seat)}
                        onContextMenu={(e) => {
                          if (!occupied && canModerate) {
                            e.preventDefault();
                            setEmptySeatAction(seat);
                          }
                        }}
                        className="flex flex-col items-center gap-1 group w-full"
                      >
                        <div className="relative p-1 overflow-visible">
                          {occupied && seat.user ? (
                            <div className="relative flex items-center justify-center scale-[1.13] sm:scale-[1.15]">
                              <VideoVipFrame
                                src={seat.user.avatarUrl}
                                name={seat.user.username}
                                svipLevel={seat.user.svipLevel}
                                vipLevel={seat.user.vipLevel}
                                equippedFrame={seat.user.equippedFrame}
                                selectedFrameId={seat.user.selectedFrameId}
                                frameEquipped={seat.user.frameEquipped}
                                size="sm"
                                showBadge={false}
                                speaking={speaking}
                                overlayEmoji={seat.userId ? seatReactions[seat.userId] || null : null}
                              />
                              {seat.isMuted && (
                                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-rose-600 border border-black flex items-center justify-center z-30">
                                  <MicOff className="w-2 h-2 sm:w-2.5 sm:h-2.5 text-white" />
                                </span>
                              )}
                            </div>
                          ) : hasRoyalMicSkin ? (
                            <div className="relative w-[64px] h-[64px] sm:w-[68px] sm:h-[68px] flex items-center justify-center transition group-hover:scale-105">
                              <img
                                src="/assets/svip2_winged_mic.png"
                                alt={`Royal SVIP ${ownerSvipNum} Mic ${seat.seatNumber}`}
                                draggable={false}
                                style={{ filter: royalMicSkinFilter }}
                                className={`w-full h-full object-contain ${
                                  seat.isLocked ? 'opacity-50 grayscale-[35%]' : ''
                                }`}
                              />
                              {seat.isLocked && (
                                <span className="absolute inset-0 flex items-center justify-center">
                                  <span className="w-6 h-6 rounded-full bg-black/75 border border-amber-300/80 flex items-center justify-center">
                                    <Lock className="w-3.5 h-3.5 text-amber-300" />
                                  </span>
                                </span>
                              )}
                            </div>
                          ) : (
                            <div
                              className={`w-[62px] h-[62px] sm:w-[66px] sm:h-[66px] rounded-2xl border shadow-[inset_0_1px_4px_rgba(255,255,255,0.2)] flex items-center justify-center text-slate-100 transition group-hover:scale-105 ${
                                seat.isLocked
                                  ? 'border-amber-400/55 bg-amber-950/35'
                                  : `border-sky-200/35 ${activeTheme.seatBg} ${activeTheme.seatRing}`
                              }`}
                            >
                              {seat.isLocked ? (
                                <Lock className="w-[18px] h-[18px] text-amber-300" />
                              ) : (
                                <Mic className="w-5 h-5 text-sky-100/90" />
                              )}
                            </div>
                          )}
                        </div>

                        <div className="text-[10px] sm:text-[10.5px] font-semibold max-w-[84px] flex items-center justify-center leading-tight gap-0.5">
                          {occupied && seat.user && seat.user.id === room.ownerId && (
                            <span
                              title="Room Owner"
                              aria-label="Room Owner"
                              className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 border border-amber-100/80 shadow-[0_0_6px_rgba(251,191,36,0.75)] shrink-0"
                            >
                              <Home className="w-2.5 h-2.5 text-white fill-white/25 stroke-[2.6]" />
                            </span>
                          )}
                          <span
                            className={`truncate max-w-full ${
                              occupied && seat.user
                                ? getNameColorClass(seat.user.nameColor, seat.user.svipLevel)
                                : seat.isLocked
                                ? 'text-amber-300/95'
                                : 'text-slate-200/90'
                            }`}
                          >
                            {occupied && seat.user
                              ? seat.user.username
                              : seat.isLocked
                              ? `Locked ${seat.seatNumber}`
                              : `Mic ${seat.seatNumber}`}
                          </span>
                        </div>
                      </button>

                      {/* Glowing CP Heart directly in the center between two seated CP partners */}
                      {showRightCpHeart && (
                        <div className="pointer-events-none absolute top-[22px] sm:top-[24px] -right-[15px] sm:-right-[18px] z-30">
                          {renderCpHeartBadge(cpPairLevel, `pair_${seat.seatNumber}`)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          );
        })()}
      </div>

      {/* CHAT & ANNOUNCEMENTS AREA + FLOATING PROMO TILES (SCROLLS INTERNALLY ONLY) */}
      <div className="flex-1 min-h-0 w-full mt-1 lg:mt-0 lg:col-span-5 flex gap-1.5 sm:gap-2 lg:bg-black/30 lg:border lg:border-white/10 lg:rounded-3xl lg:p-3 lg:backdrop-blur-md lg:h-[520px] overflow-hidden">
        {/* Left: Chat Stream */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <div ref={chatScrollRef} className="flex-1 overflow-y-auto space-y-1 pr-1 pb-1 no-scrollbar">
            {/* Compact Safety & Announcement Notice */}
            <div className="rounded-xl bg-black/45 border border-white/10 px-2.5 py-1 text-[10px] sm:text-[11px] text-teal-200/95 leading-snug">
              Welcome to <span className="font-extrabold text-amber-300">RUMI STAR</span>! Respect everyone &amp; enjoy live voice chats.
            </div>

            <button
              type="button"
              onClick={() => {
                if (canEditSettings) setSettingsOpen(true);
                else showToast(room.announcement || 'Welcome to RUMI STAR!');
              }}
              className="w-full text-left rounded-xl bg-amber-500/15 border border-amber-400/25 px-2.5 py-1 text-[10px] sm:text-[11px] text-amber-100 leading-snug"
            >
              <span className="font-extrabold text-amber-300">Notice: </span>
              <span>{room.announcement}</span>
            </button>

            {/* Messages (Enlarged Readable Font + Respects Room Entry Messages Toggle) */}
            {room.messages
              .filter((m) => {
                if (
                  !roomEffectPrefs.roomEntryMessages &&
                  m.type === 'system' &&
                  /\b(entered|joined)\b/i.test(String(m.message || ''))
                ) {
                  return false;
                }
                return true;
              })
              .map((m) => (
                <div
                  key={m.id}
                  className={`rounded-2xl px-3 py-1.5 text-[13.5px] sm:text-[14.5px] leading-snug max-w-[97%] ${
                    m.type === 'gift'
                      ? 'bg-gradient-to-r from-amber-500/25 to-fuchsia-600/25 border border-amber-400/35 text-amber-100'
                      : m.type === 'system' && (m.svipLevel || 0) >= 1
                      ? `bg-gradient-to-r ${getSvipVisualTheme(m.svipLevel || 1).entryBannerBg} border ${getSvipVisualTheme(m.svipLevel || 1).entryBorder} text-white`
                      : 'bg-black/45 border border-white/10 text-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-1.5 flex-wrap">
                    {m.superAdminBadge && <SuperAdminIdTag size="xs" />}
                    {m.coinSellerBadge && <CoinSellerIdTag size="xs" />}
                    {m.officialBadgeActive && <OfficialIdTag size="xs" />}
                    {m.csBadgeActive && <CsIdTag size="xs" />}
                    {m.guideBadgeActive && <GuideIdTag size="xs" />}
                    {(m.svipLevel || 0) > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-400 to-orange-500 text-black text-[10px] font-black leading-none self-center">
                        SVIP{m.svipLevel}
                      </span>
                    )}
                    {(() => {
                      const msgLv = getLevelBadgeVisual(m.userLevel);
                      return (
                        <span
                          title={`Lv.${msgLv.level} · ${msgLv.tierName}`}
                          style={{
                            background: msgLv.gradientCss,
                            borderColor: msgLv.borderColor,
                            color: msgLv.textColor,
                          }}
                          className="px-1.5 py-0.5 rounded border text-[10px] font-black tabular-nums leading-none self-center"
                        >
                          Lv.{msgLv.level}
                        </span>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => openRoomUserModal(m.userId)}
                      className={`font-black hover:underline ${
                        (m.svipLevel || 0) >= 1
                          ? getNameColorClass(m.nameColor, m.svipLevel)
                          : 'text-amber-300'
                      }`}
                    >
                      {m.username}:
                    </button>
                    <span className="text-white font-medium break-words">
                      {m.giftIcon && (
                        <GiftVisual
                          icon={m.giftIcon}
                          name="gift"
                          className="w-5 h-5 inline-block align-middle mr-1 text-base"
                        />
                      )}
                      {m.message}
                    </span>
                  </div>
                </div>
              ))}
            <div ref={chatEndRef} />
          </div>
        </div>

        {/* Right: Floating Quick Tiles — Event Banner (replaces SVIP) + Enlarged Rocket & Ranking */}
        <div className="flex flex-col gap-1.5 justify-end items-end pb-1 shrink-0">
          {/* Live Home Event Banner Tile (Synced With HomeScreen Event Banners — NOT Recharge) */}
          {(() => {
            const activeBanner =
              roomEventBanners.length > 0
                ? roomEventBanners[roomEventBannerIdx % roomEventBanners.length]
                : null;
            const handleOpenRoomEventBanner = () => {
              const target = activeBanner?.targetView;
              if (target === 'weekly_star' || target === 'room_target' || target === 'christmas_event') {
                if (onOpenBannerTarget) {
                  onOpenBannerTarget(target);
                } else {
                  onOpenRankings();
                }
                return;
              }
              if (target === 'recharge_event') {
                onOpenRechargeEvent?.();
                return;
              }
              if (onOpenBannerTarget) {
                onOpenBannerTarget('weekly_star');
              } else {
                onOpenRankings();
              }
            };
            return (
              <button
                type="button"
                onClick={handleOpenRoomEventBanner}
                aria-label={activeBanner?.title || 'Live Event Banner'}
                title={activeBanner?.title || 'Weekly Star & Live Events'}
                className="relative w-[62px] sm:w-[74px] h-[44px] sm:h-[50px] rounded-xl sm:rounded-2xl bg-gradient-to-b from-fuchsia-600/90 via-purple-700/90 to-indigo-900/95 border border-amber-200/80 shadow-[0_0_16px_rgba(217,70,239,0.5)] flex flex-col items-center justify-end hover:scale-105 transition overflow-hidden"
              >
                {activeBanner?.imageUrl ? (
                  <>
                    <img
                      src={activeBanner.imageUrl}
                      alt={activeBanner.title || 'Event Banner'}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                  </>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center pb-2">
                    <Sparkles className="w-4 h-4 text-yellow-200 drop-shadow" />
                  </div>
                )}
                <span className="pointer-events-none absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-yellow-300 animate-ping" />
                <span className="relative z-10 w-full px-1 pb-0.5 text-center text-[7.5px] sm:text-[8.5px] font-black text-amber-100 truncate leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {activeBanner?.title ? activeBanner.title.split(' ')[0] : 'EVENT'}
                </span>
              </button>
            );
          })()}
          {(() => {
            const miniTier = Math.min(5, Math.max(1, Number(room.rocketTier ?? rocketStatusData?.rocketTier ?? 1)));
            const miniEnabled = (rocketStatusData?.enabled ?? room.rocketEnabled) !== false;
            const miniCompleted = Boolean(
              rocketStatusData?.completedToday ?? room.rocketCompletedToday ?? Number(room.rocketCycleNumber || 1) > 5
            );
            const miniEnergy = miniCompleted
              ? 100
              : Math.min(100, Math.max(0, Math.round(Number(room.rocketEnergy ?? rocketStatusData?.rocketEnergy ?? 0))));
            const isReadyHot = miniEnabled && !miniCompleted && miniEnergy >= 80;
            return (
              <button
                type="button"
                onClick={() => void openRocketModal()}
                aria-label="Rocket Energy and Reward History"
                title={
                  miniCompleted
                    ? 'All 5 Rockets Launched Today · Resets at 12:00 AM'
                    : `LV${miniTier} Rocket · ${miniEnergy}% Energy`
                }
                className={`relative w-[62px] sm:w-[74px] py-1.5 sm:py-2 px-1.5 rounded-2xl border flex flex-col items-center gap-0.5 hover:scale-105 transition overflow-hidden ${
                  miniEnabled
                    ? miniCompleted
                      ? 'bg-gradient-to-b from-emerald-900/90 via-indigo-950/95 to-slate-950/95 border-emerald-300/75 shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                      : isReadyHot
                      ? 'bg-gradient-to-b from-amber-500/40 via-fuchsia-900/90 to-indigo-950/95 border-amber-300/90 shadow-[0_0_20px_rgba(251,191,36,0.65)]'
                      : 'bg-gradient-to-b from-[#131d47]/92 via-[#1b1448]/92 to-[#0d2247]/92 border-cyan-300/70 shadow-[0_4px_16px_rgba(34,211,238,0.38)]'
                    : 'bg-slate-900/80 border-slate-500/40 opacity-75'
                }`}
              >
                <img
                  src={getRocketTierImage(miniTier)}
                  alt={`LV${miniTier} Rocket`}
                  className={`w-9 h-10 sm:w-11 sm:h-12 object-contain drop-shadow-[0_3px_10px_rgba(251,191,36,0.8)] ${
                    miniEnabled && !miniCompleted ? 'animate-rocket-pad-float' : miniCompleted ? 'opacity-90' : 'grayscale'
                  }`}
                />
                <span className="text-[8.5px] sm:text-[9.5px] font-black text-amber-200 tabular-nums leading-none tracking-tight">
                  {!miniEnabled ? 'OFF' : miniCompleted ? '5/5 12AM' : `LV${miniTier} ${miniEnergy}%`}
                </span>
                {miniEnabled && (
                  <span className="w-full h-[4px] rounded-full bg-black/60 overflow-hidden mt-0.5">
                    <span
                      className="block h-full rounded-full bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-amber-300 transition-all duration-500"
                      style={{ width: `${miniEnergy}%` }}
                    />
                  </span>
                )}
              </button>
            );
          })()}
          <button
            type="button"
            onClick={onOpenRankings}
            className="w-[62px] sm:w-[74px] py-2 sm:py-2.5 px-1.5 rounded-2xl bg-gradient-to-b from-indigo-500/35 via-purple-700/45 to-violet-900/60 border border-indigo-300/55 shadow-[0_4px_14px_rgba(99,102,241,0.35)] flex flex-col items-center gap-1 hover:scale-105 transition"
          >
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 drop-shadow-[0_2px_6px_rgba(251,191,36,0.65)]" />
            <span className="text-[9.5px] sm:text-[10.5px] font-black text-sky-100 leading-none">Rank</span>
          </button>
        </div>
      </div>
      </div>

      {/* 25-EMOJI REACTION & CHAT PICKER */}
      {emojiOpen && (
        <div
          style={keyboardInset > 0 ? { transform: `translateY(-${keyboardInset}px)` } : undefined}
          className="relative z-30 shrink-0 max-w-5xl w-full mx-auto px-2.5 lg:px-6 pb-1.5 transition-transform duration-150"
        >
          <div className="w-full max-w-[330px] rounded-2xl bg-[#160d2c]/95 backdrop-blur-md border border-amber-300/35 p-2.5 shadow-[0_16px_40px_rgba(0,0,0,0.85)]">
            <div className="flex items-center justify-between px-1 pb-1.5 mb-1.5 border-b border-white/10">
              <span className="text-[10px] font-display font-black uppercase tracking-wider text-amber-200">
                Room Emojis (25)
              </span>
              <button
                type="button"
                onClick={() => setEmojiOpen(false)}
                className="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center"
                aria-label="Close Emojis"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    if (chatText.trim().length > 0) {
                      setChatText((p) => p + em);
                      return;
                    }
                    if (room && room.chatPermission === 'seated' && !mySeat && !canModerate) {
                      showToast('Only seated users can send emojis right now.');
                      return;
                    }
                    wsClient.send('room:chat', { roomId, message: em });
                    triggerSeatReaction(currentUser.id, em);
                    setEmojiOpen(false);
                  }}
                  className="h-11 rounded-xl bg-white/5 hover:bg-amber-400/20 border border-transparent hover:border-amber-300/45 text-2xl sm:text-3xl flex items-center justify-center active:scale-90 transition"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* DEVICE MUSIC INPUT & ACTIVE MINI-PLAYER ABOVE BOTTOM BAR */}
      <input
        ref={musicInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac"
        onChange={handleMusicFileChange}
        className="hidden"
      />
      <audio ref={roomMusicAudioRef} playsInline preload="auto" className="hidden" />
      {musicTrackName && (
        <div className="relative z-20 shrink-0 max-w-5xl w-full mx-auto px-2.5 lg:px-6 pb-1">
          <div className="rounded-2xl bg-black/70 border border-sky-400/40 px-2.5 py-1.5 flex items-center gap-2 backdrop-blur-md shadow-lg">
            {canControlMusic || musicAutoplayBlocked ? (
              <button
                type="button"
                onClick={handleToggleMusicPlayback}
                className={`w-6 h-6 rounded-full text-white flex items-center justify-center shrink-0 shadow ${
                  musicAutoplayBlocked ? 'bg-amber-500 animate-pulse' : 'bg-sky-500 hover:bg-sky-400'
                }`}
                title={musicAutoplayBlocked ? 'Tap to Hear Room Music' : musicPlaying ? 'Pause Song' : 'Play Song'}
              >
                {musicPlaying && !musicAutoplayBlocked ? (
                  <Pause className="w-3 h-3" />
                ) : (
                  <Play className="w-3 h-3 ml-0.5" />
                )}
              </button>
            ) : (
              <div className="w-6 h-6 rounded-full bg-sky-500/80 text-white flex items-center justify-center shrink-0 shadow text-[11px]">
                🎵
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-extrabold text-sky-100 truncate">
                🎵 {musicTrackName}
                {musicDjName ? <span className="text-sky-300/80 font-semibold"> • {musicDjName}</span> : null}
              </div>
              {musicAutoplayBlocked && (
                <button
                  type="button"
                  onClick={handleToggleMusicPlayback}
                  className="text-[9px] font-black text-amber-300 underline leading-tight"
                >
                  Tap to hear live room music
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMusicVolume((v) => Math.max(0, Number((v - 0.1).toFixed(2))))}
                className="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-black flex items-center justify-center"
                title="Decrease Volume"
              >
                -
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(musicVolume * 100)}
                onChange={(e) => setMusicVolume(Math.max(0, Math.min(1, Number(e.target.value) / 100)))}
                className="w-16 sm:w-24 accent-sky-400 h-1.5 cursor-pointer"
                aria-label="Music Volume"
              />
              <button
                type="button"
                onClick={() => setMusicVolume((v) => Math.min(1, Number((v + 0.1).toFixed(2))))}
                className="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-black flex items-center justify-center"
                title="Increase Volume"
              >
                +
              </button>
              <span className="text-[9.5px] font-bold text-sky-200 tabular-nums w-7 text-right">
                {Math.round(musicVolume * 100)}%
              </span>
              {canControlMusic && (
                <button
                  type="button"
                  onClick={handleClearMusicTrack}
                  className="p-1 rounded-full hover:bg-white/15 text-slate-300 hover:text-white"
                  title="Stop & Close Player"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM ACTION BAR — CLEAN WHITE KEYBOARD COMPOSER (NO VOICE BUTTON) WHEN TYPING */}
      <footer
        style={keyboardInset > 0 ? { transform: `translateY(-${keyboardInset}px)` } : undefined}
        className={`relative z-30 shrink-0 transition-transform duration-150 ${
          chatInputFocused || keyboardInset > 0
            ? 'bg-white rounded-t-2xl px-3 py-2.5 shadow-[0_-8px_28px_rgba(0,0,0,0.45)]'
            : 'px-2 lg:px-6 py-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] bg-black/70 backdrop-blur-md border-t border-white/10'
        }`}
      >
        {chatInputFocused || keyboardInset > 0 ? (
          <form
            onSubmit={(e) => {
              handleSendChat(e);
              setChatInputFocused(false);
              chatInputRef.current?.blur();
            }}
            className="max-w-5xl mx-auto flex items-center gap-2.5"
          >
            <div className="flex-1 min-w-0 flex items-center bg-[#f1f3f5] rounded-full pl-4 pr-2.5 py-2 gap-2">
              <input
                ref={chatInputRef}
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                onFocus={() => {
                  setChatInputFocused(true);
                  window.setTimeout(() => {
                    window.scrollTo(0, 0);
                  }, 60);
                }}
                onBlur={() => {
                  window.setTimeout(() => {
                    if (document.activeElement !== chatInputRef.current) {
                      setChatInputFocused(false);
                    }
                  }, 180);
                }}
                placeholder="Say something..."
                className="flex-1 min-w-0 bg-transparent text-[15px] text-slate-900 placeholder-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setEmojiOpen((p) => !p)}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition shrink-0 ${
                  emojiOpen ? 'text-emerald-600 bg-emerald-100' : 'text-slate-500 hover:text-slate-700'
                }`}
                title="Room Emojis"
                aria-label="Room Emojis"
              >
                <Smile className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setChatInputFocused(false);
                chatInputRef.current?.blur();
                onOpenMessages();
              }}
              className="w-9 h-9 rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center transition shrink-0"
              title="Send Photo in Inbox (SVIP 1+)"
              aria-label="Open Inbox for Photo & Voice Messages"
            >
              <ImageIcon className="w-6 h-6 stroke-[1.8]" />
            </button>

            <button
              type="submit"
              onMouseDown={(e) => e.preventDefault()}
              className="w-10 h-10 rounded-full bg-[#00d285] hover:bg-[#00bc76] active:scale-95 text-white flex items-center justify-center shadow-[0_3px_10px_rgba(0,210,133,0.45)] transition shrink-0"
              title="Send Message"
              aria-label="Send Message"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        ) : (
          <div className="max-w-5xl mx-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                const nextMuted = !speakerMuted;
                setSpeakerMuted(nextMuted);
                if (!nextMuted) {
                  unlockRoomAudio();
                }
              }}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition shrink-0 ${
                speakerMuted
                  ? 'bg-rose-500/25 border-rose-400/40 text-rose-200'
                  : 'bg-white/10 border-white/15 text-slate-100'
              }`}
              title="Toggle Room Audio"
            >
              {speakerMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={handleToggleMyMic}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition shrink-0 ${
                micEnabled
                  ? 'bg-emerald-500 text-black border-emerald-300 shadow-lg shadow-emerald-500/35'
                  : 'bg-white/10 border-white/15 text-slate-100'
              }`}
              title="Toggle Microphone"
            >
              {micEnabled ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => setEmojiOpen((p) => !p)}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition shrink-0 ${
                emojiOpen
                  ? 'bg-amber-400 text-black border-amber-200 shadow-lg shadow-amber-400/35'
                  : 'bg-white/10 hover:bg-white/15 border-white/15 text-amber-200'
              }`}
              title="Room Emojis (25)"
              aria-label="Room Emojis"
            >
              <Smile className="w-5 h-5" />
            </button>

            <form
              onSubmit={handleSendChat}
              className="flex-1 min-w-0 min-h-[42px] sm:min-h-[46px] flex items-center bg-white/12 border border-white/20 rounded-full px-3 sm:px-4 py-1.5 gap-1.5"
            >
              <input
                ref={chatInputRef}
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                onFocus={() => {
                  setChatInputFocused(true);
                  window.setTimeout(() => {
                    window.scrollTo(0, 0);
                    chatInputRef.current?.focus();
                  }, 60);
                }}
                placeholder="Say something..."
                className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder-slate-300/80 focus:outline-none"
              />
              <button
                type="submit"
                className="text-amber-300 hover:text-amber-200 transition shrink-0 p-0.5"
                title="Send Message"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>

            <button
              type="button"
              onClick={onOpenMessages}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 flex items-center justify-center transition shrink-0"
              title="Inbox"
            >
              <Mail className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setGiftDrawerOpen(true)}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-br from-rose-500 via-pink-500 to-amber-500 text-white shadow-[0_4px_16px_rgba(244,63,94,0.45)] border border-amber-200/50 flex items-center justify-center hover:brightness-110 active:scale-95 transition shrink-0"
              title="Send Gift"
            >
              <Gift className="w-[22px] h-[22px] sm:w-6 sm:h-6" />
            </button>

            <button
              type="button"
              onClick={() => setGamesDrawerOpen(true)}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-slate-950 shadow-[0_4px_16px_rgba(251,191,36,0.45)] border border-yellow-100/70 flex items-center justify-center hover:brightness-110 active:scale-95 transition shrink-0"
              title="Lucky Games"
            >
              <Gamepad2 className="w-[22px] h-[22px] sm:w-6 sm:h-6" />
            </button>
          </div>
        )}
      </footer>

      {/* EMPTY SEAT LOCK / UNLOCK & TAKE MIC MODAL (HOST/ADMIN/MOD) */}
      {emptySeatAction && (
        <div
          onClick={() => setEmptySeatAction(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-xs w-full rounded-3xl bg-[#191130] border border-amber-300/30 p-5 space-y-3 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="text-sm font-extrabold text-white">Mic Seat No.{emptySeatAction.seatNumber}</div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                    emptySeatAction.isLocked
                      ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                      : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                  }`}
                >
                  {emptySeatAction.isLocked ? 'Locked' : 'Unlocked'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEmptySeatAction(null)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {!emptySeatAction.isLocked && (
                <button
                  type="button"
                  onClick={async () => {
                    const num = emptySeatAction.seatNumber;
                    setEmptySeatAction(null);
                    await takeSeatDirect(num);
                  }}
                  className="py-2.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow"
                >
                  <Mic className="w-4 h-4" />
                  Take Mic No.{emptySeatAction.seatNumber}
                </button>
              )}
              {canModerate && emptySeatAction.isLocked && (
                <button
                  type="button"
                  onClick={async () => {
                    const num = emptySeatAction.seatNumber;
                    setEmptySeatAction(null);
                    await toggleSeatLockDirect(num, false);
                    await takeSeatDirect(num);
                  }}
                  className="py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 shadow"
                >
                  <Unlock className="w-4 h-4" />
                  Unlock &amp; Take Mic No.{emptySeatAction.seatNumber}
                </button>
              )}
              {canModerate && (
                <button
                  type="button"
                  onClick={async () => {
                    const num = emptySeatAction.seatNumber;
                    const nextLock = !emptySeatAction.isLocked;
                    setEmptySeatAction(null);
                    await toggleSeatLockDirect(num, nextLock);
                  }}
                  className={`py-2.5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 border transition ${
                    emptySeatAction.isLocked
                      ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
                      : 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/50 text-rose-200'
                  }`}
                >
                  {emptySeatAction.isLocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  {emptySeatAction.isLocked
                    ? `Unlock Seat No.${emptySeatAction.seatNumber}`
                    : `Lock Seat No.${emptySeatAction.seatNumber}`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* UNIFIED ROOM DP-CLICK BOTTOM-SHEET ACTION & MODERATION CARD */}
      {inspectedUser && (() => {
        const liveSeat = room.seats.find((s) => s.userId === inspectedUser.id) || null;
        const isSelf = inspectedUser.id === currentUser.id;
        const isRoomOwner = inspectedUser.id === room.ownerId;
        const isRoomAdmin = room.roles.some((r) => r.userId === inspectedUser.id && r.role === 'admin');
        const inspectedSvipLevel = Math.max(0, Math.min(7, Number(inspectedUser.svipLevel || 0)));
        const inspectedSvipTheme = getSvipVisualTheme(inspectedSvipLevel);
        const cpInfo = inspectedUser.showcase?.cp || null;
        const familyInfo = inspectedUser.showcase?.family || null;
        const followersDisplay =
          typeof inspectedFollowState.followersCount === 'number'
            ? inspectedFollowState.followersCount
            : Number(inspectedUser.followersCount || 0);
        const targetSvipProtected = !isSelf && inspectedSvipLevel >= 5;
        const isChatBanned = Boolean(chatBannedIds[inspectedUser.id]);
        const unlockedMedals = (inspectedUser.medals || []).filter(
          (m) => m.unlocked && m.id !== 'super_admin_medal'
        );

        return (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end justify-center px-0 sm:px-3"
            onClick={() => setInspectedUser(null)}
          >
            <div
              className={`relative w-full max-w-[430px] overflow-visible ${
                inspectedSvipLevel >= 1 ? getSvipOuterMarginTop(inspectedSvipLevel) : 'mt-12'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {inspectedSvipLevel >= 1 && (
                <SvipCardTopper svipLevel={inspectedSvipLevel} variant="modal" />
              )}

              <div
                style={inspectedSvipLevel >= 1 ? getSvip3dCardStyle(inspectedSvipLevel) : undefined}
                className={`relative w-full rounded-t-[28px] overflow-visible shadow-[0_-14px_45px_rgba(0,0,0,0.45)] ${
                  inspectedSvipLevel >= 1
                    ? `${inspectedSvipTheme.cardBg} border-t-2 border-x-2 ${inspectedSvipTheme.cardBorder}`
                    : 'bg-white text-slate-900 border-t border-slate-200/80'
                }`}
              >
                {inspectedSvipLevel >= 1 && (
                  <div className="pointer-events-none absolute inset-0 rounded-t-[28px] overflow-hidden">
                    <Svip3dCardSurface svipLevel={inspectedSvipLevel} />
                    {/* Smooth fade from SVIP 3D crown band into clean bright card body */}
                    <div className="absolute inset-x-0 bottom-0 top-[86px] bg-gradient-to-b from-white/0 via-white/95 to-white" />
                  </div>
                )}

                {/* Subtle top-right close button */}
                <button
                  type="button"
                  onClick={() => setInspectedUser(null)}
                  className={`absolute top-3 right-3 z-40 w-7 h-7 rounded-full flex items-center justify-center transition ${
                    inspectedSvipLevel >= 1
                      ? 'bg-black/45 text-white hover:bg-black/70 border border-white/25'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>

                {/* Top Avatar + Optional CP Heart & Partner DP */}
                <div
                  className={`relative z-20 px-4 flex flex-col items-center text-center ${
                    inspectedSvipLevel >= 1
                      ? getSvipTopCrownPadding(inspectedSvipLevel)
                      : '-mt-11 pt-0'
                  }`}
                >
                  <div className="relative flex items-center justify-center w-full min-h-[88px]">
                    {/* Centered Main User Avatar & Frame */}
                    <div className="relative z-20 p-1 overflow-visible flex items-center justify-center">
                      <VideoVipFrame
                        src={inspectedUser.avatarUrl}
                        name={inspectedUser.username}
                        svipLevel={inspectedSvipLevel}
                        vipLevel={inspectedUser.vipLevel}
                        equippedFrame={inspectedUser.equippedFrame}
                        selectedFrameId={inspectedUser.selectedFrameId}
                        frameEquipped={inspectedUser.frameEquipped}
                        size="md"
                      />
                    </div>

                    {/* Conditional CP Heart (Lv.X) + CP Partner Circular DP — ONLY shown when CP is active */}
                    {cpInfo && (
                      <button
                        type="button"
                        onClick={() => openRoomUserModal(cpInfo.partnerId)}
                        title={`CP Lv.${cpInfo.level} · ${cpInfo.partnerUsername}`}
                        className="absolute left-[calc(50%+30px)] top-1/2 -translate-y-1/2 z-30 flex items-center active:scale-95 transition"
                      >
                        <div className="relative z-20 -mr-2">
                          <CpHeartLevelBadge level={cpInfo.level} size="sm" />
                        </div>
                        <div className="w-11 h-11 rounded-full p-[2px] bg-gradient-to-tr from-rose-400 via-white to-amber-300 shadow-[0_4px_12px_rgba(0,0,0,0.28)] shrink-0">
                          <img
                            src={
                              cpInfo.partnerAvatarUrl ||
                              'https://api.dicebear.com/9.x/avataaars/svg?seed=cp'
                            }
                            alt={cpInfo.partnerUsername}
                            className="w-full h-full rounded-full object-cover"
                          />
                        </div>
                      </button>
                    )}
                  </div>

                  {/* Username + Gender/Age + Special Role Tags */}
                  <div className="mt-1.5 flex items-center justify-center gap-1.5 flex-wrap">
                    <span
                      className={`text-[17px] font-black tracking-tight ${
                        inspectedUser.nameColor && inspectedUser.nameColor !== 'default'
                          ? getNameColorClass(inspectedUser.nameColor, inspectedSvipLevel)
                          : 'text-slate-900'
                      }`}
                    >
                      {inspectedUser.username}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-0.5 ${
                        inspectedUser.gender === 'Female'
                          ? 'bg-pink-100 text-pink-600'
                          : 'bg-sky-100 text-sky-600'
                      }`}
                    >
                      {inspectedUser.gender === 'Female' ? '♀' : '♂'}
                      {inspectedUser.age ? ` ${inspectedUser.age}` : ''}
                    </span>
                    {inspectedUser.superAdminBadge && <SuperAdminIdTag size="xs" />}
                    {inspectedUser.coinSellerBadge && <CoinSellerIdTag size="xs" />}
                    {inspectedUser.officialBadgeActive && <OfficialIdTag size="xs" />}
                    {inspectedUser.csBadgeActive && <CsIdTag size="xs" />}
                    {inspectedUser.guideBadgeActive && <GuideIdTag size="xs" />}
                  </div>

                  {/* SVIP + Level + Owner/Admin Row */}
                  <div className="mt-1.5 flex items-center justify-center gap-1.5 flex-wrap">
                    {inspectedSvipLevel >= 1 && (
                      <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-sky-600 via-indigo-600 to-purple-600 border border-sky-200/70 text-white text-[10px] font-black shadow-sm">
                        SVIP {inspectedSvipLevel}
                      </span>
                    )}
                    {(() => {
                      const cardLv = getLevelBadgeVisual(inspectedUser.userLevel);
                      return (
                        <span
                          title={`Lv.${cardLv.level} · ${cardLv.tierName}`}
                          style={{
                            background: cardLv.gradientCss,
                            borderColor: cardLv.borderColor,
                            boxShadow: cardLv.glowCss,
                            color: cardLv.textColor,
                          }}
                          className="px-2 py-0.5 rounded-full border text-[10px] font-black tabular-nums"
                        >
                          🌙 Lv.{cardLv.level}
                        </span>
                      );
                    })()}
                    {isRoomOwner && (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shadow-sm">
                        Owner
                      </span>
                    )}
                    {isRoomAdmin && !isRoomOwner && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black shadow-sm">
                        Admin
                      </span>
                    )}
                  </div>

                  {/* Family Plate (if user belongs to a family) */}
                  {(familyInfo || inspectedUser.familyName) && (
                    <div className="mt-1.5 flex justify-center">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-gradient-to-r from-[#123d28] via-[#1c5938] to-[#123d28] border border-amber-400/70 text-amber-200 text-[10px] font-black tracking-wide shadow-sm">
                        <span className="px-1 py-0.2 rounded bg-amber-400/20 border border-amber-300/60 text-amber-200 text-[9px]">
                          {familyInfo?.level || 1}
                        </span>
                        <span className="uppercase">
                          {familyInfo?.name || inspectedUser.familyName}
                        </span>
                      </span>
                    </div>
                  )}

                  {/* Compact Honor Medals Strip */}
                  {(inspectedUser.superAdminBadge || unlockedMedals.length > 0) && (
                    <div className="mt-2 flex items-center justify-center gap-1.5 flex-wrap">
                      {inspectedUser.superAdminBadge && <SuperAdminMedalBadge compact />}
                      {unlockedMedals.slice(0, 8).map((m) => (
                        <span
                          key={m.id}
                          title={m.title}
                          className="w-6 h-6 rounded-full bg-gradient-to-b from-amber-100 to-amber-200/80 border border-amber-400/70 flex items-center justify-center text-[11px] shadow-sm"
                        >
                          {m.icon || '🏅'}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Id: XXXXX | X Followers */}
                  <div className="mt-2 flex items-center justify-center gap-2 text-[12px] font-semibold text-slate-500 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <span>Id:</span>
                      <CustomUidPlate uid={inspectedUser.uniqueUid} size="sm" />
                    </span>
                    <span className="text-slate-300">|</span>
                    <span>{followersDisplay.toLocaleString()} Followers</span>
                    {liveSeat && (
                      <>
                        <span className="text-slate-300">|</span>
                        <span className="text-emerald-600 font-bold">
                          Mic No.{liveSeat.seatNumber}
                          {liveSeat.isMuted ? ' (Muted)' : ''}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Bio Line */}
                  {inspectedUser.bio && inspectedUser.bio.trim().length > 0 && (
                    <p className="mt-1.5 text-[12px] text-slate-500 max-w-[300px] truncate">
                      {inspectedUser.bio}
                    </p>
                  )}
                </div>

                {/* Bottom Action Area */}
                <div className="relative z-20 px-4 pt-3 pb-5 bg-white">
                  {isSelf ? (
                    /* OWN DP CLICKED: Clean 2-column Profile | Leave the seat (or Take seat) */
                    <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          const uid = inspectedUser.id;
                          setInspectedUser(null);
                          onSelectUser(uid);
                        }}
                        className="py-2 rounded-2xl hover:bg-slate-50 active:scale-95 transition flex flex-col items-center justify-center gap-1.5"
                      >
                        <User className="w-6 h-6 text-teal-500 stroke-[2.2]" />
                        <span className="text-[12px] font-semibold text-slate-700">Profile</span>
                      </button>

                      {liveSeat ? (
                        <button
                          type="button"
                          onClick={() => {
                            setInspectedUser(null);
                            void leaveSeatDirect();
                          }}
                          className="py-2 rounded-2xl hover:bg-slate-50 active:scale-95 transition flex flex-col items-center justify-center gap-1.5"
                        >
                          <MicOff className="w-6 h-6 text-sky-500 stroke-[2.2]" />
                          <span className="text-[12px] font-semibold text-slate-700">
                            Leave the seat
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const free = room.seats.find(
                              (s) =>
                                !s.userId &&
                                !s.isLocked &&
                                (s.seatNumber !== 1 || room.ownerId === currentUser.id)
                            );
                            setInspectedUser(null);
                            if (free) {
                              void takeSeatDirect(free.seatNumber);
                            } else {
                              showToast('No unlocked empty mic seat available.');
                            }
                          }}
                          className="py-2 rounded-2xl hover:bg-slate-50 active:scale-95 transition flex flex-col items-center justify-center gap-1.5"
                        >
                          <Mic className="w-6 h-6 text-sky-500 stroke-[2.2]" />
                          <span className="text-[12px] font-semibold text-slate-700">
                            Take the seat
                          </span>
                        </button>
                      )}
                    </div>
                  ) : (
                    /* OTHER USER DP CLICKED: Row 1 (Profile | Chat | Mention) + Admin Row (Kick | Ban Public Chat | Invite | Set/Remove Admin) + Bottom Pills (Follow | Send Gifts) */
                    <div className="space-y-3">
                      {/* Row 1: Profile | Chat | Mention */}
                      <div className="grid grid-cols-3 gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            const uid = inspectedUser.id;
                            setInspectedUser(null);
                            onSelectUser(uid);
                          }}
                          className="py-1.5 rounded-2xl hover:bg-slate-50 active:scale-95 transition flex flex-col items-center justify-center gap-1"
                        >
                          <User className="w-6 h-6 text-teal-500 stroke-[2.2]" />
                          <span className="text-[12px] font-semibold text-slate-700">Profile</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const uid = inspectedUser.id;
                            setInspectedUser(null);
                            if (onMessageUser) {
                              onMessageUser(uid);
                            } else {
                              onOpenMessages();
                            }
                          }}
                          className="py-1.5 rounded-2xl hover:bg-slate-50 active:scale-95 transition flex flex-col items-center justify-center gap-1"
                        >
                          <MessageCircle className="w-6 h-6 text-emerald-500 fill-emerald-500/15 stroke-[2.2]" />
                          <span className="text-[12px] font-semibold text-slate-700">Chat</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const mention = `@${inspectedUser.username} `;
                            setChatText((prev) => (prev.startsWith(mention) ? prev : `${mention}${prev}`));
                            setInspectedUser(null);
                            showToast(`Mentioned ${inspectedUser.username} in chat`);
                          }}
                          className="py-1.5 rounded-2xl hover:bg-slate-50 active:scale-95 transition flex flex-col items-center justify-center gap-1"
                        >
                          <AtSign className="w-6 h-6 text-amber-500 stroke-[2.4]" />
                          <span className="text-[12px] font-semibold text-slate-700">Mention</span>
                        </button>
                      </div>

                      {/* Row 2: Admin / Owner Moderation Row */}
                      {canModerate && !isRoomOwner && (
                        <div className="pt-3 border-t border-slate-100 space-y-2.5">
                          {targetSvipProtected && (
                            <div className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-bold flex items-center justify-center gap-1.5">
                              <Shield className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>SVIP {inspectedSvipLevel} Protected — Cannot Kick or Mute</span>
                            </div>
                          )}

                          <div className="grid grid-cols-4 gap-1">
                            {/* Kick */}
                            <button
                              type="button"
                              disabled={targetSvipProtected}
                              onClick={async () => {
                                const target = inspectedUser;
                                setInspectedUser(null);
                                try {
                                  const res = await api.kickRoomUser(roomId, target.id, 'room');
                                  if (res.room) setRoom(res.room);
                                  showToast(`Kicked ${target.username} from room for 24 hours.`);
                                } catch (err) {
                                  showToast(err instanceof Error ? err.message : 'Unable to kick user');
                                }
                              }}
                              className="py-1.5 rounded-xl hover:bg-slate-50 active:scale-95 transition flex flex-col items-center justify-center gap-1.5 disabled:opacity-40"
                            >
                              <LogOut className="w-5 h-5 text-slate-800 stroke-[2]" />
                              <span className="text-[11px] font-medium text-slate-700 leading-tight text-center">
                                Kick
                              </span>
                            </button>

                            {/* Ban Public Chat */}
                            <button
                              type="button"
                              disabled={targetSvipProtected}
                              onClick={async () => {
                                const target = inspectedUser;
                                const nextBanned = !isChatBanned;
                                try {
                                  const res = await api.toggleRoomChatBan(roomId, target.id, nextBanned);
                                  setChatBannedIds((prev) => ({
                                    ...prev,
                                    [target.id]: Boolean(res.banned),
                                  }));
                                  showToast(
                                    res.banned
                                      ? `Banned ${target.username} from public chat`
                                      : `Unbanned ${target.username} in public chat`
                                  );
                                } catch (err) {
                                  showToast(
                                    err instanceof Error ? err.message : 'Unable to update public chat ban'
                                  );
                                }
                              }}
                              className="py-1.5 rounded-xl hover:bg-slate-50 active:scale-95 transition flex flex-col items-center justify-center gap-1.5 disabled:opacity-40"
                            >
                              <MessageSquareOff
                                className={`w-5 h-5 stroke-[2] ${
                                  isChatBanned ? 'text-rose-600' : 'text-slate-800'
                                }`}
                              />
                              <span className="text-[11px] font-medium text-slate-700 leading-tight text-center">
                                {isChatBanned ? 'Unban Chat' : 'Ban Public Chat'}
                              </span>
                            </button>

                            {/* Invite to Mic */}
                            <button
                              type="button"
                              onClick={async () => {
                                const target = inspectedUser;
                                setInspectedUser(null);
                                try {
                                  await api.inviteToRoom(roomId, target.id);
                                  showToast(`Invited ${target.username} to take a mic.`);
                                } catch (err) {
                                  showToast(err instanceof Error ? err.message : 'Unable to invite user');
                                }
                              }}
                              className="py-1.5 rounded-xl hover:bg-slate-50 active:scale-95 transition flex flex-col items-center justify-center gap-1.5"
                            >
                              <Mic className="w-5 h-5 text-slate-800 stroke-[2]" />
                              <span className="text-[11px] font-medium text-slate-700 leading-tight text-center">
                                Invite
                              </span>
                            </button>

                            {/* Set Admin / Remove Admin */}
                            <button
                              type="button"
                              onClick={async () => {
                                const target = inspectedUser;
                                setInspectedUser(null);
                                try {
                                  const res = await api.setRoomRole(
                                    roomId,
                                    target.uniqueUid,
                                    isRoomAdmin ? 'remove' : 'admin'
                                  );
                                  if (res.room) setRoom(res.room);
                                  showToast(
                                    isRoomAdmin
                                      ? `Removed admin from ${target.username}`
                                      : `${target.username} is now Room Admin`
                                  );
                                } catch (err) {
                                  showToast(
                                    err instanceof Error ? err.message : 'Unable to update admin role'
                                  );
                                }
                              }}
                              className="py-1.5 rounded-xl hover:bg-slate-50 active:scale-95 transition flex flex-col items-center justify-center gap-1.5"
                            >
                              <UserCog
                                className={`w-5 h-5 stroke-[2] ${
                                  isRoomAdmin ? 'text-slate-500' : 'text-slate-800'
                                }`}
                              />
                              <span className="text-[11px] font-medium text-slate-700 leading-tight text-center">
                                {isRoomAdmin ? 'Remove Admin' : 'Set Admin'}
                              </span>
                            </button>
                          </div>

                          {/* Extra Seat Mic Controls if target is currently seated on a mic */}
                          {liveSeat && !targetSvipProtected && (
                            <div className="flex items-center justify-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const seatNum = liveSeat.seatNumber;
                                  const nextMute = !liveSeat.isMuted;
                                  setInspectedUser(null);
                                  void toggleSeatMuteDirect(seatNum, nextMute);
                                }}
                                className="px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                {liveSeat.isMuted ? (
                                  <Mic className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <MicOff className="w-3 h-3 text-rose-500" />
                                )}
                                {liveSeat.isMuted ? 'Unmute Mic' : 'Mute Mic'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const target = inspectedUser;
                                  setInspectedUser(null);
                                  try {
                                    const res = await api.kickRoomUser(roomId, target.id, 'seat');
                                    if (res.room) setRoom(res.room);
                                    showToast(`Removed ${target.username} from mic.`);
                                  } catch (err) {
                                    showToast(
                                      err instanceof Error ? err.message : 'Unable to remove from mic'
                                    );
                                  }
                                }}
                                className="px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <MicOff className="w-3 h-3 text-amber-600" />
                                Off Mic
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const seatNum = liveSeat.seatNumber;
                                  setInspectedUser(null);
                                  void toggleSeatLockDirect(seatNum, true);
                                }}
                                className="px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <Lock className="w-3 h-3 text-slate-600" />
                                Lock Mic
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Row 3: Bottom Dual Pill Buttons — Follow / Following | Send Gifts */}
                      <div className="flex items-center gap-3 pt-2">
                        <button
                          type="button"
                          disabled={inspectedFollowState.loading}
                          onClick={() => void handleToggleFollowInspected()}
                          className={`flex-1 py-2.5 rounded-full text-[13px] font-bold transition active:scale-[0.98] ${
                            inspectedFollowState.isFollowing
                              ? 'border border-slate-300 bg-white text-slate-400 hover:text-rose-500 hover:border-rose-300'
                              : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          {inspectedFollowState.isFollowing ? 'Following' : 'Follow'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setGiftTargetId(inspectedUser.id);
                            setInspectedUser(null);
                            setGiftDrawerOpen(true);
                          }}
                          className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-[#ffd83b] via-[#ffca14] to-[#ffb800] text-slate-950 text-[13px] font-extrabold flex items-center justify-center gap-1.5 shadow-[0_6px_18px_rgba(245,158,11,0.35)] active:scale-[0.98] transition"
                        >
                          <Gift className="w-4 h-4 stroke-[2.4]" />
                          <span>Send Gifts</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* CP & BEST FRIEND INVITE MODAL (Shows Our DP & ID on Left + Target User on Right) */}
      {bondInviteModal.open && (
        <RoomBondInviteModal
          isOpen={bondInviteModal.open}
          initialType={bondInviteModal.type}
          currentUser={currentUser}
          initialTarget={bondInviteModal.target}
          roomCandidates={(() => {
            const list: BondCandidate[] = [];
            const seen = new Set<string>();
            const pushUser = (c: BondCandidate) => {
              if (!c.id || c.id === currentUser.id || seen.has(c.id)) return;
              seen.add(c.id);
              list.push(c);
            };
            for (const s of room.seats) {
              if (s.user) {
                pushUser({
                  id: s.user.id,
                  uniqueUid: s.user.uniqueUid,
                  username: s.user.username,
                  avatarUrl: s.user.avatarUrl,
                  svipLevel: s.user.svipLevel,
                  userLevel: s.user.userLevel,
                  inRoom: true,
                });
              }
            }
            for (const p of room.participants || []) {
              pushUser({
                id: p.id,
                uniqueUid: p.unique_uid,
                username: p.username,
                avatarUrl: p.avatar_url,
                svipLevel: p.svip_level,
                userLevel: p.user_level,
                inRoom: true,
              });
            }
            if (room.ownerId) {
              pushUser({
                id: room.ownerId,
                uniqueUid: room.ownerUid,
                username: room.ownerName,
                avatarUrl: room.ownerAvatar,
                svipLevel: room.ownerSvip,
                userLevel: room.ownerLevel,
                inRoom: true,
              });
            }
            return list;
          })()}
          onClose={() => setBondInviteModal((prev) => ({ ...prev, open: false }))}
          onToast={(msg) => showToast(msg)}
          onChanged={() => {
            if (inspectedUser?.id) {
              const refreshId = inspectedUser.id;
              api
                .getUser(refreshId)
                .then((res) => {
                  setInspectedUser((prev) =>
                    prev && prev.id === refreshId
                      ? {
                          ...prev,
                          followersCount: res.user.followersCount,
                          followingCount: res.user.followingCount,
                          visitorsCount: res.user.visitorsCount,
                          showcase: res.user.showcase,
                        }
                      : prev
                  );
                })
                .catch(() => {});
            }
          }}
        />
      )}

      {/* 7-TAB GIFTS DRAWER */}
      {giftDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-end justify-center">
          <div className="max-w-lg w-full rounded-t-3xl bg-[#160f29] border-t border-amber-400/30 p-4 space-y-3 max-h-[82vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-white">Send Gift</div>
              <button
                type="button"
                onClick={() => setGiftDrawerOpen(false)}
                className="p-1.5 rounded-full bg-white/10 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Recipient Selector (with All Mics option) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(() => {
                const seatedCount = seatedParticipants.filter(
                  (s) => s.user && s.user.id !== 'u_support' && s.user.id !== 'u_admin'
                ).length;
                return (
                  <button
                    type="button"
                    disabled={seatedCount === 0}
                    onClick={() => setGiftTargetId(ALL_MICS_TARGET)}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-black shrink-0 transition disabled:opacity-40 ${
                      giftTargetId === ALL_MICS_TARGET
                        ? 'bg-gradient-to-r from-emerald-400 to-amber-300 text-black border-amber-200 shadow-md'
                        : 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35 hover:bg-emerald-500/25'
                    }`}
                  >
                    <Users className="w-3 h-3" />
                    <span>All Mics ({seatedCount})</span>
                  </button>
                );
              })()}
              {room.ownerId !== 'u_support' && room.ownerId !== 'u_admin' && (
                <button
                  type="button"
                  onClick={() => setGiftTargetId(room.ownerId)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold shrink-0 ${
                    giftTargetId === room.ownerId
                      ? 'bg-amber-400 text-black border-amber-300'
                      : 'bg-white/5 text-slate-300 border-white/10'
                  }`}
                >
                  <span>Host: {room.ownerName}</span>
                </button>
              )}
              {seatedParticipants
                .filter((s) => s.user && s.user.id !== room.ownerId)
                .map((s) => (
                  <button
                    key={s.seatNumber}
                    type="button"
                    onClick={() => setGiftTargetId(s.user!.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold shrink-0 ${
                      giftTargetId === s.user!.id
                        ? 'bg-amber-400 text-black border-amber-300'
                        : 'bg-white/5 text-slate-300 border-white/10'
                    }`}
                  >
                    <span>
                      No.{s.seatNumber} {s.user!.username}
                    </span>
                  </button>
                ))}
            </div>

            {room.pkActive && (
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-slate-400 font-bold">PK Support:</span>
                <button
                  type="button"
                  onClick={() => setPkSide('A')}
                  className={`px-3 py-1 rounded-full font-extrabold ${
                    pkSide === 'A' ? 'bg-sky-500 text-white' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Team {room.ownerName}
                </button>
                <button
                  type="button"
                  onClick={() => setPkSide('B')}
                  className={`px-3 py-1 rounded-full font-extrabold ${
                    pkSide === 'B' ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Team {room.pkOpponentName}
                </button>
              </div>
            )}

            {/* 7 Category Tabs */}
            <div className="flex items-center gap-3 overflow-x-auto border-b border-white/10 pb-1.5">
              {GIFT_TABS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setGiftTab(t)}
                  className={`text-xs font-extrabold whitespace-nowrap pb-1 border-b-2 transition ${
                    giftTab === t
                      ? 'text-amber-300 border-amber-400'
                      : 'text-slate-400 border-transparent hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Custom User Gift Strip in Customized Tab (10M Coins or 30d Privilege · 60d Active) */}
            {giftTab === 'Customized' && (() => {
              const hasFreePrivilege = Number(currentUser.customGiftPrivilegeUntil || 0) > Date.now();
              const costM = Math.round(customGiftConfig.creationCostCoins / 1_000_000);
              return (
                <div className="rounded-2xl bg-sky-500/10 border border-sky-300/25 p-2.5 space-y-2 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-bold text-sky-100">
                      {hasFreePrivilege
                        ? `Free Custom Gift Creation Active (500M Privilege · ${customGiftConfig.activeDurationDays}d Active)`
                        : `Add Your Custom Gift (≤8s Video or Photo · ${costM}M Coins · Active ${customGiftConfig.activeDurationDays} Days)`}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustomGiftModalOpen((p) => !p)}
                      className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 text-white text-[10px] font-black flex items-center gap-1 shrink-0"
                    >
                      <Upload className="w-3 h-3" />
                      {customGiftModalOpen ? 'Close' : 'Add Custom Gift'}
                    </button>
                  </div>

                  {customGiftModalOpen && (
                    <form onSubmit={handleCreateCustomGift} className="space-y-2 pt-1 border-t border-white/10">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={customGiftName}
                          onChange={(e) => setCustomGiftName(e.target.value)}
                          placeholder="Gift Name (2-28 chars)"
                          maxLength={28}
                          className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/15 text-[11px] text-white focus:outline-none focus:border-sky-400"
                        />
                        <input
                          type="number"
                          min={50000}
                          max={10000000}
                          step={50000}
                          value={customGiftSendPrice}
                          onChange={(e) => setCustomGiftSendPrice(Math.max(50000, Math.min(10000000, Number(e.target.value) || 500000)))}
                          placeholder="Send price (50K-10M)"
                          className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/15 text-[11px] text-white focus:outline-none focus:border-sky-400"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex-1 cursor-pointer px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-dashed border-sky-300/40 text-[10.5px] font-bold text-sky-100 truncate text-center">
                          {customGiftDataUrl
                            ? customGiftType === 'video'
                              ? `🎬 Video Ready (${customGiftDuration.toFixed(1)}s)`
                              : '🖼️ Photo Ready'
                            : 'Choose Photo or ≤8s Video (MP4/WebM)'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                            onChange={handleCustomGiftFileChange}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="submit"
                          disabled={creatingCustomGift || !customGiftDataUrl || customGiftName.trim().length < 2}
                          className="px-3 py-1.5 rounded-xl bg-amber-400 text-black text-[10.5px] font-black disabled:opacity-50 shrink-0"
                        >
                          {creatingCustomGift ? 'Creating...' : hasFreePrivilege ? 'Free Privilege & Add' : `Pay ${costM}M & Add`}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })()}

            {/* Gift Grid — Zero Border & Transparent Gift Icons */}
            <div className="grid grid-cols-4 gap-2 overflow-y-auto py-1 flex-1">
              {filteredGifts.map((g) => {
                const isSel = selectedGift?.id === g.id;
                const isLucky = g.category === 'Lucky' || Number(g.is_lucky || 0) === 1;
                const isVid = Boolean(g.video_url);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGift(g)}
                    className={`relative rounded-2xl p-1.5 flex flex-col items-center text-center transition ${
                      isSel
                        ? 'bg-amber-400/15 ring-1 ring-amber-400/80 shadow-lg'
                        : 'bg-transparent hover:bg-white/5'
                    }`}
                  >
                    {isLucky && !isVid && (
                      <span className="absolute top-0.5 right-0.5 px-1 rounded bg-emerald-500/90 text-[7px] font-black text-black">
                        1-15x
                      </span>
                    )}
                    {(g.id === 'g_christmas_santa_video' || g.id === 'g_christmas_royal_box') && (
                      <span className="absolute top-0.5 left-0.5 z-10 px-1 py-0.5 rounded bg-gradient-to-r from-red-600 to-amber-500 text-[7px] font-black text-white shadow">
                        XMAS
                      </span>
                    )}
                    {isVid && g.category === 'CP' && (
                      <span className="absolute top-0.5 right-0.5 z-10 px-1 py-0.5 rounded bg-gradient-to-r from-rose-500 to-fuchsia-600 text-[7px] font-black text-white shadow">
                        FULL
                      </span>
                    )}
                    <GiftVisual
                      icon={g.icon}
                      videoUrl={g.video_url}
                      name={g.name}
                      className="w-12 h-12 mb-1 text-3xl"
                    />
                    <span className="text-[10px] font-bold text-white truncate w-full">{g.name}</span>
                    <span className="text-[10px] font-extrabold text-amber-300 tabular-nums">
                      🪙 {g.coin_price >= 1_000_000
                        ? `${(g.coin_price / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
                        : g.coin_price >= 1_000
                        ? `${(g.coin_price / 1_000).toFixed(0)}K`
                        : g.coin_price}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Footer: Balance + Recharge + Qty + Combo + Send */}
            {(() => {
              const isAllMics = giftTargetId === ALL_MICS_TARGET;
              const micCount = isAllMics
                ? Math.max(
                    1,
                    seatedParticipants.filter(
                      (s) => s.user && s.user.id !== 'u_support' && s.user.id !== 'u_admin'
                    ).length
                  )
                : 1;
              const estTotal = selectedGift ? selectedGift.coin_price * giftQty * micCount : 0;
              return (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setGiftDrawerOpen(false);
                        onGoToWallet();
                      }}
                      className="flex items-center gap-1.5 font-extrabold text-amber-300 hover:underline"
                    >
                      <Coins className="w-4 h-4" />
                      <span className="tabular-nums">{currentUser.coins.toLocaleString()}</span>
                      <span className="text-emerald-300">Recharge &gt;</span>
                    </button>
                    {selectedGift && (
                      <span className="text-slate-300 font-bold tabular-nums">
                        Total: <strong className="text-amber-300">{estTotal.toLocaleString()} 🪙</strong>
                        {isAllMics ? ` (${micCount} mics)` : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1">
                      {GIFT_QUANTITIES.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => setGiftQty(q)}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold border tabular-nums ${
                            giftQty === q
                              ? 'bg-amber-400 text-black border-amber-300'
                              : 'bg-white/5 text-slate-300 border-white/10'
                          }`}
                        >
                          ×{q}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={!selectedGift || sendingGift}
                      onClick={() => void handleSendGift(false)}
                      className="px-5 py-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-black disabled:opacity-50 shadow-lg active:scale-95 transition-transform"
                    >
                      {sendingGift ? '...' : isAllMics ? 'Send All' : 'Send'}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* CONTRIBUTION SHEET */}
      {contribOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-end justify-center">
          <div className="max-w-lg w-full rounded-t-3xl bg-[#181511] border-t border-amber-400/30 p-4 space-y-3 max-h-[75vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="text-base font-extrabold text-amber-300">Contribution</div>
              <button
                type="button"
                onClick={() => setContribOpen(false)}
                className="p-1.5 rounded-full bg-white/10 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 border-b border-white/10">
              {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => openContributions(p)}
                  className={`py-2 text-xs font-extrabold capitalize border-b-2 transition ${
                    contribPeriod === p
                      ? 'text-amber-300 border-amber-400'
                      : 'text-slate-400 border-transparent'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 py-2">
              {contributors.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="text-4xl">🐘</div>
                  <div className="text-xs text-slate-400">Come take on the ranking list</div>
                </div>
              ) : (
                contributors.map((c, idx) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between p-2.5 rounded-2xl bg-white/5 border border-white/10"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 text-center text-xs font-black text-amber-300">#{idx + 1}</span>
                      <VideoVipFrame
                        src={c.avatar_url}
                        name={c.username}
                        svipLevel={c.svip_level}
                        vipLevel={c.vip_level}
                        size="xs"
                        showBadge={false}
                      />
                      <div>
                        <div className="text-xs font-bold text-white">{c.username}</div>
                        <div className="text-[10px] text-slate-400">ID:{c.unique_uid}</div>
                      </div>
                    </div>
                    <div className="text-xs font-extrabold text-amber-300 tabular-nums">
                      🪙{' '}
                      {(() => {
                        const v = Math.max(0, Number(c.total_coins || 0));
                        if (v >= 10_000) {
                          const m = v / 1_000_000;
                          return `${Number(m.toFixed(m >= 100 ? 1 : 2)).toLocaleString()} Million`;
                        }
                        return v.toLocaleString();
                      })()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* REAL-TIME ROOM VISITORS SHEET */}
      {visitorsOpen && (() => {
        const seatedVisitorsCount = visitors.filter((v) => v.isSeated).length;
        const listeningVisitorsCount = visitors.filter((v) => !v.isSeated).length;
        const query = visitorSearch.trim().toLowerCase();
        const visibleVisitors = visitors.filter((v) => {
          if (visitorsFilter === 'seated' && !v.isSeated) return false;
          if (visitorsFilter === 'listeners' && v.isSeated) return false;
          if (!query) return true;
          return (
            v.username.toLowerCase().includes(query) ||
            v.unique_uid.toLowerCase().includes(query)
          );
        });

        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setVisitorsOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-sheet-up max-w-lg w-full rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-[#1e0e38] via-[#150929] to-[#0f061e] border border-amber-400/35 p-4 space-y-3 max-h-[82vh] flex flex-col shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-white flex items-center gap-1.5">
                      <span>Room Visitors</span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-extrabold text-emerald-300 tabular-nums">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        {visitors.length} Live
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Real online users currently in {room.title}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setVisitorsOpen(false)}
                  aria-label="Close Room Visitors"
                  className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* SVIP 6 & 7 Stealth Online Visitor Toggle */}
              {currentUser.svipLevel >= 6 && (
                <button
                  type="button"
                  disabled={togglingStealth}
                  onClick={() => void handleToggleStealthVisitor()}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border text-left transition ${
                    currentUser.hideOnlineVisitor
                      ? 'bg-fuchsia-500/20 border-fuchsia-400/50 text-fuchsia-100'
                      : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {currentUser.hideOnlineVisitor ? (
                      <EyeOff className="w-4 h-4 text-fuchsia-300 shrink-0" />
                    ) : (
                      <Eye className="w-4 h-4 text-amber-300 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-black truncate">
                        Hide My ID in Online Visitors (SVIP {currentUser.svipLevel})
                      </div>
                      <div className="text-[9.5px] text-slate-300 truncate">
                        {currentUser.hideOnlineVisitor
                          ? 'Stealth ON — Your ID is hidden from this list'
                          : 'Tap to hide your ID from Room Online Visitors'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-black shrink-0 ${
                      currentUser.hideOnlineVisitor
                        ? 'bg-fuchsia-400 text-black'
                        : 'bg-white/15 text-slate-200'
                    }`}
                  >
                    {togglingStealth ? '...' : currentUser.hideOnlineVisitor ? 'HIDDEN' : 'SHOWING'}
                  </span>
                </button>
              )}

              {/* Filter Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/35 border border-white/10">
                {(
                  [
                    { id: 'all', label: `All (${visitors.length})` },
                    { id: 'seated', label: `On Mic (${seatedVisitorsCount})` },
                    { id: 'listeners', label: `Listening (${listeningVisitorsCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setVisitorsFilter(tab.id)}
                    className={`py-1.5 rounded-xl text-[11px] font-extrabold transition ${
                      visitorsFilter === tab.id
                        ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-black shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Search Visitor */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={visitorSearch}
                  onChange={(e) => setVisitorSearch(e.target.value)}
                  placeholder="Search visitor by name or ID..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400/60"
                />
              </div>

              {/* Visitors List */}
              <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                {loadingVisitors && visitors.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Loading live room visitors...
                  </div>
                ) : visibleVisitors.length === 0 ? (
                  <div className="py-10 text-center space-y-1.5">
                    <Users className="w-7 h-7 text-slate-500 mx-auto" />
                    <div className="text-xs font-semibold text-slate-400">
                      {visitorSearch.trim()
                        ? 'No matching visitor found in this room.'
                        : 'No users in this view right now.'}
                    </div>
                  </div>
                ) : (
                  visibleVisitors.map((v) => {
                    const lv = getLevelBadgeVisual(v.user_level);
                    const svipTheme = v.svip_level >= 1 ? getSvipVisualTheme(v.svip_level) : null;
                    const isSelf = v.id === currentUser.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setVisitorsOpen(false);
                          void openRoomUserModal(v.id);
                        }}
                        className="w-full text-left flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="relative shrink-0">
                            <VideoVipFrame
                              src={v.avatar_url}
                              name={v.username}
                              svipLevel={v.svip_level}
                              vipLevel={v.vip_level}
                              equippedFrame={v.equipped_frame}
                              selectedFrameId={v.selected_frame_id}
                              frameEquipped={v.frame_equipped !== 0}
                              size="xs"
                              showBadge={false}
                            />
                            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#150929] z-20" />
                          </div>

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-xs font-extrabold truncate max-w-[140px] ${getNameColorClass(
                                  v.name_color,
                                  v.svip_level
                                )}`}
                              >
                                {v.username}
                              </span>
                              {Number(v.super_admin_badge || 0) === 1 && <SuperAdminIdTag size="xs" />}
                              {Number(v.coin_seller_badge || 0) === 1 && <CoinSellerIdTag size="xs" />}
                              {Number(v.official_badge_until || 0) > Date.now() && <OfficialIdTag size="xs" />}
                              {Number(v.cs_badge_until || 0) > Date.now() && <CsIdTag size="xs" />}
                              {Number(v.guide_badge_until || 0) > Date.now() && <GuideIdTag size="xs" />}
                              {isSelf && (
                                <span className="px-1.5 py-0.2 rounded bg-fuchsia-500/25 border border-fuchsia-400/40 text-[9px] font-bold text-fuchsia-200">
                                  You
                                </span>
                              )}
                              {v.roomRole === 'owner' && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-400/25 border border-amber-400/50 text-[9px] font-black text-amber-200">
                                  Owner
                                </span>
                              )}
                              {v.roomRole === 'admin' && (
                                <span className="px-1.5 py-0.2 rounded bg-cyan-400/20 border border-cyan-400/40 text-[9px] font-black text-cyan-200">
                                  Admin
                                </span>
                              )}
                              {v.roomRole === 'moderator' && (
                                <span className="px-1.5 py-0.2 rounded bg-violet-400/20 border border-violet-400/40 text-[9px] font-black text-violet-200">
                                  Mod
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-black leading-tight tabular-nums border"
                                style={{
                                  background: lv.gradientCss,
                                  borderColor: lv.borderColor,
                                  color: lv.textColor,
                                  boxShadow: lv.glowCss,
                                }}
                                title={`${lv.tierName} • Level ${lv.level}`}
                              >
                                Lv.{lv.level}
                              </span>

                              {svipTheme && (
                                <span
                                  className={`px-1.5 py-0.2 rounded-full bg-gradient-to-r ${svipTheme.badgeBg} text-[9px] font-black text-black leading-tight`}
                                >
                                  {svipTheme.mascot} SVIP {v.svip_level}
                                </span>
                              )}

                              {!svipTheme && v.vip_level >= 1 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-amber-500/25 border border-amber-400/40 text-[9px] font-extrabold text-amber-200 leading-tight">
                                  VIP {v.vip_level}
                                </span>
                              )}

                              <CustomUidPlate
                                uid={v.unique_uid}
                                size="xs"
                                normalClassName="text-slate-400 font-semibold"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 flex flex-col items-end gap-1">
                          {v.isSeated ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold border ${
                                v.isMuted
                                  ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                              }`}
                            >
                              {v.isMuted ? (
                                <MicOff className="w-2.5 h-2.5" />
                              ) : (
                                <Mic className="w-2.5 h-2.5" />
                              )}
                              Mic #{v.seatNumber}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-white/8 border border-white/15 text-[9.5px] font-bold text-slate-300">
                              Listening
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* COINS JAR & ROOM DAILY TASKS MODAL */}
      {coinsJarOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="max-w-md w-full rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-[#2b1548] via-[#1b0e2e] to-[#11081f] border border-amber-400/35 p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="text-base font-black text-amber-300">Coins Jar & Room Tasks</div>
              <button
                type="button"
                onClick={() => setCoinsJarOpen(false)}
                className="p-1.5 rounded-full bg-white/10 text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-amber-500/20 to-violet-600/25 border border-amber-400/40 p-4 text-center space-y-1">
              <div className="text-4xl">🫙</div>
              <div className="text-2xl font-black text-amber-300">
                +{(coinsJarData?.coinsJar ?? room.coinsJar).toLocaleString()}
              </div>
              <div className="text-[11px] text-amber-100/90">
                Host earns <span className="font-extrabold text-emerald-300">5% Coins Jar Bonus</span> from every gift sent in this room!
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-extrabold text-white">Room Daily Tasks</div>
              {(coinsJarData?.tasks || []).map((t) => {
                const done = t.progress >= t.target;
                return (
                  <div
                    key={t.taskKey}
                    className="rounded-2xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{t.title}</div>
                      <div className="text-[10px] text-amber-300">
                        Reward: +{t.rewardCoins.toLocaleString()} Coins • {t.progress}/{t.target}
                      </div>
                    </div>
                    {t.claimed ? (
                      <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold">
                        Claimed
                      </span>
                    ) : done ? (
                      <button
                        type="button"
                        onClick={() => handleClaimJarTask(t.taskKey)}
                        className="px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-black text-[10px] font-black"
                      >
                        Claim
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setCoinsJarOpen(false);
                          setInviteUsersOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-full bg-white/10 text-slate-200 text-[10px] font-bold"
                      >
                        Invite
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SHARE SHEET */}
      {shareOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end justify-center">
          <div className="max-w-lg w-full rounded-t-3xl bg-white text-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-slate-900">Share RUMI STAR Room</div>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Join "${room.title}" on RUMI STAR! Tap to enter live voice room: ${window.location.origin}/?room=${encodeURIComponent(
                    room.id
                  )}&ref=${encodeURIComponent(currentUser.uniqueUid)}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void handleShareAction('WhatsApp');
                }}
                className="flex flex-col items-center gap-1.5 p-2 rounded-2xl hover:bg-slate-100 transition"
              >
                <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center text-xl shadow">
                  💬
                </div>
                <span className="text-xs font-bold text-slate-700">WhatsApp</span>
              </a>
              {[
                { name: 'Invite Users', icon: '🎁', bg: 'bg-gradient-to-br from-orange-400 to-rose-500 text-white' },
                { name: 'FaceBook', icon: '📘', bg: 'bg-blue-600 text-white' },
                { name: 'imo', icon: '📞', bg: 'bg-sky-500 text-white' },
                { name: 'Copy Link', icon: copiedLink ? '✅' : '🔗', bg: 'bg-slate-800 text-white' },
                { name: 'Friend', icon: '👥', bg: 'bg-amber-500 text-black' },
              ].map((item) => (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => handleShareAction(item.name)}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-2xl hover:bg-slate-100 transition"
                >
                  <div className={`w-12 h-12 rounded-2xl ${item.bg} flex items-center justify-center text-xl shadow`}>
                    {item.icon}
                  </div>
                  <span className="text-xs font-bold text-slate-700">{item.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* INVITE FRIEND MODAL */}
      {friendInviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-3xl bg-[#191130] border border-white/15 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-white">Invite Friends to Room</div>
              <button
                type="button"
                onClick={() => setFriendInviteOpen(false)}
                className="text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {inviteCandidates.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-6">
                  Add friends from Discover or Messages to invite them directly.
                </div>
              ) : (
                inviteCandidates.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between p-2 rounded-2xl bg-white/5 border border-white/10"
                  >
                    <div className="flex items-center gap-2">
                      <VideoVipFrame
                        src={f.avatar_url}
                        name={f.username}
                        svipLevel={f.svip_level}
                        vipLevel={f.vip_level}
                        equippedFrame={f.equipped_frame}
                        selectedFrameId={f.selected_frame_id}
                        frameEquipped={f.frame_equipped !== 0}
                        size="xs"
                        showBadge={false}
                      />
                      <div>
                        <div className="text-xs font-bold text-white">{f.username}</div>
                        <div className="text-[10px] text-slate-400">ID:{f.unique_uid}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInviteFriend(f.id, f.username)}
                      className="px-3 py-1.5 rounded-xl bg-amber-400 text-black text-[11px] font-extrabold"
                    >
                      Invite
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* START PK BATTLE MODAL */}
      {pkModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-3xl bg-[#1a1033] border border-rose-400/30 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-white flex items-center gap-1.5">
                <Swords className="w-4 h-4 text-rose-400" /> Start PK Battle
              </div>
              <button type="button" onClick={() => setPkModalOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={pkOpponent}
              onChange={(e) => setPkOpponent(e.target.value)}
              placeholder="Challenger Room / Squad Name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onOpenPk}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-xs font-bold text-slate-200"
              >
                PK Arena
              </button>
              <button
                type="button"
                onClick={handleStartPk}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-600 text-white text-xs font-extrabold"
              >
                Launch 3m PK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXIT ROOM ACTION SHEET */}
      {exitSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="animate-sheet-up max-w-sm w-full rounded-t-3xl sm:rounded-3xl bg-[#160b2c] border border-rose-400/35 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={room.coverUrl || activeTheme.image}
                  alt={room.title}
                  className="w-10 h-10 rounded-xl object-cover border border-white/20 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-white truncate">{room.title}</div>
                  <div className="text-[11px] text-slate-400">
                    {mySeat ? `Seated on Mic No.${mySeat.seatNumber}` : 'Listening in room'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExitSheetOpen(false)}
                className="p-1.5 rounded-full bg-white/10 text-slate-300 hover:text-white"
                aria-label="Close Exit Menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 pt-1">
              <div className={`grid ${onKeepRoom ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
                {onKeepRoom && (
                  <button
                    type="button"
                    onClick={() => {
                      setExitSheetOpen(false);
                      onKeepRoom({
                        title: room.title,
                        coverUrl: room.coverUrl || activeTheme.image,
                      });
                    }}
                    className="py-3.5 px-2 rounded-2xl bg-gradient-to-b from-emerald-500 to-teal-600 text-white text-xs font-black flex flex-col items-center justify-center gap-1.5 shadow-lg active:scale-95 transition"
                  >
                    <Minimize2 className="w-5 h-5" />
                    <span>Keep</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setExitSheetOpen(false);
                    setShareOpen(true);
                  }}
                  className="py-3.5 px-2 rounded-2xl bg-gradient-to-b from-sky-500 to-indigo-600 text-white text-xs font-black flex flex-col items-center justify-center gap-1.5 shadow-lg active:scale-95 transition"
                >
                  <Share2 className="w-5 h-5" />
                  <span>Share</span>
                </button>

                <button
                  type="button"
                  disabled={exitingRoom}
                  onClick={() => void handleExitRoomCleanly()}
                  className="py-3.5 px-2 rounded-2xl bg-gradient-to-b from-rose-500 to-red-600 text-white text-xs font-black flex flex-col items-center justify-center gap-1.5 shadow-lg active:scale-95 transition disabled:opacity-60"
                >
                  <DoorOpen className="w-5 h-5" />
                  <span>{exitingRoom ? 'Exiting...' : 'Exit'}</span>
                </button>
              </div>

              {mySeat && (
                <button
                  type="button"
                  onClick={() => {
                    setExitSheetOpen(false);
                    void leaveSeatDirect();
                  }}
                  className="w-full py-3 rounded-2xl bg-amber-400/20 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center justify-center gap-2"
                >
                  <MicOff className="w-4 h-4" />
                  <span>Step Down from Mic (Keep Listening)</span>
                </button>
              )}

              {(myRole === 'owner' || currentUser.role === 'admin') && (
                <button
                  type="button"
                  disabled={exitingRoom}
                  onClick={() => void handleCloseRoomAsOwner()}
                  className="w-full py-2.5 rounded-2xl bg-rose-950/70 border border-rose-400/35 text-rose-200 text-xs font-extrabold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Power className="w-4 h-4" />
                  <span>End &amp; Close Room</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setExitSheetOpen(false)}
                className="w-full py-2.5 rounded-2xl bg-white/10 text-xs font-bold text-slate-200"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ROOM SETTINGS MODAL */}
      {settingsOpen && (
        <RoomSettingsModal
          room={room}
          canEdit={canEditSettings}
          partyMode={partyMode}
          onTogglePartyMode={handleTogglePartyMode}
          onClose={() => setSettingsOpen(false)}
          onUpdatedRoom={(nextRoom) => setRoom(nextRoom)}
        />
      )}

      {/* ROOM ADMIN & MANAGEMENT MODAL */}
      {manageOpen && canModerate && (
        <RoomManagementModal
          room={room}
          currentUserId={currentUser.id}
          initialTab={manageTab}
          canEditSettings={canEditSettings}
          onClose={() => setManageOpen(false)}
          onUpdatedRoom={(nextRoom) => setRoom(nextRoom)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenPk={() => setPkModalOpen(true)}
          onToast={showToast}
        />
      )}

      {/* ROOM CUSTOMIZATION STUDIO */}
      {customizeOpen && canEditSettings && (
        <RoomCustomizationModal
          room={room}
          onClose={() => setCustomizeOpen(false)}
          onUpdatedRoom={(nextRoom) => setRoom(nextRoom)}
          onToast={showToast}
        />
      )}

      {/* ROOM LUCKY GAMES DRAWER */}
      {gamesDrawerOpen && (
        <RoomGamesDrawer
          roomId={room.id}
          user={currentUser}
          onUpdateUser={onUpdateUser}
          onClose={() => setGamesDrawerOpen(false)}
          onOpenPk={() => {
            setGamesDrawerOpen(false);
            setPkModalOpen(true);
          }}
          onOpenLuckyBag={() => {
            setGamesDrawerOpen(false);
            setLuckyBagModalMode(activeLuckyBag && activeLuckyBag.status === 'active' ? 'open' : 'send');
            setLuckyBagModalOpen(true);
          }}
          onOpenSettings={() => {
            setGamesDrawerOpen(false);
            setSettingsOpen(true);
          }}
          onCleanChat={handleCleanChat}
          canControlMusic={canControlMusic}
          onPickMusic={() => {
            if (!canControlMusic) {
              showToast('Sirf Room Owner ya Room Admin music laga sakte hain! 🎵');
              return;
            }
            musicInputRef.current?.click();
          }}
          musicTrackName={musicTrackName}
          musicDjName={musicDjName}
          musicPlaying={musicPlaying && !musicAutoplayBlocked}
          musicUploading={musicUploading}
          musicVolume={musicVolume}
          onToggleMusicPlay={handleToggleMusicPlayback}
          onChangeMusicVolume={setMusicVolume}
          onStopMusic={handleClearMusicTrack}
          onToast={showToast}
          roomGameState={roomGameState}
          gameEnabled={room.gameEnabled !== false}
          quickBetChip={quickBetChip}
          onChangeBetChip={setQuickBetChip}
          placingRoomBet={placingRoomBet}
          onPlaceRoomBet={(choice) => {
            void handlePlaceQuickBet(choice);
          }}
        />
      )}

      {/* ROOM LUCKY BAG SEND MODAL */}
      {luckyBagModalOpen && (
        <LuckyBagModal
          roomId={room.id}
          user={currentUser}
          initialMode={luckyBagModalMode}
          activeBag={activeLuckyBag}
          onUpdateActiveBag={setActiveLuckyBag}
          onUpdateUser={onUpdateUser}
          onClose={() => setLuckyBagModalOpen(false)}
          onToast={showToast}
        />
      )}

      {/* COMPACT LUCKY BAG COIN WIN POPUP CARD (NO FULL DASHBOARD) */}
      {luckyBagWinCard && (
        <div
          onClick={() => setLuckyBagWinCard(null)}
          className="fixed inset-0 z-[96] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[260px] rounded-3xl border-2 border-amber-300 p-5 text-center space-y-2.5 shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_36px_rgba(251,191,36,0.45)]"
            style={{
              background:
                'linear-gradient(165deg, #ef4444 0%, #b91c1c 48%, #7c2d12 100%)',
            }}
          >
            <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 border-2 border-yellow-100 flex items-center justify-center shadow-lg">
              <span className="text-3xl leading-none">🧧</span>
            </div>
            <div className="text-xs font-extrabold text-amber-100 uppercase tracking-wider">
              Lucky Bag Opened!
            </div>
            <div className="text-3xl font-display font-black text-yellow-300 tabular-nums drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]">
              +{luckyBagWinCard.coinsWon.toLocaleString()} 🪙
            </div>
            <div className="text-[11px] font-semibold text-amber-100/85 truncate">
              From {luckyBagWinCard.senderName}
            </div>
            <button
              type="button"
              onClick={() => setLuckyBagWinCard(null)}
              className="mt-1 px-6 py-1.5 rounded-full bg-gradient-to-b from-yellow-200 via-yellow-400 to-amber-500 text-slate-950 text-xs font-black shadow"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* INVITE USERS MODAL (WHATSAPP DIRECT VOICE CHAT LINK) */}
      {inviteUsersOpen && (
        <InviteUsersModal
          user={currentUser}
          roomId={room.id}
          roomTitle={room.title}
          onUpdateUser={onUpdateUser}
          onClose={() => setInviteUsersOpen(false)}
        />
      )}

      {/* REAL-TIME VOICE FX STUDIO MODAL */}
      {fxModalOpen && (
        <VoiceFxModal
          micEnabled={micEnabled}
          fxSettings={fxSettings}
          monitorEnabled={monitorEnabled}
          bands={fxBands}
          onToggleMic={() => void handleToggleMyMic()}
          onChangeFx={handleChangeFx}
          onToggleMonitor={handleToggleMonitor}
          onClose={() => setFxModalOpen(false)}
        />
      )}

      {/* PRIVATE ROOM OWNER TARGET MODAL */}
      {myTargetModalOpen && (room.ownerId === currentUser.id || currentUser.role === 'admin') && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setMyTargetModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up max-w-lg w-full rounded-t-3xl sm:rounded-3xl bg-[#041b12] border border-amber-400/50 p-4 space-y-3 max-h-[88vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="font-display font-black text-sm text-amber-300 flex items-center gap-1.5">
                <Target className="w-4 h-4" /> Room Sport Target Progress
              </span>
              <button
                type="button"
                onClick={() => setMyTargetModalOpen(false)}
                className="p-1.5 rounded-full bg-white/10 text-slate-200 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <MyRoomTargetCard roomId={room.id} />
          </div>
        </div>
      )}

      {/* 100 ENERGY CYBERPUNK LAUNCHPAD & REWARD HISTORY MODAL (OVERHAULED MATCHING REFERENCE) */}
      {rocketModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setRocketModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up max-w-md w-full rounded-t-3xl sm:rounded-3xl bg-[#040717] border border-cyan-400/50 overflow-hidden max-h-[92vh] overflow-y-auto shadow-[0_20px_70px_rgba(34,211,238,0.32)]"
          >
            {(() => {
              void rocketClockTick;
              const energy = Math.min(100, Math.max(0, Number(rocketStatusData?.rocketEnergy ?? room.rocketEnergy ?? 0)));
              const progressCoins = Number(rocketStatusData?.progressCoins ?? room.rocketProgressCoins ?? 0);
              const targetCoins = Number(rocketStatusData?.targetCoins ?? room.rocketTargetCoins ?? 15_000_000);
              const activeTier = Math.min(5, Math.max(1, Number(rocketStatusData?.rocketTier ?? room.rocketTier ?? 1)));
              const displayTier = rocketSelectedTier ?? activeTier;
              const cycleNumber = Number(rocketStatusData?.cycleNumber ?? room.rocketCycleNumber ?? 1);
              const completedToday = Boolean(
                rocketStatusData?.completedToday ?? room.rocketCompletedToday ?? cycleNumber > 5
              );
              const rewardCoins = Number(rocketStatusData?.rewardCoins ?? room.rocketRewardCoins ?? 2_000_000);
              const frameEntryReward = Number(rocketStatusData?.frameEntryRewardCoins ?? 800_000);
              const rocketEnabled = (rocketStatusData?.enabled ?? room.rocketEnabled) !== false;
              const autoLaunch = rocketStatusData?.autoLaunch ?? true;
              const nextResetAtMs = Number(rocketStatusData?.nextResetAtMs || Date.now() + 11 * 3600_000);
              const diffReset = Math.max(0, nextResetAtMs - Date.now());
              const resetHrs = Math.floor(diffReset / 3_600_000);
              const resetMins = Math.floor((diffReset % 3_600_000) / 60_000);
              const resetSecs = Math.floor((diffReset % 60_000) / 1_000);
              const resetCountdownText = `${String(resetHrs).padStart(2, '0')}:${String(resetMins).padStart(2, '0')}:${String(resetSecs).padStart(2, '0')}`;

              const tiers =
                rocketStatusData?.tiers && rocketStatusData.tiers.length > 0
                  ? rocketStatusData.tiers
                  : DEFAULT_ROCKET_TIERS.map((t) => ({ ...t }));
              const selectedTierObj = tiers.find((t) => t.tier === displayTier) || tiers[0];
              const topContributor = rocketStatusData?.topContributor || rocketStatusData?.contributors?.[0] || null;
              const rewardSlots = rocketStatusData?.rewardSlots?.[rocketRewardTab] || [];

              return (
                <>
                  {/* CYBERPUNK LAUNCHPAD STAGE — PIXEL-ALIGNED 2:3 ASPECT RATIO */}
                  <div className="relative w-full max-w-[390px] aspect-[2/3] mx-auto bg-[#030513] overflow-hidden select-none text-white">
                    <img
                      src="/assets/rockets/launchpad_bg.webp"
                      alt="Rocket Launchpad"
                      className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                    />

                    {/* Top Header & Close */}
                    <div className="absolute top-2 inset-x-2.5 z-30 flex items-center justify-between gap-2">
                      <div className="px-2.5 py-1 rounded-full bg-[#060b24]/85 border border-cyan-400/55 backdrop-blur-md flex items-center gap-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.65)]">
                        <span className={`w-2 h-2 rounded-full ${completedToday ? 'bg-emerald-400' : 'bg-cyan-300 animate-pulse'}`} />
                        <span className="text-[10.5px] font-black text-white tracking-tight">
                          {completedToday ? '5/5 Complete · Resets 12:00 AM' : `LV${displayTier} Rocket · #${cycleNumber}/5`}
                        </span>
                        {!rocketEnabled && (
                          <span className="px-1.5 py-0.2 rounded bg-rose-500/85 text-[8.5px] font-black text-white">
                            PAUSED
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setRocketModalOpen(false)}
                        aria-label="Close Rocket Modal"
                        className="p-1.5 rounded-full bg-[#060b24]/85 border border-white/25 hover:bg-white/20 text-white shadow-lg"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Top #1 Circular Contributor DP Ring Above Rocket */}
                    <div className="absolute top-[10.4%] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center">
                      <div className="relative">
                        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full p-[2px] bg-gradient-to-br from-amber-200 via-yellow-400 to-cyan-400 shadow-[0_0_22px_rgba(251,191,36,0.75)]">
                          <div className="w-full h-full rounded-full overflow-hidden bg-[#0a102d] flex items-center justify-center">
                            {topContributor?.avatarUrl ? (
                              <img
                                src={topContributor.avatarUrl}
                                alt={topContributor.username}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Crown className="w-5 h-5 text-amber-300" />
                            )}
                          </div>
                        </div>
                        <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full bg-gradient-to-r from-amber-300 to-orange-500 text-black text-[8px] font-black shadow whitespace-nowrap">
                          TOP #1
                        </span>
                      </div>
                      <div className="mt-2 px-2 py-0.5 rounded-full bg-[#050a22]/80 border border-cyan-400/40 text-[9px] font-extrabold text-amber-200 max-w-[148px] truncate shadow">
                        {topContributor
                          ? `${topContributor.username} · ${formatCompactRocketCoins(topContributor.coinsSent)}`
                          : 'Waiting for #1 Sender'}
                      </div>
                    </div>

                    {/* Left Vertical LV5..LV1 Neon Strip (Inside Drawn Blue Tube) */}
                    <div className="absolute left-[2.6%] top-[9.2%] w-[14.2%] h-[52.8%] z-20 flex flex-col items-center justify-between py-1.5 px-0.5">
                      {[5, 4, 3, 2, 1].map((tierNum) => {
                        const tObj = tiers.find((t) => t.tier === tierNum);
                        const isSel = displayTier === tierNum;
                        const isLive = activeTier === tierNum;
                        return (
                          <button
                            key={tierNum}
                            type="button"
                            onClick={() => setRocketSelectedTier(tierNum)}
                            className={`w-full rounded-lg py-0.5 px-0.5 flex flex-col items-center justify-center transition ${
                              isSel
                                ? 'bg-amber-400/25 ring-1.5 ring-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.75)]'
                                : 'bg-[#09123b]/65 hover:bg-indigo-900/75 border border-cyan-400/25'
                            } ${tObj && !tObj.enabled ? 'opacity-45 grayscale' : ''}`}
                          >
                            <img
                              src={getRocketTierImage(tierNum)}
                              alt={`LV${tierNum}`}
                              className="w-6 h-7 sm:w-7 sm:h-8 object-contain drop-shadow-[0_2px_5px_rgba(0,0,0,0.8)]"
                            />
                            <span
                              className={`mt-0.5 px-1 rounded-full text-[7.5px] font-black leading-tight ${
                                isLive
                                  ? 'bg-gradient-to-r from-amber-300 to-orange-500 text-black'
                                  : tierNum === 5
                                  ? 'bg-amber-500/35 text-amber-200'
                                  : 'bg-cyan-500/30 text-cyan-100'
                              }`}
                            >
                              {tierNum === 5 ? 'LV5★' : `LV${tierNum}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Center Launchpad Animated Rocket Seated Squarely on Pad with Live Nozzle Fire */}
                    <div className="absolute left-1/2 -translate-x-1/2 bottom-[40.6%] z-10 flex flex-col items-center pointer-events-none">
                      {/* Launchpad Radiant Fire Reflection on Deck */}
                      {rocketEnabled && (
                        <div
                          aria-hidden="true"
                          className="absolute -bottom-5 w-28 h-8 rounded-full blur-md opacity-90"
                          style={{
                            background:
                              'radial-gradient(ellipse at 50% 50%, rgba(254,240,138,0.85) 0%, rgba(249,115,22,0.58) 52%, transparent 100%)',
                          }}
                        />
                      )}
                      <div
                        className={`relative flex flex-col items-center ${
                          rocketEnabled ? 'animate-rocket-pad-float' : 'grayscale opacity-70'
                        }`}
                      >
                        {/* Live Roaring Thruster Flame Cones Shooting Directly Below Nozzles */}
                        {rocketEnabled && (
                          <div
                            aria-hidden="true"
                            className="absolute left-1/2 -translate-x-1/2 -bottom-7 flex items-start justify-center gap-1.5 z-0"
                          >
                            {(displayTier <= 2 ? [0, 1] : [0, 1, 2]).map((idx) => (
                              <div
                                key={idx}
                                className="animate-rocket-flame relative flex flex-col items-center"
                                style={{
                                  animationDelay: `${idx * 45}ms`,
                                  width: idx === 1 && displayTier >= 3 ? '16px' : '13px',
                                  height: energy >= 70 ? '42px' : '30px',
                                }}
                              >
                                <span
                                  className="absolute inset-0 rounded-b-full blur-[2px]"
                                  style={{
                                    background:
                                      'linear-gradient(to bottom, #ffffff 0%, #fef08a 26%, #fb923c 62%, rgba(239,68,68,0.35) 85%, transparent 100%)',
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
                        )}
                        <img
                          src={getRocketTierImage(displayTier)}
                          alt={`Level ${displayTier} Rocket`}
                          className="relative z-10 w-28 h-40 sm:w-32 sm:h-44 object-contain drop-shadow-[0_12px_24px_rgba(251,146,60,0.55)]"
                        />
                      </div>
                    </div>

                    {/* Manual Launch Trigger when Auto Launch Disabled & Energy = 100 */}
                    {rocketEnabled && !autoLaunch && energy >= 100 && (
                      <div className="absolute left-1/2 -translate-x-1/2 bottom-[40%] z-30">
                        <button
                          type="button"
                          onClick={() => void handleManualRocketLaunch()}
                          disabled={launchingManualRocket}
                          className="px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 text-black text-[11px] font-black shadow-[0_0_24px_rgba(251,191,36,0.95)] animate-pulse disabled:opacity-60"
                        >
                          {launchingManualRocket ? 'Launching...' : '🚀 Launch Rocket'}
                        </button>
                      </div>
                    )}

                    {/* Digital HH:MM:SS RESET COUNTDOWN Cleanly Below Pad Deck */}
                    <div className="absolute left-1/2 -translate-x-1/2 bottom-[33.4%] z-20 flex flex-col items-center">
                      <div className="px-2.5 py-[2px] rounded-md bg-[#05102b]/95 border border-cyan-400/75 shadow-[0_0_14px_rgba(34,211,238,0.45)] font-mono text-[11px] sm:text-xs font-black tracking-widest text-cyan-200 tabular-nums">
                        {resetCountdownText}
                      </div>
                      <div className="text-[7.5px] font-black uppercase tracking-[0.18em] text-sky-200/95 mt-0.5 drop-shadow">
                        RESET COUNTDOWN
                      </div>
                    </div>

                    {/* Right Energy Glass Cylinder + % Plaque + ? + Records */}
                    <div className="absolute right-[4.6%] top-[28.6%] w-[8.6%] h-[20.6%] z-10 flex flex-col justify-end items-center rounded-full overflow-hidden pointer-events-none">
                      <div
                        className="w-full rounded-b-full bg-gradient-to-t from-cyan-400 via-fuchsia-500 to-amber-300 transition-all duration-500 opacity-95 shadow-[0_0_14px_rgba(56,189,248,0.9)]"
                        style={{ height: `${energy}%` }}
                      />
                    </div>
                    <div className="absolute right-[3.1%] top-[50.1%] w-[11.6%] h-[3.2%] z-20 flex items-center justify-center pointer-events-none">
                      <span className="text-[9px] font-black text-amber-200 tabular-nums drop-shadow leading-none">
                        {energy}%
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setRocketRulesOpen((v) => !v)}
                      aria-label="Rocket Launch Rules"
                      title="Rocket Rules & Rewards"
                      className="absolute right-[2.9%] top-[56.6%] w-8 h-8 z-20 rounded-full hover:bg-cyan-400/25 transition"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        setRocketRulesOpen(false);
                        rocketRecordsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      aria-label="Scroll to Rocket Launch Records"
                      title="View Launch Records"
                      className="absolute right-[1.4%] top-[63.5%] w-[15.8%] h-[4.4%] z-20 rounded-md hover:bg-fuchsia-400/20 transition"
                    />

                    {/* Rules Popover inside Stage */}
                    {rocketRulesOpen && (
                      <div className="absolute inset-x-3.5 top-12 z-30 rounded-2xl bg-[#0b1026]/95 border border-cyan-300/60 p-3.5 text-white shadow-2xl space-y-2 backdrop-blur-md">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-cyan-200">Rocket Rules &amp; Payouts</span>
                          <button
                            type="button"
                            onClick={() => setRocketRulesOpen(false)}
                            className="p-1 rounded-full bg-white/10 text-slate-200"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[10.5px] text-slate-200 leading-relaxed">
                          Send gifts in this room to charge the Rocket from 0 to 100%. At 100%, LV{displayTier} Rocket launches with a{' '}
                          +{(selectedTierObj?.rewardCoins || rewardCoins).toLocaleString()} Coins pool (Target:{' '}
                          {(selectedTierObj?.targetCoins || targetCoins).toLocaleString()} Coins) plus +
                          {frameEntryReward.toLocaleString()} Frame Entry bonus!
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                          <div className="rounded-lg bg-white/5 px-2 py-1 border border-fuchsia-400/30">
                            <span className="text-fuchsia-200 font-bold">Entry Frame:</span>{' '}
                            <span className="text-amber-300 font-black">29% Pool</span>
                          </div>
                          <div className="rounded-lg bg-white/5 px-2 py-1 border border-amber-400/30">
                            <span className="text-amber-200 font-bold">#1 Fast Winner:</span>{' '}
                            <span className="text-cyan-300 font-black">40% Backup</span>
                          </div>
                          <div className="rounded-lg bg-white/5 px-2 py-1 border border-cyan-400/30">
                            <span className="text-cyan-200 font-bold">#2 Winner:</span>{' '}
                            <span className="text-cyan-300 font-black">30% Backup</span>
                          </div>
                          <div className="rounded-lg bg-white/5 px-2 py-1 border border-purple-400/30">
                            <span className="text-purple-200 font-bold">#3 Winner:</span>{' '}
                            <span className="text-cyan-300 font-black">15% Backup</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Bottom Rewards Tabs Seated in Artwork's Neon Header Strip */}
                    <div className="absolute inset-x-[4%] top-[68.1%] h-[4.6%] z-20 grid grid-cols-4 gap-1 px-1 items-center">
                      {(
                        [
                          { id: 'top1', label: 'Top1' },
                          { id: 'top2', label: 'Top2' },
                          { id: 'top3', label: 'Top3' },
                          { id: 'inRoom', label: 'In Room' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setRocketRewardTab(tab.id)}
                          className={`h-full rounded-t-md text-[10px] font-black transition flex items-center justify-center ${
                            rocketRewardTab === tab.id
                              ? 'text-amber-300 border-b-2 border-amber-300 bg-cyan-400/15'
                              : 'text-sky-200/80 hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* 5 Transparent Reward Slots Seated Directly Inside Artwork's 5 Neon Boxes */}
                    <div className="absolute inset-x-[3.3%] top-[73.4%] h-[12.4%] z-20 grid grid-cols-5 gap-[1.8%] items-stretch">
                      {(rewardSlots.length > 0
                        ? rewardSlots
                        : tiers.slice(0, 5).map((t) => ({
                            id: `tier_${t.tier}`,
                            label: `LV${t.tier}`,
                            subLabel: `+${formatCompactRocketCoins(t.rewardCoins)}`,
                            possibilityBadge: undefined,
                            icon: '🚀',
                            assetUrl: getRocketTierImage(t.tier),
                            kind: 'coins' as const,
                          }))
                      )
                        .slice(0, 5)
                        .map((slot, sIdx) => {
                          const isRocketFrameSlot = slot.id.startsWith('frame_rocket_');
                          const rktTierNum = isRocketFrameSlot
                            ? Math.min(5, Math.max(1, Number(slot.id.replace('frame_rocket_', '')) || 1))
                            : 0;
                          return (
                            <div
                              key={slot.id}
                              className={`relative flex flex-col items-center justify-center px-0.5 pb-0.5 text-center ${
                                sIdx === 0 ? 'pt-3.5' : 'pt-1.5'
                              }`}
                            >
                              {slot.assetUrl ? (
                                <div className="relative flex items-center justify-center mb-0.5">
                                  <img
                                    src={slot.assetUrl}
                                    alt={slot.label}
                                    className={`w-7 h-7 sm:w-8 sm:h-8 object-contain rounded drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)] ${
                                      isRocketFrameSlot || slot.id.startsWith('entry_rocket_') ? 'animate-pulse' : ''
                                    }`}
                                  />
                                  {isRocketFrameSlot && rktTierNum > 0 && (
                                    <img
                                      src={getRocketTierImage(rktTierNum)}
                                      alt=""
                                      className="pointer-events-none absolute -bottom-0.5 -right-1 w-3.5 h-3.5 object-contain rotate-[22deg] drop-shadow"
                                    />
                                  )}
                                </div>
                              ) : (
                                <span className="text-base sm:text-lg leading-none mb-0.5">{slot.icon}</span>
                              )}
                              <div className="text-[7.5px] sm:text-[8px] font-black text-amber-200 tabular-nums leading-tight truncate w-full drop-shadow">
                                {slot.subLabel}
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    {/* Bottom Progress & Top 3 Contributors Bar Aligned Inside Bottom Neon Capsule */}
                    <button
                      type="button"
                      onClick={() =>
                        rocketRecordsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }
                      className="absolute inset-x-[4.5%] top-[90.4%] h-[7.2%] z-20 rounded-full overflow-hidden flex items-center justify-between px-3 text-[9.5px] sm:text-[10px] hover:brightness-110 transition"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 bg-gradient-to-r from-cyan-500/35 via-fuchsia-500/35 to-amber-400/35 transition-all duration-500 pointer-events-none"
                        style={{ width: `${Math.min(100, Math.max(0, energy))}%` }}
                      />
                      <span className="relative z-10 font-black text-amber-200 tabular-nums truncate drop-shadow">
                        {progressCoins.toLocaleString()} / {targetCoins.toLocaleString()} Coins
                      </span>
                      <span className="relative z-10 font-black text-cyan-200 shrink-0 drop-shadow ml-2">
                        Top 3 ({rocketStatusData?.contributors?.length ?? 0}) ▾
                      </span>
                    </button>
                  </div>

                  {/* BELOW LAUNCHPAD: TOP 3 CONTRIBUTORS & LAUNCH HISTORY */}
                  <div ref={rocketRecordsRef} className="p-4 space-y-4 bg-gradient-to-b from-[#0b0e29] to-[#070517]">
                    {/* Active Cycle Qualified Senders */}
                    <div className="space-y-1.5">
                      <div className="text-xs font-extrabold text-amber-200">
                        Top 3 &amp; Active Cycle Contributors ({rocketStatusData?.contributors.length ?? 0})
                      </div>
                      {loadingRocketStatus && !rocketStatusData ? (
                        <div className="text-xs text-slate-400 py-3 text-center">Loading rocket data...</div>
                      ) : !rocketStatusData || rocketStatusData.contributors.length === 0 ? (
                        <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center text-[11px] text-slate-400">
                          Send gifts in this room to charge Rocket Energy toward 100%!
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {rocketStatusData.contributors.map((c, idx) => (
                            <div
                              key={c.userId}
                              className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/5 border border-white/10 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-5 text-center font-black text-amber-300 tabular-nums">#{idx + 1}</span>
                                <VideoVipFrame
                                  src={c.avatarUrl}
                                  name={c.username}
                                  svipLevel={c.svipLevel}
                                  equippedFrame={c.equippedFrame}
                                  frameEquipped={c.frameEquipped}
                                  size="xs"
                                  showBadge={false}
                                />
                                <div className="min-w-0">
                                  <div className="font-bold text-white truncate max-w-[140px]">{c.username}</div>
                                  <div className="text-[9.5px] text-slate-400 tabular-nums">ID:{c.uniqueUid}</div>
                                </div>
                              </div>
                              <div className="font-black text-amber-300 tabular-nums shrink-0">
                                🪙 {c.coinsSent.toLocaleString()}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Persisted Launch & Reward History */}
                    <div className="space-y-2">
                      <div className="text-xs font-extrabold text-cyan-200">
                        Launch &amp; Reward History ({rocketStatusData?.history.length ?? 0})
                      </div>
                      {!rocketStatusData || rocketStatusData.history.length === 0 ? (
                        <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center text-[11px] text-slate-400">
                          No completed rocket launches in this room yet.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {rocketStatusData.history.map((ev) => (
                            <div
                              key={ev.id}
                              className="rounded-2xl bg-white/5 border border-amber-400/25 p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-black text-amber-300">
                                  🚀 LV{ev.rocketTier || ((ev.cycleNumber - 1) % 5) + 1} · #{ev.cycleNumber} · {ev.triggerUsername}
                                </span>
                                <span className="font-extrabold text-emerald-300 tabular-nums">
                                  +{ev.totalDistributedCoins.toLocaleString()} Coins
                                </span>
                              </div>
                              <div className="space-y-1">
                                {ev.winners.map((w) => (
                                  <div
                                    key={`${ev.id}_${w.userId}_${w.rank}`}
                                    className="flex items-center justify-between gap-2 text-[10.5px] bg-black/35 rounded-xl px-2.5 py-1.5"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="font-black text-amber-300">#{w.rank}</span>
                                      <span className="font-bold text-white truncate max-w-[110px]">{w.username}</span>
                                      <span className="text-[9px] text-cyan-200/85 truncate">{w.roleLabel}</span>
                                    </div>
                                    <div className="text-right shrink-0 tabular-nums">
                                      <span className="font-black text-amber-200">+{w.totalCoins.toLocaleString()}</span>
                                      <span className="text-[9px] text-slate-400 ml-1">
                                        (EF {w.entryFrameCoins} / Bk {w.backupCoins})
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
