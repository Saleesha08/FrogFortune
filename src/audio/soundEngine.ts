import { SOUND_FILES } from '../assets';

export type SoundId =
  | 'croak'
  | 'splash'
  | 'bubble'
  | 'coin'
  | 'bonus'
  | 'chest'
  | 'win'
  | 'bigWin'
  | 'lose'
  | 'click'
  | 'jump';

const MUTE_KEY = 'frog-fortune:muted';

/**
 * All game audio. Nothing makes a sound until the player has interacted with the page (unlock),
 * which is also what browsers require. Every effect is synthesised, so the game works without
 * audio files; a file listed in SOUND_FILES replaces the synthesised version.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private files = new Map<SoundId | 'ambience', AudioBuffer>();
  private scratchGain: GainNode | null = null;
  private scratchSource: AudioBufferSourceNode | null = null;
  private scratchStop = 0;
  private ambience: { stop: () => void } | null = null;
  private listeners = new Set<() => void>();
  private _muted = readMuted();

  get muted(): boolean {
    return this._muted;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Call from a user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this._muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
      this.noise = makeNoise(this.ctx);
      void this.loadFiles();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this._muted) this.startAmbience();
  }

  setMuted(muted: boolean): void {
    this._muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // Private mode: the choice just isn't remembered.
    }
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
      if (muted) this.stopAmbience();
      else this.startAmbience();
    }
    this.listeners.forEach((l) => l());
  }

  play(id: SoundId, volume = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this._muted || ctx.state !== 'running') return;
    const out = ctx.createGain();
    out.gain.value = volume;
    out.connect(this.master);

    const file = this.files.get(id);
    if (file) {
      const source = ctx.createBufferSource();
      source.buffer = file;
      source.connect(out);
      source.start();
      return;
    }
    SYNTHS[id](ctx, out, this.noise!);
  }

  /** Scratching noise; call on every scratch move with the stroke speed (0-1). */
  scratch(intensity: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this._muted || ctx.state !== 'running') return;
    if (!this.scratchSource) {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const high = ctx.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.value = 1800;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 4200;
      band.Q.value = 0.7;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(high).connect(band).connect(gain).connect(this.master);
      source.start();
      this.scratchSource = source;
      this.scratchGain = gain;
    }
    const now = ctx.currentTime;
    const level = 0.08 + Math.min(1, intensity) * 0.32;
    this.scratchGain!.gain.setTargetAtTime(level, now, 0.012);
    // Fade out as soon as the strokes stop.
    this.scratchStop = now + 0.07;
    this.scratchGain!.gain.setTargetAtTime(0, this.scratchStop, 0.04);
  }

  private startAmbience(): void {
    if (this.ambience || !this.ctx || !this.master || this.ctx.state === 'closed') return;
    const file = this.files.get('ambience');
    this.ambience = file ? loopFile(this.ctx, this.master, file) : synthAmbience(this.ctx, this.master, this.noise!);
  }

  private stopAmbience(): void {
    this.ambience?.stop();
    this.ambience = null;
  }

  private async loadFiles(): Promise<void> {
    const ctx = this.ctx!;
    await Promise.all(
      Object.entries(SOUND_FILES).map(async ([id, url]) => {
        if (!url) return;
        try {
          const data = await (await fetch(url)).arrayBuffer();
          this.files.set(id as SoundId | 'ambience', await ctx.decodeAudioData(data));
          if (id === 'ambience' && this.ambience && !this._muted) {
            this.stopAmbience();
            this.startAmbience();
          }
        } catch {
          // Keep the synthesised version.
        }
      }),
    );
  }
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function loopFile(ctx: AudioContext, out: AudioNode, buffer: AudioBuffer): { stop: () => void } {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const gain = ctx.createGain();
  gain.gain.value = 0.5;
  source.connect(gain).connect(out);
  source.start();
  return { stop: () => source.stop() };
}

type Synth = (ctx: AudioContext, out: AudioNode, noise: AudioBuffer) => void;

/** A tone with a quick attack and an exponential decay. */
function tone(
  ctx: AudioContext,
  out: AudioNode,
  opts: { type?: OscillatorType; freq: number; to?: number; start?: number; dur: number; gain?: number; attack?: number },
): void {
  const t = ctx.currentTime + (opts.start ?? 0);
  const osc = ctx.createOscillator();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freq, t);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + opts.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.3, t + (opts.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + opts.dur + 0.02);
}

function noiseBurst(
  ctx: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  opts: { start?: number; dur: number; from: number; to: number; q?: number; gain?: number; type?: BiquadFilterType },
): void {
  const t = ctx.currentTime + (opts.start ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = opts.type ?? 'bandpass';
  filter.Q.value = opts.q ?? 1;
  filter.frequency.setValueAtTime(opts.from, t);
  filter.frequency.exponentialRampToValueAtTime(opts.to, t + opts.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.4, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
  src.connect(filter).connect(g).connect(out);
  src.start(t, Math.random());
  src.stop(t + opts.dur + 0.02);
}

/** "Rib-bit": two buzzy low pulses. */
function croak(ctx: AudioContext, out: AudioNode, start = 0, pitch = 1, level = 0.35): void {
  [0, 0.17].forEach((offset, i) => {
    const t = ctx.currentTime + start + offset;
    const dur = i === 0 ? 0.12 : 0.16;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(95 * pitch, t + dur);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 38;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.5;
    const am = ctx.createGain();
    am.gain.value = 0.5;
    lfo.connect(lfoGain).connect(am.gain);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 6;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(level, t + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(am).connect(filter).connect(env).connect(out);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.02);
    lfo.stop(t + dur + 0.02);
  });
}

const NOTE = (semitonesFromA4: number) => 440 * 2 ** (semitonesFromA4 / 12);

const SYNTHS: Record<SoundId, Synth> = {
  croak: (ctx, out) => croak(ctx, out),
  splash: (ctx, out, noise) => {
    noiseBurst(ctx, out, noise, { dur: 0.45, from: 2600, to: 380, q: 0.9, gain: 0.45 });
    for (let i = 0; i < 4; i++) {
      tone(ctx, out, { freq: 700 + Math.random() * 900, to: 1500 + Math.random() * 900, start: 0.05 + i * 0.06 + Math.random() * 0.04, dur: 0.07, gain: 0.08 });
    }
  },
  bubble: (ctx, out) => tone(ctx, out, { freq: 280 + Math.random() * 120, to: 900 + Math.random() * 300, dur: 0.09, gain: 0.22 }),
  coin: (ctx, out) => {
    tone(ctx, out, { type: 'square', freq: 1318, dur: 0.09, gain: 0.07 });
    tone(ctx, out, { type: 'square', freq: 1760, start: 0.07, dur: 0.28, gain: 0.07 });
    tone(ctx, out, { freq: 3520, start: 0.07, dur: 0.2, gain: 0.04 });
  },
  bonus: (ctx, out, noise) => {
    [3, 7, 10, 15, 19, 22, 27].forEach((n, i) => tone(ctx, out, { type: 'triangle', freq: NOTE(n), start: i * 0.08, dur: 0.5, gain: 0.16 }));
    noiseBurst(ctx, out, noise, { start: 0.1, dur: 1.2, from: 6000, to: 9000, q: 3, gain: 0.08 });
    croak(ctx, out, 0.7, 0.7, 0.3);
  },
  chest: (ctx, out, noise) => {
    tone(ctx, out, { type: 'sawtooth', freq: 160, to: 70, dur: 0.45, gain: 0.08 });
    noiseBurst(ctx, out, noise, { dur: 0.3, from: 500, to: 220, q: 4, gain: 0.25 });
    [15, 19, 22, 27, 31].forEach((n, i) => tone(ctx, out, { freq: NOTE(n), start: 0.35 + i * 0.06, dur: 0.6, gain: 0.1 }));
  },
  win: (ctx, out) => {
    [3, 7, 10, 15].forEach((n, i) => tone(ctx, out, { type: 'triangle', freq: NOTE(n), start: i * 0.09, dur: 0.3, gain: 0.18 }));
    [3, 7, 10].forEach((n) => tone(ctx, out, { type: 'triangle', freq: NOTE(n + 12), start: 0.38, dur: 0.7, gain: 0.1 }));
  },
  bigWin: (ctx, out, noise) => {
    const melody = [3, 7, 10, 15, 10, 15, 19, 22];
    melody.forEach((n, i) => tone(ctx, out, { type: 'triangle', freq: NOTE(n), start: i * 0.1, dur: 0.32, gain: 0.18 }));
    [15, 19, 22, 27].forEach((n) => tone(ctx, out, { type: 'triangle', freq: NOTE(n), start: 0.85, dur: 1.3, gain: 0.09 }));
    noiseBurst(ctx, out, noise, { start: 0.85, dur: 1.4, from: 7000, to: 10000, q: 2, gain: 0.07 });
  },
  lose: (ctx, out) => {
    tone(ctx, out, { type: 'triangle', freq: NOTE(-2), to: NOTE(-7), dur: 0.35, gain: 0.12 });
    croak(ctx, out, 0.25, 0.8, 0.22);
  },
  click: (ctx, out) => tone(ctx, out, { freq: 900, to: 600, dur: 0.05, gain: 0.12 }),
  jump: (ctx, out) => tone(ctx, out, { type: 'triangle', freq: 220, to: 880, dur: 0.35, gain: 0.18 }),
};

/** Pond at night: a low water murmur with the odd distant croak, bubble and cricket. */
function synthAmbience(ctx: AudioContext, out: AudioNode, noise: AudioBuffer): { stop: () => void } {
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0.0001, ctx.currentTime);
  bus.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.5);
  bus.connect(out);

  const water = ctx.createBufferSource();
  water.buffer = noise;
  water.loop = true;
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 420;
  const waterGain = ctx.createGain();
  waterGain.gain.value = 0.05;
  const swell = ctx.createOscillator();
  swell.frequency.value = 0.13;
  const swellGain = ctx.createGain();
  swellGain.gain.value = 0.02;
  swell.connect(swellGain).connect(waterGain.gain);
  water.connect(low).connect(waterGain).connect(bus);
  water.start();
  swell.start();

  const events = window.setInterval(() => {
    const roll = Math.random();
    if (roll < 0.25) croak(ctx, bus, 0, 0.6 + Math.random() * 0.3, 0.06);
    else if (roll < 0.6) tone(ctx, bus, { freq: 260 + Math.random() * 200, to: 800 + Math.random() * 300, dur: 0.08, gain: 0.04 });
    else if (roll < 0.85) {
      for (let i = 0; i < 3; i++) tone(ctx, bus, { freq: 4200 + Math.random() * 300, start: i * 0.09, dur: 0.05, gain: 0.015 });
    }
  }, 1800);

  return {
    stop: () => {
      window.clearInterval(events);
      bus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
      water.stop(ctx.currentTime + 1);
      swell.stop(ctx.currentTime + 1);
    },
  };
}

export const soundEngine = new SoundEngine();
