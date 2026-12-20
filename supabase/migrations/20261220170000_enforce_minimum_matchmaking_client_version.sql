create table public.cc_app_config (
  singleton boolean primary key default true check (singleton),
  minimum_client_version text not null,
  updated_at timestamptz not null default now()
);

insert into public.cc_app_config(singleton, minimum_client_version)
values (true, '0.1.10')
on conflict (singleton) do update
set minimum_client_version = excluded.minimum_client_version,
    updated_at = now();

alter table public.cc_app_config enable row level security;
revoke all on table public.cc_app_config from public, anon, authenticated;

drop function public.find_random_match(text, text);

create function public.find_random_match_v2(
  p_speed text,
  p_time_control text,
  p_client_version text
)
returns table(game_id uuid, matched boolean)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_anonymous boolean := coalesce((auth.jwt()->>'is_anonymous')::boolean, false);
  v_rating integer := 450;
  v_opponent uuid;
  v_opponent_anonymous boolean := false;
  v_game uuid;
  v_initial integer;
  v_increment integer;
  v_minimum_version text;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;

  select config.minimum_client_version into v_minimum_version
  from public.cc_app_config config
  where config.singleton = true;

  if v_minimum_version is null
     or p_client_version is null
     or p_client_version !~ '^[0-9]+(\.[0-9]+){2}
    raise exception using
      errcode = 'P0001',
      message = 'UPDATE_REQUIRED',
      detail = 'Update Chess Chaos to the current version before matchmaking.';
  end if;

  if exists (
    select 1 from public.cc_account_bans b
    where b.user_id = v_uid
      and b.revoked_at is null
      and (b.banned_until is null or b.banned_until > now())
  ) then
    raise exception 'Account is banned';
  end if;

  if p_speed not in ('bullet', 'blitz', 'rapid') then raise exception 'Invalid speed'; end if;
  if not (
    (p_speed = 'bullet' and p_time_control in ('1+0', '1+1', '2+0'))
    or (p_speed = 'blitz' and p_time_control in ('3+0', '5+0', '5+5'))
    or (p_speed = 'rapid' and p_time_control in ('10+0', '10+10', '15+0'))
  ) then
    raise exception 'Invalid time control';
  end if;

  if not v_anonymous then
    select case p_speed when 'bullet' then bullet when 'blitz' then blitz else rapid end
    into v_rating
    from public.player_ratings
    where user_id = v_uid;
    v_rating := coalesce(v_rating, 400);
  end if;

  delete from public.online_queue where user_id = v_uid;
  delete from public.online_queue q
  where exists (
    select 1 from public.cc_account_bans b
    where b.user_id = q.user_id
      and b.revoked_at is null
      and (b.banned_until is null or b.banned_until > now())
  );

  select q.user_id, q.is_anonymous
  into v_opponent, v_opponent_anonymous
  from public.online_queue q
  where q.status = 'waiting'
    and q.speed = p_speed
    and q.time_control = p_time_control
    and q.user_id <> v_uid
    and abs(q.rating - v_rating) <= 150
    and not exists (
      select 1 from public.cc_account_bans b
      where b.user_id = q.user_id
        and b.revoked_at is null
        and (b.banned_until is null or b.banned_until > now())
    )
  order by q.created_at
  for update skip locked
  limit 1;

  if v_opponent is null then
    insert into public.online_queue(user_id, speed, time_control, rating, is_anonymous, status)
    values (v_uid, p_speed, p_time_control, v_rating, v_anonymous, 'waiting');
    return query select null::uuid, false;
    return;
  end if;

  v_initial := split_part(p_time_control, '+', 1)::integer * 60000;
  v_increment := coalesce(nullif(split_part(p_time_control, '+', 2), ''), '0')::integer * 1000;
  v_game := gen_random_uuid();

  if random() < 0.5 then
    insert into public.online_games(
      id, created_by, white_id, black_id, white_is_anonymous, black_is_anonymous,
      speed, time_control, initial_ms, increment_ms, rated, white_ms, black_ms, status
    )
    values (
      v_game, v_uid, v_uid, v_opponent, v_anonymous, v_opponent_anonymous,
      p_speed, p_time_control, v_initial, v_increment, true, v_initial, v_initial, 'active'
    );
  else
    insert into public.online_games(
      id, created_by, white_id, black_id, white_is_anonymous, black_is_anonymous,
      speed, time_control, initial_ms, increment_ms, rated, white_ms, black_ms, status
    )
    values (
      v_game, v_uid, v_opponent, v_uid, v_opponent_anonymous, v_anonymous,
      p_speed, p_time_control, v_initial, v_increment, true, v_initial, v_initial, 'active'
    );
  end if;

  update public.online_queue
  set status = 'matched', game_id = v_game
  where user_id = v_opponent;

  insert into public.online_queue(user_id, speed, time_control, rating, is_anonymous, status, game_id)
  values (v_uid, p_speed, p_time_control, v_rating, v_anonymous, 'matched', v_game);

  return query select v_game, true;
end
$function$;

revoke all on function public.find_random_match_v2(text, text, text) from public, anon;
grant execute on function public.find_random_match_v2(text, text, text) to authenticated;

create function public.find_random_match(p_speed text, p_time_control text)
returns table(game_id uuid, matched boolean)
language plpgsql
security invoker
set search_path to ''
as $function$
begin
  raise exception using
    errcode = 'P0001',
    message = 'UPDATE_REQUIRED',
    detail = 'This client is outdated. Update Chess Chaos before matchmaking.';
end
$function$;

revoke all on function public.find_random_match(text, text) from public, anon;
grant execute on function public.find_random_match(text, text) to authenticated;
notify pgrst, 'reload schema';

     or string_to_array(p_client_version, '.')::integer[] < string_to_array(v_minimum_version, '.')::integer[] then
    raise exception using
      errcode = 'P0001',
      message = 'UPDATE_REQUIRED',
      detail = 'Update Chess Chaos to the current version before matchmaking.';
  end if;

  if exists (
    select 1 from public.cc_account_bans b
    where b.user_id = v_uid
      and b.revoked_at is null
      and (b.banned_until is null or b.banned_until > now())
  ) then
    raise exception 'Account is banned';
  end if;

  if p_speed not in ('bullet', 'blitz', 'rapid') then raise exception 'Invalid speed'; end if;
  if not (
    (p_speed = 'bullet' and p_time_control in ('1+0', '1+1', '2+0'))
    or (p_speed = 'blitz' and p_time_control in ('3+0', '5+0', '5+5'))
    or (p_speed = 'rapid' and p_time_control in ('10+0', '10+10', '15+0'))
  ) then
    raise exception 'Invalid time control';
  end if;

  if not v_anonymous then
    select case p_speed when 'bullet' then bullet when 'blitz' then blitz else rapid end
    into v_rating
    from public.player_ratings
    where user_id = v_uid;
    v_rating := coalesce(v_rating, 400);
  end if;

  delete from public.online_queue where user_id = v_uid;
  delete from public.online_queue q
  where exists (
    select 1 from public.cc_account_bans b
    where b.user_id = q.user_id
      and b.revoked_at is null
      and (b.banned_until is null or b.banned_until > now())
  );

  select q.user_id, q.is_anonymous
  into v_opponent, v_opponent_anonymous
  from public.online_queue q
  where q.status = 'waiting'
    and q.speed = p_speed
    and q.time_control = p_time_control
    and q.user_id <> v_uid
    and abs(q.rating - v_rating) <= 150
    and not exists (
      select 1 from public.cc_account_bans b
      where b.user_id = q.user_id
        and b.revoked_at is null
        and (b.banned_until is null or b.banned_until > now())
    )
  order by q.created_at
  for update skip locked
  limit 1;

  if v_opponent is null then
    insert into public.online_queue(user_id, speed, time_control, rating, is_anonymous, status)
    values (v_uid, p_speed, p_time_control, v_rating, v_anonymous, 'waiting');
    return query select null::uuid, false;
    return;
  end if;

  v_initial := split_part(p_time_control, '+', 1)::integer * 60000;
  v_increment := coalesce(nullif(split_part(p_time_control, '+', 2), ''), '0')::integer * 1000;
  v_game := gen_random_uuid();

  if random() < 0.5 then
    insert into public.online_games(
      id, created_by, white_id, black_id, white_is_anonymous, black_is_anonymous,
      speed, time_control, initial_ms, increment_ms, rated, white_ms, black_ms, status
    )
    values (
      v_game, v_uid, v_uid, v_opponent, v_anonymous, v_opponent_anonymous,
      p_speed, p_time_control, v_initial, v_increment, true, v_initial, v_initial, 'active'
    );
  else
    insert into public.online_games(
      id, created_by, white_id, black_id, white_is_anonymous, black_is_anonymous,
      speed, time_control, initial_ms, increment_ms, rated, white_ms, black_ms, status
    )
    values (
      v_game, v_uid, v_opponent, v_uid, v_opponent_anonymous, v_anonymous,
      p_speed, p_time_control, v_initial, v_increment, true, v_initial, v_initial, 'active'
    );
  end if;

  update public.online_queue
  set status = 'matched', game_id = v_game
  where user_id = v_opponent;

  insert into public.online_queue(user_id, speed, time_control, rating, is_anonymous, status, game_id)
  values (v_uid, p_speed, p_time_control, v_rating, v_anonymous, 'matched', v_game);

  return query select v_game, true;
end
$function$;

revoke all on function public.find_random_match(text, text, text) from public, anon;
grant execute on function public.find_random_match(text, text, text) to authenticated;
