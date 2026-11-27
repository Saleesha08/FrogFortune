import { useEffect, useRef } from 'react';

const COLOURS = ['#ffd84d', '#ff4fa3', '#7cf05a', '#33e0e8', '#a86bff', '#ffffff', '#ff9f1c'];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  angle: number;
  colour: string;
  round: boolean;
}

/** A burst of confetti over the whole screen, drawn on one canvas. Mount with a new key to fire again. */
export function Confetti({ pieces = 140, durationMs = 3800 }: { pieces?: number; durationMs?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;

    // Two cannons at the bottom corners plus a sprinkle from the top.
    const list: Piece[] = Array.from({ length: pieces }, (_, i) => {
      const fromTop = i % 3 === 0;
      const left = i % 2 === 0;
      return {
        x: fromTop ? Math.random() * w : left ? -10 : w + 10,
        y: fromTop ? -20 - Math.random() * h * 0.3 : h * 0.85,
        vx: fromTop ? (Math.random() - 0.5) * 2 : (left ? 1 : -1) * (4 + Math.random() * 7),
        vy: fromTop ? 1 + Math.random() * 2 : -(9 + Math.random() * 9),
        size: 6 + Math.random() * 8,
        spin: (Math.random() - 0.5) * 0.4,
        angle: Math.random() * Math.PI,
        colour: COLOURS[i % COLOURS.length],
        round: Math.random() < 0.25,
      };
    });

    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);
      const fade = Math.max(0, 1 - Math.max(0, elapsed - durationMs * 0.7) / (durationMs * 0.3));
      ctx.globalAlpha = fade;
      for (const p of list) {
        p.vy += 0.25;
        p.vx *= 0.99;
        p.vy = Math.min(p.vy, 5);
        p.x += p.vx + Math.sin(elapsed / 300 + p.angle) * 0.6;
        p.y += p.vy;
        p.angle += p.spin;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.colour;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, (p.size / 2) * Math.abs(Math.cos(p.angle * 2)) + 1);
        }
        ctx.restore();
      }
      if (elapsed < durationMs) frame = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [pieces, durationMs]);

  return <canvas ref={canvasRef} className="confetti" aria-hidden="true" />;
}
