import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Crown,
  Trophy,
  Clock,
  Coins,
  Sparkles,
  Palette,
  MessageSquare,
  CheckCircle2,
  Flame,
} from 'lucide-react';
import { api } from '../services/api';
import { UserProfile, WeeklySenderEventData } from '../types';
import { CoverImage, UserAvatar } from './MediaFallback';
import { VideoVipFrame } from './VideoVipFrame';

interface WeeklyStarPageProps {
  currentUser: UserProfile;
  onUpdateUser: (user: UserProfile) => void;
  onBack: () => void;
  onSelectUser: (userId: string) => void;
}

function formatCoinsCompact(n: number): string {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return v.toLocaleString();
}

function formatCountdown(endsAtMs: number): string {
  const diff = Math.max(0, endsAtMs - Date.now());
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1_000);
  return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export const WeeklyStarPage: React.FC<WeeklyStarPageProps> = ({
  onBack,
  onSelectUser,
}) => {
  const [data, setData] = useState<WeeklySenderEventData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getWeeklySenderEvent();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Weekly Star');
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

        {data && (
          <div className="px-3 py-1.5 rounded-xl bg-slate-900 text-amber-300 text-xs font-mono font-bold flex items-center gap-1.5 shadow">
            <Clock className="w-3.5 h-3.5" />
            Reset: {formatCountdown(data.weekEndsAt)}
          </div>
        )}
      </div>

      {/* Hero Banner — Uniform 16:6 Aspect Ratio */}
      <div className="rounded-3xl overflow-hidden border border-amber-400/50 shadow-xl bg-gradient-to-br from-[#0b153f] via-[#132568] to-[#081031] text-white">
        <div className="relative aspect-[16/6] w-full overflow-hidden bg-slate-950">
          <CoverImage
            src={data?.event?.bannerUrl || '/src/assets/images/weekly_star_banner_1796723881484.jpg'}
            alt={data?.event?.title || 'WEEKLY STAR'}
            title={data?.event?.title || 'WEEKLY STAR'}
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b153f] via-transparent to-transparent" />
        </div>

        <div className="p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-black uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
              <Crown className="w-4 h-4" /> {data?.event?.subtitle || 'TOP 1 SE TOP 3 REWARDS'} ·{' '}
              {data?.weekKey || ''}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black mt-0.5">
              {data?.event?.title || 'WEEKLY STAR'}
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/85 mt-1 max-w-2xl">
              {data?.event?.description ||
                'Top 3 Weekly Gift Senders win massive Coins, Royal Profile Frames, Entry Effects, Profile Themes & Chat Bubbles.'}
            </p>
          </div>

          <div className="rounded-2xl bg-black/35 border border-amber-400/40 px-4 py-2.5">
            <div className="text-[10px] uppercase tracking-wider text-blue-200/80 font-bold">
              Your Weekly Sending
            </div>
            <div className="font-display text-xl font-black text-amber-300">
              {Number(data?.myWeeklySent || 0).toLocaleString()} Coins
            </div>
            <div className="text-[11px] text-emerald-300 font-bold">
              {data?.myRank ? `Current Rank: #${data.myRank}` : 'Send gifts in any room to rank'}
            </div>
            <div className="mt-1.5 text-[10px] font-bold text-amber-200 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              Auto-added to User ID · Sunday 12:00 AM
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-300 px-4 py-3 text-xs font-bold text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-3xl bg-blue-100 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Top 1 - Top 3 Reward Tiers */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {(data?.tiers || []).map((tier) => (
              <div
                key={tier.rank}
                className={`rounded-3xl bg-gradient-to-br ${tier.badgeGradient} p-[1.5px] shadow-lg`}
              >
                <div className="h-full rounded-[22px] bg-[#0c1438] text-white p-4 flex flex-col justify-between space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-2xl bg-amber-400 text-slate-950 font-display font-black text-base flex items-center justify-center shadow">
                        #{tier.rank}
                      </div>
                      <div>
                        <div className="font-display font-black text-base">{tier.title}</div>
                        <div className="text-[11px] text-blue-200/80">
                          {tier.description || `Weekly Top ${tier.rank} Winner`}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-black/35 border border-amber-300/30 p-3 flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-100 flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-amber-400" /> Coin Prize
                    </span>
                    <span className="font-display text-xl font-black text-amber-300">
                      {formatCoinsCompact(tier.coins)}
                    </span>
                  </div>

                  {/* Assigned Cosmetic Assets */}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                    {tier.frameEnabled !== false && (
                      <div className="rounded-xl bg-white/10 border border-white/10 p-2 flex items-center gap-1.5">
                        {tier.frameAssetUrl ? (
                          <img src={tier.frameAssetUrl} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />
                        ) : (
                          <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                        )}
                        <span className="truncate">{tier.frameName || 'Profile Frame'}</span>
                      </div>
                    )}
                    {tier.entryEnabled && (
                      <div className="rounded-xl bg-white/10 border border-white/10 p-2 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-sky-300 shrink-0" />
                        <span className="truncate">{tier.vehicleName || 'Entry Effect'}</span>
                      </div>
                    )}
                    {tier.themeEnabled && (
                      <div className="rounded-xl bg-white/10 border border-white/10 p-2 flex items-center gap-1.5">
                        <Palette className="w-4 h-4 text-fuchsia-300 shrink-0" />
                        <span className="truncate">{tier.roomThemeName || 'Profile Theme'}</span>
                      </div>
                    )}
                    {tier.chatBubbleEnabled && (
                      <div className="rounded-xl bg-white/10 border border-white/10 p-2 flex items-center gap-1.5">
                        <MessageSquare className="w-4 h-4 text-cyan-300 shrink-0" />
                        <span className="truncate">{tier.chatBubbleName || 'Chat Bubble'}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Live Top 20 Leaderboard */}
          <div className="rounded-3xl bg-white border border-blue-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-blue-100 flex items-center justify-between bg-gradient-to-r from-blue-50 to-indigo-50">
              <div className="font-display font-black text-sm text-slate-900 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" /> Live Weekly Star Leaderboard
              </div>
              <span className="text-[11px] font-bold text-slate-500">Top 20 Gift Senders</span>
            </div>

            {!data || data.leaderboard.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No weekly gifts sent yet. Send a gift in any Voice Room to take Rank #1!
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.leaderboard.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onSelectUser(entry.id)}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-blue-50/60 text-left transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-xl font-display font-black text-xs flex items-center justify-center shrink-0 ${
                          entry.rank === 1
                            ? 'bg-amber-400 text-slate-950'
                            : entry.rank === 2
                            ? 'bg-slate-300 text-slate-900'
                            : entry.rank === 3
                            ? 'bg-orange-400 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {entry.rank}
                      </div>

                      <VideoVipFrame
                        src={entry.avatar_url}
                        name={entry.username}
                        svipLevel={entry.svip_level}
                        vipLevel={entry.vip_level}
                        equippedFrame={entry.equipped_frame}
                        selectedFrameId={entry.selected_frame_id}
                        frameEquipped={entry.frame_equipped === 1}
                        size="sm"
                        showBadge={false}
                      />

                      <div className="min-w-0">
                        <div className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                          {entry.username}
                        </div>
                        <div className="text-[10px] text-slate-500 font-semibold">
                          ID: {entry.unique_uid} · Lv.{entry.user_level}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-display font-black text-xs sm:text-sm text-amber-600 flex items-center justify-end gap-1">
                        <Flame className="w-3.5 h-3.5 text-orange-500" />
                        {Number(entry.weekly_sent || 0).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-slate-400 font-bold">Coins Sent</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Past Payouts */}
          {data?.pastPayouts && data.pastPayouts.length > 0 && (
            <div className="rounded-3xl bg-white border border-blue-200 shadow-sm p-4 space-y-2.5">
              <div className="font-display font-black text-sm text-slate-900">
                Recent Weekly Star Winners
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {data.pastPayouts.slice(0, 9).map((p, idx) => (
                  <div
                    key={`${p.week_key}-${p.user_id}-${idx}`}
                    className="rounded-2xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <UserAvatar src={p.avatar_url} name={p.username} className="w-7 h-7 rounded-full object-cover" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          #{p.rank} {p.username}
                        </div>
                        <div className="text-[10px] text-slate-500">{p.week_key}</div>
                      </div>
                    </div>
                    <div className="font-extrabold text-amber-600 shrink-0">
                      {formatCoinsCompact(p.coins_awarded)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
