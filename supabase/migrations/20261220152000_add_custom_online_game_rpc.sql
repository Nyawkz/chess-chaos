create or replace function public.create_custom_online_game(p_speed text,p_time_control text,p_rated boolean,p_is_public boolean,p_password_digest text,p_map_data jsonb,p_board_name text,p_board_width integer,p_board_height integer,p_special_rules jsonb)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_anonymous boolean:=coalesce((auth.jwt()->>'is_anonymous')::boolean,false); v_initial integer; v_increment integer; v_game uuid:=gen_random_uuid();
begin
 if v_uid is null then raise exception 'Authentication required'; end if;
 if p_rated and v_anonymous then raise exception 'Registration required for rated games'; end if;
 if p_speed not in ('bullet','blitz','rapid') then raise exception 'Invalid speed'; end if;
 if p_map_data is null or octet_length(p_map_data::text)>100000 then raise exception 'Invalid board data'; end if;
 if p_board_width not between 4 and 20 or p_board_height not between 4 and 20 then raise exception 'Invalid board size'; end if;
 v_initial:=split_part(p_time_control,'+',1)::integer*60000; v_increment:=coalesce(nullif(split_part(p_time_control,'+',2),''),'0')::integer*1000;
 if v_initial<60000 or v_initial>900000 or v_increment>5000 then raise exception 'Invalid time control'; end if;
 insert into public.online_games(id,created_by,white_id,speed,time_control,initial_ms,increment_ms,rated,is_custom,is_public,password_digest,map_data,board_name,board_width,board_height,special_rules,white_ms,black_ms,status)
 values(v_game,v_uid,v_uid,p_speed,p_time_control,v_initial,v_increment,coalesce(p_rated,false),true,coalesce(p_is_public,true),nullif(p_password_digest,''),p_map_data,left(coalesce(p_board_name,'Custom board'),48),p_board_width,p_board_height,coalesce(p_special_rules,'{}'::jsonb),v_initial,v_initial,'waiting');
 return v_game;
end $$;
create or replace function public.join_custom_online_game(p_game_id uuid,p_password_digest text default '')
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_anonymous boolean:=coalesce((auth.jwt()->>'is_anonymous')::boolean,false); v_game public.online_games%rowtype;
begin
 if v_uid is null then raise exception 'Authentication required'; end if;
 select * into v_game from public.online_games where id=p_game_id and status='waiting' and is_custom=true for update;
 if not found then raise exception 'Game is no longer available'; end if;
 if v_game.white_id=v_uid then raise exception 'Cannot join your own game'; end if;
 if v_game.password_digest is not null and v_game.password_digest<>coalesce(p_password_digest,'') then raise exception 'Incorrect password'; end if;
 update public.online_games set black_id=v_uid,black_is_anonymous=v_anonymous,status='active',turn_started_at=now(),updated_at=now() where id=p_game_id;
 return p_game_id;
end $$;
grant execute on function public.create_custom_online_game(text,text,boolean,boolean,text,jsonb,text,integer,integer,jsonb) to authenticated;
grant execute on function public.join_custom_online_game(uuid,text) to authenticated;