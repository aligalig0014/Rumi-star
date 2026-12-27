import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Lock,
  Shield,
  Ban,
  History,
  CheckCircle2,
  AudioWaveform,
  Image as ImageIcon,
  Sparkles,
  Check,
  Unlock,
  Gamepad2,
  Upload,
  Gift,
  Crown,
} from 'lucide-react';
import { api } from '../services/api';
import { auth as firebaseAuth, syncCloudUserMedia, syncCloudUserRoom } from '../services/firebase';
import { RoomDetail } from '../types';
import { UserAvatar } from './MediaFallback';
import { ROOM_THEMES, CURATED_IMAGE_THEMES, getRoomTheme } from '../constants/roomThemes';
import {
  DEFAULT_SVIP_FRAMES,
  CS_FRAME_ID,
  GUIDE_FRAME_ID,
} from '../constants/frameCatalog';
import { readImageFileAsDataUrl, compressImageToCloudDataUrl } from '../utils/imagePicker';

const ROOM_FRAME_OPTIONS: { id: string; label: string; group: string }[] = [
  { id: '', label: 'None (Default Room Border)', group: 'Default' },
  ...DEFAULT_SVIP_FRAMES.filter((f) => f.svipLevel >= 1 && f.svipLevel <= 7).map((f) => ({
    id: f.id,
    label: `SVIP ${f.svipLevel} · ${f.name}`,
    group: 'SVIP 1–7',
  })),
  { id: CS_FRAME_ID, label: 'CS Support Shield', group: 'Official & Guide' },
  { id: GUIDE_FRAME_ID, label: 'Official Guide Crest', group: 'Official & Guide' },
  { id: 'asset_1796725178618_4046c3', label: 'SVIP FRAME (Custom Gold)', group: 'Local Frames' },
  { id: 'frame_celestial_gold', label: 'Celestial Gold Wings', group: 'Local Frames' },
  { id: 'frame_imperial_sapphire', label: 'Imperial Sapphire Crown', group: 'Local Frames' },
  { id: 'frame_golden_phoenix', label: 'Golden Phoenix Crest', group: 'Local Frames' },
  { id: 'frame_cobalt_sovereign', label: 'Cobalt Sovereign Wings', group: 'Local Frames' },
  { id: 'frame_aureate_wings', label: 'Royal Aureate Wings', group: 'Local Frames' },
  { id: 'frame_amethyst_plum', label: 'Amethyst Imperial Crest', group: 'Local Frames' },
  { id: 'frame_crimson_fortune', label: 'Crimson Fortune Gem', group: 'Local Frames' },
  { id: 'frame_lunar_blossom', label: 'Silver Lunar Blossom', group: 'Local Frames' },
];

interface RoomSettingsModalProps {
  room: RoomDetail;
  canEdit: boolean;
  partyMode?: boolean;
  onTogglePartyMode?: (enabled: boolean) => void;
  onClose: () => void;
  onUpdatedRoom: (room: RoomDetail) => void;
}

export const RoomSettingsModal: React.FC<RoomSettingsModalProps> = ({
  room,
  canEdit,
  partyMode = false,
  onTogglePartyMode,
  onClose,
  onUpdatedRoom,
}) => {
  const [subPage, setSubPage] = useState<'main' | 'admins' | 'blocked' | 'kicks' | 'themes'>('main');
  const [themeFilter, setThemeFilter] = useState<'photo' | 'color' | 'all'>('photo');
  const [title, setTitle] = useState(room.title);
  const [announcement, setAnnouncement] = useState(room.announcement || '');
  const [chatPermission, setChatPermission] = useState<'anyone' | 'seated'>(room.chatPermission || 'anyone');
  const [micPermission, setMicPermission] = useState<'anyone' | 'invite'>(room.micPermission || 'anyone');
  const [giftPermission, setGiftPermission] = useState<'anyone' | 'seated' | 'off'>(room.giftPermission || 'anyone');
  const [entryEffectsEnabled, setEntryEffectsEnabled] = useState<boolean>(room.entryEffectsEnabled !== false);
  const [roomFrameId, setRoomFrameId] = useState<string>(room.roomFrameId || '');
  const [maxSeats, setMaxSeats] = useState<8 | 10 | 12 | 13>((room.maxSeats as 8 | 10 | 12 | 13) || 12);
  const [password, setPassword] = useState('');
  const [superMic, setSuperMic] = useState(Boolean(room.superMic));
  const [themeId, setThemeId] = useState(room.themeId || 'aurora_palace');
  const [gameEnabled, setGameEnabled] = useState<boolean>(room.gameEnabled !== false);
  const [gameType, setGameType] = useState<'wheel' | 'crash' | 'slots'>(room.gameType || 'wheel');
  const [gameRoundSeconds, setGameRoundSeconds] = useState<number>(room.gameRoundSeconds || 13);

  const [roleQuery, setRoleQuery] = useState('');
  const [roleType, setRoleType] = useState<'admin' | 'moderator'>('admin');
  const [blockQuery, setBlockQuery] = useState('');
  const [blockedList, setBlockedList] = useState<
    { user_id: string; username: string; unique_uid: string; avatar_url: string; created_at: string }[]
  >([]);
  const [kickHistory, setKickHistory] = useState<
    { id: string; user_id: string; username: string; unique_uid: string; reason: string; created_at: string }[]
  >([]);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const roomCoverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTitle(room.title);
    setAnnouncement(room.announcement || '');
    setChatPermission(room.chatPermission || 'anyone');
    setMicPermission(room.micPermission || 'anyone');
    setGiftPermission(room.giftPermission || 'anyone');
    setEntryEffectsEnabled(room.entryEffectsEnabled !== false);
    setRoomFrameId(room.roomFrameId || '');
    setMaxSeats((room.maxSeats as 8 | 10 | 12 | 13) || 12);
    setSuperMic(Boolean(room.superMic));
    setThemeId(room.themeId || 'aurora_palace');
    setGameEnabled(room.gameEnabled !== false);
    setGameType(room.gameType || 'wheel');
    setGameRoundSeconds(room.gameRoundSeconds || 13);
  }, [room]);

  const loadModeration = async () => {
    try {
      const res = await api.getRoomModeration(room.id);
      setBlockedList(res.blocked);
      setKickHistory(res.kicks);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadModeration();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id]);

  const handleSave = async (overrides?: Record<string, unknown>) => {
    if (!canEdit) return;
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const payload = {
        title,
        announcement,
        chatPermission,
        micPermission,
        giftPermission,
        entryEffectsEnabled,
        roomFrameId,
        maxSeats,
        superMic,
        themeId,
        gameEnabled,
        gameType,
        gameRoundSeconds,
        ...(password.trim() ? { password: password.trim() } : {}),
        ...overrides,
      };
      const res = await api.updateRoomSettings(room.id, payload as Parameters<typeof api.updateRoomSettings>[1]);
      if (res.room) {
        onUpdatedRoom(res.room);
        const fbUid = firebaseAuth.currentUser?.uid || '';
        if (fbUid) {
          syncCloudUserRoom(
            res.room as unknown as Record<string, unknown>,
            fbUid,
            res.room.ownerUid || room.ownerUid || '',
            { force: true }
          ).catch(() => undefined);
          if (typeof overrides?.coverDataUrl === 'string' && overrides.coverDataUrl.trim()) {
            const rawCover = overrides.coverDataUrl.trim();
            compressImageToCloudDataUrl(rawCover, { maxDimension: 560, maxChars: 215000 })
              .then((compact) => {
                if (compact) {
                  return syncCloudUserMedia({
                    ownerFirebaseUid: fbUid,
                    kind: 'room_cover',
                    targetId: res.room.id,
                    dataUrl: compact,
                    force: true,
                  });
                }
                return false;
              })
              .catch(() => undefined);
          }
        }
      }
      if (overrides?.clearPassword) {
        setPassword('');
        setStatusMsg('Room password removed.');
      } else if (overrides?.coverDataUrl) {
        setStatusMsg('Room DP updated from Mobile Gallery.');
      } else if (overrides?.themeId) {
        setStatusMsg(`Background theme updated to ${getRoomTheme(String(overrides.themeId)).name}.`);
      } else if (overrides?.roomFrameId !== undefined) {
        const chosen = ROOM_FRAME_OPTIONS.find((f) => f.id === String(overrides.roomFrameId));
        setStatusMsg(chosen && chosen.id ? `Room frame set to ${chosen.label}.` : 'Room frame cleared.');
      } else {
        setPassword('');
        setStatusMsg('Room settings saved.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleRoomCoverFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !canEdit) return;
    setErrorMsg('');
    try {
      const coverDataUrl = await readImageFileAsDataUrl(file, { maxDimension: 1200, quality: 0.88 });
      await handleSave({ coverDataUrl });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload Room DP photo');
    }
  };

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleQuery.trim()) return;
    setErrorMsg('');
    try {
      const res = await api.setRoomRole(room.id, roleQuery.trim(), roleType);
      onUpdatedRoom(res.room);
      setRoleQuery('');
      setStatusMsg('Administrator list updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update role');
    }
  };

  const handleBlockUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockQuery.trim()) return;
    setErrorMsg('');
    try {
      await api.blockRoomUser(room.id, blockQuery.trim());
      setBlockQuery('');
      setStatusMsg('User kicked from this room for 24 hours.');
      loadModeration();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'User not found');
    }
  };

  const handleUnblock = async (targetId: string) => {
    try {
      await api.unblockRoomUser(room.id, targetId);
      setStatusMsg('Cleared 24h room kick.');
      loadModeration();
    } catch {
      // ignore
    }
  };

  const activeTheme = getRoomTheme(themeId);
  const visibleThemes =
    themeFilter === 'photo'
      ? CURATED_IMAGE_THEMES
      : themeFilter === 'color'
      ? ROOM_THEMES.filter((t) => t.mode === 'color')
      : ROOM_THEMES;

  return (
    <div className="fixed inset-0 z-50 bg-[#0d061b] flex flex-col max-w-2xl mx-auto">
      {/* Header */}
      <header className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between bg-[#14092a]">
        <button
          type="button"
          onClick={() => (subPage === 'main' ? onClose() : setSubPage('main'))}
          className="p-2 rounded-full hover:bg-white/10 text-white"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-display font-extrabold text-base text-white">
          {subPage === 'main'
            ? 'Room Settings'
            : subPage === 'admins'
            ? 'Administrators'
            : subPage === 'blocked'
            ? '24h Kicked List'
            : subPage === 'kicks'
            ? 'Kick History'
            : 'Admin · Room Theme'}
        </h2>
        {canEdit && subPage === 'main' ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave()}
            className="px-4 py-1.5 rounded-full bg-amber-400 text-black text-xs font-extrabold disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        ) : (
          <div className="w-12" />
        )}
      </header>

      {!canEdit && (
        <div className="mx-4 mt-2.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-[11px] text-slate-300 flex items-center gap-2">
          <Shield className="w-4 h-4 text-amber-300 shrink-0" />
          <span>View-only mode. Only the Room Owner or Room Admin can edit room settings &amp; background themes.</span>
        </div>
      )}

      {statusMsg && (
        <div className="mx-4 mt-2.5 p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="mx-4 mt-2.5 p-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="flex-1 overflow-y-auto divide-y divide-white/10">
        {subPage === 'main' && (
          <div className="p-3.5 space-y-3.5">
            {/* Hidden Room DP Mobile Gallery Picker */}
            <input
              ref={roomCoverInputRef}
              type="file"
              accept="image/*"
              disabled={!canEdit || saving}
              className="sr-only"
              onChange={(e) => {
                const inputEl = e.currentTarget;
                void handleRoomCoverFile(inputEl.files).finally(() => {
                  inputEl.value = '';
                });
              }}
            />

            {/* 1. Room Profile Card (DP + Name + Announcement) */}
            <section className="rounded-2xl bg-[#160a2e] border border-white/10 p-3.5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="relative shrink-0">
                  <img
                    src={room.coverUrl || activeTheme.image}
                    alt={room.title}
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400/55 shadow-lg"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => roomCoverInputRef.current?.click()}
                      className="absolute -bottom-1.5 -right-1.5 px-2 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-black text-[10px] font-black shadow flex items-center gap-0.5"
                    >
                      <Upload className="w-2.5 h-2.5" /> DP
                    </button>
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Room Name
                    </span>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Enter Room Name"
                      className="mt-0.5 w-full px-3 py-1.5 rounded-xl bg-black/35 border border-white/10 text-sm font-bold text-white focus:outline-none focus:border-amber-400 disabled:opacity-60"
                    />
                  </label>
                </div>
              </div>

              <label className="block">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Room Announcement
                  </span>
                  <span className="text-[10px] text-slate-500">{announcement.length}/200</span>
                </div>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  maxLength={200}
                  value={announcement}
                  onChange={(e) => setAnnouncement(e.target.value)}
                  placeholder="Welcome message for room visitors..."
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs text-slate-100 focus:outline-none focus:border-amber-400 disabled:opacity-60 resize-none"
                />
              </label>
            </section>

            {/* 2. One-Tap Room Theme Picker (Happy New Year 2027 Featured First!) */}
            <section className="rounded-2xl bg-[#160a2e] border border-amber-400/25 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                    <span>Room Theme</span>
                  </div>
                  <div className="text-[11px] text-slate-400">{activeTheme.name}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setSubPage('themes')}
                  className="px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-200 hover:bg-amber-400 hover:text-black text-[11px] font-extrabold transition flex items-center gap-1"
                >
                  <span>All Themes</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {CURATED_IMAGE_THEMES.slice(0, 6).map((t) => {
                  const selected = themeId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={!canEdit || saving}
                      onClick={() => {
                        if (!canEdit) return;
                        setThemeId(t.id);
                        void handleSave({ themeId: t.id });
                      }}
                      className={`relative w-24 h-24 rounded-xl overflow-hidden border-2 shrink-0 transition ${
                        selected
                          ? 'border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.4)]'
                          : 'border-white/15 opacity-85 hover:opacity-100'
                      }`}
                    >
                      <img src={t.image} alt={t.name} className="w-full h-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-1.5">
                        <div className="text-[9.5px] font-extrabold text-white truncate leading-tight">
                          {t.name}
                        </div>
                      </div>
                      {selected && (
                        <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-amber-400 text-black flex items-center justify-center shadow">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Simple Mic, Chat & Room Controls */}
            <section className="rounded-2xl bg-[#160a2e] border border-white/10 p-3.5 space-y-3">
              <div className="text-xs font-extrabold text-slate-200 uppercase tracking-wider">
                Quick Room Controls
              </div>

              {/* Mic Seats 1-Tap Chips */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-300">Mic Seats</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {([8, 10, 12, 13] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      disabled={!canEdit || saving}
                      onClick={() => {
                        setMaxSeats(cnt);
                        void handleSave({ maxSeats: cnt });
                      }}
                      className={`py-2 rounded-xl text-xs font-black border transition disabled:opacity-50 ${
                        maxSeats === cnt
                          ? 'bg-amber-400 text-black border-amber-300 shadow'
                          : 'bg-black/35 text-slate-200 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {cnt} Seats
                    </button>
                  ))}
                </div>
              </div>

              {/* Permissions Grid (Chat / Mic / Gifts / Room Frame) */}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">Mic Access</span>
                  <select
                    disabled={!canEdit || saving}
                    value={micPermission}
                    onChange={(e) => {
                      const next = e.target.value as 'anyone' | 'invite';
                      setMicPermission(next);
                      void handleSave({ micPermission: next });
                    }}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-2.5 py-2 text-xs font-bold text-white disabled:opacity-60"
                  >
                    <option value="anyone">Anyone</option>
                    <option value="invite">Host &amp; Admin</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">Room Chat</span>
                  <select
                    disabled={!canEdit || saving}
                    value={chatPermission}
                    onChange={(e) => {
                      const next = e.target.value as 'anyone' | 'seated';
                      setChatPermission(next);
                      void handleSave({ chatPermission: next });
                    }}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-2.5 py-2 text-xs font-bold text-white disabled:opacity-60"
                  >
                    <option value="anyone">Anyone</option>
                    <option value="seated">Seated Only</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                    <Gift className="w-3 h-3 text-amber-300" /> Gifting
                  </span>
                  <select
                    disabled={!canEdit || saving}
                    value={giftPermission}
                    onChange={(e) => {
                      const next = e.target.value as 'anyone' | 'seated' | 'off';
                      setGiftPermission(next);
                      void handleSave({ giftPermission: next });
                    }}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-2.5 py-2 text-xs font-bold text-amber-200 disabled:opacity-60"
                  >
                    <option value="anyone">Anyone</option>
                    <option value="seated">Seated Only</option>
                    <option value="off">Disabled</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                    <Crown className="w-3 h-3 text-amber-300" /> Room Frame
                  </span>
                  <select
                    disabled={!canEdit || saving}
                    value={roomFrameId}
                    onChange={(e) => {
                      const next = e.target.value;
                      setRoomFrameId(next);
                      void handleSave({ roomFrameId: next });
                    }}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-2.5 py-2 text-xs font-bold text-amber-200 disabled:opacity-60"
                  >
                    {ROOM_FRAME_OPTIONS.map((opt) => (
                      <option key={opt.id || 'none'} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Clean 2x2 ON/OFF Toggles */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={!canEdit || saving}
                  onClick={() => {
                    const next = !entryEffectsEnabled;
                    setEntryEffectsEnabled(next);
                    void handleSave({ entryEffectsEnabled: next });
                  }}
                  className={`px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition disabled:opacity-50 ${
                    entryEffectsEnabled
                      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-100'
                      : 'bg-black/30 border-white/10 text-slate-400'
                  }`}
                >
                  <span className="text-[11px] font-extrabold flex items-center gap-1.5 truncate">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" /> Entry FX
                  </span>
                  <span className="text-[10px] font-black">{entryEffectsEnabled ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  disabled={!canEdit || saving}
                  onClick={() => {
                    const next = !superMic;
                    setSuperMic(next);
                    void handleSave({ superMic: next });
                  }}
                  className={`px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition disabled:opacity-50 ${
                    superMic
                      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-100'
                      : 'bg-black/30 border-white/10 text-slate-400'
                  }`}
                >
                  <span className="text-[11px] font-extrabold truncate">🎙️ Super Mic</span>
                  <span className="text-[10px] font-black">{superMic ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTogglePartyMode?.(!partyMode)}
                  className={`px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                    partyMode
                      ? 'bg-fuchsia-500/20 border-fuchsia-400/45 text-fuchsia-100'
                      : 'bg-black/30 border-white/10 text-slate-400'
                  }`}
                >
                  <span className="text-[11px] font-extrabold flex items-center gap-1.5 truncate">
                    <AudioWaveform className="w-3.5 h-3.5 shrink-0" /> Party FX
                  </span>
                  <span className="text-[10px] font-black">{partyMode ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  disabled={!canEdit || saving}
                  onClick={() => {
                    const next = !gameEnabled;
                    setGameEnabled(next);
                    void handleSave({ gameEnabled: next });
                  }}
                  className={`px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition disabled:opacity-50 ${
                    gameEnabled
                      ? 'bg-amber-400/15 border-amber-400/45 text-amber-100'
                      : 'bg-black/30 border-white/10 text-slate-400'
                  }`}
                >
                  <span className="text-[11px] font-extrabold flex items-center gap-1.5 truncate">
                    <Gamepad2 className="w-3.5 h-3.5 shrink-0" /> Games
                  </span>
                  <span className="text-[10px] font-black">{gameEnabled ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              {/* Optional Room Password Lock */}
              <div className="pt-1 flex items-center gap-2">
                <div className="flex items-center gap-1.5 flex-1 px-3 py-2 rounded-xl bg-black/35 border border-white/10">
                  <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <input
                    type="password"
                    disabled={!canEdit}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={room.hasPassword ? 'Password locked (type to change)' : 'Set Room Password (optional)'}
                    className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none disabled:opacity-60"
                  />
                </div>
                {canEdit && room.hasPassword && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave({ clearPassword: true })}
                    className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs font-bold text-rose-200 flex items-center gap-1 shrink-0"
                  >
                    <Unlock className="w-3.5 h-3.5" /> Unlock
                  </button>
                )}
              </div>
            </section>

            {/* 4. Compact Moderation Shortcuts */}
            <section className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSubPage('admins')}
                className="p-3 rounded-2xl bg-[#160a2e] border border-white/10 hover:border-amber-400/40 flex flex-col items-center gap-1 transition"
              >
                <Shield className="w-5 h-5 text-amber-300" />
                <span className="text-[11px] font-extrabold text-white">Admins</span>
                <span className="text-[10px] text-amber-200/80 font-bold">{room.roles.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setSubPage('blocked')}
                className="p-3 rounded-2xl bg-[#160a2e] border border-white/10 hover:border-rose-400/40 flex flex-col items-center gap-1 transition"
              >
                <Ban className="w-5 h-5 text-rose-300" />
                <span className="text-[11px] font-extrabold text-white">24h Kicked</span>
                <span className="text-[10px] text-rose-200/80 font-bold">{blockedList.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setSubPage('kicks')}
                className="p-3 rounded-2xl bg-[#160a2e] border border-white/10 hover:border-cyan-400/40 flex flex-col items-center gap-1 transition"
              >
                <History className="w-5 h-5 text-cyan-300" />
                <span className="text-[11px] font-extrabold text-white">Kick Log</span>
                <span className="text-[10px] text-cyan-200/80 font-bold">{kickHistory.length}</span>
              </button>
            </section>
          </div>
        )}

        {subPage === 'themes' && (
          <div className="p-4 space-y-4">
            {/* Upload Custom Room DP from Mobile Gallery */}
            {canEdit && (
              <div className="p-3 rounded-2xl bg-gradient-to-r from-[#231047] to-[#160930] border border-amber-400/35 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={room.coverUrl || activeTheme.image}
                    alt={room.title}
                    className="w-12 h-12 rounded-xl object-cover border border-amber-400/50 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-200">Custom Room DP Photo</div>
                    <div className="text-[11px] text-slate-300 truncate">
                      Choose any photo directly from Mobile Gallery
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => roomCoverInputRef.current?.click()}
                  className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{saving ? 'Uploading...' : 'Mobile Gallery'}</span>
                </button>
              </div>
            )}

            {/* Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(
                [
                  { id: 'photo', label: 'Curated Images', icon: ImageIcon },
                  { id: 'color', label: 'Animated Colors', icon: Sparkles },
                  { id: 'all', label: 'All Themes', icon: Sparkles },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = themeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setThemeFilter(tab.id)}
                    className={`px-3.5 py-2 rounded-full text-xs font-extrabold border transition flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-amber-400 text-black border-amber-300'
                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {visibleThemes.map((t) => {
                const isSelected = themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!canEdit || saving}
                    onClick={() => {
                      if (!canEdit) return;
                      setThemeId(t.id);
                      void handleSave({ themeId: t.id });
                    }}
                    className={`relative rounded-2xl overflow-hidden border-2 text-left transition disabled:cursor-not-allowed ${
                      isSelected ? 'border-amber-400 shadow-lg shadow-amber-500/20' : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="relative h-32 w-full overflow-hidden">
                      {t.image ? (
                        <img src={t.image} alt={t.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className={`w-full h-full bg-gradient-to-br ${t.previewGradient}`} />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                      <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[9px] font-black ${t.pillBg}`}>
                        {t.badge}
                      </span>
                      {isSelected && (
                        <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-400 text-black flex items-center justify-center shadow">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 bg-[#170933]">
                      <div className="text-xs font-extrabold text-white truncate">{t.name}</div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">{t.tagline}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {subPage === 'admins' && (
          <div className="p-4 space-y-4">
            {canEdit && (
              <form onSubmit={handleAssignRole} className="flex gap-2">
                <input
                  type="text"
                  value={roleQuery}
                  onChange={(e) => setRoleQuery(e.target.value)}
                  placeholder="User ID (e.g. 100204)"
                  className="flex-1 px-3 py-2.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
                />
                <select
                  value={roleType}
                  onChange={(e) => setRoleType(e.target.value as 'admin' | 'moderator')}
                  className="px-2.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
                >
                  <option value="admin">Admin</option>
                  <option value="moderator">Moderator</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-amber-400 text-black text-xs font-extrabold whitespace-nowrap shrink-0"
                >
                  Add
                </button>
              </form>
            )}

            <div className="space-y-2">
              {room.roles.map((r) => (
                <div key={r.userId} className="p-3 rounded-2xl bg-white/5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-amber-300" />
                    <div>
                      <div className="font-bold text-white">{r.username}</div>
                      <div className="text-[10px] text-slate-400">ID: {r.uniqueUid}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-bold uppercase">
                      {r.role}
                    </span>
                    {canEdit && r.role !== 'owner' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await api.setRoomRole(room.id, r.userId, 'remove');
                          onUpdatedRoom(res.room);
                        }}
                        className="text-rose-400 text-[11px] font-bold"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {subPage === 'blocked' && (
          <div className="p-4 space-y-4">
            {canEdit && (
              <form onSubmit={handleBlockUser} className="flex gap-2">
                <input
                  type="text"
                  value={blockQuery}
                  onChange={(e) => setBlockQuery(e.target.value)}
                  placeholder="Enter User ID to kick for 24h..."
                  className="flex-1 px-3 py-2.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Ban className="w-3.5 h-3.5" /> Kick 24h
                </button>
              </form>
            )}

            {blockedList.length === 0 ? (
              <div className="text-center text-xs text-slate-400 py-8">No users are currently kicked (24h) from this room.</div>
            ) : (
              <div className="space-y-2">
                {blockedList.map((b) => (
                  <div key={b.user_id} className="p-3 rounded-2xl bg-white/5 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar src={b.avatar_url} name={b.username} className="w-9 h-9" />
                      <div>
                        <div className="text-xs font-bold text-white">{b.username}</div>
                        <div className="text-[10px] text-slate-400">ID: {b.unique_uid}</div>
                      </div>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleUnblock(b.user_id)}
                        className="px-3 py-1.5 rounded-full bg-white/10 text-xs text-emerald-300 font-bold"
                      >
                        Unblock
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {subPage === 'kicks' && (
          <div className="p-4 space-y-2">
            {kickHistory.length === 0 ? (
              <div className="text-center text-xs text-slate-400 py-8 flex flex-col items-center gap-2">
                <History className="w-6 h-6" />
                No kick records yet.
              </div>
            ) : (
              kickHistory.map((k) => (
                <div key={k.id} className="p-3 rounded-2xl bg-white/5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-white">
                      {k.username} <span className="text-slate-400">({k.unique_uid})</span>
                    </div>
                    <div className="text-[10px] text-rose-300">{k.reason}</div>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {new Date(k.created_at).toLocaleTimeString()}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {canEdit && subPage === 'main' && (
        <div className="p-3.5 border-t border-white/10 bg-[#14092a]">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-extrabold text-xs shadow-lg hover:brightness-110 transition disabled:opacity-50"
          >
            {saving ? 'Saving Room Settings...' : 'Save Room Settings'}
          </button>
        </div>
      )}
    </div>
  );
};
