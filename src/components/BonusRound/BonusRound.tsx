import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { FX_ART } from '../../assets';
import { useCountUp } from '../../hooks/useCountUp';
import { GAME_CONFIG } from '../../game/gameConfig';
import { useAutoPlay } from '../../hooks/useAutoPlay';
import { useGameState } from '../../hooks/useGameState';
import { useSound } from '../../hooks/useSound';
import { formatMoney } from '../../utils/money';
import { CoinShower } from '../Effects/CoinShower';
import { Confetti } from '../Effects/Confetti';
import { Splash } from '../Effects/Splash';
import { FrogMascot } from '../FrogMascot/FrogMascot';

type Stage = 'rising' | 'jump' | 'pick' | 'open' | 'done';

/** How long each automatic stage lasts, in ms. */
const STAGE_MS = { rising: 1500, jump: 1500, open: 1700 };

/**
 * Frog's Royal Pond. The prize was fixed by the server before the card was scratched:
 * whichever chest the player taps opens to that prize. The other two show the server's decoys.
 */
export function BonusRound() {
  const { store, actions } = useGameState();
  const { play } = useSound();
  const bonus = store.round?.bonus ?? null;
  const currency = store.currency;
  const [stage, setStage] = useState<Stage>('rising');
  const [picked, setPicked] = useState<number | null>(null);
  const collectRef = useRef<HTMLButtonElement>(null);
  const auto = useAutoPlay();

  useEffect(() => {
    play('bonus');
    const toJump = setTimeout(() => {
      setStage('jump');
      play('jump');
    }, STAGE_MS.rising);
    const toPick = setTimeout(() => {
      setStage('pick');
      play('splash');
      play('croak', 0.8);
    }, STAGE_MS.rising + STAGE_MS.jump);
    return () => {
      clearTimeout(toJump);
      clearTimeout(toPick);
    };
  }, [play]);

  useEffect(() => {
    if (stage !== 'open') return;
    const timer = setTimeout(() => setStage('done'), STAGE_MS.open);
    return () => clearTimeout(timer);
  }, [stage]);

  useEffect(() => {
    if (stage === 'done') collectRef.current?.focus();
  }, [stage]);

  // Prize for each chest: the real one goes wherever the player tapped.
  const chestPrizes = useMemo(() => {
    if (!bonus || picked === null) return null;
    const decoys = [...bonus.decoys];
    return [0, 1, 2].map((i) => (i === picked ? bonus.prize : decoys.shift()!));
  }, [bonus, picked]);

  const prize = useCountUp(stage === 'done' && bonus ? bonus.prize : 0, { durationMs: 1500, animate: stage === 'done' });

  const pick = (index: number) => {
    if (stage !== 'pick') return;
    setPicked(index);
    setStage('open');
    play('chest');
  };

  // On autobet a chest is picked and the prize collected for the player. The prize was fixed by the
  // server before the card was bought, so which chest opens makes no difference.
  const pickRef = useRef(pick);
  pickRef.current = pick;
  useEffect(() => {
    if (!auto.running || stage !== 'pick') return;
    const timer = setTimeout(() => pickRef.current(Math.floor(Math.random() * 3)), GAME_CONFIG.autoplay.bonusPickMs);
    return () => clearTimeout(timer);
  }, [auto.running, stage]);

  useEffect(() => {
    if (!auto.running || stage !== 'done') return;
    const timer = setTimeout(actions.finishBonus, GAME_CONFIG.autoplay.bonusCollectMs);
    return () => clearTimeout(timer);
  }, [auto.running, stage, actions]);

  if (!bonus) return null;

  const bubbles = Array.from({ length: 22 }, (_, i) => ({
    '--x': `${(i * 37) % 100}%`,
    '--size': `${8 + ((i * 13) % 18)}px`,
    '--dur': `${1.4 + ((i * 7) % 10) / 10}s`,
    '--delay': `${-((i * 3) % 14) / 10}s`,
  })) as CSSProperties[];

  return (
    <motion.div
      className="bonus"
      data-stage={stage}
      role="dialog"
      aria-modal="true"
      aria-label="Frog's Royal Pond bonus"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6 }}
    >
      <div className="bonus__glow" aria-hidden="true" />
      <div className="bonus__bubbles" aria-hidden="true">
        {bubbles.map((style, i) => (
          <span key={i} className="bonus__bubble" style={style} />
        ))}
      </div>

      <motion.h2
        className="bonus__title"
        initial={{ opacity: 0, scale: 0.6, y: -20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ delay: 0.3, type: 'spring', stiffness: 220, damping: 14 }}
      >
        <span>Frog’s</span> Royal Pond
      </motion.h2>

      <motion.div
        className="bonus__stage"
        animate={stage === 'pick' ? { x: [0, -10, 9, -6, 4, 0], y: [0, 6, -5, 3, 0] } : { x: 0, y: 0 }}
        transition={{ duration: 0.45 }}
      >
        <AnimatePresence>
          {(stage === 'jump' || stage === 'pick' || stage === 'open' || stage === 'done') && (
            <motion.div
              key="giant"
              className="bonus__frog"
              initial={{ y: '120%', scale: 0.5, rotate: -10 }}
              animate={
                stage === 'jump'
                  ? { y: ['120%', '-40%', '0%'], scale: [0.5, 1.15, 1], rotate: [-10, 8, 0] }
                  : { y: '7%', scale: 0.6, rotate: 0 }
              }
              transition={stage === 'jump' ? { duration: STAGE_MS.jump / 1000, times: [0, 0.55, 1], ease: 'easeInOut' } : { duration: 0.6, type: 'spring' }}
            >
              {/* It dances from the moment a chest is picked until the prize is collected. */}
              <FrogMascot mood={stage === 'open' || stage === 'done' ? 'dance' : 'bonus'} still />
            </motion.div>
          )}
        </AnimatePresence>
        {stage !== 'rising' && stage !== 'jump' && (
          <div className="bonus__landing">
            <Splash gold />
          </div>
        )}

        <div className="bonus__chests">
          <AnimatePresence>
            {stage !== 'rising' &&
              stage !== 'jump' &&
              [0, 1, 2].map((i) => {
                const isPicked = picked === i;
                const opened = (stage === 'open' && isPicked) || stage === 'done';
                const value = chestPrizes?.[i];
                return (
                  <motion.button
                    key={i}
                    type="button"
                    className="chest"
                    data-picked={isPicked}
                    data-open={opened}
                    disabled={stage !== 'pick'}
                    onClick={() => pick(i)}
                    aria-label={`Treasure chest ${i + 1}`}
                    initial={{ opacity: 0, y: 60, scale: 0.4 }}
                    animate={{
                      opacity: picked !== null && !isPicked && stage === 'done' ? 0.6 : 1,
                      y: 0,
                      scale: isPicked ? 1.12 : 1,
                    }}
                    transition={{ type: 'spring', stiffness: 260, damping: 16, delay: stage === 'pick' ? 0.15 + i * 0.12 : 0 }}
                    whileHover={stage === 'pick' ? { y: -8, rotate: [0, -3, 3, 0] } : undefined}
                    whileTap={stage === 'pick' ? { scale: 0.92 } : undefined}
                  >
                    {opened && <span className="chest__rays" aria-hidden="true" />}
                    <motion.span
                      className="chest__body"
                      animate={isPicked && stage === 'open' ? { rotate: [0, -6, 6, -6, 6, 0], x: [0, -4, 4, -4, 4, 0] } : {}}
                      transition={{ duration: 0.5 }}
                    >
                      <img className="chest__base" src={FX_ART.goldChestBase} alt="" />
                      {opened && (
                        <span className="chest__treasure" aria-hidden="true">
                          {[-1, 0, 1].map((n) => (
                            <motion.img
                              key={n}
                              src={FX_ART.coin}
                              alt=""
                              initial={{ y: '60%', opacity: 0, scale: 0.4 }}
                              animate={{ y: ['60%', '-120%', '-20%'], x: `${n * 70}%`, opacity: 1, scale: 1, rotate: n * 25 }}
                              transition={{ duration: 0.7, delay: (isPicked ? 0.55 : 0.25) + (n + 1) * 0.06, ease: 'easeOut' }}
                            />
                          ))}
                        </span>
                      )}
                      <motion.img
                        className="chest__lid"
                        src={FX_ART.goldChestLid}
                        alt=""
                        initial={false}
                        animate={opened ? { scaleY: 0.38, y: '-7%', filter: 'brightness(0.75)' } : { scaleY: 1, y: '0%', filter: 'brightness(1)' }}
                        transition={{ type: 'spring', stiffness: 200, damping: 12, delay: isPicked ? 0.5 : 0.2 }}
                      />
                    </motion.span>
                    <AnimatePresence>
                      {opened && value !== undefined && (
                        <motion.span
                          className="chest__prize"
                          data-real={isPicked}
                          initial={{ opacity: 0, y: 20, scale: 0.5 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ delay: isPicked ? 0.75 : 0.35, type: 'spring', stiffness: 300, damping: 15 }}
                        >
                          {formatMoney(value, currency)}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                );
              })}
          </AnimatePresence>
        </div>
      </motion.div>

      <div className="bonus__footer">
        <AnimatePresence mode="wait">
          {stage === 'pick' && (
            <motion.p key="pick" className="bonus__hint" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              Pick a chest, any chest!
            </motion.p>
          )}
          {stage === 'done' && (
            <motion.div key="done" className="bonus__result" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
              <span className="bonus__result-label">Royal prize</span>
              <span className="bonus__result-amount">{formatMoney(prize, currency)}</span>
              <button ref={collectRef} type="button" className="collect-button" onClick={actions.finishBonus}>
                Collect
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {stage === 'done' && (
        <>
          <Confetti key="bonus-confetti" pieces={180} durationMs={4500} />
          <CoinShower key="bonus-coins" count={24} />
        </>
      )}
    </motion.div>
  );
}
