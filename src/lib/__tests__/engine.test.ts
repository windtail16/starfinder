import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { night, evaluate, nelmFromSB, bortleSB, dirName, altAz } from '../engine';
import type { CatalogObject, Cloud, Scope } from '../types';

const catalog: CatalogObject[] = JSON.parse(readFileSync('public/data/catalog.json', 'utf8'));
const scope: Scope = { aperture: 203, focal: 1200, eyepieces: [25, 10], afov: 52 };
const KST = 540;
const kst = (d: Date | null) => (d ? new Date(d.getTime() + KST * 60000).toISOString().slice(11, 16) : null);
const minutes = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const near = (actual: string | null, expected: string, tol = 4) => {
  expect(actual).not.toBeNull();
  expect(Math.abs(minutes(actual!) - minutes(expected))).toBeLessThanOrEqual(tol);
};
const evalAt = (opts: { lat: number; lon: number; date: string; bortle: number; cloudAt?: (ms: number) => Cloud | null }) => {
  const n = night({ lat: opts.lat, lon: opts.lon, dateStr: opts.date, tzMin: KST });
  return { n, res: evaluate(n, catalog, { bortle: opts.bortle, minAlt: 20, scope, cloudAt: opts.cloudAt }) };
};
const PAJU = { lat: 37.76, lon: 126.78 };

describe('night(): 해·달·박명', () => {
  // 기준값: 한국천문연구원 서울 2026-12-07 일몰 17:14, 일출 07:38 부근 (파주는 서쪽이라 1~2분 이름)
  it('파주 12월 7일 일몰·일출이 서울 공식값과 몇 분 이내', () => {
    const n = night({ ...PAJU, dateStr: '2026-12-07', tzMin: KST });
    near(kst(n.sunset), '17:13');
    near(kst(n.sunrise), '07:36', 5);
  });
  it('천문박명(해 고도 -18°)은 일몰 뒤 약 1시간 반', () => {
    const n = night({ ...PAJU, dateStr: '2026-12-07', tzMin: KST });
    const gap = (n.dusk!.getTime() - n.sunset!.getTime()) / 60000;
    expect(gap).toBeGreaterThan(85);
    expect(gap).toBeLessThan(100);
  });
  it('12월 9일 신월 직전엔 달이 거의 없고, 12월 24일 보름엔 거의 꽉 참', () => {
    expect(night({ ...PAJU, dateStr: '2026-12-07', tzMin: KST }).moonFrac).toBeLessThan(0.05);
    expect(night({ ...PAJU, dateStr: '2026-12-24', tzMin: KST }).moonFrac).toBeGreaterThan(0.95);
  });
  it('10분 간격 격자가 일몰부터 일출까지 이어짐', () => {
    const n = night({ ...PAJU, dateStr: '2026-12-07', tzMin: KST });
    expect(n.grid[1].ms - n.grid[0].ms).toBe(600000);
    expect(n.grid[0].ms).toBe(n.sunset!.getTime());
    expect(n.grid.at(-1)!.ms).toBeLessThanOrEqual(n.sunrise!.getTime() + 1);
  });
});

describe('하늘 밝기 보조 함수', () => {
  it('하늘이 어두울수록 맨눈 한계등급이 높음', () => {
    expect(nelmFromSB(21.6)).toBeGreaterThan(nelmFromSB(19.5));
    expect(nelmFromSB(19.5)).toBeGreaterThan(nelmFromSB(17.8));
  });
  it('보틀 등급 → 하늘 밝기, 모르는 값은 19.5', () => {
    expect(bortleSB(3)).toBe(21.3);
    expect(bortleSB(42)).toBe(19.5);
  });
  it('방위각 → 16방위', () => {
    expect(dirName(0)).toBe('북'); expect(dirName(90)).toBe('동'); expect(dirName(180)).toBe('남'); expect(dirName(359)).toBe('북');
  });
  it('천정 근처 천체는 고도 약 90°', () => {
    const { alt } = altAz(5, 37.76, 5, 37.76); // 시간각 0, 적위 = 위도
    expect(alt).toBeGreaterThan(89.5);
  });
});

describe('evaluate(): 난이도 판정이 아마추어 경험과 맞는지', () => {
  const cls = (res: ReturnType<typeof evalAt>['res'], id: string) => res.find(r => r.o.id === id)?.cls;
  it('오리온 대성운(M42)은 밝은 교외에서도 쉬움', () => {
    expect(cls(evalAt({ ...PAJU, date: '2026-12-07', bortle: 6 }).res, 'M42')).toBe('easy');
  });
  it('바람개비 은하(M101)처럼 표면이 어두운 은하는 도시에서 보기 힘들고 시골에선 나아짐', () => {
    const city = cls(evalAt({ ...PAJU, date: '2026-12-07', bortle: 8 }).res, 'M101');
    const dark = cls(evalAt({ ...PAJU, date: '2026-12-07', bortle: 3 }).res, 'M101');
    expect(['none', 'hard']).toContain(city);
    expect(['medium', 'easy']).toContain(dark);
  });
  it('보름달 밤엔 같은 하늘이라도 은하가 더 어려워짐', () => {
    const rank = { easy: 3, medium: 2, hard: 1, none: 0 } as const;
    const newMoon = evalAt({ ...PAJU, date: '2026-12-07', bortle: 3 }).res.find(r => r.o.id === 'M33')!;
    const fullMoon = evalAt({ ...PAJU, date: '2026-12-24', bortle: 3 }).res.find(r => r.o.id === 'M33')!;
    expect(rank[fullMoon.cls]).toBeLessThan(rank[newMoon.cls]);
  });
  it('시리우스 B는 밝기와 상관없이 어려움으로 고정', () => {
    expect(cls(evalAt({ ...PAJU, date: '2026-12-07', bortle: 6 }).res, 'SiriusB')).toBe('hard');
  });
  it('지평선 위로 안 뜨는 남쪽 하늘 천체는 결과에 없음', () => {
    const { res } = evalAt({ ...PAJU, date: '2026-12-07', bortle: 3 });
    expect(res.find(r => r.o.id === 'NGC 5139')).toBeUndefined(); // 오메가 센타우리, 적위 -47°
  });
});

describe('evaluate(): 구름 반영', () => {
  it('구름 낀 시간을 피해 가장 좋은 시각을 옮기고, 원래 최적 시각도 남김', () => {
    const base = evalAt({ ...PAJU, date: '2026-12-07', bortle: 6 });
    const m42 = base.res.find(r => r.o.id === 'M42')!;
    // 원래 최적 시각 앞뒤 1시간만 흐림
    const cloudy = (ms: number): Cloud => {
      const eff = Math.abs(ms - m42.best.ms) <= 3600000 ? 1 : 0;
      return { eff, total: eff * 100, low: eff * 100, mid: 0, high: 0, spread: 0 };
    };
    const withCloud = evalAt({ ...PAJU, date: '2026-12-07', bortle: 6, cloudAt: cloudy }).res.find(r => r.o.id === 'M42')!;
    expect(Math.abs(withCloud.best.ms - m42.best.ms)).toBeGreaterThan(3600000);
    expect(withCloud.best.cloud).toBe(0);
    expect(withCloud.idealBest.ms).toBe(m42.best.ms);
  });
  it('밤새 흐리면 추천 점수가 크게 내려감', () => {
    const clear = evalAt({ ...PAJU, date: '2026-12-07', bortle: 6 }).res.find(r => r.o.id === 'M45')!;
    const allCloudy = evalAt({ ...PAJU, date: '2026-12-07', bortle: 6, cloudAt: () => ({ eff: 1, total: 100, low: 100, mid: 0, high: 0, spread: 0 }) }).res.find(r => r.o.id === 'M45')!;
    expect(allCloudy.rec).toBeLessThan(clear.rec - 5);
  });
});

describe('보는 도구: 맨눈 · 쌍안경 · 망원경', () => {
  const EYE: Scope = { kind: 'eye', aperture: 7, focal: 0, eyepieces: [], afov: 0 };
  const BINO: Scope = { kind: 'bino', aperture: 50, focal: 0, eyepieces: [], afov: 0 };
  const run = (sc: Scope, bortle: number) => {
    const n = night({ ...PAJU, dateStr: '2026-12-12', tzMin: KST }); // 그믐 무렵
    return evaluate(n, catalog, { bortle, minAlt: 20, scope: sc });
  };
  const seen = (r: ReturnType<typeof run>) => r.filter(x => x.cls !== 'none');
  const cls = (r: ReturnType<typeof run>, id: string) => r.find(x => x.o.id === id)?.cls;
  it('도구가 클수록 보이는 천체가 많음', () => {
    for (const b of [3, 8]) {
      const e = seen(run(EYE, b)).length, bi = seen(run(BINO, b)).length, s = seen(run(scope, b)).length;
      console.log(`보틀 ${b}: 맨눈 ${e} · 쌍안경 ${bi} · 망원경 ${s}`);
      expect(e).toBeLessThan(bi); expect(bi).toBeLessThan(s);
    }
  });
  it('맨눈: 플레이아데스는 도시에서도, 안드로메다는 시골에서만', () => {
    expect(cls(run(EYE, 8), 'M45')).not.toBe('none');
    expect(cls(run(EYE, 8), 'M31')).toBe('none');
    expect(cls(run(EYE, 3), 'M31')).not.toBe('none');
    expect(cls(run(EYE, 3), 'M51')).toBe('none'); // 소용돌이 은하는 맨눈 불가
  });
  it('쌍안경 안내 문구', () => {
    expect(run(BINO, 4).find(x => x.o.id === 'M45')!.eyepiece).toMatch(/쌍안경/);
    expect(run(EYE, 4).find(x => x.o.id === 'M45')!.eyepiece).toMatch(/맨눈/);
  });
});

describe('남중·대기 질량', () => {
  it('오리온 대성운: 12월 15일 파주 0시 반쯤 남중, 고도 약 47°', async () => {
    const { transit, airmass } = await import('../engine');
    const n = night({ ...PAJU, dateStr: '2026-12-15', tzMin: KST });
    const r = evaluate(n, catalog, { bortle: 6, minAlt: 20, scope }).find(x => x.o.id === 'M42')!;
    const tr = transit(n, r.eqDate!.ra, r.eqDate!.dec)!;
    near(kst(new Date(tr.ms)), '00:34', 4); // 지방항성시 계산값과 비교
    expect(tr.alt).toBeCloseTo(46.8, 0);
    expect(airmass(90)).toBeCloseTo(1, 2);
    expect(airmass(30)).toBeCloseTo(2, 1);
  });
});
