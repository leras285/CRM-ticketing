import {
  CreateTechnicianForm,
  ResetAccountPasswordButton,
  DeactivateAccountButton,
} from "@/components/admin-record-forms";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export default async function TechniciansPage() {
  const supabase = await createClient();
  const canManageAccounts = isSupabaseAdminConfigured();
  const [techniciansResult, subcontractorsResult] = await Promise.all([
    supabase
      .from("technicians")
      .select("id, full_name, subcontractor_id, profile_id")
      .order("full_name"),
    supabase.from("subcontractors").select("id, name").order("name"),
  ]);
  if (techniciansResult.error) throw new Error(techniciansResult.error.message);
  if (subcontractorsResult.error)
    throw new Error(subcontractorsResult.error.message);

  const technicians = techniciansResult.data ?? [];
  const subcontractors = subcontractorsResult.data ?? [];
  const profileIds = technicians.flatMap((technician) =>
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
  const techniciansBySubcontractor = new Map(
    subcontractors.map((company) => [
      company.id,
      technicians.filter(
        (technician) => technician.subcontractor_id === company.id,
      ),
    ]),
  );

  return (
    <section className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">ADMINISTRACIÓN</p>
          <h1>Técnicos</h1>
          <p className="muted">
            Registra los técnicos disponibles y consulta los equipos agrupados
            por empresa.
          </p>
        </div>
      </div>
      <div className="admin-record-layout">
        <section className="admin-panel" aria-labelledby="register-technician">
          <h2 id="register-technician">Añadir técnico disponible</h2>
          {canManageAccounts ? (
            <CreateTechnicianForm isAdmin subcontractors={subcontractors} />
          ) : (
            <p className="admin-setup-notice" role="status">
              Para gestionar técnicos, configura{" "}
              <code>SUPABASE_SECRET_KEY</code> como variable privada del
              servidor y reinicia la aplicación.
            </p>
          )}
        </section>
        <section
          className="admin-panel technician-directory-panel"
          aria-labelledby="technician-list"
        >
          <div className="admin-panel-heading">
            <h2 id="technician-list">Técnicos por empresa</h2>
            <span className="admin-count">{technicians.length}</span>
          </div>
          {technicians.length ? (
            <div className="technician-groups">
              {subcontractors.map((company) => {
                const companyTechnicians =
                  techniciansBySubcontractor.get(company.id) ?? [];
                if (!companyTechnicians.length) return null;

                return (
                  <section
                    aria-label={`Técnicos de ${company.name}`}
                    className="technician-group"
                    key={company.id}
                  >
                    <h3>{company.name}</h3>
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
                          {companyTechnicians.map((technician) => {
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
                  </section>
                );
              })}
            </div>
          ) : (
            <p className="admin-empty-state">
              Todavía no hay técnicos registrados.
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
