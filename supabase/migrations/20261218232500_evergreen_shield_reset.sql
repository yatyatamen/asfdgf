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
      star_shield_active = false, updated_at = clock_timestamp()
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

revoke all on function public.evergreen_end_game(text) from public, anon, authenticated;
revoke all on function public.evergreen_expire_game() from public, anon, authenticated;
grant execute on function public.evergreen_end_game(text) to service_role;
grant execute on function public.evergreen_expire_game() to service_role;
