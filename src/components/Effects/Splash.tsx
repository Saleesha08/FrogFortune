import { motion } from 'framer-motion';
import { useMemo, type CSSProperties } from 'react';

/** Water splash: two rings and a spray of droplets. Mount it with a fresh key to replay. */
export function Splash({ gold = false }: { gold?: boolean }) {
  // Droplet paths are in percent of the splash box (see .splash__drop).
  const drops = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => {
        const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
        const distance = 30 + Math.random() * 18;
        return {
          '--dx': (Math.cos(angle) * distance).toFixed(1),
          '--dy': (Math.sin(angle) * distance * 0.7).toFixed(1),
          '--size': `${(4 + Math.random() * 4).toFixed(1)}cqw`,
          '--delay': `${(Math.random() * 0.06).toFixed(2)}s`,
        } as CSSProperties;
      }),
    [],
  );

  return (
    <div className="splash" data-gold={gold} aria-hidden="true">
      <motion.span
        className="splash__ring"
        initial={{ scale: 0.3, opacity: 0.9 }}
        animate={{ scale: 1.5, opacity: 0 }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
      />
      <motion.span
        className="splash__ring splash__ring--inner"
        initial={{ scale: 0.2, opacity: 0.8 }}
        animate={{ scale: 1.05, opacity: 0 }}
        transition={{ duration: 0.55, ease: 'easeOut', delay: 0.08 }}
      />
      {drops.map((style, i) => (
        <span key={i} className="splash__drop" style={style} />
      ))}
    </div>
  );
}
