import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { SYMBOL_ART, FX_ART } from '../../assets';
import { GAME_CONFIG, SYMBOLS } from '../../game/gameConfig';
import { isBigWin } from '../../game/gameLogic';
import { useCountUp } from '../../hooks/useCountUp';
import { useGameState } from '../../hooks/useGameState';
import { useSound } from '../../hooks/useSound';
import { formatMoney, formatMultiplier } from '../../utils/money';
import { CoinShower } from '../Effects/CoinShower';
import { Confetti } from '../Effects/Confetti';

/** The WIN box in the controls bar. */
export function WinDisplay() {
  const { store } = useGameState();
  const { state, round, currency } = store;
  const showResult = round !== null && (state === 'RESULT' || state === 'GAME_OVER');
  const target = showResult ? round.totalWin : 0;
  const amount = useCountUp(target, { durationMs: 1400, animate: showResult });

  let text: string;
  if (showResult) text = round.totalWin > 0 ? formatMoney(amount, currency) : 'No win';
  else if (state === 'PLAYING' || state === 'REVEALING') text = 'Good luck!';
  else if (state === 'BONUS') text = 'Royal Pond!';
  else text = formatMoney(0, currency);

  return (
    <div className="win-display" data-win={showResult && round.totalWin > 0} aria-live="polite">
      <span className="win-display__label">Win</span>
      <span className="win-display__value" data-testid="win">
        {text}
      </span>
    </div>
  );
}

/** Over the card when it's finished: what won, coins, and the big-win splash. Stays up a few seconds. */
export function WinBanner() {
  const { store } = useGameState();
  const { play } = useSound();
  const { state, round, currency } = store;
  const [shown, setShown] = useState<string | null>(null);

  // Celebrate once per card, when its result comes in.
  const resultRound = state === 'RESULT' ? round : null;
  useEffect(() => {
    if (!resultRound) return;
    if (resultRound.totalWin <= 0) {
      play('lose', 0.8);
      return;
    }
    play(isBigWin(resultRound.totalWin, resultRound.bet, GAME_CONFIG.bigWinMultiplier) ? 'bigWin' : 'win');
    setShown(resultRound.roundId);
  }, [resultRound, play]);

  const won = round !== null && shown === round.roundId;
  const big = won && isBigWin(round.totalWin, round.bet, GAME_CONFIG.bigWinMultiplier);

  // The banner outlives the RESULT state (the round settles behind it), so it keeps its own timer.
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), big ? 4800 : 3200);
    return () => clearTimeout(timer);
  }, [shown, big]);

  // A new card clears the old celebration.
  useEffect(() => {
    if (state === 'PLAYING') setShown(null);
  }, [state]);
  const amount = useCountUp(won ? round.totalWin : 0, { durationMs: 1600, animate: won });

  return (
    <>
      <AnimatePresence>
        {won && (
          <motion.button
            type="button"
            key={`banner-${round.roundId}`}
            className="win-banner"
            data-big={big}
            onClick={() => setShown(null)}
            aria-label="Close"
            initial={{ opacity: 0, scale: 0.5, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -10 }}
            transition={{ type: 'spring', stiffness: 300, damping: 18 }}
          >
            <span className="win-banner__rays" aria-hidden="true" />
            <span className="win-banner__title">{big ? 'BIG WIN!' : 'YOU WIN!'}</span>
            <span className="win-banner__amount">{formatMoney(amount, currency)}</span>
            <span className="win-banner__lines">
              {round.wins.map((w) => (
                <span key={w.symbol} className="win-banner__line">
                  <img src={SYMBOL_ART[w.symbol]} alt="" />
                  {SYMBOLS[w.symbol].name} · {formatMultiplier(w.multiplier)}
                </span>
              ))}
              {round.bonus && (
                <span className="win-banner__line">
                  <img src={FX_ART.goldChestBase} alt="" />
                  Royal Pond · {formatMultiplier(round.bonus.multiplier)}
                </span>
              )}
            </span>
          </motion.button>
        )}
      </AnimatePresence>
      {won && <CoinShower key={`coins-${round.roundId}`} count={big ? 26 : 12} />}
      {big && <Confetti key={`confetti-${round.roundId}`} />}
    </>
  );
}
