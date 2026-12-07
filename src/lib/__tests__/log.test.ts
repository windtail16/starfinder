import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db, startSession, endSession, activeSession, addObservation, updateObservation, deleteSession, historyOf, exportAll, importAll, summarize } from '../log';
import { sessionDraft, positionNow } from '../snapshot';
import { night } from '../engine';

const n = night({ lat: 37.76, lon: 126.78, dateStr: '2026-12-07', tzMin: 540 });
const draft = (now: number) => sessionDraft({
  site: '파주', lat: 37.76, lon: 126.78, date: '2026-12-07', n,
  sky: { sqm: 18.2, bortle: 8, auto: true }, est: 18.22,
  scope: { aperture: 203, focal: 1200, eyepieces: [25, 10], afov: 52 },
  cloudAt: () => ({ eff: 0.2, total: 20, low: 10, mid: 5, high: 5, spread: 5 }), now,
});
const obs = (sessionId: string, objectId: string, rating: 1 | 2 | 3 | 4 | 5, at: number) =>
  addObservation({ sessionId, objectId, objectName: objectId, objectType: 'nebula', observedAt: at, altitude: 40, azimuth: 150, cloud: 0.1, rating });

beforeEach(async () => { await db.sessions.clear(); await db.observations.clear(); });

describe('세션 스냅샷', () => {
  it('관측지·하늘·달·장비·시작 시각 구름이 자동으로 채워짐', () => {
    const d = draft(Date.UTC(2026, 11, 7, 12));
    expect(d.site).toMatchObject({ name: '파주', tzMin: 540 });
    expect(d.conditions.sqmEst).toBe(18.22);
    expect(d.conditions.cloudAtStart).toBe(0.2);
    expect(d.conditions.moonFrac).toBeLessThan(0.05);
    expect(d.equipment.label).toBe('203mm f/5.9 · 아이피스 25·10mm');
  });
  it('지금 고도 계산: 북극성은 위도 높이 근처', () => {
    const p = positionNow({ id: 'Polaris', t: 'double', ra: 2.5302, dec: 89.2641 }, 37.76, 126.78, Date.UTC(2026, 11, 7, 12));
    expect(Math.abs(p.alt - 37.76)).toBeLessThan(1.5);
  });
});

describe('세션·관측 저장', () => {
  it('진행 중 세션은 끝나지 않은 가장 최근 것', async () => {
    const a = await startSession(draft(1000));
    const b = await startSession(draft(2000));
    expect((await activeSession())?.id).toBe(b.id);
    await endSession(b.id);
    expect((await activeSession())?.id).toBe(a.id);
    await endSession(a.id);
    expect(await activeSession()).toBeNull();
  });
  it('천체별 이력은 최신순, 세션 정보와 함께', async () => {
    const s1 = await startSession(draft(1000)); const s2 = await startSession(draft(5000));
    await obs(s1.id, 'M42', 3, 1100); await obs(s2.id, 'M42', 5, 5100); await obs(s2.id, 'M45', 4, 5200);
    const h = await historyOf('M42');
    expect(h.map(x => x.o.rating)).toEqual([5, 3]);
    expect(h[0].s?.id).toBe(s2.id);
  });
  it('수정하면 updatedAt이 바뀜', async () => {
    const s = await startSession(draft(1000));
    const o = await obs(s.id, 'M42', 2, 1100);
    await new Promise(r => setTimeout(r, 5));
    await updateObservation(o.id, { rating: 4, description: '트라페지움 4개 분리' });
    const got = await db.observations.get(o.id);
    expect(got).toMatchObject({ rating: 4, description: '트라페지움 4개 분리' });
    expect(got!.updatedAt).toBeGreaterThan(o.updatedAt);
  });
  it('세션을 지우면 그 세션의 관측도 함께 지움', async () => {
    const s = await startSession(draft(1000));
    await obs(s.id, 'M42', 3, 1100); await obs(s.id, 'M45', 3, 1200);
    await deleteSession(s.id);
    expect(await db.observations.count()).toBe(0);
  });
  it('요약: 개수, "못 봄" 제외한 본 개수, 가장 선명한 것', async () => {
    const s = await startSession(draft(1000));
    const list = [await obs(s.id, 'M1', 1, 1), await obs(s.id, 'M42', 5, 2), await obs(s.id, 'M45', 3, 3)];
    expect(summarize(list)).toMatchObject({ count: 3, seen: 2 });
    expect(summarize(list).best?.objectId).toBe('M42');
  });
});

describe('백업 내보내기·가져오기', () => {
  it('지운 뒤 가져오면 복원되고, 같은 id는 더 최근 수정본만 반영', async () => {
    const s = await startSession(draft(1000));
    const o = await obs(s.id, 'M42', 3, 1100);
    const backup = await exportAll();
    await db.observations.update(o.id, { rating: 5, updatedAt: o.updatedAt + 1000 }); // 기기에서 더 나중에 고침
    await db.sessions.clear();
    const r = await importAll(JSON.parse(JSON.stringify(backup)));
    expect(r.added).toBe(1); // 세션만 새로 추가
    expect((await db.observations.get(o.id))!.rating).toBe(5); // 더 최근 수정본 유지
  });
  it('다른 파일은 거부', async () => {
    await expect(importAll({ hello: 1 })).rejects.toThrow('백업 파일이 아니에요');
  });
});
