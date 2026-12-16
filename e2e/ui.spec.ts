/* 기기별 화면 검사: 주요 화면마다 ① 글자가 버튼·칸 밖으로 넘치는지 ② 누를 수 있는 요소끼리 겹치는지
   ③ 화면이 옆으로 밀리는지 확인하고, 화면을 찍어 결과물로 남김 */
import { test, expect, type Page } from '@playwright/test';
import { fakeWeather, open, audit, report } from './helpers';

test('계획 화면', async ({ page }, info) => {
  await open(page);
  await page.screenshot({ path: info.outputPath('plan.png'), fullPage: true, scale: 'css', animations: 'disabled' });
  expect(report(await audit(page)), '계획 화면 문제').toBe('');
});

test('지구본 크게 보기', async ({ page }, info) => {
  await open(page);
  // 넓은 화면은 지구본 '크게 보기', 휴대폰은 관측지 '바꾸기' → '지구본·광해 지도에서 고르기'
  const big = page.getByRole('button', { name: '크게 보기' });
  if (await big.isVisible()) await big.click();
  else {
    await page.locator('.siteBtn').click();
    await expect(page.locator('#sitePick')).toBeVisible();
    expect(report(await audit(page, '.panel')), '관측지 고르기 문제').toBe('');
    await page.getByRole('button', { name: /지도에서 고르기/ }).click();
  }
  await expect(page.locator('.gfull')).toBeVisible();
  await page.clock.runFor(1500);
  await page.screenshot({ path: info.outputPath('globe-big.png'), scale: 'css', animations: 'disabled' });
  expect(report(await audit(page, '.gfull, body')), '크게 보기 문제').toBe('');
});

test('현장 모드 · 기록 창', async ({ page }, info) => {
  await open(page);
  await page.locator('.logBtns').getByRole('button', { name: /관측 시작|이어서 기록/ }).click();
  await expect(page.locator('.field')).toBeVisible();
  await page.clock.runFor(800);
  await page.screenshot({ path: info.outputPath('field.png'), scale: 'css', animations: 'disabled' });
  expect(report(await audit(page, '.field')), '현장 모드 문제').toBe('');
  await page.locator('.fieldRow').first().click();
  await page.clock.runFor(500);
  await page.screenshot({ path: info.outputPath('field-sheet.png'), scale: 'css', animations: 'disabled' });
  expect(report(await audit(page, '[role=dialog]')), '기록 창 문제').toBe('');
});

test('가까운 어두운 곳', async ({ page }) => {
  await open(page);
  await page.locator('.siteBtn').click();
  await expect(page.locator('.spot').first()).toBeVisible();
  expect(report(await audit(page, '.panel')), '어두운 곳 목록 문제').toBe('');
  const name = (await page.locator('.spot b').first().textContent())!;
  await page.locator('.spot').first().click();
  await expect(page.locator('.siteBtn b')).toHaveText(name);
});

test('상세: 자세한 수치', async ({ page }) => {
  await open(page);
  await page.locator('.card').first().click();
  await page.locator('.adv summary').click();
  await expect(page.locator('.adv')).toContainText('적경·적위');
  await expect(page.locator('.adv')).toContainText('남중');
  expect(report(await audit(page, '.detail')), '자세한 수치 문제').toBe('');
});

test('PC: 위 맥락 바·상세 패널·그래프 말풍선', async ({ page }, info) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1100, 'PC 전용');
  await open(page);
  await expect(page.locator('.topbar')).not.toHaveClass(/\bon\b/);
  await page.locator('.b2main h2').nth(1).scrollIntoViewIfNeeded();
  await expect(page.locator('.topbar')).toHaveClass(/\bon\b/);
  await expect(page.locator('.topbar .tbSite')).toContainText('파주');
  await page.locator('.tbl tbody tr').first().click();
  await expect(page.locator('.dpanel')).toBeVisible();
  const box = await page.getByRole('img', { name: '밤 동안의 고도 변화 그래프' }).boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(page.locator('.dpanel .htip')).toBeVisible();
  await page.waitForTimeout(400); // 패널이 미끄러져 들어오는 시간
  await page.screenshot({ path: info.outputPath('desk.png'), scale: 'css', animations: 'disabled' });
  expect(report(await audit(page, '.dpanel')), '상세 패널 문제').toBe('');
  await page.keyboard.press('Escape');
  await expect(page.locator('.dpanel')).toHaveCount(0);
});

test('하늘 소식: 눌러도 화면이 튀지 않음', async ({ page }) => {
  await open(page);
  const item = page.locator('.newsItem').nth(1);
  await item.scrollIntoViewIfNeeded();
  // 위쪽 내용 높이가 바뀌어도(먼 날짜는 날씨 칸이 줄어듦) 누른 항목은 화면의 같은 자리에 있어야 함
  const b0 = (await item.boundingBox())!, y0 = b0.y;
  await page.mouse.click(b0.x + 20, b0.y + b0.height / 2); // 자동 스크롤 없이 그 자리를 누름
  await expect(page.locator('.toast')).toBeVisible();
  await page.clock.runFor(1500);
  const y1 = (await item.boundingBox())!.y;
  expect(Math.abs(y1 - y0), '소식을 누른 뒤 항목이 화면에서 움직인 거리').toBeLessThan(40);
  await expect(item).toHaveAttribute('aria-pressed', 'true');
});

test('문구: 예전 이름이 화면에 다시 나오지 않음', async ({ page }) => {
  const { RETIRED } = await import('../src/lib/labels');
  const check = async (where: string) => {
    const text = await page.evaluate(() => document.body.innerText);
    for (const w of RETIRED) expect(text.includes(w), `${where}에 '${w}'`).toBe(false);
  };
  await open(page);
  await check('계획 화면');
  await page.locator('.setLine').click(); await page.waitForTimeout(300); await check('설정 서랍');
  await page.keyboard.press('Escape');
  await page.locator('.card').first().click(); await check('상세');
  await page.goto('/#/log'); await check('관측 기록');
  await page.goto('/#/sky/M42'); await page.getByRole('button', { name: '손으로 둘러보기' }).click(); await check('하늘 보기');
});

test('상태 공유: 추천 카드는 목록 필터를 바꾸지 않고, 칩 숫자 = 목록 개수', async ({ page }) => {
  await open(page);
  const sel = page.getByRole('combobox', { name: '난이도 범위' });
  const apply = page.getByRole('button', { name: '적용' });
  const openF = async () => { if (!(await sel.isVisible())) await page.locator('.fbar button', { hasText: '필터' }).first().click(); };
  const closeF = async () => { if (await apply.isVisible()) await apply.click(); };
  await openF(); const before = await sel.inputValue(); await closeF();
  await page.locator('.card').first().click();
  await openF(); expect(await sel.inputValue(), '추천 카드를 눌러도 난이도 범위 그대로').toBe(before);
  // '안 보이는 천체도'로 넓히면 종류 칩 숫자도 함께 늘어나고, 칩을 누르면 그 숫자만큼 나옴
  const chip = page.getByRole('group', { name: '목록 필터' }).getByRole('button', { name: /^산개성단/ });
  const n0 = +((await chip.textContent())!.match(/\d+/)![0]);
  await sel.selectOption('none');
  const n1 = +((await chip.textContent())!.match(/\d+/)![0]);
  expect(n1).toBeGreaterThanOrEqual(n0);
  await chip.click(); await closeF();
  await expect(page.getByText(/^\d+ \/ \d+개/)).toContainText(`/ ${n1}개`);
});

test('탭을 열어 둔 채 자정이 지나면 오늘로 넘어감', async ({ page }) => {
  await open(page);
  await expect(page.getByLabel('관측 날짜 (저녁 기준)')).toHaveValue('2026-12-15');
  // 탭을 다른 데 두었다가 다음 날 새벽에 돌아온 상황
  await page.clock.setSystemTime(new Date('2026-12-16T01:00:00+09:00'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByLabel('관측 날짜 (저녁 기준)')).toHaveValue('2026-12-16');
  await expect(page.locator('.wday').first()).toContainText('16');
});

test('볼 목록: 담기 → 링크로 다른 기기에서 불러오기 → 인쇄', async ({ page, browser }, info) => {
  await open(page);
  const stars = page.locator('.cardW .pstar');
  await stars.nth(0).click(); await stars.nth(1).click();
  await expect(page.locator('#planT span').first()).toHaveText('2');
  expect(report(await audit(page, '.planPanel')), '볼 목록 화면 문제').toBe('');
  await page.getByRole('button', { name: '휴대폰으로 보내기' }).first().click();
  await expect(page.getByRole('img', { name: 'QR 코드' }).locator('svg')).toBeVisible();
  const url = await page.getByRole('dialog').getByRole('textbox', { name: '공유 링크' }).inputValue();
  expect(url).toContain('#/plan?');
  await page.getByRole('button', { name: '닫기' }).click();
  // 캘린더 파일
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '캘린더에 추가' }).first().click()]);
  const fs = await import('node:fs');
  const ics = fs.readFileSync((await dl.path())!, 'utf8');
  expect(ics).toContain('BEGIN:VEVENT'); expect(ics).toContain('별 보기');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.printPlan tbody tr')).toHaveCount(2);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath('print.png') });
  await page.emulateMedia({ media: 'screen' });
  // 다른 기기(새 브라우저)에서 링크 열기
  const other = await (await browser.newContext({ viewport: page.viewportSize()! })).newPage();
  await other.clock.install({ time: new Date('2026-12-15T21:00:00+09:00') });
  await other.goto(url.replace(/^https?:\/\/[^/]+/, ''));
  await other.getByRole('button', { name: '불러오기' }).click();
  await expect(other.locator('.planPanel .planItem')).toHaveCount(2);
});

test('2주 안에 언제 볼까', async ({ page }) => {
  await open(page);
  await expect(page.locator('.wday')).toHaveCount(14);
  await page.locator('.wday').nth(2).click();
  await expect(page.locator('.wday').nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('관측 날짜 (저녁 기준)')).toHaveValue('2026-12-17');
});

test('처음 방문: 보는 도구 고르기', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('region', { name: '무엇으로 보나요?' })).toBeVisible();
  await page.getByRole('radio', { name: /쌍안경/ }).first().click();
  await expect(page.getByRole('region', { name: '무엇으로 보나요?' })).toHaveCount(0);
  await expect(page.locator('.setLine')).toContainText('쌍안경');
  expect(report(await audit(page)), '도구 고른 뒤 화면 문제').toBe('');
});

test('장비·하늘 설정', async ({ page }, info) => {
  await open(page);
  await page.locator('.setLine').click();
  await expect(page.getByRole('dialog', { name: '장비·하늘 설정' })).toBeVisible();
  await page.waitForTimeout(400); // 서랍이 미끄러져 들어오는 시간(실제 시간)
  await page.screenshot({ path: info.outputPath('gear.png'), scale: 'css', animations: 'disabled' });
  expect(report(await audit(page, '[role=dialog]')), '설정 창 문제').toBe('');
});

test('관측 기록 목록', async ({ page }, info) => {
  await open(page);
  await page.goto('/#/log');
  await page.clock.runFor(800);
  await page.screenshot({ path: info.outputPath('log.png'), fullPage: true, scale: 'css', animations: 'disabled' });
  expect(report(await audit(page)), '기록 목록 문제').toBe('');
});

test('하늘 보기 (AR)', async ({ page }, info) => {
  await open(page);
  await page.goto('/#/sky/M42');
  await expect(page.locator('.skyAsk')).toBeVisible();
  await page.clock.runFor(800);
  expect(report(await audit(page, '.skyView')), '하늘 보기 시작 화면 문제').toBe('');
  await page.getByRole('button', { name: '손으로 둘러보기' }).click();
  await page.clock.runFor(800);
  await page.screenshot({ path: info.outputPath('sky.png'), scale: 'css', animations: 'disabled' });
  await expect(page.locator('.skyTarget')).toContainText('오리온 대성운');
  expect(report(await audit(page, '.skyView')), '하늘 보기 화면 문제').toBe('');
  // 시각 미리 보기
  await page.getByRole('button', { name: '1시간 후' }).click();
  await expect(page.locator('.skyInfo')).toContainText('22:00 미리 보기');
  await page.getByRole('button', { name: /가장 좋은 때/ }).click();
  await expect(page.locator('.skyInfo')).toContainText('미리 보기');
  await page.getByRole('button', { name: '지금', exact: true }).click();
  await expect(page.locator('.skyInfo')).toContainText('지금 21:00');
});

test('내 수집: 기록한 천체가 진행도·목록 표시·필터에 반영', async ({ page }, info) => {
  await open(page);
  await expect(page.locator('#colT')).toHaveText('내 수집');
  await expect(page.getByRole('progressbar', { name: /메시에 천체 0 \/ 110/ })).toBeAttached();
  // 기록 2개(M45 잘 보임, M42 못 봄) 넣고 새로고침
  await page.evaluate(() => new Promise<void>((res, rej) => {
    const rq = indexedDB.open('starfinder-log');
    rq.onerror = () => rej(rq.error);
    rq.onsuccess = () => {
      const tx = rq.result.transaction('observations', 'readwrite');
      const st = tx.objectStore('observations');
      const base = { sessionId: 's1', objectType: 'open', observedAt: Date.now(), altitude: null, azimuth: null, cloud: null, updatedAt: Date.now() };
      st.put({ ...base, id: 'o1', objectId: 'M45', objectName: '플레이아데스', rating: 4 });
      st.put({ ...base, id: 'o2', objectId: 'M42', objectName: '오리온 대성운', rating: 1 });
      tx.oncomplete = () => res();
    };
  }));
  await page.reload();
  await expect(page.locator('h1')).not.toContainText('불러오는', { timeout: 20_000 });
  await page.clock.runFor(1500);
  await expect(page.getByRole('progressbar', { name: /메시에 천체 1 \/ 110/ })).toBeAttached();
  await expect(page.locator('.colPanel')).not.toContainText('M45');
  await page.locator('.colPanel').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('collection.png'), scale: 'css', animations: 'disabled' });
  expect(report(await audit(page, '.colPanel')), '수집 패널 문제').toBe('');
  // 목록: 검색하면 '봤음' 표시, '안 본 것만'이면 빠짐
  await page.getByPlaceholder(/이름·번호 검색/).fill('M45');
  await expect(page.locator('.tbl .seenTag')).toHaveCount(1);
  if (await page.locator('.fbtn').isVisible()) await page.locator('.fbtn').click();
  await page.getByRole('button', { name: '안 본 것만' }).click();
  await expect(page.locator('.tbl tbody tr')).toHaveCount(0);
});

test('맑은 밤 알림 버튼', async ({ page }) => {
  await open(page);
  // iPhone(사파리 탭)은 홈 화면에 추가 안내, 그 밖에는 켜기 버튼
  await expect(page.getByRole('button', { name: '맑은 밤 알림 받기' }).or(page.getByText(/홈 화면에 추가/)).first()).toBeAttached();
});

test('광해 정밀 조각을 받아 하늘 밝기에 씀', async ({ page }) => {
  const got = page.waitForResponse(r => /\/lp\/2025\/binary_tile_\d+_\d+\.dat\.gz$/.test(r.url()) && r.ok());
  await open(page);
  await got;
});

test('대화상자 접근성: Tab 가두기·Esc·초점 되돌리기·배경 스크롤 잠금', async ({ page }) => {
  await open(page);
  const opener = page.locator('.setLine');
  await opener.click();
  const dlg = page.getByRole('dialog', { name: '장비·하늘 설정' });
  await expect(dlg).toBeVisible();
  for (let i = 0; i < 40; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), 'Tab이 창 밖으로 나감').toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow), '배경 스크롤').toBe('hidden');
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(opener).toBeFocused();
});

test('2주 띠: 다음 주로 넘기고, 다음 주 날짜를 고르면 그 주가 보임', async ({ page }) => {
  await open(page);
  const strip = page.getByRole('list').filter({ has: page.locator('.wday') });
  await expect(page.locator('.wday').nth(10)).not.toBeInViewport();
  await page.getByRole('button', { name: '다음 주' }).click();
  await page.clock.runFor(1000);
  await expect(page.locator('.wday').nth(10)).toBeInViewport();
  await page.locator('.wday').nth(10).click();
  await expect(page.getByRole('button', { name: '다음 주' })).toHaveAttribute('aria-pressed', 'true');
  expect(await strip.evaluate(e => e.scrollLeft)).toBeGreaterThan(50);
});
