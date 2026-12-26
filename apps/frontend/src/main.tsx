import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { I18nProvider } from './i18n';
import { applyTheme, savedTheme } from './theme';
// screens: Mukta (one family for English and Hindi). Printed bills keep Inter.
import '@fontsource/mukta/400.css';
import '@fontsource/mukta/500.css';
import '@fontsource/mukta/600.css';
import '@fontsource/mukta/700.css';
import '@fontsource-variable/inter';
import './styles/app.css';

applyTheme(savedTheme()); // before the first paint
window.api?.invoke('app:practice', false).catch(() => {}); // a window reloaded in the middle of practice opens the real shop

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
