import React from 'react';
import { ArrowRight, X, Coins, Sparkles } from 'lucide-react';
import { GlobalRocketLaunchPayload } from '../types';
import { getRocketTierImage } from '../constants/rocketAssets';

interface GlobalRocketNotificationProps {
  payload: GlobalRocketLaunchPayload;
  currentRoomId?: string | null;
  onJoinRoom: (roomId: string, meta?: { title?: string }) => void;
  onDismiss: () => void;
}

function formatCoinsCompact(n: number): string {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return v.toLocaleString();
}

export const GlobalRocketNotification: React.FC<GlobalRocketNotificationProps> = ({
  payload,
  currentRoomId,
  onJoinRoom,
  onDismiss,
}) => {
  const isSameRoom = Boolean(currentRoomId && currentRoomId === payload.roomId);
  const tier = Math.min(5, Math.max(1, Number(payload.rocketTier || 1)));

  return (
    <div className="fixed inset-x-0 top-[58px] sm:top-[64px] z-[95] max-w-lg mx-auto px-2.5 pointer-events-none overflow-hidden">
      <div
        key={payload.id}
        className="animate-global-rocket-left pointer-events-auto relative w-full rounded-2xl overflow-hidden border-[1.5px] px-3 py-2 text-white flex items-center justify-between gap-2.5 backdrop-blur-xl"
        style={{
          background:
            'radial-gradient(ellipse 70% 120% at 10% 0%, rgba(56,189,248,0.34) 0%, transparent 55%), linear-gradient(102deg, rgba(11,16,54,0.97) 0%, rgba(36,16,96,0.96) 44%, rgba(10,44,92,0.96) 82%, rgba(6,16,42,0.98) 100%)',
          borderColor: 'rgba(251, 191, 36, 0.82)',
          boxShadow:
            '0 14px 38px rgba(0,0,0,0.72), 0 0 26px rgba(56,189,248,0.36), inset 0 1.5px 1px rgba(224,242,254,0.6), inset 0 -6px 14px rgba(4,7,26,0.72)',
        }}
      >
        <div
          aria-hidden="true"
          className="animate-slide-sheen pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-cyan-200/25 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[3px] rounded-[13px] border border-cyan-300/25"
        />

        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500/35 via-indigo-900/80 to-amber-500/30 border border-cyan-300/60 flex items-center justify-center shadow-lg shrink-0 relative">
            <img
              src={getRocketTierImage(tier)}
              alt={`LV${tier} Rocket`}
              className="w-8 h-9 object-contain drop-shadow-[0_2px_8px_rgba(251,191,36,0.75)]"
            />
            <span className="absolute -bottom-1 -right-1 px-1 rounded bg-slate-950 border border-amber-300 text-[8.5px] font-black text-amber-300 leading-tight">
              LV{tier}
            </span>
          </div>

          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1 text-[10px] font-black tracking-wide text-amber-300">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Global Rocket Launch</span>
            </div>
            <div className="text-xs sm:text-[13px] font-black truncate mt-0.5">
              {payload.roomTitle} · <span className="text-sky-300">{payload.ownerName}</span>
            </div>
            <div className="text-[11px] text-amber-200 font-bold flex items-center gap-1 mt-0.5 tabular-nums truncate">
              <Coins className="w-3 h-3 text-amber-400 shrink-0" />
              <span>
                Pool {formatCoinsCompact(payload.rewardPoolCoins)} · {payload.triggerUsername}
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-1 shrink-0">
          {!isSameRoom && (
            <button
              type="button"
              onClick={() => onJoinRoom(payload.roomId, { title: payload.roomTitle })}
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 text-slate-950 text-[11px] font-black flex items-center gap-1 shadow hover:brightness-110 transition whitespace-nowrap"
            >
              <span>Join</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="min-h-[34px] min-w-[34px] rounded-xl bg-black/35 hover:bg-black/60 border border-white/15 flex items-center justify-center text-white/85 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
