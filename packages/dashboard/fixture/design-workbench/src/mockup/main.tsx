import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import '../index.css';
// The project's chosen theme: vite.config.ts points "@theme" at src/themes/<THEME>.css.
import '@theme';
import { router } from './App';

document.title = 'Mockup: Online Exam';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
