alter table public.events
  drop constraint if exists events_canonical_title_matches_event_code;

update public.events
set title_en = case event_code
  when 'E01' then 'Emergency Deployment'
  when 'E02' then 'Christmas Blackout'
  when 'E03' then 'Missing File'
  when 'E04' then 'Unknown Signal'
  when 'E05' then 'Medical Warning'
  when 'E06' then 'Inconsistent Records'
  when 'E07' then 'Access Review'
  when 'E08' then 'Witness and Security Records'
  when 'E09' then 'Timeline and Research Memos'
  when 'E10' then 'Systems and Mirror Checksum'
  when 'E11' then 'GRINCH Policy'
  when 'E12' then 'Ivan''s Letter and Simulated Status Notice'
  when 'E13' then 'Index Records Released'
  when 'E14' then 'Private Incident Delivery'
  when 'E15' then 'Final Recovery Terminal Opens'
  when 'E16' then 'Terminal Integrity Reminder'
  when 'E17' then 'Final Access Status'
  when 'E18' then 'Post-Game Reveal'
end
where event_code ~ '^E(0[1-9]|1[0-8])$';

alter table public.events
  add constraint events_canonical_title_matches_event_code
  check (
    event_code is null
    or title_en = case event_code
      when 'E01' then 'Emergency Deployment'
      when 'E02' then 'Christmas Blackout'
      when 'E03' then 'Missing File'
      when 'E04' then 'Unknown Signal'
      when 'E05' then 'Medical Warning'
      when 'E06' then 'Inconsistent Records'
      when 'E07' then 'Access Review'
      when 'E08' then 'Witness and Security Records'
      when 'E09' then 'Timeline and Research Memos'
      when 'E10' then 'Systems and Mirror Checksum'
      when 'E11' then 'GRINCH Policy'
      when 'E12' then 'Ivan''s Letter and Simulated Status Notice'
      when 'E13' then 'Index Records Released'
      when 'E14' then 'Private Incident Delivery'
      when 'E15' then 'Final Recovery Terminal Opens'
      when 'E16' then 'Terminal Integrity Reminder'
      when 'E17' then 'Final Access Status'
      when 'E18' then 'Post-Game Reveal'
    end
  );

create or replace function public.guardian_control_game(p_action text)
returns table(game_state text, elapsed_seconds integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_board public.game_board%rowtype;
  next_elapsed integer;
  operation_timestamp timestamptz := clock_timestamp();
begin
  select * into current_board
  from public.game_board
  where id = true
  for update;

  if not found then
    raise exception 'Game board is not initialized.';
  end if;

  if p_action = 'start' then
    if current_board.game_state <> 'READY' then
      raise exception 'Game can only start from READY.';
    end if;
    if (
      select count(*)
      from public.events
      where event_code ~ '^E(0[1-9]|1[0-8])$'
        and title_en = case event_code
          when 'E01' then 'Emergency Deployment'
          when 'E02' then 'Christmas Blackout'
          when 'E03' then 'Missing File'
          when 'E04' then 'Unknown Signal'
          when 'E05' then 'Medical Warning'
          when 'E06' then 'Inconsistent Records'
          when 'E07' then 'Access Review'
          when 'E08' then 'Witness and Security Records'
          when 'E09' then 'Timeline and Research Memos'
          when 'E10' then 'Systems and Mirror Checksum'
          when 'E11' then 'GRINCH Policy'
          when 'E12' then 'Ivan''s Letter and Simulated Status Notice'
          when 'E13' then 'Index Records Released'
          when 'E14' then 'Private Incident Delivery'
          when 'E15' then 'Final Recovery Terminal Opens'
          when 'E16' then 'Terminal Integrity Reminder'
          when 'E17' then 'Final Access Status'
          when 'E18' then 'Post-Game Reveal'
        end
        and length(btrim(title_zh)) > 0
        and length(btrim(body_en)) > 0
        and length(btrim(body_zh)) > 0
        and release_minute is not distinct from public.canonical_release_minute(event_code)
    ) <> 18 then
      raise exception 'All 18 canonical bilingual event announcements must be prepared before starting.';
    end if;
    update public.game_board
    set game_state = 'ACTIVE',
        game_started_at = operation_timestamp,
        timer_started_at = operation_timestamp,
        elapsed_seconds = 0,
        city_stability = '70%',
        infection_index = '35%',
        power_grid = '60%',
        network_integrity = '65%',
        public_trust = '45%',
        radiation_index = '20%',
        current_event_code = null,
        operation_status_en = 'OPERATION ACTIVE',
        operation_status_zh = '行動進行中',
        updated_at = operation_timestamp
    where id = true;
    update public.events
    set scheduled_at = operation_timestamp + make_interval(mins => release_minute),
        published_at = null,
        released_at = null,
        manual_release = false,
        release_reason = null,
        released_by = null,
        paused = false
    where release_minute is not null;
    update public.events
    set scheduled_at = operation_timestamp + interval '76 minutes',
        published_at = null,
        released_at = null,
        manual_release = false,
        release_reason = null,
        released_by = null,
        paused = false
    where event_code = 'E18';
    update public.scheduled_status_changes
    set applied_at = null
    where applied_at is not null;
    update public.game_timeline_actions
    set completed_at = null, completed_by = null
    where completed_at is not null or completed_by is not null;
    return query select 'ACTIVE'::text, 0;
  elsif p_action in ('pause', 'stop') then
    if p_action = 'pause'
      and (current_board.game_state <> 'ACTIVE' or current_board.timer_started_at is null) then
      raise exception 'Game is not active.';
    end if;
    if p_action = 'stop'
      and current_board.game_state not in ('ACTIVE', 'PAUSED') then
      raise exception 'Game cannot be stopped from its current state.';
    end if;
    next_elapsed := least(
      public.game_duration_seconds(),
      current_board.elapsed_seconds
        + case
            when current_board.timer_started_at is not null
              then greatest(0, floor(extract(epoch from (operation_timestamp - current_board.timer_started_at)))::integer)
            else 0
          end
    );
    update public.game_board
    set game_state = case
          when next_elapsed >= public.game_duration_seconds() then 'COMPLETED'
          when p_action = 'pause' then 'PAUSED'
          else 'STOPPED'
        end,
        timer_started_at = null,
        elapsed_seconds = next_elapsed,
        operation_status_en = case
          when next_elapsed >= public.game_duration_seconds() then 'COMPLETED'
          when p_action = 'pause' then 'OPERATION PAUSED'
          else 'OPERATION STOPPED — SAFE STOP'
        end,
        operation_status_zh = case
          when next_elapsed >= public.game_duration_seconds() then '已完成'
          when p_action = 'pause' then '行動已暫停'
          else '行動已停止 — 安全停止'
        end,
        updated_at = operation_timestamp
    where id = true;
    return query select
      case when next_elapsed >= public.game_duration_seconds() then 'COMPLETED' else upper(p_action) end,
      next_elapsed;
  elsif p_action = 'resume' then
    if current_board.game_state <> 'PAUSED' then
      raise exception 'Game is not paused.';
    end if;
    update public.game_board
    set game_state = 'ACTIVE',
        timer_started_at = operation_timestamp,
        operation_status_en = 'OPERATION ACTIVE',
        operation_status_zh = '行動進行中',
        updated_at = operation_timestamp
    where id = true;
    return query select 'ACTIVE'::text, current_board.elapsed_seconds;
  elsif p_action = 'reset' then
    update public.game_board
    set game_state = 'READY',
        game_started_at = null,
        timer_started_at = null,
        elapsed_seconds = 0,
        current_event_code = null,
        operation_status_en = 'NOT STARTED',
        operation_status_zh = '尚未開始',
        ending_title_en = null,
        ending_title_zh = null,
        ending_body_en = null,
        ending_body_zh = null,
        updated_at = operation_timestamp
    where id = true;
    update public.events
    set published_at = null,
        released_at = null,
        manual_release = false,
        release_reason = null,
        released_by = null,
        paused = false
    where event_code is not null;
    update public.scheduled_status_changes
    set applied_at = null
    where applied_at is not null;
    update public.game_timeline_actions
    set completed_at = null, completed_by = null
    where completed_at is not null or completed_by is not null;
    update public.guardian_controls
    set final_code_override = 0,
        shared_clues_enabled = false,
        preservation_complete = false,
        preservation_completed_at_seconds = null,
        round_one_a = null,
        round_one_b = null,
        round_one_c = null,
        runoff_complete = false,
        round_two_a = null,
        round_two_b = null,
        round_two_c = null,
        x2_summary_en = null,
        x2_summary_zh = null,
        x2_summary_published_at = null,
        updated_at = operation_timestamp
    where id = true;
    return query select 'READY'::text, 0;
  else
    raise exception 'Unknown game control action.';
  end if;
end;
$$;

revoke all on function public.guardian_control_game(text) from public, anon, authenticated;
grant execute on function public.guardian_control_game(text) to service_role;
