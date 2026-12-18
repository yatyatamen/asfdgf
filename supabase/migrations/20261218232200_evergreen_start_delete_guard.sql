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

revoke all on function public.evergreen_start_game() from public, anon, authenticated;
grant execute on function public.evergreen_start_game() to service_role;
