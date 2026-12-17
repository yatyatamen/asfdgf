alter table public.game_board
  add column if not exists ended_by text,
  add column if not exists accepted_code_type text,
  add column if not exists ended_at timestamptz,
  add column if not exists code_terminal_open_at timestamptz;

alter table public.game_board
  drop constraint if exists game_board_game_status_check,
  drop constraint if exists game_board_ended_by_check,
  drop constraint if exists game_board_accepted_code_type_check,
  drop constraint if exists game_board_x2_choice_check;

drop trigger if exists sync_game_terminal_status on public.game_board;

update public.game_board
set x2_choice = case
      when x2_choice = 'LOYAL' then 'LOYAL'
      when x2_choice = 'OTHER' then 'DEFECT'
      else 'UNDECIDED'
    end,
    ended_by = case
      when game_status in ('ENDED_SUCCESS', 'ENDED_HTW', 'ENDED_NO_WIN') then
        case
          when game_status = 'ENDED_SUCCESS' then 'STAR_SQUAD'
          when game_status = 'ENDED_HTW' then 'INSIDERS'
          else 'NO_WINNER'
        end
      when game_state = 'COMPLETED' then 'NO_WINNER'
      else ended_by
    end,
    accepted_code_type = case
      when game_status = 'ENDED_SUCCESS' then 'P12'
      else accepted_code_type
    end,
    ended_at = coalesce(ended_at, p12_accepted_at, updated_at, clock_timestamp()),
    game_status = case
      when game_status in ('ENDED_SUCCESS', 'ENDED_HTW', 'ENDED_NO_WIN') then 'ENDED'
      when game_state = 'COMPLETED' then 'ENDED'
      when game_state = 'ACTIVE' then 'ACTIVE'
      when game_state = 'PAUSED' then 'PAUSED'
      when game_state = 'STOPPED' then 'STOPPED'
      else 'READY'
    end;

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
    new.code_terminal_open_at := new.game_started_at + interval '57 minutes';
    new.x2_choice := 'UNDECIDED';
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
  elsif new.game_state = 'COMPLETED' then
    new.game_status := 'ENDED';
  end if;

  return new;
end;
$$;

create trigger sync_game_terminal_status
before update on public.game_board
for each row execute function public.sync_game_terminal_status();

alter table public.game_board
  add constraint game_board_ended_by_check
    check (ended_by is null or ended_by in ('STAR_SQUAD', 'INSIDERS', 'NO_WINNER')),
  add constraint game_board_accepted_code_type_check
    check (accepted_code_type is null or accepted_code_type in ('P12', 'X12')),
  add constraint game_board_game_status_check
    check (game_status in ('READY', 'WAITING', 'ACTIVE', 'PAUSED', 'STOPPED', 'ENDED')),
  add constraint game_board_x2_choice_check
    check (x2_choice in ('UNDECIDED', 'LOYAL', 'DEFECT', 'NEUTRAL'));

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
  current_board public.game_board%rowtype;
  operation_timestamp timestamptz := clock_timestamp();
  current_elapsed integer;
begin
  if p_choice not in ('LOYAL', 'DEFECT', 'NEUTRAL') then
    raise exception 'Invalid X2 choice.';
  end if;

  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found
     or current_board.game_state <> 'ACTIVE'
     or current_board.game_status <> 'ACTIVE'
     or current_board.ended_by is not null then
    raise exception 'The X2 choice cannot be set in the current game state.';
  end if;

  current_elapsed := least(
    4500,
    current_board.elapsed_seconds + greatest(
      0,
      floor(extract(epoch from (operation_timestamp - coalesce(current_board.timer_started_at, operation_timestamp))))::integer
    )
  );

  if current_elapsed < 3120 or current_elapsed >= 4500 then
    raise exception 'The X2 choice can only be set at T+52:00 through T+74:59.';
  end if;

  if current_board.x2_choice <> 'UNDECIDED' then
    raise exception 'The X2 choice has already been set.';
  end if;

  update public.game_board
  set x2_choice = p_choice,
      updated_at = operation_timestamp
  where id = true;

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source, actor_id)
  values
    (operation_timestamp, 'x2_choice_updated', p_choice, 'admin', p_guardian_id);

  return jsonb_build_object('ok', true, 'choiceSet', true);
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
  current_board public.game_board%rowtype;
  operation_timestamp timestamptz := clock_timestamp();
  current_elapsed integer;
  winner text;
begin
  if p_code_type not in ('P12', 'X12') then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  if p_action_source not in ('web', 'paper') then
    raise exception 'Invalid final-code action source.';
  end if;

  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found then
    return jsonb_build_object('accepted', false, 'error', 'GAME_UNAVAILABLE');
  end if;

  if current_board.ended_by is not null
     or current_board.game_status = 'ENDED'
     or current_board.game_state = 'COMPLETED' then
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;

  if current_board.game_state <> 'ACTIVE'
     or current_board.game_status <> 'ACTIVE'
     or current_board.timer_started_at is null then
    return jsonb_build_object('accepted', false, 'error', 'GAME_NOT_ACTIVE');
  end if;

  current_elapsed := least(
    4500,
    current_board.elapsed_seconds + greatest(
      0,
      floor(extract(epoch from (operation_timestamp - current_board.timer_started_at)))::integer
    )
  );

  if current_elapsed < 3420 then
    return jsonb_build_object('accepted', false, 'error', 'NOT_OPEN');
  end if;
  if current_elapsed >= 4500 then
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;
  if p_code_type = 'X12' and current_board.x2_choice <> 'LOYAL' then
    return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
  end if;

  winner := case when p_code_type = 'P12' then 'STAR_SQUAD' else 'INSIDERS' end;

  update public.game_board
  set game_state = 'COMPLETED',
      game_status = 'ENDED',
      ended_by = winner,
      accepted_code_type = p_code_type,
      ended_at = operation_timestamp,
      timer_started_at = null,
      elapsed_seconds = current_elapsed,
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
  values
    (operation_timestamp, 'final_code_accepted', p_code_type, p_action_source);

  return jsonb_build_object(
    'accepted', true,
    'endedBy', winner,
    'acceptedCodeType', p_code_type,
    'endedAt', operation_timestamp
  );
end;
$$;

create or replace function public.process_x2_choice_deadline_v2()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_board public.game_board%rowtype;
  operation_timestamp timestamptz := clock_timestamp();
  current_elapsed integer;
begin
  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found
     or current_board.game_state <> 'ACTIVE'
     or current_board.game_status <> 'ACTIVE'
     or current_board.ended_by is not null
     or current_board.timer_started_at is null
     or current_board.x2_choice <> 'UNDECIDED' then
    return false;
  end if;

  current_elapsed := least(
    4500,
    current_board.elapsed_seconds + greatest(
      0,
      floor(extract(epoch from (operation_timestamp - current_board.timer_started_at)))::integer
    )
  );

  if current_elapsed < 3210 then
    return false;
  end if;

  update public.game_board
  set x2_choice = 'NEUTRAL',
      updated_at = operation_timestamp
  where id = true
    and x2_choice = 'UNDECIDED';

  insert into public.p12_terminal_log
    (occurred_at, action, result, action_source)
  values
    (operation_timestamp, 'x2_choice_deadline', 'NEUTRAL', 'system');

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
  current_board public.game_board%rowtype;
  operation_timestamp timestamptz := clock_timestamp();
  final_elapsed integer;
begin
  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found
     or current_board.game_state <> 'ACTIVE'
     or current_board.game_status <> 'ACTIVE'
     or current_board.ended_by is not null
     or current_board.timer_started_at is null then
    return false;
  end if;

  final_elapsed := least(
    4500,
    current_board.elapsed_seconds + greatest(
      0,
      floor(extract(epoch from (operation_timestamp - current_board.timer_started_at)))::integer
    )
  );

  if final_elapsed < 4500 then
    return false;
  end if;

  update public.game_board
  set game_state = 'COMPLETED',
      game_status = 'ENDED',
      ended_by = 'NO_WINNER',
      accepted_code_type = null,
      ended_at = operation_timestamp,
      timer_started_at = null,
      elapsed_seconds = 4500,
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
  values
    (operation_timestamp, 'game_deadline_reached', 'NO_WINNER', 'system');

  return true;
end;
$$;

revoke all on function public.set_x2_choice_v2(text, uuid) from public, anon, authenticated;
grant execute on function public.set_x2_choice_v2(text, uuid) to service_role;
revoke all on function public.submit_final_code_v2(text, text) from public, anon, authenticated;
grant execute on function public.submit_final_code_v2(text, text) to service_role;
revoke all on function public.process_x2_choice_deadline_v2() from public, anon, authenticated;
grant execute on function public.process_x2_choice_deadline_v2() to service_role;
revoke all on function public.complete_game_if_elapsed() from public, anon, authenticated;
grant execute on function public.complete_game_if_elapsed() to service_role;

create or replace function public.release_due_game_events()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  current_board public.game_board%rowtype;
  released_count integer := 0;
begin
  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found
     or current_board.ended_by is not null
     or current_board.game_state not in ('ACTIVE', 'PAUSED') then
    return 0;
  end if;

  update public.events
  set released_at = coalesce(released_at, clock_timestamp()),
      published_at = coalesce(published_at, clock_timestamp())
  where release_minute is not null
    and release_minute * 60 <= public.current_game_elapsed_seconds()
    and released_at is null
    and event_code ~ '^E(0[1-9]|1[0-7])$';

  get diagnostics released_count = row_count;
  return released_count;
end;
$$;

create or replace function public.guardian_manual_release_event(
  p_event_code text,
  p_guardian_id uuid,
  p_reason text
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  current_board public.game_board%rowtype;
  actual_release_at timestamptz := clock_timestamp();
begin
  if p_event_code !~ '^E(0[1-9]|1[0-7])$'
     or p_guardian_id is null
     or p_reason is null
     or char_length(btrim(p_reason)) not between 1 and 300 then
    raise exception 'A scheduled event, Guardian, and release reason are required.';
  end if;

  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found
     or current_board.ended_by is not null
     or current_board.game_state not in ('ACTIVE', 'PAUSED') then
    raise exception 'Events cannot be released after the operation has ended.';
  end if;

  update public.events
  set released_at = actual_release_at,
      published_at = actual_release_at,
      manual_release = true,
      release_reason = btrim(p_reason),
      released_by = p_guardian_id,
      paused = false
  where event_code = p_event_code
    and released_at is null;

  if not found then
    raise exception 'The event is already released or is not configured.';
  end if;

  insert into public.admin_action_history (guardian_user_id, action, details, created_at)
  values (
    p_guardian_id,
    'event_manually_released',
    jsonb_build_object('eventCode', p_event_code, 'reason', btrim(p_reason), 'releasedAt', actual_release_at),
    actual_release_at
  );

  return actual_release_at;
end;
$$;

create or replace function public.guardian_complete_timeline_action(
  p_action_code text,
  p_guardian_id uuid
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  due_seconds integer;
  completed_timestamp timestamptz := clock_timestamp();
begin
  due_seconds := case p_action_code
    when 'C24_STAR_TAG_DISPLAY' then 3420
    when 'C32_PHYSICAL_RELEASE' then 3120
    else null
  end;
  if due_seconds is null or p_guardian_id is null then
    raise exception 'A scheduled physical action and Guardian are required.';
  end if;
  if public.current_game_elapsed_seconds() < due_seconds then
    raise exception 'This physical action is not available in the current game state.';
  end if;

  update public.game_timeline_actions
  set completed_at = completed_timestamp,
      completed_by = p_guardian_id
  where action_code = p_action_code
    and completed_at is null;
  if not found then
    raise exception 'This physical action has already been recorded.';
  end if;

  insert into public.admin_action_history (guardian_user_id, action, details, created_at)
  values (
    p_guardian_id,
    'physical_timeline_action_completed',
    jsonb_build_object('actionCode', p_action_code, 'completedAt', completed_timestamp),
    completed_timestamp
  );

  return completed_timestamp;
end;
$$;

revoke all on function public.release_due_game_events() from public, anon, authenticated;
grant execute on function public.release_due_game_events() to service_role;
revoke all on function public.guardian_manual_release_event(text, uuid, text) from public, anon, authenticated;
grant execute on function public.guardian_manual_release_event(text, uuid, text) to service_role;
revoke all on function public.guardian_complete_timeline_action(text, uuid) from public, anon, authenticated;
grant execute on function public.guardian_complete_timeline_action(text, uuid) to service_role;

drop function if exists public.guardian_submit_p12(boolean, text);
drop function if exists public.guardian_control_final_terminal(text, text, uuid);
drop function if exists public.process_p12_hold_expiration();

alter table public.game_board
  drop column if exists p12_status,
  drop column if exists p12_accepted_at,
  drop column if exists p12_action_source,
  drop column if exists x1_hold_used,
  drop column if exists x1_hold_available,
  drop column if exists hold_expires_at,
  drop column if exists x2_final_lock_active,
  drop column if exists x2_final_lock_available,
  drop column if exists lock_until,
  drop column if exists x_sabotage_chain;
