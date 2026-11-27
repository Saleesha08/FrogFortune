import type { SymbolDefinition, SymbolId } from './gameTypes';

/** This game's GameId in the Game Engine API catalogue. It must match the session token's `game` claim. */
export const API_GAME_ID = 'frog-fortune';

export const GRID_SIZE = 9;
export const GRID_COLUMNS = 3;

export const GAME_CONFIG = {
  /** Card prices the player steps through with − and +. In api mode the server's prices are used instead. */
  betLevels: [0.5, 1, 2, 5, 10, 20, 50, 100],
  defaultBet: 2,
  defaultCurrency: 'ZAR',
  /** A pad reveals itself once this share of its covering is scratched away. */
  revealThreshold: 0.55,
  /** Wins at or above this many times the bet get the big-win celebration. */
  bigWinMultiplier: 10,
  /** Autobet: how many cards a player can queue, and its pacing (ms). */
  autoplay: {
    rounds: [10, 25, 50, 100],
    defaultRounds: 10,
    /** Pause between one card settling and the next being bought. */
    gapMs: 900,
    /** Pause before an auto card's pads are revealed. */
    revealDelayMs: 350,
    /** Royal Pond on autobet: chest picked, then prize collected, after these pauses. */
    bonusPickMs: 1100,
    bonusCollectMs: 2600,
  },
  timings: {
    /** Gap between pads when the player presses Reveal All. */
    revealAllStaggerMs: 140,
    /** Pause after the last pad so its splash can finish before the result. */
    afterLastRevealMs: 650,
    /** How long a losing card's result stays before the round closes. */
    resultHoldMs: 900,
  },
} as const;

export const SYMBOLS: Record<SymbolId, SymbolDefinition> = {
  goldenFrog: {
    id: 'goldenFrog',
    name: 'Golden Frog',
    role: 'bonus',
    description: 'Find 3 to enter the Royal Pond bonus.',
  },
  chest: {
    id: 'chest',
    name: 'Treasure Chest',
    role: 'regular',
    description: 'The pond’s biggest regular prize.',
  },
  dragonfly: {
    id: 'dragonfly',
    name: 'Golden Dragonfly',
    role: 'regular',
    description: 'Fast, shiny and very valuable.',
  },
  pinkLily: {
    id: 'pinkLily',
    name: 'Pink Water Lily',
    role: 'regular',
    description: 'A pretty little earner.',
  },
  greenFrog: {
    id: 'greenFrog',
    name: 'Green Frog',
    role: 'regular',
    description: 'The pond’s most common resident.',
  },
  rainbowLily: {
    id: 'rainbowLily',
    name: 'Rainbow Lily',
    role: 'wild',
    description: 'Wild. Counts as any regular symbol.',
  },
};

export const SYMBOL_IDS = Object.keys(SYMBOLS) as SymbolId[];

/** What the frog says while waiting. Picked in turn, never twice in a row. */
export const FROG_IDLE_LINES = [
  'Scratch me a fortune!',
  'Ribbit. Pick a bet, any bet.',
  'I don’t kiss for less than 50×.',
  'Three gold frogs = royal party!',
  'Psst… the chest is my favourite.',
  'These pads won’t scratch themselves.',
  'Ribbit-ribbit. That means “play”.',
];

export const FROG_PLAYING_LINES = ['Scratch! Scratch!', 'Ooh, what’s under there?', 'Keep going!', 'I can feel it in my toes…'];

export const FROG_WIN_LINES = ['RIBBIT! We’re rich!', 'Hop hop hooray!', 'Told you. Royal instincts.', 'Croak and roll!'];

export const FROG_LOSE_LINES = ['So close! Again?', 'Bah. Flies were bad today.', 'Next pad is the one.', 'Ribbit… rematch?'];
