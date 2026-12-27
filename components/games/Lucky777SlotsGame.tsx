import React, { useEffect, useRef, useState } from 'react';
import { Clock, Settings, Volume2, VolumeX, X, Sparkles } from 'lucide-react';
import { api } from '../../services/api';
import { UserProfile } from '../../types';
import { UserAvatar } from '../MediaFallback';
import { playArcadeTone, playWinFanfare } from '../../utils/arcadeAudio';
import { BettingHistoryPanel } from './BettingHistoryPanel';
import { GoldCoinChip } from './GoldCoinChip';
import {
  PremiumChronographTimer,
  PremiumGameSettingsModal,
  PremiumPlayerFooter,
  PremiumRoundResultCard,
} from './PremiumGameKit';

interface Lucky777SlotsGameProps {
  roomId: string;
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
  titleOverride?: string;
}

const SLOT_CHIPS = [
  { label: '50K', value: 50_000 },
  { label: '100K', value: 100_000 },
  { label: '500K', value: 500_000 },
  { label: '1M', value: 1_000_000 },
  { label: '5M', value: 5_000_000 },
  { label: '10M', value: 10_000_000 },
] as const;

const DEFAULT_GRID: string[][] = [
  ['🔔', '7️⃣', '🍇'],
  ['🔔', '7️⃣', '🍇'],
  ['🔔', '7️⃣', '🍇'],
];
const REEL_POOL = ['7️⃣', '👑', '💎', '🔔', '🍇', '🍒'];

export const Lucky777SlotsGame: React.FC<Lucky777SlotsGameProps> = ({
  roomId,
  user,
  onUpdateUser,
  onClose,
  onToast,
  titleOverride,
}) => {
  const [bet, setBet] = useState(50000);
  const [grid, setGrid] = useState<string[][]>(DEFAULT_GRID);
  const [spinningCols, setSpinningCols] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [winningLines, setWinningLines] = useState<number[]>([]);
  const [lastWin, setLastWin] = useState(0);
  const [todayWin, setTodayWin] = useState(0);
  const [outcomeLabel, setOutcomeLabel] = useState('');
  const [autoSpin, setAutoSpin] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [activeTab, setActiveTab] = useState<'play' | 'history'>('play');
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const ROUND_SECONDS = 13;
  const [phase, setPhase] = useState<'betting' | 'spinning' | 'result'>('betting');
  const [betSeconds, setBetSeconds] = useState(ROUND_SECONDS);
  const [roundCycle, setRoundCycle] = useState(0);
  const [roundArmed, setRoundArmed] = useState(false);
  const [topWinners, setTopWinners] = useState<Array<{ name: string; avatar: string }>>([]);

  useEffect(() => {
    let cancelled = false;
    api
      .getGameRoundWinners('Lucky 777 Slots')
      .then((res) => {
        if (cancelled) return;
        const real = (res.winners || []).map((w) => ({
          name: w.username || w.uniqueUid,
          avatar: w.avatarUrl || '',
        }));
        setTopWinners(real);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, [historyRefreshKey]);

  const autoSpinRef = useRef(autoSpin);
  autoSpinRef.current = autoSpin;
  const roundArmedRef = useRef(roundArmed);
  roundArmedRef.current = roundArmed;
  const spinningRef = useRef(false);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const mountedRef = useRef(true);
  const timeoutsRef = useRef<number[]>([]);
  const handleSpinRef = useRef<() => Promise<void>>(async () => {});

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

  useEffect(() => {
    if (!spinningCols.some(Boolean)) return;
    const id = window.setInterval(() => {
      setGrid((prev) =>
        prev.map((col, cIdx) =>
          spinningCols[cIdx]
            ? [
                REEL_POOL[Math.floor(Math.random() * REEL_POOL.length)],
                REEL_POOL[Math.floor(Math.random() * REEL_POOL.length)],
                REEL_POOL[Math.floor(Math.random() * REEL_POOL.length)],
              ]
            : col
        )
      );
    }, 70);
    return () => window.clearInterval(id);
  }, [spinningCols]);

  useEffect(() => {
    if (phase !== 'betting') return;
    const endsAt = Date.now() + ROUND_SECONDS * 1000;
    let lastShown = ROUND_SECONDS;
    let zeroHoldId: number | null = null;
    setBetSeconds(ROUND_SECONDS);
    const id = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      if (rem <= 0) {
        window.clearInterval(id);
        setBetSeconds(0);
        if (soundOnRef.current) playArcadeTone(true, 880, 0.08, 'triangle', 0.06);
        zeroHoldId = window.setTimeout(() => {
          if (!mountedRef.current) return;
          if (roundArmedRef.current || autoSpinRef.current) void handleSpinRef.current();
          else setRoundCycle((c) => c + 1);
        }, 650);
        return;
      }
      if (rem !== lastShown) {
        lastShown = rem;
        setBetSeconds(rem);
        if (soundOnRef.current && rem <= 3) playArcadeTone(true, 620, 0.05, 'sine', 0.05);
      }
    }, 200);
    return () => {
      window.clearInterval(id);
      if (zeroHoldId !== null) window.clearTimeout(zeroHoldId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, roundCycle]);

  const handleSpin = async () => {
    if (spinningRef.current) return;
    if (bet < 50_000) {
      onToast('Minimum bet is 50,000 Coins.');
      return;
    }
    if (user.coins < bet) {
      setAutoSpin(false);
      setRoundArmed(false);
      onToast('Insufficient coins for this bet!');
      return;
    }

    spinningRef.current = true;
    setPhase('spinning');
    setWinningLines([]);
    setLastWin(0);
    setOutcomeLabel('');
    setSpinningCols([true, true, true]);
    playArcadeTone(soundOnRef.current, 320, 0.08, 'square', 0.05);

    try {
      const res = await api.spinLuckySlots({ roomId, bet });
      if (!mountedRef.current) return;
      onUpdateUser(res.user);
      setHistoryRefreshKey((k) => k + 1);

      scheduleTimeout(() => {
        setSpinningCols([false, true, true]);
        setGrid((prev) => [res.grid[0], prev[1], prev[2]]);
        playArcadeTone(soundOnRef.current, 420, 0.07, 'triangle', 0.06);
      }, 420);

      scheduleTimeout(() => {
        setSpinningCols([false, false, true]);
        setGrid((prev) => [res.grid[0], res.grid[1], prev[2]]);
        playArcadeTone(soundOnRef.current, 510, 0.07, 'triangle', 0.06);
      }, 760);

      scheduleTimeout(() => {
        setSpinningCols([false, false, false]);
        setGrid(res.grid);
        setWinningLines(res.winningLines);
        setLastWin(res.wonCoins);
        setOutcomeLabel(res.outcomeLabel);
        setPhase('result');
        if (res.wonCoins > 0) {
          setTodayWin((w) => w + res.wonCoins);
          playWinFanfare(soundOnRef.current);
          if (res.wonCoins >= bet * 3) {
            onToast(`${res.outcomeLabel} +${res.wonCoins.toLocaleString()} Coins!`);
          }
        } else {
          playArcadeTone(soundOnRef.current, 240, 0.08, 'sine', 0.04);
        }
        spinningRef.current = false;
        setRoundArmed(false);

        scheduleTimeout(() => {
          setPhase('betting');
          if (autoSpinRef.current) setRoundArmed(true);
        }, 3000);
      }, 1100);
    } catch (err) {
      if (!mountedRef.current) return;
      setSpinningCols([false, false, false]);
      spinningRef.current = false;
      setAutoSpin(false);
      setRoundArmed(false);
      setPhase('betting');
      onToast(err instanceof Error ? err.message : 'Unable to spin slots');
    }
  };
  handleSpinRef.current = handleSpin;

  const timerPhase: 'betting' | 'active' | 'win' | 'lose' | 'idle' =
    phase === 'betting'
      ? 'betting'
      : phase === 'spinning'
      ? 'active'
      : lastWin > 0
      ? 'win'
      : outcomeLabel
      ? 'lose'
      : 'idle';

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-3">
      <div
        className="relative w-full max-w-[440px] max-h-[94dvh] rounded-t-3xl sm:rounded-3xl overflow-hidden border-2 border-amber-400/75 text-white flex flex-col select-none"
        style={{
          background: 'linear-gradient(180deg, #3b0827 0%, #200417 55%, #11020c 100%)',
          boxShadow: '0 30px 90px rgba(0,0,0,0.95), 0 0 42px rgba(244,63,94,0.22)',
        }}
      >
        {/* Top Velvet-Gold Header */}
        <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#4d0b34] via-[#681046] to-[#4d0b34] border-b border-amber-400/35 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-200 via-amber-400 to-orange-600 text-slate-950 flex items-center justify-center shadow border border-yellow-100/80 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-xs sm:text-sm font-display font-black uppercase text-amber-100 truncate">
                {titleOverride || 'Lucky 777 3D'}
              </div>
              <div className="text-[10px] font-bold text-amber-300 tabular-nums">
                🪙 {user.coins.toLocaleString()}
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
              aria-label="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoSpin(false);
                onClose();
              }}
              className="w-8 h-8 rounded-xl bg-rose-600/80 border border-rose-300/45 text-white flex items-center justify-center hover:bg-rose-500 transition"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {activeTab === 'history' ? (
          <div className="p-4 bg-[#170310] flex-1 overflow-y-auto min-h-[380px]">
            <BettingHistoryPanel refreshKey={historyRefreshKey} />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5">
            {/* Top Winners & 3D Chronograph */}
            <div className="px-3 py-2 rounded-2xl bg-black/50 border border-amber-400/35 flex items-center justify-between gap-2 shadow-inner">
              <div className="flex items-center gap-2">
                {topWinners.map((w, idx) => (
                  <div key={`${w.name}_${idx}`} className="flex flex-col items-center max-w-[54px]">
                    <div className="p-[1.5px] rounded-full bg-gradient-to-b from-amber-300 to-orange-500">
                      <UserAvatar src={w.avatar} name={w.name} className="w-7 h-7" />
                    </div>
                    <span className="text-[8px] font-bold text-amber-100 mt-0.5 truncate max-w-full">{w.name}</span>
                  </div>
                ))}
              </div>
              <PremiumChronographTimer
                seconds={betSeconds}
                maxSeconds={ROUND_SECONDS}
                phase={timerPhase}
                phaseLabel={phase === 'betting' ? (roundArmed ? 'ARMED' : 'READY') : phase === 'spinning' ? 'SPIN' : 'WIN'}
                size="sm"
              />
            </div>

            {/* 3D Brushed-Gold 3×3 Slot Cabinet with Marquee Bulbs */}
            <div className="rounded-3xl p-2 bg-gradient-to-b from-amber-200 via-yellow-500 to-amber-800 border-2 border-yellow-100/80 shadow-[0_14px_34px_rgba(0,0,0,0.88),0_0_26px_rgba(251,191,36,0.34)]">
              <div className="flex items-center justify-between px-3 pb-1.5">
                {Array.from({ length: 11 }).map((_, idx) => (
                  <span
                    key={`slot-top-${idx}`}
                    className={`w-1.5 h-1.5 rounded-full ${
                      idx % 2 === 0
                        ? 'bg-amber-100 shadow-[0_0_6px_#fef3c7]'
                        : 'bg-rose-400 shadow-[0_0_6px_#fb7185]'
                    }`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5 bg-[#0e0412] rounded-2xl p-1.5 relative overflow-hidden shadow-[inset_0_4px_14px_rgba(0,0,0,0.9)]">
                {[0, 1, 2].map((colIdx) => (
                  <div
                    key={colIdx}
                    className={`flex flex-col divide-y divide-amber-500/25 bg-gradient-to-b from-slate-200 via-white to-slate-300 rounded-xl border border-amber-400/60 overflow-hidden transition ${
                      spinningCols[colIdx] ? 'blur-[1px] scale-[0.98]' : ''
                    }`}
                  >
                    {[0, 1, 2].map((rowIdx) => {
                      const sym = grid[colIdx][rowIdx];
                      const isWinningCell =
                        (winningLines.includes(1) && rowIdx === 0) ||
                        (winningLines.includes(2) && rowIdx === 1) ||
                        (winningLines.includes(3) && rowIdx === 2) ||
                        (winningLines.includes(4) && colIdx === rowIdx) ||
                        (winningLines.includes(5) && colIdx + rowIdx === 2);

                      return (
                        <div
                          key={rowIdx}
                          className={`h-14 flex items-center justify-center text-3xl select-none transition ${
                            isWinningCell
                              ? 'bg-amber-300/60 scale-110 drop-shadow-[0_0_12px_rgba(245,158,11,0.95)]'
                              : ''
                          }`}
                        >
                          {sym}
                        </div>
                      );
                    })}
                  </div>
                ))}

                {winningLines.length > 0 && (
                  <svg
                    viewBox="0 0 300 180"
                    className="pointer-events-none absolute inset-0 w-full h-full z-20"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    {winningLines.includes(1) && <line x1="12" y1="30" x2="288" y2="30" stroke="#f59e0b" strokeWidth="5" strokeLinecap="round" opacity="0.9" />}
                    {winningLines.includes(2) && <line x1="12" y1="90" x2="288" y2="90" stroke="#ec4899" strokeWidth="5" strokeLinecap="round" opacity="0.9" />}
                    {winningLines.includes(3) && <line x1="12" y1="150" x2="288" y2="150" stroke="#06b6d4" strokeWidth="5" strokeLinecap="round" opacity="0.9" />}
                    {winningLines.includes(4) && <line x1="18" y1="22" x2="282" y2="158" stroke="#10b981" strokeWidth="5" strokeLinecap="round" opacity="0.9" />}
                    {winningLines.includes(5) && <line x1="18" y1="158" x2="282" y2="22" stroke="#8b5cf6" strokeWidth="5" strokeLinecap="round" opacity="0.9" />}
                  </svg>
                )}
              </div>
            </div>

            {(phase === 'result' || outcomeLabel) && (
              <div
                className={`px-3 py-1.5 rounded-xl border text-center text-xs font-display font-black ${
                  lastWin > 0
                    ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300'
                    : 'bg-rose-500/20 border-rose-400/70 text-rose-200'
                }`}
              >
                {lastWin > 0
                  ? `🎉 WIN: ${outcomeLabel} +${lastWin.toLocaleString()} 🪙`
                  : `LOSE -${bet.toLocaleString()} 🪙 (${outcomeLabel || 'No Match'})`}
              </div>
            )}

            {/* Digital Readouts */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-1.5 rounded-xl bg-black/55 border border-amber-400/35 text-center">
                <div className="text-[9px] font-black text-amber-300/80 uppercase">STAKE</div>
                <div className="font-display font-black text-xs text-white tabular-nums">{bet.toLocaleString()}</div>
              </div>
              <div className="p-1.5 rounded-xl bg-black/55 border border-amber-400/35 text-center">
                <div className="text-[9px] font-black text-amber-300/80 uppercase">SESSION WIN</div>
                <div className="font-display font-black text-xs text-amber-300 tabular-nums">{todayWin.toLocaleString()}</div>
              </div>
              <div className="p-1.5 rounded-xl bg-black/55 border border-amber-400/35 text-center">
                <div className="text-[9px] font-black text-amber-300/80 uppercase">LAST WIN</div>
                <div className="font-display font-black text-xs text-emerald-300 tabular-nums">
                  {lastWin > 0 ? `+${lastWin.toLocaleString()}` : '0'}
                </div>
              </div>
            </div>

            {/* 3D Casino Chip Selector Tray */}
            <div
              className="px-2 py-2 rounded-2xl border border-amber-400/30 shadow-[inset_0_4px_14px_rgba(0,0,0,0.85)]"
              style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(42,8,28,0.9) 100%)' }}
            >
              <div className="flex items-center justify-between gap-1">
                {SLOT_CHIPS.map((chip) => (
                  <GoldCoinChip
                    key={chip.label}
                    label={chip.label}
                    selected={bet === chip.value}
                    disabled={spinningCols.some(Boolean)}
                    size="xs"
                    onClick={() => {
                      setBet(chip.value);
                      setRoundArmed(true);
                      playArcadeTone(soundOn, 680, 0.04);
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Action Deck */}
            <div className="grid grid-cols-12 gap-2 items-center pb-1">
              <button
                type="button"
                disabled={spinningCols.some(Boolean) || bet <= 50_000}
                onClick={() => {
                  setBet((b) => Math.max(50_000, Math.floor(b / 2)));
                  setRoundArmed(true);
                }}
                className="col-span-2 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-amber-300/40 text-amber-100 font-display font-black text-xs active:translate-y-0.5 disabled:opacity-45"
              >
                ÷2
              </button>
              <button
                type="button"
                disabled={spinningCols.some(Boolean)}
                onClick={() => {
                  setBet((b) => Math.max(50_000, b * 2));
                  setRoundArmed(true);
                }}
                className="col-span-2 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-amber-300/40 text-amber-100 font-display font-black text-xs active:translate-y-0.5 disabled:opacity-45"
              >
                ×2
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !autoSpin;
                  setAutoSpin(next);
                  if (next && !spinningRef.current) void handleSpin();
                }}
                className={`col-span-3 py-2.5 rounded-xl border font-display font-black text-xs active:translate-y-0.5 transition ${
                  autoSpin
                    ? 'bg-gradient-to-b from-amber-300 to-orange-500 border-yellow-100 text-slate-950'
                    : 'bg-white/10 border-amber-300/40 text-amber-100'
                }`}
              >
                {autoSpin ? 'STOP' : 'AUTO'}
              </button>
              <button
                type="button"
                disabled={spinningCols.some(Boolean) || bet < 50_000}
                onClick={() => void handleSpin()}
                className="col-span-5 py-2.5 rounded-xl bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 border border-yellow-100 text-slate-950 font-display font-black text-base tracking-wide shadow-[0_4px_0_#92400e,0_0_20px_rgba(251,191,36,0.55)] active:translate-y-0.5 disabled:opacity-50"
              >
                SPIN
              </button>
            </div>

            <PremiumPlayerFooter user={user} totalBet={bet} />
          </div>
        )}

        <PremiumRoundResultCard
          open={phase === 'result' && Boolean(outcomeLabel)}
          gameName="Lucky 777 Slots"
          outcomeTitle={outcomeLabel || 'LUCKY 777'}
          wonCoins={lastWin}
          betCoins={bet}
          user={user}
        />

        <PremiumGameSettingsModal
          open={showSettings}
          onClose={() => setShowSettings(false)}
          gameTitle="Lucky 777 3D"
          soundOn={soundOn}
          onToggleSound={() => setSoundOn((s) => !s)}
          payouts={[
            { label: '7️⃣ Triple Seven', payout: '15×', highlight: true },
            { label: '👑 Royal Crown', payout: '10×', highlight: true },
            { label: '💎 Diamond', payout: '6×' },
            { label: '🔔 Golden Bell', payout: '4×' },
            { label: '🍇 Grapes', payout: '3×' },
            { label: '🍒 Cherries', payout: '2×' },
          ]}
          rules={[
            'Pick a 3D chip stake (50K – 10M) or adjust with ÷2 / ×2.',
            'Match 3 identical symbols across any of the 5 active paylines to win.',
          ]}
        />
      </div>
    </div>
  );
};
