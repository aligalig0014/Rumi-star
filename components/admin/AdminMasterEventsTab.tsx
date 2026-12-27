import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Crown,
  Eye,
  Flame,
  History,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import {
  AddmanPermissions,
  AppAssetItem,
  DailyCheckinConfig,
  RechargeEventConfig,
  RechargeEventTier,
  RewardDeliveryRecord,
  WeeklyStarConfig,
  WeeklyStarTierConfig,
} from '../../types';

interface PanelCallbacks {
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

// ---------------- 1. RECHARGE EVENT ADMIN PANEL ----------------
export const AdminRechargeEventPanel: React.FC<PanelCallbacks> = ({ onFlash, onError }) => {
  const [config, setConfig] = useState<RechargeEventConfig | null>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [assets, setAssets] = useState<AppAssetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [evRes, assetsRes] = await Promise.all([
        api.adminGetRechargeEvent(),
        api.adminGetAssets().catch(() => ({ assets: [] })),
      ]);
      setConfig(evRes.draft || evRes.published);
      setHasDraft(Boolean(evRes.draft));
      setAssets(assetsRes.assets || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load Recharge Event settings');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateTier = (key: string, patch: Partial<RechargeEventTier>) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tiers: prev.tiers.map((t) => (t.key === key ? { ...t, ...patch } : t)),
      };
    });
  };

  const handleSave = async (mode: 'draft' | 'publish') => {
    if (!config) return;
    setSavingMode(mode);
    try {
      const res = await api.adminSaveRechargeEvent(config, mode);
      setConfig(res.draft || res.published);
      setHasDraft(Boolean(res.draft));
      onFlash(mode === 'draft' ? 'Recharge Event saved as Draft.' : 'Recharge Event published live!');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save Recharge Event');
    } finally {
      setSavingMode(null);
    }
  };

  if (!config) {
    return (
      <div className="p-6 rounded-3xl bg-[#170930] border border-white/10 text-center text-xs text-slate-300">
        {loading ? 'Loading Recharge Event...' : 'No configuration loaded.'}
      </div>
    );
  }

  const frames = assets.filter((a) => a.category === 'profile_frame');
  const entries = assets.filter((a) => a.category === 'entry_effect');
  const themes = assets.filter((a) => a.category === 'profile_theme');
  const bubbles = assets.filter((a) => a.category === 'chat_bubble');
  const banners = assets.filter((a) => a.category === 'event_banner');

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-3xl bg-gradient-to-br from-[#1f134b] via-[#150c35] to-[#0b071e] border border-sky-400/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-black text-sky-200 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-300" /> RECHARGE EVENT MANAGER (40M–500M)
            </h2>
            <p className="text-[11px] text-slate-300">
              Configure verified coin milestones, cumulative reward coins, frames, entries, themes, bubbles &amp; 500M custom gift privilege.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {hasDraft && (
              <span className="px-2 py-1 rounded-full bg-amber-400/20 border border-amber-300/45 text-[10px] font-black text-amber-200">
                Draft Pending
              </span>
            )}
            <button
              type="button"
              onClick={() => setConfig((prev) => (prev ? { ...prev, enabled: !prev.enabled } : prev))}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black border ${
                config.enabled
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                  : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
              }`}
            >
              {config.enabled ? 'Event Enabled' : 'Disabled'}
            </button>
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => (prev ? { ...prev, autoDeliver: !prev.autoDeliver } : prev))
              }
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black border ${
                config.autoDeliver
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                  : 'bg-white/10 text-slate-300 border-white/15'
              }`}
            >
              {config.autoDeliver ? 'Auto Deliver: ON' : 'Auto Deliver: OFF'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">Title</label>
            <input
              type="text"
              value={config.title}
              onChange={(e) => setConfig((prev) => (prev ? { ...prev, title: e.target.value } : prev))}
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">Subtitle</label>
            <input
              type="text"
              value={config.subtitle}
              onChange={(e) => setConfig((prev) => (prev ? { ...prev, subtitle: e.target.value } : prev))}
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-bold text-slate-300 mb-1">Description</label>
            <input
              type="text"
              value={config.description}
              onChange={(e) =>
                setConfig((prev) => (prev ? { ...prev, description: e.target.value } : prev))
              }
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">Start Date</label>
            <input
              type="date"
              value={config.startDate}
              onChange={(e) =>
                setConfig((prev) => (prev ? { ...prev, startDate: e.target.value } : prev))
              }
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">End Date</label>
            <input
              type="date"
              value={config.endDate}
              onChange={(e) =>
                setConfig((prev) => (prev ? { ...prev, endDate: e.target.value } : prev))
              }
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={config.bannerUrl}
              onChange={(e) =>
                setConfig((prev) => (prev ? { ...prev, bannerUrl: e.target.value } : prev))
              }
              placeholder="Banner URL"
              className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-slate-200"
            />
            {banners.length > 0 && (
              <select
                aria-label="Pick Event Banner"
                value=""
                onChange={(e) => {
                  if (e.target.value) setConfig((prev) => (prev ? { ...prev, bannerUrl: e.target.value } : prev));
                }}
                className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-amber-200"
              >
                <option value="">Pick Banner Asset...</option>
                {banners.map((b) => (
                  <option key={b.id} value={b.url}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => void handleSave('draft')}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-extrabold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" /> Preview
          </button>
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => void handleSave('publish')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-400 to-amber-400 text-black text-xs font-black flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            {savingMode === 'publish' ? 'Publishing...' : 'Publish Live'}
          </button>
        </div>
      </div>

      {/* Tiers List */}
      <div className="space-y-3">
        {config.tiers.map((tier) => (
          <div
            key={tier.key}
            className={`p-3.5 rounded-3xl border space-y-2.5 ${
              tier.enabled !== false
                ? 'bg-[#170930] border-sky-400/30'
                : 'bg-[#120724] border-rose-500/30 opacity-75'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-display text-xs font-black text-amber-300">
                {tier.title} · {(tier.coinsRequired / 1_000_000).toFixed(0)}M Target
              </div>
              <button
                type="button"
                onClick={() => updateTier(tier.key, { enabled: tier.enabled === false })}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-black ${
                  tier.enabled !== false
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {tier.enabled !== false ? 'Tier Active' : 'Disabled'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-0.5">Tier Name</label>
                <input
                  type="text"
                  value={tier.title}
                  onChange={(e) => updateTier(tier.key, { title: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-0.5">Required Coins</label>
                <input
                  type="number"
                  min={100000}
                  step={1000000}
                  value={tier.coinsRequired}
                  onChange={(e) =>
                    updateTier(tier.key, { coinsRequired: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-cyan-200 font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-0.5">Reward Coins</label>
                <input
                  type="number"
                  min={0}
                  step={500000}
                  value={tier.rewardCoins}
                  onChange={(e) =>
                    updateTier(tier.key, { rewardCoins: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-amber-300 font-bold tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              {/* Profile Frame */}
              <div className="p-2 rounded-xl bg-black/35 border border-white/10 space-y-1">
                <label className="flex items-center gap-1.5 text-slate-200 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(tier.frameEnabled)}
                    onChange={(e) => updateTier(tier.key, { frameEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Profile Frame
                </label>
                <select
                  aria-label="Frame Asset"
                  value={tier.frameAssetId || ''}
                  onChange={(e) => {
                    const asset = frames.find((a) => a.id === e.target.value);
                    updateTier(tier.key, { frameAssetId: e.target.value, frameName: asset?.name || '' });
                  }}
                  className="w-full px-2 py-1 rounded-lg bg-[#120626] border border-white/10 text-[10px] text-white"
                >
                  <option value="">None</option>
                  {frames.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Entry Effect */}
              <div className="p-2 rounded-xl bg-black/35 border border-white/10 space-y-1">
                <label className="flex items-center gap-1.5 text-slate-200 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(tier.entryEnabled)}
                    onChange={(e) => updateTier(tier.key, { entryEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Entry Effect
                </label>
                <select
                  aria-label="Entry Asset"
                  value={tier.entryAssetId || ''}
                  onChange={(e) => {
                    const asset = entries.find((a) => a.id === e.target.value);
                    updateTier(tier.key, { entryAssetId: e.target.value, entryName: asset?.name || '' });
                  }}
                  className="w-full px-2 py-1 rounded-lg bg-[#120626] border border-white/10 text-[10px] text-white"
                >
                  <option value="">None</option>
                  {entries.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Profile Theme */}
              <div className="p-2 rounded-xl bg-black/35 border border-white/10 space-y-1">
                <label className="flex items-center gap-1.5 text-slate-200 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(tier.themeEnabled)}
                    onChange={(e) => updateTier(tier.key, { themeEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Profile Theme
                </label>
                <select
                  aria-label="Theme Asset"
                  value={tier.themeAssetId || ''}
                  onChange={(e) => {
                    const asset = themes.find((a) => a.id === e.target.value);
                    updateTier(tier.key, { themeAssetId: e.target.value, themeName: asset?.name || '' });
                  }}
                  className="w-full px-2 py-1 rounded-lg bg-[#120626] border border-white/10 text-[10px] text-white"
                >
                  <option value="">None</option>
                  {themes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Chat Bubble */}
              <div className="p-2 rounded-xl bg-black/35 border border-white/10 space-y-1">
                <label className="flex items-center gap-1.5 text-slate-200 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(tier.chatBubbleEnabled)}
                    onChange={(e) => updateTier(tier.key, { chatBubbleEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Chat Bubble
                </label>
                <select
                  aria-label="Bubble Asset"
                  value={tier.chatBubbleAssetId || ''}
                  onChange={(e) => {
                    const asset = bubbles.find((a) => a.id === e.target.value);
                    updateTier(tier.key, {
                      chatBubbleAssetId: e.target.value,
                      chatBubbleName: asset?.name || '',
                    });
                  }}
                  className="w-full px-2 py-1 rounded-lg bg-[#120626] border border-white/10 text-[10px] text-white"
                >
                  <option value="">None</option>
                  {bubbles.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1 text-[11px]">
              <label className="flex items-center gap-1.5 font-bold text-emerald-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(tier.customGiftPrivilegeEnabled)}
                  onChange={(e) =>
                    updateTier(tier.key, { customGiftPrivilegeEnabled: e.target.checked })
                  }
                  className="accent-emerald-400"
                />
                Free Custom Gift Creation Privilege
              </label>
              {tier.customGiftPrivilegeEnabled && (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={tier.customGiftPrivilegeDays || 30}
                    onChange={(e) =>
                      updateTier(tier.key, {
                        customGiftPrivilegeDays: Math.max(1, Math.trunc(Number(e.target.value) || 30)),
                      })
                    }
                    className="w-16 px-2 py-1 rounded-lg bg-black/50 border border-white/15 text-xs text-white tabular-nums"
                  />
                  <span className="text-slate-400">days</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {previewOpen && (
        <div className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-3xl bg-[#160a30] border border-sky-400/45 p-5 space-y-3 my-auto">
            <div className="flex items-center justify-between">
              <div className="font-display text-sm font-black text-white">{config.title} (Preview)</div>
              <button type="button" onClick={() => setPreviewOpen(false)} className="p-1.5 rounded-xl bg-white/10 text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            {config.bannerUrl && (
              <img src={config.bannerUrl} alt={config.title} className="w-full h-32 object-cover rounded-2xl" />
            )}
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {config.tiers
                .filter((t) => t.enabled !== false)
                .map((t) => (
                  <div key={t.key} className="p-3 rounded-2xl bg-black/40 border border-white/10 text-xs flex justify-between gap-2">
                    <div>
                      <div className="font-black text-amber-300">{t.title}</div>
                      <div className="text-[10px] text-slate-300">
                        Target: {(t.coinsRequired / 1_000_000).toFixed(0)}M Coins
                        {t.rewardCoins > 0 ? ` · +${t.rewardCoins.toLocaleString()} Coins` : ''}
                      </div>
                    </div>
                    <div className="text-right text-[10px] text-emerald-300">
                      {[
                        t.frameEnabled && (t.frameName || 'Frame'),
                        t.entryEnabled && (t.entryName || 'Entry'),
                        t.themeEnabled && (t.themeName || 'Theme'),
                        t.chatBubbleEnabled && (t.chatBubbleName || 'Bubble'),
                        t.customGiftPrivilegeEnabled && `${t.customGiftPrivilegeDays || 30}d Custom Gift`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewOpen(false);
                void handleSave('publish');
              }}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-sky-400 to-amber-400 text-black font-black text-xs"
            >
              Publish Recharge Event
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------- 2. WEEKLY STAR / TOP SENDER ADMIN PANEL ----------------
export const AdminWeeklyStarPanel: React.FC<PanelCallbacks> = ({ onFlash, onError }) => {
  const [config, setConfig] = useState<WeeklyStarConfig | null>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [assets, setAssets] = useState<AppAssetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | null>(null);
  const [confirmSettle, setConfirmSettle] = useState(false);
  const [settling, setSettling] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, assetsRes] = await Promise.all([
        api.adminGetWeeklyStar(),
        api.adminGetAssets().catch(() => ({ assets: [] })),
      ]);
      setConfig(res.draft || res.published);
      setHasDraft(Boolean(res.draft));
      setAssets(assetsRes.assets || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load Weekly Star settings');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateTier = (rank: 1 | 2 | 3, patch: Partial<WeeklyStarTierConfig>) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tiers: prev.tiers.map((t) => (t.rank === rank ? { ...t, ...patch } : t)),
      };
    });
  };

  const handleSave = async (mode: 'draft' | 'publish') => {
    if (!config) return;
    setSavingMode(mode);
    try {
      const res = await api.adminSaveWeeklyStar(config, mode);
      setConfig(res.draft || res.published);
      setHasDraft(Boolean(res.draft));
      onFlash(mode === 'draft' ? 'Weekly Star saved as Draft.' : 'Weekly Star published live!');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save Weekly Star');
    } finally {
      setSavingMode(null);
    }
  };

  const handleSettle = async () => {
    setSettling(true);
    try {
      const res = await api.adminSettleWeeklyStar();
      setConfirmSettle(false);
      onFlash(`Settled Weekly Star! ${res.settled} top sender winner(s) awarded.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to settle Weekly Star');
    } finally {
      setSettling(false);
    }
  };

  if (!config) {
    return (
      <div className="p-6 rounded-3xl bg-[#170930] border border-white/10 text-center text-xs text-slate-300">
        {loading ? 'Loading Weekly Star...' : 'No configuration loaded.'}
      </div>
    );
  }

  const frames = assets.filter((a) => a.category === 'profile_frame');
  const entries = assets.filter((a) => a.category === 'entry_effect');
  const themes = assets.filter((a) => a.category === 'profile_theme');
  const bubbles = assets.filter((a) => a.category === 'chat_bubble');
  const banners = assets.filter((a) => a.category === 'event_banner');

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-3xl bg-gradient-to-br from-[#2e154c] via-[#1c0c37] to-[#0f0620] border border-amber-400/40 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-black text-amber-300 flex items-center gap-1.5">
              <Crown className="w-4 h-4" /> WEEKLY STAR &amp; TOP SENDER (TOP 1–3)
            </h2>
            <p className="text-[11px] text-slate-300">
              Control Top 1 (20M), Top 2 (10M), Top 3 (5M) coins and exclusive Frames, Entries, Themes &amp; Chat Bubbles.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {hasDraft && (
              <span className="px-2 py-1 rounded-full bg-amber-400/20 border border-amber-300/45 text-[10px] font-black text-amber-200">
                Draft Pending
              </span>
            )}
            <button
              type="button"
              onClick={() => setConfig((prev) => (prev ? { ...prev, enabled: !prev.enabled } : prev))}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black border ${
                config.enabled
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                  : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
              }`}
            >
              {config.enabled ? 'Enabled' : 'Disabled'}
            </button>
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => (prev ? { ...prev, autoSettle: !prev.autoSettle } : prev))
              }
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black border ${
                config.autoSettle
                  ? 'bg-amber-400/20 text-amber-200 border-amber-300/40'
                  : 'bg-white/10 text-slate-300 border-white/15'
              }`}
            >
              {config.autoSettle ? 'Auto Settle: ON' : 'Auto Settle: OFF'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">Title</label>
            <input
              type="text"
              value={config.title}
              onChange={(e) => setConfig((prev) => (prev ? { ...prev, title: e.target.value } : prev))}
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">Subtitle</label>
            <input
              type="text"
              value={config.subtitle}
              onChange={(e) => setConfig((prev) => (prev ? { ...prev, subtitle: e.target.value } : prev))}
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-bold text-slate-300 mb-1">Description</label>
            <input
              type="text"
              value={config.description}
              onChange={(e) =>
                setConfig((prev) => (prev ? { ...prev, description: e.target.value } : prev))
              }
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={config.bannerUrl}
              onChange={(e) =>
                setConfig((prev) => (prev ? { ...prev, bannerUrl: e.target.value } : prev))
              }
              placeholder="Banner URL"
              className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-slate-200"
            />
            {banners.length > 0 && (
              <select
                aria-label="Pick Banner Asset"
                value=""
                onChange={(e) => {
                  if (e.target.value) setConfig((prev) => (prev ? { ...prev, bannerUrl: e.target.value } : prev));
                }}
                className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-amber-200"
              >
                <option value="">Pick Banner Asset...</option>
                {banners.map((b) => (
                  <option key={b.id} value={b.url}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => void handleSave('draft')}
            className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-extrabold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" /> Preview
          </button>
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => void handleSave('publish')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-300 to-orange-500 text-black text-xs font-black flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            {savingMode === 'publish' ? 'Publishing...' : 'Publish Live'}
          </button>
          <button
            type="button"
            onClick={() => setConfirmSettle(true)}
            className="ml-auto px-3.5 py-2 rounded-xl bg-fuchsia-600 text-white text-xs font-black flex items-center gap-1.5"
          >
            <Award className="w-3.5 h-3.5" /> Settle Week Now
          </button>
        </div>
      </div>

      {/* Top 1, Top 2, Top 3 Tiers */}
      <div className="space-y-3">
        {config.tiers.map((tier) => (
          <div
            key={tier.rank}
            className={`p-3.5 rounded-3xl border space-y-2.5 ${
              tier.enabled ? 'bg-[#170930] border-amber-400/35' : 'bg-[#120724] border-rose-500/30 opacity-75'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-display text-xs font-black text-amber-300">
                TOP {tier.rank} · {(tier.coins / 1_000_000).toFixed(1).replace(/\.0$/, '')}M Coins
              </div>
              <button
                type="button"
                onClick={() => updateTier(tier.rank, { enabled: !tier.enabled })}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-black ${
                  tier.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {tier.enabled ? 'Active' : 'Off'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={tier.title}
                onChange={(e) => updateTier(tier.rank, { title: e.target.value })}
                placeholder="Tier Title"
                className="px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
              />
              <input
                type="number"
                min={0}
                step={500000}
                value={tier.coins}
                onChange={(e) =>
                  updateTier(tier.rank, { coins: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
                }
                placeholder="Coin Reward"
                className="px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-amber-300 font-bold tabular-nums"
              />
              <input
                type="text"
                value={tier.description}
                onChange={(e) => updateTier(tier.rank, { description: e.target.value })}
                placeholder="Description"
                className="px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-slate-200"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 rounded-xl bg-black/35 border border-white/10 space-y-1">
                <label className="flex items-center gap-1.5 font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tier.frameEnabled}
                    onChange={(e) => updateTier(tier.rank, { frameEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Frame
                </label>
                <select
                  aria-label={`Top ${tier.rank} Frame`}
                  value={tier.frameAssetId}
                  onChange={(e) => {
                    const a = frames.find((x) => x.id === e.target.value);
                    updateTier(tier.rank, { frameAssetId: e.target.value, frameName: a?.name || '' });
                  }}
                  className="w-full px-2 py-1 rounded-lg bg-[#120626] border border-white/10 text-[10px] text-white"
                >
                  <option value="">None</option>
                  {frames.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-2 rounded-xl bg-black/35 border border-white/10 space-y-1">
                <label className="flex items-center gap-1.5 font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tier.entryEnabled}
                    onChange={(e) => updateTier(tier.rank, { entryEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Entry
                </label>
                <select
                  aria-label={`Top ${tier.rank} Entry`}
                  value={tier.entryAssetId}
                  onChange={(e) => {
                    const a = entries.find((x) => x.id === e.target.value);
                    updateTier(tier.rank, { entryAssetId: e.target.value, entryName: a?.name || '' });
                  }}
                  className="w-full px-2 py-1 rounded-lg bg-[#120626] border border-white/10 text-[10px] text-white"
                >
                  <option value="">None</option>
                  {entries.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-2 rounded-xl bg-black/35 border border-white/10 space-y-1">
                <label className="flex items-center gap-1.5 font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tier.themeEnabled}
                    onChange={(e) => updateTier(tier.rank, { themeEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Theme
                </label>
                <select
                  aria-label={`Top ${tier.rank} Theme`}
                  value={tier.themeAssetId}
                  onChange={(e) => {
                    const a = themes.find((x) => x.id === e.target.value);
                    updateTier(tier.rank, { themeAssetId: e.target.value, themeName: a?.name || '' });
                  }}
                  className="w-full px-2 py-1 rounded-lg bg-[#120626] border border-white/10 text-[10px] text-white"
                >
                  <option value="">None</option>
                  {themes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-2 rounded-xl bg-black/35 border border-white/10 space-y-1">
                <label className="flex items-center gap-1.5 font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tier.chatBubbleEnabled}
                    onChange={(e) => updateTier(tier.rank, { chatBubbleEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Bubble
                </label>
                <select
                  aria-label={`Top ${tier.rank} Bubble`}
                  value={tier.chatBubbleAssetId}
                  onChange={(e) => {
                    const a = bubbles.find((x) => x.id === e.target.value);
                    updateTier(tier.rank, {
                      chatBubbleAssetId: e.target.value,
                      chatBubbleName: a?.name || '',
                    });
                  }}
                  className="w-full px-2 py-1 rounded-lg bg-[#120626] border border-white/10 text-[10px] text-white"
                >
                  <option value="">None</option>
                  {bubbles.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        ))}
      </div>

      {previewOpen && (
        <div className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[#180a33] border border-amber-400/45 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-display text-sm font-black text-amber-300">{config.title} (Preview)</div>
              <button type="button" onClick={() => setPreviewOpen(false)} className="p-1.5 rounded-xl bg-white/10 text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            {config.bannerUrl && (
              <img src={config.bannerUrl} alt={config.title} className="w-full h-32 object-cover rounded-2xl" />
            )}
            <div className="space-y-2">
              {config.tiers.map((t) => (
                <div key={t.rank} className="p-3 rounded-2xl bg-black/40 border border-white/10 text-xs flex justify-between">
                  <div>
                    <div className="font-black text-white">TOP {t.rank} · {t.title}</div>
                    <div className="text-[10px] text-slate-300">{t.description}</div>
                  </div>
                  <div className="text-amber-300 font-black shrink-0">{t.coins.toLocaleString()} 🪙</div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewOpen(false);
                void handleSave('publish');
              }}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-500 text-black font-black text-xs"
            >
              Publish Weekly Star
            </button>
          </div>
        </div>
      )}

      {confirmSettle && (
        <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#180a33] border border-fuchsia-400/45 p-5 space-y-3">
            <h3 className="font-display text-sm font-black text-white">Settle Weekly Star Winners?</h3>
            <p className="text-xs text-slate-300">
              This will immediately award Top 1–3 coins &amp; assets to this week&apos;s top gifters (idempotent per week).
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={settling}
                onClick={() => void handleSettle()}
                className="flex-1 py-2.5 rounded-xl bg-fuchsia-600 text-white font-black text-xs"
              >
                {settling ? 'Settling...' : 'Confirm Settle'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmSettle(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-slate-200 font-bold text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------- 3. DAILY CHECK-IN ADMIN PANEL ----------------
export const AdminDailyCheckinPanel: React.FC<PanelCallbacks> = ({ onFlash, onError }) => {
  const [config, setConfig] = useState<DailyCheckinConfig | null>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [loading, setLoading] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminGetDailyCheckin();
      setConfig(res.draft || res.published);
      setHasDraft(Boolean(res.draft));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load Daily Check-in config');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (mode: 'draft' | 'publish') => {
    if (!config) return;
    setSavingMode(mode);
    try {
      const res = await api.adminSaveDailyCheckin(config, mode);
      setConfig(res.draft || res.published);
      setHasDraft(Boolean(res.draft));
      onFlash(mode === 'draft' ? 'Daily Check-in saved as Draft.' : 'Daily Check-in published live!');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save Daily Check-in');
    } finally {
      setSavingMode(null);
    }
  };

  if (!config) {
    return (
      <div className="p-6 rounded-3xl bg-[#170930] border border-white/10 text-center text-xs text-slate-300">
        {loading ? 'Loading Daily Check-in...' : 'No configuration loaded.'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-3xl bg-gradient-to-br from-[#231047] to-[#130729] border border-amber-400/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-black text-amber-300 flex items-center gap-1.5">
              <Calendar className="w-4 h-4" /> DAILY CHECK-IN REWARDS (DAY 1–7)
            </h2>
            <p className="text-[11px] text-slate-300">
              Configure daily coin minimum/maximum range (50K–130K) and 7-day streak milestones.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {hasDraft && (
              <span className="px-2 py-1 rounded-full bg-amber-400/20 text-[10px] font-black text-amber-200">
                Draft Pending
              </span>
            )}
            <button
              type="button"
              onClick={() => setConfig((prev) => (prev ? { ...prev, enabled: !prev.enabled } : prev))}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black border ${
                config.enabled
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                  : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
              }`}
            >
              {config.enabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-bold text-slate-300 mb-1">Card Title</label>
            <input
              type="text"
              value={config.title}
              onChange={(e) => setConfig((prev) => (prev ? { ...prev, title: e.target.value } : prev))}
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">Min Coins</label>
            <input
              type="number"
              min={1000}
              step={5000}
              value={config.minCoins}
              onChange={(e) =>
                setConfig((prev) => (prev ? { ...prev, minCoins: Math.max(1000, Number(e.target.value) || 50000) } : prev))
              }
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-amber-300 font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">Max Coins</label>
            <input
              type="number"
              min={1000}
              step={5000}
              value={config.maxCoins}
              onChange={(e) =>
                setConfig((prev) => (prev ? { ...prev, maxCoins: Math.max(1000, Number(e.target.value) || 130000) } : prev))
              }
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-amber-300 font-bold tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {config.days.map((d) => (
            <div
              key={d.day}
              className="p-2.5 rounded-2xl bg-black/40 border border-white/10 flex items-center gap-2 text-xs"
            >
              <div className="w-12 font-black text-amber-300 shrink-0">{d.label || `Day ${d.day}`}</div>
              <input
                type="number"
                min={0}
                step={5000}
                value={d.coins}
                onChange={(e) =>
                  setConfig((prev) =>
                    prev
                      ? {
                          ...prev,
                          days: prev.days.map((row) =>
                            row.day === d.day ? { ...row, coins: Math.max(0, Math.trunc(Number(e.target.value) || 0)) } : row
                          ),
                        }
                      : prev
                  )
                }
                className="w-24 px-2 py-1 rounded-lg bg-[#120626] border border-white/15 text-amber-300 font-bold tabular-nums"
              />
              <input
                type="text"
                value={d.bonusBadge}
                onChange={(e) =>
                  setConfig((prev) =>
                    prev
                      ? {
                          ...prev,
                          days: prev.days.map((row) =>
                            row.day === d.day ? { ...row, bonusBadge: e.target.value } : row
                          ),
                        }
                      : prev
                  )
                }
                placeholder="Badge"
                className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#120626] border border-white/15 text-[11px] text-white"
              />
              <button
                type="button"
                onClick={() =>
                  setConfig((prev) =>
                    prev
                      ? {
                          ...prev,
                          days: prev.days.map((row) =>
                            row.day === d.day ? { ...row, enabled: !row.enabled } : row
                          ),
                        }
                      : prev
                  )
                }
                className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                  d.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {d.enabled ? 'On' : 'Off'}
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => void handleSave('draft')}
            className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-extrabold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" /> Preview
          </button>
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => void handleSave('publish')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-300 to-orange-500 text-black text-xs font-black flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            {savingMode === 'publish' ? 'Publishing...' : 'Publish Live'}
          </button>
        </div>
      </div>

      {previewOpen && (
        <div className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#180a33] border border-amber-400/45 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-display text-sm font-black text-white">{config.title} (Preview)</div>
              <button type="button" onClick={() => setPreviewOpen(false)} className="p-1.5 rounded-xl bg-white/10 text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {config.days.map((d) => (
                <div key={d.day} className="p-2 rounded-xl bg-black/40 border border-amber-400/30 text-center">
                  <div className="text-[10px] font-bold text-slate-300">{d.label}</div>
                  <div className="text-xs font-black text-amber-300 mt-0.5">{(d.coins / 1000).toFixed(0)}K</div>
                  {d.bonusBadge && <div className="text-[9px] text-emerald-300 truncate">{d.bonusBadge}</div>}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewOpen(false);
                void handleSave('publish');
              }}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-500 text-black font-black text-xs"
            >
              Publish Daily Check-in
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------- 4. REWARD DELIVERY HISTORY PANEL ----------------
export const AdminRewardHistoryPanel: React.FC<PanelCallbacks> = ({ onError }) => {
  const [deliveries, setDeliveries] = useState<RewardDeliveryRecord[]>([]);
  const [sourceFilter, setSourceFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminGetRewardHistory(sourceFilter || undefined);
      setDeliveries(res.deliveries || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load Reward Delivery History');
    } finally {
      setLoading(false);
    }
  }, [sourceFilter, onError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const sources = [
    { id: '', label: 'All Sources' },
    { id: 'recharge_event', label: 'Recharge Event' },
    { id: 'weekly_star', label: 'Weekly Star' },
    { id: 'room_target', label: 'Room Target' },
    { id: 'daily_checkin', label: 'Daily Check-in' },
    { id: 'rocket', label: 'Rocket' },
  ];

  return (
    <div className="space-y-3">
      <div className="p-4 rounded-3xl bg-[#170930] border border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-black text-white flex items-center gap-2">
            <History className="w-4 h-4 text-amber-300" /> Reward Delivery History ({deliveries.length})
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="px-2.5 py-1 rounded-xl bg-white/10 text-[10px] font-bold text-slate-200 flex items-center gap-1"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {sources.map((s) => (
            <button
              key={s.id || 'all'}
              type="button"
              onClick={() => setSourceFilter(s.id)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 ${
                sourceFilter === s.id
                  ? 'bg-amber-400 text-black'
                  : 'bg-white/5 text-slate-300 border border-white/10'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {deliveries.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            {loading ? 'Loading reward deliveries...' : 'No reward deliveries found.'}
          </div>
        ) : (
          <div className="space-y-1.5 max-h-96 overflow-y-auto">
            {deliveries.map((d) => (
              <div
                key={d.id}
                className="p-2.5 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-bold text-white truncate">
                    {d.rewardName}{' '}
                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] text-cyan-200 uppercase">
                      {d.sourceType}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {d.username || 'User'} (ID: {d.uniqueUid || d.userId}) · {new Date(d.deliveredAt).toLocaleString()}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  {d.rewardAmount > 0 ? (
                    <div className="text-amber-300 font-black tabular-nums">+{d.rewardAmount.toLocaleString()} 🪙</div>
                  ) : (
                    <div className="text-emerald-300 font-bold uppercase text-[10px]">{d.rewardType}</div>
                  )}
                  <div className="text-[9px] text-slate-400">{d.status}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------- 5. SUPER ADMIN -> ADDMAN PERMISSIONS ----------------
export const AdminAddmanPermissionsPanel: React.FC<PanelCallbacks> = ({ onFlash, onError }) => {
  const [permissions, setPermissions] = useState<AddmanPermissions | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .adminGetPermissions()
      .then((res) => setPermissions(res.permissions))
      .catch((err) => onError(err instanceof Error ? err.message : 'Unable to load permissions'));
  }, [onError]);

  const items: Array<{ key: keyof AddmanPermissions; label: string }> = [
    { key: 'banners', label: 'Banner Management' },
    { key: 'rechargeEvent', label: 'Recharge Event' },
    { key: 'weeklyStar', label: 'Weekly Star / Top Sender' },
    { key: 'topSender', label: 'Top Sender Settlements' },
    { key: 'roomTargets', label: 'Room Sport Target (1–18)' },
    { key: 'rocket', label: 'Rocket LV1–LV5 Config' },
    { key: 'dailyCheckin', label: 'Daily Check-in Rewards' },
    { key: 'assetLibrary', label: 'Asset Library & Custom Gifts' },
    { key: 'rewardHistory', label: 'Reward Delivery History' },
    { key: 'frames', label: 'SVIP Avatar Frames' },
    { key: 'vipEntries', label: 'SVIP Cinematic Entries' },
    { key: 'auditLogs', label: 'Audit Logs View' },
  ];

  const handleSave = async () => {
    if (!permissions) return;
    setSaving(true);
    try {
      const res = await api.adminUpdatePermissions(permissions);
      setPermissions(res.permissions);
      onFlash('Addman permissions updated and broadcast live.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update permissions');
    } finally {
      setSaving(false);
    }
  };

  if (!permissions) return null;

  return (
    <div className="p-4 rounded-3xl bg-gradient-to-br from-[#231047] to-[#130729] border border-fuchsia-400/35 space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-black text-fuchsia-200 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-amber-300" /> Addman Access Permissions (Super Admin Control)
        </div>
        <Flame className="w-4 h-4 text-amber-400" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {items.map((item) => {
          const enabled = Boolean(permissions[item.key]);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() =>
                setPermissions((prev) => (prev ? { ...prev, [item.key]: !prev[item.key] } : prev))
              }
              className={`p-2.5 rounded-2xl border flex items-center justify-between text-xs font-bold transition ${
                enabled
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-white'
                  : 'bg-black/40 border-white/10 text-slate-400'
              }`}
            >
              <span>{item.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  enabled ? 'bg-emerald-400 text-black' : 'bg-white/10 text-slate-300'
                }`}
              >
                {enabled ? 'Allowed' : 'Locked'}
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={() => void handleSave()}
        className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-amber-400 text-black font-black text-xs flex items-center justify-center gap-1.5"
      >
        <CheckCircle2 className="w-4 h-4" />
        {saving ? 'Saving Permissions...' : 'Save Addman Permissions'}
      </button>
    </div>
  );
};
