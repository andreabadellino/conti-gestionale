import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/jetbrains-mono/400.css';
import './tokens.css';
import './styles.css';
import App from './App';
import { Protezione } from './views/Protezione';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Protezione>
      <App />
    </Protezione>
  </StrictMode>,
);
