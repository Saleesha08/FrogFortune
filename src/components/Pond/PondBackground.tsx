import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState, type CSSProperties } from 'react';
import { BACKGROUNDS } from '../../assets';

/** Cosmetic randomness for scenery only. */
const rnd = (min: number, max: number) => min + Math.random() * (max - min);

/** Scenery positions, picked once per mount. */
function useScatter<T>(count: number, make: (i: number) => T): T[] {
  const [items] = useState(() => Array.from({ length: count }, (_, i) => make(i)));
  return items;
}

/**
 * The pond behind everything: water, light, bubbles, fireflies, ripples and the odd dragonfly.
 * In royal mode (the bonus) the pond darkens, the water glows gold and the bubbles race up.
 */
export function PondBackground({ royal = false }: { royal?: boolean }) {
  const reduceMotion = useReducedMotion();

  const bubbles = useScatter(16, () => ({
    '--x': `${rnd(2, 98)}%`,
    '--size': `${rnd(6, 22)}px`,
    '--dur': `${rnd(9, 18)}s`,
    '--delay': `${-rnd(0, 18)}s`,
    '--drift': `${rnd(-30, 30)}px`,
  }));
  const fireflies = useScatter(14, () => ({
    '--x': `${rnd(2, 98)}%`,
    '--y': `${rnd(4, 70)}%`,
    '--dur': `${rnd(6, 12)}s`,
    '--delay': `${-rnd(0, 12)}s`,
    '--dx': `${rnd(-60, 60)}px`,
    '--dy': `${rnd(-40, 40)}px`,
  }));
  const ripples = useScatter(5, (i) => ({
    '--x': `${[14, 82, 30, 70, 50][i]}%`,
    '--y': `${[30, 24, 78, 70, 92][i]}%`,
    '--delay': `${-i * 1.7}s`,
  }));
  const sparkles = useScatter(10, () => ({
    '--x': `${rnd(3, 97)}%`,
    '--y': `${rnd(5, 95)}%`,
    '--delay': `${-rnd(0, 4)}s`,
    '--size': `${rnd(8, 16)}px`,
  }));

  return (
    <div className="pond" data-royal={royal} aria-hidden="true">
      <img className="pond__image" src={BACKGROUNDS.pond} alt="" draggable={false} />
      <div className="pond__caustics" />
      {!reduceMotion && (
        <>
          {ripples.map((style, i) => (
            <span key={`r${i}`} className="pond__ripple" style={style as CSSProperties} />
          ))}
          {bubbles.map((style, i) => (
            <span key={`b${i}`} className="pond__bubble" style={style as CSSProperties} />
          ))}
          {fireflies.map((style, i) => (
            <span key={`f${i}`} className="pond__firefly" style={style as CSSProperties} />
          ))}
          {sparkles.map((style, i) => (
            <span key={`s${i}`} className="pond__sparkle" style={style as CSSProperties} />
          ))}
          <Dragonflies />
        </>
      )}
      <motion.div className="pond__royal" initial={false} animate={{ opacity: royal ? 1 : 0 }} transition={{ duration: 1.2 }} />
    </div>
  );
}

interface Flight {
  id: number;
  fromLeft: boolean;
  top: number;
  wobble: number;
  scale: number;
  duration: number;
}

/** A dragonfly zips across now and then, one at a time. */
function Dragonflies() {
  const [flight, setFlight] = useState<Flight | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let id = 0;
    const launch = () => {
      const duration = rnd(5, 8);
      setFlight({ id: ++id, fromLeft: Math.random() < 0.5, top: rnd(6, 60), wobble: rnd(4, 10), scale: rnd(0.7, 1.15), duration });
      timer = setTimeout(launch, (duration + rnd(5, 11)) * 1000);
    };
    timer = setTimeout(launch, 3000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <AnimatePresence>
      {flight && (
        <motion.img
          key={flight.id}
          className="pond__dragonfly"
          src={BACKGROUNDS.ambientDragonfly}
          alt=""
          style={{ top: `${flight.top}%`, scale: flight.scale, rotate: flight.fromLeft ? 62 : -62 }}
          initial={{ left: flight.fromLeft ? '-10%' : '110%' }}
          animate={{
            left: flight.fromLeft ? ['-10%', '30%', '45%', '45%', '110%'] : ['110%', '70%', '55%', '55%', '-10%'],
            y: [0, -flight.wobble * 6, flight.wobble * 3, flight.wobble * 3, -flight.wobble * 8],
          }}
          transition={{ duration: flight.duration, times: [0, 0.35, 0.5, 0.65, 1], ease: 'easeInOut' }}
          onAnimationComplete={() => setFlight(null)}
        />
      )}
    </AnimatePresence>
  );
}
