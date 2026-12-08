import Link from "next/link";
import { redirect } from "next/navigation";
import AdminHeader from "@/components/admin-header";
import SubcontractorHeader from "@/components/subcontractor-header";
import TicketBoard from "@/components/ticket-board";
import { getCurrentMonthTicketStats } from "@/lib/tickets";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type TicketRow = {
  id: string;
  reference: string;
  title: string;
  description: string;
  address: string;
  machine_brand: string | null;
  machine_model: string | null;
  machine_serial: string | null;
  subcontractor_notes?: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  customer_id: string;
  subcontractor_id: string | null;
  technician_id: string | null;
};

export default async function TicketsPage() {
  if (!isSupabaseConfigured()) {
    return (
      <main className="setup-page">
        <section className="setup-card">
          <div className="brand-mark">CS</div>
          <p className="eyebrow">CRM DE SERVICIO TÉCNICO</p>
          <h1>Tu equipo de campo, al día.</h1>
          <p className="muted">
            Añade las credenciales de tu proyecto Supabase en{" "}
            <code>.env.local</code> y ejecuta la configuración indicada en el
            README.
          </p>
        </section>
      </main>
    );
  }

  function roleLabel(role: string) {
    if (role === "admin") return "Administrador";
    if (role === "subcontractor") return "Empresa colaboradora";
    return "Técnico";
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, subcontractor_id, must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) throw new Error(profileError.message);
  if (!profile) {
    return (
      <main className="setup-page">
        <section className="setup-card">
          <div className="brand-mark">CS</div>
          <p className="eyebrow">CUENTA PENDIENTE DE CONFIGURACIÓN</p>
          <h1>Tu usuario aún no tiene un perfil.</h1>
          <p className="muted">
            Pide al administrador que asigne tu rol desde Supabase.
          </p>
        </section>
      </main>
    );
  }
  if (!profile.is_active) redirect("/login");
  if (profile.must_change_password) redirect("/change-password");

  let ticketRows: TicketRow[];
  if (profile.role === "technician") {
    const { data, error } = await supabase
      .from("tickets")
      .select(
        "id, reference, title, description, address, machine_brand, machine_model, machine_serial, status, created_at, updated_at, customer_id, subcontractor_id, technician_id",
      )
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    ticketRows = data ?? [];
  } else {
    const { data, error } = await supabase
      .from("tickets")
      .select(
        "id, reference, title, description, address, machine_brand, machine_model, machine_serial, subcontractor_notes, status, created_at, updated_at, customer_id, subcontractor_id, technician_id",
      )
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    ticketRows = data ?? [];
  }

  const tickets = ticketRows.map((ticket) => ({
    ...ticket,
    subcontractor_notes: ticket.subcontractor_notes ?? null,
  }));
  const ticketIds = tickets.map((ticket) => ticket.id);
  const { data: updates, error: updatesError } = ticketIds.length
    ? await supabase
        .from("ticket_updates")
        .select(
          "id, ticket_id, body, previous_status, new_status, labor_minutes, work_performed, parts_used, outcome, pending_reason, signer_name, created_at",
        )
        .in("ticket_id", ticketIds)
        .order("created_at", { ascending: false })
    : { data: [], error: null };

  if (updatesError) throw new Error(updatesError.message);

  const { data: updateAuthors, error: updateAuthorsError } = ticketIds.length
    ? await supabase.rpc("get_ticket_update_authors", {
        ticket_ids_input: ticketIds,
      })
    : { data: [], error: null };
  if (updateAuthorsError) throw new Error(updateAuthorsError.message);
  const authorNameByUpdateId = new Map<string, string>(
    (updateAuthors ?? []).map(
      (author: { ticket_update_id: string; author_name: string }) =>
        [author.ticket_update_id, author.author_name] as const,
    ),
  );
  const updatesWithAuthors = (updates ?? []).map((update) => ({
    ...update,
    author_name: authorNameByUpdateId.get(update.id) ?? "Usuario",
  }));

  const [
    customersResult,
    subcontractorsResult,
    techniciansResult,
    attachmentsResult,
  ] = await Promise.all([
    supabase.from("customers").select("id, name, contact_name, phone, email"),
    supabase.from("subcontractors").select("id, name"),
    supabase
      .from("profiles")
      .select("id, full_name, subcontractor_id, is_active")
      .eq("role", "technician"),
    ticketIds.length
      ? supabase
          .from("ticket_attachments")
          .select(
            "id, ticket_id, ticket_update_id, storage_path, file_name, kind, created_at",
          )
          .in("ticket_id", ticketIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (customersResult.error) throw new Error(customersResult.error.message);
  if (subcontractorsResult.error)
    throw new Error(subcontractorsResult.error.message);
  if (techniciansResult.error) throw new Error(techniciansResult.error.message);
  if (attachmentsResult.error) throw new Error(attachmentsResult.error.message);

  const attachments = await Promise.all(
    (attachmentsResult.data ?? []).map(async (attachment) => {
      const { data, error } = await supabase.storage
        .from("ticket-evidence")
        .createSignedUrl(attachment.storage_path, 3600);
      if (error) throw new Error(error.message);
      return { ...attachment, url: data.signedUrl };
    }),
  );

  const visibleTechnicians =
    profile.role === "subcontractor"
      ? techniciansResult.data.filter(
          (technician) =>
            technician.subcontractor_id === profile.subcontractor_id,
        )
      : techniciansResult.data;

  return (
    <main className="dashboard-page">
      {profile.role === "admin" ? (
        <AdminHeader userName={profile.full_name ?? user.email ?? "Usuario"} />
      ) : profile.role === "subcontractor" ? (
        <SubcontractorHeader
          userName={profile.full_name ?? user.email ?? "Usuario"}
        />
      ) : (
        <header className="topbar">
          <Link className="brand" href="/">
            <span className="brand-mark">CS</span>
            <span>Café Servicio</span>
          </Link>
          <div className="topbar-user">
            <span className="user-role">{roleLabel(profile.role)}</span>
            <span className="user-name">
              {profile.full_name ?? user.email ?? "Usuario"}
            </span>
            <form
              action={async () => {
                "use server";
                const client = await createClient();
                const { error } = await client.auth.signOut();
                if (error) throw new Error(error.message);
                redirect("/login");
              }}
            >
              <button className="text-button" type="submit">
                Salir
              </button>
            </form>
          </div>
        </header>
      )}
      <section className="dashboard-content">
        <div className="page-heading">
          <div>
            <p className="eyebrow">CENTRO DE OPERACIONES</p>
            <h1>Tickets de servicio</h1>
            <p className="muted">
              Consulta el estado y las últimas actuaciones de cada reparación.
            </p>
          </div>
          <div className="live-indicator">
            <span /> Actualizaciones en vivo
          </div>
        </div>
        <TicketBoard
          role={profile.role}
          tickets={tickets}
          monthStats={getCurrentMonthTicketStats(tickets)}
          updates={updatesWithAuthors}
          attachments={attachments}
          customers={customersResult.data ?? []}
          subcontractors={subcontractorsResult.data ?? []}
          technicians={visibleTechnicians}
        />
      </section>
    </main>
  );
}
