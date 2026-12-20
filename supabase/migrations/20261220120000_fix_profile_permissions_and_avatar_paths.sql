-- Restore the table-level privileges required by PostgREST.
-- Row Level Security continues to limit writes to the authenticated user's own row.
grant select on table public.profiles to anon, authenticated;
grant insert, update on table public.profiles to authenticated;

-- Avatars are stored as owner-scoped Storage object paths, not as arbitrary URLs.
alter table public.profiles
  drop constraint if exists profiles_avatar_valid;

alter table public.profiles
  add constraint profiles_avatar_valid check (
    avatar is null
    or avatar = any (array[
      'knight','king','queen','rook','bishop','pawn',
      'fox','owl','wolf','dragon','cat','robot'
    ]::text[])
    or avatar ~ ('^' || id::text || '/avatar-[0-9a-f-]{36}\.webp$')
  );

-- Match the profile editor's supported nickname characters.
alter table public.profiles
  drop constraint if exists profiles_username_format;

alter table public.profiles
  add constraint profiles_username_format
  check (username ~ '^[A-Za-z0-9_ ]+$');
