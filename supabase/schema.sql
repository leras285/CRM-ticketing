create type public.app_role as enum ('admin', 'subcontractor', 'technician');
create type public.ticket_status as enum (
  'open',
  'assigned',
  'in_progress',
  'pending',
  'completed'
);

create table public.subcontractors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  legal_name text not null,
  tax_id text,
  contact_name text,
  phone text,
  email text,
  created_at timestamptz not null default now()
);

create or replace function public.prevent_duplicate_subcontractor_name()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  normalized_name text := lower(btrim(regexp_replace(new.name, '\s+', ' ', 'g')));
  current_id uuid;
begin
  if tg_op = 'UPDATE' then
    if normalized_name = lower(btrim(regexp_replace(old.name, '\s+', ' ', 'g'))) then
      return new;
    end if;
    current_id := old.id;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(normalized_name, 0));

  if exists (
    select 1
    from public.subcontractors s
    where lower(btrim(regexp_replace(s.name, '\s+', ' ', 'g'))) = normalized_name
      and s.id is distinct from current_id
  ) then
    raise exception 'Ya existe una empresa con ese nombre comercial.'
      using errcode = '23505',
            constraint = 'subcontractors_name_normalized_key';
  end if;

  return new;
end;
$$;

create trigger subcontractors_prevent_duplicate_name
before insert or update of name on public.subcontractors
for each row execute function public.prevent_duplicate_subcontractor_name();

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  phone text,
  email text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  full_name text not null,
  role public.app_role not null,
  subcontractor_id uuid references public.subcontractors(id),
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (
    username = lower(username)
    and username ~ '^[a-z0-9][a-z0-9._-]{2,63}$'
  ),
  constraint profile_subcontractor_role check (
    (role = 'subcontractor' and subcontractor_id is not null)
    or (role <> 'subcontractor')
  )
);

create table public.technicians (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  subcontractor_id uuid not null references public.subcontractors(id) on delete cascade,
  profile_id uuid unique references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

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

create trigger profiles_prevent_duplicate_full_name
before insert or update of full_name, role, subcontractor_id, is_active
on public.profiles
for each row execute function public.prevent_duplicate_profile_full_name();

create table public.profile_password_history (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  password_hash text not null,
  password_type text not null default 'user_selected'
    check (password_type in ('legacy', 'user_selected')),
  created_at timestamptz not null default clock_timestamp()
);

create index profile_password_history_profile_created_at_idx
  on public.profile_password_history(profile_id, created_at desc);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  title text not null,
  description text not null default '',
  address text not null default '',
  machine_brand text,
  machine_model text,
  machine_serial text,
  subcontractor_notes text,
  customer_id uuid not null references public.customers(id),
  subcontractor_id uuid references public.subcontractors(id),
  technician_id uuid references public.profiles(id),
  status public.ticket_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ticket_reference_counter (
  id integer primary key check (id = 1),
  last_number bigint not null default 0 check (last_number >= 0)
);

insert into public.ticket_reference_counter (id, last_number)
values (1, 0);

alter table public.ticket_reference_counter enable row level security;

revoke all on table public.ticket_reference_counter
from public, anon, authenticated;

create table public.ticket_updates (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  body text,
  previous_status public.ticket_status,
  new_status public.ticket_status not null,
  labor_minutes integer check (labor_minutes >= 0),
  work_performed text,
  parts_used text,
  outcome text,
  pending_reason text,
  signer_name text,
  created_at timestamptz not null default now(),
  constraint ticket_update_has_content check (
    body is not null or previous_status is distinct from new_status
  )
);

create table public.ticket_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  ticket_update_id uuid references public.ticket_updates(id) on delete set null,
  author_id uuid not null references public.profiles(id),
  storage_path text not null unique,
  file_name text not null,
  kind text not null default 'photo' check (kind in ('photo', 'signature')),
  created_at timestamptz not null default now()
);

create index tickets_updated_at_idx on public.tickets(updated_at desc);
create index tickets_technician_id_idx on public.tickets(technician_id);
create index tickets_subcontractor_id_idx on public.tickets(subcontractor_id);
create index ticket_updates_ticket_created_idx
  on public.ticket_updates(ticket_id, created_at desc);
create index ticket_attachments_ticket_created_idx
  on public.ticket_attachments(ticket_id, created_at desc);
create index tickets_created_at_idx on public.tickets(created_at desc);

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

create or replace function public.get_ticket_update_authors(ticket_ids_input uuid[])
returns table (ticket_update_id uuid, author_name text)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, p.full_name
  from public.ticket_updates u
  join public.profiles p on p.id = u.author_id
  join public.tickets t on t.id = u.ticket_id
  where u.ticket_id = any(ticket_ids_input)
    and public.can_access_ticket(u.ticket_id)
    and (
      public.current_app_role() <> 'technician'
      or t.status <> 'completed'
    )
$$;

alter table public.subcontractors enable row level security;
alter table public.customers enable row level security;
alter table public.profiles enable row level security;
alter table public.technicians enable row level security;
alter table public.profile_password_history enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_updates enable row level security;
alter table public.ticket_attachments enable row level security;

grant usage on schema public to authenticated;
grant select on
  public.profiles,
  public.technicians,
  public.subcontractors,
  public.customers,
  public.tickets,
  public.ticket_updates,
  public.ticket_attachments
to authenticated;
grant insert on public.subcontractors, public.customers to authenticated;
grant insert on public.ticket_attachments to authenticated;
grant select, insert, update on public.profiles to service_role;
grant select, insert, update on public.technicians to service_role;
grant select, delete on public.subcontractors to service_role;
revoke all on public.profile_password_history from public, anon, authenticated;
grant select, insert, delete on public.profile_password_history to service_role;

create policy "Profiles are visible to their team"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or public.current_app_role() = 'admin'
  or (
    public.current_app_role() = 'subcontractor'
    and subcontractor_id = public.current_subcontractor_id()
  )
);

create policy "Technicians are visible to their subcontractor"
on public.technicians for select to authenticated
using (
  public.current_app_role() = 'admin'
  or (
    public.current_app_role() = 'subcontractor'
    and subcontractor_id = public.current_subcontractor_id()
  )
);

create policy "Subcontractors are visible to their users"
on public.subcontractors for select to authenticated
using (
  public.current_app_role() = 'admin'
  or id = public.current_subcontractor_id()
);

create policy "Customers are visible with their tickets"
on public.customers for select to authenticated
using (
  public.current_app_role() = 'admin'
  or exists (
    select 1 from public.tickets t
    where t.customer_id = customers.id and public.can_access_ticket(t.id)
  )
);

create policy "Admins can create subcontractors"
on public.subcontractors for insert to authenticated
with check (public.current_app_role() = 'admin');

create policy "Admins can create customers"
on public.customers for insert to authenticated
with check (public.current_app_role() = 'admin');

create policy "Users can view their tickets"
on public.tickets for select to authenticated
using (
  public.can_access_ticket(id)
  and (
    public.current_app_role() <> 'technician'
    or status <> 'completed'
  )
);

create policy "Users can view ticket updates"
on public.ticket_updates for select to authenticated
using (
  public.can_access_ticket(ticket_id)
  and (
    public.current_app_role() <> 'technician'
    or exists (
      select 1 from public.tickets t
      where t.id = ticket_id and t.status <> 'completed'
    )
  )
);

create policy "Users can view ticket attachments"
on public.ticket_attachments for select to authenticated
using (public.can_access_ticket(ticket_id));

create policy "Admins and technicians can add ticket attachments"
on public.ticket_attachments for insert to authenticated
with check (
  author_id = (select auth.uid())
  and public.current_app_role() in ('admin', 'technician')
  and public.can_access_ticket(ticket_id)
  and storage_path like (
    ticket_id::text || '/' || (select auth.uid())::text || '/%'
  )
);

create or replace function public.create_ticket(
  customer_id_input uuid,
  new_customer_name_input text,
  new_customer_contact_input text,
  new_customer_phone_input text,
  new_customer_email_input text,
  title_input text,
  description_input text,
  address_input text,
  machine_brand_input text,
  machine_model_input text,
  machine_serial_input text,
  subcontractor_id_input uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  customer_id_value uuid;
  ticket_id_value uuid := gen_random_uuid();
  ticket_reference_value text;
  ticket_reference_number bigint;
begin
  if auth.uid() is null or public.current_app_role() is distinct from 'admin' then
    raise exception 'Solo un administrador puede crear tickets.';
  end if;

  if nullif(trim(title_input), '') is null
    or nullif(trim(description_input), '') is null
    or nullif(trim(address_input), '') is null then
    raise exception 'Completa el título, la avería y la dirección.';
  end if;

  if customer_id_input is null then
    if nullif(trim(new_customer_name_input), '') is null then
      raise exception 'Selecciona un cliente o escribe el nombre del nuevo cliente.';
    end if;

    insert into public.customers (name, contact_name, phone, email)
    values (
      trim(new_customer_name_input),
      nullif(trim(new_customer_contact_input), ''),
      nullif(trim(new_customer_phone_input), ''),
      nullif(trim(new_customer_email_input), '')
    )
    returning id into customer_id_value;
  else
    select id into customer_id_value
    from public.customers
    where id = customer_id_input;

    if not found then
      raise exception 'El cliente seleccionado no existe.';
    end if;
  end if;

  if subcontractor_id_input is not null and not exists (
    select 1 from public.subcontractors where id = subcontractor_id_input
  ) then
    raise exception 'La empresa seleccionada no existe.';
  end if;

  update public.ticket_reference_counter as counter
  set last_number = greatest(
    counter.last_number,
    coalesce(
      (
        select max(
          substring(t.reference from '^prueba-([0-9]+)$')::bigint
        )
        from public.tickets t
        where t.reference ~ '^prueba-[0-9]+$'
      ),
      0
    )
  ) + 1
  where counter.id = 1
  returning last_number into ticket_reference_number;

  if not found then
    raise exception 'No se pudo reservar un número de ticket.';
  end if;

  ticket_reference_value := 'prueba-' || lpad(
    ticket_reference_number::text,
    greatest(4, length(ticket_reference_number::text)),
    '0'
  );

  insert into public.tickets (
    id,
    reference,
    title,
    description,
    address,
    machine_brand,
    machine_model,
    machine_serial,
    customer_id,
    subcontractor_id,
    status
  )
  values (
    ticket_id_value,
    ticket_reference_value,
    trim(title_input),
    trim(description_input),
    trim(address_input),
    nullif(trim(machine_brand_input), ''),
    nullif(trim(machine_model_input), ''),
    nullif(trim(machine_serial_input), ''),
    customer_id_value,
    subcontractor_id_input,
    case
      when subcontractor_id_input is null then 'open'::public.ticket_status
      else 'assigned'::public.ticket_status
    end
  );

  return ticket_id_value;
end;
$$;

create or replace function public.update_ticket_details(
  ticket_id_input uuid,
  customer_id_input uuid,
  title_input text,
  description_input text,
  address_input text,
  machine_brand_input text,
  machine_model_input text,
  machine_serial_input text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ticket_status_value public.ticket_status;
begin
  if auth.uid() is null or public.current_app_role() is distinct from 'admin' then
    raise exception 'Solo un administrador puede editar tickets.';
  end if;

  if nullif(trim(title_input), '') is null
    or nullif(trim(description_input), '') is null
    or nullif(trim(address_input), '') is null then
    raise exception 'Completa el asunto, la avería y la dirección.';
  end if;

  if not exists (
    select 1 from public.customers where id = customer_id_input
  ) then
    raise exception 'El cliente seleccionado no existe.';
  end if;

  select status into ticket_status_value
  from public.tickets
  where id = ticket_id_input
  for update;

  if not found then
    raise exception 'El ticket no existe.';
  end if;

  update public.tickets
  set
    customer_id = customer_id_input,
    title = trim(title_input),
    description = trim(description_input),
    address = trim(address_input),
    machine_brand = nullif(trim(machine_brand_input), ''),
    machine_model = nullif(trim(machine_model_input), ''),
    machine_serial = nullif(trim(machine_serial_input), ''),
    updated_at = now()
  where id = ticket_id_input;

  insert into public.ticket_updates (
    ticket_id, author_id, body, previous_status, new_status
  )
  values (
    ticket_id_input,
    auth.uid(),
    'Datos iniciales del ticket corregidos por administración.',
    ticket_status_value,
    ticket_status_value
  );
end;
$$;

create or replace function public.record_ticket_update(
  ticket_id_input uuid,
  status_input public.ticket_status,
  note_input text,
  labor_minutes_input integer,
  work_performed_input text,
  parts_input text,
  outcome_input text,
  pending_reason_input text,
  signer_name_input text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  old_status public.ticket_status;
  update_id_value uuid := gen_random_uuid();
  summary_value text;
begin
  if auth.uid() is null or not public.can_access_ticket(ticket_id_input) then
    raise exception 'No tienes permiso para actualizar este ticket.';
  end if;

  if public.current_app_role() is null
    or public.current_app_role() not in ('admin', 'technician') then
    raise exception 'Tu rol no puede registrar actuaciones.';
  end if;

  if labor_minutes_input is not null and labor_minutes_input < 0 then
    raise exception 'El tiempo empleado no puede ser negativo.';
  end if;

  select status into old_status
  from public.tickets
  where id = ticket_id_input
  for update;

  if public.current_app_role() = 'technician' and old_status = 'completed' then
    raise exception 'Un técnico no puede modificar un ticket finalizado.';
  end if;

  summary_value := coalesce(
    nullif(trim(note_input), ''),
    nullif(trim(work_performed_input), ''),
    'Actuación registrada.'
  );

  update public.tickets
  set status = status_input, updated_at = now()
  where id = ticket_id_input;

  insert into public.ticket_updates (
    id,
    ticket_id,
    author_id,
    body,
    previous_status,
    new_status,
    labor_minutes,
    work_performed,
    parts_used,
    outcome,
    pending_reason,
    signer_name
  )
  values (
    update_id_value,
    ticket_id_input,
    auth.uid(),
    summary_value,
    old_status,
    status_input,
    labor_minutes_input,
    nullif(trim(work_performed_input), ''),
    nullif(trim(parts_input), ''),
    nullif(trim(outcome_input), ''),
    nullif(trim(pending_reason_input), ''),
    nullif(trim(signer_name_input), '')
  );

  return update_id_value;
end;
$$;

create or replace function public.save_subcontractor_note(
  ticket_id_input uuid,
  note_input text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ticket_status_value public.ticket_status;
begin
  if auth.uid() is null
    or public.current_app_role() is distinct from 'subcontractor'
    or not public.can_access_ticket(ticket_id_input) then
    raise exception 'No tienes permiso para añadir información a este ticket.';
  end if;

  if nullif(trim(note_input), '') is null then
    raise exception 'Escribe una nota antes de guardar.';
  end if;

  select status into ticket_status_value
  from public.tickets
  where id = ticket_id_input
  for update;

  update public.tickets
  set subcontractor_notes = trim(note_input), updated_at = now()
  where id = ticket_id_input;

  insert into public.ticket_updates (
    ticket_id, author_id, body, previous_status, new_status
  )
  values (
    ticket_id_input,
    auth.uid(),
    'Nota de la empresa: ' || trim(note_input),
    ticket_status_value,
    ticket_status_value
  );
end;
$$;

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
    where id = technician_id_input and role = 'technician' and is_active;

    if not found then
      raise exception 'El usuario seleccionado no es un técnico.';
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

create or replace function public.save_ticket_update(
  ticket_id_input uuid,
  status_input public.ticket_status,
  note_input text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  old_status public.ticket_status;
begin
  if auth.uid() is null or not public.can_access_ticket(ticket_id_input) then
    raise exception 'No tienes permiso para actualizar este ticket.';
  end if;

  if public.current_app_role() is null
    or public.current_app_role() not in ('admin', 'technician') then
    raise exception 'Tu rol no puede registrar actuaciones.';
  end if;

  select status into old_status
  from public.tickets
  where id = ticket_id_input
  for update;

  if public.current_app_role() = 'technician' and old_status = 'completed' then
    raise exception 'Un técnico no puede modificar un ticket finalizado.';
  end if;

  update public.tickets
  set status = status_input, updated_at = now()
  where id = ticket_id_input;

  insert into public.ticket_updates (
    ticket_id, author_id, body, previous_status, new_status
  )
  values (
    ticket_id_input,
    auth.uid(),
    nullif(trim(note_input), ''),
    old_status,
    status_input
  );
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
    where id = technician_id_input and role = 'technician' and is_active;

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

revoke all on function public.current_app_role() from public, anon;
revoke all on function public.current_subcontractor_id() from public, anon;
revoke all on function public.can_access_ticket(uuid) from public, anon;
revoke all on function public.get_ticket_update_authors(uuid[]) from public, anon;
revoke all on function public.create_ticket(uuid, text, text, text, text, text, text, text, text, text, text, uuid) from public, anon;
revoke all on function public.update_ticket_details(uuid, uuid, text, text, text, text, text, text) from public, anon;
revoke all on function public.record_ticket_update(uuid, public.ticket_status, text, integer, text, text, text, text, text) from public, anon;
revoke all on function public.save_subcontractor_note(uuid, text) from public, anon;
revoke all on function public.assign_ticket_team(uuid, uuid, uuid) from public, anon;
revoke all on function public.save_ticket_update(uuid, public.ticket_status, text) from public, anon;
revoke all on function public.assign_ticket_technician(uuid, uuid) from public, anon;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.current_subcontractor_id() to authenticated;
grant execute on function public.can_access_ticket(uuid) to authenticated;
grant execute on function public.get_ticket_update_authors(uuid[]) to authenticated;
grant execute on function public.create_ticket(uuid, text, text, text, text, text, text, text, text, text, text, uuid) to authenticated;
grant execute on function public.update_ticket_details(uuid, uuid, text, text, text, text, text, text) to authenticated;
grant execute on function public.record_ticket_update(uuid, public.ticket_status, text, integer, text, text, text, text, text) to authenticated;
grant execute on function public.save_subcontractor_note(uuid, text) to authenticated;
grant execute on function public.assign_ticket_team(uuid, uuid, uuid) to authenticated;
grant execute on function public.save_ticket_update(uuid, public.ticket_status, text) to authenticated;
grant execute on function public.assign_ticket_technician(uuid, uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ticket-evidence', 'ticket-evidence', false, 10000000, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Users can view evidence for accessible tickets"
on storage.objects for select to authenticated
using (
  bucket_id = 'ticket-evidence'
  and public.can_access_ticket(((storage.foldername(name))[1])::uuid)
);

create policy "Admins and technicians can upload ticket evidence"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ticket-evidence'
  and public.current_app_role() in ('admin', 'technician')
  and public.can_access_ticket(((storage.foldername(name))[1])::uuid)
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

create policy "Uploaders can remove their own evidence"
on storage.objects for delete to authenticated
using (
  bucket_id = 'ticket-evidence'
  and owner_id = (select auth.uid())::text
);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ticket_updates'
  ) then
    alter publication supabase_realtime add table public.ticket_updates;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ticket_attachments'
  ) then
    alter publication supabase_realtime add table public.ticket_attachments;
  end if;
end
$$;
