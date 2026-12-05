import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
// The book and voice typefaces, bundled (SIL OFL) so the app works offline;
// Latin only, which still covers the accented names in the cultures.
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-400-italic.css';
import '@fontsource/eb-garamond/latin-500.css';
import '@fontsource/eb-garamond/latin-600.css';
import '@fontsource/im-fell-english/latin-400.css';
import '@fontsource/im-fell-english/latin-400-italic.css';
import '@fontsource/im-fell-english-sc/latin-400.css';
import './ui/theme.css';
import { applyTextScale, readTextScale } from './ui/textScale.ts';
import { applySavedTheme } from './ui/ThemePicker.tsx';

// Before first paint, so the page never jumps from 100% to the player's size.
applyTextScale(readTextScale());
applySavedTheme();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
