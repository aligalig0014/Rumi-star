import React, { useEffect, useState, useRef } from 'react';
import {
  Coins,
  Gem,
  ArrowRightLeft,
  ShieldCheck,
  History,
  Gift,
  CheckCircle2,
  Clock,
  Crown,
  X,
  Send,
  Smartphone,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  MessageCircle,
  Store,
} from 'lucide-react';
import { api } from '../services/api';
import { wsClient } from '../services/wsClient';
import {
  UserProfile,
  CoinPackage,
  TransactionRecord,
  GiftHistoryRecord,
  PaymentOrder,
  PublicCoinSeller,
} from '../types';
import { GiftVisual } from './GiftVisual';
import { UserAvatar } from './MediaFallback';
import { CoinSellerIdTag } from './VideoVipFrame';
import { CoinSellerDashboardModal } from './CoinSellerDashboardModal';

interface WalletScreenProps {
  user: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onMessageUser?: (userId: string) => void;
}

type GatewayId = 'jazzcash' | 'easypaisa' | 'sadapay' | 'bank' | 'stripe';

const GATEWAY_INFO: Record<
  GatewayId,
  { label: string; accountTitle: string; accountNumber: string; hint: string }
> = {
  jazzcash: {
    label: 'JazzCash (PKR)',
    accountTitle: 'RUMI STAR Official',
    accountNumber: '0300-8451920',
    hint: 'Send PKR via JazzCash App and enter your 11-digit sender number & TID below.',
  },
  easypaisa: {
    label: 'Easypaisa (PKR)',
    accountTitle: 'RUMI STAR Official',
    accountNumber: '0345-8451920',
    hint: 'Transfer PKR to Easypaisa Merchant & paste your Transaction ID (TID) for verification.',
  },
  sadapay: {
    label: 'SadaPay (PKR)',
    accountTitle: 'RUMI STAR Media',
    accountNumber: '0300-8451920',
    hint: 'Send PKR via SadaPay / Raast and enter your sender account & reference ID.',
  },
  bank: {
    label: 'Bank Transfer (PKR)',
    accountTitle: 'RUMI STAR Digital Services (Meezan Bank)',
    accountNumber: 'PK42MEZN0002190104829103',
    hint: 'Transfer via IBFT / Raast and enter your bank reference number for Admin approval.',
  },
  stripe: {
    label: 'Stripe / Card (USD)',
    accountTitle: 'RUMI STAR International Billing',
    accountNumber: 'CARD-CHECKOUT',
    hint: 'Enter your cardholder email/last-4 and payment reference to submit recharge request.',
  },
};

function getCountryFlag(country?: string): string {
  const c = (country || '').trim().toLowerCase();
  if (c.includes('pakistan')) return '🇵🇰';
  if (c.includes('uae') || c.includes('emirates')) return '🇦🇪';
  if (c.includes('saudi')) return '🇸🇦';
  if (c.includes('turkey')) return '🇹🇷';
  if (c.includes('uk') || c.includes('united kingdom')) return '🇬🇧';
  if (c.includes('usa') || c.includes('united states')) return '🇺🇸';
  if (c.includes('india')) return '🇮🇳';
  return '🇵🇰';
}

function buildWhatsAppHref(phone: string, sellerName: string, buyerUid: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return 'https://wa.me/';
  const normalized = digits.startsWith('0') && digits.length >= 10 ? `92${digits.slice(1)}` : digits;
  const text = encodeURIComponent(
    `Assalam o Alaikum ${sellerName}, I want to recharge RUMI STAR coins for my ID: ${buyerUid}.`
  );
  return `https://wa.me/${normalized}?text=${text}`;
}

export const WalletScreen: React.FC<WalletScreenProps> = ({ user, onUpdateUser, onMessageUser }) => {
  const [packages, setPackages] = useState<CoinPackage[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [giftHistory, setGiftHistory] = useState<GiftHistoryRecord[]>([]);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [sellers, setSellers] = useState<PublicCoinSeller[]>([]);
  const [provider, setProvider] = useState<GatewayId>('jazzcash');
  const [historyTab, setHistoryTab] = useState<'transactions' | 'gifts' | 'orders'>('orders');

  const [diamondsInput, setDiamondsInput] = useState('300');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Official Agent Sheet State
  const [agentSheetOpen, setAgentSheetOpen] = useState(false);
  const [agentTab, setAgentTab] = useState<'list' | 'dashboard'>('list');
  const [copiedSellerId, setCopiedSellerId] = useState<string | null>(null);

  // Payment Request Modal State
  const [selectedPack, setSelectedPack] = useState<CoinPackage | null>(null);
  const [accountInfo, setAccountInfo] = useState('');
  const [txReference, setTxReference] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const packagesRef = useRef<HTMLElement | null>(null);
  const historyRef = useRef<HTMLElement | null>(null);

  const loadWallet = async () => {
    try {
      const [res, sellersRes] = await Promise.all([
        api.getWallet(),
        api.getCoinSellers().catch(() => null),
      ]);
      if (res.user) onUpdateUser(res.user);
      setPackages(res.coinPackages);
      setTransactions(res.transactions);
      setGiftHistory(res.giftHistory);
      setOrders(res.orders);
      if (sellersRes?.sellers) {
        setSellers(sellersRes.sellers);
      } else if (Array.isArray(res.coinSellers)) {
        setSellers(res.coinSellers);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadWallet();
    const offWallet = wsClient.on('wallet:updated', () => {
      loadWallet();
    });
    const offSellers = wsClient.on('sellers:updated', () => {
      loadWallet();
    });
    return () => {
      offWallet();
      offSellers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopyWhatsApp = async (sellerId: string, whatsappNumber: string) => {
    try {
      await navigator.clipboard.writeText(whatsappNumber);
      setCopiedSellerId(sellerId);
      window.setTimeout(() => {
        setCopiedSellerId((prev) => (prev === sellerId ? null : prev));
      }, 1800);
    } catch {
      // ignore clipboard errors in restricted iframes
    }
  };

  const handleOpenRequestModal = (pack: CoinPackage) => {
    setErrorMsg('');
    setStatusMsg('');
    setSelectedPack(pack);
    setAccountInfo('');
    setTxReference('');
  };

  const handleSubmitPaymentRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPack) return;
    setSubmittingRequest(true);
    setErrorMsg('');
    try {
      const res = await api.createOrder(
        selectedPack.id,
        provider,
        txReference.trim(),
        accountInfo.trim()
      );
      setSelectedPack(null);
      setHistoryTab('orders');
      setStatusMsg(
        `Payment Request ${res.order.id} submitted (${res.order.amountDisplay})! Admin will verify TID & credit +${res.order.coinsAmount.toLocaleString()} Coins.`
      );
      await loadWallet();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit payment request');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleExchange = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    const amt = Math.floor(Number(diamondsInput));
    if (!Number.isFinite(amt) || amt < 3) {
      setErrorMsg('Minimum exchange is 3 Diamonds (3 Diamonds = 1 Coin).');
      return;
    }
    try {
      const res = await api.exchangeDiamonds(amt, false);
      onUpdateUser(res.user);
      const usedDiamonds = res.diamondsUsed ?? res.coinsEarned * 3;
      setStatusMsg(`Converted ${usedDiamonds.toLocaleString()} Diamonds into ${res.coinsEarned.toLocaleString()} Coins (3:1)!`);
      loadWallet();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Exchange failed');
    }
  };

  const handleExchangeAll = async () => {
    setErrorMsg('');
    setStatusMsg('');
    if ((user.diamonds || 0) < 3) {
      setErrorMsg('Minimum exchange is 3 Diamonds (3 Diamonds = 1 Coin).');
      return;
    }
    try {
      const res = await api.exchangeDiamonds(0, true);
      onUpdateUser(res.user);
      setDiamondsInput('3');
      const usedDiamonds = res.diamondsUsed ?? res.coinsEarned * 3;
      setStatusMsg(`Converted ALL ${usedDiamonds.toLocaleString()} Diamonds into ${res.coinsEarned.toLocaleString()} Coins (3:1)!`);
      loadWallet();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Exchange failed');
    }
  };

  const gateway = GATEWAY_INFO[provider];

  return (
    <div className="space-y-5 pb-8 text-slate-900">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-lg font-extrabold text-slate-900">My Wallet</h1>
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value as GatewayId)}
          aria-label="Payment gateway"
          className="px-3 py-1.5 rounded-full bg-white border border-blue-200 text-xs font-bold text-slate-800 shadow-sm"
        >
          <option value="jazzcash" className="bg-white">JazzCash (PKR)</option>
          <option value="easypaisa" className="bg-white">Easypaisa (PKR)</option>
          <option value="sadapay" className="bg-white">SadaPay (PKR)</option>
          <option value="bank" className="bg-white">Bank Transfer (PKR)</option>
          <option value="stripe" className="bg-white">Stripe (USD)</option>
        </select>
      </div>

      {/* Coins & Diamonds Balance Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-4 rounded-3xl bg-gradient-to-br from-indigo-700 via-blue-700 to-violet-800 border border-white/20 shadow-lg shadow-blue-950/50">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-bold mb-1">
            <Coins className="w-4 h-4" /> My Coins
          </div>
          <div className="font-display text-2xl font-black text-white tabular-nums">
            {user.coins.toLocaleString()}
          </div>
          <div className="text-[10px] text-blue-100/80 mt-0.5">Send gifts & PK boosts</div>
        </div>

        <div className="p-4 rounded-3xl bg-gradient-to-br from-cyan-600 via-sky-600 to-blue-700 border border-white/20 shadow-lg shadow-cyan-950/50">
          <div className="flex items-center gap-2 text-white text-xs font-bold mb-1">
            <Gem className="w-4 h-4 text-cyan-200" /> My Diamonds
          </div>
          <div className="font-display text-2xl font-black text-white tabular-nums">
            {user.diamonds.toLocaleString()}
          </div>
          <div className="text-[10px] text-cyan-100/80 mt-0.5">Exchange to Coins only (3:1)</div>
        </div>
      </div>

      {/* Gold Recharge & Purple History Buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => packagesRef.current?.scrollIntoView({ behavior: 'smooth' })}
          className="py-2.5 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-extrabold text-sm shadow-lg shadow-amber-500/25 hover:brightness-110 transition"
        >
          Recharge Request
        </button>
        <button
          type="button"
          onClick={() => historyRef.current?.scrollIntoView({ behavior: 'smooth' })}
          className="py-2.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-display font-extrabold text-sm shadow-lg shadow-fuchsia-600/25 hover:brightness-110 transition"
        >
          Order Status
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-800 flex items-start gap-2 shadow-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-300 text-xs text-rose-700 shadow-sm">
          {errorMsg}
        </div>
      )}

      {/* Offline Coin Seller Agent Entry Button (List & Dashboard shown inside modal only) */}
      <section>
        <button
          type="button"
          onClick={() => {
            setAgentTab(user.coinSellerBadge ? 'dashboard' : 'list');
            setAgentSheetOpen(true);
          }}
          className="w-full rounded-3xl px-4 py-3.5 bg-gradient-to-r from-amber-50 via-amber-100/90 to-orange-50 hover:from-amber-100 hover:to-orange-100/90 text-slate-900 border border-amber-300/80 shadow-lg flex items-center justify-between gap-3 text-left transition active:scale-[0.99]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-black flex items-center justify-center shrink-0 shadow-md">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-black text-slate-900 truncate">
                  Offline Coin Seller Agent
                </span>
                {user.coinSellerBadge && <CoinSellerIdTag size="xs" />}
              </div>
              <div className="text-[11px] text-amber-900/90 font-semibold truncate">
                Tap to open Coin Seller List &amp; Seller Dashboard
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-[11px] font-black shadow-sm">
              Open
            </span>
            <ChevronRight className="w-4 h-4 text-amber-800" />
          </div>
        </button>
      </section>

      {/* SVIP Points Progress Strip */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#2b150c] via-[#1c0c2e] to-[#130824] border border-amber-400/35 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-extrabold text-amber-200 flex items-center gap-1.5">
            <Crown className="w-4 h-4 text-amber-300" />
            {user.svipLevel >= 1
              ? `SVIP ${Math.min(7, user.svipLevel)} Active (${user.svipPoints.toLocaleString()} Pts)`
              : `SVIP Points: ${user.svipPoints.toLocaleString()} / 400,000`}
          </span>
          <span className="text-[10px] font-bold text-amber-300">40M Coins ($10) = 400K SVIP Pts</span>
        </div>
        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-300 via-orange-400 to-fuchsia-500 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(4, Math.round((user.svipPoints / 400_000) * 100)))}%` }}
          />
        </div>
        <div className="text-[10px] text-slate-300">
          $1 = 4M Coins (100 Coins = 1 SVIP Pt) · SVIP 1–7 unlocks via Recharge · ID Level rises via <span className="text-fuchsia-300 font-bold">Gifting</span>.
        </div>
      </div>

      {/* Recharge Packages Cards (2-col mobile grid) */}
      <section ref={packagesRef} className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-extrabold text-slate-900">Select Coin Package</h2>
          <span className="text-[11px] text-blue-700 font-semibold">100 Coins = 1 SVIP Pt</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {packages.map((pack, idx) => {
            const svipPts = Math.floor(pack.coins_amount / 100);
            const isSvipPack = pack.coins_amount >= 40_000_000;
            const isPkr = provider !== 'stripe';
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => handleOpenRequestModal(pack)}
                className={`relative p-3.5 rounded-2xl text-center transition flex flex-col items-center justify-between ${
                  isSvipPack
                    ? 'bg-gradient-to-b from-[#3d230a] to-[#1a0a2e] border-2 border-amber-400/75 hover:brightness-110 shadow-lg shadow-amber-500/20'
                    : 'bg-[#190934] hover:bg-[#230e48] border border-fuchsia-400/25 hover:border-amber-400'
                }`}
              >
                {isSvipPack ? (
                  <span className="absolute -top-2 right-2 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-orange-500 text-black text-[9px] font-black">
                    Opens SVIP 1
                  </span>
                ) : idx === 1 ? (
                  <span className="absolute -top-2 right-2 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-extrabold">
                    Popular
                  </span>
                ) : null}
                <div className="text-2xl mb-1">{isSvipPack ? '👑' : '🪙'}</div>
                <div className="font-display text-base font-extrabold text-white tabular-nums">
                  {pack.coins_amount.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-300">{pack.name}</div>
                <div className="text-[10px] font-extrabold text-amber-300 mt-1 mb-2">
                  +{svipPts.toLocaleString()} SVIP Pts
                </div>
                <div className="w-full py-1.5 rounded-full bg-white/10 text-xs font-extrabold text-amber-300">
                  {isPkr ? `Rs. ${pack.price_pkr.toLocaleString()}` : `$${pack.price_usd.toFixed(2)}`}
                </div>
              </button>
            );
          })}
        </div>

        <div className="p-3.5 rounded-2xl bg-[#14072b] border border-emerald-500/30 flex items-center gap-3">
          <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
          <div>
            <div className="text-xs font-extrabold text-white">Verified Recharge Request Flow</div>
            <div className="text-[11px] text-emerald-300">
              Submit your TID / reference · Credited directly upon Admin confirmation
            </div>
          </div>
        </div>
      </section>

      {/* Diamonds to Coins Exchange */}
      <section className="p-4 rounded-3xl bg-[#190934]/90 border border-fuchsia-500/20 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-extrabold text-white flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-fuchsia-400" />
            Convert Diamonds to Coins
          </h2>
          <span className="text-xs font-bold text-amber-300">3 💎 = 1 🪙</span>
        </div>

        <form onSubmit={handleExchange} className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              type="number"
              min={3}
              step={1}
              value={diamondsInput}
              onChange={(e) => setDiamondsInput(e.target.value)}
              className="w-full pl-3.5 pr-14 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white tabular-nums"
            />
            <button
              type="button"
              onClick={() => {
                const maxEx = Math.floor((user.diamonds || 0) / 3) * 3;
                setDiamondsInput(String(maxEx >= 3 ? maxEx : user.diamonds || 0));
              }}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/50 text-[11px] font-black text-amber-200 transition"
            >
              ALL
            </button>
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-xs font-extrabold text-white shrink-0"
          >
            Exchange
          </button>
        </form>

        {/* Quick Select & One-Tap Exchange All */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[300, 3000, 30000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDiamondsInput(String(preset))}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10.5px] font-bold text-slate-200 tabular-nums transition"
              >
                {preset.toLocaleString()} 💎
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={(user.diamonds || 0) < 3}
            onClick={() => void handleExchangeAll()}
            className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-slate-950 text-[11px] font-black shadow hover:brightness-110 disabled:opacity-40 transition"
          >
            Exchange All ({Math.floor((user.diamonds || 0) / 3).toLocaleString()} 🪙)
          </button>
        </div>

        <div className="text-[11px] font-semibold text-amber-200/90 flex items-center justify-between">
          <span>Rate: 3 Diamonds = 1 Coin (Coins Only)</span>
          <span className="tabular-nums">
            You receive: {Math.floor(Math.max(0, Number(diamondsInput) || 0) / 3).toLocaleString()} 🪙
          </span>
        </div>
      </section>

      {/* Ledger & Requests History */}
      <section ref={historyRef} className="p-4 rounded-3xl bg-[#190934]/90 border border-fuchsia-500/20 space-y-3">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setHistoryTab('orders')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shrink-0 ${
              historyTab === 'orders'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                : 'bg-white/5 text-slate-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> Requests ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setHistoryTab('transactions')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shrink-0 ${
              historyTab === 'transactions'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                : 'bg-white/5 text-slate-300'
            }`}
          >
            <History className="w-3.5 h-3.5" /> Transactions
          </button>
          <button
            type="button"
            onClick={() => setHistoryTab('gifts')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shrink-0 ${
              historyTab === 'gifts'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                : 'bg-white/5 text-slate-300'
            }`}
          >
            <Gift className="w-3.5 h-3.5" /> Gifts
          </button>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {historyTab === 'orders' &&
            (orders.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-4">No payment requests yet.</div>
            ) : (
              orders.map((o) => {
                const isVerified = o.status === 'verified';
                const isRejected = o.status === 'rejected';
                return (
                  <div
                    key={o.id}
                    className="p-3 rounded-2xl bg-black/35 border border-white/10 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-white">
                        +{o.coins_amount.toLocaleString()} Coins · {o.provider.toUpperCase()}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                          isVerified
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : isRejected
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {isVerified ? 'Approved' : isRejected ? 'Rejected' : 'Pending'}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {o.amount_display} · {o.id}
                    </div>
                    {o.tx_reference && (
                      <div className="text-[10px] text-emerald-200 font-mono">
                        TID: {o.tx_reference} {o.account_info ? `· From ${o.account_info}` : ''}
                      </div>
                    )}
                    {o.admin_note && (
                      <div className="text-[10px] text-slate-300 italic">
                        Admin: {o.admin_note}
                      </div>
                    )}
                  </div>
                );
              })
            ))}

          {historyTab === 'transactions' &&
            (transactions.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-4">No transactions recorded yet.</div>
            ) : (
              transactions.map((t) => (
                <div
                  key={t.id}
                  className="p-3 rounded-2xl bg-black/35 border border-white/5 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{t.description}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {new Date(t.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div
                    className={`font-bold tabular-nums ${
                      t.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {t.amount >= 0 ? '+' : ''}
                    {t.amount.toLocaleString()} {t.currency === 'coins' ? '🪙' : '💎'}
                  </div>
                </div>
              ))
            ))}

          {historyTab === 'gifts' &&
            (giftHistory.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-4">No gift history yet.</div>
            ) : (
              giftHistory.map((g) => (
                <div
                  key={g.id}
                  className="p-3 rounded-2xl bg-black/35 border border-white/5 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <GiftVisual icon={g.gift_icon} name={g.gift_name} className="w-8 h-8 text-xl shrink-0" />
                    <div>
                      <div className="font-semibold text-white">
                        {g.sender_name} → {g.receiver_name} ({g.gift_name})
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(g.created_at).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="text-amber-300 font-bold tabular-nums">
                    {g.coins_spent.toLocaleString()} 🪙
                  </div>
                </div>
              ))
            ))}
        </div>
      </section>

      {/* Unified Offline Coin Seller Agent Modal (Coin Seller List + Seller Dashboard) */}
      {agentSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-[440px] h-[100dvh] sm:h-[88dvh] bg-white text-slate-900 sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            {/* Header with Back Chevron & Title */}
            <div className="px-3 py-3 bg-white border-b border-slate-100 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setAgentSheetOpen(false)}
                aria-label="Back to Wallet"
                className="p-1.5 rounded-full text-slate-700 hover:bg-slate-100"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <h2 className="text-base font-extrabold text-slate-900">Offline Coin Seller Agent</h2>
              <div className="w-9" />
            </div>

            {/* 2-Tab Switcher: Coin Seller List & Seller Dashboard */}
            <div className="px-3 py-2.5 bg-slate-50 border-b border-slate-200/80 grid grid-cols-2 gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAgentTab('list')}
                className={`py-2 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                  agentTab === 'list'
                    ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Store className="w-3.5 h-3.5" />
                <span>Coin Seller List ({sellers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setAgentTab('dashboard')}
                className={`py-2 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                  agentTab === 'dashboard'
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-black shadow'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                <span>Seller Dashboard</span>
              </button>
            </div>

            {agentTab === 'list' ? (
              <>
                {/* Warm Cream-Gold Discount Strip */}
                <div className="px-4 py-2.5 bg-amber-100/90 text-amber-900 text-xs font-semibold border-b border-amber-200/70 shrink-0">
                  Consult the official agent for free, and buy coins with more discounts
                </div>

                {/* Scrollable Agent List */}
                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white">
                  {sellers.length === 0 ? (
                    <div className="py-16 px-6 text-center space-y-2">
                      <Store className="w-10 h-10 text-amber-500 mx-auto" />
                      <div className="text-sm font-bold text-slate-800">No Official Agents Available</div>
                      <p className="text-xs text-slate-500">
                        Offline coin sellers added by the Admin panel will appear here with their live stock and WhatsApp.
                      </p>
                    </div>
                  ) : (
                    sellers.map((seller) => {
                      const isHidden = seller.balanceHidden || seller.sellerCoins === null;
                      const balanceLabel = isHidden
                        ? null
                        : seller.sellerCoins! >= 10000
                        ? '10000+ coins'
                        : `${seller.sellerCoins!.toLocaleString()} coins`;
                      const waHref = buildWhatsAppHref(seller.whatsappNumber, seller.username, user.uniqueUid);
                      return (
                        <div
                          key={seller.id}
                          className="px-3.5 py-3.5 flex items-center justify-between gap-2.5 bg-white"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <UserAvatar
                              src={seller.avatarUrl}
                              name={seller.username}
                              className="w-14 h-14 shrink-0 border border-slate-200"
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[15px] font-black text-slate-900 truncate max-w-[145px]">
                                  {seller.username}
                                </span>
                                <span className="text-base leading-none" title={seller.country}>
                                  {getCountryFlag(seller.country)}
                                </span>
                                <CoinSellerIdTag size="xs" />
                              </div>
                              <div className="text-[11px] text-slate-500 font-semibold">
                                ID: {seller.uniqueUid}
                              </div>
                              <div className="text-xs text-slate-500 leading-snug">
                                {seller.orders3d} orders have been dealt in the last 3 days
                              </div>
                              {balanceLabel && (
                                <div className="text-xs text-slate-500">
                                  Balance {balanceLabel}
                                </div>
                              )}
                              <div className="flex items-center gap-1 text-xs font-bold text-slate-800 pt-0.5">
                                <span className="truncate">Whatsapp: {seller.whatsappNumber}</span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyWhatsApp(seller.id, seller.whatsappNumber)}
                                  aria-label={`Copy ${seller.username} WhatsApp`}
                                  className="p-1 rounded text-slate-400 hover:text-slate-700 shrink-0"
                                >
                                  {copiedSellerId === seller.id ? (
                                    <Check className="w-4 h-4 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setAgentSheetOpen(false);
                                onMessageUser?.(seller.id);
                              }}
                              className="min-w-[96px] px-3.5 py-1.5 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow hover:brightness-110 transition"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Chat</span>
                            </button>
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-w-[96px] px-3.5 py-1.5 rounded-full bg-gradient-to-r from-sky-400 to-blue-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow hover:brightness-110 transition"
                            >
                              <Smartphone className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto bg-[#0c031d]">
                <CoinSellerDashboardModal
                  embedded
                  user={user}
                  onUpdateUser={onUpdateUser}
                  onClose={() => setAgentSheetOpen(false)}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Submit Payment Request Modal */}
      {selectedPack && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-[400px] bg-[#170933] border border-amber-400/35 rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-white">
                  Submit Recharge Request
                </h3>
                <p className="text-[11px] text-amber-300">
                  {gateway.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPack(null)}
                className="p-1.5 rounded-xl bg-white/5 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-black/45 border border-white/10 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Coins Package</span>
                <span className="font-extrabold text-amber-300">
                  +{selectedPack.coins_amount.toLocaleString()} 🪙
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">SVIP Bonus</span>
                <span className="font-bold text-fuchsia-300">
                  +{Math.floor(selectedPack.coins_amount / 2).toLocaleString()} SVIP Pts
                </span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-1.5 mt-1.5">
                <span className="text-slate-400">Payable Amount</span>
                <span className="font-black text-white">
                  {provider !== 'stripe'
                    ? `Rs. ${selectedPack.price_pkr.toLocaleString()}`
                    : `$${selectedPack.price_usd.toFixed(2)}`}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/30 space-y-1 text-xs">
              <div className="font-extrabold text-amber-200 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" />
                Transfer To: {gateway.accountTitle}
              </div>
              <div className="font-mono text-sm font-black text-white select-all">
                {gateway.accountNumber}
              </div>
              <p className="text-[11px] text-amber-100/80 leading-relaxed">{gateway.hint}</p>
            </div>

            <form onSubmit={handleSubmitPaymentRequest} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Your Sender Account / Mobile Number
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={70}
                  value={accountInfo}
                  onChange={(e) => setAccountInfo(e.target.value)}
                  placeholder="e.g. 0301-1234567 (Ali)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Transaction ID / TID Reference
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={60}
                  value={txReference}
                  onChange={(e) => setTxReference(e.target.value)}
                  placeholder="e.g. TID-984512047"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="submit"
                disabled={submittingRequest}
                className="w-full py-3 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-extrabold text-sm hover:brightness-110 transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                {submittingRequest ? 'Submitting Request...' : 'Send Recharge Request'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

