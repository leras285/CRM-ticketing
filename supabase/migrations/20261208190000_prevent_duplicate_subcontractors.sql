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

drop trigger if exists subcontractors_prevent_duplicate_name
on public.subcontractors;

create trigger subcontractors_prevent_duplicate_name
before insert or update of name on public.subcontractors
for each row execute function public.prevent_duplicate_subcontractor_name();
