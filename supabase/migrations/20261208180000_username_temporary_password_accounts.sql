alter table public.profiles
  add column if not exists username text,
  add column if not exists must_change_password boolean not null default false;

with candidates as (
  select
    p.id,
    lower(
      trim(
        both '-_.' from regexp_replace(
          coalesce(nullif(split_part(u.email, '@', 1), ''), p.full_name),
          '[^A-Za-z0-9._-]+',
          '-',
          'g'
        )
      )
    ) as base
  from public.profiles p
  left join auth.users u on u.id = p.id
  where p.username is null
),
ranked as (
  select
    id,
    base,
    count(*) over (partition by base) as base_count
  from candidates
),
normalized as (
  select
    id,
    case
      when base ~ '^[a-z0-9][a-z0-9._-]{2,31}$' and base_count = 1 then base
      else 'u-' || replace(id::text, '-', '')
    end as username
  from ranked
)
update public.profiles p
set username = normalized.username
from normalized
where p.id = normalized.id;

alter table public.profiles
  alter column username set not null;

create unique index if not exists profiles_username_key
  on public.profiles(username);

alter table public.profiles
  drop constraint if exists profiles_username_format;
alter table public.profiles
  add constraint profiles_username_format
  check (
    username = lower(username)
    and username ~ '^[a-z0-9][a-z0-9._-]{2,63}$'
  );

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = (select auth.uid())
    and not must_change_password
$$;

create or replace function public.current_subcontractor_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select subcontractor_id
  from public.profiles
  where id = (select auth.uid())
    and not must_change_password
$$;

create or replace function public.can_access_ticket(target_ticket_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tickets t
    join public.profiles p on p.id = (select auth.uid())
    where t.id = target_ticket_id
      and not p.must_change_password
      and (
        p.role = 'admin'
        or (p.role = 'subcontractor' and p.subcontractor_id = t.subcontractor_id)
        or (p.role = 'technician' and t.technician_id = p.id)
      )
  )
$$;

grant select, insert, update on public.profiles to service_role;
