/* 사용 통계: Vercel Web Analytics (쿠키·개인정보 없음).
   무료(Hobby) 플랜은 '사용자 정의 이벤트'를 못 쓰므로, 핵심 행동은 '/a/이름' 가상 페이지로 셈.
   (Pro로 바꾸면 act() 안을 track()으로 바꾸면 끝) 개발·자동 테스트에서는 보내지 않음. */
import { inject, pageview } from '@vercel/analytics';

const ON = import.meta.env.PROD && typeof navigator !== 'undefined' && !navigator.webdriver;
const once = new Set<string>();

export function initAnalytics() {
  if (ON) inject({ mode: 'production', disableAutoTrack: true, framework: 'vite' });
}
/** 화면 보기: 해시 주소를 경로로 (천체 이름 등 세부 값은 빼고 화면 종류만) */
export function view(hash: string) {
  if (!ON) return;
  const seg = hash.replace(/^#\/?/, '').split('/')[0] || '';
  const route = '/' + seg;
  pageview({ route, path: route });
}
/** 핵심 행동. onceKey를 주면 한 번 열 때 한 번만 셈(날짜 넘기기처럼 자주 하는 행동) */
export function act(name: string, oncePerVisit = false) {
  if (!ON) return;
  if (oncePerVisit) { if (once.has(name)) return; once.add(name); }
  const path = `/a/${name}`;
  pageview({ route: path, path });
}
