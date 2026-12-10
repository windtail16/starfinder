/* 화면 검사: 실제 빌드를 띄워 기기별로 글자 넘침·겹침·가로 스크롤을 확인하고 주요 화면을 찍어 둠.
   실행: npx playwright test  (CI: .github/workflows/ci.yml) */
import { defineConfig, devices } from '@playwright/test';

const local = !process.env.CI;
/** 헤드리스 Chromium에서도 지구본(WebGL)이 그려지게 */
const GL = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    serviceWorkers: 'block',
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    screenshot: 'only-on-failure',
  },
  projects: [
    // 아이폰(Safari와 같은 WebKit 엔진) — 작업용 컴퓨터에 WebKit이 없으면 CI에서만
    ...(local && !process.env.PW_WEBKIT ? [] : [
      { name: 'iphone-15', use: { ...devices['iPhone 15'] } },
      { name: 'iphone-se', use: { ...devices['iPhone SE'] } },
      { name: 'iphone-320', use: { ...devices['iPhone SE'], viewport: { width: 320, height: 640 } } },
    ]),
    { name: 'android', use: { ...devices['Pixel 7'], launchOptions: { args: GL } } },
    // 픽셀 비교 전용: 중간 폭(태블릿)과 가장 좁은 폭
    { name: 'tablet', testMatch: /visual/, use: { ...devices['Desktop Chrome'], viewport: { width: 860, height: 1100 }, launchOptions: { args: GL } } },
    { name: 'w320', testMatch: /visual/, use: { ...devices['Pixel 7'], viewport: { width: 320, height: 640 }, launchOptions: { args: GL } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, launchOptions: { args: GL } } },
  ],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: local,
    timeout: 60_000,
  },
});
