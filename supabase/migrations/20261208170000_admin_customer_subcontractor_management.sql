grant insert on public.subcontractors, public.customers to authenticated;

drop policy if exists "Admins can create subcontractors"
on public.subcontractors;
create policy "Admins can create subcontractors"
on public.subcontractors for insert to authenticated
with check (public.current_app_role() = 'admin');

drop policy if exists "Admins can create customers"
on public.customers;
create policy "Admins can create customers"
on public.customers for insert to authenticated
with check (public.current_app_role() = 'admin');
