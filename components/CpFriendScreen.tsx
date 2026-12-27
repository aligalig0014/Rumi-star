import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  Crown,
  Plus,
  Lock,
  Check,
  X,
  CheckCircle2,
  Search,
  Sparkles,
  Heart,
  Shield,
  Users,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { CompactUser, CpRelation, UserProfile } from '../types';
import { UserAvatar } from './MediaFallback';
import { CpHeartLevelBadge } from './CpHeartLevelBadge';
import { resolveEffectiveVipLevel } from '../constants/vipEntries';

interface CpFriendScreenProps {
  user: UserProfile;
  initialMode?: 'cp' | 'friend';
  onBack: () => void;
}

const CP_PRIVILEGES = [
  { key: 'gift', label: 'Exclusive Gift', icon: '💐', minLv: 1 },
  { key: 'icon', label: 'CP Heart Icon', icon: '💖', minLv: 1 },
  { key: 'badge', label: 'Royal Badge', icon: '🛡️', minLv: 1 },
  { key: 'frame', label: 'Couple Frame', icon: '🖼️', minLv: 2 },
  { key: 'bg', label: 'Palace Theme', icon: '🏰', minLv: 3 },
  { key: 'emoji', label: 'Love Emoji Pack', icon: '🥰', minLv: 4 },
];

const CP_RINGS = [
  {
    id: 'ring_diamond',
    name: 'Crystal Angel Ring',
    lv: 1,
    gemColor: '#ec4899',
    accentColor: '#fbcfe8',
    tagline: 'Radiant rose-diamond band',
  },
  {
    id: 'ring_rose',
    name: 'Crimson Rose Ring',
    lv: 1,
    gemColor: '#e11d48',
    accentColor: '#fecdd3',
    tagline: 'Ruby blossom eternity band',
  },
  {
    id: 'ring_watermelon',
    name: 'Sweet Summer Ring',
    lv: 2,
    gemColor: '#fb7185',
    accentColor: '#bef264',
    tagline: 'Playful jewel fruit charm ring',
  },
  {
    id: 'ring_crown',
    name: 'Royal Sovereign Band',
    lv: 4,
    gemColor: '#f59e0b',
    accentColor: '#fef08a',
    tagline: 'Imperial crowned diamond band',
  },
];

function computeBondDays(createdAt?: string): number {
  if (!createdAt) return 1;
  const normalized = createdAt.includes('T') ? createdAt : `${createdAt.replace(' ', 'T')}Z`;
  const ts = Date.parse(normalized);
  if (Number.isNaN(ts)) return 1;
  return Math.max(1, Math.floor((Date.now() - ts) / 86400000) + 1);
}

/** Ornate gold filigree corner SVG used on the cream-pink cards */
const GoldCornerOrnament: React.FC<{ position: 'tl' | 'tr' | 'bl' | 'br' }> = ({ position }) => {
  const transformMap = {
    tl: 'top-1 left-1',
    tr: 'top-1 right-1 -scale-x-100',
    bl: 'bottom-1 left-1 -scale-y-100',
    br: 'bottom-1 right-1 -scale-x-100 -scale-y-100',
  };
  return (
    <svg
      viewBox="0 0 36 36"
      className={`pointer-events-none absolute w-7 h-7 sm:w-8 sm:h-8 ${transformMap[position]}`}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 28V11C3 6.58 6.58 3 11 3H28"
        stroke="url(#goldCornerGrad)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M7 22V12C7 9.24 9.24 7 12 7H22"
        stroke="#f5c76b"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.85"
      />
      <circle cx="5.5" cy="5.5" r="2.2" fill="#ffd97d" />
      <path d="M12 3C13.5 5 15.5 5 17 3" stroke="#d99a26" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M3 12C5 13.5 5 15.5 3 17" stroke="#d99a26" strokeWidth="1.4" strokeLinecap="round" />
      <defs>
        <linearGradient id="goldCornerGrad" x1="3" y1="3" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffe599" />
          <stop offset="0.5" stopColor="#e4a935" />
          <stop offset="1" stopColor="#b97714" />
        </linearGradient>
      </defs>
    </svg>
  );
};

/** Ornate silver-chrome corner SVG used on the crimson Active CP card */
const SilverCornerOrnament: React.FC<{ position: 'tl' | 'tr' | 'bl' | 'br' }> = ({ position }) => {
  const transformMap = {
    tl: 'top-1 left-1',
    tr: 'top-1 right-1 -scale-x-100',
    bl: 'bottom-1 left-1 -scale-y-100',
    br: 'bottom-1 right-1 -scale-x-100 -scale-y-100',
  };
  return (
    <svg
      viewBox="0 0 38 38"
      className={`pointer-events-none absolute w-7 h-7 sm:w-8 sm:h-8 ${transformMap[position]}`}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 28V11C3 6.58 6.58 3 11 3H28"
        stroke="url(#silverCornerGrad)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M8 20V11.5C8 9.57 9.57 8 11.5 8H20"
        stroke="#ffffff"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.85"
      />
      <circle cx="5.5" cy="5.5" r="2.5" fill="#ffffff" />
      <circle cx="14" cy="4.2" r="1.3" fill="#e2e8f0" />
      <circle cx="4.2" cy="14" r="1.3" fill="#e2e8f0" />
      <defs>
        <linearGradient id="silverCornerGrad" x1="3" y1="3" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#cbd5e1" />
          <stop offset="1" stopColor="#94a3b8" />
        </linearGradient>
      </defs>
    </svg>
  );
};

/** Jeweled Ring Centerpiece SVG for the Active CP card */
const CpRingEmblem: React.FC<{ ringId?: string }> = ({ ringId = 'ring_diamond' }) => {
  const ring = CP_RINGS.find((r) => r.id === ringId) || CP_RINGS[0];
  return (
    <div className="relative flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 select-none">
      {/* Soft luminous aura */}
      <div className="absolute inset-1 rounded-full bg-pink-300/30 blur-md" />
      <svg viewBox="0 0 80 80" className="relative w-full h-full drop-shadow-[0_4px_12px_rgba(255,190,220,0.6)]">
        <defs>
          <linearGradient id="ringBandGrad" x1="15" y1="32" x2="65" y2="66" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fff1f5" />
            <stop offset="0.45" stopColor="#fda4af" />
            <stop offset="1" stopColor="#e11d48" />
          </linearGradient>
          <linearGradient id="ringGoldGrad" x1="25" y1="10" x2="55" y2="42" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fef08a" />
            <stop offset="0.5" stopColor="#f59e0b" />
            <stop offset="1" stopColor="#b45309" />
          </linearGradient>
        </defs>
        {/* Tilted 3D oval ring hoop */}
        <ellipse
          cx="40"
          cy="51"
          rx="22"
          ry="13"
          fill="none"
          stroke="url(#ringBandGrad)"
          strokeWidth="6"
        />
        <ellipse
          cx="40"
          cy="50"
          rx="22"
          ry="13"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.4"
          opacity="0.7"
        />
        {/* Crown/Gem setting */}
        <path
          d="M27 36L33 21L40 28L47 21L53 36Z"
          fill="url(#ringGoldGrad)"
          stroke="#fffbeb"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Center jewel */}
        <polygon
          points="40,14 51,27 40,39 29,27"
          fill={ring.gemColor}
          stroke="#ffffff"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <polygon points="40,16 47,26 40,32 33,26" fill={ring.accentColor} opacity="0.65" />
        {/* Sparkles */}
        <path d="M18 23L20 18L22 23L27 25L22 27L20 32L18 27L13 25Z" fill="#fff7ed" opacity="0.9" />
        <circle cx="62" cy="24" r="2.2" fill="#fde047" />
        <circle cx="59" cy="34" r="1.4" fill="#ffffff" />
      </svg>
    </div>
  );
};

/** ECG Heartbeat pulse waveform SVG */
const HeartbeatLine: React.FC<{ flip?: boolean }> = ({ flip = false }) => (
  <svg
    viewBox="0 0 72 34"
    className={`w-10 sm:w-14 h-7 shrink-0 text-white/95 drop-shadow-[0_0_6px_rgba(255,255,255,0.65)] ${
      flip ? '-scale-x-100' : ''
    }`}
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M2 18H16L21 9L27 28L34 4L41 25L46 18H70"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const CpFriendScreen: React.FC<CpFriendScreenProps> = ({
  user,
  initialMode = 'cp',
  onBack,
}) => {
  const [relations, setRelations] = useState<CpRelation[]>([]);
  const [candidates, setCandidates] = useState<CompactUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [inviteModalType, setInviteModalType] = useState<'cp' | 'friend' | null>(null);
  const [inviteQuery, setInviteQuery] = useState('');
  const [submittingInvite, setSubmittingInvite] = useState(false);

  const [privilegesOpen, setPrivilegesOpen] = useState(false);
  const [privilegesTab, setPrivilegesTab] = useState<'cp' | 'rings' | 'slots'>('cp');
  const [cpLevelView, setCpLevelView] = useState(1);

  const [selectedRelation, setSelectedRelation] = useState<CpRelation | null>(null);
  const [confirmUnbindId, setConfirmUnbindId] = useState<string | null>(null);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const effectiveVip = useMemo(
    () => resolveEffectiveVipLevel(user.svipLevel, user.vipLevel),
    [user.svipLevel, user.vipLevel]
  );

  const unlockedFriendSlots = effectiveVip >= 7 ? 9 : effectiveVip >= 5 ? 6 : 3;

  const loadData = async () => {
    try {
      const res = await api.getCpSpace();
      setRelations(res.relations || []);
      setCandidates(res.candidates || []);
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!statusMsg && !errorMsg) return;
    const timer = window.setTimeout(() => {
      setStatusMsg('');
      setErrorMsg('');
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [statusMsg, errorMsg]);

  const activeCp = useMemo(
    () => relations.find((r) => r.type === 'cp' && r.status === 'accepted'),
    [relations]
  );

  const acceptedFriends = useMemo(
    () => relations.filter((r) => r.type === 'friend' && r.status === 'accepted'),
    [relations]
  );

  const pendingIncoming = useMemo(
    () => relations.filter((r) => r.status === 'pending' && r.user_b === user.id),
    [relations, user.id]
  );

  const pendingOutgoing = useMemo(
    () => relations.filter((r) => r.status === 'pending' && r.user_a === user.id),
    [relations, user.id]
  );

  const getPartner = (rel: CpRelation) =>
    rel.user_a === user.id
      ? {
          id: rel.user_b,
          name: rel.name_b,
          uid: rel.uid_b,
          avatar: rel.avatar_b,
          lv: rel.lv_b,
          svip: rel.svip_b,
          vip: rel.vip_b,
        }
      : {
          id: rel.user_a,
          name: rel.name_a,
          uid: rel.uid_a,
          avatar: rel.avatar_a,
          lv: rel.lv_a,
          svip: rel.svip_a,
          vip: rel.vip_a,
        };

  const handleSendInvite = async (targetQuery: string) => {
    const clean = targetQuery.trim();
    if (!clean || !inviteModalType) return;
    setErrorMsg('');
    setStatusMsg('');
    setSubmittingInvite(true);
    try {
      await api.inviteCp(clean, inviteModalType);
      setStatusMsg(
        inviteModalType === 'cp'
          ? 'CP invitation sent! Waiting for your partner to accept.'
          : 'Best Friend invitation sent!'
      );
      setInviteModalType(null);
      setInviteQuery('');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send invitation');
    } finally {
      setSubmittingInvite(false);
    }
  };

  const handleRespond = async (id: string, action: 'accept' | 'decline') => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      await api.respondCp(id, action);
      setStatusMsg(action === 'accept' ? 'Bond accepted!' : 'Invitation declined.');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to respond');
    }
  };

  const handleUnbind = async (id: string) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      await api.removeCp(id);
      setSelectedRelation(null);
      setConfirmUnbindId(null);
      setStatusMsg('Bond removed.');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not unbind');
    }
  };

  const handleChangeRing = async (relId: string, ringId: string) => {
    try {
      await api.updateCpRing(relId, ringId);
      setStatusMsg('CP Ring updated!');
      await loadData();
      setSelectedRelation((prev) => (prev && prev.id === relId ? { ...prev, ring_id: ringId } : prev));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update ring');
    }
  };

  const filteredCandidates = useMemo(() => {
    const q = inviteQuery.trim().toLowerCase();
    const bondedFriendIds = new Set(
      acceptedFriends.map((r) => (r.user_a === user.id ? r.user_b : r.user_a))
    );
    return candidates.filter((c) => {
      if (inviteModalType === 'friend' && bondedFriendIds.has(c.id)) return false;
      if (inviteModalType === 'cp' && activeCp && (activeCp.user_a === c.id || activeCp.user_b === c.id)) {
        return false;
      }
      if (!q) return true;
      return (
        c.username.toLowerCase().includes(q) ||
        String(c.unique_uid || '').toLowerCase().includes(q)
      );
    });
  }, [candidates, inviteQuery, inviteModalType, acceptedFriends, activeCp, user.id]);

  const activeCpPartner = activeCp ? getPartner(activeCp) : null;
  const activeCpDays = activeCp ? computeBondDays(activeCp.created_at) : 1;

  return (
    <div className="relative min-h-[88vh] rounded-3xl overflow-hidden bg-gradient-to-b from-[#f9c9da] via-[#f6abc4] to-[#f295b5] text-[#2b1721] shadow-2xl border border-pink-200/70">
      {/* Royal Pink Palace Backdrop Artwork (SVG + Soft Glows) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[360px] overflow-hidden" aria-hidden="true">
        {/* Soft sunlit pink sky */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#fcdce8] via-[#f9bfd3] to-transparent" />

        {/* Distant dreamy castle silhouette */}
        <svg viewBox="0 0 600 320" className="w-full h-full object-cover opacity-90" preserveAspectRatio="xMidYMin slice">
          <defs>
            <linearGradient id="palaceSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde6ef" />
              <stop offset="65%" stopColor="#f8b7ce" />
              <stop offset="100%" stopColor="#f6abc4" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="pillarGold" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#d99a26" />
              <stop offset="35%" stopColor="#fde69a" />
              <stop offset="70%" stopColor="#e6ac3c" />
              <stop offset="100%" stopColor="#a6690f" />
            </linearGradient>
            <linearGradient id="curtainRose" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f472a1" />
              <stop offset="55%" stopColor="#fbcfe8" />
              <stop offset="100%" stopColor="#db2777" stopOpacity="0.55" />
            </linearGradient>
            <radialGradient id="daisGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff7fa" stopOpacity="0.95" />
              <stop offset="60%" stopColor="#fbcfe8" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#f472b6" stopOpacity="0" />
            </radialGradient>
          </defs>

          <rect width="600" height="320" fill="url(#palaceSky)" />

          {/* Castle spires behind mist */}
          <g opacity="0.45" fill="#f48fb1">
            <rect x="260" y="75" width="80" height="145" rx="6" />
            <polygon points="300,24 275,78 325,78" />
            <rect x="215" y="105" width="42" height="115" rx="4" />
            <polygon points="236,62 214,106 258,106" />
            <rect x="343" y="105" width="42" height="115" rx="4" />
            <polygon points="364,62 342,106 386,106" />
          </g>

          {/* Soft golden sunlight rays */}
          <ellipse cx="300" cy="240" rx="260" ry="70" fill="url(#daisGlow)" />

          {/* Circular palace dais steps */}
          <ellipse cx="300" cy="262" rx="220" ry="30" fill="#fce7f3" opacity="0.7" />
          <ellipse cx="300" cy="248" rx="175" ry="22" fill="#fff1f2" opacity="0.82" stroke="#f9a8d4" strokeWidth="1.5" />

          {/* Left & right draped rose curtains */}
          <path d="M0 0H185C165 65 110 105 42 130V285H0V0Z" fill="url(#curtainRose)" opacity="0.82" />
          <path d="M600 0H415C435 65 490 105 558 130V285H600V0Z" fill="url(#curtainRose)" opacity="0.82" />

          {/* Ornate left & right golden palace pillars */}
          <rect x="14" y="18" width="28" height="255" rx="6" fill="url(#pillarGold)" opacity="0.9" />
          <rect x="8" y="14" width="40" height="14" rx="4" fill="url(#pillarGold)" />
          <rect x="558" y="18" width="28" height="255" rx="6" fill="url(#pillarGold)" opacity="0.9" />
          <rect x="552" y="14" width="40" height="14" rx="4" fill="url(#pillarGold)" />

          {/* Upper royal golden arch */}
          <path
            d="M42 128C110 18 220 8 300 8C380 8 490 18 558 128"
            fill="none"
            stroke="url(#pillarGold)"
            strokeWidth="7"
            opacity="0.9"
          />
          <path
            d="M65 128C125 32 225 22 300 22C375 22 475 32 535 128"
            fill="none"
            stroke="#fff7ed"
            strokeWidth="1.6"
            opacity="0.7"
          />

          {/* Top center jewel heart crest on arch */}
          <path
            d="M300 38C287 24 272 15 280 5C287 -2 296 4 300 11C304 4 313 -2 320 5C328 15 313 24 300 38Z"
            fill="#f472b6"
            stroke="#fde047"
            strokeWidth="2.4"
          />
        </svg>
      </div>

      {/* Foreground Content Container */}
      <div className="relative z-10 max-w-3xl mx-auto px-3 sm:px-6 pt-3 pb-8 flex flex-col">
        {/* Top Bar: Back & Privileges */}
        <header className="flex items-center justify-between gap-3 mb-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-white/90 hover:bg-white text-[#2b1721] shadow-md flex items-center justify-center active:scale-95 transition"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => {
              setPrivilegesTab(initialMode === 'friend' ? 'slots' : 'cp');
              setPrivilegesOpen(true);
            }}
            className="min-h-[44px] px-4 py-2 rounded-full bg-white/95 hover:bg-white text-[#2b1721] shadow-md font-bold text-xs sm:text-sm flex items-center gap-1.5 active:scale-95 transition border border-pink-200"
          >
            <Crown className="w-4 h-4 text-amber-500" />
            <span>Privileges</span>
          </button>
        </header>

        {/* Feedback Alerts */}
        {statusMsg && (
          <div className="mb-3 px-4 py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-bold shadow-lg flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mb-3 px-4 py-2.5 rounded-2xl bg-rose-700 text-white text-xs font-bold shadow-lg flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} aria-label="Dismiss error" className="p-1">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Pending Incoming Invitations */}
        {pendingIncoming.length > 0 && (
          <div className="mb-3 space-y-2">
            {pendingIncoming.map((rel) => (
              <div
                key={rel.id}
                className="px-3.5 py-2.5 rounded-2xl bg-[#fff4f8]/95 border-2 border-amber-300 shadow-md flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar src={rel.avatar_a} name={rel.name_a} className="w-9 h-9 ring-2 ring-pink-300" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#2b1721] truncate">
                      {rel.name_a} invited you
                    </div>
                    <div className="text-[11px] font-bold text-rose-600">
                      {rel.type === 'cp' ? 'My CP Partner Request' : 'Best Friend Request'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRespond(rel.id, 'accept')}
                    className="min-h-[38px] px-3 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-1 shadow"
                  >
                    <Check className="w-3.5 h-3.5" /> Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRespond(rel.id, 'decline')}
                    aria-label="Decline invitation"
                    className="min-h-[38px] min-w-[38px] rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pending Outgoing Requests Strip */}
        {pendingOutgoing.length > 0 && (
          <div className="mb-3 space-y-1.5">
            {pendingOutgoing.map((rel) => (
              <div
                key={rel.id}
                className="px-3.5 py-2 rounded-2xl bg-white/80 border border-pink-200 flex items-center justify-between gap-2 text-xs"
              >
                <span className="truncate font-semibold text-[#5b2a3e]">
                  Pending {rel.type === 'cp' ? 'CP' : 'Best Friend'} invite to{' '}
                  <strong>{rel.name_b}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => handleUnbind(rel.id)}
                  className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 font-bold text-[11px] shrink-0"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        )}

        {/* ================= SECTION 1: MY CP ================= */}
        <section className="flex flex-col items-center mt-1 mb-5">
          {/* Ornate Crowned "My CP" Ribbon Crest */}
          <div className="relative flex flex-col items-center mb-3">
            {/* Gold Crown Icon perched on banner */}
            <svg viewBox="0 0 64 34" className="w-16 h-8 -mb-2.5 z-10 drop-shadow" aria-hidden="true">
              <path
                d="M10 30L4 12L19 20L32 4L45 20L60 12L54 30H10Z"
                fill="url(#cpCrownGrad)"
                stroke="#fff7ed"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <circle cx="4" cy="11" r="2.6" fill="#f472b6" stroke="#fef08a" strokeWidth="1" />
              <circle cx="32" cy="4" r="3.2" fill="#ec4899" stroke="#fef08a" strokeWidth="1" />
              <circle cx="60" cy="11" r="2.6" fill="#f472b6" stroke="#fef08a" strokeWidth="1" />
              <defs>
                <linearGradient id="cpCrownGrad" x1="4" y1="4" x2="60" y2="30" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#fef08a" />
                  <stop offset="0.5" stopColor="#f59e0b" />
                  <stop offset="1" stopColor="#b45309" />
                </linearGradient>
              </defs>
            </svg>

            <div className="relative px-10 py-1.5 rounded-full bg-gradient-to-b from-[#ff94bd] via-[#fb5e9b] to-[#db3576] border-2 border-[#fbd36d] shadow-[0_6px_18px_rgba(219,39,119,0.45)] flex items-center justify-center">
              <span className="font-display font-extrabold text-base sm:text-lg tracking-wide text-white drop-shadow">
                My CP
              </span>
            </div>
          </div>

          {/* Active CP Card vs Empty CP Card */}
          <div className="relative w-full">
            {activeCp && activeCpPartner ? (
              <>
                {/* Crowned Winged CP Heart Level Badge overlapping top center */}
                <div className="flex justify-center -mb-6 relative z-20">
                  <CpHeartLevelBadge level={activeCp.level} size="lg" />
                </div>

                {/* Crimson Ruby Active CP Card */}
                <div
                  onClick={() => setSelectedRelation(activeCp)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedRelation(activeCp);
                  }}
                  className="relative w-full rounded-2xl bg-gradient-to-br from-[#83092d] via-[#b81643] to-[#6f0625] border-2 border-pink-200/80 shadow-[0_14px_32px_rgba(125,8,44,0.45)] px-3 sm:px-7 pt-6 pb-4 cursor-pointer active:scale-[0.99] transition"
                >
                  <SilverCornerOrnament position="tl" />
                  <SilverCornerOrnament position="tr" />
                  <SilverCornerOrnament position="bl" />
                  <SilverCornerOrnament position="br" />

                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 sm:gap-4">
                    {/* Left: Current User DP & Name */}
                    <div className="flex flex-col items-center gap-2 min-w-0">
                      <div className="relative p-1 rounded-full bg-gradient-to-b from-white via-pink-100 to-slate-300 shadow-[0_0_18px_rgba(255,255,255,0.45)]">
                        <div className="p-0.5 rounded-full bg-[#740727]">
                          <UserAvatar
                            src={user.avatarUrl}
                            name={user.username}
                            className="w-16 h-16 sm:w-20 sm:h-20"
                          />
                        </div>
                      </div>
                      <span className="text-xs sm:text-sm font-extrabold text-white drop-shadow truncate max-w-[100px] sm:max-w-[150px] text-center">
                        {user.username}
                      </span>
                    </div>

                    {/* Center: Heartbeat Wave + CP Ring + Days Pill */}
                    <div className="flex flex-col items-center justify-center">
                      <div className="flex items-center justify-center gap-0.5 sm:gap-1.5">
                        <HeartbeatLine />
                        <CpRingEmblem ringId={activeCp.ring_id} />
                        <HeartbeatLine flip />
                      </div>
                      <span className="mt-1 px-4 py-0.5 rounded-full bg-white/25 backdrop-blur-sm border border-white/35 text-white font-bold text-xs shadow-inner">
                        {activeCpDays} day
                      </span>
                    </div>

                    {/* Right: Partner DP & Name */}
                    <div className="flex flex-col items-center gap-2 min-w-0">
                      <div className="relative p-1 rounded-full bg-gradient-to-b from-white via-pink-100 to-slate-300 shadow-[0_0_18px_rgba(255,255,255,0.45)]">
                        <div className="p-0.5 rounded-full bg-[#740727]">
                          <UserAvatar
                            src={activeCpPartner.avatar}
                            name={activeCpPartner.name}
                            className="w-16 h-16 sm:w-20 sm:h-20"
                          />
                        </div>
                      </div>
                      <span className="text-xs sm:text-sm font-extrabold text-white drop-shadow truncate max-w-[100px] sm:max-w-[150px] text-center">
                        {activeCpPartner.name}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              /* Empty CP State — matches the lower ornate cream-pink gold-framed Invite cards */
              <button
                type="button"
                onClick={() => setInviteModalType('cp')}
                className="relative w-full rounded-2xl bg-gradient-to-b from-[#fff5f8] via-[#fdeaf1] to-[#fbdce8] border-2 border-[#e3a83d] shadow-[0_10px_24px_rgba(190,60,110,0.2)] px-4 py-5 flex flex-col items-center justify-center gap-2.5 hover:brightness-[1.02] active:scale-[0.99] transition"
              >
                <GoldCornerOrnament position="tl" />
                <GoldCornerOrnament position="tr" />
                <GoldCornerOrnament position="bl" />
                <GoldCornerOrnament position="br" />

                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-b from-[#f9b1c8] to-[#ee81a6] border-2 border-white/80 shadow-inner flex items-center justify-center text-white">
                  <Plus className="w-8 h-8 stroke-[2.8]" />
                </div>

                <span className="px-6 py-1 rounded-full bg-[#f7c3d5] text-[#2b1721] font-extrabold text-xs sm:text-sm shadow-sm">
                  Invite
                </span>
              </button>
            )}
          </div>
        </section>

        {/* ================= SECTION 2: MY BEST FRIEND ================= */}
        <section className="flex flex-col items-center">
          {/* Star Crest "My Best Friend" Banner */}
          <div className="relative flex flex-col items-center mb-4">
            <svg viewBox="0 0 36 36" className="w-9 h-9 -mb-3 z-10 drop-shadow" aria-hidden="true">
              <polygon
                points="18,2 22.8,12 34,13.5 25.6,21.2 27.8,32.5 18,26.8 8.2,32.5 10.4,21.2 2,13.5 13.2,12"
                fill="url(#bfStarGrad)"
                stroke="#fde047"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <defs>
                <linearGradient id="bfStarGrad" x1="2" y1="2" x2="34" y2="33" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#fff1f5" />
                  <stop offset="0.5" stopColor="#f472b6" />
                  <stop offset="1" stopColor="#db2777" />
                </linearGradient>
              </defs>
            </svg>

            <div className="px-9 py-1.5 rounded-full bg-gradient-to-b from-[#fff5f8] via-[#fbd5e3] to-[#f7b1cb] border-2 border-[#e4a935] shadow-[0_6px_16px_rgba(190,60,110,0.22)]">
              <h2 className="font-display font-extrabold text-sm sm:text-base text-[#2b1721] tracking-wide">
                My Best Friend
              </h2>
            </div>
          </div>

          {/* 3x3 Ornate Gold-Framed Grid */}
          <div className="w-full grid grid-cols-3 gap-2.5 sm:gap-3.5">
            {Array.from({ length: 9 }, (_, slotIdx) => {
              const friendRel = acceptedFriends[slotIdx];
              const requiredVip = slotIdx >= 6 ? 7 : slotIdx >= 3 ? 5 : 0;
              const isUnlocked = slotIdx < unlockedFriendSlots || Boolean(friendRel);

              if (friendRel) {
                const partner = getPartner(friendRel);
                const days = computeBondDays(friendRel.created_at);
                return (
                  <button
                    key={friendRel.id}
                    type="button"
                    onClick={() => setSelectedRelation(friendRel)}
                    className="relative min-h-[138px] sm:min-h-[158px] rounded-2xl bg-gradient-to-b from-[#fff5f8] via-[#fdeaf1] to-[#fbdce8] border-2 border-[#e3a83d] shadow-[0_8px_18px_rgba(190,60,110,0.16)] p-2.5 flex flex-col items-center justify-center gap-1.5 hover:brightness-[1.02] active:scale-[0.98] transition"
                  >
                    <GoldCornerOrnament position="tl" />
                    <GoldCornerOrnament position="tr" />
                    <GoldCornerOrnament position="bl" />
                    <GoldCornerOrnament position="br" />

                    <div className="p-0.5 rounded-full bg-gradient-to-b from-amber-300 via-yellow-200 to-amber-500 shadow">
                      <UserAvatar
                        src={partner.avatar}
                        name={partner.name}
                        className="w-13 h-13 sm:w-14 sm:h-14"
                      />
                    </div>
                    <span className="text-xs font-extrabold text-[#2b1721] truncate max-w-full px-1">
                      {partner.name}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#f7c3d5] text-[#6d2143] text-[10px] font-bold">
                      Lv.{friendRel.level} · {days}d
                    </span>
                  </button>
                );
              }

              if (isUnlocked) {
                return (
                  <button
                    key={`bf_open_${slotIdx}`}
                    type="button"
                    onClick={() => setInviteModalType('friend')}
                    className="relative min-h-[138px] sm:min-h-[158px] rounded-2xl bg-gradient-to-b from-[#fff5f8] via-[#fdeaf1] to-[#fbdce8] border-2 border-[#e3a83d] shadow-[0_8px_18px_rgba(190,60,110,0.16)] p-2.5 flex flex-col items-center justify-center gap-2.5 hover:brightness-[1.02] active:scale-[0.98] transition"
                  >
                    <GoldCornerOrnament position="tl" />
                    <GoldCornerOrnament position="tr" />
                    <GoldCornerOrnament position="bl" />
                    <GoldCornerOrnament position="br" />

                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-b from-[#f9b1c8] to-[#ee81a6] border-2 border-white/80 shadow-inner flex items-center justify-center text-white">
                      <Plus className="w-7 h-7 stroke-[2.8]" />
                    </div>
                    <span className="px-4 py-1 rounded-full bg-[#f7c3d5] text-[#2b1721] font-bold text-xs shadow-sm">
                      Invite
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={`bf_locked_${slotIdx}`}
                  type="button"
                  onClick={() => {
                    setPrivilegesTab('slots');
                    setPrivilegesOpen(true);
                  }}
                  className="relative min-h-[138px] sm:min-h-[158px] rounded-2xl bg-gradient-to-b from-[#fff5f8] via-[#fdeaf1] to-[#fbdce8] border-2 border-[#e3a83d] shadow-[0_8px_18px_rgba(190,60,110,0.16)] p-2.5 flex flex-col items-center justify-center gap-2.5 hover:brightness-[1.02] active:scale-[0.98] transition"
                >
                  <GoldCornerOrnament position="tl" />
                  <GoldCornerOrnament position="tr" />
                  <GoldCornerOrnament position="bl" />
                  <GoldCornerOrnament position="br" />

                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-b from-[#f9b1c8] to-[#ee81a6] border-2 border-white/80 shadow-inner flex items-center justify-center text-white">
                    <Lock className="w-6 h-6 stroke-[2.4]" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-semibold text-[#2b1721]">
                    VIP{requiredVip} unlocks
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {loading && (
          <div className="mt-4 text-center text-xs font-bold text-[#6d2143]/80">
            Loading CP & Best Friend space...
          </div>
        )}
      </div>

      {/* ================= MODAL 1: INVITE CP OR BEST FRIEND ================= */}
      {inviteModalType && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-[#fff5f8] text-[#2b1721] border-t-2 sm:border-2 border-[#e3a83d] rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-extrabold text-base text-[#7c0a2c]">
                  {inviteModalType === 'cp' ? 'Invite My CP' : 'Invite Best Friend'}
                </h3>
                <p className="text-[11px] text-[#7c4d61]">
                  Enter a user ID or select someone below to send a request
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInviteModalType(null);
                  setInviteQuery('');
                }}
                aria-label="Close invite modal"
                className="min-w-[44px] min-h-[44px] rounded-full bg-pink-100 text-[#7c0a2c] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-pink-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inviteQuery}
                  onChange={(e) => setInviteQuery(e.target.value)}
                  placeholder="Username or ID (e.g. 100204)"
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-2xl bg-white border border-pink-200 text-xs font-semibold text-[#2b1721] placeholder:text-pink-300 focus:outline-none focus:border-pink-400"
                />
              </div>
              <button
                type="button"
                disabled={!inviteQuery.trim() || submittingInvite}
                onClick={() => handleSendInvite(inviteQuery)}
                className="min-h-[44px] px-5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-600 disabled:opacity-50 text-white text-xs font-extrabold shadow"
              >
                Send
              </button>
            </div>

            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              <div className="text-[10px] font-extrabold text-[#9d5c76] uppercase tracking-wider">
                Quick Select Users
              </div>
              {filteredCandidates.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#9d5c76]">
                  No matching users found.
                </div>
              ) : (
                filteredCandidates.map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-2xl bg-white border border-pink-100 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar src={c.avatar_url} name={c.username} className="w-10 h-10 ring-2 ring-pink-200" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#2b1721] truncate">{c.username}</div>
                        <div className="text-[11px] text-[#8a5168]">
                          ID: {c.unique_uid}
                          {(c.svip_level || c.vip_level) ? ` · VIP ${Math.max(c.svip_level || 0, c.vip_level || 0)}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={submittingInvite}
                      onClick={() => handleSendInvite(c.id)}
                      className="min-h-[38px] px-4 rounded-full bg-gradient-to-r from-[#fb6fa6] to-[#e11d48] text-white text-xs font-extrabold shadow shrink-0"
                    >
                      Invite
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: PRIVILEGES & RING GALLERY ================= */}
      {privilegesOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-[#fff5f8] text-[#2b1721] border-t-2 sm:border-2 border-[#e3a83d] rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" />
                <h3 className="font-display font-extrabold text-base text-[#7c0a2c]">
                  CP & Best Friend Privileges
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPrivilegesOpen(false)}
                aria-label="Close privileges"
                className="min-w-[44px] min-h-[44px] rounded-full bg-pink-100 text-[#7c0a2c] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-pink-100">
              {(
                [
                  { id: 'cp', label: 'CP Perks' },
                  { id: 'rings', label: 'Rings' },
                  { id: 'slots', label: 'VIP Slots' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPrivilegesTab(tab.id)}
                  className={`min-h-[40px] rounded-xl text-xs font-extrabold transition ${
                    privilegesTab === tab.id
                      ? 'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow'
                      : 'text-[#6d2143]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {privilegesTab === 'cp' && (
              <div className="space-y-3">
                <div className="grid grid-cols-6 gap-1">
                  {[1, 2, 3, 4, 5, 6].map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setCpLevelView(lv)}
                      className={`py-2 rounded-xl text-[11px] font-extrabold border ${
                        cpLevelView === lv
                          ? 'bg-rose-500 text-white border-rose-500'
                          : 'bg-white text-[#6d2143] border-pink-200'
                      }`}
                    >
                      Lv.{lv}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {CP_PRIVILEGES.map((p) => {
                    const unlocked = cpLevelView >= p.minLv;
                    return (
                      <div
                        key={p.key}
                        className={`p-3 rounded-2xl border text-center flex flex-col items-center gap-1 ${
                          unlocked
                            ? 'bg-white border-[#e3a83d] shadow-sm'
                            : 'bg-pink-50/70 border-pink-200 opacity-60'
                        }`}
                      >
                        <div className="text-2xl">{p.icon}</div>
                        <div className="text-[11px] font-bold text-[#2b1721]">{p.label}</div>
                        <div className="text-[10px] font-extrabold text-rose-600">Lv.{p.minLv}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {privilegesTab === 'rings' && (
              <div className="space-y-2.5">
                {CP_RINGS.map((ring) => {
                  const isEquipped = activeCp?.ring_id === ring.id;
                  return (
                    <div
                      key={ring.id}
                      className="p-3 rounded-2xl bg-white border border-pink-200 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-[#83092d] flex items-center justify-center shrink-0">
                          <CpRingEmblem ringId={ring.id} />
                        </div>
                        <div>
                          <div className="text-xs font-extrabold text-[#2b1721]">{ring.name}</div>
                          <div className="text-[11px] text-[#8a5168]">{ring.tagline}</div>
                          <div className="text-[10px] font-bold text-rose-600">Unlocks at CP Lv.{ring.lv}</div>
                        </div>
                      </div>
                      {activeCp ? (
                        <button
                          type="button"
                          onClick={() => handleChangeRing(activeCp.id, ring.id)}
                          className={`min-h-[36px] px-3 rounded-full text-[11px] font-extrabold ${
                            isEquipped
                              ? 'bg-emerald-500 text-white'
                              : 'bg-pink-100 text-[#7c0a2c] hover:bg-pink-200'
                          }`}
                        >
                          {isEquipped ? 'Active' : 'Equip'}
                        </button>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-pink-100 text-[#7c0a2c] text-[10px] font-bold">
                          Lv.{ring.lv}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {privilegesTab === 'slots' && (
              <div className="space-y-2.5 text-xs">
                <div className="p-3.5 rounded-2xl bg-white border border-pink-200 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Users className="w-5 h-5 text-rose-500" />
                    <div>
                      <div className="font-extrabold text-[#2b1721]">Your Current VIP Level</div>
                      <div className="text-[11px] text-[#8a5168]">
                        {unlockedFriendSlots} of 9 Best Friend slots unlocked
                      </div>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-[#2b1721] font-extrabold">
                    {effectiveVip > 0 ? `VIP ${effectiveVip}` : 'Free'}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border border-pink-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Slots 1 – 3</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold text-[11px]">
                      Unlocked Free
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Slots 4 – 6</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                        effectiveVip >= 5 ? 'bg-emerald-100 text-emerald-700' : 'bg-pink-100 text-rose-700'
                      }`}
                    >
                      {effectiveVip >= 5 ? 'Unlocked' : 'VIP5 unlocks'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Slots 7 – 9</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                        effectiveVip >= 7 ? 'bg-emerald-100 text-emerald-700' : 'bg-pink-100 text-rose-700'
                      }`}
                    >
                      {effectiveVip >= 7 ? 'Unlocked' : 'VIP7 unlocks'}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-pink-100/70 border border-pink-200 text-[11px] text-[#5b2a3e] space-y-1">
                  <div className="font-extrabold text-[#7c0a2c] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> How Bond XP Works
                  </div>
                  <p>Send gifts to your CP Partner or Best Friends in any voice room to level up your bond and unlock exclusive badges, rings, and frames.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= MODAL 3: BOND DETAILS & SAFE UNBIND ================= */}
      {selectedRelation && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          {(() => {
            const partner = getPartner(selectedRelation);
            const days = computeBondDays(selectedRelation.created_at);
            const nextExp = Math.max(1, selectedRelation.level * 100000);
            const pct = Math.min(100, Math.round((selectedRelation.exp / nextExp) * 100));
            return (
              <div className="w-full sm:max-w-md bg-[#fff5f8] text-[#2b1721] border-t-2 sm:border-2 border-[#e3a83d] rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="w-5 h-5 text-rose-600" />
                    <h3 className="font-display font-extrabold text-base text-[#7c0a2c]">
                      {selectedRelation.type === 'cp' ? 'My CP Details' : 'Best Friend Details'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRelation(null);
                      setConfirmUnbindId(null);
                    }}
                    aria-label="Close bond details"
                    className="min-w-[44px] min-h-[44px] rounded-full bg-pink-100 text-[#7c0a2c] flex items-center justify-center"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-gradient-to-r from-[#83092d] to-[#b81643] text-white flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar src={partner.avatar} name={partner.name} className="w-14 h-14 ring-2 ring-white" />
                    <div className="min-w-0">
                      <div className="font-extrabold text-sm truncate">{partner.name}</div>
                      <div className="text-[11px] text-pink-100">ID: {partner.uid}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="px-3 py-0.5 rounded-full bg-white/20 text-xs font-extrabold">
                      Lv.{selectedRelation.level}
                    </div>
                    <div className="text-[11px] text-pink-100 mt-1">{days} day</div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-[#6d2143]">
                    <span>Bond EXP</span>
                    <span>
                      {selectedRelation.exp.toLocaleString()} / {nextExp.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-pink-200 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 to-pink-500 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {selectedRelation.type === 'cp' && (
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-[#7c0a2c]">Choose CP Ring</div>
                    <div className="grid grid-cols-4 gap-2">
                      {CP_RINGS.map((ring) => {
                        const active = selectedRelation.ring_id === ring.id;
                        return (
                          <button
                            key={ring.id}
                            type="button"
                            onClick={() => handleChangeRing(selectedRelation.id, ring.id)}
                            className={`p-2 rounded-2xl border flex flex-col items-center gap-1 transition ${
                              active
                                ? 'bg-[#83092d] border-[#e3a83d] text-white shadow'
                                : 'bg-white border-pink-200 text-[#2b1721]'
                            }`}
                          >
                            <div className="scale-75 -my-2">
                              <CpRingEmblem ringId={ring.id} />
                            </div>
                            <span className="text-[10px] font-bold truncate max-w-full">
                              {ring.name.split(' ')[0]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {confirmUnbindId === selectedRelation.id ? (
                  <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-rose-800">Remove this bond?</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmUnbindId(null)}
                        className="min-h-[38px] px-3 rounded-xl bg-white border border-pink-200 text-xs font-bold text-[#2b1721]"
                      >
                        Keep
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUnbind(selectedRelation.id)}
                        className="min-h-[38px] px-3 rounded-xl bg-rose-600 text-white text-xs font-extrabold"
                      >
                        Confirm Unbind
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmUnbindId(selectedRelation.id)}
                    className="w-full min-h-[44px] rounded-2xl bg-rose-100 hover:bg-rose-200 text-rose-700 font-extrabold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Unbind {selectedRelation.type === 'cp' ? 'CP' : 'Best Friend'}</span>
                  </button>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
