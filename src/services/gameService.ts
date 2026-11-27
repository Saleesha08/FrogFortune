import type { FairnessInfo, PlayerSession, RoundResult, Settlement } from '../game/gameTypes';

/**
 * Everything the game needs from a backend. The UI only talks to this interface, so the mock
 * and the real API can be swapped without touching components.
 *
 * Money rule: the service decides and pays every result. The frontend reveals what it is given.
 */
export interface GameService {
  /** Balance, currency and game info for the signed-in player. */
  getSession(): Promise<PlayerSession>;

  /**
   * Buys a card: takes the bet and returns the card with its result already decided.
   * Rejects with a GameServiceError if the bet is refused or the request fails.
   */
  startRound(bet: number): Promise<RoundResult>;

  /** Tells the backend a pad was uncovered. Optional bookkeeping (recovery, analytics); never changes the result. */
  reportReveal(roundId: string, index: number): Promise<void>;

  /** Closes a finished card: pays the win (if not already paid) and returns the new balance. */
  completeRound(roundId: string): Promise<Settlement>;

  /** Abandons a card that could not be played, returning the bet where the backend allows it. */
  cancelRound(roundId: string): Promise<{ balance: number }>;

  /** The server's seed hash for the next card and its last revealed seed. Null where there is no server RNG (demo). */
  getFairness(): Promise<FairnessInfo | null>;
}

export type GameServiceErrorCode =
  | 'INSUFFICIENT_FUNDS'
  | 'INVALID_BET'
  | 'UNAUTHORIZED'
  | 'ROUND_NOT_FOUND'
  | 'NETWORK'
  | 'SERVER';

export class GameServiceError extends Error {
  readonly code: GameServiceErrorCode;
  /** Whether trying the same call again could work. */
  readonly retryable: boolean;

  constructor(code: GameServiceErrorCode, message: string, retryable = false) {
    super(message);
    this.name = 'GameServiceError';
    this.code = code;
    this.retryable = retryable;
  }
}

export function toGameServiceError(error: unknown): GameServiceError {
  if (error instanceof GameServiceError) return error;
  if (error instanceof TypeError) return new GameServiceError('NETWORK', 'Can’t reach the game server. Check your connection.', true);
  return new GameServiceError('SERVER', 'Something went wrong. Please try again.', true);
}
