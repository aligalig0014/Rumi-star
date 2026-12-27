import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ClipboardList,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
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

interface Fruit77WheelGameProps {
  roomId: string;
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
  titleOverride?: string;
}

type FruitChoice = 'watermelon' | '77' | 'plum';

interface WheelSlice {
  index: number;
  id: FruitChoice;
  bg: string;
}

// 9 slices clockwise from 12 o'clock (40° each)
const WHEEL_SLICES: WheelSlice[] = [
  { index: 0, id: 'plum', bg: '#1e1b66' },
  { index: 1, id: 'watermelon', bg: '#0d6eb8' },
  { index: 2, id: 'plum', bg: '#1e1b66' },
  { index: 3, id: '77', bg: '#be185d' },
  { index: 4, id: 'watermelon', bg: '#0d6eb8' },
  { index: 5, id: 'plum', bg: '#1e1b66' },
  { index: 6, id: 'watermelon', bg: '#0d6eb8' },
  { index: 7, id: 'plum', bg: '#1e1b66' },
  { index: 8, id: 'watermelon', bg: '#0d6eb8' },
];

const SLICE_DEG = 360 / WHEEL_SLICES.length; // 40 deg

const CHIPS = [
  { label: '50K', value: 50_000 },
  { label: '100K', value: 100_000 },
  { label: '500K', value: 500_000 },
  { label: '1M', value: 1_000_000 },
  { label: '5M', value: 5_000_000 },
  { label: '10M', value: 10_000_000 },
] as const;

const INITIAL_HISTORY: FruitChoice[] = [
  'plum',
  'plum',
  'watermelon',
  'plum',
  'plum',
  'watermelon',
  '77',
  'plum',
  'watermelon',
];

function formatCompact(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(v);
}

const WATERMELON_IMG = '/assets/aistudio/file_000000008b98820bab21a9c9961e5f49_d2f30a54.png';
const PLUM_IMG = '/assets/aistudio/file_0000000025a48211b3a3780508ba3ff0_88215b93.png';

const WatermelonArt: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <img
    src={WATERMELON_IMG}
    alt="Watermelon"
    draggable={false}
    className={`${className} object-contain select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]`}
  />
);

const PlumArt: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <img
    src={PLUM_IMG}
    alt="Plum"
    draggable={false}
    className={`${className} object-contain select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]`}
  />
);

const Lucky77Art: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 72 56" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="sevenFill3d" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#f472b6" />
        <stop offset="50%" stopColor="#db2777" />
        <stop offset="100%" stopColor="#9d174d" />
      </linearGradient>
      <linearGradient id="sevenStroke3d" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="100%" stopColor="#f59e0b" />
      </linearGradient>
    </defs>
    <path d="M8 10H36L21 48H11L23 19H8V10Z" fill="url(#sevenFill3d)" stroke="url(#sevenStroke3d)" strokeWidth="3" strokeLinejoin="round" />
    <path d="M34 10H64L48 48H38L50 19H34V10Z" fill="url(#sevenFill3d)" stroke="url(#sevenStroke3d)" strokeWidth="3" strokeLinejoin="round" />
  </svg>
);

const FruitArtByType: React.FC<{ type: FruitChoice; className?: string }> = ({ type, className }) => {
  if (type === 'watermelon') return <WatermelonArt className={className} />;
  if (type === '77') return <Lucky77Art className={className} />;
  return <PlumArt className={className} />;
};

function createSlicePath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const startRad = ((startDeg - 90) * Math.PI) / 180;
  const endRad = ((endDeg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
}

export const Fruit77WheelGame: React.FC<Fruit77WheelGameProps> = ({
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
    gameKey: 'fruit77',
    roomId,
    userId: user.id,
    user,
    onUpdateUser,
    onToast,
  });

  const [selectedChip, setSelectedChip] = useState<number>(100000);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [winningSliceIdx, setWinningSliceIdx] = useState<number | null>(null);
  const [roundSummary, setRoundSummary] = useState<{
    winnerId: FruitChoice;
    bonusFruits: Array<'watermelon' | 'plum'>;
    betCoins: number;
    wonCoins: number;
    netCoins: number;
    status: 'win' | 'lose' | 'idle';
  } | null>(null);

  const [soundOn, setSoundOn] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [errorBanner, setErrorBanner] = useState('');

  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const rotationRef = useRef(wheelRotation);
  rotationRef.current = wheelRotation;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const animatedRoundRef = useRef<number>(0);
  const settledRoundRef = useRef<number>(0);
  const lastBeepSecRef = useRef<number>(-1);
  const mountedRef = useRef(true);
  const timeoutsRef = useRef<number[]>([]);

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
      timeoutsRef.current.forEach((id) => window.clearTimeout(id));
      timeoutsRef.current = [];
    };
  }, []);

  const roundNumber = syncedState?.roundNumber ?? 2200;
  const phase = syncedState?.phase ?? 'betting';
  const betSeconds = remainingSec;
  const bets: Record<FruitChoice, number> = {
    watermelon: Number(syncedState?.myBets?.watermelon || 0),
    '77': Number(syncedState?.myBets?.['77'] || 0),
    plum: Number(syncedState?.myBets?.plum || 0),
  };
  const poolTotals: Record<FruitChoice, number> = {
    watermelon: Number(syncedState?.poolTotals?.watermelon || 0),
    '77': Number(syncedState?.poolTotals?.['77'] || 0),
    plum: Number(syncedState?.poolTotals?.plum || 0),
  };
  const resultHistory: FruitChoice[] =
    syncedState?.history && syncedState.history.length > 0
      ? (syncedState.history as FruitChoice[])
      : INITIAL_HISTORY;
  const totalBet = bets.watermelon + bets['77'] + bets.plum;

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
      setWinningSliceIdx(null);
      setRoundSummary(null);
      return;
    }

    const res = syncedState.currentResult;
    if (!res) return;
    const settledSliceIdx = typeof res.sliceIndex === 'number' ? res.sliceIndex : 0;

    if (syncedState.phase === 'spinning' && animatedRoundRef.current !== syncedState.roundNumber) {
      animatedRoundRef.current = syncedState.roundNumber;
      setWinningSliceIdx(null);
      setRoundSummary(null);
      setErrorBanner('');

      if (soundOnRef.current) playArcadeTone(true, 880, 0.08, 'triangle', 0.07);

      const currentRot = rotationRef.current;
      const currentMod = ((currentRot % 360) + 360) % 360;
      const targetMod = (360 - ((settledSliceIdx * SLICE_DEG) % 360)) % 360;
      const delta = (targetMod - currentMod + 360) % 360;
      const nextRotation = currentRot + 360 * 6 + delta;

      window.requestAnimationFrame(() => {
        if (mountedRef.current) setWheelRotation(nextRotation);
      });

      const tickTimes = [140, 290, 460, 660, 900, 1180, 1520, 1920, 2380, 2920];
      tickTimes.forEach((ms, idx) => {
        scheduleTimeout(() => {
          playArcadeTone(soundOnRef.current, 500 + (idx % 3) * 70, 0.035, 'triangle', 0.035);
        }, ms);
      });
    }

    if (syncedState.phase === 'result' && settledRoundRef.current !== syncedState.roundNumber) {
      settledRoundRef.current = syncedState.roundNumber;

      if (animatedRoundRef.current !== syncedState.roundNumber) {
        animatedRoundRef.current = syncedState.roundNumber;
        const targetMod = (360 - ((settledSliceIdx * SLICE_DEG) % 360)) % 360;
        setWheelRotation(targetMod);
      }

      const settledWinner = res.winnerId as FruitChoice;
      const settledBonusFruits = Array.isArray(res.bonusFruits) ? res.bonusFruits : [];
      const betCoins = syncedState.myPayout?.betCoins ?? 0;
      const wonCoins = syncedState.myPayout?.wonCoins ?? 0;
      const status: 'win' | 'lose' | 'idle' =
        betCoins === 0 ? 'idle' : wonCoins > 0 ? 'win' : 'lose';

      setWinningSliceIdx(settledSliceIdx);
      setRoundSummary({
        winnerId: settledWinner,
        bonusFruits: settledBonusFruits,
        betCoins,
        wonCoins,
        netCoins: wonCoins - betCoins,
        status,
      });

      if (betCoins > 0) {
        setHistoryRefreshKey((k) => k + 1);
      }

      if (wonCoins > 0) {
        playWinFanfare(soundOnRef.current);
        const bonusNote =
          settledWinner === '77' && settledBonusFruits.length > 0
            ? ` + ${settledBonusFruits.map((b) => (b === 'watermelon' ? 'Watermelon' : 'Plum')).join(' & ')} Bonus!`
            : '';
        onToastRef.current(`77 Lucky WON +${wonCoins.toLocaleString()} Coins!${bonusNote}`);
      } else if (betCoins > 0) {
        playArcadeTone(soundOnRef.current, 240, 0.16, 'sine', 0.06);
      } else {
        playArcadeTone(soundOnRef.current, 520, 0.09, 'sine', 0.04);
      }
    }
  }, [syncedState]);

  const lastBetSum = Object.values(lastBets).reduce<number>((s, v) => s + Number(v || 0), 0);

  const placeBetOn = (choice: FruitChoice) => {
    if (phase !== 'betting' || betSeconds <= 0) return;
    if (user.coins < selectedChip) {
      onToast('Insufficient coins for this chip!');
      return;
    }
    setErrorBanner('');
    playArcadeTone(soundOn, choice === '77' ? 820 : 640, 0.05);
    void placeBet({ [choice]: selectedChip });
  };

  const handleRebet = () => {
    if (phase !== 'betting' || betSeconds <= 0 || lastBetSum <= 0) return;
    if (user.coins < lastBetSum) {
      onToast('Insufficient coins to repeat last bet!');
      return;
    }
    setErrorBanner('');
    playArcadeTone(soundOn, 740, 0.05);
    void placeBet(lastBets);
  };

  const handleDouble = () => {
    if (phase !== 'betting' || betSeconds <= 0 || totalBet <= 0) return;
    if (user.coins < totalBet) {
      onToast('Insufficient coins to double stake!');
      return;
    }
    setErrorBanner('');
    playArcadeTone(soundOn, 800, 0.05);
    void placeBet(bets);
  };

  const timerPhase: 'betting' | 'active' | 'win' | 'lose' | 'idle' =
    phase === 'betting'
      ? 'betting'
      : phase === 'spinning'
      ? 'active'
      : roundSummary?.status === 'win'
      ? 'win'
      : roundSummary?.status === 'lose'
      ? 'lose'
      : 'idle';

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-3">
      <div
        className="relative w-full max-w-[440px] max-h-[94dvh] rounded-t-3xl sm:rounded-3xl overflow-hidden border-2 border-amber-400/70 text-white flex flex-col select-none"
        style={{
          background: 'linear-gradient(180deg, #1b0a36 0%, #100524 58%, #070212 100%)',
          boxShadow: '0 30px 90px rgba(0,0,0,0.95), 0 0 42px rgba(217,70,239,0.22)',
        }}
      >
        {/* Top Royal Header Bar */}
        <div className="relative z-20 px-3.5 py-2.5 flex items-center justify-between border-b border-amber-400/30 bg-gradient-to-r from-[#280e4d] via-[#371468] to-[#280e4d] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="w-8 h-8 rounded-xl bg-black/50 border border-amber-300/40 hover:bg-white/15 flex items-center justify-center active:scale-95 transition shrink-0"
            >
              <ChevronLeft className="w-5 h-5 text-amber-200" />
            </button>
            <div className="min-w-0 leading-tight">
              <div className="text-xs sm:text-sm font-display font-black text-amber-100 uppercase tracking-wide truncate">
                {titleOverride || '77 Lucky'}
              </div>
              <div className="text-[10px] font-bold text-amber-300/80 tabular-nums">
                Round #{roundNumber} · 8× Jackpot
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHistory((s) => !s)}
              title="Betting History"
              className={`w-8 h-8 rounded-xl border flex items-center justify-center transition ${
                showHistory
                  ? 'bg-amber-400 border-amber-100 text-slate-950'
                  : 'bg-black/50 border-amber-300/40 text-amber-200 hover:bg-black/75'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              title={soundOn ? 'Mute Sound' : 'Unmute Sound'}
              className="w-8 h-8 rounded-xl bg-black/50 border border-amber-300/40 text-amber-200 flex items-center justify-center hover:bg-black/75 transition"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              title="Game Settings"
              className="w-8 h-8 rounded-xl bg-black/50 border border-amber-300/40 text-amber-200 flex items-center justify-center hover:bg-black/75 transition"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 rounded-xl bg-rose-600/80 border border-rose-300/45 text-white flex items-center justify-center hover:bg-rose-500 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showHistory ? (
          <div className="relative z-20 p-4 bg-[#0d051d] flex-1 overflow-y-auto min-h-[380px]">
            <BettingHistoryPanel refreshKey={historyRefreshKey} />
          </div>
        ) : (
          <>
            <div
              className="relative z-10 px-3 pt-2 pb-2.5 space-y-2 overflow-y-auto flex-1"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 25%, rgba(168,85,247,0.24) 0%, rgba(12,5,28,0.96) 65%, #070212 100%)',
              }}
            >
              {/* 3D SPINNING FORTUNE WHEEL STAGE */}
              <div className="relative mx-auto w-[304px] sm:w-[326px] h-[296px] sm:h-[318px] flex items-center justify-center">
                {/* Ambient Spotlight Halo */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute w-[304px] h-[304px] sm:w-[326px] sm:h-[326px] rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.28)_0%,rgba(236,72,153,0.14)_48%,transparent_72%)]"
                />

                {/* Rotating 3D Beveled 9-Slice Fortune Wheel */}
                <div
                  className="relative w-[286px] h-[286px] sm:w-[308px] sm:h-[308px] rounded-full"
                  style={{
                    transform: `rotate(${wheelRotation}deg)`,
                    transition:
                      phase === 'spinning'
                        ? 'transform 3600ms cubic-bezier(0.12, 0.88, 0.16, 1)'
                        : 'none',
                    boxShadow:
                      '0 16px 40px rgba(0,0,0,0.92), 0 0 36px rgba(251,191,36,0.38)',
                  }}
                >
                  <svg viewBox="0 0 260 260" className="w-full h-full">
                    <defs>
                      <linearGradient id="rimGoldGrad3d" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fef9c3" />
                        <stop offset="35%" stopColor="#fbbf24" />
                        <stop offset="72%" stopColor="#b45309" />
                        <stop offset="100%" stopColor="#fde047" />
                      </linearGradient>
                    </defs>

                    <circle cx="130" cy="130" r="127" fill="url(#rimGoldGrad3d)" stroke="#451a03" strokeWidth="2.5" />
                    <circle cx="130" cy="130" r="115" fill="#090d1a" />

                    {WHEEL_SLICES.map((slice) => {
                      const centerAngle = slice.index * SLICE_DEG;
                      const startDeg = centerAngle - SLICE_DEG / 2;
                      const endDeg = centerAngle + SLICE_DEG / 2;
                      const isBonusSliceHighlight =
                        phase === 'result' &&
                        roundSummary?.winnerId === '77' &&
                        slice.id !== '77' &&
                        roundSummary.bonusFruits.includes(slice.id);
                      const isWinnerHighlight =
                        (phase === 'result' && winningSliceIdx === slice.index) || isBonusSliceHighlight;
                      const rad = ((centerAngle - 90) * Math.PI) / 180;
                      const iconCx = 130 + Math.cos(rad) * 78;
                      const iconCy = 130 + Math.sin(rad) * 78;

                      return (
                        <g key={slice.index}>
                          <path
                            d={createSlicePath(130, 130, 114, startDeg, endDeg)}
                            fill={slice.bg}
                            stroke="#fbbf24"
                            strokeWidth={isWinnerHighlight ? '3.5' : '1.6'}
                          />
                          {isWinnerHighlight && (
                            <path
                              d={createSlicePath(130, 130, 114, startDeg, endDeg)}
                              fill="#fef08a"
                              opacity="0.38"
                            />
                          )}
                          <g transform={`translate(${iconCx}, ${iconCy}) rotate(${centerAngle})`}>
                            {slice.id === 'watermelon' && (
                              <image
                                href={WATERMELON_IMG}
                                x="-24"
                                y="-19"
                                width="48"
                                height="38"
                                preserveAspectRatio="xMidYMid meet"
                              />
                            )}
                            {slice.id === 'plum' && (
                              <image
                                href={PLUM_IMG}
                                x="-23"
                                y="-19"
                                width="46"
                                height="38"
                                preserveAspectRatio="xMidYMid meet"
                              />
                            )}
                            {slice.id === '77' && (
                              <g transform="translate(-20, -16) scale(0.56)">
                                <path d="M8 10H36L21 48H11L23 19H8V10Z" fill="#ec4899" stroke="#fef08a" strokeWidth="3.5" strokeLinejoin="round" />
                                <path d="M34 10H64L48 48H38L50 19H34V10Z" fill="#ec4899" stroke="#fef08a" strokeWidth="3.5" strokeLinejoin="round" />
                              </g>
                            )}
                          </g>
                        </g>
                      );
                    })}

                    {/* Rim Diamond Stud LEDs */}
                    {WHEEL_SLICES.map((slice) => {
                      const boundaryAngle = slice.index * SLICE_DEG - SLICE_DEG / 2;
                      const rad = ((boundaryAngle - 90) * Math.PI) / 180;
                      const rx = 130 + Math.cos(rad) * 121;
                      const ry = 130 + Math.sin(rad) * 121;
                      return (
                        <circle
                          key={`stud_${slice.index}`}
                          cx={rx}
                          cy={ry}
                          r="3.2"
                          fill="#fef9c3"
                          stroke="#78350f"
                          strokeWidth="1"
                        />
                      );
                    })}
                  </svg>
                </div>

                {/* Fixed Gold Pointer Framing 12:00 Slice */}
                <svg
                  viewBox="0 0 260 260"
                  className="pointer-events-none absolute w-[286px] h-[286px] sm:w-[308px] sm:h-[308px] z-20"
                  aria-hidden="true"
                >
                  <line x1="130" y1="130" x2="90" y2="16" stroke="#fde047" strokeWidth="4.5" strokeLinecap="round" opacity="0.9" />
                  <line x1="130" y1="130" x2="170" y2="16" stroke="#fde047" strokeWidth="4.5" strokeLinecap="round" opacity="0.9" />
                  <polygon points="130,0 142,14 130,27 118,14" fill="#db2777" stroke="#fef08a" strokeWidth="2.5" />
                </svg>

                {/* 3D Chronograph Hub in Center of Wheel */}
                <div className="absolute z-30">
                  <PremiumChronographTimer
                    seconds={betSeconds}
                    maxSeconds={13}
                    phase={timerPhase}
                    phaseLabel={phase === 'betting' ? 'BET' : phase === 'spinning' ? 'SPIN' : 'WIN'}
                    centerContent={
                      phase === 'result' && roundSummary ? (
                        <FruitArtByType type={roundSummary.winnerId} className="w-9 h-9" />
                      ) : undefined
                    }
                    size="lg"
                  />
                </div>
              </div>

              {errorBanner && (
                <div className="px-3 py-1.5 rounded-xl bg-rose-600/90 text-white text-[11px] font-bold text-center">
                  {errorBanner}
                </div>
              )}

              {/* Recessed History Strip */}
              <div className="relative pt-2">
                <div className="absolute left-1.5 top-0 z-10 px-2 py-0.5 rounded-md bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 text-[8px] font-black uppercase tracking-wider shadow">
                  NEW
                </div>
                <div className="px-3 py-1.5 rounded-2xl bg-black/55 border border-amber-400/30 shadow-inner grid grid-cols-9 gap-1 items-center">
                  {resultHistory.slice(0, 9).map((item, idx) => (
                    <div key={`${item}_${idx}`} className="flex items-center justify-center">
                      <FruitArtByType type={item} className="w-6 h-6 sm:w-7 sm:h-7" />
                    </div>
                  ))}
                </div>
              </div>

              {/* 3 Sculpted 3D Betting Pedestals */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'watermelon' as FruitChoice, mult: '×2', label: 'Watermelon', grad: 'from-sky-900/55 via-[#181036] to-[#0b071c]' },
                    { id: '77' as FruitChoice, mult: '×8', label: 'Lucky 77', grad: 'from-fuchsia-900/60 via-[#240a34] to-[#10051b]' },
                    { id: 'plum' as FruitChoice, mult: '×2', label: 'Plum', grad: 'from-indigo-900/55 via-[#181036] to-[#0b071c]' },
                  ]
                ).map((card) => {
                  const myBet = bets[card.id];
                  const isBonusCard =
                    phase === 'result' &&
                    roundSummary?.winnerId === '77' &&
                    card.id !== '77' &&
                    roundSummary.bonusFruits.includes(card.id);
                  const isWinnerCard =
                    phase === 'result' &&
                    (roundSummary?.winnerId === card.id || isBonusCard);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={phase !== 'betting'}
                      onClick={() => placeBetOn(card.id)}
                      className={`relative rounded-2xl p-2 bg-gradient-to-b ${card.grad} border-2 transition-colors duration-150 flex flex-col items-center justify-between min-h-[110px] overflow-hidden ${
                        isWinnerCard
                          ? 'border-amber-200 ring-2 ring-amber-300 shadow-[0_0_26px_rgba(253,224,71,0.85),0_4px_0_#78350f]'
                          : myBet > 0
                          ? 'border-emerald-300 shadow-[0_4px_0_#064e3b,0_0_16px_rgba(16,185,129,0.3)]'
                          : 'border-amber-300/35 hover:border-amber-300/75 shadow-[0_4px_0_#060210,inset_0_1px_0_rgba(255,255,255,0.14)]'
                      }`}
                    >
                      {isBonusCard && (
                        <span className="absolute top-1 right-1 z-20 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950 text-[8px] font-black uppercase tracking-wider shadow">
                          77 BONUS
                        </span>
                      )}
                      <div className="text-[10px] font-bold text-slate-300 tabular-nums">
                        Pool {formatCompact(poolTotals[card.id])}
                      </div>

                      <div className="relative flex items-center justify-center gap-1 my-1">
                        <div className="w-11 h-10 rounded-xl bg-black/50 border border-amber-300/35 shadow-inner flex items-center justify-center">
                          <FruitArtByType type={card.id} className="w-8 h-8" />
                        </div>
                        <span className="font-display font-black text-xl text-amber-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] leading-none">
                          {card.mult}
                        </span>
                      </div>

                      <div className="w-full py-0.5 rounded-lg bg-black/45 border border-white/10 text-center text-[11px] font-display font-black text-amber-200 tabular-nums">
                        {myBet > 0 ? `🪙 ${formatCompact(myBet)}` : card.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3D Casino Chip Betting Dock */}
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
              accent="royal"
              onRebet={handleRebet}
              canRebet={lastBetSum > 0}
              onDouble={handleDouble}
              canDouble={totalBet > 0 && totalBet <= user.coins}
              compactFormat={formatCompact}
            />
          </>
        )}

        <PremiumRoundResultCard
          open={phase === 'result' && Boolean(roundSummary)}
          gameName="77 Fruit Wheel"
          outcomeTitle={
            roundSummary
              ? roundSummary.winnerId === '77'
                ? roundSummary.bonusFruits.length > 0
                  ? `77 (×8) + ${roundSummary.bonusFruits
                      .map((f) => (f === 'watermelon' ? '🍉 ×2' : '🟣 ×2'))
                      .join(' & ')}`
                  : '77 JACKPOT · ×8'
                : roundSummary.winnerId === 'watermelon'
                ? 'WATERMELON · ×2'
                : 'PLUM · ×2'
              : ''
          }
          wonCoins={roundSummary?.wonCoins ?? 0}
          betCoins={roundSummary?.betCoins ?? 0}
          user={user}
        />

        <PremiumGameSettingsModal
          open={showSettings}
          onClose={() => setShowSettings(false)}
          gameTitle="77 Lucky"
          soundOn={soundOn}
          onToggleSound={() => setSoundOn((s) => !s)}
          payouts={[
            { label: '77 Jackpot + Bonus Fruit', payout: '8× + 2×', highlight: true },
            { label: 'Watermelon Slice', payout: '2×' },
            { label: 'Royal Plum Slice', payout: '2×' },
          ]}
          rules={[
            'Pick a 3D casino chip (50K – 10M) and tap Watermelon (×2), 77 (×8), or Plum (×2).',
            'When the wheel lands on 77 (×8), 1 or 2 bonus fruits (Watermelon and/or Plum) also win automatically at ×2!',
            'Whichever slice stops under the top 12:00 ruby pointer settles the round.',
          ]}
        />
      </div>
    </div>
  );
};
