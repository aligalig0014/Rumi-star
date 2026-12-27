import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Crown,
  Gift,
  Medal,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { EndedEventPayload, EventWinnerSummary, UserProfile } from '../types';
import { VideoVipFrame } from './VideoVipFrame';
import { getNameColorClass } from '../constants/svipStyles';

interface EventRewardModalProps {
  event: EndedEventPayload;
  currentUser: UserProfile;
  onClose: () => void;
  onSelectUser?: (userId: string) => void;
  onClaimMyReward?: () => Promise<void>;
  canClaimMyRank?: 1 | 2 | 3 | null;
  claiming?: boolean;
  onGoToWallet?: () => void;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
  wobble: number;
  wobbleSpeed: number;
  shape: 'rect' | 'coin' | 'diamond';
  alpha: number;
}

const CONFETTI_COLORS = [
  '#fbbf24', // amber gold
  '#fde047', // bright yellow
  '#f472b6', // pink
  '#e879f9', // fuchsia
  '#38bdf8', // sky cyan
  '#34d399', // emerald
  '#fb923c', // warm orange
  '#ffffff', // starlight
];

export const EventRewardModal: React.FC<EventRewardModalProps> = ({
  event,
  currentUser,
  onClose,
  onSelectUser,
  onClaimMyReward,
  canClaimMyRank,
  claiming = false,
  onGoToWallet,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [rollProgress, setRollProgress] = useState(0);
  const [distributionPhase, setDistributionPhase] = useState<'counting' | 'distributed'>('counting');

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // Escape key dismissal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Animated coin counter roll-up
  useEffect(() => {
    if (prefersReducedMotion) {
      setRollProgress(1);
      setDistributionPhase('distributed');
      return;
    }

    setRollProgress(0);
    setDistributionPhase('counting');
    const duration = 1250;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setRollProgress(eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDistributionPhase('distributed');
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [event.eventId, burstKey, prefersReducedMotion]);

  // HTML5 Canvas Confetti Cannons
  useEffect(() => {
    if (prefersReducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const particles: ConfettiParticle[] = [];

    const spawnCannon = (originX: number, originY: number, angleBase: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = angleBase + (Math.random() - 0.5) * 0.95;
        const speed = 7 + Math.random() * 11;
        const rand = Math.random();
        const shape: ConfettiParticle['shape'] =
          rand < 0.22 ? 'coin' : rand < 0.42 ? 'diamond' : 'rect';
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2,
          size: shape === 'coin' ? 6 + Math.random() * 4 : 6 + Math.random() * 6,
          color:
            shape === 'coin'
              ? Math.random() > 0.4
                ? '#fbbf24'
                : '#fde047'
              : CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.22,
          wobble: Math.random() * Math.PI * 2,
          wobbleSpeed: 0.08 + Math.random() * 0.08,
          shape,
          alpha: 1,
        });
      }
    };

    // Wave 1: Side cannons + top shower
    spawnCannon(width * 0.14, height * 0.72, -Math.PI * 0.36, 48);
    spawnCannon(width * 0.86, height * 0.72, -Math.PI * 0.64, 48);
    spawnCannon(width * 0.5, height * 0.12, Math.PI * 0.5, 36);

    // Wave 2: Celebration spotlight burst
    const wave2Timer = window.setTimeout(() => {
      spawnCannon(width * 0.28, height * 0.62, -Math.PI * 0.42, 34);
      spawnCannon(width * 0.72, height * 0.62, -Math.PI * 0.58, 34);
    }, 680);

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vx *= 0.988;
        p.vy = p.vy * 0.988 + 0.24; // gravity
        p.x += p.vx + Math.sin(p.wobble) * 0.65;
        p.y += p.vy;
        p.rotation += p.vr;
        p.wobble += p.wobbleSpeed;

        if (p.y > height + 30) {
          particles.splice(i, 1);
          continue;
        }
        if (p.y > height * 0.82) {
          p.alpha = Math.max(0, 1 - (p.y - height * 0.82) / (height * 0.22));
        }

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const tilt = Math.cos(p.wobble);
        ctx.scale(1, Math.max(0.28, Math.abs(tilt)));

        ctx.fillStyle = p.color;
        if (p.shape === 'coin') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        } else if (p.shape === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 0.7);
          ctx.lineTo(p.size * 0.55, 0);
          ctx.lineTo(0, p.size * 0.7);
          ctx.lineTo(-p.size * 0.55, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(-p.size * 0.5, -p.size * 0.28, p.size, p.size * 0.56);
        }
        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(wave2Timer);
      window.removeEventListener('resize', onResize);
    };
  }, [burstKey, prefersReducedMotion]);

  const winner1 = event.winners.find((w) => w.rank === 1) || null;
  const winner2 = event.winners.find((w) => w.rank === 2) || null;
  const winner3 = event.winners.find((w) => w.rank === 3) || null;
  const myWinner = event.winners.find((w) => w.userId === currentUser.id) || null;

  // Desktop stage ordering: [2nd, 1st, 3rd], mobile natural order: [1st, 2nd, 3rd]
  const podiumEntries: { winner: EventWinnerSummary; orderClass: string }[] = [];
  if (winner1) podiumEntries.push({ winner: winner1, orderClass: 'sm:order-2' });
  if (winner2) podiumEntries.push({ winner: winner2, orderClass: 'sm:order-1' });
  if (winner3) podiumEntries.push({ winner: winner3, orderClass: 'sm:order-3' });

  const animatedTotalCoins = Math.round(event.totalCoinsDistributed * rollProgress);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-reward-modal-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      {/* Confetti Overlay Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20 w-full h-full"
      />

      {/* Stage Backdrop Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-75"
        style={{
          background:
            'radial-gradient(circle at 50% 24%, rgba(251, 191, 36, 0.24), transparent 52%), radial-gradient(circle at 20% 70%, rgba(56, 189, 248, 0.14), transparent 45%), radial-gradient(circle at 80% 70%, rgba(217, 70, 239, 0.16), transparent 45%)',
        }}
      />

      <div className="relative z-10 w-full max-w-3xl my-auto rounded-3xl overflow-hidden bg-gradient-to-b from-[#2c1147] via-[#17082b] to-[#0c0418] border border-amber-400/50 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* Top Action Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 pt-4 pb-2 border-b border-white/10">
          <div className="min-w-0 flex items-center gap-2 text-xs text-amber-200 font-semibold truncate">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              {event.eventTitle} · {event.weekKey}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setBurstKey((k) => k + 1)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              aria-label="Replay celebration confetti"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">Replay</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition"
              aria-label="Close reward announcement"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Hero Announcement */}
        <div className="px-4 sm:px-6 pt-4 pb-3 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-200 via-amber-400 to-orange-500 text-black shadow-[0_0_32px_rgba(251,191,36,0.45)] animate-trophy-float mb-2.5">
            <Crown className="w-8 h-8" />
          </div>

          <h2
            id="event-reward-modal-title"
            className="font-display text-2xl sm:text-3xl font-black text-white tracking-tight text-balance"
          >
            Event Finale &amp; Top 3 Winners
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-xl mx-auto">
            {myWinner
              ? `Congratulations! You finished #${myWinner.rank} and unlocked ${myWinner.coinsAwarded.toLocaleString()} Coins plus exclusive stage honors.`
              : 'Congratulations to this round’s Top 3 gift champions. Coins, avatar frames, ID entry, and room themes are being distributed.'}
          </p>

          {/* Animated Total Coins Pool Counter */}
          <div className="mt-3 inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-black/45 border border-amber-400/35">
            <Coins className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs text-slate-300 font-medium">Reward Pool Distributed</span>
            <span className="text-base sm:text-lg font-black text-amber-300 font-mono tabular-nums">
              {animatedTotalCoins.toLocaleString()} Coins
            </span>
          </div>
        </div>

        {/* Top 3 Podium Cards */}
        <div className="px-4 sm:px-6 py-3">
          {podiumEntries.length === 0 ? (
            <div className="p-6 rounded-2xl bg-black/35 border border-white/10 text-center text-xs text-slate-300">
              No ranked senders recorded for this round yet. Send a gift in any Voice Room to enter the podium!
            </div>
          ) : (
            <div className="flex flex-col sm:grid sm:grid-cols-3 sm:items-end gap-3">
              {podiumEntries.map(({ winner, orderClass }) => {
                const isFirst = winner.rank === 1;
                const isSecond = winner.rank === 2;
                const isMe = winner.userId === currentUser.id;

                const animatedWinnerCoins = Math.round(winner.coinsAwarded * rollProgress);
                const delayMs = isFirst ? 90 : isSecond ? 210 : 330;

                return (
                  <div
                    key={winner.userId}
                    style={{ animationDelay: `${delayMs}ms` }}
                    className={`${orderClass} animate-podium-rise relative rounded-2xl border p-3.5 flex flex-col justify-between transition ${
                      isFirst
                        ? 'sm:min-h-[285px] bg-gradient-to-b from-[#4c2808]/95 via-[#2a123e]/95 to-[#170829] border-amber-400/75 shadow-[0_14px_40px_rgba(251,191,36,0.22)]'
                        : isSecond
                        ? 'sm:min-h-[252px] bg-gradient-to-b from-[#133056]/90 via-[#1f123f]/95 to-[#150826] border-cyan-300/55 shadow-lg'
                        : 'sm:min-h-[236px] bg-gradient-to-b from-[#3d1814]/90 via-[#250f39]/95 to-[#150826] border-orange-400/50 shadow-lg'
                    } ${isMe ? 'ring-2 ring-emerald-400/80' : ''}`}
                  >
                    {/* Rank Header */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-lg ${
                            isFirst
                              ? 'bg-gradient-to-r from-amber-300 to-orange-400 text-black'
                              : isSecond
                              ? 'bg-gradient-to-r from-slate-100 to-cyan-300 text-black'
                              : 'bg-gradient-to-r from-orange-300 to-amber-500 text-black'
                          }`}
                        >
                          {isFirst ? (
                            <Crown className="w-3.5 h-3.5" />
                          ) : (
                            <Medal className="w-3.5 h-3.5" />
                          )}
                          #{winner.rank} {isFirst ? 'Champion' : isSecond ? 'Legend' : 'Elite'}
                        </span>

                        {isMe && (
                          <span className="text-[11px] font-extrabold text-emerald-300 whitespace-nowrap">
                            Your Win
                          </span>
                        )}
                      </div>

                      {/* Avatar + User Identity */}
                      <button
                        type="button"
                        onClick={() => onSelectUser?.(winner.userId)}
                        className="w-full flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2 group text-left"
                      >
                        <div className="relative shrink-0">
                          <VideoVipFrame
                            src={winner.avatarUrl}
                            name={winner.username}
                            svipLevel={winner.svipLevel}
                            equippedFrame={winner.equippedFrame}
                            frameEquipped={winner.frameEquipped}
                            size={isFirst ? 'md' : 'sm'}
                            showBadge={false}
                          />
                        </div>

                        <div className="min-w-0 flex-1 sm:w-full">
                          <div
                            className={`text-sm font-black truncate group-hover:underline ${getNameColorClass(
                              winner.nameColor,
                              winner.svipLevel
                            )}`}
                          >
                            {winner.username}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                            UID {winner.uniqueUid} · {winner.weeklySent.toLocaleString()} sent
                          </div>
                        </div>
                      </button>
                    </div>

                    {/* Animated Reward Distribution Box */}
                    <div className="mt-3 pt-2.5 border-t border-white/10 space-y-2">
                      <div className="relative overflow-hidden rounded-xl bg-black/45 border border-white/10 px-2.5 py-2">
                        {distributionPhase === 'counting' && !prefersReducedMotion && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-amber-300/20 to-transparent animate-reward-beam"
                          />
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-300 font-semibold flex items-center gap-1">
                            <Gift className="w-3.5 h-3.5 text-amber-300" />
                            Prize Coins
                          </span>
                          <span className="text-sm font-black text-amber-300 font-mono tabular-nums">
                            +{animatedWinnerCoins.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {/* Unlocked Stage Perks */}
                      <ul className="space-y-1 text-[11px] text-slate-200">
                        {winner.rewards.map((reward) => (
                          <li key={reward} className="flex items-center gap-1.5 truncate">
                            <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                            <span className="truncate">{reward}</span>
                          </li>
                        ))}
                      </ul>

                      {/* Distribution Status */}
                      <div className="flex items-center justify-between text-[11px] pt-1">
                        <span
                          className={`inline-flex items-center gap-1 font-bold ${
                            winner.distributed ? 'text-emerald-300' : 'text-amber-200'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          {winner.distributed ? 'Credited to Vault' : 'Ready to Claim'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-4 sm:px-6 pb-5 pt-2 flex flex-wrap items-center justify-end gap-2.5 border-t border-white/10">
          {myWinner && canClaimMyRank && !myWinner.distributed && onClaimMyReward && (
            <button
              type="button"
              disabled={claiming}
              onClick={() => void onClaimMyReward()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black text-xs sm:text-sm font-black shadow-lg hover:brightness-110 transition disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {claiming ? 'Distributing...' : `Claim #${canClaimMyRank} Rewards`}
            </button>
          )}

          {onGoToWallet && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToWallet();
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs sm:text-sm font-bold transition whitespace-nowrap shrink-0"
            >
              View Wallet &amp; Frames
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 text-white text-xs sm:text-sm font-extrabold transition whitespace-nowrap shrink-0"
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
};
