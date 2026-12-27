import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Settings, X, Minus, Plus, Users, Volume2, VolumeX } from 'lucide-react';
import { api } from '../../services/api';
import { UserProfile } from '../../types';
import { UserAvatar } from '../MediaFallback';
import { playArcadeTone, playCrashBoom, playWinFanfare } from '../../utils/arcadeAudio';
import { BettingHistoryPanel } from './BettingHistoryPanel';
import { GoldCoinChip } from './GoldCoinChip';
import {
  PremiumChronographTimer,
  PremiumGameSettingsModal,
  PremiumPlayerFooter,
  PremiumRoundResultCard,
} from './PremiumGameKit';

interface CrashRocketGameProps {
  roomId: string;
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
  titleOverride?: string;
}

interface RealLiveBetRow {
  id: string;
  userId: string;
  username: string;
  uniqueUid: string;
  avatarUrl: string;
  bet: number;
  wonCoins: number;
  cashedOut: boolean;
  multiplier: number | null;
  isLive: boolean;
}

const ROUND_SECONDS = 13;

const CRASH_CHIPS = [
  { label: '50K', value: 50_000 },
  { label: '100K', value: 100_000 },
  { label: '500K', value: 500_000 },
  { label: '1M', value: 1_000_000 },
  { label: '5M', value: 5_000_000 },
  { label: '10M', value: 10_000_000 },
] as const;

function formatCrashChip(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(val);
}

const INITIAL_HISTORY = [1.76, 6.82, 3.31, 5.59, 1.5, 1.4, 1.12, 1.04];

function pillStyle(mult: number): string {
  if (mult >= 20) return 'bg-gradient-to-b from-fuchsia-400 via-rose-500 to-amber-400 text-white border-amber-200 shadow-[0_0_8px_rgba(244,63,94,0.65)]';
  if (mult >= 5) return 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 border-amber-100';
  if (mult >= 1.5) return 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 border-emerald-200';
  return 'bg-gradient-to-b from-sky-400 to-blue-600 text-white border-sky-200';
}

/** Official Aviator Biplane Sprite */
const AVIATOR_PLANE_IMG = '/assets/aistudio/file_00000000a14482078ef0bab45adb5742_c8008f17.png';

const AviatorPlaneSprite: React.FC<{ flying: boolean }> = ({ flying }) => (
  <div className="relative flex items-center justify-center select-none pointer-events-none">
    {flying && (
      <div
        aria-hidden="true"
        className="absolute -left-5 top-1/2 -translate-y-1/2 w-16 h-6 rounded-full bg-gradient-to-l from-amber-300 via-rose-500/70 to-transparent blur-md opacity-90 animate-pulse"
      />
    )}
    <img
      src={AVIATOR_PLANE_IMG}
      alt="Aviator Plane"
      draggable={false}
      className={`relative z-10 w-[108px] h-[72px] sm:w-[124px] sm:h-[82px] object-contain transition-transform duration-200 ${
        flying
          ? 'scale-105 drop-shadow-[0_0_20px_rgba(251,191,36,0.75)]'
          : 'drop-shadow-[0_8px_16px_rgba(0,0,0,0.9)]'
      }`}
    />
  </div>
);

export const CrashRocketGame: React.FC<CrashRocketGameProps> = ({
  roomId,
  user,
  onUpdateUser,
  onClose,
  onToast,
  titleOverride,
}) => {
  const [phase, setPhase] = useState<'betting' | 'flying' | 'crashed'>('betting');
  const [roundNumber, setRoundNumber] = useState(497);
  const [countdown, setCountdown] = useState(ROUND_SECONDS);
  const [multiplier, setMultiplier] = useState(1.0);
  const [history, setHistory] = useState<number[]>(INITIAL_HISTORY);
  const [selectedChip, setSelectedChip] = useState<number>(50000);
  const [autoTakeEnabled, setAutoTakeEnabled] = useState(false);
  const [autoTakeTarget, setAutoTakeTarget] = useState(1.2);
  const [soundOn, setSoundOn] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [activeTab, setActiveTab] = useState<'play' | 'history'>('play');
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const [activeBet, setActiveBet] = useState<{
    roundId: string;
    bet: number;
    crashPoint: number;
    cashedOut: boolean;
    wonCoins?: number;
    cashedMult?: number;
  } | null>(null);
  const [statusNote, setStatusNote] = useState('13s Betting Open — Tap 3D chips to stack');
  const [placingBet, setPlacingBet] = useState(false);
  const [collecting, setCollecting] = useState(false);

  const activeBetRef = useRef(activeBet);
  activeBetRef.current = activeBet;
  const betQueueRef = useRef<Promise<void>>(Promise.resolve());
  const autoTakeRef = useRef({ enabled: autoTakeEnabled, target: autoTakeTarget });
  autoTakeRef.current = { enabled: autoTakeEnabled, target: autoTakeTarget };
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const countdownRef = useRef(countdown);
  countdownRef.current = countdown;
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const [liveBets, setLiveBets] = useState<RealLiveBetRow[]>([]);
  const [liveCount, setLiveCount] = useState(0);
  const [livePool, setLivePool] = useState(0);
  const idleRoundCycleRef = useRef<{ sinceHigh: number; nextHighAt: number }>({
    sinceHigh: 0,
    nextHighAt: Math.random() < 0.72 ? 10 + Math.floor(Math.random() * 6) : 8 + Math.floor(Math.random() * 3),
  });

  const refreshLiveBets = useCallback(async () => {
    try {
      const res = await api.getCrashLiveBets();
      setLiveBets(Array.isArray(res.bets) ? res.bets : []);
      setLiveCount(Number(res.activeCount || 0));
      setLivePool(Number(res.totalPool || 0));
    } catch {
      // Keep last known real bets on transient network blip
    }
  }, []);

  useEffect(() => {
    void refreshLiveBets();
    const poll = window.setInterval(() => {
      void refreshLiveBets();
    }, 2500);
    return () => window.clearInterval(poll);
  }, [refreshLiveBets]);

  const pickPreviewCrash = (): number => {
    const st = idleRoundCycleRef.current;
    st.sinceHigh += 1;
    if (st.sinceHigh >= st.nextHighAt) {
      st.sinceHigh = 0;
      st.nextHighAt = Math.random() < 0.72 ? 10 + Math.floor(Math.random() * 6) : 8 + Math.floor(Math.random() * 3);
      const hr = Math.random();
      if (hr < 0.3) return Number((25 + Math.random() * 25).toFixed(2));
      if (hr < 0.65) return Number((24 + Math.random() * 1.5).toFixed(2));
      return Number((20 + Math.random() * 5).toFixed(2));
    }
    const r = Math.random();
    if (r < 0.55) return Number((1.12 + Math.random() * 1.35).toFixed(2));
    if (r < 0.88) return Number((2.5 + Math.random() * 4.5).toFixed(2));
    return Number((7 + Math.random() * 7).toFixed(2));
  };

  useEffect(() => {
    let timerId = 0;
    let zeroHoldId = 0;
    let rafId = 0;

    if (phase === 'betting') {
      const endsAt = Date.now() + ROUND_SECONDS * 1000;
      let lastShown = ROUND_SECONDS;
      countdownRef.current = ROUND_SECONDS;
      setCountdown(ROUND_SECONDS);
      setMultiplier(1.0);
      void refreshLiveBets();
      timerId = window.setInterval(() => {
        const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
        if (rem <= 0) {
          window.clearInterval(timerId);
          countdownRef.current = 0;
          setCountdown(0);
          playArcadeTone(soundOnRef.current, 640, 0.14, 'sawtooth', 0.05);
          zeroHoldId = window.setTimeout(() => {
            if (phaseRef.current === 'betting') setPhase('flying');
          }, 650);
          return;
        }
        if (rem !== lastShown) {
          lastShown = rem;
          countdownRef.current = rem;
          setCountdown(rem);
          if (rem <= 3) playArcadeTone(soundOnRef.current, 420, 0.05);
        }
      }, 200);
      return () => {
        window.clearInterval(timerId);
        if (zeroHoldId) window.clearTimeout(zeroHoldId);
      };
    }

    if (phase === 'flying') {
      const betInfo = activeBetRef.current;
      const targetCrash = betInfo?.crashPoint || pickPreviewCrash();
      const startTime = performance.now();
      let triggeredAuto = false;

      const step = (now: number) => {
        const elapsed = (now - startTime) / 1000;
        const curr = Number(Math.pow(Math.E, 0.19 * elapsed).toFixed(2));

        if (
          !triggeredAuto &&
          autoTakeRef.current.enabled &&
          activeBetRef.current &&
          !activeBetRef.current.cashedOut &&
          curr >= autoTakeRef.current.target &&
          curr <= targetCrash
        ) {
          triggeredAuto = true;
          void handleCollectPrize(autoTakeRef.current.target);
        }

        if (curr >= targetCrash) {
          setMultiplier(targetCrash);
          setHistory((prev) => [targetCrash, ...prev.slice(0, 7)]);
          if (activeBetRef.current && !activeBetRef.current.cashedOut) {
            setStatusNote(`Aviator flew away at ${targetCrash.toFixed(2)}x`);
          }
          setHistoryRefreshKey((k) => k + 1);
          void refreshLiveBets();
          playCrashBoom(soundOnRef.current);
          setPhase('crashed');
          return;
        }
        setMultiplier(curr);
        rafId = requestAnimationFrame(step);
      };

      rafId = requestAnimationFrame(step);
      return () => cancelAnimationFrame(rafId);
    }

    if (phase === 'crashed') {
      timerId = window.setTimeout(() => {
        setActiveBet(null);
        setStatusNote('13s Betting Open — Tap 3D chips to stack');
        setRoundNumber((r) => r + 1);
        setPhase('betting');
      }, 3000);
      return () => window.clearTimeout(timerId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const handlePlaceBet = (chipAmount = selectedChip) => {
    if (phaseRef.current !== 'betting' || countdownRef.current <= 0) return;
    const cleanAmount = Math.max(50_000, Math.min(10_000_000, Math.trunc(Number(chipAmount || 0))));
    setSelectedChip(cleanAmount);

    betQueueRef.current = betQueueRef.current.then(async () => {
      if (phaseRef.current !== 'betting' || countdownRef.current <= 0) return;
      setPlacingBet(true);
      try {
        const res = await api.startCrashRound({
          bet: cleanAmount,
          roomId,
          roundId: activeBetRef.current?.roundId,
        });
        onUpdateUser(res.user);
        const nextActive = {
          roundId: res.roundId,
          bet: res.bet,
          crashPoint: res.crashPoint,
          cashedOut: false,
        };
        activeBetRef.current = nextActive;
        setActiveBet(nextActive);
        setStatusNote(`Bet Stacked: ${res.bet.toLocaleString()} 🪙`);
        playArcadeTone(soundOnRef.current, 540, 0.08);
        void refreshLiveBets();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to place bet';
        setStatusNote(msg);
        onToast(msg);
      } finally {
        setPlacingBet(false);
      }
    });
  };

  const handleCollectPrize = async (overrideMult?: number) => {
    const bet = activeBetRef.current;
    if (!bet || bet.cashedOut || collecting || phaseRef.current !== 'flying') return;
    const cashMult = Number((overrideMult || multiplier).toFixed(2));
    setCollecting(true);
    try {
      const res = await api.cashoutCrashRound({ roundId: bet.roundId, multiplier: cashMult });
      onUpdateUser(res.user);
      setActiveBet((prev) =>
        prev ? { ...prev, cashedOut: true, wonCoins: res.wonCoins, cashedMult: res.multiplier } : prev
      );
      setHistoryRefreshKey((k) => k + 1);
      setStatusNote(`Claimed +${res.wonCoins.toLocaleString()} 🪙 (${res.multiplier.toFixed(2)}x)!`);
      playWinFanfare(soundOn);
      onToast(`Aviator Win! +${res.wonCoins.toLocaleString()} Coins`);
      void refreshLiveBets();
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Plane flew away before cashout!');
    } finally {
      setCollecting(false);
    }
  };

  const otherLiveBets = liveBets.filter((b) => !activeBet || b.id !== activeBet.roundId);
  const displayPlayersCount = Math.max(liveCount, otherLiveBets.length + (activeBet ? 1 : 0));
  const displayTotalPool = Math.max(
    livePool,
    otherLiveBets.reduce((acc, item) => acc + item.bet, 0) + (activeBet?.bet || 0)
  );

  const progressPct = Math.min(1, Math.max(0, Math.log(Math.max(1, multiplier)) / Math.log(50)));
  const rocketBottom = 16 + Math.pow(progressPct, 0.85) * 56;
  const rocketLeft = 18 + progressPct * 54;
  const curveEndX = 24 + progressPct * 185;
  const curveEndY = 185 - Math.pow(progressPct, 0.85) * 125;

  const timerPhase: 'betting' | 'active' | 'win' | 'lose' | 'idle' =
    phase === 'betting'
      ? 'betting'
      : phase === 'flying'
      ? 'active'
      : activeBet?.cashedOut
      ? 'win'
      : activeBet
      ? 'lose'
      : 'idle';

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-3">
      <div
        className="relative w-full max-w-[460px] max-h-[94dvh] rounded-t-3xl sm:rounded-3xl overflow-hidden border-2 border-sky-400/65 text-white flex flex-col select-none"
        style={{
          background: 'linear-gradient(180deg, #0e1e4c 0%, #07102a 55%, #040817 100%)',
          boxShadow: '0 30px 90px rgba(0,0,0,0.95), 0 0 42px rgba(56,189,248,0.22)',
        }}
      >
        {/* Top Aviator Cockpit Header */}
        <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#132963] via-[#1b3882] to-[#132963] border-b border-sky-400/35 flex items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400/30 via-blue-700/60 to-indigo-950 flex items-center justify-center p-0.5 shadow border border-amber-300/65 shrink-0 overflow-hidden">
              <img
                src={AVIATOR_PLANE_IMG}
                alt="Aviator"
                draggable={false}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-xs sm:text-sm font-display font-black uppercase tracking-wide text-sky-50 truncate">
                {titleOverride || 'Aviator'}
              </div>
              <div className="text-[10px] font-bold text-amber-300 tabular-nums truncate">
                🪙 {(user.coins ?? 0).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab((t) => (t === 'history' ? 'play' : 'history'))}
              className={`w-8 h-8 rounded-xl border flex items-center justify-center transition ${
                activeTab === 'history'
                  ? 'bg-amber-400 border-amber-100 text-slate-950'
                  : 'bg-black/50 border-sky-300/40 text-sky-100 hover:bg-black/75'
              }`}
              aria-label="Betting History"
            >
              <Clock className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              className="w-8 h-8 rounded-xl bg-black/50 border border-sky-300/40 text-sky-100 flex items-center justify-center hover:bg-black/75 transition"
              aria-label="Toggle Sound"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="w-8 h-8 rounded-xl bg-black/50 border border-sky-300/40 text-sky-100 flex items-center justify-center hover:bg-black/75 transition"
              aria-label="Game Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-rose-600/80 border border-rose-300/45 text-white flex items-center justify-center hover:bg-rose-500 transition"
              aria-label="Close Game"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {activeTab === 'history' ? (
          <div className="p-4 bg-[#07102a] flex-1 overflow-y-auto min-h-[380px]">
            <BettingHistoryPanel refreshKey={historyRefreshKey} />
          </div>
        ) : (
          <>
            {/* Multiplier History Ticker */}
            <div className="px-2.5 py-1.5 bg-[#060e24] border-b border-sky-400/20 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {history.map((m, idx) => (
                <span
                  key={`${m}_${idx}`}
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-display font-black tabular-nums shrink-0 shadow-sm ${pillStyle(m)}`}
                >
                  {m.toFixed(2)}×
                </span>
              ))}
            </div>

            {/* 3D Radar Mission Arena */}
            <div className="grid grid-cols-12 relative min-h-[250px] flex-1 overflow-hidden">
              {/* Left Real Live Bettors */}
              <div className="col-span-4 bg-[#050b1f] border-r border-sky-400/25 px-2 py-2 flex flex-col justify-between overflow-hidden">
                <div className="flex items-center justify-between text-[10px] font-extrabold text-sky-200 pb-1.5 border-b border-white/10">
                  <span className="flex items-center gap-1">
                    <Users className="w-3 h-3 text-sky-300" /> {displayPlayersCount}
                  </span>
                  <span className="text-amber-300 tabular-nums">{formatCrashChip(displayTotalPool)}</span>
                </div>

                <div className="space-y-1.5 py-1.5 flex-1 overflow-y-auto no-scrollbar max-h-[212px]">
                  {activeBet && (
                    <div className="flex items-center gap-1.5 p-1 rounded-xl bg-amber-500/20 border border-amber-400/55">
                      <UserAvatar
                        src={user.avatarUrl}
                        name={user.username || user.uniqueUid}
                        className="w-6 h-6 shrink-0"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="text-[9px] font-black text-amber-200 truncate">
                          {user.username || user.uniqueUid}
                        </div>
                        <div className="text-[9px] font-extrabold text-emerald-300 tabular-nums truncate">
                          {activeBet.wonCoins
                            ? `+${formatCrashChip(activeBet.wonCoins)}`
                            : `🪙 ${formatCrashChip(activeBet.bet)}`}
                          {activeBet.cashedMult ? ` @${activeBet.cashedMult.toFixed(2)}×` : ''}
                        </div>
                      </div>
                    </div>
                  )}

                  {otherLiveBets.slice(0, activeBet ? 5 : 6).map((p) => (
                    <div
                      key={p.id}
                      className={`flex items-center gap-1.5 p-1 rounded-lg border ${
                        p.isLive
                          ? 'bg-sky-500/15 border-sky-400/40'
                          : 'bg-white/[0.03] border-white/5'
                      }`}
                    >
                      <UserAvatar
                        src={p.avatarUrl}
                        name={p.username || p.uniqueUid}
                        className="w-6 h-6 ring-1 ring-sky-400/50 shrink-0"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="text-[9px] font-bold text-slate-200 truncate">
                          {p.username || p.uniqueUid}
                        </div>
                        <div className="text-[9px] font-extrabold tabular-nums truncate">
                          {p.cashedOut && p.wonCoins > 0 ? (
                            <span className="text-emerald-300">
                              +{formatCrashChip(p.wonCoins)}
                              {p.multiplier ? ` @${p.multiplier.toFixed(2)}×` : ''}
                            </span>
                          ) : (
                            <span className="text-amber-300">
                              🪙 {formatCrashChip(p.bet)}
                              {p.isLive ? ' · LIVE' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}

                  {!activeBet && otherLiveBets.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-center py-6 px-1">
                      <span className="text-[10px] font-bold text-sky-200/70">No live bets yet</span>
                      <span className="text-[9px] text-slate-400 mt-0.5">Place a bet to appear live</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right 3D Orbital Flight Canvas */}
              <div
                className="col-span-8 relative overflow-hidden flex flex-col items-center justify-between p-3"
                style={{
                  background:
                    'radial-gradient(ellipse at 70% 25%, #163075 0%, #0a1740 52%, #04091b 100%)',
                }}
              >
                {/* Perspective Telemetry Grid + Luminous Parabolic Flight Area */}
                <svg
                  viewBox="0 0 260 220"
                  className="pointer-events-none absolute inset-0 w-full h-full"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="flightTrail3d" x1="0%" y1="100%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#38bdf8" />
                      <stop offset="55%" stopColor="#fde047" />
                      <stop offset="100%" stopColor={phase === 'crashed' ? '#fb7185' : '#fef08a'} />
                    </linearGradient>
                    <linearGradient id="flightAreaFill" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor={phase === 'crashed' ? 'rgba(244,63,94,0.38)' : 'rgba(56,189,248,0.34)'} />
                      <stop offset="100%" stopColor="rgba(4,9,27,0)" />
                    </linearGradient>
                  </defs>
                  {/* Subtle Radar Grid */}
                  {[42, 86, 130, 174].map((y) => (
                    <line key={`h_${y}`} x1="0" y1={y} x2="260" y2={y} stroke="rgba(125,211,252,0.1)" strokeWidth="1" strokeDasharray="3 4" />
                  ))}
                  {[52, 104, 156, 208].map((x) => (
                    <line key={`v_${x}`} x1={x} y1="0" x2={x} y2="220" stroke="rgba(125,211,252,0.08)" strokeWidth="1" />
                  ))}
                  {/* Starfield dots */}
                  <circle cx="32" cy="28" r="1.4" fill="#ffffff" opacity="0.7" />
                  <circle cx="218" cy="36" r="1.6" fill="#fde047" opacity="0.8" />
                  <circle cx="176" cy="68" r="1.1" fill="#7dd3fc" opacity="0.75" />
                  <circle cx="88" cy="52" r="1.2" fill="#ffffff" opacity="0.6" />
                  {phase !== 'betting' && (
                    <>
                      <path
                        d={`M 24,185 Q ${24 + progressPct * 95},182 ${curveEndX},${curveEndY} L ${curveEndX},195 L 24,195 Z`}
                        fill="url(#flightAreaFill)"
                      />
                      <path
                        d={`M 24,185 Q ${24 + progressPct * 95},182 ${curveEndX},${curveEndY}`}
                        fill="none"
                        stroke="url(#flightTrail3d)"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                      />
                    </>
                  )}
                </svg>

                <div className="relative z-10 w-full flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-lg bg-black/50 border border-sky-300/30 text-[10px] font-display font-black text-sky-200 tabular-nums">
                    ROUND #{String(roundNumber).padStart(4, '0')}
                  </span>
                  {phase === 'betting' && (
                    <PremiumChronographTimer
                      seconds={countdown}
                      maxSeconds={ROUND_SECONDS}
                      phase={timerPhase}
                      phaseLabel="LAUNCH"
                      size="sm"
                    />
                  )}
                </div>

                {/* Official Aviator Biplane */}
                <div
                  className="pointer-events-none absolute z-10 transition-all duration-100"
                  style={{
                    bottom: phase === 'betting' ? '26px' : `${rocketBottom}%`,
                    left: phase === 'betting' ? '24%' : `${rocketLeft}%`,
                    transform:
                      phase === 'betting'
                        ? 'translate(-50%, 50%) rotate(0deg)'
                        : 'translate(-50%, 50%) rotate(-14deg)',
                  }}
                >
                  {phase === 'crashed' ? (
                    <div className="text-5xl drop-shadow-[0_0_24px_rgba(249,115,22,0.95)] animate-pulse">
                      💥
                    </div>
                  ) : (
                    <AviatorPlaneSprite flying={phase === 'flying'} />
                  )}
                </div>

                {/* Center Telemetry Multiplier */}
                <div className="relative z-20 my-auto text-center">
                  <div
                    className={`font-display font-black text-4xl sm:text-5xl tracking-tight tabular-nums drop-shadow-[0_6px_20px_rgba(0,0,0,0.85)] ${
                      phase === 'crashed'
                        ? 'text-rose-400'
                        : activeBet?.cashedOut
                        ? 'text-emerald-300'
                        : 'text-white'
                    }`}
                  >
                    {multiplier.toFixed(2)}×
                  </div>
                </div>

                <div className="relative z-20 w-full text-center">
                  <div className="inline-block px-3.5 py-1 rounded-xl bg-black/60 border border-sky-300/40 text-[10px] font-extrabold text-sky-100 shadow">
                    {statusNote}
                  </div>
                </div>
              </div>
            </div>

            {/* 3D Casino Chip Betting Console + Launch / Collect + Auto-Take */}
            <div className="px-3 pt-2.5 pb-3 bg-gradient-to-b from-[#0d193d] via-[#071029] to-[#040917] border-t border-sky-400/40 space-y-2">
              {/* Recessed 3D Chip Tray */}
              <div
                className="px-2 py-2 rounded-2xl border border-sky-300/25 shadow-[inset_0_4px_14px_rgba(0,0,0,0.85)]"
                style={{
                  background: 'linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(12,24,60,0.88) 100%)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  {CRASH_CHIPS.map((chip) => (
                    <GoldCoinChip
                      key={chip.label}
                      label={chip.label}
                      selected={selectedChip === chip.value}
                      disabled={phase !== 'betting'}
                      size="xs"
                      onClick={() => {
                        setSelectedChip(chip.value);
                        if (phase === 'betting') handlePlaceBet(chip.value);
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Action Row: Primary Button + Auto Take Stepper */}
              <div className="flex items-center gap-2.5">
                {phase === 'flying' && activeBet && !activeBet.cashedOut ? (
                  <button
                    type="button"
                    disabled={collecting}
                    onClick={() => void handleCollectPrize()}
                    className="flex-1 py-3 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 text-slate-950 font-display font-black text-sm sm:text-base shadow-[0_4px_0_#92400e,0_0_24px_rgba(251,191,36,0.7)] border border-yellow-100 active:translate-y-0.5 transition"
                  >
                    {collecting
                      ? 'Collecting...'
                      : `COLLECT ${Math.floor(activeBet.bet * multiplier).toLocaleString()} 🪙`}
                  </button>
                ) : phase === 'betting' ? (
                  <button
                    type="button"
                    onClick={() => handlePlaceBet(selectedChip)}
                    className="flex-1 py-3 rounded-2xl bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 text-slate-950 font-display font-black text-sm sm:text-base shadow-[0_4px_0_#064e3b,0_0_20px_rgba(16,185,129,0.5)] border border-emerald-200 active:translate-y-0.5 transition"
                  >
                    {activeBet
                      ? `+ STACK ${formatCrashChip(selectedChip)} (${formatCrashChip(activeBet.bet)})`
                      : placingBet
                      ? 'PLACING...'
                      : `PLACE BET (${formatCrashChip(selectedChip)})`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="flex-1 py-3 rounded-2xl bg-slate-800/90 text-slate-400 font-display font-black text-sm border border-slate-600/50"
                  >
                    IN FLIGHT · WAIT NEXT
                  </button>
                )}

                <div className="shrink-0 flex flex-col items-end gap-1">
                  <button
                    type="button"
                    onClick={() => setAutoTakeEnabled((v) => !v)}
                    className="flex items-center gap-1.5 text-[11px] font-extrabold text-sky-100"
                  >
                    <span
                      className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                        autoTakeEnabled
                          ? 'bg-emerald-400 border-emerald-200'
                          : 'bg-black/60 border-sky-400/60'
                      }`}
                    >
                      {autoTakeEnabled && <span className="w-1.5 h-1.5 rounded-sm bg-slate-950" />}
                    </span>
                    <span>Auto Take</span>
                  </button>

                  <div className="flex items-center rounded-xl bg-black/60 border border-sky-300/45 overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setAutoTakeTarget((v) => {
                          const step = v > 15 ? 1 : v > 5 ? 0.5 : 0.1;
                          return Number(Math.max(1.1, v - step).toFixed(2));
                        })
                      }
                      className="px-2 py-1 bg-sky-500/25 hover:bg-sky-500/45 text-white"
                      aria-label="Decrease auto take multiplier"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="px-2 text-xs font-display font-black text-amber-200 tabular-nums">
                      {autoTakeTarget.toFixed(2)}×
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setAutoTakeTarget((v) => {
                          const step = v >= 15 ? 1 : v >= 5 ? 0.5 : 0.1;
                          return Number(Math.min(50, v + step).toFixed(2));
                        })
                      }
                      className="px-2 py-1 bg-sky-500/25 hover:bg-sky-500/45 text-white"
                      aria-label="Increase auto take multiplier"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>

              <PremiumPlayerFooter
                user={user}
                totalBet={activeBet?.bet || 0}
                compactFormat={formatCrashChip}
              />
            </div>
          </>
        )}

        <PremiumRoundResultCard
          open={phase === 'crashed' || Boolean(activeBet?.cashedOut)}
          gameName="Aviator"
          outcomeTitle={
            activeBet?.cashedOut
              ? `✈️ CASHOUT @${(activeBet.cashedMult || multiplier).toFixed(2)}×`
              : `✈️ FLEW AWAY @${multiplier.toFixed(2)}×`
          }
          wonCoins={activeBet?.cashedOut ? activeBet.wonCoins || 0 : 0}
          betCoins={activeBet?.bet || 0}
          user={user}
        />

        <PremiumGameSettingsModal
          open={showSettings}
          onClose={() => setShowSettings(false)}
          gameTitle="Aviator"
          soundOn={soundOn}
          onToggleSound={() => setSoundOn((s) => !s)}
          payouts={[
            { label: 'Max Sky Multiplier', payout: '50.00×', highlight: true },
            { label: 'Auto-Cashout Range', payout: '1.10× – 50×' },
            { label: 'Chip Denominations', payout: '50K – 10M' },
          ]}
          rules={[
            'Tap any 3D chip during the 13s takeoff countdown to stack your Aviator bet.',
            'Tap COLLECT before the Aviator plane flies away to lock in your live multiplier.',
            'Enable Auto Take to automatically collect your prize at your chosen target.',
          ]}
        />
      </div>
    </div>
  );
};
