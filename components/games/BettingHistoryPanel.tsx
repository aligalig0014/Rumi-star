import React, { useEffect, useState } from 'react';
import { History, RefreshCw, Trophy, XCircle } from 'lucide-react';
import { api } from '../../services/api';
import { GameBetHistoryItem } from '../../types';

interface BettingHistoryPanelProps {
  refreshKey?: number;
  compact?: boolean;
}

function formatBetTimestamp(raw: string): string {
  if (!raw) return '';
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const BettingHistoryPanel: React.FC<BettingHistoryPanelProps> = ({
  refreshKey = 0,
  compact = false,
}) => {
  const [items, setItems] = useState<GameBetHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHistory = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getGameBetHistory();
      setItems(res.history || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load betting history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, [refreshKey]);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded-lg bg-amber-400/15 border border-amber-300/40 flex items-center justify-center">
            <History className="w-3.5 h-3.5 text-amber-300" />
          </div>
          <span className="text-xs font-display font-black uppercase tracking-wider text-amber-200">
            Recent 20 Rounds
          </span>
        </div>
        <button
          type="button"
          onClick={() => void loadHistory()}
          disabled={loading}
          className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[10px] font-black uppercase tracking-wide text-slate-100 flex items-center gap-1 disabled:opacity-50 transition"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          Sync
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-300">Loading betting records...</div>
      ) : items.length === 0 ? (
        <div className="py-8 text-center rounded-2xl bg-black/35 border border-amber-400/20 text-xs text-slate-300">
          No bets placed yet. Place a chip in any 3D table to track wins & payouts here.
        </div>
      ) : (
        <div className={`space-y-1.5 overflow-y-auto pr-0.5 ${compact ? 'max-h-[280px]' : 'max-h-[380px]'}`}>
          {items.map((item) => {
            const isWin = item.result === 'win';
            return (
              <div
                key={item.id}
                className={`rounded-2xl px-3 py-2 border flex items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${
                  isWin
                    ? 'bg-gradient-to-r from-emerald-950/65 to-black/45 border-emerald-400/35'
                    : 'bg-gradient-to-r from-rose-950/55 to-black/45 border-rose-400/25'
                }`}
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <div
                    className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border ${
                      isWin
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                        : 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                    }`}
                  >
                    {isWin ? <Trophy className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-white truncate">
                      {item.gameName}
                      {item.details ? (
                        <span className="text-slate-300/85 font-semibold"> • {item.details}</span>
                      ) : null}
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {formatBetTimestamp(item.createdAt)} • Stake {item.betAmount.toLocaleString()} 🪙
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider ${
                      isWin ? 'bg-emerald-400 text-slate-950' : 'bg-rose-500 text-white'
                    }`}
                  >
                    {isWin ? 'WIN' : 'LOSS'}
                  </span>
                  <div
                    className={`text-[11px] font-display font-black tabular-nums mt-0.5 ${
                      isWin ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {item.netAmount >= 0 ? `+${item.netAmount.toLocaleString()}` : item.netAmount.toLocaleString()} 🪙
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
