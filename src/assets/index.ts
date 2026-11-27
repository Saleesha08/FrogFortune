/**
 * Every image and sound the game uses, in one place. To swap in final artwork, replace a file or
 * point an entry at a new one: transparent PNG, SVG, WebP and GIF all work, as long as each frog
 * layer keeps the shared square canvas so the layers stay lined up.
 */
import type { SymbolId } from '../game/gameTypes';

import pond from './backgrounds/pond.webp'; // pond.svg with its lily pads repainted glossy
import padTile from './backgrounds/lily-pad-tile.webp';
import ambientDragonfly from './backgrounds/dragonfly-blue.svg';
import logo from './brand/logo.webp';

import frogKing from './characters/frog/frog-king.webp';
import eyeLeftMask from './characters/frog/eye-left-mask.png';
import eyeRightMask from './characters/frog/eye-right-mask.png';
import tongue from './characters/frog/tongue-reach.png';
import mouthEmpty from './characters/frog/mouth-empty.png';
import frown from './characters/frog/frown.webp';
import frogBody from './characters/frog/frog-body.webp';
import armLeft from './characters/frog/arm-left.png';
import armRight from './characters/frog/arm-right.png';
import footLeft from './characters/frog/foot-left.png';
import footRight from './characters/frog/foot-right.png';
import fly from './characters/frog/fly.svg';
import frogSeat from './characters/frog/lily-pad.webp';

import goldenFrog from './symbols/golden-frog.webp'; // from art/goldfrog.png
import greenFrog from './symbols/green-frog.webp'; // from art/greenfrog.png
import chest from './symbols/chest.webp';
import pinkLily from './symbols/pink-lily.webp'; // from art/flower.png
import dragonfly from './symbols/dragonfly.webp'; // from art/dragonfly.png
import rainbowLily from './symbols/rainbow-lily.svg';
import coin from './symbols/coin.svg';
// The chest, from art/chest.png: the scratch symbol, and the bonus chest cut into base and lid.
import goldChestBase from './symbols/chest-base.webp';
import goldChestLid from './symbols/chest-lid.webp';

export const BACKGROUNDS = { pond, padTile, ambientDragonfly };

/** The game's logo (made from art/background.png, trimmed and resized). */
export const BRAND = { logo };

/**
 * The frog: one picture (made from art/frog-king-hands.png) plus the spots its animations work on, in
 * percent of its square canvas. A new picture needs these re-measured and new eye masks: each mask
 * is the eye's shape, opaque wherever the eyelid may close.
 */
export const FROG_ART = {
  image: frogKing,
  eyes: {
    left: { mask: eyeLeftMask, left: 30.21, top: 18.49, width: 17.58, height: 14.97 },
    right: { mask: eyeRightMask, left: 58.72, top: 26.3, width: 15.1, height: 14.32 },
  },
  /** The head leans this far clockwise; the eyelids close along it. */
  headTiltDeg: 16,
  /**
   * Its long tongue for catching flies, pointing right: made from its own tongue in art/frog-king.png
   * (a slice across it stretched into its length, with the real tip on the end). It leaves the mouth
   * at `root`, aimed `angleDeg` below level; the picture is width × height, and the fly is caught
   * `reach` along it.
   */
  tongue: { image: tongue, root: { x: 51.43, y: 44.27 }, angleDeg: 5, width: 40.43, height: 5.99, reach: 39.22 },
  /** The open mouth with its tongue painted out: shown while the long tongue is out of it. */
  mouthEmpty: { image: mouthEmpty, left: 38.41, top: 38.41, width: 24.09, height: 12.37 },
  /** Its grin closed over with its own skin and a downturned mouth drawn on: shown when a card loses. */
  frown: { image: frown, left: 31.9, top: 32.55, width: 37.76, height: 19.53 },
  cheeks: { left: { x: 28.71, y: 34.31, r: 10 }, right: { x: 68.88, y: 44.92, r: 9 } },
  throat: { x: 51.4, y: 53.4, r: 11 },
  /** Both open hands resting on the belly (the left one is a mirror image of the right). */
  hands: { left: { x: 41.34, y: 79.43, r: 9 }, right: { x: 58.27, y: 79.43, r: 9 } },
  /** Points on the crown that twinkle. */
  sparkles: [
    [50.8, 4.2],
    [62.9, 4.2],
    [71.9, 10.7],
    [60.2, 12],
  ] as [number, number][],
};

/**
 * The same frog cut into a puppet for its dance: the body (with the skin behind the arms and feet
 * painted in) and each arm and foot, placed in percent of the frog's square. originX/originY are the
 * joint each piece turns about (shoulder or ankle), as fractions of the piece. At rest the pieces
 * line up exactly into the picture above.
 */
export const FROG_RIG = {
  body: frogBody,
  arms: {
    left: { image: armLeft, left: 28.78, top: 55.01, width: 20.57, height: 32.68, originX: 0.399, originY: 0.12 },
    right: { image: armRight, left: 50.33, top: 55.01, width: 20.57, height: 32.68, originX: 0.598, originY: 0.12 },
  },
  feet: {
    left: { image: footLeft, left: 4.69, top: 72.46, width: 28.13, height: 23.57, originX: 0.88, originY: 0.577 },
    right: { image: footRight, left: 66.6, top: 71.55, width: 28.84, height: 24.48, originX: 0.111, originY: 0.582 },
  },
};

/** The fly it catches, and the lily pad it sits on (400 × 110). */
export const FROG_PROPS = { fly, seat: frogSeat };

export const SYMBOL_ART: Record<SymbolId, string> = {
  goldenFrog,
  greenFrog,
  chest,
  pinkLily,
  dragonfly,
  rainbowLily,
};

export const FX_ART = { coin, goldChestBase, goldChestLid };

/**
 * Optional recorded sounds. Leave an entry empty to use the built-in synthesised version.
 * Put files in public/sounds/ and reference them as './sounds/name.mp3'.
 */
export const SOUND_FILES: Partial<Record<
  'ambience' | 'croak' | 'splash' | 'bubble' | 'coin' | 'bonus' | 'chest' | 'win' | 'bigWin' | 'lose' | 'click' | 'jump',
  string
>> = {};

/** Everything worth loading before the first card is shown. */
export const PRELOAD = [
  logo, pond, padTile, frogKing, frogSeat, eyeLeftMask, eyeRightMask, tongue, mouthEmpty, frown,
  frogBody, armLeft, armRight, footLeft, footRight, goldChestBase, goldChestLid,
  ...Object.values(SYMBOL_ART),
];
