/* 관측 계산 엔진: 해·달·행성 위치, 박명, 하늘 밝기, 8인치급 망원경 기준 난이도 */
import * as A from 'astronomy-engine';
import type { CatalogObject, Night, GridPoint, EvalResult, Scope, ObjType, Cloud } from './types';

const RAD = Math.PI / 180;

// 보틀 등급별 천정 하늘 밝기 (mag/arcsec², 대략값)
export const BORTLE_SB: Record<number, number> = { 1: 21.9, 2: 21.6, 3: 21.3, 4: 20.8, 5: 20.2, 6: 19.5, 7: 18.9, 8: 18.4, 9: 17.8 };
const EXT_K = 0.28; // 대기 소광 계수 (습한 한반도 기준 약간 높게)

export const PLANETS: { id: A.Body; name: string; t: ObjType; wow: number }[] = [
  { id: A.Body.Moon, name: '달', t: 'moon', wow: 9 },
  { id: A.Body.Jupiter, name: '목성', t: 'planet', wow: 10 },
  { id: A.Body.Saturn, name: '토성', t: 'planet', wow: 10 },
  { id: A.Body.Mars, name: '화성', t: 'planet', wow: 6 },
  { id: A.Body.Venus, name: '금성', t: 'planet', wow: 7 },
  { id: A.Body.Mercury, name: '수성', t: 'planet', wow: 4 },
  { id: A.Body.Uranus, name: '천왕성', t: 'planet', wow: 4 },
  { id: A.Body.Neptune, name: '해왕성', t: 'planet', wow: 3 },
];

const WOW: Record<string, number> = {
  M42: 10, M45: 9, M31: 8, M13: 8, M57: 7, M27: 7, M44: 7, 'NGC 869': 8, 'NGC 884': 7, Albireo: 8, Trapezium: 7,
  M8: 6, M17: 6, M11: 6, M22: 6, EpsLyr: 6, Mizar: 6, 'NGC 457': 6, M81: 5, M82: 5, M51: 5, M35: 5, M36: 5, M37: 5,
  M38: 5, M3: 5, M5: 5, M92: 5, M15: 5, M2: 5, M7: 5, M6: 4, M1: 4, M104: 4, M64: 4, Sirius: 5, Almach: 6, M33: 4,
  M97: 3, M76: 4, M20: 4, M16: 4, 'NGC 6543': 5, 'NGC 7662': 5, 'NGC 7009': 4, 'NGC 2392': 4, 'NGC 3242': 4, M41: 5,
  M46: 4, M47: 4, M50: 4, M52: 4, M103: 4, M39: 4, M29: 3, M10: 4, M12: 4, M4: 4, M80: 3, M53: 3, M65: 4, M66: 4,
};

const LOOK: Partial<Record<ObjType, string>> = {
  galaxy: '희미한 타원형 빛무리로 보여요. 사진 같은 나선팔은 대부분 보이지 않고, 곁눈질(살짝 옆을 보기)하면 더 잘 보여요.',
  globular: '둥근 빛 덩어리. 구경과 배율이 충분하면 가장자리부터 별이 하나하나 분해돼요.',
  open: '별들이 흩어져 모인 무리. 저배율로 시야에 여유를 두면 가장 보기 좋아요.',
  nebula: '흐릿한 구름 같은 빛. 어두운 하늘일수록, UHC·OIII 필터가 있으면 훨씬 잘 보여요.',
  planetary: '작고 둥근 원반. 고배율에서 형태가 드러나고, OIII 필터 효과가 커요.',
  moon: '명암 경계선 근처의 크레이터와 산맥이 가장 입체적이에요. 너무 밝으면 달 필터를 쓰세요.',
};
const LOOK_ID: Record<string, string> = {
  Jupiter: '줄무늬 2개와 일렬로 늘어선 위성 4개(갈릴레이 위성)가 보여요. 위성 위치는 밤마다 바뀌어요.',
  Saturn: '고리가 또렷이 보여요. 근처의 밝은 점은 위성 타이탄이에요.',
  Mars: '작은 주황색 원반이에요. 가까워지는 시기엔 하얀 극관이 보이기도 해요.',
  Venus: '달처럼 모양(위상)이 바뀌어요. 너무 밝으면 해 진 직후 하늘이 밝을 때 보세요.',
  Mercury: '해 근처에 낮게 떠서 잠깐만 보여요. 작은 위상을 가진 점이에요.',
  Uranus: '청록색의 아주 작은 원반. 별과 달리 반짝이지 않아요.',
  Neptune: '푸른빛의 작은 점. 찾는 것 자체가 도전이에요.',
  M42: '날개를 활짝 편 새 같은 초록빛 구름. 한가운데 사다리꼴 별 4개(트라페지움)를 찾아보세요.',
  M45: '파랗게 빛나는 별 7~9개 무리. 망원경 시야보다 커서 쌍안경이나 가장 낮은 배율이 좋아요.',
  M31: '길쭉하고 밝은 타원형 빛. 주변에 작은 동반 은하 M32, M110도 함께 보여요.',
  M13: '가장자리부터 별 하나하나가 부서지듯 보이는 북쪽 하늘 최고의 구상성단이에요.',
  M57: '작은 회색 고리. 고배율에서 가운데 어두운 구멍이 보여요.',
  M27: '사과 심(또는 아령) 모양의 큼직한 회색 구름이에요.',
  M44: '벌떼처럼 모인 별들. 저배율로 시야를 꽉 채워요.',
  M1: '희미한 타원형 얼룩. 1054년 폭발한 초신성의 잔해예요.',
  M51: '솜뭉치 두 개가 나란히. 아주 어두운 곳에선 나선팔 기운이 느껴져요.',
  M81: '밝은 타원 은하. 같은 시야 근처에 길쭉한 M82가 짝처럼 있어요.',
  M82: '시가처럼 길쭉한 은하. 가운데를 가로지르는 어두운 띠를 찾아보세요.',
  M17: '백조(또는 숫자 2) 모양의 밝은 성운이에요.',
  M8: '별무리와 구름이 함께 있는 크고 밝은 성운. 가운데 어두운 띠가 석호예요.',
  M11: '들오리 떼가 V자로 날아가는 듯한 촘촘한 성단이에요.',
  M104: '모자챙 같은 납작한 빛. 가운데를 가르는 어두운 띠를 찾아보세요.',
  'NGC 869': '같은 시야에 성단 두 개가 나란히. 저배율에서 가장 멋져요.',
  'NGC 884': '이중성단의 동쪽 짝. 붉은 별 몇 개가 섞여 있어요.',
  'NGC 457': 'ET(또는 올빼미)가 두 팔을 벌린 모양의 성단이에요.',
};

// 밝은 성운은 카탈로그 크기가 커서 평균 밝기가 낮게 계산됨 → 밝은 중심부 표면밝기로 덮어쓰기
const NEB_SB: Record<string, number> = { M42: 17.5, M43: 19.5, M8: 19.3, M17: 18.8, M20: 20.3, M16: 20.6, M78: 20.0, M1: 19.6, M76: 19.0 };

export const bortleSB = (b: number) => BORTLE_SB[b] ?? 19.5;
export const nelmFromSB = (sb: number) => 7.93 - 5 * Math.log10(Math.pow(10, 4.316 - sb / 5) + 1) + 0.7;
export const airmass = (alt: number) => { const h = Math.max(alt, 2); return 1 / (Math.sin(h * RAD) + 0.025 * Math.exp(-11 * Math.sin(h * RAD))); };
const addSB = (a: number, b: number) => -2.5 * Math.log10(Math.pow(10, -0.4 * a) + Math.pow(10, -0.4 * b));
const refract = (alt: number) => (alt < -1 ? alt : alt + 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * RAD) / 60);

/** 남중(정남에 올 때) 시각: 밤 시작 지점의 항성시에서 적경까지 */
export function transit(n: Night, ra: number, dec: number) {
  const g0 = n.grid[0];
  if (!g0) return null;
  const dh = ((((ra - g0.lst) % 24) + 24) % 24) / 1.00273791;
  return { ms: g0.ms + dh * 3600000, alt: 90 - Math.abs(n.lat - dec) };
}

export function altAz(raH: number, dec: number, lstH: number, lat: number) {
  const H = (lstH - raH) * 15 * RAD, d = dec * RAD, p = lat * RAD;
  const sa = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H);
  const alt = Math.asin(Math.max(-1, Math.min(1, sa))) / RAD;
  let az = Math.atan2(-Math.sin(H) * Math.cos(d), Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.cos(H) * Math.sin(p)) / RAD;
  if (az < 0) az += 360;
  return { alt: refract(alt), az };
}
export function sep(ra1: number, d1: number, ra2: number, d2: number) {
  const c = Math.sin(d1 * RAD) * Math.sin(d2 * RAD) + Math.cos(d1 * RAD) * Math.cos(d2 * RAD) * Math.cos((ra1 - ra2) * 15 * RAD);
  return Math.acos(Math.max(-1, Math.min(1, c))) / RAD;
}
const DIRS = ['북', '북북동', '북동', '동북동', '동', '동남동', '남동', '남남동', '남', '남남서', '남서', '서남서', '서', '서북서', '북서', '북북서'];
export const dirName = (az: number) => DIRS[Math.round(az / 22.5) % 16];

/** 하룻밤 상황 계산: 일몰~일출 10분 격자 */
export function night(opts: { lat: number; lon: number; elev?: number; dateStr: string; tzMin: number }): Night {
  const { lat, lon, elev = 0, dateStr, tzMin } = opts;
  const obs = new A.Observer(lat, lon, elev);
  const [y, m, d] = dateStr.split('-').map(Number);
  const noon = new Date(Date.UTC(y, m - 1, d, 12) - tzMin * 60000);
  const t0 = A.MakeTime(noon);
  const sunset = A.SearchRiseSet(A.Body.Sun, obs, -1, t0, 1.5);
  const sunrise = A.SearchRiseSet(A.Body.Sun, obs, +1, sunset || t0, 1.5);
  const dusk = A.SearchAltitude(A.Body.Sun, obs, -1, t0, 1.5, -18);
  const dawn = dusk ? A.SearchAltitude(A.Body.Sun, obs, +1, dusk, 1, -18) : null;
  const start = sunset ? sunset.date.getTime() : noon.getTime() + 6 * 3600e3;
  const end = sunrise ? sunrise.date.getTime() : start + 12 * 3600e3;
  const grid: GridPoint[] = [];
  for (let ms = start; ms <= end + 1; ms += 10 * 60000) {
    const t = A.MakeTime(new Date(ms));
    const lst = (A.SiderealTime(t) + lon / 15 + 24) % 24;
    const se = A.Equator(A.Body.Sun, t, obs, true, true);
    const sun = A.Horizon(t, obs, se.ra, se.dec, 'normal');
    const me = A.Equator(A.Body.Moon, t, obs, true, true);
    const moon = A.Horizon(t, obs, me.ra, me.dec, 'normal');
    grid.push({ ms, lst, sunAlt: sun.altitude, moonAlt: moon.altitude, moonRa: me.ra, moonDec: me.dec });
  }
  const mid = A.MakeTime(new Date((start + end) / 2));
  const moonrise = A.SearchRiseSet(A.Body.Moon, obs, +1, A.MakeTime(new Date(start - 6 * 3600e3)), 1.5);
  const moonset = A.SearchRiseSet(A.Body.Moon, obs, -1, A.MakeTime(new Date(start - 6 * 3600e3)), 1.5);
  let darkMin = 0;
  for (const g of grid) if (g.sunAlt < -18 && g.moonAlt < 0) darkMin += 10;
  return {
    obs, lat, lon, tzMin, grid, rot: A.Rotation_EQJ_EQD(mid), mid,
    sunset: sunset?.date ?? null, sunrise: sunrise?.date ?? null,
    dusk: dusk?.date ?? null, dawn: dawn?.date ?? null,
    moonFrac: A.Illumination(A.Body.Moon, mid).phase_fraction, phaseDeg: A.MoonPhase(mid),
    moonrise: moonrise?.date ?? null, moonset: moonset?.date ?? null,
    darkMin,
  };
}

function skySB(n: Night, g: GridPoint, base: number, ra: number, dec: number) {
  let sb = base;
  if (g.moonAlt > 0 && n.moonFrac > 0.02) {
    const f = n.moonFrac;
    let sbm = 18.3 - 2.5 * Math.log10(Math.max(1e-7, Math.pow(f, 3) * Math.pow(Math.sin(g.moonAlt * RAD), 0.6)));
    const s = sep(ra, dec, g.moonRa, g.moonDec);
    if (s < 25) sbm -= 0.8 * (1 - s / 25);
    sb = addSB(sb, sbm);
  }
  return sb;
}

/** 관측 여유도(margin) — 클수록 잘 보임 */
function margin(o: CatalogObject, alt: number, sky: number, scope: Scope) {
  const ext = EXT_K * (airmass(alt) - 1);
  const nelm = nelmFromSB(sky);
  // 구경 집광력 + 배율을 올리면 배경이 어두워지는 효과(광해 지역일수록 이득). 맨눈은 집광·배율 이득 없음, 쌍안경(7배)은 조금
  const k = scope.kind ?? 'scope';
  const gain = k === 'eye' ? 0 : 2.5 * Math.log10(Math.pow(scope.aperture / 7, 2) * 0.8) + Math.max(0, (k === 'bino' ? 0.2 : 0.5) * (6.5 - nelm));
  const tlm = nelm + gain - ext;
  const magE = o.mag + ext;
  switch (o.t) {
    case 'open': case 'globular':
      // 맨눈은 넓은 산개성단(플레이아데스·벌집)의 밝은 별들이 먼저 보임
      if (k === 'eye') return tlm - magE - (o.t === 'open' ? 1.5 : 3.0);
      return tlm - magE - 3.5 - (o.t === 'open' && o.size > 40 ? 0.5 : 0);
    case 'planetary':
      return Math.min(tlm - magE - 1.0, sky - (o.sb + ext) + 3.2);
    case 'galaxy': case 'nebula': {
      // 맨눈: 밝은 성운(오리온 대성운·석호 성운)은 별처럼 밝기로 판단
      if (k === 'eye' && o.t === 'nebula') return tlm - magE - 0.5;
      // 은하·성운은 평균 표면밝기보다 밝은 중심부가 먼저 보임
      const c = o.t === 'galaxy' ? 0.3 : 0.5;
      const core = Math.max(o.size * c, 0.5), coreW = Math.max((o.w || o.size) * c, 0.5);
      const sbCore = NEB_SB[o.id] ?? o.mag + 0.75 + 2.5 * Math.log10((Math.PI / 4) * core * coreW * 3600);
      return Math.min(tlm - magE - 2.5, sky - (sbCore + ext) + 1.6 + 0.8 * Math.log10(core));
    }
    default:
      return tlm - magE;
  }
}
const klass = (m: number) => (m >= 2.5 ? 'easy' : m >= 1.2 ? 'medium' : m >= 0.3 ? 'hard' : 'none') as EvalResult['cls'];

/** 행성: 망원경이면 늘 보임(천왕성·해왕성·수성은 조금 까다로움). 맨눈·쌍안경은 밝기로 판단 */
function planetMargin(o: CatalogObject, kind: Scope['kind'], nelm: number) {
  const k = kind ?? 'scope';
  if (k === 'scope') return o.id === 'Neptune' || o.id === 'Uranus' || o.id === 'Mercury' ? 2.0 : 4;
  if (o.id === 'Mercury') return 2.0;
  const lim = k === 'eye' ? nelm - 0.3 : nelm + 3.5; // 7×50 쌍안경은 맨눈보다 약 3.5등급 더
  return Math.min(4, lim - o.mag);
}
/** 맨눈·쌍안경으로 볼 때의 모습 (망원경 설명과 다름) */
const LOOK_EYE: Record<string, string> = {
  Jupiter: '깜빡이지 않는 아주 밝은 노란 별처럼 보여요. 쌍안경이 있으면 옆에 위성이 점처럼 보여요.',
  Saturn: '깜빡이지 않는 누르스름한 밝은 점. 고리는 망원경으로 봐야 보여요.',
  Mars: '붉은빛이 도는 밝은 점. 별과 달리 깜빡임이 적어요.',
  Venus: '해 진 뒤 서쪽(또는 해 뜨기 전 동쪽)에서 가장 밝게 빛나는 점이에요.',
  Uranus: '아주 어두운 하늘에서만 겨우 보이는 희미한 점. 별지도로 위치를 먼저 확인하세요.',
  M45: '좁은 곳에 별 6~7개가 국자 모양으로 모여 있어요. 곁눈질하면 더 많이 보여요.',
  M44: '게자리 한가운데 뿌연 얼룩처럼 보여요. 어두운 하늘에서 곁눈질로.',
  M42: '오리온 허리띠 아래 칼 부분의 별 하나가 뿌옇게 번져 보여요.',
  M31: '카시오페이아 근처의 길쭉하고 희미한 얼룩. 250만 광년 떨어진 빛이에요.',
  'NGC 869': '페르세우스와 카시오페이아 사이의 작은 뿌연 얼룩 두 개(이중성단).',
  Mizar: '북두칠성 손잡이 가운데 별 바로 옆에 작은 별(알코르)이 붙어 있어요. 옛날 시력 검사로 쓰였대요.',
};
const LOOK_BINO: Record<string, string> = {
  Jupiter: '밝은 원반 옆에 위성 2~4개가 일렬로 늘어서 보여요. 쌍안경을 고정하면 더 또렷해요.',
  Saturn: '작은 점이 살짝 길쭉하게 보여요(고리). 고리 모양은 망원경으로.',
  Venus: '눈부신 점. 쌍안경으로 보면 달처럼 이지러진 모양이 보일 때도 있어요.',
  M45: '시야 가득 푸른빛 별 수십 개. 쌍안경으로 보기에 가장 좋은 대상 중 하나예요.',
  M44: '벌집이란 이름처럼 별 수십 개가 모여 있어요. 쌍안경에 딱 맞는 크기예요.',
  M42: '별 몇 개를 감싼 뿌연 날개 모양 구름이 보여요.',
  M31: '밝은 중심부와 길게 퍼진 타원형 빛. 근처에 동반 은하 M32도 작은 점처럼.',
  'NGC 869': '한 시야에 두 성단이 나란히 — 쌍안경으로 보면 특히 멋져요.',
};
function lookFor(o: CatalogObject, kind: 'eye' | 'bino') {
  const d = kind === 'eye' ? LOOK_EYE : LOOK_BINO;
  if (d[o.id]) return d[o.id];
  if (o.id === 'NGC 884') return d['NGC 869'];
  if (o.t === 'galaxy') return kind === 'eye' ? '아주 희미한 얼룩이에요. 정면보다 살짝 옆을 보면(곁눈질) 더 잘 보여요.' : '희미한 타원형 얼룩. 곁눈질하면 크기가 커 보여요.';
  if (o.t === 'globular') return '솜뭉치 같은 둥근 빛 덩어리. 별 하나하나는 망원경으로 갈라져요.';
  if (o.t === 'open') return kind === 'eye' ? '뿌연 작은 얼룩처럼 보여요.' : '작은 별들이 모여 반짝이는 무리.';
  if (o.t === 'nebula') return '별 주위가 뿌옇게 번져 보여요. 어두운 하늘일수록 커져요.';
  if (o.t === 'planetary') return '별처럼 작은 점이라 알아보기 어려워요. 망원경 대상이에요.';
  return '';
}

/** 맨눈·쌍안경으로 갈라 보이는 넓은 이중성 */
const WIDE_DOUBLE: Record<'eye' | 'bino', Record<string, EvalResult['cls']>> = {
  eye: { Mizar: 'easy', EpsLyr: 'hard' },
  bino: { Mizar: 'easy', EpsLyr: 'easy', Albireo: 'hard', '61Cyg': 'hard', M40: 'hard' },
};

function eyepieceFor(o: CatalogObject, scope: Scope) {
  if (scope.kind === 'eye') return o.t === 'moon' || o.t === 'planet' ? '맨눈으로 바로' : '맨눈 — 불빛을 등지고 눈을 15분 이상 어둠에 익히세요';
  if (scope.kind === 'bino') {
    if (o.t === 'planet') return '쌍안경으론 밝은 점(목성은 위성 4개까지). 무늬는 망원경으로';
    if (o.t === 'double' || o.t === 'star' || o.t === 'planetary' || (o.size && o.size < 5)) return '쌍안경으론 작은 점 — 망원경이면 더 좋아요';
    return '쌍안경 — 팔꿈치를 고정하거나 삼각대에 올리면 훨씬 잘 보여요';
  }
  const eps = [...scope.eyepieces].sort((a, b) => b - a);
  const lo = eps[0], hi = eps[eps.length - 1];
  const mag = (f: number) => Math.round(scope.focal / f);
  const fov = (f: number) => (scope.afov / mag(f)) * 60;
  if (o.id === 'SiriusB') return `${hi}mm (${mag(hi)}배) 이상, 2배 바로우가 있으면 더 좋아요`;
  if (o.t === 'planet' || o.t === 'planetary' || o.t === 'double' || o.t === 'star' || (o.size && o.size < 6))
    return `${hi}mm (${mag(hi)}배)` + (o.t === 'star' || o.t === 'double' ? '' : '로 크게');
  if (o.t === 'moon') return `${lo}mm로 전체 → ${hi}mm로 크레이터 확대`;
  if (o.size && o.size > fov(lo) * 1.3) return `${lo}mm (${mag(lo)}배) — 시야보다 커요, 쌍안경도 추천`;
  return `${lo}mm (${mag(lo)}배)로 찾고 ${hi}mm로 확대`;
}

export interface EvalSettings {
  bortle: number;
  sqm?: number;
  minAlt: number;
  scope: Scope;
  /** 시각별 구름 (없으면 날씨 미반영) */
  cloudAt?: (ms: number) => Cloud | null;
}

/** 모든 천체 평가 */
export function evaluate(n: Night, catalog: CatalogObject[], s: EvalSettings): EvalResult[] {
  const base = Number.isFinite(s.sqm) ? (s.sqm as number) : bortleSB(s.bortle);
  const darkIdx: number[] = [], twiIdx: number[] = [];
  n.grid.forEach((g, i) => {
    if (g.sunAlt < (n.dusk ? -16 : -12)) darkIdx.push(i);
    if (g.sunAlt < -6) twiIdx.push(i);
  });
  type Pos = { alt: number; az: number; ra: number; dec: number };
  const evalObj = (o: CatalogObject, posAt: (g: GridPoint) => Pos, idx: number[]) => {
    let best: EvalResult['best'] | null = null, bestClear: EvalResult['best'] | null = null;
    let first: number | null = null, last = 0;
    for (const i of idx) {
      const g = n.grid[i];
      const p = posAt(g);
      if (p.alt < s.minAlt) continue;
      if (first === null) first = g.ms;
      last = g.ms;
      const m = o.t === 'planet' || o.t === 'moon'
        ? planetMargin(o, s.scope.kind, nelmFromSB(skySB(n, g, base, p.ra, p.dec)))
        : margin(o, p.alt, skySB(n, g, base, p.ra, p.dec), s.scope);
      const score = m + (p.alt - 30) / 60; // 고도가 높을수록 대기 흔들림이 적어 가점
      const cand = { score, m, ms: g.ms, alt: p.alt, az: p.az };
      if (!best || score > best.score) best = cand;
      // 구름 반영: 구름량만큼 점수를 깎아 맑은 시간대를 우선
      if (s.cloudAt) {
        const c = s.cloudAt(g.ms);
        const cs = score - (c ? c.eff * 6 : 0);
        if (!bestClear || cs > bestClear.score) bestClear = { ...cand, score: cs, cloud: c?.eff };
      }
    }
    if (!best || first === null) return null;
    const pick = bestClear ?? best;
    return { o, best: pick, idealBest: best, cls: klass(pick.m), first, last: last + 10 * 60000 } as EvalResult;
  };

  const out: EvalResult[] = [];
  const tMid = A.MakeTime(n.mid);
  for (const p of PLANETS) {
    const pos = (g: GridPoint): Pos => {
      const t = A.MakeTime(new Date(g.ms));
      const eq = A.Equator(p.id, t, n.obs, true, true);
      const h = A.Horizon(t, n.obs, eq.ra, eq.dec, 'normal');
      return { alt: h.altitude, az: h.azimuth, ra: eq.ra, dec: eq.dec };
    };
    const o: CatalogObject = { id: p.id, name: p.name, t: p.t, ra: 0, dec: 0, size: 0, sb: 0, mag: p.id === A.Body.Moon ? -12 : A.Illumination(p.id, tMid).mag };
    const r = evalObj(o, pos, twiIdx);
    if (r) { r.wow = p.wow; out.push(r); }
  }
  for (const o of catalog) {
    const v = A.RotateVector(n.rot, A.VectorFromSphere(new A.Spherical(o.dec, o.ra * 15, 1), tMid));
    const eq = A.EquatorFromVector(v);
    const pos = (g: GridPoint): Pos => ({ ...altAz(eq.ra, eq.dec, g.lst, n.lat), ra: eq.ra, dec: eq.dec });
    const idx = o.t === 'star' || o.t === 'double' ? twiIdx : darkIdx;
    const r = evalObj(o, pos, idx.length ? idx : twiIdx);
    if (r) {
      if (o.force && r.cls !== 'none') r.cls = o.force; // 밝기만으로는 판단할 수 없는 대상(예: 시리우스 B)
      // 맨눈·쌍안경은 대부분의 이중성을 가를 수 없음: 간격이 넓은 몇 쌍만
      const kind = s.scope.kind ?? 'scope';
      if (o.t === 'double' && kind !== 'scope') r.cls = r.cls === 'none' ? 'none' : (WIDE_DOUBLE[kind][o.id] ?? 'none');
      r.wow = (WOW[o.id] || (o.t === 'galaxy' ? 2 : 3)) + (o.mag < 6 ? 1 : 0);
      r.eqDate = { ra: eq.ra, dec: eq.dec };
      out.push(r);
    }
  }
  const kind = s.scope.kind ?? 'scope';
  for (const r of out) {
    r.look = (kind !== 'scope' && lookFor(r.o, kind)) || LOOK_ID[r.o.id] || r.o.note || LOOK[r.o.t] || '';
    r.eyepiece = eyepieceFor(r.o, s.scope);
    r.dir = dirName(r.best.az);
    r.rec = { easy: 3, medium: 2, hard: 1, none: 0 }[r.cls] * 10 + r.wow + Math.min(r.best.m, 5) * 0.3 - (r.best.cloud ?? 0) * 8;
  }
  return out;
}

/** 그래프용: 한 천체의 밤 동안 고도 곡선 */
export function track(n: Night, r: EvalResult) {
  return n.grid.map(g => {
    if (r.o.t === 'planet' || r.o.t === 'moon') {
      const t = A.MakeTime(new Date(g.ms));
      const eq = A.Equator(r.o.id as A.Body, t, n.obs, true, true);
      return { ms: g.ms, alt: A.Horizon(t, n.obs, eq.ra, eq.dec, 'normal').altitude };
    }
    return { ms: g.ms, alt: altAz(r.eqDate!.ra, r.eqDate!.dec, g.lst, n.lat).alt };
  });
}

/** 관측일 기준 시각의 태양 직하점(위도, 경도)과 그리니치 항성시(시간) */
export function sunAndSidereal(date: Date) {
  const t = A.MakeTime(date);
  const eq = A.Equator(A.Body.Sun, t, new A.Observer(0, 0, 0), true, false);
  const gast = A.SiderealTime(t);
  let lon = (eq.ra - gast) * 15;
  lon = ((lon + 540) % 360) - 180;
  return { subLat: eq.dec, subLon: lon, gast };
}

/** 지구본에 그릴 달: 지구 중심에서 본 달 방향(달이 천정에 있는 지점의 위경도), 밝은 면 비율, 관측지에서의 고도·방위 */
export function moonGeo(date: Date, lat: number, lon: number) {
  const t = A.MakeTime(date);
  const eq = A.Equator(A.Body.Moon, t, new A.Observer(0, 0, 0), true, true);
  let subLon = (eq.ra - A.SiderealTime(t)) * 15;
  subLon = ((subLon + 540) % 360) - 180;
  const obs = new A.Observer(lat, lon, 0);
  const top = A.Equator(A.Body.Moon, t, obs, true, true);
  const hor = A.Horizon(t, obs, top.ra, top.dec, 'normal');
  return { subLat: eq.dec, subLon, frac: A.Illumination(A.Body.Moon, t).phase_fraction, alt: hor.altitude, az: hor.azimuth };
}
