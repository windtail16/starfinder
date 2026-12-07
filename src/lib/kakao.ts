/* 카카오 장소 검색 (천문대·캠핑장·주소 등). 카카오 JavaScript 키는 등록한 사이트 도메인에서만 작동하는 공개용 키라
   서버 없이 브라우저에서 바로 씀. 키가 없거나 오프라인이면 내장 지명 검색만 동작. */
import type { Place } from './types';

const KEY = import.meta.env.VITE_KAKAO_JS_KEY as string | undefined;
export const kakaoEnabled = !!KEY;

interface KakaoPlace { place_name: string; address_name: string; road_address_name: string; x: string; y: string; category_group_name: string; category_name: string }
interface KakaoAddr { address_name: string; x: string; y: string; road_address?: { building_name?: string } | null }
type Status = 'OK' | 'ZERO_RESULT' | 'ERROR';
interface KakaoNS {
  maps: {
    load(cb: () => void): void;
    services: {
      Places: new () => { keywordSearch(q: string, cb: (r: KakaoPlace[], s: Status) => void, opt?: { size?: number }): void };
      Geocoder: new () => { addressSearch(q: string, cb: (r: KakaoAddr[], s: Status) => void): void };
      Status: { OK: Status };
    };
  };
}
declare global { interface Window { kakao?: KakaoNS } }

let sdk: Promise<KakaoNS> | null = null;
function loadSdk() {
  sdk ??= new Promise<KakaoNS>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(KEY!)}&libraries=services&autoload=false`;
    s.async = true;
    s.onload = () => (window.kakao ? window.kakao.maps.load(() => resolve(window.kakao!)) : reject(new Error('카카오 SDK를 불러오지 못했어요')));
    s.onerror = () => reject(new Error('카카오 SDK를 불러오지 못했어요'));
    document.head.appendChild(s);
  }).catch(e => { sdk = null; throw e; });
  return sdk;
}

/** 카카오 결과를 앱의 장소 형식으로 (테스트용으로 분리) */
export function toPlaces(places: KakaoPlace[], addrs: KakaoAddr[] = []): Place[] {
  const out: Place[] = [];
  for (const a of addrs) out.push({ label: a.address_name, lat: +a.y, lon: +a.x, kind: 3, key: '', cat: '주소' });
  for (const p of places) out.push({
    label: p.place_name, sub: p.road_address_name || p.address_name, lat: +p.y, lon: +p.x, kind: 3, key: '',
    cat: p.category_group_name || p.category_name.split(' > ').pop() || '장소',
  });
  // 같은 이름·거의 같은 위치는 하나만
  const seen = new Set<string>();
  return out.filter(p => { const k = `${p.label}|${p.lat.toFixed(3)}|${p.lon.toFixed(3)}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** 장소 이름으로 쓸 짧은 이름: "국립청소년우주센터" / 주소는 시·군·구 이하 */
export const kakaoShortName = (p: Place) => (p.cat === '주소' ? p.label.split(' ').slice(1).join(' ') : p.label);

export async function searchKakao(q: string, size = 7): Promise<Place[]> {
  if (!kakaoEnabled || !q.trim() || (typeof navigator !== 'undefined' && !navigator.onLine)) return [];
  const k = await loadSdk();
  const S = k.maps.services;
  const [places, addrs] = await Promise.all([
    new Promise<KakaoPlace[]>(res => new S.Places().keywordSearch(q, (r, s) => res(s === S.Status.OK ? r : []), { size })),
    new Promise<KakaoAddr[]>(res => new S.Geocoder().addressSearch(q, (r, s) => res(s === S.Status.OK ? r.slice(0, 2) : []))),
  ]);
  return toPlaces(places, addrs);
}
