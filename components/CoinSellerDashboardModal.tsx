import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  Coins,
  Send,
  Search,
  Lock,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
  History,
  ShieldAlert,
  LogOut,
  Eye,
  EyeOff,
  PhoneCall,
} from 'lucide-react';
import { api, ApiError, getSellerToken, setSellerToken } from '../services/api';
import { SellerDashboardMe, UserProfile } from '../types';
import { UserAvatar } from './MediaFallback';
import { CoinSellerIdTag } from './VideoVipFrame';

interface CoinSellerDashboardModalProps {
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onClose: () => void;
  embedded?: boolean;
}

const QUICK_TRANSFER_CHIPS = [50_000, 100_000, 500_000, 1_000_000, 5_000_000];

export const CoinSellerDashboardModal: React.FC<CoinSellerDashboardModalProps> = ({
  user,
  onUpdateUser,
  onClose,
  embedded = false,
}) => {
  const [me, setMe] = useState<SellerDashboardMe | null>(null);
  const [hasToken, setHasToken] = useState<boolean>(() => Boolean(getSellerToken()));
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Setup / Login Password State
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Coin Transfer State
  const [receiverUid, setReceiverUid] = useState('');
  const [lookedUpReceiver, setLookedUpReceiver] = useState<{
    id: string;
    uniqueUid: string;
    username: string;
    avatarUrl: string;
    country: string;
    svipLevel: number;
    userLevel: number;
  } | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [transferAmount, setTransferAmount] = useState('100000');
  const [transferNote, setTransferNote] = useState('');
  const [transferring, setTransferring] = useState(false);

  // Self-service Password & WhatsApp State
  const [showChangePw, setShowChangePw] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  const [showEditWa, setShowEditWa] = useState(false);
  const [whatsappInput, setWhatsappInput] = useState('');
  const [savingWa, setSavingWa] = useState(false);

  const loadSellerState = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await api.sellerGetMe();
      setMe(data);
      setWhatsappInput(data.seller?.whatsappNumber || '');
      setHasToken(Boolean(getSellerToken()));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Coin Seller portal');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSellerState();
  }, [loadSellerState]);

  const handleSessionExpiry = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      setSellerToken(null);
      setHasToken(false);
    }
  };

  const handleSetupPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (passwordInput.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await api.sellerSetupPassword(passwordInput);
      setSellerToken(res.sellerToken);
      setHasToken(true);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setStatusMsg('Seller password created! Dashboard unlocked.');
      onUpdateUser({ ...user, sellerHasPassword: true });
      await loadSellerState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create seller password');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSellerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (!passwordInput) {
      setErrorMsg('Enter your Coin Seller password.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await api.sellerLogin(passwordInput);
      setSellerToken(res.sellerToken);
      setHasToken(true);
      setPasswordInput('');
      setStatusMsg('Welcome to your Coin Seller Dashboard!');
      await loadSellerState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Incorrect seller password');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLookupReceiver = async (uidOverride?: string) => {
    const q = (uidOverride ?? receiverUid).trim();
    if (!q) {
      setLookedUpReceiver(null);
      return;
    }
    setLookingUp(true);
    setErrorMsg('');
    try {
      const res = await api.sellerLookupReceiver(q);
      setLookedUpReceiver(res.user);
    } catch (err) {
      handleSessionExpiry(err);
      setLookedUpReceiver(null);
      setErrorMsg(err instanceof Error ? err.message : 'User ID not found');
    } finally {
      setLookingUp(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me || me.isFrozen) return;
    setErrorMsg('');
    setStatusMsg('');

    const uid = receiverUid.trim();
    const amt = Math.floor(Number(transferAmount));
    if (!uid) {
      setErrorMsg('Enter the receiver User ID first.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg('Enter a valid coin amount.');
      return;
    }

    setTransferring(true);
    try {
      const res = await api.sellerTransferCoins({
        receiverUid: uid,
        amount: amt,
        note: transferNote.trim() || undefined,
      });
      setStatusMsg(
        `Sent ${res.transaction.coinsAmount.toLocaleString()} Coins to ${res.transaction.receiverName} (ID: ${res.transaction.receiverUid}) • Receipt sent to their RUMI STAR Inbox!`
      );
      setTransferNote('');
      onUpdateUser({
        ...user,
        sellerCoins: res.sellerCoinsRemaining,
        sellerOrders3d: res.orders3d,
      });
      await loadSellerState();
    } catch (err) {
      handleSessionExpiry(err);
      setErrorMsg(err instanceof Error ? err.message : 'Coin transfer failed');
    } finally {
      setTransferring(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (newPw.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    setChangingPw(true);
    try {
      await api.sellerChangePassword(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setShowChangePw(false);
      setStatusMsg('Seller password updated successfully.');
    } catch (err) {
      handleSessionExpiry(err);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update password');
    } finally {
      setChangingPw(false);
    }
  };

  const handleUpdateWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (!whatsappInput.trim()) {
      setErrorMsg('Enter a valid WhatsApp number.');
      return;
    }
    setSavingWa(true);
    try {
      const res = await api.sellerUpdateProfile({ whatsappNumber: whatsappInput.trim() });
      setShowEditWa(false);
      setStatusMsg(`WhatsApp number updated to ${res.whatsappNumber}!`);
      onUpdateUser({ ...user, sellerWhatsapp: res.whatsappNumber });
      await loadSellerState();
    } catch (err) {
      handleSessionExpiry(err);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update WhatsApp number');
    } finally {
      setSavingWa(false);
    }
  };

  const handleToggleBalanceVisibility = async () => {
    if (!me) return;
    const nextHidden = !me.hideBalance;
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.sellerSetBalanceVisibility(nextHidden);
      setMe((prev) => (prev ? { ...prev, hideBalance: res.hideBalance } : prev));
      onUpdateUser({ ...user, sellerHideBalance: res.hideBalance });
      setStatusMsg(
        res.hideBalance
          ? 'Public balance HIDDEN — coins are visible only inside this dashboard.'
          : 'Public balance SHOWN — visible in Wallet Official Agents.'
      );
    } catch (err) {
      handleSessionExpiry(err);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update balance visibility');
    }
  };

  const handleLockSellerSession = () => {
    setSellerToken(null);
    setHasToken(false);
    setStatusMsg('');
    setErrorMsg('');
    void loadSellerState();
  };

  const sellerProfile = me?.seller;
  const isUnlocked = Boolean(me?.isSeller && me?.hasPassword && hasToken);

  const bodyContent = (
    <div
      className={
        embedded
          ? 'w-full min-h-full bg-gradient-to-b from-[#231047] via-[#15072d] to-[#0c031d] text-white p-4 space-y-4'
          : 'w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-[#231047] via-[#15072d] to-[#0c031d] border border-amber-400/40 text-white shadow-2xl p-5 space-y-4'
      }
    >
        {!embedded && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Coins className="w-5 h-5 text-amber-300 shrink-0" />
              <h2 className="font-display text-base font-black text-white truncate">
                Coin Seller Portal
              </h2>
              <CoinSellerIdTag size="xs" />
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {statusMsg && (
          <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loading || !me ? (
          <div className="py-10 text-center text-xs text-slate-300">
            {loading ? 'Loading Coin Seller portal...' : 'Coin Seller status unavailable.'}
          </div>
        ) : !me.isSeller ? (
          <div className="p-5 rounded-2xl bg-black/40 border border-white/10 text-center space-y-2">
            <ShieldAlert className="w-8 h-8 text-amber-300 mx-auto" />
            <div className="text-sm font-bold text-white">Coin Seller Access Not Active</div>
            <p className="text-xs text-slate-300">
              Only authorized Offline Coin Sellers approved in the RUMI STAR Admin Panel can use this dashboard.
            </p>
          </div>
        ) : me.isFrozen && !isUnlocked ? (
          <div className="p-5 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-center space-y-2">
            <ShieldAlert className="w-8 h-8 text-rose-300 mx-auto" />
            <div className="text-sm font-bold text-white">Coin Seller Account Frozen</div>
            <p className="text-xs text-rose-200">
              Your seller account is currently frozen by Admin. Coin transfers are disabled until reactivated.
            </p>
          </div>
        ) : !me.hasPassword ? (
          /* First-time Seller Password Setup */
          <form
            onSubmit={handleSetupPassword}
            className="p-4 rounded-2xl bg-black/45 border border-amber-400/35 space-y-3"
          >
            <div className="flex items-center gap-2 text-amber-300 text-xs font-extrabold">
              <KeyRound className="w-4 h-4" />
              <span>Set Your Coin Seller Password</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Welcome, <strong className="text-white">{sellerProfile?.username || user.username}</strong>! Create your own secure seller password (minimum 6 characters) to unlock your Coin Seller Dashboard and update your WhatsApp anytime.
            </p>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Create seller password (min 6 chars)"
                className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-black/55 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              value={confirmPasswordInput}
              onChange={(e) => setConfirmPasswordInput(e.target.value)}
              placeholder="Confirm seller password"
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/55 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-extrabold text-xs hover:brightness-110 transition disabled:opacity-50"
            >
              {authSubmitting ? 'Creating Password...' : 'Set Password & Open Dashboard'}
            </button>
          </form>
        ) : !isUnlocked ? (
          /* Existing Seller Login */
          <form
            onSubmit={handleSellerLogin}
            className="p-4 rounded-2xl bg-black/45 border border-amber-400/35 space-y-3"
          >
            <div className="flex items-center gap-3">
              <UserAvatar
                src={sellerProfile?.avatarUrl || user.avatarUrl}
                name={sellerProfile?.username || user.username}
                className="w-11 h-11"
              />
              <div className="min-w-0">
                <div className="text-sm font-black text-white truncate">
                  {sellerProfile?.username || user.username}
                </div>
                <div className="text-[11px] text-amber-300 font-mono">
                  ID: {sellerProfile?.uniqueUid || user.uniqueUid}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
              <Lock className="w-3.5 h-3.5" />
              <span>Enter Seller Password to Unlock Dashboard</span>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Seller password"
                className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-black/55 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-extrabold text-xs hover:brightness-110 transition disabled:opacity-50"
            >
              {authSubmitting ? 'Unlocking...' : 'Unlock Coin Seller Dashboard'}
            </button>
          </form>
        ) : (
          /* Authenticated Coin Seller Dashboard */
          <div className="space-y-4">
            {/* Seller Identity Header */}
            <div className="p-3.5 rounded-2xl bg-black/45 border border-amber-400/35 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  src={sellerProfile?.avatarUrl || user.avatarUrl}
                  name={sellerProfile?.username || user.username}
                  className="w-12 h-12 ring-2 ring-amber-400/70 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-black text-white truncate">
                      {sellerProfile?.username || user.username}
                    </span>
                    <CoinSellerIdTag size="xs" />
                  </div>
                  <div className="text-[11px] font-mono text-amber-300">
                    ID: {sellerProfile?.uniqueUid || user.uniqueUid}
                  </div>
                  <div className="text-[10px] text-emerald-300 truncate">
                    WhatsApp: {sellerProfile?.whatsappNumber || 'Not set'}
                  </div>
                </div>
              </div>

              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${
                  me.isFrozen
                    ? 'bg-rose-500/25 border border-rose-400/50 text-rose-200'
                    : 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200'
                }`}
              >
                {me.isFrozen ? 'FROZEN' : 'ACTIVE'}
              </span>
            </div>

            {me.isFrozen && (
              <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
                Your Coin Seller account is currently frozen by Admin. Coin sending is temporarily disabled.
              </div>
            )}

            {/* Assigned / Available / Transferred Balance Grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-center">
                <div className="text-[10px] text-slate-300 font-semibold">Assigned Total</div>
                <div className="font-display text-sm font-black text-sky-300 tabular-nums mt-0.5">
                  {Number(sellerProfile?.sellerAssignedTotal || 0).toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-center">
                <div className="text-[10px] text-amber-200 font-semibold">Available Coins</div>
                <div className="font-display text-sm font-black text-amber-300 tabular-nums mt-0.5">
                  {Number(sellerProfile?.sellerCoins || 0).toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 text-center">
                <div className="text-[10px] text-emerald-200 font-semibold">Transferred</div>
                <div className="font-display text-sm font-black text-emerald-300 tabular-nums mt-0.5">
                  {Number(sellerProfile?.totalTransferred || 0).toLocaleString()}
                </div>
              </div>
            </div>

            {/* Transfer Coins to User ID */}
            <form
              onSubmit={handleTransfer}
              className="p-4 rounded-2xl bg-black/45 border border-fuchsia-400/30 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5" />
                  Send Coins to User ID
                </span>
                <span className="text-[10px] text-slate-400">
                  3d Orders: <strong className="text-white">{sellerProfile?.orders3d || 0}</strong>
                </span>
              </div>

              <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-extrabold text-white">
                    Public Balance Visibility
                  </div>
                  <div className="text-[10px] text-slate-300">
                    {me.hideBalance !== false
                      ? 'Hidden outside dashboard (Default)'
                      : 'Visible in Wallet Official Sellers'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleBalanceVisibility()}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-black flex items-center gap-1.5 shrink-0 transition ${
                    me.hideBalance !== false
                      ? 'bg-amber-400 text-black'
                      : 'bg-emerald-400 text-black'
                  }`}
                >
                  {me.hideBalance !== false ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {me.hideBalance !== false ? 'Hidden' : 'Shown'}
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={receiverUid}
                  onChange={(e) => {
                    setReceiverUid(e.target.value);
                    setLookedUpReceiver(null);
                  }}
                  placeholder="Enter Receiver User ID (e.g. 100501)"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white font-mono focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    const myUid = sellerProfile?.uniqueUid || user.uniqueUid;
                    setReceiverUid(myUid);
                    void handleLookupReceiver(myUid);
                  }}
                  className="px-2.5 py-2 rounded-xl bg-amber-400/20 border border-amber-400/40 hover:bg-amber-400/30 text-[11px] font-extrabold text-amber-200 shrink-0"
                  title="Add coins to my own User ID"
                >
                  My ID
                </button>
                <button
                  type="button"
                  disabled={lookingUp || !receiverUid.trim()}
                  onClick={() => void handleLookupReceiver()}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-amber-200 flex items-center gap-1 shrink-0 disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  {lookingUp ? '...' : 'Verify'}
                </button>
              </div>

              {lookedUpReceiver && (
                <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center gap-2.5">
                  <UserAvatar src={lookedUpReceiver.avatarUrl} name={lookedUpReceiver.username} className="w-8 h-8 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-black text-white truncate">
                      {lookedUpReceiver.username}
                    </div>
                    <div className="text-[10px] text-emerald-200 font-mono">
                      ID: {lookedUpReceiver.uniqueUid} · Lv.{lookedUpReceiver.userLevel}
                      {lookedUpReceiver.svipLevel >= 1 ? ` · SVIP ${lookedUpReceiver.svipLevel}` : ''}
                    </div>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>Coins Amount</span>
                  <button
                    type="button"
                    onClick={() => setTransferAmount(String(sellerProfile?.sellerCoins || 0))}
                    className="text-[10px] font-bold text-amber-300 hover:underline"
                  >
                    Max Available
                  </button>
                </div>
                <input
                  type="number"
                  required
                  min={1}
                  max={sellerProfile?.sellerCoins || 1000000000}
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-sm font-black text-amber-300 tabular-nums focus:outline-none focus:border-amber-400"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TRANSFER_CHIPS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTransferAmount(String(amt))}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-amber-400/20 text-[10px] font-extrabold text-amber-200"
                    >
                      {amt >= 1_000_000 ? `${amt / 1_000_000}M` : `${amt / 1_000}K`}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                maxLength={80}
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="Transfer note (optional)"
                className="w-full px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white placeholder-slate-500"
              />

              <button
                type="submit"
                disabled={transferring || me.isFrozen || Number(sellerProfile?.sellerCoins || 0) <= 0}
                className="w-full py-2.5 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-extrabold text-xs shadow-lg hover:brightness-110 transition disabled:opacity-45"
              >
                {transferring ? 'Transferring Coins...' : 'Transfer Coins Now'}
              </button>
            </form>

            {/* Seller Transaction History */}
            <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-white">
                <span className="flex items-center gap-1.5">
                  <History className="w-4 h-4 text-amber-300" />
                  Transfer History ({me.transactions?.length || 0})
                </span>
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {(!me.transactions || me.transactions.length === 0) ? (
                  <div className="text-center text-[11px] text-slate-400 py-4">
                    No coin seller transactions yet.
                  </div>
                ) : (
                  me.transactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="p-2.5 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          To {tx.receiverName || tx.receiverUid} (ID: {tx.receiverUid})
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {tx.id} · {new Date(tx.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <span className="font-black tabular-nums shrink-0 text-amber-300">
                        -{Number(tx.coinsAmount || 0).toLocaleString()} 🪙
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Self-service WhatsApp, Password & Session Actions */}
            <div className="space-y-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditWa((v) => !v);
                    setShowChangePw(false);
                  }}
                  className="flex-1 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 hover:bg-emerald-500/25 text-xs font-bold text-emerald-200 flex items-center justify-center gap-1.5"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-emerald-300" />
                  Edit WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowChangePw((v) => !v);
                    setShowEditWa(false);
                  }}
                  className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-300" />
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={handleLockSellerSession}
                  className="py-2 px-3 rounded-xl bg-rose-500/20 border border-rose-400/35 text-xs font-bold text-rose-200 flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Lock
                </button>
              </div>

              {showEditWa && (
                <form onSubmit={handleUpdateWhatsapp} className="p-3 rounded-2xl bg-black/50 border border-emerald-400/30 space-y-2">
                  <div className="text-[11px] font-bold text-emerald-200">
                    Update Your Coin Seller WhatsApp Number
                  </div>
                  <input
                    type="text"
                    required
                    value={whatsappInput}
                    onChange={(e) => setWhatsappInput(e.target.value)}
                    placeholder="e.g. +923001234567"
                    className="w-full px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white font-mono focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    disabled={savingWa}
                    className="w-full py-2 rounded-xl bg-emerald-500 text-black text-xs font-extrabold disabled:opacity-50"
                  >
                    {savingWa ? 'Saving...' : 'Save WhatsApp Number'}
                  </button>
                </form>
              )}

              {showChangePw && (
                <form onSubmit={handleChangePassword} className="p-3 rounded-2xl bg-black/50 border border-white/10 space-y-2">
                  <input
                    type="password"
                    required
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    placeholder="Current seller password"
                    className="w-full px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    placeholder="New seller password (min 6 chars)"
                    className="w-full px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={changingPw}
                    className="w-full py-2 rounded-xl bg-amber-400 text-black text-xs font-extrabold disabled:opacity-50"
                  >
                    {changingPw ? 'Saving...' : 'Update Password'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
    </div>
  );

  if (embedded) return bodyContent;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      {bodyContent}
    </div>
  );
};
