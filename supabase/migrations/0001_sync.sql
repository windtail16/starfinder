-- Starfinder 관측 기록 동기화 스키마
-- 기록 본문은 앱의 레코드를 그대로 jsonb(data)에 담고, 동기화에 필요한 값만 컬럼으로 둠.

create table if not exists public.sessions (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data        jsonb,
  updated_at  bigint not null,               -- 앱에서 마지막으로 고친 시각(ms). 나중 것이 이김
  deleted     boolean not null default false, -- 지움 표시 (다른 기기에서도 지우도록 남겨 둠)
  synced_at   timestamptz not null default clock_timestamp() -- 서버가 받은 시각. 받아오기 커서
);

create table if not exists public.observations (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id  text,
  data        jsonb,
  updated_at  bigint not null,
  deleted     boolean not null default false,
  synced_at   timestamptz not null default clock_timestamp()
);

create index if not exists sessions_user_synced on public.sessions (user_id, synced_at);
create index if not exists observations_user_synced on public.observations (user_id, synced_at);
create index if not exists observations_session on public.observations (session_id);

-- 받은 시각 갱신 + 오래된 수정 무시 + 소유자 변경 금지
create or replace function public.sf_sync_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.updated_at < old.updated_at then
      return null; -- 이미 더 최근 수정이 있음: 이번 쓰기는 건너뜀
    end if;
    new.user_id := old.user_id;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists sessions_guard on public.sessions;
create trigger sessions_guard before insert or update on public.sessions
  for each row execute function public.sf_sync_guard();
drop trigger if exists observations_guard on public.observations;
create trigger observations_guard before insert or update on public.observations
  for each row execute function public.sf_sync_guard();

-- 본인 기록만 읽고 쓸 수 있음
alter table public.sessions enable row level security;
alter table public.observations enable row level security;

drop policy if exists "own rows" on public.sessions;
create policy "own rows" on public.sessions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own rows" on public.observations;
create policy "own rows" on public.observations for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update on public.sessions, public.observations to authenticated;
