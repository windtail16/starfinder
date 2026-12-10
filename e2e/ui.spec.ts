/* 기기별 화면 검사: 주요 화면마다 ① 글자가 버튼·칸 밖으로 넘치는지 ② 누를 수 있는 요소끼리 겹치는지
   ③ 화면이 옆으로 밀리는지 확인하고, 화면을 찍어 결과물로 남김 */
import { test, expect, type Page } from '@playwright/test';

/** 날씨 응답 흉내(저녁 맑고 새벽 흐림) — 실제 날씨에 따라 화면이 달라지지 않게 */
function fakeWeather() {
  const now = Math.floor(Date.now() / 1000), start = now - (now % 3600) - 12 * 3600;
  const time = Array.from({ length: 72 }, (_, i) => start + i * 3600);
  const models: Record<string, Record<string, number[]>> = {};
  for (const [k, sh] of [['ecmwf_ifs025', 5], ['icon_seamless', 0], ['gfs_seamless', -5], ['jma_seamless', 10]] as const) {
    const tot = time.map((_, i) => Math.max(0, Math.min(100, (i % 24 < 16 ? 15 : 90) + sh)));
    models[k] = { cloud_cover: tot, cloud_cover_low: tot.map(v => v * 0.6), cloud_cover_mid: tot.map(v => v * 0.3), cloud_cover_high: tot.map(v => v * 0.2) };
  }
  return { status: 'ok', source: 'forecast', time, models, temperature_2m: time.map(() => -2), dew_point_2m: time.map(() => -3.5), wind_speed_10m: time.map(() => 3) };
}

async function open(page: Page) {
  await page.clock.install({ time: new Date('2026-12-15T21:00:00+09:00') }); // 밤 9시로 고정
  await page.route('**/*', r => {
    const u = r.request().url();
    if (u.includes('/api/weather')) return r.fulfill({ json: fakeWeather() });
    if (/fonts\.g|supabase|kakao/.test(u)) return r.abort();
    return r.continue();
  });
  await page.goto('/');
  await expect(page.locator('h1')).not.toContainText('불러오는', { timeout: 20_000 });
  await page.clock.runFor(1500);
}

type Issue = { kind: string; what: string; detail: string };
/** 화면 안의 문제를 찾아 목록으로 */
async function audit(page: Page, scope = 'body'): Promise<Issue[]> {
  return page.evaluate((scope) => {
    const out: { kind: string; what: string; detail: string }[] = [];
    const root = document.querySelector(scope) ?? document.body;
    const vis = (el: Element) => {
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.width > 1 && r.height > 1 && !el.closest('[hidden]');
    };
    const name = (el: Element) => {
      const t = (el.textContent || (el as HTMLInputElement).placeholder || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30);
      return `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''} "${t}"`;
    };
    // ① 글자 넘침: 버튼·칩·라벨 안의 글자가 상자보다 넓음 (말줄임표로 의도한 것은 제외)
    for (const el of root.querySelectorAll('button, .chip, .gfOk, a.btn, .kpi, .lv, select')) {
      if (!vis(el)) continue;
      const s = getComputedStyle(el);
      if (s.textOverflow === 'ellipsis' || s.overflowX === 'auto' || s.overflowX === 'scroll') continue;
      if (el.scrollWidth > el.clientWidth + 2) out.push({ kind: '글자 넘침', what: name(el), detail: `글자 ${el.scrollWidth}px > 상자 ${el.clientWidth}px` });
    }
    // ② 겹침: 누를 수 있는 요소끼리. 고정(fixed·sticky) 막대 밑으로 목록이 스크롤되는 건 정상이라 같은 층끼리만 비교
    const layer = (el: Element) => { for (let e: Element | null = el; e; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return e; } return null; };
    const hits = [...root.querySelectorAll('button, input, select, textarea, a[href], [role="button"]')]
      .filter(el => vis(el) && !el.closest('.redfab, .offline, .sheet, .gfTop, [aria-hidden="true"]'));
    const box = hits.map(el => el.getBoundingClientRect());
    for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
      const a = box[i], b = box[j];
      if (hits[i].contains(hits[j]) || hits[j].contains(hits[i]) || layer(hits[i]) !== layer(hits[j])) continue;
      if (hits[i].hasAttribute('data-overlay') || hits[j].hasAttribute('data-overlay')) continue; // 카드 위에 일부러 얹은 버튼(담기 별)
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 3 && oy > 3) out.push({ kind: '겹침', what: `${name(hits[i])} ↔ ${name(hits[j])}`, detail: `${Math.round(ox)}×${Math.round(oy)}px` });
    }
    // ③ 가로 스크롤
    const sw = document.documentElement.scrollWidth, vw = window.innerWidth;
    if (sw > vw + 1) out.push({ kind: '가로 넘침', what: '문서 전체', detail: `문서 폭 ${sw}px > 화면 ${vw}px` });
    return out;
  }, scope);
}

const report = (issues: Issue[]) => issues.map(i => `[${i.kind}] ${i.what} — ${i.detail}`).join('\n');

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
  await page.locator('.logBtns .gfOk').click();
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
  await expect(page.locator('.topbar')).not.toHaveClass(/on/);
  await page.locator('.b2main h2').nth(1).scrollIntoViewIfNeeded();
  await expect(page.locator('.topbar')).toHaveClass(/on/);
  await expect(page.locator('.topbar .tbSite')).toContainText('파주');
  await page.locator('.tbl tbody tr').first().click();
  await expect(page.locator('.dpanel')).toBeVisible();
  const box = await page.locator('.dpanel .chart svg').boundingBox();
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
  const y0 = await page.evaluate(() => scrollY);
  await item.click();
  await expect(page.locator('.toast')).toBeVisible();
  await page.clock.runFor(1500);
  const y1 = await page.evaluate(() => scrollY);
  expect(Math.abs(y1 - y0), '소식을 누른 뒤 스크롤 위치 변화').toBeLessThan(40);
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
  const chip = page.locator('.filters .chip', { hasText: '산개성단' });
  const n0 = +((await chip.textContent())!.match(/\d+/)![0]);
  await sel.selectOption('none');
  const n1 = +((await chip.textContent())!.match(/\d+/)![0]);
  expect(n1).toBeGreaterThanOrEqual(n0);
  await chip.click(); await closeF();
  await expect(page.locator('.lst p.small')).toContainText(`/ ${n1}개`);
});

test('탭을 열어 둔 채 자정이 지나면 오늘로 넘어감', async ({ page }) => {
  await open(page);
  await expect(page.locator('.datebox input')).toHaveValue('2026-12-15');
  // 탭을 다른 데 두었다가 다음 날 새벽에 돌아온 상황
  await page.clock.setSystemTime(new Date('2026-12-16T01:00:00+09:00'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('.datebox input')).toHaveValue('2026-12-16');
  await expect(page.locator('.wday').first()).toContainText('16');
});

test('볼 목록: 담기 → 링크로 다른 기기에서 불러오기 → 인쇄', async ({ page, browser }, info) => {
  await open(page);
  const stars = page.locator('.cardW .pstar');
  await stars.nth(0).click(); await stars.nth(1).click();
  await expect(page.locator('.planN').first()).toHaveText('2');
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

test('이번 주 언제 볼까', async ({ page }) => {
  await open(page);
  await expect(page.locator('.wday')).toHaveCount(7);
  await page.locator('.wday').nth(2).click();
  await expect(page.locator('.wday').nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.datebox input')).toHaveValue('2026-12-17');
});

test('처음 방문: 보는 도구 고르기', async ({ page }) => {
  await open(page);
  await expect(page.locator('.gearAsk')).toBeVisible();
  await page.getByRole('radio', { name: /쌍안경/ }).first().click();
  await expect(page.locator('.gearAsk')).toHaveCount(0);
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
  await expect(page.locator('.pushRow').first()).toContainText(/맑은 밤 알림 받기|홈 화면에 추가/);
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
