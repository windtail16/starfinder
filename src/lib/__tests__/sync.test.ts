import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db, startSession, addObservation, updateObservation, deleteSession, deleteObservation, type Session, type Observation } from '../log';
import { syncOnce, type Remote, type RemoteRow, type PushRow, type Table } from '../sync';

/** 서버 흉내: Supabase 쪽 트리거와 같은 규칙 (오래된 수정은 무시, synced_at은 서버가 매김) */
class FakeRemote implements Remote {
  rows: Record<Table, Map<string, RemoteRow>> = { sessions: new Map(), observations: new Map() };
  clock = Date.UTC(2026, 11, 7, 12);
  onPush?: () => Promise<void>;
  private now() { this.clock += 10; return new Date(this.clock).toISOString(); }
  async pull(t: Table, since: string | null) {
    return [...this.rows[t].values()].filter(r => !since || r.synced_at > since).sort((a, b) => a.synced_at.localeCompare(b.synced_at));
  }
  async push(t: Table, rows: PushRow[]) {
    if (this.onPush) { const f = this.onPush; this.onPush = undefined; await f(); }
    for (const r of rows) {
      const cur = this.rows[t].get(r.id);
      if (cur && r.updated_at < cur.updated_at) continue;
      this.rows[t].set(r.id, { ...structuredClone(r), synced_at: this.now() });
    }
  }
  /** 다른 기기가 서버에 올린 것처럼 */
  external(t: Table, row: PushRow) { return this.push(t, [row]); }
}

const draft = (): Omit<Session, 'id' | 'createdAt' | 'updatedAt' | 'endAt'> => ({
  startAt: 1000, date: '2026-12-07', site: { name: '파주', lat: 37.76, lon: 126.78, tzMin: 540 },
  conditions: { sqmEst: 18.2, bortle: 8, bortleAuto: true, moonFrac: 0.02, moonPhaseDeg: 344, cloudAtStart: 0.2, temp: -2, dew: -4, wind: 3 },
  equipment: { aperture: 203, focal: 1200, eyepieces: [25, 10], afov: 52, label: '203mm' },
});
const obs = (sessionId: string, objectId: string) =>
  addObservation({ sessionId, objectId, objectName: objectId, objectType: 'nebula', observedAt: 2000, altitude: 40, azimuth: 150, cloud: 0.1, rating: 4 });

/** 새 기기: 기기 저장소를 통째로 비움 */
const newDevice = () => Promise.all([db.sessions.clear(), db.observations.clear(), db.outbox.clear(), db.meta.clear()]);

let remote: FakeRemote;
beforeEach(async () => { await newDevice(); remote = new FakeRemote(); });

describe('동기화', () => {
  it('기록을 올리면 대기열이 비고, 새 기기에서 그대로 받아짐', async () => {
    const s = await startSession(draft());
    const o = await obs(s.id, 'M42');
    expect(await db.outbox.count()).toBe(2);
    expect(await syncOnce(remote, 'u1')).toMatchObject({ pushed: 2 });
    expect(await db.outbox.count()).toBe(0);
    expect(remote.rows.observations.get(o.id)?.session_id).toBe(s.id);

    await newDevice();
    const r = await syncOnce(remote, 'u1');
    expect(r.pulled).toBe(2);
    expect((await db.observations.get(o.id))?.objectId).toBe('M42');
    expect(await db.outbox.count()).toBe(0);
  });

  it('다른 기기의 더 최근 수정이 내려오고, 커서 이후 것만 다시 받음', async () => {
    const s = await startSession(draft());
    const o = await obs(s.id, 'M42');
    await syncOnce(remote, 'u1');
    const newer: Observation = { ...(await db.observations.get(o.id))!, rating: 5, updatedAt: Date.now() + 60_000 };
    await remote.external('observations', { id: o.id, data: newer, updated_at: newer.updatedAt, deleted: false, session_id: s.id });
    const r = await syncOnce(remote, 'u1');
    expect(r.pulled).toBe(1);
    expect((await db.observations.get(o.id))?.rating).toBe(5);
    expect((await syncOnce(remote, 'u1')).pulled).toBe(0); // 이미 받은 것은 다시 적용하지 않음
  });

  it('양쪽에서 고치면 나중에 고친 쪽이 이김 (기기 쪽이 최신)', async () => {
    const s = await startSession(draft());
    const o = await obs(s.id, 'M42');
    await syncOnce(remote, 'u1');
    const older: Observation = { ...(await db.observations.get(o.id))!, description: '서버(옛)', updatedAt: (await db.observations.get(o.id))!.updatedAt + 1 };
    await remote.external('observations', { id: o.id, data: older, updated_at: older.updatedAt, deleted: false, session_id: s.id });
    await new Promise(r => setTimeout(r, 5));
    await updateObservation(o.id, { description: '기기(새)' });
    await syncOnce(remote, 'u1');
    expect((await db.observations.get(o.id))?.description).toBe('기기(새)');
    expect((remote.rows.observations.get(o.id)?.data as Observation).description).toBe('기기(새)');
  });

  it('지운 기록은 서버에 지움 표시가 남고 다른 기기에서도 사라짐', async () => {
    const s = await startSession(draft());
    const a = await obs(s.id, 'M42');
    const b = await obs(s.id, 'M45');
    await syncOnce(remote, 'u1');
    await deleteObservation(a.id);
    await syncOnce(remote, 'u1');
    expect(remote.rows.observations.get(a.id)?.deleted).toBe(true);

    await newDevice();
    await syncOnce(remote, 'u1');
    expect(await db.observations.get(a.id)).toBeUndefined();
    expect(await db.observations.get(b.id)).toBeDefined();

    // 이번엔 다른 기기가 세션째 지움 → 이 기기에서도 세션과 관측이 사라짐
    await deleteSession(s.id); // 다른 기기 역할
    await syncOnce(remote, 'u1');
    await newDevice();
    await syncOnce(remote, 'u1');
    expect(await db.sessions.count()).toBe(0);
    expect(await db.observations.count()).toBe(0);
  });

  it('서버에서 지워진 것이 이 기기에 남아 있으면 지움', async () => {
    const s = await startSession(draft());
    await syncOnce(remote, 'u1');
    await remote.external('sessions', { id: s.id, data: null, updated_at: Date.now() + 60_000, deleted: true });
    await syncOnce(remote, 'u1');
    expect(await db.sessions.get(s.id)).toBeUndefined();
  });

  it('올리는 도중 또 고친 기록은 대기열에 남아 다음에 올라감', async () => {
    const s = await startSession(draft());
    const o = await obs(s.id, 'M42');
    remote.onPush = async () => { await new Promise(r => setTimeout(r, 2)); await updateObservation(o.id, { description: '도중 수정' }); };
    await syncOnce(remote, 'u1');
    expect(await db.outbox.get(`observation:${o.id}`)).toBeDefined();
    await syncOnce(remote, 'u1');
    expect((remote.rows.observations.get(o.id)?.data as Observation).description).toBe('도중 수정');
    expect(await db.outbox.count()).toBe(0);
  });

  it('로그인 전에 쌓인 기록도 처음 동기화 때 모두 올라감', async () => {
    const s = await startSession(draft());
    await obs(s.id, 'M42');
    await db.outbox.clear(); // 대기열 기능이 생기기 전 기록이라고 가정
    const r = await syncOnce(remote, 'u1');
    expect(r.pushed).toBe(2);
    expect(remote.rows.sessions.size + remote.rows.observations.size).toBe(2);
  });
});
