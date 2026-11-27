import { describe, expect, it } from 'vitest';
import { autoStopReason, DEFAULT_AUTOPLAY, type AutoPlaySettings } from './useAutoPlay';

const settings = (s: Partial<AutoPlaySettings> = {}): AutoPlaySettings => ({ ...DEFAULT_AUTOPLAY, ...s });

describe('autobet stop rules', () => {
  it('keeps going until the chosen number of cards is played', () => {
    expect(autoStopReason(settings({ rounds: 10 }), 9, 0, 100, 2)).toBeNull();
    expect(autoStopReason(settings({ rounds: 10 }), 10, 0, 100, 2)).toMatch(/finished/);
  });

  it('runs until stopped when no number of cards is set', () => {
    expect(autoStopReason(settings({ rounds: null }), 500, 0, 100, 2)).toBeNull();
  });

  it('stops on a single win at or above the limit', () => {
    expect(autoStopReason(settings({ stopOnWin: 20 }), 1, 19.99, 100, 2)).toBeNull();
    expect(autoStopReason(settings({ stopOnWin: 20 }), 1, 20, 100, 2)).toMatch(/big win/);
  });

  it('stops when the balance falls below the limit, or can’t cover another card', () => {
    expect(autoStopReason(settings({ stopBelowBalance: 50 }), 1, 0, 49, 2)).toMatch(/limit/);
    expect(autoStopReason(settings({ stopBelowBalance: 50 }), 1, 0, 50, 2)).toBeNull();
    expect(autoStopReason(settings(), 1, 0, 1.5, 2)).toMatch(/not enough balance/);
  });
});
