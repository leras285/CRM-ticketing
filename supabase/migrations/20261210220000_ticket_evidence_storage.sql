insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'ticket-evidence',
  'ticket-evidence',
  false,
  10000000,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can view evidence for accessible tickets"
  on storage.objects;

create policy "Users can view evidence for accessible tickets"
on storage.objects for select to authenticated
using (
  bucket_id = 'ticket-evidence'
  and public.can_access_ticket(((storage.foldername(name))[1])::uuid)
);

drop policy if exists "Admins and technicians can upload ticket evidence"
  on storage.objects;

create policy "Admins and technicians can upload ticket evidence"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ticket-evidence'
  and public.current_app_role() in ('admin', 'technician')
  and public.can_access_ticket(((storage.foldername(name))[1])::uuid)
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

drop policy if exists "Uploaders can remove their own evidence"
  on storage.objects;

create policy "Uploaders can remove their own evidence"
on storage.objects for delete to authenticated
using (
  bucket_id = 'ticket-evidence'
  and owner_id = (select auth.uid())::text
);
