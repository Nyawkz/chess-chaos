create table if not exists public.cc_admin_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

insert into public.cc_admin_owners (user_id)
values ('b8a5b2e7-4fd2-4ce7-8e2a-0e67c4e82315')
on conflict (user_id) do nothing;

create table if not exists public.cc_player_titles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  title text not null check (title in ('GM', 'IM')),
  granted_by uuid not null references auth.users(id),
  granted_at timestamptz not null default now()
);

create table if not exists public.cc_account_bans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text not null default '',
  banned_until timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists public.cc_admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id),
  action text not null,
  target_user_id uuid references auth.users(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.cc_admin_owners enable row level security;
alter table public.cc_player_titles enable row level security;
alter table public.cc_account_bans enable row level security;
alter table public.cc_admin_audit_log enable row level security;

revoke all on public.cc_admin_owners, public.cc_player_titles, public.cc_account_bans, public.cc_admin_audit_log from public, anon, authenticated;
grant all on public.cc_admin_owners, public.cc_player_titles, public.cc_account_bans, public.cc_admin_audit_log to service_role;
grant usage, select on sequence public.cc_admin_audit_log_id_seq to service_role;
