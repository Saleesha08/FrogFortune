import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GAME_CONFIG } from '../../game/gameConfig';
import { useAutoPlay } from '../../hooks/useAutoPlay';
import { useGameState } from '../../hooks/useGameState';
import { formatMoney } from '../../utils/money';

function parseAmount(text: string): number | null {
  const value = Number(text.replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

/** Autobet set-up: how many cards, and when to stop early. */
export function AutoPlayModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { store } = useGameState();
  const auto = useAutoPlay();
  const startRef = useRef<HTMLButtonElement>(null);
  const [rounds, setRounds] = useState<number | null>(auto.settings.rounds);
  const [winOn, setWinOn] = useState(auto.settings.stopOnWin !== null);
  const [winText, setWinText] = useState('');
  const [lossOn, setLossOn] = useState(auto.settings.stopBelowBalance !== null);
  const [lossText, setLossText] = useState('');
  const [stopOnBonus, setStopOnBonus] = useState(auto.settings.stopOnBonus);

  // Start from the last settings each time it opens, with sensible amounts for this bet and balance.
  useEffect(() => {
    if (!open) return;
    const s = auto.settings;
    setRounds(s.rounds);
    setWinOn(s.stopOnWin !== null);
    setWinText(String(s.stopOnWin ?? store.bet * 20));
    setLossOn(s.stopBelowBalance !== null);
    setLossText(String(s.stopBelowBalance ?? Math.max(0, Math.floor(store.balance / 2))));
    setStopOnBonus(s.stopOnBonus);
    startRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // Only when it opens: typing must not be reset by balance changes.
  }, [open]);

  const stopOnWin = winOn ? parseAmount(winText) : null;
  const stopBelowBalance = lossOn ? parseAmount(lossText) : null;
  const invalid = (winOn && stopOnWin === null) || (lossOn && stopBelowBalance === null);
  const affordable = store.balance >= store.bet;
  const cost = rounds === null ? null : rounds * store.bet;

  const begin = () => {
    if (invalid || !affordable) return;
    auto.start({ rounds, stopOnWin, stopBelowBalance, stopOnBonus });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="modal__panel autobet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="autobet-title"
            initial={{ y: 40, scale: 0.94, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 30, scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal__head">
              <h2 id="autobet-title" className="modal__title">
                Autobet
              </h2>
              <button type="button" className="icon-button icon-button--small" onClick={onClose} aria-label="Close">
                <X size={20} strokeWidth={2.6} />
              </button>
            </div>
            <div className="modal__body">
              <p className="autobet__intro">
                Plays {formatMoney(store.bet, store.currency)} cards one after another, revealing each one for you. Press <strong>Stop</strong> at any time.
              </p>

              <h3 className="autobet__heading">Number of cards</h3>
              <div className="autobet__chips" role="radiogroup" aria-label="Number of cards">
                {[...GAME_CONFIG.autoplay.rounds, null].map((n) => (
                  <button key={n ?? 'inf'} type="button" role="radio" aria-checked={rounds === n} className="autobet__chip" onClick={() => setRounds(n)}>
                    {n ?? '∞'}
                  </button>
                ))}
              </div>

              <h3 className="autobet__heading">Stop early</h3>
              <label className="autobet__row">
                <input type="checkbox" checked={winOn} onChange={(e) => setWinOn(e.target.checked)} />
                <span className="autobet__switch" aria-hidden="true" />
                <span className="autobet__label">When one card wins at least</span>
                <input
                  className="autobet__amount"
                  inputMode="decimal"
                  aria-label="Stop when one card wins at least this amount"
                  value={winText}
                  disabled={!winOn}
                  onChange={(e) => setWinText(e.target.value)}
                  aria-invalid={winOn && stopOnWin === null}
                />
              </label>
              <label className="autobet__row">
                <input type="checkbox" checked={lossOn} onChange={(e) => setLossOn(e.target.checked)} />
                <span className="autobet__switch" aria-hidden="true" />
                <span className="autobet__label">If my balance falls below</span>
                <input
                  className="autobet__amount"
                  inputMode="decimal"
                  aria-label="Stop if the balance falls below this amount"
                  value={lossText}
                  disabled={!lossOn}
                  onChange={(e) => setLossText(e.target.value)}
                  aria-invalid={lossOn && stopBelowBalance === null}
                />
              </label>
              <label className="autobet__row">
                <input type="checkbox" checked={stopOnBonus} onChange={(e) => setStopOnBonus(e.target.checked)} />
                <span className="autobet__switch" aria-hidden="true" />
                <span className="autobet__label">When the Royal Pond starts, so I can pick the chest</span>
              </label>

              <p className="autobet__summary">
                {cost === null
                  ? `${formatMoney(store.bet, store.currency)} a card, until you stop or a limit is reached.`
                  : `${rounds} cards × ${formatMoney(store.bet, store.currency)} = up to ${formatMoney(cost, store.currency)}.`}
                {!stopOnBonus && ' In the Royal Pond a chest is picked for you; the prize is the same whichever opens.'}
              </p>
              {!affordable && <p className="autobet__warn">Not enough balance for a card at this bet.</p>}

              <div className="autobet__actions">
                <button type="button" className="autobet__cancel" onClick={onClose}>
                  Cancel
                </button>
                <button ref={startRef} type="button" className="collect-button autobet__start" data-testid="autobet-start" disabled={invalid || !affordable} onClick={begin}>
                  Start autobet
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
