import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { FX_ART, SYMBOL_ART } from '../../assets';
import { GAME_CONFIG, SYMBOLS } from '../../game/gameConfig';
import { PAYTABLE, regularSymbols } from '../../game/paytable';
import { betLevels, useGameState } from '../../hooks/useGameState';
import { formatMoney, formatMultiplier } from '../../utils/money';
import { FairnessPanel } from './FairnessPanel';

export type InfoTab = 'paytable' | 'howto' | 'fair';

interface PaytableModalProps {
  tab: InfoTab | null;
  onTab: (tab: InfoTab) => void;
  onClose: () => void;
}

export function PaytableModal({ tab, onTab, onClose }: PaytableModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!tab) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, onClose]);

  return (
    <AnimatePresence>
      {tab && (
        <motion.div className="modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="modal__panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-title"
            initial={{ y: 40, scale: 0.94, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 30, scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal__head">
              <h2 id="info-title" className="modal__title">
                Game info
              </h2>
              <button ref={closeRef} type="button" className="icon-button icon-button--small" onClick={onClose} aria-label="Close">
                <X size={20} strokeWidth={2.6} />
              </button>
            </div>
            <div className="tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'paytable'} className="tabs__tab" onClick={() => onTab('paytable')}>
                Paytable
              </button>
              <button type="button" role="tab" aria-selected={tab === 'howto'} className="tabs__tab" onClick={() => onTab('howto')}>
                How to play
              </button>
              <button type="button" role="tab" aria-selected={tab === 'fair'} className="tabs__tab" onClick={() => onTab('fair')}>
                Provably fair
              </button>
            </div>
            <div className="modal__body">
              {tab === 'paytable' ? <Paytable /> : tab === 'howto' ? <HowToPlay /> : <FairnessPanel />}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Paytable() {
  const { store } = useGameState();
  const { bet, currency, session } = store;
  const levels = betLevels(store);
  const bonusPrizes = PAYTABLE.bonus.prizes;

  return (
    <div className="paytable">
      <p className="paytable__intro">
        Prizes for the current bet of <strong>{formatMoney(bet, currency)}</strong>. Find {PAYTABLE.matchCount} of a symbol anywhere on the card.
      </p>
      <ul className="paytable__rows">
        {regularSymbols().map((id) => {
          const multiplier = PAYTABLE.regular[id]!;
          return (
            <li key={id} className="paytable__row">
              <span className="paytable__icons" data-symbol={id}>
                {Array.from({ length: PAYTABLE.matchCount }, (_, i) => (
                  <img key={i} src={SYMBOL_ART[id]} alt="" />
                ))}
              </span>
              <span className="paytable__name">{SYMBOLS[id].name}</span>
              <span className="paytable__pay">
                <strong>{formatMoney(bet * multiplier, currency)}</strong>
                <small>{formatMultiplier(multiplier)} bet</small>
              </span>
            </li>
          );
        })}
      </ul>

      <div className="paytable__special">
        <img src={SYMBOL_ART.rainbowLily} alt="" />
        <div>
          <h3>{SYMBOLS.rainbowLily.name} · Wild</h3>
          <p>Stands in for any regular symbol, so a single wild can complete two wins at once. It does not count as a Golden Frog.</p>
        </div>
      </div>
      <div className="paytable__special paytable__special--gold">
        <img src={SYMBOL_ART.goldenFrog} alt="" />
        <div>
          <h3>3 × {SYMBOLS.goldenFrog.name} · Royal Pond</h3>
          <p>
            Opens Frog’s Royal Pond. Pick one of three golden chests to win {formatMultiplier(Math.min(...bonusPrizes))} to{' '}
            {formatMultiplier(Math.max(...bonusPrizes))} your bet ({formatMoney(bet * Math.min(...bonusPrizes), currency)} –{' '}
            {formatMoney(bet * Math.max(...bonusPrizes), currency)}).
          </p>
        </div>
      </div>

      <dl className="paytable__facts">
        {session?.rtp != null && (
          <>
            <dt>Return to player</dt>
            <dd>{(session.rtp * 100).toFixed(2)}%</dd>
          </>
        )}
        {session?.maxWinMultiplier ? (
          <>
            <dt>Top prize</dt>
            <dd>
              {formatMultiplier(session.maxWinMultiplier)} bet ({formatMoney(bet * session.maxWinMultiplier, currency)})
            </dd>
          </>
        ) : null}
        <dt>Bets</dt>
        <dd>
          {formatMoney(levels[0], currency)} – {formatMoney(levels[levels.length - 1], currency)}
        </dd>
      </dl>
      <p className="paytable__small">
        All wins on a card are added together. Every result is decided by the game server when the card is bought; scratching only reveals it, and
        the chest you pick in the Royal Pond does not change your prize. Malfunction voids all pays and plays.
      </p>
    </div>
  );
}

function HowToPlay() {
  return (
    <ol className="howto">
      <li>
        <img src={FX_ART.coin} alt="" />
        <div>
          <h3>Choose your bet</h3>
          <p>Use − and + to set the price of your card, then press PLAY.</p>
        </div>
      </li>
      <li>
        <img src={SYMBOL_ART.greenFrog} alt="" />
        <div>
          <h3>Scratch the lily pads</h3>
          <p>
            Drag your finger or mouse over the gold seals. A pad opens by itself once you’ve scratched about {Math.round(GAME_CONFIG.revealThreshold * 100)}% of
            it. In a hurry? Press REVEAL to open them all.
          </p>
        </div>
      </li>
      <li>
        <img src={SYMBOL_ART.chest} alt="" />
        <div>
          <h3>Match three</h3>
          <p>Three of the same symbol anywhere on the card wins. The Rainbow Lily is wild and helps any match.</p>
        </div>
      </li>
      <li>
        <img src={SYMBOL_ART.goldenFrog} alt="" />
        <div>
          <h3>Find the Golden Frogs</h3>
          <p>Three Golden Frogs open the Royal Pond, where a golden chest holds your bonus prize.</p>
        </div>
      </li>
      <li className="howto__keys">
        <p>
          Keyboard: <kbd>Space</kbd> plays a card or reveals all pads.
        </p>
      </li>
    </ol>
  );
}
