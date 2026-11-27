import { API_GAME_ID } from '../game/gameConfig';
import { GameServiceError } from './gameService';

const STORAGE_KEY = 'ff.apiToken.v1';
const LOBBY_KEY = 'ff.apiTokenFromLobby.v1';
/** A token this close to expiry is replaced rather than used. */
const EXPIRY_MARGIN_MS = 60_000;

function expiresAt(token: string): number {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
    return (payload.exp ?? 0) * 1000;
  } catch {
    return 0;
  }
}

function usable(token: string | null): token is string {
  return Boolean(token) && expiresAt(token!) - EXPIRY_MARGIN_MS > Date.now();
}

/**
 * The lobby launches the game as `<url>?token=<jwt>`. The token is kept for this tab only and taken
 * out of the address bar, so it isn't left in bookmarks, screenshots or shared links.
 */
function readLobbyToken(): string | null {
  const url = new URL(window.location.href);
  const token = url.searchParams.get('token');
  if (!token) return null;
  url.searchParams.delete('token');
  window.history.replaceState(window.history.state, '', url);
  sessionStorage.setItem(STORAGE_KEY, token);
  // Only the lobby can renew a lobby session: it must never quietly turn into a demo player.
  sessionStorage.setItem(LOBBY_KEY, '1');
  return token;
}

/** Development and Staging only: the API issues a demo player with an in-memory balance. */
async function fetchDevToken(baseUrl: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/dev-token?gameId=${encodeURIComponent(API_GAME_ID)}`);
  } catch {
    throw new GameServiceError('NETWORK', 'Can’t reach the game server. Check your connection.', true);
  }
  if (!response.ok) throw new GameServiceError('UNAUTHORIZED', 'Open Frog Fortune from the casino lobby to play.');
  const { token } = (await response.json()) as { token: string };
  sessionStorage.setItem(STORAGE_KEY, token);
  return token;
}

/** The player's session token. Identity, currency and game all come from it, never from the client. */
export async function getSessionToken(baseUrl: string): Promise<string> {
  const lobby = readLobbyToken();
  if (lobby) return lobby;
  const stored = sessionStorage.getItem(STORAGE_KEY);
  if (usable(stored)) return stored;
  sessionStorage.removeItem(STORAGE_KEY);
  if (isLobbySession()) throw new GameServiceError('UNAUTHORIZED', 'Your session has expired. Reopen Frog Fortune from the casino lobby.');
  return fetchDevToken(baseUrl);
}

/** True when the player came from the lobby, so a refused token can't be swapped for a demo one. */
export function isLobbySession(): boolean {
  return sessionStorage.getItem(LOBBY_KEY) !== null;
}

/** Drops a token the server refused, so the next request gets a new one. */
export function forgetSessionToken(): void {
  sessionStorage.removeItem(STORAGE_KEY);
}
