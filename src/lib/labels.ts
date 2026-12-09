/* 화면 문구의 핵심 단어 — 같은 것을 같은 이름으로 부르기 위해 한곳에 모아 둠.
   새 기능에서도 여기서 가져다 쓰기. (테스트가 예전 이름이 화면에 다시 나오지 않는지 검사) */
export const L = {
  site: '관측지',          // 위치·장소·고른 곳 ✕
  outing: '관측',          // 한 번 나간 밤의 기록 묶음 (세션 ✕)
  best: '가장 좋은 때',     // 최적 ✕
  red: '적색 모드',         // 적색·붉은 화면 ✕
  change: '바꾸기',         // 관측지·날짜 등을 바꾸는 동작
  remove: '지우기',         // 삭제 ✕
  averted: '곁눈질',        // 주변시 ✕
} as const;

/** 화면에 다시 나오면 안 되는 예전 이름 (테스트에서 사용) */
export const RETIRED = ['세션', '선택된 곳', '고른 위치', '주변시', '최적 ', '적색 켬', '적색 끔', '못 보는 것도', '문 필터'];

const HAS_FINAL_DIGIT = [true, true, false, true, false, false, true, true, true, false]; // 영 일 이 삼 사 오 육 칠 팔 구
/** 받침 유무 (한글 마지막 글자 또는 마지막 숫자 읽는 소리 기준) */
export function hasFinal(word: string) {
  const ch = word.trim().replace(/[\s)\]'"]+$/, '').slice(-1);
  if (/[0-9]/.test(ch)) return HAS_FINAL_DIGIT[+ch];
  const c = ch.charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 !== 0;
  return false;
}
/** 조사 붙이기: josa('00:53', '이/가') → '00:53이' */
export function josa(word: string, pair: '이/가' | '을/를' | '은/는' | '과/와' | '으로/로') {
  const [a, b] = pair.split('/');
  if (pair === '으로/로') { const ch = word.trim().slice(-1), c = ch.charCodeAt(0); const rieul = c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 === 8; return word + (hasFinal(word) && !rieul ? a : b); }
  return word + (hasFinal(word) ? a : b);
}

/** 고도를 몸 기준으로: 팔을 뻗은 주먹 하나 ≈ 10° */
export const fists = (alt: number) => { const n = Math.round(alt / 10); return n <= 0 ? '지평선 근처' : `주먹 ${n}개 높이`; };

/** '내 위치'로 시작하는 관측지 이름인가 (최근 목록에서 하나로 합치기용) */
export const isMyLoc = (name: string) => name.startsWith('내 위치');
/** 내 위치 이름을 짧게: '파주시 운정2동 부근' → '내 위치 · 운정2동' (예전 '내 위치 (…)' 형식도 변환) */
export function myLocName(near: string) {
  const core = near.replace(/^내 위치\s*[(·]?\s*/, '').replace(/\)$/, '').replace(/ 부근$/, '').trim();
  const last = core.split(/\s+/).pop() ?? '';
  return last ? `내 위치 · ${last}` : '내 위치';
}
