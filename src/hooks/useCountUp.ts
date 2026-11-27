import { useEffect, useRef, useState } from 'react';

/** Animates a number from its previous value to `target`. Jumps straight there when `animate` is false. */
export function useCountUp(target: number, { durationMs = 1200, animate = true } = {}): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);

  useEffect(() => {
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - t) ** 3;
      const next = origin + (target - origin) * eased;
      setValue(next);
      from.current = next;
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, animate, durationMs]);

  return value;
}
