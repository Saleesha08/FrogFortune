import type { GameService } from './gameService';
import { HttpGameService } from './httpGameService';
import { MockGameService, type MockOptions } from './mockGameService';

export * from './gameService';

/**
 * Picks the backend from VITE_GAME_MODE. No production address is built in: it comes from VITE_API_BASE_URL.
 * In api mode the player's token comes from the lobby's ?token=, or in development from the API's dev-token.
 */
export function createGameService(): GameService {
  const params = new URLSearchParams(window.location.search);
  if (import.meta.env.VITE_GAME_MODE === 'api') {
    return new HttpGameService({ baseUrl: import.meta.env.VITE_API_BASE_URL ?? '' });
  }
  const fail = params.get('fail');
  return new MockGameService({
    failOn: fail === 'session' || fail === 'start' || fail === 'complete' ? fail : null,
    startingBalance: Number(params.get('balance')) || undefined,
    forceOutcome: params.get('outcome'),
  } satisfies MockOptions);
}
