import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/lilita-one/400.css';
import '@fontsource-variable/nunito';
import App from './App';
import { AutoPlayProvider } from './hooks/useAutoPlay';
import { GameProvider } from './hooks/useGameState';
import { createGameService } from './services';
import './styles/global.scss';
import './styles/game.scss';

const service = createGameService();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameProvider service={service}>
      <AutoPlayProvider>
        <App />
      </AutoPlayProvider>
    </GameProvider>
  </StrictMode>,
);
