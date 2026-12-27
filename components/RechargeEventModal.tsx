import React, { useEffect, useState } from 'react';
import { Crown, Sparkles, X, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { RechargeEventTier, UserProfile } from '../types';

interface RechargeEventModalProps {
  onClose: () => void;
  onUpdateUser: (u: UserProfile) => void;
  onGoToWallet: () => void;
}

export const RechargeEventModal: React.FC<RechargeEventModalProps> = ({
  onClose,
  onUpdateUser,
  onGoToWallet,
}) => {
  const [rechargedTotal, setRechargedTotal] = useState(0);
  const [tiers, setTiers] = useState<RechargeEventTier[]>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadEvent = async () => {
    try {
      const res = await api.getRechargeEvent();
      setRechargedTotal(res.rechargedTotal);
      setTiers(res.tiers);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadEvent();
  }, []);

  const handleClaim = async (tierKey: string) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.claimRechargeEvent(tierKey);
      onUpdateUser(res.user);
      setStatusMsg(`Claimed +${res.rewardCoins.toLocaleString()} Bonus Coins!`);
      loadEvent();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to claim chest');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl overflow-hidden bg-gradient-to-b from-[#5e1019] via-[#3b0910] to-[#1a0408] border-2 border-amber-400/70 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-black/50 text-white hover:bg-black/70"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Gold Royal Header matching RUMI STAR Recharge Event */}
        <div className="relative pt-6 pb-4 px-5 text-center bg-gradient-to-b from-amber-500/25 to-transparent overflow-hidden">
          <img
            src="/assets/backgrounds/rumi_dragon_cosmic.jpg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-30"
          />
          <div className="relative z-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[10px] font-extrabold uppercase mb-2">
              <Sparkles className="w-3 h-3" /> RUMI STAR Royal Jackpot
            </div>
            <h2 className="font-display text-3xl font-black bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 bg-clip-text text-transparent drop-shadow">
              Recharge Event
            </h2>
            <div className="inline-block mt-1 px-4 py-0.5 rounded-full bg-rose-700/80 border border-amber-300/50 text-[11px] font-bold text-amber-100">
              RUMI STAR Special
            </div>

            <div className="my-4 w-24 h-24 mx-auto rounded-full bg-gradient-to-b from-amber-300/25 to-rose-900/40 border-2 border-amber-400 flex items-center justify-center shadow-[0_0_30px_rgba(251,191,36,0.45)] overflow-hidden">
              <img
                src="/assets/logos/rumi_star_royal.jpg"
                alt="RUMI STAR"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="inline-block px-6 py-1.5 rounded-full bg-gradient-to-r from-rose-700 via-red-600 to-rose-700 border border-amber-300/70 text-amber-100 font-display font-extrabold text-sm shadow">
              Daily Jackpot
            </div>
          </div>
        </div>

        <div className="px-5 pb-5 space-y-3">
          <div className="text-center text-xs text-amber-100/90">
            Verified Recharge Total: <strong className="text-amber-300">🪙 {rechargedTotal.toLocaleString()}</strong>
          </div>

          {statusMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/25 border border-rose-400/40 text-xs text-rose-100">
              {errorMsg}
            </div>
          )}

          {/* 3 Chests Grid */}
          <div className="grid grid-cols-3 gap-2.5">
            {tiers.map((tier) => (
              <div
                key={tier.key}
                className="p-3 rounded-2xl bg-black/45 border border-amber-400/40 text-center flex flex-col items-center justify-between gap-2"
              >
                <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${tier.badgeColor} flex items-center justify-center text-2xl shadow-lg`}>
                  🧰
                </div>
                <div>
                  <div className="text-[10px] font-bold text-white leading-tight">{tier.title}</div>
                  <div className="text-[10px] text-amber-300 font-extrabold mt-0.5">
                    +{tier.rewardCoins.toLocaleString()} 🪙
                  </div>
                  <div className="text-[9px] text-slate-300">
                    Req {tier.coinsRequired.toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!tier.unlocked || tier.claimed}
                  onClick={() => handleClaim(tier.key)}
                  className={`w-full py-1.5 rounded-full text-[10px] font-extrabold ${
                    tier.claimed
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : tier.unlocked
                      ? 'bg-gradient-to-r from-amber-300 to-amber-500 text-black'
                      : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {tier.claimed ? 'Claimed' : tier.unlocked ? 'Claim' : 'Locked'}
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToWallet();
            }}
            className="w-full py-3 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-black font-display font-extrabold text-sm shadow-lg"
          >
            Recharge Now to Unlock Chests
          </button>
        </div>
      </div>
    </div>
  );
};
