import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill';
import flagFontUrl from 'country-flag-emoji-polyfill/dist/TwemojiCountryFlags.woff2?url';
import App from './App';
import { initAnalytics } from './lib/analytics';
import { initPwa } from './lib/pwa';
import { installButtonSounds } from './lib/sound';
import { initI18n } from './lib/i18n';
import { LanguagePicker } from './components/LanguagePicker';
import './index.css';

// Windows doesn't render flag emoji; load a bundled (self-hosted) flag font only when needed.
polyfillCountryFlagEmojis('Twemoji Country Flags', flagFontUrl);
initAnalytics();
initPwa();
installButtonSounds();
initI18n();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Language button in the page footer (outside the app root, like the other footer links).
const langRoot = document.getElementById('lang-root');
if (langRoot) createRoot(langRoot).render(<LanguagePicker />);
