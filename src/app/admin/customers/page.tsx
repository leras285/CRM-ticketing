import { CreateCustomerForm } from "@/components/admin-record-forms";
import { createClient } from "@/lib/supabase/server";

export default async function CustomersPage() {
  const supabase = await createClient();
  const { data: customers, error } = await supabase
    .from("customers")
    .select("id, name, contact_name, phone, email")
    .order("name");

  if (error) throw new Error(error.message);

  return (
    <section className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">ADMINISTRACIÓN</p>
          <h1>Clientes</h1>
          <p className="muted">
            Guarda los datos de tus clientes para reutilizarlos al crear tickets.
          </p>
        </div>
      </div>
      <div className="admin-record-layout">
        <section className="admin-panel" aria-labelledby="new-customer">
          <h2 id="new-customer">Dar de alta cliente</h2>
          <CreateCustomerForm />
        </section>
        <section className="admin-panel" aria-labelledby="customer-list">
          <div className="admin-panel-heading">
            <h2 id="customer-list">Clientes registrados</h2>
            <span className="admin-count">{customers.length}</span>
          </div>
          {customers.length ? (
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Contacto</th>
                    <th>Teléfono</th>
                    <th>Correo electrónico</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => (
                    <tr key={customer.id}>
                      <td>{customer.name}</td>
                      <td>{customer.contact_name ?? "—"}</td>
                      <td>{customer.phone ?? "—"}</td>
                      <td>{customer.email ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="admin-empty-state">
              Todavía no hay clientes registrados.
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
