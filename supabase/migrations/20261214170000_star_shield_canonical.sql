alter table public.game_board
  add column if not exists x2_choice text not null default 'PENDING',
  add column if not exists insider_route_enabled boolean not null default false,
  add column if not exists system_hold_enabled boolean not null default true,
  add column if not exists system_hold_used boolean not null default false,
  add column if not exists star_shield_activated boolean not null default false,
  add column if not exists p12_hold_until timestamptz,
  add column if not exists ending text,
  add column if not exists accepted_at timestamptz;

alter table public.game_board
  drop constraint if exists game_board_x2_choice_check,
  drop constraint if exists game_board_ending_check;

update public.game_board
set x2_choice = case
      when x2_choice in ('LOYAL', 'STAY', 'CONTINUE') then 'STAY'
      when x2_choice = 'DEFECT' then 'DEFECT'
      when x2_choice = 'NEUTRAL' then 'NEUTRAL'
      else 'PENDING'
    end,
    insider_route_enabled = case
      when coalesce(x2_choice, '') in ('LOYAL', 'STAY', 'CONTINUE') then true
      else false
    end,
    ending = case
      when ended_by = 'STAR_SQUAD' then 'STAR_SQUAD'
      when ended_by = 'INSIDERS' then 'INSIDERS'
      when ended_by = 'NO_WINNER' then 'NO_WINNER'
      else null
    end,
    accepted_at = coalesce(accepted_at, ended_at);

alter table public.game_board
  add constraint game_board_x2_choice_check
    check (x2_choice in ('PENDING', 'STAY', 'DEFECT', 'NEUTRAL')),
  add constraint game_board_ending_check
    check (ending is null or ending in ('STAR_SQUAD', 'INSIDERS', 'NO_WINNER'));

alter table public.x2_decisions
  drop constraint if exists x2_decisions_choice_check;
alter table public.x2_decisions
  add constraint x2_decisions_choice_check
  check (choice is null or choice in ('STAY', 'DEFECT', 'NEUTRAL'));

create or replace function public.sync_game_terminal_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.ended_by is not null
     and (
       new.game_state is distinct from old.game_state
       or new.game_status is distinct from old.game_status
       or new.ended_by is distinct from old.ended_by
       or new.accepted_code_type is distinct from old.accepted_code_type
       or new.ended_at is distinct from old.ended_at
       or new.timer_started_at is distinct from old.timer_started_at
       or new.elapsed_seconds is distinct from old.elapsed_seconds
     ) then
    raise exception 'An ended game is terminal and cannot be reset.';
  end if;

  if new.game_started_at is distinct from old.game_started_at
     and new.game_started_at is not null then
    new.ended_by := null;
    new.accepted_code_type := null;
    new.ended_at := null;
    new.accepted_at := null;
    new.ending := null;
    new.code_terminal_open_at := new.game_started_at + interval '57 minutes';
    new.x2_choice := 'PENDING';
    new.insider_route_enabled := false;
    new.system_hold_enabled := true;
    new.system_hold_used := false;
    new.star_shield_activated := false;
    new.p12_hold_until := null;
  end if;

  if new.game_state = 'READY' then
    new.game_status := 'READY';
  elsif new.game_state = 'ACTIVE' then
    new.game_status := 'ACTIVE';
  elsif new.game_state = 'PAUSED' then
    new.game_status := 'PAUSED';
  elsif new.game_state = 'STOPPED' then
    new.game_status := 'STOPPED';
  elsif new.game_state = 'COMPLETED' and new.ended_by is null then
    new.game_status := 'ENDED';
    new.ended_by := 'NO_WINNER';
    new.ending := 'NO_WINNER';
  elsif new.game_state = 'COMPLETED' then
    new.game_status := 'ENDED';
  end if;

  return new;
end;
$$;

create or replace function public.set_x2_choice_v2(
  p_choice text,
  p_guardian_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  board public.game_board%rowtype;
  operation_timestamp timestamptz := clock_timestamp();
  elapsed integer;
begin
  if p_choice not in ('STAY', 'DEFECT', 'NEUTRAL') or p_guardian_id is null then
    raise exception 'Invalid X2 choice.';
  end if;

  select * into board from public.game_board where id = true for update;
  if not found or board.game_state <> 'ACTIVE' or board.game_status <> 'ACTIVE'
     or board.ended_by is not null or board.x2_choice <> 'PENDING' then
    raise exception 'The X2 choice cannot be set in the current game state.';
  end if;

  elapsed := public.current_game_elapsed_seconds();
  if elapsed < 3120 or elapsed >= 3210 then
    raise exception 'The X2 choice can only be set during the T+52:00 through T+53:29 window.';
  end if;

  update public.game_board
  set x2_choice = p_choice,
      insider_route_enabled = (p_choice = 'STAY'),
      system_hold_enabled = (p_choice <> 'DEFECT' and not star_shield_activated),
      p12_hold_until = case when p_choice = 'DEFECT' then null else p12_hold_until end,
      updated_at = operation_timestamp
  where id = true;

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source, actor_id)
  values (operation_timestamp, 'x2_choice_updated', p_choice, 'admin', p_guardian_id);

  return jsonb_build_object('ok', true, 'choiceSet', true);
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
  started_at timestamptz;
  decision_row public.x2_decisions%rowtype;
  saved_at timestamptz := clock_timestamp();
  board_choice text;
begin
  if p_choice not in ('STAY', 'DEFECT', 'NEUTRAL') then
    raise exception 'Choose STAY, DEFECT or NEUTRAL.';
  end if;

  select game_started_at into started_at
  from public.game_board
  where id = true;

  select * into decision_row
  from public.x2_decisions
  where game_started_at = started_at and user_id = p_user_id
  for update;

  if not found or decision_row.status <> 'OPEN' then
    raise exception 'The X2 decision is not open or has already been submitted.';
  end if;
  if saved_at > decision_row.deadline_at then
    update public.x2_decisions
    set status = 'NO RESPONSE'
    where game_started_at = started_at and user_id = p_user_id and status = 'OPEN';
    raise exception 'The 90-second decision window has closed; no response was recorded.';
  end if;
  if public.current_game_elapsed_seconds() < 3120 then
    raise exception 'The X2 decision is not available before T+52.';
  end if;

  update public.x2_decisions
  set choice = p_choice,
      submitted_at = saved_at,
      status = 'SUBMITTED'
  where game_started_at = started_at and user_id = p_user_id;

  board_choice := p_choice;
  update public.game_board
  set x2_choice = board_choice,
      insider_route_enabled = (board_choice = 'STAY'),
      system_hold_enabled = (
        board_choice <> 'DEFECT'
        and not star_shield_activated
      ),
      p12_hold_until = case
        when board_choice = 'DEFECT' then null
        else p12_hold_until
      end,
      updated_at = saved_at
  where id = true
    and ended_by is null
    and game_state = 'ACTIVE';

  insert into public.private_workflow_audit
    (game_started_at, actor_id, action, details)
  values (
    started_at,
    p_user_id,
    'x2_decision_submitted',
    jsonb_build_object('choice', board_choice)
  );

  return query select 'SUBMITTED'::text, saved_at;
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
  operation_timestamp timestamptz := clock_timestamp();
  elapsed integer;
  secret_role text;
  winner text;
begin
  if p_code_type not in ('P12', 'X12') or p_user_id is null then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  select case
      when a.x1_user_id = p_user_id then 'X1'
      when a.x2_user_id = p_user_id then 'X2'
      else null
    end
  into secret_role
  from public.secret_role_assignments a
  where a.id = true and a.assignment_locked = true;

  select * into board from public.game_board where id = true for update;
  if not found or board.ended_by is not null or board.game_status = 'ENDED'
     or board.game_state <> 'ACTIVE' or board.timer_started_at is null then
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;

  elapsed := public.current_game_elapsed_seconds();
  if elapsed < 3420 then
    return jsonb_build_object('accepted', false, 'error', 'NOT_OPEN');
  end if;
  if elapsed >= 4500 then
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;

  if p_code_type = 'P12' then
    if secret_role is not null then
      return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
    end if;
    if board.p12_hold_until is not null and board.p12_hold_until > operation_timestamp then
      return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
    end if;
    winner := 'STAR_SQUAD';
  else
    if secret_role not in ('X1', 'X2')
       or board.x2_choice <> 'STAY'
       or not board.insider_route_enabled
       or board.star_shield_activated then
      return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
    end if;
    winner := 'INSIDERS';
  end if;

  update public.game_board
  set game_state = 'COMPLETED',
      game_status = 'ENDED',
      ended_by = winner,
      ending = case when winner = 'STAR_SQUAD' then 'STAR_SQUAD' else 'INSIDERS' end,
      accepted_code_type = p_code_type,
      ended_at = operation_timestamp,
      accepted_at = operation_timestamp,
      timer_started_at = null,
      elapsed_seconds = elapsed,
      p12_hold_until = null,
      operation_status_en = case when p_code_type = 'P12' then 'H-001 RECOVERY COMPLETE' else 'EXECUTIVE AUTHORIZATION ACCEPTED' end,
      operation_status_zh = case when p_code_type = 'P12' then 'H-001 復原完成' else '行政授權已接受' end,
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

create or replace function public.activate_star_shield_secure(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  board public.game_board%rowtype;
  secret_role text;
  operation_timestamp timestamptz := clock_timestamp();
begin
  select case
      when a.x1_user_id = p_user_id then 'X1'
      when a.x2_user_id = p_user_id then 'X2'
      else null
    end
  into secret_role
  from public.secret_role_assignments a
  where a.id = true and a.assignment_locked = true;

  select * into board from public.game_board where id = true for update;
  if p_user_id is null
     or secret_role is not null
     or board.ended_by is not null
     or board.game_status = 'ENDED'
     or board.game_state <> 'ACTIVE'
     or board.star_shield_activated
     or public.current_game_elapsed_seconds() < 2400
     or public.current_game_elapsed_seconds() >= 4500 then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  update public.game_board
  set star_shield_activated = true,
      insider_route_enabled = false,
      system_hold_enabled = false,
      p12_hold_until = null,
      updated_at = operation_timestamp
  where id = true
    and game_state = 'ACTIVE'
    and game_status = 'ACTIVE'
    and ended_by is null
    and star_shield_activated = false;

  if not found then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values (operation_timestamp, 'star_shield_activated', 'PROTECTED', 'web');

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
  operation_timestamp timestamptz := clock_timestamp();
  elapsed integer;
begin
  select case
      when a.x1_user_id = p_user_id then 'X1'
      when a.x2_user_id = p_user_id then 'X2'
      else null
    end
  into secret_role
  from public.secret_role_assignments a
  where a.id = true and a.assignment_locked = true;

  select * into board from public.game_board where id = true for update;
  elapsed := public.current_game_elapsed_seconds();
  if secret_role <> 'X1'
     or board.ended_by is not null
     or board.game_status <> 'ACTIVE'
     or board.game_state <> 'ACTIVE'
     or board.star_shield_activated
     or not board.system_hold_enabled
     or board.system_hold_used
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
    and not system_hold_used
    and star_shield_activated = false;

  if not found then
    return jsonb_build_object('accepted', false, 'error', 'NOT_AVAILABLE');
  end if;

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values (operation_timestamp, 'x1_hold_activated', 'P12_ONLY', 'web');

  return jsonb_build_object('accepted', true, 'holdUntil', operation_timestamp + interval '120 seconds');
end;
$$;

create or replace function public.process_x2_choice_deadline_v2()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  board public.game_board%rowtype;
  operation_timestamp timestamptz := clock_timestamp();
begin
  select * into board from public.game_board where id = true for update;
  if not found or board.game_state <> 'ACTIVE' or board.game_status <> 'ACTIVE'
     or board.ended_by is not null or board.x2_choice <> 'PENDING'
     or public.current_game_elapsed_seconds() < 3210 then
    return false;
  end if;

  update public.game_board
  set x2_choice = 'NEUTRAL',
      insider_route_enabled = false,
      updated_at = operation_timestamp
  where id = true and x2_choice = 'PENDING';

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values (operation_timestamp, 'x2_choice_deadline', 'NEUTRAL', 'system');
  return true;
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
  operation_timestamp timestamptz := clock_timestamp();
  elapsed integer;
begin
  select * into board from public.game_board where id = true for update;
  if not found or board.game_state <> 'ACTIVE' or board.game_status <> 'ACTIVE'
     or board.ended_by is not null or board.timer_started_at is null then
    return false;
  end if;

  elapsed := public.current_game_elapsed_seconds();
  if elapsed < 4500 then return false; end if;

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

  if not found then return false; end if;

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values (operation_timestamp, 'game_deadline_reached', 'NO_WINNER', 'system');
  return true;
end;
$$;

create or replace function public.submit_final_code_v2(
  p_code_type text,
  p_action_source text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  board public.game_board%rowtype;
  operation_timestamp timestamptz := clock_timestamp();
  elapsed integer;
  winner text;
begin
  if p_code_type not in ('P12', 'X12')
     or p_action_source not in ('web', 'paper') then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  select * into board from public.game_board where id = true for update;
  if not found
     or board.ended_by is not null
     or board.game_status = 'ENDED'
     or board.game_state <> 'ACTIVE'
     or board.timer_started_at is null then
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;

  elapsed := public.current_game_elapsed_seconds();
  if elapsed < 3420 then
    return jsonb_build_object('accepted', false, 'error', 'NOT_OPEN');
  end if;
  if elapsed >= 4500 then
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;
  if p_code_type = 'P12'
     and board.p12_hold_until is not null
     and board.p12_hold_until > operation_timestamp then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;
  if p_code_type = 'X12'
     and (board.x2_choice <> 'STAY'
       or not board.insider_route_enabled
       or board.star_shield_activated) then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  winner := case when p_code_type = 'P12' then 'STAR_SQUAD' else 'INSIDERS' end;
  update public.game_board
  set game_state = 'COMPLETED',
      game_status = 'ENDED',
      ended_by = winner,
      ending = case when winner = 'STAR_SQUAD' then 'STAR_SQUAD' else 'INSIDERS' end,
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
  values (operation_timestamp, 'final_code_accepted', p_code_type, p_action_source);

  return jsonb_build_object(
    'accepted', true,
    'endedBy', winner,
    'acceptedCodeType', p_code_type,
    'endedAt', operation_timestamp
  );
end;
$$;

revoke all on function public.set_x2_choice_v2(text, uuid) from public, anon, authenticated;
grant execute on function public.set_x2_choice_v2(text, uuid) to service_role;
revoke all on function public.submit_final_code_secure(text, uuid) from public, anon, authenticated;
grant execute on function public.submit_final_code_secure(text, uuid) to service_role;
revoke all on function public.activate_star_shield_secure(uuid) from public, anon, authenticated;
grant execute on function public.activate_star_shield_secure(uuid) to service_role;
revoke all on function public.activate_system_hold_secure(uuid) from public, anon, authenticated;
grant execute on function public.activate_system_hold_secure(uuid) to service_role;
revoke all on function public.process_x2_choice_deadline_v2() from public, anon, authenticated;
grant execute on function public.process_x2_choice_deadline_v2() to service_role;
revoke all on function public.complete_game_if_elapsed() from public, anon, authenticated;
grant execute on function public.complete_game_if_elapsed() to service_role;
revoke all on function public.submit_x2_decision(uuid, text) from public, anon, authenticated;
grant execute on function public.submit_x2_decision(uuid, text) to service_role;
