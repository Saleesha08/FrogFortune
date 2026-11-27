import { describe, expect, it } from 'vitest';
import { cardAgreesWithResult, evaluateGrid, winningCells } from './gameLogic';
import { DEMO_OUTCOMES, drawDemoCard, layoutCard, maxWinMultiplier, theoreticalRtp } from './demoResultProvider';
import type { Grid, RoundResult } from './gameTypes';

const G = 'greenFrog' as const;
const P = 'pinkLily' as const;
const D = 'dragonfly' as const;
const C = 'chest' as const;
const W = 'rainbowLily' as const;
const F = 'goldenFrog' as const;

/** Deterministic random numbers for repeatable tests. */
function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

describe('evaluateGrid', () => {
  it('pays three of a kind', () => {
    const grid: Grid = [P, G, P, D, C, P, F, G, D];
    const { wins, lineTotal, bonusTriggered } = evaluateGrid(grid, 2);
    expect(wins.map((w) => w.symbol)).toEqual(['pinkLily']);
    expect(wins[0].cells).toEqual([0, 2, 5]);
    expect(lineTotal).toBe(10);
    expect(bonusTriggered).toBe(false);
  });

  it('pays nothing for pairs', () => {
    const grid: Grid = [G, G, P, P, D, D, C, C, F];
    expect(evaluateGrid(grid, 1).wins).toEqual([]);
  });

  it('lets one wild complete two symbols, and both pay', () => {
    const grid: Grid = [G, G, P, P, W, D, C, F, F];
    const { wins, lineTotal } = evaluateGrid(grid, 1);
    expect(wins.map((w) => w.symbol).sort()).toEqual(['greenFrog', 'pinkLily']);
    expect(wins.every((w) => w.cells.includes(4))).toBe(true);
    expect(lineTotal).toBe(7);
  });

  it('never counts the wild as a Golden Frog', () => {
    const grid: Grid = [F, F, W, G, P, D, C, G, P];
    expect(evaluateGrid(grid, 1).bonusTriggered).toBe(false);
  });

  it('triggers the bonus on three Golden Frogs', () => {
    const grid: Grid = [F, G, F, P, F, D, C, G, P];
    const evaluation = evaluateGrid(grid, 1);
    expect(evaluation.bonusTriggered).toBe(true);
    expect([...winningCells(evaluation)].sort()).toEqual([0, 2, 4]);
  });
});

describe('demo result provider', () => {
  it('returns 96% to the player', () => {
    expect(theoreticalRtp()).toBeCloseTo(0.96, 6);
  });

  it('tops out at 100× the bet', () => {
    expect(maxWinMultiplier()).toBe(100);
  });

  it('lays out a card that reads as exactly its outcome, every time', () => {
    const random = seeded(42);
    for (const outcome of DEMO_OUTCOMES) {
      for (let i = 0; i < 300; i++) {
        const evaluation = evaluateGrid(layoutCard(outcome, random), 1);
        expect(evaluation.wins.map((w) => w.symbol).sort()).toEqual([...outcome.wins].sort());
        expect(evaluation.bonusTriggered).toBe(outcome.bonus);
      }
    }
  });

  it('puts wilds only on winning cards', () => {
    const random = seeded(7);
    for (let i = 0; i < 300; i++) expect(layoutCard(DEMO_OUTCOMES[0], random)).not.toContain(W);
  });

  it('draws cards whose total matches what the card shows', () => {
    const random = seeded(99);
    for (let i = 0; i < 2000; i++) {
      const card = drawDemoCard(5, random);
      const result: RoundResult = { roundId: 'x', bet: 5, currency: 'ZAR', balanceAfterBet: 0, proof: null, ...card };
      expect(cardAgreesWithResult(result)).toBe(true);
      if (card.bonus) expect(card.bonus.decoys).not.toContain(card.bonus.prize);
    }
  });

  it('pays close to 96% over many cards', () => {
    const random = seeded(2024);
    let staked = 0;
    let paid = 0;
    for (let i = 0; i < 200_000; i++) {
      const card = drawDemoCard(1, random);
      staked += 1;
      paid += card.totalWin;
    }
    expect(paid / staked).toBeGreaterThan(0.92);
    expect(paid / staked).toBeLessThan(1.0);
  });
});
