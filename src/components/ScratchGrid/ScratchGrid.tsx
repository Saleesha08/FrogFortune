import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo } from 'react';
import { GAME_CONFIG, GRID_SIZE } from '../../game/gameConfig';
import { evaluateGrid, winningCells } from '../../game/gameLogic';
import { useGameState } from '../../hooks/useGameState';
import { ScratchCard } from '../ScratchCard/ScratchCard';

const EMPTY_CARD = Array<null>(GRID_SIZE).fill(null);

/** The 3 × 3 card. Owns Reveal All's pad-by-pad uncovering and the win highlights. */
export function ScratchGrid() {
  const { store, actions } = useGameState();
  const { state, round, revealed, autoReveal } = store;
  const { revealPad } = actions;

  const interactive = state === 'PLAYING';
  const finished = state === 'RESULT' || state === 'BONUS' || state === 'GAME_OVER';

  const highlighted = useMemo(() => {
    if (!round || !finished) return null;
    return winningCells(evaluateGrid(round.grid, round.bet));
  }, [round, finished]);

  // Reveal All: uncover what's left one pad at a time. Runs once when it starts, not on each reveal.
  const revealing = state === 'REVEALING';
  useEffect(() => {
    if (!autoReveal || !revealing) return;
    const remaining = revealed.flatMap((r, i) => (r ? [] : [i]));
    const timers = remaining.map((index, n) => setTimeout(() => revealPad(index), n * GAME_CONFIG.timings.revealAllStaggerMs));
    return () => timers.forEach(clearTimeout);
  }, [autoReveal, revealing]);

  const onReveal = useCallback((index: number) => revealPad(index), [revealPad]);

  const cells = round ? round.grid : EMPTY_CARD;
  const hasWin = Boolean(highlighted && highlighted.size > 0);

  return (
    <div className="board" data-state={state} data-has-win={hasWin}>
      <div className="board__frame" aria-hidden="true" />
      <div className="board__grid" role="group" aria-label="Scratch card">
        {cells.map((symbol, index) => (
          <ScratchCard
            key={`${round?.roundId ?? 'empty'}-${index}`}
            index={index}
            symbol={symbol}
            revealed={round ? revealed[index] : false}
            interactive={interactive}
            highlight={highlighted ? (highlighted.has(index) ? 'win' : hasWin ? 'dim' : null) : null}
            onReveal={onReveal}
          />
        ))}
      </div>
      <AnimatePresence>
        {(state === 'READY' || state === 'IDLE') && !round && (
          <motion.div
            className="board__prompt"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
          >
            <span className="board__prompt-title">Choose your bet</span>
            <span className="board__prompt-text">then press PLAY to buy a card</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
