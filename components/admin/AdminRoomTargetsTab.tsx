import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Eye,
  RefreshCw,
  Save,
  Send,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import {
  AppAssetItem,
  MyRoomTargetProgress,
  RoomTargetLevelRow,
  RoomTargetsConfig,
} from '../../types';

interface AdminRoomTargetsTabProps {
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

type PayoutRow = {
  id: string;
  week_key: string;
  room_id: string;
  room_title?: string;
  owner_id: string;
  owner_name?: string;
  owner_uid?: string;
  target_level: number;
  room_coins: number;
  room_visitors: number;
  owner_coins: number;
  partner_coins: number;
  partner_count: number;
  status: string;
  created_at: string;
};

function fmtCompact(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

export const AdminRoomTargetsTab: React.FC<AdminRoomTargetsTabProps> = ({ onFlash, onError }) => {
  const [config, setConfig] = useState<RoomTargetsConfig | null>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [roomProgressList, setRoomProgressList] = useState<MyRoomTargetProgress[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [bannerAssets, setBannerAssets] = useState<AppAssetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | null>(null);
  const [settling, setSettling] = useState(false);
  const [confirmSettle, setConfirmSettle] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, assetsRes] = await Promise.all([
        api.adminGetRoomTargets(),
        api.adminGetAssets('event_banner').catch(() => ({ assets: [] })),
      ]);
      setConfig(res.draft || res.published);
      setHasDraft(Boolean(res.draft));
      setRoomProgressList(res.roomProgressList || []);
      setPayouts(res.payouts || []);
      setBannerAssets(assetsRes.assets || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load Room Sport Target settings');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateRow = (level: number, patch: Partial<RoomTargetLevelRow>) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        levels: prev.levels.map((r) => (r.level === level ? { ...r, ...patch } : r)),
      };
    });
  };

  const handleSave = async (mode: 'draft' | 'publish') => {
    if (!config) return;
    setSavingMode(mode);
    try {
      const res = await api.adminSaveRoomTargets(config, mode);
      setConfig(res.draft || res.published);
      setHasDraft(Boolean(res.draft));
      onFlash(mode === 'draft' ? 'Room Sport Target saved as Draft.' : 'Room Sport Target published live!');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save Room Sport Target');
    } finally {
      setSavingMode(null);
    }
  };

  const handleSettle = async () => {
    setSettling(true);
    try {
      const res = await api.adminSettleRoomTargets();
      setConfirmSettle(false);
      onFlash(`Settled ${res.settledRooms} room(s) for ${res.weekKey} (${res.totalCoinsPaid.toLocaleString()} Coins distributed).`);
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to settle Room Sport Target payouts');
    } finally {
      setSettling(false);
    }
  };

  if (!config) {
    return (
      <div className="p-6 rounded-3xl bg-[#170930] border border-white/10 text-center text-xs text-slate-300">
        {loading ? 'Loading Room Sport Target (Levels 1–18)...' : 'No configuration loaded.'}
      </div>
    );
  }

  const section1to13 = config.levels.filter((l) => l.level <= 13);
  const section14to18 = config.levels.filter((l) => l.level >= 14);

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="p-4 rounded-3xl bg-gradient-to-br from-[#0e3423] via-[#0c261c] to-[#0a1414] border border-emerald-400/40 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-black text-emerald-200 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-300" /> ROOM SPORT TARGET (LEVEL 1–18)
            </h2>
            <p className="text-[11px] text-emerald-100/75">
              Edit Level 1–13 and Level 14–18 targets, owner/partner coin payouts, and weekly auto-distribution.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {hasDraft && (
              <span className="px-2 py-1 rounded-full bg-amber-400/20 border border-amber-300/45 text-[10px] font-black text-amber-200">
                Draft Pending Publish
              </span>
            )}
            <button
              type="button"
              onClick={() => setConfig((prev) => (prev ? { ...prev, enabled: !prev.enabled } : prev))}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black border ${
                config.enabled
                  ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/45'
                  : 'bg-rose-500/20 text-rose-200 border-rose-400/45'
              }`}
            >
              {config.enabled ? 'Enabled' : 'Disabled'}
            </button>
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => (prev ? { ...prev, autoDistribute: !prev.autoDistribute } : prev))
              }
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black border ${
                config.autoDistribute
                  ? 'bg-amber-400/20 text-amber-200 border-amber-300/45'
                  : 'bg-white/10 text-slate-300 border-white/15'
              }`}
            >
              {config.autoDistribute ? 'Auto Payout: ON' : 'Auto Payout: OFF'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-emerald-200 mb-1">Page Title</label>
            <input
              type="text"
              value={config.title}
              onChange={(e) => setConfig((prev) => (prev ? { ...prev, title: e.target.value } : prev))}
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-emerald-200 mb-1">Subtitle</label>
            <input
              type="text"
              value={config.subtitle}
              onChange={(e) => setConfig((prev) => (prev ? { ...prev, subtitle: e.target.value } : prev))}
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-bold text-emerald-200 mb-1">Description</label>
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
            {bannerAssets.length > 0 && (
              <select
                aria-label="Pick Banner from Asset Library"
                value=""
                onChange={(e) => {
                  if (e.target.value) {
                    setConfig((prev) => (prev ? { ...prev, bannerUrl: e.target.value } : prev));
                  }
                }}
                className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-amber-200"
              >
                <option value="">Pick from Asset Library...</option>
                {bannerAssets.map((a) => (
                  <option key={a.id} value={a.url}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => void handleSave('draft')}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-extrabold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            {savingMode === 'draft' ? 'Saving Draft...' : 'Save Draft'}
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" /> Preview
          </button>
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => void handleSave('publish')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-400 text-black text-xs font-black flex items-center gap-1.5 shadow"
          >
            <Send className="w-3.5 h-3.5" />
            {savingMode === 'publish' ? 'Publishing...' : 'Publish Live'}
          </button>
          <button
            type="button"
            onClick={() => setConfirmSettle(true)}
            className="ml-auto px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-black text-xs font-black flex items-center gap-1.5"
          >
            <Award className="w-3.5 h-3.5" /> Settle Week Now
          </button>
        </div>
      </div>

      {/* Editable Level Tables */}
      {[
        { title: 'LEVEL 1 TO LEVEL 13', rows: section1to13, accent: 'border-emerald-400/30' },
        { title: 'LEVEL 14 TO LEVEL 18 (ELITE TIER)', rows: section14to18, accent: 'border-amber-400/40' },
      ].map((group) => (
        <div key={group.title} className={`p-3.5 rounded-3xl bg-[#140a2a] border ${group.accent} space-y-2.5`}>
          <div className="text-xs font-black text-amber-300">{group.title}</div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-[11px] text-left">
              <thead>
                <tr className="text-slate-400 border-b border-white/10">
                  <th className="py-1.5 px-1.5">Level</th>
                  <th className="py-1.5 px-1.5">Visitors</th>
                  <th className="py-1.5 px-1.5">Room Coins</th>
                  <th className="py-1.5 px-1.5">Total Coins</th>
                  <th className="py-1.5 px-1.5">Owner Coins</th>
                  <th className="py-1.5 px-1.5">Partner Coins</th>
                  <th className="py-1.5 px-1.5">Partners</th>
                  <th className="py-1.5 px-1.5 text-center">On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {group.rows.map((row) => (
                  <tr key={row.level} className={row.enabled ? '' : 'opacity-50'}>
                    <td className="py-1.5 px-1.5 font-black text-amber-300">LV {row.level}</td>
                    <td className="py-1.5 px-1">
                      <input
                        type="number"
                        min={1}
                        value={row.roomVisitors}
                        onChange={(e) =>
                          updateRow(row.level, { roomVisitors: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })
                        }
                        className="w-16 px-2 py-1 rounded-lg bg-black/50 border border-white/15 text-white tabular-nums"
                      />
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="number"
                        min={0}
                        step={500000}
                        value={row.roomCoins}
                        onChange={(e) =>
                          updateRow(row.level, { roomCoins: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
                        }
                        className="w-28 px-2 py-1 rounded-lg bg-black/50 border border-white/15 text-cyan-200 tabular-nums"
                      />
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="number"
                        min={0}
                        step={100000}
                        value={row.totalCoins}
                        onChange={(e) =>
                          updateRow(row.level, { totalCoins: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
                        }
                        className="w-24 px-2 py-1 rounded-lg bg-black/50 border border-white/15 text-white tabular-nums"
                      />
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={row.ownerCoins}
                        onChange={(e) =>
                          updateRow(row.level, { ownerCoins: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
                        }
                        className="w-24 px-2 py-1 rounded-lg bg-black/50 border border-white/15 text-amber-300 font-bold tabular-nums"
                      />
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={row.partnerCoins}
                        onChange={(e) =>
                          updateRow(row.level, { partnerCoins: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
                        }
                        className="w-24 px-2 py-1 rounded-lg bg-black/50 border border-white/15 text-emerald-300 font-bold tabular-nums"
                      />
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={row.numberOfPartners}
                        onChange={(e) =>
                          updateRow(row.level, { numberOfPartners: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
                        }
                        className="w-14 px-2 py-1 rounded-lg bg-black/50 border border-white/15 text-white tabular-nums"
                      />
                    </td>
                    <td className="py-1.5 px-1 text-center">
                      <button
                        type="button"
                        onClick={() => updateRow(row.level, { enabled: !row.enabled })}
                        className={`px-2 py-1 rounded-lg text-[10px] font-black ${
                          row.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {row.enabled ? 'On' : 'Off'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {/* Active Rooms Progress Inspector */}
      <div className="p-4 rounded-3xl bg-[#16092e] border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-xs font-black text-white flex items-center gap-1.5">
            <Users className="w-4 h-4 text-emerald-400" /> Active Rooms Weekly Target Progress ({roomProgressList.length})
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-2.5 py-1 rounded-xl bg-white/10 text-[10px] font-bold text-slate-200 flex items-center gap-1"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        {roomProgressList.length === 0 ? (
          <div className="py-4 text-center text-xs text-slate-400">No active rooms recorded this week.</div>
        ) : (
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {roomProgressList.map((rp) => (
              <div
                key={rp.roomId}
                className="p-2.5 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">
                    {rp.roomTitle} <span className="text-emerald-300 font-black">· LV {rp.achievedLevel}</span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Coins: {rp.currentCoins.toLocaleString()} · Visitors: {rp.currentVisitors} · Partners: {rp.eligiblePartnersCount}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 font-black shrink-0 tabular-nums">
                  {rp.overallProgressPct}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Payouts */}
      {payouts.length > 0 && (
        <div className="p-4 rounded-3xl bg-[#16092e] border border-white/10 space-y-2">
          <div className="text-xs font-black text-amber-300">Room Target Weekly Payout History ({payouts.length})</div>
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {payouts.map((p) => (
              <div
                key={p.id}
                className="p-2.5 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">
                    {p.room_title || p.room_id} · LV {p.target_level} ({p.week_key})
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Owner: {p.owner_name || p.owner_id} ({p.owner_uid || ''}) · Partners: {p.partner_count}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-amber-300 font-black">Owner +{Number(p.owner_coins).toLocaleString()}</div>
                  <div className="text-[10px] text-emerald-300">Partner +{Number(p.partner_coins).toLocaleString()}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-3xl bg-gradient-to-b from-[#0b2b1d] to-[#081611] border border-emerald-400/45 p-5 space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-black text-emerald-200">{config.title} (PREVIEW)</div>
                <div className="text-[11px] text-slate-300">{config.subtitle}</div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-2 rounded-xl bg-white/10 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {config.bannerUrl && (
              <img src={config.bannerUrl} alt={config.title} className="w-full h-36 object-cover rounded-2xl border border-emerald-400/30" />
            )}
            <div className="max-h-72 overflow-y-auto rounded-2xl border border-emerald-400/25 bg-black/40 p-2">
              <table className="w-full text-[11px] text-left">
                <thead>
                  <tr className="text-emerald-300 border-b border-white/10">
                    <th className="p-1.5">LV</th>
                    <th className="p-1.5">Visitors</th>
                    <th className="p-1.5">Room Coins</th>
                    <th className="p-1.5">Owner</th>
                    <th className="p-1.5">Partner</th>
                    <th className="p-1.5">Slots</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {config.levels
                    .filter((l) => l.enabled)
                    .map((l) => (
                      <tr key={l.level}>
                        <td className="p-1.5 font-black text-amber-300">LV {l.level}</td>
                        <td className="p-1.5 text-white">{l.roomVisitors}</td>
                        <td className="p-1.5 text-cyan-200">{fmtCompact(l.roomCoins)}</td>
                        <td className="p-1.5 text-amber-300 font-bold">{fmtCompact(l.ownerCoins)}</td>
                        <td className="p-1.5 text-emerald-300 font-bold">{fmtCompact(l.partnerCoins)}</td>
                        <td className="p-1.5 text-slate-300">{l.numberOfPartners}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewOpen(false);
                void handleSave('publish');
              }}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-amber-400 text-black font-black text-xs flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" /> Publish This Configuration
            </button>
          </div>
        </div>
      )}

      {/* Confirm Settlement Modal */}
      {confirmSettle && (
        <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#160a2d] border border-amber-400/45 p-5 space-y-3">
            <h3 className="font-display text-sm font-black text-white">Settle Weekly Room Targets?</h3>
            <p className="text-xs text-slate-300">
              This will calculate every qualified active room&apos;s achieved level for the current week and distribute Owner Coins &amp; Partner Coins idempotently (no duplicate payouts).
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={settling}
                onClick={() => void handleSettle()}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-300 to-orange-500 text-black font-black text-xs"
              >
                {settling ? 'Settling...' : 'Confirm & Distribute'}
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
