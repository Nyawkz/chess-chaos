grant select on public.cc_player_titles to anon, authenticated;
create policy "Player titles are publicly readable"
on public.cc_player_titles
for select
to anon, authenticated
using (true);
