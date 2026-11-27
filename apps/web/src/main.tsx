import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@paperloop/brand/fonts.css';
import '@paperloop/brand/tokens.css';
import '@paperloop/brand/base.css';
import { App } from './App';
import './index.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('PaperLoop: root element "#root" was not found in index.html.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
