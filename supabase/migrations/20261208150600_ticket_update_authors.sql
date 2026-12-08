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

revoke all on function public.get_ticket_update_authors(uuid[]) from public, anon;
grant execute on function public.get_ticket_update_authors(uuid[]) to authenticated;
