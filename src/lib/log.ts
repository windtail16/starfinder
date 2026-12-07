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
export interface Equipment { aperture: number; focal: number; eyepieces: number[]; afov: number; label: string }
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

export const db = new Dexie('starfinder-log') as Dexie & {
  sessions: EntityTable<Session, 'id'>;
  observations: EntityTable<Observation, 'id'>;
};
db.version(1).stores({
  sessions: 'id, startAt, date, endAt',
  observations: 'id, sessionId, objectId, observedAt, [sessionId+observedAt]',
});

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export async function startSession(s: Omit<Session, 'id' | 'createdAt' | 'updatedAt' | 'endAt'>) {
  const now = Date.now();
  const rec: Session = { ...s, id: newId(), createdAt: now, updatedAt: now, endAt: null };
  await db.sessions.add(rec);
  return rec;
}
export const endSession = (id: string) => db.sessions.update(id, { endAt: Date.now(), updatedAt: Date.now() });
export const updateSession = (id: string, patch: Partial<Session>) => db.sessions.update(id, { ...patch, updatedAt: Date.now() });
export async function deleteSession(id: string) {
  await db.transaction('rw', db.sessions, db.observations, async () => {
    await db.observations.where('sessionId').equals(id).delete();
    await db.sessions.delete(id);
  });
}
/** 진행 중인 세션 (가장 최근에 시작했고 아직 끝나지 않은 것) */
export async function activeSession() {
  const open = await db.sessions.filter(s => s.endAt == null).toArray();
  return open.sort((a, b) => b.startAt - a.startAt)[0] ?? null;
}

export async function addObservation(o: Omit<Observation, 'id' | 'updatedAt'>) {
  const rec: Observation = { ...o, id: newId(), updatedAt: Date.now() };
  await db.observations.add(rec);
  return rec;
}
export const updateObservation = (id: string, patch: Partial<Observation>) => db.observations.update(id, { ...patch, updatedAt: Date.now() });
export const deleteObservation = (id: string) => db.observations.delete(id);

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
  await db.transaction('rw', db.sessions, db.observations, async () => {
    for (const [table, rows] of [[db.sessions, d.sessions!], [db.observations, d.observations!]] as const) {
      for (const r of rows as { id: string; updatedAt: number }[]) {
        if (!r?.id) continue;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const cur = await (table as any).get(r.id);
        if (!cur) { await (table as any).add(r); added++; }
        else if ((r.updatedAt ?? 0) > (cur.updatedAt ?? 0)) { await (table as any).put(r); updated++; }
      }
    }
  });
  return { added, updated };
}

/** 세션 통계 */
export function summarize(obs: Observation[]) {
  const seen = obs.filter(o => o.rating >= 2);
  const best = [...obs].sort((a, b) => b.rating - a.rating)[0];
  return { count: obs.length, seen: seen.length, best };
}
