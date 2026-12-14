alter table public.game_board
  add column if not exists game_status text not null default 'READY',
  add column if not exists p12_status text not null default 'OPEN',
  add column if not exists p12_accepted_at timestamptz,
  add column if not exists p12_action_source text,
  add column if not exists x1_hold_used boolean not null default false,
  add column if not exists x1_hold_available boolean not null default true,
  add column if not exists hold_expires_at timestamptz,
  add column if not exists x2_choice text not null default 'UNKNOWN',
  add column if not exists x2_final_lock_active boolean not null default false,
  add column if not exists x2_final_lock_available boolean not null default true,
  add column if not exists lock_until timestamptz,
  add column if not exists x_sabotage_chain text not null default 'ENABLED';

alter table public.game_board
  add constraint game_board_game_status_check
    check (game_status in ('READY', 'ACTIVE', 'PAUSED', 'STOPPED', 'ENDED_SUCCESS', 'ENDED_HTW', 'ENDED_NO_WIN')),
  add constraint game_board_p12_status_check
    check (p12_status in ('OPEN', 'HOLD', 'FINAL_LOCK', 'SUCCESS')),
  add constraint game_board_p12_action_source_check
    check (p12_action_source is null or p12_action_source in ('web', 'paper')),
  add constraint game_board_x2_choice_check
    check (x2_choice in ('UNKNOWN', 'LOYAL', 'OTHER')),
  add constraint game_board_x_sabotage_chain_check
    check (x_sabotage_chain in ('ENABLED', 'DISABLED'));

update public.game_board
set game_status = case
  when p12_status = 'SUCCESS' then 'ENDED_SUCCESS'
  when game_state = 'ACTIVE' then 'ACTIVE'
  when game_state = 'PAUSED' then 'PAUSED'
  when game_state = 'STOPPED' then 'STOPPED'
  when game_state = 'COMPLETED' then 'ENDED_NO_WIN'
  else 'READY'
end
where id = true;

alter table public.final_code_attempts
  add column if not exists action_source text not null default 'web';

alter table public.final_code_attempts
  add constraint final_code_attempts_action_source_check
  check (action_source in ('web', 'paper'));

create table if not exists public.p12_terminal_log (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default clock_timestamp(),
  action text not null,
  result text not null,
  action_source text not null check (action_source in ('web', 'paper', 'admin', 'system')),
  actor_id uuid references auth.users(id),
  details jsonb not null default '{}'::jsonb
);

alter table public.p12_terminal_log enable row level security;
revoke all on public.p12_terminal_log from public, anon, authenticated;
grant all on public.p12_terminal_log to service_role;

create or replace function public.sync_game_terminal_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.p12_status = 'SUCCESS' and (
    new.game_state is distinct from old.game_state
    or new.game_status is distinct from old.game_status
    or new.p12_status is distinct from old.p12_status
    or new.p12_accepted_at is distinct from old.p12_accepted_at
    or new.p12_action_source is distinct from old.p12_action_source
    or new.timer_started_at is distinct from old.timer_started_at
    or new.elapsed_seconds is distinct from old.elapsed_seconds
    or new.game_started_at is distinct from old.game_started_at
    or new.x1_hold_used is distinct from old.x1_hold_used
    or new.x1_hold_available is distinct from old.x1_hold_available
    or new.hold_expires_at is distinct from old.hold_expires_at
    or new.x2_choice is distinct from old.x2_choice
    or new.x2_final_lock_active is distinct from old.x2_final_lock_active
    or new.x2_final_lock_available is distinct from old.x2_final_lock_available
    or new.lock_until is distinct from old.lock_until
    or new.x_sabotage_chain is distinct from old.x_sabotage_chain
  ) then
    raise exception 'A successful P12 ending is terminal and cannot be reset.';
  end if;

  if new.game_started_at is distinct from old.game_started_at
     and new.game_started_at is not null then
    new.p12_status := 'OPEN';
    new.p12_accepted_at := null;
    new.p12_action_source := null;
    new.x1_hold_used := false;
    new.x1_hold_available := true;
    new.hold_expires_at := null;
    new.x2_choice := 'UNKNOWN';
    new.x2_final_lock_active := false;
    new.x2_final_lock_available := true;
    new.lock_until := null;
    new.x_sabotage_chain := 'ENABLED';
  end if;

  if new.game_state = 'READY' then
    new.game_status := 'READY';
    new.p12_status := 'OPEN';
    new.p12_accepted_at := null;
    new.p12_action_source := null;
    new.x1_hold_used := false;
    new.x1_hold_available := true;
    new.hold_expires_at := null;
    new.x2_choice := 'UNKNOWN';
    new.x2_final_lock_active := false;
    new.x2_final_lock_available := true;
    new.lock_until := null;
    new.x_sabotage_chain := 'ENABLED';
  elsif new.game_state = 'ACTIVE' then
    new.game_status := 'ACTIVE';
  elsif new.game_state = 'PAUSED' then
    new.game_status := 'PAUSED';
  elsif new.game_state = 'STOPPED' then
    new.game_status := 'STOPPED';
  elsif new.game_state = 'COMPLETED'
        and new.game_status not in ('ENDED_SUCCESS', 'ENDED_HTW', 'ENDED_NO_WIN') then
    new.game_status := 'ENDED_NO_WIN';
  end if;

  return new;
end;
$$;

drop trigger if exists sync_game_terminal_status on public.game_board;
create trigger sync_game_terminal_status
before update on public.game_board
for each row execute function public.sync_game_terminal_status();

create or replace function public.process_p12_hold_expiration()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_board public.game_board%rowtype;
  operation_timestamp timestamptz;
begin
  select * into current_board
  from public.game_board
  where id = true
  for update;
  if not found then
    return false;
  end if;

  operation_timestamp := clock_timestamp();
  update public.game_board
  set p12_status = 'OPEN',
      hold_expires_at = null,
      updated_at = operation_timestamp
  where id = true
    and game_state = 'ACTIVE'
    and p12_status = 'HOLD'
    and hold_expires_at <= operation_timestamp;

  if found then
    insert into public.p12_terminal_log (occurred_at, action, result, action_source)
    values (operation_timestamp, 'x1_hold_expired', 'OPEN', 'system');
    return true;
  end if;

  return false;
end;
$$;

create or replace function public.guardian_control_final_terminal(
  p_action text,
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
  operation_timestamp timestamptz;
  current_elapsed integer;
  final_lock_until timestamptz;
begin
  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found or p_guardian_id is null then
    raise exception 'Game state or Guardian identity is unavailable.';
  end if;
  operation_timestamp := clock_timestamp();

  if current_board.game_status = 'ENDED_SUCCESS'
     or current_board.p12_status = 'SUCCESS' then
    if p_action = 'x2_override' then
      insert into public.p12_terminal_log (action, result, action_source, actor_id)
      values ('x2_override', 'IGNORED_AFTER_SUCCESS', 'admin', p_guardian_id);
      return jsonb_build_object('ok', true, 'ignored', true);
    end if;
    raise exception 'The game has already ended successfully.';
  end if;

  if current_board.game_state <> 'ACTIVE'
     or current_board.timer_started_at is null then
    raise exception 'Terminal controls require an active game.';
  end if;

  current_elapsed := least(
    4500,
    current_board.elapsed_seconds + greatest(
      0,
      floor(extract(epoch from (operation_timestamp - current_board.timer_started_at)))::integer
    )
  );

  if current_board.p12_status = 'HOLD'
     and current_board.hold_expires_at <= operation_timestamp then
    update public.game_board
    set p12_status = 'OPEN',
        hold_expires_at = null,
        updated_at = operation_timestamp
    where id = true;
    current_board.p12_status := 'OPEN';
  end if;

  if p_action = 'record_x2_choice' then
    if p_choice not in ('LOYAL', 'OTHER') then
      raise exception 'Record a valid physical X2 choice.';
    end if;
    if current_elapsed < 3420 or current_elapsed >= 4500
       or not current_board.x1_hold_available
       or current_board.x_sabotage_chain <> 'ENABLED'
       or current_board.x2_final_lock_active then
      raise exception 'The X2 choice cannot be recorded in the current game state.';
    end if;
    update public.game_board
    set x2_choice = p_choice,
        updated_at = operation_timestamp
    where id = true;
    insert into public.p12_terminal_log (action, result, action_source, actor_id)
    values ('x2_choice_recorded', p_choice, 'admin', p_guardian_id);
  elsif p_action = 'activate_x1_hold' then
    if current_elapsed < 3420 or current_elapsed >= 4200
       or current_board.p12_status <> 'OPEN'
       or current_board.x1_hold_used
       or not current_board.x1_hold_available
       or current_board.x_sabotage_chain <> 'ENABLED' then
      raise exception 'X1 HOLD is not available in the current game state.';
    end if;
    update public.game_board
    set x1_hold_used = true,
        p12_status = 'HOLD',
        hold_expires_at = operation_timestamp + interval '120 seconds',
        updated_at = operation_timestamp
    where id = true;
    insert into public.p12_terminal_log (action, result, action_source, actor_id, details)
    values (
      'x1_hold_activated',
      'HOLD',
      'admin',
      p_guardian_id,
      jsonb_build_object('hold_expires_at', operation_timestamp + interval '120 seconds')
    );
  elsif p_action = 'activate_x2_final_lock' then
    if current_elapsed < 4200 or current_elapsed >= 4500
       or current_board.p12_status not in ('OPEN', 'HOLD')
       or not current_board.x1_hold_used
       or current_board.x2_choice <> 'LOYAL'
       or not current_board.x2_final_lock_available
       or current_board.x_sabotage_chain <> 'ENABLED' then
      raise exception 'X2 FINAL LOCK is not available in the current game state.';
    end if;
    final_lock_until := current_board.timer_started_at
      + interval '1 second' * (4500 - current_board.elapsed_seconds);
    update public.game_board
    set p12_status = 'FINAL_LOCK',
        x2_final_lock_active = true,
        hold_expires_at = null,
        lock_until = final_lock_until,
        updated_at = operation_timestamp
    where id = true;
    insert into public.p12_terminal_log (action, result, action_source, actor_id, details)
    values (
      'x2_final_lock_activated',
      'FINAL_LOCK',
      'admin',
      p_guardian_id,
      jsonb_build_object('lock_until', final_lock_until)
    );
  elsif p_action = 'x2_override' then
    if current_elapsed >= 4500 then
      raise exception 'The operation has already reached its deadline.';
    end if;
    update public.game_board
    set p12_status = case when p12_status in ('HOLD', 'FINAL_LOCK') then 'OPEN' else p12_status end,
        hold_expires_at = null,
        x1_hold_available = false,
        x2_final_lock_active = false,
        x2_final_lock_available = false,
        lock_until = null,
        x_sabotage_chain = 'DISABLED',
        updated_at = operation_timestamp
    where id = true;
    insert into public.p12_terminal_log (action, result, action_source, actor_id)
    values ('x2_override', 'SABOTAGE_CHAIN_DISABLED', 'admin', p_guardian_id);
  else
    raise exception 'Unknown final terminal action.';
  end if;

  return jsonb_build_object('ok', true, 'action', p_action, 'elapsed_seconds', current_elapsed);
end;
$$;

create or replace function public.guardian_submit_p12(
  p_succeeded boolean,
  p_action_source text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_board public.game_board%rowtype;
  operation_timestamp timestamptz;
  current_elapsed integer;
begin
  if p_action_source not in ('web', 'paper') then
    raise exception 'Invalid P12 action source.';
  end if;

  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found then
    raise exception 'Game state is unavailable.';
  end if;
  operation_timestamp := clock_timestamp();

  if current_board.game_status = 'ENDED_SUCCESS'
     or current_board.p12_status = 'SUCCESS' then
    return jsonb_build_object('accepted', false, 'error', 'P12 has already succeeded.');
  end if;

  current_elapsed := least(
    4500,
    current_board.elapsed_seconds + case
      when current_board.game_state = 'ACTIVE' and current_board.timer_started_at is not null
        then greatest(
          0,
          floor(extract(epoch from (operation_timestamp - current_board.timer_started_at)))::integer
        )
      else 0
    end
  );

  if current_board.p12_status = 'HOLD'
     and current_board.hold_expires_at <= operation_timestamp then
    update public.game_board
    set p12_status = 'OPEN',
        hold_expires_at = null,
        updated_at = operation_timestamp
    where id = true;
    insert into public.p12_terminal_log (occurred_at, action, result, action_source)
    values (operation_timestamp, 'x1_hold_expired', 'OPEN', 'system');
    current_board.p12_status := 'OPEN';
  end if;

  if current_board.game_state <> 'ACTIVE'
     or current_elapsed < 3420
     or current_elapsed >= 4500
     or current_board.p12_status = 'HOLD'
     or current_board.p12_status = 'FINAL_LOCK'
     or current_board.game_status <> 'ACTIVE' then
    insert into public.final_code_attempts (succeeded, action_source)
    values (false, p_action_source);
    insert into public.p12_terminal_log (action, result, action_source)
    values ('p12_submission_rejected', current_board.p12_status, p_action_source);
    return jsonb_build_object(
      'accepted', false,
      'error', case
        when current_board.p12_status = 'HOLD' then 'Authorization is temporarily held.'
        when current_board.p12_status = 'FINAL_LOCK' then 'Executive authorization is locked.'
        when current_elapsed < 3420 then 'Final Code is not open yet.'
        when current_elapsed >= 4500 then 'The operation deadline has passed.'
        else 'The operation is not accepting submissions.'
      end
    );
  end if;

  insert into public.final_code_attempts (succeeded, action_source)
  values (p_succeeded, p_action_source);

  if not p_succeeded then
    insert into public.p12_terminal_log (action, result, action_source)
    values ('p12_submission', 'REJECTED', p_action_source);
    return jsonb_build_object(
      'accepted', false,
      'message', 'No matching authorization.'
    );
  end if;

  update public.game_board
  set p12_status = 'SUCCESS',
      p12_accepted_at = operation_timestamp,
      p12_action_source = p_action_source,
      game_status = 'ENDED_SUCCESS',
      game_state = 'COMPLETED',
      timer_started_at = null,
      elapsed_seconds = current_elapsed,
      operation_status_en = 'AUTHORIZATION ACCEPTED',
      operation_status_zh = '授權已接受',
      updated_at = operation_timestamp
  where id = true;

  insert into public.p12_terminal_log (action, result, action_source)
  values ('p12_submission', 'SUCCESS', p_action_source);

  return jsonb_build_object(
    'accepted', true,
    'acceptedAt', operation_timestamp,
    'result', 'SUCCESS',
    'actionSource', p_action_source
  );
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
  operation_timestamp timestamptz;
  final_elapsed integer;
  final_status text;
begin
  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found or current_board.game_state <> 'ACTIVE'
     or current_board.timer_started_at is null then
    return false;
  end if;

  operation_timestamp := clock_timestamp();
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

  final_status := case
    when current_board.p12_status <> 'SUCCESS'
      and current_board.x1_hold_used
      and current_board.x2_choice = 'LOYAL'
      and current_board.x2_final_lock_active
      and current_board.p12_status = 'FINAL_LOCK'
      and current_board.lock_until <= operation_timestamp
      then 'ENDED_HTW'
    else 'ENDED_NO_WIN'
  end;

  update public.game_board
  set game_state = 'COMPLETED',
      game_status = final_status,
      timer_started_at = null,
      elapsed_seconds = 4500,
      operation_status_en = case
        when final_status = 'ENDED_HTW' then 'EXECUTIVE CONTROL CONFIRMED'
        else 'RECOVERY NOT COMPLETED'
      end,
      operation_status_zh = case
        when final_status = 'ENDED_HTW' then '行政控制已確認'
        else '復原未完成'
      end,
      updated_at = operation_timestamp
  where id = true;

  insert into public.p12_terminal_log (action, result, action_source)
  values ('game_deadline_reached', final_status, 'system');

  return true;
end;
$$;

create or replace function public.release_due_game_events()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  current_board public.game_board%rowtype;
  due_event record;
  released_count integer := 0;
  released_timestamp timestamptz;
begin
  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found
     or current_board.p12_status = 'SUCCESS'
     or current_board.game_status in ('ENDED_SUCCESS', 'ENDED_HTW', 'ENDED_NO_WIN') then
    return 0;
  end if;

  for due_event in
    select e.event_code
    from public.events e
    where current_board.game_started_at is not null
      and current_board.game_state in ('ACTIVE', 'PAUSED', 'STOPPED', 'COMPLETED')
      and e.event_code is not null
      and e.release_minute is not null
      and e.released_at is null
      and e.release_minute * 60 <= public.current_game_elapsed_seconds()
    order by e.release_minute
    for update of e skip locked
  loop
    released_timestamp := clock_timestamp();
    update public.events
    set released_at = released_timestamp,
        published_at = released_timestamp,
        manual_release = false,
        release_reason = null,
        released_by = null,
        paused = false
    where event_code = due_event.event_code
      and released_at is null;

    if found then
      perform public.apply_documented_event_status(due_event.event_code);
      released_count := released_count + 1;
    end if;
  end loop;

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
  actual_release_at timestamptz;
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
     or current_board.game_state not in ('ACTIVE', 'PAUSED')
     or current_board.p12_status = 'SUCCESS'
     or current_board.game_status in ('ENDED_SUCCESS', 'ENDED_HTW', 'ENDED_NO_WIN') then
    raise exception 'Events cannot be released after the operation has ended.';
  end if;
  actual_release_at := clock_timestamp();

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

  perform public.apply_documented_event_status(p_event_code);
  insert into public.admin_action_history (guardian_user_id, action, details, created_at)
  values (
    p_guardian_id,
    'event_manually_released',
    jsonb_build_object(
      'eventCode', p_event_code,
      'reason', btrim(p_reason),
      'releasedAt', actual_release_at
    ),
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
  current_board public.game_board%rowtype;
  due_seconds integer;
  completed_timestamp timestamptz;
begin
  due_seconds := case p_action_code
    when 'C24_STAR_TAG_DISPLAY' then 3420
    when 'C32_PHYSICAL_RELEASE' then 3120
    else null
  end;
  if due_seconds is null or p_guardian_id is null then
    raise exception 'A scheduled physical action and Guardian are required.';
  end if;

  select * into current_board
  from public.game_board
  where id = true
  for update;
  if not found
     or current_board.game_state not in ('ACTIVE', 'PAUSED')
     or current_board.p12_status = 'SUCCESS'
     or current_board.game_status in ('ENDED_SUCCESS', 'ENDED_HTW', 'ENDED_NO_WIN')
     or public.current_game_elapsed_seconds() < due_seconds then
    raise exception 'This physical action is not available in the current game state.';
  end if;
  completed_timestamp := clock_timestamp();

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

revoke all on function public.process_p12_hold_expiration() from public, anon, authenticated;
revoke all on function public.guardian_control_final_terminal(text, text, uuid) from public, anon, authenticated;
revoke all on function public.guardian_submit_p12(boolean, text) from public, anon, authenticated;
revoke all on function public.complete_game_if_elapsed() from public, anon, authenticated;
grant execute on function public.process_p12_hold_expiration() to service_role;
grant execute on function public.guardian_control_final_terminal(text, text, uuid) to service_role;
grant execute on function public.guardian_submit_p12(boolean, text) to service_role;
grant execute on function public.complete_game_if_elapsed() to service_role;
revoke all on function public.release_due_game_events() from public, anon, authenticated;
revoke all on function public.guardian_manual_release_event(text, uuid, text)
  from public, anon, authenticated;
revoke all on function public.guardian_complete_timeline_action(text, uuid)
  from public, anon, authenticated;
grant execute on function public.release_due_game_events() to service_role;
grant execute on function public.guardian_manual_release_event(text, uuid, text)
  to service_role;
grant execute on function public.guardian_complete_timeline_action(text, uuid)
  to service_role;
