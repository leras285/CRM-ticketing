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

revoke all on function public.update_ticket_details(
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  text,
  text
) from public, anon;

grant execute on function public.update_ticket_details(
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  text,
  text
) to authenticated;
