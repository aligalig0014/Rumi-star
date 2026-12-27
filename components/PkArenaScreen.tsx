import React, { useEffect, useState } from 'react';
import { ArrowLeft, Swords, Trophy, Clock, Sparkles, Radio } from 'lucide-react';
import { api } from '../services/api';
import { RoomSummary, RoomDetail } from '../types';
import { UserAvatar } from './MediaFallback';

interface PkArenaScreenProps {
  onBack: () => void;
  onEnterRoom: (roomId: string, meta?: { title?: string; coverUrl?: string }) => void;
  onOpenRankings: () => void;
}

export const PkArenaScreen: React.FC<PkArenaScreenProps> = ({
  onBack,
  onEnterRoom,
  onOpenRankings,
}) => {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [featuredPk, setFeaturedPk] = useState<RoomDetail | null>(null);
  const [opponentName, setOpponentName] = useState('Challenger Squad');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState('');

  const loadRooms = async () => {
    try {
      const home = await api.getHome();
      const liveRooms = Array.isArray(home?.liveRooms) ? home.liveRooms : [];
      setRooms(liveRooms);
      const pkRoom = liveRooms.find((r) => r.pkActive) || liveRooms[0];
      if (pkRoom) {
        setSelectedRoomId((curr) => curr || pkRoom.id);
        const detail = await api.getRoom(pkRoom.id);
        setFeaturedPk(detail.room);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  useEffect(() => {
    if (!featuredPk?.pkActive || !featuredPk.pkEndsAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.floor((featuredPk.pkEndsAt - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [featuredPk]);

  const handleLaunchPk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId) return;
    setError('');
    try {
      const res = await api.startPkBattle(selectedRoomId, opponentName);
      setFeaturedPk(res.room);
      await loadRooms();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Only the room owner, admin, or moderator can start a PK');
    }
  };

  const scoreA = featuredPk?.pkScoreA || 0;
  const scoreB = featuredPk?.pkScoreB || 0;
  const pctA = Math.round((scoreA / Math.max(1, scoreA + scoreB)) * 100);

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-white font-display font-bold text-base hover:text-amber-300"
        >
          <ArrowLeft className="w-5 h-5" />
          PK Battle
        </button>
        <button
          type="button"
          onClick={onOpenRankings}
          className="p-2 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300"
          aria-label="Open Rankings"
        >
          <Trophy className="w-4 h-4" />
        </button>
      </div>

      {/* Glowing VS Arena Card matching Bottom-Center-Left Reference */}
      {featuredPk && (
        <section className="relative rounded-3xl overflow-hidden bg-gradient-to-b from-[#230b4a] via-[#170632] to-[#110424] border border-fuchsia-400/30 p-5 shadow-2xl shadow-purple-950/60">
          <div className="text-center mb-4">
            <span className="px-3 py-1 rounded-full bg-white/10 text-[11px] font-bold text-fuchsia-200">
              {featuredPk.title}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col items-center text-center flex-1">
              <UserAvatar
                src={featuredPk.ownerAvatar}
                name={featuredPk.ownerName}
                className="w-16 h-16 sm:w-20 sm:h-20 ring-4 ring-blue-400 shadow-[0_0_24px_rgba(96,165,250,0.45)]"
              />
              <div className="text-xs font-extrabold text-white mt-2 truncate max-w-[110px]">
                {featuredPk.ownerName}
              </div>
              <div className="text-xs font-bold text-amber-300 tabular-nums mt-0.5">
                {scoreA.toLocaleString()} 🪙
              </div>
            </div>

            <div className="flex flex-col items-center shrink-0 px-2">
              <div className="font-display text-3xl sm:text-4xl font-black italic bg-gradient-to-b from-amber-200 via-amber-400 to-rose-500 bg-clip-text text-transparent drop-shadow">
                VS
              </div>
              <div className="mt-1 px-2.5 py-0.5 rounded-full bg-black/50 border border-amber-400/30 text-[11px] font-mono font-bold text-amber-300 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {featuredPk.pkActive
                  ? `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`
                  : 'READY'}
              </div>
            </div>

            <div className="flex flex-col items-center text-center flex-1">
              <UserAvatar
                src={undefined}
                name={featuredPk.pkOpponentName || 'Challenger'}
                className="w-16 h-16 sm:w-20 sm:h-20 ring-4 ring-rose-500 shadow-[0_0_24px_rgba(244,63,94,0.45)]"
              />
              <div className="text-xs font-extrabold text-white mt-2 truncate max-w-[110px]">
                {featuredPk.pkOpponentName || 'Challenger Squad'}
              </div>
              <div className="text-xs font-bold text-amber-300 tabular-nums mt-0.5">
                {scoreB.toLocaleString()} 🪙
              </div>
            </div>
          </div>

          {/* Dual Color Progress Bar */}
          <div className="mt-5 h-3 w-full rounded-full bg-gradient-to-r from-rose-500 to-amber-500 overflow-hidden p-[1px]">
            <div className="w-full h-full rounded-full bg-black/40 overflow-hidden flex">
              <div
                className="h-full bg-gradient-to-r from-blue-500 via-violet-500 to-fuchsia-500 transition-all duration-300"
                style={{ width: `${scoreA + scoreB === 0 ? 50 : pctA}%` }}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center">
            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-fuchsia-600 text-white font-display font-black text-lg shadow-lg shadow-rose-500/30 mb-4">
              <Swords className="w-5 h-5" />
              PK
            </div>
            <button
              type="button"
              onClick={() =>
                onEnterRoom(featuredPk.id, {
                  title: featuredPk.title,
                  coverUrl: featuredPk.coverUrl,
                })
              }
              className="w-full max-w-xs py-3 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-display font-extrabold text-sm shadow-lg shadow-fuchsia-600/35 hover:brightness-110 transition"
            >
              Join Battle
            </button>
          </div>
        </section>
      )}

      {/* Start a PK Battle in Your Room */}
      <section className="p-4 rounded-3xl bg-[#190934]/90 border border-fuchsia-500/20 space-y-3">
        <div className="font-display font-bold text-sm text-white flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          Launch a 3-Minute PK Battle
        </div>
        {error && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/30 text-xs text-rose-200">
            {error}
          </div>
        )}
        <form onSubmit={handleLaunchPk} className="space-y-2.5">
          <select
            value={selectedRoomId}
            onChange={(e) => setSelectedRoomId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
          >
            {rooms.map((r) => (
              <option key={r.id} value={r.id} className="bg-[#170933]">
                {r.title} (Host: {r.ownerName})
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={opponentName}
              onChange={(e) => setOpponentName(e.target.value)}
              placeholder="Challenger Squad Name"
              className="flex-1 px-3 py-2.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 text-xs font-extrabold text-white shrink-0"
            >
              Start PK
            </button>
          </div>
        </form>
      </section>

      {/* Active PK / Live Rooms List */}
      <section className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
          All Battle-Ready Rooms
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {rooms.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() =>
                onEnterRoom(r.id, {
                  title: r.title,
                  coverUrl: r.coverUrl,
                })
              }
              className="w-full p-3 rounded-2xl bg-[#190934]/80 hover:bg-[#230e48] border border-white/10 flex items-center justify-between text-left"
            >
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                  {r.title}
                  {r.pkActive && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-500 text-[9px] font-extrabold text-white">
                      LIVE PK
                    </span>
                  )}
                  {r.tags &&
                    r.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="px-1.5 py-0.5 rounded bg-fuchsia-500/20 border border-fuchsia-400/25 text-[10px] font-semibold text-fuchsia-200 leading-none"
                      >
                        #{tag}
                      </span>
                    ))}
                </div>
                <div className="text-xs text-slate-400">Host: {r.ownerName}</div>
              </div>
              <span className="px-3 py-1 rounded-full bg-violet-600/30 text-fuchsia-200 text-xs font-bold flex items-center gap-1">
                <Radio className="w-3.5 h-3.5" /> Enter
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
