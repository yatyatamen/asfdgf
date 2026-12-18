create table if not exists public.v7_departments (
  id text primary key check (id in ('RD', 'CY', 'SEC', 'INF')),
  name_en text not null,
  name_zh text not null,
  route_state text not null default 'NOT STARTED'
    check (route_state in ('NOT STARTED', 'IN PROGRESS', 'SUBMITTED', 'VERIFIED')),
  updated_at timestamptz not null default now()
);

insert into public.v7_departments (id, name_en, name_zh)
values
  ('RD', 'R&D', '研發'),
  ('CY', 'Cyber', '網絡'),
  ('SEC', 'Security', '保安'),
  ('INF', 'Infrastructure', '基礎設施')
on conflict (id) do nothing;

create table if not exists public.v7_clues (
  id text primary key,
  department text not null check (department in ('RD', 'CY', 'SEC', 'INF', 'PRIVATE', 'STAR_SHIELD')),
  title_en text not null default '',
  title_zh text not null default '',
  body_en text not null default '',
  body_zh text not null default '',
  released boolean not null default false,
  shared boolean not null default false,
  release_actor uuid references auth.users(id),
  released_at timestamptz,
  expected_answer text,
  staff_note text,
  public_archive boolean not null default false,
  related_clue_ids text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.v7_clue_releases (
  id uuid primary key default gen_random_uuid(),
  clue_id text not null references public.v7_clues(id) on delete cascade,
  department text not null check (department in ('RD', 'CY', 'SEC', 'INF')),
  actor_id uuid references auth.users(id),
  released_at timestamptz not null default clock_timestamp()
);

create table if not exists public.v7_department_reports (
  department text primary key check (department in ('RD', 'CY', 'SEC', 'INF')),
  findings text not null default '',
  source_ids text[] not null default '{}',
  unknowns text not null default '',
  verification_state text not null default 'NOT STARTED'
    check (verification_state in ('NOT STARTED', 'SUBMITTED', 'RETURNED', 'VERIFIED')),
  reviewer_id uuid references auth.users(id),
  reviewed_at timestamptz
);

create table if not exists public.v7_team_notes (
  department text primary key check (department in ('RD', 'CY', 'SEC', 'INF')),
  note text not null default '',
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.v7_exchange_items (
  id uuid primary key default gen_random_uuid(),
  department text not null check (department in ('RD', 'CY', 'SEC', 'INF')),
  exchange_window text not null check (exchange_window in ('FIRST', 'FINAL')),
  item_type text not null check (item_type in ('FINDING', 'CYBER_ROT', 'CIPHERTEXT', 'ROT', 'DATE_SEAL')),
  approved_text text not null default '',
  source_ids text[] not null default '{}',
  approved boolean not null default false,
  reviewer_id uuid references auth.users(id),
  reviewed_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default clock_timestamp()
);

create table if not exists public.v7_session_state (
  id boolean primary key default true check (id),
  first_briefing_enabled boolean not null default false,
  final_exchange_enabled boolean not null default false,
  recovery_enabled boolean not null default false,
  password_accepted_at timestamptz,
  password_accepted_by uuid references auth.users(id),
  star_shield_complete boolean not null default false,
  x2_choice text check (x2_choice in ('PROTECT', 'DISCLOSE')),
  updated_at timestamptz not null default now()
);

insert into public.v7_session_state (id) values (true)
on conflict (id) do nothing;

create table if not exists public.v7_password_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  succeeded boolean not null,
  ip_hash text,
  attempted_at timestamptz not null default clock_timestamp()
);

create table if not exists public.v7_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  object_type text,
  object_id text,
  department text,
  outcome text not null,
  reason text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists v7_clues_department_idx on public.v7_clues(department, released);
create index if not exists v7_exchange_window_idx on public.v7_exchange_items(exchange_window, approved);
create index if not exists v7_password_attempt_user_idx on public.v7_password_attempts(user_id, attempted_at);
create index if not exists v7_audit_created_idx on public.v7_audit_log(created_at desc);

alter table public.v7_departments enable row level security;
alter table public.v7_clues enable row level security;
alter table public.v7_clue_releases enable row level security;
alter table public.v7_department_reports enable row level security;
alter table public.v7_team_notes enable row level security;
alter table public.v7_exchange_items enable row level security;
alter table public.v7_session_state enable row level security;
alter table public.v7_password_attempts enable row level security;
alter table public.v7_audit_log enable row level security;

create policy "v7_departments_authenticated_read"
  on public.v7_departments for select
  using (auth.uid() is not null);

create policy "v7_public_exchange_read"
  on public.v7_exchange_items for select
  using (auth.uid() is not null and approved = true);

revoke all on table public.v7_password_attempts from public, anon, authenticated;
revoke all on table public.v7_audit_log from public, anon, authenticated;

create or replace function public.submit_v7_password(
  p_user_id uuid,
  p_ip_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  state_row public.v7_session_state%rowtype;
  verified_count integer;
begin
  select * into state_row
  from public.v7_session_state
  where id = true
  for update;

  if state_row.password_accepted_at is not null then
    return jsonb_build_object('accepted', true, 'alreadyAccepted', true);
  end if;

  if not state_row.recovery_enabled then
    return jsonb_build_object('accepted', false, 'reason', 'LOCKED');
  end if;

  select count(*) into verified_count
  from public.v7_departments
  where route_state = 'VERIFIED';

  if verified_count < 4 then
    return jsonb_build_object('accepted', false, 'reason', 'LOCKED');
  end if;

  update public.v7_session_state
  set password_accepted_at = clock_timestamp(),
      password_accepted_by = p_user_id,
      updated_at = clock_timestamp()
  where id = true;

  insert into public.v7_password_attempts(user_id, succeeded, ip_hash)
  values (p_user_id, true, p_ip_hash);

  insert into public.v7_audit_log(actor_id, action, object_type, object_id, outcome)
  values (p_user_id, 'FINAL_PASSWORD_ACCEPTED', 'v7_session_state', 'true', 'SUCCESS');

  return jsonb_build_object('accepted', true, 'alreadyAccepted', false);
end;
$$;

revoke all on function public.submit_v7_password(uuid, text) from public, anon;
