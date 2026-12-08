create table public.profile_password_history (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  password_hash text not null,
  created_at timestamptz not null default clock_timestamp()
);

create index profile_password_history_profile_created_at_idx
  on public.profile_password_history(profile_id, created_at desc);

alter table public.profile_password_history enable row level security;
revoke all on public.profile_password_history from public, anon, authenticated;
grant select, insert, delete on table public.profile_password_history to service_role;
