/* 하늘 소식: 유성우 극대, 월식·일식, 행성과 달의 근접, 행성 충, 수성·금성 최대 이각, 그믐
   모두 astronomy-engine으로 계산(외부 자료 없음). 앞으로 days일 안의 일만. */
import * as A from 'astronomy-engine';
import { josa } from './labels';

export interface SkyEvent {
  ms: number;          // 가장 좋은 때(또는 정확한 시각)
  date: string;        // 관측지 기준 '그날 밤' 날짜 YYYY-MM-DD (저녁 기준)
  kind: 'meteor' | 'eclipse' | 'conj' | 'opp' | 'elong' | 'moon';
  title: string;
  desc: string;
  score: number;       // 클수록 눈에 띄는 소식
}

/** 주요 유성우: IMO 극대 태양 황경(J2000), 시간당 최대 유성 수(ZHR), 복사점 */
const SHOWERS = [
  { n: '사분의자리', lon: 283.15, zhr: 110, ra: 15.33, dec: 49.7 },
  { n: '거문고자리', lon: 32.32, zhr: 18, ra: 18.07, dec: 33.3 },
  { n: '물병자리 에타', lon: 45.5, zhr: 50, ra: 22.53, dec: -1.0 },
  { n: '페르세우스자리', lon: 140.0, zhr: 100, ra: 3.2, dec: 58.0 },
  { n: '용자리', lon: 195.4, zhr: 10, ra: 17.47, dec: 54.0 },
  { n: '오리온자리', lon: 208.0, zhr: 20, ra: 6.4, dec: 15.8 },
  { n: '사자자리', lon: 235.27, zhr: 15, ra: 10.27, dec: 21.6 },
  { n: '쌍둥이자리', lon: 262.2, zhr: 150, ra: 7.47, dec: 32.2 },
  { n: '작은곰자리', lon: 270.7, zhr: 10, ra: 14.47, dec: 75.3 },
];
const PLANETS: [A.Body, string][] = [[A.Body.Venus, '금성'], [A.Body.Jupiter, '목성'], [A.Body.Saturn, '토성'], [A.Body.Mars, '화성'], [A.Body.Mercury, '수성']];
const DAY = 86400000;
const pad = (n: number) => String(n).padStart(2, '0');

/** 관측지 시간으로 '그날 밤' 날짜: 정오 전이면 전날 밤 */
export function nightDate(ms: number, tzMin: number) {
  const d = new Date(ms + tzMin * 60000 - 12 * 3600000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
/** 문장 속 시각: '15일 새벽 2:24', '14일 저녁 9:30' (자정을 넘기면 날짜가 바뀐다는 걸 보이게) */
const whenKo = (ms: number, tz: number) => {
  const d = new Date(ms + tz * 60000), h = d.getUTCHours(), mi = pad(d.getUTCMinutes());
  if (h === 0) return `${d.getUTCDate()}일 자정 무렵`;
  const part = h < 6 ? '새벽' : h < 12 ? '아침' : h < 18 ? '낮' : h < 22 ? '저녁' : '밤';
  return `${d.getUTCDate()}일 ${part} ${h % 12 || 12}:${mi}`;
};
const md = (ms: number, tz: number) => { const d = new Date(ms + tz * 60000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
const sep = (a: A.EquatorialCoordinates, b: A.EquatorialCoordinates) => {
  const r = Math.PI / 180, d1 = a.dec * r, d2 = b.dec * r, dra = (a.ra - b.ra) * 15 * r;
  return Math.acos(Math.min(1, Math.sin(d1) * Math.sin(d2) + Math.cos(d1) * Math.cos(d2) * Math.cos(dra))) / r;
};
const altOf = (t: A.AstroTime, obs: A.Observer, ra: number, dec: number) => A.Horizon(t, obs, ra, dec, 'normal').altitude;
const sunAlt = (t: A.AstroTime, obs: A.Observer) => { const e = A.Equator(A.Body.Sun, t, obs, true, true); return altOf(t, obs, e.ra, e.dec); };

export function skyEvents(lat: number, lon: number, tzMin: number, fromMs: number, days = 30): SkyEvent[] {
  const obs = new A.Observer(lat, lon, 0);
  const t0 = A.MakeTime(new Date(fromMs)), endMs = fromMs + days * DAY;
  const out: SkyEvent[] = [];
  const push = (e: Omit<SkyEvent, 'date'>) => { if (e.ms >= fromMs - DAY / 2 && e.ms <= endMs) out.push({ ...e, date: nightDate(e.ms, tzMin) }); };

  // 유성우: 극대 시각 → 그날 밤 복사점이 가장 높은 어두운 시각, 달빛
  const yr = new Date(fromMs).getUTCFullYear();
  for (const s of SHOWERS) {
    const target = (s.lon + 0.0139 * (yr - 2000)) % 360; // J2000 → 그해 춘분점 기준
    const peak = A.SearchSunLongitude(target, t0, days + 1);
    if (!peak) continue;
    // 극대 전후 12시간 안에서 해 고도 −12° 아래, 복사점 고도가 가장 높은 때
    let best = { ms: peak.date.getTime(), alt: -90 };
    for (let h = -12; h <= 12; h += 0.5) {
      const t = peak.AddDays(h / 24);
      if (sunAlt(t, obs) > -12) continue;
      const a = altOf(t, obs, s.ra, s.dec);
      if (a > best.alt) best = { ms: t.date.getTime(), alt: a };
    }
    const moon = A.Illumination(A.Body.Moon, A.MakeTime(new Date(best.ms))).phase_fraction;
    const mEq = A.Equator(A.Body.Moon, A.MakeTime(new Date(best.ms)), obs, true, true);
    const moonUp = altOf(A.MakeTime(new Date(best.ms)), obs, mEq.ra, mEq.dec) > 0;
    // 실제 보이는 수 ≈ ZHR × sin(복사점 고도), 달빛·도시 불빛으로 더 줄어듦
    const rate = Math.round(s.zhr * Math.max(0, Math.sin((best.alt * Math.PI) / 180)) * (moonUp ? 1 - 0.6 * moon : 1));
    if (best.alt < 10 || rate < 5) continue; // 너무 적으면 소식으로 내지 않음
    const moonTxt = moonUp && moon > 0.5 ? `달이 ${Math.round(moon * 100)}% 밝아 희미한 유성은 묻혀요` : moon < 0.25 || !moonUp ? '달빛 방해가 거의 없어요' : `달 ${Math.round(moon * 100)}%`;
    push({
      ms: best.ms, kind: 'meteor', title: `${s.n} 유성우 극대`,
      desc: `${whenKo(best.ms, tzMin)}쯤 가장 좋아요 · 어두운 곳이면 시간당 ${Math.max(1, rate)}개 안팎(도시에선 훨씬 적어요) · ${moonTxt}. 맨눈으로 하늘을 넓게 보세요.`,
      score: (s.zhr >= 50 ? 9 : 5) + (rate >= 30 ? 2 : 0),
    });
  }

  // 월식: 달이 떠 있을 때만
  let le = A.SearchLunarEclipse(t0);
  for (let i = 0; i < 3 && le.peak.date.getTime() < fromMs + 400 * DAY; i++, le = A.NextLunarEclipse(le.peak)) {
    const mEq = A.Equator(A.Body.Moon, le.peak, obs, true, true);
    if (altOf(le.peak, obs, mEq.ra, mEq.dec) < 0) continue;
    const k = le.kind === A.EclipseKind.Total ? '개기월식' : le.kind === A.EclipseKind.Partial ? '부분월식' : '반영월식';
    if (le.kind === A.EclipseKind.Penumbral) continue; // 반영월식은 맨눈으로 거의 구별 안 됨
    const ms = le.peak.date.getTime();
    if (ms <= fromMs + 120 * DAY) out.push({ ms, date: nightDate(ms, tzMin), kind: 'eclipse', title: k, desc: `${whenKo(ms, tzMin)}에 가장 깊어요.${le.kind === A.EclipseKind.Total ? ` 붉은 달이 약 ${Math.round(le.sd_total * 2)}분 이어져요.` : ''} 맨눈·쌍안경으로 충분해요.`, score: le.kind === A.EclipseKind.Total ? 12 : 8 });
  }
  // 일식(이 관측지에서 보이는 것)
  const se = A.SearchLocalSolarEclipse(t0, obs);
  if (se.peak.time.date.getTime() <= fromMs + 120 * DAY && se.peak.altitude > 0) {
    const ms = se.peak.time.date.getTime();
    const k = se.kind === A.EclipseKind.Total ? '개기일식' : se.kind === A.EclipseKind.Annular ? '금환일식' : '부분일식';
    out.push({ ms, date: nightDate(ms, tzMin), kind: 'eclipse', title: k, desc: `${whenKo(ms, tzMin)}에 가장 많이 가려져요. 태양을 맨눈·망원경으로 직접 보면 실명할 수 있어요. 반드시 일식 안경이나 태양 필터를 쓰세요.`, score: 12 });
  }

  // 행성 충(밤새 보이고 가장 크고 밝음)
  for (const [b, nm] of [[A.Body.Mars, '화성'], [A.Body.Jupiter, '목성'], [A.Body.Saturn, '토성']] as [A.Body, string][]) {
    const t = A.SearchRelativeLongitude(b, 180, t0);
    const ms = t.date.getTime();
    if (ms <= fromMs + 60 * DAY) out.push({ ms, date: nightDate(ms, tzMin), kind: 'opp', title: `${josa(nm, '이/가')} 가장 밝은 때(충)`, desc: `${md(ms, tzMin)} 무렵 ${josa(nm, '이/가')} 해 반대편에 와서 밤새 보이고 1년 중 가장 밝아요. 망원경으로 보기 가장 좋은 때예요.`, score: b === A.Body.Mars ? 9 : 7 });
  }
  // 수성·금성 최대 이각
  for (const [b, nm] of [[A.Body.Mercury, '수성'], [A.Body.Venus, '금성']] as [A.Body, string][]) {
    const e = A.SearchMaxElongation(b, t0);
    const ms = e.time.date.getTime();
    const ev = e.visibility === 'evening';
    push({ ms, kind: 'elong', title: `${nm} 보기 좋은 ${ev ? '저녁' : '새벽'}(최대 이각)`, desc: `${md(ms, tzMin)} 무렵 ${josa(nm, '이/가')} 해에서 가장 멀어져요(${Math.round(e.elongation)}°). ${ev ? '해 진 뒤 서쪽' : '해 뜨기 전 동쪽'} 낮은 하늘에서 찾아보세요.`, score: b === A.Body.Mercury ? 5 : 6 });
  }

  // 달·행성 근접, 행성끼리 근접: 1시간 간격 위치를 한 번만 계산해 두고 짝마다 가장 가까운 때
  // (관측지에서 해 고도 −6° 아래, 둘 다 고도 5° 이상일 때만)
  const bodies: [A.Body, string][] = [[A.Body.Moon, '달'], ...PLANETS];
  const H = days * 24, night: boolean[] = [], pos = bodies.map(() => [] as { eq: A.EquatorialCoordinates; alt: number }[]);
  for (let h = 0; h <= H; h++) {
    const t = t0.AddDays(h / 24);
    night.push(sunAlt(t, obs) < -6);
    bodies.forEach(([b], k) => { const eq = A.Equator(b, t, obs, true, true); pos[k].push({ eq, alt: night[h] ? altOf(t, obs, eq.ra, eq.dec) : -90 }); });
  }
  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
    const [b1, n1] = bodies[i], [b2, n2] = bodies[j];
    const lim = b1 === A.Body.Moon ? 3 : 1.5;
    let run: { h: number; s: number } | null = null;
    const finish = () => {
      if (!run) return;
      const ms = t0.AddDays(run.h / 24).date.getTime(), sp = run.s; run = null;
      push({ ms, kind: 'conj', title: `${josa(n1, '과/와')} ${josa(n2, '이/가')} 나란히`, desc: `${whenKo(ms, tzMin)}쯤 ${sp < 1 ? '손가락 하나 너비' : `약 ${sp.toFixed(1)}°`}까지 가까워져요. 맨눈으로도 예뻐요.`, score: (b1 === A.Body.Moon ? 4 : 6) + (sp < 1 ? 2 : 0) + (b2 === A.Body.Venus || b2 === A.Body.Jupiter ? 1 : 0) });
    };
    for (let h = 0; h <= H; h++) {
      const p1 = pos[i][h], p2 = pos[j][h];
      if (p1.alt < 5 || p2.alt < 5) { finish(); continue; }
      const s = sep(p1.eq, p2.eq);
      if (s < lim && (!run || s < run.s)) run = { h, s };
      else if (run && s > run.s + 0.5) finish();
    }
    finish();
  }

  // 그믐(가장 어두운 밤)
  const nm = A.SearchMoonPhase(0, t0, days);
  if (nm) { const ms = nm.date.getTime(); push({ ms, kind: 'moon', title: '그믐 — 달 없는 밤', desc: `${md(ms, tzMin)} 앞뒤 며칠이 한 달 중 가장 어두워요. 은하수와 희미한 은하를 보기 좋은 때예요.`, score: 4 }); }

  // 같은 종류·같은 밤에 몰린 근접은 점수 높은 것만
  const seen = new Set<string>();
  return out.sort((a, b) => b.score - a.score).filter(e => { const k = e.kind + e.date; if (e.kind === 'conj' && seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.ms - b.ms);
}
