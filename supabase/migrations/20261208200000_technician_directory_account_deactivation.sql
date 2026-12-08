alter table public.profiles
  add column if not exists is_active boolean not null default true;

create table if not exists public.technicians (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  subcontractor_id uuid not null references public.subcontractors(id),
  profile_id uuid unique references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.technicians
  drop constraint if exists technicians_subcontractor_id_fkey;
alter table public.technicians
  add constraint technicians_subcontractor_id_fkey
  foreign key (subcontractor_id)
  references public.subcontractors(id)
  on delete cascade;

insert into public.technicians (full_name, subcontractor_id, profile_id)
select p.full_name, p.subcontractor_id, p.id
from public.profiles p
where p.role = 'technician'
  and p.subcontractor_id is not null
  and not exists (
    select 1
    from public.technicians t
    where t.profile_id = p.id
  );

do $$
begin
  if exists (
    select 1
    from public.profiles
    group by lower(btrim(regexp_replace(full_name, '\s+', ' ', 'g')))
    having count(*) > 1
  ) then
    raise exception
      'Hay cuentas con nombres completos duplicados. Corrígelos antes de aplicar esta migración.';
  end if;

  if exists (
    select 1
    from public.technicians
    group by lower(btrim(regexp_replace(full_name, '\s+', ' ', 'g')))
    having count(*) > 1
  ) or exists (
    select 1
    from public.technicians t
    join public.profiles p
      on lower(btrim(regexp_replace(p.full_name, '\s+', ' ', 'g'))) =
         lower(btrim(regexp_replace(t.full_name, '\s+', ' ', 'g')))
     and p.id is distinct from t.profile_id
  ) then
    raise exception
      'Hay nombres duplicados entre cuentas y técnicos. Corrígelos antes de aplicar esta migración.';
  end if;
end;
$$;

create or replace function public.prevent_duplicate_technician_name()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  normalized_name text := lower(btrim(regexp_replace(new.full_name, '\s+', ' ', 'g')));
begin
  perform pg_advisory_xact_lock(hashtextextended(normalized_name, 0));

  if exists (
    select 1
    from public.technicians t
    where lower(btrim(regexp_replace(t.full_name, '\s+', ' ', 'g'))) = normalized_name
      and t.id is distinct from new.id
  ) or exists (
    select 1
    from public.profiles p
    where lower(btrim(regexp_replace(p.full_name, '\s+', ' ', 'g'))) = normalized_name
      and p.id is distinct from new.profile_id
  ) then
    raise exception 'Ya existe un usuario o técnico registrado con ese nombre.'
      using errcode = '23505',
            constraint = 'technicians_full_name_normalized_key';
  end if;

  return new;
end;
$$;

create or replace function public.assign_ticket_technician(
  ticket_id_input uuid,
  technician_id_input uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ticket_subcontractor_id uuid;
  technician_subcontractor_id uuid;
  actor_role public.app_role;
  previous_status public.ticket_status;
begin
  actor_role := public.current_app_role();
  if auth.uid() is null or actor_role is null
    or actor_role not in ('admin', 'subcontractor') then
    raise exception 'Tu rol no puede asignar técnicos.';
  end if;

  select subcontractor_id, status
    into ticket_subcontractor_id, previous_status
  from public.tickets
  where id = ticket_id_input
  for update;

  if not found then
    raise exception 'El ticket no existe.';
  end if;

  if actor_role = 'subcontractor'
    and ticket_subcontractor_id is distinct from public.current_subcontractor_id() then
    raise exception 'No tienes permiso para modificar este ticket.';
  end if;

  if technician_id_input is not null then
    select subcontractor_id into technician_subcontractor_id
    from public.profiles
    where id = technician_id_input
      and role = 'technician'
      and is_active;

    if not found then
      raise exception 'El usuario seleccionado no es un técnico activo.';
    end if;

    if ticket_subcontractor_id is not null
      and technician_subcontractor_id is distinct from ticket_subcontractor_id then
      raise exception 'El técnico debe pertenecer a la empresa del ticket.';
    end if;

    if actor_role = 'subcontractor'
      and technician_subcontractor_id <> public.current_subcontractor_id() then
      raise exception 'Solo puedes asignar técnicos de tu empresa.';
    end if;
  end if;

  update public.tickets
  set technician_id = technician_id_input,
      subcontractor_id = coalesce(ticket_subcontractor_id, technician_subcontractor_id),
      updated_at = now()
  where id = ticket_id_input;

  insert into public.ticket_updates (
    ticket_id, author_id, body, previous_status, new_status
  )
  values (
    ticket_id_input,
    auth.uid(),
    case
      when technician_id_input is null then 'Se retiró la asignación del técnico.'
      else 'Se asignó un técnico al ticket.'
    end,
    previous_status,
    previous_status
  );
end;
$$;

drop trigger if exists technicians_prevent_duplicate_name
on public.technicians;
create trigger technicians_prevent_duplicate_name
before insert or update of full_name, subcontractor_id on public.technicians
for each row execute function public.prevent_duplicate_technician_name();

create or replace function public.prevent_duplicate_profile_full_name()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  normalized_name text := lower(btrim(regexp_replace(new.full_name, '\s+', ' ', 'g')));
begin
  if not new.is_active then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(normalized_name, 0));

  if exists (
    select 1
    from public.profiles p
    where lower(btrim(regexp_replace(p.full_name, '\s+', ' ', 'g'))) = normalized_name
      and p.id is distinct from new.id
  ) then
    raise exception 'Ya existe una cuenta con ese nombre completo, independientemente del perfil.'
      using errcode = '23505',
            constraint = 'profiles_full_name_normalized_key';
  end if;

  if new.role = 'technician' then
    if not exists (
      select 1
      from public.technicians t
      where lower(btrim(regexp_replace(t.full_name, '\s+', ' ', 'g'))) = normalized_name
        and t.subcontractor_id = new.subcontractor_id
        and t.profile_id is null
    ) then
      raise exception 'Selecciona un técnico disponible de la lista.'
        using errcode = '23505',
              constraint = 'profiles_technician_record_required';
    end if;
  elsif exists (
    select 1
    from public.technicians t
    where lower(btrim(regexp_replace(t.full_name, '\s+', ' ', 'g'))) = normalized_name
  ) then
    raise exception 'Ya existe un técnico registrado con ese nombre completo.'
      using errcode = '23505',
            constraint = 'profiles_full_name_normalized_key';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_prevent_duplicate_full_name
on public.profiles;
create trigger profiles_prevent_duplicate_full_name
before insert or update of full_name, role, subcontractor_id, is_active
on public.profiles
for each row execute function public.prevent_duplicate_profile_full_name();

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
    and is_active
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
    and is_active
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
      and p.is_active
      and (
        p.role = 'admin'
        or (p.role = 'subcontractor' and p.subcontractor_id = t.subcontractor_id)
        or (p.role = 'technician' and t.technician_id = p.id)
      )
  )
$$;

alter table public.technicians enable row level security;
grant select on public.technicians to authenticated;
grant select, insert, update on public.technicians to service_role;

drop policy if exists "Technicians are visible to their subcontractor"
on public.technicians;
create policy "Technicians are visible to their subcontractor"
on public.technicians for select to authenticated
using (
  public.current_app_role() = 'admin'
  or (
    public.current_app_role() = 'subcontractor'
    and subcontractor_id = public.current_subcontractor_id()
  )
);

create or replace function public.assign_ticket_team(
  ticket_id_input uuid,
  subcontractor_id_input uuid,
  technician_id_input uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_role public.app_role := public.current_app_role();
  actor_subcontractor_id uuid := public.current_subcontractor_id();
  ticket_subcontractor_id uuid;
  technician_subcontractor_id uuid;
  previous_status public.ticket_status;
  next_status public.ticket_status;
begin
  if auth.uid() is null or actor_role is null
    or actor_role not in ('admin', 'subcontractor') then
    raise exception 'Tu rol no puede asignar la empresa o el técnico.';
  end if;

  select subcontractor_id, status
  into ticket_subcontractor_id, previous_status
  from public.tickets
  where id = ticket_id_input
  for update;

  if not found then
    raise exception 'El ticket no existe.';
  end if;

  if actor_role = 'subcontractor'
    and ticket_subcontractor_id is distinct from actor_subcontractor_id then
    raise exception 'No tienes permiso para modificar este ticket.';
  end if;

  if actor_role = 'subcontractor'
    and subcontractor_id_input is distinct from actor_subcontractor_id then
    raise exception 'Solo puedes asignar técnicos de tu empresa.';
  end if;

  if subcontractor_id_input is not null and not exists (
    select 1 from public.subcontractors where id = subcontractor_id_input
  ) then
    raise exception 'La empresa seleccionada no existe.';
  end if;

  if technician_id_input is not null then
    select subcontractor_id into technician_subcontractor_id
    from public.profiles
    where id = technician_id_input
      and role = 'technician'
      and is_active;

    if not found then
      raise exception 'El usuario seleccionado no es un técnico activo.';
    end if;

    if technician_subcontractor_id is distinct from subcontractor_id_input then
      raise exception 'El técnico debe pertenecer a la empresa seleccionada.';
    end if;
  end if;

  next_status := case
    when previous_status = 'open'
      and (subcontractor_id_input is not null or technician_id_input is not null)
      then 'assigned'::public.ticket_status
    when previous_status = 'assigned'
      and subcontractor_id_input is null
      and technician_id_input is null
      then 'open'::public.ticket_status
    else previous_status
  end;

  update public.tickets
  set subcontractor_id = subcontractor_id_input,
      technician_id = technician_id_input,
      status = next_status,
      updated_at = now()
  where id = ticket_id_input;

  insert into public.ticket_updates (
    ticket_id, author_id, body, previous_status, new_status
  )
  values (
    ticket_id_input,
    auth.uid(),
    'Se actualizó la empresa o el técnico asignado.',
    previous_status,
    next_status
  );
end;
$$;

revoke all on function public.assign_ticket_technician(uuid, uuid) from public, anon;
revoke all on function public.assign_ticket_team(uuid, uuid, uuid) from public, anon;
grant execute on function public.assign_ticket_technician(uuid, uuid) to authenticated;
grant execute on function public.assign_ticket_team(uuid, uuid, uuid) to authenticated;
