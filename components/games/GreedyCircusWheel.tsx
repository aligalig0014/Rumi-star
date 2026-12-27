import React, { useEffect, useRef, useState } from 'react';
import { Clock, Settings, Volume2, VolumeX, X, Crown } from 'lucide-react';
import { UserProfile } from '../../types';
import { playArcadeTone, playWinFanfare } from '../../utils/arcadeAudio';
import { useSyncedLiveGame } from '../../hooks/useSyncedLiveGame';
import { BettingHistoryPanel } from './BettingHistoryPanel';
import {
  PremiumBetDock,
  PremiumChronographTimer,
  PremiumGameSettingsModal,
  PremiumRoundResultCard,
} from './PremiumGameKit';

interface GreedyCircusWheelProps {
  roomId: string;
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
  titleOverride?: string;
}

interface WheelAnimal {
  id: string;
  name: string;
  emoji: string;
  basicMult: number;
  advMult: number;
  angleDeg: number;
  group: 'salad' | 'meat';
}

const WHEEL_ANIMALS: WheelAnimal[] = [
  { id: 'rabbit', name: 'Rabbit', emoji: '🐰', basicMult: 5, advMult: 5, angleDeg: 0, group: 'salad' },
  { id: 'monkey', name: 'Monkey', emoji: '🐵', basicMult: 5, advMult: 5, angleDeg: 45, group: 'salad' },
  { id: 'sheep', name: 'Sheep', emoji: '🐑', basicMult: 5, advMult: 5, angleDeg: 90, group: 'salad' },
  { id: 'horse', name: 'Horse', emoji: '🐴', basicMult: 5, advMult: 5, angleDeg: 135, group: 'salad' },
  { id: 'wolf', name: 'Wolf', emoji: '🐺', basicMult: 10, advMult: 12, angleDeg: 180, group: 'meat' },
  { id: 'bear', name: 'Bear', emoji: '🐻', basicMult: 15, advMult: 18, angleDeg: 225, group: 'meat' },
  { id: 'tiger', name: 'Tiger', emoji: '🐯', basicMult: 25, advMult: 30, angleDeg: 270, group: 'meat' },
  { id: 'lion', name: 'Lion', emoji: '🦁', basicMult: 45, advMult: 55, angleDeg: 315, group: 'meat' },
];

const ROUND_SECONDS = 13;

const CHIPS = [
  { label: '50K', value: 50_000 },
  { label: '100K', value: 100_000 },
  { label: '500K', value: 500_000 },
  { label: '1M', value: 1_000_000 },
  { label: '5M', value: 5_000_000 },
  { label: '10M', value: 10_000_000 },
] as const;

const INITIAL_RESULTS = ['rabbit', 'rabbit', 'monkey', 'rabbit', 'rabbit', 'tiger', 'sheep', 'tiger', 'horse', 'sheep'];

function formatShort(val: number): string {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(val);
}

export const GreedyCircusWheel: React.FC<GreedyCircusWheelProps> = ({
  roomId,
  user,
  onUpdateUser,
  onClose,
  onToast,
  titleOverride,
}) => {
  const {
    state: syncedState,
    remainingSec,
    lastBets,
    placeBet,
  } = useSyncedLiveGame({
    gameKey: 'wheel',
    roomId,
    userId: user.id,
    user,
    onUpdateUser,
    onToast,
  });

  const [mode, setMode] = useState<'basic' | 'advanced'>('basic');
  const [selectedChip, setSelectedChip] = useState<number>(50000);
  const [spotlightIndex, setSpotlightIndex] = useState<number>(0);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const [lastRoundSummary, setLastRoundSummary] = useState<{
    betCoins: number;
    wonCoins: number;
    netCoins: number;
    status: 'win' | 'lose' | 'idle';
  } | null>(null);
  const [todayWin, setTodayWin] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [statusBanner, setStatusBanner] = useState('');
  const [jackpotNum, setJackpotNum] = useState(6363904251);
  const [activeTab, setActiveTab] = useState<'play' | 'history'>('play');
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const animatedRoundRef = useRef<number>(0);
  const settledRoundRef = useRef<number>(0);
  const lastBeepSecRef = useRef<number>(-1);
  const mountedRef = useRef(true);
  const timeoutsRef = useRef<number[]>([]);

  const clearScheduledTimeouts = () => {
    timeoutsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutsRef.current = [];
  };

  const scheduleTimeout = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timeoutsRef.current = timeoutsRef.current.filter((t) => t !== id);
      if (mountedRef.current) fn();
    }, ms);
    timeoutsRef.current.push(id);
    return id;
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearScheduledTimeouts();
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setJackpotNum((n) => n + Math.floor(Math.random() * 480 + 120));
    }, 900);
    return () => window.clearInterval(id);
  }, []);

  const roundNumber = syncedState?.roundNumber ?? 1800;
  const phase = syncedState?.phase ?? 'betting';
  const betSeconds = remainingSec;
  const bets = syncedState?.myBets ?? {};
  const results =
    syncedState?.history && syncedState.history.length > 0
      ? syncedState.history
      : INITIAL_RESULTS;
  const totalBet = (Object.values(bets) as number[]).reduce((s, v) => s + Number(v || 0), 0);
  const lastBetSum = Object.values(lastBets).reduce<number>((s, v) => s + Number(v || 0), 0);

  useEffect(() => {
    if (phase !== 'betting') {
      lastBeepSecRef.current = -1;
      return;
    }
    if (betSeconds <= 3 && betSeconds > 0 && lastBeepSecRef.current !== betSeconds) {
      lastBeepSecRef.current = betSeconds;
      if (soundOnRef.current) playArcadeTone(true, 620, 0.05, 'sine', 0.05);
    }
  }, [phase, betSeconds]);

  useEffect(() => {
    if (!syncedState) return;
    if (syncedState.phase === 'betting') {
      clearScheduledTimeouts();
      setWinnerId(null);
      setLastRoundSummary(null);
      setStatusBanner('');
      return;
    }

    const res = syncedState.currentResult;
    if (!res) return;
    const settledWinner = res.winnerId;
    const targetIdx = Math.max(0, WHEEL_ANIMALS.findIndex((a) => a.id === settledWinner));

    if (syncedState.phase === 'spinning' && animatedRoundRef.current !== syncedState.roundNumber) {
      animatedRoundRef.current = syncedState.roundNumber;
      clearScheduledTimeouts();
      setWinnerId(null);
      setLastRoundSummary(null);
      setStatusBanner('');
      if (soundOnRef.current) playArcadeTone(true, 880, 0.08, 'triangle', 0.07);

      const totalSteps = 24 + targetIdx;
      let step = 0;

      const advanceSpotlight = () => {
        step += 1;
        setSpotlightIndex(step % WHEEL_ANIMALS.length);
        playArcadeTone(soundOnRef.current, 520 + (step % 4) * 55, 0.04, 'sine', 0.04);
        if (step >= totalSteps) return;
        const progress = step / totalSteps;
        const delay = progress < 0.55 ? 60 : progress < 0.8 ? 95 : 145 + Math.round((progress - 0.8) * 260);
        scheduleTimeout(advanceSpotlight, delay);
      };

      scheduleTimeout(advanceSpotlight, 60);
    }

    if (syncedState.phase === 'result' && settledRoundRef.current !== syncedState.roundNumber) {
      settledRoundRef.current = syncedState.roundNumber;
      clearScheduledTimeouts();
      setSpotlightIndex(targetIdx);
      setWinnerId(settledWinner);

      const betSum = syncedState.myPayout?.betCoins ?? 0;
      const wonAmount = syncedState.myPayout?.wonCoins ?? 0;

      setLastRoundSummary(
        betSum > 0
          ? {
              betCoins: betSum,
              wonCoins: wonAmount,
              netCoins: wonAmount - betSum,
              status: wonAmount > 0 ? 'win' : 'lose',
            }
          : { betCoins: 0, wonCoins: 0, netCoins: 0, status: 'idle' }
      );

      if (betSum > 0) {
        setHistoryRefreshKey((k) => k + 1);
      }

      if (wonAmount > 0) {
        setTodayWin((w) => w + wonAmount);
        setStatusBanner(
          settledWinner === 'salad'
            ? `🥗 SALAD ALL WIN! +${wonAmount.toLocaleString()} Coins`
            : settledWinner === 'meat'
            ? `🥩 MEAT ALL WIN! +${wonAmount.toLocaleString()} Coins`
            : `WON +${wonAmount.toLocaleString()} Coins!`
        );
        playWinFanfare(soundOnRef.current);
        onToastRef.current(`Greedy Circus Winner! +${wonAmount.toLocaleString()} Coins`);
      } else if (betSum > 0) {
        const winName =
          settledWinner === 'salad'
            ? '🥗 Salad Side'
            : settledWinner === 'meat'
            ? '🥩 Meat Side'
            : WHEEL_ANIMALS[targetIdx]?.name || settledWinner;
        setStatusBanner(`LOSE -${betSum.toLocaleString()} Coins • ${winName} won`);
        playArcadeTone(soundOnRef.current, 260, 0.14);
      } else {
        playArcadeTone(soundOnRef.current, 480, 0.1);
      }
    }
  }, [syncedState]);

  const placeChipOn = (targetId: string) => {
    if (phase !== 'betting' || betSeconds <= 0) return;
    if (user.coins < selectedChip) {
      onToast('Insufficient coins for this chip!');
      return;
    }
    playArcadeTone(soundOn, 660, 0.05);
    void placeBet({ [targetId]: selectedChip }, mode);
  };

  const handleRepeatBet = () => {
    if (phase !== 'betting' || betSeconds <= 0 || lastBetSum <= 0) return;
    if (user.coins < lastBetSum) {
      onToast('Insufficient coins to repeat last bet!');
      return;
    }
    playArcadeTone(soundOn, 740, 0.06);
    void placeBet(lastBets, mode);
  };

  const timerPhase: 'betting' | 'active' | 'win' | 'lose' | 'idle' =
    phase === 'betting'
      ? 'betting'
      : phase === 'spinning'
      ? 'active'
      : lastRoundSummary?.status === 'win'
      ? 'win'
      : lastRoundSummary?.status === 'lose'
      ? 'lose'
      : 'idle';

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-3">
      <div
        className="relative w-full max-w-[440px] max-h-[94dvh] rounded-t-3xl sm:rounded-3xl overflow-hidden border-2 border-amber-400/75 text-white flex flex-col select-none"
        style={{
          background: 'linear-gradient(180deg, #1a1138 0%, #100926 56%, #070414 100%)',
          boxShadow: '0 30px 90px rgba(0,0,0,0.95), 0 0 42px rgba(251,191,36,0.2)',
        }}
      >
        {/* Top Royal Header */}
        <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#24164d] via-[#321e68] to-[#24164d] border-b border-amber-400/30 flex items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-200 via-amber-400 to-orange-600 text-slate-950 flex items-center justify-center shadow border border-yellow-100/80 shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-xs sm:text-sm font-display font-black uppercase tracking-wide text-amber-100 truncate">
                {titleOverride || 'Greedy Circus 3D'}
              </div>
              <div className="text-[9px] font-black text-amber-300/85 tabular-nums truncate">
                JACKPOT {jackpotNum.toLocaleString()}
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
                  : 'bg-black/50 border-amber-300/40 text-amber-200 hover:bg-black/75'
              }`}
              aria-label="Betting History"
            >
              <Clock className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              className="w-8 h-8 rounded-xl bg-black/50 border border-amber-300/40 text-amber-200 flex items-center justify-center hover:bg-black/75 transition"
              aria-label="Sound"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="w-8 h-8 rounded-xl bg-black/50 border border-amber-300/40 text-amber-200 flex items-center justify-center hover:bg-black/75 transition"
              aria-label="Game Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-rose-600/80 border border-rose-300/45 text-white flex items-center justify-center hover:bg-rose-500 transition"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {activeTab === 'history' ? (
          <div className="p-4 bg-[#0d0720] flex-1 overflow-y-auto min-h-[380px]">
            <BettingHistoryPanel refreshKey={historyRefreshKey} />
          </div>
        ) : (
          <>
            <div
              className="flex-1 overflow-y-auto px-3 pt-2 pb-1.5 space-y-1.5"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 35%, rgba(124,58,237,0.28) 0%, rgba(13,7,32,0.96) 65%, #070414 100%)',
              }}
            >
              {/* Mode Toggle + Today Win Pill */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex p-0.5 rounded-xl bg-black/55 border border-amber-400/30 shadow-inner">
                  <button
                    type="button"
                    onClick={() => setMode('basic')}
                    className={`px-3 py-1 rounded-lg text-[10px] font-display font-black uppercase tracking-wider transition ${
                      mode === 'basic'
                        ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Basic (45×)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('advanced')}
                    className={`px-3 py-1 rounded-lg text-[10px] font-display font-black uppercase tracking-wider transition ${
                      mode === 'advanced'
                        ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    VIP (55×)
                  </button>
                </div>

                <div className="px-2.5 py-1 rounded-xl bg-black/55 border border-amber-400/35 text-[10px] font-display font-black text-amber-200 tabular-nums">
                  WIN <span className="text-emerald-300 ml-1">{todayWin.toLocaleString()}</span>
                </div>
              </div>

              {/* 3D GRAND CARNIVAL FERRIS WHEEL STAGE */}
              <div className="relative mx-auto w-full max-w-[356px] h-[278px] flex items-center justify-center">
                {/* Metallic Gold Spokes & Bezel */}
                <svg
                  viewBox="0 0 280 280"
                  className="pointer-events-none absolute w-[258px] h-[258px]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="circusRimGold" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#fef08a" />
                      <stop offset="50%" stopColor="#d97706" />
                      <stop offset="100%" stopColor="#fde047" />
                    </linearGradient>
                  </defs>
                  <circle cx="140" cy="140" r="103" fill="none" stroke="url(#circusRimGold)" strokeWidth="6" opacity="0.7" />
                  <circle cx="140" cy="140" r="95" fill="none" stroke="#fde047" strokeWidth="1.2" strokeDasharray="4 6" opacity="0.55" />
                  {WHEEL_ANIMALS.map((a) => {
                    const rad = ((a.angleDeg - 90) * Math.PI) / 180;
                    const x2 = 140 + Math.cos(rad) * 102;
                    const y2 = 140 + Math.sin(rad) * 102;
                    return (
                      <line
                        key={a.id}
                        x1="140"
                        y1="140"
                        x2={x2}
                        y2={y2}
                        stroke="#b45309"
                        strokeWidth="3.5"
                        opacity="0.7"
                      />
                    );
                  })}
                </svg>

                {/* 8 Sculpted 3D Royal Animal Medallions */}
                {WHEEL_ANIMALS.map((animal, idx) => {
                  const rad = ((animal.angleDeg - 90) * Math.PI) / 180;
                  const radius = 100;
                  const offsetX = Math.cos(rad) * radius;
                  const offsetY = Math.sin(rad) * radius;
                  const mult = mode === 'advanced' ? animal.advMult : animal.basicMult;
                  const isHighlighted =
                    (phase === 'spinning' && spotlightIndex === idx) ||
                    (phase === 'result' &&
                      (winnerId === animal.id ||
                        (winnerId === 'salad' && animal.group === 'salad') ||
                        (winnerId === 'meat' && animal.group === 'meat')));
                  const betOnPod = bets[animal.id] || 0;
                  const isHighTier = mult >= 15;

                  return (
                    <button
                      key={animal.id}
                      type="button"
                      onClick={() => placeChipOn(animal.id)}
                      style={{
                        transform: `translate(${offsetX}px, ${offsetY}px)`,
                      }}
                      className={`absolute z-10 w-[62px] h-[62px] rounded-full p-1 border-2 flex flex-col items-center justify-center transition-colors duration-100 ${
                        isHighlighted
                          ? 'bg-gradient-to-b from-amber-200 via-yellow-400 to-amber-600 border-white ring-4 ring-amber-300/90 z-20 shadow-[0_0_28px_rgba(253,224,71,0.98)]'
                          : betOnPod > 0
                          ? 'bg-gradient-to-b from-[#2f1d69] to-[#12082e] border-emerald-300 ring-2 ring-emerald-400/70 shadow-[0_4px_0_#064e3b,0_0_14px_rgba(16,185,129,0.35)]'
                          : isHighTier
                          ? 'bg-gradient-to-b from-[#4c1659] via-[#240a30] to-[#100419] border-amber-300/85 shadow-[0_4px_0_#090312,0_8px_16px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.2)] hover:border-amber-200'
                          : 'bg-gradient-to-b from-[#281d5c] via-[#150f36] to-[#0b0720] border-amber-300/50 shadow-[0_4px_0_#090312,0_8px_16px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.18)] hover:border-amber-200'
                      }`}
                    >
                      <span className="text-[22px] leading-none drop-shadow-[0_3px_4px_rgba(0,0,0,0.8)]">
                        {animal.emoji}
                      </span>
                      <span
                        className={`mt-0.5 px-1.5 py-[1px] rounded-full font-display font-black text-[9.5px] leading-none ${
                          isHighlighted
                            ? 'bg-slate-950 text-amber-200'
                            : isHighTier
                            ? 'bg-gradient-to-r from-amber-300 to-orange-500 text-slate-950'
                            : 'bg-black/65 text-amber-200 border border-amber-300/35'
                        }`}
                      >
                        ×{mult}
                      </span>
                      {betOnPod > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full bg-gradient-to-b from-emerald-300 to-emerald-500 border border-white text-[8.5px] font-black text-slate-950 shadow">
                          {formatShort(betOnPod)}
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* 3D Chronograph Hub in Center */}
                <div className="relative z-20">
                  <PremiumChronographTimer
                    seconds={betSeconds}
                    maxSeconds={ROUND_SECONDS}
                    phase={timerPhase}
                    phaseLabel={phase === 'betting' ? 'BET' : phase === 'spinning' ? 'SPIN' : 'WIN'}
                    centerContent={
                      phase === 'result' && winnerId ? (
                        <span className="text-2xl leading-none">
                          {WHEEL_ANIMALS.find((a) => a.id === winnerId)?.emoji}
                        </span>
                      ) : undefined
                    }
                    size="lg"
                  />
                </div>

                {/* Left Salad Group 3D Pedestal */}
                <button
                  type="button"
                  onClick={() => placeChipOn('salad')}
                  className={`absolute left-1 bottom-1 z-20 flex flex-col items-center transition active:scale-95 ${
                    bets.salad ? 'scale-105' : ''
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-b from-emerald-700 to-emerald-950 border-2 border-emerald-300/80 flex items-center justify-center text-2xl shadow-[0_4px_0_#022c22,0_8px_16px_rgba(0,0,0,0.7)] relative">
                    🥗
                    {bets.salad ? (
                      <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-md bg-emerald-400 text-slate-950 text-[9px] font-black shadow">
                        {formatShort(bets.salad)}
                      </span>
                    ) : null}
                  </div>
                  <span className="-mt-1.5 px-2 py-0.5 rounded-md bg-gradient-to-b from-amber-200 to-amber-500 text-slate-950 text-[9px] font-display font-black shadow">
                    SALAD ×2
                  </span>
                </button>

                {/* Right Meat Group 3D Pedestal */}
                <button
                  type="button"
                  onClick={() => placeChipOn('meat')}
                  className={`absolute right-1 bottom-1 z-20 flex flex-col items-center transition active:scale-95 ${
                    bets.meat ? 'scale-105' : ''
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-b from-rose-700 to-rose-950 border-2 border-rose-300/80 flex items-center justify-center text-2xl shadow-[0_4px_0_#4c0519,0_8px_16px_rgba(0,0,0,0.7)] relative">
                    🍖
                    {bets.meat ? (
                      <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-md bg-rose-400 text-slate-950 text-[9px] font-black shadow">
                        {formatShort(bets.meat)}
                      </span>
                    ) : null}
                  </div>
                  <span className="-mt-1.5 px-2 py-0.5 rounded-md bg-gradient-to-b from-amber-200 to-amber-500 text-slate-950 text-[9px] font-display font-black shadow">
                    MEAT ×2
                  </span>
                </button>
              </div>

              <div className="min-h-[16px] text-center text-[11px] font-display font-black text-amber-300 truncate">
                {statusBanner || ''}
              </div>

              {/* Bottom Result Strip */}
              <div className="px-2.5 py-1.5 rounded-2xl bg-black/50 border border-amber-400/25 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/40 text-[9px] font-black uppercase text-amber-200 shrink-0">
                  Recent
                </span>
                {results.map((rId, idx) => {
                  const anim = WHEEL_ANIMALS.find((a) => a.id === rId);
                  return (
                    <div
                      key={`${rId}_${idx}`}
                      className="relative w-7 h-7 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center text-base shrink-0"
                    >
                      {idx === 0 && (
                        <span className="absolute -top-1 -left-1 px-1 rounded bg-rose-600 text-[7px] font-black text-white">
                          NEW
                        </span>
                      )}
                      {anim?.emoji || '🐰'}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3D Casino Chip Betting Dock + Instant Spin Button */}
            <PremiumBetDock
              chips={CHIPS}
              selectedChip={selectedChip}
              onSelectChip={(val) => {
                playArcadeTone(soundOn, 600, 0.04);
                setSelectedChip(val);
              }}
              disabled={phase !== 'betting'}
              user={user}
              totalBet={totalBet}
              chipSize="xs"
              accent="gold"
              onRebet={handleRepeatBet}
              canRebet={lastBetSum > 0}
              onDouble={() => {
                if (phase !== 'betting' || betSeconds <= 0 || totalBet <= 0) return;
                if (totalBet > user.coins) {
                  onToast('Insufficient coins to double!');
                  return;
                }
                playArcadeTone(soundOn, 780, 0.06);
                void placeBet(bets, mode);
              }}
              canDouble={totalBet > 0 && totalBet <= user.coins}
              compactFormat={formatShort}
              rightSlot={
                <span className="h-7 px-2.5 rounded-xl bg-black/55 border border-amber-300/40 text-amber-200 font-display font-black text-[10px] uppercase tracking-wider inline-flex items-center tabular-nums">
                  LIVE #{roundNumber}
                </span>
              }
            />
          </>
        )}

        <PremiumRoundResultCard
          open={phase === 'result' && Boolean(lastRoundSummary)}
          gameName="Greedy Circus"
          outcomeTitle={(() => {
            const winAnimal = WHEEL_ANIMALS.find((a) => a.id === winnerId);
            if (!winAnimal) return 'GREEDY CIRCUS';
            const mult = mode === 'advanced' ? winAnimal.advMult : winAnimal.basicMult;
            return `${winAnimal.emoji} ${winAnimal.name.toUpperCase()} · ×${mult}`;
          })()}
          wonCoins={lastRoundSummary?.wonCoins ?? 0}
          betCoins={lastRoundSummary?.betCoins ?? 0}
          user={user}
        />

        <PremiumGameSettingsModal
          open={showSettings}
          onClose={() => setShowSettings(false)}
          gameTitle="Greedy Circus 3D"
          soundOn={soundOn}
          onToggleSound={() => setSoundOn((s) => !s)}
          payouts={[
            { label: '🦁 Lion King', payout: mode === 'advanced' ? '55×' : '45×', highlight: true },
            { label: '🐯 Royal Tiger', payout: mode === 'advanced' ? '30×' : '25×', highlight: true },
            { label: '🐻 Grizzly Bear', payout: mode === 'advanced' ? '18×' : '15×' },
            { label: '🐺 Silver Wolf', payout: mode === 'advanced' ? '12×' : '10×' },
            { label: '🐰🐵🐑🐴 Salad Herd', payout: '5× each' },
            { label: '🥗 Salad / 🍖 Meat', payout: '2× Group' },
          ]}
          rules={[
            'Pick a 3D casino chip and place bets on any animal medallion or Salad/Meat group.',
            'Switch between Basic (45× max) and VIP (55× max) modes anytime before spin.',
            'Tap Spin Now or wait for the 13s central chronograph to launch the wheel.',
          ]}
        />
      </div>
    </div>
  );
};
