import React, { useEffect, useState, useMemo } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Lock,
  Sparkles,
  Sun,
  Moon,
  Trash2,
  Check,
  Shield,
  Compass,
  Layers,
  Clapperboard,
  Coins,
  Palette,
  Play,
  Rocket,
} from 'lucide-react';
import { api } from '../services/api';
import {
  COIN_SELLER_FRAME_ID,
  CS_FRAME_ID,
  DAILY_CHECKIN_D3_FRAME_ID,
  DAILY_CHECKIN_D7_FRAME_ID,
  DAILY_CHECKIN_FRAME_MAP,
  FRAME_ANIMATION_STYLES,
  GUIDE_FRAME_ID,
  OFFICIAL_FRAME_ID,
  SPECIAL_ROLE_FRAME_IDS,
  SUPER_ADMIN_FRAME_ID,
  getVipEmblemAsset,
  resolveActiveFrame,
  setCatalogFrames,
  useFrameCatalog,
} from '../constants/frameCatalog';
import {
  ROCKET_ENTRY_CATALOG,
  ROCKET_FRAME_CATALOG,
  parseRocketFrameTier,
} from '../constants/rocketAssets';
import { BUILTIN_PROFILE_THEMES, ProfileThemeSpec } from '../constants/profileThemes';
import { VIP_ENTRY_DEFAULTS } from '../constants/vipEntries';
import { InventoryItem, RoomEntryEvent, StoreItem, SvipFrameAsset, UserProfile, VipEntryConfig } from '../types';
import { VideoVipFrame, VipWingedBannerPreview } from './VideoVipFrame';
import { VipEntryOverlay } from './VipEntryOverlay';

interface FrameCollectionScreenProps {
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onBack: () => void;
  onOpenSvip: () => void;
}

type FrameCategoryTab = 'all' | 'rocket' | 'svip' | 'guide' | 'coin_seller' | 'cs_official' | 'local' | 'entry' | 'themes';

function getFrameBadgeText(frame: SvipFrameAsset): string {
  const rocketTier = parseRocketFrameTier(frame.id);
  if (rocketTier) return rocketTier === 5 ? 'LV5 FINAL' : `LV${rocketTier} ROCKET`;
  if (frame.id === SUPER_ADMIN_FRAME_ID) return 'SUPER ADMIN';
  if (frame.id === COIN_SELLER_FRAME_ID) return 'COIN SELLER';
  if (frame.id === OFFICIAL_FRAME_ID) return 'OFFICIAL';
  if (frame.id === CS_FRAME_ID) return 'CS OFFICIAL';
  if (frame.id === GUIDE_FRAME_ID) return 'GUIDE';
  if (frame.id === DAILY_CHECKIN_D3_FRAME_ID) return 'DAY 3 REWARD';
  if (frame.id === DAILY_CHECKIN_D7_FRAME_ID) return 'DAY 7 REWARD';
  if (frame.id.startsWith('frame_') || frame.id.startsWith('asset_')) return 'LOCAL FRAME';
  return `SVIP ${frame.svipLevel}`;
}

function getFrameRequirementText(frame: SvipFrameAsset, userSvipLevel: number): string {
  const rocketTier = parseRocketFrameTier(frame.id);
  if (rocketTier) return `Win LV${rocketTier} Rocket Launch in any room to unlock (${frame.name})`;
  if (frame.id === SUPER_ADMIN_FRAME_ID) return 'Requires Super Admin Role (Admin Grant)';
  if (frame.id === COIN_SELLER_FRAME_ID) return 'Requires Official Coin Seller Badge';
  if (frame.id === OFFICIAL_FRAME_ID) return 'Requires Official Badge (Admin Grant)';
  if (frame.id === CS_FRAME_ID) return 'Requires CS Official Badge (Admin Grant)';
  if (frame.id === GUIDE_FRAME_ID) return 'Requires Guide Badge (Admin Grant)';
  if (frame.id === DAILY_CHECKIN_D3_FRAME_ID) return 'Unlock via Daily Check-in Day 3 Reward';
  if (frame.id === DAILY_CHECKIN_D7_FRAME_ID) return 'Unlock via Daily Check-in Day 7 (Frame + Coins)';
  if (frame.id.startsWith('frame_')) return 'Available in Local Frames Store';
  return `Requires SVIP ${frame.svipLevel} (${
    userSvipLevel >= 1 ? `Your current tier: SVIP ${userSvipLevel}` : 'Locked'
  })`;
}

export const FrameCollectionScreen: React.FC<FrameCollectionScreenProps> = ({
  user,
  onUpdateUser,
  onBack,
  onOpenSvip,
}) => {
  const catalogFrames = useFrameCatalog();
  const [frames, setFrames] = useState<SvipFrameAsset[]>(() => catalogFrames);
  const [localStoreFrames, setLocalStoreFrames] = useState<StoreItem[]>([]);
  const [ownedStoreIds, setOwnedStoreIds] = useState<Set<string>>(() => new Set());
  const [categoryTab, setCategoryTab] = useState<FrameCategoryTab>('all');
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [previewId, setPreviewId] = useState<string>(
    () => user.selectedFrameId || user.equippedFrame || 'svip_frame_1'
  );
  const [lightStage, setLightStage] = useState(false);
  const [previewMode, setPreviewMode] = useState<'ring' | 'wing'>('ring');
  const [vipEntries, setVipEntries] = useState<VipEntryConfig[]>([]);
  const [previewEntryEvent, setPreviewEntryEvent] = useState<RoomEntryEvent | null>(null);
  const [profileThemes, setProfileThemes] = useState<ProfileThemeSpec[]>(() => BUILTIN_PROFILE_THEMES);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadFrames = async () => {
    setLoading(true);
    try {
      const [res, storeRes, entryRes, themeRes] = await Promise.all([
        api.getFrames(),
        api.getStore().catch(() => null),
        api.getVipEntries().catch(() => null),
        api.getProfileThemes().catch(() => null),
      ]);
      setFrames(res.frames);
      setCatalogFrames(res.frames);
      if (storeRes) {
        const frameItems = (storeRes.items || []).filter(
          (i: StoreItem) => i.type === 'frame' && !i.id.startsWith('frame_weekly_')
        );
        setLocalStoreFrames(frameItems);
        setOwnedStoreIds(new Set((storeRes.inventory || []).map((inv: InventoryItem) => inv.item_id)));
      }
      if (entryRes?.entries?.length) {
        setVipEntries(entryRes.entries);
      }
      if (themeRes?.themes?.length) {
        const merged: ProfileThemeSpec[] = [...BUILTIN_PROFILE_THEMES];
        const seenIds = new Set(merged.map((t) => t.id));
        for (const t of themeRes.themes) {
          const img = t.url || t.thumbnailUrl;
          if (!seenIds.has(t.id) && img) {
            merged.push({
              id: t.id,
              name: t.name,
              subtitle: 'Custom Profile Theme',
              imageUrl: img,
              accentColor: '#fbbf24',
              minSvipLevel: 0,
            });
            seenIds.add(t.id);
          }
        }
        setProfileThemes(merged);
      }
      if (res.selectedFrameId && res.frames.some((f) => f.id === res.selectedFrameId)) {
        setPreviewId(res.selectedFrameId);
      } else if (res.frames.length > 0 && !res.frames.some((f) => f.id === previewId)) {
        setPreviewId(res.frames[0].id);
      }
    } catch {
      setFrames(catalogFrames);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFrames();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.svipLevel, user.officialBadgeActive, user.csBadgeActive, user.guideBadgeActive, user.coinSellerBadge]);

  // Convert Store Local Frames + Daily Check-in D3/D7 Reward Frames into unified SvipFrameAsset records
  const localFrameAssets = useMemo<SvipFrameAsset[]>(() => {
    const checkinFrames: SvipFrameAsset[] = [3, 7].map((dayNum, i) => {
      const meta = DAILY_CHECKIN_FRAME_MAP[dayNum];
      const spec = resolveActiveFrame({ selectedFrameId: meta.id, frameEquipped: true });
      const owned =
        ownedStoreIds.has(meta.id) ||
        user.selectedFrameId === meta.id ||
        user.equippedFrame === meta.id;
      return {
        id: meta.id,
        name: `${meta.name} (D${dayNum})`,
        svipLevel: spec?.svipLevel || 1,
        assetUrl: meta.assetUrl,
        primaryColor: spec?.primaryColor || (dayNum === 3 ? '#22c55e' : '#38bdf8'),
        glowColor: spec?.glowColor || (dayNum === 3 ? 'rgba(34,197,94,0.85)' : 'rgba(56,189,248,0.88)'),
        animationStyle: spec?.animationStyle || (dayNum === 3 ? 'emerald_mist' : 'diamond_spin'),
        isEnabled: true,
        sortOrder: 190 + i,
        unlocked: owned,
      };
    });

    const storeFrames: SvipFrameAsset[] = localStoreFrames.map((item, idx) => {
      const spec = resolveActiveFrame({ selectedFrameId: item.id, frameEquipped: true });
      const owned = ownedStoreIds.has(item.id);
      return {
        id: item.id,
        name: item.name,
        svipLevel: spec?.svipLevel || 1,
        assetUrl: item.preview_url || spec?.assetUrl || `/assets/frames/store_frame_${(idx % 8) + 1}.webp`,
        primaryColor: spec?.primaryColor || '#fbbf24',
        glowColor: spec?.glowColor || 'rgba(251, 191, 36, 0.8)',
        animationStyle: spec?.animationStyle || 'crown_glow',
        isEnabled: true,
        sortOrder: 200 + idx,
        unlocked: owned,
      };
    });

    const rocketFrames: SvipFrameAsset[] = ROCKET_FRAME_CATALOG.map((rf, idx) => {
      const owned =
        Boolean(user.superAdminBadge) ||
        ownedStoreIds.has(rf.id) ||
        user.selectedFrameId === rf.id ||
        user.equippedFrame === rf.id;
      return {
        id: rf.id,
        name: rf.name,
        svipLevel: rf.tier,
        assetUrl: rf.assetUrl,
        primaryColor: rf.primaryColor,
        glowColor: rf.glowColor,
        animationStyle: rf.animationStyle,
        isEnabled: true,
        sortOrder: 180 + idx,
        unlocked: owned,
      };
    });

    return [...rocketFrames, ...checkinFrames, ...storeFrames];
  }, [localStoreFrames, ownedStoreIds, user.selectedFrameId, user.equippedFrame, user.superAdminBadge]);

  const enrichedFrames = useMemo(() => {
    const coreFrames = frames
      .filter(
        (f) =>
          f.isEnabled &&
          (f.id !== OFFICIAL_FRAME_ID || Boolean(user.officialBadgeActive)) &&
          (f.id !== COIN_SELLER_FRAME_ID || Boolean(user.coinSellerBadge)) &&
          (f.svipLevel <= 7 ||
            (SPECIAL_ROLE_FRAME_IDS as readonly string[]).includes(f.id))
      )
      .map((f) => {
        const isRoleFrame = (SPECIAL_ROLE_FRAME_IDS as readonly string[]).includes(f.id);
        let isUnlocked = f.unlocked;
        if (isUnlocked === undefined) {
          if (f.id === SUPER_ADMIN_FRAME_ID) isUnlocked = Boolean(user.superAdminBadge);
          else if (f.id === COIN_SELLER_FRAME_ID) isUnlocked = Boolean(user.coinSellerBadge);
          else if (f.id === OFFICIAL_FRAME_ID) isUnlocked = Boolean(user.officialBadgeActive);
          else if (f.id === CS_FRAME_ID) isUnlocked = Boolean(user.csBadgeActive || user.superAdminBadge);
          else if (f.id === GUIDE_FRAME_ID) isUnlocked = Boolean(user.guideBadgeActive || user.superAdminBadge);
          else isUnlocked = user.svipLevel >= f.svipLevel;
        }
        return {
          ...f,
          unlocked: isRoleFrame ? Boolean(isUnlocked) : Boolean(isUnlocked),
        };
      });

    const seen = new Set(coreFrames.map((f) => f.id));
    const mergedLocal = localFrameAssets.filter((lf) => !seen.has(lf.id));
    return [...coreFrames, ...mergedLocal];
  }, [frames, localFrameAssets, user.svipLevel, user.superAdminBadge, user.coinSellerBadge, user.officialBadgeActive, user.csBadgeActive, user.guideBadgeActive]);

  const categoryFilteredFrames = useMemo(() => {
    if (categoryTab === 'rocket') {
      return enrichedFrames.filter((f) => parseRocketFrameTier(f.id) !== null);
    }
    if (categoryTab === 'svip') {
      return enrichedFrames.filter((f) => f.id.startsWith('svip_frame_') && f.svipLevel >= 1 && f.svipLevel <= 7);
    }
    if (categoryTab === 'guide') {
      return enrichedFrames.filter((f) => f.id === GUIDE_FRAME_ID);
    }
    if (categoryTab === 'coin_seller') {
      return enrichedFrames.filter((f) => f.id === COIN_SELLER_FRAME_ID);
    }
    if (categoryTab === 'cs_official') {
      return enrichedFrames.filter(
        (f) => f.id === OFFICIAL_FRAME_ID || f.id === CS_FRAME_ID || f.id === SUPER_ADMIN_FRAME_ID
      );
    }
    if (categoryTab === 'local') {
      return enrichedFrames.filter(
        (f) => (f.id.startsWith('frame_') && !parseRocketFrameTier(f.id)) || f.id.startsWith('asset_')
      );
    }
    return enrichedFrames;
  }, [enrichedFrames, categoryTab]);

  const visibleFrames = useMemo(() => {
    if (filter === 'unlocked') return categoryFilteredFrames.filter((f) => f.unlocked);
    if (filter === 'locked') return categoryFilteredFrames.filter((f) => !f.unlocked);
    return categoryFilteredFrames;
  }, [categoryFilteredFrames, filter]);

  const previewFrame =
    categoryFilteredFrames.find((f) => f.id === previewId) ||
    enrichedFrames.find((f) => f.id === previewId) ||
    categoryFilteredFrames[0] ||
    enrichedFrames[0] ||
    null;

  const isCurrentlyEquipped = Boolean(
    previewFrame &&
      user.frameEquipped !== false &&
      (user.selectedFrameId === previewFrame.id || user.equippedFrame === previewFrame.id)
  );

  const getStyleLabel = (styleId: string) =>
    FRAME_ANIMATION_STYLES.find((s) => s.id === styleId)?.label || '360° Animated Orbit';

  const handleEquip = async (frame: SvipFrameAsset) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      if (frame.id.startsWith('frame_')) {
        const res = await api.equipStoreItem(frame.id, 'frame');
        onUpdateUser(res.user);
      } else {
        const res = await api.equipFrame(frame.id);
        onUpdateUser(res.user);
      }
      setStatusMsg(`Equipped ${frame.name} (${getFrameBadgeText(frame)}) across all screens!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to equip frame');
    } finally {
      setBusy(false);
    }
  };

  const handleBuyLocalFrame = async (frameId: string, name: string) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await api.buyStoreItem(frameId);
      onUpdateUser(res.user);
      setStatusMsg(`Unlocked & equipped ${name}!`);
      await loadFrames();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to unlock local frame');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectEntry = async (vipLevel: number, entryName: string) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const key = `svip:${vipLevel}`;
      const isAlreadyActive = user.selectedEntryId === key;
      const res = await api.selectEntry(isAlreadyActive ? 'none' : key);
      onUpdateUser(res.user);
      setStatusMsg(isAlreadyActive ? 'Room Entry Effect cleared.' : `Equipped ${entryName} Entry Video & Frame!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to equip entry frame');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectProfileTheme = async (themeId: string, themeName: string) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const isActive = user.equippedProfileTheme === themeId;
      const res = await api.selectProfileTheme(isActive ? 'none' : themeId);
      onUpdateUser(res.user);
      setStatusMsg(isActive ? 'Profile Theme cleared.' : `Equipped ${themeName} Profile Theme!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update profile theme');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectRocketEntry = async (tier: number, entryName: string) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const key = `rocket:${tier}`;
      const isAlreadyActive = user.selectedEntryId === key || user.equippedVehicle === `entry_rocket_${tier}`;
      const res = await api.selectEntry(isAlreadyActive ? 'none' : key);
      onUpdateUser(res.user);
      setStatusMsg(isAlreadyActive ? 'Rocket Entry cleared.' : `Equipped ${entryName}!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to equip rocket entry');
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewRocketEntry = (tier: number) => {
    const rkt = ROCKET_ENTRY_CATALOG[tier - 1] || ROCKET_ENTRY_CATALOG[0];
    setPreviewEntryEvent({
      id: `preview_rocket_entry_${tier}_${Date.now()}`,
      roomId: 'preview',
      userId: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      vipLevel: tier,
      svipLevel: user.svipLevel,
      equippedFrame: `frame_rocket_${tier}`,
      selectedFrameId: `frame_rocket_${tier}`,
      frameEquipped: true,
      equippedVehicle: rkt.id,
      selectedEntryId: rkt.entryKey,
      isPreview: true,
      createdAt: new Date().toISOString(),
    });
  };

  const handlePreviewEntryVideo = (vipLevel: number) => {
    const cfg = vipEntries.find((e) => e.vipLevel === vipLevel);
    setPreviewEntryEvent({
      id: `preview_entry_${vipLevel}_${Date.now()}`,
      roomId: 'preview',
      userId: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      vipLevel,
      svipLevel: vipLevel,
      equippedFrame: user.equippedFrame,
      selectedFrameId: user.selectedFrameId,
      frameEquipped: user.frameEquipped,
      entryConfig: cfg,
      isPreview: true,
      createdAt: new Date().toISOString(),
    });
  };

  const handleRemoveFrame = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await api.removeFrame();
      onUpdateUser(res.user);
      setStatusMsg('Profile frame removed. Your clean profile photo is displayed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove frame');
    } finally {
      setBusy(false);
    }
  };

  const isRoleOrLocal = (f: SvipFrameAsset) =>
    (SPECIAL_ROLE_FRAME_IDS as readonly string[]).includes(f.id) ||
    f.id.startsWith('frame_') ||
    f.id.startsWith('asset_');

  return (
    <div className="space-y-4 pb-12">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-white font-display font-bold text-base hover:text-amber-300"
        >
          <ArrowLeft className="w-5 h-5" />
          ID Frames &amp; Entries
        </button>

        <button
          type="button"
          onClick={onOpenSvip}
          className="px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-black flex items-center gap-1 shadow"
        >
          <Crown className="w-3.5 h-3.5" />
          {user.svipLevel >= 1 ? `SVIP ${user.svipLevel}` : 'Unlock SVIP'}
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Category Section Switcher: All | SVIP 1-7 | Guide | Coin Seller | CS Official | Local | Entry Videos | Profile Themes */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {(
          [
            { id: 'all', label: 'All Frames', icon: Sparkles },
            { id: 'rocket', label: 'Rocket Frames', icon: Rocket },
            { id: 'svip', label: 'SVIP 1–7', icon: Crown },
            { id: 'guide', label: 'Guide', icon: Compass },
            { id: 'coin_seller', label: 'Coin Seller', icon: Coins },
            { id: 'cs_official', label: 'CS Official', icon: Shield },
            { id: 'local', label: 'Local Frames', icon: Layers },
            { id: 'entry', label: 'Entry Effects', icon: Clapperboard },
            { id: 'themes', label: 'Profile Themes', icon: Palette },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = categoryTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategoryTab(t.id)}
              className={`px-3 py-2 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border transition ${
                active
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-black border-amber-300 shadow'
                  : 'bg-[#190934] text-slate-300 border-fuchsia-500/25 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Entry Videos & Animated Rocket Entries Section */}
      {categoryTab === 'entry' ? (
        <div className="space-y-4">
          {/* Dedicated 5 Animated Rocket Room Entries */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#240a44] via-[#1a0e3d] to-[#0f1d45] border border-cyan-400/40 text-xs text-slate-200">
            <div className="font-display font-black text-cyan-300 text-sm mb-0.5 flex items-center gap-1.5">
              <Rocket className="w-4 h-4 text-amber-300" />
              Animated Rocket Room Entries (LV1–LV5)
            </div>
            <p className="text-[11px] text-slate-300">
              Launch into any room with a live animated rocket flight, blazing fire plume &amp; shockwave burst! Preview any tier below.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ROCKET_ENTRY_CATALOG.map((rkt) => {
              const unlocked =
                Boolean(user.superAdminBadge) ||
                ownedStoreIds.has(rkt.id) ||
                user.selectedEntryId === rkt.entryKey ||
                user.equippedVehicle === rkt.id;
              const isEquipped =
                user.selectedEntryId === rkt.entryKey || user.equippedVehicle === rkt.id;
              return (
                <div
                  key={rkt.id}
                  className={`rounded-3xl p-3.5 border flex flex-col gap-2.5 ${
                    isEquipped
                      ? 'bg-[#261047] border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.28)]'
                      : 'bg-[#140a2e]/95 border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-black">
                    <span className={`px-2 py-0.5 rounded-full bg-gradient-to-r ${rkt.accentGradient} text-black`}>
                      LV{rkt.tier} ROCKET ENTRY
                    </span>
                    {isEquipped ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">
                        Active
                      </span>
                    ) : unlocked ? (
                      <span className="text-amber-300">Unlocked</span>
                    ) : (
                      <span className="text-slate-400 inline-flex items-center gap-0.5">
                        <Lock className="w-3 h-3" /> Rocket Win
                      </span>
                    )}
                  </div>

                  <div className="relative h-24 rounded-2xl bg-gradient-to-r from-[#090418] via-[#1c0f38] to-[#090418] border border-white/10 flex items-center justify-center gap-4 overflow-hidden px-3">
                    <img
                      src={rkt.rocketSpriteUrl}
                      alt={rkt.name}
                      className="h-20 w-auto object-contain rotate-[22deg] drop-shadow-[0_0_12px_rgba(251,191,36,0.75)]"
                      style={{
                        filter:
                          rkt.tier === 2
                            ? 'hue-rotate(92deg) saturate(1.25)'
                            : rkt.tier === 4
                            ? 'hue-rotate(82deg) saturate(1.35)'
                            : undefined,
                      }}
                    />
                    <VideoVipFrame
                      src={user.avatarUrl}
                      name={user.username}
                      selectedFrameId={`frame_rocket_${rkt.tier}`}
                      equippedFrame={`frame_rocket_${rkt.tier}`}
                      frameEquipped={true}
                      size="sm"
                      showBadge={false}
                    />
                  </div>

                  <div className="text-center">
                    <div className="text-xs font-extrabold text-white">{rkt.name}</div>
                    <div className="text-[10px] text-slate-400">{rkt.subtitle}</div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePreviewRocketEntry(rkt.tier)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-400/45 text-cyan-100 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Preview
                    </button>
                    {unlocked ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSelectRocketEntry(rkt.tier, rkt.name)}
                        className={`flex-1 min-h-[38px] py-1.5 rounded-xl text-[11px] font-black transition ${
                          isEquipped
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                            : 'bg-gradient-to-r from-amber-300 to-orange-500 text-black hover:brightness-110'
                        }`}
                      >
                        {isEquipped ? 'Active (Clear)' : 'Equip Rocket Entry'}
                      </button>
                    ) : (
                      <div className="flex-1 min-h-[38px] py-1.5 px-2 rounded-xl bg-white/5 text-slate-300 text-[10px] font-bold flex items-center justify-center">
                        Win LV{rkt.tier} Rocket Launch
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-3.5 rounded-2xl bg-[#190934] border border-amber-400/30 text-xs text-slate-200">
            <div className="font-display font-black text-amber-300 text-sm mb-0.5">
              SVIP Entry Videos &amp; Winged Room Frames
            </div>
            <p className="text-[11px] text-slate-300">
              Preview any SVIP entry video below. Your equipped Entry Video and Winged Crest play live whenever you enter a voice room.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {VIP_ENTRY_DEFAULTS.map((entry) => {
              const unlocked = user.svipLevel >= entry.vipLevel;
              const entryKey = `svip:${entry.vipLevel}`;
              const isEquipped =
                user.selectedEntryId === entryKey ||
                (!user.selectedEntryId && user.svipLevel === entry.vipLevel && !user.equippedVehicle);
              return (
                <div
                  key={entry.vipLevel}
                  className={`rounded-3xl p-3.5 border flex flex-col gap-2.5 ${
                    isEquipped
                      ? 'bg-[#261047] border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.22)]'
                      : 'bg-[#17092f]/90 border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-black">
                    <span className={`px-2 py-0.5 rounded-full bg-gradient-to-r ${entry.accentGradient} text-black`}>
                      SVIP {entry.vipLevel} VIDEO
                    </span>
                    {isEquipped ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">
                        Active
                      </span>
                    ) : unlocked ? (
                      <span className="text-amber-300">Unlocked</span>
                    ) : (
                      <span className="text-slate-400 inline-flex items-center gap-0.5">
                        <Lock className="w-3 h-3" /> SVIP {entry.vipLevel}
                      </span>
                    )}
                  </div>

                  <VipWingedBannerPreview
                    vipLevel={entry.vipLevel}
                    src={user.avatarUrl}
                    name={user.username}
                  />

                  <div className="text-center">
                    <div className="text-xs font-extrabold text-white">{entry.entryName}</div>
                    <div className="text-[10px] text-slate-400">{entry.subtitle}</div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePreviewEntryVideo(entry.vipLevel)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-fuchsia-600/30 hover:bg-fuchsia-600/45 border border-fuchsia-400/40 text-fuchsia-100 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Video
                    </button>
                    {unlocked ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSelectEntry(entry.vipLevel, entry.entryName)}
                        className={`flex-1 min-h-[38px] py-1.5 rounded-xl text-[11px] font-black transition ${
                          isEquipped
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                            : 'bg-gradient-to-r from-amber-300 to-orange-500 text-black hover:brightness-110'
                        }`}
                      >
                        {isEquipped ? 'Active (Clear)' : 'Equip Entry'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenSvip}
                        className="flex-1 min-h-[38px] py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold"
                      >
                        Unlock SVIP {entry.vipLevel}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : categoryTab === 'themes' ? (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-[#190934] border border-amber-400/30 flex items-center justify-between gap-2 text-xs text-slate-200">
            <div>
              <div className="font-display font-black text-amber-300 text-sm mb-0.5">
                Profile Card Themes
              </div>
              <p className="text-[11px] text-slate-300">
                Customize your Profile header &amp; User Card backdrop with royal animated themes.
              </p>
            </div>
            {user.equippedProfileTheme && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSelectProfileTheme(user.equippedProfileTheme || '', 'Default')}
                className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[11px] font-bold shrink-0"
              >
                Reset
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {profileThemes.map((theme) => {
              const isEquipped = user.equippedProfileTheme === theme.id;
              return (
                <div
                  key={theme.id}
                  className={`rounded-3xl overflow-hidden border flex flex-col ${
                    isEquipped
                      ? 'bg-[#261047] border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.22)]'
                      : 'bg-[#17092f]/90 border-white/10'
                  }`}
                >
                  <div className="relative h-28 overflow-hidden">
                    <img
                      src={theme.imageUrl}
                      alt={theme.name}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#120624] via-[#120624]/30 to-transparent" />
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                      <span
                        className="px-2 py-0.5 rounded-full text-[9px] font-black text-black uppercase"
                        style={{ backgroundColor: theme.accentColor }}
                      >
                        {theme.minSvipLevel > 0 ? `SVIP ${theme.minSvipLevel}+ THEME` : 'PROFILE THEME'}
                      </span>
                      {isEquipped && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-black text-[9px] font-black">
                          Equipped
                        </span>
                      )}
                    </div>
                    <div className="absolute bottom-2 left-3 right-3 flex items-center gap-2">
                      <VideoVipFrame
                        src={user.avatarUrl}
                        name={user.username}
                        svipLevel={user.svipLevel}
                        selectedFrameId={user.selectedFrameId}
                        equippedFrame={user.equippedFrame}
                        frameEquipped={user.frameEquipped}
                        size="xs"
                        showBadge={false}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-black text-white truncate drop-shadow">{user.username}</div>
                        <div className="text-[10px] text-amber-200 truncate">{theme.name}</div>
                      </div>
                    </div>
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-300 truncate">{theme.subtitle}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSelectProfileTheme(theme.id, theme.name)}
                      className={`px-3.5 py-1.5 rounded-xl text-[11px] font-black shrink-0 transition ${
                        isEquipped
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                          : 'bg-gradient-to-r from-amber-300 to-orange-500 text-black hover:brightness-110'
                      }`}
                    >
                      {isEquipped ? 'Equipped (Clear)' : 'Equip Theme'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {/* Interactive Live Preview Stage */}
          {previewFrame && (
            <section
              className={`rounded-3xl border p-4 space-y-4 shadow-2xl transition-colors ${
                lightStage
                  ? 'bg-gradient-to-b from-slate-100 via-slate-200 to-slate-300 border-slate-400 text-slate-900'
                  : 'bg-gradient-to-b from-[#2b104c] via-[#17092f] to-[#0d041d] border-amber-400/35 text-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase text-black"
                    style={{ backgroundColor: previewFrame.primaryColor }}
                  >
                    {getFrameBadgeText(previewFrame)}
                  </span>
                  <span className={`text-xs font-bold ${lightStage ? 'text-slate-700' : 'text-amber-200'}`}>
                    {getStyleLabel(previewFrame.animationStyle)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {previewFrame.id.startsWith('svip_frame_') && previewFrame.svipLevel >= 1 && previewFrame.svipLevel <= 7 && (
                    <button
                      type="button"
                      onClick={() => setPreviewMode((m) => (m === 'ring' ? 'wing' : 'ring'))}
                      className="min-h-[36px] px-2.5 py-1 rounded-xl text-[11px] font-bold bg-amber-400/20 text-amber-200 border border-amber-400/40"
                    >
                      {previewMode === 'ring' ? 'Entry Crest' : '360° Ring'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightStage((v) => !v)}
                    className={`min-h-[36px] px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border ${
                      lightStage
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white/10 text-amber-200 border-white/15'
                    }`}
                    title="Toggle stage contrast to verify 100% transparent center"
                  >
                    {lightStage ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                    {lightStage ? 'Dark Bg' : 'Check Transparency'}
                  </button>
                </div>
              </div>

              <div className="py-4 flex flex-col items-center justify-center text-center">
                {previewMode === 'wing' && previewFrame.id.startsWith('svip_frame_') && previewFrame.svipLevel >= 1 && previewFrame.svipLevel <= 7 ? (
                  <VipWingedBannerPreview
                    vipLevel={previewFrame.svipLevel}
                    src={user.avatarUrl}
                    name={user.username}
                  />
                ) : (
                  <VideoVipFrame
                    key={`preview_${previewFrame.id}_${previewFrame.assetUrl}`}
                    src={user.avatarUrl}
                    name={user.username}
                    svipLevel={previewFrame.svipLevel}
                    selectedFrameId={previewFrame.id}
                    equippedFrame={previewFrame.id}
                    frameEquipped={true}
                    frameSpecOverride={{
                      id: previewFrame.id,
                      name: previewFrame.name,
                      badgeLabel: getFrameBadgeText(previewFrame),
                      svipLevel: previewFrame.svipLevel,
                      assetUrl: previewFrame.assetUrl || null,
                      primaryColor: previewFrame.primaryColor,
                      secondaryColor: previewFrame.primaryColor,
                      glowColor: previewFrame.glowColor,
                      animationStyle: previewFrame.animationStyle,
                      isDragon: previewFrame.animationStyle === 'dragon_legend' || (previewFrame.id.startsWith('svip_frame_') && previewFrame.svipLevel >= 7),
                    }}
                    size="xl"
                    showBadge={
                      previewFrame.id === OFFICIAL_FRAME_ID ||
                      previewFrame.id === CS_FRAME_ID ||
                      previewFrame.id === GUIDE_FRAME_ID ||
                      !(
                        previewFrame.id === COIN_SELLER_FRAME_ID ||
                        previewFrame.id === SUPER_ADMIN_FRAME_ID ||
                        /^\/assets\/aistudio\/SVIP_[1-7]_frame_[a-z0-9]+\.png(\?|$)/i.test(previewFrame.assetUrl || '') ||
                        /^\/assets\/frames\/(svip_[1-7]|svip_1_horse|svip_2_eagle|svip_3_tiger|svip_4_lion|svip_5_wolf|svip_6_phoenix|svip_7_dragon|event_leader_top1|super_admin_royal|coin_seller_saller|store_frame_[1-8]|super_admin)\.webp/i.test(previewFrame.assetUrl || '') ||
                        /^\/assets\/frames\/store_frame_(ruby_wings|rumi_crown|rumi_tiger)\.png(\?|$)/i.test(previewFrame.assetUrl || '')
                      )
                    }
                    labelOverride={
                      previewFrame.id === OFFICIAL_FRAME_ID
                        ? 'OFFICIAL'
                        : previewFrame.id === CS_FRAME_ID
                        ? 'CS OFFICIAL'
                        : previewFrame.id === GUIDE_FRAME_ID
                        ? 'GUIDE'
                        : previewFrame.id === COIN_SELLER_FRAME_ID ||
                          previewFrame.id === SUPER_ADMIN_FRAME_ID ||
                          /^\/assets\/aistudio\/SVIP_[1-7]_frame_[a-z0-9]+\.png(\?|$)/i.test(previewFrame.assetUrl || '') ||
                          /^\/assets\/frames\/(svip_[1-7]|svip_1_horse|svip_2_eagle|svip_3_tiger|svip_4_lion|svip_5_wolf|svip_6_phoenix|svip_7_dragon|event_leader_top1|super_admin_royal|coin_seller_saller|store_frame_[1-8])\.webp(\?|$)/i.test(previewFrame.assetUrl || '') ||
                          /^\/assets\/frames\/store_frame_(ruby_wings|rumi_crown|rumi_tiger)\.png(\?|$)/i.test(previewFrame.assetUrl || '') ||
                          previewFrame.assetUrl === '/assets/frames/custom_svip_frame.png'
                        ? undefined
                        : `SVIP ${previewFrame.svipLevel}`
                    }
                  />
                )}
                <h2 className="font-display text-lg font-black mt-5">
                  {previewFrame.name}
                </h2>
                <p className={`text-xs mt-0.5 ${lightStage ? 'text-slate-600' : 'text-slate-300'}`}>
                  {previewFrame.unlocked
                    ? 'Unlocked! Center aperture is 100% transparent — your photo stays clear & stationary.'
                    : getFrameRequirementText(previewFrame, user.svipLevel)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {previewFrame.unlocked ? (
                  <button
                    type="button"
                    disabled={busy || isCurrentlyEquipped}
                    onClick={() => void handleEquip(previewFrame)}
                    className="flex-1 min-h-[44px] py-2.5 px-4 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black text-xs sm:text-sm font-black shadow-lg hover:brightness-110 transition disabled:opacity-60 flex items-center justify-center gap-1.5"
                  >
                    {isCurrentlyEquipped ? (
                      <>
                        <Check className="w-4 h-4" /> Currently Equipped
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" /> Equip {previewFrame.name}
                      </>
                    )}
                  </button>
                ) : parseRocketFrameTier(previewFrame.id) ? (
                  <div className="flex-1 min-h-[44px] py-2.5 px-4 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-100 text-xs font-bold flex items-center justify-center gap-1.5">
                    <Rocket className="w-4 h-4 text-amber-300" />
                    Win LV{parseRocketFrameTier(previewFrame.id)} Rocket Launch in any room to unlock
                  </div>
                ) : previewFrame.id.startsWith('frame_') ? (
                  (() => {
                    const storeMeta = localStoreFrames.find((s) => s.id === previewFrame.id);
                    return (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleBuyLocalFrame(previewFrame.id, previewFrame.name)}
                        className="flex-1 min-h-[44px] py-2.5 px-4 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs sm:text-sm font-black shadow-lg hover:brightness-110 transition flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        <Sparkles className="w-4 h-4" />
                        Unlock Local Frame {storeMeta ? `• 🪙 ${storeMeta.coin_price.toLocaleString()}` : ''}
                      </button>
                    );
                  })()
                ) : (SPECIAL_ROLE_FRAME_IDS as readonly string[]).includes(previewFrame.id) ? (
                  <div className="flex-1 min-h-[44px] py-2.5 px-4 rounded-2xl bg-white/10 border border-white/15 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5">
                    <Lock className="w-4 h-4 text-amber-300" />
                    {getFrameRequirementText(previewFrame, user.svipLevel)}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenSvip}
                    className="flex-1 min-h-[44px] py-2.5 px-4 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white text-xs sm:text-sm font-black shadow-lg hover:brightness-110 transition flex items-center justify-center gap-1.5"
                  >
                    <Lock className="w-4 h-4" />
                    Unlock SVIP {previewFrame.svipLevel}
                  </button>
                )}

                {user.frameEquipped !== false && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRemoveFrame()}
                    className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-extrabold hover:bg-rose-500/30 transition disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                    Remove Frame
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Unlock Status Filter Pills */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#190934] border border-fuchsia-500/25">
            {(['all', 'unlocked', 'locked'] as const).map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setFilter(tabKey)}
                className={`py-2 rounded-xl text-xs font-extrabold capitalize transition ${
                  filter === tabKey
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-black shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tabKey === 'all'
                  ? `All (${categoryFilteredFrames.length})`
                  : tabKey === 'unlocked'
                  ? `Unlocked (${categoryFilteredFrames.filter((f) => f.unlocked).length})`
                  : `Locked (${categoryFilteredFrames.filter((f) => !f.unlocked).length})`}
              </button>
            ))}
          </div>

          {/* 2-Column Frame Gallery Grid */}
          {loading ? (
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-48 rounded-3xl bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : visibleFrames.length === 0 ? (
            <div className="p-6 rounded-3xl bg-[#17092f]/90 border border-white/10 text-center text-xs text-slate-300">
              No frames match this filter yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {visibleFrames.map((frame) => {
                const isPreviewed = previewFrame?.id === frame.id;
                const isEquipped =
                  user.frameEquipped !== false &&
                  (user.selectedFrameId === frame.id || user.equippedFrame === frame.id);
                const storeMeta = frame.id.startsWith('frame_')
                  ? localStoreFrames.find((s) => s.id === frame.id)
                  : undefined;

                return (
                  <div
                    key={frame.id}
                    onClick={() => setPreviewId(frame.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setPreviewId(frame.id);
                    }}
                    className={`rounded-3xl p-3.5 border flex flex-col items-center text-center gap-2.5 cursor-pointer transition relative ${
                      isPreviewed
                        ? 'bg-[#261047] border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.22)]'
                        : 'bg-[#17092f]/90 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[10px] font-black">
                      <span
                        className="px-2 py-0.5 rounded-full text-black"
                        style={{ backgroundColor: frame.primaryColor }}
                      >
                        {getFrameBadgeText(frame)}
                      </span>
                      {isEquipped ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">
                          Equipped
                        </span>
                      ) : !frame.unlocked ? (
                        <span className="text-slate-400 inline-flex items-center gap-0.5">
                          <Lock className="w-3 h-3" /> Locked
                        </span>
                      ) : (
                        <span className="text-amber-300">Unlocked</span>
                      )}
                    </div>

                    <div className="py-2 relative">
                      <VideoVipFrame
                        key={`card_${frame.id}_${frame.assetUrl}`}
                        src={user.avatarUrl}
                        name={user.username}
                        svipLevel={frame.svipLevel}
                        selectedFrameId={frame.id}
                        equippedFrame={frame.id}
                        frameEquipped={true}
                        frameSpecOverride={{
                          id: frame.id,
                          name: frame.name,
                          badgeLabel: getFrameBadgeText(frame),
                          svipLevel: frame.svipLevel,
                          assetUrl: frame.assetUrl || null,
                          primaryColor: frame.primaryColor,
                          secondaryColor: frame.primaryColor,
                          glowColor: frame.glowColor,
                          animationStyle: frame.animationStyle,
                          isDragon: frame.animationStyle === 'dragon_legend' || (frame.id.startsWith('svip_frame_') && frame.svipLevel >= 7),
                        }}
                        size="md"
                        showBadge={false}
                      />
                    </div>

                    <div className="min-w-0 w-full">
                      <div className="flex items-center justify-center gap-1 text-xs font-extrabold text-white">
                        {!isRoleOrLocal(frame) && frame.svipLevel >= 1 && frame.svipLevel <= 7 && (
                          <img
                            src={getVipEmblemAsset(frame.svipLevel).url}
                            alt=""
                            className="w-4 h-4 object-contain shrink-0"
                          />
                        )}
                        <span className="truncate">{frame.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {frame.unlocked
                          ? getStyleLabel(frame.animationStyle)
                          : storeMeta
                          ? `🪙 ${storeMeta.coin_price.toLocaleString()} / ${storeMeta.duration_days}d`
                          : getFrameRequirementText(frame, user.svipLevel)}
                      </div>
                    </div>

                    {frame.unlocked ? (
                      <button
                        type="button"
                        disabled={busy || isEquipped}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewId(frame.id);
                          void handleEquip(frame);
                        }}
                        className={`w-full min-h-[38px] py-1.5 rounded-xl text-[11px] font-black transition ${
                          isEquipped
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                            : 'bg-gradient-to-r from-amber-300 to-orange-500 text-black hover:brightness-110'
                        }`}
                      >
                        {isEquipped ? 'Equipped' : 'Equip'}
                      </button>
                    ) : parseRocketFrameTier(frame.id) ? (
                      <div className="w-full min-h-[38px] py-1.5 px-2 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-[10px] font-bold flex items-center justify-center gap-1">
                        <Rocket className="w-3 h-3 text-amber-300" />
                        LV{parseRocketFrameTier(frame.id)} Rocket Reward
                      </div>
                    ) : frame.id.startsWith('frame_') ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewId(frame.id);
                          void handleBuyLocalFrame(frame.id, frame.name);
                        }}
                        className="w-full min-h-[38px] py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold"
                      >
                        Unlock {storeMeta ? `🪙 ${(storeMeta.coin_price / 1_000_000).toFixed(0)}M` : 'Frame'}
                      </button>
                    ) : (SPECIAL_ROLE_FRAME_IDS as readonly string[]).includes(frame.id) ? (
                      <div className="w-full min-h-[38px] py-1.5 px-2 rounded-xl bg-white/5 text-slate-300 text-[10px] font-bold flex items-center justify-center">
                        Admin Badge Required
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenSvip();
                        }}
                        className="w-full min-h-[38px] py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold"
                      >
                        Requires SVIP {frame.svipLevel}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Live SVIP Entry Video Preview Overlay */}
      <VipEntryOverlay
        entry={previewEntryEvent}
        vipCatalog={vipEntries}
        soundEnabled={true}
        onComplete={() => setPreviewEntryEvent(null)}
      />
    </div>
  );
};
