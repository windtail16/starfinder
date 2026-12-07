/* 지구본 인스턴스를 앱 어디서나 부를 수 있게 하는 얇은 연결부 */
import type { GlobeView } from './globeView';
let api: GlobeView | null = null;
export const setGlobe = (g: GlobeView | null) => { api = g; };
export const globeFocus = (lat: number, lon: number, close: boolean) => api?.focus(lat, lon, close);
