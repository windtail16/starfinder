/* 픽셀 비교(작업용 컴퓨터 전용): Tailwind로 옮기는 동안 화면이 1px이라도 바뀌면 실패.
   기준 이미지 만들기: npx playwright test visual --update-snapshots
   글꼴·GPU가 다른 CI에서는 건너뜀. 지구본·하늘 보기 캔버스(WebGL)는 가리고 비교 */
import { test, expect, type Page } from '@playwright/test';
import { open } from './helpers';

test.skip(!!process.env.CI, '작업용 컴퓨터에서만');
test.describe.configure({ mode: 'parallel', retries: 1 }); // 우연한 흔들림만 다시 — 진짜 차이는 두 번 다 실패

const shot = async (page: Page, name: string, full = true) => {
  await page.mouse.move(1, 1);
  if (full) await page.evaluate(() => window.scrollTo(0, 0)); // 붙는 막대 위치가 스크롤에 따라 달라지지 않게
  await page.waitForLoadState('networkidle');
  await page.clock.runFor(600);
  await expect(page).toHaveScreenshot(`${name}.png`, {
    fullPage: full, animations: 'disabled', caret: 'hide',
    mask: [page.locator('canvas'), page.locator('.toast')], maskColor: '#ff00ff',
    maxDiffPixelRatio: 0.0005, timeout: 15_000,
  });
};

test('v 메인', async ({ page }) => {
  await open(page); await shot(page, 'main');
  await page.getByRole('radio', { name: /망원경/ }).first().click();
  await shot(page, 'main-scope');
});
test('v 상세', async ({ page }) => {
  await open(page);
  await page.locator('.card').first().click();
  const adv = page.locator('.adv summary'); if (await adv.isVisible()) await adv.click();
  await shot(page, 'detail');
});
test('v 목록 필터', async ({ page }) => {
  await open(page);
  const f = page.locator('.fbtn'); if (await f.isVisible()) await f.click();
  await page.locator('.tbl').scrollIntoViewIfNeeded();
  await shot(page, 'list-filter', false);
});
test('v 관측지 패널', async ({ page }) => { await open(page); await page.locator('.siteBtn').click(); await page.locator('.spot').first().waitFor(); await shot(page, 'site', false); });
test('v 장비 서랍', async ({ page }) => { await open(page); await page.locator('.setLine').click(); await shot(page, 'gear', false); });
test('v 볼 목록·공유', async ({ page }) => {
  await open(page);
  const stars = page.locator('.cardW .pstar'); await stars.nth(0).click(); await stars.nth(1).click();
  await shot(page, 'plan');
  await page.getByRole('button', { name: '휴대폰으로 보내기' }).first().click();
  await page.getByRole('img', { name: 'QR 코드' }).locator('svg').waitFor();
  await shot(page, 'share', false);
});
test('v 현장 모드·기록 창', async ({ page }) => {
  await open(page);
  await page.locator('.logBtns').getByRole('button', { name: /관측 시작|이어서 기록/ }).click();
  await shot(page, 'field');
  await page.locator('.fieldRow').first().click();
  await shot(page, 'field-sheet', false);
});
test('v 관측 기록', async ({ page }) => { await open(page); await page.goto('/#/log'); await shot(page, 'log'); });
test('v 하늘 보기', async ({ page }) => {
  await open(page); await page.goto('/#/sky/M42');
  await page.getByRole('button', { name: '손으로 둘러보기' }).click();
  await shot(page, 'sky', false);
});
test('v 지구본 크게', async ({ page }) => {
  await open(page);
  const big = page.getByRole('button', { name: '크게 보기' });
  if (await big.isVisible()) { await big.click(); await shot(page, 'globe-big', false); }
  else { await page.locator('.siteBtn').click(); await page.getByRole('button', { name: /지도에서 고르기/ }).click(); await shot(page, 'globe-big', false); }
});
test('v PC 오른쪽 단 전체', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'PC만');
  await open(page);
  // 오른쪽 단은 자체 스크롤이라 전체 화면 캡처에서 잘림 → 펼쳐서 찍음
  await page.addStyleTag({ content: '.b2side{position:static!important;max-height:none!important;overflow:visible!important}' });
  await shot(page, 'side');
});
test('v PC 맥락 바·상세 패널', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'PC만');
  await open(page);
  await page.locator('.b2main h2').nth(1).scrollIntoViewIfNeeded();
  await expect(page.locator('.topbar')).toHaveClass(/\bon\b/);
  await page.locator('.tbl tbody tr').first().click();
  await page.locator('.dpanel').waitFor();
  await shot(page, 'desk', false);
  await page.locator('.dpanel').evaluate(e => { e.style.bottom = 'auto'; e.style.maxHeight = 'none'; e.style.overflow = 'visible'; e.style.position = 'absolute'; });
  await shot(page, 'dpanel');
});
test('v 장소 검색 목록', async ({ page }) => {
  await open(page);
  await page.locator('.siteBtn').click();
  await page.locator('.sitePick').getByRole('combobox').fill('파주');
  await page.locator('.sitePick').getByRole('listbox').waitFor();
  await page.clock.runFor(800);
  await shot(page, 'search', false);
});
test('v 관측 보고서', async ({ page }) => {
  await open(page);
  await page.locator('.logBtns').getByRole('button', { name: /관측 시작|이어서 기록/ }).click();
  await page.getByRole('button', { name: /관측 종료/ }).click();
  await page.getByRole('button', { name: '끝내기' }).click();
  await page.waitForURL(/#\/log\//);
  await shot(page, 'report');
  await page.emulateMedia({ media: 'print' });
  await shot(page, 'report-print');
  await page.emulateMedia({ media: 'screen' });
  await page.goto('/#/log');
  await shot(page, 'log-list');
});
test('v 볼 목록 인쇄', async ({ page }) => {
  await open(page);
  const stars = page.locator('.cardW .pstar'); await stars.nth(0).click(); await stars.nth(1).click();
  await page.emulateMedia({ media: 'print' });
  await shot(page, 'plan-print');
});
