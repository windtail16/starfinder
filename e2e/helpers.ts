/* e2e 공통: 날씨 흉내, 앱 열기(밤 9시 고정), 화면 검사 */
import { expect, type Page } from '@playwright/test';

/** 날씨 응답 흉내(저녁 맑고 새벽 흐림) — 실제 날씨에 따라 화면이 달라지지 않게 */
export function fakeWeather() {
  const now = Math.floor(Date.now() / 1000), start = now - (now % 3600) - 12 * 3600;
  const time = Array.from({ length: 72 }, (_, i) => start + i * 3600);
  const models: Record<string, Record<string, number[]>> = {};
  for (const [k, sh] of [['ecmwf_ifs025', 5], ['icon_seamless', 0], ['gfs_seamless', -5], ['jma_seamless', 10]] as const) {
    const tot = time.map((_, i) => Math.max(0, Math.min(100, (i % 24 < 16 ? 15 : 90) + sh)));
    models[k] = { cloud_cover: tot, cloud_cover_low: tot.map(v => v * 0.6), cloud_cover_mid: tot.map(v => v * 0.3), cloud_cover_high: tot.map(v => v * 0.2) };
  }
  return { status: 'ok', source: 'forecast', time, models, temperature_2m: time.map(() => -2), dew_point_2m: time.map(() => -3.5), wind_speed_10m: time.map(() => 3) };
}

export async function open(page: Page) {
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

export type Issue = { kind: string; what: string; detail: string };
/** 화면 안의 문제를 찾아 목록으로 */
export async function audit(page: Page, scope = 'body'): Promise<Issue[]> {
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
      .filter(el => vis(el) && !el.closest('.redfab, .offline, .gfTop, [aria-hidden="true"]'));
    // 스크롤 상자(overflow) 밖으로 나가 잘린 부분은 보이지 않으므로 잘린 뒤의 영역으로 비교
    const clip = (el: Element) => {
      const r = el.getBoundingClientRect(); let { left, top, right, bottom } = r;
      for (let e = el.parentElement; e; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible') { const c = e.getBoundingClientRect(); left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom); }
      }
      return { left, top, right, bottom };
    };
    const box = hits.map(clip);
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

export const report = (issues: Issue[]) => issues.map(i => `[${i.kind}] ${i.what} — ${i.detail}`).join('\n');
