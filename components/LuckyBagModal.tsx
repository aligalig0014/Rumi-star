import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, HelpCircle, Sparkles, X } from 'lucide-react';
import { api } from '../services/api';
import { LuckyBagRecord, LuckyBagState, UserProfile } from '../types';
import { UserAvatar } from './MediaFallback';

interface LuckyBagModalProps {
  roomId: string;
  user: UserProfile;
  initialMode?: 'send' | 'open';
  activeBag: LuckyBagState | null;
  onUpdateActiveBag: (bag: LuckyBagState | null) => void;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const COIN_PRESETS = [120000, 300000, 420000, 600000, 1200000];
const USER_PRESETS = [20, 30, 50, 70, 100];

export const LuckyBagModal: React.FC<LuckyBagModalProps> = ({
  roomId,
  user,
  initialMode = 'send',
  activeBag,
  onUpdateActiveBag,
  onUpdateUser,
  onClose,
  onToast,
}) => {
  const [view, setView] = useState<'send' | 'open' | 'rules' | 'records'>(
    initialMode === 'open' && activeBag ? 'open' : 'send'
  );
  const [selectedCoins, setSelectedCoins] = useState<number>(120000);
  const [selectedUsers, setSelectedUsers] = useState<number>(30);
  const [sending, setSending] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [wonAmount, setWonAmount] = useState<number | null>(null);
  const [records, setRecords] = useState<LuckyBagRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (initialMode === 'open' && activeBag) {
      setView('open');
    }
  }, [initialMode, activeBag?.id]);

  const loadRecords = async () => {
    setLoadingRecords(true);
    try {
      const res = await api.getRoomLuckyBag(roomId);
      setRecords(res.records || []);
      if (res.activeBag) onUpdateActiveBag(res.activeBag);
    } catch {
      // ignore
    } finally {
      setLoadingRecords(false);
    }
  };

  const handleOpenRecords = () => {
    setView('records');
    void loadRecords();
  };

  const handleSendBag = async () => {
    if (sending) return;
    setErrorMsg('');
    if ((user.coins || 0) < selectedCoins) {
      setErrorMsg(`Insufficient coins! Need ${selectedCoins.toLocaleString()} coins.`);
      return;
    }
    setSending(true);
    try {
      const res = await api.sendRoomLuckyBag(roomId, selectedCoins, selectedUsers);
      onUpdateUser(res.user);
      onUpdateActiveBag(res.activeBag);
      onToast(`🧧 Lucky Bag sent (${selectedCoins.toLocaleString()} Coins)! Opens in 15s!`);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send Lucky Bag');
    } finally {
      setSending(false);
    }
  };

  const handleClaimBag = async () => {
    if (!activeBag || claiming) return;
    setErrorMsg('');
    setClaiming(true);
    try {
      const res = await api.claimRoomLuckyBag(roomId, activeBag.id);
      onUpdateUser(res.user);
      onUpdateActiveBag(res.activeBag.status === 'active' ? res.activeBag : null);
      setWonAmount(res.coinsWon);
      onToast(`🎉 You opened the Lucky Bag and got +${res.coinsWon.toLocaleString()} Coins!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not open Lucky Bag');
    } finally {
      setClaiming(false);
    }
  };

  const secondsUntilOpen = activeBag ? Math.max(0, Math.ceil((activeBag.opensAtMs - nowMs) / 1000)) : 0;
  const secondsUntilExpire = activeBag ? Math.max(0, Math.ceil((activeBag.expiresAtMs - nowMs) / 1000)) : 0;
  const myClaimed = wonAmount ?? activeBag?.myClaimedCoins ?? null;

  return (
    <div className="fixed inset-0 z-[95] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="relative w-full max-w-md">
        {/* Festive Overflowing Red Lucky Bag + Gold Coins Illustration Crest */}
        <div className="pointer-events-none relative z-20 -mb-7 flex justify-center">
          <div className="relative flex items-end justify-center">
            {/* Scattered glowing gold coins left */}
            <div className="flex items-end -mr-3 pb-1">
              <span className="text-xl sm:text-2xl drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)] -rotate-12">🪙</span>
              <span className="text-2xl sm:text-3xl drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)] -ml-2">🪙</span>
            </div>
            {/* Center Red-Gold Lucky Pouch */}
            <div
              className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-3xl border-[2.5px] border-amber-200 flex flex-col items-center justify-center shadow-[0_10px_28px_rgba(239,68,68,0.65),0_0_30px_rgba(251,191,36,0.45)]"
              style={{
                background: 'linear-gradient(160deg, #ff5e3a 0%, #e11d48 48%, #991b1b 100%)',
              }}
            >
              <div className="absolute inset-x-2 top-2.5 h-3 rounded-full bg-amber-300/35 blur-[2px]" />
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 border-2 border-yellow-100 flex items-center justify-center shadow-lg">
                <span className="text-xl sm:text-2xl leading-none">🪙</span>
              </div>
              <span className="mt-1 text-[9px] font-black uppercase tracking-widest text-amber-100 drop-shadow">
                LUCKY
              </span>
            </div>
            {/* Scattered glowing gold coins right */}
            <div className="flex items-end -ml-3 pb-1">
              <span className="text-2xl sm:text-3xl drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)] -mr-2">🪙</span>
              <span className="text-xl sm:text-2xl drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)] rotate-12">🪙</span>
            </div>
          </div>
        </div>

        {/* Main Warm Festive Orange-Gold Card */}
        <div
          className="relative z-10 w-full rounded-t-[28px] sm:rounded-[28px] overflow-hidden border-t-2 sm:border-2 border-amber-300/90 shadow-[0_24px_70px_rgba(0,0,0,0.9)]"
          style={{
            background: 'linear-gradient(180deg, #ea580c 0%, #f97316 20%, #fbbf24 100%)',
          }}
        >
          {/* Top Header Bar */}
          <div className="pt-8 pb-3 px-4 flex items-center justify-between gap-2">
            {view === 'send' || view === 'open' ? (
              <button
                type="button"
                onClick={handleOpenRecords}
                className="px-3 py-1 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 border border-yellow-100/90 text-[#7c2d12] text-xs font-black shadow hover:brightness-105 transition"
              >
                Record
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setView(activeBag && initialMode === 'open' ? 'open' : 'send')}
                className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/35 text-white flex items-center justify-center transition"
                aria-label="Back"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <h3 className="font-display text-lg sm:text-xl font-black text-amber-50 tracking-wide drop-shadow-[0_2px_4px_rgba(124,45,18,0.6)]">
              {view === 'rules'
                ? 'Lucky Bag Rules'
                : view === 'records'
                ? 'Lucky Bag Record'
                : 'Lucky Bag'}
            </h3>

            <div className="flex items-center gap-1.5">
              {view !== 'rules' && (
                <button
                  type="button"
                  onClick={() => setView('rules')}
                  className="w-7 h-7 rounded-full bg-amber-300/90 hover:bg-amber-200 border border-yellow-100 text-[#9a3412] flex items-center justify-center shadow transition"
                  title="Lucky Bag Rules"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-full bg-black/25 hover:bg-black/45 text-white flex items-center justify-center transition"
                aria-label="Close Lucky Bag"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Inner Cream-White Panel */}
          <div className="mx-3 mb-3 rounded-[22px] bg-[#fffdf7] text-slate-900 p-4 shadow-[inset_0_2px_8px_rgba(234,88,12,0.12)] max-h-[68vh] overflow-y-auto">
            {errorMsg && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-rose-100 border border-rose-300 text-rose-800 text-xs font-bold">
                {errorMsg}
              </div>
            )}

            {view === 'rules' ? (
              <div className="space-y-3.5 text-sm leading-relaxed text-slate-800 font-medium py-1">
                <p>
                  <strong className="text-orange-700">1.</strong> Send Lucky Bag by coins, and other users can get random coins by opening your Lucky Bag (opens after a 15-second countdown).
                </p>
                <p>
                  <strong className="text-orange-700">2.</strong> When you send a Lucky Bag, all users will receive the Lucky Bag broadcast slide and room message, so you get more attention and traffic.
                </p>
                <p>
                  <strong className="text-orange-700">3.</strong> Remaining unclaimed coins expire once the Lucky Bag ends and are not returned to the sender.
                </p>
                <p>
                  <strong className="text-orange-700">4.</strong> Only one Lucky Bag can be sent in a room at the same time.
                </p>
              </div>
            ) : view === 'records' ? (
              <div className="space-y-2.5">
                {loadingRecords ? (
                  <div className="py-8 text-center text-xs font-bold text-slate-500">Loading records...</div>
                ) : records.length === 0 ? (
                  <div className="py-8 text-center text-xs font-bold text-slate-500">
                    No Lucky Bags sent in this room yet.
                  </div>
                ) : (
                  records.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-2.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                          src={rec.senderAvatar}
                          name={rec.senderName}
                          className="w-9 h-9 rounded-full ring-2 ring-amber-400 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 truncate">
                            {rec.senderName}
                          </div>
                          <div className="text-[11px] font-bold text-orange-700 tabular-nums">
                            🪙 {rec.totalCoins.toLocaleString()} · {rec.claimedCount}/{rec.maxUsers} claimed
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            rec.status === 'active'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {rec.status === 'active' ? 'LIVE' : 'ENDED'}
                        </span>
                        {rec.refundedCoins > 0 && (
                          <div className="text-[10px] font-bold text-slate-500 mt-0.5 tabular-nums">
                            Refund: {rec.refundedCoins.toLocaleString()}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : view === 'open' && activeBag ? (
              <div className="space-y-4">
                {/* Active Bag Sender & Pool Card */}
                <div className="rounded-2xl bg-gradient-to-br from-amber-50 via-orange-50 to-rose-50 border border-amber-300/80 p-3.5 text-center space-y-2">
                  <div className="flex items-center justify-center gap-2">
                    <UserAvatar
                      src={activeBag.senderAvatar}
                      name={activeBag.senderName}
                      className="w-9 h-9 rounded-full ring-2 ring-orange-400"
                    />
                    <div className="text-left">
                      <div className="text-xs font-black text-slate-900">{activeBag.senderName}&apos;s Lucky Bag</div>
                      <div className="text-[11px] font-bold text-orange-700 tabular-nums">
                        🪙 {activeBag.totalCoins.toLocaleString()} Coins · {activeBag.claimedCount}/{activeBag.maxUsers} Opened
                      </div>
                    </div>
                  </div>

                  {myClaimed !== null ? (
                    <div className="py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-200/80 via-yellow-100 to-amber-200/80 border border-amber-400">
                      <div className="text-[11px] font-extrabold text-orange-800 uppercase tracking-wider">
                        You Received
                      </div>
                      <div className="text-2xl font-display font-black text-rose-600 tabular-nums mt-0.5">
                        +{myClaimed.toLocaleString()} 🪙
                      </div>
                    </div>
                  ) : secondsUntilOpen > 0 ? (
                    <div className="py-3 space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-rose-600 text-white text-sm font-black tabular-nums shadow-md animate-pulse">
                        <Clock className="w-4 h-4" />
                        Opens in {secondsUntilOpen}s
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        Get ready! Tap Open as soon as countdown reaches 0s to grab random coins!
                      </div>
                    </div>
                  ) : (
                    <div className="pt-1 space-y-1.5">
                      <button
                        type="button"
                        disabled={claiming}
                        onClick={() => void handleClaimBag()}
                        className="w-full py-3 rounded-full bg-gradient-to-b from-[#ff5a2f] via-[#ef2315] to-[#b91c1c] border-2 border-amber-200 text-white font-display font-black text-base tracking-wide shadow-[0_6px_18px_rgba(220,38,38,0.5)] hover:brightness-110 active:scale-[0.98] transition disabled:opacity-60 flex items-center justify-center gap-2"
                      >
                        <Sparkles className="w-4 h-4 text-amber-200" />
                        {claiming ? 'Opening...' : 'Open Lucky Bag!'}
                      </button>
                      <div className="text-[10.5px] font-bold text-slate-500 tabular-nums">
                        Expires in {secondsUntilExpire}s · Unclaimed coins refund to sender
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Claimers List */}
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold text-slate-700 flex items-center justify-between">
                    <span>Lucky Winners ({activeBag.claimers.length})</span>
                    <span className="text-[11px] text-orange-600 tabular-nums">
                      Remaining: {activeBag.remainingCoins.toLocaleString()} 🪙
                    </span>
                  </div>
                  {activeBag.claimers.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-500 font-semibold bg-amber-50/60 rounded-xl border border-amber-200/60">
                      {secondsUntilOpen > 0
                        ? 'Countdown running — winners will appear here!'
                        : 'Be the first to open this Lucky Bag!'}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                      {activeBag.claimers.map((c) => (
                        <div
                          key={c.userId}
                          className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200/75"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <UserAvatar
                              src={c.avatarUrl}
                              name={c.username}
                              className="w-7 h-7 rounded-full shrink-0"
                            />
                            <span className="text-xs font-extrabold text-slate-800 truncate">
                              {c.username}
                            </span>
                          </div>
                          <span className="text-xs font-black text-orange-600 tabular-nums shrink-0">
                            +{c.coinsWon.toLocaleString()} 🪙
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* SEND LUCKY BAG VIEW — Matches Screenshot 2 Exactly */
              <div className="space-y-5">
                {activeBag && activeBag.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => setView('open')}
                    className="w-full px-3 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 text-white text-xs font-black flex items-center justify-between shadow"
                  >
                    <span>🧧 Active Lucky Bag in this room ({activeBag.totalCoins.toLocaleString()} 🪙)</span>
                    <span className="underline shrink-0">Open →</span>
                  </button>
                )}

                {/* Coins Presets */}
                <div className="space-y-2.5">
                  <div className="text-sm font-black text-slate-900">Coins</div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {COIN_PRESETS.map((amt) => {
                      const active = selectedCoins === amt;
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setSelectedCoins(amt);
                            setErrorMsg('');
                          }}
                          className={`px-4 py-2 rounded-full text-sm font-black tabular-nums transition shrink-0 ${
                            active
                              ? 'bg-gradient-to-r from-[#ff6443] to-[#f43f5e] text-white shadow-[0_4px_12px_rgba(244,63,94,0.4)]'
                              : 'bg-[#fef0b8] hover:bg-[#fde68a] text-[#7c2d12]'
                          }`}
                        >
                          {amt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Number of Users Presets */}
                <div className="space-y-2.5">
                  <div className="text-sm font-black text-slate-900">Number of Users</div>
                  <div className="grid grid-cols-5 gap-2">
                    {USER_PRESETS.map((cnt) => {
                      const active = selectedUsers === cnt;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setSelectedUsers(cnt)}
                          className={`py-2 rounded-full text-sm font-black tabular-nums transition ${
                            active
                              ? 'bg-gradient-to-r from-[#ff6443] to-[#f43f5e] text-white shadow-[0_4px_12px_rgba(244,63,94,0.4)]'
                              : 'bg-[#fef0b8] hover:bg-[#fde68a] text-[#7c2d12]'
                          }`}
                        >
                          {cnt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Glossy Crimson-Orange Send CTA */}
                <div className="pt-1 space-y-3">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSendBag()}
                    className="w-full py-3.5 rounded-full bg-gradient-to-b from-[#ff5e2b] via-[#e62e00] to-[#b91c1c] border-2 border-amber-200 text-white font-display font-black text-lg tracking-wide shadow-[0_6px_20px_rgba(220,38,38,0.45),inset_0_2px_2px_rgba(255,255,255,0.45)] hover:brightness-110 active:scale-[0.98] transition disabled:opacity-60"
                  >
                    {sending ? 'Sending...' : 'Send'}
                  </button>

                  {/* Footer Balance | Recharge > */}
                  <div className="flex items-center justify-center gap-3 text-sm font-bold text-slate-700 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <span>🪙</span>
                      <span>{(user.coins || 0).toLocaleString()}</span>
                    </span>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => onToast('Open Wallet / Recharge from Home or Profile to add more coins 🪙')}
                      className="inline-flex items-center gap-0.5 text-[#ef4444] font-extrabold hover:underline"
                    >
                      <span>Recharge</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
