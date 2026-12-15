import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AppProvider } from './lib/store';
// Rubik served from the app itself (works offline, no third-party font requests)
import '@fontsource/rubik/hebrew-400.css';
import '@fontsource/rubik/hebrew-500.css';
import '@fontsource/rubik/hebrew-600.css';
import '@fontsource/rubik/hebrew-700.css';
import '@fontsource/rubik/hebrew-800.css';
import '@fontsource/rubik/hebrew-900.css';
import '@fontsource/rubik/latin-400.css';
import '@fontsource/rubik/latin-700.css';
// Fredoka: the rounded brand font of סט נעים (headings, titles, the logo word)
import '@fontsource/fredoka/hebrew-600.css';
import '@fontsource/fredoka/hebrew-700.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/rubik/latin-800.css';
import '@fontsource/rubik/latin-900.css';
import './index.css';
import { initAnalytics } from './lib/analytics';
import { registerSW } from 'virtual:pwa-register';
import { updateIfStale } from './lib/update';
import { autoBackup } from './lib/cloudBackup';
import { getProfile } from './data/db';

initAnalytics(async () => !!(await getProfile()));

// Phones keep the old app until they notice a new one. Look for an update whenever the app is opened
// or comes back to the front; with autoUpdate the page reloads into it at that moment (the workout itself is saved).
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  },
});

// belt and braces for phones stuck on an old copy
if (navigator.onLine) setTimeout(() => { void updateIfStale(); }, 1500);
// the daily encrypted cloud backup (if turned on) — quietly, a few seconds after opening and whenever the app comes back
setTimeout(() => { void autoBackup(); }, 6000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => { void autoBackup(); }, 3000); });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </React.StrictMode>,
);
