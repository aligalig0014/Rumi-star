import React, { useEffect, useState } from 'react';
import { ArrowRight, Crown, Trophy, X } from 'lucide-react';
import { GlobalGiftBroadcastPayload } from '../types';
import { VideoVipFrame } from './VideoVipFrame';
import { GiftVisual } from './GiftVisual';

const ROYAL_SLIDE_RIBBON_BG =
  '/assets/aistudio/file_0000000027489211a1cdba113aac2c5a_aba07000.png';

interface GlobalGiftBroadcastBannerProps {
  broadcast: GlobalGiftBroadcastPayload;
  onJoinRoom: (roomId: string) => void;
  onDismiss: () => void;
}

function formatCoinsCompact(val: number): string {
  const n = Number(val || 0);
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString();
}

export const GlobalGiftBroadcastBanner: React.FC<GlobalGiftBroadcastBannerProps> = ({
  broadcast,
  onJoinRoom,
  onDismiss,
}) => {
  const isGameWin = broadcast.kind === 'game_win';
  const isLuckyBag = broadcast.kind === 'lucky_bag';
  const [bagSecsLeft, setBagSecsLeft] = useState<number>(() =>
    broadcast.opensAtMs ? Math.max(0, Math.ceil((broadcast.opensAtMs - Date.now()) / 1000)) : 15
  );

  useEffect(() => {
    if (!isLuckyBag || !broadcast.opensAtMs) return;
    const update = () => {
      setBagSecsLeft(Math.max(0, Math.ceil((broadcast.opensAtMs! - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [isLuckyBag, broadcast.id, broadcast.opensAtMs]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-[58px] sm:top-[64px] z-[95] max-w-lg mx-auto flex justify-center px-1.5 pointer-events-none"
    >
      <div
        key={broadcast.id}
        className="animate-global-broadcast pointer-events-auto relative w-full min-h-[82px] sm:min-h-[90px] flex items-center gap-2 pt-[22px] pb-[14px] px-[20px] sm:px-[26px]"
      >
        {/* Custom Crimson-Gold Royal Ribbon Background */}
        <img
          src={ROYAL_SLIDE_RIBBON_BG}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-fill drop-shadow-[0_10px_26px_rgba(0,0,0,0.78)]"
        />

        {/* Subtle Luxury Sheen Sweep Inside Ribbon */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-[22px] bottom-[14px] overflow-hidden rounded-full"
        >
          <div className="animate-slide-sheen absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-amber-200/25 to-transparent" />
        </div>

        {/* Left Pedestal: Sender Avatar (+ Gift / Trophy / Lucky Bag Emblem) */}
        <div className="relative z-10 shrink-0 flex items-center gap-1.5">
          <div className="relative">
            <VideoVipFrame
              src={broadcast.senderAvatar}
              name={broadcast.senderName}
              svipLevel={broadcast.senderSvipLevel}
              equippedFrame={broadcast.senderEquippedFrame}
              frameEquipped={broadcast.senderFrameEquipped}
              size="xs"
              showBadge={false}
            />
          </div>

          {isLuckyBag ? (
            <div className="relative w-9 h-9 rounded-xl bg-gradient-to-b from-amber-300 via-red-600 to-rose-900 border border-amber-200/90 flex items-center justify-center shadow-[0_4px_14px_rgba(251,191,36,0.55)] shrink-0">
              <span className="text-lg leading-none drop-shadow">🧧</span>
              {bagSecsLeft > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 border border-amber-200 text-[9px] font-black text-amber-100 flex items-center justify-center tabular-nums shadow">
                  {bagSecsLeft}
                </span>
              )}
            </div>
          ) : isGameWin ? (
            <div
              className="w-8 h-8 rounded-xl border border-amber-200/85 flex items-center justify-center shadow-[0_4px_12px_rgba(251,191,36,0.45)] text-base shrink-0"
              style={{
                background: 'linear-gradient(155deg, #fef08a 0%, #f59e0b 48%, #b45309 100%)',
              }}
            >
              <span className="drop-shadow">{broadcast.giftIcon || '🏆'}</span>
            </div>
          ) : (
            <div className="relative flex items-center gap-1">
              <div className="w-8 h-8 rounded-xl bg-black/40 border border-amber-300/55 flex items-center justify-center shadow-inner shrink-0">
                <GiftVisual
                  icon={broadcast.giftIcon}
                  name={broadcast.giftName}
                  className="w-6 h-6 text-lg shrink-0 drop-shadow-[0_2px_8px_rgba(251,191,36,0.65)]"
                />
              </div>
              {broadcast.receiverAvatar !== undefined && (
                <VideoVipFrame
                  src={broadcast.receiverAvatar}
                  name={broadcast.receiverName}
                  svipLevel={broadcast.receiverSvipLevel}
                  equippedFrame={broadcast.receiverEquippedFrame}
                  frameEquipped={broadcast.receiverFrameEquipped}
                  size="xs"
                  showBadge={false}
                />
              )}
            </div>
          )}
        </div>

        {/* Center Typography — High Contrast Luxury Gold Inside Crimson Ribbon */}
        <div className="relative z-10 min-w-0 flex-1 leading-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          {isLuckyBag ? (
            <>
              <div className="flex items-center gap-1 text-[11px] sm:text-xs font-black text-amber-200 truncate">
                <Crown className="w-3 h-3 text-amber-300 shrink-0" />
                <span className="truncate">{broadcast.senderName}</span>
              </div>
              <div className="mt-0.5 text-[10.5px] sm:text-[11px] font-extrabold text-white truncate tabular-nums">
                sent a <span className="text-amber-300">{broadcast.totalCoins.toLocaleString()}</span> coins Lucky Bag!
              </div>
            </>
          ) : isGameWin ? (
            <>
              <div className="flex items-center gap-1 text-[10px] font-black tracking-wide text-amber-200">
                <Trophy className="w-3 h-3 text-amber-300 shrink-0" />
                <span className="truncate">{broadcast.gameName || 'Lucky Game'} Big Win</span>
              </div>
              <div className="flex items-center gap-1 mt-0.5 text-[11px] font-black text-white truncate">
                <span className="text-amber-100 truncate">{broadcast.senderName}</span>
                <span className="text-emerald-300 font-extrabold tabular-nums shrink-0">
                  +{formatCoinsCompact(broadcast.totalCoins)} 🪙
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1 text-[11px] font-black text-white truncate">
                <span className="text-amber-200 truncate">{broadcast.senderName}</span>
                <span className="text-amber-300/90 shrink-0">→</span>
                <span className="text-cyan-200 truncate">{broadcast.receiverName}</span>
              </div>
              <div className="mt-0.5 text-[10.5px] font-extrabold text-amber-100 truncate tabular-nums">
                {broadcast.giftName} ×{broadcast.quantity} · {formatCoinsCompact(broadcast.totalCoins)} Coins
              </div>
            </>
          )}
        </div>

        {/* Right Actions: Sleek Gilded Go CTA & Dismiss */}
        <div className="relative z-10 flex items-center gap-1 shrink-0">
          {broadcast.roomId && (
            <button
              type="button"
              onClick={() => onJoinRoom(broadcast.roomId)}
              className="h-7 px-2.5 rounded-full bg-gradient-to-b from-amber-100 via-amber-400 to-orange-500 text-slate-950 text-[11px] font-black inline-flex items-center gap-0.5 hover:brightness-110 active:scale-95 transition whitespace-nowrap shadow-[0_3px_10px_rgba(251,191,36,0.5),inset_0_1px_0_rgba(255,255,255,0.85)]"
            >
              <span>Go</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss broadcast"
            className="h-7 w-7 rounded-full bg-black/40 hover:bg-black/65 border border-amber-200/35 text-amber-100 flex items-center justify-center transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
