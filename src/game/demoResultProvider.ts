/**
 * DEMO ONLY. Stands in for the server while there is no backend: it draws a prize and builds a
 * card that shows exactly that prize, the way the Game Engine API does for its scratch games.
 * It is never used in api mode, and nothing here may decide a real-money result.
 */
import { GRID_SIZE, SYMBOL_IDS } from './gameConfig';
import { evaluateGrid, roundMoney } from './gameLogic';
import type { BonusResult, Grid, SymbolId, WinLine } from './gameTypes';
import { PAYTABLE, type Paytable } from './paytable';

export type RandomSource = () => number;

/** Uniform in [0, 1) from the browser's CSPRNG. Demo play only. */
export const cryptoRandom: RandomSource = () => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
};

export interface DemoOutcome {
  /** Short name, for forcing a result in demos (?outcome=bonus). */
  name: string;
  /** Regular symbols that pay on the card. */
  wins: SymbolId[];
  bonus: boolean;
  weight: number;
}

/** Weighted prize table. Returns 96.00% of stakes (see theoreticalRtp). */
export const DEMO_OUTCOMES: DemoOutcome[] = [
  { name: 'lose', wins: [], bonus: false, weight: 738_400 },
  { name: 'greenFrog', wins: ['greenFrog'], bonus: false, weight: 177_500 },
  { name: 'pinkLily', wins: ['pinkLily'], bonus: false, weight: 60_000 },
  { name: 'double', wins: ['greenFrog', 'pinkLily'], bonus: false, weight: 10_000 },
  { name: 'dragonfly', wins: ['dragonfly'], bonus: false, weight: 10_000 },
  { name: 'chest', wins: ['chest'], bonus: false, weight: 1_600 },
  { name: 'bonus', wins: [], bonus: true, weight: 2_500 },
];

/** Chance of each Royal Pond prize, matched by position to PAYTABLE.bonus.prizes. */
export const DEMO_BONUS_WEIGHTS = [50, 30, 15, 5];

function pickWeighted<T>(items: readonly T[], weightOf: (item: T) => number, random: RandomSource): T {
  const total = items.reduce((sum, item) => sum + weightOf(item), 0);
  let roll = random() * total;
  for (const item of items) {
    roll -= weightOf(item);
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

function outcomeMultiplier(outcome: DemoOutcome, paytable: Paytable): number {
  return outcome.wins.reduce((sum, s) => sum + paytable.regular[s]!, 0);
}

export function averageBonusMultiplier(paytable: Paytable = PAYTABLE, weights = DEMO_BONUS_WEIGHTS): number {
  const total = weights.reduce((a, b) => a + b, 0);
  return paytable.bonus.prizes.reduce((sum, prize, i) => sum + prize * weights[i], 0) / total;
}

/** Average share of every stake paid back by the demo table. */
export function theoreticalRtp(outcomes = DEMO_OUTCOMES, paytable: Paytable = PAYTABLE): number {
  const total = outcomes.reduce((sum, o) => sum + o.weight, 0);
  const bonusAverage = averageBonusMultiplier(paytable);
  const paid = outcomes.reduce(
    (sum, o) => sum + o.weight * (outcomeMultiplier(o, paytable) + (o.bonus ? bonusAverage : 0)),
    0,
  );
  return paid / total;
}

export function maxWinMultiplier(outcomes = DEMO_OUTCOMES, paytable: Paytable = PAYTABLE): number {
  const topBonus = Math.max(...paytable.bonus.prizes);
  return Math.max(...outcomes.map((o) => outcomeMultiplier(o, paytable) + (o.bonus ? topBonus : 0)));
}

function shuffle<T>(items: T[], random: RandomSource): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** One attempt at laying out a card for the outcome. Checked by the caller. */
function tryLayout(outcome: DemoOutcome, paytable: Paytable, random: RandomSource): SymbolId[] | null {
  const need = paytable.matchCount;
  const wild = paytable.wild.symbol;
  const bonusSymbol = paytable.bonus.symbol;
  const winners = new Set(outcome.wins);
  const counts = new Map<SymbolId, number>(SYMBOL_IDS.map((s) => [s, 0]));

  // Wilds only appear on winning cards: on a losing card a wild would complete something.
  const wilds = winners.size === 0 ? 0 : pickWeighted([0, 1, 2], (n) => [5, 4, 1][n], random);
  counts.set(wild, wilds);
  for (const s of winners) counts.set(s, Math.max(1, need - wilds));
  if (outcome.bonus) counts.set(bonusSymbol, paytable.bonus.triggerCount);

  const used = () => [...counts.values()].reduce((a, b) => a + b, 0);
  if (used() > GRID_SIZE) return null;

  const canAdd = (s: SymbolId): boolean => {
    const n = counts.get(s)!;
    if (s === wild) return false;
    // Up to two Golden Frogs as a near miss; a bonus card already holds its three.
    if (s === bonusSymbol) return n + 1 < paytable.bonus.triggerCount;
    if (winners.has(s)) return n < need + 1;
    // Any other regular symbol must stay short of a win, wilds included.
    return n + 1 + wilds < need;
  };

  while (used() < GRID_SIZE) {
    const options = SYMBOL_IDS.filter(canAdd);
    if (options.length === 0) return null;
    // Favour the symbols that are not winning, so a card doesn't give itself away at a glance.
    const pick = pickWeighted(options, (s) => (winners.has(s) ? 1 : 3), random);
    counts.set(pick, counts.get(pick)! + 1);
  }

  const cells: SymbolId[] = [];
  counts.forEach((n, s) => {
    for (let i = 0; i < n; i++) cells.push(s);
  });
  return shuffle(cells, random);
}

function sameWins(wins: WinLine[], expected: SymbolId[]): boolean {
  const got = wins.map((w) => w.symbol).sort();
  const want = [...expected].sort();
  return got.length === want.length && got.every((s, i) => s === want[i]);
}

/** Builds a card that reads as exactly this outcome. */
export function layoutCard(outcome: DemoOutcome, random: RandomSource, paytable: Paytable = PAYTABLE): Grid {
  for (let attempt = 0; attempt < 500; attempt++) {
    const grid = tryLayout(outcome, paytable, random);
    if (!grid) continue;
    const evaluation = evaluateGrid(grid, 1, paytable);
    if (sameWins(evaluation.wins, outcome.wins) && evaluation.bonusTriggered === outcome.bonus) return grid;
  }
  throw new Error(`No card layout found for ${JSON.stringify(outcome)}.`);
}

export interface DemoCard {
  grid: Grid;
  wins: WinLine[];
  bonus: BonusResult | null;
  totalWin: number;
}

/** Draws a prize and lays out its card. `forced` picks the outcome by name instead (demo showcase only). */
export function drawDemoCard(bet: number, random: RandomSource = cryptoRandom, paytable: Paytable = PAYTABLE, forced?: string | null): DemoCard {
  const outcome = DEMO_OUTCOMES.find((o) => o.name === forced) ?? pickWeighted(DEMO_OUTCOMES, (o) => o.weight, random);
  const grid = layoutCard(outcome, random, paytable);
  const { wins, lineTotal } = evaluateGrid(grid, bet, paytable);

  let bonus: BonusResult | null = null;
  if (outcome.bonus) {
    const prizes = paytable.bonus.prizes;
    const multiplier = pickWeighted(prizes, (p) => DEMO_BONUS_WEIGHTS[prizes.indexOf(p)], random);
    const others = shuffle(prizes.filter((p) => p !== multiplier), random);
    bonus = {
      multiplier,
      prize: roundMoney(multiplier * bet),
      decoys: [roundMoney(others[0] * bet), roundMoney(others[1] * bet)],
    };
  }

  return { grid, wins, bonus, totalWin: roundMoney(lineTotal + (bonus?.prize ?? 0)) };
}
