import React, { useEffect, useRef, useState } from 'react';
import { History, Settings, Volume2, VolumeX, X } from 'lucide-react';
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

interface TeenPattiGameProps {
  roomId: string;
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

type HouseId = 'fish' | 'tiger' | 'crown';
type Suit = 'S' | 'H' | 'D' | 'C';

interface CardObj {
  rank: number;
  label: string;
  suit: Suit;
}

interface HouseHand {
  cards: CardObj[];
  category: number;
  handName: string;
  numericScore: number;
}

const ROUND_SECONDS = 13;

const CHIP_OPTIONS = [
  { label: '500K', value: 500_000 },
  { label: '1M', value: 1_000_000 },
  { label: '2M', value: 2_000_000 },
  { label: '5M', value: 5_000_000 },
  { label: '10M', value: 10_000_000 },
] as const;

const HOUSES: Array<{
  id: HouseId;
  label: string;
  accent: string;
  badgeBg: string;
}> = [
  {
    id: 'fish',
    label: 'Fish',
    accent: 'from-cyan-900/45 via-[#072b20] to-[#041a13]',
    badgeBg: 'from-cyan-300 via-sky-500 to-blue-700',
  },
  {
    id: 'tiger',
    label: 'Tiger',
    accent: 'from-amber-900/45 via-[#072b20] to-[#041a13]',
    badgeBg: 'from-amber-300 via-orange-500 to-amber-800',
  },
  {
    id: 'crown',
    label: 'Crown',
    accent: 'from-yellow-900/45 via-[#072b20] to-[#041a13]',
    badgeBg: 'from-yellow-200 via-amber-400 to-amber-700',
  },
];

function formatCompact(val: number): string {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(val);
}

function suitSymbol(suit: Suit): string {
  if (suit === 'S') return '♠';
  if (suit === 'H') return '♥';
  if (suit === 'D') return '♦';
  return '♣';
}

function isRedSuit(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

const HouseCrest: React.FC<{ house: HouseId }> = ({ house }) => {
  if (house === 'fish') {
    return (
      <svg viewBox="0 0 48 48" className="w-8 h-8 drop-shadow-[0_3px_5px_rgba(0,0,0,0.65)]" aria-hidden="true">
        <defs>
          <linearGradient id="tpFishGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#67e8f9" />
            <stop offset="55%" stopColor="#06b6d4" />
            <stop offset="100%" stopColor="#0e7490" />
          </linearGradient>
        </defs>
        <path d="M11 24c4-9 14-12 23-8 4 2 7 5 9 8-2 3-5 6-9 8-9 4-19 1-23-8z" fill="url(#tpFishGold)" stroke="#cffafe" strokeWidth="1.6" />
        <path d="M12 24L4 16v16l8-8z" fill="#22d3ee" stroke="#cffafe" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M22 14c3-4 8-5 11-2-3 1-6 2-8 4" fill="#a5f3fc" />
        <path d="M23 34c3 3 7 4 10 2-3-1-5-2-7-3" fill="#0891b2" />
        <circle cx="35.5" cy="22" r="2.1" fill="#082f49" />
        <circle cx="36.2" cy="21.3" r="0.7" fill="#ffffff" />
      </svg>
    );
  }
  if (house === 'tiger') {
    return (
      <svg viewBox="0 0 48 48" className="w-8 h-8 drop-shadow-[0_3px_5px_rgba(0,0,0,0.65)]" aria-hidden="true">
        <defs>
          <linearGradient id="tpTigerFur" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fcd34d" />
            <stop offset="60%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
        </defs>
        <circle cx="12" cy="14" r="5" fill="#d97706" stroke="#fef3c7" strokeWidth="1.4" />
        <circle cx="36" cy="14" r="5" fill="#d97706" stroke="#fef3c7" strokeWidth="1.4" />
        <path d="M9 24c0-9 6.5-15 15-15s15 6 15 15c0 8.5-6 15-15 15S9 32.5 9 24z" fill="url(#tpTigerFur)" stroke="#fef3c7" strokeWidth="1.6" />
        <path d="M21 10l3 6 3-6M13 18l5 2-4 2M35 18l-5 2 4 2" stroke="#451a03" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <ellipse cx="24" cy="31" rx="7" ry="5.2" fill="#fef3c7" />
        <polygon points="24,26.5 21,29.5 27,29.5" fill="#9f1239" />
        <circle cx="18.5" cy="23.5" r="2" fill="#1c1917" />
        <circle cx="29.5" cy="23.5" r="2" fill="#1c1917" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className="w-8 h-8 drop-shadow-[0_3px_5px_rgba(0,0,0,0.65)]" aria-hidden="true">
      <defs>
        <linearGradient id="tpCrownGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <path d="M7 33L4 16l11 8 9-13 9 13 11-8-3 17H7z" fill="url(#tpCrownGold)" stroke="#fef9c3" strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="8" y="34" width="32" height="5" rx="2" fill="#d97706" stroke="#fef08a" strokeWidth="1.4" />
      <circle cx="24" cy="9.5" r="2.3" fill="#fef08a" />
      <circle cx="24" cy="26.5" r="2.6" fill="#e11d48" stroke="#fef08a" strokeWidth="1" />
    </svg>
  );
};

const PlayingCardBack: React.FC<{ index: number }> = ({ index }) => {
  const tilts = ['-rotate-10 translate-y-1.5', 'rotate-0 -translate-y-1 z-10', 'rotate-10 translate-y-1.5'];
  const offsets = ['left-[3%]', 'left-[29%]', 'left-[55%]'];
  return (
    <div
      className={`absolute top-1 ${offsets[index]} w-[42%] aspect-[2.5/3.5] rounded-lg border border-amber-300 bg-gradient-to-br from-[#881337] via-[#4c0519] to-[#23020d] shadow-[0_6px_14px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center justify-center transition-transform duration-200 ${tilts[index]}`}
    >
      <div className="w-[80%] h-[84%] rounded-[5px] border border-amber-300/70 bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.32),transparent_68%)] flex items-center justify-center">
        <div className="w-5 h-5 rotate-45 border border-amber-300/85 bg-amber-400/20 flex items-center justify-center">
          <span className="-rotate-45 text-[10px] font-black text-amber-200">♠</span>
        </div>
      </div>
    </div>
  );
};

const PlayingCardFace: React.FC<{ card: CardObj; index: number }> = ({ card, index }) => {
  const red = isRedSuit(card.suit);
  const sym = suitSymbol(card.suit);
  const tilts = ['-rotate-10 translate-y-1.5', 'rotate-0 -translate-y-1 z-10', 'rotate-10 translate-y-1.5'];
  const offsets = ['left-[3%]', 'left-[29%]', 'left-[55%]'];
  return (
    <div
      className={`absolute top-1 ${offsets[index]} w-[42%] aspect-[2.5/3.5] rounded-lg border border-amber-200/80 bg-gradient-to-b from-white via-slate-50 to-slate-200 shadow-[0_8px_16px_rgba(0,0,0,0.75)] flex flex-col justify-between p-1 transition-transform duration-200 ${tilts[index]}`}
    >
      <div className={`flex flex-col items-start leading-none font-black ${red ? 'text-red-600' : 'text-slate-900'}`}>
        <span className="text-[11px] sm:text-xs">{card.label}</span>
        <span className="text-[10px] leading-none">{sym}</span>
      </div>
      <div className={`self-center text-base sm:text-lg leading-none font-black ${red ? 'text-red-600' : 'text-slate-900'}`}>
        {sym}
      </div>
      <div className={`self-end rotate-180 flex flex-col items-start leading-none font-black ${red ? 'text-red-600' : 'text-slate-900'}`}>
        <span className="text-[10px]">{card.label}</span>
      </div>
    </div>
  );
};

export const TeenPattiGame: React.FC<TeenPattiGameProps> = ({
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
    gameKey: 'teenpatti',
    roomId,
    userId: user.id,
    user,
    onUpdateUser,
    onToast,
  });

  const [selectedChip, setSelectedChip] = useState<number>(500_000);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState<number>(0);

  const [hands, setHands] = useState<Record<HouseId, HouseHand> | null>(null);
  const [winnerHouse, setWinnerHouse] = useState<HouseId | null>(null);
  const [lastWonCoins, setLastWonCoins] = useState<number>(0);
  const [lastTotalBet, setLastTotalBet] = useState<number>(0);

  const userRef = useRef(user);
  userRef.current = user;
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const settledRoundRef = useRef<number>(0);
  const lastBeepSecRef = useRef<number>(-1);

  const phase: 'betting' | 'revealing' | 'result' =
    syncedState?.phase === 'spinning'
      ? 'revealing'
      : syncedState?.phase === 'result'
      ? 'result'
      : 'betting';
  const countdown = remainingSec;
  const bets: Record<HouseId, number> = {
    fish: Number(syncedState?.myBets?.fish || 0),
    tiger: Number(syncedState?.myBets?.tiger || 0),
    crown: Number(syncedState?.myBets?.crown || 0),
  };

  const totalBetPlaced = bets.fish + bets.tiger + bets.crown;
  const lastBetSum = Object.values(lastBets).reduce<number>((s, v) => s + Number(v || 0), 0);
  const recentWinners: HouseId[] =
    syncedState?.history && syncedState.history.length > 0
      ? (syncedState.history.filter(
          (id): id is HouseId => id === 'fish' || id === 'tiger' || id === 'crown'
        ) as HouseId[])
      : ['crown', 'tiger', 'fish', 'crown', 'fish', 'tiger'];

  useEffect(() => {
    if (phase !== 'betting') {
      lastBeepSecRef.current = -1;
      return;
    }
    if (countdown <= 3 && countdown > 0 && lastBeepSecRef.current !== countdown) {
      lastBeepSecRef.current = countdown;
      if (soundOnRef.current) playArcadeTone(true, 660, 0.05, 'sine', 0.08);
    }
  }, [phase, countdown]);

  useEffect(() => {
    if (!syncedState) return;
    if (syncedState.phase === 'betting') {
      setHands(null);
      setWinnerHouse(null);
      setLastWonCoins(0);
      setLastTotalBet(0);
      return;
    }
    if (syncedState.phase === 'spinning') {
      if (soundOnRef.current) playArcadeTone(true, 880, 0.08, 'triangle', 0.09);
      return;
    }
    if (
      syncedState.phase === 'result' &&
      syncedState.currentResult &&
      settledRoundRef.current !== syncedState.roundNumber
    ) {
      settledRoundRef.current = syncedState.roundNumber;
      const res = syncedState.currentResult;
      const betCoins = syncedState.myPayout?.betCoins ?? 0;
      const wonCoins = syncedState.myPayout?.wonCoins ?? 0;

      if (res.hands) {
        setHands(res.hands);
      }
      setWinnerHouse(res.winnerId as HouseId);
      setLastWonCoins(wonCoins);
      setLastTotalBet(betCoins);
      if (betCoins > 0) setHistoryRefreshKey((k) => k + 1);

      if (soundOnRef.current) {
        if (wonCoins > 0) playWinFanfare(true);
        else playArcadeTone(true, 520, 0.12, 'triangle', 0.14);
      }
    }
  }, [syncedState]);

  const handleSelectHouse = (house: HouseId) => {
    if (phase !== 'betting' || countdown <= 0) return;
    if ((userRef.current.coins ?? 0) < selectedChip) {
      onToast('Insufficient coins balance for this bet.');
      return;
    }
    if (soundOn) playArcadeTone(true, 740, 0.05, 'triangle', 0.1);
    void placeBet({ [house]: selectedChip });
  };

  const handleRebet = () => {
    if (phase !== 'betting' || countdown <= 0 || lastBetSum <= 0) return;
    if ((userRef.current.coins ?? 0) < lastBetSum) {
      onToast('Insufficient coins to repeat last bet!');
      return;
    }
    if (soundOn) playArcadeTone(true, 740, 0.05, 'triangle', 0.09);
    void placeBet(lastBets);
  };

  const handleDoubleBets = () => {
    if (phase !== 'betting' || countdown <= 0 || totalBetPlaced <= 0) return;
    if (totalBetPlaced > (userRef.current.coins ?? 0)) {
      onToast('Insufficient coins to double stake!');
      return;
    }
    if (soundOn) playArcadeTone(true, 800, 0.05, 'triangle', 0.09);
    void placeBet(bets);
  };

  const winnerLabel =
    winnerHouse === 'fish' ? 'FISH' : winnerHouse === 'tiger' ? 'TIGER' : winnerHouse === 'crown' ? 'CROWN' : '';

  const statusHeadline = (() => {
    if (phase === 'revealing') return 'DEALING 3 LUXURY CARDS...';
    if (phase === 'result' && winnerHouse && hands) {
      return `${winnerLabel} WINS · ${hands[winnerHouse].handName.toUpperCase()}`;
    }
    if (countdown === 0) return 'BETS LOCKED · PREPARING DEAL';
    if (totalBetPlaced > 0) return `STAKE ${formatCompact(totalBetPlaced)} 🪙 · TAP HOUSE TO STACK`;
    return 'SELECT 3D CHIP & TAP FISH, TIGER OR CROWN';
  })();

  const timerPhase: 'betting' | 'active' | 'win' | 'lose' | 'idle' =
    phase === 'betting'
      ? 'betting'
      : phase === 'revealing'
      ? 'active'
      : lastWonCoins > 0
      ? 'win'
      : lastTotalBet > 0
      ? 'lose'
      : 'idle';

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4">
      {/* 3D Monte Carlo Mahogany & Emerald Baize Table */}
      <div
        className="relative w-full max-w-[440px] max-h-[93dvh] mx-auto rounded-3xl overflow-hidden border-2 border-[#e5b84b]/80 flex flex-col select-none text-white"
        style={{
          background: 'linear-gradient(180deg, #2b1109 0%, #160804 55%, #0c0402 100%)',
          boxShadow: '0 30px 90px rgba(0,0,0,0.95), 0 0 38px rgba(212,162,58,0.22)',
        }}
      >
        {/* Top Carved Mahogany & Brass Rail */}
        <div className="px-4 pt-3 pb-2.5 flex items-center justify-between border-b border-[#e5b84b]/35 bg-gradient-to-r from-[#3a160c] via-[#4d1e11] to-[#3a160c] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-200 via-yellow-500 to-amber-800 flex items-center justify-center shadow-[0_4px_12px_rgba(245,158,11,0.45)] border border-amber-100/80 shrink-0">
              <span className="text-lg font-black text-[#2b120b]">♠</span>
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-display font-black tracking-wide text-amber-100 uppercase leading-tight truncate">
                Teen Patti
              </h3>
              <p className="text-[10px] font-bold text-amber-300/85 tracking-wider uppercase leading-tight">
                Fish 2.9× · Center Tiger 8× · Crown 2.9×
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
              aria-label="Close Teen Patti"
              className="w-8 h-8 rounded-xl bg-rose-600/80 border border-rose-300/45 text-white flex items-center justify-center hover:bg-rose-500 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main 3D Emerald Velvet Baize Surface */}
        <div
          className="relative flex-1 px-3 py-3 flex flex-col gap-3 overflow-y-auto"
          style={{
            background:
              'radial-gradient(ellipse at 50% 0%, #19744a 0%, #0b442b 48%, #041f13 100%)',
            boxShadow: 'inset 0 0 46px rgba(0,0,0,0.75)',
          }}
        >
          {/* Recessed Gold Table Inlay Border */}
          <div className="pointer-events-none absolute inset-2 rounded-2xl border border-amber-300/25 shadow-[inset_0_0_24px_rgba(251,191,36,0.08)]" />

          {/* 3D Chronograph Dealer HUD Bar */}
          <div className="relative z-10 flex items-center gap-3 px-3 py-2 rounded-2xl bg-black/50 border border-amber-300/40 shadow-[inset_0_3px_10px_rgba(0,0,0,0.8)]">
            <PremiumChronographTimer
              seconds={countdown}
              maxSeconds={ROUND_SECONDS}
              phase={timerPhase}
              phaseLabel={phase === 'betting' ? 'BET' : phase === 'revealing' ? 'DEAL' : 'END'}
              size="sm"
            />

            <div className="min-w-0 flex-1">
              <div className="text-[11px] sm:text-xs font-display font-black tracking-wide text-amber-100 uppercase truncate">
                {statusHeadline}
              </div>

              <div className="mt-1 h-5 flex items-center">
                {phase === 'result' && lastTotalBet > 0 ? (
                  <div
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[10px] font-black tabular-nums shadow ${
                      lastWonCoins > 0
                        ? 'bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950'
                        : 'bg-gradient-to-r from-rose-600 to-red-500 text-white'
                    }`}
                  >
                    {lastWonCoins > 0
                      ? `YOU WON +${lastWonCoins.toLocaleString()} 🪙`
                      : `YOU LOST -${lastTotalBet.toLocaleString()} 🪙`}
                  </div>
                ) : (
                  <div className="text-[10px] font-semibold text-emerald-200/80 truncate">
                    Trail &gt; Pure Seq &gt; Seq &gt; Color &gt; Pair
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Results Strip */}
          <div className="relative z-10 px-2.5 py-1.5 rounded-2xl bg-black/45 border border-amber-300/25 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/40 text-[9px] font-black uppercase text-amber-200 shrink-0">
              Recent
            </span>
            {recentWinners.slice(0, 8).map((hid, idx) => (
              <div
                key={`${hid}_${idx}`}
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-black uppercase flex items-center gap-1 shrink-0 ${
                  hid === 'crown'
                    ? 'bg-amber-500/25 border-amber-300/60 text-amber-200'
                    : hid === 'tiger'
                    ? 'bg-orange-500/25 border-orange-300/60 text-orange-200'
                    : 'bg-cyan-500/25 border-cyan-300/60 text-cyan-200'
                }`}
              >
                {idx === 0 && (
                  <span className="px-1 rounded bg-rose-600 text-[7px] font-black text-white">
                    NEW
                  </span>
                )}
                <span>{hid === 'fish' ? '🐟 Fish' : hid === 'tiger' ? '🐯 Tiger' : '👑 Crown'}</span>
              </div>
            ))}
          </div>

          {/* 3 Sculpted 3D House Pedestals */}
          <div className="relative z-10 grid grid-cols-3 gap-2.5 flex-1">
            {HOUSES.map((house) => {
              const hand = hands?.[house.id];
              const isWinner = phase === 'result' && winnerHouse === house.id;
              const isLoserReveal = phase === 'result' && winnerHouse !== null && winnerHouse !== house.id;
              const stake = bets[house.id];

              return (
                <button
                  key={house.id}
                  type="button"
                  onClick={() => handleSelectHouse(house.id)}
                  disabled={phase !== 'betting' || countdown <= 0}
                  aria-label={`Bet coins on ${house.label}`}
                  className={`relative rounded-2xl p-2 flex flex-col justify-between min-h-[200px] sm:min-h-[216px] border-2 transition-colors duration-150 text-left focus:outline-none bg-gradient-to-b ${house.accent} ${
                    isWinner
                      ? 'border-amber-200 ring-2 ring-amber-300/80 shadow-[0_0_28px_rgba(251,191,36,0.7),0_5px_0_#78350f] z-10'
                      : stake > 0
                      ? 'border-emerald-300 shadow-[0_5px_0_#064e3b,0_0_16px_rgba(16,185,129,0.35)]'
                      : isLoserReveal
                      ? 'border-white/10 opacity-65'
                      : 'border-amber-200/30 hover:border-amber-300/75 shadow-[0_5px_0_#02130b,inset_0_1px_0_rgba(255,255,255,0.12)]'
                  }`}
                >
                  {isWinner && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-gradient-to-b from-amber-200 to-amber-500 text-slate-950 text-[9px] font-black uppercase tracking-wider shadow border border-yellow-100 whitespace-nowrap">
                      ★ WINNER
                    </span>
                  )}

                  <div className="w-full flex flex-col items-center gap-1 pt-0.5">
                    <div
                      className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${house.badgeBg} p-1.5 flex items-center justify-center shadow-[0_4px_10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.5)] border border-white/40`}
                    >
                      <HouseCrest house={house.id} />
                    </div>
                    <span className="text-xs font-display font-black tracking-wider text-amber-50 uppercase">
                      {house.label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide ${
                        house.id === 'tiger'
                          ? 'bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-500 text-slate-950 shadow'
                          : 'bg-black/45 border border-amber-300/35 text-amber-200'
                      }`}
                    >
                      {house.id === 'tiger' ? '8× JACKPOT' : '2.9×'}
                    </span>
                  </div>

                  {/* 3 Fanned 3D Playing Cards */}
                  <div className="relative w-full h-[76px] sm:h-[84px] my-1">
                    {phase === 'result' && hand
                      ? hand.cards.map((card, idx) => (
                          <PlayingCardFace
                            key={`${house.id}_${card.rank}_${card.suit}_${idx}`}
                            card={card}
                            index={idx}
                          />
                        ))
                      : [0, 1, 2].map((idx) => (
                          <PlayingCardBack key={`${house.id}_back_${idx}`} index={idx} />
                        ))}
                  </div>

                  <div className="w-full pt-1">
                    {phase === 'result' && hand ? (
                      <div
                        className={`w-full py-1 px-1.5 rounded-lg text-center text-[10px] font-display font-black uppercase tracking-wide truncate ${
                          isWinner
                            ? 'bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950 shadow'
                            : 'bg-black/60 text-emerald-100/90 border border-white/10'
                        }`}
                      >
                        {hand.handName}
                      </div>
                    ) : stake > 0 ? (
                      <div className="w-full py-1 px-1.5 rounded-lg bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 text-center text-[10px] sm:text-[11px] font-black tabular-nums shadow">
                        🪙 {formatCompact(stake)}
                      </div>
                    ) : (
                      <div className="w-full py-1 px-1.5 rounded-lg bg-black/35 border border-amber-200/20 text-center text-[10px] font-bold text-emerald-100/80 uppercase">
                        Place Chip
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3D Mahogany & Gold Casino Chip Dock */}
        <PremiumBetDock
          chips={CHIP_OPTIONS}
          selectedChip={selectedChip}
          onSelectChip={(val) => {
            setSelectedChip(val);
            if (soundOn) playArcadeTone(true, 700, 0.04, 'sine', 0.07);
          }}
          disabled={phase !== 'betting'}
          user={user}
          totalBet={totalBetPlaced}
          chipSize="sm"
          accent="emerald"
          onRebet={handleRebet}
          canRebet={lastBetSum > 0}
          onDouble={handleDoubleBets}
          canDouble={totalBetPlaced > 0 && totalBetPlaced <= (user.coins ?? 0)}
          compactFormat={formatCompact}
        />

        {/* Royal YOU WIN Top-3 Card / Compact Lose Result Overlay */}
        <PremiumRoundResultCard
          open={phase === 'result' && winnerHouse !== null}
          gameName="Teen Patti"
          outcomeTitle={
            winnerHouse && hands
              ? `${HOUSES.find((h) => h.id === winnerHouse)?.label || winnerHouse} · ${hands[winnerHouse].handName}`
              : 'TEEN PATTI'
          }
          wonCoins={lastWonCoins}
          betCoins={lastTotalBet}
          user={user}
        />

        {/* Win / Loss Bet History Overlay */}
        {showHistory && (
          <div className="absolute inset-0 z-40 bg-[#110604]/96 backdrop-blur-md p-4 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-amber-400/25 mb-3">
              <h4 className="text-sm font-display font-black uppercase tracking-wider text-amber-200">
                Teen Patti History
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

        {/* 3D Settings & Hand Ranking Modal */}
        <PremiumGameSettingsModal
          open={showSettings}
          onClose={() => setShowSettings(false)}
          gameTitle="Teen Patti VIP"
          soundOn={soundOn}
          onToggleSound={() => setSoundOn((v) => !v)}
          payouts={[
            { label: 'Winning House', payout: '2.9×', highlight: true },
            { label: '1. Trail (3 of a Kind)', payout: 'Top Hand', highlight: true },
            { label: '2. Pure Sequence', payout: 'Rank #2' },
            { label: '3. Sequence', payout: 'Rank #3' },
            { label: '4. Color (Flush)', payout: 'Rank #4' },
            { label: '5. Pair / High Card', payout: 'Rank #5–6' },
          ]}
          rules={[
            'Select a 3D casino chip (500K – 10M) and tap Fish, Tiger, or Crown.',
            'Three cards are dealt to each house when the 13s chronograph hits 0.',
            'Highest Teen Patti hand wins 2.9× your placed house stake!',
          ]}
        />
      </div>
    </div>
  );
};
