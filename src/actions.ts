import { useStore } from './store';
import { globeFocus } from './lib/globeBus';
/** 관측지 바꾸기 + 지구본 이동 */
export function pickSite(lat: number, lon: number, name: string, focus: 'close' | 'keep' | false = 'close') {
  useStore.getState().setSite(lat, lon, name);
  if (focus) globeFocus(lat, lon, focus === 'close');
}
