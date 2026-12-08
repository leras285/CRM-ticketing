# CRM de servicio técnico

Primera versión del CRM web adaptable para el seguimiento de reparaciones:

- Inicio de sesión con roles de administrador, subcontrata y técnico.
- La subcontrata asigna sus tickets a técnicos propios; cada técnico ve los tickets asignados.
- El administrador crea tickets desde el CRM y puede dar de alta al cliente durante el registro.
- El administrador ve un resumen del mes actual y los tickets agrupados por estado.
- El técnico y el administrador registran tiempo, trabajo, piezas, resultado, notas, fotos y firma, cambien o no el estado.
- Desde cada ticket se prepara un parte para el cliente con los datos y actuaciones ya registrados; se puede imprimir o guardar como PDF.
- El historial y las fotos privadas del ticket se actualizan en los navegadores conectados.
- Los estados iniciales son Abierto, Asignado, En curso, Pendiente y Finalizado.

## Desarrollo local

1. Crea un proyecto Supabase y ejecuta [`supabase/schema.sql`](./supabase/schema.sql) una sola vez desde el SQL Editor.
   Si ya configuraste el proyecto con una versión anterior de este CRM, ejecuta en su lugar [`supabase/migrations/20261208_admin_ticket_workflow.sql`](./supabase/migrations/20261208_admin_ticket_workflow.sql) para añadir los nuevos campos y funciones sin borrar datos.
   Si ya ejecutaste esa migración, ejecuta también [`supabase/migrations/20261208135000_subcontractor_note_label.sql`](./supabase/migrations/20261208135000_subcontractor_note_label.sql) para actualizar el nombre de las notas en el historial.
   Ejecuta además [`supabase/migrations/20261208140000_remove_unused_ticket_fields.sql`](./supabase/migrations/20261208140000_remove_unused_ticket_fields.sql) para eliminar de la base de datos los campos Diagnóstico y Siguiente paso. Esta migración borra sus valores guardados.
   Para habilitar la edición de los datos iniciales en instalaciones existentes, ejecuta [`supabase/migrations/20261208141000_edit_ticket_details.sql`](./supabase/migrations/20261208141000_edit_ticket_details.sql).
   Para mostrar quién registró cada actuación, ejecuta también [`supabase/migrations/20261208150600_ticket_update_authors.sql`](./supabase/migrations/20261208150600_ticket_update_authors.sql).
   Para unificar las referencias de prueba y numerar los nuevos tickets correlativamente, ejecuta también [`supabase/migrations/20261208155000_sequential_test_ticket_references.sql`](./supabase/migrations/20261208155000_sequential_test_ticket_references.sql). Cambia `SRV-261208-FEE3B6` a `prueba-0002`; los tickets nuevos continuarán desde el siguiente número disponible.
2. Crea el usuario administrador en **Authentication → Users**. Copia su UUID y crea el perfil:

   ```sql
   insert into public.profiles (id, full_name, role)
   values ('UUID_DEL_USUARIO', 'Administrador', 'admin');
   ```

3. Copia `.env.example` a `.env.local` y completa `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` con los valores del panel **Connect** de Supabase. No uses ni compartas la clave `secret` o `service_role`.
4. Instala y ejecuta:

   ```bash
   npm install
   npm run dev
   ```

5. Abre `http://localhost:3000`. Crea las cuentas de los demás usuarios en Supabase Auth y añade sus filas a `profiles` con el rol correspondiente. La subcontrata y sus técnicos deben tener su `subcontractor_id`.

Los tickets, clientes y subcontratas iniciales se crean directamente en Supabase hasta que se definan los campos definitivos y se implemente su pantalla de administración. No se ofrece registro público.

## Comprobaciones

```bash
npm run lint
npm run typecheck
npm run build
```
