import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

// The offline client deliberately ships as one bundle. Use its precache
// budget for the size warning as well.
const offlineAssetBudget=4 * 1024 * 1024;
export default defineConfig({
  build: {chunkSizeWarningLimit:offlineAssetBudget/1000},
  base: './',
  plugins: [react(), VitePWA({
    registerType: 'prompt',
    injectRegister: false,
    includeAssets: ['icons/kaiser.svg', 'icons/apple-touch-icon.png'],
    manifest: {
      name: 'モジカズ・カイザー ～へんしん＆シンカ合体！もじかずロボ基地～',
      short_name: 'モジカズ・カイザー',
      lang: 'ja', start_url: './', scope: './', display: 'standalone', orientation: 'any',
      theme_color: '#080f22', background_color: '#080f22',
      icons: [
        { src: 'icons/kaiser.svg', sizes: 'any', type: 'image/svg+xml' },
        { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icons/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      importScripts: ['./upgrade.js'],
      // One bundle, nothing loaded lazily: an open game runs on unharmed while a
      // new worker takes over. src/updates.ts reloads it on the next calm screen.
      skipWaiting: true, clientsClaim: true, cleanupOutdatedCaches: true,
      maximumFileSizeToCacheInBytes: offlineAssetBudget,
      navigateFallback: './index.html',
      globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
      // Keep the same service-worker bytes when Windows and Pages enumerate files differently.
      manifestTransforms: [async entries => ({
        manifest: entries.sort((a,b) => a.url < b.url ? -1 : a.url > b.url ? 1 : 0),
      })],
      // Voice clips are cached the first time they are heard, not precached at install.
      runtimeCaching: [{
        urlPattern: /\/voices\/[0-9a-f]{12}\.mp3$/,
        handler: 'CacheFirst',
        options: {
          cacheName: 'mojikazu-voices',
          expiration: { maxEntries: 1200 },
          cacheableResponse: { statuses: [0, 200] },
        },
      }],
    },
  })],
  test: { include: ['src/**/*.test.{ts,tsx}', 'workers/family-woff/test/**/*.test.ts'] },
});
