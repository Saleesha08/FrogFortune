import { describe, expect, it } from 'vitest';
import type { RoundResult } from '../game/gameTypes';
import { canStart, gameReducer, initialStore, type GameStore } from './useGameState';

const session = { balance: 100, currency: 'ZAR', rtp: 0.96, maxWinMultiplier: 100, betLevels: [0.5, 1, 2, 5, 10, 20, 50, 100] };

function round(overrides: Partial<RoundResult> = {}): RoundResult {
  return {
    roundId: 'r1',
    bet: 2,
    currency: 'ZAR',
    grid: ['pinkLily', 'greenFrog', 'pinkLily', 'dragonfly', 'chest', 'pinkLily', 'goldenFrog', 'greenFrog', 'dragonfly'],
    wins: [],
    bonus: null,
    totalWin: 10,
    balanceAfterBet: 98,
    proof: null,
    ...overrides,
  };
}

function ready(): GameStore {
  return gameReducer(initialStore, { type: 'SESSION_LOADED', session });
}

function playing(r = round()): GameStore {
  let s = gameReducer(ready(), { type: 'START_REQUESTED' });
  s = gameReducer(s, { type: 'START_SUCCEEDED', round: r });
  return s;
}

function revealAllPads(s: GameStore): GameStore {
  for (let i = 0; i < 9; i++) s = gameReducer(s, { type: 'PAD_REVEALED', index: i });
  return s;
}

describe('game state machine', () => {
  it('goes IDLE → READY when the session loads', () => {
    expect(initialStore.state).toBe('IDLE');
    expect(ready().state).toBe('READY');
  });

  it('takes the bet when a card is bought', () => {
    const s = playing();
    expect(s.state).toBe('PLAYING');
    expect(s.balance).toBe(98);
  });

  it('refuses a second purchase while one is pending', () => {
    const s = gameReducer(ready(), { type: 'START_REQUESTED' });
    expect(canStart(s)).toBe(false);
    expect(gameReducer(s, { type: 'START_REQUESTED' })).toBe(s);
  });

  it('locks the bet during a round', () => {
    const s = playing();
    expect(gameReducer(s, { type: 'SET_BET', bet: 50 }).bet).toBe(2);
  });

  it('reveals each pad only once, then moves to REVEALING', () => {
    let s = playing();
    s = gameReducer(s, { type: 'PAD_REVEALED', index: 3 });
    expect(gameReducer(s, { type: 'PAD_REVEALED', index: 3 })).toBe(s);
    s = revealAllPads(s);
    expect(s.state).toBe('REVEALING');
  });

  it('goes to RESULT, then GAME_OVER with the settled balance', () => {
    let s = revealAllPads(playing());
    s = gameReducer(s, { type: 'REVEAL_FINISHED' });
    expect(s.state).toBe('RESULT');
    s = gameReducer(s, { type: 'SETTLE_REQUESTED' });
    s = gameReducer(s, { type: 'SETTLED', settlement: { roundId: 'r1', totalWin: 10, balance: 108 } });
    expect(s.state).toBe('GAME_OVER');
    expect(s.balance).toBe(108);
    expect(canStart(s)).toBe(true);
  });

  it('keeps a finished card’s proof for the Provably fair tab, and only once the card is finished', () => {
    const proof = { serverSeedHash: 'abc', clientSeed: 'client', nonce: 1, serverSeed: 'seed', announcedHash: 'abc' };
    let s = revealAllPads(playing(round({ proof })));
    expect(s.history).toEqual([]);
    s = gameReducer(s, { type: 'REVEAL_FINISHED' });
    s = gameReducer(s, { type: 'SETTLE_REQUESTED' });
    s = gameReducer(s, { type: 'SETTLED', settlement: { roundId: 'r1', totalWin: 10, balance: 108 } });
    expect(s.history).toHaveLength(1);
    expect(s.history[0]).toMatchObject({ roundId: 'r1', bet: 2, totalWin: 10, proof });
  });

  it('keeps no history for demo cards, which have no proof', () => {
    let s = gameReducer(revealAllPads(playing()), { type: 'REVEAL_FINISHED' });
    s = gameReducer(s, { type: 'SETTLE_REQUESTED' });
    s = gameReducer(s, { type: 'SETTLED', settlement: { roundId: 'r1', totalWin: 10, balance: 108 } });
    expect(s.history).toEqual([]);
  });

  it('runs the bonus before the result when the card has one', () => {
    let s = revealAllPads(playing(round({ bonus: { multiplier: 20, prize: 40, decoys: [20, 80] } })));
    s = gameReducer(s, { type: 'REVEAL_FINISHED' });
    expect(s.state).toBe('BONUS');
    expect(gameReducer(s, { type: 'SETTLE_REQUESTED' }).pending).toBeNull();
    s = gameReducer(s, { type: 'BONUS_FINISHED' });
    expect(s.state).toBe('RESULT');
  });

  it('does not let Reveal All skip the reveal step', () => {
    let s = gameReducer(playing(), { type: 'REVEAL_ALL' });
    expect(s.state).toBe('REVEALING');
    expect(gameReducer(s, { type: 'REVEAL_FINISHED' }).state).toBe('REVEALING');
    s = revealAllPads(s);
    expect(gameReducer(s, { type: 'REVEAL_FINISHED' }).state).toBe('RESULT');
  });

  it("can't start with too little balance", () => {
    const s = gameReducer(initialStore, { type: 'SESSION_LOADED', session: { ...session, balance: 1 } });
    expect(canStart(s)).toBe(false);
  });
});
