import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Clock,
  Coins,
  Crown,
  Gift,
  Snowflake,
  Sparkles,
  Trophy,
  CheckCircle2,
} from 'lucide-react';
import { UserProfile } from '../types';
import { api } from '../services/api';
import { UserAvatar } from './MediaFallback';
import { VideoVipFrame } from './VideoVipFrame';

interface ChristmasEventPageProps {
  user: UserProfile | null;
  onUpdateUser: (u: UserProfile) => void;
  onBack: () => void;
  onSelectUser?: (userId: string) => void;
}

type ChristmasEventPayload = Awaited<ReturnType<typeof api.getChristmasEvent>>;

function formatCoinsCompact(n: number): string {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return v.toLocaleString();
}

function getCountdownParts(endsAtMs: number): { d: number; h: number; m: number; s: number } {
  const diff = Math.max(0, endsAtMs - Date.now());
  return {
    d: Math.floor(diff / 86_400_000),
    h: Math.floor((diff % 86_400_000) / 3_600_000),
    m: Math.floor((diff % 3_600_000) / 60_000),
    s: Math.floor((diff % 60_000) / 1_000),
  };
}

export const ChristmasEventPage: React.FC<ChristmasEventPageProps> = ({
  user,
  onBack,
  onSelectUser,
}) => {
  const [data, setData] = useState<ChristmasEventPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [applyingTheme, setApplyingTheme] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const loadEvent = useCallback(async () => {
    try {
      const res = await api.getChristmasEvent();
      setData(res);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvent();
  }, [user?.id, loadEvent]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handleApplyTheme = async () => {
    if (!user) {
      showToast('Please sign in first.');
      return;
    }
    setApplyingTheme(true);
    try {
      const res = await api.applyChristmasTheme();
      showToast(res.message);
      await loadEvent();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to apply theme');
    } finally {
      setApplyingTheme(false);
    }
  };

  const endsAt = data?.weekEndsAt || Date.now() + 7 * 86_400_000;
  const cd = getCountdownParts(endsAt);
  const themePreviewUrl = data?.event.themePreviewUrl || '/assets/themes/christmas_royal_theme.webp?v=1';

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#2b050b] via-[#19040a] to-[#0a0206] text-white pb-24">
      {/* Top Sticky Header with Live 7-Day Countdown */}
      <div className="sticky top-0 z-30 flex items-center justify-between gap-2 px-4 py-3 bg-[#24040a]/95 backdrop-blur-md border-b border-amber-400/25">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold transition shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="flex items-center gap-1.5 text-amber-300 font-display font-extrabold text-xs sm:text-base tracking-wide truncate">
          <Snowflake className="w-4 h-4 text-amber-300 animate-spin shrink-0" style={{ animationDuration: '9s' }} />
          <span className="truncate">CHRISTMAS MUBARAK EVENT</span>
        </div>

        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-black/55 border border-amber-400/40 text-amber-300 font-mono text-[11px] sm:text-xs font-bold shrink-0">
          <Clock className="w-3.5 h-3.5 text-amber-400" />
          <span>
            {cd.d}d {String(cd.h).padStart(2, '0')}h {String(cd.m).padStart(2, '0')}m {String(cd.s).padStart(2, '0')}s
          </span>
        </div>
      </div>

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-red-700 via-amber-600 to-red-700 border border-amber-300/60 shadow-2xl text-white text-xs sm:text-sm font-bold max-w-[90vw] text-center">
          {toast}
        </div>
      )}

      <div className="max-w-4xl mx-auto px-4 pt-4 space-y-5">
        {/* Hero Banner Card — Uniform 16:6 Banner Ratio */}
        <div className="relative rounded-3xl overflow-hidden border border-amber-400/40 shadow-2xl shadow-red-950/60 bg-[#2b050b]">
          <img
            src={data?.event.bannerUrl || '/assets/banners/christmas_event_banner.jpg?v=2'}
            alt="Christmas Mubarak Event"
            className="w-full aspect-[16/6] object-cover object-center block"
          />
        </div>

        {/* 7-Day Event Countdown & Automatic Sunday 12:00 AM Reward Notice */}
        <div className="rounded-3xl bg-gradient-to-r from-[#4b0914] via-[#2c0610] to-[#4b0914] border border-amber-400/35 p-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-300">
                <Clock className="w-3.5 h-3.5" /> 7-Day Weekly Event · {data?.weekKey || 'Active Week'}
              </div>
              <p className="text-xs sm:text-sm text-amber-100/90 mt-1 font-semibold">
                Rewards are automatically credited to winning User IDs every <span className="text-amber-300 font-extrabold">Sunday at 12:00 AM</span>.
              </p>
            </div>
            <div className="grid grid-cols-4 gap-1.5 shrink-0">
              {[
                { label: 'DAYS', val: String(cd.d).padStart(2, '0') },
                { label: 'HRS', val: String(cd.h).padStart(2, '0') },
                { label: 'MIN', val: String(cd.m).padStart(2, '0') },
                { label: 'SEC', val: String(cd.s).padStart(2, '0') },
              ].map((b) => (
                <div
                  key={b.label}
                  className="rounded-xl bg-black/50 border border-amber-400/35 px-2.5 py-1.5 text-center min-w-[50px]"
                >
                  <div className="font-mono text-base sm:text-lg font-black text-amber-300 leading-none">
                    {b.val}
                  </div>
                  <div className="text-[9px] font-bold text-amber-200/70 mt-0.5">{b.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Your Current Score */}
          <div className="mt-3 pt-3 border-t border-amber-400/20 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-black/35 border border-amber-400/20 p-3">
              <div className="text-[11px] text-amber-200/75 font-semibold">Your Christmas Event Score</div>
              <div className="text-lg font-black text-amber-300 tabular-nums mt-0.5 flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-400" />
                {Number(data?.myChristmasCoins || 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-black/35 border border-amber-400/20 p-3">
              <div className="text-[11px] text-amber-200/75 font-semibold">Current Rank</div>
              <div className="text-lg font-black text-emerald-300 mt-0.5">
                {data?.myRank ? `Rank #${data.myRank}` : 'Send Event Gifts to Rank'}
              </div>
            </div>
          </div>
        </div>

        {/* Event Counting Gifts (10M Santa Video + 3M Christmas Gift Box) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Gift className="w-5 h-5 text-amber-400" />
              Christmas Event Gifts (Counted in Event)
            </h2>
            <span className="text-[11px] font-bold text-amber-300/90">Top of Room Gift Box</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(data?.featuredGifts || [
              {
                id: 'g_christmas_santa_video',
                name: 'Christmas Mubarak Santa',
                price: 10000000,
                type: 'video' as const,
                icon: '/assets/gifts/christmas_santa_thumb.webp?v=1',
                videoUrl: '/assets/gifts/christmas_santa_video.mp4?v=1',
                tag: '10M EVENT VIDEO GIFT',
              },
              {
                id: 'g_christmas_royal_box',
                name: 'Christmas Gift Box',
                price: 3000000,
                type: 'photo' as const,
                icon: '/assets/gifts/christmas_gift_box.webp?v=1',
                videoUrl: '',
                tag: '3M EVENT GIFT BOX',
              },
            ]).map((g) => (
              <div
                key={g.id}
                className="rounded-2xl bg-gradient-to-br from-[#470a15] via-[#2b060e] to-[#170308] border border-amber-400/40 p-3.5 flex items-center gap-3.5 shadow-lg"
              >
                <div className="w-20 h-20 rounded-2xl bg-black/35 border border-amber-300/30 flex items-center justify-center p-1.5 shrink-0">
                  <img
                    src={g.icon}
                    alt={g.name}
                    className="w-full h-full object-contain drop-shadow-[0_4px_12px_rgba(251,191,36,0.4)]"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-red-600/80 border border-amber-300/50 text-[9px] font-black text-amber-100 uppercase">
                    {g.tag}
                  </span>
                  <div className="font-display font-extrabold text-base text-white mt-1 truncate">
                    {g.name}
                  </div>
                  <div className="text-sm font-black text-amber-300 flex items-center gap-1 mt-0.5">
                    <Coins className="w-4 h-4 text-amber-400" />
                    {formatCoinsCompact(g.price)} Coins
                  </div>
                  <div className="text-[11px] text-amber-100/70 mt-0.5">
                    {g.type === 'video' ? 'Transparent Full-Screen Video Effect' : 'Festive Firework Gift Effect'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top 1 - Top 3 Automatic Sunday 12:00 AM Rewards (with New Christmas Frames + Animated Theme) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-display text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-400" />
              Top 1 – Top 3 Auto Rewards
            </h2>
            <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Auto-Credited Sunday 12:00 AM
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(data?.rankRewards || []).map((r) => (
              <div
                key={r.rank}
                className="rounded-3xl bg-gradient-to-b from-[#450914] via-[#26050d] to-[#130308] border border-amber-400/40 p-4 flex flex-col justify-between space-y-3 shadow-xl"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-400 text-red-950 font-black text-[11px]">
                    {r.badge}
                  </span>
                  <span className="text-xs font-extrabold text-amber-300">
                    {formatCoinsCompact(r.coins)} Coins
                  </span>
                </div>

                <div className="flex items-center justify-center py-2">
                  <div className="w-24 h-24 relative flex items-center justify-center">
                    <img
                      src={r.frameUrl}
                      alt={r.frameName}
                      className="w-full h-full object-contain"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 text-center">
                  <div className="font-display font-extrabold text-sm text-white">{r.title}</div>
                  <div className="text-[11px] text-amber-200 font-semibold">{r.frameName}</div>
                  <div className="text-[11px] text-rose-200/90 flex items-center justify-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    Christmas Royal Theme ({r.themeDays}D)
                  </div>
                  <div className="pt-1 text-[10px] font-bold text-emerald-300/90">
                    Auto-added to ID · Sunday 12:00 AM
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Animated Christmas Royal Palace Room Theme Preview */}
        <div className="rounded-3xl bg-gradient-to-br from-[#3c0811]/95 via-[#24060d]/95 to-[#140308]/95 border border-amber-400/30 p-4 sm:p-5 shadow-xl">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative w-36 sm:w-40 aspect-[9/16] rounded-2xl overflow-hidden border-2 border-amber-400/70 shrink-0 shadow-[0_0_24px_rgba(251,191,36,0.3)]">
              <img
                src={themePreviewUrl}
                alt="Christmas Royal Palace Animated Room Theme"
                className="w-full h-full object-cover block"
              />
              <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-red-600/90 border border-amber-300/70 text-[9px] font-black text-amber-100">
                ANIMATED
              </div>
            </div>
            <div className="space-y-2 text-center sm:text-left flex-1">
              <div className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                Exclusive Event Room Theme
              </div>
              <h3 className="font-display text-xl font-black text-white">
                Christmas Royal Palace
              </h3>
              <p className="text-xs sm:text-sm text-amber-100/80 leading-relaxed">
                Top 1–3 Christmas Event winners automatically receive this animated royal winter palace room theme and exclusive Christmas frames directly in their account at Sunday 12:00 AM!
              </p>
              {data?.ownsChristmasTheme && (
                <button
                  type="button"
                  disabled={applyingTheme}
                  onClick={handleApplyTheme}
                  className="mt-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-red-950 font-extrabold text-xs shadow-lg hover:brightness-105 transition disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  <Crown className="w-4 h-4" />
                  {applyingTheme ? 'Applying...' : 'Apply Christmas Theme to My Room'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live Top 20 Christmas Event Leaderboard */}
        <div className="rounded-3xl bg-[#1a050b]/95 border border-amber-400/30 overflow-hidden shadow-xl">
          <div className="px-4 py-3 border-b border-amber-400/20 flex items-center justify-between bg-gradient-to-r from-[#3a0812] to-[#23050c]">
            <div className="font-display font-black text-sm text-amber-300 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" /> Live Christmas Event Leaderboard
            </div>
            <span className="text-[11px] font-bold text-amber-100/75">Top 20 Senders</span>
          </div>

          {loading ? (
            <div className="p-6 space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : !data || data.leaderboard.length === 0 ? (
            <div className="p-8 text-center text-xs text-amber-100/75">
              Send the <span className="text-amber-300 font-bold">Christmas Mubarak Santa (10M)</span> or{' '}
              <span className="text-amber-300 font-bold">Christmas Gift Box (3M)</span> in any Voice Room to take Rank #1!
            </div>
          ) : (
            <div className="divide-y divide-amber-400/10">
              {data.leaderboard.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectUser?.(entry.id)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg font-display font-black text-xs flex items-center justify-center shrink-0 ${
                        entry.rank === 1
                          ? 'bg-amber-400 text-red-950'
                          : entry.rank === 2
                          ? 'bg-slate-200 text-slate-900'
                          : entry.rank === 3
                          ? 'bg-amber-700 text-white'
                          : 'bg-white/10 text-amber-200'
                      }`}
                    >
                      {entry.rank}
                    </div>
                    <VideoVipFrame
                      svipLevel={entry.svip_level}
                      frameId={entry.equipped_frame}
                      frameEquipped={entry.frame_equipped === 1}
                      size="sm"
                    >
                      <UserAvatar
                        src={entry.avatar_url}
                        name={entry.username}
                        className="w-full h-full rounded-full object-cover"
                      />
                    </VideoVipFrame>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white truncate">{entry.username}</div>
                      <div className="text-[10px] text-amber-200/70">ID: {entry.unique_uid}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display font-black text-sm text-amber-300 tabular-nums">
                      {formatCoinsCompact(entry.christmas_coins)}
                    </div>
                    <div className="text-[10px] text-amber-100/65">
                      {entry.christmas_gift_count} Gift{entry.christmas_gift_count === 1 ? '' : 's'}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
