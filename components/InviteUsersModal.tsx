import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, ExternalLink, HelpCircle, RotateCw, X } from 'lucide-react';
import { api } from '../services/api';
import { UserProfile } from '../types';
import { UserAvatar } from './MediaFallback';

interface InviteUsersModalProps {
  user: UserProfile;
  roomId?: string;
  roomTitle?: string;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
}

type InviteTab = 'coins' | 'privileges';

function getMonthCountdown() {
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((nextMonth.getTime() - now.getTime()) / 1000));
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return {
    d: String(d).padStart(2, '0'),
    h: String(h).padStart(2, '0'),
    m: String(m).padStart(2, '0'),
    s: String(s).padStart(2, '0'),
  };
}

export const InviteUsersModal: React.FC<InviteUsersModalProps> = ({
  user,
  roomId,
  roomTitle,
  onUpdateUser,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<InviteTab>('coins');
  const [countdown, setCountdown] = useState(getMonthCountdown);
  const [refreshing, setRefreshing] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(getMonthCountdown());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const inviteUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    if (roomId) {
      return `${origin}/?room=${encodeURIComponent(roomId)}&ref=${encodeURIComponent(user.uniqueUid)}`;
    }
    return `${origin}/?ref=${encodeURIComponent(user.uniqueUid)}`;
  }, [roomId, user.uniqueUid]);

  const whatsappUrl = useMemo(() => {
    const label = roomTitle
      ? `Join "${roomTitle}" on RUMI STAR! Create your free ID with my invite link:`
      : 'Join me on RUMI STAR! Create your free ID with my invite link & enjoy live voice rooms:';
    const text = `${label} ${inviteUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [inviteUrl, roomTitle]);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setErrorMsg('');
    try {
      const res = await api.me();
      onUpdateUser(res.user);
      setFeedback('Invite rewards refreshed.');
      window.setTimeout(() => setFeedback(''), 2200);
    } catch {
      // ignore temporary fetch errors
    } finally {
      setRefreshing(false);
    }
  };

  const handleWhatsAppInvite = async () => {
    setErrorMsg('');
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
    try {
      await api.claimInviteShareBonus();
    } catch {
      // ignore
    }
    setFeedback('Link copied! You will receive 700,000 Coins (7 Lakh) when your friend creates their ID via this link.');
  };

  const handleCopyOnly = () => {
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopied(true);
    setFeedback('Invite link copied! Earn 7 Lakh Coins once your friend registers via this link.');
    window.setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up relative w-full max-w-md max-h-[94dvh] sm:rounded-[30px] rounded-t-[28px] overflow-y-auto overflow-x-hidden shadow-2xl border border-amber-200/40"
        style={{
          background: 'linear-gradient(180deg, #ff5d4e 0%, #ff7f4d 38%, #ffaa47 72%, #ffd07a 100%)',
        }}
      >
        {/* Subtle Halftone Sparkle Overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.85) 1.2px, transparent 1.2px)',
            backgroundSize: '14px 14px',
          }}
        />

        <div className="relative z-10 p-4 pb-6 space-y-3">
          {/* Top Navigation Bar */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Invite Users"
              className="w-8 h-8 rounded-full bg-black/15 hover:bg-black/25 text-white flex items-center justify-center transition"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <h2 className="font-display text-lg font-black tracking-tight text-amber-100 drop-shadow-[0_2px_4px_rgba(140,35,10,0.45)]">
              Invite users
            </h2>

            <button
              type="button"
              onClick={() => void handleRefresh()}
              aria-label="Refresh Invite Rewards"
              className="w-8 h-8 rounded-full bg-black/15 hover:bg-black/25 text-white flex items-center justify-center transition"
            >
              <RotateCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* 2-Tab Pill Bar: Coins | Privileges (No USD / Dollar) */}
          <div className="mx-auto max-w-[260px] rounded-full bg-white/85 p-1 grid grid-cols-2 gap-1 shadow-md">
            {(
              [
                { id: 'coins', label: '7 Lakh Coins' },
                { id: 'privileges', label: 'Privileges' },
              ] as const
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`py-1.5 rounded-full text-xs font-extrabold transition ${
                    active
                      ? 'bg-gradient-to-b from-[#ffe438] to-[#ffb703] text-[#7c2d12] shadow'
                      : 'text-[#9a3412] hover:bg-amber-100/60'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Rules Button Row */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setRulesOpen((p) => !p)}
              aria-label="Invite Rules"
              className="w-6 h-6 rounded-full bg-white/90 text-[#ff6248] flex items-center justify-center shadow hover:scale-105 transition"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>

          {rulesOpen && (
            <div className="rounded-2xl bg-white/95 text-slate-800 p-3 text-[11px] space-y-1 shadow-lg border border-amber-200">
              <div className="flex items-center justify-between font-black text-[#c2410c]">
                <span>Invite Reward Rules</span>
                <button type="button" onClick={() => setRulesOpen(false)} className="text-slate-400">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p>1. Share your personal RUMI STAR invite link with friends via WhatsApp or copy link.</p>
              <p>2. When your friend opens your invite link and creates a new RUMI STAR ID, you automatically receive <strong>700,000 Coins (7 Lakh)</strong>.</p>
              <p>3. Coins are credited directly to your wallet as soon as the invited user completes ID registration.</p>
            </div>
          )}

          {/* Hero Banner Artwork (Coins Only — 7 Lakh per Registered Friend) */}
          <div className="relative pt-1 pb-2">
            <div aria-hidden="true" className="pointer-events-none select-none">
              <span className="absolute -top-2 right-2 text-3xl rotate-12 drop-shadow-md">😍</span>
              <span className="absolute top-20 left-1 text-2xl -rotate-12 drop-shadow-md">🤩</span>
              <span className="absolute top-3 left-3 text-xl rotate-12 opacity-95">🪙</span>
              <span className="absolute top-12 right-2 text-xl -rotate-12 opacity-95">🪙</span>
              <span className="absolute top-24 right-4 text-lg rotate-6">🪙</span>
              <span className="absolute top-2 left-16 text-base">✨</span>
            </div>

            {/* Tilted Emerald-Mint Banner Ribbon */}
            <div className="relative mx-auto max-w-[330px] -rotate-2 rounded-2xl bg-gradient-to-r from-[#34d399] via-[#2dd4bf] to-[#5eead4] px-4 py-3 shadow-[0_10px_25px_rgba(16,185,129,0.35)] border-2 border-emerald-200/80">
              <div className="text-xs sm:text-sm font-black text-amber-100 drop-shadow-[0_1px_2px_rgba(6,78,59,0.8)]">
                Invite friend to create ID
              </div>
              <div className="flex items-center justify-between gap-2 mt-0.5">
                <div className="font-display text-lg sm:text-xl font-black leading-tight text-white drop-shadow-[0_2px_0_rgba(5,150,105,0.9)]">
                  Earn
                  <br />
                  per ID
                </div>
                <div className="text-right">
                  <div className="font-display text-2xl sm:text-3xl font-black tracking-tight text-[#fde047] drop-shadow-[0_3px_0_#047857] leading-none">
                    7 Lakh
                  </div>
                  <div className="text-[11px] font-black text-emerald-950 mt-0.5">
                    🪙 700,000 Coins
                  </div>
                </div>
              </div>
            </div>

            {/* 3D Gift Boxes & Coin Treasure Pile */}
            <div className="mt-2 flex items-end justify-center gap-2 select-none" aria-hidden="true">
              <span className="text-2xl opacity-90 -rotate-12">🪙</span>
              <span className="text-2xl">🪙</span>
              <div className="relative flex items-end">
                <span className="text-5xl drop-shadow-[0_8px_12px_rgba(190,24,93,0.45)] -mr-2">🎁</span>
                <span className="text-4xl drop-shadow-[0_8px_12px_rgba(190,24,93,0.4)] rotate-6">🎁</span>
              </div>
              <span className="text-2xl">🪙</span>
              <span className="text-2xl opacity-90 rotate-12">🪙</span>
            </div>
          </div>

          {/* Task Reset Countdown */}
          <div className="text-center space-y-1.5">
            <div className="text-xs font-extrabold text-amber-950/85">Event cycle countdown</div>
            <div className="flex items-center justify-center gap-1.5 text-xs font-black text-amber-950 tabular-nums">
              <span className="px-2 py-1 rounded-lg bg-[#ef4444] text-white shadow">{countdown.d}</span>
              <span>d</span>
              <span className="px-2 py-1 rounded-lg bg-[#ef4444] text-white shadow">{countdown.h}</span>
              <span>Hour</span>
              <span className="px-2 py-1 rounded-lg bg-[#ef4444] text-white shadow">{countdown.m}</span>
              <span>Min</span>
              <span className="px-2 py-1 rounded-lg bg-[#ef4444] text-white shadow">{countdown.s}</span>
              <span>Sec</span>
            </div>
          </div>

          {/* Live Event Ticker Strip */}
          <div className="rounded-full bg-gradient-to-r from-[#ffcf33] via-[#ff9f2e] to-[#ff6b4a] border border-amber-200/70 px-3 py-1.5 shadow flex items-center gap-2 text-[11px] font-bold text-[#5c1908] overflow-hidden">
            <span className="shrink-0">🏆</span>
            <span className="truncate">
              {roomTitle
                ? `Invite friends to "${roomTitle}" — get 7 Lakh Coins when they register via your link!`
                : 'Get 700,000 Coins (7 Lakh) every time a friend creates a new ID using your invite link!'}
            </span>
          </div>

          {feedback && (
            <div className="rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-xs font-bold text-center shadow">
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl bg-rose-700 text-white px-3 py-1.5 text-xs font-bold text-center shadow">
              {errorMsg}
            </div>
          )}

          {/* White Summary Card + Orange Link Lower Apron (No User Coin Balance Shown) */}
          <div className="rounded-3xl overflow-hidden shadow-xl bg-gradient-to-b from-[#ff9e2c] to-[#ff7221]">
            <div className="rounded-3xl bg-white text-slate-900 p-4 space-y-3 shadow-md">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <UserAvatar src={user.avatarUrl} name={user.username} size="md" />
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.2 rounded-full bg-gradient-to-r from-rose-500 to-red-600 text-white text-[9.5px] font-black whitespace-nowrap shadow">
                      Lv.{user.userLevel}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs font-bold text-amber-800 truncate">
                      {activeTab === 'privileges' ? 'SVIP Privilege Tier' : user.username}
                    </div>
                    <div className="font-display text-lg font-black text-[#f97316] leading-tight truncate">
                      {activeTab === 'privileges'
                        ? `SVIP ${user.svipLevel}`
                        : `ID: ${user.uniqueUid}`}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyOnly}
                  className="px-3.5 py-1.5 rounded-full bg-amber-100 text-[#9a3412] text-xs font-black flex items-center gap-1 shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center justify-between text-xs font-extrabold text-amber-900">
                <span>Reward per new ID signup</span>
                <span className="text-orange-600 font-black">🪙 700,000 (7 Lakh)</span>
              </div>

              <p className="text-[11px] leading-snug text-slate-500 font-medium">
                {activeTab === 'privileges'
                  ? 'Invite active friends into RUMI STAR voice rooms to grow your community, level up faster, and unlock exclusive SVIP perks.'
                  : 'Share your invite link below. When a friend opens your link and joins RUMI STAR with a new ID, you receive 700,000 Coins (7 Lakh) directly in your account.'}
              </p>
            </div>

            {/* Lower Apron */}
            <div className="px-4 py-2.5 text-center space-y-1">
              <div className="text-xs font-extrabold text-amber-100">Your Personal Invite Link (ID: {user.uniqueUid})</div>
              <div className="text-[10.5px] font-mono text-white/90 truncate px-2">
                {inviteUrl}
              </div>
            </div>
          </div>

          {/* Primary Glossy WhatsApp "Invite users" Button */}
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              void handleWhatsAppInvite();
            }}
            className="w-full py-3.5 rounded-full bg-gradient-to-b from-[#ffab68] via-[#ff7354] to-[#ff4d6d] border-2 border-amber-200/90 shadow-[0_8px_22px_rgba(225,29,72,0.45)] flex items-center justify-center gap-2 text-lg font-black text-white hover:brightness-105 active:scale-[0.99] transition"
          >
            <span>Invite users</span>
            <ExternalLink className="w-5 h-5" />
          </a>
        </div>
      </div>
    </div>
  );
};
