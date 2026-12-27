import React, { useMemo, useState } from 'react';
import { Car, Crown, Eye, EyeOff, HelpCircle, Pencil, Plus, Shield, Sparkles, Star, Users } from 'lucide-react';
import { MedalItem, UserProfileShowcase } from '../types';
import {
  DEFAULT_SVIP_FRAMES,
  STORE_ENTRY_MEDIA,
  resolveActiveFrame,
  useFrameCatalog,
} from '../constants/frameCatalog';
import { GiftVisual } from './GiftVisual';
import { CpHeartLevelBadge } from './CpHeartLevelBadge';

interface RoomProfileShowcaseProps {
  user: {
    id: string;
    username: string;
    uniqueUid: string;
    avatarUrl: string;
    bio?: string;
    svipLevel: number;
    vipLevel?: number;
    userLevel: number;
    followersCount?: number;
    followingCount?: number;
    visitorsCount?: number;
    equippedFrame?: string;
    selectedFrameId?: string;
    frameEquipped?: boolean;
    superAdminBadge?: boolean;
    coinSellerBadge?: boolean;
    officialBadgeActive?: boolean;
    csBadgeActive?: boolean;
    guideBadgeActive?: boolean;
    medals?: MedalItem[];
    showcase?: UserProfileShowcase;
  };
  loading?: boolean;
  isSelf: boolean;
  onInspectUser?: (userId: string) => void;
  onInviteCp?: () => void;
  onInviteBestFriend?: () => void;
  onSendFirstGift?: () => void;
  onOpenFamily?: () => void;
  onOpenCpHub?: () => void;
  embeddedInFullProfile?: boolean;
}

const renderStars = (count: number) => {
  const safeCount = Math.min(3, Math.max(1, Math.trunc(count || 1)));
  return (
    <div className="flex items-center justify-center gap-0.5 mt-1">
      {Array.from({ length: safeCount }).map((_, idx) => (
        <Star
          key={idx}
          className="w-3 h-3 text-amber-400 fill-amber-400 drop-shadow-[0_1px_1px_rgba(217,119,6,0.45)]"
        />
      ))}
    </div>
  );
};

export const RoomProfileShowcase: React.FC<RoomProfileShowcaseProps> = ({
  user,
  loading = false,
  isSelf,
  onInspectUser,
  onInviteCp,
  onInviteBestFriend,
  onSendFirstGift,
  onOpenFamily,
  onOpenCpHub,
  embeddedInFullProfile = false,
}) => {
  const frameCatalog = useFrameCatalog();
  const [helpTip, setHelpTip] = useState<'cp' | 'bf' | null>(null);
  const [giftsVisible, setGiftsVisible] = useState(true);

  const showcase = user.showcase;
  const followingCount = Number(user.followingCount ?? 0);
  const followersCount = Number(user.followersCount ?? 0);
  const visitorsCount = Number(user.visitorsCount ?? 0);

  // Merge owned store frames + unlocked SVIP frames + equipped frame (all real, deduplicated)
  const displayFrames = useMemo(() => {
    const items: Array<{ id: string; name: string; assetUrl: string; stars: number }> = [];
    const seen = new Set<string>();

    const activeResolved = resolveActiveFrame(
      {
        svipLevel: user.svipLevel,
        vipLevel: user.vipLevel,
        equippedFrame: user.equippedFrame,
        selectedFrameId: user.selectedFrameId,
        frameEquipped: user.frameEquipped,
      },
      frameCatalog
    );
    if (activeResolved?.assetUrl && !seen.has(activeResolved.id)) {
      seen.add(activeResolved.id);
      items.push({
        id: activeResolved.id,
        name: activeResolved.name,
        assetUrl: activeResolved.assetUrl,
        stars: activeResolved.svipLevel >= 5 ? 3 : activeResolved.svipLevel >= 3 ? 2 : 1,
      });
    }

    for (const sf of showcase?.frames || []) {
      if (seen.has(sf.id)) continue;
      const resolved = resolveActiveFrame({ selectedFrameId: sf.id, frameEquipped: true }, frameCatalog);
      const url = sf.assetUrl || resolved?.assetUrl || '';
      if (!url) continue;
      seen.add(sf.id);
      items.push({
        id: sf.id,
        name: sf.name || resolved?.name || 'Frame',
        assetUrl: url,
        stars: sf.stars || 2,
      });
    }

    const svipTier = Math.min(7, Math.max(0, Math.trunc(Number(user.svipLevel || 0))));
    if (svipTier >= 1) {
      const svipFrames = (frameCatalog.length ? frameCatalog : DEFAULT_SVIP_FRAMES)
        .filter((f) => f.svipLevel >= 1 && f.svipLevel <= svipTier && f.isEnabled)
        .sort((a, b) => b.svipLevel - a.svipLevel);
      for (const f of svipFrames) {
        if (seen.has(f.id) || !f.assetUrl) continue;
        seen.add(f.id);
        items.push({
          id: f.id,
          name: f.name,
          assetUrl: f.assetUrl,
          stars: f.svipLevel >= 5 ? 3 : f.svipLevel >= 3 ? 2 : 1,
        });
      }
    }

    return items.slice(0, 6);
  }, [
    frameCatalog,
    showcase?.frames,
    user.equippedFrame,
    user.frameEquipped,
    user.selectedFrameId,
    user.svipLevel,
    user.vipLevel,
  ]);

  // Real unlocked honor badges & medals
  const displayBadges = useMemo(() => {
    const badges: Array<{
      id: string;
      title: string;
      icon: string;
      gradient: string;
      ringColor: string;
      stars: number;
    }> = [];

    if (user.superAdminBadge) {
      badges.push({
        id: 'role_super_admin',
        title: 'Super Admin',
        icon: '👑',
        gradient: 'from-fuchsia-600 via-purple-600 to-amber-400',
        ringColor: 'border-amber-300',
        stars: 3,
      });
    }
    if (user.officialBadgeActive) {
      badges.push({
        id: 'role_official',
        title: 'Official',
        icon: '⭐',
        gradient: 'from-amber-400 via-yellow-500 to-orange-500',
        ringColor: 'border-yellow-200',
        stars: 3,
      });
    }
    if (user.coinSellerBadge) {
      badges.push({
        id: 'role_coin_seller',
        title: 'Coin Seller',
        icon: '🪙',
        gradient: 'from-amber-500 via-yellow-400 to-emerald-500',
        ringColor: 'border-amber-300',
        stars: 2,
      });
    }
    if (user.csBadgeActive) {
      badges.push({
        id: 'role_cs',
        title: 'CS Support',
        icon: '🎧',
        gradient: 'from-cyan-500 via-sky-500 to-blue-600',
        ringColor: 'border-cyan-200',
        stars: 2,
      });
    }
    if (user.guideBadgeActive) {
      badges.push({
        id: 'role_guide',
        title: 'Guide',
        icon: '🧭',
        gradient: 'from-emerald-500 via-teal-500 to-amber-400',
        ringColor: 'border-emerald-200',
        stars: 2,
      });
    }
    if (user.svipLevel >= 1) {
      badges.push({
        id: `svip_badge_${user.svipLevel}`,
        title: `SVIP ${Math.min(7, user.svipLevel)}`,
        icon: '💎',
        gradient: 'from-purple-600 via-indigo-500 to-amber-400',
        ringColor: 'border-amber-300',
        stars: user.svipLevel >= 5 ? 3 : user.svipLevel >= 3 ? 2 : 1,
      });
    }

    for (const m of user.medals || []) {
      if (!m.unlocked) continue;
      badges.push({
        id: m.id,
        title: m.title,
        icon: m.icon || '🏅',
        gradient: m.color || 'from-amber-400 via-orange-500 to-rose-500',
        ringColor: 'border-amber-300',
        stars: 1,
      });
    }

    return badges.slice(0, 6);
  }, [
    user.coinSellerBadge,
    user.csBadgeActive,
    user.guideBadgeActive,
    user.medals,
    user.officialBadgeActive,
    user.superAdminBadge,
    user.svipLevel,
  ]);

  const vehicles = showcase?.vehicles || [];
  const bestFriends = showcase?.bestFriends || [];
  const receivedGifts = showcase?.receivedGifts || [];
  const cp = showcase?.cp || null;
  const family = showcase?.family || null;

  return (
    <div
      className={
        embeddedInFullProfile
          ? 'pt-3 space-y-4 bg-white text-slate-900'
          : 'mt-3 -mx-4 -mb-4 rounded-t-[22px] bg-white text-slate-900 px-3.5 pt-3 pb-5 space-y-3.5 shadow-[0_-8px_24px_rgba(0,0,0,0.25)]'
      }
    >
      {!embeddedInFullProfile && (
        <div className="flex justify-center -mt-1 mb-0.5">
          <div className="w-9 h-1 rounded-full bg-slate-200" />
        </div>
      )}

      {/* About Me / Bio (and stats only when standalone) */}
      <div className="space-y-2.5">
        {!embeddedInFullProfile && (
          <div className="flex items-center gap-3 text-[12px]">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-medium">Following</span>
              <span className="text-slate-900 font-extrabold">{followingCount.toLocaleString()}</span>
            </div>
            <span className="h-3 w-px bg-slate-200" />
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-medium">Fans</span>
              <span className="text-slate-900 font-extrabold">{followersCount.toLocaleString()}</span>
            </div>
            <span className="h-3 w-px bg-slate-200" />
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-medium">Visitors</span>
              <span className="text-slate-900 font-extrabold">{visitorsCount.toLocaleString()}</span>
            </div>
          </div>
        )}

        {embeddedInFullProfile && (
          <h4 className="text-[15px] font-extrabold text-slate-900 tracking-tight">About Me</h4>
        )}

        <div className="flex items-center gap-1.5 text-[12.5px] text-slate-500">
          <Pencil className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          <span className="leading-relaxed">
            {user.bio && user.bio.trim().length > 0
              ? user.bio
              : 'Say something interesting about yourself ✨'}
          </span>
        </div>
      </div>

      {/* FAMILY */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-[15px] font-extrabold text-slate-900 tracking-tight">Family</h4>
        </div>

        {family ? (
          <button
            type="button"
            onClick={() => onOpenFamily?.()}
            className="w-full text-left relative rounded-2xl overflow-hidden border-2 border-amber-300/90 bg-gradient-to-r from-[#0d6c40] via-[#139058] to-[#0b5e39] px-3 py-2.5 shadow-[0_6px_18px_rgba(16,120,74,0.28)] active:scale-[0.99] transition"
          >
            {/* Subtle golden filigree wing accent */}
            <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-20">
              <Crown className="w-16 h-16 text-amber-200" />
            </div>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-200/80 to-transparent" />

            <div className="relative z-10 flex items-center gap-3">
              {/* Hex/Royal framed family crest */}
              <div className="relative w-12 h-12 shrink-0 rounded-xl p-[2px] bg-gradient-to-b from-amber-200 via-amber-400 to-amber-700 shadow-md">
                <div className="w-full h-full rounded-[10px] overflow-hidden bg-slate-950 flex items-center justify-center">
                  {family.avatarUrl ? (
                    <img
                      src={family.avatarUrl}
                      alt={family.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Shield className="w-6 h-6 text-amber-300" />
                  )}
                </div>
                <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 text-[10px] leading-none">
                  👑
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-emerald-950/75 border border-amber-300/80 text-[10px] font-black text-amber-200 shadow-sm">
                    Lv.{family.level}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-950/55 border border-amber-300/50 text-[11px] font-black text-amber-200 uppercase tracking-wide truncate max-w-[140px]">
                    {family.name}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-400/25 border border-emerald-200/50 text-[10px] font-bold text-white">
                    {family.role}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-[11px] font-semibold text-emerald-100/95">
                  <span>Family ID: {family.code}</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3 text-emerald-200" />
                    {family.memberCount}/{family.maxMembers}
                  </span>
                </div>
              </div>
            </div>
          </button>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 flex items-center justify-between text-slate-400">
            <div className="flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-slate-300" />
              <span className="text-xs font-semibold">
                {loading ? 'Loading family...' : 'No Family Yet'}
              </span>
            </div>
            {isSelf && onOpenFamily && (
              <button
                type="button"
                onClick={onOpenFamily}
                className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold"
              >
                Explore
              </button>
            )}
          </div>
        )}
      </div>

      {/* CP */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-[15px] font-extrabold text-slate-900 tracking-tight">CP</h4>
          <button
            type="button"
            onClick={() => setHelpTip(helpTip === 'cp' ? null : 'cp')}
            className="text-slate-400 hover:text-slate-600 p-0.5"
            aria-label="CP Info"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>

        {helpTip === 'cp' && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-700 font-medium">
            Bind a special CP partner to unlock Couple Level, heart ring effects, and exclusive CP perks.
          </div>
        )}

        <div
          onClick={() => {
            if (!cp) onInviteCp?.();
          }}
          className={`relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#ea3d88] via-[#dd397e] to-[#ec5b9f] px-3.5 pt-7 pb-4 shadow-[0_8px_22px_rgba(225,57,126,0.28)] ${
            !cp ? 'cursor-pointer active:scale-[0.99] transition' : ''
          }`}
        >
          {/* Decorative soft pink diagonal sheen */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(255,255,255,0.22),transparent_55%)]" />
          <div className="pointer-events-none absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-amber-200/70 rounded-tl-md" />
          <div className="pointer-events-none absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-amber-200/70 rounded-tr-md" />
          <div className="pointer-events-none absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-amber-200/70 rounded-bl-md" />
          <div className="pointer-events-none absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-amber-200/70 rounded-br-md" />

          {/* Top centered Lv.X golden ribbon */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 px-6 py-0.5 rounded-b-xl bg-gradient-to-b from-[#fde4ad] via-[#f1be6f] to-[#d9973f] border-x border-b border-amber-100/80 shadow-md">
            <span className="text-[11px] font-black text-[#6d3706]">
              Lv.{cp ? cp.level : 0}
            </span>
          </div>

          <div className="relative z-10 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            {/* Left: User DP, Name & ID */}
            <div className="flex flex-col items-center min-w-0">
              <div className="w-14 h-14 rounded-full p-[2px] bg-white/90 shadow-lg">
                <img
                  src={user.avatarUrl || 'https://api.dicebear.com/9.x/avataaars/svg?seed=user'}
                  alt={user.username}
                  className="w-full h-full rounded-full object-cover"
                />
              </div>
              <span className="mt-1.5 text-[11px] font-bold text-white truncate max-w-[100px]">
                {user.username}
              </span>
              <span className="text-[9px] font-bold text-white/90 bg-black/20 px-2 py-0.5 rounded-full mt-0.5">
                ID: {user.uniqueUid}
              </span>
            </div>

            {/* Center: Heartbeat line + Gem Heart */}
            <div className="flex items-center justify-center gap-1">
              <svg viewBox="0 0 36 16" className="w-7 h-3.5 text-white/85" fill="none">
                <path
                  d="M0 8 H10 L14 3 L19 13 L23 8 H36"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <CpHeartLevelBadge level={cp ? cp.level : 1} size="lg" />
              <svg viewBox="0 0 36 16" className="w-7 h-3.5 text-white/85" fill="none">
                <path
                  d="M0 8 H13 L17 13 L22 3 L26 8 H36"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* Right: CP Partner or + Invite */}
            {cp ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectUser?.(cp.partnerId);
                }}
                className="flex flex-col items-center min-w-0 active:scale-95 transition"
              >
                <div className="w-14 h-14 rounded-full p-[2px] bg-white/90 shadow-lg">
                  <img
                    src={
                      cp.partnerAvatarUrl ||
                      'https://api.dicebear.com/9.x/avataaars/svg?seed=cp'
                    }
                    alt={cp.partnerUsername}
                    className="w-full h-full rounded-full object-cover"
                  />
                </div>
                <span className="mt-1.5 text-[11px] font-bold text-white truncate max-w-[100px]">
                  {cp.partnerUsername}
                </span>
                <span className="text-[9px] font-bold text-white/90 bg-black/20 px-2 py-0.5 rounded-full mt-0.5">
                  ID: {cp.partnerUniqueUid}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInviteCp?.();
                }}
                className="flex flex-col items-center min-w-0 active:scale-95 transition"
              >
                <div className="w-14 h-14 rounded-full bg-white/85 border-2 border-white shadow-lg flex items-center justify-center text-rose-500 hover:bg-white">
                  <Plus className="w-6 h-6 stroke-[2.5]" />
                </div>
                <span className="mt-1.5 text-[10px] font-bold text-white/95 text-center leading-tight">
                  {isSelf ? 'Invite CP' : 'Invite CP'}
                </span>
                <span className="mt-0.5 px-2.5 py-0.5 rounded-full bg-gradient-to-b from-[#fff7dc] via-[#f9d488] to-[#eba947] text-[#7a3f06] text-[9px] font-extrabold shadow-sm">
                  Tap to Invite
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* BEST FRIEND (6-slot 3x2 sky-blue cards) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-[15px] font-extrabold text-slate-900 tracking-tight">Best Friend</h4>
          <button
            type="button"
            onClick={() => setHelpTip(helpTip === 'bf' ? null : 'bf')}
            className="text-slate-400 hover:text-slate-600 p-0.5"
            aria-label="Best Friend Info"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>

        {helpTip === 'bf' && (
          <div className="rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-[11px] text-sky-700 font-medium">
            Up to 6 close Best Friends can be showcased here. Tap Invite to send a Best Friend request.
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          {Array.from({ length: 6 }).map((_, idx) => {
            const bf = bestFriends[idx];
            if (bf) {
              return (
                <button
                  key={bf.id}
                  type="button"
                  onClick={() => onInspectUser?.(bf.userId)}
                  className="relative rounded-2xl bg-gradient-to-b from-[#a7ceff] via-[#83b5fb] to-[#74a3f5] border border-blue-200/90 pt-0 pb-2.5 px-1.5 flex flex-col items-center shadow-sm active:scale-95 transition overflow-hidden"
                >
                  <div className="px-3.5 py-0.5 rounded-b-lg bg-[#598ce8] text-[9px] font-black text-white tracking-wider shadow-sm">
                    BF
                  </div>
                  <div className="mt-2.5 w-11 h-11 rounded-full p-[1.5px] bg-white shadow-md">
                    <img
                      src={
                        bf.avatarUrl ||
                        'https://api.dicebear.com/9.x/avataaars/svg?seed=bf'
                      }
                      alt={bf.username}
                      className="w-full h-full rounded-full object-cover"
                    />
                  </div>
                  <span className="mt-2 w-full truncate px-2 py-0.5 rounded-full bg-gradient-to-b from-[#fff5d6] via-[#f9d387] to-[#ebae52] border border-white/80 text-[10px] font-extrabold text-[#7a3f06] shadow-sm text-center">
                    {bf.username}
                  </span>
                </button>
              );
            }

            return (
              <div
                key={`bf_empty_${idx}`}
                onClick={() => onInviteBestFriend?.()}
                className="relative rounded-2xl bg-gradient-to-b from-[#a7ceff] via-[#83b5fb] to-[#74a3f5] border border-blue-200/90 pt-0 pb-2.5 px-1.5 flex flex-col items-center shadow-sm overflow-hidden cursor-pointer active:scale-95 transition"
              >
                <div className="px-3.5 py-0.5 rounded-b-lg bg-[#598ce8] text-[9px] font-black text-white tracking-wider shadow-sm">
                  BF
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onInviteBestFriend?.();
                  }}
                  className="mt-2.5 w-10 h-10 rounded-full bg-[#5b8ee7]/85 border-2 border-white/40 flex items-center justify-center text-white shadow-inner hover:bg-[#4e82e0] active:scale-95 transition"
                  aria-label="Invite Best Friend"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onInviteBestFriend?.();
                  }}
                  className="mt-2 px-3.5 py-0.5 rounded-full bg-gradient-to-b from-[#fff7dc] via-[#f9d488] to-[#eba947] border border-white/85 text-[10px] font-extrabold text-[#7a3f06] shadow-sm active:scale-95 transition"
                >
                  Invite
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* VEHICLES */}
      <div className="space-y-2">
        <h4 className="text-[15px] font-extrabold text-slate-900 tracking-tight">Vehicles</h4>
        {vehicles.length > 0 ? (
          <div className="grid grid-cols-3 gap-2.5">
            {vehicles.slice(0, 6).map((v) => {
              const imgSrc = v.previewUrl || STORE_ENTRY_MEDIA[v.id]?.imageUrl || '';
              return (
                <div
                  key={v.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-2 flex flex-col items-center text-center"
                >
                  <div className="w-14 h-14 rounded-xl overflow-hidden flex items-center justify-center bg-white shadow-sm">
                    {imgSrc ? (
                      <img src={imgSrc} alt={v.name} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-2xl">{v.icon || '🏎️'}</span>
                    )}
                  </div>
                  <div className="mt-1 text-[10px] font-bold text-slate-700 truncate w-full">
                    {v.name}
                  </div>
                  {renderStars(v.stars)}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="inline-flex items-center gap-3 px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/60">
            <Car className="w-7 h-7 text-slate-300" />
            <span className="text-[12px] font-semibold text-slate-400">No Vehicles Yet</span>
          </div>
        )}
      </div>

      {/* FRAMES */}
      <div className="space-y-2">
        <h4 className="text-[15px] font-extrabold text-slate-900 tracking-tight">Frames</h4>
        {displayFrames.length > 0 ? (
          <div className="grid grid-cols-3 gap-3">
            {displayFrames.map((f) => (
              <div key={f.id} className="flex flex-col items-center text-center">
                <div className="w-16 h-16 flex items-center justify-center">
                  <img
                    src={f.assetUrl}
                    alt={f.name}
                    className="w-16 h-16 object-contain drop-shadow-[0_3px_8px_rgba(15,23,42,0.16)]"
                  />
                </div>
                {renderStars(f.stars)}
              </div>
            ))}
          </div>
        ) : (
          <div className="inline-flex items-center gap-2.5 px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/60 text-slate-400 text-[12px] font-semibold">
            <Sparkles className="w-4 h-4 text-slate-300" />
            <span>No Frames Unlocked Yet</span>
          </div>
        )}
      </div>

      {/* BADGES */}
      <div className="space-y-2">
        <h4 className="text-[15px] font-extrabold text-slate-900 tracking-tight">Badges</h4>
        {displayBadges.length > 0 ? (
          <div className="grid grid-cols-3 gap-3">
            {displayBadges.map((b) => (
              <div key={b.id} className="flex flex-col items-center text-center">
                <div
                  className={`w-14 h-14 rounded-full p-[2.5px] bg-gradient-to-br ${b.gradient} border-2 ${b.ringColor} shadow-[0_4px_12px_rgba(245,158,11,0.28)] flex items-center justify-center`}
                >
                  <div className="w-full h-full rounded-full bg-black/25 backdrop-blur-[1px] flex flex-col items-center justify-center">
                    <span className="text-xl leading-none">{b.icon}</span>
                  </div>
                </div>
                <div className="mt-1 text-[10px] font-bold text-slate-700 truncate max-w-[92px]">
                  {b.title}
                </div>
                {renderStars(b.stars)}
              </div>
            ))}
          </div>
        ) : (
          <div className="inline-flex items-center gap-2.5 px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/60 text-slate-400 text-[12px] font-semibold">
            <Crown className="w-4 h-4 text-slate-300" />
            <span>No Badges Earned Yet</span>
          </div>
        )}
      </div>

      {/* GIFTS WALL */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-[15px] font-extrabold text-slate-900 tracking-tight">Gifts</h4>
          <button
            type="button"
            onClick={() => setGiftsVisible((prev) => !prev)}
            className="text-slate-500 hover:text-slate-800 p-1"
            aria-label={giftsVisible ? 'Hide Gifts' : 'Show Gifts'}
          >
            {giftsVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        </div>

        {!giftsVisible ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-center text-[11px] font-semibold text-slate-400">
            Gift wall hidden
          </div>
        ) : receivedGifts.length > 0 ? (
          <div className="grid grid-cols-4 gap-3">
            {receivedGifts.map((g) => (
              <div key={g.giftId} className="flex flex-col items-center text-center">
                <div className="w-13 h-13 flex items-center justify-center">
                  <GiftVisual
                    icon={g.icon}
                    videoUrl={g.videoUrl}
                    name={g.name}
                    className="w-12 h-12"
                  />
                </div>
                <span className="mt-1 text-[11px] font-semibold text-slate-500">
                  x{g.count.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 flex items-center justify-between">
            <span className="text-[12px] font-semibold text-slate-400">
              {loading ? 'Loading received gifts...' : 'No Gifts Received Yet'}
            </span>
            {!isSelf && onSendFirstGift && (
              <button
                type="button"
                onClick={onSendFirstGift}
                className="px-3 py-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[10px] font-extrabold shadow-sm"
              >
                Send Gift
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
