import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, HelpCircle, Heart, Crown, Gift, Sparkles, X, Users } from 'lucide-react';
import { api } from '../services/api';
import { CpStarCoupleEntry, CpStarRankingResponse, UserProfile } from '../types';
import { UserAvatar } from './MediaFallback';
import { CpHeartLevelBadge } from './CpHeartLevelBadge';

interface CpStarRankingScreenProps {
  currentUser: UserProfile;
  onBack: () => void;
  onSelectUser: (userId: string) => void;
  onOpenMyCpSpace: () => void;
}

type CpStarTab = 'ranking' | 'ranking_reward' | 'weekly_reward';

function formatScore(n: number): string {
  const num = Math.max(0, Math.round(Number(n) || 0));
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  return num.toLocaleString();
}

const HeartbeatCoupleDivider: React.FC<{ level?: number; compact?: boolean }> = ({
  level,
  compact = false,
}) => (
  <div className="flex items-center justify-center gap-0.5 shrink-0">
    <svg
      viewBox="0 0 36 18"
      className={compact ? 'w-5 h-3 text-pink-200/90' : 'w-7 h-3.5 text-pink-200/95'}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M1 9H9L12 3L16 15L20 2L24 12L27 9H35"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
    {level ? (
      <CpHeartLevelBadge level={level} size={compact ? 'xs' : 'sm'} />
    ) : (
      <div className="flex items-center -space-x-1">
        <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400 drop-shadow" />
        <Heart className="w-3 h-3 text-pink-300 fill-pink-300 drop-shadow" />
      </div>
    )}
    <svg
      viewBox="0 0 36 18"
      className={`${compact ? 'w-5 h-3' : 'w-7 h-3.5'} text-pink-200/90 -scale-x-100`}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M1 9H9L12 3L16 15L20 2L24 12L27 9H35"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </div>
);

/** Floating pink-striped hot-air balloon holding TOP 2-5 couples on the hero stage */
const CpBalloonSlot: React.FC<{
  rank: number;
  couple?: CpStarCoupleEntry;
  onSelectUser: (uid: string) => void;
  className?: string;
}> = ({ rank, couple, onSelectUser, className = '' }) => {
  return (
    <div
      className={`flex flex-col items-center select-none transition-transform duration-300 hover:scale-105 ${className}`}
    >
      {/* Striped pink-and-cream balloon canopy */}
      <div className="relative w-[78px] h-[68px] sm:w-[92px] sm:h-[78px] flex items-center justify-center">
        <svg viewBox="0 0 110 96" className="w-full h-full drop-shadow-[0_6px_12px_rgba(190,45,105,0.32)]" aria-hidden="true">
          <defs>
            <linearGradient id={`balBg_${rank}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fff8fb" />
              <stop offset="55%" stopColor="#ffd7e8" />
              <stop offset="100%" stopColor="#f472b6" />
            </linearGradient>
            <linearGradient id={`balGold_${rank}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="50%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          {/* Main balloon teardrop */}
          <path
            d="M55 6C24 6 8 27 12 52C15 70 33 82 43 90H67C77 82 95 70 98 52C102 27 86 6 55 6Z"
            fill={`url(#balBg_${rank})`}
            stroke="#fff1f5"
            strokeWidth="2"
          />
          {/* Stripes */}
          <path d="M35 10C22 28 24 60 45 90" fill="none" stroke="#f9a8d4" strokeWidth="7" opacity="0.65" />
          <path d="M75 10C88 28 86 60 65 90" fill="none" stroke="#f9a8d4" strokeWidth="7" opacity="0.65" />
          <path d="M55 6V90" stroke="#fce7f3" strokeWidth="8" opacity="0.7" />
          {/* Gold collar rim */}
          <rect x="40" y="85" width="30" height="6" rx="3" fill={`url(#balGold_${rank})`} />
        </svg>

        {/* Ranked Pink Heart Emblem in center of balloon */}
        <div className="absolute inset-0 flex items-center justify-center pb-1">
          <div className="relative w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center">
            <Heart className="w-8 h-8 sm:w-9 sm:h-9 text-[#ff4d8d] fill-[#ff4d8d] stroke-amber-200 stroke-[1.8] drop-shadow" />
            <span className="absolute inset-0 flex items-center justify-center text-xs sm:text-sm font-black text-white pb-0.5 drop-shadow tabular-nums">
              {rank}
            </span>
          </div>
        </div>
      </div>

      {/* Golden strings */}
      <div className="w-8 h-2.5 flex justify-between px-1.5 -mt-0.5">
        <span className="w-[1.5px] h-full bg-amber-300/90 rotate-12" />
        <span className="w-[1.5px] h-full bg-amber-300/90 -rotate-12" />
      </div>

      {/* Ornate Basket holding Couple Avatars */}
      <div className="relative px-2 py-1 rounded-2xl bg-gradient-to-b from-[#ff94bd] via-[#eb4888] to-[#b81d5e] border border-amber-200/90 shadow-[0_6px_14px_rgba(157,23,77,0.45)] flex items-center justify-center -space-x-1.5">
        {couple ? (
          <>
            <button
              type="button"
              onClick={() => onSelectUser(couple.userA.id)}
              title={couple.userA.username}
              className="rounded-full ring-2 ring-amber-200 overflow-hidden shrink-0"
            >
              <UserAvatar src={couple.userA.avatarUrl} name={couple.userA.username} className="w-7 h-7 sm:w-8 sm:h-8" />
            </button>
            <button
              type="button"
              onClick={() => onSelectUser(couple.userB.id)}
              title={couple.userB.username}
              className="rounded-full ring-2 ring-amber-200 overflow-hidden shrink-0"
            >
              <UserAvatar src={couple.userB.avatarUrl} name={couple.userB.username} className="w-7 h-7 sm:w-8 sm:h-8" />
            </button>
          </>
        ) : (
          <div className="flex items-center gap-1 px-1 py-1 text-[9px] font-extrabold text-pink-100">
            <span>TOP {rank}</span>
          </div>
        )}
      </div>
      {couple && (
        <div className="mt-0.5 px-1.5 py-0.5 rounded-full bg-black/35 backdrop-blur-sm text-[8.5px] font-bold text-white truncate max-w-[92px] text-center">
          {couple.userA.username} &amp; {couple.userB.username}
        </div>
      )}
    </div>
  );
};

/** Winged Rank Emblem for TOP 1 / 2 / 3 in This Week Ranking */
const WingedRankBadge: React.FC<{ rank: number }> = ({ rank }) => {
  if (rank > 3) {
    return (
      <div className="w-11 shrink-0 text-center font-display font-black text-xs sm:text-sm text-white/95 drop-shadow tabular-nums">
        TOP{rank}
      </div>
    );
  }
  const palette =
    rank === 1
      ? { wing: '#fde047', heart: '#f59e0b', stroke: '#fffbeb', text: 'text-amber-950' }
      : rank === 2
      ? { wing: '#7dd3fc', heart: '#0ea5e9', stroke: '#e0f2fe', text: 'text-white' }
      : { wing: '#fdba74', heart: '#ea580c', stroke: '#ffedd5', text: 'text-white' };
  return (
    <div className="relative w-12 h-11 shrink-0 flex flex-col items-center justify-center">
      <svg viewBox="0 0 64 46" className="w-12 h-9 drop-shadow-[0_2px_6px_rgba(0,0,0,0.4)]" aria-hidden="true">
        {/* Left & Right Wings */}
        <path
          d="M28 24C18 18 10 10 4 12C9 18 12 22 6 24C12 27 16 28 11 32C18 33 24 30 29 27Z"
          fill={palette.wing}
          stroke={palette.stroke}
          strokeWidth="1"
        />
        <path
          d="M36 24C46 18 54 10 60 12C55 18 52 22 58 24C52 27 48 28 53 32C46 33 40 30 35 27Z"
          fill={palette.wing}
          stroke={palette.stroke}
          strokeWidth="1"
        />
        {/* Crown */}
        <path d="M25 13L27 7L32 10L37 7L39 13Z" fill="#fef08a" stroke="#b45309" strokeWidth="1" />
        {/* Center Gem Heart */}
        <path
          d="M32 39C23 32 19 26 21 20C23 15 29 15 32 19C35 15 41 15 43 20C45 26 41 32 32 39Z"
          fill={palette.heart}
          stroke={palette.stroke}
          strokeWidth="1.6"
        />
      </svg>
      <span
        className={`absolute top-[18px] text-[10px] font-black leading-none tabular-nums ${palette.text}`}
      >
        {rank}
      </span>
      <span className="-mt-1 text-[8px] font-black tracking-wide text-amber-100 drop-shadow">
        TOP{rank}
      </span>
    </div>
  );
};

export const CpStarRankingScreen: React.FC<CpStarRankingScreenProps> = ({
  currentUser,
  onBack,
  onSelectUser,
  onOpenMyCpSpace,
}) => {
  const [data, setData] = useState<CpStarRankingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<CpStarTab>('ranking');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [myRewardOpen, setMyRewardOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let mounted = true;
    api
      .getCpStarRanking()
      .then((res) => {
        if (mounted) setData(res);
      })
      .catch(() => {
        // ignore transient error
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const countdown = useMemo(() => {
    const target = data?.nextResetAt || nowMs + 2 * 86400 * 1000 + 2 * 3600 * 1000 + 34 * 60 * 1000;
    const diffSec = Math.max(0, Math.floor((target - nowMs) / 1000));
    const days = Math.floor(diffSec / 86400);
    const hours = Math.floor((diffSec % 86400) / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    const secs = diffSec % 60;
    const pad = (v: number) => String(v).padStart(2, '0');
    return {
      days: pad(days),
      hours: pad(hours),
      mins: pad(mins),
      secs: pad(secs),
    };
  }, [data?.nextResetAt, nowMs]);

  const thisWeek = data?.thisWeek || [];
  const lastWeek = data?.lastWeek || [];
  const top1 = thisWeek[0];
  const top2 = thisWeek[1];
  const top3 = thisWeek[2];
  const top4 = thisWeek[3];
  const top5 = thisWeek[4];

  const lastTop1 = lastWeek[0];
  const lastTop2 = lastWeek[1];
  const lastTop3 = lastWeek[2];

  return (
    <div className="relative min-h-[90vh] rounded-3xl overflow-hidden bg-gradient-to-b from-[#f9b5cf] via-[#e48eb7] to-[#b5669a] text-white shadow-2xl border border-pink-200/70 pb-24">
      {/* Dreamy Pink Sky, Palace Silhouettes & Angel Wings Hero Backdrop */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[470px] overflow-hidden" aria-hidden="true">
        <div className="absolute inset-0 bg-gradient-to-b from-[#fdd5e6] via-[#f6a7c8] to-transparent" />
        {/* Soft palace & cloud SVG */}
        <svg viewBox="0 0 600 440" className="w-full h-full object-cover opacity-90" preserveAspectRatio="xMidYMin slice">
          <defs>
            <radialGradient id="cpStarHalo" cx="50%" cy="42%" r="48%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
              <stop offset="50%" stopColor="#fbcfe8" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#f472b6" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="wingWhite" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
              <stop offset="70%" stopColor="#fce7f3" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#f9a8d4" stopOpacity="0.65" />
            </linearGradient>
          </defs>
          {/* Radiant glow behind giant heart */}
          <circle cx="300" cy="180" r="210" fill="url(#cpStarHalo)" />
          {/* Dreamy floating clouds */}
          <ellipse cx="95" cy="70" rx="85" ry="26" fill="#fff1f5" opacity="0.55" />
          <ellipse cx="510" cy="85" rx="90" ry="28" fill="#fff1f5" opacity="0.55" />
          <ellipse cx="300" cy="360" rx="320" ry="70" fill="#fce7f3" opacity="0.4" />
          {/* Palace silhouette */}
          <g fill="#f48fb1" opacity="0.32">
            <rect x="255" y="42" width="90" height="150" rx="8" />
            <polygon points="300,6 268,45 332,45" />
            <rect x="195" y="74" width="46" height="118" rx="5" />
            <polygon points="218,38 192,76 244,76" />
            <rect x="359" y="74" width="46" height="118" rx="5" />
            <polygon points="382,38 356,76 408,76" />
          </g>
          {/* Grand Angel Wings behind Center TOP 1 Heart */}
          <path
            d="M275 185C210 128 132 108 78 134C116 154 140 174 96 190C142 204 166 218 124 238C178 246 226 234 275 210Z"
            fill="url(#wingWhite)"
          />
          <path
            d="M325 185C390 128 468 108 522 134C484 154 460 174 504 190C458 204 434 218 476 238C422 246 374 234 325 210Z"
            fill="url(#wingWhite)"
          />
          {/* Floating petals */}
          <circle cx="145" cy="95" r="4" fill="#fff5f8" opacity="0.85" />
          <circle cx="458" cy="112" r="5" fill="#fef08a" opacity="0.85" />
          <circle cx="215" cy="310" r="3.5" fill="#fff5f8" opacity="0.8" />
          <circle cx="410" cy="295" r="4.5" fill="#fde047" opacity="0.75" />
        </svg>
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 max-w-2xl mx-auto px-3 sm:px-5 pt-3">
        {/* Top Header Controls */}
        <header className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="w-10 h-10 rounded-full bg-gradient-to-b from-[#ff7eb3] to-[#db2777] border-2 border-pink-100/90 text-white shadow-lg flex items-center justify-center active:scale-95 transition"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMyCpSpace}
              className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#ff6ba8] to-[#db2777] border border-amber-200/90 text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5 active:scale-95 transition"
            >
              <Users className="w-3.5 h-3.5 text-amber-200" />
              <span>My CP Space</span>
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              aria-label="CP Star Rules"
              className="w-10 h-10 rounded-full bg-gradient-to-b from-[#ff7eb3] to-[#db2777] border-2 border-pink-100/90 text-white shadow-lg flex items-center justify-center active:scale-95 transition"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Right Floating "My Reward" Ribbon Tab */}
        <button
          type="button"
          onClick={() => setMyRewardOpen(true)}
          className="absolute right-0 top-[265px] z-30 pl-3 pr-2.5 py-1.5 rounded-l-full bg-gradient-to-r from-[#fb7185] via-[#ec4899] to-[#db2777] border-y border-l border-amber-200/90 shadow-lg text-[11px] font-extrabold text-white flex items-center gap-1 hover:brightness-110 transition"
        >
          <Gift className="w-3.5 h-3.5 text-amber-200" />
          <span>My Reward</span>
        </button>

        {/* ================= HERO STAGE: TOP 1 GIANT CROWNED HEART + TOP 2-5 BALLOONS ================= */}
        <section className="relative mt-2 pt-2 pb-1">
          <div className="relative flex items-center justify-center min-h-[268px] sm:min-h-[300px]">
            {/* Left Side Balloons: TOP 2 & TOP 4 */}
            <div className="absolute left-0 sm:left-2 top-0 bottom-0 flex flex-col justify-between py-2 z-20">
              <CpBalloonSlot rank={2} couple={top2} onSelectUser={onSelectUser} />
              <CpBalloonSlot
                rank={4}
                couple={top4}
                onSelectUser={onSelectUser}
                className="translate-x-2 sm:translate-x-4"
              />
            </div>

            {/* Right Side Balloons: TOP 3 & TOP 5 */}
            <div className="absolute right-0 sm:right-2 top-0 bottom-0 flex flex-col justify-between py-2 z-20">
              <CpBalloonSlot rank={3} couple={top3} onSelectUser={onSelectUser} />
              <CpBalloonSlot
                rank={5}
                couple={top5}
                onSelectUser={onSelectUser}
                className="-translate-x-2 sm:-translate-x-4"
              />
            </div>

            {/* CENTER GIANT GOLDEN-CROWNED CRYSTAL HEART (TOP 1 COUPLE) */}
            <div className="relative z-20 flex flex-col items-center">
              {/* Top Golden Crown */}
              <svg viewBox="0 0 96 48" className="w-20 h-10 -mb-3 z-20 drop-shadow-[0_4px_10px_rgba(180,83,9,0.5)]" aria-hidden="true">
                <defs>
                  <linearGradient id="top1CrownGold" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#fef9c3" />
                    <stop offset="50%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#b45309" />
                  </linearGradient>
                </defs>
                <path
                  d="M16 42L8 16L30 26L48 6L66 26L88 16L80 42H16Z"
                  fill="url(#top1CrownGold)"
                  stroke="#fffbeb"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <circle cx="48" cy="6" r="4.5" fill="#ec4899" stroke="#fef08a" strokeWidth="1.5" />
                <circle cx="8" cy="15" r="3.5" fill="#f472b6" stroke="#fef08a" strokeWidth="1.2" />
                <circle cx="88" cy="15" r="3.5" fill="#f472b6" stroke="#fef08a" strokeWidth="1.2" />
              </svg>

              {/* Giant Translucent Pink Heart Stage */}
              <div className="relative w-[178px] h-[164px] sm:w-[214px] sm:h-[196px] flex items-center justify-center">
                <svg
                  viewBox="0 0 220 200"
                  className="absolute inset-0 w-full h-full drop-shadow-[0_14px_28px_rgba(219,39,119,0.48)]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="bigHeartFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ff99c8" stopOpacity="0.96" />
                      <stop offset="50%" stopColor="#f43f8e" stopOpacity="0.96" />
                      <stop offset="100%" stopColor="#be185d" stopOpacity="0.98" />
                    </linearGradient>
                    <linearGradient id="bigHeartRim" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#fef08a" />
                      <stop offset="50%" stopColor="#f59e0b" />
                      <stop offset="100%" stopColor="#fde047" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M110 188C54 152 14 114 14 68C14 34 40 12 70 12C90 12 103 24 110 38C117 24 130 12 150 12C180 12 206 34 206 68C206 114 166 152 110 188Z"
                    fill="url(#bigHeartFill)"
                    stroke="url(#bigHeartRim)"
                    strokeWidth="6"
                  />
                  {/* Glossy highlight */}
                  <path
                    d="M52 38C36 46 30 66 36 86"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="5"
                    strokeLinecap="round"
                    opacity="0.48"
                  />
                </svg>

                {/* TOP 1 Couple Portraits Inside the Heart */}
                <div className="relative z-10 flex flex-col items-center -mt-2">
                  {top1 ? (
                    <>
                      <div className="flex items-center justify-center -space-x-2">
                        <button
                          type="button"
                          onClick={() => onSelectUser(top1.userA.id)}
                          className="p-0.5 rounded-full bg-gradient-to-b from-amber-200 via-yellow-400 to-amber-600 shadow-lg active:scale-95 transition"
                        >
                          <UserAvatar
                            src={top1.userA.avatarUrl}
                            name={top1.userA.username}
                            className="w-14 h-14 sm:w-16 sm:h-16"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectUser(top1.userB.id)}
                          className="p-0.5 rounded-full bg-gradient-to-b from-amber-200 via-yellow-400 to-amber-600 shadow-lg active:scale-95 transition"
                        >
                          <UserAvatar
                            src={top1.userB.avatarUrl}
                            name={top1.userB.username}
                            className="w-14 h-14 sm:w-16 sm:h-16"
                          />
                        </button>
                      </div>
                      <div className="-mt-2.5 z-20">
                        <CpHeartLevelBadge level={top1.level} size="sm" />
                      </div>
                      <div className="mt-0.5 px-2.5 py-0.5 rounded-full bg-black/35 backdrop-blur-sm text-[10px] font-extrabold text-amber-100 truncate max-w-[138px]">
                        {top1.userA.username} ♥ {top1.userB.username}
                      </div>
                    </>
                  ) : (
                    <div className="text-center px-4">
                      <Crown className="w-8 h-8 text-amber-200 mx-auto mb-1" />
                      <div className="text-xs font-black text-white">TOP 1 CP</div>
                      <div className="text-[10px] text-pink-100">Waiting for #1 Couple</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Stylized "CP Star" Ribbon Title */}
              <div className="-mt-4 z-30 flex flex-col items-center">
                <div className="relative px-8 py-1.5 rounded-full bg-gradient-to-b from-[#fff5f8] via-[#ffd7e7] to-[#f472b6] border-2 border-[#fbbf24] shadow-[0_8px_22px_rgba(190,24,93,0.45)]">
                  <span
                    className="font-display font-black italic text-2xl sm:text-3xl tracking-tight bg-gradient-to-b from-[#fff7ed] via-[#fbbf24] to-[#b45309] bg-clip-text text-transparent"
                    style={{ filter: 'drop-shadow(0 2px 2px rgba(131,24,67,0.65))' }}
                  >
                    CP Star
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================= COUNTDOWN TIMER BAR ================= */}
        <section className="mt-2 flex flex-wrap items-center justify-center gap-1.5 text-xs font-extrabold">
          <span className="text-white drop-shadow mr-1">CountDown</span>
          {[
            { val: countdown.days, suffix: 'Days' },
            { val: countdown.hours, suffix: ':' },
            { val: countdown.mins, suffix: ':' },
            { val: countdown.secs, suffix: '' },
          ].map((slot, idx) => (
            <React.Fragment key={idx}>
              <span className="relative inline-flex items-center justify-center min-w-[34px] h-[30px] px-1.5 rounded-xl bg-gradient-to-b from-white to-pink-100 text-[#d63384] font-black text-xs shadow border border-pink-200 tabular-nums">
                {slot.val}
              </span>
              {slot.suffix && (
                <span className="text-white/95 font-black text-xs drop-shadow">{slot.suffix}</span>
              )}
            </React.Fragment>
          ))}
        </section>

        {/* ================= 3 GLOSSY TABS: Ranking | Ranking Reward | Weekly Reward ================= */}
        <nav className="mt-4 grid grid-cols-3 gap-2">
          {(
            [
              { id: 'ranking', label: 'Ranking' },
              { id: 'ranking_reward', label: 'Ranking Reward' },
              { id: 'weekly_reward', label: 'Weekly Reward' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[42px] px-2 py-2 rounded-full text-[11px] sm:text-xs font-extrabold transition shadow-md whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-b from-[#ffd27d] via-[#fb923c] to-[#ea580c] text-white border-2 border-[#fef08a] shadow-orange-500/35'
                    : 'bg-gradient-to-b from-[#d88fb4]/90 to-[#b46794]/90 text-white/95 border border-pink-200/60 hover:brightness-105'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* ================= TAB 1: RANKING (LAST WEEK + THIS WEEK SCROLLABLE) ================= */}
        {activeTab === 'ranking' && (
          <div className="mt-4 space-y-5">
            {/* ---------- LAST WEEK RANKING ---------- */}
            <section className="rounded-[26px] bg-gradient-to-b from-[#f4a5c7]/90 via-[#df83b1]/90 to-[#c36b9d]/90 border-2 border-pink-100/80 shadow-[0_14px_30px_rgba(125,25,75,0.3)] p-3.5 sm:p-4">
              <div className="flex items-center justify-center mb-3">
                <div className="px-7 py-1.5 rounded-full bg-gradient-to-r from-[#f472b6] via-[#ec4899] to-[#f472b6] border border-amber-200/90 shadow-md">
                  <h2 className="font-display font-black text-sm sm:text-base text-white tracking-wide drop-shadow">
                    Last Week Ranking
                  </h2>
                </div>
              </div>

              {loading ? (
                <div className="py-10 text-center text-xs font-bold text-white/90">
                  Loading CP Star rankings...
                </div>
              ) : lastWeek.length === 0 ? (
                <div className="py-8 text-center text-xs font-bold text-pink-50/90">
                  No CP couples ranked yet. Bond with your CP partner and send gifts to claim TOP 1!
                </div>
              ) : (
                <div className="space-y-3">
                  {/* TOP 1 Gold Hero Card */}
                  {lastTop1 && (
                    <div className="relative rounded-2xl bg-gradient-to-r from-[#b45309] via-[#f59e0b] to-[#b45309] border-2 border-[#fef08a] shadow-[0_10px_24px_rgba(180,83,9,0.45)] px-3 sm:px-5 pt-4 pb-3.5 overflow-hidden">
                      <div className="flex justify-center mb-2">
                        <span className="px-4 py-0.5 rounded-full bg-gradient-to-r from-amber-200 via-yellow-100 to-amber-200 text-[#92400e] font-display font-black text-xs shadow">
                          👑 TOP 1
                        </span>
                      </div>
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectUser(lastTop1.userA.id)}
                          className="flex flex-col items-center gap-1 min-w-0"
                        >
                          <div className="p-0.5 rounded-full bg-gradient-to-b from-yellow-100 via-amber-400 to-amber-700 shadow-lg">
                            <UserAvatar
                              src={lastTop1.userA.avatarUrl}
                              name={lastTop1.userA.username}
                              className="w-14 h-14 sm:w-16 sm:h-16"
                            />
                          </div>
                          <span className="text-xs font-extrabold text-white drop-shadow truncate max-w-[100px] sm:max-w-[130px]">
                            {lastTop1.userA.username}
                          </span>
                        </button>

                        <div className="flex flex-col items-center gap-1">
                          <HeartbeatCoupleDivider level={lastTop1.level} />
                          <div className="px-3 py-0.5 rounded-full bg-black/30 border border-amber-200/60 flex items-center gap-1 text-xs font-black text-amber-100 tabular-nums">
                            <Heart className="w-3 h-3 text-rose-300 fill-rose-400" />
                            <span>{formatScore(lastTop1.weeklyScore)}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectUser(lastTop1.userB.id)}
                          className="flex flex-col items-center gap-1 min-w-0"
                        >
                          <div className="p-0.5 rounded-full bg-gradient-to-b from-yellow-100 via-amber-400 to-amber-700 shadow-lg">
                            <UserAvatar
                              src={lastTop1.userB.avatarUrl}
                              name={lastTop1.userB.username}
                              className="w-14 h-14 sm:w-16 sm:h-16"
                            />
                          </div>
                          <span className="text-xs font-extrabold text-white drop-shadow truncate max-w-[100px] sm:max-w-[130px]">
                            {lastTop1.userB.username}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TOP 2 (Pink) & TOP 3 (Purple) Side-by-Side Cards */}
                  {(lastTop2 || lastTop3) && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        {
                          couple: lastTop2,
                          rank: 2,
                          bg: 'from-[#f472b6] via-[#ec4899] to-[#db2777]',
                          border: 'border-pink-200',
                        },
                        {
                          couple: lastTop3,
                          rank: 3,
                          bg: 'from-[#a855f7] via-[#9333ea] to-[#7e22ce]',
                          border: 'border-purple-200',
                        },
                      ].map(({ couple, rank, bg, border }) => (
                        <div
                          key={rank}
                          className={`rounded-2xl bg-gradient-to-b ${bg} border-2 ${border} shadow-lg p-2.5 flex flex-col items-center justify-between gap-2`}
                        >
                          <span className="px-3 py-0.5 rounded-full bg-white/25 text-white font-display font-black text-[11px] shadow-sm">
                            TOP {rank}
                          </span>
                          {couple ? (
                            <>
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onSelectUser(couple.userA.id)}
                                  className="rounded-full ring-2 ring-amber-200 overflow-hidden"
                                >
                                  <UserAvatar
                                    src={couple.userA.avatarUrl}
                                    name={couple.userA.username}
                                    className="w-11 h-11"
                                  />
                                </button>
                                <CpHeartLevelBadge level={couple.level} size="xs" />
                                <button
                                  type="button"
                                  onClick={() => onSelectUser(couple.userB.id)}
                                  className="rounded-full ring-2 ring-amber-200 overflow-hidden"
                                >
                                  <UserAvatar
                                    src={couple.userB.avatarUrl}
                                    name={couple.userB.username}
                                    className="w-11 h-11"
                                  />
                                </button>
                              </div>
                              <div className="w-full flex items-center justify-between gap-1 text-[10px] font-bold text-white/95 px-0.5">
                                <span className="truncate max-w-[46%]">{couple.userA.username}</span>
                                <span className="truncate max-w-[46%] text-right">{couple.userB.username}</span>
                              </div>
                              <div className="px-2.5 py-0.5 rounded-full bg-black/25 text-[11px] font-black text-pink-100 flex items-center gap-1 tabular-nums">
                                <Heart className="w-3 h-3 text-rose-300 fill-rose-400" />
                                <span>{formatScore(couple.weeklyScore)}</span>
                              </div>
                            </>
                          ) : (
                            <div className="py-5 text-[11px] font-bold text-white/80">Open Slot</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* ---------- THIS WEEK RANKING (SCROLLABLE FULL LIST) ---------- */}
            <section className="rounded-[26px] bg-gradient-to-b from-[#d984b6]/95 via-[#bc699f]/95 to-[#9a5086]/95 border-2 border-pink-100/75 shadow-[0_14px_30px_rgba(110,20,70,0.34)] p-3.5 sm:p-4">
              <div className="flex items-center justify-center mb-3.5">
                <div className="px-7 py-1.5 rounded-full bg-gradient-to-r from-[#f472b6] via-[#ec4899] to-[#f472b6] border border-amber-200/90 shadow-md">
                  <h2 className="font-display font-black text-sm sm:text-base text-white tracking-wide drop-shadow">
                    This Week Ranking
                  </h2>
                </div>
              </div>

              {loading ? (
                <div className="py-10 text-center text-xs font-bold text-white/90">
                  Loading weekly leaderboard...
                </div>
              ) : thisWeek.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-xs font-bold text-pink-50">
                    No active CP couples yet this week!
                  </p>
                  <button
                    type="button"
                    onClick={onOpenMyCpSpace}
                    className="px-5 py-2 rounded-full bg-gradient-to-r from-amber-300 via-orange-400 to-rose-500 text-white text-xs font-black shadow-lg"
                  >
                    Invite Your CP Partner
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {thisWeek.map((couple) => {
                    const rowTheme =
                      couple.rank === 1
                        ? 'bg-gradient-to-r from-[#a15416]/90 via-[#d97706]/85 to-[#92400e]/90 border-[#fef08a]'
                        : couple.rank === 2
                        ? 'bg-gradient-to-r from-[#6b21a8]/85 via-[#a21caf]/80 to-[#701a75]/85 border-sky-200/80'
                        : couple.rank === 3
                        ? 'bg-gradient-to-r from-[#4c1d95]/85 via-[#7e22ce]/80 to-[#581c87]/85 border-amber-200/75'
                        : 'bg-gradient-to-r from-[#7e3b73]/75 via-[#9a4b85]/75 to-[#74346a]/75 border-pink-200/40';

                    return (
                      <div
                        key={couple.id}
                        className={`rounded-2xl border ${rowTheme} px-2.5 sm:px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-md`}
                      >
                        <WingedRankBadge rank={couple.rank} />

                        {/* Center: Couple Avatars + Winged Heart Level Badge + Names */}
                        <div className="flex-1 min-w-0 flex items-center justify-center gap-1 sm:gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectUser(couple.userA.id)}
                            className="flex flex-col items-center gap-0.5 min-w-0 w-[68px] sm:w-[88px]"
                          >
                            <div className="p-0.5 rounded-full bg-gradient-to-b from-amber-200 to-pink-400 shadow">
                              <UserAvatar
                                src={couple.userA.avatarUrl}
                                name={couple.userA.username}
                                className="w-10 h-10 sm:w-11 sm:h-11"
                              />
                            </div>
                            <span className="text-[10px] sm:text-[11px] font-bold text-white truncate max-w-full">
                              {couple.userA.username}
                            </span>
                          </button>

                          <HeartbeatCoupleDivider level={couple.level} compact />

                          <button
                            type="button"
                            onClick={() => onSelectUser(couple.userB.id)}
                            className="flex flex-col items-center gap-0.5 min-w-0 w-[68px] sm:w-[88px]"
                          >
                            <div className="p-0.5 rounded-full bg-gradient-to-b from-amber-200 to-pink-400 shadow">
                              <UserAvatar
                                src={couple.userB.avatarUrl}
                                name={couple.userB.username}
                                className="w-10 h-10 sm:w-11 sm:h-11"
                              />
                            </div>
                            <span className="text-[10px] sm:text-[11px] font-bold text-white truncate max-w-full">
                              {couple.userB.username}
                            </span>
                          </button>
                        </div>

                        {/* Right: Heart Score */}
                        <div className="shrink-0 flex flex-col items-end justify-center min-w-[60px]">
                          <div className="flex items-center gap-1 text-xs sm:text-sm font-black text-white tabular-nums drop-shadow">
                            <Heart className="w-3.5 h-3.5 text-rose-300 fill-rose-400 shrink-0" />
                            <span>{formatScore(couple.weeklyScore)}</span>
                          </div>
                          <span className="text-[9px] font-bold text-amber-200">
                            CP Lv.{couple.level}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================= TAB 2: RANKING REWARD ================= */}
        {activeTab === 'ranking_reward' && (
          <section className="mt-4 rounded-[26px] bg-gradient-to-b from-[#d984b6]/95 to-[#9a5086]/95 border-2 border-pink-100/80 p-4 space-y-3 shadow-xl">
            <h2 className="text-center font-display font-black text-base text-white drop-shadow">
              CP Star Ranking Rewards
            </h2>
            {[
              {
                tier: 'TOP 1 Couple',
                color: 'from-amber-400/90 to-orange-600/90 border-amber-200',
                items: ['15 Days CP Star Crown Frame', '15 Days Royal Wings Entry', 'CP Lv.+2 Boost & 50,000 Coins'],
              },
              {
                tier: 'TOP 2 Couple',
                color: 'from-pink-500/90 to-rose-600/90 border-pink-200',
                items: ['10 Days Rose Crystal Frame', '10 Days Starlight Entry', '25,000 Bonus Coins'],
              },
              {
                tier: 'TOP 3 Couple',
                color: 'from-purple-500/90 to-violet-700/90 border-purple-200',
                items: ['7 Days Amethyst Couple Frame', '7 Days Heartbeat Badge', '10,000 Bonus Coins'],
              },
            ].map((r) => (
              <div key={r.tier} className={`rounded-2xl bg-gradient-to-r ${r.color} border p-3.5 space-y-1.5 shadow`}>
                <div className="font-display font-black text-sm text-white flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-200" />
                  <span>{r.tier}</span>
                </div>
                <ul className="text-xs font-semibold text-white/95 space-y-1 pl-1">
                  {r.items.map((it) => (
                    <li key={it} className="flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 text-amber-200 shrink-0" />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        {/* ================= TAB 3: WEEKLY REWARD ================= */}
        {activeTab === 'weekly_reward' && (
          <section className="mt-4 rounded-[26px] bg-gradient-to-b from-[#d984b6]/95 to-[#9a5086]/95 border-2 border-pink-100/80 p-4 space-y-3 shadow-xl">
            <h2 className="text-center font-display font-black text-base text-white drop-shadow">
              Weekly CP Star Prizes
            </h2>
            <p className="text-center text-xs text-pink-100">
              Top 3 couples on the weekly leaderboard receive automatic Coin &amp; Royal Frame rewards every Monday!
            </p>
            <div className="space-y-2.5 pt-1">
              {[
                {
                  rank: 'TOP 1 Couple',
                  coins: '5,000,000 Coins',
                  perks: 'Sovereign CP Crown Frame (7 Days) + Room Entry Spotlight',
                  accent: 'from-amber-300/35 to-yellow-500/25 border-amber-200/80',
                  badge: '🥇',
                },
                {
                  rank: 'TOP 2 Couple',
                  coins: '2,500,000 Coins',
                  perks: 'Royal Crystal Frame (7 Days) + Featured Ranking Badge',
                  accent: 'from-slate-200/30 to-sky-300/20 border-sky-200/75',
                  badge: '🥈',
                },
                {
                  rank: 'TOP 3 Couple',
                  coins: '1,300,000 Coins',
                  perks: 'Rose Wing Frame (7 Days) + Weekly Star Honour',
                  accent: 'from-orange-300/30 to-rose-400/20 border-orange-200/75',
                  badge: '🥉',
                },
              ].map((tier) => (
                <div
                  key={tier.rank}
                  className={`rounded-2xl bg-gradient-to-r ${tier.accent} border p-3.5 flex items-center justify-between gap-3`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl shrink-0">{tier.badge}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-black text-white">{tier.rank}</div>
                      <div className="text-[11px] font-semibold text-pink-100/95">{tier.perks}</div>
                    </div>
                  </div>
                  <div className="text-xs font-black text-amber-200 whitespace-nowrap shrink-0 tabular-nums">
                    {tier.coins}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* ================= STICKY BOTTOM MY RANK BAR ================= */}
      <div className="fixed bottom-16 md:bottom-3 inset-x-0 z-30 px-3 pointer-events-none">
        <div className="pointer-events-auto max-w-2xl mx-auto rounded-2xl bg-gradient-to-r from-[#ff75a0] via-[#ec4899] to-[#db2777] border-2 border-amber-200/90 shadow-[0_10px_28px_rgba(131,24,67,0.55)] px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-display font-black text-xs sm:text-sm text-white shrink-0 tabular-nums">
              {data?.myRank ? `TOP${data.myRank}` : 'TOP99+'}
            </span>
            {data?.myCouple ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <UserAvatar
                  src={data.myCouple.userA.avatarUrl}
                  name={data.myCouple.userA.username}
                  className="w-9 h-9 ring-2 ring-amber-200 shrink-0"
                />
                <CpHeartLevelBadge level={data.myCouple.level} size="xs" />
                <UserAvatar
                  src={data.myCouple.userB.avatarUrl}
                  name={data.myCouple.userB.username}
                  className="w-9 h-9 ring-2 ring-amber-200 shrink-0"
                />
              </div>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <UserAvatar
                  src={currentUser.avatarUrl}
                  name={currentUser.username}
                  className="w-9 h-9 ring-2 ring-white/80 shrink-0"
                />
                <button
                  type="button"
                  onClick={onOpenMyCpSpace}
                  className="px-3 py-1 rounded-full bg-white/25 hover:bg-white/35 text-[11px] font-extrabold text-white transition"
                >
                  + Bind CP
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 text-sm font-black text-white tabular-nums shrink-0">
            <Heart className="w-4 h-4 text-amber-200 fill-rose-300" />
            <span>{data?.myCouple ? formatScore(data.myCouple.weeklyScore) : '0'}</span>
          </div>
        </div>
      </div>

      {/* Rules Modal */}
      {rulesOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRulesOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#fff5f8] to-[#fce7f3] text-[#4a102b] border-2 border-[#f472b6] p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-black text-base">CP Star Rules</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="w-8 h-8 rounded-full bg-pink-200/80 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="text-xs font-semibold space-y-2 leading-relaxed">
              <li>1. Bind with your CP partner inside My CP Space to enter the CP Star leaderboard.</li>
              <li>2. Send gifts to each other in any Voice Room to increase your weekly CP Hearts &amp; CP Level.</li>
              <li>3. TOP 1 couple shines inside the giant Crowned Heart; TOP 2–5 float in the Hero Balloons.</li>
              <li>4. Every CP Level unlocks a unique crystal color on your Crowned Winged CP Heart badge.</li>
            </ul>
          </div>
        </div>
      )}

      {/* My Reward Modal */}
      {myRewardOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setMyRewardOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#fff5f8] to-[#fce7f3] text-[#4a102b] border-2 border-[#f472b6] p-5 space-y-3 shadow-2xl text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-black text-base">My CP Star Rewards</h3>
              <button
                type="button"
                onClick={() => setMyRewardOpen(false)}
                className="w-8 h-8 rounded-full bg-pink-200/80 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {data?.myCouple ? (
              <div className="space-y-2 py-2">
                <CpHeartLevelBadge level={data.myCouple.level} size="lg" className="mx-auto" />
                <div className="text-sm font-black">
                  Current Rank: TOP {data.myRank || '99+'}
                </div>
                <div className="text-xs font-semibold text-[#7a2a4f]">
                  Weekly CP Score: {formatScore(data.myCouple.weeklyScore)} Hearts
                </div>
                <div className="text-[11px] text-[#8a3b5f]">
                  Stay in TOP 3 until weekly reset to automatically claim your Crown Frame &amp; Coins!
                </div>
              </div>
            ) : (
              <div className="space-y-3 py-3">
                <p className="text-xs font-semibold text-[#7a2a4f]">
                  You do not have an active CP partner yet. Bind a CP partner to start earning weekly rewards!
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMyRewardOpen(false);
                    onOpenMyCpSpace();
                  }}
                  className="px-5 py-2 rounded-full bg-gradient-to-r from-rose-500 to-pink-600 text-white text-xs font-black shadow"
                >
                  Open My CP Space
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
