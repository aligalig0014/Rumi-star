import React, { useEffect, useState } from 'react';
import { ChevronLeft, HelpCircle, X } from 'lucide-react';
import { api } from '../services/api';
import {
  CompactUser,
  EndedEventPayload,
  TopRoomRanking,
  UserProfile,
} from '../types';
import { CoverImage, UserAvatar } from './MediaFallback';

interface RankingsScreenProps {
  currentUser: UserProfile;
  onUpdateUser?: (u: UserProfile) => void;
  onBack: () => void;
  onSelectUser: (userId: string) => void;
  onEnterRoom: (roomId: string, meta?: { title?: string; coverUrl?: string }) => void;
  onTriggerEventFinale?: (payload: EndedEventPayload) => void;
}

type RankCategory = 'honor' | 'charm' | 'room';
type RankPeriod = 'daily' | 'weekly' | 'monthly';

interface UnifiedRankItem {
  id: string;
  title: string;
  avatarUrl: string;
  svipLevel: number;
  userLevel: number;
  score: number;
  isRoom: boolean;
  coverUrl?: string;
}

function formatScoreCompact(val: number): string {
  const n = Math.max(0, Number(val || 0));
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(2).replace(/\.?0+$/, '')}K`;
  return n.toLocaleString();
}

const CoinBadgeIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
    <defs>
      <radialGradient id="rkCoinGrad" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#fff7b2" />
        <stop offset="50%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#b45309" />
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="10.5" fill="url(#rkCoinGrad)" stroke="#fef08a" strokeWidth="1.4" />
    <circle cx="12" cy="12" r="7.5" fill="none" stroke="#92400e" strokeWidth="0.9" strokeOpacity="0.55" />
    <path d="M12 6.8l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fffbeb" fillOpacity="0.9" />
  </svg>
);

const DiamondBadgeIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
    <defs>
      <linearGradient id="rkDiamondGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#bae6fd" />
        <stop offset="48%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
    </defs>
    <polygon points="5,4 19,4 22,9.5 12,21 2,9.5" fill="url(#rkDiamondGrad)" stroke="#e0f2fe" strokeWidth="1.1" />
    <polygon points="5,4 12,9.5 19,4" fill="#e0f2fe" fillOpacity="0.55" />
    <polygon points="8.5,9.5 15.5,9.5 12,21" fill="#0369a1" fillOpacity="0.35" />
  </svg>
);

const SvipMiniPill: React.FC<{ level: number }> = ({ level }) => {
  if (!level || level <= 0) return null;
  const styles =
    level >= 6
      ? 'from-amber-400 via-yellow-300 to-emerald-500 text-slate-950 border-yellow-100'
      : level >= 4
      ? 'from-amber-500 via-orange-500 to-red-700 text-amber-50 border-amber-200'
      : level >= 2
      ? 'from-sky-400 via-blue-500 to-indigo-700 text-white border-sky-200'
      : 'from-rose-400 via-amber-700 to-stone-800 text-amber-50 border-amber-200/80';
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-md bg-gradient-to-r ${styles} border text-[9px] font-black tracking-tight shadow-sm whitespace-nowrap shrink-0`}
    >
      SVIP {level}
    </span>
  );
};

const LevelMiniPill: React.FC<{ level: number }> = ({ level }) => {
  const lv = Math.max(1, Number(level || 1));
  const bg =
    lv >= 60
      ? 'from-emerald-500 to-teal-700 border-emerald-200/80'
      : lv >= 45
      ? 'from-amber-600 to-orange-800 border-amber-200/80'
      : lv >= 30
      ? 'from-violet-600 to-purple-800 border-purple-200/80'
      : 'from-sky-500 to-cyan-700 border-sky-200/80';
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full bg-gradient-to-r ${bg} border text-white text-[9px] font-extrabold tracking-tight shadow-sm whitespace-nowrap shrink-0`}
    >
      <span>★</span>
      <span>Lv.{lv}</span>
    </span>
  );
};

/** Ornate TOP 1 / 2 / 3 Crest Frame matching Honor (Gold/Red), Charm (Purple/Gold), Room (Sapphire Square Crest) */
const PodiumCrestAvatar: React.FC<{
  rank: 1 | 2 | 3;
  category: RankCategory;
  src: string;
  name: string;
}> = ({ rank, category, src, name }) => {
  const isRoom = category === 'room';
  const isTop1 = rank === 1;

  // Frame colors by rank & category
  const ringBorder =
    rank === 1
      ? category === 'honor'
        ? 'border-[#fbbf24] shadow-[0_0_26px_rgba(251,191,36,0.75)]'
        : category === 'charm'
        ? 'border-[#e879f9] shadow-[0_0_26px_rgba(192,132,252,0.78)]'
        : 'border-[#fbbf24] shadow-[0_0_28px_rgba(59,130,246,0.8)]'
      : rank === 2
      ? 'border-[#cbd5e1] shadow-[0_0_18px_rgba(148,163,184,0.65)]'
      : 'border-[#d97706] shadow-[0_0_18px_rgba(217,119,6,0.65)]';

  const plaqueBg =
    rank === 1
      ? category === 'honor'
        ? 'from-[#dc2626] via-[#b91c1c] to-[#7f1d1d] border-[#fde047] text-[#fef08a]'
        : category === 'charm'
        ? 'from-[#9333ea] via-[#6b21a8] to-[#3b0764] border-[#fde047] text-[#fef08a]'
        : 'from-[#2563eb] via-[#1d4ed8] to-[#1e3a8a] border-[#fde047] text-[#fef08a]'
      : rank === 2
      ? 'from-[#2563eb] via-[#1d4ed8] to-[#1e40af] border-[#e2e8f0] text-white'
      : 'from-[#92400e] via-[#78350f] to-[#451a03] border-[#fcd34d] text-[#fef3c7]';

  const wingPrimary =
    rank === 1
      ? category === 'charm'
        ? '#c084fc'
        : '#fbbf24'
      : rank === 2
      ? '#cbd5e1'
      : '#f59e0b';

  const wingAccent =
    rank === 1
      ? category === 'honor'
        ? '#dc2626'
        : category === 'charm'
        ? '#9333ea'
        : '#2563eb'
      : rank === 2
      ? '#2563eb'
      : '#92400e';

  const sizeOuter = isTop1 ? 'w-[126px] h-[126px]' : 'w-[96px] h-[96px]';
  const sizeAvatar = isTop1
    ? isRoom
      ? 'w-[78px] h-[78px] rounded-[16px]'
      : 'w-[80px] h-[80px] rounded-full'
    : isRoom
    ? 'w-[60px] h-[60px] rounded-[12px]'
    : 'w-[62px] h-[62px] rounded-full';

  return (
    <div className={`relative ${sizeOuter} mx-auto flex items-center justify-center select-none`}>
      {/* Decorative Laurel / Royal Wings SVG behind avatar */}
      <svg
        viewBox="0 0 140 140"
        className="pointer-events-none absolute inset-0 w-full h-full drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)]"
        aria-hidden="true"
      >
        {/* Left & Right Laurel Wings */}
        <path
          d="M32 104 C12 88, 10 58, 28 36 C24 54, 28 74, 42 92 Z"
          fill={wingPrimary}
          fillOpacity="0.92"
        />
        <path
          d="M24 96 C6 82, 8 56, 22 42 C18 58, 20 74, 34 90 Z"
          fill={wingAccent}
          fillOpacity="0.88"
        />
        <path
          d="M108 104 C128 88, 130 58, 112 36 C116 54, 112 74, 98 92 Z"
          fill={wingPrimary}
          fillOpacity="0.92"
        />
        <path
          d="M116 96 C134 82, 132 56, 118 42 C122 58, 120 74, 106 90 Z"
          fill={wingAccent}
          fillOpacity="0.88"
        />

        {/* Top Crown */}
        <path
          d="M46 28 L52 12 L63 22 L70 7 L77 22 L88 12 L94 28 Z"
          fill={rank === 2 ? '#e2e8f0' : '#fbbf24'}
          stroke={rank === 2 ? '#94a3b8' : '#fef08a'}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Crown Gem */}
        <polygon
          points="70,13 74,19 70,25 66,19"
          fill={
            rank === 1
              ? category === 'honor'
                ? '#ef4444'
                : category === 'charm'
                ? '#a855f7'
                : '#38bdf8'
              : rank === 2
              ? '#3b82f6'
              : '#f59e0b'
          }
          stroke="#ffffff"
          strokeWidth="0.9"
        />
      </svg>

      {/* Avatar / Room Cover Core */}
      <div
        className={`relative z-10 ${sizeAvatar} overflow-hidden border-[3px] ${ringBorder} bg-slate-900`}
      >
        {isRoom ? (
          <CoverImage src={src} alt={name} title={name} className="w-full h-full object-cover" />
        ) : (
          <UserAvatar src={src} name={name} className="w-full h-full object-cover" />
        )}
      </div>

      {/* Bottom Ribbon Plaque: TOP 1 / TOP 2 / TOP 3 */}
      <div
        className={`absolute bottom-1.5 left-1/2 -translate-x-1/2 z-20 px-3 py-[2px] rounded-full bg-gradient-to-b ${plaqueBg} border text-[10px] font-display font-black tracking-wider shadow-[0_4px_10px_rgba(0,0,0,0.75)] whitespace-nowrap`}
      >
        TOP {rank}
      </div>
    </div>
  );
};

export const RankingsScreen: React.FC<RankingsScreenProps> = ({
  currentUser,
  onBack,
  onSelectUser,
  onEnterRoom,
}) => {
  const [category, setCategory] = useState<RankCategory>('honor');
  const [period, setPeriod] = useState<RankPeriod>('monthly');
  const [topGifters, setTopGifters] = useState<CompactUser[]>([]);
  const [topPopularity, setTopPopularity] = useState<CompactUser[]>([]);
  const [topRooms, setTopRooms] = useState<TopRoomRanking[]>([]);
  const [myScores, setMyScores] = useState<{ honor: number; charm: number; room: number }>({
    honor: 0,
    charm: 0,
    room: 0,
  });
  const [loading, setLoading] = useState(true);
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .getRankings(period)
      .then((res) => {
        if (!alive) return;
        setTopGifters(res.topGifters || []);
        setTopPopularity(res.topPopularity || []);
        setTopRooms(res.topRooms || []);
        if (res.myScores) setMyScores(res.myScores);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [period]);

  // Unified items for the active category
  const items: UnifiedRankItem[] =
    category === 'honor'
      ? topGifters.map((u) => ({
          id: u.id,
          title: u.username || 'User',
          avatarUrl: u.avatar_url || '',
          svipLevel: Number(u.svip_level || 0),
          userLevel: Number(u.user_level || 1),
          score: Number(u.total_gifted || 0),
          isRoom: false,
        }))
      : category === 'charm'
      ? topPopularity.map((u) => ({
          id: u.id,
          title: u.username || 'User',
          avatarUrl: u.avatar_url || '',
          svipLevel: Number(u.svip_level || 0),
          userLevel: Number(u.user_level || 1),
          score: Number(u.popularity || 0),
          isRoom: false,
        }))
      : topRooms.map((r) => ({
          id: r.id,
          title: r.title || 'Voice Room',
          avatarUrl: r.cover_url || r.owner_avatar || '',
          coverUrl: r.cover_url || '',
          svipLevel: Number(r.owner_svip || 0),
          userLevel: Number(r.owner_level || 1),
          score: Number(r.total_heat || 0),
          isRoom: true,
        }));

  const top1 = items[0] || null;
  const top2 = items[1] || null;
  const top3 = items[2] || null;
  const restItems = items.slice(3);

  const myIndex =
    category === 'room'
      ? -1
      : items.findIndex((item) => item.id === currentUser.id);
  const myRankLabel = myIndex >= 0 ? String(myIndex + 1) : '100+';
  const myScoreValue =
    category === 'honor'
      ? myScores.honor
      : category === 'charm'
      ? myScores.charm || currentUser.popularity || 0
      : myScores.room;

  const handleOpenItem = (item: UnifiedRankItem) => {
    if (item.isRoom) {
      onEnterRoom(item.id, { title: item.title, coverUrl: item.coverUrl });
    } else {
      onSelectUser(item.id);
    }
  };

  // Theme palettes matching the 3 luxury reference screenshots
  const stageBg =
    category === 'honor'
      ? 'radial-gradient(ellipse 85% 42% at 50% 24%, rgba(217,119,6,0.42) 0%, rgba(78,42,7,0.55) 45%, #0d0804 100%)'
      : category === 'charm'
      ? 'radial-gradient(ellipse 85% 42% at 50% 24%, rgba(168,85,247,0.44) 0%, rgba(59,7,100,0.62) 45%, #0d0417 100%)'
      : 'radial-gradient(ellipse 85% 42% at 50% 24%, rgba(37,99,235,0.46) 0%, rgba(15,39,94,0.65) 45%, #040b1a 100%)';

  const pedestalGlow =
    category === 'honor'
      ? 'radial-gradient(ellipse at center, rgba(251,191,36,0.55) 0%, rgba(180,83,9,0.28) 52%, transparent 75%)'
      : category === 'charm'
      ? 'radial-gradient(ellipse at center, rgba(192,132,252,0.58) 0%, rgba(126,34,206,0.28) 52%, transparent 75%)'
      : 'radial-gradient(ellipse at center, rgba(56,189,248,0.58) 0%, rgba(29,78,216,0.3) 52%, transparent 75%)';

  const pedestalRingBorder =
    category === 'honor'
      ? 'border-amber-300/60'
      : category === 'charm'
      ? 'border-purple-300/60'
      : 'border-sky-300/60';

  const footerBarBg =
    category === 'honor'
      ? 'linear-gradient(95deg, #4b3511 0%, #8b6220 48%, #5b3e11 100%)'
      : category === 'charm'
      ? 'linear-gradient(95deg, #3c0e5e 0%, #6d1b9e 48%, #47116e 100%)'
      : 'linear-gradient(95deg, #0b2459 0%, #174194 48%, #0d2b6b 100%)';

  const renderScoreIcon = (sizeClass = 'w-4 h-4') =>
    category === 'charm' ? (
      <DiamondBadgeIcon className={sizeClass} />
    ) : (
      <CoinBadgeIcon className={sizeClass} />
    );

  return (
    <div
      className="relative -mx-3 sm:-mx-4 -mt-3 min-h-[calc(100dvh-56px)] text-white pb-24 overflow-x-hidden"
      style={{ background: stageBg }}
    >
      {/* Top Stage Header: <  Ranking  ? */}
      <header className="relative z-10 px-4 pt-3.5 pb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white transition"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h1 className="font-display text-lg font-extrabold tracking-wide text-white drop-shadow">
          Ranking
        </h1>
        <button
          type="button"
          onClick={() => setRulesOpen(true)}
          aria-label="Ranking Rules"
          className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white/90 transition"
        >
          <HelpCircle className="w-5 h-5" />
        </button>
      </header>

      {/* Main 3-Tab Segmented Bar: Honor | Charm | Room */}
      <div className="relative z-10 px-4 pt-1">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-white/[0.11] border border-white/15 backdrop-blur-md shadow-inner">
          {(
            [
              { id: 'honor', label: 'Honor' },
              { id: 'charm', label: 'Charm' },
              { id: 'room', label: 'Room' },
            ] as const
          ).map((t) => {
            const active = category === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setCategory(t.id)}
                className={`py-2 rounded-xl text-sm font-display transition ${
                  active
                    ? 'bg-gradient-to-b from-[#fff3b5] via-[#f2ca5c] to-[#d99d29] text-[#2c1903] font-black border border-yellow-100/90 shadow-[0_2px_12px_rgba(251,191,36,0.45)]'
                    : 'text-white/80 hover:text-white font-bold'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-Tabs: Daily | Weekly | Monthly */}
      <div className="relative z-10 px-6 pt-3 pb-1 grid grid-cols-3 text-center">
        {(
          [
            { id: 'daily', label: 'Daily' },
            { id: 'weekly', label: 'Weekly' },
            { id: 'monthly', label: 'Monthly' },
          ] as const
        ).map((p) => {
          const active = period === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className="flex flex-col items-center gap-1 py-1 transition"
            >
              <span
                className={`text-sm tracking-wide ${
                  active ? 'text-[#f7d87c] font-extrabold' : 'text-white/75 font-semibold'
                }`}
              >
                {p.label}
              </span>
              <span
                className={`h-[2.5px] w-4 rounded-full transition-opacity ${
                  active ? 'bg-[#f7d87c] opacity-100' : 'opacity-0'
                }`}
              />
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="px-4 pt-8 space-y-4">
          <div className="w-32 h-32 mx-auto rounded-full bg-white/10 animate-pulse" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-44 rounded-2xl bg-white/10 animate-pulse" />
            <div className="h-44 rounded-2xl bg-white/10 animate-pulse" />
          </div>
          <div className="h-36 rounded-2xl bg-white/10 animate-pulse" />
        </div>
      ) : items.length === 0 ? (
        <div className="px-6 py-16 text-center text-sm text-white/70 font-semibold">
          No rankings recorded for this period yet. Send gifts in a live room to claim TOP 1!
        </div>
      ) : (
        <div className="relative z-10 px-3.5 pt-2 space-y-4">
          {/* TOP 1 CENTER SPOTLIGHT PEDESTAL */}
          {top1 && (
            <button
              type="button"
              onClick={() => handleOpenItem(top1)}
              className="relative w-full pt-1 pb-2 flex flex-col items-center text-center group"
            >
              {/* Glowing Stage Concentric Pedestal Disc */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[74px] left-1/2 -translate-x-1/2 w-[88%] max-w-[340px] h-[64px] rounded-[100%]"
                style={{ background: pedestalGlow }}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-[84px] left-1/2 -translate-x-1/2 w-[78%] max-w-[300px] h-[44px] rounded-[100%] border-2 ${pedestalRingBorder} opacity-75`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-[92px] left-1/2 -translate-x-1/2 w-[56%] max-w-[210px] h-[26px] rounded-[100%] border ${pedestalRingBorder} opacity-55`}
              />

              <div className="relative z-10 group-hover:scale-[1.03] transition-transform">
                <PodiumCrestAvatar
                  rank={1}
                  category={category}
                  src={top1.avatarUrl}
                  name={top1.title}
                />
              </div>

              <div className="relative z-10 mt-1.5 max-w-[240px] truncate text-base font-display font-black text-[#fff3cf] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                {top1.title}
              </div>

              <div className="relative z-10 mt-1 flex items-center justify-center gap-1.5">
                <SvipMiniPill level={top1.svipLevel} />
                <LevelMiniPill level={top1.userLevel} />
              </div>

              <div className="relative z-10 mt-1.5 inline-flex items-center gap-1.5 text-sm font-black text-white tabular-nums drop-shadow">
                {renderScoreIcon('w-4 h-4')}
                <span>{formatScoreCompact(top1.score)}</span>
              </div>
            </button>
          )}

          {/* TOP 2 & TOP 3 SIDE-BY-SIDE LUXURY CARDS */}
          {(top2 || top3) && (
            <div className="grid grid-cols-2 gap-3 pt-4">
              {/* TOP 2 — Silver / Slate-Blue Winged Card */}
              {top2 ? (
                <button
                  type="button"
                  onClick={() => handleOpenItem(top2)}
                  className="relative pt-12 pb-3.5 px-2.5 rounded-2xl border border-sky-200/35 text-center flex flex-col items-center shadow-[0_12px_28px_rgba(0,0,0,0.6)] hover:brightness-110 transition"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(64,87,132,0.88) 0%, rgba(30,44,74,0.94) 55%, rgba(16,25,45,0.96) 100%)',
                  }}
                >
                  <div className="absolute -top-11 left-1/2 -translate-x-1/2">
                    <PodiumCrestAvatar
                      rank={2}
                      category={category}
                      src={top2.avatarUrl}
                      name={top2.title}
                    />
                  </div>
                  <div className="mt-2 w-full truncate text-sm font-extrabold text-[#fef0c7]">
                    {top2.title}
                  </div>
                  <div className="mt-1.5 flex items-center justify-center gap-1 flex-wrap">
                    <SvipMiniPill level={top2.svipLevel} />
                    <LevelMiniPill level={top2.userLevel} />
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1 text-sm font-black text-white tabular-nums">
                    {renderScoreIcon('w-4 h-4')}
                    <span>{formatScoreCompact(top2.score)}</span>
                  </div>
                </button>
              ) : (
                <div />
              )}

              {/* TOP 3 — Warm Bronze / Gold Laurel Card */}
              {top3 ? (
                <button
                  type="button"
                  onClick={() => handleOpenItem(top3)}
                  className="relative pt-12 pb-3.5 px-2.5 rounded-2xl border border-amber-300/35 text-center flex flex-col items-center shadow-[0_12px_28px_rgba(0,0,0,0.6)] hover:brightness-110 transition"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(66,48,31,0.88) 0%, rgba(37,27,18,0.94) 55%, rgba(20,15,10,0.96) 100%)',
                  }}
                >
                  <div className="absolute -top-11 left-1/2 -translate-x-1/2">
                    <PodiumCrestAvatar
                      rank={3}
                      category={category}
                      src={top3.avatarUrl}
                      name={top3.title}
                    />
                  </div>
                  <div className="mt-2 w-full truncate text-sm font-extrabold text-[#fef0c7]">
                    {top3.title}
                  </div>
                  <div className="mt-1.5 flex items-center justify-center gap-1 flex-wrap">
                    <SvipMiniPill level={top3.svipLevel} />
                    <LevelMiniPill level={top3.userLevel} />
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1 text-sm font-black text-white tabular-nums">
                    {renderScoreIcon('w-4 h-4')}
                    <span>{formatScoreCompact(top3.score)}</span>
                  </div>
                </button>
              ) : (
                <div />
              )}
            </div>
          )}

          {/* RANK 4+ ORNATE DARK-GOLD FILIGREE CONTAINER */}
          {restItems.length > 0 && (
            <div className="relative rounded-2xl bg-[#0c0908]/95 border border-amber-400/35 overflow-hidden shadow-[0_12px_32px_rgba(0,0,0,0.75)]">
              {/* Top-left & Top-right Filigree Gold Corner Accents */}
              <svg
                viewBox="0 0 60 60"
                className="pointer-events-none absolute top-0 left-0 w-10 h-10 text-amber-300/55"
                aria-hidden="true"
              >
                <path
                  d="M2 38 C2 16, 16 2, 38 2 M6 26 C8 14, 14 8, 26 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
              </svg>
              <svg
                viewBox="0 0 60 60"
                className="pointer-events-none absolute top-0 right-0 w-10 h-10 text-amber-300/55 -scale-x-100"
                aria-hidden="true"
              >
                <path
                  d="M2 38 C2 16, 16 2, 38 2 M6 26 C8 14, 14 8, 26 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
              </svg>

              <div className="divide-y divide-white/[0.06] px-3 py-1.5">
                {restItems.map((item, idx) => {
                  const rankNum = idx + 4;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleOpenItem(item)}
                      className="w-full py-3 px-1 flex items-center gap-3 text-left hover:bg-white/[0.04] rounded-xl transition"
                    >
                      <span className="w-6 text-center text-sm font-display font-bold text-[#f4d786] tabular-nums shrink-0">
                        {rankNum}
                      </span>

                      <div
                        className={`w-12 h-12 shrink-0 overflow-hidden border border-amber-300/35 bg-slate-900 ${
                          item.isRoom ? 'rounded-xl' : 'rounded-full'
                        }`}
                      >
                        {item.isRoom ? (
                          <CoverImage
                            src={item.avatarUrl}
                            alt={item.title}
                            title={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <UserAvatar
                            src={item.avatarUrl}
                            name={item.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-extrabold text-[#fef0c7] truncate">
                          {item.title}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          <SvipMiniPill level={item.svipLevel} />
                          <LevelMiniPill level={item.userLevel} />
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1.5 text-sm font-black text-[#fff3cf] tabular-nums shrink-0">
                        <span>{formatScoreCompact(item.score)}</span>
                        {renderScoreIcon('w-4 h-4')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* STICKY BOTTOM "MY RANK" BAR (Theme-matched to Honor Gold / Charm Purple / Room Blue) */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 max-w-lg mx-auto border-t border-amber-300/45 px-4 py-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] shadow-[0_-10px_28px_rgba(0,0,0,0.75)]"
        style={{ background: footerBarBg }}
      >
        <div className="flex items-center gap-3">
          <span className="min-w-[34px] text-center text-sm font-display font-extrabold text-amber-100 tabular-nums shrink-0">
            {myRankLabel}
          </span>

          <div
            className={`w-11 h-11 shrink-0 overflow-hidden border-2 border-amber-200/75 bg-slate-900 ${
              category === 'room' ? 'rounded-xl' : 'rounded-full'
            }`}
          >
            <UserAvatar
              src={currentUser.avatarUrl}
              name={currentUser.username}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold text-[#fff4ce] truncate">
              {currentUser.username}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <SvipMiniPill level={Number(currentUser.svipLevel || 0)} />
              <LevelMiniPill level={Number(currentUser.userLevel || 1)} />
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-sm font-black text-white tabular-nums shrink-0">
            <span>{formatScoreCompact(myScoreValue)}</span>
            {renderScoreIcon('w-4 h-4')}
          </div>
        </div>
      </div>

      {/* Ranking Rules Popover Modal */}
      {rulesOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#180d29] border border-amber-400/45 p-5 space-y-3 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-black text-amber-300">Ranking Rules</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs text-slate-200 leading-relaxed">
              <p>
                <strong className="text-amber-300">Honor:</strong> Ranked by total gift coins sent by users in live voice rooms.
              </p>
              <p>
                <strong className="text-purple-300">Charm:</strong> Ranked by popularity &amp; gift diamonds received from other users.
              </p>
              <p>
                <strong className="text-sky-300">Room:</strong> Ranked by total gifting activity inside each live voice room.
              </p>
              <p className="text-slate-400">
                Switch between Daily, Weekly, and Monthly tabs to view real-time leaderboards.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
