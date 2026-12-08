"use client";

import { useState, useTransition } from "react";
import { createTicket, type TicketCreateState } from "@/app/actions";

const initialState: TicketCreateState = {
  message: null,
  error: null,
  ticketId: null,
};

export default function NewTicketForm({
  customers,
  subcontractors,
  onCancel,
  onCreated,
}: {
  customers: { id: string; name: string }[];
  subcontractors: { id: string; name: string }[];
  onCancel: () => void;
  onCreated: (ticketId: string) => void;
}) {
  const [customerChoice, setCustomerChoice] = useState(
    customers.length ? "" : "__new__",
  );
  const [state, setState] = useState(initialState);
  const [pending, startTransition] = useTransition();

  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await createTicket(initialState, formData);
      setState(result);
      if (result.ticketId) onCreated(result.ticketId);
    });
  }

  return (
    <section aria-labelledby="new-ticket-title" className="new-ticket-panel">
      <div className="new-ticket-heading">
        <div>
          <p className="eyebrow">NUEVA SOLICITUD</p>
          <h2 id="new-ticket-title">Crear ticket</h2>
        </div>
        <button className="text-button" onClick={onCancel} type="button">
          Cancelar
        </button>
      </div>
      <form action={submit} className="ticket-create-form">
        <div className="form-grid">
          <label>
            Cliente
            <select
              name="customer_choice"
              onChange={(event) => setCustomerChoice(event.target.value)}
              required
              value={customerChoice}
            >
              <option value="" disabled>
                Selecciona un cliente
              </option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
              <option value="__new__">+ Crear cliente nuevo</option>
            </select>
          </label>
          <label>
            Empresa asignada
            <select name="subcontractor_id" defaultValue="">
              <option value="">Sin asignar</option>
              {subcontractors.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {customerChoice === "__new__" && (
          <div className="form-grid">
            <label>
              Nombre del cliente
              <input maxLength={160} name="new_customer_name" required />
            </label>
            <label>
              Persona de contacto
              <input maxLength={160} name="new_customer_contact" />
            </label>
            <label>
              Teléfono
              <input autoComplete="tel" maxLength={40} name="new_customer_phone" />
            </label>
            <label>
              Correo electrónico
              <input
                autoComplete="email"
                maxLength={254}
                name="new_customer_email"
                type="email"
              />
            </label>
          </div>
        )}
        <input
          name="customer_id"
          type="hidden"
          value={customerChoice === "__new__" ? "" : customerChoice}
        />

        <div className="form-grid">
          <label className="form-span-two">
            Asunto del ticket
            <input
              maxLength={180}
              name="title"
              placeholder="Ej.: La cafetera no calienta"
              required
            />
          </label>
          <label className="form-span-two">
            Avería comunicada
            <textarea maxLength={4000} name="description" required rows={3} />
          </label>
          <label className="form-span-two">
            Dirección del servicio
            <input maxLength={300} name="address" required />
          </label>
          <label>
            Marca del equipo
            <input maxLength={100} name="machine_brand" />
          </label>
          <label>
            Modelo
            <input maxLength={100} name="machine_model" />
          </label>
          <label>
            Número de serie
            <input maxLength={120} name="machine_serial" />
          </label>
        </div>
        {state.error && (
          <p className="form-error" role="alert">
            {state.error}
          </p>
        )}
        <div className="form-actions">
          <button className="primary-button" disabled={pending} type="submit">
            {pending ? "Creando ticket..." : "Crear ticket"}
          </button>
        </div>
      </form>
    </section>
  );
}
