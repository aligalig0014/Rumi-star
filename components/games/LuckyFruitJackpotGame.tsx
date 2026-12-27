import React, { useEffect, useRef, useState } from 'react';
import { History, Settings, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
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

interface LuckyFruitJackpotGameProps {
  roomId: string;
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

type FruitId =
  | 'lemon'
  | 'raspberry'
  | 'kiwi'
  | 'cherry'
  | 'plum'
  | 'watermelon'
  | 'banana'
  | 'strawberry';

const ROUND_SECONDS = 13;

const CHIP_OPTIONS = [
  { label: '50K', value: 50_000 },
  { label: '100K', value: 100_000 },
  { label: '500K', value: 500_000 },
  { label: '1M', value: 1_000_000 },
  { label: '5M', value: 5_000_000 },
  { label: '10M', value: 10_000_000 },
] as const;

interface FruitCellSpec {
  id: FruitId;
  label: string;
  multiplier: 5 | 10 | 15 | 25 | 40;
  surface: string;
}

const FRUIT_MAP: Record<FruitId, FruitCellSpec> = {
  lemon: { id: 'lemon', label: 'Lemon', multiplier: 5, surface: 'from-amber-900/40 via-[#1a1030] to-[#0d081c]' },
  raspberry: { id: 'raspberry', label: 'Raspberry', multiplier: 5, surface: 'from-rose-900/40 via-[#1a1030] to-[#0d081c]' },
  kiwi: { id: 'kiwi', label: 'Kiwi', multiplier: 5, surface: 'from-emerald-900/40 via-[#1a1030] to-[#0d081c]' },
  cherry: { id: 'cherry', label: 'Cherry', multiplier: 40, surface: 'from-rose-700/50 via-[#2a0c2e] to-[#12061c]' },
  plum: { id: 'plum', label: 'Plum', multiplier: 5, surface: 'from-violet-900/45 via-[#1a1030] to-[#0d081c]' },
  watermelon: { id: 'watermelon', label: 'Watermelon', multiplier: 25, surface: 'from-emerald-800/45 via-[#220f2c] to-[#10061a]' },
  banana: { id: 'banana', label: 'Banana', multiplier: 10, surface: 'from-yellow-800/40 via-[#1d1130] to-[#0e071a]' },
  strawberry: { id: 'strawberry', label: 'Strawberry', multiplier: 15, surface: 'from-red-800/45 via-[#210d2b] to-[#10061a]' },
};

const GRID_SLOTS: Array<FruitId | 'CENTER'> = [
  'lemon',
  'raspberry',
  'kiwi',
  'cherry',
  'CENTER',
  'plum',
  'watermelon',
  'banana',
  'strawberry',
];

const CLOCKWISE_ORDER: FruitId[] = [
  'lemon',
  'raspberry',
  'kiwi',
  'plum',
  'strawberry',
  'banana',
  'watermelon',
  'cherry',
];

function formatCompact(val: number): string {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(val);
}

const FruitArtwork: React.FC<{ fruit: FruitId }> = ({ fruit }) => {
  switch (fruit) {
    case 'lemon':
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_6px_8px_rgba(0,0,0,0.65)]" aria-hidden="true">
          <defs>
            <radialGradient id="lfLemon" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ca8a04" />
            </radialGradient>
          </defs>
          <path d="M14 34c0-11 9-19 20-19 9 0 17 6 19 15 1 4-1 10-5 14-5 5-13 7-20 6-9-1-14-7-14-16z" fill="url(#lfLemon)" stroke="#fef08a" strokeWidth="2" />
          <ellipse cx="13" cy="36" rx="3.2" ry="2.2" fill="#eab308" />
          <ellipse cx="52" cy="27" rx="3" ry="2.2" fill="#eab308" />
          <path d="M35 15c3-7 11-8 14-5-3 4-7 7-13 6z" fill="#22c55e" stroke="#86efac" strokeWidth="1.2" />
          <ellipse cx="27" cy="26" rx="6" ry="3" transform="rotate(-22 27 26)" fill="#ffffff" opacity="0.55" />
        </svg>
      );
    case 'raspberry':
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_6px_8px_rgba(0,0,0,0.65)]" aria-hidden="true">
          <path d="M26 15l6 5 6-5-3 7 6 1-9 3-9-3 6-1-3-7z" fill="#22c55e" stroke="#86efac" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="24" cy="28" r="6.5" fill="#e11d48" stroke="#fda4af" strokeWidth="1" />
          <circle cx="32" cy="26" r="6.8" fill="#f43f5e" stroke="#fda4af" strokeWidth="1" />
          <circle cx="40" cy="28" r="6.5" fill="#e11d48" stroke="#fda4af" strokeWidth="1" />
          <circle cx="21" cy="37" r="6.4" fill="#be123c" stroke="#fda4af" strokeWidth="1" />
          <circle cx="29" cy="36" r="6.8" fill="#f43f5e" stroke="#fda4af" strokeWidth="1" />
          <circle cx="37" cy="36" r="6.8" fill="#e11d48" stroke="#fda4af" strokeWidth="1" />
          <circle cx="43" cy="37" r="6.2" fill="#be123c" stroke="#fda4af" strokeWidth="1" />
          <circle cx="26" cy="46" r="6.3" fill="#be123c" stroke="#fda4af" strokeWidth="1" />
          <circle cx="34" cy="46" r="6.5" fill="#e11d48" stroke="#fda4af" strokeWidth="1" />
          <circle cx="30" cy="52" r="5.5" fill="#9f1239" stroke="#fda4af" strokeWidth="1" />
          <circle cx="29" cy="33" r="2" fill="#fff1f2" opacity="0.65" />
          <circle cx="37" cy="33" r="1.8" fill="#fff1f2" opacity="0.55" />
        </svg>
      );
    case 'kiwi':
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_6px_8px_rgba(0,0,0,0.65)]" aria-hidden="true">
          <circle cx="32" cy="32" r="21" fill="#78350f" stroke="#d97706" strokeWidth="1.6" />
          <circle cx="32" cy="32" r="17.5" fill="#65a30d" />
          <circle cx="32" cy="32" r="14.5" fill="#84cc16" />
          <ellipse cx="32" cy="32" rx="6" ry="7.5" fill="#ecfccb" />
          {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const x = 32 + Math.cos(rad) * 10.5;
            const y = 32 + Math.sin(rad) * 10.5;
            return <circle key={deg} cx={x} cy={y} r="1.4" fill="#1c1917" />;
          })}
        </svg>
      );
    case 'cherry':
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_6px_8px_rgba(0,0,0,0.65)]" aria-hidden="true">
          <defs>
            <radialGradient id="lfCherry" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="45%" stopColor="#e11d48" />
              <stop offset="100%" stopColor="#881337" />
            </radialGradient>
          </defs>
          <path d="M23 36c2-11 8-19 14-24M43 39c-1-11-3-19-6-27" stroke="#4ade80" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <path d="M37 12c6-4 13-2 15 3-6 3-11 2-15-3z" fill="#22c55e" stroke="#86efac" strokeWidth="1.2" />
          <circle cx="22" cy="43" r="12" fill="url(#lfCherry)" stroke="#fecdd3" strokeWidth="1.4" />
          <circle cx="43" cy="45" r="12" fill="url(#lfCherry)" stroke="#fecdd3" strokeWidth="1.4" />
          <ellipse cx="18" cy="39" rx="3.4" ry="2.1" transform="rotate(-30 18 39)" fill="#ffffff" opacity="0.6" />
          <ellipse cx="39" cy="41" rx="3.4" ry="2.1" transform="rotate(-30 39 41)" fill="#ffffff" opacity="0.6" />
        </svg>
      );
    case 'plum':
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_6px_8px_rgba(0,0,0,0.65)]" aria-hidden="true">
          <defs>
            <radialGradient id="lfPlum" cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#d8b4fe" />
              <stop offset="45%" stopColor="#9333ea" />
              <stop offset="100%" stopColor="#4c1d95" />
            </radialGradient>
          </defs>
          <path d="M32 18V10" stroke="#a16207" strokeWidth="3" strokeLinecap="round" />
          <path d="M33 13c5-5 12-4 14 0-5 4-10 4-14 0z" fill="#22c55e" stroke="#86efac" strokeWidth="1.2" />
          <ellipse cx="32" cy="37" rx="17" ry="19" fill="url(#lfPlum)" stroke="#e9d5ff" strokeWidth="1.6" />
          <path d="M32 18c-3 8-3 28 0 38" stroke="#581c87" strokeWidth="1.6" fill="none" opacity="0.55" />
          <ellipse cx="24" cy="30" rx="4.2" ry="7" transform="rotate(-18 24 30)" fill="#ffffff" opacity="0.4" />
        </svg>
      );
    case 'watermelon':
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_6px_8px_rgba(0,0,0,0.65)]" aria-hidden="true">
          <path d="M10 24c3 18 17 28 32 25 8-2 14-8 16-16L10 24z" fill="#15803d" stroke="#86efac" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M13 24.5c3 15 15 23 28 20.5 6.5-1.5 11.5-6.5 13.5-12.5L13 24.5z" fill="#dcfce7" />
          <path d="M16 25c2.5 12 12.5 19 23.5 17 5.5-1.2 9.5-5 11.5-10L16 25z" fill="#ef4444" />
          <ellipse cx="26" cy="31" rx="1.4" ry="2.2" transform="rotate(-15 26 31)" fill="#1c1917" />
          <ellipse cx="33" cy="36" rx="1.4" ry="2.2" fill="#1c1917" />
          <ellipse cx="41" cy="34" rx="1.4" ry="2.2" transform="rotate(15 41 34)" fill="#1c1917" />
          <ellipse cx="36" cy="30" rx="1.3" ry="2" fill="#1c1917" />
        </svg>
      );
    case 'banana':
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_6px_8px_rgba(0,0,0,0.65)]" aria-hidden="true">
          <defs>
            <linearGradient id="lfBanana" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <path d="M46 13c1 17-10 31-28 34-4 .7-7 2-7 5 11 4 27 1 36-10 8-9 10-21 6-30l-7 1z" fill="url(#lfBanana)" stroke="#fef9c3" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="46" y="10" width="6" height="4" rx="1.5" fill="#78350f" />
          <path d="M44 21c-2 12-10 21-22 25" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.5" fill="none" />
        </svg>
      );
    case 'strawberry':
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_6px_8px_rgba(0,0,0,0.65)]" aria-hidden="true">
          <defs>
            <radialGradient id="lfBerry" cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="50%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#991b1b" />
            </radialGradient>
          </defs>
          <path d="M32 54c-11-5-19-16-18-27 .7-8 7-12 18-12s17.3 4 18 12c1 11-7 22-18 27z" fill="url(#lfBerry)" stroke="#fecaca" strokeWidth="1.6" />
          <path d="M20 17l7 4 5-7 5 7 7-4-4 8-8-2-8 2-4-8z" fill="#22c55e" stroke="#86efac" strokeWidth="1.2" strokeLinejoin="round" />
          {[
            [24, 29],
            [32, 28],
            [40, 29],
            [26, 37],
            [35, 36],
            [31, 45],
          ].map(([cx, cy], idx) => (
            <ellipse key={idx} cx={cx} cy={cy} rx="1.3" ry="1.9" fill="#fef08a" />
          ))}
        </svg>
      );
  }
};

export const LuckyFruitJackpotGame: React.FC<LuckyFruitJackpotGameProps> = ({
  roomId,
  user,
  onUpdateUser,
  onClose,
  onToast,
}) => {
  const {
    state: syncedState,
    remainingSec,
    lastBets,
    placeBet,
  } = useSyncedLiveGame({
    gameKey: 'luckyfruit',
    roomId,
    userId: user.id,
    user,
    onUpdateUser,
    onToast,
  });

  const [selectedChip, setSelectedChip] = useState<number>(50_000);
  const [chasingFruit, setChasingFruit] = useState<FruitId | null>(null);
  const [winnerFruit, setWinnerFruit] = useState<FruitId | null>(null);
  const [lastResult, setLastResult] = useState<{
    winnerLabel: string;
    multiplierApplied: number;
    wonCoins: number;
    totalBet: number;
  } | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState<number>(0);

  const userRef = useRef(user);
  userRef.current = user;
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const animatedRoundRef = useRef<number>(0);
  const settledRoundRef = useRef<number>(0);
  const lastBeepSecRef = useRef<number>(-1);
  const mountedRef = useRef(true);
  const animTimerRef = useRef<number | null>(null);

  const phase = syncedState?.phase ?? 'betting';
  const countdown = remainingSec;
  const bets = syncedState?.myBets ?? {};
  const totalBetPlaced = Object.values(bets).reduce<number>((sum, n) => sum + Number(n || 0), 0);
  const lastBetSum = Object.values(lastBets).reduce<number>((sum, n) => sum + Number(n || 0), 0);
  const recentHistory: FruitId[] =
    syncedState?.history && syncedState.history.length > 0
      ? (syncedState.history.filter((id): id is FruitId => id in FRUIT_MAP) as FruitId[])
      : ['lemon', 'kiwi', 'banana', 'plum', 'strawberry', 'raspberry', 'watermelon', 'cherry'];

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'betting') {
      lastBeepSecRef.current = -1;
      return;
    }
    if (countdown <= 3 && countdown > 0 && lastBeepSecRef.current !== countdown) {
      lastBeepSecRef.current = countdown;
      if (soundOnRef.current) playArcadeTone(true, 680, 0.05, 'sine', 0.07);
    }
  }, [phase, countdown]);

  useEffect(() => {
    if (!syncedState) return;
    if (syncedState.phase === 'betting') {
      if (animTimerRef.current) {
        window.clearTimeout(animTimerRef.current);
        animTimerRef.current = null;
      }
      setChasingFruit(null);
      setWinnerFruit(null);
      return;
    }

    const res = syncedState.currentResult;
    if (!res) return;
    const resWinner = res.winnerId as FruitId;

    if (syncedState.phase === 'spinning' && animatedRoundRef.current !== syncedState.roundNumber) {
      animatedRoundRef.current = syncedState.roundNumber;
      setWinnerFruit(null);
      if (soundOnRef.current) playArcadeTone(true, 880, 0.08, 'triangle', 0.09);

      const targetIdx = Math.max(0, CLOCKWISE_ORDER.indexOf(resWinner));
      const totalSteps = 16 + targetIdx;
      let step = 0;

      const advanceChase = () => {
        if (!mountedRef.current) return;
        const idx = step % CLOCKWISE_ORDER.length;
        setChasingFruit(CLOCKWISE_ORDER[idx]);

        if (soundOnRef.current) {
          playArcadeTone(true, 480 + idx * 35, 0.04, 'square', 0.06);
        }

        if (step >= totalSteps) {
          animTimerRef.current = null;
          return;
        }

        step += 1;
        const progress = step / totalSteps;
        const delayMs = Math.round(52 + progress * progress * 125);
        animTimerRef.current = window.setTimeout(advanceChase, delayMs);
      };

      advanceChase();
    }

    if (syncedState.phase === 'result' && settledRoundRef.current !== syncedState.roundNumber) {
      settledRoundRef.current = syncedState.roundNumber;
      if (animTimerRef.current) {
        window.clearTimeout(animTimerRef.current);
        animTimerRef.current = null;
      }
      const betCoins = syncedState.myPayout?.betCoins ?? 0;
      const wonCoins = syncedState.myPayout?.wonCoins ?? 0;

      setChasingFruit(null);
      setWinnerFruit(resWinner);
      setLastResult({
        winnerLabel: res.winnerLabel,
        multiplierApplied: res.multiplierApplied,
        wonCoins,
        totalBet: betCoins,
      });

      if (betCoins > 0) {
        setHistoryRefreshKey((k) => k + 1);
      }

      if (soundOnRef.current) {
        if (wonCoins > 0) {
          playWinFanfare(true);
        } else {
          playArcadeTone(true, 420, 0.14, 'triangle', 0.12);
        }
      }
    }
  }, [syncedState]);

  const handleTapFruit = (fruitId: FruitId) => {
    if (phase !== 'betting' || countdown <= 0) return;
    if ((userRef.current.coins ?? 0) < selectedChip) {
      onToast('Insufficient coins balance for this bet.');
      return;
    }
    if (soundOn) {
      playArcadeTone(true, 760, 0.05, 'triangle', 0.09);
    }
    void placeBet({ [fruitId]: selectedChip });
  };

  const handleRebet = () => {
    if (phase !== 'betting' || countdown <= 0 || lastBetSum <= 0) return;
    if ((userRef.current.coins ?? 0) < lastBetSum) {
      onToast('Insufficient coins to rebet!');
      return;
    }
    if (soundOn) playArcadeTone(true, 760, 0.05, 'triangle', 0.08);
    void placeBet(lastBets);
  };

  const handleDouble = () => {
    if (phase !== 'betting' || countdown <= 0 || totalBetPlaced <= 0) return;
    if (totalBetPlaced > (userRef.current.coins ?? 0)) {
      onToast('Insufficient coins to double stake!');
      return;
    }
    if (soundOn) playArcadeTone(true, 820, 0.05, 'triangle', 0.08);
    void placeBet(bets);
  };

  const timerPhase: 'betting' | 'active' | 'win' | 'lose' | 'idle' =
    phase === 'betting'
      ? 'betting'
      : phase === 'spinning'
      ? 'active'
      : (lastResult?.wonCoins ?? 0) > 0
      ? 'win'
      : (lastResult?.totalBet ?? 0) > 0
      ? 'lose'
      : 'idle';

  const resultBannerText = (() => {
    if (phase === 'spinning') return 'JACKPOT RING SPINNING · GOOD LUCK!';
    if (phase === 'result' && lastResult) {
      if (lastResult.wonCoins > 0) {
        return `WIN +${lastResult.wonCoins.toLocaleString()} 🪙 · ${lastResult.winnerLabel.toUpperCase()} (${lastResult.multiplierApplied}×)`;
      }
      if (lastResult.totalBet > 0) {
        return `LOSE -${lastResult.totalBet.toLocaleString()} 🪙 · ${lastResult.winnerLabel.toUpperCase()} (${lastResult.multiplierApplied}×)`;
      }
      return `WINNER: ${lastResult.winnerLabel.toUpperCase()} (${lastResult.multiplierApplied}×)`;
    }
    if (countdown === 0) return 'BETS LOCKED · LAUNCHING SPIN';
    if (totalBetPlaced > 0) return `ACTIVE STAKE ${totalBetPlaced.toLocaleString()} 🪙 · SPIN IN ${countdown}S`;
    return lastResult
      ? `LAST WIN: ${lastResult.winnerLabel.toUpperCase()} (${lastResult.multiplierApplied}×) · TAP FRUITS`
      : `SELECT 3D CHIP BELOW & TAP FRUITS · ${countdown}S`;
  })();

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4">
      {/* 3D Imperial Vegas Obsidian & Gold Cabinet */}
      <div
        className="relative w-full max-w-[440px] max-h-[93dvh] mx-auto rounded-3xl overflow-hidden border-2 border-amber-400/75 flex flex-col select-none text-white"
        style={{
          background: 'linear-gradient(180deg, #1b0b33 0%, #100622 55%, #090313 100%)',
          boxShadow: '0 30px 90px rgba(0,0,0,0.95), 0 0 42px rgba(251,191,36,0.22)',
        }}
      >
        {/* Top Brushed-Gold Cabinet Marquee */}
        <div className="px-4 pt-3 pb-2.5 flex items-center justify-between border-b border-amber-400/35 bg-gradient-to-r from-[#27104a] via-[#341661] to-[#27104a] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-200 via-yellow-400 to-amber-600 flex items-center justify-center shadow-[0_4px_12px_rgba(251,191,36,0.45)] border border-yellow-100/90 shrink-0">
              <Sparkles className="w-4 h-4 text-[#1d0738]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-display font-black tracking-wide text-amber-100 uppercase leading-tight truncate">
                Lucky Fruit 3D
              </h3>
              <p className="text-[10px] font-bold text-amber-300/85 tracking-wider uppercase leading-tight">
                40× Cherry Jackpot · VIP Table
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              aria-label="Betting History"
              className={`w-8 h-8 rounded-xl border flex items-center justify-center transition ${
                showHistory
                  ? 'bg-amber-400 text-slate-950 border-amber-100'
                  : 'bg-black/50 border-amber-300/40 text-amber-200 hover:bg-black/75'
              }`}
            >
              <History className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              aria-label={soundOn ? 'Mute sound' : 'Unmute sound'}
              className="w-8 h-8 rounded-xl bg-black/50 border border-amber-300/40 text-amber-200 flex items-center justify-center hover:bg-black/75 transition"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              aria-label="Game Settings"
              className="w-8 h-8 rounded-xl bg-black/50 border border-amber-300/40 text-amber-200 flex items-center justify-center hover:bg-black/75 transition"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Lucky Fruit"
              className="w-8 h-8 rounded-xl bg-rose-600/80 border border-rose-300/45 text-white flex items-center justify-center hover:bg-rose-500 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center 3D Recessed Arcade Arena */}
        <div
          className="flex-1 px-3 py-2.5 flex flex-col gap-2.5 overflow-y-auto"
          style={{
            background:
              'radial-gradient(ellipse at 50% 20%, rgba(124,58,237,0.28) 0%, rgba(16,6,34,0.96) 62%, #090313 100%)',
          }}
        >
          {/* Metallic Telemetry Ticker */}
          <div
            className={`w-full px-3 py-2 rounded-2xl border text-center shadow-[inset_0_2px_8px_rgba(0,0,0,0.75)] transition-colors ${
              phase === 'result' && (lastResult?.wonCoins ?? 0) > 0
                ? 'bg-emerald-500/20 border-emerald-300/80 text-emerald-200'
                : phase === 'result' && (lastResult?.totalBet ?? 0) > 0
                ? 'bg-rose-600/25 border-rose-400/75 text-rose-100'
                : 'bg-black/55 border-amber-400/35 text-amber-100'
            }`}
          >
            <span className="text-[11px] sm:text-xs font-display font-black tracking-wide uppercase block truncate">
              {resultBannerText}
            </span>
          </div>

          {/* 3D Gold-Bezel 3×3 Vegas Jackpot Cabinet with Rim Bulbs */}
          <div
            className="relative p-3 rounded-3xl border-[3px] border-amber-300/80"
            style={{
              background: 'linear-gradient(180deg, #210a42 0%, #0e0420 55%, #070212 100%)',
              boxShadow:
                'inset 0 10px 26px rgba(0,0,0,0.9), 0 14px 32px rgba(0,0,0,0.75), 0 0 28px rgba(251,191,36,0.22)',
            }}
          >
            {/* Top & Bottom Golden Marquee LED Bulbs */}
            <div className="pointer-events-none absolute top-1 inset-x-6 flex justify-between" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <span
                  key={`tb_${i}`}
                  className={`w-1.5 h-1.5 rounded-full ${
                    i % 2 === 0
                      ? 'bg-amber-200 shadow-[0_0_6px_#fde047]'
                      : 'bg-amber-400/75 shadow-[0_0_4px_#f59e0b]'
                  }`}
                />
              ))}
            </div>
            <div className="pointer-events-none absolute bottom-1 inset-x-6 flex justify-between" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <span
                  key={`bb_${i}`}
                  className={`w-1.5 h-1.5 rounded-full ${
                    i % 2 === 1
                      ? 'bg-amber-200 shadow-[0_0_6px_#fde047]'
                      : 'bg-amber-400/75 shadow-[0_0_4px_#f59e0b]'
                  }`}
                />
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {GRID_SLOTS.map((slot) => {
                if (slot === 'CENTER') {
                  return (
                    <div
                      key="CENTER"
                      className="relative aspect-square rounded-2xl bg-[radial-gradient(circle_at_center,#2d1259_0%,#130529_68%,#080214_100%)] border-2 border-amber-400/55 shadow-[inset_0_4px_16px_rgba(0,0,0,0.9)] flex items-center justify-center p-1"
                    >
                      <PremiumChronographTimer
                        seconds={countdown}
                        maxSeconds={ROUND_SECONDS}
                        phase={timerPhase}
                        phaseLabel={
                          phase === 'betting'
                            ? 'BET'
                            : phase === 'spinning'
                            ? 'SPIN'
                            : `${lastResult?.multiplierApplied ?? 5}×`
                        }
                        size="lg"
                      />
                    </div>
                  );
                }

                const cell = FRUIT_MAP[slot];
                const stake = bets[cell.id] || 0;
                const isChasing = chasingFruit === cell.id;
                const isWinner = winnerFruit === cell.id;
                const isJackpot = cell.multiplier >= 15;

                return (
                  <button
                    key={cell.id}
                    type="button"
                    onClick={() => handleTapFruit(cell.id)}
                    disabled={phase !== 'betting' || countdown <= 0}
                    aria-label={`Bet coins on ${cell.label} (${cell.multiplier}x)`}
                    className={`relative aspect-square rounded-2xl p-1.5 border-2 flex flex-col items-center justify-between transition-colors duration-100 focus:outline-none overflow-hidden bg-gradient-to-b ${cell.surface} ${
                      isWinner
                        ? 'border-amber-200 ring-2 ring-amber-300 shadow-[0_0_28px_rgba(253,224,71,0.95),0_4px_0_#78350f] z-10'
                        : isChasing
                        ? 'border-yellow-300 ring-2 ring-yellow-300/85 shadow-[0_0_22px_rgba(253,224,71,0.85),0_4px_0_#92400e] z-10'
                        : stake > 0
                        ? 'border-emerald-300 shadow-[0_4px_0_#064e3b,0_0_16px_rgba(16,185,129,0.35)]'
                        : 'border-amber-300/30 hover:border-amber-300/75 shadow-[0_4px_0_#070210,inset_0_1px_0_rgba(255,255,255,0.14)]'
                    }`}
                  >
                    {/* Top Gloss Glass Sheen */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-1 top-0.5 h-5 rounded-t-xl bg-gradient-to-b from-white/15 to-transparent"
                    />

                    {/* Multiplier & Stake Tag */}
                    <div className="relative z-10 w-full flex items-center justify-between gap-1">
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-display font-black leading-none tabular-nums shadow ${
                          isJackpot
                            ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 text-slate-950'
                            : 'bg-black/65 text-amber-200 border border-amber-300/45'
                        }`}
                      >
                        {cell.multiplier}×
                      </span>

                      {stake > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-gradient-to-b from-emerald-300 to-emerald-500 text-slate-950 text-[9px] font-black leading-none tabular-nums shadow">
                          {formatCompact(stake)}
                        </span>
                      )}
                    </div>

                    <div className="relative z-10 flex-1 flex items-center justify-center">
                      <FruitArtwork fruit={cell.id} />
                    </div>

                    <span className="relative z-10 text-[10px] font-display font-black text-amber-50/95 tracking-wide uppercase leading-none drop-shadow">
                      {cell.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recent Results Strip */}
          <div className="px-2.5 py-1.5 rounded-2xl bg-black/50 border border-amber-400/25 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/40 text-[9px] font-black uppercase text-amber-200 shrink-0">
              Recent
            </span>
            {recentHistory.slice(0, 8).map((fid, idx) => (
              <div
                key={`${fid}_${idx}`}
                className="relative px-2 py-0.5 rounded-lg bg-white/10 border border-white/10 flex items-center gap-1 shrink-0"
              >
                {idx === 0 && (
                  <span className="px-1 rounded bg-rose-600 text-[7px] font-black text-white">
                    NEW
                  </span>
                )}
                <span className="text-[10px] font-extrabold text-amber-100 whitespace-nowrap">
                  {FRUIT_MAP[fid]?.label || fid}
                </span>
                <span className="text-[9px] font-black text-amber-300 tabular-nums">
                  {FRUIT_MAP[fid]?.multiplier || 5}×
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 3D Casino Chip Betting Dock */}
        <PremiumBetDock
          chips={CHIP_OPTIONS}
          selectedChip={selectedChip}
          onSelectChip={(val) => {
            setSelectedChip(val);
            if (soundOn) playArcadeTone(true, 720, 0.04, 'sine', 0.07);
          }}
          disabled={phase !== 'betting'}
          user={user}
          totalBet={totalBetPlaced}
          chipSize="xs"
          accent="royal"
          onRebet={handleRebet}
          canRebet={lastBetSum > 0}
          onDouble={handleDouble}
          canDouble={totalBetPlaced > 0 && totalBetPlaced <= (user.coins ?? 0)}
          compactFormat={formatCompact}
        />

        {/* Royal YOU WIN Top-3 Card / Compact Lose Result Overlay */}
        <PremiumRoundResultCard
          open={phase === 'result' && Boolean(lastResult)}
          gameName="Fruit Lucky Spin"
          outcomeTitle={
            lastResult
              ? `${lastResult.winnerLabel.toUpperCase()} · ×${lastResult.multiplierApplied}`
              : ''
          }
          wonCoins={lastResult?.wonCoins ?? 0}
          betCoins={lastResult?.totalBet ?? 0}
          user={user}
        />

        {/* Win / Loss Bet History Overlay */}
        {showHistory && (
          <div className="absolute inset-0 z-40 bg-[#0c0519]/96 backdrop-blur-md p-4 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-amber-400/25 mb-3">
              <h4 className="text-sm font-display font-black uppercase tracking-wider text-amber-200">
                Lucky Fruit History
              </h4>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="p-1.5 rounded-xl bg-white/10 text-white hover:bg-rose-500/80 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <BettingHistoryPanel refreshKey={historyRefreshKey} />
            </div>
          </div>
        )}

        {/* 3D Settings & Payouts Modal */}
        <PremiumGameSettingsModal
          open={showSettings}
          onClose={() => setShowSettings(false)}
          gameTitle="Lucky Fruit 3D"
          soundOn={soundOn}
          onToggleSound={() => setSoundOn((v) => !v)}
          payouts={[
            { label: '🍒 Cherry Jackpot', payout: '40×', highlight: true },
            { label: '🍉 Watermelon', payout: '25×', highlight: true },
            { label: '🍓 Strawberry', payout: '15×' },
            { label: '🍌 Banana', payout: '10×' },
            { label: '🍋 Lemon / Kiwi', payout: '5×' },
            { label: '🫐 Plum / Berry', payout: '5×' },
          ]}
          rules={[
            'Choose any 3D casino chip (50K – 10M) from the lower rail.',
            'Tap one or multiple fruit tiles before the 13s chronograph reaches zero.',
            'When the chasing spotlight stops on your fruit, win up to 40× instantly!',
          ]}
        />
      </div>
    </div>
  );
};
