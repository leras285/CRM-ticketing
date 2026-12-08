alter table public.subcontractors
  add column if not exists legal_name text,
  add column if not exists tax_id text,
  add column if not exists contact_name text,
  add column if not exists phone text,
  add column if not exists email text;

update public.subcontractors
set legal_name = name
where legal_name is null;

alter table public.subcontractors
  alter column legal_name set not null;
