import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Play,
  Star,
  CheckCircle2,
  Sparkles,
  X,
  Crown,
  Trash2,
  Search,
  Hash,
  ShieldCheck,
  Clock,
  Check,
  ShoppingBag,
  Layers,
} from 'lucide-react';
import { api } from '../services/api';
import { CustomUidOffer, InventoryItem, StoreItem, SvipFrameAsset, UserProfile } from '../types';
import { UserAvatar } from './MediaFallback';
import { VideoVipFrame, CustomUidPlate, formatCustomUidRemaining } from './VideoVipFrame';
import { VIP_ENTRY_DEFAULTS } from '../constants/vipEntries';
import { STORE_ENTRY_MEDIA, resolveActiveFrame } from '../constants/frameCatalog';

interface StoreScreenProps {
  user: UserProfile;
  initialMine?: boolean;
  onUpdateUser: (u: UserProfile) => void;
  onBack: () => void;
  onOpenWallet: () => void;
}

function isExclusiveNonStoreItem(item: { id?: string; name?: string; description?: string }): boolean {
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
}

function getSpecialFrameCategory(f: SvipFrameAsset): { label: string; group: 'role' | 'svip' | 'custom' } {
  if (f.id === 'super_admin_frame') return { label: 'Super Admin · Exclusive', group: 'role' };
  if (f.id === 'official_frame') return { label: 'Official · Exclusive', group: 'role' };
  if (f.id === 'coin_seller_frame') return { label: 'Coin Seller · Exclusive', group: 'role' };
  if (f.id === 'cs_frame') return { label: 'CS Official · Exclusive', group: 'role' };
  if (f.id === 'guide_frame') return { label: 'Guide · Exclusive', group: 'role' };
  if (f.id.startsWith('asset_')) return { label: 'Custom Frame', group: 'custom' };
  return { label: `SVIP ${f.svipLevel} · Exclusive`, group: 'svip' };
}

function formatExpiryShort(iso?: string): string {
  if (!iso) return 'Active';
  const ms = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(ms)) return 'Active';
  if (ms <= 0) return 'Expired';
  const days = Math.ceil(ms / 86_400_000);
  if (days <= 1) {
    const hrs = Math.max(1, Math.ceil(ms / 3_600_000));
    return `${hrs}h left`;
  }
  return `${days}d left`;
}

export const StoreScreen: React.FC<StoreScreenProps> = ({
  user,
  initialMine = false,
  onUpdateUser,
  onBack,
  onOpenWallet,
}) => {
  const [tab, setTab] = useState<'frame' | 'theme' | 'vehicle' | 'custom_id'>('frame');
  const [mineMode, setMineMode] = useState(initialMine);
  const [mineFrameFilter, setMineFrameFilter] = useState<'all' | 'exclusive' | 'store'>('all');
  const [items, setItems] = useState<StoreItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [svipFrames, setSvipFrames] = useState<SvipFrameAsset[]>([]);
  const [liveVipEntries, setLiveVipEntries] = useState<typeof VIP_ENTRY_DEFAULTS>(VIP_ENTRY_DEFAULTS);
  const [mineEntryFilter, setMineEntryFilter] = useState<'all' | 'svip' | 'store'>('all');
  const [customUids, setCustomUids] = useState<CustomUidOffer[]>([]);
  const [uidSearch, setUidSearch] = useState('');
  const [uidPriceCoins, setUidPriceCoins] = useState(20_000_000);
  const [uidDurationDays, setUidDurationDays] = useState(15);
  const [buyingUid, setBuyingUid] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<StoreItem | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadCustomUids = async (q = '') => {
    try {
      const res = await api.getCustomUids(q);
      setCustomUids(res.offers || []);
      if (res.priceCoins) setUidPriceCoins(res.priceCoins);
      if (res.durationDays) setUidDurationDays(res.durationDays);
    } catch {
      // ignore
    }
  };

  const loadStore = async () => {
    try {
      const [res, frameRes, uidRes, entryRes] = await Promise.all([
        api.getStore(),
        api.getFrames().catch(() => null),
        api.getCustomUids('').catch(() => null),
        api.getVipEntries().catch(() => null),
      ]);
      // Strict client-side mirror of server policy: never display Event/SVIP/Official/Admin frames in purchasable Store
      setItems((res.items || []).filter((i) => !isExclusiveNonStoreItem(i)));
      setInventory(res.inventory || []);
      if (frameRes?.frames) {
        setSvipFrames(frameRes.frames);
      }
      if (entryRes?.entries && entryRes.entries.length > 0) {
        setLiveVipEntries(entryRes.entries as typeof VIP_ENTRY_DEFAULTS);
      }
      if (uidRes) {
        setCustomUids(uidRes.offers || []);
        if (uidRes.priceCoins) setUidPriceCoins(uidRes.priceCoins);
        if (uidRes.durationDays) setUidDurationDays(uidRes.durationDays);
      }
      onUpdateUser(res.user);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadStore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBuy = async (item: StoreItem) => {
    if (isExclusiveNonStoreItem(item)) {
      setErrorMsg('Event, SVIP, Official, and Admin frames cannot be purchased from the Store.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.buyStoreItem(item.id);
      onUpdateUser(res.user);
      setStatusMsg(`Purchased & equipped ${item.name}!`);
      setPreviewItem(null);
      loadStore();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to purchase item');
    }
  };

  const handleEquip = async (itemId: string, type: 'frame' | 'theme' | 'vehicle') => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.equipStoreItem(itemId, type);
      onUpdateUser(res.user);
      setStatusMsg(itemId ? 'Item equipped!' : 'Item unequipped.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to equip');
    }
  };

  const handleEquipSvipFrame = async (frameId: string) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.equipFrame(frameId);
      onUpdateUser(res.user);
      setStatusMsg('Frame equipped across your profile and rooms!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to equip frame');
    }
  };

  const handleRemoveFrame = async () => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.removeFrame();
      onUpdateUser(res.user);
      setStatusMsg('Profile frame removed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove frame');
    }
  };

  const handleSelectEntry = async (entryId: string, label: string) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.selectEntry(entryId);
      onUpdateUser(res.user);
      setStatusMsg(entryId === 'none' ? 'Room entry cleared.' : `Selected ${label} as your Room Entry!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to select room entry');
    }
  };

  const handleBuyCustomUid = async (uidDigits: string) => {
    setErrorMsg('');
    setStatusMsg('');
    setBuyingUid(uidDigits);
    try {
      const res = await api.buyCustomUid(uidDigits);
      onUpdateUser(res.user);
      const days = res.durationDays || uidDurationDays || 15;
      setStatusMsg(
        `Custom 4-Digit ID ${res.newUid} with Golden 3D Plate is now active for ${days} days! Your original ID will restore automatically after ${days} days.`
      );
      await loadCustomUids(uidSearch);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to buy custom User ID');
    } finally {
      setBuyingUid(null);
    }
  };

  const ownedIds = useMemo(() => new Set(inventory.map((i) => i.item_id)), [inventory]);
  const filteredStore = useMemo(
    () => items.filter((i) => i.type === tab && !isExclusiveNonStoreItem(i)),
    [items, tab]
  );

  // Deduplicate Mine inventory by item_id keeping latest expiry
  const filteredMine = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const inv of inventory) {
      if (inv.type !== tab) continue;
      const existing = map.get(inv.item_id);
      if (!existing || new Date(inv.expires_at).getTime() > new Date(existing.expires_at).getTime()) {
        map.set(inv.item_id, inv);
      }
    }
    return Array.from(map.values());
  }, [inventory, tab]);

  const unlockedSvipFrames = useMemo(
    () => svipFrames.filter((f) => f.isEnabled && (f.unlocked ?? user.svipLevel >= f.svipLevel)),
    [svipFrames, user.svipLevel]
  );

  const unlockedSvipEntries = useMemo(
    () => liveVipEntries.filter((e) => user.svipLevel >= e.vipLevel),
    [liveVipEntries, user.svipLevel]
  );

  // Resolve currently equipped frame details for the Mine Frame Dashboard Hero Stage
  const activeFrameSummary = useMemo(() => {
    if (user.frameEquipped === false) {
      return { equipped: false, name: 'No Frame Active', subtitle: 'Select a frame below to wear' };
    }
    const activeId = user.selectedFrameId || user.equippedFrame || '';
    const svipMatch = unlockedSvipFrames.find((f) => f.id === activeId);
    if (svipMatch) {
      return {
        equipped: true,
        name: svipMatch.name,
        subtitle: getSpecialFrameCategory(svipMatch).label,
      };
    }
    const invMatch = inventory.find((i) => i.type === 'frame' && i.item_id === activeId);
    if (invMatch) {
      const isEventItem = isExclusiveNonStoreItem({
        id: invMatch.item_id,
        name: invMatch.name,
        description: invMatch.description,
      });
      return {
        equipped: true,
        name: invMatch.name,
        subtitle: `${isEventItem ? 'Event Reward' : 'Store Frame'} · ${formatExpiryShort(invMatch.expires_at)}`,
      };
    }
    const resolved = resolveActiveFrame({
      svipLevel: user.svipLevel,
      equippedFrame: user.equippedFrame,
      selectedFrameId: user.selectedFrameId,
      frameEquipped: user.frameEquipped,
    });
    if (resolved) {
      return {
        equipped: true,
        name: resolved.name,
        subtitle: resolved.svipLevel > 0 ? `SVIP ${resolved.svipLevel} · Active` : 'Active Frame',
      };
    }
    return { equipped: false, name: 'No Frame Active', subtitle: 'Select a frame below to wear' };
  }, [user, unlockedSvipFrames, inventory]);

  // Unified Mine Frames list for the redesigned Mine Frame Dashboard
  const unifiedMineFrames = useMemo(() => {
    type MineFrameCard = {
      key: string;
      id: string;
      name: string;
      sourceLabel: string;
      bucket: 'exclusive' | 'store';
      equipped: boolean;
      kind: 'svip' | 'inventory';
      svipFrame?: SvipFrameAsset;
      invItem?: InventoryItem;
    };

    const list: MineFrameCard[] = [];
    const seen = new Set<string>();

    for (const f of unlockedSvipFrames) {
      seen.add(f.id);
      const cat = getSpecialFrameCategory(f);
      const equipped =
        user.frameEquipped !== false &&
        (user.selectedFrameId === f.id || user.equippedFrame === f.id);
      list.push({
        key: `svip_${f.id}`,
        id: f.id,
        name: f.name,
        sourceLabel: cat.label,
        bucket: 'exclusive',
        equipped,
        kind: 'svip',
        svipFrame: f,
      });
    }

    for (const inv of filteredMine) {
      if (inv.type !== 'frame' || seen.has(inv.item_id)) continue;
      seen.add(inv.item_id);
      const isEventItem = isExclusiveNonStoreItem({
        id: inv.item_id,
        name: inv.name,
        description: inv.description,
      });
      const equipped =
        user.frameEquipped !== false &&
        (user.equippedFrame === inv.item_id || user.selectedFrameId === inv.item_id);
      list.push({
        key: `inv_${inv.id}`,
        id: inv.item_id,
        name: inv.name,
        sourceLabel: `${isEventItem ? 'Event Reward' : 'Store Frame'} · ${formatExpiryShort(inv.expires_at)}`,
        bucket: isEventItem ? 'exclusive' : 'store',
        equipped,
        kind: 'inventory',
        invItem: inv,
      });
    }

    return list;
  }, [unlockedSvipFrames, filteredMine, user.frameEquipped, user.selectedFrameId, user.equippedFrame]);

  const visibleMineFrames = useMemo(() => {
    if (mineFrameFilter === 'all') return unifiedMineFrames;
    return unifiedMineFrames.filter((item) => item.bucket === mineFrameFilter);
  }, [unifiedMineFrames, mineFrameFilter]);

  const exclusiveFrameCount = useMemo(
    () => unifiedMineFrames.filter((i) => i.bucket === 'exclusive').length,
    [unifiedMineFrames]
  );
  const storeFrameCount = useMemo(
    () => unifiedMineFrames.filter((i) => i.bucket === 'store').length,
    [unifiedMineFrames]
  );

  return (
    <div className="space-y-4 pb-10 text-slate-900">
      {/* Top Bar: Back | Title | Store/Mine Segmented Switch */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-800 hover:bg-slate-50 flex items-center justify-center transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <h1 className="font-display text-lg font-extrabold text-slate-900 tracking-tight truncate">
          {mineMode ? 'My Wardrobe' : 'Boutique Store'}
        </h1>

        <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setMineMode(false)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
              !mineMode
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Store
          </button>
          <button
            type="button"
            onClick={() => {
              setMineMode(true);
              if (tab === 'custom_id') setTab('frame');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
              mineMode
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Mine
          </button>
        </div>
      </div>

      {/* Balance Bar */}
      <div className="px-4 py-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-slate-500">Balance</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="text-sm font-extrabold text-slate-900 tabular-nums truncate">
            🪙 {user.coins.toLocaleString()}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenWallet}
          className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap transition-colors shrink-0"
        >
          Recharge
        </button>
      </div>

      {/* Category Segmented Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
        {([
          { id: 'frame', label: 'Frames' },
          { id: 'theme', label: 'Themes' },
          { id: 'vehicle', label: 'Entries' },
          { id: 'custom_id', label: 'ID Store' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              if (t.id === 'custom_id') {
                setMineMode(false);
                void loadCustomUids(uidSearch);
              }
            }}
            className={`py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
              tab === t.id
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* ---------------- CUSTOM 4-DIGIT ID STORE ---------------- */}
      {tab === 'custom_id' && !mineMode ? (
        <div className="space-y-3">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-[#13100b] via-[#261a08] to-[#110d08] border border-amber-400/35 text-white space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-display text-base font-extrabold flex items-center gap-1.5 text-amber-200">
                <Hash className="w-4 h-4 text-amber-400" />
                VIP 4-Digit ID Store
              </div>
              <div className="text-xs font-bold text-amber-200 tabular-nums">
                {uidDurationDays} Days · 🪙 {uidPriceCoins.toLocaleString()}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap text-xs text-amber-100/90">
              <span>Current ID:</span>
              <CustomUidPlate
                uid={user.uniqueUid}
                isCustomUid={user.isCustomUid}
                size="sm"
                normalClassName="text-amber-200 font-mono font-bold"
              />
              {user.customUidExpiresAt && user.customUidExpiresAt > Date.now() && (
                <span className="text-amber-300 font-semibold tabular-nums">
                  · {formatCustomUidRemaining(user.customUidExpiresAt)}
                </span>
              )}
            </div>
            <p className="text-xs text-amber-100/75 leading-relaxed">
              Pick or search any available 4-digit ID (e.g. 0007, 7777, 2026). Every Custom ID includes a Golden 3D Plate for {uidDurationDays} Days.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
            <Search className="w-4 h-4 text-slate-500 shrink-0" />
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={uidSearch}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                setUidSearch(digits);
                void loadCustomUids(digits);
              }}
              placeholder="Search or enter any 4 digits (e.g. 0007, 8888)..."
              className="flex-1 bg-transparent text-xs text-slate-900 placeholder-slate-400 focus:outline-none font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {customUids.map((offer) => {
              const isOwned = user.uniqueUid === offer.uidDigits;
              return (
                <div
                  key={offer.id}
                  className="rounded-2xl bg-white border border-amber-300/70 p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2 text-center flex flex-col items-center">
                    <div className="text-[11px] font-bold text-amber-800">{offer.tierLabel}</div>
                    <div className="py-1 flex items-center justify-center">
                      <CustomUidPlate
                        uid={offer.uidDigits}
                        isCustomUid
                        size="lg"
                        showPrefix={false}
                      />
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {uidDurationDays} Days · Golden Plate
                    </div>
                  </div>

                  {isOwned ? (
                    <div className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold text-center">
                      Active ID
                    </div>
                  ) : !offer.available ? (
                    <div className="w-full py-2.5 rounded-xl bg-slate-100 text-slate-400 text-xs font-bold text-center">
                      Taken
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={buyingUid === offer.uidDigits}
                      onClick={() => void handleBuyCustomUid(offer.uidDigits)}
                      className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors disabled:opacity-50 tabular-nums"
                    >
                      {buyingUid === offer.uidDigits ? 'Activating...' : 'Buy · 20M 🪙'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : !mineMode ? (
        /* ---------------- STORE CATALOG (NO EVENT / SVIP / OFFICIAL / ADMIN ITEMS) ---------------- */
        <div className="space-y-3">
          {tab === 'frame' && (
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-900 text-slate-200 border border-slate-800 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">
                  Event, SVIP, Official &amp; Admin frames are exclusive rewards — not sold in Store.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMineMode(true)}
                className="text-amber-300 hover:text-amber-200 font-bold whitespace-nowrap shrink-0"
              >
                My Frames →
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {filteredStore.map((item) => {
              const owned = ownedIds.has(item.id);
              const equipped =
                (item.type === 'frame' &&
                  (user.equippedFrame === item.id || user.selectedFrameId === item.id) &&
                  user.frameEquipped) ||
                (item.type === 'vehicle' &&
                  (user.equippedVehicle === item.id || user.selectedEntryId === `vehicle:${item.id}`));

              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div
                    className={`p-3 relative flex flex-col items-center text-center ${
                      item.type === 'frame'
                        ? 'bg-gradient-to-b from-[#0d1124] via-[#131936] to-[#0c1022] text-white'
                        : 'bg-white text-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                        item.type === 'frame'
                          ? 'bg-white/10 hover:bg-white/20 text-amber-300'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                      aria-label={`Preview ${item.name}`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>

                    {item.type === 'frame' ? (
                      <div className="my-2.5 flex items-center justify-center">
                        <VideoVipFrame
                          src={user.avatarUrl}
                          name={user.username}
                          frameSpecOverride={
                            resolveActiveFrame({ selectedFrameId: item.id, frameEquipped: true }) || {
                              id: item.id,
                              name: item.name,
                              badgeLabel: 'FRAME',
                              svipLevel: 4,
                              assetUrl: item.preview_url || null,
                              primaryColor: '#fbbf24',
                              secondaryColor: '#38bdf8',
                              glowColor: 'rgba(251, 191, 36, 0.78)',
                              animationStyle: 'crown_glow',
                              isDragon: false,
                            }
                          }
                          size="lg"
                          showBadge={false}
                        />
                      </div>
                    ) : item.preview_url ? (
                      <img
                        src={item.preview_url}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-24 rounded-xl object-cover border border-slate-200 my-1.5"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-full my-2 border-2 border-amber-400/70 bg-slate-100 flex items-center justify-center text-3xl">
                        {item.icon}
                      </div>
                    )}

                    <div className="flex items-center gap-0.5 text-amber-400 mt-1">
                      {Array.from({ length: item.stars }).map((_, idx) => (
                        <Star key={idx} className="w-3 h-3 fill-amber-400" />
                      ))}
                    </div>
                    <div
                      className={`text-xs font-bold mt-1 truncate w-full ${
                        item.type === 'frame' ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {item.name}
                    </div>
                  </div>

                  {owned ? (
                    <button
                      type="button"
                      onClick={() => handleEquip(equipped ? '' : item.id, item.type)}
                      className={`w-full py-2.5 text-xs font-extrabold transition-colors ${
                        equipped
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                      }`}
                    >
                      {equipped ? 'Equipped' : 'Owned · Equip'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBuy(item)}
                      className="w-full py-2.5 bg-slate-50 hover:bg-amber-50 border-t border-slate-200 text-xs font-extrabold text-slate-900 flex items-center justify-center gap-1 tabular-nums transition-colors"
                    >
                      <span>🪙 {item.coin_price.toLocaleString()}</span>
                      <span className="text-[11px] text-slate-500 font-medium">
                        / {item.duration_days}d
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ---------------- REDESIGNED MINE WARDROBE DASHBOARD ---------------- */
        <div className="space-y-4">
          {tab === 'frame' && (
            <>
              {/* HERO ACTIVE FRAME STAGE — Obsidian & Champagne Gold Wardrobe */}
              <section className="rounded-3xl bg-gradient-to-br from-[#0b0f22] via-[#141a38] to-[#090d1b] border border-amber-300/30 p-5 text-white shadow-[0_18px_40px_rgba(9,13,27,0.38)] space-y-5">
                <div className="flex items-center gap-4">
                  {/* Live Lit Circular Pedestal */}
                  <div className="relative shrink-0 p-2 rounded-full bg-gradient-to-b from-amber-300/15 via-white/5 to-transparent">
                    <VideoVipFrame
                      src={user.avatarUrl}
                      name={user.username}
                      svipLevel={user.svipLevel}
                      vipLevel={user.vipLevel}
                      equippedFrame={user.equippedFrame}
                      selectedFrameId={user.selectedFrameId}
                      frameEquipped={user.frameEquipped}
                      size="lg"
                      showBadge={false}
                    />
                  </div>

                  {/* Active Look Details */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="text-[11px] font-semibold text-amber-300/90 tracking-wide">
                      Active Profile Look
                    </div>
                    <h2 className="font-display text-lg font-extrabold text-white leading-tight truncate">
                      {activeFrameSummary.name}
                    </h2>
                    <div className="text-xs text-slate-300 truncate">
                      {activeFrameSummary.subtitle}
                    </div>

                    <div className="pt-1.5 flex items-center gap-2 flex-wrap">
                      {activeFrameSummary.equipped ? (
                        <button
                          type="button"
                          onClick={() => void handleRemoveFrame()}
                          className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-rose-500/25 border border-white/15 hover:border-rose-400/40 text-xs font-bold text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-300" />
                          Remove Frame
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setMineMode(false)}
                          className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          Explore Store
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Clean Unboxed Wardrobe Metrics Strip */}
                <div className="grid grid-cols-3 pt-4 border-t border-white/10 text-center">
                  <div className="px-2">
                    <div className="font-display text-lg font-extrabold text-white tabular-nums">
                      {unifiedMineFrames.length}
                    </div>
                    <div className="text-[11px] text-slate-400 font-medium">Total Frames</div>
                  </div>
                  <div className="px-2 border-x border-white/10">
                    <div className="font-display text-lg font-extrabold text-amber-300 tabular-nums">
                      {exclusiveFrameCount}
                    </div>
                    <div className="text-[11px] text-slate-400 font-medium">SVIP &amp; Exclusive</div>
                  </div>
                  <div className="px-2">
                    <div className="font-display text-lg font-extrabold text-sky-300 tabular-nums">
                      {storeFrameCount}
                    </div>
                    <div className="text-[11px] text-slate-400 font-medium">Store Owned</div>
                  </div>
                </div>
              </section>

              {/* Filter Control Bar */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                  {([
                    { id: 'all', label: `All (${unifiedMineFrames.length})` },
                    { id: 'exclusive', label: `Exclusive (${exclusiveFrameCount})` },
                    { id: 'store', label: `Store (${storeFrameCount})` },
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setMineFrameFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                        mineFrameFilter === f.id
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setMineMode(false)}
                  className="text-xs font-bold text-slate-700 hover:text-slate-950 whitespace-nowrap"
                >
                  + Get More Frames
                </button>
              </div>

              {/* 2-Column Dark-Pedestal Gallery Grid */}
              {visibleMineFrames.length === 0 ? (
                <div className="p-8 rounded-3xl bg-white border border-slate-200 text-center space-y-3">
                  <Layers className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="space-y-1">
                    <div className="text-sm font-extrabold text-slate-900">
                      No frames in this section yet
                    </div>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto">
                      Purchase animated frames in the Store or unlock exclusive SVIP, Event, and Official frames.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMineMode(false)}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold transition-colors"
                  >
                    Browse Store Frames
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {visibleMineFrames.map((card) => (
                    <div
                      key={card.key}
                      className={`rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-200 ${
                        card.equipped
                          ? 'bg-[#0f152e] border-2 border-amber-400 shadow-[0_12px_30px_rgba(245,158,11,0.22)]'
                          : 'bg-[#101427] border border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {/* Velvet Circular Preview Stage */}
                      <div className="pt-5 pb-3 px-3 flex flex-col items-center text-center relative">
                        {card.equipped && (
                          <span className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </span>
                        )}

                        <div className="mb-3 flex items-center justify-center">
                          {card.kind === 'svip' && card.svipFrame ? (
                            <VideoVipFrame
                              src={user.avatarUrl}
                              name={user.username}
                              svipLevel={card.svipFrame.svipLevel}
                              selectedFrameId={card.svipFrame.id}
                              equippedFrame={card.svipFrame.id}
                              frameEquipped={true}
                              size="md"
                              showBadge={false}
                            />
                          ) : (
                            <VideoVipFrame
                              src={user.avatarUrl}
                              name={user.username}
                              frameSpecOverride={
                                resolveActiveFrame({ selectedFrameId: card.id, frameEquipped: true }) || {
                                  id: card.id,
                                  name: card.name,
                                  badgeLabel: 'FRAME',
                                  svipLevel: 4,
                                  assetUrl: card.invItem?.preview_url || null,
                                  primaryColor: '#fbbf24',
                                  secondaryColor: '#38bdf8',
                                  glowColor: 'rgba(251, 191, 36, 0.78)',
                                  animationStyle: 'crown_glow',
                                  isDragon: false,
                                }
                              }
                              size="md"
                              showBadge={false}
                            />
                          )}
                        </div>

                        <div className="text-xs font-extrabold text-white truncate w-full">
                          {card.name}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate w-full tabular-nums">
                          {card.sourceLabel}
                        </div>
                      </div>

                      {/* Full-Width Crisp Equip / Unequip Action */}
                      <div className="p-2.5 pt-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (card.equipped) {
                              void handleRemoveFrame();
                            } else if (card.kind === 'svip') {
                              void handleEquipSvipFrame(card.id);
                            } else {
                              void handleEquip(card.id, 'frame');
                            }
                          }}
                          className={`w-full py-2 rounded-xl text-xs font-extrabold transition-colors ${
                            card.equipped
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                              : 'bg-white/10 hover:bg-white/20 text-white border border-white/10'
                          }`}
                        >
                          {card.equipped ? 'Equipped · Tap to Remove' : 'Equip Frame'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* MINE ROOM ENTRIES WARDROBE DASHBOARD (Obsidian & Champagne Gold matching Frames) */}
          {tab === 'vehicle' && (() => {
            const unifiedEntries = [
              ...unlockedSvipEntries.map((meta) => {
                const entryKey = `svip:${meta.vipLevel}`;
                const isDefaultActive =
                  !user.selectedEntryId &&
                  user.svipLevel === meta.vipLevel &&
                  !user.equippedVehicle;
                const active = user.selectedEntryId === entryKey || isDefaultActive;
                return {
                  id: entryKey,
                  kind: 'svip' as const,
                  name: meta.entryName,
                  sourceLabel: `SVIP ${meta.vipLevel} · Exclusive`,
                  imageUrl: meta.imageUrl || '',
                  icon: '👑',
                  active,
                };
              }),
              ...filteredMine.map((inv) => {
                const entryKey = `vehicle:${inv.item_id}`;
                const active =
                  user.selectedEntryId === entryKey ||
                  (!user.selectedEntryId && user.equippedVehicle === inv.item_id);
                return {
                  id: entryKey,
                  kind: 'store' as const,
                  name: inv.name,
                  sourceLabel: formatExpiryShort(inv.expires_at),
                  imageUrl: inv.preview_url || '',
                  icon: inv.icon || '✨',
                  active,
                };
              }),
            ];
            const activeEntry = unifiedEntries.find((e) => e.active) || null;
            const visibleEntries = unifiedEntries.filter((e) =>
              mineEntryFilter === 'all' ? true : e.kind === mineEntryFilter
            );

            return (
              <div className="space-y-4">
                {/* HERO ACTIVE ENTRY STAGE — Obsidian & Champagne Gold Wardrobe */}
                <section className="rounded-3xl bg-gradient-to-br from-[#0b0f22] via-[#141a38] to-[#090d1b] border border-amber-300/30 p-5 text-white shadow-[0_18px_40px_rgba(9,13,27,0.38)] space-y-5">
                  <div className="flex items-center gap-4">
                    <div className="relative shrink-0 w-24 h-20 rounded-2xl bg-gradient-to-b from-amber-300/15 via-white/5 to-black/40 border border-amber-300/35 flex items-center justify-center overflow-hidden">
                      {activeEntry?.imageUrl ? (
                        <img
                          src={activeEntry.imageUrl}
                          alt={activeEntry.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : (
                        <span className="text-3xl">{activeEntry?.icon || '🚗'}</span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="text-[11px] font-semibold text-amber-300/90 tracking-wide">
                        Active Room Entry
                      </div>
                      <h2 className="font-display text-lg font-extrabold text-white leading-tight truncate">
                        {activeEntry ? activeEntry.name : 'No Active Entry'}
                      </h2>
                      <div className="text-xs text-slate-300 truncate">
                        {activeEntry
                          ? activeEntry.sourceLabel
                          : 'Equip an SVIP or Store Entry to announce your arrival in rooms'}
                      </div>

                      <div className="pt-1.5 flex items-center gap-2 flex-wrap">
                        {activeEntry ? (
                          <button
                            type="button"
                            onClick={() => void handleSelectEntry('none', 'Default')}
                            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-rose-500/25 border border-white/15 hover:border-rose-400/40 text-xs font-bold text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-300" />
                            Remove Entry
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setMineMode(false)}
                            className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            Explore Entries
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Clean Unboxed Entry Metrics Strip */}
                  <div className="grid grid-cols-3 pt-4 border-t border-white/10 text-center">
                    <div className="px-2">
                      <div className="font-display text-lg font-extrabold text-white tabular-nums">
                        {unifiedEntries.length}
                      </div>
                      <div className="text-[11px] text-slate-400 font-medium">Total Entries</div>
                    </div>
                    <div className="px-2 border-x border-white/10">
                      <div className="font-display text-lg font-extrabold text-amber-300 tabular-nums">
                        {unlockedSvipEntries.length}
                      </div>
                      <div className="text-[11px] text-slate-400 font-medium">SVIP Exclusive</div>
                    </div>
                    <div className="px-2">
                      <div className="font-display text-lg font-extrabold text-sky-300 tabular-nums">
                        {filteredMine.length}
                      </div>
                      <div className="text-[11px] text-slate-400 font-medium">Store Owned</div>
                    </div>
                  </div>
                </section>

                {/* Filter Control Bar */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                    {([
                      { id: 'all', label: `All (${unifiedEntries.length})` },
                      { id: 'svip', label: `SVIP (${unlockedSvipEntries.length})` },
                      { id: 'store', label: `Store (${filteredMine.length})` },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setMineEntryFilter(f.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                          mineEntryFilter === f.id
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setMineMode(false)}
                    className="text-xs font-bold text-slate-700 hover:text-slate-950 whitespace-nowrap"
                  >
                    + Browse Store
                  </button>
                </div>

                {/* 2-Column Dark Pedestal Entry Gallery matching Frames Dashboard */}
                {visibleEntries.length === 0 ? (
                  <div className="p-8 rounded-3xl bg-white border border-slate-200 text-center space-y-2.5">
                    <Sparkles className="w-7 h-7 text-slate-400 mx-auto" />
                    <div className="text-sm font-bold text-slate-800">No room entries here yet</div>
                    <div className="text-xs text-slate-500">
                      Unlock SVIP 1+ or buy a Store Entry to show off your arrival in voice rooms.
                    </div>
                    <button
                      type="button"
                      onClick={() => setMineMode(false)}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold"
                    >
                      Browse Store Entries
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {visibleEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className={`rounded-2xl overflow-hidden flex flex-col justify-between transition-all ${
                          entry.active
                            ? 'bg-gradient-to-b from-[#171e3f] to-[#0b0f22] border-2 border-amber-400 shadow-[0_10px_24px_rgba(245,158,11,0.22)]'
                            : 'bg-gradient-to-b from-[#11162c] to-[#0a0e1d] border border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="p-3.5 pb-2.5 flex flex-col items-center text-center">
                          <div className="w-full h-24 rounded-xl bg-black/45 border border-white/10 flex items-center justify-center overflow-hidden mb-2.5">
                            {entry.imageUrl ? (
                              <img
                                src={entry.imageUrl}
                                alt={entry.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain p-1.5"
                              />
                            ) : (
                              <span className="text-4xl">{entry.icon}</span>
                            )}
                          </div>
                          <div className="text-xs font-extrabold text-white truncate w-full">
                            {entry.name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 truncate w-full tabular-nums">
                            {entry.sourceLabel}
                          </div>
                        </div>

                        <div className="p-2.5 pt-0">
                          <button
                            type="button"
                            onClick={() =>
                              void handleSelectEntry(entry.active ? 'none' : entry.id, entry.name)
                            }
                            className={`w-full py-2 rounded-xl text-xs font-extrabold transition-colors ${
                              entry.active
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                : 'bg-white/10 hover:bg-white/20 text-white border border-white/10'
                            }`}
                          >
                            {entry.active ? 'Equipped · Tap to Remove' : 'Equip Entry'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* MINE THEMES VIEW */}
          {tab === 'theme' && (
            <div className="space-y-2.5">
              <div className="px-1 text-sm font-extrabold text-slate-900">
                Owned Room Themes ({filteredMine.length})
              </div>
              {filteredMine.length === 0 ? (
                <div className="p-6 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
                  <Sparkles className="w-6 h-6 text-slate-400 mx-auto" />
                  <div className="text-xs font-bold text-slate-700">No room themes owned yet</div>
                  <button
                    type="button"
                    onClick={() => setMineMode(false)}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold"
                  >
                    Browse Themes
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredMine.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-3.5 rounded-2xl bg-[#101427] border border-slate-800 text-white flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {inv.preview_url ? (
                          <img
                            src={inv.preview_url}
                            alt={inv.name}
                            referrerPolicy="no-referrer"
                            className="w-14 h-11 rounded-xl object-cover border border-white/10 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center text-2xl shrink-0">
                            {inv.icon}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">{inv.name}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {formatExpiryShort(inv.expires_at)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleEquip(inv.item_id, 'theme')}
                        className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shrink-0 transition-colors"
                      >
                        Apply
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0f1428] border border-amber-300/30 rounded-3xl p-5 text-center space-y-4 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="font-display font-extrabold text-white truncate">{previewItem.name}</span>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Close Preview"
                className="p-1.5 rounded-xl bg-white/10 text-slate-200 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4 flex flex-col items-center">
              {previewItem.type === 'frame' ? (
                <div className="py-2 flex items-center justify-center">
                  <VideoVipFrame
                    src={user.avatarUrl}
                    name={user.username}
                    frameSpecOverride={
                      resolveActiveFrame({ selectedFrameId: previewItem.id, frameEquipped: true }) || {
                        id: previewItem.id,
                        name: previewItem.name,
                        badgeLabel: 'FRAME',
                        svipLevel: 4,
                        assetUrl: previewItem.preview_url || null,
                        primaryColor: '#fbbf24',
                        secondaryColor: '#38bdf8',
                        glowColor: 'rgba(251, 191, 36, 0.78)',
                        animationStyle: 'crown_glow',
                        isDragon: false,
                      }
                    }
                    size="xl"
                    showBadge={false}
                  />
                </div>
              ) : previewItem.type === 'vehicle' && STORE_ENTRY_MEDIA[previewItem.id]?.videoUrl ? (
                <video
                  src={STORE_ENTRY_MEDIA[previewItem.id].videoUrl}
                  poster={previewItem.preview_url || undefined}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-48 rounded-2xl object-contain bg-black border border-white/15"
                />
              ) : previewItem.preview_url ? (
                <img
                  src={previewItem.preview_url}
                  alt={previewItem.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-40 rounded-2xl object-cover border border-white/15"
                />
              ) : (
                <div className="relative p-2 rounded-full border-4 border-amber-400">
                  <UserAvatar src={user.avatarUrl} name={user.username} className="w-24 h-24" />
                  <span className="absolute -top-2 -right-2 text-3xl">{previewItem.icon}</span>
                </div>
              )}
              <p className="text-xs text-slate-300 mt-3 leading-relaxed">{previewItem.description}</p>
            </div>

            <button
              type="button"
              onClick={() => handleBuy(previewItem)}
              className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm transition-colors tabular-nums"
            >
              Buy for 🪙 {previewItem.coin_price.toLocaleString()} ({previewItem.duration_days} Days)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
