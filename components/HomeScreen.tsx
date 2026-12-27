import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Flame,
  Trophy,
  Globe,
  X,
  Search,
  Heart,
  Shield,
  BarChart2,
  Plus,
  ChevronLeft,
  ChevronRight,
  Upload,
  CalendarCheck2,
  Crown,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { wsClient } from '../services/wsClient';
import { auth as firebaseAuth, syncCloudUserMedia, syncCloudUserRoom } from '../services/firebase';
import { readImageFileAsDataUrl, compressImageToCloudDataUrl } from '../utils/imagePicker';
import {
  COUNTRIES,
  LANGUAGES,
  ROOM_CATEGORIES,
  RoomSummary,
  CompactUser,
  UserProfile,
  HomeBannerItem,
  HomeHighlights,
} from '../types';
import { CoverImage, UserAvatar } from './MediaFallback';
import { DailyCheckinCard } from './DailyCheckinCard';
import { VideoVipFrame, SuperAdminIdTag, CoinSellerIdTag, OfficialIdTag, CustomUidPlate } from './VideoVipFrame';
import { CpHeartLevelBadge } from './CpHeartLevelBadge';
import { CURATED_IMAGE_THEMES } from '../constants/roomThemes';

interface HomeScreenProps {
  user: UserProfile;
  onUpdateUser?: (user: UserProfile) => void;
  onEnterRoom: (roomId: string, meta?: { title?: string; coverUrl?: string }) => void;
  onSelectUser: (userId: string) => void;
  onOpenPk: () => void;
  onOpenRankings: () => void;
  onOpenDiscover: () => void;
  onOpenCp: () => void;
  onOpenFamily: () => void;
  onOpenSvip: () => void;
  onOpenStore: () => void;
  onOpenRechargeEvent: () => void;
  onOpenBannerTarget?: (target: 'weekly_star' | 'recharge_event' | 'room_target' | 'christmas_event') => void;
  createModalOpen: boolean;
  setCreateModalOpen: (open: boolean) => void;
}

function getFlagEmoji(country: string): string {
  switch (country) {
    case 'Pakistan':
      return '🇵🇰';
    case 'UAE':
      return '🇦🇪';
    case 'Turkey':
      return '🇹🇷';
    case 'Saudi Arabia':
      return '🇸🇦';
    case 'UK':
      return '🇬🇧';
    case 'USA':
      return '🇺🇸';
    case 'India':
      return '🇮🇳';
    default:
      return '🌍';
  }
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  user,
  onUpdateUser,
  onEnterRoom,
  onSelectUser,
  onOpenRankings,
  onOpenDiscover,
  onOpenCp,
  onOpenFamily,
  onOpenRechargeEvent,
  onOpenBannerTarget,
  createModalOpen,
  setCreateModalOpen,
}) => {
  const [topTab, setTopTab] = useState<'mine' | 'popular'>('popular');
  const [mineSubTab, setMineSubTab] = useState<'recently' | 'follow'>('recently');
  const [country, setCountry] = useState('All');
  const [category, setCategory] = useState('Popular');
  const [loading, setLoading] = useState(true);
  const [liveRooms, setLiveRooms] = useState<RoomSummary[]>([]);
  const [myOwnedRoom, setMyOwnedRoom] = useState<RoomSummary | null>(null);
  const [visitedRooms, setVisitedRooms] = useState<RoomSummary[]>([]);
  const [followedLiveRooms, setFollowedLiveRooms] = useState<RoomSummary[]>([]);
  const [newUsers, setNewUsers] = useState<CompactUser[]>([]);
  const [hiddenMineIds, setHiddenMineIds] = useState<string[]>([]);
  const [highlights, setHighlights] = useState<HomeHighlights | null>(null);
  const [checkinModalOpen, setCheckinModalOpen] = useState(false);
  const [mineConfirmRoom, setMineConfirmRoom] = useState<RoomSummary | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const [banners, setBanners] = useState<HomeBannerItem[]>([]);
  const [bannersLoaded, setBannersLoaded] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerStartXRef = useRef<number | null>(null);

  // Create Room Form State
  const [newTitle, setNewTitle] = useState('');
  const [newCat, setNewCat] = useState('Party');
  const [newCountry, setNewCountry] = useState('Pakistan');
  const [newLang, setNewLang] = useState('Urdu');
  const [newSeats, setNewSeats] = useState<8 | 10 | 12 | 13>(12);
  const [newThemeId, setNewThemeId] = useState(CURATED_IMAGE_THEMES[0]?.id || 'aurora_palace');
  const [newCoverDataUrl, setNewCoverDataUrl] = useState<string>('');
  const roomCoverInputRef = useRef<HTMLInputElement | null>(null);
  const [newTags, setNewTags] = useState<string[]>(['Talk']);
  const [customTagInput, setCustomTagInput] = useState('');
  const [newAnnouncement, setNewAnnouncement] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const ROOM_VIBE_TAGS = ['Music', 'Chill', 'Gaming', 'Talk', 'Singing', 'Poetry', 'PK Fun', 'Late Night'];

  const toggleCreateTag = (tag: string) => {
    setNewTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === tag.toLowerCase());
      if (exists) return prev.filter((t) => t.toLowerCase() !== tag.toLowerCase());
      if (prev.length >= 4) return prev;
      return [...prev, tag];
    });
  };

  const handleAddCustomTag = () => {
    const clean = customTagInput.replace(/[#<>]/g, '').trim().slice(0, 18);
    if (!clean) return;
    setNewTags((prev) => {
      if (prev.some((t) => t.toLowerCase() === clean.toLowerCase()) || prev.length >= 4) {
        return prev;
      }
      return [...prev, clean];
    });
    setCustomTagInput('');
  };

  const loadBanners = useCallback(async () => {
    try {
      const res = await api.getBanners();
      if (Array.isArray(res?.banners)) {
        setBanners(res.banners);
      }
    } catch {
      // ignore
    } finally {
      setBannersLoaded(true);
    }
  }, []);

  const loadHome = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getHome({ country, language: 'All', category });
      if (Array.isArray(data?.liveRooms)) {
        setLiveRooms(data.liveRooms);
      }
      setMyOwnedRoom(data?.myOwnedRoom ?? null);
      if (Array.isArray(data?.visitedRooms)) {
        setVisitedRooms(data.visitedRooms);
      }
      if (Array.isArray(data?.followedLiveRooms)) {
        setFollowedLiveRooms(data.followedLiveRooms);
      }
      if (Array.isArray(data?.newUsers)) {
        setNewUsers(data.newUsers);
      }
      if (Array.isArray(data?.hiddenMineRoomIds)) {
        setHiddenMineIds(data.hiddenMineRoomIds);
      }
      if (data?.highlights) {
        setHighlights(data.highlights);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [country, category]);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  useEffect(() => {
    const offRooms = wsClient.on('rooms:updated', () => {
      loadHome();
    });
    const offPresence = wsClient.on('presence:online_updated', () => {
      loadHome();
    });
    const offBanners = wsClient.on('banners:updated', (payload: unknown) => {
      const maybeList =
        payload && typeof payload === 'object' && Array.isArray((payload as { banners?: unknown }).banners)
          ? ((payload as { banners: HomeBannerItem[] }).banners)
          : null;
      if (maybeList) {
        setBanners(maybeList);
        setBannersLoaded(true);
      } else {
        loadBanners();
      }
    });
    return () => {
      offRooms();
      offPresence();
      offBanners();
    };
  }, [loadHome, loadBanners]);

  useEffect(() => {
    if (banners.length === 0) {
      if (heroIndex !== 0) setHeroIndex(0);
    } else if (heroIndex >= banners.length) {
      setHeroIndex(0);
    }
  }, [banners.length, heroIndex]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const id = window.setInterval(() => {
      setHeroIndex((i) => (i + 1) % banners.length);
    }, 4000);
    return () => window.clearInterval(id);
  }, [banners.length, heroIndex]);

  const handlePickRoomCover = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setCreateError('');
    try {
      const dataUrl = await readImageFileAsDataUrl(file, { maxDimension: 1200, quality: 0.88 });
      setNewCoverDataUrl(dataUrl);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to select Room DP image');
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const pendingCoverDataUrl = newCoverDataUrl;
      const res = await api.createRoom({
        title: newTitle,
        category: newCat,
        country: newCountry,
        language: newLang,
        maxSeats: newSeats,
        themeId: newThemeId,
        coverDataUrl: pendingCoverDataUrl || undefined,
        tags: newTags,
        announcement: newAnnouncement.trim() || undefined,
        password: newPassword.trim() || undefined,
      });
      setCreateModalOpen(false);
      setNewTitle('');
      setNewCoverDataUrl('');
      setNewTags(['Talk']);
      setCustomTagInput('');
      setNewAnnouncement('');
      setNewPassword('');
      if (res.room && firebaseAuth.currentUser?.uid) {
        const fbUid = firebaseAuth.currentUser.uid;
        syncCloudUserRoom(
          res.room as unknown as Record<string, unknown>,
          fbUid,
          user.originalUniqueUid || user.uniqueUid,
          { force: true }
        ).catch(() => undefined);
        if (pendingCoverDataUrl) {
          compressImageToCloudDataUrl(pendingCoverDataUrl, { maxDimension: 560, maxChars: 215000 })
            .then((compact) => {
              if (compact) {
                return syncCloudUserMedia({
                  ownerFirebaseUid: fbUid,
                  kind: 'room_cover',
                  targetId: res.room.id,
                  dataUrl: compact,
                  force: true,
                });
              }
              return false;
            })
            .catch(() => undefined);
        }
      }
      await loadHome();
      onEnterRoom(res.room.id, { title: res.room.title, coverUrl: res.room.coverUrl });
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create room');
    } finally {
      setCreating(false);
    }
  };

  const hiddenMineSet = new Set(Array.isArray(hiddenMineIds) ? hiddenMineIds : []);
  const safeLiveRooms = Array.isArray(liveRooms) ? liveRooms : [];
  const existingOwnedRoom =
    myOwnedRoom || safeLiveRooms.find((r) => r.ownerId === user.id && r.id !== 'room_customer_support') || null;

  // If user clicks Go Live while they already have a created room, immediately enter their room (never ask to create again!)
  const handleGoLiveOrCreate = useCallback(async () => {
    if (existingOwnedRoom) {
      setCreateModalOpen(false);
      onEnterRoom(existingOwnedRoom.id, {
        title: existingOwnedRoom.title,
        coverUrl: existingOwnedRoom.coverUrl,
      });
      return;
    }
    try {
      const res = await api.getMyRoom();
      if (res?.room?.id) {
        setMyOwnedRoom(res.room);
        setCreateModalOpen(false);
        onEnterRoom(res.room.id, {
          title: res.room.title,
          coverUrl: res.room.coverUrl,
        });
        return;
      }
    } catch {
      // fall back to modal only if lookup fails
    }
    setCreateModalOpen(true);
  }, [existingOwnedRoom, onEnterRoom, setCreateModalOpen]);

  useEffect(() => {
    if (createModalOpen && existingOwnedRoom) {
      setCreateModalOpen(false);
      onEnterRoom(existingOwnedRoom.id, {
        title: existingOwnedRoom.title,
        coverUrl: existingOwnedRoom.coverUrl,
      });
    }
  }, [createModalOpen, existingOwnedRoom, onEnterRoom, setCreateModalOpen]);

  // Recently visited rooms (other than user's own permanent room pinned at the top of Mine)
  const recentlyVisitedRooms = (() => {
    const map = new Map<string, RoomSummary>();
    const ownId = existingOwnedRoom?.id || '';
    for (const r of Array.isArray(visitedRooms) ? visitedRooms : []) {
      if (!r || !r.id || r.id === 'room_customer_support') continue;
      if (r.id === ownId || r.ownerId === user.id) continue;
      if (hiddenMineSet.has(r.id)) continue;
      if (!map.has(r.id)) {
        map.set(r.id, r);
      }
    }
    return Array.from(map.values());
  })();

  // Live open rooms of users that the current user follows (Mine -> Follow tab)
  const followedLiveDeduplicated = (() => {
    const map = new Map<string, RoomSummary>();
    for (const r of Array.isArray(followedLiveRooms) ? followedLiveRooms : []) {
      if (!r || !r.id || r.id === 'room_customer_support') continue;
      if (r.listenerCount > 0 || r.seatedCount > 0) {
        if (!map.has(r.id)) map.set(r.id, r);
      }
    }
    return Array.from(map.values());
  })();

  const popularRoomsDeduplicated = (() => {
    const map = new Map<string, RoomSummary>();
    for (const r of safeLiveRooms) {
      if (!r || !r.id || r.id === 'room_customer_support') continue;
      if (r.isPinned || r.listenerCount > 0 || r.seatedCount > 0) {
        if (!map.has(r.id)) map.set(r.id, r);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => Number(b.isPinned ? 1 : 0) - Number(a.isPinned ? 1 : 0)
    );
  })();

  const mineSubTabRooms = mineSubTab === 'recently' ? recentlyVisitedRooms : followedLiveDeduplicated;

  const pktNow = new Date(Date.now() + 5 * 60 * 60 * 1000);
  const pktToday = `${pktNow.getUTCFullYear()}-${String(pktNow.getUTCMonth() + 1).padStart(2, '0')}-${String(
    pktNow.getUTCDate()
  ).padStart(2, '0')}`;
  const canCheckInToday = user.lastCheckinDate !== pktToday;

  const handleHideFromMine = async (room: RoomSummary) => {
    try {
      await api.hideMineRoom(room.id);
      setHiddenMineIds((prev) => (prev.includes(room.id) ? prev : [...prev, room.id]));
    } catch {
      // ignore
    } finally {
      setMineConfirmRoom(null);
    }
  };

  const safeBannerIndex = banners.length > 0 ? heroIndex % banners.length : 0;

  const goPrevBanner = () => {
    if (banners.length <= 1) return;
    setHeroIndex((i) => (i - 1 + banners.length) % banners.length);
  };

  const goNextBanner = () => {
    if (banners.length <= 1) return;
    setHeroIndex((i) => (i + 1) % banners.length);
  };

  return (
    <div className="space-y-4 pb-8 text-slate-900">
      {/* Top Switcher Bar matching Reference: Room Icon | Mine  Popular | Search */}
      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={handleGoLiveOrCreate}
          className="w-9 h-9 rounded-2xl bg-blue-100 border border-blue-300 text-blue-700 flex items-center justify-center hover:bg-blue-200/80 shadow-sm transition"
          title={existingOwnedRoom ? `Enter ${existingOwnedRoom.title}` : 'My Voice Room / Go Live'}
          aria-label="Go Live"
        >
          <Plus className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setTopTab('mine')}
            className={`font-display text-base font-extrabold pb-1 border-b-2 transition ${
              topTab === 'mine' ? 'text-blue-700 border-blue-600' : 'text-slate-500 border-transparent hover:text-slate-800'
            }`}
          >
            Mine
          </button>
          <button
            type="button"
            onClick={() => setTopTab('popular')}
            className={`font-display text-base font-extrabold pb-1 border-b-2 transition ${
              topTab === 'popular' ? 'text-blue-700 border-blue-600' : 'text-slate-500 border-transparent hover:text-slate-800'
            }`}
          >
            Popular
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenDiscover}
          className="w-9 h-9 rounded-2xl bg-white border border-blue-200 text-blue-700 flex items-center justify-center hover:bg-blue-50 shadow-sm transition"
          aria-label="Search"
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {topTab === 'mine' ? (
        /* ---------------- MINE TAB: PERMANENT MY ROOM BANNER CARD + RECENTLY / FOLLOW ---------------- */
        <section className="space-y-4">
          {/* Permanent My Room Wide Banner Card */}
          {existingOwnedRoom ? (
            <button
              type="button"
              onClick={() =>
                onEnterRoom(existingOwnedRoom.id, {
                  title: existingOwnedRoom.title,
                  coverUrl: existingOwnedRoom.coverUrl,
                })
              }
              className="w-full rounded-3xl bg-white border border-blue-200/85 hover:border-blue-400 shadow-sm hover:shadow-md p-3.5 flex items-center gap-3.5 text-left transition"
            >
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden shrink-0 bg-slate-100 border border-slate-200/80">
                <CoverImage
                  src={existingOwnedRoom.coverUrl}
                  alt={existingOwnedRoom.title}
                  title={existingOwnedRoom.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="font-display text-base font-extrabold text-slate-900 truncate">
                  {existingOwnedRoom.title}
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-sm leading-none shrink-0">
                    {getFlagEmoji(existingOwnedRoom.country)}
                  </span>
                  <UserAvatar
                    src={existingOwnedRoom.ownerAvatar || user.avatarUrl}
                    name={existingOwnedRoom.ownerName || user.username}
                    className="w-5 h-5 rounded-full object-cover shrink-0 border border-slate-200"
                  />
                  <span className="text-xs font-semibold text-slate-600 truncate">
                    {existingOwnedRoom.ownerName || user.username}
                  </span>
                </div>
                <div className="text-xs text-slate-400 truncate">
                  {existingOwnedRoom.announcement?.trim() || 'Welcome to my room'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 pr-1">
                <BarChart2 className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold text-slate-600 tabular-nums">
                  {existingOwnedRoom.listenerCount}
                </span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGoLiveOrCreate}
              className="w-full rounded-3xl bg-white border border-dashed border-blue-300 hover:border-blue-500 shadow-sm p-4 flex items-center gap-3.5 text-left transition"
            >
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white flex items-center justify-center shrink-0 shadow">
                <Plus className="w-8 h-8" />
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="font-display text-base font-extrabold text-slate-900">
                  Create My Voice Room
                </div>
                <div className="text-xs text-slate-500">
                  Tap once to create your permanent room — it will always stay pinned here.
                </div>
              </div>
            </button>
          )}

          {/* Centered Recently | Follow Sub-Tabs */}
          <div className="grid grid-cols-2 items-center pt-1">
            <button
              type="button"
              onClick={() => setMineSubTab('recently')}
              className="flex flex-col items-center gap-1.5 py-1 transition"
            >
              <span
                className={`font-display text-sm sm:text-base font-extrabold transition ${
                  mineSubTab === 'recently' ? 'text-slate-950' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                Recently
              </span>
              <span
                className={`h-1 w-6 rounded-full transition-opacity ${
                  mineSubTab === 'recently' ? 'bg-amber-400 opacity-100' : 'opacity-0'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setMineSubTab('follow')}
              className="flex flex-col items-center gap-1.5 py-1 transition"
            >
              <span
                className={`font-display text-sm sm:text-base font-extrabold transition ${
                  mineSubTab === 'follow' ? 'text-slate-950' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                Follow
              </span>
              <span
                className={`h-1 w-6 rounded-full transition-opacity ${
                  mineSubTab === 'follow' ? 'bg-amber-400 opacity-100' : 'opacity-0'
                }`}
              />
            </button>
          </div>

          {/* Horizontal Wide Room Cards List (Recently Visited or Live Followed Rooms) */}
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-24 rounded-3xl bg-blue-100/70 animate-pulse" />
              ))}
            </div>
          ) : mineSubTabRooms.length === 0 ? (
            <div className="p-8 rounded-3xl bg-white border border-blue-200/80 text-center space-y-2 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">
                {mineSubTab === 'recently'
                  ? 'Rooms you visit will appear here.'
                  : 'No followed users have a live room open right now.'}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {mineSubTabRooms.map((room) => (
                <button
                  key={`mine-${mineSubTab}-${room.id}`}
                  type="button"
                  onPointerDown={() => {
                    longPressTriggeredRef.current = false;
                    if (mineSubTab !== 'recently' || room.ownerId === user.id) return;
                    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
                    longPressTimerRef.current = window.setTimeout(() => {
                      longPressTriggeredRef.current = true;
                      setMineConfirmRoom(room);
                    }, 550);
                  }}
                  onPointerUp={() => {
                    if (longPressTimerRef.current) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onPointerCancel={() => {
                    if (longPressTimerRef.current) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onPointerLeave={() => {
                    if (longPressTimerRef.current) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onContextMenu={(e) => {
                    if (mineSubTab === 'recently' && room.ownerId !== user.id) {
                      e.preventDefault();
                      longPressTriggeredRef.current = true;
                      setMineConfirmRoom(room);
                    }
                  }}
                  onClick={() => {
                    if (longPressTriggeredRef.current) {
                      longPressTriggeredRef.current = false;
                      return;
                    }
                    onEnterRoom(room.id, { title: room.title, coverUrl: room.coverUrl });
                  }}
                  className="relative w-full rounded-3xl bg-white border border-blue-200/80 hover:border-blue-400 shadow-sm hover:shadow-md p-3.5 flex items-center gap-3.5 text-left transition select-none"
                >
                  <div className="relative w-20 h-20 rounded-2xl overflow-hidden shrink-0 bg-slate-100 border border-slate-200/80">
                    <CoverImage
                      src={room.coverUrl}
                      alt={room.title}
                      title={room.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="font-display text-sm sm:text-base font-extrabold text-slate-900 truncate pr-6">
                      {room.title}
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm leading-none shrink-0">{getFlagEmoji(room.country)}</span>
                      <span className="text-xs font-medium text-slate-500 truncate">{room.ownerName}</span>
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {room.announcement?.trim() || `Welcome to ${room.title}`}
                    </div>
                  </div>
                  <div className="flex flex-col items-end justify-between self-stretch shrink-0 py-0.5">
                    {mineSubTab === 'recently' && room.ownerId !== user.id ? (
                      <span
                        role="button"
                        tabIndex={0}
                        title="Remove from Recently"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMineConfirmRoom(room);
                        }}
                        className="w-6 h-6 rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-1.5 pr-0.5">
                      <BarChart2 className="w-4 h-4 text-amber-400" />
                      <span className="text-xs font-bold text-slate-600 tabular-nums">
                        {room.listenerCount}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
      {/* Hero Section: Top Banner Slider (Popular tab only) + Website Action Hub */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {!bannersLoaded ? (
          <div className="lg:col-span-8 -mx-3.5 sm:mx-0 w-[calc(100%+1.75rem)] sm:w-full aspect-[16/6] rounded-none sm:rounded-3xl bg-blue-100/70 border-y sm:border border-blue-200 animate-pulse" />
        ) : banners.length > 0 ? (
          <div
            aria-label="Home Banner Slider"
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchEnd={(e) => {
              const start = touchStartRef.current;
              touchStartRef.current = null;
              if (!start || banners.length <= 1) return;
              const t = e.changedTouches[0];
              if (!t) return;
              const dx = t.clientX - start.x;
              const dy = t.clientY - start.y;
              if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)) {
                if (dx < 0) goNextBanner();
                else goPrevBanner();
              }
            }}
            onPointerDown={(e) => {
              if (e.pointerType === 'touch') return;
              pointerStartXRef.current = e.clientX;
            }}
            onPointerUp={(e) => {
              if (e.pointerType === 'touch') return;
              const startX = pointerStartXRef.current;
              pointerStartXRef.current = null;
              if (startX === null || banners.length <= 1) return;
              const dx = e.clientX - startX;
              if (Math.abs(dx) > 40) {
                if (dx < 0) goNextBanner();
                else goPrevBanner();
              }
            }}
            className="lg:col-span-8 relative -mx-3.5 sm:mx-0 w-[calc(100%+1.75rem)] sm:w-full aspect-[16/6] rounded-none sm:rounded-3xl overflow-hidden border-y sm:border border-blue-200 shadow-lg shadow-blue-900/10 bg-slate-900 select-none touch-pan-y"
          >
            <div
              className="flex w-full h-full transition-transform duration-500 ease-out"
              style={{ transform: `translateX(-${safeBannerIndex * 100}%)` }}
            >
              {banners.map((b, idx) => {
                const target =
                  b.targetView && b.targetView !== 'none'
                    ? b.targetView
                    : b.bannerType && b.bannerType !== 'custom'
                    ? b.bannerType
                    : 'none';
                const clickable = target !== 'none';
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={!clickable}
                    onClick={() => {
                      if (
                        target === 'weekly_star' ||
                        target === 'recharge_event' ||
                        target === 'room_target' ||
                        target === 'christmas_event'
                      ) {
                        if (onOpenBannerTarget) {
                          onOpenBannerTarget(target);
                        } else if (target === 'recharge_event') {
                          onOpenRechargeEvent();
                        }
                      }
                    }}
                    className={`min-w-full w-full h-full shrink-0 overflow-hidden bg-slate-900 text-left relative ${
                      clickable ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    {b.imageUrl ? (
                      <img
                        src={b.imageUrl}
                        alt={b.title || `Banner ${idx + 1}`}
                        draggable={false}
                        className="w-full h-full object-cover object-center block pointer-events-none select-none"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {banners.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={goPrevBanner}
                  aria-label="Previous Banner"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 border border-white/20 text-white flex items-center justify-center backdrop-blur-sm transition z-10"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNextBanner}
                  aria-label="Next Banner"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 border border-white/20 text-white flex items-center justify-center backdrop-blur-sm transition z-10"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm z-10">
              {banners.map((b, idx) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setHeroIndex(idx)}
                  aria-label={`Go to banner ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    safeBannerIndex === idx ? 'w-5 bg-sky-300' : 'w-1.5 bg-white/55 hover:bg-white/80'
                  }`}
                />
              ))}
            </div>
          </div>
        ) : null}

        {/* Action Tiles & Quick Utilities */}
        <div
          className={`${
            banners.length > 0 || !bannersLoaded ? 'lg:col-span-4' : 'lg:col-span-12'
          } flex flex-col justify-between gap-2.5`}
        >
          <div className="grid grid-cols-3 gap-2.5 flex-1">
            <button
              type="button"
              onClick={onOpenRankings}
              className="min-h-[86px] rounded-2xl bg-gradient-to-br from-amber-400 via-yellow-500 to-orange-500 px-2 py-2 flex flex-col items-center justify-between gap-1 shadow-md shadow-amber-500/20 hover:brightness-105 transition overflow-hidden"
            >
              <span className="font-display font-extrabold text-xs text-white drop-shadow-sm flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5 text-white drop-shadow" />
                Ranking
              </span>
              {highlights && highlights.topGifters.length > 0 ? (
                <div className="flex items-end justify-center gap-0.5 pt-0.5">
                  {[1, 0, 2].map((rankIdx) => {
                    const entry = highlights.topGifters[rankIdx];
                    if (!entry) return null;
                    const isFirst = rankIdx === 0;
                    return (
                      <div key={entry.id} className="relative flex flex-col items-center">
                        <Crown
                          className={`w-3 h-3 mb-0.5 ${
                            isFirst ? 'text-yellow-100 fill-yellow-200' : 'text-white/85 fill-white/60'
                          }`}
                        />
                        <UserAvatar
                          src={entry.avatarUrl}
                          name={entry.username}
                          className={`${
                            isFirst ? 'w-9 h-9 ring-2 ring-yellow-200' : 'w-7 h-7 ring-1 ring-white/80'
                          } rounded-full object-cover shadow`}
                        />
                        <span className="absolute -bottom-0.5 px-1 rounded-full bg-black/75 text-[8px] font-black text-amber-300 leading-tight">
                          {rankIdx + 1}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <Trophy className="w-7 h-7 text-white drop-shadow my-auto" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCp}
              className="min-h-[86px] rounded-2xl bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600 px-2 py-2 flex flex-col items-center justify-between gap-1 shadow-md shadow-rose-500/20 hover:brightness-105 transition overflow-hidden"
            >
              <span className="font-display font-extrabold text-xs text-white drop-shadow-sm flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 text-white fill-white/85 drop-shadow" />
                CP
              </span>
              {highlights?.topCp ? (
                <div className="flex items-center justify-center -space-x-2 pt-0.5">
                  <div className="relative">
                    <UserAvatar
                      src={highlights.topCp.userA.avatarUrl}
                      name={highlights.topCp.userA.username}
                      className="w-8 h-8 rounded-full object-cover ring-2 ring-amber-300 shadow"
                    />
                  </div>
                  <div className="relative z-10 -mx-1.5">
                    <CpHeartLevelBadge level={highlights.topCp.level} size="xs" />
                  </div>
                  <div className="relative">
                    <UserAvatar
                      src={highlights.topCp.userB.avatarUrl}
                      name={highlights.topCp.userB.username}
                      className="w-8 h-8 rounded-full object-cover ring-2 ring-amber-300 shadow"
                    />
                  </div>
                </div>
              ) : (
                <Heart className="w-7 h-7 text-white fill-white/85 drop-shadow my-auto" />
              )}
              <span className="text-[9px] font-bold text-white/90 truncate max-w-full leading-none">
                {highlights?.topCp ? `Lv.${highlights.topCp.level}` : 'Top Couple'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenFamily}
              className="min-h-[86px] rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 px-2 py-2 flex flex-col items-center justify-between gap-1 shadow-md shadow-blue-500/25 hover:brightness-105 transition overflow-hidden"
            >
              <span className="font-display font-extrabold text-xs text-white drop-shadow-sm flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-white fill-white/25 drop-shadow" />
                Family
              </span>
              {highlights?.topFamily ? (
                <div className="flex items-center justify-center gap-1 pt-0.5">
                  <div className="relative">
                    <UserAvatar
                      src={highlights.topFamily.avatarUrl}
                      name={highlights.topFamily.name}
                      className="w-9 h-9 rounded-xl object-cover ring-2 ring-amber-300 shadow"
                    />
                    <span className="absolute -bottom-1 -right-1 px-1 rounded bg-slate-900/90 text-[8px] font-black text-amber-300">
                      L{highlights.topFamily.level}
                    </span>
                  </div>
                  {highlights.topFamily.memberAvatars.length > 0 && (
                    <div className="grid grid-cols-2 gap-0.5">
                      {highlights.topFamily.memberAvatars.slice(0, 4).map((m) => (
                        <UserAvatar
                          key={m.id}
                          src={m.avatarUrl}
                          name={m.username}
                          className="w-3.5 h-3.5 rounded-full object-cover ring-1 ring-white/80"
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <Shield className="w-7 h-7 text-white fill-white/25 drop-shadow my-auto" />
              )}
              <span className="text-[9px] font-bold text-white/90 truncate max-w-full leading-none">
                {highlights?.topFamily ? highlights.topFamily.name : 'Family Club'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Category Chips: Popular | Game | Video/Music | Party */}
      <section className="space-y-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {ROOM_CATEGORIES.filter((c) => c !== 'All' && c !== 'Poetry').map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold shrink-0 flex items-center gap-1 transition ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-500/25'
                    : 'bg-white text-slate-700 border border-blue-200/80 hover:bg-blue-50'
                }`}
              >
                {cat === 'Popular' && <Flame className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />}
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white border border-blue-200 rounded-full px-2.5 py-1 shadow-sm">
            <Globe className="w-3 h-3 text-blue-600" />
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              aria-label="Filter by country"
              className="bg-transparent text-[11px] font-bold text-slate-800 focus:outline-none"
            >
              {COUNTRIES.map((c) => (
                <option key={c} value={c} className="bg-white text-slate-900">
                  {c === 'All' ? 'All Countries' : c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Responsive Website Room Grid (Popular Tab) */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="h-48 rounded-2xl bg-blue-100/70 animate-pulse" />
          ))}
        </div>
      ) : popularRoomsDeduplicated.length === 0 ? (
        <div className="p-8 rounded-3xl bg-white border border-blue-200 text-center space-y-3 shadow-sm">
          <div className="text-xs text-slate-600 font-medium">
            No live online rooms right now. Launch a Voice Room to go live!
          </div>
          <button
            type="button"
            onClick={handleGoLiveOrCreate}
            className="px-4 py-2 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 text-white text-xs font-extrabold shadow-md shadow-blue-500/20"
          >
            {existingOwnedRoom ? 'Enter My Voice Room' : '+ Launch Voice Room'}
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {popularRoomsDeduplicated.map((room, idx) => (
            <button
              key={`${topTab}-${room.id}`}
              type="button"
              onPointerDown={() => {
                longPressTriggeredRef.current = false;
                if (topTab !== 'mine' || room.ownerId === user.id) return;
                if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
                longPressTimerRef.current = window.setTimeout(() => {
                  longPressTriggeredRef.current = true;
                  setMineConfirmRoom(room);
                }, 550);
              }}
              onPointerUp={() => {
                if (longPressTimerRef.current) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onPointerCancel={() => {
                if (longPressTimerRef.current) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onPointerLeave={() => {
                if (longPressTimerRef.current) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onContextMenu={(e) => {
                if (topTab === 'mine' && room.ownerId !== user.id) {
                  e.preventDefault();
                  longPressTriggeredRef.current = true;
                  setMineConfirmRoom(room);
                }
              }}
              onClick={() => {
                if (longPressTriggeredRef.current) {
                  longPressTriggeredRef.current = false;
                  return;
                }
                onEnterRoom(room.id, { title: room.title, coverUrl: room.coverUrl });
              }}
              style={{ animationDelay: `${Math.min(idx, 11) * 55}ms` }}
              className="animate-room-card-in text-left group space-y-1.5 bg-white/90 hover:bg-white p-1.5 rounded-2xl border border-blue-200/80 shadow-sm hover:shadow-md hover:border-blue-400 transition select-none"
            >
              <div
                className={`relative h-44 sm:h-48 rounded-xl overflow-hidden ${
                  room.isPinned
                    ? 'ring-2 ring-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.45)]'
                    : room.isOfficial
                    ? 'ring-2 ring-blue-500'
                    : room.ownerId === user.id
                    ? 'ring-2 ring-amber-400/90'
                    : ''
                }`}
              >
                <CoverImage
                  src={room.coverUrl}
                  alt={room.title}
                  title={room.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />

                {/* Top-left Pinned / Official Support / My Room / Real Live status pill */}
                <div className="absolute top-2 left-2 flex items-center gap-1 flex-wrap">
                  {room.isPinned && (
                    <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-500 text-[9px] font-black text-slate-950 uppercase tracking-wide shadow">
                      📌 PINNED
                    </span>
                  )}
                  {room.ownerId === user.id && (
                    <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-[9px] font-black text-black uppercase tracking-wide shadow">
                      My Room
                    </span>
                  )}
                  {room.isOfficial ? (
                    <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 text-[9px] font-black text-white uppercase tracking-wide shadow">
                      Official Support
                    </span>
                  ) : room.listenerCount > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/95 text-[9px] font-black text-white uppercase tracking-wide flex items-center gap-1 shadow">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      LIVE
                    </span>
                  ) : null}
                </div>

                {topTab === 'mine' && room.ownerId !== user.id && (
                  <span
                    role="button"
                    tabIndex={0}
                    title="Remove from Mine"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMineConfirmRoom(room);
                    }}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/55 hover:bg-rose-600 text-white flex items-center justify-center backdrop-blur-sm transition z-10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </span>
                )}

                <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                  {room.pkActive && (
                    <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-rose-500 to-blue-600 text-[9px] font-black text-white shadow">
                      PK
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-black/65 backdrop-blur text-[10px] font-bold text-white flex items-center gap-1 tabular-nums">
                    <BarChart2 className="w-3 h-3 text-sky-300" />
                    {room.listenerCount}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 px-1">
                <span className="text-sm shrink-0">{getFlagEmoji(room.country)}</span>
                <span className="text-xs font-bold text-slate-900 truncate">{room.title}</span>
              </div>

              <div className="flex items-center justify-between gap-1 px-1 text-[10px] text-slate-600">
                <span className="truncate">{room.ownerName}</span>
                {room.ownerUid && (
                  <CustomUidPlate
                    uid={room.ownerUid}
                    size="xs"
                    normalClassName="shrink-0 font-bold text-blue-700"
                  />
                )}
              </div>

              {room.tags && room.tags.length > 0 && (
                <div className="flex items-center gap-1 px-1 pb-0.5 flex-wrap">
                  {room.tags.slice(0, 2).map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[10px] font-semibold text-blue-700 leading-none"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
        </section>
      )}
        </>
      )}

      {/* Create Room Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#170933] border border-fuchsia-500/30 rounded-3xl p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="font-display text-lg font-extrabold text-white">Create Voice Room</h3>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/30 text-xs text-rose-200">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateRoom} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Room Title</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={60}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. RUMI STAR Lounge"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white focus:outline-none focus:border-fuchsia-400"
                />
              </div>

              {/* Room Vibe Tagging System */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    Room Vibe Tags <span className="text-slate-400">({newTags.length}/4)</span>
                  </label>
                  {newTags.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setNewTags([])}
                      className="text-[11px] font-semibold text-fuchsia-300 hover:text-fuchsia-200"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {ROOM_VIBE_TAGS.map((tag) => {
                    const selected = newTags.some((t) => t.toLowerCase() === tag.toLowerCase());
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleCreateTag(tag)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                          selected
                            ? 'bg-fuchsia-600/35 border-fuchsia-400 text-white shadow-sm shadow-fuchsia-500/20'
                            : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                  {newTags
                    .filter((t) => !ROOM_VIBE_TAGS.some((p) => p.toLowerCase() === t.toLowerCase()))
                    .map((customTag) => (
                      <button
                        key={customTag}
                        type="button"
                        onClick={() => toggleCreateTag(customTag)}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold border bg-amber-500/25 border-amber-400 text-amber-100"
                      >
                        #{customTag} ×
                      </button>
                    ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={18}
                    value={customTagInput}
                    onChange={(e) => setCustomTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomTag();
                      }
                    }}
                    placeholder="Add custom tag (e.g. Shayari, Beats)"
                    className="flex-1 px-3 py-1.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-fuchsia-400"
                  />
                  <button
                    type="button"
                    disabled={!customTagInput.trim() || newTags.length >= 4}
                    onClick={handleAddCustomTag}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white disabled:opacity-40"
                  >
                    + Add
                  </button>
                </div>
              </div>

              {/* Room DP / Cover from Mobile Gallery */}
              <div>
                <input
                  ref={roomCoverInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const inputEl = e.currentTarget;
                    void handlePickRoomCover(inputEl.files).finally(() => {
                      inputEl.value = '';
                    });
                  }}
                />
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Room DP / Cover Photo (Mobile Gallery)
                </label>
                <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-black/35 border border-white/15">
                  <img
                    src={
                      newCoverDataUrl ||
                      CURATED_IMAGE_THEMES.find((t) => t.id === newThemeId)?.image ||
                      CURATED_IMAGE_THEMES[0]?.image
                    }
                    alt="Room DP Preview"
                    className="w-14 h-14 rounded-xl object-cover border border-amber-400/40 shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="text-[11px] font-bold text-white truncate">
                      {newCoverDataUrl ? 'Custom Room DP Selected' : 'Using Theme Cover'}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => roomCoverInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-[11px] font-extrabold flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Select from Gallery</span>
                      </button>
                      {newCoverDataUrl && (
                        <button
                          type="button"
                          onClick={() => setNewCoverDataUrl('')}
                          className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-bold text-slate-200"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Curated Room Background Theme Picker */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Room Background Theme
                </label>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                  {CURATED_IMAGE_THEMES.map((t) => {
                    const active = newThemeId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setNewThemeId(t.id)}
                        className={`relative w-24 shrink-0 rounded-xl overflow-hidden border-2 text-left transition ${
                          active ? 'border-amber-400 shadow-lg shadow-amber-500/20' : 'border-white/15 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <img src={t.image} alt={t.name} className="w-full h-14 object-cover" />
                        <div className="p-1 bg-[#120726] text-[9px] font-bold text-white truncate">
                          {t.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
                  <select
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                  >
                    {ROOM_CATEGORIES.filter((c) => c !== 'All' && c !== 'Popular').map((c) => (
                      <option key={c} value={c} className="bg-[#170933]">
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Mic Seats</label>
                  <select
                    value={newSeats}
                    onChange={(e) => setNewSeats(Number(e.target.value) as 8 | 10 | 12 | 13)}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                  >
                    <option value={8} className="bg-[#170933]">8 Mic Seats</option>
                    <option value={10} className="bg-[#170933]">10 Mic Seats</option>
                    <option value={12} className="bg-[#170933]">12 Mic Seats</option>
                    <option value={13} className="bg-[#170933]">13 Mic Seats</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Country</label>
                  <select
                    value={newCountry}
                    onChange={(e) => setNewCountry(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                  >
                    {COUNTRIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c} className="bg-[#170933]">
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Language</label>
                  <select
                    value={newLang}
                    onChange={(e) => setNewLang(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                  >
                    {LANGUAGES.filter((l) => l !== 'All').map((l) => (
                      <option key={l} value={l} className="bg-[#170933]">
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Announcement</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={newAnnouncement}
                    onChange={(e) => setNewAnnouncement(e.target.value)}
                    placeholder="Welcome message..."
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Password (Optional)</label>
                  <input
                    type="password"
                    maxLength={24}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Open room"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full py-3 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 font-display font-extrabold text-sm text-black shadow-lg hover:brightness-110 transition disabled:opacity-50"
              >
                {creating ? 'Launching Room...' : 'Launch Live Room'}
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Floating Bottom-Right Daily Check-in Calendar Icon Badge (No SVIP text) */}
      <button
        type="button"
        onClick={() => setCheckinModalOpen(true)}
        aria-label="Open Daily Check-in Rewards"
        title="Daily Check-in Rewards"
        className="fixed bottom-20 right-3.5 z-30 w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-700 border-2 border-amber-300 shadow-[0_8px_22px_rgba(37,99,235,0.45)] flex flex-col items-center justify-center text-white hover:scale-105 active:scale-95 transition"
      >
        <div className="relative">
          <CalendarCheck2 className="w-7 h-7 text-amber-200 drop-shadow" />
          {canCheckInToday && (
            <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white animate-pulse" />
          )}
        </div>
        <span className="text-[9px] font-black tracking-tight leading-none mt-0.5 text-white drop-shadow">
          Check-in
        </span>
      </button>

      {/* Daily Check-in Modal */}
      {checkinModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setCheckinModalOpen(false)}
        >
          <div className="w-full max-w-[384px] flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <DailyCheckinCard
              user={user}
              onUpdateUser={onUpdateUser}
              lightTheme
              modalMode
              onClose={() => setCheckinModalOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Remove Room from Mine Confirmation Modal */}
      {mineConfirmRoom && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setMineConfirmRoom(null)}
        >
          <div
            className="w-full max-w-xs rounded-3xl bg-white border border-blue-200 p-5 shadow-2xl space-y-4 text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-display font-extrabold text-base text-slate-900">
                Remove from Mine?
              </h3>
              <p className="text-xs text-slate-600">
                Hide <span className="font-bold text-slate-900">{mineConfirmRoom.title}</span> from your Mine list? The room itself remains active.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMineConfirmRoom(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleHideFromMine(mineConfirmRoom)}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-extrabold text-white shadow"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
