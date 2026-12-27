import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeft, Clock, Crown, ShieldCheck, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { RoomTargetLevelRow, RoomTargetsConfig } from '../types';
import { MyRoomTargetCard } from './MyRoomTargetCard';
import { CoverImage } from './MediaFallback';

interface RoomSportTargetPageProps {
  onBack: () => void;
  onEnterRoom: (roomId: string, meta?: { title?: string }) => void;
}

function formatCoinsFullOrCompact(n: number): string {
  return Number(n || 0).toLocaleString();
}

function formatCountdown(endsAtMs: number): string {
  const diff = Math.max(0, endsAtMs - Date.now());
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1_000);
  return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export const RoomSportTargetPage: React.FC<RoomSportTargetPageProps> = ({
  onBack,
  onEnterRoom,
}) => {
  const [config, setConfig] = useState<RoomTargetsConfig | null>(null);
  const [weekKey, setWeekKey] = useState('');
  const [weekEndsAt, setWeekEndsAt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getRoomTargets();
      setConfig(res.config);
      setWeekKey(res.weekKey);
      setWeekEndsAt(res.weekEndsAt);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  void tick;
  const levels = (config?.levels || []).filter((l) => l.enabled !== false);
  const section1to13 = levels.filter((l) => l.section === '1-13' || l.level <= 13);
  const section14to18 = levels.filter((l) => l.section === '14-18' || l.level >= 14);

  const renderTable = (
    title: string,
    subtitle: string,
    rows: RoomTargetLevelRow[],
    elite = false
  ) => (
    <div
      className={`rounded-3xl overflow-hidden border shadow-xl ${
        elite
          ? 'bg-gradient-to-b from-[#042317] via-[#073623] to-[#031910] border-amber-400/70'
          : 'bg-gradient-to-b from-[#05291b] via-[#083c28] to-[#041f14] border-amber-400/50'
      }`}
    >
      <div className="px-4 py-3.5 border-b border-amber-400/35 bg-gradient-to-r from-amber-500/20 via-yellow-400/10 to-emerald-500/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {elite ? (
            <Crown className="w-5 h-5 text-amber-300" />
          ) : (
            <Sparkles className="w-5 h-5 text-amber-300" />
          )}
          <div>
            <h2 className="font-display text-base sm:text-lg font-black text-amber-300 tracking-wide">
              {title}
            </h2>
            <p className="text-[11px] text-emerald-100/80">{subtitle}</p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-xl bg-amber-400/15 border border-amber-300/40 text-[10px] font-extrabold text-amber-200 uppercase">
          {rows.length} Levels
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[740px] text-left border-collapse">
          <thead>
            <tr className="bg-black/35 border-b border-amber-400/30 text-[11px] font-black uppercase tracking-wider text-amber-300">
              <th className="py-3 px-3.5">Level</th>
              <th className="py-3 px-3.5">Room Visitors</th>
              <th className="py-3 px-3.5">Room Coins</th>
              <th className="py-3 px-3.5">Total Coins</th>
              <th className="py-3 px-3.5">Owner Coins</th>
              <th className="py-3 px-3.5">Partner Coins</th>
              <th className="py-3 px-3.5">Number of Partners</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-amber-400/15 text-xs">
            {rows.map((row) => (
              <tr
                key={row.level}
                className={`transition ${
                  elite ? 'hover:bg-amber-400/10' : 'hover:bg-emerald-400/10'
                }`}
              >
                <td className="py-2.5 px-3.5">
                  <span
                    className={`inline-flex items-center justify-center px-2.5 py-1 rounded-xl font-display font-black text-xs ${
                      elite
                        ? 'bg-gradient-to-r from-amber-300 to-yellow-500 text-slate-950 shadow'
                        : 'bg-amber-400/20 border border-amber-400/40 text-amber-200'
                    }`}
                  >
                    LV.{row.level}
                  </span>
                </td>
                <td className="py-2.5 px-3.5 font-bold text-emerald-100">
                  {row.roomVisitors.toLocaleString()}
                </td>
                <td className="py-2.5 px-3.5 font-extrabold text-white">
                  {formatCoinsFullOrCompact(row.roomCoins)}
                </td>
                <td className="py-2.5 px-3.5 font-black text-amber-300">
                  {formatCoinsFullOrCompact(row.totalCoins)}
                </td>
                <td className="py-2.5 px-3.5 font-extrabold text-yellow-200">
                  {formatCoinsFullOrCompact(row.ownerCoins)}
                </td>
                <td className="py-2.5 px-3.5 font-bold text-emerald-200">
                  {formatCoinsFullOrCompact(row.partnerCoins)}
                </td>
                <td className="py-2.5 px-3.5 font-black text-amber-100">
                  {row.numberOfPartners}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-4 pb-10">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-blue-200 text-slate-800 text-xs font-extrabold hover:bg-blue-50 shadow-sm transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        {weekEndsAt > 0 && (
          <div className="px-3 py-1.5 rounded-xl bg-[#05291b] border border-amber-400/50 text-amber-300 text-xs font-mono font-bold flex items-center gap-1.5 shadow">
            <Clock className="w-3.5 h-3.5" />
            {weekKey} · {formatCountdown(weekEndsAt)}
          </div>
        )}
      </div>

      {/* Green & Gold Hero Banner */}
      <div className="rounded-3xl overflow-hidden border-2 border-amber-400/60 shadow-2xl bg-gradient-to-br from-[#042417] via-[#073a26] to-[#02140c] text-white">
        <div className="relative aspect-[16/6] w-full overflow-hidden bg-[#031a10]">
          <CoverImage
            src={config?.bannerUrl || '/src/assets/images/room_target_banner_1796723881825.jpg'}
            alt={config?.title || 'ROOM SPORT TARGET'}
            title={config?.title || 'ROOM SPORT TARGET'}
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#042417] via-transparent to-transparent" />
        </div>

        <div className="p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-black uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> {config?.subtitle || '18-LEVEL WEEKLY ROOM REWARDS'}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-white mt-0.5">
              {config?.title || 'ROOM SPORT TARGET'}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/85 mt-1 max-w-2xl">
              {config?.description ||
                'Grow active visitors and weekly room coin volume to unlock Level 1–18 Owner & Partner payouts.'}
            </p>
          </div>
        </div>
      </div>

      {/* Private Room Owner Progress (Only shown for rooms owned by current user) */}
      <MyRoomTargetCard onEnterRoom={onEnterRoom} />

      {loading ? (
        <div className="h-64 rounded-3xl bg-emerald-950/30 animate-pulse" />
      ) : (
        <div className="space-y-4">
          {renderTable(
            'LEVEL 1 TO LEVEL 13',
            'Core Weekly Room Visitor & Coin Milestones',
            section1to13,
            false
          )}
          {renderTable(
            'LEVEL 14 TO LEVEL 18',
            'Elite Championship Tiers · Multi-Partner Bonus Pool',
            section14to18,
            true
          )}
        </div>
      )}
    </div>
  );
};
