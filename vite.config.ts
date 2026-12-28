/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:",
  "font-src 'self'", "connect-src 'self'", "worker-src 'self' blob:", "manifest-src 'self'",
  "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');

/** Added at build time only: the dev server needs inline styles and a websocket. */
const csp: Plugin = {
  name: 'casco-csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
};

/** The manifest opens the 1765 game; without it a phone's home screen keeps the address it was added from. */
const ownIcon: Plugin = {
  name: 'casco-own-home-screen',
  enforce: 'post',
  apply: 'build',
  transformIndexHtml: { order: 'post', handler: (html, ctx) => (/(roads|cause)\.html$/.test(ctx.path) ? html.replace(/<link rel="manifest"[^>]*>/, '') : html) },
};

export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(pkg.version) },
  test: { include: ['tests/sim/**/*.test.ts', 'tests/ui/**/*.test.ts'], testTimeout: 30_000 },
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 900, rolldownOptions: { input: ['index.html', 'war.html', 'roads.html', 'cause.html'] } },
  plugins: [
    csp,
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icon-180.png', 'icon.svg'],
      // without these two a new version waits until every old page is closed, which on a phone can be never
      // war.html is the address the campaign was first tried at; it forwards to the main page
      workbox: { skipWaiting: true, clientsClaim: true, navigateFallbackDenylist: [/war\.html/, /roads\.html/, /cause\.html/], ignoreURLParametersMatching: [/./], globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,webmanifest}'] },
      manifest: {
        name: 'Boston, 1765', short_name: 'Boston', description: 'Run the Revolution from a map of New England.',
        display: 'standalone', orientation: 'portrait',
        theme_color: '#1b2736', background_color: '#1b2736',
        start_url: './', scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
    ownIcon,
  ],
});
