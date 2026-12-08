import {
  CreateSubcontractorForm,
  DeleteSubcontractorButton,
} from "@/components/admin-record-forms";
import { createClient } from "@/lib/supabase/server";

export default async function SubcontractorsPage() {
  const supabase = await createClient();
  const { data: subcontractors, error } = await supabase
    .from("subcontractors")
    .select("id, name, legal_name, tax_id, contact_name, phone, email")
    .order("name");

  if (error) throw new Error(error.message);

  return (
    <section className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">ADMINISTRACIÓN</p>
          <h1>Empresas</h1>
          <p className="muted">
            Registra las empresas colaboradoras para poder asignarlas a tickets.
          </p>
        </div>
      </div>
      <div className="admin-record-layout">
        <section className="admin-panel" aria-labelledby="new-subcontractor">
          <h2 id="new-subcontractor">Registrar empresa</h2>
          <CreateSubcontractorForm />
        </section>
        <section className="admin-panel" aria-labelledby="subcontractor-list">
          <div className="admin-panel-heading">
            <h2 id="subcontractor-list">Empresas registradas</h2>
            <span className="admin-count">{subcontractors.length}</span>
          </div>
          {subcontractors.length ? (
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Nombre fiscal</th>
                    <th>CIF</th>
                    <th>Contacto</th>
                    <th>Teléfono</th>
                    <th>Correo electrónico</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {subcontractors.map((company) => (
                    <tr key={company.id}>
                      <td>{company.name}</td>
                      <td>{company.legal_name ?? "—"}</td>
                      <td>{company.tax_id ?? "—"}</td>
                      <td>{company.contact_name ?? "—"}</td>
                      <td>{company.phone ?? "—"}</td>
                      <td>{company.email ?? "—"}</td>
                      <td className="subcontractor-actions-cell">
                        <DeleteSubcontractorButton
                          subcontractorId={company.id}
                          subcontractorName={company.name}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="admin-empty-state">
              Todavía no hay empresas registradas.
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
