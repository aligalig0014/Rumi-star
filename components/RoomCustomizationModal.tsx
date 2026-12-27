import React, { useState } from 'react';
import { X, Palette, Sparkles, Check, Mic, Crown, Image as ImageIcon } from 'lucide-react';
import { api } from '../services/api';
import { auth as firebaseAuth, syncCloudUserRoom } from '../services/firebase';
import { RoomDetail } from '../types';
import { ROOM_THEMES, CURATED_IMAGE_THEMES, getRoomTheme } from '../constants/roomThemes';

interface RoomCustomizationModalProps {
  room: RoomDetail;
  onClose: () => void;
  onUpdatedRoom: (room: RoomDetail) => void;
  onToast: (msg: string) => void;
}

export const RoomCustomizationModal: React.FC<RoomCustomizationModalProps> = ({
  room,
  onClose,
  onUpdatedRoom,
  onToast,
}) => {
  const [selectedThemeId, setSelectedThemeId] = useState(room.themeId || 'aurora_palace');
  const [filterMode, setFilterMode] = useState<'photo' | 'color' | 'all'>('photo');
  const [title, setTitle] = useState(room.title);
  const [announcement, setAnnouncement] = useState(room.announcement || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const previewTheme = getRoomTheme(selectedThemeId);
  const visibleThemes =
    filterMode === 'photo'
      ? CURATED_IMAGE_THEMES
      : filterMode === 'color'
      ? ROOM_THEMES.filter((t) => t.mode === 'color')
      : ROOM_THEMES;

  const handleApply = async (themeOverride?: string) => {
    const targetTheme = themeOverride || selectedThemeId;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await api.updateRoomSettings(room.id, {
        themeId: targetTheme,
        title: title.trim() || room.title,
        announcement: announcement.trim(),
      });
      if (res.room) {
        onUpdatedRoom(res.room);
        if (firebaseAuth.currentUser?.uid) {
          syncCloudUserRoom(
            res.room as unknown as Record<string, unknown>,
            firebaseAuth.currentUser.uid,
            res.room.ownerUid || '',
            { force: true }
          ).catch(() => undefined);
        }
      }
      const themeObj = getRoomTheme(targetTheme);
      onToast(`Room theme updated to ${themeObj.name}!`);
      if (!themeOverride) {
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to customize room');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-sheet-up max-w-lg w-full rounded-t-3xl sm:rounded-3xl bg-[#130a26] border border-amber-400/35 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <header className="px-4 py-3.5 bg-[#1b0e35] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-fuchsia-500/30 to-amber-400/30 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-extrabold text-white">Room Theme Studio</h2>
              <p className="text-[10px] text-slate-400">Select curated HD backgrounds &amp; stage palettes</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/10 text-slate-300 hover:text-white"
            aria-label="Close Room Customization"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Live Stage Mini Preview */}
          <div className="relative rounded-3xl overflow-hidden border border-white/15 h-36 shadow-xl">
            {previewTheme.image ? (
              <div
                className="absolute inset-0 bg-cover bg-center opacity-75 transition-all duration-300"
                style={{ backgroundImage: `url('${previewTheme.image}')` }}
              />
            ) : (
              <div className={`absolute inset-0 bg-gradient-to-br ${previewTheme.previewGradient}`} />
            )}
            <div className={`absolute inset-0 ${previewTheme.stageOverlay}`} />
            <div className={previewTheme.animatedBgClass} aria-hidden="true" />
            <div className="relative z-10 h-full p-3.5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${previewTheme.pillBg}`}>
                    {previewTheme.badge}
                  </span>
                  <span className="text-xs font-extrabold text-white truncate max-w-[180px]">
                    {title || room.title}
                  </span>
                </div>
                <span className={`text-[10px] font-extrabold ${previewTheme.accentText} flex items-center gap-1`}>
                  <Sparkles className="w-3 h-3" /> {previewTheme.name}
                </span>
              </div>

              <div className="flex items-center justify-center gap-3">
                {[1, 2, 3, 4].map((num) => (
                  <div key={num} className="flex flex-col items-center gap-1">
                    <div
                      className={`w-9 h-9 rounded-full border ${previewTheme.seatRing} ${previewTheme.seatBg} flex items-center justify-center text-white/90`}
                    >
                      {num === 1 ? <Crown className="w-3.5 h-3.5 text-amber-300" /> : <Mic className="w-3.5 h-3.5" />}
                    </div>
                    <span className="text-[9px] text-slate-200 font-semibold">No.{num}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'photo', label: 'Curated Images', icon: ImageIcon },
                { id: 'color', label: 'Color Palettes', icon: Sparkles },
                { id: 'all', label: 'All Themes', icon: Palette },
              ] as const
            ).map((f) => {
              const Icon = f.icon;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    filterMode === f.id
                      ? 'bg-amber-400 text-black border-amber-300'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>

          {/* 2-Column Theme Selector Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            {visibleThemes.map((t) => {
              const isSelected = selectedThemeId === t.id;
              const isLive = room.themeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedThemeId(t.id)}
                  className={`relative rounded-2xl overflow-hidden border-2 text-left transition group ${
                    isSelected ? 'border-amber-400 shadow-lg shadow-amber-500/20' : 'border-white/10 hover:border-white/30'
                  }`}
                >
                  <div className="relative h-28 w-full overflow-hidden">
                    {t.image ? (
                      <img
                        src={t.image}
                        alt={t.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <div className={`w-full h-full bg-gradient-to-br ${t.previewGradient}`} />
                    )}
                    <div className={t.animatedBgClass} aria-hidden="true" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[9px] font-black ${t.pillBg}`}>
                      {t.badge}
                    </span>
                    {isSelected && (
                      <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber-400 text-black flex items-center justify-center shadow">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                    {isLive && (
                      <span className="absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-emerald-500/90 text-black text-[8px] font-black uppercase">
                        Live
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 bg-[#190c33]">
                    <div className="text-xs font-extrabold text-white truncate">{t.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {t.animatedEffectLabel} · {t.tagline}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quick Room Title & Welcome Note Customization */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-2.5">
            <div className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wider">
              Room Banner Details
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-400 block mb-1">Room Title</label>
              <input
                type="text"
                maxLength={60}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-400 block mb-1">Welcome Announcement</label>
              <input
                type="text"
                maxLength={200}
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>
        </div>

        {/* Footer Apply CTA */}
        <footer className="p-4 border-t border-white/10 bg-[#180c30] flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-2xl bg-white/10 text-xs font-bold text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleApply()}
            className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-black shadow-lg disabled:opacity-50"
          >
            {saving ? 'Applying Theme...' : `Apply "${previewTheme.name}"`}
          </button>
        </footer>
      </div>
    </div>
  );
};
