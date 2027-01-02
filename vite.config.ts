/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) },
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // installs are timed by src/lib/update.ts (never mid-workout)
      injectRegister: false,
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,webp,png,woff2,mp3}'], maximumFileSizeToCacheInBytes: 4_000_000,
        // the camera coach's model (~15 MB) is fetched only by people who open it, then kept for offline use
        globIgnores: ['pose/**', 'voice/*/cam/**', 'fig/**'],
        runtimeCaching: [
          { urlPattern: /\/pose\//, handler: 'CacheFirst', options: { cacheName: 'pose-model', expiration: { maxEntries: 8 } } },
          // the 3D people of "the coach corrects": fetched the first time an exercise page shows them
          { urlPattern: /\/fig\//, handler: 'CacheFirst', options: { cacheName: 'people-3d', expiration: { maxEntries: 4 } } },
          // the camera coach's recorded lines: only the chosen coach's, fetched when the camera opens, kept for the gym's bad reception
          { urlPattern: /\/voice\/[a-z]+\/cam\//, handler: 'CacheFirst', options: { cacheName: 'coach-cam-voice', expiration: { maxEntries: 400 } } },
          { urlPattern: /\/voice\/cam\.json/, handler: 'StaleWhileRevalidate', options: { cacheName: 'coach-cam-voice-list' } },
        ],
      },
      manifest: {
        name: 'סט נעים',
        short_name: 'סט נעים',
        description: 'אימון אישי חכם לבית ולחדר הכושר, עם מאמן מונפש, מפת שרירים ותזונה. חינם.',
        lang: 'he',
        dir: 'rtl',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FFF4E8',
        theme_color: '#1E2447',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  build: { outDir: mode === 'pages' ? 'docs' : 'dist', emptyOutDir: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
}));
