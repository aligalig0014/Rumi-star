import React, { useEffect, useState } from 'react';
import { DoorOpen, Mic } from 'lucide-react';

interface RoomDoorTransitionProps {
  active: boolean;
  roomTitle?: string;
  coverUrl?: string;
}

export const RoomDoorTransition: React.FC<RoomDoorTransitionProps> = ({
  active,
  roomTitle = 'Voice Lounge',
  coverUrl,
}) => {
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (!active) {
      setOpened(false);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setOpened(true);
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [active]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] pointer-events-none overflow-hidden transition-opacity duration-300 ${
        opened ? 'opacity-100' : 'opacity-100'
      }`}
    >
      {/* Portal interior glow behind the twin doors */}
      <div
        className="absolute inset-0 bg-[#080214] transition-transform duration-700 ease-out flex items-center justify-center"
        style={{
          transform: opened ? 'scale(1.16)' : 'scale(0.96)',
        }}
      >
        {coverUrl && (
          <img
            src={coverUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-35 blur-md scale-110"
          />
        )}
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{
            background:
              'radial-gradient(circle at center, rgba(251,191,36,0.34) 0%, rgba(168,85,247,0.28) 38%, rgba(7,2,18,0.92) 85%)',
            opacity: opened ? 1 : 0.35,
          }}
        />
        <div
          className="relative z-10 flex flex-col items-center gap-2 text-center px-6 transition-all duration-500"
          style={{
            opacity: opened ? 1 : 0.4,
            transform: opened ? 'scale(1.04)' : 'scale(0.92)',
          }}
        >
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-500 to-fuchsia-600 p-[2px] shadow-[0_0_40px_rgba(251,191,36,0.55)]">
            <div className="w-full h-full rounded-[14px] bg-[#120626] flex items-center justify-center">
              <Mic className="w-7 h-7 text-amber-300" />
            </div>
          </div>
          <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300 flex items-center gap-1.5">
            <DoorOpen className="w-3.5 h-3.5" />
            <span>Entering Lounge</span>
          </div>
          <div className="font-display text-xl sm:text-2xl font-black text-white drop-shadow-lg max-w-sm truncate">
            {roomTitle}
          </div>
        </div>
      </div>

      {/* 3D Perspective Doorway Leaves */}
      <div
        className="absolute inset-0 flex"
        style={{ perspective: '1400px', transformStyle: 'preserve-3d' }}
      >
        {/* Left Double Door */}
        <div
          className="w-1/2 h-full relative origin-left transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] bg-gradient-to-br from-[#230e48] via-[#15072f] to-[#0a0319] border-r-2 border-amber-400/75 shadow-[12px_0_45px_rgba(0,0,0,0.85)]"
          style={{
            transform: opened ? 'rotateY(-104deg)' : 'rotateY(0deg)',
            backfaceVisibility: 'hidden',
          }}
        >
          <div className="absolute inset-5 sm:inset-10 rounded-2xl border border-amber-400/25 bg-white/[0.02]" />
          <div
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 w-2.5 sm:w-3 h-16 sm:h-20 rounded-full bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(251,191,36,0.8)]"
          />
          <div
            className="absolute inset-y-0 right-0 w-1 bg-amber-300/80 transition-opacity duration-300"
            style={{ opacity: opened ? 0.25 : 0.95 }}
          />
        </div>

        {/* Right Double Door */}
        <div
          className="w-1/2 h-full relative origin-right transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] bg-gradient-to-bl from-[#230e48] via-[#15072f] to-[#0a0319] border-l-2 border-amber-400/75 shadow-[-12px_0_45px_rgba(0,0,0,0.85)]"
          style={{
            transform: opened ? 'rotateY(104deg)' : 'rotateY(0deg)',
            backfaceVisibility: 'hidden',
          }}
        >
          <div className="absolute inset-5 sm:inset-10 rounded-2xl border border-amber-400/25 bg-white/[0.02]" />
          <div
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-2.5 sm:w-3 h-16 sm:h-20 rounded-full bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(251,191,36,0.8)]"
          />
          <div
            className="absolute inset-y-0 left-0 w-1 bg-amber-300/80 transition-opacity duration-300"
            style={{ opacity: opened ? 0.25 : 0.95 }}
          />
        </div>
      </div>
    </div>
  );
};
