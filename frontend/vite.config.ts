/// <reference types="vitest/config" />
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // 'prompt' (not 'autoUpdate'): the new service worker still installs
      // itself in the background the moment it's available, but registerSW()
      // in main.tsx decides WHEN a currently-open tab actually reloads onto
      // it (a toast with a Reload button) instead of the tab being swapped
      // out from under someone mid-form. injectRegister is off because
      // registerSW() there is a manual call to the same virtual module —
      // leaving auto-injection on would register the service worker twice.
      registerType: 'prompt',
      injectRegister: false,
      // Static-asset precaching only (JS/CSS/HTML/fonts/icons) — the app
      // shell loads with zero connectivity. Deliberately NOT caching API
      // responses at the service-worker level: React Query's persisted
      // cache (see main.tsx) already handles "show last-known data
      // offline" at the app layer, where it can respect auth and get
      // cleared on logout. A service-worker-level API cache would be a
      // second, harder-to-invalidate copy of the same data with none of
      // that logout-safety.
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
      manifest: {
        // Stable app identity independent of start_url — without this,
        // Chrome's Android WebAPK minting/update logic has to infer
        // identity from the URL, which is a known source of install/update
        // quirks (including "app not installed"-style failures) on older
        // Chrome builds. Recommended by the current manifest spec for
        // exactly this reason.
        id: '/',
        name: 'SchoolHub Africa',
        short_name: 'SchoolHub',
        description: 'Multi-tenant School ERP for African schools',
        lang: 'en',
        categories: ['education', 'productivity'],
        theme_color: '#863bff',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 5173,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Forked workers: thread workers intermittently failed to load this config
    // ("Cannot read properties of undefined (reading 'config')") on full runs.
    pool: 'forks',
  },
})
