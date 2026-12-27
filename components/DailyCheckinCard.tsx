import React, { useEffect, useState } from 'react';
import { Check, HelpCircle, Lock, X } from 'lucide-react';
import { api } from '../services/api';
import { DailyCheckinDayConfig, UserProfile } from '../types';
import { DAILY_CHECKIN_FRAME_MAP } from '../constants/frameCatalog';

interface DailyCheckinCardProps {
  user: UserProfile;
  onUpdateUser?: (user: UserProfile) => void;
  lightTheme?: boolean;
  modalMode?: boolean;
  onClose?: () => void;
}

const DAILY_REWARD_FRAME_IMG =
  '/assets/aistudio/file_00000000a64c82119baeffbab42017ad_6dd3a4ab.png';

const SVIP_TIER_META: Record<
  number,
  { badge: string; mascot: string; base: number; step: number; pillGrad: string }
> = {
  1: { badge: 'SVIP 1', mascot: '👑', base: 30_000, step: 5_000, pillGrad: 'from-amber-600 via-yellow-500 to-amber-700' },
  2: { badge: 'SVIP 2', mascot: '🐺', base: 60_000, step: 10_000, pillGrad: 'from-purple-700 via-fuchsia-600 to-indigo-700' },
  3: { badge: 'SVIP 3', mascot: '🦁', base: 100_000, step: 15_000, pillGrad: 'from-orange-600 via-amber-500 to-rose-600' },
  4: { badge: 'SVIP 4', mascot: '🐯', base: 160_000, step: 20_000, pillGrad: 'from-rose-600 via-red-500 to-amber-600' },
  5: { badge: 'SVIP 5', mascot: '🐉', base: 250_000, step: 30_000, pillGrad: 'from-emerald-600 via-teal-500 to-cyan-600' },
  6: { badge: 'SVIP 6', mascot: '🦅', base: 380_000, step: 40_000, pillGrad: 'from-sky-600 via-blue-600 to-indigo-700' },
  7: { badge: 'SVIP 7', mascot: '💎', base: 550_000, step: 50_000, pillGrad: 'from-indigo-700 via-violet-600 to-fuchsia-600' },
};

function getPktTodayDateString(): string {
  const pkt = new Date(Date.now() + 5 * 60 * 60 * 1000);
  return `${pkt.getUTCFullYear()}-${String(pkt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    pkt.getUTCDate()
  ).padStart(2, '0')}`;
}

function getNextPktMidnightMs(): number {
  const offsetMs = 5 * 60 * 60 * 1000;
  const pkt = new Date(Date.now() + offsetMs);
  return Date.UTC(pkt.getUTCFullYear(), pkt.getUTCMonth(), pkt.getUTCDate() + 1, 0, 0, 0) - offsetMs;
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Stacked 3D Gold Coins Art matching the screenshot style */
const GoldCoinStackSvg: React.FC<{ className?: string }> = ({ className = 'w-12 h-9' }) => (
  <svg viewBox="0 0 84 62" className={className} aria-hidden="true">
    <defs>
      <radialGradient id="coinGoldFace" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="55%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </radialGradient>
      <linearGradient id="coinGoldEdge" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#92400e" />
        <stop offset="50%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#78350f" />
      </linearGradient>
    </defs>
    {/* Back center coin */}
    <ellipse cx="42" cy="20" rx="14" ry="8.5" fill="url(#coinGoldEdge)" />
    <ellipse cx="42" cy="17" rx="14" ry="8.5" fill="url(#coinGoldFace)" stroke="#fef9c3" strokeWidth="1.2" />
    {/* Left pile */}
    <ellipse cx="25" cy="40" rx="14" ry="8.5" fill="url(#coinGoldEdge)" />
    <ellipse cx="25" cy="36.5" rx="14" ry="8.5" fill="url(#coinGoldFace)" stroke="#fef9c3" strokeWidth="1.1" />
    <ellipse cx="27" cy="31" rx="14" ry="8.5" fill="url(#coinGoldEdge)" />
    <ellipse cx="27" cy="27.5" rx="14" ry="8.5" fill="url(#coinGoldFace)" stroke="#fef9c3" strokeWidth="1.2" />
    {/* Right pile */}
    <ellipse cx="59" cy="41" rx="14" ry="8.5" fill="url(#coinGoldEdge)" />
    <ellipse cx="59" cy="37.5" rx="14" ry="8.5" fill="url(#coinGoldFace)" stroke="#fef9c3" strokeWidth="1.1" />
    <ellipse cx="57" cy="31.5" rx="14" ry="8.5" fill="url(#coinGoldEdge)" />
    <ellipse cx="57" cy="28" rx="14" ry="8.5" fill="url(#coinGoldFace)" stroke="#fef9c3" strokeWidth="1.2" />
    {/* Front center coin */}
    <ellipse cx="42" cy="47" rx="15" ry="9" fill="url(#coinGoldEdge)" />
    <ellipse cx="42" cy="43" rx="15" ry="9" fill="url(#coinGoldFace)" stroke="#fef9c3" strokeWidth="1.3" />
    <text x="42" y="46.5" textAnchor="middle" fill="#92400e" fontSize="10" fontWeight="900">
      ★
    </text>
  </svg>
);

const MiniCoinBadge: React.FC = () => (
  <span
    aria-hidden="true"
    className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-gradient-to-br from-yellow-200 via-amber-400 to-amber-600 border border-amber-700/40 text-[8px] font-black text-amber-950 shadow-sm shrink-0"
  >
    ★
  </span>
);

export const DailyCheckinCard: React.FC<DailyCheckinCardProps> = ({
  user,
  onUpdateUser,
  modalMode = false,
  onClose,
}) => {
  const todayPkt = getPktTodayDateString();
  const [canCheckIn, setCanCheckIn] = useState(user.lastCheckinDate !== todayPkt);
  const [streakDays, setStreakDays] = useState(Number(user.streakDays || 0));
  const [minCoins, setMinCoins] = useState(50000);
  const [maxCoins, setMaxCoins] = useState(130000);
  const [dayConfigs, setDayConfigs] = useState<DailyCheckinDayConfig[]>([]);
  const [nextResetAtMs, setNextResetAtMs] = useState<number>(() => getNextPktMidnightMs());
  const [remainingMs, setRemainingMs] = useState<number>(() => Math.max(0, getNextPktMidnightMs() - Date.now()));
  const [claiming, setClaiming] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showSvipHint, setShowSvipHint] = useState(false);

  const activeSvipLevel = Math.max(0, Math.min(7, Math.trunc(Number(user.svipLevel || 0))));
  const displaySvipLevel = activeSvipLevel > 0 ? activeSvipLevel : 1;
  const svipMeta = SVIP_TIER_META[displaySvipLevel] || SVIP_TIER_META[1];

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.getRewards().catch(() => null),
      api.getDailyCheckinConfig().catch(() => null),
    ]).then(([res, cfgRes]) => {
      if (!mounted) return;
      if (res) {
        setCanCheckIn(res.canCheckIn);
        setStreakDays(Number(res.streakDays || 0));
        if (res.dailyMinCoins) setMinCoins(res.dailyMinCoins);
        if (res.dailyMaxCoins) setMaxCoins(res.dailyMaxCoins);
        if (res.nextResetAtMs) {
          setNextResetAtMs(res.nextResetAtMs);
          setRemainingMs(Math.max(0, res.nextResetAtMs - Date.now()));
        }
      }
      if (cfgRes?.config) {
        if (cfgRes.config.minCoins) setMinCoins(cfgRes.config.minCoins);
        if (cfgRes.config.maxCoins) setMaxCoins(cfgRes.config.maxCoins);
        if (Array.isArray(cfgRes.config.days)) setDayConfigs(cfgRes.config.days);
      }
    });
    return () => {
      mounted = false;
    };
  }, [user.id, user.lastCheckinDate, user.streakDays]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const diff = nextResetAtMs - Date.now();
      if (diff <= 0) {
        const nextMidnight = getNextPktMidnightMs();
        setNextResetAtMs(nextMidnight);
        setRemainingMs(Math.max(0, nextMidnight - Date.now()));
        setCanCheckIn(true);
      } else {
        setRemainingMs(diff);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [nextResetAtMs]);

  const handleClaim = async () => {
    if (!canCheckIn || claiming) return;
    setClaiming(true);
    setErrorMsg('');
    setFeedback('');
    try {
      const res = await api.dailyCheckIn();
      setCanCheckIn(false);
      setStreakDays(res.streakDays);
      if (res.nextResetAtMs) {
        setNextResetAtMs(res.nextResetAtMs);
        setRemainingMs(Math.max(0, res.nextResetAtMs - Date.now()));
      }
      onUpdateUser?.(res.user);
      const svipPart =
        res.svipBonusCoins && res.svipBonusCoins > 0
          ? ` (incl. +${res.svipBonusCoins.toLocaleString()} SVIP ${res.svipLevel || activeSvipLevel})`
          : '';
      if (res.rewardFrame) {
        setFeedback(
          `Day ${res.streakDays} claimed! +${res.rewardCoins.toLocaleString()} Coins${svipPart} & ${res.rewardFrame.name} Frame!`
        );
      } else {
        setFeedback(`Day ${res.streakDays} claimed! +${res.rewardCoins.toLocaleString()} Coins${svipPart}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to claim daily bonus');
    } finally {
      setClaiming(false);
    }
  };

  const nextClaimDay = (streakDays % 7) + 1;
  const completedCount = canCheckIn
    ? streakDays % 7
    : streakDays === 0
    ? 0
    : streakDays % 7 === 0
    ? 7
    : streakDays % 7;

  const sevenDayRewards = Array.from({ length: 7 }, (_, i) => {
    const day = i + 1;
    const configured = dayConfigs.find((d) => d.day === day);
    const fallbackFrame = DAILY_CHECKIN_FRAME_MAP[day];
    const normalCoins =
      configured && configured.coins > 0
        ? configured.coins
        : Math.round((minCoins + ((maxCoins - minCoins) * i) / 6) / 1000) * 1000;
    const svipCoins = svipMeta.base + i * svipMeta.step;
    return {
      day,
      normalCoins,
      svipCoins,
      frameUrl: configured?.frameUrl || fallbackFrame?.assetUrl || '',
      frameName: configured?.frameName || fallbackFrame?.name || '',
      frameDurationDays: configured?.frameDurationDays || fallbackFrame?.durationDays || 0,
    };
  });

  return (
    <section
      aria-label="Daily Check-in 7-Day Reward Streak"
      className="w-full flex flex-col items-center select-none"
    >
      {/* Ornate Daily Reward Frame Container (2:3 proportion with pure white interior) */}
      <div className="relative w-full max-w-[380px] aspect-[1024/1536] max-h-[82dvh]">
        {/* Pure White Interior Background strictly behind the blue/gold pillars */}
        <div
          className="absolute z-0 bg-white rounded-[34px] shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
          style={{
            top: '23.8%',
            bottom: '6.2%',
            left: '12.5%',
            right: '12.5%',
          }}
        />

        {/* Interactive Content Area strictly inside the frame inner edges */}
        <div
          className="absolute z-10 flex flex-col overflow-hidden"
          style={{
            top: '26.6%',
            bottom: '11.2%',
            left: '16.5%',
            right: '16.5%',
          }}
        >
          {/* Subtitle */}
          <div className="text-center pb-2 shrink-0">
            <p className="text-[12px] sm:text-[13px] font-bold text-[#4b3822] tracking-tight">
              Sign in for 7 days for rich rewards
            </p>
          </div>

          {/* Sticky Column Header: Normal | + | Active SVIP */}
          <div className="grid grid-cols-[44px_1fr_14px_1fr] items-center shrink-0 pb-1">
            <div />
            <div className="rounded-t-xl bg-gradient-to-b from-[#3b82f6] to-[#2563eb] py-1.5 px-2 text-center shadow-sm">
              <span className="font-display font-black text-[12px] text-white tracking-wide">
                Normal
              </span>
            </div>
            <div />
            <div className="rounded-t-xl bg-gradient-to-r from-[#f8d777] via-[#fde68a] to-[#f4b942] py-1 px-1.5 flex items-center justify-center gap-1 shadow-sm border-b border-amber-300/60">
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-gradient-to-r ${svipMeta.pillGrad} text-white text-[9.5px] font-black shadow-sm leading-none whitespace-nowrap`}
              >
                <span className="text-[10px] leading-none">{svipMeta.mascot}</span>
                <span>{svipMeta.badge}</span>
                {activeSvipLevel === 0 && <Lock className="w-2.5 h-2.5 opacity-90" />}
              </span>
              <button
                type="button"
                onClick={() => setShowSvipHint((v) => !v)}
                aria-label="SVIP daily check-in info"
                className="w-4 h-4 rounded-full bg-amber-600/25 hover:bg-amber-600/40 text-[#7c4a00] flex items-center justify-center shrink-0 transition"
              >
                <HelpCircle className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Optional SVIP Tooltip Strip */}
          {showSvipHint && (
            <div className="mb-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-[10px] font-semibold text-amber-900 leading-snug shrink-0">
              {activeSvipLevel > 0
                ? `Your ${svipMeta.badge} is active! You receive BOTH Normal + ${svipMeta.badge} bonus coins on every daily check-in.`
                : 'Unlock SVIP 1–7 to claim extra SVIP bonus coins alongside Normal rewards every day.'}
            </div>
          )}

          {/* Scrollable 7-Day Vertical Timeline + Dual Columns */}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-1.5 pb-1.5">
            {sevenDayRewards.map(({ day, normalCoins, svipCoins, frameUrl, frameName, frameDurationDays }) => {
              const isClaimed = day <= completedCount;
              const isClaimableToday = canCheckIn && day === nextClaimDay;
              const isFrameDay = Boolean(frameUrl);

              return (
                <div
                  key={day}
                  className="grid grid-cols-[44px_1fr_14px_1fr] items-stretch"
                >
                  {/* Left Day Timeline */}
                  <div className="relative flex items-center justify-end pr-1.5 gap-1">
                    {day < 7 && (
                      <div
                        aria-hidden="true"
                        className={`absolute right-[6.5px] top-1/2 h-[calc(100%+8px)] w-[2.5px] ${
                          day < completedCount ? 'bg-blue-500' : 'bg-blue-200'
                        }`}
                      />
                    )}
                    <span
                      className={`text-[10px] font-extrabold whitespace-nowrap leading-none ${
                        isClaimableToday
                          ? 'text-blue-700'
                          : isClaimed
                          ? 'text-blue-500'
                          : 'text-slate-500'
                      }`}
                    >
                      Day {day}
                    </span>
                    <span
                      className={`relative z-10 w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 ${
                        isClaimed
                          ? 'bg-gradient-to-b from-amber-400 to-orange-500 text-white shadow-sm'
                          : isClaimableToday
                          ? 'bg-blue-600 ring-2 ring-blue-300 text-white'
                          : 'bg-blue-100 border border-blue-300'
                      }`}
                    >
                      {isClaimed && <Check className="w-2.5 h-2.5 stroke-[3.5]" />}
                    </span>
                  </div>

                  {/* Normal Reward Column Card */}
                  <div className="px-1 py-1 bg-[#eef5ff] rounded-lg">
                    <button
                      type="button"
                      disabled={!isClaimableToday || claiming}
                      onClick={() => {
                        if (isClaimableToday) void handleClaim();
                      }}
                      title={
                        isFrameDay
                          ? `Day ${day}: ${frameName} (${frameDurationDays}d) + ${normalCoins.toLocaleString()} Coins`
                          : `Day ${day}: ${normalCoins.toLocaleString()} Coins`
                      }
                      className={`relative w-full rounded-xl py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 transition ${
                        isClaimed
                          ? 'bg-[#c5c9d0]/90'
                          : isClaimableToday
                          ? 'bg-white border-2 border-blue-500 shadow-sm hover:bg-blue-50 cursor-pointer'
                          : 'bg-white border border-blue-100'
                      }`}
                    >
                      <div className="relative flex items-center justify-center h-9">
                        {isFrameDay ? (
                          <img
                            src={frameUrl}
                            alt={frameName}
                            className={`w-9 h-9 object-contain drop-shadow ${isClaimed ? 'opacity-75' : ''}`}
                          />
                        ) : (
                          <GoldCoinStackSvg className={`w-11 h-8 ${isClaimed ? 'opacity-75' : ''}`} />
                        )}

                        {isClaimed && (
                          <span className="absolute inset-0 m-auto w-6 h-6 rounded-full bg-[#00c4ff] border-2 border-white text-white flex items-center justify-center shadow-md">
                            <Check className="w-3.5 h-3.5 stroke-[3.5]" />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-center gap-1 text-[10.5px] font-extrabold text-[#2b241d] tabular-nums leading-tight">
                        {isFrameDay ? (
                          <span>x{frameDurationDays}d</span>
                        ) : (
                          <>
                            <MiniCoinBadge />
                            <span>{normalCoins.toLocaleString()}</span>
                          </>
                        )}
                      </div>
                    </button>
                  </div>

                  {/* Golden Plus Connector */}
                  <div className="flex items-center justify-center text-amber-500 font-black text-sm leading-none">
                    +
                  </div>

                  {/* SVIP Reward Column Card */}
                  <div className="px-1 py-1 bg-[#f3f6fb] rounded-lg">
                    <button
                      type="button"
                      disabled={!isClaimableToday || claiming}
                      onClick={() => {
                        if (isClaimableToday) void handleClaim();
                      }}
                      title={
                        activeSvipLevel > 0
                          ? `${svipMeta.badge} Day ${day} Bonus: +${svipCoins.toLocaleString()} Coins`
                          : `Unlock SVIP to get +${svipCoins.toLocaleString()} extra Coins on Day ${day}`
                      }
                      className={`relative w-full rounded-xl py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 transition ${
                        isClaimed && activeSvipLevel > 0
                          ? 'bg-[#c5c9d0]/90'
                          : isClaimableToday && activeSvipLevel > 0
                          ? 'bg-gradient-to-b from-amber-50 to-white border-2 border-amber-400 shadow-sm cursor-pointer'
                          : 'bg-white border border-amber-200/75'
                      }`}
                    >
                      {activeSvipLevel === 0 && (
                        <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center">
                          <Lock className="w-2 h-2" />
                        </span>
                      )}

                      <div className="relative flex items-center justify-center h-9">
                        <GoldCoinStackSvg
                          className={`w-11 h-8 ${
                            isClaimed && activeSvipLevel > 0
                              ? 'opacity-75'
                              : activeSvipLevel === 0
                              ? 'opacity-65'
                              : ''
                          }`}
                        />
                        {isClaimed && activeSvipLevel > 0 && (
                          <span className="absolute inset-0 m-auto w-6 h-6 rounded-full bg-[#00c4ff] border-2 border-white text-white flex items-center justify-center shadow-md">
                            <Check className="w-3.5 h-3.5 stroke-[3.5]" />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-center gap-1 text-[10.5px] font-extrabold text-[#2b241d] tabular-nums leading-tight">
                        <MiniCoinBadge />
                        <span>{svipCoins.toLocaleString()}</span>
                      </div>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Feedback / Error Strip */}
          {feedback && (
            <div className="mt-1 px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-700 text-[10px] font-bold text-center leading-tight shrink-0">
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="mt-1 px-2 py-1 rounded-lg bg-rose-50 border border-rose-300 text-rose-700 text-[10px] font-bold text-center leading-tight shrink-0">
              {errorMsg}
            </div>
          )}

          {/* Bottom Sign-In Pill Button inside White Card */}
          <div className="pt-1.5 shrink-0 flex flex-col items-center gap-1">
            <button
              type="button"
              disabled={!canCheckIn || claiming}
              onClick={() => void handleClaim()}
              className={`w-[88%] py-2.5 rounded-full font-display font-extrabold text-[13px] tracking-wide transition ${
                canCheckIn
                  ? 'bg-gradient-to-r from-[#2563eb] via-[#3b82f6] to-[#0ea5e9] text-white shadow-[0_6px_16px_rgba(37,99,235,0.45)] hover:brightness-110 active:scale-[0.98]'
                  : 'bg-[#cbcfd6] text-white cursor-default'
              }`}
            >
              {claiming
                ? 'Signing in...'
                : canCheckIn
                ? `Sign in · Day ${nextClaimDay}`
                : 'Signed in today'}
            </button>

            <span className="text-[9.5px] font-bold text-slate-400 tabular-nums">
              {canCheckIn ? 'PKT Reset · 12:00 AM' : `Next reward in ${formatCountdown(remainingMs)}`}
            </span>
          </div>
        </div>

        {/* Ornate Royal Blue & Gold Daily Reward Frame Overlay */}
        <img
          src={DAILY_REWARD_FRAME_IMG}
          alt="Daily Reward Frame"
          draggable={false}
          className="pointer-events-none select-none absolute inset-0 z-20 w-full h-full object-fill drop-shadow-[0_14px_30px_rgba(0,0,0,0.55)]"
        />
      </div>

      {/* Circular Close Button Centered Below Frame (matching screenshot) */}
      {modalMode && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Daily Check-in"
          className="mt-3 w-10 h-10 rounded-full border-2 border-white/85 bg-black/45 hover:bg-black/70 text-white flex items-center justify-center shadow-lg transition active:scale-95"
        >
          <X className="w-5 h-5" />
        </button>
      )}
    </section>
  );
};
