import type { SymbolId } from './gameTypes';

/**
 * What each symbol pays and how the wild and bonus work. Shown in the paytable and used to
 * highlight wins on the card. In api mode the server decides every prize from its own copy of
 * these numbers: the frontend never pays anything on its own.
 */
export const PAYTABLE = {
  /** How many of a symbol make a win. */
  matchCount: 3,
  /** Prize as a multiple of the bet, for three of a kind. */
  regular: {
    chest: 50,
    dragonfly: 10,
    pinkLily: 5,
    greenFrog: 2,
  } as Partial<Record<SymbolId, number>>,
  wild: {
    symbol: 'rainbowLily' as SymbolId,
    /** The wild completes any regular symbol it can; it never stands in for the Golden Frog. */
    substitutesBonus: false,
  },
  bonus: {
    symbol: 'goldenFrog' as SymbolId,
    triggerCount: 3,
    /** Prizes a Royal Pond chest can hold, as multiples of the bet. */
    prizes: [10, 20, 40, 100],
  },
};

export type Paytable = typeof PAYTABLE;

export function regularMultiplier(symbol: SymbolId, paytable: Paytable = PAYTABLE): number | null {
  return paytable.regular[symbol] ?? null;
}

/** Regular symbols, best prize first. */
export function regularSymbols(paytable: Paytable = PAYTABLE): SymbolId[] {
  return (Object.keys(paytable.regular) as SymbolId[]).sort((a, b) => paytable.regular[b]! - paytable.regular[a]!);
}
