import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { wsClient } from '../services/wsClient';
import type { UserProfile } from '../types';

export type SyncedGameKey = 'fruit77' | 'luckyfruit' | 'wheel' | 'delicious' | 'teenpatti';

export interface SyncedGamePayout {
  betCoins: number;
  wonCoins: number;
  netCoins: number;
}

export interface SyncedGameResult {
  roundNumber: number;
  winnerId: string;
  winnerLabel: string;
  winnerEmoji?: string;
  multiplierApplied: number;
  sliceIndex?: number;
  bonusFruits?: Array<'watermelon' | 'plum'>;
  hands?: Record<
    'fish' | 'tiger' | 'crown',
    {
      cards: Array<{ rank: number; label: string; suit: 'S' | 'H' | 'D' | 'C' }>;
      category: number;
      handName: string;
      numericScore: number;
    }
  >;
}

export interface SyncedGameState {
  gameKey: SyncedGameKey;
  roundNumber: number;
  phase: 'betting' | 'spinning' | 'result';
  serverNow: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  remainingSec: number;
  bettingDurationSec: number;
  poolTotals: Record<string, number>;
  history: string[];
  currentResult: SyncedGameResult | null;
  myBets: Record<string, number>;
  myPayout: SyncedGamePayout | null;
  payouts?: Record<string, SyncedGamePayout>;
}

interface UseSyncedLiveGameOptions {
  gameKey: SyncedGameKey;
  roomId: string;
  userId: string;
  user?: UserProfile;
  onUpdateUser: (u: UserProfile) => void;
  onToast: (msg: string) => void;
}

function readStoredLastBets(storageKey: string): Record<string, number> {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      const n = Number(v || 0);
      if (Number.isFinite(n) && n > 0) clean[k] = n;
    }
    return clean;
  } catch {
    return {};
  }
}

function writeStoredLastBets(storageKey: string, bets: Record<string, number>) {
  try {
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(bets || {})) {
      const n = Number(v || 0);
      if (Number.isFinite(n) && n > 0) clean[k] = n;
    }
    if (Object.keys(clean).length > 0) {
      sessionStorage.setItem(storageKey, JSON.stringify(clean));
    }
  } catch {
    // ignore storage quota errors
  }
}

function mergeAddMaps(
  base: Record<string, number>,
  ...adds: Array<Record<string, number>>
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(base || {})) {
    const n = Number(v || 0);
    if (n > 0) out[k] = n;
  }
  for (const map of adds) {
    for (const [k, v] of Object.entries(map || {})) {
      const n = Number(v || 0);
      if (n > 0) out[k] = (out[k] || 0) + n;
    }
  }
  return out;
}

export function useSyncedLiveGame({
  gameKey,
  roomId,
  userId,
  user,
  onUpdateUser,
  onToast,
}: UseSyncedLiveGameOptions) {
  const storageKey = `rumi_live_last_bets_${gameKey}_${userId}`;
  const [state, setState] = useState<SyncedGameState | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(13);
  const [betPending, setBetPending] = useState(false);
  const [lastBets, setLastBets] = useState<Record<string, number>>(() => readStoredLastBets(storageKey));

  const clockOffsetRef = useRef(0);
  const confirmedBetsRef = useRef<Record<string, number>>({});
  const inflightBetsRef = useRef<Record<string, number>>({});
  const queuedBetsRef = useRef<Record<string, number>>({});
  const queuedModeRef = useRef<'basic' | 'advanced' | undefined>(undefined);
  const flushingRef = useRef(false);

  const lastRoundRef = useRef<number>(0);
  const phaseRef = useRef<'betting' | 'spinning' | 'result'>('betting');
  const countdownAnchorRef = useRef<{ roundNumber: number; phase: string; sec: number }>({
    roundNumber: 0,
    phase: '',
    sec: 999,
  });
  const settledRefreshRoundRef = useRef<number>(0);
  const optimisticWinCreditedRoundRef = useRef<number>(0);
  const userRef = useRef<UserProfile | undefined>(user);
  userRef.current = user;
  const onUpdateUserRef = useRef(onUpdateUser);
  onUpdateUserRef.current = onUpdateUser;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const mountedRef = useRef(true);

  const persistLastBetsIfAny = useCallback(
    (betsMap: Record<string, number>) => {
      const total = Object.values(betsMap).reduce((s, n) => s + Number(n || 0), 0);
      if (total > 0) {
        const snapshot = mergeAddMaps(betsMap);
        setLastBets(snapshot);
        writeStoredLastBets(storageKey, snapshot);
      }
    },
    [storageKey]
  );

  const computeEffectiveMyBets = useCallback(() => {
    return mergeAddMaps(confirmedBetsRef.current, inflightBetsRef.current, queuedBetsRef.current);
  }, []);

  const updateMonotonicRemaining = useCallback((roundNumber: number, phase: string, phaseEndsAt: number) => {
    const rawSec = Math.max(0, Math.ceil((phaseEndsAt - (Date.now() + clockOffsetRef.current)) / 1000));
    const anchor = countdownAnchorRef.current;
    if (anchor.roundNumber !== roundNumber || anchor.phase !== phase) {
      countdownAnchorRef.current = { roundNumber, phase, sec: rawSec };
      setRemainingSec(rawSec);
      return;
    }
    // Strictly monotonic downward countdown within the same (roundNumber, phase) so timer never bounces 0->1->0
    const nextSec = Math.min(anchor.sec, rawSec);
    if (nextSec !== anchor.sec) {
      countdownAnchorRef.current.sec = nextSec;
      setRemainingSec(nextSec);
    }
  }, []);

  const applyServerState = useCallback(
    (incoming: SyncedGameState, fromBroadcast: boolean) => {
      if (!mountedRef.current) return;
      // Smoothly anchor clock offset only on first sync or round/phase boundary to eliminate mid-round jitter
      const roundChanged = incoming.roundNumber !== lastRoundRef.current;
      const phaseChanged = incoming.phase !== phaseRef.current;
      if (lastRoundRef.current === 0 || roundChanged || phaseChanged) {
        clockOffsetRef.current = incoming.serverNow - Date.now();
      }
      phaseRef.current = incoming.phase;

      if (roundChanged) {
        // Save previous round's placed bets as Last Bet before clearing for the new round
        const prevEffective = mergeAddMaps(
          confirmedBetsRef.current,
          inflightBetsRef.current,
          queuedBetsRef.current
        );
        persistLastBetsIfAny(prevEffective);

        lastRoundRef.current = incoming.roundNumber;
        confirmedBetsRef.current = fromBroadcast ? {} : mergeAddMaps(incoming.myBets || {});
        inflightBetsRef.current = {};
        queuedBetsRef.current = {};
      } else if (!fromBroadcast) {
        confirmedBetsRef.current = mergeAddMaps(incoming.myBets || {});
      }

      const effectiveMyBets = computeEffectiveMyBets();
      if (incoming.phase === 'betting') {
        persistLastBetsIfAny(effectiveMyBets);
      }

      const resolvedMyPayout =
        incoming.myPayout ?? (incoming.payouts ? incoming.payouts[userId] || null : null);

      const pendingDelta = mergeAddMaps(inflightBetsRef.current, queuedBetsRef.current);
      const mergedPools = mergeAddMaps(incoming.poolTotals || {}, pendingDelta);

      const merged: SyncedGameState = {
        ...incoming,
        poolTotals: mergedPools,
        myBets: effectiveMyBets,
        myPayout: resolvedMyPayout,
      };
      setState(merged);
      updateMonotonicRemaining(incoming.roundNumber, incoming.phase, incoming.phaseEndsAt);
    },
    [userId, computeEffectiveMyBets, persistLastBetsIfAny, updateMonotonicRemaining]
  );

  const fetchState = useCallback(async () => {
    try {
      const res = await api.getLiveGameState(gameKey);
      if (!mountedRef.current) return;
      applyServerState(res.state, false);
      if (res.user && res.state.phase !== 'spinning' && !flushingRef.current) {
        onUpdateUserRef.current(res.user);
      }
    } catch {
      // retry on next tick/reconnect
    }
  }, [gameKey, applyServerState]);

  useEffect(() => {
    mountedRef.current = true;
    wsClient.connect();
    void fetchState();

    const offSync = wsClient.on('game:sync', (raw) => {
      const payload = raw as SyncedGameState | undefined;
      if (!payload || payload.gameKey !== gameKey) return;
      applyServerState(payload, true);
      const payout = payload.myPayout ?? (payload.payouts ? payload.payouts[userId] || null : null);
      if (
        payload.phase === 'result' &&
        payout &&
        settledRefreshRoundRef.current !== payload.roundNumber
      ) {
        settledRefreshRoundRef.current = payload.roundNumber;
        // 0ms Instant win credit so player sees winning coins added immediately without waiting for HTTP round-trip
        if (
          payout.wonCoins > 0 &&
          optimisticWinCreditedRoundRef.current !== payload.roundNumber &&
          userRef.current
        ) {
          optimisticWinCreditedRoundRef.current = payload.roundNumber;
          const nextUser = {
            ...userRef.current,
            coins: Number(userRef.current.coins || 0) + Number(payout.wonCoins || 0),
          };
          userRef.current = nextUser;
          onUpdateUserRef.current(nextUser);
        }
        void fetchState();
      }
    });

    const offOpen = wsClient.on('ws:open', () => {
      void fetchState();
    });

    // Safety heartbeat sync in case WS drops silently on mobile (skip during spin or active bet flush)
    const pollId = window.setInterval(() => {
      if (phaseRef.current !== 'spinning' && !flushingRef.current) {
        void fetchState();
      }
    }, 5000);

    return () => {
      mountedRef.current = false;
      offSync();
      offOpen();
      window.clearInterval(pollId);
    };
  }, [gameKey, userId, fetchState, applyServerState]);

  // Smooth local countdown strictly monotonic per (roundNumber, phase)
  useEffect(() => {
    if (!state) return;
    const roundNumber = state.roundNumber;
    const phase = state.phase;
    const phaseEndsAt = state.phaseEndsAt;
    const tick = () => {
      updateMonotonicRemaining(roundNumber, phase, phaseEndsAt);
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [state?.phaseEndsAt, state?.phase, state?.roundNumber, updateMonotonicRemaining]);

  const flushBetQueue = useCallback(async () => {
    if (flushingRef.current) return;
    flushingRef.current = true;
    if (mountedRef.current) setBetPending(true);

    try {
      while (mountedRef.current) {
        const batch = queuedBetsRef.current;
        const keys = Object.keys(batch);
        if (keys.length === 0) break;

        const batchRound = lastRoundRef.current;
        const batchMode = queuedModeRef.current;
        queuedBetsRef.current = {};
        inflightBetsRef.current = batch;

        try {
          const res = await api.placeLiveGameBet(gameKey, {
            roomId,
            bets: batch,
            mode: batchMode,
          });
          if (!mountedRef.current) break;
          inflightBetsRef.current = {};
          if (res.state.roundNumber === batchRound) {
            applyServerState(res.state, false);
          } else {
            applyServerState(res.state, false);
          }
          if (res.user) onUpdateUserRef.current(res.user);
        } catch (err) {
          inflightBetsRef.current = {};
          if (!mountedRef.current) break;
          // Roll back failed batch from UI by re-applying confirmed + remaining queued bets
          setState((prev) => {
            if (!prev) return prev;
            const effective = computeEffectiveMyBets();
            const rolledPools = { ...prev.poolTotals };
            for (const [k, v] of Object.entries(batch)) {
              rolledPools[k] = Math.max(0, Number(rolledPools[k] || 0) - Number(v || 0));
            }
            return { ...prev, myBets: effective, poolTotals: rolledPools };
          });
          onToastRef.current(err instanceof Error ? err.message : 'Unable to place bet');
          void fetchState();
          break;
        }
      }
    } finally {
      inflightBetsRef.current = {};
      flushingRef.current = false;
      if (mountedRef.current) setBetPending(false);
    }
  }, [gameKey, roomId, applyServerState, computeEffectiveMyBets, fetchState]);

  const placeBet = useCallback(
    async (bets: Record<string, number>, mode?: 'basic' | 'advanced') => {
      if (phaseRef.current !== 'betting') return false;
      const cleanBatch: Record<string, number> = {};
      let sum = 0;
      for (const [k, v] of Object.entries(bets || {})) {
        const n = Math.trunc(Number(v || 0));
        if (n > 0) {
          cleanBatch[k] = n;
          sum += n;
        }
      }
      if (sum <= 0) return false;

      // 0ms Optimistic UI update: deduct coins immediately & show placed chips without delay!
      if (userRef.current) {
        const nextUser = {
          ...userRef.current,
          coins: Math.max(0, Number(userRef.current.coins || 0) - sum),
        };
        userRef.current = nextUser;
        onUpdateUserRef.current(nextUser);
      }

      queuedBetsRef.current = mergeAddMaps(queuedBetsRef.current, cleanBatch);
      if (mode) queuedModeRef.current = mode;

      const optimisticMyBets = computeEffectiveMyBets();
      persistLastBetsIfAny(optimisticMyBets);

      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          myBets: optimisticMyBets,
          poolTotals: mergeAddMaps(prev.poolTotals || {}, cleanBatch),
        };
      });

      void flushBetQueue();
      return true;
    },
    [computeEffectiveMyBets, persistLastBetsIfAny, flushBetQueue]
  );

  return {
    state,
    remainingSec,
    betPending,
    lastBets,
    placeBet,
    refreshState: fetchState,
  };
}
