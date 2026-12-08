/* 이번 주 관측 지수: 밤마다 '어둡고 맑은 시간'을 달빛만큼 깎아 별점으로 */
import type { Cloud, Night } from './types';

export interface NightScore { date: string; hours: number; stars: 0 | 1 | 2 | 3; clear: number | null; moon: number; cloudy: boolean }

/** 해 고도 -12° 아래(천문·항해 박명 뒤) 10분 간격마다: 구름이 적으면 1, 달이 떠 있으면 밝기만큼 감점 */
export function nightScore(date: string, n: Night, cloudAt?: (ms: number) => Cloud | null): NightScore {
  const dark = n.grid.filter(g => g.sunAlt < -12);
  let good = 0, clear = 0, known = 0;
  for (const g of dark) {
    const c = cloudAt?.(g.ms);
    if (c) known++;
    const sky = c ? (c.eff < 0.3 ? 1 : c.eff < 0.55 ? 0.4 : 0) : 1;
    if (c && c.eff < 0.3) clear++;
    const moon = g.moonAlt > 0 ? 1 - 0.9 * n.moonFrac : 1;
    good += sky * moon;
  }
  const hours = (good * 10) / 60;
  const cl = cloudAt && known ? (clear * 10) / 60 : null;
  const stars = (hours >= 5 ? 3 : hours >= 2.5 ? 2 : hours >= 1 ? 1 : 0) as NightScore['stars'];
  return { date, hours, stars, clear: cl, moon: n.moonFrac, cloudy: cl != null && cl < 0.7 };
}
