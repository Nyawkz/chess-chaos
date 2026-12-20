create or replace function public.get_my_queue_status()
returns table(status text,game_id uuid)
language plpgsql
security definer
set search_path=''
as $$
begin
  delete from public.online_queue
  where user_id=auth.uid() and status='waiting' and created_at<now()-interval '90 seconds';
  return query select q.status,q.game_id from public.online_queue q where q.user_id=auth.uid();
end;
$$;
revoke all on function public.get_my_queue_status() from public,anon;
grant execute on function public.get_my_queue_status() to authenticated;