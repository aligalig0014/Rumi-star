import crypto from 'node:crypto';
import { db } from './db.ts';
import type { RoomGameParticipantResult, RoomGameState } from '../types.ts';

interface GameOptionSpec {
  id: string;
  label: string;
  multiplier: number;
  weight: number;
}

const GAME_OPTIONS: Record<'wheel' | 'crash' | 'slots', GameOptionSpec[]> = {
  wheel: [
    { id: 'rabbit', label: '🐰 Rabbit', multiplier: 5, weight: 46 },
    { id: 'wolf', label: '🐺 Wolf', multiplier: 10, weight: 28 },
    { id: 'tiger', label: '🐯 Tiger', multiplier: 25, weight: 18 },
    { id: 'lion', label: '🦁 Lion', multiplier: 45, weight: 8 },
  ],
  crash: [
    { id: '1.5x', label: '🚀 1.5x', multiplier: 1.5, weight: 46 },
    { id: '2x', label: '🚀 2.0x', multiplier: 2, weight: 28 },
    { id: '3x', label: '🚀 3.0x', multiplier: 3, weight: 18 },
    { id: '5x', label: '🔥 5.0x', multiplier: 5, weight: 8 },
  ],
  slots: [
    { id: 'cherry', label: '🍒 Pair', multiplier: 2, weight: 46 },
    { id: 'diamond', label: '💎 Gem', multiplier: 5, weight: 28 },
    { id: 'crown', label: '👑 Crown', multiplier: 8, weight: 18 },
    { id: '777', label: '7️⃣ 777', multiplier: 12, weight: 8 },
  ],
};

interface ActiveBetRecord {
  userId: string;
  uniqueUid: string;
  username: string;
  avatarUrl: string;
  svipLevel: number;
  equippedFrame: string;
  frameEquipped: boolean;
  choice: string;
  betCoins: number;
}

interface InternalRoomLoop {
  roomId: string;
  roundNumber: number;
  gameType: 'wheel' | 'crash' | 'slots';
  roundSeconds: number;
  phase: 'betting' | 'result';
  phaseEndsAt: number;
  bets: ActiveBetRecord[];
  winnerLabel: string;
  winnerMultiplier: number;
  lastResults: RoomGameParticipantResult[];
}

export class RoomGameEngine {
  private loops = new Map<string, InternalRoomLoop>();
  private readonly resultDisplayMs = 3000;
  private readonly broadcastState: (roomId: string, state: RoomGameState) => void;
  private readonly onWalletUpdated: (userId: string) => void;

  constructor(
    broadcastState: (roomId: string, state: RoomGameState) => void,
    onWalletUpdated: (userId: string) => void
  ) {
    this.broadcastState = broadcastState;
    this.onWalletUpdated = onWalletUpdated;
  }

  private readRoomConfig(roomId: string): {
    enabled: boolean;
    gameType: 'wheel' | 'crash' | 'slots';
    roundSeconds: number;
  } | null {
    const row = db
      .prepare('SELECT game_enabled, game_type, game_round_seconds, is_active FROM rooms WHERE id = ?')
      .get(roomId) as
      | { game_enabled?: number; game_type?: string; game_round_seconds?: number; is_active?: number }
      | undefined;

    if (!row || row.is_active === 0) return null;

    const rawType = String(row.game_type || 'wheel');
    const gameType: 'wheel' | 'crash' | 'slots' =
      rawType === 'crash' || rawType === 'slots' || rawType === 'wheel' ? rawType : 'wheel';

    const roundSeconds = Math.max(5, Math.min(30, Number(row.game_round_seconds || 13)));
    return {
      enabled: row.game_enabled !== 0,
      gameType,
      roundSeconds,
    };
  }

  private toPublicState(loop: InternalRoomLoop): RoomGameState {
    const secondsLeft =
      loop.phase === 'betting'
        ? Math.max(0, Math.ceil((loop.phaseEndsAt - Date.now()) / 1000))
        : 0;

    return {
      roomId: loop.roomId,
      roundNumber: loop.roundNumber,
      gameType: loop.gameType,
      roundSeconds: loop.roundSeconds,
      phase: loop.phase,
      secondsLeft,
      phaseEndsAtMs: loop.phaseEndsAt,
      resultDisplayMs: this.resultDisplayMs,
      totalPoolCoins: loop.bets.reduce((sum, b) => sum + b.betCoins, 0),
      winnerLabel: loop.winnerLabel,
      winnerMultiplier: loop.winnerMultiplier,
      activeBets: loop.bets.map((b) => ({
        userId: b.userId,
        uniqueUid: b.uniqueUid,
        username: b.username,
        avatarUrl: b.avatarUrl,
        choice: b.choice,
        betCoins: b.betCoins,
      })),
      lastResults: loop.lastResults,
    };
  }

  ensureRoomState(roomId: string): RoomGameState | null {
    const cfg = this.readRoomConfig(roomId);
    if (!cfg || !cfg.enabled) {
      this.loops.delete(roomId);
      return null;
    }

    const now = Date.now();
    let loop = this.loops.get(roomId);
    if (!loop) {
      loop = {
        roomId,
        roundNumber: 1,
        gameType: cfg.gameType,
        roundSeconds: cfg.roundSeconds,
        phase: 'betting',
        phaseEndsAt: now + cfg.roundSeconds * 1000,
        bets: [],
        winnerLabel: '',
        winnerMultiplier: 0,
        lastResults: [],
      };
      this.loops.set(roomId, loop);
    } else if (now >= loop.phaseEndsAt) {
      if (loop.phase === 'betting') {
        this.settleRound(loop);
      } else {
        loop.roundNumber += 1;
        loop.gameType = cfg.gameType;
        loop.roundSeconds = cfg.roundSeconds;
        loop.phase = 'betting';
        loop.phaseEndsAt = now + cfg.roundSeconds * 1000;
        loop.bets = [];
        loop.winnerLabel = '';
        loop.winnerMultiplier = 0;
        loop.lastResults = [];
      }
    }

    return this.toPublicState(loop);
  }

  syncRoomSettings(roomId: string): RoomGameState | null {
    const cfg = this.readRoomConfig(roomId);
    if (!cfg || !cfg.enabled) {
      this.loops.delete(roomId);
      return null;
    }

    const existing = this.loops.get(roomId);
    if (!existing) {
      const state = this.ensureRoomState(roomId);
      if (state) this.broadcastState(roomId, state);
      return state;
    }

    existing.gameType = cfg.gameType;
    existing.roundSeconds = cfg.roundSeconds;
    if (existing.phase === 'betting') {
      existing.phaseEndsAt = Math.min(existing.phaseEndsAt, Date.now() + cfg.roundSeconds * 1000);
    }

    const state = this.toPublicState(existing);
    this.broadcastState(roomId, state);
    return state;
  }

  private pickWinner(gameType: 'wheel' | 'crash' | 'slots'): GameOptionSpec {
    const options = GAME_OPTIONS[gameType];
    const totalWeight = options.reduce((sum, o) => sum + o.weight, 0);
    let roll = Math.random() * totalWeight;
    for (const opt of options) {
      roll -= opt.weight;
      if (roll <= 0) return opt;
    }
    return options[0];
  }

  private settleRound(loop: InternalRoomLoop) {
    const winner = this.pickWinner(loop.gameType);
    const optionsMap = new Map(GAME_OPTIONS[loop.gameType].map((o) => [o.id, o]));

    // Group per user across bets or keep per-user summary
    const byUser = new Map<
      string,
      {
        meta: ActiveBetRecord;
        totalBet: number;
        totalWon: number;
        choices: Set<string>;
      }
    >();

    for (const bet of loop.bets) {
      const wonCoins = bet.choice === winner.id ? Math.floor(bet.betCoins * winner.multiplier) : 0;
      const prev = byUser.get(bet.userId);
      const labelChoice = optionsMap.get(bet.choice)?.label || bet.choice;
      if (prev) {
        prev.totalBet += bet.betCoins;
        prev.totalWon += wonCoins;
        prev.choices.add(labelChoice);
      } else {
        byUser.set(bet.userId, {
          meta: bet,
          totalBet: bet.betCoins,
          totalWon: wonCoins,
          choices: new Set([labelChoice]),
        });
      }
    }

    const results: RoomGameParticipantResult[] = [];
    const winnersToCredit: Array<{ userId: string; wonCoins: number }> = [];

    for (const [userId, entry] of byUser.entries()) {
      const netCoins = entry.totalWon - entry.totalBet;
      const status: 'win' | 'lose' = entry.totalWon > 0 ? 'win' : 'lose';
      if (entry.totalWon > 0) {
        winnersToCredit.push({ userId, wonCoins: entry.totalWon });
      }
      results.push({
        userId,
        uniqueUid: entry.meta.uniqueUid,
        username: entry.meta.username,
        avatarUrl: entry.meta.avatarUrl,
        svipLevel: entry.meta.svipLevel,
        equippedFrame: entry.meta.equippedFrame,
        frameEquipped: entry.meta.frameEquipped,
        choice: Array.from(entry.choices).join(', '),
        betCoins: entry.totalBet,
        wonCoins: entry.totalWon,
        netCoins,
        status,
      });
    }

    if (winnersToCredit.length > 0 || results.length > 0) {
      const creditStmt = db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?');
      const txStmt = db.prepare(
        `INSERT INTO transactions (id, user_id, type, currency, amount, description)
         VALUES (?, ?, 'game_win', 'coins', ?, ?)`
      );
      const historyStmt = db.prepare(
        `INSERT INTO game_bet_history (id, user_id, game_name, bet_amount, won_amount, net_amount, result, details)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const gameLabel =
        loop.gameType === 'crash'
          ? 'Room Crash'
          : loop.gameType === 'slots'
          ? 'Room Slots'
          : 'Room Circus';

      db.transaction(() => {
        for (const w of winnersToCredit) {
          creditStmt.run(w.wonCoins, w.userId);
          txStmt.run(
            `tx_${crypto.randomUUID()}`,
            w.userId,
            w.wonCoins,
            `Room game #${loop.roundNumber} win (${winner.label})`
          );
        }
        for (const r of results) {
          historyStmt.run(
            `gbh_${crypto.randomUUID()}`,
            r.userId,
            gameLabel,
            r.betCoins,
            r.wonCoins,
            r.netCoins,
            r.status === 'win' ? 'win' : 'loss',
            `Round #${loop.roundNumber} • ${r.choice} (Winner: ${winner.label})`
          );
        }
      })();

      for (const w of winnersToCredit) {
        this.onWalletUpdated(w.userId);
      }
    }

    results.sort((a, b) => b.netCoins - a.netCoins);

    loop.phase = 'result';
    loop.phaseEndsAt = Date.now() + this.resultDisplayMs;
    loop.winnerLabel = winner.label;
    loop.winnerMultiplier = winner.multiplier;
    loop.lastResults = results;
    this.broadcastState(loop.roomId, this.toPublicState(loop));
  }

  tickActiveRooms(activeRoomIds: string[]) {
    const now = Date.now();
    const activeSet = new Set(activeRoomIds);

    for (const roomId of activeSet) {
      const loop = this.loops.get(roomId);
      if (!loop) {
        const created = this.ensureRoomState(roomId);
        if (created) this.broadcastState(roomId, created);
        continue;
      }

      if (loop.phase === 'betting') {
        if (now >= loop.phaseEndsAt) {
          this.settleRound(loop);
        } else {
          this.broadcastState(roomId, this.toPublicState(loop));
        }
      } else if (loop.phase === 'result' && now >= loop.phaseEndsAt) {
        const cfg = this.readRoomConfig(roomId);
        if (!cfg || !cfg.enabled) {
          this.loops.delete(roomId);
          continue;
        }
        loop.roundNumber += 1;
        loop.gameType = cfg.gameType;
        loop.roundSeconds = cfg.roundSeconds;
        loop.phase = 'betting';
        loop.phaseEndsAt = now + cfg.roundSeconds * 1000;
        loop.bets = [];
        loop.winnerLabel = '';
        loop.winnerMultiplier = 0;
        loop.lastResults = [];
        this.broadcastState(roomId, this.toPublicState(loop));
      }
    }
  }

  placeBet(
    roomId: string,
    user: {
      id: string;
      uniqueUid: string;
      username: string;
      avatarUrl: string;
      svipLevel: number;
      equippedFrame?: string;
      frameEquipped?: boolean;
    },
    amount: number,
    choice: string
  ): { state: RoomGameState } | { error: string } {
    const cleanAmount = Math.trunc(Number(amount || 0));
    if (!Number.isFinite(cleanAmount) || cleanAmount < 50_000 || cleanAmount > 10_000_000) {
      return { error: 'Bet must be between 50,000 and 10,000,000 Coins' };
    }

    const ensured = this.ensureRoomState(roomId);
    const loop = this.loops.get(roomId);
    if (!ensured || !loop) {
      return { error: 'Room game is currently disabled' };
    }

    if (loop.phase !== 'betting') {
      return { error: 'Round ended — wait 3s for next round' };
    }

    const validChoices = GAME_OPTIONS[loop.gameType];
    if (!validChoices.some((o) => o.id === choice)) {
      return { error: 'Invalid bet selection for current game' };
    }

    const txRes = db.transaction(() => {
      const upd = db
        .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?')
        .run(cleanAmount, user.id, cleanAmount);
      if (!upd || upd.changes === 0) {
        return { error: 'Insufficient coin balance' };
      }
      db.prepare(
        `INSERT INTO transactions (id, user_id, type, currency, amount, description)
         VALUES (?, ?, 'game_bet', 'coins', ?, ?)`
      ).run(
        `tx_${crypto.randomUUID()}`,
        user.id,
        -cleanAmount,
        `Room game #${loop.roundNumber} bet on ${choice}`
      );
      return { ok: true };
    })();

    if ('error' in txRes) {
      return { error: txRes.error };
    }

    loop.bets.push({
      userId: user.id,
      uniqueUid: user.uniqueUid,
      username: user.username,
      avatarUrl: user.avatarUrl,
      svipLevel: user.svipLevel,
      equippedFrame: user.equippedFrame || '',
      frameEquipped: Boolean(user.frameEquipped),
      choice,
      betCoins: cleanAmount,
    });

    const state = this.toPublicState(loop);
    this.broadcastState(roomId, state);
    return { state };
  }
}
