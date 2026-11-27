import { Volume2, VolumeX } from 'lucide-react';
import { useSound } from '../../hooks/useSound';

export function SoundControls() {
  const { muted, toggleMute } = useSound();
  return (
    <button
      type="button"
      className="icon-button"
      onClick={toggleMute}
      aria-pressed={!muted}
      aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
      title={muted ? 'Sound off' : 'Sound on'}
    >
      {muted ? <VolumeX size={22} strokeWidth={2.4} /> : <Volume2 size={22} strokeWidth={2.4} />}
    </button>
  );
}
