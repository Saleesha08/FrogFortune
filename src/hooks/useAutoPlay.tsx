import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GAME_CONFIG } from '../game/gameConfig';
import { canStart, useGameState } from './useGameState';

export interface AutoPlaySettings {
  /** Cards to play; null keeps going until stopped. */
  rounds: number | null;
  /** Stop after a single card wins at least this much. */
  stopOnWin: number | null;
  /** Stop once the balance falls below this. */
  stopBelowBalance: number | null;
  /** Stop when the Royal Pond starts, so the player picks the chest. Otherwise one is picked for them. */
  stopOnBonus: boolean;
}

export interface AutoPlayStatus {
  running: boolean;
  settings: AutoPlaySettings;
  /** Cards finished since autobet started. */
  played: number;
  /** Cards still to play; null when it runs until stopped. */
  remaining: number | null;
  /** Why the last autobet stopped, for a short notice. */
  stopReason: string | null;
}

interface AutoPlayContextValue extends AutoPlayStatus {
  start: (settings: AutoPlaySettings) => void;
  stop: (reason?: string) => void;
  clearReason: () => void;
}

const KEY = 'frog-fortune:autoplay';

export const DEFAULT_AUTOPLAY: AutoPlaySettings = {
  rounds: GAME_CONFIG.autoplay.defaultRounds,
  stopOnWin: null,
  stopBelowBalance: null,
  stopOnBonus: false,
};

function loadSettings(): AutoPlaySettings {
  try {
    return { ...DEFAULT_AUTOPLAY, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<AutoPlaySettings>) };
  } catch {
    return DEFAULT_AUTOPLAY;
  }
}

/**
 * Why autobet should stop after a card, or null to carry on. Checked between cards, against the
 * settled balance and the card that just finished.
 */
export function autoStopReason(
  settings: AutoPlaySettings,
  played: number,
  lastWin: number,
  balance: number,
  bet: number,
): string | null {
  if (settings.rounds !== null && played >= settings.rounds) return `Autobet finished: ${played} cards played.`;
  if (settings.stopOnWin !== null && lastWin >= settings.stopOnWin) return 'Autobet stopped on a big win!';
  if (settings.stopBelowBalance !== null && balance < settings.stopBelowBalance) return 'Autobet stopped: balance below your limit.';
  if (balance < bet) return 'Autobet stopped: not enough balance for another card.';
  return null;
}

const AutoPlayContext = createContext<AutoPlayContextValue | null>(null);

/**
 * Autobet: buys a card, reveals it, lets it settle, and buys the next, until the player's limits
 * say stop. It only drives the same actions a player would press; every result still comes from
 * the game service.
 */
export function AutoPlayProvider({ children }: { children: ReactNode }) {
  const { store, actions } = useGameState();
  const [running, setRunning] = useState(false);
  const [settings, setSettings] = useState<AutoPlaySettings>(loadSettings);
  const [played, setPlayed] = useState(0);
  const [stopReason, setStopReason] = useState<string | null>(null);
  const counted = useRef<string | null>(null);
  const storeRef = useRef(store);
  storeRef.current = store;

  const stop = useCallback((reason?: string) => {
    setRunning(false);
    setStopReason(reason ?? 'Autobet stopped.');
  }, []);

  const start = useCallback(
    (next: AutoPlaySettings) => {
      setSettings(next);
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Private mode: settings last for this visit only.
      }
      setPlayed(0);
      setStopReason(null);
      counted.current = storeRef.current.round?.roundId ?? null;
      setRunning(true);
      if (canStart(storeRef.current)) actions.start();
    },
    [actions],
  );

  // Anything going wrong stops autobet at once.
  useEffect(() => {
    if (running && store.error) stop(`Autobet stopped: ${store.error.message}`);
  }, [running, store.error, stop]);

  // A new card: reveal it.
  useEffect(() => {
    if (!running || store.state !== 'PLAYING') return;
    const timer = setTimeout(actions.revealAll, GAME_CONFIG.autoplay.revealDelayMs);
    return () => clearTimeout(timer);
  }, [running, store.state, actions]);

  // The Royal Pond: stop for it if asked; otherwise BonusRound picks a chest.
  useEffect(() => {
    if (running && settings.stopOnBonus && store.state === 'BONUS') stop('Royal Pond! Autobet stopped so you can pick your chest.');
  }, [running, settings.stopOnBonus, store.state, stop]);

  // A card settled: count it, check the limits, then buy the next one.
  useEffect(() => {
    if (!running || store.state !== 'GAME_OVER' || store.pending) return;
    const roundId = store.round?.roundId ?? null;
    let done = played;
    if (roundId && counted.current !== roundId) {
      counted.current = roundId;
      done = played + 1;
      setPlayed(done);
    }
    const reason = autoStopReason(settings, done, store.lastWin ?? 0, store.balance, store.bet);
    if (reason) {
      stop(reason);
      return;
    }
    const timer = setTimeout(() => {
      if (canStart(storeRef.current)) actions.start();
    }, GAME_CONFIG.autoplay.gapMs);
    return () => clearTimeout(timer);
  }, [running, store.state, store.pending, store.round, store.lastWin, store.balance, store.bet, settings, played, actions, stop]);

  const value = useMemo<AutoPlayContextValue>(
    () => ({
      running,
      settings,
      played,
      remaining: settings.rounds === null ? null : Math.max(0, settings.rounds - played),
      stopReason,
      start,
      stop,
      clearReason: () => setStopReason(null),
    }),
    [running, settings, played, stopReason, start, stop],
  );

  return <AutoPlayContext.Provider value={value}>{children}</AutoPlayContext.Provider>;
}

export function useAutoPlay(): AutoPlayContextValue {
  const value = useContext(AutoPlayContext);
  if (!value) throw new Error('useAutoPlay must be used inside <AutoPlayProvider>.');
  return value;
}
