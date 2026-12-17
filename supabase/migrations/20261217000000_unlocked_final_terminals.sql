-- Allow P12, X12, and MIRROR RESTORE submissions while the game is active,
-- instead of gating terminal entry by a fixed late-game minute.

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

  if elapsed >= 4500 then
    perform public.complete_game_if_elapsed();
    return jsonb_build_object('accepted', false, 'error', 'GAME_ALREADY_ENDED');
  end if;

  if p_code_type = 'P12' then
    if secret_role is not null then
      return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
    end if;
    winner := 'STAR_SQUAD';
  else
    if secret_role is null or secret_role not in ('X1', 'X2') then
      return jsonb_build_object('accepted', false, 'error', 'NO_MATCH');
    end if;
    winner := 'INSIDERS';
  end if;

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
  values (
    operation_timestamp,
    'final_code_accepted',
    winner,
    'web'
  );

  return jsonb_build_object(
    'accepted', true,
    'endedBy', winner,
    'endedAt', operation_timestamp
  );
end;
$$;

revoke all on function public.submit_final_code_secure(text, uuid) from public, anon, authenticated;
grant execute on function public.submit_final_code_secure(text, uuid) to service_role;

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

  if board.mirror_restore_active then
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
  values (operation_timestamp, 'mirror_restore_activated', 'RESTORE_ONLY', 'web');

  return jsonb_build_object(
    'accepted', true,
    'mirrorRestoreActive', true,
    'activatedAt', operation_timestamp
  );
end;
$$;

revoke all on function public.activate_mirror_restore_secure(uuid) from public, anon, authenticated;
grant execute on function public.activate_mirror_restore_secure(uuid) to service_role;
