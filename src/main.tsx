import { createRoot } from 'react-dom/client';
import { App } from './App';
import { EngineProvider } from './context/EngineContext';
import './styles/base.css';
import './styles/layout.css';
import './styles/board.css';
import './styles/pages.css';
import './styles/play.css';

createRoot(document.getElementById('root')!).render(
  <EngineProvider>
    <App />
  </EngineProvider>,
);
