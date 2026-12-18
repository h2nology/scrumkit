import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
// The theme of this build: vite.config.ts points "@theme" at src/themes/<THEME>.css.
import '@theme';
import { App } from './App';
import { THEMES } from './themes';

const theme = THEMES[__THEME__];
document.title = theme.name;
document.documentElement.classList.toggle('dark', theme.scheme === 'dark');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App theme={theme} />
  </StrictMode>,
);
