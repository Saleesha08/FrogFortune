import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { GAME_CONFIG, GRID_SIZE } from '../game/gameConfig';
import { cardAgreesWithResult } from '../game/gameLogic';
import type { CardRecord, FairnessInfo, GameState, PlayerSession, RoundResult, Settlement } from '../game/gameTypes';
import { toGameServiceError, type GameService } from '../services';

type PendingCall = 'session' | 'start' | 'complete';

export interface GameStore {
  state: GameState;
  session: PlayerSession | null;
  balance: number;
  currency: string;
  bet: number;
  round: RoundResult | null;
  revealed: boolean[];
  /** The player pressed Reveal All: the grid uncovers the remaining pads itself. */
  autoReveal: boolean;
  pending: PendingCall | null;
  error: { message: string; retry: PendingCall | null } | null;
  /** Settled win of the last finished card. */
  lastWin: number | null;
  /** Finished cards with their provably-fair data, newest first (api mode only). */
  history: CardRecord[];
}

/** How many finished cards the Provably fair tab keeps. */
export const HISTORY_SIZE = 20;

type Action =
  | { type: 'SESSION_REQUESTED' }
  | { type: 'SESSION_LOADED'; session: PlayerSession }
  | { type: 'SESSION_FAILED'; message: string }
  | { type: 'SET_BET'; bet: number }
  | { type: 'START_REQUESTED' }
  | { type: 'START_SUCCEEDED'; round: RoundResult }
  | { type: 'START_FAILED'; message: string; retryable: boolean }
  | { type: 'PAD_REVEALED'; index: number }
  | { type: 'REVEAL_ALL' }
  | { type: 'REVEAL_FINISHED' }
  | { type: 'BONUS_FINISHED' }
  | { type: 'SETTLE_REQUESTED' }
  | { type: 'SETTLED'; settlement: Settlement }
  | { type: 'SETTLE_FAILED'; message: string; retryable: boolean }
  | { type: 'DISMISS_ERROR' };

const NONE_REVEALED = Array<boolean>(GRID_SIZE).fill(false);

export const initialStore: GameStore = {
  state: 'IDLE',
  session: null,
  balance: 0,
  currency: GAME_CONFIG.defaultCurrency,
  bet: GAME_CONFIG.defaultBet,
  round: null,
  revealed: NONE_REVEALED,
  autoReveal: false,
  pending: null,
  error: null,
  lastWin: null,
  history: [],
};

/** Card prices the player can choose from: the server's once the session has loaded. */
export function betLevels(store: GameStore): readonly number[] {
  return store.session?.betLevels.length ? store.session.betLevels : GAME_CONFIG.betLevels;
}

/** The bet itself if it's one of the levels, otherwise the highest level below it (or the lowest level). */
function nearestLevel(bet: number, levels: readonly number[]): number {
  if (levels.includes(bet)) return bet;
  return [...levels].reverse().find((level) => level <= bet) ?? levels[0];
}

/** A new card can only be bought between rounds. */
export function canStart(store: GameStore): boolean {
  return (store.state === 'READY' || store.state === 'GAME_OVER') && store.pending === null && store.balance >= store.bet;
}

export function gameReducer(store: GameStore, action: Action): GameStore {
  switch (action.type) {
    case 'SESSION_REQUESTED':
      return { ...store, pending: 'session', error: null };
    case 'SESSION_LOADED': {
      const betweenRounds = store.state === 'IDLE' || store.state === 'READY' || store.state === 'GAME_OVER';
      const levels = action.session.betLevels;
      return {
        ...store,
        session: action.session,
        bet: betweenRounds && levels.length ? nearestLevel(store.bet, levels) : store.bet,
        balance: action.session.balance,
        currency: action.session.currency,
        state: store.state === 'IDLE' ? 'READY' : store.state,
        pending: null,
      };
    }
    case 'SESSION_FAILED':
      return { ...store, pending: null, error: { message: action.message, retry: 'session' } };

    case 'SET_BET': {
      const betweenRounds = store.state === 'READY' || store.state === 'GAME_OVER';
      if (!betweenRounds || store.pending) return store;
      return { ...store, bet: action.bet, state: 'READY' };
    }

    case 'START_REQUESTED':
      if (!canStart(store)) return store;
      return { ...store, pending: 'start', error: null, lastWin: null };
    case 'START_SUCCEEDED':
      if (store.pending !== 'start') return store;
      return {
        ...store,
        state: 'PLAYING',
        round: action.round,
        revealed: NONE_REVEALED,
        autoReveal: false,
        balance: action.round.balanceAfterBet,
        pending: null,
      };
    case 'START_FAILED':
      return { ...store, pending: null, error: { message: action.message, retry: action.retryable ? 'start' : null } };

    case 'PAD_REVEALED': {
      if ((store.state !== 'PLAYING' && store.state !== 'REVEALING') || store.revealed[action.index]) return store;
      const revealed = store.revealed.map((r, i) => r || i === action.index);
      const allRevealed = revealed.every(Boolean);
      return { ...store, revealed, state: allRevealed ? 'REVEALING' : store.state };
    }
    case 'REVEAL_ALL':
      if (store.state !== 'PLAYING') return store;
      return { ...store, state: 'REVEALING', autoReveal: true };
    case 'REVEAL_FINISHED':
      if (store.state !== 'REVEALING' || !store.revealed.every(Boolean)) return store;
      return { ...store, state: store.round?.bonus ? 'BONUS' : 'RESULT' };
    case 'BONUS_FINISHED':
      if (store.state !== 'BONUS') return store;
      return { ...store, state: 'RESULT' };

    case 'SETTLE_REQUESTED':
      if (store.state !== 'RESULT' || store.pending) return store;
      return { ...store, pending: 'complete', error: null };
    case 'SETTLED': {
      // Only finished cards are listed, so the Provably fair tab never gives a card away before it is scratched.
      const round = store.round;
      const record: CardRecord | null =
        round?.proof && round.roundId === action.settlement.roundId
          ? {
              roundId: round.roundId,
              bet: round.bet,
              totalWin: action.settlement.totalWin,
              currency: round.currency,
              finishedAt: Date.now(),
              proof: round.proof,
            }
          : null;
      return {
        ...store,
        state: 'GAME_OVER',
        balance: action.settlement.balance,
        lastWin: action.settlement.totalWin,
        pending: null,
        history: record ? [record, ...store.history].slice(0, HISTORY_SIZE) : store.history,
      };
    }
    case 'SETTLE_FAILED':
      return { ...store, pending: null, error: { message: action.message, retry: action.retryable ? 'complete' : null } };

    case 'DISMISS_ERROR':
      return { ...store, error: null };
  }
}

export interface GameActions {
  changeBet: (direction: -1 | 1) => void;
  start: () => void;
  revealPad: (index: number) => void;
  revealAll: () => void;
  finishBonus: () => void;
  retry: () => void;
  dismissError: () => void;
  /** The server's next-card seed hash and last revealed seed; null in demo mode. */
  loadFairness: () => Promise<FairnessInfo | null>;
}

interface GameContextValue {
  store: GameStore;
  actions: GameActions;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ service, children }: { service: GameService; children: ReactNode }) {
  const [store, dispatch] = useReducer(gameReducer, initialStore);
  const storeRef = useRef(store);
  storeRef.current = store;

  const loadSession = useCallback(async () => {
    dispatch({ type: 'SESSION_REQUESTED' });
    try {
      dispatch({ type: 'SESSION_LOADED', session: await service.getSession() });
    } catch (e) {
      dispatch({ type: 'SESSION_FAILED', message: toGameServiceError(e).message });
    }
  }, [service]);

  const start = useCallback(async () => {
    const current = storeRef.current;
    if (!canStart(current)) return;
    // Mark the request at once so a double tap can't buy two cards.
    storeRef.current = { ...current, pending: 'start' };
    dispatch({ type: 'START_REQUESTED' });
    try {
      const round = await service.startRound(current.bet);
      if (!cardAgreesWithResult(round)) console.warn('Frog Fortune: the card and the server’s total disagree; the server’s total is paid.', round);
      dispatch({ type: 'START_SUCCEEDED', round });
    } catch (e) {
      const error = toGameServiceError(e);
      dispatch({ type: 'START_FAILED', message: error.message, retryable: error.retryable });
      // The bet may or may not have been taken; show the balance the backend has.
      service.getSession().then((session) => dispatch({ type: 'SESSION_LOADED', session }), () => undefined);
    }
  }, [service]);

  const settle = useCallback(async () => {
    const round = storeRef.current.round;
    if (!round || storeRef.current.state !== 'RESULT' || storeRef.current.pending) return;
    storeRef.current = { ...storeRef.current, pending: 'complete' };
    dispatch({ type: 'SETTLE_REQUESTED' });
    try {
      dispatch({ type: 'SETTLED', settlement: await service.completeRound(round.roundId) });
    } catch (e) {
      const error = toGameServiceError(e);
      dispatch({ type: 'SETTLE_FAILED', message: error.message, retryable: error.retryable });
    }
  }, [service]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  // The last pad's splash plays out before the result.
  useEffect(() => {
    if (store.state !== 'REVEALING' || !store.revealed.every(Boolean)) return;
    const timer = setTimeout(() => dispatch({ type: 'REVEAL_FINISHED' }), GAME_CONFIG.timings.afterLastRevealMs);
    return () => clearTimeout(timer);
  }, [store.state, store.revealed]);

  // Close the card once the result has had a moment on screen.
  useEffect(() => {
    if (store.state !== 'RESULT' || store.pending || store.error) return;
    const timer = setTimeout(() => void settle(), GAME_CONFIG.timings.resultHoldMs);
    return () => clearTimeout(timer);
  }, [store.state, store.pending, store.error, settle]);

  const actions = useMemo<GameActions>(
    () => ({
      changeBet: (direction) => {
        const levels = betLevels(storeRef.current);
        const index = levels.indexOf(storeRef.current.bet);
        const next = levels[Math.min(levels.length - 1, Math.max(0, index + direction))];
        dispatch({ type: 'SET_BET', bet: next });
      },
      start: () => void start(),
      revealPad: (index) => {
        const { round, revealed } = storeRef.current;
        if (!round || revealed[index]) return;
        dispatch({ type: 'PAD_REVEALED', index });
        service.reportReveal(round.roundId, index).catch(() => undefined);
      },
      revealAll: () => dispatch({ type: 'REVEAL_ALL' }),
      finishBonus: () => dispatch({ type: 'BONUS_FINISHED' }),
      retry: () => {
        const retry = storeRef.current.error?.retry;
        if (retry === 'session') void loadSession();
        else if (retry === 'start') void start();
        else if (retry === 'complete') void settle();
      },
      dismissError: () => dispatch({ type: 'DISMISS_ERROR' }),
      loadFairness: () => service.getFairness(),
    }),
    [service, start, settle, loadSession],
  );

  const value = useMemo(() => ({ store, actions }), [store, actions]);
  return createElement(GameContext.Provider, { value }, children);
}

export function useGameState(): GameContextValue {
  const value = useContext(GameContext);
  if (!value) throw new Error('useGameState must be used inside <GameProvider>.');
  return value;
}
