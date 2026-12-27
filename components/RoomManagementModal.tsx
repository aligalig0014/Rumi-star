import React, { useEffect, useState } from 'react';
import {
  X,
  Shield,
  Mic,
  MicOff,
  UserMinus,
  Ban,
  Unlock,
  Lock,
  History,
  Users,
  Settings,
  CheckCircle2,
  DoorOpen,
  UserPlus,
  Crown,
  Image as ImageIcon,
  Sparkles,
  Check,
  Swords,
} from 'lucide-react';
import { api } from '../services/api';
import { auth as firebaseAuth, syncCloudUserRoom } from '../services/firebase';
import { RoomDetail, RoomParticipant } from '../types';
import { UserAvatar } from './MediaFallback';
import { VideoVipFrame } from './VideoVipFrame';
import { CURATED_IMAGE_THEMES, ROOM_THEMES, getRoomTheme } from '../constants/roomThemes';

export type RoomAdminTab = 'theme' | 'users' | 'banned' | 'staff' | 'logs';

interface RoomManagementModalProps {
  room: RoomDetail;
  currentUserId: string;
  initialTab?: RoomAdminTab;
  canEditSettings?: boolean;
  onClose: () => void;
  onUpdatedRoom: (room: RoomDetail) => void;
  onOpenSettings: () => void;
  onOpenPk?: () => void;
  onToast: (msg: string) => void;
}

export const RoomManagementModal: React.FC<RoomManagementModalProps> = ({
  room,
  currentUserId,
  initialTab = 'theme',
  canEditSettings = true,
  onClose,
  onUpdatedRoom,
  onOpenSettings,
  onOpenPk,
  onToast,
}) => {
  const [tab, setTab] = useState<RoomAdminTab>(initialTab);
  const [selectedThemeId, setSelectedThemeId] = useState<string>(room.themeId || 'aurora_palace');
  const [themeModeFilter, setThemeModeFilter] = useState<'photo' | 'color'>('photo');
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [blocked, setBlocked] = useState<
    { user_id: string; username: string; unique_uid: string; avatar_url: string; created_at: string }[]
  >([]);
  const [kicks, setKicks] = useState<
    { id: string; user_id: string; username: string; unique_uid: string; reason: string; created_at: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banUidInput, setBanUidInput] = useState('');
  const [banReasonInput, setBanReasonInput] = useState('');
  const [staffUidInput, setStaffUidInput] = useState('');
  const [staffRoleType, setStaffRoleType] = useState<'admin' | 'moderator'>('admin');
  const [searchText, setSearchText] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (room.themeId) {
      setSelectedThemeId(room.themeId);
    }
  }, [room.themeId]);

  const loadData = async () => {
    try {
      const res = await api.getRoomModeration(room.id);
      setParticipants(res.participants || []);
      setBlocked(res.blocked || []);
      setKicks(res.kicks || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load room moderation data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id]);

  const handleApplyBackgroundTheme = async (targetThemeId?: string) => {
    if (!canEditSettings) {
      setErrorMsg('Only the room owner or room admin can change the background theme.');
      return;
    }
    const chosenId = targetThemeId || selectedThemeId;
    setBusyId('apply_theme');
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.updateRoomSettings(room.id, { themeId: chosenId });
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
      const themePreset = getRoomTheme(chosenId);
      const msg = `Room background changed to "${themePreset.name}"!`;
      setStatusMsg(msg);
      onToast(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update background theme');
    } finally {
      setBusyId(null);
    }
  };

  const handleMuteToggle = async (p: RoomParticipant) => {
    setBusyId(p.id);
    setErrorMsg('');
    try {
      const res = await api.muteRoomUser(room.id, p.id, !p.isMuted);
      if (res.room) onUpdatedRoom(res.room);
      setStatusMsg(`${p.username} ${p.isMuted ? 'unmuted' : 'muted'}.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update mic status');
    } finally {
      setBusyId(null);
    }
  };

  const handleKick = async (p: RoomParticipant, mode: 'seat' | 'room') => {
    setBusyId(p.id);
    setErrorMsg('');
    try {
      const res = await api.kickRoomUser(room.id, p.id, mode);
      if (res.room) onUpdatedRoom(res.room);
      const label = mode === 'room' ? `${p.username} kicked from voice room.` : `${p.username} removed from mic seat.`;
      setStatusMsg(label);
      onToast(label);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to kick user');
    } finally {
      setBusyId(null);
    }
  };

  const handleBan = async (targetQuery: string, labelName?: string, reason?: string) => {
    setBusyId(targetQuery);
    setErrorMsg('');
    try {
      const res = await api.blockRoomUser(room.id, targetQuery, reason);
      if (res.room) onUpdatedRoom(res.room);
      const msg = `${labelName || targetQuery} kicked from this room for 24 hours.`;
      setStatusMsg(msg);
      onToast(msg);
      setBanUidInput('');
      setBanReasonInput('');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to kick user');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnban = async (userId: string, username: string) => {
    setBusyId(userId);
    setErrorMsg('');
    try {
      await api.unblockRoomUser(room.id, userId);
      setStatusMsg(`Cleared 24h kick for ${username}.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to clear 24h kick');
    } finally {
      setBusyId(null);
    }
  };

  const handleMuteAll = async (isMuted: boolean) => {
    setBusyId('mute_all');
    setErrorMsg('');
    try {
      const res = await api.muteAllRoomMics(room.id, isMuted);
      if (res.room) onUpdatedRoom(res.room);
      const msg = isMuted ? 'All speaker mics muted.' : 'All speaker mics unmuted.';
      setStatusMsg(msg);
      onToast(msg);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update mics');
    } finally {
      setBusyId(null);
    }
  };

  const handleLockAll = async (isLocked: boolean) => {
    setBusyId('lock_all');
    setErrorMsg('');
    try {
      const res = await api.lockAllRoomMics(room.id, isLocked);
      if (res.room) onUpdatedRoom(res.room);
      const msg = isLocked ? 'All empty mic seats locked.' : 'All mic seats unlocked.';
      setStatusMsg(msg);
      onToast(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update seats');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAdmin = async (p: RoomParticipant) => {
    const isAdmin = p.roomRole === 'admin';
    setBusyId(p.id);
    setErrorMsg('');
    try {
      const res = await api.setRoomRole(room.id, p.unique_uid, isAdmin ? 'remove' : 'admin');
      if (res.room) onUpdatedRoom(res.room);
      const msg = isAdmin ? `Removed admin from ${p.username}.` : `${p.username} is now Room Admin.`;
      setStatusMsg(msg);
      onToast(msg);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update admin role');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSeatLock = async (seatNumber: number, isLocked: boolean) => {
    setBusyId(`seat_${seatNumber}`);
    setErrorMsg('');
    try {
      const res = await api.lockRoomSeat(room.id, seatNumber, isLocked);
      if (res.room) onUpdatedRoom(res.room);
      const msg = isLocked ? `Mic No.${seatNumber} locked.` : `Mic No.${seatNumber} unlocked.`;
      setStatusMsg(msg);
      onToast(msg);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update mic seat');
    } finally {
      setBusyId(null);
    }
  };

  const filteredParticipants = participants.filter((p) => {
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    return p.username.toLowerCase().includes(q) || p.unique_uid.toLowerCase().includes(q);
  });

  const previewTheme = getRoomTheme(selectedThemeId);
  const themeChoices =
    themeModeFilter === 'photo'
      ? CURATED_IMAGE_THEMES
      : ROOM_THEMES.filter((t) => t.mode === 'color');

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-sheet-up max-w-lg w-full rounded-t-3xl sm:rounded-3xl bg-[#130a26] border border-amber-400/30 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <header className="px-4 py-3.5 bg-[#1b0e35] border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-extrabold text-white truncate">Room Admin</h2>
              <p className="text-[10px] text-slate-400 truncate max-w-[160px]">{room.title}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenPk && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPk();
                }}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/35 text-[11px] font-extrabold text-rose-200 flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Swords className="w-3.5 h-3.5" /> PK
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-bold text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5" /> Settings
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full bg-white/10 text-slate-300 hover:text-white shrink-0"
              aria-label="Close Room Admin"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Quick Stage Controls */}
        <div className="px-4 py-2.5 bg-black/30 border-b border-white/10 grid grid-cols-4 gap-1.5">
          <button
            type="button"
            disabled={busyId === 'mute_all'}
            onClick={() => handleMuteAll(true)}
            className="py-2 px-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-[10px] font-extrabold text-rose-200 flex flex-col items-center gap-1"
          >
            <MicOff className="w-3.5 h-3.5" />
            <span>Mute All</span>
          </button>
          <button
            type="button"
            disabled={busyId === 'mute_all'}
            onClick={() => handleMuteAll(false)}
            className="py-2 px-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-[10px] font-extrabold text-emerald-200 flex flex-col items-center gap-1"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Unmute All</span>
          </button>
          <button
            type="button"
            disabled={busyId === 'lock_all'}
            onClick={() => handleLockAll(true)}
            className="py-2 px-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-[10px] font-extrabold text-amber-200 flex flex-col items-center gap-1"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Mics</span>
          </button>
          <button
            type="button"
            disabled={busyId === 'lock_all'}
            onClick={() => handleLockAll(false)}
            className="py-2 px-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-[10px] font-extrabold text-sky-200 flex flex-col items-center gap-1"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Unlock All</span>
          </button>
        </div>

        {/* Status / Error Feedback */}
        {statusMsg && (
          <div className="mx-4 mt-2.5 px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mx-4 mt-2.5 px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* 5 Tabs (including Admin Background Theme) */}
        <div className="grid grid-cols-5 border-b border-white/10 mt-1">
          <button
            type="button"
            onClick={() => setTab('theme')}
            className={`py-2.5 text-[10.5px] font-extrabold flex items-center justify-center gap-1 border-b-2 transition whitespace-nowrap ${
              tab === 'theme' ? 'text-amber-300 border-amber-400' : 'text-slate-400 border-transparent'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Theme</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`py-2.5 text-[10.5px] font-extrabold flex items-center justify-center gap-1 border-b-2 transition whitespace-nowrap ${
              tab === 'users' ? 'text-amber-300 border-amber-400' : 'text-slate-400 border-transparent'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Users ({participants.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('banned')}
            className={`py-2.5 text-[10.5px] font-extrabold flex items-center justify-center gap-1 border-b-2 transition whitespace-nowrap ${
              tab === 'banned' ? 'text-rose-300 border-rose-400' : 'text-slate-400 border-transparent'
            }`}
          >
            <Ban className="w-3.5 h-3.5 shrink-0" />
            <span>24h Kicked ({blocked.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('staff')}
            className={`py-2.5 text-[10.5px] font-extrabold flex items-center justify-center gap-1 border-b-2 transition whitespace-nowrap ${
              tab === 'staff' ? 'text-violet-300 border-violet-400' : 'text-slate-400 border-transparent'
            }`}
          >
            <Crown className="w-3.5 h-3.5 shrink-0" />
            <span>Staff ({room.roles.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`py-2.5 text-[10.5px] font-extrabold flex items-center justify-center gap-1 border-b-2 transition whitespace-nowrap ${
              tab === 'logs' ? 'text-sky-300 border-sky-400' : 'text-slate-400 border-transparent'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span>Log ({kicks.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'theme' ? (
            <div className="space-y-3.5">
              {/* Live Mini Stage Preview */}
              <div className="relative rounded-3xl overflow-hidden border border-amber-400/30 h-36 shadow-xl">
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
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${previewTheme.pillBg}`}>
                      {previewTheme.badge}
                    </span>
                    <span className={`text-[11px] font-extrabold ${previewTheme.accentText} flex items-center gap-1`}>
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

              {!canEditSettings && (
                <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200">
                  Only the Room Owner or Room Admin can apply background theme changes.
                </div>
              )}

              {/* Sub-filter: Curated Images vs Color Palettes */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setThemeModeFilter('photo')}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border flex items-center gap-1 whitespace-nowrap ${
                      themeModeFilter === 'photo'
                        ? 'bg-amber-400 text-black border-amber-300'
                        : 'bg-white/5 text-slate-300 border-white/10'
                    }`}
                  >
                    <ImageIcon className="w-3 h-3" />
                    <span>Curated Images ({CURATED_IMAGE_THEMES.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeModeFilter('color')}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border flex items-center gap-1 whitespace-nowrap ${
                      themeModeFilter === 'color'
                        ? 'bg-amber-400 text-black border-amber-300'
                        : 'bg-white/5 text-slate-300 border-white/10'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Palettes</span>
                  </button>
                </div>
              </div>

              {/* Background Theme Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {themeChoices.map((t) => {
                  const isSelected = selectedThemeId === t.id;
                  const isLive = room.themeId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedThemeId(t.id)}
                      className={`relative rounded-2xl overflow-hidden border-2 text-left transition group ${
                        isSelected
                          ? 'border-amber-400 shadow-lg shadow-amber-500/20'
                          : 'border-white/10 hover:border-white/30'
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
                          <span className="absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-emerald-500 text-black text-[8px] font-black uppercase">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 bg-[#190c33]">
                        <div className="text-xs font-extrabold text-white truncate">{t.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">{t.tagline}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={!canEditSettings || busyId === 'apply_theme'}
                onClick={() => void handleApplyBackgroundTheme()}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-black shadow-lg disabled:opacity-45"
              >
                {busyId === 'apply_theme'
                  ? 'Saving Background Theme...'
                  : `Apply "${previewTheme.name}" to Room`}
              </button>
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading room users...</div>
          ) : tab === 'users' ? (
            <>
              {/* Quick Per-Mic Lock/Unlock Grid */}
              <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-300">
                  <span>Mic Seats (Tap to Lock / Unlock)</span>
                  <span className="text-amber-300">{room.seats.filter((s) => s.isLocked).length} locked</span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {room.seats.map((seat) => (
                    <button
                      key={seat.seatNumber}
                      type="button"
                      disabled={busyId === `seat_${seat.seatNumber}`}
                      onClick={() => handleToggleSeatLock(seat.seatNumber, !seat.isLocked)}
                      className={`py-1.5 rounded-xl border text-[10px] font-bold flex items-center justify-center gap-1 transition ${
                        seat.isLocked
                          ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                          : seat.user
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                          : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                      }`}
                      title={`No.${seat.seatNumber}: ${seat.isLocked ? 'Locked (tap to unlock)' : 'Open (tap to lock)'}`}
                    >
                      {seat.isLocked ? <Lock className="w-2.5 h-2.5" /> : <Mic className="w-2.5 h-2.5" />}
                      <span>{seat.seatNumber}</span>
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Filter by username or UID..."
                className="w-full px-3.5 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />

              {filteredParticipants.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">No active users found.</div>
              ) : (
                filteredParticipants.map((p) => {
                  const isOwner = p.roomRole === 'owner' || p.id === room.ownerId;
                  const isSelf = p.id === currentUserId;
                  const disabled = busyId === p.id || isOwner || isSelf;

                  return (
                    <div
                      key={p.id}
                      className="rounded-2xl bg-white/5 border border-white/10 p-3 flex flex-col gap-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <VideoVipFrame
                            src={p.avatar_url}
                            name={p.username}
                            svipLevel={p.svip_level}
                            vipLevel={p.vip_level}
                            equippedFrame={p.equipped_frame}
                            selectedFrameId={p.selected_frame_id}
                            frameEquipped={p.frame_equipped !== 0}
                            size="xs"
                            showBadge={false}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-extrabold text-white truncate">{p.username}</span>
                              {isOwner && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[9px] font-black">
                                  HOST
                                </span>
                              )}
                              {p.roomRole && p.roomRole !== 'owner' && (
                                <span className="px-1.5 py-0.5 rounded bg-violet-500/30 text-violet-200 text-[9px] font-bold uppercase">
                                  {p.roomRole}
                                </span>
                              )}
                              {p.isSeated ? (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold">
                                  Mic #{p.seatNumber} {p.isMuted ? '(Muted)' : ''}
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-white/10 text-slate-300 text-[9px] font-semibold">
                                  Listener
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              ID:{p.unique_uid} • Lv.{p.user_level}
                            </div>
                          </div>
                        </div>
                      </div>

                      {!isOwner && !isSelf && (() => {
                        const isSvipProtected = Number(p.svip_level || 0) >= 5;
                        return (
                        <div className="space-y-1.5">
                          {isSvipProtected && (
                            <div className="px-2 py-1 rounded-lg bg-amber-400/15 border border-amber-400/35 text-[9.5px] font-extrabold text-amber-200 flex items-center justify-center gap-1">
                              <Shield className="w-3 h-3 text-amber-300" />
                              <span>SVIP {p.svip_level} Protected — Cannot Kick or Mute</span>
                            </div>
                          )}
                          <div className="grid grid-cols-5 gap-1">
                            <button
                              type="button"
                              disabled={!p.isSeated || busyId === p.id || isSvipProtected}
                              onClick={() => handleMuteToggle(p)}
                              className="py-1.5 px-1 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 text-[10px] font-bold text-slate-100 flex items-center justify-center gap-1"
                            >
                              {p.isMuted ? <Mic className="w-3 h-3 text-emerald-300" /> : <MicOff className="w-3 h-3 text-amber-300" />}
                              <span>{p.isMuted ? 'Unmute' : 'Mute'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={!p.isSeated || disabled || isSvipProtected}
                              onClick={() => handleKick(p, 'seat')}
                              className="py-1.5 px-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-35 text-[10px] font-bold text-amber-200 flex items-center justify-center gap-1"
                            >
                              <UserMinus className="w-3 h-3" />
                              <span>Off Mic</span>
                            </button>

                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => handleToggleAdmin(p)}
                              className="py-1.5 px-1 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 disabled:opacity-35 text-[10px] font-bold text-violet-200 flex items-center justify-center gap-1"
                            >
                              <Shield className="w-3 h-3" />
                              <span>{p.roomRole === 'admin' ? 'Unadmin' : 'Admin'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={disabled || isSvipProtected}
                              onClick={() => handleKick(p, 'room')}
                              className="col-span-2 py-1.5 px-1 rounded-xl bg-orange-500/25 hover:bg-orange-500/35 disabled:opacity-35 text-[10px] font-extrabold text-orange-200 flex items-center justify-center gap-1"
                            >
                              <DoorOpen className="w-3 h-3" />
                              <span>Kick (24h)</span>
                            </button>
                          </div>
                        </div>
                        );
                      })()}
                    </div>
                  );
                })
              )}
            </>
          ) : tab === 'banned' ? (
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!banUidInput.trim()) return;
                  handleBan(banUidInput.trim(), banUidInput.trim(), banReasonInput.trim() || undefined);
                }}
                className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2"
              >
                <div className="text-[11px] font-extrabold text-orange-200">Kick User from Room (24 Hours Only)</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={banUidInput}
                    onChange={(e) => setBanUidInput(e.target.value)}
                    placeholder="User ID (e.g. 10052551)"
                    className="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-extrabold flex items-center gap-1"
                  >
                    <DoorOpen className="w-3.5 h-3.5" /> Kick 24h
                  </button>
                </div>
                <input
                  type="text"
                  value={banReasonInput}
                  onChange={(e) => setBanReasonInput(e.target.value)}
                  placeholder="Optional reason (e.g. Spamming / Disrespect)"
                  className="w-full px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-[11px] text-slate-200"
                />
              </form>

              {blocked.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">No users are currently kicked (24h) from this room.</div>
              ) : (
                blocked.map((b) => (
                  <div
                    key={b.user_id}
                    className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <UserAvatar src={b.avatar_url} name={b.username} className="w-9 h-9" />
                      <div>
                        <div className="text-xs font-bold text-white">{b.username}</div>
                        <div className="text-[10px] text-slate-400">ID:{b.unique_uid}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === b.user_id}
                      onClick={() => handleUnban(b.user_id, b.username)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-xs font-extrabold text-emerald-200"
                    >
                      Unban
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : tab === 'staff' ? (
            <div className="space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!staffUidInput.trim()) return;
                  setErrorMsg('');
                  try {
                    const res = await api.setRoomRole(room.id, staffUidInput.trim(), staffRoleType);
                    onUpdatedRoom(res.room);
                    setStaffUidInput('');
                    setStatusMsg('Room staff role updated.');
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Unable to update staff role');
                  }
                }}
                className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2"
              >
                <div className="text-[11px] font-extrabold text-violet-200 flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5" /> Assign Room Admin / Moderator
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={staffUidInput}
                    onChange={(e) => setStaffUidInput(e.target.value)}
                    placeholder="User ID (e.g. 10052552)"
                    className="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
                  />
                  <select
                    value={staffRoleType}
                    onChange={(e) => setStaffRoleType(e.target.value as 'admin' | 'moderator')}
                    className="px-2.5 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
                  >
                    <option value="admin">Admin</option>
                    <option value="moderator">Moderator</option>
                  </select>
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-amber-400 text-black text-xs font-extrabold"
                  >
                    Add
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {room.roles.map((r) => (
                  <div
                    key={r.userId}
                    className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{r.username}</div>
                      <div className="text-[10px] text-slate-400">ID:{r.uniqueUid}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-extrabold uppercase">
                        {r.role}
                      </span>
                      {r.role !== 'owner' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.setRoomRole(room.id, r.userId, 'remove');
                              onUpdatedRoom(res.room);
                              setStatusMsg(`Removed ${r.username} from staff.`);
                            } catch (err) {
                              setErrorMsg(err instanceof Error ? err.message : 'Unable to remove role');
                            }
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
          ) : (
            <div className="space-y-2">
              {kicks.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">No kick or ban activity logged yet.</div>
              ) : (
                kicks.map((k) => (
                  <div
                    key={k.id}
                    className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">
                        {k.username} <span className="text-slate-400">(ID:{k.unique_uid})</span>
                      </div>
                      <div className="text-[11px] text-rose-300">{k.reason}</div>
                    </div>
                    <div className="text-[10px] text-slate-400 shrink-0">
                      {new Date(k.created_at).toLocaleTimeString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
