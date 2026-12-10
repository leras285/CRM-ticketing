# CRM de servicio técnico

Primera versión del CRM web adaptable para el seguimiento de reparaciones:

- Inicio de sesión con perfiles de administrador, empresa colaboradora y técnico.
- Cada empresa colaboradora asigna sus tickets a técnicos de su equipo; cada técnico ve los tickets que tiene asignados.
- El administrador crea tickets desde el CRM y puede dar de alta al cliente durante el registro.
- El administrador ve un resumen del mes actual y los tickets agrupados por estado.
- El administrador puede eliminar empresas sin usuarios ni tickets asociados desde su listado; la aplicación pide confirmación y conserva las empresas vinculadas a datos.
- El administrador registra técnicos agrupados por empresa; cada empresa puede gestionar los técnicos de su propio equipo.
- Administradores y empresas pueden dar de baja las cuentas permitidas para su perfil. Se bloquea el acceso sin borrar los tickets ni el historial.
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
   Para habilitar el alta de clientes y empresas desde la administración en instalaciones existentes, ejecuta también [`supabase/migrations/20261208170000_admin_customer_subcontractor_management.sql`](./supabase/migrations/20261208170000_admin_customer_subcontractor_management.sql).
   Para habilitar las cuentas por nombre de usuario y el cambio obligatorio de contraseña temporal, ejecuta también [`supabase/migrations/20261208180000_username_temporary_password_accounts.sql`](./supabase/migrations/20261208180000_username_temporary_password_accounts.sql).
   Para guardar la razón social, CIF y datos de contacto de las empresas existentes, ejecuta también [`supabase/migrations/20261208183000_subcontractor_company_details.sql`](./supabase/migrations/20261208183000_subcontractor_company_details.sql).
   Para impedir registrar empresas con nombres comerciales duplicados, ejecuta también [`supabase/migrations/20261208190000_prevent_duplicate_subcontractors.sql`](./supabase/migrations/20261208190000_prevent_duplicate_subcontractors.sql).
   Para permitir que el administrador elimine empresas no vinculadas a usuarios ni tickets, ejecuta también [`supabase/migrations/20261208191000_allow_subcontractor_deletion.sql`](./supabase/migrations/20261208191000_allow_subcontractor_deletion.sql).
   Si ya ejecutaste esa migración y el borrado sigue mostrando un error de permisos, ejecuta también [`supabase/migrations/20261208192000_allow_subcontractor_delete_returning.sql`](./supabase/migrations/20261208192000_allow_subcontractor_delete_returning.sql).
   Para habilitar el reseteo de contraseñas temporales y evitar reutilizar las tres últimas contraseñas elegidas por el usuario (las temporales no cuentan), ejecuta también [`supabase/migrations/20261208193000_password_history_and_resets.sql`](./supabase/migrations/20261208193000_password_history_and_resets.sql) y después [`supabase/migrations/20261208194000_password_history_user_selected_only.sql`](./supabase/migrations/20261208194000_password_history_user_selected_only.sql). Los registros del historial anteriores a esta última migración se excluyen porque no se puede distinguir retroactivamente si eran contraseñas temporales o elegidas por la persona.
   Para registrar técnicos disponibles, crear cuentas desde la lista y dar de baja usuarios sin eliminar su historial, ejecuta después [`supabase/migrations/20261208200000_technician_directory_account_deactivation.sql`](./supabase/migrations/20261208200000_technician_directory_account_deactivation.sql). Si detecta nombres completos repetidos ya existentes, corrígelos antes y vuelve a ejecutar la migración.
   Para actualizar las etiquetas visibles y el historial de notas al término «empresa», ejecuta también [`supabase/migrations/20261208201500_company_terminology.sql`](./supabase/migrations/20261208201500_company_terminology.sql).
   Para guardar fotos y firmas de las actuaciones, ejecuta también [`supabase/migrations/20261210220000_ticket_evidence_storage.sql`](./supabase/migrations/20261210220000_ticket_evidence_storage.sql).
2. Crea el usuario administrador en **Authentication → Users**. Copia su UUID y crea el perfil:

   ```sql
   insert into public.profiles (id, username, full_name, role)
   values ('UUID_DEL_USUARIO', 'administrador', 'Administrador', 'admin');
   ```

3. Copia `.env.example` a `.env.local` y completa `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` con los valores del panel **Connect** de Supabase. Configura también `SUPABASE_SECRET_KEY` con una clave secreta del servidor de Supabase para crear cuentas y validar los nombres de usuario. Mantén esta clave privada: no la pongas en variables `NEXT_PUBLIC_*` ni la compartas.
4. Instala y ejecuta:

   ```bash
   npm install
   npm run dev
   ```

5. Abre `http://localhost:3000`. Registra primero a los técnicos disponibles en **Administración → Técnicos**; las cuentas de técnico se crean eligiendo uno de esos registros. Cada empresa también puede registrar técnicos y crear sus cuentas desde **Técnicos**. Los nombres de usuario sugeridos se pueden modificar y no pueden repetirse entre perfiles. Las credenciales temporales se muestran una sola vez; el usuario debe cambiarlas al iniciar sesión por primera vez. El administrador puede resetear o dar de baja cuentas de empresas y técnicos, y cada empresa puede hacerlo con los técnicos de su equipo. La regla de no reutilización se aplica a las tres últimas contraseñas elegidas por el usuario; las temporales no cuentan.

Configura la longitud mínima de contraseña de Supabase Auth para que admita las claves temporales de seis dígitos. La aplicación exige una contraseña definitiva de al menos 10 caracteres. Los nombres de usuario admiten letras sin acentos, números, puntos, guiones y guiones bajos; los espacios se convierten en guiones. No se ofrece registro público.

## Comprobaciones

```bash
npm run lint
npm run typecheck
npm run build
```
