import { GRID_SIZE } from './gameConfig';
import type { Grid, RoundResult, SymbolId, WinLine } from './gameTypes';
import { PAYTABLE, type Paytable, regularSymbols } from './paytable';

export interface Evaluation {
  wins: WinLine[];
  bonusTriggered: boolean;
  bonusCells: number[];
  /** Line wins only; a bonus prize comes from the server. */
  lineTotal: number;
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function cellsOf(grid: Grid, symbol: SymbolId): number[] {
  const cells: number[] = [];
  grid.forEach((s, i) => s === symbol && cells.push(i));
  return cells;
}

/**
 * Reads a card. Each regular symbol on the card wins when its copies plus the wilds reach the
 * match count, so one wild can complete two symbols at once and both pay. Three Golden Frogs
 * trigger the bonus; the wild never counts towards them.
 *
 * Used to light up the winning pads. The amount the player is paid is always the server's.
 */
export function evaluateGrid(grid: Grid, bet: number, paytable: Paytable = PAYTABLE): Evaluation {
  if (grid.length !== GRID_SIZE) throw new Error(`A card has ${GRID_SIZE} cells, got ${grid.length}.`);

  const wildCells = cellsOf(grid, paytable.wild.symbol);
  const wins: WinLine[] = [];
  for (const symbol of regularSymbols(paytable)) {
    const own = cellsOf(grid, symbol);
    if (own.length === 0 || own.length + wildCells.length < paytable.matchCount) continue;
    const multiplier = paytable.regular[symbol]!;
    wins.push({
      symbol,
      cells: [...own, ...wildCells].sort((a, b) => a - b),
      multiplier,
      amount: roundMoney(multiplier * bet),
    });
  }

  const bonusCells = cellsOf(grid, paytable.bonus.symbol);
  const bonusCount = bonusCells.length + (paytable.wild.substitutesBonus ? wildCells.length : 0);
  return {
    wins,
    bonusTriggered: bonusCount >= paytable.bonus.triggerCount,
    bonusCells,
    lineTotal: roundMoney(wins.reduce((sum, w) => sum + w.amount, 0)),
  };
}

/** Pads to light up gold once the card is finished. */
export function winningCells(evaluation: Evaluation): Set<number> {
  const cells = new Set<number>();
  evaluation.wins.forEach((w) => w.cells.forEach((c) => cells.add(c)));
  if (evaluation.bonusTriggered) evaluation.bonusCells.forEach((c) => cells.add(c));
  return cells;
}

/**
 * True when the card the server sent reads the way the server says it pays. A mismatch means
 * the paytables disagree: the player is still paid the server's amount, but the highlights may
 * be wrong, so it is worth logging.
 */
export function cardAgreesWithResult(result: RoundResult, paytable: Paytable = PAYTABLE): boolean {
  const evaluation = evaluateGrid(result.grid, result.bet, paytable);
  const bonusPrize = result.bonus?.prize ?? 0;
  return (
    evaluation.bonusTriggered === (result.bonus !== null) &&
    Math.abs(evaluation.lineTotal + bonusPrize - result.totalWin) < 0.005
  );
}

export function isBigWin(totalWin: number, bet: number, bigWinMultiplier: number): boolean {
  return bet > 0 && totalWin >= bet * bigWinMultiplier;
}
