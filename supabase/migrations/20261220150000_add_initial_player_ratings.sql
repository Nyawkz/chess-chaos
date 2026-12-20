alter table public.profiles
  add column if not exists skill_level text not null default 'beginner'
  check (skill_level in ('beginner','player','pro'));

create table if not exists public.player_ratings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  bullet integer not null default 200 check (bullet >= 0),
  blitz integer not null default 200 check (blitz >= 0),
  rapid integer not null default 200 check (rapid >= 0),
  bullet_games integer not null default 0,
  blitz_games integer not null default 0,
  rapid_games integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.player_ratings enable row level security;
drop policy if exists "Ratings are publicly readable" on public.player_ratings;
create policy "Ratings are publicly readable" on public.player_ratings
  for select to anon, authenticated using (true);
revoke all on public.player_ratings from anon, authenticated;
grant select on public.player_ratings to anon, authenticated;

create or replace function public.initialize_player_ratings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare initial_rating integer;
begin
  initial_rating := case new.skill_level when 'pro' then 1000 when 'player' then 500 else 200 end;
  insert into public.player_ratings(user_id, bullet, blitz, rapid)
  values (new.id, initial_rating, initial_rating, initial_rating)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists initialize_player_ratings_after_profile_insert on public.profiles;
create trigger initialize_player_ratings_after_profile_insert
  after insert on public.profiles
  for each row execute function public.initialize_player_ratings();

insert into public.player_ratings(user_id)
select id from public.profiles
on conflict (user_id) do nothing;
