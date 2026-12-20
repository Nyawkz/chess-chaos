create or replace function public.find_random_match(p_speed text, p_time_control text)
returns table(game_id uuid, matched boolean) language plpgsql security definer set search_path to ''
as $function$
declare v_uid uuid:=auth.uid(); v_anonymous boolean:=coalesce((auth.jwt()->>'is_anonymous')::boolean,false); v_rating integer:=450; v_opponent uuid; v_opponent_anonymous boolean:=false; v_game uuid; v_initial integer; v_increment integer;
begin
 if v_uid is null then raise exception 'Authentication required'; end if;
 if exists (select 1 from public.cc_account_bans b where b.user_id=v_uid and b.revoked_at is null and (b.banned_until is null or b.banned_until>now())) then raise exception 'Account is banned'; end if;
 if p_speed not in ('bullet','blitz','rapid') then raise exception 'Invalid speed'; end if;
 if not ((p_speed='bullet' and p_time_control in ('1+0','1+1','2+0')) or (p_speed='blitz' and p_time_control in ('3+0','5+0','5+5')) or (p_speed='rapid' and p_time_control in ('10+0','10+10','15+0'))) then raise exception 'Invalid time control'; end if;
 if not v_anonymous then select case p_speed when 'bullet' then bullet when 'blitz' then blitz else rapid end into v_rating from public.player_ratings where user_id=v_uid; v_rating:=coalesce(v_rating,400); end if;
 delete from public.online_queue where user_id=v_uid;
 delete from public.online_queue q where exists (select 1 from public.cc_account_bans b where b.user_id=q.user_id and b.revoked_at is null and (b.banned_until is null or b.banned_until>now()));
 select q.user_id,q.is_anonymous into v_opponent,v_opponent_anonymous from public.online_queue q where q.status='waiting' and q.speed=p_speed and q.time_control=p_time_control and q.user_id<>v_uid and abs(q.rating-v_rating)<=150 and not exists (select 1 from public.cc_account_bans b where b.user_id=q.user_id and b.revoked_at is null and (b.banned_until is null or b.banned_until>now())) order by q.created_at for update skip locked limit 1;
 if v_opponent is null then insert into public.online_queue(user_id,speed,time_control,rating,is_anonymous,status) values(v_uid,p_speed,p_time_control,v_rating,v_anonymous,'waiting'); return query select null::uuid,false; return; end if;
 v_initial:=split_part(p_time_control,'+',1)::integer*60000; v_increment:=coalesce(nullif(split_part(p_time_control,'+',2),''),'0')::integer*1000; v_game:=gen_random_uuid();
 if random()<0.5 then insert into public.online_games(id,created_by,white_id,black_id,white_is_anonymous,black_is_anonymous,speed,time_control,initial_ms,increment_ms,rated,white_ms,black_ms,status) values(v_game,v_uid,v_uid,v_opponent,v_anonymous,v_opponent_anonymous,p_speed,p_time_control,v_initial,v_increment,true,v_initial,v_initial,'active');
 else insert into public.online_games(id,created_by,white_id,black_id,white_is_anonymous,black_is_anonymous,speed,time_control,initial_ms,increment_ms,rated,white_ms,black_ms,status) values(v_game,v_uid,v_opponent,v_uid,v_opponent_anonymous,v_anonymous,p_speed,p_time_control,v_initial,v_increment,true,v_initial,v_initial,'active'); end if;
 update public.online_queue set status='matched',game_id=v_game where user_id=v_opponent;
 insert into public.online_queue(user_id,speed,time_control,rating,is_anonymous,status,game_id) values(v_uid,p_speed,p_time_control,v_rating,v_anonymous,'matched',v_game);
 return query select v_game,true;
end $function$;

create or replace function public.create_custom_online_game(p_speed text,p_time_control text,p_rated boolean,p_is_public boolean,p_password_digest text,p_map_data jsonb,p_board_name text,p_board_width integer,p_board_height integer,p_special_rules jsonb)
returns uuid language plpgsql security definer set search_path to ''
as $function$
declare v_uid uuid:=auth.uid(); v_anonymous boolean:=coalesce((auth.jwt()->>'is_anonymous')::boolean,false); v_initial integer; v_increment integer; v_game uuid:=gen_random_uuid(); v_digest text:=nullif(p_password_digest,'');
begin
 if v_uid is null then raise exception 'Authentication required'; end if;
 if exists (select 1 from public.cc_account_bans b where b.user_id=v_uid and b.revoked_at is null and (b.banned_until is null or b.banned_until>now())) then raise exception 'Account is banned'; end if;
 if p_rated and v_anonymous then raise exception 'Registration required for rated games'; end if;
 if p_speed not in ('bullet','blitz','rapid') then raise exception 'Invalid speed'; end if;
 if not ((p_speed='bullet' and p_time_control in ('1+0','1+1','2+0')) or (p_speed='blitz' and p_time_control in ('3+0','5+0','5+5')) or (p_speed='rapid' and p_time_control in ('10+0','10+10','15+0'))) then raise exception 'Invalid time control'; end if;
 if p_map_data is null or octet_length(p_map_data::text)>100000 then raise exception 'Invalid board data'; end if;
 if p_board_width not between 4 and 20 or p_board_height not between 4 and 20 then raise exception 'Invalid board size'; end if;
 v_initial:=split_part(p_time_control,'+',1)::integer*60000; v_increment:=coalesce(nullif(split_part(p_time_control,'+',2),''),'0')::integer*1000;
 if v_initial<60000 or v_initial>900000 or v_increment>10000 then raise exception 'Invalid time control'; end if;
 insert into public.online_games(id,created_by,white_id,white_is_anonymous,speed,time_control,initial_ms,increment_ms,rated,is_custom,is_public,has_password,map_data,board_name,board_width,board_height,special_rules,white_ms,black_ms,status) values(v_game,v_uid,v_uid,v_anonymous,p_speed,p_time_control,v_initial,v_increment,coalesce(p_rated,false),true,coalesce(p_is_public,true),v_digest is not null,p_map_data,left(coalesce(p_board_name,'Custom board'),48),p_board_width,p_board_height,coalesce(p_special_rules,'{}'::jsonb),v_initial,v_initial,'waiting');
 if v_digest is not null then insert into public.online_game_passwords(game_id,password_digest) values(v_game,v_digest); end if;
 return v_game;
end $function$;

create or replace function public.join_custom_online_game(p_game_id uuid,p_password_digest text default '')
returns uuid language plpgsql security definer set search_path to ''
as $function$
declare v_uid uuid:=auth.uid(); v_anonymous boolean:=coalesce((auth.jwt()->>'is_anonymous')::boolean,false); v_game public.online_games%rowtype; v_expected text;
begin
 if v_uid is null then raise exception 'Authentication required'; end if;
 if exists (select 1 from public.cc_account_bans b where b.user_id=v_uid and b.revoked_at is null and (b.banned_until is null or b.banned_until>now())) then raise exception 'Account is banned'; end if;
 select * into v_game from public.online_games where id=p_game_id and status='waiting' and is_custom=true for update;
 if not found then raise exception 'Game is no longer available'; end if;
 if v_game.white_id=v_uid then raise exception 'Cannot join your own game'; end if;
 if v_game.rated and v_anonymous then raise exception 'Registration required for rated games'; end if;
 select password_digest into v_expected from public.online_game_passwords where game_id=p_game_id;
 if v_expected is not null and v_expected<>coalesce(p_password_digest,'') then raise exception 'Incorrect password'; end if;
 update public.online_games set black_id=v_uid,black_is_anonymous=v_anonymous,status='active',turn_started_at=now(),updated_at=now() where id=p_game_id;
 return p_game_id;
end $function$;

revoke all on function public.find_random_match(text,text) from public,anon;
revoke all on function public.create_custom_online_game(text,text,boolean,boolean,text,jsonb,text,integer,integer,jsonb) from public,anon;
revoke all on function public.join_custom_online_game(uuid,text) from public,anon;
grant execute on function public.find_random_match(text,text) to authenticated;
grant execute on function public.create_custom_online_game(text,text,boolean,boolean,text,jsonb,text,integer,integer,jsonb) to authenticated; 
grant execute on function public.join_custom_online_game(uuid,text) to authenticated;