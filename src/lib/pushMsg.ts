/* 맑은 밤 알림 문구와 판정 (서버 예약 실행과 테스트가 같이 씀) */
import type { NightScore } from './week';

/** 그 시간대의 오늘 날짜 YYYY-MM-DD */
export const localDate = (tzMin: number, now = Date.now()) => new Date(now + tzMin * 60000).toISOString().slice(0, 10);

/** 예보상 어둡고 맑은 시간이 2시간 이상이면 알림 문구, 아니면 null */
export function clearNightMessage(sc: NightScore, site: string | null) {
  if (sc.clear == null || sc.clear < 2 || sc.stars < 2) return null;
  const moon = Math.round(sc.moon * 100);
  return {
    title: `오늘 밤 별 보기 좋아요${site ? ` · ${site}` : ''}`,
    body: `맑고 어두운 시간 약 ${Math.round(sc.hours)}시간 · 달 ${moon < 5 ? '없음' : `${moon}%`}. 지금 볼 천체를 확인해 보세요.`,
    tag: 'clear-night', url: '/',
  };
}
