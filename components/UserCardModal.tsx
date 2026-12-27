import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  UserPlus,
  UserCheck,
  MessageCircle,
  Globe,
  Check,
  Copy,
  Heart,
} from 'lucide-react';
import { api } from '../services/api';
import { UserProfile } from '../types';
import {
  VideoVipFrame,
  SuperAdminIdTag,
  AdminIdTag,
  SuperAdminMedalBadge,
  CoinSellerIdTag,
  CsIdTag,
  OfficialIdTag,
  GuideIdTag,
  CustomUidPlate,
  formatCustomUidRemaining,
} from './VideoVipFrame';
import { getNameColorClass, getSvipVisualTheme } from '../constants/svipStyles';
import { getLevelBadgeVisual } from '../constants/levelBadges';
import { resolveProfileTheme } from '../constants/profileThemes';
import {
  Svip3dCardSurface,
  getSvip3dCardStyle,
} from './SvipCardTopper';
import { RoomProfileShowcase } from './RoomProfileShowcase';
import { RoomBondInviteModal, BondCandidate } from './RoomBondInviteModal';
import { CpHeartLevelBadge } from './CpHeartLevelBadge';

interface UserCardModalProps {
  userId: string;
  currentUserId: string;
  currentUser?: UserProfile;
  onClose: () => void;
  onMessageUser: (userId: string) => void;
  onSelectUser?: (userId: string) => void;
  onOpenFamily?: () => void;
  onOpenCpHub?: () => void;
}

export const UserCardModal: React.FC<UserCardModalProps> = ({
  userId,
  currentUserId,
  currentUser,
  onClose,
  onMessageUser,
  onSelectUser,
  onOpenFamily,
  onOpenCpHub,
}) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [bondInviteModal, setBondInviteModal] = useState<{
    open: boolean;
    type: 'cp' | 'friend';
    target: BondCandidate | null;
  }>({ open: false, type: 'cp', target: null });

  const loadProfile = (uid: string) => {
    setLoading(true);
    api
      .getUser(uid)
      .then((res) => setProfile(res.user))
      .catch(() => setProfile(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setStatusMsg('');
    loadProfile(userId);
  }, [userId]);

  const handleFollow = async () => {
    if (!profile) return;
    try {
      const res = await api.toggleFollow(profile.id);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowing: res.isFollowing,
              followersCount: res.user.followersCount,
              popularity: res.user.popularity,
            }
          : prev
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to update follow status');
    }
  };

  const handleFriendRequest = async () => {
    if (!profile) return;
    try {
      await api.sendFriendRequest(profile.id);
      setProfile((prev) => (prev ? { ...prev, friendStatus: 'sent' } : prev));
      setStatusMsg('Friend request sent!');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to send friend request');
    }
  };

  const handleCopyUid = () => {
    if (!profile?.uniqueUid) return;
    try {
      void navigator.clipboard?.writeText(profile.uniqueUid);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1600);
    } catch {
      // ignore clipboard errors in restricted iframes
    }
  };

  const svipLevel = Math.max(0, Math.min(7, Number(profile?.svipLevel || 0)));
  const svipTheme = getSvipVisualTheme(svipLevel);
  const isSelf = Boolean(profile && profile.id === currentUserId);
  const cpInfo = profile?.showcase?.cp || null;
  const familyInfo = profile?.showcase?.family || null;
  const unlockedMedals = (profile?.medals || []).filter(
    (m) => m.unlocked && m.id !== 'super_admin_medal'
  );
  const lvBadge = getLevelBadgeVisual(profile?.userLevel || 0);

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-stretch sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[440px] h-[100dvh] sm:h-auto sm:max-h-[92dvh] bg-white sm:rounded-[28px] overflow-y-auto overscroll-contain touch-pan-y shadow-[0_24px_65px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* TOP DARK / SVIP / CUSTOM PROFILE BACKGROUND HERO SECTION */}
        {(() => {
          const activeProfileTheme = resolveProfileTheme(profile?.equippedProfileTheme);
          return (
        <div
          style={svipLevel >= 1 && !activeProfileTheme?.imageUrl ? getSvip3dCardStyle(svipLevel) : undefined}
          className={`relative px-4 pt-4 pb-7 overflow-hidden ${
            svipLevel >= 1
              ? `${svipTheme.cardBg}`
              : 'bg-gradient-to-b from-[#0b2738] via-[#0e1b2a] to-[#0d121d]'
          }`}
        >
          {activeProfileTheme?.imageUrl && (
            <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
              <img
                src={activeProfileTheme.imageUrl}
                alt=""
                className="w-full h-full object-cover object-center opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0b0618]/55 via-[#0b0618]/45 to-[#0b0618]/85" />
            </div>
          )}
          {svipLevel >= 1 && <Svip3dCardSurface svipLevel={svipLevel} />}

          {/* Top Navigation Bar */}
          <div className="relative z-30 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="w-9 h-9 rounded-full bg-black/45 border border-white/25 text-white hover:bg-black/70 flex items-center justify-center backdrop-blur-sm transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {!loading && profile && !isSelf && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleFollow}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1 shadow-sm transition ${
                    profile.isFollowing
                      ? 'bg-white/15 border border-white/25 text-white hover:bg-rose-500/30'
                      : 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950'
                  }`}
                >
                  {profile.isFollowing ? (
                    <UserCheck className="w-3.5 h-3.5" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  <span>{profile.isFollowing ? 'Following' : 'Follow'}</span>
                </button>
              </div>
            )}
          </div>

          {loading || !profile ? (
            <div className="relative z-20 py-16 text-center text-sm text-slate-300">
              {loading ? 'Loading profile...' : 'User profile unavailable.'}
            </div>
          ) : (
            <div className="relative z-20 mt-3">
              {/* Avatar + Conditional CP Heart (Lv.X) + CP Partner Avatar/Frame */}
              <div className="flex items-center gap-1 overflow-visible">
                <div className="p-1 overflow-visible shrink-0">
                  <VideoVipFrame
                    src={profile.avatarUrl}
                    name={profile.username}
                    svipLevel={svipLevel}
                    vipLevel={profile.vipLevel}
                    equippedFrame={profile.equippedFrame}
                    selectedFrameId={profile.selectedFrameId}
                    frameEquipped={profile.frameEquipped}
                    size="md"
                  />
                </div>

                {/* ONLY render Heart Lv.X + Partner Avatar/Frame if CP is active */}
                {cpInfo && (
                  <button
                    type="button"
                    onClick={() => onSelectUser?.(cpInfo.partnerId)}
                    title={`CP Lv.${cpInfo.level} · ${cpInfo.partnerUsername}`}
                    className="flex items-center -ml-2 overflow-visible active:scale-95 transition"
                  >
                    <div className="relative z-30 -mx-2 flex items-center justify-center">
                      <CpHeartLevelBadge level={cpInfo.level} size="md" />
                    </div>
                    <div className="p-1 overflow-visible shrink-0">
                      <VideoVipFrame
                        src={cpInfo.partnerAvatarUrl}
                        name={cpInfo.partnerUsername}
                        svipLevel={Number(cpInfo.partnerSvipLevel || 0)}
                        vipLevel={Number(cpInfo.partnerVipLevel || 0)}
                        equippedFrame={cpInfo.partnerEquippedFrame}
                        selectedFrameId={cpInfo.partnerSelectedFrameId}
                        frameEquipped={cpInfo.partnerFrameEquipped}
                        size="md"
                      />
                    </div>
                  </button>
                )}
              </div>

              {/* Name + Gender/Age + Role Tags */}
              <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                <h3
                  className={`font-display text-xl font-black drop-shadow ${
                    profile.nameColor && profile.nameColor !== 'default'
                      ? getNameColorClass(profile.nameColor, svipLevel)
                      : 'text-white'
                  }`}
                >
                  {profile.username}
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold inline-flex items-center gap-0.5 ${
                    profile.gender === 'Female'
                      ? 'bg-pink-500/80 text-white'
                      : 'bg-sky-500/80 text-white'
                  }`}
                >
                  {profile.gender === 'Female' ? '♀' : '♂'} {profile.age || 24}
                </span>
                {profile.superAdminBadge && <SuperAdminIdTag size="xs" />}
                {profile.adminBadge && <AdminIdTag size="xs" />}
                {profile.coinSellerBadge && <CoinSellerIdTag size="xs" />}
                {profile.csBadgeActive && <CsIdTag size="xs" />}
                {profile.officialBadgeActive && <OfficialIdTag size="xs" />}
                {profile.guideBadgeActive && <GuideIdTag size="xs" />}
              </div>

              {/* id:XXXX + Copy + Level Badge */}
              <div className="mt-1.5 flex items-center gap-2 flex-wrap text-xs text-slate-300 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <span>id:</span>
                  <CustomUidPlate
                    uid={profile.uniqueUid}
                    isCustomUid={profile.isCustomUid}
                    size="sm"
                  />
                </span>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="text-slate-300 hover:text-white transition"
                  title="Copy ID"
                >
                  {copiedId ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
                <span
                  style={{
                    background: lvBadge.gradientCss,
                    borderColor: lvBadge.borderColor,
                    boxShadow: lvBadge.glowCss,
                    color: lvBadge.textColor,
                  }}
                  className="px-2 py-0.5 rounded-full border text-[10px] font-black tabular-nums"
                >
                  🌙 Lv.{lvBadge.level}
                </span>
                {profile.customUidExpiresAt && profile.customUidExpiresAt > Date.now() && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/45 text-amber-200 text-[9px] font-extrabold">
                    {formatCustomUidRemaining(profile.customUidExpiresAt)}
                  </span>
                )}
              </div>

              {/* Family Plate (if any) */}
              {(familyInfo || profile.familyName) && (
                <div className="mt-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-gradient-to-r from-[#123d28] via-[#1c5938] to-[#123d28] border border-amber-400/70 text-amber-200 text-[10.5px] font-black tracking-wide shadow-sm">
                    <span className="px-1 rounded bg-amber-400/20 border border-amber-300/60 text-amber-200 text-[9.5px]">
                      {familyInfo?.level || profile.familyLevel || 1}
                    </span>
                    <span className="uppercase">{familyInfo?.name || profile.familyName}</span>
                  </span>
                </div>
              )}

              {/* SVIP Badge + Country */}
              <div className="mt-2 flex items-center gap-2 flex-wrap">
                {svipLevel >= 1 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-sky-500 via-indigo-600 to-purple-600 border border-sky-200/70 text-white text-[10.5px] font-black shadow">
                    SVIP {svipLevel}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-[11px] font-semibold text-slate-200">
                  <Globe className="w-3 h-3 text-emerald-300" />
                  <span>{profile.country}</span>
                </span>
              </div>

              {/* Honor Medals Strip */}
              {(profile.superAdminBadge || unlockedMedals.length > 0) && (
                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  {profile.superAdminBadge && <SuperAdminMedalBadge compact />}
                  {unlockedMedals.slice(0, 8).map((m) => (
                    <span
                      key={m.id}
                      title={m.title}
                      className="w-8 h-8 rounded-full bg-gradient-to-b from-amber-300/30 to-amber-600/25 border border-amber-300/60 flex items-center justify-center text-sm shadow"
                    >
                      {m.icon || '🏅'}
                    </span>
                  ))}
                </div>
              )}

              {/* Follower | Following | Visitors Counters */}
              <div className="mt-4 grid grid-cols-3 gap-2 text-left max-w-[280px]">
                <div>
                  <div className="font-display font-black text-lg text-white tabular-nums">
                    {Number(profile.followersCount || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-300">Follower</div>
                </div>
                <div>
                  <div className="font-display font-black text-lg text-white tabular-nums">
                    {Number(profile.followingCount || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-300">Following</div>
                </div>
                <div>
                  <div className="font-display font-black text-lg text-white tabular-nums">
                    {Number(profile.visitorsCount || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-300">Visitors</div>
                </div>
              </div>
            </div>
          )}
        </div>
          );
        })()}

        {/* FULL PROFILE DASHBOARD BODY (Profile Header + Follow Option + About Me / Family / CP / Best Friends / Vehicles / Frames / Badges / Gifts) */}
        {!loading && profile && (
          <div className="relative z-20 bg-white text-slate-900 rounded-t-[24px] -mt-4 px-4 pt-4 pb-16">
            {/* Profile Tab Header + Follow / Chat / Friend Actions right alongside "Profile" */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex flex-col items-start">
                <span className="text-[16px] font-black text-slate-900 tracking-tight">Profile</span>
                <span className="mt-1 w-6 h-1 rounded-full bg-amber-400" />
              </div>

              {!isSelf && (
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  <button
                    type="button"
                    onClick={handleFollow}
                    className={`px-3 py-1.5 rounded-full text-[11.5px] font-extrabold flex items-center gap-1 transition ${
                      profile.isFollowing
                        ? 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-rose-50 hover:text-rose-600'
                        : 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-sm'
                    }`}
                  >
                    {profile.isFollowing ? (
                      <UserCheck className="w-3.5 h-3.5" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" />
                    )}
                    <span>{profile.isFollowing ? 'Following' : 'Follow'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={profile.friendStatus === 'sent' || profile.friendStatus === 'accepted'}
                    onClick={handleFriendRequest}
                    className="px-2.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 disabled:opacity-60 transition"
                  >
                    <Check className="w-3 h-3" />
                    <span>
                      {profile.friendStatus === 'accepted'
                        ? 'Friends'
                        : profile.friendStatus === 'sent'
                        ? 'Requested'
                        : 'Friend'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onMessageUser(profile.id);
                    }}
                    className="px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11.5px] font-extrabold flex items-center gap-1 shadow-sm transition"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Chat</span>
                  </button>
                </div>
              )}
            </div>

            {statusMsg && (
              <div className="mt-3 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-semibold text-center">
                {statusMsg}
              </div>
            )}

            {/* Complete Existing Showcase Dashboard: About Me, Family, CP, Best Friends, Vehicles, Frames, Badges, Gifts */}
            <RoomProfileShowcase
              embeddedInFullProfile
              user={{
                id: profile.id,
                username: profile.username,
                uniqueUid: profile.uniqueUid,
                avatarUrl: profile.avatarUrl,
                bio: profile.bio,
                svipLevel,
                vipLevel: profile.vipLevel,
                userLevel: profile.userLevel,
                followersCount: profile.followersCount,
                followingCount: profile.followingCount,
                visitorsCount: profile.visitorsCount,
                equippedFrame: profile.equippedFrame,
                selectedFrameId: profile.selectedFrameId,
                frameEquipped: profile.frameEquipped,
                superAdminBadge: profile.superAdminBadge,
                coinSellerBadge: profile.coinSellerBadge,
                officialBadgeActive: profile.officialBadgeActive,
                csBadgeActive: profile.csBadgeActive,
                guideBadgeActive: profile.guideBadgeActive,
                medals: profile.medals,
                showcase: profile.showcase,
              }}
              loading={loading}
              isSelf={isSelf}
              onInspectUser={(uid) => onSelectUser?.(uid)}
              onInviteCp={() => {
                if (currentUser) {
                  setBondInviteModal({
                    open: true,
                    type: 'cp',
                    target: !isSelf
                      ? {
                          id: profile.id,
                          uniqueUid: profile.uniqueUid,
                          username: profile.username,
                          avatarUrl: profile.avatarUrl,
                          svipLevel,
                          userLevel: profile.userLevel,
                        }
                      : null,
                  });
                } else {
                  onOpenCpHub?.();
                }
              }}
              onInviteBestFriend={() => {
                if (currentUser) {
                  setBondInviteModal({
                    open: true,
                    type: 'friend',
                    target: !isSelf
                      ? {
                          id: profile.id,
                          uniqueUid: profile.uniqueUid,
                          username: profile.username,
                          avatarUrl: profile.avatarUrl,
                          svipLevel,
                          userLevel: profile.userLevel,
                        }
                      : null,
                  });
                } else {
                  onOpenCpHub?.();
                }
              }}
              onOpenFamily={() => onOpenFamily?.()}
              onOpenCpHub={() => onOpenCpHub?.()}
            />
          </div>
        )}
      </div>

      {/* CP / Best Friend Invite Modal directly available from Full Profile Dashboard */}
      {bondInviteModal.open && currentUser && (
        <RoomBondInviteModal
          isOpen={bondInviteModal.open}
          initialType={bondInviteModal.type}
          currentUser={currentUser}
          initialTarget={bondInviteModal.target}
          roomCandidates={[]}
          onClose={() => setBondInviteModal((prev) => ({ ...prev, open: false }))}
          onInvited={() => {
            setStatusMsg(
              bondInviteModal.type === 'cp'
                ? 'CP invite sent!'
                : 'Best Friend invite sent!'
            );
            loadProfile(userId);
          }}
        />
      )}
    </div>
  );
};
