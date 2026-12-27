import React, { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  RotateCcw,
  Repeat,
  Settings,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { UserProfile } from '../../types';
import { UserAvatar } from '../MediaFallback';
import { GoldCoinChip } from './GoldCoinChip';

/* ============================================================================
   1. 3D LUXURY CHRONOGRAPH GAME TIMER
   ============================================================================ */

export interface PremiumChronographTimerProps {
  seconds: number;
  maxSeconds?: number;
  phase: 'betting' | 'active' | 'win' | 'lose' | 'idle';
  phaseLabel?: string;
  centerContent?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const TIMER_SIZES: Record<'sm' | 'md' | 'lg', { box: string; num: string; sub: string }> = {
  sm: { box: 'w-14 h-14', num: 'text-xl', sub: 'text-[7px]' },
  md: { box: 'w-[74px] h-[74px]', num: 'text-2xl', sub: 'text-[8px]' },
  lg: { box: 'w-[92px] h-[92px]', num: 'text-[30px]', sub: 'text-[9px]' },
};

const TICK_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

export const PremiumChronographTimer: React.FC<PremiumChronographTimerProps> = ({
  seconds,
  maxSeconds = 13,
  phase,
  phaseLabel,
  centerContent,
  size = 'md',
  className = '',
}) => {
  const safeMax = Math.max(1, maxSeconds);
  const clampedSec = Math.max(0, Math.min(safeMax, seconds));
  const progress = phase === 'betting' ? clampedSec / safeMax : 1;
  const isUrgent = phase === 'betting' && clampedSec <= 3 && clampedSec > 0;

  const radius = 37;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const strokeColor =
    phase === 'win'
      ? '#34d399'
      : phase === 'lose'
      ? '#fb7185'
      : phase === 'active'
      ? '#38bdf8'
      : isUrgent
      ? '#f43f5e'
      : '#fbbf24';

  const glowColor =
    phase === 'win'
      ? 'rgba(52,211,153,0.75)'
      : phase === 'lose'
      ? 'rgba(251,113,133,0.75)'
      : phase === 'active'
      ? 'rgba(56,189,248,0.75)'
      : isUrgent
      ? 'rgba(244,63,94,0.85)'
      : 'rgba(251,191,36,0.65)';

  const textTone =
    phase === 'win'
      ? 'text-emerald-300'
      : phase === 'lose'
      ? 'text-rose-300'
      : phase === 'active'
      ? 'text-sky-200'
      : isUrgent
      ? 'text-rose-300'
      : 'text-amber-200';

  const dims = TIMER_SIZES[size];

  return (
    <div
      className={`relative rounded-full flex items-center justify-center shrink-0 select-none ${dims.box} ${className}`}
      style={{
        background:
          'linear-gradient(145deg, #fffbeb 0%, #fde047 22%, #d97706 54%, #78350f 82%, #fbbf24 100%)',
        padding: '3.5px',
        boxShadow: `0 8px 20px rgba(0,0,0,0.9), 0 0 26px ${glowColor}, inset 0 1px 2px rgba(255,255,255,0.75)`,
      }}
      aria-label="Game round timer"
    >
      {/* Inner Recessed Obsidian Dial */}
      <div
        className="relative w-full h-full rounded-full flex flex-col items-center justify-center overflow-hidden"
        style={{
          background:
            'radial-gradient(circle at 35% 22%, #24304a 0%, #0b1020 58%, #02050d 100%)',
          boxShadow: 'inset 0 5px 12px rgba(0,0,0,0.95)',
        }}
      >
        {/* Top Sapphire Crystal Reflection */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1 left-[12%] right-[12%] h-[42%] rounded-full bg-gradient-to-b from-white/25 to-transparent"
        />

        {/* SVG Precision Dial Ticks + Glowing Progress Arc */}
        <svg
          viewBox="0 0 92 92"
          className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="46"
            cy="46"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="5.5"
          />

          {TICK_ANGLES.map((deg) => (
            <line
              key={deg}
              x1="46"
              y1="9.5"
              x2="46"
              y2="13.5"
              stroke="rgba(253,224,71,0.5)"
              strokeWidth="1.3"
              strokeLinecap="round"
              transform={`rotate(${deg} 46 46)`}
            />
          ))}

          <circle
            cx="46"
            cy="46"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="5.8"
            strokeLinecap="round"
            strokeDasharray={phase === 'active' ? '38 22' : circumference}
            strokeDashoffset={phase === 'active' ? 0 : dashOffset}
            className={phase === 'active' ? 'animate-spin' : 'transition-[stroke-dashoffset] duration-300 ease-out'}
            style={{
              filter: `drop-shadow(0 0 5px ${strokeColor})`,
              transformOrigin: '46px 46px',
            }}
          />
        </svg>

        {/* Center Readout */}
        <div className="relative z-10 flex flex-col items-center justify-center leading-none">
          {centerContent ? (
            centerContent
          ) : (
            <span
              className={`font-display font-black tabular-nums tracking-tight ${dims.num} ${textTone} drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]`}
            >
              {phase === 'betting'
                ? clampedSec
                : phase === 'active'
                ? 'GO'
                : phase === 'win'
                ? 'WIN'
                : phase === 'lose'
                ? 'OUT'
                : 'END'}
            </span>
          )}
          {phaseLabel && (
            <span
              className={`mt-0.5 font-extrabold uppercase tracking-[0.14em] text-amber-100/85 ${dims.sub}`}
            >
              {phaseLabel}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   2. 3D LUXURY BOTTOM BETTING DOCK (CASINO CHIP TRAY + WALLET CONSOLE)
   ============================================================================ */

export interface PremiumBetDockProps {
  chips: ReadonlyArray<{ label: string; value: number }>;
  selectedChip: number;
  onSelectChip: (value: number) => void;
  disabled?: boolean;
  user: UserProfile;
  totalBet?: number;
  chipSize?: 'xs' | 'sm' | 'md';
  onClear?: () => void;
  canClear?: boolean;
  onRebet?: () => void;
  canRebet?: boolean;
  onDouble?: () => void;
  canDouble?: boolean;
  rightSlot?: React.ReactNode;
  accent?: 'gold' | 'emerald' | 'royal' | 'cyber';
  compactFormat?: (val: number) => string;
}

function defaultCompact(val: number): string {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(val);
}

const DOCK_ACCENTS = {
  gold: 'from-[#171226] via-[#0e0a1a] to-[#06040d] border-amber-400/50',
  emerald: 'from-[#1f100b] via-[#120805] to-[#080302] border-[#e5b84b]/55',
  royal: 'from-[#1e0c38] via-[#120624] to-[#080312] border-amber-300/50',
  cyber: 'from-[#0d1b42] via-[#07102a] to-[#030714] border-sky-400/50',
};

export const PremiumBetDock: React.FC<PremiumBetDockProps> = ({
  chips,
  selectedChip,
  onSelectChip,
  disabled = false,
  user,
  totalBet = 0,
  chipSize = 'sm',
  onClear,
  canClear = false,
  onRebet,
  canRebet = false,
  onDouble,
  canDouble = false,
  rightSlot,
  accent = 'gold',
  compactFormat = defaultCompact,
}) => {
  const hasQuickActions = Boolean(onClear || onRebet || onDouble || rightSlot);

  return (
    <div
      className={`px-3 pt-2 pb-3 bg-gradient-to-b border-t shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] space-y-2 ${DOCK_ACCENTS[accent]}`}
    >
      {/* Recessed 3D Velvet Casino Chip Rail */}
      <div
        className="relative px-2 pt-2.5 pb-2 rounded-2xl border border-amber-300/30 shadow-[inset_0_5px_16px_rgba(0,0,0,0.9)]"
        style={{
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.68) 0%, rgba(20,16,36,0.92) 100%)',
        }}
      >
        <div className="flex items-center justify-between gap-1 sm:gap-1.5">
          {chips.map((chip) => (
            <GoldCoinChip
              key={chip.label}
              label={chip.label}
              selected={selectedChip === chip.value}
              disabled={disabled}
              size={chipSize}
              onClick={() => onSelectChip(chip.value)}
            />
          ))}
        </div>
      </div>

      {/* Quick Action Strip */}
      {hasQuickActions && (
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            {onClear && (
              <button
                type="button"
                disabled={disabled || !canClear}
                onClick={onClear}
                className="h-7 px-2.5 rounded-xl bg-rose-950/80 hover:bg-rose-900/90 border border-rose-400/50 text-rose-100 text-[10px] font-black uppercase tracking-wide flex items-center gap-1 shadow-[0_2px_0_rgba(0,0,0,0.65)] active:translate-y-0.5 disabled:opacity-35 transition"
              >
                <RotateCcw className="w-3 h-3" />
                Clear
              </button>
            )}
            {onRebet && (
              <button
                type="button"
                disabled={disabled || !canRebet}
                onClick={onRebet}
                className="h-7 px-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/50 text-amber-100 text-[10px] font-black uppercase tracking-wide flex items-center gap-1 shadow-[0_2px_0_rgba(0,0,0,0.65)] active:translate-y-0.5 disabled:opacity-35 transition"
              >
                <Repeat className="w-3 h-3" />
                Rebet
              </button>
            )}
            {onDouble && (
              <button
                type="button"
                disabled={disabled || !canDouble}
                onClick={onDouble}
                className="h-7 px-2.5 rounded-xl bg-violet-500/25 hover:bg-violet-500/35 border border-violet-300/50 text-violet-100 text-[10px] font-black uppercase tracking-wide shadow-[0_2px_0_rgba(0,0,0,0.65)] active:translate-y-0.5 disabled:opacity-35 transition"
              >
                2×
              </button>
            )}
          </div>
          {rightSlot}
        </div>
      )}

      {/* Luxury Player Profile DP, Name & Live Coin Balance Footer */}
      <PremiumPlayerFooter
        user={user}
        totalBet={totalBet}
        compactFormat={compactFormat}
      />
    </div>
  );
};

export interface PremiumPlayerFooterProps {
  user: UserProfile;
  totalBet?: number;
  compactFormat?: (val: number) => string;
  className?: string;
}

export const PremiumPlayerFooter: React.FC<PremiumPlayerFooterProps> = ({
  user,
  totalBet = 0,
  compactFormat = defaultCompact,
  className = '',
}) => {
  const displayName = (user.username || user.uniqueUid || 'Player').trim();
  return (
    <div
      className={`px-3 py-1.5 rounded-2xl bg-black/65 border border-amber-400/35 shadow-[inset_0_2px_8px_rgba(0,0,0,0.75)] flex items-center justify-between gap-2 ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <UserAvatar
          src={user.avatarUrl}
          name={displayName}
          className="w-7 h-7 rounded-full ring-2 ring-amber-300/90 shadow-[0_0_8px_rgba(251,191,36,0.45)] shrink-0"
        />
        <span className="text-xs font-extrabold text-amber-50 truncate">
          {displayName}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {totalBet > 0 && (
          <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-[10px] font-black text-emerald-300 tabular-nums">
            Stake {compactFormat(totalBet)}
          </span>
        )}
        <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-amber-500/25 to-yellow-500/10 border border-amber-300/45">
          <span className="text-xs">🪙</span>
          <span className="text-xs font-display font-black text-amber-300 tabular-nums">
            {(user.coins ?? 0).toLocaleString()}
          </span>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   3. 3D PREMIUM GAME SETTINGS & PAYOUT MODAL
   ============================================================================ */

export interface PayoutRow {
  label: string;
  payout: string;
  highlight?: boolean;
}

export interface PremiumGameSettingsModalProps {
  open: boolean;
  onClose: () => void;
  gameTitle: string;
  soundOn: boolean;
  onToggleSound: () => void;
  rules: string[];
  payouts?: PayoutRow[];
}

const FX_STORAGE_KEY = 'rumi_game_3d_fx_enabled';

export function useGameVisualQuality() {
  const [highFx, setHighFx] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(FX_STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const toggleHighFx = () => {
    setHighFx((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(FX_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  return { highFx, toggleHighFx };
}

export const PremiumGameSettingsModal: React.FC<PremiumGameSettingsModalProps> = ({
  open,
  onClose,
  gameTitle,
  soundOn,
  onToggleSound,
  rules,
  payouts,
}) => {
  const { highFx, toggleHighFx } = useGameVisualQuality();

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-[360px] rounded-3xl overflow-hidden bg-gradient-to-b from-[#1a152e] via-[#100c1f] to-[#090712] border border-amber-400/55 shadow-[0_24px_64px_rgba(0,0,0,0.95),0_0_30px_rgba(251,191,36,0.22)] text-white">
        <div className="px-4 py-3 bg-gradient-to-r from-amber-500/15 via-yellow-400/10 to-transparent border-b border-amber-400/25 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-amber-300 to-amber-600 text-slate-950 flex items-center justify-center shadow">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-display font-black uppercase tracking-wider text-amber-200">
                {gameTitle} Settings
              </h4>
              <p className="text-[9px] font-semibold text-slate-300/80">
                3D Table Engine & Fair Rules
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 max-h-[68vh] overflow-y-auto">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onToggleSound}
              className="w-full px-3 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between transition"
            >
              <div className="flex items-center gap-2.5">
                {soundOn ? (
                  <Volume2 className="w-4 h-4 text-emerald-300" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
                <div className="text-left">
                  <div className="text-xs font-extrabold text-white">Table Sound FX</div>
                  <div className="text-[10px] text-slate-400">Chip clinks, spin ticks & win fanfare</div>
                </div>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  soundOn
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-slate-700 text-slate-300'
                }`}
              >
                {soundOn ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleHighFx}
              className="w-full px-3 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between transition"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <div className="text-left">
                  <div className="text-xs font-extrabold text-white">3D Studio Lighting</div>
                  <div className="text-[10px] text-slate-400">Specular gold reflections & glow</div>
                </div>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  highFx
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-700 text-slate-300'
                }`}
              >
                {highFx ? 'ULTRA' : 'ECO'}
              </span>
            </button>
          </div>

          {payouts && payouts.length > 0 && (
            <div className="rounded-2xl bg-black/45 border border-amber-400/25 p-3 space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Payout Multipliers
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {payouts.map((row) => (
                  <div
                    key={row.label}
                    className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between text-[11px] font-bold ${
                      row.highlight
                        ? 'bg-amber-400/15 border-amber-300/50 text-amber-100'
                        : 'bg-white/5 border-white/10 text-slate-200'
                    }`}
                  >
                    <span className="truncate">{row.label}</span>
                    <span className="font-display font-black text-amber-300 tabular-nums shrink-0 ml-1">
                      {row.payout}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-black/35 border border-white/10 p-3 space-y-1.5">
            <div className="text-[10px] font-black uppercase tracking-wider text-slate-300">
              How To Play
            </div>
            <ul className="space-y-1 text-[11px] text-slate-300 leading-snug">
              {rules.map((r, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <Check className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   4. ROYAL "YOU WIN" CROWN RESULT CARD (TOP 1-3 WINNERS + WIN/LOSE RESULT)
   ============================================================================ */

export interface RoundWinnerEntry {
  rank: number;
  userId: string;
  uniqueUid: string;
  username: string;
  avatarUrl: string;
  wonCoins: number;
}

export interface PremiumRoundResultCardProps {
  open: boolean;
  gameName: string;
  outcomeTitle: string;
  wonCoins: number;
  betCoins: number;
  user: UserProfile;
  onDismiss?: () => void;
}

const WIN_CARD_ASSET = '/assets/aistudio/file_0000000007248211a496e95ca1a92a50_c4d1a8ad.webp';

export const PremiumRoundResultCard: React.FC<PremiumRoundResultCardProps> = ({
  open,
  gameName,
  outcomeTitle,
  wonCoins,
  betCoins,
  user,
  onDismiss,
}) => {
  const [topWinners, setTopWinners] = useState<RoundWinnerEntry[]>([]);
  const [dismissed, setDismissed] = useState(false);

  const isWin = wonCoins > 0;
  const isLoss = wonCoins === 0 && betCoins > 0;

  useEffect(() => {
    if (!open) {
      setDismissed(false);
      return;
    }
    setDismissed(false);

    if (!isWin) {
      setTopWinners([]);
      return;
    }

    const selfEntry: RoundWinnerEntry = {
      rank: 1,
      userId: String(user.id),
      uniqueUid: String(user.uniqueUid || user.id),
      username: (user.username || user.uniqueUid || 'Player').trim(),
      avatarUrl: user.avatarUrl || '',
      wonCoins,
    };
    setTopWinners([selfEntry]);

    let cancelled = false;
    api
      .getGameRoundWinners(gameName)
      .then((res) => {
        if (cancelled) return;
        const byUser = new Map<string, RoundWinnerEntry>();
        byUser.set(selfEntry.userId, selfEntry);
        for (const row of res.winners || []) {
          const existing = byUser.get(row.userId);
          if (!existing || row.wonCoins > existing.wonCoins) {
            byUser.set(row.userId, {
              rank: 0,
              userId: row.userId,
              uniqueUid: row.uniqueUid || row.userId,
              username: row.username || 'Player',
              avatarUrl: row.avatarUrl || '',
              wonCoins: row.wonCoins,
            });
          }
        }
        const sorted = Array.from(byUser.values())
          .filter((w) => w.wonCoins > 0)
          .sort((a, b) => b.wonCoins - a.wonCoins)
          .slice(0, 3)
          .map((w, idx) => ({ ...w, rank: idx + 1 }));
        setTopWinners(sorted);
      })
      .catch(() => {
        // Keep current player entry if network fails
      });

    return () => {
      cancelled = true;
    };
  }, [open, gameName, isWin, wonCoins, user.id, user.uniqueUid, user.username, user.avatarUrl]);

  if (!open || dismissed) return null;

  const handleClose = () => {
    setDismissed(true);
    onDismiss?.();
  };

  // Non-winning players: ONLY show lose card if they actually bet; if they did not play (NO BET), show nothing!
  if (!isWin) {
    if (!isLoss) return null;
    return (
      <div
        className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 z-40 flex items-center justify-center"
        aria-live="polite"
      >
        <div
          onClick={handleClose}
          className="pointer-events-auto w-full max-w-[300px] rounded-2xl bg-[#120726]/95 backdrop-blur-md border-2 border-amber-400/70 px-3.5 py-2.5 shadow-[0_20px_48px_rgba(0,0,0,0.92),0_0_24px_rgba(244,63,94,0.28)] cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-white/10">
            <span className="text-[11px] font-display font-black uppercase tracking-wide text-amber-200 truncate">
              {outcomeTitle}
            </span>
            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">
              Result
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <UserAvatar
                src={user.avatarUrl}
                name={user.username || user.uniqueUid || 'Player'}
                className="w-7 h-7 rounded-full ring-1 ring-amber-300/80 shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <div className="text-[11px] font-extrabold text-white truncate">
                  ID: {user.uniqueUid}
                </div>
                <div className="text-[9px] font-semibold text-slate-300 truncate">
                  {user.username || user.uniqueUid}
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-xl text-[11px] font-display font-black tabular-nums whitespace-nowrap shrink-0 shadow ${
                isLoss
                  ? 'bg-gradient-to-r from-rose-600 to-red-500 text-white'
                  : 'bg-slate-700/90 text-slate-200'
              }`}
            >
              {isLoss ? `LOSE -${betCoins.toLocaleString()} 🪙` : 'NO BET'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Winning players get the Royal Purple & Gold "YOU WIN" Crown Card with Top 1 - Top 3 winners
  const netDelta = wonCoins - betCoins;

  return (
    <div
      onClick={handleClose}
      className="absolute inset-0 z-40 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-3 cursor-pointer"
      aria-live="polite"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[336px] aspect-[1244/1264] select-none animate-in zoom-in-95 fade-in duration-200"
      >
        <img
          src={WIN_CARD_ASSET}
          alt="You Win Royal Card"
          className="w-full h-full object-contain pointer-events-none drop-shadow-[0_18px_40px_rgba(0,0,0,0.92)]"
        />

        {/* Dismiss X button */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close win card"
          className="absolute top-[13%] right-[5%] z-30 w-7 h-7 rounded-full bg-black/75 border border-amber-300/75 text-amber-200 hover:bg-rose-600 hover:text-white flex items-center justify-center shadow-lg transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        {/* Inner Royal Purple Card Content — Aligned Inside Gold Bezel */}
        <div className="absolute top-[35.5%] bottom-[14.5%] left-[10.5%] right-[10.5%] z-20 flex flex-col justify-between gap-1.5 overflow-hidden px-1">
          {/* Winning Round Outcome Header */}
          <div className="flex items-center justify-between gap-1 px-2 py-0.5 rounded-lg bg-black/35 border border-amber-300/35">
            <span className="text-[10px] font-display font-black uppercase tracking-wide text-amber-200 truncate">
              {outcomeTitle}
            </span>
            <span className="text-[8px] font-black uppercase tracking-wider text-yellow-300 shrink-0 flex items-center gap-0.5">
              <Crown className="w-2.5 h-2.5" /> TOP 3
            </span>
          </div>

          {/* Top 1 - Top 3 Highest Coin Winners */}
          <div className="flex-1 flex flex-col justify-center gap-1 min-h-0">
            {topWinners.slice(0, 3).map((winner) => {
              const isMe = winner.userId === String(user.id);
              const rankBadgeStyle =
                winner.rank === 1
                  ? 'from-yellow-200 via-amber-400 to-orange-500 text-slate-950 border-yellow-100'
                  : winner.rank === 2
                  ? 'from-slate-100 via-slate-300 to-slate-500 text-slate-950 border-white'
                  : 'from-amber-400 via-orange-500 to-amber-800 text-white border-amber-200';
              return (
                <div
                  key={`${winner.userId}_${winner.rank}`}
                  className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-xl border transition ${
                    isMe
                      ? 'bg-gradient-to-r from-amber-400/30 via-yellow-300/18 to-purple-900/45 border-amber-300/90 shadow-[0_0_12px_rgba(251,191,36,0.4)]'
                      : 'bg-black/40 border-purple-300/25'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-full bg-gradient-to-b ${rankBadgeStyle} border text-[10px] font-display font-black flex items-center justify-center shrink-0 shadow`}
                    >
                      {winner.rank}
                    </span>
                    <UserAvatar
                      src={winner.avatarUrl}
                      name={winner.username}
                      className="w-6 h-6 rounded-full ring-1 ring-amber-300/85 shrink-0"
                    />
                    <div className="min-w-0 leading-tight">
                      <div className="text-[10px] font-display font-black text-white truncate">
                        ID: {winner.uniqueUid}
                      </div>
                      <div className="text-[8px] font-bold text-purple-200/85 truncate">
                        {winner.username}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-display font-black text-amber-300 tabular-nums whitespace-nowrap shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                    +{winner.wonCoins.toLocaleString()} 🪙
                  </span>
                </div>
              );
            })}
          </div>

          {/* Current Player Win / Lose Summary Footer inside Card */}
          <div className="px-2 py-1 rounded-xl bg-black/55 border border-emerald-400/55 flex items-center justify-between gap-1.5">
            <div className="text-[9px] font-extrabold text-amber-100 truncate">
              Your ID: <span className="text-white font-black">{user.uniqueUid}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-400 text-slate-950 text-[10px] font-display font-black tabular-nums">
                WIN +{wonCoins.toLocaleString()} 🪙
              </span>
              {netDelta < 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-rose-500/90 text-white text-[9px] font-black tabular-nums">
                  {netDelta.toLocaleString()}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
