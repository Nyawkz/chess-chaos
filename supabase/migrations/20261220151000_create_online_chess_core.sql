create table if not exists public.online_queue (
  user_id uuid primary key references auth.users(id) on delete cascade,
  speed text not null check (speed in ('bullet','blitz','rapid')),
  time_control text not null,
  rating integer not null default 200,
  is_anonymous boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting','matched')),
  game_id uuid,
  created_at timestamptz not null default now()
);
create table if not exists public.online_games (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  white_id uuid references auth.users(id) on delete set null,
  black_id uuid references auth.users(id) on delete set null,
  speed text not null check (speed in ('bullet','blitz','rapid')),
  time_control text not null,
  initial_ms integer not null,
  increment_ms integer not null default 0,
  rated boolean not null default false,
  is_custom boolean not null default false,
  is_public boolean not null default true,
  password_digest text,
  map_data jsonb,
  board_name text not null default 'Классическая',
  board_width integer not null default 8,
  board_height integer not null default 8,
  special_rules jsonb not null default '{}'::jsonb,
  initial_fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  moves jsonb not null default '[]'::jsonb,
  white_ms integer not null,
  black_ms integer not null,
  turn_started_at timestamptz not null default now(),
  status text not null default 'waiting' check (status in ('waiting','active','finished','cancelled')),
  winner text check (winner in ('white','black','draw')),
  result_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table public.online_queue enable row level security;
alter table public.online_games enable row level security;
drop policy if exists "Players can read visible online games" on public.online_games;
create policy "Players can read visible online games" on public.online_games
  for select to anon, authenticated using (is_public = true or auth.uid() = white_id or auth.uid() = black_id);
grant select on public.online_games to anon, authenticated;
revoke all on public.online_queue from anon, authenticated;
grant select on public.online_queue to authenticated;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='online_games') then
    alter publication supabase_realtime add table public.online_games;
  end if;
end $$;
create table if not exists public.online_chat (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.online_games(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.online_chat enable row level security;
drop policy if exists "Registered players can read public game chat" on public.online_chat;
create policy "Registered players can read public game chat" on public.online_chat for select to authenticated
using ((select coalesce((auth.jwt()->>'is_anonymous')::boolean,false))=false
  and exists(select 1 from public.online_games g where g.id=game_id and (g.is_public or g.white_id=auth.uid() or g.black_id=auth.uid())));
drop policy if exists "Registered players can send public game chat" on public.online_chat;
create policy "Registered players can send public game chat" on public.online_chat for insert to authenticated
with check (user_id=auth.uid() and (select coalesce((auth.jwt()->>'is_anonymous')::boolean,false))=false
  and exists(select 1 from public.online_games g where g.id=game_id and (g.is_public or g.white_id=auth.uid() or g.black_id=auth.uid())));
grant select,insert on public.online_chat to authenticated;
create or replace function public.find_random_match(p_speed text,p_time_control text)
returns table(game_id uuid,matched boolean) language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_anonymous boolean:=coalesce((auth.jwt()->>'is_anonymous')::boolean,false); v_rating integer:=450; v_opponent uuid; v_opponent_anonymous boolean:=false; v_game uuid; v_initial integer; v_increment integer;
begin
 if v_uid is null then raise exception 'Authentication required'; end if;
 if p_speed not in ('bullet','blitz','rapid') then raise exception 'Invalid speed'; end if;
 if not ((p_speed='bullet' and p_time_control in ('1+0','1+1','2+0')) or (p_speed='blitz' and p_time_control in ('3+0','5+0','5+5')) or (p_speed='rapid' and p_time_control in ('10+0','10+1','15+0'))) then raise exception 'Invalid time control'; end if;
 if not v_anonymous then select case p_speed when 'bullet' then bullet when 'blitz' then blitz else rapid end into v_rating from public.player_ratings where user_id=v_uid; v_rating:=coalesce(v_rating,400); end if;
 delete from public.online_queue where user_id=v_uid;
 select q.user_id,q.is_anonymous into v_opponent,v_opponent_anonymous from public.online_queue q where q.status='waiting' and q.speed=p_speed and q.time_control=p_time_control and q.user_id<>v_uid and abs(q.rating-v_rating)<=400 order by q.created_at for update skip locked limit 1;
 if v_opponent is null then insert into public.online_queue(user_id,speed,time_control,rating,is_anonymous,status) values(v_uid,p_speed,p_time_control,v_rating,v_anonymous,'waiting'); return query select null::uuid,false; return; end if;
 v_initial:=split_part(p_time_control,'+',1)::integer*60000; v_increment:=coalesce(nullif(split_part(p_time_control,'+',2),''),'0')::integer*1000; v_game:=gen_random_uuid();
 if random()<0.5 then
  insert into public.online_games(id,created_by,white_id,black_id,speed,time_control,initial_ms,increment_ms,white_ms,black_ms,status) values(v_game,v_uid,v_uid,v_opponent,p_speed,p_time_control,v_initial,v_increment,v_initial,v_initial,'active');
 else
  insert into public.online_games(id,created_by,white_id,black_id,speed,time_control,initial_ms,increment_ms,white_ms,black_ms,status) values(v_game,v_uid,v_opponent,v_uid,p_speed,p_time_control,v_initial,v_increment,v_initial,v_initial,'active');
 end if;
 update public.online_queue set status='matched',game_id=v_game where user_id=v_opponent;
 insert into public.online_queue(user_id,speed,time_control,rating,is_anonymous,status,game_id) values(v_uid,p_speed,p_time_control,v_rating,v_anonymous,'matched',v_game);
 return query select v_game,true;
end $$;
create or replace function public.get_my_queue_status() returns table(status text,game_id uuid)
language sql security definer set search_path='' as $$ select q.status,q.game_id from public.online_queue q where q.user_id=auth.uid(); $$;
create or replace function public.cancel_random_queue() returns void language sql security definer set search_path='' as $$ delete from public.online_queue where user_id=auth.uid() and status='waiting'; $$;
grant execute on function public.find_random_match(text,text) to authenticated;
grant execute on function public.get_my_queue_status() to authenticated;
grant execute on function public.cancel_random_queue() to authenticated;
create index if not exists online_games_active_created_idx on public.online_games(status,created_at desc) where status='active';
create index if not exists online_games_waiting_created_idx on public.online_games(status,created_at desc) where status='waiting';
create index if not exists online_chat_game_created_idx on public.online_chat(game_id,created_at);