"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  ArrowLeft,
  Building2,
  ClipboardList,
  Mail,
  Search,
  UserRound,
} from "lucide-react";
import {
  assignTicketTeam,
  saveSubcontractorNote,
  type ActionState,
} from "@/app/actions";
import EditTicketDialog from "@/components/edit-ticket-dialog";
import NewTicketForm from "@/components/new-ticket-form";
import TicketMetrics from "@/components/ticket-metrics";
import TicketUpdateForm from "@/components/ticket-update-form";
import { createClient } from "@/lib/supabase/client";
import { TICKET_STATUSES, type TicketStatus } from "@/lib/tickets";

type Ticket = {
  id: string;
  reference: string;
  title: string;
  description: string;
  address: string;
  machine_brand: string | null;
  machine_model: string | null;
  machine_serial: string | null;
  subcontractor_notes: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  customer_id: string;
  subcontractor_id: string | null;
  technician_id: string | null;
};

type TicketUpdate = {
  id: string;
  ticket_id: string;
  body: string | null;
  previous_status: string | null;
  new_status: string;
  labor_minutes: number | null;
  work_performed: string | null;
  parts_used: string | null;
  outcome: string | null;
  pending_reason: string | null;
  signer_name: string | null;
  author_name: string;
  created_at: string;
};

type Attachment = {
  id: string;
  ticket_id: string;
  ticket_update_id: string | null;
  file_name: string;
  kind: "photo" | "signature";
  created_at: string;
  url: string;
};

type Technician = {
  id: string;
  full_name: string;
  subcontractor_id: string | null;
  is_active: boolean;
};

type Customer = {
  id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
};

type Subcontractor = { id: string; name: string };

const emptyActionState: ActionState = { message: null, error: null };

export default function TicketBoard({
  role,
  tickets,
  monthStats,
  updates,
  attachments,
  customers,
  subcontractors,
  technicians,
}: {
  role: string;
  tickets: Ticket[];
  monthStats: {
    total: number;
    counts: Record<TicketStatus, number>;
    label: string;
  };
  updates: TicketUpdate[];
  attachments: Attachment[];
  customers: Customer[];
  subcontractors: Subcontractor[];
  technicians: Technician[];
}) {
  const [selectedId, setSelectedId] = useState(tickets[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [showWorkReport, setShowWorkReport] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");
  const mobileListScrollPosition = useRef(0);
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("ticket-updates-live")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "ticket_updates" },
        () => router.refresh(),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "ticket_attachments" },
        () => router.refresh(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router]);

  useEffect(() => {
    if (!window.matchMedia("(max-width: 820px)").matches) return;

    window.scrollTo({
      top: mobileView === "detail" ? 0 : mobileListScrollPosition.current,
    });
  }, [mobileView]);

  const customerById = useMemo(
    () => new Map(customers.map((customer) => [customer.id, customer])),
    [customers],
  );
  const subcontractorById = useMemo(
    () =>
      new Map(subcontractors.map((company) => [company.id, company.name])),
    [subcontractors],
  );
  const technicianById = useMemo(
    () => new Map(technicians.map((technician) => [technician.id, technician.full_name])),
    [technicians],
  );
  const filteredTickets = tickets.filter((ticket) => {
    const matchesStatus = filter === "all" || ticket.status === filter;
    const customerName = customerById.get(ticket.customer_id)?.name ?? "";
    const matchesSearch = `${ticket.reference} ${ticket.title} ${customerName}`
      .toLocaleLowerCase("es")
      .includes(search.toLocaleLowerCase("es"));
    return matchesStatus && matchesSearch;
  });
  const selectedTicket =
    filteredTickets.find((ticket) => ticket.id === selectedId) ??
    filteredTickets[0];
  const selectedCustomer = selectedTicket
    ? customerById.get(selectedTicket.customer_id)
    : undefined;
  const ticketUpdates = selectedTicket
    ? updates.filter((update) => update.ticket_id === selectedTicket.id)
    : [];
  const ticketAttachments = selectedTicket
    ? attachments.filter(
        (attachment) => attachment.ticket_id === selectedTicket.id,
      )
    : [];
  const canAssign = role === "admin" || role === "subcontractor";

  useEffect(() => {
    if (showWorkReport && selectedTicket) {
      document.body.classList.add("work-report-active");
    } else {
      document.body.classList.remove("work-report-active");
    }

    return () => {
      document.body.classList.remove("work-report-active");
    };
  }, [selectedTicket, showWorkReport]);

  if (showWorkReport && selectedTicket) {
    return (
      <WorkReport
        attachments={ticketAttachments}
        customer={selectedCustomer}
        onClose={() => setShowWorkReport(false)}
        ticket={selectedTicket}
        updates={ticketUpdates}
      />
    );
  }

  function handleCreated(ticketId: string) {
    setSelectedId(ticketId);
    setShowNewTicket(false);
    setMobileView("detail");
    router.refresh();
  }

  function handleTicketSelected(ticketId: string) {
    if (window.matchMedia("(max-width: 820px)").matches) {
      mobileListScrollPosition.current = window.scrollY;
    }
    setSelectedId(ticketId);
    setMobileView("detail");
  }

  return (
    <div
      className={`tickets-workspace ${
        mobileView === "detail" ? "mobile-ticket-detail-view" : ""
      }`}
    >
      {role === "admin" && <TicketMetrics stats={monthStats} />}

      <div className="ticket-list-heading">
        <div>
          <h2>Tickets</h2>
          <p>
            {tickets.length} {tickets.length === 1 ? "reparación" : "reparaciones"}
          </p>
        </div>
        {role === "admin" && (
          <button
            className="primary-button"
            onClick={() => setShowNewTicket((visible) => !visible)}
            type="button"
          >
            {showNewTicket ? "Cerrar formulario" : "Crear ticket"}
          </button>
        )}
      </div>

      {showNewTicket && role === "admin" && (
        <NewTicketForm
          customers={customers}
          onCancel={() => setShowNewTicket(false)}
          onCreated={handleCreated}
          subcontractors={subcontractors}
        />
      )}

      <div
        className={`board-layout ${
          mobileView === "detail"
            ? "mobile-ticket-detail-view"
            : "mobile-ticket-list-view"
        }`}
      >
        <section className="ticket-list-panel">
          <div className="board-toolbar">
            <label className="search-field">
              <Search size={17} aria-hidden="true" />
              <input
                aria-label="Buscar tickets"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar ticket..."
                value={search}
              />
            </label>
            <select
              aria-label="Filtrar por estado"
              className="filter-select"
              onChange={(event) => setFilter(event.target.value)}
              value={filter}
            >
              <option value="all">Todos los estados</option>
              {TICKET_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </div>
          <div className="ticket-list">
            {filteredTickets.length === 0 ? (
              <div className="empty-state">
                <ClipboardList size={25} aria-hidden="true" />
                <p>No hay tickets para mostrar.</p>
              </div>
            ) : (
              filteredTickets.map((ticket) => {
                const customerName =
                  customerById.get(ticket.customer_id)?.name ?? "Cliente";
                const active = ticket.id === selectedTicket?.id;
                return (
                  <button
                    aria-pressed={active}
                    className={`ticket-row ${active ? "ticket-row-active" : ""}`}
                    key={ticket.id}
                    onClick={() => handleTicketSelected(ticket.id)}
                    type="button"
                  >
                    <div className="ticket-row-top">
                      <span className="ticket-reference">{ticket.reference}</span>
                      <StatusBadge status={ticket.status} />
                    </div>
                    <strong>{ticket.title}</strong>
                    <span className="ticket-customer">{customerName}</span>
                    <span className="ticket-row-bottom">
                      {new Date(ticket.updated_at).toLocaleString("es-ES", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Europe/Madrid",
                      })}
                      <span>
                        {ticketUpdatesCount(updates, ticket.id)} actuaciones
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {selectedTicket ? (
          <section className="ticket-detail-panel">
            <button
              className="mobile-back-button"
              onClick={() => setMobileView("list")}
              type="button"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Volver a tickets
            </button>
            <div className="detail-heading">
              <div>
                <p className="ticket-reference">{selectedTicket.reference}</p>
                <h2>{selectedTicket.title}</h2>
                <p className="muted">{selectedCustomer?.name ?? "Cliente"}</p>
              </div>
              <div className="detail-heading-actions">
                <StatusBadge status={selectedTicket.status} />
                <button
                  className="secondary-button work-report-open-button"
                  onClick={() => setShowWorkReport(true)}
                  type="button"
                >
                  <ClipboardList size={15} aria-hidden="true" />
                  Preparar parte
                </button>
                {role === "admin" && (
                  <EditTicketDialog
                    key={selectedTicket.id}
                    customers={customers}
                    ticket={selectedTicket}
                  />
                )}
              </div>
            </div>

            <section className="ticket-info-grid" aria-label="Datos de la avería">
              <InfoItem label="Cliente" value={selectedCustomer?.name} />
              <InfoItem
                label="Persona de contacto"
                value={selectedCustomer?.contact_name}
              />
              <InfoItem label="Teléfono" value={selectedCustomer?.phone} />
              <InfoItem label="Correo" value={selectedCustomer?.email} />
              <InfoItem label="Dirección" value={selectedTicket.address} />
              <InfoItem label="Marca" value={selectedTicket.machine_brand} />
              <InfoItem label="Modelo" value={selectedTicket.machine_model} />
              <InfoItem label="N.º de serie" value={selectedTicket.machine_serial} />
              <div className="ticket-info-item form-span-two">
                <span>Avería comunicada</span>
                <p>{selectedTicket.description}</p>
              </div>
            </section>

            <section className="assignment-strip" aria-label="Asignación">
              <div>
                <Building2 size={16} aria-hidden="true" />
                <span>Empresa</span>
                <strong>
                  {selectedTicket.subcontractor_id
                    ? subcontractorById.get(selectedTicket.subcontractor_id) ??
                      "Empresa asignada"
                    : "Sin asignar"}
                </strong>
              </div>
              <div>
                <UserRound size={16} aria-hidden="true" />
                <span>Técnico</span>
                <strong>
                  {selectedTicket.technician_id
                    ? technicianById.get(selectedTicket.technician_id) ??
                      "Técnico asignado"
                    : "Sin asignar"}
                </strong>
              </div>
            </section>

            {canAssign && (
              <AssignTeamForm
                key={`${selectedTicket.id}-${selectedTicket.subcontractor_id}-${selectedTicket.technician_id}`}
                currentSubcontractor={selectedTicket.subcontractor_id}
                currentTechnician={selectedTicket.technician_id}
                role={role}
                subcontractors={subcontractors}
                technicians={technicians}
                ticketId={selectedTicket.id}
              />
            )}

            <LatestActivity
              attachments={ticketAttachments}
              update={ticketUpdates[0] ?? null}
            />

            {(role === "admin" || role === "technician") && (
              <TicketUpdateForm
                key={`${selectedTicket.id}-${selectedTicket.status}`}
                ticketId={selectedTicket.id}
                ticketStatus={selectedTicket.status}
              />
            )}

            {(role === "admin" || role === "subcontractor") && (
              <SubcontractorNote
                key={selectedTicket.id}
                canEdit={role === "subcontractor"}
                note={selectedTicket.subcontractor_notes}
                ticketId={selectedTicket.id}
              />
            )}

            <ActivityHistory
              attachments={ticketAttachments}
              updates={ticketUpdates}
            />
          </section>
        ) : (
          <section className="ticket-detail-panel detail-placeholder">
            <ClipboardList size={34} aria-hidden="true" />
            <h2>Selecciona un ticket</h2>
            <p>Elige una reparación de la lista para consultar sus actuaciones.</p>
          </section>
        )}
      </div>
    </div>
  );
}

function WorkReport({
  attachments,
  customer,
  onClose,
  ticket,
  updates,
}: {
  attachments: Attachment[];
  customer?: Customer;
  onClose: () => void;
  ticket: Ticket;
  updates: TicketUpdate[];
}) {
  const latestUpdate = [...updates]
    .sort((left, right) => right.created_at.localeCompare(left.created_at))
    .find(
      (update) =>
        update.work_performed ||
        update.parts_used ||
        update.outcome ||
        update.pending_reason ||
        update.signer_name ||
        attachments.some(
          (attachment) => attachment.ticket_update_id === update.id,
        ),
    );
  const unattachedPhotos = attachments.filter(
    (attachment) =>
      attachment.kind === "photo" && attachment.ticket_update_id === null,
  );
  const latestUpdateAttachments = latestUpdate
    ? attachments.filter(
        (attachment) => attachment.ticket_update_id === latestUpdate.id,
      )
    : [];
  const latestPhotos = latestUpdateAttachments.filter(
    (attachment) => attachment.kind === "photo",
  );
  const latestSignatures = latestUpdateAttachments.filter(
    (attachment) => attachment.kind === "signature",
  );
  const equipmentDetails = [
    ticket.machine_brand && ["Marca", ticket.machine_brand],
    ticket.machine_model && ["Modelo", ticket.machine_model],
    ticket.machine_serial && ["N.º de serie", ticket.machine_serial],
  ].filter((detail): detail is [string, string] => Boolean(detail));
  const customerEmail = customer?.email?.trim();
  const emailSubject = `Parte de trabajo ${ticket.reference}`;
  const emailBody = [
    `Hola${customer?.contact_name ? ` ${customer.contact_name}` : ""},`,
    "",
    `Te envío el parte de trabajo correspondiente al ticket ${ticket.reference}.`,
    "",
    `Solicitud: ${ticket.title}`,
    "",
    "Un saludo.",
  ].join("\n");
  const mailtoHref = `mailto:${customerEmail ?? ""}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;

  return (
    <main className="work-report-page">
      <div className="work-report-actions">
        <button className="secondary-button" onClick={onClose} type="button">
          Volver al ticket
        </button>
        <div className="work-report-export-actions">
          <a
            className="primary-button"
            href={mailtoHref}
            title={
              customerEmail
                ? `Enviar a ${customerEmail}`
                : "El cliente no tiene correo registrado; podrás introducirlo"
            }
          >
            <Mail size={15} aria-hidden="true" />
            Enviar por correo
          </a>
          <button
            className="primary-button"
            onClick={() => window.print()}
            type="button"
          >
            Imprimir o guardar como PDF
          </button>
        </div>
      </div>
      <article className="work-report">
        <header className="work-report-header">
          <div className="work-report-brand">
            <span className="brand-mark">CS</span>
            <div>
              <strong>Café Servicio</strong>
              <span>Servicio técnico</span>
            </div>
          </div>
          <div className="work-report-title">
            <p className="eyebrow">PARTE DE INTERVENCIÓN</p>
            <h1>{ticket.reference}</h1>
            <p>
              Emitido el{" "}
              {new Date().toLocaleDateString("es-ES", {
                dateStyle: "long",
                timeZone: "Europe/Madrid",
              })}
            </p>
          </div>
        </header>

        <section className="work-report-section">
          <div className="work-report-section-heading">
            <h2>Datos del servicio</h2>
          </div>
          <dl className="work-report-data">
            <div>
              <dt>Cliente</dt>
              <dd>{customer?.name || "—"}</dd>
            </div>
            <div>
              <dt>Persona de contacto</dt>
              <dd>{customer?.contact_name || "—"}</dd>
            </div>
            <div>
              <dt>Dirección</dt>
              <dd>{ticket.address || "—"}</dd>
            </div>
            <div>
              <dt>Contacto</dt>
              <dd>
                {[customer?.phone, customer?.email].filter(Boolean).join(" · ") ||
                  "—"}
              </dd>
            </div>
            <div className="work-report-data-wide">
              <dt>Solicitud</dt>
              <dd>{ticket.title}</dd>
            </div>
            {ticket.description && (
              <div className="work-report-data-wide">
                <dt>Avería comunicada</dt>
                <dd>{ticket.description}</dd>
              </div>
            )}
            {equipmentDetails.length > 0 && (
              <div className="work-report-data-wide">
                <dt>Equipo</dt>
                <dd>
                  {equipmentDetails
                    .map(([label, value]) => `${label}: ${value}`)
                    .join(" · ")}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section className="work-report-section">
          <div className="work-report-section-heading">
            <h2>Última actuación realizada</h2>
          </div>
          {!latestUpdate ? (
            <p className="work-report-empty">
              No hay actuaciones de trabajo registradas.
            </p>
          ) : (
            <div className="work-report-activity">
              <time dateTime={latestUpdate.created_at}>
                {new Date(latestUpdate.created_at).toLocaleString("es-ES", {
                  dateStyle: "long",
                  timeStyle: "short",
                  timeZone: "Europe/Madrid",
                })}
              </time>
              {latestUpdate.work_performed && (
                <p>
                  <strong>Trabajo realizado</strong>
                  {latestUpdate.work_performed}
                </p>
              )}
              {latestUpdate.parts_used && (
                <p>
                  <strong>Piezas utilizadas</strong>
                  {latestUpdate.parts_used}
                </p>
              )}
              {latestUpdate.outcome && (
                <p>
                  <strong>Resultado</strong>
                  {latestUpdate.outcome}
                </p>
              )}
              {latestPhotos.length > 0 && (
                <div className="work-report-evidence">
                  <strong>Fotos justificativas</strong>
                  <div className="work-report-photo-grid">
                    {latestPhotos.map((photo) => (
                      <Image
                        alt={photo.file_name}
                        height={320}
                        key={photo.id}
                        src={photo.url}
                        unoptimized
                        width={480}
                      />
                    ))}
                  </div>
                </div>
              )}
              {(latestUpdate.signer_name || latestSignatures.length > 0) && (
                <div className="work-report-signature">
                  <div>
                    <strong>Conformidad del cliente</strong>
                    <span>
                      {latestUpdate.signer_name ||
                        "Persona que firma no identificada"}
                    </span>
                  </div>
                  {latestSignatures.map((signature) => (
                    <Image
                      alt={`Firma de ${latestUpdate.signer_name || "la persona que firma"}`}
                      height={110}
                      key={signature.id}
                      src={signature.url}
                      unoptimized
                      width={240}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {unattachedPhotos.length > 0 && (
          <section className="work-report-section">
            <div className="work-report-section-heading">
              <h2>Fotos adicionales</h2>
            </div>
            <div className="work-report-photo-grid">
              {unattachedPhotos.map((photo) => (
                <Image
                  alt={photo.file_name}
                  height={320}
                  key={photo.id}
                  src={photo.url}
                  unoptimized
                  width={480}
                />
              ))}
            </div>
          </section>
        )}

        {latestUpdate?.pending_reason && (
          <section className="work-report-pending">
            <h2>Información adicional</h2>
            <p>{latestUpdate.pending_reason}</p>
          </section>
        )}

        <footer className="work-report-footer">
          Documento generado para el cliente · Café Servicio
        </footer>
      </article>
    </main>
  );
}

function AssignTeamForm({
  currentSubcontractor,
  currentTechnician,
  role,
  subcontractors,
  technicians,
  ticketId,
}: {
  currentSubcontractor: string | null;
  currentTechnician: string | null;
  role: string;
  subcontractors: Subcontractor[];
  technicians: Technician[];
  ticketId: string;
}) {
  const [state, formAction, pending] = useActionState(
    assignTicketTeam,
    emptyActionState,
  );
  const [companyId, setCompanyId] = useState(currentSubcontractor ?? "");
  const [technicianId, setTechnicianId] = useState(currentTechnician ?? "");
  const availableTechnicians = technicians.filter(
    (technician) =>
      technician.subcontractor_id === companyId &&
      (technician.is_active || technician.id === currentTechnician),
  );

  return (
    <form action={formAction} className="assign-form">
      <input name="ticket_id" type="hidden" value={ticketId} />
      {role === "admin" ? (
        <label>
          Empresa
          <select
            name="subcontractor_id"
            onChange={(event) => {
              setCompanyId(event.target.value);
              setTechnicianId("");
            }}
            value={companyId}
          >
            <option value="">Sin asignar</option>
            {subcontractors.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <input
            name="subcontractor_id"
            type="hidden"
            value={currentSubcontractor ?? ""}
          />
          <span className="fixed-company">
            Empresa:{" "}
            {subcontractors.find((company) => company.id === currentSubcontractor)
              ?.name ?? "Tu empresa"}
          </span>
        </>
      )}
      <label>
        Técnico
        <select
          name="technician_id"
          onChange={(event) => setTechnicianId(event.target.value)}
          value={technicianId}
        >
          <option value="">Sin asignar</option>
          {availableTechnicians.map((technician) => (
            <option key={technician.id} value={technician.id}>
              {technician.full_name}
              {!technician.is_active ? " (cuenta dada de baja)" : ""}
            </option>
          ))}
        </select>
      </label>
      <button className="secondary-button" disabled={pending} type="submit">
        {pending ? "Guardando..." : "Guardar asignación"}
      </button>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      {state.message && (
        <p className="form-success" role="status">
          {state.message}
        </p>
      )}
    </form>
  );
}

function SubcontractorNote({
  canEdit,
  note,
  ticketId,
}: {
  canEdit: boolean;
  note: string | null;
  ticketId: string;
}) {
  const [state, formAction, pending] = useActionState(
    saveSubcontractorNote,
    emptyActionState,
  );

  return (
    <details className="subcontractor-note">
      <summary>Notas de la empresa</summary>
      {canEdit ? (
        <form action={formAction}>
          <input name="ticket_id" type="hidden" value={ticketId} />
          <label htmlFor={`subcontractor-note-${ticketId}`}>
            Nota adicional para administración
          </label>
          <textarea
            defaultValue={note ?? ""}
            id={`subcontractor-note-${ticketId}`}
            maxLength={3000}
            name="note"
            rows={3}
          />
          <button className="secondary-button" disabled={pending} type="submit">
            {pending ? "Guardando..." : "Guardar nota"}
          </button>
          {state.error && (
            <p className="form-error" role="alert">
              {state.error}
            </p>
          )}
          {state.message && (
            <p className="form-success" role="status">
              {state.message}
            </p>
          )}
        </form>
      ) : (
        <p>{note || "La empresa aún no ha añadido notas."}</p>
      )}
    </details>
  );
}

function LatestActivity({
  attachments,
  update,
}: {
  attachments: Attachment[];
  update: TicketUpdate | null;
}) {
  if (!update) {
    return (
      <section className="latest-activity">
        <h3>Última actuación</h3>
        <p className="muted">Todavía no hay actuaciones registradas.</p>
      </section>
    );
  }

  const updateAttachments = attachments.filter(
    (attachment) => attachment.ticket_update_id === update.id,
  );
  const statusChange =
    update.previous_status && update.previous_status !== update.new_status
      ? `${statusLabel(update.previous_status)} → ${statusLabel(update.new_status)}`
      : statusLabel(update.new_status);
  const summaryNote =
    update.body &&
    update.body !== update.work_performed &&
    update.body !== "Actuación registrada."
      ? update.body
      : null;

  return (
    <section className="latest-activity">
      <div className="latest-activity-heading">
        <h3>Última actuación</h3>
        <time dateTime={update.created_at}>
          {new Date(update.created_at).toLocaleString("es-ES", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Europe/Madrid",
          })}
        </time>
      </div>
      <p className="latest-activity-author">
        Registrada por <strong>{update.author_name}</strong>
      </p>
      <div className="activity-details">
        <DetailLine label="Estado" value={statusChange} />
        {update.labor_minutes !== null && (
          <DetailLine
            label="Tiempo empleado"
            value={formatLabor(update.labor_minutes)}
          />
        )}
        <DetailLine
          label="Trabajo realizado"
          value={update.work_performed}
        />
        <DetailLine label="Piezas" value={update.parts_used} />
        <DetailLine label="Resultado" value={update.outcome} />
        <DetailLine
          label="Motivo pendiente"
          value={update.pending_reason}
        />
        <DetailLine label="Notas adicionales" value={summaryNote} />
        <DetailLine
          label="Firma de"
          value={
            update.signer_name
              ? `${update.signer_name}${
                  updateAttachments.some(
                    (attachment) => attachment.kind === "signature",
                  )
                    ? " (firma registrada)"
                    : ""
                }`
              : null
          }
        />
      </div>
      <ActivityAttachmentGrid attachments={updateAttachments} />
    </section>
  );
}

function ActivityHistory({
  attachments,
  updates,
}: {
  attachments: Attachment[];
  updates: TicketUpdate[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  return (
    <section className="activity-section">
      <button
        aria-haspopup="dialog"
        className="activity-history-button"
        onClick={() => setIsOpen(true)}
        type="button"
      >
        Historial de actuaciones
        <span className="activity-history-count">{updates.length}</span>
      </button>
      <dialog
        aria-labelledby="activity-dialog-title"
        className="activity-dialog"
        onClose={() => setIsOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setIsOpen(false);
        }}
        ref={dialogRef}
      >
        <div className="activity-dialog-header">
          <h3 id="activity-dialog-title">Historial de actuaciones</h3>
          <button
            aria-label="Cerrar historial"
            className="activity-dialog-close"
            onClick={() => setIsOpen(false)}
            type="button"
          >
            Cerrar
          </button>
        </div>
        <div className="activity-dialog-body">
          {updates.length === 0 ? (
            <p className="muted activity-empty">
              Aún no hay actuaciones registradas.
            </p>
          ) : (
            <ol className="activity-list">
              {updates.map((update) => {
                const updateAttachments = attachments.filter(
                  (attachment) => attachment.ticket_update_id === update.id,
                );
                return (
                  <li key={update.id}>
                    <span className="activity-dot" />
                    <div className="activity-content">
                      <p>{update.body || "Se actualizó el ticket."}</p>
                      <span>
                        {update.previous_status &&
                          update.previous_status !== update.new_status &&
                          `${statusLabel(update.previous_status)} → `}
                        {statusLabel(update.new_status)} ·{" "}
                        {update.author_name} ·{" "}
                        {new Date(update.created_at).toLocaleString("es-ES", {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Europe/Madrid",
                        })}
                      </span>
                      <div className="activity-details">
                        {update.labor_minutes !== null && (
                          <DetailLine
                            label="Tiempo empleado"
                            value={formatLabor(update.labor_minutes)}
                          />
                        )}
                        <DetailLine
                          label="Trabajo realizado"
                          value={update.work_performed}
                        />
                        <DetailLine label="Piezas" value={update.parts_used} />
                        <DetailLine label="Resultado" value={update.outcome} />
                        <DetailLine
                          label="Motivo pendiente"
                          value={update.pending_reason}
                        />
                        <DetailLine
                          label="Firma de"
                          value={
                            update.signer_name
                              ? `${update.signer_name}${
                                  updateAttachments.some(
                                    (attachment) =>
                                      attachment.kind === "signature",
                                  )
                                    ? " (firma registrada)"
                                    : ""
                                }`
                              : null
                          }
                        />
                      </div>
                      <ActivityAttachmentGrid attachments={updateAttachments} />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {attachments.some((attachment) => !attachment.ticket_update_id) && (
            <div className="photo-section">
              <h3>Fotos anteriores</h3>
              <ActivityAttachmentGrid
                attachments={attachments.filter(
                  (attachment) => !attachment.ticket_update_id,
                )}
              />
            </div>
          )}
        </div>
      </dialog>
    </section>
  );
}

function ActivityAttachmentGrid({
  attachments,
}: {
  attachments: Attachment[];
}) {
  if (attachments.length === 0) return null;

  return (
    <div className="photo-grid">
      {attachments.map((attachment) => (
        <a
          aria-label={
            attachment.kind === "signature"
              ? "Ver firma del cliente"
              : `Abrir foto ${attachment.file_name}`
          }
          href={attachment.url}
          key={attachment.id}
          rel="noreferrer"
          target="_blank"
        >
          <Image
            alt={
              attachment.kind === "signature"
                ? "Firma del cliente"
                : attachment.file_name
            }
            height={240}
            src={attachment.url}
            unoptimized
            width={240}
          />
        </a>
      ))}
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="ticket-info-item">
      <span>{label}</span>
      <p>{value || "—"}</p>
    </div>
  );
}

function DetailLine({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <p>
      <strong>{label}:</strong> {value}
    </p>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`status-badge status-${status}`}>
      {statusLabel(status)}
    </span>
  );
}

function statusLabel(status: string) {
  return TICKET_STATUSES.find((item) => item.value === status)?.label ?? status;
}

function ticketUpdatesCount(updates: TicketUpdate[], ticketId: string) {
  return updates.filter((update) => update.ticket_id === ticketId).length;
}

function formatLabor(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}
