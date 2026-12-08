do $$
declare
  function_oid oid;
  function_definition text;
begin
  for function_oid in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosrc ilike '%contrata%'
  loop
    function_definition := pg_get_functiondef(function_oid);
    function_definition := replace(function_definition, 'subcontrata', 'empresa');
    function_definition := replace(function_definition, 'contrata', 'empresa');
    execute function_definition;
  end loop;
end;
$$;

update public.ticket_updates
set body = replace(body, 'Nota de la subcontrata:', 'Nota de la empresa:')
where body like '%Nota de la subcontrata:%';
