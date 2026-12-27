import React, { useEffect, useState } from 'react';
import {
  X,
  Search,
  Shield,
  Ban,
  CheckCircle2,
  Trash2,
  Globe,
  UserCheck,
  Sparkles,
  BadgeCheck,
  Headphones,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api';
import { COUNTRIES, UserProfile } from '../types';
import { UserAvatar } from './MediaFallback';
import {
  CustomUidPlate,
  SuperAdminIdTag,
  AdminIdTag,
  OfficialIdTag,
  CsIdTag,
  CoinSellerIdTag,
} from './VideoVipFrame';

interface SuperAdminConsoleModalProps {
  onClose: () => void;
}

export const SuperAdminConsoleModal: React.FC<SuperAdminConsoleModalProps> = ({ onClose }) => {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<UserProfile | null>(null);
  const [busyAction, setBusyAction] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [editCountry, setEditCountry] = useState('Pakistan');
  const [editGender, setEditGender] = useState<'Male' | 'Female' | 'Other'>('Male');

  const runSearch = async (q = query) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.superAdminConsoleSearch(q.trim());
      setUsers(res.users || []);
      if (selected) {
        const refreshed = (res.users || []).find((u) => u.id === selected.id);
        if (refreshed) {
          setSelected(refreshed);
          setEditCountry(refreshed.country || 'Pakistan');
          setEditGender((refreshed.gender as 'Male' | 'Female' | 'Other') || 'Male');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runSearch('');
  }, []);

  const selectUser = (u: UserProfile) => {
    setSelected(u);
    setEditCountry(u.country || 'Pakistan');
    setEditGender((u.gender as 'Male' | 'Female' | 'Other') || 'Male');
    setNotice('');
    setError('');
  };

  const applyUpdatedUser = (updated: UserProfile, msg: string) => {
    setSelected(updated);
    setEditCountry(updated.country || 'Pakistan');
    setEditGender((updated.gender as 'Male' | 'Female' | 'Other') || 'Male');
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    setNotice(msg);
    setError('');
  };

  const handleAction = async (key: string, fn: () => Promise<{ user: UserProfile; message?: string }>, fallbackMsg: string) => {
    if (!selected) return;
    setBusyAction(key);
    setNotice('');
    setError('');
    try {
      const res = await fn();
      applyUpdatedUser(res.user, res.message || fallbackMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyAction('');
    }
  };

  const isBanned = Boolean(selected?.isBanned);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3">
      <div className="w-full max-w-lg max-h-[92vh] overflow-hidden rounded-3xl bg-gradient-to-b from-[#170933] via-[#100626] to-[#0a041a] border border-amber-400/35 shadow-[0_24px_60px_rgba(0,0,0,0.85)] flex flex-col">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 bg-gradient-to-r from-purple-950/90 via-fuchsia-950/60 to-amber-950/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-500 to-fuchsia-600 flex items-center justify-center shadow-lg shrink-0">
              <Shield className="w-5 h-5 text-slate-950" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-display font-black text-sm text-white truncate">
                  Admin Console Panel
                </h3>
                <SuperAdminIdTag size="xs" />
              </div>
              <p className="text-[10.5px] text-amber-200/80 font-semibold truncate">
                Ban 48h · Unban · Official · CS Frame · DP · Region & Gender
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 transition shrink-0"
            aria-label="Close Admin Console"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query);
          }}
          className="px-4 pt-3 pb-2.5 border-b border-white/10 flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search user by ID, name, or email..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 font-black text-xs hover:brightness-110 transition shrink-0 flex items-center gap-1"
          >
            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Search'}
          </button>
        </form>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {notice && (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-bold">
              {error}
            </div>
          )}

          {/* Selected User Control Card */}
          {selected && (
            <div className="rounded-2xl bg-white/[0.06] border border-amber-400/35 p-3.5 space-y-3.5">
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={selected.avatarUrl}
                  name={selected.username}
                  className="w-14 h-14 rounded-full border-2 border-amber-300/70 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-display font-black text-sm text-white truncate">
                      {selected.username}
                    </span>
                    {selected.superAdminBadge && <SuperAdminIdTag size="xs" />}
                    {selected.adminBadge && <AdminIdTag size="xs" />}
                    {selected.officialBadgeActive && <OfficialIdTag size="xs" />}
                    {selected.csBadgeActive && <CsIdTag size="xs" />}
                    {selected.coinSellerBadge && <CoinSellerIdTag size="xs" />}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[11px] text-slate-300">
                    <CustomUidPlate
                      uid={selected.uniqueUid}
                      isCustomUid={selected.isCustomUid}
                      size="xs"
                      normalClassName="text-amber-300 font-bold"
                    />
                    <span className="text-slate-400">·</span>
                    <span>{selected.country || 'Pakistan'}</span>
                    <span className="text-slate-400">·</span>
                    <span>{selected.gender || 'Male'}</span>
                    {isBanned && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/30 border border-rose-400/50 text-rose-200 text-[9.5px] font-black">
                        BANNED
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Moderation & Role Quick Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    handleAction(
                      'ban48',
                      () => api.superAdminConsoleBan48h(selected.id, 'Super Admin 48h Ban'),
                      'User banned for 48 hours'
                    )
                  }
                  className="px-3 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-[11px] font-black flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  <Ban className="w-3.5 h-3.5" />
                  {busyAction === 'ban48' ? 'Banning...' : 'Ban 48 Hours'}
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    handleAction(
                      'unban',
                      () => api.superAdminConsoleUnban(selected.id),
                      'User unbanned'
                    )
                  }
                  className="px-3 py-2.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {busyAction === 'unban' ? 'Unbanning...' : 'Unban Account'}
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    handleAction(
                      'official',
                      () => api.superAdminConsoleSetOfficial(selected.id, !selected.officialBadgeActive),
                      selected.officialBadgeActive ? 'Official ID revoked' : 'Official 2-Digit ID granted'
                    )
                  }
                  className={`px-3 py-2.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition disabled:opacity-50 ${
                    selected.officialBadgeActive
                      ? 'bg-sky-500/25 border border-sky-400/50 text-sky-200 hover:bg-sky-500/35'
                      : 'bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:brightness-110'
                  }`}
                >
                  <BadgeCheck className="w-3.5 h-3.5" />
                  {busyAction === 'official'
                    ? 'Updating...'
                    : selected.officialBadgeActive
                    ? 'Revoke Official ID'
                    : 'Grant Official ID'}
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    handleAction(
                      'cs',
                      () => api.superAdminConsoleSetCsFrame(selected.id, !selected.csBadgeActive),
                      selected.csBadgeActive ? 'CS Frame removed' : 'CS 2-Digit ID & Frame granted'
                    )
                  }
                  className={`px-3 py-2.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition disabled:opacity-50 ${
                    selected.csBadgeActive
                      ? 'bg-purple-500/25 border border-purple-400/50 text-purple-200 hover:bg-purple-500/35'
                      : 'bg-gradient-to-r from-purple-500 to-fuchsia-600 text-white hover:brightness-110'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5" />
                  {busyAction === 'cs'
                    ? 'Updating...'
                    : selected.csBadgeActive
                    ? 'Remove CS Frame'
                    : 'Grant CS & Frame'}
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    handleAction(
                      'removedp',
                      () => api.superAdminConsoleRemoveDp(selected.id),
                      'User DP removed'
                    )
                  }
                  className="col-span-2 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-[11px] font-black flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {busyAction === 'removedp' ? 'Removing DP...' : 'Remove User DP (Reset to Default)'}
                </button>
              </div>

              {/* Country / Region & Gender Controls */}
              <div className="pt-2.5 border-t border-white/10 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1 flex items-center gap-1">
                      <Globe className="w-3 h-3 text-amber-300" />
                      Country / Region
                    </label>
                    <select
                      value={editCountry}
                      onChange={(e) => setEditCountry(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#1a0d38] border border-white/20 text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c} value={c} className="bg-[#14082b] text-white">
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-fuchsia-300" />
                      Gender
                    </label>
                    <select
                      value={editGender}
                      onChange={(e) => setEditGender(e.target.value as 'Male' | 'Female' | 'Other')}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#1a0d38] border border-white/20 text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="Male" className="bg-[#14082b] text-white">Male</option>
                      <option value="Female" className="bg-[#14082b] text-white">Female</option>
                      <option value="Other" className="bg-[#14082b] text-white">Other</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    handleAction(
                      'profile',
                      () =>
                        api.superAdminConsoleUpdateProfile(selected.id, {
                          country: editCountry,
                          gender: editGender,
                        }),
                      'Country & Gender updated'
                    )
                  }
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-slate-950 font-black text-xs hover:brightness-110 transition disabled:opacity-50"
                >
                  {busyAction === 'profile' ? 'Saving...' : 'Save Region & Gender'}
                </button>
              </div>
            </div>
          )}

          {/* User Search Results List */}
          <div className="space-y-1.5">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Users ({users.length})
            </p>
            {users.length === 0 && !loading ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No matching users found.
              </div>
            ) : (
              users.map((u) => {
                const isSel = selected?.id === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => selectUser(u)}
                    className={`w-full p-2.5 rounded-2xl border flex items-center gap-2.5 text-left transition ${
                      isSel
                        ? 'bg-amber-500/15 border-amber-400/70'
                        : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                    }`}
                  >
                    <UserAvatar
                      src={u.avatarUrl}
                      name={u.username}
                      className="w-10 h-10 rounded-full border border-white/20 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-xs font-extrabold text-white truncate">
                          {u.username}
                        </span>
                        {u.superAdminBadge && <SuperAdminIdTag size="xs" />}
                        {u.adminBadge && <AdminIdTag size="xs" />}
                        {u.officialBadgeActive && <OfficialIdTag size="xs" />}
                        {u.csBadgeActive && <CsIdTag size="xs" />}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-400">
                        <span className="text-amber-300 font-bold">ID: {u.uniqueUid}</span>
                        <span>·</span>
                        <span>{u.country || 'Pakistan'}</span>
                        <span>·</span>
                        <span>{u.gender || 'Male'}</span>
                      </div>
                    </div>
                    {u.isBanned && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/30 text-rose-200 text-[9px] font-black shrink-0">
                        BANNED
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
