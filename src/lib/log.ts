/* 관측 기록: 기기 안(IndexedDB)에 저장. 세션(그날 밤) → 관측(천체별) 2단 구조.
   필드 이름은 국제 관측 기록 표준(OpenAstronomyLog)과 대응되게 잡아 두어 나중에 내보내기 쉽게 함 */
import Dexie, { type EntityTable } from 'dexie';
import type { ObjType } from './types';

export type Rating = 1 | 2 | 3 | 4 | 5;
export const RATING_TXT: Record<Rating, string> = { 1: '못 봄', 2: '겨우 보임', 3: '보임', 4: '잘 보임', 5: '아주 선명' };
export const SEEING_TXT: Record<number, string> = { 1: '아주 나쁨', 2: '나쁨', 3: '보통', 4: '좋음', 5: '아주 좋음' };

export interface SessionConditions {
  /** 자동 */
  sqmEst: number | null; bortle: number; bortleAuto: boolean;
  moonFrac: number; moonPhaseDeg: number;
  cloudAtStart: number | null; temp: number | null; dew: number | null; wind: number | null;
  /** 관측자가 직접 */
  seeing?: number; transparency?: number; nelm?: number; sqmMeasured?: number; weatherNote?: string;
}
export interface Equipment { kind?: 'eye' | 'bino' | 'scope'; aperture: number; focal: number; eyepieces: number[]; afov: number; label: string }
export interface Session {
  id: string;
  createdAt: number; startAt: number; endAt: number | null;
  date: string; // 관측일(저녁 기준)
  site: { name: string; lat: number; lon: number; tzMin: number };
  conditions: SessionConditions;
  equipment: Equipment;
  notes?: string;
  updatedAt: number;
}
export interface Observation {
  id: string;
  sessionId: string;
  objectId: string; objectName: string; objectType: ObjType;
  observedAt: number;
  altitude: number | null; azimuth: number | null; cloud: number | null;
  rating: Rating;
  eyepiece?: number; magnification?: number; filter?: string;
  description?: string;
  tags?: string[];
  updatedAt: number;
}

/** 동기화 대기열: 이 기기에서 바뀐(또는 지운) 기록. 서버에 올라가면 빠짐 */
export type Kind = 'session' | 'observation';
export interface OutboxItem { key: string; kind: Kind; id: string; deleted: boolean; stamp: number }
export interface Meta { key: string; value: unknown }

export const db = new Dexie('starfinder-log') as Dexie & {
  sessions: EntityTable<Session, 'id'>;
  observations: EntityTable<Observation, 'id'>;
  outbox: EntityTable<OutboxItem, 'key'>;
  meta: EntityTable<Meta, 'key'>;
};
db.version(1).stores({
  sessions: 'id, startAt, date, endAt',
  observations: 'id, sessionId, objectId, observedAt, [sessionId+observedAt]',
});
db.version(2).stores({ outbox: 'key, kind', meta: 'key' });

let stampSeq = 0;
/** 바뀐 기록을 대기열에 올림. stamp는 같은 ms 안에서도 늘어나게 */
export async function mark(kind: Kind, ids: string[], deleted = false) {
  if (!ids.length) return;
  const stamp = Math.max(Date.now(), stampSeq + 1); stampSeq = stamp;
  await db.outbox.bulkPut(ids.map(id => ({ key: `${kind}:${id}`, kind, id, deleted, stamp })));
  onLocalChange?.();
}
/** 동기화 모듈이 연결하는 훅 (변경 후 잠시 뒤 자동 동기화) */
export let onLocalChange: (() => void) | null = null;
export const setOnLocalChange = (fn: (() => void) | null) => { onLocalChange = fn; };

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export async function startSession(s: Omit<Session, 'id' | 'createdAt' | 'updatedAt' | 'endAt'>) {
  const now = Date.now();
  const rec: Session = { ...s, id: newId(), createdAt: now, updatedAt: now, endAt: null };
  await db.sessions.add(rec);
  await mark('session', [rec.id]);
  return rec;
}
export async function endSession(id: string) { await db.sessions.update(id, { endAt: Date.now(), updatedAt: Date.now() }); await mark('session', [id]); }
export async function updateSession(id: string, patch: Partial<Session>) { await db.sessions.update(id, { ...patch, updatedAt: Date.now() }); await mark('session', [id]); }
export async function deleteSession(id: string) {
  let obsIds: string[] = [];
  await db.transaction('rw', db.sessions, db.observations, async () => {
    obsIds = (await db.observations.where('sessionId').equals(id).primaryKeys()) as string[];
    await db.observations.bulkDelete(obsIds);
    await db.sessions.delete(id);
  });
  await mark('observation', obsIds, true);
  await mark('session', [id], true);
}
/** 진행 중인 세션 (가장 최근에 시작했고 아직 끝나지 않은 것) */
export async function activeSession() {
  const open = await db.sessions.filter(s => s.endAt == null).toArray();
  return open.sort((a, b) => b.startAt - a.startAt)[0] ?? null;
}

export async function addObservation(o: Omit<Observation, 'id' | 'updatedAt'>) {
  const rec: Observation = { ...o, id: newId(), updatedAt: Date.now() };
  await db.observations.add(rec);
  await mark('observation', [rec.id]);
  return rec;
}
export async function updateObservation(id: string, patch: Partial<Observation>) { await db.observations.update(id, { ...patch, updatedAt: Date.now() }); await mark('observation', [id]); }
export async function deleteObservation(id: string) { await db.observations.delete(id); await mark('observation', [id], true); }

/** 천체별 관측 이력 (최신순) */
export async function historyOf(objectId: string) {
  const obs = await db.observations.where('objectId').equals(objectId).toArray();
  obs.sort((a, b) => b.observedAt - a.observedAt);
  const sessions = await db.sessions.bulkGet([...new Set(obs.map(o => o.sessionId))]);
  const byId = new Map(sessions.filter(Boolean).map(s => [s!.id, s!]));
  return obs.map(o => ({ o, s: byId.get(o.sessionId) ?? null }));
}

/* ---- 백업: 전체를 JSON 파일로 내보내고, 다시 가져오기 (같은 id는 최신 수정본 유지) ---- */
export interface Backup { app: 'starfinder'; version: 1; exportedAt: number; sessions: Session[]; observations: Observation[] }
export async function exportAll(): Promise<Backup> {
  return { app: 'starfinder', version: 1, exportedAt: Date.now(), sessions: await db.sessions.toArray(), observations: await db.observations.toArray() };
}
export async function importAll(b: unknown) {
  const d = b as Partial<Backup>;
  if (!d || d.app !== 'starfinder' || !Array.isArray(d.sessions) || !Array.isArray(d.observations)) throw new Error('Starfinder 백업 파일이 아니에요');
  let added = 0, updated = 0;
  const changed: Record<Kind, string[]> = { session: [], observation: [] };
  await db.transaction('rw', db.sessions, db.observations, async () => {
    for (const [table, rows, kind] of [[db.sessions, d.sessions!, 'session'], [db.observations, d.observations!, 'observation']] as const) {
      for (const r of rows as { id: string; updatedAt: number }[]) {
        if (!r?.id) continue;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const cur = await (table as any).get(r.id);
        if (!cur) { await (table as any).add(r); added++; changed[kind].push(r.id); }
        else if ((r.updatedAt ?? 0) > (cur.updatedAt ?? 0)) { await (table as any).put(r); updated++; changed[kind].push(r.id); }
      }
    }
  });
  await mark('session', changed.session);
  await mark('observation', changed.observation);
  return { added, updated };
}

/** 세션 통계 */
export function summarize(obs: Observation[]) {
  const seen = obs.filter(o => o.rating >= 2);
  const best = [...obs].sort((a, b) => b.rating - a.rating)[0];
  return { count: obs.length, seen: seen.length, best };
}
