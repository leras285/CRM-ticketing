import {
  CreateAccountForm,
  DeactivateAccountButton,
  ResetAccountPasswordButton,
} from "@/components/admin-record-forms";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const roleLabels: Record<string, string> = {
  admin: "Administrador",
  subcontractor: "Empresa colaboradora",
  technician: "Técnico",
};

export default async function UsersPage() {
  const supabase = await createClient();
  const canManageAccounts = isSupabaseAdminConfigured();
  const [profilesResult, subcontractorsResult, techniciansResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, username, full_name, role, subcontractor_id, is_active")
        .order("full_name"),
      supabase.from("subcontractors").select("id, name").order("name"),
      supabase
        .from("technicians")
        .select("id, full_name, subcontractor_id")
        .is("profile_id", null)
        .order("full_name"),
    ]);
  if (profilesResult.error) throw new Error(profilesResult.error.message);
  if (subcontractorsResult.error)
    throw new Error(subcontractorsResult.error.message);
  if (techniciansResult.error) throw new Error(techniciansResult.error.message);

  const profiles = profilesResult.data ?? [];
  const subcontractors = subcontractorsResult.data ?? [];
  const subcontractorNameById = new Map(
    subcontractors.map((company) => [company.id, company.name]),
  );

  return (
    <section className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">ADMINISTRACIÓN</p>
          <h1>Usuarios</h1>
          <p className="muted">
            Crea cuentas y entrega credenciales temporales que deberán cambiarse
            en el primer acceso.
          </p>
        </div>
      </div>
      <div className="admin-record-layout">
        <section className="admin-panel" aria-labelledby="create-user">
          <h2 id="create-user">Crear cuenta</h2>
          {canManageAccounts ? (
            <CreateAccountForm
              isAdmin
              subcontractors={subcontractors}
              technicians={techniciansResult.data ?? []}
            />
          ) : (
            <p className="admin-setup-notice" role="status">
              Para crear y gestionar cuentas, configura{" "}
              <code>SUPABASE_SECRET_KEY</code> como variable privada del
              servidor y reinicia la aplicación.
            </p>
          )}
        </section>
        <section className="admin-panel" aria-labelledby="user-list">
          <div className="admin-panel-heading">
            <h2 id="user-list">Cuentas registradas</h2>
            <span className="admin-count">{profiles.length}</span>
          </div>
          {profiles.length ? (
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Usuario</th>
                    <th>Nombre</th>
                    <th>Perfil</th>
                    <th>Empresa asociada</th>
                    <th>Gestión de cuenta</th>
                  </tr>
                </thead>
                <tbody>
                  {profiles.map((profile) => (
                    <tr key={profile.id}>
                      <td>{profile.username}</td>
                      <td>{profile.full_name}</td>
                      <td>{roleLabels[profile.role] ?? profile.role}</td>
                      <td>
                        {profile.subcontractor_id
                          ? subcontractorNameById.get(
                              profile.subcontractor_id,
                            ) ?? "Empresa no disponible"
                          : "—"}
                      </td>
                      <td>
                        {!profile.is_active ? (
                          <span className="account-disabled-label">
                            Cuenta dada de baja
                          </span>
                        ) : profile.role === "subcontractor" ||
                          profile.role === "technician" ? (
                          canManageAccounts ? (
                            <div className="account-management-actions">
                              <ResetAccountPasswordButton
                                fullName={profile.full_name}
                                userId={profile.id}
                                username={profile.username}
                              />
                              <DeactivateAccountButton
                                fullName={profile.full_name}
                                userId={profile.id}
                                username={profile.username}
                              />
                            </div>
                          ) : (
                            "No disponible"
                          )
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="admin-empty-state">Todavía no hay cuentas.</p>
          )}
        </section>
      </div>
    </section>
  );
}
