/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import pkg from './package.json' with { type: 'json' };

// Which build is running, so a player can tell whether the page has picked
// up the latest deploy (the service worker updates in the background).
function gitCommit(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  // Relative base so the app works at any path (GitHub Pages project site)
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(gitCommit()),
    __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // F7.6 — the 3D dice assets are cached for offline use, but at
      // *runtime* rather than in the precache manifest: precaching them
      // would push ~3 MB onto every user before first paint, including
      // everyone who never turns 3D on, which contradicts both N1/N6
      // (fast cold start) and Phase 7's "never a functional dependency."
      // Cache-first means the first 3D roll fetches them once and every
      // later roll — online or off — is served locally.
      workbox: {
        // Fonts are part of the look, so they must work offline too.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        globIgnores: [
          '**/world.*-*.js',
          '**/Dice-*.js',
          '**/dice-box.es-*.js',
          'assets/dice-box/**',
          'assets/ammo/**',
          'assets/themes/**',
        ],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/(world\.|Dice-|dice-box|ammo\/|themes\/)/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'lagalag-dice3d',
              expiration: { maxEntries: 32 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      // App must be fully usable before the service worker registers and if it
      // never does (N6, N8) — this only adds offline caching on top.
      manifest: {
        name: 'Lagalag — solo companion for The One Ring 2e',
        short_name: 'Lagalag',
        description:
          'Local-first solo companion for The One Ring 2e — dice, oracle, journeys, chronicle. Unofficial; no licensed content included.',
        theme_color: '#171b14',
        background_color: '#171b14',
        display: 'standalone',
        // The Lagalag mark (design/README.md): a rounded tile for desktops,
        // a full-bleed one for Android's masks.
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.ts'],
  },
});
