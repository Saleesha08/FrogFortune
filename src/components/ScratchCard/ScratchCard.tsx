import { motion, type TargetAndTransition } from 'framer-motion';
import { memo, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { BACKGROUNDS, SYMBOL_ART } from '../../assets';
import { GAME_CONFIG, SYMBOLS } from '../../game/gameConfig';
import type { SymbolId } from '../../game/gameTypes';
import { useScratchCard, type ScratchPoint } from '../../hooks/useScratchCard';
import { useSound } from '../../hooks/useSound';
import { Splash } from '../Effects/Splash';
import { paintCover } from './coverPainter';

/** How each symbol makes its entrance when its pad is uncovered. */
const REVEAL_MOTION: Record<SymbolId, TargetAndTransition> = {
  greenFrog: { y: ['0%', '-18%', '0%', '-7%', '0%'], scale: [0.5, 1.1, 0.94, 1.04, 1], transition: { duration: 0.7 } },
  goldenFrog: { scale: [0.3, 1.3, 0.95, 1], rotate: [-25, 12, -4, 0], transition: { duration: 0.8 } },
  chest: { scale: [0.4, 1.18, 1], rotate: [0, -8, 8, -4, 0], y: ['10%', '-6%', '0%'], transition: { duration: 0.75 } },
  pinkLily: { scale: [0, 1.12, 1], rotate: [-120, 12, 0], transition: { duration: 0.75 } },
  dragonfly: { x: ['-30%', '8%', '0%'], y: ['12%', '-8%', '0%'], rotate: [-25, 8, 0], scale: [0.5, 1.06, 1], transition: { duration: 0.7 } },
  rainbowLily: { scale: [0, 1.25, 1], rotate: [0, 300, 360], transition: { duration: 0.9 } },
};

interface Flake {
  id: number;
  x: number;
  y: number;
}

export interface ScratchCardProps {
  index: number;
  /** Null while there is no card yet: the pad shows only its cover. */
  symbol: SymbolId | null;
  revealed: boolean;
  interactive: boolean;
  highlight: 'win' | 'dim' | null;
  onReveal: (index: number) => void;
}

/** One lily pad: the symbol underneath and a canvas covering the player scratches away. */
export const ScratchCard = memo(function ScratchCard({ index, symbol, revealed, interactive, highlight, onReveal }: ScratchCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { play, scratch } = useSound();
  const [flakes, setFlakes] = useState<Flake[]>([]);
  const flakeClock = useRef(0);
  const flakeId = useRef(0);

  const paint = useCallback((ctx: CanvasRenderingContext2D, size: number) => paintCover(ctx, size, index), [index]);

  const handleScratch = useCallback(
    (speed: number, point: ScratchPoint) => {
      scratch(speed);
      const now = performance.now();
      if (now - flakeClock.current < 55) return;
      flakeClock.current = now;
      const id = ++flakeId.current;
      setFlakes((list) => [...list.slice(-8), { id, x: point.x, y: point.y }]);
      setTimeout(() => setFlakes((list) => list.filter((f) => f.id !== id)), 650);
    },
    [scratch],
  );

  const { handlers, markRevealed } = useScratchCard({
    canvasRef,
    paintCover: paint,
    enabled: interactive && !revealed,
    threshold: GAME_CONFIG.revealThreshold,
    onReveal: () => onReveal(index),
    onScratch: handleScratch,
  });

  // Uncovered by Reveal All or by scratching: stop taking strokes and make a splash.
  const wasRevealed = useRef(revealed);
  useEffect(() => {
    if (!revealed || wasRevealed.current) return;
    wasRevealed.current = true;
    markRevealed();
    play('splash', 0.55);
    if (symbol === 'goldenFrog') play('coin', 0.7);
    else if (symbol === 'rainbowLily') play('bubble', 0.8);
  }, [revealed, symbol, markRevealed, play]);

  const label = symbol && revealed ? SYMBOLS[symbol].name : `Pad ${index + 1}, covered`;

  return (
    <motion.div
      className="pad"
      data-revealed={revealed}
      data-highlight={highlight ?? undefined}
      data-interactive={interactive && !revealed}
      data-symbol={revealed ? symbol ?? undefined : undefined}
      style={{ '--i': index } as CSSProperties}
      initial={{ scale: 0.4, opacity: 0, rotate: -12 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18, delay: index * 0.05 }}
      role="img"
      aria-label={label}
    >
      <div className="pad__float">
        <img className="pad__tile" src={BACKGROUNDS.padTile} alt="" draggable={false} />
        <div className="pad__window">
          {symbol && (
            // Keeps the symbol inside the window's gold ring however it pops, bounces or swells.
            <div className="pad__clip">
              <motion.img
                className="pad__symbol"
                src={SYMBOL_ART[symbol]}
                alt=""
                draggable={false}
                initial={false}
                animate={revealed ? REVEAL_MOTION[symbol] : undefined}
              />
            </div>
          )}
          <motion.canvas
            ref={canvasRef}
            className="pad__cover"
            {...handlers}
            initial={false}
            animate={revealed ? { opacity: 0, scale: 1.18 } : { opacity: 1, scale: 1 }}
            transition={{ duration: revealed ? 0.35 : 0 }}
          />
          {flakes.map((f) => (
            <span key={f.id} className="pad__flake" style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%` }} />
          ))}
        </div>
        {revealed && <Splash key="splash" gold={symbol === 'goldenFrog'} />}
      </div>
    </motion.div>
  );
});
