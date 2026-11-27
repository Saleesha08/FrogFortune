import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

/** Coverage is tracked on a coarse grid instead of reading pixels back, which keeps scratching smooth on phones. */
const COVERAGE_CELLS = 28;
/** Brush radius as a share of the cover's width. */
const BRUSH = 0.12;

export interface ScratchPoint {
  /** Position inside the cover, 0-1. */
  x: number;
  y: number;
}

export interface UseScratchCardOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** Draws the covering. Called on mount and whenever the canvas is resized. */
  paintCover: (ctx: CanvasRenderingContext2D, size: number) => void;
  /** Scratching allowed right now. */
  enabled: boolean;
  /** Share of the cover (0-1) that has to be scratched before the pad reveals itself. */
  threshold: number;
  onReveal: () => void;
  /** Every stroke: speed 0-1 (for the sound) and where it is (for the flakes). */
  onScratch?: (speed: number, point: ScratchPoint) => void;
  onProgress?: (progress: number) => void;
}

/**
 * Canvas scratching for one round pad. Works with mouse, pen and touch. A single drag can cross
 * from pad to pad, as on a real card: pointer capture is released so each pad gets the moves over it.
 */
export function useScratchCard({ canvasRef, paintCover, enabled, threshold, onReveal, onScratch, onProgress }: UseScratchCardOptions) {
  const cleared = useRef<Uint8Array>(new Uint8Array(COVERAGE_CELLS * COVERAGE_CELLS));
  const inMask = useRef<{ cells: Uint8Array; total: number } | null>(null);
  const last = useRef<{ x: number; y: number; t: number } | null>(null);
  const revealedRef = useRef(false);
  const sizeRef = useRef(0);
  const callbacks = useRef({ onReveal, onScratch, onProgress, paintCover, threshold });
  callbacks.current = { onReveal, onScratch, onProgress, paintCover, threshold };

  // Which coverage cells sit inside the round cover.
  if (!inMask.current) {
    const cells = new Uint8Array(COVERAGE_CELLS * COVERAGE_CELLS);
    let total = 0;
    for (let cy = 0; cy < COVERAGE_CELLS; cy++) {
      for (let cx = 0; cx < COVERAGE_CELLS; cx++) {
        const dx = (cx + 0.5) / COVERAGE_CELLS - 0.5;
        const dy = (cy + 0.5) / COVERAGE_CELLS - 0.5;
        if (dx * dx + dy * dy <= 0.25) {
          cells[cy * COVERAGE_CELLS + cx] = 1;
          total++;
        }
      }
    }
    inMask.current = { cells, total };
  }

  const getContext = () => canvasRef.current?.getContext('2d') ?? null;

  /** Paints the cover at the canvas's current size, keeping what was already scratched. */
  const repaint = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = getContext();
    if (!canvas || !ctx) return;
    const size = canvas.clientWidth;
    if (size === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    sizeRef.current = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, size, size);
    callbacks.current.paintCover(ctx, size);

    ctx.globalCompositeOperation = 'destination-out';
    const cell = size / COVERAGE_CELLS;
    cleared.current.forEach((c, i) => {
      if (!c) return;
      ctx.beginPath();
      ctx.arc(((i % COVERAGE_CELLS) + 0.5) * cell, (Math.floor(i / COVERAGE_CELLS) + 0.5) * cell, cell * 0.9, 0, Math.PI * 2);
      ctx.fill();
    });
  }, [canvasRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let alive = true;
    // Wait for the display font so the cover's lettering isn't drawn in a fallback face.
    document.fonts?.ready.then(() => alive && repaint());
    repaint();
    const observer = new ResizeObserver(() => {
      if (canvas.clientWidth !== sizeRef.current) repaint();
    });
    observer.observe(canvas);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [canvasRef, repaint]);

  const markCleared = (x: number, y: number, radius: number) => {
    const n = COVERAGE_CELLS;
    const r = radius * n;
    const cx = x * n;
    const cy = y * n;
    for (let gy = Math.max(0, Math.floor(cy - r)); gy <= Math.min(n - 1, Math.ceil(cy + r)); gy++) {
      for (let gx = Math.max(0, Math.floor(cx - r)); gx <= Math.min(n - 1, Math.ceil(cx + r)); gx++) {
        const dx = gx + 0.5 - cx;
        const dy = gy + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) cleared.current[gy * n + gx] = 1;
      }
    }
  };

  const progress = (): number => {
    const mask = inMask.current!;
    let count = 0;
    for (let i = 0; i < mask.cells.length; i++) if (mask.cells[i] && cleared.current[i]) count++;
    return count / mask.total;
  };

  const strokeTo = (clientX: number, clientY: number, time: number) => {
    const canvas = canvasRef.current;
    const ctx = getContext();
    if (!canvas || !ctx || revealedRef.current) return;
    const rect = canvas.getBoundingClientRect();
    const size = rect.width;
    const x = (clientX - rect.left) / size;
    const y = (clientY - rect.top) / size;
    const prev = last.current;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = BRUSH * 2 * size;
    ctx.beginPath();
    if (prev) {
      ctx.moveTo(prev.x * size, prev.y * size);
      ctx.lineTo(x * size, y * size);
      ctx.stroke();
    } else {
      ctx.arc(x * size, y * size, BRUSH * size, 0, Math.PI * 2);
      ctx.fill();
    }
    // A few loose crumbs along the edge so the stroke looks scratched, not cut.
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = BRUSH * size * (0.9 + Math.random() * 0.35);
      ctx.beginPath();
      ctx.arc(x * size + Math.cos(a) * d, y * size + Math.sin(a) * d, size * 0.012 + Math.random() * size * 0.01, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mark the coverage grid along the whole segment.
    const from = prev ?? { x, y, t: time };
    const distance = Math.hypot(x - from.x, y - from.y);
    const steps = Math.max(1, Math.ceil(distance / (BRUSH * 0.5)));
    for (let s = 0; s <= steps; s++) {
      markCleared(from.x + ((x - from.x) * s) / steps, from.y + ((y - from.y) * s) / steps, BRUSH);
    }

    const speed = prev ? Math.min(1, distance / Math.max(1, time - prev.t) * 40) : 0.4;
    last.current = { x, y, t: time };
    callbacks.current.onScratch?.(speed, { x, y });

    const done = progress();
    callbacks.current.onProgress?.(done);
    if (done >= callbacks.current.threshold) {
      revealedRef.current = true;
      callbacks.current.onReveal();
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!enabled) return;
    // Let the moves reach whichever pad the finger is over.
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    last.current = null;
    strokeTo(e.clientX, e.clientY, e.timeStamp);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!enabled || (e.buttons & 1) === 0) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    if (events.length > 1) events.forEach((c) => strokeTo(c.clientX, c.clientY, c.timeStamp));
    else strokeTo(e.clientX, e.clientY, e.timeStamp);
  };

  const endStroke = () => {
    last.current = null;
  };

  /** Marks the pad revealed without scratching (Reveal All, or a pad revealed elsewhere). */
  const markRevealed = useCallback(() => {
    revealedRef.current = true;
  }, []);

  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp: endStroke, onPointerLeave: endStroke, onPointerEnter: endStroke, onPointerCancel: endStroke },
    markRevealed,
  };
}
