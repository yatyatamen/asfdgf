alter table public.game_board
  add column if not exists mirror_restore_active boolean not null default false,
  add column if not exists mirror_restore_authorized boolean not null default false,
  add column if not exists insider_route_disabled boolean not null default false;
update public.game_board set mirror_restore_active = star_shield_activated, insider_route_disabled = star_shield_activated where mirror_restore_active = false;
alter table public.game_board
  drop constraint if exists game_board_ended_by_check;

update public.game_board
set ended_by = case
      when ended_by = 'HTW_INSIDERS' then 'INSIDERS'
      when ended_by = 'NO_ONE' then 'NO_WINNER'
      else ended_by
    end,
    ending = case
      when ended_by = 'STAR_SQUAD' then 'STAR_SQUAD'
      when ended_by in ('HTW_INSIDERS', 'INSIDERS') then 'INSIDERS'
      when ended_by in ('NO_ONE', 'NO_WINNER') then 'NO_WINNER'
      else ending
    end;

alter table public.game_board
  add constraint game_board_ended_by_check
    check (ended_by is null or ended_by in ('STAR_SQUAD', 'INSIDERS', 'NO_WINNER'));

create or replace function public.process_x2_choice_deadline_v2()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  board public.game_board%rowtype;
  decision public.x2_decisions%rowtype;
  x2_user uuid;
  operation_timestamp timestamptz;
  elapsed integer;
begin
  select * into board
  from public.game_board
  where id = true
  for update;

  if not found
     or board.game_state <> 'ACTIVE'
     or board.game_status <> 'ACTIVE'
     or board.ended_by is not null
     or board.x2_choice <> 'PENDING'
     or board.timer_started_at is null then
    return false;
  end if;

  operation_timestamp := clock_timestamp();
  elapsed := least(
    public.game_duration_seconds(),
    board.elapsed_seconds + greatest(
      0,
      floor(extract(epoch from (operation_timestamp - board.timer_started_at)))::integer
    )
  );

  select x2_user_id into x2_user
  from public.secret_role_assignments
  where id = true
    and game_started_at = board.game_started_at
    and assignment_locked;

  if x2_user is null then
    return false;
  end if;

  select * into decision
  from public.x2_decisions
  where game_started_at = board.game_started_at
    and user_id = x2_user
  for update;

  if found and decision.status <> 'OPEN' then
    return false;
  end if;
  if found and decision.deadline_at > operation_timestamp then return false; end if;
  if not found and elapsed < 3210 then return false; end if;

  if found then
    update public.x2_decisions
    set status = 'NO RESPONSE'
    where game_started_at = board.game_started_at
      and user_id = x2_user
      and status = 'OPEN';
  end if;

  update public.game_board
  set x2_choice = 'NEUTRAL',
      insider_route_enabled = false,
      system_hold_enabled = not mirror_restore_active,
      updated_at = operation_timestamp
  where id = true
    and x2_choice = 'PENDING';

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values (operation_timestamp, 'x2_choice_deadline', 'NEUTRAL', 'system');
  return true;
end;
$$;

create or replace function public.submit_x2_decision(
  p_user_id uuid,
  p_choice text
)
returns table(decision_status text, decision_saved_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  board public.game_board%rowtype;
  decision public.x2_decisions%rowtype;
  assigned_x2 uuid;
  operation_timestamp timestamptz;
begin
  if p_user_id is null or p_choice is null
   or p_choice not in ('STAY', 'DEFECT', 'NEUTRAL') then
  raise exception 'Choose STAY, DEFECT or NEUTRAL.';
  end if;

  select * into board
  from public.game_board
  where id = true
  for update;

  if not found
   or board.game_state <> 'ACTIVE'
   or board.game_status <> 'ACTIVE'
   or board.ended_by is not null
   or board.timer_started_at is null
   or board.x2_choice <> 'PENDING' then
  raise exception 'The X2 decision is not available in the current game state.';
  end if;

  operation_timestamp := clock_timestamp();

  select x2_user_id into assigned_x2
  from public.secret_role_assignments
  where id = true
  and game_started_at = board.game_started_at
  and assignment_locked;
  if assigned_x2 is distinct from p_user_id then
  raise exception 'Only the assigned X2 player may submit this decision.';
  end if;

  select * into decision
  from public.x2_decisions
  where game_started_at = board.game_started_at
  and user_id = p_user_id
  for update;
  if not found or decision.status <> 'OPEN' then
  raise exception 'The X2 decision is not open or has already been submitted.';
  end if;

  if operation_timestamp >= decision.deadline_at then
  update public.x2_decisions
  set status = 'NO RESPONSE'
  where game_started_at = board.game_started_at
    and user_id = p_user_id
    and status = 'OPEN';
  update public.game_board
  set x2_choice = 'NEUTRAL',
      insider_route_enabled = false,
      system_hold_enabled = not mirror_restore_active,
      updated_at = operation_timestamp
  where id = true;
  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values (operation_timestamp, 'x2_choice_deadline', 'NEUTRAL', 'system');
  return query select 'NO RESPONSE'::text, null::timestamptz;
  return;
  end if;

  update public.x2_decisions
  set choice = p_choice,
    submitted_at = operation_timestamp,
    status = 'SUBMITTED'
  where game_started_at = board.game_started_at
  and user_id = p_user_id;

  update public.game_board
  set x2_choice = p_choice,
    insider_route_enabled = (p_choice = 'STAY' and not mirror_restore_active),
    system_hold_enabled = (p_choice <> 'DEFECT' and not mirror_restore_active),
    p12_hold_until = case when p_choice = 'DEFECT' then null else p12_hold_until end,
    updated_at = operation_timestamp
  where id = true;

  insert into public.private_workflow_audit
  (game_started_at, actor_id, action, details)
  values (
  board.game_started_at,
  p_user_id,
  'x2_decision_submitted',
  jsonb_build_object('choice', p_choice)
  );

  return query select 'SUBMITTED'::text, operation_timestamp;
end;
$$;

create or replace function public.complete_game_if_elapsed()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  board public.game_board%rowtype;
  operation_timestamp timestamptz;
  elapsed integer;
begin
  select * into board
  from public.game_board
  where id = true
  for update;
  if not found
     or board.game_state <> 'ACTIVE'
     or board.game_status <> 'ACTIVE'
     or board.ended_by is not null
     or board.timer_started_at is null then
    return false;
  end if;

  operation_timestamp := clock_timestamp();
  elapsed := least(
    public.game_duration_seconds(),
    board.elapsed_seconds + greatest(
      0,
      floor(extract(epoch from (operation_timestamp - board.timer_started_at)))::integer
    )
  );
  if elapsed < 4500 then
    return false;
  end if;

  update public.game_board
  set game_state = 'COMPLETED',
      game_status = 'ENDED',
      ended_by = 'NO_WINNER',
      ending = 'NO_WINNER',
      accepted_code_type = null,
      ended_at = operation_timestamp,
      accepted_at = operation_timestamp,
      timer_started_at = null,
      elapsed_seconds = 4500,
      p12_hold_until = null,
      operation_status_en = 'RECOVERY NOT COMPLETED',
      operation_status_zh = '復原未完成',
      updated_at = operation_timestamp
  where id = true
    and game_state = 'ACTIVE'
    and game_status = 'ACTIVE'
    and ended_by is null
    and ended_at is null;

  if not found then
    return false;
  end if;

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values (operation_timestamp, 'game_deadline_reached', 'NO_WINNER', 'system');
  return true;
end;
$$;

create or replace function public.submit_final_code_secure(
  p_code_type text,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  board public.game_board%rowtype;
  operation_timestamp timestamptz;
  elapsed integer;
  secret_role text;
  winner text;
begin
  if p_code_type is null or p_code_type not in ('P12', 'X12') or p_user_id is null then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  select * into board
  from public.game_board
  where id = true
  for update;

  if not found
     or board.ended_by is not null
     or board.game_status = 'ENDED'
     or board.game_state <> 'ACTIVE'
     or board.timer_started_at is null then
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;

  operation_timestamp := clock_timestamp();

  select case
      when a.x1_user_id = p_user_id then 'X1'
      when a.x2_user_id = p_user_id then 'X2'
      else null
    end
  into secret_role
  from public.secret_role_assignments a
  where a.id = true
    and a.game_started_at = board.game_started_at
    and a.assignment_locked = true;

  elapsed := least(
    public.game_duration_seconds(),
    board.elapsed_seconds + greatest(
      0,
      floor(extract(epoch from (operation_timestamp - board.timer_started_at)))::integer
    )
  );
  if elapsed < 3420 then
    return jsonb_build_object('accepted', false, 'error', 'NOT_OPEN');
  end if;
  if elapsed >= 4500 then
    perform public.complete_game_if_elapsed();
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;

  if p_code_type = 'P12' then
    if secret_role is not null then
      return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
    end if;
    if board.p12_hold_until is not null
       and board.p12_hold_until > operation_timestamp then
      return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
    end if;
    winner := 'STAR_SQUAD';
  else
    if secret_role is null
       or secret_role not in ('X1', 'X2')
       or board.x2_choice is distinct from 'STAY'
       or board.insider_route_enabled is not true
       or board.mirror_restore_active is true then
      return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
    end if;
    winner := 'INSIDERS';
  end;

  update public.game_board
  set game_state = 'COMPLETED',
      game_status = 'ENDED',
      ended_by = winner,
      ending = winner,
      accepted_code_type = p_code_type,
      ended_at = operation_timestamp,
      accepted_at = operation_timestamp,
      timer_started_at = null,
      elapsed_seconds = elapsed,
      p12_hold_until = null,
      operation_status_en = case
        when p_code_type = 'P12' then 'H-001 RECOVERY COMPLETE'
        else 'EXECUTIVE AUTHORIZATION ACCEPTED'
      end,
      operation_status_zh = case
        when p_code_type = 'P12' then 'H-001 復原完成'
        else '行政授權已接受'
      end,
      updated_at = operation_timestamp
  where id = true
    and game_state = 'ACTIVE'
    and game_status = 'ACTIVE'
    and ended_by is null
    and ended_at is null;

  if not found then
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values (operation_timestamp, 'final_code_accepted', p_code_type, 'web');

  return jsonb_build_object(
    'accepted', true,
    'endedBy', winner,
    'acceptedCodeType', p_code_type,
    'endedAt', operation_timestamp
  );
end;
$$;

create or replace function public.activate_mirror_restore_secure(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  board public.game_board%rowtype;
  secret_role text;
  operation_timestamp timestamptz;
  elapsed integer;
begin
  if p_user_id is null then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  select * into board
  from public.game_board
  where id = true
  for update;
  if not found
     or board.ended_by is not null
     or board.game_status <> 'ACTIVE'
     or board.game_state <> 'ACTIVE'
     or board.timer_started_at is null then
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;

  operation_timestamp := clock_timestamp();
  elapsed := least(
    public.game_duration_seconds(),
    board.elapsed_seconds + greatest(
      0,
      floor(extract(epoch from (operation_timestamp - board.timer_started_at)))::integer
    )
  );
  if elapsed >= 4500 then
    perform public.complete_game_if_elapsed();
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;
  if elapsed < 2400
     or board.mirror_restore_authorized is not true
     or board.mirror_restore_active then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  select case
      when a.x1_user_id = p_user_id then 'X1'
      when a.x2_user_id = p_user_id then 'X2'
      else null
    end
  into secret_role
  from public.secret_role_assignments a
  where a.id = true
    and a.game_started_at = board.game_started_at
    and a.assignment_locked;

  if secret_role is not null then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  update public.game_board
  set mirror_restore_active = true,
      insider_route_disabled = true,
      insider_route_enabled = false,
      system_hold_enabled = false,
      p12_hold_until = null,
      updated_at = operation_timestamp
  where id = true
    and game_state = 'ACTIVE'
    and game_status = 'ACTIVE'
    and ended_by is null
    and mirror_restore_active = false;

  if not found then
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values (operation_timestamp, 'mirror_restore_active', 'PROTECTED', 'web');

  return jsonb_build_object('accepted', true, 'investigationContinues', true);
end;
$$;

create or replace function public.activate_system_hold_secure(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  board public.game_board%rowtype;
  secret_role text;
  operation_timestamp timestamptz;
  elapsed integer;
begin
  if p_user_id is null then
    return jsonb_build_object('accepted', false, 'error', 'NOT_AVAILABLE');
  end if;

  select * into board
  from public.game_board
  where id = true
  for update;
  if not found
     or board.game_state <> 'ACTIVE'
     or board.game_status <> 'ACTIVE'
     or board.ended_by is not null
     or board.timer_started_at is null then
    return jsonb_build_object('accepted', false, 'error', 'NOT_AVAILABLE');
  end if;

  operation_timestamp := clock_timestamp();

  select case
      when a.x1_user_id = p_user_id then 'X1'
      when a.x2_user_id = p_user_id then 'X2'
      else null
    end
  into secret_role
  from public.secret_role_assignments a
  where a.id = true
    and a.game_started_at = board.game_started_at
    and a.assignment_locked;

  elapsed := least(
    public.game_duration_seconds(),
    board.elapsed_seconds + greatest(
      0,
      floor(extract(epoch from (operation_timestamp - board.timer_started_at)))::integer
    )
  );
  if secret_role is distinct from 'X1'
     or board.x2_choice is null
     or board.x2_choice not in ('STAY', 'NEUTRAL')
     or not board.system_hold_enabled
     or board.system_hold_used
     or board.mirror_restore_active
     or elapsed < 3420
     or elapsed >= 4200 then
    return jsonb_build_object('accepted', false, 'error', 'NOT_AVAILABLE');
  end if;

  update public.game_board
  set system_hold_used = true,
      p12_hold_until = operation_timestamp + interval '120 seconds',
      updated_at = operation_timestamp
  where id = true
    and game_state = 'ACTIVE'
    and game_status = 'ACTIVE'
    and ended_by is null
    and system_hold_enabled
    and system_hold_used = false
    and mirror_restore_active = false;

  if not found then
    return jsonb_build_object('accepted', false, 'error', 'NOT_AVAILABLE');
  end if;

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values (operation_timestamp, 'x1_hold_activated', 'P12_ONLY', 'web');

  return jsonb_build_object(
    'accepted', true,
    'holdUntil', operation_timestamp + interval '120 seconds'
  );
end;
$$;

drop function if exists public.confirm_x2_reveal_order(uuid, text);

revoke all on table public.public_event_feed from public, anon, authenticated;
drop policy if exists "public_event_feed_read" on public.public_event_feed;

do $$
begin
  if exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'public_event_feed'
  ) then
    alter publication supabase_realtime drop table public.public_event_feed;
  end if;
end;
$$;

revoke all on function public.process_x2_choice_deadline_v2() from public, anon, authenticated;
grant execute on function public.process_x2_choice_deadline_v2() to service_role;
revoke all on function public.submit_x2_decision(uuid, text) from public, anon, authenticated;
grant execute on function public.submit_x2_decision(uuid, text) to service_role;
revoke all on function public.complete_game_if_elapsed() from public, anon, authenticated;
grant execute on function public.complete_game_if_elapsed() to service_role;
revoke all on function public.submit_final_code_secure(text, uuid) from public, anon, authenticated;
grant execute on function public.submit_final_code_secure(text, uuid) to service_role;
revoke all on function public.activate_mirror_restore_secure(uuid) from public, anon, authenticated;
grant execute on function public.activate_mirror_restore_secure(uuid) to service_role;
revoke all on function public.activate_system_hold_secure(uuid) from public, anon, authenticated;
grant execute on function public.activate_system_hold_secure(uuid) to service_role;
