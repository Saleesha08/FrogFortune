import { AnimatePresence, motion } from 'framer-motion';
import { CircleHelp, Loader2, Minus, Plus, Repeat } from 'lucide-react';
import { useEffect } from 'react';
import { useAutoPlay } from '../../hooks/useAutoPlay';
import { betLevels, canStart, useGameState } from '../../hooks/useGameState';
import { useSound } from '../../hooks/useSound';
import { formatMoney } from '../../utils/money';
import { WinDisplay } from '../WinDisplay/WinDisplay';

export function GameControls({ onOpenHelp, onOpenAuto }: { onOpenHelp: () => void; onOpenAuto: () => void }) {
  const { store, actions } = useGameState();
  const { play } = useSound();
  const auto = useAutoPlay();
  const { state, bet, currency, pending, session, balance } = store;

  const betweenRounds = state === 'READY' || state === 'GAME_OVER';
  const levels = betLevels(store);
  const betIndex = levels.indexOf(bet);
  // The bet can't change mid-card, or while autobet is running.
  const betLocked = !betweenRounds || pending !== null || auto.running;
  const maxWin = session?.maxWinMultiplier ? bet * session.maxWinMultiplier : null;
  const short = betweenRounds && pending === null && balance < bet;

  const step = (direction: -1 | 1) => {
    play('click');
    actions.changeBet(direction);
  };

  // Why autobet stopped, shown briefly above the controls.
  const { stopReason, clearReason } = auto;
  useEffect(() => {
    if (!stopReason) return;
    const timer = setTimeout(clearReason, 4500);
    return () => clearTimeout(timer);
  }, [stopReason, clearReason]);

  const primary = (() => {
    // While autobet runs, the big button stops it.
    if (auto.running)
      return {
        label: 'Stop',
        sub: auto.remaining === null ? 'autobet' : `${auto.remaining} left`,
        disabled: false,
        busy: false,
        onClick: () => {
          play('click');
          auto.stop();
        },
      };
    if (pending === 'start') return { label: 'Buying', sub: 'your card', disabled: true, busy: true, onClick: undefined };
    if (state === 'PLAYING') return { label: 'Reveal', sub: 'all pads', disabled: false, busy: false, onClick: actions.revealAll };
    if (state === 'REVEALING' || state === 'RESULT' || state === 'BONUS' || pending === 'complete')
      return { label: 'Play', sub: 'card in play', disabled: true, busy: false, onClick: undefined };
    if (state === 'IDLE') return { label: 'Play', sub: 'loading', disabled: true, busy: true, onClick: undefined };
    return {
      label: 'Play',
      // The bet already shows in the stepper beside the button.
      sub: short ? 'balance too low' : '',
      disabled: !canStart(store),
      busy: false,
      onClick: () => {
        play('click');
        actions.start();
      },
    };
  })();

  return (
    <footer className="controls">
      <div className="controls__side controls__side--left">
        <button type="button" className="icon-button icon-button--small controls__help" onClick={onOpenHelp} aria-label="How to play" title="How to play">
          <CircleHelp size={20} strokeWidth={2.4} />
        </button>
        <div className="bet" data-locked={betLocked}>
          <span className="bet__label">Bet</span>
          <div className="bet__stepper">
            <button type="button" className="bet__button" onClick={() => step(-1)} disabled={betLocked || betIndex <= 0} aria-label="Lower bet">
              <Minus size={18} strokeWidth={3} />
            </button>
            <span className="bet__value" data-testid="bet">
              {formatMoney(bet, currency)}
            </span>
            <button type="button" className="bet__button" onClick={() => step(1)} disabled={betLocked || betIndex >= levels.length - 1} aria-label="Raise bet">
              <Plus size={18} strokeWidth={3} />
            </button>
          </div>
          {maxWin !== null && <span className="bet__hint">Win up to {formatMoney(maxWin, currency)}</span>}
        </div>
      </div>

      <motion.button
        type="button"
        className="play-button"
        data-mode={auto.running ? 'stop' : state === 'PLAYING' ? 'reveal' : 'play'}
        data-testid="play-button"
        disabled={primary.disabled}
        onClick={primary.onClick}
        whileHover={primary.disabled ? undefined : { scale: 1.05 }}
        whileTap={primary.disabled ? undefined : { scale: 0.93 }}
        aria-label={primary.sub ? `${primary.label} ${primary.sub}` : primary.label}
      >
        <span className="play-button__shine" aria-hidden="true" />
        {primary.busy ? <Loader2 className="play-button__spinner" size={30} strokeWidth={3} /> : <span className="play-button__label">{primary.label}</span>}
        {primary.sub && <span className="play-button__sub">{primary.sub}</span>}
      </motion.button>

      <div className="controls__side controls__side--right">
        <WinDisplay />
        <button
          type="button"
          className="icon-button icon-button--small auto-button"
          data-running={auto.running}
          data-testid="autobet"
          onClick={() => {
            play('click');
            if (auto.running) auto.stop();
            else onOpenAuto();
          }}
          disabled={!auto.running && !canStart(store)}
          aria-label={auto.running ? 'Stop autobet' : 'Autobet'}
          title={auto.running ? 'Stop autobet' : 'Autobet'}
        >
          <Repeat size={18} strokeWidth={2.6} />
        </button>
      </div>

      <AnimatePresence>
        {stopReason && (
          <motion.p key={stopReason} className="auto-notice" role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {stopReason}
          </motion.p>
        )}
      </AnimatePresence>
    </footer>
  );
}
