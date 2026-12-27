import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Gift,
  Coins,
  Sparkles,
  Clock,
  CheckCircle2,
  ShieldCheck,
  Wallet,
  Crown,
  MessageSquare,
  Palette,
  Star,
} from 'lucide-react';
import { api } from '../services/api';
import {
  RechargeEventConfig,
  RechargeEventTier,
  RewardDeliveryRecord,
  UserProfile,
} from '../types';
import { CoverImage } from './MediaFallback';

interface RechargeEventPageProps {
  user: UserProfile;
  onUpdateUser: (user: UserProfile) => void;
  onBack: () => void;
  onGoToWallet: () => void;
}

function formatCoinsCompact(n: number): string {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return v.toLocaleString();
}

function getCountdownText(endDateStr?: string): string {
  const target = endDateStr ? Date.parse(endDateStr) : NaN;
  const fallback = Date.now() + 5 * 86_400_000;
  const endMs = Number.isFinite(target) ? target : fallback;
  const diff = Math.max(0, endMs - Date.now());
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1_000);
  return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export const RechargeEventPage: React.FC<RechargeEventPageProps> = ({
  user,
  onUpdateUser,
  onBack,
  onGoToWallet,
}) => {
  const [eventCfg, setEventCfg] = useState<RechargeEventConfig | null>(null);
  const [rechargedTotal, setRechargedTotal] = useState(0);
  const [tiers, setTiers] = useState<RechargeEventTier[]>([]);
  const [history, setHistory] = useState<RewardDeliveryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingKey, setClaimingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [evRes, histRes] = await Promise.all([
        api.getRechargeEvent(),
        api.getRewardHistory().catch(() => ({ deliveries: [] })),
      ]);
      setEventCfg(evRes.event || null);
      setRechargedTotal(Number(evRes.rechargedTotal || 0));
      setTiers(evRes.tiers || []);
      setHistory(
        (histRes.deliveries || []).filter((d) => d.sourceType === 'recharge_event')
      );
      if (evRes.newlyDelivered && evRes.newlyDelivered.length > 0) {
        setNotice(`Delivered rewards for tier(s): ${evRes.newlyDelivered.join(', ')}`);
        api.me().then((me) => onUpdateUser(me.user)).catch(() => undefined);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Recharge Event');
    } finally {
      setLoading(false);
    }
  }, [onUpdateUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleClaimTier = async (tierKey: string) => {
    setError('');
    setNotice('');
    setClaimingKey(tierKey);
    try {
      const res = await api.claimRechargeEvent(tierKey);
      onUpdateUser(res.user);
      setNotice('Recharge milestone rewards delivered permanently to your account!');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim reward');
    } finally {
      setClaimingKey(null);
    }
  };

  void tick;
  const enabledTiers = tiers.filter((t) => t.enabled !== false);
  const maxTierCoins = Math.max(500_000_000, ...enabledTiers.map((t) => t.coinsRequired));
  const nextMilestone = enabledTiers.find((t) => rechargedTotal < t.coinsRequired) || null;
  const overallPct = Math.min(100, Math.round((rechargedTotal / Math.max(1, maxTierCoins)) * 100));
  const hasActivePrivilege = Number(user.customGiftPrivilegeUntil || 0) > Date.now();

  return (
    <div className="space-y-4 pb-10">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-blue-200 text-slate-800 text-xs font-extrabold hover:bg-blue-50 shadow-sm transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex items-center gap-2">
          <div className="px-3 py-1.5 rounded-xl bg-slate-900 text-amber-300 text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm">
            <Clock className="w-3.5 h-3.5" />
            {getCountdownText(eventCfg?.endDate)}
          </div>
          <button
            type="button"
            onClick={onGoToWallet}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-extrabold shadow-md shadow-blue-600/25 hover:brightness-110 transition"
          >
            <Wallet className="w-3.5 h-3.5" /> Recharge Now
          </button>
        </div>
      </div>

      {/* Hero Banner */}
      <div className="rounded-3xl overflow-hidden border border-blue-300/60 shadow-xl bg-gradient-to-br from-[#071847] via-[#0d2875] to-[#1e1053] text-white">
        <div className="relative aspect-[16/6] w-full overflow-hidden bg-slate-950">
          <CoverImage
            src={eventCfg?.bannerUrl || '/src/assets/images/recharge_event_banner_1796723881128.jpg'}
            alt={eventCfg?.title || 'RECHARGE EVENT'}
            title={eventCfg?.title || 'RECHARGE EVENT'}
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#071847] via-transparent to-transparent" />
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> Verified Payments Only · Cumulative Unlock
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight mt-0.5">
                {eventCfg?.title || 'RECHARGE EVENT'}
              </h1>
              <p className="text-xs sm:text-sm text-blue-100/85 mt-1 max-w-2xl">
                {eventCfg?.description ||
                  'All rewards are cumulative and unlocked automatically once your verified recharges reach each tier.'}
              </p>
            </div>

            <div className="rounded-2xl bg-black/35 border border-amber-400/35 px-4 py-2.5 text-right">
              <div className="text-[10px] uppercase tracking-wider text-blue-200/80 font-bold">
                Your Verified Recharges
              </div>
              <div className="font-display text-xl sm:text-2xl font-black text-amber-300">
                {rechargedTotal.toLocaleString()} Coins
              </div>
              {hasActivePrivilege && (
                <div className="text-[10px] font-bold text-emerald-300 mt-0.5">
                  30-Day Custom Gift Privilege Active
                </div>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="rounded-2xl bg-black/30 border border-white/15 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span className="text-blue-100">
                {nextMilestone
                  ? `Next Milestone: ${nextMilestone.title} (${(
                      nextMilestone.coinsRequired - rechargedTotal
                    ).toLocaleString()} coins remaining)`
                  : 'All 500M Master Milestones Unlocked!'}
              </span>
              <span className="text-amber-300">{overallPct}% of 500M</span>
            </div>
            <div className="h-3 rounded-full bg-slate-950/90 border border-blue-400/30 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-yellow-500 transition-all duration-500"
                style={{ width: `${overallPct}%` }}
              />
            </div>
            <div className="grid grid-cols-5 gap-1 pt-1 text-center text-[10px] font-extrabold text-blue-100/85">
              {enabledTiers.map((t) => (
                <div key={t.key} className={rechargedTotal >= t.coinsRequired ? 'text-amber-300' : ''}>
                  {formatCoinsCompact(t.coinsRequired)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-3 text-xs font-bold text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-300 px-4 py-3 text-xs font-bold text-rose-800">
          {error}
        </div>
      )}

      {/* Milestones List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 rounded-3xl bg-blue-100 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {enabledTiers.map((tier, idx) => {
            const unlocked = Boolean(tier.unlocked || rechargedTotal >= tier.coinsRequired);
            const claimed = Boolean(tier.claimed);
            const tierPct = Math.min(
              100,
              Math.round((rechargedTotal / Math.max(1, tier.coinsRequired)) * 100)
            );
            return (
              <div
                key={tier.key}
                className={`rounded-3xl border p-4 shadow-md transition relative overflow-hidden ${
                  claimed
                    ? 'bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 border-emerald-400/50 text-white'
                    : unlocked
                    ? 'bg-gradient-to-br from-amber-950 via-slate-900 to-indigo-950 border-amber-400/60 text-white'
                    : 'bg-white border-blue-200 text-slate-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider opacity-75">
                      Tier {idx + 1} · Cumulative Target
                    </div>
                    <h2 className="font-display text-xl font-black flex items-center gap-2">
                      {tier.title}
                      {claimed && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
                    </h2>
                  </div>
                  <div
                    className={`px-3 py-1 rounded-xl text-xs font-extrabold ${
                      claimed
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : unlocked
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}
                  >
                    {claimed ? 'Delivered' : unlocked ? 'Ready to Claim' : `${tierPct}%`}
                  </div>
                </div>

                {/* Reward Items */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
                  {tier.frameEnabled && (
                    <div
                      className={`rounded-2xl px-3 py-2 flex items-center gap-2 border text-xs font-bold ${
                        unlocked
                          ? 'bg-white/10 border-white/15 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="truncate">{tier.frameName || 'Exclusive Profile Frame'}</span>
                    </div>
                  )}
                  {tier.entryEnabled && (
                    <div
                      className={`rounded-2xl px-3 py-2 flex items-center gap-2 border text-xs font-bold ${
                        unlocked
                          ? 'bg-white/10 border-white/15 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
                      <span className="truncate">{tier.entryName || 'Entry Effect'}</span>
                    </div>
                  )}
                  {tier.themeEnabled && (
                    <div
                      className={`rounded-2xl px-3 py-2 flex items-center gap-2 border text-xs font-bold ${
                        unlocked
                          ? 'bg-white/10 border-white/15 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <Palette className="w-4 h-4 text-fuchsia-400 shrink-0" />
                      <span className="truncate">{tier.themeName || 'Profile Theme'}</span>
                    </div>
                  )}
                  {tier.chatBubbleEnabled && (
                    <div
                      className={`rounded-2xl px-3 py-2 flex items-center gap-2 border text-xs font-bold ${
                        unlocked
                          ? 'bg-white/10 border-white/15 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span className="truncate">{tier.chatBubbleName || 'Premium Chat Bubble'}</span>
                    </div>
                  )}
                  {Number(tier.rewardCoins || 0) > 0 && (
                    <div
                      className={`rounded-2xl px-3 py-2 flex items-center gap-2 border text-xs font-bold ${
                        unlocked
                          ? 'bg-white/10 border-white/15 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>+{Number(tier.rewardCoins).toLocaleString()} Bonus Coins</span>
                    </div>
                  )}
                  {tier.customGiftPrivilegeEnabled && (
                    <div
                      className={`rounded-2xl px-3 py-2 flex items-center gap-2 border text-xs font-bold sm:col-span-2 ${
                        unlocked
                          ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <Star className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>
                        Custom Gift Upload Privilege ({tier.customGiftPrivilegeDays || 30} Days Free Creation)
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-current/10">
                  <div className="text-[11px] font-semibold opacity-80">
                    Target: {tier.coinsRequired.toLocaleString()} Verified Coins
                  </div>
                  {claimed ? (
                    <span className="text-xs font-extrabold text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> Permanent Unlock Active
                    </span>
                  ) : unlocked ? (
                    <button
                      type="button"
                      disabled={claimingKey === tier.key}
                      onClick={() => handleClaimTier(tier.key)}
                      className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 text-xs font-black shadow hover:brightness-110 disabled:opacity-50"
                    >
                      {claimingKey === tier.key ? 'Delivering...' : 'Claim Rewards'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onGoToWallet}
                      className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-extrabold hover:bg-blue-700 transition"
                    >
                      Recharge
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reward Delivery Log */}
      {history.length > 0 && (
        <div className="rounded-3xl bg-white border border-blue-200 p-4 shadow-sm space-y-2.5">
          <div className="font-display font-black text-sm text-slate-900 flex items-center gap-2">
            <Gift className="w-4 h-4 text-blue-600" /> Your Delivered Recharge Rewards
          </div>
          <div className="divide-y divide-slate-100">
            {history.slice(0, 12).map((item) => (
              <div key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900">{item.rewardName}</div>
                  <div className="text-[11px] text-slate-500">
                    {item.sourceRef} · {item.rewardType}
                  </div>
                </div>
                <div className="text-right">
                  {item.rewardAmount > 0 && (
                    <div className="font-extrabold text-amber-600">
                      +{item.rewardAmount.toLocaleString()} Coins
                    </div>
                  )}
                  <div className="text-[10px] text-emerald-600 font-bold uppercase">{item.status}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
