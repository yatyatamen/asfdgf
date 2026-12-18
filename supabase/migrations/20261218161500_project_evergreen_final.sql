create table if not exists public.evergreen_game_state (
  id boolean primary key default true check (id),
  status text not null default 'NOT STARTED'
    check (status in ('NOT STARTED', 'IN PROGRESS', 'STAR SHIELD ACTIVE', 'GAME ENDED')),
  started_at timestamptz,
  ended_at timestamptz,
  winner text check (winner in ('STAR SQUAD', 'INSIDERS') or winner is null),
  star_shield_active boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.evergreen_game_state (id) values (true)
on conflict (id) do nothing;

create table if not exists public.evergreen_locations (
  id text primary key check (id in ('RD', 'CYBER', 'SECURITY', 'INFRASTRUCTURE')),
  department_name text not null,
  identification text not null,
  physical_location text not null default ''
);

insert into public.evergreen_locations (id, department_name, identification, physical_location) values
  ('RD', 'R&D BASE', 'R&D', 'B04'),
  ('CYBER', 'CYBER BASE', 'CYBER', 'B07'),
  ('SECURITY', 'SECURITY BASE', 'SECURITY', 'WELCOME CENTRE'),
  ('INFRASTRUCTURE', 'INFRASTRUCTURE BASE', 'INFRASTRUCTURE', 'SECOND FLOOR BRIDGE AREA')
on conflict (id) do update set
  department_name = excluded.department_name,
  identification = excluded.identification,
  physical_location = excluded.physical_location;

create table if not exists public.evergreen_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  posted_at timestamptz not null default clock_timestamp()
);

alter table public.evergreen_game_state enable row level security;
alter table public.evergreen_locations enable row level security;
alter table public.evergreen_announcements enable row level security;

drop policy if exists "evergreen_state_public_read" on public.evergreen_game_state;
drop policy if exists "evergreen_locations_public_read" on public.evergreen_locations;
drop policy if exists "evergreen_announcements_public_read" on public.evergreen_announcements;

create policy "evergreen_state_public_read"
  on public.evergreen_game_state for select using (true);
create policy "evergreen_locations_public_read"
  on public.evergreen_locations for select using (true);
create policy "evergreen_announcements_public_read"
  on public.evergreen_announcements for select using (true);

create or replace function public.evergreen_start_game()
returns jsonb language plpgsql security definer set search_path = public as $$
declare started_at_value timestamptz;
begin
  perform 1 from public.evergreen_game_state where id = true for update;
  started_at_value := clock_timestamp();
  delete from public.evergreen_announcements where id is not null;
  update public.evergreen_game_state
  set status = 'IN PROGRESS',
      started_at = started_at_value,
      ended_at = null,
      winner = null,
      star_shield_active = false,
      updated_at = started_at_value
  where id = true;
  return jsonb_build_object('ok', true, 'startedAt', started_at_value);
end;
$$;

create or replace function public.evergreen_activate_shield()
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.evergreen_game_state%rowtype;
begin
  select * into s from public.evergreen_game_state where id = true for update;
  if s.ended_at is not null then return jsonb_build_object('ok', false, 'reason', 'GAME_ENDED'); end if;
  if s.star_shield_active then return jsonb_build_object('ok', false, 'reason', 'ALREADY_ACTIVE'); end if;
  update public.evergreen_game_state
  set star_shield_active = true,
      status = 'STAR SHIELD ACTIVE',
      updated_at = clock_timestamp()
  where id = true;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.evergreen_end_game(p_winner text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.evergreen_game_state%rowtype;
begin
  if p_winner not in ('STAR SQUAD', 'INSIDERS') then
    return jsonb_build_object('ok', false, 'reason', 'INVALID_WINNER');
  end if;
  select * into s from public.evergreen_game_state where id = true for update;
  if s.ended_at is not null then
    return jsonb_build_object('ok', false, 'reason', 'GAME_ENDED', 'winner', s.winner);
  end if;
  if p_winner = 'INSIDERS' and s.star_shield_active then
    return jsonb_build_object('ok', false, 'reason', 'STAR_SHIELD_ACTIVE');
  end if;
  update public.evergreen_game_state
  set status = 'GAME ENDED', ended_at = clock_timestamp(), winner = p_winner,
      star_shield_active = false,
      updated_at = clock_timestamp()
  where id = true;
  return jsonb_build_object('ok', true, 'winner', p_winner);
end;
$$;

create or replace function public.evergreen_expire_game()
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.evergreen_game_state%rowtype;
begin
  select * into s from public.evergreen_game_state where id = true for update;
  if s.started_at is not null and s.ended_at is null and clock_timestamp() >= s.started_at + interval '75 minutes' then
    update public.evergreen_game_state
    set status = 'GAME ENDED', ended_at = s.started_at + interval '75 minutes',
        star_shield_active = false, updated_at = clock_timestamp()
    where id = true;
    return jsonb_build_object('ok', true, 'expired', true);
  end if;
  return jsonb_build_object('ok', true, 'expired', s.ended_at is not null);
end;
$$;

revoke all on function public.evergreen_start_game() from public, anon, authenticated;
revoke all on function public.evergreen_activate_shield() from public, anon, authenticated;
revoke all on function public.evergreen_end_game(text) from public, anon, authenticated;
revoke all on function public.evergreen_expire_game() from public, anon, authenticated;

grant execute on function public.evergreen_start_game() to service_role;
grant execute on function public.evergreen_activate_shield() to service_role;
grant execute on function public.evergreen_end_game(text) to service_role;
grant execute on function public.evergreen_expire_game() to service_role;
