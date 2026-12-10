/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // 관측지는 통신이 약한 곳이 많아 앱 셸과 데이터를 기기에 저장해 오프라인에서도 열리게 함
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Starfinder · 오늘 밤 별보기',
        short_name: 'Starfinder',
        description: '관측지와 날짜에 맞춰 볼 수 있는 천체를 난이도·최적 시각·날씨와 함께 정리해 주는 별관측 도우미',
        lang: 'ko',
        theme_color: '#0b0e1d',
        background_color: '#0b0e1d',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 앱 코드와 천체·지명·경계·광해 데이터는 설치 때 미리 저장
        globPatterns: ['**/*.{js,css,html,svg,png}', 'data/*.json'],
        globIgnores: ['tex/**'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api\//],
        importScripts: ['/push-sw.js'],
        runtimeCaching: [
          {
            // 지구본 사진은 처음 볼 때 저장해 두고 이후엔 저장본 사용
            urlPattern: ({ url }) => url.pathname.startsWith('/tex/'),
            handler: 'CacheFirst',
            options: { cacheName: 'textures', expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 90 } },
          },
          {
            // 날씨는 항상 새로 받되, 오프라인이면 마지막으로 받은 값
            urlPattern: ({ url }) => url.pathname.startsWith('/api/weather'),
            handler: 'NetworkFirst',
            options: { cacheName: 'weather', networkTimeoutSeconds: 6, expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 3 } },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // 잘 안 바뀌는 라이브러리는 따로 묶어서, 앱을 다시 배포해도 재방문자는 다시 받지 않게
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return;
          if (id.includes('/three/')) return 'three';
          if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/scheduler/')) return 'react';
          if (id.includes('/dexie')) return 'dexie';
          if (id.includes('/astronomy-engine/')) return 'astronomy';
        },
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'api/**/*.test.ts'] },
});
