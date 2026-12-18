grant usage on schema public to anon, authenticated, service_role;

grant select on table
  public.evergreen_game_state,
  public.evergreen_locations,
  public.evergreen_announcements
to anon, authenticated, service_role;

grant insert on table public.evergreen_announcements to service_role;
