alter table public.c31_release_status
  add column if not exists g3_redaction_approved boolean not null default false;

create or replace function public.approve_c31_redaction(p_guardian_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  started_at timestamptz;
  approved_at timestamptz := clock_timestamp();
begin
  select game_started_at into started_at
  from public.game_board
  where id = true;

  if started_at is null
    or public.current_game_elapsed_seconds() < 3120
    or public.current_game_elapsed_seconds() > 3720
    or not exists (
      select 1
      from public.x2_decisions
      where game_started_at = started_at
        and choice = 'DEFECT'
        and status = 'SUBMITTED'
    )
    or (
      select count(*)
      from public.x2_verification
      where game_started_at = started_at
    ) < 2 then
    raise exception 'C52 redaction approval is not currently eligible.';
  end if;

  update public.c31_release_status
  set g3_redaction_approved = true,
      verified_at = coalesce(verified_at, approved_at)
  where id = true
    and game_started_at = started_at;

  insert into public.private_workflow_audit (
    game_started_at, actor_id, action, details
  )
  values (
    started_at,
    p_guardian_id,
    'c31_redaction_approved',
    jsonb_build_object('payloadId', 'C52')
  );

  return approved_at;
end if;
$$;

revoke all on function public.approve_c31_redaction(uuid) from public, anon, authenticated;
grant execute on function public.approve_c31_redaction(uuid) to service_role;

create or replace function public.require_g3_c52_redaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'PUBLICLY RELEASED' and new.g3_redaction_approved is distinct from true then
    raise exception 'C52 publication requires G3 redaction approval.';
  end if;
  return new;
end;
$$;

drop trigger if exists require_g3_c52_redaction on public.c31_release_status;
create trigger require_g3_c52_redaction
before update of status on public.c31_release_status
for each row
when (new.status = 'PUBLICLY RELEASED')
execute function public.require_g3_c52_redaction();

create or replace function public.sanitize_c52_event_feed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.event_code = 'E16-UPDATE'
    or new.event_code = 'C31_PUBLIC_RELEASE'
    or new.event_code = 'C52' then
    new.event_code := 'C52';
    new.title_en := 'SANITIZED EXECUTIVE RECORD NOTICE';
    new.title_zh := '行政紀錄經核實披露';
    new.message_en := 'C52: A separate, redacted record has been approved for public review. Recipient, routing, credentials, identities and secret metadata are withheld.';
    new.message_zh := 'C52：一份經核准的獨立經修訂紀錄現可供公開審閱。收件人、路由、憑證、身份及秘密元資料均已保留不公開。';
  end;
  return new;
end;
$$;

drop trigger if exists sanitize_c52_event_feed on public.public_event_feed;
create trigger sanitize_c52_event_feed
before insert on public.public_event_feed
for each row
execute function public.sanitize_c52_event_feed();
