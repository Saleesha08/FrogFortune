import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type TargetAndTransition } from 'framer-motion';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { FROG_ART, FROG_PROPS, FROG_RIG } from '../../assets';
import { useSound } from '../../hooks/useSound';

export type FrogMood = 'idle' | 'playing' | 'happy' | 'sad' | 'bonus' | 'dance';
type IdleAction = 'none' | 'wink' | 'puff' | 'tongue' | 'tilt' | 'croak' | 'pat';

/** How far the eyelids hang over the eyes by mood: 0 wide open, 1 shut. */
const LID_REST: Record<FrogMood, number> = { idle: 0, playing: 0, happy: 0, sad: 0.42, bonus: 0, dance: 0 };

/** One bar of the dance, in seconds: four beats, the same beat the hands pulse to while cheering. */
const DANCE_SECONDS = 2.4;

/** Eight steps of the bar, half a beat apart; the body, arms and feet all move on them. */
const DANCE_TIMES = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

/**
 * What the arms and feet do on each step, in degrees. Arms turn at the shoulder (outwards and up is
 * negative for its right arm, positive for its left); feet turn at the ankle (toes up is positive
 * for the left foot, negative for the right).
 * Sway left: right arm up, left toes tap. Sway right: left arm up, right toes tap.
 * Hop: both hands in the air, feet dangling. Land, then a little wave and a double tap.
 */
const DANCE_LIMBS = {
  armRight: [0, -80, -20, -10, -40, -150, -60, -25, 0],
  armLeft: [0, 10, 20, 80, 40, 150, 60, 25, 0],
  footLeft: [0, 14, 0, 0, 0, -8, 0, 8, 0],
  footRight: [0, 0, 0, -14, 0, 8, 0, -8, 0],
};

/** The dance, looped: sway left, sway right, a hop, then a bounce. It always faces the player. */
const DANCE_BODY: TargetAndTransition = {
  rotate: [0, -10, 0, 10, 0, 0, 0, 0, 0],
  x: ['0%', '-5%', '0%', '5%', '0%', '0%', '0%', '0%', '0%'],
  y: ['0%', '-2%', '0%', '-2%', '0%', '-16%', '0%', '-5%', '0%'],
  scaleY: [1, 0.95, 1.03, 0.95, 1.03, 1.06, 0.9, 1.03, 1],
  transition: { duration: DANCE_SECONDS, times: DANCE_TIMES, repeat: Infinity, ease: 'easeInOut' },
};

/** The tricks picked at random between flies. The tongue catching a fly comes on its own clock. */
const TRICKS: IdleAction[] = ['wink', 'puff', 'tilt', 'croak', 'pat'];

/** A fly comes by this often while the frog is waiting or the player is scratching. */
const FLY_EVERY_MS = 15000;

/** Length of each idle action in seconds. */
const ACTION_SECONDS: Record<IdleAction, number> = { none: 0, wink: 0.9, puff: 1.5, tongue: 1.8, tilt: 1.8, croak: 0.9, pat: 1.2 };

/** When the tongue starts out, reaches the fly, starts back and is back in, as fractions of the tongue action. */
const TONGUE_TIMES = { start: 0.5, out: 0.56, hold: 0.68, in: 0.8 };

/** Turns "how closed" (0-1) into the lid's scale: the lid starts above the eye and grows down over it. */
const lidScale = (closed: number) => (0.25 + closed * 1.05) / 1.32;

interface FrogMascotProps {
  mood: FrogMood;
  /** Text for the speech bubble; empty hides it. */
  speech?: string;
  /** Turn off the idle routine (e.g. the giant frog in the bonus). */
  still?: boolean;
  className?: string;
}

/**
 * The crowned frog: one picture (FROG_ART.image) brought to life with overlays measured onto it.
 * Eyelids close inside masks shaped like its eyes, its own tongue shoots out to catch flies, and soft
 * magnified copies of the picture make its cheeks, throat and hands swell.
 */
export function FrogMascot({ mood, speech, still = false, className }: FrogMascotProps) {
  const reduceMotion = useReducedMotion();
  const { play } = useSound();
  const [blink, setBlink] = useState(0);
  const [action, setAction] = useState<{ kind: IdleAction; id: number }>({ kind: 'none', id: 0 });
  const lastAction = useRef<IdleAction>('none');
  /** When the next fly is due (performance.now() time). Kept between moods, so the clock carries on. */
  const flyDue = useRef<number | null>(null);

  // Blinking runs on its own clock.
  useEffect(() => {
    if (reduceMotion) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        setBlink((b) => b + 1);
        schedule();
      }, 1800 + Math.random() * 3200);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [reduceMotion]);

  // Idle routine while the frog is waiting: a fly to catch every 15 seconds, and something silly every
  // few seconds in between. A fly missed while it was reacting to a card comes as soon as it's back.
  useEffect(() => {
    if (still || reduceMotion || (mood !== 'idle' && mood !== 'playing')) {
      setAction((a) => (a.kind === 'none' ? a : { kind: 'none', id: a.id + 1 }));
      return;
    }
    flyDue.current ??= performance.now() + FLY_EVERY_MS;
    const longestTrick = Math.max(...TRICKS.map((t) => ACTION_SECONDS[t])) * 1000;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (delay: number) => {
      timer = setTimeout(() => {
        const now = performance.now();
        let kind: IdleAction;
        if (now >= flyDue.current! - 100) {
          kind = 'tongue';
          flyDue.current = now + FLY_EVERY_MS;
        } else {
          const options = TRICKS.filter((a) => a !== lastAction.current);
          kind = options[Math.floor(Math.random() * options.length)];
        }
        lastAction.current = kind;
        setAction((a) => ({ kind, id: a.id + 1 }));
        // Next, a random trick after a pause, unless it couldn't finish before the fly is due: then
        // wait for the fly (but let this action finish first).
        const length = ACTION_SECONDS[kind] * 1000;
        const pause = length + 2600 + Math.random() * 3000;
        const untilFly = flyDue.current! - performance.now();
        schedule(pause + longestTrick + 500 > untilFly ? Math.max(untilFly, length + 500) : pause);
      }, delay);
    };
    schedule(Math.max(800, Math.min(1500, flyDue.current - performance.now())));
    return () => clearTimeout(timer);
  }, [mood, still, reduceMotion]);

  // The occasional sound with an action, quieter than game sounds.
  useEffect(() => {
    if (action.kind === 'croak') play('croak', 0.5);
    else if (action.kind === 'tongue') {
      const timer = setTimeout(() => play('bubble', 0.4), TONGUE_TIMES.in * ACTION_SECONDS.tongue * 1000);
      return () => clearTimeout(timer);
    }
  }, [action, play]);

  useEffect(() => {
    if (mood === 'happy' || mood === 'bonus' || mood === 'dance') play('croak', 0.7);
  }, [mood, play]);

  const kind = still ? 'none' : action.kind;
  const rest = lidScale(LID_REST[mood]);
  const blinkLid: TargetAndTransition = { scaleY: [rest, lidScale(1), rest], transition: { duration: 0.18, times: [0, 0.5, 1] } };
  const winkLid: TargetAndTransition = {
    scaleY: [rest, lidScale(1), lidScale(1), rest],
    transition: { duration: ACTION_SECONDS.wink, times: [0, 0.15, 0.7, 1] },
  };

  // A wink to the player as it lands from the hop, every bar.
  const danceWink: TargetAndTransition = {
    scaleY: [rest, rest, lidScale(1), lidScale(1), rest, rest],
    transition: { duration: DANCE_SECONDS, times: [0, 0.76, 0.8, 0.9, 0.94, 1], repeat: Infinity },
  };

  const dancing = mood === 'dance' && !reduceMotion;
  const cheering = mood === 'happy' || mood === 'bonus' || mood === 'dance';
  const body: TargetAndTransition = (() => {
    if (dancing) return DANCE_BODY;
    // The other poses centre the frog again after a dance (x is only used there).
    const square = { x: '0%' };
    if (mood === 'happy' || mood === 'bonus') {
      return { ...square, y: ['0%', '-14%', '0%', '-8%', '0%'], scaleY: [1, 1.06, 0.92, 1.03, 1], rotate: 0, transition: { duration: 0.9, repeat: Infinity, repeatDelay: 0.5 } };
    }
    if (mood === 'sad') return { ...square, y: '2%', scaleY: 0.96, rotate: -3 };
    if (kind === 'tilt') {
      return { ...square, rotate: [0, -6, -6, 5, 5, 0], y: '0%', scaleY: 1, transition: { duration: ACTION_SECONDS.tilt, times: [0, 0.15, 0.45, 0.6, 0.85, 1] } };
    }
    return { ...square, y: '0%', scaleY: 1, rotate: 0 };
  })();

  const swell = (peaks: number[], duration: number): TargetAndTransition => ({
    scale: [1, ...peaks.flatMap((p) => [p, 1 + (p - 1) * 0.4]).slice(0, -1), 1],
    transition: { duration },
  });

  return (
    <div className={`frog ${className ?? ''}`} data-mood={mood} data-action={kind}>
      <AnimatePresence>
        {speech && (
          <motion.div
            key={speech}
            className="frog__speech"
            initial={{ opacity: 0, scale: 0.6, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 22 }}
          >
            {speech}
          </motion.div>
        )}
      </AnimatePresence>
      <img className="frog__seat" src={FROG_PROPS.seat} alt="" aria-hidden="true" draggable={false} />
      <motion.div className="frog__body" animate={body} style={{ originX: 0.5, originY: 1 }} aria-hidden="true">
        <div className="frog__bob" data-sad={mood === 'sad'}>
          {dancing ? <DancingPuppet /> : <img className="frog__layer" src={FROG_ART.image} alt="" draggable={false} />}

          <AnimatePresence>
            {mood === 'sad' && (
              // Frowning after a loss: the grin fades into a downturned mouth, and back again after.
              <motion.img
                key="frown"
                className="frog__frown"
                src={FROG_ART.frown.image}
                alt=""
                draggable={false}
                style={{ left: `${FROG_ART.frown.left}%`, top: `${FROG_ART.frown.top}%`, width: `${FROG_ART.frown.width}%`, height: `${FROG_ART.frown.height}%` }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
              />
            )}
          </AnimatePresence>

          {kind === 'puff' &&
            [FROG_ART.cheeks.left, FROG_ART.cheeks.right].map((spot, i) => (
              <Swell key={`puff-${action.id}-${i}`} spot={spot} animate={swell([1.28, 1.32], ACTION_SECONDS.puff)} />
            ))}
          {(kind === 'croak' || mood === 'bonus') && (
            <Swell key={`croak-${action.id}-${mood}`} spot={FROG_ART.throat} animate={swell([1.2, 1.24], ACTION_SECONDS.croak)} />
          )}
          {kind === 'tongue' && (
            // The gulp once the fly is in.
            <Swell
              key={`gulp-${action.id}`}
              spot={FROG_ART.throat}
              animate={{
                scale: [1, 1, 1.2, 1.06, 1],
                transition: { duration: ACTION_SECONDS.tongue, times: [0, TONGUE_TIMES.in, TONGUE_TIMES.in + 0.08, TONGUE_TIMES.in + 0.16, 1] },
              }}
            />
          )}
          {(kind === 'pat' || (cheering && !dancing)) &&
            // Patting its belly: the hands swell in turn, left then right. (While dancing, the puppet's
            // own hands pulse instead: these are copies of the still picture.)
            [FROG_ART.hands.left, FROG_ART.hands.right].map((spot, i) => (
              <Swell
                key={`pat-${action.id}-${mood}-${i}`}
                spot={spot}
                animate={
                  cheering
                    ? { scale: [1, 1.14, 1], transition: { duration: 0.6, repeat: Infinity, repeatDelay: 0.6, delay: i * 0.6 } }
                    : { scale: [1, 1.16, 1, 1.16, 1], transition: { duration: ACTION_SECONDS.pat - 0.3, delay: i * 0.3 } }
                }
              />
            ))}

          <Eyelid eye={FROG_ART.eyes.left} rest={rest} animate={blinkLid} id={`l-${blink}-${mood}`} />
          <Eyelid
            eye={FROG_ART.eyes.right}
            rest={rest}
            animate={dancing ? danceWink : kind === 'wink' ? winkLid : blinkLid}
            id={dancing ? 'dance-wink' : kind === 'wink' ? `wink-${action.id}` : `r-${blink}-${mood}`}
          />

          {kind === 'tongue' && <Tongue key={`tongue-${action.id}`} />}

          {FROG_ART.sparkles.map(([x, y], i) => (
            <span key={i} className="frog__sparkle" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.9}s` }} />
          ))}
        </div>
      </motion.div>
      {dancing && <MusicNotes />}
    </div>
  );
}

type RigPiece = (typeof FROG_RIG.arms)['left'];

/** The frog as a puppet while it dances: its arms swing from the shoulders and its feet tap at the ankles. */
function DancingPuppet() {
  /** A hand pulsing on the beat, inside its arm so it swings with it. `beat` staggers the two hands. */
  const hand = (piece: RigPiece, spot: Spot, beat: number) => (
    <Swell
      image={piece.image}
      aspect={piece.width / piece.height}
      spot={{ x: ((spot.x - piece.left) / piece.width) * 100, y: ((spot.y - piece.top) / piece.height) * 100, r: (spot.r / piece.width) * 100 }}
      animate={{ scale: [1, 1.14, 1], transition: { duration: DANCE_SECONDS / 4, repeat: Infinity, repeatDelay: DANCE_SECONDS / 4, delay: (beat * DANCE_SECONDS) / 4 } }}
    />
  );
  const limb = (piece: RigPiece, angles: number[], pulse?: ReactNode) => (
    <motion.div
      className="frog__limb"
      style={{ left: `${piece.left}%`, top: `${piece.top}%`, width: `${piece.width}%`, height: `${piece.height}%`, originX: piece.originX, originY: piece.originY }}
      initial={{ rotate: 0 }}
      animate={{ rotate: angles }}
      transition={{ duration: DANCE_SECONDS, times: DANCE_TIMES, repeat: Infinity, ease: 'easeInOut' }}
    >
      <img src={piece.image} alt="" draggable={false} />
      {pulse}
    </motion.div>
  );
  // Feet go over the body, and arms over everything, as in the picture.
  return (
    <>
      <img className="frog__layer" src={FROG_RIG.body} alt="" draggable={false} />
      {limb(FROG_RIG.feet.left, DANCE_LIMBS.footLeft)}
      {limb(FROG_RIG.feet.right, DANCE_LIMBS.footRight)}
      {limb(FROG_RIG.arms.left, DANCE_LIMBS.armLeft, hand(FROG_RIG.arms.left, FROG_ART.hands.left, 0))}
      {limb(FROG_RIG.arms.right, DANCE_LIMBS.armRight, hand(FROG_RIG.arms.right, FROG_ART.hands.right, 1))}
    </>
  );
}

/** Where the notes start (percent of the frog), which way they drift, and when, one per beat. */
const NOTES = [
  { left: 14, top: 34, dx: '-60%' },
  { left: 80, top: 24, dx: '70%' },
  { left: 24, top: 12, dx: '-40%' },
  { left: 74, top: 46, dx: '50%' },
];

/** Gold music notes drifting up around the frog while it dances. Outside the body, so they don't sway with it. */
function MusicNotes() {
  return NOTES.map((note, i) => (
    <span
      key={i}
      className="frog__note"
      style={{ left: `${note.left}%`, top: `${note.top}%`, animationDelay: `${(i * DANCE_SECONDS) / 4}s`, '--dx': note.dx } as CSSProperties}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24">
        {i % 2 ? (
          <>
            <path d="M9 18V6l12-2.5V16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
            <circle cx="5.6" cy="18" r="3.4" fill="currentColor" />
            <circle cx="17.6" cy="16" r="3.4" fill="currentColor" />
          </>
        ) : (
          <>
            <path d="M14 17V4c2 1 4.5 2.5 5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="10.6" cy="17.4" r="3.6" fill="currentColor" />
          </>
        )}
      </svg>
    </span>
  ));
}

type Spot = { x: number; y: number; r: number };

interface SwellProps {
  /** Centre and radius, in percent of the picture's width and height. */
  spot: Spot;
  animate: TargetAndTransition;
  /** The picture to copy: the frog's, or a piece of the dancing puppet. */
  image?: string;
  /** Width over height of that picture, so the swelling stays round on one that isn't square. */
  aspect?: number;
}

/** A soft-edged, magnified copy of part of the picture: makes that spot swell without cutting the art up. */
function Swell({ spot, animate, image = FROG_ART.image, aspect = 1 }: SwellProps) {
  const mask = `radial-gradient(ellipse ${spot.r}% ${spot.r * aspect}% at ${spot.x}% ${spot.y}%, #000 50%, transparent 100%)`;
  const style: CSSProperties = {
    backgroundImage: `url(${image})`,
    maskImage: mask,
    WebkitMaskImage: mask,
    transformOrigin: `${spot.x}% ${spot.y}%`,
  };
  return <motion.div className="frog__swell" style={style} initial={{ scale: 1 }} animate={animate} />;
}

type Eye = (typeof FROG_ART.eyes)['left'];

/** An eyelid that slides down inside a mask shaped exactly like the eye, along the tilt of the head. */
function Eyelid({ eye, rest, animate, id }: { eye: Eye; rest: number; animate: TargetAndTransition; id: string }) {
  const mask = `url(${eye.mask})`;
  return (
    <div
      className="frog__eye"
      style={{ left: `${eye.left}%`, top: `${eye.top}%`, width: `${eye.width}%`, height: `${eye.height}%`, maskImage: mask, WebkitMaskImage: mask }}
    >
      <div className="frog__lid-aim" style={{ rotate: `${FROG_ART.headTiltDeg}deg` }}>
        <motion.svg key={id} className="frog__lid" viewBox="0 0 100 100" preserveAspectRatio="none" initial={{ scaleY: rest }} animate={animate}>
          <defs>
            <linearGradient id="frog-lid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#a6ec4c" />
              <stop offset="0.7" stopColor="#63cc2e" />
              <stop offset="1" stopColor="#3fa424" />
            </linearGradient>
          </defs>
          <path d="M0 0 H100 V84 Q50 100 0 84 Z" fill="url(#frog-lid)" />
          <path d="M0 84 Q50 100 100 84" fill="none" stroke="#2a6e18" strokeWidth="3.5" />
          <path d="M14 70 Q50 82 86 70" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="2.5" />
        </motion.svg>
      </div>
    </div>
  );
}

/**
 * A fly buzzes in and hovers off to the frog's right; its own tongue shoots out to it, and brings it
 * back into the mouth.
 */
function Tongue() {
  const { image, root, angleDeg, width, height, reach } = FROG_ART.tongue;
  const { start, out, hold, in: back } = TONGUE_TIMES;
  const aim = (angleDeg * Math.PI) / 180;
  const tip = { x: root.x + reach * Math.cos(aim), y: root.y + reach * Math.sin(aim) };
  // Out fast, a moment holding the fly, then back in; the fly rides the tip back with the same easing.
  const shoot = ['easeOut', 'linear', 'easeIn', 'linear'] as const;
  // How far out the tongue is (0-1). The tongue in the picture's mouth is hidden for as long as it's out.
  const extended = useMotionValue(0);
  const mouthEmpty = useTransform(extended, [0, 0.08], [0, 1]);
  const mouth = FROG_ART.mouthEmpty;
  return (
    <>
      <motion.img
        className="frog__mouth"
        src={mouth.image}
        alt=""
        draggable={false}
        style={{ left: `${mouth.left}%`, top: `${mouth.top}%`, width: `${mouth.width}%`, height: `${mouth.height}%`, opacity: mouthEmpty }}
      />
      {/* Turned on its own wrapper: stretching and turning on one element would skew it. */}
      <div className="frog__tongue" style={{ left: `${root.x}%`, top: `${root.y - height / 2}%`, width: `${width}%`, height: `${height}%`, transformOrigin: '0% 50%', rotate: `${angleDeg}deg` }}>
        <motion.img
          src={image}
          alt=""
          draggable={false}
          style={{ scaleX: extended, originX: 0, originY: 0.5 }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: [0, 0, 1, 1, 0, 0] }}
          transition={{ duration: ACTION_SECONDS.tongue, times: [0, start, out, hold, back, 1], ease: ['linear', ...shoot] }}
        />
      </div>
      <motion.img
        className="frog__fly"
        src={FROG_PROPS.fly}
        alt=""
        initial={{ left: '118%', top: '8%', scale: 1 }}
        animate={{
          // In from the top right, then hovering just beyond where the tongue reaches.
          left: ['118%', '106%', '98%', `${tip.x + 1.5}%`, `${tip.x}%`, `${tip.x}%`, `${root.x}%`, `${root.x}%`],
          top: ['8%', '24%', '36%', `${tip.y - 3}%`, `${tip.y}%`, `${tip.y}%`, `${root.y}%`, `${root.y}%`],
          // Shrinks into the mouth rather than fading: an opacity fade here ran ahead of these times.
          scale: [1, 1, 1, 1, 0.75, 0.75, 0, 0],
          rotate: [0, 15, -10, 8, 0, 0, 0, 0],
        }}
        transition={{ duration: ACTION_SECONDS.tongue, times: [0, 0.2, 0.34, start, out, hold, back, 1], ease: ['easeInOut', 'easeInOut', 'easeInOut', ...shoot] }}
      />
    </>
  );
}
