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
  drop column if exists diagnosis,
  drop column if exists follow_up;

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

revoke all on function public.record_ticket_update(
  uuid,
  public.ticket_status,
  text,
  integer,
  text,
  text,
  text,
  text,
  text
) from public, anon;

grant execute on function public.record_ticket_update(
  uuid,
  public.ticket_status,
  text,
  integer,
  text,
  text,
  text,
  text,
  text
) to authenticated;
