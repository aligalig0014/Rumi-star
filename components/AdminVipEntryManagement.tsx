import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Film,
  Image as ImageIcon,
  Music,
  Play,
  RotateCcw,
  Save,
  Square,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { RoomEntryEvent, VipEntryConfig } from '../types';
import { VIP_ENTRY_DEFAULTS, getVipEntryDefault } from '../constants/vipEntries';
import { VipEntryOverlay } from './VipEntryOverlay';
import { AutoTransparentVideo } from './AutoTransparentVideo';
import { removeEntryImageBackgroundFile } from '../utils/imagePicker';

interface AdminVipEntryManagementProps {
  entries: VipEntryConfig[];
  onEntriesUpdated: (entries: VipEntryConfig[]) => void;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

interface DraftValues {
  entryName: string;
  duration: number;
  soundVolume: number;
  enabled: boolean;
}

export const AdminVipEntryManagement: React.FC<AdminVipEntryManagementProps> = ({
  entries,
  onEntriesUpdated,
  onFlash,
  onError,
}) => {
  const [drafts, setDrafts] = useState<Record<number, DraftValues>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [playingAudioLevel, setPlayingAudioLevel] = useState<number | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const [previewVideoEntry, setPreviewVideoEntry] = useState<VipEntryConfig | null>(null);
  const [previewImageEntry, setPreviewImageEntry] = useState<VipEntryConfig | null>(null);
  const [fullOverlayPreview, setFullOverlayPreview] = useState<RoomEntryEvent | null>(null);

  useEffect(() => {
    const next: Record<number, DraftValues> = {};
    for (const def of VIP_ENTRY_DEFAULTS) {
      const found = entries.find((e) => e.vipLevel === def.vipLevel);
      next[def.vipLevel] = {
        entryName: found?.entryName || def.entryName,
        duration: found?.duration ?? def.duration,
        soundVolume: found?.soundVolume ?? def.soundVolume,
        enabled: found?.enabled ?? true,
      };
    }
    setDrafts(next);
  }, [entries]);

  useEffect(() => {
    return () => {
      if (audioPreviewRef.current) {
        audioPreviewRef.current.pause();
        audioPreviewRef.current = null;
      }
    };
  }, []);

  const updateDraft = (vipLevel: number, patch: Partial<DraftValues>) => {
    setDrafts((prev) => {
      const def = getVipEntryDefault(vipLevel);
      const curr = prev[vipLevel] || {
        entryName: def.entryName,
        duration: def.duration,
        soundVolume: def.soundVolume,
        enabled: true,
      };
      return { ...prev, [vipLevel]: { ...curr, ...patch } };
    });
  };

  const handleUploadMedia = async (
    vipLevel: number,
    mediaType: 'image' | 'video' | 'sound',
    file: File | undefined
  ) => {
    if (!file) return;
    const key = `${vipLevel}_${mediaType}`;
    setBusyKey(key);
    onError('');
    try {
      const processedFile =
        mediaType === 'image' ? await removeEntryImageBackgroundFile(file) : file;
      const res = await api.adminUploadVipEntryMedia(vipLevel, mediaType, processedFile);
      if (res.entries.length > 0) {
        onEntriesUpdated(res.entries);
      }
      onFlash(
        mediaType === 'sound'
          ? `SVIP ${vipLevel} sound uploaded and saved persistently.`
          : `SVIP ${vipLevel} ${mediaType} uploaded with automatic background removal.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : `Failed to upload SVIP ${vipLevel} ${mediaType}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveCard = async (vipLevel: number) => {
    const draft = drafts[vipLevel];
    if (!draft) return;
    const key = `${vipLevel}_save`;
    setBusyKey(key);
    onError('');
    try {
      const res = await api.adminUpdateVipEntry(vipLevel, {
        entryName: draft.entryName,
        duration: draft.duration,
        soundVolume: draft.soundVolume,
        enabled: draft.enabled,
      });
      onEntriesUpdated(res.entries);
      onFlash(`SVIP ${vipLevel} settings saved and synced.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : `Unable to save SVIP ${vipLevel}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleEnabled = async (vipLevel: number) => {
    const draft = drafts[vipLevel];
    if (!draft) return;
    const nextEnabled = !draft.enabled;
    updateDraft(vipLevel, { enabled: nextEnabled });
    setBusyKey(`${vipLevel}_toggle`);
    onError('');
    try {
      const res = await api.adminUpdateVipEntry(vipLevel, { enabled: nextEnabled });
      onEntriesUpdated(res.entries);
      onFlash(`SVIP ${vipLevel} Entry ${nextEnabled ? 'Enabled' : 'Disabled'}.`);
    } catch (err) {
      updateDraft(vipLevel, { enabled: !nextEnabled });
      onError(err instanceof Error ? err.message : `Unable to toggle SVIP ${vipLevel}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetSlot = async (vipLevel: number, slot: 'image' | 'video' | 'sound') => {
    setBusyKey(`${vipLevel}_reset_${slot}`);
    onError('');
    try {
      const res = await api.adminUpdateVipEntry(vipLevel, { resetMedia: slot });
      onEntriesUpdated(res.entries);
      onFlash(`SVIP ${vipLevel} ${slot} restored to built-in asset.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : `Unable to reset ${slot}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleSoundPreview = (cfg: VipEntryConfig, vol: number) => {
    if (playingAudioLevel === cfg.vipLevel && audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current = null;
      setPlayingAudioLevel(null);
      return;
    }
    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current = null;
    }
    const audio = new Audio(cfg.soundUrl);
    audio.volume = Math.max(0, Math.min(1, vol));
    audio.onended = () => setPlayingAudioLevel(null);
    audio.onerror = () => {
      setPlayingAudioLevel(null);
      onError(`Unable to play sound for SVIP ${cfg.vipLevel}`);
    };
    audioPreviewRef.current = audio;
    setPlayingAudioLevel(cfg.vipLevel);
    audio.play().catch(() => {
      setPlayingAudioLevel(null);
    });
  };

  const launchCinematicPreview = (cfg: VipEntryConfig, draft?: DraftValues) => {
    const mergedCfg: VipEntryConfig = draft
      ? {
          ...cfg,
          entryName: draft.entryName,
          duration: draft.duration,
          soundVolume: draft.soundVolume,
          enabled: draft.enabled,
        }
      : cfg;
    setFullOverlayPreview({
      id: `admin_preview_${cfg.vipLevel}_${Date.now()}`,
      roomId: 'admin_preview',
      userId: 'admin_preview',
      username: 'HA Royal SVIP',
      avatarUrl: cfg.imageUrl,
      vipLevel: cfg.vipLevel,
      svipLevel: cfg.vipLevel,
      entryConfig: mergedCfg,
      isPreview: true,
    });
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-500/15 via-fuchsia-500/10 to-[#170930] border border-amber-400/35 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-black text-amber-200">
            SVIP ENTRY MANAGEMENT (SVIP 1 – SVIP 7)
          </h2>
          <p className="text-[11px] text-slate-300">
            Upload any SVIP entry Image or MP4/WebM Video — backgrounds (black, white, green/blue screen, or solid) are automatically removed.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-[10px] font-extrabold shrink-0 self-start sm:self-center">
          Auto BG Removal Active
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {VIP_ENTRY_DEFAULTS.map((def) => {
          const cfg = entries.find((e) => e.vipLevel === def.vipLevel) || {
            ...def,
            enabled: true,
            updatedAt: '',
          };
          const draft = drafts[def.vipLevel] || {
            entryName: cfg.entryName,
            duration: cfg.duration,
            soundVolume: cfg.soundVolume,
            enabled: cfg.enabled,
          };
          const isSoundPlaying = playingAudioLevel === def.vipLevel;
          const isCustomImage = cfg.imageUrl.startsWith('/uploads/');
          const isCustomVideo = cfg.videoUrl.startsWith('/uploads/');
          const isCustomSound = cfg.soundUrl.startsWith('/uploads/');

          return (
            <div
              key={def.vipLevel}
              className={`p-4 rounded-3xl border space-y-3.5 text-xs transition ${
                draft.enabled
                  ? 'bg-[#170930] border-amber-400/30 shadow-lg'
                  : 'bg-[#120722] border-rose-500/30 opacity-85'
              }`}
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full bg-gradient-to-r ${def.accentGradient} text-black text-[10px] font-black`}
                    >
                      SVIP {def.vipLevel}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400 truncate">
                      {def.shortTitle}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={draft.entryName}
                    onChange={(e) => updateDraft(def.vipLevel, { entryName: e.target.value })}
                    aria-label={`SVIP ${def.vipLevel} Entry Name`}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/15 text-xs font-extrabold text-white"
                  />
                </div>

                <button
                  type="button"
                  disabled={busyKey === `${def.vipLevel}_toggle`}
                  onClick={() => void handleToggleEnabled(def.vipLevel)}
                  className={`min-h-[40px] px-3 rounded-xl text-[11px] font-extrabold shrink-0 transition ${
                    draft.enabled
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                  }`}
                >
                  {draft.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              {/* Preview Stage + Quick Cinematic Preview (Blank until Admin uploads Entry Video/Image) */}
              <div className="relative rounded-2xl overflow-hidden border border-dashed border-white/20 bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.08)_0%,rgba(12,6,24,0.94)_75%)] aspect-[16/9] p-2 flex items-center justify-center">
                {cfg.videoUrl ? (
                  <AutoTransparentVideo
                    src={cfg.videoUrl}
                    poster={cfg.imageUrl || undefined}
                    muted
                    loop
                    autoPlay
                    playsInline
                    maxProcessWidth={320}
                    className="w-full h-full object-contain rounded-xl"
                  />
                ) : cfg.imageUrl ? (
                  <img
                    src={cfg.imageUrl}
                    alt={cfg.entryName}
                    className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-center gap-1.5 px-4 pb-8">
                    <div className="w-10 h-10 rounded-2xl bg-white/5 border border-white/15 flex items-center justify-center">
                      <Upload className="w-4 h-4 text-amber-300" />
                    </div>
                    <div className="text-[11px] font-extrabold text-slate-200">
                      SVIP {def.vipLevel} Entry Empty
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Upload your MP4/WebM video or image below
                    </div>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={!cfg.imageUrl}
                    onClick={() => cfg.imageUrl && setPreviewImageEntry(cfg)}
                    className="min-h-[36px] px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:cursor-not-allowed text-white text-[10px] font-bold flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview Image
                  </button>
                  <button
                    type="button"
                    disabled={!cfg.videoUrl && !cfg.imageUrl}
                    onClick={() => launchCinematicPreview(cfg, draft)}
                    className="min-h-[36px] px-3 py-1 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-black text-[10px] font-black flex items-center gap-1 shadow"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Test Full Entry
                  </button>
                </div>
              </div>

              {/* 3 Independent Media Slots: Image, Video, Sound */}
              <div className="space-y-2">
                {/* IMAGE SLOT */}
                <div className="p-2.5 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-white">SVIP {def.vipLevel} Image</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {isCustomImage ? 'Custom Uploaded Image' : cfg.imageUrl ? 'Entry Image Ready' : 'Empty · Upload Image'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isCustomImage && (
                      <button
                        type="button"
                        onClick={() => void handleResetSlot(def.vipLevel, 'image')}
                        disabled={busyKey === `${def.vipLevel}_reset_image`}
                        className="min-h-[38px] px-2 rounded-xl bg-white/10 text-slate-300 hover:text-white"
                        title="Clear Image"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <label className="min-h-[38px] px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {busyKey === `${def.vipLevel}_image`
                          ? 'Uploading...'
                          : isCustomImage
                          ? 'Replace Image'
                          : 'Upload Image'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        disabled={busyKey !== null}
                        onChange={(e) => {
                          const f = e.currentTarget.files?.[0];
                          e.currentTarget.value = '';
                          void handleUploadMedia(def.vipLevel, 'image', f);
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* VIDEO SLOT */}
                <div className="p-2.5 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <Film className="w-4 h-4 text-fuchsia-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-white">SVIP {def.vipLevel} Video</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {isCustomVideo ? 'Custom MP4/WebM Uploaded' : cfg.videoUrl ? 'Entry Video Ready' : 'Empty · Upload MP4/WebM'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!cfg.videoUrl}
                      onClick={() => cfg.videoUrl && setPreviewVideoEntry(cfg)}
                      className="min-h-[38px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed text-white text-[10px] font-bold flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      Preview Video
                    </button>
                    {isCustomVideo && (
                      <button
                        type="button"
                        onClick={() => void handleResetSlot(def.vipLevel, 'video')}
                        disabled={busyKey === `${def.vipLevel}_reset_video`}
                        className="min-h-[38px] px-2 rounded-xl bg-white/10 text-slate-300 hover:text-white"
                        title="Clear Video"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <label className="min-h-[38px] px-3 rounded-xl bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/40 text-fuchsia-200 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {busyKey === `${def.vipLevel}_video`
                          ? 'Uploading...'
                          : isCustomVideo
                          ? 'Replace Video'
                          : 'Upload Video'}
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,.mp4,.webm"
                        className="sr-only"
                        disabled={busyKey !== null}
                        onChange={(e) => {
                          const f = e.currentTarget.files?.[0];
                          e.currentTarget.value = '';
                          void handleUploadMedia(def.vipLevel, 'video', f);
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* SOUND SLOT */}
                <div className="p-2.5 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <Music className="w-4 h-4 text-cyan-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-white">SVIP {def.vipLevel} Sound</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {isCustomSound ? 'Custom MP3/WAV Sound' : cfg.soundUrl ? 'Entry Sound Ready' : 'Empty · Optional Audio'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!cfg.soundUrl}
                      onClick={() => cfg.soundUrl && handleToggleSoundPreview(cfg, draft.soundVolume)}
                      className={`min-h-[38px] px-2.5 rounded-xl text-[10px] font-bold flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed ${
                        isSoundPlaying
                          ? 'bg-cyan-400 text-black'
                          : 'bg-white/10 hover:bg-white/20 text-white'
                      }`}
                    >
                      {isSoundPlaying ? <Square className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      {isSoundPlaying ? 'Stop' : 'Preview Sound'}
                    </button>
                    {isCustomSound && (
                      <button
                        type="button"
                        onClick={() => void handleResetSlot(def.vipLevel, 'sound')}
                        disabled={busyKey === `${def.vipLevel}_reset_sound`}
                        className="min-h-[38px] px-2 rounded-xl bg-white/10 text-slate-300 hover:text-white"
                        title="Clear Sound"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <label className="min-h-[38px] px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {busyKey === `${def.vipLevel}_sound`
                          ? 'Uploading...'
                          : isCustomSound
                          ? 'Replace Sound'
                          : 'Upload Sound'}
                      </span>
                      <input
                        type="file"
                        accept="audio/mpeg,audio/wav,audio/mp3,audio/ogg,.mp3,.wav,.ogg"
                        className="sr-only"
                        disabled={busyKey !== null}
                        onChange={(e) => {
                          const f = e.currentTarget.files?.[0];
                          e.currentTarget.value = '';
                          void handleUploadMedia(def.vipLevel, 'sound', f);
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Duration & Volume Controls */}
              <div className="grid grid-cols-2 gap-2.5 p-2.5 rounded-2xl bg-black/35 border border-white/10">
                <div>
                  <label className="block text-[10px] font-bold text-slate-300 mb-1">
                    Video Duration ({draft.duration.toFixed(1)}s)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={15}
                    step={0.5}
                    value={draft.duration}
                    onChange={(e) =>
                      updateDraft(def.vipLevel, {
                        duration: Math.max(2, Math.min(15, Number(e.target.value) || def.duration)),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-xl bg-[#110624] border border-white/15 text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-300 mb-1">
                    Sound Volume ({Math.round(draft.soundVolume * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={draft.soundVolume}
                    onChange={(e) =>
                      updateDraft(def.vipLevel, { soundVolume: Number(e.target.value) })
                    }
                    className="w-full accent-amber-400 mt-2 cursor-pointer"
                  />
                </div>
              </div>

              {/* Save Changes */}
              <button
                type="button"
                disabled={busyKey === `${def.vipLevel}_save`}
                onClick={() => void handleSaveCard(def.vipLevel)}
                className="w-full min-h-[44px] py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow disabled:opacity-50"
              >
                {busyKey === `${def.vipLevel}_save` ? (
                  'Saving Changes...'
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Save Changes (SVIP {def.vipLevel})
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Inline Video Preview Modal */}
      {previewVideoEntry && (
        <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[#16082f] border border-amber-400/40 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-amber-200">{previewVideoEntry.entryName} · Video Preview</div>
              <button
                type="button"
                onClick={() => setPreviewVideoEntry(null)}
                className="p-2 rounded-xl bg-white/10 text-white"
                aria-label="Close Video Preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {previewVideoEntry.videoUrl ? (
              <div className="w-full rounded-2xl bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.09)_0%,rgba(9,5,16,0.95)_80%)] aspect-[16/9] overflow-hidden flex items-center justify-center p-2">
                <AutoTransparentVideo
                  src={previewVideoEntry.videoUrl}
                  autoPlay
                  playsInline
                  loop
                  muted={false}
                  maxProcessWidth={480}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : null}
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>Automatic background removal active (MP4 &amp; WebM)</span>
              <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Transparent Ready
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Inline Image Preview Modal */}
      {previewImageEntry && (
        <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[#16082f] border border-amber-400/40 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-amber-200">{previewImageEntry.entryName} · Image Preview</div>
              <button
                type="button"
                onClick={() => setPreviewImageEntry(null)}
                className="p-2 rounded-xl bg-white/10 text-white"
                aria-label="Close Image Preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {previewImageEntry.imageUrl ? (
              <img
                src={previewImageEntry.imageUrl}
                alt={previewImageEntry.entryName}
                className="w-full rounded-2xl object-contain bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.09)_0%,rgba(9,5,16,0.95)_80%)] aspect-[16/9] border border-white/15 p-2"
              />
            ) : null}
          </div>
        </div>
      )}

      {/* Live Full-Screen VIP Entry Overlay Preview */}
      <VipEntryOverlay
        entry={fullOverlayPreview}
        vipCatalog={entries}
        soundEnabled
        userVolume={1}
        onComplete={() => setFullOverlayPreview(null)}
      />
    </div>
  );
};
