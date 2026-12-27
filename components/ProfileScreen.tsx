import React, { useEffect, useState } from 'react';
import {
  Camera,
  Copy,
  Check,
  Edit3,
  Crown,
  Wallet as WalletIcon,
  Award,
  Users,
  Settings,
  ChevronRight,
  LogOut,
  Shield,
  X,
  CheckCircle2,
  Gift,
  ShoppingCart,
  Shirt,
  HeartHandshake,
  ArrowLeft,
  Sparkles,
  Volume2,
  Video,
  EyeOff,
  Eye,
  Heart,
  Image as ImageIcon,
  Upload,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { auth as firebaseAuth, syncCloudUserMedia } from '../services/firebase';
import {
  UserProfile,
  UserProfileShowcaseCp,
  RewardSummary,
  CompactUser,
  COUNTRIES,
  LANGUAGES,
} from '../types';
import { UserAvatar, isVideoAvatarUrl } from './MediaFallback';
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
} from './VideoVipFrame';
import {
  SVIP_NAME_COLORS,
  getNameColorClass,
  getSvipVisualTheme,
} from '../constants/svipStyles';
import { readImageFileAsDataUrl, compressImageToCloudDataUrl } from '../utils/imagePicker';
import { getLevelProgressInfo } from '../constants/levelBadges';
import { InviteUsersModal } from './InviteUsersModal';
import { SuperAdminConsoleModal } from './SuperAdminConsoleModal';
import { BUILTIN_PROFILE_THEMES, resolveProfileTheme } from '../constants/profileThemes';
import { SvipCardTopper, Svip3dCardSurface, getSvip3dCardStyle, getSvipTopCrownPadding, getSvipOuterMarginTop } from './SvipCardTopper';
import { CpHeartLevelBadge } from './CpHeartLevelBadge';

interface ProfileScreenProps {
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onLogout: () => void;
  onOpenAdmin: () => void;
  canAccessAdmin?: boolean;
  onOpenWallet: () => void;
  onOpenSvip: () => void;
  onOpenSvipEntry?: () => void;
  onOpenFrames: () => void;
  onOpenStore: (mine?: boolean) => void;
  onOpenCpFriend: () => void;
  onOpenFamily: () => void;
  onOpenRechargeEvent: () => void;
  onSelectUser: (userId: string) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  user,
  onUpdateUser,
  onLogout,
  onOpenAdmin,
  canAccessAdmin = false,
  onOpenWallet,
  onOpenSvip,
  onOpenSvipEntry,
  onOpenFrames,
  onOpenStore,
  onOpenCpFriend,
  onOpenFamily,
  onOpenRechargeEvent,
  onSelectUser,
}) => {
  const [subView, setSubView] = useState<'me' | 'detail'>('me');
  const [rewards, setRewards] = useState<RewardSummary | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [activeSheet, setActiveSheet] = useState<
    null | 'invite' | 'super_admin_console' | 'medal' | 'level' | 'settings' | 'edit' | 'background'
  >(null);

  // Edit Profile State
  const [editName, setEditName] = useState(user.username);
  const [editBio, setEditBio] = useState(user.bio);
  const [editCountry, setEditCountry] = useState(user.country);
  const [editLanguage, setEditLanguage] = useState(user.language);
  const [editGender, setEditGender] = useState(user.gender || 'Male');
  const [editAge, setEditAge] = useState(String(user.age || 24));
  const [editPhone, setEditPhone] = useState(user.phone || '');
  const [editNameColor, setEditNameColor] = useState(user.nameColor || (user.svipLevel >= 1 ? 'gold' : 'default'));

  // Connections Modal
  const [connTab, setConnTab] = useState<'followers' | 'following' | null>(null);
  const [followers, setFollowers] = useState<CompactUser[]>([]);
  const [following, setFollowing] = useState<CompactUser[]>([]);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [myShowcaseCp, setMyShowcaseCp] = useState<UserProfileShowcaseCp | null>(
    user.showcase?.cp || null
  );

  const loadData = async () => {
    try {
      const rRes = await api.getRewards();
      setRewards(rRes);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (subView !== 'detail') return;
    api
      .getUser(user.id)
      .then((res) => setMyShowcaseCp(res.user.showcase?.cp || null))
      .catch(() => {});
  }, [subView, user.id]);

  const handleCopyUid = () => {
    navigator.clipboard?.writeText(user.uniqueUid).catch(() => {});
    setCopiedUid(true);
    window.setTimeout(() => setCopiedUid(false), 2000);
  };

  const [togglingStealth, setTogglingStealth] = useState(false);

  const handleToggleStealthVisitor = async () => {
    if (user.svipLevel < 6) {
      setErrorMsg('Hide ID in Room Online Visitors is exclusive to SVIP 6 & SVIP 7.');
      return;
    }
    setTogglingStealth(true);
    setErrorMsg('');
    setFeedback('');
    try {
      const next = !user.hideOnlineVisitor;
      const res = await api.setStealthVisitor(next);
      onUpdateUser(res.user);
      setFeedback(
        next
          ? 'Stealth ON: Your ID is now hidden from Room Online Visitors.'
          : 'Stealth OFF: Your ID is now visible in Room Online Visitors.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update visitor stealth setting');
    } finally {
      setTogglingStealth(false);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setFeedback('');
    const isVideoFile =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name || '');

    if (isVideoFile) {
      if (user.svipLevel < 5) {
        setErrorMsg('Video Profile DP is exclusive to SVIP 5, 6 & 7 members.');
        inputEl.value = '';
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        setErrorMsg('Video Profile must be smaller than 15MB.');
        inputEl.value = '';
        return;
      }
      setUploadingAvatar(true);
      try {
        const res = await api.uploadAvatarVideo(file);
        onUpdateUser(res.user);
        setFeedback('SVIP Video Profile DP updated!');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to upload selected video');
      } finally {
        setUploadingAvatar(false);
        inputEl.value = '';
      }
      return;
    }

    setUploadingAvatar(true);
    try {
      const dataUrl = await readImageFileAsDataUrl(file, { maxDimension: 900, quality: 0.88 });
      const res = await api.uploadAvatar(dataUrl);
      onUpdateUser(res.user);
      const fbUid = firebaseAuth.currentUser?.uid || res.user.firebaseUid || '';
      if (fbUid) {
        compressImageToCloudDataUrl(dataUrl, { maxDimension: 420, maxChars: 175000 })
          .then((compact) => {
            if (compact) {
              return syncCloudUserMedia({
                ownerFirebaseUid: fbUid,
                kind: 'avatar',
                targetId: fbUid,
                dataUrl: compact,
                force: true,
              });
            }
            return false;
          })
          .catch(() => undefined);
      }
      setFeedback('Profile DP updated from Mobile Gallery!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload selected photo');
    } finally {
      setUploadingAvatar(false);
      inputEl.value = '';
    }
  };

  const handleProfileBgSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setFeedback('');
    setUploadingBg(true);
    try {
      const dataUrl = await readImageFileAsDataUrl(file, { maxDimension: 1200, quality: 0.86 });
      const res = await api.uploadProfileBackground(dataUrl);
      onUpdateUser(res.user);
      const fbUid = firebaseAuth.currentUser?.uid || res.user.firebaseUid || '';
      if (fbUid) {
        compressImageToCloudDataUrl(dataUrl, { maxDimension: 640, maxChars: 215000 })
          .then((compact) => {
            if (compact) {
              return syncCloudUserMedia({
                ownerFirebaseUid: fbUid,
                kind: 'profile_bg',
                targetId: fbUid,
                dataUrl: compact,
                force: true,
              });
            }
            return false;
          })
          .catch(() => undefined);
      }
      setFeedback('Profile Background updated & saved!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload profile background');
    } finally {
      setUploadingBg(false);
      inputEl.value = '';
    }
  };

  const handleSelectProfileBgPreset = async (themeId: string) => {
    setErrorMsg('');
    setFeedback('');
    setUploadingBg(true);
    try {
      const res = await api.selectProfileTheme(themeId);
      onUpdateUser(res.user);
      setFeedback(themeId ? 'Profile Background applied!' : 'Profile Background reset to default.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to apply profile background');
    } finally {
      setUploadingBg(false);
    }
  };

  const renderDpGalleryInput = (roundedClass = 'rounded-full') => (
    <input
      type="file"
      accept={user.svipLevel >= 5 ? 'image/*,video/mp4,video/webm,video/quicktime' : 'image/*'}
      disabled={uploadingAvatar}
      onChange={handleAvatarSelected}
      title={user.svipLevel >= 5 ? 'Select Photo or Video DP from Gallery' : 'Select Profile DP from Mobile Gallery'}
      aria-label={user.svipLevel >= 5 ? 'Select Photo or Video DP from Gallery' : 'Select Profile DP from Mobile Gallery'}
      className={`absolute inset-0 w-full h-full opacity-0 cursor-pointer z-50 ${roundedClass}`}
    />
  );

  const renderVideoDpInput = (roundedClass = 'rounded-xl') => (
    <input
      type="file"
      accept="video/mp4,video/webm,video/quicktime,video/*"
      disabled={uploadingAvatar || user.svipLevel < 5}
      onChange={handleAvatarSelected}
      title="Select Video Profile DP (SVIP 5, 6 & 7)"
      aria-label="Select Video Profile DP (SVIP 5, 6 & 7)"
      className={`absolute inset-0 w-full h-full opacity-0 cursor-pointer z-50 ${roundedClass}`}
    />
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await api.updateProfile({
        username: editName,
        bio: editBio,
        country: editCountry,
        language: editLanguage,
        gender: editGender,
        age: Number(editAge) || 24,
        nameColor: user.svipLevel >= 1 ? editNameColor : undefined,
        phone: editPhone.trim() || undefined,
      });
      onUpdateUser(res.user);
      setActiveSheet(null);
      setFeedback('Profile updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile');
    }
  };

  const openConnections = async (tab: 'followers' | 'following') => {
    setConnTab(tab);
    try {
      const res = await api.getUserConnections(user.id);
      setFollowers(res.followers);
      setFollowing(res.following);
    } catch {
      // ignore
    }
  };

  const openEdit = () => {
    setEditName(user.username);
    setEditBio(user.bio);
    setEditCountry(user.country);
    setEditLanguage(user.language);
    setEditGender(user.gender || 'Male');
    setEditAge(String(user.age || 24));
    setEditPhone(user.phone || '');
    setEditNameColor(user.nameColor || (user.svipLevel >= 1 ? 'gold' : 'default'));
    setActiveSheet('edit');
  };

  const levelInfo = getLevelProgressInfo(user.exp);
  const levelProgress = levelInfo.isMaxLevel ? 100 : Math.max(4, levelInfo.progressPct);

  const medals = user.medals || [
    { id: 'm1', title: 'Medal Expert', icon: '🏆', color: 'from-emerald-400 to-amber-400', unlocked: true },
    { id: 'm2', title: 'Mic Star', icon: '🎙️', color: 'from-violet-500 to-fuchsia-500', unlocked: true },
    { id: 'm3', title: 'Top Room Admin', icon: '👑', color: 'from-amber-400 to-rose-500', unlocked: true },
    { id: 'm4', title: 'Room Star', icon: '🏛️', color: 'from-purple-500 to-indigo-500', unlocked: true },
    { id: 'm5', title: 'Lucky 77 Pro', icon: '🎰', color: 'from-yellow-400 to-orange-500', unlocked: true },
    { id: 'm6', title: 'Gift Hero', icon: '💝', color: 'from-rose-400 to-amber-400', unlocked: true },
  ];

  return (
    <div className="space-y-4 pb-8 text-slate-900">
      {feedback && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-800 flex items-center gap-2 shadow-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-300 text-xs text-rose-700 shadow-sm">
          {errorMsg}
        </div>
      )}

      {subView === 'me' ? (
        /* ---------------- PROFILE / MINE HUB ---------------- */
        <>
          {(() => {
            const svipTheme = getSvipVisualTheme(user.svipLevel);
            const activeProfileTheme = resolveProfileTheme(user.equippedProfileTheme);
            const hasSvipCard = user.svipLevel >= 1 || Boolean(activeProfileTheme);
            return (
              <section
                style={user.svipLevel >= 1 && !activeProfileTheme?.imageUrl ? getSvip3dCardStyle(user.svipLevel) : undefined}
                className={`relative p-4 sm:p-5 rounded-3xl space-y-3.5 overflow-visible transition max-w-xl mx-auto ${getSvipOuterMarginTop(user.svipLevel)} ${
                  hasSvipCard
                    ? `${svipTheme.cardBg} border-2 ${svipTheme.cardBorder} shadow-[0_22px_50px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.28)] text-white`
                    : 'bg-gradient-to-br from-white via-[#F5F8FF] to-blue-100/90 border-2 border-blue-200 shadow-[0_18px_38px_rgba(30,64,175,0.16),inset_0_1px_0_rgba(255,255,255,0.95)]'
                }`}
              >
                <SvipCardTopper svipLevel={user.svipLevel} variant="profile" />
                {user.svipLevel >= 1 && <Svip3dCardSurface svipLevel={user.svipLevel} />}
                {activeProfileTheme?.imageUrl && (
                  <div className="pointer-events-none absolute inset-0 rounded-3xl overflow-hidden z-0" aria-hidden="true">
                    <img
                      src={activeProfileTheme.imageUrl}
                      alt=""
                      className="w-full h-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 bg-gradient-to-br from-[#120624]/75 via-[#1c0b38]/65 to-[#090314]/85" />
                  </div>
                )}
                {user.svipLevel < 1 && (
                  <div
                    className={`pointer-events-none absolute inset-x-6 top-0 h-[1.5px] bg-gradient-to-r from-transparent ${
                      hasSvipCard ? 'via-white/75' : 'via-white'
                    } to-transparent z-20`}
                  />
                )}
                <div className={`relative z-10 ${user.svipLevel >= 1 ? getSvipTopCrownPadding(user.svipLevel) : ''}`}>
                  <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 flex-1 min-w-0">
                    <div className="relative shrink-0 cursor-pointer group p-2 overflow-visible flex items-center justify-center">
                      <VideoVipFrame
                        src={user.avatarUrl}
                        name={user.username}
                        svipLevel={user.svipLevel}
                        vipLevel={user.vipLevel}
                        equippedFrame={user.equippedFrame}
                        selectedFrameId={user.selectedFrameId}
                        frameEquipped={user.frameEquipped}
                        size="md"
                        showBadge={false}
                        className="shrink-0"
                      />
                      <span className="pointer-events-none absolute bottom-1 right-1 w-6 h-6 rounded-full bg-blue-600 group-hover:bg-blue-700 text-white border-2 border-white flex items-center justify-center shadow z-30">
                        <Camera className="w-3 h-3" />
                      </span>
                      {renderDpGalleryInput('rounded-full')}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubView('detail')}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h1
                          className={`font-display text-lg font-black truncate ${
                            hasSvipCard
                              ? user.nameColor && user.nameColor !== 'default'
                                ? getNameColorClass(user.nameColor, user.svipLevel)
                                : 'text-white'
                              : 'text-slate-900'
                          }`}
                        >
                          {user.username}
                        </h1>
                      </div>
                      <div
                        className={`flex items-center gap-1.5 text-xs mt-0.5 flex-wrap ${
                          hasSvipCard ? 'text-slate-200' : 'text-slate-600'
                        }`}
                      >
                        <CustomUidPlate
                          uid={user.uniqueUid}
                          isCustomUid={user.isCustomUid}
                          size="sm"
                          normalClassName={`font-semibold ${hasSvipCard ? 'text-amber-200' : 'text-blue-700'}`}
                        />
                        <span className="px-1.5 py-0.2 rounded bg-blue-600 text-white text-[10px] font-bold">
                          Lv.{user.userLevel}
                        </span>
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyUid();
                          }}
                          className={`p-1 rounded ${
                            hasSvipCard
                              ? 'hover:bg-white/15 text-slate-200 hover:text-white'
                              : 'hover:bg-blue-100 text-slate-500 hover:text-blue-700'
                          }`}
                        >
                          {copiedUid ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </span>
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="relative overflow-hidden px-2.5 py-1.5 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 hover:brightness-110 text-white text-[10px] font-extrabold flex items-center gap-1 cursor-pointer shadow-sm">
                      <Camera className="w-3 h-3 pointer-events-none" />
                      <span className="pointer-events-none">{uploadingAvatar ? 'Saving...' : 'Change DP'}</span>
                      {renderDpGalleryInput('rounded-full')}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubView('detail')}
                      className={`p-2 rounded-full border shadow-sm ${
                        hasSvipCard
                          ? 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                          : 'bg-white border-blue-200 text-blue-700 hover:bg-blue-50'
                      }`}
                      title="Full Profile"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSheet('settings')}
                      className={`p-2 rounded-full border shadow-sm ${
                        hasSvipCard
                          ? 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                          : 'bg-white border-blue-200 text-blue-700 hover:bg-blue-50'
                      }`}
                      aria-label="Settings"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                  </div>
                  </div>
                </div>

                {/* 3-Column Stats: Followers | Following | Visitors */}
                <div
                  className={`relative z-10 grid grid-cols-3 gap-2 pt-2.5 border-t text-center ${
                    hasSvipCard ? 'border-white/15' : 'border-blue-200/70'
                  }`}
                >
                  <button type="button" onClick={() => openConnections('followers')} className="hover:opacity-80">
                    <div
                      className={`font-display font-extrabold text-base tabular-nums ${
                        hasSvipCard ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {user.followersCount}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
                        hasSvipCard ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Followers
                    </div>
                  </button>
                  <button type="button" onClick={() => openConnections('following')} className="hover:opacity-80">
                    <div
                      className={`font-display font-extrabold text-base tabular-nums ${
                        hasSvipCard ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {user.followingCount}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
                        hasSvipCard ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Following
                    </div>
                  </button>
                  <button type="button" onClick={() => setSubView('detail')} className="hover:opacity-80">
                    <div
                      className={`font-display font-extrabold text-base tabular-nums ${
                        hasSvipCard ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {user.visitorsCount}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
                        hasSvipCard ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Visitors
                    </div>
                  </button>
                </div>
              </section>
            );
          })()}

          {/* Menu List */}
          <section className="rounded-3xl bg-white border border-blue-200/90 divide-y divide-blue-100 overflow-hidden shadow-sm">
            <MenuRow
              icon={<WalletIcon className="w-5 h-5 text-amber-500" />}
              label="Wallet"
              sub={`🪙 ${user.coins.toLocaleString()}`}
              onClick={onOpenWallet}
            />
            <MenuRow
              icon={<Gift className="w-5 h-5 text-rose-500" />}
              label="Invite Friends"
              badge={
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-800 text-[11px] font-bold">
                  🧰 Earn Coins
                </span>
              }
              onClick={() => setActiveSheet('invite')}
            />
            {user.superAdminBadge && (
              <MenuRow
                icon={<Shield className="w-5 h-5 text-purple-600" />}
                label="Admin Console Panel"
                badge={
                  <span className="px-2.5 py-0.5 rounded-full bg-purple-100 border border-purple-300 text-purple-800 text-[10px] font-extrabold">
                    👑 Super Admin
                  </span>
                }
                onClick={() => setActiveSheet('super_admin_console')}
              />
            )}
            <MenuRow
              icon={<Award className="w-5 h-5 text-blue-600" />}
              label="Medal"
              sub={`${medals.filter((m) => m.unlocked).length}/${medals.length}`}
              onClick={() => setActiveSheet('medal')}
            />
            <MenuRow
              icon={<Crown className="w-5 h-5 text-amber-500" />}
              label="SVIP"
              sub="Room Entry & Perks"
              badge={
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-extrabold">
                  {user.svipLevel >= 1
                    ? `${getSvipVisualTheme(user.svipLevel).mascot} SVIP ${Math.min(7, user.svipLevel)}`
                    : `${user.svipPoints.toLocaleString()} / 400K Pts`}
                </span>
              }
              onClick={onOpenSvip}
            />
            <MenuRow
              icon={<Sparkles className="w-5 h-5 text-amber-500" />}
              label="Frames, Entries & Themes"
              badge={
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-extrabold">
                  {user.frameEquipped === false
                    ? 'Removed'
                    : user.svipLevel >= 1
                    ? `SVIP 1–${Math.min(7, user.svipLevel)} Open`
                    : 'Preview 1–7'}
                </span>
              }
              onClick={onOpenFrames}
            />
            <MenuRow
              icon={<ImageIcon className="w-5 h-5 text-fuchsia-600" />}
              label="Profile Background"
              sub={resolveProfileTheme(user.equippedProfileTheme) ? 'Custom Set' : 'Set Photo'}
              badge={
                <span className="px-2.5 py-0.5 rounded-full bg-fuchsia-50 border border-fuchsia-200 text-fuchsia-700 text-[10px] font-extrabold">
                  Gallery / HD
                </span>
              }
              onClick={() => setActiveSheet('background')}
            />
            <MenuRow
              icon={<Sparkles className="w-5 h-5 text-orange-500" />}
              label="Level"
              badge={
                <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 text-white text-[10px] font-extrabold">
                  🌙 Lv.{user.userLevel}
                </span>
              }
              onClick={() => setActiveSheet('level')}
            />
            <MenuRow
              icon={<HeartHandshake className="w-5 h-5 text-pink-500" />}
              label="CP / Friend"
              onClick={onOpenCpFriend}
            />
            <MenuRow
              icon={<Users className="w-5 h-5 text-indigo-600" />}
              label="Family"
              badge={
                user.familyName ? (
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold">
                    {user.familyLevel} {user.familyName}
                  </span>
                ) : undefined
              }
              onClick={onOpenFamily}
            />
            <MenuRow
              icon={<ShoppingCart className="w-5 h-5 text-blue-600" />}
              label="Store"
              sub="Frames & Vehicles"
              onClick={() => onOpenStore(false)}
            />
            <MenuRow
              icon={<Shirt className="w-5 h-5 text-sky-600" />}
              label="My Items (Frames & Entries)"
              sub="Equip Any"
              onClick={() => onOpenStore(true)}
            />
          </section>

          {/* Floating Recharge Event Chest Banner */}
          <button
            type="button"
            onClick={onOpenRechargeEvent}
            className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-blue-600 via-sky-600 to-indigo-600 border border-blue-300 flex items-center justify-between shadow-md hover:brightness-110 transition"
          >
            <div className="flex items-center gap-3">
              <span className="text-3xl">🧰</span>
              <div className="text-left">
                <div className="font-display font-extrabold text-sm text-white">
                  Recharge Event • Daily Jackpot
                </div>
                <div className="text-[11px] text-blue-100">
                  Unlock Ruby, Emerald &amp; Sovereign chests!
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-white" />
          </button>
        </>
      ) : (
        /* ---------------- FULL PROFILE CARD VIEW ---------------- */
        (() => {
          const svipTheme = getSvipVisualTheme(user.svipLevel);
          const activeProfileTheme = resolveProfileTheme(user.equippedProfileTheme);
          const hasSvipCard = user.svipLevel >= 1 || Boolean(activeProfileTheme);
          return (
            <div
              style={user.svipLevel >= 1 && !activeProfileTheme?.imageUrl ? getSvip3dCardStyle(user.svipLevel) : undefined}
              className={`relative rounded-3xl p-4 sm:p-5 space-y-4 overflow-visible max-w-xl mx-auto ${getSvipOuterMarginTop(user.svipLevel)} ${
                hasSvipCard
                  ? `${svipTheme.cardBg} border-2 ${svipTheme.cardBorder} shadow-[0_24px_55px_rgba(0,0,0,0.5),inset_0_1px_1px_rgba(255,255,255,0.28)] text-white`
                  : 'bg-gradient-to-b from-white via-[#F5F8FF] to-blue-100/90 border-2 border-blue-200 shadow-[0_20px_42px_rgba(30,64,175,0.18),inset_0_1px_0_rgba(255,255,255,0.95)]'
              }`}
            >
              <SvipCardTopper svipLevel={user.svipLevel} variant="profile" />
              {user.svipLevel >= 1 && <Svip3dCardSurface svipLevel={user.svipLevel} />}
              {activeProfileTheme?.imageUrl && (
                <div className="pointer-events-none absolute inset-0 rounded-3xl overflow-hidden z-0" aria-hidden="true">
                  <img
                    src={activeProfileTheme.imageUrl}
                    alt=""
                    className="w-full h-full object-cover opacity-75"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#120624]/75 via-[#180a32]/75 to-[#0b0419]/92" />
                </div>
              )}
              {user.svipLevel < 1 && (
                <div
                  className={`pointer-events-none absolute inset-x-6 top-0 h-[1.5px] bg-gradient-to-r from-transparent ${
                    hasSvipCard ? 'via-white/80' : 'via-white'
                  } to-transparent z-20`}
                />
              )}
              {/* Clean Royal SVIP Arch Card Header */}
              <div className={`relative z-10 space-y-4 ${user.svipLevel >= 1 ? getSvipTopCrownPadding(user.svipLevel) : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSubView('me')}
                    className={`p-2 rounded-full border shadow-sm backdrop-blur-sm ${
                      hasSvipCard
                        ? 'bg-black/45 border-white/25 text-white hover:bg-black/70'
                        : 'bg-white border-blue-200 text-blue-700 hover:bg-blue-50'
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    <button
                      type="button"
                      onClick={onOpenFrames}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 backdrop-blur-sm ${
                        hasSvipCard
                          ? 'bg-black/45 border-white/25 hover:bg-black/70 text-white'
                          : 'bg-white border-blue-200 hover:bg-blue-50 text-blue-700'
                      }`}
                    >
                      <Sparkles className="w-3 h-3 text-amber-400" /> Frames
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSheet('background')}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 backdrop-blur-sm ${
                        hasSvipCard
                          ? 'bg-black/45 border-white/25 hover:bg-black/70 text-white'
                          : 'bg-white border-blue-200 hover:bg-blue-50 text-blue-700'
                      }`}
                    >
                      <ImageIcon className="w-3 h-3 text-fuchsia-400" /> Bg
                    </button>
                    <div className="relative overflow-hidden px-2.5 py-1 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 hover:brightness-110 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shadow-sm">
                      <Camera className="w-3 h-3 pointer-events-none" />
                      <span className="pointer-events-none">{uploadingAvatar ? 'Saving...' : 'Change DP'}</span>
                      {renderDpGalleryInput('rounded-full')}
                    </div>
                    <button
                      type="button"
                      onClick={openEdit}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 shadow-sm backdrop-blur-sm ${
                        hasSvipCard
                          ? 'bg-black/45 border-white/25 hover:bg-black/70 text-white'
                          : 'bg-white border-blue-200 hover:bg-blue-50 text-blue-700'
                      }`}
                    >
                      <Edit3 className="w-3 h-3 text-amber-300" /> Edit
                    </button>
                  </div>
                </div>
                <div className="relative z-10 flex items-center gap-4 pt-1 flex-wrap">
                  <div className="flex items-center overflow-visible shrink-0">
                    <div className="relative inline-flex items-center justify-center p-2 cursor-pointer group overflow-visible shrink-0">
                      <VideoVipFrame
                        src={user.avatarUrl}
                        name={user.username}
                        svipLevel={user.svipLevel}
                        vipLevel={user.vipLevel}
                        equippedFrame={user.equippedFrame}
                        selectedFrameId={user.selectedFrameId}
                        frameEquipped={user.frameEquipped}
                        size="lg"
                      />
                      <span className="pointer-events-none absolute bottom-1.5 right-1.5 w-7 h-7 rounded-full bg-blue-600 group-hover:bg-blue-700 text-white border-2 border-white flex items-center justify-center shadow z-30">
                        <Camera className="w-3.5 h-3.5" />
                      </span>
                      {renderDpGalleryInput('rounded-full')}
                    </div>

                    {myShowcaseCp && (
                      <button
                        type="button"
                        onClick={() => onSelectUser(myShowcaseCp.partnerId)}
                        title={`CP Lv.${myShowcaseCp.level} · ${myShowcaseCp.partnerUsername}`}
                        className="flex items-center -ml-3 overflow-visible active:scale-95 transition shrink-0"
                      >
                        <div className="relative z-30 -mr-2.5">
                          <CpHeartLevelBadge level={myShowcaseCp.level} size="md" />
                        </div>
                        <div className="p-1 overflow-visible shrink-0">
                          <VideoVipFrame
                            src={myShowcaseCp.partnerAvatarUrl}
                            name={myShowcaseCp.partnerUsername}
                            svipLevel={Number(myShowcaseCp.partnerSvipLevel || 0)}
                            vipLevel={Number(myShowcaseCp.partnerVipLevel || 0)}
                            equippedFrame={myShowcaseCp.partnerEquippedFrame}
                            selectedFrameId={myShowcaseCp.partnerSelectedFrameId}
                            frameEquipped={myShowcaseCp.partnerFrameEquipped}
                            size="md"
                          />
                        </div>
                      </button>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h2
                        className={`font-display text-xl font-black truncate ${
                          hasSvipCard
                            ? user.nameColor && user.nameColor !== 'default'
                              ? getNameColorClass(user.nameColor, user.svipLevel)
                              : 'text-white'
                            : 'text-slate-900'
                        }`}
                      >
                        {user.username}
                      </h2>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${
                          hasSvipCard
                            ? 'bg-sky-500/25 border-sky-300/40 text-sky-200'
                            : 'bg-sky-100 border-sky-300 text-sky-800'
                        }`}
                      >
                        {user.gender === 'Female' ? '♀' : '♂'} {user.age}
                      </span>
                    </div>

                    {/* Compact Role Tags inside Opened Full Profile (SVIP logo is built into the card artwork) */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {user.superAdminBadge && <SuperAdminIdTag size="xs" />}
                      {user.adminBadge && <AdminIdTag size="xs" />}
                      {user.coinSellerBadge && <CoinSellerIdTag size="xs" />}
                      {user.csBadgeActive && <CsIdTag size="xs" />}
                      {user.officialBadgeActive && <OfficialIdTag size="xs" />}
                      {user.guideBadgeActive && <GuideIdTag size="xs" />}
                      {user.svipLevel < 1 && (
                        <span className="px-2 py-0.5 rounded-full border text-[10px] font-extrabold bg-amber-100 border-amber-300 text-amber-900">
                          SVIP Locked
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={handleCopyUid}
                        className="inline-flex items-center gap-1.5"
                      >
                        <CustomUidPlate
                          uid={user.uniqueUid}
                          isCustomUid={user.isCustomUid}
                          size="md"
                          normalClassName={`text-xs font-semibold ${hasSvipCard ? 'text-amber-200' : 'text-blue-700'}`}
                          rightSlot={<Copy className="w-3 h-3 opacity-80" />}
                        />
                      </button>
                      <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-extrabold">
                        Lv.{user.userLevel}
                      </span>
                      <span className="text-sm">{user.country === 'Pakistan' ? '🇵🇰' : '🌍'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 space-y-3">

                {user.familyName && (
                  <div>
                    <span
                      className={`inline-block px-3 py-0.5 rounded-md border text-xs font-extrabold ${
                        hasSvipCard
                          ? 'bg-emerald-500/25 border-emerald-300/45 text-emerald-200'
                          : 'bg-emerald-100 border-emerald-300 text-emerald-800'
                      }`}
                    >
                      {user.familyLevel} {user.familyName}
                    </span>
                  </div>
                )}

                {/* Dedicated Medals Section — Properly Sized & Fitted */}
                <div
                  className={`p-3 rounded-2xl border shadow-sm space-y-2 ${
                    hasSvipCard ? 'bg-black/25 border-white/15' : 'bg-white border-blue-200/80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-extrabold flex items-center gap-1.5 ${
                        hasSvipCard ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      <Award className={`w-4 h-4 ${hasSvipCard ? 'text-amber-300' : 'text-blue-600'}`} />
                      Medals ({medals.filter((m) => m.unlocked).length})
                    </span>
                    {user.superAdminBadge && <SuperAdminMedalBadge compact />}
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {medals.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setActiveSheet('medal')}
                        className={`flex flex-col items-center justify-between p-2 rounded-2xl bg-gradient-to-b ${m.color} border shadow-sm min-h-[68px] ${
                          m.id === 'super_admin_medal' ? 'border-fuchsia-400' : 'border-blue-200/80'
                        }`}
                        title={m.title}
                      >
                        <span className="text-xl leading-none">{m.icon}</span>
                        <span className="text-[9px] font-black text-slate-900 bg-white/90 px-1.5 py-0.5 rounded truncate w-full text-center mt-1">
                          {m.id === 'super_admin_medal' ? 'SuperAdmin' : m.title.split(' ')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Stats */}
                <div
                  className={`grid grid-cols-3 gap-2 pt-2 text-center border rounded-2xl p-3 ${
                    hasSvipCard ? 'bg-black/25 border-white/15' : 'bg-white border-blue-200/80'
                  }`}
                >
                  <button type="button" onClick={() => openConnections('followers')}>
                    <div
                      className={`font-display font-extrabold text-base ${
                        hasSvipCard ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {user.followersCount}
                    </div>
                    <div className={`text-[11px] font-semibold ${hasSvipCard ? 'text-slate-300' : 'text-slate-500'}`}>
                      Followers
                    </div>
                  </button>
                  <button type="button" onClick={() => openConnections('following')}>
                    <div
                      className={`font-display font-extrabold text-base ${
                        hasSvipCard ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {user.followingCount}
                    </div>
                    <div className={`text-[11px] font-semibold ${hasSvipCard ? 'text-slate-300' : 'text-slate-500'}`}>
                      Following
                    </div>
                  </button>
                  <div>
                    <div
                      className={`font-display font-extrabold text-base ${
                        hasSvipCard ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {user.visitorsCount}
                    </div>
                    <div className={`text-[11px] font-semibold ${hasSvipCard ? 'text-slate-300' : 'text-slate-500'}`}>
                      Visitors
                    </div>
                  </div>
                </div>
              </div>

              <div className={`relative z-10 border-t pt-3 space-y-2 ${hasSvipCard ? 'border-white/15' : 'border-blue-200/80'}`}>
                <div
                  className={`text-sm font-extrabold border-b-2 inline-block pb-1 ${
                    hasSvipCard ? 'text-white border-amber-400' : 'text-slate-900 border-blue-600'
                  }`}
                >
                  Profile
                </div>
                <div className={`text-xs font-bold pt-1 ${hasSvipCard ? 'text-slate-200' : 'text-slate-800'}`}>
                  About Me
                </div>
                <p className={`text-xs ${hasSvipCard ? 'text-slate-300' : 'text-slate-600'}`}>
                  {user.bio || `${user.country} • ${user.language}`}
                </p>
                <button
                  type="button"
                  onClick={openEdit}
                  className={`w-full py-2.5 rounded-full border text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm ${
                    hasSvipCard
                      ? 'bg-white/15 border-white/25 hover:bg-white/25 text-white'
                      : 'bg-white border-blue-200 hover:bg-blue-50 text-blue-700'
                  }`}
                >
                  <Edit3 className={`w-3.5 h-3.5 ${hasSvipCard ? 'text-amber-300' : 'text-blue-600'}`} /> Edit Profile
                </button>
              </div>

              {/* Family Card at bottom */}
              <div className="relative z-10 space-y-2">
                <div className={`text-sm font-extrabold ${hasSvipCard ? 'text-white' : 'text-slate-900'}`}>Family</div>
                <button
                  type="button"
                  onClick={onOpenFamily}
                  className={`w-full p-3.5 rounded-2xl border flex items-center gap-3 text-left shadow-sm ${
                    hasSvipCard
                      ? 'bg-black/25 border-white/15 hover:bg-black/35'
                      : 'bg-white border-blue-200 hover:bg-blue-50'
                  }`}
                >
                  <UserAvatar
                    src={user.avatarUrl}
                    name={user.familyName || 'Family'}
                    className="w-12 h-12 ring-2 ring-blue-400"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${
                          hasSvipCard
                            ? 'bg-emerald-500/25 border-emerald-300/45 text-emerald-200'
                            : 'bg-emerald-100 border-emerald-300 text-emerald-800'
                        }`}
                      >
                        {user.familyLevel} {user.familyName || 'No Family'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-300 text-black text-[9px] font-extrabold">
                        👑 Owner
                      </span>
                    </div>
                    <div className={`text-[10px] mt-1 ${hasSvipCard ? 'text-slate-300' : 'text-slate-600'}`}>
                      Family ID:{user.familyCode || '5679890'} • Lv.{user.familyLevel}
                    </div>
                  </div>
                  <ChevronRight className={`w-4 h-4 ${hasSvipCard ? 'text-amber-300' : 'text-blue-600'}`} />
                </button>
              </div>
            </div>
          );
        })()
      )}

      {/* Invite Friends / Invite Users Modal */}
      {activeSheet === 'invite' && (
        <InviteUsersModal
          user={user}
          onUpdateUser={onUpdateUser}
          onClose={() => setActiveSheet(null)}
        />
      )}

      {/* Medal Gallery Modal */}
      {activeSheet === 'medal' && (
        <ModalShell title="Achievement Medals" onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-2 gap-2.5">
            {medals.map((m) => (
              <div
                key={m.id}
                className={`p-3 rounded-2xl border text-center space-y-1 ${
                  m.unlocked ? 'bg-amber-500/15 border-amber-400/40' : 'bg-black/35 border-white/10 opacity-60'
                }`}
              >
                <div className="text-3xl">{m.icon}</div>
                <div className="text-xs font-bold text-white">{m.title}</div>
                <div className="text-[10px] text-amber-300">{m.unlocked ? 'Unlocked' : 'Locked'}</div>
              </div>
            ))}
          </div>
        </ModalShell>
      )}

      {/* Level & Tasks Modal */}
      {activeSheet === 'level' && (
        <ModalShell title={`ID Level (Lv.${user.userLevel})`} onClose={() => setActiveSheet(null)}>
          <div className="space-y-3">
            <div className="p-3 rounded-2xl bg-black/40 border border-white/10 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-white">Gifting EXP: {user.exp.toLocaleString()}</span>
                <span className="text-amber-300 font-bold">
                  {levelInfo.isMaxLevel
                    ? 'MAX LEVEL (Lv.150)'
                    : `${levelInfo.progressPct}% to Lv.${levelInfo.level + 1}`}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-300"
                  style={{ width: `${levelProgress}%` }}
                />
              </div>
              {!levelInfo.isMaxLevel && (
                <div className="flex justify-between text-[10px] text-slate-300 tabular-nums">
                  <span>
                    {levelInfo.expIntoLevel.toLocaleString()} / {levelInfo.expNeededForNext.toLocaleString()}
                  </span>
                  <span className="text-amber-300 font-semibold">
                    {levelInfo.remainingExp.toLocaleString()} 🪙 gifting left
                  </span>
                </div>
              )}
            </div>

            <div className="p-3 rounded-2xl bg-violet-500/10 border border-violet-400/30 text-[11px] text-slate-200 space-y-1">
              <div className="font-extrabold text-amber-300">Gifting-Only Level Rules</div>
              <div>• ID Level increases <strong className="text-white">only by sending Gifts</strong> (1 Coin Gifted = 1 EXP).</div>
              <div>• Coin Recharge upgrades <strong className="text-amber-200">SVIP Level only</strong>, not ID Level.</div>
              <div>• Reaching <strong className="text-white">Lv.30</strong> from Lv.0 requires <strong className="text-amber-300">15,000,000,000 (15,000M)</strong> gifting coins, and levels above Lv.30 require <strong className="text-amber-300">1,500M+</strong> each.</div>
            </div>

            {rewards && (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {rewards.tasks.slice(0, 4).map((t) => {
                  const ready = t.progress >= t.target && !t.claimed;
                  return (
                    <div
                      key={t.taskKey}
                      className="p-2.5 rounded-xl bg-white/5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-white">{t.title}</div>
                        <div className="text-[10px] text-amber-300">+{t.rewardCoins.toLocaleString()} 🪙</div>
                      </div>
                      <button
                        type="button"
                        disabled={!ready}
                        onClick={async () => {
                          const res = await api.claimTask(t.taskKey);
                          onUpdateUser(res.user);
                          loadData();
                        }}
                        className="px-3 py-1 rounded-full bg-emerald-400 text-black text-[10px] font-extrabold disabled:opacity-40"
                      >
                        {t.claimed ? 'Claimed' : ready ? 'Claim' : `${t.progress}/${t.target}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ModalShell>
      )}

      {/* Settings Sheet */}
      {activeSheet === 'settings' && (
        <ModalShell title="Account Settings" onClose={() => setActiveSheet(null)}>
          <div className="space-y-2.5">
            <div className="relative overflow-hidden w-full py-3 px-4 rounded-2xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-100 text-xs font-bold flex items-center justify-between cursor-pointer">
              <span className="flex items-center gap-2 pointer-events-none">
                <Camera className="w-4 h-4 text-amber-300" />
                <span>{uploadingAvatar ? 'Uploading Profile DP...' : 'Change Profile DP (Mobile Gallery)'}</span>
              </span>
              <ChevronRight className="w-4 h-4 pointer-events-none" />
              {renderDpGalleryInput('rounded-2xl')}
            </div>

            <button
              type="button"
              onClick={openEdit}
              className="w-full py-3 px-4 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center justify-between"
            >
              <span className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-300" /> Edit Profile Info
              </span>
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSheet(null);
                if (onOpenSvipEntry) {
                  onOpenSvipEntry();
                } else {
                  onOpenSvip();
                }
              }}
              className="w-full py-3 px-4 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-100 text-xs font-bold flex items-center justify-between"
            >
              <span className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-cyan-300" /> SVIP Room Entry &amp; Sound Settings
              </span>
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={togglingStealth || user.svipLevel < 6}
              onClick={() => void handleToggleStealthVisitor()}
              className={`w-full py-3 px-4 rounded-2xl border text-xs font-bold flex items-center justify-between transition ${
                user.svipLevel >= 6
                  ? user.hideOnlineVisitor
                    ? 'bg-fuchsia-500/20 border-fuchsia-400/45 text-fuchsia-100'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                  : 'bg-white/5 border-white/10 text-slate-400 opacity-75 cursor-not-allowed'
              }`}
            >
              <span className="flex items-center gap-2 text-left">
                {user.hideOnlineVisitor ? (
                  <EyeOff className="w-4 h-4 text-fuchsia-300 shrink-0" />
                ) : (
                  <Eye className="w-4 h-4 text-amber-300 shrink-0" />
                )}
                <span>
                  Hide ID in Room Online Visitors
                  <span className="block text-[10px] font-medium text-slate-300">
                    {user.svipLevel >= 6
                      ? user.hideOnlineVisitor
                        ? 'Stealth ON — Hidden in Room Visitors'
                        : 'Visible in Room Visitors (SVIP 6–7)'
                      : 'Exclusive for SVIP 6 & SVIP 7'}
                  </span>
                </span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                  user.svipLevel < 6
                    ? 'bg-slate-700 text-slate-300'
                    : user.hideOnlineVisitor
                    ? 'bg-fuchsia-400 text-black'
                    : 'bg-white/15 text-slate-200'
                }`}
              >
                {user.svipLevel < 6 ? 'SVIP 6+' : user.hideOnlineVisitor ? 'HIDDEN' : 'VISIBLE'}
              </span>
            </button>

            {canAccessAdmin && (
              <button
                type="button"
                onClick={() => {
                  setActiveSheet(null);
                  onOpenAdmin();
                }}
                className="w-full py-3 px-4 rounded-2xl bg-amber-400/15 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center justify-between"
              >
                <span className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-amber-300" /> Admin Panel (Passcode)
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="w-full py-3 px-4 rounded-2xl bg-rose-500/20 border border-rose-500/30 text-rose-200 text-xs font-bold flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </ModalShell>
      )}

      {/* Edit Profile Modal */}
      {activeSheet === 'edit' && (
        <ModalShell title="Edit Profile" onClose={() => setActiveSheet(null)}>
          <form onSubmit={handleSaveProfile} className="space-y-3">
            {/* Profile DP Mobile Gallery Selector (Photo + SVIP 5-7 Video DP) */}
            <div className="p-2.5 rounded-2xl bg-black/35 border border-white/15 space-y-2.5">
              <div className="flex items-center justify-between gap-2.5">
                <div className="relative flex items-center gap-3 min-w-0 cursor-pointer">
                  <VideoVipFrame
                    src={user.avatarUrl}
                    name={user.username}
                    svipLevel={user.svipLevel}
                    vipLevel={user.vipLevel}
                    equippedFrame={user.equippedFrame}
                    selectedFrameId={user.selectedFrameId}
                    frameEquipped={user.frameEquipped}
                    size="sm"
                    showBadge={false}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span>Profile DP</span>
                      {isVideoAvatarUrl(user.avatarUrl) && (
                        <span className="px-1.5 py-0.2 rounded-full bg-fuchsia-500/30 border border-fuchsia-400/50 text-[9px] font-black text-fuchsia-200">
                          VIDEO
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {user.svipLevel >= 5
                        ? 'Auto-fits frame · Photo or Video DP (SVIP 5–7)'
                        : 'Auto-fits active frame · Select from Gallery'}
                    </div>
                  </div>
                  {renderDpGalleryInput('rounded-xl')}
                </div>
                <div className="relative overflow-hidden px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-[11px] font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer">
                  <Camera className="w-3.5 h-3.5 pointer-events-none" />
                  <span className="pointer-events-none">{uploadingAvatar ? 'Uploading...' : 'Photo DP'}</span>
                  {renderDpGalleryInput('rounded-xl')}
                </div>
              </div>

              {/* Dedicated SVIP 5, 6 & 7 Video Profile Upload Row */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-amber-200 flex items-center gap-1">
                    <Video className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
                    <span>Video Profile DP</span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {user.svipLevel >= 5
                      ? 'MP4 / WebM / MOV up to 15MB · Plays live in your frame'
                      : 'Unlock at SVIP 5, 6 or 7 to set a Video Profile'}
                  </div>
                </div>
                {user.svipLevel >= 5 ? (
                  <div className="relative overflow-hidden px-3 py-1.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-amber-400 text-black text-[11px] font-black flex items-center gap-1 shrink-0 cursor-pointer shadow">
                    <Video className="w-3.5 h-3.5 pointer-events-none" />
                    <span className="pointer-events-none">{uploadingAvatar ? 'Uploading...' : 'Upload Video'}</span>
                    {renderVideoDpInput('rounded-xl')}
                  </div>
                ) : (
                  <span className="px-2.5 py-1 rounded-xl bg-white/10 border border-white/15 text-[10px] font-extrabold text-amber-300 shrink-0">
                    SVIP 5–7 Only
                  </span>
                )}
              </div>

              {feedback && (
                <div className="text-[11px] font-semibold text-emerald-300">{feedback}</div>
              )}
              {errorMsg && (
                <div className="text-[11px] font-semibold text-rose-300">{errorMsg}</div>
              )}
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Username</label>
              <input
                type="text"
                required
                minLength={2}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Registered Mobile Number</label>
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="e.g. 03001234567 or +923001234567"
                className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
              />
              <p className="text-[10px] text-slate-400 mt-0.5">
                Unique per ID — sign in with this number anytime to open this exact ID &amp; level.
              </p>
            </div>

            {/* SVIP Premium Colored Name Selector */}
            <div className="p-2.5 rounded-2xl bg-black/35 border border-amber-400/25 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-amber-200">SVIP Premium Name Color</span>
                {user.svipLevel < 1 && (
                  <span className="text-[10px] text-amber-300">Opens at 1M SVIP Pts</span>
                )}
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {SVIP_NAME_COLORS.map((color) => {
                  const active = editNameColor === color.id;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      disabled={user.svipLevel < 1 && color.id !== 'default'}
                      onClick={() => setEditNameColor(color.id)}
                      className={`p-1 rounded-xl border text-center transition disabled:opacity-40 ${
                        active ? `${color.borderClass} bg-white/15` : 'border-white/10 bg-black/30'
                      }`}
                    >
                      <div className={`w-full h-2.5 rounded-full bg-gradient-to-r ${color.swatchClass}`} />
                    </button>
                  );
                })}
              </div>
              {user.svipLevel >= 1 && (
                <div className="text-xs font-black">
                  Preview:{' '}
                  <span className={getNameColorClass(editNameColor, user.svipLevel)}>
                    {editName || user.username}
                  </span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Gender</label>
                <select
                  value={editGender}
                  onChange={(e) => setEditGender(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                >
                  <option value="Male" className="bg-[#170933]">Male</option>
                  <option value="Female" className="bg-[#170933]">Female</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Age</label>
                <input
                  type="number"
                  min={18}
                  max={99}
                  value={editAge}
                  onChange={(e) => setEditAge(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Bio</label>
              <textarea
                rows={2}
                maxLength={200}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Country</label>
                <select
                  value={editCountry}
                  onChange={(e) => setEditCountry(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                >
                  {COUNTRIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c} className="bg-[#170933]">{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Language</label>
                <select
                  value={editLanguage}
                  onChange={(e) => setEditLanguage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                >
                  {LANGUAGES.filter((l) => l !== 'All').map((l) => (
                    <option key={l} value={l} className="bg-[#170933]">{l}</option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-xs font-extrabold text-white"
            >
              Save Changes
            </button>
          </form>
        </ModalShell>
      )}

      {/* Followers / Following Modal */}
      {connTab && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#170933] border border-fuchsia-400/25 rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConnTab('followers')}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold ${
                    connTab === 'followers' ? 'bg-fuchsia-600 text-white' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  Followers ({followers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConnTab('following')}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold ${
                    connTab === 'following' ? 'bg-fuchsia-600 text-white' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  Following ({following.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setConnTab(null)}
                className="p-1.5 rounded-xl bg-white/5 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {(connTab === 'followers' ? followers : following).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setConnTab(null);
                    onSelectUser(u.id);
                  }}
                  className="w-full p-2.5 rounded-xl bg-white/5 hover:bg-white/10 flex items-center gap-3 text-left"
                >
                  <VideoVipFrame
                    src={u.avatar_url}
                    name={u.username}
                    svipLevel={u.svip_level}
                    vipLevel={u.vip_level}
                    equippedFrame={u.equipped_frame}
                    selectedFrameId={u.selected_frame_id}
                    frameEquipped={u.frame_equipped !== 0}
                    size="xs"
                    showBadge={false}
                  />
                  <div className="min-w-0">
                    <div className={`text-xs font-bold truncate ${getNameColorClass(u.name_color, u.svip_level)}`}>
                      {u.username}
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                      <CustomUidPlate uid={u.unique_uid} size="xs" />
                      <span>• Lv.{u.user_level}{(u.svip_level || 0) > 0 ? ` • SVIP ${u.svip_level}` : ''}</span>
                    </div>
                  </div>
                </button>
              ))}
              {(connTab === 'followers' ? followers : following).length === 0 && (
                <div className="text-center text-xs text-slate-400 py-6">No users here yet.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PROFILE BACKGROUND PICKER / UPLOAD SHEET */}
      {activeSheet === 'background' && (
        <ModalShell title="Profile Background" onClose={() => setActiveSheet(null)}>
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-0.5">
            {/* Live Preview */}
            <div className="relative h-32 rounded-2xl overflow-hidden border border-white/15 bg-gradient-to-br from-[#1b0b36] via-[#2b1055] to-[#120624]">
              {resolveProfileTheme(user.equippedProfileTheme)?.imageUrl ? (
                <>
                  <img
                    src={resolveProfileTheme(user.equippedProfileTheme)!.imageUrl}
                    alt="Current Profile Background"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/25 to-black/70" />
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-xs text-slate-300 gap-1">
                  <ImageIcon className="w-6 h-6 text-fuchsia-300" />
                  <span>Default Profile Card Background</span>
                </div>
              )}
              <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-white drop-shadow">
                  {resolveProfileTheme(user.equippedProfileTheme)?.name || 'Default Background'}
                </span>
                {user.equippedProfileTheme && (
                  <button
                    type="button"
                    disabled={uploadingBg}
                    onClick={() => handleSelectProfileBgPreset('')}
                    className="px-2.5 py-1 rounded-full bg-rose-500/80 hover:bg-rose-500 text-white text-[10px] font-bold flex items-center gap-1 disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>
            </div>

            {/* Upload From Mobile Gallery */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-indigo-600 p-3.5 text-center border border-fuchsia-300/40 shadow-lg cursor-pointer hover:brightness-110 transition">
              <div className="pointer-events-none flex items-center justify-center gap-2 text-white font-display font-extrabold text-sm">
                <Upload className="w-4 h-4" />
                <span>{uploadingBg ? 'Saving Background...' : 'Upload Photo from Gallery'}</span>
              </div>
              <div className="pointer-events-none text-[10.5px] text-fuchsia-100 mt-0.5">
                Shown on your Profile &amp; User Card · Saved to Cloud
              </div>
              <input
                type="file"
                accept="image/*"
                disabled={uploadingBg}
                onChange={handleProfileBgSelected}
                aria-label="Upload Profile Background"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
              />
            </div>

            {/* Curated HD Backdrops */}
            <div className="space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                HD Profile Backdrops
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {BUILTIN_PROFILE_THEMES.map((theme) => {
                  const locked = theme.minSvipLevel > 0 && user.svipLevel < theme.minSvipLevel;
                  const active = user.equippedProfileTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={uploadingBg || locked}
                      onClick={() => handleSelectProfileBgPreset(theme.id)}
                      className={`relative h-24 rounded-2xl overflow-hidden border-2 text-left transition ${
                        active
                          ? 'border-amber-300 ring-2 ring-amber-300/40'
                          : 'border-white/15 hover:border-fuchsia-300/60'
                      } ${locked ? 'opacity-55 cursor-not-allowed' : ''}`}
                    >
                      <img
                        src={theme.imageUrl}
                        alt={theme.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                      <div className="absolute bottom-1.5 left-2 right-2">
                        <div className="text-[11px] font-extrabold text-white truncate">
                          {theme.name}
                        </div>
                        <div className="text-[9.5px] font-bold text-amber-200">
                          {active
                            ? '✓ Equipped'
                            : locked
                            ? `SVIP ${theme.minSvipLevel}+`
                            : 'Tap to Apply'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalShell>
      )}

      {activeSheet === 'super_admin_console' && user.superAdminBadge && (
        <SuperAdminConsoleModal onClose={() => setActiveSheet(null)} />
      )}

    </div>
  );
};

const MenuRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  sub?: string;
  badge?: React.ReactNode;
  onClick: () => void;
}> = ({ icon, label, sub, badge, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-blue-50/80 text-left transition"
  >
    <div className="flex items-center gap-3">
      {icon}
      <span className="text-sm font-bold text-slate-900">{label}</span>
    </div>
    <div className="flex items-center gap-2 text-xs text-slate-500">
      {badge}
      {sub && <span className="font-semibold text-blue-700">{sub}</span>}
      <ChevronRight className="w-4 h-4 text-slate-400" />
    </div>
  </button>
);

const ModalShell: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({
  title,
  onClose,
  children,
}) => (
  <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
    <div className="w-full max-w-md bg-[#170933] border border-fuchsia-400/25 rounded-3xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-bold text-base text-white">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-xl bg-white/5 text-slate-300"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {children}
    </div>
  </div>
);
