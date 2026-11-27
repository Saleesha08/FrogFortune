import { GAME_CONFIG } from '../game/gameConfig';
import { evaluateGrid, roundMoney } from '../game/gameLogic';
import type { BonusResult, CardProof, FairnessInfo, Grid, PlayerSession, RoundResult, Settlement, SymbolId, WinLine } from '../game/gameTypes';
import { GameServiceError, toGameServiceError, type GameService } from './gameService';
import { forgetSessionToken, getSessionToken, isLobbySession } from './session';

/**
 * The Game Engine API (instant games, game "frog-fortune", card layout "FrogFortune"). One POST /api/play
 * takes the stake, draws the prize, pays it and returns the card, so by the time the player scratches,
 * the round is already settled on the server. completeRound only reveals the balance the server sent back.
 */
interface PlayResponse {
  roundId: string;
  stake: number;
  win: number;
  multiplier: number;
  balance: number | null;
  /** The win was decided but the wallet credit failed; the server retries it, so it isn't in the balance yet. */
  winPending: boolean;
  card: {
    grid: SymbolId[];
    bonus: { multiplier: number; prize: number; decoys: [number, number] } | null;
    win: number;
  } | null;
  proof: { serverSeedHash: string; clientSeed: string | null; nonce: number } | null;
  /** The seed this card was drawn from, when the game reveals one seed per card. */
  serverSeed?: string | null;
}

interface GameInfoResponse {
  rtp?: number;
  outcomes?: number[] | null;
  /** Fixed card prices. */
  stakes?: number[] | null;
  minBet?: number;
  maxBet?: number;
  fairness?: {
    currentServerSeedHash: string;
    previousServerSeed: { serverSeed: string; serverSeedHash: string } | null;
  };
}

export interface HttpOptions {
  /** API address, e.g. from VITE_API_BASE_URL. Empty means the same origin as the game (the dev server proxies /api). */
  baseUrl: string;
}

export class HttpGameService implements GameService {
  private readonly baseUrl: string;
  private currency = '';
  /** Balances the server already settled, held back until the card is finished. */
  private readonly settled = new Map<string, Settlement>();
  /** The next card's seed hash as last published by the server, recorded before each purchase. */
  private nextSeedHash: string | null = null;
  private fairnessRequest: Promise<FairnessInfo | null> | null = null;

  constructor(options: HttpOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
  }

  private async request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
    const token = await getSessionToken(this.baseUrl);
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init.headers },
      });
    } catch (error) {
      throw toGameServiceError(error);
    }
    if (response.ok) return (await response.json()) as T;

    if (response.status === 401) {
      // A refused request did nothing on the server. A demo player whose token lapsed gets a new one;
      // a lobby player has to come back through the lobby.
      forgetSessionToken();
      if (!retried && !isLobbySession()) return this.request<T>(path, init, true);
      throw new GameServiceError('UNAUTHORIZED', 'Your session has expired. Reopen Frog Fortune from the casino lobby.');
    }
    const body = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
    if (body.code === 'INSUFFICIENT_FUNDS') throw new GameServiceError('INSUFFICIENT_FUNDS', body.error ?? 'Not enough balance for this bet.');
    if (response.status === 429) throw new GameServiceError('SERVER', 'Too many cards at once. Wait a moment and try again.', true);
    if (response.status === 400) throw new GameServiceError('INVALID_BET', body.error ?? 'That bet isn’t available.');
    throw new GameServiceError('SERVER', body.error ?? 'The game server had a problem. Please try again.', response.status >= 500);
  }

  private async walletBalance(): Promise<number> {
    return (await this.request<{ balance: number }>('/api/wallet/balance')).balance;
  }

  async getSession(): Promise<PlayerSession> {
    const [wallet, info] = await Promise.all([
      this.request<{ balance: number; currency: string }>('/api/wallet/balance'),
      this.request<GameInfoResponse>('/api/play/info').catch(() => ({}) as GameInfoResponse),
    ]);
    this.currency = wallet.currency;
    this.nextSeedHash = info.fairness?.currentServerSeedHash ?? null;
    // The server's card prices; without a fixed list, the game's own levels within the server's limits.
    const min = info.minBet ?? 0;
    const max = info.maxBet ?? Number.POSITIVE_INFINITY;
    const betLevels = info.stakes?.length
      ? [...info.stakes].sort((a, b) => a - b)
      : GAME_CONFIG.betLevels.filter((level) => level >= min && level <= max);
    return {
      balance: wallet.balance,
      currency: wallet.currency,
      rtp: info.rtp ?? null,
      maxWinMultiplier: info.outcomes?.length ? Math.max(...info.outcomes) : 0,
      betLevels: betLevels.length ? betLevels : [...GAME_CONFIG.betLevels],
    };
  }

  async startRound(bet: number): Promise<RoundResult> {
    // The hash published for the next card, fetched before this purchase: if this card used it, the seed
    // was fixed before the bet.
    await this.fairnessRequest?.catch(() => null);
    const announcedHash = this.nextSeedHash;
    const play = await this.request<PlayResponse>('/api/play', { method: 'POST', body: JSON.stringify({ stake: bet }) });
    // Publish the following card's hash before it can be bought.
    void this.getFairness().catch(() => null);
    if (!play.card) throw new GameServiceError('SERVER', 'The server didn’t send a card for this game.');

    const grid: Grid = play.card.grid;
    const bonus: BonusResult | null = play.card.bonus
      ? {
          multiplier: play.card.bonus.multiplier,
          prize: play.card.bonus.prize ?? roundMoney(play.card.bonus.multiplier * play.stake),
          decoys: play.card.bonus.decoys,
        }
      : null;
    // Line wins are re-read from the card for the highlights; the total is always the server's.
    const wins: WinLine[] = evaluateGrid(grid, play.stake).wins;

    const proof: CardProof | null = play.proof
      ? {
          serverSeedHash: play.proof.serverSeedHash,
          clientSeed: play.proof.clientSeed,
          nonce: play.proof.nonce,
          serverSeed: play.serverSeed ?? null,
          announcedHash,
        }
      : null;

    const balance = play.balance ?? (await this.walletBalance().catch(() => 0));
    this.settled.set(play.roundId, { roundId: play.roundId, totalWin: play.win, balance });
    return {
      roundId: play.roundId,
      bet: play.stake,
      currency: this.currency,
      grid,
      wins,
      bonus,
      totalWin: play.win,
      // The server has already paid the win; hide it until the card is scratched.
      balanceAfterBet: play.winPending ? balance : roundMoney(balance - play.win),
      proof,
    };
  }

  async getFairness(): Promise<FairnessInfo | null> {
    const request = this.request<GameInfoResponse>('/api/play/info').then((info) => {
      if (!info.fairness) return null;
      this.nextSeedHash = info.fairness.currentServerSeedHash;
      return { nextServerSeedHash: info.fairness.currentServerSeedHash, previous: info.fairness.previousServerSeed };
    });
    this.fairnessRequest = request;
    return request;
  }

  async reportReveal(): Promise<void> {
    // The engine has no per-pad endpoint; the result is fixed when the card is bought.
  }

  async completeRound(roundId: string): Promise<Settlement> {
    const settlement = this.settled.get(roundId);
    if (!settlement) throw new GameServiceError('ROUND_NOT_FOUND', 'That card has expired.');
    this.settled.delete(roundId);
    return settlement;
  }

  async cancelRound(roundId: string): Promise<{ balance: number }> {
    // Instant rounds settle when bought, so there is nothing to undo: the win stands.
    const settlement = this.settled.get(roundId);
    this.settled.delete(roundId);
    if (settlement) return { balance: settlement.balance };
    return { balance: await this.walletBalance() };
  }
}
