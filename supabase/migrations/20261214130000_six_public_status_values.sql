alter table public.game_status_history
  drop constraint if exists game_status_history_status_key_check,
  add constraint game_status_history_status_key_check
    check (
      status_key in (
        'city_stability',
        'infection_index',
        'power_grid',
        'network_integrity',
        'public_trust',
        'radiation_index'
      )
    );

create or replace function public.guardian_update_status(
  p_statuses jsonb,
  p_operation_status_en text,
  p_operation_status_zh text,
  p_reason text,
  p_guardian_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_board public.game_board%rowtype;
  status_change record;
  old_value text;
  next_value text;
begin
  if p_statuses is null
    or jsonb_typeof(p_statuses) is distinct from 'object'
    or jsonb_object_length(p_statuses) <> 6
    or exists (
      select 1
      from jsonb_object_keys(p_statuses) as keys(status_key)
      where keys.status_key not in (
        'city_stability',
        'infection_index',
        'power_grid',
        'network_integrity',
        'public_trust',
        'radiation_index'
      )
    )
    or p_guardian_id is null
    or p_reason is null
    or char_length(btrim(p_reason)) not between 1 and 300
    or p_operation_status_en is null
    or char_length(btrim(p_operation_status_en)) not between 1 and 100
    or p_operation_status_zh is null
    or char_length(btrim(p_operation_status_zh)) not between 1 and 100 then
    raise exception 'Six status values, bilingual operation status, and a reason are required.';
  end if;

  for status_change in select key, value from jsonb_each(p_statuses)
  loop
    if status_change.value <> 'null'::jsonb
      and jsonb_typeof(status_change.value) <> 'string' then
      raise exception 'Status values must be text or null.';
    end if;
    next_value := case
      when status_change.value = 'null'::jsonb then null
      else btrim(status_change.value #>> '{}')
    end;
    if next_value is not null and char_length(next_value) > 40 then
      raise exception 'Status values must be 40 characters or fewer.';
    end if;
  end loop;

  select * into current_board
  from public.game_board
  where id = true
  for update;
  if not found then
    raise exception 'Game board is not initialized.';
  end if;

  for status_change in select key, value from jsonb_each(p_statuses)
  loop
    next_value := case
      when status_change.value = 'null'::jsonb then null
      else btrim(status_change.value #>> '{}')
    end;
    old_value := case status_change.key
      when 'city_stability' then current_board.city_stability
      when 'infection_index' then current_board.infection_index
      when 'power_grid' then current_board.power_grid
      when 'network_integrity' then current_board.network_integrity
      when 'public_trust' then current_board.public_trust
      when 'radiation_index' then current_board.radiation_index
    end;
    if old_value is distinct from next_value then
      insert into public.game_status_history (
        status_key, previous_value, new_value, reason, source, changed_by
      )
      values (
        status_change.key, old_value, next_value, btrim(p_reason), 'MANUAL', p_guardian_id
      );
    end if;
  end loop;

  update public.game_board
  set city_stability = p_statuses->>'city_stability',
      infection_index = p_statuses->>'infection_index',
      power_grid = p_statuses->>'power_grid',
      network_integrity = p_statuses->>'network_integrity',
      public_trust = p_statuses->>'public_trust',
      radiation_index = p_statuses->>'radiation_index',
      operation_status_en = btrim(p_operation_status_en),
      operation_status_zh = btrim(p_operation_status_zh),
      updated_at = clock_timestamp()
  where id = true;
end;
$$;

revoke all on function public.guardian_update_status(jsonb, text, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.guardian_update_status(jsonb, text, text, text, uuid)
  to service_role;
