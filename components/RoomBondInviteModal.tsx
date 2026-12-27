import React, { useEffect, useMemo, useState } from 'react';
import { Check, Heart, Loader2, Plus, Search, Send, Trash2, Users, X } from 'lucide-react';
import { api } from '../services/api';
import { CompactUser, CpRelation, UserProfile } from '../types';

export interface BondCandidate {
  id: string;
  uniqueUid: string;
  username: string;
  avatarUrl: string;
  svipLevel?: number;
  userLevel?: number;
  inRoom?: boolean;
}

interface RoomBondInviteModalProps {
  isOpen: boolean;
  initialType: 'cp' | 'friend';
  currentUser: UserProfile;
  initialTarget?: BondCandidate | null;
  roomCandidates?: BondCandidate[];
  onClose: () => void;
  onChanged?: () => void;
  onToast?: (msg: string) => void;
}

export const RoomBondInviteModal: React.FC<RoomBondInviteModalProps> = ({
  isOpen,
  initialType,
  currentUser,
  initialTarget = null,
  roomCandidates = [],
  onClose,
  onChanged,
  onToast,
}) => {
  const [activeType, setActiveType] = useState<'cp' | 'friend'>(initialType);
  const [selectedTarget, setSelectedTarget] = useState<BondCandidate | null>(
    initialTarget && initialTarget.id !== currentUser.id ? initialTarget : null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [relations, setRelations] = useState<CpRelation[]>([]);
  const [serverCandidates, setServerCandidates] = useState<CompactUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadCpData = async () => {
    setLoading(true);
    try {
      const res = await api.getCpSpace();
      setRelations(res.relations || []);
      setServerCandidates(res.candidates || []);
    } catch {
      // Keep room candidates usable even if initial fetch fails
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setActiveType(initialType);
    setSelectedTarget(initialTarget && initialTarget.id !== currentUser.id ? initialTarget : null);
    setSearchQuery('');
    setFeedback(null);
    void loadCpData();
  }, [isOpen, initialType, initialTarget?.id, currentUser.id]);

  // Merge room participants (prioritized first) + server candidates, deduplicated
  const mergedCandidates = useMemo(() => {
    const map = new Map<string, BondCandidate>();
    for (const rc of roomCandidates) {
      if (!rc.id || rc.id === currentUser.id) continue;
      map.set(rc.id, { ...rc, inRoom: true });
    }
    if (initialTarget && initialTarget.id !== currentUser.id && !map.has(initialTarget.id)) {
      map.set(initialTarget.id, { ...initialTarget, inRoom: true });
    }
    for (const sc of serverCandidates) {
      if (!sc.id || sc.id === currentUser.id || map.has(sc.id)) continue;
      map.set(sc.id, {
        id: sc.id,
        uniqueUid: sc.unique_uid,
        username: sc.username,
        avatarUrl: sc.avatar_url,
        svipLevel: sc.svip_level || 0,
        userLevel: sc.user_level || 1,
        inRoom: false,
      });
    }
    return Array.from(map.values());
  }, [roomCandidates, serverCandidates, initialTarget, currentUser.id]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return mergedCandidates.slice(0, 24);
    return mergedCandidates
      .filter(
        (u) =>
          u.username.toLowerCase().includes(q) ||
          String(u.uniqueUid || '').toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [mergedCandidates, searchQuery]);

  const incomingInvites = useMemo(
    () =>
      relations.filter(
        (r) => r.status === 'pending' && String(r.user_b) === String(currentUser.id)
      ),
    [relations, currentUser.id]
  );

  const sentInvites = useMemo(
    () =>
      relations.filter(
        (r) =>
          r.status === 'pending' &&
          String(r.user_a) === String(currentUser.id) &&
          r.type === activeType
      ),
    [relations, currentUser.id, activeType]
  );

  if (!isOpen) return null;

  const isCp = activeType === 'cp';

  const handleSendInvite = async (explicitQuery?: string, explicitLabel?: string) => {
    const query = (explicitQuery || selectedTarget?.uniqueUid || selectedTarget?.id || searchQuery).trim();
    if (!query) {
      setFeedback({ kind: 'err', text: 'Select a user or enter a User ID first.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.inviteCp(query, activeType);
      const label = explicitLabel || selectedTarget?.username || query;
      const msg =
        activeType === 'cp'
          ? `CP invitation sent to ${label}! 💖`
          : `Best Friend invitation sent to ${label}! ✨`;
      setFeedback({ kind: 'ok', text: msg });
      onToast?.(msg);
      await loadCpData();
      onChanged?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send invitation';
      setFeedback({ kind: 'err', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (relId: string, action: 'accept' | 'decline', relType: string) => {
    setRespondingId(relId);
    setFeedback(null);
    try {
      await api.respondCp(relId, action);
      const msg =
        action === 'accept'
          ? relType === 'cp'
            ? 'CP bond accepted! 💖'
            : 'Best Friend bond accepted! ✨'
          : 'Invitation declined.';
      setFeedback({ kind: 'ok', text: msg });
      onToast?.(msg);
      await loadCpData();
      onChanged?.();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to respond to invitation',
      });
    } finally {
      setRespondingId(null);
    }
  };

  const handleCancelSent = async (relId: string) => {
    setRespondingId(relId);
    try {
      await api.removeCp(relId);
      setFeedback({ kind: 'ok', text: 'Pending invitation cancelled.' });
      await loadCpData();
      onChanged?.();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to cancel invitation',
      });
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-w-md w-full max-h-[86dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white text-slate-900 shadow-2xl overflow-hidden">
        {/* Header + Dual Preview Banner (One Side ALWAYS Our Own DP & ID) */}
        <div
          className={`relative px-4 pt-4 pb-5 text-white shrink-0 ${
            isCp
              ? 'bg-gradient-to-br from-[#ea3d88] via-[#d9357b] to-[#ec5b9f]'
              : 'bg-gradient-to-br from-[#3b82f6] via-[#598ce8] to-[#74a4f7]'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5 bg-black/20 p-1 rounded-full">
              <button
                type="button"
                onClick={() => {
                  setActiveType('cp');
                  setFeedback(null);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition ${
                  isCp ? 'bg-white text-rose-600 shadow-sm' : 'text-white/90 hover:text-white'
                }`}
              >
                💖 CP Invite
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveType('friend');
                  setFeedback(null);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition ${
                  !isCp ? 'bg-white text-blue-600 shadow-sm' : 'text-white/90 hover:text-white'
                }`}
              >
                ✨ Best Friend
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full bg-black/25 hover:bg-black/40 text-white"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Dual Side Card: Left = ALWAYS Our Own DP & ID | Right = Invited User */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-black/15 rounded-2xl px-3 py-3 border border-white/20">
            {/* LEFT SIDE: Current User (Hamari DP & ID) */}
            <div className="flex flex-col items-center min-w-0">
              <div className="relative">
                <div className="w-14 h-14 rounded-full p-[2px] bg-gradient-to-b from-amber-200 to-white shadow-lg">
                  <img
                    src={
                      currentUser.avatarUrl ||
                      'https://api.dicebear.com/9.x/avataaars/svg?seed=me'
                    }
                    alt={currentUser.username}
                    className="w-full h-full rounded-full object-cover"
                  />
                </div>
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full bg-amber-300 text-[#6d3706] text-[8px] font-black shadow">
                  YOU
                </span>
              </div>
              <span className="mt-2 text-[11px] font-extrabold text-white truncate max-w-[104px]">
                {currentUser.username}
              </span>
              <span className="text-[9px] font-bold text-white/85 bg-black/25 px-2 py-0.5 rounded-full mt-0.5">
                ID: {currentUser.uniqueUid}
              </span>
            </div>

            {/* CENTER BOND EMBLEM */}
            <div className="flex flex-col items-center justify-center">
              <div className="w-10 h-10 rounded-full bg-white/20 border border-white/50 flex items-center justify-center shadow-lg">
                {isCp ? (
                  <Heart className="w-5 h-5 text-white fill-pink-200" />
                ) : (
                  <span className="text-xs font-black text-amber-200">BF</span>
                )}
              </div>
              <span className="mt-1 text-[9px] font-black uppercase tracking-wider text-amber-100">
                {isCp ? 'CP Bond' : 'Bestie'}
              </span>
            </div>

            {/* RIGHT SIDE: Selected Target User */}
            {selectedTarget ? (
              <div className="flex flex-col items-center min-w-0">
                <div className="relative">
                  <div className="w-14 h-14 rounded-full p-[2px] bg-white shadow-lg">
                    <img
                      src={
                        selectedTarget.avatarUrl ||
                        'https://api.dicebear.com/9.x/avataaars/svg?seed=target'
                      }
                      alt={selectedTarget.username}
                      className="w-full h-full rounded-full object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTarget(null)}
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black/60 text-white flex items-center justify-center"
                    aria-label="Clear target"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
                <span className="mt-2 text-[11px] font-extrabold text-white truncate max-w-[104px]">
                  {selectedTarget.username}
                </span>
                <span className="text-[9px] font-bold text-white/85 bg-black/25 px-2 py-0.5 rounded-full mt-0.5">
                  ID: {selectedTarget.uniqueUid}
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center min-w-0">
                <div className="w-14 h-14 rounded-full bg-white/20 border-2 border-dashed border-white/75 flex items-center justify-center text-white">
                  <Plus className="w-6 h-6" />
                </div>
                <span className="mt-2 text-[11px] font-bold text-white/95 text-center">
                  Select User
                </span>
                <span className="text-[9px] text-white/75 mt-0.5">Pick below</span>
              </div>
            )}
          </div>

          {/* Primary Send Button */}
          <button
            type="button"
            disabled={submitting || (!selectedTarget && !searchQuery.trim())}
            onClick={() => void handleSendInvite()}
            className="mt-3 w-full py-2.5 rounded-2xl bg-gradient-to-b from-[#fff7dc] via-[#f9d488] to-[#eba947] text-[#6d3706] font-extrabold text-xs shadow-md flex items-center justify-center gap-1.5 disabled:opacity-55 active:scale-[0.99] transition"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              {selectedTarget
                ? isCp
                  ? `Send CP Invite to ${selectedTarget.username}`
                  : `Send Best Friend Invite to ${selectedTarget.username}`
                : isCp
                ? 'Send CP Invite'
                : 'Send Best Friend Invite'}
            </span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          {feedback && (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-bold border ${
                feedback.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Incoming Pending Invites (Accept / Decline live right here!) */}
          {incomingInvites.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-600">
                Incoming Invitations ({incomingInvites.length})
              </div>
              {incomingInvites.map((rel) => (
                <div
                  key={rel.id}
                  className="rounded-2xl border border-rose-200 bg-rose-50/70 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={
                        rel.avatar_a ||
                        'https://api.dicebear.com/9.x/avataaars/svg?seed=inviter'
                      }
                      alt={rel.name_a}
                      className="w-10 h-10 rounded-full object-cover border border-white shadow-sm shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 truncate">
                        {rel.name_a}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        ID: {rel.uid_a} •{' '}
                        <span className="text-rose-600 font-bold">
                          {rel.type === 'cp' ? 'CP Invite 💖' : 'Best Friend ✨'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={respondingId === rel.id}
                      onClick={() => void handleRespond(rel.id, 'accept', rel.type)}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-500 text-white text-[10px] font-extrabold flex items-center gap-1 shadow-sm"
                    >
                      <Check className="w-3 h-3" /> Accept
                    </button>
                    <button
                      type="button"
                      disabled={respondingId === rel.id}
                      onClick={() => void handleRespond(rel.id, 'decline', rel.type)}
                      className="p-1.5 rounded-xl bg-slate-200 text-slate-600"
                      aria-label="Decline"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Sent Pending Invites */}
          {sentInvites.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Sent Pending ({sentInvites.length})
              </div>
              {sentInvites.map((rel) => (
                <div
                  key={rel.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={rel.avatar_b || 'https://api.dicebear.com/9.x/avataaars/svg?seed=sent'}
                      alt={rel.name_b}
                      className="w-8 h-8 rounded-full object-cover"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">{rel.name_b}</div>
                      <div className="text-[10px] text-amber-600 font-semibold">
                        ID: {rel.uid_b} • Waiting for accept
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={respondingId === rel.id}
                    onClick={() => void handleCancelSent(rel.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Cancel Invite"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Search User by ID or Name */}
          <div className="space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Choose User to Invite</span>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by User ID or Username..."
                className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-rose-400"
              />
            </div>

            {loading && mergedCandidates.length === 0 ? (
              <div className="py-6 flex items-center justify-center text-slate-400 text-xs gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading users...
              </div>
            ) : filteredCandidates.length > 0 ? (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                {filteredCandidates.map((cand) => {
                  const isSelected = selectedTarget?.id === cand.id;
                  return (
                    <div
                      key={cand.id}
                      onClick={() => {
                        setSelectedTarget(cand);
                        setFeedback(null);
                      }}
                      className={`rounded-2xl px-2.5 py-2 border flex items-center justify-between gap-2 cursor-pointer transition ${
                        isSelected
                          ? isCp
                            ? 'bg-rose-50 border-rose-400'
                            : 'bg-sky-50 border-sky-400'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={
                            cand.avatarUrl ||
                            'https://api.dicebear.com/9.x/avataaars/svg?seed=cand'
                          }
                          alt={cand.username}
                          className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold text-slate-900 truncate">
                              {cand.username}
                            </span>
                            {cand.inRoom && (
                              <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-700 text-[9px] font-extrabold shrink-0">
                                In Room
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-semibold text-slate-500">
                            ID: {cand.uniqueUid}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTarget(cand);
                          void handleSendInvite(cand.uniqueUid || cand.id, cand.username);
                        }}
                        className={`px-3 py-1.5 rounded-full text-[10px] font-extrabold shrink-0 shadow-sm active:scale-95 transition ${
                          isCp
                            ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white'
                            : 'bg-gradient-to-b from-[#fff5d6] via-[#f9d387] to-[#ebae52] text-[#7a3f06] border border-amber-300'
                        }`}
                      >
                        {isCp ? 'CP Invite' : 'BF Invite'}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-4 text-center space-y-2">
                <div className="text-xs font-semibold text-slate-500">
                  No matching user in list.
                </div>
                {searchQuery.trim() && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSendInvite(searchQuery.trim(), searchQuery.trim())}
                    className="px-4 py-1.5 rounded-full bg-rose-500 text-white text-[11px] font-extrabold"
                  >
                    Send Invite to ID "{searchQuery.trim()}"
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
