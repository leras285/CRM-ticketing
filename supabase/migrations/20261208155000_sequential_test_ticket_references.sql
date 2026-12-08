create table if not exists public.ticket_reference_counter (
  id integer primary key check (id = 1),
  last_number bigint not null default 0 check (last_number >= 0)
);

insert into public.ticket_reference_counter (id, last_number)
values (1, 0)
on conflict (id) do nothing;

alter table public.ticket_reference_counter enable row level security;

revoke all on table public.ticket_reference_counter
from public, anon, authenticated;

do $$
declare
  updated_rows integer;
begin
  if exists (
    select 1
    from public.tickets
    where reference = 'prueba-0002'
  ) then
    raise exception 'Ya existe un ticket con referencia prueba-0002.';
  end if;

  update public.tickets
  set reference = 'prueba-0002'
  where reference = 'SRV-261208-FEE3B6';

  get diagnostics updated_rows = row_count;
  if updated_rows <> 1 then
    raise exception 'No se encontró el ticket SRV-261208-FEE3B6 para renombrarlo.';
  end if;
end;
$$;

update public.ticket_reference_counter
set last_number = coalesce(
  (
    select max(
      substring(t.reference from '^prueba-([0-9]+)$')::bigint
    )
    from public.tickets t
    where t.reference ~ '^prueba-[0-9]+$'
  ),
  0
)
where id = 1;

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

revoke all on function public.create_ticket(
  uuid, text, text, text, text, text, text, text, text, text, text, uuid
) from public, anon;

grant execute on function public.create_ticket(
  uuid, text, text, text, text, text, text, text, text, text, text, uuid
) to authenticated;
