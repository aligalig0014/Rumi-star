import React, { useEffect, useState } from 'react';
import { X, Trash2, Music, Play, Pause, Crown, History, Gamepad2, Settings, Sparkles } from 'lucide-react';
import { RoomGameState, UserProfile } from '../types';
import { api } from '../services/api';
import { CrashRocketGame } from './games/CrashRocketGame';
import { GreedyCircusWheel } from './games/GreedyCircusWheel';
import { Fruit77WheelGame } from './games/Fruit77WheelGame';
import { LuckyFruitJackpotGame } from './games/LuckyFruitJackpotGame';
import { TeenPattiGame } from './games/TeenPattiGame';
import { DeliciousGame, DeliciousGameCardIcon } from './games/DeliciousGame';
import { BettingHistoryPanel } from './games/BettingHistoryPanel';
import { UserAvatar } from './MediaFallback';
import { ROOM_EFFECT_ITEMS, useRoomEffectPrefs } from '../utils/roomEffectPrefs';

interface RoomGamesDrawerProps {
  roomId: string;
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
  onOpenPk: () => void;
  onOpenLuckyBag?: () => void;
  onOpenSettings?: () => void;
  onCleanChat?: () => void;
  onPickMusic?: () => void;
  canControlMusic?: boolean;
  musicTrackName?: string;
  musicDjName?: string;
  musicPlaying?: boolean;
  musicUploading?: boolean;
  musicVolume?: number;
  onToggleMusicPlay?: () => void;
  onChangeMusicVolume?: (vol: number) => void;
  onStopMusic?: () => void;
  onToast: (msg: string) => void;
  roomGameState?: RoomGameState | null;
  gameEnabled?: boolean;
  quickBetChip?: number;
  onChangeBetChip?: (chip: number) => void;
  placingRoomBet?: boolean;
  onPlaceRoomBet?: (choice: string) => void;
}

type ArcadeMode = 'luckyfruit' | 'teenpatti' | 'fruit77' | 'wheel' | 'crash' | 'delicious';

type ActiveArcade = { mode: ArcadeMode; title: string } | null;

const LUCKY_GAMES: Array<{
  id: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  color: string;
  badge: string;
  mode: ArcadeMode;
}> = [
  {
    id: 'FruitLucky',
    title: 'Fruit Lucky',
    subtitle: 'Fruit Jackpot',
    imageUrl: '/assets/games/fruit_party.png',
    color: 'from-violet-700 via-fuchsia-800 to-slate-950',
    badge: '',
    mode: 'luckyfruit',
  },
  {
    id: 'TeenPatti',
    title: 'Teen Patti',
    subtitle: '3-Card VIP',
    imageUrl: '/assets/games/teen_patti.png',
    color: 'from-emerald-700 via-teal-900 to-slate-950',
    badge: '2.9×',
    mode: 'teenpatti',
  },
  {
    id: '77Wheel',
    title: '77 Lucky',
    subtitle: 'Fortune Spin',
    imageUrl: '/assets/games/77_wheel_melon.png',
    color: 'from-fuchsia-700 via-purple-900 to-slate-950',
    badge: '8×',
    mode: 'fruit77',
  },
  {
    id: 'GreedyCircus',
    title: 'Greedy Circus',
    subtitle: 'Grand Ferris',
    imageUrl: '/assets/games/greedy_circus.png',
    color: 'from-amber-600 via-orange-800 to-slate-950',
    badge: '55×',
    mode: 'wheel',
  },
  {
    id: 'Aviator',
    title: 'Aviator',
    subtitle: 'Sky Multiplier',
    imageUrl: '/assets/aistudio/file_00000000a14482078ef0bab45adb5742_c8008f17.png',
    color: 'from-sky-600 via-blue-900 to-slate-950',
    badge: '50×',
    mode: 'crash',
  },
  {
    id: 'Delicious',
    title: 'Delicious',
    subtitle: 'Food Ferris',
    imageUrl: '/assets/aistudio/file_00000000b1449211ad29b429dbfa247d_d4b4d931.png',
    color: 'from-rose-600 via-red-700 to-blue-950',
    badge: '45×',
    mode: 'delicious',
  },
];

export const RoomGamesDrawer: React.FC<RoomGamesDrawerProps> = ({
  roomId,
  user,
  onUpdateUser,
  onClose,
  onOpenPk,
  onOpenLuckyBag,
  onOpenSettings,
  onCleanChat,
  onPickMusic,
  canControlMusic = false,
  musicTrackName = '',
  musicDjName = '',
  musicPlaying = false,
  musicUploading = false,
  musicVolume = 0.75,
  onToggleMusicPlay,
  onChangeMusicVolume,
  onStopMusic,
  onToast,
}) => {
  const [activeGame, setActiveGame] = useState<ActiveArcade>(null);
  const [drawerTab, setDrawerTab] = useState<'games' | 'history'>('games');
  const [roomEffectOpen, setRoomEffectOpen] = useState(false);
  const [roomEffectPrefs, setRoomEffectPref] = useRoomEffectPrefs();

  // Keep server-side active game presence in sync: show user ONLY while game is open, remove immediately on close!
  useEffect(() => {
    const mode = activeGame?.mode;
    if (!mode) return;
    void api.joinGamePresence(mode).catch(() => {});
    const hb = window.setInterval(() => {
      void api.joinGamePresence(mode).catch(() => {});
    }, 8000);
    return () => {
      window.clearInterval(hb);
      void api.leaveGamePresence(mode).catch(() => {});
    };
  }, [activeGame?.mode]);

  if (activeGame) {
    if (activeGame.mode === 'crash') {
      return (
        <CrashRocketGame
          roomId={roomId}
          user={user}
          onUpdateUser={onUpdateUser}
          onClose={() => setActiveGame(null)}
          onToast={onToast}
          titleOverride={activeGame.title}
        />
      );
    }
    if (activeGame.mode === 'wheel') {
      return (
        <GreedyCircusWheel
          roomId={roomId}
          user={user}
          onUpdateUser={onUpdateUser}
          onClose={() => setActiveGame(null)}
          onToast={onToast}
          titleOverride={activeGame.title}
        />
      );
    }
    if (activeGame.mode === 'fruit77') {
      return (
        <Fruit77WheelGame
          roomId={roomId}
          user={user}
          onUpdateUser={onUpdateUser}
          onClose={() => setActiveGame(null)}
          onToast={onToast}
          titleOverride={activeGame.title}
        />
      );
    }
    if (activeGame.mode === 'luckyfruit') {
      return (
        <LuckyFruitJackpotGame
          roomId={roomId}
          user={user}
          onUpdateUser={onUpdateUser}
          onClose={() => setActiveGame(null)}
          onToast={onToast}
        />
      );
    }
    if (activeGame.mode === 'delicious') {
      return (
        <DeliciousGame
          roomId={roomId}
          user={user}
          onUpdateUser={onUpdateUser}
          onClose={() => setActiveGame(null)}
          onToast={onToast}
        />
      );
    }
    return (
      <TeenPattiGame
        roomId={roomId}
        user={user}
        onUpdateUser={onUpdateUser}
        onClose={() => setActiveGame(null)}
        onToast={onToast}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="w-full max-w-lg text-white border-t-2 sm:border-2 border-amber-400/55 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[88vh] overflow-y-auto shadow-[0_24px_80px_rgba(0,0,0,0.95),0_0_40px_rgba(251,191,36,0.16)]"
        style={{
          background:
            'radial-gradient(ellipse at top, #1f1738 0%, #100c1e 56%, #080610 100%)',
        }}
      >
        {/* Top VIP Lounge Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 text-slate-950 flex items-center justify-center shadow-[0_4px_12px_rgba(251,191,36,0.4)] border border-yellow-100/80 shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-black text-sm sm:text-base text-amber-100 tracking-wide uppercase truncate">
                RUMI STAR 3D Casino
              </h3>
              <p className="text-[10px] font-bold text-amber-300/75 uppercase tracking-wider">
                6 Live Tables · Instant Rounds
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 border border-amber-400/45 shadow-inner text-xs font-extrabold tabular-nums">
              <UserAvatar
                src={user.avatarUrl}
                name={user.username || user.uniqueUid}
                className="w-5 h-5 rounded-full ring-1 ring-amber-300 shrink-0"
              />
              <span className="text-amber-300">🪙 {(user.coins ?? 0).toLocaleString()}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Games Lounge"
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-rose-500/85 border border-white/15 text-slate-100 flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3D Segmented Lounge Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-black/55 border border-amber-400/25 shadow-[inset_0_2px_8px_rgba(0,0,0,0.8)]">
          <button
            type="button"
            onClick={() => setDrawerTab('games')}
            className={`py-2 rounded-xl text-xs font-display font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition ${
              drawerTab === 'games'
                ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 text-slate-950 shadow-[0_3px_0_#78350f,0_6px_14px_rgba(251,191,36,0.35)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            3D Tables
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab('history')}
            className={`py-2 rounded-xl text-xs font-display font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition ${
              drawerTab === 'history'
                ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 text-slate-950 shadow-[0_3px_0_#78350f,0_6px_14px_rgba(251,191,36,0.35)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Bet History
          </button>
        </div>

        {drawerTab === 'history' ? (
          <BettingHistoryPanel />
        ) : (
          <>
            {/* 5 Luxury 3D Game Cards — Enlarged Icons */}
            <div className="grid grid-cols-3 gap-3 pt-1">
              {LUCKY_GAMES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setActiveGame({ mode: g.mode, title: g.title })}
                  className="relative p-2.5 rounded-2xl border border-amber-400/45 hover:border-amber-300 flex flex-col items-center gap-2 group hover:-translate-y-1 active:translate-y-0 transition-all"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.09) 0%, rgba(15,10,28,0.92) 100%)',
                    boxShadow:
                      '0 5px 0 #090612, 0 10px 20px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.14)',
                  }}
                >
                  <div
                    className={`w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] rounded-2xl bg-gradient-to-br ${g.color} flex items-center justify-center ${
                      g.mode === 'delicious' ? 'p-0' : 'p-1.5'
                    } shadow-[inset_0_2px_6px_rgba(255,255,255,0.22),0_5px_12px_rgba(0,0,0,0.75)] border border-amber-200/40 overflow-hidden`}
                  >
                    {g.mode === 'delicious' ? (
                      <DeliciousGameCardIcon className="w-full h-full rounded-2xl group-hover:scale-105 transition-transform duration-200" />
                    ) : (
                      <img
                        src={g.imageUrl}
                        alt={g.title}
                        className="w-full h-full object-contain rounded-xl group-hover:scale-110 transition-transform duration-200"
                      />
                    )}
                  </div>
                  <div className="w-full text-center leading-tight">
                    <div className="text-xs sm:text-[13px] font-display font-black text-amber-50 truncate">
                      {g.title}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Room Quick Utilities: Clean Chat | Lucky Bag | Music | PK | Settings */}
            <div className="pt-3 border-t border-amber-400/20 space-y-3">
              <h4 className="font-display font-black text-xs uppercase tracking-wider text-amber-200/90">
                Room Utilities
              </h4>
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onCleanChat?.();
                    onClose();
                  }}
                  className="flex flex-col items-center gap-1.5 group"
                  title="Clean all room chat & gift messages"
                >
                  <div className="w-14 h-14 sm:w-[64px] sm:h-[64px] rounded-2xl bg-gradient-to-b from-rose-500 to-rose-800 border-2 border-rose-300/55 flex items-center justify-center text-white shadow-[0_4px_0_#4c0519,0_8px_16px_rgba(0,0,0,0.65)] group-hover:-translate-y-0.5 transition">
                    <Trash2 className="w-6 h-6 sm:w-7 sm:h-7" />
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-extrabold text-slate-100 text-center leading-tight">Clean Chat</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLuckyBag?.();
                  }}
                  className="flex flex-col items-center gap-1.5 relative group"
                  title="Send a Lucky Bag with coins for room users"
                >
                  <span className="absolute -top-1.5 right-0 z-10 px-1.5 py-0.5 rounded-md bg-amber-400 border border-yellow-100 text-slate-950 text-[8px] font-black shadow">
                    15s
                  </span>
                  <div className="w-14 h-14 sm:w-[64px] sm:h-[64px] rounded-2xl bg-gradient-to-b from-orange-400 via-red-600 to-rose-900 border-2 border-amber-200/80 flex items-center justify-center text-2xl sm:text-3xl shadow-[0_4px_0_#7f1d1d,0_8px_16px_rgba(239,68,68,0.45)] group-hover:-translate-y-0.5 transition">
                    <span className="drop-shadow">🧧</span>
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-extrabold text-amber-200 text-center leading-tight">Lucky Bag</span>
                </button>

                <button
                  type="button"
                  disabled={musicUploading}
                  onClick={() => {
                    if (!canControlMusic) {
                      onToast('Sirf Room Owner ya Room Admin music laga sakte hain! 🎵');
                      return;
                    }
                    onPickMusic?.();
                  }}
                  className={`flex flex-col items-center gap-1.5 relative group disabled:opacity-60 ${
                    !canControlMusic ? 'opacity-70' : ''
                  }`}
                  title={
                    canControlMusic
                      ? 'Pick a song from phone storage to play live for everyone in this room'
                      : 'Only Room Owner or Admin can play room music'
                  }
                >
                  {!canControlMusic && (
                    <span className="absolute -top-1.5 right-0 z-10 px-1 py-0.5 rounded-md bg-slate-800 border border-white/25 text-amber-200 text-[7.5px] font-black shadow">
                      OWNER
                    </span>
                  )}
                  <div
                    className={`w-14 h-14 sm:w-[64px] sm:h-[64px] rounded-2xl flex items-center justify-center text-white shadow-[0_4px_0_#1e1b4b,0_8px_16px_rgba(0,0,0,0.65)] border-2 group-hover:-translate-y-0.5 transition ${
                      musicTrackName
                        ? 'bg-gradient-to-b from-sky-400 to-indigo-700 border-sky-200/70'
                        : 'bg-gradient-to-b from-fuchsia-500 to-purple-800 border-fuchsia-300/55'
                    }`}
                  >
                    <Music className={`w-6 h-6 sm:w-7 sm:h-7 ${musicUploading ? 'animate-pulse' : ''}`} />
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-extrabold text-slate-100 text-center leading-tight">
                    {musicUploading ? 'Loading...' : musicTrackName ? 'Song' : 'Music'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPk();
                  }}
                  className="flex flex-col items-center gap-1.5 relative group"
                >
                  <span className="absolute -top-1.5 right-0 z-10 px-1.5 py-0.5 rounded-md bg-rose-600 border border-rose-200/70 text-white text-[8px] font-black shadow">
                    LIVE
                  </span>
                  <div className="w-14 h-14 sm:w-[64px] sm:h-[64px] rounded-2xl bg-gradient-to-b from-cyan-400 via-blue-600 to-rose-700 border-2 border-cyan-200/60 flex items-center justify-center text-lg sm:text-xl font-display font-black tracking-tight text-white shadow-[0_4px_0_#1e1b4b,0_8px_16px_rgba(0,0,0,0.65)] group-hover:-translate-y-0.5 transition">
                    PK
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-extrabold text-slate-100 text-center leading-tight">PK Battle</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings?.();
                  }}
                  className="flex flex-col items-center gap-1.5 group"
                  title="Room Settings"
                >
                  <div className="w-14 h-14 sm:w-[64px] sm:h-[64px] rounded-2xl bg-gradient-to-b from-amber-400 via-orange-500 to-amber-700 border-2 border-amber-200/70 flex items-center justify-center text-slate-950 shadow-[0_4px_0_#78350f,0_8px_16px_rgba(0,0,0,0.65)] group-hover:-translate-y-0.5 transition">
                    <Settings className="w-6 h-6 sm:w-7 sm:h-7" />
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-extrabold text-slate-100 text-center leading-tight">Settings</span>
                </button>
              </div>

              {/* Room Effect Trigger Button directly below PK / Music / Lucky Bag / Settings */}
              <div className="pt-1 flex items-center justify-start">
                <button
                  type="button"
                  onClick={() => setRoomEffectOpen(true)}
                  className="w-full py-2.5 px-3.5 rounded-2xl bg-[#181624] hover:bg-[#221f33] border border-emerald-400/35 flex items-center justify-between gap-2.5 shadow-[0_4px_14px_rgba(0,0,0,0.5)] transition group"
                  title="Block or allow Room Entry, Gift, Vehicle, Broadcast, and Rocket effects"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-emerald-400 to-teal-700 border border-emerald-200/70 flex items-center justify-center text-slate-950 shadow-[0_3px_0_#064e3b] shrink-0 group-hover:scale-105 transition">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="text-left leading-tight">
                      <div className="text-xs sm:text-[13px] font-display font-black text-white">
                        Room Effect
                      </div>
                      <div className="text-[10px] font-semibold text-emerald-300/85">
                        Entry, Gift, Vehicle, Broadcast &amp; Rocket toggles
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/40 text-[10px] font-black text-emerald-300 shrink-0">
                    {ROOM_EFFECT_ITEMS.filter((item) => roomEffectPrefs[item.key]).length}/{ROOM_EFFECT_ITEMS.length} ON
                  </span>
                </button>
              </div>

              {musicTrackName && (
                <div className="rounded-2xl bg-black/55 border border-sky-400/40 p-2.5 flex items-center gap-2 shadow-inner">
                  {canControlMusic ? (
                    <button
                      type="button"
                      onClick={() => onToggleMusicPlay?.()}
                      className="w-8 h-8 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shrink-0 shadow"
                      title={musicPlaying ? 'Pause Song' : 'Play Song'}
                    >
                      {musicPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggleMusicPlay?.()}
                      className="w-8 h-8 rounded-full bg-sky-500/80 text-white flex items-center justify-center shrink-0 shadow"
                      title="Listen to Room Music"
                    >
                      <Music className="w-4 h-4" />
                    </button>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-extrabold text-sky-100 truncate">
                      🎵 {musicTrackName} {musicDjName ? `• ${musicDjName}` : ''}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeMusicVolume?.(Math.max(0, Number((musicVolume - 0.1).toFixed(2))))
                        }
                        className="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-black flex items-center justify-center"
                      >
                        -
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(musicVolume * 100)}
                        onChange={(e) =>
                          onChangeMusicVolume?.(
                            Math.max(0, Math.min(1, Number(e.target.value) / 100))
                          )
                        }
                        className="flex-1 accent-sky-400 h-1.5 cursor-pointer"
                        aria-label="Room Music Volume"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChangeMusicVolume?.(Math.min(1, Number((musicVolume + 0.1).toFixed(2))))
                        }
                        className="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-black flex items-center justify-center"
                      >
                        +
                      </button>
                      <span className="text-[10px] font-bold text-sky-200 tabular-nums w-8 text-right">
                        {Math.round(musicVolume * 100)}%
                      </span>
                    </div>
                  </div>
                  {canControlMusic && (
                    <button
                      type="button"
                      onClick={() => onStopMusic?.()}
                      className="p-1.5 rounded-full hover:bg-white/15 text-slate-300 hover:text-white shrink-0"
                      title="Stop Music"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Room Effect Settings Modal — Exact Clean Dark Sheet With Green/Gray Switches */}
      {roomEffectOpen && (
        <div
          onClick={() => setRoomEffectOpen(false)}
          className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#121216]/96 border-t sm:border border-white/15 px-5 pt-5 pb-7 shadow-[0_-16px_60px_rgba(0,0,0,0.92)] max-h-[88dvh] overflow-y-auto"
          >
            <div className="relative flex items-center justify-center pb-4 mb-2 border-b border-white/10">
              <h3 className="text-[17px] font-bold text-white tracking-wide">
                Room Effect
              </h3>
              <button
                type="button"
                onClick={() => setRoomEffectOpen(false)}
                aria-label="Close Room Effect"
                className="absolute right-0 top-0 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {ROOM_EFFECT_ITEMS.map((item) => {
                const isOn = roomEffectPrefs[item.key];
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between py-3.5 gap-3"
                  >
                    <span className="text-[15px] font-medium text-white tracking-tight">
                      {item.label}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isOn}
                      aria-label={item.label}
                      onClick={() => setRoomEffectPref(item.key, !isOn)}
                      className={`relative w-[54px] h-[30px] rounded-full transition-colors duration-200 shrink-0 focus:outline-none ${
                        isOn ? 'bg-[#00d884]' : 'bg-[#d5d8de]'
                      }`}
                    >
                      <span
                        className={`block w-[24px] h-[24px] rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                          isOn ? 'translate-x-[27px]' : 'translate-x-[3px]'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
