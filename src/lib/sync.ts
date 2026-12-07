/* 기기 ↔ 서버 동기화 엔진. 서버 구현(Supabase)과 분리해 두어 가짜 서버로 테스트할 수 있게 함.

   규칙
   - 같은 기록이 양쪽에서 바뀌면 나중에 고친 쪽(updatedAt)이 이김 (서버 트리거도 같은 규칙)
   - 지운 기록은 서버에 "지움 표시"(deleted)로 남겨 다른 기기에서도 지워지게 함
   - 받아오기는 서버가 매긴 시각(synced_at) 기준 커서로, 기기 시계가 틀려도 빠뜨리지 않음 */
import { db, mark, type Kind, type Session, type Observation } from './log';

export type Table = 'sessions' | 'observations';
export interface RemoteRow {
  id: string;
  data: Session | Observation | null;
  updated_at: number;
  deleted: boolean;
  synced_at: string;
  session_id?: string | null;
}
export type PushRow = Omit<RemoteRow, 'synced_at'>;
export interface Remote {
  /** synced_at > since 인 행 전부, synced_at 오름차순 */
  pull(table: Table, since: string | null): Promise<RemoteRow[]>;
  push(table: Table, rows: PushRow[]): Promise<void>;
}

const TABLE: Record<Kind, Table> = { session: 'sessions', observation: 'observations' };
/** 커밋 순서가 뒤바뀌어도 놓치지 않도록 커서를 조금 겹쳐서 다시 읽음 (중복은 LWW로 무해) */
const OVERLAP_MS = 5000;

const getMeta = async <T>(key: string) => (await db.meta.get(key))?.value as T | undefined;
const setMeta = (key: string, value: unknown) => db.meta.put({ key, value });

export interface SyncResult { pushed: number; pulled: number }

export async function syncOnce(remote: Remote, userId: string): Promise<SyncResult> {
  // 이 기기에서 처음 이 계정으로 동기화: 기기에 있던 기록을 전부 올리고 처음부터 받음
  if ((await getMeta<string>('syncUser')) !== userId) {
    await mark('session', (await db.sessions.toCollection().primaryKeys()) as string[]);
    await mark('observation', (await db.observations.toCollection().primaryKeys()) as string[]);
    await db.meta.bulkDelete(['cursor:sessions', 'cursor:observations']);
    await setMeta('syncUser', userId);
  }
  const pushed = await pushAll(remote);
  let pulled = 0;
  for (const t of ['sessions', 'observations'] as const) pulled += await pullTable(remote, t);
  await setMeta('lastSyncAt', Date.now());
  return { pushed, pulled };
}

async function pushAll(remote: Remote) {
  const items = await db.outbox.toArray();
  if (!items.length) return 0;
  // 관측보다 세션을 먼저 (서버에서 세션을 기준으로 보는 경우 대비)
  for (const kind of ['session', 'observation'] as const) {
    const mine = items.filter(i => i.kind === kind);
    if (!mine.length) continue;
    const table = kind === 'session' ? db.sessions : db.observations;
    const recs = await (table as typeof db.observations).bulkGet(mine.map(i => i.id));
    const rows: PushRow[] = mine.map((i, k) => {
      const r = recs[k] as Session | Observation | undefined;
      if (i.deleted || !r) return { id: i.id, data: null, updated_at: i.stamp, deleted: true, ...(kind === 'observation' ? { session_id: null } : {}) };
      return { id: i.id, data: r, updated_at: r.updatedAt, deleted: false, ...(kind === 'observation' ? { session_id: (r as Observation).sessionId } : {}) };
    });
    await remote.push(TABLE[kind], rows);
  }
  // 올리는 동안 또 바뀐 항목(stamp가 달라진 것)은 대기열에 남김
  await db.transaction('rw', db.outbox, async () => {
    for (const i of items) {
      const cur = await db.outbox.get(i.key);
      if (cur && cur.stamp === i.stamp) await db.outbox.delete(i.key);
    }
  });
  return items.length;
}

async function pullTable(remote: Remote, t: Table) {
  const cursorKey = `cursor:${t}`;
  const cursor = await getMeta<string>(cursorKey);
  const since = cursor ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : null;
  const rows = await remote.pull(t, since);
  if (!rows.length) return 0;
  const kind: Kind = t === 'sessions' ? 'session' : 'observation';
  const table = (t === 'sessions' ? db.sessions : db.observations) as typeof db.observations;
  let applied = 0, maxAt = cursor ?? '';
  await db.transaction('rw', [db.sessions, db.observations, db.outbox], async () => {
    for (const r of rows) {
      if (r.synced_at > maxAt) maxAt = r.synced_at;
      const key = `${kind}:${r.id}`;
      const pending = await db.outbox.get(key);
      const local = (await table.get(r.id)) as Session | Observation | undefined;
      const localAt = pending ? (pending.deleted || !local ? pending.stamp : local.updatedAt) : (local?.updatedAt ?? -1);
      if (pending && localAt >= r.updated_at) continue; // 이 기기 쪽이 더 최근 → 다음 올리기에서 반영
      if (!pending && local && local.updatedAt >= r.updated_at && !r.deleted) continue; // 이미 같은 내용
      if (r.deleted) { if (local) { await table.delete(r.id); applied++; } }
      else if (r.data) { await table.put(r.data as Observation); applied++; }
      if (pending) await db.outbox.delete(key);
    }
  });
  if (maxAt) await setMeta(cursorKey, maxAt);
  return applied;
}

/** 로그아웃 시: 이 기기의 기록은 그대로 두고 동기화 상태만 지움 */
export async function resetSyncState() {
  await db.meta.bulkDelete(['syncUser', 'cursor:sessions', 'cursor:observations', 'lastSyncAt']);
}
export const lastSyncAt = () => getMeta<number>('lastSyncAt');
export const pendingCount = () => db.outbox.count();
