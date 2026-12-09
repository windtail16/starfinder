-- 맑은 밤 알림: 웹 푸시 구독.
-- 브라우저(공개 키)는 구독/해지 함수만 부를 수 있고 표는 직접 못 읽음.
-- 매일 예약 실행되는 서버(api/push-cron)는 Vercel 환경변수의 Supabase secret 키로 표를 읽음 (RLS 우회).
create table if not exists public.push_subs (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  lat double precision not null,
  lon double precision not null,
  site text,
  tz_min int not null default 540,
  last_sent date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon, authenticated;

create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_lat double precision, p_lon double precision, p_site text, p_tz int)
returns void language sql security definer set search_path = public as $$
  insert into push_subs (endpoint, p256dh, auth, lat, lon, site, tz_min)
  values (p_endpoint, p_p256dh, p_auth, round(p_lat::numeric, 2), round(p_lon::numeric, 2), left(p_site, 60), p_tz)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, lat = excluded.lat, lon = excluded.lon,
    site = excluded.site, tz_min = excluded.tz_min, updated_at = now();
$$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subs where endpoint = p_endpoint;
$$;

grant execute on function public.push_subscribe(text, text, text, double precision, double precision, text, int) to anon, authenticated;
grant execute on function public.push_unsubscribe(text) to anon, authenticated;
