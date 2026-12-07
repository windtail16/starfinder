import { useEffect, useState } from 'react';
/** 해시 기반 화면 전환: #/ 메인, #/field 현장 기록, #/log 기록 목록, #/log/<id> 세션 상세 */
export type Route = { view: 'main' } | { view: 'field' } | { view: 'log' } | { view: 'session'; id: string };
export const parseRoute = (h: string): Route => {
  const p = h.replace(/^#\/?/, '').split('/');
  if (p[0] === 'field') return { view: 'field' };
  if (p[0] === 'log' && p[1]) return { view: 'session', id: decodeURIComponent(p[1]) };
  if (p[0] === 'log') return { view: 'log' };
  return { view: 'main' };
};
export const go = (path: string) => { window.location.hash = path; };
export function useRoute() {
  const [r, setR] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const f = () => { setR(parseRoute(window.location.hash)); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return r;
}
