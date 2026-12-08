import {
  CreateAccountForm,
  CreateTechnicianForm,
  DeactivateAccountButton,
  ResetAccountPasswordButton,
} from "@/components/admin-record-forms";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export default async function SubcontractorTeamPage() {
  const supabase = await createClient();
  const canManageAccounts = isSupabaseAdminConfigured();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No hay una sesión activa.");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("subcontractor_id")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  if (!profile?.subcontractor_id) {
    throw new Error("La cuenta no tiene una empresa asignada.");
  }

  const [subcontractorResult, techniciansResult] = await Promise.all([
    supabase
      .from("subcontractors")
      .select("name")
      .eq("id", profile.subcontractor_id)
      .maybeSingle(),
    supabase
      .from("technicians")
      .select("id, full_name, subcontractor_id, profile_id")
      .eq("subcontractor_id", profile.subcontractor_id)
      .order("full_name"),
  ]);
  if (subcontractorResult.error)
    throw new Error(subcontractorResult.error.message);
  if (techniciansResult.error)
    throw new Error(techniciansResult.error.message);
  if (!subcontractorResult.data) {
    throw new Error("La empresa de esta cuenta no existe.");
  }

  const technicianRecords = techniciansResult.data ?? [];
  const profileIds = technicianRecords.flatMap((technician) =>
    technician.profile_id ? [technician.profile_id] : [],
  );
  const accountsResult = profileIds.length
    ? await supabase
        .from("profiles")
        .select("id, username, is_active")
        .in("id", profileIds)
    : { data: [], error: null };
  if (accountsResult.error) throw new Error(accountsResult.error.message);

  const accountById = new Map(
    (accountsResult.data ?? []).map((account) => [account.id, account]),
  );
  const availableTechnicians = technicianRecords
    .filter((technician) => !technician.profile_id)
    .map(({ id, full_name, subcontractor_id }) => ({
      id,
      full_name,
      subcontractor_id,
    }));

  return (
    <section className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">EQUIPO DE {subcontractorResult.data.name}</p>
          <h1>Técnicos</h1>
          <p className="muted">
            Registra las personas de tu equipo y crea sus cuentas cuando estén
            listas. Los técnicos quedarán asociados automáticamente a tu
            empresa.
          </p>
        </div>
      </div>
      <div className="admin-record-layout">
        <section className="admin-panel" aria-labelledby="create-technician">
          <h2 id="create-technician">Crear cuenta de técnico</h2>
          {canManageAccounts ? (
            <CreateAccountForm
              isAdmin={false}
              ownSubcontractorId={profile.subcontractor_id}
              ownSubcontractorName={subcontractorResult.data.name}
              subcontractors={[]}
              technicians={availableTechnicians}
            />
          ) : (
            <p className="admin-setup-notice" role="status">
              Para gestionar cuentas, el administrador debe configurar{" "}
              <code>SUPABASE_SECRET_KEY</code> en el servidor.
            </p>
          )}
        </section>
        <section className="admin-panel" aria-labelledby="register-technician">
          <h2 id="register-technician">Añadir técnico disponible</h2>
          {canManageAccounts ? (
            <CreateTechnicianForm
              isAdmin={false}
              ownSubcontractorName={subcontractorResult.data.name}
              subcontractors={[]}
            />
          ) : (
            <p className="admin-setup-notice" role="status">
              Para gestionar técnicos, el administrador debe configurar{" "}
              <code>SUPABASE_SECRET_KEY</code> en el servidor.
            </p>
          )}
        </section>
        <section
          className="admin-panel technician-directory-panel"
          aria-labelledby="team-list"
        >
          <div className="admin-panel-heading">
            <h2 id="team-list">Técnicos de la empresa</h2>
            <span className="admin-count">{technicianRecords.length}</span>
          </div>
          {technicianRecords.length ? (
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Cuenta</th>
                    <th>Gestión</th>
                  </tr>
                </thead>
                <tbody>
                  {technicianRecords.map((technician) => {
                    const account = technician.profile_id
                      ? accountById.get(technician.profile_id)
                      : null;
                    return (
                      <tr key={technician.id}>
                        <td>{technician.full_name}</td>
                        <td>
                          {account
                            ? account.is_active
                              ? account.username
                              : "Cuenta dada de baja"
                            : "Sin cuenta"}
                        </td>
                        <td>
                          {account?.is_active && canManageAccounts ? (
                            <div className="account-management-actions">
                              <ResetAccountPasswordButton
                                fullName={technician.full_name}
                                userId={account.id}
                                username={account.username}
                              />
                              <DeactivateAccountButton
                                fullName={technician.full_name}
                                userId={account.id}
                                username={account.username}
                              />
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="admin-empty-state">
              Todavía no has registrado técnicos.
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
