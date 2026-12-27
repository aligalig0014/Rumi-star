import React, { useEffect, useState, useCallback } from 'react';
import {
  Target,
  Users,
  Coins,
  Crown,
  Sparkles,
  Clock,
  Lock,
  TrendingUp,
  Award,
  ChevronRight,
} from 'lucide-react';
import { api } from '../services/api';
import { MyRoomTargetProgress } from '../types';
import { UserAvatar } from './MediaFallback';

interface MyRoomTargetCardProps {
  roomId?: string;
  onOpenTargetPage?: () => void;
  onEnterRoom?: (roomId: string, meta?: { title?: string }) => void;
  compact?: boolean;
}

function formatCoinsShort(n: number): string {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return v.toLocaleString();
}

function formatCountdown(targetMs: number): string {
  const diff = Math.max(0, targetMs - Date.now());
  const days = Math.floor(diff / 86_400_000);
  const hrs = Math.floor((diff % 86_400_000) / 3_600_000);
  const mins = Math.floor((diff % 3_600_000) / 60_000);
  const secs = Math.floor((diff % 60_000) / 1_000);
  if (days > 0) return `${days}d ${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MyRoomTargetCard: React.FC<MyRoomTargetCardProps> = ({
  roomId,
  onOpenTargetPage,
  onEnterRoom,
  compact = false,
}) => {
  const [targets, setTargets] = useState<MyRoomTargetProgress[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setForbidden(false);
    try {
      if (roomId) {
        const res = await api.getRoomTargetProgress(roomId);
        setTargets(res.progress ? [res.progress] : []);
      } else {
        const res = await api.getMyRoomTargets();
        setTargets(res.targets || []);
      }
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 403) {
        setForbidden(true);
      }
      setTargets([]);
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (forbidden) return null;
  if (loading) {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-emerald-950 to-slate-900 border border-emerald-500/30 p-4 animate-pulse">
        <div className="h-4 w-40 bg-emerald-500/20 rounded mb-3" />
        <div className="h-16 bg-emerald-500/10 rounded-xl" />
      </div>
    );
  }

  if (targets.length === 0) return null;
  const active = targets[Math.min(selectedIdx, targets.length - 1)];
  void tick;

  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#06291c] via-[#083926] to-[#051d14] border border-amber-400/40 shadow-xl shadow-emerald-950/30 p-4 text-white space-y-3.5 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-amber-400/10 blur-2xl" />

      <div className="flex flex-wrap items-center justify-between gap-2 relative z-10">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-600 text-slate-950 flex items-center justify-center shadow-md shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-display font-black text-sm text-amber-300 tracking-wide">
                My Room Personal Target
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[10px] font-bold text-emerald-200">
                <Lock className="w-2.5 h-2.5" />
                Owner Only
              </span>
            </div>
            <div className="text-[11px] text-emerald-100/80 truncate">
              {active.roomTitle} · Week {active.weekKey}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-xl bg-black/35 border border-amber-400/30 text-[11px] font-mono font-bold text-amber-200 flex items-center gap-1">
            <Clock className="w-3 h-3 text-amber-300" />
            {formatCountdown(active.weekEndsAt)}
          </div>
          {onOpenTargetPage && (
            <button
              type="button"
              onClick={onOpenTargetPage}
              className="px-2.5 py-1 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-[11px] font-extrabold text-amber-200 flex items-center gap-0.5 transition"
            >
              18 Levels <ChevronRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {targets.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar relative z-10">
          {targets.map((t, idx) => (
            <button
              key={t.roomId}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`px-3 py-1 rounded-xl text-[11px] font-bold shrink-0 border transition ${
                idx === selectedIdx
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-white/10 text-emerald-100 border-white/15 hover:bg-white/15'
              }`}
            >
              {t.roomTitle}
            </button>
          ))}
        </div>
      )}

      {/* Level Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 relative z-10">
        <div className="rounded-2xl bg-black/30 border border-emerald-400/25 p-2.5">
          <div className="text-[10px] uppercase tracking-wider text-emerald-200/70 font-bold">Current Level</div>
          <div className="font-display text-lg font-black text-amber-300 flex items-center gap-1 mt-0.5">
            <Crown className="w-4 h-4 text-amber-400" />
            {active.achievedLevel > 0 ? `LV.${active.achievedLevel}` : 'LV.0'}
          </div>
          <div className="text-[10px] text-emerald-200/80">
            {active.nextRow ? `Next: LV.${active.nextRow.level}` : 'Max Level Reached'}
          </div>
        </div>

        <div className="rounded-2xl bg-black/30 border border-emerald-400/25 p-2.5">
          <div className="text-[10px] uppercase tracking-wider text-emerald-200/70 font-bold flex items-center gap-1">
            <Users className="w-3 h-3 text-emerald-300" /> Visitors
          </div>
          <div className="font-display text-lg font-black text-white mt-0.5">
            {active.currentVisitors.toLocaleString()}
          </div>
          <div className="text-[10px] text-emerald-200/80">
            {active.nextRow ? `Target: ${active.nextRow.roomVisitors.toLocaleString()}` : 'Completed'}
          </div>
        </div>

        <div className="rounded-2xl bg-black/30 border border-emerald-400/25 p-2.5">
          <div className="text-[10px] uppercase tracking-wider text-emerald-200/70 font-bold flex items-center gap-1">
            <Coins className="w-3 h-3 text-amber-300" /> Room Coins
          </div>
          <div className="font-display text-lg font-black text-amber-200 mt-0.5">
            {formatCoinsShort(active.currentCoins)}
          </div>
          <div className="text-[10px] text-emerald-200/80">
            {active.nextRow ? `Target: ${formatCoinsShort(active.nextRow.roomCoins)}` : 'Completed'}
          </div>
        </div>

        <div className="rounded-2xl bg-black/30 border border-amber-400/30 p-2.5">
          <div className="text-[10px] uppercase tracking-wider text-amber-200/80 font-bold flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-300" /> Est. Reward
          </div>
          <div className="font-display text-sm font-black text-amber-300 mt-0.5 leading-tight">
            Owner: {formatCoinsShort(active.achievedRow?.ownerCoins || 0)}
          </div>
          <div className="text-[10px] text-emerald-100/85">
            Partner: {formatCoinsShort(active.achievedRow?.partnerCoins || 0)} × {active.eligiblePartnersCount}
          </div>
        </div>
      </div>

      {/* Progress Bars */}
      <div className="space-y-2 rounded-2xl bg-black/25 border border-white/10 p-3 relative z-10">
        <div>
          <div className="flex items-center justify-between text-[11px] font-bold mb-1">
            <span className="text-emerald-100 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-amber-300" />
              Weekly Coin Target Progress ({active.progressCoinsPct}%)
            </span>
            <span className="text-amber-300">
              {formatCoinsShort(active.currentCoins)} / {formatCoinsShort(active.nextRow?.roomCoins || active.achievedRow?.roomCoins || 0)}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-emerald-950/90 border border-emerald-400/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-amber-500 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, active.progressCoinsPct))}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] font-bold mb-1">
            <span className="text-emerald-100">
              Room Visitors Progress ({active.progressVisitorsPct}%)
            </span>
            <span className="text-emerald-300">
              {active.currentVisitors.toLocaleString()} / {(active.nextRow?.roomVisitors || active.achievedRow?.roomVisitors || 0).toLocaleString()}
            </span>
          </div>
          <div className="h-2 rounded-full bg-emerald-950/90 border border-emerald-400/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-400 to-emerald-300 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, active.progressVisitorsPct))}%` }}
            />
          </div>
        </div>
      </div>

      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 relative z-10">
          <div className="rounded-2xl bg-black/25 border border-white/10 p-3">
            <div className="text-[11px] font-extrabold text-amber-200 flex items-center gap-1 mb-1.5">
              <Award className="w-3.5 h-3.5" /> Payout Status ({active.weekKey})
            </div>
            {active.currentWeekPayout ? (
              <div className="text-xs text-emerald-200 space-y-0.5">
                <div className="font-bold text-amber-300">
                  Settled at LV.{active.currentWeekPayout.targetLevel}
                </div>
                <div>
                  Owner Paid: {formatCoinsShort(active.currentWeekPayout.ownerCoins)} · Partners Paid:{' '}
                  {formatCoinsShort(active.currentWeekPayout.partnerCoins)} × {active.currentWeekPayout.partnerCount}
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-emerald-100/75">
                Auto-distributes at Sunday UTC reset when level threshold is met.
                {active.lastWeekResult && (
                  <div className="mt-1 text-amber-200/90 font-semibold">
                    Last Week ({active.lastWeekResult.weekKey}): LV.{active.lastWeekResult.targetLevel} ·{' '}
                    {formatCoinsShort(active.lastWeekResult.ownerCoins)} Owner Coins
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-black/25 border border-white/10 p-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-extrabold text-emerald-200">
                Eligible Room Partners ({active.eligiblePartnersCount})
              </span>
              {onEnterRoom && (
                <button
                  type="button"
                  onClick={() => onEnterRoom(active.roomId, { title: active.roomTitle })}
                  className="text-[10px] font-bold text-amber-300 hover:underline"
                >
                  Open Room
                </button>
              )}
            </div>
            {active.eligiblePartners.length === 0 ? (
              <div className="text-[11px] text-emerald-100/70">
                Assign room Admins / Moderators inside Room Management to share partner rewards.
              </div>
            ) : (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {active.eligiblePartners.slice(0, 6).map((p) => (
                  <div
                    key={p.userId}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white/10 shrink-0"
                  >
                    <UserAvatar src={p.avatarUrl} name={p.username} className="w-5 h-5 rounded-full object-cover" />
                    <div className="text-[10px]">
                      <div className="font-bold text-white leading-none">{p.username}</div>
                      <div className="text-[9px] text-emerald-200/80 uppercase">{p.role}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
