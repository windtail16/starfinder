import { useEffect, useState } from 'react';
/** 해시 기반 화면 전환: #/ 메인, #/field 현장 기록, #/log 기록 목록, #/log/<id> 세션 상세, #/sky[/<천체>] 하늘 보기 */
export type Route = { view: 'main' } | { view: 'field' } | { view: 'log' } | { view: 'session'; id: string } | { view: 'sky'; target?: string } | { view: 'plan'; query: string };
export const parseRoute = (h: string): Route => {
  const p = h.replace(/^#\/?/, '').split('/');
  if (p[0].startsWith('plan')) return { view: 'plan', query: h.split('?')[1] ?? '' };
  if (p[0] === 'field') return { view: 'field' };
  if (p[0] === 'sky') return { view: 'sky', target: p[1] ? decodeURIComponent(p[1]) : undefined };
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
