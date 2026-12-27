import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, HelpCircle, Music, Repeat, Trophy, VolumeX, X } from 'lucide-react';
import { api } from '../../services/api';
import { UserProfile } from '../../types';
import { playArcadeTone, playWinFanfare } from '../../utils/arcadeAudio';
import { useSyncedLiveGame } from '../../hooks/useSyncedLiveGame';
import { UserAvatar } from '../MediaFallback';
import { PremiumRoundResultCard } from './PremiumGameKit';

interface DeliciousGameProps {
  roomId: string;
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export type DeliciousFoodId =
  | 'hotdog'
  | 'skewer'
  | 'chicken'
  | 'steak'
  | 'carrot'
  | 'corn'
  | 'cabbage'
  | 'tomato';

interface FoodPod {
  id: DeliciousFoodId;
  name: string;
  mult: number;
  angleDeg: number; // 0 = top (12 o'clock), clockwise
  group: 'salad' | 'pizza';
}

const FOOD_PODS: FoodPod[] = [
  { id: 'hotdog', name: 'Hot Dog', mult: 10, angleDeg: 0, group: 'pizza' },
  { id: 'skewer', name: 'BBQ Skewer', mult: 15, angleDeg: 45, group: 'pizza' },
  { id: 'chicken', name: 'Chicken Leg', mult: 25, angleDeg: 90, group: 'pizza' },
  { id: 'steak', name: 'Steak', mult: 45, angleDeg: 135, group: 'pizza' },
  { id: 'carrot', name: 'Carrot', mult: 5, angleDeg: 180, group: 'salad' },
  { id: 'corn', name: 'Corn', mult: 5, angleDeg: 225, group: 'salad' },
  { id: 'cabbage', name: 'Cabbage', mult: 5, angleDeg: 270, group: 'salad' },
  { id: 'tomato', name: 'Tomato', mult: 5, angleDeg: 315, group: 'salad' },
];

const SALAD_IDS: DeliciousFoodId[] = ['tomato', 'cabbage', 'corn', 'carrot'];
const PIZZA_IDS: DeliciousFoodId[] = ['hotdog', 'skewer', 'chicken', 'steak'];

const CHIPS = [
  { label: '10K', value: 10_000 },
  { label: '100K', value: 100_000 },
  { label: '1M', value: 1_000_000 },
  { label: '10M', value: 10_000_000 },
] as const;

const ROUND_SECONDS = 17;

const INITIAL_RESULTS: DeliciousFoodId[] = [
  'chicken',
  'corn',
  'carrot',
  'cabbage',
  'carrot',
  'carrot',
  'corn',
  'corn',
];

function formatCompactBet(val: number): string {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(val);
}

/** Crisp cartoon vector food illustrations matching the Delicious Ferris Wheel art style */
export const FoodArtwork: React.FC<{ id: DeliciousFoodId | 'salad' | 'pizza'; className?: string }> = ({
  id,
  className = 'w-11 h-11',
}) => {
  switch (id) {
    case 'hotdog':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          {/* Bottom bun */}
          <rect x="8" y="27" width="48" height="19" rx="9.5" fill="#f5a623" stroke="#5a260a" strokeWidth="2.8" />
          {/* Sausage */}
          <rect x="6" y="21" width="52" height="14" rx="7" fill="#d9381e" stroke="#5a260a" strokeWidth="2.8" />
          {/* Top bun highlight */}
          <path d="M13 38 C20 42, 44 42, 51 38" fill="none" stroke="#ffd26a" strokeWidth="3.2" strokeLinecap="round" />
          {/* Wavy mustard */}
          <path
            d="M12 27 Q17 22 22 27 T32 27 T42 27 T52 27"
            fill="none"
            stroke="#ffe14d"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'skewer':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          {/* Skewers */}
          <line x1="10" y1="16" x2="54" y2="48" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
          <line x1="18" y1="12" x2="56" y2="38" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
          {/* Top skewer chunks */}
          <circle cx="24" cy="17" r="6.5" fill="#ef4444" stroke="#451a03" strokeWidth="2.3" />
          <rect x="29" y="17" width="12" height="10" rx="3.5" transform="rotate(34 35 22)" fill="#b45309" stroke="#451a03" strokeWidth="2.3" />
          <circle cx="44" cy="30" r="6" fill="#22c55e" stroke="#14532d" strokeWidth="2.3" />
          {/* Bottom skewer chunks */}
          <rect x="14" y="21" width="11" height="9" rx="3" transform="rotate(36 19 25)" fill="#22c55e" stroke="#14532d" strokeWidth="2.3" />
          <rect x="23" y="27" width="13" height="11" rx="3.5" transform="rotate(36 29 32)" fill="#c2410c" stroke="#451a03" strokeWidth="2.3" />
          <circle cx="38" cy="38" r="6.5" fill="#f97316" stroke="#451a03" strokeWidth="2.3" />
        </svg>
      );
    case 'chicken':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          {/* Bone */}
          <path
            d="M36 38 L50 48 C53 46 56 49 54 52 C56 55 52 58 49 56 C46 57 44 54 45 51 L32 42 Z"
            fill="#fef3c7"
            stroke="#5a260a"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* Meat drumstick */}
          <path
            d="M16 14 C26 8 42 15 44 28 C46 36 41 42 34 42 C25 43 13 35 12 24 C11 19 13 16 16 14 Z"
            fill="#e67e22"
            stroke="#5a260a"
            strokeWidth="2.8"
          />
          {/* Highlight */}
          <path d="M18 21 C22 16 30 16 34 21" fill="none" stroke="#fdba74" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'steak':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          {/* Thick steak side */}
          <path
            d="M10 34 C9 23 21 15 35 15 C49 15 56 23 55 34 C54 44 43 49 28 49 C15 49 11 42 10 34 Z"
            fill="#991b1b"
            stroke="#450a0a"
            strokeWidth="2.8"
          />
          {/* Top raw red cut */}
          <path
            d="M11 30 C11 20 22 14 35 14 C48 14 54 21 53 30 C52 38 41 42 27 42 C16 42 11 36 11 30 Z"
            fill="#ef4444"
            stroke="#450a0a"
            strokeWidth="2.5"
          />
          {/* Marbling fat lines */}
          <path d="M19 25 C27 21 38 22 45 27" fill="none" stroke="#fee2e2" strokeWidth="3" strokeLinecap="round" />
          <path d="M24 33 C31 30 39 31 44 34" fill="none" stroke="#fecaca" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="38" cy="24" r="3" fill="#fff5f5" />
        </svg>
      );
    case 'carrot':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          {/* Green leafy top */}
          <path
            d="M21 24 C14 19 10 13 15 11 C19 9 23 16 25 20 C24 13 26 9 30 11 C33 13 30 19 27 23 Z"
            fill="#22c55e"
            stroke="#14532d"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Orange carrot body */}
          <path
            d="M22 22 C27 19 36 22 44 31 C50 38 55 46 53 50 C51 53 41 49 32 42 C22 35 18 26 22 22 Z"
            fill="#f97316"
            stroke="#7c2d12"
            strokeWidth="2.6"
          />
          {/* Ridges */}
          <path d="M29 29 L33 25 M36 36 L40 32 M43 42 L46 39" stroke="#c2410c" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'corn':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          {/* Corn cob */}
          <ellipse cx="32" cy="29" rx="11" ry="18" transform="rotate(-38 32 29)" fill="#facc15" stroke="#713f12" strokeWidth="2.6" />
          {/* Kernel grid */}
          <path d="M21 24 L37 37 M26 19 L42 32 M22 31 L34 21 M28 36 L40 26" stroke="#ca8a04" strokeWidth="1.6" strokeLinecap="round" />
          {/* Green husks */}
          <path
            d="M17 31 C22 41 34 49 48 47 C43 40 34 35 28 35 Z"
            fill="#22c55e"
            stroke="#14532d"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M35 21 C43 27 49 37 49 46 C42 42 38 33 35 21 Z"
            fill="#4ade80"
            stroke="#14532d"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'cabbage':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          {/* Outer green cabbage */}
          <circle cx="32" cy="33" r="19" fill="#4ade80" stroke="#14532d" strokeWidth="2.8" />
          <path d="M18 27 C24 19 38 19 46 27" fill="none" stroke="#166534" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M19 38 C26 30 39 30 46 39" fill="none" stroke="#15803d" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M25 22 C31 28 31 40 27 48" fill="none" stroke="#bbf7d0" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M39 23 C34 29 35 40 39 48" fill="none" stroke="#bbf7d0" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'tomato':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          {/* Tomato body */}
          <ellipse cx="32" cy="36" rx="20" ry="17" fill="#ef4444" stroke="#7f1d1d" strokeWidth="2.8" />
          {/* Glossy shine */}
          <ellipse cx="23" cy="30" rx="5.5" ry="3.2" transform="rotate(-24 23 30)" fill="#fca5a5" opacity="0.85" />
          {/* Green stem star */}
          <path
            d="M32 14 L34 21 L42 19 L36 24 L41 29 L32 26 L23 29 L28 24 L22 19 L30 21 Z"
            fill="#22c55e"
            stroke="#14532d"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'salad':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="32" r="28" fill="#1e3a5f" stroke="#fef08a" strokeWidth="3.5" />
          <circle cx="24" cy="27" r="10" fill="#4ade80" stroke="#14532d" strokeWidth="2" />
          <circle cx="39" cy="26" r="10" fill="#22c55e" stroke="#14532d" strokeWidth="2" />
          <circle cx="32" cy="36" r="10" fill="#86efac" stroke="#14532d" strokeWidth="2" />
          <circle cx="25" cy="31" r="5" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.6" />
          <circle cx="40" cy="33" r="4.5" fill="#f97316" stroke="#7c2d12" strokeWidth="1.6" />
          <circle cx="33" cy="24" r="4" fill="#facc15" stroke="#854d0e" strokeWidth="1.6" />
        </svg>
      );
    case 'pizza':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="32" r="27" fill="#d97706" stroke="#78350f" strokeWidth="3" />
          <circle cx="32" cy="32" r="21.5" fill="#fde047" stroke="#b45309" strokeWidth="2" />
          <line x1="32" y1="11" x2="32" y2="53" stroke="#ca8a04" strokeWidth="1.4" />
          <line x1="11" y1="32" x2="53" y2="32" stroke="#ca8a04" strokeWidth="1.4" />
          <circle cx="24" cy="23" r="3.6" fill="#dc2626" />
          <circle cx="40" cy="24" r="3.6" fill="#dc2626" />
          <circle cx="23" cy="39" r="3.6" fill="#dc2626" />
          <circle cx="40" cy="40" r="3.6" fill="#dc2626" />
          <circle cx="32" cy="32" r="3.2" fill="#dc2626" />
          <circle cx="33" cy="20" r="2" fill="#16a34a" />
          <circle cx="28" cy="42" r="2" fill="#16a34a" />
        </svg>
      );
  }
};

/** Game icon for RoomGamesDrawer & Delicious entries */
export const DeliciousGameCardIcon: React.FC<{ className?: string }> = ({ className = 'w-full h-full' }) => (
  <img
    src="/assets/aistudio/file_00000000b1449211ad29b429dbfa247d_d4b4d931.png"
    alt="Delicious"
    draggable={false}
    className={`object-cover ${className}`}
  />
);

export const DeliciousGame: React.FC<DeliciousGameProps> = ({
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
    gameKey: 'delicious',
    roomId,
    userId: user.id,
    user,
    onUpdateUser,
    onToast,
  });

  const [selectedChip, setSelectedChip] = useState<number>(1_000_000);
  const [spotlightIndex, setSpotlightIndex] = useState<number>(3); // Starts resting on Steak (45x)
  const [winnerId, setWinnerId] = useState<DeliciousFoodId | 'salad' | 'pizza' | null>(null);
  const [todayPrize, setTodayPrize] = useState<number>(0);
  const [ranking, setRanking] = useState<
    Array<{ userId: string; uniqueUid: string; username: string; avatarUrl: string; totalWon: number }>
  >([]);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [showRankingModal, setShowRankingModal] = useState<boolean>(false);
  const [roundResultBanner, setRoundResultBanner] = useState<{
    food: { id: DeliciousFoodId | 'salad' | 'pizza'; name: string; multLabel: string };
    wonCoins: number;
    betCoins: number;
  } | null>(null);

  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const spotlightIndexRef = useRef(spotlightIndex);
  spotlightIndexRef.current = spotlightIndex;
  const animatedRoundRef = useRef<number>(0);
  const settledRoundRef = useRef<number>(0);
  const lastBeepSecRef = useRef<number>(-1);
  const mountedRef = useRef(true);
  const timeoutsRef = useRef<number[]>([]);

  const clearScheduledTimeouts = useCallback(() => {
    timeoutsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutsRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timeoutsRef.current = timeoutsRef.current.filter((t) => t !== id);
      if (mountedRef.current) fn();
    }, ms);
    timeoutsRef.current.push(id);
    return id;
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const data = await api.getDeliciousStatus();
      if (!mountedRef.current) return;
      setTodayPrize(Number(data.todayPrize || 0));
      setRanking(Array.isArray(data.ranking) ? data.ranking : []);
    } catch {
      // Keep UI responsive even if offline
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void loadStatus();
    return () => {
      mountedRef.current = false;
      clearScheduledTimeouts();
    };
  }, [loadStatus, clearScheduledTimeouts]);

  const phase = syncedState?.phase ?? 'betting';
  const betSeconds = remainingSec;
  const roundNumber = syncedState?.roundNumber ?? 2441;
  const bets = (syncedState?.myBets ?? {}) as Partial<Record<DeliciousFoodId, number>>;
  const results: Array<DeliciousFoodId | 'salad' | 'pizza'> =
    syncedState?.history && syncedState.history.length > 0
      ? (syncedState.history as Array<DeliciousFoodId | 'salad' | 'pizza'>)
      : INITIAL_RESULTS;

  const totalBet = (Object.values(bets) as number[]).reduce((sum, v) => sum + Number(v || 0), 0);
  const availableDisplayCoins = Math.max(0, Number(user.coins || 0));

  useEffect(() => {
    if (phase !== 'betting') {
      lastBeepSecRef.current = -1;
      return;
    }
    if (betSeconds <= 3 && betSeconds > 0 && lastBeepSecRef.current !== betSeconds) {
      lastBeepSecRef.current = betSeconds;
      if (soundOnRef.current) {
        playArcadeTone(true, 620, 0.05, 'sine', 0.05);
      }
    }
  }, [phase, betSeconds]);

  useEffect(() => {
    if (!syncedState) return;
    if (syncedState.phase === 'betting') {
      clearScheduledTimeouts();
      setWinnerId(null);
      setRoundResultBanner(null);
      return;
    }

    const res = syncedState.currentResult;
    if (!res) return;
    const settledWinner = res.winnerId as DeliciousFoodId | 'salad' | 'pizza';
    const targetIdx =
      settledWinner === 'salad'
        ? 5
        : settledWinner === 'pizza'
        ? 1
        : Math.max(0, FOOD_PODS.findIndex((p) => p.id === settledWinner));

    if (syncedState.phase === 'spinning' && animatedRoundRef.current !== syncedState.roundNumber) {
      animatedRoundRef.current = syncedState.roundNumber;
      clearScheduledTimeouts();
      setWinnerId(null);
      setRoundResultBanner(null);
      if (soundOnRef.current) playArcadeTone(true, 880, 0.08, 'triangle', 0.07);

      const startIdx = spotlightIndexRef.current % FOOD_PODS.length;
      const delta = (targetIdx - startIdx + FOOD_PODS.length) % FOOD_PODS.length;
      const totalSteps = 24 + delta;
      let step = 0;

      const advanceSpotlight = () => {
        step += 1;
        const idx = (startIdx + step) % FOOD_PODS.length;
        setSpotlightIndex(idx);
        playArcadeTone(soundOnRef.current, 500 + (step % 4) * 65, 0.04, 'sine', 0.045);
        if (step >= totalSteps) return;
        const remaining = totalSteps - step;
        const delay = remaining <= 3 ? 210 : remaining <= 7 ? 140 : remaining <= 12 ? 95 : 62;
        scheduleTimeout(advanceSpotlight, delay);
      };

      scheduleTimeout(advanceSpotlight, 60);
    }

    if (syncedState.phase === 'result' && settledRoundRef.current !== syncedState.roundNumber) {
      settledRoundRef.current = syncedState.roundNumber;
      clearScheduledTimeouts();
      setSpotlightIndex(targetIdx);
      setWinnerId(settledWinner);

      const winFoodInfo =
        settledWinner === 'salad'
          ? { id: 'salad' as const, name: 'SALAD ALL WIN', multLabel: 'ALL 4 VEGGIES' }
          : settledWinner === 'pizza'
          ? { id: 'pizza' as const, name: 'PIZZA ALL WIN', multLabel: 'ALL 4 MEATS' }
          : {
              id: FOOD_PODS[targetIdx].id,
              name: FOOD_PODS[targetIdx].name,
              multLabel: `${FOOD_PODS[targetIdx].mult}×`,
            };
      const betSum = syncedState.myPayout?.betCoins ?? 0;
      const wonAmount = syncedState.myPayout?.wonCoins ?? 0;

      setRoundResultBanner({
        food: winFoodInfo,
        wonCoins: wonAmount,
        betCoins: betSum,
      });

      if (wonAmount > 0) {
        playWinFanfare(soundOnRef.current);
        onToastRef.current(`🍽️ ${winFoodInfo.name} (${winFoodInfo.multLabel}) WON +${wonAmount.toLocaleString()} coins!`);
      }
      if (betSum > 0) {
        void loadStatus();
      }
    }
  }, [syncedState, clearScheduledTimeouts, scheduleTimeout, loadStatus]);

  const lastBetSum = Object.values(lastBets).reduce<number>((s, v) => s + Number(v || 0), 0);

  const placeSingleBet = (foodId: DeliciousFoodId) => {
    if (phase !== 'betting' || betSeconds <= 0) return;
    if (Number(user.coins || 0) < selectedChip) {
      onToast(`Insufficient coins for ${formatCompactBet(selectedChip)} chip!`);
      return;
    }
    playArcadeTone(soundOn, 680, 0.05, 'triangle', 0.06);
    void placeBet({ [foodId]: selectedChip });
  };

  const placeGroupBet = (group: 'salad' | 'pizza') => {
    if (phase !== 'betting' || betSeconds <= 0) return;
    const targets = group === 'salad' ? SALAD_IDS : PIZZA_IDS;
    const needed = selectedChip * targets.length;
    if (Number(user.coins || 0) < needed) {
      onToast(`Need ${formatCompactBet(needed)} coins to bet all 4 ${group === 'salad' ? 'Salad' : 'Pizza'} foods!`);
      return;
    }
    playArcadeTone(soundOn, group === 'salad' ? 760 : 860, 0.07, 'triangle', 0.07);
    const batch: Record<string, number> = {};
    for (const id of targets) batch[id] = selectedChip;
    void placeBet(batch);
  };

  const handleRebet = () => {
    if (phase !== 'betting' || betSeconds <= 0 || lastBetSum <= 0) return;
    if (Number(user.coins || 0) < lastBetSum) {
      onToast('Insufficient coins to repeat last bet!');
      return;
    }
    playArcadeTone(soundOn, 740, 0.05, 'triangle', 0.06);
    void placeBet(lastBets);
  };

  const handleDouble = () => {
    if (phase !== 'betting' || betSeconds <= 0 || totalBet <= 0) return;
    if (Number(user.coins || 0) < totalBet) {
      onToast('Insufficient coins to double stake!');
      return;
    }
    playArcadeTone(soundOn, 820, 0.05, 'triangle', 0.06);
    const batch: Record<string, number> = {};
    for (const [k, v] of Object.entries(bets)) {
      const n = Number(v || 0);
      if (n > 0) batch[k] = n;
    }
    void placeBet(batch);
  };

  const topWinner = ranking[0] || null;
  const saladBetTotal = SALAD_IDS.reduce((s, id) => s + Number(bets[id] || 0), 0);
  const pizzaBetTotal = PIZZA_IDS.reduce((s, id) => s + Number(bets[id] || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm">
      <div
        className="relative w-full max-w-[430px] max-h-[96vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] text-white shadow-[0_24px_80px_rgba(0,0,0,0.95)] border-t sm:border border-amber-300/35 select-none"
        style={{
          background:
            'radial-gradient(circle at 14% 58%, rgba(16,120,104,0.88) 0%, rgba(15,48,54,0.5) 34%, transparent 58%), radial-gradient(circle at 88% 58%, rgba(190,46,128,0.8) 0%, rgba(92,20,76,0.45) 36%, transparent 62%), linear-gradient(180deg, #1b0e1d 0%, #241528 38%, #1d142c 76%, #131122 100%)',
        }}
      >
        {/* Decorative subtle bokeh circles matching carnival background */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-t-[28px] sm:rounded-[28px]">
          <div className="absolute -left-6 top-36 w-28 h-28 rounded-full bg-emerald-400/15 blur-2xl" />
          <div className="absolute -right-8 top-44 w-32 h-32 rounded-full bg-fuchsia-500/20 blur-2xl" />
          <div className="absolute right-8 top-24 w-3 h-3 rounded-full bg-amber-300/50 blur-[1px]" />
          <div className="absolute left-12 top-28 w-2.5 h-2.5 rounded-full bg-yellow-200/40 blur-[1px]" />
        </div>

        {/* Main inner container */}
        <div className="relative z-10 px-3 pt-2.5 pb-3 flex flex-col">
          {/* TOP HEADER BAR: Delicious + Back on left | Music + Help + Coin Balance Pill on right */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col items-start gap-1.5">
              <h2
                className="font-display font-black text-[23px] leading-none tracking-tight text-[#fde047]"
                style={{
                  WebkitTextStroke: '1.2px #9a3412',
                  textShadow: '0 2px 0 #7c2d12, 0 4px 10px rgba(0,0,0,0.65)',
                }}
              >
                Delicious
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Back to Games Lounge"
                className="w-8 h-8 rounded-full bg-gradient-to-b from-[#fb7185] to-[#e11d48] border-2 border-[#7f1d1d] shadow-[0_2px_0_#4c0519] flex items-center justify-center text-[#450a0a] active:scale-95 transition"
              >
                <ArrowLeft className="w-4 h-4 stroke-[2.8]" />
              </button>
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSoundOn((s) => !s)}
                  aria-label={soundOn ? 'Mute game audio' : 'Enable game audio'}
                  className="w-8 h-8 rounded-full bg-gradient-to-b from-[#fde047] to-[#f59e0b] border-2 border-[#78350f] shadow-[0_2px_0_#451a03] flex items-center justify-center text-[#5c2105] active:scale-95 transition"
                >
                  {soundOn ? <Music className="w-4 h-4 stroke-[2.6]" /> : <VolumeX className="w-4 h-4 stroke-[2.6]" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowHelp(true)}
                  aria-label="How to play Delicious"
                  className="w-8 h-8 rounded-full bg-gradient-to-b from-[#fde047] to-[#f59e0b] border-2 border-[#78350f] shadow-[0_2px_0_#451a03] flex items-center justify-center text-[#5c2105] active:scale-95 transition"
                >
                  <HelpCircle className="w-4 h-4 stroke-[2.6]" />
                </button>
              </div>

              {/* Exact Split Orange-White Coin Balance Pill */}
              <div className="flex items-center rounded-full bg-white border-2 border-[#78350f] shadow-[0_2px_8px_rgba(0,0,0,0.45)] overflow-hidden h-7">
                <div className="h-full px-2 bg-gradient-to-b from-[#fb923c] to-[#ea580c] flex items-center gap-1 border-r border-[#9a3412]/40">
                  <span className="w-4 h-4 rounded-full bg-gradient-to-b from-[#fef08a] to-[#eab308] border border-[#854d0e] text-[#713f12] text-[10px] font-black flex items-center justify-center leading-none">
                    C
                  </span>
                  <span className="text-[8px] text-[#450a0a] leading-none">▼</span>
                </div>
                <span className="px-2.5 text-[13px] font-extrabold text-slate-900 tabular-nums tracking-tight">
                  {availableDisplayCoins.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* FERRIS WHEEL STAGE */}
          <div className="relative mx-auto w-[348px] h-[356px] -mt-2 shrink-0">
            {/* SVG Golden Ferris Wheel Structure: A-Frame Legs + Rim + 8 Spokes + Bulbs */}
            <svg
              viewBox="0 0 360 366"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="legGold" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#ca8a04" />
                  <stop offset="35%" stopColor="#fde047" />
                  <stop offset="70%" stopColor="#eab308" />
                  <stop offset="100%" stopColor="#a16207" />
                </linearGradient>
                <linearGradient id="hubRed" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#f97316" />
                  <stop offset="45%" stopColor="#dc2626" />
                  <stop offset="100%" stopColor="#991b1b" />
                </linearGradient>
              </defs>

              {/* Golden A-Frame Support Legs down to betting console */}
              <polygon
                points="154,196 176,196 135,362 104,362"
                fill="url(#legGold)"
                stroke="#713f12"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <polygon
                points="184,196 206,196 256,362 225,362"
                fill="url(#legGold)"
                stroke="#713f12"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {/* Inner leg shadow stripes */}
              <line x1="158" y1="215" x2="120" y2="358" stroke="#a16207" strokeWidth="3" opacity="0.55" />
              <line x1="202" y1="215" x2="240" y2="358" stroke="#a16207" strokeWidth="3" opacity="0.55" />

              {/* 8 Golden Spokes */}
              {FOOD_PODS.map((pod) => {
                const rad = ((pod.angleDeg - 90) * Math.PI) / 180;
                const x2 = 180 + Math.cos(rad) * 124;
                const y2 = 166 + Math.sin(rad) * 124;
                const bx = 180 + Math.cos(rad) * 80;
                const by = 166 + Math.sin(rad) * 80;
                return (
                  <g key={pod.id}>
                    <line
                      x1="180"
                      y1="166"
                      x2={x2}
                      y2={y2}
                      stroke="#713f12"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                    <line
                      x1="180"
                      y1="166"
                      x2={x2}
                      y2={y2}
                      stroke="#facc15"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                    />
                    <circle cx={bx} cy={by} r="3" fill="#fef9c3" stroke="#a16207" strokeWidth="1" />
                  </g>
                );
              })}

              {/* Golden Wheel Rim Circle */}
              <circle cx="180" cy="166" r="118" fill="none" stroke="#713f12" strokeWidth="12" />
              <circle cx="180" cy="166" r="118" fill="none" stroke="#eab308" strokeWidth="7" />
              <circle cx="180" cy="166" r="118" fill="none" stroke="#fef08a" strokeWidth="2" strokeDasharray="6 14" />

              {/* Center Hub Outer Ring */}
              <circle cx="180" cy="166" r="56" fill="#eab308" stroke="#78350f" strokeWidth="3.5" />
              {/* 16 Marquee Lights around hub */}
              {Array.from({ length: 16 }).map((_, i) => {
                const a = (i * 22.5 * Math.PI) / 180;
                const lx = 180 + Math.cos(a) * 51.5;
                const ly = 166 + Math.sin(a) * 51.5;
                return (
                  <circle
                    key={i}
                    cx={lx}
                    cy={ly}
                    r="2.4"
                    fill={i % 2 === 0 ? '#fef9c3' : '#fde047'}
                  />
                );
              })}
              {/* Center Hub Inner Red Circle */}
              <circle cx="180" cy="166" r="46" fill="url(#hubRed)" stroke="#991b1b" strokeWidth="2" />

              {/* Decorative Center Food Platter + Knife & Fork */}
              <g opacity="0.9">
                {/* Burger / Feast dome at top of hub */}
                <path d="M157 154 C157 137 203 137 203 154 Z" fill="#f59e0b" stroke="#78350f" strokeWidth="2" />
                <ellipse cx="180" cy="154" rx="25" ry="6" fill="#22c55e" stroke="#14532d" strokeWidth="1.5" />
                <ellipse cx="180" cy="158" rx="24" ry="5" fill="#b45309" stroke="#78350f" strokeWidth="1.5" />
                {/* Knife on left */}
                <path d="M137 134 C134 142 135 152 139 156 L140 174 L144 174 L144 134 Z" fill="#e2e8f0" stroke="#475569" strokeWidth="1.5" />
                {/* Fork on right */}
                <path d="M216 134 L216 150 C216 154 218 156 218 160 L218 174 L222 174 L222 160 C222 156 224 154 224 150 L224 134 M219 134 L219 148 M221.5 134 L221.5 148" fill="#e2e8f0" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" />
              </g>
            </svg>

            {/* Center Hub Live Status Overlay (Round + Select Time + 17s) */}
            <div
              className="pointer-events-none absolute flex flex-col items-center justify-center text-center"
              style={{
                left: '50%',
                top: '166px',
                transform: 'translate(-50%, -44%)',
                width: '94px',
              }}
            >
              <span
                className="text-[11px] font-black text-white leading-tight whitespace-nowrap"
                style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
              >
                Round: {roundNumber}
              </span>
              <span
                className="text-[11px] font-extrabold text-[#fef08a] leading-tight mt-0.5"
                style={{ textShadow: '0 1px 2px rgba(0,0,0,0.85)' }}
              >
                {phase === 'spinning' ? 'Spinning...' : phase === 'result' ? 'Winner!' : 'Select Time'}
              </span>
              <div className="mt-1 px-3 py-0.5 rounded-full bg-[#991b1b]/95 border border-[#fca5a5]/50 shadow-inner">
                <span className="font-display font-black text-[18px] leading-none text-[#fef08a] tabular-nums">
                  {phase === 'betting' ? `${betSeconds}s` : phase === 'spinning' ? '...' : 'GO'}
                </span>
              </div>
            </div>

            {/* 8 Interactive Circular Food Pods */}
            {FOOD_PODS.map((pod, idx) => {
              const rad = ((pod.angleDeg - 90) * Math.PI) / 180;
              const radiusPx = 122;
              const centerX = 174;
              const centerY = 160;
              const x = centerX + Math.cos(rad) * radiusPx;
              const y = centerY + Math.sin(rad) * radiusPx;

              const podBet = Number(bets[pod.id] || 0);
              const isSpotlight = (phase === 'spinning' || phase === 'result') && spotlightIndex === idx;
              const isWinner =
                phase === 'result' &&
                (winnerId === pod.id ||
                  (winnerId === 'salad' && pod.group === 'salad') ||
                  (winnerId === 'pizza' && pod.group === 'pizza'));
              const isSteakDefaultHighlight =
                phase === 'betting' && totalBet === 0 && pod.id === 'steak';

              return (
                <button
                  key={pod.id}
                  type="button"
                  onClick={() => placeSingleBet(pod.id)}
                  disabled={phase !== 'betting'}
                  aria-label={`Bet on ${pod.name} with ${pod.mult} times`}
                  style={{
                    left: `${x}px`,
                    top: `${y}px`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`absolute w-[74px] h-[74px] rounded-full transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-300 ${
                    phase === 'betting' ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  {/* Outer Ring (red highlight on Steak/spotlight/winner, warm gold otherwise) */}
                  <div
                    className={`w-full h-full rounded-full p-[2.5px] shadow-[0_4px_10px_rgba(0,0,0,0.65)] ${
                      isWinner
                        ? 'bg-gradient-to-b from-[#fef08a] via-[#ef4444] to-[#dc2626] ring-4 ring-yellow-300/90'
                        : isSpotlight
                        ? 'bg-gradient-to-b from-[#fde047] to-[#ef4444] ring-3 ring-amber-300/80'
                        : isSteakDefaultHighlight || podBet > 0
                        ? 'bg-gradient-to-b from-[#ef4444] to-[#b91c1c] ring-2 ring-red-400/75'
                        : 'bg-gradient-to-b from-[#fde68a] to-[#a16207]'
                    }`}
                  >
                    {/* Two-tone interior: Off-white food top + Golden-olive multiplier bottom */}
                    <div className="relative w-full h-full rounded-full overflow-hidden border border-[#5c2d0c] bg-[#eef0ec] flex flex-col">
                      <div className="h-[58%] w-full flex items-center justify-center pt-1">
                        <FoodArtwork id={pod.id} className="w-[38px] h-[38px] drop-shadow-sm" />
                      </div>
                      <div className="h-[42%] w-full bg-gradient-to-b from-[#ded072] to-[#c7b34c] border-t border-[#8a7728]/70 flex items-center justify-center px-0.5">
                        <span className="text-[9.5px] font-extrabold text-[#3b2806] leading-none whitespace-nowrap">
                          with {pod.mult} times
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Placed Bet Chip Badge */}
                  {podBet > 0 && (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-gradient-to-b from-[#ef4444] to-[#991b1b] border border-yellow-300 text-[#fef08a] text-[9px] font-black shadow-md whitespace-nowrap tabular-nums">
                      {formatCompactBet(podBet)}
                    </span>
                  )}

                  {/* Subtle Pointer Hand on 45x Steak before first bet (matching screenshot) */}
                  {isSteakDefaultHighlight && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-2.5 -bottom-1.5 text-[22px] drop-shadow-[0_2px_3px_rgba(0,0,0,0.8)]"
                    >
                      👆
                    </span>
                  )}
                </button>
              );
            })}

            {/* LEFT PEDESTAL: Salad > */}
            <button
              type="button"
              onClick={() => placeGroupBet('salad')}
              disabled={phase !== 'betting'}
              className="absolute left-3.5 bottom-0 flex flex-col items-center group active:scale-95 transition disabled:opacity-80"
              title="Quick bet on all 4 Salad foods (Tomato, Cabbage, Corn, Carrot)"
            >
              <div className="relative -mb-1.5 z-10">
                <FoodArtwork id="salad" className="w-10 h-10 drop-shadow-[0_3px_5px_rgba(0,0,0,0.65)] group-hover:scale-105 transition-transform" />
                {saladBetTotal > 0 && (
                  <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full bg-emerald-600 border border-yellow-200 text-white text-[8px] font-black tabular-nums shadow">
                    {formatCompactBet(saladBetTotal)}
                  </span>
                )}
              </div>
              <div className="px-2.5 py-0.5 rounded-t-md bg-gradient-to-b from-[#fda4af] to-[#fb7185] border-2 border-[#7f1d1d] shadow-md text-[11px] font-black text-[#4c0519] whitespace-nowrap">
                Salad &gt;
              </div>
            </button>

            {/* RIGHT PEDESTAL: Pizza > */}
            <button
              type="button"
              onClick={() => placeGroupBet('pizza')}
              disabled={phase !== 'betting'}
              className="absolute right-3.5 bottom-0 flex flex-col items-center group active:scale-95 transition disabled:opacity-80"
              title="Quick bet on all 4 Pizza/Meat foods (Hot Dog, Skewer, Chicken, Steak)"
            >
              <div className="relative -mb-1.5 z-10">
                <FoodArtwork id="pizza" className="w-10 h-10 drop-shadow-[0_3px_5px_rgba(0,0,0,0.65)] group-hover:scale-105 transition-transform" />
                {pizzaBetTotal > 0 && (
                  <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full bg-rose-600 border border-yellow-200 text-white text-[8px] font-black tabular-nums shadow">
                    {formatCompactBet(pizzaBetTotal)}
                  </span>
                )}
              </div>
              <div className="px-2.5 py-0.5 rounded-t-md bg-gradient-to-b from-[#fda4af] to-[#fb7185] border-2 border-[#7f1d1d] shadow-md text-[11px] font-black text-[#4c0519] whitespace-nowrap">
                Pizza &gt;
              </div>
            </button>

            {/* Floating Result Toast inside Wheel Stage when round settles */}
            {phase === 'result' && roundResultBanner && (
              <div className="pointer-events-none absolute inset-x-4 top-1/2 -translate-y-1/2 z-30 flex justify-center">
                <div className="px-4 py-2 rounded-2xl bg-[#1a0b1e]/95 border-2 border-[#fde047] shadow-[0_10px_30px_rgba(0,0,0,0.85)] flex items-center gap-2.5">
                  <FoodArtwork id={roundResultBanner.food.id} className="w-9 h-9 shrink-0" />
                  <div className="text-left">
                    <div className="text-xs font-black text-[#fde047]">
                      {roundResultBanner.food.name} · {roundResultBanner.food.multLabel}
                    </div>
                    <div className="text-[11px] font-bold text-white tabular-nums">
                      {roundResultBanner.wonCoins > 0
                        ? `You won +${roundResultBanner.wonCoins.toLocaleString()} coins!`
                        : roundResultBanner.betCoins > 0
                        ? 'Try next round!'
                        : 'Round settled'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* GOLDEN TRAPEZOIDAL BETTING STAGE */}
          <div
            className="relative mx-0.5 rounded-2xl border-2 border-[#713f12] px-3 pt-2 pb-2.5 shadow-[0_6px_0_#713f12,0_10px_22px_rgba(0,0,0,0.65)]"
            style={{
              background: 'linear-gradient(180deg, #ebd04c 0%, #dfc030 55%, #c9a41a 100%)',
            }}
          >
            {/* 1 Select Amount  |  2 Select Food  +  Last Bet / 2x */}
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1">
                  <span className="w-4 h-4 rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white text-[10px] font-black flex items-center justify-center shadow-sm">
                    1
                  </span>
                  <span className="text-[11px] font-extrabold text-[#422006]">Amount</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-4 h-4 rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white text-[10px] font-black flex items-center justify-center shadow-sm">
                    2
                  </span>
                  <span className="text-[11px] font-extrabold text-[#422006]">Food</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={phase !== 'betting' || betSeconds <= 0 || lastBetSum <= 0}
                  onClick={handleRebet}
                  className="h-6 px-2 rounded-lg bg-[#422006] hover:bg-[#5c2c09] border border-[#fef08a]/60 text-[#fef08a] text-[10px] font-black uppercase tracking-wide flex items-center gap-1 shadow-sm disabled:opacity-40 transition"
                >
                  <Repeat className="w-3 h-3" />
                  Last Bet
                </button>
                <button
                  type="button"
                  disabled={phase !== 'betting' || betSeconds <= 0 || totalBet <= 0 || totalBet > availableDisplayCoins}
                  onClick={handleDouble}
                  className="h-6 px-2 rounded-lg bg-[#7c2d12] hover:bg-[#9a3412] border border-[#fef08a]/60 text-[#fef08a] text-[10px] font-black uppercase shadow-sm disabled:opacity-40 transition"
                >
                  2×
                </button>
              </div>
            </div>

            {/* 4 Exact Coin Chip Cards: 10K, 100K, 1M, 10M */}
            <div className="grid grid-cols-4 gap-2">
              {CHIPS.map((chip) => {
                const isSelected = selectedChip === chip.value;
                return (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => {
                      playArcadeTone(soundOn, 580, 0.04, 'sine', 0.05);
                      setSelectedChip(chip.value);
                    }}
                    className={`relative h-[58px] rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 transition-transform duration-150 active:scale-95 ${
                      isSelected
                        ? 'border-[#5c160b] -translate-y-0.5 shadow-[0_3px_0_#7c2d12,0_6px_12px_rgba(220,38,38,0.4)]'
                        : 'border-[#5c3d18] shadow-[0_2px_0_#78521c]'
                    }`}
                    style={{
                      background: isSelected
                        ? 'linear-gradient(180deg, #ff7e5f 0%, #f43f5e 65%, #e11d48 100%)'
                        : 'linear-gradient(180deg, #f3f4f6 0%, #dbe0e6 100%)',
                    }}
                  >
                    {/* 4 Corner Dots */}
                    <span className="absolute top-1 left-1 w-1 h-1 rounded-full bg-[#451a03]/60" />
                    <span className="absolute top-1 right-1 w-1 h-1 rounded-full bg-[#451a03]/60" />
                    <span className="absolute bottom-1 left-1 w-1 h-1 rounded-full bg-[#451a03]/60" />
                    <span className="absolute bottom-1 right-1 w-1 h-1 rounded-full bg-[#451a03]/60" />

                    {/* Golden C Coin Emblem */}
                    <span className="w-7 h-7 rounded-full bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#ca8a04] border-2 border-[#a16207] shadow-inner flex items-center justify-center text-[#854d0e] font-display font-black text-[13px] leading-none">
                      C
                    </span>
                    <span
                      className={`text-[12px] font-black leading-none tabular-nums ${
                        isSelected ? 'text-[#fef08a]' : 'text-[#b45309]'
                      }`}
                    >
                      {chip.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* TODAY'S PRIZE GRADIENT BAR (Cyan -> Purple -> Pink) */}
          <div
            className="mt-2.5 h-9 rounded-full px-4 flex items-center justify-between border border-white/20 shadow-md"
            style={{
              background: 'linear-gradient(90deg, #56c2cf 0%, #7d7ad8 55%, #b84fa5 100%)',
            }}
          >
            <span className="text-[13px] font-black text-[#1e1b4b]">Today&apos;s prize:</span>
            <div className="flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-gradient-to-b from-[#fef08a] to-[#eab308] border border-[#854d0e] text-[#713f12] text-[10px] font-black flex items-center justify-center leading-none">
                C
              </span>
              <span className="text-[14px] font-black text-[#1e1b4b] tabular-nums">
                {todayPrize.toLocaleString()}
              </span>
            </div>
          </div>

          {/* RESULTS STRIP (8 recent winning food icons + "New" pill on first) */}
          <div className="mt-2 rounded-xl bg-[#27273b]/90 border border-white/10 px-2.5 py-2 flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-200 shrink-0">Results</span>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 justify-between">
              {results.slice(0, 8).map((fid, idx) => (
                <div
                  key={`${fid}-${idx}`}
                  className="relative w-8 h-8 rounded-full bg-white border border-slate-300 flex items-center justify-center shrink-0 shadow-sm"
                >
                  <FoodArtwork id={fid} className="w-6 h-6" />
                  {idx === 0 && (
                    <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1 rounded bg-[#facc15] border border-[#854d0e] text-[#422006] text-[7.5px] font-black leading-tight">
                      New
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* TODAY'S PRIZE RANKING STRIP */}
          <button
            type="button"
            onClick={() => setShowRankingModal(true)}
            className="mt-2 w-full rounded-xl bg-[#27273b]/90 hover:bg-[#31314a] border border-white/10 px-3 py-2 flex items-center justify-between gap-2 transition text-left"
          >
            <div className="text-[11px] font-bold text-slate-200 leading-tight shrink-0">
              Today&apos;s Prize
              <br />
              Ranking
            </div>

            {topWinner ? (
              <div className="flex items-center gap-2 min-w-0 flex-1 justify-center">
                <div className="relative shrink-0">
                  <UserAvatar
                    src={topWinner.avatarUrl}
                    name={topWinner.username}
                    className="w-9 h-9 rounded-full ring-2 ring-[#facc15] object-cover"
                  />
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-gradient-to-b from-[#fef08a] to-[#d97706] border border-[#78350f] text-[#451a03] text-[8px] font-black flex items-center justify-center">
                    1
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-[12px] font-extrabold text-white truncate max-w-[140px]">
                    {topWinner.username}
                  </div>
                  <div className="flex items-center gap-1 text-[12px] font-black text-[#fde047] tabular-nums">
                    <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-b from-[#fef08a] to-[#eab308] text-[#713f12] text-[8px] font-black flex items-center justify-center leading-none">
                      C
                    </span>
                    {topWinner.totalWon.toLocaleString()}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-[11px] font-semibold text-slate-400 flex-1 text-center">
                Play a round to claim #1 today
              </div>
            )}

            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>
        </div>

        {/* SAME PREMIUM WINNING CARD AS ALL OTHER GAMES */}
        <PremiumRoundResultCard
          open={phase === 'result' && Boolean(roundResultBanner)}
          gameName="Delicious"
          outcomeTitle={
            roundResultBanner
              ? `${roundResultBanner.food.name} (${roundResultBanner.food.mult}×)`
              : ''
          }
          wonCoins={roundResultBanner?.wonCoins || 0}
          betCoins={roundResultBanner?.betCoins || 0}
          user={user}
        />

        {/* HELP / RULES MODAL */}
        {showHelp && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-3xl bg-[#1a132c] border-2 border-amber-400/50 p-4 text-white space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-black text-base text-[#fde047]">
                  How to Play Delicious
                </h3>
                <button
                  type="button"
                  onClick={() => setShowHelp(false)}
                  aria-label="Close rules"
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs text-slate-200 space-y-1.5 list-decimal list-inside">
                <li>Select a coin chip amount (10K, 100K, 1M, or 10M).</li>
                <li>Tap any food on the Ferris wheel before the 17s countdown ends.</li>
                <li>
                  Tap <strong className="text-emerald-300">Salad &gt;</strong> to bet all 4 veggies (5×) at once, or{' '}
                  <strong className="text-rose-300">Pizza &gt;</strong> to bet all 4 meats (10×–45×) at once.
                </li>
                <li>When the wheel stops on your chosen food, your bet multiplies by its prize rate!</li>
              </ol>
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {FOOD_PODS.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-white/10 border border-white/10 p-1.5 flex flex-col items-center gap-0.5"
                  >
                    <FoodArtwork id={p.id} className="w-7 h-7" />
                    <span className="text-[10px] font-bold text-amber-300">{p.mult}×</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TODAY'S PRIZE RANKING MODAL */}
        {showRankingModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-3xl bg-[#1a132c] border-2 border-amber-400/50 p-4 text-white space-y-3 shadow-2xl max-h-[80vh] flex flex-col">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[#fde047]" />
                  <h3 className="font-display font-black text-base text-[#fde047]">
                    Today&apos;s Prize Ranking
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRankingModal(false)}
                  aria-label="Close ranking"
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2 overflow-y-auto pr-1">
                {ranking.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No winners yet today. Place a bet to take the #1 spot!
                  </p>
                ) : (
                  ranking.map((entry, idx) => (
                    <div
                      key={entry.userId}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-white/5 border border-white/10 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                              ? 'bg-slate-300 text-slate-950'
                              : idx === 2
                              ? 'bg-orange-500 text-white'
                              : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <UserAvatar
                          src={entry.avatarUrl}
                          name={entry.username}
                          className="w-8 h-8 rounded-full object-cover shrink-0"
                        />
                        <span className="text-xs font-bold text-white truncate">
                          {entry.username}
                        </span>
                      </div>
                      <span className="text-xs font-black text-[#fde047] tabular-nums shrink-0">
                        🪙 {entry.totalWon.toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
