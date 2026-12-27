import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Crown,
  Edit3,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Users,
  CheckCircle2,
  X,
  Trophy,
  Gift,
  LogOut,
  TrendingUp,
} from 'lucide-react';
import { api } from '../services/api';
import {
  COUNTRIES,
  FamilyItem,
  FamilyMemberItem,
  FamilyWeeklyRankingResponse,
  UserProfile,
} from '../types';
import { UserAvatar } from './MediaFallback';
import { readImageFileAsDataUrl } from '../utils/imagePicker';

const COUNTRY_FLAG_MAP: Record<string, string> = {
  Pakistan: '🇵🇰',
  India: '🇮🇳',
  UAE: '🇦🇪',
  'Saudi Arabia': '🇸🇦',
  UK: '🇬🇧',
  USA: '🇺🇸',
  Canada: '🇨🇦',
  Turkey: '🇹🇷',
  Bangladesh: '🇧🇩',
  Egypt: '🇪🇬',
  Qatar: '🇶🇦',
  Oman: '🇴🇲',
  Kuwait: '🇰🇼',
  Bahrain: '🇧🇭',
  Malaysia: '🇲🇾',
  Indonesia: '🇮🇩',
  Germany: '🇩🇪',
  France: '🇫🇷',
  Australia: '🇦🇺',
};

function getFamilyFlag(country?: string | null): string {
  const clean = String(country || 'Pakistan').trim();
  return COUNTRY_FLAG_MAP[clean] || '🇵🇰';
}

interface FamilyScreenProps {
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onBack: () => void;
}

export const FamilyScreen: React.FC<FamilyScreenProps> = ({
  user,
  onUpdateUser,
  onBack,
}) => {
  const [subTab, setSubTab] = useState<'dashboard' | 'members' | 'ranking'>('dashboard');
  const [families, setFamilies] = useState<FamilyItem[]>([]);
  const [myMembers, setMyMembers] = useState<FamilyMemberItem[]>([]);
  const [weeklyData, setWeeklyData] = useState<FamilyWeeklyRankingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCountry, setNewCountry] = useState(user.country || 'Pakistan');
  const [newAvatarDataUrl, setNewAvatarDataUrl] = useState('');
  const [uploadingDp, setUploadingDp] = useState(false);
  const [togglingAdminId, setTogglingAdminId] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCountry, setEditCountry] = useState(user.country || 'Pakistan');
  const [savingEdit, setSavingEdit] = useState(false);
  const familyDpInputRef = useRef<HTMLInputElement | null>(null);
  const createDpInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadFamilies = async (q = '') => {
    try {
      const [res, rankRes] = await Promise.all([
        api.getFamilies(q),
        api.getFamilyWeeklyRanking().catch(() => null),
      ]);
      setFamilies(res.families);
      setMyMembers(res.myMembers);
      if (rankRes) setWeeklyData(rankRes);
      onUpdateUser(res.user);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFamilies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleJoin = async (famId: string) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.joinFamily(famId);
      onUpdateUser(res.user);
      setStatusMsg('Joined Family successfully.');
      loadFamilies(searchQ);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join family');
    }
  };

  const handleLeave = async () => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.leaveFamily();
      onUpdateUser(res.user);
      setStatusMsg('Left family.');
      if (subTab === 'members') setSubTab('dashboard');
      loadFamilies(searchQ);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to leave family');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await api.createFamily(newName, newDesc, newAvatarDataUrl || undefined, newCountry);
      onUpdateUser(res.user);
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      setNewAvatarDataUrl('');
      setStatusMsg(`Family created (${res.code}).`);
      loadFamilies();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create family');
    }
  };

  const handlePickCreateDp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file, { maxDimension: 900, quality: 0.88 });
      setNewAvatarDataUrl(dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read image');
    }
  };

  const handleUploadFamilyDp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !myFamily) return;
    setErrorMsg('');
    setStatusMsg('');
    setUploadingDp(true);
    try {
      const dataUrl = await readImageFileAsDataUrl(file, { maxDimension: 900, quality: 0.88 });
      const res = await api.uploadFamilyAvatar(myFamily.id, dataUrl);
      setFamilies((prev) =>
        prev.map((f) => (f.id === myFamily.id ? { ...f, avatar_url: res.avatarUrl } : f))
      );
      setStatusMsg('Family DP updated successfully.');
      await loadFamilies(searchQ);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload Family DP');
    } finally {
      setUploadingDp(false);
    }
  };

  const handleSaveFamilyEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myFamily) return;
    setErrorMsg('');
    setStatusMsg('');
    setSavingEdit(true);
    try {
      await api.updateFamilyDetails(myFamily.id, editName, editDesc, editCountry);
      setEditOpen(false);
      setStatusMsg('Family details updated.');
      await loadFamilies(searchQ);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update family details');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleFamilyAdmin = async (member: FamilyMemberItem) => {
    if (!myFamily || togglingAdminId) return;
    const makeAdmin = member.role !== 'admin';
    setErrorMsg('');
    setStatusMsg('');
    setTogglingAdminId(member.id);
    try {
      const res = await api.setFamilyAdmin(myFamily.id, member.id, makeAdmin);
      setStatusMsg(
        makeAdmin
          ? `${member.username} is now a Family Admin (${res.adminCount}/8).`
          : `${member.username} removed from Family Admins (${res.adminCount}/8).`
      );
      await loadFamilies(searchQ);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update family admin role');
    } finally {
      setTogglingAdminId(null);
    }
  };

  const handleClaimWeekly = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setClaiming(true);
    try {
      const res = await api.claimFamilyWeeklyReward();
      onUpdateUser(res.user);
      setStatusMsg(
        `Claimed Weekly Rank #${res.rank} reward: +${res.coinsAwarded.toLocaleString()} Coins.`
      );
      await loadFamilies(searchQ);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to claim weekly family reward');
    } finally {
      setClaiming(false);
    }
  };

  const myFamily = families.find((f) => f.id === user.familyId);
  const myMemberRecord = myMembers.find((m) => m.id === user.id);
  const isFamilyOwner = Boolean(myFamily && myFamily.owner_id === user.id);
  const isFamilyAdmin = Boolean(isFamilyOwner || myMemberRecord?.role === 'admin');
  const familyAdminCount = myMembers.filter((m) => m.role === 'admin').length;
  const myRankItem = (weeklyData?.ranking || []).find((r) => r.id === user.familyId);
  const myLevel = myFamily ? Math.min(10, Math.max(1, myFamily.level)) : 1;
  const myProgressPct = myFamily ? Math.min(100, Math.max(4, myFamily.level_progress_pct ?? myLevel * 10)) : 0;

  // SVG circular level gauge math
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - myProgressPct / 100);

  const rankingList = weeklyData?.ranking || [];
  const topThree = [rankingList[1], rankingList[0], rankingList[2]].filter(Boolean);
  const prizeTiers = weeklyData?.tiers || [
    { rank: 1, label: 'Rank #1', rewardCoins: 5_000_000 },
    { rank: 2, label: 'Rank #2', rewardCoins: 2_500_000 },
    { rank: 3, label: 'Rank #3', rewardCoins: 1_300_000 },
  ];

  const formatCompactCoins = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    return n.toLocaleString();
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-10 text-slate-900">
      {/* Compact Top App Bar */}
      <header className="flex items-center justify-between gap-4 pt-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="min-h-[44px] min-w-[44px] rounded-2xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center transition-colors shadow-xs"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <h1 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 truncate">
          Family Dashboard
        </h1>

        {!isFamilyOwner ? (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-2xl bg-gradient-to-r from-[#1a0b38] to-[#0f172a] hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition shadow-sm border border-amber-400/35"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            <span>Create Family</span>
          </button>
        ) : (
          <span className="px-3 py-2 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0">
            <Crown className="w-3.5 h-3.5 text-amber-500" />
            <span>Owner</span>
          </span>
        )}
      </header>

      {/* Feedback & Error Notices */}
      {statusMsg && (
        <div className="px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Primary Focal Anchor: My Family Command Hero OR Join/Create Spotlight */}
      {myFamily ? (
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#190c36] via-[#0e152c] to-[#080d1c] border border-amber-400/40 text-white p-5 sm:p-6 shadow-[0_18px_40px_rgba(10,8,30,0.45)] space-y-5">
          <div className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full bg-amber-400/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 w-44 h-44 rounded-full bg-fuchsia-500/15 blur-3xl" />
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative shrink-0">
                <UserAvatar
                  src={myFamily.avatar_url}
                  name={myFamily.name}
                  className="w-16 h-16 rounded-2xl ring-2 ring-amber-400/80 shadow-lg"
                />
                {isFamilyAdmin && (
                  <>
                    <button
                      type="button"
                      disabled={uploadingDp}
                      onClick={() => familyDpInputRef.current?.click()}
                      title="Change Family DP"
                      aria-label="Change Family DP"
                      className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 border-2 border-[#0e152c] flex items-center justify-center shadow-md transition disabled:opacity-60"
                    >
                      <Camera className="w-3.5 h-3.5" />
                    </button>
                    <input
                      ref={familyDpInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadFamilyDp}
                      className="hidden"
                    />
                  </>
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg leading-none shrink-0" title={myFamily.country || 'Pakistan'}>
                    {getFamilyFlag(myFamily.country)}
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white truncate">
                    {myFamily.name}
                  </h2>
                  {isFamilyAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditName(myFamily.name);
                        setEditDesc(myFamily.description || '');
                        setEditCountry(myFamily.country || 'Pakistan');
                        setEditOpen(true);
                      }}
                      title="Edit Family Name, Flag & Bio"
                      aria-label="Edit Family"
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-300 transition shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-300 flex-wrap tabular-nums">
                  <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/45 font-extrabold text-amber-200 text-[10.5px]">
                    Lv.{myLevel}
                  </span>
                  <span className="font-mono text-slate-200">ID {myFamily.code}</span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span>
                    {myFamily.member_count}/{myFamily.max_members} Members
                  </span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className="text-emerald-300 font-semibold">
                    {isFamilyOwner ? 'Owner' : myMemberRecord?.role === 'admin' ? 'Family Admin' : 'Member'}
                  </span>
                </div>
                {myFamily.description && (
                  <p className="text-xs text-slate-400 line-clamp-1 pt-0.5">
                    {myFamily.description}
                  </p>
                )}
                {isFamilyAdmin && (
                  <div className="flex items-center gap-2 pt-1 flex-wrap">
                    <button
                      type="button"
                      disabled={uploadingDp}
                      onClick={() => familyDpInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 transition disabled:opacity-50"
                    >
                      <Camera className="w-3 h-3" />
                      <span>{uploadingDp ? 'Uploading...' : 'Change Family DP'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Level Progress Ring */}
            <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xs font-extrabold text-amber-300 tabular-nums leading-none">
                  L{myLevel}
                </span>
                <span className="text-[9px] text-slate-300 tabular-nums mt-0.5">
                  {myProgressPct}%
                </span>
              </div>
            </div>
          </div>

          {/* 3-Column Tabular KPI Strip */}
          <div className="relative z-10 grid grid-cols-3 gap-2.5 pt-4 border-t border-white/10">
            <div className="p-2.5 rounded-2xl bg-white/[0.06] border border-amber-400/20">
              <div className="text-[10.5px] text-amber-200/80 font-semibold">Family Sending</div>
              <div className="text-base sm:text-lg font-extrabold text-amber-300 tabular-nums mt-0.5">
                🪙 {formatCompactCoins(myFamily.weekly_coins ?? 0)}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl bg-white/[0.06] border border-white/10">
              <div className="text-[10.5px] text-slate-300 font-semibold">Family EXP</div>
              <div className="text-base sm:text-lg font-extrabold text-white tabular-nums mt-0.5">
                {formatCompactCoins(myFamily.exp ?? 0)}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl bg-white/[0.06] border border-emerald-400/20">
              <div className="text-[10.5px] text-emerald-200/80 font-semibold">Weekly Rank</div>
              <div className="text-base sm:text-lg font-extrabold text-emerald-300 tabular-nums mt-0.5">
                {myRankItem ? `#${myRankItem.rank}` : 'Unranked'}
              </div>
            </div>
          </div>

          {/* Level Progress Bar + Action Row */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
              <span>Tier Progression (L1–L10)</span>
              <span>
                {myFamily.next_level_exp
                  ? `${myFamily.exp.toLocaleString()} / ${myFamily.next_level_exp.toLocaleString()} EXP`
                  : 'Max Tier L10 Reached'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
                style={{ width: `${myProgressPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 flex-wrap">
              {weeklyData?.canClaim ? (
                <button
                  type="button"
                  disabled={claiming}
                  onClick={() => void handleClaimWeekly()}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Gift className="w-4 h-4" />
                  <span>{claiming ? 'Claiming...' : 'Claim Weekly Reward'}</span>
                </button>
              ) : (
                <div className="text-[11px] text-slate-400">
                  {weeklyData?.claimedRank
                    ? `Weekly Rank #${weeklyData.claimedRank} reward claimed`
                    : 'Send gifts in live rooms to grow family EXP and weekly rank'}
                </div>
              )}

              {myFamily.owner_id !== user.id && (
                <button
                  type="button"
                  onClick={handleLeave}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave Family</span>
                </button>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl bg-[#0d1321] border border-slate-800 text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
          <div className="space-y-1.5 max-w-lg">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-white">
              Join or Lead a Family
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Team up with room hosts and gifters to climb Levels L1–L10 and compete for up to 5,000,000 Coins in Weekly Family Prizes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors"
          >
            Start Your Family
          </button>
        </section>
      )}

      {/* Segmented Navigation Bar */}
      <nav
        aria-label="Family Dashboard Sections"
        className={`grid ${myFamily ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 rounded-2xl bg-slate-100 border border-slate-200/80`}
      >
        <button
          type="button"
          onClick={() => setSubTab('dashboard')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            subTab === 'dashboard'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          <span>Directory</span>
        </button>
        {myFamily && (
          <button
            type="button"
            onClick={() => setSubTab('members')}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              subTab === 'members'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Members ({myMembers.length})</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubTab('ranking')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            subTab === 'ranking'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          <span>Leaderboard</span>
        </button>
      </nav>

      {/* TAB 1: FAMILY DIRECTORY */}
      {subTab === 'dashboard' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-2xl px-4 min-h-[46px] focus-within:border-slate-400 transition-colors">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => {
                setSearchQ(e.target.value);
                loadFamilies(e.target.value);
              }}
              placeholder="Search by family name or Family ID..."
              className="flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
            />
            {searchQ && (
              <button
                type="button"
                onClick={() => {
                  setSearchQ('');
                  loadFamilies('');
                }}
                aria-label="Clear search"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-500">
              Loading families...
            </div>
          ) : families.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-500">
              No matching families found. Try another search or create a new family.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {families.map((fam) => {
                const isMine = fam.id === user.familyId;
                const famLevel = Math.min(10, Math.max(1, fam.level));
                const pct = Math.min(100, fam.level_progress_pct ?? famLevel * 10);
                return (
                  <div
                    key={fam.id}
                    className={`p-4 rounded-2xl bg-white border transition-colors space-y-3 ${
                      isMine ? 'border-slate-900' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          src={fam.avatar_url}
                          name={fam.name}
                          className="w-12 h-12 rounded-2xl shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                            <span className="shrink-0 text-base leading-none" title={fam.country || 'Pakistan'}>
                              {getFamilyFlag(fam.country)}
                            </span>
                            <span className="truncate">{fam.name}</span>
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap tabular-nums mt-0.5">
                            <span className="font-semibold text-amber-700">L{famLevel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">ID {fam.code}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {fam.member_count}/{fam.max_members}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isMine || isFamilyOwner}
                        onClick={() => handleJoin(fam.id)}
                        className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                          isMine
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                            : isFamilyOwner
                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                        }`}
                      >
                        {isMine ? 'Joined' : isFamilyOwner ? 'Locked' : 'Join'}
                      </button>
                    </div>

                    {fam.description && (
                      <p className="text-xs text-slate-600 line-clamp-1">{fam.description}</p>
                    )}

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>Owner: {fam.owner_name}</span>
                        <span className="font-bold text-amber-700">
                          🪙 Sending: {formatCompactCoins(fam.weekly_coins ?? 0)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-slate-800 to-amber-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MY FAMILY MEMBERS ROSTER */}
      {subTab === 'members' && myFamily && (
        <section className="rounded-3xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {myFamily.name} Roster
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {myMembers.length} of {myFamily.max_members} members · Admins: {familyAdminCount}/8
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700 tabular-nums">
                Admins {familyAdminCount}/8
              </span>
              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                Level L{myLevel}
              </span>
            </div>
          </div>

          {myMembers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No members listed yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {myMembers.map((m) => {
                const isMemberOwner = m.role === 'owner' || m.id === myFamily.owner_id;
                const isMemberAdmin = m.role === 'admin';
                const canPromoteMore = familyAdminCount < 8;
                return (
                  <div
                    key={m.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        src={m.avatar_url}
                        name={m.username}
                        className="w-10 h-10 rounded-full shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate flex items-center gap-1.5">
                          <span className="truncate">{m.username}</span>
                          {isMemberOwner && (
                            <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          )}
                          {!isMemberOwner && isMemberAdmin && (
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {isMemberOwner ? 'Family Owner' : isMemberAdmin ? 'Family Admin' : 'Member'} · Lv.{m.user_level}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isFamilyOwner && !isMemberOwner && (
                        <button
                          type="button"
                          disabled={togglingAdminId === m.id || (!isMemberAdmin && !canPromoteMore)}
                          onClick={() => void handleToggleFamilyAdmin(m)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors disabled:opacity-50 ${
                            isMemberAdmin
                              ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          {togglingAdminId === m.id
                            ? '...'
                            : isMemberAdmin
                            ? 'Remove Admin'
                            : 'Make Admin'}
                        </button>
                      )}
                      <div className="text-xs font-semibold text-slate-700 tabular-nums">
                        Lv.{m.user_level}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: WEEKLY LEADERBOARD & PRIZE PODIUM */}
      {subTab === 'ranking' && (
        <div className="space-y-4">
          {/* Prize Pool Header */}
          <section className="rounded-3xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="font-display text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-amber-600" />
                  <span>Weekly Top 3 Family Prizes</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Week {weeklyData?.weekKey || 'Current'} · Ranked by live room gifting volume
                </p>
              </div>
              {weeklyData?.canClaim && (
                <button
                  type="button"
                  disabled={claiming}
                  onClick={() => void handleClaimWeekly()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Gift className="w-4 h-4" />
                  <span>{claiming ? 'Claiming...' : 'Claim Prize'}</span>
                </button>
              )}
              {weeklyData?.claimedRank && (
                <span className="text-xs font-bold text-emerald-700">
                  Claimed Rank #{weeklyData.claimedRank}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {prizeTiers.map((tier) => (
                <div
                  key={tier.rank}
                  className={`p-3 rounded-2xl border text-center ${
                    tier.rank === 1
                      ? 'bg-amber-50/70 border-amber-300'
                      : tier.rank === 2
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-orange-50/50 border-orange-200'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-700">Rank #{tier.rank}</div>
                  <div className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {formatCompactCoins(tier.rewardCoins)}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {tier.rewardCoins.toLocaleString()} Coins
                  </div>
                </div>
              ))}
            </div>

            {/* Podium Spotlight for Top 3 Active Families */}
            {topThree.length > 0 && (
              <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 items-end">
                {topThree.map((item) => {
                  const isFirst = item.rank === 1;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl p-3 text-center flex flex-col items-center gap-1.5 ${
                        isFirst
                          ? 'bg-[#0d1321] text-white py-4 shadow-md'
                          : 'bg-slate-50 text-slate-900 border border-slate-200'
                      }`}
                    >
                      <span
                        className={`text-xs font-extrabold tabular-nums ${
                          isFirst ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        #{item.rank}
                      </span>
                      <UserAvatar
                        src={item.avatar_url}
                        name={item.name}
                        className={`${isFirst ? 'w-12 h-12 ring-2 ring-amber-400' : 'w-10 h-10'} rounded-2xl`}
                      />
                      <div className="text-xs font-bold truncate max-w-full flex items-center justify-center gap-1">
                        <span>{getFamilyFlag(item.country)}</span>
                        <span className="truncate">{item.name}</span>
                      </div>
                      <div
                        className={`text-[11px] font-extrabold tabular-nums ${
                          isFirst ? 'text-amber-300' : 'text-slate-700'
                        }`}
                      >
                        🪙 {formatCompactCoins(item.weekly_coins)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Tabular Rankings List */}
          <section className="rounded-3xl bg-white border border-slate-200 overflow-hidden">
            {rankingList.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No weekly family rankings yet. Send gifts in rooms to place your family on the board.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {rankingList.map((item) => {
                  const isMine = item.id === user.familyId;
                  return (
                    <div
                      key={item.id}
                      className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 ${
                        isMine ? 'bg-amber-50/50' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 text-center font-mono text-sm font-extrabold tabular-nums shrink-0 ${
                            item.rank === 1
                              ? 'text-amber-600'
                              : item.rank === 2
                              ? 'text-slate-500'
                              : item.rank === 3
                              ? 'text-orange-600'
                              : 'text-slate-400'
                          }`}
                        >
                          {item.rank}
                        </span>
                        <UserAvatar
                          src={item.avatar_url}
                          name={item.name}
                          className="w-10 h-10 rounded-xl shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                            <span className="text-base leading-none shrink-0" title={item.country || 'Pakistan'}>
                              {getFamilyFlag(item.country)}
                            </span>
                            <span className="truncate">{item.name}</span>
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            L{Math.min(10, Math.max(1, item.level))} · ID {item.code} · {item.member_count} members
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-sm font-extrabold text-amber-700">
                          🪙 {item.weekly_coins.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.rewardCoins > 0
                            ? `Sending · Prize ${formatCompactCoins(item.rewardCoins)}`
                            : 'Family Sending'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Create Family Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 text-slate-900 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Create New Family
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              {/* Family DP Picker */}
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => createDpInputRef.current?.click()}
                  className="relative w-16 h-16 rounded-2xl bg-slate-100 border-2 border-dashed border-slate-300 hover:border-slate-500 flex items-center justify-center overflow-hidden shrink-0 transition"
                >
                  {newAvatarDataUrl ? (
                    <img src={newAvatarDataUrl} alt="Family DP Preview" className="w-full h-full object-cover" />
                  ) : (
                    <Camera className="w-6 h-6 text-slate-400" />
                  )}
                </button>
                <input
                  ref={createDpInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickCreateDp}
                  className="hidden"
                />
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-800">Family DP (Photo)</div>
                  <button
                    type="button"
                    onClick={() => createDpInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition"
                  >
                    {newAvatarDataUrl ? 'Change Photo' : 'Select Family DP'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Family Name
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={24}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. RUMI LEGENDS"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Country / Flag
                </label>
                <select
                  value={newCountry}
                  onChange={(e) => setNewCountry(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-900"
                >
                  {COUNTRIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {getFamilyFlag(c)} {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={120}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Family motto or rules..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors"
              >
                Create Family
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Family Modal */}
      {editOpen && myFamily && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 text-slate-900 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Edit Family Details
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFamilyEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Family Name
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={24}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Country / Flag
                </label>
                <select
                  value={editCountry}
                  onChange={(e) => setEditCountry(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-900"
                >
                  {COUNTRIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {getFamilyFlag(c)} {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={120}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={savingEdit}
                className="w-full min-h-[48px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
