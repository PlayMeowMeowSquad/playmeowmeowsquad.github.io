-- 냥냥 방위대 친구 초대 표
-- Supabase → SQL Editor → New query 에 붙여 넣고 Run

create table if not exists public.invites (
  id bigint generated always as identity primary key,
  inviter uuid not null,
  invitee uuid not null unique default auth.uid(),  -- 한 사람은 한 번만 초대받을 수 있다
  claimed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint not_self check (inviter <> invitee)
);
create index if not exists invites_inviter on public.invites (inviter) where not claimed;

alter table public.invites enable row level security;

-- 초대받은 사람: 자기 자신을 '초대받음'으로 한 번 적을 수 있다
drop policy if exists "invitee inserts self" on public.invites;
create policy "invitee inserts self" on public.invites
  for insert to authenticated
  with check (invitee = auth.uid() and inviter <> auth.uid() and claimed = false);

-- 초대한 사람: 자기가 초대한 기록을 보고, 보상을 받으면 '받음' 표시
drop policy if exists "inviter reads" on public.invites;
create policy "inviter reads" on public.invites
  for select to authenticated
  using (inviter = auth.uid() or invitee = auth.uid());

drop policy if exists "inviter claims" on public.invites;
create policy "inviter claims" on public.invites
  for update to authenticated
  using (inviter = auth.uid())
  with check (inviter = auth.uid());
