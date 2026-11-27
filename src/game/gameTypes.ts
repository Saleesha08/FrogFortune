export type SymbolId = 'goldenFrog' | 'greenFrog' | 'chest' | 'pinkLily' | 'dragonfly' | 'rainbowLily';

/** regular: pays for three of a kind. wild: stands in for regular symbols. bonus: three trigger the Royal Pond. */
export type SymbolRole = 'regular' | 'wild' | 'bonus';

/** Nine cells, row by row. */
export type Grid = readonly SymbolId[];

export type GameState = 'IDLE' | 'READY' | 'PLAYING' | 'REVEALING' | 'RESULT' | 'BONUS' | 'GAME_OVER';

export interface SymbolDefinition {
  id: SymbolId;
  name: string;
  role: SymbolRole;
  /** One line for the paytable. */
  description: string;
}

export interface WinLine {
  symbol: SymbolId;
  /** Grid indexes that make up the win, wilds included. */
  cells: number[];
  multiplier: number;
  amount: number;
}

export interface BonusResult {
  multiplier: number;
  prize: number;
  /** What the two chests the player did not pick show. Decoration only, chosen by the server. */
  decoys: [number, number];
}

/** What lets a player check a card: the server committed to its seed (by hash) before the card was drawn. */
export interface CardProof {
  serverSeedHash: string;
  clientSeed: string | null;
  nonce: number;
  /** The seed itself, once revealed. With one seed per card it comes back with the card. */
  serverSeed: string | null;
  /** The next-card seed hash the game had published before this card was bought, if it had one. */
  announcedHash: string | null;
}

/** The server's seeds for this game right now. */
export interface FairnessInfo {
  /** Hash of the seed the next card will be drawn from. */
  nextServerSeedHash: string;
  /** The most recently revealed seed. */
  previous: { serverSeed: string; serverSeedHash: string } | null;
}

/** A finished card, kept for the Provably fair tab. */
export interface CardRecord {
  roundId: string;
  bet: number;
  totalWin: number;
  currency: string;
  finishedAt: number;
  proof: CardProof;
}

/** Everything about a card, decided by the server before the player scratches anything. */
export interface RoundResult {
  roundId: string;
  bet: number;
  currency: string;
  grid: Grid;
  wins: WinLine[];
  bonus: BonusResult | null;
  totalWin: number;
  /** Balance to show while the card is being scratched (the bet taken, the win not yet shown). */
  balanceAfterBet: number;
  /** Provably-fair data from the server; null in demo mode. */
  proof: CardProof | null;
}

export interface Settlement {
  roundId: string;
  totalWin: number;
  balance: number;
}

export interface PlayerSession {
  balance: number;
  currency: string;
  /** Theoretical return to player (0-1), as reported by whoever decides the results. */
  rtp: number | null;
  /** Highest multiplier a single card can pay. */
  maxWinMultiplier: number;
  /** Card prices the player can choose from, lowest first. */
  betLevels: number[];
}
