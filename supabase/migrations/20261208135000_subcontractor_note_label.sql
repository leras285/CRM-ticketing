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
