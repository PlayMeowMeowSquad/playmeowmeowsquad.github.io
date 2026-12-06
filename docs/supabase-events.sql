-- 냥냥 방위대 플레이 기록 표
-- Supabase → SQL Editor → New query 에 붙여 넣고 Run

create table if not exists public.events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid(),
  name text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists events_name_time on public.events (name, created_at desc);

alter table public.events enable row level security;

-- 게임(로그인한 게스트 포함)은 자기 기록을 '쓰기'만 할 수 있다. 읽기는 대시보드(관리자)에서만.
drop policy if exists "insert own events" on public.events;
create policy "insert own events" on public.events
  for insert to authenticated
  with check (user_id = auth.uid());

-- ───── 자주 볼 숫자 (필요할 때 하나씩 실행) ─────

-- 1) 날짜별 방문자 수
-- select date_trunc('day', created_at) as day, count(distinct user_id) as players
-- from events where name = 'session' group by 1 order by 1 desc;

-- 2) 스테이지별 도전·승리·포기 (어디서 막히는지)
-- select data->>'stage' as stage, count(*) as tries,
--        count(*) filter (where (data->>'win')::bool) as wins,
--        count(distinct user_id) as players
-- from events where name = 'stage_end' group by 1 order by 1;

-- 3) 플레이어가 마지막으로 도달한 스테이지 (이탈 지점)
-- select last_stage, count(*) from (
--   select user_id, max((regexp_replace(data->>'stage', '\D', '', 'g'))::int) as last_stage
--   from events where name = 'stage_end' and (data->>'win')::bool group by user_id
-- ) t group by 1 order by 1;

-- 4) 광고: 종류별 시청 수와 끝까지 본 비율
-- select data->>'kind' as kind, count(*) as shown,
--        count(*) filter (where (data->>'ok')::bool) as rewarded
-- from events where name = 'ad' group by 1;

-- 5) 다음 날 다시 온 비율 (재방문율)
-- with d as (select user_id, date_trunc('day', created_at)::date as day from events where name = 'session' group by 1, 2)
-- select a.day, count(distinct a.user_id) as players,
--        count(distinct b.user_id) as came_back_next_day
-- from d a left join d b on b.user_id = a.user_id and b.day = a.day + 1
-- group by 1 order by 1 desc;

-- ───── 광고 수익 운영 지표 (출시 후 매일 확인) ─────

-- 6) 날짜별 광고 노출 수, 이용자당 광고 수(Ads/DAU) — 수익의 가장 큰 지렛대
-- with dau as (select date_trunc('day', created_at)::date as day, count(distinct user_id) as dau from events where name = 'session' group by 1),
--      ads as (select date_trunc('day', created_at)::date as day,
--                     count(*) filter (where (data->>'ok')::bool and data->>'kind' <> 'interstitial') as rewarded,
--                     count(*) filter (where data->>'kind' = 'interstitial') as interstitial
--              from events where name = 'ad' group by 1)
-- select d.day, d.dau, coalesce(a.rewarded,0) as rewarded, coalesce(a.interstitial,0) as interstitial,
--        round((coalesce(a.rewarded,0) + coalesce(a.interstitial,0))::numeric / nullif(d.dau,0), 2) as ads_per_dau
-- from dau d left join ads a using (day) order by d.day desc;

-- 7) 보상형 광고 실패율 (광고 없음/차단/중간에 닫음) — 높으면 공급 부족 또는 광고 차단이 많은 것
-- select data->>'kind' as kind, count(*) as tries,
--        round(100.0 * count(*) filter (where not (data->>'ok')::bool) / count(*), 1) as fail_pct
-- from events where name = 'ad' and created_at > now() - interval '7 days' group by 1;

-- 8) 전면 광고를 본 사람의 다음 날 재방문율 vs 안 본 사람 (광고가 이탈을 부르는지 확인)
-- with d as (select user_id, created_at::date as day from events where name = 'session' group by 1, 2),
--      i as (select distinct user_id, created_at::date as day from events where name = 'ad' and data->>'kind' = 'interstitial')
-- select (i.user_id is not null) as saw_interstitial, count(*) as player_days,
--        round(100.0 * count(b.user_id) / count(*), 1) as d1_return_pct
-- from d a left join i on i.user_id = a.user_id and i.day = a.day
-- left join d b on b.user_id = a.user_id and b.day = a.day + 1
-- where a.day < current_date group by 1;

-- 9) 사냥본능(에너지): 바닥난 사람 수, 그중 광고/참치로 채운 비율 — 바닥나도 안 채우고 떠나면 너무 빡빡한 것
-- with e as (select user_id, created_at::date as day from events where name = 'energy_empty' group by 1, 2),
--      f as (select user_id, created_at::date as day from events
--            where (name = 'ad' and data->>'kind' = 'energy' and (data->>'ok')::bool) or name = 'energy_tuna' group by 1, 2)
-- select e.day, count(*) as ran_out, count(f.user_id) as refilled,
--        round(100.0 * count(f.user_id) / count(*), 1) as refill_pct
-- from e left join f using (user_id, day) group by 1 order by 1 desc;

-- 10) 바닥난 사람의 다음 날 재방문율 vs 안 바닥난 사람 (에너지가 이탈을 부르는지)
-- with d as (select user_id, created_at::date as day from events where name = 'session' group by 1, 2),
--      e as (select distinct user_id, created_at::date as day from events where name = 'energy_empty')
-- select (e.user_id is not null) as ran_out, count(*) as player_days,
--        round(100.0 * count(b.user_id) / count(*), 1) as d1_return_pct
-- from d a left join e on e.user_id = a.user_id and e.day = a.day
-- left join d b on b.user_id = a.user_id and b.day = a.day + 1
-- where a.day < current_date group by 1;
