import { motion } from 'framer-motion';
import { Info, ShieldCheck } from 'lucide-react';
import { BRAND, FX_ART } from '../../assets';
import { useCountUp } from '../../hooks/useCountUp';
import { useGameState } from '../../hooks/useGameState';
import { formatMoney } from '../../utils/money';
import { SoundControls } from '../SoundControls/SoundControls';

export function Logo() {
  return (
    <h1 className="logo">
      <img src={BRAND.logo} alt="Frog Fortune" draggable={false} />
    </h1>
  );
}

export function GameHeader({ onOpenPaytable, onOpenFairness }: { onOpenPaytable: () => void; onOpenFairness: () => void }) {
  const { store } = useGameState();
  const balance = useCountUp(store.balance, { durationMs: 900, animate: store.state === 'GAME_OVER' });
  const loaded = store.session !== null;

  return (
    <header className="header">
      <Logo />
      <div className="header__actions">
        <motion.div className="balance" key={store.state === 'GAME_OVER' ? 'settled' : 'live'} initial={{ scale: 1 }} animate={{ scale: store.state === 'GAME_OVER' && (store.lastWin ?? 0) > 0 ? [1, 1.08, 1] : 1 }}>
          <img className="balance__coin" src={FX_ART.coin} alt="" />
          <span className="balance__text">
            <span className="balance__label">Balance</span>
            <span className="balance__value" data-testid="balance">
              {loaded ? formatMoney(balance, store.currency) : '—'}
            </span>
          </span>
        </motion.div>
        <SoundControls />
        <button type="button" className="icon-button header__fair" onClick={onOpenFairness} aria-label="Provably fair" title="Provably fair">
          <ShieldCheck size={22} strokeWidth={2.4} />
        </button>
        <button type="button" className="icon-button" onClick={onOpenPaytable} aria-label="Paytable and game info" title="Paytable">
          <Info size={22} strokeWidth={2.4} />
        </button>
      </div>
    </header>
  );
}
