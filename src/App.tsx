import { AnimatePresence } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { PRELOAD } from './assets';
import { BonusRound } from './components/BonusRound/BonusRound';
import { FrogMascot } from './components/FrogMascot/FrogMascot';
import { useFrogPersona } from './components/FrogMascot/useFrogPersona';
import { GameControls } from './components/GameControls/GameControls';
import { GameHeader } from './components/GameHeader/GameHeader';
import { AutoPlayModal } from './components/AutoPlay/AutoPlayModal';
import { PaytableModal, type InfoTab } from './components/PaytableModal/PaytableModal';
import { PondBackground } from './components/Pond/PondBackground';
import { ScratchGrid } from './components/ScratchGrid/ScratchGrid';
import { ErrorToast, LoadingScreen } from './components/Status/StatusScreens';
import { WinBanner } from './components/WinDisplay/WinDisplay';
import { useAutoPlay } from './hooks/useAutoPlay';
import { canStart, useGameState } from './hooks/useGameState';
import { useAudioUnlock } from './hooks/useSound';

/** Loads the artwork up front so pads and the frog never pop in half drawn. */
function usePreloadedAssets(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const loads = PRELOAD.map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = img.onerror = () => resolve();
          img.src = src;
        }),
    );
    // Don't hold the game hostage to a slow image.
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, 6000));
    Promise.race([Promise.all(loads), timeout]).then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

export default function App() {
  const { store, actions } = useGameState();
  const [infoTab, setInfoTab] = useState<InfoTab | null>(null);
  const [autoOpen, setAutoOpen] = useState(false);
  const auto = useAutoPlay();
  const assetsReady = usePreloadedAssets();
  const persona = useFrogPersona(store);
  useAudioUnlock();

  const closeInfo = useCallback(() => setInfoTab(null), []);
  const closeAuto = useCallback(() => setAutoOpen(false), []);

  // Space: play a card, reveal all while scratching, or stop autobet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || infoTab || autoOpen || e.repeat) return;
      const target = e.target as HTMLElement;
      if (target.closest('button, input, select, textarea, [role="dialog"]')) return;
      e.preventDefault();
      if (auto.running) auto.stop();
      else if (store.state === 'PLAYING') actions.revealAll();
      else if (canStart(store)) actions.start();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store, actions, infoTab, autoOpen, auto]);

  return (
    <div className="app" data-state={store.state}>
      <PondBackground royal={store.state === 'BONUS'} />
      <GameHeader onOpenPaytable={() => setInfoTab('paytable')} onOpenFairness={() => setInfoTab('fair')} />
      <main className="stage">
        <div className="stage__layout">
          <div className="stage__mascot">
            <FrogMascot mood={persona.mood} speech={persona.speech} />
          </div>
          <div className="stage__board">
            <ScratchGrid />
            <WinBanner />
          </div>
        </div>
      </main>
      <GameControls onOpenHelp={() => setInfoTab('howto')} onOpenAuto={() => setAutoOpen(true)} />
      <AnimatePresence>{store.state === 'BONUS' && <BonusRound key={store.round?.roundId} />}</AnimatePresence>
      <PaytableModal tab={infoTab} onTab={setInfoTab} onClose={closeInfo} />
      <AutoPlayModal open={autoOpen} onClose={closeAuto} />
      <ErrorToast />
      <LoadingScreen assetsReady={assetsReady} />
    </div>
  );
}
