import { useEffect, useRef, useState } from 'react';
import { FROG_IDLE_LINES, FROG_LOSE_LINES, FROG_PLAYING_LINES, FROG_WIN_LINES } from '../../game/gameConfig';
import type { GameStore } from '../../hooks/useGameState';
import type { FrogMood } from './FrogMascot';

const pickFrom = (lines: readonly string[], not?: string) => {
  const options = lines.filter((l) => l !== not);
  return options[Math.floor(Math.random() * options.length)];
};

/** How long the frog keeps reacting to a result before going back to idle chatter. */
const REACTION_MS = 5000;

/** The frog's mood and what it says, from the game state. */
export function useFrogPersona(store: GameStore): { mood: FrogMood; speech: string } {
  const { state, round } = store;
  const [reacting, setReacting] = useState(false);
  const [speech, setSpeech] = useState(FROG_IDLE_LINES[0]);
  const speechRef = useRef(speech);
  speechRef.current = speech;

  const won = (round?.totalWin ?? 0) > 0;

  // React to each result for a few seconds.
  useEffect(() => {
    if (state !== 'RESULT') return;
    setReacting(true);
    setSpeech(pickFrom(won ? FROG_WIN_LINES : FROG_LOSE_LINES));
  }, [state, won]);

  useEffect(() => {
    if (!reacting) return;
    const timer = setTimeout(() => setReacting(false), REACTION_MS);
    return () => clearTimeout(timer);
  }, [reacting]);

  useEffect(() => {
    if (state === 'PLAYING') {
      setReacting(false);
      setSpeech(pickFrom(FROG_PLAYING_LINES));
    }
  }, [state]);

  // Idle chatter between cards.
  const idle = (state === 'READY' || state === 'GAME_OVER') && !reacting;
  useEffect(() => {
    if (!idle) return;
    setSpeech(pickFrom(FROG_IDLE_LINES, speechRef.current));
    const timer = setInterval(() => setSpeech(pickFrom(FROG_IDLE_LINES, speechRef.current)), 9000);
    return () => clearInterval(timer);
  }, [idle]);

  let mood: FrogMood = 'idle';
  if (state === 'PLAYING' || state === 'REVEALING') mood = 'playing';
  else if (state === 'BONUS') mood = 'bonus';
  else if ((state === 'RESULT' || state === 'GAME_OVER') && reacting) mood = won ? 'happy' : 'sad';

  return { mood, speech: state === 'BONUS' || state === 'IDLE' ? '' : speech };
}
