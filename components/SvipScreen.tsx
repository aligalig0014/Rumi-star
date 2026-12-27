import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Crown,
  HelpCircle,
  Settings,
  CheckCircle2,
  Sparkles,
  Coins,
  Palette,
  Lock,
  Volume2,
  Play,
} from 'lucide-react';
import { api } from '../services/api';
import { RoomEntryEvent, SvipTier, UserProfile, VipEntryConfig } from '../types';
import { VideoVipFrame } from './VideoVipFrame';
import { SvipCardTopper, Svip3dCardSurface, getSvip3dCardStyle, getSvipTopCrownPadding, getSvipOuterMarginTop } from './SvipCardTopper';
import { VipEntryOverlay } from './VipEntryOverlay';
import { AutoTransparentVideo } from './AutoTransparentVideo';
import {
  SVIP_NAME_COLORS,
  getNameColorClass,
  getSvipVisualTheme,
} from '../constants/svipStyles';
import { getVipEmblemAsset } from '../constants/frameCatalog';
import { VIP_ENTRY_DEFAULTS, getVipEntryDefault } from '../constants/vipEntries';

interface SvipScreenProps {
  user: UserProfile;
  initialTab?: 'svip' | 'entry' | 'bonus';
  onUpdateUser: (u: UserProfile) => void;
  onBack: () => void;
  onOpenWallet: () => void;
  onOpenFrames?: () => void;
}

const SVIP_VISUALS: Record<
  number,
  {
    bg: string;
    ring: string;
    titleColor: string;
    emblemGradient: string;
    animalLabel: string;
  }
> = {
  0: {
    bg: 'from-[#1f2437] via-[#131724] to-[#0a0c14]',
    ring: 'border-slate-300/40',
    titleColor: 'text-slate-200',
    emblemGradient: 'from-slate-300 to-slate-500',
    animalLabel: 'VIP+ Knight',
  },
  1: {
    bg: 'from-[#3b2217] via-[#21120c] to-[#120a07]',
    ring: 'border-amber-500/45',
    titleColor: 'text-amber-200',
    emblemGradient: 'from-amber-200 via-amber-500 to-orange-700',
    animalLabel: 'SVIP 1 Royal White Horse',
  },
  2: {
    bg: 'from-[#0d2247] via-[#0a1630] to-[#050b18]',
    ring: 'border-sky-400/55',
    titleColor: 'text-sky-200',
    emblemGradient: 'from-cyan-100 via-sky-300 to-blue-600',
    animalLabel: 'SVIP 2 Sapphire Eagle',
  },
  3: {
    bg: 'from-[#4a1808] via-[#2b0b05] to-[#140502]',
    ring: 'border-orange-400/60',
    titleColor: 'text-orange-200',
    emblemGradient: 'from-amber-300 via-orange-500 to-red-600',
    animalLabel: 'SVIP 3 Flame Tiger',
  },
  4: {
    bg: 'from-[#063326] via-[#04211a] to-[#02120e]',
    ring: 'border-emerald-400/65',
    titleColor: 'text-emerald-200',
    emblemGradient: 'from-emerald-200 via-green-400 to-amber-300',
    animalLabel: 'SVIP 4 Emerald Lion',
  },
  5: {
    bg: 'from-[#082247] via-[#071530] to-[#040a1a]',
    ring: 'border-sky-400/65',
    titleColor: 'text-sky-200',
    emblemGradient: 'from-cyan-200 via-sky-400 to-blue-500',
    animalLabel: 'SVIP 5 Ice Wolf',
  },
  6: {
    bg: 'from-[#3d0a40] via-[#24062b] to-[#110314]',
    ring: 'border-fuchsia-400/65',
    titleColor: 'text-fuchsia-200',
    emblemGradient: 'from-pink-200 via-fuchsia-400 to-amber-300',
    animalLabel: 'SVIP 6 Royal Phoenix',
  },
  7: {
    bg: 'from-[#1a0b3d] via-[#100a30] to-[#06051a]',
    ring: 'border-violet-300/75',
    titleColor: 'text-violet-200',
    emblemGradient: 'from-amber-200 via-violet-300 to-purple-500',
    animalLabel: 'SVIP 7 Lightning Dragon',
  },
};

const DEFAULT_SVIP_TIERS: SvipTier[] = [
  { level: 1, code: 'SVIP1', title: 'SVIP 1 Royal White Horse ($10 · 40M Coins)', mascot: '🐎', pointsRequired: 400000, diamondCost: 1500, dailyBonus: 10000 },
  { level: 2, code: 'SVIP2', title: 'SVIP 2 Sapphire Eagle ($50 · 200M Coins)', mascot: '🦅', pointsRequired: 2000000, diamondCost: 4500, dailyBonus: 25000 },
  { level: 3, code: 'SVIP3', title: 'SVIP 3 Flame Tiger ($100 · 400M Coins)', mascot: '🐯', pointsRequired: 4000000, diamondCost: 9000, dailyBonus: 50000 },
  { level: 4, code: 'SVIP4', title: 'SVIP 4 Emerald Lion ($200 · 800M Coins)', mascot: '🦁', pointsRequired: 8000000, diamondCost: 18000, dailyBonus: 90000 },
  { level: 5, code: 'SVIP5', title: 'SVIP 5 Ice Wolf ($350 · 1,400M Coins)', mascot: '🐺', pointsRequired: 14000000, diamondCost: 30000, dailyBonus: 150000 },
  { level: 6, code: 'SVIP6', title: 'SVIP 6 Royal Phoenix ($500 · 2,000M Coins)', mascot: '🔥', pointsRequired: 20000000, diamondCost: 45000, dailyBonus: 240000 },
  { level: 7, code: 'SVIP7', title: 'SVIP 7 Lightning Dragon ($750 · 3,000M Coins)', mascot: '🐉', pointsRequired: 30000000, diamondCost: 65000, dailyBonus: 400000 },
];

export const SvipScreen: React.FC<SvipScreenProps> = ({
  user,
  initialTab = 'svip',
  onUpdateUser,
  onBack,
  onOpenWallet,
  onOpenFrames,
}) => {
  const [topTab, setTopTab] = useState<'svip' | 'entry' | 'bonus'>(initialTab);
  const [tiers, setTiers] = useState<SvipTier[]>(DEFAULT_SVIP_TIERS);
  const [selectedLevel, setSelectedLevel] = useState<number>(Math.max(1, Math.min(7, user.svipLevel || 1)));
  const [canClaimBonus, setCanClaimBonus] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showRules, setShowRules] = useState(false);

  // Custom SVIP Name & Premium Color Studio
  const [customName, setCustomName] = useState(user.username);
  const [selectedColor, setSelectedColor] = useState(user.nameColor || (user.svipLevel >= 1 ? 'gold' : 'default'));
  const [savingStyle, setSavingStyle] = useState(false);

  // Unified SVIP Room Entry State & Controls
  const [vipEntries, setVipEntries] = useState<VipEntryConfig[]>([]);
  const [entryShowOthers, setEntryShowOthers] = useState<boolean>(user.entryShowOthers !== false);
  const [entryPlaySound, setEntryPlaySound] = useState<boolean>(user.entryPlaySound !== false);
  const [entrySoundVolume, setEntrySoundVolume] = useState<number>(
    typeof user.entrySoundVolume === 'number' ? user.entrySoundVolume : 0.9
  );
  const [savingEntrySettings, setSavingEntrySettings] = useState(false);
  const [activePreviewEvent, setActivePreviewEvent] = useState<RoomEntryEvent | null>(null);

  useEffect(() => {
    setTopTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setEntryShowOthers(user.entryShowOthers !== false);
    setEntryPlaySound(user.entryPlaySound !== false);
    if (typeof user.entrySoundVolume === 'number') {
      setEntrySoundVolume(user.entrySoundVolume);
    }
  }, [user.entryShowOthers, user.entryPlaySound, user.entrySoundVolume]);

  const loadSvip = async () => {
    try {
      const [res, entriesRes] = await Promise.all([
        api.getSvip(),
        api.getVipEntries().catch(() => ({ entries: [] as VipEntryConfig[] })),
      ]);
      setTiers(res.tiers);
      setCanClaimBonus(res.canClaimDailyBonus);
      onUpdateUser(res.user);
      setCustomName(res.user.username);
      setSelectedColor(res.user.nameColor || (res.user.svipLevel >= 1 ? 'gold' : 'default'));
      if (Array.isArray(entriesRes.entries) && entriesRes.entries.length > 0) {
        setVipEntries(entriesRes.entries);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadSvip();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getEntryConfigForLevel = (lvl: number): VipEntryConfig => {
    const clamped = Math.max(1, Math.min(7, Math.trunc(lvl || 1)));
    const matched = vipEntries.find((item) => item.vipLevel === clamped);
    const meta = getVipEntryDefault(clamped);
    return (
      matched || {
        vipLevel: clamped,
        entryName: meta.entryName,
        subtitle: meta.subtitle,
        imageUrl: meta.imageUrl,
        videoUrl: meta.videoUrl,
        soundUrl: meta.soundUrl,
        duration: meta.duration,
        soundVolume: meta.soundVolume,
        enabled: true,
        updatedAt: '',
      }
    );
  };

  const triggerEntryPreview = (lvl: number) => {
    const clamped = Math.max(1, Math.min(7, Math.trunc(lvl || 1)));
    const entryConfig = getEntryConfigForLevel(clamped);
    setActivePreviewEvent({
      id: `svip-entry-preview-${clamped}-${Date.now()}`,
      roomId: 'preview',
      userId: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      vipLevel: clamped,
      svipLevel: clamped,
      nameColor: user.nameColor,
      equippedFrame: user.equippedFrame,
      frameEquipped: user.frameEquipped,
      entryConfig,
      isPreview: true,
    });
  };

  const persistEntrySettings = async (patch: {
    entryShowOthers?: boolean;
    entryPlaySound?: boolean;
    entrySoundVolume?: number;
  }) => {
    setSavingEntrySettings(true);
    setErrorMsg('');
    try {
      const res = await api.updateEntrySettings({
        entryShowOthers: patch.entryShowOthers ?? entryShowOthers,
        entryPlaySound: patch.entryPlaySound ?? entryPlaySound,
        entrySoundVolume: patch.entrySoundVolume ?? entrySoundVolume,
      });
      onUpdateUser(res.user);
      setStatusMsg('SVIP Room Entry preferences saved.');
      window.setTimeout(() => setStatusMsg(''), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save SVIP entry settings');
    } finally {
      setSavingEntrySettings(false);
    }
  };

  const handleUpgrade = async (level: number) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.upgradeSvip(level);
      onUpdateUser(res.user);
      setSelectedColor(res.user.nameColor || 'gold');
      setStatusMsg(`Unlocked SVIP ${level}! Animated Frame, Room Entry & Colored Name are live.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upgrade SVIP');
    }
  };

  const handleSaveCustomStyle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (user.svipLevel < 1) {
      setErrorMsg('Reach 400,000 SVIP Points (40,000,000 Coins / $10 Recharge) to unlock Custom SVIP Name & Color.');
      return;
    }
    setSavingStyle(true);
    try {
      const res = await api.updateProfile({
        username: customName.trim() || user.username,
        bio: user.bio,
        country: user.country,
        language: user.language,
        gender: user.gender,
        age: user.age,
        nameColor: selectedColor,
      });
      onUpdateUser(res.user);
      setStatusMsg('SVIP Custom Name & Premium Color saved!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save SVIP style');
    } finally {
      setSavingStyle(false);
    }
  };

  const handleClaimDaily = async () => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.claimSvipDailyBonus();
      onUpdateUser(res.user);
      setCanClaimBonus(false);
      setStatusMsg(`Claimed +${res.bonusCoins.toLocaleString()} Coins SVIP Daily Bonus!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Already claimed today');
    }
  };

  const effectiveTierLevel = Math.min(7, Math.max(1, selectedLevel));
  const activeTier = tiers.find((t) => t.level === effectiveTierLevel) || {
    level: effectiveTierLevel,
    code: `SVIP${effectiveTierLevel}`,
    title: `SVIP ${effectiveTierLevel}`,
    mascot: '👑',
    pointsRequired: 400000,
    diamondCost: 1500,
    dailyBonus: 10000,
  };
  const vis = SVIP_VISUALS[effectiveTierLevel] || SVIP_VISUALS[1];
  const cardTheme = getSvipVisualTheme(effectiveTierLevel >= 1 ? effectiveTierLevel : Math.min(7, user.svipLevel));
  const pct = Math.min(
    100,
    Math.max(4, Math.round((user.svipPoints / Math.max(1, activeTier.pointsRequired)) * 100))
  );
  const tierEntryMeta = getVipEntryDefault(effectiveTierLevel);
  const tierEntryCfg = getEntryConfigForLevel(effectiveTierLevel);
  const tierEntryIcon = tierEntryMeta.badgeText.split(' ')[0] || '👑';

  const tierEmblem = getVipEmblemAsset(effectiveTierLevel);

  return (
    <div className={`relative min-h-[85vh] rounded-3xl overflow-hidden bg-gradient-to-b ${vis.bg} border border-white/15 flex flex-col`}>
      <img
        src="/assets/backgrounds/rumi_lavender_arch.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-15 mix-blend-screen select-none"
      />
      {/* Top Bar: Back | SVIP / Room Entry / Daily Bonus | ? / Wallet */}
      <header className="relative z-10 px-4 pt-4 pb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="p-2 rounded-full bg-black/35 text-white hover:bg-black/50 shrink-0"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-4 sm:gap-6 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setTopTab('svip')}
            className={`font-display text-sm sm:text-base font-extrabold pb-1 border-b-2 transition whitespace-nowrap ${
              topTab === 'svip' ? 'text-amber-300 border-amber-300' : 'text-white/70 border-transparent'
            }`}
          >
            SVIP
          </button>
          <button
            type="button"
            onClick={() => setTopTab('entry')}
            className={`font-display text-sm sm:text-base font-extrabold pb-1 border-b-2 transition whitespace-nowrap ${
              topTab === 'entry' ? 'text-amber-300 border-amber-300' : 'text-white/70 border-transparent'
            }`}
          >
            Room Entry
          </button>
          <button
            type="button"
            onClick={() => setTopTab('bonus')}
            className={`font-display text-sm sm:text-base font-extrabold italic pb-1 border-b-2 transition whitespace-nowrap ${
              topTab === 'bonus' ? 'text-amber-300 border-amber-300' : 'text-white/70 border-transparent'
            }`}
          >
            Daily Bonus
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowRules((v) => !v)}
            className="p-2 rounded-full bg-black/35 text-white/80 hover:text-white"
            aria-label="SVIP Rules"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenWallet}
            className="p-2 rounded-full bg-black/35 text-white/80 hover:text-white"
            aria-label="Wallet"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {showRules && (
        <div className="mx-4 mb-2 p-3 rounded-2xl bg-black/55 border border-amber-400/35 text-xs text-amber-100 space-y-1.5">
          <div className="font-extrabold text-amber-300">SVIP 1–7 Unlock Rate ($1 = 4M Coins · 100 Coins = 1 SVIP Pt)</div>
          <div>
            SVIP 1 opens at <strong className="text-white">400,000 SVIP Points</strong> ($10 = 40M Coins). Every 100 Coins Recharged grants <strong className="text-amber-300">1 SVIP Point</strong>. SVIP 1–7 unlocks Exclusive Frames &amp; Room Entries — ID Level rises strictly from Gifting.
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 pt-1 text-[10px] text-amber-200 font-bold">
            <div>SVIP 1: $10 · 400K Pts</div>
            <div>SVIP 2: $50 · 2M Pts</div>
            <div>SVIP 3: $100 · 4M Pts</div>
            <div>SVIP 4: $200 · 8M Pts</div>
            <div>SVIP 5: $350 · 14M Pts</div>
            <div>SVIP 6: $500 · 20M Pts</div>
            <div>SVIP 7: $750 · 30M Pts</div>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="mx-4 mb-2 p-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mx-4 mb-2 p-2.5 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {topTab === 'svip' ? (
        <>
          {/* Tier Tabs: SVIP1 .. SVIP7 */}
          <div className="flex items-center gap-1.5 px-3 py-2 border-b border-white/10 overflow-x-auto no-scrollbar">
            {tiers.filter((t) => t.level >= 1 && t.level <= 7).map((t) => {
              const active = effectiveTierLevel === t.level;
              return (
                <button
                  key={t.code}
                  type="button"
                  onClick={() => setSelectedLevel(t.level)}
                  className={`px-2.5 py-1 rounded-full text-xs font-extrabold transition shrink-0 ${
                    active
                      ? 'text-amber-300 bg-amber-400/15 border border-amber-400/45 shadow'
                      : 'text-white/65 hover:text-white bg-white/5'
                  }`}
                >
                  {active ? `« ${t.code} »` : t.code}
                </button>
              );
            })}
          </div>

          {/* Center Animated SVIP Frame Stage */}
          <div className="relative z-10 py-5 px-4 flex flex-col items-center justify-center">
            <div className="w-full max-w-md flex flex-col items-center gap-3">
              <VideoVipFrame
                key={`svip_stage_${effectiveTierLevel}`}
                src={user.avatarUrl}
                name={user.username}
                svipLevel={effectiveTierLevel}
                vipLevel={effectiveTierLevel}
                equippedFrame={`svip_frame_${effectiveTierLevel}`}
                selectedFrameId={`svip_frame_${effectiveTierLevel}`}
                frameEquipped={true}
                size="xl"
              />
            </div>
            <div className={`mt-2 text-xs font-bold flex items-center gap-1.5 ${vis.titleColor}`}>
              <img
                src={tierEmblem.url}
                alt={tierEmblem.title}
                className="w-5 h-5 rounded-full object-contain bg-black/40 border border-amber-300/40"
              />
              <span>{vis.animalLabel} · {tierEmblem.title}</span>
            </div>
            <div className="mt-0.5 text-[10px] text-amber-300/90 font-semibold">
              Unlocks at {activeTier.pointsRequired.toLocaleString()} SVIP Points
            </div>
            {onOpenFrames && (
              <button
                type="button"
                onClick={onOpenFrames}
                className="mt-3 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-amber-400/40 text-amber-200 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                Open SVIP 1–7 Frame Collection
              </button>
            )}
          </div>

          <div className="px-4 pb-4 space-y-3 flex-1">
            {/* Integrated Tier Room Entry Showcase Card */}
            <div className="p-3.5 rounded-2xl bg-black/45 border border-amber-400/35 flex items-center gap-3 shadow-lg">
              <div className="w-16 h-12 rounded-xl bg-gradient-to-br from-[#231047] to-[#0e061e] border border-dashed border-white/20 flex items-center justify-center overflow-hidden shrink-0">
                {tierEntryCfg.videoUrl ? (
                  <AutoTransparentVideo
                    src={tierEntryCfg.videoUrl}
                    poster={tierEntryCfg.imageUrl || undefined}
                    muted
                    loop
                    autoPlay
                    playsInline
                    maxProcessWidth={160}
                    className="w-full h-full object-contain"
                  />
                ) : tierEntryCfg.imageUrl ? (
                  <img
                    src={tierEntryCfg.imageUrl}
                    alt={tierEntryCfg.entryName}
                    className="w-full h-full object-contain drop-shadow"
                  />
                ) : (
                  <span className="text-[9px] font-bold text-slate-400">Empty</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black text-white truncate">
                    {tierEntryCfg.entryName}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-black ${
                      user.svipLevel >= effectiveTierLevel
                        ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                        : 'bg-amber-500/15 border border-amber-400/35 text-amber-200'
                    }`}
                  >
                    {!tierEntryCfg.videoUrl && !tierEntryCfg.imageUrl
                      ? 'No Entry Yet'
                      : user.svipLevel >= effectiveTierLevel
                      ? 'Active on Room Join'
                      : `Unlocks at SVIP ${effectiveTierLevel}`}
                  </span>
                </div>
                <div className="text-[10px] text-slate-300 truncate mt-0.5">
                  {tierEntryCfg.videoUrl || tierEntryCfg.imageUrl
                    ? tierEntryCfg.subtitle
                    : 'Upload entry video from Admin Panel'}
                </div>
              </div>
              <button
                type="button"
                disabled={!tierEntryCfg.videoUrl && !tierEntryCfg.imageUrl}
                onClick={() => triggerEntryPreview(effectiveTierLevel)}
                className="min-h-[44px] px-3.5 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-black text-[11px] font-black inline-flex items-center gap-1 shrink-0 shadow hover:brightness-110 transition"
              >
                <Play className="w-3.5 h-3.5 fill-black" />
                Preview
              </button>
            </div>

            {/* SVIP Profile Card, Premium Frame, Room Entry & Custom Name Studio */}
            <div className={`p-3.5 rounded-2xl ${cardTheme.cardBg} border ${cardTheme.cardBorder} space-y-3 shadow-xl`}>
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-amber-300" />
                  SVIP Profile Card &amp; Colored Name
                </div>
                {user.svipLevel >= 1 ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-extrabold">
                    SVIP {user.svipLevel} Open
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Opens at 400K Pts
                  </span>
                )}
              </div>

              {/* Live Card Preview with New SVIP 1-7 Royal Arch framing the card directly */}
              <div className={`relative max-w-md mx-auto overflow-visible ${getSvipOuterMarginTop(effectiveTierLevel)}`}>
                <SvipCardTopper svipLevel={effectiveTierLevel} variant="preview" />
                <div
                  style={getSvip3dCardStyle(effectiveTierLevel)}
                  className={`relative rounded-3xl ${cardTheme.cardBg} border-2 ${cardTheme.cardBorder} overflow-hidden shadow-[0_18px_40px_rgba(0,0,0,0.55)]`}
                >
                  <Svip3dCardSurface svipLevel={effectiveTierLevel} />
                  <div className={`${getSvipTopCrownPadding(effectiveTierLevel)} px-3.5 pb-3.5 relative z-10 flex items-center gap-3`}>
                    <VideoVipFrame
                      key={`svip_card_preview_${effectiveTierLevel}`}
                      src={user.avatarUrl}
                      name={customName || user.username}
                      svipLevel={effectiveTierLevel}
                      equippedFrame={`svip_frame_${effectiveTierLevel}`}
                      selectedFrameId={`svip_frame_${effectiveTierLevel}`}
                      frameEquipped={true}
                      size="sm"
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`font-display text-sm font-black truncate ${getNameColorClass(selectedColor, Math.max(1, effectiveTierLevel))}`}>
                          {customName || user.username}
                        </span>
                      </div>
                      <div className="text-[10px] text-amber-200/80 mt-0.5">
                        Royal Arch Card • Animated Frame • Room Entry FX • Lv.{user.userLevel}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <form onSubmit={handleSaveCustomStyle} className="space-y-2.5">
                <input
                  type="text"
                  maxLength={32}
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  disabled={user.svipLevel < 1}
                  placeholder="Enter custom SVIP display name..."
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white disabled:opacity-50"
                />

                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {SVIP_NAME_COLORS.map((color) => {
                    const active = selectedColor === color.id;
                    return (
                      <button
                        key={color.id}
                        type="button"
                        disabled={user.svipLevel < 1 && color.id !== 'default'}
                        onClick={() => setSelectedColor(color.id)}
                        className={`p-1.5 rounded-xl border text-center transition disabled:opacity-45 ${
                          active ? `${color.borderClass} bg-white/15 ring-1 ring-amber-300` : 'border-white/10 bg-black/30'
                        }`}
                        title={color.label}
                      >
                        <div className={`w-full h-3 rounded-full bg-gradient-to-r ${color.swatchClass} mb-1`} />
                        <div className="text-[9px] font-bold text-slate-200 truncate">{color.label.split(' ')[1] || color.label}</div>
                      </button>
                    );
                  })}
                </div>

                {user.svipLevel >= 1 ? (
                  <button
                    type="submit"
                    disabled={savingStyle}
                    className="w-full min-h-[44px] py-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black text-xs font-extrabold hover:brightness-110 transition disabled:opacity-50"
                  >
                    {savingStyle ? 'Saving...' : 'Apply Custom SVIP Name & Color'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenWallet}
                    className="w-full min-h-[44px] py-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-extrabold hover:brightness-110 transition"
                  >
                    Recharge $10 (40M Coins) → Complete 400K SVIP Points
                  </button>
                )}
              </form>
            </div>

            {/* SVIP Identity 6-Tile Grid */}
            <div className="flex items-center justify-center gap-3 pt-1">
              <span className="h-px flex-1 bg-white/15" />
              <span className="text-xs font-bold text-amber-200 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> SVIP Identity Perks
              </span>
              <span className="h-px flex-1 bg-white/15" />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-2.5 rounded-2xl bg-black/35 border border-white/10 flex flex-col items-center justify-center text-center gap-1">
                <div className="text-xl font-extrabold text-amber-300">🪙</div>
                <div className="text-[11px] font-bold text-white leading-tight">SVIP Coins</div>
                <div className="text-[9px] text-slate-400">+{activeTier.dailyBonus.toLocaleString()}/day</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-black/35 border border-white/10 flex flex-col items-center justify-center text-center gap-1">
                <div className="text-xl font-extrabold text-amber-300">🎨</div>
                <div className="text-[11px] font-bold text-white leading-tight">Colored Name</div>
                <div className="text-[9px] text-slate-400">Custom Gradient</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-black/35 border border-white/10 flex flex-col items-center justify-center text-center gap-1">
                <div className="text-xl font-extrabold text-amber-300">🖼️</div>
                <div className="text-[11px] font-bold text-white leading-tight">SVIP Frame</div>
                <div className="text-[9px] text-slate-400">Winged Gleam</div>
              </div>
              <button
                type="button"
                onClick={() => triggerEntryPreview(effectiveTierLevel)}
                className="p-2.5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 flex flex-col items-center justify-center text-center gap-1 transition"
              >
                <div className="text-xl font-extrabold text-amber-300">{tierEntryIcon}</div>
                <div className="text-[11px] font-bold text-white leading-tight truncate w-full">{tierEntryMeta.shortTitle}</div>
                <div className="text-[9px] text-amber-300 font-bold">Tap to Preview</div>
              </button>
              <div className="p-2.5 rounded-2xl bg-black/35 border border-white/10 flex flex-col items-center justify-center text-center gap-1">
                <div className="text-xl font-extrabold text-amber-300">🪪</div>
                <div className="text-[11px] font-bold text-white leading-tight">SVIP Card</div>
                <div className="text-[9px] text-slate-400">Royal Profile</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-black/35 border border-white/10 flex flex-col items-center justify-center text-center gap-1">
                <img
                  src={tierEmblem.url}
                  alt={tierEmblem.title}
                  className="w-7 h-7 object-contain drop-shadow"
                />
                <div className="text-[11px] font-bold text-white leading-tight">{activeTier.code}</div>
                <div className="text-[9px] text-slate-400 truncate w-full">{tierEmblem.title}</div>
              </div>
            </div>
          </div>

          {/* Bottom User SVIP Bar */}
          <div className="p-4 bg-black/55 border-t border-white/15 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <VideoVipFrame
                  src={user.avatarUrl}
                  name={user.username}
                  svipLevel={user.svipLevel}
                  vipLevel={user.vipLevel}
                  equippedFrame={user.equippedFrame}
                  selectedFrameId={user.selectedFrameId}
                  frameEquipped={user.frameEquipped}
                  size="xs"
                  showBadge={false}
                />
                <div>
                  <div className="font-bold text-white">
                    {user.svipLevel > 0 ? `SVIP ${Math.min(7, user.svipLevel)}` : 'Locked (0)'} •{' '}
                    <span className={user.svipLevel > 0 ? 'text-emerald-300' : 'text-amber-300'}>
                      {user.svipLevel > 0 ? 'Open' : '400K Pts to Open'}
                    </span>
                  </div>
                  <div className="text-[10px] text-amber-300">
                    Points: {user.svipPoints.toLocaleString()} / {activeTier.pointsRequired.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {user.svipLevel < activeTier.level && user.svipPoints >= activeTier.pointsRequired && (
                  <button
                    type="button"
                    onClick={() => handleUpgrade(activeTier.level)}
                    className="px-3 py-1.5 rounded-full bg-emerald-500/85 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold shadow"
                  >
                    Open Now
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 text-black text-xs font-extrabold shadow"
                >
                  Recharge
                </button>
              </div>
            </div>

            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-orange-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </>
      ) : topTab === 'entry' ? (
        /* Unified Room Entry Tab inside SVIP */
        <div className="p-4 space-y-4 flex-1">
          {/* Playback & Sound Controls */}
          <div className="p-4 rounded-3xl bg-black/45 border border-amber-400/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-black text-amber-200 flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-amber-300" />
                SVIP Room Entry &amp; Sound Settings
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-200 text-[10px] font-extrabold">
                SVIP 1–7
              </span>
            </div>

            {/* Show Other Users' SVIP Entries */}
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-white">Show Other Users&apos; SVIP Entries</div>
                <div className="text-[10px] text-slate-300">
                  Play SVIP 1–7 room arrival animations when members join live rooms
                </div>
              </div>
              <button
                type="button"
                disabled={savingEntrySettings}
                onClick={() => {
                  const next = !entryShowOthers;
                  setEntryShowOthers(next);
                  void persistEntrySettings({ entryShowOthers: next });
                }}
                className={`min-h-[40px] px-4 rounded-full text-xs font-black shrink-0 transition ${
                  entryShowOthers
                    ? 'bg-emerald-400 text-black'
                    : 'bg-white/10 text-slate-300 border border-white/15'
                }`}
              >
                {entryShowOthers ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Play SVIP Entry Sounds */}
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-white">Play SVIP Entry Sounds</div>
                <div className="text-[10px] text-slate-300">
                  Play tiger roar, engine rev, dragon roar &amp; royal entry audio effects
                </div>
              </div>
              <button
                type="button"
                disabled={savingEntrySettings}
                onClick={() => {
                  const next = !entryPlaySound;
                  setEntryPlaySound(next);
                  void persistEntrySettings({ entryPlaySound: next });
                }}
                className={`min-h-[40px] px-4 rounded-full text-xs font-black shrink-0 transition ${
                  entryPlaySound
                    ? 'bg-emerald-400 text-black'
                    : 'bg-white/10 text-slate-300 border border-white/15'
                }`}
              >
                {entryPlaySound ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Sound Volume Control */}
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-white">Sound Volume Control</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {Math.round(entrySoundVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={entrySoundVolume}
                onChange={(e) => setEntrySoundVolume(Number(e.target.value))}
                onPointerUp={() => void persistEntrySettings({ entrySoundVolume })}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <button
                type="button"
                disabled={savingEntrySettings}
                onClick={() => void persistEntrySettings({})}
                className="w-full min-h-[44px] py-2 rounded-2xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-xs font-extrabold transition"
              >
                {savingEntrySettings ? 'Saving Preferences...' : 'Save Preferences'}
              </button>
            </div>
          </div>

          {/* All 7 SVIP Room Entries Showcase */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <div className="text-xs font-black text-amber-200 flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-amber-300" />
                SVIP 1–7 Room Entries
              </div>
              <span className="text-[10px] text-slate-300">
                Your SVIP: {user.svipLevel >= 1 ? `SVIP ${Math.min(7, user.svipLevel)}` : 'Locked'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {VIP_ENTRY_DEFAULTS.map((meta) => {
                const cfg = getEntryConfigForLevel(meta.vipLevel);
                const unlocked = user.svipLevel >= meta.vipLevel;

                return (
                  <div
                    key={meta.vipLevel}
                    className={`p-3 rounded-2xl border flex items-center gap-3 transition ${
                      unlocked
                        ? 'bg-black/45 border-amber-400/45 shadow-lg'
                        : 'bg-black/30 border-white/10'
                    }`}
                  >
                    <div className="w-16 h-12 rounded-xl bg-gradient-to-br from-[#231047] to-[#0e061e] border border-dashed border-white/20 flex items-center justify-center overflow-hidden shrink-0">
                      {cfg.videoUrl ? (
                        <AutoTransparentVideo
                          src={cfg.videoUrl}
                          poster={cfg.imageUrl || undefined}
                          muted
                          loop
                          autoPlay
                          playsInline
                          maxProcessWidth={160}
                          className="w-full h-full object-contain"
                        />
                      ) : cfg.imageUrl ? (
                        <img
                          src={cfg.imageUrl}
                          alt={cfg.entryName}
                          className="w-full h-full object-contain drop-shadow"
                        />
                      ) : (
                        <span className="text-[9px] font-bold text-slate-400">Empty</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full bg-gradient-to-r ${meta.accentGradient} text-black text-[9px] font-black`}
                        >
                          SVIP {meta.vipLevel}
                        </span>
                        <span
                          className={`text-[9px] font-extrabold ${
                            !cfg.videoUrl && !cfg.imageUrl
                              ? 'text-slate-400'
                              : unlocked
                              ? 'text-emerald-300'
                              : 'text-slate-400'
                          }`}
                        >
                          {!cfg.videoUrl && !cfg.imageUrl ? 'Empty Slot' : unlocked ? 'Active' : 'Locked'}
                        </span>
                      </div>
                      <div className="text-xs font-extrabold text-white truncate mt-1">
                        {cfg.entryName}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {cfg.videoUrl || cfg.imageUrl ? cfg.subtitle : 'Upload from Admin Panel'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!cfg.videoUrl && !cfg.imageUrl}
                      onClick={() => triggerEntryPreview(meta.vipLevel)}
                      className="min-h-[44px] px-3 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-black text-[11px] font-black inline-flex items-center gap-1 shrink-0 shadow hover:brightness-110 transition"
                    >
                      <Play className="w-3.5 h-3.5 fill-black" />
                      Preview
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Daily Bonus Tab */
        <div className="p-5 space-y-4 flex-1">
          <div className="p-5 rounded-3xl bg-black/40 border border-amber-400/35 text-center space-y-3">
            <Crown className="w-12 h-12 text-amber-300 mx-auto" />
            <h2 className="font-display text-lg font-extrabold text-white">
              SVIP Daily Coins Bonus
            </h2>
            <p className="text-xs text-slate-300">
              Current Tier: <strong className="text-amber-300">{user.svipLevel > 0 ? `SVIP ${user.svipLevel}` : 'VIP+ (Locked)'}</strong>
            </p>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-200 font-extrabold text-base">
              <Coins className="w-5 h-5 text-amber-300" />
              +{(tiers.find((t) => t.level === user.svipLevel)?.dailyBonus || 3000).toLocaleString()} Coins / Day
            </div>
            <div>
              <button
                type="button"
                disabled={!canClaimBonus}
                onClick={handleClaimDaily}
                className="w-full py-3 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-extrabold text-sm disabled:opacity-45"
              >
                {canClaimBonus ? 'Claim Today’s SVIP Bonus' : 'Already Claimed Today'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-300">All Tier Daily Rewards</div>
            {tiers.map((t) => (
              <div
                key={t.code}
                className="p-3 rounded-2xl bg-black/35 border border-white/10 flex items-center justify-between text-xs"
              >
                <span className="font-bold text-white flex items-center gap-2">
                  <span>{t.mascot}</span> {t.title} ({t.pointsRequired.toLocaleString()} Pts)
                </span>
                <span className="text-amber-300 font-extrabold">+{t.dailyBonus.toLocaleString()} 🪙/day</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full-Screen SVIP Room Entry Live Preview */}
      <VipEntryOverlay
        entry={activePreviewEvent}
        vipCatalog={vipEntries}
        soundEnabled={entryPlaySound}
        userVolume={entrySoundVolume}
        onComplete={() => setActivePreviewEvent(null)}
      />
    </div>
  );
};
