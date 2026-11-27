import { GAME_CONFIG } from '../game/gameConfig';
import { roundMoney } from '../game/gameLogic';
import type { PlayerSession, RoundResult, Settlement } from '../game/gameTypes';
import { drawDemoCard, maxWinMultiplier, theoreticalRtp, type RandomSource, cryptoRandom } from '../game/demoResultProvider';
import { GameServiceError, type GameService } from './gameService';

export interface MockOptions {
  startingBalance?: number;
  currency?: string;
  /** Simulated network delay range in ms. */
  latencyMs?: [number, number];
  /** Make a call fail, to try the error states: e.g. ?fail=start in the address bar. */
  failOn?: 'session' | 'start' | 'complete' | null;
  random?: RandomSource;
  /** Every card gets this outcome (lose, greenFrog, pinkLily, double, dragonfly, chest, bonus), e.g. ?outcome=bonus. */
  forceOutcome?: string | null;
}

interface OpenRound {
  result: RoundResult;
  settled: boolean;
}

/** Demo wallet and result provider. Keeps everything in memory; resets on reload. */
export class MockGameService implements GameService {
  private balance: number;
  private readonly currency: string;
  private readonly latency: [number, number];
  private readonly failOn: MockOptions['failOn'];
  private readonly random: RandomSource;
  private readonly forceOutcome: string | null;
  private readonly rounds = new Map<string, OpenRound>();
  private nextRound = 1;

  constructor(options: MockOptions = {}) {
    this.balance = options.startingBalance ?? 1000;
    this.currency = options.currency ?? GAME_CONFIG.defaultCurrency;
    this.latency = options.latencyMs ?? [250, 600];
    this.failOn = options.failOn ?? null;
    this.random = options.random ?? cryptoRandom;
    this.forceOutcome = options.forceOutcome ?? null;
  }

  private async wait(): Promise<void> {
    const [min, max] = this.latency;
    if (max <= 0) return;
    await new Promise((resolve) => setTimeout(resolve, min + Math.random() * (max - min)));
  }

  async getSession(): Promise<PlayerSession> {
    await this.wait();
    if (this.failOn === 'session') throw new GameServiceError('NETWORK', 'Demo: the pond is unreachable (?fail=session).', true);
    return {
      balance: this.balance,
      currency: this.currency,
      rtp: theoreticalRtp(),
      maxWinMultiplier: maxWinMultiplier(),
      betLevels: [...GAME_CONFIG.betLevels],
    };
  }

  async startRound(bet: number): Promise<RoundResult> {
    await this.wait();
    if (this.failOn === 'start') throw new GameServiceError('SERVER', 'Demo: the card machine is jammed (?fail=start).', true);
    if (!(GAME_CONFIG.betLevels as readonly number[]).includes(bet)) throw new GameServiceError('INVALID_BET', 'That bet isn’t available.');
    if (bet > this.balance) throw new GameServiceError('INSUFFICIENT_FUNDS', 'Not enough balance for this bet.');

    this.balance = roundMoney(this.balance - bet);
    const card = drawDemoCard(bet, this.random, undefined, this.forceOutcome);
    const result: RoundResult = {
      roundId: `demo-${Date.now().toString(36)}-${this.nextRound++}`,
      bet,
      currency: this.currency,
      grid: card.grid,
      wins: card.wins,
      bonus: card.bonus,
      totalWin: card.totalWin,
      balanceAfterBet: this.balance,
      proof: null,
    };
    this.rounds.set(result.roundId, { result, settled: false });
    return result;
  }

  async reportReveal(): Promise<void> {
    // Nothing to record in the demo.
  }

  async completeRound(roundId: string): Promise<Settlement> {
    await this.wait();
    if (this.failOn === 'complete') throw new GameServiceError('NETWORK', 'Demo: the win couldn’t be confirmed (?fail=complete).', true);
    const round = this.rounds.get(roundId);
    if (!round) throw new GameServiceError('ROUND_NOT_FOUND', 'That card has expired.');
    // Paying twice must be impossible, even if the call is retried.
    if (!round.settled) {
      this.balance = roundMoney(this.balance + round.result.totalWin);
      round.settled = true;
    }
    this.rounds.delete(roundId);
    return { roundId, totalWin: round.result.totalWin, balance: this.balance };
  }

  async getFairness(): Promise<null> {
    // Demo cards come from the browser, not a server seed: there is nothing to verify.
    return null;
  }

  async cancelRound(roundId: string): Promise<{ balance: number }> {
    await this.wait();
    const round = this.rounds.get(roundId);
    if (round && !round.settled) this.balance = roundMoney(this.balance + round.result.bet);
    this.rounds.delete(roundId);
    return { balance: this.balance };
  }
}
