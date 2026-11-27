import { AnimatePresence, motion } from 'framer-motion';
import { RefreshCw, X } from 'lucide-react';
import { useGameState } from '../../hooks/useGameState';
import { Logo } from '../GameHeader/GameHeader';
import { FrogMascot } from '../FrogMascot/FrogMascot';

/** Shown until the player's session (balance) has loaded, or if it can't be loaded. */
export function LoadingScreen({ assetsReady }: { assetsReady: boolean }) {
  const { store, actions } = useGameState();
  const failed = store.error?.retry === 'session' && store.session === null;
  const visible = store.session === null || !assetsReady;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div className="loading" initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.5 }}>
          <Logo />
          <div className="loading__frog">
            <FrogMascot mood={failed ? 'sad' : 'idle'} still={failed} />
          </div>
          {failed ? (
            <div className="loading__error" role="alert">
              <p>{store.error?.message}</p>
              <button type="button" className="collect-button" onClick={actions.retry}>
                <RefreshCw size={18} strokeWidth={2.6} /> Try again
              </button>
            </div>
          ) : (
            <div className="loading__bar" role="progressbar" aria-label="Loading">
              <span />
            </div>
          )}
          {!failed && <p className="loading__text">Filling the pond…</p>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Problems during play: a failed purchase or a win that couldn't be confirmed. */
export function ErrorToast() {
  const { store, actions } = useGameState();
  const error = store.session !== null ? store.error : null;

  return (
    <AnimatePresence>
      {error && (
        <motion.div
          className="toast"
          role="alert"
          initial={{ opacity: 0, y: -20, x: '-50%' }}
          animate={{ opacity: 1, y: 0, x: '-50%' }}
          exit={{ opacity: 0, y: -20, x: '-50%' }}
        >
          <span className="toast__message">{error.message}</span>
          {error.retry && (
            <button type="button" className="toast__button" onClick={actions.retry}>
              <RefreshCw size={16} strokeWidth={2.6} /> Retry
            </button>
          )}
          {error.retry !== 'complete' && (
            <button type="button" className="toast__close" onClick={actions.dismissError} aria-label="Dismiss">
              <X size={16} strokeWidth={2.6} />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
