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
 select q.user_id,q.is_anonymous into v_opponent,v_opponent_anonymous from public.online_queue q where q.status='waiting' and q.speed=p_speed and q.time_control=p_time_control and q.user_id<>v_uid and abs(q.rating-v_rating)<=150 order by q.created_at for update skip locked limit 1;
 if v_opponent is null then insert into public.online_queue(user_id,speed,time_control,rating,is_anonymous,status) values(v_uid,p_speed,p_time_control,v_rating,v_anonymous,'waiting'); return query select null::uuid,false; return; end if;
 v_initial:=split_part(p_time_control,'+',1)::integer*60000; v_increment:=coalesce(nullif(split_part(p_time_control,'+',2),''),'0')::integer*1000; v_game:=gen_random_uuid();
 if random()<0.5 then
  insert into public.online_games(id,created_by,white_id,black_id,white_is_anonymous,black_is_anonymous,speed,time_control,initial_ms,increment_ms,rated,white_ms,black_ms,status) values(v_game,v_uid,v_uid,v_opponent,v_anonymous,v_opponent_anonymous,p_speed,p_time_control,v_initial,v_increment,true,v_initial,v_initial,'active');
 else
  insert into public.online_games(id,created_by,white_id,black_id,white_is_anonymous,black_is_anonymous,speed,time_control,initial_ms,increment_ms,rated,white_ms,black_ms,status) values(v_game,v_uid,v_opponent,v_uid,v_opponent_anonymous,v_anonymous,p_speed,p_time_control,v_initial,v_increment,true,v_initial,v_initial,'active');
 end if;
 update public.online_queue set status='matched',game_id=v_game where user_id=v_opponent;
 insert into public.online_queue(user_id,speed,time_control,rating,is_anonymous,status,game_id) values(v_uid,p_speed,p_time_control,v_rating,v_anonymous,'matched',v_game);
 return query select v_game,true;
end $$;
revoke select on public.online_games from anon,authenticated;
grant select (id,created_by,white_id,black_id,white_is_anonymous,black_is_anonymous,speed,time_control,initial_ms,increment_ms,rated,is_custom,is_public,map_data,board_name,board_width,board_height,special_rules,initial_fen,fen,moves,white_ms,black_ms,turn_started_at,status,winner,result_reason,created_at,updated_at,finished_at) on public.online_games to anon,authenticated;
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='online_chat') then alter publication supabase_realtime add table public.online_chat; end if;
end $$;