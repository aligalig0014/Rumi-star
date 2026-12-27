import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  FolderOpen,
  Gift,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { AppAssetItem, AssetCategory, CustomGiftConfig } from '../../types';

interface AdminAssetLibraryTabProps {
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

const ASSET_CATEGORIES: Array<{ id: AssetCategory; label: string }> = [
  { id: 'profile_frame', label: 'Profile Frame' },
  { id: 'entry_effect', label: 'Entry Effect' },
  { id: 'profile_theme', label: 'Profile Theme' },
  { id: 'chat_bubble', label: 'Chat Bubble' },
  { id: 'custom_gift', label: 'Custom Gift' },
  { id: 'reward_icon', label: 'Reward Icon' },
  { id: 'event_banner', label: 'Event Banner' },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read selected file'));
    };
    reader.onerror = () => reject(new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });
}

export const AdminAssetLibraryTab: React.FC<AdminAssetLibraryTabProps> = ({ onFlash, onError }) => {
  const [assets, setAssets] = useState<AppAssetItem[]>([]);
  const [filterCategory, setFilterCategory] = useState<'all' | AssetCategory>('all');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add asset form
  const [newCategory, setNewCategory] = useState<AssetCategory>('profile_frame');
  const [newName, setNewName] = useState('');
  const [newUrlOrData, setNewUrlOrData] = useState('');
  const [newFileLabel, setNewFileLabel] = useState('');
  const [creating, setCreating] = useState(false);

  // Inline rename / replace
  const [editingAsset, setEditingAsset] = useState<AppAssetItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editUrlOrData, setEditUrlOrData] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<AppAssetItem | null>(null);

  // Custom Gift rules state
  const [customGiftCfg, setCustomGiftCfg] = useState<CustomGiftConfig>({
    creationCostCoins: 30_000_000,
    activeDurationDays: 60,
    rechargePrivilegeDays: 30,
  });
  const [savingCustomGift, setSavingCustomGift] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [assetsRes, giftCfgRes] = await Promise.all([
        api.adminGetAssets(),
        api.adminGetCustomGiftConfig().catch(() => null),
      ]);
      setAssets(assetsRes.assets || []);
      if (giftCfgRes?.config) setCustomGiftCfg(giftCfgRes.config);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load Asset Library');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleFilePick = async (file: File | undefined, onLoaded: (url: string, label: string) => void) => {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onLoaded(dataUrl, file.name);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to read asset file');
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2) {
      onError('Asset name must be at least 2 characters.');
      return;
    }
    if (!newUrlOrData.trim()) {
      onError('Upload a file or enter an existing asset URL/path.');
      return;
    }
    setCreating(true);
    onError('');
    try {
      const payload = newUrlOrData.startsWith('data:')
        ? { category: newCategory, name: newName.trim(), dataUrl: newUrlOrData }
        : { category: newCategory, name: newName.trim(), url: newUrlOrData.trim() };
      const res = await api.adminCreateAsset(payload);
      setAssets(res.assets || []);
      setNewName('');
      setNewUrlOrData('');
      setNewFileLabel('');
      onFlash(`Added "${res.asset.name}" to Asset Library.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save asset');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (asset: AppAssetItem) => {
    setBusyId(asset.id);
    try {
      const res = await api.adminUpdateAsset(asset.id, { isActive: !asset.isActive });
      setAssets(res.assets || []);
      onFlash(`${asset.name} ${!asset.isActive ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update asset');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    setBusyId(editingAsset.id);
    try {
      const payload: { name?: string; dataUrl?: string; url?: string } = {
        name: editName.trim() || editingAsset.name,
      };
      if (editUrlOrData.trim()) {
        if (editUrlOrData.startsWith('data:')) payload.dataUrl = editUrlOrData;
        else payload.url = editUrlOrData.trim();
      }
      const res = await api.adminUpdateAsset(editingAsset.id, payload);
      setAssets(res.assets || []);
      setEditingAsset(null);
      setEditUrlOrData('');
      onFlash(`Updated asset "${payload.name}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update asset');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setBusyId(confirmDelete.id);
    try {
      const res = await api.adminDeleteAsset(confirmDelete.id);
      setAssets(res.assets || []);
      onFlash(`Deleted asset "${confirmDelete.name}".`);
      setConfirmDelete(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to delete asset');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCustomGiftRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCustomGift(true);
    try {
      const res = await api.adminUpdateCustomGiftConfig(customGiftCfg);
      setCustomGiftCfg(res.config);
      onFlash('Custom Gift creation cost, active duration, and 500M privilege rules saved.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update custom gift config');
    } finally {
      setSavingCustomGift(false);
    }
  };

  const visibleAssets =
    filterCategory === 'all' ? assets : assets.filter((a) => a.category === filterCategory);

  const isVideoUrl = (url: string) => /\.(mp4|webm)(\?|$)/i.test(url) || url.startsWith('data:video/');
  const isAudioUrl = (url: string) => /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(url) || url.startsWith('data:audio/');

  return (
    <div className="space-y-4">
      {/* Custom Gift System Configuration */}
      <form
        onSubmit={handleSaveCustomGiftRules}
        className="p-4 rounded-3xl bg-gradient-to-br from-[#27114a] to-[#130729] border border-fuchsia-400/35 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-black text-fuchsia-200 flex items-center gap-1.5">
            <Gift className="w-4 h-4 text-amber-300" /> Custom Gift System Rules
          </div>
          <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-[10px] font-bold text-amber-200">
            Live Room Creator
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">
              Creation Cost (Coins)
            </label>
            <input
              type="number"
              min={0}
              step={100000}
              value={customGiftCfg.creationCostCoins}
              onChange={(e) =>
                setCustomGiftCfg((prev) => ({
                  ...prev,
                  creationCostCoins: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                }))
              }
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs font-extrabold text-amber-300 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">
              Active Duration (Days)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={customGiftCfg.activeDurationDays}
              onChange={(e) =>
                setCustomGiftCfg((prev) => ({
                  ...prev,
                  activeDurationDays: Math.max(1, Math.trunc(Number(e.target.value) || 60)),
                }))
              }
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs font-extrabold text-white tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">
              500M Free Privilege (Days)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={customGiftCfg.rechargePrivilegeDays}
              onChange={(e) =>
                setCustomGiftCfg((prev) => ({
                  ...prev,
                  rechargePrivilegeDays: Math.max(1, Math.trunc(Number(e.target.value) || 30)),
                }))
              }
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs font-extrabold text-emerald-300 tabular-nums"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingCustomGift}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-amber-400 text-black font-black text-xs flex items-center gap-1.5 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          {savingCustomGift ? 'Saving...' : 'Save Custom Gift Rules'}
        </button>
      </form>

      {/* Upload / Add New Asset */}
      <form
        onSubmit={handleCreateAsset}
        className="p-4 rounded-3xl bg-gradient-to-br from-[#231047] to-[#130729] border border-amber-400/35 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-black text-amber-300 flex items-center gap-1.5">
            <FolderOpen className="w-4 h-4" /> Asset Library Manager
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            aria-label="Asset Category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as AssetCategory)}
            className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
          >
            {ASSET_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Asset Name (e.g. Royal Gold Bubble)"
            className="sm:col-span-2 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-slate-500"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newUrlOrData.startsWith('data:') ? `[Uploaded File: ${newFileLabel || 'Ready'}]` : newUrlOrData}
            onChange={(e) => {
              setNewFileLabel('');
              setNewUrlOrData(e.target.value);
            }}
            placeholder="Paste asset URL (/assets/...) or upload file ->"
            className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-slate-200 placeholder-slate-500"
          />
          <label className="px-3.5 py-2 rounded-xl bg-fuchsia-600/25 border border-fuchsia-400/40 text-xs font-bold text-fuchsia-200 cursor-pointer flex items-center justify-center gap-1.5 shrink-0">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Media</span>
            <input
              type="file"
              accept="image/*,video/*,audio/*"
              className="hidden"
              onChange={(e) =>
                void handleFilePick(e.target.files?.[0], (url, label) => {
                  setNewUrlOrData(url);
                  setNewFileLabel(label);
                })
              }
            />
          </label>
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-300 to-orange-500 text-black font-black text-xs flex items-center justify-center gap-1 shrink-0 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {creating ? 'Adding...' : 'Add Asset'}
          </button>
        </div>
      </form>

      {/* Category Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setFilterCategory('all')}
          className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 ${
            filterCategory === 'all'
              ? 'bg-amber-400 text-black'
              : 'bg-white/5 text-slate-300 border border-white/10'
          }`}
        >
          All ({assets.length})
        </button>
        {ASSET_CATEGORIES.map((c) => {
          const count = assets.filter((a) => a.category === c.id).length;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilterCategory(c.id)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 ${
                filterCategory === c.id
                  ? 'bg-amber-400 text-black'
                  : 'bg-white/5 text-slate-300 border border-white/10'
              }`}
            >
              {c.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Asset Grid */}
      {visibleAssets.length === 0 ? (
        <div className="p-8 rounded-3xl bg-[#16092e] border border-white/10 text-center text-xs text-slate-400">
          No assets in this category yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {visibleAssets.map((asset) => {
            const busy = busyId === asset.id;
            return (
              <div
                key={asset.id}
                className={`p-3 rounded-2xl border flex items-center gap-3 ${
                  asset.isActive
                    ? 'bg-[#170930] border-white/15'
                    : 'bg-[#120724] border-rose-500/35 opacity-75'
                }`}
              >
                <div className="w-14 h-14 rounded-2xl bg-black/50 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                  {isVideoUrl(asset.url) && asset.url ? (
                    <video src={asset.url} className="w-full h-full object-cover" muted loop autoPlay playsInline />
                  ) : isAudioUrl(asset.url) ? (
                    <span className="text-xs font-black text-cyan-300">AUDIO</span>
                  ) : (asset.thumbnailUrl || asset.url) ? (
                    <img src={asset.thumbnailUrl || asset.url} alt={asset.name} className="w-full h-full object-contain" />
                  ) : null}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-black text-white truncate">{asset.name}</div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-[9px] font-bold text-amber-200 uppercase">
                      {asset.category.replace('_', ' ')}
                    </span>
                    <span className="text-[9px] font-mono text-slate-400 truncate">{asset.id}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setEditingAsset(asset);
                      setEditName(asset.name);
                      setEditUrlOrData('');
                    }}
                    className="p-2 rounded-xl bg-white/10 text-slate-200 hover:bg-white/15"
                    title="Edit / Replace"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleActive(asset)}
                    className={`px-2 py-1.5 rounded-xl text-[10px] font-bold ${
                      asset.isActive
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                    }`}
                  >
                    {asset.isActive ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDelete(asset)}
                    className="p-2 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                    title="Delete Asset"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit / Replace Modal */}
      {editingAsset && (
        <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-3xl bg-[#180a33] border border-amber-400/40 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-black text-white">Edit / Replace Asset</h3>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="p-1.5 rounded-xl bg-white/10 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-300 mb-1">Asset Name</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-300 mb-1">
                Replace File or URL (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={editUrlOrData.startsWith('data:') ? '[Replacement File Ready]' : editUrlOrData}
                  onChange={(e) => setEditUrlOrData(e.target.value)}
                  placeholder={editingAsset.url}
                  className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-slate-200"
                />
                <label className="px-3 py-2 rounded-xl bg-fuchsia-600/25 border border-fuchsia-400/40 text-xs font-bold text-fuchsia-200 cursor-pointer flex items-center gap-1">
                  <Upload className="w-3.5 h-3.5" />
                  <span>File</span>
                  <input
                    type="file"
                    accept="image/*,video/*,audio/*"
                    className="hidden"
                    onChange={(e) =>
                      void handleFilePick(e.target.files?.[0], (url) => setEditUrlOrData(url))
                    }
                  />
                </label>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={busyId === editingAsset.id}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-300 to-orange-500 text-black font-black text-xs flex items-center justify-center gap-1"
              >
                <CheckCircle2 className="w-4 h-4" /> Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="px-4 py-2.5 rounded-xl bg-white/10 text-slate-200 text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#1a0a33] border border-rose-400/40 p-5 space-y-3">
            <h3 className="font-display text-sm font-black text-white">Delete Asset?</h3>
            <p className="text-xs text-slate-300">
              Are you sure you want to remove <strong className="text-amber-300">{confirmDelete.name}</strong> from the Asset Library?
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={busyId === confirmDelete.id}
                onClick={() => void handleConfirmDelete()}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-black text-xs"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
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
