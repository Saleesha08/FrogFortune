import { motion } from 'framer-motion';
import { useEffect, useMemo } from 'react';
import { FX_ART } from '../../assets';
import { useSound } from '../../hooks/useSound';

/** Golden coins floating up from the card after a win. More coins for bigger wins. */
export function CoinShower({ count = 14 }: { count?: number }) {
  const { play } = useSound();
  const coins = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: 20 + Math.random() * 60,
        drift: (Math.random() - 0.5) * 30,
        rise: 55 + Math.random() * 40,
        delay: Math.random() * 0.9,
        size: 26 + Math.random() * 22,
        spin: Math.random() < 0.5 ? 1 : -1,
      })),
    [count],
  );

  useEffect(() => {
    // A few coin chimes, not one per coin.
    const timers = [0, 220, 480, 760].slice(0, Math.max(1, Math.round(count / 6))).map((t) => setTimeout(() => play('coin', 0.5), t));
    return () => timers.forEach(clearTimeout);
  }, [count, play]);

  return (
    <div className="coin-shower" aria-hidden="true">
      {coins.map((c, i) => (
        <motion.img
          key={i}
          src={FX_ART.coin}
          alt=""
          className="coin-shower__coin"
          style={{ left: `${c.x}%`, width: c.size, height: c.size }}
          initial={{ y: '0vh', x: 0, opacity: 0, rotateY: 0, scale: 0.6 }}
          animate={{ y: `-${c.rise}vh`, x: c.drift * 3, opacity: [0, 1, 1, 0], rotateY: 720 * c.spin, scale: 1 }}
          transition={{ duration: 2.2, delay: c.delay, ease: 'easeOut', opacity: { duration: 2.2, delay: c.delay, times: [0, 0.1, 0.7, 1] } }}
        />
      ))}
    </div>
  );
}
