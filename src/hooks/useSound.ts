import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { soundEngine, type SoundId } from '../audio/soundEngine';

/** Unlocks audio on the player's first tap, click or key press. Mount once. */
export function useAudioUnlock(): void {
  useEffect(() => {
    const unlock = () => soundEngine.unlock();
    const events = ['pointerdown', 'keydown'] as const;
    events.forEach((e) => window.addEventListener(e, unlock, { passive: true }));
    return () => events.forEach((e) => window.removeEventListener(e, unlock));
  }, []);
}

export function useSound() {
  const muted = useSyncExternalStore(soundEngine.subscribe, () => soundEngine.muted);
  const play = useCallback((id: SoundId, volume?: number) => soundEngine.play(id, volume), []);
  const scratch = useCallback((intensity: number) => soundEngine.scratch(intensity), []);
  const toggleMute = useCallback(() => {
    soundEngine.unlock();
    soundEngine.setMuted(!soundEngine.muted);
  }, []);
  return { muted, play, scratch, toggleMute };
}
