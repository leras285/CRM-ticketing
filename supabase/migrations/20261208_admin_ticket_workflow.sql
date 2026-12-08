alter table public.tickets
  add column if not exists machine_brand text,
  add column if not exists machine_model text,
  add column if not exists machine_serial text,
  add column if not exists subcontractor_notes text;

drop function if exists public.record_ticket_update(
  uuid,
  public.ticket_status,
  text,
  integer,
  text,
  text,
  text,
  text,
  text,
  text,
  text
);

alter table public.ticket_updates
  add column if not exists labor_minutes integer check (labor_minutes >= 0),
  add column if not exists work_performed text,
  add column if not exists parts_used text,
  add column if not exists outcome text,
  add column if not exists pending_reason text,
  add column if not exists signer_name text;

alter table public.ticket_updates
  drop column if exists diagnosis,
  drop column if exists follow_up;

alter table public.ticket_attachments
  add column if not exists ticket_update_id uuid
    references public.ticket_updates(id) on delete set null,
  add column if not exists kind text not null default 'photo'
    check (kind in ('photo', 'signature'));

create index if not exists tickets_created_at_idx
  on public.tickets(created_at desc);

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

  ticket_reference_value :=
    'SRV-' || to_char(now(), 'YYMMDD') || '-' ||
    upper(substr(replace(ticket_id_value::text, '-', ''), 1, 6));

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
    'Nota de la subcontrata: ' || trim(note_input),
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
    where id = technician_id_input and role = 'technician';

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

revoke all on function public.create_ticket(uuid, text, text, text, text, text, text, text, text, text, text, uuid) from public, anon;
revoke all on function public.update_ticket_details(uuid, uuid, text, text, text, text, text, text) from public, anon;
revoke all on function public.record_ticket_update(uuid, public.ticket_status, text, integer, text, text, text, text, text) from public, anon;
revoke all on function public.save_subcontractor_note(uuid, text) from public, anon;
revoke all on function public.assign_ticket_team(uuid, uuid, uuid) from public, anon;

grant execute on function public.create_ticket(uuid, text, text, text, text, text, text, text, text, text, text, uuid) to authenticated;
grant execute on function public.update_ticket_details(uuid, uuid, text, text, text, text, text, text) to authenticated;
grant execute on function public.record_ticket_update(uuid, public.ticket_status, text, integer, text, text, text, text, text) to authenticated;
grant execute on function public.save_subcontractor_note(uuid, text) to authenticated;
grant execute on function public.assign_ticket_team(uuid, uuid, uuid) to authenticated;
