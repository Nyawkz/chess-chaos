create or replace function public.get_my_queue_status()
returns table(status text, game_id uuid)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  delete from public.online_queue as oq
  where oq.user_id = (select auth.uid())
    and oq.status = 'waiting'
    and oq.created_at < now() - interval '90 seconds';

  return query
  select oq.status, oq.game_id
  from public.online_queue as oq
  where oq.user_id = (select auth.uid());
end;
$function$;
