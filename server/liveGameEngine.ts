import crypto from 'crypto';
import type Database from 'better-sqlite3';

export type LiveGameKey = 'fruit77' | 'luckyfruit' | 'wheel' | 'delicious' | 'teenpatti';

export type LiveGamePhase = 'betting' | 'spinning' | 'result';

export interface LiveGamePayout {
  betCoins: number;
  wonCoins: number;
  netCoins: number;
}

export interface LiveGameResult {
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

export interface LiveGamePublicSnapshot {
  gameKey: LiveGameKey;
  roundNumber: number;
  phase: LiveGamePhase;
  serverNow: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  remainingSec: number;
  bettingDurationSec: number;
  poolTotals: Record<string, number>;
  history: string[];
  currentResult: LiveGameResult | null;
  myBets: Record<string, number>;
  myPayout: LiveGamePayout | null;
  payouts?: Record<string, LiveGamePayout>;
}

interface InternalTableState {
  gameKey: LiveGameKey;
  roundNumber: number;
  phase: LiveGamePhase;
  phaseStartedAt: number;
  phaseEndsAt: number;
  bettingMs: number;
  spinningMs: number;
  resultMs: number;
  validChoices: string[];
  minChip: number;
  poolTotals: Record<string, number>;
  userBets: Map<string, { bets: Record<string, number>; roomId: string; mode?: 'basic' | 'advanced' }>;
  history: string[];
  currentResult: LiveGameResult | null;
  lastPayouts: Record<string, LiveGamePayout>;
}

export interface LiveGameEngineDeps {
  db: Database.Database;
  broadcastAll: (event: string, payload: Record<string, unknown>) => void;
  broadcastToRoom: (roomId: string, event: string, payload: Record<string, unknown>) => void;
  broadcastGameWinGlobal: (
    roomId: string,
    userId: string,
    gameName: string,
    icon: string,
    wonCoins: number
  ) => void;
  getUserSafe: (uid: string) => Record<string, unknown> | null;
}

const FRUIT77_SLICES: Array<'plum' | 'watermelon' | '77'> = [
  'plum',
  'watermelon',
  'plum',
  '77',
  'watermelon',
  'plum',
  'watermelon',
  'plum',
  'watermelon',
];

const LUCKY_FRUITS_META: Array<{
  id: 'lemon' | 'raspberry' | 'kiwi' | 'plum' | 'strawberry' | 'banana' | 'watermelon' | 'cherry';
  label: string;
  emoji: string;
  multiplier: number;
  weight: number;
}> = [
  { id: 'lemon', label: 'Lemon', emoji: '🍋', multiplier: 5, weight: 18 },
  { id: 'raspberry', label: 'Raspberry', emoji: '🍇', multiplier: 5, weight: 18 },
  { id: 'kiwi', label: 'Kiwi', emoji: '🥝', multiplier: 5, weight: 18 },
  { id: 'plum', label: 'Plum', emoji: '🍑', multiplier: 5, weight: 18 },
  { id: 'banana', label: 'Banana', emoji: '🍌', multiplier: 10, weight: 11 },
  { id: 'strawberry', label: 'Strawberry', emoji: '🍓', multiplier: 15, weight: 8 },
  { id: 'watermelon', label: 'Watermelon', emoji: '🍉', multiplier: 25, weight: 6 },
  { id: 'cherry', label: 'Cherry', emoji: '🍒', multiplier: 40, weight: 3 },
];

const CIRCUS_WEIGHTED: Array<{ id: string; label: string; w: number; basicMult: number; advMult: number }> = [
  { id: 'rabbit', label: 'Rabbit', w: 17, basicMult: 5, advMult: 5 },
  { id: 'monkey', label: 'Monkey', w: 17, basicMult: 5, advMult: 5 },
  { id: 'sheep', label: 'Sheep', w: 17, basicMult: 5, advMult: 5 },
  { id: 'horse', label: 'Horse', w: 17, basicMult: 5, advMult: 5 },
  { id: 'wolf', label: 'Wolf', w: 9, basicMult: 10, advMult: 12 },
  { id: 'bear', label: 'Bear', w: 6.5, basicMult: 15, advMult: 18 },
  { id: 'tiger', label: 'Tiger', w: 4, basicMult: 25, advMult: 30 },
  { id: 'lion', label: 'Lion', w: 2.5, basicMult: 45, advMult: 55 },
  { id: 'salad', label: 'Salad All', w: 6, basicMult: 5, advMult: 5 },
  { id: 'meat', label: 'Meat All', w: 4, basicMult: 10, advMult: 12 },
];
const CIRCUS_HERBS = new Set(['rabbit', 'monkey', 'sheep', 'horse']);
const CIRCUS_MEATS = new Set(['wolf', 'bear', 'tiger', 'lion']);

const DELICIOUS_SALAD_IDS = ['tomato', 'cabbage', 'corn', 'carrot'] as const;
const DELICIOUS_PIZZA_IDS = ['hotdog', 'skewer', 'chicken', 'steak'] as const;

const DELICIOUS_WEIGHTED: Array<{ id: string; label: string; w: number; mult: number }> = [
  { id: 'tomato', label: 'Tomato', w: 16.5, mult: 5 },
  { id: 'cabbage', label: 'Cabbage', w: 16.5, mult: 5 },
  { id: 'corn', label: 'Corn', w: 16.5, mult: 5 },
  { id: 'carrot', label: 'Carrot', w: 16.5, mult: 5 },
  { id: 'hotdog', label: 'Hot Dog', w: 9, mult: 10 },
  { id: 'skewer', label: 'BBQ Skewer', w: 6.5, mult: 15 },
  { id: 'chicken', label: 'Chicken Leg', w: 4, mult: 25 },
  { id: 'steak', label: 'Steak', w: 2.5, mult: 45 },
  { id: 'salad', label: 'Salad All', w: 7, mult: 5 },
  { id: 'pizza', label: 'Pizza All', w: 5, mult: 10 },
];

type Suit = 'S' | 'H' | 'D' | 'C';
type HouseId = 'fish' | 'tiger' | 'crown';

function dealTeenPattiRound() {
  const rankLabels: Record<number, string> = {
    14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: '10', 9: '9', 8: '8', 7: '7', 6: '6', 5: '5', 4: '4', 3: '3', 2: '2',
  };
  const evalHand = (cards: Array<{ rank: number; label: string; suit: Suit }>) => {
    const sorted = [...cards].sort((a, b) => b.rank - a.rank);
    const [r0, r1, r2] = [sorted[0].rank, sorted[1].rank, sorted[2].rank];
    const isFlush = cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;
    const isTrio = r0 === r1 && r1 === r2;
    let isSeq = false;
    let seqHigh = r0;
    if (r0 === r1 + 1 && r1 === r2 + 1) {
      isSeq = true;
      seqHigh = r0;
    } else if (r0 === 14 && r1 === 3 && r2 === 2) {
      isSeq = true;
      seqHigh = 13.5;
    } else if (r0 === 14 && r1 === 13 && r2 === 12) {
      isSeq = true;
      seqHigh = 14;
    }
    let category = 1;
    let handName = 'High Card';
    let tieScore: number[] = [r0, r1, r2];
    if (isTrio) {
      category = 6;
      handName = 'Trail';
      tieScore = [r0];
    } else if (isSeq && isFlush) {
      category = 5;
      handName = 'Pure Seq';
      tieScore = [seqHigh];
    } else if (isSeq) {
      category = 4;
      handName = 'Sequence';
      tieScore = [seqHigh];
    } else if (isFlush) {
      category = 3;
      handName = 'Color';
      tieScore = [r0, r1, r2];
    } else if (r0 === r1 || r1 === r2 || r0 === r2) {
      category = 2;
      handName = 'Pair';
      const pairRank = r0 === r1 ? r0 : r1 === r2 ? r1 : r0;
      const kicker = r0 === r1 ? r2 : r1 === r2 ? r0 : r1;
      tieScore = [pairRank, kicker];
    }
    const suitOrder: Record<Suit, number> = { S: 4, H: 3, D: 2, C: 1 };
    const numericScore =
      category * 10_000_000 +
      (tieScore[0] || 0) * 50_000 +
      (tieScore[1] || 0) * 1_500 +
      (tieScore[2] || 0) * 40 +
      suitOrder[sorted[0].suit];
    return { category, handName, numericScore };
  };

  const suits: Suit[] = ['S', 'H', 'D', 'C'];
  const deck: Array<{ rank: number; label: string; suit: Suit }> = [];
  for (const suit of suits) {
    for (let rank = 2; rank <= 14; rank += 1) {
      deck.push({ rank, label: rankLabels[rank], suit });
    }
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const hands = {
    fish: { cards: deck.slice(0, 3), ...evalHand(deck.slice(0, 3)) },
    tiger: { cards: deck.slice(3, 6), ...evalHand(deck.slice(3, 6)) },
    crown: { cards: deck.slice(6, 9), ...evalHand(deck.slice(6, 9)) },
  };
  let winnerHouse: HouseId = 'fish';
  for (const h of ['fish', 'tiger', 'crown'] as const) {
    if (hands[h].numericScore > hands[winnerHouse].numericScore) {
      winnerHouse = h;
    }
  }
  // Center card (tiger) pays 8x, so balance its win frequency to ~12% while keeping the dealt cards 100% consistent
  if (winnerHouse === 'tiger' && Math.random() > 0.36) {
    const swapTarget: HouseId = Math.random() < 0.5 ? 'fish' : 'crown';
    const tmp = hands.tiger;
    hands.tiger = hands[swapTarget];
    hands[swapTarget] = tmp;
    winnerHouse = swapTarget;
  }
  return { hands, winnerHouse };
}

function emptyPools(choices: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of choices) out[c] = 0;
  return out;
}

export function createLiveGameEngine(deps: LiveGameEngineDeps) {
  const { db, broadcastAll, broadcastToRoom, broadcastGameWinGlobal, getUserSafe } = deps;
  const now = Date.now();

  const tables: Record<LiveGameKey, InternalTableState> = {
    fruit77: {
      gameKey: 'fruit77',
      roundNumber: 2200 + (Math.floor(now / 20_000) % 5000),
      phase: 'betting',
      phaseStartedAt: now,
      phaseEndsAt: now + 13_000,
      bettingMs: 13_000,
      spinningMs: 3_700,
      resultMs: 3_200,
      validChoices: ['watermelon', '77', 'plum'],
      minChip: 50_000,
      poolTotals: emptyPools(['watermelon', '77', 'plum']),
      userBets: new Map(),
      history: ['plum', 'watermelon', 'plum', 'watermelon', '77', 'plum', 'watermelon', 'plum', 'watermelon'],
      currentResult: null,
      lastPayouts: {},
    },
    luckyfruit: {
      gameKey: 'luckyfruit',
      roundNumber: 1400 + (Math.floor(now / 20_000) % 5000),
      phase: 'betting',
      phaseStartedAt: now,
      phaseEndsAt: now + 13_000,
      bettingMs: 13_000,
      spinningMs: 3_400,
      resultMs: 3_300,
      validChoices: ['lemon', 'raspberry', 'kiwi', 'plum', 'banana', 'strawberry', 'watermelon', 'cherry'],
      minChip: 50_000,
      poolTotals: emptyPools(['lemon', 'raspberry', 'kiwi', 'plum', 'banana', 'strawberry', 'watermelon', 'cherry']),
      userBets: new Map(),
      history: ['lemon', 'watermelon', 'kiwi', 'banana', 'plum', 'strawberry', 'raspberry', 'cherry'],
      currentResult: null,
      lastPayouts: {},
    },
    wheel: {
      gameKey: 'wheel',
      roundNumber: 1800 + (Math.floor(now / 20_000) % 5000),
      phase: 'betting',
      phaseStartedAt: now,
      phaseEndsAt: now + 13_000,
      bettingMs: 13_000,
      spinningMs: 3_500,
      resultMs: 3_200,
      validChoices: ['rabbit', 'monkey', 'sheep', 'horse', 'wolf', 'bear', 'tiger', 'lion', 'salad', 'meat'],
      minChip: 50_000,
      poolTotals: emptyPools(['rabbit', 'monkey', 'sheep', 'horse', 'wolf', 'bear', 'tiger', 'lion', 'salad', 'meat']),
      userBets: new Map(),
      history: ['rabbit', 'monkey', 'sheep', 'tiger', 'horse', 'wolf', 'rabbit', 'bear', 'sheep', 'horse'],
      currentResult: null,
      lastPayouts: {},
    },
    delicious: {
      gameKey: 'delicious',
      roundNumber: 2441 + (Math.floor(now / 24_000) % 7500),
      phase: 'betting',
      phaseStartedAt: now,
      phaseEndsAt: now + 17_000,
      bettingMs: 17_000,
      spinningMs: 3_500,
      resultMs: 3_200,
      validChoices: ['hotdog', 'skewer', 'chicken', 'steak', 'carrot', 'corn', 'cabbage', 'tomato'],
      minChip: 10_000,
      poolTotals: emptyPools(['hotdog', 'skewer', 'chicken', 'steak', 'carrot', 'corn', 'cabbage', 'tomato']),
      userBets: new Map(),
      history: ['chicken', 'corn', 'carrot', 'cabbage', 'carrot', 'carrot', 'corn', 'corn'],
      currentResult: null,
      lastPayouts: {},
    },
    teenpatti: {
      gameKey: 'teenpatti',
      roundNumber: 3100 + (Math.floor(now / 19_000) % 5000),
      phase: 'betting',
      phaseStartedAt: now,
      phaseEndsAt: now + 13_000,
      bettingMs: 13_000,
      spinningMs: 1_200,
      resultMs: 3_800,
      validChoices: ['fish', 'tiger', 'crown'],
      minChip: 500_000,
      poolTotals: emptyPools(['fish', 'tiger', 'crown']),
      userBets: new Map(),
      history: ['fish', 'tiger', 'crown', 'tiger', 'fish', 'crown', 'fish', 'tiger'],
      currentResult: null,
      lastPayouts: {},
    },
  };

  function buildSnapshot(table: InternalTableState, forUserId?: string, includeAllPayouts = false): LiveGamePublicSnapshot {
    const serverNow = Date.now();
    const remainingSec = Math.max(0, Math.ceil((table.phaseEndsAt - serverNow) / 1000));
    const entry = forUserId ? table.userBets.get(forUserId) : undefined;
    const snap: LiveGamePublicSnapshot = {
      gameKey: table.gameKey,
      roundNumber: table.roundNumber,
      phase: table.phase,
      serverNow,
      phaseStartedAt: table.phaseStartedAt,
      phaseEndsAt: table.phaseEndsAt,
      remainingSec,
      bettingDurationSec: Math.round(table.bettingMs / 1000),
      poolTotals: { ...table.poolTotals },
      history: [...table.history],
      currentResult: table.currentResult,
      myBets: entry ? { ...entry.bets } : {},
      myPayout: forUserId ? table.lastPayouts[forUserId] || null : null,
    };
    if (includeAllPayouts) {
      snap.payouts = { ...table.lastPayouts };
    }
    return snap;
  }

  function broadcastTable(table: InternalTableState) {
    const payload = buildSnapshot(table, undefined, true);
    broadcastAll('game:sync', payload as unknown as Record<string, unknown>);
  }

  function settleTable(table: InternalTableState) {
    let result: LiveGameResult;
    let gameDisplayName = '';
    let gameHistoryName = '';
    let winIcon = '🎮';

    if (table.gameKey === 'fruit77') {
      gameDisplayName = '77 Lucky';
      gameHistoryName = '77 Fruit Wheel';
      const sliceIndex = Math.floor(Math.random() * FRUIT77_SLICES.length);
      const winnerId = FRUIT77_SLICES[sliceIndex];
      const mult = winnerId === '77' ? 8 : 2;
      let bonusFruits: Array<'watermelon' | 'plum'> = [];
      if (winnerId === '77') {
        const roll = Math.random();
        if (roll < 0.45) bonusFruits = ['watermelon', 'plum'];
        else if (roll < 0.75) bonusFruits = ['watermelon'];
        else bonusFruits = ['plum'];
      }
      winIcon = winnerId === '77' ? '7️⃣' : winnerId === 'watermelon' ? '🍉' : '🫐';
      result = {
        roundNumber: table.roundNumber,
        winnerId,
        winnerLabel: winnerId === '77' ? '77' : winnerId === 'watermelon' ? 'Watermelon' : 'Plum',
        winnerEmoji: winIcon,
        multiplierApplied: mult,
        sliceIndex,
        bonusFruits,
      };
    } else if (table.gameKey === 'luckyfruit') {
      gameDisplayName = 'Fruit Lucky Spin';
      gameHistoryName = 'Fruit Lucky Spin';
      const totalW = LUCKY_FRUITS_META.reduce((a, f) => a + f.weight, 0);
      let r = Math.random() * totalW;
      let picked = LUCKY_FRUITS_META[0];
      for (const f of LUCKY_FRUITS_META) {
        r -= f.weight;
        if (r <= 0) {
          picked = f;
          break;
        }
      }
      winIcon = picked.emoji;
      result = {
        roundNumber: table.roundNumber,
        winnerId: picked.id,
        winnerLabel: picked.label,
        winnerEmoji: picked.emoji,
        multiplierApplied: picked.multiplier,
      };
    } else if (table.gameKey === 'wheel') {
      gameDisplayName = 'Greedy Circus';
      gameHistoryName = 'Greedy Circus';
      winIcon = '🎡';
      const totalW = CIRCUS_WEIGHTED.reduce((a, p) => a + p.w, 0);
      let r = Math.random() * totalW;
      let picked = CIRCUS_WEIGHTED[0];
      for (const p of CIRCUS_WEIGHTED) {
        r -= p.w;
        if (r <= 0) {
          picked = p;
          break;
        }
      }
      result = {
        roundNumber: table.roundNumber,
        winnerId: picked.id,
        winnerLabel: picked.label,
        winnerEmoji: '🎡',
        multiplierApplied: picked.basicMult,
      };
    } else if (table.gameKey === 'delicious') {
      gameDisplayName = 'Delicious';
      gameHistoryName = 'Delicious';
      winIcon = '🍽️';
      const totalW = DELICIOUS_WEIGHTED.reduce((a, p) => a + p.w, 0);
      let r = Math.random() * totalW;
      let picked = DELICIOUS_WEIGHTED[0];
      for (const p of DELICIOUS_WEIGHTED) {
        r -= p.w;
        if (r <= 0) {
          picked = p;
          break;
        }
      }
      result = {
        roundNumber: table.roundNumber,
        winnerId: picked.id,
        winnerLabel: picked.label,
        winnerEmoji: '🍽️',
        multiplierApplied: picked.mult,
      };
    } else {
      gameDisplayName = 'Teen Patti';
      gameHistoryName = 'Teen Patti';
      winIcon = '🃏';
      const dealt = dealTeenPattiRound();
      const label = dealt.winnerHouse === 'fish' ? 'Fish' : dealt.winnerHouse === 'tiger' ? 'Tiger' : 'Crown';
      const tpMult = dealt.winnerHouse === 'tiger' ? 8 : 2.9;
      result = {
        roundNumber: table.roundNumber,
        winnerId: dealt.winnerHouse,
        winnerLabel: label,
        winnerEmoji: '🃏',
        multiplierApplied: tpMult,
        hands: dealt.hands,
      };
    }

    const payouts: Record<string, LiveGamePayout> = {};
    const bigWinEvents: Array<{ roomId: string; uid: string; wonCoins: number; totalBet: number; detailLabel: string }> = [];

    if (table.userBets.size > 0) {
      db.transaction(() => {
        for (const [uid, entry] of table.userBets.entries()) {
          const userBetMap = entry.bets;
          const totalBet = Object.values(userBetMap).reduce((s, v) => s + Number(v || 0), 0);
          if (totalBet <= 0) continue;

          let wonCoins = 0;
          let detailLabel = `${result.winnerLabel} x${result.multiplierApplied}`;

          if (table.gameKey === 'fruit77') {
            const mult = result.winnerId === '77' ? 8 : 2;
            wonCoins = (userBetMap[result.winnerId] || 0) * mult;
            if (result.winnerId === '77' && result.bonusFruits?.length) {
              for (const bf of result.bonusFruits) {
                wonCoins += (userBetMap[bf] || 0) * 2;
              }
              detailLabel = `77 x8 + ${result.bonusFruits.map((f) => `${f.toUpperCase()} x2`).join(' & ')}`;
            }
          } else if (table.gameKey === 'luckyfruit') {
            wonCoins = (userBetMap[result.winnerId] || 0) * result.multiplierApplied;
          } else if (table.gameKey === 'wheel') {
            const isAdv = entry.mode === 'advanced';
            const grpMult = isAdv ? 2.2 : 2;
            if (result.winnerId === 'salad') {
              for (const c of CIRCUS_WEIGHTED) {
                if (CIRCUS_HERBS.has(c.id)) {
                  wonCoins += (userBetMap[c.id] || 0) * (isAdv ? c.advMult : c.basicMult);
                }
              }
              if (userBetMap.salad) wonCoins += Math.floor(userBetMap.salad * grpMult);
              detailLabel = 'SALAD SIDE (ALL 4 WIN)';
            } else if (result.winnerId === 'meat') {
              for (const c of CIRCUS_WEIGHTED) {
                if (CIRCUS_MEATS.has(c.id)) {
                  wonCoins += (userBetMap[c.id] || 0) * (isAdv ? c.advMult : c.basicMult);
                }
              }
              if (userBetMap.meat) wonCoins += Math.floor(userBetMap.meat * grpMult);
              detailLabel = 'MEAT SIDE (ALL 4 WIN)';
            } else {
              const meta = CIRCUS_WEIGHTED.find((c) => c.id === result.winnerId) || CIRCUS_WEIGHTED[0];
              const mult = isAdv ? meta.advMult : meta.basicMult;
              wonCoins = (userBetMap[result.winnerId] || 0) * mult;
              if (CIRCUS_HERBS.has(result.winnerId) && userBetMap.salad) {
                wonCoins += Math.floor(userBetMap.salad * grpMult);
              }
              if (CIRCUS_MEATS.has(result.winnerId) && userBetMap.meat) {
                wonCoins += Math.floor(userBetMap.meat * grpMult);
              }
              detailLabel = `${meta.id.toUpperCase()} x${mult}`;
            }
          } else if (table.gameKey === 'delicious') {
            if (result.winnerId === 'salad') {
              for (const fid of DELICIOUS_SALAD_IDS) {
                const meta = DELICIOUS_WEIGHTED.find((d) => d.id === fid);
                wonCoins += (userBetMap[fid] || 0) * (meta?.mult || 5);
              }
              detailLabel = 'SALAD SIDE (ALL 4 WIN)';
            } else if (result.winnerId === 'pizza') {
              for (const fid of DELICIOUS_PIZZA_IDS) {
                const meta = DELICIOUS_WEIGHTED.find((d) => d.id === fid);
                wonCoins += (userBetMap[fid] || 0) * (meta?.mult || 10);
              }
              detailLabel = 'PIZZA SIDE (ALL 4 WIN)';
            } else {
              wonCoins = (userBetMap[result.winnerId] || 0) * result.multiplierApplied;
            }
          } else {
            const tpMultApplied = result.winnerId === 'tiger' ? 8 : 2.9;
            wonCoins = Math.floor((userBetMap[result.winnerId] || 0) * tpMultApplied);
            const handName = result.hands?.[result.winnerId as HouseId]?.handName || 'Win';
            detailLabel = `${result.winnerLabel} x${tpMultApplied} (${handName})`;
          }

          const netCoins = wonCoins - totalBet;
          if (wonCoins > 0) {
            db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(wonCoins, uid);
          }
          if (entry.roomId) {
            const jarCut = Math.max(10, Math.floor(totalBet * 0.04));
            db.prepare('UPDATE rooms SET coins_jar = coins_jar + ? WHERE id = ?').run(jarCut, entry.roomId);
          }
          db.prepare(
            'INSERT INTO transactions (id, user_id, type, currency, amount, description) VALUES (?, ?, ?, ?, ?, ?)'
          ).run(`tx_${crypto.randomUUID()}`, uid, 'game', 'coins', netCoins, `${gameDisplayName} (${detailLabel})`);
          db.prepare(
            `INSERT INTO game_bet_history (id, user_id, game_name, bet_amount, won_amount, net_amount, result, details)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            `gbh_${crypto.randomUUID()}`,
            uid,
            gameHistoryName,
            totalBet,
            wonCoins,
            netCoins,
            wonCoins > 0 ? 'win' : 'loss',
            detailLabel
          );

          payouts[uid] = { betCoins: totalBet, wonCoins, netCoins };
          if (wonCoins > 0) {
            bigWinEvents.push({ roomId: entry.roomId, uid, wonCoins, totalBet, detailLabel });
          }
        }
      })();
    }

    for (const ev of bigWinEvents) {
      if (ev.roomId && ev.wonCoins >= ev.totalBet * 2) {
        const u = getUserSafe(ev.uid);
        if (u) {
          broadcastToRoom(ev.roomId, 'room:chat', {
            id: `rm_${crypto.randomUUID()}`,
            roomId: ev.roomId,
            userId: ev.uid,
            username: String(u.username || 'Player'),
            avatarUrl: String(u.avatarUrl || ''),
            vipLevel: Number(u.vipLevel || 0),
            svipLevel: Number(u.svipLevel || 0),
            userLevel: Number(u.userLevel || 0),
            message: `won ${ev.wonCoins.toLocaleString()} coins on ${ev.detailLabel} in ${gameDisplayName}!`,
            type: 'system',
            giftIcon: winIcon,
            createdAt: new Date().toISOString(),
          });
        }
      }
      broadcastGameWinGlobal(ev.roomId, ev.uid, gameDisplayName, winIcon, ev.wonCoins);
    }

    table.currentResult = result;
    table.lastPayouts = payouts;
  }

  function advanceIfNeeded(table: InternalTableState) {
    const t = Date.now();
    if (t < table.phaseEndsAt) return;

    if (table.phase === 'betting') {
      settleTable(table);
      table.phase = 'spinning';
      table.phaseStartedAt = t;
      table.phaseEndsAt = t + table.spinningMs;
      broadcastTable(table);
    } else if (table.phase === 'spinning') {
      table.phase = 'result';
      table.phaseStartedAt = t;
      table.phaseEndsAt = t + table.resultMs;
      if (table.currentResult) {
        table.history = [table.currentResult.winnerId, ...table.history.slice(0, 9)];
      }
      broadcastTable(table);
    } else {
      table.roundNumber += 1;
      table.phase = 'betting';
      table.phaseStartedAt = t;
      table.phaseEndsAt = t + table.bettingMs;
      table.poolTotals = emptyPools(table.validChoices);
      table.userBets.clear();
      table.currentResult = null;
      table.lastPayouts = {};
      broadcastTable(table);
    }
  }

  const tickTimer = setInterval(() => {
    for (const key of Object.keys(tables) as LiveGameKey[]) {
      advanceIfNeeded(tables[key]);
    }
  }, 250);
  if (typeof tickTimer.unref === 'function') tickTimer.unref();

  function getState(gameKey: LiveGameKey, uid: string): LiveGamePublicSnapshot {
    const table = tables[gameKey];
    advanceIfNeeded(table);
    return buildSnapshot(table, uid, false);
  }

  function placeBet(params: {
    gameKey: LiveGameKey;
    uid: string;
    roomId: string;
    bets: Record<string, number>;
    mode?: 'basic' | 'advanced';
  }): { ok: true; state: LiveGamePublicSnapshot; user: Record<string, unknown> | null } | { error: string } {
    const table = tables[params.gameKey];
    advanceIfNeeded(table);

    if (table.phase !== 'betting' || table.phaseEndsAt - Date.now() < 250) {
      return { error: 'Betting is closed for this round. Wait for the next round!' };
    }

    const validSet = new Set(table.validChoices);
    const cleanAdditions: Record<string, number> = {};
    let addTotal = 0;
    for (const [rawKey, rawVal] of Object.entries(params.bets || {})) {
      if (!validSet.has(rawKey)) continue;
      const val = Math.trunc(Number(rawVal || 0));
      if (!Number.isFinite(val) || val <= 0) continue;
      cleanAdditions[rawKey] = (cleanAdditions[rawKey] || 0) + val;
      addTotal += val;
    }

    if (addTotal < table.minChip) {
      return { error: `Minimum bet chip is ${table.minChip.toLocaleString()} coins.` };
    }

    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT coins FROM users WHERE id = ?').get(params.uid) as { coins: number } | undefined;
      if (!fresh || Number(fresh.coins || 0) < addTotal) {
        return { error: 'Insufficient coins balance for this bet!' };
      }
      db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(addTotal, params.uid);
      return { ok: true as const };
    })();

    if ('error' in tx) {
      return { error: tx.error };
    }

    const existing = table.userBets.get(params.uid) || {
      bets: {},
      roomId: params.roomId,
      mode: params.mode,
    };
    if (params.roomId) existing.roomId = params.roomId;
    if (params.mode) existing.mode = params.mode;
    for (const [k, v] of Object.entries(cleanAdditions)) {
      existing.bets[k] = (existing.bets[k] || 0) + v;
      table.poolTotals[k] = (table.poolTotals[k] || 0) + v;
    }
    table.userBets.set(params.uid, existing);

    broadcastTable(table);
    return {
      ok: true,
      state: buildSnapshot(table, params.uid, false),
      user: getUserSafe(params.uid),
    };
  }

  return {
    getState,
    placeBet,
    isValidGameKey: (k: string): k is LiveGameKey => k in tables,
  };
}
