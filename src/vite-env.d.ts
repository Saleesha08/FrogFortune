/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GAME_MODE?: 'demo' | 'api';
  readonly VITE_API_BASE_URL?: string;
}
