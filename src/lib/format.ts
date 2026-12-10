import { create } from 'zustand';
import type { Level, ObjType, CatalogObject } from './types';
export const pad = (n: number) => String(n).padStart(2, '0');
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const shiftDate = (s: string, dd: number) => { const [y, m, d] = s.split('-').map(Number); const t = new Date(y, m - 1, d + dd); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const zones = new Map<string, string>();
/** 좌표의 시간대 이름(IANA, 예: Europe/Madrid). 바다는 Etc/GMT±N */
export function tzName(lat: number, lon: number): string {
  const k = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  let z = zones.get(k);
  if (!z) {
    if (!lookup) { loadTz(); return ''; }
    try { z = lookup(lat, lon); } catch { z = 'UTC'; }
    zones.set(k, z);
  }
  return z;
}
/* 시간대 경계 자료(약 30KB gzip)는 한국 밖을 고를 때만 받음. 받기 전엔 경도로 어림하고, 받으면 ver가 올라 다시 계산 */
let lookup: ((lat: number, lon: number) => string) | null = null;
let loading: Promise<void> | null = null;
export const useTzData = create<{ ver: number }>(() => ({ ver: 0 }));
export function loadTz() {
  loading ??= import('@photostructure/tz-lookup').then(m => { lookup = m.default; useTzData.setState(s => ({ ver: s.ver + 1 })); }).catch(() => { loading = null; });
  return loading;
}
const fmts = new Map<string, Intl.DateTimeFormat>();
/** 그 시간대의 그 순간 UTC 오프셋(분). 섬머타임 반영 */
export function offsetAt(zone: string, ms: number): number {
  let f = fmts.get(zone);
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }); fmts.set(zone, f); }
  const p = Object.fromEntries(f.formatToParts(ms).map(x => [x.type, x.value]));
  const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return Math.round((local - Math.floor(ms / 60000) * 60000) / 60000);
}
/** 관측지의 현지 시각 오프셋(분). 날짜를 주면 그날 밤 기준(섬머타임 바뀌는 날 포함), 없으면 지금 */
export function tzOf(lat: number, lon: number, dateStr?: string): number {
  if (lat > 32.5 && lat < 39.6 && lon > 124 && lon < 132) return 540; // 한국(독도·서해 바다 포함)은 바로
  const ms = dateStr ? Date.UTC(+dateStr.slice(0, 4), +dateStr.slice(5, 7) - 1, +dateStr.slice(8, 10), 12) : Date.now();
  const z = tzName(lat, lon);
  return z ? offsetAt(z, ms) : Math.round(lon / 15) * 60;
}
export const fmtTime = (ms: number | null | undefined, tzMin: number) => {
  if (ms == null) return '–';
  const d = new Date(ms + tzMin * 60000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};
export const localHour = (ms: number, tzMin: number) => new Date(ms + tzMin * 60000).getUTCHours();
export const TYPE_KO: Record<ObjType, string> = { galaxy: '은하', globular: '구상성단', open: '산개성단', nebula: '성운', planetary: '행성상성운', double: '이중성', star: '밝은 별', planet: '행성', moon: '달' };
export const LV: Record<Level, [string, string]> = { easy: ['●●●', '쉬움'], medium: ['●●○', '보통'], hard: ['●○○', '어려움'], none: ['○○○', '거의 안 보임'] };
export const RANK: Record<Level, number> = { easy: 3, medium: 2, hard: 1, none: 0 };
export const dispName = (o: CatalogObject) => o.name || o.en || o.id;
export const subName = (o: CatalogObject) => [o.name ? o.id : '', o.alt, o.en && o.name ? o.en : ''].filter(Boolean).join(' · ');
export const phaseName = (deg: number) =>
  deg < 22.5 || deg >= 337.5 ? '삭(그믐달 직후)' : deg < 67.5 ? '초승달' : deg < 112.5 ? '상현달' : deg < 157.5 ? '차오르는 달' : deg < 202.5 ? '보름달' : deg < 247.5 ? '기우는 달' : deg < 292.5 ? '하현달' : '그믐달';
export const CON: Record<string, string> = {"And":"안드로메다","Ant":"공기펌프","Aps":"극락조","Aqr":"물병","Aql":"독수리","Ara":"제단","Ari":"양","Aur":"마차부","Boo":"목동","Cae":"조각칼","Cam":"기린","Cnc":"게","CVn":"사냥개","CMa":"큰개","CMi":"작은개","Cap":"염소","Car":"용골","Cas":"카시오페이아","Cen":"센타우루스","Cep":"케페우스","Cet":"고래","Cha":"카멜레온","Cir":"컴퍼스","Col":"비둘기","Com":"머리털","CrA":"남쪽왕관","CrB":"북쪽왕관","Crv":"까마귀","Crt":"컵","Cru":"남십자","Cyg":"백조","Del":"돌고래","Dor":"황새치","Dra":"용","Equ":"조랑말","Eri":"에리다누스","For":"화로","Gem":"쌍둥이","Gru":"두루미","Her":"헤르쿨레스","Hor":"시계","Hya":"바다뱀","Hyi":"물뱀","Ind":"인디언","Lac":"도마뱀","Leo":"사자","LMi":"작은사자","Lep":"토끼","Lib":"천칭","Lup":"이리","Lyn":"살쾡이","Lyr":"거문고","Men":"테이블산","Mic":"현미경","Mon":"외뿔소","Mus":"파리","Nor":"직각자","Oct":"팔분의","Oph":"뱀주인","Ori":"오리온","Pav":"공작","Peg":"페가수스","Per":"페르세우스","Phe":"봉황","Pic":"화가","Psc":"물고기","PsA":"남쪽물고기","Pup":"고물","Pyx":"나침반","Ret":"그물","Sge":"화살","Sgr":"궁수","Sco":"전갈","Scl":"조각가","Sct":"방패","Ser":"뱀","Sex":"육분의","Tau":"황소","Tel":"망원경","Tri":"삼각형","TrA":"남쪽삼각형","Tuc":"큰부리새","UMa":"큰곰","UMi":"작은곰","Vel":"돛","Vir":"처녀","Vol":"날치","Vul":"작은여우"};

/** 고른 날짜를 부르는 말: 오늘 밤 · 내일 밤 · 어젯밤 · 12월 10일(목) 밤 */
export function nightLabel(date: string, today = todayStr()) {
  if (date === today) return '오늘 밤';
  if (date === shiftDate(today, 1)) return '내일 밤';
  if (date === shiftDate(today, -1)) return '어젯밤';
  const [, m, d] = date.split('-').map(Number);
  return `${m}월 ${d}일(${'일월화수목금토'[new Date(date + 'T12:00:00').getDay()]}) 밤`;
}
/** '오늘 밤의 ~' 꼴 (어젯밤 → '어젯밤의') */
export const nightOf = (date: string) => `${nightLabel(date)}의`;

/** 좁은 자리의 날짜: 12/14(월) */
export const shortDate = (date: string) => { const [, m, d] = date.split('-').map(Number); return `${m}/${d}(${'일월화수목금토'[new Date(date + 'T12:00:00').getDay()]})`; };
